//! The pure part of `uni pm`: references, items, filters, order, lines, dates and card bodies.
use super::config::{Board, Config, STATUSES};
use super::gh::Meta;
use anyhow::{Result, bail};
use serde_json::{Value, json};
use std::cmp::Ordering;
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
    /// The issue's node id.
    pub node_id: Option<String>,
    pub title: String,
    pub open: bool,
    /// The content's last update, `YYYY-MM-DD...`.
    pub updated: String,
    pub parent: Option<Ref>,
    /// Field values by lowercase field name: single-select option names and dates.
    pub values: BTreeMap<String, String>,
}

impl Item {
    pub fn get(&self, field: &str) -> Option<&str> {
        self.values.get(&field.to_ascii_lowercase()).map(String::as_str)
    }
}

/// Reads an item's `content` (Issue, PullRequest or DraftIssue) into `it`.
pub fn read_content(it: &mut Item, c: &Value) {
    it.title = c["title"].as_str().unwrap_or("").into();
    it.updated = c["updatedAt"].as_str().unwrap_or("").into();
    it.node_id = c["id"].as_str().map(String::from);
    it.open = !matches!(c["state"].as_str(), Some("CLOSED" | "MERGED"));
    if let (Some(r), Some(n)) = (c["repository"]["nameWithOwner"].as_str(), c["number"].as_u64()) {
        it.r#ref = Some(Ref::from_repo(r, n));
    }
    if let (Some(r), Some(n)) = (c["parent"]["repository"]["nameWithOwner"].as_str(), c["parent"]["number"].as_u64()) {
        it.parent = Some(Ref::from_repo(r, n));
    }
}

/// The field values of `fieldValues { nodes { name|date field { name } } }`.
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

/// The standard status an option name means on this board; else the option name in lower case.
pub fn status_key(b: &Board, option: &str) -> String {
    if let Some((k, _)) = b.status.iter().find(|(_, v)| v.eq_ignore_ascii_case(option)) {
        return k.clone();
    }
    option.to_ascii_lowercase()
}

/// The option a status argument means on this board: a standard name or one of its own options.
pub fn status_arg<'m>(b: &Board, meta: &'m Meta, arg: &str) -> Option<&'m str> {
    let a = arg.to_ascii_lowercase();
    if STATUSES.contains(&a.as_str()) {
        return status_option(b, meta, &a);
    }
    meta.field("Status")?.option(arg).map(|o| o.name.as_str())
}

/// Quotes a filter value that holds a space, comma or quote.
pub fn fval(v: &str) -> String {
    if v.contains([' ', ',', '"', ':']) { format!("\"{}\"", v.replace('"', "")) } else { v.to_string() }
}

#[derive(Clone, Debug, Default)]
pub struct Filter {
    pub statuses: Vec<String>,
    pub owners: Vec<String>,
    pub priorities: Vec<String>,
    /// The last due date to include (overdue included).
    pub due_by: Option<String>,
    /// Not updated since this date.
    pub stale_before: Option<String>,
    pub repo: Option<String>,
    pub raw: Option<String>,
    pub closed: bool,
}

/// Why a board cannot hold any match, so it is left out of the request.
pub type Skip = String;

impl Filter {
    /// The Projects filter for one board, or why the board is skipped.
    pub fn build(&self, b: &Board, meta: &Meta) -> Result<std::result::Result<String, Skip>> {
        let raw = self.raw.as_deref().unwrap_or("").to_ascii_lowercase();
        let mut parts = Vec::new();
        let wants_done = self.statuses.iter().any(|s| s.eq_ignore_ascii_case("done"));
        if !self.closed && !wants_done && !raw.contains("is:") {
            parts.push("is:open".to_string());
        }
        let all = self.statuses.iter().any(|s| s.eq_ignore_ascii_case("all"));
        if !self.statuses.is_empty() && !all && !raw.contains("status:") {
            let Some(f) = meta.field("Status") else { return Ok(Err(format!("board {} has no Status field", b.key))) };
            let opts: Vec<&str> = self.statuses.iter().filter_map(|s| status_arg(b, meta, s)).collect();
            if opts.is_empty() {
                return Ok(Err(format!("board {} has no status {}", b.key, self.statuses.join(" or "))));
            }
            parts.push(format!("{}:{}", fkey(&f.name), opts.iter().map(|o| fval(o)).collect::<Vec<_>>().join(",")));
        }
        for (name, vals) in [("Owner", &self.owners), ("Priority", &self.priorities)] {
            if vals.is_empty() {
                continue;
            }
            let Some(f) = meta.field(name) else { return Ok(Err(format!("board {} has no {name} field", b.key))) };
            // An unknown value matches nothing; GitHub says so by returning nothing.
            let v: Vec<String> = vals.iter().map(|v| fval(f.option(v).map(|o| o.name.as_str()).unwrap_or(v))).collect();
            parts.push(format!("{}:{}", fkey(&f.name), v.join(",")));
        }
        if let Some(d) = &self.due_by {
            let Some(f) = meta.field("Due") else { return Ok(Err(format!("board {} has no Due field", b.key))) };
            parts.push(format!("{}:<={d}", fkey(&f.name)));
            if let Some(done) = status_option(b, meta, "done") {
                parts.push(format!("-status:{}", fval(done)));
            }
        }
        if let Some(d) = &self.stale_before {
            parts.push(format!("updated:<{d}"));
        }
        if let Some(r) = &self.repo {
            parts.push(format!("repo:{r}"));
        }
        if let Some(r) = &self.raw {
            parts.push(r.trim().to_string());
        }
        Ok(Ok(parts.join(" ")))
    }
}

fn fkey(name: &str) -> String {
    let n = name.to_ascii_lowercase();
    if n.contains(' ') { format!("\"{n}\"") } else { n }
}

/// Where a status sorts: doing, next, waiting, later, other, done, none.
pub fn status_rank(s: &str) -> usize {
    match s {
        "doing" => 0,
        "next" => 1,
        "waiting" => 2,
        "later" => 3,
        "done" => 5,
        "-" => 6,
        _ => 4,
    }
}

/// P0 is 0; anything else sorts last.
pub fn priority_rank(p: Option<&str>) -> u32 {
    p.and_then(|p| p.trim().strip_prefix(['P', 'p'])).and_then(|d| d.parse().ok()).unwrap_or(99)
}

fn due_cmp(a: Option<&str>, b: Option<&str>) -> Ordering {
    match (a, b) {
        (Some(x), Some(y)) => x.cmp(y),
        (Some(_), None) => Ordering::Less,
        (None, Some(_)) => Ordering::Greater,
        (None, None) => Ordering::Equal,
    }
}

/// A row ready to print: an item seen through its board's vocabulary.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Row {
    pub board: String,
    pub r#ref: String,
    pub status: String,
    pub priority: Option<String>,
    pub due: Option<String>,
    pub owner: Option<String>,
    pub extra: Option<String>,
    pub title: String,
    pub parent: Option<String>,
    pub updated: String,
    pub number: u64,
}

pub fn row(cfg: &Config, b: &Board, it: &Item, extra: Option<&str>) -> Row {
    let org = cfg.org.as_deref();
    Row {
        board: b.key.clone(),
        r#ref: it.r#ref.as_ref().map(|r| r.show(org)).unwrap_or_else(|| "draft".into()),
        status: it.get("status").map(|s| status_key(b, s)).unwrap_or_else(|| "-".into()),
        priority: it.get("priority").map(String::from),
        due: it.get("due").map(String::from),
        owner: it.get("owner").map(String::from),
        extra: extra.and_then(|f| it.get(f)).map(String::from),
        title: it.title.clone(),
        parent: it.parent.as_ref().map(|p| p.show(org)),
        updated: it.updated.clone(),
        number: it.r#ref.as_ref().map(|r| r.number).unwrap_or(0),
    }
}

/// Status order, then priority, then due (empty last), then number.
pub fn sort_rows(rows: &mut [Row]) {
    rows.sort_by(|a, b| {
        status_rank(&a.status)
            .cmp(&status_rank(&b.status))
            .then(a.status.cmp(&b.status))
            .then(priority_rank(a.priority.as_deref()).cmp(&priority_rank(b.priority.as_deref())))
            .then(due_cmp(a.due.as_deref(), b.due.as_deref()))
            .then(a.r#ref.split('#').next().cmp(&b.r#ref.split('#').next()))
            .then(a.number.cmp(&b.number))
    });
}

/// Priority, then due (empty last), then the oldest update first.
pub fn sort_decisions(rows: &mut [Row]) {
    rows.sort_by(|a, b| {
        priority_rank(a.priority.as_deref())
            .cmp(&priority_rank(b.priority.as_deref()))
            .then(due_cmp(a.due.as_deref(), b.due.as_deref()))
            .then(a.updated.cmp(&b.updated))
    });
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

/// Aligned lines: [board] ref status priority due owner [extra] title [^parent].
pub fn lines(rows: &[Row], board_col: bool, extra_col: bool, this_year: &str) -> Vec<String> {
    let cols: Vec<Vec<String>> = rows
        .iter()
        .map(|r| {
            let mut c = Vec::new();
            if board_col {
                c.push(r.board.clone());
            }
            c.push(r.r#ref.clone());
            c.push(r.status.clone());
            c.push(r.priority.clone().unwrap_or_else(|| "-".into()));
            c.push(r.due.as_deref().map(|d| short_date(d, this_year)).unwrap_or_else(|| "-".into()));
            c.push(r.owner.clone().unwrap_or_else(|| "-".into()));
            if extra_col {
                c.push(r.extra.clone().unwrap_or_else(|| "-".into()));
            }
            c
        })
        .collect();
    let n = cols.first().map(Vec::len).unwrap_or(0);
    let widths: Vec<usize> = (0..n).map(|i| cols.iter().map(|c| c[i].chars().count()).max().unwrap_or(0)).collect();
    rows.iter()
        .zip(cols)
        .map(|(r, c)| {
            let mut line = String::new();
            for (i, v) in c.iter().enumerate() {
                line += v;
                line += &" ".repeat(widths[i] - v.chars().count() + 2);
            }
            let tail = r.parent.as_ref().map(|p| format!("  ^{p}")).unwrap_or_default();
            let room = WIDTH.saturating_sub(line.chars().count() + tail.chars().count()).max(20);
            format!("{line}{}{tail}", cut(&r.title, room))
        })
        .collect()
}

pub fn json_line(r: &Row) -> String {
    let mut v = json!({
        "board": r.board, "ref": r.r#ref, "status": r.status, "priority": r.priority,
        "due": r.due, "owner": r.owner, "title": r.title, "parent": r.parent,
    });
    if let Some(e) = &r.extra {
        v["field"] = json!(e);
    }
    v.to_string()
}

/// `12 of 47 (gov: doing 24, next 23)`.
pub fn summary(shown: usize, total: usize, counts: &[(String, Vec<(String, usize)>)]) -> String {
    let per: Vec<String> = counts
        .iter()
        .filter(|(_, c)| !c.is_empty())
        .map(|(k, c)| format!("{k}: {}", c.iter().map(|(s, n)| format!("{s} {n}")).collect::<Vec<_>>().join(", ")))
        .collect();
    if per.is_empty() { format!("{shown} of {total}") } else { format!("{shown} of {total} ({})", per.join("; ")) }
}

/// Counts by status, in status order.
pub fn status_counts(rows: &[Row]) -> Vec<(String, usize)> {
    let mut m: BTreeMap<(usize, String), usize> = BTreeMap::new();
    for r in rows {
        *m.entry((status_rank(&r.status), r.status.clone())).or_default() += 1;
    }
    m.into_iter().map(|((_, s), n)| (s, n)).collect()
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

/// `--due 7d` or `--due 2026-12-25`: the last due date to include.
pub fn due_by(arg: &str, today: &str) -> Result<String> {
    if let Some(n) = arg.strip_suffix('d') {
        let Ok(n) = n.parse::<i64>() else { bail!("--due {arg}: write a number of days (7d) or a date (YYYY-MM-DD)") };
        return add_days(today, n);
    }
    parse_date(arg)?;
    Ok(arg.to_string())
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

    fn meta() -> Meta {
        let sel = |id: &str, name: &str, opts: &[&str]| Field {
            id: id.into(),
            name: name.into(),
            kind: "SINGLE_SELECT".into(),
            options: opts.iter().map(|o| Opt { id: format!("{id}-{o}"), name: o.to_string() }).collect(),
        };
        Meta {
            owner_kind: "organization".into(),
            id: "P".into(),
            title: "T".into(),
            fields: vec![
                sel("S", "Status", &["Inbox", "Doing", "Waiting", "Backlog", "Done", "In review"]),
                sel("R", "Priority", &["P0", "P1", "P2", "P3"]),
                sel("O", "Owner", &["Ana", "Both", "Agent"]),
                Field { id: "D".into(), name: "Due".into(), kind: "DATE".into(), options: vec![] },
            ],
        }
    }

    fn cfg() -> Config {
        Config::parse(
            "org = \"acme\"\n[[board]]\nkey = \"ops\"\nowner = \"acme\"\nnumber = 1\n[board.status]\nnext = \"Inbox\"\nlater = \"Backlog\"\n\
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
        let m = meta();
        assert_eq!(status_option(ops, &m, "next"), Some("Inbox"));
        assert_eq!(status_option(ops, &m, "doing"), Some("Doing"));
        assert_eq!(status_option(bare, &m, "next"), None);
        assert_eq!(status_key(ops, "INBOX"), "next");
        assert_eq!(status_key(ops, "Doing"), "doing");
        assert_eq!(status_key(ops, "In review"), "in review");
        assert_eq!(status_arg(ops, &m, "in review"), Some("In review"));
    }

    #[test]
    fn builds_filters_from_flags() {
        let c = cfg();
        let (ops, bare) = (c.board("ops").unwrap(), c.board("bare").unwrap());
        let m = meta();
        let f = Filter { statuses: vec!["doing".into(), "next".into()], ..Default::default() };
        assert_eq!(f.build(ops, &m).unwrap().unwrap(), "is:open status:Doing,Inbox");
        assert_eq!(f.build(bare, &m).unwrap().unwrap(), "is:open status:Doing");
        let f = Filter {
            statuses: vec!["waiting".into(), "in review".into()],
            owners: vec!["ana".into(), "both".into()],
            priorities: vec!["p0".into()],
            due_by: Some("2026-12-25".into()),
            stale_before: Some("2026-12-11".into()),
            repo: Some("acme/tools".into()),
            raw: Some("label:bug".into()),
            closed: false,
        };
        assert_eq!(
            f.build(ops, &m).unwrap().unwrap(),
            "is:open status:Waiting,\"In review\" owner:Ana,Both priority:P0 due:<=2026-12-25 -status:Done \
             updated:<2026-12-11 repo:acme/tools label:bug"
        );
        let all = Filter { statuses: vec!["all".into()], ..Default::default() };
        assert_eq!(all.build(bare, &m).unwrap().unwrap(), "is:open");
        let done = Filter { statuses: vec!["done".into()], ..Default::default() };
        assert_eq!(done.build(ops, &m).unwrap().unwrap(), "status:Done");
        let raw = Filter { statuses: vec!["doing".into()], raw: Some("is:closed status:Done".into()), ..Default::default() };
        assert_eq!(raw.build(ops, &m).unwrap().unwrap(), "is:closed status:Done");
        let none = Filter { statuses: vec!["later".into()], ..Default::default() };
        assert_eq!(none.build(bare, &m).unwrap().unwrap_err(), "board bare has no status later");
        let mut small = meta();
        small.fields.truncate(1);
        let owner = Filter { owners: vec!["Ana".into()], ..Default::default() };
        assert_eq!(owner.build(ops, &small).unwrap().unwrap_err(), "board ops has no Owner field");
    }

    fn r(status: &str, p: Option<&str>, due: Option<&str>, n: u64, updated: &str) -> Row {
        Row {
            board: "ops".into(),
            r#ref: format!("tools#{n}"),
            status: status.into(),
            priority: p.map(String::from),
            due: due.map(String::from),
            updated: updated.into(),
            number: n,
            title: format!("Item {n}"),
            ..Default::default()
        }
    }

    #[test]
    fn sorts_by_status_priority_due_number() {
        let mut rows = vec![
            r("next", Some("P0"), None, 1, ""),
            r("doing", Some("P2"), None, 2, ""),
            r("doing", Some("P1"), None, 3, ""),
            r("doing", Some("P1"), Some("2026-12-20"), 4, ""),
            r("later", None, None, 5, ""),
            r("doing", None, None, 6, ""),
            r("doing", Some("P1"), Some("2026-12-20"), 0, ""),
        ];
        sort_rows(&mut rows);
        assert_eq!(rows.iter().map(|r| r.number).collect::<Vec<_>>(), [0, 4, 3, 2, 6, 1, 5]);
        let mut d = vec![
            r("next", Some("P1"), None, 1, "2026-12-01"),
            r("next", Some("P1"), None, 2, "2026-11-01"),
            r("doing", Some("P1"), Some("2026-12-30"), 3, "2026-12-10"),
            r("doing", Some("P0"), None, 4, "2026-12-10"),
        ];
        sort_decisions(&mut d);
        assert_eq!(d.iter().map(|r| r.number).collect::<Vec<_>>(), [4, 3, 2, 1]);
    }

    #[test]
    fn formats_aligned_lines() {
        let mut a = r("doing", Some("P0"), Some("2026-12-23"), 9, "");
        a.owner = Some("Ana".into());
        a.parent = Some("tools#8".into());
        let mut b = r("next", None, Some("2027-01-05"), 10, "");
        b.title = "x".repeat(150);
        let l = lines(&[a.clone(), b], false, false, "2026");
        assert_eq!(l[0], "tools#9   doing  P0  12-23       Ana  Item 9  ^tools#8");
        assert!(l[1].starts_with("tools#10  next   -   2027-01-05  -    xxx"));
        assert_eq!(l[1].chars().count(), WIDTH);
        assert!(l[1].ends_with('…'));
        let l = lines(&[a.clone()], true, true, "2026");
        assert_eq!(l[0], "ops  tools#9  doing  P0  12-23  Ana  -  Item 9  ^tools#8");
        assert_eq!(
            json_line(&a),
            r#"{"board":"ops","due":"2026-12-23","owner":"Ana","parent":"tools#8","priority":"P0","ref":"tools#9","status":"doing","title":"Item 9"}"#
        );
        let counts = status_counts(&[a.clone(), r("next", None, None, 1, ""), a]);
        assert_eq!(counts, [("doing".to_string(), 2), ("next".to_string(), 1)]);
        assert_eq!(summary(3, 47, &[("ops".into(), counts)]), "3 of 47 (ops: doing 2, next 1)");
        assert_eq!(summary(0, 0, &[]), "0 of 0");
    }

    #[test]
    fn row_reads_an_item_through_its_board() {
        let c = cfg();
        let mut it = Item { title: "T".into(), ..Default::default() };
        read_content(
            &mut it,
            &json!({ "id": "I_1", "title": "T", "state": "OPEN", "updatedAt": "2026-12-01T00:00:00Z", "number": 9,
                     "repository": { "nameWithOwner": "acme/tools" },
                     "parent": { "number": 8, "repository": { "nameWithOwner": "other/x" } } }),
        );
        it.values = read_field_values(&json!({ "nodes": [
            { "name": "Inbox", "field": { "name": "Status" } }, { "date": "2026-12-23", "field": { "name": "Due" } }, {} ] }));
        let row = row(&c, c.board("ops").unwrap(), &it, Some("due"));
        assert_eq!((row.r#ref.as_str(), row.status.as_str()), ("tools#9", "next"));
        assert_eq!(row.parent.as_deref(), Some("other/x#8"));
        assert_eq!(row.extra.as_deref(), Some("2026-12-23"));
        assert!(it.open);
    }

    #[test]
    fn counts_dates() {
        assert_eq!(parse_date("1970-01-01").unwrap(), 0);
        assert_eq!(add_days("2026-12-28", 7).unwrap(), "2027-01-04");
        assert_eq!(add_days("2028-03-01", -1).unwrap(), "2028-02-29");
        assert!(parse_date("2026-02-30").is_err());
        assert!(parse_date("12-25").is_err());
        assert_eq!(due_by("7d", "2026-12-18").unwrap(), "2026-12-25");
        assert_eq!(due_by("2027-01-02", "2026-12-18").unwrap(), "2027-01-02");
        assert!(due_by("x", "2026-12-18").is_err());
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
        let wide = "y".repeat(2500);
        let (t, left) = top_view(&wide);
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
