// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only; not in official Save Garage): the build of the body on the stage (viewer.js, ../body-view.js).
//
// The game has one body for every woman and one for every man; the 3D files hold it with the player's own build. What makes it
// anybody's is a list of amounts (engine/bodybuild.py): one for the weight or the muscle of the whole body, and one for each
// single part, the body sliders' own controls. The 3D library has a small file for each control at its end (+1, and -1 for the
// weights) and one for the plain body (neutral): the bones that stand somewhere else than in the body's file. So a body is
// the plain one, or the player's own, and from there for each control its share of the way from the plain body to that end:
// place, turn and size of every bone, all of them added up. The game's ready-made bodies come out of this the way they are.
// body: {own: true for the player's own build, whole: ['Weight' or 'Muscle', amount], parts: {a slider's name: its amount}}
// No DOM and no three.js, so Node can import and test this file.
export const NAME = 'viewer-body';
// what the whole body's amount counts for
export const PARTS = Object.freeze(['back', 'belly', 'butt', 'calf', 'chest', 'forearm', 'hip', 'neck', 'obliques', 'shoulder', 'thigh', 'upper arm']);
const LEAST = Object.freeze({chest: 0.3, other: 0.02});  // (added up, two controls can turn a bone inside out: it keeps this much of its size)

// a body slider's control, as its files are called without their end
const NAMED = Object.freeze({'Chest: height': 'gcchestheight', 'Chest: lift': 'gcbreastheight', 'Breasts: spacing': 'gcbreastspacing', 'Breasts: plastic': 'gcplasticbreasts',
  'Belly: roundness': 'gcbellyround', 'Chest: volume': 'gcbreasts', 'Butt: shape': 'gcbutt', 'Hip: height': 'gchipheight', 'Thigh: upper width': 'gchipwidth'});
export function controlName(label) {
  const [group, part = ''] = String(label).split(': ');
  if (group === 'Muscle' || group === 'Weight') return 'gc' + group.toLowerCase() + (part === 'obliques' ? 'muffin' : part.replaceAll(' ', ''));
  return NAMED[label];
}
const endOf = (label, x, files) => { const n = controlName(label); return x < 0 && files?.[`${n}-1`] ? `${n}-1` : `${n}+1`; };

// {a slider's name: its amount}: what the whole body has counts for each of its parts, a part's own amount instead of it
export function amounts(body) {
  const out = {}, [of, all] = !body?.own && Array.isArray(body?.whole) ? body.whole : [];
  if (of === 'Weight' || of === 'Muscle') for (const p of PARTS) out[`${of}: ${p}`] = all;
  Object.assign(out, body?.parts);
  for (const [k, x] of Object.entries(out)) if (!Number.isFinite(x) || !x || !controlName(k)) delete out[k]; else out[k] = Math.max(-1, Math.min(1, x));
  return out;
}

// a body as one word, to see whether it is another one. '': the file's own, as it is (the player's build and nothing on top)
export function wordOf(body) {
  const list = body ? Object.entries(amounts(body)).map(([k, x]) => `${k} ${x}`).sort() : [];
  return !body || (body.own && !list.length) ? '' : [body.own ? 'own' : 'plain', ...list].join('|');
}

// the files it takes, of those the library has (urls: {name: address})
export function filesOf(body, urls) {
  return wordOf(body) && urls?.neutral ? ['neutral', ...new Set(Object.entries(amounts(body)).map(([k, x]) => endOf(k, x, urls)).filter(n => urls[n]))] : [];
}

const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const unit = q => { const l = Math.hypot(...q) || 1; return q.map(x => x / l); };
// the turn from a to b as one axis as long as its angle, and back
const turnOf = (a, b) => { let q = mul(unit(b), [-a[0], -a[1], -a[2], a[3]]); if (q[3] < 0) q = q.map(x => -x); const s = Math.hypot(q[0], q[1], q[2]), k = s < 1e-9 ? 2 : 2 * Math.atan2(s, q[3]) / s; return [q[0] * k, q[1] * k, q[2] * k]; };
const turned = v => { const a = Math.hypot(...v), k = a < 1e-9 ? 0.5 : Math.sin(a / 2) / a; return [v[0] * k, v[1] * k, v[2] * k, Math.cos(a / 2)]; };
const num = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);

// how far every bone goes from the plain body to a file's end; kept with the file
const ways = new WeakMap();
function wayOf(file, plain, home) {
  const had = ways.get(file);
  if (had?.plain === plain) return had.way;
  const way = new Map(), at = (f, n, z) => [num(f[n]?.t, 3) ? f[n].t : z[0], unit(num(f[n]?.r, 4) ? f[n].r : z[1]), num(f[n]?.s, 3) ? f[n].s : z[2]];
  for (const n of new Set([...Object.keys(plain), ...Object.keys(file)])) {
    const z = home(n);
    if (!z) continue;
    const A = at(plain, n, z), B = at(file, n, z), w = [...B[0].map((x, i) => x - A[0][i]), ...turnOf(A[1], B[1]), ...B[2].map((x, i) => x - A[2][i])];
    if (w.some(x => Math.abs(x) > 1e-6)) way.set(n, w);
  }
  ways.set(file, {plain, way});
  return way;
}

// the body as a pose of the viewer's (viewer3d.js setPose): {bones: {name: {t, r, s}}}. files: {name: its bones}; home(name): [place, turn, size]
// of the bone in the player's own body file, as lists, or nothing; from: the same for the body that is shaped, where that is another file.
// A control whose file isn't there does nothing. null: the file's own body
export function poseOf(body, files, home, from = home) {
  const plain = files?.neutral;
  if (!plain || !wordOf(body)) return null;
  const sum = new Map(), bones = {};
  for (const [label, x] of Object.entries(amounts(body))) {
    const end = endOf(label, x, files), file = files[end], k = end.endsWith('-1') ? -x : x;
    if (file) for (const [n, w] of wayOf(file, plain, home)) { const s = sum.get(n) || sum.set(n, new Float64Array(9)).get(n); for (let i = 0; i < 9; i++) s[i] += k * w[i]; }
  }
  for (const n of new Set([...(body.own ? [] : Object.keys(plain)), ...sum.keys()])) {
    const z = from(n), p = !body.own && plain[n], d = sum.get(n) || new Float64Array(9);
    if (!z) continue;
    const t = num(p?.t, 3) ? p.t : z[0], r = unit(num(p?.r, 4) ? p.r : z[1]), s = num(p?.s, 3) ? p.s : z[2], least = /Breast/.test(n) ? LEAST.chest : LEAST.other;
    bones[n] = {t: t.map((x, i) => x + d[i]), r: unit(mul(turned([d[3], d[4], d[5]]), r)), s: s.map((x, i) => Math.max(least * x, x + d[6 + i]))};
  }
  return {bones};
}
