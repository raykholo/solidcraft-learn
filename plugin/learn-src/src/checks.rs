//! A lesson step's `check` (schema/lesson.schema.json#/$defs/check) against the live design.
//! Shared cases in test/check-cases.json cover parity with presenter/lib/checks.mjs.

use serde_json::Value;

/// What a check needs read from the design, so a run reads no more than that.
#[derive(Default, Clone)]
pub struct Needs {
    pub timeline: bool,
    pub bodies: bool,
    pub sketches: bool,
    /// Some sketch check looks at every sketch, not only the one being edited.
    pub every_sketch: bool,
    /// Where the curves begin and end.
    pub places: bool,
    /// Which way the sketch lies.
    pub plane: bool,
    /// The sketch's constraints and dimensions.
    pub constraints: bool,
    /// The closed shapes in the sketch.
    pub profiles: bool,
    pub parameters: bool,
    /// `config.table`: the rows of the configuration table and which one is active.
    pub config: bool,
    pub holes: bool,
    pub assembly: bool,
    /// `assembly.mass_properties`: each body's material and mass.
    pub mass: bool,
    /// `drawing.list`, then `drawing.inspect` when a drawing is open.
    pub drawing: bool,
    /// `drawing.view.inspect` for each base view: which views have saved breaks.
    pub breaks: bool,
    /// `assembly.bom`: which part each row of a parts list is.
    pub bom: bool,
    /// `drawing.dimension.inspect` for each dimension: what it says.
    pub sizes: bool,
    /// `drawing.scene` of each sheet: where a view was cut, or a detail taken.
    pub marks: bool,
    /// `inspect.interference`: which bodies overlap.
    pub interference: bool,
    pub explode: bool,
    /// `timeline.inspect` of the newest feature of each of these types: what its dialog says.
    pub definitions: Vec<String>,
    /// `sheet.rules`: the sheet metal rules and their values.
    pub sheet_rules: bool,
    /// `view.camera`: where the window looks from.
    pub camera: bool,
    /// Whether `view.camera` is asked if the design is in its file as it stands.
    pub saved: bool,
}

/// Whether a read entry can judge the check: the host counts the commands the others need as edits.
pub fn readable(check: &Value) -> bool {
    let n = needs(check);
    check.is_object() && !(n.config || n.mass || n.drawing || n.breaks || n.interference || n.explode || n.sheet_rules)
}

pub fn needs(check: &Value) -> Needs {
    let mut n = Needs::default();
    walk(check, &mut n);
    n
}

/// Whether the check judges the design, and not only what the view shows.
pub fn reads_design(check: &Value) -> bool {
    if let Some(parts) = check["all"].as_array().or(check["any"].as_array()) {
        return parts.iter().any(reads_design);
    }
    check.is_object() && !check["kind"].as_str().is_some_and(|k| k.starts_with("camera"))
}

/// Whether the check compares with how things stood when the step began (`from`).
pub fn measures_from_start(check: &Value) -> bool {
    matches!(check["kind"].as_str(), Some("camera_moved" | "sketch_moved"))
}

/// Whether the check asks for something no edit shows: a saved design has the same token.
pub fn needs_a_fresh_look(check: &Value) -> bool {
    needs(check).camera || needs(check).saved
}

/// Every end and center in the open sketch, for `sketch_moved`.
pub fn sketch_points(snap: &Snapshot) -> Value {
    let open = snap.sketches.iter().find(|s| s["id"] == snap.inspect["active_sketch"]);
    let curves = open.and_then(|s| s["curves"].as_array()).map(Vec::as_slice).unwrap_or(&[]);
    curves.iter().flat_map(|c| ["start_at", "end_at", "center_at"].map(|k| c[k].clone())).filter(Value::is_array).collect()
}

/// The part of a check that still holds when the design is saved and opened again: not whether a sketch
/// is open, nor what the view shows, nor what changed since the step began. None when nothing is left.
pub fn lasting(check: &Value) -> Option<Value> {
    if let Some(parts) = check["all"].as_array() {
        let left: Vec<Value> = parts.iter().filter_map(lasting).collect();
        return (!left.is_empty()).then(|| serde_json::json!({"all": left}));
    }
    if let Some(parts) = check["any"].as_array() {
        // An alternative that proves nothing makes the whole choice prove nothing.
        let left: Vec<Value> = parts.iter().map(lasting).collect::<Option<_>>()?;
        return (!left.is_empty()).then(|| serde_json::json!({"any": left}));
    }
    match check["kind"].as_str()? {
        "camera_view" | "camera_moved" | "sketch_moved" | "sketch_open" | "interference" => None,
        _ => {
            let mut kept = check.clone();
            if let Some(m) = kept.as_object_mut() {
                m.remove("active");
                m.remove("volume_change");
                m.remove("volume_by");
            }
            Some(kept)
        }
    }
}

/// Whether passing the check takes something the learner made: an empty sketch, or one on some plane,
/// is in many designs.
pub fn tells_of_work(check: &Value) -> bool {
    if let Some(parts) = check["all"].as_array() {
        return parts.iter().any(tells_of_work);
    }
    if let Some(parts) = check["any"].as_array() {
        return parts.iter().all(tells_of_work);
    }
    match check["kind"].as_str() {
        Some("sketch") => {
            let some = |k: &str| ["min", "equals"].iter().any(|n| check[k][*n].as_f64().is_some_and(|v| v >= 1.0));
            ["lines", "circles", "arcs", "curves", "profiles", "dimensions", "loose_ends"].iter().any(|k| some(k)) || check["sizes"].is_array() || check["size_on"].is_object()
        }
        Some("feature") => check["type"] != "Sketch",
        Some("sketch_open") => check["open"] == false,
        kind => kind.is_some(),
    }
}

/// Whether the step only starts a sketch: one has to be open in the right place, with nothing drawn yet.
pub fn starts_sketch(check: &Value) -> bool {
    let parts = check["all"].as_array().map_or_else(|| std::slice::from_ref(check), Vec::as_slice);
    !tells_of_work(check) && parts.iter().any(|c| c["kind"] == "sketch" && c["active"] == true)
}

/// Whether the check says anything about a sketch, open or finished.
fn asks_for_sketch(check: &Value) -> bool {
    ["all", "any"].iter().any(|k| check[*k].as_array().is_some_and(|a| a.iter().any(asks_for_sketch))) || matches!(check["kind"].as_str(), Some("sketch" | "sketch_open" | "sketch_moved"))
}

/// Whether the learner has a sketch open in a step that is about the solid. While a sketch is
/// being edited the design has no later steps and no bodies, so what the check finds missing then
/// ("exactly 1 body") would only puzzle them: the sketch has to be finished first. A step about the view
/// can be done in the sketch, and the next step may need it open.
pub fn sketch_in_the_way(check: &Value, inspect: &Value) -> bool {
    !inspect["active_sketch"].is_null() && inspect["active_sketch"] != Value::Bool(false) && !asks_for_sketch(check) && reads_design(check)
}

fn walk(check: &Value, n: &mut Needs) {
    for key in ["all", "any"] {
        if let Some(parts) = check[key].as_array() {
            parts.iter().for_each(|c| walk(c, n));
        }
    }
    match check["kind"].as_str() {
        Some("feature") => {
            n.timeline = true;
            if ["inputs", "from", "about", "sits", "chosen"].iter().any(|k| !check[*k].is_null()) && let Some(ty) = check["type"].as_str() {
                n.definitions.push(ty.to_string());
            }
        }
        Some("camera_view" | "camera_moved") => n.camera = true,
        Some("saved") => n.saved = true,
        Some("bodies") => n.bodies = true,
        Some("parameters") => {
            n.parameters = true;
            n.config |= ["config_rows", "config_values", "active_config"].iter().any(|k| !check[*k].is_null());
        }
        Some("holes") => n.holes = true,
        Some("assembly") => n.assembly = true,
        Some("materials") => n.mass = true,
        Some("exploded_view") => { n.explode = true; n.assembly = true; },
        Some("drawing") => {
            n.drawing = true;
            n.breaks |= check["broken_views"].is_object();
            n.bom |= check["balloons_on"].is_object();
            n.sizes |= check["sizes"].is_array() || check["dimensions_in"].is_object();
            n.marks |= check["sections"].is_array() || check["details"].is_array();
        }
        Some("interference") => n.interference = true,
        Some("sheet_rule") => n.sheet_rules = true,
        Some("sketch_moved") => {
            n.sketches = true;
            n.places = true;
        }
        Some("sketch") => {
            n.sketches = true;
            n.places |= ["points", "center", "outline", "size_on", "loose_ends"].iter().any(|k| !check[*k].is_null()) || check["touches_part"] == true;
            n.plane |= ["plane", "center", "outline", "size_on", "tilt"].iter().any(|k| !check[*k].is_null()) || check["touches_part"] == true;
            n.constraints |= ["dimensions", "sizes", "size_on", "expressions", "angles", "constraints"].iter().any(|k| !check[*k].is_null());
            n.profiles |= ["profiles", "circle"].iter().any(|k| !check[*k].is_null());
            // A closed shape out of several lines: when it isn't closed, where they end tells why.
            let asked = |k: &str| check[k]["equals"].as_i64().or(check[k]["min"].as_i64()).unwrap_or(0);
            n.places |= asked("lines") + asked("arcs") >= 2 && asked("profiles") >= 1;
            n.bodies |= check["touches_part"] == true;
            if check["active"] != true && check["newest"] != true {
                n.every_sketch = true;
            }
        }
        _ => {}
    }
}

/// Whether the part this step began with is gone from sight: SolidCraft rolls the design back to a
/// step while that step's dialog is open, so a check on bodies finds none until OK is clicked.
///
/// With the steps read too, the end mark in History says it: it stands before the last of them. Lesson 7
/// moves that mark itself, and its checks ask where it is. A step about the view alone doesn't mind.
pub fn being_edited(check: &Value, snap: &Snapshot, base_volume: Option<f64>) -> bool {
    if !reads_design(check) {
        return false;
    }
    let steps = snap.inspect["timeline"].as_array().map_or(0, Vec::len) as u64;
    if snap.inspect["marker"].as_u64().is_some_and(|at| at < steps) && !asks_for_mark(check) {
        return true;
    }
    needs(check).bodies && base_volume.is_some_and(|v| v > 0.1) && snap.inspect["bodies"].as_array().is_some_and(|b| b.is_empty())
}

fn asks_for_mark(check: &Value) -> bool {
    !check["rolled_back"].is_null() || ["all", "any"].iter().any(|k| check[*k].as_array().is_some_and(|c| c.iter().any(asks_for_mark)))
}

/// Whether what is drawn in a sketch meets the part, both seen straight onto the sketch: their
/// outlines overlap, or lie against each other along more than a corner. Hidden inside it, it adds nothing.
fn touches_part(sk: &Value, bodies: &Value) -> bool {
    let (o, x, y) = (vec3(&sk["plane"]["origin"]), vec3(&sk["plane"]["x_dir"]), vec3(&sk["plane"]["y_dir"]));
    let drawn: Vec<[f64; 3]> = sk["curves"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|c| c["construction"] != true && c["link"].is_null())
        .flat_map(|c| ["start_at", "end_at"].map(|k| Some((c[k][0].as_f64()?, c[k][1].as_f64()?))))
        .flatten()
        .map(|(u, v)| [0, 1, 2].map(|i| o[i] + u * x[i] + v * y[i]))
        .collect();
    let across: Vec<usize> = (0..3).filter(|&i| x[i].abs().max(y[i].abs()) > 0.5).collect();
    !drawn.is_empty()
        && bodies.as_array().into_iter().flatten().any(|b| {
            let shared: Vec<f64> = across
                .iter()
                .map(|&i| {
                    let (lo, hi) = drawn.iter().fold((f64::MAX, f64::MIN), |(lo, hi), p| (lo.min(p[i]), hi.max(p[i])));
                    hi.min(b["bbox"]["max"][i].as_f64().unwrap_or(f64::MIN)) - lo.max(b["bbox"]["min"][i].as_f64().unwrap_or(f64::MAX))
                })
                .collect();
            let past = across.iter().any(|&i| drawn.iter().any(|p| b["bbox"]["max"][i].as_f64().is_some_and(|m| p[i] > m + 0.01) || b["bbox"]["min"][i].as_f64().is_some_and(|m| p[i] < m - 0.01)));
            past && shared.iter().all(|s| *s >= -0.01) && shared.iter().any(|s| *s > 0.01)
        })
}

/// The design as a check sees it: `document.inspect`'s reply and one `sketch.inspect` per sketch.
#[derive(Default)]
pub struct Snapshot {
    /// The window's camera, or null when not needed or not readable.
    pub camera: Value,
    pub inspect: Value,
    pub sketches: Vec<Value>,
    /// `timeline.inspect` replies, empty when not needed or not readable in this run.
    pub definitions: Vec<Value>,
    /// `sheet.rules`, or null when not needed or not readable in this run.
    pub sheet_rules: Value,
    /// `parameters.list` (user parameters) and `config.table` (short), or null when not needed.
    pub parameters: Value,
    /// `inspect.holes`, or null when not needed.
    pub holes: Value,
    pub config: Value,
    /// `component.list` and `joint.list`, or null when not needed.
    pub components: Value,
    pub joints: Value,
    /// `assembly.mass_properties`, or null when not needed.
    pub mass: Value,
    /// `drawing.inspect` of the open drawing, {} when none is open, or null when not needed or not readable in this run.
    pub drawing: Value,
    /// `inspect.interference`, or null when not needed.
    pub interference: Value,
    pub explode: Value,
}

/// Some(true) passes, Some(false) fails with what is missing, None can't be judged from a plugin
/// (the camera checks: a plugin can't read the view).
pub struct Verdict {
    pub ok: Option<bool>,
    pub missing: Vec<String>,
}

fn pass() -> Verdict {
    Verdict { ok: Some(true), missing: vec![] }
}
fn unknown() -> Verdict {
    Verdict { ok: None, missing: vec![] }
}
fn fail(missing: Vec<String>) -> Verdict {
    Verdict { ok: Some(false), missing }
}

fn count_ok(spec: &Value, n: i64) -> bool {
    if !spec.is_object() {
        return true;
    }
    if let Some(e) = spec["equals"].as_i64()
        && n != e
    {
        return false;
    }
    if let Some(m) = spec["min"].as_i64()
        && n < m
    {
        return false;
    }
    if let Some(m) = spec["max"].as_i64()
        && n > m
    {
        return false;
    }
    true
}

fn describe_count(spec: &Value) -> String {
    match (spec["equals"].as_i64(), spec["min"].as_i64(), spec["max"].as_i64()) {
        (Some(e), _, _) => format!("exactly {e}"),
        (None, Some(a), Some(b)) => format!("{a} to {b}"),
        (None, Some(a), None) => format!("at least {a}"),
        (None, None, Some(b)) => format!("at most {b}"),
        _ => String::new(),
    }
}

fn singular(noun: &str) -> &str {
    match noun {
        "degrees of freedom" => "degree of freedom",
        "lines" => "line",
        "circles" => "circle",
        "arcs" => "arc",
        "profiles" => "profile",
        "dimensions" => "dimension",
        "bodies" => "body",
        "loose ends" => "loose end",
        "overlapping pairs" => "overlapping pair",
        other => other,
    }
}

/// The number a count names, for "1 view" or "2 views".
fn counted(spec: &Value) -> i64 {
    spec["equals"].as_i64().or(spec["max"].as_i64()).or(spec["min"].as_i64()).unwrap_or(0)
}

/// An array's items, or none for anything else.
fn list(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or(&[])
}

/// The lesson's own sentence for what went wrong, else ours.
fn told(want: &Value, ours: impl FnOnce() -> String) -> String {
    want["say"].as_str().map_or_else(ours, str::to_string)
}

/// The names in the parts list of what a joint holds on one side ("a" or "b"): the copy placed there, and whatever
/// inside it is joined.
fn held_names<'a>(comps: &'a [Value], joint: &Value, side: &str) -> Vec<&'a str> {
    let inside = format!("{side}_inside");
    std::iter::once(&joint[side])
        .chain(list(&joint[inside.as_str()]))
        .filter_map(|id| {
            // 0 stands for the design itself.
            let component = if id.as_u64() == Some(0) {
                id
            } else {
                &comps.iter().flat_map(|c| list(&c["children"])).find(|o| &o["id"] == id)?["component"]
            };
            comps.iter().find(|c| &c["id"] == component)?["name"].as_str()
        })
        .collect()
}

/// Whether a joint's frame ({origin, z}) turns or slides along this line: parallel to it either way, and on it.
fn on_axis(frame: &Value, axis: &Value, tol: f64) -> bool {
    let along = axis["along"].as_str().unwrap_or_default();
    ["X", "Y", "Z"].iter().enumerate().all(|(k, name)| {
        *name == along
            || (frame["z"][k].as_f64().is_some_and(|z| z.abs() <= 0.01)
                && axis["through"][k].as_f64().is_none_or(|v| frame["origin"][k].as_f64().is_some_and(|o| (o - v).abs() <= tol)))
    })
}

type Rule<'a> = (String, Box<dyn Fn(&Value) -> bool + 'a>);

/// What a joint of the right type has wrong, as (message, test) in the order it is told; label: how it is called.
fn joint_rules<'a>(want: &'a Value, comps: &'a [Value], label: &str) -> Vec<Rule<'a>> {
    let tol = want["tolerance"].as_f64().unwrap_or(0.1);
    let frames = |j: &Value| ["frame_a", "frame_b"].iter().map(|k| j[*k].clone()).filter(|f| !f.is_null()).collect::<Vec<_>>();
    let mut rules: Vec<Rule<'a>> = Vec::new();
    if let (Some(one), Some(other)) = (want["parts"][0].as_str(), want["parts"][1].as_str()) {
        rules.push((
            format!("{label} between {one} and {other}"),
            Box::new(move |j: &Value| {
                let (a, b) = (held_names(comps, j, "a"), held_names(comps, j, "b"));
                (a.contains(&one) && b.contains(&other)) || (a.contains(&other) && b.contains(&one))
            }),
        ));
    }
    if let Some(first) = want["first"].as_str() {
        rules.push((format!("{label} with {first} picked first"), Box::new(move |j: &Value| held_names(comps, j, "a").contains(&first))));
    }
    if want["axis"].is_object() {
        rules.push((
            format!("{label} on the line the task names"),
            Box::new(move |j: &Value| {
                let known = frames(j);
                !known.is_empty() && known.iter().all(|f| on_axis(f, &want["axis"], tol))
            }),
        ));
    }
    if let Some(at) = want["at"].as_array() {
        rules.push((
            format!("{label} at the point the task names"),
            Box::new(move |j: &Value| {
                frames(j).iter().any(|f| at.iter().enumerate().all(|(k, v)| v.as_f64().is_none_or(|v| f["origin"][k].as_f64().is_some_and(|o| (o - v).abs() <= tol))))
            }),
        ));
    }
    rules
}

/// Which way a dimension runs on the sheet, from its first line with any length: across, up, or slanted. None when it
/// isn't drawn.
fn way_of(dimension: &Value) -> Option<&'static str> {
    list(&dimension["layout"]["dimension_lines"]).iter().find_map(|line| {
        let points = list(line);
        let (from, to) = (points.first()?, points.last()?);
        let dx = (to[0].as_f64()? - from[0].as_f64()?).abs();
        let dy = (to[1].as_f64()? - from[1].as_f64()?).abs();
        if dx + dy < 1e-6 {
            None
        } else if dy <= 0.02 * dx {
            Some("across")
        } else if dx <= 0.02 * dy {
            Some("up")
        } else {
            Some("slanted")
        }
    })
}

/// A number a dimension shows on the sheet.
struct Shown {
    value: f64,
    unit: &'static str,
    way: Option<&'static str>,
    label: String,
}

/// The numbers the dimensions of these views show, a chain's one by one. One typed over with other text shows none.
fn shown_sizes(views: &[&Value]) -> Vec<Shown> {
    let mut shown = Vec::new();
    for view in views {
        for d in list(&view["sizes"]) {
            let own = d["status"] == "overridden" && d["measured_text"].as_str().is_some_and(|m| !m.is_empty() && d["text"].as_str().is_some_and(|t| t.contains(m)));
            if d["status"] != "ok" && !own {
                continue;
            }
            let members = list(&d["members"]);
            let numbers = if members.is_empty() { std::slice::from_ref(d) } else { members };
            for m in numbers {
                let Some(value) = m["value"].as_f64() else { continue };
                let text = m["measured_text"].as_str().or(m["text"].as_str()).unwrap_or_default();
                let unit = if text.contains('°') { "deg" } else { "mm" };
                shown.push(Shown { value, unit, way: way_of(d), label: view["label"].as_str().unwrap_or_default().into() });
            }
        }
    }
    shown
}

/// Whether the dimensions of one of these views were not read.
fn sizes_unread(views: &[&Value]) -> bool {
    views.iter().any(|v| !list(&v["dimensions"]).is_empty() && !v["sizes"].is_array())
}

/// How many different sizes these are: the same number the same way again adds nothing.
fn different_sizes(shown: &[Shown]) -> i64 {
    let mut kept: Vec<&Shown> = Vec::new();
    for s in shown {
        if !kept.iter().any(|k| k.unit == s.unit && (k.value - s.value).abs() <= 0.01 && (k.way.is_none() || s.way.is_none() || k.way == s.way)) {
            kept.push(s);
        }
    }
    kept.len() as i64
}

/// The names a key gives, one alone or several in a list.
fn one_or_more(v: &Value) -> Vec<&str> {
    v.as_str().map_or_else(|| list(v).iter().filter_map(Value::as_str).collect(), |one| vec![one])
}

fn size_fits(want: &Value, s: &Shown) -> bool {
    want["value"].as_f64().is_some_and(|v| (s.value - v).abs() <= want["tolerance"].as_f64().unwrap_or(0.01))
        && s.unit == want["unit"].as_str().unwrap_or("mm")
        && want["way"].as_str().is_none_or(|w| s.way.is_none_or(|way| way == w))
        && (want["in"].is_null() || one_or_more(&want["in"]).contains(&s.label.as_str()))
}

/// Finds a dimension for wanted size `w`, moving an earlier one to another that fits it if that helps.
fn place_size(w: usize, wants: &[Value], shown: &[Shown], taken_by: &mut [Option<usize>], seen: &mut [bool]) -> bool {
    for i in 0..shown.len() {
        if seen[i] || !size_fits(&wants[w], &shown[i]) {
            continue;
        }
        seen[i] = true;
        if taken_by[i].is_none_or(|other| place_size(other, wants, shown, taken_by, seen)) {
            taken_by[i] = Some(w);
            return true;
        }
    }
    false
}

/// The wanted sizes no dimension is left for. Each takes a dimension of its own, and earlier ones go first.
fn sizes_without<'a>(wants: &'a [Value], shown: &[Shown]) -> Vec<&'a Value> {
    let mut taken_by: Vec<Option<usize>> = vec![None; shown.len()];
    (0..wants.len()).filter(|w| !place_size(*w, wants, shown, &mut taken_by, &mut vec![false; shown.len()])).map(|w| &wants[w]).collect()
}

fn size_miss(want: &Value) -> String {
    told(want, || {
        let way = match want["way"].as_str() {
            Some("across") => ", measured across",
            Some("up") => ", measured up and down",
            _ => "",
        };
        let place = if want["in"].is_null() { String::new() } else { format!(" in the view {}", one_or_more(&want["in"]).join(" or ")) };
        let unit = if want["unit"] == "deg" { "°" } else { " mm" };
        format!("a dimension that says {}{unit}{way}{place}", js_number(want["value"].as_f64().unwrap_or(0.0)))
    })
}

fn balloon_miss(who: &str, spec: &Value, n: i64) -> String {
    told(spec, || match (n, counted(spec)) {
        (0, 1) => format!("a balloon for {who}"),
        (_, asked) => format!("{who} with {} balloon{} (found {n})", describe_count(spec), if asked == 1 { "" } else { "s" }),
    })
}

/// The number a parts list or the bill of materials gives a row: text in the one, a number in the other.
fn row_item(row: &Value) -> String {
    row["item"].as_str().map_or_else(|| row["item"].to_string(), str::to_string)
}

/// The numbers of these rows, sorted, to tell whether two lists have the same ones.
fn row_numbers(rows: &[Value]) -> Vec<String> {
    let mut numbers: Vec<String> = rows.iter().map(row_item).collect();
    numbers.sort();
    numbers
}

/// How many balloons point at these rows, in the list where most do.
fn pointing(lists: &[&[Value]], items: &[String]) -> i64 {
    lists.iter().map(|rows| rows.iter().filter(|r| items.contains(&row_item(r))).map(|r| r["balloons"].as_i64().unwrap_or(0)).sum::<i64>()).max().unwrap_or(0)
}

/// What is wrong with a section or detail view: "" when nothing is, None when that can't be told, as of one that isn't
/// drawn.
fn view_miss(want: &Value, view: &Value, parent: &Value) -> Option<String> {
    let miss = mark_miss(want, view, parent)?;
    let drawn = view["status"].is_null() || view["status"] == "drawn";
    (drawn || !miss.is_empty()).then_some(miss)
}

/// The same from the mark the view leaves on the one it was made from: None when the mark can't be seen. `place` counts
/// in parts of that view, from its left and from its bottom.
fn mark_miss(want: &Value, view: &Value, parent: &Value) -> Option<String> {
    let of = want["of"].as_str().unwrap_or_default();
    if want["line"].is_null() && want["place"].is_null() && want["larger"].is_null() {
        return Some(String::new());
    }
    let mark = &view["mark"];
    let end = |of: &Value, end: &str, i: usize| of[end][i].as_f64();
    let across = end(mark, "max", 0)? - end(mark, "min", 0)?;
    let up = end(mark, "max", 1)? - end(mark, "min", 1)?;
    if want["line"] == "level" && !(up <= 0.01 * across) {
        return Some(format!("a cutting line that runs across the view {of}"));
    }
    if want["line"] == "upright" && !(across <= 0.01 * up) {
        return Some(format!("a cutting line that runs up and down the view {of}"));
    }
    let detail = view["kind"] == "detail";
    if want["place"].is_object() {
        let frame = &parent["box"];
        for (key, i) in [("right", 0), ("up", 1)] {
            let start = end(frame, "min", i)?;
            let size = end(frame, "max", i)? - start;
            let range = &want["place"][key];
            let (Some(min), Some(max)) = (range["min"].as_f64(), range["max"].as_f64()) else { continue };
            let part = |v: f64| (v - start) / size;
            // A cut is there with its whole line, a detail with the middle of its outline.
            let (from, to) = (end(mark, "min", i)?, end(mark, "max", i)?);
            let (low, high) = if detail { ((from + to) / 2.0, (from + to) / 2.0) } else { (from, to) };
            if !(part(low) >= min - 1e-6 && part(high) <= max + 1e-6) {
                let what = if detail { "detail's outline" } else { "cutting line" };
                return Some(format!("the {what} where the task puts it on the view {of}"));
            }
        }
    }
    if let Some(larger) = want["larger"].as_f64() {
        let times = (end(&view["box"], "max", 0)? - end(&view["box"], "min", 0)?) / across;
        if !(times >= larger - 0.01) {
            return Some(format!("a detail view at least {} times as large as the view {of}", js_number(larger)));
        }
    }
    Some(String::new())
}

fn count_phrase(spec: &Value, noun: &str) -> String {
    let n = spec["equals"].as_i64().or(spec["max"].as_i64()).or(spec["min"].as_i64()).unwrap_or(0);
    format!("{} {}", describe_count(spec), if n == 1 { singular(noun) } else { noun })
}

fn numbers(v: &Value) -> Vec<f64> {
    v.as_array().map(|c| c.iter().filter_map(Value::as_f64).collect()).unwrap_or_default()
}

/// Whether a body's bounding box has the corners an entry of `boxes` asks for.
fn box_fits(want: &Value, body: &Value, tol: f64) -> bool {
    ["min", "max"].iter().all(|k| {
        let corner = numbers(&want[*k]);
        corner.len() == 3 && corner.iter().enumerate().all(|(i, v)| body["bbox"][*k][i].as_f64().is_some_and(|x| (x - v).abs() <= tol))
    })
}

/// How far off something is, as short as it can be said: one decimal, or two when it is less than 1 mm.
pub fn about(mm: f64) -> String {
    let parts = if mm < 1.0 { 100.0 } else { 10.0 };
    js_number((mm * parts).round() / parts)
}

/// The sides of a body, in the order they are told: which corner and axis each is, and its two ways to be off.
const SIDES: [(&str, &str, usize, [&str; 2]); 6] = [
    ("left side", "min", 0, ["far left", "far right"]),
    ("right side", "max", 0, ["far left", "far right"]),
    ("front", "min", 1, ["far forward", "far back"]),
    ("back", "max", 1, ["far forward", "far back"]),
    ("bottom", "min", 2, ["low", "high"]),
    ("top", "max", 2, ["low", "high"]),
];

/// Said when every body there is belongs somewhere else.
pub const ONE_MORE: &str = "one more part where the task says";

/// What is wrong when no body has the corners `want` asks for: the side of the nearest body that is off the most, and by
/// how much. Of sides that are off by the same, the first is told. A body that is right for another entry stays out of it.
/// Of two bodies equally near, it is the later one: a copy left on top of a part that is right.
fn side_off(want: &Value, wants: &[Value], bodies: &[Value], tol: f64) -> String {
    let off = |b: &Value| SIDES.map(|(_, end, axis, _)| b["bbox"][end][axis].as_f64().unwrap_or(0.0) - want[end][axis].as_f64().unwrap_or(0.0));
    let far = |b: &Value| off(b).iter().map(|d| d.abs()).sum::<f64>();
    let loose = bodies.iter().filter(|b| b["bbox"].is_object() && !wants.iter().any(|w| box_fits(w, b, tol)));
    let Some(near) = loose.rev().min_by(|a, b| far(a).total_cmp(&far(b))) else { return ONE_MORE.into() };
    let by = off(near);
    let worst = (1..by.len()).fold(0, |worst, i| if by[i].abs() > by[worst].abs() + 1e-6 { i } else { worst });
    let (side, _, _, ways) = SIDES[worst];
    let whose = near["name"].as_str().filter(|_| bodies.len() > 1).map_or(String::new(), |name| format!(" of {name}"));
    format!("the {side}{whose} is {} mm too {}", about(by[worst].abs()), ways[usize::from(by[worst] > 0.0)])
}

/// How far apart two ends are that should meet in a corner: the smallest gap between two ends that nothing else ends at.
/// None when all of them meet, or when where they are wasn't read.
fn open_corner(curves: &[&Value]) -> Option<f64> {
    let ends: Vec<(usize, f64, f64)> = curves
        .iter()
        .enumerate()
        .filter(|(_, c)| c["type"] == "line" || c["type"] == "arc")
        .flat_map(|(i, c)| ["start_at", "end_at"].map(|k| Some((i, c[k][0].as_f64()?, c[k][1].as_f64()?))))
        .flatten()
        .collect();
    let apart = |a: &(usize, f64, f64), b: &(usize, f64, f64)| (a.1 - b.1).hypot(a.2 - b.2);
    let loose: Vec<(usize, f64, f64)> = ends.iter().filter(|a| !ends.iter().any(|b| a.0 != b.0 && apart(a, b) <= 0.001)).copied().collect();
    let mut gap: Option<f64> = None;
    for (i, a) in loose.iter().enumerate() {
        for b in loose[i + 1..].iter().filter(|b| b.0 != a.0) {
            let d = apart(a, b);
            if gap.is_none_or(|g| d < g) {
                gap = Some(d);
            }
        }
    }
    gap
}

/// What keeps a hole from being the one an entry of `holes` asks for.
#[derive(Debug, PartialEq)]
pub enum Misfit {
    Place,
    Diameter,
    Countersink,
    Counterbore,
    Thread,
}

/// The first thing that is wrong with the hole, or None when it is the one asked for.
pub fn hole_misfit(want: &Value, hole: &Value, tol: f64) -> Option<Misfit> {
    let within = |got: &Value, want: f64, tol: f64| got.as_f64().is_some_and(|got| (got - want).abs() <= tol);
    // The tolerance is for where a hole sits. Its size is typed, so that has to be right.
    let same = |got: &Value, want: &Value| within(got, want.as_f64().unwrap_or(f64::NAN), tol.min(0.1));
    let both = |part: &str, keys: [&str; 2]| want[part].is_null() || keys.iter().all(|k| same(&hole[part][*k], &want[part][*k]));
    let at = numbers(&want["center"]);
    // Without a recess both ends of a through hole are alike, and it may be drilled from either.
    let alike = want["countersink"].is_null() && want["counterbore"].is_null() && hole["through"] == true;
    let far_end = |i: usize| Some(hole["center"][i].as_f64()? + hole["axis"][i].as_f64()? * hole["depth"].as_f64()?);
    let sits = at.iter().enumerate().all(|(i, v)| within(&hole["center"][i], *v, tol))
        || alike && at.iter().enumerate().all(|(i, v)| far_end(i).is_some_and(|got| (got - v).abs() <= tol));
    if !sits {
        Some(Misfit::Place)
    } else if !same(&hole["diameter"], &want["diameter"]) {
        Some(Misfit::Diameter)
    } else if !both("countersink", ["diameter", "angle_deg"]) {
        Some(Misfit::Countersink)
    } else if !both("counterbore", ["diameter", "depth"]) {
        Some(Misfit::Counterbore)
    } else if !want["thread"].is_null() && hole["thread"]["designation"] != want["thread"] {
        Some(Misfit::Thread)
    } else {
        None
    }
}

fn vec3(v: &Value) -> [f64; 3] {
    let a = |i: usize| v[i].as_f64().unwrap_or(0.0);
    [a(0), a(1), a(2)]
}

/// The plane a sketch lies on, as XY / XZ / YZ through the origin, or None for any other.
pub fn plane_name(plane: &Value, offset: f64) -> Option<&'static str> {
    let [ax, ay, az] = vec3(&plane["x_dir"]);
    let [bx, by, bz] = vec3(&plane["y_dir"]);
    let o = vec3(&plane["origin"]);
    let n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    let at = |i: usize| (n[i].abs() - 1.0).abs() < 1e-6 && (o[i] - offset).abs() < 1e-6;
    if at(2) {
        Some("XY")
    } else if at(1) {
        Some("XZ")
    } else if at(0) {
        Some("YZ")
    } else {
        None
    }
}

/// How far a sketch plane leans from XY, XZ or YZ, in degrees from 0 to 90, or None if the reply has no such plane.
fn tilt_of(plane: &Value, from: &str) -> Option<f64> {
    let ([ax, ay, az], [bx, by, bz]) = (vec3(&plane["x_dir"]), vec3(&plane["y_dir"]));
    let n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    let along = n[match from { "YZ" => 0, "XZ" => 1, _ => 2 }].abs();
    let long = n.iter().map(|v| v * v).sum::<f64>().sqrt();
    ((long - 1.0).abs() < 1e-6).then(|| along.min(1.0).acos().to_degrees())
}

fn spot(p: &Value) -> Option<(f64, f64)> {
    Some((p[0].as_f64()?, p[1].as_f64()?))
}

/// The places where an arc goes farthest left, right, up and down in the sketch, those it reaches. It runs
/// counterclockwise from its start to its end.
fn arc_reach(arc: &Value) -> Vec<(f64, f64)> {
    use std::f64::consts::{FRAC_PI_2, TAU};
    let (Some(c), Some(a), Some(b)) = (spot(&arc["center_at"]), spot(&arc["start_at"]), spot(&arc["end_at"])) else { return vec![] };
    let turn = |from: f64, to: f64| (to - from).rem_euclid(TAU);
    let (first, last) = ((a.1 - c.1).atan2(a.0 - c.0), (b.1 - c.1).atan2(b.0 - c.0));
    let r = (a.0 - c.0).hypot(a.1 - c.1);
    // Ends that meet make a full turn.
    let sweep = Some(turn(first, last)).filter(|s| *s > 0.0).unwrap_or(TAU);
    [(1.0, 0.0), (0.0, 1.0), (-1.0, 0.0), (0.0, -1.0)]
        .iter()
        .enumerate()
        .filter(|(i, _)| turn(first, *i as f64 * FRAC_PI_2) < sweep)
        .map(|(_, (x, y))| (c.0 + r * x, c.1 + r * y))
        .collect()
}

/// Both ends of a curve that has ends: none for a circle or a closed spline.
fn ends_of(curve: &Value) -> Vec<(f64, f64)> {
    let ends = match curve["type"].as_str() {
        Some("line" | "arc" | "conic") => [&curve["start_at"], &curve["end_at"]],
        Some("spline") if curve["periodic"] != true => {
            let at = &curve["points_at"];
            let last = at.as_array().map_or(0, |a| a.len().saturating_sub(1));
            [&at[0], &at[last]]
        }
        _ => return vec![],
    };
    ends.into_iter().filter_map(spot).collect()
}

fn sketch_misses(spec: &Value, sk: &Value) -> Vec<String> {
    // The learner's own curves: not construction, and not reference geometry such as edges projected
    // from the model. Those carry a `link`; text outlines carry one too, of kind "text", and are theirs.
    let links = sk["links"].as_array().map(Vec::as_slice).unwrap_or(&[]);
    let text_link = |id: &Value| links.iter().any(|l| &l["id"] == id && l["kind"] == "text");
    let curves: Vec<&Value> = sk["curves"]
        .as_array()
        .map(|c| c.iter().filter(|c| c["construction"].as_bool() != Some(true) && c.get("link").is_none_or(|l| l.is_null() || text_link(l))).collect())
        .unwrap_or_default();
    let of = |t: &str| curves.iter().filter(|c| c["type"] == t).count() as i64;
    let own = |id: &Value| curves.iter().any(|c| &c["id"] == id);
    let profiles = match &sk["profiles"] {
        // A profile bounded only by projected edges is the face itself, not something drawn.
        Value::Array(a) => a.iter().filter(|p| p["curves"].as_array().is_none_or(|ids| ids.iter().any(own))).count() as i64,
        other => other.as_i64().unwrap_or(0),
    };
    let dimensions = sk["constraints"].as_array().map(|k| k.iter().filter(|k| k.get("value").is_some() || k.get("param").is_some()).count() as i64).unwrap_or(0);
    let dof = sk["dof"].as_i64().unwrap_or(0);
    let mut misses = Vec::new();
    let offset = spec["offset"].as_f64().unwrap_or(0.0);
    // `tilt`: a slanted sheet, at this angle to the plane, wherever it is. The sketch says how it lies, not on what.
    if let (Some(from), Some(want)) = (spec["plane"].as_str(), spec["tilt"].as_f64()) {
        if tilt_of(&sk["plane"], from).is_none_or(|tilt| (tilt - want).abs() > 0.1) {
            misses.push(format!("on a plane at {}° to the {from} plane", js_number(want)));
        }
    } else if let Some(want) = spec["plane"].as_str()
        && plane_name(&sk["plane"], offset) != Some(want)
    {
        let axis = match want { "XY" => "Z", "XZ" => "Y", _ => "X" };
        misses.push(if offset == 0.0 { format!("on the {want} plane") } else { format!("on a plane at {axis} = {} mm", js_number(offset)) });
    }
    let count = |misses: &mut Vec<String>, key: &str, n: i64| {
        if spec[key].is_object() && !count_ok(&spec[key], n) {
            misses.push(format!("{} (found {n})", count_phrase(&spec[key], key)));
        }
    };
    for (key, n) in [("lines", of("line")), ("circles", of("circle")), ("arcs", of("arc")), ("dimensions", dimensions)] {
        count(&mut misses, key, n);
    }
    // All the lines are there and still no closed shape: some don't meet. More sizes wouldn't mend that, so it goes first.
    let short = spec["profiles"]["equals"].as_i64().or(spec["profiles"]["min"].as_i64()).is_some_and(|want| profiles < want);
    if short
        && count_ok(&spec["lines"], of("line"))
        && count_ok(&spec["arcs"], of("arc"))
        && let Some(gap) = open_corner(&curves)
    {
        misses.push(format!("The corners don't meet: two ends are {} mm apart. Drag one end onto the other.", about(gap.max(0.01))));
    }
    // `sizes`: a dimension for each of these values. Counting dimensions alone would pass a typing
    // slip, and leave the learner stuck in a later step that measures the solid.
    // A gray reference dimension only reads a size: it carries a value, but nothing that was typed.
    let mut values: Vec<f64> = sk["constraints"].as_array().map(|k| k.iter().filter(|k| k["type"] != "angle" && !(k["expression"].is_null() && k["param"].is_null())).filter_map(|k| k["value"].as_f64()).collect()).unwrap_or_default();
    let mut absent = Vec::new();
    for want in spec["sizes"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter().filter_map(Value::as_f64) {
        match values.iter().position(|v| (v.abs() - want).abs() <= 0.01) {
            Some(i) => { values.remove(i); }
            None => absent.push(want),
        }
    }
    // Of the dimensions that fit none of them, the nearest is most likely the slip; another may be right as it is, like
    // the radius of a rounded corner.
    for want in absent {
        let near = (0..values.len()).min_by(|&a, &b| (values[a].abs() - want).abs().total_cmp(&(values[b].abs() - want).abs()));
        misses.push(match near.map(|i| values.remove(i)) {
            Some(v) => format!("a dimension of {} mm (found {} mm)", js_number(want), js_number(v)),
            None => format!("a dimension of {} mm", js_number(want)),
        });
    }
    // `expressions`: a dimension set to each of these names, not to the number it happens to have now.
    let mut typed: Vec<&str> = sk["constraints"].as_array().map(|k| k.iter().filter_map(|k| k["expression"].as_str()).map(str::trim).collect()).unwrap_or_default();
    for want in spec["expressions"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter().filter_map(Value::as_str) {
        match typed.iter().position(|e| *e == want) {
            Some(i) => { typed.remove(i); }
            None => misses.push(format!("a dimension set to {want}")),
        }
    }
    // `angles`: an angle dimension of each of these, in degrees.
    let mut turns: Vec<f64> = sk["constraints"].as_array().map(|k| k.iter().filter(|k| k["type"] == "angle").filter_map(|k| k["value"].as_f64()).map(|v| v.abs().to_degrees()).collect()).unwrap_or_default();
    for want in spec["angles"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter().filter_map(Value::as_f64) {
        match turns.iter().position(|v| (v - want).abs() <= 0.01) {
            Some(i) => { turns.remove(i); }
            None => misses.push(format!("an angle dimension of {}°", js_number(want))),
        }
    }
    // `points`: the drawing has an end or a center at each place the task names. Named twice, two of them meet there.
    let mut at: Vec<(f64, f64)> = curves.iter().flat_map(|c| ["start_at", "end_at", "center_at"].map(|k| Some((c[k][0].as_f64()?, c[k][1].as_f64()?)))).flatten().collect();
    let points = spec["points"].as_array().map(Vec::as_slice).unwrap_or(&[]);
    let roomy = spec["points_tolerance"].as_f64().unwrap_or(0.25);
    for p in points {
        let (x, y) = (p[0].as_f64().unwrap_or(0.0), p[1].as_f64().unwrap_or(0.0));
        // 0.25 unless told: the app's snap to a right angle with an earlier line wins over its 1 mm grid, and stops a little off.
        match at.iter().position(|a| (a.0 - x).abs() <= roomy && (a.1 - y).abs() <= roomy) {
            Some(i) => { at.remove(i); }
            None => {
                let twice = points.iter().filter(|q| *q == p).count() > 1;
                misses.push(format!("{} at ({}, {})", if twice { "two ends that meet" } else { "a point" }, js_number(x), js_number(y)));
            }
        }
    }
    // A sketch's own axes may point either way (the Front plane's can stand on its head), so places are told
    // as the design has them: across, then up or back.
    let (o, x, y) = (vec3(&sk["plane"]["origin"]), vec3(&sk["plane"]["x_dir"]), vec3(&sk["plane"]["y_dir"]));
    let lies: Vec<usize> = (0..3).filter(|&i| x[i].abs().max(y[i].abs()) > 0.5).collect();
    let place = |(u, v): (f64, f64)| -> Option<(f64, f64)> {
        let world = |i: usize| o[i] + u * x[i] + v * y[i];
        Some((world(*lies.first()?), world(*lies.get(1)?)))
    };
    let at = |p: &Value| place(spot(p)?);
    // `center`: a circle around this place.
    if let Some(want) = spec["center"]["at"].as_array() {
        // null: any place in that direction.
        let tol = spec["center"]["tolerance"].as_f64().unwrap_or(0.05);
        let on = |i: usize, at: f64| want.get(i).and_then(Value::as_f64).is_none_or(|w| (at - w).abs() <= tol);
        let hit = curves.iter().filter(|c| c["type"] == "circle").filter_map(|c| at(&c["center_at"])).any(|p| on(0, p.0) && on(1, p.1));
        if !hit {
            misses.push(spec["center"]["say"].as_str().unwrap_or_default().into());
        }
    }
    // `loose_ends`: ends of curves that no other end meets. A path in one piece has two.
    if spec["loose_ends"].is_object() {
        let tips: Vec<(f64, f64)> = curves.iter().flat_map(|c| ends_of(c)).collect();
        let meets = |i: usize| tips.iter().enumerate().any(|(j, q)| i != j && (tips[i].0 - q.0).hypot(tips[i].1 - q.1) <= 0.01);
        let n = (0..tips.len()).filter(|i| !meets(*i)).count() as i64;
        if !count_ok(&spec["loose_ends"], n) {
            misses.push(format!("{} (found {n})", count_phrase(&spec["loose_ends"], "loose ends")));
        }
    }
    // `size_on`: the size stands on this line, not on another that could have it as well.
    if spec["size_on"].is_object() {
        let want = &spec["size_on"];
        let (size, tol) = (want["size"].as_f64().unwrap_or(0.0), want["tolerance"].as_f64().unwrap_or(0.0));
        let near = |p: (f64, f64), q: &Value| q[0].as_f64().is_some_and(|x| (p.0 - x).abs() <= tol) && q[1].as_f64().is_some_and(|y| (p.1 - y).abs() <= tol);
        let there = |c: &Value| {
            let (Some(a), Some(b)) = (at(&c["start_at"]), at(&c["end_at"])) else { return false };
            let line = &want["line"];
            c["type"] == "line" && ((near(a, &line[0]) && near(b, &line[1])) || (near(a, &line[1]) && near(b, &line[0])))
        };
        let long = |c: &Value| {
            let across = |i: usize| c["end_at"][i].as_f64().unwrap_or(0.0) - c["start_at"][i].as_f64().unwrap_or(0.0);
            across(0).hypot(across(1))
        };
        let typed = |k: &&Value| k["type"] != "angle" && !(k["expression"].is_null() && k["param"].is_null()) && k["value"].as_f64().is_some_and(|v| (v.abs() - size).abs() <= 0.01);
        // The size of a line names it, by its place in the list. One between two points or lines names those, and
        // then the line has to be that long. One measured from the line itself runs across it, and a radius along
        // no line.
        let hit = sk["constraints"].as_array().into_iter().flatten().filter(typed).any(|k| {
            let names_it = k["l"].as_u64().is_some_and(|l| there(&sk["curves"][l as usize]));
            match k["type"].as_str() {
                Some("length") => names_it,
                Some("distance" | "distance_x" | "distance_y" | "point_line_distance") => !names_it && curves.iter().any(|c| there(c) && (long(c) - size).abs() <= 0.01),
                _ => false,
            }
        });
        if !hit {
            misses.push(want["say"].as_str().unwrap_or_default().into());
        }
    }
    // `circle`: inside another shape or apart from it, touching it in neither case. A shape that has the
    // circle for a hole holds it; one bounded by the circle and something else is cut by it.
    if let Some(want) = spec["circle"].as_str() {
        let areas = sk["profiles"].as_array().map(Vec::as_slice).unwrap_or(&[]);
        let round = |id: &Value| curves.iter().any(|c| &c["id"] == id && c["type"] == "circle");
        let cut = areas.iter().any(|p| p["curves"].as_array().is_some_and(|ids| ids.len() > 1 && ids.iter().any(round)));
        let holds = areas.iter().any(|p| p["holes"].as_array().into_iter().flatten().any(|h| h.as_array().is_some_and(|ids| ids.iter().any(round))));
        // Apart: some shape is whole without the circle, and neither is a hole in the other. A stray line may cross it.
        let whole = areas.iter().any(|p| p["curves"].as_array().is_some_and(|ids| !ids.is_empty() && !ids.iter().any(round)));
        let around = areas.iter().any(|p| p["curves"].as_array().is_some_and(|ids| ids.iter().any(round)) && p["holes"].as_array().is_some_and(|h| !h.is_empty()));
        if (want == "inside" && (cut || !holds)) || (want != "inside" && (!whole || holds || around)) {
            misses.push(if want == "inside" { "a circle inside the other shape, clear of its sides" } else { "a circle beside the other shape, not on it or in it" }.into());
        }
    }
    // `texts`: each of these words, this tall.
    if let Some(wants) = spec["texts"].as_object() {
        for (text, height) in sorted(wants) {
            let height = height.as_f64().unwrap_or(0.0);
            let found: Vec<f64> = links.iter().filter(|l| l["kind"] == "text" && l["source"]["text"] == text.as_str()).map(|l| l["source"]["height"].as_f64().unwrap_or(0.0)).collect();
            match found.first() {
                None => misses.push(format!("the text {text}")),
                Some(first) if !found.iter().any(|h| (h - height).abs() <= 0.01) => misses.push(format!("{text} {} mm high (found {} mm)", js_number(height), js_number(*first))),
                _ => {}
            }
        }
    }
    // `radii`: a circle or an arc for each of these.
    let mut radii: Vec<f64> = curves.iter().filter(|c| c["type"] == "circle" || c["type"] == "arc").filter_map(|c| c["radius"].as_f64()).collect();
    for want in spec["radii"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter().filter_map(Value::as_f64) {
        match radii.iter().position(|v| (v - want).abs() <= 0.01) {
            Some(i) => { radii.remove(i); }
            None => misses.push(format!("a circle or arc with a radius of {} mm", js_number(want))),
        }
    }
    // After the sizes: a size typed wrong often makes a circle cut a side, and the size is what to say then.
    count(&mut misses, "profiles", profiles);
    // `constraints`: how many of each kind, by the type sketch.inspect gives ("equal", "tangent"…).
    if let Some(kinds) = spec["constraints"].as_object() {
        let all = sk["constraints"].as_array().map(Vec::as_slice).unwrap_or(&[]);
        for (kind, want) in kinds {
            let n = all.iter().filter(|k| k["type"] == kind.as_str()).count() as i64;
            if !count_ok(want, n) {
                let shown = want["equals"].as_i64().or(want["max"].as_i64()).or(want["min"].as_i64()).unwrap_or(0);
                misses.push(format!("{} {} constraint{}", describe_count(want), kind.replace('_', " "), if shown == 1 { "" } else { "s" }));
            }
        }
    }
    if spec["dof"].is_object() && !count_ok(&spec["dof"], dof) {
        misses.push(format!("{} left (now {dof})", count_phrase(&spec["dof"], "degrees of freedom")));
    }
    if let Some(want) = spec["fully_constrained"].as_bool()
        && sk["fully_constrained"].as_bool().unwrap_or(false) != want
    {
        misses.push(if want { "fully defined".into() } else { "not fully defined".into() });
    }
    // `outline`: where the drawn lines reach, in the sketch. For a shape in the wrong place, or turned the
    // wrong way, that a later step can't build on. The lesson says what to do about it.
    // `arcs`: where arcs end counts as well, and with "whole" how far they bulge.
    if let Some(want) = spec["outline"].as_object() {
        let whole = spec["outline"]["arcs"] == "whole";
        let arcs = whole || spec["outline"]["arcs"] == true;
        let mut ends: Vec<(f64, f64)> = curves.iter().filter(|c| c["type"] == "line" || (arcs && c["type"] == "arc")).flat_map(|c| ["start_at", "end_at"].map(|k| at(&c[k]))).flatten().collect();
        if whole {
            ends.extend(curves.iter().filter(|c| c["type"] == "arc").flat_map(|c| arc_reach(c)).filter_map(place));
        }
        let reach = |pick: fn(&(f64, f64)) -> f64| ends.iter().map(pick).fold((f64::MAX, f64::MIN), |(lo, hi), v| (lo.min(v), hi.max(v)));
        let ((left, right), (bottom, top)) = (reach(|p| p.0), reach(|p| p.1));
        let ok = [("left", left), ("right", right), ("bottom", bottom), ("top", top), ("width", right - left), ("height", top - bottom)].iter().all(|(key, v)| {
            let range = want.get(*key).unwrap_or(&Value::Null);
            range["min"].as_f64().is_none_or(|m| *v >= m - 0.01) && range["max"].as_f64().is_none_or(|m| *v <= m + 0.01)
        });
        if ends.is_empty() || !ok {
            misses.push(want["say"].as_str().unwrap_or_default().into());
        }
    }
    misses
}

/// The sketch a check goes by, and what it lacks: of those the check allows, the one that lacks the least. None when it
/// allows none.
pub fn judged_sketch<'a>(check: &Value, snap: &'a Snapshot) -> Option<(&'a Value, Vec<String>)> {
    let mut pool: Vec<&'a Value> = snap.sketches.iter().collect();
    if check["active"] == true {
        let active = &snap.inspect["active_sketch"];
        pool.retain(|s| !active.is_null() && &s["id"] == active);
    }
    // The sketch made last: an earlier one that happens to fit says nothing about this step.
    if check["newest"] == true {
        pool = pool.pop().into_iter().collect();
    }
    let mut best: Option<(&'a Value, Vec<String>)> = None;
    for sk in pool {
        let mut misses = sketch_misses(check, sk);
        if check["touches_part"] == true && !touches_part(sk, &snap.inspect["bodies"]) {
            misses.push("drawn right against the part".into());
        }
        if misses.is_empty() {
            return Some((sk, misses));
        }
        if best.as_ref().is_none_or(|(_, fewest)| misses.len() < fewest.len()) {
            best = Some((sk, misses));
        }
    }
    best
}

// Match JavaScript truthiness for the feature error field.
fn json_truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().is_some_and(|n| n != 0.0),
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}

/// "ExtrudeFeature" reads as "extrude", "RectangularPatternFeature" as "rectangular pattern".
fn noun_of(feature_type: &str) -> String {
    let base = feature_type.strip_suffix("Feature").unwrap_or(feature_type);
    let mut out = String::new();
    let mut prev_lower = false;
    for c in base.chars() {
        if c.is_ascii_uppercase() && prev_lower {
            out.push(' ');
        }
        prev_lower = c.is_ascii_lowercase() || c.is_ascii_digit();
        out.push(c.to_ascii_lowercase());
    }
    out
}

/// By name, so both checkers list what is missing in the same order.
fn sorted(map: &serde_json::Map<String, Value>) -> Vec<(&String, &Value)> {
    let mut all: Vec<_> = map.iter().collect();
    all.sort_by_key(|(k, _)| *k);
    all
}

/// The number a dialog's text stands for ("30", "30 mm", "3 cm"), or None for anything else, such as a formula.
fn typed_number(text: &str) -> Option<f64> {
    let text = text.trim();
    let end = text.find(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-')).unwrap_or(text.len());
    let unit = match text[end..].trim() {
        "" | "mm" | "deg" | "°" => 1.0,
        "cm" => 10.0,
        "m" => 1000.0,
        "in" => 25.4,
        _ => return None,
    };
    text[..end].parse::<f64>().ok().map(|n| n * unit)
}

/// What a dialog's field holds, by its label. A shape placed by a point keeps X, Y and Z apart from its other inputs.
fn field_text(made: &Value, label: &str) -> Option<String> {
    if let Some(input) = made["inputs"].as_array().and_then(|a| a.iter().find(|i| i["label"] == label)) {
        return Some(input["expression"].as_str().unwrap_or_default().to_string());
    }
    let definition = &made["definition"];
    let at = if definition["corner"].is_null() { &definition["base"] } else { &definition["corner"] };
    let typed = &at[["X", "Y", "Z"].iter().position(|axis| *axis == label)?];
    typed.as_str().map(str::to_string).or_else(|| typed.as_f64().map(js_number))
}

/// Whether a feature's own points are where `at` says, and its directions within about 10 degrees of `toward`.
fn sits(want: &Value, definition: &Value) -> bool {
    let tol = want["tolerance"].as_f64().unwrap_or(0.1);
    let own = |key: &str| -> Option<[f64; 3]> {
        let v = definition[key].as_array().filter(|v| v.len() == 3)?;
        Some([v[0].as_f64()?, v[1].as_f64()?, v[2].as_f64()?])
    };
    let near = |p: &Value, at: &Value| p.as_array().is_some_and(|p| p.len() == 3 && (0..3).all(|i| at[i].as_f64().is_none_or(|w| p[i].as_f64().is_some_and(|x| (x - w).abs() <= tol))));
    // A list, such as the edges picked for a Fillet: each place has a pick, and no pick is anywhere else.
    let there = want["at"].as_object().into_iter().flatten().all(|(key, at)| {
        let now = &definition[key.as_str()];
        match at.as_array().filter(|a| a.first().is_some_and(Value::is_array)) {
            None => near(now, at),
            Some(places) => now.as_array().is_some_and(|picks| places.iter().all(|w| picks.iter().any(|p| near(p, w))) && picks.iter().all(|p| places.iter().any(|w| near(p, w)))),
        }
    });
    let long = |v: &[f64; 3]| v.iter().map(|x| x * x).sum::<f64>().sqrt();
    let along = want["toward"].as_object().into_iter().flatten().all(|(key, to)| {
        let to = vec3(to);
        own(key).is_some_and(|d| long(&d) > 0.0 && (0..3).map(|i| d[i] * to[i]).sum::<f64>() >= 0.985 * long(&d) * long(&to))
    });
    there && along
}

/// Whether a choice in a definition is the wanted one: a word, yes or no, null for one that isn't there, a count for a
/// list, or any of several.
fn holds(now: &Value, want: &Value) -> bool {
    match want {
        Value::Array(any) => any.iter().any(|w| holds(now, w)),
        Value::Null => now.is_null(),
        Value::Object(_) => (now.is_null() || now.is_array()) && count_ok(want, now.as_array().map_or(0, Vec::len) as i64),
        _ => now == want,
    }
}

/// Whether a formula uses this parameter: "width" is in "-width/2", not in "width_2".
fn uses_name(text: &str, name: &str) -> bool {
    text.split(|c: char| !(c.is_alphanumeric() || c == '_')).any(|word| word.trim_start_matches(|c: char| c.is_numeric()) == name)
}

fn volume_of(bodies: &[Value]) -> f64 {
    bodies.iter().filter_map(|b| b["volume_mm3"].as_f64()).sum()
}

fn total_volume(inspect: &Value) -> f64 {
    inspect["bodies"].as_array().map_or(0.0, |b| volume_of(b))
}

/// Whether SolidCraft couldn't measure one of the bodies: its volume is one we don't know. An open surface has none,
/// and counts as none.
fn unmeasured(inspect: &Value) -> bool {
    inspect["bodies"].as_array().is_some_and(|b| b.iter().any(|b| !b["error"].is_null()))
}

/// The design's total body volume, kept when a step begins for `volume_change` and `volume_by`. None when a body
/// couldn't be measured.
pub fn volume(snap: &Snapshot) -> Option<f64> {
    (!unmeasured(&snap.inspect)).then(|| total_volume(&snap.inspect))
}

/// `base_volume`: the total volume when the step began, if known.
/// A number as JavaScript prints it: 40, not 40.0.
fn js_number(n: f64) -> String {
    if n.fract() == 0.0 && n.abs() < 1e15 { format!("{}", n as i64) } else { format!("{n}") }
}

/// Starts what is said when the view went the wrong way.
pub const OTHER_WAY: &str = "That was the other way";
pub const OTHER_SIDE: &str = "That was the opposite side";

type Angles = (f64, f64);

fn view_angles(view: &str) -> Option<Angles> {
    use std::f64::consts::{FRAC_1_SQRT_2, FRAC_PI_2, FRAC_PI_4, PI};
    Some(match view {
        "front" => (0.0, 0.0),
        "back" => (PI, 0.0),
        "left" => (FRAC_PI_2, 0.0),
        "right" => (-FRAC_PI_2, 0.0),
        "top" => (0.0, FRAC_PI_2),
        "bottom" => (0.0, -FRAC_PI_2),
        "iso" => (-FRAC_PI_4, FRAC_1_SQRT_2.atan()),
        _ => return None,
    })
}

fn angles(camera: &Value) -> Angles {
    (camera["yaw"].as_f64().unwrap_or(0.0), camera["pitch"].as_f64().unwrap_or(0.0))
}

/// Whether someone looking from `camera` sees the mark for the asked side in front of, or behind, its opposite.
pub fn marks_overlap(check: &Value, camera: &Value) -> bool {
    let side = check["view"].as_str().filter(|v| matches!(*v, "front" | "back" | "left" | "right"));
    let Some(want) = side.and_then(view_angles).filter(|_| !camera.is_null()) else { return false };
    let off = degrees_between(angles(camera), want);
    !(35.0..=145.0).contains(&off)
}

fn degrees_between(a: Angles, b: Angles) -> f64 {
    let d = |(yaw, pitch): Angles| [pitch.cos() * yaw.sin(), pitch.cos() * yaw.cos(), pitch.sin()];
    let (a, b) = (d(a), d(b));
    (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]).clamp(-1.0, 1.0).acos().to_degrees()
}

/// The view since the step began (`from`): turned by `min_deg`, zoomed by `zoom_ratio` (either way, or only `zoom`
/// "in" or "out"), or slid by `pan` times its distance without turning.
fn camera_moved(check: &Value, now: &Value) -> Verdict {
    let from = &check["from"];
    let (a, b) = (angles(from), angles(now));
    // Spinning while looking straight down leaves the direction as it was, so yaw and pitch count too.
    let spin = (b.0 - a.0).sin().atan2((b.0 - a.0).cos()).abs().to_degrees();
    let turned = degrees_between(a, b).max(spin).max((b.1 - a.1).abs().to_degrees());
    let far = |c: &Value| c["distance"].as_f64().filter(|d| *d > 0.0).unwrap_or(1.0);
    let farther = far(now) / far(from);
    let mut missing = Vec::new();
    if let Some(min) = check["min_deg"].as_f64() {
        if turned >= min {
            return pass();
        }
        missing.push("The view has hardly turned yet.".to_string());
    }
    if let Some(ratio) = check["zoom_ratio"].as_f64() {
        let (zoomed, wrong) = match check["zoom"].as_str() {
            Some("in") => (1.0 / farther, farther),
            Some("out") => (farther, 1.0 / farther),
            _ => (farther.max(1.0 / farther), 0.0),
        };
        if zoomed >= ratio {
            return pass();
        }
        let back = if check["zoom"] == "in" { "Zoom in until it looks bigger" } else { "Zoom out until it looks smaller" };
        missing.push(if wrong > 1.1 { format!("{OTHER_WAY}. {back}.") } else { "The size on the screen has hardly changed yet.".into() });
    }
    if let Some(part) = check["pan"].as_f64() {
        let at = |c: &Value, i: usize| c["target"][i].as_f64().unwrap_or(0.0);
        let slid = (0..3).map(|i| (at(now, i) - at(from, i)).powi(2)).sum::<f64>().sqrt();
        // Turning and zooming can move the target too.
        if turned < 3.0 && slid >= part * far(from) {
            return pass();
        }
        missing.push("The view has hardly slid yet.".into());
    }
    fail(missing)
}

pub fn evaluate(check: &Value, snap: &Snapshot, base_volume: Option<f64>) -> Verdict {
    if let Some(parts) = check["all"].as_array() {
        let parts: Vec<Verdict> = parts.iter().map(|c| evaluate(c, snap, base_volume)).collect();
        if parts.iter().any(|p| p.ok == Some(false)) {
            return fail(parts.into_iter().filter(|p| p.ok == Some(false)).flat_map(|p| p.missing).collect());
        }
        return if parts.iter().any(|p| p.ok.is_none()) { unknown() } else { pass() };
    }
    if let Some(parts) = check["any"].as_array() {
        let parts: Vec<Verdict> = parts.iter().map(|c| evaluate(c, snap, base_volume)).collect();
        if parts.iter().any(|p| p.ok == Some(true)) {
            return pass();
        }
        if parts.iter().any(|p| p.ok.is_none()) {
            return unknown();
        }
        // Choices that say the same say it once.
        let mut choices: Vec<String> = vec![];
        for part in &parts {
            let say = part.missing.join(", ");
            if !choices.contains(&say) {
                choices.push(say);
            }
        }
        return fail(vec![if choices.len() == 1 { choices.remove(0) } else { format!("one of: {}", choices.join(" | ")) }]);
    }
    let inspect = &snap.inspect;
    match check["kind"].as_str().unwrap_or_default() {
        "camera_view" if snap.camera.is_null() => unknown(),
        "camera_moved" if snap.camera.is_null() || !check["from"].is_object() => unknown(),
        "camera_view" => {
            let view = check["view"].as_str().unwrap_or_default();
            let Some(want) = view_angles(view) else { return unknown() };
            if degrees_between(angles(&snap.camera), want) <= check["tolerance_deg"].as_f64().unwrap_or(8.0) {
                pass()
            } else if degrees_between(angles(&snap.camera), want) > 155.0 {
                // From there the one to click hides behind another.
                fail(vec![format!("{OTHER_SIDE}. Press the house in the bottom bar, then try again.")])
            } else {
                let whence = match view {
                    "iso" => "at an angle from above".to_string(),
                    side => format!("from the {side}"),
                };
                fail(vec![format!("You don't look at it {whence} yet.")])
            }
        }
        "camera_moved" => camera_moved(check, &snap.camera),
        "sketch_moved" => {
            let (then, now) = (&check["from"], sketch_points(snap));
            let (Some(then), Some(now)) = (then.as_array(), now.as_array()) else { return unknown() };
            let far = |(a, b): (&Value, &Value)| (0..2).any(|i| (a[i].as_f64().unwrap_or(0.0) - b[i].as_f64().unwrap_or(0.0)).abs() >= 1.0);
            if !now.is_empty() && then.len() == now.len() && then.iter().zip(now).any(far) { pass() } else { fail(vec!["Nothing in the sketch has moved yet.".into()]) }
        }
        // A listener's copy of the design has no path. The window tells it instead, in an app that says so.
        // A design without a file can also be one in a browser, which saves to Downloads and keeps no path.
        "saved" => if inspect["path"].is_string() || inspect["saved"] == true { pass() } else { unknown() },
        "sketch_open" => {
            let open = !inspect["active_sketch"].is_null();
            let want = check["open"].as_bool().unwrap_or(true);
            if open == want {
                pass()
            } else {
                fail(vec![if want { "a sketch open for editing".into() } else { "the sketch finished".into() }])
            }
        }
        "sketch" => match judged_sketch(check, snap) {
            None => fail(vec![if check["active"] == true { "a sketch open for editing" } else { "a sketch" }.into()]),
            Some((_, misses)) if misses.is_empty() => pass(),
            Some((_, misses)) => fail(misses),
        },
        "feature" => {
            let ty = check["type"].as_str().unwrap_or_default();
            let feats: Vec<&Value> = inspect["timeline"].as_array().map(|t| t.iter().filter(|f| f["type"] == ty).collect()).unwrap_or_default();
            let default_count = serde_json::json!({"min": 1});
            let spec = if check["count"].is_object() { &check["count"] } else { &default_count };
            let mut misses = Vec::new();
            if !count_ok(spec, feats.len() as i64) {
                let n = spec["equals"].as_i64().or(spec["max"].as_i64()).or(spec["min"].as_i64()).unwrap_or(0);
                misses.push(format!("{} {}{} (found {})", describe_count(spec), noun_of(ty), if n == 1 { "" } else if noun_of(ty).ends_with("ch") { "es" } else { "s" }, feats.len()));
            }
            if check["healthy"].as_bool() == Some(true) && feats.iter().any(|f| json_truthy(&f["error"])) {
                misses.push(format!("no {} with an error", noun_of(ty)));
            }
            if let Some(want) = check["rolled_back"].as_bool()
                && feats.iter().any(|f| f["rolled_back"].as_bool() == Some(true)) != want
            {
                misses.push(if want {
                    format!("the History marker moved before the {}", noun_of(ty))
                } else {
                    format!("the History marker moved past the {}", noun_of(ty))
                });
            }
            // Suppressed: kept in the timeline but not built (a configuration row can suppress it).
            if let Some(want) = check["suppressed"].as_bool()
                && !feats.is_empty()
                && feats.iter().any(|f| f["suppressed"].as_bool().unwrap_or(false) != want)
            {
                misses.push(if want { format!("the {} suppressed", noun_of(ty)) } else { format!("the {} not suppressed", noun_of(ty)) });
            }
            // `inputs`: what the newest one's dialog says, by its labels. For what no body shows, such as a plane's height.
            let (from, about) = (check["from"].as_str(), check["about"].as_str());
            if let Some(last) = feats.last().filter(|_| check["inputs"].is_object() || check["sits"].is_object() || check["chosen"].is_object() || from.is_some() || about.is_some()) {
                let Some(made) = snap.definitions.iter().find(|d| d["id"] == last["id"]) else {
                    return if misses.is_empty() { unknown() } else { fail(misses) };
                };
                // `from`, `about`: the origin plane a construction plane was made from, and the axis it was turned about.
                let plane = &made["definition"]["plane"];
                if let Some(from) = from.filter(|f| plane["base"]["name"] != *f) {
                    misses.push(format!("a construction plane made from {from}"));
                }
                if let Some(about) = about.filter(|a| {
                    let along = "XYZ".find(*a).and_then(|i| plane["axis_dir"][i].as_f64()).unwrap_or(0.0);
                    (along.abs() - 1.0).abs() >= 1e-6
                }) {
                    misses.push(format!("a construction plane turned about {about}"));
                }
                // `sits`: where its own points are and which way its directions go, by their names in its definition.
                if check["sits"].is_object() && !sits(&check["sits"], &made["definition"]) {
                    misses.push(check["sits"]["say"].as_str().unwrap_or_default().into());
                }
                // `chosen`: what was picked in its dialog that is no number, by the names in its definition.
                if let Some(values) = check["chosen"]["values"].as_object()
                    && !(made["definition"].is_object() && values.iter().all(|(key, want)| holds(&made["definition"][key.as_str()], want)))
                {
                    misses.push(check["chosen"]["say"].as_str().unwrap_or_default().into());
                }
                for (label, want) in check["inputs"].as_object().map(sorted).unwrap_or_default() {
                    let text = field_text(made, label);
                    let now = text.as_ref().map_or_else(String::new, |t| format!(" (found {t})"));
                    // A text: that and nothing else, spaces aside. `uses`: a formula with that name in it. For a size
                    // that has to follow a parameter, where the number it has now would do for the body.
                    if let Some(want) = want.as_str() {
                        let bare = |t: &str| t.split_whitespace().collect::<String>();
                        if text.as_ref().is_none_or(|t| bare(t) != bare(want)) {
                            misses.push(format!("{want} typed for {label} in the {}{now}", noun_of(ty)));
                        }
                        continue;
                    }
                    if let Some(name) = want["uses"].as_str() {
                        if text.as_ref().is_none_or(|t| !uses_name(t, name)) {
                            misses.push(format!("the name {name} for {label} in the {}{now}", noun_of(ty)));
                        }
                        continue;
                    }
                    let want = want.as_f64().unwrap_or(0.0);
                    if text.is_none() || typed_number(text.as_deref().unwrap_or_default()).is_some_and(|got| (got - want).abs() > 1e-6) {
                        misses.push(format!("{label} {} in the {}{now}", js_number(want), noun_of(ty)));
                    }
                }
            }
            if misses.is_empty() { pass() } else { fail(misses) }
        }
        "bodies" => {
            let count = inspect["bodies"].as_array().map(|b| b.len()).unwrap_or(0) as i64;
            let mut misses = Vec::new();
            if check["count"].is_object() && !count_ok(&check["count"], count) {
                misses.push(format!("{} (found {count})", count_phrase(&check["count"], "bodies")));
            }
            // `body`: sizes and places are asked of this one, by its name or its place in the list. Without it, of all.
            let all = inspect["bodies"].as_array().map(Vec::as_slice).unwrap_or(&[]);
            let (bodies, of) = match &check["body"] {
                Value::Null => (all, String::new()),
                body => {
                    let at = match body.as_u64() {
                        Some(place) => (place as usize).checked_sub(1).filter(|i| *i < all.len()),
                        None => all.iter().position(|b| b["name"] == *body),
                    };
                    let name = body.as_str().map_or_else(|| format!("body {body}"), str::to_string);
                    let Some(at) = at else {
                        misses.push(if body.is_string() { format!("a body named {name}") } else { format!("{} (found {count})", count_phrase(&serde_json::json!({"min": body}), "bodies")) });
                        return fail(misses);
                    };
                    (&all[at..=at], format!(" for {name}"))
                }
            };
            let vol = total_volume(inspect);
            if let Some(change) = check["volume_change"].as_str() {
                let Some(before) = base_volume else { return unknown() };
                if change == "more" && vol <= before + 1e-6 {
                    misses.push("material added to the part".into());
                }
                if change == "less" && vol >= before - 1e-6 {
                    misses.push("material cut away from the part".into());
                }
            }
            // `volume_by`: how much the step added, or took away with a minus: one edge of two, or a like edge
            // elsewhere, is another amount. Without any change that way, that is what to say.
            if let (Some(want), Some(tol)) = (check["volume_by"]["value"].as_f64(), check["volume_by"]["tolerance"].as_f64()) {
                let Some(before) = base_volume.filter(|_| !unmeasured(inspect)) else {
                    return if misses.is_empty() { unknown() } else { fail(misses) };
                };
                let by = vol - before;
                if (by - want).abs() > tol {
                    let none = if want > 0.0 { "material added to the part" } else { "material cut away from the part" };
                    if by * want > 0.0 && by.abs() > 1e-6 {
                        misses.push(format!("{} mm³ {} material (found {:.1})", js_number(want.abs()), if want > 0.0 { "more" } else { "less" }, by.abs()));
                    } else if !misses.iter().any(|m| m == none) {
                        misses.push(none.into());
                    }
                }
            }
            if let Some(want) = check["thick"].as_f64() {
                let end = |k: &str| bodies.first()?["bbox"][k][2].as_f64();
                if let (Some(lo), Some(hi)) = (end("min"), end("max"))
                    && (hi - lo - want).abs() > 0.01
                {
                    misses.push(format!("{} mm thick (found {} mm)", js_number(want), js_number(((hi - lo) * 1000.0).round() / 1000.0)));
                }
            }
            let now = volume_of(bodies);
            if let (Some(want), Some(tol)) = (check["volume_mm3"]["value"].as_f64(), check["volume_mm3"]["tolerance"].as_f64())
                && (now - want).abs() > tol
            {
                misses.push(format!("a total volume of {want} mm³{of} (found {now:.1})"));
            }
            // Where bodies sit: each box needs a body whose bounding box matches it.
            let tol = check["tolerance"].as_f64().unwrap_or(0.1);
            let wants = check["boxes"].as_array().map(Vec::as_slice).unwrap_or(&[]);
            for want in wants {
                if !bodies.iter().any(|b| box_fits(want, b, tol)) {
                    misses.push(match want["say"].as_str() {
                        Some(say) => say.into(),
                        None => side_off(want, wants, bodies, tol),
                    });
                }
            }
            // Which of several like places was changed: each moves the part's balance point its own way. With
            // the wrong amount of material that point is off as well, and the amount is what to say then.
            if let Some(want) = check["center_of_mass"]["at"].as_array()
                && misses.is_empty()
            {
                let tol = check["center_of_mass"]["tolerance"].as_f64().unwrap_or(0.01);
                let at = &bodies.first().unwrap_or(&Value::Null)["center_of_mass"];
                if !want.iter().enumerate().all(|(i, w)| w.is_null() || w.as_f64().zip(at[i].as_f64()).is_some_and(|(w, x)| (x - w).abs() <= tol)) {
                    misses.push(check["center_of_mass"]["say"].as_str().unwrap_or("the same change in the place the task names").into());
                }
            }
            if misses.is_empty() { pass() } else { fail(misses) }
        }
        "materials" => {
            // Every body's material and mass, from assembly.mass_properties (a body with none reads "Default").
            let all: Vec<&Value> = snap.mass["occurrences"]
                .as_array()
                .map(|o| o.iter().flat_map(|o| o["bodies"].as_array().map(Vec::as_slice).unwrap_or(&[])).collect())
                .unwrap_or_default();
            let tol = check["tolerance"].as_f64().unwrap_or(0.01);
            let mut misses = Vec::new();
            for (name, want) in check["bodies"].as_object().into_iter().flatten() {
                let Some(body) = all.iter().find(|b| b["name"] == name.as_str()) else {
                    misses.push(format!("a body named {name}"));
                    continue;
                };
                if let Some(m) = want["material"].as_str()
                    && body["material"] != m
                {
                    misses.push(format!("{name} made of {m} (now {})", body["material"].as_str().unwrap_or("none")));
                }
                if let Some(g) = want["mass_g"].as_f64() {
                    let now = body["mass_kg"].as_f64().map(|kg| kg * 1000.0);
                    if !now.is_some_and(|n| (n - g).abs() <= tol) {
                        let shown = now.map(|n| js_number((n * 1000.0).round() / 1000.0)).unwrap_or_else(|| "unknown".into());
                        misses.push(format!("{name} at {} g (now {shown})", js_number(g)));
                    }
                }
            }
            if misses.is_empty() { pass() } else { fail(misses) }
        }
        "interference" => {
            let report = &snap.interference;
            // Null: the plugin couldn't read it in this run (see lib.rs snapshot).
            if report.is_null() {
                return unknown();
            }
            let complete = report["unchecked"].as_array().is_some_and(|v| v.is_empty())
                && report["truncated"] != true && report["budget_exceeded"] != true;
            let Some(pairs) = report["interferences"].as_array().filter(|_| complete) else {
                return fail(vec!["a complete interference check".into()]);
            };
            if count_ok(&check["count"], pairs.len() as i64) {
                return pass();
            }
            let names: Vec<String> = pairs.iter().map(|p| format!("{} and {}", p["a"].as_str().unwrap_or("?"), p["b"].as_str().unwrap_or("?"))).collect();
            let now = if names.is_empty() { String::new() } else { format!(": {}", names.join(", ")) };
            fail(vec![format!("{} (found {}{now})", count_phrase(&check["count"], "overlapping pairs"), pairs.len())])
        }
        "sheet_rule" => {
            if snap.sheet_rules.is_null() { return unknown(); }
            let name = check["name"].as_str().unwrap_or_default();
            let Some(rule) = snap.sheet_rules["rules"].as_array().and_then(|a| a.iter().find(|r| r["rule"]["name"] == name)) else {
                return fail(vec![format!("a sheet rule named {name}")]);
            };
            let mut misses = Vec::new();
            for (key, said) in [("thickness", "Thickness"), ("bend_radius", "Bend Radius"), ("k_factor", "K Factor")] {
                let Some(want) = check[key].as_f64() else { continue };
                let got = rule["values"][key].as_f64().unwrap_or(0.0);
                if (got - want).abs() > 1e-6 {
                    misses.push(format!("{said} {} in {name} (now {})", js_number(want), js_number(got)));
                }
            }
            if misses.is_empty() { pass() } else { fail(misses) }
        }
        "exploded_view" => {
            if snap.explode.is_null() { return unknown(); }
            let view = snap.explode["views"].as_array().and_then(|vs| vs.iter().find(|v| v["name"] == check["name"]));
            let Some(view) = view else { return fail(vec!["a saved exploded view".into()]); };
            let mut missing: Vec<String> = Vec::new();
            let says = |plain: &str| check["say"].as_str().unwrap_or(plain).to_string();
            if let Some(shown) = check["shown"].as_bool() {
                if (snap.explode["shown"] == view["id"]) != shown { missing.push("exploded view visibility".into()); }
            }
            if let Some(expected) = check["moves"].as_object() {
                let actual = view["moves"].as_array().map(Vec::as_slice).unwrap_or(&[]);
                let components = snap.components["components"].as_array().map(Vec::as_slice).unwrap_or(&[]);
                let tolerance = check["tolerance"].as_f64().unwrap_or(0.1);
                let good = actual.len() == expected.len() && expected.iter().all(|(name, translation)| {
                    let id = components.iter().find(|c| c["name"].as_str() == Some(name)).map(|c| &c["occurrences"][0]["id"]);
                    id.is_some_and(|id| actual.iter().any(|m| &m[0] == id && (0..3).all(|j| match (m[1][j].as_f64(), translation[j].as_f64()) {
                        (Some(a), Some(b)) => (a-b).abs() <= tolerance, _ => false,
                    })))
                });
                if !good { missing.push(says("exploded component moves")); }
            }
            if let Some(wanted) = check["translations"].as_array() {
                let mut remaining: Vec<_> = view["moves"].as_array().map(|a| a.iter().map(|m| m[1].clone()).collect()).unwrap_or_default();
                let mut good = remaining.len() == wanted.len();
                let tolerance = check["tolerance"].as_f64().unwrap_or(0.1);
                for w in wanted {
                    let index = remaining.iter().position(|v| (0..3).all(|j| match (v[j].as_f64(), w[j].as_f64()) {
                        (Some(a), Some(b)) => (a-b).abs() <= tolerance, _ => false,
                    }));
                    if let Some(i) = index { remaining.remove(i); } else { good = false; }
                }
                // The lesson's own words once, also when both are off.
                let said = says("exploded view translations");
                if !good && !missing.contains(&said) { missing.push(said); }
            }
            Verdict { ok: Some(missing.is_empty()), missing }
        }
        "drawing" => {
            // The open drawing, from drawing.inspect: its views by kind, its dimensions and its title block.
            // Null: the plugin couldn't read it in this run (see lib.rs open_drawing).
            if snap.drawing.is_null() {
                return unknown();
            }
            let Some(sheets) = snap.drawing["sheets"].as_array() else {
                return fail(vec!["an open drawing".into()]);
            };
            let views: Vec<&Value> = sheets.iter().flat_map(|s| s["views"].as_array().map(Vec::as_slice).unwrap_or(&[])).collect();
            let mut misses = Vec::new();
            let mut kinds: Vec<(&String, &Value)> = check["views"].as_object().into_iter().flatten().collect();
            kinds.sort_by(|a, b| a.0.cmp(b.0));
            for (kind, spec) in kinds {
                let n = views.iter().filter(|v| v["kind"] == kind.as_str()).count() as i64;
                if !count_ok(spec, n) {
                    let shown = spec["equals"].as_i64().or(spec["max"].as_i64()).or(spec["min"].as_i64()).unwrap_or(0);
                    misses.push(format!("{} {kind} view{} (found {n})", describe_count(spec), if shown == 1 { "" } else { "s" }));
                }
            }
            if check["broken_views"].is_object() {
                let n = views.iter().filter(|v| v["breaks"]["breaks"].as_array().is_some_and(|b| !b.is_empty())).count() as i64;
                if !count_ok(&check["broken_views"], n) {
                    misses.push(format!("{} (found {n})", count_phrase(&check["broken_views"], "broken views")));
                }
            }
            if check["dimensions"].is_object() {
                let n: i64 = views.iter().map(|v| v["dimensions"].as_array().map_or(0, |d| d.len() as i64)).sum();
                if !count_ok(&check["dimensions"], n) {
                    misses.push(format!("{} (found {n})", count_phrase(&check["dimensions"], "dimensions")));
                }
            }
            let rows: i64 = snap.drawing["parts_lists"].as_array().into_iter().flatten()
                .map(|l| l["ballooned"].as_array().map_or(0, |r| r.len() as i64)).sum();
            let balloons: i64 = views.iter().map(|v| v["balloons"].as_array().map_or(0, |b| b.len() as i64)).sum();
            for (key, n, label) in [("parts_list_rows", rows, "parts list rows"), ("balloons", balloons, "balloons")] {
                if check[key].is_object() && !count_ok(&check[key], n) {
                    misses.push(format!("{} (found {n})", count_phrase(&check[key], label)));
                }
            }
            // Whether something asked for couldn't be read: then nothing missing is no pass yet.
            let mut unread = false;
            if check["balloons_on"].is_object() || check["balloon_rows"].is_object() {
                let lists = list(&snap.drawing["parts_lists"]);
                let read: Vec<&[Value]> = lists.iter().filter_map(|l| l["ballooned"].as_array()).map(Vec::as_slice).collect();
                if lists.is_empty() {
                    misses.push("a parts list".into());
                } else if read.is_empty() {
                    unread = true;
                } else {
                    for (item, spec) in check["balloon_rows"].as_object().map(sorted).unwrap_or_default() {
                        let n = pointing(&read, std::slice::from_ref(item));
                        if !count_ok(spec, n) {
                            misses.push(balloon_miss(&format!("row {item} of the parts list"), spec, n));
                        }
                    }
                    // The bill of materials numbers its rows as a parts list does. A list with other numbers says nothing here.
                    let bom = snap.drawing["bom"].as_array();
                    let same: Vec<&[Value]> = read.iter().copied().filter(|rows| bom.is_some_and(|b| row_numbers(b) == row_numbers(rows))).collect();
                    if let (Some(wanted), Some(bom)) = (check["balloons_on"].as_object(), bom.filter(|_| !same.is_empty())) {
                        for (name, spec) in sorted(wanted) {
                            let items: Vec<String> = bom.iter().filter(|r| r["definition"].as_str().is_some_and(|d| d.split("; ").any(|p| p == name))).map(row_item).collect();
                            let n = pointing(&same, &items);
                            if items.is_empty() {
                                misses.push(format!("{name} in the parts list"));
                            } else if !count_ok(spec, n) {
                                misses.push(balloon_miss(name, spec, n));
                            }
                        }
                    } else if check["balloons_on"].is_object() {
                        unread = true;
                    }
                }
            }
            for (label, spec) in check["dimensions_in"].as_object().map(sorted).unwrap_or_default() {
                let there: Vec<&Value> = views.iter().copied().filter(|v| v["label"] == label.as_str()).collect();
                let n = different_sizes(&shown_sizes(&there));
                if sizes_unread(&there) {
                    unread = true;
                } else if !count_ok(spec, n) {
                    misses.push(format!("in the view {label}, {} different size{} (found {n})", describe_count(spec), if counted(spec) == 1 { "" } else { "s" }));
                }
            }
            if let Some(wants) = check["sizes"].as_array() {
                let shown = shown_sizes(&views);
                let without = sizes_without(wants, &shown);
                if !without.is_empty() && sizes_unread(&views) {
                    unread = true;
                } else {
                    misses.extend(without.into_iter().map(size_miss));
                }
            }
            for (key, kind) in [("sections", "section"), ("details", "detail")] {
                for want in list(&check[key]) {
                    let made: Vec<&Value> = views.iter().copied().filter(|v| v["kind"] == kind).collect();
                    let judged: Vec<Option<String>> = made
                        .iter()
                        .filter_map(|v| {
                            let parent = views.iter().find(|p| p["id"] == v["parent"] && !p["id"].is_null())?;
                            (parent["label"] == want["of"]).then(|| view_miss(want, v, parent))
                        })
                        .collect();
                    if judged.iter().any(|m| m.as_deref() == Some("")) {
                        continue;
                    }
                    if judged.iter().any(Option::is_none) {
                        unread = true;
                        continue;
                    }
                    let ours = judged.into_iter().flatten().next().unwrap_or_else(|| format!("a {kind} view made from the view {}", want["of"].as_str().unwrap_or_default()));
                    misses.push(if made.is_empty() { ours } else { told(want, || ours) });
                }
            }
            let cells = sheets.first().and_then(|s| s["title_block_cells"].as_array()).map(Vec::as_slice).unwrap_or(&[]);
            let mut wanted: Vec<(&String, &Value)> = check["title_block"].as_object().into_iter().flatten().collect();
            wanted.sort_by(|a, b| a.0.cmp(b.0));
            for (name, want) in wanted {
                let want = want.as_str().unwrap_or("");
                let now = cells.iter().find(|c| c["name"] == name.as_str()).and_then(|c| c["text"].as_str()).unwrap_or("");
                if now != want {
                    misses.push(format!("{} \"{want}\" in the title block (now \"{now}\")", name.replace('_', " ")));
                }
            }
            match (misses.is_empty(), unread) {
                (false, _) => fail(misses),
                (true, true) => unknown(),
                (true, false) => pass(),
            }
        }
        "holes" => {
            let found = snap.holes["holes"].as_array().map(Vec::as_slice).unwrap_or(&[]);
            let tol = check["tolerance"].as_f64().unwrap_or(0.1);
            let mut misses = Vec::new();
            for want in check["holes"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
                if found.iter().any(|h| hole_misfit(want, h, tol).is_none()) {
                    continue;
                }
                if let Some(say) = want["say"].as_str() {
                    misses.push(say.into());
                } else {
                    let at = numbers(&want["center"]);
                    let d = want["diameter"].as_f64().unwrap_or(f64::NAN);
                    let cb = &want["counterbore"];
                    let place = at.iter().map(|v| js_number(*v)).collect::<Vec<_>>().join(", ");
                    let recess = if cb.is_null() { String::new() } else { format!(" with an {} mm counterbore {} mm deep", js_number(cb["diameter"].as_f64().unwrap_or(0.0)), js_number(cb["depth"].as_f64().unwrap_or(0.0))) };
                    let what = match want["thread"].as_str() {
                        Some(t) => format!("an {t} tapped hole ({} mm drill)", js_number(d)),
                        None => format!("a {} mm hole", js_number(d)),
                    };
                    misses.push(format!("{what}{recess} at ({place})"));
                }
            }
            if misses.is_empty() { pass() } else { fail(misses) }
        }
        "parameters" => {
            let list = snap.parameters["parameters"].as_array().map(Vec::as_slice).unwrap_or(&[]);
            let mut misses = Vec::new();
            if let Some(values) = check["values"].as_object() {
                for (name, want) in values {
                    let want = want.as_f64().unwrap_or(f64::NAN);
                    match list.iter().find(|p| p["name"] == name.as_str()) {
                        None => misses.push(format!("a parameter named {name}")),
                        Some(p) => {
                            let got = p["value"].as_f64().unwrap_or(f64::NAN);
                            if !((got - want).abs() <= 1e-6) {
                                misses.push(format!("{name} = {} (now {})", js_number(want), p["value"]));
                            }
                        }
                    }
                }
            }
            // `units`: 60 in mm is no angle, though the number is right.
            for (name, want) in check["units"].as_object().map(sorted).unwrap_or_default() {
                match list.iter().find(|p| p["name"] == name.as_str()) {
                    Some(p) if p["unit"] == *want => {}
                    Some(p) => misses.push(format!("{name} in {} (now {})", want.as_str().unwrap_or_default(), p["unit"].as_str().filter(|u| !u.is_empty()).unwrap_or("no unit"))),
                    None if check["values"][name.as_str()].is_null() => misses.push(format!("a parameter named {name}")),
                    None => {}
                }
            }
            let rows: Vec<&str> = snap.config["rows"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter().filter_map(|r| r["name"].as_str()).collect();
            for name in check["config_rows"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter().filter_map(Value::as_str) {
                if !rows.contains(&name) {
                    misses.push(format!("a configuration row named {name}"));
                }
            }
            // `config_values`: what each row sets, by parameter name.
            if let Some(wants) = check["config_values"].as_object() {
                for (name, cells) in sorted(wants) {
                    let row = snap.config["rows"].as_array().and_then(|a| a.iter().find(|r| r["name"] == name.as_str()));
                    let (Some(row), Some(cells)) = (row, cells.as_object()) else { continue };
                    for (param, want) in sorted(cells) {
                        let want = want.as_f64().unwrap_or(0.0);
                        match row["values"][format!("param:{param}")].as_str() {
                            None => misses.push(format!("a {param} column")),
                            Some(text) if typed_number(text).is_some_and(|got| (got - want).abs() > 1e-6) => misses.push(format!("{param} = {} in {name} (now {text})", js_number(want))),
                            _ => {}
                        }
                    }
                }
            }
            if let Some(want) = check["active_config"].as_str()
                && snap.config["active"].as_str() != Some(want)
            {
                misses.push(format!("configuration {want} active (now {})", snap.config["active"].as_str().unwrap_or("none")));
            }
            if misses.is_empty() { pass() } else { fail(misses) }
        }
        "assembly" => {
            let comps = snap.components["components"].as_array().map(Vec::as_slice).unwrap_or(&[]);
            let placed: Vec<&Value> = comps.iter().flat_map(|c| c["children"].as_array().map(Vec::as_slice).unwrap_or(&[]).iter()).collect();
            let mut misses = Vec::new();
            if let Some(wanted) = check["components"].as_object() {
                for (name, want) in wanted {
                    let Some(comp) = comps.iter().find(|c| c["name"] == name.as_str()) else {
                        misses.push(format!("a component named {name}"));
                        continue;
                    };
                    if let Some(g) = want["grounded"].as_bool() {
                        let ok = placed.iter().any(|o| o["component"] == comp["id"] && o["grounded"].as_bool().unwrap_or(false) == g);
                        if !ok {
                            misses.push(told(want, || if g { format!("Ground for {name}, so that it keeps its place") } else { format!("{name} without Ground, so that it can move") }));
                        }
                    }
                }
            }
            let joints = snap.joints["joints"].as_array().map(Vec::as_slice).unwrap_or(&[]);
            for want in check["joints"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
                let ty = want["type"].as_str().unwrap_or_default();
                let name = want["name"].as_str();
                let named: Vec<&Value> = joints.iter().filter(|j| name.is_none_or(|n| j["name"] == n)).collect();
                let label = name.map(str::to_string).unwrap_or_else(|| format!("a {ty} joint"));
                if let Some(n) = name
                    && named.is_empty()
                {
                    misses.push(format!("a joint named {n}"));
                    continue;
                }
                let typed: Vec<&&Value> = named.iter().filter(|j| j["type"] == ty && j["suppressed"] != true).collect();
                if typed.is_empty() {
                    misses.push(match name {
                        Some(n) => format!("{n} as a {ty} joint"),
                        None => label,
                    });
                    continue;
                }
                // One and the same joint has to have all of it, so each rule leaves fewer to choose from.
                let mut left = typed;
                let mut wrong = None;
                for (message, test) in joint_rules(want, comps, &label) {
                    left.retain(|j| test(**j));
                    if left.is_empty() {
                        wrong = Some(told(want, || message));
                        break;
                    }
                }
                if let Some(wrong) = wrong {
                    misses.push(wrong);
                    continue;
                }
                if let Some(want_angle) = want["angle"].as_f64() {
                    let angle = |j: &Value| j["values"].as_array().and_then(|v| v.iter().find(|x| x["name"] == "angle")).and_then(|x| x["value"].as_f64());
                    if !left.iter().any(|j| angle(j).is_some_and(|a| (a - want_angle).abs() <= 0.01)) {
                        let now = angle(left[0]).map(js_number).unwrap_or_else(|| "unknown".into());
                        misses.push(format!("{label} at {}° (now {now})", js_number(want_angle)));
                    }
                }
            }
            for want in list(&check["links"]) {
                let (one, other) = (want["joints"][0].as_str().unwrap_or_default(), want["joints"][1].as_str().unwrap_or_default());
                let named = |id: &Value| joints.iter().find(|j| &j["id"] == id).and_then(|j| j["name"].as_str());
                // Which joint drives makes no difference to how they move, only to how the link is written.
                let links: Vec<(f64, bool)> = list(&snap.joints["links"])
                    .iter()
                    .filter_map(|l| {
                        let (a, b, ratio) = (named(&l["a"])?, named(&l["b"])?, l["ratio"].as_f64().unwrap_or(0.0));
                        // The ratio of one with an error can't be worked out now.
                        let works = l["error"].is_null();
                        if a == one && b == other {
                            Some((ratio, works))
                        } else if a == other && b == one {
                            Some((if ratio == 0.0 { 0.0 } else { 1.0 / ratio }, works))
                        } else {
                            None
                        }
                    })
                    .collect();
                let ratios: Vec<f64> = links.iter().filter(|l| l.1).map(|l| l.0).collect();
                if links.is_empty() {
                    misses.push(format!("{one} linked with {other}"));
                } else if ratios.is_empty() {
                    misses.push(format!("{one} linked with {other} without an error"));
                } else if let Some(asked) = want["ratio"].as_f64()
                    && !ratios.iter().any(|r| (r - asked).abs() <= 0.001)
                {
                    let way = if asked < 0.0 { "the other way" } else { "the same way" };
                    misses.push(told(want, || format!("{other} turning {} times as far as {one}, {way}", js_number(asked.abs()))));
                }
            }
            if misses.is_empty() { pass() } else { fail(misses) }
        }
        _ => unknown(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_view_nearly_along_the_asked_line_hides_its_mark() {
        use serde_json::json;
        let front = json!({"kind": "camera_view", "view": "front"});
        assert!(marks_overlap(&front, &json!({"yaw": 0.3, "pitch": 0.1})));
        assert!(marks_overlap(&front, &json!({"yaw": 3.1, "pitch": 0.0})), "from the other side it hides, too");
        assert!(!marks_overlap(&front, &json!({"yaw": -0.785, "pitch": 0.6})), "not from the corner a design opens with");
        assert!(!marks_overlap(&json!({"kind": "camera_view", "view": "top"}), &json!({"yaw": 0.0, "pitch": 1.4})));
        assert!(!marks_overlap(&front, &Value::Null));
    }

    /// What a sketch check reads has to be asked for, or the reader leaves it out.
    #[test]
    fn a_sketch_check_asks_for_what_it_reads() {
        use serde_json::json;
        let of = |key: &str, value: Value| {
            let mut check = json!({"kind": "sketch"});
            check[key] = value;
            // Inside a choice, as well.
            let n = needs(&json!({"any": [{"kind": "bodies"}, {"all": [check]}]}));
            (n.places, n.plane, n.constraints, n.profiles)
        };
        for key in ["lines", "circles", "arcs", "dof"] {
            assert_eq!(of(key, json!({"min": 1})), (false, false, false, false), "{key}");
        }
        assert_eq!(of("texts", json!({"A": 5})), (false, false, false, false));
        assert_eq!(of("radii", json!([5])), (false, false, false, false));
        assert_eq!(of("plane", json!("XY")), (false, true, false, false));
        assert_eq!(of("points", json!([[0, 0]])), (true, false, false, false));
        assert_eq!(of("center", json!({"at": [0, 0]})), (true, true, false, false));
        assert_eq!(of("outline", json!({"left": {"min": 0}})), (true, true, false, false));
        assert_eq!(of("touches_part", json!(true)), (true, true, false, false));
        for key in ["dimensions", "sizes", "expressions", "angles", "constraints"] {
            assert_eq!(of(key, json!([1])), (false, false, true, false), "{key}");
        }
        assert_eq!(of("profiles", json!({"min": 1})), (false, false, false, true));
        assert_eq!(of("circle", json!("inside")), (false, false, false, true));
        let moved = needs(&json!({"kind": "sketch_moved"}));
        assert!(moved.sketches && moved.places && !moved.every_sketch);
    }

    #[test]
    fn what_a_step_changed_is_not_asked_of_a_design_opened_again() {
        use serde_json::json;
        let check = json!({"kind": "bodies", "body": 2, "volume_change": "less", "volume_by": {"value": -20.5, "tolerance": 1}});
        assert_eq!(lasting(&check), Some(json!({"kind": "bodies", "body": 2})));
    }

    #[test]
    fn a_size_on_a_line_and_an_open_path_are_work_and_a_slanted_sheet_is_not() {
        use serde_json::json;
        assert!(tells_of_work(&json!({"kind": "sketch", "size_on": {"size": 50, "line": [[0, 0], [0, 50]], "tolerance": 4, "say": "On the left line."}})));
        assert!(tells_of_work(&json!({"kind": "sketch", "loose_ends": {"equals": 2}})));
        assert!(!tells_of_work(&json!({"kind": "sketch", "loose_ends": {"equals": 0}})), "an empty sketch has none either");
        assert!(starts_sketch(&json!({"kind": "sketch", "active": true, "plane": "XY", "tilt": 45})));
    }

    #[test]
    fn a_body_that_could_not_be_measured_leaves_the_start_unknown() {
        use serde_json::json;
        let with = |bodies: Value| volume(&Snapshot { inspect: json!({"bodies": bodies}), ..Default::default() });
        assert_eq!(with(json!([{"name": "Body1", "volume_mm3": 1000}, {"name": "Skin", "closed": false, "volume_mm3": null}])), Some(1000.0));
        assert_eq!(with(json!([{"name": "Body1", "volume_mm3": 1000}, {"name": "Body2", "error": "no"}])), None);
        assert_eq!(with(json!([])), Some(0.0));
    }

    #[test]
    fn shared_checker_cases() {
        let cases: Vec<Value> = serde_json::from_str(include_str!("../../../test/check-cases.json"))
            .expect("valid shared checker cases");
        for case in cases {
            let name = case["name"].as_str().expect("case name");
            let snapshot = Snapshot {
                camera: case["camera"].clone(),
                inspect: case["snapshot"]["inspect"].clone(),
                sketches: case["snapshot"]["sketches"].as_array().cloned().unwrap_or_default(),
                parameters: case["snapshot"]["parameters"].clone(),
                holes: case["snapshot"]["holes"].clone(),
                config: case["snapshot"]["config"].clone(),
                components: case["snapshot"]["components"].clone(),
                joints: case["snapshot"]["joints"].clone(),
                mass: case["snapshot"]["mass"].clone(),
                explode: case["snapshot"]["explode"].clone(),
                sheet_rules: case["snapshot"]["sheet_rules"].clone(),
                definitions: case["snapshot"]["definitions"].as_array().cloned().unwrap_or_default(),
                drawing: case["snapshot"]["drawing"].clone(),
                interference: case["snapshot"]["interference"].clone(),
            };
            let mut check = case["check"].clone();
            if check["kind"] == "camera_moved" && case["base_camera"].is_object() {
                check["from"] = case["base_camera"].clone();
            }
            if check["kind"] == "sketch_moved" {
                check["from"] = case["base_ends"].clone();
            }
            let verdict = evaluate(&check, &snapshot, case["base_volume"].as_f64());
            let expected_ok = case.get("rust_ok").unwrap_or(&case["expect"]["ok"]).as_bool();
            assert_eq!(verdict.ok, expected_ok, "{name}: ok");
            // Camera checks cannot report missing view changes in the plugin.
            let expected_missing: Vec<String> = if case.get("rust_ok").is_some() && expected_ok.is_none() {
                vec![]
            } else {
                serde_json::from_value(case["expect"]["missing"].clone()).expect("missing strings")
            };
            assert_eq!(verdict.missing, expected_missing, "{name}: missing");
            // `told`: the sentence the panel makes of it. The other checker has no panel, and skips this.
            if let Some(told) = case["told"].as_str() {
                assert_eq!(crate::needed(&verdict.missing, case["base_volume"].as_f64(), &check, &snapshot), told, "{name}: told");
            }
        }
    }
}
