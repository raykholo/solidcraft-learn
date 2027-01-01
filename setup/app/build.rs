//! Puts the lessons, the icon and the version into the program. See setup/README.md.
use std::path::{Path, PathBuf};
use std::{env, fs};

fn main() {
    let here = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let out = PathBuf::from(env::var("OUT_DIR").unwrap());
    let root = here.parent().unwrap().parent().unwrap();
    println!("cargo:rerun-if-env-changed=LEARN_ZIP");
    println!("cargo:rerun-if-env-changed=LEARN_ICONS");

    let manifest = root.join("plugin/learn/plugin.json");
    watch(&manifest);
    let plugin: serde_json::Value =
        serde_json::from_slice(&fs::read(&manifest).expect("plugin.json")).expect("plugin.json");
    let version = plugin["version"]
        .as_str()
        .expect("plugin.json has a version")
        .to_string();
    let needs = plugin["min_host_version"]
        .as_str()
        .expect("plugin.json has a min_host_version");
    println!("cargo:rustc-env=LEARN_VERSION={version}");
    println!("cargo:rustc-env=LEARN_NEEDS={needs}");

    let zip =
        env::var_os("LEARN_ZIP").map_or_else(|| root.join("plugin/dist/learn.zip"), PathBuf::from);
    watch(&zip);
    let release = env::var("PROFILE").as_deref() == Ok("release");
    if fs::copy(&zip, out.join("learn.zip")).is_err() {
        assert!(
            !release,
            "the lessons are missing: build learn.zip first (npm run plugin:build) or set LEARN_ZIP to its full path"
        );
        // Enough for the tests. SolidCraft refuses it.
        fs::write(out.join("learn.zip"), "PK").unwrap();
    }

    match env::var_os("LEARN_ICONS").map(PathBuf::from) {
        Some(icons) => {
            watch(&icons.join("icon-256.png"));
            fs::copy(icons.join("icon-256.png"), out.join("icon.png"))
                .expect("LEARN_ICONS has icon-256.png");
            if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
                windows(&icons, &version);
            }
        }
        None if release => {
            panic!("set LEARN_ICONS to the folder that setup/package/artwork.py made")
        }
        // One gray point, for tests only.
        None => fs::write(out.join("icon.png"), POINT).unwrap(),
    }
}

fn windows(icons: &Path, version: &str) {
    winresource::WindowsResource::new()
        .set_icon(icons.join("icon.ico").to_str().expect("a plain path"))
        .set("ProductName", "SolidCraft Learn")
        .set("FileDescription", "SolidCraft Learn")
        .set("LegalCopyright", "MIT license")
        .set("ProductVersion", version)
        .set("FileVersion", version)
        .compile()
        .expect("the Windows icon and version");
}

fn watch(path: &Path) {
    println!("cargo:rerun-if-changed={}", path.display());
}

const POINT: &[u8] = &[
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0,
    0, 0, 58, 126, 155, 85, 0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 104, 0, 0, 0, 130, 0, 129,
    119, 205, 114, 182, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
];
