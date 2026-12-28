//! Keeping many repositories moving as one: sync, status, worktree sets, pins and snapshots.
use crate::slot::home;
use crate::ws::{Repo, Ws, git, git_ok, read_repo};
use anyhow::{Context, Result, bail};
use std::collections::BTreeSet;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

/// Runs git with its output shown.
fn show(dir: &Path, args: &[&str], env: &[(&str, &str)]) -> Result<()> {
    let mut c = Command::new("git");
    c.arg("-C").arg(dir).args(args).envs(env.iter().copied());
    if !c.status()?.success() {
        bail!("git {} failed in {}", args.join(" "), dir.display());
    }
    Ok(())
}

/// Clones every repository in the manifest you can read and fast-forwards the ones already here.
///
/// It always works on the universe itself, wherever it is run from: a worktree set holds only the
/// repositories its work needs, and is never filled or moved.
pub fn sync(ws: &Ws) -> Result<()> {
    let u = ws.universe()?;
    let root = primary(ws)?;
    println!("{:<14} {}", "universe", forward(&root)?);
    for m in &u.mounts {
        let dir = root.join(&m.name);
        if !dir.join(".git").exists() {
            let url = format!("https://github.com/{}/{}.git", u.org, m.name);
            if !git_ok(&root, &["ls-remote", "--exit-code", &url, "HEAD"]) {
                println!("{:<14} no access, skipped", m.name);
                continue;
            }
            show(&root, &["clone", "--quiet", &url, &m.name], &[])?;
            println!("{:<14} cloned", m.name);
            continue;
        }
        println!("{:<14} {}", m.name, forward(&dir)?);
    }
    refresh_self(&root, u)
}

/// Fast-forwards a clean checkout of `main` and says what it did.
fn forward(dir: &Path) -> Result<String> {
    git(dir, &["fetch", "--quiet", "origin", "main"])?;
    let branch = git(dir, &["branch", "--show-current"])?;
    let dirty = !git(dir, &["status", "--porcelain"])?.is_empty();
    Ok(if branch != "main" || dirty {
        format!("left alone: {}", if dirty { "uncommitted changes".into() } else { format!("on {branch:?}") })
    } else if git_ok(dir, &["merge", "--quiet", "--ff-only", "origin/main"]) {
        format!("at {}", git(dir, &["log", "-1", "--format=%h %s"])?)
    } else {
        "left alone: main has commits that are not on origin".into()
    })
}

/// Reinstalls this tool when its source on the universe's `main` changed since it was built. Never
/// from a branch: everyone on the machine runs the one installed binary.
fn refresh_self(root: &Path, u: &crate::ws::Universe) -> Result<()> {
    let Some(repo) = u.mounts.iter().map(|m| root.join(&m.name)).find(|d| d.join("tools/universe/Cargo.toml").is_file()) else {
        return Ok(());
    };
    if git(&repo, &["branch", "--show-current"])? != "main" {
        return Ok(());
    }
    let tree = git(&repo, &["rev-parse", "HEAD:tools/universe"])?;
    let stamp = home().join(".cache/universe/uni.tree");
    if fs::read_to_string(&stamp).is_ok_and(|t| t == tree) {
        return Ok(());
    }
    println!("uni changed; installing it");
    let path = repo.join("tools/universe");
    let ok = Command::new("cargo").args(["install", "--quiet", "--locked", "--force", "--path"]).arg(&path).status()?.success();
    if !ok {
        bail!("cargo install --path {} failed", path.display());
    }
    fs::create_dir_all(stamp.parent().unwrap())?;
    fs::write(stamp, tree)?;
    Ok(())
}

pub fn status(ws: &Ws) -> Result<()> {
    println!("{:<14} {:<24} {:>7} {:>6} {:>6} {:>5}  holds", "repository", "branch", "changed", "ahead", "behind", "trees");
    for m in &ws.universe()?.mounts {
        let dir = ws.root.join(&m.name);
        if !dir.join(".git").exists() {
            println!("{:<14} {:<24} {:>7} {:>6} {:>6} {:>5}  {}", m.name, "(not checked out)", "", "", "", "", m.holds);
            continue;
        }
        let branch = git(&dir, &["branch", "--show-current"])?;
        let changed = git(&dir, &["status", "--porcelain"])?.lines().count();
        let count = |range: &str| git(&dir, &["rev-list", "--count", range]).unwrap_or_else(|_| "?".into());
        let trees = git(&dir, &["worktree", "list"])?.lines().count() - 1;
        let branch = if branch.is_empty() { "(detached)" } else { &branch };
        println!(
            "{:<14} {:<24} {changed:>7} {:>6} {:>6} {trees:>5}  {}",
            m.name,
            branch,
            count("origin/main..HEAD"),
            count("HEAD..origin/main"),
            m.holds
        );
    }
    Ok(())
}

/// Worktree sets live beside the universe: `<parent>/wt/<slug>`.
fn set_dir(ws: &Ws, slug: &str) -> Result<PathBuf> {
    if slug.is_empty() || !slug.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c)) || slug.starts_with('.') {
        bail!("{slug:?} is not a usable name: letters, digits, - _ .");
    }
    // Run from a worktree set, find the universe it belongs to.
    let main = PathBuf::from(git(&ws.root, &["rev-parse", "--path-format=absolute", "--git-common-dir"])?);
    let universe = main.parent().context("the universe's directory")?;
    Ok(universe.parent().context("the universe's parent")?.join("wt").join(slug))
}

fn primary(ws: &Ws) -> Result<PathBuf> {
    let common = PathBuf::from(git(&ws.root, &["rev-parse", "--path-format=absolute", "--git-common-dir"])?);
    Ok(common.parent().context("the universe's directory")?.to_path_buf())
}

/// A directory shaped like the universe, with a worktree on branch `slug` of each named repository
/// and a read-only checkout of each repository those build against.
pub fn work(ws: &Ws, slug: &str, names: &[String], full: bool) -> Result<()> {
    let u = ws.universe()?;
    let root = primary(ws)?;
    let set = set_dir(ws, slug)?;
    for n in names {
        if !u.mounts.iter().any(|m| m.name == *n) {
            bail!("{n} is not in repos.toml");
        }
        if !root.join(n).join(".git").exists() {
            bail!("{n} is not checked out; run uni sync");
        }
    }
    if !set.exists() {
        fs::create_dir_all(set.parent().unwrap())?;
        add(&root, &set, slug, false, true)?;
    }
    for n in names {
        let dir = set.join(n);
        if !dir.join(".git").exists() {
            git(&root.join(n), &["fetch", "--quiet", "origin", "main"])?;
            add(&root.join(n), &dir, slug, false, full)?;
            println!("{n}: branch {slug}");
        } else if git(&dir, &["branch", "--show-current"])?.is_empty() {
            // It was here read-only, as an upstream.
            git(&dir, &["switch", "--quiet", "--no-track", "-c", slug])?;
            checkout_lfs(&dir)?;
            println!("{n}: now on branch {slug}");
        }
    }
    // Upstreams, and theirs.
    let mut todo: Vec<String> = names.to_vec();
    let mut seen = BTreeSet::new();
    while let Some(n) = todo.pop() {
        if !seen.insert(n.clone()) {
            continue;
        }
        let Ok(r) = read_repo(&set.join(&n)) else { continue };
        for up in r.upstream.keys() {
            if !set.join(up).join(".git").exists() && root.join(up).join(".git").exists() {
                add(&root.join(up), &set.join(up), slug, true, full)?;
                println!("{up}: read-only at origin/main");
            }
            todo.push(up.clone());
        }
    }
    println!("{}", set.display());
    Ok(())
}

/// Git LFS can materialize files outside a sparse checkout, even with skip-worktree set.
/// On promotion, limit it to files actually present in the upstream checkout.
fn checkout_lfs(dir: &Path) -> Result<()> {
    if git(dir, &["config", "--bool", "core.sparseCheckout"]).as_deref().ok() != Some("true") {
        let _ = git(dir, &["lfs", "checkout"]);
        return Ok(());
    }
    let Ok(names) = git(dir, &["lfs", "ls-files", "--name-only"]) else { return Ok(()) };
    let present: Vec<_> = names.lines().filter(|name| dir.join(name).is_file()).collect();
    // Bound command-line size. An empty argument list would check out every asset.
    for files in present.chunks(256) {
        let mut args = vec!["lfs", "checkout", "--"];
        args.extend_from_slice(files);
        git(dir, &args)?;
    }
    Ok(())
}

/// A local profile belongs to the primary clone. Never change an existing checkout's selection.
fn add(repo: &Path, dir: &Path, slug: &str, read_only: bool, full: bool) -> Result<()> {
    let profile = repo.join(".git/info/uni-sparse");
    let patterns = if !full && profile.try_exists()? {
        let meta = fs::metadata(&profile)?;
        if !meta.is_file() || meta.len() == 0 {
            bail!("expected sparse checkout patterns in {}", profile.display());
        }
        Some(fs::File::open(&profile)?)
    } else {
        None
    };
    let d = dir.to_string_lossy();
    let base = if git_ok(repo, &["rev-parse", "--verify", "--quiet", "origin/main"]) { "origin/main" } else { "main" };
    let mut args = vec!["worktree", "add", "--quiet"];
    if patterns.is_some() {
        args.push("--no-checkout");
    }
    // Keep large files as pointers in upstreams, including during the initial sparse checkout.
    let env: &[(&str, &str)] = if read_only { &[("GIT_LFS_SKIP_SMUDGE", "1")] } else { &[] };
    if read_only {
        args.extend(["--detach", &d, base]);
    } else if git_ok(repo, &["rev-parse", "--verify", "--quiet", &format!("refs/heads/{slug}")]) {
        args.extend([&d, slug]);
    } else {
        args.extend(["--no-track", "-b", slug, &d, base]);
    }
    show(repo, &args, env)?;
    if let Some(file) = patterns {
        // Set the patterns before populating the index so even the first checkout skips bulky files.
        let status = Command::new("git")
            .current_dir(dir)
            .args(["sparse-checkout", "set", "--no-cone", "--stdin"])
            .envs(env.iter().copied())
            .stdin(file)
            .status()?;
        if !status.success() {
            bail!("could not apply {} in {}", profile.display(), dir.display());
        }
        show(dir, &["read-tree", "-mu", "HEAD"], env)?;
        // --no-checkout suppresses the usual new-worktree post-checkout hook.
        let head = git(dir, &["rev-parse", "HEAD"])?;
        show(dir, &["hook", "run", "--ignore-missing", "post-checkout", "--", &"0".repeat(head.len()), &head, "1"], env)?;
        eprintln!(
            "{}: sparse checkout from {}. Run git sparse-checkout disable here for all paths.",
            dir.display(),
            profile.display()
        );
    }
    Ok(())
}

/// Directories and files a build makes again.
const REGENERABLE: [&str; 21] = [
    "node_modules",
    "target",
    "dist",
    // Dynawalla's pack build: each game's packed output, and all of them together.
    "dist-pack",
    "dist-packs",
    // Ignored, so not the lockfile of record: `npm install` wrote it and writes it again.
    "package-lock.json",
    ".nx",
    ".venv",
    "__pycache__",
    ".pytest_cache",
    ".ruff_cache",
    ".next",
    ".vite",
    ".turbo",
    "coverage",
    "test-results",
    "playwright-report",
    // What a check wrote to look at afterwards: soma's `tools/check`, the arcade's acceptance check.
    ".check",
    ".DS_Store",
    ".tsbuildinfo",
    ".uni-lock",
];

fn regenerable(path: &str) -> bool {
    path.trim_end_matches('/')
        .split('/')
        .any(|c| REGENERABLE.contains(&c) || c.ends_with(".egg-info") || c.ends_with(".tsbuildinfo"))
}

/// Removes a worktree set once nothing in it can be lost: every checkout is clean, every branch is
/// merged or has nothing on it, and every ignored file is one a build makes again.
pub fn done(ws: &Ws, slug: &str) -> Result<()> {
    let u = ws.universe()?;
    let root = primary(ws)?;
    let set = set_dir(ws, slug)?;
    if !set.exists() {
        bail!("{} does not exist", set.display());
    }
    if std::env::current_dir()?.starts_with(&set) {
        bail!("run this from outside {}", set.display());
    }
    let mut trees: Vec<(PathBuf, PathBuf, String)> = u
        .mounts
        .iter()
        .filter(|m| set.join(&m.name).join(".git").exists())
        .map(|m| (root.join(&m.name), set.join(&m.name), format!("{}/{}", u.org, m.name)))
        .collect();
    let name = root.file_name().unwrap_or_default().to_string_lossy().into_owned();
    trees.push((root.clone(), set.clone(), format!("{}/{name}", u.org)));
    let mut branches = Vec::new();
    let mut why = Vec::new();
    for (repo, dir, gh) in &trees {
        let changed = git(dir, &["status", "--porcelain", "--untracked-files=all"])?;
        if !changed.is_empty() {
            why.push(format!("{}: uncommitted:\n{changed}", dir.display()));
        }
        // What this repository says its own builds make again (`outputs` in its repo.toml).
        let outputs = if dir.join("repo.toml").is_file() { crate::ws::read_repo(dir)?.outputs } else { Vec::new() };
        let output = |p: &str| {
            let p = p.trim_end_matches('/');
            outputs.iter().map(|o| o.trim_matches('/')).any(|o| p == o || p.starts_with(&format!("{o}/")))
        };
        for l in git(dir, &["status", "--porcelain", "--ignored=matching", "--untracked-files=normal"])?.lines() {
            let Some(p) = l.strip_prefix("!! ") else { continue };
            // A checkout in this set is examined on its own; any other directory in its place is not.
            let mount = trees.iter().any(|(_, t, _)| *t == dir.join(p.trim_end_matches('/')));
            if !mount && !regenerable(p) && !output(p) {
                why.push(format!("{}: ignored and not a build output: {p}", dir.display()));
            }
        }
        let branch = git(dir, &["branch", "--show-current"])?;
        let _ = git(repo, &["fetch", "--quiet", "origin", "main"]);
        let head = git(dir, &["rev-parse", "HEAD"])?;
        let nothing = git(dir, &["rev-list", "--count", "origin/main..HEAD"]).is_ok_and(|n| n == "0")
            || git_ok(repo, &["merge-base", "--is-ancestor", &head, "main"]);
        if branch.is_empty() {
            if !nothing {
                why.push(format!("{}: commits on no branch, up to {}", dir.display(), &head[..9]));
            }
            continue;
        }
        if !nothing && !merged(gh, &branch, &head)? {
            why.push(format!("{}: {branch} at {} is not merged", dir.display(), &head[..9]));
        }
        branches.push((repo.clone(), branch, head));
    }
    if !why.is_empty() {
        bail!("kept {}:\n{}", set.display(), why.join("\n"));
    }
    for (repo, dir, _) in &trees {
        for l in git(dir, &["status", "--porcelain", "--ignored=matching", "--untracked-files=normal"])?.lines() {
            if let Some(p) = l.strip_prefix("!! ").filter(|p| regenerable(p)) {
                let p = dir.join(p.trim_end_matches('/'));
                if p.is_dir() { fs::remove_dir_all(&p)? } else { fs::remove_file(&p)? }
            }
        }
        git(repo, &["worktree", "remove", &dir.to_string_lossy()])?;
    }
    for (repo, branch, head) in branches {
        git(&repo, &["update-ref", "-d", &format!("refs/heads/{branch}"), &head])?;
        let remote = git(&repo, &["ls-remote", "--heads", "origin", &format!("refs/heads/{branch}")]).unwrap_or_default();
        if remote.starts_with(&head) {
            git(
                &repo,
                &[
                    "push",
                    "--quiet",
                    &format!("--force-with-lease=refs/heads/{branch}:{head}"),
                    "origin",
                    &format!(":refs/heads/{branch}"),
                ],
            )?;
        }
    }
    let cache = home().join(".cache/universe/target").join(slug);
    if cache.is_dir() {
        fs::remove_dir_all(cache)?;
    }
    println!("removed {}", set.display());
    Ok(())
}

/// True when exactly this commit of the branch was merged into main on GitHub.
fn merged(gh: &str, branch: &str, head: &str) -> Result<bool> {
    let out = Command::new("gh")
        .args([
            "pr",
            "list",
            "-R",
            gh,
            "--head",
            branch,
            "--state",
            "merged",
            "--base",
            "main",
            "--json",
            "headRefOid",
            "--jq",
            ".[].headRefOid",
        ])
        .output()
        .context("running gh")?;
    if !out.status.success() {
        bail!("gh pr list for {gh}: {}", String::from_utf8_lossy(&out.stderr).trim());
    }
    Ok(String::from_utf8_lossy(&out.stdout).lines().any(|l| l == head))
}

/// Files each graph repository changed since it left main, as paths from the workspace root.
pub fn changed(ws: &Ws, base: &str) -> Result<Vec<String>> {
    let mut out = Vec::new();
    for r in ws.repos.iter().filter(|r| r.path.starts_with(&ws.root)) {
        let from = git(&r.path, &["merge-base", base, "HEAD"])?;
        let tracked = git(&r.path, &["-c", "core.quotepath=off", "diff", "--name-only", "--no-renames", &from])?;
        let new = git(&r.path, &["-c", "core.quotepath=off", "ls-files", "-o", "--exclude-standard"])?;
        let prefix = r.path.strip_prefix(&ws.root)?.to_path_buf();
        out.extend(tracked.lines().chain(new.lines()).map(|f| prefix.join(f).to_string_lossy().into_owned()));
    }
    out.sort();
    out.dedup();
    Ok(out)
}

/// Runs Nx with this program on its PATH (the targets call it).
pub fn nx(ws: &Ws, args: &[String], stdin: Option<&str>) -> Result<bool> {
    ws.universe()?;
    let me = std::env::current_exe()?;
    let path = std::env::join_paths(
        std::iter::once(me.parent().unwrap().to_path_buf())
            .chain(std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default())),
    )?;
    if !ws.root.join("node_modules/.bin/nx").exists() {
        crate::slot::install(ws, &ws.root)?;
    }
    let mut c = Command::new(ws.root.join("node_modules/.bin/nx"));
    c.args(args).current_dir(&ws.root).env("PATH", path);
    if stdin.is_some() {
        c.stdin(Stdio::piped());
    }
    let mut child = c.spawn().context("running nx")?;
    if let Some(s) = stdin {
        child.stdin.take().unwrap().write_all(s.as_bytes())?;
    }
    Ok(child.wait()?.success())
}

/// Records the commit of every repository checked out here.
pub fn snapshot(ws: &Ws, name: &str) -> Result<()> {
    let u = ws.universe()?;
    if name.is_empty() || name.contains(['/', '.']) {
        bail!("{name:?} is not a usable name");
    }
    let mut text = format!("# Every repository's commit when {name} was recorded.\n[commit]\n");
    for m in &u.mounts {
        let dir = ws.root.join(&m.name);
        if !dir.join(".git").exists() {
            continue;
        }
        if !git(&dir, &["status", "--porcelain"])?.is_empty() {
            // Code is what a delivery is built from, so it must be committed. Records are edited in
            // place by many hands: work in progress there is noted beside the commit.
            if dir.join("repo.toml").is_file() {
                bail!("{} has uncommitted changes: a snapshot names commits", m.name);
            }
            text.push_str(&format!("# {} had uncommitted changes; this is its last commit\n", m.name));
        }
        text.push_str(&format!("{} = \"{}\"\n", m.name, git(&dir, &["rev-parse", "HEAD"])?));
    }
    let file = ws.root.join("snapshots").join(format!("{name}.toml"));
    if file.exists() {
        bail!("{} exists; a snapshot never changes", file.display());
    }
    fs::create_dir_all(file.parent().unwrap())?;
    fs::write(&file, text)?;
    println!("{}", file.display());
    Ok(())
}

/// Shows each pin and how far behind it is; with `bump`, moves it to the upstream's main in the
/// repositories being changed here: the ones on a branch. A checkout of `main` and a read-only one
/// are never edited.
pub fn pins(ws: &Ws, bump: bool) -> Result<()> {
    for r in ws.repos.iter().filter(|r| r.path.starts_with(&ws.root)) {
        let branch = git(&r.path, &["branch", "--show-current"]).unwrap_or_default();
        let asked = bump;
        let bump = asked && !branch.is_empty() && branch != "main";
        if asked && branch == "main" && !r.upstream.is_empty() {
            println!(
                "{} is on main: move its pins on a branch (`uni work <slug> {}`, then `uni pins bump` there)",
                r.name, r.name
            );
        }
        for (up, sha) in &r.upstream {
            let Some(u) = ws.repo(up) else {
                println!("{} pins {up} at {}; {up} is not checked out", r.name, &sha[..9.min(sha.len())]);
                continue;
            };
            git(&u.path, &["fetch", "--quiet", "origin", "main"])?;
            let main = git(&u.path, &["rev-parse", "origin/main"])?;
            let behind = git(&u.path, &["rev-list", "--count", &format!("{sha}..{main}")]).unwrap_or_else(|_| "?".into());
            if bump && main != *sha {
                set_pin(r, up, sha, &main)?;
                println!("{} now pins {up} at {}", r.name, &main[..9]);
            } else {
                println!("{} pins {up} at {}, {behind} behind", r.name, &sha[..9.min(sha.len())]);
            }
        }
    }
    Ok(())
}

fn set_pin(r: &Repo, up: &str, old: &str, new: &str) -> Result<()> {
    let file = r.path.join("repo.toml");
    let text = fs::read_to_string(&file)?;
    let line = |sha: &str| format!("{up} = \"{sha}\"");
    if text.matches(&line(old)).count() != 1 {
        bail!("{} must have exactly one line {}", file.display(), line(old));
    }
    fs::write(&file, text.replace(&line(old), &line(new)))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::regenerable;

    #[test]
    fn only_build_outputs_are_regenerable() {
        for p in [
            "node_modules/",
            "a/b/target/",
            "x/__pycache__/",
            "y/z.tsbuildinfo",
            "arcade/games/hello/.check/",
            "dynawalla/games/slice/dist-pack/",
            "dynawalla/dist-packs/",
            "dynawalla/games/slice/package-lock.json",
        ] {
            assert!(regenerable(p), "{p}");
        }
        for p in [".env", "data/capture.sqlite", "secrets/", "corpan/targets.csv"] {
            assert!(!regenerable(p), "{p}");
        }
    }
}
