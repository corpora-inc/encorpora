//! Where we are: the universe (a directory with `repos.toml` and the repositories mounted in it) or
//! one repository on its own (a directory with `repo.toml`), with the upstream checkouts beside it.
use anyhow::{Context, Result, bail};
use serde::Deserialize;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::Command;

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Tier {
    /// Anyone may read it.
    Public,
    /// Corpora's own people and agents.
    Private,
    /// The people on a contract.
    Gov,
}

impl Tier {
    pub fn name(self) -> &'static str {
        match self {
            Tier::Public => "public",
            Tier::Private => "private",
            Tier::Gov => "gov",
        }
    }
}

/// `repo.toml`, at the root of each repository whose code is in the graph.
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RepoFile {
    pub name: String,
    pub tier: Tier,
    /// The repositories this one builds against, each pinned to a commit.
    #[serde(default)]
    pub upstream: BTreeMap<String, String>,
    /// Paths from the repository's root that its builds and checks make again. `uni done` may remove them.
    #[serde(default)]
    pub outputs: Vec<String>,
}

/// One row of the universe's `repos.toml`.
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Mount {
    pub name: String,
    pub holds: String,
    /// True when the repository's code is in the graph (it then has a `repo.toml`).
    #[serde(default)]
    pub graph: bool,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct ReposFile {
    org: String,
    repo: Vec<Mount>,
}

#[derive(Clone, Debug)]
pub struct Repo {
    pub name: String,
    pub tier: Tier,
    pub upstream: BTreeMap<String, String>,
    pub outputs: Vec<String>,
    pub path: PathBuf,
}

#[derive(Debug)]
pub struct Ws {
    pub root: PathBuf,
    /// Some in the universe, None in a repository on its own.
    pub universe: Option<Universe>,
    /// The repositories in the graph that are checked out here.
    pub repos: Vec<Repo>,
}

#[derive(Debug)]
pub struct Universe {
    pub org: String,
    pub mounts: Vec<Mount>,
}

pub fn read_repo(dir: &Path) -> Result<Repo> {
    let file = dir.join("repo.toml");
    let text = fs::read_to_string(&file).with_context(|| format!("reading {}", file.display()))?;
    let r: RepoFile = toml::from_str(&text).with_context(|| format!("parsing {}", file.display()))?;
    Ok(Repo { name: r.name, tier: r.tier, upstream: r.upstream, outputs: r.outputs, path: dir.to_path_buf() })
}

impl Ws {
    /// The workspace `start` is in: the nearest universe above it, else the nearest repository.
    pub fn find(start: &Path) -> Result<Ws> {
        let start = start.canonicalize().with_context(|| format!("{}", start.display()))?;
        if let Some(d) = start.ancestors().find(|d| d.join("repos.toml").is_file()) {
            return Ws::at(d);
        }
        match start.ancestors().find(|d| d.join("repo.toml").is_file()) {
            Some(d) => Ws::at(d),
            None => bail!("no repos.toml or repo.toml in {} or above it", start.display()),
        }
    }

    /// The workspace whose root is exactly `root`.
    pub fn at(root: &Path) -> Result<Ws> {
        let root = root.canonicalize().with_context(|| format!("{}", root.display()))?;
        let file = root.join("repos.toml");
        if file.is_file() {
            let f: ReposFile =
                toml::from_str(&fs::read_to_string(&file)?).with_context(|| format!("parsing {}", file.display()))?;
            let mut repos = Vec::new();
            for m in f.repo.iter().filter(|m| m.graph) {
                let dir = root.join(&m.name);
                if dir.join("repo.toml").is_file() {
                    let r = read_repo(&dir)?;
                    if r.name != m.name {
                        bail!("{}/repo.toml says its name is {}", m.name, r.name);
                    }
                    repos.push(r);
                }
            }
            return Ok(Ws { root, universe: Some(Universe { org: f.org, mounts: f.repo }), repos });
        }
        // On its own: this repository and whichever upstreams are checked out beside it.
        let me = read_repo(&root)?;
        let mut repos = vec![me];
        let mut i = 0;
        while i < repos.len() {
            for up in repos[i].upstream.keys().cloned().collect::<Vec<_>>() {
                let dir = root.parent().unwrap_or(&root).join(&up);
                if !repos.iter().any(|r| r.name == up) && dir.join("repo.toml").is_file() {
                    repos.push(read_repo(&dir)?);
                }
            }
            i += 1;
        }
        Ok(Ws { root, universe: None, repos })
    }

    pub fn repo(&self, name: &str) -> Option<&Repo> {
        self.repos.iter().find(|r| r.name == name)
    }

    /// The repository a path is in.
    pub fn repo_of(&self, path: &Path) -> Option<&Repo> {
        self.repos.iter().find(|r| path.starts_with(&r.path))
    }

    pub fn universe(&self) -> Result<&Universe> {
        self.universe.as_ref().context("this command runs in the universe (a directory with repos.toml)")
    }

    /// Names this checkout: the directory's name, `universe` or a worktree set's slug.
    pub fn key(&self) -> String {
        self.root.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "root".into())
    }
}

/// Resolves `.` and `..` without touching the disk, so a path that does not exist still resolves.
pub fn normalize(p: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for c in p.components() {
        match c {
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            c => out.push(c),
        }
    }
    out
}

/// Runs git in `dir` and returns its trimmed output.
pub fn git(dir: &Path, args: &[&str]) -> Result<String> {
    let out = Command::new("git").arg("-C").arg(dir).args(args).output().context("running git")?;
    if !out.status.success() {
        bail!("git {} in {}: {}", args.join(" "), dir.display(), String::from_utf8_lossy(&out.stderr).trim());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim_end().to_string())
}

pub fn git_ok(dir: &Path, args: &[&str]) -> bool {
    git(dir, args).is_ok()
}

/// Every file git knows or would add, relative to the repository.
pub fn files(repo: &Path) -> Result<Vec<String>> {
    let out = git(repo, &["-c", "core.quotepath=off", "ls-files", "-z", "-co", "--exclude-standard"])?;
    let mut v: Vec<String> = out.split('\0').filter(|s| !s.is_empty()).map(String::from).collect();
    v.sort();
    v.dedup();
    Ok(v)
}
