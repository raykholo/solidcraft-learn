//! The Lesson tab in the app's own controls (next build, ui-controls@0.1 with ui@0.4's paragraph,
//! heading and image): the same page as the list rows of the release build, drawn as headings,
//! paragraphs that wrap left-aligned, the step's picture, and the buttons.
//!
//! The tree never depends on the words: every text is bound to the panel's data. A host lets a
//! listener and a panel's on_show set data but not controls, so those redraw the page
//! with data alone (`data`), and only a button press sets the tree (`tree`), to show or hide the
//! picture. The step's own words are as large as the app lets a panel write (`heading`), and nothing is
//! small or gray. `data` turns the page's rows (/say/NNN, as page() in lib.rs writes them) into the
//! bound paths: the title, what to do, how it stands, and up to PARAS paragraphs under the buttons.

use crate::View;
use crate::craft::plugin::types::{Datum, Value as Cell};
use crate::craft::plugin::ui_v3::{ControlNode, ControlTree, Prop, PropValue};

/// The welcome picture, in the package. The declared tree names it so the host loads it.
pub const WELCOME: &str = "pictures/welcome.png";
pub const WELCOME_ALT: &str = "A planter pot made in SolidCraft";
/// Paragraph slots over the picture (what to do) and under the buttons (a hint, or why). A page has fewer; any
/// beyond the last slot join it.
pub const TASKS: usize = 5;
pub const PARAS: usize = 6;

struct Tree {
    nodes: Vec<ControlNode>,
}

impl Tree {
    fn add(&mut self, parent: Option<u32>, control: &str, id: &str, props: Vec<(&str, PropValue)>) -> u32 {
        let props = props.into_iter().map(|(name, value)| Prop { name: name.into(), value }).collect();
        self.nodes.push(ControlNode { control: control.into(), id: id.into(), props, children: vec![] });
        let index = (self.nodes.len() - 1) as u32;
        if let Some(parent) = parent {
            self.nodes[parent as usize].children.push(index);
        }
        index
    }

    fn button(&mut self, parent: u32, label: &str, entry: &str, enabled: Option<&str>, primary: bool) {
        let mut props = vec![("label", text(label)), ("on_press", text(entry))];
        if let Some(path) = enabled {
            props.push(("enabled", bind(path)));
        }
        if primary {
            props.push(("tone", text("primary")));
        }
        self.add(Some(parent), "button", entry, props);
    }
}

fn text(s: &str) -> PropValue {
    PropValue::Text(s.into())
}

fn bind(path: &str) -> PropValue {
    PropValue::Bind(path.into())
}

/// What a page's words need: an empty line still takes a line's room, and a few dozen of them pushed the
/// buttons off a small screen.
#[derive(Clone, Copy)]
pub struct Slots {
    pub goal: bool,
    pub tasks: usize,
    pub paras: usize,
    /// The app goes on by itself when the step is done, so the button is there only to ask how it stands.
    pub auto: bool,
    /// Show me has a place here. Without it Start over stands there.
    pub show: bool,
}

impl Slots {
    /// The slots `data` fills.
    pub fn used(data: &[Datum], auto: bool) -> Slots {
        let count = |prefix: &str| data.iter().filter(|d| d.path.starts_with(prefix) && matches!(&d.value, Cell::Text(s) if !s.is_empty())).count();
        let on = |path: &str| data.iter().any(|d| d.path == path && matches!(&d.value, Cell::Flag(true)));
        // With nothing to take back either, the row stays as people know it.
        let show = on("/can_show") || !on("/can_again");
        Slots { goal: count("/goal") > 0, tasks: count("/task/").min(TASKS), paras: count("/para/").min(PARAS), auto, show }
    }
}

/// The Lesson tab: where they are, what it is for, what to do, how it stands, the buttons this page needs
/// and no others, under them the hint or the reason someone asked for, and the picture. A status redraw can't change the
/// buttons, so Next is there before the step is done: pressed early, it says what is missing.
/// Without `slots` (the declared tree) every slot is there.
pub fn tree(picture: Option<(&str, &str)>, view: View, slots: Option<Slots>) -> ControlTree {
    let Slots { goal, tasks, paras, auto, show } = slots.unwrap_or(Slots { goal: false, tasks: 1, paras: 0, auto: false, show: true });
    let mut t = Tree { nodes: Vec::new() };
    let root = t.add(None, "column", "lesson", vec![]);
    // The app shows the declared tree at once, but our words come a moment later: until then this line stands there.
    t.add(Some(root), "paragraph", "where", vec![("text", if slots.is_none() && view == View::Welcome { text(HELLO) } else { bind("/where") })]);
    if goal {
        t.add(Some(root), "heading", "goal", vec![("text", bind("/goal")), ("size", text("large"))]);
    }
    // The declared tree has two lines for all the words: a greeting or the lesson's name, then what to do. They have
    // paths of their own: a panel that comes back on screen keeps the tree a press set, and the same words stood there
    // twice.
    if slots.is_none() {
        t.add(Some(root), "heading", "t00", vec![("text", bind("/all")), ("size", text("large"))]);
        t.add(Some(root), "heading", "t01", vec![("text", bind("/then")), ("size", text("large"))]);
    }
    for i in 0..if slots.is_none() { 0 } else { tasks } {
        let words = ("text", bind(&format!("/task/{i:02}")));
        let (control, props) = if view == View::Watch { ("paragraph", vec![words]) } else { ("heading", vec![words, ("size", text("large"))]) };
        t.add(Some(root), control, &format!("t{i:02}"), props);
    }
    // Only a step still to do has something to say here, now or later.
    if view == View::Turn || view == View::Read || slots.is_none() {
        t.add(Some(root), "heading", "state", vec![("text", bind("/state"))]);
    }
    // Two short rows: the panel is about 230 points wide on a new computer, and a longer row squeezes its last button.
    let nav = t.add(Some(root), "line", "nav", vec![]);
    match view {
        // The buttons of the declared tree, with other words: the browser version knows a button by its id.
        View::Choose => {
            t.button(nav, "\u{a0}\u{a0}Mouse\u{a0}\u{a0}", "next", None, true);
            t.button(nav, "\u{a0}\u{a0}Touchpad\u{a0}\u{a0}", "show", None, true);
        }
        View::Welcome => t.button(nav, START, "next", None, true),
        // Here the app goes on by itself. Next would teach a habit nobody needs: pressed before the step is done, it
        // says what is missing, so that is its name.
        View::Turn if auto => t.button(nav, CHECK, "next", None, false),
        // Three buttons in this row, so a narrower one than on the other pages.
        View::Turn if slots.is_some() => t.button(nav, NEXT_OF_THREE, "next", None, true),
        _ => t.button(nav, NEXT, "next", None, true),
    }
    if !matches!(view, View::Welcome | View::Choose) || slots.is_none() && view == View::Welcome {
        // The browser version takes a press only from a button the panel was declared with, whatever tree is set
        // later. So the declared tree has them all; the first tree a press sets keeps only what its page needs.
        t.button(nav, "Back", "back", Some("/can_back"), false);
        // Four buttons don't fit in one row of a small panel. Why? moves up where Start over needs the room.
        let turn = view == View::Turn && slots.is_some();
        if turn {
            t.button(nav, "Why?", "why", Some("/can_why"), false);
        }
        let more = t.add(Some(root), "line", "more", vec![]);
        if turn || slots.is_none() {
            t.button(more, "Hint", "hint", Some("/can_hint"), false);
            if show {
                t.button(more, "Show me", "show", Some("/can_show"), false);
            }
        }
        if !turn {
            t.button(more, "Why?", "why", Some("/can_why"), false);
        }
        // A change in the design can turn a button on or off, but not add one: it is gray until there is something
        // to take back.
        if turn || slots.is_none() {
            t.button(more, "Start over", "again", Some("/can_again"), false);
        }
    }
    for i in 0..paras {
        t.add(Some(root), "paragraph", &format!("p{i:02}"), vec![("text", bind(&format!("/para/{i:02}")))]);
    }
    // Last, so in a small window the picture is what gets cut off, never the buttons.
    if let Some((file, alt)) = picture {
        t.add(Some(root), "image", "picture", vec![("file", text(file)), ("alt", text(alt))]);
    }
    ControlTree { root: 0, nodes: t.nodes }
}

/// The one button to press on most pages is the widest: the app sizes a button by its label, so no-break spaces
/// make room on both sides.
const NEXT: &str = "\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}Next\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}";
const NEXT_OF_THREE: &str = "\u{a0}\u{a0}\u{a0}\u{a0}Next\u{a0}\u{a0}\u{a0}\u{a0}";
const CHECK: &str = "\u{a0}\u{a0}Check\u{a0}\u{a0}";
const HELLO: &str = "Learn CAD by making things.";
const START: &str = "\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}Start\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}";

/// The tree the panel is declared with (runtime_ui in plugin.next.json must match it).
pub fn initial() -> ControlTree {
    tree(Some((WELCOME, WELCOME_ALT)), View::Welcome, None)
}

/// How the step stands: done, their turn, or what is still needed.
pub fn status(line: &str) -> Vec<Datum> {
    vec![Datum { path: "/state".into(), value: Cell::Text(line.into()) }]
}

/// What to do, a line for each thing.
pub fn tasks(lines: &[String]) -> Vec<Datum> {
    lines.iter().take(TASKS).enumerate().map(|(i, line)| Datum { path: format!("/task/{i:02}"), value: Cell::Text(line.clone()) }).collect()
}

/// The bound data for the page in `cells` (its /say rows), with every path the page leaves out, as a
/// redraw from nothing must have (a whole render, or on_show in a new panel).
pub fn data(cells: &[Datum]) -> Vec<Datum> {
    fn under<'a>(cells: &'a [Datum], prefix: &str) -> Vec<&'a str> {
        let mut rows: Vec<(&str, &str)> = cells
            .iter()
            .filter_map(|d| match (&d.path, &d.value) {
                (p, Cell::Text(s)) if p.starts_with(prefix) && !s.trim().is_empty() => Some((p.as_str(), s.as_str())),
                _ => None,
            })
            .collect();
        rows.sort_by(|a, b| a.0.cmp(b.0));
        rows.into_iter().map(|(_, line)| line).collect()
    }
    // As many paragraphs as there are slots; any more join the last.
    fn fill(slots: &mut Vec<String>, line: &str, most: usize) {
        if slots.len() < most {
            slots.push(line.to_string());
        } else if let Some(last) = slots.last_mut() {
            last.push(' ');
            last.push_str(line);
        }
    }
    // The first row is the title; page() in lib.rs always writes one.
    let page = under(cells, "/say/");
    let (mut tasks, mut paras): (Vec<String>, Vec<String>) = Default::default();
    for line in page.iter().skip(1) {
        fill(&mut tasks, line, TASKS);
    }
    for line in under(cells, "/more/") {
        fill(&mut paras, line, PARAS);
    }
    let status = under(cells, "/status/").join(" ");
    let mut out = self::status(&status);
    let mut put = |path: &str, s: &str| out.push(Datum { path: path.into(), value: Cell::Text(s.into()) });
    // A page outside a lesson has only its title to say where they are.
    put("/where", under(cells, "/where").first().or(page.first()).copied().unwrap_or("SolidCraft Learn"));
    put("/goal", under(cells, "/goal").first().copied().unwrap_or_default());
    let title = under(cells, "/where").first().or(page.first()).copied().filter(|w| !["", HELLO, "SolidCraft Learn"].contains(w)).map(|w| format!("{w}."));
    let all: Vec<&str> = title.as_deref().into_iter().chain(under(cells, "/goal").first().copied()).chain(tasks.iter().map(String::as_str)).collect();
    // In one line, "Welcome back" ran into what to press.
    let (first, then) = all.split_first().map_or(("", String::new()), |(first, then)| (*first, then.join(" ")));
    put("/all", first);
    put("/then", &then);
    for i in 0..TASKS {
        put(&format!("/task/{i:02}"), tasks.get(i).map_or("", String::as_str));
    }
    for i in 0..PARAS {
        put(&format!("/para/{i:02}"), paras.get(i).map_or("", String::as_str));
    }
    let has = |path: &str| cells.iter().any(|d| d.path == path);
    // Outside a lesson the step buttons are off (render() writes these only inside one).
    for path in ["/can_back", "/can_show", "/can_hint", "/can_why", "/can_again"] {
        if !has(path) {
            out.push(Datum { path: path.into(), value: Cell::Flag(false) });
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(path: &str, lines: &[&str]) -> Vec<Datum> {
        lines.iter().enumerate().map(|(i, l)| Datum { path: format!("{path}/{i:03}/label"), value: Cell::Text((*l).into()) }).collect()
    }

    fn text_at<'a>(data: &'a [Datum], path: &str) -> &'a str {
        match &data.iter().find(|d| d.path == path).expect(path).value {
            Cell::Text(s) => s,
            _ => panic!("{path} is not text"),
        }
    }

    #[test]
    fn page_rows_become_title_task_status_and_paragraphs() {
        let mut cells = at("/say", &["Make a mark", "Take tool A."]);
        cells.extend(at("/status", &["Still needed: 1 line."]));
        cells.extend(at("/more", &["Hint 1 of 2: use Line.", "", "Everything you make is a design."]));
        let data = data(&cells);
        assert_eq!(text_at(&data, "/where"), "Make a mark");
        assert_eq!(text_at(&data, "/task/00"), "Take tool A.");
        assert_eq!(text_at(&data, "/task/01"), "");
        assert_eq!(text_at(&data, "/state"), "Still needed: 1 line.");
        assert_eq!(text_at(&data, "/para/00"), "Hint 1 of 2: use Line.");
        assert_eq!(text_at(&data, "/para/01"), "Everything you make is a design.");
        assert_eq!(text_at(&data, "/para/02"), "");
        let done = super::data(&at("/status", &["✓ Done. Press Next."]));
        assert_eq!(text_at(&done, "/state"), "✓ Done. Press Next.");
    }

    #[test]
    fn a_greeting_stands_on_its_own_line() {
        let page = data(&at("/say", &["Welcome back", "Press Start to go on with lesson 5: T."]));
        assert_eq!((text_at(&page, "/all"), text_at(&page, "/then")), ("Welcome back.", "Press Start to go on with lesson 5: T."));
        // The plugin's own name says nothing there, so the first line is what to do.
        let new = data(&at("/say", &["SolidCraft Learn", "Press Start for lesson 1."]));
        assert_eq!((text_at(&new, "/all"), text_at(&new, "/then")), ("Press Start for lesson 1.", ""));
        let ids: Vec<String> = initial().nodes.iter().map(|n| n.id.clone()).take(5).collect();
        assert_eq!(ids, ["lesson", "where", "t00", "t01", "state"]);
    }

    #[test]
    fn every_bound_path_is_written_and_ids_are_unique() {
        let data = data(&at("/say", &["Welcome!"]));
        for view in [View::Welcome, View::Choose, View::Watch, View::Turn, View::Read] {
            let tree = tree(None, view, None);
            let ids: std::collections::HashSet<&str> = tree.nodes.iter().map(|n| n.id.as_str()).collect();
            assert_eq!(ids.len(), tree.nodes.len(), "ids are unique");
            assert!(ids.contains("next"), "every page has its one big button");
            for node in &tree.nodes {
                for prop in &node.props {
                    if let PropValue::Bind(path) = &prop.value {
                        assert!(data.iter().any(|d| &d.path == path), "{path} is written");
                    }
                }
            }
        }
    }

    #[test]
    fn the_declared_tree_has_every_button_a_later_one_has() {
        let presses = |tree: &ControlTree| -> std::collections::BTreeSet<(String, String)> {
            let press = |n: &ControlNode| n.props.iter().find_map(|p| match &p.value {
                PropValue::Text(s) if p.name == "on_press" => Some((n.id.clone(), s.clone())),
                _ => None,
            });
            tree.nodes.iter().filter_map(press).collect()
        };
        let declared = presses(&initial());
        for view in [View::Welcome, View::Choose, View::Watch, View::Turn, View::Read] {
            let later = presses(&tree(None, view, Some(Slots { goal: true, tasks: 1, paras: 1, auto: true, show: true })));
            assert!(later.is_subset(&declared), "{later:?} in {declared:?}");
        }
    }

    #[test]
    fn a_page_has_only_what_its_words_need_and_next_comes_first() {
        let mut cells = at("/say", &["Make a mark", "Take tool A."]);
        cells.extend(at("/more", &["Hint 1 of 2: use Line."]));
        let slots = Slots::used(&data(&cells), false);
        assert_eq!((slots.tasks, slots.paras), (1, 1));
        let tree = tree(Some(("a.png", "A")), View::Turn, Some(slots));
        let ids = |i: usize| -> Vec<&str> { tree.nodes[i].children.iter().map(|&c| tree.nodes[c as usize].id.as_str()).collect() };
        assert_eq!(ids(0), ["where", "t00", "state", "nav", "more", "p00", "picture"]);
        let more = tree.nodes.iter().position(|n| n.id == "more").unwrap();
        assert_eq!(ids(more), ["hint", "show", "again"]);
        let nav = tree.nodes.iter().position(|n| n.id == "nav").unwrap();
        assert_eq!(ids(nav), ["next", "back", "why"]);
    }

    #[test]
    fn start_over_takes_the_place_of_a_show_me_that_cannot_help() {
        let page = |show: bool, again: bool| {
            let mut cells = at("/say", &["Make a mark", "Take tool A."]);
            cells.push(Datum { path: "/can_show".into(), value: Cell::Flag(show) });
            cells.push(Datum { path: "/can_again".into(), value: Cell::Flag(again) });
            // As render() hands them on: the flags and the words.
            let mut bound: Vec<Datum> = cells.iter().filter(|d| d.path.starts_with("/can")).cloned().collect();
            bound.extend(data(&cells));
            tree(None, View::Turn, Some(Slots::used(&bound, false)))
        };
        let row = |tree: &ControlTree, id: &str| -> Vec<String> {
            let line = tree.nodes.iter().find(|n| n.id == id).unwrap();
            line.children.iter().map(|&c| tree.nodes[c as usize].id.clone()).collect()
        };
        assert_eq!(row(&page(true, true), "more"), ["hint", "show", "again"]);
        assert_eq!(row(&page(true, false), "more"), ["hint", "show", "again"]);
        assert_eq!(row(&page(false, false), "more"), ["hint", "show", "again"]);
        assert_eq!(row(&page(false, true), "more"), ["hint", "again"]);
    }

    /// The panel can be as narrow as 230 points.
    #[test]
    fn no_row_has_more_than_three_buttons() {
        for view in [View::Welcome, View::Choose, View::Watch, View::Turn, View::Read] {
            for auto in [true, false] {
                let tree = tree(None, view, Some(Slots { goal: true, tasks: 1, paras: 1, auto, show: true }));
                for line in tree.nodes.iter().filter(|n| n.control == "line") {
                    assert!(line.children.len() <= 3, "{} has {}", line.id, line.children.len());
                }
            }
        }
    }

    #[test]
    fn next_stands_out_only_where_someone_has_to_press_it() {
        let wide = |view: View, auto: bool| {
            let tree = tree(None, view, Some(Slots { goal: false, tasks: 1, paras: 0, auto, show: true }));
            let next = tree.nodes.iter().find(|n| n.id == "next").unwrap();
            assert_eq!(next.props.iter().any(|p| p.name == "label" && matches!(&p.value, PropValue::Text(s) if s == CHECK)), view == View::Turn && auto);
            next.props.iter().any(|p| p.name == "tone")
        };
        assert!(!wide(View::Turn, true));
        assert!(wide(View::Turn, false));
        assert!(wide(View::Read, true), "nothing to do here but read");
    }

    /// An older app draws no panel at all when it meets a property it doesn't know: a `tone` on a label
    /// blanked the browser version. These are the ones the oldest app takes that `min_host_version` lets this run in.
    #[test]
    fn only_properties_the_oldest_app_knows() {
        for view in [View::Welcome, View::Choose, View::Watch, View::Turn, View::Read] {
            for slots in [None, Some(Slots { goal: true, tasks: TASKS, paras: PARAS, auto: true, show: true })] {
                for node in &tree(Some(("a.png", "A")), view, slots).nodes {
                    let known: &[&str] = match node.control.as_str() {
                        "column" | "line" => &[],
                        // `size` came with 0.69.0-learn.9, the oldest app that plugin.next.json lets this run in.
                        "heading" => &["text", "size"],
                        "paragraph" => &["text"],
                        "label" => &["text", "role"],
                        "image" => &["file", "alt"],
                        "button" => &["label", "on_press", "enabled", "tone"],
                        other => panic!("{other}: list its properties here, from the oldest app version still in use"),
                    };
                    for prop in &node.props {
                        assert!(known.contains(&prop.name.as_str()), "{} has no {}", node.control, prop.name);
                    }
                }
            }
        }
    }

    /// The tree describe() returns is the one plugin.next.json declares.
    #[test]
    fn initial_tree_matches_the_next_manifest() {
        let next: serde_json::Value = serde_json::from_str(include_str!("../../learn/plugin.next.json")).unwrap();
        let nodes = &next["runtime_ui"]["panels"][0]["layout"]["nodes"];
        let declared = nodes.as_array().unwrap().iter().find_map(|n| n["widget"].get("controls")).expect("a controls widget");
        let tree = initial();
        fn to_json(tree: &ControlTree, i: u32) -> serde_json::Value {
            let n = &tree.nodes[i as usize];
            let mut v = serde_json::json!({"control": n.control, "id": n.id});
            for p in &n.props {
                v[p.name.as_str()] = match &p.value {
                    PropValue::Text(s) => serde_json::json!(s),
                    PropValue::Bind(b) => serde_json::json!({"bind": b}),
                    PropValue::Flag(f) => serde_json::json!(f),
                    PropValue::Number(x) => serde_json::json!(x),
                };
            }
            if !n.children.is_empty() {
                v["children"] = n.children.iter().map(|&c| to_json(tree, c)).collect();
            }
            v
        }
        assert_eq!(declared["root"], to_json(&tree, tree.root));
    }
}
