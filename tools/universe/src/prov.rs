//! `PROVENANCE.toml`: what a directory is, whose it is, its license and who paid for it. A directory
//! inherits every field it does not state from the nearest directory above it, up to the
//! repository's root.
//!
//! Why this exists: rights in software delivered to the Government depend on who paid for it, judged
//! at "the lowest practicable segregable portion" (DFARS 227.7203-4(b)), and a contractor must keep
//! records sufficient to justify the restrictions it asserts (DFARS 252.227-7019(b)).
use crate::ws::Repo;
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

pub const FILE: &str = "PROVENANCE.toml";

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct Stated {
    owner: Option<String>,
    license: Option<String>,
    separate: Option<String>,
    funding: Option<Vec<String>>,
    origin: Option<String>,
    agents: Option<Vec<String>>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Provenance {
    pub owner: String,
    /// An SPDX license expression.
    pub license: String,
    /// Why this is a work of its own and not part of the program around it, stated with the license.
    /// GPL 3.0 section 5: keeping a covered work beside others in an aggregate "does not cause this
    /// License to apply to the other parts".
    #[serde(skip_serializing_if = "Option::is_none")]
    pub separate: Option<String>,
    /// `private` (our own expense) and contract numbers.
    pub funding: Vec<String>,
    /// `original`, or where vendored material came from.
    pub origin: String,
    pub agents: Vec<String>,
}

impl Provenance {
    pub fn original(&self) -> bool {
        self.origin == "original"
    }
}

/// The provenance of `dir`, a directory in `repo`.
pub fn resolve(repo: &Repo, dir: &Path) -> Result<Provenance> {
    let mut s = Stated::default();
    for d in dir.ancestors() {
        let file = d.join(FILE);
        if file.is_file() {
            let text = fs::read_to_string(&file)?;
            let f: Stated = toml::from_str(&text).with_context(|| format!("parsing {}", file.display()))?;
            if let Some(o) = &f.origin
                && o != "original"
                && !o.starts_with("vendored: ")
            {
                bail!("{}: origin is \"original\" or \"vendored: <url and commit>\", not {o:?}", file.display());
            }
            if s.license.is_none() {
                s.separate = f.separate;
            }
            s.owner = s.owner.or(f.owner);
            s.license = s.license.or(f.license);
            s.funding = s.funding.or(f.funding);
            s.origin = s.origin.or(f.origin);
            s.agents = s.agents.or(f.agents);
        }
        if d == repo.path {
            break;
        }
    }
    let need = |v: Option<String>, what: &str| v.with_context(|| format!("{}/{FILE} must state {what}", repo.path.display()));
    let funding = match s.funding {
        Some(f) if !f.is_empty() => f,
        _ => bail!("{}/{FILE} must state funding", repo.path.display()),
    };
    Ok(Provenance {
        owner: need(s.owner, "owner")?,
        license: need(s.license, "license")?,
        separate: s.separate,
        funding,
        origin: need(s.origin, "origin")?,
        agents: s.agents.unwrap_or_default(),
    })
}

/// True when every way to comply with the license expression obliges whoever ships a combined work to
/// release its source (GPL and AGPL; LGPL, MPL and the like do not reach code that links to them).
pub fn copyleft(license: &str) -> bool {
    let spaced = license.to_uppercase().replace('(', " ( ").replace(')', " ) ").replace('/', " OR ");
    let words: Vec<&str> = spaced.split_whitespace().collect();
    any_of(&words, &mut 0)
}

/// `a OR b`: we may choose, so it is copyleft only when both are.
fn any_of(w: &[&str], i: &mut usize) -> bool {
    let mut all = all_of(w, i);
    while w.get(*i) == Some(&"OR") {
        *i += 1;
        all &= all_of(w, i);
    }
    all
}

/// `a AND b`: both apply, so one is enough.
fn all_of(w: &[&str], i: &mut usize) -> bool {
    let mut any = one(w, i);
    while w.get(*i) == Some(&"AND") {
        *i += 1;
        any |= one(w, i);
    }
    any
}

fn one(w: &[&str], i: &mut usize) -> bool {
    let word = w.get(*i).copied().unwrap_or_default();
    *i += 1;
    if word == "(" {
        let inside = any_of(w, i);
        *i += 1; // the closing one
        return inside;
    }
    let mut gpl = word.starts_with("GPL") || word.starts_with("AGPL");
    // An exception is there to allow linking. Skip it, and any words of a name that is not SPDX.
    while let Some(next) = w.get(*i).filter(|n| !["OR", "AND", ")"].contains(*n)) {
        gpl &= *next != "WITH";
        *i += 1;
    }
    gpl
}

/// The SPDX id a license file's text states, when it is one we know.
pub fn of_text(text: &str) -> Option<&'static str> {
    let head: String = text.chars().take(1500).collect::<String>().to_lowercase();
    let has = |s: &str| head.contains(s);
    if has("business source license") {
        Some("BUSL-1.1")
    } else if has("affero general public license") {
        Some("AGPL-3.0")
    } else if has("lesser general public license") {
        Some("LGPL-3.0")
    } else if has("gnu general public license") {
        Some("GPL-3.0")
    } else if has("apache license") {
        Some("Apache-2.0")
    } else if has("mit license") || has("permission is hereby granted, free of charge") {
        Some("MIT")
    } else if has("all rights reserved") && has("no license") {
        Some("LicenseRef-Proprietary")
    } else {
        None
    }
}

/// True when `id` is one of the licenses the expression names.
pub fn names(expression: &str, id: &str) -> bool {
    expression
        .split(|c: char| !(c.is_alphanumeric() || "-.+".contains(c)))
        .any(|w| w == id || w.strip_suffix("-only") == Some(id) || w.strip_suffix("-or-later") == Some(id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ws::Tier;

    #[test]
    fn nearest_directory_wins_field_by_field() {
        let t = tempfile::tempdir().unwrap();
        let root = t.path();
        fs::create_dir_all(root.join("a/b/c")).unwrap();
        fs::write(root.join(FILE), "owner='Corpora Inc'\nlicense='X'\nfunding=['private']\norigin='original'").unwrap();
        fs::write(root.join("a").join(FILE), "funding=['N1']").unwrap();
        fs::write(root.join("a/b/c").join(FILE), "funding=['private']").unwrap();
        let r =
            Repo { name: "r".into(), tier: Tier::Private, upstream: Default::default(), outputs: Vec::new(), path: root.into() };
        assert_eq!(resolve(&r, &root.join("z")).unwrap().funding, ["private"]);
        assert_eq!(resolve(&r, &root.join("a")).unwrap().funding, ["N1"]);
        assert_eq!(resolve(&r, &root.join("a/b")).unwrap().funding, ["N1"]);
        assert_eq!(resolve(&r, &root.join("a/b/c")).unwrap().funding, ["private"]);
        assert_eq!(resolve(&r, &root.join("a/b")).unwrap().license, "X");
    }

    #[test]
    fn a_typo_in_a_field_is_an_error() {
        let t = tempfile::tempdir().unwrap();
        fs::write(t.path().join(FILE), "owner='a'\nlicence='X'").unwrap();
        let r = Repo {
            name: "r".into(),
            tier: Tier::Private,
            upstream: Default::default(),
            outputs: Vec::new(),
            path: t.path().into(),
        };
        assert!(resolve(&r, t.path()).is_err());
    }

    #[test]
    fn an_origin_that_is_neither_is_an_error() {
        let t = tempfile::tempdir().unwrap();
        let r = Repo {
            name: "r".into(),
            tier: Tier::Private,
            upstream: Default::default(),
            outputs: Vec::new(),
            path: t.path().into(),
        };
        let at = |origin: &str| {
            let text = format!("owner='a'\nlicense='X'\nfunding=['private']\norigin='{origin}'");
            fs::write(t.path().join(FILE), text).unwrap();
            resolve(&r, t.path()).is_ok()
        };
        assert!(at("original") && at("vendored: https://example.com @ 1"));
        assert!(!at("original; imported") && !at("modified from somewhere"));
    }

    #[test]
    fn copyleft_needs_every_alternative() {
        assert!(copyleft("GPL-3.0-only"));
        assert!(copyleft("AGPL-3.0"));
        assert!(!copyleft("MIT OR GPL-2.0"));
        assert!(!copyleft("(MIT OR GPL-3.0-or-later)"));
        assert!(!copyleft("LGPL-3.0"));
        assert!(!copyleft("MPL-2.0"));
        assert!(!copyleft(""));
        assert!(copyleft("(MIT OR Apache-2.0) AND GPL-3.0-only"));
        assert!(!copyleft("MIT OR (Apache-2.0 AND GPL-3.0-only)"));
        assert!(!copyleft("GPL-2.0-only WITH Classpath-exception-2.0"));
        assert!(!copyleft("MIT/GPL-2.0"));
    }

    #[test]
    fn reads_license_files() {
        assert_eq!(of_text("This package is licensed under the Business Source License 1.1 in ../LICENSE"), Some("BUSL-1.1"));
        assert_eq!(of_text("MIT License\n\nCopyright"), Some("MIT"));
        assert_eq!(of_text("something else"), None);
        assert!(names("MIT OR Apache-2.0", "MIT"));
        assert!(names("GPL-3.0-only", "GPL-3.0"));
        assert!(!names("BUSL-1.1", "MIT"));
    }
}
