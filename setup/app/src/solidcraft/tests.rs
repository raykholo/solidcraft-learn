use super::*;

/// A SolidCraft of its own for each test: the stand-in from examples/, under the real name.
struct Fake(tempfile::TempDir);

impl Fake {
    fn new(change: Value) -> Fake {
        let end = std::env::consts::EXE_SUFFIX;
        // How deep the tests lie below examples/ depends on the version of cargo.
        let built = std::env::current_exe()
            .unwrap()
            .ancestors()
            .map(|folder| folder.join("examples"))
            .find(|folder| folder.join(format!("fake-solidcraft-cli{end}")).is_file())
            .expect("cargo builds examples/fake-solidcraft-cli.rs before the tests");
        let folder = tempfile::tempdir_in(&built).unwrap();
        // A link and not a copy: a file that is still open for writing in one thread can't be started in another.
        std::fs::hard_link(
            built.join(format!("fake-solidcraft-cli{end}")),
            folder.path().join(format!("solidcraft-cli{end}")),
        )
        .unwrap();
        let mut state =
            json!({"version": "0.79.0", "installed": null, "brings": VERSION, "groups": []});
        change
            .as_object()
            .unwrap()
            .iter()
            .for_each(|(k, v)| state[k] = v.clone());
        std::fs::write(
            folder.path().join(format!("solidcraft-cli{end}.json")),
            state.to_string(),
        )
        .unwrap();
        Fake(folder)
    }

    fn search(&self) -> Search {
        Search {
            only: Some(self.0.path().into()),
            ..Search::default()
        }
    }

    fn place(&self) -> Place {
        Place::at(self.0.path()).unwrap()
    }
}

fn found(installed: Option<&str>) -> State {
    State::Found {
        solidcraft: "0.79.0".into(),
        installed: installed.map(Into::into),
        off: false,
    }
}

#[test]
fn adds_and_removes() {
    let fake = Fake::new(json!({}));
    let (place, state) = fake.search().run().unwrap();
    assert_eq!(state, found(None));
    assert!(!state.ready());
    let place = place.unwrap();
    assert_eq!(place.add(), Ok(found(Some(VERSION))));
    assert!(place.state().unwrap().ready());
    assert_eq!(place.remove(), Ok(found(None)));
    assert_eq!(place.remove(), Ok(found(None)), "removing twice is fine");
}

#[test]
fn updates_older_lessons_and_keeps_newer_ones() {
    assert_eq!(
        Fake::new(json!({"installed": "0.1.9"})).place().add(),
        Ok(found(Some(VERSION)))
    );
    let newer = Fake::new(json!({"installed": "0.2.10", "fail": "plugin.install"}));
    assert_eq!(newer.place().add(), Ok(found(Some("0.2.10"))));
    assert!(newer.search().run().unwrap().1.ready());
}

#[test]
fn says_when_solidcraft_is_missing_or_too_old() {
    let empty = tempfile::tempdir().unwrap();
    let search = Search {
        only: Some(empty.path().join("solidcraft-cli")),
        ..Search::default()
    };
    assert_eq!(search.run(), Ok((None, State::Missing)));
    let old = Fake::new(json!({"version": "0.67.9"}));
    assert_eq!(
        old.search().run().unwrap().1,
        State::TooOld {
            solidcraft: "0.67.9".into()
        }
    );
    assert_eq!(
        old.place().add(),
        Ok(State::TooOld {
            solidcraft: "0.67.9".into()
        }),
        "nothing is added to it"
    );
}

#[test]
fn passes_on_what_the_program_said() {
    let fake = Fake::new(json!({"fail": "plugin.install"}));
    let trouble = fake.place().add().unwrap_err();
    assert_eq!(
        trouble,
        Trouble {
            kind: Kind::Add,
            details: "error: the plugins folder can't be written".into()
        }
    );
    let fake = Fake::new(json!({"fail": "plugin.list"}));
    assert_eq!(fake.search().run().unwrap_err().kind, Kind::NoAnswer);
    let fake = Fake::new(json!({"fail": "plugin.remove", "installed": VERSION}));
    assert_eq!(fake.place().remove().unwrap_err().kind, Kind::Remove);
    // An install that says yes and changes nothing.
    assert_eq!(
        Fake::new(json!({"brings": null}))
            .place()
            .add()
            .unwrap_err()
            .kind,
        Kind::Add
    );
    // Gone between two clicks.
    let fake = Fake::new(json!({}));
    let place = fake.place();
    drop(fake);
    assert_eq!(place.add().unwrap_err().kind, Kind::NoAnswer);
    assert_eq!(place.open().unwrap_err().kind, Kind::Open);
}

#[test]
fn stops_at_the_limit() {
    let fake = Fake::new(json!({"sleep": 30}));
    let start = Instant::now();
    assert!(matches!(
        ended(
            fake.place().command().arg("--version"),
            Duration::from_millis(300)
        ),
        Err(Failed::Slow)
    ));
    assert!(start.elapsed() < Duration::from_secs(20));
}

#[test]
fn asks_for_no_more_than_our_page_says() {
    assert_eq!(
        Fake::new(json!({"groups": ["file"]}))
            .place()
            .add()
            .unwrap_err()
            .kind,
        Kind::AsksForMore
    );
    // The page says: draws in the open design, remembers the place, no files, sends nothing.
    let plugin: Value =
        serde_json::from_str(include_str!("../../../../plugin/learn/plugin.json")).unwrap();
    assert_eq!(
        plugin["capabilities"],
        json!(["commands@0.2", "user-storage@0.1", "ui@0.1", "design@0.1"])
    );
    assert_eq!(plugin["runtime"]["permissions"], json!({"clock": true}));
    let commands = plugin["runtime"]["commands"].as_array().unwrap();
    let outside = [
        "file.", "import.", "export.", "plugin.", "app.", "net.", "web.",
    ];
    assert!(
        !commands
            .iter()
            .any(|c| outside.iter().any(|o| c.as_str().unwrap().starts_with(o)))
    );
}

#[test]
fn remembers_a_picked_place() {
    let fake = Fake::new(json!({}));
    let memory = fake.0.path().join("new folder/solidcraft.txt");
    let mut search = Search {
        memory: Some(memory.clone()),
        ..Search::default()
    };
    assert_eq!(
        search
            .choose(&fake.0.path().join("nothing"))
            .unwrap_err()
            .kind,
        Kind::NotSolidCraft
    );
    assert!(!memory.exists());
    search.choose(fake.0.path()).unwrap();
    assert_eq!(
        std::fs::read_to_string(&memory).unwrap(),
        fake.0.path().to_string_lossy()
    );
    assert_eq!(
        search.run().unwrap(),
        (Some(fake.place()), found(None)),
        "it is asked before every other place"
    );
}

#[test]
fn compares_versions_by_number() {
    assert_eq!(
        numbers("solidcraft-cli 0.79.0-nightly.20270101"),
        Some([0, 79, 0])
    );
    assert!(numbers("0.1.10") > numbers("0.1.9"));
    for wrong in ["", "0.1", "1.2.3.4", "soon"] {
        assert_eq!(numbers(wrong), None, "{wrong}");
    }
}

#[cfg(target_os = "linux")]
#[test]
fn opens_the_appimage_behind_its_script() {
    let folder = tempfile::tempdir().unwrap();
    let tool = folder.path().join("solidcraft-cli");
    std::fs::write(
        &tool,
        "#!/bin/sh\n# wrapper\napp=\"/home/a b/SolidCraft.AppImage\"\nexec \"$app\" \"$@\"\n",
    )
    .unwrap();
    assert_eq!(
        opener(&tool),
        [OsString::from("/home/a b/SolidCraft.AppImage")]
    );
}

#[test]
fn says_why_it_cant_open_solidcraft() {
    // Only the command line tool is there, without the app next to it.
    let fake = Fake::new(json!({}));
    let trouble = fake.place().open().unwrap_err();
    assert!(matches!(trouble.kind, Kind::Open));
    assert!(
        trouble
            .details
            .starts_with("There is no SolidCraft app next to "),
        "{}",
        trouble.details
    );
}
