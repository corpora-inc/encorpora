//! The project graph. A project is a directory with a `Cargo.toml`, `package.json`, `pyproject.toml`
//! or an Nx `project.json`; its name is its repository and path, `encorpora/amp`. Edges come from path
//! dependencies in manifests and from relative paths in source that lead into another project.
//!
//! The Nx plugin (`nx/plugin.mjs`) reads `uni graph --json`, so this is the only place that finds
//! projects and edges.
use crate::prov;
use crate::ws::{Repo, Ws, files, normalize};
use anyhow::{Context, Result};
use rayon::prelude::*;
use regex::Regex;
use serde_json::{Value, json};
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

#[derive(Clone, Debug, Default)]
pub struct Project {
    pub name: String,
    pub repo: String,
    pub dir: PathBuf,
    pub cargo: bool,
    pub python: bool,
    /// `package.json`, parsed.
    pub node: Option<Value>,
    /// The Nx `project.json`, parsed.
    pub nx: Option<Value>,
}

impl Project {
    /// The repository itself, see `Graph::build`.
    pub fn root(&self) -> bool {
        self.name == self.repo
    }

    /// A repository with no manifest of its own at the top.
    fn bare(&self) -> bool {
        self.root() && !self.cargo && !self.python && self.node.is_none() && self.nx.is_none()
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Kind {
    Manifest,
    Reference,
}

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Edge {
    pub from: String,
    /// The file that states the dependency.
    pub file: PathBuf,
    /// The path it leads to.
    pub path: PathBuf,
    /// The project that path is in, when it is in one.
    pub to: Option<String>,
    pub kind: Kind,
}

#[derive(Debug, Default)]
pub struct Graph {
    pub projects: BTreeMap<String, Project>,
    pub edges: Vec<Edge>,
    by_dir: HashMap<PathBuf, String>,
    /// Every directory with a PROVENANCE.toml.
    stated: Vec<PathBuf>,
    /// Import prefixes a project's tsconfig maps to directories, such as `@shared/`.
    aliases: HashMap<String, Vec<(String, PathBuf)>>,
}

const MANIFESTS: [&str; 4] = ["Cargo.toml", "package.json", "pyproject.toml", "project.json"];

/// A `project.json` is Nx's when it says so or names this project; other tools use the same file name.
fn nx_project(v: &Value, id: &str) -> bool {
    v.get("targets").is_some()
        || v.get("name").and_then(Value::as_str) == Some(id)
        || v.get("$schema").and_then(Value::as_str).is_some_and(|s| s.contains("nx"))
}

impl Graph {
    pub fn build(ws: &Ws) -> Result<Graph> {
        let mut g = Graph::default();
        let mut listed = Vec::new();
        for r in &ws.repos {
            let list = files(&r.path)?;
            for f in &list {
                g.add(r, f)?;
            }
            let here = |f: &&String| Path::new(f.as_str()).file_name().is_some_and(|n| n == prov::FILE);
            g.stated.extend(list.iter().filter(here).map(|f| r.path.join(f).parent().unwrap().to_path_buf()));
            listed.push((r, list));
        }
        for p in g.projects.values().filter(|p| p.node.is_some()) {
            let found = aliases(&p.dir);
            if !found.is_empty() {
                g.aliases.insert(p.name.clone(), found);
            }
        }
        for r in &ws.repos {
            // The repository itself stands for what is in no project: its root manifests and loose
            // files. It has no targets, and Nx does not see it.
            let root = Project { name: r.name.clone(), repo: r.name.clone(), dir: r.path.clone(), ..Default::default() };
            g.projects.entry(r.name.clone()).or_insert(root);
        }
        for p in g.projects.values().filter(|p| !p.root()) {
            g.by_dir.insert(p.dir.clone(), p.name.clone());
        }
        let mut edges: Vec<Edge> = g.projects.values().map(|p| g.manifest_edges(ws, p)).collect::<Result<Vec<_>>>()?.concat();
        for (r, list) in &listed {
            edges.par_extend(list.par_iter().flat_map_iter(|f| g.reference_edges(ws, &r.path.join(f))));
        }
        edges.sort();
        edges.dedup();
        g.edges = edges;
        Ok(g)
    }

    fn add(&mut self, r: &Repo, file: &str) -> Result<()> {
        let (dir, name) = file.rsplit_once('/').unwrap_or(("", file));
        if !MANIFESTS.contains(&name) || dir.split('/').any(|c| c.starts_with('.')) {
            return Ok(());
        }
        let path = r.path.join(file);
        let Ok(text) = fs::read_to_string(&path) else { return Ok(()) }; // deleted, not yet committed
        let parse = || serde_json::from_str::<Value>(&text).with_context(|| format!("parsing {}", path.display()));
        let id = format!("{}/{dir}", r.name).trim_end_matches('/').to_string();
        let nx = if name == "project.json" {
            let v = parse()?;
            if !nx_project(&v, &id) {
                return Ok(());
            }
            Some(v)
        } else {
            None
        };
        let p = self.projects.entry(id.clone()).or_insert_with(|| Project {
            name: id,
            repo: r.name.clone(),
            dir: r.path.join(dir),
            ..Default::default()
        });
        match name {
            "Cargo.toml" => p.cargo = true,
            "pyproject.toml" => p.python = true,
            "package.json" => p.node = Some(parse()?),
            _ => p.nx = nx,
        }
        Ok(())
    }

    /// The project a path is in: the deepest one above it.
    pub fn owner(&self, path: &Path) -> Option<&str> {
        path.ancestors().find_map(|d| self.by_dir.get(d)).map(String::as_str)
    }

    fn edge(&self, from: &str, file: &Path, path: PathBuf, kind: Kind) -> Option<Edge> {
        let to = self.owner(&path).map(String::from);
        (to.as_deref() != Some(from)).then(|| Edge { from: from.into(), file: file.into(), path, to, kind })
    }

    fn manifest_edges(&self, ws: &Ws, p: &Project) -> Result<Vec<Edge>> {
        let mut out = Vec::new();
        let mut push = |file: &Path, rel: &str| out.extend(self.edge(&p.name, file, normalize(&p.dir.join(rel)), Kind::Manifest));
        if p.cargo {
            let file = p.dir.join("Cargo.toml");
            let v = read_toml(&file)?;
            let mut paths = Vec::new();
            cargo_paths(&v, false, &mut paths);
            paths.iter().for_each(|s| push(&file, s));
            if let Some((root, names)) = inherited(ws, p, &v)? {
                for rel in names {
                    out.extend(self.edge(&p.name, &file, normalize(&root.join(rel)), Kind::Manifest));
                }
            }
        }
        let mut push = |file: &Path, rel: &str| out.extend(self.edge(&p.name, file, normalize(&p.dir.join(rel)), Kind::Manifest));
        if let Some(n) = &p.node {
            let file = p.dir.join("package.json");
            for k in ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"] {
                for v in n.get(k).and_then(Value::as_object).into_iter().flat_map(|o| o.values()).filter_map(Value::as_str) {
                    if let Some(rel) = v.strip_prefix("file:").or_else(|| v.strip_prefix("link:")) {
                        push(&file, rel);
                    }
                }
                // A package of the same repository, by name: npm and pnpm workspaces link them.
                for name in n.get(k).and_then(Value::as_object).into_iter().flat_map(|o| o.keys()) {
                    let named = |q: &&Project| q.node.as_ref().and_then(|n| n.get("name")).and_then(Value::as_str) == Some(name);
                    if let Some(q) = self.projects.values().filter(|q| q.repo == p.repo).find(named) {
                        push(&file, &q.dir.to_string_lossy());
                    }
                }
            }
        }
        if p.python {
            let file = p.dir.join("pyproject.toml");
            let v = read_toml(&file)?;
            let sources = v.get("tool").and_then(|t| t.get("uv")).and_then(|t| t.get("sources")).and_then(|t| t.as_table());
            for s in sources.into_iter().flat_map(|t| t.values()) {
                if let Some(rel) = s.get("path").and_then(|x| x.as_str()) {
                    push(&file, rel);
                }
            }
        }
        // Nx's own way to state an edge the files do not show.
        for d in p.nx.iter().filter_map(|n| n.get("implicitDependencies")).filter_map(Value::as_array).flatten() {
            if let Some(t) = d.as_str().and_then(|d| self.projects.get(d)) {
                out.extend(self.edge(&p.name, &p.dir.join("project.json"), t.dir.clone(), Kind::Manifest));
            }
        }
        Ok(out)
    }

    /// Paths in string literals that lead out of the file's project: relative ones, and ones that
    /// start with a prefix its tsconfig maps.
    fn reference_edges(&self, ws: &Ws, file: &Path) -> Vec<Edge> {
        static TEXT: LazyLock<Regex> =
            LazyLock::new(|| Regex::new(r#"["'`]([@~#.\w][^"'`\s$*{}<>|]*/[^"'`\s$*{}<>|]*)(?:/\*+)?["'`]"#).unwrap());
        let name = file.file_name().unwrap_or_default().to_string_lossy();
        let ext = file.extension().unwrap_or_default().to_string_lossy().into_owned();
        let code = ["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs", "py", "rs", "css"].contains(&ext.as_str());
        if !code && !(name.starts_with("tsconfig") && ext == "json") {
            return Vec::new();
        }
        let Some(repo) = ws.repo_of(file) else { return Vec::new() };
        let from = self.owner(file).unwrap_or(&repo.name);
        if fs::metadata(file).map(|m| m.len() > 1_000_000).unwrap_or(true) {
            return Vec::new(); // a bundle or data, not source
        }
        let Ok(text) = fs::read_to_string(file) else { return Vec::new() };
        let dir = file.parent().unwrap();
        let aliases = self.aliases.get(from).map(Vec::as_slice).unwrap_or_default();
        // TypeScript may leave an extension out, or name the JavaScript file it will become.
        let there = |p: &Path| {
            let source = match p.extension().and_then(|e| e.to_str()) {
                Some("js") => &["ts", "tsx"][..],
                Some("jsx") => &["tsx"],
                Some("mjs") => &["mts"],
                Some("cjs") => &["cts"],
                _ => &[],
            };
            p.exists()
                || ["ts", "tsx", "js", "mjs"].iter().any(|e| p.with_added_extension(e).exists())
                || source.iter().any(|e| p.with_extension(e).exists())
        };
        // Beside a repository, its own CI has only the upstreams its repo.toml lists. On its own, that
        // is what is checked out here. In the universe the rest is here too, so a path that leads
        // nowhere counts unless it is in one of those: CI cannot look, and reports it.
        let seen = |p: &Path| match ws.universe {
            None => ws.repo_of(p).is_some(),
            Some(_) => repo.path.parent().is_some_and(|up| repo.upstream.keys().any(|u| p.starts_with(up.join(u)))),
        };
        TEXT.captures_iter(&text)
            .filter_map(|c| {
                let s = c.get(1).unwrap().as_str();
                if s.starts_with("../") || s.starts_with("./") {
                    return Some(normalize(&dir.join(s)));
                }
                aliases.iter().find_map(|(prefix, to)| s.strip_prefix(prefix.as_str()).map(|rest| normalize(&to.join(rest))))
            })
            .filter(|p| !repo.path.starts_with(p))
            .filter(|p| {
                // A repository that is not checked out here cannot be looked into. Its directory would
                // be beside this one, so that is what counts as leading to it. Not in Python, which does
                // not import by path: there it is a fixture or a message. And not for a lone name beside
                // this repository, which is a file: code is inside a repository's directory.
                let beside = ext != "py"
                    && !p.starts_with(&repo.path)
                    && repo.path.parent().and_then(|up| p.strip_prefix(up).ok()).is_some_and(|r| r.components().count() > 1);
                there(p) || (beside && !seen(p))
            })
            .filter_map(|p| self.edge(from, file, p, Kind::Reference))
            .collect()
    }

    /// Directories inside a project, not in a project of their own, that state a provenance.
    pub fn parts(&self, name: &str) -> Vec<PathBuf> {
        self.stated.iter().filter(|d| **d != self.projects[name].dir && self.owner(d) == Some(name)).cloned().collect()
    }

    pub fn deps(&self, name: &str) -> BTreeSet<&str> {
        self.edges.iter().filter(|e| e.from == name).filter_map(|e| e.to.as_deref()).collect()
    }

    /// The project and everything it depends on, directly or not.
    pub fn closure(&self, name: &str) -> BTreeSet<String> {
        let mut seen = BTreeSet::new();
        let mut todo = vec![name.to_string()];
        while let Some(n) = todo.pop() {
            if seen.insert(n.clone()) {
                todo.extend(self.deps(&n).into_iter().map(String::from));
            }
        }
        seen
    }

    /// What the Nx plugin needs: the projects under the workspace root, their targets and edges.
    pub fn json(&self, ws: &Ws) -> Result<Value> {
        let here = |p: &Project| p.dir.starts_with(&ws.root) && !p.bare();
        let mut projects = Vec::new();
        for p in self.projects.values().filter(|p| here(p)) {
            let repo = ws.repo(&p.repo).unwrap();
            let pr = prov::resolve(repo, &p.dir)?;
            let mut tags = vec![format!("tier:{}", repo.tier.name()), format!("license:{}", pr.license)];
            tags.extend(pr.funding.iter().map(|f| format!("funding:{f}")));
            for (on, lang) in [(p.cargo, "rust"), (p.node.is_some(), "node"), (p.python, "python")] {
                if on {
                    tags.push(format!("lang:{lang}"));
                }
            }
            if !pr.original() {
                tags.push("vendored".into());
            }
            projects.push(json!({
                "name": p.name,
                "root": p.dir.strip_prefix(&ws.root)?,
                "tags": tags,
                "targets": if pr.original() { targets(p) } else { json!({}) },
            }));
        }
        let edges: Vec<Value> = self
            .edges
            .iter()
            .filter(|e| here(&self.projects[&e.from]) && e.to.as_ref().is_some_and(|t| here(&self.projects[t])))
            .map(|e| json!({"source": e.from, "target": e.to, "sourceFile": e.file.strip_prefix(&ws.root).unwrap()}))
            .collect();
        Ok(json!({"projects": projects, "dependencies": edges}))
    }
}

/// The targets a project gets from its manifests. A `project.json` beside them adds to or replaces
/// these. `build` is not cached: only `project.json` can say which files a build writes.
fn targets(p: &Project) -> Value {
    let mut cmds: BTreeMap<&str, Vec<String>> = BTreeMap::new();
    let mut runtime = Vec::new();
    if p.cargo {
        let locked = if p.dir.join("Cargo.lock").is_file() { " --locked" } else { "" };
        cmds.entry("build").or_default().push(format!("uni exec -- cargo build{locked}"));
        cmds.entry("test").or_default().push(format!("uni exec -- cargo test{locked}"));
        cmds.entry("lint").or_default().push(format!("uni exec -- cargo clippy{locked} --all-targets"));
        runtime.push("rustc --version");
    }
    if let Some(scripts) = p.node.as_ref().and_then(|n| n.get("scripts")).and_then(Value::as_object) {
        let pm = if p.dir.join("pnpm-lock.yaml").is_file() { "pnpm" } else { "npm" };
        for (target, names) in [
            ("build", &["build"][..]),
            ("test", &["test"]),
            ("lint", &["lint"]),
            ("typecheck", &["typecheck", "tsc"]),
            ("dev", &["dev"]),
        ] {
            if let Some(s) = names.iter().find(|s| scripts.contains_key(**s)) {
                let run = if target == "dev" { format!("{pm} run {s}") } else { format!("uni exec --install -- {pm} run {s}") };
                cmds.entry(target).or_default().push(run);
            }
        }
        runtime.push("node --version");
    }
    if p.python && p.dir.join("uv.lock").is_file() {
        cmds.entry("test").or_default().push("uni exec -- uv run --frozen pytest -q".into());
        runtime.push("uv --version");
    }
    let mut inputs = vec![json!("default"), json!("^default")];
    inputs.extend(runtime.iter().map(|r| json!({"runtime": r})));
    let mut out = serde_json::Map::new();
    let mut parts = Vec::new();
    for (target, commands) in &cmds {
        let mut t =
            json!({"executor": "nx:run-commands", "options": {"commands": commands, "cwd": "{projectRoot}", "parallel": false}});
        match *target {
            "dev" => t["continuous"] = json!(true),
            "build" => t["inputs"] = json!(inputs),
            _ => {
                t["cache"] = json!(true);
                t["inputs"] = json!(inputs);
                parts.push(*target);
            }
        }
        out.insert(target.to_string(), t);
    }
    if !parts.is_empty() {
        out.insert("check".into(), json!({"executor": "nx:noop", "dependsOn": parts}));
    }
    Value::Object(out)
}

/// `"@shared/*": ["../packs/shared/*"]` in a project's tsconfig files. They may hold comments, so this
/// reads them as text.
fn aliases(dir: &Path) -> Vec<(String, PathBuf)> {
    static MAPPED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#""([^"*\s]+/)\*"\s*:\s*\[\s*"([^"*]+/)\*""#).unwrap());
    static BASE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#""baseUrl"\s*:\s*"([^"]+)""#).unwrap());
    let mut out = Vec::new();
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        if name.starts_with("tsconfig") && name.ends_with(".json") {
            let text = fs::read_to_string(e.path()).unwrap_or_default();
            let base = BASE.captures(&text).map_or(dir.to_path_buf(), |c| dir.join(&c[1]));
            out.extend(MAPPED.captures_iter(&text).map(|c| (c[1].to_string(), normalize(&base.join(&c[2])))));
        }
    }
    out
}

fn read_toml(file: &Path) -> Result<toml::Value> {
    toml::from_str(&fs::read_to_string(file)?).with_context(|| format!("parsing {}", file.display()))
}

/// Every `path` of a dependency or patch in a Cargo manifest, at any depth (`[target.x.dependencies]`).
fn cargo_paths(v: &toml::Value, inside: bool, out: &mut Vec<String>) {
    let Some(t) = v.as_table() else { return };
    if inside && let Some(p) = t.get("path").and_then(|p| p.as_str()) {
        out.push(p.into());
    }
    for (k, v) in t {
        cargo_paths(v, inside || k.ends_with("dependencies") || k == "patch", out);
    }
}

/// Dependencies a crate takes from its Cargo workspace (`x.workspace = true`): the workspace's
/// directory and the paths it gives them.
fn inherited(ws: &Ws, p: &Project, v: &toml::Value) -> Result<Option<(PathBuf, Vec<String>)>> {
    let mut names = Vec::new();
    let targets = v.get("target").and_then(|t| t.as_table()).into_iter().flat_map(|t| t.values());
    for (table, k) in targets.chain([v]).flat_map(|t| ["dependencies", "dev-dependencies", "build-dependencies"].map(|k| (t, k)))
    {
        for (name, d) in table.get(k).and_then(|d| d.as_table()).into_iter().flatten() {
            if d.get("workspace").and_then(|w| w.as_bool()) == Some(true) {
                names.push(name.clone());
            }
        }
    }
    if names.is_empty() {
        return Ok(None);
    }
    let top = ws.repo(&p.repo).map(|r| r.path.clone()).unwrap_or_default();
    for d in p.dir.ancestors().take_while(|d| d.starts_with(&top)) {
        let file = d.join("Cargo.toml");
        if !file.is_file() {
            continue;
        }
        if let Some(deps) = read_toml(&file)?.get("workspace").and_then(|w| w.get("dependencies")) {
            let path = |n: &String| deps.get(n).and_then(|d| d.get("path")).and_then(|p| p.as_str()).map(String::from);
            return Ok(Some((d.to_path_buf(), names.iter().filter_map(path).collect())));
        }
    }
    Ok(None)
}
