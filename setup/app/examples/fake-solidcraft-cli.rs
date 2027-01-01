//! Stands in for solidcraft-cli in our tests. What it answers is in the file beside it, `<its own name>.json`:
//! `version`, `installed` (a version or null), and for trouble `sleep` (seconds), `fail` (a command) and `groups`.
use serde_json::{Value, json};
use std::{env, fs, process, thread, time::Duration};

fn main() {
    let me = env::current_exe().unwrap();
    let file = me.with_file_name(format!(
        "{}.json",
        me.file_name().unwrap().to_string_lossy()
    ));
    let mut state: Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
    let mut args: Vec<String> = env::args().skip(1).collect();
    if let Some(seconds) = state["sleep"].as_u64() {
        thread::sleep(Duration::from_secs(seconds));
    }
    if args == ["--version"] {
        println!("solidcraft-cli {}", state["version"].as_str().unwrap());
        return;
    }
    assert_eq!(args.remove(0), "--keep-plugin-approvals");
    if args[0] == "--plugins-dir" {
        args.drain(..2);
    }
    assert_eq!((args.len(), args[0].as_str()), (3, "exec"));
    let params: Value = serde_json::from_str(&args[2]).unwrap();
    let dry = params["dry_run"] == true;
    if state["fail"] == args[1] && !dry {
        refuse("the plugins folder can't be written");
    }
    let answer = match args[1].as_str() {
        "plugin.list" => match state["installed"].as_str() {
            Some(v) => {
                json!({"plugins": [{"manifest": {"id": "other", "version": "9.0.0"}}, {"manifest": {"id": "learn", "version": v}, "disabled": false}]})
            }
            None => json!({"plugins": []}),
        },
        "plugin.install" => {
            let zip = fs::read(params["path"].as_str().unwrap()).unwrap();
            assert!(zip.starts_with(b"PK"), "a zip");
            assert_eq!(
                params["approve"],
                json!({"command_groups": [], "folders": []})
            );
            if state["installed"].is_string() && params["replace"] != true {
                refuse("it is installed already");
            }
            if !dry {
                assert_eq!(
                    (&params["approval"], &params["archive"]),
                    (&json!("seen"), &json!("whole"))
                );
                state["installed"] = state["brings"].clone();
            }
            json!({"id": "learn", "approval": "seen", "archive": "whole", "permissions": {"clock": true, "command_groups": state["groups"], "folders": []}})
        }
        "plugin.remove" => {
            assert_eq!(
                params,
                json!({"id": "learn"}),
                "the progress is never removed"
            );
            state["installed"] = Value::Null;
            json!({"id": "learn", "removed": true})
        }
        other => refuse(&format!("unknown command {other}")),
    };
    fs::write(&file, state.to_string()).unwrap();
    println!("{answer:#}");
}

fn refuse(why: &str) -> ! {
    eprintln!("error: {why}");
    process::exit(1);
}
