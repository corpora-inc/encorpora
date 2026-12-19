//! Runs `uni pm` end to end against a stand-in `gh` that answers with canned JSON.
use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::process::Command;
use tempfile::TempDir;

const CONFIG: &str = r#"
org = "acme"

[[board]]
key = "ops"
owner = "acme"
number = 1
repos = ["tools"]
"#;

/// A `gh` that prints `reply` whatever it is asked, and keeps what it was sent.
fn fake_gh(dir: &Path, reply: &str) {
    fs::write(dir.join("reply.json"), reply).unwrap();
    let script = format!("#!/bin/sh\ncat > \"{0}/asked.json\"\ncat \"{0}/reply.json\"\n", dir.display());
    let gh = dir.join("gh");
    fs::write(&gh, script).unwrap();
    fs::set_permissions(&gh, fs::Permissions::from_mode(0o755)).unwrap();
}

fn uni(tmp: &TempDir, cwd: &Path, args: &[&str], config: Option<&Path>) -> (bool, String) {
    let path = format!("{}:{}", tmp.path().display(), std::env::var("PATH").unwrap());
    let mut c = Command::new(env!("CARGO_BIN_EXE_uni"));
    c.args(args).current_dir(cwd).env("HOME", tmp.path()).env("PATH", path).env_remove("UNI_PM_CONFIG");
    if let Some(p) = config {
        c.env("UNI_PM_CONFIG", p);
    }
    let o = c.output().unwrap();
    (o.status.success(), String::from_utf8_lossy(&o.stdout).into_owned() + &String::from_utf8_lossy(&o.stderr))
}

#[test]
fn show_prints_the_header_and_only_the_top_block() {
    let tmp = TempDir::new().unwrap();
    let cfg = tmp.path().join("pm.toml");
    fs::write(&cfg, CONFIG).unwrap();
    fake_gh(
        tmp.path(),
        r#"{"data":{"repository":{"issueOrPullRequest":{"__typename":"Issue","id":"I_1","number":9,"title":"A sample card",
        "state":"OPEN","url":"https://github.com/acme/tools/issues/9","body":"Current state.\n\n---\n\nThe long brief.",
        "updatedAt":"2026-12-01T10:00:00Z","labels":{"nodes":[{"name":"bug"}]},"assignees":{"nodes":[{"login":"ana"}]},"comments":{"totalCount":2},
        "parent":{"number":8,"repository":{"nameWithOwner":"acme/tools"}},"subIssuesSummary":{"total":3,"completed":1},
        "projectItems":{"nodes":[{"id":"PVTI_1","project":{"id":"P1","number":1,"owner":{"login":"acme"}},
        "fieldValues":{"nodes":[{"name":"Doing","field":{"name":"Status"}},{"name":"A","field":{"name":"Track"}},{}]}}]}}}}}"#,
    );
    let (ok, out) = uni(&tmp, tmp.path(), &["pm", "show", "tools#9"], Some(&cfg));
    assert!(ok, "{out}");
    let lines: Vec<&str> = out.lines().collect();
    assert_eq!(lines[0], "tools#9  open  A sample card");
    assert_eq!(lines[1], "  ops  doing  track=A", "{out}");
    assert!(
        lines[2].contains("assigned ana")
            && lines[2].contains("labels bug")
            && lines[2].contains("parent tools#8")
            && lines[2].contains("sub-issues 2 open of 3")
    );
    assert_eq!(lines[4], "Current state.");
    assert!(lines[5].starts_with("(+") && lines[5].ends_with("more characters: --full)"), "{out}");
    assert!(!out.contains("long brief"));
    let asked = fs::read_to_string(tmp.path().join("asked.json")).unwrap();
    assert!(asked.contains("\"v0\":\"acme\"") && asked.contains("\"v2\":9"), "{asked}");
}

#[test]
fn errors_are_specific() {
    let tmp = TempDir::new().unwrap();
    fake_gh(
        tmp.path(),
        r#"{"data":{"repository":{"issueOrPullRequest":null}},"errors":[{"message":"Could not resolve to an issue or pull request with the number of 99.","path":["repository","issueOrPullRequest"]}]}"#,
    );
    // No pm.toml anywhere.
    let (ok, out) = uni(&tmp, tmp.path(), &["pm", "ls"], None);
    assert!(!ok && out.contains("no pm.toml"), "{out}");
    let cfg = tmp.path().join("pm.toml");
    fs::write(&cfg, CONFIG).unwrap();
    let (ok, out) = uni(&tmp, tmp.path(), &["pm", "show", "tools#99"], Some(&cfg));
    assert!(!ok && out.contains("Could not resolve to an issue or pull request with the number of 99"), "{out}");
    let (ok, out) = uni(&tmp, tmp.path(), &["pm", "ls", "nope"], Some(&cfg));
    assert!(!ok && out.contains("no board \"nope\" in pm.toml; the boards are ops"), "{out}");
    let (ok, out) = uni(&tmp, tmp.path(), &["pm", "set", "tools#9"], Some(&cfg));
    assert!(!ok && out.contains("nothing to set"), "{out}");
    // Found beside where it runs, without UNI_PM_CONFIG.
    let (ok, out) = uni(&tmp, tmp.path(), &["pm", "ls", "nope"], None);
    assert!(!ok && out.contains("the boards are ops"), "{out}");
}
