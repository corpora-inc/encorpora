//! The GitHub layer: one GraphQL function and one REST function, both through the `gh` command, and
//! the cache of each board's ids.
use super::config::Board;
use anyhow::{Context, Result, anyhow, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::cell::RefCell;
use std::collections::HashMap;
use std::fmt;
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::Duration;

/// Everything `uni pm` asks GitHub goes through here, so tests can answer with canned JSON.
pub trait Api {
    /// Runs a GraphQL document and returns its `data`. Any error in the reply is an error.
    fn graphql(&self, query: &str, vars: &Value) -> Result<Value>;
    /// Runs a REST call, such as `POST repos/o/r/issues`, and returns the reply.
    fn rest(&self, method: &str, path: &str, body: Option<&Value>) -> Result<Value>;
}

/// The real thing: `gh api`.
pub struct Gh;

impl Api for Gh {
    fn graphql(&self, query: &str, vars: &Value) -> Result<Value> {
        let body = json!({ "query": query, "variables": vars });
        retrying(|| reply(gh(&["api", "graphql", "--input", "-"], Some(&body))?), std::thread::sleep)
    }

    fn rest(&self, method: &str, path: &str, body: Option<&Value>) -> Result<Value> {
        let mut args = vec!["api", "-X", method, path];
        if body.is_some() {
            args.extend(["--input", "-"]);
        }
        retrying(
            || {
                let (ok, out, err) = gh(&args, body)?;
                if !ok {
                    bail!("gh api {method} {path}: {}", first_line(&err, &out));
                }
                if out.trim().is_empty() {
                    return Ok(Value::Null);
                }
                serde_json::from_str(&out).with_context(|| format!("gh api {method} {path} replied with no JSON"))
            },
            std::thread::sleep,
        )
    }
}

fn first_line(err: &str, out: &str) -> String {
    let e = err.trim();
    if e.is_empty() { out.trim().chars().take(400).collect() } else { e.to_string() }
}

/// Runs gh with `body` on stdin; returns success, stdout and stderr.
fn gh(args: &[&str], body: Option<&Value>) -> Result<(bool, String, String)> {
    let mut child = Command::new("gh")
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .context("running gh (is the GitHub CLI installed and on PATH?)")?;
    let mut stdin = child.stdin.take().context("gh's stdin")?;
    if let Some(b) = body {
        stdin.write_all(serde_json::to_string(b)?.as_bytes())?;
    }
    drop(stdin);
    let out = child.wait_with_output()?;
    Ok((out.status.success(), String::from_utf8_lossy(&out.stdout).into(), String::from_utf8_lossy(&out.stderr).into()))
}

/// The `data` of a GraphQL reply, or an error that names each GraphQL error and where it happened.
pub fn reply((ok, out, err): (bool, String, String)) -> Result<Value> {
    let v: Value = match serde_json::from_str(&out) {
        Ok(v) => v,
        Err(_) => bail!("gh api graphql: {}", first_line(&err, &out)),
    };
    if let Some(errs) = v.get("errors").and_then(Value::as_array).filter(|e| !e.is_empty()) {
        let msgs: Vec<String> = errs
            .iter()
            .map(|e| {
                let msg = e.get("message").and_then(Value::as_str).unwrap_or("unknown error");
                match e.get("path").and_then(Value::as_array) {
                    Some(p) if !p.is_empty() => {
                        let p: Vec<String> = p.iter().map(|s| s.as_str().map(String::from).unwrap_or(s.to_string())).collect();
                        format!("{msg} (at {})", p.join("."))
                    }
                    _ => msg.to_string(),
                }
            })
            .collect();
        bail!("GitHub: {}", msgs.join("; "));
    }
    if !ok {
        bail!("gh api graphql: {}", first_line(&err, &out));
    }
    v.get("data").cloned().ok_or_else(|| anyhow!("GitHub replied without data: {}", out.chars().take(400).collect::<String>()))
}

pub fn rate_limited(msg: &str) -> bool {
    let m = msg.to_ascii_lowercase();
    m.contains("rate limit") || m.contains("rate_limited") || m.contains("submitted too quickly") || m.contains("abuse detection")
}

/// Runs `f`, waiting and trying again when GitHub says to slow down: three more tries, then its message.
pub fn retrying<T>(mut f: impl FnMut() -> Result<T>, mut sleep: impl FnMut(Duration)) -> Result<T> {
    let waits = [10, 30, 60];
    let mut i = 0;
    loop {
        match f() {
            Err(e) if i < waits.len() && rate_limited(&format!("{e:#}")) => {
                eprintln!("uni pm: GitHub rate limit; waiting {}s ({e:#})", waits[i]);
                sleep(Duration::from_secs(waits[i]));
                i += 1;
            }
            r => return r,
        }
    }
}

/// A GraphQL document under construction: variables are declared as they are used, so every value
/// from the command line travels as a variable and never needs escaping.
#[derive(Default)]
pub struct Q {
    decls: Vec<String>,
    pub vars: Map<String, Value>,
}

impl Q {
    /// Declares a variable of GraphQL type `ty` holding `v`; returns its name with the `$`.
    pub fn var(&mut self, ty: &str, v: impl Into<Value>) -> String {
        let name = format!("v{}", self.vars.len());
        self.decls.push(format!("${name}: {ty}"));
        self.vars.insert(name.clone(), v.into());
        format!("${name}")
    }

    pub fn doc(&self, kind: &str, body: &str) -> String {
        let decls = if self.decls.is_empty() { String::new() } else { format!("({})", self.decls.join(", ")) };
        format!("{kind}{decls} {{ {body} }}")
    }

    pub fn run(&self, api: &dyn Api, kind: &str, body: &str) -> Result<Value> {
        api.graphql(&self.doc(kind, body), &Value::Object(self.vars.clone()))
    }
}

/// What a board's ids are, cached in `~/.cache/universe/pm/<owner>-<number>.json`.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Meta {
    /// `organization` or `user`.
    pub owner_kind: String,
    pub id: String,
    pub title: String,
    pub fields: Vec<Field>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Field {
    pub id: String,
    pub name: String,
    /// GitHub's dataType: SINGLE_SELECT, DATE, TEXT and so on.
    pub kind: String,
    #[serde(default)]
    pub options: Vec<Opt>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Opt {
    pub id: String,
    pub name: String,
}

/// A value the cache does not know: the board may have changed since, so refresh once and try again.
#[derive(Debug)]
pub struct Unknown(pub String);

impl fmt::Display for Unknown {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for Unknown {}

impl Meta {
    pub fn field(&self, name: &str) -> Option<&Field> {
        self.fields.iter().find(|f| f.name.eq_ignore_ascii_case(name))
    }

    /// A single-select field by name, or an error naming the board.
    pub fn select_field(&self, key: &str, name: &str) -> Result<&Field> {
        match self.field(name) {
            Some(f) if f.kind == "SINGLE_SELECT" => Ok(f),
            Some(f) => bail!("board {key}: {} is a {} field, not a single select", f.name, f.kind.to_lowercase()),
            None => Err(Unknown(format!(
                "board {key} has no {name} field; its single-select fields are {}",
                self.names("SINGLE_SELECT")
            ))
            .into()),
        }
    }

    pub fn names(&self, kind: &str) -> String {
        let v: Vec<&str> = self.fields.iter().filter(|f| f.kind == kind).map(|f| f.name.as_str()).collect();
        if v.is_empty() { "none".into() } else { v.join(", ") }
    }
}

impl Field {
    pub fn option(&self, name: &str) -> Option<&Opt> {
        self.options.iter().find(|o| o.name.eq_ignore_ascii_case(name))
    }

    /// The option, or an error that lists the ones there are.
    pub fn need(&self, key: &str, name: &str) -> Result<&Opt> {
        self.option(name).ok_or_else(|| {
            let have: Vec<&str> = self.options.iter().map(|o| o.name.as_str()).collect();
            Unknown(format!("board {key}: {} has no option {name:?}; it has {}", self.name, have.join(", "))).into()
        })
    }
}

pub fn is_unknown(e: &anyhow::Error) -> bool {
    e.downcast_ref::<Unknown>().is_some()
}

/// GitHub could not find an id: the cache may be stale.
pub fn is_unresolved(e: &anyhow::Error) -> bool {
    format!("{e:#}").to_ascii_lowercase().contains("could not resolve")
}

/// Board ids, read from the cache or fetched (all missing boards in one request).
pub struct Store<'a> {
    pub api: &'a dyn Api,
    dir: PathBuf,
    metas: RefCell<HashMap<String, Meta>>,
}

const FIELDS: &str = "id title fields(first: 100) { nodes { ... on ProjectV2FieldCommon { id name dataType } \
                      ... on ProjectV2SingleSelectField { options { id name } } } }";

impl<'a> Store<'a> {
    pub fn new(api: &'a dyn Api, dir: PathBuf) -> Store<'a> {
        Store { api, dir, metas: RefCell::new(HashMap::new()) }
    }

    pub fn default_dir() -> PathBuf {
        let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
        home.join(".cache/universe/pm")
    }

    fn file(&self, b: &Board) -> PathBuf {
        self.dir.join(format!("{}-{}.json", b.owner, b.number))
    }

    /// Makes sure every board named has its ids loaded.
    pub fn load(&self, boards: &[&Board]) -> Result<()> {
        let mut missing = Vec::new();
        for b in boards {
            if self.metas.borrow().contains_key(&b.key) {
                continue;
            }
            match fs::read_to_string(self.file(b)).ok().and_then(|t| serde_json::from_str::<Meta>(&t).ok()) {
                Some(m) => {
                    self.metas.borrow_mut().insert(b.key.clone(), m);
                }
                None => missing.push(*b),
            }
        }
        if !missing.is_empty() {
            self.fetch(&missing)?;
        }
        Ok(())
    }

    fn fetch(&self, boards: &[&Board]) -> Result<()> {
        let mut q = Q::default();
        let mut body = String::new();
        for (i, b) in boards.iter().enumerate() {
            let o = q.var("String!", b.owner.clone());
            let n = q.var("Int!", b.number);
            body += &format!(
                "b{i}: repositoryOwner(login: {o}) {{ __typename ... on Organization {{ projectV2(number: {n}) {{ {FIELDS} }} }} \
                 ... on User {{ projectV2(number: {n}) {{ {FIELDS} }} }} }} "
            );
        }
        let keys: Vec<&str> = boards.iter().map(|b| b.key.as_str()).collect();
        let data = q.run(self.api, "query", &body).with_context(|| format!("reading the fields of board {}", keys.join(", ")))?;
        fs::create_dir_all(&self.dir).with_context(|| format!("creating {}", self.dir.display()))?;
        for (i, b) in boards.iter().enumerate() {
            let m = parse_meta(&data[format!("b{i}")]).with_context(|| format!("board {} ({}/{})", b.key, b.owner, b.number))?;
            fs::write(self.file(b), serde_json::to_string_pretty(&m)?)?;
            self.metas.borrow_mut().insert(b.key.clone(), m);
        }
        Ok(())
    }

    /// Forgets one board's ids and fetches them again.
    pub fn refresh(&self, b: &Board) -> Result<()> {
        self.metas.borrow_mut().remove(&b.key);
        let _ = fs::remove_file(self.file(b));
        self.fetch(&[b])
    }

    pub fn meta(&self, b: &Board) -> Result<Meta> {
        self.load(&[b])?;
        Ok(self.metas.borrow()[&b.key].clone())
    }

    /// Runs `f` with the board's ids; when it meets a value they do not hold, refreshes them once and
    /// runs it again.
    pub fn with_meta<T>(&self, b: &Board, mut f: impl FnMut(&Meta) -> Result<T>) -> Result<T> {
        let m = self.meta(b)?;
        match f(&m) {
            Err(e) if is_unknown(&e) || is_unresolved(&e) => {
                self.refresh(b)?;
                f(&self.meta(b)?)
            }
            r => r,
        }
    }

    pub fn clear(&self) -> Result<usize> {
        let mut n = 0;
        if let Ok(rd) = fs::read_dir(&self.dir) {
            for e in rd {
                let p = e?.path();
                if p.extension().is_some_and(|x| x == "json") {
                    fs::remove_file(&p).with_context(|| format!("removing {}", p.display()))?;
                    n += 1;
                }
            }
        }
        Ok(n)
    }
}

pub fn parse_meta(v: &Value) -> Result<Meta> {
    let kind = match v.get("__typename").and_then(Value::as_str) {
        Some("Organization") => "organization",
        Some("User") => "user",
        _ => bail!("no user or organization by that name"),
    };
    let p = &v["projectV2"];
    if p.is_null() {
        bail!("no such project, or this token cannot read it");
    }
    let mut fields = Vec::new();
    for f in p["fields"]["nodes"].as_array().into_iter().flatten() {
        let (Some(id), Some(name)) = (f["id"].as_str(), f["name"].as_str()) else { continue };
        let options = f["options"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|o| Some(Opt { id: o["id"].as_str()?.into(), name: o["name"].as_str()?.into() }))
            .collect();
        fields.push(Field { id: id.into(), name: name.into(), kind: f["dataType"].as_str().unwrap_or("").into(), options });
    }
    Ok(Meta {
        owner_kind: kind.into(),
        id: p["id"].as_str().context("project id")?.into(),
        title: p["title"].as_str().unwrap_or("").into(),
        fields,
    })
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::pm::config::Config;
    use std::cell::RefCell;
    use std::collections::VecDeque;

    /// Answers each call with the next canned reply, and records what was asked.
    #[derive(Default)]
    pub struct Fake {
        pub replies: RefCell<VecDeque<Result<Value, String>>>,
        pub asked: RefCell<Vec<(String, Value)>>,
    }

    impl Fake {
        pub fn new(replies: Vec<Value>) -> Fake {
            Fake { replies: RefCell::new(replies.into_iter().map(Ok).collect()), ..Default::default() }
        }

        fn next(&self, what: String, vars: Value) -> Result<Value> {
            self.asked.borrow_mut().push((what.clone(), vars));
            match self.replies.borrow_mut().pop_front() {
                Some(Ok(v)) => Ok(v),
                Some(Err(e)) => Err(anyhow!(e)),
                None => panic!("no canned reply for {what}"),
            }
        }
    }

    impl Api for Fake {
        fn graphql(&self, query: &str, vars: &Value) -> Result<Value> {
            self.next(query.into(), vars.clone())
        }
        fn rest(&self, method: &str, path: &str, body: Option<&Value>) -> Result<Value> {
            self.next(format!("{method} {path}"), body.cloned().unwrap_or(Value::Null))
        }
    }

    pub fn board_reply(kind: &str) -> Value {
        json!({ "__typename": kind, "projectV2": { "id": "P1", "title": "Sample", "fields": { "nodes": [
            { "id": "F0", "name": "Title", "dataType": "TITLE" },
            { "id": "FS", "name": "Status", "dataType": "SINGLE_SELECT", "options": [
                { "id": "s1", "name": "Next" }, { "id": "s2", "name": "Doing" }, { "id": "s3", "name": "Done" } ] },
            { "id": "FP", "name": "Priority", "dataType": "SINGLE_SELECT", "options": [
                { "id": "p0", "name": "P0" }, { "id": "p1", "name": "P1" } ] },
            { "id": "FD", "name": "Due", "dataType": "DATE" },
            {}
        ] } } })
    }

    #[test]
    fn reads_graphql_errors() {
        let ok = reply((true, r#"{"data":{"a":1}}"#.into(), String::new())).unwrap();
        assert_eq!(ok["a"], 1);
        let e = reply((
            false,
            r#"{"data":{"r":null},"errors":[{"message":"Could not resolve to an Issue","path":["r","issue"]}]}"#.into(),
            "gh: x".into(),
        ))
        .unwrap_err();
        assert_eq!(e.to_string(), "GitHub: Could not resolve to an Issue (at r.issue)");
        assert!(is_unresolved(&e));
        let e = reply((false, String::new(), "gh: not logged in".into())).unwrap_err();
        assert!(e.to_string().contains("not logged in"));
    }

    #[test]
    fn waits_on_rate_limits_then_gives_up() {
        let mut calls = 0;
        let mut slept = Vec::new();
        let r: Result<()> = retrying(
            || {
                calls += 1;
                bail!("GitHub: You have exceeded a secondary rate limit")
            },
            |d| slept.push(d.as_secs()),
        );
        assert!(r.unwrap_err().to_string().contains("secondary rate limit"));
        assert_eq!((calls, slept), (4, vec![10, 30, 60]));
        let mut n = 0;
        let r = retrying(
            || {
                n += 1;
                if n < 2 { bail!("API rate limit exceeded") } else { Ok(n) }
            },
            |_| {},
        );
        assert_eq!(r.unwrap(), 2);
        let mut n = 0;
        let r: Result<()> = retrying(
            || {
                n += 1;
                bail!("Bad credentials")
            },
            |_| {},
        );
        assert!(r.is_err());
        assert_eq!(n, 1);
    }

    #[test]
    fn variables_are_declared_as_used() {
        let mut q = Q::default();
        let a = q.var("String!", "x \"y\"");
        let b = q.var("Int!", 3);
        assert_eq!((a.as_str(), b.as_str()), ("$v0", "$v1"));
        assert_eq!(q.doc("query", "a"), "query($v0: String!, $v1: Int!) { a }");
        assert_eq!(Q::default().doc("query", "a"), "query { a }");
    }

    #[test]
    fn caches_board_ids_and_refreshes_on_unknown_values() {
        let cfg = Config::parse("[[board]]\nkey = \"k\"\nowner = \"o\"\nnumber = 2\n", None).unwrap();
        let dir = tempfile::tempdir().unwrap();
        let mut second = board_reply("User");
        second["projectV2"]["fields"]["nodes"][2]["options"].as_array_mut().unwrap().push(json!({ "id": "p2", "name": "P2" }));
        let fake = Fake::new(vec![json!({ "b0": board_reply("Organization") }), json!({ "b0": second })]);
        let store = Store::new(&fake, dir.path().to_path_buf());
        let b = cfg.board("k").unwrap();
        let m = store.meta(b).unwrap();
        assert_eq!((m.owner_kind.as_str(), m.fields.len()), ("organization", 4));
        assert!(dir.path().join("o-2.json").is_file());
        // A second store reads the file, not GitHub.
        let again = Store::new(&fake, dir.path().to_path_buf());
        assert_eq!(again.meta(b).unwrap().id, "P1");
        assert_eq!(fake.asked.borrow().len(), 1);
        // P2 is not cached: refresh once, then it is found.
        let id = again.with_meta(b, |m| Ok(m.select_field("k", "priority")?.need("k", "p2")?.id.clone())).unwrap();
        assert_eq!(id, "p2");
        assert_eq!(fake.asked.borrow().len(), 2);
        let e = again.meta(b).unwrap().select_field("k", "Owner").unwrap_err();
        assert!(
            is_unknown(&e) && e.to_string().contains("board k has no Owner field; its single-select fields are Status, Priority")
        );
        let e = again.meta(b).unwrap().select_field("k", "Status").unwrap().need("k", "Later").unwrap_err();
        assert_eq!(e.to_string(), "board k: Status has no option \"Later\"; it has Next, Doing, Done");
        assert_eq!(again.clear().unwrap(), 1);
    }

    #[test]
    fn names_a_missing_project() {
        assert!(
            parse_meta(&json!({ "__typename": "User", "projectV2": null })).unwrap_err().to_string().contains("no such project")
        );
        assert!(parse_meta(&Value::Null).is_err());
    }
}
