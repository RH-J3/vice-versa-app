// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// The kinds of clothing and gear (extras layer of this unofficial version): which kind a garment is ("Shoulder holsters",
// "Combat boots"), the group it belongs to, a plain name, and our own small drawing of it. One file is read, kinds.json next
// to this one (extras-tools/gen_gear.py writes it from engine/extras_gear.py), and the drawings are in ui/art/gear/: grey
// pictures on a clear ground, a sheet of 36 each, which the page shows in a piece's colour, so one drawing does for every
// colour of a garment. Nothing here touches the page or a save; browse-other.js and browse.js draw with it.
export const NAME = 'kinds';
const HEX8 = /^[0-9a-f]{8}$/, HEX6 = /^[0-9a-f]{6}$/;
// a garment's internal name: (type)_(body)_(number)
const MODEL = /(?:^|_)([a-z0-9]+)_([fm]r1)_(\d{3})(?=_|$)/;
export function split(model) {
  const m = MODEL.exec(String(model || ''));
  return m ? {type: m[1], body: m[2], num: m[3], stem: `${m[1]}_${m[3]}`} : null;
}

// pure: the table ready to ask. null when it isn't one
export function tableFrom(j, base = '') {
  if (!j || j.format !== 'vice-versa-kinds/1' || !Array.isArray(j.groups) || !Array.isArray(j.kinds)) return null;
  const kinds = j.kinds.map(([id, group, label, words, cover], i) => ({i, id, group, label, words, cover: Array.isArray(cover) ? {model: cover[0], hex: cover[1]} : null}));
  const byId = new Map(kinds.map(k => [k.id, k])), skip = new Set(j.skip || []);
  const groups = j.groups.map(([id, label, icon, cover]) => ({id, label, icon, cover: byId.get(cover)?.cover || kinds.find(k => k.group === id && k.cover)?.cover || null}));
  const begins = Object.keys(j.types || {}).sort((a, b) => b.length - a.length), memo = new Map(), last = byId.get('others') || kinds[kinds.length - 1];
  function kindOf(type) {
    if (!memo.has(type)) { const b = begins.find(x => String(type || '').startsWith(x)); memo.set(type, b ? kinds[j.types[b]] : last); }
    return memo.get(type);
  }
  // where a garment's drawing is: {url, x, y, across, down}, null when there is none
  const at = new Map();
  (j.sheets || []).forEach((ms, n) => ms.forEach((m, i) => at.set(m, {n, x: i % j.across, y: Math.floor(i / j.across), down: Math.ceil(ms.length / j.across)})));
  const eye = new Map();                      // the first drawing of a garment, whatever its wear
  for (const m of at.keys()) { const s = split(m), k = s && `${s.type}_${s.body}_${s.num}`; if (k && !eye.has(k)) eye.set(k, m); }
  function drawing(model) {
    const s = split(model), m = at.has(model) ? model : j.same?.[model] || (s && eye.get(`${s.type}_${s.body}_${s.num}`));
    const p = m && (at.get(m) || at.get(j.same?.[m]));
    return p ? {url: `${base}${p.n}.webp`, x: p.x, y: p.y, across: j.across, down: p.down} : null;
  }
  // a piece of the 3D list -> its garment {type, num} (type '-': no clothing, kept out of the lists)
  const pieces = new Map();
  for (const [type, nums] of Object.entries(j.pieces || {})) for (const [num, ids] of Object.entries(nums)) for (const id of String(ids).split(' ')) if (HEX8.test(id)) pieces.set(id, {type, num});
  const still = new Set(String(j.still || '').split(' '));
  const plain = new Set(Object.values(j.nouns || {}).map(n => String(n).toLowerCase()));
  return {groups, kinds, byId, kindOf, drawing, piece: id => pieces.get(id) || null,
    still: id => still.has(id),                                           // to look at only: no save can wear it yet
    plain: name => plain.has(String(name || '').toLowerCase()),           // one of the plain nouns, not a name of its own
    group: id => groups.find(g => g.id === id) || null,
    left: s => !!s && (skip.has(s.type) || skip.has(`${s.type}_${s.body}_${s.num}`))};
}

// the table, read once (both mounts of the NPC clothes list and the wardrobe's own list share it); null until then, and
// when it can't be read: the lists then show the plain groups they had
let TABLE = null, pending = null;
export const kinds = () => TABLE;
export function loadKinds() {
  if (TABLE) return Promise.resolve(TABLE);
  if (pending) return pending;
  if (typeof fetch === 'undefined') return Promise.resolve(null);
  let url, art;
  try { const b = new URL(import.meta.url); url = new URL('./kinds.json' + b.search, b).href; art = new URL('../art/gear/', b).href; } catch { return Promise.resolve(null); }
  return (pending = fetch(url, {credentials: 'same-origin', referrerPolicy: 'no-referrer', cache: 'force-cache'})
    .then(r => (r?.ok ? r.json() : null)).then(j => (TABLE = tableFrom(j, art))).catch(() => null).finally(() => { pending = null; }));
}

// ---- colours. A drawing is grey and takes a colour by multiplying: a black piece would lose its folds, so dark colours
// are lifted a little first
const rgbOf = hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
export function inkOf(hex) {
  if (!HEX6.test(hex || '')) return '#b9b4ad';
  const [r, g, b] = rgbOf(hex), lum = (0.3 * r + 0.59 * g + 0.11 * b) / 255, up = Math.max(0, 0.42 - lum) * 0.42;
  return '#' + [r, g, b].map(v => Math.round(v + (255 - v) * up).toString(16).padStart(2, '0')).join('');
}
// a drawing in a piece's colour as one element's style: the colour under the grey picture, cut out by it (the rule that
// uses these is .wdx-oc-ink in browse-other.css and .wdx-br-ink in browse.css); '' when there is no drawing
export function inkStyle(model, hex) {
  const d = TABLE && model ? TABLE.drawing(model) : null;
  if (!d) return '';
  const part = (v, n) => +(n > 1 ? v / (n - 1) * 100 : 0).toFixed(3);
  return `--s: url("${d.url}"); --p: ${part(d.x, d.across)}% ${part(d.y, d.down)}%; --z: ${d.across * 100}% ${d.down * 100}%; --c: ${inkOf(hex)}`;
}
// the colours a name may say, for the pieces whose own colour isn't listed; the last one said counts ("faded black")
const WORDS = {black: '18181a', charcoal: '3a3a3e', grey: '808082', gray: '808082', silver: 'bcbec2', chrome: 'bcbec2', steel: '9aa0a8', white: 'f0f0ee', ivory: 'ece4d0', cream: 'e8dec4', beige: 'c8b292',
  sand: 'c9b18a', sandstone: 'c9b18a', stone: 'b8ad9a', taupe: '8d7d6e', khaki: 'a99a6b', tan: 'aa865e', camel: 'b98d5a', brown: '624028', chocolate: '4d3222', tortoise: '6e4a2c', red: 'b21e24',
  crimson: 'a01a2c', burgundy: '621626', maroon: '621626', wine: '621626', coral: 'e8735f', salmon: 'e88f7f', peach: 'eeb294', orange: 'e07022', rust: 'a8502a', copper: 'b0693e', bronze: '96703c',
  gold: 'cea442', mustard: 'c99a2e', yellow: 'ecd444', lemon: 'f0e060', olive: '68683a', green: '348444', lime: '9fd040', mint: 'a0dabc', sage: '96a68a', teal: '1c8284', turquoise: '35b5b0',
  aquamarine: '6fd0c0', aqua: '6fd0d8', cyan: '40b6d4', blue: '285cb2', indigo: '3d5480', denim: '4f6f9f', navy: '1c264a', leopard: 'b98d5a', camo: '6c7252', purple: '6c3a94', violet: '7a4ab0', plum: '5c2a4c',
  lilac: 'bea4d6', lavender: 'bea4d6', pink: 'e892b2', rose: 'd98a98', fuchsia: 'd6308a', magenta: 'd6308a', diamond: 'dfe3ea', clear: 'd5dbe2'};
const MIX = {light: [255, .42], pale: [255, .5], baby: [255, .4], pastel: [255, .5], faded: [255, .16], bright: [255, .06], dark: [0, .42], deep: [0, .34], midnight: [0, .6], hot: [0, 0]};
export function hexOfWords(text) {
  let hex = '', mix = null, was = null;
  for (const w of String(text || '').toLowerCase().split(/[^a-z]+/)) {
    if (WORDS[w]) { if (!hex || w !== 'melange') { hex = WORDS[w]; mix = was; } if (text.includes('&')) break; }
    was = MIX[w] || (WORDS[w] ? null : was);
  }
  if (/hot pink/i.test(text)) return 'de287e';
  if (!hex || !mix) return hex;
  return rgbOf(hex).map(v => Math.round(v + (mix[0] - v) * mix[1]).toString(16).padStart(2, '0')).join('');
}
// a place among colours that reads well: greys from black to white, then the colours round the wheel
export function hueKey(hex) {
  if (!HEX6.test(hex || '')) return 9;
  const [r, g, b] = rgbOf(hex).map(v => v / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo;
  if (d < 0.09) return (hi + lo) / 2 * 0.99;
  const h = hi === r ? (g - b) / d : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return 1 + (h + 6.4) % 6 + (1 - hi) * 0.05;
}
