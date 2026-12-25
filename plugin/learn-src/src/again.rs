//! "Start over": the design as it was when the step on the page began.
//!
//! A plugin's run sees no undo history (`edit.undo` has nothing to take back there, and `sketch.cancel` is refused once
//! the design has older steps), so nothing is undone here. What was made since is deleted, by its id, and an open sketch
//! gets its old places and sizes back. None of that is trusted: the design is read again afterwards, and unless it adds
//! up to the same sum as at the start, a checkpoint puts back what the learner had and the caller has to ask.
//!
//! Everything goes through `ask`, a command and its reply, so the tests can play SolidCraft.

use serde_json::{Value, json};

use crate::craft::plugin::types::PluginError;

pub type Reply = Result<Value, PluginError>;

/// The sketch of a step's start is kept up to this many bytes: all of a plugin's storage is 64 KiB. Of a larger one only
/// the ids are kept: it can still have new curves taken out, but not its old places and sizes back.
const MOST: usize = 12_000;

/// More sketches than this are not read at every press. A run may make 256 calls; a press that starts a step over reads
/// each sketch here, and judging the step may read each once more.
const MOST_SKETCHES: usize = 40;

/// Things that are made beside the steps in History, and the command that deletes one.
struct List {
    read: &'static str,
    items: &'static str,
    id: &'static str,
    delete: &'static str,
    takes: &'static str,
}

static LISTS: [List; 5] = [
    List { read: "joint.list", items: "joints", id: "id", delete: "joint.delete", takes: "joint" },
    List { read: "component.list", items: "components", id: "id", delete: "component.delete", takes: "component" },
    List { read: "drawing.list", items: "drawings", id: "id", delete: "drawing.delete", takes: "drawing" },
    List { read: "explode.list", items: "views", id: "id", delete: "explode.delete", takes: "view" },
    List { read: "parameters.list", items: "parameters", id: "name", delete: "parameters.delete", takes: "name" },
];

impl List {
    fn params(&self) -> Value {
        if self.read == "parameters.list" { json!({"filter": "user"}) } else { json!({}) }
    }

    fn ids(&self, reply: &Value) -> Vec<Value> {
        items(&reply[self.items]).iter().map(|x| x[self.id].clone()).collect()
    }

    /// What to delete next of all that is in `reply` and not in `old`: the newest, since it may be made of an earlier
    /// one. A parameter that another one uses has to wait for that one, and the list has the favorites first.
    fn next_new(&self, reply: &Value, old: &[Value]) -> Option<Value> {
        let new: Vec<&Value> = items(&reply[self.items]).iter().filter(|x| !old.contains(&x[self.id])).collect();
        let free = new.iter().rev().find(|x| items(&x["used_by"]).is_empty());
        free.or(new.last()).map(|x| x[self.id].clone())
    }
}

fn items(list: &Value) -> &[Value] {
    list.as_array().map(Vec::as_slice).unwrap_or(&[])
}

fn ids(list: &Value) -> Vec<Value> {
    items(list).iter().map(|x| x["id"].clone()).collect()
}

/// The ids in `now` that `old` doesn't have.
fn newer(now: &[Value], old: &[Value]) -> Vec<Value> {
    now.iter().filter(|id| !old.contains(id)).cloned().collect()
}

// ---- one number for a whole design ----------------------------------------------------------

/// What a reply says that isn't the design: counters, times, messages, and the names of bodies that a delete writes
/// down (a body that got another name shows in the list of bodies).
const BESIDE: [&str; 15] = [
    "document_id", "revision", "finished_sketch", "param_warnings", "ms", "warning", "error", "note", "notice", "report", "body_names",
    "requested_body_names", "position_now", "selection", "visible",
];

struct Sum(u64);

impl Sum {
    fn new() -> Sum {
        Sum(0xcbf2_9ce4_8422_2325)
    }

    fn bytes(&mut self, bytes: &[u8]) {
        for b in bytes {
            self.0 = (self.0 ^ u64::from(*b)).wrapping_mul(0x0100_0000_01b3);
        }
    }

    /// Adds a value; a number counts to five decimals, since a solver that comes back to 40 may say 39.99999999.
    fn add(&mut self, value: &Value) {
        match value {
            Value::Null => self.bytes(b"n"),
            Value::Bool(b) => self.bytes(if *b { b"t" } else { b"f" }),
            Value::Number(n) => match n.as_f64().filter(|x| x.abs() < 1e12) {
                Some(x) => {
                    self.bytes(b"#");
                    self.bytes(&((x * 1e5).round() as i64).to_le_bytes());
                }
                None => self.bytes(n.to_string().as_bytes()),
            },
            Value::String(s) => {
                self.bytes(b"\"");
                self.bytes(s.as_bytes());
                self.bytes(&[0]);
            }
            Value::Array(all) => {
                self.bytes(b"[");
                all.iter().for_each(|x| self.add(x));
                self.bytes(b"]");
            }
            Value::Object(all) => {
                self.bytes(b"{");
                for (key, x) in all.iter().filter(|(key, _)| !BESIDE.contains(&key.as_str())) {
                    self.bytes(key.as_bytes());
                    self.bytes(b":");
                    self.add(x);
                }
                self.bytes(b"}");
            }
        }
    }
}

// ---- how the step begins ----------------------------------------------------------------------

fn design(ask: &mut dyn FnMut(&str, &Value) -> Reply) -> Reply {
    ask("document.inspect", &json!({"measure": false, "bodies": true, "timeline": "summary"}))
}

/// What even the short look after a change can tell: the open sketch, the end mark in History, which moves with every
/// step made, and how many curves each sketch has. Works on a slimmed reply, too.
pub fn light(inspect: &Value) -> Value {
    let sketches: Vec<Value> = items(&inspect["sketches"]).iter().map(|s| json!([s["id"], s["curves"]])).collect();
    json!({"open": inspect["active_sketch"], "marker": inspect["marker"], "sketches": sketches})
}

/// Which sketches and bodies show, as [what, on].
fn shown(inspect: &Value) -> Value {
    let on = |list: &Value, key: &str| -> Vec<Value> { items(list).iter().map(|x| json!([x[key], x["visible"]])).collect() };
    let mut all = on(&inspect["sketches"], "id");
    all.extend(on(&inspect["bodies"], "name"));
    json!(all)
}

/// The parts of a sketch that can be put back: where its points are, how large its circles, what its sizes say.
fn sketch_kept(sketch: &Value) -> Value {
    let points: Vec<Value> = items(&sketch["points"]).iter().map(|p| json!([p["id"], p["at"]])).collect();
    let curves: Vec<Value> = items(&sketch["curves"]).iter().map(|c| json!([c["id"], if c["type"] == "circle" { c["radius"].clone() } else { Value::Null }])).collect();
    let rules: Vec<Value> = items(&sketch["constraints"]).iter().map(|k| json!([k["id"], k["param"], k["expression"]])).collect();
    json!({"points": points, "curves": curves, "constraints": rules})
}

/// `sketch_kept`, or for a sketch too large for that its ids alone, or nothing.
fn sketch_that_fits(sketch: &Value, most: usize) -> Value {
    let whole = sketch_kept(sketch);
    if whole.to_string().len() <= most {
        return whole;
    }
    let bare = |part: &str| -> Vec<Value> { ids(&sketch[part]).into_iter().map(|id| json!([id])).collect() };
    let few = json!({"points": bare("points"), "curves": bare("curves"), "constraints": bare("constraints")});
    if few.to_string().len() <= most { few } else { Value::Null }
}

/// The drawing that is open, by id.
fn open_drawing(list: &Value) -> Value {
    items(&list["drawings"]).iter().find(|d| d["open"] == true).map_or(Value::Null, |d| d["id"].clone())
}

/// The design as it is now: `sum` for all of it, and what `take_back` needs. `mass` also counts materials, for a step
/// about them. None for a design too large to read at every press.
pub fn remember(mass: bool, ask: &mut dyn FnMut(&str, &Value) -> Reply) -> Result<Option<Value>, PluginError> {
    let now = design(ask)?;
    let history = ids(&now["timeline"]);
    let sketches = ids(&now["sketches"]);
    if sketches.len() > MOST_SKETCHES {
        return Ok(None);
    }
    let shown = shown(&now);
    let mut sum = Sum::new();
    sum.add(&now["timeline"]);
    sum.add(&json!([now["active_sketch"], now["marker"], shown]));
    if !history.is_empty() {
        // Without the geometry of sketches, which it leaves out; that follows.
        sum.add(&ask("timeline.inspect", &json!({"features": "all"}))?["features"]);
    }
    let mut open = Value::Null;
    for id in &sketches {
        let sketch = ask("sketch.inspect", &json!({"sketch": id}))?;
        sum.add(&sketch);
        if *id == now["active_sketch"] {
            open = sketch_that_fits(&sketch, MOST);
        }
    }
    let mut made = Vec::new();
    let mut view = json!({"origin": now["hidden_origin"]});
    for list in &LISTS {
        let reply = ask(list.read, &list.params())?;
        // It is refused while no drawing is open.
        if list.read == "drawing.list" && items(&reply["drawings"]).iter().any(|d| d["open"] == true) {
            sum.add(&ask("drawing.inspect", &json!({}))?);
        }
        match list.read {
            "component.list" => {
                view["active"] = reply["active"].clone();
                view["path"] = reply["active_path"].clone();
            }
            "drawing.list" => view["drawing"] = open_drawing(&reply),
            "explode.list" => view["exploded"] = reply["shown"].clone(),
            _ => {}
        }
        sum.add(&reply);
        made.push(Value::Array(list.ids(&reply)));
    }
    for read in ["config.table", "sheet.rules"] {
        sum.add(&ask(read, &json!({}))?);
    }
    if mass {
        sum.add(&ask("assembly.mass_properties", &json!({}))?);
    }
    Ok(Some(json!({
        "sum": format!("{:016x}", sum.0),
        "light": light(&now),
        "ids": history,
        "shown": shown,
        "made": made,
        "view": view,
        "sketch": open,
    })))
}

// ---- going back -------------------------------------------------------------------------------

/// Makes the design what it was at `start`, exactly, and says true; or leaves it as it is and says false. False means
/// something older than the step is gone or was changed, and only the lesson can build that again.
pub fn start_over(start: &Value, mass: bool, ask: &mut dyn FnMut(&str, &Value) -> Reply) -> Result<bool, PluginError> {
    // Refused already here, nothing has changed yet.
    let Ok(now) = design(ask) else { return Ok(false) };
    if missing(start, &now) {
        return Ok(false);
    }
    let Ok(made) = ask("edit.checkpoint", &json!({"internal": true})) else { return Ok(false) };
    let checkpoint = &made["checkpoint"];
    // A refused command is an answer like any other: this way doesn't lead back.
    let back = take_back(start, ask).unwrap_or(false) && remember(mass, ask).is_ok_and(|now| now.is_some_and(|now| now["sum"] == start["sum"]));
    // `forget` only drops the checkpoint; without it, the design goes back to it.
    ask("edit.restore_checkpoint", &json!({"checkpoint": checkpoint, "forget": back}))?;
    Ok(back)
}

/// Whether a step that was in History at the start isn't there now.
fn missing(start: &Value, now: &Value) -> bool {
    let now = ids(&now["timeline"]);
    items(&start["ids"]).iter().any(|id| !now.contains(id))
}

fn take_back(start: &Value, ask: &mut dyn FnMut(&str, &Value) -> Reply) -> Result<bool, PluginError> {
    let old = items(&start["ids"]);
    let open = &start["light"]["open"];
    let mut now = design(ask)?;
    // Steps are deleted with no sketch open. The one that was open at the start stays open if it is all there is: an
    // empty one is thrown away when it is finished.
    if !now["active_sketch"].is_null() && (now["active_sketch"] != *open || !newer(&ids(&now["timeline"]), old).is_empty()) {
        ask("sketch.finish", &json!({}))?;
        now = design(ask)?;
    }
    if missing(start, &now) {
        return Ok(false);
    }
    // A view deleted while it shows would leave the parts apart.
    let exploded = &start["view"]["exploded"];
    if ask("explode.list", &json!({}))?["shown"] != *exploded {
        ask("explode.show", &json!({"view": exploded}))?;
    }
    let new = newer(&ids(&now["timeline"]), old);
    if !new.is_empty() {
        // A sketch takes the steps made from it along.
        ask("timeline.delete", &json!({"features": new}))?;
    }
    let mut parameters = None;
    for (list, old) in LISTS.iter().zip(items(&start["made"])) {
        // A size in the open sketch may use a new parameter, and as long as one does, it can't be deleted.
        if list.read == "parameters.list" {
            parameters = Some((list, items(old)));
            continue;
        }
        let Some(left) = unmake(list, items(old), ask)? else { return Ok(false) };
        match list.read {
            "component.list" => activate(&start["view"], &left, ask)?,
            "drawing.list" => turn_to_drawing(&start["view"]["drawing"], &left, ask)?,
            _ => {}
        }
    }
    let now = design(ask)?;
    if open.is_null() {
        let marker = &start["light"]["marker"];
        if now["marker"] != *marker {
            let end = marker.as_u64().is_none_or(|m| m as usize >= old.len());
            ask("timeline.roll_to", &json!({"position": if end { json!("end") } else { marker.clone() }}))?;
        }
    } else {
        if now["active_sketch"] != *open {
            ask("sketch.edit", &json!({"sketch": open}))?;
        }
        if start["sketch"].is_object() && !mend(&start["sketch"], ask)? {
            return Ok(false);
        }
    }
    if let Some((list, old)) = parameters
        && unmake(list, old, ask)?.is_none()
    {
        return Ok(false);
    }
    show(start, ask)?;
    Ok(true)
}

/// Makes the component active that was: what the learner makes next goes into it.
fn activate(was: &Value, now: &Value, ask: &mut dyn FnMut(&str, &Value) -> Reply) -> Result<(), PluginError> {
    if was["active"] == now["active"] && was["path"] == now["active_path"] {
        return Ok(());
    }
    let mut params = json!({"component": was["active"]});
    // An empty path is left out.
    if let Some(last) = items(&was["path"]).last() {
        params["occurrence"] = last.clone();
        params["path"] = was["path"].clone();
    }
    ask("component.activate", &params).map(|_| ())
}

/// Opens the drawing that was open, or closes the one that is.
fn turn_to_drawing(was: &Value, list: &Value, ask: &mut dyn FnMut(&str, &Value) -> Reply) -> Result<(), PluginError> {
    if open_drawing(list) == *was {
        return Ok(());
    }
    let (command, params) = if was.is_null() { ("drawing.close", json!({})) } else { ("drawing.open", json!({"drawing": was, "reply": "short"})) };
    ask(command, &params).map(|_| ())
}

/// Deletes what is in `list` now and wasn't. One delete can take others along, so it is read again each time. The last
/// reply, with nothing new left in it; None when something can't be deleted.
fn unmake(list: &List, old: &[Value], ask: &mut dyn FnMut(&str, &Value) -> Reply) -> Result<Option<Value>, PluginError> {
    let mut last = Value::Null;
    loop {
        let now = ask(list.read, &list.params())?;
        let Some(new) = list.next_new(&now, old) else { return Ok(Some(now)) };
        if new == last {
            return Ok(None);
        }
        ask(list.delete, &json!({(list.takes): new}))?;
        last = new;
    }
}

/// Puts the open sketch back: what is new goes, then the old sizes, then the old places.
fn mend(kept: &Value, ask: &mut dyn FnMut(&str, &Value) -> Reply) -> Result<bool, PluginError> {
    let old = |part: &str| -> Vec<Value> { items(&kept[part]).iter().map(|x| x[0].clone()).collect() };
    let mut now = ask("sketch.inspect", &json!({}))?;
    for part in ["curves", "constraints", "points"] {
        // One they deleted has no way back from here.
        if old(part).iter().any(|id| !ids(&now[part]).contains(id)) {
            return Ok(false);
        }
    }
    // A curve takes its points and rules along, so look again after each kind.
    for part in ["curves", "constraints", "points"] {
        let was = old(part);
        let mut new: Vec<Value> = Vec::new();
        for x in items(&now[part]).iter().filter(|x| !was.contains(&x["id"])) {
            // What came with a link, a text or a projected edge, goes with the link.
            let id = if x["link"].is_string() { &x["link"] } else { &x["id"] };
            if !new.contains(id) {
                new.push(id.clone());
            }
        }
        if !new.is_empty() {
            ask("sketch.delete", &json!({"entities": new}))?;
            now = ask("sketch.inspect", &json!({}))?;
        }
    }
    let changes = changed_sizes(kept, &now);
    if !changes.is_empty() {
        ask("parameters.change", &json!({"changes": changes}))?;
        now = ask("sketch.inspect", &json!({}))?;
    }
    for (circle, radius) in changed_circles(kept, &now) {
        // A free circle has no command for its size: give it one, and take that away again.
        let sized = ask("sketch.dimension", &json!({"entities": [circle], "type": "radius", "value": format!("{radius} mm")}))?;
        ask("sketch.delete", &json!({"entities": sized["created"]["dimensions"]}))?;
        now = ask("sketch.inspect", &json!({}))?;
    }
    let moves = moved_points(kept, &now);
    if !moves.is_empty() {
        ask("sketch.move_points", &json!({"moves": moves}))?;
    }
    Ok(true)
}

fn by_id<'a>(list: &'a Value, id: &Value) -> Option<&'a Value> {
    items(list).iter().find(|x| x["id"] == *id)
}

/// The sizes typed anew since, by the parameter behind each, with what they said.
fn changed_sizes(kept: &Value, now: &Value) -> serde_json::Map<String, Value> {
    items(&kept["constraints"])
        .iter()
        .filter(|k| k[2].is_string() && by_id(&now["constraints"], &k[0]).is_some_and(|n| n["expression"] != k[2]))
        .filter_map(|k| Some((k[1].as_str()?.to_string(), k[2].clone())))
        .collect()
}

fn far(a: &Value, b: &Value) -> bool {
    match (a.as_f64(), b.as_f64()) {
        (Some(a), Some(b)) => (a - b).abs() > 1e-6,
        _ => false,
    }
}

fn changed_circles(kept: &Value, now: &Value) -> Vec<(Value, f64)> {
    items(&kept["curves"])
        .iter()
        .filter(|c| by_id(&now["curves"], &c[0]).is_some_and(|n| n["type"] == "circle" && far(&n["radius"], &c[1])))
        .filter_map(|c| Some((c[0].clone(), c[1].as_f64()?)))
        .collect()
}

/// Every free point that isn't where it was, in one go: one by one, the first would pull the others along.
fn moved_points(kept: &Value, now: &Value) -> Vec<Value> {
    items(&kept["points"])
        .iter()
        .filter(|p| by_id(&now["points"], &p[0]).is_some_and(|n| n["fixed"] != true && (far(&n["at"][0], &p[1][0]) || far(&n["at"][1], &p[1][1]))))
        .map(|p| json!({"point": p[0], "to": p[1]}))
        .collect()
}

/// Shows and hides what was shown and hidden: an Extrude may hide the sketch it was made from.
fn show(start: &Value, ask: &mut dyn FnMut(&str, &Value) -> Reply) -> Result<(), PluginError> {
    let inspect = design(ask)?;
    let (was, now) = (&start["shown"], shown(&inspect));
    for on in [true, false] {
        let turn: Vec<Value> = items(was).iter().filter(|x| x[1] == on && items(&now).iter().any(|n| n[0] == x[0] && n[1] != x[1])).map(|x| x[0].clone()).collect();
        if !turn.is_empty() {
            ask("browser.visibility", &json!({"visible": on, "items": turn}))?;
        }
    }
    // Origin planes and axes, and planes made since, which may be gone. They aren't in the sum: no reason to stop.
    let (was, now) = (items(&start["view"]["origin"]), items(&inspect["hidden_origin"]));
    for (on, turn) in [(true, newer(now, was)), (false, newer(was, now))] {
        for item in turn {
            let _ = ask("browser.visibility", &json!({"visible": on, "items": [item]}));
        }
    }
    Ok(())
}

// ---- the words --------------------------------------------------------------------------------

/// A line that sends the learner to the Undo arrow for a whole try, for a page that has the button. One step to undo,
/// or one Undo too many, stays as it is: starting over would cost them good work.
pub fn worded(line: &str) -> String {
    const CLICK: &str = "Click the Undo arrow at the top";
    let Some((before, rest)) = line.split_once(CLICK) else { return line.into() };
    let after = match rest.strip_prefix(" until ") {
        Some(until) => until.split_once(" gone").map(|(_, after)| after),
        None => Some(rest).filter(|r| [", then make it again", ", then do the step again"].iter().any(|s| r.starts_with(s))),
    };
    after.map_or_else(|| line.into(), |after| format!("{before}Press Start over{after}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// As much of SolidCraft as `again` talks to: steps in History, one kind of sketch, and parameters.
    #[derive(Clone)]
    struct Fake {
        steps: Vec<(u64, &'static str, String)>,
        /// Each sketch's points, circles and sizes: (id, x), (id, radius), (id, parameter, expression).
        points: Vec<(u64, &'static str, f64)>,
        circles: Vec<(u64, &'static str, f64)>,
        sizes: Vec<(u64, &'static str, &'static str, String)>,
        hidden: Vec<u64>,
        params: Vec<&'static str>,
        /// Parameters whose expression uses another one: (user, used).
        uses: Vec<(&'static str, &'static str)>,
        /// The active component, and the placement it is worked on through.
        active: (u64, Vec<u64>),
        views: Vec<u64>,
        /// The view that holds the parts apart; they stay so when it is deleted.
        apart: Option<u64>,
        drawings: Vec<&'static str>,
        drawing: Option<&'static str>,
        origin: Vec<&'static str>,
        open: Option<u64>,
        marker: Option<usize>,
        kept: Option<Box<Fake>>,
        /// Circles can't be given a size here.
        stubborn: bool,
        ran: Vec<String>,
    }

    impl Fake {
        fn new() -> Fake {
            Fake {
                steps: vec![(1, "Sketch", "Sketch1".into())],
                points: vec![(1, "p1", 0.0), (1, "p2", 40.0)],
                circles: vec![(1, "c1", 5.0)],
                sizes: vec![(1, "k1", "d1", "40 mm".into())],
                hidden: vec![],
                params: vec!["wall"],
                uses: vec![],
                active: (0, vec![]),
                views: vec![4],
                apart: None,
                drawings: vec!["da"],
                drawing: None,
                origin: vec!["XZ"],
                open: Some(1),
                marker: None,
                kept: None,
                stubborn: false,
                ran: vec![],
            }
        }

        fn sketch(&self, id: u64) -> Value {
            let points: Vec<Value> = self.points.iter().filter(|p| p.0 == id).map(|p| json!({"id": p.1, "at": [p.2, 0], "fixed": false})).collect();
            let curves: Vec<Value> = self.circles.iter().filter(|c| c.0 == id).map(|c| json!({"id": c.1, "type": "circle", "radius": c.2, "link": null})).collect();
            let rules: Vec<Value> = self.sizes.iter().filter(|k| k.0 == id).map(|k| json!({"id": k.1, "param": k.2, "expression": k.3})).collect();
            json!({"id": id, "points": points, "curves": curves, "constraints": rules, "visible": !self.hidden.contains(&id)})
        }

        /// What uses a parameter: others, and sizes that name it.
        fn users(&self, name: &str) -> Vec<&'static str> {
            let others = self.uses.iter().filter(|u| u.1 == name && self.params.contains(&u.0)).map(|u| u.0);
            others.chain(self.sizes.iter().filter(|k| k.3.contains(name)).map(|k| k.2)).collect()
        }

        fn answer(&mut self, command: &str, p: &Value) -> Reply {
            let sketch = p["sketch"].as_u64().or(self.open);
            let refused = || PluginError::InvalidInput(crate::FieldFailure { field: command.into(), reason: "refused".into() });
            if !command.ends_with(".list") && !command.ends_with("inspect") && !["config.table", "sheet.rules"].contains(&command) {
                self.ran.push(command.into());
            }
            Ok(match command {
                "document.inspect" => json!({
                    "revision": self.ran.len(),
                    "active_sketch": self.open,
                    "marker": self.marker.unwrap_or(self.steps.len()),
                    "timeline": self.steps.iter().map(|s| json!({"id": s.0, "type": s.1, "name": s.2})).collect::<Vec<_>>(),
                    "sketches": self.steps.iter().filter(|s| s.1 == "Sketch").map(|s| json!({"id": s.0, "curves": self.circles.iter().filter(|c| c.0 == s.0).count(), "visible": !self.hidden.contains(&s.0)})).collect::<Vec<_>>(),
                    "bodies": [],
                    "hidden_origin": self.origin}),
                "timeline.inspect" => json!({"revision": self.ran.len(), "features": self.steps.iter().map(|s| json!({"id": s.0, "name": s.2})).collect::<Vec<_>>()}),
                "sketch.inspect" => self.sketch(sketch.ok_or_else(refused)?),
                "parameters.list" => json!({"parameters": self.params.iter().map(|n| json!({"name": n, "used_by": self.users(n)})).collect::<Vec<_>>()}),
                "component.list" => json!({"active": self.active.0, "active_path": self.active.1, "components": [{"id": 0}, {"id": 8}], "pending_moves": self.apart}),
                "component.activate" => {
                    let path: Vec<u64> = items(&p["path"]).iter().filter_map(Value::as_u64).collect();
                    // An occurrence and a path go together, and an empty path is refused.
                    if p.get("path").is_some() && (path.is_empty() || p["occurrence"].as_u64() != path.last().copied()) {
                        return Err(refused());
                    }
                    self.active = (p["component"].as_u64().ok_or_else(refused)?, path);
                    json!({})
                }
                "explode.list" => json!({"views": self.views.iter().map(|v| json!({"id": v})).collect::<Vec<_>>(), "shown": self.apart.filter(|v| self.views.contains(v))}),
                "explode.show" => {
                    self.apart = p["view"].as_u64();
                    json!({})
                }
                "explode.delete" => {
                    self.views.retain(|v| p["view"] != *v);
                    json!({})
                }
                "drawing.list" => json!({"drawings": self.drawings.iter().map(|d| json!({"id": d, "open": self.drawing == Some(*d)})).collect::<Vec<_>>()}),
                "drawing.open" => {
                    self.drawing = Some(self.drawings.iter().find(|d| p["drawing"] == **d).copied().ok_or_else(refused)?);
                    json!({})
                }
                "drawing.close" => {
                    self.drawing = None;
                    json!({})
                }
                "drawing.delete" => {
                    self.drawings.retain(|d| p["drawing"] != *d);
                    self.drawing = self.drawing.filter(|d| self.drawings.contains(d));
                    json!({})
                }
                "sketch.finish" => {
                    let id = self.open.take().ok_or_else(refused)?;
                    if !self.circles.iter().any(|c| c.0 == id) {
                        self.steps.retain(|s| s.0 != id);
                    }
                    json!({})
                }
                "sketch.edit" => {
                    self.open = sketch;
                    json!({})
                }
                "timeline.delete" => {
                    self.steps.retain(|s| !items(&p["features"]).contains(&json!(s.0)));
                    json!({})
                }
                "timeline.roll_to" => {
                    self.marker = p["position"].as_u64().map(|m| m as usize);
                    json!({})
                }
                "parameters.delete" if !self.users(p["name"].as_str().unwrap_or_default()).is_empty() => return Err(refused()),
                "parameters.delete" => {
                    self.params.retain(|n| p["name"] != *n);
                    json!({})
                }
                "parameters.change" => {
                    for size in &mut self.sizes {
                        if let Some(to) = p["changes"][size.2].as_str() {
                            size.3 = to.into();
                        }
                    }
                    json!({})
                }
                "sketch.delete" => {
                    let gone = |id: &str| items(&p["entities"]).contains(&json!(id));
                    self.points.retain(|x| !gone(x.1));
                    self.circles.retain(|x| !gone(x.1));
                    self.sizes.retain(|x| !gone(x.1));
                    json!({})
                }
                "sketch.dimension" if self.stubborn => return Err(refused()),
                "sketch.dimension" => {
                    let size = p["value"].as_str().and_then(|v| v.strip_suffix(" mm")?.parse().ok()).ok_or_else(refused)?;
                    self.circles.iter_mut().filter(|c| p["entities"][0] == c.1).for_each(|c| c.2 = size);
                    json!({"created": {"dimensions": ["k9"]}})
                }
                "sketch.move_points" => {
                    for m in items(&p["moves"]) {
                        self.points.iter_mut().filter(|x| m["point"] == x.1).for_each(|x| x.2 = m["to"][0].as_f64().unwrap());
                    }
                    json!({})
                }
                "browser.visibility" if p["items"][0].is_string() => {
                    let item = ["XY", "XZ", "Plane1"].into_iter().find(|n| p["items"][0] == *n).filter(|n| *n != "Plane1").ok_or_else(refused)?;
                    self.origin.retain(|n| *n != item);
                    if p["visible"] == false {
                        self.origin.push(item);
                    }
                    json!({})
                }
                "browser.visibility" => {
                    for id in items(&p["items"]).iter().filter_map(Value::as_u64) {
                        self.hidden.retain(|h| *h != id);
                        if p["visible"] == false {
                            self.hidden.push(id);
                        }
                    }
                    json!({})
                }
                "edit.checkpoint" => {
                    self.kept = Some(Box::new(self.clone()));
                    json!({"checkpoint": 7})
                }
                "edit.restore_checkpoint" => {
                    assert_eq!(p["checkpoint"], 7);
                    let kept = self.kept.take().expect("a checkpoint");
                    if p["forget"] != true {
                        let ran = std::mem::take(&mut self.ran);
                        *self = *kept;
                        self.ran = ran;
                    }
                    json!({})
                }
                _ => json!({}),
            })
        }

        fn start(&mut self) -> Value {
            remember(false, &mut |c, p| self.answer(c, p)).ok().flatten().expect("small enough")
        }

        fn over(&mut self, start: &Value) -> bool {
            start_over(start, false, &mut |c, p| self.answer(c, p)).ok().expect("no command ends the run")
        }
    }

    /// Plays `slip` on a design whose step began in an open sketch, and starts over.
    fn after(slip: impl FnOnce(&mut Fake)) -> (bool, bool, Fake) {
        let mut app = Fake::new();
        let start = app.start();
        slip(&mut app);
        let wrong = app.start()["sum"].clone();
        let back = app.over(&start);
        let sum = app.start()["sum"].clone();
        // Either the start again, or exactly what they had.
        assert_eq!(sum, if back { start["sum"].clone() } else { wrong.clone() });
        (back, wrong != start["sum"], app)
    }

    #[test]
    fn nothing_done_is_nothing_to_take_back() {
        let (back, differs, app) = after(|_| {});
        assert!(back && !differs);
        assert_eq!(app.ran, ["edit.checkpoint", "edit.restore_checkpoint"]);
    }

    #[test]
    fn two_tries_go_and_the_sketch_is_open_again() {
        let (back, differs, app) = after(|app| {
            app.open = None;
            app.steps.push((2, "ExtrudeFeature", "Extrude1".into()));
            app.steps.push((3, "ExtrudeFeature", "Extrude2".into()));
            app.hidden.push(1);
        });
        assert!(back && differs);
        assert_eq!((app.steps.len(), app.open, app.hidden.len()), (1, Some(1), 0));
    }

    #[test]
    fn a_sketch_begun_on_another_sheet_goes() {
        let mut app = Fake::new();
        app.open = None;
        let start = app.start();
        app.steps.push((2, "Sketch", "Sketch2".into()));
        app.open = Some(2);
        // Empty, it goes when it is finished, and there is nothing to delete.
        assert!(app.over(&start) && app.open.is_none());
        assert!(!app.ran.contains(&"timeline.delete".to_string()));
        app.steps.push((3, "Sketch", "Sketch3".into()));
        app.circles.push((3, "c1", 9.0));
        app.open = Some(3);
        assert!(app.over(&start) && app.open.is_none());
        assert_eq!(app.steps.len(), 1);
    }

    #[test]
    fn an_open_sketch_gets_its_places_and_sizes_back() {
        let (back, _, app) = after(|app| {
            app.points[1].2 = 400.0;
            app.points.push((1, "p3", 7.0));
            app.circles[0].2 = 50.0;
            app.circles.push((1, "c2", 3.0));
            app.sizes[0].3 = "400 mm".into();
            app.sizes.push((1, "k2", "d2", "9 mm".into()));
        });
        assert!(back);
        assert_eq!((app.points.len(), app.circles.len(), app.sizes.len()), (2, 1, 1));
        assert_eq!((app.points[1].2, app.circles[0].2, app.sizes[0].3.as_str()), (40.0, 5.0, "40 mm"));
        assert!(!app.ran.contains(&"sketch.finish".to_string()));
    }

    #[test]
    fn a_change_to_something_older_is_left_alone() {
        // Renamed, a curve erased, the sketch itself gone: all of them need the lesson to build it again.
        assert!(!after(|app| app.steps[0].2 = "My sketch".into()).0);
        assert!(!after(|app| app.circles.clear()).0);
        let (back, _, app) = after(|app| {
            app.steps.clear();
            app.open = None;
        });
        assert!(!back && app.ran.is_empty(), "not even tried");
    }

    #[test]
    fn a_way_back_that_fails_changes_nothing() {
        let (back, _, app) = after(|app| {
            app.stubborn = true;
            app.circles[0].2 = 50.0;
            app.circles.push((1, "c2", 3.0));
        });
        assert!(!back);
        assert_eq!(app.circles.len(), 2, "their try is still there");
    }

    /// The press may run out of calls anywhere on the way.
    #[test]
    fn stopped_at_any_call_it_leaves_all_or_nothing() {
        let mut app = Fake::new();
        let start = app.start();
        app.open = None;
        app.steps.push((2, "ExtrudeFeature", "Extrude1".into()));
        app.params.push("extra");
        let theirs = app.start()["sum"].clone();
        let mut enough = 0;
        for most in 0..60 {
            let (mut app, mut calls) = (app.clone(), 0);
            let back = start_over(&start, false, &mut |c, p| {
                calls += 1;
                if calls > most && c != "edit.restore_checkpoint" {
                    return Err(PluginError::InvalidInput(crate::FieldFailure { field: c.into(), reason: "no more calls".into() }));
                }
                app.answer(c, p)
            });
            let back = back.ok().expect("no error for the learner");
            assert_eq!(app.start()["sum"], if back { start["sum"].clone() } else { theirs.clone() }, "after {most} calls");
            enough += usize::from(back);
        }
        assert!(enough > 0 && enough < 60, "{enough}");
    }

    #[test]
    fn a_design_with_very_many_sketches_is_not_read() {
        let mut app = Fake::new();
        for id in 2..=MOST_SKETCHES as u64 {
            app.steps.push((id, "Sketch", format!("Sketch{id}")));
        }
        let read = |app: &mut Fake| {
            let mut calls = 0;
            let start = remember(false, &mut |c, p| {
                calls += 1;
                app.answer(c, p)
            });
            (start.ok().flatten().is_some(), calls)
        };
        let (known, calls) = read(&mut app);
        assert!(known && calls <= MOST_SKETCHES + 11, "{calls}");
        app.steps.push((99, "Sketch", "Sketch99".into()));
        assert_eq!(read(&mut app), (false, 1));
    }

    #[test]
    fn the_end_mark_and_parameters_go_back() {
        let mut app = Fake::new();
        app.open = None;
        app.steps.push((2, "ExtrudeFeature", "Extrude1".into()));
        let start = app.start();
        app.marker = Some(1);
        app.params.push("extra");
        assert!(app.over(&start));
        assert_eq!((app.marker, app.params.len()), (None, 1));
    }

    #[test]
    fn a_parameter_goes_after_what_uses_it() {
        // One size in the open sketch uses it, and an old size was changed to use it.
        let (back, _, app) = after(|app| {
            app.params.push("gap");
            app.sizes.push((1, "k2", "d2", "gap * 2".into()));
            app.sizes[0].3 = "gap + 1 mm".into();
        });
        assert!(back);
        assert_eq!((app.params, app.sizes.len(), app.sizes[0].3.as_str()), (vec!["wall"], 1, "40 mm"));
        // Two new ones, one made of the other, whichever way round the list has them.
        for new in [["gap", "gap_wide"], ["gap_wide", "gap"]] {
            let (back, _, app) = after(|app| {
                app.params.extend(new);
                app.uses.push(("gap_wide", "gap"));
            });
            assert!(back, "{new:?}");
            assert_eq!(app.params, ["wall"]);
        }
        // Used by something older that isn't in the open sketch, it stays, and we ask.
        assert!(
            !after(|app| {
                app.params.push("gap");
                app.uses.push(("wall", "gap"));
            })
            .0
        );
    }

    #[test]
    fn a_very_large_sketch_still_loses_what_is_new() {
        let mut app = Fake::new();
        for n in 0..700 {
            app.points.push((1, Box::leak(format!("q{n}").into_boxed_str()), f64::from(n)));
        }
        let start = app.start();
        assert_eq!(start["sketch"]["points"][5], json!(["q3"]), "only its id");
        assert!(start["sketch"].to_string().len() <= MOST);
        app.circles.push((1, "c2", 3.0));
        assert!(app.over(&start));
        assert_eq!(app.circles.len(), 1);
        // A place isn't kept, so it can't be put back; that is found out, and theirs stays.
        app.points[9].2 = -50.0;
        assert!(!app.over(&start));
        assert_eq!(app.points[9].2, -50.0);
        assert_eq!(sketch_that_fits(&app.sketch(1), 100), Value::Null);
    }

    #[test]
    fn what_was_open_and_active_is_so_again() {
        let (back, differs, app) = after(|app| {
            app.active = (8, vec![81]);
            app.drawings.push("db");
            app.drawing = Some("db");
            app.views.push(5);
            app.apart = Some(5);
        });
        assert!(back && differs);
        assert_eq!((app.active, app.drawings, app.drawing), ((0, vec![]), vec!["da"], None));
        assert_eq!((app.views, app.apart), (vec![4], None), "and no parts left apart");

        let mut app = Fake::new();
        (app.active, app.drawing, app.apart) = ((8, vec![80, 81]), Some("da"), Some(4));
        let start = app.start();
        (app.active, app.drawing, app.apart) = ((0, vec![]), None, None);
        assert!(app.over(&start));
        assert_eq!((app.active, app.drawing, app.apart), ((8, vec![80, 81]), Some("da"), Some(4)));
    }

    #[test]
    fn origin_planes_hide_and_show_as_before() {
        // A plane that is gone by now can't be shown, and that stops nothing.
        let (back, _, app) = after(|app| app.origin = vec!["XY", "Plane1"]);
        assert!(back);
        assert_eq!(app.origin, ["Plane1", "XZ"]);
    }

    /// The press may run out of calls anywhere on the way.
    #[test]
    fn stopped_at_any_call_it_leaves_all_or_nothing() {
        let mut app = Fake::new();
        let start = app.start();
        app.open = None;
        app.steps.push((2, "ExtrudeFeature", "Extrude1".into()));
        app.params.push("extra");
        let theirs = app.start()["sum"].clone();
        let mut enough = 0;
        for most in 0..60 {
            let (mut app, mut calls) = (app.clone(), 0);
            let back = start_over(&start, false, &mut |c, p| {
                calls += 1;
                if calls > most && c != "edit.restore_checkpoint" {
                    return Err(PluginError::InvalidInput(crate::FieldFailure { field: c.into(), reason: "no more calls".into() }));
                }
                app.answer(c, p)
            });
            let back = back.ok().expect("no error for the learner");
            assert_eq!(app.start()["sum"], if back { start["sum"].clone() } else { theirs.clone() }, "after {most} calls");
            enough += usize::from(back);
        }
        assert!(enough > 0 && enough < 60, "{enough}");
    }

    #[test]
    fn a_design_with_very_many_sketches_is_not_read() {
        let mut app = Fake::new();
        for id in 2..=MOST_SKETCHES as u64 {
            app.steps.push((id, "Sketch", format!("Sketch{id}")));
        }
        let read = |app: &mut Fake| {
            let mut calls = 0;
            let start = remember(false, &mut |c, p| {
                calls += 1;
                app.answer(c, p)
            });
            (start.ok().flatten().is_some(), calls)
        };
        let (known, calls) = read(&mut app);
        assert!(known && calls <= MOST_SKETCHES + 11, "{calls}");
        app.steps.push((99, "Sketch", "Sketch99".into()));
        assert_eq!(read(&mut app), (false, 1));
    }

    #[test]
    fn a_number_that_comes_back_almost_is_the_same_number() {
        let sum = |v: Value| {
            let mut s = Sum::new();
            s.add(&v);
            s.0
        };
        assert_eq!(sum(json!({"at": [39.999999999, 0]})), sum(json!({"at": [40, -0.0]})));
        assert_ne!(sum(json!({"at": [39.999, 0]})), sum(json!({"at": [40, 0]})));
        assert_eq!(sum(json!({"revision": 4, "id": 1})), sum(json!({"revision": 9, "id": 1})));
        assert_ne!(sum(json!(["a", "b"])), sum(json!(["ab"])));
    }

    #[test]
    fn a_whole_try_is_started_over_and_one_step_is_undone() {
        assert_eq!(worded("Not quite. Click the Undo arrow at the top until your try is gone, then pick again."), "Not quite. Press Start over, then pick again.");
        assert_eq!(worded("Click the Undo arrow at the top until the sketch is gone. Press the little house."), "Press Start over. Press the little house.");
        assert_eq!(worded("Click the Undo arrow at the top until your tries are gone, then go on."), "Press Start over, then go on.");
        assert_eq!(worded("Click the Undo arrow at the top, then do the step again."), "Press Start over, then do the step again.");
        for same in ["Click the Undo arrow at the top, then press Next.", "That was one Undo too many.", "Your turn."] {
            assert_eq!(worded(same), same);
        }
    }
}
