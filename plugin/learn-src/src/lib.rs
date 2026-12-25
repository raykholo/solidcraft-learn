//! The Learn plugin: plays the course in a docked panel inside SolidCraft.
//!
//! The course is data (content/, bundled at build time by build.rs); this file holds no lesson
//! text. Watch mode runs each step's demo commands; Your-turn mode shows the task and a listener
//! on `design.changed` checks the live design with the step's check (checks.rs).
//! Every run starts fresh, so where the learner is lives in user storage under `state`.

#[cfg(not(feature = "next"))]
wit_bindgen::generate!({ path: "wit", world: "panel-plugin-v2", generate_all });
#[cfg(feature = "next")]
wit_bindgen::generate!({ path: "wit", world: "learn-next", generate_all });

mod checks;
#[cfg(feature = "next")]
mod log;
#[cfg(feature = "next")]
mod controls;
mod progress;
mod shape;
mod slim;

use craft::plugin::types::{Datum, FieldFailure, PluginError, Value as Cell};
#[cfg(not(feature = "next"))]
use craft::plugin::ui_v2::{self as ui, BindableBool, ButtonSpec, Declarations, DockZone, Field, FieldKind, FormSpec, Layout, ListSpec, Node, PanelSpec, Tab, UiEvent, Widget};
#[cfg(not(feature = "next"))]
use exports::craft::plugin::ui_provider_v2 as ui_provider;
// The next build draws the Lesson tab with the app's own controls (ui-controls@0.1): headings,
// paragraphs and pictures instead of list rows.
#[cfg(feature = "next")]
use craft::plugin::ui_v3::{self as ui, BindableBool, ButtonSpec, Declarations, DockZone, Field, FieldKind, FormSpec, Layout, ListSpec, Node, PanelSpec, Tab, UiEvent, Widget};
#[cfg(feature = "next")]
use exports::craft::plugin::ui_provider_v3 as ui_provider;
#[cfg(feature = "next")]
use craft::plugin::files;
use craft::plugin::{clock, commands, design_state, user_storage};
use serde_json::{Value, json};

const COURSE: &str = include_str!(concat!(env!("OUT_DIR"), "/course.json"));
const PANEL: &str = "learn";
/// Over the two buttons for how to take a lesson; the one that is on is gray.
const HOW: &str = "How do you want to learn?";
/// Above the list of lessons: picking one there says nothing by itself.
#[cfg(feature = "next")]
const PICK: &str = "Click a lesson, then the Lesson tab.";
/// The release build's host lets a panel fill in only after a press.
#[cfg(not(feature = "next"))]
const PICK: &str = "Click a lesson, then the Lesson tab. Nothing here yet? Press Start / Next there first.";
#[cfg(feature = "next")]
const WHO: &str = "Pick a name to switch learners. Each person has their own progress on this computer. Export and Import take it to another one, through a folder you choose.";
#[cfg(not(feature = "next"))]
const WHO: &str = "Pick a name to switch learners. Each person keeps their own progress on this computer. New versions: click the gear at the top, then Plugins. When there is one, the card for SolidCraft Learn has an Update button. Your progress stays.";
#[cfg(feature = "next")]
const EXPORT_FILE: &str = "solidcraft-learn-progress.json";

struct Plugin;

/// Whether a Progress folder is chosen, by `plugin.own_grants`. When the host can't tell, we go ahead and try.
#[cfg(feature = "next")]
fn folder_chosen(reply: &Value) -> bool {
    reply["grants"]["folders"].as_array().is_none_or(|all| all.iter().any(|f| f["name"] == "progress"))
}

/// What Export and Import say first when no folder is chosen. A second press makes SolidCraft ask for it.
#[cfg(feature = "next")]
fn folder_first(entry: &str) -> String {
    let button = if entry == "export" { "Export" } else { "Import" };
    format!("No Progress folder is chosen yet. Press {button} again, then choose one. If no window opens for that, choose it in File > Settings > Plugins, under SolidCraft Learn.")
}

fn invalid(field: &str, reason: impl ToString) -> PluginError {
    PluginError::InvalidInput(FieldFailure { field: field.into(), reason: reason.to_string() })
}

/// What a read entry may run: the commands SolidCraft itself marks as reads (0.68.0 to 0.69.1). It refuses any other
/// there, even one that only reads, like config.table and assembly.mass_properties, and the learner saw that error.
const READS: [&str; 9] =
    ["document.inspect", "sketch.inspect", "timeline.inspect", "parameters.list", "component.list", "joint.list", "inspect.holes", "explode.list", "view.camera"];

fn run(command: &str, params: &Value) -> Result<Value, PluginError> {
    if READ_ENTRY.load(std::sync::atomic::Ordering::Relaxed) && !READS.contains(&command) {
        // Not judged here, then: Next (an edit) judges the step.
        READ.fetch_max(READABLE + 1, std::sync::atomic::Ordering::Relaxed);
        return Ok(Value::Null);
    }
    let reply = commands::run(command, &params.to_string())?;
    if too_long(reply.len()) {
        return Ok(Value::Null);
    }
    let read = if command == "document.inspect" { slim::design(&reply) } else { serde_json::from_str(&reply) };
    read.map_err(|e| invalid(command, e))
}

/// `sketch.inspect`, without the parts no check reads.
fn read_sketch(id: &Value, places: bool) -> Result<Value, PluginError> {
    let reply = commands::run("sketch.inspect", &json!({"sketch": id}).to_string())?;
    // Most of it is skipped, at about half the cost.
    if too_long(reply.len() / 2) {
        return Ok(Value::Null);
    }
    slim::sketch(&reply, places).map_err(|e| invalid("sketch.inspect", e))
}

/// How much of the design's replies a read entry can afford to read: its fuel is fixed, and running out shows the
/// learner an error. Past it the step can't be judged there, and Next, which has far more, judges it.
const READABLE: usize = 5_000;

/// Bytes a read entry has read so far.
static READ: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);

fn too_long(bytes: usize) -> bool {
    use std::sync::atomic::Ordering::Relaxed;
    READ_ENTRY.load(Relaxed) && READ.fetch_add(bytes, Relaxed) + bytes > READABLE
}

/// Whether something could not be read, so what was read says nothing.
fn unread() -> bool {
    READ.load(std::sync::atomic::Ordering::Relaxed) > READABLE
}

// Future host interfaces stay here until their contracts are available.
mod host {
    use super::*;

    /// The window's camera, and in `window` what else the window shows: its view control, its theme, and the tool
    /// that is running, with how many clicks it has. None in the release build, which can't ask.
    pub fn camera_read() -> Option<Value> {
        #[cfg(feature = "next")]
        {
            run("view.camera", &json!({})).ok().filter(|c| c["camera"].is_object())
        }
        #[cfg(not(feature = "next"))]
        {
            None
        }
    }

    pub fn camera_relative_move(movement: &Value) {
        #[cfg(feature = "next")]
        {
            // next: camera relative move
            camera_relative_move_fallback(movement)
        }
        #[cfg(not(feature = "next"))]
        {
            camera_relative_move_fallback(movement)
        }
    }

    fn camera_relative_move_fallback(movement: &Value) {
        let _ = movement;
    }

    /// Runs a read entry of ours once, after `ms`, while the panel is open.
    pub fn later(ms: u64, entry: &str) {
        #[cfg(feature = "next")]
        {
            // Without it the learner only misses a word of help.
            let _ = craft::plugin::timer::after(ms, entry);
        }
        #[cfg(not(feature = "next"))]
        {
            let _ = (ms, entry);
        }
    }

    pub fn highlight(points_at: &Value) {
        #[cfg(feature = "next")]
        {
            // next: UI highlight (points_at)
            highlight_fallback(points_at)
        }
        #[cfg(not(feature = "next"))]
        {
            highlight_fallback(points_at)
        }
    }

    fn highlight_fallback(points_at: &Value) {
        let _ = points_at;
    }

    /// Asks the host to undo the newest step once this run succeeds, which it does only if this
    /// plugin made that step (capability undo-own@0.1). False where the host has no such command.
    pub const UNDO_OWN: bool = cfg!(feature = "next");

    pub fn undo_own() -> bool {
        #[cfg(feature = "next")]
        {
            run("plugin.undo_own", &json!({})).is_ok_and(|r| r["requested"] == true)
        }
        #[cfg(not(feature = "next"))]
        {
            false
        }
    }

    pub fn fresh_design() -> Result<bool, PluginError> {
        #[cfg(feature = "next")]
        {
            // next: new design
            fresh_design_fallback()
        }
        #[cfg(not(feature = "next"))]
        {
            fresh_design_fallback()
        }
    }

    fn fresh_design_fallback() -> Result<bool, PluginError> {
        design_is_empty()
    }

    /// The whole panel, from a button press: its data, and in the next build the Lesson tab's
    /// controls (with the welcome picture or without it) and their bound words.
    pub fn panel(cells: &[Datum], picture: Option<(&str, &str)>, view: super::View, auto: bool) -> Result<(), PluginError> {
        ui::clear_data(PANEL)?;
        #[cfg(feature = "next")]
        {
            let data = bound(cells);
            let slots = controls::Slots::used(&data, auto);
            ui::set_data(PANEL, &data)?;
            ui::set_controls(PANEL, &controls::tree(picture, view, Some(slots)))?;
        }
        #[cfg(not(feature = "next"))]
        {
            let _ = (picture, view, auto);
            ui::set_data(PANEL, cells)?;
        }
        ui::show_panel(PANEL, true)
    }

    /// A panel that just opened (on_show, next build): all of its data, without clearing or
    /// showing anything, which on_show may not do.
    /// The cells as the next build's panel binds them: the page's rows become the bound words,
    /// and the rows themselves, which only the release build's list shows, are left out.
    #[cfg(feature = "next")]
    pub fn bound(cells: &[Datum]) -> Vec<Datum> {
        let mut out: Vec<Datum> = cells.iter().filter(|d| !["/say/", "/status/", "/more/"].iter().any(|p| d.path.starts_with(p))).cloned().collect();
        out.extend(controls::data(cells));
        out
    }
}

// ---- where the learner is -------------------------------------------------------------------

/// How long a learner may be at a step before `slow` in the lesson says what is most likely missing.
const SLOW_SECONDS: u64 = 20;

/// Over the log's buttons: what it is, where it is, and how to get rid of it.
#[cfg(feature = "next")]
const LOG: &str = "The log notes which button you press here, and when. It is off until you turn it on, and stays on this computer: plugin-user-data/learn.json in SolidCraft's data folder. Delete log removes it.";

const MOUSE_OR_TOUCHPAD: &str = "Mouse or touchpad?";

/// Stores a value. The app gives a plugin little room in all: when it is full, the log makes way for the progress.
fn keep(key: &str, value: &str) -> Result<(), PluginError> {
    #[cfg(feature = "next")]
    if user_storage::set(key, value).is_err() {
        user_storage::remove(log::KEY)?;
    } else {
        return Ok(());
    }
    user_storage::set(key, value)
}

/// Kept in user storage between runs.
/// `reached`: the last step whose demo ran or that the learner completed; -1 before the first.
fn load_state() -> Result<Value, PluginError> {
    let stored = user_storage::get("state")?;
    let mut state = stored.and_then(|s| serde_json::from_str::<Value>(&s).ok()).unwrap_or_else(|| json!({}));
    if !state["mode"].is_string() {
        // Doing it yourself, with checks and Show me to fall back on, is how the course teaches.
        state["mode"] = json!("try");
    }
    if !state["done"].is_object() {
        state["done"] = json!({});
    }
    Ok(state)
}

fn save_state(state: &Value) -> Result<(), PluginError> {
    let part = |keys: &[&str]| Value::Object(keys.iter().map(|k| (k.to_string(), state[*k].clone())).collect());
    let mut now = part(&NOW);
    if now_you(state) {
        // No listener judges a whole shape, and it is long to read.
        now["check"] = Value::Null;
    }
    keep("now", &now.to_string())?;
    let mut back = part(&["lesson", "design", "blocked", "finished", "proof"]);
    back["work"] = state["mark"]["work"].clone();
    keep("back", &back.to_string())?;
    keep("state", &state.to_string())
}

/// The part of the state a re-check reads. The whole state costs a listener a third of its fuel to read.
#[cfg(feature = "next")]
const NOW: [&str; 22] = ["mode", "lesson", "design", "blocked", "finished", "step", "reached", "check", "base_volume", "had", "looked", "asked", "stood", "seen", "entered_at", "drawing", "from", "lines", "auto", "slow", "device", "drew"];
/// The release build's listener writes the whole page again, a list of rows.
#[cfg(not(feature = "next"))]
const NOW: [&str; 16] = ["mode", "lesson", "design", "blocked", "finished", "step", "reached", "check", "base_volume", "had", "looked", "asked", "stood", "seen", "page", "drawing"];

// ---- who is learning ------------------------------------------------------------------------

/// Everyone learning on this computer, and how far each got: SolidCraft's per-user plugin
/// settings, so progress outlives any one design. The first run makes one learner, "Me", and
/// carries over lessons finished before there were learners.
struct People {
    learners: Value,
    progress: Value,
    changed: bool,
}

fn get_json(key: &str) -> Result<Option<Value>, PluginError> {
    Ok(user_storage::get(key)?.and_then(|s| serde_json::from_str::<Value>(&s).ok()))
}

fn load_people(state: &mut Value) -> Result<People, PluginError> {
    let (learners, fresh) = match get_json("learners")? {
        Some(l) if l["list"].as_array().is_some_and(|l| !l.is_empty()) => (l, false),
        _ => (progress::new_learners(clock::now()), true),
    };
    let id = progress::current(&learners);
    let mut progress = get_json(&format!("p.{id}"))?.filter(|p| p["v"] == 1).unwrap_or_else(progress::empty_progress);
    if fresh {
        state["ask_name"] = json!(true);
        if let Some(done) = state["done"].as_object() {
            for (lesson, yes) in done {
                if yes == true {
                    progress::finish(&mut progress, lesson);
                }
            }
        }
    }
    if let Some(m) = state.as_object_mut() {
        m.remove("done");
    }
    Ok(People { learners, progress, changed: fresh })
}

fn save_people(people: &People) -> Result<(), PluginError> {
    if people.changed {
        keep("learners", &people.learners.to_string())?;
        keep(&format!("p.{}", progress::current(&people.learners)), &people.progress.to_string())?;
    }
    Ok(())
}

/// Records where the learner is: the step they're on, the steps done, a finished lesson.
fn sync_progress(state: &Value, people: &mut People) {
    // Making a part again is no step of its lesson, and Start still goes on where it would have.
    if now_you(state) {
        return;
    }
    let Some(lesson) = state["lesson"].as_str() else { return };
    let before = people.progress.clone();
    let p = &mut people.progress;
    let step = state["step"].as_u64().unwrap_or(0) as usize;
    progress::at(p, lesson, step, if trying(state) { "t" } else { "w" });
    let reached = state["reached"].as_i64().unwrap_or(-1);
    for i in 0..=reached.max(-1) {
        if i >= 0 {
            progress::step_done(p, lesson, i as usize);
        }
    }
    if state["finished"] == true && !progress::is_done(p, lesson) {
        progress::finish(p, lesson);
    }
    if people.progress != before {
        people.changed = true;
    }
}

fn learner_name(people: &People) -> String {
    let id = progress::current(&people.learners);
    progress::find(&people.learners, &id).and_then(|l| l["name"].as_str()).unwrap_or("Me").to_string()
}

/// The text a form's change event carries, however the host spells the value.
fn event_text(value: &Value) -> Option<String> {
    match value {
        Value::String(s) => Some(s.clone()),
        Value::Object(m) => m.values().find_map(event_text),
        _ => None,
    }
}

fn course() -> Result<Value, PluginError> {
    serde_json::from_str(COURSE).map_err(|e| invalid("course", e))
}

fn lesson_by_id<'a>(course: &'a Value, id: &str) -> Option<&'a Value> {
    course["lessons"].as_array()?.iter().find(|l| l["id"] == id)
}

fn steps(lesson: &Value) -> &[Value] {
    lesson["steps"].as_array().map(Vec::as_slice).unwrap_or(&[])
}

fn trying(state: &Value) -> bool {
    state["mode"] == "try"
}

// ---- Now you: the lesson's part again, without its steps ---------------------------------------

// A third `mode`, "now-you", beside "try" and "watch", for one part only. How the learner takes lessons otherwise
// waits in `usual`. Its check is the whole shape (shape.rs), so any way to make the part is right.

/// What each lesson's part takes, from content/challenges.json by build.rs: a line has the lesson's id, a tab, and
/// {goal, sizes, tools, shape}.
const CHALLENGES: &str = include_str!(concat!(env!("OUT_DIR"), "/challenges.txt"));

/// The button that has the part judged.
const PRESS_CHECK: &str = if cfg!(feature = "next") { "press Check" } else { "press Next" };
const OFFER: &str = "Or press Now you: the same part once more, with only its picture and sizes.";
const OFFER_FIRST: &str = "You have finished this lesson. Press Now you to skip the steps and work from the picture and sizes.";
const NO_MORE_TOOLS: &str = "No more tools to name. Go through the sizes one by one";
const CHANGED: &str = "Changed since the last check.";

fn challenge_line<'a>(lines: &'a str, lesson: &str) -> Option<&'a str> {
    lines.lines().find_map(|l| l.split_once('\t').filter(|(id, _)| *id == lesson)).map(|(_, one)| one)
}

fn challenge(lesson: &str) -> Option<Value> {
    serde_json::from_str(challenge_line(CHALLENGES, lesson)?).ok()
}

/// The shape as a check.
fn shape_check(task: &Value) -> Value {
    let mut check = task["shape"].clone();
    if check.is_object() {
        check["kind"] = json!("shape");
    }
    check
}

fn now_you(state: &Value) -> bool {
    state["mode"] == "now-you"
}

/// How they take a lesson with steps: "try" or "watch".
fn usual(state: &Value) -> Value {
    if !now_you(state) {
        state["mode"].clone()
    } else if state["usual"] == "watch" {
        json!("watch")
    } else {
        json!("try")
    }
}

/// Whether the page has the Now you button: a finished lesson with a part to make, on its last page, where it waits
/// for an empty design, and where it has only just begun once more.
fn offers(state: &Value, people: &People, lines: &str) -> bool {
    let waits = state["blocked"].is_string();
    // In Watch the first step has played by the time its page is there.
    let begins = state["step"].as_u64().unwrap_or(0) == 0 && state["reached"].as_i64().unwrap_or(-1) <= 0;
    let Some(lesson) = state["blocked"].as_str().or(state["lesson"].as_str()) else { return false };
    !now_you(state) && (waits || begins || state["finished"] == true) && progress::is_done(&people.progress, lesson) && challenge_line(lines, lesson).is_some()
}

/// Begins the part, in an empty design; in any other it waits for one, like a lesson.
fn begin_now_you(state: &mut Value, lesson: &str) -> Result<(), PluginError> {
    let Some(task) = challenge(lesson) else { return Err(invalid("lesson", format!("`{lesson}` has no part to make again"))) };
    let here = design_id();
    if take_up_now_you(state, lesson, &here) {
        return Ok(());
    }
    let empty = host::fresh_design()?;
    set_now_you(state, lesson, &task, empty);
    state["design"] = here;
    Ok(())
}

fn set_now_you(state: &mut Value, lesson: &str, task: &Value, empty: bool) {
    state["usual"] = usual(state);
    state["mode"] = json!("now-you");
    turn_to(state, 0);
    for key in ["drawing", "had", "base_volume", "drew", "entered_at", "opened_at", "undoable", "mark", "said", "hint", "named"] {
        state[key] = Value::Null;
    }
    state["reached"] = json!(-1);
    state["finished"] = json!(false);
    // While it waits, no lesson is under way.
    state["blocked"] = if empty { Value::Null } else { json!(lesson) };
    state["lesson"] = if empty { json!(lesson) } else { Value::Null };
    state["check"] = if empty { shape_check(task) } else { Value::Null };
    if empty && state["left"]["lesson"] == lesson {
        state["left"] = Value::Null;
    }
}

/// Back to lessons with steps. A part not finished yet is kept like a lesson left partway, unless there is nothing of it yet.
fn leave_now_you(state: &mut Value) -> Result<(), PluginError> {
    if now_you(state) && state["lesson"].is_string() && state["finished"] != true && !host::fresh_design()? {
        let mut left = state.clone();
        if let Some(m) = left.as_object_mut() {
            m.remove("left");
        }
        keep_page_left()?;
        state["left"] = left;
    }
    end_now_you(state);
    Ok(())
}

/// The same for another learner: nothing of the last one's part is kept.
fn end_now_you(state: &mut Value) {
    if !now_you(state) {
        return;
    }
    state["mode"] = usual(state);
    for key in ["lesson", "blocked", "check", "said", "hint", "named"] {
        state[key] = Value::Null;
    }
    state["finished"] = json!(false);
    state["reached"] = json!(-1);
}

/// They left this part for another lesson and are still in its design: it goes on as it was. False when there is none.
fn take_up_now_you(state: &mut Value, lesson: &str, here: &Value) -> bool {
    let left = &state["left"];
    if !now_you(left) || left["lesson"] != lesson || here.is_null() || left["design"] != *here {
        return false;
    }
    let mut found = left.clone();
    found["usual"] = usual(state);
    // These are the learner's and their screen's.
    for key in ["ask_name", "timers", "device", "navigator", "theme", "auto", "tool"] {
        found[key] = state[key].clone();
    }
    *state = found;
    true
}

/// Next in this mode, which the new app calls Check: None when the part is right, else the first thing to mend.
fn judge_now_you(check: &Value, seen: &checks::Snapshot) -> Option<String> {
    if !seen.inspect["active_sketch"].is_null() {
        return Some(SKETCH_OPEN.into());
    }
    if checks::being_edited(check, seen, None) {
        return Some(EDITING.replace("press Next", PRESS_CHECK));
    }
    let verdict = checks::evaluate(check, seen, None);
    if verdict.ok == Some(true) { None } else { Some(format!("Not quite. {}", verdict.missing.first().map(String::as_str).unwrap_or_default()).trim_end().to_string()) }
}

/// The next tool, one more with each press; what they made since counts first.
fn hint_now_you(state: &mut Value, tools: &Value, made: &[&str]) {
    let named = |state: &Value, key: &str| state["named"][key].as_u64().unwrap_or(0) as usize;
    let (at, _) = shape::next_tool(tools, made, 0);
    let asked = if state["named"].is_object() && named(state, "at") == at { named(state, "asked") } else { 0 };
    state["hint"] = json!(match shape::next_tool(tools, made, asked).1 {
        Some(tool) => format!("Next tool: {tool}."),
        None => format!("{NO_MORE_TOOLS}, then {PRESS_CHECK}."),
    });
    state["named"] = json!({"at": at, "asked": asked + 1});
}

/// A press while a part is being made again. The buttons that belong to steps do nothing.
fn press_now_you(state: &mut Value, people: &mut People, entry: &str) -> Result<(), PluginError> {
    let Some(lesson) = state["lesson"].as_str().filter(|_| state["finished"] != true).map(str::to_string) else { return Ok(()) };
    match entry {
        "next" => {
            state["hint"] = Value::Null;
            let check = state["check"].clone();
            let inspect = look(&check, false)?;
            // With a sketch open nothing else is asked: there is no part to measure then.
            let seen = if inspect["active_sketch"].is_null() { snapshot_from(&check, inspect)? } else { checks::Snapshot { inspect, ..Default::default() } };
            state["said"] = judge_now_you(&check, &seen).map_or(Value::Null, Value::from);
            if state["said"].is_null() {
                state["finished"] = json!(true);
                if !progress::is_again(&people.progress, &lesson) {
                    progress::again(&mut people.progress, &lesson);
                    people.changed = true;
                }
            }
        }
        "hint" => {
            let inspect = look(&Value::Null, true)?;
            let made: Vec<&str> = inspect["timeline"].as_array().map(|t| t.iter().filter_map(|f| f["type"].as_str()).collect()).unwrap_or_default();
            hint_now_you(state, &challenge(&lesson).map_or(Value::Null, |t| t["tools"].clone()), &made);
        }
        _ => {}
    }
    Ok(())
}

/// "Now you: phone stand".
fn title_now_you(lesson: &Value) -> String {
    let title = lesson["title"].as_str().unwrap_or_default();
    format!("Now you: {}", title.strip_prefix("Capstone: ").unwrap_or(title))
}

/// The page while they make it: what to do, then the sizes.
fn page_now_you(state: &Value, lesson: &Value, task: &Value) -> (Vec<String>, Vec<String>) {
    let mut head = vec![title_now_you(lesson)];
    // The new app has a line of its own for the goal, and one for how it stands.
    if !cfg!(feature = "next") {
        wrap(task["goal"].as_str().unwrap_or_default(), &mut head);
    }
    wrap(&format!("Any tools, in any order: only the finished shape counts. When you have it, {PRESS_CHECK}."), &mut head);
    head.extend(task["sizes"].as_array().into_iter().flatten().filter_map(Value::as_str).map(str::to_string));
    (head, state["hint"].as_str().map(str::to_string).into_iter().collect())
}

/// After a change, the last verdict may not hold any more. Checking again takes a press: a listener can't read a whole part.
fn refresh_now_you(state: &Value) -> Result<(), PluginError> {
    let judged = state["stood"].as_array().is_some_and(|s| !s.is_empty());
    if !judged || state["lesson"].is_null() || !state["blocked"].is_null() || state["finished"] == true || fingerprint(&look(&Value::Null, false)?) == state["seen"] {
        return Ok(());
    }
    tell(state, vec![format!("{CHANGED} {}{} when you want to know.", PRESS_CHECK[..1].to_uppercase(), &PRESS_CHECK[1..])], &Value::Null, false)
}

// ---- running actions ------------------------------------------------------------------------

/// The camera of the last view this run turned to.
static TURNED_TO: std::sync::Mutex<Option<Value>> = std::sync::Mutex::new(None);

/// One action from a lesson: an engine command or a standard view. A camera move needs the
/// window's camera, which a plugin can't read, so it is left out.
fn act(action: &Value) -> Result<(), PluginError> {
    if let Some(command) = action["command"].as_str() {
        let mut params = if action["params"].is_object() { action["params"].clone() } else { json!({}) };
        if names_view(&params) {
            params = resolve_views(&params, &run("drawing.inspect", &json!({}))?)?;
        }
        if names_place(&params, "$feature") {
            let ids = ids_of(&run("document.inspect", &json!({"measure": false, "bodies": false, "timeline": "summary"}))?["timeline"]);
            params = resolve_places(&params, "$feature", &ids)?;
        }
        if names_place(&params, "$part") {
            let ids = ids_of(&run("component.list", &json!({}))?["components"][0]["children"]);
            params = resolve_places(&params, "$part", &ids)?;
        }
        if names_box(&params) {
            let seen = run("document.inspect", &json!({"measure": true, "bodies": true, "timeline": false}))?;
            params = resolve_box(&params, &seen["bodies"][0]["bbox"])?;
        }
        if command.starts_with("sketch.") && names_curve(&params) {
            params = resolve_curves(&params, &run("sketch.inspect", &json!({}))?);
        }
        run(command, &params)?;
    } else if let Some(view) = action["view"].as_str() {
        let command = match view {
            "iso" => "view.isometric".to_string(),
            other => format!("view.{other}"),
        };
        let reply = run(&command, &json!({}))?;
        if let Ok(mut to) = TURNED_TO.lock() {
            *to = Some(reply["camera"].clone()).filter(Value::is_object);
        }
    } else if let Some(movement) = action.get("camera") {
        host::camera_relative_move(movement);
    }
    Ok(())
}

/// A drawing view's id is random, so a lesson names the view by its label instead: {"$view": "Front"}
/// anywhere in a command's params stands for that view's id, looked up just before the command runs.
fn view_ref(v: &Value) -> Option<&str> {
    v.as_object().filter(|o| o.len() == 1).and_then(|o| o.get("$view")).and_then(Value::as_str)
}

fn names_view(v: &Value) -> bool {
    view_ref(v).is_some()
        || match v {
            Value::Array(a) => a.iter().any(names_view),
            Value::Object(o) => o.values().any(names_view),
            _ => false,
        }
}

/// The value with each {"$view": label} replaced by that view's id in a drawing.inspect reply.
fn resolve_views(v: &Value, drawing: &Value) -> Result<Value, PluginError> {
    if let Some(label) = view_ref(v) {
        let sheets = drawing["sheets"].as_array().map(Vec::as_slice).unwrap_or(&[]);
        return sheets
            .iter()
            .flat_map(|s| s["views"].as_array().map(Vec::as_slice).unwrap_or(&[]))
            .find(|view| view["label"] == label)
            .map(|view| view["id"].clone())
            .ok_or_else(|| invalid("demo", format!("the open drawing has no view labeled {label}")));
    }
    Ok(match v {
        Value::Array(a) => Value::Array(a.iter().map(|x| resolve_views(x, drawing)).collect::<Result<_, _>>()?),
        Value::Object(o) => Value::Object(o.iter().map(|(k, x)| Ok((k.clone(), resolve_views(x, drawing)?))).collect::<Result<_, PluginError>>()?),
        other => other.clone(),
    })
}

/// A step in History has a number for an id, and a step made again after Undo gets a new one. Its name is
/// whatever the learner left it. So a lesson names it by its place: {"$feature": 4} is the fourth step in
/// History, looked up just before the command runs. {"$feature": "4"} gives the id as a string. {"$part": 2} is
/// the second part placed in the assembly, likewise. A configuration names a step inside a key:
/// "suppress:$feature:3".
fn place_ref<'a>(v: &'a Value, key: &str) -> Option<&'a Value> {
    v.as_object().filter(|o| o.len() == 1).and_then(|o| o.get(key))
}

/// "suppress:$feature:3" as ("suppress:", 3).
fn key_place<'a>(k: &'a str, key: &str) -> Option<(&'a str, usize)> {
    let (head, place) = k.split_once(&format!(":{key}:"))?;
    Some((&k[..head.len() + 1], place.parse().ok()?))
}

fn names_place(v: &Value, key: &str) -> bool {
    place_ref(v, key).is_some()
        || match v {
            Value::Array(a) => a.iter().any(|x| names_place(x, key)),
            Value::Object(o) => o.iter().any(|(k, x)| key_place(k, key).is_some() || names_place(x, key)),
            _ => false,
        }
}

fn ids_of(list: &Value) -> Vec<Value> {
    list.as_array().map(|a| a.iter().map(|x| x["id"].clone()).collect()).unwrap_or_default()
}

/// The value with each {"$feature": place}, or another key's, replaced by the id at that place.
fn resolve_places(v: &Value, key: &str, ids: &[Value]) -> Result<Value, PluginError> {
    let at = |n: usize| {
        n.checked_sub(1)
            .and_then(|i| ids.get(i))
            .ok_or_else(|| invalid("demo", "an earlier step of this lesson is missing from the design. Press Back and do it again".to_string()))
    };
    let text = |id: &Value| id.as_str().map(str::to_string).unwrap_or_else(|| id.to_string());
    if let Some(place) = place_ref(v, key) {
        let id = at(place.as_u64().or_else(|| place.as_str().and_then(|s| s.parse().ok())).unwrap_or(0) as usize)?;
        return Ok(if place.is_string() { json!(text(id)) } else { id.clone() });
    }
    Ok(match v {
        Value::Array(a) => Value::Array(a.iter().map(|x| resolve_places(x, key, ids)).collect::<Result<_, _>>()?),
        Value::Object(o) => Value::Object(
            o.iter()
                .map(|(k, x)| {
                    let name = match key_place(k, key) {
                        Some((head, n)) => format!("{head}{}", text(at(n)?)),
                        None => k.clone(),
                    };
                    Ok((name, resolve_places(x, key, ids)?))
                })
                .collect::<Result<_, PluginError>>()?,
        ),
        other => other.clone(),
    })
}

/// Where a size was the learner's own to choose, a later demo has to follow their part and not ours:
/// {"$box": "max.x", "plus": 12} is 12 mm past the first body's far side along X.
fn box_ref(v: &Value) -> Option<(&str, usize, f64)> {
    let (corner, axis) = v.get("$box")?.as_str()?.split_once('.')?;
    Some((corner, "xyz".find(axis)?, v["plus"].as_f64().unwrap_or(0.0)))
}

fn names_box(v: &Value) -> bool {
    box_ref(v).is_some()
        || match v {
            Value::Array(a) => a.iter().any(names_box),
            Value::Object(o) => o.values().any(names_box),
            _ => false,
        }
}

fn resolve_box(v: &Value, bbox: &Value) -> Result<Value, PluginError> {
    if let Some((corner, axis, plus)) = box_ref(v) {
        let at = bbox[corner][axis].as_f64().ok_or_else(|| invalid("demo", "the part this step builds on is missing. Press Back and do it again".to_string()))?;
        // The kernel leaves 19.999999999999996 where 20 is meant.
        return Ok(json!(((at + plus) * 1e6).round() / 1e6));
    }
    Ok(match v {
        Value::Array(a) => Value::Array(a.iter().map(|x| resolve_box(x, bbox)).collect::<Result<_, _>>()?),
        Value::Object(o) => Value::Object(o.iter().map(|(k, x)| Ok((k.clone(), resolve_box(x, bbox)?))).collect::<Result<_, PluginError>>()?),
        other => other.clone(),
    })
}

/// "l1", "c1.center": a line, circle or arc of the open sketch, by its kind and number.
fn curve_ref(s: &str) -> Option<(&'static str, usize, &str)> {
    let kind = match s.chars().next()? {
        'l' => "line",
        'c' => "circle",
        'a' => "arc",
        _ => return None,
    };
    let end = s.find('.').unwrap_or(s.len());
    Some((kind, s[1..end].parse().ok()?, &s[end..]))
}

fn names_curve(v: &Value) -> bool {
    match v {
        Value::String(s) => curve_ref(s).is_some(),
        Value::Array(a) => a.iter().any(names_curve),
        Value::Object(o) => o.values().any(names_curve),
        _ => false,
    }
}

/// A learner who deletes a rectangle and draws it again has l5 to l8 where the demo says l1 to l4. A curve the
/// sketch doesn't have stands for the learner's own curve of that kind in the same place in the order.
fn resolve_curves(v: &Value, sketch: &Value) -> Value {
    let curves = sketch["curves"].as_array().map(Vec::as_slice).unwrap_or(&[]);
    match v {
        Value::String(s) => {
            let Some((kind, n, rest)) = curve_ref(s) else { return v.clone() };
            if curves.iter().any(|c| c["id"].as_str() == Some(&s[..s.len() - rest.len()])) {
                return v.clone();
            }
            let own = curves.iter().filter(|c| c["type"] == kind && c["link"].is_null()).nth(n.wrapping_sub(1));
            own.and_then(|c| c["id"].as_str()).map_or_else(|| v.clone(), |id| json!(format!("{id}{rest}")))
        }
        Value::Array(a) => Value::Array(a.iter().map(|x| resolve_curves(x, sketch)).collect()),
        Value::Object(o) => Value::Object(o.iter().map(|(k, x)| (k.clone(), resolve_curves(x, sketch))).collect()),
        other => other.clone(),
    }
}

/// Demos this run played that changed the design. Back can undo a step only when its demo was the
/// one and only edit of the run before, since the host undoes that run's step as a whole.
static EDITING_PLAYS: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);

/// Whether an action changes the design: a command that isn't a read.
fn edits(action: &Value) -> bool {
    action["command"].as_str().is_some_and(|c| !(c == "document.inspect" || c == "sketch.inspect" || c == "assembly.mass_properties" || c == "drawing.inspect" || c == "drawing.view.inspect" || c == "drawing.status" || c.starts_with("inspect.") || c.ends_with(".list")))
}

/// Whether a play in this run did something Undo takes back. A whole run is one step for Undo, and
/// finishing a sketch is none.
static UNDOABLE_PLAY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn play(step: &Value) -> Result<(), PluginError> {
    let demo = step["demo"].as_array().map(Vec::as_slice).unwrap_or(&[]);
    for action in demo {
        act(action)?;
    }
    if demo.iter().any(edits) {
        EDITING_PLAYS.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    }
    if demo.iter().any(|a| edits(a) && a["command"] != "sketch.finish") {
        UNDOABLE_PLAY.store(true, std::sync::atomic::Ordering::Relaxed);
    }
    Ok(())
}

fn snapshot(check: &Value) -> Result<checks::Snapshot, PluginError> {
    snapshot_from(check, look(check, false)?)
}

/// What `document.inspect` tells of the design, as far as the check needs it; with the steps in History if asked.
fn look(check: &Value, history: bool) -> Result<Value, PluginError> {
    let needs = checks::needs(check);
    run(
        "document.inspect",
        &json!({"measure": needs.bodies, "bodies": needs.bodies, "timeline": if needs.timeline || history { json!("summary") } else { json!(false) }, "sketch_counts": needs.sketches}),
    )
}

fn snapshot_from(check: &Value, mut inspect: Value) -> Result<checks::Snapshot, PluginError> {
    let needs = checks::needs(check);
    let view = if needs.camera || needs.saved { host::camera_read().unwrap_or(Value::Null) } else { Value::Null };
    let camera = view["camera"].clone();
    if needs.saved && inspect.is_object() {
        inspect["saved"] = view["window"]["saved"].clone();
    }
    let mut sketches = Vec::new();
    if needs.sketches && !needs.every_sketch {
        // Only the sketch being edited, or the one made last: each reply costs fuel to read, and a
        // listener has little.
        let newest = inspect["sketches"].as_array().and_then(|s| s.last()).map(|s| s["id"].clone());
        let one = if inspect["active_sketch"].is_null() { newest } else { Some(inspect["active_sketch"].clone()) };
        if let Some(id) = one {
            sketches.push(read_sketch(&id, needs.places)?);
        }
    } else if needs.sketches {
        for s in inspect["sketches"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
            sketches.push(read_sketch(&s["id"], needs.places)?);
        }
    }
    let parameters = if needs.parameters { run("parameters.list", &json!({"filter": "user"}))? } else { Value::Null };
    let config = if needs.config { run("config.table", &json!({}))? } else { Value::Null };
    let (components, joints) = if needs.assembly {
        (run("component.list", &json!({}))?, run("joint.list", &json!({}))?)
    } else {
        (Value::Null, Value::Null)
    };
    let holes = if needs.holes { run("inspect.holes", &json!({}))? } else { Value::Null };
    let mass = if needs.mass { run("assembly.mass_properties", &json!({}))? } else { Value::Null };
    let drawing = if needs.drawing { open_drawing(needs.breaks)? } else { Value::Null };
    // The host counts inspect.interference as an edit, which a read entry may not run: there the
    // check can't be judged, and Next (an edit) judges it.
    let interference = if needs.interference && !READ_ENTRY.load(std::sync::atomic::Ordering::Relaxed) {
        run("inspect.interference", &json!({}))?
    } else {
        Value::Null
    };
    let explode = if needs.explode && !READ_ENTRY.load(std::sync::atomic::Ordering::Relaxed) { run("explode.list", &json!({}))? } else { Value::Null };
    let mut definitions = Vec::new();
    for ty in &needs.definitions {
        let newest = inspect["timeline"].as_array().and_then(|t| t.iter().rev().find(|f| f["type"] == ty.as_str()));
        if let Some(f) = newest {
            definitions.push(run("timeline.inspect", &json!({"feature": f["id"]}))?);
        }
    }
    // The host counts sheet.rules as an edit, which a read entry may not run (fixed in the fork's next
    // build): there the check can't be judged, and Next (an edit) judges it.
    let sheet_rules = if needs.sheet_rules && !READ_ENTRY.load(std::sync::atomic::Ordering::Relaxed) { run("sheet.rules", &json!({}))? } else { Value::Null };
    Ok(checks::Snapshot { camera, interference, inspect, sketches, definitions, sheet_rules, parameters, config, components, joints, holes, mass, drawing, explode })
}

/// Whether this run is a read entry (the re-check after a change, or a hint timer's tick).
static READ_ENTRY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// `drawing.inspect` of the open drawing, {} when none is open, or null when that can't be told.
/// drawing.inspect is refused while no drawing is open, and a refused command fails the whole run,
/// so drawing.list goes first; but the host counts drawing.list as an edit, which a read entry may
/// not run. There the check can't be judged, and Next (an edit) judges it.
/// With `breaks`, each base view also gets its saved breaks from `drawing.view.inspect`; only a
/// check that counts broken views asks, so other drawing steps never call that command.
fn open_drawing(breaks: bool) -> Result<Value, PluginError> {
    if READ_ENTRY.load(std::sync::atomic::Ordering::Relaxed) {
        return Ok(Value::Null);
    }
    let list = run("drawing.list", &json!({}))?;
    let open = list["drawings"].as_array().is_some_and(|d| d.iter().any(|d| d["open"] == true));
    if !open { return Ok(json!({})); }
    let mut drawing = run("drawing.inspect", &json!({}))?;
    if !breaks {
        return Ok(drawing);
    }
    if let Some(sheets) = drawing["sheets"].as_array_mut() {
        for sheet in sheets {
            if let Some(views) = sheet["views"].as_array_mut() {
                for view in views {
                    if view["kind"] == "base" {
                        view["breaks"] = run("drawing.view.inspect", &json!({"view": view["id"]}))?["breaks"].clone();
                    }
                }
            }
        }
    }
    Ok(drawing)
}

/// The open design's identity, so a lesson in progress is resumed only in the design it runs in.
fn design_id() -> Value {
    design_state::get_token().ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).map(|t| t["document_id"].clone()).unwrap_or(Value::Null)
}

/// Where the learner is belongs to one design; in any other design, start afresh.
fn forget_other_design(state: &mut Value) {
    // A lesson that waited for an empty design is kept: the learner opens one, then presses Start.
    if !state["lesson"].is_null() && state["design"] != design_id() {
        state["lesson"] = Value::Null;
        state["check"] = Value::Null;
    }
}

/// Before a press does anything: is the lesson under way in this design? A saved design opened again,
/// or a page reloaded in a browser, has a new identity, so its own steps tell. A lesson left in
/// another design is kept in `left`, and goes on when the learner comes back to that design.
fn find_lesson_here(state: &mut Value, course: &Value) -> Result<(), PluginError> {
    let here = design_id();
    // A lesson picked while a part was being made waits for its empty design, and this one is still the part's.
    let waits = state["blocked"].is_string() && now_you(&state["left"]);
    if (!state["lesson"].is_null() || waits) && state["design"] == here {
        return Ok(());
    }
    let mut current = state.clone();
    let left = current.as_object_mut().and_then(|m| m.remove("left")).unwrap_or(Value::Null);
    if current["lesson"].is_null() && left.is_null() {
        return Ok(());
    }
    let now = progress_mark()?;
    let mut fits = Vec::new();
    for mut found in [current.clone(), left] {
        if found["lesson"].is_null() {
            fits.push(Fit::No);
            continue;
        }
        // A state from an older version has no proof with it. A part being made again has none: only its steps in History tell.
        found["proof"] = found["lesson"].as_str().filter(|_| !now_you(&found)).and_then(|id| lesson_by_id(course, id)).map_or(Value::Null, |l| proof(l, &found["reached"]));
        fits.push(if found["design"] == here { Fit::Proven } else { fit(&found, &now)? });
    }
    if let Some(which) = choose(fits[0], fits[1]) {
        // The other one is kept: the learner may go back to it, too.
        let (mut found, other) = if which == 0 { (current, state["left"].clone()) } else { (state["left"].clone(), current) };
        if !other["lesson"].is_null() && other["finished"] != true {
            if which == 1 {
                keep_page_left()?;
            }
            found["left"] = other;
        }
        if found["design"] != here && !found["mark"].is_null() {
            // An opened file has nothing to undo yet.
            found["mark"]["undo"] = now["undo"].clone();
        }
        if found["design"] != here {
            found["opened_at"] = found["step"].clone();
        }
        found["design"] = here;
        found["blocked"] = Value::Null;
        found["undoable"] = Value::Null;
        // These are the learner's, whichever design is open.
        for key in ["ask_name", "timers"] {
            found[key] = state[key].clone();
        }
        let way = if now_you(&found) { "usual" } else { "mode" };
        found[way] = usual(state);
        *state = found;
        return Ok(());
    }
    if !current["lesson"].is_null() && current["finished"] != true {
        keep_page_left()?;
        state["left"] = current;
    }
    forget_other_design(state);
    // Kept above. One that waits for an empty design stays: this may be it.
    if now_you(state) && state["blocked"].is_null() {
        state["mode"] = usual(state);
    }
    Ok(())
}

/// The page of the lesson left behind, and how to know its design again, for `page_here`.
fn keep_page_left() -> Result<(), PluginError> {
    for (last, left) in [("here", "here.left"), ("back", "back.left")] {
        if let Some(kept) = user_storage::get(last)? {
            keep(left, &kept)?;
        }
    }
    Ok(())
}

/// How well the open design fits the work of a lesson left partway.
#[derive(Clone, Copy, PartialEq, Debug)]
enum Fit {
    No,
    /// The same steps in History, but nothing in them that only this lesson makes.
    Likely,
    /// A finished step of the lesson still passes its check here.
    Proven,
}

/// Which lesson the open design belongs to: 0 for the one under way last, 1 for the one left before it.
/// The older one needs proof: two lessons that each begin with a sketch look the same in History.
fn choose(current: Fit, left: Fit) -> Option<usize> {
    match (current, left) {
        (Fit::Proven, _) => Some(0),
        (_, Fit::Proven) => Some(1),
        (Fit::Likely, _) => Some(0),
        _ => None,
    }
}

/// Whether the open design holds the work `left` stood at: the same steps in History, perhaps more
/// after them. Reads no course, so the listener can ask too.
fn fit(left: &Value, now: &Value) -> Result<Fit, PluginError> {
    let work = &left["mark"]["work"];
    if !begins_with(&now["work"], work) {
        return Ok(Fit::No);
    }
    let proof = &left["proof"];
    if proof.is_object() && checks::evaluate(proof, &snapshot(proof)?, None).ok == Some(true) && !unread() {
        return Ok(Fit::Proven);
    }
    // Later work may have changed what the check looks at. One sketch alone is in many designs, though.
    Ok(if work.as_array().is_some_and(|w| w.len() > 1) { Fit::Likely } else { Fit::No })
}

/// What a design that holds the lesson up to step `reached` must show: the check of the last finished
/// step that tells of something made, or that of the step after it, done but Next not pressed yet.
fn proof(lesson: &Value, reached: &Value) -> Value {
    let done = (reached.as_i64().unwrap_or(-1) + 1).max(0) as usize;
    let tells = |s: &Value| checks::lasting(&s["check"]).filter(checks::tells_of_work);
    let any: Vec<Value> = steps(lesson).iter().take(done).rev().find_map(tells).into_iter().chain(steps(lesson).get(done).and_then(tells)).collect();
    if any.is_empty() { Value::Null } else { json!({"any": any}) }
}

/// Whether `work` starts with every step of `start`, of which there must be some.
fn begins_with(work: &Value, start: &Value) -> bool {
    // Older versions kept a step's number and kind, without its name.
    let same = |(now, then): (&Value, &Value)| now == then || matches!((now.as_str(), then.as_str()), (Some(now), Some(then)) if now.strip_prefix(then).is_some_and(|rest| rest.starts_with(' ')));
    match (work.as_array(), start.as_array()) {
        (Some(work), Some(start)) => !start.is_empty() && work.len() >= start.len() && work.iter().zip(start).all(same),
        _ => false,
    }
}

/// The page of the lesson under way, when the open design is the one it runs in: a design opened again
/// goes on by itself, with nothing to press first. Only words and which buttons work: neither a listener
/// nor a panel that opens may change the buttons, and the panel is declared with all of them.
/// Reads as little as can tell: both have little fuel. A press looks closer (`fit`).
#[cfg(feature = "next")]
fn page_here(whole: bool) -> Option<Vec<Datum>> {
    let id = design_id();
    let mut history = Value::Null;
    // The lesson under way last, then the one left before it.
    let page = [("back", "here"), ("back.left", "here.left")].into_iter().find_map(|(back, page)| {
        let kept = get_json(back).ok()??;
        if kept["lesson"].is_null() || !kept["blocked"].is_null() || kept["finished"] == true {
            return None;
        }
        if kept["design"] != id {
            if history.is_null() {
                history = work(&look(&Value::Null, true).ok()?);
            }
            if !begins_with(&history, &kept["work"]) {
                return None;
            }
            // Several steps of the same kinds and names in a row are proof enough here; one sketch is not,
            // and the older lesson always has to show its own work, as it does for a press.
            let proof = &kept["proof"];
            let sure = back == "back" && kept["work"].as_array().is_some_and(|w| w.len() > 1);
            if !sure && !(proof.is_object() && checks::evaluate(proof, &snapshot(proof).ok()?, None).ok == Some(true) && !unread()) {
                return None;
            }
        }
        user_storage::get(page).ok()?
    })?;
    lesson_tab(&page, whole)
}

/// Where to go on, for a design no lesson is under way in.
#[cfg(feature = "next")]
fn way_in() -> Option<Vec<Datum>> {
    lesson_tab(&user_storage::get("panel").ok()??, false)
}

/// The cells of a saved page. The lists of lessons and learners fill once, when the panel opens.
#[cfg(feature = "next")]
fn lesson_tab(page: &str, whole: bool) -> Option<Vec<Datum>> {
    let lines = serde_json::from_str::<String>(page).ok()?;
    let mut tab: String = lines.lines().filter(|l| whole || !["/lessons/", "/learners/", "/who/", "/me/"].iter().any(|p| l.starts_with(p))).flat_map(|l| [l, "\n"]).collect();
    tab.shrink_to_fit();
    Some(panel_cells(&tab))
}

/// Where Start takes this learner: the step they were on, else the first lesson not finished.
fn resume_point(people: &People, course: &Value) -> (String, usize) {
    let lessons: Vec<(String, usize)> = course["lessons"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter().map(|l| (l["id"].as_str().unwrap_or_default().to_string(), steps(l).len())).collect();
    progress::resume_point(&people.progress, &lessons)
}

/// What a finished lesson says next: where Start goes from here, and the empty design it needs.
fn way_on(state: &Value, course: &Value, people: &People) -> Value {
    if state["finished"] != true {
        return Value::Null;
    }
    let (id, _) = resume_point(people, course);
    if progress::is_done(&people.progress, &id) {
        return json!("That was the last lesson you had left. Pick any lesson again in the Lessons tab.");
    }
    let Some(lesson) = lesson_by_id(course, &id) else { return Value::Null };
    let open = if lesson["setup"]["fresh_design"] == true { "choose File > New Design, then press Start" } else { "press Start" };
    json!(format!("For lesson {}, {}, {open}.", lesson["number"], lesson["title"].as_str().unwrap_or_default()))
}

/// Back to the step the learner was on: the steps before it play as in Watch, so the design holds
/// what the learner had built by then.
fn catch_up(state: &mut Value, course: &Value, to: usize) -> Result<(), PluginError> {
    let Some(lesson) = state["lesson"].as_str().and_then(|id| lesson_by_id(course, id)).cloned() else { return Ok(()) };
    let to = landing(&lesson, to.min(steps(&lesson).len().saturating_sub(1)));
    if to == 0 {
        return Ok(());
    }
    let start = state["reached"].as_i64().unwrap_or(-1) + 1;
    let start = start.max(0) as usize;
    if start < to {
        // One play for all of them, without a sketch that a later step throws away.
        let mut demo: Vec<Value> = Vec::new();
        for action in steps(&lesson)[start..to].iter().flat_map(|s| s["demo"].as_array().into_iter().flatten()) {
            let begun = demo.iter().rposition(|a| a["command"] == "sketch.create").filter(|_| action["command"] == "sketch.cancel");
            match begun {
                Some(at) => demo.truncate(at),
                None => demo.push(action.clone()),
            }
        }
        play(&json!({"demo": demo}))?;
        EDITING_PLAYS.fetch_add(to - start - 1, std::sync::atomic::Ordering::Relaxed);
        state["reached"] = json!(to - 1);
    }
    enter(state, &lesson, to)
}

/// Whether the step takes the learner's last sketch back, with Undo.
fn takes_back(step: &Value) -> bool {
    step["demo"][0]["command"] == "sketch.cancel"
}

/// The step a lesson built again goes on with. Nothing we build can be taken back click by click, so a
/// step that only takes something back is behind the learner then.
fn landing(lesson: &Value, to: usize) -> usize {
    let last = steps(lesson).len().saturating_sub(1);
    if steps(lesson).get(to).is_some_and(takes_back) { (to + 1).min(last) } else { to }
}

/// The step's check, with what it measures from where that is how things stood when the step began.
fn check_of(step: &Value, state: &Value) -> Value {
    let mut check = step["check"].clone();
    if checks::measures_from_start(&check) {
        check["from"] = state["from"].clone();
    }
    check
}

/// The step as this learner should read it: for the mouse or the touchpad, and for the view control on their
/// screen. `touchpad`, `on_axes` and `on_cube` in a lesson each replace what differs.
fn fitted(state: &Value, step: &Value) -> Value {
    let mut out = step.clone();
    let mut lay = |other: &Value| {
        let (Some(out), Some(other)) = (out.as_object_mut(), other.as_object()) else { return };
        if other.contains_key("task") && !other.contains_key("do") {
            out.remove("do");
        }
        out.extend(other.iter().map(|(k, v)| (k.clone(), v.clone())));
    };
    if state["device"] == "touchpad" {
        lay(&step["touchpad"]);
    }
    match state["navigator"].as_str() {
        Some("axes") => lay(&step["on_axes"]),
        // Every other control has sides with their names on them.
        Some(_) => lay(&step["on_cube"]),
        None => {}
    }
    out
}

/// Whether the page first has to ask what the learner moves the view with.
fn choosing(state: &Value, step: &Value) -> bool {
    cfg!(feature = "next") && trying(state) && state["device"].is_null() && step["touchpad"].is_object()
}

/// What the learner should find on their screen: the view control, the theme, and whether steps can go on by
/// themselves here (the app that tells its window also presses Next for us, see `go_on`).
fn look_around(state: &mut Value) {
    let window = host::camera_read().map_or(Value::Null, |c| c["window"].clone());
    for key in ["navigator", "theme"] {
        state[key] = window[key].clone();
    }
    state["auto"] = json!(window.is_object());
    state["tool"] = window["tool"].clone();
    if state["device"].is_null() && window["pointer"].is_string() {
        state["device"] = window["pointer"].clone();
    }
}

/// The lines of a step with more than one thing to do, each marked once it has happened. `when` in a line says how
/// that shows: the tool that runs, and how many clicks it has. A line without one is done with the next that has.
fn ticked(lines: &Value, tool: &Value, done: bool) -> Vec<String> {
    let lines = lines.as_array().map(Vec::as_slice).unwrap_or(&[]);
    let happened = |line: &Value| {
        let when = &line["when"];
        let enough = |key: &str| when[key].as_u64().is_none_or(|n| tool[key].as_u64().unwrap_or(0) >= n);
        when["tool"].is_string() && when["tool"] != "none" && tool["command"].as_str().is_some_and(|c| c.starts_with(when["tool"].as_str().unwrap_or_default())) && enough("points") && enough("picks")
    };
    let so_far = lines.iter().rposition(happened).map_or(0, |i| i + 1);
    let text = |l: &Value| l["text"].as_str().unwrap_or_default().to_string();
    if lines.len() == 1 {
        return vec![text(&lines[0])];
    }
    lines
        .iter()
        .enumerate()
        .map(|(i, l)| {
            let ticked = if done { l["when"]["tool"] != "none" || tool.is_null() } else { i < so_far };
            if ticked { format!("✓ {}", text(l)) } else { format!("{}. {}", i + 1, text(l)) }
        })
        .collect()
}

/// What the learner has begun: a sketch tool, or else an open box. Both name their command and how much
/// has been picked. An app that doesn't name the box says nothing here, and the lines are marked when the step is done.
fn in_hand(window: &Value) -> Value {
    if window["tool"].is_null() { window["form"].clone() } else { window["tool"].clone() }
}

/// Whether the step still waits for the tool to be let go, with everything else done.
fn tool_in_hand(lines: &Value, tool: &Value) -> bool {
    !tool.is_null() && lines.as_array().is_some_and(|l| l.iter().any(|l| l["when"]["tool"] == "none"))
}

#[cfg(any(feature = "next", test))]
/// How to let go of the tool: Line goes on from each end, so the first Esc only ends that run.
fn put_away(tool: &Value) -> &'static str {
    match (tool["command"].as_str().is_some_and(|c| c.starts_with("sketch.line")), tool["points"].as_u64().unwrap_or(0)) {
        (true, 0) => "Almost. Press Esc once more.",
        (true, _) => "Almost. Now press Esc twice.",
        _ => "Almost. Now press Esc.",
    }
}

fn design_is_empty() -> Result<bool, PluginError> {
    let r = run("document.inspect", &json!({"measure": false, "bodies": false, "timeline": "summary"}))?;
    Ok(r["timeline"].as_array().is_none_or(|t| t.is_empty()) && r["active_sketch"].is_null())
}

// ---- moving through a lesson ----------------------------------------------------------------

fn begin(state: &mut Value, course: &Value, id: &str) -> Result<(), PluginError> {
    let lesson = lesson_by_id(course, id).ok_or_else(|| invalid("lesson", format!("no lesson `{id}`")))?;
    state["design"] = design_id();
    if lesson["setup"]["fresh_design"] == true && !host::fresh_design()? {
        state["blocked"] = json!(id);
        return Ok(());
    }
    for action in lesson["setup"]["actions"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
        act(action)?;
    }
    state["blocked"] = Value::Null;
    if state["left"]["lesson"] == id {
        state["left"] = Value::Null;
    }
    state["lesson"] = json!(id);
    state["reached"] = json!(-1);
    state["finished"] = json!(false);
    state["opened_at"] = Value::Null;
    enter(state, lesson, 0)
}

/// The step's page as it opens: nothing asked for yet, no hint, no reason.
fn turn_to(state: &mut Value, index: usize) {
    for key in ["from", "turned_away", "shown", "why", "looked", "show_missed", "asked"] {
        state[key] = Value::Null;
    }
    state["step"] = json!(index);
    state["hints"] = json!(0);
}

fn enter(state: &mut Value, lesson: &Value, index: usize) -> Result<(), PluginError> {
    let step = &steps(lesson)[index];
    turn_to(state, index);
    let reached = state["reached"].as_i64().unwrap_or(-1);
    if (index as i64) > reached {
        if !trying(state) || step["auto"] == true {
            play(step)?;
            state["played"] = json!(index);
            state["reached"] = json!(index);
        } else {
            // What the learner's own work is measured against.
            let check = &step["check"];
            if checks::needs(check).camera {
                // A view this run turned to isn't on the screen yet, so the camera is still the old one.
                let ours = TURNED_TO.lock().ok().and_then(|mut v| v.take());
                state["from"] = ours.or_else(|| host::camera_read().map(|c| c["camera"].clone())).unwrap_or(Value::Null);
                // They look from there already, or so nearly along that line that its two marks in the view control
                // cover each other: turn the view first, so there is something to do and something to click.
                if check["kind"] == "camera_view" && (checks::evaluate(check, &snapshot(check)?, None).ok == Some(true) || checks::marks_overlap(check, &state["from"])) {
                    act(&json!({"view": if check["view"] == "iso" { "front" } else { "iso" }}))?;
                    state["turned_away"] = json!(true);
                }
            }
            state["base_volume"] = if checks::needs(check).bodies { json!(checks::volume(&snapshot(check)?)) } else { Value::Null };
            if check["kind"] == "sketch_moved" {
                state["from"] = checks::sketch_points(&snapshot(check)?);
            }
            // Where the step makes one thing, anything else made since is a slip (see not_asked_for).
            let makes = step["demo"].as_array().map_or(0, |d| d.iter().filter(|a| a["command"].as_str().is_some_and(|c| !c.starts_with("sketch."))).count());
            state["had"] = if makes == 1 && checks::needs(check).timeline { json!(progress_mark()?["ids"].as_array().map_or(0, Vec::len)) } else { Value::Null };
        }
    }
    // How many sketches there are when the step begins inside one.
    state["drawing"] = if trying(state) && checks::reads_design(&step["check"]) { sketches_while_drawing()? } else { Value::Null };
    // Back and forward again leaves the first list: what they drew since is still this step's try.
    let drawn = if state["drawing"].is_null() { Value::Null } else { open_curves()? };
    if drawn.is_null() || drawn["sketch"] != state["drew"]["sketch"] || state["drew"]["lesson"] != lesson["id"] || state["drew"]["step"].as_u64().is_none_or(|at| at < index as u64) {
        state["drew"] = drawn;
        if state["drew"].is_object() {
            state["drew"]["lesson"] = lesson["id"].clone();
            state["drew"]["step"] = json!(index);
        }
    }
    state["check"] = check_of(step, state);
    state["entered_at"] = json!(clock::now());
    Ok(())
}

/// Whether the step's demo begins outside a sketch.
fn works_on_the_part(step: &Value) -> bool {
    step["demo"].as_array().and_then(|d| d.iter().find_map(|a| a["command"].as_str())).is_some_and(|c| !c.starts_with("sketch."))
}

/// The open sketch and the curves in it, by id; null when none is open.
fn open_curves() -> Result<Value, PluginError> {
    let open = run("document.inspect", &json!({"measure": false, "bodies": false, "timeline": false}))?["active_sketch"].clone();
    if open.is_null() {
        return Ok(Value::Null);
    }
    let ids: Vec<Value> = run("sketch.inspect", &json!({}))?["curves"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter().map(|c| c["id"].clone()).collect();
    Ok(json!({"sketch": open, "ids": ids}))
}

/// The curves in `now` that weren't there `before` the step, in the same sketch.
fn added(before: &Value, now: &Value) -> Vec<Value> {
    match (before["ids"].as_array(), now["ids"].as_array()) {
        (Some(old), Some(ids)) if before["sketch"] == now["sketch"] => ids.iter().filter(|id| !old.contains(id)).cloned().collect(),
        _ => Vec::new(),
    }
}

/// Takes what the learner drew in this step out of the open sketch, so the demo has the room it needs.
fn erase_try(before: &Value) -> Result<(), PluginError> {
    let own = if before.is_object() { added(before, &open_curves()?) } else { Vec::new() };
    if !own.is_empty() {
        run("sketch.delete", &json!({"entities": own}))?;
    }
    Ok(())
}

fn sketches_while_drawing() -> Result<Value, PluginError> {
    let r = run("document.inspect", &json!({"measure": false, "bodies": false, "timeline": "summary"}))?;
    Ok(if r["active_sketch"].is_null() { Value::Null } else { json!(r["sketches"].as_array().map_or(0, Vec::len)) })
}

/// How far the design has come: how many steps Undo could take back, and the steps in History.
fn progress_mark() -> Result<Value, PluginError> {
    let r = run("document.inspect", &json!({"measure": false, "bodies": false, "timeline": "summary"}))?;
    Ok(json!({"undo": r["undo"], "ids": ids_of(&r["timeline"]), "work": work(&r)}))
}

/// The steps in History, each with its number, its kind and its name.
fn work(inspect: &Value) -> Value {
    let work: Vec<String> = inspect["timeline"].as_array().map(|t| t.iter().map(|f| format!("{} {} {}", f["id"], f["type"].as_str().unwrap_or_default(), f["name"].as_str().unwrap_or_default())).collect()).unwrap_or_default();
    json!(work)
}

/// Whether something was taken back since `mark` was made: fewer steps to undo, or the step that was
/// the newest in History is gone (a remade one gets a new id).
fn went_back(mark: &Value, now: &Value) -> bool {
    let fewer = matches!((mark["undo"].as_u64(), now["undo"].as_u64()), (Some(then), Some(now)) if now < then);
    let newest = mark["ids"].as_array().and_then(|ids| ids.last());
    fewer || newest.is_some_and(|id| now["ids"].as_array().is_some_and(|ids| !ids.contains(id)))
}

/// Whether the learner undid step `index` after it was done. Its check failing isn't enough: work
/// begun on the next step can fail it too, and that must not be called a mistake.
fn undone(state: &Value, lesson: &Value, index: usize, now: &Value) -> Result<bool, PluginError> {
    let steps = steps(lesson);
    let reached = state["reached"].as_i64().unwrap_or(-1);
    let check = &steps[index]["check"];
    // Only the last step that made something: later ones change what an earlier check looks at.
    let last = (index as i64) <= reached && steps.iter().take((reached + 1).max(0) as usize).skip(index + 1).all(|s| !s["check"].is_object());
    if !last || !check.is_object() || state["mark"].is_null() || !went_back(&state["mark"], now) {
        return Ok(false);
    }
    let base = if state["mark"]["step"] == json!(index) { state["mark"]["base"].as_f64() } else { None };
    Ok(checks::evaluate(check, &snapshot(check)?, base).ok == Some(false))
}

/// Whether the step has been on the page for less time than doing it takes.
fn hurried(state: &Value, now: u64) -> bool {
    const LEAST: u64 = 2;
    state["entered_at"].as_u64().is_some_and(|at| at > 0 && now >= at && now - at < LEAST)
}

/// Next: in Watch mode a step not yet shown plays first; in Your-turn mode it must pass its check.
fn advance(state: &mut Value, lesson: &Value) -> Result<(), PluginError> {
    let index = state["step"].as_u64().unwrap_or(0) as usize;
    let reached = state["reached"].as_i64().unwrap_or(-1);
    let step = &steps(lesson)[index];
    if (index as i64) > reached {
        if trying(state) {
            if step["check"].is_object() {
                let check = check_of(step, state);
                let verdict = checks::evaluate(&check, &snapshot(&check)?, state["base_volume"].as_f64());
                if verdict.ok == Some(false) {
                    state["looked"] = json!(true);
                    return Ok(());
                }
                // Nothing tells us whether they did it, and there was hardly time to: ask once.
                if verdict.ok.is_none() && step["task"].is_string() && state["asked"].is_null() && hurried(state, clock::now()) {
                    state["asked"] = json!(true);
                    return Ok(());
                }
            }
        } else {
            play(step)?;
            state["played"] = json!(index);
        }
        state["reached"] = json!(index);
    }
    if index + 1 < steps(lesson).len() {
        enter(state, lesson, index + 1)
    } else {
        state["finished"] = json!(true);
        Ok(())
    }
}

// ---- the panel ------------------------------------------------------------------------------

/// One paragraph, one row: a list row wraps its own text to the panel's width as a left-aligned
/// paragraph. (Rows of 40 characters each were centered and spaced a row apart, a poem's look.)
fn wrap(text: &str, out: &mut Vec<String>) {
    out.push(text.split_whitespace().collect::<Vec<_>>().join(" "));
}

fn rows(path: &str, lines: &[String], cells: &mut Vec<Datum>) {
    for (i, line) in lines.iter().enumerate() {
        cells.push(Datum { path: format!("{path}/{i:03}/label"), value: Cell::Text(line.clone()) });
    }
}

fn flag(path: &str, on: bool) -> Datum {
    Datum { path: path.into(), value: Cell::Flag(on) }
}

/// "1 body", "2 bodies": `noun` comes in either form.
fn counted_noun(n: i64, noun: &str) -> String {
    let one = match noun.trim_end_matches("ies").trim_end_matches('s') {
        "profile" => "closed shape",
        "bod" => "body",
        "sketche" => "sketch",
        "construction axi" => return format!("{n} construction {}", if n == 1 { "axis" } else { "axes" }),
        other => other,
    };
    match (n, one) {
        (1, _) => format!("1 {one}"),
        (_, "body") => format!("{n} bodies"),
        (_, "sketch") => format!("{n} sketches"),
        _ => format!("{n} {one}s"),
    }
}

/// What a failed check tells the learner: one thing at a time, the first that is missing, since the
/// rest usually follows from it. Volumes stay out of it: "29486.73 mm³ (found 0)" is how the checker
/// knows, not something a beginner can act on.
fn needed(missing: &[String], base_volume: Option<f64>, size_say: Option<&str>, same_say: Option<&str>) -> String {
    const VOLUME: &str = "a total volume of ";
    let Some(first) = missing.iter().find(|m| !m.starts_with(VOLUME)) else {
        let numbers = missing.first().and_then(|m| m.strip_prefix(VOLUME)?.strip_suffix(')')?.split_once(" mm³ (found ")).and_then(|(want, found)| Some((want.parse::<f64>().ok()?, found.parse::<f64>().ok()?)));
        let same = matches!((numbers, base_volume), (Some((_, found)), Some(base)) if (found - base).abs() <= 0.1);
        if let Some(say) = same_say.filter(|_| same).or(size_say.filter(|_| !missing.is_empty())) {
            return format!("Not quite. {say}");
        }
        // Nothing has changed since the step began: a step that edits a part starts out with the
        // "wrong" size, and being told to undo would send the learner back over good work.
        if same {
            return "Still to do: the part hasn't changed since this step began.".into();
        }
        let what = match numbers {
            Some((want, found)) if found < want => "There is less material than there should be",
            Some(_) => "There is more material than there should be",
            None => "The size isn't right",
        };
        return format!("Not quite: {}{}. Compare the sizes with the task; the Undo arrow at the top takes back your last step.", what[..1].to_lowercase(), &what[1..]);
    };
    // Too free although drawn right: it most likely missed the point it should start on.
    if first.starts_with("at most 2 degrees of freedom left") {
        return "Not quite: the shape isn't attached to the point in the task yet. If you just drew it, click the Undo arrow at the top and start exactly on that point.".into();
    }
    // SolidCraft shows no plane names to click on, so say where each one is: between two of the colored lines.
    for (missing, plane) in [
        ("on the XY plane", "Top plane: lying flat, with red and green sides"),
        ("on the XZ plane", "Front plane: upright, with red and blue sides"),
        ("on the YZ plane", "Right plane: upright, with green and blue sides"),
    ] {
        if first == missing {
            return format!("Not quite: this sketch is on another plane. Click the Undo arrow at the top until the sketch is gone, and click the little house (bar at the bottom) so every plane shows. Then start it again on the {plane}.");
        }
    }
    if let Some(plane) = first.strip_prefix("a construction plane made from ") {
        return format!("Not quite: this plane was made from another plane or face. Click the Undo arrow at the top, then make it again. The Browser lists {plane}, too, when you open Origin.");
    }
    if let Some(axis) = first.strip_prefix("a construction plane turned about ") {
        let color = match axis {
            "X" => "red",
            "Y" => "green",
            _ => "blue",
        };
        return format!("Not quite: this plane is turned about another line. Click the Undo arrow at the top, then make it again and choose the {color} line, {axis}, for Axis.");
    }
    if first.starts_with("on a plane at ") {
        return "Not quite: this sketch is on a different face or plane. Click the Undo arrow at the top until the sketch is gone. Press the little house (bar at the bottom), and start again where the task says.".into();
    }
    if first == "the same change in the place the task names" {
        return "Not quite: the size is right, but the place isn't. Click the Undo arrow at the top until your try is gone, then do it where the task says. The little house (bar at the bottom) turns the view back first.".into();
    }
    // A whole sentence comes from the lesson, which knows this step best.
    if first.ends_with('.') {
        return format!("Not quite. {first}");
    }
    if let Some((want, found)) = first.strip_suffix(')').and_then(|m| m.split_once(" thick (found ")) {
        return format!("Not quite: the part is {found} thick, and it should be {want}. Double-click its Extrude icon in History and change Distance.");
    }
    if first == "drawn right against the part" {
        return "Not quite: the shape stands apart from the part or is hidden inside it, so nothing would be added. Click the Undo arrow at the top until your shape is gone, then start it exactly on the edge of the part.".into();
    }
    if first.starts_with("Angle 360 in the ") {
        return "Not quite: it doesn't go all the way around. Double-click the last icon in History, set Angle to 360 and click OK.".into();
    }
    if first.starts_with("a body from (") && missing.len() == 1 && base_volume.is_some_and(|v| v > 0.1) {
        return "Not quite: the part now ends in the wrong place. Click the Undo arrow at the top until your try is gone, then pick only the shape the task names, and compare its sizes.".into();
    }
    // The feature is there (a missing one is named first), but it went the wrong way or met only air.
    for (missing, what) in [("material cut away from the part", "cut material away"), ("material added to the part", "add material")] {
        if first == missing {
            let how = if what.starts_with("cut") { "pick the shape first and then choose Cut. When the preview points away from the part, tick Reverse Direction." } else { "do it again." };
            return format!("Not quite: this step should {what}, and it didn't. Click the Undo arrow at the top until your try is gone, then {how}");
        }
    }
    // Coordinates tell a learner nothing: the lesson's own words say which number to look at.
    if first.contains(" hole at (")
        && let Some(say) = size_say
    {
        return format!("Not quite. {say}");
    }
    if first.contains(" hole at (") {
        return "Not quite: a hole is missing, or its size or place is off. Compare the numbers with the task; the Undo arrow at the top takes back your last step.".into();
    }
    if first.starts_with("a point at (") {
        return "Not quite: a corner or a point isn't in its place. Click the Undo arrow at the top until your try is gone, then draw it again with the numbers in the task.".into();
    }
    if first.starts_with("a body from (") {
        return "Not quite: a part isn't as big as it should be, or not in its place. Compare the numbers with the task; the Undo arrow at the top takes back your last step.".into();
    }
    // One thing too many, or a size typed wrong: say what is there and how to put it right.
    if let Some((want, found)) = first.strip_suffix(')').and_then(|m| m.split_once(" (found ")) {
        if let Some(size) = want.strip_prefix("a dimension of ") {
            return format!("Not quite: a dimension says {found}, but it should be {size}. Double-click its number to change it.");
        }
        let counted = want.strip_prefix("exactly ").or(want.strip_prefix("at most ")).and_then(|w| w.split_once(' '));
        if let Some((n, "profiles")) = counted
            && n == "0"
        {
            return "Not quite: that is a closed shape, and this step doesn't need one. Click the Undo arrow at the top until it is gone, then do the step again.".into();
        }
        // On a face, the face's edges divide what is drawn: too few areas means it stops short of one.
        if let Some((n, "profiles")) = counted
            && let (Ok(n), Ok(found)) = (n.parse::<i64>(), found.parse::<i64>())
            && (1..n).contains(&found)
        {
            return "Not quite: the shape doesn't reach past the edges it should. Compare it with the task, and drag a corner to make it longer.".into();
        }
        if let Some((n, noun)) = counted
            && let (Ok(n), Ok(found)) = (n.parse::<i64>(), found.parse::<i64>())
            && found > n
        {
            let over = if found - n == 1 { "is" } else { "are" };
            let noun = counted_noun(found - n, noun);
            // A body too many is this step's own cut or extrude gone wrong: it has to be made again.
            let then = if noun.contains("bod") { "do the step again" } else { "press Next" };
            return format!("Not quite: there {over} {noun} too many. Click the Undo arrow at the top, then {then}.");
        }
    }
    let first = first.replace("profile", "closed shape");
    if first == "at least 2 sketches (found 1)" {
        return "Not quite: the new sketch is gone, maybe by Cancel. Press Back until the step that starts it, and make it again.".into();
    }
    // A task gives a circle's diameter, so its radius alone would only puzzle.
    if let Some(r) = first.strip_prefix("a circle or arc with a radius of ").and_then(|r| r.strip_suffix(" mm")?.parse::<f64>().ok()) {
        return format!("Still needed: a circle or arc {} mm across (radius {r} mm).", r * 2.0);
    }
    // Some of it there: how many to go.
    if let Some((want, found)) = first.strip_suffix(')').and_then(|m| m.split_once(" (found "))
        && let Some((n, noun)) = want.strip_prefix("exactly ").or(want.strip_prefix("at least ")).and_then(|w| w.split_once(' '))
        && let (Ok(n), Ok(found)) = (n.parse::<i64>(), found.parse::<i64>())
        && (1..n).contains(&found)
    {
        // A single line is most likely left over: "3 more lines" would send them the long way round.
        if (n, noun, found) == (4, "lines", 1) {
            return "Still needed: a rectangle.".into();
        }
        return format!("Still needed: {}.", counted_noun(n - found, noun).replacen(' ', " more ", 1));
    }
    // Nothing of it there yet: how many is enough said; "exactly" and "at least" only add words.
    let first = match first.strip_suffix(" (found 0)") {
        Some(want) => want.strip_prefix("exactly ").or(want.strip_prefix("at least ")).unwrap_or(want),
        None => first.as_str(),
    };
    if first == "a sketch open for editing" {
        return "Still needed: a sketch. Press New Sketch, then choose the place the task names.".into();
    }
    if first == "4 lines" {
        return "Still needed: a shape with 4 sides, like a rectangle.".into();
    }
    format!("Still needed: {first}.")
}

const DONE: &str = "✓ Done. Press Next.";
/// The same where the app goes on by itself (see `go_on`).
#[cfg(feature = "next")]
const DONE_AUTO: &str = "✓ Done";
/// The step waits for them. Something always stands on this line, so nothing under it jumps.
#[cfg(feature = "next")]
const YOUR_TURN: &str = "Your turn.";
/// Their turn, on a step only Next can judge.
#[cfg(feature = "next")]
const THEN_NEXT: &str = "Your turn. Press Next when it's done.";
const SHOWN: &str = "✓ We did this step for you. Press Next.";
/// Where the app doesn't tell what the view shows, the learner has to judge these steps.
const LOOK: &str = "Did that? Press Next.";
const ASK: &str = "Not done yet? Try it first. To go on anyway, press Next again.";
/// These words may stay after OK, when the host skips the redraw, so they have to hold then too.
const EDITING: &str = "An earlier step is open. Click OK in its box, then press Next. No box to see? Drag the end mark in History back to the far right.";
/// The step goes on in a sketch that Undo took away.
const SKETCH_GONE: &str = "That was one Undo too many. Click Redo, right beside Undo, once: your sketch comes back.";
/// The step goes on in a sketch that is finished.
const REOPEN: &str = "Your sketch is closed. To open it again, double-click it in the History bar at the bottom.";
const SKETCH_OPEN: &str = "A sketch is open. When it is the way you want it, click Finish Sketch.";

/// Show me was pressed over the learner's own try.
const IN_THE_WAY: &str = "Something from your own try is still there, so ours doesn't fit. Click the Undo arrow at the top until your try is gone, then press Show me again.";

/// The design holds less than the step began with.
const TOO_FAR_BACK: &str = "That was one Undo too many. Click Redo, right beside Undo, until the part is back.";

/// The drawing is right and only Finish Sketch is left. No event reports that click, so the words stay true after it.
const FINISH_LEFT: &str = "Click Finish Sketch, then press Next.";

fn only_finish_left(missing: &[String]) -> bool {
    matches!(missing, [one] if one == "the sketch finished")
}

/// The kinds of the steps made since this one began, sketches left out.
fn made_since(had: Option<u64>, inspect: &Value) -> Option<Vec<&str>> {
    Some(inspect["timeline"].as_array()?.get(had? as usize..)?.iter().filter_map(|f| f["type"].as_str()).filter(|t| t.ends_with("Feature")).collect())
}

/// The kind of step made since this one began (`had` steps in History then) that the check doesn't ask for: a
/// Chamfer where a Fillet belongs, or a second Fillet on top of a first try. Only for a check that names the kinds it wants.
fn not_asked_for(check: &Value, had: Option<u64>, inspect: &Value) -> Option<String> {
    let parts = check["all"].as_array().map_or_else(|| std::slice::from_ref(check), Vec::as_slice);
    let wanted: Vec<&str> = parts.iter().filter(|c| c["kind"] == "feature").map(|c| c["type"].as_str()).collect::<Option<_>>()?;
    if wanted.is_empty() {
        return None;
    }
    let made = made_since(had, inspect)?;
    let (what, kind) = match made.iter().find(|t| !wanted.contains(t)) {
        Some(other) => ("a new", *other),
        None => ("a second new", *made.get(1)?),
    };
    let mut name = String::new();
    for c in kind.trim_end_matches("Feature").chars() {
        if c.is_uppercase() && !name.is_empty() {
            name.push(' ');
        }
        name.push(c);
    }
    Some(format!("{what} {name}"))
}

/// The lesson's own words for a part of the wrong size (`size_say`), or one the step didn't change (`same_say`).
fn says<'a>(check: &'a Value, key: &str) -> Option<&'a str> {
    check[key].as_str().or_else(|| check["all"].as_array()?.iter().find_map(|c| says(c, key)))
}

/// One line, or none: done, or what is wrong once Next was pressed and refused. Before that the page says only
/// what to do.
fn how_it_stands(state: &Value, check: &Value, seen: &checks::Snapshot, verdict: checks::Verdict) -> Vec<String> {
    let mut out = Vec::new();
    let other = if verdict.ok == Some(false) { not_asked_for(check, state["had"].as_u64(), &seen.inspect) } else { None };
    match verdict.ok {
        Some(true) => out.push(DONE.into()),
        None if state["asked"] == true => out.push(ASK.into()),
        None if !cfg!(feature = "next") && !checks::reads_design(check) => out.push(LOOK.into()),
        None => {}
        // Their Undo went past their own try, into what the step began with.
        Some(false) if state["had"].as_u64().is_some_and(|had| seen.inspect["timeline"].as_array().is_some_and(|t| (t.len() as u64) < had)) => wrap(TOO_FAR_BACK, &mut out),
        // Or past the sketch they were drawing in.
        Some(false) if state["drawing"].as_u64().is_some_and(|had| seen.inspect["active_sketch"].is_null() && (seen.inspect["sketches"].as_array().map_or(0, Vec::len) as u64) < had) => wrap(SKETCH_GONE, &mut out),
        Some(false) if state["show_missed"] == true => wrap(IN_THE_WAY, &mut out),
        // A whole shape of another kind: no more work makes it the right one.
        Some(false) if wrong_shape(&state["drew"], check, seen).is_some() => wrap(&wrong_shape(&state["drew"], check, seen).unwrap_or_default(), &mut out),
        // Quiet while they work; once this step's try is in History, they hear how it went without asking.
        Some(false) if state["looked"] != true && !typed_wrong(check, &verdict.missing) && made_since(state["had"].as_u64(), &seen.inspect).is_none_or(|m| m.is_empty()) => {}
        // They finished the sketch before its last step, or saved it and came back.
        Some(false) if seen.inspect["active_sketch"].is_null() && checks::tells_of_work(check) && verdict.missing.iter().any(|m| m == "a sketch open for editing") && seen.inspect["sketches"].as_array().is_some_and(|s| !s.is_empty()) => wrap(REOPEN, &mut out),
        Some(false) if only_finish_left(&verdict.missing) => out.push(FINISH_LEFT.into()),
        Some(false) if checks::sketch_in_the_way(check, &seen.inspect) => wrap(SKETCH_OPEN, &mut out),
        Some(false) if checks::being_edited(check, seen, state["base_volume"].as_f64()) => wrap(EDITING, &mut out),
        Some(false) if other.is_some() => {
            wrap(&format!("Not quite: there is {}, and this step doesn't need it. Click the Undo arrow at the top until your tries are gone, then do the step again.", other.unwrap_or_default()), &mut out)
        }
        Some(false) if on_wrong_sheet(check, seen).is_some() => wrap(&on_wrong_sheet(check, seen).unwrap_or_default(), &mut out),
        Some(false) => wrap(&needed(&verdict.missing, state["base_volume"].as_f64(), says(check, "size_say"), says(check, "same_say")), &mut out),
    }
    out
}

/// They drew a circle where lines are asked for, or lines where a circle is: names both.
fn wrong_shape(before: &Value, check: &Value, seen: &checks::Snapshot) -> Option<String> {
    let before = before["ids"].as_array().filter(|_| check["kind"] == "sketch" && check["active"] == true && before["sketch"] == seen.inspect["active_sketch"])?;
    let curves = seen.sketches.iter().find(|s| s["id"] == seen.inspect["active_sketch"])?["curves"].as_array()?;
    let count = |kind: &str, own: bool| curves.iter().filter(|c| c["type"] == kind && !(own && before.contains(&c["id"]))).count() as u64;
    let short = |field: &str, kind: &str| Some(&check[field]).and_then(|n| n["min"].as_u64().or(n["equals"].as_u64())).filter(|want| count(kind, false) < *want);
    let said = |drew: &str, needs: &str| Some(format!("You drew {drew}, and this step needs {needs}. Press Show me, and we put it right."));
    match (count("line", true), count("circle", true)) {
        (0, 1..) => said("a circle", if short("lines", "line")? < 4 { "a line" } else { "a rectangle" }),
        (1.., 0) => short("circles", "circle").and_then(|_| said("lines", "a circle")),
        _ => None,
    }
}

/// For a step that starts a sketch: which of the three sheets they picked, and which it should be.
fn on_wrong_sheet(check: &Value, seen: &checks::Snapshot) -> Option<String> {
    let sheet = |plane: &str| match plane {
        "XY" => Some("lying flat"),
        "XZ" => Some("that stands up in front"),
        "YZ" => Some("standing at the side"),
        _ => None,
    };
    if !checks::starts_sketch(check) {
        return None;
    }
    let parts = check["all"].as_array().map_or_else(|| std::slice::from_ref(check), Vec::as_slice);
    let want = parts.iter().find(|c| c["kind"] == "sketch" && c["offset"].as_f64().unwrap_or(0.0) == 0.0)?["plane"].as_str()?;
    let open = seen.sketches.iter().find(|s| s["id"] == seen.inspect["active_sketch"])?;
    let got = checks::plane_name(&open["plane"], 0.0).filter(|got| *got != want)?;
    Some(format!("You picked the sheet {}. This one goes on the sheet {}. Press Show me, and we put it right.", sheet(got)?, sheet(want)?))
}

/// Whether all that's wrong is a number they typed or the place they drew at: the dimension is there with another
/// value, the shape is pinned as far as the step asks, but in another place or size, every line the step counts is
/// drawn and only its place is wrong (the lesson's own sentences end in a period), or a sketch is open elsewhere.
fn typed_wrong(check: &Value, missing: &[String]) -> bool {
    let Some(first) = missing.first() else { return false };
    if first.starts_with(checks::OTHER_WAY) || first.starts_with(checks::OTHER_SIDE) {
        return true;
    }
    if checks::starts_sketch(check) && missing.iter().all(|m| m.starts_with("on a plane at ") || m.starts_with("on the ")) {
        return true;
    }
    let free = |m: &String| m.contains("degrees of freedom left") || m.contains("degree of freedom left");
    if check["outline"].is_object() && missing.iter().any(|m| m.ends_with('.')) && missing.iter().all(|m| m.ends_with('.') || free(m)) {
        return true;
    }
    let pinned = check["dof"].is_object() && !missing.iter().any(free);
    (first.starts_with("a dimension of ") && first.contains("(found ")) || pinned && (first.ends_with('.') || first.starts_with("a circle or arc with a radius of "))
}

/// The status line under the lesson text, from the step's check against the live design.
fn status(state: &Value, lesson: Option<&Value>) -> Result<Vec<String>, PluginError> {
    let mut out = Vec::new();
    let Some(lesson) = lesson else {
        return Ok(out);
    };
    if state["finished"] == true {
        return Ok(out);
    }
    if now_you(state) {
        // What the last press found. Nothing is judged before one.
        out.extend(state["said"].as_str().map(str::to_string));
        return Ok(out);
    }
    let index = state["step"].as_u64().unwrap_or(0) as usize;
    let reached = state["reached"].as_i64().unwrap_or(-1);
    if !trying(state) {
        return Ok(out);
    }
    if (index as i64) <= reached {
        if steps(lesson)[index]["task"].is_string() {
            out.push(if state["shown"] == true { SHOWN } else { DONE }.into());
        }
        return Ok(out);
    }
    let check = &state["check"];
    // We just turned the view away; the app shows it only after this run.
    if !check.is_object() || state["turned_away"] == true {
        return Ok(out);
    }
    let seen = snapshot(check)?;
    out = how_it_stands(state, check, &seen, checks::evaluate(check, &seen, state["base_volume"].as_f64()));
    Ok(out)
}

/// The words of a step: `head` is its title and what to do, at most two short sentences in the first ten
/// lessons, and `tail` is what the learner asked for, a hint or the reason. How the step stands goes between.
/// Kept in state, so the listener can redraw the page with a fresh status and no course.
fn page(state: &Value, course: &Value, people: &People) -> (Vec<String>, Vec<String>) {
    let mut head = Vec::new();
    let mut tail = Vec::new();
    let named = |lesson: &Value| format!("Lesson {}: {}", lesson["number"], lesson["title"].as_str().unwrap_or_default());
    if let Some(blocked) = state["blocked"].as_str().and_then(|id| lesson_by_id(course, id)) {
        if now_you(state) {
            head.push(title_now_you(blocked));
            wrap("Choose File > New Design, then press Start.", &mut head);
            return (head, tail);
        }
        head.push(named(blocked));
        let last = people.progress["lessons"][blocked["id"].as_str().unwrap_or_default()]["last"].as_u64().unwrap_or(0);
        if last > 0 && !progress::is_done(&people.progress, blocked["id"].as_str().unwrap_or_default()) {
            wrap(&format!("Choose File > New Design, then press Start. We build your part up to step {} again.", landing(blocked, last as usize) + 1), &mut head);
        } else {
            wrap("Choose File > New Design, then press Start.", &mut head);
        }
        if state["offer"] == true {
            wrap(OFFER, &mut head);
        }
    } else if let Some(lesson) = state["lesson"].as_str().and_then(|id| lesson_by_id(course, id)) {
        if now_you(state) {
            if state["finished"] != true {
                return page_now_you(state, lesson, &lesson["id"].as_str().and_then(challenge).unwrap_or(Value::Null));
            }
            head.push("You made it without the steps".into());
            wrap("Your part has the right shape and size. The Lessons tab now shows a second check mark for it.", &mut head);
            wrap(state["after"].as_str().unwrap_or("Pick another in the Lessons tab."), &mut head);
            return (head, tail);
        }
        if state["finished"] == true {
            head.push(format!("Lesson {} done", lesson["number"]));
            if let Some(outro) = lesson["outro"].as_str() {
                wrap(outro, &mut head);
            }
            wrap(state["after"].as_str().unwrap_or("Pick another in the Lessons tab."), &mut head);
            if state["offer"] == true {
                wrap(OFFER, &mut head);
            }
            return (head, tail);
        }
        let all = steps(lesson);
        let step = &all[(state["step"].as_u64().unwrap_or(0) as usize).min(all.len().saturating_sub(1))];
        if choosing(state, step) {
            head.push(MOUSE_OR_TOUCHPAD.into());
            wrap("What do you use with this computer? The Learners tab lets you switch later.", &mut head);
            return (head, tail);
        }
        let step = &fitted(state, step);
        head.push(step["title"].as_str().unwrap_or_default().into());
        if cfg!(feature = "next") && state["lines"].is_array() {
            let done = state["step"].as_i64().unwrap_or(0) <= state["reached"].as_i64().unwrap_or(-1);
            head.extend(ticked(&state["lines"], if done { &Value::Null } else { &state["tool"] }, done));
        } else {
            wrap(words(state, step), &mut head);
        }
        let hints = step["hints"].as_array().map(Vec::as_slice).unwrap_or(&[]);
        let shown = (state["hints"].as_u64().unwrap_or(0) as usize).min(hints.len());
        if shown > 0 && trying(state) {
            wrap(&format!("Hint {shown} of {}: {}", hints.len(), hints[shown - 1].as_str().unwrap_or_default()), &mut tail);
        }
        if state["why"] == true {
            tail.extend(reasons(state, step, course));
        }
        if state["offer"] == true && tail.is_empty() {
            wrap(OFFER_FIRST, &mut tail);
        }
    } else {
        match course["lessons"].as_array().is_some_and(|l| !l.is_empty()).then(|| resume_point(people, course)) {
            Some((id, step)) if step > 0 || course["lessons"][0]["id"] != id.as_str() || people.progress["lessons"].as_object().is_some_and(|l| !l.is_empty()) => {
                head.push("Welcome back".into());
                let next = lesson_by_id(course, &id).map(named).unwrap_or_default();
                wrap(&format!("Press Start to go on with {}.", next.replacen("Lesson", "lesson", 1)), &mut head);
            }
            _ => {
                head.push("SolidCraft Learn".into());
                wrap("Press Start for lesson 1.", &mut head);
            }
        }
    }
    (head, tail)
}

/// What a step says before anyone asks: the task, or the short version of what to look at. In Watch, and in a
/// lesson not shortened yet, the explanation.
fn words<'a>(state: &Value, step: &'a Value) -> &'a str {
    let task = step["task"].as_str().filter(|_| trying(state));
    task.or(step["short"].as_str()).or(step["narration"].as_str()).unwrap_or_default()
}

/// Behind the Why button: the explanation, unless the page already says it, and the new words.
fn reasons(state: &Value, step: &Value, course: &Value) -> Vec<String> {
    let mut out = Vec::new();
    let narration = step["narration"].as_str().unwrap_or_default();
    if words(state, step) != narration {
        wrap(narration, &mut out);
    }
    // The first ten lessons explain a word where they use it; a list of terms ran out of the panel.
    if trying(state) && state["lesson"].as_str().and_then(|id| lesson_by_id(course, id)).is_some_and(|l| l["number"].as_u64().is_some_and(|n| n <= 10)) {
        return out;
    }
    for id in step["introduces"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
        if let Some(concept) = course["concepts"].as_array().and_then(|c| c.iter().find(|c| &c["id"] == id)) {
            wrap(&format!("{}: {}", concept["term"].as_str().unwrap_or_default(), concept["definition"].as_str().unwrap_or_default()), &mut out);
        }
    }
    out
}

/// What a picture's name has more in the light theme.
#[cfg(feature = "next")]
fn light(state: &Value) -> &'static str {
    if state["theme"] == "light" { ".light" } else { "" }
}

/// The picture on the page, as {file, alt}: a step's own (tools/step-pictures.mjs), else the lesson's finished
/// design on its first and last steps (tools/lesson-pictures.mjs), and the welcome picture when no lesson is open.
#[cfg(feature = "next")]
fn picture(state: &Value, course: &Value) -> Value {
    // Waiting for an empty design, or about to: where to get one.
    if !state["blocked"].is_null() || state["finished"] == true && state["after"].as_str().is_some_and(|s| s.contains("File >")) {
        return json!({"file": format!("pictures/new-design{}.png", light(state)), "alt": "File, then New Design, in the menu at the top left"});
    }
    let Some(lesson) = state["lesson"].as_str().and_then(|id| lesson_by_id(course, id)) else {
        return json!({"file": controls::WELCOME, "alt": controls::WELCOME_ALT});
    };
    let id = lesson["id"].as_str().unwrap_or_default();
    let whole = || json!({"file": format!("pictures/lessons/{id}.png"), "alt": format!("What lesson {} makes: {}", lesson["number"], lesson["title"].as_str().unwrap_or_default())});
    if now_you(state) {
        return whole();
    }
    let index = state["step"].as_u64().unwrap_or(0) as usize;
    let step = &steps(lesson)[index.min(steps(lesson).len() - 1)];
    if state["finished"] != true && choosing(state, step) {
        return json!({"file": format!("pictures/mouse-or-touchpad{}.png", light(state)), "alt": MOUSE_OR_TOUCHPAD});
    }
    if state["finished"] != true && step["picture"].is_object() {
        return json!({"file": step_picture(state, id, step["id"].as_str().unwrap_or_default(), STEP_PICTURES), "alt": step["title"]});
    }
    if index != 0 && index + 1 < steps(lesson).len() {
        return Value::Null;
    }
    whole()
}

/// Every file in pictures/steps, one on a line, from build.rs.
#[cfg(feature = "next")]
const STEP_PICTURES: &str = include_str!(concat!(env!("OUT_DIR"), "/step-pictures.txt"));

/// The step's picture that looks most like the learner's screen: for the touchpad, for a view control with named
/// sides, and in the light theme, where there is one.
#[cfg(feature = "next")]
fn step_picture(state: &Value, lesson: &str, step: &str, files: &str) -> String {
    let kind = if state["device"] == "touchpad" {
        ".touchpad"
    } else if state["navigator"].as_str().is_some_and(|n| n != "axes") {
        ".cube"
    } else {
        ""
    };
    let light = light(state);
    let named = [(kind, light), (kind, ""), ("", light), ("", "")].map(|(kind, light)| format!("{lesson}/{step}{kind}{light}.png"));
    let file = named.iter().find(|n| files.lines().any(|f| f == n.as_str())).unwrap_or(&named[3]);
    format!("pictures/steps/{file}")
}

#[cfg(not(feature = "next"))]
fn picture(_state: &Value, _course: &Value) -> Value {
    Value::Null
}

/// Status lines are at most this many rows.
const STATUS_ROWS: usize = 4;

fn say_rows(state: &Value, status: Vec<String>, redraw: bool, cells: &mut Vec<Datum>) {
    let part = |i: usize| -> Vec<String> { state["page"][i].as_array().map(|a| a.iter().map(|l| l.as_str().unwrap_or_default().to_string()).collect()).unwrap_or_default() };
    let mut status = status;
    if status.len() > STATUS_ROWS {
        status.truncate(STATUS_ROWS);
        status[STATUS_ROWS - 1].push_str(" …");
    }
    #[cfg(feature = "next")]
    {
        // Three parts with the picture and the buttons between them (controls.rs).
        let _ = redraw;
        rows("/say", &part(0), cells);
        for (path, key) in [("/where", "where"), ("/goal", "goal")] {
            cells.push(Datum { path: path.into(), value: Cell::Text(state[key].as_str().unwrap_or_default().into()) });
        }
        match view(state) {
            View::Turn if status.is_empty() => status.push(waiting(state).into()),
            View::NowYou if status.is_empty() => status.push(YOUR_TURN.into()),
            _ => {}
        }
        if view(state) == View::Turn && goes_on(state) {
            status.iter_mut().for_each(|l| *l = without_next(l));
        }
        rows("/status", &status, cells);
        rows("/more", &part(1), cells);
    }
    #[cfg(not(feature = "next"))]
    {
        let mut lines = part(0);
        lines.extend(status);
        lines.extend(part(1));
        // Rows stand 16 px apart as it is, and a blank one is an empty box to whoever points at it. The
        // list comes last in the panel, so it may be as short as its words: then it can't stay scrolled
        // down when the next step comes.
        lines.retain(|l| !l.is_empty());
        // The listener can only overwrite rows: a status that went away leaves one row too many, so blank it.
        if redraw && lines.len() == part(0).len() + part(1).len() {
            lines.push(String::new());
        }
        rows("/say", &lines, cells);
    }
}

/// Which buttons the page needs. Only the next build can show and hide them.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum View {
    /// No lesson under way: Start.
    Welcome,
    /// What do they move the view with? Mouse and Touchpad.
    Choose,
    /// SolidCraft does the steps: Next.
    Watch,
    /// The learner's own step, not done yet: Next, which also checks it, Hint and Show me.
    Turn,
    /// Their step is done, or there is nothing to do in it: Next.
    Read,
    /// The whole part without steps: Check and Hint.
    NowYou,
}

fn view(state: &Value) -> View {
    if state["lesson"].is_null() || !state["blocked"].is_null() || state["finished"] == true {
        View::Welcome
    } else if now_you(state) {
        View::NowYou
    } else if !trying(state) {
        View::Watch
    } else if state["choosing"] == true {
        View::Choose
    } else if state["step"].as_i64().unwrap_or(0) > state["reached"].as_i64().unwrap_or(-1) && (checks::reads_design(&state["check"]) || state["auto"] == true) && state["check"].is_object() && !state["stood"][0].as_str().is_some_and(|s| s.starts_with('✓')) {
        View::Turn
    } else {
        View::Read
    }
}

/// Whether the app presses Next once this step's check passes: it can, and a read entry can judge the check.
fn goes_on(state: &Value) -> bool {
    state["auto"] == true && !now_you(state) && checks::readable(&state["check"])
}

/// Whether a turned view is worth a look. For a step about the view it is; and for one that moves on by itself, since
/// opening a sketch turns the view, which drops the app's promise to press Next: it has to be asked again.
#[cfg(feature = "next")]
fn hears_the_view(now: &Value) -> bool {
    checks::needs(&now["check"]).camera || goes_on(now)
}

/// The same words for a step that moves on by itself: nobody has to press anything after a repair, and the button
/// there is called Check.
#[cfg(feature = "next")]
fn without_next(line: &str) -> String {
    line.replace(", then press Next.", ".").replace("press Next", "press Check").replace("Press Next", "Press Check")
}

/// What the page says while the step is still to do.
#[cfg(feature = "next")]
fn waiting(state: &Value) -> &'static str {
    if state["auto"] != true || goes_on(state) { YOUR_TURN } else { THEN_NEXT }
}

fn render(state: &Value, course: &Value, people: &People) -> Result<(), PluginError> {
    let cells = render_cells(state, course, people)?;
    #[cfg(feature = "next")]
    {
        // What a new panel shows, in this design or another: where to go on, and Start. Stored values are JSON,
        // so the lines go in as one JSON string.
        let mut rest = state.clone();
        for key in ["lesson", "blocked", "finished", "check", "stood", "where", "goal", "lines", "choosing", "offer"] {
            rest[key] = Value::Null;
        }
        let (mut head, tail) = page(&rest, course, people);
        // They were just sent to File > New Design: the new design's panel goes on from there.
        let next = if state["finished"] == true { Some(resume_point(people, course).0).filter(|id| !progress::is_done(&people.progress, id)) } else { None };
        if let Some(lesson) = state["blocked"].as_str().or(next.as_deref()).and_then(|id| lesson_by_id(course, id)) {
            let waits = now_you(state) && state["blocked"].is_string();
            head = vec![if waits { title_now_you(lesson) } else { format!("Lesson {}: {}", lesson["number"], lesson["title"].as_str().unwrap_or_default()) }, "Now press Start.".into()];
        }
        rest["page"] = json!([head, tail]);
        keep("panel", &Value::String(panel_lines(&host::bound(&render_cells(&rest, course, people)?))).to_string())?;
    }
    #[cfg(feature = "next")]
    keep("here", &Value::String(panel_lines(&host::bound(&cells))).to_string())?;
    let picture = state["picture"]["file"].as_str().map(|f| (f, state["picture"]["alt"].as_str().unwrap_or_default()));
    host::panel(&cells, picture, view(state), goes_on(state))?;
    #[cfg(feature = "next")]
    {
        // A host without the control, or with it out of sight, draws nothing; that is no error.
        let target = pointer(state, course);
        let _ = craft::host::guidance::point_at(PANEL, target.as_deref());
    }
    Ok(())
}

/// The host control to outline for this step: the first of the step's own `points_at`, in either
/// mode; else, while the learner does a task step themselves, the first command of its demo (New
/// Sketch, Extrude, Fillet ...). Using the control, or any other page, clears the outline.
#[cfg(feature = "next")]
fn pointer(state: &Value, course: &Value) -> Option<String> {
    if state["finished"] == true || !state["blocked"].is_null() || now_you(state) {
        return None;
    }
    let lesson = lesson_by_id(course, state["lesson"].as_str()?)?;
    let index = state["step"].as_u64()? as usize;
    let step = steps(lesson).get(index)?;
    if let Some(first) = step["points_at"].as_array().and_then(|p| p.first()).and_then(Value::as_str) {
        return Some(first.to_string());
    }
    if !trying(state) || step["task"].is_null() || step["auto"] == true || (index as i64) <= state["reached"].as_i64().unwrap_or(-1) {
        return None;
    }
    // Only where the learner clicks the same button: not the Cancel of a demo that clears their attempt first, and
    // not Parameters, when the lesson sends them to History.
    step["demo"].as_array()?.iter().find_map(|a| a["command"].as_str()).filter(|c| (c.starts_with("solid.") || c.starts_with("sketch.")) && *c != "sketch.cancel").map(str::to_string)
}

/// The panel's cells as lines a new panel's on_show can read back within a listener's small
/// fuel budget, without the course or a JSON parser: `path<TAB>kind<TAB>value`, kind T for text,
/// F for a flag, N for a number. Tabs and line breaks in text become spaces.
#[cfg(feature = "next")]
fn panel_lines(cells: &[Datum]) -> String {
    let mut out = String::new();
    for d in cells {
        let (kind, value) = match &d.value {
            Cell::Text(s) => ("T", s.replace(['\t', '\n', '\r'], " ")),
            Cell::Flag(b) => ("F", if *b { "1".into() } else { "0".into() }),
            Cell::Number(x) => ("N", x.to_string()),
            _ => continue,
        };
        out.push_str(&d.path);
        out.push('\t');
        out.push_str(kind);
        out.push('\t');
        out.push_str(&value);
        out.push('\n');
    }
    out
}

/// The cells panel_lines saved.
#[cfg(feature = "next")]
fn panel_cells(lines: &str) -> Vec<Datum> {
    lines
        .lines()
        .filter_map(|line| {
            let mut parts = line.splitn(3, '\t');
            let (path, kind, value) = (parts.next()?, parts.next()?, parts.next()?);
            let value = match kind {
                "T" => Cell::Text(value.into()),
                "F" => Cell::Flag(value == "1"),
                "N" => Cell::Number(value.parse().ok()?),
                _ => return None,
            };
            Some(Datum { path: path.into(), value })
        })
        .collect()
}

/// "number<TAB>title" for every lesson, from build.rs: the Lessons tab is full before Start is pressed.
#[cfg(feature = "next")]
const TITLES: &str = include_str!(concat!(env!("OUT_DIR"), "/titles.txt"));

/// The panel for someone who has never pressed Start. It reads no lessons: a listener's fuel is too small.
#[cfg(feature = "next")]
fn first_look() -> Result<Vec<Datum>, PluginError> {
    let people = People { learners: json!({"list": []}), progress: json!({}), changed: false };
    let mut state = json!({"mode": "try", "done": {}});
    let course = json!({"lessons": []});
    let (mut head, tail) = page(&state, &course, &people);
    // Another version of the plugin was here before, with their progress. Reading how far takes the course.
    // Someone just added has none, and starts like anyone new.
    let mine = match get_json("learners")? {
        Some(learners) => get_json(&format!("p.{}", progress::current(&learners)))?.unwrap_or(Value::Null),
        None => Value::Null,
    };
    if has_begun(&mine) {
        head = vec!["Welcome back".into(), "Press Start to go on where you stopped.".into()];
    }
    state["page"] = json!([head, tail]);
    let mut cells = render_cells(&state, &course, &people)?;
    for line in TITLES.lines() {
        if let Some((n, title)) = line.split_once('\t') {
            let n = n.parse().unwrap_or(0);
            cells.push(Datum { path: format!("/lessons/{n:02}/label"), value: Cell::Text(lesson_row(n, title, "")) });
        }
    }
    Ok(cells)
}

/// Whether this progress holds any lesson begun or finished.
#[cfg(feature = "next")]
fn has_begun(progress: &Value) -> bool {
    progress["at"].is_string() || progress["done"].as_str().is_some_and(|d| !d.is_empty()) || progress["done"].as_object().is_some_and(|d| !d.is_empty())
}

fn lesson_row(n: u64, title: &str, end: &str) -> String {
    format!("{n}. {title}{end}")
}

/// After a lesson's title in the list: one mark for the lesson, a second for its part made without the steps.
fn marks(done: bool, again: bool) -> &'static str {
    match (done, again) {
        (_, true) => "  ✓✓",
        (true, false) => "  ✓",
        (false, false) => "",
    }
}

/// Every cell of the panel for this state.
fn render_cells(state: &Value, course: &Value, people: &People) -> Result<Vec<Datum>, PluginError> {
    let mut cells = Vec::new();
    let lesson = state["lesson"].as_str().and_then(|id| lesson_by_id(course, id));
    let blocked = state["blocked"].as_str().and_then(|id| lesson_by_id(course, id));
    cells.push(flag("/can_now_you", state["offer"] == true));
    if now_you(state) {
        cells.push(flag("/can_hint", blocked.is_none() && lesson.is_some() && state["finished"] != true));
    } else if blocked.is_none()
        && let Some(lesson) = lesson
    {
        let all = steps(lesson);
        let index = (state["step"].as_u64().unwrap_or(0) as usize).min(all.len().saturating_sub(1));
        let choosing = state["choosing"] == true;
        let step = &fitted(state, &all[index]);
        host::highlight(&step["points_at"]);
        let shown = state["hints"].as_u64().unwrap_or(0) as usize;
        let reached = state["reached"].as_i64().unwrap_or(-1);
        let open = (index as i64) > reached && state["finished"] != true;
        cells.push(flag("/can_back", index > 0));
        cells.push(flag("/can_why", !choosing && state["finished"] != true && !reasons(state, step, course).is_empty()));
        cells.push(flag("/can_show", trying(state) && open && step["task"].is_string() && step["demo"].as_array().is_some_and(|d| !d.iter().any(|a| a["camera"].is_object()) || d.iter().any(edits))));
        let hints = step["hints"].as_array().map(Vec::len).unwrap_or(0);
        cells.push(flag("/can_hint", trying(state) && open && if cfg!(feature = "next") { hints > 0 } else { shown < hints }));
    }
    let status_lines: Vec<String> = serde_json::from_value(state["stood"].clone()).unwrap_or_default();
    say_rows(state, status_lines, false, &mut cells);
    for lesson in course["lessons"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
        let id = lesson["id"].as_str().unwrap_or_default();
        let marks = marks(progress::is_done(&people.progress, id), progress::is_again(&people.progress, id));
        let n = lesson["number"].as_u64().unwrap_or(0);
        let here = blocked.is_none() && state["finished"] != true && lesson["id"] == state["lesson"];
        let label = match here {
            true if now_you(state) => format!("▶ {}", lesson_row(n, lesson["title"].as_str().unwrap_or_default(), "  (Now you)")),
            true => format!("▶ {}", lesson_row(n, lesson["title"].as_str().unwrap_or_default(), &format!("  (step {} of {})", state["step"].as_u64().unwrap_or(0) + 1, steps(lesson).len()))),
            false => lesson_row(n, lesson["title"].as_str().unwrap_or_default(), marks),
        };
        cells.push(Datum { path: format!("/lessons/{n:02}/label"), value: Cell::Text(label) });
    }
    let total = course["lessons"].as_array().map(Vec::len).unwrap_or(0);
    let current = progress::current(&people.learners);
    for l in people.learners["list"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
        let id = l["id"].as_str().unwrap_or_default();
        let who = l["name"].as_str().unwrap_or_default();
        let label = if id == current {
            let done = course["lessons"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter().filter(|x| progress::is_done(&people.progress, x["id"].as_str().unwrap_or_default())).count();
            format!("▶ {who}  ({done} of {total} lessons)")
        } else {
            format!("   {who}")
        };
        cells.push(Datum { path: format!("/learners/{id}/label"), value: Cell::Text(label) });
    }
    cells.push(Datum { path: "/me/name".into(), value: Cell::Text(learner_name(people)) });
    let mut note = Vec::new();
    wrap(state["note"].as_str().unwrap_or(WHO), &mut note);
    rows("/who", &note, &mut cells);
    cells.push(flag("/can_remove", progress::count(&people.learners) > 1));
    cells.push(flag("/watching", usual(state) == "watch"));
    cells.push(flag("/doing", usual(state) != "watch"));
    #[cfg(feature = "next")]
    {
        let on = user_storage::get(log::ON)?.is_some();
        cells.push(flag("/log_on", on));
        cells.push(flag("/log_off", !on));
        cells.push(flag("/log_kept", user_storage::get(log::KEY)?.is_some()));
    }
    #[cfg(feature = "next")]
    for (path, other) in [("/not_mouse", "mouse"), ("/not_touchpad", "touchpad")] {
        cells.push(flag(path, state["device"] != other));
    }
    Ok(cells)
}

/// What changes whenever a check could, from any `document.inspect`: when it is as before, so is the answer.
fn fingerprint(inspect: &Value) -> Value {
    // The token has every edit, Undo and Redo in it, but not a sketch opened or finished.
    let token = design_state::get_token().ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null);
    json!({"token": token, "sketch": inspect["active_sketch"], "marker": inspect["marker"]})
}

/// A drawing, an exploded view and the like can't be judged after a change, only at a press. What the
/// last Next found is still named then: a change, Undo included, may not have mended it.
fn last_check(state: &Value, check: &Value, ok: Option<bool>) -> Option<String> {
    if ok.is_some() || state["looked"] != true || !checks::reads_design(check) {
        return None;
    }
    let said = state["stood"].as_array()?.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(" ");
    (said.starts_with("Not quite") || said.starts_with("Still ")).then(|| format!("Last check: {said} Press Next to check again."))
}

/// The listener's refresh: how the step stands, from the check kept in state, so it parses no course and reads only
/// what that check needs. What it returns is this run's reply: once the step is done, that Next should be pressed.
/// `late` is set when the learner has been at it for a while: then a step with nothing to say yet gives its `slow` help.
fn refresh_status(state: &Value, late: bool) -> Result<Value, PluginError> {
    if now_you(state) {
        refresh_now_you(state)?;
        return Ok(json!({}));
    }
    let quiet = Ok(json!({}));
    // "Start from an empty design" stands alone: how a step is going means nothing before it begins.
    if !trying(state) || state["lesson"].is_null() || !state["blocked"].is_null() || !state["check"].is_object() || state["finished"] == true {
        return quiet;
    }
    let index = state["step"].as_i64().unwrap_or(0);
    if index <= state["reached"].as_i64().unwrap_or(-1) {
        return quiet;
    }
    let check = &state["check"];
    let tool = if state["auto"] == true && state["lines"].is_array() { host::camera_read().map_or(Value::Null, |c| in_hand(&c["window"])) } else { Value::Null };
    let inspect = look(check, false)?;
    // A click that changes nothing comes here too, in History for one: what the page said still holds.
    let mut lines: Vec<String> = if !checks::needs_a_fresh_look(check) && state["seen"].is_object() && fingerprint(&inspect) == state["seen"] {
        serde_json::from_value(state["stood"].clone()).unwrap_or_default()
    } else {
        let seen = snapshot_from(check, inspect)?;
        let verdict = checks::evaluate(check, &seen, state["base_volume"].as_f64());
        // What couldn't be read says nothing.
        match last_check(state, check, verdict.ok) {
            _ if unread() => Vec::new(),
            Some(line) => vec![line],
            None => how_it_stands(state, check, &seen, verdict),
        }
    };
    let done = lines.first().is_some_and(|l| l == DONE);
    if late && lines.is_empty() {
        lines.extend(state["slow"].as_str().map(str::to_string));
    }
    tell(state, lines, &tool, done)?;
    Ok(if done && goes_on(state) && !tool_in_hand(&state["lines"], &tool) { go_on() } else { json!({}) })
}

/// Asks the app to press Next for the learner: after a moment to see that it worked, and not while a mouse button is
/// down, a shape is half drawn or a box is open. It drops the request when the design or the view changes first; then
/// that change brings us here again. A reply can't do more: a read entry may not move the lesson on itself.
/// An app that doesn't know this ignores it, and Next is there.
fn go_on() -> Value {
    json!({"follow_up": {"panel": PANEL, "button": "next", "entry": "next", "after_ms": 1200}})
}

/// How the step stands, on the page that is there.
fn tell(state: &Value, lines: Vec<String>, tool: &Value, done: bool) -> Result<(), PluginError> {
    #[cfg(feature = "next")]
    {
        let line = match lines.join(" ") {
            _ if done && tool_in_hand(&state["lines"], tool) => put_away(tool).to_string(),
            l if l == DONE && goes_on(state) => DONE_AUTO.into(),
            l if l.is_empty() => if unread() { THEN_NEXT } else { waiting(state) }.into(),
            l => l,
        };
        // Its button says Next only once a press has set the page again.
        let line = if goes_on(state) { without_next(&line) } else { line };
        let mut cells = controls::status(&line);
        if state["lines"].is_array() {
            cells.extend(controls::tasks(&ticked(&state["lines"], tool, done)));
        }
        ui::set_data(PANEL, &cells)
    }
    #[cfg(not(feature = "next"))]
    {
        let _ = (tool, done);
        let mut cells = Vec::new();
        say_rows(state, lines, true, &mut cells);
        ui::set_data(PANEL, &cells)
    }
}

impl exports::craft::plugin::entry::Guest for Plugin {
    fn execute(entry: String, params: String) -> Result<String, PluginError> {
        let params: Value = serde_json::from_str(&params).unwrap_or(Value::Null);
        READ_ENTRY.store(matches!(entry.as_str(), "check" | "shown" | "viewed" | "slow"), std::sync::atomic::Ordering::Relaxed);
        READ.store(0, std::sync::atomic::Ordering::Relaxed);
        // The panel just opened (on_show): fill it with the last whole render, changing nothing.
        // A listener's fuel budget is far too small to read the course.
        #[cfg(feature = "next")]
        if entry == "shown" {
            if let Some(cells) = page_here(true) {
                ui::set_data(PANEL, &cells)?;
            } else if let Some(cells) = user_storage::get("panel")?.and_then(|page| lesson_tab(&page, true)) {
                // The same words as `way_in` writes: other ones moved Start away under the learner's finger.
                ui::set_data(PANEL, &cells)?;
            } else {
                // Nothing saved: just installed. Say what to do, with the buttons a new learner can use.
                let cells = first_look()?;
                ui::set_data(PANEL, &host::bound(&cells))?;
            }
            return Ok("{}".into());
        }
        // The learner moved the view (view.changed), or has been at a step for a while (`slow`).
        #[cfg(feature = "next")]
        if entry == "viewed" || entry == "slow" {
            if let Some(now) = get_json("now")?
                && now["design"] == design_id()
            {
                let late = entry == "slow";
                // The timer may be an earlier step's.
                let due = now["slow"].is_string() && now["entered_at"].as_u64().is_some_and(|at| clock::now() + 2 >= at + SLOW_SECONDS);
                if if late { due } else { hears_the_view(&now) } {
                    return Ok(refresh_status(&now, late)?.to_string());
                }
            }
            return Ok("{}".into());
        }
        if entry == "check" {
            let now = match get_json("now")? {
                Some(now) => now,
                None => load_state()?,
            };
            if now["design"] == design_id() {
                return Ok(refresh_status(&now, false)?.to_string());
            } else {
                // Another design's lesson, or else where to go on: a new design's panel has no words of its own.
                #[cfg(feature = "next")]
                if let Some(cells) = page_here(false).or_else(way_in) {
                    ui::set_data(PANEL, &cells)?;
                }
            }
            return Ok("{}".into());
        }
        let mut state = load_state()?;
        let course = course()?;
        find_lesson_here(&mut state, &course)?;
        // No lesson under way in this design: every lesson button does what Start does.
        let entry = if (state["lesson"].is_null() && matches!(entry.as_str(), "next" | "back" | "show" | "hint" | "why")) || ((state["finished"] == true || !state["blocked"].is_null()) && entry == "next") { "start".to_string() } else { entry };
        look_around(&mut state);
        // The question what they move the view with has two buttons, in the places of Next and Show me.
        let entry = match entry.as_str() {
            "next" if state["choosing"] == true => "mouse".to_string(),
            "show" if state["choosing"] == true => "touchpad".to_string(),
            _ => entry,
        };
        let mut people = load_people(&mut state)?;
        // What this run finds and where it stood, to tell later whether a finished step was undone.
        UNDOABLE_PLAY.store(false, std::sync::atomic::Ordering::Relaxed);
        if let Ok(mut to) = TURNED_TO.lock() {
            *to = None;
        }
        let moves = matches!(entry.as_str(), "start" | "pick" | "now-you" | "next" | "back" | "show") || now_you(&state) && entry == "hint";
        let now = if moves { progress_mark()? } else { Value::Null };
        let was = (state["lesson"].clone(), state["reached"].clone(), state["step"].clone(), state["base_volume"].clone());
        #[cfg(feature = "next")]
        let (on_its_own, was_finished) = (trying(&state) && goes_on(&state), state["finished"].clone());
        // A pending "press Remove again" lasts one press; a note lasts until the next one.
        let confirm = state.as_object_mut().and_then(|m| m.remove("confirm"));
        if let Some(m) = state.as_object_mut() {
            m.remove("note");
        }
        match entry.as_str() {
            "start" if now_you(&state) && state["blocked"].is_string() => {
                let lesson = state["blocked"].as_str().unwrap_or_default().to_string();
                begin_now_you(&mut state, &lesson)?;
            }
            // The button is there only where the part is offered.
            "now-you" => {
                if let Some(lesson) = state["blocked"].as_str().or(state["lesson"].as_str()).filter(|_| offers(&state, &people, CHALLENGES)).map(str::to_string) {
                    begin_now_you(&mut state, &lesson)?;
                }
            }
            "next" | "back" | "show" | "hint" | "why" if now_you(&state) => press_now_you(&mut state, &mut people, &entry)?,
            "start" => {
                if state["finished"] == true {
                    leave_now_you(&mut state)?;
                }
                if state["lesson"].is_null() || state["finished"] == true {
                    let (id, step) = match state["blocked"].as_str() {
                        Some(b) => (b.to_string(), people.progress["lessons"][b]["last"].as_u64().unwrap_or(0) as usize),
                        None => resume_point(&people, &course),
                    };
                    begin(&mut state, &course, &id)?;
                    if state["blocked"].is_null() && !progress::is_done(&people.progress, &id) {
                        catch_up(&mut state, &course, step)?;
                    }
                }
                state["ask_name"] = Value::Null;
            }
            "pick" => {
                let n: u64 = params["row"].as_str().and_then(|r| r.parse().ok()).ok_or_else(|| invalid("row", "pick a lesson"))?;
                let id = course["lessons"].as_array().and_then(|l| l.iter().find(|l| l["number"] == n)).and_then(|l| l["id"].as_str()).ok_or_else(|| invalid("row", format!("no lesson {n}")))?;
                let id = id.to_string();
                leave_now_you(&mut state)?;
                begin(&mut state, &course, &id)?;
                // A lesson left partway picks up at its step; a finished one starts over.
                if state["blocked"].is_null() && !progress::is_done(&people.progress, &id) {
                    let step = people.progress["lessons"][id.as_str()]["last"].as_u64().unwrap_or(0) as usize;
                    catch_up(&mut state, &course, step)?;
                }
                state["ask_name"] = Value::Null;
            }
            "next" | "back" | "show" | "hint" | "why" => {
                let Some(lesson) = state["lesson"].as_str().and_then(|id| lesson_by_id(&course, id)) else {
                    return Err(invalid("lesson", "pick a lesson first"));
                };
                let index = state["step"].as_u64().unwrap_or(0) as usize;
                match entry.as_str() {
                    "next" => {
                        state["show_missed"] = Value::Null;
                        // Done, then undone: the step is open again.
                        if state["finished"] != true && undone(&state, lesson, index, &now)? {
                            state["reached"] = json!(index as i64 - 1);
                        }
                        advance(&mut state, lesson)?
                    }
                    "back" if index > 0 => {
                        // Watch takes back the demo it just played, when that demo was the last
                        // run's only edit. The host refuses an undo while a sketch is open, so then
                        // the design stays and only the page goes back.
                        let undoable = host::UNDO_OWN && !trying(&state) && state["undoable"] == json!(index) && state["finished"] != true;
                        if undoable && run("document.inspect", &json!({"measure": false, "bodies": false, "timeline": false}))?["active_sketch"].is_null() && host::undo_own() {
                            state["reached"] = json!(index - 1);
                        }
                        state["undoable"] = Value::Null;
                        state["finished"] = json!(false);
                        if undone(&state, lesson, index - 1, &now)? {
                            state["reached"] = json!(index as i64 - 2);
                        }
                        enter(&mut state, lesson, index - 1)?;
                    }
                    // Undo took away what the step builds on. Played now, the demo would end the redo that brings it
                    // back; the page says to click Redo instead.
                    "show" if trying(&state) && state["had"].as_u64().is_some_and(|had| progress_mark().is_ok_and(|m| m["ids"].as_array().is_some_and(|t| (t.len() as u64) < had))) => {
                        state["show_missed"] = Value::Null;
                    }
                    // Their own try is in History already. Played over it, the demo would do the step twice or fail,
                    // and SolidCat ends the run at a command that fails, whatever we make of the error.
                    "show" if trying(&state) && (index as i64) > state["reached"].as_i64().unwrap_or(-1) && state["had"].as_u64().is_some_and(|had| progress_mark().is_ok_and(|m| m["ids"].as_array().is_some_and(|t| (t.len() as u64) > had))) => {
                        let check = &steps(lesson)[index]["check"];
                        if checks::evaluate(check, &snapshot(check)?, state["base_volume"].as_f64()).ok == Some(true) {
                            state["reached"] = json!(index);
                            state["show_missed"] = Value::Null;
                        } else {
                            state["show_missed"] = json!(true);
                        }
                    }
                    "show" if (index as i64) > state["reached"].as_i64().unwrap_or(-1) => {
                        let step = &steps(lesson)[index];
                        state["show_missed"] = Value::Null;
                        // Played over the learner's own attempt, a demo can still miss the step
                        // (a second body, say), or fail: an edge they rounded can't be rounded again.
                        // Then the step stays open, and the page says why.
                        // A sketch begun on the wrong sheet makes way for one on the right sheet.
                        if trying(&state) && checks::starts_sketch(&step["check"]) && !run("document.inspect", &json!({"measure": false, "bodies": false, "timeline": false}))?["active_sketch"].is_null() {
                            run("sketch.cancel", &json!({}))?;
                        }
                        // One opened to change a number is finished first: until then the part keeps its old shape.
                        if trying(&state) && works_on_the_part(step) && !run("document.inspect", &json!({"measure": false, "bodies": false, "timeline": false}))?["active_sketch"].is_null() {
                            run("sketch.finish", &json!({}))?;
                        }
                        // So does what they drew in this step; one Undo brings it back.
                        if trying(&state) {
                            // If it can't, the demo still gets its chance, and the page says what is in the way.
                            let _ = erase_try(&state["drew"]);
                        }
                        let played = play(step);
                        state["show_error"] = played.as_ref().err().map_or(Value::Null, |e| json!(format!("{e:?}")));
                        if !trying(&state) {
                            played?;
                        }
                        let missed = trying(&state)
                            && (!state["show_error"].is_null() || step["check"].is_object())
                            && (!state["show_error"].is_null() || checks::evaluate(&step["check"], &snapshot(&step["check"])?, state["base_volume"].as_f64()).ok == Some(false));
                        if missed {
                            state["show_missed"] = json!(true);
                        } else {
                            state["reached"] = json!(index);
                            state["shown"] = json!(trying(&state));
                        }
                    }
                    "hint" => {
                        let shown = state["hints"].as_u64().unwrap_or(0);
                        let all = steps(lesson)[index.min(steps(lesson).len() - 1)]["hints"].as_array().map_or(0, Vec::len) as u64;
                        // After the last hint the picture comes back.
                        state["hints"] = json!(if cfg!(feature = "next") && shown >= all { 0 } else { shown + 1 });
                        state["why"] = Value::Null;
                    }
                    "why" => {
                        state["why"] = json!(state["why"] != true);
                        if cfg!(feature = "next") {
                            state["hints"] = json!(0);
                        }
                    }
                    _ => {}
                }
            }
            // A part made without steps goes on as it is; this is for the lessons after it.
            "watch" | "try" | "mode" if now_you(&state) => {
                let watch = entry == "watch" || entry == "mode" && usual(&state) == "try";
                state["usual"] = json!(if watch { "watch" } else { "try" });
                state["note"] = json!(if watch { "From your next lesson on, Next plays each step for you." } else { "From your next lesson on, you do each step yourself." });
            }
            "watch" => {
                state["mode"] = json!("watch");
                state["note"] = json!("Next now plays each step for you. Go on in the Lesson tab.");
            }
            "try" => {
                state["mode"] = json!("try");
                state["note"] = json!("You now do each step yourself. Go on in the Lesson tab.");
            }
            "mouse" | "touchpad" => {
                state["device"] = json!(entry);
                state["note"] = Value::Null;
                // The step begins now: what the view did before doesn't count.
                if let Some(lesson) = state["lesson"].as_str().filter(|_| state["blocked"].is_null() && state["finished"] != true && !now_you(&state)).and_then(|id| lesson_by_id(&course, id)) {
                    let at = state["step"].as_u64().unwrap_or(0) as usize;
                    enter(&mut state, lesson, at)?;
                }
            }
            // The log is off until someone here asks for it.
            #[cfg(feature = "next")]
            "log" => {
                user_storage::set(log::ON, "1")?;
                state["note"] = json!("Now keeping a log. It stays on this computer.");
            }
            #[cfg(feature = "next")]
            "log-stop" => {
                user_storage::remove(log::ON)?;
                state["note"] = json!("The log has stopped. What it has stays until you press Delete log.");
            }
            #[cfg(feature = "next")]
            "log-delete" => {
                user_storage::remove(log::KEY)?;
                state["note"] = json!("The log is deleted.");
            }
            "mode" => state["mode"] = json!(if trying(&state) { "watch" } else { "try" }),
            "learner" => {
                let id = params["row"].as_str().unwrap_or_default().to_string();
                if progress::find(&people.learners, &id).is_some() && id != progress::current(&people.learners) {
                    save_people(&people)?;
                    end_now_you(&mut state);
                    people.learners["current"] = json!(id);
                    people.progress = get_json(&format!("p.{id}"))?.filter(|p| p["v"] == 1).unwrap_or_else(progress::empty_progress);
                    people.changed = true;
                    // Each learner keeps their own way of working: Watch or Your turn.
                    let mode = people.progress["at"].as_str().map(|at| people.progress["lessons"][at]["mode"].clone()).unwrap_or(Value::Null);
                    if mode == "t" {
                        state["mode"] = json!("try");
                    } else if mode == "w" {
                        state["mode"] = json!("watch");
                    }
                    // The lesson open in this design was the last learner's.
                    state["lesson"] = Value::Null;
                    state["blocked"] = Value::Null;
                    state["check"] = Value::Null;
                    state["left"] = Value::Null;
                    state["note"] = json!(format!("Now learning: {}. Press Start to pick up where they left off.", learner_name(&people)));
                }
            }
            "rename" => {
                let text = event_text(&params["value"]).unwrap_or_default();
                let id = progress::current(&people.learners);
                progress::rename_learner(&mut people.learners, &id, &text);
                people.changed = true;
                state["ask_name"] = Value::Null;
            }
            "add" => {
                save_people(&people)?;
                match progress::add_learner(&mut people.learners, "", clock::now()) {
                    Some(_) => {
                        end_now_you(&mut state);
                        people.progress = progress::empty_progress();
                        people.changed = true;
                        state["lesson"] = Value::Null;
                        state["blocked"] = Value::Null;
                        state["check"] = Value::Null;
                        state["left"] = Value::Null;
                        state["note"] = json!("Added a learner. Type their name above, then press Start on the Lesson tab.");
                    }
                    None => state["note"] = json!(format!("There can be at most {} learners. Remove one first.", progress::MAX_LEARNERS)),
                }
            }
            "remove" => {
                let id = progress::current(&people.learners);
                let name = learner_name(&people);
                if progress::count(&people.learners) <= 1 {
                    state["note"] = json!("The last learner stays. Rename them instead.");
                } else if confirm.as_ref().and_then(Value::as_str) == Some(id.as_str()) {
                    end_now_you(&mut state);
                    progress::remove_learner(&mut people.learners, &id);
                    user_storage::remove(&format!("p.{id}"))?;
                    let next = progress::current(&people.learners);
                    people.progress = get_json(&format!("p.{next}"))?.filter(|p| p["v"] == 1).unwrap_or_else(progress::empty_progress);
                    people.changed = true;
                    state["lesson"] = Value::Null;
                    state["blocked"] = Value::Null;
                    state["check"] = Value::Null;
                    state["left"] = Value::Null;
                    state["note"] = json!(format!("Removed {name} and their progress. Now learning: {}.", learner_name(&people)));
                } else {
                    state["confirm"] = json!(id);
                    state["note"] = json!(format!("Remove {name} and all their progress? Press Remove again to confirm, or anything else to keep them."));
                }
            }
            // With no folder yet, the call fails and SolidCraft asks for one. Say so before it does.
            #[cfg(feature = "next")]
            "export" | "import" if confirm.as_ref().and_then(Value::as_str) != Some(entry.as_str()) && !folder_chosen(&run("plugin.own_grants", &json!({}))?) => {
                state["confirm"] = json!(entry);
                state["note"] = json!(folder_first(&entry));
            }
            #[cfg(feature = "next")]
            "export" => {
                save_people(&people)?;
                let id = progress::current(&people.learners);
                let mine = people.progress.clone();
                let file = progress::export_file(&people.learners, |other| if other == id { Some(mine.clone()) } else { get_json(&format!("p.{other}")).ok().flatten() });
                let text = serde_json::to_string_pretty(&file).map_err(|e| invalid("export", e))?;
                state["note"] = json!(match files::write_file("progress", EXPORT_FILE, text.as_bytes()) {
                    Ok(()) => format!("Saved everyone's progress as {EXPORT_FILE} in the Progress folder. Copy it to the other computer's Progress folder and press Import there."),
                    Err(_) => "Export needs a folder. In File > Settings > Plugins, open SolidCraft Learn, choose a Progress folder, then press Export again.".to_string(),
                });
            }
            #[cfg(feature = "next")]
            "import" => {
                save_people(&people)?;
                state["note"] = json!(match files::read_file("progress", EXPORT_FILE) {
                    // With no folder chosen the host has ended the run by now: the folder is there, the file isn't.
                    Err(_) => format!("There is no {EXPORT_FILE} in the Progress folder. Copy it there from the other computer, then press Import again."),
                    Ok(bytes) => match serde_json::from_slice::<Value>(&bytes) {
                        Err(_) => format!("{EXPORT_FILE} isn't a progress file we can read."),
                        Ok(file) => {
                            let id = progress::current(&people.learners);
                            let mine = people.progress.clone();
                            let mut writes: Vec<(String, Value)> = Vec::new();
                            let result = progress::import_file(
                                &mut people.learners,
                                |other| if other == id { Some(mine.clone()) } else { get_json(&format!("p.{other}")).ok().flatten() },
                                |other, p| writes.push((other.to_string(), p)),
                                &file,
                            );
                            match result {
                                Err(e) => format!("{EXPORT_FILE}: {e}."),
                                Ok(r) => {
                                    for (other, p) in writes {
                                        if other == id {
                                            people.progress = p;
                                        } else {
                                            keep(&format!("p.{other}"), &p.to_string())?;
                                        }
                                    }
                                    people.changed = true;
                                    let names = |k: &str| r[k].as_array().map(|a| a.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(", ")).unwrap_or_default();
                                    let mut parts = Vec::new();
                                    if !names("merged").is_empty() { parts.push(format!("updated {}", names("merged"))); }
                                    if !names("added").is_empty() { parts.push(format!("added {}", names("added"))); }
                                    if !names("skipped").is_empty() { parts.push(format!("no room for {}", names("skipped"))); }
                                    if parts.is_empty() { "The file had no learners in it.".to_string() } else { format!("Imported: {}.", parts.join("; ")) }
                                }
                            }
                        }
                    },
                });
            }
            _ => return Err(invalid("entry", format!("no entry `{entry}`"))),
        }
        // A design opened from its file has no history: Undo can't take a sketch back that was there already.
        // (The host counts no undo steps while a sketch is open, so that count can't tell.)
        if moves && trying(&state) && state["blocked"].is_null() {
            let at = state["step"].as_u64().unwrap_or(0) as usize;
            let stuck = state["show_missed"] == true || state["opened_at"].as_u64().is_some_and(|opened| opened as usize + 1 >= at);
            if stuck
                && let Some(lesson) = state["lesson"].as_str().and_then(|id| lesson_by_id(&course, id))
                && (at as i64) > state["reached"].as_i64().unwrap_or(-1)
                && takes_back(&steps(lesson)[at])
                && checks::evaluate(&steps(lesson)[at]["check"], &snapshot(&steps(lesson)[at]["check"])?, None).ok == Some(false)
            {
                state["blocked"] = lesson["id"].clone();
                state["lesson"] = Value::Null;
                state["check"] = Value::Null;
            }
        }
        // A part made again has no steps to tell how far it is: what is in History now has to.
        if moves && (state["lesson"] != was.0 || state["reached"] != was.1 || now_you(&state)) {
            let played = EDITING_PLAYS.load(std::sync::atomic::Ordering::Relaxed) > 0;
            let mut mark = if played { progress_mark()? } else { now.clone() };
            // The run itself becomes one step for Undo, once it ends.
            let more = UNDOABLE_PLAY.load(std::sync::atomic::Ordering::Relaxed) as u64;
            mark["undo"] = now["undo"].as_u64().map_or(Value::Null, |n| json!(n + more));
            mark["step"] = state["reached"].clone();
            mark["base"] = if trying(&state) && state["reached"] == was.2 { was.3 } else { Value::Null };
            state["mark"] = mark;
        }
        // One demo edited the design in this run: Back may take that step back. Several (a catch-up)
        // can't be undone one step at a time, so Back leaves them.
        match EDITING_PLAYS.swap(0, std::sync::atomic::Ordering::Relaxed) {
            0 => {}
            1 => state["undoable"] = state["played"].clone(),
            _ => state["undoable"] = Value::Null,
        }
        sync_progress(&state, &mut people);
        state["after"] = way_on(&state, &course, &people);
        state["offer"] = json!(offers(&state, &people, CHALLENGES));
        // The step's check as this version has it: a step begun before an update keeps the old one otherwise.
        if let Some(step) = state["lesson"].as_str().filter(|_| state["blocked"].is_null() && state["check"].is_object() && !now_you(&state)).and_then(|id| lesson_by_id(&course, id)).and_then(|l| steps(l).get(state["step"].as_u64().unwrap_or(0) as usize)) {
            state["check"] = check_of(step, &state);
        }
        // The same for a part made again; one that is gone from this version keeps its own.
        let task = state["lesson"].as_str().filter(|_| now_you(&state)).and_then(challenge).unwrap_or(Value::Null);
        if task.is_object() && state["check"].is_object() {
            state["check"] = shape_check(&task);
        }
        let here = state["lesson"].as_str().filter(|_| state["blocked"].is_null() && state["finished"] != true).and_then(|id| lesson_by_id(&course, id));
        let at = here.and_then(|l| steps(l).get(state["step"].as_u64().unwrap_or(0) as usize));
        let open = trying(&state) && state["step"].as_i64().unwrap_or(0) > state["reached"].as_i64().unwrap_or(-1);
        state["choosing"] = json!(open && at.is_some_and(|step| choosing(&state, step)));
        let mine = at.filter(|_| state["choosing"] != true).map_or(Value::Null, |step| fitted(&state, step));
        state["goal"] = if now_you(&state) && state["finished"] != true { task["goal"].clone() } else if trying(&state) { mine["goal"].clone() } else { Value::Null };
        state["lines"] = if trying(&state) { mine["do"].clone() } else { Value::Null };
        // The tool tells its step from others only in an app that shows it.
        state["slow"] = if open { mine["slow"].clone() } else { Value::Null };
        if state["slow"].is_string() && moves {
            host::later(SLOW_SECONDS * 1000, "slow");
        }
        let (head, tail) = page(&state, &course, &people);
        state["page"] = json!([head, tail]);
        state["picture"] = picture(&state, &course);
        // What Check said is about the design as it was then: after a change, another button doesn't repeat it.
        if now_you(&state) && entry != "next" && state["said"].is_string() && fingerprint(&look(&Value::Null, false)?) != state["seen"] {
            state["said"] = Value::Null;
        }
        let here = state["lesson"].as_str().filter(|_| state["blocked"].is_null()).and_then(|id| lesson_by_id(&course, id));
        state["stood"] = json!(status(&state, here)?);
        state["where"] = here.filter(|_| state["finished"] != true).map_or(Value::Null, |l| if now_you(&state) { json!(format!("Now you · Lesson {}", l["number"])) } else { json!(format!("Lesson {} · Step {} of {}", l["number"], state["step"].as_u64().unwrap_or(0) + 1, steps(l).len())) });
        state["seen"] = if state["check"].is_object() && here.is_some() { fingerprint(&look(&Value::Null, false)?) } else { Value::Null };
        state["proof"] = here.filter(|_| !now_you(&state)).map_or(Value::Null, |l| proof(l, &state["reached"]));
        save_people(&people)?;
        save_state(&state)?;
        #[cfg(feature = "next")]
        if user_storage::get(log::ON)?.is_some() && entry != "rename" && !entry.starts_with("log") {
            // Where they pressed, not where that took them; for a lesson just begun, where it begins.
            let at = if was.0.is_string() && !matches!(entry.as_str(), "start" | "pick") { (&was.0, &was.2) } else { (&state["lesson"], &state["step"]) };
            let at = at.0.as_str().and_then(|l| lesson_by_id(&course, l)).and_then(|l| Some((l["number"].as_u64()?, at.1.as_u64().unwrap_or(0) + 1)));
            let moved_on = state["step"] != was.2 || state["finished"] != was_finished;
            let stood: Vec<&str> = state["stood"].as_array().map(|s| s.iter().filter_map(Value::as_str).collect()).unwrap_or_default();
            let said = if moved_on { String::new() } else { log::said(&stood) };
            let kept = log::text(user_storage::get(log::KEY).ok().flatten());
            let next = log::with(&kept, clock::now(), &progress::current(&people.learners), at, log::event(&entry, on_its_own, moved_on), &said);
            // The press matters more than its line here.
            let _ = user_storage::set(log::KEY, &log::stored(&next));
        }
        render(&state, &course, &people)?;
        Ok(json!({"lesson": state["lesson"], "step": state["step"], "reached": state["reached"], "finished": state["finished"], "blocked": state["blocked"]}).to_string())
    }
}

impl ui_provider::Guest for Plugin {
    /// The same panel as `runtime.ui` in plugin.json.
    fn describe() -> Declarations {
        let button = |label: &str, entry: &str, bind: Option<&str>| ButtonSpec {
            label: label.into(),
            icon: None,
            entry: entry.into(),
            enabled: bind.map(|b| BindableBool::Bind(b.into())),
        };
        #[cfg(feature = "next")]
        let nodes = vec![
            Node { widget: Widget::Tabs(vec![Tab { label: "Lesson".into(), child: 1 }, Tab { label: "Lessons".into(), child: 11 }, Tab { label: "Learners".into(), child: 3 }]) },
            Node { widget: Widget::Controls(controls::initial()) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/lessons".into(), on_select: Some("pick".into()) }) },
            Node { widget: Widget::Group(vec![12, 13, 14, 15, 4, 5, 6, 7, 17, 16, 8, 9]) },
            Node { widget: Widget::Text("Who's learning?".into()) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/learners".into(), on_select: Some("learner".into()) }) },
            Node {
                widget: Widget::Form(FormSpec {
                    bind: "/me".into(),
                    fields: vec![Field { key: "name".into(), label: "Name".into(), kind: FieldKind::Text, choices: vec![], on_change: Some("rename".into()) }],
                }),
            },
            Node { widget: Widget::Toolbar(vec![button("Add learner", "add", None), button("Remove", "remove", Some("/can_remove"))]) },
            Node { widget: Widget::Toolbar(vec![button("Export", "export", None), button("Import", "import", None)]) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/who".into(), on_select: None }) },
            Node { widget: Widget::Text(PICK.into()) },
            Node { widget: Widget::Group(vec![10, 2]) },
            Node { widget: Widget::Text(HOW.into()) },
            Node { widget: Widget::Toolbar(vec![button("Do it myself", "try", Some("/watching")), button("Watch", "watch", Some("/doing"))]) },
            Node { widget: Widget::Text(MOUSE_OR_TOUCHPAD.into()) },
            Node { widget: Widget::Toolbar(vec![button("Mouse", "mouse", Some("/not_mouse")), button("Touchpad", "touchpad", Some("/not_touchpad"))]) },
            Node { widget: Widget::Text(LOG.into()) },
            Node { widget: Widget::Toolbar(vec![button("Keep a log", "log", Some("/log_off")), button("Stop", "log-stop", Some("/log_on")), button("Delete log", "log-delete", Some("/log_kept"))]) },
        ];
        #[cfg(not(feature = "next"))]
        let nodes = vec![
            Node { widget: Widget::Tabs(vec![Tab { label: "Lesson".into(), child: 1 }, Tab { label: "Lessons".into(), child: 5 }, Tab { label: "Learners".into(), child: 8 }]) },
            // The buttons come first and the words last: a list takes all the room that is left, and
            // buttons under it moved each time a step had fewer words.
            Node { widget: Widget::Group(vec![2, 3, 4]) },
            Node { widget: Widget::Toolbar(vec![button("Start / Next", "next", None), button("Back", "back", Some("/can_back")), button("Now you", "now-you", Some("/can_now_you"))]) },
            Node { widget: Widget::Toolbar(vec![button("Hint", "hint", Some("/can_hint")), button("Show me", "show", Some("/can_show")), button("Why?", "why", Some("/can_why"))]) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/say".into(), on_select: None }) },
            Node { widget: Widget::Group(vec![6, 7]) },
            Node { widget: Widget::Text(PICK.into()) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/lessons".into(), on_select: Some("pick".into()) }) },
            Node { widget: Widget::Group(vec![9, 10, 11, 12, 13, 14, 15]) },
            Node { widget: Widget::Text(HOW.into()) },
            Node { widget: Widget::Toolbar(vec![button("Do it myself", "try", Some("/watching")), button("Watch", "watch", Some("/doing"))]) },
            Node { widget: Widget::Text("Who's learning?".into()) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/learners".into(), on_select: Some("learner".into()) }) },
            Node {
                widget: Widget::Form(FormSpec {
                    bind: "/me".into(),
                    fields: vec![Field { key: "name".into(), label: "Name".into(), kind: FieldKind::Text, choices: vec![], on_change: Some("rename".into()) }],
                }),
            },
            Node { widget: Widget::Toolbar(vec![button("Add learner", "add", None), button("Remove", "remove", Some("/can_remove"))]) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/who".into(), on_select: None }) },
        ];
        let panel = PanelSpec { id: PANEL.into(), title: "Learn".into(), zones: vec![DockZone::Left, DockZone::Right], layout: Layout { root: 0, nodes } };
        // The next build's controls use paragraph, heading and image: UI version 4 (ui@0.4).
        let ui_version = if cfg!(feature = "next") { 4 } else { 2 };
        Declarations { ui_version, panels: vec![panel], workspaces: vec![] }
    }

    fn on_event(_event: UiEvent) -> Result<(), PluginError> {
        Ok(())
    }

    fn on_enter(_workspace: String) -> Result<(), PluginError> {
        Ok(())
    }

    fn on_exit(_workspace: String) -> Result<(), PluginError> {
        Ok(())
    }
}

export!(Plugin);

#[cfg(test)]
mod sketch_in_the_way_tests {
    use super::*;

    #[test]
    fn a_chamfer_where_a_fillet_belongs_is_named() {
        let check = json!({"all": [{"kind": "feature", "type": "FilletFeature", "count": {"min": 1}}, {"kind": "bodies"}]});
        let design = |types: &[&str]| json!({"timeline": types.iter().map(|t| json!({"type": t})).collect::<Vec<_>>()});
        let named = |types: &[&str]| not_asked_for(&check, Some(2), &design(types));
        assert_eq!(named(&["Sketch", "ExtrudeFeature"]), None);
        assert_eq!(named(&["Sketch", "ExtrudeFeature", "FilletFeature"]), None);
        assert_eq!(named(&["Sketch", "ExtrudeFeature", "ChamferFeature"]).as_deref(), Some("a new Chamfer"));
        // A second try on top of the first.
        assert_eq!(named(&["Sketch", "ExtrudeFeature", "FilletFeature", "FilletFeature"]).as_deref(), Some("a second new Fillet"));
        // Also after the right one was made on top of it.
        assert_eq!(named(&["Sketch", "ExtrudeFeature", "ThinWallFeature", "FilletFeature"]).as_deref(), Some("a new Thin Wall"));
        // Steps taken back since, a step begun before this version, and a check that names no kind: nothing to say.
        assert_eq!(named(&["Sketch"]), None);
        assert_eq!(not_asked_for(&check, None, &design(&["ChamferFeature"])), None);
        assert_eq!(not_asked_for(&json!({"kind": "bodies"}), Some(0), &design(&["ChamferFeature"])), None);
    }

    #[test]
    fn a_lesson_built_again_skips_the_step_that_only_takes_back() {
        let made = |command: &str| json!({"demo": [{"command": command}]});
        let lesson = json!({"steps": [made("sketch.create"), made("sketch.line"), made("sketch.cancel"), made("sketch.finish")]});
        assert_eq!(steps(&lesson).iter().position(takes_back), Some(2));
        assert_eq!(landing(&lesson, 2), 3);
        assert_eq!(landing(&lesson, 1), 1);
    }

    #[test]
    fn a_step_taken_back_is_noticed() {
        let mark = json!({"undo": 3, "ids": [1, 2, 4]});
        // Nothing happened, or more was done.
        assert!(!went_back(&mark, &json!({"undo": 3, "ids": [1, 2, 4]})));
        assert!(!went_back(&mark, &json!({"undo": 5, "ids": [1, 2, 4, 5]})));
        // Undone.
        assert!(went_back(&mark, &json!({"undo": 2, "ids": [1, 2]})));
        // Undone, then something else made: as many steps to undo as before, but the step is gone.
        assert!(went_back(&mark, &json!({"undo": 3, "ids": [1, 2, 5]})));
        // Undone in an open sketch: History looks the same.
        assert!(went_back(&mark, &json!({"undo": 2, "ids": [1, 2, 4]})));
        // A host that doesn't say.
        assert!(!went_back(&json!({"undo": null, "ids": []}), &json!({"undo": null, "ids": []})));
    }

    #[test]
    fn a_part_that_vanished_is_being_edited() {
        let solid = json!({"kind": "bodies", "count": {"equals": 1}});
        let gone = checks::Snapshot { inspect: json!({"bodies": []}), ..Default::default() };
        assert!(checks::being_edited(&solid, &gone, Some(7980.0)));
        assert!(!checks::being_edited(&solid, &gone, Some(0.0)));
        assert!(!checks::being_edited(&solid, &gone, None));
        assert!(!checks::being_edited(&json!({"kind": "feature"}), &gone, Some(7980.0)));
        let back = checks::Snapshot { inspect: json!({"marker": 2, "timeline": [{"id": 1}, {"id": 2}, {"id": 3}], "bodies": [{}]}), ..Default::default() };
        assert!(checks::being_edited(&solid, &back, Some(7980.0)));
        assert!(!checks::being_edited(&json!({"all": [{"kind": "feature", "rolled_back": true}]}), &back, Some(7980.0)));
    }

    #[test]
    fn only_for_steps_about_the_solid() {
        let solid = json!({"all": [{"kind": "feature", "type": "ChamferFeature"}, {"kind": "bodies", "count": {"equals": 1}}]});
        let drawing = json!({"all": [{"kind": "sketch", "active": true, "lines": {"min": 4}}]});
        let finish = json!({"kind": "sketch_open", "open": false});
        let editing = json!({"active_sketch": "s1"});
        assert!(checks::sketch_in_the_way(&solid, &editing));
        assert!(!checks::sketch_in_the_way(&solid, &json!({"active_sketch": null})));
        assert!(!checks::sketch_in_the_way(&drawing, &editing));
        assert!(!checks::sketch_in_the_way(&finish, &editing));
        assert!(!checks::sketch_in_the_way(&json!({"kind": "camera_moved", "zoom_ratio": 1.2}), &editing));
        let left = |inspect: Value| checks::evaluate(&finish, &checks::Snapshot { inspect, ..Default::default() }, None).missing;
        assert!(only_finish_left(&left(editing)));
        assert!(!only_finish_left(&left(json!({"active_sketch": null}))));
        assert!(!only_finish_left(&["the sketch finished".into(), "1 more circle".into()]));
    }
}

#[cfg(test)]
mod needed_tests {
    use super::needed;

    fn say(missing: &[&str]) -> String {
        needed(&missing.iter().map(|m| m.to_string()).collect::<Vec<_>>(), None, None, None)
    }

    #[test]
    fn a_step_not_started_is_not_a_mistake() {
        let missing = ["a total volume of 9980 mm³ (found 7980.0)".to_string()];
        assert!(needed(&missing, Some(7980.0), None, None).starts_with("Still to do"));
        assert!(needed(&missing, Some(5000.0), None, None).starts_with("Not quite"));
        let check = serde_json::json!({"all": [{"kind": "feature"}, {"kind": "bodies", "size_say": "Two edges."}]});
        assert_eq!(needed(&missing, Some(5000.0), super::says(&check, "size_say"), None), "Not quite. Two edges.");
        // Made, but nothing came of it: a mirror across the wrong face copies the hole into thin air.
        assert_eq!(needed(&missing, Some(7980.0), Some("Two edges."), Some("That was the plate.")), "Not quite. That was the plate.");
        assert_eq!(needed(&missing, Some(5000.0), Some("Two edges."), Some("That was the plate.")), "Not quite. Two edges.");
    }

    #[test]
    fn one_thing_at_a_time_and_no_volumes() {
        assert_eq!(say(&["at least 1 extrude (found 0)", "exactly 1 body (found 0)", "a total volume of 29486.73 mm³ (found -0.0)"]), "Still needed: 1 extrude.");
        assert_eq!(say(&["exactly 0 degrees of freedom left (now 2)"]), "Still needed: exactly 0 degrees of freedom left (now 2).");
        assert_eq!(say(&["exactly 4 lines (found 5)"]), "Not quite: there is 1 line too many. Click the Undo arrow at the top, then press Next.");
        assert_eq!(say(&["exactly 0 circles (found 2)"]), "Not quite: there are 2 circles too many. Click the Undo arrow at the top, then press Next.");
        assert_eq!(say(&["exactly 1 body (found 2)"]), "Not quite: there is 1 body too many. Click the Undo arrow at the top, then do the step again.");
        assert_eq!(say(&["exactly 4 lines (found 0)"]), "Still needed: a shape with 4 sides, like a rectangle.");
        assert!(say(&["on the XZ plane"]).contains("on the Front plane: upright, with red and blue sides."));
        assert!(say(&["the same change in the place the task names"]).starts_with("Not quite: the size is right, but the place isn't."));
        assert!(say(&["material cut away from the part"]).starts_with("Not quite: this step should cut material away, and it didn't."));
        assert_eq!(say(&["at least 2 extrudes (found 1)"]), "Still needed: 1 more extrude.");
        assert_eq!(say(&["exactly 4 lines (found 1)"]), "Still needed: a rectangle.");
        assert_eq!(say(&["exactly 4 lines (found 3)"]), "Still needed: 1 more line.");
        assert_eq!(say(&["exactly 3 bodies (found 1)"]), "Still needed: 2 more bodies.");
        assert_eq!(say(&["exactly 1 profile (found 0)"]), "Still needed: 1 closed shape.");
        assert!(say(&["at most 0 profiles (found 1)"]).starts_with("Not quite: that is a closed shape"));
        assert_eq!(say(&["a dimension of 40 mm (found 4 mm)"]), "Not quite: a dimension says 4 mm, but it should be 40 mm. Double-click its number to change it.");
        assert!(say(&["a 5 mm hole at (35, -25) or a 5 mm hole at (-5, -25)"]).starts_with("Not quite: a hole is missing"));
        assert!(say(&["a 5 mm hole at (35, -25)"]).starts_with("Not quite: a hole is missing"));
        assert!(say(&["a point at (50, 50)"]).starts_with("Not quite: a corner or a point"));
        assert!(say(&["a body from (0, 0, 0) to (5, 5, 5)"]).starts_with("Not quite: a part isn't as big"));
        assert!(say(&["at most 2 degrees of freedom left (now 4)"]).starts_with("Not quite: the shape isn't attached"));
        assert!(say(&["exactly 5 profiles (found 4)"]).starts_with("Not quite: the shape doesn't reach past"));
        assert_eq!(say(&["a dimension of 40 mm"]), "Still needed: a dimension of 40 mm.");
        assert!(say(&["a total volume of 6400 mm³ (found 8000.0)"]).starts_with("Not quite: there is more material than there should be."));
        assert!(say(&["a total volume of 6400 mm³ (found 640.0)"]).starts_with("Not quite: there is less material than there should be."));
    }
}

#[cfg(test)]
mod view_ref_tests {
    use super::*;

    #[test]
    fn each_page_has_the_buttons_it_needs() {
        let step = |mode: &str, reached: i64| json!({"mode": mode, "lesson": "tour", "step": 1, "reached": reached, "check": {"kind": "bodies"}});
        assert_eq!(view(&json!({"mode": "try"})), View::Welcome);
        assert_eq!(view(&step("watch", 0)), View::Watch);
        assert_eq!(view(&step("try", 0)), View::Turn);
        assert_eq!(view(&step("try", 1)), View::Read);
        let mut done = step("try", 1);
        done["finished"] = json!(true);
        assert_eq!(view(&done), View::Welcome);
    }

    #[test]
    fn a_design_opened_again_is_known_by_its_steps() {
        let left = json!(["1 Sketch", "2 ExtrudeFeature"]);
        assert!(begins_with(&json!(["1 Sketch", "2 ExtrudeFeature"]), &left));
        assert!(begins_with(&json!(["1 Sketch", "2 ExtrudeFeature", "3 Sketch"]), &left));
        assert!(!begins_with(&json!(["1 Sketch"]), &left));
        assert!(!begins_with(&json!(["1 Sketch", "2 RevolveFeature"]), &left));
        // Nothing made yet fits any design, so it proves nothing; nor does a state from an older version.
        assert!(!begins_with(&json!([]), &json!([])));
        assert!(!begins_with(&json!(["1 Sketch"]), &Value::Null));
    }

    #[test]
    fn a_step_is_known_by_its_name_too() {
        assert!(!begins_with(&json!(["1 Sketch Sketch1"]), &json!(["1 Sketch Plate sketch"])));
        assert!(begins_with(&json!(["1 Sketch Sketch1"]), &json!(["1 Sketch"])));
        assert!(!begins_with(&json!(["12 Sketch"]), &json!(["1 Sketch"])));
    }

    #[test]
    fn the_older_of_two_lessons_needs_proof() {
        assert_eq!(choose(Fit::Proven, Fit::Proven), Some(0));
        assert_eq!(choose(Fit::Likely, Fit::Proven), Some(1));
        assert_eq!(choose(Fit::Likely, Fit::No), Some(0));
        assert_eq!(choose(Fit::No, Fit::Likely), None);
        assert_eq!(choose(Fit::No, Fit::No), None);
    }

    /// A lesson saved with its sketch finished, then opened: the check that wanted the sketch open still
    /// tells its design from another lesson's and from a stranger's.
    #[test]
    fn a_finished_sketch_still_proves_its_lesson() {
        let lesson = json!({"steps": [
            {"check": {"kind": "sketch_open", "open": true}},
            {"check": {"all": [{"kind": "sketch", "active": true, "lines": {"min": 4}}, {"kind": "sketch_open", "open": true}]}},
            {"check": {"kind": "camera_view", "view": "top"}},
            {}
        ]});
        assert!(proof(&lesson, &json!(-1)).is_null());
        let sketch = |lines: usize| checks::Snapshot {
            inspect: json!({"active_sketch": null, "sketches": [{"id": 1}]}),
            sketches: vec![json!({"id": 1, "curves": (0..lines).map(|i| json!({"id": i, "type": "line"})).collect::<Vec<_>>(), "constraints": [], "profiles": []})],
            ..Default::default()
        };
        // Drawn but Next not pressed, done, and past a step that says nothing about the design.
        for reached in [0, 1, 3] {
            let proof = proof(&lesson, &json!(reached));
            assert_eq!(checks::evaluate(&proof, &sketch(4), None).ok, Some(true), "{reached}");
            assert_eq!(checks::evaluate(&proof, &sketch(1), None).ok, Some(false), "{reached}");
        }
    }

    /// A step that asks for an empty sketch proves nothing: the learner has drawn the next thing since.
    #[test]
    fn an_empty_sketch_proves_nothing() {
        let lesson = json!({"steps": [
            {"check": {"kind": "sketch", "active": true, "lines": {"equals": 4}}},
            {"check": {"all": [{"kind": "sketch", "lines": {"equals": 0}, "circles": {"equals": 0}}, {"kind": "feature", "type": "Sketch", "count": {"equals": 1}}]}},
            {"check": {"kind": "sketch", "active": true, "lines": {"equals": 4}, "dof": {"max": 2}}}
        ]});
        let proof = proof(&lesson, &json!(1));
        assert_eq!(proof["any"], json!([{"kind": "sketch", "lines": {"equals": 4}}, {"kind": "sketch", "lines": {"equals": 4}, "dof": {"max": 2}}]));
    }

    #[cfg(feature = "next")]
    #[test]
    fn only_someone_who_began_is_welcomed_back() {
        assert!(!has_begun(&Value::Null));
        assert!(!has_begun(&progress::empty_progress()));
        assert!(has_begun(&json!({"v": 1, "at": "extrude", "lessons": {}})));
        assert!(has_begun(&json!({"v": 1, "done": "~wi7g", "lessons": {}})));
    }

    #[cfg(feature = "next")]
    #[test]
    fn a_finished_step_goes_on_only_where_the_app_and_the_check_can() {
        let state = |kind: &str, auto: bool| json!({"mode": "try", "lesson": "x", "step": 3, "reached": 2, "auto": auto, "check": {"kind": kind}});
        assert!(goes_on(&state("sketch", true)));
        assert!(goes_on(&state("camera_moved", true)));
        assert!(!goes_on(&state("sketch", false)), "an app that doesn't press Next for us");
        #[cfg(feature = "next")]
        {
            assert!(hears_the_view(&state("sketch", true)), "opening a sketch turns the view, and the step still moves on");
            assert!(!hears_the_view(&state("sketch", false)));
        }
        assert!(!goes_on(&state("materials", true)), "only Next can judge this one");
        assert_eq!(waiting(&state("materials", true)), THEN_NEXT);
        for line in [DONE, THEN_NEXT, LOOK, ASK, EDITING, FINISH_LEFT] {
            assert!(!without_next(line).contains("Next"), "{line}");
        }
        // Going back to a finished step leaves it on the page: it isn't open any more.
        let mut back = state("camera_moved", true);
        back["reached"] = json!(3);
        assert_eq!(view(&back), View::Read);
        assert_eq!(refresh_status(&back, false).unwrap(), json!({}));
        assert_eq!(go_on()["follow_up"]["button"], "next");
    }

    #[test]
    fn each_line_is_marked_when_it_has_happened() {
        let lines = json!([
            {"text": "Take tool A.", "when": {"tool": "sketch.dimension"}},
            {"text": "Click the dot.", "when": {"tool": "sketch.dimension", "picks": 1}},
            {"text": "Click the edge.", "when": {"tool": "sketch.dimension", "picks": 2}},
            {"text": "Type 40."},
            {"text": "Let it go.", "when": {"tool": "none"}}]);
        let marks = |tool: Value, done: bool| -> String { ticked(&lines, &tool, done).iter().map(|l| if l.starts_with('✓') { '✓' } else { '-' }).collect() };
        assert_eq!(marks(Value::Null, false), "-----");
        assert_eq!(marks(json!({"command": "sketch.line", "points": 0, "picks": 0}), false), "-----");
        assert_eq!(marks(json!({"command": "sketch.dimension", "points": 0, "picks": 0}), false), "✓----");
        assert_eq!(marks(json!({"command": "sketch.dimension", "points": 0, "picks": 2}), false), "✓✓✓--");
        let running = json!({"command": "sketch.dimension", "points": 0, "picks": 0});
        assert_eq!(marks(running.clone(), true), "✓✓✓✓-");
        assert!(tool_in_hand(&lines, &running) && !tool_in_hand(&lines, &Value::Null));
        let line = |points: u64| put_away(&json!({"command": "sketch.line", "points": points}));
        assert_eq!((line(1), line(0), put_away(&running)), ("Almost. Now press Esc twice.", "Almost. Press Esc once more.", "Almost. Now press Esc."));
        assert_eq!(marks(Value::Null, true), "✓✓✓✓✓");
        assert_eq!(ticked(&lines, &Value::Null, false)[3], "4. Type 40.");
        assert_eq!(ticked(&json!([{"text": "Click Fit."}]), &Value::Null, false), ["Click Fit."]);
        // An open box counts like a tool, and a tool in a sketch goes first.
        let form = json!({"command": "solid.fillet", "picks": 1});
        assert_eq!(in_hand(&json!({"tool": null, "form": form})), form);
        assert_eq!(in_hand(&json!({"tool": {"command": "sketch.line"}, "form": form}))["command"], "sketch.line");
        assert_eq!(in_hand(&json!({"tool": null, "dialog": true})), Value::Null);
    }

    #[test]
    fn a_step_is_told_for_the_learners_own_mouse_and_screen() {
        let step = json!({"id": "s", "task": "Roll the wheel.", "do": [{"text": "Roll the wheel."}], "touchpad": {"task": "Pinch."}, "on_axes": {"hints": ["The ball."]}, "on_cube": {"hints": ["The side."]}});
        let told = |state: Value| { let f = fitted(&state, &step); (f["task"].clone(), f["do"].is_array(), f["hints"][0].clone()) };
        assert_eq!(told(json!({})), (json!("Roll the wheel."), true, Value::Null));
        assert_eq!(told(json!({"device": "touchpad", "navigator": "axes"})), (json!("Pinch."), false, json!("The ball.")));
        assert_eq!(told(json!({"device": "mouse", "navigator": "tower"})), (json!("Roll the wheel."), true, json!("The side.")));
    }

    #[cfg(feature = "next")]
    #[test]
    fn the_picture_fits_the_learners_screen() {
        let files = "a/s.png\na/s.light.png\na/s.cube.png\na/t.png\na/t.touchpad.light.png";
        let file = |state: Value, step: &str| step_picture(&state, "a", step, files);
        assert_eq!(file(json!({}), "s"), "pictures/steps/a/s.png");
        assert_eq!(file(json!({"theme": "light", "navigator": "axes"}), "s"), "pictures/steps/a/s.light.png");
        assert_eq!(file(json!({"theme": "light", "navigator": "custom"}), "s"), "pictures/steps/a/s.cube.png");
        assert_eq!(file(json!({"theme": "light", "device": "touchpad"}), "t"), "pictures/steps/a/t.touchpad.light.png");
        assert_eq!(file(json!({"theme": "dark", "device": "touchpad"}), "t"), "pictures/steps/a/t.png");
        assert_eq!(file(json!({}), "new"), "pictures/steps/a/new.png");
    }

    #[test]
    fn the_wrong_sheet_is_named_with_the_way_out() {
        let check = json!({"kind": "sketch", "active": true, "plane": "XY"});
        let front = json!({"id": 1, "plane": {"origin": [0, 0, 0], "x_dir": [1, 0, 0], "y_dir": [0, 0, 1]}});
        let seen = checks::Snapshot { inspect: json!({"active_sketch": 1}), sketches: vec![front], ..Default::default() };
        let said = how_it_stands(&json!({"mode": "try"}), &check, &seen, checks::evaluate(&check, &seen, None));
        assert_eq!(said, ["You picked the sheet that stands up in front. This one goes on the sheet lying flat. Press Show me, and we put it right."]);
    }

    #[test]
    fn next_at_once_on_a_step_we_cant_see_is_asked_about() {
        let state = json!({"entered_at": 100});
        assert!(hurried(&state, 101));
        assert!(!hurried(&state, 160));
        assert!(!hurried(&json!({}), 160));
        assert!(!hurried(&state, 90));
    }

    /// Why? and Hint open under the buttons: the words above and the picture stay as they are, the same button
    /// closes them, and the next step begins with them closed.
    #[cfg(feature = "next")]
    #[test]
    fn a_hint_and_the_reason_open_under_the_buttons_and_the_picture_stays() {
        let people = People { learners: json!({"list": []}), progress: json!({}), changed: false };
        let course = json!({"lessons": [{"id": "a", "number": 7, "title": "T", "steps": [
            {"id": "s", "title": "S", "task": "Do it.", "narration": "The reason.", "picture": {}, "hints": ["One.", "Two."]},
            {"id": "t", "title": "S", "task": "Do it.", "picture": {}}]}]});
        let closed = json!({"mode": "try", "lesson": "a", "step": 0, "reached": -1, "hints": 0, "device": "mouse"});
        let (words, under) = page(&closed, &course, &people);
        let shown = picture(&closed, &course);
        assert!(under.is_empty() && !shown.is_null());
        for open in [json!({"why": true}), json!({"hints": 1})] {
            let mut state = closed.clone();
            state.as_object_mut().unwrap().extend(open.as_object().unwrap().clone());
            let (still, under) = page(&state, &course, &people);
            assert_eq!((still, under.len()), (words.clone(), 1));
            assert_eq!(picture(&state, &course), shown);
        }
        let mut state = closed;
        state["why"] = json!(true);
        turn_to(&mut state, 1);
        assert!(state["why"].is_null() && state["hints"] == 0);
    }

    #[test]
    fn a_lesson_left_partway_says_where_it_goes_on() {
        let people = People { learners: json!({"list": []}), progress: json!({"lessons": {"a": {"last": 4}}}), changed: false };
        let course = json!({"lessons": [{"id": "a", "number": 7, "title": "T", "steps": []}, {"id": "b", "number": 8, "title": "U", "steps": []}]});
        let blocked = |id: &str| page(&json!({"mode": "try", "blocked": id}), &course, &people).0.join(" ");
        assert!(blocked("a").contains("up to step 5"), "{}", blocked("a"));
        assert!(blocked("b").contains("New Design, then press Start."), "{}", blocked("b"));
    }

    #[test]
    fn a_demo_follows_the_learners_part() {
        let p = json!({"p0": [{"$box": "max.x"}, {"$box": "min.z"}], "p1": [{"$box": "max.x", "plus": 12}, 4]});
        assert!(names_box(&p) && !names_box(&json!({"p0": [1, 2]})));
        let bbox = json!({"min": [-15, -15, 7.5], "max": [14.999999999999998, 15, 30]});
        assert_eq!(resolve_box(&p, &bbox).unwrap(), json!({"p0": [15.0, 7.5], "p1": [27.0, 4]}));
        assert!(resolve_box(&p, &Value::Null).is_err());
    }

    #[test]
    fn what_is_wrong_is_said_only_after_next() {
        let check = json!({"kind": "bodies", "count": {"equals": 1}});
        let seen = checks::Snapshot { inspect: json!({"bodies": []}), ..Default::default() };
        let lines = |state: Value| how_it_stands(&state, &check, &seen, checks::evaluate(&check, &seen, None));
        assert!(lines(json!({"mode": "try"})).is_empty());
        assert_eq!(lines(json!({"mode": "try", "looked": true})).len(), 1);
        let done = checks::Snapshot { inspect: json!({"bodies": [{}]}), ..Default::default() };
        assert_eq!(how_it_stands(&json!({"mode": "try"}), &check, &done, checks::evaluate(&check, &done, None)), [DONE]);
        // A number typed wrong is named at once; a step not begun, or half done, isn't.
        let wrong = |m: &[&str]| typed_wrong(&json!({"dof": {"max": 1}}), &m.iter().map(|m| m.to_string()).collect::<Vec<_>>());
        assert!(wrong(&["a dimension of 80 mm (found 60 mm)"]));
        assert!(!wrong(&["a dimension of 80 mm", "at most 1 degree of freedom left (now 2)"]));
        assert!(wrong(&["The circle's center should be 40 mm from the edge."]));
        assert!(!wrong(&["The circle's center should be 40 mm from the edge.", "at most 1 degrees of freedom left (now 2)"]));
        // So is a finished shape in the wrong place, but not one still being drawn.
        let misplaced = |m: &[&str]| typed_wrong(&json!({"lines": {"equals": 4}, "outline": {"left": {"min": 0.1}}}), &m.iter().map(|m| m.to_string()).collect::<Vec<_>>());
        assert!(misplaced(&["The rectangle belongs beside the dot."]));
        assert!(misplaced(&["at most 2 degrees of freedom left (now 4)", "The corner belongs on the dot."]));
        assert!(!misplaced(&["exactly 4 lines (found 0)", "The rectangle belongs beside the dot."]));
        // And a sketch started somewhere else, until Undo takes it back.
        let top = json!({"all": [{"kind": "sketch_open", "open": true}, {"kind": "sketch", "active": true, "plane": "XY", "offset": 8}]});
        let start = |m: &[&str]| typed_wrong(&top, &m.iter().map(|m| m.to_string()).collect::<Vec<_>>());
        assert!(start(&["on a plane at 8 mm (found 0 mm)"]));
        assert!(!start(&["a sketch open for editing"]));
        let undone = checks::Snapshot { inspect: json!({"timeline": [{}, {}], "sketches": [{}], "active_sketch": null}), ..Default::default() };
        let said = how_it_stands(&json!({"mode": "try", "looked": true}), &top, &undone, checks::evaluate(&top, &undone, None));
        assert!(said[0].starts_with("Still needed: a sketch."), "{said:?}");
        // Undo past the start of the sketch they were in.
        let gone = checks::Snapshot { inspect: json!({"timeline": [], "sketches": [], "active_sketch": null}), ..Default::default() };
        let draw = json!({"kind": "sketch", "active": true, "lines": {"equals": 0}});
        assert_eq!(how_it_stands(&json!({"mode": "try", "drawing": 1}), &draw, &gone, checks::evaluate(&draw, &gone, None)), [SKETCH_GONE]);
        assert_ne!(how_it_stands(&json!({"mode": "try"}), &draw, &gone, checks::evaluate(&draw, &gone, None)), [SKETCH_GONE]);
        // Nor does the word about Show me stay once the step is done.
        assert_eq!(how_it_stands(&json!({"mode": "try", "show_missed": true}), &check, &done, checks::evaluate(&check, &done, None)), [DONE]);
    }

    #[cfg(feature = "next")]
    #[test]
    fn a_missing_progress_folder_is_said_before_it_is_asked_for() {
        assert!(!folder_chosen(&json!({"grants": {"folders": []}})));
        assert!(folder_chosen(&json!({"grants": {"folders": [{"name": "progress", "read": true, "write": true}]}})));
        assert!(folder_chosen(&json!({"grants": null})));
        assert!(folder_first("import").contains("Press Import again"));
    }

    #[test]
    fn what_next_found_stays_where_a_change_cannot_be_judged() {
        let check = json!({"kind": "drawing", "dimensions": {"min": 1}});
        let state = |stood: &str| json!({"looked": true, "stood": [stood]});
        let said = state("Still needed: 1 dimension.");
        assert_eq!(last_check(&said, &check, None).unwrap(), "Last check: Still needed: 1 dimension. Press Next to check again.");
        assert_eq!(last_check(&said, &check, Some(false)), None);
        assert_eq!(last_check(&json!({"stood": ["Still needed: 1 dimension."]}), &check, None), None);
        assert_eq!(last_check(&state(ASK), &check, None), None);
        assert_eq!(last_check(&said, &json!({"kind": "camera_moved"}), None), None);
    }

    #[test]
    fn did_that_is_asked_only_where_nothing_can_tell() {
        let check = json!({"kind": "camera_moved", "min_deg": 20});
        let seen = checks::Snapshot::default();
        let lines = how_it_stands(&json!({"mode": "try"}), &check, &seen, checks::evaluate(&check, &seen, None));
        assert_eq!(lines.is_empty(), cfg!(feature = "next"));
    }

    #[test]
    fn a_step_is_a_title_and_what_to_do_and_the_rest_is_asked_for() {
        let people = People { learners: json!({"list": []}), progress: json!({}), changed: false };
        let course = json!({"lessons": [{"id": "a", "number": 1, "title": "T", "steps": [{"title": "Do this", "task": "Take tool A.", "narration": "A long reason.", "introduces": ["x"], "hints": ["H1", "H2"]}]}], "concepts": [{"id": "x", "term": "Dimension", "definition": "A size you type."}]});
        let mut state = json!({"mode": "try", "lesson": "a", "step": 0, "reached": -1, "hints": 0});
        assert_eq!(page(&state, &course, &people), (vec!["Do this".into(), "Take tool A.".into()], vec![]));
        state["hints"] = json!(2);
        assert_eq!(page(&state, &course, &people).1, ["Hint 2 of 2: H2"]);
        state["hints"] = json!(0);
        state["why"] = json!(true);
        assert_eq!(page(&state, &course, &people).1, ["A long reason."]);
        let mut later = course.clone();
        later["lessons"][0]["number"] = json!(11);
        assert_eq!(page(&state, &later, &people).1, ["A long reason.", "Dimension: A size you type."]);
        state["mode"] = json!("watch");
        assert_eq!(page(&state, &course, &people), (vec!["Do this".into(), "A long reason.".into()], vec!["Dimension: A size you type.".into()]));
    }

    #[test]
    fn a_shape_of_another_kind_is_named() {
        let seen = |curves: Value| checks::Snapshot { inspect: json!({"active_sketch": 3}), sketches: vec![json!({"id": 3, "curves": curves})], ..Default::default() };
        let circle = seen(json!([{"id": "l1", "type": "line"}, {"id": "c1", "type": "circle"}]));
        let say = |before: Value, check: Value, seen: &checks::Snapshot| wrong_shape(&json!({"sketch": 3, "ids": before}), &check, seen).unwrap_or_default();
        assert!(say(json!(["l1"]), json!({"kind": "sketch", "active": true, "lines": {"min": 4}}), &circle).starts_with("You drew a circle, and this step needs a rectangle."));
        assert!(say(json!(["l1"]), json!({"kind": "sketch", "active": true, "lines": {"min": 2}}), &circle).contains("needs a line."));
        assert_eq!(say(json!(["l1"]), json!({"kind": "sketch", "active": true, "circles": {"min": 1}}), &circle), "", "that is what was asked for");
        assert_eq!(say(json!(["l1", "c1"]), json!({"kind": "sketch", "active": true, "lines": {"min": 4}}), &circle), "", "drawn in an earlier step");
        assert_eq!(say(Value::Null, json!({"kind": "sketch", "active": true, "lines": {"min": 4}}), &circle), "");
        let line = seen(json!([{"id": "l1", "type": "line"}]));
        assert!(say(json!([]), json!({"kind": "sketch", "active": true, "circles": {"equals": 1}}), &line).contains("needs a circle."));
    }

    #[test]
    fn a_demo_for_the_part_needs_the_sketch_finished() {
        let step = |command: &str| json!({"demo": [{"view": "home"}, {"command": command}]});
        assert!(works_on_the_part(&step("parameters.change")));
        assert!(!works_on_the_part(&step("sketch.dimension")));
        assert!(!works_on_the_part(&json!({})));
    }

    #[test]
    fn show_me_clears_only_what_this_step_drew() {
        let sketch = |id: u64, ids: Value| json!({"sketch": id, "ids": ids});
        assert_eq!(added(&sketch(1, json!(["l1", "l2"])), &sketch(1, json!(["l1", "l2", "c1"]))), [json!("c1")]);
        assert!(added(&Value::Null, &sketch(1, json!(["l1"]))).is_empty(), "no sketch was open when the step began");
        assert!(added(&sketch(1, json!([])), &sketch(2, json!(["l1"]))).is_empty(), "another sketch is not this step's");
        assert!(added(&sketch(1, json!(["l1"])), &Value::Null).is_empty());
    }

    #[test]
    fn coming_back_says_where_to_go_on() {
        let people = People { learners: json!({"list": []}), progress: json!({"at": "b", "lessons": {"a": {"done": 1}, "b": {"last": 2}}}), changed: false };
        let course = json!({"lessons": [{"id": "a", "number": 1, "title": "T", "steps": []}, {"id": "b", "number": 2, "title": "U", "steps": []}]});
        let head = page(&json!({"mode": "try"}), &course, &people).0;
        assert_eq!(head[0], "Welcome back");
        assert!(head[1].starts_with("Press Start to go on with lesson "), "{head:?}");
        // The first lesson finished and the second not begun: only the list of finished lessons knows.
        let mut progress = json!({});
        progress::finish(&mut progress, "a");
        let people = People { learners: json!({"list": []}), progress, changed: false };
        assert!(page(&json!({"mode": "try"}), &course, &people).0.join(" ").contains("lesson 2"));
    }

    #[test]
    fn someone_new_is_told_to_press_start() {
        let people = People { learners: json!({"list": []}), progress: json!({}), changed: false };
        let (head, tail) = page(&json!({"mode": "try", "done": {}}), &json!({"lessons": []}), &people);
        assert!(head.join(" ").contains("Press Start for lesson 1"), "{head:?}");
        assert!(!head.join(" ").contains("0 lessons"), "{head:?}");
        assert!(tail.is_empty());
    }

    #[test]
    fn labels_become_view_ids() {
        let drawing = json!({"sheets": [{"views": [{"id": "a1", "label": "Front"}, {"id": "b2", "label": "Above Front"}]}]});
        let params = json!({"parent": {"$view": "Above Front"}, "list": [{"$view": "Front"}], "at": {"$view": "Front", "x": 1}});
        assert!(names_view(&params));
        assert!(!names_view(&json!({"parent": "a1", "at": {"$view": "Front", "x": 1}})));
        let got = resolve_views(&params, &drawing).ok().unwrap();
        assert_eq!(got, json!({"parent": "b2", "list": ["a1"], "at": {"$view": "Front", "x": 1}}));
        assert!(resolve_views(&json!({"view": {"$view": "Detail A"}}), &drawing).is_err());
    }

    #[test]
    fn a_curve_drawn_again_stands_for_the_first_one() {
        let params = json!({"entities": ["origin", "c1.center", "l2"], "type": "horizontal", "value": 40});
        assert!(names_curve(&params));
        assert!(!names_curve(&json!({"type": "circle", "entities": ["origin"], "value": "40 mm"})));
        let first = json!({"curves": [{"id": "l1", "type": "line"}, {"id": "l2", "type": "line"}, {"id": "c1", "type": "circle"}]});
        assert_eq!(resolve_curves(&params, &first), params);
        let again = json!({"curves": [{"id": "l9", "type": "line", "link": "j1"}, {"id": "l5", "type": "line"}, {"id": "l6", "type": "line"}, {"id": "c3", "type": "circle"}]});
        assert_eq!(resolve_curves(&params, &again)["entities"], json!(["origin", "c3.center", "l6"]));
    }

    #[test]
    fn a_step_in_history_is_found_by_its_place() {
        // The third step was undone and made again, so its id is 5.
        let ids = ids_of(&json!([{"id": 1}, {"id": 2}, {"id": 5}]));
        let params = json!({"sketch": {"$feature": 3}, "features": [{"$feature": "3"}, {"$feature": "1"}], "distance": 3});
        assert!(names_place(&params, "$feature"));
        assert!(!names_place(&params, "$part"));
        assert!(!names_place(&json!({"sketch": 3}), "$feature"));
        assert_eq!(resolve_places(&params, "$feature", &ids).ok().unwrap(), json!({"sketch": 5, "features": ["5", "1"], "distance": 3}));
        assert!(resolve_places(&json!({"sketch": {"$feature": 4}}), "$feature", &ids).is_err());
        let row = json!({"values": {"param:width": "6 mm", "suppress:$feature:3": true}});
        assert!(names_place(&row, "$feature"));
        assert_eq!(resolve_places(&row, "$feature", &ids).ok().unwrap(), json!({"values": {"param:width": "6 mm", "suppress:5": true}}));
    }
}

#[cfg(test)]
mod now_you_tests {
    use super::*;

    const LINES: &str = "tour\t{\"goal\":\"A box.\"}\nother\t{}\n";

    fn task() -> Value {
        json!({"goal": "A box.", "sizes": ["Outside: 4 x 3 x 1.", "Hole 2 across."], "tools": [{"tool": "Box", "makes": "BoxFeature"}, {"tool": "Hole", "makes": "HoleFeature"}],
            "shape": {"bodies": [{"box": [4, 3, 1], "volume": 12, "center": [0, 0, 0]}]}})
    }

    fn people(done: bool) -> People {
        let mut progress = progress::empty_progress();
        if done {
            progress::finish(&mut progress, "tour");
        }
        People { learners: progress::new_learners(0), progress, changed: false }
    }

    fn running() -> Value {
        let mut state = json!({"mode": "watch", "lesson": "tour", "finished": true, "step": 7, "reached": 7, "left": {"lesson": "tour"}});
        set_now_you(&mut state, "tour", &task(), true);
        state
    }

    #[test]
    fn every_challenge_in_this_build_can_be_read() {
        for line in CHALLENGES.lines() {
            let id = line.split_once('\t').expect("an id and a challenge").0;
            let one = challenge(id).expect(id);
            assert!(one["goal"].is_string() && one["sizes"][0].is_string() && one["tools"][0]["tool"].is_string(), "{id}");
            assert_eq!(shape_check(&one)["kind"], "shape", "{id}");
            assert!(one["shape"]["bodies"][0]["box"].is_array(), "{id}");
        }
        assert!(challenge("no-such-lesson").is_none());
    }

    #[test]
    fn a_finished_lesson_offers_its_part_and_one_under_way_does_not() {
        let done = people(true);
        assert!(offers(&json!({"mode": "try", "lesson": "tour", "finished": true, "step": 3, "reached": 3}), &done, LINES));
        assert!(offers(&json!({"mode": "try", "lesson": null, "blocked": "tour"}), &done, LINES), "picked in the list, and waiting for an empty design");
        assert!(offers(&json!({"mode": "try", "lesson": "tour", "step": 0, "reached": -1}), &done, LINES), "picked in an empty design");
        assert!(offers(&json!({"mode": "watch", "lesson": "tour", "step": 0, "reached": 0}), &done, LINES), "in Watch the first step has played by then");
        assert!(!offers(&json!({"mode": "try", "lesson": "tour", "step": 1, "reached": 0}), &done, LINES));
        assert!(!offers(&json!({"mode": "try", "lesson": "tour", "step": 0, "reached": -1}), &people(false), LINES), "not finished once yet");
        assert!(!offers(&json!({"mode": "try", "lesson": "drawing", "finished": true}), &done, LINES), "no part to make");
        assert!(!offers(&json!({"mode": "now-you", "lesson": "tour", "finished": true}), &done, LINES));
        assert!(!offers(&json!({"mode": "try", "lesson": null}), &done, LINES));
    }

    #[test]
    fn the_part_begins_with_nothing_of_the_lesson_and_keeps_how_they_learn() {
        let state = running();
        assert_eq!((&state["mode"], usual(&state)), (&json!("now-you"), json!("watch")));
        assert_eq!((&state["step"], &state["reached"], &state["finished"]), (&json!(0), &json!(-1), &json!(false)));
        assert_eq!(state["check"]["kind"], "shape");
        assert!(state["left"].is_null() && state["blocked"].is_null());
        assert_eq!(view(&state), View::NowYou);
        let mut auto = state.clone();
        auto["auto"] = json!(true);
        assert!(!goes_on(&auto), "the learner says when it is ready");
    }

    #[test]
    fn it_waits_for_an_empty_design() {
        let mut state = json!({"mode": "try", "lesson": "tour", "finished": true});
        set_now_you(&mut state, "tour", &task(), false);
        assert_eq!((&state["blocked"], &state["lesson"], &state["check"]), (&json!("tour"), &Value::Null, &Value::Null));
        assert_eq!(view(&state), View::Welcome);
        let course = json!({"lessons": [{"id": "tour", "number": 1, "title": "Capstone: box", "steps": [{}]}]});
        assert_eq!(page(&state, &course, &people(true)).0, ["Now you: box", "Choose File > New Design, then press Start."]);
        // Begun again from there, it still knows how they learn.
        set_now_you(&mut state, "tour", &task(), true);
        assert_eq!(usual(&state), "try");
    }

    #[test]
    fn afterwards_lessons_go_on_as_before() {
        let mut state = running();
        state["finished"] = json!(true);
        leave_now_you(&mut state).unwrap();
        assert_eq!((&state["mode"], &state["lesson"], &state["finished"]), (&json!("watch"), &Value::Null, &json!(false)));
        let mut lesson = json!({"mode": "try", "lesson": "tour"});
        leave_now_you(&mut lesson).unwrap();
        assert_eq!(lesson["lesson"], "tour");
    }

    #[test]
    fn a_part_left_for_another_lesson_goes_on_in_its_own_design() {
        let mut part = running();
        part["design"] = json!("d1");
        part["reached"] = json!(-1);
        let picked = json!({"mode": "watch", "lesson": null, "blocked": "tour", "design": "d1", "device": "mouse", "left": part});
        for (lesson, here) in [("other", json!("d1")), ("tour", json!("d2")), ("tour", Value::Null)] {
            let mut state = picked.clone();
            assert!(!take_up_now_you(&mut state, lesson, &here), "{lesson} in {here}");
            assert_eq!(state, picked);
        }
        let mut state = picked.clone();
        assert!(take_up_now_you(&mut state, "tour", &json!("d1")));
        assert!(now_you(&state) && state["blocked"].is_null() && state["left"].is_null());
        assert_eq!((&state["lesson"], &state["device"], usual(&state)), (&json!("tour"), &json!("mouse"), json!("watch")));
        // A lesson with steps that was left there is no part to go on with.
        let mut steps = json!({"mode": "try", "left": {"mode": "try", "lesson": "tour", "design": "d1"}});
        assert!(!take_up_now_you(&mut steps, "tour", &json!("d1")));
    }

    #[test]
    fn another_learner_gets_nothing_of_the_part() {
        let mut state = running();
        end_now_you(&mut state);
        assert_eq!((&state["mode"], &state["lesson"], &state["check"], &state["left"]), (&json!("watch"), &Value::Null, &Value::Null, &Value::Null));
    }

    #[test]
    fn making_it_again_moves_no_lesson() {
        let mut who = people(true);
        let before = who.progress.clone();
        let mut state = running();
        state["finished"] = json!(true);
        sync_progress(&state, &mut who);
        assert_eq!(who.progress, before);
    }

    #[test]
    fn the_page_has_what_to_do_and_the_sizes_and_a_hint_when_asked() {
        let mut state = running();
        let lesson = json!({"id": "tour", "title": "Tour"});
        let (head, tail) = page_now_you(&state, &lesson, &task());
        assert_eq!(head[0], "Now you: Tour");
        assert!(head[head.len() - 3].ends_with(&format!("{PRESS_CHECK}.")), "{head:?}");
        assert_eq!(head[head.len() - 2..], ["Outside: 4 x 3 x 1.", "Hole 2 across."]);
        assert!(tail.is_empty());
        state["hint"] = json!("Next tool: Box.");
        assert_eq!(page_now_you(&state, &lesson, &task()).1, ["Next tool: Box."]);
    }

    #[test]
    fn hints_name_one_tool_more_each_time_and_follow_the_work() {
        let mut state = running();
        let tools = task()["tools"].clone();
        let mut hint = |made: &[&str]| {
            hint_now_you(&mut state, &tools, made);
            state["hint"].as_str().unwrap().to_string()
        };
        assert_eq!(hint(&[]), "Next tool: Box.");
        assert_eq!(hint(&[]), "Next tool: Hole.");
        assert_eq!(hint(&["BoxFeature"]), "Next tool: Hole.", "counted anew from what is there");
        assert!(hint(&["BoxFeature", "HoleFeature"]).starts_with(NO_MORE_TOOLS));
    }

    #[test]
    fn what_is_open_comes_before_the_shape() {
        let check = shape_check(&task());
        let body = json!({"name": "Body1", "volume_mm3": 12, "bbox": {"min": [0, 0, 0], "max": [4, 3, 1]}, "center_of_mass": [2, 1.5, 0.5]});
        let seen = |inspect: Value| checks::Snapshot { inspect, ..Default::default() };
        assert_eq!(judge_now_you(&check, &seen(json!({"bodies": [body], "timeline": [{}], "marker": 1}))), None);
        assert_eq!(judge_now_you(&check, &seen(json!({"bodies": [], "timeline": [], "marker": 0}))).as_deref(), Some("Not quite. There is no solid part yet."));
        assert_eq!(judge_now_you(&check, &seen(json!({"active_sketch": 1, "bodies": []}))).as_deref(), Some(SKETCH_OPEN));
        let open = judge_now_you(&check, &seen(json!({"bodies": [], "timeline": [{}, {}], "marker": 1}))).unwrap();
        assert!(open.contains(PRESS_CHECK), "{open}");
    }

    #[test]
    fn a_second_mark_stands_for_the_part_made_without_steps() {
        assert_eq!([marks(false, false), marks(true, false), marks(true, true)], ["", "  ✓", "  ✓✓"]);
    }
}
