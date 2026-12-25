// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): hair as it is worn (used by viewer.js between viewer-fit.js's comb and its settling).
//
// The files hold every strand as it hangs straight down from its root, through the face if need be, evenly spread like the
// threads of a curtain, and without the waves the game puts in when it draws it. Worn hair is parted, falls to the sides of
// the face, gathers in locks and stands off the neck. styled() does that to the strands of a style in place, in the files'
// own space:
//   back    what the game ties back and the file lets hang over the forehead goes the way of the hair beside it
//   braid   what is a braid in the game and a few loose threads in the file is plaited
//   part    what hangs in front of the face goes round the head to its own side; a fringe is cut above the eyes, in points
//   frame   what grows at the front falls from the parting over the temples, not straight back along the skull
//   down    along the hairline short soft hairs lie on the skin, so the hair doesn't begin at a line like a wig's
//   lock    each strand goes part of the way to one of a few hundred that lead, more and more towards its end
//   full    hair stands up a little from the skull, and from the ears down it spreads outwards, its outer strands most
//   wave    each lock swings a little on its way, no two alike; the styles in WORN as much as the game shows them to
// Braids, buns and tight curls are left alone (they turn more than STYLE.tight on their way). No DOM, no three.js.
export const NAME = 'viewer-style';
export const STYLE = Object.freeze({
  tight: 34, long: 0.11,                                                    // radians a metre from which on a group is left alone; the shortest strand that hangs
  brow: 0.030, mouth: -0.066, open: 0.80, band: 1.36, short: -0.05,         // heights from the eyes; how far to the side the face is free, and the band the strands go into (radians); the lowest end of what is a fringe
  points: 0.17,                                                             // a fringe ends in points this far apart (radians)
  front: 0.75, frame: 0.9, arc: 0.62,                                       // what grows this near to the front (radians) falls over the temples, by this share, and in an arc: to the side first, then down
  lift: 0.0095, soon: 0.014,                                                 // how far the outer hair stands up from the skull, and how far from its root it does
  down: 6,                                                                  // soft short hairs for every 3 mm of the hairline
  full: 0.030, from: 0.0, to: -0.2,                                         // how far more it stands off the neck, between which heights it gets there
  locks: 620, lock: 0.62, start: 0.12,                                      // how many locks a full head of hair has, how much of the way to its lead a strand goes, and from where on
  wave: Object.freeze([0.0028, 0.11]), round: 0.7,                          // how far a lock swings and over what length (metres); 1: round like a spring, 0: flat
});

// what the game's barber shows of a style and its file does not, by the number of its model. wave, round, full, from, locks,
// lock, start, open: as above; back, drop, braid: the strand groups that are tied back, that aren't there, that are a braid on
// each side; keep: those that lie as they should already; twin: those that are on the other side too; side: where a long fringe goes (1: her left); bangs: how far to the
// sides a fringe reaches that the file hasn't got; loose: how many threads hang at each temple; curl: a curl on the forehead
export const WORN = Object.freeze({
  '1f496f23cc8de840': {wave: [0.007, 0.095], lock: 0.55},                                                             // shoulder length, wavy, side part
  '7888854832fe036d': {wave: [0.009, 0.12], lock: 0.55},                                                              // long, wavy, side part
  '215335fe76cf7213': {wave: [0.011, 0.062], round: 0.9, locks: 420, lock: 0.5, full: 0.034},                         // beachy waves of the nineties
  'eddbdd0766d3476c': {wave: [0.007, 0.075], lock: 0.5, drop: [8], braid: [0]},                                       // beachy waves, a thin braid on each side
  '3dde3871f802fa51': {wave: [0.012, 0.085], round: 0.9, locks: 420, lock: 0.5, full: 0.05, from: 0.05, to: -0.12},   // voluminous curls
  'ab0d25a16723552c': {wave: [0.008, 0.065], lock: 0.55},                                                             // wavy topknot
  'dba56f30c792b3f4': {few: 200},                                                                                     // big loose curls: a hair that falls over the brow
  'ea1885aab2f4e2a3': {keep: [4]},                                                                                    // straight, middle part, clipped back: the short hairs at its edge
  '2c16103bde9d60a6': {wave: [0.005, 0.10], bangs: 0.62},                                                             // long, wavy, choppy bangs
  '73c4f48dea48b35b': {wave: [0.0075, 0.030], round: 1, locks: 260, lock: 0.8, start: 0.02},                          // long curly ponytail
  'aa495814bccb6db9': {wave: [0.010, 0.075], lock: 0.5, braid: [3]},                                                  // wavy high ponytail, braids
  'dbf78c1832c5ee4c': {wave: [0.007, 0.085], lock: 0.5},                                                              // wavy ponytail
  '49f61b31033f3e58': {wave: [0.008, 0.05], round: 0.9, locks: 300},                                                  // wavy high ponytail
  '11670db5733b2eeb': {wave: [0.007, 0.08]},                                                                          // long, wavy, loose bun
  '4b49821914f95f38': {wave: [0.009, 0.042], round: 1, locks: 260, lock: 0.6, full: 0.036},                           // curly bob, side part
  'a180757adf015c64': {wave: [0.004, 0.08]},                                                                          // tousled lob, bangs
  '50bc25446601d069': {wave: [0.004, 0.12]},                                                                          // the Cecilia chop
  '5f77ec49eb26901e': {wave: [0.008, 0.034], round: 1, locks: 90, lock: 0.8, start: 0.02},                            // loose bun, stray curls
  '180abf3e29ede8e6': {back: [0]},                                                                                    // sleek bun
  '4a48f154d5a64b4b': {back: [0, 1], twin: [5]},                                                                      // twin buns
  '9b67af7931a29b80': {back: [0], side: {3: 1}, open: 0.62},                                                          // bun, a fringe on one side
  'b0f7c9f880055f78': {drop: [6], loose: 26},                                                                         // straight high ponytail (the file has a strip across the brows)
  'fdc5b01d776cb6ff': {drop: [0], curl: 0},                                                                           // bun, forehead curl
});
// cuts the game's barber shaves close to the skin, whose files hold hair as long as a finger is wide: how much of it is left (metres).
// own: the hair in Jason's own files, which is the first of them
export const SHAVED = Object.freeze({'5839b4abae4b8300': 0.0018, own: 0.0018});
// cuts of Jason's whose files leave the crown bare, where the game has short hair painted: his own stays on under them (viewer.js hairCover)
export const UNDER = Object.freeze(['ae893a57', 'a16f66bc']);
export function shave(THREE, lines, index, left) {
  const v = new THREE.Vector3(), r = new THREE.Vector3();
  let n = 0;
  for (const o of lines) {
    const pos = o.geometry?.getAttribute('position'), idx = pos && index(o), segs = idx ? idx.length >> 1 : 0;
    for (let s = 0, from = 0; s < segs; s++) {
      if (s + 1 < segs && idx[s * 2 + 2] === idx[s * 2 + 1]) continue;
      let long = 0;
      const at = [idx[from * 2]];
      for (let k = from; k <= s; k++) { const a = idx[k * 2], b = idx[k * 2 + 1]; at.push(b); long += r.fromBufferAttribute(pos, a).distanceTo(v.fromBufferAttribute(pos, b)); }
      const f = Math.min(1, left * (0.7 + 0.6 * chance(from + 5)) / Math.max(1e-6, long));
      r.fromBufferAttribute(pos, at[0]);
      for (let k = 1; k < at.length; k++) { v.fromBufferAttribute(pos, at[k]).sub(r).multiplyScalar(f).add(r); pos.setXYZ(at[k], v.x, v.y, v.z); }
      from = s + 1; n++;
    }
    o.geometry?.boundingSphere && (o.geometry.boundingSphere = null);
  }
  return n;
}
const smooth = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const chance = n => { let x = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); x = Math.imul(x ^ (x >>> 12), 0x297a2d39); return ((x ^ (x >>> 15)) >>> 0) / 4294967296; };

// the longest piece of a strand that still shows a style's waves (metres), or undefined
export const pieceOf = key => { const w = WORN[key]?.wave; return w && w[0] > 0.0045 ? w[1] / 7 : undefined; };

// groups: the strands of each line object, [{p: Float32Array of points from the root on}]; head: viewer-fit.js headShape();
// eye: where the character's left eye is; key: the number of the style's model; few: as in strays(). Answers {back, parted, cut, locks, few, last}
export async function styled(groups, head, {eye, key = '', few = 0, yieldFn = async () => {}, look = {...STYLE, ...WORN[key]}} = {}) {
  const out = {back: 0, parted: 0, cut: 0, locks: 0}, zc = eye[2] - 0.083, all = [], go = g => (look.side || {})[g] || 0;
  for (const g of look.drop || []) if (groups[g]) groups[g].length = 0;
  for (const g of look.twin || []) for (const s of (groups[g] || []).slice()) groups[g].push({...s, p: s.p.map((x, i) => (i % 3 ? x : -x))});
  for (const g of look.braid || []) if (groups[g]) plait(groups[g], head, eye, zc, look);
  if (look.curl != null) curl(groups, head, eye, zc);
  const bend = groups.map(turns);
  if (look.back) out.back = await tieBack(look.back.map(g => groups[g] || []), groups.filter((l, g) => !look.back.includes(g) && bend[g] < look.tight).map(l => l.filter(s => lies(s, head, eye) && s.p[s.p.length - 1] < eye[2] - 0.1)), yieldFn);
  for (let g = 0; g < groups.length; g++) if (bend[g] < look.tight && !look.keep?.includes(g)) for (const s of groups[g]) { s.of = g; s.to = go(g); all.push(s); }
  if (look.bangs || look.loose) letFall(all, head, eye, zc, look);
  // the length along each strand
  for (let i = 0; i < all.length; i++) {
    const s = all[i], {p} = s, n = p.length / 3, l = s.l = new Float32Array(n);
    for (let k = 1; k < n; k++) l[k] = l[k - 1] + Math.hypot(p[k * 3] - p[k * 3 - 3], p[k * 3 + 1] - p[k * 3 - 2], p[k * 3 + 2] - p[k * 3 - 1]);
    s.id = i;
    if (i % 4000 === 3999) await yieldFn();
  }
  // what hangs over the face: a fringe, if more of a group ends there than falls past it (and not just a few hairs); else it is parted
  const face = [], ends = groups.map(() => -30);
  for (const s of all) { const mean = s.laid ? null : over(s, eye, zc, look); if (mean == null) continue; face.push([s, mean]); ends[s.of] += !s.to && s.p[s.p.length - 2] > eye[1] + look.short ? 1 : -1; }
  for (let i = 0; i < face.length; i++) {
    const [s, mean] = face[i];
    if (!s.to && ends[s.of] > 0 && s.p[s.p.length - 2] > eye[1] + look.short) { fringe(s, mean, eye, zc, look); out.cut++; } else if (part(s, mean, head, eye, zc, look, s.to)) out.parted++;
    if (i % 1500 === 1499) await yieldFn();
  }
  const hang = all.filter(s => s.l[s.l.length - 1] > look.long && !lies(s, head, eye));
  if (look.frame) for (let i = 0; i < hang.length; i++) { if (!hang[i].laid) frame(hang[i], head, eye, zc, look); if (i % 2000 === 1999) await yieldFn(); }
  if (look.down) down(all, groups, head, eye, zc, look);
  out.locks = await gather(hang, look, yieldFn);
  for (let i = 0; i < hang.length; i++) { spread(hang[i], head, eye, zc, look); if (i % 2000 === 1999) await yieldFn(); }
  for (const s of all) { delete s.l; delete s.id; delete s.lead; delete s.to; delete s.of; delete s.laid; }
  if (few) { const pass = high => strays(groups, eye, zc, look.few || few, high); out.few = pass(0.06) + pass(0.069); out.last = () => pass(0.069); }      // (last: once more, when loose hair has come down)
  return out;
}

// single hairs that end up across the forehead (long ones that fly over the head, a few of the hairline's) look like scratches there: left out, up to `few` of
// them. More than that is a fringe. high: how far over the eyes the forehead ends (metres)
function strays(groups, eye, zc, few, high) {
  const over = groups.map(l => l.filter(({p}) => {
    let long = 0, on = false;
    for (let k = 3; k < p.length; k += 3) {
      long += Math.hypot(p[k] - p[k - 3], p[k + 1] - p[k - 2], p[k + 2] - p[k - 1]);
      for (let t = 0; t < 1 && !on; t += 0.25) { const y = mix(p[k + 1], p[k - 2], t); on = y < p[1] - 0.004 && y > eye[1] - 0.02 && y < eye[1] + high && Math.abs(mix(p[k], p[k - 3], t)) < 0.055 && mix(p[k + 2], p[k - 1], t) - zc > 0.05; }
    }
    return on && long > 0.035;
  })), n = over.reduce((a, l) => a + l.length, 0);
  if (!n || n > few) return 0;
  over.forEach((l, g) => { if (l.length) { const gone = new Set(l), left = groups[g].filter(s => !gone.has(s)); groups[g].length = 0; for (const s of left) groups[g].push(s); } });
  return n;
}

// how much the strands of a group turn on their way, radians a metre
function turns(l) {
  let turn = 0, run = 0;
  for (let i = 0; i < l.length; i += Math.max(1, l.length >> 9)) {
    const {p} = l[i];
    for (let k = 3; k + 3 < p.length; k += 3) {
      const ax = p[k] - p[k - 3], ay = p[k + 1] - p[k - 2], az = p[k + 2] - p[k - 1], bx = p[k + 3] - p[k], by = p[k + 4] - p[k + 1], bz = p[k + 5] - p[k + 2], a = Math.hypot(ax, ay, az), b = Math.hypot(bx, by, bz);
      if (a * b > 1e-12) { turn += Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by + az * bz) / (a * b)))); run += b; }
    }
  }
  return run ? turn / run : 0;
}

// a strand that lies on the skull all the way (on its way to a bun or a tie)
function lies({p}, head, eye) {
  const n = p.length / 3;
  if (p[n * 3 - 2] < eye[1] - 0.09) return false;
  for (let k = 1; k < n; k += Math.max(1, n >> 3)) if (!(head.at(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]) < 0.02)) return false;
  return true;
}

// strands that are tied back go the way of the one beside them that is, on either side of the head
async function tieBack(lists, others, yieldFn) {
  const C = 0.01, cells = new Map(), at = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0;
  for (const l of others) for (const s of l) for (const side of [1, -1]) { const k = at(Math.floor(s.p[0] * side / C), Math.floor(s.p[1] / C), Math.floor(s.p[2] / C)), c = cells.get(k); if (c) c.push([s.p, side]); else cells.set(k, [[s.p, side]]); }
  let n = 0;
  for (const l of lists) for (const {p} of l) {
    const [x, y, z] = [0, 1, 2].map(e => Math.floor(p[e] / C));
    let best = null, side = 1, least = Infinity;
    for (let r = 0; r < 6 && !best; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
      if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
      for (const [q, m] of cells.get(at(x + i, y + j, z + k)) || []) { const d = (q[0] * m - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (d < least) { least = d; best = q; side = m; } }
    }
    if (!best) continue;
    const end = p.length / 3 - 1, to = best.length / 3 - 1, o = [p[0] - best[0] * side, p[1] - best[1], p[2] - best[2]];
    for (let k = 1; k <= end; k++) {
      const t = k / end * to, h = Math.min(to - 1, Math.floor(t)), keep = 1 - smooth(k / end * 1.7);
      for (let e = 0; e < 3; e++) p[k * 3 + e] = mix(best[h * 3 + e], best[h * 3 + 3 + e], t - h) * (e ? 1 : side) + o[e] * keep;
    }
    if ((++n & 511) === 0) await yieldFn();
  }
  return n;
}

// where in front of the face a strand hangs (radians to her left), or null when it doesn't
function over({p}, eye, zc, look) {
  const n = p.length / 3, brow = eye[1] + look.brow, mouth = eye[1] + look.mouth;
  if (p[1] < eye[1] || p[n * 3 - 2] > brow) return null;
  let sum = 0, num = 0, least = Infinity;
  for (let k = 1; k < n; k++) {
    const y = p[k * 3 + 1], z = p[k * 3 + 2] - zc;
    if (y > brow || y < mouth) continue;
    const a = Math.atan2(p[k * 3], z); sum += a; num++; least = Math.min(least, Math.abs(a));
  }
  return num && least < look.open ? sum / num : null;
}

// a strand in front of the face goes round the head to its own side, or the one it has to go to
function part(s, mean, head, eye, zc, look, to = 0) {
  const {p, l} = s, n = l.length, brow = eye[1] + look.brow, mouth = eye[1] + look.mouth;
  const side = to || (Math.abs(mean) > 0.09 ? Math.sign(mean) : Math.sign(Math.atan2(p[0], p[2] - zc) || chance(s.id) - 0.5)), was = mean * side;
  if (was > look.band) return false;
  // where it goes: the band beside the face takes what hung in front of it, in the same order from the front backwards
  const goal = look.open + (look.band - look.open) * Math.max(0, was) / look.band, by = (goal - was) * side, y0 = p[1], fall = Math.max(0.02, y0 - brow), q = new Float32Array(n * 3);
  let dx = 0, dz = 0, below = false;
  q[0] = p[0]; q[1] = p[1]; q[2] = p[2];
  for (let k = 1; k < n; k++) {
    const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2];
    if (!below) {
      const a = by * smooth(Math.pow(Math.max(0, y0 - y) / fall, 0.8)), c = Math.cos(a), e = Math.sin(a), d0 = Math.min(0.03, head.at(x, y, z));
      let X = x * c + (z - zc) * e, Z = (z - zc) * c - x * e + zc;
      for (let turn = 0; turn < 2; turn++) { const d = head.at(X, y, Z); if (!(d < Infinity)) break; const m = Math.max(0.002, d0) - d; X += head.n[0] * m; Z += head.n[2] * m; }
      dx = X - x; dz = Z - z;
      if (y < mouth) below = true;
    }
    q[k * 3] = x + dx; q[k * 3 + 1] = y; q[k * 3 + 2] = z + dz;
  }
  // (as long as it was: it ends higher by what the way round took)
  follow(p, q, l);
  return true;
}
// p goes along the line q as far as it is long
function follow(p, q, l) {
  const n = l.length, way = {p: q, l: new Float32Array(n)}, at = [0, 0, 0];
  for (let k = 1; k < n; k++) way.l[k] = way.l[k - 1] + Math.hypot(q[k * 3] - q[k * 3 - 3], q[k * 3 + 1] - q[k * 3 - 2], q[k * 3 + 2] - q[k * 3 - 1]);
  for (let k = 1; k < n; k++) { place(way, Math.min(l[k], way.l[n - 1]), at); p[k * 3] = at[0]; p[k * 3 + 1] = at[1]; p[k * 3 + 2] = at[2]; }
}

// a strand that grows at the front goes down from its root in a slant, to where it passes the eyes
function frame(s, head, eye, zc, look) {
  const {p, l} = s, n = l.length, a0 = Math.atan2(p[0], p[2] - zc), y0 = p[1], share = look.frame * (1 - 0.6 * chance(s.id * 31 + 6) ** 2) * smooth((p[2] - zc - 0.022) / 0.03) * smooth((look.front + 0.25 - Math.abs(a0)) / 0.25);
  if (!(share > 0.02) || y0 < eye[1] + 0.045 || p[n * 3 - 2] > eye[1] - 0.03) return;
  let k = 1;
  while (k < n - 1 && p[k * 3 + 1] > eye[1]) k++;
  const a1 = Math.atan2(p[k * 3], p[k * 3 + 2] - zc);
  if (Math.abs(a1) < 0.5 || a1 * a0 < -0.02) return;
  const q = p.slice();
  for (let i = 1; i < k; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = Math.atan2(x, z - zc), f = Math.max(0, Math.min(1, (y0 - y) / (y0 - eye[1]))), b = a + (mix(a0, a1, Math.pow(f, look.arc)) - a) * share, d0 = Math.max(0.002, Math.min(0.012, head.at(x, y, z)));
    if (Math.abs(b) > Math.abs(a)) continue;
    const ux = Math.sin(b), uz = Math.cos(b);
    let r = Math.hypot(x, z - zc);
    for (let turn = 0; turn < 4; turn++) { const d = head.at(ux * r, y, zc + uz * r); if (!(d < Infinity)) break; const by = (d0 - d) / Math.max(0.4, head.n[0] * ux + head.n[2] * uz); r += Math.max(-0.02, Math.min(0.02, by)); if (Math.abs(by) < 0.0004) break; }
    q[i * 3] = ux * r; q[i * 3 + 2] = zc + uz * r;
  }
  follow(p, q, l);
}

// the soft short hairs along the hairline: they go the way of the strand beside them, close to the skin
function down(all, groups, head, eye, zc, look) {
  const STEP = 0.034, edge = new Map(), v = [0, 0, 0], M = 7;
  for (const s of all) {
    const {p} = s, a = Math.atan2(p[0], p[2] - zc);
    if (Math.abs(a) > 1.3 || p[1] < eye[1] + 0.012 || s.l[s.l.length - 1] < 0.02) continue;
    const i = Math.round(a / STEP), l = edge.get(i);
    if (!l) edge.set(i, [s]); else { l.push(s); if (l.length > 24) { l.sort((x, y) => x.p[1] - y.p[1]); l.length = 12; } }
  }
  for (const [i, l] of edge) {
    if (l.length < 6) continue;
    l.sort((x, y) => x.p[1] - y.p[1]);
    for (let j = 0; j < look.down; j++) {
      const n = (i + 99) * 64 + j, from = l[2 + Math.floor(chance(n) * Math.min(9, l.length - 2))], {l: run, id, lead, to, of, laid, ...own} = from, long = Math.min(run[run.length - 1], 0.008 + 0.017 * chance(n + 5000)), p = new Float32Array(M * 3);
      const a0 = Math.atan2(from.p[0], from.p[2] - zc) + (chance(n + 9000) - 0.5) * STEP, r0 = Math.hypot(from.p[0], from.p[2] - zc), low = -0.0045 * chance(n + 7000), turn = (chance(n + 3000) - 0.5) * 0.7;
      const ox = Math.sin(a0) * r0 - from.p[0], oz = zc + Math.cos(a0) * r0 - from.p[2];
      for (let k = 0; k < M; k++) {
        const t = k / (M - 1); place(from, long * t, v);
        // (a little across the way it goes, more towards its end)
        const dx = v[0] - from.p[0], dy = v[1] - from.p[1], c = Math.cos(turn * t), e = Math.sin(turn * t);
        let x = from.p[0] + dx * c - dy * e + ox, y = from.p[1] + dx * e + dy * c + low, z = v[2] + oz;
        const far = k ? 0.0004 + 0.0012 * t * chance(n + 1000) : -0.0004;
        for (let again = 0; again < 6; again++) { const d = head.at(x, y, z); if (!(d < Infinity)) { z -= 0.004; continue; } const by = far - d; x += head.n[0] * by; y += head.n[1] * by; z += head.n[2] * by; if (Math.abs(by) < 0.0002) break; }
        p[k * 3] = x; p[k * 3 + 1] = y; p[k * 3 + 2] = z;
      }
      groups[of].push({...own, at: own.at && new Uint32Array(M).fill(own.at[own.at.length - 1]), p});
    }
  }
}

// where a hair of a fringe ends: the direction of its point, and the height. In the middle of a point hair is longest
function pointOf(mean, id, brow, look) {
  const lock = Math.round(mean / look.points + (chance(id * 3 + 2) - 0.5) * 0.35), to = (lock + (chance(lock + 77) - 0.5) * 0.7) * look.points, off = Math.min(1, Math.abs(mean - to) / look.points * 1.6);
  return [to, brow + 0.012 * off * off - 0.003 * chance(id) - 0.011 * chance(lock + 31) - 0.044 * smooth((Math.abs(mean) - 0.35) / 0.55)];
}
// a fringe ends above the eyes. mean: where in front of the face it hangs (radians)
function fringe(s, mean, eye, zc, look) {
  const {p, l} = s, n = l.length, brow = eye[1] + look.brow, end = p[n * 3 - 2];
  // cut in a curve, higher in the middle than at the temples, and gathered in points
  const [to, top] = pointOf(mean, s.id, brow, look);
  if (end < top) {
    let k = n - 1;
    while (k > 1 && p[k * 3 - 2] < top) k--;
    const f = (p[k * 3 - 2] - top) / Math.max(1e-6, p[k * 3 - 2] - p[k * 3 + 1]), whole = l[k - 1] + (l[k] - l[k - 1]) * Math.max(0, Math.min(1, f));
    if (!(whole > 0)) return;                              // (it grows at the temple, under where the fringe ends: nothing would be left of it)
    resample(s, whole);
  }
  const q = p.slice(), w = l[n - 1];
  for (let k = 1; k < n; k++) {
    const x = p[k * 3], z = p[k * 3 + 2] - zc, r = Math.hypot(x, z), a = Math.atan2(x, z), b = a + (to - a) * 0.82 * smooth((l[k] / w - 0.25) / 0.75);
    q[k * 3] = Math.sin(b) * r; q[k * 3 + 2] = zc + Math.cos(b) * r;
  }
  along(p, q, l);
}

// a strand laid anew: from its root along the head to the direction b (radians from the front) at the height y, `off` the skin there
function lay(s, head, zc, b, y, off) {
  const {p} = s, n = p.length / 3, a0 = Math.atan2(p[0], p[2] - zc), y0 = p[1];
  let r = Math.hypot(p[0], p[2] - zc);
  for (let k = 1; k < n; k++) {
    const t = k / (n - 1), a = a0 + (b - a0) * smooth(t * 1.3), h = y0 + (y - y0) * Math.pow(t, 1.3), x = Math.sin(a), z = Math.cos(a), far = 0.0015 + off * smooth(t * 1.4);
    for (let turn = 0; turn < 8; turn++) {
      const d = head.at(x * r, h, zc + z * r);
      if (!(d < Infinity)) { r -= 0.01; continue; }
      const by = (far - d) / Math.max(0.35, head.n[0] * x + head.n[2] * z);
      r = Math.max(0.01, r + Math.max(-0.02, Math.min(0.02, by)));
      if (Math.abs(by) < 0.0003) break;
    }
    p[k * 3] = x * r; p[k * 3 + 1] = h; p[k * 3 + 2] = zc + z * r;
  }
  s.laid = true;
}

// hair the file hasn't got, from what grows there: a fringe over the forehead, threads that got loose at the temples
function letFall(all, head, eye, zc, look) {
  const near = [];
  for (let i = 0; i < all.length; i++) {
    const s = all[i], {p} = s, a = Math.atan2(p[0], p[2] - zc), up = p[1] - eye[1];
    if (look.bangs && Math.abs(a) < look.bangs && up > 0.035 && p[2] - zc > 0.035) {
      const mean = a * 1.15, [to, top] = pointOf(mean, i, eye[1] + look.brow, look);
      lay(s, head, zc, mix(mean, to, 0.8), top, 0.007);
    } else if (look.loose && up > 0.01 && up < 0.055 && Math.abs(a) > 0.7 && Math.abs(a) < 1.25) near.push([s, a]);
  }
  for (const side of [1, -1]) {
    const mine = near.filter(([, a]) => a * side > 0), every = mine.length / (look.loose || 1);
    for (let i = 0; i < Math.min(look.loose || 0, mine.length); i++) {
      const [s, a] = mine[Math.floor(i * every)], lock = i % 4;
      lay(s, head, zc, side * (0.95 + 0.1 * lock + 0.03 * chance(i + 5)), eye[1] - 0.10 - 0.045 * chance(lock * 7 + side) - 0.02 * chance(i + 9), 0.010 + 0.004 * chance(i));
    }
  }
}

// three locks over and under one another, in place of the few loose threads that hang on each side
export const BRAID = Object.freeze({threads: 330, wide: 0.0034, deep: 0.0018, thick: 0.0021, long: 0.024, step: 0.0032, tuft: 0.03});
function plait(list, head, eye, zc, look) {
  const mine = {1: [], [-1]: []};
  for (const s of list) { const n = s.p.length / 3; mine[s.p[(n >> 1) * 3] > 0 ? 1 : -1].push(s); }
  list.length = 0;
  for (const side of [1, -1]) {
    if (mine[side].length < 3) { list.push(...mine[side]); continue; }
    // the way of the braid: the middle of its threads, beside the face
    const N = 25, way = new Float32Array(N * 3), run = new Float32Array(N), v = [0, 0, 0], B = BRAID;
    for (const s of mine[side]) { const n = s.p.length / 3; s.l = new Float32Array(n); for (let k = 1; k < n; k++) s.l[k] = s.l[k - 1] + Math.hypot(s.p[k * 3] - s.p[k * 3 - 3], s.p[k * 3 + 1] - s.p[k * 3 - 2], s.p[k * 3 + 2] - s.p[k * 3 - 1]); for (let k = 0; k < N; k++) { place(s, s.l[n - 1] * k / (N - 1), v); for (let e = 0; e < 3; e++) way[k * 3 + e] += v[e] / mine[side].length; } delete s.l; }
    for (let k = 1; k < N; k++) run[k] = run[k - 1] + Math.hypot(way[k * 3] - way[k * 3 - 3], way[k * 3 + 1] - way[k * 3 - 2], way[k * 3 + 2] - way[k * 3 - 1]);
    const line = {p: way, l: run, id: 0}, long = run[N - 1], M = Math.max(8, Math.ceil(long / B.step));
    const mean = over(line, eye, zc, look);
    if (mean != null) part(line, mean, head, eye, zc, look, side);
    const c = new Float32Array(M * 3), T = [0, 0, 0], S = [0, 0, 0], O = [0, 0, 0], frames = [];
    for (let k = 0; k < M; k++) { place(line, long * k / (M - 1), v); c.set(v, k * 3); }
    for (let k = 0; k < M; k++) {
      const a = Math.max(0, k - 1) * 3, b = Math.min(M - 1, k + 1) * 3;
      for (let e = 0; e < 3; e++) T[e] = c[b + e] - c[a + e];
      const t = Math.hypot(...T) || 1, x = c[k * 3], z = c[k * 3 + 2] - zc, r = Math.hypot(x, z) || 1;
      O[0] = x / r; O[1] = 0; O[2] = z / r;
      const d = (O[0] * T[0] + O[2] * T[2]) / t; for (let e = 0; e < 3; e++) O[e] -= T[e] / t * d;
      const o = Math.hypot(...O) || 1; for (let e = 0; e < 3; e++) O[e] /= o;
      S[0] = (T[1] * O[2] - T[2] * O[1]) / t; S[1] = (T[2] * O[0] - T[0] * O[2]) / t; S[2] = (T[0] * O[1] - T[1] * O[0]) / t;
      frames.push([...S, ...O]);
    }
    for (let i = 0; i < B.threads; i++) {
      const from = mine[side][i % mine[side].length], p = new Float32Array(M * 3), r = B.thick * Math.sqrt(chance(i * 2 + 1)), a = chance(i * 2 + 2) * 6.283, short = 0.25 * B.tuft * chance(i + 7), m = Math.max(4, Math.round(M * (1 - short / long)));
      for (let k = 0; k < M; k++) {
        const q = Math.min(k, m), d = long * q / (M - 1), F = frames[q], u = d / B.long * 6.283 + (i % 3) * 2.0944, end = smooth((d - (long - B.tuft)) / 0.008), on = smooth(d / 0.012) * (1 - end), open = mix(1, 0.45 + 1.1 * smooth((d - (long - B.tuft)) / B.tuft), end);
        const x = B.wide * Math.sin(u) * on + r * Math.cos(a) * open, y = B.deep * Math.sin(2 * u) * on + r * Math.sin(a) * open + 0.0035 * on;
        for (let e = 0; e < 3; e++) p[k * 3 + e] = c[q * 3 + e] + F[e] * x + F[3 + e] * y;
      }
      list.push({...from, at: from.at && new Uint32Array(M).fill(from.at[0]), p: p.subarray(0, (m + 1) * 3), r: 0.5});
    }
  }
}

// a curl on the forehead: a lock from the hairline over her right eye that winds in on the skin
function curl(groups, head, eye, zc) {
  const l = groups.find(g => g.length > 1000), M = 44, R = [0, 0, 0];
  if (!l) return;
  const cx = -0.024, cy = eye[1] + 0.041, way = [];
  for (let k = 0; k < M; k++) {
    // down from the hairline first, then round and round, smaller each time
    const t = k / (M - 1), u = Math.max(0, (t - 0.22) / 0.78), a = 2.9 + u * 8.0, r = 0.0165 * (1 - 0.62 * u), f = Math.max(0, 1 - t / 0.22);
    way.push([cx + Math.cos(a) * r + 0.016 * f * f, cy + Math.sin(a) * r + 0.034 * f]);
  }
  for (let i = 0; i < 420; i++) {
    const from = l[(i * 37) % l.length], p = new Float32Array(M * 3), side = chance(i + 3) - 0.5, up = chance(i + 11);
    for (let k = 0; k < M; k++) {
      const t = k / (M - 1), a = way[Math.max(0, k - 1)], b = way[Math.min(M - 1, k + 1)], tx = b[0] - a[0], ty = b[1] - a[1], n = Math.hypot(tx, ty) || 1, w = side * mix(0.011, 0.0018, smooth(t * 1.05)), x = way[k][0] - ty / n * w, y = way[k][1] + tx / n * w;
      let z = eye[2] + 0.03;
      for (let turn = 0; turn < 12; turn++) { const d = head.at(x, y, z); if (!(d < Infinity)) { z -= 0.01; continue; } const by = d - 0.0012 - 0.0028 * up * (1 - 0.5 * t); z -= by / Math.max(0.3, head.n[2]); if (Math.abs(by) < 0.0002) break; }
      R[0] = x; R[1] = y; R[2] = z; p.set(R, k * 3);
    }
    l.push({...from, at: from.at && new Uint32Array(M).fill(from.at[0]), p, r: 0.5});
  }
}

// p takes the way q, each piece as long as it was
function along(p, q, l) {
  const n = l.length;
  for (let k = 1; k < n; k++) {
    const i = k * 3, x = q[i] - q[i - 3], y = q[i + 1] - q[i - 2], z = q[i + 2] - q[i - 1], m = (l[k] - l[k - 1]) / (Math.hypot(x, y, z) || 1);
    p[i] = p[i - 3] + x * m; p[i + 1] = p[i - 2] + y * m; p[i + 2] = p[i - 1] + z * m;
  }
}

// the same strand up to a length, with as many points
function resample(s, whole) {
  const {p, l} = s, n = l.length, q = p.slice(), m = l.slice();
  for (let k = 1, i = 0; k < n; k++) {
    const d = whole * k / (n - 1);
    while (i < n - 2 && m[i + 1] < d) i++;
    const f = m[i + 1] > m[i] ? Math.min(1, (d - m[i]) / (m[i + 1] - m[i])) : 0;
    for (let e = 0; e < 3; e++) p[k * 3 + e] = mix(q[i * 3 + e], q[i * 3 + 3 + e], f);
    l[k] = d;
  }
}

// a point of a strand at a length along it
function place(s, d, out) {
  const {p, l} = s, n = l.length;
  let a = 0, b = n - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (l[m] <= d) a = m; else b = m; }
  const f = l[b] > l[a] ? Math.max(0, Math.min(1, (d - l[a]) / (l[b] - l[a]))) : 0;
  for (let e = 0; e < 3; e++) out[e] = mix(p[a * 3 + e], p[b * 3 + e], f);
  return out;
}

// the locks: a few hundred strands lead, each of the others goes with the one that lies nearest to it on its way down
async function gather(list, look, yieldFn) {
  if (list.length < 100) return 0;
  const every = Math.max(8, Math.round(list.length / look.locks)), C = 0.016, cells = new Map(), leads = [], v = [0, 0, 0];
  const key = (x, y, z) => ((Math.floor(x / C) * 73856093) ^ (Math.floor(y / C) * 19349663) ^ (Math.floor(z / C) * 83492791)) | 0;
  const marks = s => { const w = s.l[s.l.length - 1], m = new Float32Array(9); for (let k = 0; k < 3; k++) { place(s, w * (0.4 + 0.3 * k), v); m[k * 3] = v[0]; m[k * 3 + 1] = v[1]; m[k * 3 + 2] = v[2]; } return m; };
  for (let i = 0; i < list.length; i++) { const s = list[i]; if (chance(s.id * 7 + 3) * every < 1) leads.push({s, m: marks(s), way: s.p.slice(), l: s.l}); }
  for (const a of leads) { const k = key(a.m[3], a.m[4], a.m[5]), c = cells.get(k); if (c) c.push(a); else cells.set(k, [a]); }
  for (let i = 0; i < list.length; i++) {
    const s = list[i], m = marks(s);
    let best = null, least = 0.0022;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const a of cells.get(key(m[3] + x * C, m[4] + y * C, m[5] + z * C)) || []) {
      let d = 0; for (let e = 0; e < 9; e++) d += (a.m[e] - m[e]) ** 2 * (e % 3 === 1 ? 0.35 : 1);
      if (d < least) { least = d; best = a; }
    }
    s.lead = best;
    if (i % 2000 === 1999) await yieldFn();
  }
  for (let i = 0; i < list.length; i++) {
    const s = list[i], a = s.lead;
    if (!a || a.s === s) continue;
    const {p, l} = s, n = l.length, w = l[n - 1], at = {p: a.way, l: a.l}, far = a.l[a.l.length - 1], pull = Math.min(0.94, look.lock * (0.75 + 0.5 * chance(s.id * 3 + 1)));
    for (let k = 1; k < n; k++) {
      const go = pull * smooth((l[k] / w - look.start) / 0.75) * (l[k] > far ? Math.max(0, 1 - (l[k] - far) / 0.03) : 1);
      if (!(go > 0)) continue;
      place(at, l[k], v);
      for (let e = 0; e < 3; e++) p[k * 3 + e] += (v[e] - p[k * 3 + e]) * go;
    }
    if (i % 2000 === 1999) await yieldFn();
  }
  return leads.length;
}

// a strand stands off the neck, and swings with its lock where it hangs free. Hairs of a lock swing together: how far along
// they are is told by their height, not by their length, for they don't all grow at one
function spread(s, head, eye, zc, look) {
  const {p, l} = s, n = l.length, w = l[n - 1], id = s.lead ? s.lead.s.id : s.id, r0 = chance(id * 5 + 2), own = 0.35 + 0.65 * (0.7 * r0 + 0.3 * chance(s.id * 17 + 9));
  const size = look.wave[0] * (0.7 + 0.6 * chance(id * 11 + 5)) * (0.85 + 0.3 * chance(s.id * 23 + 1)), long = look.wave[1] * (0.85 + 0.35 * chance(id * 19 + 4)), from = chance(id * 13 + 7) * 6.283 + (chance(s.id * 29 + 3) - 0.5) * 0.5;
  for (let k = 1; k < n; k++) {
    const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2] - zc, r = Math.hypot(x, z) || 1e-6, a = Math.abs(Math.atan2(x, z)), ux = x / r, uz = z / r;
    const off = look.full * own * smooth((eye[1] + look.from - y) / (look.from - look.to)) * smooth((a - 0.5) / 0.6);
    let free = smooth((eye[1] + 0.012 - y) / 0.075), up = 0;
    if (free < 1) {
      free = Math.max(free, smooth((Math.min(0.1, head.at(x, y, z + zc)) - 0.012) / 0.03));
      up = look.lift * own * (0.5 * smooth(l[k] / look.soon) + 0.5 * smooth((l[k] - 0.01) / 0.05)) * (1 - smooth((eye[1] + 0.012 - y) / 0.075)) * smooth((a - 0.2) / 0.5 + (y - eye[1] - 0.05) / 0.03);
    }
    const nx = head.n[0] * up, ny = head.n[1] * up, nz = head.n[2] * up;
    const way = size * free * smooth(l[k] / w * 5), u = (eye[1] - y) / long * 6.283 + from, side = way * Math.sin(u), out = off + way * look.round * Math.cos(u);
    p[k * 3] = x + ux * out + uz * side + nx; p[k * 3 + 1] = y + ny; p[k * 3 + 2] = z + zc + uz * out * (a < 1.1 ? 0.35 + 0.65 * a / 1.1 : 1) - ux * side + nz;
  }
}
