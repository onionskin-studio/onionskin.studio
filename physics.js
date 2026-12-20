// Physics as a motion generator: simulate a move, then bake it into ordinary keyframes (editable, critiqued, exported like any other).
// Shared by the editor and the agent's MCP tools, like core.js. Units: px, seconds, degrees.
import { at, matrix, clamp, box } from "./core.js";

const FPS = 60, G = 2000; // px/s²: a fall across a 400 px canvas takes about 0.6 s, which reads as real
export const SIMS = {
  drop: "falls from where it is (or is thrown: vx/vy px/s) under gravity, arcs, and bounces on the ground, losing energy each time, squashing on impact. For a top-level layer.",
  follow: "spring follow-through: a part (hair, ear, tail, hat, strap, antenna) lags behind its parent's motion, overshoots and settles, worked out from how the parent actually moves. The layer needs a parent and its pivot at the joint.",
  settle: "the layer's own moves (x, y, rotation, scale) get a damped spring: a natural overshoot and wobble at each stop instead of a canned curve. Works for UI too.",
  sway: "a pendulum: a hanging thing (lamp, sign, earring) swings from its pivot at the period its length gives, fitted to the loop. Put the pivot at the hanging point.",
};

// Samples → the fewest linear keys that redraw them within tol (each kept key starts a straight run).
function bake(samples, tol) {
  const keep = [0];
  for (let i = 0; i < samples.length - 1; ) {
    let j = i + 2;
    for (; j < samples.length; j++) {
      const [ta, va] = samples[i], [tb, vb] = samples[j];
      if (samples.slice(i + 1, j).some(([t, v]) => Math.abs(va + ((vb - va) * (t - ta)) / (tb - ta) - v) > tol)) break;
    }
    keep.push((i = j - 1));
  }
  return [...new Set(keep)].map((i) => ({ t: +samples[i][0].toFixed(3), value: +samples[i][1].toFixed(3), ease: "linear" }));
}
const TOL = { x: 0.6, y: 0.6, rotation: 0.4, scale: 0.006, sx: 0.006, sy: 0.006 };
const times = (t0, t1) => Array.from({ length: Math.round((t1 - t0) * FPS) + 1 }, (_, i) => t0 + i / FPS);

export function simulate(doc, id, kind, o = {}) {
  const L = doc.layers.find((x) => x.id === id);
  if (!L) throw new Error(`No layer "${id}"`);
  const D = doc.duration, t0 = clamp(+o.at || 0, 0, D), ts = times(t0, D), put = (p, s) => (L.keys[p] = bake(s, TOL[p]));
  const gain = clamp(o.amount ?? 1, 0, 3);

  if (kind === "drop") {
    if (L.parent) throw new Error("drop is for a top-level layer (one without a parent)");
    const r = o.radius ?? ((L.type === "text" ? L.size : L.h) * L.scale) / 2, floor = (o.ground ?? doc.h * 0.88) - r, e = clamp(o.bounce ?? 0.55, 0, 0.95);
    let x = at(L, "x", t0), y = Math.min(at(L, "y", t0), floor), vx = o.vx ?? 0, vy = o.vy ?? 0, squash = 0;
    const X = [], Y = [], SX = [], SY = [];
    for (const t of ts) {
      X.push([t, x]), Y.push([t, y]), SX.push([t, 1 + squash * 0.4]), SY.push([t, 1 - squash * 0.4]);
      vy += G / FPS, (x += vx / FPS), (y += vy / FPS), (squash *= 0.75);
      if (y >= floor) { // impact: squash by how hard it hit, bounce back with less, slide a little less
        squash = Math.max(squash, clamp(vy / 1800, 0, 1)), (y = floor), (vy = Math.abs(vy) > 120 ? -vy * e : 0), (vx *= 0.8);
      }
      if (x < r || x > doc.w - r) (vx = -vx * e), (x = clamp(x, r, doc.w - r)); // the canvas edges are walls
    }
    put("x", X), put("y", Y), put("sx", SX), put("sy", SY);
    L.py ||= r * 0.9; // squash from the contact point, not the middle
    return ["x", "y", "sx", "sy"];
  }

  if (kind === "follow") {
    const P = doc.layers.find((x) => x.id === L.parent);
    if (!P) throw new Error("follow needs the layer attached (parent) to what moves it");
    const [bx0, by0, bx1, by1] = box(L, t0), cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2; // the part's middle (a path can be drawn off its origin, like hair around a head)
    if (!L.px && !L.py && Math.hypot(cx, cy) < 4) { // no joint set and nothing off-centre: hinge it on the side facing its parent's middle, where a part like an ear attaches
      if (L.keys.rotation?.length || L.rotation) throw new Error("Set this layer's pivot (px/py) at the joint where it attaches first");
      const n = Math.hypot(L.x, L.y);
      if (n < 1) throw new Error("Set this layer's pivot (px/py) at the joint where it attaches first");
      const dx = -L.x / n, dy = -L.y / n, k = 0.85 / Math.max(Math.abs(dx) / ((bx1 - bx0) / 2 || 1), Math.abs(dy) / ((by1 - by0) / 2 || 1), 1e-6);
      (L.px = +(dx * k).toFixed(1)), (L.py = +(dy * k).toFixed(1));
    }
    const f = o.stiffness ?? 2.5, z = o.damping ?? 0.22, w = 2 * Math.PI * f, k = w * w, c = 2 * z * w;
    const pivotAt = (t) => { const m = matrix(doc, P, t), u = at(L, "x", t) + (L.px ?? 0), v = at(L, "y", t) + (L.py ?? 0); return [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5], Math.atan2(m[1], m[0])]; };
    const loops = doc.loop ? 2 : 1, dt = 1 / FPS, base = ts.map((t) => at(L, "rotation", t)); // a loop runs twice, keeping the settled second pass
    let th = 0, om = 0, out = [];
    for (let n = 0; n < loops; n++) {
      out = [];
      for (const t of ts) {
        const [a0, a1, a2] = [t - dt, t, t + dt].map((s) => pivotAt(doc.loop ? ((s % D) + D) % D : clamp(s, 0, D)));
        const jump = Math.max(Math.hypot(a2[0] - a1[0], a2[1] - a1[1]), Math.hypot(a1[0] - a0[0], a1[1] - a0[1])) > 0.15 * Math.max(doc.w, doc.h); // a cut (walking off one side, back in from the other at the loop): not a push
        const [ax, ay, alpha] = jump ? [0, 0, 0] : [(a2[0] - 2 * a1[0] + a0[0]) / (dt * dt), (a2[1] - 2 * a1[1] + a0[1]) / (dt * dt), (a2[2] - 2 * a1[2] + a0[2]) / (dt * dt)];
        const ang = a1[2] + ((at(L, "rotation", t) + th) * Math.PI) / 180, rx = cx - (L.px ?? 0), ry = cy - (L.py ?? 0); // pivot → the part's middle, in the world
        const wx = rx * Math.cos(ang) - ry * Math.sin(ang), wy = rx * Math.sin(ang) + ry * Math.cos(ang), r2 = Math.max(100, wx * wx + wy * wy);
        const acc = -k * th - c * om + gain * ((-(wx * ay - wy * ax) / r2 - alpha) * 180) / Math.PI; // inertia: it stays put as its joint is pushed or turned
        (om += acc * dt), (th = clamp(th + om * dt, -70, 70)), out.push([t, th]);
      }
    }
    put("rotation", out.map(([t, v], i) => [t, base[i] + v]));
    return ["rotation"];
  }

  if (kind === "settle") {
    const props = (o.props ?? ["x", "y", "rotation", "scale"]).filter((p) => L.keys[p]?.length && p in TOL);
    if (!props.length) throw new Error("settle springs the layer's own moves: key some first (x, y, rotation or scale)");
    const f = o.stiffness ?? 3.5, z = o.damping ?? 0.35, w = 2 * Math.PI * f;
    for (const p of props) {
      let v = at(L, p, t0), vel = 0;
      const out = ts.map((t) => { const s = [t, v]; vel += (w * w * (at(L, p, t) - v) - 2 * z * w * vel) / FPS, (v += vel / FPS); return s; });
      put(p, out);
    }
    return props;
  }

  if (kind === "sway") {
    const len = Math.max(10, Math.hypot(L.px ?? 0, L.py ?? 0)), T = 2 * Math.PI * Math.sqrt(len / G) * 2.2; // a drawn pendulum reads better a little slower than true
    const cycles = doc.loop ? Math.max(1, Math.round((D - t0) / T)) : (D - t0) / T, A = (o.amplitude ?? 10) * gain, base = at(L, "rotation", t0);
    put("rotation", ts.map((t) => { const u = (t - t0) / (D - t0 || 1); return [t, base + A * Math.sin(2 * Math.PI * cycles * u) * (doc.loop ? 1 : Math.exp(-3 * u))]; }));
    return ["rotation"];
  }
  throw new Error(`No simulation "${kind}". Kinds: ${Object.keys(SIMS).join(", ")}`);
}
