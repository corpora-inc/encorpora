//! `uni new`: a project that builds, tests and joins the graph from its first commit.
use crate::ws::{Repo, Ws, normalize};
use anyhow::{Context, Result, bail};
use clap::ValueEnum;
use std::fs;
use std::path::Path;

#[derive(Clone, Copy, Debug, ValueEnum)]
pub enum Template {
    /// A Rust library crate.
    Rust,
    /// A TypeScript package (pnpm).
    Ts,
    /// A Python package (uv).
    Python,
    /// A contract's folder, in the gov repository.
    Contract,
}

macro_rules! files {
    ($dir:literal: $($to:literal <- $from:literal),+ $(,)?) => {
        &[$(($to, include_str!(concat!("../templates/", $dir, "/", $from)))),+]
    };
}

fn files(t: Template) -> &'static [(&'static str, &'static str)] {
    match t {
        Template::Rust => files!("rust": "Cargo.toml" <- "Cargo.toml.tmpl", "README.md" <- "README.md.tmpl",
            "src/lib.rs" <- "lib.rs.tmpl", ".gitignore" <- "gitignore.tmpl"),
        Template::Ts => files!("ts": "package.json" <- "package.json.tmpl", "README.md" <- "README.md.tmpl",
            "tsconfig.json" <- "tsconfig.json.tmpl", "src/index.ts" <- "index.ts.tmpl",
            "src/index.test.ts" <- "index.test.ts.tmpl", ".gitignore" <- "gitignore.tmpl"),
        Template::Python => files!("python": "pyproject.toml" <- "pyproject.toml.tmpl", "README.md" <- "README.md.tmpl",
            "src/@module@/__init__.py" <- "init.py.tmpl", "tests/test_@module@.py" <- "test.py.tmpl",
            ".gitignore" <- "gitignore.tmpl"),
        Template::Contract => files!("contract": "README.md" <- "README.md.tmpl", "contract.toml" <- "contract.toml.tmpl",
            "PROVENANCE.toml" <- "PROVENANCE.toml.tmpl", "records/README.md" <- "records.md.tmpl"),
    }
}

pub fn create(ws: &Ws, t: Template, at: &Path) -> Result<()> {
    let dir = normalize(&std::env::current_dir()?.join(at));
    let repo: &Repo = ws.repo_of(&dir).with_context(|| format!("{} is not in a code repository", dir.display()))?;
    if dir == repo.path || dir.read_dir().is_ok_and(|mut d| d.next().is_some()) {
        bail!("{} is not empty", dir.display());
    }
    let name = dir.file_name().unwrap().to_string_lossy().to_string();
    if !name.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') && !matches!(t, Template::Contract) {
        bail!("{name:?}: use lowercase letters, digits and -");
    }
    let license = crate::prov::resolve(repo, dir.parent().unwrap())?.license;
    let fill = |s: &str| s.replace("@name@", &name).replace("@module@", &name.replace('-', "_")).replace("@license@", &license);
    for (to, text) in files(t) {
        let f = dir.join(fill(to));
        fs::create_dir_all(f.parent().unwrap())?;
        fs::write(f, fill(text))?;
    }
    let lock: &[&str] = match t {
        Template::Rust => &["cargo", "generate-lockfile"],
        Template::Ts => &["pnpm", "install", "--prefer-offline"],
        Template::Python => &["uv", "lock"],
        Template::Contract => &[],
    };
    if let Some((c, args)) = lock.split_first()
        && !std::process::Command::new(c).args(args).current_dir(&dir).status().with_context(|| format!("running {c}"))?.success()
    {
        bail!("{} failed in {}", lock.join(" "), dir.display());
    }
    println!("{}/{}: say what it is for in its README.md", repo.name, dir.strip_prefix(&repo.path)?.display());
    Ok(())
}
