//! Finds lessons and single steps by the words someone types. presenter/lib/search.mjs is the same matcher, and both
//! run the cases in test/search-cases.json: change the two together. It reads the index alone (content/index.json,
//! made into lines by build.rs), never a lesson, so it can run for each letter typed.

/// One line for each lesson, then for each single step: lesson, step (0 for the lesson itself), minutes, topics, name,
/// everyday words, what else it is about; tabs between them.
const INDEX: &str = include_str!(concat!(env!("OUT_DIR"), "/search.txt"));

pub const ALL: &str = "All topics";
/// The choice above the list: a topic's id in the index, and its name. Both manifests list the same names.
pub const TOPICS: [(&str, &str); 11] = [
    ("sketch", "Sketching"),
    ("solid", "Solid shapes"),
    ("holes", "Holes and screws"),
    ("patterns", "Copies and patterns"),
    ("sheet", "Bent sheet metal"),
    ("surfaces", "Thin surfaces"),
    ("assembly", "Parts that fit"),
    ("drawing", "Drawings on paper"),
    ("frames", "Tube frames"),
    ("parameters", "Named sizes"),
    ("projects", "Projects"),
];

/// The id of a topic by its name; "" for all of them.
pub fn topic(name: &str) -> &'static str {
    TOPICS.iter().find(|(_, n)| *n == name).map_or("", |(id, _)| id)
}

/// At most this many rows for what someone typed.
const MOST: usize = 8;
/// Single steps keep at least this many of them, however many lessons there are.
const STEPS: usize = 4;
const SMALL: [&str; 36] = [
    "a", "an", "the", "to", "how", "do", "does", "i", "my", "me", "it", "is", "are", "in", "on", "of", "for", "with", "and", "or", "make", "add", "use", "want", "into", "can", "what", "put", "get", "need",
    "some", "this", "that", "from", "you", "your",
];

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Hit {
    pub lesson: u64,
    /// Counted from 1; 0 for the whole lesson.
    pub step: u64,
    pub minutes: u64,
    pub name: &'static str,
}

struct Item {
    hit: Hit,
    name: Vec<String>,
    words: &'static str,
    about: &'static str,
    found: usize,
    points: i32,
}

struct Typed {
    word: String,
    /// It is nowhere as typed, so it may have a mistake in it.
    near: bool,
}

/// Without the s of a plural: "holes" and "hole" are one word.
fn single(word: &str) -> &str {
    if word.len() >= 4 && word.ends_with('s') && !["ss", "is", "us"].iter().any(|end| word.ends_with(end)) { &word[..word.len() - 1] } else { word }
}

/// The words of a text, small letters, plurals as one. Accents and signs end a word.
fn normal(text: &str) -> Vec<String> {
    text.to_lowercase().split(|c: char| !c.is_ascii_alphanumeric()).filter(|w| !w.is_empty()).map(|w| single(w).to_string()).collect()
}

/// What someone typed, without the small words, unless there are only those.
fn asked(query: &str) -> Vec<String> {
    let all = normal(query);
    if all.iter().all(|w| SMALL.contains(&w.as_str())) {
        return all;
    }
    all.into_iter().filter(|w| !SMALL.contains(&w.as_str())).collect()
}

/// Whether one typing mistake makes `a` into `b`: a letter too many, too few, a wrong one, or two swapped.
fn nearly(a: &[u8], b: &[u8]) -> bool {
    if a.len() > b.len() {
        return nearly(b, a);
    }
    if b.len() - a.len() > 1 {
        return false;
    }
    let i = a.iter().zip(b).take_while(|(x, y)| x == y).count();
    if a.len() < b.len() {
        return a[i..] == b[i + 1..];
    }
    // The same word, all the way.
    if i == a.len() {
        return true;
    }
    a[i + 1..] == b[i + 1..] || (i + 1 < a.len() && a[i] == b[i + 1] && a[i + 1] == b[i] && a[i + 2..] == b[i + 2..])
}

/// How well a typed word fits one of ours: the whole word, the beginning of it, or one mistake away.
fn fit(typed: &Typed, ours: &str) -> i32 {
    let word = typed.word.as_str();
    if typed.near {
        return if word.len() >= 5 && ours.len() >= 5 && nearly(word.as_bytes(), ours.as_bytes()) { 2 } else { 0 };
    }
    if word == ours {
        6
    } else if ours.starts_with(word) {
        4
    } else {
        0
    }
}

/// The best fit of a typed word in an item: its name counts most, then the everyday words, then what it is about.
fn points(typed: &Typed, item: &Item) -> i32 {
    let best = |words: &str| words.split(' ').map(|w| fit(typed, w)).max().unwrap_or(0);
    let name = item.name.iter().map(|w| fit(typed, w)).max().unwrap_or(0);
    (name * 4).max(best(item.words) * 2).max(best(item.about))
}

/// The lessons, then the steps, that fit best, at most MOST in all. With nothing typed, every lesson of the topic.
/// `topic` is an id, or "" for all of them.
pub fn search(query: &str, topic: &str) -> Vec<Hit> {
    let mut typed: Vec<Typed> = asked(query).into_iter().map(|word| Typed { word, near: false }).collect();
    let mut items: Vec<Item> = INDEX
        .lines()
        .filter_map(|line| {
            let mut parts = line.split('\t');
            let mut part = || parts.next();
            let (lesson, step, minutes) = (part()?.parse().ok()?, part()?.parse().ok()?, part()?.parse().ok()?);
            let (topics, name, words, about) = (part()?, part()?, part()?, part()?);
            if !topic.is_empty() && !topics.split(' ').any(|t| t == topic) {
                return None;
            }
            Some(Item { hit: Hit { lesson, step, minutes, name }, name: normal(name), words, about, found: 0, points: 0 })
        })
        .collect();
    if typed.is_empty() {
        return items.iter().map(|i| i.hit).filter(|h| h.step == 0).collect();
    }
    // A word that is nowhere as typed may have a mistake in it. One that is somewhere has none.
    for t in &mut typed {
        t.near = !items.iter().any(|item| points(t, item) > 0);
    }
    for item in &mut items {
        let each: Vec<i32> = typed.iter().map(|t| points(t, item)).collect();
        item.found = each.iter().filter(|p| **p > 0).count();
        // Of two steps that fit alike, the one whose name says nothing else: "Hole" before "Tapped hole".
        item.points = each.iter().sum::<i32>() * 8 - if item.hit.step > 0 { item.name.len().min(7) as i32 } else { 0 };
    }
    // Only what fits as many of the words as anything does.
    let most = items.iter().map(|i| i.found).max().unwrap_or(0);
    if most == 0 {
        return Vec::new();
    }
    items.retain(|i| i.found == most);
    items.sort_by_key(|i| std::cmp::Reverse(i.points));
    let mut steps: Vec<Hit> = Vec::new();
    for hit in items.iter().map(|i| i.hit).filter(|h| h.step > 0) {
        // Two names for one step are one row.
        if !steps.iter().any(|s| s.lesson == hit.lesson && s.step == hit.step) {
            steps.push(hit);
        }
    }
    let mut out: Vec<Hit> = items.iter().map(|i| i.hit).filter(|h| h.step == 0).take(MOST - steps.len().min(STEPS)).collect();
    let room = MOST - out.len();
    out.extend(steps.into_iter().take(room));
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn json(file: &str) -> Value {
        serde_json::from_str(&std::fs::read_to_string(format!("{}/../../{file}", env!("CARGO_MANIFEST_DIR"))).expect(file)).expect(file)
    }

    /// "6" for a lesson, "6/1" for a step in it, as the cases write them.
    fn place(hit: &Hit) -> String {
        if hit.step == 0 { hit.lesson.to_string() } else { format!("{}/{}", hit.lesson, hit.step) }
    }

    #[test]
    fn the_cases_both_matchers_run() {
        let index = json("content/index.json");
        let numbers: Vec<u64> = search("", "").iter().map(|h| h.lesson).collect();
        for case in json("test/search-cases.json")["cases"].as_array().unwrap() {
            let want: Vec<&str> = case["found"].as_array().unwrap().iter().map(|v| v.as_str().unwrap()).collect();
            // The release build leaves a lesson out that waits for a newer SolidCraft.
            if want.iter().any(|w| !numbers.contains(&w.split('/').next().unwrap().parse().unwrap())) {
                continue;
            }
            let (typed, topic) = (case["typed"].as_str().unwrap(), case["topic"].as_str().unwrap_or_default());
            assert_eq!(search(typed, topic).iter().map(place).collect::<Vec<_>>(), want, "{typed} {topic}");
        }
        assert!(index["lessons"].as_array().unwrap().len() >= numbers.len());
    }

    #[test]
    fn one_mistake_and_no_more() {
        let near = |a: &str, b: &str| nearly(a.as_bytes(), b.as_bytes());
        assert!(near("filet", "fillet") && near("filllet", "fillet") && near("fallet", "fillet") && near("fillte", "fillet") && near("fillet", "fillet"));
        assert!(!near("filt", "fillet") && !near("flilte", "fillet") && !near("fille", "filter"));
    }

    #[test]
    fn at_most_eight_and_lessons_first() {
        for typed in ["f", "th", "round", "capstone", "s"] {
            let hits = search(typed, "");
            assert!(!hits.is_empty() && hits.len() <= MOST, "{typed}");
            assert!(hits.windows(2).all(|w| w[0].step == 0 || w[1].step > 0), "{typed}: a lesson after a step");
        }
    }

    #[test]
    fn a_topic_alone_lists_all_its_lessons_and_strange_input_is_no_trouble() {
        for (id, name) in TOPICS {
            assert_eq!(topic(name), id);
            assert!(!search("", id).is_empty(), "{name}");
        }
        assert_eq!(topic(ALL), "");
        assert!(search("xyzzy", "").is_empty());
        assert!(search("été 🙂 ---", "").len() <= MOST);
        assert_eq!(search(" .,! ", ""), search("", ""));
    }

    #[test]
    fn both_manifests_offer_the_same_topics() {
        let names: Vec<&str> = std::iter::once(ALL).chain(TOPICS.iter().map(|(_, name)| *name)).collect();
        let (release, next) = (json("plugin/learn/plugin.json"), json("plugin/learn/plugin.next.json"));
        for ui in [&release["runtime"]["ui"], &next["runtime_ui"]] {
            let nodes = ui["panels"][0]["layout"]["nodes"].as_array().unwrap();
            let choice = nodes.iter().flat_map(|n| n["widget"]["form"]["fields"].as_array().into_iter().flatten()).find(|f| f["key"] == "topic").expect("a choice of topic");
            assert_eq!(choice["choices"], serde_json::json!(names));
        }
        for (id, name) in TOPICS {
            assert_eq!(json("content/index.json")["topics"][id], name);
        }
    }
}
