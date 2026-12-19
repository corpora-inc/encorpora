//! `uni pm`: read and move cards on GitHub Projects boards in a few hundred bytes. See README.md.
mod config;
mod gh;
mod item;
mod read;
mod write;

use anyhow::{Result, bail};
use clap::Subcommand;
use item::{Ref, repo_name};
use std::io::{IsTerminal, Read};
use std::path::Path;

#[derive(Subcommand)]
pub enum PmCmd {
    /// Doing, then Todo, then Waiting, each in board order: the top of each board's queue
    Ls {
        /// Board keys from pm.toml (default: all)
        boards: Vec<String>,
        /// Statuses (todo, doing, waiting, done or the board's own options), or all
        #[arg(short, long, value_delimiter = ',')]
        status: Vec<String>,
        /// Cards per board
        #[arg(short = 'n', default_value_t = 10)]
        limit: usize,
        /// Only issues in this repository
        #[arg(long)]
        repo: Option<String>,
        /// A raw Projects filter, added to the rest
        #[arg(short = 'q')]
        query: Option<String>,
        /// Include closed issues
        #[arg(long)]
        closed: bool,
    },
    /// The top Todo card of each board: the next thing to pull
    Next { boards: Vec<String> },
    /// Open cards assigned to the founder: Doing, then Todo, then Waiting, in board order
    Decisions {
        #[arg(short = 'n', default_value_t = 5)]
        limit: usize,
    },
    /// One card: its status on each board, then the top block of its body
    Show {
        /// repo#n, owner/repo#n or a URL
        issue: String,
        /// The whole body
        #[arg(long)]
        full: bool,
        /// The last K comments
        #[arg(long, default_value_t = 0)]
        comments: usize,
    },
    /// Move a card: put it on its board if needed, set its status, its place, its parent
    Set {
        issue: String,
        #[arg(short, long)]
        status: Option<String>,
        /// To the top of the board
        #[arg(long, conflicts_with_all = ["bottom", "after"])]
        top: bool,
        /// To the bottom of the board
        #[arg(long, conflicts_with = "after")]
        bottom: bool,
        /// Just below this card (repo#n)
        #[arg(long)]
        after: Option<String>,
        #[arg(long)]
        board: Option<String>,
        /// repo#n, or none
        #[arg(long)]
        parent: Option<String>,
        /// Assign the founder: it needs them
        #[arg(long, conflicts_with = "no_founder")]
        founder: bool,
        /// Unassign the founder
        #[arg(long)]
        no_founder: bool,
    },
    /// Replace a card's top block; the old one becomes a comment
    Note {
        issue: String,
        /// The new state (default: stdin)
        #[arg(short = 'm')]
        message: Option<String>,
    },
    /// Open an issue and put it at the bottom of Todo on its board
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
        #[arg(short, long, default_value = "todo")]
        status: String,
        /// At the top of the board
        #[arg(long)]
        top: bool,
        #[arg(long)]
        parent: Option<String>,
        /// Assign the founder
        #[arg(long)]
        founder: bool,
        #[arg(long)]
        label: Vec<String>,
    },
    /// The open sub-issues of an issue
    Sub {
        issue: String,
        /// Closed ones too
        #[arg(long)]
        all: bool,
    },
    /// What needs grooming; exits 1 when anything is found
    Check { boards: Vec<String> },
    /// Put open issues that are on no board at the bottom of Todo on their home board
    Adopt {
        /// Board keys (default: all), or issues (repo#n) to adopt just those
        boards: Vec<String>,
        #[arg(long)]
        dry_run: bool,
    },
    /// Each configured board and its open cards by status
    Boards { boards: Vec<String> },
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

/// Runs one `uni pm` command. `ws_root` is the workspace uni found, if any; false means findings.
pub fn run(cmd: PmCmd, ws_root: Option<&Path>, fallback_org: Option<&str>) -> Result<bool> {
    let here = std::env::current_dir()?;
    let cfg = config::load(&config::locate(ws_root, &here)?, fallback_org)?;
    let api = gh::Gh;
    let store = gh::Store::new(&api, gh::Store::default_dir());
    let org = cfg.org.as_deref();
    let r = |s: &str| Ref::parse(s, org);
    match cmd {
        PmCmd::Ls { boards, status, limit, repo, query, closed } => {
            let status = if status.is_empty() && query.is_none() {
                ["doing", "todo", "waiting"].map(String::from).to_vec()
            } else {
                status
            };
            let mut rest = Vec::new();
            if let Some(x) = repo {
                rest.push(format!("repo:{}", repo_name(&x, org)?));
            }
            rest.extend(query);
            print(read::ls(&cfg, &store, &cfg.select(&boards)?, &status, &rest.join(" "), closed, limit)?);
        }
        PmCmd::Next { boards } => print(read::next(&cfg, &store, &cfg.select(&boards)?)?),
        PmCmd::Decisions { limit } => print(read::decisions(&cfg, &store, limit)?),
        PmCmd::Show { issue, full, comments } => print(read::show(&cfg, &store, &r(&issue)?, full, comments, &read::today()?)?),
        PmCmd::Set { issue, status, top, bottom, after, board, parent, founder, no_founder } => {
            let place = match (top, bottom, after) {
                (true, _, _) => Some(write::Place::Top),
                (_, true, _) => Some(write::Place::Bottom),
                (_, _, Some(x)) => Some(write::Place::After(r(&x)?)),
                _ => None,
            };
            let parent = match parent.as_deref() {
                None => None,
                Some(p) if p.eq_ignore_ascii_case("none") => Some(None),
                Some(p) => Some(Some(r(p)?)),
            };
            let founder = if founder {
                Some(true)
            } else if no_founder {
                Some(false)
            } else {
                None
            };
            if status.is_none() && place.is_none() && parent.is_none() && founder.is_none() && board.is_none() {
                bail!("nothing to set: pass --status, --top, --bottom, --after, --parent, --founder, --no-founder or --board");
            }
            let a = write::SetArgs { status, place, board: board.as_deref(), parent, founder };
            println!("{}", write::set(&cfg, &store, &r(&issue)?, &a)?);
        }
        PmCmd::Note { issue, message } => {
            let text = match message {
                Some(m) => m,
                None => stdin_text(true)?,
            };
            println!("{}", write::note(&cfg, &api, &r(&issue)?, &text, &read::today()?)?);
        }
        PmCmd::New { repo, title, message, board, status, top, parent, founder, label } => {
            let a = write::NewArgs {
                repo: repo_name(&repo, org)?,
                title,
                body: match message {
                    Some(m) => m,
                    None => stdin_text(false)?,
                },
                board: board.as_deref(),
                status,
                top,
                parent: parent.as_deref().map(r).transpose()?,
                founder,
                labels: label,
            };
            println!("{}", write::new(&cfg, &store, &a)?);
        }
        PmCmd::Sub { issue, all } => print(read::sub(&cfg, &api, &r(&issue)?, all)?),
        PmCmd::Check { boards } => {
            let findings = read::check(&cfg, &store, &boards, &read::today()?)?;
            let clean = findings.iter().all(|f| f.count == 0);
            for f in findings {
                println!("{}: {}", f.name, f.count);
                for l in f.lines {
                    println!("  {l}");
                }
            }
            return Ok(clean);
        }
        PmCmd::Adopt { boards, dry_run } => {
            let (refs, keys): (Vec<String>, Vec<String>) = boards.into_iter().partition(|a| a.contains('#') || a.contains('/'));
            let refs = refs.iter().map(|s| r(s)).collect::<Result<Vec<_>>>()?;
            print(write::adopt(&cfg, &store, &keys, &refs, dry_run)?)
        }
        PmCmd::Boards { boards } => print(read::boards(&cfg, &store, &boards)?),
        PmCmd::Refresh => println!("cleared {} cached boards", store.clear()?),
    }
    Ok(true)
}
