// The agent's manual, read on demand with the guide tool (like `man`), so the instructions every turn carries stay short.
import { EXAMPLES, MOTIONS, STYLE } from "../../examples.js";
import { SIMS } from "../../physics.js";
import { EASE_LIST } from "../../core.js";
import { FAMILIES } from "../../fonts.js";

export const GUIDE = {
  layers: `The scene: w×h canvas (640×400 unless set_scene sizes it), duration (s), loop, background, and layers bottom to top.
A layer: id, type (rect, ellipse, path, text, image), x/y (its centre, px), w/h, rotation (degrees), scale, opacity (0-1), fill/stroke (#rrggbb), strokeWidth, hidden.
- sx/sy: squash and stretch along its own axes (1 = none); keep the volume (sx·sy ≈ 1).
- px/py: the pivot, in its own coordinates: it turns and scales about (px, py), e.g. an arm's shoulder end, a body's feet.
- parent: the id it is attached to ("" for none): its x/y/rotation/scale are then relative to the parent's centre and it moves with it; its opacity multiplies with the parent's (fade a card and its label fades too).
- text layers: text (\\n for a new line), size (px), font (${Object.keys(FAMILIES).join(", ")}, or a font the user uploaded: see the scene's fonts), weight (400-700; 100-900 for an uploaded font that has it), lineHeight (× size, default 1.2), letterSpacing (px), align (left, center, right), wrap (true: lines break at the layer's width w, like a text box; false: the box fits the text). x/y is the text box's centre. Text is drawn as outlines from the font files, identical in the editor, your pictures and every export; a missing font, weight or character is drawn with a fallback and reported with the picture.
- d for paths (SVG path data around (0,0) = its x/y; reshape with sculpt (push and pull like clay, in canvas px; turns a rect or ellipse into a path) or edit_path (point by point) rather than rewriting d); radius for rect corners, or radii [top left, top right, bottom right, bottom left] for each its own (a tab: [12, 12, 0, 0]).
- Simple shapes need no path data: a path with points [[x, y], …] (closed: true for a polygon; open for a line or arrow), or sides (a regular polygon fitting w × h).
- Logos and marks: set_reference to the image first (the critique then compares against it); block it in with a few shapes, then shape them with sculpt and edit_path instead of guessing coordinates; check it at the size it's used (render_frames layer + size). Pixel art (or any picture you want as shapes): set_reference to it, then trace_pixels makes a pixel grid of it, one path per colour in a group.
- Animating one copy of a component (not the main): give the instance layer its own keys (x, y, scale, rotation, opacity); the main's motion plays in every copy, still holds a copy at a pose.
- fillType: solid, linear or radial (gradient from fill to fill2), none (outline only); angle (linear, 90 = fill at top); gx/gy (radial highlight offset, -0.5..0.5); blur (soft edge px).
- z, rx, ry: depth and tilt (2.5D, guide depth).
- group: a layer that draws nothing; what's attached to it moves, turns, scales, fades and animates with it (a card and its contents, a character's head).
add_layers builds many at once (give ids so later items can use them as parent); edit_layer changes one; remove_layers deletes several (each with what's attached to it); move_layer restacks.`,

  keys: `x, y, rotation, scale, sx, sy, opacity, fill and d can be animated: keys[prop] = [{t (seconds), value, ease}].
- ease is the curve INTO that key: ${EASE_LIST.slice(0, 8).join(", ")}, steps(n) or cubic-bezier(x1,y1,x2,y2).
- Before the first key a track holds its value, after the last the last one. A loop should end where it starts.
- Path keys morph when they share the same commands (same letters, same count of numbers).
- set_keyframes replaces a whole track (keys: [] removes it); edit_layer with at sets one key; set_scene retime stretches every key to a new duration; start_over clears all motion.`,

  rigging: `Start characters from an example (new_scene example) rather than a blank canvas: ${Object.entries(EXAMPLES).map(([k, x]) => `${k}: ${x.about}`).join("; ")}.
Bodies aren't circles: start from an ellipse, then sculpt it (a waist pushed in, a belly or chest pulled out, a head's jaw and cheeks) until it has a silhouette.
Hand-build a rig with add_layers in one call: body, then the head (parent: body) with the face parts on it (parent: head); each limb a capsule whose pivot (px/py) sits at its joint, parented to the body. The body's pivot at its feet, so it squashes from the ground.
Animate pose to pose, then offset the parts: the body leads; head, arms and hair follow 2-4 frames later, overshoot, settle. Move rigs with apply_motion presets (guide motions) and physics (guide physics) rather than guessed keys.
Arms and legs that reach: build them as two bones (upper attached to the body, pivot at the shoulder; lower attached to the upper, pivot at the elbow) and use reach to aim the hand at a prop or a point: it bakes rotations only, so the limb keeps its length (never morph an arm's path to move it: it stretches and pinches). Give elbow limits for a natural range, and attach a held prop to the lower bone once it's in the hand.`,

  motions: `apply_motion keys a proven motion onto a rig. roles map each role to a layer id (or a list); roles left out are skipped. Values are offsets from where each layer is at \`at\`; size scales them (negative mirrors). Cycles repeat to the end of the scene; keys already in the span are replaced. Tune after with set_keyframes.
${Object.entries(MOTIONS).map(([k, m]) => `- ${k}: ${m.about}`).join("\n")}`,

  physics: `simulate: physics instead of guessed keys. It runs the simulation and bakes it into the layer's keyframes (replacing those tracks), so it can be tuned, critiqued and exported like anything else. Use it for anything that should feel physical.
${Object.entries(SIMS).map(([k, v]) => `- ${k}: ${v}`).join("\n")}
Options: at (start, s), amount (0-3 strength, default 1; for hair and ears 0.6-1 keeps them on the head), vx/vy (px/s), bounce (0-0.95) and ground (floor y) for drop; stiffness (Hz, default 2.5 follow, 3.5 settle) and damping (0-1) for springs; amplitude (degrees) for sway; props for settle.
Order: block the main motion first (keys or apply_motion), then follow on the parts that hang off it; settle last.`,

  critique: `Critique is what Onionskin is for. Design comes before motion: after drawing (or when asked how it looks) run critique_design rounds, fixing between them, until every score is 8+; then animate. After animating, or when asked, run critique rounds.
Each round returns the work as images and a different lens (describe and analyse, interpret, judge, then a studio crit): at least 3 rounds; act on each in full (every failing thing, each fix checked in the picture it returns, again or undo until it lands); start_over when it's beyond saving. Finally tell the user, briefly, the scores round by round and what you changed. They can undo any step in the editor.
To critique one part (a component, a group, the nav, one card), pass layer: the picture is cropped to it and the round judges just that part; render_frames takes layer too. Use it for detail the whole frame is too small to show.
Principles to reach for: slow in and slow out, arcs, anticipation, follow-through and overshoot, squash and stretch (sx/sy, keeping the volume), timing that gives weight, holds so a pose reads, staging with one clear focus, secondary action.`,

  style: `Work from reference, not memory. If the scene has a reference picture (set_reference, or one the user chose in the editor), you're working toward it; if the user describes a look, find a picture of it and set it. Otherwise use the house style:
${STYLE}`,

  depth: `2.5D, like After Effects' 3D layers: flat layers placed and turned in space, seen through a perspective camera.
- z: depth in px, positive toward the viewer: nearer layers draw bigger, move more (parallax) and in front (layers sort by their top parent's depth, so a character keeps its own stacking).
- rx, ry: tilt in degrees about the layer's horizontal and vertical axes (a card flip is ry 0 → 180; past 90 you see it mirrored). Children tilt with their parent.
- A camera (add_layers type camera; it draws nothing): x/y is the point it looks at (mid-canvas by default), z dollies in (+) or out, rx/ry orbit around the point, rotation rolls, scale zooms. Animate it with keys like any layer. A top-level layer with fixed: true ignores the camera (a wordmark or caption that stays put while the scene moves).
- A camera attached to a layer (parent: a rect with clip: true, a group, a component's main) is that layer's own: it moves only what else is attached there, its x/y relative to that layer (0, 0 shows it as laid out), for a shot inside a card or a component that keeps working while the page scrolls. The page's camera is the one attached to nothing.
- clip: true on a rect, ellipse or path crops everything attached to it to its shape (CSS overflow: hidden): a card's own shot, a carousel, an image crop.
- Perspective distance is 1.5× the canvas's longer side. Big tilts are approximate (no keystone across one layer), so keep a tilted layer modest in size or tilt below about 60° unless it's flipping.
Uses: parallax layers (background z -400, foreground +150, then pan the camera's x), cards fanning or flipping, a slow orbit for an establishing shot, UI cards tilting toward the pointer. export_css carries z and tilt (the camera isn't exported).`,
  components: `Components make a design system: a main component is a layer plus what is attached to it (a button: its rect and label; a card; a nav; a character's head), and instances are copies that follow it. Change the main (shape, colour, motion) and every copy updates, on every page of the file.
- make_component layer: makes it a main (returns its component id and its parts' ids). Build it first with add_layers: a top layer with the others attached, or a group (type "group": draws nothing, x/y its origin) with the parts attached to it.
- A copy: add_layers type "instance", props component (the id), x/y (where its top layer's centre goes), scale/rotation/opacity like any layer, start (s: its motion starts later, for staggering a list), still (s: the copy plays its component's motion up to then and holds that pose; set it to the end of an entrance so a copy on a board or in a layout shows fully, not hidden at its start), overrides {partId: {text, fill, hidden}} for what differs ("Start free" vs "Watch a critique").
- Libraries share components across files: publish_library publishes a file's components (again for a new version); libraries lists them; place one anywhere with add_layers type instance, props component (its id). The user accepts newer versions in the editor.
- Auto layout: give a rect or group flow "row" or "col" (with gap, pad, padY, flowAlign; fixW/fixH keep a side's size) and its attached layers line up and it hugs them, growing right and down, so a button grows with its label in every copy. Mark a part free to leave it out (a ripple). Text in a flow should not wrap.
- Variants: components named "Set / Variant" form a set; name them like Figma's, "Button / Type=Primary, Size=Small", and the editor picks each property on its own; switch a copy between them with edit_layer props component (another id of the set). Its text overrides follow by part name.
- get_scene lists the scene's components and their parts. Delete a copy with remove_layers; the user can also detach one into plain layers.
- Colour variables: set_colors {accent: "#ea5a26", surface: …} names the file's palette; link a layer to one with edit_layer props fillVar / strokeVar (in a main, so its copies follow). Changing a colour repaints every linked layer in every frame of the file; export_css gives them as CSS variables. A design system should use them for every colour.
Use components for anything that repeats (buttons, cards, list rows, nav items, icons) and keep the variants as overrides, so one fix to the main lands everywhere.`,
  ui: `Website and app motion (the user designing a UI before building it): set_scene ui: true with the screen's size (phone 390×844, tablet 834×1194, desktop 1440×900). Wireframe in flat greys at real proportions: one grid, spacing in multiples of 8 px, touch targets 44 px+, one accent at most.
Smart guides: in a ui scene an edit answers with numbers, not a picture: for each layer it changed (and its parts), its box, inParent (padding [top, right, bottom, left]; dx/dy: how far its centre is off its parent's), nearMiss (an edge or centre a few px off a neighbour's, or off a centre line its neighbours share: move it by -off), gaps to its neighbours, rhythm (uneven gaps in a row or column) and issues (overflow, overlap, offFrame). Fix what they flag; snap: true moves a near miss onto its guide for you. A part of a copy ("copy/part") is fixed in its component, or with the copy's overrides. Something centred that hugs its content (a button, a badge, a pill under a centred title): set growCenter on it (or on its copy) so it grows evenly from its centre and a new label can't push it off; turning it on doesn't move it. check_layout runs the same checks over a whole frame: before a critique and after a batch of edits. Pass look: true when you need to see it (colour, type, taste); the critiques still show pictures.
onion_skin shows motion the way an animator reads an onion skin, in numbers: ghosts and their spacing, the ease (where it's fastest), overshoot, swings that settle, arcs, holds and the choreography (stagger, lockstep). Motion edits answer with it for what they changed; read it before asking for frames, and check what you meant: ease-out landings, a stagger rather than lockstep, swings that shrink.
UI motion is fast: 150-250 ms for small things, 250-400 ms for panels and pages; entering eases out, leaving eases in and runs about a third faster; things come from where they belong; related items stagger 30-60 ms; no squash, bounce or characters on functional parts; settle (guide physics) gives a natural landing. The critiques judge ui scenes as UI.
export_css gives the motion as CSS @keyframes, one class per layer (translate is an offset from where it starts): hand it to the user in a code block. share_link publishes a link anyone can watch.`,
};
