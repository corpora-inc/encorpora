//! `uni check`: the rules the workspace rests on.
//!
//! - direction: code depends only on code its readers can also read (gov, then private, then public)
//! - copyleft: no GPL or AGPL code in what we ship under our own license
//! - provenance, license: what a directory's license file or manifest says matches its provenance
//! - readme: every project says what it is for
//! - unowned: a project's imports lead to other projects, so a change there reaches it
//! - lock: a committed Cargo.lock is up to date, so the licenses it ships can be read
//! - name: an Nx `project.json` uses the project's name
//! - pin: each upstream is pinned to a commit on its main branch
//! - denylist: nothing the universe's private `denylist.txt` names is added to a public repository
//!
//! Findings of the license, readme, unowned and lock rules can be listed in a repository's
//! `.uni-baseline`, so a repository that predates them fails only on something new.
use crate::graph::{Graph, Project};
use crate::prov;
use crate::ws::{Repo, Tier, Ws, files, git, git_ok};
use anyhow::{Context, Result, bail};
use rayon::prelude::*;
use regex::Regex;
use serde_json::Value;
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

pub const BASELINE: &str = ".uni-baseline";

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Finding {
    pub repo: String,
    pub rule: &'static str,
    /// The path the finding is about, in its repository.
    pub path: String,
    pub says: String,
}

impl Finding {
    /// One line in the baseline. It leaves the message out, so rewording one changes nothing.
    pub fn key(&self) -> String {
        format!("{} {}", self.rule, self.path)
    }
    fn can_wait(&self, ws: &Ws) -> bool {
        match self.rule {
            "direction" | "pin" | "name" | "denylist" => false,
            "copyleft" => ws.repo(&self.repo).is_some_and(|r| r.tier == Tier::Public),
            _ => true,
        }
    }
}

pub fn all(ws: &Ws, g: &Graph) -> Result<Vec<Finding>> {
    let mut out = direction(ws, g);
    out.extend(unowned(ws, g));
    for r in &ws.repos {
        out.extend(licenses(r)?);
        out.extend(pins(ws, r));
        out.extend(denied(ws, r)?);
    }
    let each: Vec<Vec<Finding>> =
        g.projects.values().collect::<Vec<_>>().par_iter().map(|p| project(ws, g, p)).collect::<Result<_>>()?;
    out.extend(each.into_iter().flatten());
    out.sort();
    out.dedup();
    Ok(out)
}

fn project(ws: &Ws, g: &Graph, p: &Project) -> Result<Vec<Finding>> {
    let mut out = Vec::new();
    let repo = ws.repo(&p.repo).unwrap();
    let at = |file: &str| rel(repo, &p.dir.join(file));
    let find = |rule, path, says| Finding { repo: p.repo.clone(), rule, path, says };
    let pr = prov::resolve(repo, &p.dir)?;
    if pr.original() && !p.root() && !p.dir.join("README.md").is_file() {
        out.push(find("readme", at(""), "has no README.md saying what it is for".into()));
    }
    if let Some(n) = p.nx.as_ref() {
        let name = n.get("name").and_then(Value::as_str).unwrap_or_default();
        if name != p.name {
            out.push(find("name", at("project.json"), format!("must have \"name\": \"{}\"", p.name)));
        }
    }
    let mut stated = Vec::new();
    if let Some(l) = p.node.as_ref().and_then(|n| n.get("license")).and_then(Value::as_str) {
        stated.push(("package.json", l.to_string()));
    }
    for (file, table, on) in [("Cargo.toml", "package", p.cargo), ("pyproject.toml", "project", p.python)] {
        if on {
            let v: toml::Value = toml::from_str(&fs::read_to_string(p.dir.join(file))?)?;
            if let Some(l) = v.get(table).and_then(|t| t.get("license")).and_then(|l| l.as_str()) {
                stated.push((file, l.to_string()));
            }
        }
    }
    for (file, l) in stated {
        // These two say "see the license file", which the license rule reads.
        if !l.is_empty() && !l.starts_with("SEE LICENSE IN") && l != "UNLICENSED" && l != pr.license {
            out.push(find("license", at(file), format!("says {l}; its provenance says {}", pr.license)));
        }
    }
    if pr.original() && !prov::copyleft(&pr.license) {
        let mut ships = third_party(ws, &p.dir)?;
        if p.cargo && p.dir.join("Cargo.lock").is_file() {
            match crates(&p.dir)? {
                Some(c) => ships.extend(c),
                None => out.push(find("lock", at("Cargo.lock"), "is out of date: cargo build --locked fails".into())),
            }
        }
        for (what, l) in ships {
            if prov::copyleft(&l) {
                out.push(find("copyleft", format!("{}:{what}", at("")), format!("ships {what}, licensed {l}")));
            }
        }
        for part in g.parts(&p.name) {
            let prov::Provenance { license: l, separate, .. } = prov::resolve(repo, &part)?;
            if prov::copyleft(&l) && separate.is_none() {
                out.push(find("copyleft", rel(repo, &part), format!("holds code licensed {l} in {}", p.name)));
            }
        }
        for d in g.closure(&p.name).into_iter().filter(|d| *d != p.name) {
            let dp = &g.projects[&d];
            let l = prov::resolve(ws.repo(&dp.repo).unwrap(), &dp.dir)?.license;
            if prov::copyleft(&l) {
                out.push(find("copyleft", format!("{}:{d}", at("")), format!("depends on {d}, licensed {l}")));
            }
        }
    }
    Ok(out)
}

fn rel(r: &Repo, p: &Path) -> String {
    p.strip_prefix(&r.path).unwrap_or(p).to_string_lossy().trim_end_matches('/').into()
}

fn direction(ws: &Ws, g: &Graph) -> Vec<Finding> {
    let mut out = Vec::new();
    for e in &g.edges {
        let from = ws.repo(&g.projects[&e.from].repo).unwrap();
        if e.path.starts_with(&from.path) {
            continue;
        }
        let to = ws.repo_of(&e.path);
        let allowed = to.is_some_and(|t| t.tier < from.tier && from.upstream.contains_key(&t.name));
        if !allowed {
            let says = match to {
                Some(t) if t.tier >= from.tier => {
                    format!("{} code cannot depend on {} code: {}", from.tier.name(), t.tier.name(), e.path.display())
                }
                Some(t) => format!("depends on {}, which repo.toml does not list under [upstream]", t.name),
                None => format!("depends on a path outside every repository checked out here: {}", e.path.display()),
            };
            out.push(Finding { repo: from.name.clone(), rule: "direction", path: rel(from, &e.file), says });
        }
    }
    out
}

/// Imports of code that is in no project of its repository: nothing tells the importer it changed.
fn unowned(ws: &Ws, g: &Graph) -> Vec<Finding> {
    let mut out = Vec::new();
    for e in g.edges.iter().filter(|e| e.to.is_none() && !g.projects[&e.from].root()) {
        let repo = ws.repo(&g.projects[&e.from].repo).unwrap();
        if e.path.starts_with(&repo.path) {
            let (from, to) = (rel(repo, &g.projects[&e.from].dir), rel(repo, &e.path));
            let says = format!("imports {to}, which is in no project; give its directory a project.json");
            out.push(Finding { repo: repo.name.clone(), rule: "unowned", path: format!("{from}:{to}"), says });
        }
    }
    out
}

/// License files that contradict the provenance of their directory.
fn licenses(r: &Repo) -> Result<Vec<Finding>> {
    let mut out = Vec::new();
    for f in files(&r.path)? {
        let path = Path::new(&f);
        let name = path.file_name().unwrap_or_default().to_string_lossy().to_uppercase();
        if !matches!(name.as_str(), "LICENSE" | "LICENSE.TXT" | "LICENSE.MD" | "COPYING") {
            continue;
        }
        let file = r.path.join(&f);
        let pr = prov::resolve(r, file.parent().unwrap())?;
        let text = String::from_utf8_lossy(&fs::read(&file).unwrap_or_default()).into_owned();
        let says = match prov::of_text(&text) {
            Some(id) if prov::names(&pr.license, id) => continue,
            Some(id) => format!("is {id}; its provenance says {}", pr.license),
            None if file.parent().unwrap().join(prov::FILE).is_file() => continue,
            None => format!("has terms of its own; say which in a {} beside it", prov::FILE),
        };
        out.push(Finding { repo: r.name.clone(), rule: "license", path: f, says });
    }
    Ok(out)
}

/// Packages and their licenses.
type Packages = BTreeSet<(String, String)>;

/// The npm, pnpm and Python packages a project ships: from npm's lock file, and for pnpm and uv,
/// whose lock files leave licenses out, from the installed packages.
fn third_party(ws: &Ws, dir: &Path) -> Result<Packages> {
    let mut out = Packages::new();
    if dir.join("pnpm-lock.yaml").is_file() {
        crate::slot::install(ws, dir)?;
        let v: Value = serde_json::from_str(&output(dir, &["pnpm", "licenses", "list", "--prod", "--json"])?).unwrap_or_default();
        for (license, packages) in v.as_object().into_iter().flatten() {
            let names = packages.as_array().into_iter().flatten().filter_map(|p| p["name"].as_str());
            out.extend(names.map(|n| (n.to_string(), license.clone())));
        }
    }
    if dir.join("uv.lock").is_file() {
        output(dir, &["uv", "sync", "--frozen", "--quiet"])?;
        let list = [
            "uv",
            "export",
            "--frozen",
            "--quiet",
            "--no-dev",
            "--no-hashes",
            "--no-header",
            "--no-annotate",
            "--no-emit-project",
        ];
        let ships: BTreeSet<String> = output(dir, &list)?.lines().filter_map(|l| l.split("==").next()).map(python_name).collect();
        for file in metadata(&dir.join(".venv")) {
            let text = fs::read_to_string(file)?;
            let head = text.split("\n\n").next().unwrap_or_default();
            let field = |k: &str| head.lines().filter_map(|l| l.strip_prefix(k)).map(str::trim).collect::<Vec<_>>();
            let name = python_name(field("Name:").first().unwrap_or(&""));
            if ships.contains(&name) {
                let short = |k: &str| field(k).first().filter(|s| !s.is_empty() && s.len() < 80).map(|s| s.to_string());
                let classified = field("Classifier: License ::").iter().find_map(|c| classifier(c)).map(String::from);
                out.extend(short("License-Expression:").or(classified).or(short("License:")).map(|l| (name, l)));
            }
        }
    }
    let lock = dir.join("package-lock.json");
    if lock.is_file() {
        let v: Value = serde_json::from_str(&fs::read_to_string(&lock)?).with_context(|| format!("{}", lock.display()))?;
        for (k, p) in v.get("packages").and_then(Value::as_object).into_iter().flatten() {
            let dev = p.get("dev").and_then(Value::as_bool) == Some(true);
            if let (Some((_, name)), false, Some(l)) =
                (k.rsplit_once("node_modules/"), dev, p.get("license").and_then(Value::as_str))
            {
                out.insert((name.to_string(), l.to_string()));
            }
        }
    }
    Ok(out)
}

/// The crates a package is built from, or None when its lock file is out of date.
fn crates(dir: &Path) -> Result<Option<Packages>> {
    let meta = |offline: &[&str]| {
        Command::new("cargo").args(["metadata", "--locked", "--format-version", "1"]).args(offline).current_dir(dir).output()
    };
    let mut o = meta(&["--offline"])?;
    if !o.status.success() {
        o = meta(&[])?;
    }
    if !o.status.success() {
        let text = String::from_utf8_lossy(&o.stderr);
        if text.contains("--locked") {
            return Ok(None);
        }
        bail!("cargo metadata in {}: {}", dir.display(), text.trim());
    }
    let v: Value = serde_json::from_slice(&o.stdout)?;
    let others = v["packages"].as_array().into_iter().flatten().filter(|p| !p["source"].is_null());
    Ok(Some(others.filter_map(|p| Some((p["name"].as_str()?.into(), p["license"].as_str()?.into()))).collect()))
}

fn output(dir: &Path, args: &[&str]) -> Result<String> {
    let o = Command::new(args[0]).args(&args[1..]).current_dir(dir).output().with_context(|| format!("running {}", args[0]))?;
    if !o.status.success() {
        bail!("{} in {}: {}", args.join(" "), dir.display(), String::from_utf8_lossy(&o.stderr).trim());
    }
    Ok(String::from_utf8_lossy(&o.stdout).into_owned())
}

fn python_name(s: &str) -> String {
    s.trim().to_lowercase().replace(['_', '.'], "-")
}

/// The metadata file of every package in a virtual environment.
fn metadata(venv: &Path) -> Vec<PathBuf> {
    let inside = |d: PathBuf| fs::read_dir(d).into_iter().flatten().flatten().map(|e| e.path());
    let packages = inside(venv.join("lib")).flat_map(|py| inside(py.join("site-packages")));
    packages.map(|p| p.join("METADATA")).filter(|p| p.is_file()).collect()
}

/// The SPDX id of a Python license classifier, when it is a GPL or AGPL one.
fn classifier(c: &str) -> Option<&'static str> {
    if c.contains("Affero General Public") {
        Some("AGPL-3.0")
    } else if c.contains("General Public License") && !c.contains("Lesser") && !c.contains("Library") {
        Some("GPL-3.0")
    } else {
        None
    }
}

fn pins(ws: &Ws, r: &Repo) -> Vec<Finding> {
    let mut out = Vec::new();
    for (up, sha) in &r.upstream {
        let says = if sha.len() != 40 || !sha.bytes().all(|b| b.is_ascii_hexdigit()) {
            format!("pins {up} to {sha:?}, not a full commit id")
        } else if let Some(u) = ws.repo(up)
            && ws.universe.is_some()
            && !git_ok(&u.path, &["merge-base", "--is-ancestor", sha, "origin/main"])
        {
            format!("pins {up} to {}, which is not on its main branch", &sha[..9])
        } else {
            continue;
        };
        out.push(Finding { repo: r.name.clone(), rule: "pin", path: "repo.toml".into(), says });
    }
    out
}

/// Lines a public repository adds to its main branch that the universe's `denylist.txt` names. The
/// list is private, so this runs only in the universe, before anything is pushed.
fn denied(ws: &Ws, r: &Repo) -> Result<Vec<Finding>> {
    let list = fs::read_to_string(ws.root.join("denylist.txt")).unwrap_or_default();
    if ws.universe.is_none() || r.tier != Tier::Public {
        return Ok(Vec::new());
    }
    let rules: Vec<Regex> = list
        .lines()
        .filter(|l| !l.trim().is_empty() && !l.starts_with('#'))
        .map(|l| Regex::new(l).with_context(|| format!("denylist.txt: {l}")))
        .collect::<Result<_>>()?;
    let from = git(&r.path, &["merge-base", "origin/main", "HEAD"])?;
    let mut added: Vec<(String, String)> = Vec::new();
    let mut file = String::new();
    for l in git(&r.path, &["-c", "core.quotepath=off", "diff", "-U0", "--no-color", "--no-renames", &from])?.lines() {
        if let Some(f) = l.strip_prefix("+++ b/") {
            file = f.into();
            added.push((file.clone(), file.clone()));
        } else if let Some(text) = l.strip_prefix('+') {
            added.push((file.clone(), text.into()));
        }
    }
    for f in git(&r.path, &["-c", "core.quotepath=off", "ls-files", "-o", "--exclude-standard"])?.lines() {
        added.push((f.into(), f.into()));
        let text = fs::read(r.path.join(f)).unwrap_or_default();
        added.extend(String::from_utf8_lossy(&text).lines().map(|l| (f.to_string(), l.to_string())));
    }
    let mut out = Vec::new();
    for (path, line) in added {
        if let Some(rule) = rules.iter().find(|x| x.is_match(&line)) {
            let says = format!("adds something private to a public repository (denylist: {rule})");
            out.push(Finding { repo: r.name.clone(), rule: "denylist", path, says });
        }
    }
    Ok(out)
}

fn baseline(r: &Repo) -> BTreeSet<String> {
    let text = fs::read_to_string(r.path.join(BASELINE)).unwrap_or_default();
    text.lines().filter(|l| !l.is_empty() && !l.starts_with('#')).map(String::from).collect()
}

/// Prints what is wrong and returns how many findings fail the check.
pub fn report(ws: &Ws, found: &[Finding], write: bool) -> Result<usize> {
    let mut failing = 0;
    for r in &ws.repos {
        // On its own, a repository answers for itself, not for the upstreams beside it.
        if ws.universe.is_none() && r.path != ws.root {
            continue;
        }
        let mine: Vec<&Finding> = found.iter().filter(|f| f.repo == r.name).collect();
        if write {
            let keys: BTreeSet<String> = mine.iter().filter(|f| f.can_wait(ws)).map(|f| f.key()).collect();
            let head = "# What `uni check` already found here. Fix one, delete its line; add none.\n";
            let body: String = keys.iter().map(|k| format!("{k}\n")).collect();
            fs::write(r.path.join(BASELINE), format!("{head}{body}"))?;
        }
        let known = baseline(r);
        let (old, new): (Vec<_>, Vec<_>) = mine.into_iter().partition(|f| f.can_wait(ws) && known.contains(&f.key()));
        for f in &new {
            println!("{}: {}/{} {}", f.rule, r.name, f.path, f.says);
        }
        let keys: BTreeSet<String> = old.iter().map(|f| f.key()).collect();
        for gone in known.difference(&keys) {
            println!("note: {}/{BASELINE} lists something that is fixed: {gone}", r.name);
        }
        println!("{}: {} new, {} known", r.name, new.len(), old.len());
        failing += new.len();
    }
    Ok(failing)
}
