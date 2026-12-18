//! `uni pm`: read and move cards on GitHub Projects boards in a few hundred bytes. See README.md.
mod config;
mod gh;
mod item;
mod read;
mod write;

use anyhow::{Result, bail};
use clap::Subcommand;
use item::{Filter, Ref, add_days, due_by, repo_name};
use std::io::{IsTerminal, Read};
use std::path::Path;

#[derive(Subcommand)]
pub enum PmCmd {
    /// List cards: doing and next on every board unless told otherwise
    Ls {
        /// Board keys from pm.toml (default: all)
        boards: Vec<String>,
        /// Statuses, such as doing,next (standard names or the board's own options), or all
        #[arg(short, long, value_delimiter = ',')]
        status: Vec<String>,
        #[arg(short, long, value_delimiter = ',')]
        owner: Vec<String>,
        /// Priorities, such as p0,p1
        #[arg(short, long, value_delimiter = ',')]
        priority: Vec<String>,
        /// Due within N days or overdue (7d), or on or before a date; not done
        #[arg(long)]
        due: Option<String>,
        /// Not updated in this many days
        #[arg(long)]
        stale: Option<i64>,
        /// Only issues in this repository
        #[arg(long)]
        repo: Option<String>,
        /// A raw Projects filter, added to the rest
        #[arg(short = 'q')]
        query: Option<String>,
        #[arg(short = 'n', default_value_t = 30)]
        limit: usize,
        /// Also show this single-select field
        #[arg(long)]
        field: Option<String>,
        /// Include closed issues
        #[arg(long)]
        closed: bool,
        #[arg(long)]
        json: bool,
    },
    /// The founder's queue: Owner is a founder, doing or next, by priority, due, oldest update
    Decisions {
        #[arg(short = 'n', default_value_t = 5)]
        limit: usize,
        #[arg(long)]
        json: bool,
    },
    /// One card: its fields on each board, then the top block of its body
    Show {
        /// repo#n, owner/repo#n or a URL
        issue: String,
        /// The whole body
        #[arg(long)]
        full: bool,
        /// The last K comments
        #[arg(long, default_value_t = 0)]
        comments: usize,
        #[arg(long)]
        json: bool,
    },
    /// Move a card: put it on its board if needed and set its fields
    Set {
        issue: String,
        #[arg(short, long)]
        status: Option<String>,
        #[arg(short, long)]
        priority: Option<String>,
        #[arg(short, long)]
        owner: Option<String>,
        /// YYYY-MM-DD, or none
        #[arg(long)]
        due: Option<String>,
        #[arg(long)]
        board: Option<String>,
        /// repo#n, or none
        #[arg(long)]
        parent: Option<String>,
        /// Another single-select field: name=value (value none clears it)
        #[arg(long)]
        field: Vec<String>,
    },
    /// Replace a card's top block; the old one becomes a comment
    Note {
        issue: String,
        /// The new state (default: stdin)
        #[arg(short = 'm')]
        message: Option<String>,
    },
    /// Open an issue and put it on its board
    New {
        /// repo or owner/repo
        repo: String,
        #[arg(short, long)]
        title: String,
        /// The body (default: stdin, if piped)
        #[arg(short = 'm')]
        message: Option<String>,
        #[arg(long)]
        board: Option<String>,
        #[arg(short, long, default_value = "next")]
        status: String,
        #[arg(short, long)]
        priority: Option<String>,
        #[arg(short, long)]
        owner: Option<String>,
        #[arg(long)]
        due: Option<String>,
        #[arg(long)]
        parent: Option<String>,
        #[arg(long)]
        label: Vec<String>,
    },
    /// The open sub-issues of an issue
    Sub {
        issue: String,
        /// Closed ones too
        #[arg(long)]
        all: bool,
        #[arg(long)]
        json: bool,
    },
    /// What needs grooming; exits 1 when anything is found
    Check {
        boards: Vec<String>,
        /// Lines per finding
        #[arg(short = 'n', default_value_t = 10)]
        limit: usize,
        /// Also read every open card's body for top blocks over 2,000 characters
        #[arg(long)]
        bodies: bool,
        #[arg(long)]
        json: bool,
    },
    /// Put the open issues that are on no board on their repository's board
    Adopt {
        /// Board keys (default: all), or issues (repo#n) to adopt just those
        boards: Vec<String>,
        #[arg(long)]
        dry_run: bool,
    },
    /// Each configured board and its open cards by status
    Boards {
        boards: Vec<String>,
        #[arg(long)]
        json: bool,
    },
    /// Forget the cached board ids
    Refresh,
}

fn print(lines: Vec<String>) {
    for l in lines {
        println!("{l}");
    }
}

fn stdin_text(required: bool) -> Result<String> {
    let mut s = String::new();
    if std::io::stdin().is_terminal() {
        if required {
            bail!("pass -m <text>, or pipe the text in");
        }
        return Ok(s);
    }
    std::io::stdin().read_to_string(&mut s)?;
    Ok(s)
}

fn field_pairs(v: &[String]) -> Result<Vec<(String, String)>> {
    v.iter()
        .map(|f| match f.split_once('=') {
            Some((k, val)) if !k.trim().is_empty() && !val.trim().is_empty() => Ok((k.trim().into(), val.trim().into())),
            _ => bail!("--field {f:?}: write name=value"),
        })
        .collect()
}

/// Runs one `uni pm` command. `ws_root` is the workspace uni found, if any; false means findings.
pub fn run(cmd: PmCmd, ws_root: Option<&Path>, fallback_org: Option<&str>) -> Result<bool> {
    let here = std::env::current_dir()?;
    let path = config::locate(ws_root, &here)?;
    let cfg = config::load(&path, fallback_org)?;
    let api = gh::Gh;
    let store = gh::Store::new(&api, gh::Store::default_dir());
    let org = cfg.org.as_deref();
    let r = |s: &str| Ref::parse(s, org);
    match cmd {
        PmCmd::Ls { boards, status, owner, priority, due, stale, repo, query, limit, field, closed, json } => {
            let today = read::today()?;
            let filtered = due.is_some() || stale.is_some() || query.is_some();
            let statuses = if status.is_empty() && !filtered { vec!["doing".into(), "next".into()] } else { status };
            let f = Filter {
                statuses,
                owners: owner,
                priorities: priority,
                due_by: due.map(|d| due_by(&d, &today)).transpose()?,
                stale_before: stale.map(|n| add_days(&today, -n)).transpose()?,
                repo: repo.map(|x| repo_name(&x, org)).transpose()?,
                raw: query,
                closed,
            };
            let o = read::ListOpts { limit, extra: field, json, decisions: false };
            print(read::list(&cfg, &store, &cfg.select(&boards)?, &f, &o, &today)?);
        }
        PmCmd::Decisions { limit, json } => {
            let today = read::today()?;
            let f = Filter { statuses: vec!["doing".into(), "next".into()], owners: cfg.founder.clone(), ..Default::default() };
            let o = read::ListOpts { limit, extra: None, json, decisions: true };
            print(read::list(&cfg, &store, &cfg.select(&[])?, &f, &o, &today)?);
        }
        PmCmd::Show { issue, full, comments, json } => {
            let o = read::ShowOpts { full, comments, json };
            print(read::show(&cfg, &store, &r(&issue)?, &o, &read::today()?)?);
        }
        PmCmd::Set { issue, status, priority, owner, due, board, parent, field } => {
            let changes = write::Changes { status, priority, owner, due, fields: field_pairs(&field)? };
            let parent = match parent.as_deref() {
                None => None,
                Some(p) if p.eq_ignore_ascii_case("none") => Some(None),
                Some(p) => Some(Some(r(p)?)),
            };
            if changes.status.is_none()
                && changes.priority.is_none()
                && changes.owner.is_none()
                && changes.due.is_none()
                && changes.fields.is_empty()
                && parent.is_none()
                && board.is_none()
            {
                bail!("nothing to set: pass --status, --priority, --owner, --due, --field, --parent or --board");
            }
            let a = write::SetArgs { changes, board: board.as_deref(), parent };
            println!("{}", write::set(&cfg, &store, &r(&issue)?, &a, &read::today()?)?);
        }
        PmCmd::Note { issue, message } => {
            let text = match message {
                Some(m) => m,
                None => stdin_text(true)?,
            };
            println!("{}", write::note(&cfg, &api, &r(&issue)?, &text, &read::today()?)?);
        }
        PmCmd::New { repo, title, message, board, status, priority, owner, due, parent, label } => {
            let body = match message {
                Some(m) => m,
                None => stdin_text(false)?,
            };
            let a = write::NewArgs {
                repo: repo_name(&repo, org)?,
                title,
                body,
                board: board.as_deref(),
                changes: write::Changes { status: Some(status), priority, owner, due, fields: vec![] },
                parent: parent.as_deref().map(r).transpose()?,
                labels: label,
            };
            println!("{}", write::new(&cfg, &store, &a)?);
        }
        PmCmd::Sub { issue, all, json } => print(read::sub(&cfg, &api, &r(&issue)?, all, json, &read::today()?)?),
        PmCmd::Check { boards, limit, bodies, json } => {
            let o = read::CheckOpts { limit, bodies, json };
            let findings = read::check(&cfg, &store, &boards, &o, &read::today()?)?;
            let mut clean = true;
            for f in findings {
                clean &= f.count == 0;
                if !json {
                    println!("{}: {}", f.name, f.count);
                }
                for l in f.lines {
                    println!("{}{l}", if json { "" } else { "  " });
                }
            }
            return Ok(clean);
        }
        PmCmd::Adopt { boards, dry_run } => {
            let (refs, keys): (Vec<String>, Vec<String>) = boards.into_iter().partition(|a| a.contains('#') || a.contains('/'));
            let refs = refs.iter().map(|s| r(s)).collect::<Result<Vec<_>>>()?;
            print(write::adopt(&cfg, &store, &keys, &refs, dry_run, &read::today()?)?)
        }
        PmCmd::Boards { boards, json } => print(read::boards(&cfg, &store, &boards, json)?),
        PmCmd::Refresh => println!("cleared {} cached boards", store.clear()?),
    }
    Ok(true)
}
