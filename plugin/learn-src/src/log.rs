//! The log a learner can switch on: which button, on which step, and when. It lives in the plugin's own user data on
//! this computer, holds no names and nothing from a design, and keeps the last `MOST` lines.

/// The log itself, and whether it is being kept.
pub const KEY: &str = "log";
pub const ON: &str = "log.on";
const MOST: usize = 2000;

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
    line.chars().map(|c| if c.is_control() { ' ' } else { c }).take(160).collect()
}

/// `kept` with one more line: seconds since 1970, learner, lesson, step, event, message.
pub fn with(kept: &str, now: u64, learner: &str, at: Option<(&str, u64)>, event: &str, said: &str) -> String {
    let lines = kept.lines().count();
    let mut out: String = kept.lines().skip((lines + 1).saturating_sub(MOST)).flat_map(|l| [l, "\n"]).collect();
    let (lesson, step) = at.map_or((String::new(), String::new()), |(l, s)| (l.to_string(), s.to_string()));
    out.push_str(&[now.to_string(), learner.into(), lesson, step, event.into(), said.into()].join("\t"));
    out.push('\n');
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_line_has_the_time_the_step_and_the_press() {
        let one = with("", 1798061553, "b", Some(("look-around", 4)), "check", "Not quite. That was the opposite side.");
        assert_eq!(one, "1798061553\tb\tlook-around\t4\tcheck\tNot quite. That was the opposite side.\n");
        assert_eq!(with(&one, 1798061560, "b", None, "start", ""), format!("{one}1798061560\tb\t\t\tstart\t\n"));
    }

    #[test]
    fn only_the_newest_lines_stay() {
        let full: String = (0..MOST).map(|n| format!("{n}\n")).collect();
        let next = with(&full, 7, "a", None, "hint", "");
        assert_eq!(next.lines().count(), MOST);
        assert_eq!(next.lines().next(), Some("1"));
        assert!(next.ends_with("7\ta\t\t\thint\t\n"));
    }

    #[test]
    fn a_step_the_app_moved_on_from_reads_as_done() {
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
