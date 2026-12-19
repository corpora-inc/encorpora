//! `pm.toml`: the boards `uni pm` knows, and where that file is found.
use anyhow::{Context, Result, bail};
use serde::Deserialize;
use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

/// The standard statuses, in the order lists sort by.
pub const STATUSES: [&str; 4] = ["doing", "todo", "waiting", "done"];

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Config {
    /// The owner a bare repository name means: `tools#9` is `<org>/tools#9`.
    pub org: Option<String>,
    /// The GitHub login whose assigned cards are `uni pm decisions`. Read as a value so the old list
    /// of Owner names gets a clear message.
    founder: Option<toml::Value>,
    #[serde(default)]
    pub board: Vec<Board>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Board {
    pub key: String,
    pub owner: String,
    pub number: u64,
    /// Issues in these repositories belong on this board by default.
    #[serde(default)]
    pub repos: Vec<String>,
    /// This board's option names for the standard statuses, where they differ.
    #[serde(default)]
    pub status: BTreeMap<String, String>,
}

impl Config {
    pub fn parse(text: &str, fallback_org: Option<&str>) -> Result<Config> {
        let mut c: Config = toml::from_str(text)?;
        if c.org.is_none() {
            c.org = fallback_org.map(String::from);
        }
        let mut seen = Vec::new();
        for b in &mut c.board {
            if b.key.is_empty() || b.key.contains(char::is_whitespace) {
                bail!("board key {:?}: use a short name without spaces", b.key);
            }
            if seen.contains(&b.key) {
                bail!("board key {} appears twice", b.key);
            }
            seen.push(b.key.clone());
            for k in b.status.keys() {
                if !STATUSES.contains(&k.as_str()) {
                    bail!("board {}: [board.status] has {k:?}; the standard statuses are {}", b.key, STATUSES.join(", "));
                }
            }
            for r in &mut b.repos {
                if !r.contains('/') {
                    match &c.org {
                        Some(o) => *r = format!("{o}/{r}"),
                        None => bail!("board {}: repository {r:?} needs an owner (owner/name), or set org", b.key),
                    }
                }
            }
        }
        Ok(c)
    }

    /// The founder's GitHub login.
    pub fn founder(&self) -> Result<&str> {
        match &self.founder {
            Some(toml::Value::String(s)) if !s.trim().is_empty() => Ok(s.trim()),
            Some(toml::Value::Array(_)) => {
                bail!("pm.toml: founder is now one GitHub login (founder = \"login\"), not a list of Owner names")
            }
            Some(_) => bail!("pm.toml: founder is one GitHub login (founder = \"login\")"),
            None => bail!("pm.toml has no founder (founder = \"<GitHub login>\")"),
        }
    }

    pub fn board(&self, key: &str) -> Result<&Board> {
        match self.board.iter().find(|b| b.key == key) {
            Some(b) => Ok(b),
            None => bail!("no board {key:?} in pm.toml; the boards are {}", self.keys()),
        }
    }

    pub fn keys(&self) -> String {
        self.board.iter().map(|b| b.key.as_str()).collect::<Vec<_>>().join(", ")
    }

    /// The boards named, or every board when none is.
    pub fn select(&self, keys: &[String]) -> Result<Vec<&Board>> {
        if keys.is_empty() {
            if self.board.is_empty() {
                bail!("pm.toml lists no boards");
            }
            return Ok(self.board.iter().collect());
        }
        keys.iter().map(|k| self.board(k)).collect()
    }

    /// The board an issue in `repo` (owner/name) belongs on by default.
    pub fn home(&self, repo: &str) -> Option<&Board> {
        self.board.iter().find(|b| b.repos.iter().any(|r| r.eq_ignore_ascii_case(repo)))
    }
}

/// Where pm.toml is: `UNI_PM_CONFIG`; else the universe's own (a worktree set reads its universe's, so
/// every set sees the current board list); else the workspace root; else the nearest one above `here`.
pub fn locate(ws_root: Option<&Path>, here: &Path) -> Result<PathBuf> {
    if let Some(p) = env::var_os("UNI_PM_CONFIG") {
        let p = PathBuf::from(p);
        if !p.is_file() {
            bail!("UNI_PM_CONFIG is {}, which is not a file", p.display());
        }
        return Ok(p);
    }
    let mut tried = Vec::new();
    if let Some(root) = ws_root {
        if let Some(u) = universe_of(root) {
            tried.push(u.join("pm.toml"));
        }
        tried.push(root.join("pm.toml"));
    }
    tried.extend(here.ancestors().map(|d| d.join("pm.toml")));
    match tried.iter().find(|p| p.is_file()) {
        Some(p) => Ok(p.clone()),
        None => {
            bail!("no pm.toml: it lives at the universe's root (beside repos.toml); run uni in the universe or set UNI_PM_CONFIG")
        }
    }
}

/// The primary checkout of the git repository `dir` is in: the universe itself, from a worktree set.
fn universe_of(dir: &Path) -> Option<PathBuf> {
    let out =
        Command::new("git").arg("-C").arg(dir).args(["rev-parse", "--path-format=absolute", "--git-common-dir"]).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let common = PathBuf::from(String::from_utf8_lossy(&out.stdout).trim());
    let primary = common.parent()?.to_path_buf();
    primary.join("repos.toml").is_file().then_some(primary)
}

pub fn load(path: &Path, fallback_org: Option<&str>) -> Result<Config> {
    let text = fs::read_to_string(path).with_context(|| format!("reading {}", path.display()))?;
    Config::parse(&text, fallback_org).with_context(|| format!("parsing {}", path.display()))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"
org = "acme"
founder = "ana"

[[board]]
key = "ops"
owner = "acme"
number = 3
repos = ["tools", "other/site"]
[board.status]
todo = "Inbox"

[[board]]
key = "me"
owner = "ana"
number = 1
"#;

    #[test]
    fn parses_and_qualifies_repositories() {
        let c = Config::parse(SAMPLE, None).unwrap();
        assert_eq!(c.org.as_deref(), Some("acme"));
        assert_eq!(c.board[0].repos, ["acme/tools", "other/site"]);
        assert_eq!(c.board[0].status["todo"], "Inbox");
        assert_eq!(c.home("ACME/tools").unwrap().key, "ops");
        assert!(c.home("acme/nothing").is_none());
        assert_eq!(c.founder().unwrap(), "ana");
        assert_eq!(c.keys(), "ops, me");
        assert!(c.board("x").unwrap_err().to_string().contains("ops, me"));
    }

    #[test]
    fn defaults() {
        let c = Config::parse("[[board]]\nkey = \"a\"\nowner = \"o\"\nnumber = 1\nrepos = [\"r\"]\n", Some("o")).unwrap();
        assert!(c.founder().unwrap_err().to_string().contains("has no founder"));
        assert_eq!(c.org.as_deref(), Some("o"));
        assert_eq!(c.board[0].repos, ["o/r"]);
    }

    #[test]
    fn refuses_mistakes() {
        let bad_status = "[[board]]\nkey = \"a\"\nowner = \"o\"\nnumber = 1\n[board.status]\nblocked = \"B\"\n";
        assert!(Config::parse(bad_status, None).unwrap_err().to_string().contains("standard statuses"));
        let twice = "[[board]]\nkey = \"a\"\nowner = \"o\"\nnumber = 1\n[[board]]\nkey = \"a\"\nowner = \"o\"\nnumber = 2\n";
        assert!(Config::parse(twice, None).unwrap_err().to_string().contains("twice"));
        let bare = "[[board]]\nkey = \"a\"\nowner = \"o\"\nnumber = 1\nrepos = [\"r\"]\n";
        assert!(Config::parse(bare, None).unwrap_err().to_string().contains("needs an owner"));
        assert!(Config::parse("colour = 1\n", None).is_err());
        let old = Config::parse("founder = [\"Ana\", \"Both\"]\n", None).unwrap();
        assert!(old.founder().unwrap_err().to_string().contains("not a list of Owner names"));
    }
}
