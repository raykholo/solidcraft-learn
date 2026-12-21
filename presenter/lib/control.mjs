// Client for SolidCraft's control channel: one JSON request per line over TCP,
// authenticated by the per-launch token the app writes beside its port file.
// Protocol: docs/control-protocol.md in the SolidCraft repository.
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function controlDir() {
  if (process.env.SOLIDCRAFT_CONTROL_DIR) return process.env.SOLIDCRAFT_CONTROL_DIR;
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library/Application Support/SolidCraft/control");
  }
  if (process.platform === "win32") {
    return path.join(process.env.LOCALAPPDATA ?? os.homedir(), "SolidCraft", "control");
  }
  const data = process.env.XDG_DATA_HOME ?? path.join(os.homedir(), ".local/share");
  return path.join(data, "solidcraft", "control");
}

/** Find the port and token of the running app, as `solidcraft-cli mcp` does. */
export function discover({ port, token } = {}) {
  const dir = controlDir();
  const p = port ?? Number(fs.readFileSync(path.join(dir, "current.port"), "utf8").trim());
  if (!Number.isInteger(p) || p <= 0) throw new Error(`no SolidCraft control port found in ${dir}`);
  const t = token ?? process.env.SOLIDCRAFT_CONTROL_TOKEN
    ?? fs.readFileSync(path.join(dir, `${p}.token`), "utf8").trim();
  return { port: p, token: t };
}

export class ControlClient {
  constructor({ host = "127.0.0.1", port, token }) {
    this.host = host;
    this.port = port;
    this.token = token;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    this.sock = null;
    this.buf = "";
    this.authed = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: this.host, port: this.port }, () => resolve());
      sock.setEncoding("utf8");
      sock.on("data", (chunk) => this.#onData(chunk));
      sock.on("error", (err) => {
        reject(err);
        this.#failAll(err);
      });
      sock.on("close", () => {
        this.closed = true;
        this.#failAll(new Error("SolidCraft closed the control connection"));
      });
      this.sock = sock;
    }).then(async () => {
      // The app drops a connection whose first (authenticated) request takes over 5 s,
      // so authenticate now with a cheap read.
      await this.execute("document.revision", {});
      return this;
    });
  }

  close() {
    this.sock?.end();
  }

  /** Called with every event line ({event, params}) once subscribed. */
  onEvent(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  call(method, params = {}, { timeoutMs = 120000 } = {}) {
    const id = this.nextId++;
    const msg = { id, method, params };
    if (!this.authed) {
      msg.token = this.token;
      this.authed = true;
    }
    if (this.closed) return Promise.reject(new Error("SolidCraft closed the control connection"));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} timed out after ${timeoutMs} ms`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      this.sock.write(JSON.stringify(msg) + "\n");
    });
  }

  /** Run one engine command, as the MCP `call_command` tool does. */
  execute(command, params = {}) {
    return this.call("engine.execute", { command, params });
  }

  #onData(chunk) {
    this.buf += chunk;
    let nl;
    while ((nl = this.buf.indexOf("\n")) >= 0) {
      const line = this.buf.slice(0, nl).trim();
      this.buf = this.buf.slice(nl + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.event) {
        for (const fn of this.listeners) fn(msg);
        continue;
      }
      const p = this.pending.get(msg.id);
      if (!p) continue;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.ok) p.resolve(msg.result);
      else p.reject(new Error(`${p.method}: ${msg.error}`));
    }
  }

  #failAll(err) {
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(err);
    }
    this.pending.clear();
  }
}

export async function connectToApp(opts = {}) {
  const { port, token } = discover(opts);
  const client = new ControlClient({ host: opts.host, port, token });
  await client.connect();
  return client;
}
