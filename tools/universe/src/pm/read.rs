//! The commands that only read: ls, decisions, show, sub, boards, check.
use super::config::{Board, Config};
use super::gh::{Meta, Q, Store};
use super::item::*;
use anyhow::{Context, Result, bail};
use serde_json::{Value, json};
use std::collections::BTreeMap;

/// What an issue says about itself, in every query that reads a card.
pub const CONTENT: &str = "content { __typename \
    ... on Issue { id number title state updatedAt repository { nameWithOwner } parent { number repository { nameWithOwner } } } \
    ... on PullRequest { id number title state updatedAt repository { nameWithOwner } } \
    ... on DraftIssue { title updatedAt } }";

/// An item's field values with their field names, for cards read from the issue's side.
pub const FIELD_VALUES: &str = "fieldValues(first: 50) { nodes { \
    ... on ProjectV2ItemFieldSingleSelectValue { name field { ... on ProjectV2FieldCommon { name } } } \
    ... on ProjectV2ItemFieldDateValue { date field { ... on ProjectV2FieldCommon { name } } } } }";

pub const PROJECT: &str = "project { id number owner { ... on Organization { login } ... on User { login } } }";

/// Today, local time, `YYYY-MM-DD`.
pub fn today() -> Result<String> {
    let out = std::process::Command::new("date").arg("+%Y-%m-%d").output().context("running date")?;
    let t = String::from_utf8_lossy(&out.stdout).trim().to_string();
    parse_date(&t).context("reading today's date from date")?;
    Ok(t)
}

pub fn year(today: &str) -> &str {
    &today[..4]
}

/// `organization(login: $o) { projectV2(number: $n) { <inner> } }`.
pub fn on_board(q: &mut Q, b: &Board, meta: &Meta, inner: &str) -> String {
    let o = q.var("String!", b.owner.clone());
    let n = q.var("Int!", b.number);
    format!("{}(login: {o}) {{ projectV2(number: {n}) {{ {inner} }} }}", meta.owner_kind)
}

const STD_FIELDS: [(&str, &str); 4] = [("st", "Status"), ("pr", "Priority"), ("ow", "Owner"), ("du", "Due")];
const VALUE: &str = "{ ... on ProjectV2ItemFieldSingleSelectValue { name } ... on ProjectV2ItemFieldDateValue { date } }";

/// The selection for one item: its id, the standard fields the board has, the extra field, the content.
pub fn item_sel(q: &mut Q, meta: &Meta, extra: Option<&str>) -> String {
    let mut s = String::from("id ");
    for (alias, name) in STD_FIELDS {
        if let Some(f) = meta.field(name) {
            let v = q.var("String!", f.name.clone());
            s += &format!("{alias}: fieldValueByName(name: {v}) {VALUE} ");
        }
    }
    if let Some(f) = extra.and_then(|e| meta.field(e)) {
        let v = q.var("String!", f.name.clone());
        s += &format!("x0: fieldValueByName(name: {v}) {VALUE} ");
    }
    s + CONTENT
}

pub fn parse_item(n: &Value, extra: Option<&str>) -> Item {
    let mut it = Item { item_id: n["id"].as_str().unwrap_or("").into(), ..Default::default() };
    read_content(&mut it, &n["content"]);
    let mut names: Vec<(&str, String)> = STD_FIELDS.iter().map(|(a, f)| (*a, f.to_ascii_lowercase())).collect();
    if let Some(e) = extra {
        names.push(("x0", e.to_ascii_lowercase()));
    }
    for (alias, name) in names {
        if let Some(v) = n[alias]["name"].as_str().or(n[alias]["date"].as_str()) {
            it.values.insert(name, v.into());
        }
    }
    it
}

/// One board's matches: how many GitHub counted, and those fetched.
pub struct Found<'a> {
    pub board: &'a Board,
    pub total: usize,
    pub items: Vec<Item>,
}

/// Runs each board's filter, all boards in one request per page, following cursors up to `cap` items
/// per board.
pub fn fetch<'a>(store: &Store, asks: &[(&'a Board, String)], extra: Option<&str>, cap: usize) -> Result<Vec<Found<'a>>> {
    let boards: Vec<&Board> = asks.iter().map(|(b, _)| *b).collect();
    store.load(&boards)?;
    let mut found: Vec<Found> = asks.iter().map(|(b, _)| Found { board: b, total: 0, items: vec![] }).collect();
    let mut cursors: Vec<Option<String>> = vec![None; asks.len()];
    let mut todo: Vec<usize> = (0..asks.len()).collect();
    while !todo.is_empty() {
        let mut q = Q::default();
        let mut body = String::new();
        for &i in &todo {
            let (b, filter) = &asks[i];
            let meta = store.meta(b)?;
            let fq = q.var("String!", filter.clone());
            let first = q.var("Int!", (cap - found[i].items.len()).clamp(1, 100));
            let after = q.var("String", cursors[i].clone());
            let sel = item_sel(&mut q, &meta, extra);
            let inner = format!(
                "items(first: {first}, after: {after}, query: {fq}) {{ totalCount pageInfo {{ hasNextPage endCursor }} nodes {{ {sel} }} }}"
            );
            body += &format!("b{i}: {} ", on_board(&mut q, b, &meta, &inner));
        }
        let keys: Vec<&str> = todo.iter().map(|&i| asks[i].0.key.as_str()).collect();
        let data = q.run(store.api, "query", &body).with_context(|| format!("listing board {}", keys.join(", ")))?;
        let mut next = Vec::new();
        for &i in &todo {
            let items = &data[format!("b{i}")]["projectV2"]["items"];
            found[i].total = items["totalCount"].as_u64().unwrap_or(0) as usize;
            for n in items["nodes"].as_array().into_iter().flatten() {
                found[i].items.push(parse_item(n, extra));
            }
            let more = items["pageInfo"]["hasNextPage"].as_bool().unwrap_or(false);
            cursors[i] = items["pageInfo"]["endCursor"].as_str().map(String::from);
            if more && found[i].items.len() < cap {
                next.push(i);
            } else if more {
                eprintln!(
                    "uni pm: board {}: {} match; sorted the first {cap} (narrow the filter)",
                    asks[i].0.key, found[i].total
                );
            }
        }
        todo = next;
    }
    Ok(found)
}

/// Builds each board's filter, leaving out (and saying so) the boards that cannot match.
pub fn asks<'a>(store: &Store, boards: &[&'a Board], f: &Filter, quiet: bool) -> Result<Vec<(&'a Board, String)>> {
    store.load(boards)?;
    let mut out = Vec::new();
    for b in boards {
        match f.build(b, &store.meta(b)?)? {
            Ok(q) => out.push((*b, q)),
            Err(why) if !quiet => eprintln!("uni pm: {why}; left out"),
            Err(_) => {}
        }
    }
    Ok(out)
}

pub struct ListOpts {
    pub limit: usize,
    pub extra: Option<String>,
    pub json: bool,
    pub decisions: bool,
}

/// `ls` and `decisions`: rows from every board, sorted, cut to the limit, then a summary.
pub fn list(cfg: &Config, store: &Store, boards: &[&Board], f: &Filter, o: &ListOpts, today: &str) -> Result<Vec<String>> {
    let asks = asks(store, boards, f, o.decisions)?;
    if asks.is_empty() {
        bail!("no board can match this filter");
    }
    if let Some(e) = &o.extra
        && !asks.iter().any(|(b, _)| store.meta(b).map(|m| m.field(e).is_some()).unwrap_or(false))
    {
        bail!("no board listed has a field {e:?}");
    }
    let found = fetch(store, &asks, o.extra.as_deref(), 1000)?;
    let mut rows = Vec::new();
    let mut counts = Vec::new();
    let mut total = 0;
    for f in &found {
        let r: Vec<Row> = f.items.iter().map(|it| row(cfg, f.board, it, o.extra.as_deref())).collect();
        counts.push((f.board.key.clone(), status_counts(&r)));
        total += f.total;
        rows.extend(r);
    }
    if o.decisions {
        sort_decisions(&mut rows);
    } else {
        sort_rows(&mut rows);
    }
    rows.truncate(o.limit);
    if o.json {
        return Ok(rows.iter().map(json_line).collect());
    }
    let mut out = lines(&rows, boards.len() > 1, o.extra.is_some(), year(today));
    out.push(summary(rows.len(), total, &counts));
    Ok(out)
}

/// The board a project item is on, if pm.toml lists it.
pub fn board_of<'c>(cfg: &'c Config, project: &Value) -> Option<&'c Board> {
    let owner = project["owner"]["login"].as_str()?;
    let number = project["number"].as_u64()?;
    cfg.board.iter().find(|b| b.owner.eq_ignore_ascii_case(owner) && b.number == number)
}

pub struct ShowOpts {
    pub full: bool,
    pub comments: usize,
    pub json: bool,
}

pub fn show(cfg: &Config, store: &Store, r: &Ref, o: &ShowOpts, today: &str) -> Result<Vec<String>> {
    let api = store.api;
    let mut q = Q::default();
    let (ow, nm, n) = (q.var("String!", r.owner.clone()), q.var("String!", r.repo.clone()), q.var("Int!", r.number));
    let comments = if o.comments > 0 {
        let k = q.var("Int!", o.comments.min(100));
        format!("comments(last: {k}) {{ totalCount nodes {{ author {{ login }} createdAt body }} }}")
    } else {
        "comments { totalCount }".into()
    };
    let common = format!(
        "id number title state url body updatedAt labels(first: 30) {{ nodes {{ name }} }} {comments} \
         projectItems(first: 20) {{ nodes {{ id {PROJECT} {FIELD_VALUES} }} }}"
    );
    let body = format!(
        "repository(owner: {ow}, name: {nm}) {{ issueOrPullRequest(number: {n}) {{ __typename \
         ... on Issue {{ {common} parent {{ number repository {{ nameWithOwner }} }} subIssuesSummary {{ total completed }} }} \
         ... on PullRequest {{ {common} }} }} }}"
    );
    let data = q.run(api, "query", &body).with_context(|| r.show(None))?;
    let v = &data["repository"]["issueOrPullRequest"];
    if v.is_null() {
        bail!("{} not found", r.show(None));
    }
    let extra = from_boards(store, &foreign(cfg, &r.full()), r)?;
    Ok(render_show(cfg, r, v, &extra, o, today))
}

/// The boards GitHub will not name from an issue's side: an issue lists only the project items of
/// its repository's own owner, so a user's board is missing from an organization's issue.
pub fn foreign<'c>(cfg: &'c Config, repo: &str) -> Vec<&'c Board> {
    let owner = repo.split('/').next().unwrap_or("");
    cfg.board.iter().filter(|b| !b.owner.eq_ignore_ascii_case(owner)).collect()
}

pub fn same(a: &Ref, b: &Ref) -> bool {
    a.number == b.number && a.owner.eq_ignore_ascii_case(&b.owner) && a.repo.eq_ignore_ascii_case(&b.repo)
}

/// Issue `r`'s cards on `boards`, found from the boards' side (one request for all of them).
pub fn from_boards<'c>(store: &Store, boards: &[&'c Board], r: &Ref) -> Result<Vec<(&'c Board, Item)>> {
    if boards.is_empty() {
        return Ok(vec![]);
    }
    let asks: Vec<(&Board, String)> = boards.iter().map(|b| (*b, format!("repo:{}", r.full()))).collect();
    let mut out = Vec::new();
    for f in fetch(store, &asks, None, 1000)? {
        out.extend(f.items.into_iter().filter(|it| it.r#ref.as_ref().is_some_and(|x| same(x, r))).map(|it| (f.board, it)));
    }
    Ok(out)
}

pub fn render_show(cfg: &Config, r: &Ref, v: &Value, extra: &[(&Board, Item)], o: &ShowOpts, today: &str) -> Vec<String> {
    let org = cfg.org.as_deref();
    let y = year(today);
    let state = v["state"].as_str().unwrap_or("").to_ascii_lowercase();
    let title = v["title"].as_str().unwrap_or("");
    let mut boards = Vec::new();
    let mut cards: Vec<(String, Option<&Board>, BTreeMap<String, String>)> = Vec::new();
    for it in v["projectItems"]["nodes"].as_array().into_iter().flatten() {
        let values = read_field_values(&it["fieldValues"]);
        match board_of(cfg, &it["project"]) {
            Some(b) => cards.push((b.key.clone(), Some(b), values)),
            None => {
                let key = format!("{}/{}", it["project"]["owner"]["login"].as_str().unwrap_or("?"), it["project"]["number"]);
                cards.push((key, None, values));
            }
        }
    }
    cards.extend(extra.iter().map(|(b, it)| (b.key.clone(), Some(*b), it.values.clone())));
    for (key, b, values) in cards {
        let mut m = BTreeMap::new();
        for (k, val) in &values {
            let shown = match (k.as_str(), b) {
                ("status", Some(b)) => status_key(b, val),
                ("due", _) if !o.json => short_date(val, y),
                _ => val.clone(),
            };
            m.insert(k.clone(), shown);
        }
        boards.push((key, m));
    }
    let labels: Vec<&str> = v["labels"]["nodes"].as_array().into_iter().flatten().filter_map(|l| l["name"].as_str()).collect();
    let parent = (v["parent"]["number"].as_u64(), v["parent"]["repository"]["nameWithOwner"].as_str());
    let parent = match parent {
        (Some(n), Some(repo)) => Some(Ref::from_repo(repo, n).show(org)),
        _ => None,
    };
    let sub = v["subIssuesSummary"]["total"].as_u64().filter(|t| *t > 0).map(|t| {
        let done = v["subIssuesSummary"]["completed"].as_u64().unwrap_or(0);
        (t - done, t)
    });
    let body = v["body"].as_str().unwrap_or("");
    let (top, left) = if o.full { (body.trim_end().to_string(), 0) } else { top_view(body) };
    let comments: Vec<(String, String, String)> = v["comments"]["nodes"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|c| {
            let text = c["body"].as_str().unwrap_or("");
            let cut: String = text.chars().take(600).collect();
            let more = text.chars().count().saturating_sub(600);
            let cut = if more > 0 { format!("{}… (+{more})", cut.trim_end()) } else { cut.trim_end().to_string() };
            (c["author"]["login"].as_str().unwrap_or("ghost").to_string(), c["createdAt"].as_str().unwrap_or("").to_string(), cut)
        })
        .collect();
    let n_comments = v["comments"]["totalCount"].as_u64().unwrap_or(0);
    let updated = v["updatedAt"].as_str().unwrap_or("");
    if o.json {
        let j = json!({
            "ref": r.show(org), "title": title, "state": state, "url": v["url"],
            "boards": boards.iter().map(|(k, m)| { let mut o = json!(m); o["board"] = json!(k); o }).collect::<Vec<_>>(),
            "labels": labels, "updated": updated.get(..10), "comments": n_comments, "parent": parent,
            "sub_issues": sub.map(|(open, total)| json!({ "open": open, "total": total })),
            "top": top, "more": left,
            "last_comments": comments.iter().map(|(a, t, b)| json!({ "author": a, "at": t.get(..10), "body": b })).collect::<Vec<_>>(),
        });
        return vec![j.to_string()];
    }
    let mut out = vec![format!("{}  {state}  {title}", r.show(org))];
    if boards.is_empty() {
        out.push("  on no board".into());
    }
    for (k, m) in &boards {
        let get = |f: &str| m.get(f).cloned().unwrap_or_else(|| "-".into());
        let mut line = format!("  {k}  {}  {}  {}  {}", get("status"), get("priority"), get("due"), get("owner"));
        for (f, val) in m.iter().filter(|(f, _)| !["status", "priority", "due", "owner"].contains(&f.as_str())) {
            line += &format!("  {f}={val}");
        }
        out.push(line);
    }
    let mut facts = Vec::new();
    if !labels.is_empty() {
        facts.push(format!("labels {}", labels.join(", ")));
    }
    facts.push(format!("updated {}", short_date(updated, y)));
    facts.push(format!("comments {n_comments}"));
    if let Some(p) = &parent {
        facts.push(format!("parent {p}"));
    }
    if let Some((open, total)) = sub {
        facts.push(format!("sub-issues {open} open of {total}"));
    }
    out.push(format!("  {}", facts.join("  ")));
    out.push(String::new());
    if !top.is_empty() {
        out.extend(top.lines().map(String::from));
    }
    if left > 0 {
        out.push(format!("(+{left} more characters: --full)"));
    }
    for (a, t, b) in comments {
        out.push(String::new());
        out.push(format!("[comment {a} {}]", short_date(&t, y)));
        out.extend(b.lines().map(String::from));
    }
    out
}

/// Every configured board an issue's project items put it on, with its field values.
pub fn on_boards<'c>(cfg: &'c Config, items: &Value) -> Vec<(&'c Board, String, BTreeMap<String, String>)> {
    items["nodes"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|n| {
            let b = board_of(cfg, &n["project"])?;
            Some((b, n["id"].as_str().unwrap_or("").to_string(), read_field_values(&n["fieldValues"])))
        })
        .collect()
}

pub fn sub(cfg: &Config, api: &dyn super::gh::Api, r: &Ref, all: bool, json: bool, today: &str) -> Result<Vec<String>> {
    let mut rows = Vec::new();
    let mut after: Option<String> = None;
    let mut total;
    loop {
        let mut q = Q::default();
        let (ow, nm, n) = (q.var("String!", r.owner.clone()), q.var("String!", r.repo.clone()), q.var("Int!", r.number));
        let c = q.var("String", after.clone());
        let body = format!(
            "repository(owner: {ow}, name: {nm}) {{ issue(number: {n}) {{ subIssues(first: 100, after: {c}) {{ totalCount \
             pageInfo {{ hasNextPage endCursor }} nodes {{ id number title state updatedAt repository {{ nameWithOwner }} \
             parent {{ number repository {{ nameWithOwner }} }} projectItems(first: 20) {{ nodes {{ id {PROJECT} {FIELD_VALUES} }} }} }} }} }} }}"
        );
        let data = q.run(api, "query", &body).with_context(|| format!("sub-issues of {}", r.show(None)))?;
        let s = &data["repository"]["issue"]["subIssues"];
        total = s["totalCount"].as_u64().unwrap_or(0) as usize;
        for n in s["nodes"].as_array().into_iter().flatten() {
            let mut it = Item::default();
            read_content(&mut it, n);
            if !all && !it.open {
                continue;
            }
            let on = on_boards(cfg, &n["projectItems"]);
            let repo = it.r#ref.as_ref().map(Ref::full).unwrap_or_default();
            let home = cfg.home(&repo).map(|b| b.key.clone());
            let pick = on.iter().find(|(b, _, _)| Some(&b.key) == home.as_ref()).or(on.first());
            let mut rw = match pick {
                Some((b, id, values)) => {
                    it.item_id = id.clone();
                    it.values = values.clone();
                    row(cfg, b, &it, None)
                }
                None => {
                    let mut rw = row(cfg, &Board::none(), &it, None);
                    rw.board = "-".into();
                    rw
                }
            };
            if !it.open && rw.status == "-" {
                rw.status = "closed".into();
            }
            rw.parent = None;
            rows.push(rw);
        }
        after = s["pageInfo"]["endCursor"].as_str().map(String::from);
        if !s["pageInfo"]["hasNextPage"].as_bool().unwrap_or(false) {
            break;
        }
    }
    sort_rows(&mut rows);
    if json {
        return Ok(rows.iter().map(json_line).collect());
    }
    let many = rows.iter().map(|r| &r.board).collect::<std::collections::BTreeSet<_>>().len() > 1;
    let mut out = lines(&rows, many, false, year(today));
    out.push(summary(rows.len(), total, &[]));
    Ok(out)
}

impl Board {
    /// A stand-in for an issue on no configured board.
    pub fn none() -> Board {
        Board { key: "-".into(), owner: String::new(), number: 0, repos: vec![], status: BTreeMap::new() }
    }
}

pub fn boards(cfg: &Config, store: &Store, keys: &[String], json: bool) -> Result<Vec<String>> {
    let boards = cfg.select(keys)?;
    store.load(&boards)?;
    let mut q = Q::default();
    let mut body = String::new();
    let mut opts: Vec<Vec<String>> = Vec::new();
    for (i, b) in boards.iter().enumerate() {
        let meta = store.meta(b)?;
        let mut inner = String::new();
        let mut names = Vec::new();
        let all = q.var("String!", "is:open");
        inner += &format!("open: items(first: 0, query: {all}) {{ totalCount }} ");
        if let Some(f) = meta.field("Status") {
            for (j, o) in f.options.iter().enumerate() {
                let fq = q.var("String!", format!("is:open status:{}", fval(&o.name)));
                inner += &format!("c{j}: items(first: 0, query: {fq}) {{ totalCount }} ");
                names.push(o.name.clone());
            }
            let none = q.var("String!", "is:open no:status");
            inner += &format!("none: items(first: 0, query: {none}) {{ totalCount }} ");
        }
        opts.push(names);
        body += &format!("b{i}: {} ", on_board(&mut q, b, &meta, &inner));
    }
    let data = q.run(store.api, "query", &body).context("counting the boards' items")?;
    let mut out = Vec::new();
    for (i, b) in boards.iter().enumerate() {
        let p = &data[format!("b{i}")]["projectV2"];
        let count = |a: &str| p[a]["totalCount"].as_u64().unwrap_or(0);
        let mut counts: Vec<(String, u64)> =
            opts[i].iter().enumerate().map(|(j, o)| (status_key(b, o), count(&format!("c{j}")))).collect();
        counts.sort_by_key(|(s, _)| status_rank(s));
        if !opts[i].is_empty() {
            counts.push(("no status".into(), count("none")));
        }
        let title = store.meta(b)?.title;
        if json {
            let c: serde_json::Map<String, Value> = counts.iter().map(|(s, n)| (s.clone(), json!(n))).collect();
            out.push(
                json!({ "board": b.key, "project": format!("{}/{}", b.owner, b.number), "title": title, "open": count("open"), "status": c })
                    .to_string(),
            );
            continue;
        }
        let c: Vec<String> = counts.iter().filter(|(_, n)| *n > 0).map(|(s, n)| format!("{s} {n}")).collect();
        let c = if c.is_empty() { String::new() } else { format!(": {}", c.join(", ")) };
        out.push(format!("{}\t{}/{}\t{title}\topen {}{c}", b.key, b.owner, b.number, count("open")));
    }
    Ok(align_tabs(&out))
}

/// Aligns tab-separated columns with two spaces.
pub fn align_tabs(lines: &[String]) -> Vec<String> {
    let cells: Vec<Vec<&str>> = lines.iter().map(|l| l.split('\t').collect()).collect();
    let n = cells.iter().map(Vec::len).max().unwrap_or(0);
    let w: Vec<usize> =
        (0..n).map(|i| cells.iter().filter(|c| c.len() > i + 1).map(|c| c[i].chars().count()).max().unwrap_or(0)).collect();
    cells
        .iter()
        .map(|c| {
            c.iter()
                .enumerate()
                .map(
                    |(i, s)| {
                        if i + 1 < c.len() { format!("{s}{}", " ".repeat(w[i] - s.chars().count() + 2)) } else { s.to_string() }
                    },
                )
                .collect()
        })
        .collect()
}

/// An open issue in a board's repositories that is on none of the configured boards.
pub struct Loose {
    pub r#ref: Ref,
    pub node_id: String,
    pub title: String,
    pub updated: String,
    pub labels: Vec<String>,
}

/// Pages through the open issues of `repos`, all repositories in one request per page.
pub fn loose(cfg: &Config, store: &Store, repos: &[String]) -> Result<Vec<Loose>> {
    let api = store.api;
    let mut out = Vec::new();
    let mut cursors: Vec<Option<String>> = vec![None; repos.len()];
    let mut todo: Vec<usize> = (0..repos.len()).collect();
    while !todo.is_empty() {
        let mut q = Q::default();
        let mut body = String::new();
        for &i in &todo {
            let (o, n) = repos[i].split_once('/').context("repository is owner/name")?;
            let (o, n, c) = (q.var("String!", o), q.var("String!", n), q.var("String", cursors[i].clone()));
            body += &format!(
                "r{i}: repository(owner: {o}, name: {n}) {{ issues(first: 100, after: {c}, states: OPEN) {{ \
                 pageInfo {{ hasNextPage endCursor }} nodes {{ id number title updatedAt labels(first: 30) {{ nodes {{ name }} }} \
                 projectItems(first: 20) {{ nodes {{ {PROJECT} }} }} }} }} }} "
            );
        }
        let data = q.run(api, "query", &body).context("listing open issues")?;
        let mut next = Vec::new();
        for &i in &todo {
            let issues = &data[format!("r{i}")]["issues"];
            for n in issues["nodes"].as_array().into_iter().flatten() {
                let on =
                    n["projectItems"]["nodes"].as_array().into_iter().flatten().any(|p| board_of(cfg, &p["project"]).is_some());
                if on {
                    continue;
                }
                out.push(Loose {
                    r#ref: Ref::from_repo(&repos[i], n["number"].as_u64().unwrap_or(0)),
                    node_id: n["id"].as_str().unwrap_or("").into(),
                    title: n["title"].as_str().unwrap_or("").into(),
                    updated: n["updatedAt"].as_str().unwrap_or("").into(),
                    labels: n["labels"]["nodes"]
                        .as_array()
                        .into_iter()
                        .flatten()
                        .filter_map(|l| l["name"].as_str().map(String::from))
                        .collect(),
                });
            }
            cursors[i] = issues["pageInfo"]["endCursor"].as_str().map(String::from);
            if issues["pageInfo"]["hasNextPage"].as_bool().unwrap_or(false) {
                next.push(i);
            }
        }
        todo = next;
    }
    // Boards of another owner do not show from the issue's side: ask them which of these they hold.
    let mut asks = Vec::new();
    for repo in repos {
        if out.iter().any(|l| l.r#ref.full().eq_ignore_ascii_case(repo)) {
            asks.extend(foreign(cfg, repo).into_iter().map(|b| (b, format!("is:open repo:{repo}"))));
        }
    }
    if !asks.is_empty() {
        let held: Vec<Ref> =
            fetch(store, &asks, None, 10_000)?.into_iter().flat_map(|f| f.items).filter_map(|it| it.r#ref).collect();
        out.retain(|l| !held.iter().any(|h| same(h, &l.r#ref)));
    }
    Ok(out)
}

/// Every repository the boards hold, once.
pub fn repos_of(boards: &[&Board]) -> Vec<String> {
    let mut v: Vec<String> = boards.iter().flat_map(|b| b.repos.iter().cloned()).collect();
    v.sort_by_key(|r| r.to_ascii_lowercase());
    v.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
    v
}

pub struct Finding {
    pub name: String,
    pub count: usize,
    pub lines: Vec<String>,
}

pub struct CheckOpts {
    pub limit: usize,
    pub bodies: bool,
    pub json: bool,
}

pub fn check(cfg: &Config, store: &Store, keys: &[String], o: &CheckOpts, today: &str) -> Result<Vec<Finding>> {
    let (n, bodies, json) = (o.limit, o.bodies, o.json);
    let boards = cfg.select(keys)?;
    store.load(&boards)?;
    let y = year(today);
    let org = cfg.org.as_deref();
    let mut findings = Vec::new();

    let loose = loose(cfg, store, &repos_of(&boards))?;
    let mut f = Finding { name: "on no board".into(), count: loose.len(), lines: vec![] };
    for l in loose.iter().take(n) {
        f.lines.push(if json {
            json!({ "finding": f.name, "ref": l.r#ref.show(org), "title": l.title, "updated": l.updated.get(..10) }).to_string()
        } else {
            format!("{}\t{}\t{}", l.r#ref.show(org), short_date(&l.updated, y), l.title)
        });
    }
    if !json {
        f.lines = align_tabs(&f.lines);
    }
    findings.push(f);

    // The board checks: every board, every question, one request.
    let week_ago = add_days(today, -7)?;
    let kinds: [(&str, &str); 5] = [
        ("ns", "no status"),
        ("st", "doing, not updated in 7 days"),
        ("du", "past due, not done"),
        ("cl", "closed, not done"),
        ("od", "done, still open"),
    ];
    let mut q = Q::default();
    let mut body = String::new();
    let mut asked: Vec<(usize, &str)> = Vec::new();
    for (i, b) in boards.iter().enumerate() {
        let meta = store.meta(b)?;
        let doing = status_option(b, &meta, "doing").map(fval);
        let done = status_option(b, &meta, "done").map(fval);
        let has_status = meta.field("Status").is_some();
        let due = meta.field("Due").map(|f| f.name.to_ascii_lowercase());
        let mut inner = String::new();
        for (alias, _) in kinds {
            let filter = match alias {
                "ns" if has_status => Some("is:open no:status".to_string()),
                "st" => doing.as_ref().map(|d| format!("is:open status:{d} updated:<{week_ago}")),
                "du" => due.as_ref().map(|f| {
                    format!("is:open {f}:<{today}{}", done.as_ref().map(|d| format!(" -status:{d}")).unwrap_or_default())
                }),
                "cl" => Some(match &done {
                    Some(d) => format!("is:closed -status:{d}"),
                    None => "is:closed".into(),
                }),
                "od" => done.as_ref().map(|d| format!("is:open status:{d}")),
                _ => None,
            };
            let Some(filter) = filter else { continue };
            let fq = q.var("String!", filter);
            let first = q.var("Int!", n.min(100));
            let sel = item_sel(&mut q, &meta, None);
            inner += &format!("{alias}: items(first: {first}, query: {fq}) {{ totalCount nodes {{ {sel} }} }} ");
            asked.push((i, alias));
        }
        if !inner.is_empty() {
            body += &format!("b{i}: {} ", on_board(&mut q, b, &meta, &inner));
        }
    }
    let data = if body.is_empty() { Value::Null } else { q.run(store.api, "query", &body).context("checking the boards")? };
    for (alias, name) in kinds {
        let mut count = 0;
        let mut rows = Vec::new();
        for &(i, a) in asked.iter().filter(|(_, a)| *a == alias) {
            let items = &data[format!("b{i}")]["projectV2"][a];
            count += items["totalCount"].as_u64().unwrap_or(0) as usize;
            for node in items["nodes"].as_array().into_iter().flatten() {
                rows.push(row(cfg, boards[i], &parse_item(node, None), None));
            }
        }
        sort_rows(&mut rows);
        rows.truncate(n);
        let lines = if json {
            rows.iter()
                .map(|r| {
                    let mut v: Value = serde_json::from_str(&json_line(r)).unwrap_or_default();
                    v["finding"] = json!(name);
                    v.to_string()
                })
                .collect()
        } else {
            super::item::lines(&rows, true, false, y)
        };
        findings.push(Finding { name: name.into(), count, lines });
    }

    if bodies {
        findings.push(big_tops(cfg, store, &boards, n, json)?);
    }
    Ok(findings)
}

/// Open cards whose top block is over 2,000 characters. Reads every open card's body.
fn big_tops(cfg: &Config, store: &Store, boards: &[&Board], n: usize, json: bool) -> Result<Finding> {
    let name = "top block over 2,000 characters";
    let mut hits: Vec<(String, String, usize)> = Vec::new();
    for b in boards {
        let meta = store.meta(b)?;
        let mut after: Option<String> = None;
        loop {
            let mut q = Q::default();
            let c = q.var("String", after.clone());
            let fq = q.var("String!", "is:open");
            let inner = format!(
                "items(first: 50, after: {c}, query: {fq}) {{ pageInfo {{ hasNextPage endCursor }} nodes {{ content {{ \
                 ... on Issue {{ number body repository {{ nameWithOwner }} }} }} }} }}"
            );
            let body = on_board(&mut q, b, &meta, &inner);
            let data = q.run(store.api, "query", &body).with_context(|| format!("reading the bodies on board {}", b.key))?;
            let items = &data[meta.owner_kind.as_str()]["projectV2"]["items"];
            for node in items["nodes"].as_array().into_iter().flatten() {
                let c = &node["content"];
                let (Some(num), Some(repo), Some(text)) =
                    (c["number"].as_u64(), c["repository"]["nameWithOwner"].as_str(), c["body"].as_str())
                else {
                    continue;
                };
                let top = split_top(text).0.unwrap_or(text).trim();
                let len = top.chars().count();
                if len > 2000 {
                    hits.push((b.key.clone(), Ref::from_repo(repo, num).show(cfg.org.as_deref()), len));
                }
            }
            after = items["pageInfo"]["endCursor"].as_str().map(String::from);
            if !items["pageInfo"]["hasNextPage"].as_bool().unwrap_or(false) {
                break;
            }
        }
    }
    hits.sort_by_key(|h| std::cmp::Reverse(h.2));
    let count = hits.len();
    let lines = hits
        .iter()
        .take(n)
        .map(|(k, r, len)| {
            if json {
                json!({ "finding": name, "board": k, "ref": r, "characters": len }).to_string()
            } else {
                format!("{k}\t{r}\t{len} characters")
            }
        })
        .collect::<Vec<_>>();
    Ok(Finding { name: name.into(), count, lines: if json { lines } else { align_tabs(&lines) } })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn boards_of_another_owner_are_foreign() {
        let cfg = Config::parse(
            "[[board]]\nkey = \"org\"\nowner = \"acme\"\nnumber = 1\n[[board]]\nkey = \"me\"\nowner = \"ana\"\nnumber = 1\n",
            None,
        )
        .unwrap();
        let keys = |v: Vec<&Board>| v.iter().map(|b| b.key.clone()).collect::<Vec<_>>();
        assert_eq!(keys(foreign(&cfg, "ACME/tools")), ["me"]);
        assert_eq!(keys(foreign(&cfg, "ana/notes")), ["org"]);
        let a = Ref::parse("Acme/Tools#3", None).unwrap();
        assert!(same(&a, &Ref::from_repo("acme/tools", 3)) && !same(&a, &Ref::from_repo("acme/tools", 4)));
        let project = json!({ "number": 1, "owner": { "login": "ANA" } });
        assert_eq!(board_of(&cfg, &project).unwrap().key, "me");
    }

    #[test]
    fn aligns_tab_columns() {
        let got = align_tabs(&["a\tbb\tlast one".into(), "ccc\td\te".into()]);
        assert_eq!(got, ["a    bb  last one", "ccc  d   e"]);
    }
}
