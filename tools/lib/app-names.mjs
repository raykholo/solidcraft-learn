// Finds the names a lesson uses (tabs, buttons, boxes, choices) and compares them with the names the
// app has, which are in content/app-names.json. It reads a step from top to bottom as a learner would:
// it remembers the open tab, the open menu, the open dialog and what was chosen in it so far. So it can
// tell that a field exists but doesn't show yet, or that a button is on another tab.
//
// The lessons are plain sentences in a few patterns ("Set A to B", "Click A, then B", "Click the A box",
// "A is on the B tab"). What fits no pattern is not guessed at: a name nobody knows is listed under "look".

/** How sure a finding is. "sure": the app has no such name there. "likely": depends on the state the
 *  tool works out by itself. "look": a name it can't place. */
export const LEVELS = ["sure", "likely", "look"];

const CLOSERS = ["OK", "Done", "Finish", "Close", "Apply", "Save"];
const SKIP = new Set([
  // keys and machines
  "Esc", "Enter", "Shift", "Ctrl", "Cmd", "Alt", "Option", "Home", "Back", "Next", "Space", "Mac", "Windows",
  // the program, and words that are written with a capital anyway
  "SolidCraft", "CAD", "PDF", "STEP", "STL", "PNG", "DXF", "I", "Learn", "Check", "Welcome",
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
]);

/** One spelling for comparing: "Move / Copy" is "Move/Copy", "New rule…" is "New rule", a minus is "-". */
export const norm = (s) => String(s)
  .replace(/[−–]/g, "-").replace(/\s*\/\s*/g, "/").replace(/(…|\.\.\.)$/, "").replace(/\s+/g, " ").trim();
/** "Holes (optional)" may be called "Holes". "Tangent (G1)" may be called "Tangent". */
const bare = (s) => norm(s).replace(/\s*\([^)]*\)$/, "");
export const same = (a, b) => {
  const [x, y] = [norm(a).toLowerCase(), norm(b).toLowerCase()];
  return x === y || x === bare(b).toLowerCase() || bare(a).toLowerCase() === y;
};

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** The most similar name of a list, or nothing when none is close. */
export function closest(word, list) {
  const w = norm(word).toLowerCase();
  let best, least = Infinity;
  for (const x of new Set(list)) {
    const n = bare(x).toLowerCase();
    const inside = w.length > 3 && n.length > 3 && (n.includes(w) || w.includes(n));
    const d = inside ? 0.5 : distance(w, n) / Math.max(w.length, n.length);
    if (d < least) [best, least] = [x, d];
  }
  return least <= 0.5 ? best : undefined;
}

/** content/app-names.json with the lookups the checks need. */
export class Names {
  constructor(data) {
    this.data = data;
    this.places = new Map();
    for (const tab of data.tabs) for (const group of tab.groups) for (const id of group.menu) {
      if (!this.places.has(id)) this.places.set(id, []);
      // An icon in the toolbar has no words under it: its full name shows when the mouse rests on it.
      this.places.get(id).push({ tab, group, button: group.buttons.includes(id), icon: Boolean(group.icons?.includes(id)) });
    }
    this.fieldLabels = new Set();
    this.choices = new Set();
    for (const d of Object.values(data.dialogs)) for (const f of d.fields) {
      this.fieldLabels.add(f.label).add(bare(f.label));
      for (const c of f.choices ?? []) this.choices.add(c).add(bare(c));
    }
    this.other = new Set(data.elsewhere.flatMap((e) => e.labels));
    for (const w of Object.values(data.windows)) [w.name, ...w.labels].forEach((l) => this.other.add(l));
    this.all = new Set([...this.fieldLabels, ...this.choices, ...this.other, ...CLOSERS]);
    for (const c of Object.values(data.commands)) this.labels(c).forEach((l) => this.all.add(l));
    for (const t of data.tabs) {
      this.all.add(t.name);
      for (const g of t.groups) for (const n of [g.name, ...Object.keys(g.headings ?? {}), ...Object.keys(g.submenus ?? {})]) this.all.add(n);
    }
    for (const d of Object.values(data.dialogs)) for (const n of [d.dialog, ...d.fields.map((f) => f.section).filter(Boolean)]) this.all.add(n);
    this.known = new Map([...this.all].map((n) => [norm(n), n]));
    this.byLength = [...this.known.keys()].sort((a, b) => b.length - a.length);
    this.sorted = new Map();
  }

  labels = (command) => [command.name, command.button].filter(Boolean);
  command = (id) => this.data.commands[id];
  /** What a button is called: its short name where it has one. */
  buttonName = (id) => this.command(id)?.button ?? this.command(id)?.name ?? id;
  /** The dialog a command opens. */
  dialog(id) {
    const { dialogs, same_as = {} } = this.data;
    const key = dialogs[id] ? id : same_as[id];
    return dialogs[key] && { id: key, ...dialogs[key] };
  }
  window(id) {
    const { windows, same_as = {} } = this.data;
    return windows[id] ?? windows[same_as[id]];
  }
  commandsNamed(name) {
    return Object.entries(this.data.commands).filter(([, c]) => this.labels(c).some((l) => same(l, name))).map(([id]) => id);
  }
  /** The tabs with this name. "Annotate" is one of the drawing's tabs, too. */
  tabsNamed(name, drawing) {
    const all = this.data.tabs.filter((t) => same(t.name, name));
    const here = all.filter((t) => (t.shown === "in a drawing") === Boolean(drawing));
    return here.length ? here : all;
  }
  /** The longest known name at the start of `text`, as it is written there. */
  nameAt(text, among) {
    if (among && !this.sorted.has(among)) this.sorted.set(among, [...among].map(norm).sort((a, b) => b.length - a.length));
    const list = among ? this.sorted.get(among) : this.byLength;
    const t = norm(text);
    const found = list.find((n) => n && t.startsWith(n) && !/^[\p{L}\d]/u.test(t.slice(n.length)));
    if (!found) return undefined;
    // norm() may have taken blanks out: count along the original text.
    for (let end = found.length; end <= text.length; end++) if (norm(text.slice(0, end)) === found && !/\s$/.test(text.slice(0, end))) return text.slice(0, end);
    return undefined;
  }
}

/** A run of words with capitals: "Center to Center Slot", "Direction 2", "2-Point Rectangle". */
const RUN = /^(?:\d-)?\p{Lu}[\p{L}\d/&'’Ø.-]*(?:(?: (?:to|by|from|of|on|and|at) (?=\p{Lu}))?(?: ?(?:\p{Lu}[\p{L}\d/&'’Ø.-]*|\d+(?![\d.]*\s?mm)))?)*/u;
/** Without the end of the sentence, and "Compact" for "Compact's". */
const strip = (s) => s.replace(/[.,:;!?]+$/, "").replace(/['’]s$/, "");
/** The name at the start of `text`: a known one, or else the run of words with capitals. */
function take(names, text, among) {
  const known = (among && names.nameAt(text, among)) || names.nameAt(text);
  const run = strip(text.match(RUN)?.[0] ?? "");
  if (known && (!run || known.length >= run.length || !run.startsWith(known))) return known;
  // "Direction to Y", "Hole and Fillet": the known part is the name. "Direction Finder" is a name of its own.
  if (known && /^ (?:to|by|from|of|on|and|at|\p{Lu}|-?\d)/u.test(run.slice(known.length)) && (among || !/^ \p{Lu}/u.test(run.slice(known.length)))) return known;
  return run || undefined;
}
/** A run nobody knows may reach into the rest of the sentence: "Girth to Large" is about "Girth". */
const cut = (names, name, at) => (name && !names.known.has(norm(name)) ? name.split(at)[0] : name);
const AFTER_FIELD = / (?:to|and) /, AFTER_NAME = / and /;

/** A paragraph as sentences, without the dot. */
export const sentences = (text) => String(text ?? "")
  .split(/(?<=[.!?:]["”)]?)\s+(?=["“(]?[\p{Lu}\d])/u).map((s) => s.trim()).filter(Boolean);

const NUMBER = /^[-−]?(?:\d|[a-z_]+ ?[/*+-])[^,]*?(?=,| and |[.!?]?$)/u;
/** What a field is set to or says, at the start of `tail`. */
const valueAt = (names, tail) => tail.match(NUMBER)?.[0] ?? (/^\p{Lu}/u.test(tail) ? cut(names, take(names, tail, names.choices), AFTER_FIELD) : undefined);

/** "A to 5 and B to 6", "A 5, B 6": the fields with their values. */
function settings(names, text, labels) {
  const out = [];
  let at = 0, waiting = [];
  while (at < text.length) {
    const gap = text.slice(at).match(/^(?:\s|,|and |then |or )+/)?.[0].length ?? 0;
    const rest = text.slice(at + gap);
    let field = /^\p{Lu}/u.test(rest) && cut(names, take(names, rest, labels), AFTER_FIELD);
    if (!field) {
      // "15 mm from the left end, 10 from the front, Diameter 6": go on after the comma. A verb ends it.
      const next = rest.search(/, (?=\p{Lu})/u);
      if (next < 0 || /\b(?:click|press|type|choose|tick|open|turn)\b/.test(rest.slice(0, next))) break;
      at += gap + next + 1;
      continue;
    }
    // "Distance 3 to 5" asks for a third distance, also where the app has only two. "Girth 5" is Girth with a 5.
    field += rest.slice(field.length).match(/^ \d+(?= to )/)?.[0] ?? "";
    // "..., Z -4, then OK": the button, and nothing to set.
    if (CLOSERS.includes(field)) break;
    if (!names.known.has(norm(field)) && !/^ to /.test(rest.slice(field.length))) field = field.replace(/ -?\d+$/, "");
    at += gap + field.length;
    waiting.push(field);
    const link = text.slice(at).match(/^ to (?:be )?|^ (?=[-−\d\p{Lu}])/u);
    if (!link) {
      if (/^(?:,| and) (?=\p{Lu})/u.test(text.slice(at))) continue;
      break;
    }
    at += link[0].length;
    const tail = text.slice(at);
    const value = valueAt(names, tail) ?? tail.match(/^[^,.]*?(?=,| and |[.]?$)/)?.[0] ?? "";
    at += value.length;
    // "Small pivot and Gear 2 to ...": the rest of a name the learner made up.
    at += text.slice(at).match(/^(?: \p{Ll}[\p{L}\d]*)*?(?=,| and \p{Lu}|[.]?$)/u)?.[0].length ?? 0;
    for (const f of waiting) out.push({ kind: "set", name: f, value: strip(value) });
    waiting = [];
    if (!/^(?:,| and)/.test(text.slice(at))) break;
  }
  for (const f of waiting) out.push({ kind: "field", name: f });
  return out;
}

/**
 * What a sentence says to do or claims, in its order. Kinds: tab, click, field, in, set, says, open, on, off, close, enter,
 * where (a claim: this name is on that tab, in that group, next to that button).
 */
export function acts(names, sentence, labels = names.fieldLabels) {
  const out = [], s = sentence;
  const put = (index, act) => out.push({ index, ...act });
  const each = (re, f) => { for (const m of s.matchAll(re)) f(m, m.index + m[0].length); };
  const nameFrom = (i, among) => cut(names, take(names, s.slice(i), among), among ? AFTER_FIELD : AFTER_NAME);
  const field = (m, i) => { const name = nameFrom(i, labels); if (name && !SKIP.has(name)) put(m.index, { kind: "field", name }); };

  const claim = whereClaim(names, s);
  if (claim) return [{ index: 0, ...claim }];

  each(/\b(?:the|of the) (?=\p{Lu})/gu, (m, i) => {
    const name = nameFrom(i);
    if (!name) return;
    const after = s.slice(i + name.length);
    if (/^ tab\b/.test(after)) put(m.index, { kind: "tab", name });
    else if (/^ (?:box|list|row)\b/.test(after) && !same(name, "Browser")) {
      // "In its Hole box" and "Scroll down in the Hole box" mean the whole dialog.
      put(m.index, { kind: /\b(?:in|open|see) the $/i.test(s.slice(0, i)) ? "in" : "field", name });
    }
  });
  each(/\b(?:box|list|boxes) (?:called|marked|beside|under) (?=\p{Lu})/gu, field);
  each(/\bbutton beside (?=\p{Lu})/gu, field);
  // "Type 10 for Distance", "For Position, click the rim", "Check that Width and Height say 40"
  each(/\b[Tt]ype (?:(?!\b(?:click|press|set|choose)\b)[^,])*? (?:for|in) (?=\p{Lu})/gu, field);
  each(/^For (?=\p{Lu})/gu, field);
  each(/\b[Cc]heck that (?=\p{Lu})/gu, field);
  each(/\b(?:[Ss]et|[Cc]hange) (?=[\p{Lu}\d])/gu, (m, i) => settings(names, s.slice(i), labels).forEach((a, n) => put(m.index + n / 100, a)));
  each(/\b(?:[Tt]ick|[Tt]urn on|[Uu]ntick|[Tt]urn off|[Cc]lear|[Tt]urn) (?=\p{Lu})/gu, (m, i) => {
    const name = nameFrom(i, labels);
    if (!name) return;
    const off = /untick|off|clear/i.test(m[0]) || /^ off\b/.test(s.slice(i + name.length));
    put(m.index, { kind: off ? "off" : "on", name });
  });
  each(/\b(?:[Ll]eave|[Kk]eep) (?=\p{Lu})/gu, (m, i) => {
    const name = nameFrom(i, labels);
    if (!name) return;
    const after = s.slice(i + name.length).match(/^ (?:(?:at|on) )?(?=[-−\d\p{Lu}])/u);
    if (after) put(m.index, { kind: "says", name, value: valueAt(names, s.slice(i + name.length + after[0].length)) });
    else if (/^ (?:on|off|empty|alone|at|as)\b/.test(s.slice(i + name.length))) put(m.index, { kind: "field", name });
  });
  // "Operation should say New Body", "Hole Type stays Simple", "Angle says 360". Only for a field's name.
  each(/(?:^|(?<=[ (]))(?=\p{Lu})/gu, (m, i) => {
    const name = names.nameAt(s.slice(i), labels);
    if (!name) return;
    const says = s.slice(i + name.length).match(/^ (?:(?:must|should|still|may|now) )*(?:says?|stays?(?: at| on)?|reads?) (?=[-−\d\p{Lu}])/u);
    if (!says) return;
    put(i, { kind: "says", name, value: valueAt(names, s.slice(i + name.length + says[0].length)) });
  });
  const verb = /\b(?:[Cc]lick|[Cc]hoose|[Pp]ress|[Oo]pen|[Tt]ake|[Cc]heck|then|or)(?:,)? (?:on )?(?:the (?:word |(?:small )?arrow (?:under|beside) (?:the word )?|small arrow beside ))?(?=[\p{Lu}\d])/gu;
  each(verb, (m, i) => {
    const lead = m[0].toLowerCase();
    // "check Direction, Y and Operation" is about fields.
    if (lead.startsWith("check ")) return void s.slice(i).split(/, | and /).forEach((part, n) => {
      const name = names.nameAt(part, labels);
      if (name) put(m.index + n / 100, { kind: "field", name });
    });
    const name = nameFrom(i);
    if (!name || /^\d+$/.test(name)) return;
    const after = s.slice(i + name.length);
    if (/^ (?:tab|box|list|row)\b/.test(after) && !/^(?:open|choose)/.test(lead)) return;
    // Only keys are pressed: "press Enter", "press Tab", and the end of "Press Pull".
    if (lead.startsWith("press")) return void (name === "Enter" && put(m.index, { kind: "enter" }));
    if (/^(?:or|then),? /.test(lead) && !CLOSERS.includes(name) && !/\b(?:click|choose|open|press|take)\b/i.test(s.slice(0, m.index))) return;
    // "Click OK or Done": either will do, as the button has two names.
    const other = after.match(/^ or (\p{Lu}\p{L}+)/u)?.[1];
    if (CLOSERS.includes(name)) put(m.index, { kind: "close", name, ...(CLOSERS.includes(other) && { other }) });
    else put(m.index, { kind: /arrow|the word/.test(lead) || lead.startsWith("open") ? "open" : "click", name, chosen: lead.startsWith("choose"), tree: /^ (?:in the (?:Browser|list)|under)\b/.test(after) });
  });
  // The end of a short task: "..., Name Large pivot, OK."
  each(/, (?=(?:OK|Done)[.]?$)/g, (m, i) => put(m.index, { kind: "close", name: s.slice(i).replace(".", "") }));
  return out.sort((a, b) => a.index - b.index);
}

/** Words that start a sentence and name nothing. */
const PRONOUN = /^(?:The|It|This|That|These|Those|Each|Every|Everything|Both|One|Two|All|Nothing|Your|You|We|There|Here|An?|If|What)\b/;

/** "Extrude is on the Model tab, next to Revolve", "Create is the word with a small arrow on the Model tab". */
function whereClaim(names, s) {
  const m = s.match(/^(?:The )?(?=\p{Lu})/u);
  const name = m && take(names, s.slice(m[0].length));
  if (!name || (!names.known.has(norm(name)) && PRONOUN.test(name))) return undefined;
  const rest = s.slice(m[0].length + name.length);
  if (!/^(?: tool)? is (?:(?:a|the) word|on|in|above|under|next to|near|right|far down)\b/.test(rest)) return undefined;
  const after = (re) => { const f = rest.match(re); return f && take(names, rest.slice(f.index + f[0].length)); };
  const all = [...rest.matchAll(/\b(?:the|its) (?=\p{Lu})/gu)].map((f) => take(names, rest.slice(f.index + f[0].length))).filter(Boolean);
  const tabs = all.filter((n) => rest.includes(`${n} tab`));
  const group = all.find((n) => rest.includes(`${n} group`)) ?? after(/\bgroup (?:called )?(?=\p{Lu})/u) ?? after(/\babove the word (?=\p{Lu})/u);
  const beside = after(/\bnext to (?=\p{Lu})/u);
  const under = after(/\bunder (?=\p{Lu})/u);
  return tabs.length || group || beside || under ? { kind: "where", name, tabs, group, beside, under } : undefined;
}

const main = (demo) => {
  const ids = (demo ?? []).filter((d) => d.command).map((d) => d.command);
  return ids.filter((c) => !c.startsWith("sketch.") && !c.startsWith("view.")).at(0) ?? ids[0];
};

// Commands that add an icon to History, and commands that surely don't. What any other one does isn't known here.
const MAKES = /^(?:sketch\.create|(?:solid|surface|plastic|construct|frame)\.|sheet\.(?!manage_rules|export))/;
const PASSES = /^(?:sketch|view|parameters|config|inspect|document|timeline\.(?:edit|redefine))\b/;
/** The command whose old feature a step opens again. `past`: all commands before the step. */
function reopened(demo, past = []) {
  const again = (demo ?? []).find((d) => d.command === "timeline.redefine")?.params?.command;
  if (again) return again;
  const place = (demo ?? []).find((d) => d.command === "timeline.edit")?.params?.feature?.$feature;
  if (place === undefined || !past.every((c) => MAKES.test(c) || PASSES.test(c))) return undefined;
  const id = past.filter((c) => MAKES.test(c))[Number(place) - 1];
  return id?.startsWith("sketch.") ? undefined : id;
}
/** An old feature is opened by its icon: "Double-click the third icon in History". */
const ICON = /\bdouble-click\b.*\b(?:icon|History)\b/i;
/** A hint that gives the whole way from the toolbar on. */
const WAY = /^(?:On|Click) the \p{Lu}[^.]*? tab, (?:then|click|open)\b/u;

/** The step as this group of learners gets it: a variant takes over the lines it has. */
const VARIANTS = ["touchpad", "on_axes", "on_cube"];
const variants = (step) => [["", step], ...VARIANTS.filter((v) => step[v] && typeof step[v] === "object").map((v) => [v, step[v]])];

/** The words a lesson brings itself: names the learner types, names in the demo, its own titles. */
function ownWords(lesson) {
  const own = new Set();
  const add = (s) => { for (const w of String(s).match(/[\p{L}\d]+/gu) ?? []) own.add(w.toLowerCase()); };
  // Only words with a capital are names. The others are the commands' own words ("direction", "join"), and a
  // field with such a name must still be looked up.
  const named = (s) => (s.match(/[\p{L}\d]+/gu) ?? []).filter((w) => /^\p{Lu}/u.test(w)).forEach(add);
  const strings = (x) => typeof x === "string" ? named(x) : x && typeof x === "object" && (Array.isArray(x) ? x : [...Object.keys(x), ...Object.values(x)]).forEach(strings);
  add(lesson.title);
  for (const a of lesson.setup?.actions ?? []) strings(a.params);
  for (const step of lesson.steps ?? []) {
    add(step.title);
    for (const d of step.demo ?? []) strings(d.params);
    strings(step.check);
    for (const [, v] of variants(step)) for (const line of v.do ?? []) for (const m of line.text.matchAll(/\b[Tt]ype (?=\p{Lu})/gu)) add(line.text.slice(m.index + m[0].length).match(RUN)?.[0] ?? "");
  }
  return own;
}

/** What the reader of a step knows: the open tabs, menu and dialog, and what was chosen. */
class State {
  constructor() { Object.assign(this, { tabs: new Set(["MODEL"]), back: undefined, sketch: false, drawing: false, menu: undefined, dialog: undefined, window: undefined, editing: false, pending: false, icon: false, last: undefined }); this.start(); }
  start() { this.values = {}; this.sections = new Set(); }
  copy() { return Object.assign(new State(), this, { tabs: new Set(this.tabs), values: { ...this.values }, sections: new Set(this.sections) }); }
  open(dialog, editing = false) { this.dialog = dialog; this.window = undefined; this.menu = undefined; this.editing = editing; this.start(); }
  shut() { if (this.dialog) this.last = { dialog: this.dialog, values: this.values, sections: this.sections, editing: this.editing }; this.dialog = undefined; this.window = undefined; this.editing = false; this.start(); }
  /** The dialog closed last, as it was: a hint still talks about it. */
  recall() { if (!this.dialog && this.last) Object.assign(this, this.last, { values: { ...this.last.values }, sections: new Set(this.last.sections) }); }
  show(keys) { this.tabs = new Set(keys); this.menu = undefined; }
  enterSketch() { if (this.sketch) return; this.sketch = true; this.back = this.tabs; this.show(["SKETCH"]); }
  leaveSketch() { if (!this.sketch) return; this.sketch = false; this.show(this.back ?? ["MODEL"]); }
}

const list = (a) => a.length > 1 ? `${a.slice(0, -1).join(", ")} or ${a.at(-1)}` : String(a[0] ?? "");
const quoted = (s) => `"${s}"`;
/** The same dialog, or one its Type turns it into. */
const sameBox = (a, b) => a.id === b?.id || Object.values(a.switch ?? {}).some((to) => Object.values(to).includes(b?.id));

/** Every finding in one lesson: { lesson, step, where, words, has, level }. */
export function checkLesson(names, lesson) {
  const out = [], seen = new Set();
  const own = ownWords(lesson);
  let state = new State();
  let stepId, place;
  const add = (level, words, has) => {
    const key = [stepId, words, has].join("|");
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ lesson: lesson.number ?? lesson.id, step: stepId, where: place, words, has, level });
  };
  const isOwn = (name) => (name.match(/[\p{L}\d]+/gu) ?? []).every((w) => own.has(w.toLowerCase()) || /^\d+$/.test(w));

  const satisfied = (field) => {
    const missing = [];
    for (const [label, wanted] of Object.entries(field.when ?? {})) {
      if (label === "note" || label === "picked") continue;
      const other = state.dialog.fields.find((f) => same(f.label, label));
      // An old feature opens with its own values, which aren't known here.
      const value = state.values[norm(label)] ?? (state.editing ? undefined : other?.default ?? (other?.kind === "tick" ? "off" : undefined));
      if (value !== undefined && !wanted.some((w) => same(w, value))) missing.push(`${label} is ${list(wanted)}`);
    }
    return missing;
  };

  /** "The Hole box" and "the Sketch box" are the dialog itself. */
  const isDialog = (dialog, name) => dialog.dialog.toLowerCase().includes(norm(name).toLowerCase()) && !dialog.fields.some((f) => same(f.label, name));
  /** "Leave Uniform on": a choice, not a field. */
  const isChoice = (name) => state.dialog.fields.some((f) => f.choices?.some((c) => same(c, name))) && !state.dialog.fields.some((f) => same(f.label, name));

  /** Finds a field in the dialog and complains when it isn't there. */
  const useField = (name, level) => {
    const { dialog } = state;
    const found = dialog.fields.filter((f) => same(f.label, name));
    if (!found.length) {
      if ([...new Set(dialog.fields.map((f) => f.section))].some((x) => x && same(x, name)) || isDialog(dialog, name)) return undefined;
      const near = closest(name, dialog.fields.map((f) => f.label));
      const shown = [...new Set(dialog.fields.filter((f) => !f.section).map((f) => f.label))].slice(0, 12);
      add(level, name, near ? `the ${dialog.dialog} box has no such field; closest: ${quoted(near)}` : `the ${dialog.dialog} box has no such field; it has ${shown.join(", ")}`);
      return undefined;
    }
    const why = found.map(satisfied);
    const best = why.findIndex((w) => !w.length);
    if (best < 0) { add("likely", name, `the ${dialog.dialog} box shows it only when ${why[0].join(" and ")}`); return found[0]; }
    const field = found[best];
    if (field.section && dialog.folded?.includes(field.section) && !state.sections.has(norm(field.section))) {
      add("likely", name, `it is under ${quoted(field.section)} in the ${dialog.dialog} box, which starts closed`);
      state.sections.add(norm(field.section));
    }
    return field;
  };

  const setField = (name, value, level, change = true) => {
    const field = useField(name, level);
    if (!field || value === undefined || value === "") return;
    const choice = field.choices?.find((c) => same(c, value));
    if (field.kind === "choice" && field.choices && !field.open && !choice && /^[-−+]?\p{Lu}/u.test(value)) {
      add(level, `${name}: ${value}`, `${quoted(field.label)} offers ${list(field.choices)}`);
      return;
    }
    if (!change) return;
    state.values[norm(field.label)] = choice ?? value;
    const other = Object.entries(state.dialog.switch ?? {}).find(([label]) => same(label, field.label))?.[1][choice];
    if (other && other !== state.dialog.id) state.dialog = names.dialog(other);
  };

  /** A window has no list of its fields by kind, only its words, so a missing one is only worth a look. */
  const inWindow = (name) => {
    const { window } = state;
    if (window.labels.some((l) => same(l, name)) || same(window.name, name) || isOwn(name)) return;
    add("look", name, `the ${window.name} window has no such name in content/app-names.json`);
  };

  const spotsOf = (ids) => ids.flatMap((id) => (names.places.get(id) ?? []).map((p) => ({ id, ...p })));

  /** A button or menu item: on an open tab, or in the open menu. */
  const useCommand = (name, demo) => {
    const ids = names.commandsNamed(name);
    if (!ids.length) return false;
    const spots = spotsOf(ids);
    // New Sketch and the click on a plane open the Sketch tab in the middle of a step, and so does a sketch's icon.
    if ((state.pending || state.icon) && spots.some((p) => p.tab.key === "SKETCH") && !spots.some((p) => p.button && state.tabs.has(p.tab.key))) { state.shut(); state.pending = state.icon = false; state.enterSketch(); }
    const here = spots.filter((p) => state.tabs.has(p.tab.key));
    const wanted = (a) => a.find((p) => p.id === demo) ?? a[0];
    let hit;
    if (state.menu) {
      hit = wanted(here.filter((p) => p.group === state.menu.group && (!state.menu.kinds || state.menu.kinds.includes(p.id))));
      const inner = hit && !state.menu.kinds && Object.entries(hit.group.submenus ?? {}).find(([, kinds]) => kinds.includes(hit.id))?.[0];
      if (inner && !same(inner, name)) add("look", name, `it is one menu further in, under ${quoted(inner)}`);
    }
    hit ??= wanted(here.filter((p) => p.button && (p.icon || same(names.buttonName(p.id), name))));
    // The button may show the long name, too, when there is room, so that is only worth a look.
    if (!hit && (hit = wanted(here.filter((p) => p.button)))) add("look", name, `the button is called ${quoted(names.buttonName(hit.id))}`);
    if (!hit && here.length) {
      hit = wanted(here);
      add("likely", name, `it is no button of its own: it is in the menu under ${quoted(hit.group.name)}`);
    }
    if (!hit && spots.length) {
      hit = wanted(spots);
      const open = [...state.tabs].map((k) => names.data.tabs.find((t) => t.key === k)?.name);
      add("likely", name, `it is on the ${hit.tab.name} tab, but ${list(open.map(quoted))} is open by then`);
      // Said once. Who found the button has its tab open from here on.
      if (hit.tab.key === "SKETCH") state.enterSketch(); else state.show([hit.tab.key]);
    }
    const id = hit?.id ?? (ids.includes(demo) ? demo : ids[0]);
    const kinds = names.command(id)?.kinds;
    state.menu = undefined;
    const dialog = names.dialog(id);
    if (id === "sketch.create") { state.open(dialog); state.pending = true; } else if (id === "sketch.finish" || id === "sketch.cancel") { state.shut(); state.leaveSketch(); } else if (dialog) state.open(dialog);
    else { state.shut(); if (!kinds) state.window = names.window(id); }
    return true;
  };

  const openSection = (name) => {
    const section = state.dialog?.fields.some((f) => f.section && same(f.section, name));
    if (section) state.sections.add(norm(name));
    return Boolean(section);
  };

  const useOpen = (name) => {
    if (openSection(name)) return true;
    for (const tab of names.data.tabs.filter((t) => state.tabs.has(t.key))) for (const group of tab.groups) {
      if (same(group.name, name)) { state.menu = { group }; return true; }
      const kinds = Object.entries(group.submenus ?? {}).find(([n]) => same(n, name))?.[1];
      if (kinds) { state.menu = { group, kinds }; return true; }
    }
    return false;
  };

  /** The button that finishes the open dialog or window. */
  const closing = (name, demo, level, other) => {
    if (name === "Save") return;
    const d = state.dialog ?? (names.window(demo) || state.window ? undefined : names.dialog(demo));
    const w = d ? undefined : state.window;
    if ((!d && !w) || (name === "Apply" && (d?.repeat || w?.labels.includes("Apply")))) return;
    const wants = d ? (state.editing && d.close_when_editing) || d.close : w.close;
    const title = d?.dialog ?? w.name;
    if (wants && name !== wants && other !== wants) add(level, name, `the ${title} box closes with ${quoted(wants)}`);
    else if (d && !wants) add(level, name, `the ${title} box has no button that finishes it; it closes with the ×`);
  };

  /** `live`: the reader does it now. Otherwise the sentence only talks about it, and what it means is less certain. */
  const run = (act, demo, live) => {
    const { name } = act, level = live ? "sure" : "likely";
    switch (act.kind) {
      case "tab": {
        const tabs = names.tabsNamed(name, state.drawing);
        if (!tabs.length) add("sure", `${name} tab`, `there is no such tab; closest: ${quoted(closest(name, names.data.tabs.map((t) => t.name)) ?? "none")}`);
        else if (live) state.show(tabs.map((t) => t.key));
        return;
      }
      case "where": return claims(act);
      case "field":
        if (state.dialog) { if (!isChoice(name)) useField(name, level); } else if (live && state.window) inWindow(name);
        return;
      case "in":
        // "the Hole box" is the dialog; "the Name box" a field.
        if (state.dialog && !names.commandsNamed(name).length) useField(name, "likely");
        return;
      case "set":
        if (state.dialog) setField(name, act.value, level);
        else if (live && state.window) inWindow(name);
        else if (live) add("look", name, "no box is known to be open here, so its fields weren't checked");
        return;
      case "says":
        if (!state.dialog) return;
        if (state.dialog.fields.some((f) => same(f.label, name))) setField(name, act.value, level, false);
        else if (!names.commandsNamed(name).length && !isChoice(name)) useField(name, "likely");
        return;
      case "on": case "off": {
        const field = state.dialog && !isChoice(name) && useField(name, level);
        if (field) state.values[norm(field.label)] = act.kind;
        return;
      }
      case "enter": if (live && state.dialog && !state.sketch && !state.pending) state.shut(); return;
      case "close":
        closing(name, demo, level, act.other);
        if (live) state.shut();
        return;
      default:
        if (live) clicks(act, demo);
        else if (!(act.kind === "open" && openSection(name))) mentions(name, demo);
    }
  };

  /** A hint may send the reader to another tool first: what follows is about that tool's box. */
  const mentions = (name, demo) => {
    if (state.dialog?.fields.some((f) => same(f.label, name) || f.choices?.some((c) => same(c, name)))) return;
    const ids = names.commandsNamed(name).filter((id) => names.dialog(id) || names.window(id));
    const id = ids.find((x) => x === demo) ?? ids.find((x) => (names.places.get(x) ?? []).some((p) => state.tabs.has(p.tab.key))) ?? ids[0];
    if (!id) return;
    const dialog = names.dialog(id);
    if (!dialog) { state.shut(); state.window = names.window(id); } else if (!state.dialog || !sameBox(state.dialog, dialog)) state.open(dialog);
  };

  const clicks = (act, demo) => {
    const { name } = act;
    if (act.kind === "open" && useOpen(name)) return;
    const d = state.dialog;
    if (d) {
      if (name === "Cancel") return void state.shut();
      const choice = d.fields.find((f) => f.choices?.some((c) => same(c, name)) && !satisfied(f).length) ?? d.fields.find((f) => f.choices?.some((c) => same(c, name)));
      const field = d.fields.find((f) => same(f.label, name));
      const command = names.commandsNamed(name).some((id) => id === demo || (names.places.get(id) ?? []).some((p) => p.button && state.tabs.has(p.tab.key)));
      if (!command && field) return void useField(name, "sure");
      if (!command && choice) return void setField(choice.label, name, "sure");
    }
    if (state.window?.labels.some((l) => same(l, name) || norm(name).startsWith(`${norm(l)} `))) return;
    // Workspace, then Drawing: the drawing has its own tabs. Workspace, then Design: back to the model.
    if (same(name, "Drawing")) { state.drawing = true; state.show(["DRAWING LAYOUT"]); return; }
    if (same(name, "Design")) { state.drawing = false; state.show(["MODEL"]); return; }
    // The menu of a right click, and a name in the list at the left.
    if ((act.chosen && names.other.has(name)) || (act.tree && !state.menu)) return;
    const inMenu = state.menu?.group;
    const tabs = names.tabsNamed(name, state.drawing);
    const isButton = names.commandsNamed(name).some((id) => (names.places.get(id) ?? []).some((p) => state.tabs.has(p.tab.key)));
    if (tabs.length && !isButton) return void state.show(tabs.map((t) => t.key));
    // "Slot" in the open Create menu opens a menu of its own; the button "Rectangle" starts the tool.
    if (useOpen(name) && (act.kind === "open" || !isButton || (inMenu && state.menu.kinds))) return;
    if (useCommand(name, demo)) return;
    if (names.other.has(name) || isOwn(name) || SKIP.has(name)) return;
    // A field's name, but this dialog has no such field.
    if (d && (names.fieldLabels.has(name) || names.choices.has(name))) return void useField(name, "likely");
    if (names.known.has(norm(name))) return;
    add("look", name, near(name));
  };

  const near = (name) => { const n = closest(name, names.all); return n ? `no such name in the app; closest: ${quoted(n)}` : "no such name in the app"; };

  const claims = ({ name, tabs, group, beside, under }) => {
    const spots = spotsOf(names.commandsNamed(name));
    const groups = names.data.tabs.flatMap((tab) => tab.groups.filter((g) => same(g.name, name)).map((g) => ({ tab, group: g })));
    const all = [...spots, ...groups];
    if (!all.length) {
      if ((tabs.length || group) && !names.known.has(norm(name)) && !isOwn(name) && !SKIP.has(name)) add("look", name, near(name));
      const fields = state.dialog?.fields.filter((f) => same(f.label, name)) ?? [];
      const isSection = state.dialog?.fields.some((f) => f.section && under && same(f.section, under));
      if (isSection && fields.length && !fields.some((f) => f.section && same(f.section, under))) add("likely", `${name} under ${under}`, fields[0].section ? `it is under ${quoted(fields[0].section)}` : `it is in no closed part of the ${state.dialog.dialog} box`);
      return;
    }
    // "on the Sheet Metal tab and on the Model tab": both must be right.
    const wrong = tabs.filter((t) => !all.some((p) => same(p.tab.name, t)));
    if (wrong.length) return add("sure", `${name} on the ${wrong.join(" and ")} tab`, `it is on ${list([...new Set(all.map((p) => `the ${p.tab.name} tab`))])}`);
    const on = tabs.length ? all.filter((p) => tabs.some((t) => same(p.tab.name, t))) : all;
    const inside = group ? on.filter((p) => same(p.group.name, group)) : on;
    if (!inside.length) return add("sure", `${name} in ${group}`, `it is in the group ${list([...new Set(on.map((p) => quoted(p.group.name)))])}`);
    // "Offset Face is in its list, under Faces": the headings inside a menu.
    const headings = inside.filter((p) => p.id).flatMap((p) => Object.entries(p.group.headings ?? {}).map(([h, ids]) => ({ h, has: ids.includes(p.id) })));
    const right = headings.filter((x) => x.has).map((x) => x.h);
    if (under && right.length && headings.some((x) => same(x.h, under)) && !right.some((h) => same(h, under))) add("sure", `${name} under ${under}`, `it is under ${list([...new Set(right)].map(quoted))}`);
    if (!beside) return;
    const next = names.commandsNamed(beside);
    if (next.length && !inside.some((p) => next.some((id) => p.group.menu?.includes(id)))) add("look", `${name} next to ${beside}`, `they are in different groups: ${quoted(inside[0].group.name)} and ${quoted((names.places.get(next[0]) ?? [])[0]?.group.name ?? "none")}`);
  };

  /** Words with a capital in the middle of a sentence that no list knows. */
  const loose = (sentence) => {
    for (const m of sentence.matchAll(/(?<=[\p{Ll}\d,;)] )(?=\p{Lu})/gu)) {
      const run = strip(sentence.slice(m.index).match(RUN)?.[0] ?? "");
      if (!run || run.length < 3 || /^[A-Z]\d*$/.test(run) || /^[A-Z]+[-\d. x]+\d$/.test(run) || /^(?:Body|Sketch|Component)\d+/.test(run)) continue;
      const name = cut(names, take(names, sentence.slice(m.index)) ?? run, AFTER_NAME);
      const words = name.split(/ (?:to|by|from|of|on|and|at) | /).filter((w) => !/^\d+$/.test(w));
      if (names.known.has(norm(name)) || isOwn(name) || words.every((w) => SKIP.has(w) || names.known.has(norm(w)) || own.has(w.toLowerCase()))) continue;
      // Said already, with more to go by.
      if (out.some((f) => f.step === stepId && (f.words.includes(name) || name.startsWith(f.words)))) continue;
      add("look", name, near(name));
    }
  };

  const past = (lesson.setup?.actions ?? []).map((a) => a.command).filter(Boolean);
  for (const c of past) { if (c === "sketch.create") state.enterSketch(); else if (c === "sketch.finish") state.leaveSketch(); }

  for (const step of lesson.steps ?? []) {
    stepId = step.id;
    const ids = (step.demo ?? []).map((d) => d.command).filter(Boolean);
    const demo = main(step.demo);
    const again = reopened(step.demo, past);
    past.push(...ids);
    if (ids.some((c) => c.startsWith("drawing.") && c !== "drawing.create")) { if (!state.drawing) { state.drawing = true; state.show(["DRAWING LAYOUT"]); } } else if (ids.length && !ids.some((c) => c.startsWith("drawing.") || c === "assembly.bom") && state.drawing) { state.drawing = false; state.show(["MODEL"]); }
    if (!state.sketch && ids.some((c) => c.startsWith("sketch.")) && !ids.includes("sketch.create")) state.enterSketch();
    // A dialog or window left open goes on in the next step only if that step is about the same tool.
    const due = names.dialog(again ?? demo);
    if (state.dialog && demo && !sameBox(state.dialog, due)) state.shut();
    if (state.window && demo && names.window(demo) !== state.window) state.shut();
    // An icon in History opens the dialog of its feature.
    if (demo?.startsWith("timeline.")) state.shut();
    state.last = undefined;
    if (again && due) state.open(due, true);
    const before = state.copy();
    let after = state;
    for (const [variant, mine] of variants(step)) {
      if (variant) state = before.copy();
      const tag = variant ? `${variant} ` : "";
      // What a variant doesn't say, it has from the step.
      const v = !variant || mine.do ? mine : { do: mine.task ? undefined : step.do, task: mine.task ?? step.task };
      const from = v.do ? (mine.do ? tag : "") : mine.task ? tag : "";
      const lines = v.do?.length ? v.do.map((line, i) => [`${from}line ${i + 1}`, line.text]) : v.task ? [[`${from}task`, v.task]] : [];
      // A dialog that nobody opens in words is the one the demo's command has.
      const opens = names.command(demo) && lines.some(([, text]) => names.labels(names.command(demo)).some((n) => text.includes(n)));
      if (!state.dialog && !opens && demo && !state.sketch && due) state.open(due);
      for (const [where, text] of lines) {
        place = where;
        for (const s of sentences(text)) {
          if (ICON.test(s)) state.icon = true;
          for (const act of acts(names, s)) run(act, demo, true);
          if (/^Close the (?:box|window)\b/.test(s)) state.shut();
          loose(s);
        }
      }
      // What only says something, after what the learner did.
      const done = state;
      const told = [...(mine.do?.length && mine.task ? [[`${tag}task`, mine.task]] : []), ...(mine.hints ?? []).map((h, i) => [`${tag}hint ${i + 1}`, h]), ...["narration", "goal", "say", "short", "slow"].filter((k) => typeof mine[k] === "string").map((k) => [`${tag}${k}`, mine[k]])];
      for (const [where, text] of told) {
        place = where;
        const way = WAY.test(text);
        state = way ? before.copy() : done.copy();
        if (!way) { state.recall(); if (!state.dialog && !state.window && due) state.open(due, Boolean(again)); }
        for (const s of sentences(text)) {
          if (ICON.test(s)) { state.icon = true; state.editing = true; }
          for (const act of acts(names, s)) run(act, demo, way);
          loose(s);
        }
      }
      state = done;
      if (!variant) { after = done; if (step.picture) { place = "picture"; checkPicture(names, step, add, again); } }
    }
    state = after;
    state.pending = state.icon = false;
    if (ids.length) state.menu = undefined;
    // What the step's commands leave behind.
    if (ids.includes("sketch.create")) { state.shut(); state.enterSketch(); }
    if (ids.includes("sketch.finish")) { state.shut(); state.leaveSketch(); }
    if (!state.sketch && ids.some((c) => c.startsWith("sheet.") && c !== "sheet.manage_rules")) state.tabs.add("SHEET METAL");
    if (!state.sketch && ids.includes("frame.member")) state.tabs.add("WELDMENTS");
  }
  return out;
}

/** What a step's `picture` names: its button, menu, tab, field and box rows, and the lines its numbers point at.
 *  `again`: the command of the old feature the step opens, if it does. */
export function checkPicture(names, step, add, again = reopened(step.demo)) {
  const p = step.picture;
  if (!p || p.file) return;
  const lines = step.do ?? [];
  const list_ = (x) => x === undefined ? [] : Array.isArray(x[0]) ? x : [x];
  const COMMAND = /^(dropdown:)?([a-z_0-9]+(?:\.[a-z_0-9]+)+)$/;

  // The menu that is open when the button is clicked, and the commands it shows.
  let group, rows;
  for (const [handle] of list_(p.menu)) {
    const [kind, tab, panel] = String(handle).split(":");
    const t = names.data.tabs.find((x) => x.key === tab);
    if (kind === "tab" && !t) add("sure", `menu ${handle}`, `there is no tab ${quoted(tab)}`);
    if (kind === "panel") {
      group = t?.groups.find((g) => g.key === panel);
      rows = group?.menu;
      if (!group) add("sure", `menu ${handle}`, t ? `the ${t.name} tab has the groups ${t.groups.map((g) => g.key).join(", ")}` : `there is no tab ${quoted(tab)}`);
    }
    if (kind === "menu" && group) {
      const inner = Object.entries(group.submenus ?? {}).find(([n]) => same(n, tab))?.[1];
      if (inner) rows = inner;
      else add("sure", `menu ${handle}`, `the menu ${quoted(group.name)} has ${Object.keys(group.submenus ?? {}).join(", ") || "no menus inside"}`);
    }
    // The arrow beside a button: "sketch.rectangle.two_point".
    if (COMMAND.test(handle)) {
      if (!names.places.has(handle)) add("sure", `menu ${handle}`, "no tab has a button for this command");
      else rows = names.command(handle)?.kinds;
    }
  }
  if (p.tab && !names.data.tabs.some((t) => t.key === p.tab)) add("sure", `tab ${p.tab}`, "there is no such tab");
  if (typeof p.button === "string") {
    const [, drop, id] = p.button.match(COMMAND) ?? [];
    const places = names.places.get(id) ?? [];
    if (id && !places.length) add("sure", `button ${p.button}`, "no tab has a button for this command");
    else if (drop && rows && !rows.includes(id)) add("sure", `button ${p.button}`, `it isn't in the menu ${quoted(list_(p.menu).at(-1)[0])}`);
    else if (id && !drop && !places.some((x) => x.button)) add("likely", `button ${p.button}`, `it is only in a menu: ${quoted(places[0].group.name)}`);
    else if (id && !drop && names.data.tabs.some((t) => t.key === p.tab) && !places.some((x) => x.button && x.tab.key === p.tab)) add("sure", `button ${p.button}`, `it isn't on the tab ${quoted(p.tab)}; it is on ${list([...new Set(places.map((x) => quoted(x.tab.key)))])}`);
  }
  // The number on the button is the line that names it. In a menu, or beside a second button, it gets none.
  const shown = typeof p.button === "string" ? p.button : p.button === false ? undefined : step.points_at?.[0] ?? (step.demo ?? []).find((d) => d.command)?.command;
  const command = names.command(shown);
  if (command && lines.length > 1 && !p.box && !p.menu && !p.then) {
    const n = p.numbers?.[0] ?? 1;
    const written = (line) => line && names.labels(command).some((l) => norm(line.text).includes(norm(l)));
    if (!written(lines[n - 1])) {
      const right = lines.findIndex(written) + 1;
      add(right ? "sure" : "look", `number ${n} at the button ${quoted(names.buttonName(shown))}`, right ? `line ${right} names it` : lines[n - 1] ? `line ${n} doesn't name it` : `there are only ${lines.length} lines`);
    }
  }

  const rings = (p.rings ?? []).map((r) => String(r.handle ?? "").match(/^dialog:(?:button::)?(\p{Lu}.*)$/u)?.[1]).filter(Boolean);
  const dialog = names.dialog(again ?? p.open ?? main(step.demo));
  if (!dialog) {
    if (p.field || p.box?.length) add("look", `picture's ${p.field ? "field" : "box"}`, "no box is known for this step's command, so its rows weren't checked");
    return;
  }
  const has = (name, what) => {
    if (dialog.fields.some((f) => same(f.label, name))) return true;
    const near = closest(name, dialog.fields.map((f) => f.label));
    add("sure", `${what} ${quoted(name)}`, `the ${dialog.dialog} box has no such field${near ? `; closest: ${quoted(near)}` : ""}`);
    return false;
  };
  if (p.field) has(p.field, "field");
  rings.forEach((name) => has(name, "ring"));
  (p.box ?? []).forEach((row, i) => {
    if (!has(row, "box") || lines.length < 2) return;
    const n = p.numbers?.[i] ?? i + 1;
    const written = (line) => line && norm(line.text).includes(bare(row));
    if (written(lines[n - 1])) return;
    const right = lines.findIndex(written) + 1;
    add(right ? "sure" : "likely", `number ${n} at ${quoted(row)}`, right ? `line ${right} names it` : lines[n - 1] ? `line ${n} doesn't name it` : `there are only ${lines.length} lines`);
  });
}

/** "61 passage-1, line 3: Direction → the CYLINDER box has no such field; it has ..." */
export const line = (f) => `${f.lesson} ${f.step}, ${f.where}: ${f.words} → ${f.has}`;

/** All findings, the surest first, then in the order of the lessons. */
export function checkAll(names, lessons) {
  const found = lessons.flatMap((l) => checkLesson(names, l));
  return LEVELS.flatMap((level) => found.filter((f) => f.level === level));
}

const show = (when) => Object.entries(when ?? {}).map(([label, v]) => label === "note" ? v : label === "picked" ? `${list(v)} is picked` : `${label} is ${list(v)}`).join(", ");
const KINDS = { pick: "pick", choice: "list", number: "number", text: "words", tick: "tick box", value: "only shown", button: "button", buttons: "buttons" };

/** docs/ui-reference.md, written from content/app-names.json. */
export function reference(data) {
  const names = new Names(data);
  const title = (id) => names.command(id)?.name ?? id;
  const out = [
    `# SolidCraft names (${data.app})`, "",
    `Written by \`node tools/app-names.mjs doc\` from \`content/app-names.json\`. Don't edit it by hand. The names come from the public source of SolidCraft at ${data.source.tag}; the JSON says for each dialog which file.`, "",
    "This file is the source for names in lessons. The command registry (`solidcraft-cli commands`) has command titles for search, not the names on the buttons: \"Create Sketch\" is the **New Sketch** button.", "",
    "Notation: **Group**: buttons, as the toolbar shows them. Menu: what the arrow at the group's name opens.", "",
  ];
  for (const tab of data.tabs) {
    out.push(`## ${tab.name} tab${tab.shown === "always" ? "" : ` (${tab.shown})`}`, "");
    for (const g of tab.groups) {
      const inFamily = new Set(Object.values(g.submenus ?? {}).flat());
      let menu = g.menu.filter((id) => !inFamily.has(id)).map(title);
      const headed = new Set(Object.values(g.headings ?? {}).flat());
      if (g.headings) menu = [...Object.entries(g.headings).map(([h, ids]) => `*${h}*: ${ids.map(title).join(", ")}`), ...(g.menu.some((id) => !headed.has(id)) ? [`then ${g.menu.filter((id) => !headed.has(id)).map(title).join(", ")}`] : [])];
      if (g.submenus) menu.unshift(...Object.entries(g.submenus).map(([n, ids]) => `${n} › (${ids.map(title).join(", ")})`));
      out.push(`- **${g.name}**: ${g.buttons.map(names.buttonName).join(", ") || "no buttons"}. Menu: ${menu.join(g.headings ? "; " : ", ") || "empty"}.`);
    }
    out.push("");
  }
  out.push("## Dialogs", "", "A field without a remark always shows. The last button is the one that finishes the dialog.", "");
  for (const [id, d] of Object.entries(data.dialogs)) {
    out.push(`### ${d.dialog} (\`${id}\`)`, "");
    for (const f of d.fields) {
      const notes = [KINDS[f.kind]];
      if (f.choices) notes[0] += `: ${f.choices.join(", ")}${f.open ? ", ..." : ""}`;
      if (f.default) notes.push(`starts as ${f.default}`);
      if (f.section) notes.push(`under ${f.section}${d.folded?.includes(f.section) ? ", which starts closed" : ""}`);
      if (f.when) notes.push(`when ${show(f.when)}`);
      out.push(`- **${f.label}** (${notes.join("; ")})`);
    }
    const end = d.close ? `Ends with **${d.close}**${d.close_when_editing ? ` (**${d.close_when_editing}** when an old feature is edited)` : ""}${d.repeat ? `; **${d.repeat}** keeps the dialog open` : ""}.` : "Has no button that finishes it; close it with the ×.";
    out.push("", end, "");
  }
  out.push("## Windows", "");
  for (const [id, w] of Object.entries(data.windows)) out.push(`- **${w.name}** (\`${id}\`): ${w.labels.join(", ")}.${w.close ? ` Ends with **${w.close}**.` : ""}`);
  out.push("", "## Names elsewhere", "", `${[...new Set(data.elsewhere.flatMap((e) => e.labels))].join(", ")}.`, "", "## Commands the lessons use that have no button", "", ...Object.entries(data.no_button ?? {}).map(([id, how]) => `- \`${id}\`: ${how}.`), "", "Commands with no button are reached with **Search commands** (top right, or the S key).", "");
  return out.join("\n");
}
