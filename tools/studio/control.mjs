// node tools/studio/control.mjs PORT 'call:ui.prefs|{"theme":"light"}' 'exec:view.home|{}' text:40 key:enter handles:tab
// Each answer is one line of JSON.
import { connectToApp } from "../../presenter/lib/control.mjs";

const [port, ...asks] = process.argv.slice(2);
const app = await connectToApp({ port: Number(port) });
for (const ask of asks) {
  const kind = ask.slice(0, ask.indexOf(":")), rest = ask.slice(kind.length + 1);
  const [name, params] = rest.split(/\|(.*)/s);
  let answer;
  try {
    if (kind === "exec") answer = await app.execute(name, JSON.parse(params || "{}"));
    else if (kind === "call") answer = await app.call(name, JSON.parse(params || "{}"));
    else if (kind === "text") answer = await app.call("ui.text", { text: rest });
    else if (kind === "key") answer = await app.call("ui.key", { key: rest });
    else if (kind === "handles") {
      const all = await app.call("ui.handles", {});
      answer = (all.handles ?? all).filter((h) => h.name.startsWith(rest));
    } else throw new Error(`unknown: ${kind}`);
  } catch (e) { answer = { error: e.message }; }
  console.log(JSON.stringify(answer ?? null));
}
app.close();
