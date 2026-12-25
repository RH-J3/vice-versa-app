// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// The new Wardrobe's Looks rail (lane F; ui/wardrobe/CONTRACT.md, "looks.js"): the game's story looks, the save's outfit
// slots, My looks (this browser's library, with our own style tags), Favourites, Recent (the last 30 tried), Randomise
// with pinned pieces kept and constraints, and Compare (two looks side by side or under a wipe, plus a text diff).
// Wearing a look emits look:wear (the builder loads it as one undo step). It reads data.storyLooks() and
// data.saveOutfits(); while those answer nothing (lane C's stubs), it reads the same engine data itself through host.api
// (FALLBACKS below), so the rail is real from day one. Pictures of looks are made with viewer.renderTo(): My looks when
// saved, any look right after it is worn, and a section's looks on "Make pictures". Nothing here writes to the save.
// No DOM, window or storage is touched at import time (Node imports this file).
export const NAME = 'looks';
export const LANE = 'F';
// our own style tags for My looks (CONTRACT.md, clean room): [key, English label]
export const STYLE_TAGS = Object.freeze([['everyday', 'Everyday'], ['street', 'Street'], ['smart', 'Smart'], ['night', 'Night out'],
  ['beach', 'Beach'], ['sport', 'Sport'], ['work', 'Work'], ['heist', 'Heist'], ['biker', 'Biker'], ['retro', 'Retro'],
  ['dark', 'Dark'], ['bright', 'Bright'], ['story', 'Story']]);
// the rail's sections: [key, English label]
export const SOURCES = Object.freeze([['story', 'Story looks'], ['save', 'In this save'], ['mine', 'My looks'], ['favs', 'Favourites'], ['recent', 'Recent']]);
// lane F's own: each section's icon, its title in the icons rail (looks.css, under 120 px)
const SOURCE_ICONS = Object.freeze({story: 'flag', save: 'save', mine: 'hanger', favs: 'heart', recent: 'time'});
export const RECENT_MAX = 30;
export const FAVS_MAX = 500;                       // favourite pieces kept in this browser (ui/favpieces.js MAX)
export const KEYS = Object.freeze({looks: 'sg-wdx-looks', favs: 'sg-wdx-favs', recent: 'sg-wdx-recent'});   // localStorage
// lane F's own (not in the contract's block, read by nobody else)
export const LOOKS_MAX = 200;                       // My looks kept in this browser
export const THUMB = Object.freeze({w: 120, h: 160});   // a look's picture (3:4), rendered at twice this, kept at one and a half
export const CMP = Object.freeze({w: 480, h: 640});     // Compare's pictures (3:4), kept at one and a half
export const PAGE = 40;                             // looks drawn at once in a section ("Show more" adds as many)
export const PICTURES_AT_ONCE = 12;                 // "Make pictures" dresses and renders at most this many in one go
// EXTRAS: My looks is a wall of large pictures, head to toe: too large for localStorage, so they have a box of their own in
// this browser (IndexedDB); and the file My looks are shared in
export const WALL = Object.freeze({w: 450, h: 600, db: 'vv-looks', store: 'pics', v: 2});
export const LOOKS_FILE = Object.freeze({type: 'vice-versa-looks', v: 1, max: 1024 * 1024, pieces: 60});
// what Randomise rolls, one piece each at most: [key (a data.CATEGORIES key), English label]
export const ROLL = Object.freeze([['tops', 'Top'], ['bottoms', 'Bottoms'], ['full', 'One-piece'], ['shoes', 'Shoes'], ['hats', 'Hat or mask'],
  ['glasses', 'Glasses'], ['jewellery', 'Jewellery'], ['hair', 'Hair']]);
// the 3D slot words (Item.part, the export's) of each roll group, for items the catalogue doesn't place
const PART_GROUP = Object.freeze({top: 'tops', outer: 'tops', bottom: 'bottoms', full: 'full', feet: 'shoes', hat: 'hats', mask: 'hats',
  neck: 'jewellery', watch: 'jewellery', bracelet: 'jewellery', hair: 'hair'});
// in a roll of everything, the chance an accessory group gets a piece (the clothes always do; the rest come off)
const ODDS = Object.freeze({hats: 0.35, glasses: 0.3, jewellery: 0.45});
const NOW = /^save:(current|\w+:now)$/;             // EXTRAS: the look a save says is worn now
const NEUTRAL = ['black', 'white', 'grey'];         // colour families that go with any (sameColour's second choice)
// EXTRAS (worn.js, "Surprise me"): how often the extras come along against ODDS, in each mood ('colours' keeps the pieces)
const MOOD_ODDS = Object.freeze({calm: 0.4, wild: 1.7, colours: 1});
const ONE_PIECE = 0.15;                             // how often a full roll picks a one-piece instead of top and bottoms
const HEX8 = /^[0-9a-f]{8}$/;
const PAIR = /^p[0-9a-z]{6,24}$/;                   // EXTRAS: two looks saved together, worn together
const WHO = ['lucia', 'jason'];
const TAG_KEYS = new Set(STYLE_TAGS.map(t => t[0]));
const SOURCE_KEYS = new Set([...SOURCES.map(s => s[0]), 'shared']);
const ROLL_KEYS = ROLL.map(r => r[0]);
const SAFE_URL = /^(data:image\/(png|webp|jpeg);base64,[a-z0-9+/=]+$|blob:|https:\/\/|\/(?!\/))/i;

const clone = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
const piece = (id, state = null) => ({id, state: HEX8.test(state || '') ? state : null, hidden: false, pinned: false});

// an Outfit from anything shaped like one (kits [[id, state]] or [{id, state}], or pieces), each garment once
export function toOutfit(x, who) {
  const seen = new Set(), pieces = [];
  const src = Array.isArray(x?.pieces) ? x.pieces : Array.isArray(x?.kits) ? x.kits : Array.isArray(x?.garments) ? x.garments : [];
  for (const k of src) {
    const id = String(Array.isArray(k) ? k[0] : k?.id || '').toLowerCase(), st = String(Array.isArray(k) ? k[1] || '' : k?.state || '').toLowerCase();
    if (!HEX8.test(id) || seen.has(id)) continue;
    seen.add(id);
    pieces.push({...piece(id, st), pinned: !!k?.pinned, hidden: false});
  }
  const hex = v => (HEX8.test(String(v || '').toLowerCase()) ? String(v).toLowerCase() : null);
  const flag = Number.isInteger(x?.flag) && x.flag >= 0 && x.flag <= 999 ? x.flag : 0;
  return {who: WHO.includes(who) ? who : 'lucia', slot: hex(x?.slot), label: hex(x?.label), flag, allowUnwritten: !!x?.allowUnwritten, pieces};
}

// a Look (CONTRACT.md "Data shapes") from what a source gave, or null when it has no garments
export function toLook(x, source, who) {
  if (!x || typeof x !== 'object') return null;
  const outfit = toOutfit(x.outfit || x, who);
  if (!outfit.pieces.length) return null;
  const bytes = Number(x.hd?.bytes ?? x.hd?.size);
  const url = typeof x.thumb?.url === 'string' && SAFE_URL.test(x.thumb.url) ? x.thumb.url : null;
  return {id: String(x.id || '').slice(0, 80) || `${source}:${outfit.pieces.map(p => p.id).join('').slice(0, 40)}`, who: outfit.who,
    source: SOURCE_KEYS.has(x.source) ? x.source : source, name: String(x.name ?? '').slice(0, 80), game: !!x.game,
    tags: (Array.isArray(x.tags) ? x.tags : []).filter(t => TAG_KEYS.has(t)), outfit,
    hd: Number.isFinite(bytes) && bytes > 0 ? {bytes} : null, thumb: url ? {url} : null,
    // a story look's game outfit id (the key of the 3D manifest's whole looks, for viewer.showLook), else null
    gameOutfit: HEX8.test(String(x.gameOutfit || '').toLowerCase()) ? String(x.gameOutfit).toLowerCase() : null,
    ...(Number.isFinite(x.at) ? {at: x.at} : {}), ...(PAIR.test(x.pair || '') ? {pair: x.pair} : {})};
}

// EXTRAS: a part of a look put on over what is worn now: 'outfit' (the clothes, with the hair and face as they are) or 'face'
// (the hair, beard, brows, lashes and nails, with the clothes as they are). face(id): whether a piece belongs to the face
export function mixLook(look, now, part, face) {
  const take = look.pieces.filter(p => face(p.id) === (part === 'face')), ids = new Set(take.map(p => p.id));
  const keep = now.pieces.filter(p => face(p.id) !== (part === 'face') && !ids.has(p.id)), of = part === 'face' ? now : look;
  return {...now, who: look.who, label: of.label ?? null, flag: of.flag || 0, allowUnwritten: !!(look.allowUnwritten || now.allowUnwritten), pieces: [...keep, ...take].map(p => ({...p}))};
}
// EXTRAS: what makes two looks the same: whose they are and the pieces, each in its way of wearing
export const lookKey = l => `${l.who}|${l.outfit.pieces.map(p => p.id + (p.state || '')).sort().join()}`;
// EXTRAS: My looks as a file: what a look holds and nothing else (no pictures, no save)
export function looksText(looks) {
  return JSON.stringify({type: LOOKS_FILE.type, v: LOOKS_FILE.v, looks: looks.map(l => ({who: l.who, name: l.name, ...(l.tags.length ? {tags: l.tags} : {}), ...(l.pair ? {pair: l.pair} : {}),
    ...(l.outfit.label ? {label: l.outfit.label} : {}), ...(l.outfit.flag ? {flag: l.outfit.flag} : {}), ...(l.outfit.allowUnwritten ? {unwritten: true} : {}),
    pieces: l.outfit.pieces.map(p => (p.state ? [p.id, p.state] : [p.id]))}))}, null, 1);
}
// and read again, strictly: null for anything that isn't such a file, else its looks (a look that makes no sense is left out)
export function readLooks(text) {
  let d = null;
  try { d = typeof text === 'string' && text.length <= LOOKS_FILE.max ? JSON.parse(text) : null; } catch { d = null; }
  if (!d || typeof d !== 'object' || d.type !== LOOKS_FILE.type || d.v !== LOOKS_FILE.v || !Array.isArray(d.looks)) return null;
  const out = [];
  for (const x of d.looks.slice(0, LOOKS_MAX)) {
    if (!x || typeof x !== 'object' || !WHO.includes(x.who) || !Array.isArray(x.pieces) || !x.pieces.length || x.pieces.length > LOOKS_FILE.pieces) continue;
    if (!x.pieces.every(p => Array.isArray(p) && HEX8.test(p[0]) && (p[1] === undefined || HEX8.test(p[1])))) continue;
    const l = toLook({id: 'mine:file', name: typeof x.name === 'string' ? x.name.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) : '', tags: x.tags, pair: x.pair,
      outfit: {pieces: x.pieces.map(([id, state]) => ({id, state})), label: x.label, flag: x.flag, allowUnwritten: x.unwritten === true}}, 'mine', x.who);
    if (l) out.push(l);
  }
  return out;
}

// the roll group of an Item: its category when it's one Randomise rolls, else its 3D slot word's
export function groupOf(it) {
  if (!it) return null;
  if (ROLL_KEYS.includes(it.cat)) return it.cat;
  if (it.m3d?.hair) return 'hair';
  return PART_GROUP[it.part] || null;
}

// the tier a piece is rolled from: 0 the character's own wardrobe, 1 a story piece, 2 others' (Experimental only)
const tierOf = it => (it.fits === 'kit' || it.fits === 'npc' ? 2 : it.fits === 'story' ? 1 : 0);

// FALLBACKS: the engine's data for the rail while data.storyLooks() and data.saveOutfits() answer nothing (lane C's
// stubs). The same endpoints lane C reads (CONTRACT.md, "Engine endpoints"); once data.js answers, these never run.
async function fallbackStory(host, who, signal) {
  if (typeof host.api !== 'function') return [];
  const file = host.file?.() || '', out = [];
  const looks3d = host.models3d?.()?.manifest?.looks?.[who] || {};
  const hd = o => { const s = looks3d[o.gameOutfit]?.src?.hd; return s?.size ? {bytes: s.size} : null; };
  let rows = null;
  if (file) {   // with a save: its outfits listing (/api/items 'outfits'), the story ones and the bundled ones
    try { rows = (await host.api('/api/items?file=' + encodeURIComponent(file)))?.outfits?.characters?.find(c => c.key === who)?.outfits || null; } catch { rows = null; }
  }
  if (signal?.aborted) return [];
  if (!rows) {  // without one: the bundled outfits of the clothing catalogue
    try { rows = ((await host.api('/api/garments'))?.outfits || []).filter(o => o.who === who); } catch { rows = []; }
  }
  for (const o of rows) {
    const l = toLook({id: 'story:' + o.id, name: o.title || o.name || '', game: !!(o.title || o.name), tags: ['story'], garments: o.garments, kits: o.kits,
      label: o.label, flag: o.flag, hd: hd(o), gameOutfit: o.gameOutfit}, 'story', who);
    if (l) out.push(l);
  }
  return out;
}
async function fallbackSave(host, who) {
  if (typeof host.outfitEditor !== 'function') return [];
  let d = null;
  try { d = await host.outfitEditor(); } catch { d = null; }
  const c = d?.characters?.find(x => x.key === who);
  if (!c) return [];
  const out = [], now = c.current && toLook({id: `save:${who}:now`, name: 'Wearing now', kits: c.current.kits, slot: c.current.slot}, 'save', who);
  if (now) out.push(now);
  (c.slots || []).forEach((s, i) => {
    if (s.empty || s.unknown) return;
    const l = toLook({id: `save:${who}:${s.slot}`, name: s.labelName || `Outfit slot ${i + 1}`, game: !!s.labelName, kits: s.kits, slot: s.slot,
      label: s.label, flag: s.flag}, 'save', who);
    if (l) out.push(l);
  });
  return out;
}

// a small person outline for a look without a picture (our own drawing)
const SILHOUETTE = '<svg class="wdx-lk-sil" viewBox="0 0 30 40" aria-hidden="true"><circle cx="15" cy="7" r="4.5"/><path d="M8 14.5c0-1.7 1.3-3 3-3h8c1.7 0 3 1.3 3 3V26h-2.5v11.5h-3.6V27h-1.8v10.5H10.5V26H8z"/></svg>';
const ICON = n => `<svg class="icon" aria-hidden="true"><use href="#i-${n}"/></svg>`;
// the heart of a favourite: full (the drawing of the icon set is an outline)
const HEART = on => (on ? `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>` : ICON('heart'));

export function create(ctx = {}) {
  const host = ctx.host || {}, bus = ctx.bus || null, store = ctx.store || null;
  const esc = typeof ctx.esc === 'function' ? ctx.esc : s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // a text in the page's language with its numbers filled in first: the page translates "Look 3" by its key "Look {0}",
  // never the bare key
  const fill = (s, a) => String(s).replace(/\{(\d+)\}/g, (m, i) => (a[i] ?? m));
  const t = (s, ...a) => (typeof ctx.t === 'function' ? ctx.t(fill(s, a)) : fill(s, a));
  // localStorage (ctx.local in tests); read when needed, never at import
  const local = () => (ctx.local !== undefined ? ctx.local : (typeof localStorage !== 'undefined' ? localStorage : null));
  const offs = [];
  let el = null, body = null;
  const cache = {story: {}, save: {}};                  // who -> Promise<[Look]>
  const thumbs = new Map();                             // who|look id -> data URL (story and save looks, this session)
  const pk = l => `${l.who}|${l.id}`;                   // EXTRAS: Lucia's and Jason's slots have the same ids
  // hdLook: the story look shown whole in high detail on the stage (viewer.showLook), until anything is put on
  const view = {open: null, q: '', shown: PAGE, tag: '', panel: null, removed: null, busy: '', cmp: null, hdLook: null, backup: false,
    name: '', newname: null, tags: new Set(), both: false, card: null, ask: null, whose: ''};               // EXTRAS: the wall of My looks: the save form, the card that is open, the one asked about, whose looks
  let pool = null;                                      // Randomise's pieces by group: {who, n, groups: {key: [Item]}}
  let queue = Promise.resolve();                        // viewer work (dress, render, restore) one job at a time
  let alive = true;

  const who = () => store?.get().who || host.who?.() || 'lucia';
  const emit = (n, d) => bus?.emit(n, d);
  const toast = (text, kind = 'info') => emit('toast', {text, kind});

  // ---- storage
  function read(key, fallback) {
    try { const x = JSON.parse(local()?.getItem(key) || 'null'); return x && x.v === 1 ? x : fallback; } catch { return fallback; }
  }
  function write(key, x) {
    try { local()?.setItem(key, JSON.stringify({...x, v: 1})); return true; } catch { return false; }
  }
  const mine = () => (read(KEYS.looks, {looks: []}).looks || []).map(l => toLook(l, 'mine', l?.who)).filter(Boolean);
  // My looks, kept; when the browser is out of room the oldest pictures go first, then it gives up (false)
  function keepMine(list) {
    let looks = list.slice(0, LOOKS_MAX);
    if (write(KEYS.looks, {looks})) return true;
    const order = looks.map((l, i) => [l.at || 0, i]).filter(([, i]) => looks[i].thumb).sort((a, b) => a[0] - b[0]);
    for (const [, i] of order) {
      looks = looks.map((l, j) => (j === i ? {...l, thumb: null} : l));
      if (write(KEYS.looks, {looks})) return true;
    }
    toast('This browser has no room left for more looks.', 'error');
    return false;
  }
  const favsOf = () => { const f = read(KEYS.favs, {items: [], looks: []}); return {items: Array.isArray(f.items) ? f.items : [], looks: Array.isArray(f.looks) ? f.looks : []}; };
  const recentOf = () => { const r = read(KEYS.recent, {items: [], looks: []}); return {items: Array.isArray(r.items) ? r.items : [], looks: Array.isArray(r.looks) ? r.looks : []}; };

  // ---- the lists
  async function list(source, w = who()) {
    if (!WHO.includes(w)) return [];
    if (source === 'story' || source === 'save') {
      cache[source][w] ||= (async () => {
        let got = [];
        try { got = await (source === 'story' ? ctx.data?.storyLooks?.(w) : ctx.data?.saveOutfits?.(w)) || []; } catch (e) { emit('error', {module: NAME, code: source, detail: String(e?.message || e)}); }
        let out = got.map(l => toLook(l, source, w)).filter(Boolean);
        if (!out.length) out = source === 'story' ? await fallbackStory(host, w, ctx.signal) : await fallbackSave(host, w);
        return out.map(l => (thumbs.has(pk(l)) && !l.thumb ? {...l, thumb: {url: thumbs.get(pk(l))}} : l));
      })();
      const out = await cache[source][w];
      return out.map(l => (!l.thumb && thumbs.has(pk(l)) ? {...l, thumb: {url: thumbs.get(pk(l))}} : l));
    }
    if (source === 'mine') return mine().filter(l => l.who === w);
    if (source === 'favs') return favsOf().looks.map(l => toLook(l, l?.source || 'mine', l?.who)).filter(l => l && l.who === w).map(withThumb);
    if (source === 'recent') return recentOf().looks.map(l => toLook(l, l?.source || 'mine', l?.who)).filter(l => l && l.who === w).map(withThumb);
    return [];
  }
  const withThumb = l => (!l.thumb && thumbs.has(pk(l)) ? {...l, thumb: {url: thumbs.get(pk(l))}} : l);
  // a Look by id among what this rail knows (for wear(id), Compare, favourites)
  async function find(id, w = who()) {
    for (const s of ['mine', 'save', 'story', 'favs', 'recent']) {
      const l = (await list(s, w)).find(x => x.id === id);
      if (l) return l;
    }
    return null;
  }

  // ---- wearing
  function wear(look) {
    if (typeof look === 'string') { find(look).then(l => { if (l) wear(l); }); return; }
    const l = toLook(look, look?.source || 'mine', look?.who || who());
    if (!l) return;
    emit('look:wear', {look: l, source: l.source});
    remember('look', l);
    if (!l.thumb && !thumbs.has(pk(l))) afterDress(l);
  }

  // EXTRAS: what belongs to the face: hair, beard, brows, lashes, body hair and the nails (a salon does those)
  const isFace = w => id => { const it = ctx.data?.item?.(id, w); return !!it && (it.cat === 'hair' || groupOf(it) === 'hair' || it.sub === 'nails'); };
  const hasFace = l => l.outfit.pieces.some(p => isFace(l.who)(p.id));
  const worn = (ps, more = []) => [...new Map([...more, ...ps].map(p => [p.id, p.state || ''])).entries()].map(x => x.join(':')).sort().join();
  // a card of My looks put on: whole, only the outfit or only the hair and face; both people for a pair. One undo step each,
  // and what is locked stays on
  async function wearCard(looks, part = '') {
    const w = who(), l = looks.find(x => x.who === w) || looks[0];
    if (!l) return false;
    if (view.busy) view.busy = 'stopping';
    if (l.who !== w && typeof ctx.setWho === 'function') await ctx.setWho(l.who);
    let n = 0;
    for (const x of looks) {
      if (!part) { emit('look:wear', {look: x, source: 'mine'}); remember('look', x); n++; continue; }
      const now = store?.outfit(x.who), next = now && mixLook(x.outfit, now, part, isFace(x.who));
      if (!next || !next.pieces.length || worn(next.pieces, now.pieces.filter(p => p.pinned)) === worn(now.pieces)) continue;
      if (ctx.builder?.apply?.({type: 'load', who: x.who, outfit: next, keepPinned: true})) n++;
    }
    const text = !n ? 'That’s what is on already.' : part === 'outfit' ? 'Only the outfit is on. Hair and face stayed as they were.' : part === 'face' ? 'Only the hair and face are on. The clothes stayed as they were.'
      : looks.length > 1 ? 'Lucia and Jason are both dressed.' : 'The whole look is on.';
    emit('toast', {text, kind: 'info', undo: n > 0});
    emit('announce', {text});
    draw();
    return n > 0;
  }

  // ---- My looks
  function saveLook(name, {tags = [], outfit = null, pair = null} = {}) {
    const w = outfit?.who || who(), o = toOutfit(outfit || store?.outfit(w) || {}, w);
    if (!o.pieces.length) return '';
    const all = mine();
    if (all.length >= LOOKS_MAX) { toast(`You have ${LOOKS_MAX} looks saved. Remove one to save another.`, 'error'); return ''; }
    const id = 'mine:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60) || t('Look {0}', all.filter(l => l.who === w).length + 1);
    const look = {id, who: w, source: 'mine', name: clean, game: false, tags: [...new Set(tags)].filter(x => TAG_KEYS.has(x)), outfit: o, hd: null, thumb: null, at: Date.now(), ...(PAIR.test(pair || '') ? {pair} : {})};
    if (!keepMine([look, ...all])) return '';
    // the picture: what the stage shows now, when it is this outfit
    if (w === who() && (!outfit || sameAsDraft(o, w))) portrait(look).then(draw);
    draw();
    return id;
  }
  function renameLook(id, name) {
    const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60), all = mine(), i = all.findIndex(l => l.id === id);
    if (i < 0 || !clean) return false;
    all[i] = {...all[i], name: clean};
    const ok = keepMine(all);
    syncFav(all[i]);
    draw();
    return ok;
  }
  function removeLook(id) {
    const all = mine(), i = all.findIndex(l => l.id === id);
    if (i < 0) return false;
    view.removed = [{look: all[i], at: i}];
    all.splice(i, 1);
    const ok = keepMine(all);
    draw();
    return ok;
  }
  function restoreRemoved() {
    const r = view.removed;
    if (!r) return false;
    const all = mine();
    for (const x of [...r].reverse()) { all.splice(Math.min(x.at, all.length), 0, x.look); if (x.fav) favourite('look', x.look, true); }
    view.removed = null;
    keepMine(all);
    draw();
    return true;
  }
  // EXTRAS: a card of the wall and its heart, one look or two that belong together; Undo brings back all of it
  function removeCard(ids) {
    const all = mine(), gone = [];
    for (const id of ids) {
      const i = all.findIndex(l => l.id === id);
      if (i < 0) continue;
      const fav = isFavourite('look', id);
      gone.push({look: all[i], at: i, fav});
      all.splice(i, 1);
      if (fav) { const f = favsOf(); write(KEYS.favs, {...f, looks: f.looks.filter(x => x.id !== id)}); }
    }
    if (!gone.length) return false;
    view.removed = gone; view.card = null; view.ask = null;
    const ok = keepMine(all);
    draw();
    return ok;
  }
  // EXTRAS: what is on now as a card: this person's look, or both people's, worn together from then on
  async function saveCard(name, {tags = [], both = false} = {}) {
    const w = who(), other = WHO.find(x => x !== w), pair = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    let two = null;
    if (both) {
      const o = store?.outfit(other);
      two = toOutfit(o?.pieces.length ? o : (await list('save', other)).find(l => NOW.test(l.id))?.outfit || {}, other);
      if (!two.pieces.length) two = null;
      if (two && mine().length + 2 > LOOKS_MAX) { toast(`You have ${LOOKS_MAX} looks saved. Remove one to save another.`, 'error'); return ''; }
    }
    const id = saveLook(name, {tags, pair: two ? pair : null});
    if (!id) return '';
    if (two) saveLook(mine().find(l => l.id === id)?.name || name, {tags, outfit: two, pair});
    if (both && !two) toast(other === 'jason' ? 'Jason has nothing on yet, so only Lucia’s look was saved.' : 'Lucia has nothing on yet, so only Jason’s look was saved.');
    return id;
  }
  function duplicateLook(id) {
    const all = mine(), l = all.find(x => x.id === id);
    if (!l) return '';
    const to = saveLook(`${l.name} (${t('copy')})`, {tags: l.tags, outfit: l.outfit}), url = big.get(id);
    if (to && url) { big.set(to, url); thumbs.set(pk({who: l.who, id: to}), url); inBox('readwrite', o => o.put(url, to)); draw(); }      // EXTRAS: with its picture
    return to;
  }
  // move one of My looks by delta places among the character's looks (drag or Alt+arrows)
  function moveLook(id, delta) {
    const all = mine(), i = all.findIndex(l => l.id === id);
    if (i < 0) return false;
    const same = all.map((l, j) => [l, j]).filter(([l]) => l.who === all[i].who).map(([, j]) => j);
    const at = same.indexOf(i), to = same[Math.max(0, Math.min(same.length - 1, at + delta))];
    if (to === undefined || to === i) return false;
    const [x] = all.splice(i, 1);
    all.splice(to, 0, x);
    keepMine(all);
    draw();
    return true;
  }
  // a favourite look keeps a copy of the look: keep it in step with a rename
  function syncFav(l) {
    const f = favsOf(), i = f.looks.findIndex(x => x.id === l.id);
    if (i >= 0) { f.looks[i] = {...l, thumb: null}; write(KEYS.favs, f); }
  }

  // ---- favourites and recents
  // a piece is favoured per character, in the colour it was given in (its id is that colour's): {id, who, at}, newest
  // first, the same record the classic Outfit editor's hearts read and write (ui/favpieces.js, 1.58.0)
  function favourite(kind, id, on = true, w = who()) {
    const f = favsOf();
    if (kind === 'item') {
      if (!HEX8.test(id || '')) return false;
      f.items = f.items.filter(x => !(x?.id === id && (!x.who || x.who === w)));
      if (on) f.items = [{id, who: w, at: Date.now()}, ...f.items].slice(0, FAVS_MAX);
    } else if (kind === 'look') {
      const lk = typeof id === 'object' ? toLook(id, id.source || 'mine', id.who) : null, key = lk ? lk.id : String(id || '');
      if (!key) return false;
      f.looks = f.looks.filter(x => x.id !== key);
      if (on) {
        if (!lk) { find(key).then(l => { if (l) favourite('look', l, true); }); return true; }
        f.looks.unshift({...lk, thumb: lk.source === 'mine' ? null : lk.thumb});
      }
    } else return false;
    const ok = write(KEYS.favs, f);
    draw();
    return ok;
  }
  function isFavourite(kind, id, w = who()) {
    const f = favsOf();
    return kind === 'item' ? f.items.some(x => x?.id === id && (!x.who || x.who === w)) : kind === 'look' ? f.looks.some(x => x.id === id) : false;
  }
  // the character's favourite pieces (garment ids, each the colour it was favoured in), newest first; kind 'look': the
  // favourite looks' ids
  function favourites(kind = 'item', w = who()) {
    const f = favsOf();
    if (kind === 'look') return f.looks.filter(l => l?.who === w).map(l => l.id);
    const seen = new Set();
    return f.items.filter(x => HEX8.test(x?.id || '') && (!x.who || x.who === w) && !seen.has(x.id) && seen.add(x.id)).map(x => x.id);
  }
  // a heart pressed here (the rail's pieces) or favourites imported: Browse and the Wearing strip hear it on the bus
  const told = (id, on) => emit('item:fav', {id, on, from: NAME});
  function remember(kind, x) {
    const r = recentOf();
    if (kind === 'item') { r.items = [{id: x, who: who()}, ...r.items.filter(y => y.id !== x)].slice(0, RECENT_MAX); }
    else { r.looks = [{...x, thumb: null}, ...r.looks.filter(y => y.id !== x.id)].slice(0, RECENT_MAX); }
    write(KEYS.recent, r);
    if (view.open === 'recent') draw();
  }
  // the garments tried last for the character, newest first
  const recent = (w = who()) => recentOf().items.filter(x => !x.who || x.who === w).map(x => x.id).filter(id => HEX8.test(id)).slice(0, RECENT_MAX);

  // ---- Randomise
  function pieces(w) {
    const d = ctx.data;
    if (!d?.query || !d?.item) return null;
    const q = d.query({who: w, limit: Infinity}) || {ids: [], total: 0};
    if (pool && pool.who === w && pool.n === q.total) return pool.groups;
    const groups = Object.fromEntries(ROLL_KEYS.map(k => [k, []]));
    for (const id of q.ids || []) {
      const it = d.item(id, w), g = groupOf(it);
      if (g && it.cat !== 'under' && it.sub !== 'socks') groups[g].push(it);          // EXTRAS: a roll never dresses anybody in underwear, or in socks alone
    }
    pool = {who: w, n: q.total, groups};
    return groups;
  }
  // slots: roll keys or 3D slot words (CONTRACT.md 'part words'); the rest stay as they are
  const rollKeys = slots => [...new Set(slots.map(s => (ROLL_KEYS.includes(s) ? s : PART_GROUP[s])).filter(Boolean))];
  // EXTRAS: the same clothes in other colours (every piece that isn't locked; the hair keeps its own): one colour family
  // for the pieces that come in it, a quiet colour for the rest. Only colours the save takes, as every roll
  function recolour(w, o, rnd, st) {
    const item = id => ctx.data.item(id, w), any = xs => xs[Math.floor(rnd() * xs.length)] || null;
    const list = o.pieces.map(p => {
      const it = item(p.id);
      if (!it || p.pinned || groupOf(it) === 'hair') return [p, []];
      const is = st(p.id), cs = [...new Set(it.colours || [])].filter(c => c !== p.id && ['safe', 'added', ...(['experimental', 'unknown'].includes(is) ? [is] : [])].includes(st(c))).map(item).filter(Boolean);
      const solid = cs.filter(x => x.m3d);
      return [p, it.m3d && solid.length ? solid : cs];
    });
    const fams = list.flatMap(([, cs]) => [...new Set(cs.map(x => x.colour?.family))]).filter(f => f && !NEUTRAL.includes(f));
    if (!list.some(([, cs]) => cs.length)) { toast('None of these pieces comes in another colour.'); return false; }
    const family = any(fams);
    let n = 0;
    const next = list.map(([p, cs]) => {
      const lead = cs.filter(x => x.colour?.family === family), calm = cs.filter(x => NEUTRAL.includes(x.colour?.family));
      const it = any(lead.length ? lead : calm.length ? calm : cs);
      if (!it) return p;
      n++;
      return {...p, id: it.id};
    });
    const done = !!ctx.builder?.apply?.({type: 'load', who: w, outfit: {...clone(o), who: w, pieces: next}});
    if (done) emit('announce', {text: n === 1 ? 'Randomised: 1 piece changed.' : `Randomised: ${n} pieces changed.`});
    return done;
  }
  // a random outfit as one undo step (through the builder): what is pinned and what isn't rolled stays on
  function randomise(opts = {}) {
    const w = WHO.includes(opts.who) ? opts.who : who(), rnd = typeof opts.random === 'function' ? opts.random : Math.random;
    const groups = pieces(w), o = store?.outfit(w), mood = opts.mood in MOOD_ODDS ? opts.mood : null;
    if (!groups || !o) return false;
    const item = id => ctx.data.item(id, w);
    const exp = !!host.experimental?.() && opts.experimental !== false && (opts.experimental === true || !!prefRoll().experimental);
    const owned = !!opts.owned, keepHair = opts.keepHair !== false;
    const all = !Array.isArray(opts.slots);
    let roll = new Set(all ? ROLL_KEYS.filter(k => !prefRoll().locked.includes(k)) : rollKeys(opts.slots));
    if (keepHair && (all || !opts.slots.includes('hair'))) roll.delete('hair');
    const gOf = p => groupOf(item(p.id));
    const pinned = o.pieces.filter(p => p.pinned);
    for (const p of pinned) { const g = gOf(p); roll.delete(g); if (g === 'full') { roll.delete('tops'); roll.delete('bottoms'); } if (g === 'tops' || g === 'bottoms') roll.delete('full'); }
    // a one-piece and separates never together: a full roll picks one of the two; a worn one-piece comes off with a
    // rolled top or bottoms (and both are rolled then)
    if (roll.has('full') && (roll.has('tops') || roll.has('bottoms'))) {
      if (roll.has('tops') && roll.has('bottoms') && rnd() < ONE_PIECE && groups.full.length) { roll.delete('tops'); roll.delete('bottoms'); } else roll.delete('full');
    }
    const keptFull = o.pieces.find(p => !roll.has(gOf(p)) && gOf(p) === 'full');
    if (keptFull && !keptFull.pinned && (roll.has('tops') || roll.has('bottoms'))) { roll.add('tops'); roll.add('bottoms'); }
    if (roll.has('full')) { for (const g of ['tops', 'bottoms']) if (!pinned.some(p => gOf(p) === g)) roll.add(g + ':off'); }
    if (!roll.size) { toast('Every part is locked or pinned, so there is nothing to roll.'); return false; }
    const off = g => roll.has(g) || roll.has(g + ':off') || (g === 'full' && keptFull && !keptFull.pinned && roll.has('tops'));
    const kept = o.pieces.filter(p => p.pinned || !off(gOf(p)));
    const taken = new Set(kept.map(p => item(p.id)?.slot).filter(Boolean));
    // the candidates of a group: the character's own first, then story pieces, then (Experimental) others'; with a 3D
    // model when any has one; in the colour family when asked
    // never a piece the save would refuse (the builder's estimate: a way of wearing nobody has tested, a piece the game
    // never gave this character); experimental ones only when asked, else when nothing calmer is left
    const st = id => { try { return ctx.builder?.status?.(id, w) || 'unknown'; } catch { return 'unknown'; } };
    if (mood === 'colours') return recolour(w, o, rnd, st);
    const choose = (g, family, fits = () => true) => {
      let c = groups[g].filter(it => fits(it) && (!owned || it.owned === true) && (exp || tierOf(it) < 2) && !(it.slot && taken.has(it.slot)) && st(it.id) !== 'refused');
      // pieces the save is known to take first (safe, or added to the wardrobe), then the rest
      const sure = c.filter(it => ['safe', 'added'].includes(st(it.id)));
      if (sure.length || (mood && ODDS[g] !== undefined)) c = sure;          // EXTRAS: a mood goes without an extra rather than take one nobody knows
      else if (!exp) { const calm = c.filter(it => st(it.id) !== 'experimental'); if (calm.length) c = calm; }
      for (const tier of [0, 1, 2]) { const x = c.filter(it => tierOf(it) === tier); if (x.length) { c = x; break; } }
      const with3d = c.filter(it => it.m3d);
      if (with3d.length) c = with3d;
      if (family && g !== 'hair') {
        const same = c.filter(it => it.colour?.family === family), calm = c.filter(it => NEUTRAL.includes(it.colour?.family));
        c = same.length ? same : calm.length ? calm : c;
      }
      const it = c.length ? c[Math.floor(rnd() * c.length)] : null;
      if (!mood || !it) return it;
      // EXTRAS: in which of its colours: calm takes a quiet one or the outfit's, wild any
      const cs = (it.colours || []).map(item).filter(x => x && !!x.m3d === !!it.m3d && st(x.id) === st(it.id));
      const quiet = mood === 'calm' ? cs.filter(x => (family && x.colour?.family === family) || NEUTRAL.includes(x.colour?.family)) : cs;
      return quiet.length ? quiet[Math.floor(rnd() * quiet.length)] : it;
    };
    let family = null;
    if (opts.sameColour || mood === 'calm') {
      const lead = ['tops', 'full', 'bottoms', 'shoes'].find(g => roll.has(g) && groups[g].length);
      family = lead ? choose(lead, null)?.colour?.family || null : null;
    }
    const picked = [];
    for (const g of ROLL_KEYS) {
      if (!roll.has(g)) continue;
      if (all && ODDS[g] !== undefined && rnd() >= ODDS[g] * (MOOD_ODDS[mood] || 1)) continue;    // this time without one
      let it = choose(g, family);
      if (!it) continue;
      // EXTRAS: a jacket or a vest goes over a top, never on bare skin: a mood takes both, a plain roll the top alone
      if (g === 'tops' && it.part === 'outer') {
        const top = mood && choose(g, family, x => x.part !== 'outer' && !(it.slot && x.slot === it.slot));
        if (top) { picked.push(piece(top.id)); if (top.slot) taken.add(top.slot); } else it = choose(g, family, x => x.part !== 'outer') || it;
      }
      picked.push(piece(it.id));
      if (it.slot) taken.add(it.slot);
    }
    if (!picked.length && kept.length === o.pieces.length) { toast('Nothing fits these choices. Try fewer limits.'); return false; }
    const next = {...clone(o), who: w, pieces: [...kept, ...picked]};
    const ok = ctx.builder?.apply ? ctx.builder.apply({type: 'load', who: w, outfit: next}) : !!store?.commit(next, {who: w, label: 'Randomised'});
    if (ok) emit('announce', {text: picked.length === 1 ? 'Randomised: 1 piece changed.' : `Randomised: ${picked.length} pieces changed.`});
    return !!ok;
  }
  // Randomise's choices, kept in the page's preferences
  const ROLL_DEFAULT = {locked: [], sameColour: false, owned: false, experimental: false, keepHair: true};
  const prefRoll = () => { const p = ctx.prefs?.get('looks.roll', null); return p && typeof p === 'object' ? {...ROLL_DEFAULT, ...p, locked: Array.isArray(p.locked) ? p.locked : []} : {...ROLL_DEFAULT}; };
  const setRoll = patch => ctx.prefs?.set('looks.roll', {...prefRoll(), ...patch});

  // ---- pictures (viewer.renderTo)
  const sameAsDraft = (o, w) => { const d = store?.outfit(w); return !!d && d.pieces.map(p => p.id).sort().join() === o.pieces.map(p => p.id).sort().join(); };
  // EXTRAS: where the person stands in a picture without a background, in the picture's dots, or null for a picture that is
  // full to its edges. The stage of a computer is wide: its picture holds a small figure with a lot of nothing around
  function personIn(bmp) {
    const h = 128, k = h / bmp.height, w = Math.max(1, Math.round(bmp.width * k)), c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(bmp, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const rows = [];                                        // [y, left, right, sum, count] of the rows with something in them
    for (let y = 0; y < h; y++) {
      const r = [y, w, 0, 0, 0];
      for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 60) { r[1] = Math.min(r[1], x); r[2] = x + 1; r[3] += x + 0.5; r[4]++; }
      if (r[4]) rows.push(r);
    }
    const all = rows.reduce((n, r) => n + r[4], 0);
    if (all < 40 || all > w * h * 0.9) return null;
    const top = rows[0][0], end = rows[rows.length - 1][0] + 1;
    const up = rows.filter(r => r[0] < top + (end - top) * 0.7), n = up.reduce((m, r) => m + r[4], 0);      // (not the shadow on the floor)
    return {top: top / k, end: end / k, cut: end === h, left: Math.min(...up.map(r => r[1])) / k, right: Math.max(...up.map(r => r[2])) / k, mid: up.reduce((m, r) => m + r[3], 0) / n / k};
  }
  // the part of a picture that fills a tile (3:4): from the head to the knees
  function tileOf(p) {
    const tall = p.end - p.top, h = Math.min(tall * 1.04, Math.max(tall * 0.64, (p.right - p.left) * 1.08 * THUMB.h / THUMB.w)), w = h * THUMB.w / THUMB.h;
    return [p.mid - w / 2, p.top - h * 0.035, w, h];
  }
  // and what Compare shows: both people whole, cut at the same place, so Wipe lines them up
  function pairOf(a, b) {
    const top = Math.min(a.top, b.top), end = Math.max(a.end, b.end), left = Math.min(a.left, b.left), right = Math.max(a.right, b.right);
    const h = Math.max((end - top) * 1.08, (right - left) * 1.1 * THUMB.h / THUMB.w), w = h * THUMB.w / THUMB.h;
    return [(a.mid + b.mid - w) / 2, a.cut || b.cut ? end - h : (top + end - h) / 2, w, h];
  }
  // a PNG blob -> a small WebP (else PNG) data URL
  async function shrink(blob) {
    if (!blob || typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
    try {
      const bmp = await createImageBitmap(blob), c = document.createElement('canvas');
      c.width = THUMB.w * 1.5; c.height = THUMB.h * 1.5;
      const g = c.getContext('2d'), s = Math.max(c.width / bmp.width, c.height / bmp.height), p = personIn(bmp);
      g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, ...(p ? tileOf(p) : [(bmp.width - c.width / s) / 2, (bmp.height - c.height / s) / 2, c.width / s, c.height / s]), 0, 0, c.width, c.height);
      bmp.close?.();
      const url = c.toDataURL('image/webp', 0.82);
      return url.startsWith('data:image/webp') ? url : c.toDataURL('image/png');
    } catch { return null; }
  }
  // Compare's two pictures cut to the people in them, or as they are
  async function cutPair(a, b) {
    if (!a || !b || typeof createImageBitmap !== 'function') return [a, b];
    try {
      const pics = await Promise.all([a, b].map(x => createImageBitmap(x))), at = pics.map(personIn);
      if (at[0] && at[1]) {
        const box = pairOf(...at);
        return await Promise.all(pics.map(x => new Promise(res => {
          const c = document.createElement('canvas'); c.width = CMP.w * 1.5; c.height = CMP.h * 1.5;
          const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(x, ...box, 0, 0, c.width, c.height);
          x.close?.(); c.toBlob(res, 'image/png');
        })));
      }
    } catch { /* as they are */ }
    return [a, b];
  }
  // viewer work, one job at a time (a job that fails gives null)
  const job = fn => (queue = queue.then(() => (alive ? fn() : null)).catch(() => null));
  // the stage as a picture; with pieces: dressed in them first (the caller puts the draft back)
  async function render(pcs, w = THUMB.w * 2, h = THUMB.h * 2) {
    const v = ctx.viewer;
    if (!v?.renderTo) return null;
    if (pcs) await v.dress(pcs);
    // EXTRAS: a wide stage's picture is cut down to the person, so it is taken larger
    const k = Math.min(2.4, Math.max(1, (v.three?.()?.camera?.aspect || 1) * h / w));
    return v.renderTo(Math.round(w * k), Math.round(h * k), {transparent: true, scale: 1});
  }
  const snap = pcs => job(async () => shrink(await render(pcs)));
  const putBack = () => ctx.viewer?.dress?.(store?.outfit(who()).pieces || []);

  // ---- EXTRAS: the wall's pictures: the person whole, large, kept in this browser's picture box (a look saved before has
  // its small picture until the large one is taken)
  const big = new Map(), tried = new Set();                 // look id -> picture; the looks whose picture didn't come this time
  let box = null;
  const openBox = () => (box ||= new Promise(res => {
    const I = ctx.pictures !== undefined ? ctx.pictures : typeof indexedDB !== 'undefined' ? indexedDB : null;
    if (!I) { res(null); return; }
    try {
      const r = I.open(WALL.db, WALL.v);
      r.onupgradeneeded = () => { const d = r.result; try { d.deleteObjectStore(WALL.store); } catch { /* the first time */ } d.createObjectStore(WALL.store); };
      r.onsuccess = () => res(r.result);
      r.onerror = r.onblocked = () => res(null);
    } catch { res(null); }
  }));
  const inBox = async (mode, fn) => {
    const db = await openBox();
    return db ? new Promise(res => { try { const r = fn(db.transaction(WALL.store, mode).objectStore(WALL.store)); r.onsuccess = () => res(r.result ?? null); r.onerror = () => res(null); } catch { res(null); } }) : null;
  };
  // the kept pictures, once; those of looks that are gone are thrown away
  let boxed = null;
  const loadBox = () => (boxed ||= (async () => {
    const keys = await inBox('readonly', o => o.getAllKeys()) || [], urls = await inBox('readonly', o => o.getAll()) || [], live = new Map(mine().map(l => [l.id, l]));
    keys.forEach((id, i) => {
      const l = live.get(id);
      if (!l) inBox('readwrite', o => o.delete(id));
      else if (!big.has(id) && typeof urls[i] === 'string' && SAFE_URL.test(urls[i])) { big.set(id, urls[i]); thumbs.set(pk(l), urls[i]); }
    });
    return big.size;
  })());
  const wholeOf = p => {
    const tall = p.end - p.top, h = Math.max(tall * 1.07, (p.right - p.left) * 1.06 * WALL.h / WALL.w), w = h * WALL.w / WALL.h;
    return [p.mid - w / 2, p.cut ? p.end - h : p.top - (h - tall) * 0.6, w, h];
  };
  // the stage as a large picture, head to toe; with pieces: dressed in them first (the caller puts the draft back)
  // the stage has this look on and nothing else (the clothes before stay on it until the new ones are here); another
  // character's model wears its own
  function wears(l) {
    const s = ctx.viewer?.stats?.();
    return !s?.pieces || !!s.model || ((!s.char || s.char === l.who) && s.pieces.every(p => p.plain || l.outfit.pieces.some(x => x.id === p.id)));
  }
  async function dressedIn(l) {
    const t0 = Date.now(), here = id => (ctx.viewer?.stats?.()?.pieces || []).some(p => p.id === id);
    const missing = () => !!ctx.viewer?.stats?.()?.pieces && l.outfit.pieces.some(p => ctx.data?.item?.(p.id, l.who)?.m3d?.web && !here(p.id));
    while (alive && (!wears(l) ? Date.now() - t0 < 12000 : missing() && Date.now() - t0 < 5000)) await new Promise(r => setTimeout(r, 120));
    return alive && wears(l);
  }
  async function wholePicture(l, pcs) {
    const v = ctx.viewer;
    if (!v?.renderTo || typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
    if (pcs) await v.dress(pcs);
    if (!(await dressedIn(l)) || (v.settled && !(await v.settled(async () => true)))) return null;
    const k = Math.min(2.4, Math.max(1, (v.three?.()?.camera?.aspect || 1) * WALL.h / WALL.w));
    const go = () => v.renderTo(Math.round(WALL.w * k), Math.round(WALL.h * k), {transparent: true, scale: 1});
    const bmp = await createImageBitmap(await (v.headToToe ? v.headToToe(1, go) : go())), at = personIn(bmp);
    if (!at || !wears(l)) { bmp.close?.(); return null; }
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = WALL.w; c.height = WALL.h;
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, ...wholeOf(at), 0, 0, WALL.w, WALL.h);
    bmp.close?.();
    const url = c.toDataURL('image/webp', 0.86);
    return url.startsWith('data:image/webp') ? url : c.toDataURL('image/png');
  }
  // one look's picture, taken and kept; without a picture box a small one goes with the look
  const taking = new Map();                      // look id -> its picture being taken
  function portrait(l, pcs = null) {
    if (!taking.has(l.id)) taking.set(l.id, takePortrait(l, pcs).finally(() => taking.delete(l.id)));
    return taking.get(l.id);
  }
  async function takePortrait(l, pcs) {
    const url = await job(() => wholePicture(l, pcs));
    if (!url || !alive) return '';
    big.set(l.id, url); thumbs.set(pk(l), url); tried.delete(l.id);
    if (await inBox('readwrite', o => o.put(url, l.id)) === null) {
      const small = await fetch(url).then(r => r.blob()).then(shrink).catch(() => null), all = mine(), i = all.findIndex(x => x.id === l.id);
      if (small && i >= 0) { all[i] = {...all[i], thumb: {url: small}}; keepMine(all); }
    }
    return url;
  }
  // the pictures that are missing on the wall are taken by themselves, of whoever stands on the stage: what is on first,
  // then up to a dozen others, each put on for a moment. It stops as soon as something else is put on
  let filling = false, later = null;
  async function fillWall() {
    clearTimeout(later);
    if (filling || view.busy || !alive || view.open !== 'mine' || !ctx.viewer?.renderTo) return;
    const w = who(), todo = mine().filter(l => l.who === w && !big.has(l.id) && !tried.has(l.id));
    if (!todo.length) return;
    const s = ctx.viewer.stats?.();
    if (s && (!s.dressed || s.char !== w || s.making || s.covering || s.paused || s.loading?.length)) { later = setTimeout(fillWall, 1500); return; }
    filling = true;
    const draft = JSON.stringify(store?.outfit(w).pieces.map(p => p.id)), same = () => alive && view.open === 'mine' && who() === w && JSON.stringify(store?.outfit(w).pieces.map(p => p.id)) === draft;
    todo.sort((a, b) => sameAsDraft(b.outfit, w) - sameAsDraft(a.outfit, w));
    let n = 0, moved = false;
    for (const l of todo.slice(0, PICTURES_AT_ONCE)) {
      if (!same()) break;
      const on = sameAsDraft(l.outfit, w);
      if (!on) { moved = true; setStatus(`Making pictures: ${n + 1} of ${Math.min(todo.length, PICTURES_AT_ONCE)}`); }
      const url = await portrait(l, on ? null : l.outfit.pieces);
      if (url) { n++; if (same()) draw(); } else tried.add(l.id);
    }
    if (moved) { await job(async () => putBack()); setStatus(''); }
    filling = false;
    if (n && alive) draw();
  }
  // after a look is worn: its picture once the stage has drawn it (viewer:progress reaching its total), if the draft is
  // still that look
  function afterDress(l) {
    if (!bus) return;
    let stop = null, timer = null;
    const done = () => { stop?.(); clearTimeout(timer); };
    stop = bus.on('viewer:progress', d => {
      if (!(d && d.loaded >= d.total)) return;
      done();
      if (!sameAsDraft(l.outfit, l.who)) return;
      snap(null).then(url => { if (url) { thumbs.set(pk(l), url); draw(); } });
    });
    timer = setTimeout(done, 8000);
    offs.push(done);
  }
  // "Make pictures": the section's shown looks without one, dressed and rendered in turn, then the draft back on
  async function makePictures(looks) {
    const todo = looks.filter(l => !l.thumb && !thumbs.has(pk(l))).slice(0, PICTURES_AT_ONCE);
    if (!todo.length || view.busy) return 0;
    let n = 0;
    view.busy = 'pictures';
    draw();
    for (const l of todo) {
      if (!alive || view.busy !== 'pictures') break;
      setStatus(`Making pictures: ${n + 1} of ${todo.length}`);
      const url = await job(async () => shrink(await render(l.outfit.pieces)));
      if (url) { thumbs.set(pk(l), url); n++; }
      else if (n === 0) break;                          // no picture at all: the 3D view isn't there
    }
    await job(async () => putBack());
    view.busy = '';
    setStatus(n ? (n === 1 ? 'Made 1 picture.' : `Made ${n} pictures.`) : 'Pictures need the 3D view, which isn’t ready yet.');
    draw();
    return n;
  }

  // ---- Compare
  // two outfits' difference: from a to b
  function diffOf(a, b) {
    const was = new Map((a?.pieces || []).map(p => [p.id, p])), is = new Map((b?.pieces || []).map(p => [p.id, p]));
    return {added: [...is.keys()].filter(id => !was.has(id)), removed: [...was.keys()].filter(id => !is.has(id)),
      changed: [...is.values()].filter(p => was.has(p.id) && (was.get(p.id).state || null) !== (p.state || null)).map(p => ({id: p.id, from: was.get(p.id).state, to: p.state}))};
  }
  // compare(mode): open Compare ('split' side by side, 'wipe' one over the other) or close it (null); the store's
  // ui.compare says which while it is open
  function compare(mode, {a = null, b = null} = {}) {
    const m = mode === 'split' || mode === 'wipe' ? mode : null;
    if (store) store.set({ui: {...store.get().ui, compare: m}});
    if (!m) { closeCompare(); return; }
    openCompare(m, a, b);
  }

  // ---- drawing (mount)
  const name = id => {
    const it = ctx.data?.item?.(id, who());
    return it?.name || names.get(id) || '';
  };
  const names = new Map();
  let namesAsked = false;
  // garment names for the rows that show them: data.names(), else the catalogue's readable names (once)
  // (the rail and Compare are drawn again when names arrived)
  const asked = new Set();
  async function needNames(ids) {
    const miss = ids.filter(id => !name(id) && !asked.has(id));
    if (!miss.length) return;
    miss.forEach(id => asked.add(id));
    const before = names.size;
    try { Object.entries(await ctx.data?.names?.(miss, who()) || {}).forEach(([k, v]) => v && names.set(k, String(v))); } catch { /* no names */ }
    if (!namesAsked && miss.some(id => !name(id)) && typeof host.api === 'function') {
      namesAsked = true;
      try { for (const g of (await host.api('/api/garments'))?.garments || []) if (g.readable && !names.has(g.id)) names.set(g.id, g.readable); } catch { /* no names */ }
    }
    if (names.size !== before && alive) { draw(); drawCompare(); }
  }
  // a piece nobody has named yet says so in the page's language (1.60.0: no raw codes; it sits in data-no-i18n)
  const pieceName = id => { const n = name(id); return esc(n || t('Piece (no name yet)')); };
  const countText = n => (n === 1 ? '1 piece' : `${n} pieces`);
  const mb = b => `${(b / 1048576).toFixed(1)} MB`;

  // a piece's own photo ('' where it has none)
  const photo = th => (th?.url && SAFE_URL.test(th.url) ? `<img src="${esc(th.url)}" alt="" decoding="async" loading="lazy">`
    : th?.sheet && SAFE_URL.test(th.sheet) && th.sw > 0 && th.sh > 0 && th.w > 0 && th.h > 0
      ? `<span class="wdx-lk-sprite" style="background-image:url('${esc(th.sheet)}');background-size:${(th.sw / th.w) * 100}% ${(th.sh / th.h) * 100}%;background-position:${th.sw > th.w ? (th.x / (th.sw - th.w)) * 100 : 0}% ${th.sh > th.h ? (th.y / (th.sh - th.h)) * 100 : 0}%"></span>` : '');
  // EXTRAS: a look nobody has taken a picture of is laid out from its pieces' photos, as clothes on a bed
  const LAY = {full: 'full', tops: 'top', bottoms: 'bottom', shoes: 'shoes', hats: 'extra', glasses: 'extra'};
  function layHtml(l) {
    const at = {};
    for (const p of l.outfit.pieces) {
      const it = ctx.data?.item?.(p.id, l.who), pic = it && it.cat !== 'hair' && photo(it.thumb);
      if (pic) at[it.part === 'outer' ? 'outer' : LAY[it.cat] || 'other'] ||= pic;
    }
    if (at.outer && !at.top && !at.full) { at.top = at.outer; delete at.outer; }
    if (!at.full && !at.top && !at.bottom) {               // a hat, boots, boxers: the one thing it has, large
      const one = at.shoes || at.extra || at.other;
      return one ? `<span class="wdx-lk-lay"><i class="wdx-is-one">${one}</i></span>` : '';
    }
    return `<span class="wdx-lk-lay">${['outer', 'full', 'bottom', 'top', 'shoes', 'extra'].map(k => (at[k] ? `<i class="wdx-is-${k}">${at[k]}</i>` : '')).join('')}</span>`;
  }
  function picHtml(l) {
    const url = l.thumb?.url || thumbs.get(pk(l));
    return `<span class="wdx-lk-pic">${url && SAFE_URL.test(url) ? `<img src="${esc(url)}" alt="" decoding="async" loading="lazy">` : layHtml(l) || SILHOUETTE}</span>`;
  }
  // EXTRAS: a small picture shows whoever stood on the stage when it was taken. With somebody else there, or in another skin or build,
  // Lucia's or Jason's are taken again (not the saved looks' own, which are kept)
  const stood = new Map();                              // who -> the person, the skin and the build on the stage
  function standsThere(w) {
    let is = '';
    try { const s = ctx.viewer?.stats?.(); is = JSON.stringify([s?.asked || '', s?.model || '', host.skinNow?.(w) || '', host.bodyNow?.(w) || '']); } catch { return; }
    if (stood.get(w) === is) return;
    stood.set(w, is);
    let n = 0;
    for (const m of [thumbs, askedFor]) for (const k of [...m.keys()]) if (k.startsWith(`${w}|`) && !big.has(k.slice(w.length + 1))) { m.delete(k); n++; }
    if (n && alive) draw();
  }
  // EXTRAS: pictures that cost nothing: the outfit wall's (Saved outfits took them already), and what is worn now, which the
  // stage shows
  const askedFor = new Set();
  let still = null;
  async function freePictures(looks) {
    clearTimeout(still);
    const none = looks.filter(l => l.source === 'save' && !l.thumb && !thumbs.has(pk(l)));
    let n = 0;
    for (const l of none) {
      if (askedFor.has(pk(l)) || typeof host.outfitPicture !== 'function') continue;
      askedFor.add(pk(l));
      const url = await Promise.resolve(host.outfitPicture(l.who, l.outfit.pieces.map(p => p.id))).catch(() => '');
      if (alive && url && SAFE_URL.test(url)) { thumbs.set(pk(l), url); n++; }
    }
    const now = none.find(l => /^save:(current|\w+:now)$/.test(l.id) && !thumbs.has(pk(l))), s = now && ctx.viewer?.stats?.();
    if (s && alive && view.open === 'save' && !view.busy && sameAsDraft(now.outfit, now.who)) {
      const ready = s.dressed && s.char === now.who && !s.making && !s.covering && !s.paused && !s.loading?.length;
      if (!ready) still = setTimeout(() => { if (alive && view.open === 'save') freePictures(looks); }, 1500);
      else await snap(null).then(url => { if (url && sameAsDraft(now.outfit, now.who)) { thumbs.set(pk(now), url); n++; } });
    }
    if (n && alive) draw();
  }
  function cardHtml(l, sec) {
    const fav = isFavourite('look', l.id);
    // game text and the player's own names are never translated; ours ("Wearing now", "Outfit slot 3") are
    const nm = !l.name ? '<span>Untitled look</span>' : l.game || l.source === 'mine' ? `<span data-no-i18n>${esc(l.name)}</span>` : `<span>${esc(l.name)}</span>`;
    const tags = l.tags.filter(k => k !== 'story').map(k => `<span class="wdx-lk-tag">${esc(STYLE_TAGS.find(x => x[0] === k)[1])}</span>`).join('');
    return `<li class="wdx-lk-card" data-wdx-lk-id="${esc(l.id)}">
      <button type="button" class="wdx-lk-wear" data-wdx-lk-act="wear" title="Wear this look">${picHtml(l)}<span class="wdx-lk-txt"><span class="wdx-lk-name">${nm}</span>
        <span class="wdx-lk-meta"><span>${countText(l.outfit.pieces.length)}</span>${l.hd ? `<span>HD ${mb(l.hd.bytes)}</span>` : ''}</span>${tags ? `<span class="wdx-lk-tags">${tags}</span>` : ''}</span></button>
      <span class="wdx-lk-tools">
        <button type="button" class="wdx-lk-tool" data-wdx-lk-act="fav" aria-pressed="${fav}" title="${fav ? 'Remove from favourites' : 'Add to favourites'}">${ICON('heart')}<span class="vh">Favourite</span></button>
        <button type="button" class="wdx-lk-tool" data-wdx-lk-act="compare" title="Compare with what you’re wearing">${ICON('pair')}<span class="vh">Compare</span></button>
        ${canHd(l, sec) ? `<button type="button" class="wdx-lk-tool" data-wdx-lk-act="hd" aria-pressed="${view.hdLook === l.id}" title="${view.hdLook === l.id ? 'Back to your outfit' : 'Show the whole look in high detail'}">${ICON('cube')}<span class="vh">${view.hdLook === l.id ? 'Back to your outfit' : 'Show the whole look in high detail'}</span></button>` : ''}
      </span>
    </li>`;
  }
  // ---- EXTRAS: My looks, a wall of picture cards: hearts first, two looks saved together on one card
  function cardsOf(looks) {
    const out = [], pairs = new Map(), hearts = new Set(favsOf().looks.map(l => l.id));
    for (const l of looks) {
      const c = l.pair && pairs.get(l.pair);
      if (c && c.looks.length === 1 && c.looks[0].who !== l.who) { c.looks.push(l); continue; }
      const x = {looks: [l]};
      out.push(x);
      if (l.pair) pairs.set(l.pair, x);
    }
    for (const c of out) { c.looks.sort((a, b) => WHO.indexOf(a.who) - WHO.indexOf(b.who)); c.id = c.looks[0].id; c.fav = c.looks.some(l => hearts.has(l.id)); }
    return out.sort((a, b) => b.fav - a.fav);
  }
  const cardOf = id => cardsOf(mine()).find(c => c.looks.some(l => l.id === id)) || null;
  const WHOSE = {lucia: 'Lucia', jason: 'Jason', both: 'Lucia and Jason'};
  const key = (act, text, {more = '', icon = '', cls = ''} = {}) => `<button type="button" class="wdx-lk-key${cls}" data-wdx-lk-act="${act}"${more}><span>${icon ? ICON(icon) : ''}<span>${text}</span></span></button>`;
  const wallPic = l => {
    const url = big.get(l.id) || l.thumb?.url || thumbs.get(pk(l));
    return `<span class="wdx-lk-stand${big.has(l.id) ? '' : ' wdx-is-small'}" data-wdx-lk-of="${l.who}">${url && SAFE_URL.test(url) ? `<img src="${esc(url)}" alt="" decoding="sync" draggable="false">` : layHtml(l) || SILHOUETTE}</span>`;
  };
  const onNow = c => c.looks.every(l => sameAsDraft(l.outfit, l.who));
  function wallCard(c) {
    const l = c.looks[0], pair = c.looks.length > 1, open = view.card === c.id, on = onNow(c), n = c.looks.reduce((m, x) => m + x.outfit.pieces.length, 0);
    const title = l.name ? `<span data-no-i18n dir="auto">${esc(l.name)}</span>` : '<span>Untitled look</span>';
    const pics = `<span class="wdx-lk-pics2">${c.looks.map(wallPic).join('')}</span>`;
    const heart = `<button type="button" class="wdx-lk-heart" data-wdx-lk-act="wfav" aria-pressed="${c.fav}" title="${c.fav ? 'Remove from favourites' : 'Add to favourites'}">${HEART(c.fav)}<span class="vh">Favourite</span></button>`;
    const about = `<span class="wdx-lk-about"><span>${WHOSE[pair ? 'both' : l.who]}</span><span>${countText(n)}</span></span>`;
    const wear = key('wwear', on ? 'Wearing now' : 'Put it on', {cls: ' wdx-is-main', icon: on ? 'check' : '', more: on ? ' aria-disabled="true"' : ''});
    if (!open) {
      return `<li class="wdx-lk-wc${pair ? ' wdx-is-pair' : ''}${on ? ' wdx-is-on' : ''}" data-wdx-lk-id="${esc(c.id)}" data-wdx-lk-of="${pair ? 'both' : l.who}" draggable="true">
        <button type="button" class="wdx-lk-open" data-wdx-lk-act="card" aria-expanded="false" title="Open this look">${pics}<span class="wdx-lk-title">${title}</span>${about}</button>${heart}${wear}</li>`;
    }
    const tags = l.tags.map(k => `<span class="wdx-lk-tag">${esc(STYLE_TAGS.find(x => x[0] === k)[1])}</span>`).join('');
    return `<li class="wdx-lk-wc wdx-is-open${pair ? ' wdx-is-pair' : ''}${on ? ' wdx-is-on' : ''}" data-wdx-lk-id="${esc(c.id)}" data-wdx-lk-of="${pair ? 'both' : l.who}">
      <button type="button" class="wdx-lk-open" data-wdx-lk-act="card" aria-expanded="true" title="Close">${pics}</button>${heart}
      <div class="wdx-lk-side" role="group" aria-label="More actions">
        <form class="wdx-lk-nameform" data-wdx-lk-rename="${esc(c.id)}"><label><span class="vh">New name</span><input type="text" maxlength="60" value="${esc(view.newname ?? l.name)}" title="${esc(t('Rename'))}" data-wdx-lk-newname data-no-i18n dir="auto" autocomplete="off" enterkeyhint="done">${ICON('pencil')}</label></form>
        ${about}${tags ? `<span class="wdx-lk-tags">${tags}</span>` : ''}
        ${view.ask === c.id ? `<div class="wdx-lk-ask" role="group" aria-label="Delete this look?"><p>Delete this look?</p><span class="wdx-lk-two">${key('wdelete', 'Delete', {cls: ' wdx-is-bad'})}${key('wkeep', 'Cancel')}</span></div>`
    : `${wear}${key('woutfit', 'Only the outfit')}${c.looks.some(hasFace) ? key('wface', 'Only the hair and face') : ''}
        <span class="wdx-lk-two">${pair ? '' : key('compare', 'Compare') + key('dup', 'Duplicate')}${key('wask', 'Delete')}</span>`}
      </div></li>`;
  }
  async function wallHtml() {
    await loadBox();
    const looks = mine(), all = cardsOf(looks), has = k => all.some(c => c.looks.some(l => l.who === k)), two = has('lucia') && has('jason');
    const whose = two && WHO.includes(view.whose) ? view.whose : '', q = view.q.trim().toLowerCase(), used = STYLE_TAGS.filter(([k]) => looks.some(l => l.tags.includes(k)));
    if (view.tag && !used.some(([k]) => k === view.tag)) view.tag = '';
    const cards = all.filter(c => (!whose || c.looks.some(l => l.who === whose)) && (!q || c.looks[0].name.toLowerCase().includes(q)) && (!view.tag || c.looks[0].tags.includes(view.tag)));
    const chip = (attr, text, on) => `<button type="button" class="wdx-lk-chip" ${attr} aria-pressed="${on}">${text}</button>`;
    const none = !(store?.outfit(who()).pieces.length);
    const save = `<form class="wdx-lk-save" data-wdx-lk-form>
        <label class="wdx-lk-savename"><span class="vh">Name this look</span><input type="text" maxlength="60" placeholder="${esc(t('Name this look'))}" value="${esc(view.name)}" data-wdx-lk-name data-no-i18n dir="auto" autocomplete="off" enterkeyhint="done"></label>
        <button type="submit" class="wdx-lk-key wdx-is-save" ${none ? 'disabled title="Put something on first."' : ''}><span>${ICON('plus')}<span>Save look</span></span></button>
        <label class="wdx-lk-both"><input type="checkbox" data-wdx-lk-both ${view.both ? 'checked' : ''}><span>Both characters</span></label>
        <details class="wdx-lk-tagbox" ${view.panel === 'tags' ? 'open' : ''}><summary data-wdx-lk-act="tagbox">Style tags${view.tags.size ? ` <b>${view.tags.size}</b>` : ''}</summary><div class="wdx-lk-chips">${STYLE_TAGS.map(([k, lb]) => `<label class="wdx-lk-chip"><input type="checkbox" value="${k}" data-wdx-lk-newtag ${view.tags.has(k) ? 'checked' : ''}><span>${esc(lb)}</span></label>`).join('')}</div></details>
        <p class="wdx-lk-note">A look keeps the clothes, shoes, jewellery, hair and beard. Tattoos and the body shape stay as they are.</p>
      </form>`;
    const chips = [...(two ? [chip('data-wdx-lk-whose=""', 'All', !whose), ...WHO.map(k => chip(`data-wdx-lk-whose="${k}"`, WHOSE[k], whose === k))] : []),
      ...used.map(([k, lb]) => chip(`data-wdx-lk-tag="${k}"`, esc(lb), view.tag === k))];
    const find = all.length > 8 || q ? `<label class="wdx-lk-field wdx-lk-find"><span class="vh">Find a look</span><input type="search" placeholder="Find a look" value="${esc(view.q)}" data-wdx-lk-q></label>` : '';
    const undo = view.removed ? '<p class="wdx-lk-undo wdx-lk-wallundo" role="status"><span>Look deleted.</span><button type="button" class="wdx-lk-key" data-wdx-lk-act="undo-delete"><span>Undo</span></button></p>' : '';
    const shown = cards.slice(0, view.shown);
    const list = shown.length ? `<ul class="wdx-lk-wall" data-wdx-lk-list="mine">${shown.map(wallCard).join('')}</ul>` : `<p class="wdx-lk-empty">${all.length ? 'No look matches that.' : esc(empty.mine)}</p>`;
    const more = cards.length > shown.length ? `<button type="button" class="btn small quiet wdx-lk-more" data-wdx-lk-act="more">Show more (${cards.length - shown.length} left)</button>` : '';
    const file = `<div class="wdx-lk-file">${all.length ? key('looks-file', 'Save my looks to a file', {icon: 'download'}) : ''}<label class="wdx-lk-key"><span>${ICON('upload')}<span>Open a looks file</span></span><input type="file" accept=".json,application/json" class="vh" data-wdx-lk-looksfile></label>
        <p class="wdx-lk-note">My looks stay in this browser. A file keeps them safe, or brings them to another device or a friend.</p></div>`;
    return {html: `${save}${undo}${find}${chips.length ? `<div class="wdx-lk-chips" role="group" aria-label="Show">${chips.join('')}</div>` : ''}${list}${more}${file}`, count: all.length};
  }
  function looksFile() {
    const all = mine();
    if (!all.length || typeof document === 'undefined') return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([looksText(all)], {type: 'application/json'}));
    a.download = 'my-looks.json'; a.className = 'vh';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast(all.length === 1 ? '1 look saved to your downloads.' : `${all.length} looks saved to your downloads.`, 'ok');
  }
  // a file's looks added to these, whole (a piece can be right and have no name here), and no look twice; a look of which
  // nothing at all is known here is left out. {added, already, unknown, full}, or null when it isn't a looks file
  async function addLooks(text) {
    const got = readLooks(text);
    if (!got) { toast('That isn’t a looks file from Vice Versa.', 'error'); draw(); return null; }
    const r = {added: 0, already: 0, unknown: 0, full: false}, all = mine(), seen = new Set(all.map(lookKey)), add = [], pairs = new Map(), stamp = Date.now();
    for (const w of WHO) {
      const mineOf = got.filter(l => l.who === w);
      if (!mineOf.length) continue;
      try { await ctx.data?.load?.(w); await host.needPieces?.(w, [...new Set(mineOf.flatMap(l => l.outfit.pieces.map(p => p.id)))]); } catch { /* what is known already has to do then */ }
    }
    for (const [i, l] of got.entries()) {
      if (!l.outfit.pieces.some(p => ctx.data?.item?.(p.id, l.who))) { r.unknown += l.outfit.pieces.length; continue; }
      const x = {...l};
      if (seen.has(lookKey(x))) { r.already++; continue; }
      if (all.length + add.length >= LOOKS_MAX) { r.full = true; break; }
      seen.add(lookKey(x));
      if (x.pair) { if (!pairs.has(x.pair)) pairs.set(x.pair, 'p' + stamp.toString(36) + i.toString(36).padStart(3, '0')); x.pair = pairs.get(x.pair); }
      add.push({...x, id: 'mine:' + stamp.toString(36) + i.toString(36).padStart(3, '0') + Math.random().toString(36).slice(2, 5), name: x.name || t('Look {0}', all.length + add.length + 1), at: stamp - i});
    }
    r.added = add.length;
    if (add.length && !keepMine([...add, ...all])) return {...r, added: 0};
    toast([r.added === 1 ? t('1 look added.') : r.added ? t('{0} looks added.', r.added) : t('Nothing new in this file.'), r.already && r.added ? (r.already === 1 ? t('1 was here already.') : t('{0} were here already.', r.already)) : '',
      r.unknown > 1 ? t('{0} pieces aren’t known here and were left out.', r.unknown) : '', r.full ? t('My looks are full now.') : ''].filter(Boolean).join(' '), r.added ? 'ok' : 'info');
    view.shown = PAGE;
    draw();
    return r;
  }
  // a story look the stage can show whole, from the game's own model of it (HD, its size on the card)
  const canHd = (l, sec) => sec === 'story' && !!l.hd && !!l.gameOutfit && typeof ctx.viewer?.showLook === 'function';
  async function showHd(l) {
    if (!l) return;
    if (view.hdLook === l.id) { view.hdLook = null; await ctx.viewer.showLook(null); setStatus(''); draw(); return; }
    setStatus('Loading the whole look in high detail…');
    const ok = await ctx.viewer.showLook(l, {hd: true}).catch(() => false);
    view.hdLook = ok ? l.id : null;
    setStatus(ok ? 'Showing the whole story look. Put anything on to go back to your outfit.' : 'This look has no high detail model.');
    if (ok) emit('announce', {text: 'Showing the whole story look.'});
    draw();
  }
  function itemHtml(id) {
    const fav = isFavourite('item', id), pic = photo(ctx.data?.thumb?.(id, who())) || ICON('hanger');
    return `<li class="wdx-lk-item" data-wdx-lk-item="${esc(id)}"><button type="button" class="wdx-lk-try" data-wdx-lk-act="try" title="Put it on"><span class="wdx-lk-ipic">${pic}</span><span class="wdx-lk-iname" data-no-i18n dir="auto">${pieceName(id)}</span></button>
      <button type="button" class="wdx-lk-tool" data-wdx-lk-act="ifav" aria-pressed="${fav}" title="${fav ? 'Remove from favourites' : 'Add to favourites'}">${ICON('heart')}<span class="vh">Favourite</span></button></li>`;
  }
  const empty = {story: 'No story looks for this character yet.', save: 'Open a save to see its outfits here.', mine: 'Nothing saved yet. Dress up, then press Save this look.',
    favs: 'Press the heart on a look or a piece to keep it here.', recent: 'Looks and pieces you try show up here.'};

  // ---- the favourites file (ui/favpieces.js): favourites stay in this browser, so they are carried as a file or text
  const FP = () => globalThis.SGFavPieces || null;
  function backupHtml() {
    if (!FP()) return '';
    return `<details class="wdx-lk-backup" ${view.backup ? 'open' : ''}><summary data-wdx-lk-act="backup">${ICON('download')}<span>Back up or move favourites</span></summary>
      <p class="wdx-lk-note">Favourites stay in this browser. Keep a copy, or move them to another computer or browser.</p>
      <span class="wdx-lk-row"><button type="button" class="btn small quiet" data-wdx-lk-act="fav-file">${ICON('download')}<span>Download favourites</span></button>
        <button type="button" class="btn small quiet" data-wdx-lk-act="fav-copy">${ICON('copy')}<span>Copy favourites</span></button>
        <label class="btn small quiet">${ICON('upload')}<span>Open a favourites file</span><input type="file" accept=".json,application/json" class="vh" data-wdx-lk-favfile></label></span>
      <label class="wdx-lk-field"><span>Paste favourites here</span><textarea rows="2" spellcheck="false" data-wdx-lk-favtext data-no-i18n></textarea></label>
      <span class="wdx-lk-row"><button type="button" class="btn small" data-wdx-lk-act="fav-import">${ICON('upload')}<span>Import favourites</span></button></span>
    </details>`;
  }
  function favFile() {
    const F = FP();
    if (!F || typeof document === 'undefined') return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([F.exportText(local())], {type: 'application/json'}));
    a.download = F.fileName(); a.className = 'vh';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Favourites file saved to your downloads.', 'ok');
  }
  function favCopy() {
    const F = FP();
    if (!F) return;
    const text = F.exportText(local());
    const fail = () => toast('Couldn’t copy the favourites. Use Download favourites instead.', 'error');
    const done = () => toast('Favourites copied. Paste them into Save Garage on another computer or browser.', 'ok');
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fail); else fail();
  }
  // add a file's or a pasted text's favourites to this browser's (the result, for the tests)
  function favImport(text) {
    const F = FP();
    if (!F) return null;
    const r = F.importText(local(), text);
    if (!r.ok) toast(r.code === 'fav_room' ? 'This browser has no room left for more favourites.' : 'That isn’t a Save Garage favourites file.', 'error');
    else if (!r.pieces && !r.looks) toast('Nothing new to import: you have these favourites already.');
    else {
      const n = r.pieces + r.looks;
      toast(n === 1 ? 'Imported 1 favourite.' : `Imported ${n} favourites.`, 'ok');
      const box = body?.querySelector('[data-wdx-lk-favtext]');
      if (box) box.value = '';
      told('', true);
    }
    draw();
    return r;
  }

  async function sectionHtml(sec) {
    if (sec === 'mine') return wallHtml();
    const w = who();
    let looks = await list(sec, w);
    const total = looks.length;
    let top = '';
    if (sec === 'story') {
      top += `<label class="wdx-lk-field wdx-lk-find"><span class="vh">Find a look</span><input type="search" placeholder="Find a look" value="${esc(view.q)}" data-wdx-lk-q></label>`;
      const q = view.q.trim().toLowerCase();
      if (q) looks = looks.filter(l => l.name.toLowerCase().includes(q) || t(l.name).toLowerCase().includes(q));
    }
    if ((sec === 'story' || sec === 'save') && looks.length && ctx.viewer?.renderTo) {
      const need = looks.slice(0, view.shown).some(l => !l.thumb && !thumbs.has(pk(l)));
      if (need || view.busy === 'pictures') top += `<button type="button" class="btn small quiet wdx-lk-pics" data-wdx-lk-act="${view.busy === 'pictures' ? 'stop-pictures' : 'pictures'}">${ICON('image')}<span>${view.busy === 'pictures' ? 'Stop making pictures' : 'Make pictures'}</span></button>`;
    }
    let items = '';
    if (sec === 'favs' || sec === 'recent') {
      const ids = (sec === 'favs' ? favourites('item', w) : recent(w)).slice(0, sec === 'favs' ? FAVS_MAX : RECENT_MAX);
      if (ids.length) {
        needNames(ids);
        items = `<h4 class="wdx-lk-sub">${sec === 'favs' ? 'Pieces' : 'Pieces you tried'}</h4><ul class="wdx-lk-items" data-wdx-rove="lk-items-${sec}">${ids.map(itemHtml).join('')}</ul>`;
      }
      if (looks.length) top += `<h4 class="wdx-lk-sub">${sec === 'favs' ? 'Looks' : 'Looks you wore'}</h4>`;
    }

    const shown = looks.slice(0, view.shown);
    const listHtml = shown.length ? `<ul class="wdx-lk-cards" data-wdx-lk-list="${sec}" data-wdx-rove="lk-${sec}">${shown.map(l => cardHtml(l, sec)).join('')}</ul>` : '';
    const more = looks.length > shown.length ? `<button type="button" class="btn small quiet wdx-lk-more" data-wdx-lk-act="more">Show more (${looks.length - shown.length} left)</button>` : '';
    const none = !shown.length && !items ? `<p class="wdx-lk-empty">${view.q && total ? 'No look matches that.' : esc(empty[sec])}</p>` : '';
    return {html: top + listHtml + more + items + none + (sec === 'favs' ? backupHtml() : ''), count: total + (sec === 'favs' ? favourites('item', w).length : 0)};
  }

  function actionsHtml() {
    const draftEmpty = !(store?.outfit(who()).pieces.length);
    return `<div class="wdx-lk-acts" role="toolbar" aria-label="Looks" data-wdx-rove="lk-acts">
      <button type="button" class="btn small" data-wdx-lk-act="save-open" ${draftEmpty ? 'disabled title="Put something on first."' : ''}>${ICON('plus')}<span>Save this look</span></button>
      <span class="wdx-lk-split">
        <button type="button" class="btn small" data-wdx-lk-act="roll">${ICON('sparkles')}<span>Randomise</span></button><button type="button" class="btn small wdx-lk-caret" data-wdx-lk-act="roll-open" aria-expanded="${view.panel === 'roll'}" aria-controls="wdx-lk-panel" title="Randomise options">${ICON('chevron-down')}<span class="vh">Randomise options</span></button>
      </span>
      <button type="button" class="btn small" data-wdx-lk-act="compare-save">${ICON('pair')}<span>Compare</span></button>
    </div>`;
  }
  function panelHtml() {
    if (view.panel === 'roll') {
      const p = prefRoll(), exp = !!host.experimental?.();
      return `<div class="wdx-lk-panel" id="wdx-lk-panel" role="group" aria-label="Randomise options">
        <fieldset class="wdx-lk-set"><legend>Roll these</legend><div class="wdx-lk-chips">${ROLL.map(([k, lb]) => `<label class="wdx-lk-chip"><input type="checkbox" data-wdx-lk-roll="${k}" ${p.locked.includes(k) || (k === 'hair' && p.keepHair) ? '' : 'checked'}><span>${esc(lb)}</span></label>`).join('')}</div>
          <p class="wdx-lk-note">Pinned pieces always stay on.</p></fieldset>
        <label class="wdx-lk-check"><input type="checkbox" data-wdx-lk-opt="sameColour" ${p.sameColour ? 'checked' : ''}><span>Same colour family</span></label>
        <label class="wdx-lk-check"><input type="checkbox" data-wdx-lk-opt="owned" ${p.owned ? 'checked' : ''}><span>Only pieces this save owns</span></label>
        <label class="wdx-lk-check"><input type="checkbox" data-wdx-lk-opt="experimental" ${p.experimental && exp ? 'checked' : ''} ${exp ? '' : 'disabled'}><span>Include experimental pieces</span></label>
        ${exp ? '' : '<p class="wdx-lk-note">Turn on Experimental options in the Wardrobe to include pieces from other characters.</p>'}
        <span class="wdx-lk-row"><button type="button" class="btn small primary" data-wdx-lk-act="roll">${ICON('sparkles')}<span>Randomise</span></button></span>
      </div>`;
    }
    return '';
  }

  let drawing = 0;
  // the rail again (the open section's list is read fresh); focus stays where it was
  async function draw() {
    if (!body || !alive) return;
    const n = ++drawing, act = typeof document !== 'undefined' ? document.activeElement : null;
    const keep = act && body.contains(act) ? focusKey(act) : null;
    const counts = {};
    const sec = view.open;
    let inner = '';
    if (sec) { const s = await sectionHtml(sec); inner = s.html; counts[sec] = s.count; }
    if (n !== drawing || !body) return;
    body.innerHTML = `${actionsHtml()}${panelHtml()}<p class="wdx-lk-status" role="status" data-wdx-lk-status>${esc(view.status || '')}</p>
      ${SOURCES.map(([k, lb]) => `<section class="wdx-lk-sec" data-wdx-lk-sec="${k}">
        <h3 class="wdx-lk-h"><button type="button" class="wdx-lk-head" data-wdx-lk-act="open" aria-expanded="${sec === k}" aria-controls="wdx-lk-${k}">${ICON(sec === k ? 'chevron-down' : 'chevron-right')}<span class="wdx-lk-si">${ICON(SOURCE_ICONS[k] || 'list')}</span><span>${esc(lb)}</span>${counts[k] ? `<span class="wdx-lk-count">${counts[k]}</span>` : ''}</button></h3>
        <div class="wdx-lk-list" id="wdx-lk-${k}" ${sec === k ? '' : 'hidden'}>${sec === k ? inner : ''}</div>
      </section>`).join('')}`;
    if (sec === 'save') list('save').then(freePictures);
    if (sec === 'mine') fillWall();
    // EXTRAS: the clothes on the tiles come with this character's list, which may still be on its way
    const w = who();
    if (sec && ctx.data?.load && ctx.data.ready && !ctx.data.ready(w)) Promise.resolve(ctx.data.load(w)).then(() => { if (alive && w === who() && ctx.data.ready(w)) draw(); }, () => {});
    // (and on the wall the other person's looks too)
    const x2 = WHO.find(x => x !== w);
    if (sec === 'mine' && ctx.data?.load && ctx.data.ready && !ctx.data.ready(x2) && mine().some(l => l.who === x2 && !big.has(l.id))) Promise.resolve(ctx.data.load(x2)).then(() => { if (alive && ctx.data.ready(x2)) draw(); }, () => {});
    if (keep) { const x = body.querySelector(keep); if (x) { x.focus({preventScroll: true}); if (x.matches('input[type="search"], input[type="text"]')) { const v = x.value.length; try { x.setSelectionRange(v, v); } catch { /* not a text box */ } } } }
  }
  function focusKey(x) {
    const id = x.closest('[data-wdx-lk-id]')?.dataset.wdxLkId, item = x.closest('[data-wdx-lk-item]')?.dataset.wdxLkItem;
    const sel = ['data-wdx-lk-act', 'data-wdx-lk-q', 'data-wdx-lk-tag', 'data-wdx-lk-opt', 'data-wdx-lk-roll', 'data-wdx-lk-name', 'data-wdx-lk-newname', 'data-wdx-lk-whose', 'data-wdx-lk-both']
      .map(a => (x.hasAttribute(a) ? `[${a}${x.getAttribute(a) ? `="${CSS.escape(x.getAttribute(a))}"` : ''}]` : '')).find(Boolean);
    if (!sel) return null;
    const sec = x.closest('[data-wdx-lk-sec]')?.dataset.wdxLkSec;
    return `${sec ? `[data-wdx-lk-sec="${sec}"] ` : ''}${id ? `[data-wdx-lk-id="${CSS.escape(id)}"] ` : ''}${item ? `[data-wdx-lk-item="${CSS.escape(item)}"] ` : ''}${sel}`;
  }
  function markOn() {
    for (const el2 of body?.querySelectorAll('.wdx-lk-wc[data-wdx-lk-id]') || []) {
      const c = cardOf(el2.dataset.wdxLkId), on = !!c && onNow(c), b = el2.querySelector('[data-wdx-lk-act="wwear"]');
      if (el2.classList.contains('wdx-is-on') === on) continue;
      el2.classList.toggle('wdx-is-on', on);
      if (!b) continue;
      if (on) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.firstElementChild.innerHTML = `${on ? ICON('check') : ''}<span>${on ? 'Wearing now' : 'Put it on'}</span>`;
    }
  }
  function setStatus(text) {
    view.status = text || '';
    const s = body?.querySelector('[data-wdx-lk-status]');
    if (s) s.textContent = view.status;
  }

  async function lookOf(node) {
    const id = node.closest('[data-wdx-lk-id]')?.dataset.wdxLkId;
    if (!id) return null;
    const src = node.closest('[data-wdx-lk-sec]')?.dataset.wdxLkSec || 'mine';
    return (await list(src)).find(l => l.id === id) || find(id);
  }
  // the stage shows what is put on: the face for the hair, the person for clothes (never when the view is the player's own)
  function see(face = false) {
    const cam = store?.get?.().camera;
    if (!ctx.viewer?.camera || cam?.auto === false) return;
    if (face ? cam?.preset !== 'face' : !['three-quarter', 'full'].includes(cam?.preset)) ctx.viewer.camera(face ? 'face' : 'three-quarter');
  }
  // a phone's panel: up for the wall of pictures, down again to see the look on the person
  function raise(sheet) {
    const ui = store?.get?.().ui;
    if (ui && ui.sheet !== sheet && body?.closest('[data-wdx-shell]')?.dataset.wdxLayout === 'phone') store.set({ui: {...ui, sheet}});
  }
  const CARD_ACTS = new Set(['card', 'wwear', 'woutfit', 'wface', 'wfav', 'wask', 'wkeep', 'wdelete']);
  async function onClick(e) {
    const b = e.target.closest?.('[data-wdx-lk-act], [data-wdx-lk-tag], [data-wdx-lk-whose]');
    if (!b || !body?.contains(b) || b.disabled) return;
    if (b.dataset.wdxLkWhose !== undefined) { view.whose = b.dataset.wdxLkWhose; view.shown = PAGE; draw(); return; }
    if (b.dataset.wdxLkTag !== undefined) { view.tag = view.tag === b.dataset.wdxLkTag ? '' : b.dataset.wdxLkTag; draw(); return; }
    const a = b.dataset.wdxLkAct;
    if (a === 'backup') { view.backup = !b.closest('details')?.open; return; }
    if (a === 'tagbox') { view.panel = b.closest('details')?.open ? null : 'tags'; return; }
    const c = b.closest('.wdx-lk-wc') && cardOf(b.closest('[data-wdx-lk-id]').dataset.wdxLkId);
    if (c && CARD_ACTS.has(a)) {
      if (a === 'card' && body.clientWidth > 130) { view.card = view.card === c.id ? null : c.id; view.ask = null; view.newname = null; await draw(); body?.querySelector('.wdx-is-open.wdx-lk-wc')?.scrollIntoView?.({block: 'nearest', behavior: 'smooth'}); }
      else if (a === 'card' || a === 'wwear') { if (b.getAttribute('aria-disabled') !== 'true') { raise('half'); see(); wearCard(c.looks); } }
      else if (a === 'woutfit' || a === 'wface') { raise('half'); see(a === 'wface'); wearCard(c.looks, a === 'woutfit' ? 'outfit' : 'face'); }
      else if (a === 'wfav') { for (const l of c.looks) favourite('look', l, !c.fav); }
      else if (a === 'wask') { view.ask = c.id; await draw(); body?.querySelector('[data-wdx-lk-act="wkeep"]')?.focus({preventScroll: true}); }
      else if (a === 'wkeep') { view.ask = null; draw(); }
      else if (a === 'wdelete') { removeCard(c.looks.map(l => l.id)); body?.querySelector('[data-wdx-lk-act="undo-delete"]')?.focus({preventScroll: true}); }
      return;
    }
    if (a === 'open') {
      const k = b.closest('[data-wdx-lk-sec]').dataset.wdxLkSec;
      view.open = view.open === k ? null : k; view.q = ''; view.tag = ''; view.shown = PAGE; view.card = null; view.ask = null;
      ctx.prefs?.set('looks.open', view.open || '');
      if (view.open === 'mine' && mine().length) raise('full');
      draw();
    } else if (a === 'wear') wear(await lookOf(b));
    else if (a === 'fav') { const l = await lookOf(b); if (l) favourite('look', l, !isFavourite('look', l.id)); }
    else if (a === 'compare') { const l = await lookOf(b); if (l) compare(prefCmp(), {a: l}); }
    else if (a === 'hd') showHd(await lookOf(b));
    else if (a === 'dup') { view.card = null; duplicateLook(b.closest('[data-wdx-lk-id]').dataset.wdxLkId); }
    else if (a === 'undo-delete') restoreRemoved();
    else if (a === 'more') { view.shown += PAGE; draw(); }
    else if (a === 'pictures') makePictures((await list(view.open)).slice(0, view.shown));
    else if (a === 'stop-pictures') view.busy = 'stopping';
    else if (a === 'try') { const id = b.closest('[data-wdx-lk-item]').dataset.wdxLkItem; emit('item:try', {id, who: who()}); }
    else if (a === 'ifav') { const id = b.closest('[data-wdx-lk-item]').dataset.wdxLkItem, on = !isFavourite('item', id); favourite('item', id, on); told(id, on); emit('announce', {text: on ? 'Added to favourites.' : 'Removed from favourites.'}); }
    else if (a === 'fav-file') favFile();
    else if (a === 'fav-copy') favCopy();
    else if (a === 'fav-import') favImport(body.querySelector('[data-wdx-lk-favtext]')?.value || '');
    else if (a === 'looks-file') looksFile();
    else if (a === 'save-open') { view.panel = null; view.open = 'mine'; ctx.prefs?.set('looks.open', 'mine'); await draw(); const f = body?.querySelector('[data-wdx-lk-name]'); f?.scrollIntoView?.({block: 'center'}); f?.focus({preventScroll: true}); }
    else if (a === 'roll-open') { view.panel = view.panel === 'roll' ? null : 'roll'; await draw(); body.querySelector('[data-wdx-lk-roll]')?.focus(); }
    else if (a === 'roll') { const p = prefRoll(); randomise({sameColour: p.sameColour, owned: p.owned, experimental: p.experimental, keepHair: p.keepHair}); }
    else if (a === 'compare-save') compare(prefCmp());
  }
  function onChange(e) {
    const x = e.target;
    if (x.dataset?.wdxLkRoll) {
      const k = x.dataset.wdxLkRoll, p = prefRoll();
      if (k === 'hair') setRoll({keepHair: !x.checked, locked: p.locked.filter(y => y !== 'hair')});
      else setRoll({locked: x.checked ? p.locked.filter(y => y !== k) : [...new Set([...p.locked, k])]});
    } else if (x.dataset?.wdxLkOpt) setRoll({[x.dataset.wdxLkOpt]: x.checked});
    else if (x.dataset?.wdxLkBoth !== undefined) view.both = x.checked;
    else if (x.dataset?.wdxLkNewtag !== undefined) { if (x.checked) view.tags.add(x.value); else view.tags.delete(x.value); }
    else if (x.dataset?.wdxLkNewname !== undefined) nameCard(x);
    else if (x.dataset?.wdxLkLooksfile !== undefined && x.files?.[0]) {
      const f = x.files[0];
      x.value = '';
      if (f.size > LOOKS_FILE.max) { toast('That isn’t a looks file from Vice Versa.', 'error'); return; }
      f.text().then(addLooks, () => toast('That isn’t a looks file from Vice Versa.', 'error'));
    }
    else if (x.dataset?.wdxLkFavfile !== undefined && x.files?.[0]) {
      const f = x.files[0];
      x.value = '';
      if (f.size > 512 * 1024) { toast('That isn’t a Save Garage favourites file.', 'error'); return; }
      f.text().then(favImport, () => toast('That isn’t a Save Garage favourites file.', 'error'));
    }
  }
  let typing = null;
  // the open card's name, changed where it stands (both looks of a pair)
  function nameCard(x) {
    const c = cardOf(x.closest('[data-wdx-lk-id]')?.dataset.wdxLkId), name = x.value.replace(/\s+/g, ' ').trim();
    view.newname = null;
    if (!c || !name || name === c.looks[0].name) { draw(); return; }
    for (const l of c.looks) renameLook(l.id, name);
    emit('announce', {text: 'Name changed.'});
  }
  function onInput(e) {
    if (e.target.dataset?.wdxLkName !== undefined) { view.name = e.target.value; return; }
    if (e.target.dataset?.wdxLkNewname !== undefined) { view.newname = e.target.value; return; }
    if (e.target.dataset?.wdxLkQ === undefined) return;
    view.q = e.target.value; view.shown = PAGE;
    clearTimeout(typing);
    typing = setTimeout(draw, 150);
  }
  function onSubmit(e) {
    const f = e.target;
    if (f.dataset?.wdxLkForm !== undefined) {
      e.preventDefault();
      if (!store?.outfit(who()).pieces.length) return;
      saveCard(view.name, {tags: [...view.tags], both: view.both}).then(id => {
        if (!id) return;
        Object.assign(view, {name: '', tags: new Set(), panel: null, open: 'mine', card: null, removed: null, tag: '', q: ''});
        ctx.prefs?.set('looks.open', 'mine');
        emit('announce', {text: 'Saved to My looks.'});
        draw();
      });
    } else if (f.dataset?.wdxLkRename !== undefined) {
      e.preventDefault();
      f.querySelector('[data-wdx-lk-newname]')?.blur();           // (its change event keeps the name)
    }
  }
  // Alt+Up/Down moves one of My looks; Escape closes a panel
  function onKey(e) {
    if (e.key === 'Escape' && (view.panel || view.card)) {
      e.stopPropagation();
      if (view.ask) view.ask = null; else if (view.card) { view.card = null; view.newname = null; } else view.panel = null;
      draw();
      return;
    }
    if (!e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const card = e.target.closest?.('[data-wdx-lk-sec="mine"] [data-wdx-lk-id]');
    if (!card) return;
    e.preventDefault();
    moveLook(card.dataset.wdxLkId, e.key === 'ArrowUp' ? -1 : 1);
  }
  let dragging = null;
  function onDrag(e) {
    const card = e.target.closest?.('[data-wdx-lk-sec="mine"] [data-wdx-lk-id]');
    if (e.type === 'dragstart' && card) { dragging = card.dataset.wdxLkId; e.dataTransfer?.setData('text/plain', ''); card.classList.add('wdx-lk-dragging'); }
    else if (e.type === 'dragover' && card && dragging) e.preventDefault();
    else if (e.type === 'drop' && card && dragging) {
      e.preventDefault();
      const all = mine(), from = all.findIndex(l => l.id === dragging), to = all.findIndex(l => l.id === card.dataset.wdxLkId);
      if (from >= 0 && to >= 0 && from !== to) { all.splice(to, 0, ...all.splice(from, 1)); keepMine(all); draw(); }
      dragging = null;
    } else if (e.type === 'dragend') { dragging = null; body?.querySelector('.wdx-lk-dragging')?.classList.remove('wdx-lk-dragging'); }
  }

  // ---- the Compare dialog (a modal <dialog> inside this region: the browser draws it above the page)
  const prefCmp = () => (ctx.prefs?.get('looks.compare', 'split') === 'wipe' ? 'wipe' : 'split');
  let dlg = null, cmpRun = 0;
  async function choices() {
    const w = who(), out = [{key: 'draft', label: t('What you’re wearing here'), outfit: store?.outfit(w)}];
    const saved = store?.get().saved?.[w];
    if (saved?.pieces?.length) out.push({key: 'saved', label: t('The save’s outfit'), outfit: saved});
    for (const s of ['save', 'mine', 'favs']) {
      for (const l of await list(s, w)) if (!out.some(x => x.key === l.id)) out.push({key: l.id, label: l.game || s === 'mine' || s === 'favs' ? l.name || t('Untitled look') : t(l.name), outfit: l.outfit, look: l});
    }
    return out;
  }
  async function openCompare(mode, a, b) {
    if (!el || typeof document === 'undefined') return;
    const opts = await choices();
    if (a && !opts.some(x => x.key === a.id)) opts.push({key: a.id, label: a.game ? a.name : t(a.name || 'Untitled look'), outfit: a.outfit, look: a});
    const first = a ? a.id : (opts.find(x => x.key === 'saved') || opts.find(x => x.key === `save:${who()}:now`) || opts[1] || opts[0]).key;
    view.cmp = {mode, a: first, b: b ? b.id : 'draft', opts};
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'wdx-cmp';
      dlg.setAttribute('aria-labelledby', 'wdx-cmp-title');
      el.append(dlg);
      dlg.addEventListener('close', () => { if (store?.get().ui.compare) store.set({ui: {...store.get().ui, compare: null}}); view.cmp = null; });
      dlg.addEventListener('click', onCmpClick);
      dlg.addEventListener('change', onCmpChange);
      dlg.addEventListener('input', onCmpInput);
    }
    drawCompare();
    if (!dlg.open) { try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); } }
    shoot();
  }
  function closeCompare() {
    cmpRun++;
    if (dlg?.open) dlg.close();
  }
  const optHtml = (sel) => view.cmp.opts.map(o => `<option value="${esc(o.key)}" ${o.key === sel ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
  function diffHtml() {
    const c = view.cmp, A = c.opts.find(o => o.key === c.a), B = c.opts.find(o => o.key === c.b);
    if (!A || !B) return '';
    const d = diffOf(A.outfit, B.outfit), ids = [...d.added, ...d.removed, ...d.changed.map(x => x.id)];
    needNames(ids);
    const row = (h, list) => (list.length ? `<div class="wdx-cmp-d"><h4>${h}</h4><ul>${list.map(id => `<li data-no-i18n dir="auto">${pieceName(id)}</li>`).join('')}</ul></div>` : '');
    if (!ids.length) return '<p class="wdx-cmp-same">The two looks have the same pieces.</p>';
    return `<p class="vh">From the first look to the second:</p>${row('Put on', d.added)}${row('Taken off', d.removed)}${row('Worn another way', d.changed.map(x => x.id))}`;
  }
  function drawCompare() {
    const c = view.cmp;
    if (!dlg || !c) return;
    const pics = c.pics || {};
    const pic = k => (pics[k] ? `<img src="${esc(pics[k])}" alt="">` : `<span class="wdx-cmp-ph">${SILHOUETTE}</span>`);
    dlg.innerHTML = `<div class="wdx-cmp-in">
      <header class="wdx-cmp-top"><h2 id="wdx-cmp-title">Compare looks</h2>
        <div class="wdx-cmp-modes" role="group" aria-label="How to compare">
          <button type="button" class="wdx-lk-chip" data-wdx-cmp-mode="split" aria-pressed="${c.mode === 'split'}">Side by side</button>
          <button type="button" class="wdx-lk-chip" data-wdx-cmp-mode="wipe" aria-pressed="${c.mode === 'wipe'}">Wipe</button>
        </div>
        <button type="button" class="btn small quiet" data-wdx-cmp-close>${ICON('x')}<span>Close</span></button></header>
      <div class="wdx-cmp-pick">
        <label class="wdx-lk-field"><span>First look</span><select data-wdx-cmp-pick="a" data-no-i18n>${optHtml(c.a)}</select></label>
        <label class="wdx-lk-field"><span>Second look</span><select data-wdx-cmp-pick="b" data-no-i18n>${optHtml(c.b)}</select></label>
      </div>
      ${c.mode === 'wipe'
    ? `<div class="wdx-cmp-wipe" dir="ltr" style="--wdx-wipe:${c.wipe ?? 50}%"><div class="wdx-cmp-pic">${pic('a')}</div><div class="wdx-cmp-pic wdx-cmp-over">${pic('b')}</div></div>
        <label class="wdx-cmp-slider" dir="ltr"><span class="vh">Wipe position</span><input type="range" min="0" max="100" value="${c.wipe ?? 50}" data-wdx-cmp-wipe></label>`
    : `<div class="wdx-cmp-split"><figure><div class="wdx-cmp-pic">${pic('a')}</div><figcaption>First look</figcaption></figure><figure><div class="wdx-cmp-pic">${pic('b')}</div><figcaption>Second look</figcaption></figure></div>`}
      <p class="wdx-cmp-msg" role="status">${esc(c.msg || '')}</p>
      <div class="wdx-cmp-diff">${diffHtml()}</div>
      <div class="wdx-lk-row wdx-cmp-foot"><button type="button" class="btn small" data-wdx-cmp-wear="a">Wear the first look</button><button type="button" class="btn small" data-wdx-cmp-wear="b">Wear the second look</button></div>
    </div>`;
  }
  // both pictures: each look dressed and rendered in turn, then the draft back on the stage
  async function shoot() {
    const c = view.cmp, run = ++cmpRun;
    if (!c) return;
    const A = c.opts.find(o => o.key === c.a), B = c.opts.find(o => o.key === c.b);
    if (!ctx.viewer?.renderTo || !A || !B) return;
    c.msg = t('Making the pictures…'); drawCompare();
    const out = {}, shots = [];
    for (const o of [A, B]) {
      shots.push(await job(() => render(o.outfit?.pieces || [], CMP.w, CMP.h)));
      if (run !== cmpRun) return;
    }
    (await cutPair(...shots)).forEach((x, i) => { out['ab'[i]] = x && typeof URL !== 'undefined' ? URL.createObjectURL(x) : null; });
    await job(async () => putBack());
    if (run !== cmpRun || view.cmp !== c) { Object.values(out).forEach(u => u && URL.revokeObjectURL(u)); return; }
    Object.values(c.pics || {}).forEach(u => u && URL.revokeObjectURL(u));
    c.pics = out;
    c.msg = out.a && out.b ? '' : t('The 3D view isn’t ready, so only the list of differences is shown.');
    drawCompare();
  }
  function onCmpClick(e) {
    const c = view.cmp;
    if (!c) return;
    if (e.target === dlg) { compare(null); return; }        // the backdrop
    const m = e.target.closest('[data-wdx-cmp-mode]'), w = e.target.closest('[data-wdx-cmp-wear]');
    if (e.target.closest('[data-wdx-cmp-close]')) compare(null);
    else if (m) { c.mode = m.dataset.wdxCmpMode; ctx.prefs?.set('looks.compare', c.mode); store?.set({ui: {...store.get().ui, compare: c.mode}}); drawCompare(); dlg.querySelector(`[data-wdx-cmp-mode="${c.mode}"]`)?.focus(); }
    else if (w) {
      const o = c.opts.find(x => x.key === c[w.dataset.wdxCmpWear]);
      if (o && o.key !== 'draft') { compare(null); if (o.look) wear(o.look); else emit('look:wear', {look: toLook({id: o.key, name: o.label, outfit: o.outfit}, 'save', who()), source: 'save'}); }
      else compare(null);
    }
  }
  function onCmpChange(e) {
    const p = e.target.dataset?.wdxCmpPick;
    if (!p || !view.cmp) return;
    view.cmp[p] = e.target.value;
    drawCompare();
    dlg.querySelector(`[data-wdx-cmp-pick="${p}"]`)?.focus();
    shoot();
  }
  function onCmpInput(e) {
    if (e.target.dataset?.wdxCmpWipe === undefined || !view.cmp) return;
    view.cmp.wipe = +e.target.value;
    dlg.querySelector('.wdx-cmp-wipe')?.style.setProperty('--wdx-wipe', `${view.cmp.wipe}%`);
  }

  // the rail into its region (the shell's 'looks' element); the bus is heard from here on even without a region, so
  // favourites and recents still work
  let listening = false;
  function mount(region) {
    if (bus && !listening) {
      listening = true;
      offs.push(bus.on('char:change', () => { view.q = ''; view.tag = ''; view.shown = PAGE; view.hdLook = null; pool = null; closeCompare(); draw(); }));
      offs.push(bus.on('viewer:ready', d => standsThere(WHO.includes(d?.who) ? d.who : who())));     // EXTRAS
      offs.push(bus.on('host:update', () => { const f = host.file?.() || ''; if (f !== lastFile) { lastFile = f; cache.save = {}; cache.story = {}; thumbs.clear(); askedFor.clear(); tried.clear(); for (const l of mine()) if (big.has(l.id)) thumbs.set(pk(l), big.get(l.id)); } pool = null; draw(); }));
      offs.push(bus.on('item:fav', d => { if (d?.id && d.from !== NAME) favourite('item', d.id, d.on !== false, WHO.includes(d.who) ? d.who : who()); }));
      offs.push(bus.on('item:try', d => { if (d?.id) remember('item', d.id); }));
      offs.push(bus.on('outfit:change', () => {
        const b = body?.querySelector('[data-wdx-lk-act="save-open"]'), none = !(store?.outfit(who()).pieces.length);
        // the viewer's next dress() ends a whole story look
        if (view.hdLook) { view.hdLook = null; view.status = ''; draw(); } else if (b && b.disabled !== none) draw(); else if (view.open === 'mine') markOn();
      }));
    }
    el = region;
    if (!el) return;
    ctx.css?.('looks.css');
    el.insertAdjacentHTML('beforeend', '<div class="wdx-looks-body" data-wdx-looks></div>');
    body = el.querySelector('[data-wdx-looks]');
    const saved = ctx.prefs?.get('looks.open', null);
    view.open = saved === '' ? null : SOURCES.some(s => s[0] === saved) ? saved : (host.file?.() ? 'save' : 'story');
    const opt = {signal: ctx.signal};
    body.addEventListener('click', onClick, opt);
    body.addEventListener('change', onChange, opt);
    body.addEventListener('input', onInput, opt);
    body.addEventListener('submit', onSubmit, opt);
    body.addEventListener('keydown', onKey, opt);
    for (const n of ['dragstart', 'dragover', 'drop', 'dragend']) body.addEventListener(n, onDrag, opt);
    if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (Object.values(KEYS).includes(e.key)) draw(); }, opt);
    draw();
  }
  let lastFile = host.file?.() || '';
  function dispose() {
    alive = false;
    cmpRun++;
    for (const f of offs.splice(0)) { try { f(); } catch { /* gone */ } }
    clearTimeout(typing); clearTimeout(still); clearTimeout(later);
    if (dlg) { Object.values(view.cmp?.pics || {}).forEach(u => u && URL.revokeObjectURL(u)); if (dlg.open) dlg.close?.(); dlg.remove?.(); dlg = null; }
    body?.remove?.();
    body = null; el = null;
    thumbs.clear();
  }
  return {mount, list, wear, saveLook, renameLook, removeLook, favourite, isFavourite, favourites, recent, randomise, compare, dispose,
    // lane F's own (tests and the rail): not in the contract's block
    duplicateLook, moveLook, restoreRemoved, diffOf, makePictures, favImport,
    // EXTRAS: the wall
    saveCard, removeCard, wearCard, cards: () => cardsOf(mine()), addLooks, wallHtml};
}
