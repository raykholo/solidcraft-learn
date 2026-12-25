//! What a check found missing, as something a beginner can act on: what is off, which way, and what to click.
//! The checkers' own words (`checks.rs`) carry coordinates and inner names, so that both can be compared; here
//! the design itself tells the rest. Directions are those of the part seen from the front, and of a sketch seen
//! straight on.

use serde_json::Value;

use crate::checks::{self, Misfit, Snapshot};

const LEFT_RIGHT: [&str; 2] = ["left", "right"];
const PART: [[&str; 2]; 3] = [LEFT_RIGHT, ["to the front", "to the back"], ["low", "high"]];
const SHEET: [[&str; 2]; 2] = [LEFT_RIGHT, ["low", "high"]];

/// A length or an angle as a person writes it: at most two decimals.
fn short(n: f64) -> String {
    let n = (n * 100.0).round() / 100.0;
    if n == 0.0 { "0".into() } else { format!("{n}") }
}

/// The same for a number that comes as text, with its unit if it has one.
fn tidy(text: &str) -> String {
    text.parse::<f64>().map_or_else(|_| text.to_string(), short)
}

fn list<'a>(v: &'a Value) -> &'a [Value] {
    v.as_array().map(Vec::as_slice).unwrap_or(&[])
}

/// The single checks in a check, in order.
fn leaves<'a>(check: &'a Value, out: &mut Vec<&'a Value>) {
    for key in ["all", "any"] {
        list(&check[key]).iter().for_each(|c| leaves(c, out));
    }
    if check["kind"].is_string() {
        out.push(check);
    }
}

fn of_kind<'a>(check: &'a Value, kind: &str) -> Vec<&'a Value> {
    let mut all = Vec::new();
    leaves(check, &mut all);
    all.retain(|c| c["kind"] == kind);
    all
}

/// "5 mm too far right and 3 mm too low": the two directions that are off the most. None when nothing is.
fn way(off: &[f64], words: &[[&str; 2]], tol: f64) -> Option<String> {
    let mut far: Vec<(f64, &str)> = off.iter().zip(words).filter(|(d, _)| d.abs() > tol).map(|(d, w)| (d.abs(), w[usize::from(*d > 0.0)])).collect();
    far.sort_by(|a, b| b.0.total_cmp(&a.0));
    let told: Vec<String> = far.iter().take(2).map(|(d, w)| format!("{} mm too {}{w}", short(*d), if ["low", "high"].contains(w) { "" } else { "far " })).collect();
    (!told.is_empty()).then(|| told.join(" and "))
}

/// Whether the checker's words name a hole and its place, also when a thread or a counterbore stands between the two.
pub fn names_hole(first: &str) -> bool {
    first.split(" hole").skip(1).any(|rest| rest.contains(" at ("))
}

/// Said when we can't tell which hole is the one the learner just made.
pub const SOME_HOLE: &str = "Not quite: a hole isn't where it should be. Compare the distances with the task; the Undo arrow at the top takes back your last step.";

/// The first of several ways to do a step ("one of: a, b | c"), and of that the first thing that is missing.
pub fn first_way(ways: &str) -> &str {
    let one = ways.split(" | ").next().unwrap_or(ways);
    // The lesson's own sentences may hold commas.
    if one.starts_with(char::is_uppercase) {
        if let Some(end) = one.find("., ") {
            return &one[..=end];
        }
        if one.ends_with('.') {
            return one;
        }
    }
    let mut depth = 0;
    for (i, c) in one.char_indices() {
        match c {
            '(' => depth += 1,
            ')' => depth -= 1,
            ',' if depth == 0 => return &one[..i],
            _ => {}
        }
    }
    one
}

/// Where a body is, or how big, against the place the check wants one.
pub fn body(check: &Value, seen: &Snapshot) -> String {
    let bodies = list(&seen.inspect["bodies"]);
    for part in of_kind(check, "bodies") {
        let tol = part["tolerance"].as_f64().unwrap_or(0.1);
        let wants = list(&part["boxes"]);
        let Some(want) = wants.iter().find(|w| w["say"].is_null() && !bodies.iter().any(|b| checks::box_fits(w, b, tol))) else { continue };
        let end = |v: &Value, i: usize| v[i].as_f64().unwrap_or(0.0);
        let off = |b: &Value, k: &str| [0, 1, 2].map(|i| end(&b["bbox"][k], i) - end(&want[k], i));
        let far = |b: &Value| off(b, "min").iter().chain(&off(b, "max")).map(|d| d.abs()).sum::<f64>();
        // One that is right where it is belongs to another place.
        let mut loose: Vec<&Value> = bodies.iter().filter(|b| b["bbox"].is_object() && !wants.iter().any(|w| checks::box_fits(w, b, tol))).collect();
        loose.sort_by(|a, b| far(a).total_cmp(&far(b)));
        let Some(&near) = loose.first() else {
            return "Still needed: one more part, in the place the task gives. Do the step again and compare its numbers.".into();
        };
        // A check may leave out the bodies of earlier steps, and those are right as they are. So one is blamed only when
        // no other is about as near.
        if loose.get(1).is_some_and(|other| far(other) < 2.0 * far(near)) {
            break;
        }
        let name = if bodies.len() == 1 { "the part" } else { near["name"].as_str().unwrap_or("one part") };
        let (lo, hi) = (off(near, "min"), off(near, "max"));
        // A size within what the check allows is right, even when it isn't exact.
        let grown = [0, 1, 2].map(|i: usize| if lo[i].abs().max(hi[i].abs()) > tol { hi[i] - lo[i] } else { 0.0 });
        let worst = [0, 1, 2].into_iter().max_by(|&a, &b| grown[a].abs().total_cmp(&grown[b].abs())).unwrap_or(0);
        if grown[worst].abs() > tol {
            let size = end(&want["max"], worst) - end(&want["min"], worst);
            let across = ["wide", "from front to back", "tall"][worst];
            // One end is right and the other isn't: that is where to look.
            let side = match (lo[worst].abs() > tol, hi[worst].abs() > tol) {
                (true, false) => Some((["left side", "front", "bottom"][worst], lo[worst] < 0.0)),
                (false, true) => Some((["right side", "back", "top"][worst], hi[worst] > 0.0)),
                _ => None,
            };
            let place = side.map_or(String::new(), |(side, over)| format!(" Its {side} {}.", if over { "goes too far" } else { "stops short" }));
            return format!("Not quite: {name} is {} mm {across}, and it should be {} mm.{place} Double-click the last icon in History and compare its numbers with the task.", short(size + grown[worst]), short(size));
        }
        // The size is right, so both ends are off by about the same.
        let moved = [0, 1, 2].map(|i| if lo[i].abs() > hi[i].abs() { lo[i] } else { hi[i] });
        if let Some(way) = way(&moved, &PART, tol) {
            return format!("Not quite: {name} is {way}. Click the Undo arrow at the top until your try is gone, then do it again and compare where it starts and which way it goes.");
        }
    }
    "Not quite: a part isn't as big as it should be, or not in its place. Click the Undo arrow at the top until your try is gone, then pick only the shape the task names, and compare its sizes.".into()
}

/// What is wrong with the hole that comes nearest to the one the check wants. `first`: the checker's words for that one.
pub fn hole(first: &str, check: &Value, seen: &Snapshot) -> String {
    let found = list(&seen.holes["holes"]);
    for part in of_kind(check, "holes") {
        let tol = part["tolerance"].as_f64().unwrap_or(0.1);
        let wants = list(&part["holes"]);
        let fits = |w: &Value, h: &Value| checks::hole_misfit(w, h, tol).is_none();
        let Some(want) = wants.iter().find(|w| w["say"].is_null() && !found.iter().any(|h| fits(w, h))) else { continue };
        let off = |h: &Value| -> Vec<f64> { list(&want["center"]).iter().enumerate().map(|(i, w)| h["center"][i].as_f64().unwrap_or(0.0) - w.as_f64().unwrap_or(0.0)).collect() };
        let far = |h: &Value| off(h).iter().map(|d| d * d).sum::<f64>();
        let mut loose: Vec<&Value> = found.iter().filter(|h| !wants.iter().any(|w| fits(w, h))).collect();
        loose.sort_by(|a, b| far(a).total_cmp(&far(b)));
        let Some(&near) = loose.first() else { break };
        // As with bodies: the holes of earlier steps may be missing from the check. `far` is squared here, so 4 is twice
        // the distance.
        let misfit = checks::hole_misfit(want, near, tol);
        if misfit == Some(Misfit::Place) && loose.get(1).is_some_and(|other| far(other) < 4.0 * far(near)) {
            return SOME_HOLE.into();
        }
        let size = |v: &Value| short(v.as_f64().unwrap_or(0.0));
        let wrong = match misfit {
            Some(Misfit::Diameter) => format!("the hole is {} mm across, and it should be {} mm", size(&near["diameter"]), size(&want["diameter"])),
            Some(Misfit::Countersink) => format!("the hole should widen to a cone {} mm across, at {} degrees (Countersink)", size(&want["countersink"]["diameter"]), size(&want["countersink"]["angle_deg"])),
            Some(Misfit::Counterbore) => format!("the hole should have a step {} mm across and {} mm deep (Counterbore)", size(&want["counterbore"]["diameter"]), size(&want["counterbore"]["depth"])),
            Some(Misfit::Thread) => format!("the hole should have an {} thread", want["thread"].as_str().unwrap_or_default()),
            _ => {
                let off = off(near);
                let height = off.get(2).copied().unwrap_or(0.0);
                let wrong = if off.iter().take(2).any(|d| d.abs() > tol) {
                    format!("a hole is {}", way(&off, &PART, tol).unwrap_or_default())
                } else {
                    // Right as seen from above, but begun on another face, or higher or lower on a wall.
                    format!("a hole begins {} mm too {}, maybe on another face", short(height.abs()), PART[2][usize::from(height > 0.0)])
                };
                return format!("Not quite: {wrong}. Click the Undo arrow at the top until it is gone, then make it again and compare the place with the task.");
            }
        };
        return format!("Not quite: {wrong}. Change it with a double-click on its icon in History.");
    }
    let what = first.split(" at (").next().unwrap_or(first);
    format!("Still needed: {what}. Compare the place with the task.")
}

/// Which end or center of the drawing is off, and which way.
pub fn sketch_place(first: &str, check: &Value, seen: &Snapshot) -> String {
    if first.starts_with("two ends") {
        return "Not quite: two lines should meet in one corner, and they don't. Drag the end of one onto the end of the other until they join.".into();
    }
    const AGAIN: &str = "Drag it to its place, or click the Undo arrow at the top and draw it again.";
    let at = |p: &Value| Some((p[0].as_f64()?, p[1].as_f64()?));
    for part in of_kind(check, "sketch") {
        // The sketch this was said about, and only the check that said it.
        let Some((sketch, misses)) = checks::judged_sketch(part, seen) else { continue };
        if !misses.iter().any(|m| m == first) {
            continue;
        }
        let mut free: Vec<((f64, f64), &str)> = checks::own_curves(sketch)
            .into_iter()
            .flat_map(|c| [("start_at", "one end"), ("end_at", "one end"), ("center_at", "one center")].map(|(k, what)| at(&c[k]).map(|p| (p, what))))
            .flatten()
            .collect();
        // As the checker does it: each place takes one of them, and what is left over is out of place.
        let mut absent = Vec::new();
        for want in list(&part["points"]).iter().filter_map(at) {
            match free.iter().position(|(p, _)| (p.0 - want.0).abs() <= 0.05 && (p.1 - want.1).abs() <= 0.05) {
                Some(i) => { free.remove(i); }
                None => absent.push(want),
            }
        }
        let Some(want) = absent.first() else { continue };
        let far = |p: (f64, f64)| (p.0 - want.0).hypot(p.1 - want.1);
        let Some((near, what)) = free.into_iter().min_by(|a, b| far(a.0).total_cmp(&far(b.0))) else {
            return "Still needed: a line or circle that reaches the place the task gives.".into();
        };
        let told = in_sheet(&sketch["plane"], near.0 - want.0, near.1 - want.1).and_then(|off| way(&off, &SHEET, 0.05));
        return format!("Not quite: {what} is {}. {AGAIN}", told.unwrap_or_else(|| "in the wrong place".into()));
    }
    format!("Not quite: one end or center is in the wrong place. {AGAIN}")
}

/// A step in a sketch as across and up. Its own axes may point any way, so it goes by the design's. None on a sheet
/// at a slant or seen from below, where we can't tell how the learner sees it.
fn in_sheet(plane: &Value, u: f64, v: f64) -> Option<[f64; 2]> {
    let axis = |k: &str| [0, 1, 2].map(|i| plane[k][i].as_f64().unwrap_or(0.0));
    let (x, y) = (axis("x_dir"), axis("y_dir"));
    let lies: Vec<usize> = (0..3).filter(|&i| x[i].abs().max(y[i].abs()) > 0.999).collect();
    let [across, up] = lies[..] else { return None };
    let from_below = (across, up) == (0, 1) && x[0] * y[1] - x[1] * y[0] < 0.0;
    (!from_below).then(|| [across, up].map(|i| u * x[i] + v * y[i]))
}

/// The parts of an exploded view: too close together, too far apart, or neither.
fn exploded(check: &Value, seen: &Snapshot) -> String {
    let long = |v: &Value| (0..3).map(|i| v[i].as_f64().unwrap_or(0.0).powi(2)).sum::<f64>().sqrt();
    let told = of_kind(check, "exploded_view").into_iter().find_map(|c| {
        let view = list(&seen.explode["views"]).iter().find(|v| v["name"] == c["name"])?;
        let moves = list(&view["moves"]);
        let mut want: Vec<f64> = c["moves"].as_object().map(|m| m.values().map(long).collect()).unwrap_or_default();
        if want.is_empty() {
            want = list(&c["translations"]).iter().map(long).collect();
        }
        let (want, got) = (want.iter().sum::<f64>(), moves.iter().map(|m| long(&m[1])).sum::<f64>());
        Some(if got < want * 0.99 {
            "the parts are too close together"
        } else if got > want * 1.01 {
            "the parts are too far apart"
        } else {
            "the parts moved another way than they should"
        })
    });
    format!("Not quite: {}. Click the Undo arrow at the top until this exploded view is gone, then make it again and compare the Explode number.", told.unwrap_or("the parts moved another way than they should"))
}

/// Everything the checkers name in words of their own, told by what is there now. None: the words will do as they are.
pub fn said(first: &str, check: &Value, seen: &Snapshot) -> Option<String> {
    if let Some((want, now)) = first.strip_suffix(')').and_then(|m| m.split_once(" (now ")) {
        return Some(now_told(want, now));
    }
    Some(match first {
        "a complete interference check" => "Not quite: the search for overlaps didn't get through. Press Next to run it again.".into(),
        "a saved exploded view" => "Still needed: an exploded view with the name in the task. Compare how it is spelled, too.".into(),
        "exploded view visibility" => {
            if of_kind(check, "exploded_view").iter().any(|c| c["shown"] == true) {
                "Still to do: the parts should be shown apart. Open the command Show Exploded View and pick the view the task names.".into()
            } else {
                "Still to do: the parts should be back together. Open the command Show Exploded View and pick none.".into()
            }
        }
        "exploded component moves" | "exploded view translations" => exploded(check, seen),
        "an open drawing" => "Still needed: a drawing. Drawings have a workspace of their own: open it, and make a drawing there.".into(),
        "the sketch finished" => "Still to do: click Finish Sketch, then press Next.".into(),
        "fully defined" => LOOSE.into(),
        "not fully defined" => "Not quite: nothing in the sketch can move any more, and here something should. Click the Undo arrow at the top to take back the last size.".into(),
        _ if first.starts_with("a point at (") || first.starts_with("two ends that meet at (") => sketch_place(first, check, seen),
        _ => return features(first).or_else(|| names(first)),
    })
}

const LOOSE: &str = "Not quite: part of the sketch can still move, so a size or a place is missing. Drag a corner to see what moves, then give that part what the task says.";

/// What reads "… (now …)": a value the design has, and the one it should have.
fn now_told(want: &str, now: &str) -> String {
    if want.ends_with(" left") {
        let most = want.split_whitespace().find_map(|w| w.parse::<i64>().ok()).unwrap_or(0);
        if !want.starts_with("at most ") && now.parse::<i64>().is_ok_and(|n| n < most) {
            return "Not quite: the sketch has one size or rule more than it needs. Click the Undo arrow at the top to take back the last one.".into();
        }
        return if most == 0 { LOOSE.into() } else { "Not quite: the sketch can still move more than it should. Compare its sizes and rules with the task, and add the one that is missing.".into() };
    }
    if let Some((body, material)) = want.split_once(" made of ") {
        return if ["none", "Default"].contains(&now) {
            format!("Still needed: {material} for {body}, which has no material yet. The Material button is on the Manage tab.")
        } else {
            format!("Not quite: {body} is made of {now}, and it should be {material}. The Material button is on the Manage tab.")
        };
    }
    if let Some((body, grams)) = want.strip_suffix(" g").and_then(|w| w.rsplit_once(" at ")) {
        return if now.parse::<f64>().is_ok() {
            format!("Not quite: {body} weighs {} g, and it should weigh {} g. Compare its material and its size with the task.", tidy(now), tidy(grams))
        } else {
            format!("Not quite: {body} has no weight yet. Give it the material from the task; the Material button is on the Manage tab.")
        };
    }
    if let Some((joint, angle)) = want.strip_suffix('°').and_then(|w| w.rsplit_once(" at ")) {
        let joint = if joint.starts_with("a ") { "the joint" } else { joint };
        let is = if now.parse::<f64>().is_ok() { format!("{joint} is at {}°, and it", tidy(now)) } else { joint.to_string() };
        return format!("Not quite: {is} should be at {}°. Use Drive Joints and type that angle.", tidy(angle));
    }
    if let Some(row) = want.strip_prefix("configuration ").and_then(|w| w.strip_suffix(" active")) {
        return format!("Still to do: make {row} the active row. In Config Table, press the Activate button beside {row}.");
    }
    if let Some((cell, text)) = want.strip_suffix("\" in the title block").and_then(|w| w.split_once(" \"")) {
        return match now.trim_matches('"') {
            "" => format!("Still needed: {text} as the {cell} on the sheet. Double-click its place in the title block and type it."),
            now => format!("Not quite: the {cell} on the sheet says {now}, and it should say {text}. Double-click it to change it."),
        };
    }
    if let Some((name, value)) = want.split_once(" = ") {
        return match value.split_once(" in ") {
            Some((value, row)) => format!("Not quite: in the row {row}, {name} is {}, and it should be {}. Open Config Table to change that number.", tidy(now), tidy(value)),
            None => format!("Not quite: {name} is {}, and it should be {}. Open Parameters to change it.", tidy(now), tidy(value)),
        };
    }
    if let Some((label, value, rule)) = want.split_once(" in ").and_then(|(w, rule)| w.rsplit_once(' ').map(|(label, value)| (label, value, rule))) {
        return format!("Not quite: {label} in {rule} is {}, and it should be {}. Open Sheet Rules and choose {rule} to change it.", tidy(now), tidy(value));
    }
    format!("Not quite: it should be {want}, and it is {now}. Compare it with the task.")
}

/// Steps in History: one that failed, the end mark, one switched off, and the numbers in a step's box.
fn features(first: &str) -> Option<String> {
    if let Some(what) = first.strip_prefix("no ").and_then(|f| f.strip_suffix(" with an error")) {
        return Some(format!("Not quite: the {what} didn't work out and shows an error. Open it with a double-click on its icon in History, and compare what it asks for with the task."));
    }
    if let Some(what) = first.strip_prefix("the History marker moved before the ") {
        return Some(format!("Still to do: the thin mark in History belongs left of the {what}. Drag it there."));
    }
    if let Some(what) = first.strip_prefix("the History marker moved past the ") {
        return Some(format!("Still to do: the thin mark in History belongs right of the {what}, at the far end. Drag it there."));
    }
    if let Some(what) = first.strip_prefix("the ").and_then(|f| f.strip_suffix(" not suppressed")) {
        return Some(format!("Not quite: the {what} is switched off, and it should be on. In Config Table, clear its Suppress box in the active row."));
    }
    if let Some(what) = first.strip_prefix("the ").and_then(|f| f.strip_suffix(" suppressed")) {
        return Some(format!("Not quite: the {what} is still on, and it should be switched off. In Config Table, tick its Suppress box in the active row."));
    }
    let (want, found) = match first.strip_suffix(')').and_then(|m| m.split_once(" (found ")) {
        Some((want, found)) => (want, Some(found)),
        None => (first, None),
    };
    if let Some((text, height)) = want.strip_suffix(" mm high").and_then(|w| w.rsplit_once(' ')) {
        return Some(format!("Not quite: the text {text} is {} high, and it should be {height} mm. Double-click the text to change its Height.", found.unwrap_or("not as")));
    }
    let (input, what) = want.split_once(" in the ")?;
    let (label, value) = input.rsplit_once(' ').filter(|(_, v)| v.parse::<f64>().is_ok())?;
    Some(match found {
        Some(found) => format!("Not quite: {label} in the {what} is {}, and it should be {value}. Change it with a double-click on its icon in History.", tidy(found)),
        None => format!("Not quite: the {what} should have {label} {value}. Set it with a double-click on its icon in History."),
    })
}

/// Things that go by a name, overlaps, and the rules in a sketch.
fn names(first: &str) -> Option<String> {
    if let Some((want, rest)) = first.split_once(" overlapping pair") {
        let found = rest.split_once(" (found ").and_then(|(_, f)| f.strip_suffix(')')).and_then(|f| f.split_once(": "));
        let Some((count, pairs)) = found else {
            return Some("Still to do: two parts should overlap here, and none do. Compare their sizes and places with the task.".into());
        };
        let pair = pairs.split(", ").next().unwrap_or(pairs);
        let want = want.strip_prefix("exactly ").unwrap_or(want);
        let none_should = ["0", "at most 0"].contains(&want);
        return Some(match (count, none_should) {
            ("1", true) => format!("Not quite: {pair} overlap, and they shouldn't. Compare their sizes and places with the task."),
            (_, true) => format!("Not quite: {count} pairs of parts overlap, and none should. One of them is {pair}. Compare their sizes and places with the task."),
            ("1", false) => format!("Not quite: only {pair} overlap now, and the task needs {want} pairs. Compare with the task which parts should."),
            (_, false) => format!("Not quite: {count} pairs of parts overlap now, and it should be {want}. One of them is {pair}. Compare with the task which parts should."),
        });
    }
    for (start, then) in [
        ("a parameter named ", "Open Parameters to add it."),
        ("a configuration row named ", "In Config Table, the button Add configuration makes a row."),
        ("a component named ", "From Bodies makes one; it is on the Assemble tab."),
        ("a sheet rule named ", "Open Sheet Rules and give a new rule this name."),
        ("a body named ", "The Browser lists the bodies by name."),
        ("a joint named ", "Compare the names of your joints with the task."),
        ("a dimension set to ", "Double-click the number of that dimension and type the name instead."),
    ] {
        if let Some(name) = first.strip_prefix(start) {
            let what = start.replace("configuration row", "row").replace("sheet rule", "sheet metal rule");
            return Some(format!("Still needed: {what}{name}. {then}"));
        }
    }
    if let Some(param) = first.strip_prefix("a ").and_then(|f| f.strip_suffix(" column")) {
        return Some(format!("Still needed: a column for {param}. In Config Table, the button Add column makes one."));
    }
    if let Some((name, kind)) = first.strip_suffix(" joint").and_then(|f| f.split_once(" as a ")) {
        return Some(format!("Not quite: the joint {name} is of another type, and it should be {kind}. Click the Undo arrow at the top until it is gone, then make it again with that Type."));
    }
    if let Some(kind) = first.strip_prefix("a ").and_then(|f| f.strip_suffix(" joint")) {
        return Some(format!("Still needed: a joint of the type {kind}. The buttons for joints are on the Assemble tab."));
    }
    if let Some(name) = first.strip_suffix(" grounded") {
        return Some(format!("Still to do: {name} should be held in place. Use the command Ground on it."));
    }
    if let Some(name) = first.strip_suffix(" free to move") {
        return Some(format!("Not quite: {name} is held in place, and it should be free to move. Click the Undo arrow at the top to take the last Ground back."));
    }
    let rule = first.strip_suffix(" constraint").or(first.strip_suffix(" constraints"))?;
    // "2 to 3 equal constraints" says enough as it is.
    let (at_most, counted) = match rule.strip_prefix("at most ") {
        Some(counted) => (true, counted),
        None => (false, rule.strip_prefix("exactly ").or(rule.strip_prefix("at least "))?),
    };
    let (count, kind) = counted.split_once(' ')?;
    if at_most || count == "0" {
        return Some(format!("Not quite: the rule {kind} is there too often. Click the Undo arrow at the top to take back the last one."));
    }
    let times = if count == "1" { String::new() } else { format!(", {count} times in all") };
    Some(format!("Still needed: the rule {kind}{times}. Click the button with that name, then what the task names."))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::checks::evaluate;
    use serde_json::json;

    fn say(check: &Value, seen: &Snapshot) -> String {
        crate::needed(&evaluate(check, seen, Some(1.0)).missing, Some(1.0), check, seen)
    }

    fn part(lo: [f64; 3], hi: [f64; 3]) -> Value {
        json!({"name": "Body1", "volume_mm3": 1.0, "bbox": {"min": lo, "max": hi}})
    }

    #[test]
    fn a_part_says_how_far_off_it_is_and_which_way() {
        let check = json!({"kind": "bodies", "boxes": [{"min": [0, 0, 0], "max": [80, 50, 8]}]});
        let told = |lo, hi| say(&check, &Snapshot { inspect: json!({"bodies": [part(lo, hi)]}), ..Default::default() });
        assert!(told([0.0, 0.0, 0.0], [60.0, 50.0, 8.0]).starts_with("Not quite: the part is 60 mm wide, and it should be 80 mm. Its right side stops short."));
        assert!(told([0.0, -5.0, 0.0], [80.0, 50.0, 8.0]).starts_with("Not quite: the part is 55 mm from front to back, and it should be 50 mm. Its front goes too far."));
        assert!(told([0.0, 0.0, 0.0], [80.0, 50.0, 80.0]).starts_with("Not quite: the part is 80 mm tall, and it should be 8 mm. Its top goes too far."));
        assert!(told([0.0, 0.0, -8.0], [80.0, 50.0, 0.0]).starts_with("Not quite: the part is 8 mm too low."));
        // A little wider than asked for is allowed; where it stands is not.
        assert!(told([-0.09, 0.0, 6.0], [80.09, 50.0, 14.0]).starts_with("Not quite: the part is 6 mm too high."));
        assert!(told([-3.0, 12.5, 0.0], [77.0, 62.5, 8.0]).starts_with("Not quite: the part is 12.5 mm too far to the back and 3 mm too far left."));
    }

    #[test]
    fn of_several_bodies_the_one_out_of_place_is_named() {
        let check = json!({"all": [{"kind": "bodies", "boxes": [{"min": [0, 0, 0], "max": [10, 10, 10]}, {"min": [20, 0, 0], "max": [30, 10, 10]}]}]});
        let mut other = part([20.0, 0.0, 4.0], [30.0, 10.0, 14.0]);
        other["name"] = json!("Body2");
        let seen = Snapshot { inspect: json!({"bodies": [part([0.0; 3], [10.0; 3]), other]}), ..Default::default() };
        assert!(say(&check, &seen).starts_with("Not quite: Body2 is 4 mm too high."));
        let alone = Snapshot { inspect: json!({"bodies": [part([0.0; 3], [10.0; 3])]}), ..Default::default() };
        assert!(say(&check, &alone).starts_with("Still needed: one more part"));
    }

    #[test]
    fn a_hole_says_what_is_wrong_with_it() {
        let check = json!({"kind": "holes", "tolerance": 1, "holes": [{"center": [10, 20, 8], "diameter": 4.5, "countersink": {"diameter": 9, "angle_deg": 90}}]});
        let told = |hole: Value| say(&check, &Snapshot { holes: json!({"holes": [hole]}), ..Default::default() });
        let cone = json!({"diameter": 9, "angle_deg": 90});
        assert!(told(json!({"center": [15, 18, 8], "diameter": 4.5, "countersink": cone})).starts_with("Not quite: a hole is 5 mm too far right and 2 mm too far to the front."));
        assert!(told(json!({"center": [10, 20, 0], "diameter": 4.5, "countersink": cone})).starts_with("Not quite: a hole begins 8 mm too low, maybe on another face."));
        assert!(told(json!({"center": [12, 20, 0], "diameter": 4.5, "countersink": cone})).starts_with("Not quite: a hole is 8 mm too low and 2 mm too far right."));
        assert!(told(json!({"center": [10, 20, 8], "diameter": 4, "countersink": cone})).starts_with("Not quite: the hole is 4 mm across, and it should be 4.5 mm."));
        assert!(told(json!({"center": [10, 20, 8], "diameter": 4.5})).starts_with("Not quite: the hole should widen to a cone 9 mm across"));
        assert_eq!(say(&check, &Snapshot::default()), "Still needed: a 4.5 mm hole. Compare the place with the task.");
    }

    #[test]
    fn a_hole_with_a_thread_or_a_counterbore_is_a_hole_too() {
        for hole in ["a 5 mm hole at (35, -25)", "an M4 tapped hole (3.3 mm drill) at (5, 0, 0)", "a 4.5 mm hole with an 8 mm counterbore 3 mm deep at (10, 30, 8)"] {
            assert!(names_hole(hole), "{hole}");
        }
        assert!(!names_hole("a point at (4, 5)") && !names_hole("1 hole"));
        let tapped = json!({"kind": "holes", "holes": [{"center": [5, 7], "diameter": 3.3, "thread": "M4"}]});
        assert_eq!(say(&tapped, &Snapshot::default()), "Still needed: an M4 tapped hole (3.3 mm drill). Compare the place with the task.");
        let plain = Snapshot { holes: json!({"holes": [{"center": [5, 7, 0], "diameter": 3.3}]}), ..Default::default() };
        assert!(say(&tapped, &plain).starts_with("Not quite: the hole should have an M4 thread."));
    }

    #[test]
    fn what_an_earlier_step_made_is_not_blamed() {
        let check = json!({"kind": "holes", "holes": [{"center": [60, 10, 8], "diameter": 5}]});
        let told = |x: f64| say(&check, &Snapshot { holes: json!({"holes": [{"center": [10, 10, 8], "diameter": 5}, {"center": [x, 10, 8], "diameter": 5}]}), ..Default::default() });
        assert!(told(63.0).starts_with("Not quite: a hole is 3 mm too far right."));
        assert_eq!(told(95.0), SOME_HOLE);
        let check = json!({"kind": "bodies", "boxes": [{"min": [60, 0, 0], "max": [70, 10, 10]}]});
        let told = |x: f64| say(&check, &Snapshot { inspect: json!({"bodies": [part([0.0; 3], [10.0; 3]), part([x, 0.0, 0.0], [x + 10.0, 10.0, 10.0])]}), ..Default::default() });
        assert!(told(63.0).starts_with("Not quite: Body1 is 3 mm too far right."));
        assert!(told(105.0).starts_with("Not quite: a part isn't as big as it should be, or not in its place."));
        // One left lying on top of the other: no telling which is new.
        assert!(told(0.0).starts_with("Not quite: a part isn't as big"));
    }

    #[test]
    fn a_point_is_told_from_the_sketch_that_was_judged() {
        let flat = |id: i64, from: [f64; 2], to: [f64; 2]| json!({"id": id, "plane": {"origin": [0, 0, 0], "x_dir": [1, 0, 0], "y_dir": [0, 1, 0]}, "curves": [{"id": "a", "type": "line", "start_at": from, "end_at": to}]});
        let check = json!({"kind": "sketch", "points": [[0, 0], [30, 20]]});
        let seen = Snapshot { sketches: vec![flat(1, [0.0, 0.0], [30.0, 15.0]), flat(2, [100.0, 100.0], [200.0, 200.0])], ..Default::default() };
        assert!(say(&check, &seen).starts_with("Not quite: one end is 5 mm too low. Drag"));
    }

    #[test]
    fn too_little_freedom_is_not_called_too_much() {
        let told = |spec: Value, dof: i64| say(&json!({"kind": "sketch", "dof": spec}), &Snapshot { sketches: vec![json!({"id": 1, "dof": dof})], ..Default::default() });
        for spec in [json!({"min": 2}), json!({"equals": 2}), json!({"min": 2, "max": 3})] {
            assert!(told(spec, 1).starts_with("Not quite: the sketch has one size or rule more"));
        }
        for spec in [json!({"max": 3}), json!({"min": 2, "max": 3})] {
            assert!(told(spec, 4).starts_with("Not quite: the sketch can still move more than it should."));
        }
    }

    #[test]
    fn overlaps_tell_how_many_there_are() {
        let told = |count: Value, pairs: &[(&str, &str)]| {
            let pairs: Vec<Value> = pairs.iter().map(|(a, b)| json!({"a": a, "b": b})).collect();
            say(&json!({"kind": "interference", "count": count}), &Snapshot { interference: json!({"unchecked": [], "interferences": pairs}), ..Default::default() })
        };
        let (one, two) = (("Pin (2)", "Plate (1)"), ("Pin", "Arm"));
        assert!(told(json!({"equals": 0}), &[one]).starts_with("Not quite: Pin (2) and Plate (1) overlap, and they shouldn't."));
        assert!(told(json!({"equals": 0}), &[one, two]).starts_with("Not quite: 2 pairs of parts overlap, and none should. One of them is Pin (2) and Plate (1)."));
        assert!(told(json!({"equals": 1}), &[two, one]).starts_with("Not quite: 2 pairs of parts overlap now, and it should be 1. One of them is Pin and Arm."));
        assert!(told(json!({"min": 2}), &[two]).starts_with("Not quite: only Pin and Arm overlap now, and the task needs at least 2 pairs."));
        assert!(told(json!({"equals": 1}), &[]).starts_with("Still to do: two parts should overlap"));
    }

    #[test]
    fn rules_in_a_sketch_say_whether_one_is_missing_or_too_many() {
        let told = |spec: Value, there: usize| say(&json!({"kind": "sketch", "constraints": {"equal": spec}}), &Snapshot { sketches: vec![json!({"id": 1, "constraints": vec![json!({"type": "equal"}); there]})], ..Default::default() });
        assert!(told(json!({"min": 1}), 0).starts_with("Still needed: the rule equal. "));
        assert!(told(json!({"min": 3}), 1).starts_with("Still needed: the rule equal, 3 times in all."));
        assert!(told(json!({"max": 1}), 2).starts_with("Not quite: the rule equal is there too often."));
        assert!(told(json!({"equals": 0}), 1).starts_with("Not quite: the rule equal is there too often."));
        assert_eq!(told(json!({"min": 1, "max": 2}), 0), "Still needed: 1 to 2 equal constraints.");
    }

    #[test]
    fn a_point_in_a_sketch_says_which_way_it_is_off() {
        let check = json!({"kind": "sketch", "active": true, "points": [[0, 0], [30, 20]]});
        let told = |x: [f64; 3], y: [f64; 3], end: [f64; 2]| {
            let sketch = json!({"id": 1, "plane": {"origin": [0, 0, 0], "x_dir": x, "y_dir": y}, "curves": [{"id": "a", "type": "line", "start_at": [0, 0], "end_at": end}]});
            say(&check, &Snapshot { inspect: json!({"active_sketch": 1}), sketches: vec![sketch], ..Default::default() })
        };
        assert!(told([1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [32.0, 15.0]).starts_with("Not quite: one end is 5 mm too low and 2 mm too far right."));
        // An upright sheet whose own axes stand on their head.
        assert!(told([-1.0, 0.0, 0.0], [0.0, 0.0, -1.0], [32.0, 20.0]).starts_with("Not quite: one end is 2 mm too far left."));
        // Seen from below, left and right may be swapped.
        assert!(told([1.0, 0.0, 0.0], [0.0, -1.0, 0.0], [32.0, 20.0]).starts_with("Not quite: one end is in the wrong place."));
    }

    #[test]
    fn of_several_ways_the_first_is_told() {
        assert_eq!(first_way("a body from (0, 0, 0) to (1, 1, 1), a hole | a sketch"), "a body from (0, 0, 0) to (1, 1, 1)");
        assert_eq!(first_way("Lift the cap, then turn it. | a sketch"), "Lift the cap, then turn it.");
        assert_eq!(first_way("Lift the cap, then turn it., a sketch"), "Lift the cap, then turn it.");
        assert_eq!(first_way("Base grounded, a joint named Hinge"), "Base grounded");
    }

    // ---- every message of every lesson ------------------------------------------------------

    /// How many a count asks for.
    fn asked(spec: &Value) -> i64 {
        ["equals", "min", "max"].iter().find_map(|k| spec[*k].as_i64()).unwrap_or(0)
    }

    fn times(n: i64) -> std::ops::Range<i64> {
        0..n.max(0)
    }

    /// A drawing with `more` curves and rules than asked for, sizes and places off by `off`, on this plane.
    fn drawn(check: &Value, more: i64, off: f64, plane: &str, height: f64) -> Snapshot {
        let (x, y, up) = match plane {
            "XZ" => ([1, 0, 0], [0, 0, 1], 1),
            "YZ" => ([0, 1, 0], [0, 0, 1], 0),
            _ => ([1, 0, 0], [0, 1, 0], 2),
        };
        let mut origin = [0.0; 3];
        origin[up] = height;
        let points: Vec<[f64; 2]> = list(&check["points"]).iter().map(|p| [p[0].as_f64().unwrap() + off, p[1].as_f64().unwrap() - off]).collect();
        let place = |i: i64| points.get(i as usize).copied().unwrap_or([i as f64 * 7.0 + 200.0, 300.0]);
        let mut curves = Vec::new();
        for i in times(asked(&check["lines"]) + more) {
            curves.push(json!({"id": format!("l{i}"), "type": "line", "start_at": place(2 * i), "end_at": place(2 * i + 1)}));
        }
        let radii = list(&check["radii"]);
        for (kind, key) in [("circle", "circles"), ("arc", "arcs")] {
            for i in times(asked(&check[key]) + more) {
                let radius = radii.get(i as usize).and_then(Value::as_f64).unwrap_or(2.0) + off.abs();
                curves.push(json!({"id": format!("{kind}{i}"), "type": kind, "radius": radius, "center_at": place(i)}));
            }
        }
        let mut rules = Vec::new();
        if more > -9 {
            for want in list(&check["sizes"]).iter().filter_map(Value::as_f64) {
                rules.push(json!({"type": "length", "value": want + off, "expression": format!("{}", want + off)}));
            }
            for (i, want) in list(&check["expressions"]).iter().enumerate() {
                rules.push(json!({"type": "length", "value": 5, "expression": if off == 0.0 { want.clone() } else { json!(i.to_string()) }}));
            }
            for want in list(&check["angles"]).iter().filter_map(Value::as_f64) {
                rules.push(json!({"type": "angle", "value": (want + off).to_radians(), "expression": "a"}));
            }
            for (kind, spec) in check["constraints"].as_object().into_iter().flatten() {
                times(asked(spec) + more).for_each(|_| rules.push(json!({"type": kind})));
            }
        }
        for _ in times(asked(&check["dimensions"]) + more - rules.iter().filter(|r| !r["value"].is_null()).count() as i64) {
            rules.push(json!({"type": "length", "value": 1234.5, "expression": "1234.5"}));
        }
        let links: Vec<Value> = check["texts"].as_object().into_iter().flatten().filter(|_| more > -9).map(|(t, h)| json!({"id": t, "kind": "text", "source": {"text": t, "height": h.as_f64().unwrap() + off}})).collect();
        let sketch = json!({
            "id": 1, "plane": {"origin": origin, "x_dir": x, "y_dir": y}, "curves": curves, "constraints": rules, "links": links,
            "profiles": (asked(&check["profiles"]) + more).max(0), "dof": (asked(&check["dof"]) + 2 - more).max(0), "fully_constrained": check["fully_constrained"] == false,
        });
        Snapshot { inspect: json!({"active_sketch": 1, "sketches": [{"id": 1}], "bodies": [part([500.0; 3], [510.0; 3])]}), sketches: vec![sketch], ..Default::default() }
    }

    fn sketch_tries(check: &Value) -> Vec<Snapshot> {
        let plane = check["plane"].as_str().unwrap_or("XY");
        let height = check["offset"].as_f64().unwrap_or(0.0);
        let mut out = vec![Snapshot::default()];
        for (more, off) in [(-99, 0.0), (-1, 0.0), (0, 0.0), (0, 3.0), (0, -3.0), (1, 0.0), (2, 1.5), (9, 0.0)] {
            out.push(drawn(check, more, off, plane, height));
        }
        for other in ["XY", "XZ", "YZ"] {
            out.push(drawn(check, 0, 0.0, other, height + 4.0));
            out.push(drawn(check, 0, 3.0, other, 0.0));
        }
        out
    }

    fn feature_tries(check: &Value) -> Vec<Snapshot> {
        let want = if check["count"].is_object() { asked(&check["count"]) } else { 1 };
        let mut out = Vec::new();
        for n in [0, want - 1, want, want + 1, want + 2] {
            for bad in [false, true] {
                let step = |id: i64| json!({"id": id, "type": check["type"], "error": if bad { json!("failed") } else { Value::Null }, "rolled_back": check["rolled_back"] == false, "suppressed": check["suppressed"] == false});
                let steps: Vec<Value> = times(n).map(step).collect();
                let inputs: Vec<Value> = check["inputs"].as_object().into_iter().flatten().filter(|_| !bad).map(|(k, v)| json!({"label": k, "expression": format!("{} mm", v.as_f64().unwrap() + 2.5)})).collect();
                let made = json!({"id": n - 1, "inputs": inputs, "definition": {"plane": {"base": {"name": "Face"}, "axis_dir": [0, 0, 0]}}});
                out.push(Snapshot { inspect: json!({"timeline": steps}), definitions: vec![made], ..Default::default() });
            }
        }
        out
    }

    fn body_tries(check: &Value) -> Vec<Snapshot> {
        let wants = list(&check["boxes"]);
        let volume = check["volume_mm3"]["value"].as_f64().unwrap_or(1000.0);
        let count = asked(&check["count"]).max(wants.len() as i64);
        // Each body off by this much at its low and at its high corner.
        let made = |n: i64, lo: [f64; 3], hi: [f64; 3], volume: f64| {
            let bodies: Vec<Value> = times(n)
                .map(|i| {
                    let end = |k: &str, off: [f64; 3], other: f64| [0, 1, 2].map(|a: usize| wants.get(i as usize).map_or(other, |w| w[k][a].as_f64().unwrap()) + off[a]);
                    json!({"name": format!("Body{}", i + 1), "volume_mm3": volume / n as f64, "center_of_mass": [900, 900, 900], "bbox": {"min": end("min", lo, 0.0), "max": end("max", hi, 1000.0)}})
                })
                .collect();
            Snapshot { inspect: json!({"bodies": bodies}), ..Default::default() }
        };
        let still = [0.0; 3];
        let mut out = vec![made(0, still, still, 0.0)];
        for n in [count - 1, count, count + 1, count + 2] {
            out.push(made(n, still, still, volume));
            out.push(made(n, still, still, volume / 2.0));
            out.push(made(n, still, still, volume * 2.0));
        }
        for axis in 0..3 {
            for off in [-12.345, 12.345] {
                let mut by = still;
                by[axis] = off;
                out.push(made(count, by, by, volume));
                out.push(made(count, by, still, volume));
                out.push(made(count, still, by, volume));
                out.push(made(count, [off, off, off], by, volume));
            }
        }
        out
    }

    fn hole_tries(check: &Value) -> Vec<Snapshot> {
        let wants = list(&check["holes"]);
        let made = |change: &dyn Fn(&mut Value)| {
            let holes: Vec<Value> = wants
                .iter()
                .map(|w| {
                    let mut hole = json!({"center": [w["center"][0], w["center"][1], w["center"][2].as_f64().unwrap_or(0.0)], "diameter": w["diameter"], "countersink": w["countersink"], "counterbore": w["counterbore"], "thread": {"designation": w["thread"]}});
                    change(&mut hole);
                    hole
                })
                .collect();
            Snapshot { holes: json!({"holes": holes}), ..Default::default() }
        };
        let mut out = vec![Snapshot::default()];
        for axis in 0..3 {
            for off in [-12.345, 12.345] {
                out.push(made(&|h: &mut Value| h["center"][axis] = json!(h["center"][axis].as_f64().unwrap() + off)));
            }
        }
        out.push(made(&|h: &mut Value| h["diameter"] = json!(1.25)));
        for part in ["countersink", "counterbore", "thread"] {
            out.push(made(&|h: &mut Value| h[part] = Value::Null));
        }
        out
    }

    fn exploded_tries(check: &Value) -> Vec<Snapshot> {
        let mut out = vec![Snapshot { explode: json!({"views": []}), ..Default::default() }];
        let names: Vec<&String> = check["moves"].as_object().map(|m| m.keys().collect()).unwrap_or_default();
        let components: Vec<Value> = names.iter().enumerate().map(|(i, n)| json!({"name": n, "occurrences": [{"id": i}]})).collect();
        let wants: Vec<&Value> = if names.is_empty() { list(&check["translations"]).iter().collect() } else { names.iter().map(|n| &check["moves"][n.as_str()]).collect() };
        for by in [0.5, 2.0, -1.0] {
            let moved = |w: &Value| [0, 1, 2].map(|a: usize| w[a].as_f64().unwrap() * by);
            let moves: Vec<Value> = wants.iter().enumerate().map(|(i, w)| json!([i, moved(w)])).collect();
            let shown = if check["shown"] == true { Value::Null } else { json!(77) };
            out.push(Snapshot { explode: json!({"views": [{"id": 77, "name": check["name"], "moves": moves}], "shown": shown}), components: json!({"components": components}), ..Default::default() });
        }
        out
    }

    fn drawing_tries(check: &Value) -> Vec<Snapshot> {
        let mut out = vec![Snapshot { drawing: json!({}), ..Default::default() }];
        for more in [-99, -1, 1, 2] {
            let mut views = Vec::new();
            for (kind, spec) in check["views"].as_object().into_iter().flatten() {
                times(asked(spec) + more).for_each(|_| views.push(json!({"kind": kind})));
            }
            times(asked(&check["broken_views"]) + more).for_each(|_| views.push(json!({"kind": "detail", "breaks": {"breaks": [1]}})));
            let some = |key: &str| times(asked(&check[key]) + more).collect::<Vec<_>>();
            views.push(json!({"kind": "none", "dimensions": some("dimensions"), "balloons": some("balloons")}));
            let cells: Vec<Value> = check["title_block"].as_object().into_iter().flatten().filter(|_| more > 0).map(|(name, _)| json!({"name": name, "text": "Draft"})).collect();
            out.push(Snapshot { drawing: json!({"sheets": [{"views": views, "title_block_cells": cells}], "parts_lists": [{"ballooned": some("parts_list_rows")}]}), ..Default::default() });
        }
        out
    }

    fn parameter_tries(check: &Value) -> Vec<Snapshot> {
        let values: Vec<Value> = check["values"].as_object().into_iter().flatten().map(|(name, v)| json!({"name": name, "value": v.as_f64().unwrap() + 2.5})).collect();
        let row = |cells: bool| -> Vec<Value> {
            let mut rows: Vec<Value> = check["config_rows"].as_array().cloned().unwrap_or_default();
            rows.extend(check["config_values"].as_object().into_iter().flatten().map(|(name, _)| json!(name)));
            rows.iter()
                .map(|name| {
                    let set: serde_json::Map<String, Value> = check["config_values"][name.as_str().unwrap()].as_object().into_iter().flatten().filter(|_| cells).map(|(p, v)| (format!("param:{p}"), json!(format!("{} mm", v.as_f64().unwrap() + 2.5)))).collect();
                    json!({"name": name, "values": set})
                })
                .collect()
        };
        vec![
            Snapshot::default(),
            Snapshot { parameters: json!({"parameters": values}), config: json!({"rows": row(false), "active": "Other"}), ..Default::default() },
            Snapshot { parameters: json!({"parameters": values}), config: json!({"rows": row(true), "active": null}), ..Default::default() },
        ]
    }

    fn assembly_tries(check: &Value) -> Vec<Snapshot> {
        let components: Vec<Value> = check["components"].as_object().into_iter().flatten().enumerate().map(|(i, (name, want))| json!({"id": i, "name": name, "children": [{"component": i, "grounded": want["grounded"] == false}]})).collect();
        let joints = |right: bool| -> Vec<Value> {
            let made = |j: &Value| json!({"name": j["name"], "type": if right { j["type"].clone() } else { json!("other") }, "values": [{"name": "angle", "value": j["angle"].as_f64().unwrap_or(0.0) + 12.345678}]});
            list(&check["joints"]).iter().map(made).collect()
        };
        let mut out = vec![Snapshot::default()];
        for right in [false, true] {
            out.push(Snapshot { components: json!({"components": components}), joints: json!({"joints": joints(right)}), ..Default::default() });
        }
        // A joint that can't tell its angle.
        let mut still = joints(true);
        still.iter_mut().for_each(|j| j["values"] = Value::Null);
        out.push(Snapshot { components: json!({"components": components}), joints: json!({"joints": still}), ..Default::default() });
        out
    }

    fn material_tries(check: &Value) -> Vec<Snapshot> {
        let made = |material: &str, mass: Value| {
            let bodies: Vec<Value> = check["bodies"].as_object().into_iter().flatten().map(|(name, _)| json!({"name": name, "material": material, "mass_kg": mass})).collect();
            Snapshot { mass: json!({"occurrences": [{"bodies": bodies}]}), ..Default::default() }
        };
        vec![Snapshot::default(), made("Default", Value::Null), made("Oak", json!(0.123456789))]
    }

    /// Designs in which each part of this single check is wrong in turn.
    fn tries(check: &Value) -> Vec<Snapshot> {
        let looks = |yaw: f64, pitch: f64, distance: f64| Snapshot { camera: json!({"yaw": yaw, "pitch": pitch, "distance": distance, "target": [0, 0, 0]}), ..Default::default() };
        match check["kind"].as_str().unwrap() {
            "sketch" => sketch_tries(check),
            "sketch_open" => [Value::Null, json!(1)].map(|open| Snapshot { inspect: json!({"active_sketch": open}), ..Default::default() }).into(),
            "sketch_moved" => vec![Snapshot::default()],
            "feature" => feature_tries(check),
            "bodies" => body_tries(check),
            "holes" => hole_tries(check),
            "exploded_view" => exploded_tries(check),
            "drawing" => drawing_tries(check),
            "parameters" => parameter_tries(check),
            "assembly" => assembly_tries(check),
            "materials" => material_tries(check),
            "interference" => {
                let pair = json!({"a": "Pin", "b": "Plate"});
                let report = |n: i64| Snapshot { interference: json!({"unchecked": [], "interferences": times(n).map(|_| pair.clone()).collect::<Vec<_>>()}), ..Default::default() };
                vec![Snapshot { interference: json!({}), ..Default::default() }, report(0), report(1), report(2), report(9)]
            }
            "sheet_rule" => {
                let wrong = |k: &str| check[k].as_f64().unwrap_or(0.0) + 0.123456;
                let rule = json!({"rule": {"name": check["name"]}, "values": {"thickness": wrong("thickness"), "bend_radius": wrong("bend_radius"), "k_factor": wrong("k_factor")}});
                vec![Snapshot { sheet_rules: json!({"rules": []}), ..Default::default() }, Snapshot { sheet_rules: json!({"rules": [rule]}), ..Default::default() }]
            }
            "camera_view" => [(0.5, 0.3), (std::f64::consts::PI, 0.0), (0.0, 0.0), (0.0, -1.5), (0.0, 1.5), (2.4, -0.6)].map(|(yaw, pitch)| looks(yaw, pitch, 100.0)).into(),
            "camera_moved" => [50.0, 100.0, 200.0].map(|distance| looks(0.0, 0.0, distance)).into(),
            _ => Vec::new(),
        }
    }

    /// Each check in a check, the whole one first.
    fn nodes<'a>(check: &'a Value, out: &mut Vec<&'a Value>) {
        out.push(check);
        for key in ["all", "any"] {
            list(&check[key]).iter().for_each(|c| nodes(c, out));
        }
    }

    /// Whether a bracket holds two or more numbers: a place, as only a program writes it.
    fn has_place(text: &str) -> bool {
        text.split('(').skip(1).filter_map(|t| t.split_once(')')).any(|(inside, _)| inside.contains(',') && inside.split(',').all(|n| n.trim().parse::<f64>().is_ok()))
    }

    /// Why a beginner couldn't act on this sentence. `named`: what the lesson has the learner type, such as a parameter.
    fn refused(text: &str, own: &[&str], named: &[&str]) -> Option<&'static str> {
        let words = || text.split(|c: char| !(c.is_alphanumeric() || c == '_'));
        if has_place(text) {
            Some("coordinates")
        } else if words().any(|w| (w.len() > 7 && w.ends_with("Feature")) || w == "ConstructionPlane") {
            Some("the type name of a step")
        } else if text.contains("degrees of freedom") || text.contains("degree of freedom") {
            Some("degrees of freedom")
        } else if words().any(|w| w == "dof" || (w.contains('_') && !named.contains(&w))) {
            Some("a key from the data")
        } else if text.contains("(found ") || text.contains("(now ") {
            Some("the checker's own words")
        } else if text.chars().count() > 240 {
            Some("too long")
        } else if !own.iter().any(|o| text.contains(o)) && text.matches(". ").count() > 2 {
            Some("more than three sentences")
        } else {
            None
        }
    }

    #[test]
    fn what_a_beginner_cant_act_on_is_refused() {
        let why = |text: &str| refused(text, &[], &["wall_height"]);
        assert_eq!(why("Still needed: a body from (-15, -25, -3) to (55, 25, 0)."), Some("coordinates"));
        assert_eq!(why("Still needed: a point at (4.5, 0)."), Some("coordinates"));
        assert_eq!(why("Press the little house (bar at the bottom, left)."), None);
        assert_eq!(why("Still needed: an ExtrudeFeature."), Some("the type name of a step"));
        assert_eq!(why("Still needed: exactly 0 degrees of freedom left."), Some("degrees of freedom"));
        assert_eq!(why("Look at center_of_mass."), Some("a key from the data"));
        assert_eq!(why("Not quite: wall_height is 3, and it should be 4."), None);
        assert_eq!(why(&"too long ".repeat(30)), Some("too long"));
        assert_eq!(why("One. Two. Three. Four."), Some("more than three sentences"));
    }

    #[test]
    fn every_message_of_every_lesson_is_one_a_beginner_can_act_on() {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../content/lessons");
        let mut files: Vec<_> = std::fs::read_dir(dir).unwrap().map(|e| e.unwrap().path()).filter(|p| p.extension().is_some_and(|x| x == "json")).collect();
        files.sort();
        assert!(files.len() >= 88, "only {} lessons read", files.len());
        let mut bad = std::collections::BTreeSet::new();
        for file in &files {
            let lesson: Value = serde_json::from_str(&std::fs::read_to_string(file).unwrap()).unwrap();
            for step in list(&lesson["steps"]).iter().filter(|s| s["check"].is_object()) {
                let at = format!("{} / {}", lesson["id"].as_str().unwrap(), step["id"].as_str().unwrap());
                let mut check = step["check"].clone();
                // As the plugin does when the step begins (check_of).
                if check["kind"] == "camera_moved" {
                    check["from"] = json!({"yaw": 0, "pitch": 0, "distance": 100, "target": [0, 0, 0]});
                } else if check["kind"] == "sketch_moved" {
                    check["from"] = json!([[0, 0]]);
                }
                let mut all = Vec::new();
                nodes(&check, &mut all);
                let (mut own, mut named) = (Vec::new(), Vec::new());
                for node in &all {
                    let entries = list(&node["boxes"]).iter().chain(list(&node["holes"]));
                    own.extend(entries.map(|e| &e["say"]).chain([&node["say"], &node["size_say"], &node["same_say"], &node["center"]["say"], &node["outline"]["say"], &node["center_of_mass"]["say"]]).filter_map(Value::as_str));
                    named.extend(list(&node["expressions"]).iter().chain(list(&node["config_rows"])).filter_map(Value::as_str));
                    let rows = node["config_values"].as_object().into_iter().flatten().filter_map(|(_, cells)| cells.as_object());
                    named.extend(node["values"].as_object().into_iter().chain(rows).flatten().map(|(name, _)| name.as_str()));
                }
                for node in &all {
                    let mut single = Vec::new();
                    leaves(node, &mut single);
                    let mut failed = false;
                    for seen in single.iter().flat_map(|c| tries(c)) {
                        for base in [0.0, 500.0, 1e9] {
                            let missing = evaluate(node, &seen, Some(base)).missing;
                            failed |= !missing.is_empty();
                            // What stands first is said, so each one also has its turn alone.
                            let turns = std::iter::once(missing.clone()).filter(|m| !m.is_empty()).chain(missing.iter().map(|m| vec![m.clone()]));
                            for told in turns {
                                // With the words of the whole step, and as in a step without any.
                                for about in [&check, *node] {
                                    let text = crate::needed(&told, Some(base), about, &seen);
                                    if let Some(why) = refused(&text, &own, &named) {
                                        bad.insert(format!("{at}: {why}: {text}"));
                                    }
                                }
                            }
                        }
                    }
                    assert!(failed || node["kind"] == "saved", "{at}: nothing made this check fail: {node}");
                }
            }
        }
        bad.iter().for_each(|line| println!("{line}"));
        assert!(bad.is_empty(), "{} messages a beginner can't act on, listed above", bad.len());
    }
}
