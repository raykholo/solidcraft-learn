//! Bundles the course (content/lessons/*.json and content/concepts.json) into the component as one
//! compact JSON document, so the plugin carries its lessons and the source holds no lesson text.
use std::{env, fs, path::Path};

/// A step that lists what to do line by line (`do`) has those lines as its task, for the pages with one text.
fn with_task(told: &mut serde_json::Value) {
    let Some(lines) = told["do"].as_array() else { return };
    let all: Vec<&str> = lines.iter().filter_map(|l| l["text"].as_str()).collect();
    told["task"] = all.join(" ").into();
}

/// The step pictures there are, as lesson/step.png, so the panel can pick the one nearest the learner's screen.
fn step_pictures(content: &Path) {
    let dir = content.join("../plugin/learn/pictures/steps");
    println!("cargo:rerun-if-changed={}", dir.display());
    let mut names: Vec<String> = Vec::new();
    for lesson in fs::read_dir(&dir).expect("plugin/learn/pictures/steps").filter_map(|e| e.ok()) {
        println!("cargo:rerun-if-changed={}", lesson.path().display());
        for file in fs::read_dir(lesson.path()).into_iter().flatten().filter_map(|e| e.ok()) {
            names.push(format!("{}/{}", lesson.file_name().to_string_lossy(), file.file_name().to_string_lossy()));
        }
    }
    names.sort();
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("step-pictures.txt"), names.join("\n")).unwrap();
}

/// What each lesson's part takes to make again (content/challenges.json), one line per lesson: its id, a tab, and
/// {goal, sizes, tools, shape}. A file of its own, read a line at a time: a read entry has little fuel.
/// A challenge with something in `todo` waits for a person and stays out.
fn challenges(content: &Path, lessons: &[serde_json::Value]) {
    let file = content.join("challenges.json");
    println!("cargo:rerun-if-changed={}", file.display());
    let all: serde_json::Value = serde_json::from_str(&fs::read_to_string(&file).unwrap()).unwrap_or_else(|e| panic!("{}: {e}", file.display()));
    let mut lines = String::new();
    for id in lessons.iter().filter_map(|l| l["id"].as_str()) {
        let one = &all["lessons"][id];
        if one["shape"].is_object() && one["todo"].as_array().is_none_or(|t| t.is_empty()) {
            let kept = serde_json::json!({"goal": one["goal"], "sizes": one["sizes"], "tools": one["tools"], "shape": one["shape"]});
            lines.push_str(&format!("{id}\t{kept}\n"));
        }
    }
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("challenges.txt"), lines).unwrap();
}

fn main() {
    let content = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../content");
    step_pictures(&content);
    let lessons_dir = content.join("lessons");
    println!("cargo:rerun-if-changed={}", lessons_dir.display());
    println!("cargo:rerun-if-changed={}", content.join("concepts.json").display());
    let mut files: Vec<_> = fs::read_dir(&lessons_dir).expect("content/lessons").filter_map(|e| e.ok()).map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "json")).collect();
    files.sort();
    // A lesson with host_needs waits for a SolidCraft release with those features: only the next
    // build (for the fork) carries it.
    let next = env::var_os("CARGO_FEATURE_NEXT").is_some();
    let mut lessons = Vec::new();
    for file in &files {
        println!("cargo:rerun-if-changed={}", file.display());
        let mut lesson: serde_json::Value = serde_json::from_str(&fs::read_to_string(file).unwrap()).unwrap_or_else(|e| panic!("{}: {e}", file.display()));
        if let Some(map) = lesson.as_object_mut() {
            map.remove("$schema");
        }
        for step in lesson["steps"].as_array_mut().into_iter().flatten() {
            with_task(step);
            ["touchpad", "on_axes", "on_cube"].iter().for_each(|other| with_task(&mut step[*other]));
            // Indexing made the ones that weren't there.
            if let Some(map) = step.as_object_mut() {
                map.retain(|_, v| !v.is_null());
            }
        }
        if !next && lesson["host_needs"].as_array().is_some_and(|n| !n.is_empty()) {
            continue;
        }
        lessons.push(lesson);
    }
    challenges(&content, &lessons);
    let ids: Vec<&str> = lessons.iter().filter_map(|l| l["id"].as_str()).collect();
    for lesson in &lessons {
        for pre in lesson["prerequisites"].as_array().into_iter().flatten().filter_map(|p| p.as_str()) {
            assert!(ids.contains(&pre), "lesson {} needs {pre}, which this build leaves out (host_needs)", lesson["id"]);
        }
    }
    let titles: String = lessons.iter().map(|l| format!("{}\t{}\n", l["number"], l["title"].as_str().unwrap())).collect();
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("titles.txt"), titles).unwrap();
    let concepts: serde_json::Value = serde_json::from_str(&fs::read_to_string(content.join("concepts.json")).unwrap()).unwrap();
    // The package's version, so the panel can say which course it holds.
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR")).join("../learn/plugin.json");
    println!("cargo:rerun-if-changed={}", manifest.display());
    let version = serde_json::from_str::<serde_json::Value>(&fs::read_to_string(&manifest).unwrap()).unwrap()["version"].clone();
    let bundle = serde_json::json!({"lessons": lessons, "concepts": concepts["concepts"], "version": version});
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("course.json"), bundle.to_string()).unwrap();
}
