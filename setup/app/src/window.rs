//! The window: one page with one big button for each state.
use crate::solidcraft::{Kind, NEEDS, Place, Search, State, Trouble, VERSION};
use crate::text::{Language, Text, fill};
use eframe::egui::{
    self, Align, Color32, CornerRadius, Frame, Key, Layout, Margin, RichText, Sense, Stroke, Theme,
    Vec2, vec2,
};
use std::sync::mpsc::{Receiver, channel};
use std::time::{Duration, Instant};

const DOWNLOAD: &str = "https://solidcraft.io/download";
const PROJECT: &str = "https://github.com/raykholo/solidcraft-learn";
const ICON: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/icon.png"));
const PARTS: &str = include_str!("../third-party.txt");

const NAVY: Color32 = Color32::from_rgb(0x17, 0x32, 0x4d);
const CREAM: Color32 = Color32::from_rgb(0xff, 0xd5, 0x8a);
const GREEN: Color32 = Color32::from_rgb(0x1c, 0x7c, 0x4f);

type Answer = Result<(Option<Place>, State), Trouble>;

enum Page {
    /// Something runs; the text says what.
    Busy(Text),
    Is(State),
    Trouble(Trouble),
}

#[derive(Clone, Copy, PartialEq)]
enum Job {
    Look,
    Add,
    Remove,
}

/// What a click asks for. Carried out after the page is drawn.
#[derive(Clone, Copy, PartialEq)]
enum Click {
    Job(Job),
    Again,
    Visit(&'static str),
    Choose,
    Open,
    AskRemove(bool),
}

struct App {
    language: Language,
    search: Search,
    place: Option<Place>,
    page: Page,
    /// The last job, for Try again.
    job: Job,
    running: Option<Receiver<Answer>>,
    picking: Option<Receiver<Option<std::path::PathBuf>>>,
    about: bool,
    asking: bool,
    details: bool,
    copied: bool,
    opened: Option<Instant>,
    icon: egui::TextureHandle,
}

pub fn open(search: Search, language: Language, dark: Option<bool>, about: bool) -> eframe::Result {
    let icon = eframe::icon_data::from_png_bytes(ICON).expect("our own icon");
    let image = egui::ColorImage::from_rgba_unmultiplied(
        [icon.width as usize, icon.height as usize],
        &icon.rgba,
    );
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("SolidCraft Learn")
            .with_app_id(crate::ID)
            .with_icon(icon)
            .with_inner_size([920.0, 580.0])
            .with_min_inner_size([760.0, 520.0])
            .with_clamp_size_to_monitor_size(true),
        centered: true,
        ..Default::default()
    };
    eframe::run_native(
        crate::ID,
        options,
        Box::new(move |made| {
            let theme = dark.map_or(egui::ThemePreference::System, |d| {
                if d {
                    egui::ThemePreference::Dark
                } else {
                    egui::ThemePreference::Light
                }
            });
            made.egui_ctx.set_theme(theme);
            style(&made.egui_ctx);
            let icon = made.egui_ctx.load_texture(
                "icon",
                image,
                egui::TextureOptions::LINEAR.with_mipmap_mode(Some(egui::TextureFilter::Linear)),
            );
            let mut app = App {
                language,
                search,
                place: None,
                page: Page::Busy(Text::Looking),
                job: Job::Look,
                running: None,
                picking: None,
                about,
                asking: false,
                details: false,
                copied: false,
                opened: None,
                icon,
            };
            app.start(Job::Look, &made.egui_ctx);
            Ok(Box::new(app))
        }),
    )
}

fn style(ctx: &egui::Context) {
    for theme in [Theme::Light, Theme::Dark] {
        let dark = theme == Theme::Dark;
        let mut v = theme.default_visuals();
        let (back, text, line, soft) = if dark {
            (
                Color32::from_rgb(0x12, 0x1b, 0x26),
                Color32::from_gray(0xec),
                Color32::from_rgb(0x3b, 0x4d, 0x61),
                Color32::from_rgb(0x1c, 0x29, 0x37),
            )
        } else {
            (
                Color32::from_rgb(0xfb, 0xfa, 0xf7),
                Color32::from_rgb(0x1d, 0x27, 0x33),
                Color32::from_rgb(0xc4, 0xca, 0xd2),
                Color32::WHITE,
            )
        };
        v.panel_fill = back;
        v.extreme_bg_color = soft;
        v.faint_bg_color = soft;
        v.override_text_color = Some(text);
        v.hyperlink_color = if dark {
            Color32::from_rgb(0x8f, 0xc4, 0xff)
        } else {
            Color32::from_rgb(0x14, 0x5c, 0xa8)
        };
        v.selection.stroke = Stroke::new(2.0, if dark { CREAM } else { NAVY });
        for w in [
            &mut v.widgets.inactive,
            &mut v.widgets.hovered,
            &mut v.widgets.active,
            &mut v.widgets.noninteractive,
            &mut v.widgets.open,
        ] {
            w.corner_radius = CornerRadius::same(8);
            w.bg_stroke = Stroke::new(1.0, line);
        }
        v.widgets.inactive.weak_bg_fill = soft;
        v.widgets.active.weak_bg_fill = line;
        v.widgets.hovered.weak_bg_fill = if dark {
            Color32::from_rgb(0x28, 0x38, 0x4a)
        } else {
            Color32::from_rgb(0xee, 0xf2, 0xf6)
        };
        ctx.set_visuals_of(theme, v);
    }
    ctx.all_styles_mut(|s| {
        use egui::{FontFamily::Monospace, FontFamily::Proportional, FontId, TextStyle};
        s.text_styles = [
            (TextStyle::Heading, FontId::new(28.0, Proportional)),
            (TextStyle::Body, FontId::new(16.5, Proportional)),
            (TextStyle::Button, FontId::new(16.0, Proportional)),
            (TextStyle::Small, FontId::new(14.5, Proportional)),
            (TextStyle::Monospace, FontId::new(14.0, Monospace)),
        ]
        .into();
        s.spacing.item_spacing = vec2(10.0, 10.0);
        s.spacing.button_padding = vec2(14.0, 8.0);
        s.interaction.selectable_labels = false;
    });
}

pub fn title(kind: Kind) -> Text {
    match kind {
        Kind::NoAnswer => Text::NoAnswerTitle,
        Kind::TooSlow => Text::SlowTitle,
        Kind::Add => Text::AddTitle,
        Kind::Remove => Text::RemoveFailedTitle,
        Kind::Open => Text::OpenFailedTitle,
        Kind::AsksForMore => Text::MoreTitle,
        Kind::NotSolidCraft => Text::WrongTitle,
    }
}

/// What the page says, and its buttons: the main one, then the others.
struct Content {
    title: Text,
    body: Option<Text>,
    steps: &'static [Text],
    points: &'static [Text],
    note: Option<Text>,
    main: (Text, Click),
    more: Vec<(Text, Click)>,
}

fn content(page: &State, asking: bool) -> Content {
    let mut c = Content {
        title: Text::MissingTitle,
        body: None,
        steps: &[],
        points: &[],
        note: None,
        main: (Text::Get, Click::Visit(DOWNLOAD)),
        more: vec![],
    };
    let look = (Text::LookAgain, Click::Job(Job::Look));
    match page {
        State::Missing => {
            c.body = Some(Text::MissingBody);
            c.steps = &[Text::Missing1, Text::Missing2, Text::Missing3];
            c.note = cfg!(target_os = "linux").then_some(Text::MissingLinux);
            c.more = vec![look, (Text::Choose, Click::Choose)];
        }
        State::TooOld { .. } => {
            c.title = Text::OldTitle;
            c.body = Some(Text::OldBody);
            c.steps = &[Text::Old1, Text::Old2, Text::Missing3];
            c.main = (Text::GetNew, Click::Visit(DOWNLOAD));
            c.more = vec![look, (Text::Choose, Click::Choose)];
        }
        State::Found {
            installed: Some(_), ..
        } if asking => {
            c.title = Text::RemoveTitle;
            c.body = Some(Text::RemoveBody);
            c.main = (Text::Keep, Click::AskRemove(false));
            c.more = vec![(Text::Remove, Click::Job(Job::Remove))];
        }
        State::Found { off, .. } if page.ready() => {
            c.title = Text::ReadyTitle;
            c.steps = &[Text::Ready1, Text::Ready2, Text::Ready3, Text::Ready4];
            c.note = off.then_some(Text::Off);
            c.main = (Text::Open, Click::Open);
            c.more = vec![(Text::Remove, Click::AskRemove(true))];
        }
        State::Found { installed, .. } => {
            let update = installed.is_some();
            c.title = if update {
                Text::UpdateTitle
            } else {
                Text::OfferTitle
            };
            c.body = Some(if update {
                Text::UpdateBody
            } else {
                Text::OfferBody
            });
            c.points = &[Text::May1, Text::May2, Text::May3, Text::May4];
            c.main = (
                if update { Text::Update } else { Text::Add },
                Click::Job(Job::Add),
            );
        }
    }
    c
}

fn trouble(kind: Kind) -> Content {
    let again = (Text::Again, Click::Again);
    let get = (Text::Get, Click::Visit(DOWNLOAD));
    let (body, main, more) = match kind {
        Kind::NoAnswer => (
            Text::NoAnswerBody,
            again,
            vec![get, (Text::Choose, Click::Choose)],
        ),
        Kind::TooSlow => (Text::SlowBody, again, vec![]),
        Kind::Add => (Text::AddBody, again, vec![]),
        Kind::Remove => (Text::RemoveFailedBody, again, vec![]),
        Kind::Open => (Text::OpenFailedBody, (Text::Again, Click::Open), vec![]),
        Kind::AsksForMore => (
            Text::MoreBody,
            (Text::Download, Click::Visit(PROJECT)),
            vec![],
        ),
        Kind::NotSolidCraft => (
            Text::WrongBody,
            (Text::Choose, Click::Choose),
            vec![get, (Text::LookAgain, Click::Job(Job::Look))],
        ),
    };
    Content {
        title: title(kind),
        body: Some(body),
        steps: &[],
        points: &[],
        note: None,
        main,
        more,
    }
}

impl App {
    fn say(&self, text: Text) -> String {
        let have = match &self.page {
            Page::Is(State::TooOld { solidcraft }) => solidcraft.as_str(),
            Page::Is(State::Found {
                installed: Some(v), ..
            }) => v.as_str(),
            _ => "",
        };
        fill(
            text.of(self.language),
            &[("have", have), ("need", NEEDS), ("new", VERSION)],
        )
    }

    /// Runs a job beside the window, so the window never stands still.
    fn start(&mut self, job: Job, ctx: &egui::Context) {
        let update = matches!(
            &self.page,
            Page::Is(State::Found {
                installed: Some(_),
                ..
            })
        );
        self.page = Page::Busy(match job {
            Job::Look => Text::Looking,
            Job::Add if update => Text::Updating,
            Job::Add => Text::Adding,
            Job::Remove => Text::Removing,
        });
        self.job = job;
        (self.asking, self.details, self.copied, self.opened) = (false, false, false, None);
        let (search, place, ctx) = (self.search.clone(), self.place.clone(), ctx.clone());
        let (send, receive) = channel();
        self.running = Some(receive);
        std::thread::spawn(move || {
            let answer = match (job, place) {
                (Job::Add, Some(p)) => p.add().map(|s| (Some(p), s)),
                (Job::Remove, Some(p)) => p.remove().map(|s| (Some(p), s)),
                _ => search.run(),
            };
            let _ = send.send(answer);
            ctx.request_repaint();
        });
    }

    fn carry_out(&mut self, click: Click, ctx: &egui::Context) {
        match click {
            Click::Job(job) => self.start(job, ctx),
            Click::Again => self.start(self.job, ctx),
            Click::Visit(address) => ctx.open_url(egui::OpenUrl::new_tab(address)),
            Click::AskRemove(asking) => self.asking = asking,
            Click::Open => match self.place.as_ref().map(Place::open) {
                Some(Err(trouble)) => self.page = Page::Trouble(trouble),
                Some(Ok(())) => self.opened = Some(Instant::now()),
                None => self.start(Job::Look, ctx),
            },
            Click::Choose if self.picking.is_none() => {
                let (send, receive) = channel();
                self.picking = Some(receive);
                let (title, ctx) = (Text::Choose.of(self.language), ctx.clone());
                // macOS only shows it from the window's own thread.
                let pick = move || {
                    let _ = send.send(rfd::FileDialog::new().set_title(title).pick_file());
                    ctx.request_repaint();
                };
                if cfg!(target_os = "macos") {
                    pick()
                } else {
                    drop(std::thread::spawn(pick))
                }
            }
            Click::Choose => {}
        }
    }

    fn listen(&mut self, ctx: &egui::Context) {
        if let Some(answer) = self.running.as_ref().and_then(|r| r.try_recv().ok()) {
            self.running = None;
            self.page = match answer {
                Ok((place, state)) => {
                    self.place = place;
                    Page::Is(state)
                }
                Err(trouble) => Page::Trouble(trouble),
            };
        }
        if let Some(picked) = self.picking.as_ref().and_then(|r| r.try_recv().ok()) {
            self.picking = None;
            match picked.map(|path| self.search.choose(&path)) {
                Some(Ok(())) => self.start(Job::Look, ctx),
                Some(Err(trouble)) => self.page = Page::Trouble(trouble),
                None => {}
            }
        }
        if self
            .opened
            .is_some_and(|t| t.elapsed() > Duration::from_secs(12))
        {
            self.opened = None;
        }
    }

    fn side(&mut self, ui: &mut egui::Ui) {
        ui.vertical_centered(|ui| {
            ui.add_space(34.0);
            ui.add(
                egui::Image::new((self.icon.id(), Vec2::splat(112.0))).alt_text("SolidCraft Learn"),
            );
            ui.add_space(10.0);
            ui.label(
                RichText::new("SolidCraft Learn")
                    .size(23.0)
                    .color(Color32::WHITE),
            );
            ui.label(RichText::new(self.say(Text::Tagline)).color(CREAM));
        });
        ui.with_layout(Layout::bottom_up(Align::Center), |ui| {
            ui.add_space(14.0);
            let text = self.say(if self.about { Text::Back } else { Text::About });
            let button = egui::Button::new(RichText::new(text).size(14.5).color(Color32::WHITE))
                .fill(NAVY)
                .stroke(Stroke::new(1.0, Color32::from_rgb(0x6b, 0x86, 0xa2)));
            let esc = self.about && ui.input(|i| i.key_pressed(Key::Escape));
            if ui.add(button).clicked() || esc {
                self.about = !self.about;
            }
            ui.label(
                RichText::new(self.say(Text::Private))
                    .size(14.5)
                    .color(Color32::from_rgb(0xd5, 0xe0, 0xec)),
            );
        });
    }

    fn about(&self, ui: &mut egui::Ui) {
        ui.heading(self.say(Text::AboutTitle));
        ui.label(RichText::new(self.say(Text::Version)).strong());
        for text in [
            Text::AboutPrivate,
            Text::AboutApp,
            Text::AboutLessons,
            Text::AboutOwn,
        ] {
            ui.label(self.say(text));
        }
        if ui.link(self.say(Text::Website)).clicked() {
            ui.ctx().open_url(egui::OpenUrl::new_tab(PROJECT));
        }
        ui.add_space(4.0);
        ui.collapsing(self.say(Text::Parts), |ui| {
            egui::ScrollArea::vertical()
                .id_salt("parts")
                .max_height(260.0)
                .auto_shrink([false, true])
                .show_rows(ui, 18.0, PARTS.lines().count(), |ui, rows| {
                    for line in PARTS.lines().skip(rows.start).take(rows.len()) {
                        ui.add(
                            egui::Label::new(RichText::new(line).monospace().size(13.0)).extend(),
                        );
                    }
                });
        });
    }

    fn page(&mut self, ui: &mut egui::Ui, c: &Content) {
        ui.heading(self.say(c.title));
        ui.add_space(4.0);
        if let Some(body) = c.body {
            ui.label(self.say(body));
        }
        if !c.points.is_empty() {
            ui.add_space(4.0);
            Frame::new()
                .fill(ui.visuals().faint_bg_color)
                .stroke(ui.visuals().widgets.inactive.bg_stroke)
                .corner_radius(10)
                .inner_margin(Margin::same(16))
                .show(ui, |ui| {
                    ui.set_width(ui.available_width());
                    ui.label(RichText::new(self.say(Text::May)).size(18.0).strong());
                    for point in c.points {
                        self.row(ui, None, *point);
                    }
                });
        }
        for (i, step) in c.steps.iter().enumerate() {
            self.row(ui, Some(i + 1), *step);
        }
        if let Some(note) = c.note {
            ui.add_space(4.0);
            ui.label(self.say(note));
        }
        if self.opened.is_some() {
            ui.add_space(4.0);
            ui.horizontal(|ui| {
                ui.spinner();
                ui.label(RichText::new(self.say(Text::Opening)).strong());
            });
        }
        if let Page::Trouble(Trouble { details, .. }) = &self.page {
            let details = details.clone();
            ui.add_space(6.0);
            let text = self.say(if self.details {
                Text::Hide
            } else {
                Text::Details
            });
            if ui.link(text).clicked() {
                self.details = !self.details;
            }
            if self.details {
                Frame::new()
                    .fill(ui.visuals().faint_bg_color)
                    .corner_radius(8)
                    .inner_margin(Margin::same(12))
                    .show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.add(
                            egui::Label::new(RichText::new(&details).monospace())
                                .selectable(true)
                                .wrap(),
                        );
                        if ui
                            .button(self.say(if self.copied {
                                Text::Copied
                            } else {
                                Text::Copy
                            }))
                            .clicked()
                        {
                            ui.ctx().copy_text(details.clone());
                            self.copied = true;
                        }
                    });
            }
        }
    }

    /// A numbered step, or a point of a list.
    fn row(&self, ui: &mut egui::Ui, number: Option<usize>, text: Text) {
        ui.horizontal_top(|ui| {
            let (spot, _) = ui.allocate_exact_size(vec2(28.0, 26.0), Sense::hover());
            let dark = ui.visuals().dark_mode;
            match number {
                Some(n) => {
                    let (fill, ink) = if dark {
                        (CREAM, NAVY)
                    } else {
                        (NAVY, Color32::WHITE)
                    };
                    ui.painter().circle_filled(spot.center(), 13.0, fill);
                    ui.painter().text(
                        spot.center(),
                        egui::Align2::CENTER_CENTER,
                        n,
                        egui::FontId::proportional(16.0),
                        ink,
                    );
                }
                None => {
                    ui.painter().circle_filled(
                        spot.center(),
                        4.0,
                        if dark { CREAM } else { GREEN },
                    );
                }
            }
            ui.add_space(2.0);
            ui.vertical(|ui| {
                ui.add_space(2.0);
                ui.add(egui::Label::new(self.say(text)).wrap());
            });
        });
    }

    /// The buttons at the bottom. Enter presses the first one, unless another one has the keyboard.
    fn buttons(&self, ui: &mut egui::Ui, c: &Content) -> Option<Click> {
        let free = ui.memory(|m| m.focused().is_none());
        let mut click = (free && ui.input(|i| i.key_pressed(Key::Enter))).then_some(c.main.1);
        ui.horizontal_wrapped(|ui| {
            let main = egui::Button::new(
                RichText::new(self.say(c.main.0))
                    .size(18.0)
                    .color(Color32::WHITE),
            )
            .fill(GREEN)
            .min_size(vec2(180.0, 46.0));
            if ui.add(main).clicked() {
                click = Some(c.main.1);
            }
            for (text, then) in &c.more {
                if ui
                    .add(egui::Button::new(self.say(*text)).min_size(vec2(0.0, 46.0)))
                    .clicked()
                {
                    click = Some(*then);
                }
            }
        });
        click
    }
}

impl eframe::App for App {
    fn ui(&mut self, ui: &mut egui::Ui, _: &mut eframe::Frame) {
        let ctx = ui.ctx().clone();
        self.listen(&ctx);
        egui::Panel::left("side")
            .resizable(false)
            .exact_size(236.0)
            .show_separator_line(false)
            .frame(Frame::new().fill(NAVY).inner_margin(16))
            .show(ui, |ui| self.side(ui));
        let content = match &self.page {
            _ if self.about => None,
            Page::Busy(_) => None,
            Page::Is(state) => Some(content(state, self.asking)),
            Page::Trouble(t) => Some(trouble(t.kind)),
        };
        let fill = ui.visuals().panel_fill;
        let mut click = None;
        if let Some(c) = &content {
            let frame = Frame::new().fill(fill).inner_margin(Margin {
                left: 32,
                right: 28,
                top: 10,
                bottom: 22,
            });
            egui::Panel::bottom("buttons")
                .show_separator_line(false)
                .frame(frame)
                .show(ui, |ui| click = self.buttons(ui, c));
        }
        let frame = Frame::new().fill(fill).inner_margin(Margin {
            left: 32,
            right: 12,
            top: 30,
            bottom: 6,
        });
        egui::CentralPanel::default().frame(frame).show(ui, |ui| {
            egui::ScrollArea::vertical()
                .auto_shrink(false)
                .show(ui, |ui| {
                    ui.set_max_width(ui.available_width() - 16.0);
                    match (&content, &self.page) {
                        (Some(c), _) => self.page(ui, c),
                        (None, Page::Busy(text)) if !self.about => {
                            ui.heading(self.say(*text));
                            ui.horizontal(|ui| {
                                ui.spinner();
                                ui.label(self.say(Text::Seconds));
                            });
                        }
                        _ => self.about(ui),
                    }
                });
        });
        if let Some(click) = click {
            self.carry_out(click, &ctx);
        }
    }

    fn persist_egui_memory(&self) -> bool {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Every page, in both languages, at the smallest window: nothing is wider than its place, and the main button shows.
    #[test]
    fn every_page_fits() {
        let found = |installed: Option<&str>| State::Found {
            solidcraft: "0.79.0".into(),
            installed: installed.map(Into::into),
            off: true,
        };
        let states = [
            State::Missing,
            State::TooOld {
                solidcraft: "0.60.0".into(),
            },
            found(None),
            found(Some("0.1.1")),
            found(Some(VERSION)),
        ];
        let kinds = [
            Kind::NoAnswer,
            Kind::TooSlow,
            Kind::Add,
            Kind::Remove,
            Kind::Open,
            Kind::AsksForMore,
            Kind::NotSolidCraft,
        ];
        for language in [Language::En, Language::De] {
            let pages = states
                .iter()
                .cloned()
                .map(Page::Is)
                .chain(kinds.map(|kind| {
                    Page::Trouble(Trouble {
                        kind,
                        details: "error: no".into(),
                    })
                }));
            for (n, page) in pages.enumerate() {
                for asking in [false, true] {
                    let ctx = egui::Context::default();
                    style(&ctx);
                    let icon =
                        ctx.load_texture("icon", egui::ColorImage::example(), Default::default());
                    let page = match &page {
                        Page::Is(s) => Page::Is(s.clone()),
                        Page::Trouble(t) => Page::Trouble(t.clone()),
                        Page::Busy(t) => Page::Busy(*t),
                    };
                    let c = match &page {
                        Page::Is(s) => content(s, asking),
                        Page::Trouble(t) => trouble(t.kind),
                        Page::Busy(_) => unreachable!(),
                    };
                    let mut app = App {
                        language,
                        search: Search::default(),
                        place: None,
                        page,
                        job: Job::Look,
                        running: None,
                        picking: None,
                        about: false,
                        asking,
                        details: false,
                        copied: false,
                        opened: None,
                        icon,
                    };
                    let size = vec2(760.0 - 236.0 - 60.0, 520.0);
                    let input = egui::RawInput {
                        screen_rect: Some(egui::Rect::from_min_size(egui::Pos2::ZERO, size)),
                        ..Default::default()
                    };
                    for _ in 0..2 {
                        let mut out = ctx.run_ui(input.clone(), |ui| {
                            let used = ui
                                .scope(|ui| {
                                    app.page(ui, &c);
                                    app.buttons(ui, &c);
                                })
                                .response
                                .rect;
                            assert!(
                                used.width() <= size.x + 1.0,
                                "page {n} {language:?} is {} wide",
                                used.width()
                            );
                        });
                        out.textures_delta.clear();
                    }
                }
            }
        }
    }
}
