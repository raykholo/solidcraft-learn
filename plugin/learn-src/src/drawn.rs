//! What a sheet shows of its views: their frames on paper, and where a section or detail view was taken from.
//!
//! SolidCraft lists a drawing's views with `drawing.inspect`, but where a view was cut stands only in `drawing.scene`:
//! the cutting line, or the outline of a detail, is drawn on the view it was made from, under the id of the new one.
//! The same reading as `sheetMarks` in presenter/lib/session.mjs; test/sheet-marks.json holds both to it.

use serde_json::{Value, json};

/// The digits of an id as a reply writes it, in base 32.
const DIGITS: &[u8] = b"0123456789abcdefghjkmnpqrstvwxyz";

/// The number an id stands for: a sheet's groups name what drew them by that.
fn id_number(text: &str) -> Option<u64> {
    text.bytes().try_fold(0u64, |n, b| n.checked_mul(32)?.checked_add(DIGITS.iter().position(|d| *d == b)? as u64))
}

/// The corners of what a line on paper covers, or None when a piece of it is neither straight nor round.
fn bounds(path: &[Value]) -> Option<Value> {
    let mut min = [f64::MAX; 2];
    let mut max = [f64::MIN; 2];
    for piece in path {
        let at = |key: &str, i: usize| piece[key][i].as_f64();
        for i in 0..2 {
            let ends = match piece["type"].as_str()? {
                "line" => [at("a", i)?, at("b", i)?],
                "arc" => {
                    let radius = piece["radius"].as_f64()?;
                    [at("center", i)? - radius, at("center", i)? + radius]
                }
                _ => return None,
            };
            min[i] = min[i].min(ends[0]).min(ends[1]);
            max[i] = max[i].max(ends[0]).max(ends[1]);
        }
    }
    (!path.is_empty()).then(|| json!({"min": min, "max": max}))
}

/// Gives each view of the drawing its `status` (drawn, placeholder or failed) and its `box`, and a section or detail view
/// its `mark`, where this sheet shows them.
/// Views of every sheet are looked at: a section can be moved to another sheet than the view it cuts.
pub fn mark_views(drawing: &mut Value, scene: &Value) {
    let groups = scene["scene"]["groups"].as_array().map(Vec::as_slice).unwrap_or(&[]);
    let objects = scene["objects"].as_array().map(Vec::as_slice).unwrap_or(&[]);
    let states = scene["views"].as_array().map(Vec::as_slice).unwrap_or(&[]);
    for view in drawing["sheets"].as_array_mut().into_iter().flatten().filter_map(|s| s["views"].as_array_mut()).flatten() {
        if let Some(object) = objects.iter().find(|o| o["kind"] == "view" && o["object"] == view["id"] && o["boundary_mm"].is_object()) {
            view["box"] = object["boundary_mm"].clone();
        }
        if let Some(state) = states.iter().find(|s| s["view"] == view["id"] && s["status"].is_string()) {
            view["status"] = state["status"].clone();
        }
        let closed = match view["kind"].as_str() {
            Some("section") => false,
            Some("detail") => true,
            _ => continue,
        };
        let id = view["id"].as_str().and_then(id_number);
        let mark = groups
            .iter()
            .filter(|g| g["kind"] == "view_label" && id.is_some() && g["object"].as_u64() == id)
            .map(|g| &g["items"][0])
            .find(|item| item["kind"] == "stroke" && item["closed"] == closed)
            .and_then(|item| bounds(item["path"].as_array()?));
        if let Some(mark) = mark {
            view["mark"] = mark;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_id_is_read_as_the_number_it_stands_for() {
        assert_eq!(id_number("0000000000001"), Some(1));
        assert_eq!(id_number("0000000000010"), Some(32));
        assert_eq!(id_number("fzzzzzzzzzzzz"), Some(u64::MAX));
        assert_eq!(id_number("gzzzzzzzzzzzz"), None);
        assert_eq!(id_number("000000000000i"), None);
    }

    #[test]
    fn shared_sheet_cases() {
        let cases: Vec<Value> = serde_json::from_str(include_str!("../../../test/sheet-marks.json")).expect("valid sheet cases");
        for case in cases {
            let name = case["name"].as_str().expect("case name");
            let mut drawing = case["drawing"].clone();
            for scene in case["scenes"].as_array().expect("scenes") {
                mark_views(&mut drawing, &crate::slim::read(&scene.to_string(), &crate::slim::SCENE, &|_| true).expect("a scene"));
            }
            let views: Vec<&Value> = drawing["sheets"].as_array().into_iter().flatten().filter_map(|s| s["views"].as_array()).flatten().collect();
            for (id, want) in case["expect"].as_object().expect("expected views") {
                let view = views.iter().find(|v| v["id"] == id.as_str()).expect("the view");
                for key in ["box", "mark"] {
                    let corners = |v: &Value| ["min", "max"].iter().flat_map(|e| [v[*e][0].as_f64(), v[*e][1].as_f64()]).collect::<Vec<_>>();
                    assert_eq!(corners(&view[key]), corners(&want[key]), "{name}: {id} {key}");
                }
                assert_eq!(view["status"], want["status"], "{name}: {id} status");
            }
        }
    }
}
