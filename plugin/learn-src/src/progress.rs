//! Learner progress: who is learning on this computer and how far each person got. The shape is
//! schema/progress.schema.json; presenter/lib/progress.mjs is the same model, and both run the
//! cases in test/progress-cases.json.

#[cfg(any(feature = "next", test))]
use serde_json::Map;
use serde_json::{Value, json};

#[cfg(any(feature = "next", test))]
pub const FORMAT: &str = "solidcraft-learn-progress";
pub const MAX_LEARNERS: usize = 20;
const MAX_NAME: usize = 40;

/// A name as stored: trimmed, single spaces, at most 40 characters, or the fallback.
pub fn clean_name(name: &str, fallback: &str) -> String {
    let joined = name.split_whitespace().collect::<Vec<_>>().join(" ");
    let cut: String = joined.chars().take(MAX_NAME).collect();
    if cut.is_empty() { fallback.to_string() } else { cut }
}

pub fn new_learners(now: u64) -> Value {
    json!({"v": 1, "current": "a", "list": [{"id": "a", "name": "Me", "created": now}]})
}

pub fn empty_progress() -> Value {
    json!({"v": 1, "lessons": {}})
}

fn list(learners: &Value) -> &[Value] {
    learners["list"].as_array().map(Vec::as_slice).unwrap_or(&[])
}

fn list_mut(learners: &mut Value) -> &mut Vec<Value> {
    if !learners["list"].is_array() {
        learners["list"] = json!([]);
    }
    learners["list"].as_array_mut().expect("list is an array")
}

fn to36(mut n: u64) -> String {
    let digits = b"0123456789abcdefghijklmnopqrstuvwxyz";
    let mut out = Vec::new();
    loop {
        out.push(digits[(n % 36) as usize]);
        n /= 36;
        if n == 0 {
            break;
        }
    }
    out.reverse();
    String::from_utf8(out).unwrap_or_default()
}

/// Short base-36 ids, one more than the largest in use: a, b, ... z, 10 ...
fn next_id(learners: &Value) -> String {
    let top = list(learners).iter().filter_map(|l| u64::from_str_radix(l["id"].as_str()?, 36).ok()).fold(9, u64::max);
    to36(top + 1)
}

pub fn find<'a>(learners: &'a Value, id: &str) -> Option<&'a Value> {
    list(learners).iter().find(|l| l["id"] == id)
}

pub fn current(learners: &Value) -> String {
    learners["current"].as_str().unwrap_or("a").to_string()
}

pub fn count(learners: &Value) -> usize {
    list(learners).len()
}

/// Adds a learner and makes them current; None when the list is full.
pub fn add_learner(learners: &mut Value, name: &str, now: u64) -> Option<String> {
    let n = count(learners);
    if n >= MAX_LEARNERS {
        return None;
    }
    let id = next_id(learners);
    let name = clean_name(name, &format!("Learner {}", n + 1));
    list_mut(learners).push(json!({"id": id, "name": name, "created": now}));
    learners["current"] = json!(id);
    Some(id)
}

pub fn rename_learner(learners: &mut Value, id: &str, name: &str) {
    if let Some(l) = list_mut(learners).iter_mut().find(|l| l["id"] == id) {
        let old = l["name"].as_str().unwrap_or("Me").to_string();
        l["name"] = json!(clean_name(name, &old));
    }
}

/// Removes a learner; the last one stays.
pub fn remove_learner(learners: &mut Value, id: &str) -> bool {
    if count(learners) <= 1 {
        return false;
    }
    let all = list_mut(learners);
    let Some(i) = all.iter().position(|l| l["id"] == id) else {
        return false;
    };
    all.remove(i);
    let first = all[0]["id"].clone();
    if learners["current"] == id {
        learners["current"] = first;
    }
    true
}

fn entry<'a>(progress: &'a mut Value, lesson: &str) -> &'a mut Value {
    if !progress["lessons"].is_object() {
        progress["lessons"] = json!({});
    }
    let lessons = progress["lessons"].as_object_mut().expect("lessons is an object");
    lessons.entry(lesson.to_string()).or_insert_with(|| json!({"steps": 0, "last": 0}))
}

// A finished lesson is only a short code in `done`, a space-separated list: every step then counts as
// done and Start passes it by, so nothing else about it is kept. The code is "~" and four base-36
// digits of a hash of the lesson id, so 20 learners take about 6 bytes per lesson each, well inside the
// host's 64 KiB for a course of several hundred lessons; the tests fail if two lessons share a code.
// Progress saved before this kept full ids in `done`, and before that lessons[id] = {done: time};
// both still count, and become codes on the next change.

/// The code `done` keeps for a finished lesson.
pub fn done_code(lesson: &str) -> String {
    if is_code(lesson) {
        return lesson.to_string();
    }
    let mut h: u32 = 0x811c_9dc5;
    for b in lesson.bytes() {
        h = (h ^ b as u32).wrapping_mul(0x0100_0193);
    }
    let mut n = h % (36 * 36 * 36 * 36);
    let mut digits = [b'0'; 4];
    for d in digits.iter_mut().rev() {
        *d = b"0123456789abcdefghijklmnopqrstuvwxyz"[(n % 36) as usize];
        n /= 36;
    }
    format!("~{}", std::str::from_utf8(&digits).expect("ascii"))
}

fn is_code(s: &str) -> bool {
    s.len() == 5 && s.starts_with('~') && s[1..].bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
}

fn done_codes(progress: &Value) -> Vec<String> {
    progress["done"].as_str().filter(|s| !s.is_empty()).map(|s| s.split(' ').map(done_code).collect()).unwrap_or_default()
}

/// Moves finished lessons kept an older way, as full ids in `done` or as {done: time}, into codes.
fn tidy(progress: &mut Value) {
    if progress["done"].as_str().is_some_and(|s| s.split(' ').any(|e| !is_code(e))) {
        let mut codes: Vec<String> = Vec::new();
        for c in done_codes(progress) {
            if !codes.contains(&c) {
                codes.push(c);
            }
        }
        progress["done"] = json!(codes.join(" "));
    }
    let old: Vec<String> = progress["lessons"].as_object().map(|m| m.iter().filter(|(_, e)| !e["done"].is_null()).map(|(k, _)| k.clone()).collect()).unwrap_or_default();
    for lesson in old {
        mark_done(progress, &lesson);
    }
}

/// `lesson` is a lesson id, or a code from another computer's `done`.
fn mark_done(progress: &mut Value, lesson: &str) {
    if let Some(m) = progress["lessons"].as_object_mut() {
        m.remove(lesson);
    }
    let code = done_code(lesson);
    let mut codes = done_codes(progress);
    if !codes.contains(&code) {
        codes.push(code);
        progress["done"] = json!(codes.join(" "));
    }
}

pub fn at(progress: &mut Value, lesson: &str, step: usize, mode: &str) {
    tidy(progress);
    progress["at"] = json!(lesson);
    if is_done(progress, lesson) {
        return;
    }
    let e = entry(progress, lesson);
    e["last"] = json!(step);
    if !mode.is_empty() {
        e["mode"] = json!(mode);
    }
}

/// Steps past 52 are not recorded, since JSON numbers hold 53 bits exactly.
pub fn step_done(progress: &mut Value, lesson: &str, step: usize) {
    tidy(progress);
    if step > 52 || is_done(progress, lesson) {
        return;
    }
    let e = entry(progress, lesson);
    e["steps"] = json!(e["steps"].as_u64().unwrap_or(0) | (1u64 << step));
}

pub fn finish(progress: &mut Value, lesson: &str) {
    tidy(progress);
    mark_done(progress, lesson);
}

/// Where a learner stands in the lesson on the page.
pub struct Place<'a> {
    pub lesson: &'a str,
    pub step: usize,
    /// The last step behind them; -1 before the first.
    pub reached: i64,
    pub finished: bool,
    /// "t" for doing the steps themselves, "w" for watching.
    pub mode: &'a str,
    /// They only looked a step up. We built the ones before it, and their own lesson waits where it was.
    pub visit: bool,
}

/// Writes down where a learner stands. A visit leaves everything as it was, also in the lesson it goes to: they may be
/// further on in it themselves.
pub fn record(progress: &mut Value, place: &Place) {
    if place.visit {
        return;
    }
    at(progress, place.lesson, place.step, place.mode);
    for i in 0..=place.reached {
        step_done(progress, place.lesson, i as usize);
    }
    if place.finished && !is_done(progress, place.lesson) {
        finish(progress, place.lesson);
    }
}

pub fn is_done(progress: &Value, lesson: &str) -> bool {
    done_codes(progress).contains(&done_code(lesson)) || !progress["lessons"][lesson]["done"].is_null()
}

/// Where Start goes: (lesson id, step). `lessons` is the course's (id, step count) in order.
pub fn resume_point(progress: &Value, lessons: &[(String, usize)]) -> (String, usize) {
    let place = |id: &str, n: usize| (id.to_string(), (progress["lessons"][id]["last"].as_u64().unwrap_or(0) as usize).min(n.saturating_sub(1)));
    if let Some(at) = progress["at"].as_str()
        && let Some((id, n)) = lessons.iter().find(|(id, _)| id == at)
        && !is_done(progress, id)
    {
        return place(id, *n);
    }
    // On from the lesson they were in; what they skipped before it comes last.
    let from = progress["at"].as_str().and_then(|at| lessons.iter().position(|(id, _)| id == at)).map_or(0, |i| i + 1);
    match lessons[from..].iter().chain(&lessons[..from]).find(|(id, _)| !is_done(progress, id)) {
        Some((id, n)) => place(id, *n),
        None => (lessons.first().map(|l| l.0.clone()).unwrap_or_default(), 0),
    }
}

#[cfg(any(feature = "next", test))]
pub fn export_file(learners: &Value, progress_of: impl Fn(&str) -> Option<Value>) -> Value {
    let items: Vec<Value> = list(learners)
        .iter()
        .map(|l| {
            let id = l["id"].as_str().unwrap_or_default();
            json!({"learner": l, "progress": progress_of(id).unwrap_or_else(empty_progress)})
        })
        .collect();
    json!({"format": FORMAT, "v": 1, "learners": items})
}

#[cfg(any(feature = "next", test))]
fn merge_lesson(progress: &mut Value, lesson: &str, from: &Value) {
    if is_done(progress, lesson) {
        return;
    }
    let into = entry(progress, lesson);
    into["steps"] = json!(into["steps"].as_u64().unwrap_or(0) | from["steps"].as_u64().unwrap_or(0));
    into["last"] = json!(into["last"].as_u64().unwrap_or(0).max(from["last"].as_u64().unwrap_or(0)));
    if from["mode"].is_string() && !into["mode"].is_string() {
        into["mode"] = from["mode"].clone();
    }
}

#[cfg(any(feature = "next", test))]
fn plain_id(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// Reads an export file into this computer's learners: same name (ignoring case) merges, anyone
/// else is added while there is room. Returns {added, merged, skipped}, or Err when the file
/// isn't a progress export.
#[cfg(any(feature = "next", test))]
pub fn import_file(learners: &mut Value, progress_of: impl Fn(&str) -> Option<Value>, mut set_progress: impl FnMut(&str, Value), file: &Value) -> Result<Value, String> {
    if file["format"] != FORMAT || file["v"] != 1 || !file["learners"].is_array() {
        return Err("not a SolidCraft Learn progress file".into());
    }
    let (mut added, mut merged, mut skipped) = (Vec::new(), Vec::new(), Vec::new());
    for item in file["learners"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
        let name = clean_name(item["learner"]["name"].as_str().unwrap_or_default(), "");
        let from = &item["progress"];
        if name.is_empty() || from["v"] != 1 || !from["lessons"].is_object() {
            continue;
        }
        let lower = name.to_lowercase();
        let mine = list(learners).iter().find(|l| l["name"].as_str().unwrap_or_default().to_lowercase() == lower).and_then(|l| l["id"].as_str()).map(str::to_string);
        let id = match mine {
            Some(id) => {
                merged.push(name);
                id
            }
            None => {
                if count(learners) >= MAX_LEARNERS {
                    skipped.push(name);
                    continue;
                }
                let keep = learners["current"].clone();
                let id = add_learner(learners, &name, item["learner"]["created"].as_u64().unwrap_or(0)).unwrap_or_default();
                learners["current"] = keep;
                added.push(name);
                id
            }
        };
        let mut into = progress_of(&id).unwrap_or_else(empty_progress);
        tidy(&mut into);
        let empty = Map::new();
        let lessons = from["lessons"].as_object().unwrap_or(&empty);
        // Finished lessons first, from `done` or kept the old way, so a lesson finished on either
        // computer stays finished whatever order the file lists it in.
        let mut finished: Vec<String> = from["done"].as_str().map(|s| s.split(' ').filter(|l| plain_id(l) || is_code(l)).map(str::to_string).collect()).unwrap_or_default();
        finished.extend(lessons.iter().filter(|(l, e)| plain_id(l) && e["done"].is_u64()).map(|(l, _)| l.clone()));
        for lesson in &finished {
            mark_done(&mut into, lesson);
        }
        for (lesson, e) in lessons {
            if !plain_id(lesson) || !e["steps"].is_u64() || !e["last"].is_u64() {
                continue;
            }
            merge_lesson(&mut into, lesson, e);
        }
        if !into["at"].is_string() && from["at"].is_string() {
            into["at"] = from["at"].clone();
        }
        set_progress(&id, into);
    }
    Ok(json!({"added": added, "merged": merged, "skipped": skipped}))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;
    use std::collections::BTreeMap;

    #[test]
    fn a_step_looked_up_leaves_the_learners_place_alone() {
        let lessons = [("a".to_string(), 12), ("b".to_string(), 5)];
        let own = Place { lesson: "a", step: 9, reached: 8, finished: false, mode: "t", visit: false };
        let mut progress = empty_progress();
        record(&mut progress, &own);
        assert_eq!(resume_point(&progress, &lessons), ("a".to_string(), 9));
        let before = progress.clone();
        // An earlier step of the same lesson, a step of another one, and that one followed to its end.
        for (lesson, step, reached, finished) in [("a", 2, 1, false), ("b", 3, 2, false), ("b", 4, 4, true)] {
            record(&mut progress, &Place { lesson, step, reached, finished, mode: "w", visit: true });
            assert_eq!(progress, before, "{lesson} {step}");
        }
        // Begun as a lesson, the same steps count.
        record(&mut progress, &Place { lesson: "b", step: 4, reached: 4, finished: true, mode: "t", visit: false });
        assert!(is_done(&progress, "b"));
        assert_eq!(progress["lessons"]["a"]["last"], 9);
    }

    #[test]
    fn someone_new_who_looks_a_step_up_still_begins_at_the_first_lesson() {
        let mut progress = empty_progress();
        record(&mut progress, &Place { lesson: "b", step: 3, reached: 2, finished: false, mode: "t", visit: true });
        assert_eq!(progress, empty_progress());
        assert_eq!(resume_point(&progress, &[("a".to_string(), 3), ("b".to_string(), 5)]), ("a".to_string(), 0));
    }

    #[test]
    fn shared_progress_cases() {
        let text = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../../test/progress-cases.json")).expect("progress cases");
        let all: Value = serde_json::from_str(&text).expect("cases are JSON");
        let lessons: Vec<(String, usize)> = all["lessons"].as_array().unwrap().iter().map(|l| (l["id"].as_str().unwrap().to_string(), l["steps"].as_u64().unwrap() as usize)).collect();
        for case in all["cases"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let mut learners = new_learners(0);
            let store: RefCell<BTreeMap<String, Value>> = RefCell::new(BTreeMap::new());
            let (mut imported, mut import_error) = (Value::Null, false);
            for op in case["ops"].as_array().unwrap() {
                let a = op.as_array().unwrap();
                let s = |i: usize| a[i].as_str().unwrap_or_default().to_string();
                let cur = current(&learners);
                let mine = |f: &dyn Fn(&mut Value)| {
                    let mut st = store.borrow_mut();
                    f(st.entry(cur.clone()).or_insert_with(empty_progress));
                };
                match a[0].as_str().unwrap() {
                    "add" => {
                        add_learner(&mut learners, &s(1), 0);
                    }
                    "rename" => rename_learner(&mut learners, &s(1), &s(2)),
                    "remove" => {
                        remove_learner(&mut learners, &s(1));
                        store.borrow_mut().remove(&s(1));
                    }
                    "switch" => learners["current"] = json!(s(1)),
                    "at" => mine(&|p| at(p, &s(1), a[2].as_u64().unwrap() as usize, &s(3))),
                    "step" => mine(&|p| step_done(p, &s(1), a[2].as_u64().unwrap() as usize)),
                    "finish" => mine(&|p| finish(p, &s(1))),
                    "import" => {
                        let r = import_file(&mut learners, |id| store.borrow().get(id).cloned(), |id, p| { store.borrow_mut().insert(id.to_string(), p); }, &a[1]);
                        match r {
                            Ok(v) => imported = v,
                            Err(_) => import_error = true,
                        }
                    }
                    other => panic!("unknown op {other}"),
                }
            }
            let e = &case["expect"];
            let ids: Vec<Value> = list(&learners).iter().map(|l| l["id"].clone()).collect();
            let names: Vec<Value> = list(&learners).iter().map(|l| l["name"].clone()).collect();
            if e["current"].is_string() {
                assert_eq!(learners["current"], e["current"], "{name}: current");
            }
            if e["ids"].is_array() {
                assert_eq!(Value::from(ids), e["ids"], "{name}: ids");
            }
            if e["names"].is_array() {
                assert_eq!(Value::from(names), e["names"], "{name}: names");
            }
            let mine = store.borrow().get(&current(&learners)).cloned().unwrap_or_else(empty_progress);
            if let Some(r) = e["resume"].as_array() {
                let (lesson, step) = resume_point(&mine, &lessons);
                assert_eq!((lesson.as_str(), step as u64), (r[0].as_str().unwrap(), r[1].as_u64().unwrap()), "{name}: resume");
            }
            if let Some(done) = e["done"].as_array() {
                let got: Vec<Value> = lessons.iter().filter(|(id, _)| is_done(&mine, id)).map(|(id, _)| json!(id)).collect();
                assert_eq!(&got, done, "{name}: done");
            }
            if let Some(p) = e["progress"].as_object() {
                for (id, want) in p {
                    assert_eq!(store.borrow().get(id), Some(want), "{name}: progress of {id}");
                }
            }
            if !e["imported"].is_null() {
                assert_eq!(imported, e["imported"], "{name}: imported");
            }
            if let Some(err) = e["import_error"].as_bool() {
                assert_eq!(import_error, err, "{name}: import error");
            }
            if !e["export"].is_null() {
                assert_eq!(export_file(&learners, |id| store.borrow().get(id).cloned()), e["export"], "{name}: export");
            }
        }
    }
}
