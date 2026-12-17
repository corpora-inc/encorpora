//! Runs a command in one of the machine's two heavy-work slots, under `nice`, with its parallelism
//! capped and a Cargo target directory of its own.
//!
//! Other tools on our machines take the same slots (same directories, same files),
//! so both share one limit: a slot is a directory `heavy-<i>` holding the owner's pid, the time that
//! process started, its worktree and its command; waiters queue as tickets named by the time they
//! asked, and a slot whose owner died is free.
use crate::ws::Ws;
use anyhow::{Context, Result, bail};
use std::env;
use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, ExitStatus};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

fn locks() -> PathBuf {
    env::var_os("SOMA_LOCKS").map(PathBuf::from).unwrap_or_else(|| home().join(".cache/soma/locks"))
}

pub fn home() -> PathBuf {
    PathBuf::from(env::var_os("HOME").expect("HOME is set"))
}

pub fn ci() -> bool {
    env::var("CI").is_ok_and(|v| v == "true")
}

fn number(name: &str, default: usize) -> usize {
    env::var(name).ok().and_then(|v| v.parse().ok()).unwrap_or(default)
}

/// When a process started, as ps prints it; None when it is not running.
fn started(pid: u32) -> Option<String> {
    let out = Command::new("ps").args(["-o", "lstart=", "-p", &pid.to_string()]).output().ok()?;
    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
    (!s.is_empty()).then_some(s)
}

fn held(slot: &Path) -> bool {
    let read = |n: &str| fs::read_to_string(slot.join(n)).unwrap_or_default().trim().to_string();
    let Ok(pid) = read("pid").parse::<u32>() else {
        // Being taken right now: the owner writes its pid just after it makes the directory.
        let age = fs::metadata(slot).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok());
        return age.is_some_and(|a| a < Duration::from_secs(60));
    };
    let want = read("start");
    started(pid).is_some_and(|have| want.is_empty() || want == have)
}

struct Slot {
    dir: PathBuf,
}

impl Drop for Slot {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.dir);
    }
}

struct Ticket(PathBuf);

impl Drop for Ticket {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

fn ahead(me: &Path) -> Result<usize> {
    let mut n = 0;
    for e in fs::read_dir(me.parent().unwrap())? {
        let p = e?.path();
        let name = p.file_name().unwrap_or_default().to_string_lossy().into_owned();
        if name.as_str() >= me.file_name().unwrap().to_string_lossy().as_ref() {
            continue;
        }
        match name.split('-').nth(1).and_then(|s| s.parse::<u32>().ok()) {
            Some(pid) if started(pid).is_some() => n += 1,
            _ => {
                let _ = fs::remove_file(&p);
            }
        }
    }
    Ok(n)
}

fn acquire(worktree: &str, cmd: &str) -> Result<Option<Slot>> {
    if ci() || env::var_os("SOMA_SLOT").is_some_and(|s| held(Path::new(&s))) {
        return Ok(None);
    }
    let dir = locks();
    let queue = dir.join("queue");
    fs::create_dir_all(&queue)?;
    let me = std::process::id();
    let now = SystemTime::now().duration_since(UNIX_EPOCH)?.as_nanos();
    let ticket = Ticket(queue.join(format!("{now:020}-{me}")));
    fs::write(&ticket.0, serde_json::json!({"pid": me, "worktree": worktree, "cmd": cmd}).to_string())?;
    let mut told = usize::MAX;
    loop {
        let before = ahead(&ticket.0)?;
        if before == 0 {
            for i in 0..number("SOMA_HEAVY_SLOTS", 2) {
                let slot = dir.join(format!("heavy-{i}"));
                if slot.is_dir() && !held(&slot) {
                    let _ = fs::remove_dir_all(&slot);
                }
                if fs::create_dir(&slot).is_ok() {
                    let s = Slot { dir: slot };
                    fs::write(s.dir.join("worktree"), worktree)?;
                    fs::write(s.dir.join("cmd"), cmd)?;
                    fs::write(s.dir.join("start"), started(me).unwrap_or_default())?;
                    fs::write(s.dir.join("pid"), me.to_string())?;
                    return Ok(Some(s));
                }
            }
        }
        if told != before {
            eprintln!("waiting for a build slot ({before} ahead)");
            told = before;
        }
        std::thread::sleep(Duration::from_millis(500));
    }
}

fn installed(tool: &str) -> bool {
    env::var_os("PATH").is_some_and(|p| env::split_paths(&p).any(|d| d.join(tool).is_file()))
}

/// Where this project's Cargo output goes. Every checkout and project has its own: Cargo tells
/// crates apart by their path inside their workspace, so two that share a directory build and test
/// each other's code.
pub fn target_dir(ws: &Ws, project_root: &Path) -> PathBuf {
    let rel = project_root.strip_prefix(&ws.root).unwrap_or(project_root);
    let slug = rel.to_string_lossy().replace('/', "-");
    home().join(".cache/universe/target").join(ws.key()).join(if slug.is_empty() { "root".into() } else { slug })
}

pub fn run(ws: &Ws, dir: &Path, args: &[String]) -> Result<ExitStatus> {
    let Some((program, rest)) = args.split_first() else { bail!("nothing to run") };
    let slot = acquire(&ws.root.to_string_lossy(), &args.join(" "))?;
    let mut c = if ci() {
        let mut c = Command::new(program);
        c.args(rest);
        c
    } else {
        let mut c = Command::new("nice");
        c.args(["-n", "19"]).arg(program).args(rest);
        c
    };
    c.current_dir(dir);
    let set = |c: &mut Command, k: &str, v: &OsStr| {
        if env::var_os(k).is_none() {
            c.env(k, v);
        }
    };
    if !ci() {
        set(&mut c, "CARGO_TARGET_DIR", target_dir(ws, dir).as_os_str());
        set(&mut c, "CARGO_INCREMENTAL", OsStr::new("0"));
        if installed("sccache") {
            set(&mut c, "RUSTC_WRAPPER", OsStr::new("sccache"));
        }
        let cores = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4);
        let jobs = number("SOMA_SLOT_JOBS", (cores / 3).max(1)).to_string();
        for k in ["CARGO_BUILD_JOBS", "RUST_TEST_THREADS", "OMP_NUM_THREADS"] {
            set(&mut c, k, OsStr::new(&jobs));
        }
    }
    if let Some(s) = &slot {
        c.env("SOMA_SLOT", &s.dir);
    }
    c.status().with_context(|| format!("running {program}"))
}

/// Installs a Node project's packages when its lock file changed since the last install. A member of
/// an npm or pnpm workspace is installed from the workspace's root, which holds the lock file.
pub fn install(ws: &Ws, project: &Path) -> Result<()> {
    let top = ws.repo_of(project).map_or(&ws.root, |r| &r.path);
    let locked = |d: &&Path| LOCKS.iter().any(|(l, _)| d.join(l).is_file());
    let root = project.ancestors().take_while(|d| d.starts_with(top)).filter(locked).find(|d| *d == project || workspace(d));
    let (dir, (lock, cmd)) = match root {
        Some(d) => (d, *LOCKS.iter().find(|(l, _)| d.join(l).is_file()).unwrap()),
        None if project.join("package.json").is_file() => (project, UNLOCKED),
        None => return Ok(()),
    };
    // Targets of one project start together: the first installs, the others wait and find it done.
    let guard = target_dir(ws, dir).with_extension("install");
    fs::create_dir_all(guard.parent().unwrap())?;
    let guard = fs::File::create(guard)?;
    guard.lock()?;
    let stamp = dir.join("node_modules/.uni-lock");
    let want = fs::read(dir.join(lock))?;
    if fs::read(&stamp).is_ok_and(|have| have == want) {
        return Ok(());
    }
    let args: Vec<String> = cmd.iter().map(|s| s.to_string()).collect();
    let status = run(ws, dir, &args)?;
    if !status.success() {
        bail!("{} failed in {}", args.join(" "), dir.display());
    }
    fs::create_dir_all(dir.join("node_modules"))?;
    fs::write(stamp, want)?;
    Ok(())
}

/// A lock file and the command that installs from it.
type Lock = (&'static str, &'static [&'static str]);

const LOCKS: [Lock; 2] = [
    ("pnpm-lock.yaml", &["pnpm", "install", "--frozen-lockfile", "--prefer-offline"]),
    ("package-lock.json", &["npm", "ci", "--prefer-offline", "--no-audit", "--no-fund"]),
];
/// For the packages that commit no lock file.
const UNLOCKED: Lock = ("package.json", &["npm", "install", "--no-package-lock", "--prefer-offline", "--no-audit", "--no-fund"]);

fn workspace(dir: &Path) -> bool {
    let text = fs::read_to_string(dir.join("package.json")).unwrap_or_default();
    let members = serde_json::from_str::<serde_json::Value>(&text).is_ok_and(|v| v.get("workspaces").is_some());
    members || dir.join("pnpm-workspace.yaml").is_file()
}
