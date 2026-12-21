//! The Lesson tab in the app's own controls (next build, ui-controls@0.1 with ui@0.4's paragraph,
//! heading and image): the same page as the list rows of the release build, drawn as headings,
//! paragraphs that wrap left-aligned, the welcome picture, and the buttons.
//!
//! The tree never depends on the words: every text is bound to the panel's data. A host lets a
//! listener, a timer and a panel's on_show set data but not controls, so those redraw the page
//! with data alone (`data`), and only a button press sets the tree (`tree`), to show or hide the
//! picture. `data` turns the page's rows (/say/NNN, as page() in lib.rs writes them) into the
//! bound paths: the note, the lesson heading, the step, and up to PARAS paragraphs.

use crate::craft::plugin::types::{Datum, Value as Cell};
use crate::craft::plugin::ui_v3::{ControlNode, ControlTree, Prop, PropValue};

/// The welcome picture, in the package. The declared tree names it so the host loads it.
pub const WELCOME: &str = "pictures/welcome.png";
pub const WELCOME_ALT: &str = "A planter pot made in SolidCraft";
/// Paragraph slots under the buttons. A page has fewer (narration, new terms, task, hints, status);
/// any beyond the last slot join it.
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

/// The Lesson tab: the picture (file, alt: the welcome picture, or a lesson's), the note, the lesson heading, the step, the
/// progress, the buttons, then the paragraphs. The buttons sit above the words so they stay put
/// while the words change length.
pub fn tree(picture: Option<(&str, &str)>) -> ControlTree {
    let mut t = Tree { nodes: Vec::new() };
    let root = t.add(None, "column", "lesson", vec![]);
    if let Some((file, alt)) = picture {
        t.add(Some(root), "image", "picture", vec![("file", text(file)), ("alt", text(alt))]);
    }
    t.add(Some(root), "label", "note", vec![("text", bind("/note")), ("role", text("hint"))]);
    t.add(Some(root), "heading", "title", vec![("text", bind("/title"))]);
    t.add(Some(root), "label", "step", vec![("text", bind("/step_title")), ("role", text("heading"))]);
    t.add(Some(root), "label", "progress", vec![("text", bind("/progress_text")), ("role", text("hint"))]);
    let nav = t.add(Some(root), "line", "nav", vec![]);
    t.button(nav, "Back", "back", Some("/can_back"), false);
    t.button(nav, "Next", "next", Some("/can_next"), true);
    t.button(nav, "Show me", "show", Some("/can_show"), false);
    t.button(nav, "Hint", "hint", Some("/can_hint"), false);
    t.button(nav, "Check", "check", Some("/trying"), false);
    let modes = t.add(Some(root), "line", "mode", vec![]);
    t.button(modes, "Start", "start", None, false);
    t.button(modes, "Watch", "watch", None, false);
    t.button(modes, "Your turn", "try", None, false);
    for i in 0..PARAS {
        let path = format!("/para/{i:02}");
        t.add(Some(root), "paragraph", &format!("p{i:02}"), vec![("text", bind(&path))]);
    }
    ControlTree { root: 0, nodes: t.nodes }
}

/// The tree the panel is declared with (runtime_ui in plugin.next.json must match it).
pub fn initial() -> ControlTree {
    tree(Some((WELCOME, WELCOME_ALT)))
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
    let mut rows: Vec<(&str, &str)> = cells
        .iter()
        .filter_map(|d| match (&d.path, &d.value) {
            (p, Cell::Text(s)) if p.starts_with("/say/") => Some((p.as_str(), s.as_str())),
            _ => None,
        })
        .collect();
    rows.sort_by(|a, b| a.0.cmp(b.0));
    let (mut title, mut step, mut note) = (None, None, None);
    let mut paras: Vec<String> = Vec::new();
    for (_, line) in rows {
        if line.trim().is_empty() {
            continue;
        }
        match kind(line) {
            Kind::Heading if title.is_none() => title = Some(line),
            Kind::Step if step.is_none() => step = Some(line),
            Kind::Note if note.is_none() => note = Some(line),
            _ if paras.len() < PARAS => paras.push(line.to_string()),
            _ => {
                let last = paras.last_mut().expect("PARAS is over 0");
                last.push(' ');
                last.push_str(line);
            }
        }
    }
    let mut out = Vec::new();
    let mut put = |path: &str, s: &str| out.push(Datum { path: path.into(), value: Cell::Text(s.into()) });
    put("/title", title.unwrap_or("SolidCraft Learn"));
    put("/step_title", step.unwrap_or(""));
    put("/note", note.unwrap_or(""));
    for i in 0..PARAS {
        put(&format!("/para/{i:02}"), paras.get(i).map_or("", String::as_str));
    }
    if full {
        let has = |path: &str| cells.iter().any(|d| d.path == path);
        if !has("/progress_text") {
            out.push(Datum { path: "/progress_text".into(), value: Cell::Text(String::new()) });
        }
        // Outside a lesson the step buttons are off (render() writes these only inside one).
        for path in ["/can_back", "/can_next", "/can_show", "/can_hint"] {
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

    fn say(lines: &[&str]) -> Vec<Datum> {
        lines.iter().enumerate().map(|(i, l)| Datum { path: format!("/say/{i:03}/label"), value: Cell::Text((*l).into()) }).collect()
    }

    fn text_at<'a>(data: &'a [Datum], path: &str) -> &'a str {
        match &data.iter().find(|d| d.path == path).expect(path).value {
            Cell::Text(s) => s,
            _ => panic!("{path} is not text"),
        }
    }

    #[test]
    fn page_rows_become_bound_heading_step_and_paragraphs() {
        let cells = say(&["Learning: Ana", "Lesson 1: Look around", "Step 1 of 9: A design", "", "Everything you make is a design.", "", "Press Next."]);
        let data = data(&cells, true);
        assert_eq!(text_at(&data, "/note"), "Learning: Ana");
        assert_eq!(text_at(&data, "/title"), "Lesson 1: Look around");
        assert_eq!(text_at(&data, "/step_title"), "Step 1 of 9: A design");
        assert_eq!(text_at(&data, "/para/00"), "Everything you make is a design.");
        assert_eq!(text_at(&data, "/para/01"), "Press Next.");
        assert_eq!(text_at(&data, "/para/02"), "");
        assert!(matches!(kind("Lesson 4 showed us how"), Kind::Paragraph));
    }

    #[test]
    fn every_bound_path_is_written_and_ids_are_unique() {
        let tree = initial();
        let ids: std::collections::HashSet<&str> = tree.nodes.iter().map(|n| n.id.as_str()).collect();
        assert_eq!(ids.len(), tree.nodes.len(), "ids are unique");
        let data = data(&say(&["Welcome!"]), true);
        for node in &tree.nodes {
            for prop in &node.props {
                if let PropValue::Bind(path) = &prop.value
                    && path != "/trying"
                {
                    assert!(data.iter().any(|d| &d.path == path), "{path} is written");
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
