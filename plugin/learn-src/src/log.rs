//! The log a learner can switch on: which button, on which step, and when. It lives in the plugin's own user data on
//! this computer, holds no names and nothing from a design, and keeps the last `MOST` bytes: the app gives a plugin
//! 64 KiB for everything it stores, progress included.

/// The log itself, and whether it is being kept.
pub const KEY: &str = "log";
pub const ON: &str = "log.on";
/// A few hundred lines.
const MOST: usize = 12_000;

/// The host keeps JSON only, so the lines are one JSON string there.
pub fn stored(lines: &str) -> String {
    serde_json::Value::from(lines).to_string()
}

/// The lines out of what is stored; none when it can't be read.
pub fn text(stored: Option<String>) -> String {
    stored.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

/// What a press was. Next is pressed by the app once a step is done, and under the name Check by the learner.
pub fn event(entry: &str, auto: bool, moved_on: bool) -> &str {
    match entry {
        "next" if auto && moved_on => "done",
        "next" if auto => "check",
        e => e,
    }
}

/// The line the page said, if it was more than whose turn it is. A name out of the design stays out.
pub fn said(stood: &[&str]) -> String {
    let line = stood.join(" ");
    if line.starts_with('✓') || line.starts_with("Your turn") {
        return String::new();
    }
    if line.starts_with("Not quite: there is ") {
        return "Not quite: something this step doesn't need".into();
    }
    line.chars().map(|c| if c.is_control() { ' ' } else { c }).take(60).collect::<String>().trim_end().to_string()
}

/// `kept` with one more line: seconds since 1970, learner, lesson.step, event, and after a bar what the page said.
pub fn with(kept: &str, now: u64, learner: &str, at: Option<(u64, u64)>, event: &str, said: &str) -> String {
    let place = at.map_or("-".to_string(), |(lesson, step)| format!("{lesson}.{step}"));
    let bar = if said.is_empty() { "" } else { "|" };
    let line = format!("{now} {learner} {place} {event}{bar}{said}\n");
    let mut old = kept;
    while old.len() + line.len() > MOST {
        old = old.split_once('\n').map_or("", |(_, rest)| rest);
    }
    format!("{old}{line}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_line_has_the_time_the_step_and_the_press() {
        let one = with("", 1798061553, "b", Some((1, 4)), "check", "Not quite. That was the opposite side.");
        assert_eq!(one, "1798061553 b 1.4 check|Not quite. That was the opposite side.\n");
        assert_eq!(with(&one, 1798061560, "b", None, "start", ""), format!("{one}1798061560 b - start\n"));
    }

    #[test]
    fn it_is_stored_as_json_and_comes_back_the_same() {
        let lines = with("", 5, "a", Some((1, 1)), "check", "Say \"when\".");
        assert!(serde_json::from_str::<serde_json::Value>(&stored(&lines)).is_ok_and(|v| v.is_string()));
        assert_eq!(text(Some(stored(&lines))), lines);
        assert_eq!(text(None), "");
        assert_eq!(text(Some("17\tb".into())), "", "what can't be read is not in the way of the next line");
    }

    #[test]
    fn only_the_newest_lines_stay() {
        let mut kept = String::new();
        for n in 0..3000 {
            kept = with(&kept, n, "a", Some((1, 2)), "hint", "");
        }
        assert!(kept.len() <= MOST && kept.len() > MOST - 40, "{}", kept.len());
        assert!(stored(&kept).len() < 14_000);
        assert!(kept.starts_with("2") && kept.ends_with("2999 a 1.2 hint\n"), "whole lines, the last ones");
    }

    #[test]
    fn a_step_the_app_moved_on_from_reads_as_done() {
        assert_eq!(event("again", true, false), "again");
        assert_eq!(event("next", true, true), "done");
        assert_eq!(event("next", true, false), "check");
        assert_eq!(event("next", false, true), "next");
        assert_eq!(event("why", true, false), "why");
    }

    #[test]
    fn nothing_from_the_design_gets_in() {
        assert_eq!(said(&["Not quite: there is", "Anna's secret box, and this step doesn't need it."]), "Not quite: something this step doesn't need");
        assert_eq!(said(&["✓ Done. Press Next."]), "");
        assert_eq!(said(&["Your turn."]), "");
        assert_eq!(said(&["Still\tneeded:\na sketch"]), "Still needed: a sketch");
    }
}
