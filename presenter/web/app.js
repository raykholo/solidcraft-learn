// Renders whatever lesson the server plays. Every word of lesson content comes
// from /api/curriculum; this file only lays it out.
const $ = (id) => document.getElementById(id);
const state = { lessons: [], concepts: new Map(), lesson: null, mode: "watch", index: -1, paused: false, hintsShown: 0 };

async function post(url, body) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}

function showError(msg) {
  $("error").hidden = !msg;
  $("error").textContent = msg ?? "";
}

function speak(text) {
  if (!$("speak").checked || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

function setMode(mode) {
  state.mode = mode;
  $("mode-watch").setAttribute("aria-checked", String(mode === "watch"));
  $("mode-try").setAttribute("aria-checked", String(mode === "try"));
}

function selectLesson(id) {
  state.lesson = state.lessons.find((l) => l.id === id) ?? state.lessons[0];
  $("lesson").value = state.lesson.id;
  $("lesson-title").textContent = `${state.lesson.number}. ${state.lesson.title}`;
  $("lesson-summary").textContent = state.lesson.summary;
  const pre = state.lesson.prerequisites.map((p) => state.lessons.find((l) => l.id === p)?.title ?? p);
  $("lesson-meta").textContent = `About ${state.lesson.estimated_minutes} min · ${state.lesson.steps.length} steps`
    + (pre.length ? ` · After: ${pre.join(", ")}` : "");
  $("intro").hidden = false;
  $("player").hidden = true;
  $("done").hidden = true;
}

async function start(discard = false) {
  showError(null);
  const r = await post("/api/start", { lesson: state.lesson.id, mode: state.mode, discard });
  if (r.status === 409 && r.body.needs_confirm) return $("confirm").showModal();
  if (r.status !== 200) showError(r.body.error ?? `could not start (${r.status})`);
}

function control(action) {
  return post("/api/control", { action });
}

function renderProgress() {
  const ol = $("progress");
  ol.replaceChildren(...state.lesson.steps.map((s, i) => {
    const li = document.createElement("li");
    li.title = s.title;
    if (i < state.index) li.className = "done";
    if (i === state.index) li.className = "now";
    return li;
  }));
}

function renderStep(step) {
  $("intro").hidden = true;
  $("done").hidden = true;
  $("player").hidden = false;
  $("step-title").textContent = step.title;
  $("narration").textContent = step.narration;
  const trying = state.mode === "try" && !step.auto;
  $("task").hidden = !(trying && step.check);
  $("continue").hidden = !(trying && !step.check);
  $("task-text").textContent = step.task ?? "";
  $("status").textContent = "";
  $("status").className = "status";
  $("hints").replaceChildren();
  $("hint").disabled = !step.hints?.length;
  $("again").hidden = true;
  $("confirm-again").close();
  state.hintsShown = 0;
  $("concepts").replaceChildren(...(step.introduces ?? []).map((id) => {
    const c = state.concepts.get(id);
    const div = document.createElement("div");
    div.className = "concept";
    const b = document.createElement("b");
    b.textContent = c?.term ?? id;
    div.append(b, ` ${c?.definition ?? ""}`);
    return div;
  }));
  renderProgress();
  speak(step.narration);
}

function onEvent(ev) {
  if (ev.lesson && ev.lesson !== state.lesson?.id) selectLesson(ev.lesson);
  if (ev.mode) setMode(ev.mode);
  if (ev.index !== undefined) state.index = ev.index;
  if (ev.paused !== undefined) {
    state.paused = ev.paused;
    $("pause").textContent = ev.paused ? "Play" : "Pause";
  }
  const step = state.lesson?.steps[state.index];
  switch (ev.type) {
    case "hello":
      $("conn").textContent = ev.connected ? "Connected to SolidCraft" : "";
      break;
    case "preparing":
      $("status").textContent = "…";
      break;
    case "step":
      showError(null);
      $("conn").textContent = "Connected to SolidCraft";
      renderStep(ev.step);
      break;
    case "checked":
      $("again").hidden = !(ev.by === "learner" && ev.ok === false && ev.again);
      if (ev.by === "learner" && ev.ok === false) $("status").textContent = `Not yet: ${ev.missing.join("; ")}`;
      break;
    case "restarted":
      $("again").hidden = true;
      $("status").textContent = "The step begins again.";
      break;
    case "needs_new_design":
      if (!$("confirm-again").open) $("confirm-again").showModal();
      break;
    case "passed":
      $("status").textContent = "✓ Done";
      $("status").className = "status ok";
      break;
    case "hint": {
      const text = step?.hints?.[ev.hint];
      if (!text) break;
      const li = document.createElement("li");
      li.textContent = text;
      $("hints").append(li);
      state.hintsShown = ev.hint + 1;
      $("hint").disabled = state.hintsShown >= step.hints.length;
      break;
    }
    case "finished":
      $("player").hidden = true;
      $("done").hidden = false;
      $("next-lesson").hidden = !state.lessons.some((l) => l.number > state.lesson.number);
      break;
    case "error":
      showError(ev.message);
      break;
    case "disconnected":
      $("conn").textContent = "SolidCraft is not connected";
      break;
  }
}

async function main() {
  const r = await fetch("/api/curriculum").then((x) => x.json());
  state.lessons = r.lessons;
  state.concepts = new Map(r.concepts.map((c) => [c.id, c]));
  $("lesson").replaceChildren(...state.lessons.map((l) => new Option(`${l.number}. ${l.title}`, l.id)));
  selectLesson(state.lessons[0].id);

  $("lesson").onchange = (e) => selectLesson(e.target.value);
  $("mode-watch").onclick = () => (state.index >= 0 && !$("player").hidden ? control("watch") : setMode("watch"));
  $("mode-try").onclick = () => (state.index >= 0 && !$("player").hidden ? control("try") : setMode("try"));
  $("start").onclick = () => start();
  $("confirm-ok").onclick = () => { $("confirm").close(); start(true); };
  $("confirm-cancel").onclick = () => $("confirm").close();
  $("prev").onclick = () => control("prev");
  $("next").onclick = () => control("next");
  $("pause").onclick = () => control(state.paused ? "resume" : "pause");
  $("hint").onclick = () => control("hint");
  $("show").onclick = () => control("show");
  $("again").onclick = () => control("again");
  $("again-ok").onclick = () => { $("confirm-again").close(); control("again_new"); };
  $("again-cancel").onclick = () => $("confirm-again").close();
  $("continue").onclick = () => control("continue");
  $("next-lesson").onclick = () => {
    const next = state.lessons.find((l) => l.number > state.lesson.number);
    if (next) { selectLesson(next.id); start(); }
  };

  const es = new EventSource("/api/events");
  es.onmessage = (m) => onEvent(JSON.parse(m.data));
  es.onerror = () => showError("Lost the connection to the presenter.");
}

main();
