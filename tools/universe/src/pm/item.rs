//! The pure part of `uni pm`: references, cards, filters, lines, dates and card bodies.
use super::config::{Board, Config, STATUSES};
use super::gh::Meta;
use anyhow::{Result, bail};
use serde_json::Value;
use std::collections::BTreeMap;

/// An issue or pull request: owner, repository, number.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Ref {
    pub owner: String,
    pub repo: String,
    pub number: u64,
}

impl Ref {
    /// `tools#9`, `acme/tools#9`, or an issue or pull request URL.
    pub fn parse(s: &str, org: Option<&str>) -> Result<Ref> {
        let s = s.trim();
        let url = s.trim_start_matches("https://").trim_start_matches("http://");
        if let Some(rest) = url.strip_prefix("github.com/") {
            let parts: Vec<&str> = rest.split(['/', '#', '?']).collect();
            if parts.len() >= 4
                && (parts[2] == "issues" || parts[2] == "pull")
                && let Ok(n) = parts[3].parse()
            {
                return Ok(Ref { owner: parts[0].into(), repo: parts[1].into(), number: n });
            }
            bail!("{s:?} is not an issue or pull request URL");
        }
        let Some((repo, n)) = s.rsplit_once('#') else { bail!("{s:?}: write an issue as repo#n, owner/repo#n or its URL") };
        let Ok(number) = n.parse() else { bail!("{s:?}: {n:?} is not an issue number") };
        let (owner, repo) = match repo.split_once('/') {
            Some((o, r)) => (o.to_string(), r.to_string()),
            None => match org {
                Some(o) => (o.to_string(), repo.to_string()),
                None => bail!("{s:?}: name the owner (owner/repo#n) or set org in pm.toml"),
            },
        };
        if owner.is_empty() || repo.is_empty() || repo.contains('/') {
            bail!("{s:?}: write an issue as repo#n, owner/repo#n or its URL");
        }
        Ok(Ref { owner, repo, number })
    }

    pub fn from_repo(name_with_owner: &str, number: u64) -> Ref {
        let (owner, repo) = name_with_owner.split_once('/').unwrap_or(("", name_with_owner));
        Ref { owner: owner.into(), repo: repo.into(), number }
    }

    pub fn full(&self) -> String {
        format!("{}/{}", self.owner, self.repo)
    }

    /// Short when the owner is the default one.
    pub fn show(&self, org: Option<&str>) -> String {
        if org.is_some_and(|o| o.eq_ignore_ascii_case(&self.owner)) {
            format!("{}#{}", self.repo, self.number)
        } else {
            format!("{}/{}#{}", self.owner, self.repo, self.number)
        }
    }
}

/// A repository argument: `tools` or `owner/tools`.
pub fn repo_name(s: &str, org: Option<&str>) -> Result<String> {
    match (s.contains('/'), org) {
        (true, _) => Ok(s.to_string()),
        (false, Some(o)) => Ok(format!("{o}/{s}")),
        (false, None) => bail!("{s:?}: name the owner (owner/repo) or set org in pm.toml"),
    }
}

/// One card on one board.
#[derive(Clone, Debug, Default)]
pub struct Item {
    pub item_id: String,
    pub r#ref: Option<Ref>,
    pub title: String,
    pub open: bool,
    /// The content's last update, `YYYY-MM-DD...`.
    pub updated: String,
    pub parent: Option<Ref>,
    /// The Status option's name.
    pub status: Option<String>,
}

/// Reads an item's `content` (Issue, PullRequest or DraftIssue) into `it`.
pub fn read_content(it: &mut Item, c: &Value) {
    it.title = c["title"].as_str().unwrap_or("").into();
    it.updated = c["updatedAt"].as_str().unwrap_or("").into();
    it.open = !matches!(c["state"].as_str(), Some("CLOSED" | "MERGED"));
    if let (Some(r), Some(n)) = (c["repository"]["nameWithOwner"].as_str(), c["number"].as_u64()) {
        it.r#ref = Some(Ref::from_repo(r, n));
    }
    if let (Some(r), Some(n)) = (c["parent"]["repository"]["nameWithOwner"].as_str(), c["parent"]["number"].as_u64()) {
        it.parent = Some(Ref::from_repo(r, n));
    }
}

/// The field values of `fieldValues { nodes { name|date field { name } } }`, by lowercase field name.
pub fn read_field_values(v: &Value) -> BTreeMap<String, String> {
    let mut m = BTreeMap::new();
    for n in v["nodes"].as_array().into_iter().flatten() {
        let Some(field) = n["field"]["name"].as_str() else { continue };
        if let Some(val) = n["name"].as_str().or(n["date"].as_str()) {
            m.insert(field.to_ascii_lowercase(), val.to_string());
        }
    }
    m
}

/// The board's option name for a standard status, if the board has one.
pub fn status_option<'m>(b: &Board, meta: &'m Meta, std: &str) -> Option<&'m str> {
    let f = meta.field("Status")?;
    let want = b.status.get(std).map(String::as_str).unwrap_or(std);
    f.option(want).map(|o| o.name.as_str())
}

/// The standard status an option name means on this board; `-` when it means none.
pub fn status_key(b: &Board, option: &str) -> String {
    if let Some((k, _)) = b.status.iter().find(|(_, v)| v.eq_ignore_ascii_case(option)) {
        return k.clone();
    }
    let lower = option.to_ascii_lowercase();
    if STATUSES.contains(&lower.as_str()) && !b.status.contains_key(&lower) { lower } else { "-".into() }
}

/// The option a status argument means on this board: a standard name or one of its own options.
pub fn status_arg<'m>(b: &Board, meta: &'m Meta, arg: &str) -> Option<&'m str> {
    let a = arg.to_ascii_lowercase();
    if STATUSES.contains(&a.as_str()) {
        return status_option(b, meta, &a);
    }
    meta.field("Status")?.option(arg).map(|o| o.name.as_str())
}

/// Quotes a filter value that holds a space, comma, colon or quote.
pub fn fval(v: &str) -> String {
    if v.contains([' ', ',', '"', ':']) { format!("\"{}\"", v.replace('"', "")) } else { v.to_string() }
}

/// Where a status sorts: doing, todo, waiting, done, anything else.
pub fn status_rank(s: &str) -> usize {
    STATUSES.iter().position(|x| *x == s).unwrap_or(STATUSES.len())
}

/// The filters for one board: one per status asked, in status order, so each comes back in board
/// order; or one filter when no status is asked (`all`, or `-q` names one). Err: why the board can
/// hold no match.
pub fn queries(b: &Board, meta: &Meta, statuses: &[String], rest: &str, closed: bool) -> Result<Vec<(String, String)>, String> {
    let lower = rest.to_ascii_lowercase();
    let all = statuses.is_empty() || statuses.iter().any(|s| s.eq_ignore_ascii_case("all")) || lower.contains("status:");
    let wants_done = statuses.iter().any(|s| s.eq_ignore_ascii_case("done"));
    let mut base = Vec::new();
    if !closed && !wants_done && !lower.contains("is:") {
        base.push("is:open".to_string());
    }
    if !rest.trim().is_empty() {
        base.push(rest.trim().to_string());
    }
    let base = base.join(" ");
    if all {
        return Ok(vec![("all".into(), base)]);
    }
    if meta.field("Status").is_none() {
        return Err(format!("board {} has no Status field", b.key));
    }
    let mut asked: Vec<&String> = statuses.iter().collect();
    asked.sort_by_key(|s| status_rank(&s.to_ascii_lowercase()));
    let out: Vec<(String, String)> = asked
        .iter()
        .filter_map(|s| {
            status_arg(b, meta, s).map(|o| (status_key(b, o), format!("{base} status:{}", fval(o)).trim().to_string()))
        })
        .collect();
    if out.is_empty() {
        let names: Vec<&str> = statuses.iter().map(String::as_str).collect();
        return Err(format!("board {} has no status {}", b.key, names.join(" or ")));
    }
    Ok(out)
}

/// A line to print.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Row {
    pub board: String,
    pub r#ref: String,
    pub status: String,
    pub title: String,
    pub parent: Option<String>,
}

pub fn row(cfg: &Config, b: &Board, it: &Item) -> Row {
    let org = cfg.org.as_deref();
    Row {
        board: b.key.clone(),
        r#ref: it.r#ref.as_ref().map(|r| r.show(org)).unwrap_or_else(|| "draft".into()),
        status: it.status.as_deref().map(|s| status_key(b, s)).unwrap_or_else(|| "-".into()),
        title: it.title.clone(),
        parent: it.parent.as_ref().map(|p| p.show(org)),
    }
}

/// `12-23` this year, `2027-01-05` otherwise.
pub fn short_date(d: &str, this_year: &str) -> String {
    let d = d.get(..10).unwrap_or(d);
    match d.split_once('-') {
        Some((y, rest)) if y == this_year => rest.to_string(),
        _ => d.to_string(),
    }
}

pub const WIDTH: usize = 100;

fn cut(s: &str, n: usize) -> String {
    if s.chars().count() <= n { s.to_string() } else { s.chars().take(n.saturating_sub(1)).collect::<String>() + "…" }
}

/// Aligned lines: [board] ref status title [^parent], each at most about 100 columns.
pub fn lines(rows: &[Row], board_col: bool) -> Vec<String> {
    let w = |f: fn(&Row) -> &str| rows.iter().map(|r| f(r).chars().count()).max().unwrap_or(0);
    let (wb, wr, ws) = (w(|r| &r.board), w(|r| &r.r#ref), w(|r| &r.status));
    rows.iter()
        .map(|r| {
            let pad = |s: &str, n: usize| format!("{s}{}  ", " ".repeat(n - s.chars().count()));
            let mut line = if board_col { pad(&r.board, wb) } else { String::new() };
            line += &pad(&r.r#ref, wr);
            line += &pad(&r.status, ws);
            let tail = r.parent.as_ref().map(|p| format!("  ^{p}")).unwrap_or_default();
            let room = WIDTH.saturating_sub(line.chars().count() + tail.chars().count()).max(20);
            format!("{line}{}{tail}", cut(&r.title, room))
        })
        .collect()
}

/// `10 of 47 (gov: doing 24, todo 23)`.
pub fn summary(shown: usize, total: usize, counts: &[(String, Vec<(String, usize)>)]) -> String {
    let per: Vec<String> = counts
        .iter()
        .map(|(k, c)| (k, c.iter().filter(|(_, n)| *n > 0).map(|(s, n)| format!("{s} {n}")).collect::<Vec<_>>()))
        .filter(|(_, c)| !c.is_empty())
        .map(|(k, c)| format!("{k}: {}", c.join(", ")))
        .collect();
    if per.is_empty() { format!("{shown} of {total}") } else { format!("{shown} of {total} ({})", per.join("; ")) }
}

// Dates, as days since 1970-01-01 (proleptic Gregorian), without a date library.

pub fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

pub fn civil_from_days(z: i64) -> (i64, i64, i64) {
    let z = z + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { yoe + era * 400 + 1 } else { yoe + era * 400 }, m, d)
}

/// `YYYY-MM-DD`, checked.
pub fn parse_date(s: &str) -> Result<i64> {
    let p: Vec<&str> = s.split('-').collect();
    if p.len() == 3
        && p[0].len() == 4
        && p[1].len() == 2
        && p[2].len() == 2
        && let (Ok(y), Ok(m), Ok(d)) = (p[0].parse::<i64>(), p[1].parse::<i64>(), p[2].parse::<i64>())
        && (1..=12).contains(&m)
        && civil_from_days(days_from_civil(y, m, d)) == (y, m, d)
    {
        return Ok(days_from_civil(y, m, d));
    }
    bail!("{s:?} is not a date (YYYY-MM-DD)")
}

pub fn fmt_date(z: i64) -> String {
    let (y, m, d) = civil_from_days(z);
    format!("{y:04}-{m:02}-{d:02}")
}

pub fn add_days(date: &str, n: i64) -> Result<String> {
    Ok(fmt_date(parse_date(date)? + n))
}

// Card bodies: the top block is the card's current state; the rest, after a line `---`, its brief.

/// The top block and what follows the first line that is exactly `---`; None when there is no such line.
pub fn split_top(body: &str) -> (Option<&str>, &str) {
    let mut at = 0;
    for line in body.split_inclusive('\n') {
        if line.trim_end_matches(['\n', '\r']) == "---" {
            return (Some(&body[..at]), &body[at + line.len()..]);
        }
        at += line.len();
    }
    (None, body)
}

/// The top block as `show` prints it: at most 40 lines or 2,000 characters. Returns the text and how
/// many characters of the whole body it leaves out.
pub fn top_view(body: &str) -> (String, usize) {
    let (top, _) = split_top(body);
    let top = top.unwrap_or(body).trim_end();
    let mut out = String::new();
    for (i, line) in top.lines().enumerate() {
        if i == 40 {
            break;
        }
        let add = if i == 0 { line.to_string() } else { format!("\n{line}") };
        if out.chars().count() + add.chars().count() > 2000 {
            let room = 2000 - out.chars().count();
            out += &add.chars().take(room).collect::<String>();
            break;
        }
        out += &add;
    }
    let left = body.chars().count().saturating_sub(out.chars().count());
    // Whitespace alone is not worth a hint.
    let left = if body.trim().chars().count() <= out.trim().chars().count() { 0 } else { left };
    (out, left)
}

/// The new body after `note`, and the old top block to keep as a comment (when there was one and it
/// differs).
pub fn rewrite(body: &str, note: &str) -> Result<(String, Option<String>)> {
    let note = note.trim();
    if note.is_empty() {
        bail!("the note is empty");
    }
    if note.lines().any(|l| l.trim_end() == "---") {
        bail!("the note has a line ---, which would end the top block early");
    }
    let (top, rest) = split_top(body);
    let rest = rest.trim_start_matches(['\n', '\r']).trim_end();
    let new = if rest.is_empty() { format!("{note}\n\n---\n") } else { format!("{note}\n\n---\n\n{rest}\n") };
    let old = top.map(str::trim).filter(|t| !t.is_empty() && *t != note).map(String::from);
    Ok((new, old))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pm::gh::{Field, Opt};

    fn meta(options: &[&str]) -> Meta {
        Meta {
            owner_kind: "organization".into(),
            id: "P".into(),
            title: "T".into(),
            fields: vec![Field {
                id: "S".into(),
                name: "Status".into(),
                kind: "SINGLE_SELECT".into(),
                options: options.iter().map(|o| Opt { id: format!("S-{o}"), name: o.to_string() }).collect(),
            }],
        }
    }

    fn cfg() -> Config {
        Config::parse(
            "org = \"acme\"\n[[board]]\nkey = \"ops\"\nowner = \"acme\"\nnumber = 1\n[board.status]\ntodo = \"Inbox\"\n\
             [[board]]\nkey = \"bare\"\nowner = \"acme\"\nnumber = 2\n",
            None,
        )
        .unwrap()
    }

    #[test]
    fn parses_references() {
        let r = Ref { owner: "acme".into(), repo: "tools".into(), number: 9 };
        assert_eq!(Ref::parse("tools#9", Some("acme")).unwrap(), r);
        assert_eq!(Ref::parse("acme/tools#9", None).unwrap(), r);
        assert_eq!(Ref::parse("https://github.com/acme/tools/issues/9", None).unwrap(), r);
        assert_eq!(Ref::parse("https://github.com/acme/tools/pull/9#issuecomment-1", None).unwrap(), r);
        assert!(Ref::parse("tools#9", None).unwrap_err().to_string().contains("set org"));
        assert!(Ref::parse("tools#x", Some("a")).is_err());
        assert!(Ref::parse("tools", Some("a")).is_err());
        assert!(Ref::parse("https://github.com/acme/tools", None).is_err());
        assert_eq!(r.show(Some("ACME")), "tools#9");
        assert_eq!(r.show(Some("other")), "acme/tools#9");
        assert_eq!(repo_name("tools", Some("acme")).unwrap(), "acme/tools");
        assert_eq!(repo_name("x/tools", None).unwrap(), "x/tools");
    }

    #[test]
    fn maps_statuses_both_ways() {
        let c = cfg();
        let (ops, bare) = (c.board("ops").unwrap(), c.board("bare").unwrap());
        let m = meta(&["Inbox", "Doing", "Waiting", "Done", "Someday"]);
        assert_eq!(status_option(ops, &m, "todo"), Some("Inbox"));
        assert_eq!(status_option(bare, &m, "todo"), None);
        assert_eq!(status_key(ops, "INBOX"), "todo");
        assert_eq!(status_key(ops, "Doing"), "doing");
        assert_eq!(status_key(ops, "Someday"), "-");
        assert_eq!(status_key(bare, "Todo"), "todo");
        assert_eq!(status_arg(ops, &m, "someday"), Some("Someday"));
    }

    #[test]
    fn builds_one_filter_per_status_in_status_order() {
        let c = cfg();
        let (ops, bare) = (c.board("ops").unwrap(), c.board("bare").unwrap());
        let m = meta(&["Inbox", "Doing", "Waiting", "Done", "In review"]);
        let s = |v: &[&str]| v.iter().map(|x| x.to_string()).collect::<Vec<_>>();
        let q = queries(ops, &m, &s(&["waiting", "todo", "doing"]), "", false).unwrap();
        let want = [("doing", "is:open status:Doing"), ("todo", "is:open status:Inbox"), ("waiting", "is:open status:Waiting")];
        assert_eq!(q, want.map(|(a, b)| (a.to_string(), b.to_string())));
        assert_eq!(queries(bare, &m, &s(&["todo", "doing"]), "", false).unwrap().len(), 1);
        assert_eq!(queries(bare, &m, &s(&["todo"]), "", false).unwrap_err(), "board bare has no status todo");
        let q = queries(ops, &m, &s(&["in review"]), "repo:acme/tools assignee:ana", true).unwrap();
        assert_eq!(q[0].1, "repo:acme/tools assignee:ana status:\"In review\"");
        assert_eq!(queries(ops, &m, &s(&["done"]), "", false).unwrap()[0].1, "status:Done");
        assert_eq!(queries(ops, &m, &s(&["all"]), "", false).unwrap(), [("all".to_string(), "is:open".to_string())]);
        assert_eq!(queries(ops, &m, &s(&["doing"]), "is:closed status:Done", false).unwrap()[0].1, "is:closed status:Done");
    }

    #[test]
    fn formats_aligned_lines() {
        let a = Row {
            board: "ops".into(),
            r#ref: "tools#9".into(),
            status: "doing".into(),
            title: "Item 9".into(),
            parent: Some("tools#8".into()),
        };
        let b = Row { r#ref: "tools#10".into(), status: "todo".into(), title: "x".repeat(150), parent: None, ..a.clone() };
        let l = lines(&[a.clone(), b], false);
        assert_eq!(l[0], "tools#9   doing  Item 9  ^tools#8");
        assert!(l[1].starts_with("tools#10  todo   xxx") && l[1].ends_with('…'));
        assert_eq!(l[1].chars().count(), WIDTH);
        assert_eq!(lines(&[a], true)[0], "ops  tools#9  doing  Item 9  ^tools#8");
        let counts = vec![("ops".to_string(), vec![("doing".to_string(), 2), ("todo".to_string(), 1)])];
        assert_eq!(summary(3, 47, &counts), "3 of 47 (ops: doing 2, todo 1)");
        assert_eq!(summary(0, 0, &[]), "0 of 0");
        assert_eq!(summary(0, 0, &[("ops".into(), vec![("doing".into(), 0)])]), "0 of 0");
    }

    #[test]
    fn reads_a_card() {
        let c = cfg();
        let mut it = Item { status: Some("Inbox".into()), ..Default::default() };
        read_content(
            &mut it,
            &serde_json::json!({ "title": "T", "state": "OPEN", "updatedAt": "2026-12-01T00:00:00Z", "number": 9,
                     "repository": { "nameWithOwner": "acme/tools" },
                     "parent": { "number": 8, "repository": { "nameWithOwner": "other/x" } } }),
        );
        let r = row(&c, c.board("ops").unwrap(), &it);
        assert_eq!((r.r#ref.as_str(), r.status.as_str(), r.parent.as_deref()), ("tools#9", "todo", Some("other/x#8")));
        let v = read_field_values(&serde_json::json!({ "nodes": [
            { "name": "Inbox", "field": { "name": "Status" } }, { "date": "2026-12-23", "field": { "name": "Due" } }, {} ] }));
        assert_eq!(v["status"], "Inbox");
        assert_eq!(v["due"], "2026-12-23");
        assert!(it.open);
    }

    #[test]
    fn counts_dates() {
        assert_eq!(parse_date("1970-01-01").unwrap(), 0);
        assert_eq!(add_days("2026-12-28", 7).unwrap(), "2027-01-04");
        assert_eq!(add_days("2028-03-01", -1).unwrap(), "2028-02-29");
        assert!(parse_date("2026-02-30").is_err());
        assert!(parse_date("12-25").is_err());
        assert_eq!(short_date("2026-12-23T10:00:00Z", "2026"), "12-23");
        assert_eq!(short_date("2027-01-05", "2026"), "2027-01-05");
    }

    #[test]
    fn splits_top_blocks() {
        assert_eq!(split_top("state\n---\nbrief\n"), (Some("state\n"), "brief\n"));
        assert_eq!(split_top("state\r\n---\r\nbrief"), (Some("state\r\n"), "brief"));
        assert_eq!(split_top("a\n----\nb"), (None, "a\n----\nb"));
        assert_eq!(split_top("---\nb"), (Some(""), "b"));
        let (t, left) = top_view("state\n\n---\n\nbrief");
        assert_eq!((t.as_str(), left), ("state", 12));
        let (t, left) = top_view("all of it\n");
        assert_eq!((t.as_str(), left), ("all of it", 0));
        let long: String = (0..50).map(|i| format!("line {i}\n")).collect();
        let (t, left) = top_view(&long);
        assert_eq!(t.lines().count(), 40);
        assert_eq!(left, long.chars().count() - t.chars().count());
        let (t, left) = top_view(&"y".repeat(2500));
        assert_eq!((t.chars().count(), left), (2000, 500));
    }

    #[test]
    fn rewrites_the_top_block() {
        let (b, old) = rewrite("old state\n\n---\n\nthe brief\n", "new state\n").unwrap();
        assert_eq!(b, "new state\n\n---\n\nthe brief\n");
        assert_eq!(old.as_deref(), Some("old state"));
        let (b, old) = rewrite("a brief with no rule", "state").unwrap();
        assert_eq!((b.as_str(), old), ("state\n\n---\n\na brief with no rule\n", None));
        let (b, old) = rewrite("", "state").unwrap();
        assert_eq!((b.as_str(), old), ("state\n\n---\n", None));
        let (_, old) = rewrite("same\n---\nx", "same").unwrap();
        assert_eq!(old, None);
        let (b, _) = rewrite("s\n---\nbrief\n---\nmore\n", "t").unwrap();
        assert_eq!(b, "t\n\n---\n\nbrief\n---\nmore\n");
        assert!(rewrite("x", "  \n").unwrap_err().to_string().contains("empty"));
        assert!(rewrite("x", "a\n---\nb").is_err());
    }
}
