//! How much of the app's room for this plugin is taken: 64 KiB and 128 names for everything it stores.
//!
//! The app ends a run at the first value that doesn't fit, whatever we make of the error, and the whole press is lost.
//! So the sum is done here first, the way the app does it: one JSON object, with its keys, commas and braces.

use std::collections::BTreeMap;

const MOST: usize = 64 * 1024;
const MOST_NAMES: usize = 128;

/// The length of each stored value, as JSON without spaces.
#[derive(Default)]
pub struct Room(BTreeMap<String, usize>);

impl Room {
    pub fn note(&mut self, key: &str, length: usize) {
        self.0.insert(key.into(), length);
    }

    pub fn forget(&mut self, key: &str) {
        self.0.remove(key);
    }

    /// Whether a value of this length fits under `key`, in the place of what is there now.
    pub fn fits(&self, key: &str, length: usize) -> bool {
        let entry = |key: &str, length: usize| serde_json::Value::from(key).to_string().len() + 1 + length;
        let others = self.0.iter().filter(|(k, _)| *k != key);
        let (names, bytes) = others.fold((1, entry(key, length)), |(names, bytes), (k, n)| (names + 1, bytes + entry(k, *n)));
        // Two braces, and a comma between any two.
        names <= MOST_NAMES && bytes + 2 + (names - 1) <= MOST
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// What the app measures: the whole map written as JSON.
    fn written(all: &[(&str, usize)]) -> usize {
        let map: BTreeMap<&str, serde_json::Value> = all.iter().map(|(k, n)| (*k, json!("x".repeat(n - 2)))).collect();
        serde_json::to_vec(&map).unwrap().len()
    }

    #[test]
    fn it_counts_to_the_byte_as_the_app_does() {
        let mut room = Room::default();
        room.note("state", 20_000);
        room.note("p.\"b\"", 30_000);
        let last = (10_000..20_000).rfind(|n| written(&[("state", 20_000), ("p.\"b\"", 30_000), ("here", *n)]) <= MOST).unwrap();
        assert!(room.fits("here", last) && !room.fits("here", last + 1));
    }

    #[test]
    fn a_value_alone_may_fill_it() {
        // {"k":...}
        assert!(Room::default().fits("k", MOST - 6) && !Room::default().fits("k", MOST - 5));
    }

    #[test]
    fn a_new_value_takes_the_place_of_the_old_one() {
        let mut room = Room::default();
        room.note("state", 60_000);
        assert!(room.fits("state", 61_000) && !room.fits("now", 6_000));
        room.note("state", 40_000);
        assert!(room.fits("now", 6_000));
        room.note("now", 25_000);
        assert!(!room.fits("back", 1_000));
        room.forget("now");
        assert!(room.fits("back", 1_000));
    }

    #[test]
    fn there_are_only_so_many_names() {
        let mut room = Room::default();
        for n in 0..MOST_NAMES {
            room.note(&format!("k{n}"), 1);
        }
        assert!(room.fits("k5", 2), "one that is there already");
        assert!(!room.fits("new", 1));
    }
}
