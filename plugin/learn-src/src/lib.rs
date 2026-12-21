//! The Learn plugin: plays the course in a docked panel inside SolidCraft.
//!
//! The course is data (content/, bundled at build time by build.rs); this file holds no lesson
//! text. Watch mode runs each step's demo commands; Your-turn mode shows the task and a listener
//! on `design.changed` checks the live design with the step's check (checks.rs).
//! Every run starts fresh, so where the learner is lives in user storage under `state`.

wit_bindgen::generate!({ path: "wit", world: "panel-plugin-v2" });

mod checks;

use craft::plugin::types::{Datum, FieldFailure, PluginError, Value as Cell};
use craft::plugin::ui_v2::{self as ui, BindableBool, ButtonSpec, Declarations, DockZone, Layout, ListSpec, Node, PanelSpec, Tab, UiEvent, Widget};
use craft::plugin::{commands, design_state, user_storage};
use serde_json::{Value, json};

const COURSE: &str = include_str!(concat!(env!("OUT_DIR"), "/course.json"));
const PANEL: &str = "learn";
const WRAP: usize = 40;
const TIP: &str = "Start picks up where you left off. The Lessons tab starts any lesson.";

struct Plugin;

fn invalid(field: &str, reason: impl ToString) -> PluginError {
    PluginError::InvalidInput(FieldFailure { field: field.into(), reason: reason.to_string() })
}

fn run(command: &str, params: &Value) -> Result<Value, PluginError> {
    let reply = commands::run(command, &params.to_string())?;
    serde_json::from_str(&reply).map_err(|e| invalid(command, e))
}

// Future host interfaces stay here until their contracts are available.
mod host {
    use super::*;

    pub fn camera_read() -> Option<Value> {
        #[cfg(feature = "next")]
        {
            // next: camera read
            camera_read_fallback()
        }
        #[cfg(not(feature = "next"))]
        {
            camera_read_fallback()
        }
    }

    fn camera_read_fallback() -> Option<Value> {
        None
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
        let _ = (movement, camera_read());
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

    pub fn auto_hint(state: &Value, delay_seconds: u64) {
        #[cfg(feature = "next")]
        {
            // next: timer
            auto_hint_fallback(state, delay_seconds)
        }
        #[cfg(not(feature = "next"))]
        {
            auto_hint_fallback(state, delay_seconds)
        }
    }

    fn auto_hint_fallback(state: &Value, delay_seconds: u64) {
        let _ = (state, delay_seconds);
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

    pub fn panel(cells: &[Datum]) -> Result<(), PluginError> {
        #[cfg(feature = "next")]
        {
            // next: rich text panel (controls)
            panel_fallback(cells)
        }
        #[cfg(not(feature = "next"))]
        {
            panel_fallback(cells)
        }
    }

    fn panel_fallback(cells: &[Datum]) -> Result<(), PluginError> {
        ui::clear_data(PANEL)?;
        ui::set_data(PANEL, cells)?;
        ui::show_panel(PANEL, true)
    }
}

// ---- where the learner is -------------------------------------------------------------------

/// Kept in user storage between runs.
/// `reached`: the last step whose demo ran or that the learner completed; -1 before the first.
fn load_state() -> Result<Value, PluginError> {
    let stored = user_storage::get("state")?;
    let mut state = stored.and_then(|s| serde_json::from_str::<Value>(&s).ok()).unwrap_or_else(|| json!({}));
    if !state["mode"].is_string() {
        state["mode"] = json!("watch");
    }
    if !state["done"].is_object() {
        state["done"] = json!({});
    }
    Ok(state)
}

fn save_state(state: &Value) -> Result<(), PluginError> {
    user_storage::set("state", &state.to_string())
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

/// One action from a lesson: an engine command or a standard view. A camera move needs the
/// window's camera, which a plugin can't read, so it is left out.
fn act(action: &Value) -> Result<(), PluginError> {
    if let Some(command) = action["command"].as_str() {
        let params = if action["params"].is_object() { action["params"].clone() } else { json!({}) };
        run(command, &params)?;
    } else if let Some(view) = action["view"].as_str() {
        let command = match view {
            "iso" => "view.isometric".to_string(),
            other => format!("view.{other}"),
        };
        run(&command, &json!({}))?;
    } else if let Some(movement) = action.get("camera") {
        host::camera_relative_move(movement);
    }
    Ok(())
}

fn play(step: &Value) -> Result<(), PluginError> {
    for action in step["demo"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
        act(action)?;
    }
    Ok(())
}

fn snapshot(check: &Value) -> Result<checks::Snapshot, PluginError> {
    let needs = checks::needs(check);
    let inspect = run(
        "document.inspect",
        &json!({"measure": needs.bodies, "bodies": needs.bodies, "timeline": if needs.timeline { json!("summary") } else { json!(false) }, "sketch_counts": needs.sketches}),
    )?;
    let mut sketches = Vec::new();
    if needs.sketches {
        for s in inspect["sketches"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
            sketches.push(run("sketch.inspect", &json!({"sketch": s["id"]}))?);
        }
    }
    Ok(checks::Snapshot { inspect, sketches })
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

/// The first lesson not done yet, else the first.
fn next_lesson(state: &Value, course: &Value) -> String {
    let lessons = course["lessons"].as_array().map(Vec::as_slice).unwrap_or(&[]);
    let open = lessons.iter().find(|l| state["done"][l["id"].as_str().unwrap_or_default()] != true);
    open.or(lessons.first()).and_then(|l| l["id"].as_str()).unwrap_or_default().to_string()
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
    state["lesson"] = json!(id);
    state["reached"] = json!(-1);
    state["finished"] = json!(false);
    enter(state, lesson, 0)
}

fn enter(state: &mut Value, lesson: &Value, index: usize) -> Result<(), PluginError> {
    let step = &steps(lesson)[index];
    state["step"] = json!(index);
    state["hints"] = json!(0);
    let reached = state["reached"].as_i64().unwrap_or(-1);
    if (index as i64) > reached {
        if !trying(state) || step["auto"] == true {
            play(step)?;
            state["reached"] = json!(index);
        } else {
            // What the learner's own work is measured against.
            let check = &step["check"];
            state["base_volume"] = if checks::needs(check).bodies { json!(checks::volume(&snapshot(check)?)) } else { Value::Null };
        }
    }
    state["check"] = step["check"].clone();
    host::auto_hint(state, 30);
    Ok(())
}

/// Next: in Watch mode a step not yet shown plays first; in Your-turn mode it must pass its check.
fn advance(state: &mut Value, lesson: &Value) -> Result<(), PluginError> {
    let index = state["step"].as_u64().unwrap_or(0) as usize;
    let reached = state["reached"].as_i64().unwrap_or(-1);
    let step = &steps(lesson)[index];
    if (index as i64) > reached {
        if trying(state) {
            if step["check"].is_object() {
                let verdict = checks::evaluate(&step["check"], &snapshot(&step["check"])?, state["base_volume"].as_f64());
                if verdict.ok == Some(false) {
                    return Ok(());
                }
            }
        } else {
            play(step)?;
        }
        state["reached"] = json!(index);
    }
    if index + 1 < steps(lesson).len() {
        enter(state, lesson, index + 1)
    } else {
        state["finished"] = json!(true);
        let id = state["lesson"].clone();
        if let Some(id) = id.as_str() {
            state["done"][id] = json!(true);
        }
        Ok(())
    }
}

// ---- the panel ------------------------------------------------------------------------------

fn wrap(text: &str, out: &mut Vec<String>) {
    let mut line = String::new();
    for word in text.split_whitespace() {
        if !line.is_empty() && line.chars().count() + 1 + word.chars().count() > WRAP {
            out.push(std::mem::take(&mut line));
        }
        if !line.is_empty() {
            line.push(' ');
        }
        line.push_str(word);
    }
    out.push(line);
}

fn rows(path: &str, lines: &[String], cells: &mut Vec<Datum>) {
    for (i, line) in lines.iter().enumerate() {
        cells.push(Datum { path: format!("{path}/{i:03}/label"), value: Cell::Text(line.clone()) });
    }
}

fn flag(path: &str, on: bool) -> Datum {
    Datum { path: path.into(), value: Cell::Flag(on) }
}

/// The status lines under the lesson text, from the step's check against the live design.
fn status(state: &Value, lesson: Option<&Value>) -> Result<Vec<String>, PluginError> {
    let mut out = Vec::new();
    let Some(lesson) = lesson else {
        return Ok(out);
    };
    if state["finished"] == true {
        out.push("Lesson complete.".into());
        out.push("Pick another in the Lessons tab.".into());
        return Ok(out);
    }
    let index = state["step"].as_u64().unwrap_or(0) as usize;
    let reached = state["reached"].as_i64().unwrap_or(-1);
    let last = index + 1 == steps(lesson).len();
    let next = if last { "Press Next to finish." } else { "Press Next to go on." };
    if !trying(state) || (index as i64) <= reached {
        out.push(next.into());
        return Ok(out);
    }
    let check = &state["check"];
    if !check.is_object() {
        out.push(next.into());
        return Ok(out);
    }
    let verdict = checks::evaluate(check, &snapshot(check)?, state["base_volume"].as_f64());
    match verdict.ok {
        Some(true) => out.push(format!("✓ Done. {next}")),
        None => out.push("Press Next when you have done it.".into()),
        Some(false) => wrap(&format!("Still needed: {}.", verdict.missing.join("; ")), &mut out),
    }
    Ok(out)
}

fn render(state: &Value, course: &Value) -> Result<(), PluginError> {
    let mut cells = Vec::new();
    let mut say = Vec::new();
    let lesson = state["lesson"].as_str().and_then(|id| lesson_by_id(course, id));
    let blocked = state["blocked"].as_str().and_then(|id| lesson_by_id(course, id));
    if let Some(blocked) = blocked {
        say.push(format!("Lesson {}: {}", blocked["number"], blocked["title"].as_str().unwrap_or_default()));
        say.push(String::new());
        wrap("This lesson starts from an empty design. Choose File > New Design, then press Start.", &mut say);
    } else if let Some(lesson) = lesson {
        let all = steps(lesson);
        let index = (state["step"].as_u64().unwrap_or(0) as usize).min(all.len().saturating_sub(1));
        let step = &all[index];
        host::highlight(&step["points_at"]);
        say.push(format!("Lesson {}: {}", lesson["number"], lesson["title"].as_str().unwrap_or_default()));
        say.push(format!("Step {} of {}: {}", index + 1, all.len(), step["title"].as_str().unwrap_or_default()));
        say.push(String::new());
        wrap(step["narration"].as_str().unwrap_or_default(), &mut say);
        if trying(state)
            && let Some(task) = step["task"].as_str()
        {
            say.push(String::new());
            wrap(&format!("Your turn: {task}"), &mut say);
        }
        for id in step["introduces"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
            if let Some(concept) = course["concepts"].as_array().and_then(|c| c.iter().find(|c| &c["id"] == id)) {
                say.push(String::new());
                wrap(&format!("New: {}. {}", concept["term"].as_str().unwrap_or_default(), concept["definition"].as_str().unwrap_or_default()), &mut say);
            }
        }
        let shown = state["hints"].as_u64().unwrap_or(0) as usize;
        for hint in step["hints"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter().take(shown) {
            say.push(String::new());
            wrap(&format!("Hint: {}", hint.as_str().unwrap_or_default()), &mut say);
        }
        let reached = state["reached"].as_i64().unwrap_or(-1);
        let open = (index as i64) > reached && state["finished"] != true;
        let progress = if state["finished"] == true { 1.0 } else { index as f64 / all.len() as f64 };
        cells.push(Datum { path: "/progress".into(), value: Cell::Number(progress) });
        cells.push(flag("/can_back", index > 0));
        cells.push(flag("/can_next", state["finished"] != true));
        cells.push(flag("/can_show", trying(state) && open && step["demo"].is_array()));
        cells.push(flag("/can_hint", trying(state) && open && shown < step["hints"].as_array().map(Vec::len).unwrap_or(0)));
    } else {
        wrap("Pick a lesson in the Lessons tab, or press Start to begin with lesson 1.", &mut say);
    }
    rows("/say", &say, &mut cells);
    let status_lines = if blocked.is_some() { vec![] } else { status(state, lesson)? };
    rows("/status", &status_lines, &mut cells);
    for lesson in course["lessons"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
        let done = state["done"][lesson["id"].as_str().unwrap_or_default()] == true;
        let n = lesson["number"].as_u64().unwrap_or(0);
        let label = format!("{n}. {}{}", lesson["title"].as_str().unwrap_or_default(), if done { "  ✓" } else { "" });
        cells.push(Datum { path: format!("/lessons/{n:02}/label"), value: Cell::Text(label) });
    }
    cells.push(flag("/watching", !trying(state)));
    cells.push(flag("/trying", trying(state)));
    host::panel(&cells)
}

/// The listener's refresh: only the status lines, from the check kept in state, so it parses no
/// course and reads only what that check needs.
fn refresh_status(state: &Value) -> Result<(), PluginError> {
    if !trying(state) || state["lesson"].is_null() || !state["check"].is_object() || state["finished"] == true {
        return Ok(());
    }
    let index = state["step"].as_i64().unwrap_or(0);
    if index <= state["reached"].as_i64().unwrap_or(-1) {
        return Ok(());
    }
    let check = &state["check"];
    let verdict = checks::evaluate(check, &snapshot(check)?, state["base_volume"].as_f64());
    let mut lines = Vec::new();
    match verdict.ok {
        Some(true) => lines.push("✓ Done. Press Next to go on.".to_string()),
        None => lines.push("Press Next when you have done it.".to_string()),
        Some(false) => wrap(&format!("Still needed: {}.", verdict.missing.join("; ")), &mut lines),
    }
    // Clear the rows a longer message left behind.
    while lines.len() < 4 {
        lines.push(String::new());
    }
    let mut cells = Vec::new();
    rows("/status", &lines, &mut cells);
    ui::set_data(PANEL, &cells)
}

impl exports::craft::plugin::entry::Guest for Plugin {
    fn execute(entry: String, params: String) -> Result<String, PluginError> {
        let params: Value = serde_json::from_str(&params).unwrap_or(Value::Null);
        let mut state = load_state()?;
        forget_other_design(&mut state);
        if entry == "check" {
            refresh_status(&state)?;
            return Ok("{}".into());
        }
        let course = course()?;
        match entry.as_str() {
            "start" => {
                if state["lesson"].is_null() || state["finished"] == true {
                    let id = state["blocked"].as_str().map(str::to_string).unwrap_or_else(|| next_lesson(&state, &course));
                    begin(&mut state, &course, &id)?;
                }
            }
            "pick" => {
                let n: u64 = params["row"].as_str().and_then(|r| r.parse().ok()).ok_or_else(|| invalid("row", "pick a lesson"))?;
                let id = course["lessons"].as_array().and_then(|l| l.iter().find(|l| l["number"] == n)).and_then(|l| l["id"].as_str()).ok_or_else(|| invalid("row", format!("no lesson {n}")))?;
                begin(&mut state, &course, &id.to_string())?;
            }
            "next" | "back" | "show" | "hint" => {
                let Some(lesson) = state["lesson"].as_str().and_then(|id| lesson_by_id(&course, id)) else {
                    return Err(invalid("lesson", "pick a lesson first"));
                };
                let index = state["step"].as_u64().unwrap_or(0) as usize;
                match entry.as_str() {
                    "next" => advance(&mut state, lesson)?,
                    "back" if index > 0 => {
                        state["finished"] = json!(false);
                        enter(&mut state, lesson, index - 1)?;
                    }
                    "show" if (index as i64) > state["reached"].as_i64().unwrap_or(-1) => {
                        play(&steps(lesson)[index])?;
                        state["reached"] = json!(index);
                    }
                    "hint" => state["hints"] = json!(state["hints"].as_u64().unwrap_or(0) + 1),
                    _ => {}
                }
            }
            "watch" => state["mode"] = json!("watch"),
            "try" => state["mode"] = json!("try"),
            _ => return Err(invalid("entry", format!("no entry `{entry}`"))),
        }
        save_state(&state)?;
        render(&state, &course)?;
        Ok(json!({"lesson": state["lesson"], "step": state["step"], "reached": state["reached"], "finished": state["finished"], "blocked": state["blocked"]}).to_string())
    }
}

impl exports::craft::plugin::ui_provider_v2::Guest for Plugin {
    /// The same panel as `runtime.ui` in plugin.json.
    fn describe() -> Declarations {
        let button = |label: &str, entry: &str, bind: Option<&str>| ButtonSpec {
            label: label.into(),
            icon: None,
            entry: entry.into(),
            enabled: bind.map(|b| BindableBool::Bind(b.into())),
        };
        let nodes = vec![
            Node { widget: Widget::Tabs(vec![Tab { label: "Lesson".into(), child: 1 }, Tab { label: "Lessons".into(), child: 8 }]) },
            Node { widget: Widget::Group(vec![2, 3, 4, 5, 6, 7, 9]) },
            Node { widget: Widget::Progress("/progress".into()) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/say".into(), on_select: None }) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/status".into(), on_select: None }) },
            Node { widget: Widget::Toolbar(vec![button("Back", "back", Some("/can_back")), button("Next", "next", Some("/can_next"))]) },
            Node {
                widget: Widget::Toolbar(vec![button("Show me", "show", Some("/can_show")), button("Hint", "hint", Some("/can_hint")), button("Check", "check", Some("/trying"))]),
            },
            Node { widget: Widget::Toolbar(vec![button("Start", "start", None), button("Watch", "watch", None), button("Your turn", "try", None)]) },
            Node { widget: Widget::ItemList(ListSpec { bind: "/lessons".into(), on_select: Some("pick".into()) }) },
            Node { widget: Widget::Text(TIP.into()) },
        ];
        let panel = PanelSpec { id: PANEL.into(), title: "Learn".into(), zones: vec![DockZone::Right, DockZone::Left], layout: Layout { root: 0, nodes } };
        Declarations { ui_version: 2, panels: vec![panel], workspaces: vec![] }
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
