//! How much fuel the listener (the `check` entry) uses, step by step, on replies recorded from real SolidCraft.
//!
//!   node tools/record-replies.mjs                      writes test/replies/<lesson>.json.gz
//!   cargo run --release --manifest-path plugin/fuel/Cargo.toml -- plugin/learn/learn.wasm
//!       [--max 900000]   exit with 1 when a run uses more, or fails
//!       [--limit 1000000]   the fuel each run gets, as the released app gives it
//!       [--all]   every step in the table, not only the costly ones
//!       [--before old.wasm]   another version of the module, step by step beside this one
//!       [--next]   the module is the next build's: a window with a camera, and steps that go on by themselves
//!       [--replies test/replies] [--lessons content/lessons]
//!
//! Each step with a check runs twice: on the design as the step finds it (not done yet, and the learner has pressed
//! Next, so the page has the most to say), and on the design after the demo (done). A run is a fresh instance, as in
//! the app, and the calls to the app answer from the recording.
//!
//! With --next, opening the panel is measured, too: a long page, twenty learners and a search, read back from storage.

use std::{collections::BTreeMap, env, fs, io::Read, path::Path, process::ExitCode};

use serde_json::{Map, Value, json};
use wasmtime::component::{Component, Linker, Val};
use wasmtime::{Config, Engine, Store};

const PACKAGE: &str = "craft:plugin";
const VERSION: &str = "0.2.0";
const DESIGN: &str = "d1";

type Replies = BTreeMap<String, String>;

/// What one run asks the app, and what the app keeps of it.
struct App {
    limit: u64,
    /// Whether there is a window, with a camera.
    window: bool,
    /// The plugin's own storage: a name, and JSON.
    stored: Replies,
    replies: Replies,
    /// Each call to the app, with the fuel used until then.
    calls: Vec<(Call, u64)>,
    page: Vec<String>,
    /// A command the recording has no reply for.
    unknown: Option<String>,
}

#[derive(Clone, Copy, PartialEq)]
enum Call {
    /// A command that reads the design.
    Run,
    /// How much fuel is left.
    Usage,
    /// The page is written.
    Page,
    Other,
}

#[derive(Default, Clone, Copy)]
struct Spent {
    all: u64,
    /// Until the first command: starting up, and reading where the learner is.
    state: u64,
    /// Reading what the commands replied. A plugin that never asks for its fuel shows its judging here, too.
    reading: u64,
    /// The check, the words and the page.
    judging: u64,
}

struct Outcome {
    spent: Spent,
    page: Vec<String>,
    failed: Option<String>,
}

fn text(s: impl Into<String>) -> Val {
    Val::String(s.into())
}

fn ok(value: Option<Val>) -> Val {
    Val::Result(Ok(value.map(Box::new)))
}

fn as_text(v: &Val) -> &str {
    if let Val::String(s) = v { s } else { "" }
}

/// The lines in a `set-data` call: the text of each row.
fn lines(updates: &Val) -> Vec<String> {
    let Val::List(rows) = updates else { return Vec::new() };
    rows.iter()
        .filter_map(|row| {
            let Val::Record(fields) = row else { return None };
            match fields.iter().find(|(name, _)| name == "value") {
                Some((_, Val::Variant(kind, Some(value)))) if kind == "text" => Some(as_text(value).to_string()),
                _ => None,
            }
        })
        .collect()
}

/// Notes the call and returns the fuel used so far.
fn note(store: &mut wasmtime::StoreContextMut<App>, call: Call) -> wasmtime::Result<u64> {
    let used = store.data().limit.saturating_sub(store.get_fuel()?);
    store.data_mut().calls.push((call, used));
    Ok(used)
}

fn linker(engine: &Engine, component: &Component) -> wasmtime::Result<Linker<App>> {
    let mut linker = Linker::new(engine);
    let named = |interface: &str| format!("{PACKAGE}/{interface}@{VERSION}");

    linker.instance(&named("commands"))?.func_new("run", |mut store, _, args, results| {
        note(&mut store, Call::Run)?;
        let command = as_text(&args[0]).to_string();
        // Parsed and written again, the keys are in order, as in the recording.
        let params: Value = serde_json::from_str(as_text(&args[1])).unwrap_or(Value::Null);
        let key = format!("{command} {params}");
        let reply = store.data().replies.get(&key).cloned();
        results[0] = match reply {
            Some(reply) => ok(Some(text(reply))),
            // The window's camera is not in a recording: there is no window. The next build gets a made-up one.
            None if command == "view.camera" && store.data().window => ok(Some(text(window().to_string()))),
            None => {
                if command != "view.camera" {
                    store.data_mut().unknown.get_or_insert(key);
                }
                let failure = Val::Record(vec![("command".into(), text(command)), ("reason".into(), text("not recorded"))]);
                Val::Result(Err(Some(Box::new(Val::Variant("command-failed".into(), Some(Box::new(failure)))))))
            }
        };
        Ok(())
    })?;

    linker.instance(&named("user-storage"))?.func_new("get", |mut store, _, args, results| {
        note(&mut store, Call::Other)?;
        let kept = store.data().stored.get(as_text(&args[0])).map(|value| Box::new(text(value.clone())));
        results[0] = ok(Some(Val::Option(kept)));
        Ok(())
    })?;

    linker.instance(&named("design-state"))?.func_new("get-token", |mut store, _, _, results| {
        note(&mut store, Call::Other)?;
        results[0] = ok(Some(text(token("2").to_string())));
        Ok(())
    })?;

    linker.instance(&named("clock"))?.func_new("now", |mut store, _, _, results| {
        note(&mut store, Call::Other)?;
        results[0] = Val::U64(1_800_000_000);
        Ok(())
    })?;

    linker.instance(&named("control"))?.func_new("usage", |mut store, _, _, results| {
        let used = note(&mut store, Call::Usage)?;
        let limit = store.data().limit;
        let fields = [("fuel-used", used), ("fuel-limit", limit), ("host-calls-used", 0), ("host-calls-limit", 1_000), ("elapsed-ms", 0), ("deadline-ms", 1_000)];
        results[0] = Val::Record(fields.into_iter().map(|(name, n)| (name.to_string(), Val::U64(n))).collect());
        Ok(())
    })?;

    // The release build's panel, and the next build's.
    for ui in ["ui-v2", "ui-v3"] {
        linker.instance(&named(ui))?.func_new("set-data", |mut store, _, args, results| {
            note(&mut store, Call::Page)?;
            store.data_mut().page = lines(&args[1]);
            results[0] = ok(None);
            Ok(())
        })?;
    }
    linker.define_unknown_imports_as_traps(component)?;
    Ok(linker)
}

fn token(revision: &str) -> Value {
    json!({"document_id": DESIGN, "revision": revision})
}

/// What `view.camera` answers: looking from the corner a design opens with, and no tool running.
fn window() -> Value {
    json!({
        "camera": {"yaw": -0.785, "pitch": 0.615, "distance": 200.0, "target": [0.0, 0.0, 0.0]},
        "window": {"navigator": "cube", "theme": "dark", "tool": null, "pointer": "mouse"},
    })
}

/// A version of the plugin, ready to run.
struct Module {
    engine: Engine,
    component: Component,
    linker: Linker<App>,
}

fn module(engine: &Engine, file: &str) -> Result<Module, String> {
    let told = |e: wasmtime::Error| format!("{file}: {e:?}");
    let component = Component::from_file(engine, file).map_err(told)?;
    let linker = linker(engine, &component).map_err(told)?;
    Ok(Module { engine: engine.clone(), component, linker })
}

/// One run of the re-check, with the learner at `now`.
fn check(module: &Module, options: &Options, now: &Value, replies: &Replies) -> wasmtime::Result<Outcome> {
    run(module, options, "check", Replies::from([("now".into(), now.to_string())]), replies)
}

/// One run of an entry the app gives little fuel.
fn run(module: &Module, options: &Options, entry: &str, stored: Replies, replies: &Replies) -> wasmtime::Result<Outcome> {
    let Module { engine, component, linker } = module;
    let limit = options.limit;
    let app = App { limit, window: options.next, stored, replies: replies.clone(), calls: Vec::new(), page: Vec::new(), unknown: None };
    let mut store = Store::new(engine, app);
    store.set_fuel(limit)?;
    let mut results = [Val::Bool(false)];
    let ran = (|| {
        let instance = linker.instantiate(&mut store, component)?;
        let exports = instance.get_export_index(&mut store, None, &format!("{PACKAGE}/entry@{VERSION}"));
        let execute = exports.and_then(|exports| instance.get_export_index(&mut store, Some(&exports), "execute"));
        let execute = execute.and_then(|execute| instance.get_func(&mut store, &execute)).ok_or_else(|| wasmtime::Error::msg("the module has no entry to run"))?;
        execute.call(&mut store, &[text(entry), text("{}")], &mut results)
    })();
    let all = limit.saturating_sub(store.get_fuel()?);
    let app = store.into_data();
    let failed = match (ran, &results[0]) {
        (Err(e), _) => Some(format!("{e:#}").replace('\n', " ")),
        (Ok(()), Val::Result(Ok(_))) => None,
        (Ok(()), other) => Some(format!("{other:?}")),
    };
    let failed = app.unknown.map(|key| format!("no reply recorded for {key}")).or(failed);
    Ok(Outcome { spent: spent(&app.calls, all), page: app.page, failed })
}

/// Splits what a run used by what it was doing between its calls.
fn spent(calls: &[(Call, u64)], all: u64) -> Spent {
    let mut out = Spent { all, ..Spent::default() };
    let (mut before, mut ran, mut asked) = (0, false, false);
    // The end of the run closes the last stretch.
    for (i, (call, at)) in calls.iter().copied().chain([(Call::Other, all)]).enumerate() {
        let used = at - before;
        // The last question comes right before the page is written, after the judging.
        let of_reader = call == Call::Usage && calls.get(i + 1).is_none_or(|next| next.0 != Call::Page);
        if !ran {
            out.state += used;
        } else if of_reader || !asked && call != Call::Usage {
            out.reading += used;
        } else {
            out.judging += used;
        }
        match call {
            Call::Run => (ran, asked) = (true, false),
            Call::Usage | Call::Page | Call::Other => asked |= ran && call != Call::Other,
        }
        before = at;
    }
    out
}

fn recording(file: &Path) -> Result<Value, String> {
    let mut json = String::new();
    let packed = fs::File::open(file).map_err(|e| format!("{}: {e}", file.display()))?;
    flate2::read::GzDecoder::new(packed).read_to_string(&mut json).map_err(|e| format!("{}: {e}", file.display()))?;
    serde_json::from_str(&json).map_err(|e| format!("{}: {e}", file.display()))
}

fn replies(v: &Value) -> Replies {
    v.as_object().into_iter().flatten().map(|(key, reply)| (key.clone(), reply.to_string())).collect()
}

/// A recorded reply of `document.inspect` with everything in it.
fn whole_design(replies: &Replies) -> Value {
    let key = format!("document.inspect {}", json!({"measure": true, "bodies": true, "timeline": "summary", "sketch_counts": true}));
    replies.get(&key).and_then(|r| serde_json::from_str(r).ok()).unwrap_or(Value::Null)
}

/// What the step tells the learner to do; a step may list it line by line.
fn task(step: &Value) -> String {
    let listed = || step["do"].as_array().into_iter().flatten().filter_map(|l| l["text"].as_str()).collect::<Vec<_>>().join(" ");
    step["task"].as_str().map_or_else(listed, str::to_string)
}

/// Where the learner is, as a press on a button leaves it for the listener.
fn now(lesson: &Value, index: usize, before: &Replies, next: bool) -> Value {
    let step = &lesson["steps"][index];
    let design = whole_design(before);
    let volume: f64 = design["bodies"].as_array().into_iter().flatten().filter_map(|b| b["volume_mm3"].as_f64()).sum();
    let mut check = step["check"].clone();
    if check["kind"] == "sketch_moved" {
        check["from"] = json!([]);
    }
    if check["kind"] == "camera_moved" {
        check["from"] = window()["camera"].clone();
    }
    let mut all = json!({
        "mode": "try", "lesson": lesson["id"], "design": DESIGN, "step": index, "reached": index as i64 - 1, "check": check, "base_volume": volume,
        "had": design["timeline"].as_array().map_or(0, Vec::len), "looked": true, "stood": [],
        // Of another moment, so the step is judged again.
        "seen": {"token": token("1"), "sketch": null, "marker": 0},
        "drawing": if design["active_sketch"].is_null() { Value::Null } else { json!(design["sketches"].as_array().map_or(0, Vec::len)) },
        "page": [[lesson["title"], task(step)], step["hints"].as_array().and_then(|h| h.first()).into_iter().collect::<Vec<_>>()],
    });
    if next {
        // It writes one line and the list of things to do, not the whole page.
        for (key, value) in [("auto", json!(true)), ("device", json!("mouse")), ("lines", step["do"].clone()), ("slow", step["slow"].clone()), ("page", Value::Null), ("began", began(&design))] {
            all[key] = value;
        }
    }
    Value::Object(all.as_object().into_iter().flatten().filter(|(_, v)| !v.is_null()).map(|(k, v)| (k.clone(), v.clone())).collect::<Map<_, _>>())
}

/// The design as the step began, for Start over: the short look at it, and a token of another moment, so that both the
/// comparison and the other words for the button are paid for.
fn began(design: &Value) -> Value {
    let sketches: Vec<Value> = design["sketches"].as_array().into_iter().flatten().map(|s| json!([s["id"], s["curves"]])).collect();
    json!({"token": token("1"), "light": {"open": design["active_sketch"], "marker": design["marker"], "sketches": sketches}})
}

/// What a panel that opens in the lesson's own design reads back: the longest page of any step, every lesson in the
/// list, as many learners as there can be, and a search that found all it may show.
fn stored_page(lessons: &[Value]) -> Replies {
    let steps = || lessons.iter().flat_map(|l| l["steps"].as_array().into_iter().flatten());
    let words = |step: &Value| format!("{} {} {}", step["narration"].as_str().unwrap_or_default(), task(step), step["why"].as_str().unwrap_or_default());
    let longest = steps().map(words).max_by_key(String::len).unwrap_or_default();
    let line = |path: String, text: &str| format!("{path}\tT\t{}\n", text.replace(['\t', '\n', '\r'], " "));
    let titles = || lessons.iter().map(|l| (l["number"].as_u64().unwrap_or(0), l["title"].as_str().unwrap_or_default()));

    let mut page = line("/para/00".into(), &longest);
    for flag in ["/can_back", "/can_why", "/can_again", "/can_show", "/can_hint", "/can_remove", "/watching", "/doing", "/log_on", "/log_off"] {
        page += &format!("{flag}\tF\t1\n");
    }
    titles().for_each(|(n, title)| page += &line(format!("/lessons/{n:02}/label"), &format!("{n}. {title}  ✓")));
    (0..20).for_each(|n| page += &line(format!("/learners/{n}/label"), &format!("   Learner number {n}")));

    let mut find = line("/find/words".into(), &"w".repeat(60)) + &line("/find/topic".into(), "All topics");
    titles().take(8).enumerate().for_each(|(i, (n, title))| find += &line(format!("/lessons/r{i:02}-{n:02}/label"), &format!("{n}. {title}  ✓ · 10 min")));

    let back = json!({"lesson": lessons.first().map_or(Value::Null, |l| l["id"].clone()), "design": DESIGN});
    Replies::from([("back".into(), back.to_string()), ("here".into(), Value::from(page).to_string()), ("find".into(), Value::from(find).to_string())])
}

struct Measured {
    rows: Vec<Row>,
    /// The panel opening. The release build's app has no such moment.
    opening: Option<Outcome>,
}

struct Row {
    lesson: u64,
    step: String,
    /// Not done yet, and done.
    runs: [Outcome; 2],
    /// The same with the other version, when there is one.
    earlier: Option<[Outcome; 2]>,
}

struct Options {
    module: String,
    before: Option<String>,
    next: bool,
    replies: String,
    lessons: String,
    limit: u64,
    max: Option<u64>,
    all: bool,
}

fn options() -> Result<Options, String> {
    let mut out = Options { module: String::new(), before: None, next: false, replies: "test/replies".into(), lessons: "content/lessons".into(), limit: 1_000_000, max: None, all: false };
    let mut args = env::args().skip(1);
    while let Some(arg) = args.next() {
        let mut value = || args.next().ok_or_else(|| format!("{arg} needs a value"));
        let number = |s: String| s.replace('_', "").parse::<u64>().map_err(|_| format!("{s} is no number"));
        match arg.as_str() {
            "--replies" => out.replies = value()?,
            "--lessons" => out.lessons = value()?,
            "--limit" => out.limit = number(value()?)?,
            "--max" => out.max = Some(number(value()?)?),
            "--all" => out.all = true,
            "--next" => out.next = true,
            "--before" => out.before = Some(value()?),
            _ if arg.starts_with('-') => return Err(format!("no option {arg}")),
            _ => out.module = arg,
        }
    }
    if out.module.is_empty() { Err("usage: learn-fuel <learn.wasm> [--max N] [--limit N] [--all] [--next] [--before OLD.wasm] [--replies DIR] [--lessons DIR]".into()) } else { Ok(out) }
}

/// Every step with a check, of every recorded lesson, and the panel opening.
fn measure(options: &Options) -> Result<Measured, String> {
    let told = |e: wasmtime::Error| format!("{e:?}");
    let mut config = Config::new();
    config.consume_fuel(true);
    let engine = Engine::new(&config).map_err(told)?;
    let current = module(&engine, &options.module)?;
    let other = options.before.as_deref().map(|file| module(&engine, file)).transpose()?;

    let mut lessons = Vec::new();
    for file in fs::read_dir(&options.lessons).map_err(|e| format!("{}: {e}", options.lessons))?.flatten() {
        if file.path().extension().is_some_and(|x| x == "json") {
            let lesson: Value = serde_json::from_str(&fs::read_to_string(file.path()).map_err(|e| e.to_string())?).map_err(|e| format!("{}: {e}", file.path().display()))?;
            lessons.push(lesson);
        }
    }
    lessons.sort_by_key(|l| l["number"].as_u64());

    let opening = options.next.then(|| run(&current, options, "shown", stored_page(&lessons), &Replies::new()).map_err(told)).transpose()?;
    let mut rows = Vec::new();
    for lesson in &lessons {
        let file = Path::new(&options.replies).join(format!("{}.json.gz", lesson["id"].as_str().unwrap_or_default()));
        if !file.exists() {
            continue;
        }
        let recorded = recording(&file)?;
        let mut before = replies(&recorded["start"]);
        for (index, step) in lesson["steps"].as_array().into_iter().flatten().enumerate() {
            let name = step["id"].as_str().unwrap_or_default();
            let after = recorded["steps"].as_array().into_iter().flatten().find(|s| s["id"] == name).map(|s| replies(&s["replies"]));
            let Some(after) = after else { return Err(format!("{} has no step {name}: record it again", file.display())) };
            if step["check"].is_object() {
                let now = now(lesson, index, &before, options.next);
                let run = |module: &Module| -> Result<[Outcome; 2], String> {
                    let run = |replies: &Replies| check(module, options, &now, replies).map_err(told);
                    Ok([run(&before)?, run(&after)?])
                };
                rows.push(Row { lesson: lesson["number"].as_u64().unwrap_or(0), step: name.into(), runs: run(&current)?, earlier: other.as_ref().map(run).transpose()? });
            }
            before = after;
        }
    }
    if rows.is_empty() { Err(format!("nothing recorded in {}: run node tools/record-replies.mjs", options.replies)) } else { Ok(Measured { rows, opening }) }
}

/// 1234567 as 1,234,567.
fn thousands(n: u64) -> String {
    let digits = n.to_string();
    digits.char_indices().flat_map(|(i, c)| (i > 0 && (digits.len() - i) % 3 == 0).then_some(',').into_iter().chain([c])).collect()
}

/// Whether the page says the step is done.
fn told_done(run: &Outcome) -> bool {
    run.page.iter().any(|l| l.starts_with("✓ Done"))
}

/// Fuel, and what came of it.
fn shown(run: &Outcome) -> String {
    let end = if run.failed.is_some() { ", failed" } else if told_done(run) { ", told done" } else { "" };
    format!("{}{end}", thousands(run.spent.all))
}

/// Both versions side by side, and whether this one still tells every step done that the other did.
fn compare(rows: &[Row], options: &Options) -> bool {
    println!("| Lesson | Step | The design | Fuel before | Fuel now |");
    println!("|---|---|---|---|---|");
    let mut lost = Vec::new();
    let (mut failed, mut done) = ([0, 0], [0, 0]);
    for row in rows {
        let Some(earlier) = &row.earlier else { continue };
        for ((when, old), new) in ["before", "after"].iter().zip(earlier).zip(&row.runs) {
            for (i, run) in [old, new].into_iter().enumerate() {
                failed[i] += usize::from(run.failed.is_some());
                done[i] += usize::from(*when == "after" && told_done(run));
            }
            // Of a step not done yet as well: both must say the same of the same design.
            if told_done(old) && !told_done(new) {
                lost.push(format!("lesson {} {}", row.lesson, row.step));
            }
            if options.all || shown(old) != shown(new) {
                println!("| {} | {} | {when} | {} | {} |", row.lesson, row.step, shown(old), shown(new));
            }
        }
    }
    println!("\nruns that failed: {} before, {} now", failed[0], failed[1]);
    println!("steps told done without Next: {} before, {} now, of {}", done[0], done[1], rows.len());
    if !lost.is_empty() {
        println!("told done before, but not now: {}", lost.join(", "));
    }
    println!();
    lost.is_empty()
}

/// Whether the panel opened, and within the fuel it may use.
fn opened(opening: &Outcome, options: &Options) -> bool {
    println!("opening the panel, with a search in it: {}", shown(opening));
    if let Some(why) = &opening.failed {
        println!("{why}");
    }
    if opening.failed.is_none() && opening.page.is_empty() {
        println!("it wrote no page");
    }
    options.max.is_none_or(|max| opening.failed.is_none() && !opening.page.is_empty() && opening.spent.all <= max)
}

fn report(rows: &[Row], options: &Options) -> bool {
    let runs = || rows.iter().flat_map(|r| &r.runs);
    let costly = options.max.unwrap_or(options.limit / 2);
    println!("| Lesson | Step | The design | Fuel | State | Reading | Judging and page | |");
    println!("|---|---|---|---|---|---|---|---|");
    for row in rows {
        for (when, run) in ["before", "after"].iter().zip(&row.runs) {
            if options.all || run.failed.is_some() || run.spent.all > costly {
                let s = run.spent;
                let end = match &run.failed {
                    Some(why) => why.replace('|', "/"),
                    None if told_done(run) => "told done".into(),
                    None => String::new(),
                };
                println!("| {} | {} | {when} | {} | {} | {} | {} | {end} |", row.lesson, row.step, thousands(s.all), thousands(s.state), thousands(s.reading), thousands(s.judging));
            }
        }
    }
    let count = runs().count() as u64;
    let mean = |part: fn(&Spent) -> u64| thousands(runs().map(|r| part(&r.spent)).sum::<u64>() / count);
    let failed = runs().filter(|r| r.failed.is_some()).count();
    println!("\n{} steps, {count} runs of {} fuel each: {failed} failed", rows.len(), thousands(options.limit));
    println!("the most any run used: {}", thousands(runs().map(|r| r.spent.all).max().unwrap_or(0)));
    println!("the mean: {} (state {}, reading {}, judging and page {})", mean(|s| s.all), mean(|s| s.state), mean(|s| s.reading), mean(|s| s.judging));
    println!("the most for judging and the page: {}", thousands(runs().map(|r| r.spent.judging).max().unwrap_or(0)));
    // The rest wait for Next: the check needs a window or an edit command, or the design was too long to read.
    println!("steps told done without Next: {} of {}", rows.iter().filter(|r| told_done(&r.runs[1])).count(), rows.len());
    let over = options.max.map_or(0, |max| runs().filter(|r| r.spent.all > max).count());
    if let Some(max) = options.max {
        println!("over {}: {over}", thousands(max));
    }
    options.max.is_none() || (over == 0 && failed == 0)
}

fn main() -> ExitCode {
    let measured = options().and_then(|options| measure(&options).map(|Measured { rows, opening }| {
        let kept = options.before.is_none() || compare(&rows, &options);
        let stayed = report(&rows, &options);
        let open = opening.is_none_or(|opening| opened(&opening, &options));
        stayed && kept && open
    }));
    match measured {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::FAILURE,
        Err(why) => {
            eprintln!("✗ {why}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fuel_is_split_by_what_the_run_was_doing() {
        use Call::{Other, Page, Run, Usage};
        // The state, two replies read with a question at the end of each, a question before the page, and the page.
        let calls = [(Other, 10), (Run, 30), (Usage, 100), (Run, 110), (Usage, 400), (Usage, 450), (Page, 460)];
        let s = spent(&calls, 465);
        assert_eq!((s.state, s.reading, s.judging, s.all), (30, 360, 75, 465));
        // Never asks: reading and judging can't be told apart.
        let s = spent(&[(Other, 10), (Run, 30), (Page, 460)], 465);
        assert_eq!((s.state, s.reading, s.judging), (30, 430, 5));
    }

    fn outcome(all: u64, line: &str, failed: Option<&str>) -> Outcome {
        Outcome { spent: Spent { all, ..Spent::default() }, page: vec!["A title".into(), line.into()], failed: failed.map(str::to_string) }
    }

    #[test]
    fn a_step_no_longer_told_done_fails_the_comparison() {
        let done = |all| outcome(all, "✓ Done. Press Next.", None);
        let quiet = |all| outcome(all, "", None);
        let row = |earlier, runs| Row { lesson: 1, step: "s".into(), runs, earlier: Some(earlier) };
        let options = Options { module: String::new(), before: Some("old".into()), next: false, replies: String::new(), lessons: String::new(), limit: 1_000, max: None, all: true };
        assert!(compare(&[row([quiet(5), done(9)], [quiet(3), done(4)])], &options));
        assert!(compare(&[row([quiet(5), outcome(1_000, "", Some("all fuel consumed"))], [quiet(3), done(4)])], &options), "more told than before is no loss");
        assert!(!compare(&[row([quiet(5), done(9)], [quiet(3), quiet(4)])], &options));
        assert_eq!(shown(&done(1_234)), "1,234, told done");
        assert_eq!(shown(&outcome(1_000, "", Some("x"))), "1,000, failed");
        // A thing to do that is ticked off is not the step.
        assert!(!told_done(&outcome(1, "✓ Click the dot.", None)));
    }

    #[test]
    fn the_panel_opens_with_a_long_page_and_a_search() {
        let lessons = [
            json!({"id": "a", "number": 1, "title": "One", "steps": [{"id": "s", "narration": "Short."}]}),
            json!({"id": "b", "number": 2, "title": "Two", "steps": [{"id": "t", "narration": "Much\tlonger than that.", "do": [{"text": "Click it."}]}]}),
        ];
        let stored = stored_page(&lessons);
        let lines = |key: &str| serde_json::from_str::<String>(&stored[key]).unwrap();
        let page = lines("here");
        assert!(page.starts_with("/para/00\tT\tMuch longer than that. Click it."), "{page}");
        assert!(page.contains("\n/lessons/02/label\tT\t2. Two  ✓\n") && page.contains("\n/can_again\tF\t1\n"));
        assert_eq!(page.matches("/learners/").count(), 20);
        assert!(lines("find").contains("\n/lessons/r01-02/label\tT\t"));
        // Every line has its three parts, or the plugin would leave it out.
        assert!((page + &lines("find")).lines().all(|l| l.split('\t').count() == 3));
        assert_eq!(serde_json::from_str::<Value>(&stored["back"]).unwrap(), json!({"lesson": "a", "design": DESIGN}));
    }

    #[test]
    fn an_opening_that_fails_or_costs_too_much_fails_the_report() {
        let options = |max| Options { module: String::new(), before: None, next: true, replies: String::new(), lessons: String::new(), limit: 1_000, max, all: false };
        assert!(opened(&outcome(500, "A line", None), &options(Some(900))));
        assert!(!opened(&outcome(901, "A line", None), &options(Some(900))));
        assert!(!opened(&outcome(500, "", Some("all fuel consumed")), &options(Some(900))));
        assert!(!opened(&Outcome { page: Vec::new(), ..outcome(500, "", None) }, &options(Some(900))), "nothing written");
        assert!(opened(&outcome(1_000, "", Some("all fuel consumed")), &options(None)), "without a limit it only tells");
    }

    #[test]
    fn where_the_learner_is_fits_the_build() {
        let lesson = json!({"id": "a", "title": "T", "steps": [{"id": "s", "do": [{"text": "One."}, {"text": "Two."}], "hints": ["H"], "check": {"kind": "sketch_moved"}}]});
        let design = json!({"active_sketch": 4, "sketches": [{"id": 4}], "timeline": [{"id": 4}], "bodies": [{"volume_mm3": 2.5}, {"volume_mm3": 1.5}]});
        let key = r#"document.inspect {"bodies":true,"measure":true,"sketch_counts":true,"timeline":"summary"}"#;
        let before = Replies::from([(key.to_string(), design.to_string())]);
        let release = now(&lesson, 0, &before, false);
        assert_eq!((&release["reached"], &release["base_volume"], &release["had"], &release["drawing"]), (&json!(-1), &json!(4.0), &json!(1), &json!(1)));
        assert_eq!(release["page"], json!([["T", "One. Two."], ["H"]]));
        assert_eq!(release["check"]["from"], json!([]));
        assert!(release.get("auto").is_none());
        let next = now(&lesson, 0, &before, true);
        assert_eq!((&next["auto"], &next["lines"][1]["text"]), (&json!(true), &json!("Two.")));
        assert!(next.get("page").is_none() && next.get("slow").is_none());
    }

    #[test]
    fn long_numbers_are_readable() {
        assert_eq!(["7", "900,000", "1,234,567"], [7, 900_000, 1_234_567].map(thousands).each_ref().map(String::as_str));
    }
}
