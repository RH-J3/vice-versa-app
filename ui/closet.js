// Vice Versa's outfit wall and hair screen. The wall (Saved outfits) shows every saved outfit worn by Lucia or Jason; a
// press opens one full screen, in 3D, with the other slots along the bottom. The hair screen (Barber) is the
// character's face with real portraits of every cut. The people are drawn by ui/closet-stage.js.
//
// app.js puts a placeholder in the page ([data-closet="outfits" | "hair"]) and calls sync() after every drawing with
// the bridge (closetHost in app.js): it reads the save and stages every change; nothing here edits a save by itself.
// The wall's pictures are made once per outfit on this device and kept in the browser (IndexedDB).
const query = () => { try { return new URL(import.meta.url).search; } catch { return ''; } };
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const PIC = {w: 620, h: 1140};                  // a wall picture, in pixels
const HERO = {w: 1120, h: 1050};                // the hair card's picture
const PIC_V = 10;                               // raised when the pictures should be made again
const KEEP = 80;                                // pictures kept
const HEIGHTS = [1.62, 1.84, 1.84, 1.62, 1.5, 1.6];   // the cards' heights, as a share of their width

// ---- line icons
const I = {
  back: '<path d="M15 5l-7 7 7 7"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>', share: '<path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>', more: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', turn: '<path d="M20 12a8 8 0 11-2.5-5.8"/><path d="M20 3v4h-4"/>', check: '<path d="M5 13l4 4 10-10"/>',
  find: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>', undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  cut: '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8 8.5L20 17M8 15.5L20 7"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>', paste: '<rect x="5" y="5" width="14" height="16" rx="2.5"/><path d="M9 5V3.5h6V5M9 12h6M9 16h4"/>', down: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>',
};
const ic = (n, s = 22) => `<svg class="clo-ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

let host = null, slot = null, kind = '';        // the page's bridge, the placeholder in the page, and what it is for
const T = s => host?.T?.(s) ?? s;
const E = s => host.esc(s);
const TE = (s, ...a) => E(String(T(s)).replace(/\{(\d+)\}/g, (m, i) => a[i] ?? m));

// ---- the pictures kept in this browser
const mem = new Map();                          // key -> object URL
const quick = new Map();                        // key -> object URL of a first picture, until the full one is made
let dbp = null;
const db = () => (dbp ||= new Promise(res => {
  try {
    const q = indexedDB.open('vv-closet', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('pics');
    q.onsuccess = () => res(q.result); q.onerror = () => res(null); q.onblocked = () => res(null);
  } catch { res(null); }
}));
const ask = (mode, fn) => db().then(d => d && new Promise(res => {
  try { const t = d.transaction('pics', mode), r = fn(t.objectStore('pics')); t.oncomplete = () => res(r?.result ?? null); t.onerror = t.onabort = () => res(null); } catch { res(null); }
}));
async function recall(k) {
  if (mem.has(k)) return mem.get(k);
  const x = await ask('readonly', s => s.get(k));
  if (!x?.blob) return '';
  if (!mem.has(k)) mem.set(k, URL.createObjectURL(x.blob));
  return mem.get(k);
}
async function remember(k, blob) {
  mem.set(k, URL.createObjectURL(blob));
  if (quick.has(k)) { const u = quick.get(k); quick.delete(k); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  await ask('readwrite', s => s.put({blob, at: Date.now()}, k));
  const keys = await ask('readonly', s => s.getAllKeys());
  if (keys?.length > KEEP) {
    const all = await Promise.all(keys.map(async x => [x, (await ask('readonly', s => s.get(x)))?.at || 0]));
    for (const [x] of all.sort((a, b) => a[1] - b[1]).slice(0, keys.length - KEEP)) await ask('readwrite', s => s.delete(x));
  }
}
// ---- the hair pictures (art/hair): which cuts have one, the colour a cut comes with, and the cuts with a pattern
// (lent: the cuts with no 3D model of their own, and where a picture of one like it comes from: viewer.js lend)
let PICS = {lucia: [], jason: [], dye: {}, pattern: [], lent: {}};
const lentTo = (who, id) => !!PICS.lent?.[who]?.[id], BROWN = '#3b2a20';
const OWN = new Set(['2e50b2e8', '5305781b']);       // her own brows and lashes are on her face already (and the brows' file holds a part of her own hair, which would stand for all of it)
export async function load() { try { PICS = await (await fetch('art/hair/hair.json' + query())).json(); } catch { /* names only */ } }
const portrait = (who, model) => model && PICS[who]?.includes(model) ? `art/hair/${who}/${model}.webp${query()}` : '';
const itemOf = (K, id) => K && (K.list.find(x => x.id === id) || (K.now?.id === id ? K.now : null));
// what goes on the head: the save's hair with sel's picks over it. {ids, dye: {hair, beard}} (hex, null: as it comes)
function hairOf(who, sel = {}) {
  const H = host.hair(who), ids = [], dye = {hair: null, beard: null};
  if (!H) return host.owned(who);
  const on = k => itemOf(H.kinds[k], sel[k] ?? (H.kinds[k]?.pick || H.kinds[k]?.now?.id));
  for (const k of ['style', 'beard', 'brows', 'lashes']) { const x = on(k); if (x?.model && (!x.flat || lentTo(who, x.model)) && !OWN.has(x.model)) ids.push(x.model); }
  const own = PICS.dye[on('style')?.model], c = on('colour')?.sw?.[0];
  dye.hair = (sel.colour ? c : own || c) || (lentTo(who, on('style')?.model) ? BROWN : null);      // (a lent cut has its owner's colour)
  dye.top = !sel.colour && !!own;                      // (a cut's own colour is on top: the shaved sides grow as they do)
  dye.beard = on('beardColour')?.sw?.[0] || null;
  return {ids, dye};
}
const lookOf = who => hairOf(who);              // as it will be saved
// EXTRAS: whose model the pictures show, the skin on its body, and its build where that isn't the player's own (app.js npcLook, skinNow and bodyNow)
const buildOf = b => { const p = Object.entries(b?.parts || {}).sort(); let h = 7; if (!b || (b.own && !p.length)) return ''; for (const c of JSON.stringify([b.own, b.whole, p])) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0; return ',' + h.toString(36); };
const bodyOf = who => { const id = host.base.npcLook?.(who)?.id || '', s = host.base.skinNow?.(who); return id + (s && (id || s.body !== (s.face ?? s.own)) ? ':' + s.body : '') + buildOf(host.base.bodyNow?.(who)); };
const picKey = (who, ids) => { const p = lookOf(who); return [PIC_V, who, [...ids].sort().join('.'), p.ids.join('.'), p.dye.hair || '', p.dye.beard || '', bodyOf(who)].join('|'); };

// ---- the 3D stage: one, in a small box behind the page while it makes pictures, or in the open screen
let stage = null, opening = null, room = null, idleT = 0, dead = '';
function box() {
  if (!room) { room = document.createElement('div'); room.className = 'clo-stage is-lab'; room.setAttribute('aria-hidden', 'true'); }
  if (!room.isConnected) document.body.append(room);
  return room;
}
async function getStage(who, light) {
  clearTimeout(idleT);
  if (dead) return null;
  if (stage) { stage.relight(light); stage.rush(!big); return stage; }
  opening ||= import('./closet-stage.js' + query()).then(m => m.open(box(), host.base, {who, light, spare: w => host.plain(w), isTop: id => host.isTop(id), lent: PICS.lent, rush: !big}).then(s => ({s, m}))).then(({s, m}) => { stage = Object.assign(s, {VIEW: m.VIEW}); stage.rush(!big); return stage; })
    .catch(e => { dead = String(e?.message || e); console.error('Closet:', e); return null; }).finally(() => { opening = null; });
  return opening;
}
export const warm = () => import('./closet-stage.js' + query()).then(m => m.warm()).catch(() => {});
function letGo() {                              // the graphics memory back
  clearTimeout(idleT);
  stage?.dispose(); stage = null;
  if (room) { room.remove(); room = null; }
}
const rest = (ms = 15000) => { clearTimeout(idleT); idleT = setTimeout(() => { if (!big && !making) letGo(); }, ms); };

// ---- making the wall's pictures, one at a time, only while no screen is open
let making = null, queue = [];
function want(list) {
  queue = [...list.filter(x => !quick.has(x.key)), ...list.filter(x => quick.has(x.key))];       // no picture yet: first
  if (!making && !big && queue.length) making = make().catch(e => { console.error('Closet:', e); queue = []; wallFailed(); }).finally(() => { making = null; if (queue.length && !big && slot) want(queue); else rest(); });
}
async function make() {
  while (queue.length && slot && !big) {
    const {who, ids, key, head} = queue[0], v = head ? 'hero' : 'card', size = head ? HERO : PIC, light = !head ? 'body' : who === 'jason' ? 'headDark' : 'head';
    if (await recall(key)) { queue.shift(); paint(key); continue; }
    const st = await getStage(who, light);
    if (!st) { queue = []; wallFailed(); return; }
    const p = lookOf(who);
    st.frame(st.VIEW[v], {instant: true});
    await st.wear(who, [...p.ids, ...ids], p.dye);
    if (big || !slot) return;
    ahead(st, queue.slice(1).filter(x => x.who === who));
    if (!wall.listed && !head && kind === 'outfits') { wall.listed = true; wall(); }     // the 3D list is in: the names in order (the player may be at the Barber by now)
    // the first time round the full body and hair may still be on their way: a picture without them now, the full one
    // after the others have theirs
    const first = !head && !quick.has(key);
    const ok = first ? await st.placed() || await st.dressed(20000) : await st.ready(40000) || await st.dressed(2000);
    if (big || !slot) return;
    const draft = first && !st.full, blob = ok ? await st.shot(st.VIEW[v], size.w, size.h) : null, item = queue.find(x => x.key === key);
    queue = queue.filter(x => x.key !== key);
    if (blob && draft) { quick.set(key, URL.createObjectURL(blob)); paint(key); if (item) queue.push(item); }
    else if (blob) { await remember(key, blob); paint(key); }
    else for (const el of document.querySelectorAll(`[data-clo-pic="${CSS.escape(key)}"]`)) el.classList.add('is-off');
  }
}
// the next outfits' files, fetched into the browser's cache while this one is drawn (a file is only read once: seen)
const seen = new Set();
function ahead(st, list) {
  for (const {ids} of list) for (const u of st.files(ids)) {
    if (seen.has(u)) continue;
    seen.add(u);
    fetch(u, {credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', priority: 'low'}).then(r => r.arrayBuffer()).catch(() => seen.delete(u));
  }
}
function paint(key) {
  const u = mem.get(key) || quick.get(key);
  if (!u) return;
  for (const el of document.querySelectorAll(`[data-clo-pic="${CSS.escape(key)}"]`)) {
    if (el.dataset.src === u) continue;
    el.dataset.src = u; el.style.backgroundImage = `url("${u}")`; el.classList.remove('is-off'); el.classList.add('is-in');
  }
}
const pic = (key, cls = '') => { const u = mem.get(key) || quick.get(key); return `<i class="clo-pic${cls ? ' ' + cls : ''}${u ? ' is-in' : ''}" data-clo-pic="${E(key)}"${u ? ` data-src="${u}" style="background-image:url(&quot;${u}&quot;)"` : ''}></i>`; };

// the Lucia and Jason switch, with their faces from the hair pictures
const FACE = {lucia: '04978c49', jason: '1a89f2ea'};
const faceOf = w => portrait(w, FACE[w]) || `art/${w}-avatar-256.webp`;
const seg = who => `<div class="clo-g clo-seg" role="group" aria-label="${TE('Who')}">${['lucia', 'jason'].map(w => `<button type="button" data-clo="who" data-who="${w}" aria-pressed="${w === who}"><img src="${faceOf(w)}" alt="" width="28" height="28"><span data-no-i18n>${w === 'lucia' ? 'Lucia' : 'Jason'}</span></button>`).join('')}</div>`;

// ---- the wall
// the way in for a shared outfit code, and the outfit it put on for the next save
const codeRow = who => { const on = host.wearGet(who);
  return `<button type="button" class="clo-code${on ? ' is-on' : ''}" data-clo="code">${ic(on ? 'check' : 'paste', 22)}<span><b>${TE(on ? 'New outfit ready' : 'Paste an outfit code')}</b><small>${on ? TE('{0} pieces. They go on with this save.', on.length) : TE('The whole outfit goes on at once, rare clothes too.')}</small></span></button>`; };
const filled = rows => rows.filter(r => r.ids.length);
function wall() {
  const who = host.who(), D = host.outfits(who);
  if (!D) { slot.innerHTML = ''; return; }
  const full = filled(D.rows), free = D.rows.filter(r => !r.ids.length && r.open);
  const cols = Math.max(2, Math.min(6, Math.floor((slot.clientWidth || 360) / 230)));
  const card = (r, i) => `<button type="button" class="clo-card" style="aspect-ratio:1/${HEIGHTS[i % HEIGHTS.length]}" data-clo="open" data-slot="${E(r.slot)}">
      ${r.pics ? `<span class="clo-pre">${r.pics}</span>` : ''}${pic(picKey(who, r.ids))}<span class="clo-fade"></span>${r.status ? `<span class="clo-flag">${TE(r.status)}</span>` : ''}
      <span class="clo-cap"><span class="clo-n" data-no-i18n>${r.number}</span><b>${E(r.title)}</b></span></button>`;
  const lanes = Array.from({length: cols}, () => []);
  full.forEach((r, i) => lanes[i % cols].push(card(r, i)));
  const add = free.length ? `<button type="button" class="clo-add" data-clo="open" data-slot="${E(free[0].slot)}">${ic('plus', 20)}<span>${TE(free.length === 1 ? 'Fill the empty slot' : 'Fill one of {0} empty slots', free.length)}</span></button>` : '';
  slot.innerHTML = `<div class="clo clo-wallbox"><div class="clo-hd"><div><h3>${TE('Outfits')}</h3><span>${TE('{0} of {1} slots filled', full.length, D.limit)}</span></div>${seg(who)}</div>
    ${codeRow(who)}
    ${full.length ? `<div class="clo-wall" style="--clo-cols:${cols}">${lanes.map(l => `<div class="clo-lane">${l.join('')}</div>`).join('')}</div>` : ''}${add}</div>`;
  wall.cols = cols;
  want(full.map(r => ({who, ids: r.ids, key: picKey(who, r.ids)})));
  for (const r of full) recall(picKey(who, r.ids)).then(() => paint(picKey(who, r.ids)));
}
function wallFailed() { for (const el of document.querySelectorAll('[data-clo-pic]:not(.is-in)')) el.classList.add('is-off'); }
addEventListener('resize', () => { if (slot && kind === 'outfits' && !big && Math.max(2, Math.min(6, Math.floor((slot.clientWidth || 360) / 230))) !== wall.cols) wall(); });

// ---- the full screen: outfits or hair
let big = null;                                 // {kind, who, slot, tab, q, group, sel, el, run}
const $ = s => big?.el.querySelector(s);
function openBig(o) {
  const el = document.createElement('dialog');
  el.className = `clo clo-big is-${o.kind}`;
  el.setAttribute('aria-label', T(o.kind === 'hair' ? 'Hair' : o.kind === 'code' ? 'Outfit code' : 'Outfits'));
  big = {who: host.who(), sel: {}, tab: 'style', group: 'all', q: '', run: 0, ...o, el, back: document.activeElement};
  el.innerHTML = `<div class="clo-bgw" data-clo-bgw></div><div class="clo-bg" data-clo-bg></div><div data-clo-stage></div><div class="clo-shade"></div>
    <header class="clo-top"><button type="button" class="clo-g clo-c" data-clo="close" aria-label="${TE('Back')}">${ic('back')}</button>
      ${seg('')}
      <button type="button" class="clo-g clo-c" data-clo="turn" aria-label="${TE('Turn around')}">${ic('turn', 20)}</button></header>
    <p class="clo-wait" data-clo-wait role="status" hidden><span></span>${TE('Loading full detail')}</p>
    <div data-clo-ui></div><div class="clo-sheet" data-clo-sheet hidden></div><p class="vh" data-clo-say role="status"></p>`;
  document.body.append(el);
  const bx = box();
  bx.classList.remove('is-lab'); bx.removeAttribute('aria-hidden');
  // the stage's box is moved inside the dialog, which is the page's top layer while it is open
  el.querySelector('[data-clo-stage]').append(bx);
  el.addEventListener('click', press); el.addEventListener('input', typed);
  el.addEventListener('cancel', e => { e.preventDefault(); if (!$('[data-clo-sheet]').hidden) sheet(''); else closeBig(); });
  el.addEventListener('close', closed);
  big.ro = new ResizeObserver(() => { reframe(true); aim(); }); big.ro.observe(el);
  document.documentElement.classList.add('clo-open');
  el.showModal();
  draw(); show();
}
function closeBig() { big?.el.close(); }
function closed() {
  const b = big;
  if (!b) return;
  big = null;
  b.ro.disconnect();
  document.documentElement.classList.remove('clo-open');
  if (room) { room.classList.add('is-lab'); room.setAttribute('aria-hidden', 'true'); document.body.append(room); }
  b.el.remove();
  if (b.after) b.after();
  else if (slot) { sync(slot, host); (slot.querySelector(`[data-slot="${CSS.escape(b.slot || '')}"]`) || slot.querySelector('button'))?.focus({preventScroll: true}); }
  rest();
}
const rowNow = () => host.outfits(big.who)?.rows.find(r => r.slot === big.slot) || null;
const say = s => { const el = $('[data-clo-say]'); if (el) el.textContent = s; };

// the part of the view the person has to themselves
function free() {
  const H = big.el.clientHeight, ui = $('[data-clo-ui]')?.firstElementChild, top = big.kind === 'hair' ? 76 : 96;
  const wide = big.el.clientWidth >= 900;
  if (wide) return {top: big.kind === 'hair' ? 60 : 84, bottom: 48, right: big.kind === 'hair' ? 0 : -big.el.clientWidth * 0.16};      // (the words and the slots stand on the left)
  const h = ui ? H - ui.getBoundingClientRect().top + (big.el.getBoundingClientRect().top) : 0;
  // a short note instead of the hair list: the head stays the size it is with the list
  return {top, bottom: Math.max(big.kind === 'hair' ? H * 0.42 : 0, h - (big.kind === 'hair' ? 0 : 6))};
}
const view = () => ({...stage.VIEW[big.kind === 'hair' ? 'head' : 'body'], ...free(), ...(big.turned ? {az: 156} : {})});
function reframe(instant = false) { if (big && stage) stage.frame(view(), {instant}); }
// the wall's picture stands where the person will be until the 3D view is ready
function aim() {
  const bg = $('[data-clo-bg]');
  if (!bg || !big) return;
  const H = big.el.clientHeight, f = free(), area = Math.max(H * 0.25, H - f.top - f.bottom), ppm = area / 1.86;
  if (big.kind === 'hair') { Object.assign(bg.style, {height: `${H - f.bottom + 30}px`, width: 'calc(100% + 20px)', top: '-8px'}); return; }
  bg.style.height = `${1.5 * ppm}px`; bg.style.width = `${1.5 * ppm * PIC.w / PIC.h}px`;
  bg.style.top = `${f.top + area / 2 - (0.26 + 0.75) * ppm}px`;
}
// u: the picture that stands there meanwhile, and the same one wide and out of focus behind it; none: both go
function behind(u = '') {
  for (const n of ['bg', 'bgw']) { const el = $(`[data-clo-${n}]`); if (!el) continue; if (u) el.style.backgroundImage = `url("${u}")`; el.classList.toggle('is-in', !!u); }
}
async function show() {
  const b = big, n = ++b.run, hair = b.kind === 'hair';
  const wait = v => { const w = $('[data-clo-wait]'); if (w) w.hidden = !v; };
  let ids, dye;
  const p = lookOf(b.who);
  if (hair) { const l = hairOf(b.who, b.sel); ids = [...l.ids, ...host.plain(b.who)]; dye = l.dye;
    // the cut's own picture, soft, until the first 3D view is there
    const H = host.hair(b.who), cut = H && itemOf(H.kinds.style, b.sel.style ?? (H.kinds.style?.pick || H.kinds.style?.now?.id)), bg = $('[data-clo-bg]'), u = portrait(b.who, cut?.model) || faceOf(b.who);
    if (!stage || stage.who !== b.who || !b.shown) { behind(u); bg.classList.add('is-soft'); } }
  else {
    const r = b.kind === 'code' ? (b.fit && {ids: b.fit.ids}) : rowNow();
    ids = [...p.ids, ...(r?.ids.length ? r.ids : host.plain(b.who))]; dye = p.dye;     // an empty slot: plain clothes, the picture is never bare
    const bg = $('[data-clo-bg]'), k = r?.ids.length ? picKey(b.who, r.ids) : '', u = k ? await recall(k) : '';
    if (big !== b || n !== b.run) return;
    if (b.shown !== `${b.who}|${ids?.join()}`) { behind(u); room?.classList.add('is-out'); }
  }
  wait(true);
  const st = await getStage(b.who, hair ? (b.who === 'jason' ? 'headDark' : 'head') : 'body');
  if (big !== b || n !== b.run) return;
  if (!st) { wait(false); say(T('The 3D view couldn’t start in this browser.')); return; }
  if (!hair || st.who !== b.who) room?.classList.add('is-out');
  await st.wear(b.who, ids, dye);
  if (big !== b || n !== b.run) return;
  if (!hair && !b.listed) { b.listed = true; if (!b.sheet && b.kind === 'outfits') drawOutfit(); }     // the 3D list is in: names in order, pictures on the rail
  const on = await st.dressed(30000);
  if (big !== b || n !== b.run) return;
  reframe(true);
  if (on) { room?.classList.remove('is-out'); behind(); b.shown = `${b.who}|${ids.join()}`; }
  await st.ready(45000);
  if (big !== b || n !== b.run) return;
  wait(false);
  // an outfit not on the wall yet gets its picture later, when the screen is closed
}

function draw() {
  for (const x of big.el.querySelectorAll('[data-clo="who"]')) x.setAttribute('aria-pressed', String(x.dataset.who === big.who));
  if (big.kind === 'hair') drawHair(); else if (big.kind === 'code') drawCode(); else drawOutfit();
  aim();
}
function drawOutfit() {
  const b = big, D = host.outfits(b.who), ui = $('[data-clo-ui]');
  if (!D) { closeBig(); return; }
  if (!D.rows.some(r => r.slot === b.slot)) b.slot = (filled(D.rows)[0] || D.rows[0])?.slot;
  const r = rowNow(), has = !!r.ids.length, old = ui.querySelector('.clo-rail')?.scrollLeft;
  const rail = D.rows.filter(x => x.ids.length || x.open).map(x => `<button type="button" class="clo-t${x.ids.length ? '' : ' is-empty'}" data-clo="slot" data-slot="${E(x.slot)}" aria-pressed="${x.slot === b.slot}" aria-label="${E(x.ids.length ? `${x.number}: ${x.title}` : `${x.number}: ${T('Empty')}`)}">
      ${x.ids.length ? `${x.pics || ''}${pic(picKey(b.who, x.ids))}` : ic('plus', 20)}<b data-no-i18n>${x.number}</b></button>`).join('');
  const main = !has ? (r.can && D.choices().length ? `<button type="button" class="clo-btn is-main" data-clo="sheet" data-sheet="swap">${ic('plus', 20)}<span>${TE('Choose an outfit')}</span></button>` : '')
    : r.worn ? `<p class="clo-note">${TE(host.wornText(b.who))}</p>`
    : r.status && r.undo ? `<button type="button" class="clo-btn is-main" data-clo="set" data-v="${E(r.undo)}">${ic('undo', 20)}<span>${TE('Undo this change')}</span></button>`
    : r.edit ? `<button type="button" class="clo-btn is-main" data-clo="edit">${ic('edit', 20)}<span>${TE('Edit outfit')}</span></button>` : '';
  const round = (id, name, on) => on ? `<button type="button" class="clo-g clo-c is-act" data-clo="sheet" data-sheet="${id}" aria-label="${TE(name)}">${ic(id === 'swap' ? 'swap' : id, 20)}</button>` : '';
  ui.innerHTML = `<div class="clo-ui"><div class="clo-info"><p class="clo-k">${TE('Outfit {0}', r.number)}${r.status ? ` <span class="clo-flag">${TE(r.status)}</span>` : ''}</p>
      <h2>${has ? E(r.title) : TE('Empty slot')}</h2><p class="clo-pcs">${has ? E(r.pieces.join(', ')) : TE('Put a ready-made or story outfit here.')}</p></div>
    <div class="clo-rail" data-clo-rail>${rail}</div>
    <div class="clo-acts">${main}${has ? round('swap', 'Replace with another outfit', r.can) + round('share', 'Share', r.share) + round('trash', 'Empty this slot', r.canEmpty) : ''}</div></div>`;
  const R = ui.querySelector('[data-clo-rail]'), t = R.querySelector('[aria-pressed="true"]');
  if (old != null) R.scrollLeft = old;
  if (t) R.scrollTo({left: t.offsetLeft - (R.clientWidth - t.offsetWidth) / 2, behavior: old == null || reduced() ? 'auto' : 'smooth'});
  for (const x of filled(D.rows)) recall(picKey(b.who, x.ids)).then(() => paint(picKey(b.who, x.ids)));
}

// ---- the glass sheet over the outfit: replace, share, empty
function sheet(id) {
  const s = $('[data-clo-sheet]'), r = big.kind === 'outfits' ? rowNow() : null;
  if (!s) return;
  big.sheet = id;
  if (!id) { s.hidden = true; s.innerHTML = ''; return; }
  const head = (h, p = '') => `<div class="clo-sh-h"><h3>${TE(h)}</h3><button type="button" class="clo-x" data-clo="unsheet">${TE('Close')}</button></div>${p ? `<p class="clo-sh-p">${TE(p)}</p>` : ''}`;
  if (id === 'swap') s.innerHTML = `${head(r.ids.length ? 'Replace with' : 'Choose an outfit', 'It goes in when you save.')}<label class="clo-find">${ic('find', 18)}<input type="search" data-clo-q placeholder="${TE('Search outfits')}" aria-label="${TE('Search outfits')}" autocomplete="off"></label><div class="clo-list" data-clo-list>${choices('')}</div>`;
  else if (id === 'share') s.innerHTML = `${head('Share this outfit')}<div class="clo-rows"><button type="button" data-clo="share" data-v="copy">${ic('copy', 20)}<span>${TE('Copy code')}</span></button><button type="button" data-clo="share" data-v="file">${ic('down', 20)}<span>${TE('Download file')}</span></button></div>`;
  else if (id === 'trash') s.innerHTML = `${head('Empty this slot?', 'The outfit leaves the slot when you save. The clothes stay in the wardrobe.')}<div class="clo-acts"><button type="button" class="clo-btn is-main is-warn" data-clo="set" data-v="remove">${ic('trash', 20)}<span>${TE('Empty it')}</span></button></div>`;
  else if (id === 'exp') s.innerHTML = `${head('Not tested on a PS5 yet', 'Hair and beard changes are experimental. Keep a backup of your save, and visit a barber in the game once to check.')}<div class="clo-acts"><button type="button" class="clo-btn is-main" data-clo="exp">${ic('check', 20)}<span>${TE('Turn on and use it')}</span></button></div>`;
  s.hidden = false;
  s.tabIndex = -1; s.focus({preventScroll: true});
}
function choices(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = host.outfits(big.who).choices().filter(c => words.every(w => c.find.includes(w)));
  return list.length ? list.slice(0, 80).map(c => `<button type="button" class="clo-row" data-clo="set" data-v="replace:${E(c.id)}">${c.pics || ''}<span><b>${E(c.title)}</b><small>${E(c.pieces)}</small></span></button>`).join('') : `<p class="clo-sh-p">${TE('No outfits match.')}</p>`;
}

// ---- hair
const TABS = {style: 'Cut', colour: 'Colour', beard: 'Beard', beardColour: 'Beard colour', brows: 'Brows', lashes: 'Lashes'};
const GROUPS = [['all', 'All', null], ['short', 'Short', /buzz|crew|caesar|pixie|fade|flat top|short|quiff|faux hawk|mohawk|undercut|chop/i], ['long', 'Long', /long|flow|mullet|waves|wavy|lob|straight|slick back|rock star/i],
  ['up', 'Tied up', /bun|knot|ponytail|updo|pinned/i], ['braids', 'Braids', /braid|cornrow|plait/i], ['colour', 'Coloured', null], ['story', 'Story', null]];
function drawHair() {
  const b = big, H = host.hair(b.who), ui = $('[data-clo-ui]');
  if (!H) {                                     // this save's hair can't be changed: why, and the way to the other one
    ui.innerHTML = `<div class="clo-hair is-why"><div class="clo-sh-h"><h3>${TE('Can’t change this hair')}</h3></div><p class="clo-sh-p">${TE(host.hairWhy(b.who))}</p></div>`;
    return;
  }
  if (!H.kinds[b.tab]) b.tab = 'style';
  const K = H.kinds[b.tab], sel = b.sel[b.tab] ?? (K.pick || K.now?.id || ''), colour = b.tab === 'colour' || b.tab === 'beardColour';
  const words = b.q.toLowerCase().split(/\s+/).filter(Boolean), g = GROUPS.find(x => x[0] === b.group) || GROUPS[0];
  const inG = x => b.tab !== 'style' || g[0] === 'all' || (g[0] === 'story' ? x.source !== 'barber' : g[0] === 'colour' ? !!PICS.dye[x.model] || PICS.pattern.includes(x.model) : g[2].test(x.name));
  let list = K.list.filter(x => inG(x) && words.every(w => x.name.toLowerCase().includes(w)));
  const mine = K.list.find(x => x.id === (K.now?.id || ''));
  if (mine && !words.length && g[0] === 'all') list = [mine, ...list.filter(x => x !== mine)];
  if (b.tab === 'style' && !words.length) { const flat = x => x.flat && !lentTo(b.who, x.model); list = [...list.filter(x => !flat(x)), ...list.filter(flat)]; }     // the ones with no 3D model last
  const tile = x => `<button type="button" class="clo-h" data-clo="pick" data-id="${E(x.id)}" aria-pressed="${x.id === sel}">${portrait(b.who, x.model) ? `<img src="${E(portrait(b.who, x.model))}" alt="" width="168" height="210" loading="lazy" decoding="async">` : `<i>${ic('cut', 24)}</i>`}<b>${E(x.name)}</b>${mine === x ? `<small>${TE('Now')}</small>` : ''}</button>`;
  const dot = x => `<button type="button" class="clo-col" data-clo="pick" data-id="${E(x.id)}" aria-pressed="${x.id === sel}"><i style="background:${x.sw?.[1] ? `linear-gradient(135deg,${x.sw[0]} 50%,${x.sw[1]} 50%)` : x.sw?.[0] || '#555'}"></i><b>${E(x.name)}</b>${mine === x ? `<small>${TE('Now')}</small>` : ''}</button>`;
  const picks = Object.entries(b.sel).filter(([k, id]) => H.kinds[k] && id !== (H.kinds[k].pick || H.kinds[k].now?.id || ''));
  const one = picks.length === 1 ? H.kinds[picks[0][0]].list.find(x => x.id === picks[0][1]) : null;
  const staged = Object.values(H.kinds).some(k => k.pick);
  const go = picks.length ? `<button type="button" class="clo-btn is-main" data-clo="use">${ic('check', 20)}<span>${one ? TE('Use {0}', one.name) : TE('Use this look')}</span></button>`
    : staged ? `<button type="button" class="clo-btn is-main is-soft" data-clo="keep">${ic('undo', 20)}<span>${TE('Undo the hair changes')}</span></button>` : '';
  const onNow = b.tab === 'style' && b.sel.style ? itemOf(H.kinds.style, b.sel.style) : null, why = lentTo(b.who, onNow?.model) ? 'There’s no 3D model of this one yet. The picture shows one like it.' : onNow?.flat ? 'There’s no 3D model of this one yet, so the picture can’t show it.' : PICS.pattern.includes(onNow?.model) ? 'This cut’s pattern shows in the game, not here.' : '';
  const note = why ? `<p class="clo-pat">${TE(why)}</p>` : '';
  const at = ui.querySelector('.clo-gr')?.scrollTop || 0, same = ui.dataset.at === `${b.who}|${b.tab}|${b.group}|${b.q}`;
  const focus = ui.contains(document.activeElement) && document.activeElement.matches('[data-clo-hq]') ? document.activeElement.selectionStart : null;
  ui.dataset.at = `${b.who}|${b.tab}|${b.group}|${b.q}`;
  ui.innerHTML = `<div class="clo-hair"><div class="clo-tabs" role="tablist">${Object.keys(H.kinds).map(k => `<button type="button" role="tab" data-clo="tab" data-tab="${k}" aria-selected="${k === b.tab}">${TE(TABS[k])}</button>`).join('')}</div>
    ${b.tab === 'style' ? `<div class="clo-chips"><button type="button" class="is-ic" data-clo="find" aria-label="${TE('Search hairstyles')}" aria-expanded="${!!b.finding}">${ic('find', 17)}</button>${b.finding ? `<input type="search" data-clo-hq value="${E(b.q)}" placeholder="${TE('Search hairstyles')}" aria-label="${TE('Search hairstyles')}" autocomplete="off">` : GROUPS.map(([k, n]) => `<button type="button" data-clo="group" data-g="${k}" aria-pressed="${k === b.group}">${TE(n)}</button>`).join('')}</div>` : ''}
    <div class="clo-gr${colour ? ' is-col' : ''}${go ? ' has-go' : ''}">${K.block ? `<p class="clo-sh-p">${TE(K.block)}</p>` : list.length ? list.map(colour ? dot : tile).join('') : `<p class="clo-sh-p">${TE('Nothing matches that search.')}</p>`}</div>
    ${note}
    ${go ? `<div class="clo-acts">${go}</div>` : ''}</div>`;
  if (same) ui.querySelector('.clo-gr').scrollTop = at;
  const q = ui.querySelector('[data-clo-hq]');
  if (q && focus != null) { q.focus(); q.setSelectionRange(focus, focus); }
}
function useHair() {
  const H = host.hair(big.who);
  if (!H.on) { sheet('exp'); return; }
  for (const [k, id] of Object.entries(big.sel)) if (H.kinds[k]) host.pickHair(big.who, k, id === H.kinds[k].now?.id ? '' : id);
  big.sel = {};
  host.redraw(); draw(); say(T('It goes on when you save.')); host.toast(T('It goes on when you save.'), 'ok');
}

// ---- an outfit code: read, shown in 3D, and put on in one press (closetHost's readCode, wearCheck, wearSet)
const openCode = () => { openBig({kind: 'code', start: true}); };
// the outfit put on for the next save, when there is one
function codeStart() { const kits = host.wearGet(big.who); big.fit = kits ? {ids: kits.map(k => k[0]), kits, on: true} : null; big.text = ''; big.err = ''; }
const WHY = {no_data: 'The game’s drawing data for it isn’t known, so it would be invisible.', no_room: 'There’s no room for more rare pieces.', not_compatible: 'It’s made for the other character.',
  hides_outfit: 'It hides the rest of the outfit.', garment_dropped: 'The game takes it off again.', not_shown: 'The game doesn’t show it.', look_piece: 'It’s part of a face or body, not clothes.', bad_state: 'It can’t be worn that way.', same_place: 'Another piece already goes there.'};
const NOT_ON = {looks_layout: 'This save’s clothes can’t be read, so nothing can be put on.', equip_layout: 'This save’s clothes can’t be read, so nothing can be put on.', nothing_to_wear: 'None of these pieces can go on.'};
async function readCode() {
  const b = big, text = (b.text || '').trim(), n = b.read = (b.read || 0) + 1;
  if (!text) { b.err = host.codeError('share_empty'); drawCode(); return; }
  b.busy = true; b.err = ''; drawCode();
  const o = await host.readCode(text);
  if (big !== b || b.read !== n) return;
  b.busy = false;
  if (o.error) { b.err = host.codeError(o.error); drawCode(); return; }
  if (o.character !== b.who) { b.who = o.character; host.setWho(b.who); }
  await check(o.kits);
}
async function check(kits) {
  const b = big, n = b.read;
  b.busy = true; drawCode();
  const [r, names] = await Promise.all([host.wearCheck(b.who, kits), host.names(kits.map(k => k[0]))]);
  if (big !== b || b.read !== n) return;
  b.busy = false;
  if (r.error) { b.err = T(NOT_ON[r.error] || 'This outfit can’t be put on in this save.'); draw(); return; }
  const left = new Map(r.left || []), on = kits.filter(k => !left.has(k[0]));
  if (!on.length) { b.err = T(NOT_ON.nothing_to_wear); draw(); return; }
  b.fit = {kits: on, ids: on.map(k => k[0]), names, left: [...left], rare: r.drawn.length, room: r.room, saved: r.saved, on: !!b.fit?.on};
  draw(); show();
  say(`${TT('{0} pieces ready.', on.length)} ${left.size ? TT('{0} left out.', left.size) : ''}`);
}
const TT = (s, ...a) => String(T(s)).replace(/\{(\d+)\}/g, (m, i) => a[i] ?? m);
function wearCode() {
  if (!host.wearSet(big.who, big.fit.kits)) return;
  big.fit.on = true;
  drawCode(); aim(); reframe(); say(T('Ready. It goes on when you save.')); host.toast(T('Ready. It goes on when you save.'), 'ok');
}
function drawCode() {
  const b = big, f = b.fit, ui = $('[data-clo-ui]'), who = b.who === 'jason' ? 'Jason' : 'Lucia';
  if (b.start) { b.start = false; codeStart(); if (b.fit) { check(b.fit.kits); return; } }
  if (!f) {
    const old = ui.querySelector('[data-clo-code]'), had = old && document.activeElement === old;
    ui.innerHTML = `<div class="clo-ui is-paste"><div class="clo-info"><h2>${TE('Paste an outfit code')}</h2><p class="clo-pcs">${TE('The whole outfit goes on at once, rare clothes too.')}</p></div>
      <div class="clo-in"><textarea data-clo-code rows="2" placeholder="SG2-L-…" aria-label="${TE('Outfit code')}" autocomplete="off" autocapitalize="characters" spellcheck="false"${b.busy ? ' readonly' : ''}>${E(b.text || '')}</textarea></div>
      ${b.err ? `<p class="clo-err" role="alert">${E(b.err)}</p>` : ''}
      <div class="clo-acts"><button type="button" class="clo-btn is-main" data-clo="read"${b.busy ? ' disabled' : ''}>${ic('check', 20)}<span>${TE(b.busy ? 'Reading the code' : 'Show this outfit')}</span></button></div></div>`;
    if (had) { const t = ui.querySelector('[data-clo-code]'); t.focus({preventScroll: true}); t.setSelectionRange(t.value.length, t.value.length); }
    return;
  }
  const nm = id => f.names?.[id] || T('Unnamed piece');
  const left = f.left?.length ? `<details class="clo-left"><summary>${f.left.length === 1 ? TE('1 piece was left out') : TE('{0} pieces were left out', f.left.length)}</summary><ul>${f.left.map(([id, why]) => `<li><b>${E(nm(id))}</b> ${TE(WHY[why] || 'It can’t go on.')}</li>`).join('')}</ul></details>` : '';
  const how = f.on ? `<div class="clo-how"><b>${TE('To see it in the game')}</b><ol><li>${TE('Save, then load any other save first.')}</li><li>${TE('Now load this save from the list. Don’t press Continue.')}</li><li>${TE('Something missing? Do both steps once more.')}</li><li>${TE('Happy with it? Save it as an outfit at your wardrobe.')}</li></ol></div>`
    : f.rare ? `<p class="clo-sh-p is-flat">${f.rare === 1 ? TE('1 rare piece no shop sells. Its drawing data goes into the save with it.') : TE('{0} rare pieces no shop sells. Their drawing data goes into the save with them.', f.rare)} ${TE('Not every rare piece has been tried in the game.')}</p>` : '';
  ui.innerHTML = `<div class="clo-ui is-fit"><div class="clo-info"><p class="clo-k">${TE('{0} pieces', f.ids.length)}${f.on ? ` <span class="clo-flag">${TE('New when you save')}</span>` : ''}</p><h2>${E(nm(f.ids[0]))}</h2>
      <p class="clo-pcs">${E(f.ids.slice(1).map(nm).join(', '))}</p></div>
    <div class="clo-more">${how}${left}</div>
    <div class="clo-acts">${f.on ? `<button type="button" class="clo-btn is-main is-soft" data-clo="unwear">${ic('undo', 20)}<span>${TE('Take it back')}</span></button>` : `<button type="button" class="clo-btn is-main" data-clo="wear">${ic('check', 20)}<span>${TE('Put it on {0}', who)}</span></button>`}
      <button type="button" class="clo-g clo-c is-act" data-clo="another" aria-label="${TE('Paste another code')}">${ic('paste', 20)}</button></div></div>`;
}

// ---- presses
function press(e) {
  const x = e.target.closest?.('[data-clo]');
  if (!x || !big) return;
  const a = x.dataset.clo, b = big;
  if (a === 'close') closeBig();
  else if (a === 'who') {
    if (b.who === x.dataset.who) return;
    b.who = x.dataset.who; b.sel = {}; b.slot = ''; b.turned = false; sheet(''); host.setWho(b.who); if (b.kind === 'code') codeStart(); draw(); show();
  } else if (a === 'turn') { b.turned = !b.turned; reframe(); }
  else if (a === 'slot') { if (b.slot === x.dataset.slot) return; b.slot = x.dataset.slot; b.turned = false; sheet(''); draw(); show(); big.el.querySelector('.clo-t[aria-pressed="true"]')?.focus({preventScroll: true}); }
  else if (a === 'sheet') sheet(x.dataset.sheet);
  else if (a === 'unsheet') sheet('');
  else if (a === 'set') { host.setSlot(b.who, b.slot, x.dataset.v); sheet(''); draw(); show(); say(T('Changed. It goes in when you save.')); }
  else if (a === 'share') { host.share(x.dataset.v, b.who, b.slot); sheet(''); }
  else if (a === 'edit') { const {who, slot: sl} = b; b.after = () => host.edit(who, sl); closeBig(); }
  else if (a === 'tab') { b.tab = x.dataset.tab; b.q = ''; b.finding = false; drawHair(); $('[data-clo="tab"][aria-selected="true"]')?.focus({preventScroll: true}); }
  else if (a === 'group') { b.group = x.dataset.g; drawHair(); $('[data-clo="group"][aria-pressed="true"]')?.focus({preventScroll: true}); }
  else if (a === 'find') { b.finding = !b.finding; b.q = ''; drawHair(); $('[data-clo-hq]')?.focus(); }
  else if (a === 'pick') { b.sel[b.tab] = x.dataset.id; drawHair(); show(); $(`[data-clo="pick"][data-id="${CSS.escape(x.dataset.id)}"]`)?.focus({preventScroll: true}); }
  else if (a === 'read') readCode();
  else if (a === 'another') { b.fit = null; b.text = ''; b.err = ''; draw(); show(); $('[data-clo-code]')?.focus(); }
  else if (a === 'wear') wearCode();
  else if (a === 'unwear') { host.wearSet(b.who, null); b.fit = null; b.text = ''; draw(); show(); say(T('Taken back. Nothing changes when you save.')); }
  else if (a === 'use') useHair();
  else if (a === 'exp') { host.expOn(); sheet(''); useHair(); }
  else if (a === 'keep') { for (const k of Object.keys(host.hair(b.who).kinds)) host.pickHair(b.who, k, ''); b.sel = {}; host.redraw(); draw(); show(); }
}
function typed(e) {
  if (e.target.matches('[data-clo-q]')) $('[data-clo-list]').innerHTML = choices(e.target.value);
  else if (e.target.matches('[data-clo-code]')) { const was = big.text || ''; big.text = e.target.value; if (big.err) { big.err = ''; $('.clo-err')?.remove(); } if (big.text.length - was.length > 12) readCode(); }
  else if (e.target.matches('[data-clo-hq]')) { big.q = e.target.value; drawHair(); }
}

// ---- the page's side
function hairCard() {
  const who = host.who(), H = host.hair(who);
  if (!H) { slot.innerHTML = ''; return; }
  const S = H.kinds.style, id = S.pick || S.now?.id, cur = S.list.find(x => x.id === id);
  const line = Object.entries(H.kinds).map(([k, v]) => { const x = v.list.find(y => y.id === (v.pick || v.now?.id)), n = x?.name || v.now?.name; return `<button type="button" class="clo-hrow" data-clo-hair="${k}"><span>${TE(TABS[k])}</span><b>${n ? E(n) : TE('As in the story')}</b>${v.pick ? `<span class="clo-flag">${TE('When you save')}</span>` : ''}</button>`; }).join('');
  const ids = host.plain(who), key = 'hair|' + picKey(who, ids);
  const face = portrait(who, cur?.model) || faceOf(who);
  slot.innerHTML = `<div class="clo clo-hcard"><div class="clo-hd"><h3>${TE('Hair')}</h3>${seg(who)}</div><button type="button" class="clo-hero" data-clo-hair="style"><img src="${E(face)}" alt="" width="336" height="420">${pic(key)}<span class="clo-fade"></span><span class="clo-hcap"><b>${E(cur?.name || S.now?.name || '')}</b><span class="clo-btn is-main">${TE('Change it')}</span></span></button><div class="clo-hrows">${line}</div></div>`;
  want([{who, ids, key, head: true}]);
  recall(key).then(() => paint(key));
}
document.addEventListener('click', e => {
  if (!slot || big) return;
  const w = e.target.closest?.('[data-clo="who"]');
  if (w && slot.contains(w)) { if (w.dataset.who !== host.who()) { host.setWho(w.dataset.who); slot?.querySelector('[data-clo="who"][aria-pressed="true"]')?.focus({preventScroll: true}); } return; }
  if (slot.contains(e.target.closest?.('[data-clo="code"]'))) { openCode(); return; }
  const c = e.target.closest?.('[data-clo="open"]'), h = e.target.closest?.('[data-clo-hair]');
  if (c && slot.contains(c)) openBig({kind: 'outfits', slot: c.dataset.slot});
  else if (h && slot.contains(h)) openBig({kind: 'hair', tab: h.dataset.cloHair});
});
// the wall's picture of these clothes on who as they look now, if this browser has it ('' if not): the Outfit editor's Looks
export async function pictureOf(who, ids, bridge) {
  host ||= bridge;
  if (!PICS.lucia.length) await load();
  return host && ids.length ? recall(picKey(who, ids)) : '';
}
// the hair, beard, brows and lashes who will have, for a stage of another page (extras-touch.js): {ids, dye, lent}; and a cut's picture
export async function headOf(who, bridge) {
  if (!PICS.lucia.length) await load();
  const was = host; host = bridge;
  try { return {...hairOf(who), lent: PICS.lent}; } finally { host = was || bridge; }
}
export const pictureFor = portrait;
// after every drawing of the page: el the placeholder in it (null: not on this page)
export function sync(el, bridge) {
  host = bridge || host;
  const was = kind;
  slot = el || null; kind = el?.dataset.closet || '';
  if (big) return;                              // the open screen drew itself; the page behind is drawn on closing
  if (!slot) { queue = []; if (was) rest(1500); return; }
  if (kind === 'outfits') wall(); else hairCard();
}
