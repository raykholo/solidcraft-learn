//! SolidCraft Learn: finds SolidCraft, adds the lessons to it and opens it. See setup/README.md.
#![cfg_attr(windows, windows_subsystem = "windows")]
mod solidcraft;
mod text;
mod window;

use serde_json::{Value, json};
use solidcraft::{Search, State, VERSION};
use std::path::PathBuf;
use std::process::ExitCode;
use text::Language;

/// The window's name for the desktop, and the folder that remembers its size.
pub const ID: &str = if cfg!(target_os = "macos") {
    "io.github.raykholo.solidcraft-learn"
} else {
    "io.github.raykholo.solidcraft_learn"
};

#[derive(Debug, Default, PartialEq)]
struct Options {
    version: bool,
    job: Option<&'static str>,
    yes: bool,
    json: Option<PathBuf>,
    language: Option<Language>,
    dark: Option<bool>,
    about: bool,
}

fn options(args: impl IntoIterator<Item = std::ffi::OsString>) -> Result<Options, String> {
    let mut found = Options::default();
    let mut args = args.into_iter();
    while let Some(arg) = args.next() {
        let name = arg.to_string_lossy().into_owned();
        let mut value = || args.next().ok_or(format!("{name} needs a value"));
        match name.as_str() {
            "--version" => found.version = true,
            "--status" => found.job = Some("status"),
            "--install" => found.job = Some("install"),
            "--remove" => found.job = Some("remove"),
            "--yes" => found.yes = true,
            "--json" => found.json = Some(value()?.into()),
            "--lang" => {
                found.language = Some(if value()? == "de" {
                    Language::De
                } else {
                    Language::En
                })
            }
            "--theme" => found.dark = Some(value()? == "dark"),
            "--page" => found.about = value()? == "about",
            // Older macOS passes its own number to an app that was just downloaded.
            _ if name.starts_with("-psn_") => {}
            _ => return Err(format!("unknown option {name}")),
        }
    }
    match found.job {
        Some(_) if found.json.is_none() => Err("this needs --json <file>".into()),
        Some("install" | "remove") if !found.yes => Err("this needs --yes".into()),
        _ => Ok(found),
    }
}

/// The three jobs without a window.
fn answer(job: &str, search: &Search) -> Value {
    let done = search.run().and_then(|(place, state)| match (job, place) {
        ("install", Some(place)) => place.add(),
        ("remove", Some(place)) => place.remove(),
        _ => Ok(state),
    });
    let (ok, solidcraft, installed, message) = match done {
        Ok(State::Missing) => (false, None, None, "SolidCraft was not found.".into()),
        Ok(State::TooOld { solidcraft }) => (
            job == "status",
            Some(solidcraft),
            None,
            format!(
                "The lessons need SolidCraft {} or newer.",
                solidcraft::NEEDS
            ),
        ),
        Ok(State::Found {
            solidcraft,
            installed,
            ..
        }) => {
            let message = installed
                .as_ref()
                .map_or("The lessons are not in SolidCraft.".into(), |v| {
                    format!("The lessons {v} are in SolidCraft.")
                });
            (true, Some(solidcraft), installed, message)
        }
        Err(trouble) => (
            false,
            None,
            None,
            format!(
                "{}: {}",
                window::title(trouble.kind).of(Language::En),
                trouble.details
            ),
        ),
    };
    json!({"ok": ok, "solidcraft": solidcraft, "installed": installed, "message": message})
}

fn main() -> ExitCode {
    let options = match options(std::env::args_os().skip(1)) {
        Ok(options) => options,
        Err(why) => {
            eprintln!("solidcraft-learn: {why}");
            return ExitCode::FAILURE;
        }
    };
    if options.version {
        println!("solidcraft-learn {VERSION}");
        return ExitCode::SUCCESS;
    }
    let search = Search::from_env(eframe::storage_dir(ID).map(|d| d.join("solidcraft.txt")));
    if let (Some(job), Some(file)) = (options.job, &options.json) {
        let answer = answer(job, &search);
        let written = solidcraft::write_answer(file, &answer);
        return if written.is_ok() && answer["ok"] == true {
            ExitCode::SUCCESS
        } else {
            ExitCode::FAILURE
        };
    }
    let language = options.language.unwrap_or_else(|| {
        let german = sys_locale::get_locale().is_some_and(|l| l.to_lowercase().starts_with("de"));
        if german { Language::De } else { Language::En }
    });
    match window::open(search, language, options.dark, options.about) {
        Ok(()) => ExitCode::SUCCESS,
        Err(why) => {
            // No window could be drawn. The system's own message box still works.
            rfd::MessageDialog::new()
                .set_level(rfd::MessageLevel::Error)
                .set_title("SolidCraft Learn")
                .set_description(why.to_string())
                .show();
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(args: &[&str]) -> Result<Options, String> {
        options(args.iter().map(Into::into))
    }

    #[test]
    fn reads_its_options() {
        let found = read(&["--install", "--yes", "--json", "a b.json"]).unwrap();
        assert_eq!(
            (found.job, found.json),
            (Some("install"), Some("a b.json".into()))
        );
        let found = read(&["--lang", "de", "--theme", "dark", "--page", "about"]).unwrap();
        assert_eq!(
            (found.language, found.dark, found.about),
            (Some(Language::De), Some(true), true)
        );
        for wrong in [
            &["--install", "--json", "a"][..],
            &["--remove", "--yes"],
            &["--status"],
            &["--what"],
            &["--lang"],
        ] {
            assert!(read(wrong).is_err(), "{wrong:?}");
        }
    }

    #[test]
    fn answers_without_a_window() {
        let nowhere = Search {
            only: Some("/nowhere/solidcraft-cli".into()),
            ..Search::default()
        };
        for job in ["status", "install", "remove"] {
            assert_eq!(
                answer(job, &nowhere),
                json!({"ok": false, "solidcraft": null, "installed": null, "message": "SolidCraft was not found."})
            );
        }
    }
}
