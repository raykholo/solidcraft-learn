//! Bundles the course (content/lessons/*.json and content/concepts.json) into the component as one
//! compact JSON document, so the plugin carries its lessons and the source holds no lesson text.
use std::{env, fs, path::Path};

fn main() {
    let content = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../content");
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
    let concepts: serde_json::Value = serde_json::from_str(&fs::read_to_string(content.join("concepts.json")).unwrap()).unwrap();
    // The package's version, so the panel can say which course it holds.
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR")).join("../learn/plugin.json");
    println!("cargo:rerun-if-changed={}", manifest.display());
    let version = serde_json::from_str::<serde_json::Value>(&fs::read_to_string(&manifest).unwrap()).unwrap()["version"].clone();
    let bundle = serde_json::json!({"lessons": lessons, "concepts": concepts["concepts"], "version": version});
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("course.json"), bundle.to_string()).unwrap();
}
