//! The Lesson tab in the app's own controls (next build, ui-controls@0.1 with ui@0.4's paragraph,
//! heading and image): the same page as the list rows of the release build, drawn as headings,
//! paragraphs that wrap left-aligned, the step's picture, and the buttons.
//!
//! The tree never depends on the words: every text is bound to the panel's data. A host lets a
//! listener and a panel's on_show set data but not controls, so those redraw the page
//! with data alone (`data`), and only a button press sets the tree (`tree`), to show or hide the
//! picture. `data` turns the page's rows (/say/NNN, as page() in lib.rs writes them) into the
//! bound paths: the title, what to do, how it stands, and up to PARAS paragraphs under the buttons.

use crate::View;
use crate::craft::plugin::types::{Datum, Value as Cell};
use crate::craft::plugin::ui_v3::{ControlNode, ControlTree, Prop, PropValue};

/// The welcome picture, in the package. The declared tree names it so the host loads it.
pub const WELCOME: &str = "pictures/welcome.png";
pub const WELCOME_ALT: &str = "A planter pot made in SolidCraft";
/// Paragraph slots over the picture (what to do) and under the buttons (a hint, or why). A page has fewer; any
/// beyond the last slot join it.
pub const TASKS: usize = 3;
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

/// How many paragraph slots a page's words need: an empty paragraph still takes a line's gap, and a
/// few dozen of them pushed the buttons off a small screen.
#[derive(Clone, Copy)]
pub struct Slots {
    pub tasks: usize,
    pub paras: usize,
}

impl Slots {
    /// The slots `data` fills.
    pub fn used(data: &[Datum]) -> Slots {
        let count = |prefix: &str| data.iter().filter(|d| d.path.starts_with(prefix) && matches!(&d.value, Cell::Text(s) if !s.is_empty())).count();
        Slots { tasks: count("/task/").min(TASKS), paras: count("/para/").min(PARAS) }
    }
}

/// The Lesson tab: the title, what to do, "Done" or what is wrong, the picture, Next on a line of its own, the
/// buttons this page needs and no others, and under them the hint or the reason someone asked for. A status redraw
/// can't change the buttons, so Next is there before the step is done: pressed early, it says what is missing.
/// Without `slots` (the declared tree) every slot is there.
pub fn tree(picture: Option<(&str, &str)>, view: View, slots: Option<Slots>) -> ControlTree {
    let Slots { tasks, paras } = slots.unwrap_or(Slots { tasks: 1, paras: 0 });
    let mut t = Tree { nodes: Vec::new() };
    let root = t.add(None, "column", "lesson", vec![]);
    // The step's number wraps to its own line when the title is long.
    let head = t.add(Some(root), "line", "head", vec![]);
    t.add(Some(head), "heading", "title", vec![("text", bind("/title"))]);
    t.add(Some(head), "label", "where", vec![("text", bind("/where")), ("role", text("hint"))]);
    for i in 0..tasks {
        t.add(Some(root), "paragraph", &format!("t{i:02}"), vec![("text", bind(&format!("/task/{i:02}")))]);
    }
    t.add(Some(root), "label", "done", vec![("text", bind("/done")), ("role", text("heading"))]);
    t.add(Some(root), "paragraph", "status", vec![("text", bind("/state"))]);
    if let Some((file, alt)) = picture {
        t.add(Some(root), "image", "picture", vec![("file", text(file)), ("alt", text(alt))]);
    }
    let nav = t.add(Some(root), "line", "nav", vec![]);
    match view {
        View::Welcome => {
            // The declared tree also shows a lesson that goes on in a design opened again: one button for both.
            t.button(nav, if slots.is_none() { START_NEXT } else { START }, "next", None, true);
        }
        _ => t.button(nav, NEXT, "next", None, true),
    }
    if view != View::Welcome || slots.is_none() {
        // The browser version takes a press only from a button the panel was declared with, whatever tree is set
        // later. So the declared tree has them all; the first tree a press sets keeps only what its page needs.
        let more = t.add(Some(root), "line", "more", vec![]);
        t.button(more, "Back", "back", Some("/can_back"), false);
        if view == View::Turn || slots.is_none() {
            t.button(more, "Hint", "hint", Some("/can_hint"), false);
            t.button(more, "Show me", "show", Some("/can_show"), false);
        }
        t.button(more, "Why?", "why", Some("/can_why"), false);
    }
    for i in 0..paras {
        t.add(Some(root), "paragraph", &format!("p{i:02}"), vec![("text", bind(&format!("/para/{i:02}")))]);
    }
    ControlTree { root: 0, nodes: t.nodes }
}

/// The one button to press on most pages is the widest: the app sizes a button by its label, so no-break spaces
/// make room on both sides.
const NEXT: &str = "\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}Next\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}";
const START: &str = "\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}Start\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}\u{a0}";

const START_NEXT: &str = "\u{a0}\u{a0}\u{a0}Start / Next\u{a0}\u{a0}\u{a0}";

/// The tree the panel is declared with (runtime_ui in plugin.next.json must match it).
pub fn initial() -> ControlTree {
    tree(Some((WELCOME, WELCOME_ALT)), View::Welcome, None)
}

/// How the step stands: a line in bold when it is done, else what is still needed.
pub fn status(line: &str) -> Vec<Datum> {
    let done = line.starts_with('✓');
    [("/done", done), ("/state", !done)].map(|(path, here)| Datum { path: path.into(), value: Cell::Text(if here { line.into() } else { String::new() }) }).into()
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
    put("/title", page.first().copied().unwrap_or("SolidCraft Learn"));
    put("/where", under(cells, "/where").first().copied().unwrap_or_default());
    for i in 0..TASKS {
        put(&format!("/task/{i:02}"), tasks.get(i).map_or("", String::as_str));
    }
    for i in 0..PARAS {
        put(&format!("/para/{i:02}"), paras.get(i).map_or("", String::as_str));
    }
    let has = |path: &str| cells.iter().any(|d| d.path == path);
    // Outside a lesson the step buttons are off (render() writes these only inside one).
    for path in ["/can_back", "/can_show", "/can_hint", "/can_why"] {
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
        let mut cells = at("/say", &["Make a mark", "Click Line."]);
        cells.extend(at("/status", &["Still needed: 1 line."]));
        cells.extend(at("/more", &["Hint 1 of 2: use Line.", "", "Everything you make is a design."]));
        let data = data(&cells);
        assert_eq!(text_at(&data, "/title"), "Make a mark");
        assert_eq!(text_at(&data, "/task/00"), "Click Line.");
        assert_eq!(text_at(&data, "/task/01"), "");
        assert_eq!(text_at(&data, "/state"), "Still needed: 1 line.");
        assert_eq!(text_at(&data, "/done"), "");
        assert_eq!(text_at(&data, "/para/00"), "Hint 1 of 2: use Line.");
        assert_eq!(text_at(&data, "/para/01"), "Everything you make is a design.");
        assert_eq!(text_at(&data, "/para/02"), "");
        let done = super::data(&at("/status", &["✓ Done. Press Next."]));
        assert_eq!(text_at(&done, "/done"), "✓ Done. Press Next.");
        assert_eq!(text_at(&done, "/state"), "");
    }

    #[test]
    fn every_bound_path_is_written_and_ids_are_unique() {
        let data = data(&at("/say", &["Welcome!"]));
        for view in [View::Welcome, View::Watch, View::Turn, View::Read] {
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
        for view in [View::Welcome, View::Watch, View::Turn, View::Read] {
            let later = presses(&tree(None, view, Some(Slots { tasks: 1, paras: 1 })));
            assert!(later.is_subset(&declared), "{later:?} in {declared:?}");
        }
    }

    #[test]
    fn a_page_has_only_what_its_words_need_and_next_comes_first() {
        let mut cells = at("/say", &["Make a mark", "Click Line."]);
        cells.extend(at("/more", &["Hint 1 of 2: use Line."]));
        let slots = Slots::used(&data(&cells));
        assert_eq!((slots.tasks, slots.paras), (1, 1));
        let tree = tree(Some(("a.png", "A")), View::Turn, Some(slots));
        let ids = |i: usize| -> Vec<&str> { tree.nodes[i].children.iter().map(|&c| tree.nodes[c as usize].id.as_str()).collect() };
        assert_eq!(ids(0), ["head", "t00", "done", "status", "picture", "nav", "more", "p00"]);
        let more = tree.nodes.iter().position(|n| n.id == "more").unwrap();
        assert_eq!(ids(more), ["back", "hint", "show", "why"]);
    }

    /// An older app draws no panel at all when it meets a property it doesn't know: a `tone` on a label
    /// blanked the browser version. These are the ones every version of the app with these controls takes.
    #[test]
    fn only_properties_every_app_version_knows() {
        for view in [View::Welcome, View::Watch, View::Turn, View::Read] {
            for slots in [None, Some(Slots { tasks: TASKS, paras: PARAS })] {
                for node in &tree(Some(("a.png", "A")), view, slots).nodes {
                    let known: &[&str] = match node.control.as_str() {
                        "column" | "line" => &[],
                        "heading" | "paragraph" => &["text"],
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
