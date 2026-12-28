//! `uni`: work in Corpora's repositories as if they were one. See README.md.
mod check;
mod graph;
mod new;
mod pm;
mod prov;
mod report;
mod slot;
mod work;
mod ws;

use anyhow::Result;
use clap::{Parser, Subcommand};
use std::path::PathBuf;
use std::process::ExitCode;

#[derive(Parser)]
#[command(name = "uni", version, about = "Work in Corpora's repositories as if they were one.")]
struct Cli {
    /// The workspace's directory (default: the universe or repository you are in)
    #[arg(long, global = true)]
    root: Option<PathBuf>,
    #[command(subcommand)]
    cmd: Cmd,
}

#[derive(Subcommand)]
enum Cmd {
    /// Clone every repository you can read and fast-forward the ones you have
    Sync,
    /// Show every repository's branch and changes
    Status,
    /// Make a worktree set for one change: a branch in each named repository, and what they build against
    Work {
        /// Ignore local sparse profiles when creating new checkouts
        #[arg(long)]
        full: bool,
        slug: String,
        #[arg(required = true)]
        repos: Vec<String>,
    },
    /// Remove a worktree set once everything in it is merged
    Done { slug: String },
    /// Run a target in the projects your changes reach, in every repository
    Affected {
        /// The target, such as check, test or build
        #[arg(short, long)]
        target: Option<String>,
        /// Compare with this commit of each repository
        #[arg(long, default_value = "origin/main")]
        base: String,
    },
    /// Check the workspace's rules: dependency direction, licenses, provenance, READMEs, pins
    Check {
        /// Record today's findings as known
        #[arg(long)]
        write_baseline: bool,
    },
    /// List what a directory is built from: license, who paid, origin, commit
    Provenance {
        path: PathBuf,
        /// Draft the rights-assertion table of DFARS 252.227-7017
        #[arg(long)]
        assertions: bool,
        #[arg(long)]
        json: bool,
    },
    /// Start a project from a template
    New { kind: new::Template, path: PathBuf },
    /// Record every repository's commit under a name
    Snapshot { name: String },
    /// Show each upstream pin, or move them to the upstream's main
    Pins {
        #[arg(value_parser = ["bump"])]
        action: Option<String>,
    },
    /// Print the project graph (the Nx plugin reads the JSON)
    Graph {
        #[arg(long)]
        json: bool,
    },
    /// Run a command in a build slot, with this project's own Cargo output directory
    Exec {
        /// First install the project's Node packages if its lock file changed
        #[arg(long)]
        install: bool,
        #[arg(last = true, required = true)]
        args: Vec<String>,
    },
    /// Read and move cards on the GitHub Projects boards in pm.toml
    Pm {
        #[command(subcommand)]
        cmd: pm::PmCmd,
    },
    /// Run Nx in this workspace
    Nx {
        #[arg(trailing_var_arg = true, allow_hyphen_values = true)]
        args: Vec<String>,
    },
}

fn run() -> Result<bool> {
    let cli = Cli::parse();
    let here = std::env::current_dir()?;
    if let Cmd::Pm { cmd } = cli.cmd {
        // pm needs only its config, so it also runs outside a workspace.
        let ws = match &cli.root {
            Some(r) => Some(ws::Ws::at(r)?),
            None => ws::Ws::find(&here).ok(),
        };
        let org = ws.as_ref().and_then(|w| w.universe.as_ref()).map(|u| u.org.clone());
        return pm::run(cmd, ws.as_ref().map(|w| w.root.as_path()), org.as_deref());
    }
    let ws = match &cli.root {
        Some(r) => ws::Ws::at(r)?,
        None => ws::Ws::find(&here)?,
    };
    match cli.cmd {
        Cmd::Sync => work::sync(&ws)?,
        Cmd::Status => work::status(&ws)?,
        Cmd::Work { slug, repos, full } => work::work(&ws, &slug, &repos, full)?,
        Cmd::Done { slug } => work::done(&ws, &slug)?,
        Cmd::Affected { target, base } => {
            let files = work::changed(&ws, &base)?;
            if files.is_empty() {
                println!("nothing changed");
                return Ok(true);
            }
            let args: Vec<String> = match target {
                Some(t) => vec!["affected".into(), "--stdin".into(), "-t".into(), t],
                None => ["show", "projects", "--affected", "--stdin"].map(String::from).to_vec(),
            };
            return work::nx(&ws, &args, Some(&(files.join("\n") + "\n")));
        }
        Cmd::Check { write_baseline } => {
            let g = graph::Graph::build(&ws)?;
            return Ok(check::report(&ws, &check::all(&ws, &g)?, write_baseline)? == 0);
        }
        Cmd::Provenance { path, assertions, json } => {
            let rows = report::rows(&ws, &graph::Graph::build(&ws)?, &path)?;
            if json {
                println!("{}", serde_json::to_string_pretty(&rows)?);
            } else if assertions {
                print!("{}", report::assertions(&rows));
            } else {
                print!("{}", report::table(&rows));
            }
        }
        Cmd::New { kind, path } => new::create(&ws, kind, &path)?,
        Cmd::Snapshot { name } => work::snapshot(&ws, &name)?,
        Cmd::Pins { action } => work::pins(&ws, action.is_some())?,
        Cmd::Graph { json } => {
            let g = graph::Graph::build(&ws)?;
            if json {
                println!("{}", g.json(&ws)?);
            } else {
                for p in g.projects.keys() {
                    println!("{p}{}", g.deps(p).iter().map(|d| format!("\n    {d}")).collect::<String>());
                }
            }
        }
        Cmd::Exec { install, args } => {
            let here = here.canonicalize()?;
            if install {
                slot::install(&ws, &here)?;
            }
            return Ok(slot::run(&ws, &here, &args)?.success());
        }
        Cmd::Nx { args } => return work::nx(&ws, &args, None),
        Cmd::Pm { .. } => unreachable!("handled above"),
    }
    Ok(true)
}

fn main() -> ExitCode {
    match run() {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::FAILURE,
        Err(e) => {
            eprintln!("uni: {e:#}");
            ExitCode::from(2)
        }
    }
}
