//! The commands that only read: ls, next, decisions, show, sub, boards, check.
use super::config::{Board, Config};
use super::gh::{Meta, Q, Store};
use super::item::*;
use anyhow::{Context, Result, bail};
use serde_json::Value;
use std::collections::BTreeMap;

/// What an issue says about itself, in every query that reads a card.
pub const CONTENT: &str = "content { __typename \
    ... on Issue { id number title state updatedAt repository { nameWithOwner } parent { number repository { nameWithOwner } } } \
    ... on PullRequest { id number title state updatedAt repository { nameWithOwner } } \
    ... on DraftIssue { title updatedAt } }";

/// An item's single-select values with their field names, for cards read from the issue's side.
pub const FIELD_VALUES: &str = "fieldValues(first: 30) { nodes { \
    ... on ProjectV2ItemFieldSingleSelectValue { name field { ... on ProjectV2FieldCommon { name } } } } }";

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

/// The selection for one card: its id, its Status, its content.
pub fn item_sel(q: &mut Q, meta: &Meta) -> String {
    let mut s = String::from("id ");
    if let Some(f) = meta.field("Status") {
        let v = q.var("String!", f.name.clone());
        s += &format!("st: fieldValueByName(name: {v}) {{ ... on ProjectV2ItemFieldSingleSelectValue {{ name }} }} ");
    }
    s + CONTENT
}

pub fn parse_item(n: &Value) -> Item {
    let mut it = Item { item_id: n["id"].as_str().unwrap_or("").into(), ..Default::default() };
    read_content(&mut it, &n["content"]);
    it.status = n["st"]["name"].as_str().map(String::from);
    it
}

/// One filter on one board, and how many of its cards to fetch, from the top of the board.
pub struct Ask<'a> {
    pub board: &'a Board,
    pub label: String,
    pub filter: String,
    pub limit: usize,
}

/// An ask's answer: how many cards GitHub counted, and the first ones in board order.
pub struct Found<'a> {
    pub board: &'a Board,
    pub label: String,
    pub total: usize,
    pub items: Vec<Item>,
}

/// Runs every ask in one request per page, each in board order (position), following cursors up to
/// its limit.
pub fn fetch<'a>(store: &Store, asks: Vec<Ask<'a>>) -> Result<Vec<Found<'a>>> {
    let boards: Vec<&Board> = asks.iter().map(|a| a.board).collect();
    store.load(&boards)?;
    let mut found: Vec<Found> =
        asks.iter().map(|a| Found { board: a.board, label: a.label.clone(), total: 0, items: vec![] }).collect();
    let mut cursors: Vec<Option<String>> = vec![None; asks.len()];
    let mut todo: Vec<usize> = (0..asks.len()).collect();
    while !todo.is_empty() {
        let mut q = Q::default();
        let mut body = String::new();
        for &i in &todo {
            let a = &asks[i];
            let meta = store.meta(a.board)?;
            let fq = q.var("String!", a.filter.clone());
            let first = q.var("Int!", (a.limit - found[i].items.len()).clamp(0, 100));
            let after = q.var("String", cursors[i].clone());
            let sel = item_sel(&mut q, &meta);
            let inner = format!(
                "items(first: {first}, after: {after}, query: {fq}, orderBy: {{ field: POSITION, direction: ASC }}) \
                 {{ totalCount pageInfo {{ hasNextPage endCursor }} nodes {{ {sel} }} }}"
            );
            body += &format!("a{i}: {} ", on_board(&mut q, a.board, &meta, &inner));
        }
        let mut keys: Vec<&str> = todo.iter().map(|&i| asks[i].board.key.as_str()).collect();
        keys.dedup();
        let data = q.run(store.api, "query", &body).with_context(|| format!("listing board {}", keys.join(", ")))?;
        let mut next = Vec::new();
        for &i in &todo {
            let items = &data[format!("a{i}")]["projectV2"]["items"];
            found[i].total = items["totalCount"].as_u64().unwrap_or(0) as usize;
            found[i].items.extend(items["nodes"].as_array().into_iter().flatten().map(parse_item));
            cursors[i] = items["pageInfo"]["endCursor"].as_str().map(String::from);
            let more = items["pageInfo"]["hasNextPage"].as_bool().unwrap_or(false);
            if more && found[i].items.len() < asks[i].limit {
                next.push(i);
            } else if more && asks[i].limit >= 1000 {
                eprintln!(
                    "uni pm: board {}: {} match {:?}; read the first {}",
                    asks[i].board.key, found[i].total, asks[i].filter, asks[i].limit
                );
            }
        }
        todo = next;
    }
    Ok(found)
}

/// One ask per status per board, `limit` cards each; boards that cannot match are left out.
pub fn asks<'a>(
    store: &Store,
    boards: &[&'a Board],
    statuses: &[String],
    rest: &str,
    closed: bool,
    limit: usize,
) -> Result<Vec<Ask<'a>>> {
    store.load(boards)?;
    let mut out = Vec::new();
    for b in boards {
        match queries(b, &store.meta(b)?, statuses, rest, closed) {
            Ok(qs) => out.extend(qs.into_iter().map(|(label, filter)| Ask { board: b, label, filter, limit })),
            Err(why) if boards.len() == 1 => bail!("{why}"),
            Err(why) => eprintln!("uni pm: {why}; left out"),
        }
    }
    Ok(out)
}

/// Each board's count of cards by status.
type Counts = Vec<(String, Vec<(String, usize)>)>;

/// Rows in answer order, the counts for the summary, and the total.
fn rows_of(cfg: &Config, found: &[Found]) -> (Vec<Row>, Counts, usize) {
    let mut rows = Vec::new();
    let mut counts: Counts = Vec::new();
    let mut total = 0;
    for f in found {
        rows.extend(f.items.iter().map(|it| row(cfg, f.board, it)));
        total += f.total;
        match counts.iter_mut().find(|(k, _)| *k == f.board.key) {
            Some((_, c)) => c.push((f.label.clone(), f.total)),
            None => counts.push((f.board.key.clone(), vec![(f.label.clone(), f.total)])),
        }
    }
    (rows, counts, total)
}

/// `ls`: per board, Doing, then Todo, then Waiting, each in board order; the first `n` of each board.
pub fn ls(
    cfg: &Config,
    store: &Store,
    boards: &[&Board],
    statuses: &[String],
    rest: &str,
    closed: bool,
    n: usize,
) -> Result<Vec<String>> {
    let found = fetch(store, asks(store, boards, statuses, rest, closed, n)?)?;
    let (all, counts, total) = rows_of(cfg, &found);
    let mut rows = Vec::new();
    for b in boards {
        rows.extend(all.iter().filter(|r| r.board == b.key).take(n).cloned());
    }
    let mut out = lines(&rows, boards.len() > 1);
    out.push(summary(rows.len(), total, &counts));
    Ok(out)
}

/// `next`: the top Todo card of each board.
pub fn next(cfg: &Config, store: &Store, boards: &[&Board]) -> Result<Vec<String>> {
    let found = fetch(store, asks(store, boards, &["todo".into()], "", false, 1)?)?;
    let (rows, _, _) = rows_of(cfg, &found);
    if rows.is_empty() {
        bail!("no Todo card on {}", boards.iter().map(|b| b.key.as_str()).collect::<Vec<_>>().join(", "));
    }
    Ok(lines(&rows, boards.len() > 1))
}

/// `decisions`: open cards assigned to the founder: Doing, then Todo, then Waiting; boards in config
/// order; each board in its own order.
pub fn decisions(cfg: &Config, store: &Store, n: usize) -> Result<Vec<String>> {
    let login = cfg.founder()?;
    let boards = cfg.select(&[])?;
    let statuses: Vec<String> = ["doing", "todo", "waiting"].map(String::from).to_vec();
    let found = fetch(store, asks(store, &boards, &statuses, &format!("assignee:{login}"), false, n)?)?;
    let (mut rows, counts, total) = rows_of(cfg, &found);
    rows.sort_by_key(|r| status_rank(&r.status));
    rows.truncate(n);
    let mut out = lines(&rows, true);
    out.push(summary(rows.len(), total, &counts));
    Ok(out)
}

/// The board a project item is on, if pm.toml lists it.
pub fn board_of<'c>(cfg: &'c Config, project: &Value) -> Option<&'c Board> {
    let owner = project["owner"]["login"].as_str()?;
    let number = project["number"].as_u64()?;
    cfg.board.iter().find(|b| b.owner.eq_ignore_ascii_case(owner) && b.number == number)
}

pub fn show(cfg: &Config, store: &Store, r: &Ref, full: bool, comments: usize, today: &str) -> Result<Vec<String>> {
    let mut q = Q::default();
    let (ow, nm, n) = (q.var("String!", r.owner.clone()), q.var("String!", r.repo.clone()), q.var("Int!", r.number));
    let comments = if comments > 0 {
        let k = q.var("Int!", comments.min(100));
        format!("comments(last: {k}) {{ totalCount nodes {{ author {{ login }} createdAt body }} }}")
    } else {
        "comments { totalCount }".into()
    };
    let common = format!(
        "id number title state body updatedAt labels(first: 30) {{ nodes {{ name }} }} assignees(first: 10) {{ nodes {{ login }} }} \
         {comments} projectItems(first: 20) {{ nodes {{ id {PROJECT} {FIELD_VALUES} }} }}"
    );
    let body = format!(
        "repository(owner: {ow}, name: {nm}) {{ issueOrPullRequest(number: {n}) {{ __typename \
         ... on Issue {{ {common} parent {{ number repository {{ nameWithOwner }} }} subIssuesSummary {{ total completed }} }} \
         ... on PullRequest {{ {common} }} }} }}"
    );
    let data = q.run(store.api, "query", &body).with_context(|| r.show(None))?;
    let v = &data["repository"]["issueOrPullRequest"];
    if v.is_null() {
        bail!("{} not found", r.show(None));
    }
    let extra = from_boards(store, &foreign(cfg, &r.full()), r)?;
    Ok(render_show(cfg, r, v, &extra, full, today))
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
    let asks: Vec<Ask> = boards
        .iter()
        .map(|b| Ask { board: b, label: String::new(), filter: format!("repo:{}", r.full()), limit: 1000 })
        .collect();
    if asks.is_empty() {
        return Ok(vec![]);
    }
    let mut out = Vec::new();
    for f in fetch(store, asks)? {
        out.extend(f.items.into_iter().filter(|it| it.r#ref.as_ref().is_some_and(|x| same(x, r))).map(|it| (f.board, it)));
    }
    Ok(out)
}

fn names(v: &Value, list: &str, field: &str) -> Vec<String> {
    v[list]["nodes"].as_array().into_iter().flatten().filter_map(|n| n[field].as_str().map(String::from)).collect()
}

pub fn render_show(cfg: &Config, r: &Ref, v: &Value, extra: &[(&Board, Item)], full: bool, today: &str) -> Vec<String> {
    let org = cfg.org.as_deref();
    let y = year(today);
    let state = v["state"].as_str().unwrap_or("").to_ascii_lowercase();
    let mut out = vec![format!("{}  {state}  {}", r.show(org), v["title"].as_str().unwrap_or(""))];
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
    for (b, it) in extra {
        cards.push((b.key.clone(), Some(*b), it.status.iter().map(|s| ("status".to_string(), s.clone())).collect()));
    }
    if cards.is_empty() {
        out.push("  on no board".into());
    }
    for (key, b, values) in cards {
        let status = match (values.get("status"), b) {
            (Some(s), Some(b)) => status_key(b, s),
            (Some(s), None) => s.clone(),
            (None, _) => "-".into(),
        };
        let others: String = values.iter().filter(|(f, _)| *f != "status").map(|(f, val)| format!("  {f}={val}")).collect();
        out.push(format!("  {key}  {status}{others}"));
    }
    let mut facts = Vec::new();
    let assigned = names(v, "assignees", "login");
    if !assigned.is_empty() {
        facts.push(format!("assigned {}", assigned.join(", ")));
    }
    let labels = names(v, "labels", "name");
    if !labels.is_empty() {
        facts.push(format!("labels {}", labels.join(", ")));
    }
    facts.push(format!("updated {}", short_date(v["updatedAt"].as_str().unwrap_or(""), y)));
    facts.push(format!("comments {}", v["comments"]["totalCount"].as_u64().unwrap_or(0)));
    if let (Some(n), Some(repo)) = (v["parent"]["number"].as_u64(), v["parent"]["repository"]["nameWithOwner"].as_str()) {
        facts.push(format!("parent {}", Ref::from_repo(repo, n).show(org)));
    }
    if let Some(t) = v["subIssuesSummary"]["total"].as_u64().filter(|t| *t > 0) {
        let done = v["subIssuesSummary"]["completed"].as_u64().unwrap_or(0);
        facts.push(format!("sub-issues {} open of {t}", t - done));
    }
    out.push(format!("  {}", facts.join("  ")));
    out.push(String::new());
    let body = v["body"].as_str().unwrap_or("");
    let (top, left) = if full { (body.trim_end().to_string(), 0) } else { top_view(body) };
    out.extend(top.lines().map(String::from));
    if left > 0 {
        out.push(format!("(+{left} more characters: --full)"));
    }
    for c in v["comments"]["nodes"].as_array().into_iter().flatten() {
        let text = c["body"].as_str().unwrap_or("");
        let more = text.chars().count().saturating_sub(600);
        let cut: String = text.chars().take(600).collect();
        out.push(String::new());
        out.push(format!(
            "[comment {} {}]",
            c["author"]["login"].as_str().unwrap_or("ghost"),
            short_date(c["createdAt"].as_str().unwrap_or(""), y)
        ));
        out.extend(cut.trim_end().lines().map(String::from));
        if more > 0 {
            out.push(format!("(+{more} more characters)"));
        }
    }
    out
}

/// Every configured board an issue's project items put it on: the board, the item id, its values.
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

pub fn sub(cfg: &Config, api: &dyn super::gh::Api, r: &Ref, all: bool) -> Result<Vec<String>> {
    let mut rows = Vec::new();
    let mut after: Option<String> = None;
    let mut total;
    loop {
        let mut q = Q::default();
        let (ow, nm, n) = (q.var("String!", r.owner.clone()), q.var("String!", r.repo.clone()), q.var("Int!", r.number));
        let c = q.var("String", after.clone());
        let body = format!(
            "repository(owner: {ow}, name: {nm}) {{ issue(number: {n}) {{ subIssues(first: 100, after: {c}) {{ totalCount \
             pageInfo {{ hasNextPage endCursor }} nodes {{ number title state updatedAt repository {{ nameWithOwner }} \
             projectItems(first: 20) {{ nodes {{ id {PROJECT} {FIELD_VALUES} }} }} }} }} }} }}"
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
            let home = cfg.home(&it.r#ref.as_ref().map(Ref::full).unwrap_or_default()).map(|b| b.key.clone());
            let mut rw = match on.iter().find(|(b, _, _)| Some(&b.key) == home.as_ref()).or(on.first()) {
                Some((b, _, values)) => {
                    it.status = values.get("status").cloned();
                    row(cfg, b, &it)
                }
                None => Row { board: "-".into(), ..row(cfg, &Board::none(), &it) },
            };
            if !it.open {
                rw.status = "closed".into();
            }
            rows.push(rw);
        }
        after = s["pageInfo"]["endCursor"].as_str().map(String::from);
        if !s["pageInfo"]["hasNextPage"].as_bool().unwrap_or(false) {
            break;
        }
    }
    rows.sort_by_key(|r| status_rank(&r.status));
    let many = rows.iter().map(|r| &r.board).collect::<std::collections::BTreeSet<_>>().len() > 1;
    let mut out = lines(&rows, many);
    out.push(summary(rows.len(), total, &[]));
    Ok(out)
}

impl Board {
    /// A stand-in for an issue on no configured board.
    pub fn none() -> Board {
        Board { key: "-".into(), owner: String::new(), number: 0, repos: vec![], status: BTreeMap::new() }
    }
}

pub fn boards(cfg: &Config, store: &Store, keys: &[String]) -> Result<Vec<String>> {
    let boards = cfg.select(keys)?;
    store.load(&boards)?;
    let mut q = Q::default();
    let mut body = String::new();
    let mut opts: Vec<Vec<String>> = Vec::new();
    for (i, b) in boards.iter().enumerate() {
        let meta = store.meta(b)?;
        let all = q.var("String!", "is:open");
        let mut inner = format!("open: items(first: 0, query: {all}) {{ totalCount }} ");
        let mut names = Vec::new();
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
    let data = q.run(store.api, "query", &body).context("counting the boards' cards")?;
    let mut out = Vec::new();
    for (i, b) in boards.iter().enumerate() {
        let p = &data[format!("b{i}")]["projectV2"];
        let count = |a: &str| p[a]["totalCount"].as_u64().unwrap_or(0);
        let mut counts: BTreeMap<(usize, String), u64> = BTreeMap::new();
        for (j, o) in opts[i].iter().enumerate() {
            let k = match status_key(b, o).as_str() {
                "-" => "other".to_string(),
                k => k.to_string(),
            };
            *counts.entry((status_rank(&k), k)).or_default() += count(&format!("c{j}"));
        }
        if !opts[i].is_empty() {
            counts.insert((99, "no status".into()), count("none"));
        }
        let c: Vec<String> = counts.iter().filter(|(_, n)| **n > 0).map(|((_, s), n)| format!("{s} {n}")).collect();
        let c = if c.is_empty() { String::new() } else { format!(": {}", c.join(", ")) };
        out.push(format!("{}\t{}/{}\t{}\topen {}{c}", b.key, b.owner, b.number, store.meta(b)?.title, count("open")));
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
            let last = c.len() - 1;
            c.iter()
                .enumerate()
                .map(|(i, s)| if i < last { format!("{s}{}", " ".repeat(w[i] - s.chars().count() + 2)) } else { s.to_string() })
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
}

/// Pages through the open issues of `repos`, all repositories in one request per page.
pub fn loose(cfg: &Config, store: &Store, repos: &[String]) -> Result<Vec<Loose>> {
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
                 pageInfo {{ hasNextPage endCursor }} nodes {{ id number title updatedAt projectItems(first: 20) {{ nodes {{ {PROJECT} }} }} }} }} }} "
            );
        }
        let data = q.run(store.api, "query", &body).context("listing open issues")?;
        let mut next = Vec::new();
        for &i in &todo {
            let issues = &data[format!("r{i}")]["issues"];
            for n in issues["nodes"].as_array().into_iter().flatten() {
                if n["projectItems"]["nodes"].as_array().into_iter().flatten().any(|p| board_of(cfg, &p["project"]).is_some()) {
                    continue;
                }
                out.push(Loose {
                    r#ref: Ref::from_repo(&repos[i], n["number"].as_u64().unwrap_or(0)),
                    node_id: n["id"].as_str().unwrap_or("").into(),
                    title: n["title"].as_str().unwrap_or("").into(),
                    updated: n["updatedAt"].as_str().unwrap_or("").into(),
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
            asks.extend(foreign(cfg, repo).into_iter().map(|b| Ask {
                board: b,
                label: String::new(),
                filter: format!("is:open repo:{repo}"),
                limit: 10_000,
            }));
        }
    }
    if !asks.is_empty() {
        let held: Vec<Ref> = fetch(store, asks)?.into_iter().flat_map(|f| f.items).filter_map(|it| it.r#ref).collect();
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
    pub name: &'static str,
    pub count: usize,
    pub lines: Vec<String>,
}

/// Lines shown per finding.
const SHOWN: usize = 10;

pub fn check(cfg: &Config, store: &Store, keys: &[String], today: &str) -> Result<Vec<Finding>> {
    let boards = cfg.select(keys)?;
    store.load(&boards)?;
    let org = cfg.org.as_deref();
    let loose = loose(cfg, store, &repos_of(&boards))?;
    let lines_a: Vec<String> = loose
        .iter()
        .take(SHOWN)
        .map(|l| format!("{}\t{}\t{}", l.r#ref.show(org), short_date(&l.updated, year(today)), l.title))
        .collect();
    let mut findings = vec![Finding { name: "on no board", count: loose.len(), lines: align_tabs(&lines_a) }];

    // The board checks: every board, every question, one request.
    let week_ago = add_days(today, -7)?;
    let kinds = ["no status", "closed, not done", "done, still open", "doing, not updated in 7 days"];
    let mut asks = Vec::new();
    for b in &boards {
        let meta = store.meta(b)?;
        let (doing, done) = (status_option(b, &meta, "doing").map(fval), status_option(b, &meta, "done").map(fval));
        let filters = [
            meta.field("Status").map(|_| "is:open no:status".to_string()),
            Some(done.as_ref().map(|d| format!("is:closed -status:{d}")).unwrap_or_else(|| "is:closed".into())),
            done.as_ref().map(|d| format!("is:open status:{d}")),
            doing.as_ref().map(|d| format!("is:open status:{d} updated:<{week_ago}")),
        ];
        for (k, f) in kinds.iter().zip(filters) {
            if let Some(filter) = f {
                asks.push(Ask { board: b, label: k.to_string(), filter, limit: SHOWN });
            }
        }
    }
    let found = fetch(store, asks)?;
    for k in kinds {
        let mine: Vec<&Found> = found.iter().filter(|f| f.label == k).collect();
        let rows: Vec<Row> = mine.iter().flat_map(|f| f.items.iter().map(|it| row(cfg, f.board, it))).take(SHOWN).collect();
        findings.push(Finding { name: k, count: mine.iter().map(|f| f.total).sum(), lines: lines(&rows, true) });
    }
    Ok(findings)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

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

    #[test]
    fn ls_keeps_board_order_within_each_status() {
        use crate::pm::gh::tests::{Fake, board_reply};
        let cfg = Config::parse("org = \"acme\"\n[[board]]\nkey = \"ops\"\nowner = \"acme\"\nnumber = 1\n", None).unwrap();
        let dir = tempfile::tempdir().unwrap();
        let card = |n: u64, s: &str| {
            json!({ "id": format!("I{n}"), "st": { "name": s }, "content": {
            "number": n, "title": format!("Card {n}"), "state": "OPEN", "repository": { "nameWithOwner": "acme/tools" } } })
        };
        let page = |total: u64, nodes: Vec<Value>| {
            json!({ "projectV2": { "items": {
            "totalCount": total, "pageInfo": { "hasNextPage": total > nodes.len() as u64, "endCursor": "c" }, "nodes": nodes } } })
        };
        let fake = Fake::new(vec![
            json!({ "b0": board_reply("Organization") }),
            json!({ "a0": page(1, vec![card(7, "Doing")]), "a1": page(5, vec![card(3, "Todo"), card(1, "Todo")]) }),
        ]);
        let store = Store::new(&fake, dir.path().to_path_buf());
        let s = vec!["todo".to_string(), "doing".to_string()];
        let out = ls(&cfg, &store, &cfg.select(&[]).unwrap(), &s, "", false, 2).unwrap();
        assert_eq!(out, ["tools#7  doing  Card 7", "tools#3  todo   Card 3", "2 of 6 (ops: doing 1, todo 5)"].map(String::from));
        let asked = fake.asked.borrow();
        assert!(asked[1].0.contains("orderBy: { field: POSITION, direction: ASC }"));
        assert_eq!(asked[1].1["v0"], "is:open status:Doing");
    }
}
