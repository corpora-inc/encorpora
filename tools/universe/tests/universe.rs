//! Runs `uni` against a small universe made for each test: three repositories, one per tier, each
//! with a bare repository as its origin.
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};
use tempfile::TempDir;

struct Universe {
    tmp: TempDir,
}

fn write(p: &Path, text: &str) {
    fs::create_dir_all(p.parent().unwrap()).unwrap();
    fs::write(p, text).unwrap();
}

fn git(dir: &Path, args: &[&str]) -> String {
    let o = Command::new("git")
        .arg("-C")
        .arg(dir)
        .args(["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"])
        .args(args)
        .output()
        .unwrap();
    assert!(o.status.success(), "git {args:?}: {}", String::from_utf8_lossy(&o.stderr));
    String::from_utf8_lossy(&o.stdout).trim().into()
}

fn krate(name: &str, deps: &str) -> String {
    format!("[package]\nname = \"{name}\"\nversion = \"0.1.0\"\nedition = \"2024\"\n\n[dependencies]\n{deps}\n[workspace]\n")
}

const PROV: &str = "owner = \"Us\"\nfunding = [\"private\"]\norigin = \"original\"\n";

impl Universe {
    fn new() -> Universe {
        let u = Universe { tmp: TempDir::new().unwrap() };
        let root = u.root();
        fs::create_dir_all(&root).unwrap();
        let mounts = ["low", "mid", "top"].map(|n| format!("[[repo]]\nname = \"{n}\"\ngraph = true\nholds = \"{n}\"\n"));
        write(&root.join("repos.toml"), &format!("org = \"o\"\n{}", mounts.join("")));
        write(&root.join(".gitignore"), "/low/\n/mid/\n/top/\n");
        write(&root.join("denylist.txt"), "# private names\nsecret-engine\n");
        u.publish("");

        write(&root.join("low/plug/Cargo.toml"), &krate("plug", ""));
        write(&root.join("low/plug/README.md"), "plug");
        write(&root.join("low/web/package.json"), "{\"name\": \"web\"}");
        write(&root.join("low/web/README.md"), "web");
        write(&root.join("low/web/src/a.ts"), "export const a = 1;\n");
        u.repo("low", "public", "BUSL-1.1", "");

        write(&root.join("mid/engine/Cargo.toml"), &krate("engine", "plug = { path = \"../../low/plug\" }\n"));
        write(&root.join("mid/engine/README.md"), "engine");
        u.repo("mid", "private", "LicenseRef-Proprietary", "low");

        write(&root.join("top/job/Cargo.toml"), &krate("job", "engine = { path = \"../../mid/engine\" }\n"));
        write(&root.join("top/job/README.md"), "job");
        write(&root.join("top/job/PROVENANCE.toml"), "funding = [\"C-1\"]\n");
        u.repo("top", "gov", "LicenseRef-Proprietary", "mid low");
        u
    }

    fn root(&self) -> PathBuf {
        self.tmp.path().canonicalize().unwrap().join("universe")
    }

    fn p(&self, rel: &str) -> PathBuf {
        self.root().join(rel)
    }

    fn repo(&self, name: &str, tier: &str, license: &str, upstream: &str) {
        let pins: String =
            upstream.split_whitespace().map(|u| format!("{u} = \"{}\"\n", git(&self.p(u), &["rev-parse", "HEAD"]))).collect();
        write(&self.p(&format!("{name}/repo.toml")), &format!("name = \"{name}\"\ntier = \"{tier}\"\n\n[upstream]\n{pins}"));
        write(&self.p(&format!("{name}/PROVENANCE.toml")), &format!("{PROV}license = \"{license}\"\n"));
        self.publish(name);
    }

    /// Commits everything in a repository and pushes it to a bare origin.
    fn publish(&self, name: &str) {
        let dir = self.p(name);
        let bare = self.tmp.path().join(format!("{}.git", if name.is_empty() { "universe" } else { name }));
        if !bare.exists() {
            git(self.tmp.path(), &["init", "-q", "--bare", "-b", "main", bare.to_str().unwrap()]);
            git(&dir, &["init", "-q", "-b", "main"]);
            git(&dir, &["remote", "add", "origin", bare.to_str().unwrap()]);
        }
        git(&dir, &["add", "-A"]);
        git(&dir, &["commit", "-qm", "x"]);
        git(&dir, &["push", "-q", "-u", "origin", "main"]);
    }

    fn uni_in(&self, dir: &Path, args: &[&str]) -> (bool, String) {
        let Output { status, stdout, stderr } = Command::new(env!("CARGO_BIN_EXE_uni"))
            .args(args)
            .current_dir(dir)
            .env("HOME", self.tmp.path())
            .env_remove("SOMA_SLOT")
            .envs([("GIT_AUTHOR_NAME", "t"), ("GIT_AUTHOR_EMAIL", "t@example.com")])
            .output()
            .unwrap();
        (status.success(), String::from_utf8_lossy(&stdout).into_owned() + &String::from_utf8_lossy(&stderr))
    }

    fn uni(&self, args: &[&str]) -> (bool, String) {
        self.uni_in(&self.root(), args)
    }

    #[track_caller]
    fn check_fails(&self, with: &str) {
        let (ok, out) = self.uni(&["check"]);
        assert!(!ok && out.contains(with), "expected {with:?} in:\n{out}");
    }
}

#[test]
fn a_sound_universe_passes() {
    let u = Universe::new();
    let (ok, out) = u.uni(&["check"]);
    assert!(ok, "{out}");
    let (_, out) = u.uni(&["graph"]);
    assert!(out.contains("top/job\n    mid/engine") && out.contains("mid/engine\n    low/plug"), "{out}");
}

#[test]
fn public_code_cannot_depend_on_private_code() {
    let u = Universe::new();
    write(&u.p("low/plug/Cargo.toml"), &krate("plug", "engine = { path = \"../../mid/engine\" }\n"));
    u.check_fails("direction: low/plug/Cargo.toml public code cannot depend on private code");
}

#[test]
fn a_relative_import_is_a_dependency_too() {
    let u = Universe::new();
    write(&u.p("mid/engine/data.ts"), "export const x = 1;\n");
    write(&u.p("low/web/src/a.ts"), "import { x } from \"../../../mid/engine/data\";\n");
    u.check_fails("direction: low/web/src/a.ts public code cannot depend on private code");
}

#[test]
fn the_wrong_direction_fails_in_the_repository_alone() {
    let u = Universe::new();
    write(&u.p("low/plug/Cargo.toml"), &krate("plug", "engine = { path = \"../../mid/engine\" }\n"));
    let alone = u.tmp.path().join("alone");
    fs::create_dir_all(&alone).unwrap();
    git(&u.p("low"), &["commit", "-qam", "bad"]);
    git(&alone, &["clone", "-q", u.p("low").to_str().unwrap(), "low"]);
    let (ok, out) = u.uni_in(&alone.join("low"), &["check"]);
    assert!(!ok && out.contains("outside every repository checked out here"), "{out}");
}

#[test]
fn a_private_import_fails_in_the_public_repository_alone() {
    let u = Universe::new();
    write(&u.p("low/web/src/a.ts"), "import { x } from \"../../../mid/engine/data\";\n");
    git(&u.p("low"), &["commit", "-qam", "bad"]);
    let alone = u.tmp.path().join("alone");
    fs::create_dir_all(&alone).unwrap();
    git(&alone, &["clone", "-q", u.p("low").to_str().unwrap(), "low"]);
    let (ok, out) = u.uni_in(&alone.join("low"), &["check"]);
    assert!(!ok && out.contains("direction: low/web/src/a.ts"), "{out}");
}

/// A clone of each repository named, side by side, as a repository's own CI has them.
fn alone(u: &Universe, repos: &[&str]) -> PathBuf {
    let dir = u.tmp.path().join("alone");
    fs::create_dir_all(&dir).unwrap();
    for r in repos {
        git(&dir, &["clone", "-q", u.p(r).to_str().unwrap(), r]);
    }
    dir
}

#[test]
fn a_missing_path_beside_the_repository_fails_in_the_universe_as_it_does_alone() {
    let u = Universe::new();
    // A comment's example path that leads to a directory beside the repository, where nothing is.
    write(&u.p("low/web/src/a.ts"), "// as in `../../../other/packs/x`\nexport const a = 1;\n");
    u.check_fails("direction: low/web/src/a.ts depends on a path outside every repository checked out here");
    git(&u.p("low"), &["commit", "-qam", "example"]);
    let (ok, out) = u.uni_in(&alone(&u, &["low"]).join("low"), &["check"]);
    assert!(!ok && out.contains("direction: low/web/src/a.ts"), "{out}");

    // The same inside a repository it does not build against, which its CI does not check out.
    write(&u.p("low/web/src/a.ts"), "// as in `../../../mid/engine/gone`\nexport const a = 1;\n");
    u.check_fails("direction: low/web/src/a.ts");
}

#[test]
fn paths_into_a_listed_upstream_are_as_before() {
    let u = Universe::new();
    write(&u.p("mid/engine/a.ts"), "import \"../../low/web/src/a\";\n// once `../../low/web/src/gone`\n");
    let (ok, out) = u.uni(&["check"]);
    assert!(ok, "{out}");
    assert!(u.uni(&["graph"]).1.contains("mid/engine\n    low/plug\n    low/web"));
    git(&u.p("mid"), &["add", "-A"]);
    git(&u.p("mid"), &["commit", "-qm", "import"]);
    let (ok, out) = u.uni_in(&alone(&u, &["low", "mid"]).join("mid"), &["check"]);
    assert!(ok, "{out}");
}

#[test]
fn a_file_name_beside_the_repository_is_not_a_repository() {
    let u = Universe::new();
    write(&u.p("low/web/src/a.ts"), "const key = join(packDir, \"../../../pack.pub\");\n");
    let alone = u.tmp.path().join("alone");
    fs::create_dir_all(&alone).unwrap();
    git(&u.p("low"), &["add", "-A"]);
    git(&u.p("low"), &["commit", "-qm", "key"]);
    git(&alone, &["clone", "-q", u.p("low").to_str().unwrap(), "low"]);
    let (ok, out) = u.uni_in(&alone.join("low"), &["check"]);
    assert!(ok, "{out}");
}

#[test]
fn a_path_quoted_in_python_is_not_an_import() {
    let u = Universe::new();
    write(&u.p("low/scripts/test_plan.py"), "FIXTURE = 'import \"../../kit/a\"'\n");
    git(&u.p("low"), &["add", "-A"]);
    git(&u.p("low"), &["commit", "-qm", "fixture"]);
    let alone = u.tmp.path().join("alone");
    fs::create_dir_all(&alone).unwrap();
    git(&alone, &["clone", "-q", u.p("low").to_str().unwrap(), "low"]);
    let (ok, out) = u.uni_in(&alone.join("low"), &["check"]);
    assert!(ok, "{out}");
}

#[test]
fn aliases_and_workspace_packages_are_dependencies() {
    let u = Universe::new();
    write(&u.p("low/lib/kit/package.json"), "{\"name\": \"@x/kit\"}");
    write(&u.p("low/lib/kit/a.ts"), "");
    write(&u.p("low/web/tsconfig.json"), "{ // a comment\n\"compilerOptions\": {\"paths\": {\"@lib/*\": [\"../lib/*\"]}}}");
    write(&u.p("low/web/src/a.ts"), "import \"@lib/kit/a\";\n");
    write(&u.p("low/app/package.json"), "{\"dependencies\": {\"@x/kit\": \"*\"}}");
    let (_, out) = u.uni(&["graph"]);
    assert!(out.contains("low/web\n    low/lib/kit") && out.contains("low/app\n    low/lib/kit"), "{out}");
}

#[test]
fn a_manifest_at_the_root_is_checked_too() {
    let u = Universe::new();
    write(&u.p("low/package.json"), "{\"dependencies\": {\"x\": \"file:../mid/engine\"}}");
    u.check_fails("direction: low/package.json public code cannot depend on private code");
}

#[test]
fn loose_files_are_checked_too() {
    let u = Universe::new();
    write(&u.p("mid/engine/data.ts"), "");
    write(&u.p("low/scripts/a.mjs"), "import \"../../mid/engine/data.ts\";\n");
    u.check_fails("direction: low/scripts/a.mjs public code cannot depend on private code");
}

#[test]
fn a_repository_that_is_one_project_is_in_the_graph() {
    let u = Universe::new();
    let names = |u: &Universe| {
        let v: serde_json::Value = serde_json::from_str(&u.uni(&["graph", "--json"]).1).unwrap();
        v["projects"].as_array().unwrap().iter().map(|p| p["name"].as_str().unwrap().to_string()).collect::<Vec<_>>()
    };
    assert!(!names(&u).contains(&"low".to_string()));
    write(&u.p("low/package.json"), "{\"scripts\": {\"test\": \"true\"}}");
    assert!(names(&u).contains(&"low".to_string()));
}

#[test]
fn typescript_imports_of_the_compiled_name_are_dependencies() {
    let u = Universe::new();
    write(&u.p("low/lib/package.json"), "{}");
    write(&u.p("low/lib/trials.ts"), "");
    write(&u.p("low/web/src/a.ts"), "import \"../../lib/trials.js\";\n");
    assert!(u.uni(&["graph"]).1.contains("low/web\n    low/lib"));
}

#[test]
fn inherited_dependencies_of_one_target_are_dependencies() {
    let u = Universe::new();
    write(&u.p("low/Cargo.toml"), "[workspace]\nmembers = [\"app\"]\n[workspace.dependencies]\nplug = { path = \"plug\" }\n");
    let app = "[package]\nname = \"app\"\nversion = \"0.1.0\"\n[target.'cfg(unix)'.dependencies]\nplug.workspace = true\n";
    write(&u.p("low/app/Cargo.toml"), app);
    assert!(u.uni(&["graph"]).1.contains("low/app\n    low/plug"));
}

#[test]
fn imports_of_code_in_no_project_are_reported() {
    let u = Universe::new();
    write(&u.p("low/shared/util.ts"), "");
    write(&u.p("low/web/src/a.ts"), "import \"../../shared/util\";\n");
    u.check_fails("unowned: low/web:shared/util");
    write(&u.p("low/shared/project.json"), "{\"name\": \"low/shared\"}");
    write(&u.p("low/shared/README.md"), "shared");
    let (ok, out) = u.uni(&["check"]);
    assert!(ok, "{out}");
    assert!(u.uni(&["graph"]).1.contains("low/web\n    low/shared"));
}

#[test]
fn a_project_inside_another_is_a_dependency() {
    let u = Universe::new();
    write(&u.p("low/web/parts/button/package.json"), "{}");
    write(&u.p("low/web/parts/button/b.ts"), "");
    write(&u.p("low/web/src/a.ts"), "import \"../parts/button/b\";\n");
    assert!(u.uni(&["graph"]).1.contains("low/web\n    low/web/parts/button"));
}

#[test]
fn an_out_of_date_cargo_lock_is_reported() {
    let u = Universe::new();
    let old = "version = 4\n\n[[package]]\nname = \"other\"\nversion = \"0.1.0\"\n";
    write(&u.p("low/plug/Cargo.lock"), old);
    write(&u.p("low/plug/src/lib.rs"), "");
    u.check_fails("lock: low/plug/Cargo.lock is out of date");
}

#[test]
fn upstreams_must_be_listed_and_pinned() {
    let u = Universe::new();
    write(&u.p("mid/repo.toml"), "name = \"mid\"\ntier = \"private\"\n");
    u.check_fails("depends on low, which repo.toml does not list");
    write(&u.p("mid/repo.toml"), "name = \"mid\"\ntier = \"private\"\n[upstream]\nlow = \"main\"\n");
    u.check_fails("not a full commit id");
    write(&u.p("mid/repo.toml"), &format!("name = \"mid\"\ntier = \"private\"\n[upstream]\nlow = \"{}\"\n", "a".repeat(40)));
    u.check_fails("not on its main branch");
}

#[test]
fn copyleft_cannot_ship_in_private_code() {
    let u = Universe::new();
    let lock = r#"{"packages": {"node_modules/gpl-thing": {"license": "GPL-3.0-only"},
        "node_modules/either": {"license": "(MIT OR GPL-2.0)"}, "node_modules/tool": {"license": "GPL-3.0", "dev": true}}}"#;
    write(&u.p("mid/app/package.json"), "{}");
    write(&u.p("mid/app/README.md"), "app");
    write(&u.p("mid/app/package-lock.json"), lock);
    u.check_fails("ships gpl-thing, licensed GPL-3.0-only");
    let (_, out) = u.uni(&["check"]);
    assert!(!out.contains("either") && !out.contains("ships tool"), "{out}");
    let (ok, _) = u.uni(&["check", "--write-baseline"]);
    assert!(!ok, "the baseline must not excuse copyleft in private code");
}

#[test]
fn copyleft_code_inside_a_project_is_found() {
    let u = Universe::new();
    write(&u.p("mid/engine/borrowed/PROVENANCE.toml"), "license = \"AGPL-3.0-only\"\norigin = \"vendored: somewhere\"\n");
    u.check_fails("copyleft: mid/engine/borrowed holds code licensed AGPL-3.0-only");

    // Data served beside the program is a work of its own. The directory has to say so, with its license.
    let says = "license = \"GPL-3.0\"\nseparate = \"map data loaded at run time\"\norigin = \"vendored: somewhere\"\n";
    write(&u.p("mid/engine/borrowed/PROVENANCE.toml"), says);
    assert!(u.uni(&["check"]).0);
    write(&u.p("mid/engine/borrowed/code/PROVENANCE.toml"), "license = \"AGPL-3.0\"\n");
    u.check_fails("copyleft: mid/engine/borrowed/code holds code licensed AGPL-3.0");
}

#[test]
fn license_files_and_manifests_must_agree_with_provenance() {
    let u = Universe::new();
    write(&u.p("mid/engine/LICENSE"), "MIT License\n\nCopyright");
    u.check_fails("license: mid/engine/LICENSE is MIT; its provenance says LicenseRef-Proprietary");
    write(&u.p("mid/engine/PROVENANCE.toml"), "license = \"MIT\"\n");
    assert!(u.uni(&["check"]).0);
    write(&u.p("low/web/package.json"), "{\"license\": \"Apache-2.0\"}");
    u.check_fails("license: low/web/package.json says Apache-2.0");
}

#[test]
fn the_baseline_holds_old_findings_and_stops_new_ones() {
    let u = Universe::new();
    git(&u.p("low"), &["rm", "-q", "web/README.md"]);
    u.check_fails("readme: low/web");
    assert!(u.uni(&["check", "--write-baseline"]).0);
    assert!(u.uni(&["check"]).0);
    git(&u.p("low"), &["rm", "-q", "plug/README.md"]);
    u.check_fails("readme: low/plug");
}

#[test]
fn private_names_cannot_be_added_to_public_code() {
    let u = Universe::new();
    write(&u.p("low/web/notes.md"), "uses the secret-engine\n");
    u.check_fails("denylist: low/web/notes.md");
    git(&u.p("low"), &["add", "-A"]);
    git(&u.p("low"), &["commit", "-qm", "oops"]);
    u.check_fails("denylist: low/web/notes.md");
    fs::write(u.p("mid/engine/README.md"), "the secret-engine\n").unwrap();
    assert!(!u.uni(&["check"]).1.contains("mid/engine/README.md"));
}

#[test]
fn provenance_lists_the_whole_closure() {
    let u = Universe::new();
    let (ok, out) = u.uni(&["provenance", "top/job"]);
    assert!(ok, "{out}");
    let row = |m: &str| out.lines().find(|l| l.contains(m)).unwrap_or_else(|| panic!("{m} in\n{out}")).to_string();
    assert!(row("top/job").contains("C-1"));
    assert!(row("mid/engine").contains("private | LicenseRef") || row("mid/engine").contains("| private |"));
    assert!(row("low/plug").contains("BUSL-1.1"));
    let (_, out) = u.uni(&["provenance", "top/job", "--assertions"]);
    assert!(out.contains("| mid/engine | Developed exclusively at private expense | Restricted rights | Us |"), "{out}");
    assert!(out.contains("| top/job | Developed under C-1 |") && out.contains("- low/plug: published"), "{out}");
}

#[test]
fn provenance_works_by_directory() {
    let u = Universe::new();
    // A contract with no code of its own, around a project.
    write(&u.p("top/c2/PROVENANCE.toml"), "funding = [\"C-2\"]\n");
    let (ok, out) = u.uni(&["provenance", "top/c2"]);
    assert!(ok && out.contains("| top/c2 |") && out.contains("C-2"), "{out}");
    // A part of a project that a contract paid for.
    write(&u.p("mid/engine/paid/PROVENANCE.toml"), "funding = [\"C-3\"]\n");
    let (_, out) = u.uni(&["provenance", "top/job"]);
    let row = |m: &str| out.lines().find(|l| l.contains(m)).unwrap_or_else(|| panic!("{m} in\n{out}")).to_string();
    assert!(row("| mid/engine/paid |").contains("C-3") && row("| mid/engine |").contains("private"), "{out}");
    let (_, out) = u.uni(&["provenance", "mid/engine/paid"]);
    assert!(out.contains("| mid/engine/paid |"), "{out}");
}

#[test]
fn detached_commits_are_never_thrown_away() {
    let u = Universe::new();
    assert!(u.uni(&["work", "s", "mid"]).0);
    let low = u.tmp.path().canonicalize().unwrap().join("wt/s/low");
    write(&low.join("plug/README.md"), "a fix made in the read-only checkout");
    git(&low, &["commit", "-qam", "fix"]);
    let (ok, out) = u.uni(&["done", "s"]);
    assert!(!ok && out.contains("commits on no branch") && low.exists(), "{out}");
    // Asking for the repository puts those commits on the branch.
    assert!(u.uni(&["work", "s", "low"]).0);
    assert_eq!(git(&low, &["log", "-1", "--format=%s", "s"]), "fix");
}

#[test]
fn a_worktree_set_opens_and_closes() {
    let u = Universe::new();
    let (ok, out) = u.uni(&["work", "fix-it", "mid"]);
    assert!(ok, "{out}");
    let set = u.tmp.path().canonicalize().unwrap().join("wt/fix-it");
    assert_eq!(git(&set.join("mid"), &["branch", "--show-current"]), "fix-it");
    assert_eq!(git(&set.join("low"), &["branch", "--show-current"]), "", "an upstream is read-only");
    assert!(!set.join("top").exists());
    assert!(u.uni_in(&set, &["check"]).0);

    // Nothing that could be lost is removed.
    write(&set.join("mid/new.txt"), "work");
    let (ok, out) = u.uni(&["done", "fix-it"]);
    assert!(!ok && out.contains("uncommitted") && set.join("mid/new.txt").exists(), "{out}");
    fs::remove_file(set.join("mid/new.txt")).unwrap();
    write(&u.p("mid/.git/info/exclude"), ".env\nnode_modules/\n");
    write(&set.join("mid/.env"), "KEY=1");
    write(&set.join("mid/node_modules/x/index.js"), "");
    let (ok, out) = u.uni(&["done", "fix-it"]);
    assert!(!ok && out.contains(".env") && !out.contains("node_modules") && set.join("mid/.env").exists(), "{out}");
    fs::remove_file(set.join("mid/.env")).unwrap();

    // `top` was never checked out here, so a directory in its place holds someone's files.
    write(&set.join("top/notes.txt"), "work");
    let (ok, out) = u.uni(&["done", "fix-it"]);
    assert!(!ok && out.contains("top/") && set.join("top/notes.txt").exists(), "{out}");
    fs::remove_dir_all(set.join("top")).unwrap();

    let (ok, out) = u.uni(&["done", "fix-it"]);
    assert!(ok, "{out}");
    assert!(!set.exists());
    assert_eq!(git(&u.p("mid"), &["branch", "--list", "fix-it"]), "");
}

#[test]
fn sparse_profiles_only_affect_new_checkouts_in_their_clone() {
    let u = Universe::new();
    for repo in ["low", "mid"] {
        write(&u.p(&format!("{repo}/media/movie")), "frames");
        u.publish(repo);
        write(&u.p(&format!("{repo}/.git/info/uni-sparse")), "/*\n!/media/\n");
    }
    git(&u.p("mid"), &["branch", "small"]);
    let (ok, out) = u.uni(&["work", "small", "mid"]);
    assert!(ok && out.contains("sparse-checkout disable"), "{out}");
    let sets = u.tmp.path().canonicalize().unwrap().join("wt");
    let small = sets.join("small");
    for repo in ["low", "mid"] {
        let dir = small.join(repo);
        assert!(dir.join("repo.toml").exists());
        assert!(!dir.join("media").exists());
        assert_eq!(git(&dir, &["status", "--porcelain"]), "");
        assert!(u.p(&format!("{repo}/media/movie")).exists());
    }
    // Promoting a detached upstream keeps the selection and changes in other checkouts.
    write(&small.join("mid/engine/README.md"), "editing");
    assert!(u.uni(&["work", "small", "low"]).0);
    assert_eq!(git(&small.join("low"), &["branch", "--show-current"]), "small");
    assert!(!small.join("low/media").exists());
    assert_eq!(fs::read_to_string(small.join("mid/engine/README.md")).unwrap(), "editing");
    git(&small.join("mid"), &["restore", "engine/README.md"]);

    let (ok, out) = u.uni(&["work", "--full", "large", "mid"]);
    assert!(ok, "{out}");
    assert!(sets.join("large/low/media/movie").exists() && sets.join("large/mid/media/movie").exists());
    assert!(!small.join("mid/media").exists());
    git(&small.join("mid"), &["sparse-checkout", "disable"]);
    assert!(small.join("mid/media/movie").exists());
    assert!(u.uni(&["done", "small"]).0);
    assert!(u.uni(&["done", "large"]).0);
}

#[test]
fn promoting_a_sparse_upstream_only_materializes_included_lfs_files() {
    if !Command::new("git").args(["lfs", "version"]).output().is_ok_and(|o| o.status.success()) {
        return;
    }
    let u = Universe::new();
    git(&u.p("low"), &["lfs", "install", "--local"]);
    write(&u.p("low/.gitattributes"), "*.large filter=lfs diff=lfs merge=lfs -text\n");
    write(&u.p("low/visible.large"), "keep this");
    write(&u.p("low/archive/hidden.large"), "skip this");
    u.publish("low");
    write(&u.p("low/.git/info/uni-sparse"), "/*\n!/archive/\n");
    let low = u.tmp.path().join("wt/s/low");
    let (ok, out) = u.uni(&["work", "s", "mid"]);
    assert!(ok, "{out}");
    assert!(fs::read_to_string(low.join("visible.large")).unwrap().contains("oid sha256:"));
    assert!(!low.join("archive").exists());
    let (ok, out) = u.uni(&["work", "s", "low"]);
    assert!(ok, "{out}");
    assert_eq!(fs::read_to_string(low.join("visible.large")).unwrap(), "keep this");
    assert!(!low.join("archive").exists());
    assert_eq!(git(&low, &["status", "--porcelain"]), "");
}

#[test]
fn a_repository_names_what_its_builds_make_again() {
    let u = Universe::new();
    let toml = fs::read_to_string(u.p("mid/repo.toml")).unwrap();
    write(
        &u.p("mid/repo.toml"),
        &toml.replacen("\n\n[upstream]", "\noutputs = [\".check\", \"app/public/data\"]\n\n[upstream]", 1),
    );
    write(&u.p("mid/.gitignore"), ".check/\napp/public/data/\n*.local\n");
    u.publish("mid");
    assert!(u.uni(&["check"]).0);
    let (ok, out) = u.uni(&["work", "s", "mid"]);
    assert!(ok, "{out}");
    let set = u.tmp.path().canonicalize().unwrap().join("wt/s");
    write(&set.join("mid/.check/logs/a.log"), "");
    write(&set.join("mid/app/public/data/corpus.json"), "{}");
    write(&set.join("mid/app/public/notes.local"), "work");
    // Only what the repository names: a file beside its output is still someone's.
    let (ok, out) = u.uni(&["done", "s"]);
    assert!(!ok && out.contains("app/public/notes.local") && !out.contains(".check") && !out.contains("data"), "{out}");
    fs::remove_file(set.join("mid/app/public/notes.local")).unwrap();
    let (ok, out) = u.uni(&["done", "s"]);
    assert!(ok, "{out}");
    assert!(!set.exists());
}

#[test]
fn pins_move_only_where_you_are_working() {
    let u = Universe::new();
    write(&u.p("low/plug/README.md"), "plug, changed");
    u.publish("low");
    let head = git(&u.p("low"), &["rev-parse", "HEAD"]);
    let (_, out) = u.uni(&["pins"]);
    assert!(out.contains("mid pins low") && out.contains("1 behind"), "{out}");

    // On main nothing is edited: a pin moves on a branch, through a pull request.
    let (ok, out) = u.uni(&["pins", "bump"]);
    assert!(ok && out.contains("mid is on main"), "{out}");
    assert!(!fs::read_to_string(u.p("mid/repo.toml")).unwrap().contains(&head));

    // In a set, only the repositories being changed; the read-only ones stay as they are.
    assert!(u.uni(&["work", "s", "top"]).0);
    let set = u.tmp.path().canonicalize().unwrap().join("wt/s");
    let (ok, out) = u.uni_in(&set, &["pins", "bump"]);
    assert!(ok && out.contains("top now pins low"), "{out}");
    assert!(fs::read_to_string(set.join("top/repo.toml")).unwrap().contains(&head));
    assert_eq!(git(&set.join("mid"), &["status", "--porcelain"]), "", "a read-only checkout is not edited");
}

#[test]
fn a_snapshot_names_commits_and_never_changes() {
    let u = Universe::new();
    assert!(u.uni(&["snapshot", "v1"]).0);
    let text = fs::read_to_string(u.p("snapshots/v1.toml")).unwrap();
    assert!(text.contains(&format!("mid = \"{}\"", git(&u.p("mid"), &["rev-parse", "HEAD"]))), "{text}");
    assert!(!u.uni(&["snapshot", "v1"]).0);

    // Records are edited in place by many hands: work in progress there is noted, and code must be committed.
    let repos = fs::read_to_string(u.p("repos.toml")).unwrap();
    write(&u.p("repos.toml"), &format!("{repos}[[repo]]\nname = \"notes\"\nholds = \"notes\"\n"));
    write(&u.p("notes/a.md"), "a");
    u.publish("notes");
    write(&u.p("notes/b.md"), "in progress");
    let (ok, out) = u.uni(&["snapshot", "v2"]);
    assert!(ok, "{out}");
    let text = fs::read_to_string(u.p("snapshots/v2.toml")).unwrap();
    assert!(text.contains(&format!("notes = \"{}\"", git(&u.p("notes"), &["rev-parse", "HEAD"]))), "{text}");
    assert!(text.contains("# notes had uncommitted changes"), "{text}");
    write(&u.p("low/web/src/a.ts"), "changed");
    let (ok, out) = u.uni(&["snapshot", "v3"]);
    assert!(!ok && out.contains("uncommitted"), "{out}");
}

#[test]
fn sync_updates_the_universe_and_never_fills_a_worktree_set() {
    let u = Universe::new();
    let other = u.tmp.path().join("other");
    git(u.tmp.path(), &["clone", "-q", u.tmp.path().join("universe.git").to_str().unwrap(), other.to_str().unwrap()]);
    write(&other.join("NEWS.md"), "new");
    git(&other, &["add", "-A"]);
    git(&other, &["commit", "-qm", "x"]);
    git(&other, &["push", "-q", "origin", "main"]);
    assert!(u.uni(&["work", "s", "mid"]).0);
    let set = u.tmp.path().canonicalize().unwrap().join("wt/s");
    let (ok, out) = u.uni_in(&set, &["sync"]);
    assert!(ok, "{out}");
    assert!(u.p("NEWS.md").is_file(), "the universe itself is brought up to date: {out}");
    assert!(!set.join("top").exists(), "nothing is cloned into a set: {out}");
    assert_eq!(git(&set.join("mid"), &["branch", "--show-current"]), "s");
}

#[test]
fn exec_keeps_the_exit_code_and_frees_the_slot() {
    let u = Universe::new();
    assert!(u.uni(&["exec", "--", "true"]).0);
    assert!(!u.uni(&["exec", "--", "false"]).0);
    let locks = u.tmp.path().join(".cache/soma/locks");
    let left: Vec<_> = fs::read_dir(&locks).map(|d| d.flatten().map(|e| e.file_name()).collect()).unwrap_or_default();
    assert!(left.iter().all(|n| n == "queue"), "{left:?}");
}
