//! The commands that write: set, note, new, adopt. Mutations go out about twenty to a request.
use super::config::{Board, Config};
use super::gh::{Api, Meta, Q, Store, Unknown, is_unresolved};
use super::item::*;
use super::read::{self, FIELD_VALUES, PROJECT};
use anyhow::{Context, Result, bail};
use serde_json::{Value, json};
use std::collections::BTreeMap;

/// The field changes asked for, by standard name or by field name.
#[derive(Clone, Debug, Default)]
pub struct Changes {
    pub status: Option<String>,
    pub priority: Option<String>,
    pub owner: Option<String>,
    /// `YYYY-MM-DD` or `none`.
    pub due: Option<String>,
    /// Other single-select fields: name, option (or `none`).
    pub fields: Vec<(String, String)>,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Val {
    Opt(String),
    Date(String),
    Clear,
}

/// One field to write: its id, the value, and what the card shows afterwards.
#[derive(Clone, Debug, PartialEq)]
pub struct Op {
    pub field: String,
    pub val: Val,
    /// The field's name in lower case, and its new value (None when cleared).
    pub name: String,
    pub shown: Option<String>,
}

fn select_op(key: &str, meta: &Meta, field: &str, value: &str) -> Result<Op> {
    let f = meta.select_field(key, field)?;
    if value.eq_ignore_ascii_case("none") {
        return Ok(Op { field: f.id.clone(), val: Val::Clear, name: f.name.to_ascii_lowercase(), shown: None });
    }
    let o = f.need(key, value)?;
    Ok(Op { field: f.id.clone(), val: Val::Opt(o.id.clone()), name: f.name.to_ascii_lowercase(), shown: Some(o.name.clone()) })
}

/// The writes `c` means on board `b`. Errors name the board, the field and the options it has.
pub fn plan(b: &Board, meta: &Meta, c: &Changes) -> Result<Vec<Op>> {
    let mut ops = Vec::new();
    if let Some(s) = &c.status {
        let f = meta.select_field(&b.key, "Status")?;
        let Some(opt) = status_arg(b, meta, s) else {
            let have: Vec<&str> = f.options.iter().map(|o| o.name.as_str()).collect();
            return Err(
                Unknown(format!("board {} has no status {s:?}; its Status options are {}", b.key, have.join(", "))).into()
            );
        };
        ops.push(select_op(&b.key, meta, "Status", opt)?);
    }
    if let Some(p) = &c.priority {
        ops.push(select_op(&b.key, meta, "Priority", p)?);
    }
    if let Some(o) = &c.owner {
        ops.push(select_op(&b.key, meta, "Owner", o)?);
    }
    if let Some(d) = &c.due {
        let Some(f) = meta.field("Due") else {
            return Err(Unknown(format!("board {} has no Due field; its date fields are {}", b.key, meta.names("DATE"))).into());
        };
        if f.kind != "DATE" {
            bail!("board {}: {} is a {} field, not a date", b.key, f.name, f.kind.to_lowercase());
        }
        let (val, shown) = if d.eq_ignore_ascii_case("none") {
            (Val::Clear, None)
        } else {
            parse_date(d).context("--due")?;
            (Val::Date(d.clone()), Some(d.clone()))
        };
        ops.push(Op { field: f.id.clone(), val, name: f.name.to_ascii_lowercase(), shown });
    }
    for (name, value) in &c.fields {
        ops.push(select_op(&b.key, meta, name, value)?);
    }
    Ok(ops)
}

/// One mutation.
#[derive(Clone, Debug)]
pub enum M {
    Add { project: String, content: String },
    Set { project: String, item: String, op: Op },
    Close { issue: String },
    Reopen { issue: String },
    AddSub { parent: String, child: String },
    RemoveSub { parent: String, child: String },
    Comment { subject: String, body: String },
    Body { issue: String, body: String },
}

fn render(q: &mut Q, m: &M) -> String {
    let id = |q: &mut Q, v: &str| q.var("ID!", v.to_string());
    match m {
        M::Add { project, content } => {
            let (p, c) = (id(q, project), id(q, content));
            format!("addProjectV2ItemById(input: {{ projectId: {p}, contentId: {c} }}) {{ item {{ id }} }}")
        }
        M::Set { project, item, op } => {
            let (p, i, f) = (id(q, project), id(q, item), id(q, &op.field));
            match &op.val {
                Val::Clear => {
                    format!(
                        "clearProjectV2ItemFieldValue(input: {{ projectId: {p}, itemId: {i}, fieldId: {f} }}) {{ clientMutationId }}"
                    )
                }
                Val::Opt(o) => {
                    let o = q.var("String!", o.clone());
                    format!(
                        "updateProjectV2ItemFieldValue(input: {{ projectId: {p}, itemId: {i}, fieldId: {f}, \
                         value: {{ singleSelectOptionId: {o} }} }}) {{ clientMutationId }}"
                    )
                }
                Val::Date(d) => {
                    let d = q.var("Date!", d.clone());
                    format!(
                        "updateProjectV2ItemFieldValue(input: {{ projectId: {p}, itemId: {i}, fieldId: {f}, \
                         value: {{ date: {d} }} }}) {{ clientMutationId }}"
                    )
                }
            }
        }
        M::Close { issue } => {
            let i = id(q, issue);
            format!("closeIssue(input: {{ issueId: {i}, stateReason: COMPLETED }}) {{ clientMutationId }}")
        }
        M::Reopen { issue } => {
            let i = id(q, issue);
            format!("reopenIssue(input: {{ issueId: {i} }}) {{ clientMutationId }}")
        }
        M::AddSub { parent, child } => {
            let (p, c) = (id(q, parent), id(q, child));
            format!("addSubIssue(input: {{ issueId: {p}, subIssueId: {c}, replaceParent: true }}) {{ clientMutationId }}")
        }
        M::RemoveSub { parent, child } => {
            let (p, c) = (id(q, parent), id(q, child));
            format!("removeSubIssue(input: {{ issueId: {p}, subIssueId: {c} }}) {{ clientMutationId }}")
        }
        M::Comment { subject, body } => {
            let (s, b) = (id(q, subject), q.var("String!", body.clone()));
            format!("addComment(input: {{ subjectId: {s}, body: {b} }}) {{ clientMutationId }}")
        }
        M::Body { issue, body } => {
            let (i, b) = (id(q, issue), q.var("String!", body.clone()));
            format!("updateIssue(input: {{ id: {i}, body: {b} }}) {{ clientMutationId }}")
        }
    }
}

pub const BATCH: usize = 20;

/// Runs the mutations in order, `BATCH` to a request; returns each one's reply.
pub fn mutate(api: &dyn Api, ms: &[M]) -> Result<Vec<Value>> {
    let mut out = Vec::new();
    for chunk in ms.chunks(BATCH) {
        let mut q = Q::default();
        let body: Vec<String> = chunk.iter().enumerate().map(|(i, m)| format!("m{i}: {}", render(&mut q, m))).collect();
        let data = q.run(api, "mutation", &body.join(" "))?;
        out.extend((0..chunk.len()).map(|i| data[format!("m{i}")].clone()));
    }
    Ok(out)
}

/// The board to write on: the one named; else the only configured board the issue is on (its home
/// board when it is on several); else its repository's home board.
pub fn choose<'c>(cfg: &'c Config, flag: Option<&str>, on: &[&'c Board], repo: &str) -> Result<&'c Board> {
    if let Some(k) = flag {
        return cfg.board(k);
    }
    let home = cfg.home(repo);
    match on {
        [one] => return Ok(one),
        [] => {}
        many => {
            if let Some(h) = home.filter(|h| many.iter().any(|b| b.key == h.key)) {
                return Ok(h);
            }
            let keys: Vec<&str> = many.iter().map(|b| b.key.as_str()).collect();
            bail!("{repo}: the issue is on boards {}; name one with --board", keys.join(", "));
        }
    }
    match home {
        Some(h) => Ok(h),
        None => bail!("no board holds {repo} by default; name one with --board ({})", cfg.keys()),
    }
}

fn issue_query(q: &mut Q, r: &Ref, alias: &str, sel: &str) -> String {
    let (o, n, num) = (q.var("String!", r.owner.clone()), q.var("String!", r.repo.clone()), q.var("Int!", r.number));
    format!("{alias}: repository(owner: {o}, name: {n}) {{ issue(number: {num}) {{ {sel} }} }}")
}

/// The id of the issue a `--parent` names.
fn parent_id(v: &Value, r: &Ref) -> Result<String> {
    v["issue"]["id"].as_str().map(String::from).with_context(|| format!("parent {} not found", r.show(None)))
}

pub struct SetArgs<'a> {
    pub changes: Changes,
    pub board: Option<&'a str>,
    /// `Some(None)`: remove the parent.
    pub parent: Option<Option<Ref>>,
}

pub fn set(cfg: &Config, store: &Store, r: &Ref, a: &SetArgs, today: &str) -> Result<String> {
    let api = store.api;
    let mut q = Q::default();
    let sel = format!(
        "id number title state updatedAt repository {{ nameWithOwner }} parent {{ id number repository {{ nameWithOwner }} }} \
         projectItems(first: 20) {{ nodes {{ id {PROJECT} {FIELD_VALUES} }} }}"
    );
    let mut body = issue_query(&mut q, r, "i", &sel);
    if let Some(Some(p)) = &a.parent {
        body += " ";
        body += &issue_query(&mut q, p, "p", "id");
    }
    let data = q.run(api, "query", &body).with_context(|| r.show(None))?;
    let issue = &data["i"]["issue"];
    let issue_id = issue["id"].as_str().with_context(|| format!("{} not found", r.show(None)))?.to_string();
    let repo = issue["repository"]["nameWithOwner"].as_str().unwrap_or("").to_string();
    let mut on = read::on_boards(cfg, &issue["projectItems"]);
    let on_keys: Vec<&Board> = on.iter().map(|(b, _, _)| *b).collect();
    let b = choose(cfg, a.board, &on_keys, &repo)?;
    let mut ops = store.with_meta(b, |m| plan(b, m, &a.changes))?;
    if !on.iter().any(|(x, _, _)| x.key == b.key) && read::foreign(cfg, &repo).iter().any(|x| x.key == b.key) {
        // The issue cannot see this board; the board can see the issue.
        let me = Ref::from_repo(&repo, r.number);
        on.extend(read::from_boards(store, &[b], &me)?.into_iter().map(|(b, it)| (b, it.item_id, it.values)));
    }
    let existing = on.iter().find(|(x, _, _)| x.key == b.key);
    let mut values = existing.map(|(_, _, v)| v.clone()).unwrap_or_default();

    let meta = store.meta(b)?;
    let item_id = match existing {
        Some((_, id, _)) => id.clone(),
        None => {
            let r = mutate(api, &[M::Add { project: meta.id.clone(), content: issue_id.clone() }])
                .with_context(|| format!("adding {} to board {}", r.show(None), b.key))?;
            r[0]["item"]["id"].as_str().context("the new item's id")?.to_string()
        }
    };

    let mut open = issue["state"].as_str() != Some("CLOSED");
    let mut first = Vec::new();
    if let Some(s) = ops.iter().find(|o| o.name == "status").and_then(|o| o.shown.as_deref()) {
        let done = status_key(b, s) == "done";
        if done && open {
            first.push(M::Close { issue: issue_id.clone() });
            open = false;
        } else if !done && !open {
            first.push(M::Reopen { issue: issue_id.clone() });
            open = true;
        }
    }
    let mut parent = issue["parent"]["number"]
        .as_u64()
        .map(|n| Ref::from_repo(issue["parent"]["repository"]["nameWithOwner"].as_str().unwrap_or(""), n));
    match &a.parent {
        Some(Some(p)) => {
            first.push(M::AddSub { parent: parent_id(&data["p"], p)?, child: issue_id.clone() });
            parent = Some(p.clone());
        }
        Some(None) => {
            if let Some(pid) = issue["parent"]["id"].as_str() {
                first.push(M::RemoveSub { parent: pid.into(), child: issue_id.clone() });
            }
            parent = None;
        }
        None => {}
    }
    let sets = |ops: &[Op], meta: &Meta| -> Vec<M> {
        ops.iter().map(|op| M::Set { project: meta.id.clone(), item: item_id.clone(), op: op.clone() }).collect()
    };
    let mut ms = first.clone();
    ms.extend(sets(&ops, &meta));
    if let Err(e) = mutate(api, &ms) {
        if !is_unresolved(&e) || ops.is_empty() {
            return Err(e.context(format!("writing {} on board {}", r.show(None), b.key)));
        }
        // The cached ids may be stale: fetch them again, then write the fields once more.
        store.refresh(b)?;
        let meta = store.meta(b)?;
        ops = plan(b, &meta, &a.changes)?;
        mutate(api, &sets(&ops, &meta)).with_context(|| format!("writing {} on board {}", r.show(None), b.key))?;
    }
    for op in &ops {
        match &op.shown {
            Some(v) => values.insert(op.name.clone(), v.clone()),
            None => values.remove(&op.name),
        };
    }
    let it = Item {
        item_id,
        r#ref: Some(Ref::from_repo(&repo, r.number)),
        node_id: Some(issue_id),
        title: issue["title"].as_str().unwrap_or("").into(),
        open,
        updated: issue["updatedAt"].as_str().unwrap_or("").into(),
        parent,
        values,
    };
    let mut line = lines(&[row(cfg, b, &it, None)], true, false, read::year(today)).remove(0);
    if !open {
        line += "  (closed)";
    }
    Ok(line)
}

pub fn note(cfg: &Config, api: &dyn Api, r: &Ref, text: &str, today: &str) -> Result<String> {
    if text.trim().is_empty() {
        bail!("the note is empty: pass -m <text> or write it on stdin");
    }
    let mut q = Q::default();
    let body = issue_query(&mut q, r, "i", "id body");
    let data = q.run(api, "query", &body).with_context(|| r.show(None))?;
    let issue = &data["i"]["issue"];
    let id = issue["id"].as_str().with_context(|| format!("{} not found", r.show(None)))?.to_string();
    let (new, old) = rewrite(issue["body"].as_str().unwrap_or(""), text)?;
    let mut ms = Vec::new();
    if let Some(old) = &old {
        ms.push(M::Comment { subject: id.clone(), body: format!("State until {today}:\n\n{old}") });
    }
    ms.push(M::Body { issue: id, body: new });
    mutate(api, &ms).with_context(|| format!("writing the note on {}", r.show(None)))?;
    let n = text.trim().chars().count();
    Ok(match old {
        Some(_) => format!("{}  top block replaced ({n} characters); the old one is a comment", r.show(cfg.org.as_deref())),
        None => format!("{}  top block written ({n} characters)", r.show(cfg.org.as_deref())),
    })
}

pub struct NewArgs<'a> {
    pub repo: String,
    pub title: String,
    pub body: String,
    pub board: Option<&'a str>,
    pub changes: Changes,
    pub parent: Option<Ref>,
    pub labels: Vec<String>,
}

pub fn new(cfg: &Config, store: &Store, a: &NewArgs) -> Result<String> {
    let api = store.api;
    if a.title.trim().is_empty() {
        bail!("the title is empty");
    }
    let b = choose(cfg, a.board, &[], &a.repo)?;
    // Check every value before anything is created.
    store.with_meta(b, |m| plan(b, m, &a.changes))?;
    let parent = match &a.parent {
        Some(p) => {
            let mut q = Q::default();
            let body = issue_query(&mut q, p, "p", "id");
            Some(parent_id(&q.run(api, "query", &body).with_context(|| format!("parent {}", p.show(None)))?["p"], p)?)
        }
        None => None,
    };
    let created = api
        .rest("POST", &format!("repos/{}/issues", a.repo), Some(&json!({ "title": a.title, "body": a.body, "labels": a.labels })))
        .with_context(|| format!("creating an issue in {}", a.repo))?;
    let (Some(id), Some(number), Some(url)) =
        (created["node_id"].as_str(), created["number"].as_u64(), created["html_url"].as_str())
    else {
        bail!("GitHub created an issue in {} but its reply lacks node_id, number or html_url", a.repo);
    };
    let r = Ref::from_repo(&a.repo, number);
    let shown = r.show(cfg.org.as_deref());
    let finish = || -> Result<()> {
        let meta = store.meta(b)?;
        let mut ms = vec![M::Add { project: meta.id.clone(), content: id.into() }];
        if let Some(p) = &parent {
            ms.push(M::AddSub { parent: p.clone(), child: id.into() });
        }
        let reply = mutate(api, &ms)?;
        let item = reply[0]["item"]["id"].as_str().context("the new item's id")?.to_string();
        let ops = plan(b, &meta, &a.changes)?;
        let sets: Vec<M> = ops.into_iter().map(|op| M::Set { project: meta.id.clone(), item: item.clone(), op }).collect();
        mutate(api, &sets)?;
        Ok(())
    };
    finish().with_context(|| format!("{shown} was created ({url}) but putting it on board {} failed", b.key))?;
    Ok(format!("{shown}  {url}"))
}

/// The standard status an issue's `status:<x>` label names on this board, else later.
fn label_status<'m>(b: &Board, meta: &'m Meta, labels: &[String]) -> Option<&'m str> {
    labels
        .iter()
        .filter_map(|l| l.strip_prefix("status:"))
        .find_map(|s| status_arg(b, meta, s.trim()))
        .or_else(|| status_option(b, meta, "later"))
}

fn label_priority<'m>(meta: &'m Meta, labels: &[String]) -> Option<&'m str> {
    let f = meta.field("Priority")?;
    labels.iter().filter_map(|l| l.strip_prefix("priority:")).find_map(|p| f.option(p.trim()).map(|o| o.name.as_str()))
}

/// Puts the open issues of the boards' repositories that are on no board on their home board. With
/// `only`, just those issues (each must be open and on no board).
pub fn adopt(cfg: &Config, store: &Store, keys: &[String], only: &[Ref], dry: bool, today: &str) -> Result<Vec<String>> {
    let boards = cfg.select(keys)?;
    let mut repos = read::repos_of(&boards);
    if !only.is_empty() {
        repos = only.iter().map(Ref::full).collect();
        repos.sort_by_key(|r| r.to_ascii_lowercase());
        repos.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
    }
    let mut loose = read::loose(cfg, store, &repos)?;
    if !only.is_empty() {
        loose.retain(|l| only.iter().any(|r| read::same(r, &l.r#ref)));
        for r in only {
            if !loose.iter().any(|l| read::same(r, &l.r#ref)) {
                bail!("{} is closed or already on a board", r.show(cfg.org.as_deref()));
            }
            if cfg.home(&r.full()).is_none() {
                bail!("no board holds {} by default (repos in pm.toml)", r.full());
            }
        }
    }
    let homes: Vec<&Board> = loose.iter().filter_map(|l| cfg.home(&l.r#ref.full())).collect();
    store.load(&homes)?;
    let mut rows = Vec::new();
    let mut plans: Vec<(&Board, String, Changes)> = Vec::new();
    let mut metas: BTreeMap<String, Meta> = BTreeMap::new();
    for l in &loose {
        let Some(b) = cfg.home(&l.r#ref.full()) else { continue };
        let meta = metas.entry(b.key.clone()).or_insert(store.meta(b)?).clone();
        let status = label_status(b, &meta, &l.labels).map(String::from);
        let priority = label_priority(&meta, &l.labels).map(String::from);
        let it = Item {
            r#ref: Some(l.r#ref.clone()),
            title: l.title.clone(),
            open: true,
            values: [("status", &status), ("priority", &priority)]
                .into_iter()
                .filter_map(|(k, v)| v.clone().map(|v| (k.to_string(), v)))
                .collect(),
            ..Default::default()
        };
        rows.push(row(cfg, b, &it, None));
        plans.push((b, l.node_id.clone(), Changes { status, priority, ..Default::default() }));
    }
    let mut out = lines(&rows, true, false, read::year(today));
    if dry {
        out.push(format!("{} to adopt (dry run: nothing written)", rows.len()));
        return Ok(out);
    }
    let adds: Vec<M> = plans.iter().map(|(b, id, _)| M::Add { project: metas[&b.key].id.clone(), content: id.clone() }).collect();
    let items = mutate(store.api, &adds).context("adding issues to their boards")?;
    let mut sets = Vec::new();
    for ((b, _, c), reply) in plans.iter().zip(&items) {
        let item = reply["item"]["id"].as_str().context("an added item's id")?.to_string();
        let meta = &metas[&b.key];
        for op in plan(b, meta, c)? {
            sets.push(M::Set { project: meta.id.clone(), item: item.clone(), op });
        }
    }
    mutate(store.api, &sets).context("setting the adopted items' fields")?;
    out.push(format!("{} adopted", rows.len()));
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pm::gh::tests::{Fake, board_reply};
    use crate::pm::gh::{Field, Opt, parse_meta};

    fn cfg() -> Config {
        Config::parse(
            "org = \"acme\"\n[[board]]\nkey = \"ops\"\nowner = \"acme\"\nnumber = 1\nrepos = [\"tools\"]\n\
             [[board]]\nkey = \"web\"\nowner = \"acme\"\nnumber = 2\nrepos = [\"site\"]\n",
            None,
        )
        .unwrap()
    }

    fn meta() -> Meta {
        let mut m = parse_meta(&board_reply("Organization")).unwrap();
        m.fields.push(Field {
            id: "FO".into(),
            name: "Owner".into(),
            kind: "SINGLE_SELECT".into(),
            options: vec![Opt { id: "o1".into(), name: "Ana".into() }],
        });
        m
    }

    #[test]
    fn plans_field_writes() {
        let c = cfg();
        let b = c.board("ops").unwrap();
        let ch = Changes {
            status: Some("doing".into()),
            priority: Some("p1".into()),
            owner: Some("ana".into()),
            due: Some("none".into()),
            fields: vec![],
        };
        let ops = plan(b, &meta(), &ch).unwrap();
        let got: Vec<(&str, &Val, Option<&str>)> = ops.iter().map(|o| (o.field.as_str(), &o.val, o.shown.as_deref())).collect();
        assert_eq!(
            got,
            [
                ("FS", &Val::Opt("s2".into()), Some("Doing")),
                ("FP", &Val::Opt("p1".into()), Some("P1")),
                ("FO", &Val::Opt("o1".into()), Some("Ana")),
                ("FD", &Val::Clear, None),
            ]
        );
        let e = plan(b, &meta(), &Changes { status: Some("later".into()), ..Default::default() }).unwrap_err();
        assert_eq!(e.to_string(), "board ops has no status \"later\"; its Status options are Next, Doing, Done");
        let e = plan(b, &meta(), &Changes { fields: vec![("Track".into(), "x".into())], ..Default::default() }).unwrap_err();
        assert!(e.to_string().starts_with("board ops has no Track field"));
        assert!(plan(b, &meta(), &Changes { due: Some("soon".into()), ..Default::default() }).is_err());
        let ops = plan(b, &meta(), &Changes { due: Some("2026-12-31".into()), ..Default::default() }).unwrap();
        assert_eq!(ops[0].val, Val::Date("2026-12-31".into()));
    }

    #[test]
    fn chooses_the_board() {
        let c = cfg();
        let (ops, web) = (c.board("ops").unwrap(), c.board("web").unwrap());
        assert_eq!(choose(&c, Some("web"), &[ops], "acme/tools").unwrap().key, "web");
        assert_eq!(choose(&c, None, &[web], "acme/tools").unwrap().key, "web");
        assert_eq!(choose(&c, None, &[web, ops], "acme/tools").unwrap().key, "ops");
        assert!(choose(&c, None, &[web, ops], "acme/other").unwrap_err().to_string().contains("--board"));
        assert_eq!(choose(&c, None, &[], "acme/site").unwrap().key, "web");
        assert!(choose(&c, None, &[], "acme/other").unwrap_err().to_string().contains("ops, web"));
    }

    #[test]
    fn batches_mutations() {
        let ms: Vec<M> = (0..25).map(|i| M::Close { issue: format!("I{i}") }).collect();
        let fake = Fake::new(vec![json!({}), json!({})]);
        assert_eq!(mutate(&fake, &ms).unwrap().len(), 25);
        let asked = fake.asked.borrow();
        assert_eq!(asked.len(), 2);
        assert!(asked[0].0.starts_with("mutation($v0: ID!"));
        assert_eq!(asked[0].0.matches("closeIssue").count(), 20);
        assert_eq!(asked[1].1["v4"], "I24");
    }

    #[test]
    fn set_moves_a_card_and_closes_it_on_done() {
        let c = cfg();
        let dir = tempfile::tempdir().unwrap();
        let issue = json!({ "i": { "issue": {
            "id": "I_9", "number": 9, "title": "Sample card", "state": "OPEN", "updatedAt": "2026-12-01T00:00:00Z",
            "repository": { "nameWithOwner": "acme/tools" }, "parent": null,
            "projectItems": { "nodes": [ { "id": "PVTI_1", "project": { "id": "P1", "number": 1, "owner": { "login": "acme" } },
                "fieldValues": { "nodes": [ { "name": "Doing", "field": { "name": "Status" } },
                                            { "name": "P0", "field": { "name": "Priority" } } ] } } ] } } } });
        let fake = Fake::new(vec![issue, json!({ "b0": board_reply("Organization") }), json!({})]);
        let store = Store::new(&fake, dir.path().to_path_buf());
        let r = Ref::parse("tools#9", Some("acme")).unwrap();
        let a = SetArgs { changes: Changes { status: Some("done".into()), ..Default::default() }, board: None, parent: None };
        let line = set(&c, &store, &r, &a, "2026-12-18").unwrap();
        assert_eq!(line, "ops  tools#9  done  P0  -  -  Sample card  (closed)");
        let asked = fake.asked.borrow();
        assert_eq!(asked.len(), 3);
        let m = &asked[2].0;
        assert!(m.find("closeIssue").unwrap() < m.find("updateProjectV2ItemFieldValue").unwrap());
        assert_eq!(asked[2].1["v3"], "FS");
        assert_eq!(asked[2].1["v4"], "s3");
    }

    #[test]
    fn note_keeps_the_old_state_as_a_comment() {
        let c = cfg();
        let fake = Fake::new(vec![json!({ "i": { "issue": { "id": "I_9", "body": "old\n\n---\n\nbrief" } } }), json!({})]);
        let r = Ref::parse("tools#9", Some("acme")).unwrap();
        let line = note(&c, &fake, &r, "new state", "2026-12-18").unwrap();
        assert!(line.starts_with("tools#9  top block replaced"));
        let asked = fake.asked.borrow();
        assert_eq!(asked[1].1["v1"], "State until 2026-12-18:\n\nold");
        assert_eq!(asked[1].1["v3"], "new state\n\n---\n\nbrief\n");
        assert!(note(&c, &fake, &r, " ", "2026-12-18").is_err());
    }

    #[test]
    fn adoption_reads_labels() {
        let c = cfg();
        let b = c.board("ops").unwrap();
        let mut m = meta();
        m.fields[1].options.push(Opt { id: "s4".into(), name: "Later".into() });
        let l = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(label_status(b, &m, &l(&["bug", "status:doing"])), Some("Doing"));
        assert_eq!(label_status(b, &m, &l(&["status:blocked"])), Some("Later"));
        assert_eq!(label_status(b, &m, &l(&[])), Some("Later"));
        assert_eq!(label_priority(&m, &l(&["priority:p1"])), Some("P1"));
        assert_eq!(label_priority(&m, &l(&["priority:p3"])), None);
    }
}
