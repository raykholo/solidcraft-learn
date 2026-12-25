//! Whether a part has the shape that was asked for, however it was made and wherever it lies.
//! Same model as presenter/lib/shape.mjs; both run the cases in test/shape-cases.json.
//!
//! A shape is {bodies: [{box, volume, center, holes}]}, in mm, with every place counted from the middle of
//! the body's own bounding box. So it doesn't matter where a body lies. Which way it is turned doesn't matter either:
//! a found body is tried in all 24 quarter turns. The 24 mirrored ones come after that, only to tell a mirror
//! image from a part with something in the wrong place. A part with a plane of symmetry is its own mirror
//! image, so it already fits in one of the plain turns.

use serde_json::Value;

const SIZE: f64 = 0.05;
const PLACE: f64 = 0.1;

type Point = [f64; 3];

struct Hole {
    diameter: f64,
    at: Point,
    axis: Point,
    through: bool,
    depth: Option<f64>,
    /// Diameter and depth.
    counterbore: Option<(f64, f64)>,
    /// Diameter and angle.
    countersink: Option<(f64, f64)>,
    thread: Option<String>,
}

struct Body {
    size: Point,
    volume: f64,
    center: Point,
    holes: Vec<Hole>,
}

fn point(v: &Value) -> Point {
    [0, 1, 2].map(|i| v[i].as_f64().unwrap_or(f64::NAN))
}

fn minus(a: Point, b: Point) -> Point {
    [0, 1, 2].map(|i| a[i] - b[i])
}

fn list(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or(&[])
}

impl Hole {
    /// `at` is where the record says the hole is; both a shape and `inspect.holes` name the rest alike.
    fn read(h: &Value, at: Point) -> Hole {
        let pair = |key: &str, a: &str, b: &str| h[key][a].as_f64().zip(h[key][b].as_f64());
        Hole {
            diameter: h["diameter"].as_f64().unwrap_or(f64::NAN),
            at,
            axis: point(&h["axis"]),
            through: h["through"] == true,
            depth: h["depth"].as_f64(),
            counterbore: pair("counterbore", "diameter", "depth"),
            countersink: pair("countersink", "diameter", "angle_deg"),
            thread: h["thread"].as_str().or(h["thread"]["designation"].as_str()).map(str::to_string),
        }
    }

    /// A plain hole right through has no top: it may be listed from either end.
    fn has_no_top(&self) -> bool {
        self.through && self.counterbore.is_none() && self.countersink.is_none()
    }

    fn say(&self) -> String {
        let name = match &self.thread {
            Some(t) => format!("hole with an {} thread", t.split('x').next().unwrap_or_default()),
            None => format!("{} mm hole", mm(self.diameter)),
        };
        match (self.counterbore, self.countersink, self.depth) {
            (Some((d, depth)), _, _) => format!("{name} with a step {} mm across and {} mm deep", mm(d), mm(depth)),
            (_, Some((d, _)), _) => format!("{name} with a cone {} mm across", mm(d)),
            (_, _, Some(depth)) if !self.through => format!("{name}, {} mm deep,", mm(depth)),
            _ => name,
        }
    }
}

/// The bodies of a design, from its `document.inspect` (measured) and `inspect.holes`. A skin is no part yet: only
/// closed bodies count.
fn found_bodies(inspect: &Value, holes: &Value) -> Vec<Body> {
    list(&inspect["bodies"])
        .iter()
        .filter(|b| b["closed"] != false)
        .map(|b| {
            let (min, max) = (point(&b["bbox"]["min"]), point(&b["bbox"]["max"]));
            let middle = [0, 1, 2].map(|i| (min[i] + max[i]) / 2.0);
            let hole = |h: &Value| {
                let mut hole = Hole::read(h, minus(point(&h["center"]), middle));
                // Its middle counts, then.
                if let Some(depth) = hole.depth.filter(|_| hole.has_no_top()) {
                    hole.at = [0, 1, 2].map(|i| hole.at[i] + hole.axis[i] * depth / 2.0);
                }
                hole
            };
            Body {
                size: minus(max, min),
                volume: b["volume_mm3"].as_f64().unwrap_or(f64::NAN),
                center: minus(point(&b["center_of_mass"]), middle),
                holes: list(&holes["holes"]).iter().filter(|h| h["body"] == b["name"]).map(hole).collect(),
            }
        })
        .collect()
}

fn wanted_bodies(shape: &Value) -> Vec<Body> {
    list(&shape["bodies"])
        .iter()
        .map(|b| Body {
            size: point(&b["box"]),
            volume: b["volume"].as_f64().unwrap_or(f64::NAN),
            center: point(&b["center"]),
            holes: list(&b["holes"]).iter().map(|h| Hole::read(h, point(&h["at"]))).collect(),
        })
        .collect()
}

/// One way to lay a found body over the wanted one.
struct Turn {
    from: [usize; 3],
    sign: Point,
    mirrored: bool,
}

impl Turn {
    fn of(&self, v: Point) -> Point {
        [0, 1, 2].map(|i| self.sign[i] * v[self.from[i]])
    }
}

/// All 48: the 24 turns first, then the 24 that also mirror.
fn turns() -> Vec<Turn> {
    const ORDERS: [([usize; 3], f64); 6] = [([0, 1, 2], 1.0), ([1, 2, 0], 1.0), ([2, 0, 1], 1.0), ([0, 2, 1], -1.0), ([2, 1, 0], -1.0), ([1, 0, 2], -1.0)];
    let mut all = Vec::new();
    for hand in [1.0, -1.0] {
        for (from, parity) in ORDERS {
            for x in [1.0, -1.0] {
                for y in [1.0, -1.0] {
                    all.push(Turn { from, sign: [x, y, hand * parity * x * y], mirrored: hand < 0.0 });
                }
            }
        }
    }
    all
}

fn near(a: Point, b: Point, tolerance: f64) -> bool {
    (0..3).all(|i| (a[i] - b[i]).abs() <= tolerance)
}

fn sorted(mut size: Point) -> Point {
    size.sort_by(f64::total_cmp);
    size
}

fn close(a: f64, b: f64) -> bool {
    (a - b).abs() <= SIZE
}

fn close_pair(a: Option<(f64, f64)>, b: Option<(f64, f64)>) -> bool {
    match (a, b) {
        (None, None) => true,
        (Some(a), Some(b)) => close(a.0, b.0) && close(a.1, b.1),
        _ => false,
    }
}

/// The app doesn't always list the cone or the step of a hole right through: the same screw hole comes with it in one
/// design and without it in another. Then the volume, which is compared before, has to tell.
fn same_recess(want: &Hole, found: &Hole) -> bool {
    (want.through && want.has_no_top() != found.has_no_top()) || (close_pair(want.counterbore, found.counterbore) && close_pair(want.countersink, found.countersink))
}

/// The same hole, wherever it sits.
fn same_kind(want: &Hole, found: &Hole) -> bool {
    let depth = match (want.depth, found.depth) {
        (None, None) => true,
        (Some(a), Some(b)) => close(a, b),
        _ => false,
    };
    close(want.diameter, found.diameter)
        && want.through == found.through
        && (want.through || depth)
        && same_recess(want, found)
        && (want.thread.is_none() || want.thread == found.thread)
}

fn same_place(want: &Hole, found: &Hole, turn: &Turn) -> bool {
    let mut off = minus(turn.of(found.at), want.at);
    // With a top on one side only, one place is the top and the other a middle: they lie on one line, then.
    if want.has_no_top() != found.has_no_top() {
        let up: f64 = (0..3).map(|i| off[i] * want.axis[i]).sum();
        off = [0, 1, 2].map(|i| off[i] - up * want.axis[i]);
    }
    if !near(off, [0.0; 3], PLACE) {
        return false;
    }
    let axis = turn.of(found.axis);
    let along: f64 = (0..3).map(|i| axis[i] * want.axis[i]).sum();
    (if want.has_no_top() || found.has_no_top() { along.abs() } else { along }) > 0.999
}

/// The first wanted hole that has none of its own among the found ones.
fn lacking<'a>(want: &'a [Hole], found: &[Hole], same: impl Fn(&Hole, &Hole) -> bool) -> Option<&'a Hole> {
    let mut left: Vec<&Hole> = found.iter().collect();
    want.iter().find(|w| match left.iter().position(|f| same(w, f)) {
        Some(i) => {
            left.remove(i);
            false
        }
        None => true,
    })
}

/// How near a body came to the wanted one, best last.
#[derive(Clone, Copy, PartialEq, PartialOrd)]
enum Rank {
    Sizes,
    Material,
    Holes,
    Places,
    Mirrored,
    Right,
}

/// How far a volume may be off: a twentieth of a percent, unless the shape says otherwise.
fn volume_tolerance(volume: f64) -> f64 {
    (volume * 0.0005).max(0.01)
}

fn fit<'a>(want: &'a Body, found: &Body, tolerance: Option<f64>, turns: &[Turn]) -> (Rank, Option<&'a Hole>) {
    if !near(sorted(found.size), sorted(want.size), SIZE) {
        return (Rank::Sizes, None);
    }
    let off = (found.volume - want.volume).abs();
    // A volume that can't be read is no match.
    if off.is_nan() || off > tolerance.unwrap_or_else(|| volume_tolerance(want.volume)) {
        return (Rank::Material, None);
    }
    if let Some(hole) = lacking(&want.holes, &found.holes, same_kind) {
        return (Rank::Holes, Some(hole));
    }
    let fits = turns.iter().find(|turn| {
        near(turn.of(found.size).map(f64::abs), want.size, SIZE)
            && near(turn.of(found.center), want.center, SIZE)
            && lacking(&want.holes, &found.holes, |w, f| same_kind(w, f) && same_place(w, f, turn)).is_none()
    });
    let rank = match fits {
        None => Rank::Places,
        Some(turn) if turn.mirrored => Rank::Mirrored,
        Some(_) => Rank::Right,
    };
    (rank, None)
}

fn mm(v: f64) -> String {
    format!("{}", (v * 100.0).round() / 100.0)
}

fn measures(size: Point) -> String {
    let [a, b, c] = sorted(size);
    format!("{} x {} x {}", mm(c), mm(b), mm(a))
}

/// What keeps the design from having the wanted shape, as whole sentences, the first thing to put right first.
/// Empty when it has it. `volume_tolerance` (mm³) in the shape replaces the usual one.
pub fn misses(shape: &Value, inspect: &Value, holes: &Value) -> Vec<String> {
    let (wanted, mut left) = (wanted_bodies(shape), found_bodies(inspect, holes));
    let tolerance = shape["volume_tolerance"].as_f64();
    if left.is_empty() {
        return vec!["There is no solid part yet.".into()];
    }
    if left.len() != wanted.len() {
        let there = if left.len() == 1 { "is 1 body".to_string() } else { format!("are {} bodies", left.len()) };
        return vec![format!("There {there}, and there should be {}.", wanted.len())];
    }
    let turns = turns();
    let open: Vec<&Body> = wanted
        .iter()
        .filter(|w| match left.iter().position(|f| fit(w, f, tolerance, &turns).0 == Rank::Right) {
            Some(i) => {
                left.remove(i);
                false
            }
            None => true,
        })
        .collect();
    let several = wanted.len() > 1;
    let mut out = Vec::new();
    for w in open {
        // The body left over that comes nearest is most likely the one they meant.
        let mut best = (0, Rank::Sizes, None);
        for (i, f) in left.iter().enumerate() {
            let (rank, hole) = fit(w, f, tolerance, &turns);
            if i == 0 || rank > best.1 {
                best = (i, rank, hole);
            }
        }
        let (at, rank, hole) = best;
        let body = left.remove(at);
        out.push(match rank {
            Rank::Sizes => format!("{} is {} mm on the outside. It should be {} mm.", if several { "One part" } else { "The part" }, measures(body.size), measures(w.size)),
            Rank::Material => format!(
                "The outside of {} is right, but it has too {} material. Check each size on the list.",
                if several { "one part" } else { "the part" },
                if body.volume < w.volume { "little" } else { "much" }
            ),
            Rank::Holes => format!("A {} is missing, or its size is off.", hole.map(Hole::say).unwrap_or_default()),
            Rank::Places => "All the sizes fit, but something sits in another place. Compare yours with the picture.".into(),
            _ => "This is the mirror image: left and right are swapped. Compare yours with the picture.".into(),
        });
    }
    out
}

/// The next tool to name. `tools` is one way to make the part, in order: {"tool": "Shell", "makes": "ShellFeature"},
/// without `makes` for a tool inside a sketch. `made` is what History holds. A learner may go another way, so only
/// what fits is passed over. `asked` counts the presses at this place. None past the last tool.
pub fn next_tool<'a>(tools: &'a Value, made: &[&str], asked: usize) -> (usize, Option<&'a str>) {
    let tools = list(tools);
    let mut at = 0;
    for kind in made {
        if let Some(i) = tools[at..].iter().position(|t| t["makes"] == *kind) {
            at += i + 1;
        }
    }
    (at, tools.get(at + asked).and_then(|t| t["tool"].as_str()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn shared_shape_cases() {
        let all: Value = serde_json::from_str(include_str!("../../../test/shape-cases.json")).expect("shape cases");
        for case in list(&all["cases"]) {
            let shape = if case["shape"].is_string() { &all["shapes"][case["shape"].as_str().unwrap()] } else { &case["shape"] };
            let expected: Vec<String> = serde_json::from_value(case["expect"].clone()).expect("missing strings");
            assert_eq!(misses(shape, &case["inspect"], &case["holes"]), expected, "{}", case["name"]);
        }
    }

    #[test]
    fn half_of_the_turns_mirror_and_no_two_are_the_same() {
        let all = turns();
        assert_eq!((all.len(), all.iter().filter(|t| t.mirrored).count()), (48, 24));
        let mut seen: Vec<String> = all.iter().map(|t| format!("{:?}", t.of([1.0, 2.0, 3.0]))).collect();
        seen.sort();
        seen.dedup();
        assert_eq!(seen.len(), 48);
        assert_eq!(all[0].of([1.0, 2.0, 3.0]), [1.0, 2.0, 3.0]);
    }

    #[test]
    fn the_hint_names_the_tool_after_what_is_there() {
        let tools = json!([{"tool": "New Sketch", "makes": "Sketch"}, {"tool": "Rectangle"}, {"tool": "Extrude", "makes": "ExtrudeFeature"}, {"tool": "Shell", "makes": "ShellFeature"}]);
        assert_eq!(next_tool(&tools, &[], 0), (0, Some("New Sketch")));
        assert_eq!(next_tool(&tools, &["Sketch"], 0), (1, Some("Rectangle")));
        assert_eq!(next_tool(&tools, &["Sketch"], 1), (1, Some("Extrude")));
        assert_eq!(next_tool(&tools, &["Sketch", "ExtrudeFeature"], 0), (3, Some("Shell")));
        assert_eq!(next_tool(&tools, &["BoxFeature"], 0), (0, Some("New Sketch")), "their own way is not in the list");
        assert_eq!(next_tool(&tools, &["Sketch", "ExtrudeFeature", "ShellFeature"], 0), (4, None));
        assert_eq!(next_tool(&Value::Null, &[], 0), (0, None));
    }
}
