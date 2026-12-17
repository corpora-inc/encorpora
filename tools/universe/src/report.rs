//! `uni provenance`: every module a directory is built from, with whose it is, its license and who
//! paid for it, and a draft of the table a DoD proposal asserts its restrictions in.
use crate::graph::Graph;
use crate::prov::{self, Provenance};
use crate::ws::{Tier, Ws, git};
use anyhow::{Context, Result};
use serde::Serialize;
use std::collections::BTreeSet;
use std::path::Path;

#[derive(Serialize)]
pub struct Row {
    pub module: String,
    pub tier: &'static str,
    pub commit: String,
    /// The day its first file was committed.
    pub since: String,
    #[serde(flatten)]
    pub provenance: Provenance,
}

pub fn rows(ws: &Ws, g: &Graph, path: &Path) -> Result<Vec<Row>> {
    let path = path.canonicalize().with_context(|| format!("{}", path.display()))?;
    ws.repo_of(&path).with_context(|| format!("{} is not in a code repository", path.display()))?;
    // The projects in the directory, or else the one it is part of; and everything they build on.
    let mut start: Vec<&str> = g.projects.values().filter(|p| p.dir.starts_with(&path)).map(|p| p.name.as_str()).collect();
    if start.is_empty() {
        start.extend(g.owner(&path));
    }
    let mut dirs = BTreeSet::from([path]);
    for name in start.iter().flat_map(|n| g.closure(n)).collect::<BTreeSet<_>>() {
        dirs.insert(g.projects[&name].dir.clone());
        // A part of a project with a provenance of its own is a portion of its own.
        dirs.extend(g.parts(&name));
    }
    let mut out = Vec::new();
    for d in dirs {
        let Some(r) = ws.repo_of(&d) else { continue };
        let dir = d.to_string_lossy().into_owned();
        let first = git(&r.path, &["log", "--reverse", "--format=%as", "--diff-filter=A", "--", &dir])?;
        out.push(Row {
            module: format!("{}/{}", r.name, d.strip_prefix(&r.path)?.display()).trim_end_matches('/').into(),
            tier: r.tier.name(),
            commit: git(&r.path, &["log", "-1", "--format=%h", "--", &dir])?,
            since: first.lines().next().unwrap_or("uncommitted").into(),
            provenance: prov::resolve(r, &d)?,
        });
    }
    Ok(out)
}

pub fn table(rows: &[Row]) -> String {
    let mut s = String::from("| Module | Tier | Commit | Since | License | Paid by | Origin |\n|---|---|---|---|---|---|---|\n");
    for r in rows {
        let p = &r.provenance;
        s += &format!(
            "| {} | {} | {} | {} | {} | {} | {} |\n",
            r.module,
            r.tier,
            r.commit,
            r.since,
            p.license,
            p.funding.join(", "),
            p.origin
        );
    }
    s
}

/// A draft in the columns of DFARS 252.227-7017(d). Which category applies is a legal question when
/// funding is mixed or the code is public, so those rows say so and do not guess.
pub fn assertions(rows: &[Row]) -> String {
    let mut s = String::from(
        "Draft from PROVENANCE.toml files. Use the category names and clause numbers of the solicitation,\n\
         and take out what is not delivered, such as tools used only to test.\n\n\
         | Computer Software to be Furnished With Restrictions | Basis for Assertion | Asserted Rights Category | Name of Person Asserting Restrictions |\n|---|---|---|---|\n",
    );
    let mut not = Vec::new();
    for r in rows {
        let p = &r.provenance;
        let contracts: Vec<&str> = p.funding.iter().map(String::as_str).filter(|f| *f != "private").collect();
        let private = p.funding.iter().any(|f| f == "private");
        if !p.original() {
            not.push(format!("- {}: third party ({}), {}", r.module, p.license, p.origin));
            continue;
        }
        let (basis, category) = match (private, contracts.is_empty()) {
            (true, true) if r.tier == Tier::Public.name() => {
                not.push(format!(
                    "- {}: published under {}; commercial software under that license (DFARS 227.7202) is the likely route",
                    r.module, p.license
                ));
                continue;
            }
            (true, true) => ("Developed exclusively at private expense".to_string(), "Restricted rights"),
            (true, false) => (format!("Mixed: private and {}", contracts.join(", ")), "[counsel: mixed funding]"),
            (false, _) => {
                (format!("Developed under {}", contracts.join(", ")), "SBIR/STTR data rights, if an SBIR/STTR contract")
            }
        };
        s += &format!("| {} | {basis} | {category} | {} |\n", r.module, p.owner);
    }
    if !not.is_empty() {
        s += &format!("\nNot asserted:\n\n{}\n", not.join("\n"));
    }
    s
}
