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

#[cfg(any(feature = "next", test))]
mod again;
mod checks;
mod drawn;
#[cfg(feature = "next")]
mod log;
#[cfg(feature = "next")]
mod controls;
mod plain;
mod progress;
#[cfg(any(feature = "next", test))]
mod room;
mod search;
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
use std::sync::atomic::Ordering::Relaxed;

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

/// Whether this run is a read entry, which has little fuel.
fn listening() -> bool {
    READ_ENTRY.load(Relaxed)
}

/// Runs a command; from `document.inspect`, only the parts something here reads.
fn run(command: &str, params: &Value) -> Result<Value, PluginError> {
    run_for(command, params, if command == "document.inspect" { &slim::DESIGN } else { &slim::Keep::All })
}

/// Runs a command and reads these parts of its reply.
fn run_for(command: &str, params: &Value, keep: &slim::Keep) -> Result<Value, PluginError> {
    if listening() && (unread() || !READS.contains(&command)) {
        // Not judged here, then: Next (an edit) judges the step.
        UNREAD.store(true, Relaxed);
        return Ok(Value::Null);
    }
    let reply = commands::run(command, &params.to_string())?;
    match slim::read(&reply, keep, &affords) {
        Err(slim::Stop::Spent) => {
            UNREAD.store(true, Relaxed);
            Ok(Value::Null)
        }
        read => read.map_err(|e| invalid(command, e)),
    }
}

/// Calls a press keeps for what comes after `again`: judging the step, storing everything and writing the page.
#[cfg(any(feature = "next", test))]
const CALLS_AFTER: u64 = 120;

/// Whether a press that has made `used` of its calls may spend one more on `again`. The app ends a run that makes too
/// many, and what the learner pressed is lost. Putting the design back must always work.
#[cfg(any(feature = "next", test))]
fn may_ask(command: &str, used: u64, limit: u64) -> bool {
    command == "edit.restore_checkpoint" || used + CALLS_AFTER < limit
}

/// A command and all of its reply, for `again`, which looks at everything. Only for a press: a listener has no fuel for it.
#[cfg(feature = "next")]
fn run_whole(command: &str, params: &Value) -> Result<Value, PluginError> {
    let usage = craft::plugin::control::usage();
    if !may_ask(command, usage.host_calls_used, usage.host_calls_limit) {
        return Err(invalid(command, "this press has made too many calls"));
    }
    serde_json::from_str(&commands::run(command, &params.to_string())?).map_err(|e| invalid(command, e))
}

/// `sketch.inspect`, only the parts a check with these needs looks at. None when it is too long to read here.
fn read_sketch(id: &Value, needs: &checks::Needs) -> Result<Option<Value>, PluginError> {
    if unread() {
        return Ok(None);
    }
    let reply = commands::run("sketch.inspect", &json!({"sketch": id}).to_string())?;
    match slim::sketch(&reply, needs, &affords) {
        Err(slim::Stop::Spent) => Ok(None),
        read => read.map(Some).map_err(|e| invalid("sketch.inspect", e)),
    }
}

/// What a read entry keeps back while it reads: its fuel is fixed, and running out shows the learner an error. This
/// much is for judging the step and writing the page, with a fifth of the released app's 1,000,000 to spare.
const SPARE: u64 = 300_000;
/// And this much for each value it has built, since a check goes through them more than once.
const EACH_VALUE: u64 = 500;
/// Writing the page takes less than this. With less left, the page stays as it is.
const WRITING: u64 = 100_000;
/// What is kept back instead of `SPARE` where a saved page comes after the reading: it is much longer than one line.
#[cfg(feature = "next")]
const SPARE_FOR_A_PAGE: u64 = 500_000;

/// What this run keeps back: `SPARE`, or `SPARE_FOR_A_PAGE`.
static KEPT_BACK: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(SPARE);

/// Values a read entry has built from replies so far.
static VALUES_BUILT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);

/// Whether a read entry that has built `more` values can afford to read on. A press has far more fuel, and isn't asked.
fn affords(more: usize) -> bool {
    if !listening() {
        return true;
    }
    let built = VALUES_BUILT.fetch_add(more, Relaxed) + more;
    enough(fuel_left(), KEPT_BACK.load(Relaxed), built)
}

/// Whether `left` still covers what is kept back and a look at the values built.
fn enough(left: u64, kept_back: u64, built: usize) -> bool {
    left >= kept_back + EACH_VALUE * built as u64
}

/// The fuel this run has left, as the app counts it.
fn fuel_left() -> u64 {
    #[cfg(target_arch = "wasm32")]
    {
        let usage = craft::plugin::control::usage();
        usage.fuel_limit.saturating_sub(usage.fuel_used)
    }
    // Unit tests run without an app.
    #[cfg(not(target_arch = "wasm32"))]
    {
        u64::MAX
    }
}

/// Set when a read entry could not read something. Next, which has far more fuel, judges the step then.
static UNREAD: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Set when only older sketches were left out: what the newer ones prove still holds.
static SKETCHES_LEFT_OUT: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Nothing read yet, and nothing left out.
fn read_afresh() {
    VALUES_BUILT.store(0, Relaxed);
    KEPT_BACK.store(SPARE, Relaxed);
    UNREAD.store(false, Relaxed);
    SKETCHES_LEFT_OUT.store(false, Relaxed);
}

/// Whether something could not be read, so what was read says nothing.
fn unread() -> bool {
    UNREAD.load(Relaxed)
}

/// What the check says of what was read, or None when too little was.
fn judged(check: &Value, seen: &checks::Snapshot, base_volume: Option<f64>) -> Option<checks::Verdict> {
    if unread() {
        return None;
    }
    let verdict = checks::evaluate(check, seen, base_volume);
    if verdict.ok != Some(true) && SKETCHES_LEFT_OUT.load(Relaxed) {
        // The sketch that fits may be one of those.
        UNREAD.store(true, Relaxed);
        return None;
    }
    Some(verdict)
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

/// What is stored now, by length. Read once in a run, before the first value is stored.
#[cfg(feature = "next")]
static ROOM: std::sync::Mutex<Option<room::Room>> = std::sync::Mutex::new(None);

/// Whether the app would take this value. Asked first, since a value it refuses ends the run.
#[cfg(feature = "next")]
fn fits(key: &str, value: &str) -> Result<bool, PluginError> {
    let mut held = ROOM.lock().unwrap_or_else(|e| e.into_inner());
    if held.is_none() {
        let mut all = room::Room::default();
        for name in user_storage::list()? {
            if let Some(stored) = user_storage::get(&name)? {
                all.note(&name, stored.len());
            }
        }
        *held = Some(all);
    }
    Ok(held.as_ref().is_none_or(|all| all.fits(key, value.len())))
}

fn store(key: &str, value: &str) -> Result<(), PluginError> {
    user_storage::set(key, value)?;
    #[cfg(feature = "next")]
    if let Some(all) = ROOM.lock().unwrap_or_else(|e| e.into_inner()).as_mut() {
        all.note(key, value.len());
    }
    Ok(())
}

fn unstore(key: &str) -> Result<(), PluginError> {
    user_storage::remove(key)?;
    #[cfg(feature = "next")]
    if let Some(all) = ROOM.lock().unwrap_or_else(|e| e.into_inner()).as_mut() {
        all.forget(key);
    }
    Ok(())
}

/// Stores a value. When the room is full, other things make way for it, the least missed first: the log, what Start
/// over would need, the page of a lesson left behind, and the search.
fn keep(key: &str, value: &str) -> Result<(), PluginError> {
    #[cfg(feature = "next")]
    {
        if !fits(key, value)? {
            unstore(log::KEY)?;
        }
        // The pages are stored after the state, so the state may have taken the room they need.
        if !fits(key, value)?
            && let Some(state) = get_json("state")?.filter(|state| state["start"]["sum"].is_string())
        {
            store("state", &without_the_start(&state).to_string())?;
            // The re-check would go on lighting a button that can't do anything now.
            if let Some(mut now) = get_json("now")? {
                drop_start(&mut now);
                store("now", &now.to_string())?;
            }
        }
        for other in ["here.left", "back.left", "find"] {
            if other != key && !fits(key, value)? {
                unstore(other)?;
            }
        }
    }
    store(key, value)
}

/// Stores a value that can be missed. Without the room for it, what was there goes too: it is out of date.
fn keep_if_it_fits(key: &str, value: &str) -> Result<(), PluginError> {
    #[cfg(feature = "next")]
    if !fits(key, value)? {
        return unstore(key);
    }
    store(key, value)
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

fn save_state(state: &mut Value) -> Result<(), PluginError> {
    #[cfg(feature = "next")]
    if state["start"]["sum"].is_string() && !fits("state", &state.to_string())? {
        unstore(log::KEY)?;
        if !fits("state", &state.to_string())? {
            // The design at the step's start takes the most room. Without it the learner only misses Start over, and the
            // page, which is written next, has to know.
            *state = without_the_start(state);
        }
    }
    let state = &*state;
    keep("state", &state.to_string())?;
    // A key that isn't there reads as null, and costs a listener nothing.
    let part = |keys: &[&str]| Value::Object(keys.iter().filter(|k| !state[**k].is_null()).map(|k| (k.to_string(), state[*k].clone())).collect());
    keep("now", &part(&NOW).to_string())?;
    let mut back = part(&["lesson", "design", "blocked", "finished", "proof", "visit"]);
    back["work"] = state["mark"]["work"].clone();
    keep("back", &back.to_string())
}

/// The state with a note that this step's start isn't known. Forgotten altogether, the next press would take what the
/// learner has made by then for the start.
#[cfg(any(feature = "next", test))]
fn without_the_start(state: &Value) -> Value {
    let mut out = state.clone();
    drop_start(&mut out);
    out["start"] = json!({"lesson": state["lesson"], "step": state["step"]});
    out
}

/// Whether we kept how the design was when the step on the page began, for Start over.
#[cfg(any(feature = "next", test))]
fn start_is_known(state: &Value) -> bool {
    let start = &state["start"];
    start["sum"].is_string() && start["lesson"] == state["lesson"] && start["step"] == state["step"]
}

/// The part of the state a re-check reads. The whole state costs a listener a third of its fuel to read.
#[cfg(feature = "next")]
const NOW: [&str; 25] = ["mode", "lesson", "design", "blocked", "finished", "step", "reached", "check", "base_volume", "had", "looked", "asked", "stood", "seen", "entered_at", "drawing", "from", "lines", "auto", "slow", "device", "drew", "began", "again", "confirm"];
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
    // A listener can do nothing without its state, so that is read whatever it costs.
    let read = |s: String| if listening() { slim::read(&s, &slim::Keep::All, &|_| true).ok() } else { serde_json::from_str(&s).ok() };
    Ok(user_storage::get(key)?.and_then(read))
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

/// Records where the learner is: the step they're on, the steps done, a finished lesson. A step they only looked up
/// changes none of it.
fn sync_progress(state: &Value, people: &mut People) {
    let Some(lesson) = state["lesson"].as_str() else { return };
    let before = people.progress.clone();
    let place = progress::Place {
        lesson,
        step: state["step"].as_u64().unwrap_or(0) as usize,
        reached: state["reached"].as_i64().unwrap_or(-1),
        finished: state["finished"] == true,
        mode: if trying(state) { "t" } else { "w" },
        visit: state["visit"] == true,
    };
    progress::record(&mut people.progress, &place);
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
        let bodies = face_bodies(&params);
        if !bodies.is_empty() {
            let lists = bodies
                .into_iter()
                .map(|b| {
                    Ok((
                        b.to_string(),
                        run_for("model.faces", &json!({"body": b}), &slim::FACES)?["faces"].clone(),
                    ))
                })
                .collect::<Result<_, PluginError>>()?;
            params = resolve_faces(&params, &lists)?;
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
        turn(&command, &json!({}))?;
    } else if let Some(movement) = action.get("camera") {
        host::camera_relative_move(movement);
    }
    Ok(())
}

/// Runs a view command and keeps the camera it answers with, which it also returns.
fn turn(command: &str, params: &Value) -> Result<Value, PluginError> {
    let camera = run(command, params)?["camera"].clone();
    if let Ok(mut to) = TURNED_TO.lock() {
        *to = Some(camera.clone()).filter(Value::is_object);
    }
    Ok(camera)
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

/// Gusset and End Cap want a face's number beside its point, and another version of SolidCraft may number the same
/// faces differently. So a lesson says {"face": [0, 18, 0], "body": "Tube", "index": "$face"}: the number of the face
/// the point is on, looked up just before the command runs.
fn is_face_ref(v: &Value) -> bool {
    v["index"] == "$face"
}

/// The bodies whose faces a value names by a point.
fn face_bodies(v: &Value) -> std::collections::BTreeSet<&str> {
    match v {
        _ if is_face_ref(v) => v["body"].as_str().into_iter().collect(),
        Value::Array(a) => a.iter().flat_map(face_bodies).collect(),
        Value::Object(o) => o.values().flat_map(face_bodies).collect(),
        _ => Default::default(),
    }
}

/// The number of the flat face a point is on, from a model.faces reply: of two in one plane, the nearer one.
fn face_at(point: &Value, faces: &Value) -> Option<Value> {
    let three = |v: &Value| Some([v[0].as_f64()?, v[1].as_f64()?, v[2].as_f64()?]);
    let p = three(point)?;
    let mut best: Option<(f64, &Value)> = None;
    for f in faces.as_array()? {
        let (Some(n), Some(c)) = (three(&f["plane_normal"]), three(&f["centroid"])) else {
            continue;
        };
        let d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
        let far = d.iter().map(|x| x * x).sum::<f64>();
        if (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]).abs() < 1e-3
            && best.is_none_or(|(b, _)| far < b)
        {
            best = Some((far, &f["index"]));
        }
    }
    best.map(|(_, index)| index.clone())
}

/// The value with each "$face" replaced by its number; `lists`: the faces of each body.
fn resolve_faces(
    v: &Value,
    lists: &std::collections::BTreeMap<String, Value>,
) -> Result<Value, PluginError> {
    if is_face_ref(v) {
        let index = v["body"]
            .as_str()
            .and_then(|b| lists.get(b))
            .and_then(|faces| face_at(&v["face"], faces))
            .ok_or_else(|| {
                invalid(
                    "demo",
                    "the part this step builds on is missing. Press Back and do it again",
                )
            })?;
        let mut out = v.clone();
        out["index"] = index;
        return Ok(out);
    }
    Ok(match v {
        Value::Array(a) => Value::Array(
            a.iter()
                .map(|x| resolve_faces(x, lists))
                .collect::<Result<_, _>>()?,
        ),
        Value::Object(o) => Value::Object(
            o.iter()
                .map(|(k, x)| Ok((k.clone(), resolve_faces(x, lists)?)))
                .collect::<Result<_, PluginError>>()?,
        ),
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
    action["command"].as_str().is_some_and(|c| !(c == "document.inspect" || c == "sketch.inspect" || c == "assembly.mass_properties" || c == "drawing.inspect" || c == "drawing.view.inspect" || c == "drawing.dimension.inspect" || c == "drawing.scene" || c == "drawing.status" || c.starts_with("inspect.") || c.ends_with(".list")))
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
    let needs = checks::needs(check);
    snapshot_from(&needs, look(&needs, false)?)
}

/// What `document.inspect` tells of the design, as far as the check needs it; with the steps in History if asked.
fn look(needs: &checks::Needs, history: bool) -> Result<Value, PluginError> {
    // Its sketches always come with their ids and how many curves each has. Nothing here reads the other counts.
    let timeline = if needs.timeline || history { json!("summary") } else { json!(false) };
    run("document.inspect", &json!({"measure": needs.bodies, "bodies": needs.bodies, "timeline": timeline, "sketch_counts": false}))
}

fn snapshot_from(needs: &checks::Needs, mut inspect: Value) -> Result<checks::Snapshot, PluginError> {
    let view = if needs.camera || needs.saved { host::camera_read().unwrap_or(Value::Null) } else { Value::Null };
    let camera = view["camera"].clone();
    if needs.saved && inspect.is_object() {
        inspect["saved"] = view["window"]["saved"].clone();
    }
    let parameters = if needs.parameters { run_for("parameters.list", &json!({"filter": "user"}), &slim::PARAMETERS)? } else { Value::Null };
    let config = if needs.config { run("config.table", &json!({}))? } else { Value::Null };
    let (components, joints) = if needs.assembly {
        (run_for("component.list", &json!({}), &slim::COMPONENTS)?, run_for("joint.list", &json!({}), &slim::JOINTS)?)
    } else {
        (Value::Null, Value::Null)
    };
    let holes = if needs.holes { run_for("inspect.holes", &json!({}), &slim::HOLES)? } else { Value::Null };
    let mass = if needs.mass { run("assembly.mass_properties", &json!({}))? } else { Value::Null };
    let drawing = if needs.drawing { open_drawing(&needs)? } else { Value::Null };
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
            definitions.push(run_for("timeline.inspect", &json!({"feature": f["id"]}), &slim::DEFINITION)?);
        }
    }
    // The host counts sheet.rules as an edit, which a read entry may not run (fixed in the fork's next
    // build): there the check can't be judged, and Next (an edit) judges it.
    let sheet_rules = if needs.sheet_rules && !READ_ENTRY.load(std::sync::atomic::Ordering::Relaxed) { run("sheet.rules", &json!({}))? } else { Value::Null };
    // The sketches last: they are the longest, and what the rest needs is read by then.
    let mut sketches = Vec::new();
    let made = inspect["sketches"].as_array().map(Vec::as_slice).unwrap_or(&[]);
    if needs.sketches && !needs.every_sketch {
        // Only the sketch being edited, or the one made last.
        let one = if inspect["active_sketch"].is_null() { made.last().map(|s| &s["id"]) } else { Some(&inspect["active_sketch"]) };
        if let Some(id) = one {
            match read_sketch(id, needs)? {
                Some(sketch) => sketches.push(sketch),
                None => UNREAD.store(true, Relaxed),
            }
        }
    } else if needs.sketches {
        let all;
        (sketches, all) = newest_sketches(made, |id| read_sketch(id, needs))?;
        if !all {
            SKETCHES_LEFT_OUT.store(true, Relaxed);
        }
    }
    Ok(checks::Snapshot { camera, interference, inspect, sketches, definitions, sheet_rules, parameters, config, components, joints, holes, mass, drawing, explode })
}

/// As many of the sketches as `read` can afford, in their own order, and whether that is all of them. The newest is read
/// first: it is most likely the one this step made, and it may be all there is fuel for.
fn newest_sketches(made: &[Value], mut read: impl FnMut(&Value) -> Result<Option<Value>, PluginError>) -> Result<(Vec<Value>, bool), PluginError> {
    let mut sketches = Vec::new();
    for s in made.iter().rev() {
        let Some(sketch) = read(&s["id"])? else { break };
        sketches.push(sketch);
    }
    sketches.reverse();
    let all = sketches.len() == made.len();
    Ok((sketches, all))
}

/// Whether this run is a read entry (the re-check after a change, or a hint timer's tick).
static READ_ENTRY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// `drawing.inspect` of the open drawing, {} when none is open, or null when that can't be told.
/// drawing.inspect is refused while no drawing is open, and a refused command fails the whole run,
/// so drawing.list goes first; but the host counts drawing.list as an edit, which a read entry may
/// not run. There the check can't be judged, and Next (an edit) judges it.
/// What drawing.inspect leaves out is read only for a check that asks: each base view's saved `breaks`, each view's
/// `sizes` (what its dimensions say), its `box` and `mark` (see drawn.rs), and `bom`, the rows a parts list has.
fn open_drawing(needs: &checks::Needs) -> Result<Value, PluginError> {
    if READ_ENTRY.load(std::sync::atomic::Ordering::Relaxed) {
        return Ok(Value::Null);
    }
    let list = run("drawing.list", &json!({}))?;
    let open = list["drawings"].as_array().is_some_and(|d| d.iter().any(|d| d["open"] == true));
    if !open { return Ok(json!({})); }
    let mut drawing = run("drawing.inspect", &json!({}))?;
    if needs.bom {
        drawing["bom"] = run("assembly.bom", &json!({}))?["rows"].clone();
    }
    if needs.marks {
        let sheets: Vec<Value> = drawing["sheets"].as_array().into_iter().flatten().map(|s| s["id"].clone()).collect();
        for sheet in sheets {
            drawn::mark_views(&mut drawing, &run_for("drawing.scene", &json!({"sheet": sheet}), &slim::SCENE)?);
        }
    }
    for view in drawing["sheets"].as_array_mut().into_iter().flatten().filter_map(|s| s["views"].as_array_mut()).flatten() {
        if needs.breaks && view["kind"] == "base" {
            view["breaks"] = run("drawing.view.inspect", &json!({"view": view["id"]}))?["breaks"].clone();
        }
        if needs.sizes {
            let sizes = view["dimensions"].as_array().into_iter().flatten().map(|d| run("drawing.dimension.inspect", &json!({"dimension": d}))).collect::<Result<Vec<_>, _>>()?;
            view["sizes"] = Value::Array(sizes);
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
    if !state["lesson"].is_null() && state["design"] == here {
        return Ok(());
    }
    let mut current = state.clone();
    let left = current.as_object_mut().and_then(|m| m.remove("left")).unwrap_or(Value::Null);
    if current["lesson"].is_null() && left.is_null() {
        return Ok(());
    }
    let now = progress_mark()?;
    // A step looked up in a lesson leaves the same first steps in History as that lesson does. Their own comes first then.
    let own_is_left = current["visit"] == true && left["visit"] != true;
    let mut fits = Vec::new();
    for mut found in [current.clone(), left] {
        if found["lesson"].is_null() {
            fits.push(Fit::No);
            continue;
        }
        // A state from an older version has no proof with it.
        found["proof"] = found["lesson"].as_str().and_then(|id| lesson_by_id(course, id)).map_or(Value::Null, |l| proof(l, &found["reached"]));
        fits.push(if found["design"] == here { Fit::Same } else { fit(&found, &now)? });
    }
    if let Some(which) = if own_is_left { choose(fits[1], fits[0]).map(|which| 1 - which) } else { choose(fits[0], fits[1]) } {
        // The other one is kept: the learner may go back to it, too.
        let (mut found, mut other) = if which == 0 { (current, state["left"].clone()) } else { (state["left"].clone(), current) };
        if !other["lesson"].is_null() && other["finished"] != true {
            if which == 1 {
                keep_page_left()?;
            }
            // Room is short, and in that design the step can begin again from where it is.
            drop_start(&mut other);
            found["left"] = other;
        }
        if found["design"] != here && !found["mark"].is_null() {
            // An opened file has nothing to undo yet.
            found["mark"]["undo"] = now["undo"].clone();
        }
        if found["design"] != here {
            found["opened_at"] = found["step"].clone();
            if found["start"].is_object() {
                // Its edits are counted anew.
                found["start"]["token"] = Value::Null;
            }
        }
        found["design"] = here;
        found["blocked"] = Value::Null;
        found["to_step"] = Value::Null;
        found["again_at"] = Value::Null;
        found["undoable"] = Value::Null;
        // These are the learner's, whichever design is open.
        for key in ["mode", "ask_name", "timers"] {
            found[key] = state[key].clone();
        }
        *state = found;
        return Ok(());
    }
    if worth_keeping(&current, &state["left"]) {
        keep_page_left()?;
        drop_start(&mut current);
        state["left"] = current;
    }
    forget_other_design(state);
    Ok(())
}

/// Whether the lesson under way takes the one place for a lesson left behind, where `left` is now. A step looked up
/// doesn't push the learner's own lesson out of it.
fn worth_keeping(current: &Value, left: &Value) -> bool {
    !current["lesson"].is_null() && current["finished"] != true && (current["visit"] != true || left["lesson"].is_null())
}

/// No lesson under way, and none waiting: another learner is here now.
fn close_lesson(state: &mut Value) {
    for key in ["lesson", "blocked", "check", "left", "to_step", "again_at", "visit"] {
        state[key] = Value::Null;
    }
    drop_start(state);
}

/// Forgets how the design was when the step began.
fn drop_start(state: &mut Value) {
    if let Some(all) = state.as_object_mut() {
        for key in ["start", "began", "again"] {
            all.remove(key);
        }
    }
}

/// The page of the lesson left behind, and how to know its design again, for `page_here`.
fn keep_page_left() -> Result<(), PluginError> {
    for (last, left) in [("here", "here.left"), ("back", "back.left")] {
        if let Some(kept) = user_storage::get(last)? {
            keep_if_it_fits(left, &kept)?;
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
    /// It is the very design the lesson runs in.
    Same,
}

/// Which lesson the open design belongs to: 0 for the one under way last, 1 for the one left before it.
/// The older one needs proof: two lessons that each begin with a sketch look the same in History.
fn choose(current: Fit, left: Fit) -> Option<usize> {
    match (current, left) {
        (Fit::Same, _) => Some(0),
        (_, Fit::Same) => Some(1),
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
    KEPT_BACK.store(SPARE_FOR_A_PAGE, Relaxed);
    let id = design_id();
    // The lesson under way last, then the one left before it.
    let mut kept = Vec::new();
    for (back, page) in [("back", "here"), ("back.left", "here.left")] {
        let Some(lesson) = get_json(back).ok().flatten().filter(|k| !k["lesson"].is_null() && k["blocked"].is_null() && k["finished"] != true) else { continue };
        if lesson["design"] == id {
            return lesson_tab(&user_storage::get(page).ok()??, whole);
        }
        kept.push((lesson, page));
    }
    if kept.is_empty() {
        return None;
    }
    // As for a press: a step looked up comes after the learner's own lesson.
    let mut first = "here";
    if kept.len() == 2 && kept[0].0["visit"] == true && kept[1].0["visit"] != true {
        kept.swap(0, 1);
        first = "here.left";
    }
    let history = work(&look(&checks::Needs::default(), true).ok()?);
    let page = kept.iter().find_map(|(lesson, page)| {
        if !begins_with(&history, &lesson["work"]) {
            return None;
        }
        // Several steps of the same kinds and names in a row are proof enough here; one sketch is not,
        // and the second of the two always has to show its own work, as it does for a press.
        let proof = &lesson["proof"];
        let sure = *page == first && lesson["work"].as_array().is_some_and(|w| w.len() > 1);
        if !sure && !(proof.is_object() && checks::evaluate(proof, &snapshot(proof).ok()?, None).ok == Some(true) && !unread()) {
            return None;
        }
        user_storage::get(page).ok()?
    })?;
    lesson_tab(&page, whole)
}

/// The page for a panel that just opened, with every lesson in its list.
#[cfg(feature = "next")]
fn whole_page() -> Result<Vec<Datum>, PluginError> {
    if let Some(cells) = page_here(true) {
        return Ok(cells);
    }
    // The same words as `way_in` writes: other ones moved Start away under the learner's finger.
    if let Some(cells) = user_storage::get("panel")?.and_then(|page| lesson_tab(&page, true)) {
        return Ok(cells);
    }
    // Nothing saved: just installed. Say what to do, with the buttons a new learner can use.
    Ok(host::bound(&first_look()?))
}

/// Where to go on, for a design no lesson is under way in.
#[cfg(feature = "next")]
fn way_in() -> Option<Vec<Datum>> {
    lesson_tab(&user_storage::get("panel").ok()??, false)
}

/// The cells of a saved page. The lists of lessons and learners fill once, when the panel opens.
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

/// The lesson Start goes on with for someone who was here before, or None for someone new.
fn coming_back(people: &People, course: &Value) -> Option<String> {
    let first = course["lessons"].as_array()?.first()?;
    let (id, step) = resume_point(people, course);
    (step > 0 || first["id"] != id.as_str() || people.progress["lessons"].as_object().is_some_and(|l| !l.is_empty())).then_some(id)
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
        // Only one view, and last: after "home", the app takes a view it had before for no change, and stays at home.
        let last_view = demo.iter().rfind(|a| a["view"].is_string()).cloned();
        demo.retain(|a| !a["view"].is_string());
        play(&json!({"demo": demo}))?;
        // The learner would look straight at an open sketch, and the lines say "above" and "to the right".
        let sketch = run("sketch.inspect", &json!({})).unwrap_or(Value::Null);
        if let Some(view) = straight_at(&sketch["plane"]) {
            let command = format!("view.{view}");
            let seen = run("document.inspect", &json!({"measure": true, "bodies": true, "timeline": false}))?;
            let camera = framed(turn(&command, &json!({}))?, &sketch, &seen["bodies"]);
            turn(&command, &json!({"camera": camera}))?;
        } else if let Some(view) = last_view {
            act(&view)?;
        }
        EDITING_PLAYS.fetch_add(to - start - 1, std::sync::atomic::Ordering::Relaxed);
        state["reached"] = json!(to - 1);
    }
    enter(state, &lesson, to)
}

/// The standard view that looks straight at a sketch's plane, if one does.
fn straight_at(plane: &Value) -> Option<&'static str> {
    let at = |key: &str, i: usize| plane[key][i].as_f64();
    let normal = |i: usize, j: usize| Some(at("x_dir", i)? * at("y_dir", j)? - at("x_dir", j)? * at("y_dir", i)?);
    let (x, y, z) = (normal(1, 2)?, normal(2, 0)?, normal(0, 1)?);
    [("right", x), ("front", -y), ("top", z)].into_iter().find(|(_, toward)| *toward > 0.9999).map(|(view, _)| view)
}

/// A camera that looks straight at a sketch, moved and sized to show all of the sketch and the parts, with room around.
fn framed(mut camera: Value, sketch: &Value, bodies: &Value) -> Value {
    let plane = &sketch["plane"];
    let numbers = |v: &Value| -> Option<Vec<f64>> { v.as_array()?.iter().map(Value::as_f64).collect() };
    let (Some(origin), Some(x), Some(y)) = (numbers(&plane["origin"]), numbers(&plane["x_dir"]), numbers(&plane["y_dir"])) else { return camera };
    if [&origin, &x, &y].iter().any(|v| v.len() != 3) {
        return camera;
    }
    let along = |p: &[f64], dir: &[f64]| (0..3).map(|i| (p[i] - origin[i]) * dir[i]).sum::<f64>();
    // The origin always counts: most lines are drawn from it.
    let mut seen = vec![[along(&[0.0; 3], &x), along(&[0.0; 3], &y)]];
    for point in sketch["points"].as_array().into_iter().flatten() {
        seen.extend(numbers(&point["at"]).filter(|p| p.len() == 2).map(|p| [p[0], p[1]]));
    }
    for curve in sketch["curves"].as_array().into_iter().flatten().filter(|c| c["type"] == "circle") {
        if let (Some(c), Some(r)) = (numbers(&curve["center_at"]).filter(|c| c.len() == 2), curve["radius"].as_f64()) {
            seen.extend([[c[0] - r, c[1] - r], [c[0] + r, c[1] + r]]);
        }
    }
    for body in bodies.as_array().into_iter().flatten() {
        if let (Some(lo), Some(hi)) = (numbers(&body["bbox"]["min"]), numbers(&body["bbox"]["max"])) {
            // Straight views only, so two opposite corners are enough.
            if lo.len() == 3 && hi.len() == 3 {
                seen.extend([[along(&lo, &x), along(&lo, &y)], [along(&hi, &x), along(&hi, &y)]]);
            }
        }
    }
    let ends = |i: usize| seen.iter().fold((f64::MAX, f64::MIN), |(lo, hi), p| (lo.min(p[i]), hi.max(p[i])));
    let ((left, right), (low, high)) = (ends(0), ends(1));
    // Nothing drawn yet: as much as an empty design shows.
    let tall = if seen.len() < 3 { 120.0 } else { ((high - low).max((right - left) / 1.2) * 1.6).max(60.0) };
    let (u, v) = ((left + right) / 2.0, (low + high) / 2.0);
    camera["target"] = json!([0, 1, 2].map(|i| origin[i] + x[i] * u + y[i] * v));
    let fov = camera["fov"].as_f64().unwrap_or(0.0);
    // Without perspective the app shows 0.4 of the distance above the middle, and as much below.
    camera["distance"] = json!(tall / 2.0 / if fov > 0.0 { (fov / 2.0).tan() } else { 0.4 });
    camera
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

/// Begins a lesson at its first step. With `visit`, only because someone looked up a step in it: nothing of it counts
/// as progress (`sync_progress`), and the lesson they are in keeps its place, in its own design as well.
fn begin(state: &mut Value, course: &Value, id: &str, visit: bool) -> Result<(), PluginError> {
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
    if state["left"]["lesson"] == id && !visit {
        state["left"] = Value::Null;
    }
    state["visit"] = if visit { json!(true) } else { Value::Null };
    state["lesson"] = json!(id);
    state["again_at"] = Value::Null;
    drop_start(state);
    state["reached"] = json!(-1);
    state["finished"] = json!(false);
    state["opened_at"] = Value::Null;
    enter(state, lesson, 0)
}

/// To a step someone picked by itself: the ones before it play first, and the page says so.
fn build_up_to(state: &mut Value, course: &Value, step: usize) -> Result<(), PluginError> {
    catch_up(state, course, step)?;
    state["built"] = json!(state["step"].as_u64().unwrap_or(0) > 0);
    Ok(())
}

/// Whether the page asks for a new design for a step just looked up, with the learner's own lesson still open in this one.
fn waits_for_a_visit(state: &Value) -> bool {
    state["to_step"].is_u64() && !state["blocked"].is_null() && !state["lesson"].is_null() && state["finished"] != true
}

/// The step's page as it opens: nothing asked for yet, no hint, no reason.
fn turn_to(state: &mut Value, index: usize) {
    for key in ["from", "turned_away", "shown", "why", "looked", "show_missed", "asked", "built"] {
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
    state["helps"] = json!(step["hints"].as_array().is_some_and(|h| !h.is_empty()));
    state["entered_at"] = json!(clock::now());
    Ok(())
}

/// Keeps how the design is when a step of the learner's own begins, and finds out whether there is anything of theirs
/// to take back since. `before` is the design's token from before this run did anything; `went_back` is what Start over
/// found, if this press was that: it has looked at the whole design just now.
#[cfg(feature = "next")]
fn mind_the_start(state: &mut Value, lesson: Option<&Value>, before: &Value, went_back: Option<bool>) -> Result<(), PluginError> {
    let index = state["step"].as_i64().unwrap_or(0);
    let Some(lesson) = lesson.filter(|_| trying(state) && state["choosing"] != true && index > state["reached"].as_i64().unwrap_or(-1)) else {
        state["began"] = Value::Null;
        state["again"] = json!(false);
        return Ok(());
    };
    let mass = checks::needs(&state["check"]).mass;
    let token = design_token();
    // The question Start over asks when it can't go back needs its button, too.
    let mut again = went_back == Some(false);
    if state["start"].is_object() && state["start"]["lesson"] == lesson["id"] && state["start"]["step"] == state["step"] {
        // One that couldn't be kept when the step began stays unknown: by now it would be the start and their try.
        if went_back.is_none() && start_is_known(state) {
            let look = again::light(&look(&checks::Needs::default(), false)?);
            let untouched = !token.is_null() && state["start"]["token"] == token && state["start"]["light"] == look;
            // A design that can't be read whole any more has grown a lot, or something in it is refused; either way it is changed.
            again = !untouched && again::remember(mass, &mut run_whole).ok().flatten().is_none_or(|now| now["sum"] != state["start"]["sum"]);
            // The same design with another token: after Undo.
            if !untouched && !again {
                state["start"]["token"] = settled(token, before);
            }
        } else if went_back == Some(true) {
            state["start"]["token"] = settled(token, before);
        }
    } else {
        // Without it the step has no such button; that is no reason to stop here.
        let mut start = again::remember(mass, &mut run_whole).ok().flatten().unwrap_or_else(|| json!({}));
        start["lesson"] = lesson["id"].clone();
        start["step"] = state["step"].clone();
        start["token"] = settled(token, before);
        state["start"] = start;
    }
    state["began"] = if start_is_known(state) { json!({"token": state["start"]["token"], "light": state["start"]["light"]}) } else { Value::Null };
    state["again"] = json!(again);
    Ok(())
}

/// The token to know the step's start by. What this run changed counts only once it has ended, and gets another token
/// then, so there is none to keep yet.
#[cfg(any(feature = "next", test))]
fn settled(token: Value, before: &Value) -> Value {
    if token == *before { token } else { Value::Null }
}

/// Whether the page there now has the button Start over, for a line that sends the learner to it.
#[cfg(any(feature = "next", test))]
fn offers_start_over(state: &Value, again: bool) -> bool {
    again && view(state) == View::Turn
}

/// Whether something was done since the step began, from the short look a listener can afford. Undo makes a new token,
/// too, so after it this may say yes for nothing; a press looks closer.
#[cfg(any(feature = "next", test))]
fn done_since(began: &Value, inspect: &Value, token: &Value) -> bool {
    began.is_object() && (began["light"] != again::light(inspect) || !began["token"].is_null() && began["token"] != *token)
}

/// Start over, where the design can't be made what it was: the lesson builds it again up to this step in a new one.
/// A plugin can't open that (`file.new` in a tab of its own is for the window only, and without the tab it would
/// throw away the learner's design), so Start does it once the learner has.
#[cfg(feature = "next")]
fn build_again_elsewhere(state: &mut Value) {
    state["again_at"] = json!({"lesson": state["lesson"], "step": state["step"], "visit": state["visit"]});
    state["to_step"] = Value::Null;
    state["blocked"] = state["lesson"].clone();
    state["lesson"] = Value::Null;
    state["check"] = Value::Null;
    drop_start(state);
}

/// The step a lesson goes on with after `build_again_elsewhere`.
fn again_at(state: &Value, lesson: &str) -> Option<usize> {
    state["again_at"]["step"].as_u64().filter(|_| state["again_at"]["lesson"] == lesson).map(|step| step as usize)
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

/// Closes a sketch begun on the wrong sheet. sketch.cancel is no help: a run has no Undo history of its own, so the app
/// refuses it unless the sketch is the first thing in the design, and a refused command ends the run. An empty sketch
/// goes away when it is finished. One with something in it is deleted, if it is newer than the last step done (`mark`).
fn close_wrong_sketch(mark: &Value) -> Result<(), PluginError> {
    let open = run("document.inspect", &json!({"measure": false, "bodies": false, "timeline": false}))?["active_sketch"].clone();
    run("sketch.finish", &json!({}))?;
    if newer(&open, mark, &progress_mark()?) {
        run("timeline.delete", &json!({"feature": open.as_str().map_or_else(|| open.to_string(), str::to_string)}))?;
    }
    Ok(())
}

/// Whether `feature` is in History now and wasn't at `mark`. Without a mark nobody can tell, so no.
fn newer(feature: &Value, mark: &Value, now: &Value) -> bool {
    let has = |m: &Value| m["ids"].as_array().map(|ids| ids.contains(feature));
    has(now) == Some(true) && has(mark) == Some(false)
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
        // "patches", "switches".
        other => other.strip_suffix('e').filter(|o| o.ends_with("ch")).unwrap_or(other),
    };
    match (n, one) {
        (1, _) => format!("1 {one}"),
        (_, "body") => format!("{n} bodies"),
        (_, one) if one.ends_with("ch") => format!("{n} {one}es"),
        _ => format!("{n} {one}s"),
    }
}

/// What a failed check tells the learner: one thing at a time, the first that is missing, since the
/// rest usually follows from it. Volumes stay out of it: "29486.73 mm³ (found 0)" is how the checker
/// knows, not something a beginner can act on. `check` and `seen` say the rest: how far off it is, and which way.
fn needed(missing: &[String], base_volume: Option<f64>, check: &Value, seen: &checks::Snapshot) -> String {
    let (size_say, same_say) = (says(check, "size_say"), says(check, "same_say"));
    const VOLUME: &str = "a total volume of ";
    let Some(first) = missing.iter().find(|m| !m.starts_with(VOLUME)) else {
        let numbers = missing.first().and_then(|m| m.strip_prefix(VOLUME)?.strip_suffix(')')?.split_once(" (found ")).and_then(|(want, found)| {
            // " for Body2" after the unit: the volume of that one, which says nothing about all of them.
            let (want, of) = want.split_once(" mm³")?;
            Some((want.parse::<f64>().ok()?, found.parse::<f64>().ok()?, of.is_empty()))
        });
        let same = matches!((numbers, base_volume), (Some((_, found, true)), Some(base)) if (found - base).abs() <= 0.1);
        if let Some(say) = same_say.filter(|_| same).or(size_say.filter(|_| !missing.is_empty())) {
            return format!("Not quite. {say}");
        }
        // Nothing has changed since the step began: a step that edits a part starts out with the
        // "wrong" size, and being told to undo would send the learner back over good work.
        if same {
            return "Still to do: the part hasn't changed since this step began.".into();
        }
        let what = match numbers {
            Some((want, found, _)) if found < want => "There is less material than there should be",
            Some(_) => "There is more material than there should be",
            None => "The size isn't right",
        };
        return format!("Not quite: {}{}. Compare the sizes with the task; the Undo arrow at the top takes back your last step.", what[..1].to_lowercase(), &what[1..]);
    };
    // Several ways would do, and none was taken: the first is enough said. Holes come further down.
    if let Some(ways) = first.strip_prefix("one of: ")
        && !plain::names_hole(ways)
    {
        return needed(&[plain::first_way(ways).to_string()], base_volume, check, seen);
    }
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
            return format!("Not quite: this sketch is on another plane. Click the Undo arrow at the top until the sketch is gone, then the little house (bar at the bottom) to show every plane. Start it again on the {plane}.");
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
    // Right amount of material, wrong place: the lesson's own words, if it has any; else which side is off.
    if plain::is_side(first) || first == checks::ONE_MORE {
        if let Some(say) = size_say {
            return format!("Not quite. {say}");
        }
        if first != checks::ONE_MORE {
            return format!("Not quite: {first}. Compare the numbers with the task; the Undo arrow at the top takes back your last step.");
        }
    }
    // A number where a name belongs: the part looks right, and stops following the name.
    let field = |rest: &str| rest.split_once(" in the ").map(|(label, _)| label.to_string());
    if let Some((name, label)) = first.strip_prefix("the name ").and_then(|m| m.split_once(" for ")).and_then(|(name, rest)| Some((name, field(rest)?))) {
        return format!("Not quite: {label} should use the name {name}. Double-click the last icon in History and type it there.");
    }
    if let Some((want, label)) = first.split_once(" typed for ").and_then(|(want, rest)| Some((want, field(rest)?))) {
        return format!("Not quite: {label} should say {want}. Double-click the last icon in History and type it there.");
    }
    // The feature is there (a missing one is named first), but it went the wrong way or met only air.
    for (missing, what) in [("material cut away from the part", "cut material away"), ("material added to the part", "add material")] {
        if first == missing {
            let how = if what.starts_with("cut") { "pick the shape first and then choose Cut. When the preview points away from the part, tick Reverse Direction." } else { "do it again." };
            return format!("Not quite: this step should {what}, and it didn't. Click the Undo arrow at the top until your try is gone, then {how}");
        }
    }
    // An amount tells a learner nothing either. The step was made, but not on all of what it names, or elsewhere.
    if let Some((want, found)) = first.strip_suffix(')').and_then(|m| m.split_once(" material (found "))
        && let Some((want, way)) = want.split_once(" mm³ ")
    {
        if let Some(say) = size_say {
            return format!("Not quite. {say}");
        }
        let little = matches!((want.parse::<f64>(), found.parse::<f64>()), (Ok(want), Ok(found)) if found < want);
        let what = if way == "less" { "takes away" } else { "adds" };
        return format!("Not quite: your try {what} too {}. Click the Undo arrow at the top until your try is gone, then compare the task with what you pick.", if little { "little" } else { "much" });
    }
    // Coordinates tell a learner nothing: the lesson's own words say which number to look at.
    if plain::names_hole(first)
        && let Some(say) = size_say
    {
        return format!("Not quite. {say}");
    }
    // Several places would do, and none has its hole: which one is off would only confuse.
    if plain::names_hole(first) && (first.starts_with("one of: ") || first.matches(" at (").count() > 1) {
        return plain::SOME_HOLE.into();
    }
    if first == "exploded view visibility" {
        return "Not quite: click the round button beside the name the task gives, under Exploded Views in the Browser.".into();
    }
    if first.starts_with("exploded ") {
        return "Not quite: this exploded view isn't as the task says. Click the Undo arrow at the top until the view is gone, then make it again with the task's numbers.".into();
    }
    if plain::names_hole(first) {
        return plain::hole(first, check, seen);
    }
    if let Some(told) = plain::said(first, check, seen) {
        return told;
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
        // Too few loose ends: nothing is missing, the path runs back into itself.
        if let Some((n, "loose ends")) = counted
            && let (Ok(n), Ok(found)) = (n.parse::<i64>(), found.parse::<i64>())
            && found < n
        {
            return "Not quite: this path has to stay open. Click the Undo arrow at the top until the piece that closes it is gone.".into();
        }
        if let Some((n, noun)) = counted
            && let (Ok(n), Ok(found)) = (n.parse::<i64>(), found.parse::<i64>())
            && found > n
        {
            if noun.starts_with("loose end") {
                return "Not quite: the path has a gap. Click the Undo arrow at the top until the last piece is gone, then draw it from the exact end of the one before.".into();
            }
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
    // Lines that aren't to close yet are no rectangle.
    if first == "4 lines" && !plain::of_kind(check, "sketch").iter().any(|s| s["profiles"]["equals"] == 0) {
        return "Still needed: a shape with 4 sides, like a rectangle.".into();
    }
    if first == "1 body" {
        return "Still needed: a solid part. Compare your last step with the task.".into();
    }
    format!("Still needed: {}.", first.split(" (found ").next().unwrap_or(first))
}

const DONE: &str = "✓ Done. Press Next.";
/// The same where the app goes on by itself (see `go_on`).
#[cfg(feature = "next")]
const DONE_AUTO: &str = "✓ Done";
/// The step waits for them. Something always stands on this line, so nothing under it jumps.
#[cfg(feature = "next")]
const YOUR_TURN: &str = "Your turn.";
/// Their turn, on a step only Next can judge, or in a design too large for a listener to read.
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

/// Start over was pressed, and something older than the step is gone or changed.
#[cfg(any(feature = "next", test))]
const NEW_DESIGN: &str = "This step can't be taken back by itself, so we have to build it again. This starts a new design. Yours stays open in its tab. Press Start over again if that's all right.";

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
        Some(false) => wrap(&needed(&verdict.missing, state["base_volume"].as_f64(), check, seen), &mut out),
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
    let want = parts.iter().find(|c| c["kind"] == "sketch" && c["offset"].as_f64().unwrap_or(0.0) == 0.0 && c["tilt"].is_null())?["plane"].as_str()?;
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
    #[cfg(feature = "next")]
    if state["confirm"] == "again" {
        out.push(NEW_DESIGN.into());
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

/// Under a step someone picked by itself.
const BUILT: &str = "We built everything up to this step, on a new design. Your own place is kept: choose File > New Design and press Start to go back to it.";

/// The words of a step: `head` is its title and what to do, at most two short sentences in the first ten
/// lessons, and `tail` is what the learner asked for, a hint or the reason. How the step stands goes between.
/// Kept in state, so the listener can redraw the page with a fresh status and no course.
fn page(state: &Value, course: &Value, people: &People) -> (Vec<String>, Vec<String>) {
    let mut head = Vec::new();
    let mut tail = Vec::new();
    let named = |lesson: &Value| format!("Lesson {}: {}", lesson["number"], lesson["title"].as_str().unwrap_or_default());
    if let Some(blocked) = state["blocked"].as_str().and_then(|id| lesson_by_id(course, id)) {
        head.push(named(blocked));
        let last = people.progress["lessons"][blocked["id"].as_str().unwrap_or_default()]["last"].as_u64().unwrap_or(0);
        if let Some(at) = again_at(state, blocked["id"].as_str().unwrap_or_default()) {
            let built = if landing(blocked, at) > 0 { format!(" We build your part up to step {} again.", landing(blocked, at) + 1) } else { String::new() };
            wrap(&format!("Choose File > New Design, then press Start.{built} The design you have now stays open in its tab."), &mut head);
        } else if let Some(to) = state["to_step"].as_u64() {
            let there = landing(blocked, (to as usize).min(steps(blocked).len().saturating_sub(1)));
            let build = if there > 0 { format!(" We build what comes before step {}.", there + 1) } else { String::new() };
            let stay = if waits_for_a_visit(state) { " Without a new design, Start goes back to your own step." } else { "" };
            wrap(&format!("Choose File > New Design, then press Start.{build}{stay}"), &mut head);
        } else if last > 0 && !progress::is_done(&people.progress, blocked["id"].as_str().unwrap_or_default()) {
            wrap(&format!("Choose File > New Design, then press Start. We build your part up to step {} again.", landing(blocked, last as usize) + 1), &mut head);
        } else {
            wrap("Choose File > New Design, then press Start.", &mut head);
        }
    } else if let Some(lesson) = state["lesson"].as_str().and_then(|id| lesson_by_id(course, id)) {
        if state["finished"] == true {
            head.push(format!("Lesson {} done", lesson["number"]));
            if let Some(outro) = lesson["outro"].as_str() {
                wrap(outro, &mut head);
            }
            wrap(state["after"].as_str().unwrap_or("Pick another in the Lessons tab."), &mut head);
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
        if state["built"] == true && tail.is_empty() {
            wrap(BUILT, &mut tail);
        }
    } else {
        match coming_back(people, course) {
            Some(id) => {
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
fn picture(state: &Value, course: &Value, people: &People) -> Value {
    // Waiting for an empty design, or about to: where to get one.
    if !state["blocked"].is_null() || state["finished"] == true && state["after"].as_str().is_some_and(|s| s.contains("File >")) {
        return json!({"file": format!("pictures/new-design{}.png", light(state)), "alt": "File, then New Design, in the menu at the top left"});
    }
    let Some(lesson) = state["lesson"].as_str().and_then(|id| lesson_by_id(course, id)) else {
        return match coming_back(people, course).and_then(|id| lesson_by_id(course, &id)) {
            Some(lesson) => made_in(lesson),
            None => json!({"file": controls::WELCOME, "alt": controls::WELCOME_ALT}),
        };
    };
    let id = lesson["id"].as_str().unwrap_or_default();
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
    made_in(lesson)
}

/// The picture of what a lesson makes.
#[cfg(feature = "next")]
fn made_in(lesson: &Value) -> Value {
    json!({"file": format!("pictures/lessons/{}.png", lesson["id"].as_str().unwrap_or_default()), "alt": format!("What lesson {} makes: {}", lesson["number"], lesson["title"].as_str().unwrap_or_default())})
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
fn picture(_state: &Value, _course: &Value, _people: &People) -> Value {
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
        if status.is_empty() && view(state) == View::Turn && state["check"].is_object() {
            status.push(waiting(state).into());
        }
        if view(state) == View::Turn && goes_on(state) {
            status.iter_mut().for_each(|l| *l = without_next(l));
        }
        if offers_start_over(state, state["again"] == true) {
            status.iter_mut().for_each(|l| *l = again::worded(l));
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
}

fn view(state: &Value) -> View {
    if state["lesson"].is_null() || !state["blocked"].is_null() || state["finished"] == true {
        View::Welcome
    } else if !trying(state) {
        View::Watch
    } else if state["choosing"] == true {
        View::Choose
    } else if state["step"].as_i64().unwrap_or(0) > state["reached"].as_i64().unwrap_or(-1) && (checks::reads_design(&state["check"]) || state["auto"] == true) && state["check"].is_object() && !state["stood"][0].as_str().is_some_and(|s| s.starts_with('✓')) {
        View::Turn
    } else if state["step"].as_i64().unwrap_or(0) > state["reached"].as_i64().unwrap_or(-1) && !state["check"].is_object() && state["helps"] == true {
        // Nothing here can be checked, yet there is something to do, and help for it.
        View::Turn
    } else {
        View::Read
    }
}

/// Whether the app presses Next once this step's check passes: it can, and a read entry can judge the check.
fn goes_on(state: &Value) -> bool {
    state["auto"] == true && checks::readable(&state["check"])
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
        for key in ["lesson", "blocked", "finished", "check", "stood", "where", "goal", "lines", "choosing"] {
            rest[key] = Value::Null;
        }
        let (mut head, tail) = page(&rest, course, people);
        // They were just sent to File > New Design: the new design's panel goes on from there.
        let next = if state["finished"] == true { Some(resume_point(people, course).0).filter(|id| !progress::is_done(&people.progress, id)) } else { None };
        if let Some(lesson) = state["blocked"].as_str().or(next.as_deref()).and_then(|id| lesson_by_id(course, id)) {
            head = vec![format!("Lesson {}: {}", lesson["number"], lesson["title"].as_str().unwrap_or_default()), "Now press Start.".into()];
        }
        rest["page"] = json!([head, tail]);
        keep("panel", &Value::String(panel_lines(&host::bound(&render_cells(&rest, course, people)?))).to_string())?;
    }
    #[cfg(feature = "next")]
    keep(PAGE, &saved(&host::bound(&cells)))?;
    #[cfg(not(feature = "next"))]
    keep(PAGE, &saved(&cells))?;
    keep("page.in", &design_id().to_string())?;
    let cells = searched(cells)?;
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
    if state["finished"] == true || !state["blocked"].is_null() {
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
    if let Some((_, title)) = TITLES.lines().next().and_then(|line| line.split_once('\t')).filter(|_| !has_begun(&mine)) {
        cells.push(recommended_row(1, title));
    }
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

// ---- finding a lesson -----------------------------------------------------------------------

/// The last whole page, with every lesson in its list, and in `page.in` the design it was for.
const PAGE: &str = if cfg!(feature = "next") { "here" } else { "page" };

/// Cells as user storage takes them: JSON, so the lines are one JSON string.
fn saved(cells: &[Datum]) -> String {
    Value::String(panel_lines(cells)).to_string()
}

/// The search that is on: what was typed, and the name of the topic. It is stored with its rows, so a panel that opens
/// shows them without searching.
fn asked_for() -> Result<(String, String), PluginError> {
    let kept = found_before()?.unwrap_or_default();
    let text = |path: &str| kept.iter().find(|d| d.path == path).and_then(|d| if let Cell::Text(s) = &d.value { Some(s.clone()) } else { None });
    Ok((text("/find/words").unwrap_or_default(), text("/find/topic").unwrap_or_else(|| search::ALL.into())))
}

fn found_before() -> Result<Option<Vec<Datum>>, PluginError> {
    Ok(user_storage::get("find")?.and_then(|kept| lesson_tab(&kept, true)))
}

fn is_search(words: &str, topic: &str) -> bool {
    !words.trim().is_empty() || !search::topic(topic).is_empty()
}

/// The two fields above the list.
fn fields(words: &str, topic: &str) -> Vec<Datum> {
    let topic = if search::topic(topic).is_empty() { search::ALL } else { topic };
    [("/find/words", words), ("/find/topic", topic)].map(|(path, text)| Datum { path: path.into(), value: Cell::Text(text.into()) }).into()
}

/// The two fields above the list, and its rows: what fits, or without a search all of `page`'s.
fn list_for(page: &[Datum], words: &str, topic: &str) -> Vec<Datum> {
    let id = search::topic(topic);
    let cell = |path: String, text: String| Datum { path, value: Cell::Text(text) };
    let mut out = fields(words, topic);
    if !is_search(words, topic) {
        out.extend(page.iter().filter(|d| d.path.starts_with("/lessons/")).cloned());
        return out;
    }
    let hits = search::search(words, id);
    if hits.is_empty() {
        let more = if id.is_empty() { "Try another word." } else { "Try another word, or All topics." };
        out.push(cell("/lessons/none/label".into(), format!("Nothing found. {more}")));
    }
    for (i, hit) in hits.iter().enumerate() {
        // The page knows which lessons are done.
        let label = |n: u64| page.iter().find(|d| d.path == format!("/lessons/{n:02}/label")).and_then(|d| if let Cell::Text(s) = &d.value { Some(s.clone()) } else { None });
        out.push(match hit.step {
            0 => cell(row_path(i, hit), format!("{} · {} min", label(hit.lesson).unwrap_or_else(|| lesson_row(hit.lesson, hit.name, "")), hit.minutes)),
            step => cell(row_path(i, hit), format!("{}: lesson {}, step {step}", hit.name, hit.lesson)),
        });
    }
    out
}

/// A found row's place in the list comes first in its name: names that are no numbers stand in the order of the
/// alphabet.
fn row_path(place: usize, hit: &search::Hit) -> String {
    let step = if hit.step > 0 { format!("-{:02}", hit.step) } else { String::new() };
    format!("/lessons/r{place:02}-{:02}{step}/label", hit.lesson)
}

/// The lesson a row is for, and the step in it, from 0, when the row is for one: "06", "r02-06" and "r05-06-01"
/// (found). Lesson 0 is the recommended one, whichever that is.
fn row_target(row: &str) -> Option<(u64, Option<usize>)> {
    let mut parts = row.split('-');
    let mut first = parts.next()?;
    if first.starts_with('r') {
        first = parts.next()?;
    }
    let step = match parts.next() {
        Some(step) => Some(step.parse::<usize>().ok()?.checked_sub(1)?),
        None => None,
    };
    Some((first.parse().ok()?, step))
}

/// `page` with another list in it.
fn with_list(mut page: Vec<Datum>, list: Vec<Datum>) -> Vec<Datum> {
    page.retain(|d| !d.path.starts_with("/lessons/") && !d.path.starts_with("/find/"));
    page.extend(list);
    page
}

/// A page just made, with the rows of the search that is on, if there is one.
fn searched(page: Vec<Datum>) -> Result<Vec<Datum>, PluginError> {
    let (words, topic) = asked_for()?;
    let list = list_for(&page, &words, &topic);
    if is_search(&words, &topic) {
        keep_if_it_fits("find", &saved(&list))?;
    }
    Ok(with_list(page, list))
}

/// The page that is on the panel now, as it was last made whole; None when only a whole run can make one.
fn last_page() -> Result<Option<Vec<Datum>>, PluginError> {
    if get_json("page.in")?.is_some_and(|design| design == design_id())
        && let Some(page) = user_storage::get(PAGE)?.and_then(|p| lesson_tab(&p, true))
    {
        return Ok(Some(page));
    }
    #[cfg(feature = "next")]
    {
        whole_page().map(Some)
    }
    #[cfg(not(feature = "next"))]
    {
        Ok(None)
    }
}

/// Someone typed in the field above the list, or chose a topic. This reads the index and no lesson. False when the
/// panel has no page here yet: then the press goes on like any other, and `render` searches.
fn look_for(entry: &str, typed: String) -> Result<bool, PluginError> {
    let (mut words, mut topic) = asked_for()?;
    if entry == "find" {
        words = typed.chars().take(60).collect();
    } else {
        topic = typed;
    }
    let page = last_page()?;
    let list = list_for(page.as_deref().unwrap_or_default(), &words, &topic);
    if is_search(&words, &topic) {
        keep_if_it_fits("find", &saved(&list))?;
    } else {
        unstore("find")?;
    }
    let Some(page) = page else { return Ok(false) };
    // Data only ever adds to a panel: to take rows away, all of it goes and comes back.
    ui::clear_data(PANEL)?;
    ui::set_data(PANEL, &with_list(page, list))?;
    Ok(true)
}

fn lesson_row(n: u64, title: &str, end: &str) -> String {
    format!("{n}. {title}{end}")
}

/// The first lesson not done that nothing stands before: every lesson it builds on is done.
fn recommended<'a>(course: &'a Value, people: &People) -> Option<&'a Value> {
    let done = |id: &Value| progress::is_done(&people.progress, id.as_str().unwrap_or_default());
    course["lessons"].as_array()?.iter().find(|l| !done(&l["id"]) && l["prerequisites"].as_array().is_none_or(|p| p.iter().all(done)))
}

/// It stands above lesson 1, whose row is "01". SolidCraft puts rows named by a number first, by that number, and all
/// others after them: so its name is a number too, with no room in it for the lesson's own (see `row_target`).
fn recommended_row(n: u64, title: &str) -> Datum {
    Datum { path: "/lessons/00/label".into(), value: Cell::Text(format!("Recommended next: {}", lesson_row(n, title, ""))) }
}

/// Every cell of the panel for this state.
fn render_cells(state: &Value, course: &Value, people: &People) -> Result<Vec<Datum>, PluginError> {
    let mut cells = Vec::new();
    let lesson = state["lesson"].as_str().and_then(|id| lesson_by_id(course, id));
    let blocked = state["blocked"].as_str().and_then(|id| lesson_by_id(course, id));
    if blocked.is_none()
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
        // Theirs is in the way of ours: Start over stands in its place then (controls.rs).
        let in_the_way = state["again"] == true && state["show_missed"] == true;
        cells.push(flag("/can_again", state["again"] == true));
        cells.push(flag("/can_show", !in_the_way && trying(state) && open && step["task"].is_string() && step["demo"].as_array().is_some_and(|d| !d.is_empty() && (!d.iter().any(|a| a["camera"].is_object()) || d.iter().any(edits)))));
        let hints = step["hints"].as_array().map(Vec::len).unwrap_or(0);
        cells.push(flag("/can_hint", trying(state) && open && if cfg!(feature = "next") { hints > 0 } else { shown < hints }));
    }
    let status_lines: Vec<String> = serde_json::from_value(state["stood"].clone()).unwrap_or_default();
    say_rows(state, status_lines, false, &mut cells);
    if let Some(next) = recommended(course, people)
        && (blocked.is_some() || state["finished"] == true || state["visit"] == true || next["id"] != state["lesson"])
    {
        cells.push(recommended_row(next["number"].as_u64().unwrap_or(0), next["title"].as_str().unwrap_or_default()));
    }
    for lesson in course["lessons"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
        let done = progress::is_done(&people.progress, lesson["id"].as_str().unwrap_or_default());
        let n = lesson["number"].as_u64().unwrap_or(0);
        let here = blocked.is_none() && state["finished"] != true && lesson["id"] == state["lesson"];
        let label = match here {
            true => format!("▶ {}", lesson_row(n, lesson["title"].as_str().unwrap_or_default(), &format!("  (step {} of {})", state["step"].as_u64().unwrap_or(0) + 1, steps(lesson).len()))),
            false => lesson_row(n, lesson["title"].as_str().unwrap_or_default(), if done { "  ✓" } else { "" }),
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
    cells.push(flag("/watching", !trying(state)));
    cells.push(flag("/doing", trying(state)));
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
    json!({"token": design_token(), "sketch": inspect["active_sketch"], "marker": inspect["marker"]})
}

fn design_token() -> Value {
    design_state::get_token().ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null)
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
    let quiet = Ok(json!({}));
    // "Start from an empty design" stands alone: how a step is going means nothing before it begins.
    if !trying(state) || state["lesson"].is_null() || !state["blocked"].is_null() || !state["check"].is_object() || state["finished"] == true {
        return quiet;
    }
    // So does the question whether to go on in a new design.
    if state["confirm"] == "again" {
        return quiet;
    }
    let index = state["step"].as_i64().unwrap_or(0);
    if index <= state["reached"].as_i64().unwrap_or(-1) {
        return quiet;
    }
    let check = &state["check"];
    let tool = if state["auto"] == true && state["lines"].is_array() { host::camera_read().map_or(Value::Null, |c| in_hand(&c["window"])) } else { Value::Null };
    let needs = checks::needs(check);
    let inspect = look(&needs, false)?;
    let now = fingerprint(&inspect);
    // What couldn't be read leaves the button as it is.
    #[cfg(feature = "next")]
    let again = if inspect.is_object() { done_since(&state["began"], &inspect, &now["token"]) } else { state["again"] == true };
    #[cfg(not(feature = "next"))]
    let again = false;
    // A click that changes nothing comes here too, in History for one: what the page said still holds.
    let mut lines: Vec<String> = if !unread() && !checks::needs_a_fresh_look(check) && state["seen"].is_object() && now == state["seen"] {
        serde_json::from_value(state["stood"].clone()).unwrap_or_default()
    } else {
        let seen = snapshot_from(&needs, inspect)?;
        // What couldn't be read says nothing.
        match judged(check, &seen, state["base_volume"].as_f64()) {
            None => Vec::new(),
            Some(verdict) => last_check(state, check, verdict.ok).map_or_else(|| how_it_stands(state, check, &seen, verdict), |line| vec![line]),
        }
    };
    let done = lines.first().is_some_and(|l| l == DONE);
    if late && lines.is_empty() {
        lines.extend(state["slow"].as_str().map(str::to_string));
    }
    if fuel_left() < WRITING {
        return quiet;
    }
    tell(state, lines, &tool, done, again)?;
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
fn tell(state: &Value, lines: Vec<String>, tool: &Value, done: bool, again: bool) -> Result<(), PluginError> {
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
        let line = if offers_start_over(state, again) { again::worded(&line) } else { line };
        let mut cells = controls::status(&line);
        cells.push(flag("/can_again", again));
        if state["lines"].is_array() {
            cells.extend(controls::tasks(&ticked(&state["lines"], tool, done)));
        }
        ui::set_data(PANEL, &cells)
    }
    #[cfg(not(feature = "next"))]
    {
        let _ = (tool, done, again);
        // They would wait for a word that can't come.
        let lines = if lines.is_empty() && unread() { vec![THEN_NEXT.to_string()] } else { lines };
        let mut cells = Vec::new();
        say_rows(state, lines, true, &mut cells);
        ui::set_data(PANEL, &cells)
    }
}

impl exports::craft::plugin::entry::Guest for Plugin {
    fn execute(entry: String, params: String) -> Result<String, PluginError> {
        let params: Value = serde_json::from_str(&params).unwrap_or(Value::Null);
        // A search is a press with all its fuel, but what it says of the step it says as the re-check does.
        READ_ENTRY.store(matches!(entry.as_str(), "check" | "shown" | "viewed" | "slow" | "find" | "topic"), Relaxed);
        read_afresh();
        // The panel just opened (on_show): fill it with the last whole render, changing nothing.
        // A listener's fuel budget is far too small to read the course.
        #[cfg(feature = "next")]
        if entry == "shown" {
            let mut page = whole_page()?;
            match found_before()? {
                Some(list) => page = with_list(page, list),
                // The page has every lesson in it already: writing them again costs fuel for nothing.
                None => page.extend(fields("", search::ALL)),
            }
            ui::set_data(PANEL, &page)?;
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
        if entry == "find" || entry == "topic" {
            let shown = look_for(&entry, event_text(&params["value"]).unwrap_or_default())?;
            // What that could not read is no matter of the step.
            read_afresh();
            if shown {
                // The saved page is from the last press. How the step stands may have changed since.
                return Ok(match get_json("now")? {
                    Some(now) if now["design"] == design_id() => refresh_status(&now, false)?.to_string(),
                    _ => "{}".into(),
                });
            }
            READ_ENTRY.store(false, Relaxed);
        }
        // The row that says nothing was found is no lesson.
        if entry == "pick" && params["row"] == "none" {
            return Ok("{}".into());
        }
        let mut state = load_state()?;
        let course = course()?;
        find_lesson_here(&mut state, &course)?;
        // No lesson under way in this design: every lesson button does what Start does.
        let entry = if (state["lesson"].is_null() && matches!(entry.as_str(), "next" | "back" | "show" | "hint" | "why" | "again")) || ((state["finished"] == true || !state["blocked"].is_null()) && entry == "next") { "start".to_string() } else { entry };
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
        let moves = matches!(entry.as_str(), "start" | "pick" | "next" | "back" | "show" | "again");
        #[cfg(feature = "next")]
        let token = design_token();
        let now = if moves { progress_mark()? } else { Value::Null };
        let was = (state["lesson"].clone(), state["reached"].clone(), state["step"].clone(), state["base_volume"].clone());
        #[cfg(feature = "next")]
        let (on_its_own, was_finished) = (trying(&state) && goes_on(&state), state["finished"].clone());
        #[cfg(feature = "next")]
        let mut went_back = None;
        // A pending "press Remove again" lasts one press; a note lasts until the next one.
        let confirm = state.as_object_mut().and_then(|m| m.remove("confirm"));
        if let Some(m) = state.as_object_mut() {
            m.remove("note");
        }
        match entry.as_str() {
            "start" => {
                if waits_for_a_visit(&state) {
                    // No new design was opened: they go on in their own lesson, which is still on this one.
                    for key in ["blocked", "to_step"] {
                        state[key] = Value::Null;
                    }
                } else if state["lesson"].is_null() || state["finished"] == true {
                    // Where to build up to: the step they started over, or one they looked up while this design had
                    // something in it already. At most one of the two is kept (see `pick` and `build_again_elsewhere`).
                    let started_over = state["blocked"].as_str().and_then(|b| again_at(&state, b));
                    let picked = state["to_step"].as_u64().filter(|_| state["blocked"].is_string() && started_over.is_none());
                    let visit = picked.is_some() || started_over.is_some() && state["again_at"]["visit"] == true;
                    state["to_step"] = Value::Null;
                    let (id, step) = match state["blocked"].as_str() {
                        Some(b) if started_over.is_some() => (b.to_string(), started_over.unwrap_or(0)),
                        Some(b) => (b.to_string(), people.progress["lessons"][b]["last"].as_u64().unwrap_or(0) as usize),
                        None => resume_point(&people, &course),
                    };
                    begin(&mut state, &course, &id, visit)?;
                    // Pressed before the new design was there, `begin` leaves `again_at` as it is.
                    if !state["blocked"].is_null() {
                        state["to_step"] = json!(picked);
                    } else if let Some(to) = picked {
                        build_up_to(&mut state, &course, to as usize)?;
                    } else if started_over.is_some() || !progress::is_done(&people.progress, &id) {
                        catch_up(&mut state, &course, step)?;
                    }
                }
                state["ask_name"] = Value::Null;
            }
            "pick" => {
                let (n, picked) = params["row"].as_str().and_then(row_target).ok_or_else(|| invalid("row", "pick a lesson"))?;
                let lesson = if n == 0 { recommended(&course, &people) } else { course["lessons"].as_array().and_then(|l| l.iter().find(|l| l["number"] == n)) };
                let id = lesson.and_then(|l| l["id"].as_str()).ok_or_else(|| invalid("row", format!("no lesson {n}")))?.to_string();
                // Found, so the search is over: the list is whole again when they come back to it.
                unstore("find")?;
                for key in ["to_step", "again_at"] {
                    state[key] = Value::Null;
                }
                begin(&mut state, &course, &id, picked.is_some())?;
                // A lesson left partway picks up at its step; a finished one starts over.
                if let Some(to) = picked {
                    if state["blocked"].is_null() {
                        build_up_to(&mut state, &course, to)?;
                    } else {
                        state["to_step"] = json!(to);
                    }
                } else if state["blocked"].is_null() && !progress::is_done(&people.progress, &id) {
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
                            close_wrong_sketch(&state["mark"])?;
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
            #[cfg(feature = "next")]
            "again" if confirm.as_ref().is_some_and(|c| c == "again") => build_again_elsewhere(&mut state),
            // Only for a step still open; anywhere else the button is gray. A page may still offer it for a start that had
            // to make way: then only the lesson can build the step again, and it asks that.
            #[cfg(feature = "next")]
            "again" => {
                if trying(&state) && state["step"].as_i64().unwrap_or(0) > state["reached"].as_i64().unwrap_or(-1) {
                    let mass = checks::needs(&state["check"]).mass;
                    let back = start_is_known(&state) && again::start_over(&state["start"], mass, &mut run_whole)?;
                    went_back = Some(back);
                    if back {
                        for key in ["looked", "asked", "show_missed", "show_error", "undoable"] {
                            state[key] = Value::Null;
                        }
                        // Our own edit gets its token when this run has ended.
                        state["start"]["token"] = Value::Null;
                        state["entered_at"] = json!(clock::now());
                    } else {
                        state["confirm"] = json!("again");
                    }
                }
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
                if let Some(lesson) = state["lesson"].as_str().filter(|_| state["blocked"].is_null() && state["finished"] != true).and_then(|id| lesson_by_id(&course, id)) {
                    let at = state["step"].as_u64().unwrap_or(0) as usize;
                    let built = state["built"].clone();
                    enter(&mut state, lesson, at)?;
                    state["built"] = built;
                }
            }
            // The log is off until someone here asks for it.
            #[cfg(feature = "next")]
            "log" => {
                keep(log::ON, "1")?;
                state["note"] = json!("Now keeping a log. It stays on this computer.");
            }
            #[cfg(feature = "next")]
            "log-stop" => {
                unstore(log::ON)?;
                state["note"] = json!("The log has stopped. What it has stays until you press Delete log.");
            }
            #[cfg(feature = "next")]
            "log-delete" => {
                unstore(log::KEY)?;
                state["note"] = json!("The log is deleted.");
            }
            "mode" => state["mode"] = json!(if trying(&state) { "watch" } else { "try" }),
            "learner" => {
                let id = params["row"].as_str().unwrap_or_default().to_string();
                if progress::find(&people.learners, &id).is_some() && id != progress::current(&people.learners) {
                    save_people(&people)?;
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
                    close_lesson(&mut state);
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
                        people.progress = progress::empty_progress();
                        people.changed = true;
                        close_lesson(&mut state);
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
                    progress::remove_learner(&mut people.learners, &id);
                    unstore(&format!("p.{id}"))?;
                    let next = progress::current(&people.learners);
                    people.progress = get_json(&format!("p.{next}"))?.filter(|p| p["v"] == 1).unwrap_or_else(progress::empty_progress);
                    people.changed = true;
                    close_lesson(&mut state);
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
            // The first search in a design with no page yet: `render` makes both.
            "find" | "topic" => {}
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
                // Their own place is in their progress; that of a step looked up is only here.
                state["to_step"] = if state["visit"] == true { json!(at) } else { Value::Null };
                state["lesson"] = Value::Null;
                state["check"] = Value::Null;
            }
        }
        if moves && (state["lesson"] != was.0 || state["reached"] != was.1) {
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
        // The step's check as this version has it: a step begun before an update keeps the old one otherwise.
        if let Some(step) = state["lesson"].as_str().filter(|_| state["blocked"].is_null() && state["check"].is_object()).and_then(|id| lesson_by_id(&course, id)).and_then(|l| steps(l).get(state["step"].as_u64().unwrap_or(0) as usize)) {
            state["check"] = check_of(step, &state);
        }
        let here = state["lesson"].as_str().filter(|_| state["blocked"].is_null() && state["finished"] != true).and_then(|id| lesson_by_id(&course, id));
        let at = here.and_then(|l| steps(l).get(state["step"].as_u64().unwrap_or(0) as usize));
        let open = trying(&state) && state["step"].as_i64().unwrap_or(0) > state["reached"].as_i64().unwrap_or(-1);
        state["choosing"] = json!(open && at.is_some_and(|step| choosing(&state, step)));
        let mine = at.filter(|_| state["choosing"] != true).map_or(Value::Null, |step| fitted(&state, step));
        state["goal"] = if trying(&state) { mine["goal"].clone() } else { Value::Null };
        state["lines"] = if trying(&state) { mine["do"].clone() } else { Value::Null };
        #[cfg(feature = "next")]
        mind_the_start(&mut state, here, &token, went_back)?;
        // The tool tells its step from others only in an app that shows it.
        state["slow"] = if open { mine["slow"].clone() } else { Value::Null };
        if state["slow"].is_string() && moves {
            host::later(SLOW_SECONDS * 1000, "slow");
        }
        let (head, tail) = page(&state, &course, &people);
        state["page"] = json!([head, tail]);
        state["picture"] = picture(&state, &course, &people);
        let here = state["lesson"].as_str().filter(|_| state["blocked"].is_null()).and_then(|id| lesson_by_id(&course, id));
        state["stood"] = json!(status(&state, here)?);
        state["where"] = here.filter(|_| state["finished"] != true).map_or(Value::Null, |l| json!(format!("Lesson {} · Step {} of {}", l["number"], state["step"].as_u64().unwrap_or(0) + 1, steps(l).len())));
        state["seen"] = if state["check"].is_object() && here.is_some() { fingerprint(&look(&checks::Needs::default(), false)?) } else { Value::Null };
        state["proof"] = here.map_or(Value::Null, |l| proof(l, &state["reached"]));
        save_people(&people)?;
        save_state(&mut state)?;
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
            let next = log::stored(&next);
            if fits(log::KEY, &next)? {
                store(log::KEY, &next)?;
            }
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
        let find = Node {
            widget: Widget::Form(FormSpec {
                bind: "/find".into(),
                fields: vec![
                    Field { key: "words".into(), label: "Find".into(), kind: FieldKind::Text, choices: vec![], on_change: Some("find".into()) },
                    Field {
                        key: "topic".into(),
                        label: "Topic".into(),
                        kind: FieldKind::Choice,
                        choices: std::iter::once(search::ALL).chain(search::TOPICS.iter().map(|(_, name)| *name)).map(String::from).collect(),
                        on_change: Some("topic".into()),
                    },
                ],
            }),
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
            Node { widget: Widget::Group(vec![10, 18, 2]) },
            Node { widget: Widget::Text(HOW.into()) },
            Node { widget: Widget::Toolbar(vec![button("Do it myself", "try", Some("/watching")), button("Watch", "watch", Some("/doing"))]) },
            Node { widget: Widget::Text(MOUSE_OR_TOUCHPAD.into()) },
            Node { widget: Widget::Toolbar(vec![button("Mouse", "mouse", Some("/not_mouse")), button("Touchpad", "touchpad", Some("/not_touchpad"))]) },
            Node { widget: Widget::Text(LOG.into()) },
            Node { widget: Widget::Toolbar(vec![button("Keep a log", "log", Some("/log_off")), button("Stop", "log-stop", Some("/log_on")), button("Delete log", "log-delete", Some("/log_kept"))]) },
            find,
        ];
        #[cfg(not(feature = "next"))]
        let nodes = vec![
            Node { widget: Widget::Tabs(vec![Tab { label: "Lesson".into(), child: 1 }, Tab { label: "Lessons".into(), child: 5 }, Tab { label: "Learners".into(), child: 8 }]) },
            // The buttons come first and the words last: a list takes all the room that is left, and
            // buttons under it moved each time a step had fewer words.
            Node { widget: Widget::Group(vec![2, 3, 4]) },
            Node { widget: Widget::Toolbar(vec![button("Start / Next", "next", None), button("Back", "back", Some("/can_back"))]) },
            Node { widget: Widget::Toolbar(vec![button("Hint", "hint", Some("/can_hint")), button("Show me", "show", Some("/can_show")), button("Why?", "why", Some("/can_why"))]) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/say".into(), on_select: None }) },
            Node { widget: Widget::Group(vec![6, 16, 7]) },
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
            find,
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
    fn only_a_sketch_made_since_the_last_step_is_deleted() {
        let (before, now) = (json!({"ids": [1, 2]}), json!({"ids": [1, 2, 5]}));
        assert!(newer(&json!(5), &before, &now));
        assert!(!newer(&json!(2), &before, &now), "one from an earlier step stays");
        assert!(!newer(&json!(7), &before, &now), "an empty one is gone already");
        assert!(!newer(&json!(5), &Value::Null, &now), "nobody knows what was there");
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
    use super::{checks::Snapshot, needed};
    use serde_json::{Value, json};

    fn say(missing: &[&str]) -> String {
        needed(&missing.iter().map(|m| m.to_string()).collect::<Vec<_>>(), None, &Value::Null, &Snapshot::default())
    }

    #[test]
    fn a_step_not_started_is_not_a_mistake() {
        let missing = ["a total volume of 9980 mm³ (found 7980.0)".to_string()];
        let told = |base: f64, check: Value| needed(&missing, Some(base), &check, &Snapshot::default());
        assert!(told(7980.0, Value::Null).starts_with("Still to do"));
        assert!(told(5000.0, Value::Null).starts_with("Not quite"));
        let check = json!({"all": [{"kind": "feature"}, {"kind": "bodies", "size_say": "Two edges."}]});
        assert_eq!(told(5000.0, check.clone()), "Not quite. Two edges.");
        // The volume of one body: too much or too little, but not whether the step changed anything.
        let one = ["a total volume of 700.5 mm³ for Body2 (found 1000.0)".to_string()];
        assert!(needed(&one, Some(1000.0), &Value::Null, &Snapshot::default()).starts_with("Not quite: there is more material than there should be."));
        // Right amount, wrong place: the lesson's own words here, too.
        for moved in ["the left side is 5 mm too far right", super::checks::ONE_MORE] {
            assert_eq!(needed(&[moved.to_string()], Some(5000.0), &check, &Snapshot::default()), "Not quite. Two edges.");
        }
        // Made, but nothing came of it: a mirror across the wrong face copies the hole into thin air.
        let both = json!({"kind": "bodies", "size_say": "Two edges.", "same_say": "That was the plate."});
        assert_eq!(told(7980.0, both.clone()), "Not quite. That was the plate.");
        assert_eq!(told(5000.0, both), "Not quite. Two edges.");
    }

    #[test]
    fn one_thing_at_a_time_and_no_volumes() {
        assert_eq!(say(&["at least 1 extrude (found 0)", "exactly 1 body (found 0)", "a total volume of 29486.73 mm³ (found -0.0)"]), "Still needed: 1 extrude.");
        assert!(say(&["exactly 0 degrees of freedom left (now 2)"]).starts_with("Not quite: part of the sketch can still move"));
        assert_eq!(say(&["at least 2 patches (found 1)"]), "Still needed: 1 more patch.");
        assert_eq!(say(&["exactly 3 sketches (found 1)"]), "Still needed: 2 more sketches.");
        assert_eq!(say(&["exactly 4 lines (found 5)"]), "Not quite: there is 1 line too many. Click the Undo arrow at the top, then press Next.");
        assert_eq!(say(&["exactly 0 circles (found 2)"]), "Not quite: there are 2 circles too many. Click the Undo arrow at the top, then press Next.");
        assert_eq!(say(&["exactly 1 body (found 2)"]), "Not quite: there is 1 body too many. Click the Undo arrow at the top, then do the step again.");
        assert_eq!(say(&["exactly 4 lines (found 0)"]), "Still needed: a shape with 4 sides, like a rectangle.");
        let open = json!({"kind": "sketch", "lines": {"equals": 4}, "profiles": {"equals": 0}});
        assert_eq!(needed(&["exactly 4 lines (found 0)".to_string()], None, &open, &Default::default()), "Still needed: 4 lines.");
        assert!(say(&["on the XZ plane"]).contains("on the Front plane: upright, with red and blue sides."));
        assert!(say(&["the same change in the place the task names"]).starts_with("Not quite: the size is right, but the place isn't."));
        assert!(say(&["material cut away from the part"]).starts_with("Not quite: this step should cut material away, and it didn't."));
        // A number where a name belongs.
        assert_eq!(say(&["width typed for Distance in the extrude (found 60)"]), "Not quite: Distance should say width. Double-click the last icon in History and type it there.");
        assert_eq!(say(&["the name width for Y in the box (found -35)"]), "Not quite: Y should use the name width. Double-click the last icon in History and type it there.");
        // How much a step took away or added: in words, or in the lesson's own.
        assert!(say(&["20.5 mm³ less material (found 10.3)"]).starts_with("Not quite: your try takes away too little."));
        assert!(say(&["96 mm³ more material (found 120.0)"]).starts_with("Not quite: your try adds too much."));
        assert_eq!(needed(&["20.5 mm³ less material (found 10.3)".to_string()], Some(5000.0), &json!({"kind": "bodies", "size_say": "Two edges."}), &Snapshot::default()), "Not quite. Two edges.");
        assert!(say(&["exactly 2 loose ends (found 4)"]).starts_with("Not quite: the path has a gap."));
        assert!(say(&["exactly 2 loose ends (found 0)"]).starts_with("Not quite: this path has to stay open."));
        assert_eq!(say(&["at least 2 extrudes (found 1)"]), "Still needed: 1 more extrude.");
        assert_eq!(say(&["exactly 4 lines (found 1)"]), "Still needed: a rectangle.");
        assert_eq!(say(&["exactly 4 lines (found 3)"]), "Still needed: 1 more line.");
        assert_eq!(say(&["exactly 3 bodies (found 1)"]), "Still needed: 2 more bodies.");
        assert_eq!(say(&["exactly 1 profile (found 0)"]), "Still needed: 1 closed shape.");
        assert!(say(&["at most 0 profiles (found 1)"]).starts_with("Not quite: that is a closed shape"));
        assert_eq!(say(&["a dimension of 40 mm (found 4 mm)"]), "Not quite: a dimension says 4 mm, but it should be 40 mm. Double-click its number to change it.");
        assert!(say(&["a 5 mm hole at (35, -25) or a 5 mm hole at (-5, -25)"]).starts_with("Not quite: a hole is missing"));
        assert!(say(&["one of: a 5 mm hole at (35, -25) | an M4 tapped hole (3.3 mm drill) at (-5, -25)"]).starts_with("Not quite: a hole is missing"));
        assert_eq!(say(&["a 5 mm hole at (35, -25)"]), "Still needed: a 5 mm hole. Compare the place with the task.");
        assert_eq!(say(&["an M4 tapped hole (3.3 mm drill) at (30, 10)"]), "Still needed: an M4 tapped hole (3.3 mm drill). Compare the place with the task.");
        assert!(say(&["exploded component moves"]).starts_with("Not quite: this exploded view"));
        assert!(say(&["exploded view visibility"]).starts_with("Not quite: click the round button"));
        assert!(say(&["a point at (50, 50)"]).starts_with("Not quite: one end or center is in the wrong place."));
        assert!(say(&["the left side is 5 mm too far right"]).starts_with("Not quite: the left side is 5 mm too far right. Compare the numbers"));
        assert_eq!(say(&[super::checks::ONE_MORE]), "Still needed: one more part where the task says.");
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
        // Without a check: only one with hints keeps its Hint and Show me, until it is done.
        let mut free = step("try", 0);
        free["check"] = Value::Null;
        assert_eq!(view(&free), View::Read);
        free["helps"] = json!(true);
        assert_eq!(view(&free), View::Turn);
        free["reached"] = json!(1);
        assert_eq!(view(&free), View::Read);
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
        // The design a lesson runs in needs no proof, whatever else looks like it.
        assert_eq!(choose(Fit::Proven, Fit::Same), Some(1));
        assert_eq!(choose(Fit::Same, Fit::Proven), Some(0));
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

    /// Reopened, the sketch stands before later steps in History. A step about the view has nothing to do with that.
    #[test]
    fn a_wheel_turned_the_wrong_way_in_a_sketch_is_told_which_way_to_go() {
        let from = json!({"yaw": 0, "pitch": 0, "distance": 100, "target": [0, 0, 0]});
        let said = |zoom: &str, distance: u64| {
            let mut now = from.clone();
            now["distance"] = json!(distance);
            let check = json!({"kind": "camera_moved", "zoom_ratio": 1.2, "zoom": zoom, "from": from});
            let seen = checks::Snapshot { camera: now, inspect: json!({"active_sketch": 1, "marker": 1, "timeline": [{"id": 1}, {"id": 2}]}), ..Default::default() };
            how_it_stands(&json!({"mode": "try", "looked": true}), &check, &seen, checks::evaluate(&check, &seen, None)).join(" ")
        };
        assert_eq!(said("out", 50), "Not quite. That was the other way. Zoom out until it looks smaller.");
        assert_eq!(said("in", 200), "Not quite. That was the other way. Zoom in until it looks bigger.");
        assert!(!checks::reads_design(&json!({"any": [{"kind": "camera_moved"}, {"kind": "camera_view"}]})));
        assert!(checks::reads_design(&json!({"all": [{"kind": "camera_moved"}, {"kind": "bodies"}]})));
    }

    #[test]
    fn the_newest_sketches_are_read_while_there_is_fuel() {
        let made = [json!({"id": 1}), json!({"id": 4}), json!({"id": 7})];
        let read = |afford: usize| {
            let mut asked = Vec::new();
            let got = newest_sketches(&made, |id| {
                asked.push(id.clone());
                Ok((asked.len() <= afford).then(|| json!({"id": id})))
            });
            (got.ok().unwrap(), asked)
        };
        assert_eq!(read(3), ((made.to_vec(), true), vec![json!(7), json!(4), json!(1)]));
        // Nothing older is asked for once one was too long.
        assert_eq!(read(1), ((vec![json!({"id": 7})], false), vec![json!(7), json!(4)]));
        assert_eq!(read(0), ((vec![], false), vec![json!(7)]));
        assert_eq!(newest_sketches(&[], |_| Ok(None)).ok().unwrap(), (vec![], true));
        assert!(newest_sketches(&made, |_| Err(invalid("sketch", "gone"))).is_err());
    }

    /// The only test that sets what a run could not read: tests share it.
    #[test]
    fn with_sketches_left_out_only_a_pass_counts() {
        let check = json!({"kind": "sketch", "circles": {"min": 1}});
        let seen = |kind: &str| checks::Snapshot { sketches: vec![json!({"id": 7, "curves": [{"id": "x1", "type": kind}]})], ..Default::default() };
        let ok = |kind: &str| judged(&check, &seen(kind), None).map(|v| v.ok);
        assert_eq!(ok("line"), Some(Some(false)));
        SKETCHES_LEFT_OUT.store(true, Relaxed);
        assert_eq!(ok("circle"), Some(Some(true)));
        assert!(!unread());
        assert_eq!(ok("line"), None, "an older sketch may have the circle");
        assert!(unread());
        SKETCHES_LEFT_OUT.store(false, Relaxed);
        assert_eq!(ok("circle"), None, "what was read says nothing");
        UNREAD.store(false, Relaxed);
    }

    #[test]
    fn reading_stops_while_there_is_enough_for_the_page() {
        assert!(enough(SPARE, SPARE, 0));
        assert!(!enough(SPARE, SPARE, 1));
        assert!(enough(SPARE + 40 * EACH_VALUE, SPARE, 40));
        assert!(WRITING < SPARE);
        #[cfg(feature = "next")]
        assert!(!enough(SPARE + 40 * EACH_VALUE, SPARE_FOR_A_PAGE, 40));
    }

    #[test]
    fn next_at_once_on_a_step_we_cant_see_is_asked_about() {
        let state = json!({"entered_at": 100});
        assert!(hurried(&state, 101));
        assert!(!hurried(&state, 160));
        assert!(!hurried(&json!({}), 160));
        assert!(!hurried(&state, 90));
    }

    #[test]
    fn a_sketch_built_again_is_looked_at_straight() {
        let plane = |x: [f64; 3], y: [f64; 3]| json!({"origin": [0, 0, 20], "x_dir": x, "y_dir": y});
        assert_eq!(straight_at(&plane([1.0, 0.0, 0.0], [0.0, 1.0, 0.0])), Some("top"));
        assert_eq!(straight_at(&plane([1.0, 0.0, 0.0], [0.0, 0.0, 1.0])), Some("front"));
        assert_eq!(straight_at(&plane([0.0, 1.0, 0.0], [0.0, 0.0, 1.0])), Some("right"));
        assert_eq!(straight_at(&plane([1.0, 0.0, 0.0], [0.0, 0.6, 0.8])), None, "a slanted sheet");
        assert_eq!(straight_at(&Value::Null), None);
    }

    #[test]
    fn a_sketch_built_up_fits_the_screen() {
        let plane = json!({"origin": [0, 0, 0], "x_dir": [1, 0, 0], "y_dir": [0, 0, 1]});
        let points = json!([{"at": [0, 0]}, {"at": [200, 0]}, {"at": [200, 50]}]);
        let camera = framed(json!({"fov": 0, "yaw": 0, "distance": 51}), &json!({"plane": plane, "points": points}), &json!([]));
        assert_eq!(camera["target"], json!([100.0, 0.0, 25.0]));
        assert!((camera["distance"].as_f64().unwrap() - 200.0 / 1.2 * 1.6 / 0.8).abs() < 1e-6, "{camera}");
        assert_eq!(camera["yaw"], 0, "the rest stays as it was");
        // A part and a circle count too, by how far they reach.
        let circle = json!({"plane": plane, "points": [{"at": [0, 0]}], "curves": [{"type": "circle", "center_at": [0, 0], "radius": 50}]});
        assert_eq!(framed(json!({}), &circle, &json!([]))["distance"], json!(200.0));
        let part = json!([{"bbox": {"min": [0, -5, 0], "max": [40, 5, 100]}}]);
        assert_eq!(framed(json!({}), &json!({"plane": plane}), &part)["target"], json!([20.0, 0.0, 50.0]));
        // An empty sketch in an empty design looks as it does after New Sketch.
        assert_eq!(framed(json!({}), &json!({"plane": plane, "points": [{"at": [0, 0]}]}), &json!([]))["distance"], json!(150.0));
    }

    #[cfg(feature = "next")]
    #[test]
    fn someone_who_comes_back_sees_the_lesson_they_go_on_with() {
        let course = json!({"lessons": [{"id": "a", "number": 1, "title": "A", "steps": [{"id": "s"}]}, {"id": "b", "number": 2, "title": "B", "steps": [{"id": "s"}]}]});
        let file = |progress: Value| picture(&json!({"mode": "try"}), &course, &People { learners: json!({"list": []}), progress, changed: false })["file"].clone();
        assert_eq!(file(json!({})), controls::WELCOME);
        assert_eq!(file(json!({"lessons": {"a": {"step": 0}}})), "pictures/lessons/a.png");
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
        let shown = picture(&closed, &course, &people);
        assert!(under.is_empty() && !shown.is_null());
        for open in [json!({"why": true}), json!({"hints": 1})] {
            let mut state = closed.clone();
            state.as_object_mut().unwrap().extend(open.as_object().unwrap().clone());
            let (still, under) = page(&state, &course, &people);
            assert_eq!((still, under.len()), (words.clone(), 1));
            assert_eq!(picture(&state, &course, &people), shown);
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
    fn a_change_since_the_step_began_turns_start_over_on() {
        let look = |open: Value, steps: u64, curves: u64| json!({"active_sketch": open, "marker": steps, "sketches": [{"id": 1, "curves": curves}]});
        let began = json!({"token": {"edits": 4}, "light": again::light(&look(json!(1), 1, 4))});
        assert!(!done_since(&began, &look(json!(1), 1, 4), &json!({"edits": 4})));
        assert!(done_since(&began, &look(json!(1), 1, 5), &json!({"edits": 5})), "a curve more");
        assert!(done_since(&began, &look(Value::Null, 1, 4), &json!({"edits": 4})), "the sketch was finished");
        assert!(done_since(&began, &look(json!(1), 1, 4), &json!({"edits": 5})), "a size typed");
        // Not known yet, right after our own edit: only what shows counts.
        let ours = json!({"token": null, "light": began["light"]});
        assert!(!done_since(&ours, &look(json!(1), 1, 4), &json!({"edits": 9})));
        assert!(!done_since(&Value::Null, &look(json!(1), 1, 4), &json!({"edits": 9})), "no start is known");
    }

    #[test]
    fn a_token_is_kept_only_when_this_run_changed_nothing() {
        let token = json!({"edits": 9});
        assert_eq!(settled(token.clone(), &token), token);
        assert_eq!(settled(token, &json!({"edits": 8})), Value::Null);
    }

    #[test]
    fn only_a_page_with_the_button_sends_to_it() {
        let turn = json!({"mode": "try", "lesson": "a", "step": 1, "reached": 0, "auto": true, "check": {}, "stood": []});
        assert!(offers_start_over(&turn, true) && !offers_start_over(&turn, false));
        for (key, value) in [("stood", json!(["✓ Done."])), ("reached", json!(1)), ("mode", json!("watch")), ("blocked", json!("a"))] {
            let mut other = turn.clone();
            other[key] = value;
            assert!(!offers_start_over(&other, true), "{key}");
        }
    }

    #[test]
    fn a_design_that_cannot_be_put_back_is_built_again_in_a_new_one() {
        let people = People { learners: json!({"list": []}), progress: json!({"lessons": {"a": {"last": 2}}}), changed: false };
        let step = |command: &str| json!({"title": "S", "task": "Do it.", "narration": "N", "demo": [{"command": command}]});
        let course = json!({"lessons": [{"id": "a", "number": 1, "title": "T", "steps": [step("sketch.circle"), step("sketch.finish"), step("solid.extrude")]}]});
        let state = json!({"mode": "try", "blocked": "a", "again_at": {"lesson": "a", "step": 1}});
        assert_eq!(again_at(&state, "a"), Some(1));
        assert_eq!(again_at(&state, "b"), None, "another lesson begins as it always does");
        assert_eq!(again_at(&json!({}), "a"), None);
        let said = page(&state, &course, &people).0.join(" ");
        assert!(said.contains("New Design") && said.contains("stays open in its tab"), "{said}");
        assert!(NEW_DESIGN.contains("This starts a new design. Yours stays open in its tab."));
    }

    #[test]
    fn a_start_that_could_not_be_kept_stays_unknown() {
        let state = json!({"lesson": "a", "step": 3, "start": {"sum": "1", "lesson": "a", "step": 3}, "began": {}, "again": true});
        assert!(start_is_known(&state));
        let less = without_the_start(&state);
        assert_eq!(less, json!({"lesson": "a", "step": 3, "start": {"lesson": "a", "step": 3}}));
        assert!(!start_is_known(&less));
        let mut later = state;
        later["step"] = json!(4);
        assert!(!start_is_known(&later), "that is the step before");
        assert!(!start_is_known(&json!({"lesson": "a", "step": 3})));
    }

    #[test]
    fn start_over_stops_before_the_app_ends_the_press() {
        assert!(may_ask("sketch.inspect", 0, 256) && may_ask("sketch.inspect", 135, 256));
        assert!(!may_ask("sketch.inspect", 136, 256) && !may_ask("edit.checkpoint", 200, 256));
        assert!(may_ask("edit.restore_checkpoint", 255, 256), "the design has to be put back");
        assert!(!may_ask("sketch.inspect", 0, 100), "an app that allows fewer");
    }

    #[test]
    fn the_start_of_a_step_is_forgotten_with_its_lesson() {
        let mut state = json!({"lesson": "a", "step": 3, "start": {"sum": "1"}, "began": {}, "again": true});
        drop_start(&mut state);
        assert_eq!(state, json!({"lesson": "a", "step": 3}));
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
    fn a_face_is_found_by_its_point_whatever_its_number() {
        let faces = |end: u64, top: u64| {
            json!([
                {"index": end, "plane_normal": [1.0, 0.0, 0.0], "centroid": [0.0, 0.0, 0.0]},
                {"index": 3, "plane_normal": null, "centroid": [100.0, 19.0, 19.0]},
                {"index": 4, "plane_normal": [0.0, 0.0, 1.0], "centroid": [900.0, 0.0, 20.0]},
                {"index": top, "plane_normal": [0.0, 0.0, 1.0], "centroid": [110.0, 0.0, 20.0]},
            ])
        };
        let params = json!({"supports": [{"face": [100, 0, 20], "body": "Tube", "index": "$face"}, {"face": [0, 18, 0], "body": "Tube", "index": "$face"}], "leg1": 60});
        assert_eq!(
            face_bodies(&params).into_iter().collect::<Vec<_>>(),
            ["Tube"]
        );
        assert!(face_bodies(&json!({"faces": [[1, 2, 3]], "index": 2})).is_empty());
        for (end, top) in [(1, 17), (0, 10)] {
            let lists = [("Tube".to_string(), faces(end, top))].into();
            let found = resolve_faces(&params, &lists).ok().unwrap();
            assert_eq!(
                found["supports"][0],
                json!({"face": [100, 0, 20], "body": "Tube", "index": top})
            );
            assert_eq!(found["supports"][1]["index"], end);
            assert_eq!(found["leg1"], 60);
        }
        let nowhere = json!({"face": [5, 5, 5], "body": "Tube", "index": "$face"});
        assert!(resolve_faces(&nowhere, &[("Tube".to_string(), faces(1, 17))].into()).is_err());
        assert!(
            resolve_faces(&params, &Default::default()).is_err(),
            "a part that isn't there"
        );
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
mod find_tests {
    use super::*;

    fn text(cells: &[Datum]) -> Vec<(&str, &str)> {
        cells.iter().filter_map(|d| if let Cell::Text(s) = &d.value { Some((d.path.as_str(), s.as_str())) } else { None }).collect()
    }

    fn whole() -> Vec<Datum> {
        (1..=88u64).map(|n| Datum { path: format!("/lessons/{n:02}/label"), value: Cell::Text(lesson_row(n, "T", if n == 6 { "  ✓" } else { "" })) }).collect()
    }

    #[test]
    fn a_row_says_which_lesson_and_step_it_is_for() {
        assert_eq!(row_target("06"), Some((6, None)));
        assert_eq!(row_target("00"), Some((0, None)), "the recommended one");
        assert_eq!(row_target("r02-06"), Some((6, None)));
        assert_eq!(row_target("r05-06-01"), Some((6, Some(0))));
        for odd in ["", "none", "r02", "r05-06-00", "x-1"] {
            assert_eq!(row_target(odd), None, "{odd}");
        }
    }

    #[test]
    fn found_rows_stand_in_their_order_and_lead_back_to_their_lesson() {
        let page = whole();
        let list = list_for(&page, "fillet", search::ALL);
        let rows = &text(&list)[2..];
        assert!(rows.len() <= 8 && rows.is_sorted(), "{rows:?}");
        assert_eq!(rows[0], ("/lessons/r00-06/label", "6. T  ✓ · 12 min"), "a lesson keeps its mark");
        let step = rows.iter().find(|r| r.1.contains("step")).unwrap();
        assert_eq!(step.1, "Fillet: lesson 6, step 1");
        assert_eq!(row_target(step.0.split('/').nth(2).unwrap()), Some((6, Some(0))));
    }

    #[test]
    fn without_a_search_every_lesson_is_there_again() {
        let page = whole();
        assert_eq!(list_for(&page, " ", search::ALL).len(), 2 + 88);
        let none = list_for(&page, "xyzzy", search::ALL);
        assert_eq!(text(&none)[2].0, "/lessons/none/label");
        let back = with_list(with_list(page.clone(), none), list_for(&page, "", search::ALL));
        assert_eq!(back.iter().filter(|d| d.path.starts_with("/lessons/")).count(), 88);
        assert_eq!(back.iter().filter(|d| d.path.starts_with("/find/")).count(), 2);
    }

    #[test]
    fn the_next_lesson_is_one_whose_groundwork_is_done() {
        let course = json!({"lessons": [
            {"id": "a", "number": 1, "title": "A", "prerequisites": []},
            {"id": "b", "number": 2, "title": "B", "prerequisites": ["a"]},
            {"id": "c", "number": 3, "title": "C", "prerequisites": ["b"]},
            {"id": "d", "number": 4, "title": "D", "prerequisites": ["a"]},
        ]});
        let mut people = People { learners: progress::new_learners(0), progress: progress::empty_progress(), changed: false };
        let mut after = |done: &str| {
            progress::finish(&mut people.progress, done);
            recommended(&course, &people).map(|l| l["id"].as_str().unwrap().to_string())
        };
        // Lesson c was picked out of its turn.
        assert_eq!(after("c").as_deref(), Some("a"));
        assert_eq!(after("a").as_deref(), Some("b"));
        assert_eq!(after("b").as_deref(), Some("d"));
        assert_eq!(after("d"), None);
    }

    /// The names of a list's rows in the order SolidCraft draws them: numbers first, by their value.
    fn drawn(cells: &[Datum]) -> Vec<&str> {
        let mut rows: Vec<&str> = cells.iter().filter_map(|d| d.path.strip_prefix("/lessons/")?.strip_suffix("/label")).collect();
        rows.sort_by_key(|row| (row.parse::<u64>().unwrap_or(u64::MAX), *row));
        rows
    }

    #[test]
    fn the_recommended_lesson_stands_on_top_and_found_rows_keep_their_order() {
        let mut page = whole();
        page.push(recommended_row(7, "T"));
        let rows = drawn(&page);
        assert_eq!((rows[0], rows[1], rows[88]), ("00", "01", "88"));
        let found = list_for(&page, "", "Projects");
        let numbers: Vec<u64> = drawn(&found).iter().map(|row| row_target(row).unwrap().0).collect();
        assert!(numbers.len() > 10 && numbers.is_sorted(), "{numbers:?}");
    }

    #[test]
    fn the_fields_say_what_was_asked_for() {
        assert_eq!(text(&fields("lid", "Projects")), [("/find/words", "lid"), ("/find/topic", "Projects")]);
        assert_eq!(text(&fields("", "no such topic"))[1].1, search::ALL);
        let kept = saved(&list_for(&whole(), "lid", search::ALL));
        assert_eq!(text(&lesson_tab(&kept, true).unwrap())[0], ("/find/words", "lid"), "stored and read back");
    }

    #[test]
    fn a_step_looked_up_is_no_progress_and_start_goes_back_to_their_own() {
        let lesson = |id: &str, n: u64| json!({"id": id, "number": n, "title": "T", "setup": {"fresh_design": true}, "steps": (0..12).map(|i| json!({"id": format!("s{i}")})).collect::<Vec<_>>()});
        let course = json!({"lessons": [lesson("a", 1), lesson("b", 2)]});
        let mut people = People { learners: progress::new_learners(0), progress: progress::empty_progress(), changed: false };
        sync_progress(&json!({"mode": "try", "lesson": "a", "step": 9, "reached": 8}), &mut people);
        assert!(people.changed);
        let own = people.progress.clone();
        people.changed = false;
        for looked_up in [
            json!({"mode": "try", "lesson": "a", "step": 2, "reached": 1, "visit": true}),
            json!({"mode": "watch", "lesson": "b", "step": 4, "reached": 3, "visit": true}),
            json!({"mode": "try", "lesson": "b", "step": 11, "reached": 11, "finished": true, "visit": true}),
        ] {
            sync_progress(&looked_up, &mut people);
            assert_eq!((&people.progress, people.changed), (&own, false), "{looked_up}");
            assert_eq!(resume_point(&people, &course), ("a".to_string(), 9));
        }
        // What a finished one says next, and what a new design's panel says: their own lesson.
        assert!(way_on(&json!({"finished": true, "visit": true}), &course, &people).as_str().unwrap().contains("For lesson 1"));
        assert!(page(&json!({"mode": "try"}), &course, &people).0[1].contains("lesson 1"));
    }

    #[test]
    fn the_learners_own_lesson_is_the_one_kept() {
        let (own, visit) = (json!({"lesson": "a"}), json!({"lesson": "a", "visit": true}));
        assert!(worth_keeping(&own, &visit) && worth_keeping(&own, &Value::Null));
        assert!(!worth_keeping(&visit, &own), "the lesson stays where it is kept");
        assert!(worth_keeping(&visit, &Value::Null), "nothing else to keep");
        assert!(!worth_keeping(&json!({"lesson": "a", "finished": true}), &Value::Null));
    }

    #[test]
    fn start_without_a_new_design_goes_back_to_their_own_step() {
        let waiting = json!({"mode": "try", "lesson": "a", "step": 9, "blocked": "b", "to_step": 2});
        assert!(waits_for_a_visit(&waiting));
        let course = json!({"lessons": [{"id": "b", "number": 2, "title": "T", "steps": [{}, {}, {}]}]});
        let people = People { learners: progress::new_learners(0), progress: progress::empty_progress(), changed: false };
        assert!(page(&waiting, &course, &people).0[1].contains("Start goes back to your own step."));
        // A whole lesson picked, a lesson that is over, and the new design, where theirs isn't.
        assert!(!waits_for_a_visit(&json!({"lesson": "a", "blocked": "b"})));
        assert!(!waits_for_a_visit(&json!({"lesson": "a", "finished": true, "blocked": "b", "to_step": 2})));
        assert!(!waits_for_a_visit(&json!({"lesson": null, "blocked": "b", "to_step": 2})));
    }

    #[test]
    fn another_learner_finds_nothing_of_the_last_one() {
        let mut state = json!({"mode": "try", "lesson": "a", "blocked": "b", "to_step": 2, "again_at": {"lesson": "b", "step": 1}, "visit": true, "left": {"lesson": "c"}, "start": {"sum": "1"}});
        close_lesson(&mut state);
        assert_eq!(state["mode"], "try");
        for key in ["lesson", "blocked", "to_step", "again_at", "visit", "left", "start"] {
            assert!(state[key].is_null(), "{key}");
        }
    }

    #[test]
    fn a_step_picked_by_itself_says_what_was_done_for_them() {
        let course = json!({"lessons": [{"id": "a", "number": 1, "title": "A", "setup": {"fresh_design": true}, "steps": [
            {"id": "x", "title": "X", "task": "Do x."}, {"id": "y", "title": "Y", "task": "Do y.", "hints": ["Look."]}]}]});
        let people = People { learners: progress::new_learners(0), progress: progress::empty_progress(), changed: false };
        let mut state = json!({"mode": "try", "lesson": "a", "step": 1, "reached": 0, "built": true});
        assert_eq!(page(&state, &course, &people).1, [BUILT]);
        state["hints"] = json!(1);
        assert_eq!(page(&state, &course, &people).1, ["Hint 1 of 1: Look."], "what they asked for comes first");
        turn_to(&mut state, 0);
        assert!(state["built"].is_null());
        let waiting = json!({"mode": "try", "blocked": "a", "to_step": 1});
        assert!(page(&waiting, &course, &people).0[1].ends_with("before step 2."));
        let first = json!({"mode": "try", "blocked": "a", "to_step": 0});
        assert!(page(&first, &course, &people).0[1].ends_with("then press Start."));
    }
}
