//! The Lesson tab in the app's own controls (next build, ui-controls@0.1 with ui@0.4's paragraph,
//! heading and image): the same page as the list rows of the release build, drawn as a heading,
//! paragraphs that wrap left-aligned, the lesson's picture, and the buttons.
//!
//! It is built from the panel cells, so every redraw that writes the lesson text (a full render,
//! the status after a design change, a hint that fell due) redraws the tree with it.

use crate::TIP;
use crate::craft::plugin::types::{Datum, Value as Cell};
use crate::craft::plugin::ui_v3::{ControlNode, ControlTree, Prop, PropValue};

struct Tree {
    nodes: Vec<ControlNode>,
}

impl Tree {
    fn new() -> Self {
        Tree { nodes: Vec::new() }
    }

    fn add(&mut self, control: &str, id: &str, props: Vec<(&str, PropValue)>) -> u32 {
        let props = props.into_iter().map(|(name, value)| Prop { name: name.into(), value }).collect();
        self.nodes.push(ControlNode { control: control.into(), id: id.into(), props, children: vec![] });
        (self.nodes.len() - 1) as u32
    }

    fn child(&mut self, parent: u32, child: u32) {
        self.nodes[parent as usize].children.push(child);
    }

    fn button(&mut self, parent: u32, label: &str, entry: &str, enabled: Option<&str>, primary: bool) {
        let mut props = vec![("label", text(label)), ("on_press", text(entry))];
        if let Some(path) = enabled {
            props.push(("enabled", PropValue::Bind(path.into())));
        }
        if primary {
            props.push(("tone", text("primary")));
        }
        let b = self.add("button", entry, props);
        self.child(parent, b);
    }

    fn done(self) -> ControlTree {
        ControlTree { root: 0, nodes: self.nodes }
    }
}

fn text(s: &str) -> PropValue {
    PropValue::Text(s.into())
}

fn modes(t: &mut Tree, root: u32) {
    let line = t.add("line", "mode", vec![]);
    t.child(root, line);
    t.button(line, "Start", "start", None, false);
    t.button(line, "Watch", "watch", None, false);
    t.button(line, "Your turn", "try", None, false);
}

/// The welcome picture, in the package. The declared tree names it so the host loads it.
pub const WELCOME: &str = "pictures/welcome.png";
const WELCOME_ALT: &str = "A part made in SolidCraft";

/// The tree the panel is declared with (it must match runtime_ui in plugin.next.json): a heading,
/// the welcome picture, a line of help and the three ways in. The first redraw replaces it.
pub fn initial() -> ControlTree {
    let mut t = Tree::new();
    let root = t.add("column", "lesson", vec![]);
    let head = t.add("heading", "title", vec![("text", text("SolidCraft Learn"))]);
    t.child(root, head);
    let img = t.add("image", "picture", vec![("file", text(WELCOME)), ("alt", text(WELCOME_ALT))]);
    t.child(root, img);
    let intro = t.add("paragraph", "intro", vec![("text", text(TIP))]);
    t.child(root, intro);
    modes(&mut t, root);
    t.done()
}

/// What a row of the page is, from the words it starts with (page() in lib.rs writes them).
enum Kind {
    Heading,
    Subheading,
    Note,
    Paragraph,
}

fn kind(line: &str) -> Kind {
    let numbered = |prefix: &str| line.strip_prefix(prefix).is_some_and(|rest| rest.starts_with(|c: char| c.is_ascii_digit()));
    if numbered("Lesson ") && line.contains(": ") {
        Kind::Heading
    } else if numbered("Step ") && line.contains(" of ") {
        Kind::Subheading
    } else if line.starts_with("Learning: ") || line.starts_with("SolidCraft Learn ") {
        Kind::Note
    } else {
        Kind::Paragraph
    }
}

/// The Lesson tab for the page in `cells` (its /say rows, in order) and the lesson's picture.
pub fn lesson(cells: &[Datum], picture: Option<&str>) -> ControlTree {
    let mut t = Tree::new();
    let root = t.add("column", "lesson", vec![]);
    let mut rows: Vec<(&str, &str)> = cells
        .iter()
        .filter_map(|d| match (&d.path, &d.value) {
            (p, Cell::Text(s)) if p.starts_with("/say/") => Some((p.as_str(), s.as_str())),
            _ => None,
        })
        .collect();
    rows.sort_by(|a, b| a.0.cmp(b.0));
    let in_lesson = rows.iter().any(|(_, l)| matches!(kind(l), Kind::Subheading));
    if in_lesson {
        let p = t.add("label", "progress", vec![("text", PropValue::Bind("/progress_text".into())), ("role", text("hint"))]);
        t.child(root, p);
    }
    let mut pictured = false;
    if !in_lesson && let Some(file) = picture {
        let img = t.add("image", "picture", vec![("file", text(file)), ("alt", text(WELCOME_ALT))]);
        t.child(root, img);
        pictured = true;
    }
    for (i, (_, line)) in rows.iter().enumerate() {
        if line.trim().is_empty() {
            continue;
        }
        let id = format!("say{i:03}");
        let node = match kind(line) {
            Kind::Heading => t.add("heading", &id, vec![("text", text(line))]),
            Kind::Subheading => t.add("label", &id, vec![("text", text(line)), ("role", text("heading"))]),
            Kind::Note => t.add("label", &id, vec![("text", text(line)), ("role", text("hint"))]),
            Kind::Paragraph => t.add("paragraph", &id, vec![("text", text(line))]),
        };
        t.child(root, node);
        // The picture goes under the step's title, before the words.
        if !pictured && matches!(kind(line), Kind::Subheading) {
            if let Some(file) = picture {
                let img = t.add("image", "picture", vec![("file", text(file)), ("alt", text("What this lesson makes"))]);
                t.child(root, img);
            }
            pictured = true;
        }
    }
    // Back, Next, Show me, Hint and Check only while a lesson is open: their flags are written then.
    if in_lesson {
        let nav = t.add("line", "nav", vec![]);
        t.child(root, nav);
        t.button(nav, "Back", "back", Some("/can_back"), false);
        t.button(nav, "Next", "next", Some("/can_next"), true);
        let help = t.add("line", "help", vec![]);
        t.child(root, help);
        t.button(help, "Show me", "show", Some("/can_show"), false);
        t.button(help, "Hint", "hint", Some("/can_hint"), false);
        t.button(help, "Check", "check", Some("/trying"), false);
    }
    modes(&mut t, root);
    let tip = t.add("label", "tip", vec![("text", text(TIP)), ("role", text("hint"))]);
    t.child(root, tip);
    t.done()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn say(lines: &[&str]) -> Vec<Datum> {
        lines.iter().enumerate().map(|(i, l)| Datum { path: format!("/say/{i:03}/label"), value: Cell::Text((*l).into()) }).collect()
    }

    #[test]
    fn page_rows_become_heading_paragraphs_and_picture() {
        let cells = say(&["Lesson 1: Look around", "Step 1 of 9: A design", "", "Everything you make is a design.", "", "Press Next."]);
        let tree = lesson(&cells, Some("pictures/look-around.png"));
        let kinds: Vec<&str> = tree.nodes.iter().map(|n| n.control.as_str()).collect();
        assert_eq!(&kinds[..6], &["column", "label", "heading", "label", "image", "paragraph"]);
        let ids: std::collections::HashSet<&str> = tree.nodes.iter().map(|n| n.id.as_str()).collect();
        assert_eq!(ids.len(), tree.nodes.len(), "ids are unique");
        assert!(matches!(kind("Lesson 4 showed us how"), Kind::Paragraph));
        assert!(matches!(kind("Lesson 12: Fillets"), Kind::Heading));
    }
}
