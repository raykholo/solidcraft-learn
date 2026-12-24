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

/// content/index.json as lines for search.rs, without the lessons this build leaves out.
fn search_lines(content: &Path, numbers: &[u64]) {
    let file = content.join("index.json");
    println!("cargo:rerun-if-changed={}", file.display());
    let index: serde_json::Value = serde_json::from_str(&fs::read_to_string(&file).expect("content/index.json: run npm run index")).unwrap();
    let text = |v: &serde_json::Value| v.as_str().unwrap_or_default().to_string();
    let mut out = String::new();
    for (kind, lesson, name) in [("lessons", "number", "title"), ("steps", "lesson", "name")] {
        for item in index[kind].as_array().expect("content/index.json") {
            let n = item[lesson].as_u64().unwrap();
            if !numbers.contains(&n) {
                continue;
            }
            let topics = item["topics"].as_array().map_or_else(|| text(&item["topic"]), |t| t.iter().filter_map(|t| t.as_str()).collect::<Vec<_>>().join(" "));
            let count = |key: &str| item[key].as_u64().unwrap_or(0);
            out += &format!("{n}\t{}\t{}\t{topics}\t{}\t{}\t{}\n", count("step"), count("minutes"), text(&item[name]), text(&item["words"]), text(&item["about"]));
        }
    }
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("search.txt"), out).unwrap();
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
    let ids: Vec<&str> = lessons.iter().filter_map(|l| l["id"].as_str()).collect();
    for lesson in &lessons {
        for pre in lesson["prerequisites"].as_array().into_iter().flatten().filter_map(|p| p.as_str()) {
            assert!(ids.contains(&pre), "lesson {} needs {pre}, which this build leaves out (host_needs)", lesson["id"]);
        }
    }
    let titles: String = lessons.iter().map(|l| format!("{}\t{}\n", l["number"], l["title"].as_str().unwrap())).collect();
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("titles.txt"), titles).unwrap();
    search_lines(&content, &lessons.iter().filter_map(|l| l["number"].as_u64()).collect::<Vec<_>>());
    let concepts: serde_json::Value = serde_json::from_str(&fs::read_to_string(content.join("concepts.json")).unwrap()).unwrap();
    // The package's version, so the panel can say which course it holds.
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR")).join("../learn/plugin.json");
    println!("cargo:rerun-if-changed={}", manifest.display());
    let version = serde_json::from_str::<serde_json::Value>(&fs::read_to_string(&manifest).unwrap()).unwrap()["version"].clone();
    let bundle = serde_json::json!({"lessons": lessons, "concepts": concepts["concepts"], "version": version});
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("course.json"), bundle.to_string()).unwrap();
}
