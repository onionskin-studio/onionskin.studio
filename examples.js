// Onionskin's house style, its example scenes and its motion presets (shared by the editor and the agent's MCP tools, like core.js).
import { layer, clean, at, clamp, matrix, uid } from "./core.js";

// ---- the house style: flat shapes, one ink line, a small palette ----
export const INK = "#2b2233", PAPER = "#f4efe6", SKIN = "#f2c4a0", RED = "#e4572e", BLUE = "#3a6ea5", GOLD = "#f3b33d", BLUSH = "#ef8f7e";
export const STYLE = `House style: flat fills (no gradients), one ink line (${INK}, strokeWidth 4, round) on every character part and none on shadows, blush or catchlights; palette paper ${PAPER} background, skin ${SKIN}, red ${RED}, blue ${BLUE}, gold ${GOLD} accent, blush ${BLUSH}; big heads (about 2/5 of the height), capsule limbs (rects with radius = half their width) that pivot at the joint, dot eyes with a white catchlight, a soft ink shadow (opacity 0.12) under anything on the ground.`;

const ink = { stroke: INK, strokeWidth: 4 }, flat = { strokeWidth: 0 };
const L = (type, id, props) => layer(type, { id, name: id, ...props });
// A limb: a capsule hanging from its joint (the pivot sits at its top end).
const limb = (id, parent, x, y, w, h, fill) => L("rect", id, { parent, x, y: y + h / 2, w, h, radius: w / 2, py: -h / 2 + w / 2, fill, ...ink });

// Pip, the house character: 240px tall standing on y=340, facing right (3/4). Its body's pivot is at its feet, so it squashes and leans from the ground.
export function pip(x = 320) {
  return [
    L("ellipse", "shadow", { x, y: 342, w: 120, h: 14, fill: INK, opacity: 0.12, ...flat }),
    limb("armB", "body", -28, -34, 18, 60, RED), L("ellipse", "handB", { parent: "armB", x: 0, y: 28, w: 22, h: 22, fill: SKIN, ...ink }),
    limb("legB", "body", -12, 28, 22, 58, BLUE), L("ellipse", "footB", { parent: "legB", x: 8, y: 24, w: 36, h: 18, fill: INK, ...ink }),
    limb("legF", "body", 14, 28, 22, 58, BLUE), L("ellipse", "footF", { parent: "legF", x: 8, y: 24, w: 36, h: 18, fill: INK, ...ink }),
    L("rect", "body", { x, y: 250, py: 90, w: 78, h: 86, radius: 34, fill: RED, ...ink }),
    limb("armF", "body", 32, -34, 18, 60, RED), L("ellipse", "handF", { parent: "armF", x: 0, y: 28, w: 22, h: 22, fill: SKIN, ...ink }),
    L("ellipse", "head", { parent: "body", x: 4, y: -96, py: 46, w: 116, h: 104, fill: SKIN, ...ink }),
    L("path", "hair", { parent: "head", x: 0, y: 0, d: "M -57 2 C -66 -48 -20 -64 10 -56 C 44 -50 64 -30 56 -2 C 40 -22 20 -30 -2 -24 C -12 -14 -30 -10 -38 -18 C -44 -6 -50 0 -57 2 Z", fill: INK, ...ink }),
    L("ellipse", "eyeB", { parent: "head", x: 4, y: 4, w: 11, h: 17, fill: INK, ...flat }), L("ellipse", "glintB", { parent: "eyeB", x: 2, y: -4, w: 4, h: 4, fill: "#ffffff", ...flat }),
    L("ellipse", "eyeF", { parent: "head", x: 34, y: 4, w: 11, h: 17, fill: INK, ...flat }), L("ellipse", "glintF", { parent: "eyeF", x: 2, y: -4, w: 4, h: 4, fill: "#ffffff", ...flat }),
    L("ellipse", "cheek", { parent: "head", x: 40, y: 24, w: 18, h: 10, fill: BLUSH, opacity: 0.8, ...flat }),
    L("path", "mouth", { parent: "head", x: 24, y: 28, d: "M -9 0 C -5 7 5 7 9 0", fillType: "none", ...ink }),
  ];
}
export const PIP_ROLES = { body: "body", head: "head", eyes: ["eyeB", "eyeF"], face: ["eyeB", "eyeF", "cheek", "mouth"], legF: "legF", legB: "legB", armF: "armF", armB: "armB", shadow: "shadow" };

// ---- motion presets: proven timings, as offsets from where the layer is when they start ----
// Each is { len (s), cycle? (repeats to the end of the scene), tracks: { role: { prop: [[t, offset, ease]] } } }; size scales the offsets (negative mirrors).
const EIO = "ease-in-out", EI = "ease-in", EO = "ease-out";
export const MOTIONS = {
  blink: { about: "a blink: closes in 2 frames, opens in 3. roles: eyes", len: 0.24, tracks: { eyes: { sy: [[0, 0], [0.08, -0.9, EI], [0.12, -0.9, "linear"], [0.24, 0, EO]] } } },
  bounce: { about: "a ball bounce cycle (1s; size 1 = a 190px drop): falls with ease-in, stretches, squashes on contact, rises with ease-out. roles: ball (pivot at its bottom; start it at the top), shadow", len: 1, cycle: true,
    tracks: { ball: { y: [[0, 0], [0.5, 190, EI], [1, 0, EO]], sy: [[0, 0], [0.4, 0.06, EI], [0.46, 0.22, EI], [0.5, -0.32, "linear"], [0.56, 0.16, "linear"], [0.66, 0, EO], [1, 0, "linear"]], sx: [[0, 0], [0.4, -0.05, EI], [0.46, -0.16, EI], [0.5, 0.36, "linear"], [0.56, -0.12, "linear"], [0.66, 0, EO], [1, 0, "linear"]] },
      shadow: { sx: [[0, -0.55], [0.5, 0, EI], [1, -0.55, EO]], opacity: [[0, -0.07], [0.5, 0.06, EI], [1, -0.07, EO]] } } },
  walk: { about: "a walk cycle in place (1s, 2 steps): legs swing from the hips, arms opposite, the body dips on each contact and rises on passing, the head lags. roles: body, head, legF, legB, armF, armB", len: 1, cycle: true,
    tracks: { legF: { rotation: [[0, -24], [0.5, 24, EIO], [1, -24, EIO]] }, legB: { rotation: [[0, 24], [0.5, -24, EIO], [1, 24, EIO]] },
      armF: { rotation: [[0, 22], [0.5, -22, EIO], [1, 22, EIO]] }, armB: { rotation: [[0, -22], [0.5, 22, EIO], [1, -22, EIO]] },
      body: { y: [[0, 6], [0.12, 8, EO], [0.25, -6, EIO], [0.5, 6, EI], [0.62, 8, EO], [0.75, -6, EIO], [1, 6, EI]], rotation: [[0, 2], [0.25, 3, EIO], [0.5, 2, EIO], [0.75, 3, EIO], [1, 2, EIO]] },
      head: { rotation: [[0, -1], [0.16, 2.5, EIO], [0.5, -1, EIO], [0.66, 2.5, EIO], [1, -1, EIO]] } } },
  head_turn: { about: "a look to the side (0.6s): a small anticipation the other way, the turn, a little overshoot, then it settles and holds. size 1 = 22px toward +x, -1 the other way. roles: head, face (the features slide across it)", len: 0.6,
    tracks: { head: { rotation: [[0, 0], [0.1, -2, EO], [0.36, 6, EIO], [0.6, 4, EO]] }, face: { x: [[0, 0], [0.1, -4, EO], [0.36, 26, EIO], [0.6, 22, EO]] } } },
  take: { about: "a surprised take (0.9s): anticipation crouch, a stretch up, arms fly up a beat late, eyes pop, then it settles and holds wide-eyed. roles: body (pivot at its feet), head, eyes, armF, armB", len: 0.9,
    tracks: { body: { sy: [[0, 0], [0.22, -0.12, EIO], [0.32, 0.14, EI], [0.5, -0.04, EO], [0.68, 0.02, EIO], [0.9, 0, EIO]], sx: [[0, 0], [0.22, 0.1, EIO], [0.32, -0.08, EI], [0.5, 0.03, EO], [0.68, 0, EIO]] },
      head: { y: [[0, 0], [0.24, 6, EIO], [0.36, -16, EI], [0.56, 3, EO], [0.74, 0, EIO]], rotation: [[0, 0], [0.24, 4, EIO], [0.36, -6, EI], [0.6, 0, EO]] },
      eyes: { sy: [[0, 0], [0.22, -0.6, EIO], [0.3, 0.7, EO], [0.9, 0.45, EIO]], sx: [[0, 0], [0.3, 0.5, EO], [0.9, 0.35, EIO]] },
      armF: { rotation: [[0, 0], [0.22, 12, EIO], [0.4, -150, EO], [0.58, -128, EIO], [0.9, -134, EIO]] }, armB: { rotation: [[0, 0], [0.22, -12, EIO], [0.42, 150, EO], [0.6, 128, EIO], [0.9, 134, EIO]] } } },
  impact: { about: "an anime hit (1s, timed on even frames so it reads on twos): a wind-up back, a smear drawing mid-strike (stretched along its travel), a squash on contact, then a recoil, a hold and a settle; the target is knocked back. size 1 = a 160px strike toward +x, -1 toward -x. It adds an editable Impact flash at the hit: a white frame with black speed lines, shown for 2 frames, once (never for someone who prefers reduced motion; don't repeat it more than twice a second). roles: striker (the fist, cue or ball that moves), target (optional)",
    len: 1, even: ["sx", "sy"], hit: 12 / 24,
    tracks: { striker: { x: [[0, 0], [6 / 24, -28, EO], [8 / 24, -30, "linear"], [12 / 24, 160, "linear"], [15 / 24, 148, EO], [24 / 24, 150, EIO]],
      sx: [[0, 0], [6 / 24, -0.1, EO], [8 / 24, -0.12, "linear"], [10 / 24, 0.8, EI], [12 / 24, -0.2, "linear"], [15 / 24, 0.05, EO], [20 / 24, 0, EIO]],
      sy: [[0, 0], [6 / 24, 0.08, EO], [8 / 24, 0.1, "linear"], [10 / 24, -0.35, EI], [12 / 24, 0.18, "linear"], [15 / 24, -0.03, EO], [20 / 24, 0, EIO]] },
      target: { x: [[0, 0], [12 / 24, 0, "linear"], [15 / 24, 56, EO], [24 / 24, 64, EO]], rotation: [[0, 0], [12 / 24, 0, "linear"], [15 / 24, 10, EO], [24 / 24, 5, EIO]],
        sx: [[0, 0], [12 / 24, 0, "linear"], [14 / 24, -0.22, "linear"], [16 / 24, 0.06, EO], [22 / 24, 0, EIO]], sy: [[0, 0], [12 / 24, 0, "linear"], [14 / 24, 0.18, "linear"], [16 / 24, -0.04, EO], [22 / 24, 0, EIO]] } } },
  idle: { about: "breathing (2s loop): the body swells a little and the head sways, a beat behind. roles: body, head", len: 2, cycle: true,
    tracks: { body: { sy: [[0, 0], [1, 0.025, EIO], [2, 0, EIO]] }, head: { rotation: [[0, 0], [0.25, 0, EIO], [1.25, -2.5, EIO], [2, 0, EIO]] } } },
};

// Apply a preset to doc (in place): roles map to layer ids (one or a list). Keys in the preset's span are replaced; the rest of each track stays.
export function applyMotion(doc, name, roles, t0 = 0, size = 1) {
  const M = MOTIONS[name];
  if (!M) throw new Error(`No motion "${name}". Motions: ${Object.keys(MOTIONS).join(", ")}`);
  const end = M.cycle ? doc.duration : Math.min(doc.duration, t0 + M.len), reps = M.cycle ? Math.max(1, Math.round((doc.duration - t0) / M.len)) : 1;
  for (const [role, tracks] of Object.entries(M.tracks)) {
    const ids = [roles?.[role] ?? []].flat();
    for (const id of ids) {
      const Ly = doc.layers.find((x) => x.id === id);
      if (!Ly) throw new Error(`No layer "${id}" for role ${role}`);
      for (const [p, keys] of Object.entries(tracks)) {
        const base = at(Ly, p, t0) ?? 1, old = (Ly.keys[p] ?? []).filter((k) => k.t < t0 - 1e-3 || k.t > end + 1e-3), out = [];
        for (let r = 0; r < reps; r++) for (const [t, v, ease] of keys) {
          const T = +(t0 + r * M.len + t).toFixed(3);
          if (T <= end + 1e-3 && !(r && t === 0)) out.push({ t: T, value: p === "opacity" ? clamp(base + v * Math.abs(size), 0, 1) : +(base + v * (M.even?.includes(p) ? Math.abs(size) : size)).toFixed(3), ease: ease ?? EIO });
        }
        Ly.keys[p] = [...old, ...out].sort((a, b) => a.t - b.t);
      }
    }
  }
  if (M.hit !== undefined) flash(doc, roles, t0 + M.hit, size);
  return doc;
}

// The impact frame: a white flash with black speed lines from the hit, for 2 frames, under the striker and target so they read against it.
function flash(doc, roles, t, size) {
  const S = doc.layers.find((x) => x.id === [roles.striker].flat()[0]), Tg = doc.layers.find((x) => x.id === [roles.target ?? []].flat()[0]);
  const top = (L) => { for (let n = 0; L?.parent && n < 30; n++) L = doc.layers.find((x) => x.id === L.parent) ?? L; return L; }, m = Tg ? matrix(doc, Tg, t) : null;
  const [x, y] = m ? [m[4], m[5]] : ((q) => [q[4] + 160 * size, q[5]])(matrix(doc, S, t)), far = 2 * Math.max(doc.w, doc.h), f = (v) => +v.toFixed(1);
  const lines = [...Array(28).keys()].map((i) => { const a = (i / 28) * 2 * Math.PI + ((i * 37) % 7) * 0.02, r0 = 70 + ((i * 53) % 5) * 14; return `M ${f(r0 * Math.cos(a))} ${f(r0 * Math.sin(a))} L ${f(far * Math.cos(a))} ${f(far * Math.sin(a))}`; }).join(" ");
  // a touch early, so a held frame (on twos) that lands on the hit already shows it
  const id = "flash" + uid(), on = +(t - 0.002).toFixed(4), off = +(t + 2 / 24 - 0.002).toFixed(4);
  const G = layer("group", { id, name: "Impact flash", x: f(x), y: f(y), opacity: 0, flash: true, keys: { opacity: [{ t: 0, value: 0, ease: "linear" }, { t: on, value: 1, ease: "steps(1)" }, { t: off, value: 0, ease: "steps(1)" }] } });
  const kids = [layer("rect", { id: id + "-bg", name: "Flash", parent: id, x: 0, y: 0, w: 3 * far, h: 3 * far, fill: "#ffffff", strokeWidth: 0, flash: true }),
    layer("path", { id: id + "-lines", name: "Speed lines", parent: id, x: 0, y: 0, d: lines, fillType: "none", stroke: "#111111", strokeWidth: 7, flash: true })];
  const under = Math.min(...[S, Tg].filter(Boolean).map((L) => doc.layers.indexOf(top(L))));
  doc.layers.splice(Number.isFinite(under) ? under : doc.layers.length, 0, G, ...kids);
}

// ---- the example scenes ----
const scene = (duration, layers, loop = true) => ({ w: 640, h: 400, bg: PAPER, duration, loop, layers });
const withPip = (duration, ...motions) => { const d = clean(scene(duration, pip(), !motions.some(([n]) => n === "take"))); for (const [n, t, s] of motions) applyMotion(d, n, PIP_ROLES, t, s); return d; };
export const EXAMPLES = {
  pip: { name: "Pip: the character rig", about: "the house character, rigged: body pivots at the feet, limbs at their joints, the face on the head; breathing and a blink", doc: () => withPip(2, ["idle", 0], ["blink", 1.2]) },
  bounce: { name: "Bouncing ball", about: "squash and stretch, ease-in falling and ease-out rising, the shadow growing on contact", doc: () => {
    const d = clean(scene(1, [L("rect", "ground", { x: 320, y: 352, w: 640, h: 24, fill: "#e6dccb", ...flat }), L("ellipse", "shadow", { x: 320, y: 342, w: 80, h: 12, fill: INK, opacity: 0.12, ...flat }),
      L("ellipse", "ball", { x: 320, y: 115, py: 35, w: 70, h: 70, fill: RED, ...ink }), L("path", "shine", { parent: "ball", x: -12, y: -12, d: "M -10 4 C -10 -4 -4 -10 4 -10", fillType: "none", stroke: "#ffffff", strokeWidth: 4 })]));
    return applyMotion(d, "bounce", { ball: "ball", shadow: "shadow" }); } },
  walk: { name: "Walk cycle", about: "Pip walking in place: opposite arms and legs, the body dips on contact, the head lags", doc: () => withPip(1, ["walk", 0]) },
  head_turn: { name: "Head turn", about: "Pip looks one way, blinks, then looks back: anticipation, overshoot and a settle, the features sliding across the head", doc: () => withPip(2.4, ["head_turn", 0.3, -1], ["blink", 0.55], ["head_turn", 1.4, 1], ["blink", 1.55]) },
  take: { name: "Surprised take", about: "anticipation crouch, a stretch up, eyes pop, settle and hold", doc: () => withPip(2, ["blink", 0.2], ["take", 0.6]) },
};
