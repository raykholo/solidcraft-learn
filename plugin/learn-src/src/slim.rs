//! Reading the app's replies without the parts nothing here looks at.
//!
//! The re-check after a change runs on a small fixed fuel budget that no setting raises. Building a whole reply ran it
//! out on a sketch of eight lines, and the learner saw an error about fuel. This reader goes through the text once:
//! it builds only the parts it was told to keep, passes over the rest a byte at a time, and stops by itself when
//! whoever pays for it says there is too little left.

use std::{borrow::Cow, fmt};

use serde_json::{Map, Number, Value};

use crate::checks::Needs;

/// Which parts of a reply to build. A list is kept as its members are.
pub enum Keep {
    All,
    /// Of an object, only these keys. Anything that isn't an object is kept.
    Only(&'static [(&'static str, Keep)]),
    /// Of a list, only the first item, and of that these parts.
    First(&'static Keep),
}

use Keep::{All, First, Only};

// A check that reads another field needs it here too, or finds it missing. The test at the end judges every shared case
// both ways, so a case for the new field fails until it is listed.

/// Of each sketch in `document.inspect`. The next build tells by the curves whether anything was drawn since the step
/// began (`light` in again.rs); the release build has no use for them, and less fuel.
#[cfg(feature = "next")]
const SKETCHES: Keep = Only(&[("id", All), ("curves", All)]);
#[cfg(not(feature = "next"))]
const SKETCHES: Keep = Only(&[("id", All)]);

/// `document.inspect`.
pub static DESIGN: Keep = Only(&[
    ("active_sketch", All),
    ("marker", All),
    ("path", All),
    ("undo", All),
    ("sketches", SKETCHES),
    ("timeline", Only(&[("id", All), ("name", All), ("type", All), ("error", All), ("rolled_back", All), ("suppressed", All)])),
    ("bodies", Only(&[("name", All), ("error", All), ("volume_mm3", All), ("bbox", All), ("center_of_mass", All)])),
]);

/// `timeline.inspect`: what a step's dialog says.
pub static DEFINITION: Keep = Only(&[
    ("id", All),
    ("inputs", Only(&[("label", All), ("expression", All)])),
    // Whole: `sits` and `chosen` name fields of their own, and it is one feature's.
    ("definition", All),
]);

/// `parameters.list`.
pub static PARAMETERS: Keep = Only(&[("parameters", Only(&[("name", All), ("value", All), ("unit", All)]))]);

/// `model.faces`.
pub static FACES: Keep = Only(&[("faces", Only(&[("index", All), ("plane_normal", All), ("centroid", All)]))]);

/// `inspect.holes`.
pub static HOLES: Keep = Only(&[(
    "holes",
    Only(&[
        ("center", All),
        ("axis", All),
        ("depth", All),
        ("through", All),
        ("diameter", All),
        ("countersink", Only(&[("diameter", All), ("angle_deg", All)])),
        ("counterbore", Only(&[("diameter", All), ("depth", All)])),
        ("thread", Only(&[("designation", All)])),
    ]),
)]);

/// `component.list`.
pub static COMPONENTS: Keep = Only(&[(
    "components",
    Only(&[("id", All), ("name", All), ("children", Only(&[("id", All), ("component", All), ("grounded", All)])), ("occurrences", Only(&[("id", All)]))]),
)]);

/// `joint.list`.
pub static JOINTS: Keep = Only(&[
    (
        "joints",
        Only(&[
            ("id", All),
            ("a", All),
            ("b", All),
            ("a_inside", All),
            ("b_inside", All),
            ("name", All),
            ("type", All),
            ("suppressed", All),
            ("values", Only(&[("name", All), ("value", All)])),
            ("frame_a", Only(&[("origin", All), ("z", All)])),
            ("frame_b", Only(&[("origin", All), ("z", All)])),
        ]),
    ),
    ("links", Only(&[("a", All), ("b", All), ("ratio", All), ("error", All)])),
]);

/// `drawing.scene`: where the views stand and whether they are drawn, and the first thing each group draws. The mark a
/// section or detail view leaves on another view begins with its line, so the rest of a group says nothing more.
pub static SCENE: Keep = Only(&[
    ("scene", Only(&[("groups", Only(&[("object", All), ("kind", All), ("items", First(&Only(&[("kind", All), ("closed", All), ("path", All)])))]))])),
    ("views", Only(&[("view", All), ("status", All)])),
    ("objects", Only(&[("object", All), ("kind", All), ("boundary_mm", All)])),
]);

// The parts of `sketch.inspect`.
static CURVES: Keep = Only(&[("id", All), ("type", All), ("construction", All), ("link", All), ("radius", All)]);
static CURVES_PLACED: Keep =
    Only(&[("id", All), ("type", All), ("construction", All), ("link", All), ("radius", All), ("start_at", All), ("end_at", All), ("center_at", All), ("points_at", All), ("periodic", All)]);
static CONSTRAINTS: Keep = Only(&[("type", All), ("l", All), ("value", All), ("param", All), ("expression", All)]);
static PROFILES: Keep = Only(&[("curves", All), ("holes", All)]);
static LINKS: Keep = Only(&[("id", All), ("kind", All), ("source", Only(&[("text", All), ("height", All)]))]);

/// Which part of a sketch to keep under this key, for a check that needs `needs`.
fn of_sketch(key: &str, needs: &Needs) -> Option<&'static Keep> {
    match key {
        "id" | "dof" | "fully_constrained" => Some(&All),
        "curves" => Some(if needs.places { &CURVES_PLACED } else { &CURVES }),
        // Which curves are the learner's own depends on these, so every count does.
        "links" => Some(&LINKS),
        "plane" if needs.plane => Some(&All),
        "constraints" if needs.constraints => Some(&CONSTRAINTS),
        "profiles" if needs.profiles => Some(&PROFILES),
        _ => None,
    }
}

/// Why a reply was not read to its end.
#[derive(Debug, PartialEq)]
pub enum Stop {
    /// Too little fuel is left to go on.
    Spent,
    /// Not JSON, from this byte on.
    Broken(usize),
}

impl fmt::Display for Stop {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Stop::Spent => f.write_str("too long to read here"),
            Stop::Broken(at) => write!(f, "not JSON at byte {at}"),
        }
    }
}

/// Told how many values were built since it was last asked; false stops the reader.
pub type Affords<'a> = &'a dyn Fn(usize) -> bool;

/// Asked at least this often. Asking is a call to the app, which has a price of its own.
const EVERY_BYTES: usize = 1_000;
const EVERY_VALUES: usize = 24;

/// A reply as a tree of the parts to keep.
pub fn read(reply: &str, keep: &Keep, affords: Affords) -> Result<Value, Stop> {
    let mut reader = Reader::new(reply, affords);
    let value = reader.value(keep)?;
    reader.end()?;
    Ok(value)
}

/// A `sketch.inspect` reply as a tree of what a check with these needs looks at.
pub fn sketch(reply: &str, needs: &Needs, affords: Affords) -> Result<Value, Stop> {
    let mut reader = Reader::new(reply, affords);
    reader.space();
    if reader.peek() != Some(b'{') {
        return Err(reader.broken());
    }
    let value = reader.object(|key| of_sketch(key, needs))?;
    reader.end()?;
    Ok(value)
}

struct Reader<'a> {
    text: &'a str,
    bytes: &'a [u8],
    at: usize,
    affords: Affords<'a>,
    /// Where it asked last, and how many values it has built since.
    asked: usize,
    built: usize,
}

impl<'a> Reader<'a> {
    fn new(text: &'a str, affords: Affords<'a>) -> Self {
        Reader { text, bytes: text.as_bytes(), at: 0, affords, asked: 0, built: 0 }
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.at).copied()
    }

    fn broken(&self) -> Stop {
        Stop::Broken(self.at)
    }

    fn space(&mut self) {
        while matches!(self.peek(), Some(b' ' | b'\n' | b'\r' | b'\t')) {
            self.at += 1;
        }
    }

    fn ask(&mut self) -> Result<(), Stop> {
        self.asked = self.at;
        if (self.affords)(std::mem::take(&mut self.built)) { Ok(()) } else { Err(Stop::Spent) }
    }

    fn ask_if_due(&mut self) -> Result<(), Stop> {
        if self.at - self.asked >= EVERY_BYTES || self.built >= EVERY_VALUES { self.ask() } else { Ok(()) }
    }

    /// Nothing may follow. What was built still has to be judged, so it asks once more.
    fn end(&mut self) -> Result<(), Stop> {
        self.space();
        if self.at < self.bytes.len() {
            return Err(self.broken());
        }
        self.ask()
    }

    fn value(&mut self, keep: &Keep) -> Result<Value, Stop> {
        self.space();
        self.built += 1;
        self.ask_if_due()?;
        match self.peek() {
            Some(b'{') => self.object(|key| match keep {
                All => Some(&All),
                Only(keys) => keys.iter().find(|(k, _)| *k == key).map(|(_, k)| k),
                First(keep) => Some(*keep),
            }),
            Some(b'[') => self.array(keep),
            Some(b'"') => Ok(Value::String(self.string()?.into_owned())),
            Some(b'-' | b'0'..=b'9') => self.number(),
            Some(b't') => self.word("true", Value::Bool(true)),
            Some(b'f') => self.word("false", Value::Bool(false)),
            Some(b'n') => self.word("null", Value::Null),
            _ => Err(self.broken()),
        }
    }

    /// At its `{`.
    fn object<'k>(&mut self, keep_of: impl Fn(&str) -> Option<&'k Keep>) -> Result<Value, Stop> {
        let mut out = Map::new();
        self.at += 1;
        self.space();
        if self.peek() == Some(b'}') {
            self.at += 1;
            return Ok(Value::Object(out));
        }
        loop {
            self.space();
            if self.peek() != Some(b'"') {
                return Err(self.broken());
            }
            let key = self.string()?;
            self.space();
            if self.peek() != Some(b':') {
                return Err(self.broken());
            }
            self.at += 1;
            match keep_of(&key) {
                Some(keep) => {
                    let value = self.value(keep)?;
                    out.insert(key.into_owned(), value);
                }
                None => self.pass_over()?,
            }
            self.space();
            match self.peek() {
                Some(b',') => self.at += 1,
                Some(b'}') => {
                    self.at += 1;
                    return Ok(Value::Object(out));
                }
                _ => return Err(self.broken()),
            }
        }
    }

    /// At its `[`.
    fn array(&mut self, keep: &Keep) -> Result<Value, Stop> {
        let mut out = Vec::new();
        self.at += 1;
        self.space();
        if self.peek() == Some(b']') {
            self.at += 1;
            return Ok(Value::Array(out));
        }
        loop {
            match keep {
                First(_) if !out.is_empty() => self.pass_over()?,
                First(first) => out.push(self.value(first)?),
                _ => out.push(self.value(keep)?),
            }
            self.space();
            match self.peek() {
                Some(b',') => self.at += 1,
                Some(b']') => {
                    self.at += 1;
                    return Ok(Value::Array(out));
                }
                _ => return Err(self.broken()),
            }
        }
    }

    fn word(&mut self, word: &str, value: Value) -> Result<Value, Stop> {
        if !self.bytes[self.at..].starts_with(word.as_bytes()) {
            return Err(self.broken());
        }
        self.at += word.len();
        Ok(value)
    }

    /// At its opening quote. Text without a backslash, nearly all of it, is not copied.
    fn string(&mut self) -> Result<Cow<'a, str>, Stop> {
        let (text, start) = (self.text, self.at);
        if !self.pass_string()? {
            return Ok(Cow::Borrowed(&text[start + 1..self.at - 1]));
        }
        serde_json::from_str::<String>(&text[start..self.at]).map(Cow::Owned).map_err(|_| Stop::Broken(start))
    }

    /// Goes past a string, from its opening quote. Whether it had a backslash in it.
    fn pass_string(&mut self) -> Result<bool, Stop> {
        let (bytes, mut at, mut escaped) = (self.bytes, self.at + 1, false);
        loop {
            match bytes.get(at) {
                Some(b'"') => {
                    self.at = at + 1;
                    return Ok(escaped);
                }
                Some(b'\\') => {
                    escaped = true;
                    at += 2;
                }
                Some(_) => at += 1,
                None => return Err(Stop::Broken(at)),
            }
        }
    }

    fn number(&mut self) -> Result<Value, Stop> {
        /// Up to 15 digits and these are exact, so one division gives the nearest number, as a full parser would.
        const TENS: [f64; 16] = [1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15];
        let start = self.at;
        let negative = self.peek() == Some(b'-');
        if negative {
            self.at += 1;
        }
        let mut n: u64 = 0;
        let whole = self.digits(&mut n);
        if whole == 0 {
            return Err(self.broken());
        }
        let point = self.peek() == Some(b'.');
        let mut after = 0;
        if point {
            self.at += 1;
            after = self.digits(&mut n);
            if after == 0 {
                return Err(self.broken());
            }
        }
        let power = matches!(self.peek(), Some(b'e' | b'E'));
        if !power && point && whole + after <= 15 {
            let value = n as f64 / TENS[after];
            return Ok(Number::from_f64(if negative { -value } else { value }).map_or(Value::Null, Value::Number));
        }
        if !power && !point && whole <= 18 && !(negative && n == 0) {
            return Ok(Value::Number(if negative { (-(n as i64)).into() } else { n.into() }));
        }
        while matches!(self.peek(), Some(b'0'..=b'9' | b'e' | b'E' | b'+' | b'-')) {
            self.at += 1;
        }
        serde_json::from_str(&self.text[start..self.at]).map_err(|_| Stop::Broken(start))
    }

    /// Adds the digits here to `n`; how many there were. Past 19 of them `n` is no use, and isn't used.
    fn digits(&mut self, n: &mut u64) -> usize {
        let start = self.at;
        while let Some(d @ b'0'..=b'9') = self.peek() {
            *n = n.wrapping_mul(10).wrapping_add(u64::from(d - b'0'));
            self.at += 1;
        }
        self.at - start
    }

    /// Goes past a value without building it.
    fn pass_over(&mut self) -> Result<(), Stop> {
        self.space();
        match self.peek() {
            Some(b'"') => {
                self.pass_string()?;
            }
            Some(b'{' | b'[') => {
                let mut depth = 0usize;
                loop {
                    match self.peek() {
                        Some(b'"') => {
                            self.pass_string()?;
                            self.ask_if_due()?;
                        }
                        Some(b'{' | b'[') => {
                            depth += 1;
                            self.at += 1;
                        }
                        Some(b'}' | b']') => {
                            depth -= 1;
                            self.at += 1;
                            if depth == 0 {
                                break;
                            }
                            self.ask_if_due()?;
                        }
                        Some(_) => self.at += 1,
                        None => return Err(self.broken()),
                    }
                }
            }
            None | Some(b',' | b':' | b'}' | b']') => return Err(self.broken()),
            Some(_) => {
                while !matches!(self.peek(), None | Some(b',' | b'}' | b']' | b' ' | b'\n' | b'\r' | b'\t')) {
                    self.at += 1;
                }
            }
        }
        self.ask_if_due()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::checks::{self, Snapshot};
    use serde_json::json;
    use std::cell::Cell;

    const REPLY: &str = r#"{"id":2,"dof":-1,"fully_constrained":true,"points":[{"id":"p1","at":[1.5,2]}],"plane":{"origin":[0,0,0],"x_dir":[1,0,0]},
        "curves":[{"id":"l1","type":"line","construction":false,"start":"p1","start_at":[0,0.5],"end_at":[30,0]}],
        "constraints":[{"id":"k1","type":"length","value":30.5,"p":0,"q":null}],"profiles":[{"index":0,"area_mm2":4,"curves":["l1"]}],"links":[]}"#;

    fn free(_: usize) -> bool {
        true
    }

    #[test]
    fn only_what_the_check_asks_for_is_built() {
        let read = |check: Value| sketch(REPLY, &checks::needs(&check), &free).unwrap();
        let least = json!({"id": 2, "dof": -1, "fully_constrained": true, "curves": [{"id": "l1", "type": "line", "construction": false}], "links": []});
        assert_eq!(read(json!({"kind": "sketch", "lines": {"min": 1}})), least);
        let sizes = read(json!({"kind": "sketch", "sizes": [30.5]}));
        assert_eq!(sizes["constraints"], json!([{"type": "length", "value": 30.5}]));
        assert_eq!(sizes.get("profiles"), None);
        let closed = read(json!({"all": [{"kind": "sketch", "profiles": {"min": 1}}, {"kind": "sketch", "plane": "XY"}]}));
        assert_eq!(closed["profiles"], json!([{"curves": ["l1"]}]));
        assert_eq!(closed["plane"], json!({"origin": [0, 0, 0], "x_dir": [1, 0, 0]}));
        assert_eq!(read(json!({"kind": "sketch", "points": [[0, 0.5]]}))["curves"][0]["start_at"], json!([0, 0.5]));
    }

    #[test]
    fn a_design_is_read_without_its_parameters() {
        let reply = r#"{"active_sketch":null,"params":[{"name":"d1"}],"sketches":[{"id":1,"curves":5,"wires_ok":true}],"timeline":[{"id":1,"name":"Sketch1","type":"Sketch","ms":2}],"undo":0}"#;
        let sketch = if cfg!(feature = "next") { json!({"id": 1, "curves": 5}) } else { json!({"id": 1}) };
        assert_eq!(read(reply, &DESIGN, &free).unwrap(), json!({"active_sketch": null, "sketches": [sketch], "timeline": [{"id": 1, "name": "Sketch1", "type": "Sketch"}], "undo": 0}));
    }

    #[test]
    fn a_sheet_is_read_with_the_first_thing_each_group_draws() {
        let reply = r#"{"sheet":"s","scene":{"size_mm":[420,297],"groups":[{"object":18446744073709551615,"kind":"view_label","items":[{"kind":"stroke","path":[{"type":"line","a":[1,2],"b":[3,2]}],"closed":false,"width_mm":0.25},{"kind":"text","glyphs":[1]}]},
            {"object":4,"kind":"view","items":[]}],"fonts":[{}]},"views":[{"view":"v","status":"drawn","stats":{"lines":4}}],"objects":[{"object":"v","kind":"view","bounds_mm":{},"boundary_mm":{"min":[0,0],"max":[4,4]}}]}"#;
        let first = json!([{"kind": "stroke", "path": [{"type": "line", "a": [1, 2], "b": [3, 2]}], "closed": false}]);
        let groups = json!([{"object": u64::MAX, "kind": "view_label", "items": first}, {"object": 4, "kind": "view", "items": []}]);
        let sheet = json!({"scene": {"groups": groups}, "views": [{"view": "v", "status": "drawn"}], "objects": [{"object": "v", "kind": "view", "boundary_mm": {"min": [0, 0], "max": [4, 4]}}]});
        assert_eq!(read(reply, &SCENE, &free).unwrap(), sheet);
    }

    /// Start over compares this short look with one taken from a whole reply.
    #[cfg(feature = "next")]
    #[test]
    fn the_short_look_at_a_design_is_the_same_from_what_is_kept() {
        let reply = r#"{"active_sketch":2,"marker":3,"sketches":[{"id":1,"curves":5,"visible":true},{"id":2,"curves":0}],"timeline":[{"id":1}],"bodies":[{"name":"Body1","visible":true}]}"#;
        let whole: Value = serde_json::from_str(reply).unwrap();
        assert_eq!(crate::again::light(&read(reply, &DESIGN, &free).unwrap()), crate::again::light(&whole));
        assert_eq!(crate::again::light(&whole)["sketches"], json!([[1, 5], [2, 0]]));
    }

    #[test]
    fn everything_reads_as_serde_reads_it() {
        for text in [
            REPLY,
            r#" { "a" : [ ] , "b" : { } , "c" : "x\"y\\\u00e9\n" , "d\"" : "é ✓" } "#,
            "[0, -0, -0.0, 7, -7, 30.0, 0.1, -12.375, 19.999999999999996, 123456789012345.6, 1e3, 2.5E-7, 999999999999999999, 18446744073709551615, -9223372036854775808, 0.000001]",
            "[true, false, null, \"\"]",
            "3",
        ] {
            let whole: Value = serde_json::from_str(text).unwrap();
            let read = read(text, &All, &free).unwrap();
            assert_eq!(read, whole);
            assert_eq!(read.to_string(), whole.to_string());
        }
    }

    #[test]
    fn what_is_cut_off_or_not_json_is_refused() {
        for end in 1..REPLY.len() {
            assert!(read(&REPLY[..end], &All, &free).is_err(), "cut at {end}");
            assert!(sketch(&REPLY[..end], &checks::needs(&Value::Null), &free).is_err(), "cut at {end}");
        }
        for text in ["", "{,}", "[1 2]", "{\"a\" 1}", "[1,]", "tru", "-", "1.", "{} {}", "{\"a\":}"] {
            assert!(read(text, &All, &free).is_err(), "{text}");
            assert!(read(text, &Only(&[]), &free).is_err(), "{text}");
        }
    }

    #[test]
    fn it_stops_soon_after_there_is_too_little_left() {
        let long = format!("{{\"kept\":[{0}],\"passed\":[{0}]}}", vec!["{\"id\":\"l1\",\"at\":[1.5,2.5]}"; 400].join(","));
        let keep = Only(&[("kept", All)]);
        for allowed in [0, 1, 5, 20] {
            let asked = Cell::new(0);
            let affords = |_: usize| {
                asked.set(asked.get() + 1);
                asked.get() <= allowed
            };
            assert_eq!(read(&long, &keep, &affords), Err(Stop::Spent));
            assert_eq!(asked.get(), allowed + 1);
        }
        let built = Cell::new(0);
        let count = |n: usize| {
            assert!(n <= EVERY_VALUES);
            built.set(built.get() + n);
            true
        };
        read(&long, &keep, &count).unwrap();
        assert_eq!(built.get(), 2 + 400 * 5, "the object, its list, and in each member itself, two values and two numbers");
    }

    #[test]
    fn every_shared_case_is_judged_the_same_from_what_is_kept() {
        let cases: Vec<Value> = serde_json::from_str(include_str!("../../../test/check-cases.json")).unwrap();
        for case in cases {
            let mut check = case["check"].clone();
            // What it measures from, as for the shared cases in checks.rs.
            for (kind, from) in [("camera_moved", "base_camera"), ("sketch_moved", "base_ends")] {
                if check["kind"] == kind && !case[from].is_null() {
                    check["from"] = case[from].clone();
                }
            }
            let (check, sent) = (&check, &case["snapshot"]);
            let list = |key: &str| sent[key].as_array().cloned().unwrap_or_default();
            let needs = checks::needs(check);
            let kept = |v: &Value, keep: &Keep| read(&v.to_string(), keep, &free).unwrap();
            let snapshot = |slim: bool| {
                let part = |key: &str, keep: &Keep| if slim { kept(&sent[key], keep) } else { sent[key].clone() };
                Snapshot {
                    camera: case["camera"].clone(),
                    inspect: {
                        let mut inspect = part("inspect", &DESIGN);
                        // This comes from the window and not from the reply: lib.rs adds it after the reading.
                        if !sent["inspect"]["saved"].is_null() {
                            inspect["saved"] = sent["inspect"]["saved"].clone();
                        }
                        inspect
                    },
                    sketches: list("sketches").iter().map(|s| if slim { sketch(&s.to_string(), &needs, &free).unwrap() } else { s.clone() }).collect(),
                    definitions: list("definitions").iter().map(|d| if slim { kept(d, &DEFINITION) } else { d.clone() }).collect(),
                    parameters: part("parameters", &PARAMETERS),
                    holes: part("holes", &HOLES),
                    components: part("components", &COMPONENTS),
                    joints: part("joints", &JOINTS),
                    config: sent["config"].clone(),
                    mass: sent["mass"].clone(),
                    explode: sent["explode"].clone(),
                    sheet_rules: sent["sheet_rules"].clone(),
                    drawing: sent["drawing"].clone(),
                    interference: sent["interference"].clone(),
                }
            };
            let [whole, slim] = [false, true].map(|slim| checks::evaluate(check, &snapshot(slim), case["base_volume"].as_f64()));
            assert_eq!((slim.ok, slim.missing), (whole.ok, whole.missing), "{}", case["name"]);
        }
    }
}
