// Evaluates a lesson step's `check` (schema/lesson.schema.json#/$defs/check)
// against a snapshot of the live design. Pure: no I/O, no lesson text.

const DEG = Math.PI / 180;

// Camera yaw/pitch of each standard view, as SolidCraft's `ui.camera` reports
// them after `ui.view` (0.68.0, frame null, Z up).
export const VIEW_ANGLES = {
  front: { yaw: 0, pitch: 0 },
  back: { yaw: Math.PI, pitch: 0 },
  left: { yaw: Math.PI / 2, pitch: 0 },
  right: { yaw: -Math.PI / 2, pitch: 0 },
  top: { yaw: 0, pitch: Math.PI / 2 },
  bottom: { yaw: 0, pitch: -Math.PI / 2 },
  iso: { yaw: -Math.PI / 4, pitch: Math.atan(1 / Math.SQRT2) },
};

export function viewDirection({ yaw, pitch }) {
  return [Math.cos(pitch) * Math.sin(yaw), Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch)];
}

export function angleBetween(a, b) {
  const da = viewDirection(a);
  const db = viewDirection(b);
  const dot = da[0] * db[0] + da[1] * db[1] + da[2] * db[2];
  return Math.acos(Math.min(1, Math.max(-1, dot)));
}

function countOk(spec, n) {
  if (!spec) return true;
  if (spec.equals !== undefined && n !== spec.equals) return false;
  if (spec.min !== undefined && n < spec.min) return false;
  if (spec.max !== undefined && n > spec.max) return false;
  return true;
}

const SINGULAR = { lines: "line", circles: "circle", arcs: "arc", profiles: "profile", dimensions: "dimension", bodies: "body" };

/** "at least 1 profile", "exactly 2 circles". */
function countPhrase(spec, noun) {
  const n = spec.equals ?? spec.max ?? spec.min;
  return `${describeCount(spec)} ${n === 1 ? SINGULAR[noun] ?? noun : noun}`;
}

function describeCount(spec) {
  if (spec.equals !== undefined) return `exactly ${spec.equals}`;
  if (spec.min !== undefined && spec.max !== undefined) return `${spec.min} to ${spec.max}`;
  if (spec.min !== undefined) return `at least ${spec.min}`;
  return `at most ${spec.max}`;
}

/** Normal of a sketch plane as XY / XZ / YZ, or null for any other plane. */
export function planeName(plane) {
  const [ax, ay, az] = plane.x_dir;
  const [bx, by, bz] = plane.y_dir;
  const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  const at = (i) => Math.abs(Math.abs(n[i]) - 1) < 1e-6;
  const onOrigin = (i) => Math.abs(plane.origin[i]) < 1e-6;
  if (at(2) && onOrigin(2)) return "XY";
  if (at(1) && onOrigin(1)) return "XZ";
  if (at(0) && onOrigin(0)) return "YZ";
  return null;
}

function sketchFacts(sk) {
  const curves = sk.curves ?? [];
  const real = curves.filter((c) => !c.construction);
  return {
    name: sk.name,
    plane: planeName(sk.plane),
    lines: real.filter((c) => c.type === "line").length,
    circles: real.filter((c) => c.type === "circle").length,
    arcs: real.filter((c) => c.type === "arc").length,
    profiles: Array.isArray(sk.profiles) ? sk.profiles.length : (sk.profiles ?? 0),
    // A dimension is a constraint that carries a value (it drives a parameter).
    dimensions: (sk.constraints ?? []).filter((k) => k.value !== undefined || k.param !== undefined).length,
    fully_constrained: !!sk.fully_constrained,
  };
}

function sketchMatches(spec, f) {
  const misses = [];
  if (spec.plane && f.plane !== spec.plane) misses.push(`on the ${spec.plane} plane`);
  for (const key of ["lines", "circles", "arcs", "profiles", "dimensions"]) {
    if (spec[key] && !countOk(spec[key], f[key])) misses.push(countPhrase(spec[key], key));
  }
  if (spec.fully_constrained !== undefined && f.fully_constrained !== spec.fully_constrained) {
    misses.push(spec.fully_constrained ? "fully defined" : "not fully defined");
  }
  return misses;
}

/**
 * @param check   the step's check object
 * @param snap    { inspect, sketches: [sketch.inspect replies], camera|null }
 * @param base    snapshot taken when the step began (for camera_moved)
 * @returns { ok: boolean|null, missing: string[] }  ok null: cannot be judged here (no camera headless)
 */
export function evaluate(check, snap, base) {
  if (check.all) {
    const parts = check.all.map((c) => evaluate(c, snap, base));
    if (parts.some((p) => p.ok === false)) {
      return { ok: false, missing: parts.flatMap((p) => (p.ok === false ? p.missing : [])) };
    }
    return { ok: parts.some((p) => p.ok === null) ? null : true, missing: [] };
  }
  if (check.any) {
    const parts = check.any.map((c) => evaluate(c, snap, base));
    if (parts.some((p) => p.ok === true)) return { ok: true, missing: [] };
    if (parts.some((p) => p.ok === null)) return { ok: null, missing: [] };
    return { ok: false, missing: [`one of: ${parts.map((p) => p.missing.join(", ")).join(" | ")}`] };
  }

  switch (check.kind) {
    case "camera_view": {
      if (!snap.camera) return { ok: null, missing: [] };
      const tol = (check.tolerance_deg ?? 8) * DEG;
      const off = angleBetween(snap.camera, VIEW_ANGLES[check.view]);
      return off <= tol
        ? { ok: true, missing: [] }
        : { ok: false, missing: [`the ${check.view} view (now ${Math.round(off / DEG)}° away)`] };
    }
    case "camera_moved": {
      if (!snap.camera || !base?.camera) return { ok: null, missing: [] };
      // Spinning around the vertical axis while looking straight down leaves the view
      // direction unchanged but turns the model on screen, so yaw and pitch count too.
      const wrap = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      const turned = Math.max(
        angleBetween(snap.camera, base.camera),
        wrap(snap.camera.yaw - base.camera.yaw),
        Math.abs(snap.camera.pitch - base.camera.pitch),
      ) / DEG;
      const ratio = Math.max(snap.camera.distance / base.camera.distance, base.camera.distance / snap.camera.distance);
      const turnedOk = check.min_deg !== undefined && turned >= check.min_deg;
      const zoomOk = check.zoom_ratio !== undefined && ratio >= check.zoom_ratio;
      if (turnedOk || zoomOk) return { ok: true, missing: [] };
      const want = [];
      if (check.min_deg !== undefined) want.push(`turn ${check.min_deg}° (so far ${Math.round(turned)}°)`);
      if (check.zoom_ratio !== undefined) want.push(`zoom ×${check.zoom_ratio} (so far ×${ratio.toFixed(2)})`);
      return { ok: false, missing: [want.join(" or ")] };
    }
    case "sketch_open": {
      const open = snap.inspect.active_sketch != null;
      return open === check.open
        ? { ok: true, missing: [] }
        : { ok: false, missing: [check.open ? "a sketch open for editing" : "the sketch finished"] };
    }
    case "sketch": {
      let pool = snap.sketches;
      if (check.active) {
        const active = snap.inspect.active_sketch;
        pool = pool.filter((s) => active != null && s.id === active);
        if (pool.length === 0) return { ok: false, missing: ["a sketch open for editing"] };
      }
      if (pool.length === 0) return { ok: false, missing: ["a sketch"] };
      let best = null;
      for (const sk of pool) {
        const misses = sketchMatches(check, sketchFacts(sk));
        if (misses.length === 0) return { ok: true, missing: [] };
        if (!best || misses.length < best.length) best = misses;
      }
      return { ok: false, missing: best };
    }
    case "feature": {
      const feats = (snap.inspect.timeline ?? []).filter((f) => f.type === check.type);
      const misses = [];
      if (!countOk(check.count ?? { min: 1 }, feats.length)) {
        misses.push(`${describeCount(check.count ?? { min: 1 })} ${check.type} features (found ${feats.length})`);
      }
      if (check.healthy && feats.some((f) => f.error)) misses.push(`${check.type} without errors`);
      return { ok: misses.length === 0, missing: misses };
    }
    case "bodies": {
      const bodies = snap.inspect.bodies ?? [];
      const misses = [];
      if (check.count && !countOk(check.count, bodies.length)) {
        misses.push(`${countPhrase(check.count, "bodies")} (found ${bodies.length})`);
      }
      if (check.volume_mm3) {
        const vol = bodies.reduce((s, b) => s + (b.volume_mm3 ?? b.volume ?? 0), 0);
        if (Math.abs(vol - check.volume_mm3.value) > check.volume_mm3.tolerance) {
          misses.push(`a total volume of ${check.volume_mm3.value} mm³ (found ${vol.toFixed(1)})`);
        }
      }
      return { ok: misses.length === 0, missing: misses };
    }
    default:
      throw new Error(`unknown check kind ${check.kind}`);
  }
}
