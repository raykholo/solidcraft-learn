//! Finds SolidCraft and talks to it through the commands it documents for plugins. No window in here.
use serde_json::{Value, json};
use std::ffi::OsString;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

pub const VERSION: &str = env!("LEARN_VERSION");
/// The oldest SolidCraft the lessons work with.
pub const NEEDS: &str = env!("LEARN_NEEDS");
const LESSONS: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/learn.zip"));
const FLATPAK: &str = "io.tangencylabs.solidcraft";
const LIMIT: Duration = Duration::from_secs(60);

/// What went wrong, and what the program itself said about it.
#[derive(Clone, Debug, PartialEq)]
pub struct Trouble {
    pub kind: Kind,
    pub details: String,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Kind {
    /// SolidCraft is there and doesn't answer as it should.
    NoAnswer,
    TooSlow,
    Add,
    Remove,
    Open,
    /// The package asks for more than our page says.
    AsksForMore,
    /// A file that was picked isn't SolidCraft.
    NotSolidCraft,
}

#[derive(Clone, Debug, PartialEq)]
pub enum State {
    Missing,
    TooOld {
        solidcraft: String,
    },
    Found {
        solidcraft: String,
        installed: Option<String>,
        off: bool,
    },
}

impl State {
    /// The lessons are there, and not older than ours.
    pub fn ready(&self) -> bool {
        matches!(self, State::Found { installed: Some(v), .. } if numbers(v) >= numbers(VERSION))
    }
}

/// "solidcraft-cli 0.79.0-nightly.1" and "0.79.0" are both 0.79.0.
pub fn numbers(text: &str) -> Option<[u32; 3]> {
    let word = text.split_whitespace().last()?;
    let mut parts = word
        .split(['-', '+'])
        .next()?
        .split('.')
        .map(|p| p.parse().ok());
    let found = [parts.next()??, parts.next()??, parts.next()??];
    parts.next().is_none().then_some(found)
}

/// One SolidCraft on this computer: how to ask it things, and how to open it.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Place {
    program: PathBuf,
    first: Vec<&'static str>,
    env: Option<(&'static str, &'static str)>,
    open: Vec<OsString>,
    /// A folder that it can read, when it can't read every one.
    share: Option<PathBuf>,
    plugins: Option<PathBuf>,
}

impl Place {
    /// From what somebody picked: the app, its program, its folder, its AppImage or its command line tool.
    pub fn at(path: &Path) -> Option<Place> {
        let tool = if cfg!(windows) {
            "solidcraft-cli.exe"
        } else {
            "solidcraft-cli"
        };
        let name = path.file_name()?.to_string_lossy().to_lowercase();
        if name.ends_with(".appimage") {
            return Some(Place {
                program: path.into(),
                env: Some(("SOLIDCRAFT_APPIMAGE_CLI", "1")),
                open: vec![path.into()],
                ..Place::default()
            });
        }
        let program = match () {
            _ if name.ends_with(".app") => path.join("Contents/MacOS").join(tool),
            _ if path.is_dir() => path.join(tool),
            _ if name.starts_with("solidcraft-cli") => path.into(),
            _ if name.starts_with("solidcraft") => path.with_file_name(tool),
            _ => return None,
        };
        program.is_file().then(|| Place {
            open: opener(&program),
            program,
            ..Place::default()
        })
    }

    fn command(&self) -> Command {
        let mut command = quiet(&self.program);
        command.args(&self.first).envs(self.env);
        command
    }

    fn version(&self) -> Result<String, Trouble> {
        let said =
            ended(self.command().arg("--version"), LIMIT).map_err(|e| e.of(Kind::NoAnswer))?;
        match numbers(&said) {
            Some([a, b, c]) => Ok(format!("{a}.{b}.{c}")),
            None => Err(Trouble {
                kind: Kind::NoAnswer,
                details: said,
            }),
        }
    }

    /// Runs one of its commands. The approvals are the ones the app itself uses.
    fn ask(&self, name: &str, params: &Value, kind: Kind) -> Result<Value, Trouble> {
        let mut command = self.command();
        command.arg("--keep-plugin-approvals");
        if let Some(folder) = &self.plugins {
            command.arg("--plugins-dir").arg(folder);
        }
        command.args(["exec", name]).arg(params.to_string());
        let said = ended(&mut command, LIMIT).map_err(|e| e.of(kind))?;
        serde_json::from_str(&said).map_err(|_| Trouble {
            kind,
            details: said,
        })
    }

    pub fn state(&self) -> Result<State, Trouble> {
        let solidcraft = self.version()?;
        if numbers(&solidcraft) < numbers(NEEDS) {
            return Ok(State::TooOld { solidcraft });
        }
        let list = self.ask("plugin.list", &json!({}), Kind::NoAnswer)?;
        let plugins = list["plugins"].as_array().ok_or_else(|| Trouble {
            kind: Kind::NoAnswer,
            details: list.to_string(),
        })?;
        let ours = plugins.iter().find(|p| p["manifest"]["id"] == "learn");
        Ok(State::Found {
            solidcraft,
            installed: ours
                .and_then(|p| p["manifest"]["version"].as_str())
                .map(Into::into),
            off: ours.is_some_and(|p| p["disabled"] == true),
        })
    }

    /// Adds the lessons or updates them. Newer lessons stay. Only after somebody has seen what the lessons may do.
    pub fn add(&self) -> Result<State, Trouble> {
        let before = self.state()?;
        let State::Found { installed, .. } = &before else {
            return Ok(before);
        };
        if before.ready() {
            return Ok(before);
        }
        let failed = |e: std::io::Error| Trouble {
            kind: Kind::Add,
            details: e.to_string(),
        };
        let mut builder = tempfile::Builder::new();
        builder.prefix("solidcraft-learn-");
        let folder = match &self.share {
            Some(share) => {
                std::fs::create_dir_all(share).map_err(failed)?;
                builder.tempdir_in(share)
            }
            None => builder.tempdir(),
        }
        .map_err(failed)?;
        let zip = folder.path().join("learn.zip");
        std::fs::write(&zip, LESSONS).map_err(failed)?;

        let nothing = json!({"command_groups": [], "folders": []});
        let mut params = json!({"path": zip, "replace": installed.is_some(), "approve": nothing, "dry_run": true});
        let seen = self.ask("plugin.install", &params, Kind::Add)?;
        let asks = ["command_groups", "folders"].iter().any(|k| {
            seen["permissions"][k]
                .as_array()
                .is_some_and(|a| !a.is_empty())
        });
        if asks || seen["id"] != "learn" {
            return Err(Trouble {
                kind: Kind::AsksForMore,
                details: seen["permissions"].to_string(),
            });
        }
        for hash in ["approval", "archive"] {
            params[hash] = seen[hash].clone();
        }
        params["dry_run"] = false.into();
        self.ask("plugin.install", &params, Kind::Add)?;
        let after = self.state()?;
        if after.ready() {
            Ok(after)
        } else {
            Err(Trouble {
                kind: Kind::Add,
                details: format!("{after:?}"),
            })
        }
    }

    /// Takes the lessons out. SolidCraft keeps the learner's progress, unless it is told not to.
    pub fn remove(&self) -> Result<State, Trouble> {
        if let State::Found {
            installed: Some(_), ..
        } = self.state()?
        {
            self.ask("plugin.remove", &json!({"id": "learn"}), Kind::Remove)?;
        }
        self.state()
    }

    pub fn open(&self) -> Result<(), Trouble> {
        let failed = |details: String| Trouble {
            kind: Kind::Open,
            details,
        };
        let (program, args) = self.open.split_first().ok_or_else(|| {
            failed(format!(
                "There is no SolidCraft app next to {}",
                self.program.display()
            ))
        })?;
        let mut child = quiet(Path::new(program))
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| failed(format!("{}: {e}", program.display())))?;
        std::thread::spawn(move || child.wait());
        Ok(())
    }
}

/// The app that belongs to a command line tool.
fn opener(tool: &Path) -> Vec<OsString> {
    if cfg!(target_os = "macos")
        && let Some(app) = tool
            .ancestors()
            .find(|p| p.extension().is_some_and(|e| e == "app"))
    {
        return vec!["/usr/bin/open".into(), app.into()];
    }
    let app = tool.with_file_name(if cfg!(windows) {
        "solidcraft.exe"
    } else {
        "solidcraft"
    });
    if app.is_file() {
        return vec![app.into()];
    }
    // SolidCraft's AppImage leaves a small script, and the AppImage's own place is in it.
    let script = std::fs::read(tool)
        .ok()
        .filter(|b| b.starts_with(b"#!"))
        .and_then(|b| String::from_utf8(b).ok());
    let image = script.as_deref().and_then(|s| {
        s.lines()
            .find_map(|l| l.strip_prefix("app=\"")?.strip_suffix('"'))
    });
    image.map(|i| vec![i.into()]).unwrap_or_default()
}

/// Every place SolidCraft can be in, the likeliest first. `chosen` is what somebody picked earlier.
fn places(chosen: Option<&Path>) -> Vec<Place> {
    let mut found: Vec<Place> = chosen.and_then(Place::at).into_iter().collect();
    let mut add = |path: PathBuf| {
        if let Some(place) = Place::at(&path)
            && !found.contains(&place)
        {
            found.push(place);
        }
    };
    #[cfg(target_os = "macos")]
    {
        add("/Applications/SolidCraft.app".into());
        if let Some(home) = std::env::home_dir() {
            add(home.join("Applications/SolidCraft.app"));
        }
    }
    #[cfg(windows)]
    {
        use winreg::enums::{
            HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_WOW64_32KEY, KEY_WOW64_64KEY,
        };
        for root in [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE] {
            for view in [KEY_WOW64_64KEY, KEY_WOW64_32KEY] {
                let key = winreg::RegKey::predef(root)
                    .open_subkey_with_flags(r"Software\SolidCraft", KEY_READ | view);
                if let Ok(folder) = key.and_then(|k| k.get_value::<String, _>("InstallDir")) {
                    add(folder.into());
                }
            }
        }
    }
    #[cfg(target_os = "linux")]
    {
        let path = std::env::var_os("PATH").unwrap_or_default();
        std::env::split_paths(&path)
            .filter(|p| p.is_absolute())
            .for_each(|p| add(p.join("solidcraft-cli")));
        add("/usr/bin/solidcraft-cli".into());
        if let Some(home) = std::env::home_dir() {
            add(home.join(".local/bin/solidcraft-cli"));
            let flatpak = Path::new("/usr/bin/flatpak");
            let exports = [
                home.join(".local/share/flatpak/app"),
                "/var/lib/flatpak/app".into(),
            ];
            if flatpak.is_file() && exports.iter().any(|e| e.join(FLATPAK).is_dir()) {
                found.push(Place {
                    program: flatpak.into(),
                    first: vec!["run", "--command=solidcraft-cli", FLATPAK],
                    open: vec![flatpak.into(), "run".into(), FLATPAK.into()],
                    share: Some(home.join(".var/app").join(FLATPAK).join("cache")),
                    ..Place::default()
                });
            }
            let snap = Path::new("/snap/bin/solidcraft.cli");
            if snap.exists() {
                found.push(Place {
                    program: snap.into(),
                    open: vec!["/snap/bin/solidcraft".into()],
                    share: Some(home.join("snap/solidcraft/common")),
                    ..Place::default()
                });
            }
        }
    }
    found
}

/// Where to look: on this computer, or only where the tests say.
#[derive(Clone, Debug, Default)]
pub struct Search {
    /// The file that remembers what somebody picked.
    pub memory: Option<PathBuf>,
    pub only: Option<PathBuf>,
    pub plugins: Option<PathBuf>,
}

impl Search {
    pub fn from_env(memory: Option<PathBuf>) -> Search {
        let var = |name| {
            std::env::var_os(name)
                .filter(|v| !v.is_empty())
                .map(PathBuf::from)
        };
        Search {
            memory,
            only: var("LEARN_SOLIDCRAFT"),
            plugins: var("LEARN_PLUGINS_DIR"),
        }
    }

    /// The SolidCraft to use: the first that is new enough. An old or a broken one only counts when there is no better.
    pub fn run(&self) -> Result<(Option<Place>, State), Trouble> {
        let found = match &self.only {
            Some(only) => Place::at(only).into_iter().collect(),
            None => {
                let chosen = self
                    .memory
                    .as_ref()
                    .and_then(|m| std::fs::read_to_string(m).ok())
                    .map(PathBuf::from);
                places(chosen.as_deref())
            }
        };
        let (mut old, mut broken) = (None, None);
        for mut place in found {
            place.plugins.clone_from(&self.plugins);
            match place.state() {
                Ok(state @ State::TooOld { .. }) => old = old.or(Some((Some(place), state))),
                Ok(state) => return Ok((Some(place), state)),
                Err(trouble) => broken = broken.or(Some(trouble)),
            }
        }
        match (old, broken) {
            (Some(old), _) => Ok(old),
            (None, Some(trouble)) => Err(trouble),
            (None, None) => Ok((None, State::Missing)),
        }
    }

    /// Remembers a picked place, once it has answered like SolidCraft.
    pub fn choose(&mut self, path: &Path) -> Result<(), Trouble> {
        let wrong = |details| Trouble {
            kind: Kind::NotSolidCraft,
            details,
        };
        let place = Place::at(path).ok_or_else(|| wrong(path.display().to_string()))?;
        place.version().map_err(|t| wrong(t.details))?;
        self.only = None;
        if let Some(memory) = &self.memory {
            let saved = memory
                .parent()
                .map_or(Ok(()), std::fs::create_dir_all)
                .and_then(|()| std::fs::write(memory, path.to_string_lossy().as_bytes()));
            if saved.is_ok() {
                return Ok(());
            }
        }
        // It can't be remembered, so it holds until the window closes.
        self.only = Some(path.into());
        Ok(())
    }
}

enum Failed {
    Slow,
    Said(String),
}

impl Failed {
    fn of(self, kind: Kind) -> Trouble {
        match self {
            Failed::Slow => Trouble {
                kind: Kind::TooSlow,
                details: format!("{} s", LIMIT.as_secs()),
            },
            Failed::Said(details) => Trouble { kind, details },
        }
    }
}

/// The one way this app starts another program: never with a console window, and without our AppImage's settings.
fn quiet(program: &Path) -> Command {
    let mut command = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    if std::env::var_os("APPDIR").is_some() {
        for name in [
            "APPDIR",
            "APPIMAGE",
            "ARGV0",
            "OWD",
            "LD_LIBRARY_PATH",
            "APPIMAGE_EXTRACT_AND_RUN",
        ] {
            command.env_remove(name);
        }
    }
    command
}

/// Runs it to its end and gives what it printed, or stops it at the limit.
fn ended(command: &mut Command, limit: Duration) -> Result<String, Failed> {
    let said = |e: std::io::Error| Failed::Said(e.to_string());
    let mut child = command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(said)?;
    let out = collect(child.stdout.take());
    let err = collect(child.stderr.take());
    let status = wait(&mut child, limit)?;
    // A program that it left behind can hold the pipe open. What was said by now is enough.
    let text = |from: std::sync::mpsc::Receiver<Vec<u8>>| {
        let bytes = from
            .recv_timeout(Duration::from_secs(5))
            .unwrap_or_default();
        String::from_utf8_lossy(&bytes).trim().to_string()
    };
    let (out, err) = (text(out), text(err));
    match status.success() {
        true => Ok(out),
        false if err.is_empty() => Err(Failed::Said(if out.is_empty() {
            status.to_string()
        } else {
            out
        })),
        false => Err(Failed::Said(err)),
    }
}

fn collect(from: Option<impl Read + Send + 'static>) -> std::sync::mpsc::Receiver<Vec<u8>> {
    let (send, receive) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let mut bytes = Vec::new();
        if let Some(mut from) = from {
            let _ = from.read_to_end(&mut bytes);
        }
        let _ = send.send(bytes);
    });
    receive
}

fn wait(child: &mut Child, limit: Duration) -> Result<std::process::ExitStatus, Failed> {
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return Ok(status),
            Ok(None) if start.elapsed() < limit => std::thread::sleep(Duration::from_millis(30)),
            Ok(None) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(Failed::Slow);
            }
            Err(e) => return Err(Failed::Said(e.to_string())),
        }
    }
}

/// For the packages' checks: one JSON object in a file.
pub fn write_answer(file: &Path, answer: &Value) -> std::io::Result<()> {
    let mut out = std::fs::File::create(file)?;
    writeln!(out, "{answer}")
}

#[cfg(test)]
mod tests;
