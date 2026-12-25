// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// The NPC a character is dressed as, in 3D (lane A, private to viewer.js; 1.61.0, wdx3d-161). With an NPC look picked
// or in the save (host.npcLook: NPC swap's Character looks), the stage shows that look's own body, head and hair from
// the assets' NPC models instead of the player's: <assets>/npc/index.json (format save-garage-npc3d/1, made by the
// web3d export's npc161 step from the game files, as the characters' bases are). Per character and per look id:
//   base {file, bytes, triangles, joints, parts, mesh_layers, hd?}   head, eyes, eye caps, teeth, body skin (all joints)
//   hair {file, bytes, pieces}                                       strand hair, brows, lashes, beard (web density)
//   skin ['upper', 'lower']                                          whole body skins the base carries
// A look the assets don't have yet (or no index at all) keeps the player's own model, as before.
// No DOM, no three.js here: Node imports it (tests/test_wardrobe3d_npc3d.py).
export const NAME = 'viewer-npc';
export const LANE = 'A';
export const FORMAT = 'save-garage-npc3d/1';
export const INDEX = 'npc/index.json';
const FILE = /^(?!.*\.\.)npc\/[A-Za-z0-9_./-]{1,200}\.glb$/;
const ID = /^[a-z0-9_]{1,64}$/;
const HEX8 = /^[0-9a-f]{8}$/, HEX16 = /^[0-9a-f]{16}$/;
// an NPC's body in the looks that wear their own: the drawable's name in the file and the layer the clothes' masks know
// it by (the index names none for these, and without one the skin came through the clothes)
export const BODY_LAYERS = Object.freeze({'7e2c2f89': 'b4d9d470', '5e93d79dd2eb4a62': 'b4d9d470', 'b1b63eaa': 'b4d9d470', '78189d0486205147': 'b4d9d470', '84f9e7fa4e1f616d': 'b4d9d470',
  '70afbe3a': 'e0622b84', 'aa2f0fe4': 'e0622b84', '974fad244fbacad2': 'e0622b84', '1bbf2872888814fb': 'e0622b84'});
export const OTHER_BODY = /^(7e2c2f89|78189d0486205147|b1b63eaa)/;
// the outfit's own body pieces a whole body skin of the NPC's stands for (the 3D slot words of the manifest)
export const SKIN_SLOTS = Object.freeze({upper: 'body upper', lower: 'body lower'});

// a file of the index as the page's Src ({url, size, meshopt}), only inside the assets address
function src(base, x) {
  if (!x || typeof x.file !== 'string' || !FILE.test(x.file)) return null;
  try {
    const url = new URL(x.file, base).href, n = Number(x.bytes);
    return url.startsWith(base) ? {url, size: Number.isFinite(n) && n > 0 ? n : 0, meshopt: true} : null;
  } catch { return null; }
}

// the index read and checked: {lucia: {id: Npc}, jason: {...}}, Npc = {base: {web, hd}, hair: {web} | null, layers,
// skin: [role]}; null when it isn't one
export function readIndex(doc, base) {
  if (!doc || typeof doc !== 'object' || doc.format !== FORMAT || typeof base !== 'string' || !base) return null;
  const out = {lucia: {}, jason: {}};
  for (const who of ['lucia', 'jason']) {
    const list = doc.looks?.[who];
    if (!list || typeof list !== 'object') continue;
    for (const [id, x] of Object.entries(list)) {
      if (!ID.test(id) || !x || typeof x !== 'object') continue;
      const web = src(base, x.base);
      if (!web) continue;
      const hd = src(base, x.base.hd);
      const layers = {...BODY_LAYERS};
      for (const [g, l] of Object.entries(x.base.mesh_layers || {}).slice(0, 64)) if (HEX16.test(g) && HEX8.test(l)) layers[g] = l;
      const hair = src(base, x.hair);
      out[who][id] = {id, base: {web, hd: hd || null}, hair: hair ? {web: hair, hd: null} : null, layers,
        skin: (Array.isArray(x.skin) ? x.skin : []).filter(r => r in SKIN_SLOTS)};
    }
  }
  return out;
}

// EXTRAS (Vice Versa only): more people, and the hair colour of everyone (npc-more.json beside this file, made by
// extras-tools/gen_morepeople.py). The strands in the files have the colour a haircut comes with in the game, and half
// the files none at all (white); a person's own is told apart from it, so hair, beard and brows take theirs from here:
// four colours, root to tip (linear). Someone the files don't have is put together from those that have the same face,
// the same haircut and the same brows and beard (hairs: each file's place, and the kinds of strands taken from it)
export const MORE = 'npc-more.json';
const RAMP = /^[0-9a-f]{24}$/, CUT = /^(?:wardrobe\/(?:lucia|jason)\/hair\/[0-9a-f]{8}_[0-9a-f]{16}|characters\/(?:lucia|jason)\/base_hair)\.glb$/, FUR = Object.freeze(['brows', 'beard', 'lashes']);
const IRIS = /^[0-9a-f]{30}$/;
const linear = h => { const x = parseInt(h, 16) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
export const rampOf = s => (RAMP.test(s || '') ? [0, 6, 12, 18].map(i => [0, 2, 4].map(j => linear(s.slice(i + j, i + j + 2)))) : null);
let more = null;
export const loadMore = () => (more ||= fetch(new URL(`./${MORE}${new URL(import.meta.url).search}`, import.meta.url).href, {credentials: 'same-origin', referrerPolicy: 'no-referrer'})
  .then(r => (r.ok ? r.json() : null)).catch(() => { more = null; return null; }));
// the colours a mesh of strands takes. A barber's file (cut) is a haircut and nothing else: its buzz cuts go by the brows' name
// told: the file has colours of its own, which are the ones the haircut comes with. Someone who has those keeps them: they are several
// at once, strand by strand, as in the game
export const rampFor = (ramps, kind, cut, told) => { const r = ramps?.[cut ? 'hair' : kind]; return !r || (r.same && told) ? null : r; };
// another colour for the iris in a file: how much of each of its three colours, at five places from the pupil out. to, from: rows of
// doc.irises, the colour there as it should be and as the file's picture has it
export function hueOf(irises, to, from = 0) {
  const at = n => (IRIS.test(irises?.[n] || '') ? [0, 6, 12, 18, 24].map(i => [0, 2, 4].map(j => linear(irises[n].slice(i + j, i + j + 2)))) : null), a = at(to), b = at(from);
  return a && b && to !== from ? a.map((c, i) => c.map((x, j) => x / Math.max(0.002, b[i][j]))) : null;
}
// where the same places are on a face (metres): the mean of all, and how far off this one is, a signed byte each in parts of a millimetre
export function placesOf(mean, s, parts = 4) {
  if (!Array.isArray(mean) || typeof s !== 'string') return null;
  const b = atob(s);
  return b.length === mean.length ? Float32Array.from(mean, (m, i) => m / 10000 + ((b.charCodeAt(i) << 24) >> 24) / (1000 * parts)) : null;
}
// EXTRAS: where the parts of a face come from that is put on the head of another file (viewer-face.js): x, the last number of a row of
// people in npc-more.json. id: whose; had: the list; places: theirs and those of the file's own face. null when it isn't one
const LIB = '/api/extras/more/file?src=lp&p=', SKIN = '/api/extras/more/file?src=skin&p=', PART = /^[a-z0-9_]{1,80}$/;
export function faceOf(x, id, had, places) {
  if (!x || typeof x !== 'object' || !HEX16.test(x.skin || '')) return null;
  const shape = n => ({url: LIB + encodeURIComponent(`models/ped_head/${n}.glb`), size: 0, meshopt: true}), out = {key: id, skin: {url: `${SKIN}${x.skin}.png`, size: 0}}, by = places ? {places} : {};
  if (PART.test(x.to || '') && PART.test(x.from || '')) return {...out, to: shape(x.to), from: shape(x.from), ...by};
  if (x.head) return had[x.head] ? {...out, head: had[x.head].base.web, ...by} : null;
  return x.like ? (places ? {...out, ...by} : null) : out;
}
export function withMore(index, doc, base) {
  if (!index || doc?.format !== 'vice-versa-npc/1') return index;
  const ramps = (Array.isArray(doc.ramps) ? doc.ramps : []).map(rampOf), out = {};
  const row = n => (n < 0 && ramps[~n] ? Object.assign([...ramps[~n]], {same: true}) : ramps[n] || null);          // (below zero: the haircut's own colour)
  for (const who of ['lucia', 'jason']) {
    const had = {...index[who]}, form = doc.shapes?.[who] || {}, sits = doc.sits?.[who] || {};
    // where that face has its eyes and its mouth (seat): it goes with the file
    for (const [id, x] of Object.entries(had)) { const sit = sits[id] && placesOf(sits.mean, sits[id], 8); if (sit) had[id] = {...x, base: {web: {...x.base.web, sit}, hd: x.base.hd && {...x.base.hd, sit}}}; }
    const all = out[who] = {...had};
    // hair made on another face, and where it goes on this one (moveOnto)
    const onto = (from, to) => { const a = CUT.test(from) ? 'own' : from, p = a !== to && placesOf(form.mean, form[a]), q = p && placesOf(form.mean, form[to]); return q ? {onto: {key: to, from: p, to: q}} : {}; };
    for (const [id, x] of Object.entries(doc.people?.[who] || {})) {
      if (x === 0) delete all[id];                                // (a file that comes to pieces)
      if (!ID.test(id) || !Array.isArray(x)) continue;
      let face = had[x[0]], at = x[0];
      const fur = had[x[2]]?.hair?.web;
      const cut = typeof x[1] === 'string' && CUT.test(x[1]) ? {url: new URL(x[1], base).href, size: 0, meshopt: true} : had[x[1]]?.hair?.web;
      if (!face || !fur || !cut) continue;
      if (x[5]) {                                                 // (nobody's file has their head: the one of that file is made theirs)
        const {onto: p} = onto(x[0], id), own = faceOf(x[5], id, index[who], p && {from: p.from, to: p.to}), sit = sits[id] && placesOf(sits.mean, sits[id], 8);
        if (!own) continue;
        face = {...face, base: {web: {...face.base.web, face: own, ...(sit ? {sit} : {})}, hd: null}}; at = id;
      }
      const shop = CUT.test(x[1]), whole = x[1] === x[2], mine = shop && x[1].startsWith('characters/');       // (mine: the character's own haircut, out of the file with all of their hair)
      // (4: the hair painted on that face is of another cut; 8: the hair has a bare place to fill)
      // (x[4]: what is done to that haircut to make it more like their own: viewer-recut.js)
      const full = {...(x[3] & 8 ? {full: true} : {}), ...(x[3] & 16 ? {wild: true} : {}), ...(x[4] ? {turn: x[4]} : {})};
      all[id] = {...face, id, ...(x[3] & 4 ? {paint: true} : {}), hair: null, hairs: whole ? [{slot: 'base-hair', src: had[x[1]].hair, only: null, ...full, ...onto(x[1], at)}]
        : [{slot: shop ? 'base-cut' : 'base-hair', src: {web: cut, hd: shop && !mine ? {...cut, url: new URL(`hd/${x[1]}`, base).href} : null}, only: shop && !mine ? null : ['hair'], ...full, ...onto(x[1], at)}, {slot: 'base-face', src: {web: fur, hd: null}, only: FUR, ...onto(x[2], at)}]};
    }
    for (const [id, x] of Object.entries(doc.hair?.[who] || {})) {
      if (!all[id] || !Array.isArray(x)) continue;
      const hue = hueOf(doc.irises, x[3], x[4]);
      all[id] = {...all[id], ramps: {hair: row(x[0]), beard: row(x[1]), brows: row(x[2])}, ...(hue ? {hue} : {})};
    }
  }
  return out;
}

// the look id the character is dressed as (host.npcLook's answer), or '' for the own look, a mix or none
export function lookId(npc) {
  return npc && !npc.own && !npc.mixed && typeof npc.id === 'string' && ID.test(npc.id) ? npc.id : '';
}

// the character entry the stage draws: the player's (app.js m3dManifest chars[who]) with the NPC's base and hair in
// place, its own mesh layers; the player's body shape poses stay (the same skeleton's bones). null: no NPC model
export function charFor(player, npc) {
  if (!player || !npc?.base?.web) return null;
  return {...player, base: {web: npc.base.web, hd: npc.base.hd || null}, hair: npc.hair || null, layers: npc.layers || {}, npc: npc.id,
    skin: npc.skin || [], ...(npc.hairs ? {hairs: npc.hairs} : {}), ...(npc.paint ? {paint: true} : {}), ...(npc.ramps ? {ramps: npc.ramps} : {}), ...(npc.hue ? {hue: npc.hue} : {})};
}

// some looks' bodies come without a skin picture (a plain grey, drawn white): how much the player's own skin picture is
// lightened or darkened for them. want: the look's own tone when it gives one (its colour isn't a grey), else the head's
// near the neck; from: the same place on the player's own. Three linear numbers each
export const isGrey = c => Math.max(...c) - Math.min(...c) < 0.02;
export function skinGain(want, from, least = 0.12) {
  if (!want || !from) return [1, 1, 1];
  return want.map((x, i) => Math.min(2.6, Math.max(least, x / Math.max(0.004, from[i]))));                // (the palest skin has 2.5 times the blue of Lucia's)
}
// EXTRAS: the six colours of skin the game has for a body (engine/bodymatch.py TONES: porcelain, rose, sand, olive, brown, deep)
export const TONES = Object.freeze(['c0a195', 'b58a7b', 'a98265', '9b7962', '624438', '4a362d'].map(h => [0, 2, 4].map(j => linear(h.slice(j, j + 2)))));
// the skin a body has (skin: app.js ndSkin) as a word: its place in TONES, with an x behind it where another one goes with the face. '' where
// it isn't known, and for the player's own
export const skinWord = (skin, npc) => {
  const b = skin?.body, goes = b === (skin?.face ?? (npc ? b : skin?.own));
  return !TONES[b] || (goes && !npc) ? '' : b + (goes ? '' : 'x');
};
// the picture of the face in these people's files is somebody else's, and far lighter than they are: their place in TONES
const FACES = {maleek_rivers: 4, brittney_billysgang: 4};
const apart = (a, b) => a.some((x, i) => Math.max(x, b[i]) > 1.5 * Math.min(x, b[i]));
// the colour a part of the body is drawn in. The files of the game's people have whichever skin their body came with, seldom their own: so it
// is the one the word says, or the one of their neck (tones.head). null, as the file has it: the player's own, and a file with their own
// (C.skin), but for a part of that which is far from the neck
export const skinOf = (C, word, tones, part) => {
  const own = !C?.npc || !!C.skin?.length, neck = tones?.head || null;
  if (part === 'head') return TONES[FACES[C?.npc]] || null;
  if (own && !word.endsWith('x')) return C?.npc && neck && tones[part] && apart(neck, tones[part]) ? neck : null;
  return TONES[parseInt(word)] || (own ? null : neck);
};

// whether an outfit piece is left out under the NPC's own body skin (the player's skin piece of that part of the body)
export function underSkin(C, g) {
  if (!C?.skin?.length || !g?.body) return false;
  return C.skin.some(r => SKIN_SLOTS[r] === g.slot);
}
