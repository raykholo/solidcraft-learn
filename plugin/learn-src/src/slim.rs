//! Reading long replies without the parts no check looks at.
//!
//! The re-check after a change runs on a small fixed fuel budget that no setting raises. Building the whole reply ran it
//! out on a sketch of about 25 curves and rules, and the learner saw an error about fuel. A skipped part is passed over
//! without being built.

use std::fmt;

use serde::de::{DeserializeSeed, Deserializer, IgnoredAny, MapAccess, SeqAccess, Visitor};
use serde_json::{Map, Number, Value};

/// Parts of a sketch that no check reads. `checks.rs` must not use these names on a sketch.
const UNUSED: [&str; 15] = [
    "points", "world_plane", "profiles_3d", "wires", "wire_constraints", "failing", "status", "fixed", "start", "end", "center", "p", "q", "area_mm2",
    "centroid_sketch",
];

/// Where curves begin and end, which only a check with `points` reads.
const PLACES: [&str; 3] = ["start_at", "end_at", "center_at"];

/// The reply as a tree, without the unused parts; `places` keeps where the curves begin and end.
pub fn sketch(reply: &str, places: bool) -> Result<Value, serde_json::Error> {
    let mut reader = serde_json::Deserializer::from_str(reply);
    let value = Slim { skip: &UNUSED, places, only_first: None }.deserialize(&mut reader)?;
    reader.end()?;
    Ok(value)
}

/// Parts of a `document.inspect` reply that nothing here reads. A sketch with a few sizes has as many `params`.
const UNREAD: [&str; 14] = [
    "params", "metadata", "selection", "hidden_origin", "timeline_folders", "kernel", "notes", "measured_by", "face_types", "units", "dirty", "redo", "visible",
    "wires_ok",
];

/// A `document.inspect` reply as a tree, without the unread parts.
pub fn design(reply: &str) -> Result<Value, serde_json::Error> {
    let mut reader = serde_json::Deserializer::from_str(reply);
    let value = Slim { skip: &UNREAD, places: true, only_first: None }.deserialize(&mut reader)?;
    reader.end()?;
    Ok(value)
}

/// Parts of a `drawing.scene` reply that nothing here reads: every letter on the sheet is an outline of its own.
const UNSEEN: [&str; 25] = [
    "annotation_failures", "balloons", "bounds_mm", "clips", "clusters", "dimensions", "fills", "fonts", "glyphs", "hatches", "label", "notes", "out_of_date",
    "param_warnings", "pattern", "region", "rtl", "size_mm", "sketches", "slant", "source", "stats", "tables", "tags", "text",
];

/// A `drawing.scene` reply as a tree: where the views stand and whether they are drawn, and the first thing each group
/// draws. The mark a section or detail view leaves on another view begins with its line, so the rest of a group says
/// nothing more.
pub fn scene(reply: &str) -> Result<Value, serde_json::Error> {
    let mut reader = serde_json::Deserializer::from_str(reply);
    let value = Slim { skip: &UNSEEN, places: true, only_first: Some("items") }.deserialize(&mut reader)?;
    reader.end()?;
    Ok(value)
}

#[derive(Clone, Copy)]
struct Slim {
    skip: &'static [&'static str],
    places: bool,
    /// The list of which only the first item is read.
    only_first: Option<&'static str>,
}

/// A list of which only the first item is read.
struct First(Slim);

impl<'de> DeserializeSeed<'de> for First {
    type Value = Value;
    fn deserialize<D: Deserializer<'de>>(self, d: D) -> Result<Value, D::Error> {
        d.deserialize_seq(self)
    }
}

impl<'de> Visitor<'de> for First {
    type Value = Value;
    fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("a list")
    }
    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Value, A::Error> {
        let first = seq.next_element_seed(self.0)?;
        while seq.next_element::<IgnoredAny>()?.is_some() {}
        Ok(Value::Array(first.into_iter().collect()))
    }
}

impl<'de> DeserializeSeed<'de> for Slim {
    type Value = Value;
    fn deserialize<D: Deserializer<'de>>(self, d: D) -> Result<Value, D::Error> {
        d.deserialize_any(self)
    }
}

impl<'de> Visitor<'de> for Slim {
    type Value = Value;
    fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("JSON")
    }
    fn visit_unit<E>(self) -> Result<Value, E> {
        Ok(Value::Null)
    }
    fn visit_bool<E>(self, v: bool) -> Result<Value, E> {
        Ok(Value::Bool(v))
    }
    fn visit_i64<E>(self, v: i64) -> Result<Value, E> {
        Ok(Value::Number(v.into()))
    }
    fn visit_u64<E>(self, v: u64) -> Result<Value, E> {
        Ok(Value::Number(v.into()))
    }
    fn visit_f64<E>(self, v: f64) -> Result<Value, E> {
        Ok(Number::from_f64(v).map_or(Value::Null, Value::Number))
    }
    fn visit_str<E>(self, v: &str) -> Result<Value, E> {
        Ok(Value::String(v.into()))
    }
    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Value, A::Error> {
        let mut out = Vec::new();
        while let Some(v) = seq.next_element_seed(self)? {
            out.push(v);
        }
        Ok(Value::Array(out))
    }
    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Value, A::Error> {
        let mut out = Map::new();
        while let Some(key) = map.next_key::<String>()? {
            if self.skip.contains(&key.as_str()) || (!self.places && PLACES.contains(&key.as_str())) {
                map.next_value::<IgnoredAny>()?;
            } else if self.only_first == Some(key.as_str()) {
                let first = map.next_value_seed(First(self))?;
                out.insert(key, first);
            } else {
                out.insert(key, map.next_value_seed(self)?);
            }
        }
        Ok(Value::Object(out))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const REPLY: &str = r#"{"id":2,"dof":-1,"fully_constrained":true,"points":[{"id":"p1","at":[1.5,2]}],"plane":{"origin":[0,0,0],"x_dir":[1,0,0]},
        "curves":[{"id":"l1","type":"line","construction":false,"start":"p1","start_at":[0,0.5],"end_at":[30,0],"text":"a\"b"}],
        "constraints":[{"id":"k1","type":"length","value":30.5,"p":0,"q":null}],"profiles":[{"index":0,"area_mm2":4,"curves":["l1"]}]}"#;

    #[test]
    fn unused_parts_are_left_out_and_the_rest_is_as_sent() {
        let whole: Value = serde_json::from_str(REPLY).unwrap();
        let read = sketch(REPLY, true).unwrap();
        for part in ["id", "dof", "fully_constrained", "plane"] {
            assert_eq!(read[part], whole[part]);
        }
        assert_eq!(read["points"], Value::Null);
        assert_eq!(read["curves"], json!([{"id": "l1", "type": "line", "construction": false, "start_at": [0, 0.5], "end_at": [30, 0], "text": "a\"b"}]));
        assert_eq!(read["constraints"], json!([{"id": "k1", "type": "length", "value": 30.5}]));
        assert_eq!(read["profiles"], json!([{"index": 0, "curves": ["l1"]}]));
    }

    #[test]
    fn places_are_read_only_when_asked_for() {
        assert!(sketch(REPLY, false).unwrap()["curves"][0].get("start_at").is_none());
        assert!(sketch("{\"id\":", false).is_err());
    }

    #[test]
    fn a_sheet_is_read_with_the_first_thing_each_group_draws() {
        let read = scene(
            r#"{"sheet":"s","scene":{"size_mm":[420,297],"groups":[{"object":18446744073709551615,"kind":"view_label","items":[{"kind":"stroke","path":[{"type":"line","a":[1,2],"b":[3,2]}],"closed":false,"width_mm":0.25,"pattern":{"on":[1]}},{"kind":"text","glyphs":[1,2]}]},
            {"object":4,"kind":"view","items":[]}],"fonts":[{}]},"views":[{"view":"v","status":"drawn","stats":{"lines":4},"label":{"drawn":true}}],"objects":[{"object":"v","kind":"view","bounds_mm":{},"boundary_mm":{"min":[0,0],"max":[4,4]}}]}"#,
        )
        .unwrap();
        assert_eq!(read["scene"]["groups"][0]["object"].as_u64(), Some(u64::MAX));
        assert_eq!(read["scene"]["groups"][0]["items"], json!([{"kind": "stroke", "path": [{"type": "line", "a": [1, 2], "b": [3, 2]}], "closed": false, "width_mm": 0.25}]));
        assert_eq!(read["scene"]["groups"][1]["items"], json!([]));
        assert_eq!(read["objects"], json!([{"object": "v", "kind": "view", "boundary_mm": {"min": [0, 0], "max": [4, 4]}}]));
        assert_eq!(read["views"], json!([{"view": "v", "status": "drawn"}]));
        assert!(read["scene"].get("fonts").is_none());
    }

    #[test]
    fn a_design_is_read_without_its_parameters() {
        let read = design(r#"{"active_sketch":null,"params":[{"name":"d1"}],"sketches":[{"id":1,"curves":5,"wires_ok":true}],"timeline":[{"id":1,"name":"Sketch1","type":"Sketch"}],"undo":0}"#).unwrap();
        assert_eq!(read, json!({"active_sketch": null, "sketches": [{"id": 1, "curves": 5}], "timeline": [{"id": 1, "name": "Sketch1", "type": "Sketch"}], "undo": 0}));
    }
}
