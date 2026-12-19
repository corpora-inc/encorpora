//! The commands that write: set, note, new, adopt. Mutations go out about twenty to a request.
use super::config::{Board, Config};
use super::gh::{Api, Meta, Q, Store, Unknown, is_unresolved};
use super::item::*;
use super::read::{self, FIELD_VALUES, PROJECT};
use anyhow::{Context, Result, bail};
use serde_json::{Value, json};

/// The Status option a status argument means on board `b`: (field id, option id, option name).
pub fn plan(b: &Board, meta: &Meta, status: &str) -> Result<(String, String, String)> {
    let f = meta.select_field(&b.key, "Status")?;
    let Some(name) = status_arg(b, meta, status) else {
        let have: Vec<&str> = f.options.iter().map(|o| o.name.as_str()).collect();
        return Err(
            Unknown(format!("board {} has no status {status:?}; its Status options are {}", b.key, have.join(", "))).into()
        );
    };
    let o = f.need(&b.key, name)?;
    Ok((f.id.clone(), o.id.clone(), o.name.clone()))
}

/// One mutation.
#[derive(Clone, Debug)]
pub enum M {
    Add {
        project: String,
        content: String,
    },
    Status {
        project: String,
        item: String,
        field: String,
        option: String,
    },
    /// To the top of the board, or after another card.
    Move {
        project: String,
        item: String,
        after: Option<String>,
    },
    Close {
        issue: String,
    },
    Reopen {
        issue: String,
    },
    Assign {
        issue: String,
        user: String,
    },
    Unassign {
        issue: String,
        user: String,
    },
    AddSub {
        parent: String,
        child: String,
    },
    RemoveSub {
        parent: String,
        child: String,
    },
    Comment {
        subject: String,
        body: String,
    },
    Body {
        issue: String,
        body: String,
    },
}

fn render(q: &mut Q, m: &M) -> String {
    let mut id = |v: &str| q.var("ID!", v.to_string());
    let done = "{ clientMutationId }";
    match m {
        M::Add { project, content } => {
            let (p, c) = (id(project), id(content));
            format!("addProjectV2ItemById(input: {{ projectId: {p}, contentId: {c} }}) {{ item {{ id }} }}")
        }
        M::Status { project, item, field, option } => {
            let (p, i, f) = (id(project), id(item), id(field));
            let o = q.var("String!", option.clone());
            format!(
                "updateProjectV2ItemFieldValue(input: {{ projectId: {p}, itemId: {i}, fieldId: {f}, \
                 value: {{ singleSelectOptionId: {o} }} }}) {done}"
            )
        }
        M::Move { project, item, after } => {
            let (p, i) = (id(project), id(item));
            let a = after.as_ref().map(|a| format!(", afterId: {}", id(a))).unwrap_or_default();
            format!("updateProjectV2ItemPosition(input: {{ projectId: {p}, itemId: {i}{a} }}) {done}")
        }
        M::Close { issue } => format!("closeIssue(input: {{ issueId: {}, stateReason: COMPLETED }}) {done}", id(issue)),
        M::Reopen { issue } => format!("reopenIssue(input: {{ issueId: {} }}) {done}", id(issue)),
        M::Assign { issue, user } => {
            let (i, u) = (id(issue), id(user));
            format!("addAssigneesToAssignable(input: {{ assignableId: {i}, assigneeIds: [{u}] }}) {done}")
        }
        M::Unassign { issue, user } => {
            let (i, u) = (id(issue), id(user));
            format!("removeAssigneesFromAssignable(input: {{ assignableId: {i}, assigneeIds: [{u}] }}) {done}")
        }
        M::AddSub { parent, child } => {
            let (p, c) = (id(parent), id(child));
            format!("addSubIssue(input: {{ issueId: {p}, subIssueId: {c}, replaceParent: true }}) {done}")
        }
        M::RemoveSub { parent, child } => {
            let (p, c) = (id(parent), id(child));
            format!("removeSubIssue(input: {{ issueId: {p}, subIssueId: {c} }}) {done}")
        }
        M::Comment { subject, body } => {
            let s = id(subject);
            let b = q.var("String!", body.clone());
            format!("addComment(input: {{ subjectId: {s}, body: {b} }}) {done}")
        }
        M::Body { issue, body } => {
            let i = id(issue);
            let b = q.var("String!", body.clone());
            format!("updateIssue(input: {{ id: {i}, body: {b} }}) {done}")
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

fn user_query(q: &mut Q, login: &str) -> String {
    format!("u: user(login: {}) {{ id }}", q.var("String!", login.to_string()))
}

fn id_at(v: &Value, what: &str) -> Result<String> {
    v["id"].as_str().map(String::from).with_context(|| format!("{what} not found"))
}

/// The last card on board `b`, in board order.
fn last_card(store: &Store, b: &Board) -> Result<Option<String>> {
    let meta = store.meta(b)?;
    let mut q = Q::default();
    let body = read::on_board(&mut q, b, &meta, "items(last: 1, orderBy: { field: POSITION, direction: ASC }) { nodes { id } }");
    let data = q.run(store.api, "query", &body).with_context(|| format!("finding the bottom of board {}", b.key))?;
    Ok(data[meta.owner_kind.as_str()]["projectV2"]["items"]["nodes"][0]["id"].as_str().map(String::from))
}

#[derive(Clone, Debug, PartialEq)]
pub enum Place {
    Top,
    Bottom,
    After(Ref),
}

pub struct SetArgs<'a> {
    pub status: Option<String>,
    pub place: Option<Place>,
    pub board: Option<&'a str>,
    /// `Some(None)`: remove the parent.
    pub parent: Option<Option<Ref>>,
    /// `Some(true)`: assign the founder; `Some(false)`: unassign.
    pub founder: Option<bool>,
}

pub fn set(cfg: &Config, store: &Store, r: &Ref, a: &SetArgs) -> Result<String> {
    let api = store.api;
    let cards = format!("projectItems(first: 20) {{ nodes {{ id {PROJECT} {FIELD_VALUES} }} }}");
    let sel =
        format!("id title state repository {{ nameWithOwner }} parent {{ id number repository {{ nameWithOwner }} }} {cards}");
    let mut q = Q::default();
    let mut body = issue_query(&mut q, r, "i", &sel);
    if let Some(Some(p)) = &a.parent {
        body += &format!(" {}", issue_query(&mut q, p, "p", "id"));
    }
    if let Some(Place::After(x)) = &a.place {
        body += &format!(" {}", issue_query(&mut q, x, "x", &cards));
    }
    if a.founder.is_some() {
        body += &format!(" {}", user_query(&mut q, cfg.founder()?));
    }
    let data = q.run(api, "query", &body).with_context(|| r.show(None))?;
    let issue = &data["i"]["issue"];
    let issue_id = id_at(issue, &r.show(None))?;
    let repo = issue["repository"]["nameWithOwner"].as_str().unwrap_or("").to_string();
    let me = Ref::from_repo(&repo, r.number);
    let mut on = read::on_boards(cfg, &issue["projectItems"]);
    let b = choose(cfg, a.board, &on.iter().map(|(b, _, _)| *b).collect::<Vec<_>>(), &repo)?;
    let status = match &a.status {
        Some(s) => Some(store.with_meta(b, |m| plan(b, m, s))?),
        None => None,
    };
    let is_foreign = read::foreign(cfg, &repo).iter().any(|x| x.key == b.key);
    if !on.iter().any(|(x, _, _)| x.key == b.key) && is_foreign {
        // The issue cannot see this board; the board can see the issue.
        on.extend(
            read::from_boards(store, &[b], &me)?
                .into_iter()
                .map(|(b, it)| (b, it.item_id, it.status.into_iter().map(|s| ("status".to_string(), s)).collect())),
        );
    }
    let meta = store.meta(b)?;
    let existing = on.iter().find(|(x, _, _)| x.key == b.key);
    let old_status = existing.and_then(|(_, _, v)| v.get("status").cloned());
    let (item, added) = match existing {
        Some((_, id, _)) => (id.clone(), false),
        None => {
            let reply = mutate(api, &[M::Add { project: meta.id.clone(), content: issue_id.clone() }])
                .with_context(|| format!("adding {} to board {}", r.show(None), b.key))?;
            (reply[0]["item"]["id"].as_str().context("the new item's id")?.to_string(), true)
        }
    };

    let mut ms = Vec::new();
    let mut open = issue["state"].as_str() != Some("CLOSED");
    if let Some((_, _, name)) = &status {
        let done = status_key(b, name) == "done";
        if done && open {
            ms.push(M::Close { issue: issue_id.clone() });
        } else if !done && !open {
            ms.push(M::Reopen { issue: issue_id.clone() });
        }
        open = !done;
    }
    if let Some((field, option, _)) = &status {
        ms.push(M::Status { project: meta.id.clone(), item: item.clone(), field: field.clone(), option: option.clone() });
    }
    if let Some(f) = a.founder {
        let user = id_at(&data["u"], cfg.founder()?)?;
        ms.push(if f { M::Assign { issue: issue_id.clone(), user } } else { M::Unassign { issue: issue_id.clone(), user } });
    }
    let mut parent = issue["parent"]["number"]
        .as_u64()
        .map(|n| Ref::from_repo(issue["parent"]["repository"]["nameWithOwner"].as_str().unwrap_or(""), n));
    match &a.parent {
        Some(Some(p)) => {
            ms.push(M::AddSub { parent: id_at(&data["p"]["issue"], &p.show(None))?, child: issue_id.clone() });
            parent = Some(p.clone());
        }
        Some(None) => {
            if let Some(pid) = issue["parent"]["id"].as_str() {
                ms.push(M::RemoveSub { parent: pid.into(), child: issue_id.clone() });
            }
            parent = None;
        }
        None => {}
    }
    // Where the card goes: as asked; a card moved into Todo goes to the bottom of it; a new card is
    // already at the bottom.
    let to_todo = status.as_ref().is_some_and(|(_, _, n)| status_key(b, n) == "todo")
        && old_status.as_deref().is_none_or(|o| status_key(b, o) != "todo");
    let place = a.place.clone().or(if to_todo { Some(Place::Bottom) } else { None });
    let after = match place {
        Some(Place::Top) => Some(None),
        Some(Place::Bottom) if !added => last_card(store, b)?.filter(|l| *l != item).map(Some),
        Some(Place::After(x)) => {
            let mut theirs = read::on_boards(cfg, &data["x"]["issue"]["projectItems"]);
            if is_foreign {
                theirs.extend(read::from_boards(store, &[b], &x)?.into_iter().map(|(b, it)| (b, it.item_id, Default::default())));
            }
            match theirs.into_iter().find(|(o, _, _)| o.key == b.key) {
                Some((_, id, _)) => Some(Some(id)),
                None => bail!("{} is not on board {}", x.show(None), b.key),
            }
        }
        _ => None,
    };
    if let Some(after) = after {
        ms.push(M::Move { project: meta.id.clone(), item: item.clone(), after });
    }
    if let Err(e) = mutate(api, &ms) {
        if !is_unresolved(&e) || status.is_none() {
            return Err(e.context(format!("writing {} on board {}", r.show(None), b.key)));
        }
        // The cached ids may be stale: fetch them again and write once more.
        store.refresh(b)?;
        let (field, option, _) = plan(b, &store.meta(b)?, a.status.as_deref().unwrap_or_default())?;
        let project = store.meta(b)?.id;
        let ms: Vec<M> = ms
            .into_iter()
            .map(|m| match m {
                M::Status { item, .. } => {
                    M::Status { project: project.clone(), item, field: field.clone(), option: option.clone() }
                }
                M::Move { item, after, .. } => M::Move { project: project.clone(), item, after },
                m => m,
            })
            .collect();
        mutate(api, &ms).with_context(|| format!("writing {} on board {}", r.show(None), b.key))?;
    }
    let it = Item {
        item_id: item,
        r#ref: Some(me),
        title: issue["title"].as_str().unwrap_or("").into(),
        open,
        parent,
        status: status.map(|(_, _, n)| n).or(old_status),
        ..Default::default()
    };
    let mut line = lines(&[row(cfg, b, &it)], true).remove(0);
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
    let id = id_at(issue, &r.show(None))?;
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
    pub status: String,
    pub top: bool,
    pub parent: Option<Ref>,
    pub founder: bool,
    pub labels: Vec<String>,
}

pub fn new(cfg: &Config, store: &Store, a: &NewArgs) -> Result<String> {
    let api = store.api;
    if a.title.trim().is_empty() {
        bail!("the title is empty");
    }
    let b = choose(cfg, a.board, &[], &a.repo)?;
    // Check every value before anything is created.
    store.with_meta(b, |m| plan(b, m, &a.status))?;
    let assignees: Vec<&str> = if a.founder { vec![cfg.founder()?] } else { vec![] };
    let parent = match &a.parent {
        Some(p) => {
            let mut q = Q::default();
            let body = issue_query(&mut q, p, "p", "id");
            Some(id_at(
                &q.run(api, "query", &body).with_context(|| format!("parent {}", p.show(None)))?["p"]["issue"],
                &p.show(None),
            )?)
        }
        None => None,
    };
    let body = json!({ "title": a.title, "body": a.body, "labels": a.labels, "assignees": assignees });
    let created = api
        .rest("POST", &format!("repos/{}/issues", a.repo), Some(&body))
        .with_context(|| format!("creating an issue in {}", a.repo))?;
    let (Some(id), Some(number), Some(url)) =
        (created["node_id"].as_str(), created["number"].as_u64(), created["html_url"].as_str())
    else {
        bail!("GitHub created an issue in {} but its reply lacks node_id, number or html_url", a.repo);
    };
    let shown = Ref::from_repo(&a.repo, number).show(cfg.org.as_deref());
    let finish = || -> Result<()> {
        let meta = store.meta(b)?;
        let mut ms = vec![M::Add { project: meta.id.clone(), content: id.into() }];
        if let Some(p) = &parent {
            ms.push(M::AddSub { parent: p.clone(), child: id.into() });
        }
        let item = mutate(api, &ms)?[0]["item"]["id"].as_str().context("the new item's id")?.to_string();
        let (field, option, _) = plan(b, &meta, &a.status)?;
        let mut ms = vec![M::Status { project: meta.id.clone(), item: item.clone(), field, option }];
        if a.top {
            ms.push(M::Move { project: meta.id.clone(), item, after: None });
        }
        mutate(api, &ms)?;
        Ok(())
    };
    finish().with_context(|| format!("{shown} was created ({url}) but putting it on board {} failed", b.key))?;
    Ok(format!("{shown}  {url}"))
}

/// Puts the open issues of the boards' repositories that are on no board at the bottom of Todo on
/// their home board. With `only`, just those issues (each must be open and on no board).
pub fn adopt(cfg: &Config, store: &Store, keys: &[String], only: &[Ref], dry: bool) -> Result<Vec<String>> {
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
        }
    }
    let mut rows = Vec::new();
    let mut plans = Vec::new();
    for l in &loose {
        let Some(b) = cfg.home(&l.r#ref.full()) else {
            bail!("no board holds {} by default (repos in pm.toml)", l.r#ref.full());
        };
        let meta = store.meta(b)?;
        let (field, option, name) = plan(b, &meta, "todo")?;
        let it =
            Item { r#ref: Some(l.r#ref.clone()), title: l.title.clone(), open: true, status: Some(name), ..Default::default() };
        rows.push(row(cfg, b, &it));
        plans.push((meta.id, l.node_id.clone(), field, option));
    }
    let mut out = lines(&rows, true);
    if dry {
        out.push(format!("{} to adopt (dry run: nothing written)", rows.len()));
        return Ok(out);
    }
    let adds: Vec<M> = plans.iter().map(|(p, c, _, _)| M::Add { project: p.clone(), content: c.clone() }).collect();
    let items = mutate(store.api, &adds).context("adding issues to their boards")?;
    let mut sets = Vec::new();
    for ((project, _, field, option), reply) in plans.into_iter().zip(&items) {
        let item = reply["item"]["id"].as_str().context("an added item's id")?.to_string();
        sets.push(M::Status { project, item, field, option });
    }
    mutate(store.api, &sets).context("setting the adopted cards' status")?;
    out.push(format!("{} adopted", rows.len()));
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pm::gh::parse_meta;
    use crate::pm::gh::tests::{Fake, board_reply};

    fn cfg() -> Config {
        Config::parse(
            "org = \"acme\"\nfounder = \"ana\"\n[[board]]\nkey = \"ops\"\nowner = \"acme\"\nnumber = 1\nrepos = [\"tools\"]\n\
             [[board]]\nkey = \"web\"\nowner = \"acme\"\nnumber = 2\nrepos = [\"site\"]\n",
            None,
        )
        .unwrap()
    }

    #[test]
    fn plans_the_status() {
        let c = cfg();
        let b = c.board("ops").unwrap();
        let m = parse_meta(&board_reply("Organization")).unwrap();
        assert_eq!(plan(b, &m, "doing").unwrap(), ("FS".into(), "s2".into(), "Doing".into()));
        let e = plan(b, &m, "later").unwrap_err();
        assert_eq!(e.to_string(), "board ops has no status \"later\"; its Status options are Todo, Doing, Waiting, Done");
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
        let mut q = Q::default();
        assert_eq!(
            render(&mut q, &M::Move { project: "P".into(), item: "I".into(), after: None }),
            "updateProjectV2ItemPosition(input: { projectId: $v0, itemId: $v1 }) { clientMutationId }"
        );
    }

    fn issue(state: &str, status: &str) -> Value {
        json!({ "i": { "issue": {
            "id": "I_9", "title": "Sample card", "state": state,
            "repository": { "nameWithOwner": "acme/tools" }, "parent": null,
            "projectItems": { "nodes": [ { "id": "PVTI_1", "project": { "id": "P1", "number": 1, "owner": { "login": "acme" } },
                "fieldValues": { "nodes": [ { "name": status, "field": { "name": "Status" } } ] } } ] } } },
            "u": { "id": "U_ana" } })
    }

    #[test]
    fn done_closes_and_founder_assigns() {
        let c = cfg();
        let dir = tempfile::tempdir().unwrap();
        let fake = Fake::new(vec![issue("OPEN", "Doing"), json!({ "b0": board_reply("Organization") }), json!({})]);
        let store = Store::new(&fake, dir.path().to_path_buf());
        let r = Ref::parse("tools#9", Some("acme")).unwrap();
        let a = SetArgs { status: Some("done".into()), place: None, board: None, parent: None, founder: Some(true) };
        assert_eq!(set(&c, &store, &r, &a).unwrap(), "ops  tools#9  done  Sample card  (closed)");
        let asked = fake.asked.borrow();
        let m = &asked[2].0;
        assert!(m.find("closeIssue").unwrap() < m.find("updateProjectV2ItemFieldValue").unwrap());
        assert!(m.contains("addAssigneesToAssignable") && !m.contains("Position"));
    }

    #[test]
    fn a_card_moved_into_todo_goes_to_the_bottom() {
        let c = cfg();
        let dir = tempfile::tempdir().unwrap();
        let last = json!({ "organization": { "projectV2": { "items": { "nodes": [ { "id": "PVTI_last" } ] } } } });
        let fake = Fake::new(vec![issue("CLOSED", "Done"), json!({ "b0": board_reply("Organization") }), last, json!({})]);
        let store = Store::new(&fake, dir.path().to_path_buf());
        let r = Ref::parse("tools#9", Some("acme")).unwrap();
        let a = SetArgs { status: Some("todo".into()), place: None, board: None, parent: None, founder: None };
        assert_eq!(set(&c, &store, &r, &a).unwrap(), "ops  tools#9  todo  Sample card");
        let asked = fake.asked.borrow();
        assert!(asked[2].0.contains("items(last: 1, orderBy: { field: POSITION, direction: ASC })"));
        assert!(asked[3].0.contains("reopenIssue") && asked[3].0.contains("afterId"));
        assert!(asked[3].1.as_object().unwrap().values().any(|v| v == "PVTI_last"));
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
}
