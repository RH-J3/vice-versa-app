// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// NPC clothes (1.65.0, npcclothesui; renamed from "Other Clothing Items" in 1.66.0 npcclothesname): a view inside Browse (lane D's private file, mounted and shown by
// browse.js) that lists EVERY garment in the 3D export's manifest, not just the per-character wardrobe split: the
// pieces other characters wear are here too. The catalogue is the page's own parsed manifest
// (host.models3d().manifest.items[who], built from the export's garments_by_item), so nothing new is fetched and the
// same 3D the wardrobe draws is reused: hovering or picking a tile previews that garment on the model through the
// shared viewer (item:preview), and a tile whose manifest file is missing shows a clean placeholder instead of a
// broken view. A friendly filter per manifest slot, a Lucia / Jason / Both character filter and the text search
// (ui/garmentsearch.js) narrow 6000+ pieces, drawn through a windowed grid so the list stays smooth.
//
// Trying one on, or pasting any item code with "Add any item", reuses the builder's item:try flow: it writes through
// the Outfit editor's existing allowUnwritten override (outfiteditor.py), as an 'unwritten_garment', honouring the
// engine's own gates (bad_state, not_compatible, not_shown on Xbox, hides_outfit). It works for a hash the catalogue
// does not even hold: the preview is then a placeholder, but the apply still goes through the same gated path. This
// file never writes to a save itself.
export const NAME = 'browse-other';
export const LANE = 'D';
// a manifest slot -> the friendly filter it falls under. Anything not named (head, lashes, eyes, teeth, brows, the
// body and body-hair slots, and any new slot) falls under 'other', so the mapping covers every slot value.
const SLOT_OF = Object.freeze({top: 'tops', bottom: 'bottoms', feet: 'shoes', outer: 'outerwear', hat: 'hats',
  full: 'full', neck: 'neck', gloves: 'gloves', mask: 'masks', watch: 'watches', bracelet: 'bracelets',
  accessory: 'accessories', hair: 'hair', beard: 'beards'});
export function filterOf(slot) { return SLOT_OF[String(slot || '')] || 'other'; }
// forcelocalscope-166: a garment that carries its own body skin or dresses the whole ped. These are a body/skin
// piece (the manifest's kind==='body', so item.body), body hair, legs-that-are-skin, or a "Full outfits" one-piece
// (slot 'full'). Forcing one resets the character's own face and torso (a full-ped garment overrides the rendered
// ped, and a body-skin drawable mismatches the custom body), so it stays behind the outfit's Experimental "allow
// pieces the game hasn't given" switch instead of forcing by default like ordinary clothing. Classified from the 3D
// manifest item (its body/kind flag and raw slot word, 'body upper'/'body_lower'/'body_hair' in any delimiter form).
export function skinOrFull(item) {
  if (!item) return false;
  const slot = String(item.slot || '');
  return item.body === true || slot === 'full' || /^body/i.test(slot);
}
// the filter chips, in order: [key, English label, sprite icon]
export const SLOT_FILTERS = Object.freeze([
  ['all', 'All', 'grid'], ['tops', 'Tops', 'shirt'], ['bottoms', 'Bottoms', 'pants'], ['shoes', 'Shoes', 'shoe'],
  ['outerwear', 'Outerwear', 'hanger'], ['hats', 'Hats', 'hat'], ['full', 'Full outfits', 'hanger'],
  ['neck', 'Neck', 'tag'], ['gloves', 'Gloves', 'tag'], ['masks', 'Masks', 'tag'], ['watches', 'Watches', 'gem'],
  ['bracelets', 'Bracelets', 'gem'], ['accessories', 'Accessories', 'gem'], ['hair', 'Hair', 'scissors'],
  ['beards', 'Beards', 'scissors'], ['other', 'Other', 'bag']]);
const CHARS = Object.freeze([['lucia', 'Lucia'], ['jason', 'Jason'], ['both', 'Both characters']]);
export const LIMIT_MSG = Object.freeze({
  bad_state: 'The game has no wearable state for this on your character.',
  not_compatible: 'Made for another character. A PS5 may drop it from a saved outfit.',
  not_shown: 'Your Xbox save never shows this one.',
  hides_outfit: 'This one can’t be written to your save.',
  garment_dropped: 'This one can’t be written to your save.',
  unverified_garment: 'Turn on Experimental options to write this one.',
  unowned_garment: 'Turn on Experimental options to write this one.',
  unwritten_garment: 'Turn on Experimental options to write this one.'});
export const HEX8 = /^[0-9a-f]{8}$/;
// npcpanelredesign-168: the same generous metric as the "Your wardrobe" grid (browse.js GRID), so the two tabs size
// their tiles the same: ~2-3 across depending on width, a square studio thumbnail over two lines of text.
const TILE_MIN = 112, TILE_GAP = 12, ROW_TEXT = 42, BUFFER = 2;     // grid metrics (a tile is square plus its text)
const DOTS = 5, DOTS_TOUCH = 4, ROW_DOTS = 22, ROW_TOUCH = 44;                          // EXTRAS: and its colours' dots (one 44 px button on touch)
const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const icon = (name, cls = '') => `<svg class="icon${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

// pure: build the catalogue for one character from a parsed manifest (host.models3d().manifest). Every garment the
// manifest holds for that character, body and face pieces included, each with its raw slot and whether a 3D file is
// there. Exported for the tests (they mock a tiny manifest).
// names is the optional shipped names index (npcNames(), item_id hex -> {name, cat}). npcnameflip-168: the curated
// human name from that index wins (nm), because a garment's own g.n is the raw model code (garment_s01_... ) for
// thousands of NPC pieces and reads worse than the shipped name; g.n is the fallback when the index has no entry, and
// the hash (id) is the last resort. The hash still shows as the small secondary line. Without an index (as the tests
// call it) the name falls back to g.n, then the hash, exactly as before.
export function catalogFrom(manifest, who, names) {
  const items = manifest && manifest.items && manifest.items[who] ? manifest.items[who] : {};
  const idx = names && typeof names === 'object' ? names : null;
  const out = [];
  for (const id of Object.keys(items)) {
    if (!HEX8.test(id)) continue;
    const g = items[id] || {};
    const gn = typeof g.n === 'string' && g.n ? g.n : '';
    const nm = idx && idx[id] && typeof idx[id].name === 'string' && idx[id].name ? idx[id].name : '';
    out.push({id, who, slot: String(g.slot || ''), filter: filterOf(g.slot), body: g.body === true,
      name: nm || gn || id, hasModel: !!(g.src && g.src.web), drawable: g.drawable && g.drawable !== id ? g.drawable : ''});
  }
  out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1));
  return out;
}

// npcclothesnames-166: the shipped names index (ui/wardrobe/npc-names.json, item_id hex -> {name, cat}), so a tile
// shows a real item name instead of its 8-hex hash. Lazy-loaded once the first time an NPC-clothes view opens, parsed
// once and cached at module scope (both mounts, the new Wardrobe panel and the classic Outfit editor, share it) for
// O(1) lookup by id. Fetched relative to this module (the bundled offline asset the app and the demo both serve from
// ui/), never from the network. A failure just leaves the hashes showing.
let NAMES = null, namesPending = null;
export function npcNames() { return NAMES; }
export function loadNames() {
  if (NAMES) return Promise.resolve(NAMES);
  if (namesPending) return namesPending;
  if (typeof fetch === 'undefined' || typeof import.meta === 'undefined') { NAMES = {}; return Promise.resolve(NAMES); }
  let url;
  try { const base = new URL(import.meta.url); url = new URL('./npc-names.json' + base.search, base).href; }
  catch { NAMES = {}; return Promise.resolve(NAMES); }
  namesPending = fetch(url, {credentials: 'same-origin', referrerPolicy: 'no-referrer', cache: 'force-cache'})
    .then(r => (r && r.ok ? r.json() : {}))
    .then(j => { NAMES = j && typeof j === 'object' ? j : {}; namesPending = null; return NAMES; })
    .catch(() => { NAMES = {}; namesPending = null; return NAMES; });
  return namesPending;
}

// pure: the pieces the 3D list hasn't got, from the engine's table of every piece made for this character's body
// (host.playerPieces: Map item -> {who, group, slot, noun, num, model, file, colour, c1}), as catalogFrom's entries
export function extrasFrom(pieces, who, names, have = new Set(), tr = s => s) {
  const out = [];
  for (const [id, p] of pieces || []) {
    if (p.who !== who || have.has(id)) continue;
    const base = `${tr(p.noun)}${p.num ? ' ' + p.num : ''}`, nm = names?.[id]?.name;
    const shape = p.file ? `/api/extras/more/file?src=lp&p=${encodeURIComponent(`renders/${p.file[0] === 'c' ? 'clothing' : 'ped_part'}/${p.model}/model.thumb.webp`)}` : '';
    out.push({id, who, slot: p.slot, filter: p.group, body: false, name: nm || (p.colour ? `${base} (${tr(p.colour)})` : base), hasModel: !!p.file, shape, hex: /^[0-9a-f]{6}$/.test(p.c1 || '') ? p.c1 : '', rare: true, model: p.model, ...(nm ? {} : {look: tr(p.colour || '')})});
  }
  return out;
}

// ---- EXTRAS: the pieces sorted into kinds (kinds.js) and put together by garment, one tile each with its colours as dots.
// K is kinds.js's table, H its colour helpers; without them (not read yet, or not there) every piece is its own garment
// under the plain groups above.
const COLOUR_OF = /^(.*\S)\s*\(([^()]*)\)$/;
// pure: one catalogue entry with its place: {kind, group, key (one garment of one character), base, look (its colour in
// words), hex, model (whose drawing it has)}; null for what stays out of the lists (no clothing, or nothing to wear)
export function placed(e, K, H) {
  const m = COLOUR_OF.exec(e.name || ''), base = m ? m[1] : e.name, look = e.look ?? (m && !/^(lucia|jason)$/i.test(m[2]) ? m[2] : '');
  if (!K) return {...e, kind: null, group: e.filter, key: `${e.who}|${e.drawable || e.id}`, base, look, model: ''};
  const at = e.model ? H.split(e.model) : null, own = at ? null : K.piece(e.id);
  if (own?.type === '-' || (at && K.left(at)) || (!at && e.body)) return null;                // a head, hands, feet: no clothing
  const type = at?.type || own?.type || '', num = at?.num || own?.num || '', body = at?.body || (e.who === 'jason' ? 'mr1' : 'fr1');
  if (own && K.left({type, body, num})) return null;
  if (!type && HEX8.test(e.name)) return null;                                             // nobody knows what it is
  const kind = K.kindOf(type), cs = /^cs_/.test(e.model || '') ? 'cs_' : '';
  return {...e, kind, group: kind.group, key: num ? `${e.who}|${cs}${type}_${num}` : `${e.who}|${e.drawable || e.id}`, base, look,
    still: !e.rare && K.still(e.id), hex: e.hex || H.hexOfWords(look || base), model: e.model || (num ? `${type}_${body}_${num}` : '')};
}
// pure: the garments of placed entries, in the order of the kinds, then by name: {key, who, kind, group, base, ps: its
// pieces from black to white and round the colours, first: the piece it is shown in until another is picked}
// a colour a shape shows well in: neither nearly black nor nearly white, and a natural one (leather, sand, olive, denim)
// before a vivid one
const calm = (hex, vivid) => {
  const n = parseInt(hex || '', 16), [r, g, b] = [n >> 16, n >> 8 & 255, n & 255], hi = Math.max(r, g, b), l = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
  return n >= 0 && l > 0.17 && l < 0.92 && (vivid || (hi - Math.min(r, g, b)) / (hi || 1) <= (r >= g && g >= b ? 0.68 : 0.42));
};
export function garmentsOf(list, K, H) {
  const by = new Map(), same = new Map();
  for (const e of list) if (e.drawable && !e.key.endsWith(e.drawable)) same.set(`${e.who}|${e.drawable}`, e.key);     // its number is known from another colour
  for (const e of list) { if (same.has(e.key)) e.key = same.get(e.key); const g = by.get(e.key); if (g) g.ps.push(e); else by.set(e.key, {key: e.key, who: e.who, kind: e.kind, group: e.group, ps: [e]}); }
  const out = [...by.values()];
  for (const g of out) {
    const made = g.ps.find(p => p.rare);
    g.base = (made || g.ps[0]).base;
    // a plain noun takes the garment's own number ("Casual cap" of "Casual cap 3"); a name of its own stays
    if (made && K) for (const p of g.ps) if (!p.rare && K.plain(p.base)) p.base = g.base;
    const on = g.ps.filter(p => !p.still), ps = on.length ? on : g.ps;                    // one a save can wear first
    g.first = ps.find(p => calm(p.hex)) || ps.find(p => calm(p.hex, true)) || ps[0];
    if (g.ps.length > 1 && H) g.ps = g.ps.map(p => [H.hueKey(p.hex), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  const rank = g => (g.kind ? g.kind.i : SLOT_FILTERS.findIndex(([k]) => k === g.group));
  const words = typeof Intl === 'undefined' ? null : new Intl.Collator('en', {numeric: true, sensitivity: 'base'});
  // (those no save can wear yet are the last of their kind)
  return out.sort((a, b) => rank(a) - rank(b) || (a.first.still ? 1 : 0) - (b.first.still ? 1 : 0) || (words ? words.compare(a.base, b.base) : a.base < b.base ? -1 : 1) || (a.key < b.key ? -1 : 1));
}

export function create(ctx = {}) {
  const bus = ctx.bus, host = ctx.host || {};
  const esc = typeof ctx.esc === 'function' ? ctx.esc : escHtml;
  // (the classic editor's own translator leaves {0} as it is)
  const tr = (s, ...a) => String(typeof ctx.t === 'function' ? ctx.t(s, ...a) : s).replace(/\{(\d+)\}/g, (m, i) => a[i] ?? m);
  const emit = (n, d) => { try { return bus?.emit(n, d); } catch { return 0; } };
  const search = () => (typeof window !== 'undefined' ? window.SGSearch : globalThis.SGSearch) || null;
  // onescroll-168: scroller is the panel root (.wdx-oc) itself, so the chrome and the tile grid scroll as ONE region
  // with no nested scroll strip; gridBox wraps the windowed rows and carries the full-list height.
  let el = null, box = null, scroller = null, gridBox = null, spaceEl = null, offs = [], active = false;
  let cat = {lucia: null, jason: null}, filter = 'all', charFilter = null, q = '', list = [], lay = null, raf = 0, previewId = null;
  let addHash = '', PIECES = null, askedPieces = false;
  // EXTRAS: the kinds (kinds.js: K the table, H the module), where the list is (a group in filter, a kind, one garment's
  // colours), the colour each tile shows, and whether everything the list is made of has been read
  let K = null, H = null, kind = null, garment = '', gset = {lucia: null, jason: null}, kindsRead = false, listRead = false, rows = new Map(), wore = {};
  const chosen = new Map(), looks = new Map();
  const touch = () => { try { return matchMedia('(hover: none), (pointer: coarse)').matches; } catch { return false; } };
  // npcwearmerge-168: the NPC pieces the user has tapped on here, per character (a growing set). Reconciled against what
  // the builder actually has on, so a piece knocked off by a same-slot pick drops out of the set too.
  const picked = {lucia: new Set(), jason: new Set()};

  // whom the page dresses now: the Outfit editor's own store (the Lucia and Jason buttons over the 3D view change that
  // one), else the page (the classic editor has no store). A tile says data-wdx-for and not data-wdx-who, which is the
  // shell's own button: a tap on a piece would count as a change of character there and empty the search.
  const curWho = () => ctx.store?.get?.()?.who || (typeof host.who === 'function' ? host.who() : 'lucia');
  function manifest() { try { return typeof host.models3d === 'function' ? (host.models3d() || {}).manifest || null : null; } catch { return null; } }
  function catalogue(who) {
    if (cat[who]) return cat[who];
    const m = manifest();
    if (!m && !listRead) return [];
    const items = m?.items?.[who] || {}, all = catalogFrom(m, who, NAMES).filter(e => !items[e.id].extra);
    if (PIECES) all.push(...extrasFrom(PIECES, who, NAMES, new Set(all.map(e => e.id)), tr));
    else if (!askedPieces && typeof host.playerPieces === 'function') {
      askedPieces = true;
      Promise.resolve(host.playerPieces()).then(p => { PIECES = p; forget(); if (active) draw(); }).catch(() => { PIECES = new Map(); if (active) draw(); });
    }
    return (cat[who] = all.map(e => placed(e, K, H)).filter(Boolean));
  }
  const garments = who => (gset[who] ||= garmentsOf(catalogue(who), K, H));
  function forget() { cat = {lucia: null, jason: null}; gset = {lucia: null, jason: null}; }
  function drawable(id, who) {
    try { const m = manifest(); if (m && m.items && m.items[who] && m.items[who][id] && m.items[who][id].src && m.items[who][id].src.web) return true; } catch { /* none */ }
    try { if (ctx.data && ctx.data.item && ctx.data.item(id, who)) return true; } catch { /* none */ }
    return false;
  }
  function thumb(id, who) { try { return (ctx.data && ctx.data.thumb && ctx.data.thumb(id, who)) || null; } catch { return null; } }

  // the garments on view now: the character, where the list is, and the search over their names, kinds and colours
  const scope = () => { const want = charFilter || curWho(); return want === 'both' ? [...garments('lucia'), ...garments('jason')] : garments(want); };
  const inPlace = g => (kind ? g.kind === kind : filter === 'all' || g.group === filter);
  const groupLabel = id => (K?.group(id)?.label) || (SLOT_FILTERS.find(([k]) => k === id) || [])[1] || '';
  const twice = s => (s ? [s, tr(s)] : []);
  function hay(g) {
    if (!g.hay) { const S = search(); g.hay = S.prep([...new Set(g.ps.flatMap(p => [p.base, p.look]))].concat(twice(g.kind?.label), g.kind?.words || '', twice(groupLabel(g.group)))); }
    return g.hay;
  }
  function recompute() {
    let src = scope();
    if (garment) { const g = src.find(x => x.key === garment); list = g ? g.ps.map(p => ({key: p.id, who: g.who, kind: g.kind, group: g.group, base: p.look || p.base, one: g, ps: [p], first: p})) : []; if (g) return; garment = ''; }
    src = src.filter(inPlace);
    const S = search(), c = q && S ? S.compile(q, {partial: true}) : null;
    looks.clear();
    if (c) {
      const code = /^[0-9a-f]{4,8}$/i.test(q.trim()) ? q.trim().toLowerCase() : '', memo = new Map(), hits = [], meant = new Map();
      // a kind one of the words names comes first ("boots": the boots, then a shirt with Booty on it)
      const ws = q.trim().split(/\s+/).filter(w => w.length > 2).map(w => S.compile(w));
      const named = k => { if (!k) return 0; if (!meant.has(k)) { const h = S.prep(twice(k.label)); meant.set(k, ws.some(w => w.test(h) >= 2) ? 1 : 0); } return meant.get(k); };
      const say = p => { const w = p.rare ? p.look : `${p.base} ${p.look}`; if (!memo.has(w)) memo.set(w, w ? c.test(S.prep([w])) : 0); return memo.get(w); };
      for (const g of src) {
        const byCode = code && g.ps.find(p => p.id.startsWith(code)), n = byCode ? 9999 : c.test(hay(g));
        if (!n) continue;
        // the colour the words ask for, else the one it is shown in
        let best = byCode || null, top = 0;
        if (!best) for (const p of g.ps) { const x = say(p); if (x > top) { top = x; best = p; } }
        if (best) looks.set(g.key, best.id);
        hits.push([n, g, named(g.kind)]);
      }
      const whole = hits.some(x => x[0] >= 1000);          // the nearly fitting ones only when nothing fits
      src = hits.filter(x => !whole || x[0] >= 1000).sort((a, b) => b[2] - a[2] || b[0] - a[0]).map(x => x[1]);
    }
    list = src;
  }
  // how many pieces each group and kind has for the character on view
  function counts() {
    const by = {all: 0}, of = new Map(), worn = new Map(), stem = m => { const x = m && H ? H.split(m) : null; return x ? x.stem : ''; };
    for (const g of scope()) {
      by.all += g.ps.length; by[g.group] = (by[g.group] || 0) + g.ps.length;
      if (!g.kind) continue;
      of.set(g.kind, (of.get(g.kind) || 0) + g.ps.length);
      if (!worn.has(g.kind)) worn.set(g.kind, {first: null, has: false});
      const w = worn.get(g.kind); w.has ||= !!g.kind.cover && stem(g.first.model) === stem(g.kind.cover.model); w.first ||= K?.drawing(g.first.model) ? g.first : null;
    }
    // a kind's picture: the one picked for it. Only where a character has no such piece at all (no tool belt is made for
    // Lucia, just the key chain and the pouch) it is one of theirs
    const cover = k => { const w = k.id === 'tool-belts' && worn.get(k); return w && !w.has && w.first ? {model: w.first.model, hex: w.first.hex} : k.cover; };
    return {by, of, cover};
  }
  // the piece a garment's tile shows: the one worn, the one the search asked for, the one picked, else its first
  function shownOf(g) {
    const on = wore[g.who], id = (on && g.ps.find(p => on.has(p.id))?.id) || looks.get(g.key) || chosen.get(g.key);
    return (id && g.ps.find(p => p.id === id)) || g.first;
  }

  // ---- the windowed grid: only the rows in view are in the DOM, so thousands of tiles stay smooth ----
  // onescroll-168: the grid's own width drives the column count (the scroller is now the whole panel, chrome included).
  function metrics() {
    const w = (gridBox && gridBox.clientWidth) || (scroller && scroller.clientWidth) || 320;
    const cols = Math.max(2, Math.floor((w + TILE_GAP) / (TILE_MIN + TILE_GAP)));
    const tileW = Math.floor((w - (cols - 1) * TILE_GAP) / cols);
    const rowH = tileW + ROW_TEXT + (garment ? 0 : touch() ? ROW_TOUCH : ROW_DOTS) + TILE_GAP;
    const n = Math.ceil(list.length / cols);
    return {cols, tileW, rowH, rows: n, height: n * rowH};
  }
  // npcthumbsheet-168: a sprite-sheet thumbnail (data.js thumbOf returns {sheet, x, y, w, h, sw, sh}) must be placed to
  // its single cell, exactly as browse.js's picHtml does, or background-size:cover showed the whole montage sheet in
  // every tile (Discord 1.68.0: "the images do not show correctly"). Needs the sheet's own pixel size (sw, sh); without
  // it the cell can't be placed, so the tile falls back to the clean placeholder below rather than a garbled sheet.
  function spriteStyle(th) {
    if (!(th.sw > 0 && th.sh > 0)) return '';
    const size = `background-size: ${th.sw * (100 / Math.max(1, th.w))}% ${th.sh * (100 / Math.max(1, th.h))}%;`;
    const pos = `background-position: ${th.sw > th.w ? (th.x / (th.sw - th.w)) * 100 : 0}% ${th.sh > th.h ? (th.y / (th.sh - th.h)) * 100 : 0}%;`;
    return size + pos;
  }
  // EXTRAS: a drawing of ui/art/gear/ in a piece's colour: one element, its colour under the grey picture, cut out by it
  function inkHtml(model, hex) {
    const st = K ? H.inkStyle(model, hex) : '';
    return st ? `<span class="wdx-oc-ink" style="${esc(st)}"></span>` : '';
  }
  function picHtml(e) {
    const th = !e.rare && e.hasModel ? thumb(e.id, e.who) : null, sprite = th && th.sheet ? spriteStyle(th) : '';
    if (th && th.url) return `<span class="wdx-oc-pic"><img src="${esc(th.url)}" alt="" loading="lazy" decoding="async" draggable="false" width="256" height="256"></span>`;
    if (sprite) return `<span class="wdx-oc-pic"><span class="wdx-oc-cell" style="background-image: url(&quot;${esc(th.sheet)}&quot;); ${sprite}"></span></span>`;
    const ink = inkHtml(e.model, e.hex);
    if (ink) return `<span class="wdx-oc-pic">${ink}</span>`;
    if (e.shape) return `<span class="wdx-oc-pic wdx-oc-shape"${e.hex ? ` style="--c:#${esc(e.hex)};--u:url(&quot;${esc(e.shape)}&quot;)"` : ''}><img src="${esc(e.shape)}" alt="" loading="lazy" decoding="async" draggable="false" width="256" height="256">${e.hex ? '<i></i>' : ''}</span>`;
    return `<span class="wdx-oc-pic wdx-is-ph">${icon(e.hasModel ? 'cube' : 'eyeoff', 'wdx-oc-ic')}${e.hasModel ? '' : `<span class="wdx-oc-ph">${esc(tr('No 3D preview yet'))}</span>`}</span>`;
  }
  const dot = (p, cur, tag, at = '') => `<${tag} class="wdx-oc-dot${p === cur ? ' wdx-is-on' : ''}"${at}${p.hex ? ` style="--c: #${esc(p.hex)}"` : ''}></${tag}>`;
  function dotsHtml(g, cur) {
    if (g.one || g.ps.length < 2) return '';
    // near the one shown, so that stepping through them moves the dots along
    const fit = touch() ? DOTS_TOUCH : DOTS, n = g.ps.length, k = g.ps.indexOf(cur), from = n > fit ? Math.min(Math.max(0, k - 2), n - fit) : 0, some = g.ps.slice(from, from + fit), nx = g.ps[(k + 1) % n];
    const all = n > fit ? `<button type="button" class="wdx-oc-more" data-wdx-oc-all aria-label="${esc(tr('{0} colours', n))}" title="${esc(tr('{0} colours', n))}" data-no-i18n>+${n - fit}</button>` : '';
    if (touch()) return `<span class="wdx-oc-dots"><button type="button" class="wdx-oc-next" data-wdx-oc-next aria-label="${esc(tr('Next colour'))}: ${esc(nx.look || nx.base)}" data-no-i18n>${some.map(p => dot(p, cur, 'span')).join('')}</button>${all}</span>`;
    return `<span class="wdx-oc-dots" role="group" aria-label="${esc(tr('Colours'))}">${some.map(p => dot(p, cur, 'button', ` type="button" data-wdx-oc-dot="${esc(p.id)}" aria-pressed="${p === cur}" aria-label="${esc(p.look || p.base)}" title="${esc(p.look || p.base)}" data-no-i18n`)).join('')}${all}</span>`;
  }
  const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
  function tileHtml(g, i) {
    const e = shownOf(g), one = !!g.one, name = one ? cap(e.look) || e.base : e.base, sub = one ? e.id : cap(e.look);
    return `<div class="wdx-oc-tile${previewId === e.id ? ' wdx-is-preview' : ''}" role="gridcell" data-wdx-oc-i="${i}">
      <button type="button" class="wdx-oc-b" data-wdx-oc-try data-wdx-id="${esc(e.id)}" data-wdx-for="${esc(e.who)}" title="${esc(tr('Try on'))}: ${esc([e.base, e.look].filter(Boolean).join(', '))} (${esc(e.id)})" data-no-i18n>
        <span class="wdx-oc-picwrap">${picHtml(e)}${e.still ? `<span class="wdx-oc-still">${esc(tr('3D only'))}</span>` : ''}<span class="wdx-oc-limit" data-wdx-oc-limit hidden></span></span>
        <span class="wdx-oc-txt"><span class="wdx-oc-name${sub ? '' : ' wdx-is-long'}">${esc(name)}</span>${sub ? `<span class="wdx-oc-look">${esc(sub)}</span>` : ''}</span>
      </button>${dotsHtml(g, e)}
    </div>`;
  }
  // onescroll-168: the grid is virtualised against the OUTER panel scroller (.wdx-oc), not a dedicated scroll box. The
  // window of visible rows is worked out from how far the grid's own top has passed the top of the panel's viewport
  // (live rects, so the chrome's height above the grid is accounted for automatically), and the panel's visible height.
  // So only the rows on screen are ever in the DOM even though the chrome and the grid share one smooth scroll.
  function paint(fresh) {
    if (!spaceEl || !scroller || typeof document === 'undefined') return;
    const was = lay;
    lay = metrics();
    spaceEl.style.blockSize = lay.height + 'px';
    if (fresh || !was || was.cols !== lay.cols || was.rowH !== lay.rowH) { for (const r of rows.values()) r.remove(); rows.clear(); }
    if (fresh) wore = {lucia: new Set(wornKits('lucia').map(k => k[0])), jason: new Set(wornKits('jason').map(k => k[0]))};
    const sTop = scroller.getBoundingClientRect().top, gTop = spaceEl.getBoundingClientRect().top;
    const above = Math.max(0, sTop - gTop), h = scroller.clientHeight || 600;
    const first = Math.max(0, Math.floor(above / lay.rowH) - BUFFER);
    const last = Math.min(lay.rows - 1, Math.ceil((above + h) / lay.rowH) + BUFFER);
    // a row that stays in view keeps its element (its pictures don't load again); the rest go
    let made = false;
    for (const [r, x] of rows) if (r < first || r > last) { x.remove(); rows.delete(r); }
    for (let r = first; r <= last; r++) {
      if (rows.has(r)) continue;
      const x = document.createElement('div');
      x.className = 'wdx-oc-row'; x.setAttribute('role', 'row');
      x.style.cssText = `transform: translateY(${r * lay.rowH}px); block-size: ${lay.rowH - TILE_GAP}px; --wdx-oc-cols: ${lay.cols};`;
      let html = '';
      for (let c = 0; c < lay.cols; c++) { const i = r * lay.cols + c; if (i < list.length) html += tileHtml(list[i], i); }
      x.innerHTML = html;
      spaceEl.append(x); rows.set(r, x); made = true;
    }
    if (made) markWorn();
  }
  // one tile again (another colour of it), where it is
  function again(i) {
    const t = spaceEl?.querySelector(`[data-wdx-oc-i="${i}"]`);
    if (!t || !list[i]) return;
    const box2 = document.createElement('div'), had = document.activeElement && t.contains(document.activeElement) ? document.activeElement : null;
    const keep = had?.hasAttribute('data-wdx-oc-next') ? '[data-wdx-oc-next]' : had?.dataset?.wdxOcDot ? `[data-wdx-oc-dot="${had.dataset.wdxOcDot}"]` : had ? '[data-wdx-oc-try]' : '';
    box2.innerHTML = tileHtml(list[i], i);
    const n = box2.firstElementChild;
    t.replaceWith(n);
    if (keep) n.querySelector(keep)?.focus({preventScroll: true});
    markWorn();
  }
  function schedule() { if (raf || typeof requestAnimationFrame === 'undefined') return; raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
  // onescroll-168: on a category/character/search change, scroll the panel so the place picked and its first pieces sit at
  // the top of the view, instead of leaving the user stranded deep in the old, longer list.
  function toResults() {
    const nav = box && box.querySelector('[data-wdx-oc-nav]');
    if (!scroller || !nav) return;
    const crumb = box.querySelector('[data-wdx-oc-crumb]'), over = crumb && !crumb.hidden ? crumb.offsetHeight + 12 : 0;
    const top = nav.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - over;
    if (scroller.scrollTop > top || filter !== 'all' || q) scroller.scrollTop = Math.max(0, top);
  }
  const ready = () => kindsRead && (!!manifest() || listRead) && (!!PIECES || typeof host.playerPieces !== 'function');
  function draw() {
    if (!box) return;
    const loading = box.querySelector('[data-wdx-oc-loading]'), empty = box.querySelector('[data-wdx-oc-empty]'), ok = ready();
    if (kindsRead && (manifest() || listRead)) garments(curWho());        // asks for the table of pieces too
    if (loading) loading.hidden = ok;
    if (!ok) list = []; else { drawPlace(); recompute(); }
    drawChars();
    if (ok) drawSection();
    if (empty) empty.hidden = !(ok && !list.length);
    syncWear();
    paint(true);
  }
  // the character's button on
  function drawChars() {
    const cbar = box.querySelector('[data-wdx-oc-chars]'), want = charFilter || curWho();
    if (cbar) for (const b of cbar.querySelectorAll('[data-wdx-oc-char]')) {
      const on = b.dataset.wdxOcChar === want; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('wdx-is-on', on);
    }
  }
  // EXTRAS: where the list is. At the start every group is a tile with its own picture and how many pieces it has; in a
  // group its kinds are; in a kind (or in one garment's colours) a line says where you are, with a way back that stays in view
  const card = (attr, label, n, cover, ic, on = false) => {
    const ink = cover ? inkHtml(cover.model, cover.hex) : '';
    return `<button type="button" class="wdx-oc-card${on ? ' wdx-is-on' : ''}" ${attr}><span class="wdx-oc-cardpic">${ink || icon(ic)}</span><span class="wdx-oc-cardname">${esc(tr(label))}</span><span class="wdx-oc-n" data-no-i18n>${n.toLocaleString()}</span></button>`;
  };
  function kindsOf(id) { return K ? K.kinds.filter(k => k.group === id) : []; }
  function drawPlace() {
    const nav = box.querySelector('[data-wdx-oc-filters]'), crumb = box.querySelector('[data-wdx-oc-crumb]'), {by, of, cover: own} = counts(), S = search();
    const groups = (K ? K.groups.map(g => [g.id, g.label, g.icon, g.cover]) : SLOT_FILTERS.filter(([k]) => k !== 'all')).filter(([k]) => by[k]);
    const g = garment ? scope().find(x => x.key === garment) : null;
    const here = g ? [kind ? kind.label : groupLabel(filter) || 'All', g.base, g.ps.length, true] : kind ? [groupLabel(filter), kind.label, of.get(kind) || 0] : filter !== 'all' ? ['All', groupLabel(filter), by[filter] || 0] : null;
    if (crumb) {
      crumb.hidden = !here;
      if (here) crumb.innerHTML = `<button type="button" class="wdx-oc-back" data-wdx-oc-back aria-label="${esc(tr('Back to {0}', tr(here[0])))}">${icon('chevron-down')}<span>${esc(tr(here[0]))}</span></button>
        <strong class="wdx-oc-here"${here[3] ? ' data-no-i18n' : ''}>${esc(here[3] ? here[1] : tr(here[1]))}</strong><span class="wdx-oc-n">${esc(tr(here[3] ? '{0} colours' : '{0} pieces', here[2].toLocaleString()))}</span>`;
    }
    let html = '';
    if (!g && !kind) {
      const c = q && S ? S.compile(q) : null;
      if (c && K) {
        const hit = K.kinds.filter(k => of.get(k) && (filter === 'all' || k.group === filter)).map(k => [c.test([...twice(k.label), k.words]), k]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 8);
        html = hit.map(([, k]) => card(`data-wdx-oc-kind="${esc(k.id)}"`, k.label, of.get(k), own(k), K.group(k.group)?.icon || 'bag')).join('');
      } else if (!c && filter === 'all') html = groups.map(([k, label, ic, cover]) => card(`data-wdx-oc-filter="${esc(k)}"`, label, by[k], cover, ic)).join('');
      else if (!c) html = kindsOf(filter).filter(k => of.get(k)).map(k => card(`data-wdx-oc-kind="${esc(k.id)}"`, k.label, of.get(k), own(k), K.group(k.group)?.icon || 'bag')).join('');
    }
    if (nav) { nav.innerHTML = html; nav.hidden = !html; }
    const i = box.querySelector('[data-wdx-oc-q]');
    if (i) i.placeholder = here && !g ? tr('Search in {0}', tr(here[1])) : tr('Search every piece');
  }
  // the line above the pieces: what they are, and the way out of a search that only looked in one place
  function drawSection() {
    const el2 = box.querySelector('[data-wdx-oc-sect]');
    if (!el2) return;
    const n = list.reduce((a, g) => a + g.ps.length, 0), wide = q && (filter !== 'all' || kind) && !garment;
    el2.innerHTML = `<span>${esc(garment ? '' : q ? tr('{0} pieces match', n.toLocaleString()) : filter === 'all' ? tr('All pieces') : '')}</span>${wide ? `<button type="button" class="btn small" data-wdx-oc-wide>${esc(tr('Search everything'))}</button>` : ''}`;
    el2.hidden = garment ? true : !(q || filter === 'all');
  }

  // reflect the builder's outcome for pieces on view: a refused or experimental tried-on piece shows its honest line
  function markWorn() {
    if (!box) return;
    if (typeof host.wearOutfitCheck === 'function') {          // worn now, not in a saved slot: the engine's reasons
      for (const t of box.querySelectorAll('[data-wdx-oc-try]')) {
        const id = t.dataset.wdxId, w = t.dataset.wdxFor, limit = t.querySelector('[data-wdx-oc-limit]'), on = picked[w]?.has(id);
        const why = (answer[w]?.left || []).find(x => x[0] === id)?.[1];
        (t.closest('.wdx-oc-tile') || t).classList.toggle('wdx-is-on', !!on);
        if (limit) { limit.hidden = !(on && why); limit.textContent = on && why ? tr(LEFT[why] || 'it can’t go on') : ''; }
      }
      return;
    }
    if (!ctx.builder || typeof ctx.builder.status !== 'function') return;
    const codes = {};
    try { for (const w of ['lucia', 'jason']) for (const b of (ctx.builder.blockers ? ctx.builder.blockers(w) : []) || []) for (const id of (b.ids || [])) codes[id] = b.code; } catch { /* none */ }
    for (const t of box.querySelectorAll('[data-wdx-oc-try]')) {
      const id = t.dataset.wdxId, w = t.dataset.wdxFor, limit = t.querySelector('[data-wdx-oc-limit]');
      let st = 'unknown';
      try { st = ctx.builder.status(id, w) || 'unknown'; } catch { st = 'unknown'; }
      const code = codes[id], msg = code && LIMIT_MSG[code] ? tr(LIMIT_MSG[code]) : (st === 'refused' ? tr('This one can’t be written to your save.') : '');
      if (limit) { if (msg) { limit.textContent = msg; limit.hidden = false; limit.dataset.wdxState = st; } else { limit.textContent = ''; limit.hidden = true; } }
    }
  }

  // ---- wearing what is picked here
  const NAME_OF = {lucia: 'Lucia', jason: 'Jason'};
  function wornKits(who) { try { return (ctx.builder && typeof ctx.builder.target === 'function' ? ctx.builder.target(who)?.kits : null) || []; } catch { return []; } }
  const kitKey = kits => (kits || []).map(k => k[0] + ':' + k[1]).sort().join(',');
  // a worn piece's friendly name (the catalogue's, so a dropped piece is named, not a bare hash), falling back to the hash
  function nameOf(id, who) {
    try { const hit = catalogue(who).find(e => e.id === id); if (hit && hit.name) return hit.name; } catch { /* hash then */ }
    return id;
  }
  // Every pick here puts the whole outfit in the builder on for the next save, each rare piece with its drawing data
  // (engine wearoutfit.py). The engine says what goes on and what is left out and why, and the tray says it here.
  const LEFT = {no_data: 'its drawing data isn’t known', no_room: 'no room for more rare pieces', not_compatible: 'made for the other character', hides_outfit: 'it hides the outfit',
    garment_dropped: 'the game takes it off', not_shown: 'the game doesn’t show it', look_piece: 'part of a face or body', bad_state: 'it can’t be worn that way', same_place: 'something is there already'};
  const sent = {lucia: '', jason: ''};
  let answer = {}, wearT = 0;
  function syncWear() {
    if (typeof host.wearOutfitCheck !== 'function') { drawWear(); return; }
    clearTimeout(wearT);
    wearT = setTimeout(async () => {
      for (const who of ['lucia', 'jason']) {
        const kits = wornKits(who).filter(k => HEX8.test(k[0] || '')).map(k => [k[0], HEX8.test(k[1] || '') ? k[1] : '44e21c90']), on = new Set(kits.map(k => k[0]));
        for (const h of [...picked[who]]) if (!on.has(h)) picked[who].delete(h);
        const key = picked[who].size ? kitKey(kits) : '';
        if (key === sent[who]) continue;
        sent[who] = key;
        if (!key) { host.wearOutfit(who, null); delete answer[who]; continue; }
        const r = await host.wearOutfitCheck(who, kits);
        if (sent[who] !== key) continue;
        const left = new Map(r.left || []), go = r.error ? [] : kits.filter(k => !left.has(k[0]));
        answer[who] = {...r, go: go.length};
        host.wearOutfit(who, go.length ? go : null);
      }
      drawWear(); markWorn();
    }, 250);
    drawWear();
  }
  function drawWear() {
    const tray = box && box.querySelector('[data-wdx-oc-wear]');
    if (!tray) return;
    const who = charFilter && charFilter !== 'both' ? charFilter : curWho(), a = answer[who], name = NAME_OF[who], lead = box.querySelector('[data-wdx-oc-lead]');
    if (lead) lead.textContent = tr('Tap a piece to put it on {0}', name);
    tray.hidden = !a || typeof host.wearOutfitCheck !== 'function';
    if (tray.hidden) return;
    tray.dataset.wdxTone = a && (a.error || a.left?.length) ? 'warn' : 'info';
    if (a.error) { tray.innerHTML = `<p class="wdx-oc-wear-h">${icon('sign-caution')}<span>${esc(tr('This outfit can’t be put on in this save.'))}</span></p>`; return; }
    const rare = a.drawn?.length || 0;
    tray.innerHTML = `<p class="wdx-oc-wear-h">${icon('check')}<span>${esc(tr('{0} wears these {1} pieces when you save', name, a.go))}</span></p>
      ${rare ? `<p class="wdx-oc-wear-line">${esc(tr('Rare pieces with their drawing data: {0}. Room for {1} more.', rare, Math.max(0, (a.room || 0) - rare)))}</p>` : ''}
      ${(a.left || []).map(([id, why]) => `<p class="wdx-oc-wear-warn">${icon('eyeoff')}<span><span data-no-i18n>${esc(nameOf(id, who))}</span>: ${esc(tr(LEFT[why] || 'it can’t go on'))}</span></p>`).join('')}
      <p class="wdx-oc-wear-note">${esc(tr('In the game: load another save first, then this one from the list.'))}</p>`;
  }

  async function ensureWho(w) {
    if (w === 'both' || w === curWho()) return;
    if (typeof ctx.setWho === 'function') { try { await ctx.setWho(w); } catch { /* stays */ } }
  }
  // whether a garment carries its own body skin or dresses the whole ped (skinOrFull), from the live manifest item
  function skinFull(id, who) { try { const m = manifest(); return skinOrFull(m && m.items && m.items[who] ? m.items[who][id] : null); } catch { return false; } }
  async function tryOn(id, who, keep = false) {
    if (!HEX8.test(id || '')) return;
    if (who && who !== 'both') await ensureWho(who);
    const w = who && who !== 'both' ? who : curWho();
    // forceunlock-165: every tile here is an arbitrary garment, other characters' pieces included, so forcing a piece
    // the game hasn't given no longer needs the Experimental switch. force:true tells the builder to write it as an
    // 'unwritten_garment' by default; the engine's own gates (bad_state, not_compatible, not_shown on Xbox,
    // hides_outfit, garment_dropped) still refuse an impossible write, and the red warning carries the risk.
    // forcelocalscope-166: skin tells the builder (and the classic editor's oeAddHash, which re-checks) that this is a
    // body/skin or full-outfit piece, which keeps needing the outfit's Experimental switch (it would reset the face/body).
    // npcwearmerge-168: tapping toggles this piece in the per-character picked set, so the render-cache merge grows and
    // shrinks with the taps; syncWear (on the builder's outfit:change) then stages and reports it.
    try { await host.needPieces?.(w, [id]); } catch { /* the 3D view goes without it */ }     // what it takes the place of is known then
    const onNow = wornKits(w).some(k => k[0] === id), rare = PIECES?.get(id)?.who === w;
    if (onNow && keep) return;
    if (!picked[w]) picked[w] = new Set();
    if (onNow) picked[w].delete(id); else picked[w].add(id);
    emit('item:try', {id, who: w, force: true, skin: !rare && skinFull(id, w), off: onNow && typeof host.wearOutfitCheck === 'function'});
    setTimeout(markWorn, 0);
  }
  function previewOn(id, who) {
    if (!HEX8.test(id || '') || (who && who !== 'both' && who !== curWho())) return;    // the viewer shows one character
    previewId = id;
    emit('item:preview', {id, who: curWho()});
  }
  function previewOff(id) { if (previewId) { emit('item:preview-end', {id: id || previewId}); previewId = null; } }

  // ---- "Add any item": any HEX8, previewed if the manifest has it, applied through the same gated path ----
  function setAdd(v) {
    addHash = String(v || '').trim().toLowerCase().replace(/^0x/, '');
    const ok = HEX8.test(addHash), info = box.querySelector('[data-wdx-oc-addinfo]'), btn = box.querySelector('[data-wdx-oc-addtry]');
    const has = ok && drawable(addHash, curWho());
    if (btn) btn.disabled = !ok;
    if (info) {
      info.hidden = !ok;
      if (ok) info.innerHTML = `<span class="wdx-oc-pic ${has ? '' : 'wdx-is-ph'}">${has ? '' : icon('eyeoff', 'wdx-oc-ic')}</span><span class="wdx-oc-addtxt"><span data-no-i18n>${esc(addHash)}</span><span class="wdx-oc-sub">${esc(has ? tr('Previewed on the model.') : tr('No 3D model'))}</span></span>`;
    }
    if (ok && has) previewOn(addHash, curWho()); else previewOff();
  }

  function onClick(e) {
    const at = s => e.target.closest?.(s);
    const f = at('[data-wdx-oc-filter]');
    if (f) { go({filter: f.dataset.wdxOcFilter}); return; }
    const kn = at('[data-wdx-oc-kind]');
    if (kn && K) { const k = K.byId.get(kn.dataset.wdxOcKind); if (k) { clearQ(); go({filter: k.group, kind: k}); } return; }
    if (at('[data-wdx-oc-back]')) { back(); return; }
    if (at('[data-wdx-oc-wide]')) { go({}, true); return; }
    const c = at('[data-wdx-oc-char]');
    if (c) { charFilter = c.dataset.wdxOcChar; const w = charFilter; garment = ''; if (w !== 'both') ensureWho(w).then(() => { draw(); toResults(); }); else { draw(); toResults(); } return; }
    if (at('[data-wdx-oc-qclear]') || at('[data-wdx-oc-qx]')) { clearQ(); draw(); return; }
    if (at('[data-wdx-oc-addtry]')) { if (HEX8.test(addHash)) tryOn(addHash, curWho()); return; }
    const cell = at('[data-wdx-oc-i]'), i = cell ? Number(cell.dataset.wdxOcI) : -1, g = list[i];
    if (at('[data-wdx-oc-all]') && g) { came = scroller.scrollTop; go({filter, kind, garment: g.key}, true); return; }
    const d = at('[data-wdx-oc-dot]'), nx = at('[data-wdx-oc-next]');
    if ((d || nx) && g) {
      const cur = shownOf(g), id = d ? d.dataset.wdxOcDot : g.ps[(g.ps.indexOf(cur) + 1) % g.ps.length].id;
      chosen.set(g.key, id); looks.delete(g.key); wore[g.who]?.clear();
      again(i); tryOn(id, g.who, true); return;
    }
    const t = at('[data-wdx-oc-try]');
    if (t) tryOn(t.dataset.wdxId, t.dataset.wdxFor);
  }
  // to a group, a kind or one garment's colours; back goes one step up, to where the list was
  let came = 0, seen = null;
  function go(to, keepQ = false) {
    if (!keepQ) clearQ();
    filter = to.filter || 'all'; kind = to.kind || null; garment = to.garment || '';
    previewOff(); draw(); toResults();
  }
  function back() {
    const y = garment ? came : 0;
    if (garment) garment = ''; else if (kind) kind = null; else filter = 'all';
    previewOff(); draw();
    if (y) scroller.scrollTop = y; else if (filter === 'all') scroller.scrollTop = 0; else toResults();
  }
  function clearQ() { q = ''; const i = box?.querySelector('[data-wdx-oc-q]'), x = box?.querySelector('[data-wdx-oc-qx]'); if (i) i.value = ''; if (x) x.hidden = true; }
  let typing = 0;
  function onInput(e) {
    if (e.target.matches && e.target.matches('[data-wdx-oc-q]')) {
      q = e.target.value || ''; garment = ''; box.querySelector('[data-wdx-oc-qx]').hidden = !q;
      clearTimeout(typing); typing = setTimeout(draw, 90); return;
    }
    if (e.target.matches && e.target.matches('[data-wdx-oc-add]')) { setAdd(e.target.value); }
  }
  // the piece under the pointer: a tile's, or the colour a dot stands for
  function under(e) {
    const d = e.target.closest?.('[data-wdx-oc-dot]'), t = e.target.closest?.('[data-wdx-oc-i]')?.querySelector('[data-wdx-oc-try]');
    return t && (d || e.target.closest('[data-wdx-oc-try]')) ? {id: d ? d.dataset.wdxOcDot : t.dataset.wdxId, who: t.dataset.wdxFor} : null;
  }
  function onOver(e) { const x = under(e); if (x && e.pointerType !== 'touch') previewOn(x.id, x.who); }
  function onOut(e) { const x = under(e); if (x && previewId === x.id) previewOff(x.id); }

  function mount(hostEl) {
    el = hostEl;
    if (!el || typeof document === 'undefined') return;
    if (ctx.css) ctx.css('browse-other.css');
    // npcpanelredesign-168: match the clean "Your wardrobe" tab. The non-scroll chrome (one short line, the two long
    // intros and the red warning tucked into the app's own "How it works" folds, the character toggle, the search, the
    // category cards and the add-by-code fold) stays on top; the windowed tile grid gets the rest of the panel as one
    // smooth scroll, so there are no nested scroll strips and the clothes are the hero.
    el.insertAdjacentHTML('beforeend', `<div class="wdx-oc" data-wdx-oc-root hidden>
      <div class="wdx-oc-top">
        <p class="wdx-oc-lead" data-wdx-oc-lead></p>
        <div class="wdx-oc-chars" data-wdx-oc-chars role="group" aria-label="Character">${CHARS.map(([k, l]) => `<button type="button" class="wdx-oc-charb" data-wdx-oc-char="${k}" aria-pressed="false">${esc(l)}</button>`).join('')}</div>
        <div class="wdx-oc-search">${icon('search', 'wdx-oc-sicon')}
          <input type="search" class="wdx-oc-q" data-wdx-oc-q placeholder="Search every piece" aria-label="Search every piece" autocomplete="off" spellcheck="false" enterkeyhint="search">
          <button type="button" class="wdx-oc-qx" data-wdx-oc-qx aria-label="Clear the search" hidden>${icon('x')}</button>
        </div>
        <div class="wdx-oc-meta">
          <details class="wd3-fold wdx-oc-fold"><summary>${icon('chevron-down')}<span>How it works</span></summary>
            <div class="wd3-fold-body">
              <p>Every clothing item in the game, other characters’ pieces included. Try one on, or paste any item code below. A few have no 3D model.</p>
              <p>The whole outfit goes on when you save, each rare piece with the drawing data the game needs. Up to 10 rare pieces fit on a character. In the game, load another save first, then this one from the list. To keep the outfit, save it at your wardrobe.</p>
              <p>Not every rare piece has been tried in the game. One that doesn’t work may not show, or may bring back a default look. Keep a backup first.</p>
            </div>
          </details>
          <details class="wd3-fold wdx-oc-fold wdx-oc-addfold"><summary>${icon('chevron-down')}<span>Add any item</span></summary>
            <div class="wd3-fold-body">
              <div class="wdx-oc-addrow">
                <input type="text" id="wdx-oc-add" class="wdx-oc-addinput" data-wdx-oc-add placeholder="Type or paste an item code (8 hex)" aria-label="Add any item" autocomplete="off" spellcheck="false" maxlength="10">
                <button type="button" class="btn small primary wdx-oc-addb" data-wdx-oc-addtry disabled>Try on</button>
              </div>
              <div class="wdx-oc-addinfo" data-wdx-oc-addinfo hidden></div>
            </div>
          </details>
        </div>
        <div class="wdx-oc-wear" data-wdx-oc-wear role="status" hidden></div>
      </div>
      <div class="wdx-oc-crumb" data-wdx-oc-crumb hidden></div>
      <div class="wdx-oc-nav" data-wdx-oc-nav>
        <div class="wdx-oc-cats" data-wdx-oc-filters role="group" aria-label="Category" hidden></div>
        <p class="wdx-oc-sect" data-wdx-oc-sect hidden></p>
      </div>
      <div class="wdx-oc-grid" data-wdx-oc-scroll>
        <div class="wdx-oc-space" data-wdx-oc-space role="grid" aria-label="NPC clothes"></div>
        <p class="wdx-oc-empty" data-wdx-oc-empty hidden>Nothing matches. Try fewer words, another category or fewer filters.</p>
        <p class="wdx-oc-loading" data-wdx-oc-loading>Loading the wardrobe…</p>
      </div>
    </div>`);
    box = el.querySelector('[data-wdx-oc-root]');
    scroller = box;                                        // onescroll-168: the panel root is the single scroll region
    gridBox = box.querySelector('[data-wdx-oc-scroll]');
    spaceEl = box.querySelector('[data-wdx-oc-space]');
    const sig = ctx.signal ? {signal: ctx.signal} : {};
    const on = (t, n, f, o) => { t.addEventListener(n, f, {...sig, ...(o || {})}); offs.push(() => t.removeEventListener(n, f, o)); };
    on(box, 'click', onClick);
    on(box, 'input', onInput);
    on(scroller, 'scroll', schedule, {passive: true});
    on(spaceEl, 'pointerover', onOver);
    on(spaceEl, 'pointerout', onOut);
    if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => schedule()); ro.observe(scroller); offs.push(() => ro.disconnect()); }
    if (bus) {
      offs.push(bus.on('char:change', () => { if (!charFilter || charFilter !== 'both') { previewOff(); clearQ(); garment = ''; if (charFilter) charFilter = curWho(); } if (active) draw(); }));
      offs.push(bus.on('host:update', () => { const m = manifest(); if (m !== seen) { seen = m; forget(); } if (active) draw(); }));
      offs.push(bus.on('check:result', () => { if (active) markWorn(); }));
      offs.push(bus.on('outfit:change', () => { if (active) { paint(true); syncWear(); } }));
    }
  }
  async function activate() {
    active = true;
    if (box) box.hidden = false;
    charFilter = charFilter || curWho();
    // the 3D list, or without one (no 3D models yet) the table of pieces with our own drawings
    if (!manifest() && typeof host.loadModels3d === 'function') { try { Promise.resolve(host.loadModels3d()).catch(() => null).then(() => { listRead = true; forget(); if (active) draw(); }); } catch { listRead = true; } }
    // EXTRAS: the kinds and the drawings' places, read once
    if (!kindsRead) import('./kinds.js' + new URL(import.meta.url).search).then(async h => { H = h; K = await h.loadKinds(); }).catch(() => null).then(() => { kindsRead = true; forget(); if (active) draw(); });
    // real item names: load the shipped index once, then rebuild the catalogue and redraw so hashes turn into names
    if (!NAMES) { try { loadNames().then(() => { forget(); if (active) draw(); }).catch(() => {}); } catch { /* hashes then */ } }
    try { if (ctx.data && ctx.data.load && !(ctx.data.ready && ctx.data.ready(curWho()))) await ctx.data.load(curWho()); } catch { /* icons then */ }
    draw();
  }
  function deactivate() { active = false; previewOff(); if (box) box.hidden = true; }
  function focusSearch() { try { box && box.querySelector('[data-wdx-oc-q]') && box.querySelector('[data-wdx-oc-q]').focus(); } catch { /* gone */ } }
  function refresh() { if (active) draw(); }
  function dispose() {
    if (raf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf);
    raf = 0; clearTimeout(typing);
    for (const f of offs.splice(0)) { try { f(); } catch { /* gone */ } }
    if (box && box.remove) box.remove();
    el = box = scroller = gridBox = spaceEl = null;
    active = false;
  }
  return {NAME, mount, activate, deactivate, refresh, focusSearch, dispose};
}
