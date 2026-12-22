//! The Lesson tab in the app's own controls (next build, ui-controls@0.1 with ui@0.4's paragraph,
//! heading and image): the same page as the list rows of the release build, drawn as headings,
//! paragraphs that wrap left-aligned, the welcome picture, and the buttons.
//!
//! The tree never depends on the words: every text is bound to the panel's data. A host lets a
//! listener, a timer and a panel's on_show set data but not controls, so those redraw the page
//! with data alone (`data`), and only a button press sets the tree (`tree`), to show or hide the
//! picture. `data` turns the page's rows (/say/NNN, as page() in lib.rs writes them) into the
//! bound paths: the note, the lesson heading, the step, and up to PARAS paragraphs.

use crate::View;
use crate::craft::plugin::types::{Datum, Value as Cell};
use crate::craft::plugin::ui_v3::{ControlNode, ControlTree, Prop, PropValue};

/// The welcome picture, in the package. The declared tree names it so the host loads it.
pub const WELCOME: &str = "pictures/welcome.png";
pub const WELCOME_ALT: &str = "A planter pot made in SolidCraft";
/// Paragraph slots over the buttons (the task, or in Watch the whole explanation) and under them (hints,
/// then the explanation). A page has fewer; any beyond the last slot join it.
pub const TASKS: usize = 12;
pub const PARAS: usize = 32;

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

/// How many paragraph slots a page's words need: an empty paragraph still takes a line's gap, and a
/// few dozen of them pushed the buttons off a small screen.
#[derive(Clone, Copy)]
pub struct Slots {
    pub tasks: usize,
    pub paras: usize,
}

impl Slots {
    /// The slots `data` fills, and `to_come` more for hints a timer adds later: it can't change the tree.
    pub fn used(data: &[Datum], to_come: usize) -> Slots {
        let count = |prefix: &str| data.iter().filter(|d| d.path.starts_with(prefix) && matches!(&d.value, Cell::Text(s) if !s.is_empty())).count();
        Slots { tasks: count("/task/").min(TASKS), paras: (count("/para/") + to_come).min(PARAS) }
    }
}

/// Slots above Start in the declared tree, whose words aren't known: the welcome page has one paragraph.
const FIRST: usize = 2;

/// The Lesson tab: the note, the lesson heading, the step, the task, how it stands ("Done" in
/// the heading's size), the buttons this page needs and no others, who does the steps, the hints and the
/// explanation, and the picture last, so the buttons fit a small screen. A status redraw can't change the
/// buttons, so Next is there before the step is done: pressed early, it says what is missing.
/// Without `slots` (the declared tree) every slot is there, most of them under the buttons.
pub fn tree(picture: Option<(&str, &str)>, view: View, slots: Option<Slots>) -> ControlTree {
    let Slots { tasks, paras } = slots.unwrap_or(Slots { tasks: TASKS, paras: PARAS });
    let above = if slots.is_some() { tasks } else { FIRST };
    let mut t = Tree { nodes: Vec::new() };
    let root = t.add(None, "column", "lesson", vec![]);
    let draw = |t: &mut Tree| {
        if let Some((file, alt)) = picture {
            t.add(Some(root), "image", "picture", vec![("file", text(file)), ("alt", text(alt))]);
        }
    };
    let task = |t: &mut Tree, i: usize| {
        t.add(Some(root), "paragraph", &format!("t{i:02}"), vec![("text", bind(&format!("/task/{i:02}")))]);
    };
    t.add(Some(root), "label", "note", vec![("text", bind("/note")), ("role", text("hint"))]);
    t.add(Some(root), "heading", "title", vec![("text", bind("/title"))]);
    t.add(Some(root), "label", "step", vec![("text", bind("/step_title")), ("role", text("heading"))]);
    for i in 0..above {
        task(&mut t, i);
    }
    t.add(Some(root), "label", "done", vec![("text", bind("/done")), ("role", text("heading"))]);
    t.add(Some(root), "paragraph", "status", vec![("text", bind("/state"))]);
    let nav = t.add(Some(root), "line", "nav", vec![]);
    match view {
        View::Welcome => t.button(nav, "Start", "start", None, true),
        View::Watch => {
            t.button(nav, "Back", "back", Some("/can_back"), false);
            t.button(nav, "Next", "next", Some("/can_next"), true);
        }
        View::Turn => {
            t.button(nav, "Next", "next", Some("/can_next"), true);
            t.button(nav, "Hint", "hint", Some("/can_hint"), false);
            t.button(nav, "Show me", "show", Some("/can_show"), false);
        }
        View::Read => {
            t.button(nav, "Back", "back", Some("/can_back"), false);
            t.button(nav, "Next", "next", Some("/can_next"), true);
        }
    }
    if view != View::Welcome {
        let foot = t.add(Some(root), "line", "foot", vec![]);
        // One place to change who does the steps, and only the way that isn't on.
        match view {
            View::Watch => t.button(foot, "Do it myself", "try", None, false),
            _ => t.button(foot, "Watch instead", "watch", None, false),
        }
        // On a row of its own: a label takes the whole width, and would push the button beside it off the panel.
        t.add(Some(root), "label", "progress", vec![("text", bind("/progress_text")), ("role", text("hint"))]);
    }
    for i in above..tasks {
        task(&mut t, i);
    }
    for i in 0..paras {
        t.add(Some(root), "paragraph", &format!("p{i:02}"), vec![("text", bind(&format!("/para/{i:02}")))]);
    }
    // Last, on every page: over the buttons it came and went with each new design, and moved them.
    draw(&mut t);
    // The browser version takes a press only from a button the panel was declared with, whatever tree is set
    // later. So the declared tree has them all, at the very end; the first tree a press sets drops them again.
    if slots.is_none() && view == View::Welcome {
        let rest = t.add(Some(root), "line", "rest", vec![]);
        for (label, entry, enabled) in [("Back", "back", "/can_back"), ("Next", "next", "/can_next"), ("Hint", "hint", "/can_hint"), ("Show me", "show", "/can_show")] {
            t.button(rest, label, entry, Some(enabled), false);
        }
        let who = t.add(Some(root), "line", "who", vec![]);
        for (label, entry) in [("Do it myself", "try"), ("Watch instead", "watch")] {
            t.button(who, label, entry, Some("/can_switch"), false);
        }
    }
    ControlTree { root: 0, nodes: t.nodes }
}

/// The tree the panel is declared with (runtime_ui in plugin.next.json must match it).
pub fn initial() -> ControlTree {
    tree(Some((WELCOME, WELCOME_ALT)), View::Welcome, None)
}

/// What a row of the page is, from the words it starts with (page() in lib.rs writes them).
enum Kind {
    Heading,
    Step,
    Note,
    Paragraph,
}

fn kind(line: &str) -> Kind {
    let numbered = |prefix: &str| line.strip_prefix(prefix).is_some_and(|rest| rest.starts_with(|c: char| c.is_ascii_digit()));
    if numbered("Lesson ") && line.contains(": ") {
        Kind::Heading
    } else if numbered("Step ") && line.contains(" of ") {
        Kind::Step
    } else if line.starts_with("Learning: ") {
        Kind::Note
    } else {
        Kind::Paragraph
    }
}

/// The bound data for the page in `cells` (its /say rows). `full` also writes every path the
/// page leaves out, as a redraw from nothing must (a whole render, or on_show in a new panel);
/// a status redraw writes only what it changes.
pub fn data(cells: &[Datum], full: bool) -> Vec<Datum> {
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
    let (mut title, mut step, mut note) = (None, None, None);
    let (mut tasks, mut paras): (Vec<String>, Vec<String>) = Default::default();
    for line in under(cells, "/say/") {
        match kind(line) {
            Kind::Heading if title.is_none() => title = Some(line),
            Kind::Step if step.is_none() => step = Some(line),
            Kind::Note if note.is_none() => note = Some(line),
            _ => fill(&mut tasks, line, TASKS),
        }
    }
    for line in under(cells, "/more/") {
        fill(&mut paras, line, PARAS);
    }
    let status = under(cells, "/status/").join(" ");
    let done = status.starts_with('✓');
    let mut out = Vec::new();
    let mut put = |path: &str, s: &str| out.push(Datum { path: path.into(), value: Cell::Text(s.into()) });
    put("/title", title.unwrap_or("SolidCraft Learn"));
    put("/step_title", step.unwrap_or(""));
    put("/note", note.unwrap_or(""));
    put("/done", if done { &status } else { "" });
    put("/state", if done { "" } else { &status });
    for i in 0..TASKS {
        put(&format!("/task/{i:02}"), tasks.get(i).map_or("", String::as_str));
    }
    for i in 0..PARAS {
        put(&format!("/para/{i:02}"), paras.get(i).map_or("", String::as_str));
    }
    if full {
        let has = |path: &str| cells.iter().any(|d| d.path == path);
        if !has("/progress_text") {
            out.push(Datum { path: "/progress_text".into(), value: Cell::Text(String::new()) });
        }
        // Outside a lesson the step buttons are off (render() writes these only inside one).
        for path in ["/can_back", "/can_next", "/can_show", "/can_hint", "/can_switch"] {
            if !has(path) {
                out.push(Datum { path: path.into(), value: Cell::Flag(false) });
            }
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
    fn page_rows_become_bound_heading_step_and_paragraphs() {
        let mut cells = at("/say", &["Learning: Ana", "Lesson 1: Look around", "Step 1 of 9: A design", "", "Your turn: draw a line.", ""]);
        cells.extend(at("/status", &["Press Next when you have done it."]));
        cells.extend(at("/more", &["Hint: use Line.", "", "Everything you make is a design."]));
        let data = data(&cells, true);
        assert_eq!(text_at(&data, "/note"), "Learning: Ana");
        assert_eq!(text_at(&data, "/title"), "Lesson 1: Look around");
        assert_eq!(text_at(&data, "/step_title"), "Step 1 of 9: A design");
        assert_eq!(text_at(&data, "/task/00"), "Your turn: draw a line.");
        assert_eq!(text_at(&data, "/state"), "Press Next when you have done it.");
        assert_eq!(text_at(&data, "/done"), "");
        assert_eq!(text_at(&data, "/para/00"), "Hint: use Line.");
        assert_eq!(text_at(&data, "/para/01"), "Everything you make is a design.");
        assert_eq!(text_at(&data, "/para/02"), "");
        let done = super::data(&at("/status", &["✓ Done. Press Next to go on."]), true);
        assert_eq!(text_at(&done, "/done"), "✓ Done. Press Next to go on.");
        assert_eq!(text_at(&done, "/state"), "");
        assert!(matches!(kind("Lesson 4 showed us how"), Kind::Paragraph));
    }

    #[test]
    fn every_bound_path_is_written_and_ids_are_unique() {
        let data = data(&at("/say", &["Welcome!"]), true);
        for view in [View::Welcome, View::Watch, View::Turn, View::Read] {
            let tree = tree(None, view, None);
            let ids: std::collections::HashSet<&str> = tree.nodes.iter().map(|n| n.id.as_str()).collect();
            assert_eq!(ids.len(), tree.nodes.len(), "ids are unique");
            assert_eq!(ids.contains("start"), view == View::Welcome, "Start is on the welcome page only");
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
        for view in [View::Welcome, View::Watch, View::Turn, View::Read] {
            let later = presses(&tree(None, view, Some(Slots { tasks: 1, paras: 1 })));
            assert!(later.is_subset(&declared), "{later:?} in {declared:?}");
        }
    }

    #[test]
    fn a_page_has_only_the_slots_its_words_and_coming_hints_need() {
        let mut cells = at("/say", &["Lesson 2: Sketch", "Step 1 of 9: Start", "", "Your turn: draw a line."]);
        cells.extend(at("/more", &["Hint: use Line.", "", "A sketch is flat."]));
        let slots = Slots::used(&data(&cells, true), 2);
        assert_eq!((slots.tasks, slots.paras), (1, 4));
        let tree = tree(Some(("a.png", "A")), View::Turn, Some(slots));
        let order: Vec<&str> = tree.nodes[0].children.iter().map(|&c| tree.nodes[c as usize].id.as_str()).collect();
        assert_eq!(order, ["note", "title", "step", "t00", "done", "status", "nav", "foot", "progress", "p00", "p01", "p02", "p03", "picture"]);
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
