//! Every sentence of the app, in English and German. The buttons of SolidCraft are named as it shows them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Language {
    En,
    De,
}

macro_rules! texts {
    ($($name:ident: $en:literal, $de:literal;)*) => {
        #[derive(Clone, Copy, Debug, PartialEq)]
        pub enum Text { $($name),* }
        impl Text {
            #[cfg(test)]
            pub const ALL: &[Text] = &[$(Text::$name),*];
            pub fn of(self, language: Language) -> &'static str {
                match (self, language) { $((Text::$name, Language::En) => $en, (Text::$name, Language::De) => $de),* }
            }
        }
    };
}

texts! {
    Tagline: "Learn to design 3D parts, step by step", "Lerne Schritt für Schritt, 3D-Teile zu entwerfen";
    Private: "This app sends nothing.", "Diese App sendet nichts.";
    About: "About", "Über";
    Back: "Back", "Zurück";

    Looking: "Looking for SolidCraft…", "SolidCraft wird gesucht …";
    Adding: "Adding the lessons…", "Die Lektionen werden hinzugefügt …";
    Updating: "Updating the lessons…", "Die Lektionen werden aktualisiert …";
    Removing: "Removing the lessons…", "Die Lektionen werden entfernt …";
    Seconds: "This takes a few seconds.", "Das dauert ein paar Sekunden.";

    MissingTitle: "First, get SolidCraft", "Hol dir zuerst SolidCraft";
    MissingBody: "The lessons run inside SolidCraft, a free app for designing 3D parts. We didn't find it on this computer.",
        "Die Lektionen laufen in SolidCraft, einer kostenlosen App zum Entwerfen von 3D-Teilen. Wir haben es auf diesem Computer nicht gefunden.";
    Missing1: "Click Get SolidCraft. Its download page opens in your browser.", "Klicke auf SolidCraft holen. Die Download-Seite öffnet sich in deinem Browser.";
    Missing2: "Download SolidCraft and install it.", "Lade SolidCraft herunter und installiere es.";
    Missing3: "Come back here and click Look again.", "Komm hierher zurück und klicke auf Noch einmal suchen.";
    MissingLinux: "Is SolidCraft an AppImage on your computer? Open it once, then click Look again.",
        "Ist SolidCraft bei dir ein AppImage? Öffne es einmal und klicke dann auf Noch einmal suchen.";
    Get: "Get SolidCraft", "SolidCraft holen";
    LookAgain: "Look again", "Noch einmal suchen";
    Choose: "Choose where it is…", "Auswählen, wo es ist …";

    OldTitle: "SolidCraft needs an update", "SolidCraft braucht ein Update";
    OldBody: "You have SolidCraft {have}. The lessons need {need} or newer. Your designs stay as they are.",
        "Du hast SolidCraft {have}. Die Lektionen brauchen {need} oder neuer. Deine Entwürfe bleiben, wie sie sind.";
    Old1: "Click Get the new SolidCraft. Its download page opens in your browser.", "Klicke auf Neues SolidCraft holen. Die Download-Seite öffnet sich in deinem Browser.";
    Old2: "Install it over the old one.", "Installiere es über das alte.";
    GetNew: "Get the new SolidCraft", "Neues SolidCraft holen";

    OfferTitle: "Add the lessons to SolidCraft", "Füge die Lektionen zu SolidCraft hinzu";
    OfferBody: "A free course for your first 3D parts. Each step is shown to you, or you do it yourself and the lesson checks it. The lessons are in English.",
        "Ein kostenloser Kurs für deine ersten 3D-Teile. Jeder Schritt wird dir gezeigt, oder du machst ihn selbst und die Lektion prüft ihn. Die Lektionen sind auf Englisch.";
    UpdateTitle: "Update the lessons", "Aktualisiere die Lektionen";
    UpdateBody: "You have lessons {have}. This brings {new}. Your progress stays.", "Du hast die Lektionen {have}. Jetzt kommt {new}. Dein Fortschritt bleibt.";
    May: "What the lessons may do", "Was die Lektionen dürfen";
    May1: "They draw in the design that is open in SolidCraft.", "Sie zeichnen in dem Entwurf, der in SolidCraft offen ist.";
    May2: "They remember which step you are on.", "Sie merken sich, bei welchem Schritt du bist.";
    May3: "They can't read or save files on your computer.", "Sie können auf deinem Computer keine Dateien lesen oder speichern.";
    May4: "They send nothing. Your name, progress, and designs stay here.", "Sie senden nichts. Dein Name, dein Fortschritt und deine Entwürfe bleiben hier.";
    Add: "Add the lessons", "Lektionen hinzufügen";
    Update: "Update the lessons", "Lektionen aktualisieren";

    ReadyTitle: "The lessons are in SolidCraft", "Die Lektionen sind in SolidCraft";
    Ready1: "Click Open SolidCraft. If it is open already, close it first.", "Klicke auf SolidCraft öffnen. Falls es schon offen ist, schließe es vorher.";
    Ready2: "In SolidCraft, click New design.", "Klicke in SolidCraft auf Neuer Entwurf.";
    Ready3: "Find the lessons in the box on the left side of the window.", "Die Lektionen sind in dem Kasten links im Fenster.";
    Ready4: "Press Start / Next, and do what it says. The box is empty until then.", "Drücke Start / Next und mach, was dort steht. Bis dahin ist der Kasten leer.";
    Off: "The lessons are turned off in SolidCraft right now. Click the gear there, then Plugins, and turn them on.",
        "Die Lektionen sind in SolidCraft gerade ausgeschaltet. Klicke dort auf das Zahnrad, dann auf Erweiterungen, und schalte sie ein.";
    Open: "Open SolidCraft", "SolidCraft öffnen";
    Opening: "SolidCraft is opening. This can take a moment.", "SolidCraft öffnet sich. Das kann einen Moment dauern.";
    Remove: "Remove the lessons", "Lektionen entfernen";
    RemoveTitle: "Remove the lessons from SolidCraft?", "Lektionen aus SolidCraft entfernen?";
    RemoveBody: "Your progress and your designs are kept. When you add the lessons again, you go on where you were.",
        "Dein Fortschritt und deine Entwürfe bleiben. Wenn du die Lektionen wieder hinzufügst, machst du dort weiter, wo du warst.";
    Keep: "Keep the lessons", "Lektionen behalten";

    NoAnswerTitle: "SolidCraft didn't answer", "SolidCraft hat nicht geantwortet";
    NoAnswerBody: "We found SolidCraft, but couldn't ask it which lessons it has. Open SolidCraft once, close it, and click Try again. If that doesn't help, install it again from its download page.",
        "Wir haben SolidCraft gefunden, konnten es aber nicht fragen, welche Lektionen es hat. Öffne SolidCraft einmal, schließe es und klicke auf Erneut versuchen. Wenn das nicht hilft, installiere es von der Download-Seite neu.";
    SlowTitle: "SolidCraft took too long", "SolidCraft hat zu lange gebraucht";
    SlowBody: "SolidCraft didn't finish within a minute, so we stopped waiting. Close other big programs and click Try again.",
        "SolidCraft war nach einer Minute nicht fertig, deshalb haben wir nicht länger gewartet. Schließe andere große Programme und klicke auf Erneut versuchen.";
    AddTitle: "The lessons weren't added", "Die Lektionen wurden nicht hinzugefügt";
    AddBody: "SolidCraft couldn't save the lessons. Your designs and your progress are not affected. Close SolidCraft if it is open, and click Try again.",
        "SolidCraft konnte die Lektionen nicht speichern. Deine Entwürfe und dein Fortschritt sind nicht betroffen. Schließe SolidCraft, falls es offen ist, und klicke auf Erneut versuchen.";
    RemoveFailedTitle: "The lessons are still in SolidCraft", "Die Lektionen sind noch in SolidCraft";
    RemoveFailedBody: "SolidCraft couldn't remove them. Close SolidCraft if it is open, and click Try again.",
        "SolidCraft konnte sie nicht entfernen. Schließe SolidCraft, falls es offen ist, und klicke auf Erneut versuchen.";
    OpenFailedTitle: "SolidCraft didn't open", "SolidCraft ließ sich nicht öffnen";
    OpenFailedBody: "The lessons are in SolidCraft, but we couldn't start it. Look for SolidCraft where your other apps are, and open it there.",
        "Die Lektionen sind in SolidCraft, aber wir konnten es nicht starten. Such SolidCraft dort, wo deine anderen Apps sind, und öffne es da.";
    MoreTitle: "This package isn't what it should be", "Dieses Paket ist nicht, was es sein sollte";
    MoreBody: "It asks for more than we listed, so we didn't add it. Download SolidCraft Learn again.",
        "Es verlangt mehr, als wir aufgezählt haben, deshalb haben wir es nicht hinzugefügt. Lade SolidCraft Learn neu herunter.";
    WrongTitle: "That isn't SolidCraft", "Das ist nicht SolidCraft";
    WrongBody: "Choose the SolidCraft app itself. If you don't know where it is, get it from its download page and install it again.",
        "Wähle die App SolidCraft selbst aus. Wenn du nicht weißt, wo sie ist, hol sie dir von der Download-Seite und installiere sie neu.";
    Again: "Try again", "Erneut versuchen";
    Download: "Download again", "Neu herunterladen";
    Details: "Show details", "Details zeigen";
    Hide: "Hide details", "Details ausblenden";
    Copy: "Copy", "Kopieren";
    Copied: "Copied", "Kopiert";

    AboutTitle: "About SolidCraft Learn", "Über SolidCraft Learn";
    Version: "Version {new}", "Version {new}";
    AboutApp: "The app is free and open source, under the MIT license.", "Die App ist kostenlos und quelloffen, unter der MIT-Lizenz.";
    AboutLessons: "The lessons are free to share and change, under the license CC BY 4.0. Made by the SolidCraft Learn contributors.",
        "Die Lektionen darfst du weitergeben und ändern, unter der Lizenz CC BY 4.0. Gemacht von den Mitwirkenden von SolidCraft Learn.";
    AboutPrivate: "This app sends nothing and downloads nothing. The lessons send nothing either. SolidCraft itself asks GitHub whether there are new lessons, and sends only the name of our project.",
        "Diese App sendet nichts und lädt nichts herunter. Auch die Lektionen senden nichts. SolidCraft selbst fragt bei GitHub, ob es neue Lektionen gibt, und sendet dabei nur den Namen unseres Projekts.";
    AboutOwn: "SolidCraft is made by Tangency Labs. SolidCraft Learn is a separate project.", "SolidCraft kommt von Tangency Labs. SolidCraft Learn ist ein eigenes Projekt.";
    Website: "Open the project page", "Projektseite öffnen";
    Parts: "Licenses of the parts we use", "Lizenzen der verwendeten Teile";
}

/// Fills in the numbers.
pub fn fill(text: &str, pairs: &[(&str, &str)]) -> String {
    pairs.iter().fold(text.to_string(), |t, (name, value)| {
        t.replace(&format!("{{{name}}}"), value)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn both_languages_are_complete() {
        for text in Text::ALL {
            let (en, de) = (text.of(Language::En), text.of(Language::De));
            assert!(!en.is_empty() && !de.is_empty(), "{text:?}");
            assert!(
                en != de || *text == Text::Version,
                "{text:?} isn't translated"
            );
            for mark in ["{have}", "{need}", "{new}"] {
                assert_eq!(en.contains(mark), de.contains(mark), "{text:?} {mark}");
            }
            for both in [en, de] {
                assert!(!both.contains(['—', '–']), "{text:?}");
            }
        }
    }

    #[test]
    fn a_button_is_named_as_it_is_written() {
        use Text::*;
        let pairs = [
            (Missing1, Get),
            (Missing3, LookAgain),
            (MissingLinux, LookAgain),
            (Old1, GetNew),
            (Ready1, Open),
            (NoAnswerBody, Again),
        ];
        for (text, button) in pairs.into_iter().chain([
            (SlowBody, Again),
            (AddBody, Again),
            (RemoveFailedBody, Again),
        ]) {
            for language in [Language::En, Language::De] {
                assert!(
                    text.of(language).contains(button.of(language)),
                    "{text:?} {language:?}"
                );
            }
        }
    }
}
