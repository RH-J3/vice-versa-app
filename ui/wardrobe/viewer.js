// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// The new Wardrobe's 3D stage (lane A; ui/wardrobe/CONTRACT.md, "viewer.js"): Lucia or Jason in 3D wearing the draft.
// It drives ui/viewer3d.js's Viewer, which it gets from host.viewerModule() (the page's one copy, with its guard and
// game rooms set), never by importing it itself, plus its own private parts, each imported on first use:
//   avatar-stream.js  tiers, the HD order, the fetch queue, the byte-bounded cache, the frame slicer
//   viewer-hair.js    strand hair as shaded, width-true ribbons with coverage and a strand highlight
//   viewer-look.js    normal map convention, skin light, seam normals, cross-fades and rim glow, texture uploads
//   viewer-camera.js  presets from the body's bones, eased orbit moves
//   viewer-npc.js     the NPC a character is dressed as (host.npcLook): that look's own body, head and hair (1.61.0)
//   viewer-idle.js    the idle animation: breathing, a weight shift, the head and arms moving a little (1.62.0)
//
// LOADING. Every piece shows its web file first. With quality 'hd' (High) each worn piece then fetches its HD file
// (HD+ where the assets have it, else hd) two at a time in the order base, garments by size, face hair, scalp hair, and
// fades into place over its web copy (a screen-space dissolve, no pop, the camera untouched). A piece taken off stops
// its fetches. Files are parsed in slices across frames (the page's CSP allows no workers and no WASM), their
// pictures go to the graphics card a few a frame, and the parsed models are kept in a cache bounded by bytes for the
// next time a piece goes back on. The view draws only when something changed (0 frames a second when idle).
// CAMERA. Presets (CAMERAS, keys 1 to 7) from the body's bones, eased along the orbit (instant with reduced motion),
// damped drag, wheel and pinch, keyboard turning; a click on a garment picks it (viewer:pick), a double click frames it.
// IDLE (1.62.0, wardroberedo). Over the standing pose the character breathes and sways a little (viewer-idle.js), drawn
// at a gentle frame rate (IDLE.fps) and only while the view is on the screen and the tab is shown. The motion stops
// while the camera moves (it carries on a moment after), goes back to the still pose for a photo, a picture
// (renderTo, holdPose) and Arms out, and is off with prefers-reduced-motion or the camera bar's "Idle animation" switch
// (ctx.prefs 'idle', on by default). While it plays the still picture waits; once it stops the still picture is drawn.
// LOST CONTEXT. The page's rule: Simple from then on, the view made again, never a page reload.
export const NAME = 'viewer';
export const LANE = 'A';
// camera presets, in the order of the keys 1 to 7
export const CAMERAS = Object.freeze(['full', 'upper', 'face', 'hands', 'feet', 'back', 'three-quarter']);
// the browse category whose pieces each preset frames (auto-framing; the rest keep the camera where it is)
export const AUTO_FRAME = Object.freeze({shoes: 'feet', hats: 'face', glasses: 'face', jewellery: 'upper', tops: 'upper', bottoms: 'full', full: 'full', hair: 'face'});

const CAM_LABEL = {full: 'Full body', upper: 'Upper body', face: 'Face', hands: 'Hands', feet: 'Feet', back: 'Back', 'three-quarter': 'Three-quarter'};
const HEX8 = /^[0-9a-f]{8}$/;
const FADE_MS = 380;
const ACCENT = [0.22, 0.42, 1];                 // the selected piece's rim (the page's accent, as viewer3d.js HIGHLIGHT)
const PREVIEW_RIM = [0.55, 0.5, 0.25];          // a previewed piece's rim, warmer, so it never reads as worn
// the big pieces first, so the outfit's shape is there before the small things
const PART_ORDER = ['full', 'outer', 'top', 'bottom', 'feet', 'hair', 'hat', 'mask', 'glasses', 'neck', 'gloves', 'watch', 'bracelet', 'accessory'];
const abortErr = () => { try { return new DOMException('aborted', 'AbortError'); } catch { return Object.assign(new Error('aborted'), {name: 'AbortError'}); } };
const isAbort = e => e?.name === 'AbortError';
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// how long pieces may load before the stage shows its small spinner (a quick change never flashes one)
export const BUSY_DELAY = 300;
// pieces fetched ahead (bytes only, into viewer3d.js's byte cache) for the tiles Browse shows, at most this many at once
export const PREFETCH_MAX = 8;

// 1.60.0 (wdxnext): what a dress() does, worked out from what is drawn, what is loading and what is wanted (pure, so
// tests/test_wardrobe3d_viewer.py checks it): the hidden flags to change, the loads to stop, the pieces to take off when
// the new ones are drawn, the pieces to load and the loads to wait for. drawn: [{id, hidden}], loading: [id], want:
// [{id, hidden}], m3d: id -> whether it has a 3D file
export function dressPlan(drawn, loading, want, m3d = () => true) {
  const wantIds = new Set(want.map(p => p.id)), drawnIds = new Set(drawn.map(d => d.id)), load = new Set(loading);
  return {
    hide: drawn.filter(d => wantIds.has(d.id) && !!want.find(p => p.id === d.id).hidden !== !!d.hidden).map(d => [d.id, !!want.find(p => p.id === d.id).hidden]),
    stop: loading.filter(id => !wantIds.has(id)),
    gone: drawn.filter(d => !wantIds.has(d.id)).map(d => d.id),
    add: want.filter(p => !drawnIds.has(p.id) && !load.has(p.id) && m3d(p.id)).map(p => p.id),
    wait: want.filter(p => load.has(p.id)).map(p => p.id),
  };
}
// the pieces a take-off may still remove: an older dress() takes off only what nobody wants now (a fast undo, or a
// piece put back on while another loaded, stays on: the stale take-off bug of 1.59)
export function stillGone(gone, want) {
  const w = new Set(want.map(p => p.id));
  return gone.filter(id => !w.has(id));
}

export function create(ctx = {}) {
  const bus = ctx.bus, store = ctx.store, host = ctx.host || {};
  const t = (s, ...a) => (ctx.t ? ctx.t(s, ...a) : String(s).replace(/\{(\d+)\}/g, (m, i) => a[i] ?? m));
  const emit = (n, d) => bus?.emit(n, d);
  const offs = [];
  const q = () => { try { return new URL(import.meta.url).search; } catch { return ''; } };
  // private parts and the page's viewer module, loaded once
  let M = null;                                  // {V, THREE, S, H, L, C}
  let el = null, dom = {};                       // the stage region and its elements
  let view = null, hairShared = null, hairLod = null, cache = null, queue = null, slicer = null;
  let live = null;                               // EXTRAS: the soft lamps, real skin and fabric, and the picture made of many frames (viewer-live.js)
  let who = '', shape = '', quality = 'web', framed = false, built = 0, stage = null, disposed = false;
  let C = null;                                  // the character's manifest entry
  const slots = new Map();                       // slot key -> {id, key (cache), tier, uniforms, hidden, item, part, src}
  let base = null, baseHair = [];                // {key, tier, uniforms, meshes}; [{slot, key, tier, uniforms}]
  let asked = [], want = [];                     // the pieces dress() was last asked for: [{id, hidden}], and those with what is missing filled in
  let dressJob = 0, dressCtl = null;
  // (1.61.0) a character's model being made (setCharacter's own count): a dress() meanwhile only keeps the list, so it
  // neither aborts the new model nor dresses the old one (switching to Jason kept Lucia's body when the builder dressed
  // him while his model loaded)
  let charJob = 0, charBusy = 0, swapping = false;   // swapping: whoever stood there stays until the next one is ready
  const hd = {done: 0, total: 0};
  let lit = null, pv = null;                     // highlighted id; the preview: {id, timer, ctl, key, hidden: [ids]}
  const cam = {preset: 'three-quarter', tween: null, side: 'R', turntable: false, active: false, keys: new Set()};
  const fades = new Set();
  const perf = {draws: [], bytes: 0, bytesDirty: true};
  let waitModels = null, lostNote = '', progress = {loaded: 0, total: 0};
  let paused = false;                            // Quick mode (1.60.0): no 3D view; dress() only keeps what is wanted
  let busyTimer = 0, prefetchCtl = null;
  // the pose: the game's own idle (STANCES, heels when a heeled shoe is worn) or, picked, the bind pose (arms out, to
  // see sleeves and sides); the feet stand on the floor after every change of pose or shoes
  let armsOut = ctx.prefs?.get?.('armsOut', false) === true;
  const stance = {key: null, feet: '', floor: null};
  // the idle animation (viewer-idle.js): rig over the body, its clock (seconds, stopped while the camera moves), how much
  // of the motion shows (amp, 0..1), the last idle frame drawn, holds (a photo, a picture: the still pose meanwhile),
  // whether the stage is on the screen and the tab shown, and the standing pose (stance.ver) the rig was bound on
  // pick: the switch as this browser left it (ctx.prefs 'idle'), null when never set: then on, except with a software
  // graphics driver (as the still picture). cost: the idle frames' drawing time (ms, averaged), which slows the frame
  // rate where drawing is slow (at most a quarter of the time goes to idle frames). 'idleFps' (a number, for tests and
  // slow machines) fixes the frame rate instead
  const idle = {pick: typeof ctx.prefs?.get?.('idle', null) === 'boolean' ? ctx.prefs.get('idle', null) : null, rig: null, clock: 0, amp: 0, prev: 0, drawn: 0, quietAt: 0, holds: 0,
    seen: true, shown: true, ver: -1, rebind: true, roots: [], active: false, fps: 30, change: -1, cost: 0, at: 0,
    fixed: Number(ctx.prefs?.get?.('idleFps', 0)) || 0, get on() { return this.pick ?? !view?.software; }};
  // prefers-reduced-motion, read once (the idle animation asks every frame)
  const rmq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const calm = () => !!rmq?.matches;

  // ---- the parts
  async function parts() {
    if (M) return M;
    const v = q();
    const [V, S, H, L, Cm, St, Sl, N, I, D, Tt, Lv, La, Fi, Cl, Co, Ft, Br, Mu, Hs, Bd, Wr, Gr, Of] = await Promise.all([host.viewerModule(), import(`./avatar-stream.js${v}`), import(`./viewer-hair.js${v}`),
      import(`./viewer-look.js${v}`), import(`./viewer-camera.js${v}`), import(`./viewer-stances.js${v}`), import(`./viewer-still.js${v}`),
      import(`./viewer-npc.js${v}`), import(`./viewer-idle.js${v}`), import(`./viewer-dress.js${v}`), import(`./viewer-tattoo.js${v}`),
      import(`./viewer-live.js${v}`), import(`./viewer-lamps.js${v}`), import(`./viewer-film.js${v}`), import(`./viewer-cloth.js${v}`), import(`./viewer-coat.js${v}`), import(`./viewer-fit.js${v}`), import(`./viewer-brow.js${v}`), import(`./viewer-muscle.js${v}`), import(`./viewer-style.js${v}`), import(`./viewer-body.js${v}`), import(`./worn-wrap.js${v}`), import(`./viewer-groom.js${v}`), import(`./off-page.js${v}`)]);         // EXTRAS (viewer-live.js)
    const THREE = await import('three');
    away = Of.createOffPage();
    M = {V, THREE, S, H, L, C: Cm, St, Sl, N, I, D, Tt, Lv, La, Fi, Cl, Co, Ft, Br, Mu, Hs, Bd, Wr, Gr, recut: () => import(`./viewer-recut.js${v}`), face: () => import(`./viewer-face.js${v}`)};
    return M;
  }
  let away = null;                               // EXTRAS (off-page.js): long work goes beside the page
  const chars = () => host.models3d?.()?.manifest || null;
  const charOf = w => (chars()?.web3d !== false && chars()?.chars?.[w]) || null;
  // HD+ is High with the shell's 'hdplus' choice (CONTRACT.md 15), read only when the manifest's tier format is known
  let hdPlus = ctx.prefs?.get?.('hdplus', true) === true;   // EXTRAS: the full models are the default wherever High is
  const hdplus = () => !!(hdPlus && M?.S.hdplusOk(chars()));
  // the body's own layers (upper and legs) under each kind of garment
  const BODY_UNDER = {top: ['b4d9d470'], bottom: ['e0622b84'], full: ['b4d9d470', 'e0622b84']}, OTHER_CUT = 0.035;
  // the game's masks of a piece. A corset's are made for the shirt under it: on bare skin they cut into the chest over its
  // rim, so its masks don't count for the body (what lies under it is found by coverAll)
  const CORSET = 'f272ee21';                     // the layer the corsets are on
  const hidesOf = m => { const h = m.hides || []; return m.layer === CORSET && C?.layers ? h.filter(x => !Object.values(C.layers).includes(x?.[0])) : h; };
  // EXTRAS: the list's own file for Lucia's cat-eye lashes holds a bush of hair that stands over her head: her open ones stand in
  const STAND_IN = {da4d2c04: '6fc9c623'};
  // an Item's 3D entry (data.js), else the page's parsed manifest entry
  function itemOf(id) {
    const file = STAND_IN[id] || id, it = ctx.data?.item?.(file, who), g = chars()?.items?.[who]?.[file];
    if (it?.m3d) return {id, part: it.part || g?.slot || '', slot: it.slot || null, m3d: {...it.m3d, hdp: it.m3d.hdp || g?.src?.hdp || null, rgb: it.m3d.rgb || g?.rgb || null, lent: g?.lent || null}, name: it.name};
    return g ? {id, part: g.slot || '', slot: null, m3d: {web: g.src?.web || null, hd: g.src?.hd || null, hdp: g.src?.hdp || null, tint: g.tint ?? null, rgb: g.rgb ?? null,
      layer: g.layer || '', hides: g.hides || [], hair: !!g.hair, lent: g.lent || null}, name: null} : null;
  }
  // EXTRAS: what a piece is made of is told by its name and its kind (viewer-cloth.js fabricOf)
  const clothOf = it => { const x = it && ctx.data?.item?.(it.id, who), g = it && chars()?.items?.[who]?.[it.id]; return it ? {name: x?.name || it.name || g?.n || '', cat: x?.cat || '', sub: x?.sub || '', part: it.part || g?.slot || '', colour: x?.colour?.name || ''} : null; };
  const srcOf = m3d => (m3d ? {web: m3d.web, hd: m3d.hd, hdp: m3d.hdp} : null);
  // EXTRAS: a hairstyle the character's own files leave out (or hold half of) as one of the game's people wears it: the same drawing,
  // from their file, moved from their face onto the character's own. styles: {id: those who wear it, the best first, or another of the
  // character's own hairstyles with the same drawing} (art/hair/hair.json lent)
  async function lend(w, styles) {
    const items = chars()?.items?.[w], [people, doc] = items ? await Promise.all([npcIndex(), M.N.loadMore()]) : [], form = doc?.shapes?.[w], to = form && M.N.placesOf(form.mean, form.own);
    for (const [id, all] of Object.entries((items && styles) || {})) if (typeof all === 'string' && items[all]) items[id] = {...items[all], n: items[id]?.n || ''};
    for (const [id, all] of Object.entries((to && people?.[w] && styles) || {})) for (const x of typeof all === 'string' ? [] : all) {
      const p = people[w][x], h = p && (p.hairs?.find(y => y.slot !== 'base-face') || {src: p.hair}), from = p && (h.onto?.from || M.N.placesOf(form.mean, form[p.id]));
      if (!h?.src?.web || !from) continue;
      items[id] = {...items[id], slot: 'hair', hair: true, src: {web: h.src.web}, lent: {onto: {key: 'own', from, to}, full: !!h.full, wild: !!h.wild}};
      break;
    }
  }
  const lentTo = it => (it?.m3d?.lent && !C?.npc ? {...it.m3d.lent, lent: true, body: template(M.S.tiersFor(C.base, 'web')[0].src, 'web', {kind: 'base'})} : {});
  // 1.61.0 (wdx3d): the NPC a character is dressed as (host.npcLook, NPC swap's look picked or in the save) is drawn
  // with that look's own body, head and hair when the assets have it (viewer-npc.js, <assets>/npc/index.json, read
  // once). npcWant: the look asked for at the last setCharacter (drawn or not); C.npc: the one drawn
  let npcIdx = null, npcWant = '';
  const npcNow = w => { try { return M?.N ? M.N.lookId(host.npcLook?.(w)) : (host.npcLook?.(w)?.id || ''); } catch { return ''; } };
  // EXTRAS: the skin the body has (host.skinNow, viewer-npc.js skinWord), and the one that stands on the stage
  let toneWas = '';
  const toneNow = w => { try { return M?.N?.skinWord(host.skinNow?.(w), !!npcNow(w)) || ''; } catch { return ''; } };
  // EXTRAS: the build of the body (host.bodyNow, viewer-body.js) as a word, and the one that stands on the stage. trying: the
  // body the Body shape sliders show while they are moved
  let buildWas = '', trying = null;
  const bodyNow = w => { try { return (trying?.who === w ? trying.body : host.bodyNow?.(w)) || null; } catch { return null; } };
  const buildNow = w => { try { return M?.Bd?.wordOf(bodyNow(w)) || ''; } catch { return ''; } };
  const asNow = w => w === who && npcNow(w) === npcWant && toneNow(w) === toneWas && buildNow(w) === buildWas;       // whether the stage has them as they are now
  function npcIndex() {
    const a = host.models3d?.()?.assets, b = typeof a?.base === 'string' ? a.base : '';
    if (!b || !M?.N) return Promise.resolve(null);
    if (npcIdx?.base === b) return npcIdx.p;
    const path = typeof a.npc === 'string' && /^(?!.*\.\.)[A-Za-z0-9_][A-Za-z0-9_./-]{0,200}\.json$/.test(a.npc) ? a.npc : M.N.INDEX;
    const p = (async () => {
      try {
        const more = M.N.loadMore(), r = await fetch(new URL(path, b).href, {credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', cache: 'no-cache', signal: AbortSignal.timeout?.(20000)});
        return r.ok ? M.N.withMore(M.N.readIndex(await r.json(), b), await more, b) : null;                 // no index (an older copy of the assets): the player's model
      } catch { return null; }
    })();
    npcIdx = {base: b, p};
    return p;
  }
  // a piece the NPC's own body skin stands for (the player's skin of that part of the body): not drawn
  const underSkin = id => !!(C?.skin?.length && M?.N?.underSkin(C, chars()?.items?.[who]?.[id]));

  // ---- the stage
  function mount(region) {
    el = region;
    if (!el || typeof document === 'undefined') return;
    ctx.css?.('viewer.css');
    // 1.62.0 (wardroberedo): the camera bar is one quiet row: the camera presets behind one button (the preset in use on
    // it; the presets, turn and zoom in its panel), then Turntable, Idle animation, Arms out and Reset view
    const camBtn = (k, i) => `<button type="button" class="wdx-cam-b" data-wdx-cam="${k}" aria-pressed="${k === cam.preset}" aria-keyshortcuts="${i + 1}"><span>${CAM_LABEL[k]}</span><kbd aria-hidden="true" data-no-i18n>${i + 1}</kbd></button>`;
    const ico = (id, label, attr) => `<button type="button" class="btn small quiet wdx-cam-i" ${attr} aria-label="${label}" title="${label}"><svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg></button>`;
    const svg = id => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;
    el.insertAdjacentHTML('beforeend', `<div class="wdx-view" data-wdx-view>
      <div class="wdx-canvas" data-wdx-canvas tabindex="0" role="group" aria-roledescription="3D view" aria-label="3D view. Drag or use the arrow keys to turn, plus and minus to zoom, 1 to 7 for camera presets, R to reset."></div>
      <div class="wdx-ghost" data-wdx-ghost aria-hidden="true"></div>
      <p class="wdx-pill" data-wdx-pill hidden>Preview</p>
      <p class="wdx-busy" data-wdx-busy hidden><span class="wdx-busy-s" aria-hidden="true"></span><span class="vh">Loading</span></p>
      <p class="wdx-hd" data-wdx-hd hidden><span class="wdx-hd-dot" aria-hidden="true"></span><span data-wdx-hd-text></span></p>
      <div class="wdx-msg" data-wdx-msg hidden><p data-wdx-msg-text></p><button type="button" class="btn small" data-wdx-retry hidden>Show in 3D</button></div>
      <pre class="wdx-perf" data-wdx-perf data-no-i18n hidden></pre>
      <div class="wdx-cams" role="toolbar" aria-label="3D view controls">
        <div class="wdx-cams-row wdx-cams-tools" data-wdx-rove="cam-tools">
          <button type="button" class="btn small quiet wdx-cam-m" data-wdx-cam-menu aria-expanded="false" aria-controls="wdx-cam-pop" aria-labelledby="wdx-cam-l wdx-cam-now" title="Camera presets">${svg('camera')}<span class="vh" id="wdx-cam-l">Camera presets</span><span id="wdx-cam-now" data-wdx-cam-now>${CAM_LABEL[cam.preset]}</span>${svg('chevron-down')}</button>
          <span class="wdx-cams-sep" aria-hidden="true"></span>
          ${ico('refresh', 'Turntable', 'data-wdx-spin aria-pressed="false"')}${ico('wind', 'Idle animation', `data-wdx-idle aria-pressed="${idle.on && !reduced()}"${reduced() ? ' disabled' : ''}`)}${ico('user', 'Arms out, to check the fit', `data-wdx-arms aria-pressed="${armsOut}"`)}${ico('restore', 'Reset view', 'data-wdx-reset')}
        </div>
        <div class="wdx-cam-pop" id="wdx-cam-pop" data-wdx-cam-pop role="group" aria-label="Camera presets" hidden>
          <div class="wdx-cams-row wdx-cams-presets" data-wdx-rove="cams">${CAMERAS.map(camBtn).join('')}</div>
          <div class="wdx-cams-row wdx-cams-turn" data-wdx-rove="cam-turn">${ico('dpad-left', 'Turn left', 'data-wdx-turn="-1"')}${ico('dpad-right', 'Turn right', 'data-wdx-turn="1"')}${ico('minus', 'Zoom out', 'data-wdx-zoom="1"')}${ico('plus', 'Zoom in', 'data-wdx-zoom="-1"')}</div>
          <button type="button" class="wdx-cam-b wdx-cam-ink" data-wdx-cam-ink hidden><span>Look at the tattoos</span></button>
        </div>
        <div class="wdx-cam-pop wdx-cam-look" data-wdx-cam-look role="group" aria-label="Tattoos" hidden>
          <p class="wdx-ink" data-wdx-ink role="status" hidden></p>
          <button type="button" class="wdx-cam-b" data-wdx-ink-next><span>Next tattoo</span>${svg('chevron-right')}</button>
        </div>
      </div>
    </div>`);
    const $ = s => el.querySelector(s);
    dom = {view: $('[data-wdx-view]'), canvas: $('[data-wdx-canvas]'), ghost: $('[data-wdx-ghost]'), pill: $('[data-wdx-pill]'), hd: $('[data-wdx-hd]'), busy: $('[data-wdx-busy]'),
      hdText: $('[data-wdx-hd-text]'), msg: $('[data-wdx-msg]'), msgText: $('[data-wdx-msg-text]'), retry: $('[data-wdx-retry]'), perf: $('[data-wdx-perf]'),
      camMenu: $('[data-wdx-cam-menu]'), camPop: $('[data-wdx-cam-pop]'), camNow: $('[data-wdx-cam-now]'),
      ink: $('[data-wdx-ink]'), camInk: $('[data-wdx-cam-ink]'), look: $('[data-wdx-cam-look]'), inkNext: $('[data-wdx-ink-next]')};
    const s0 = store?.get?.().camera;
    if (s0?.preset && CAMERAS.includes(s0.preset)) cam.preset = s0.preset;
    cam.turntable = !!s0?.turntable && !reduced();
    syncBar();
    const on = (node, ev, f, o) => { node.addEventListener(ev, f, o); offs.push(() => node.removeEventListener(ev, f, o)); };
    on(dom.view, 'click', e => {
      const b = e.target.closest?.('button');
      if (!b || !dom.view.contains(b)) return;
      if (b.dataset.wdxCam) { lookOver(); camera(b.dataset.wdxCam); camPop(false); }
      else if ('wdxCamInk' in b.dataset || 'wdxInkNext' in b.dataset) nextInk();
      else if ('wdxCamMenu' in b.dataset) camPop(dom.camPop?.hidden);
      else if ('wdxIdle' in b.dataset) setIdle(!idle.on);
      else if (b.dataset.wdxTurn) turn(Number(b.dataset.wdxTurn) * 0.4);
      else if (b.dataset.wdxZoom) zoomBy(Number(b.dataset.wdxZoom) > 0 ? 1 / 0.82 : 0.82);
      else if ('wdxSpin' in b.dataset) setTurntable(!cam.turntable);
      else if ('wdxArms' in b.dataset) setArmsOut(!armsOut);
      else if ('wdxReset' in b.dataset) { lookOver(); camera('reset'); }
      else if ('wdxRetry' in b.dataset) { lostNote = ''; note(''); rebuild(); }
    });
    on(dom.canvas, 'keydown', onKey);
    on(dom.canvas, 'sg-3d-lost', onLost);
    // the camera presets' panel: Esc closes it (focus back on its button), a press elsewhere too
    on(dom.view, 'keydown', e => { if (e.key === 'Escape' && dom.camPop && !dom.camPop.hidden) { e.preventDefault(); e.stopPropagation(); camPop(false); dom.camMenu?.focus(); } });
    on(document, 'pointerdown', e => { if (dom.camPop && !dom.camPop.hidden && !e.target.closest?.('[data-wdx-cam-pop], [data-wdx-cam-menu]')) camPop(false); }, true);
    // the idle animation only while the tab is shown and the stage is on the screen; never with reduced motion
    on(document, 'visibilitychange', () => { idle.shown = document.visibilityState !== 'hidden'; if (idle.shown) view?.wake?.(); });
    if (typeof IntersectionObserver === 'function') {
      const io = new IntersectionObserver(es => { for (const x of es) idle.seen = x.isIntersecting; if (idle.seen) view?.wake?.(); });
      io.observe(dom.canvas);
      offs.push(() => io.disconnect());
    }
    if (rmq?.addEventListener) on(rmq, 'change', () => { syncBar(); view?.wake?.(); });
    on(document, 'pointerover', overPerson, {passive: true}); on(document, 'pointerdown', overPerson, {passive: true, capture: true});
    // pointer: a click without a drag picks, a double click frames the piece
    let down = null;
    on(dom.canvas, 'pointerdown', e => { down = {x: e.clientX, y: e.clientY, at: performance.now()}; });
    on(dom.canvas, 'pointerup', e => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), quick = performance.now() - down.at < 600;
      down = null;
      if (moved < 6 && quick) pickAt(e.clientX, e.clientY, false);
    });
    on(dom.canvas, 'dblclick', e => pickAt(e.clientX, e.clientY, true));
    if (bus) {
      offs.push(bus.on('outfit:change', d => { if (d?.who === who) dress(d.outfit?.pieces || []); }));
      offs.push(bus.on('item:preview', d => { if (!d?.who || d.who === who) preview(d.id); }));
      // the end of a preview waits a moment: a try-on of the same piece (item:try right after) hands the preview over
      // to the piece instead, so the old piece never shows for a frame in between
      offs.push(bus.on('item:preview-end', () => { const p = pv; if (!p) return; clearTimeout(p.endTimer); p.endTimer = setTimeout(() => { if (pv === p && !p.handoff) endPreview(); }, 0); }));
      offs.push(bus.on('item:select', d => highlight(d?.id || null)));
      offs.push(bus.on('quality:change', d => setQuality(d?.quality, {hdplus: d?.hdplus})));
      offs.push(bus.on('light:change', () => view?.render()));
      offs.push(bus.on('host:update', onHostUpdate));
      // Photo mode frames and shoots the still pose
      offs.push(bus.on('photo:open', () => holdPose(true)));
      offs.push(bus.on('photo:close', () => holdPose(false)));
    }
    if (store?.subscribe) offs.push(store.subscribe(s => { const tt = !!s.camera?.turntable && !reduced(); if (tt !== cam.turntable) setTurntable(tt, false); }, ['camera']));
    if (ctx.prefs?.get?.('viewerPerf', false)) dom.perf.hidden = false;
    // the stage resized (the phone's sheet, a rotation, the rail): the preset framed again unless the camera was moved
    if (typeof ResizeObserver === 'function') {
      let last = '';
      const ro = new ResizeObserver(() => {
        const k = `${dom.canvas.clientWidth}x${dom.canvas.clientHeight}`;
        if (k === last) return;
        last = k;
        if (view?.renderer && base && !cam.moved && !cam.active) requestAnimationFrame(() => camera(cam.preset, {instant: true}));
      });
      ro.observe(dom.canvas);
      offs.push(() => ro.disconnect());
    }
  }
  function syncBar() {
    if (!dom.view) return;
    for (const b of dom.view.querySelectorAll('[data-wdx-cam]')) b.setAttribute('aria-pressed', String(b.dataset.wdxCam === cam.preset));
    if (dom.camNow && dom.camNow.textContent !== t(CAM_LABEL[cam.preset])) dom.camNow.textContent = CAM_LABEL[cam.preset];
    dom.view.querySelector('[data-wdx-spin]')?.setAttribute('aria-pressed', String(cam.turntable));
    dom.view.querySelector('[data-wdx-arms]')?.setAttribute('aria-pressed', String(armsOut));
    if (dom.camInk) dom.camInk.hidden = !inkKey || !!C?.npc;                    // EXTRAS: only with a tattoo to look at
    const ib = dom.view.querySelector('[data-wdx-idle]');
    if (ib) {
      const rm = calm();
      ib.setAttribute('aria-pressed', String(idle.on && !rm));
      ib.disabled = rm;
      const label = rm ? 'Idle animation is off while your system asks for less motion.' : 'Idle animation';
      if (ib.getAttribute('title') !== label) { ib.setAttribute('title', label); ib.setAttribute('aria-label', label); }
    }
  }
  // the camera presets' panel (the bar's Camera presets button)
  function camPop(open) {
    if (!dom.camPop || !dom.camMenu) return;
    dom.camPop.hidden = !open;
    dom.camMenu.setAttribute('aria-expanded', String(!!open));
    lookBar(!open);
    if (open) (dom.camPop.querySelector('[data-wdx-cam][aria-pressed="true"]') || dom.camPop.querySelector('button'))?.focus();
  }
  function note(text, retry = false) {
    if (!dom.msg) return;
    dom.msg.hidden = !text;
    dom.msgText.textContent = text || '';
    dom.retry.hidden = !retry;
  }
  function ghost(on) { if (dom.ghost) dom.ghost.hidden = !on; }

  // ---- the view
  async function ensureView() {
    if (view?.renderer) return view;
    if (!el || disposed) return null;
    const P = await parts();
    if (view?.renderer || disposed) return view;
    quality = normQ(host.quality?.() || quality);
    const pref = ctx.prefs?.get?.('still', null);
    let v;
    try {
      v = new P.V.Viewer(dom.canvas, {view: [0.62, 0.1, 1], quality: quality === 'hdp' ? 'hd' : quality, floor: true, maxRatio: phone() ? 2.5 : 2, maxTexture: phone() ? 1024 : 0, backdrop: 'wardrobe', backdropButton: false, backdropAuto: false, onDemand: true,
        msaa: pref === false || quality === 'simple', hair: () => false, onTick: tick, onChange: drawn});
    } catch (e) {
      note(t(e?.code === 'webgl' ? 'This browser can’t show 3D models (WebGL is off or not supported).' : 'The 3D viewer couldn’t start in this browser.'));
      emit('error', {module: NAME, code: 'webgl', detail: String(e?.message || e)});
      return null;
    }
    away.warm(phone() ? 1 : 3);
    view = v;
    view.vvReady = () => !!base && !bare() && !loading.size;      // EXTRAS: Vice Studio takes the character once dressed
    if (quality !== 'simple' && view.quality === 'simple') quality = 'simple';      // a software driver: Simple unless picked
    syncBar();                                                                   // (the idle switch's default knows the driver now)
    built++;
    const {THREE, S, H} = P;
    hairShared = H.sharedUniforms(THREE);
    try { if (P.Lv.canLive(v, pref)) live = P.Lv.createLive(THREE, v, P, {phone: phone(), shared: hairShared, stage: () => stage, redraw: () => view === v && v.render()}); }
    catch (e) { live = null; emit('error', {module: NAME, code: 'live', detail: String(e?.message || e)}); }
    v.vvLive = live;
    // while somebody or something is on its way the next slice comes at once instead of on the next frame: the page still draws and
    // answers between two of them. Not while the view is turned by hand, which stays as smooth as the screen
    const lane = new MessageChannel(), turns = [];
    lane.port1.onmessage = () => turns.shift()?.();
    slicer = S.createSlicer({budget: 8, raf: f => { if (rush() || !cam.active) { turns.push(f); lane.port2.postMessage(0); } else requestAnimationFrame(f); }});
    cache ||= new S.ByteLRU(S.CACHE_BYTES[phone() && quality !== 'simple' ? 'phone' : quality === 'hdp' ? 'hd' : quality] || S.CACHE_BYTES.web, {keep: 6000, onEvict: e => freeTemplate(e)});
    queue ||= S.createQueue({fetch: (src, o) => P.V.fetchModel(src, o)});
    // the viewer's meshopt decoder, in slices: each buffer view waits for the frame's budget first
    const dec = view.loader?.meshoptDecoder;
    if (dec?.decodeGltfBuffer) view.loader.setMeshoptDecoder({supported: true, ready: dec.ready || Promise.resolve(), decodeGltfBuffer: dec.decodeGltfBuffer,
      decodeGltfBufferAsync: async (count, size, source, mode, filter) => { await slicer.yield(); const out = new Uint8Array(count * size); dec.decodeGltfBuffer(out, count, size, source, mode, filter); return out; }});
    const c = view.controls;
    c.enableDamping = true; c.dampingFactor = 0.14; c.rotateSpeed = 0.8; c.zoomSpeed = 0.9;
    c.addEventListener('start', () => { cam.active = true; cam.moved = true; cam.tween = null; view.wake?.(); });
    c.addEventListener('end', () => { cam.active = false; view.wake?.(); });
    view.scene.background = null;
    view.drawHook = live ? (r, sc, c) => (base ? live.draw(sc, c, {posed: idle.active && idle.amp > 0, fading: fades.size > 0, want: phone() ? 13 : 11}) : null) : stillDraw;
    makeContact();
    try { stage?.apply?.(three()); } catch (e) { emit('error', {module: NAME, code: 'stage', detail: String(e?.message || e)}); }
    return view;
  }
  // ---- the still picture (viewer-still.js): once nothing has moved for a moment, the view is drawn again PASSES
  // times, jittered and averaged (smooth edges, soft shadows, soft hair, ambient occlusion), then stops (0 frames a
  // second). Not with a software driver unless the 'still' preference asks for it. EXTRAS: Simple on a real graphics card
  // has it too: nothing else smooths its edges, and short hair is a scatter of dots before
  const still = {obj: null, go: false, since: 0};
  function stillWanted() {
    if (!view?.renderer || !base) return false;
    const pref = ctx.prefs?.get?.('still', null);
    if (pref === false) return false;
    return pref === true || !view.software;
  }
  function stillPasses() { return phone() ? 12 : M.Sl.PASSES[view.quality === 'hd' ? 'hd' : 'web']; }
  function stillDraw(r, sc, c) {
    if (!still.go) { still.obj?.reset(); return null; }
    still.go = false;
    if (!still.obj) still.obj = M.Sl.createStill(M.THREE, r, {passes: stillPasses(), ao: !phone()});
    still.obj.max = stillPasses();
    return still.obj.step(sc, c, {key: stage?.key || null, exposure: r.toneMappingExposure, mode: M.Sl.toneMode(M.THREE, r)});
  }
  function stillTick(now, moving) {
    if (!stillWanted()) return false;
    if (moving) { still.obj?.reset(); return false; }
    const quiet = now - Math.max(view.changedAt || 0, still.since);
    if (quiet < M.Sl.DELAY_MS) return true;                 // keep ticking until the view has been still long enough
    if (still.obj?.done) return false;
    still.go = true; view.dirty = true;
    return true;
  }
  // EXTRAS (viewer-live.js): frames are added up until the picture is as good as it gets, then none are drawn. While the
  // character breathes the idle animation sets the pace
  function liveTick(now) {
    if (!base || (swapping && !cam.active) || (idle.active && idle.amp > 0 && now - idle.quietAt >= M.I.IDLE.resumeMs) || !(view.dirty || live.better())) return false;
    view.dirty = true;
    return true;
  }
  // ---- soft contact shadows under the feet and the body (the floor's own shadow is the key light's)
  let contact = null;
  function makeContact() {
    const {THREE} = M;
    if (typeof document === 'undefined' || !view?.ground || live) return;      // (the lamps' floor has its own: viewer-lamps.js)
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(0.45, 'rgba(0,0,0,0.55)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const mk = o => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: tex, color: 0x000000, transparent: true, depthWrite: false, opacity: o, toneMapped: false}));
      m.rotation.x = -Math.PI / 2; m.renderOrder = -1; m.userData.sgBase = o; return m; };
    contact = {group: new THREE.Group(), feet: [mk(0.5), mk(0.5)], body: mk(0.22), tex};
    contact.group.name = 'wdx-contact';
    contact.group.add(contact.body, ...contact.feet);
    contact.group.visible = false;
    view.scene.add(contact.group);
  }
  function placeContact() {
    if (!contact || !view?.base) return;
    const {THREE} = M, b = n => view.base.bones.get(n), y = (view.ground?.position.y ?? 0) + 0.0015;
    const at = o => o.getWorldPosition(new THREE.Vector3());
    let ok = false;
    ['L', 'R'].forEach((side, i) => {
      const foot = b(`SKEL_${side}_Foot`), toe = b(`SKEL_${side}_Toe0`), m = contact.feet[i];
      if (!foot || !toe) { m.visible = false; return; }
      const f = at(foot), t = at(toe), d = t.clone().sub(f); d.y = 0;
      const len = Math.max(0.12, d.length() * 1.9);
      m.position.set((f.x + t.x) / 2 + d.x * 0.15, y, (f.z + t.z) / 2 + d.z * 0.15);
      m.rotation.set(-Math.PI / 2, 0, Math.atan2(d.x, d.z) + Math.PI / 2);
      m.scale.set(len, 0.11, 1);
      m.visible = true; ok = true;
    });
    const pel = b('SKEL_Pelvis') || b('SKEL_ROOT');
    if (pel) { const p = at(pel); contact.body.position.set(p.x, y - 0.0005, p.z); contact.body.scale.set(0.62, 0.42, 1); }
    contact.group.visible = ok && !!view.ground?.visible;
  }
  function syncContact() {
    if (!contact || !view?.ground) return;
    const k = Math.min(1.6, (view.ground.material?.opacity ?? 0.32) / 0.32);
    for (const m of [contact.body, ...contact.feet]) m.material.opacity = m.userData.sgBase * k;
    contact.group.visible = contact.group.visible && !!view.ground.visible;
  }
  const normQ = x => (['simple', 'web', 'hd', 'hdp'].includes(x) ? x : 'web');
  // the frame hook: eased camera, damping, turntable, fades; true while anything still moves
  function tick(now) {
    if (!view) return false;
    let more = false;
    const tween = !!cam.tween;
    if (cam.tween) {
      const k = Math.min(1, (now - cam.tween.t0) / cam.tween.ms), e = M.C.easeInOut(k), p = cam.tween.path(e);
      view.controls.target.copy(p.target); view.camera.position.copy(p.position);
      if (k >= 1) cam.tween = null; else more = true;
      view.dirty = true;
    }
    if (cam.turntable) { orbit(0.0045, 0); more = true; view.dirty = true; }
    const damped = view.controls.update();
    if (damped) { view.dirty = true; more = true; }
    if (cam.active) more = true;
    for (const f of fades) {                       // (a Set may lose its entry while it is walked)
      const k = Math.min(1, (now - f.t0) / f.ms);
      for (const U of f.ins) { U.sgFade.value = k; U.sgFadeSide.value = 0; }
      for (const U of f.outs) { U.sgFade.value = k; U.sgFadeSide.value = 1; }
      view.dirty = true;
      if (k >= 1) { fades.delete(f); f.done(); } else more = true;
    }
    keepAboveFloor();
    syncShared();
    syncContact();
    // the idle animation: held while the camera is moved by hand or eased (not by the turntable)
    if (idleTick(now, cam.active || tween || (damped && !cam.turntable))) more = true;
    const moving = more || inflight.size > 0 || loading.size > 0 || coverBusy || idle.active;
    if (live ? liveTick(now) : stillTick(now, moving)) more = true;
    return more;
  }
  // ---- the idle animation (viewer-idle.js)
  function idleWanted() {
    if (!live && view?.quality === 'simple') return false;       // EXTRAS: Simple stands still, for the smooth picture (stillWanted)
    return idle.on && !calm() && !armsOut && !paused && idle.holds === 0 && !lk && !!base && !!view?.base && !store?.get?.().ui?.photo;
  }
  function idleFps() {
    const F = M.I.IDLE.fps;
    if (idle.fixed > 0) return Math.min(60, idle.fixed);
    return view.software ? F.slow : (phone() || view.quality === 'simple') ? F.phone : F.desktop;
  }
  // the time between idle frames: the frame rate's, or longer where a frame costs much (a quarter of the time at most)
  function idleGap() {
    const ms = live?.idleMs || 0, base = 1000 / (ms > 0 && ms < 4.5 && !phone() ? idle.fps * 2 : idle.fps);      // EXTRAS: a quick card breathes twice as smoothly
    return idle.fixed > 0 ? base : Math.max(base, live ? ms * 2.2 : 0, idle.cost * M.I.IDLE.duty);
  }
  // the rig on the body as it stands now: bound again after a change of pose, of pieces or of the body
  function idleBind() {
    const v = view, I = M.I;
    if (!v?.base) return false;
    // the pieces are looked at again only after the view changed (render() marks it; the idle frames themselves don't)
    if (idle.rig?.base === v.base && idle.ver === stance.ver && !idle.rebind) {
      if (v.changedAt === idle.change) return true;
      idle.change = v.changedAt;
      const roots = [...v.slots.values()].map(x => x.root);
      if (roots.length === idle.roots.length && roots.every((r, i) => r === idle.roots[i])) return true;
    }
    const roots = [...v.slots.values()].map(x => x.root);
    idle.rig ||= I.createIdle(M.THREE);
    // the standing pose back first, unless Viewer.setStance posed every bone afresh (a new stance.ver)
    if (idle.rig.base === v.base && idle.ver === stance.ver) idle.rig.neutral(); else idle.rig.forget();
    const grafted = [...(v.base.grafted || [])], loose = [];
    for (const sl of v.slots.values()) {
      for (const b of sl.root.userData.sgGrafted || []) grafted.push(b);
      if (sl.bound) continue;
      // what isn't skinned follows the bone it sits on: strand hair the bone most of its strands hang from, a bracelet the wrist
      let name = sl.root.userData.sgSeat?.at || 'SKEL_Head';
      sl.root.traverse(o => { const U = o.geometry?.userData; if (U?.sgSegBone && U.sgBoneNames?.length) name = mainBone(U) || name; });
      const bone = v.base.bones.get(name) || v.base.bones.get('SKEL_Head');
      if (bone) loose.push({root: sl.root, bone});
    }
    idle.rig.bind(v.base, {grafted, loose});
    idle.ver = stance.ver; idle.roots = roots; idle.rebind = false; idle.change = v.changedAt; idle.fps = idleFps();
    return true;
  }
  function mainBone(U) {
    const n = new Uint32Array(U.sgBoneNames.length);
    for (let i = 0; i < U.sgSegBone.length; i++) n[U.sgSegBone[i]]++;
    let best = 0;
    for (let i = 1; i < n.length; i++) if (n[i] > n[best]) best = i;
    return U.sgBoneNames[best];
  }
  // one frame's worth: answers whether it wants the next frame. held: the camera is being moved
  function idleTick(now, held) {
    const I = M?.I;
    if (!I || !view) return false;
    const dt = idle.prev ? Math.min(I.IDLE.maxStepMs, Math.max(0, now - idle.prev)) : 0;
    idle.prev = now;
    if (held) idle.quietAt = now;
    if (swapping || view.held) return false;                                                 // (as they stand, until the next one is there)
    if (idle.holds > 0 || !idleWanted()) {
      // a photo or a picture wants the still pose at once; turned off, it eases back to it
      if (idle.holds > 0 || calm() || armsOut || paused || lk || !view.base) idle.amp = 0;
      else idle.amp = Math.max(0, idle.amp - dt / I.IDLE.outMs);
      if (idle.amp > 0 && idleBind()) { idle.rig.apply(idle.clock, I.ease(idle.amp)); view.dirty = true; idle.active = true; return true; }
      if (idle.rig?.posed) { idle.rig.neutral(); view.render(); }
      idle.active = false;
      return false;
    }
    if (!idle.shown || !idle.seen) { idle.active = false; return false; }      // frozen as it is until it is seen again
    idle.active = true;
    if (now - idle.quietAt < I.IDLE.resumeMs) return true;                      // the camera moved a moment ago: wait
    if (!idleBind()) { idle.active = false; return false; }
    idle.clock += dt / 1000;
    idle.amp = Math.min(1, idle.amp + dt / I.IDLE.inMs);
    // what the last idle frame cost to draw (the view's own frame time), averaged
    if (idle.at && view.frameInfo?.at >= idle.at) { const ms = view.frameInfo.ms || 0; idle.cost = idle.cost ? idle.cost * 0.75 + ms * 0.25 : ms; idle.at = 0; }
    if (now - idle.drawn < idleGap() - 2) return true;                           // a gentle frame rate: not every frame
    idle.drawn = now; idle.at = now;
    idle.rig.apply(idle.clock, I.ease(idle.amp));
    view.dirty = true;
    return true;
  }
  function setIdle(on) {
    idle.pick = !!on;
    ctx.prefs?.set?.('idle', idle.pick);
    syncBar();
    view?.wake?.();
  }
  // the still pose while a photo or a picture is drawn (Photo mode, lighting.capture, renderTo): holdPose(true) puts it
  // on at once, holdPose(false) lets the idle animation carry on; holds count, so they can overlap
  function holdPose(on) {
    idle.holds = Math.max(0, idle.holds + (on ? 1 : -1));
    if (idle.holds > 0) { idle.amp = 0; if (idle.rig?.posed) { idle.rig.neutral(); view?.base?.root.updateMatrixWorld(true); view?.render(); } idle.active = false; }
    else view?.wake?.();
    return idle.holds;
  }
  function syncShared() {
    if (!hairShared || !view?.renderer) return;
    const s = view.renderer.getDrawingBufferSize(new M.THREE.Vector2());
    hairShared.sgRes.value.copy(s);
    const e = view.scene.environment ? (view.scene.environmentIntensity ?? 1) : 0;
    hairShared.sgAmbient.value.setScalar(0.05 + 0.3 * e);
    hairShared.sgSky.value.setRGB(0.1 + 0.42 * e, 0.11 + 0.44 * e, 0.13 + 0.48 * e);
  }
  function keepAboveFloor() {
    const floor = view?.ground?.visible ? view.ground.position.y + 0.04 : null;
    if (floor != null && view.camera.position.y < floor) view.camera.position.y = floor;
  }
  // after each frame: the counters
  function drawn() {
    const now = performance.now();
    perf.draws.push(now);
    while (perf.draws.length && now - perf.draws[0] > 1000) perf.draws.shift();
    ctx.drawn?.();                               // EXTRAS (closet-stage.js)
    if (dom.perf && !dom.perf.hidden) {
      const s = stats();
      dom.perf.textContent = `${s.fps} fps  ${s.frameMs.toFixed(1)} ms\n${s.drawCalls} calls  ${(s.triangles / 1000).toFixed(0)}k tris\n${(s.gpuBytes / 1048576).toFixed(0)} MB  ${s.tier}  HD ${s.hd.done}/${s.hd.total}`;
    }
  }

  // EXTRAS: the shape of the character's own head, for the hair put on it to lie on, and its ears, which lie flat under hair
  // that hangs over them (viewer-fit.js)
  const skulls = new WeakMap();
  const skullOf = root => { if (!skulls.has(root)) skulls.set(root, {ears: M.Ft.findEars(M.THREE, root, M.L.isSkin, {yieldFn: () => slicer.yield()}).catch(() => null)}); return skulls.get(root); };
  // where the left eye is in the space of the files: its bone, as the body was bound to it
  function eyeOf(root) {
    let at = null;
    root.traverse(o => { const k = at || !o.isSkinnedMesh ? -1 : o.skeleton.bones.findIndex(b => b?.name === 'FB_L_Eyeball'); if (k >= 0) at = new M.THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[k].clone().invert()).toArray(); });
    return at;
  }
  // the hair of a file made ready for the head it goes on (viewer-groom.js), beside the page where that can be. on: the head of one
  // of the game's people, own: the character's own, for a style that is worn; draw: how it is drawn (viewer-hair.js ribbonsOf)
  const heads = new WeakMap();
  const headOf = (root, of) => { let h = heads.get(root); if (!h) heads.set(root, h = {root, eye: eyeOf(root), inside: o => M.L.insideOf(M.THREE, o, M.L.hairline(of))}); return h; };
  const headSent = h => h.sent ||= M.Gr.packHead(M.THREE, h, M.L.isSkin);
  // the workers' code runs at its full speed only once it has run a while: the last hair is done again over there, for nothing, in a
  // quiet moment, so that the first person picked needn't wait for that
  let warmed = false;
  function warmHair(data) {
    if (warmed || !away.on) return;
    warmed = true;
    setTimeout(() => {
      const root = view?.base?.root, e = base && cache?.get(base.key);
      if (!root || !e || charBusy || loading.size) { warmed = false; return; }
      const h = headOf(e.root, who), on = {key: away.keyOf(h.root), data: () => headSent(h)};
      for (let i = phone() ? 1 : 2; i; i--) away.run('hair', {...data, on, own: null, person: true}, ['on']).catch(() => {});
    }, 2500);
  }
  let grooms = null;
  async function dressHair(obj, how, draw) {
    const {THREE, H, L, Gr, Ft, Hs, Br} = M, lines = H.linesOf(obj), work = {...how, draw: {tier: draw.tier, lamps: !!draw.lamps}};
    let got = null;
    if (away.on) try {
      const sent = h => h && {key: away.keyOf(h.root), data: () => headSent(h)};
      const data = {...work, lines: Gr.packLines(THREE, obj, lines)};
      got = await away.run('hair', {...data, on: sent(how.on), own: sent(how.own)}, ['on', 'own']);
      warmHair(data);
      got.count = Gr.unpackCount(THREE, got, lines);
    } catch { got = null; }
    if (!got) {
      const yieldFn = () => slicer.yield();
      got = await Gr.groom({THREE, Ft, H, Hs, Br, Rc: how.turn ? await M.recut() : null}, grooms ||= Gr.createHeads({THREE, Ft, isSkin: L.isSkin}, yieldFn), obj, work, yieldFn);
    }
    if (got.ears) obj.userData.sgEars = got.ears;
    H.drawAll(THREE, lines, got.count, draw);
  }
  function earsUnder() {
    const v = view, flat = [0, 0], root = v.base?.root;
    for (const s of v.slots.values()) if (!s.hidden) s.root?.userData?.sgEars?.forEach((x, k) => { flat[k] = Math.max(flat[k], x); });
    let laid = !!root && (skulls.has(root) || flat.some(Boolean));
    if (!laid) root?.traverse(o => { laid ||= !!o.geometry?.userData?.sgWas; });                                      // (under another haircut, a moment ago)
    if (laid) skullOf(root).ears.then(e => { if (e && v === view && v.base?.root === root && M.Ft.layEars(M.THREE, e, flat)) v.render(); });
  }
  // ---- reading models: fetch (queue), parse (sliced), strand hair, normals, seams, pictures, then kept (cache)
  const inflight = new Map();
  const fileKey = (src, onto = null, turn = '') => `${src.url}|${quality === 'simple' ? 's' : 'f'}${onto ? '|' + onto.key : ''}${turn ? '|' + turn : ''}${src.face ? '|face:' + src.face.key : ''}`;
  // body: the hair of one of the game's people, laid on the head of this file, which is on its way; onto: made on another's face; full: with a bare place; wild: with hairs that fly across the forehead; turn: cut, grown or waved (viewer-recut.js)
  function template(src, tier, {signal, priority = 0, kind = 'garment', item = null, onto = null, body = null, full = false, wild = false, lent = false, turn = ''} = {}) {
    const key = fileKey(src, onto, turn);
    const hit = cache.get(key);
    if (hit) return Promise.resolve({...hit, key});
    let job = inflight.get(key);
    if (!job || job.ctl.signal.aborted) {                       // a job everyone left is finishing: start afresh
      const ctl = new AbortController();
      job = {ctl, askers: 0};
      job.here = new Promise(res => { job.came = res; });          // (its file is here)
      job.shaped = new Promise(res => { job.shape = res; });      // (a body as hair needs it: its shape is done, its pictures aren't up yet)
      job.promise = (async () => {
        const buf = await (fetched.get(src.url)?.catch(() => null) || null) || await queue.get(src, {tier, priority, signal: ctl.signal});
        job.came();
        await slicer.yield();
        if (!view?.renderer) throw abortErr();
        const v = view, obj = await v.parse(buf, {meshopt: !!src.meshopt});
        const {THREE, S, H, L, V} = M;
        // EXTRAS: somebody in none of the files: their face goes on the head of this one (viewer-face.js)
        if (src.face) {
          const file = x => queue.get(x, {tier, priority, signal: ctl.signal});
          await (await M.face()).giveFace(THREE, obj, src.face, {open: async x => v.parse(await file(x), {meshopt: !!x.meshopt}), picture: async x => createImageBitmap(new Blob([await file(x)], {type: 'image/png'})),
            bend: M.Ft.bend, free: V.disposeTree, most: v.quality === 'simple' ? 512 : v.maxTexture, yieldFn: () => slicer.yield()});
        }
        L.fixNormals(obj, S.greenUp(src.url));
        L.fixTangents(THREE, obj);
        // EXTRAS: two shapes of the 3D library hang on the wrong bones: they take the grip of the body's skin (regrip.js)
        if (kind === 'garment' && /[?&]src=lp&/.test(src.url) && base) (await import('./regrip.js' + new URL(import.meta.url).search)).regrip(THREE, obj, cache.get(base.key)?.root, src.url);
        // (their own head only: how far a look's lids are open is that look's)
        const face = /characters\/(lucia|jason)\//.exec(src.url)?.[1], drop = M.Br.LID.drop[face] || 0;
        if (kind === 'base') { L.dropCaps(obj); L.closeFace(THREE, obj); L.mendSkin(obj); if (src.sit) L.seat(THREE, obj, src.sit); }
        if (kind === 'garment' && /\/m\/[0-9a-f]+\./.test(src.url)) L.unkey(obj);        // (a file that many colours of a garment share)
        if (kind === 'base' && drop) M.Br.lowerLids(THREE, obj, L.isSkin, eyeOf(obj), drop);
        H.dropStubs(obj);
        if (lent) { const l = []; obj.traverse(o => { if ((o.isLineSegments || o.isLine) && H.slotOf(o) !== 'hair') l.push(o); }); for (const o of l) o.removeFromParent(); }      // (their brows and lashes stay theirs)
        const segs = H.countSegments(obj), cut = /\/hair\/[0-9a-f]{8}_([0-9a-f]{16})/.exec(src.url)?.[1];
        if (segs) {
          const e = body && await body.catch(() => null);
          await dressHair(obj, {onto, on: e && headOf(e.root, /\/jason\//.test(e.url) ? 'jason' : 'lucia'), own: item && view.base?.root && !C?.npc && headOf(view.base.root, who), person: !!body, full: full || M.Ft.isBare(src.url), wild, turn, cut, named: /_([0-9a-f]{16})/.exec(src.url)?.[1] || '',
            worn: !!item, left: M.Hs.SHAVED[cut] || (face === 'jason' && M.Hs.SHAVED.own) || 0, drop},      // (left: a cut that is shaved to the skin, and Jason's own)
          {shared: hairShared, msaa: !live && v.quality !== 'simple', lamps: live && {U: live.lamps.U, PARS: M.La.PARS}, tier, person: !!body && !lent, bare: /\/lucia\//.test(src.url), phone: v.software ? 'slow' : phone()});
        }
        if (kind === 'base') { await slicer.yield(); L.weldSeams(THREE, obj); await slicer.yield(); L.markInset(THREE, obj); job.shape({root: obj, url: src.url}); if (live) await M.Co.markSeams(THREE, obj, L.isSkin, {away, yieldFn: () => slicer.yield()}); }
        const brows = live && kind === 'base' && /characters\/lucia\/base/.test(src.url) ? await browsOf(obj).catch(() => null) : null;
        const tones = kind === 'base' ? tonesOf(obj) : null;
        // where this file's scalp hair starts, in the space every file shares (scalpShade below)
        const roots = [];
        if (segs) {
          obj.updateMatrixWorld(true);
          const p = new THREE.Vector3();
          obj.traverse(o => {
            const from = o.geometry?.userData?.sgRoots;
            if (!from) return;
            const kind = o.userData.sgHair, buzz = kind === 'brows' && from.length > 6000;   // Jason's buzz cut ships as brows
            const at = new Float32Array(from.length);
            for (let i = 0; i < from.length; i += 3) p.set(from[i], from[i + 1], from[i + 2]).applyMatrix4(o.matrixWorld).toArray(at, i);
            roots.push({kind: kind === 'lashes' || (kind === 'brows' && !buzz) ? 'brow' : kind, points: at, mean: o.geometry.userData.sgMean, geometry: o.geometry});
            o.geometry.userData.sgRoots = at;
            const over = o.geometry.userData.sgOver;
            for (let i = 0; i < (over?.length || 0); i += 3) p.fromArray(over, i).applyMatrix4(o.matrixWorld).toArray(over, i);
            // the brows sit about 2 cm over the lashes: that is where the skin is marked as brow (viewer-look.js BROW)
            if (kind === 'lashes') for (let i = 1; i < at.length; i += 3) at[i] += 0.019 + 0.006 * ((i % 7) / 6 - 0.5);
            o.geometry.userData.sgBrow = kind === 'lashes' ? 1 : kind === 'brows' && !buzz ? 2 : 0;
          });
        }
        V.shareTree(obj);
        await L.uploadTextures(v.renderer, obj, slicer);
        try { if (v.renderer && v === view) await Promise.race([live ? live.ready(obj, v.camera, v.scene, {base: kind === 'base', item}) : v.renderer.compileAsync(obj, v.camera, v.scene), new Promise(r => setTimeout(r, live ? 4000 : 1500))]); } catch { /* compiled when drawn */ }
        const bytes = S.estimateBytes(obj);
        const entry = {root: obj, bytes, tier, segs, roots, url: src.url, tones, brows};
        if (v !== view) { freeTemplate(entry); throw abortErr(); }
        cache.set(key, entry, bytes);
        return entry;
      })().finally(() => { job.came(); job.shape(null); if (inflight.get(key) === job) inflight.delete(key); });
      job.promise.catch(() => {});
      inflight.set(key, job);
    }
    job.askers++;
    return new Promise((res, rej) => {
      let left = false;
      const leave = () => { if (left) return; left = true; if (--job.askers <= 0) job.ctl.abort(); };
      if (signal) {
        if (signal.aborted) { leave(); rej(abortErr()); return; }
        signal.addEventListener('abort', () => { leave(); rej(abortErr()); }, {once: true});
      }
      job.promise.then(e => { left = true; res({...e, key}); }, e => { left = true; rej(e); });
    });
  }
  // how light the skin is, for a body that borrows a picture (skinBody): the neck of the head, and each part of the body
  const bodyLayer = o => Object.entries(M.N.BODY_LAYERS).find(([g]) => o.name.startsWith(g))?.[1] || '';
  const skinPart = o => bodyLayer(o) || (/_379efcef/.test([].concat(o.material)[0].name) ? 'head' : '');
  function tonesOf(obj) {
    const {THREE, L} = M, out = {};
    obj.traverse(o => {
      if (!o.isSkinnedMesh || !L.isSkin([].concat(o.material)[0])) return;
      const part = skinPart(o);
      if (part && !out[part]) out[part] = L.toneOf(THREE, o, part === 'head' ? 0.12 : 1);
    });
    return out;
  }
  const ownBody = tier => { const own = charOf(who)?.base; return own ? M.S.tiersFor(own, tier)[0]?.src || own.web : null; };
  // a look's body without a skin picture of its own becomes the player's, in the look's own tone. Once per
  // kept file, before it is copied onto the stage (EXTRAS: and one with a picture far too dark for the face, which would be all blocks as light as that)
  async function skinBody(e, tier, signal) {
    const {L, N} = M, bare = [];
    if (!C?.npc || e.root.userData.sgSkinned) return;
    const want = N.skinOf(C, toneWas, e.tones), dark = l => !!want && !!e.tones?.[l] && want.some((x, i) => x > e.tones[l][i] * 2.2);
    e.root.traverse(o => { const m = [].concat(o.material)[0], l = bodyLayer(o); if (o.isSkinnedMesh && m && l && L.isSkin(m) && (!m.map || dark(l))) bare.push([o, m, l]); });
    if (!bare.length) { e.root.userData.sgSkinned = true; return; }
    const src = ownBody(tier);
    if (!src) return;
    const p = await template(src, tier === 'web' ? 'web' : 'hd', {signal, priority: -9, kind: 'base'});
    if (e.root.userData.sgSkinned) return;
    e.root.userData.sgSkinned = true;
    const {THREE} = M, from = {}, bones = new Map(), tone = want || N.TONES[parseInt(toneWas)];               // (a body of its own without a picture: in the colour the save says)
    p.root.traverse(o => { const l = o.isSkinnedMesh && bodyLayer(o), m = [].concat(o.material)[0]; if (l && m?.map) from[l] ||= o; });
    e.root.traverse(o => { if (o.isBone && !bones.has(o.name)) bones.set(o.name, o); });
    // the look's own shape is cut to the clothes that look wears, so the player's stands in for it: the same skeleton
    for (const [o, m, layer] of bare) {
      const own = from[layer];
      if (!own || own.skeleton.bones.some(b => !bones.has(b.name))) continue;
      const s = [].concat(own.material)[0], flat = m.color.toArray(), k = s.clone();
      const gain = tone ? N.skinGain(tone, p.tones?.[layer], 0.05) : e.tones?.head || N.isGrey(flat) ? N.skinGain(e.tones?.head, p.tones?.head) : N.skinGain(flat, p.tones?.[layer]);
      for (const x of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'specularIntensityMap', 'specularColorMap']) if (s[x]) k[x] = L.borrowMap(s[x]);
      k.color.setRGB(s.color.r * gain[0], s.color.g * gain[1], s.color.b * gain[2]);
      if (e.tones) e.tones[layer] = p.tones?.[layer]?.map((x, i) => x * gain[i]) || null;
      const made = new THREE.SkinnedMesh(own.geometry, k);
      made.name = own.name; made.userData = {...own.userData};
      made.position.copy(own.position); made.quaternion.copy(own.quaternion); made.scale.copy(own.scale);
      for (const x of ['castShadow', 'receiveShadow', 'frustumCulled', 'renderOrder']) made[x] = own[x];
      o.parent.add(made);
      made.bind(new THREE.Skeleton(own.skeleton.bones.map(b => bones.get(b.name)), own.skeleton.boneInverses), own.bindMatrix);
      o.parent.remove(o);
    }
  }
  // EXTRAS: the body in the skin the character has (viewer-npc.js skinOf). tones: how light each part of this file is as it comes
  function inSkin(root, tones) {
    root.traverse(o => {
      const part = o.isSkinnedMesh && skinPart(o), want = tones?.[part] && M.N.skinOf(C, toneWas, tones, part);
      if (!tones?.[part] || (part === 'head' && !want)) return;
      const k = M.N.skinGain(want, tones[part], 0.05);
      for (const m of [].concat(o.material)) {
        if (!m?.color || !M.L.isSkin(m)) continue;
        const was = m.userData.sgCame ||= m.color.toArray();
        m.color.setRGB(...was.map((x, i) => x * k[i]));
        m.userData.sgBase?.copy(m.color);
      }
    });
  }
  function freeTemplate(e) {
    for (const r of [e?.root, e?.brows]) r?.traverse(o => {
      if (o.geometry) { delete o.geometry.userData.sgCached; o.geometry.userData.sgLine?.dispose?.(); o.geometry.dispose(); }
      for (const m of [].concat(o.material || [])) { for (const x of Object.values(m || {})) if (x?.isTexture) { delete x.userData.sgCached; x.dispose(); } m?.dispose?.(); }
    });
    perf.bytesDirty = true;
  }
  // a copy of a kept model for one place on the body: own materials (tint, fades, glow), own index (culling), the
  // kept model's buffers and pictures
  // a cloth said to be cut out by its picture, though nothing of the picture is clear: how sheer it is, near the cut-off
  // everywhere (a ruched skirt), which would tear it into holes. Drawn whole
  const whole = new WeakMap();
  function noHoles(img) {
    if (!img?.width) return false;
    if (whole.has(img)) return whole.get(img);
    let yes = false;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d', {willReadFrequently: true});
      g.drawImage(img, 0, 0, 64, 64);
      const px = g.getImageData(0, 0, 64, 64).data;
      let low = 255;
      for (let i = 3; i < px.length; i += 4) if (px[i] < low) low = px[i];
      yes = low > 64;
    } catch { yes = false; }
    whole.set(img, yes);
    return yes;
  }
  // the character's tattoos whose picture and place are known, read before the body is made. shownInk: one being looked at
  // in the list, on or not (EXTRAS)
  let inked = null, inkKey = '', shownInk = null;
  const inkNow = w => { try { const on = M?.Tt ? M.Tt.known(w, host.tattoos?.(w)) : []; return (shownInk?.who === w && !on.includes(shownInk.id) ? [...on, ...M.Tt.known(w, [shownInk.id])] : on).join(); } catch { return ''; } };
  const smallInk = () => phone() || quality === 'simple' || !!view?.software;
  function instance(entry, U, {base: isBase = false, item = null, whole = false} = {}) {
    const {V, L, THREE, H} = M, c = V.copyScene(entry.root);
    V.shareGeometry(c);
    if (isBase) inSkin(c, entry.tones);
    c.traverse(o => {
      if (!o.isMesh) return;
      o.userData.sgOwn = true;
      for (const m of [].concat(o.material)) {
        if (m.color) m.userData.sgBase = m.color.clone();
        if (!isBase && m.alphaTest > 0 && !m.transparent && noHoles(m.map?.image)) m.alphaTest = 0;
      }
    });
    L.patchTree(THREE, c, U, {base: isBase, shared: live ? {...hairShared, ...live.lamps.U} : hairShared, raycast: H.hairRaycast(THREE), lod: hairLod || (hairLod = H.hairLod(THREE)),
      paint: live && ((o, m) => live.paint(o, m, U, {base: isBase, item, whole}))});
    if (isBase && !live) L.tintIris(THREE, c, C?.hue);
    if (isBase) L.keepIris(c, U);
    if (isBase && !C?.npc) M.Tt.ink(THREE, c, bodyLayer, who, inked, {small: smallInk()});
    // the clothes' masks are drawn for the player's own body: on another upper body they'd cut the skin beside the clothes
    if (isBase) c.traverse(o => { if (o.isMesh && M.N.OTHER_BODY.test(o.name)) o.userData.sgNoMask = true; });
    c.userData.sgU = U;
    cache.pin(entry.key);
    perf.bytesDirty = true;
    return c;
  }
  const unpin = key => { if (key) cache?.unpin(key); perf.bytesDirty = true; };
  // EXTRAS: a file that waits for others before it stands there (a body for its hair) isn't let go meanwhile, however long
  // they take: its pictures would be black. keys: those of the ones that wait
  const hold = (e, keys) => { if (e?.key && !keys.over && cache?.pin(e.key)) keys.push(e.key); return e; };
  const letGo = keys => { keys.over = true; for (const k of keys.splice(0)) unpin(k); };
  // EXTRAS: a body of another build (viewer-body.js). Its shape files, read once
  const shapeFiles = new Map();
  async function filesOf(body, urls = C?.poses || {}) {
    const read = url => {
      if (!shapeFiles.has(url)) {
        const p = fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', signal: AbortSignal.timeout?.(15000)}).then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))).then(d => d?.bones || null);
        shapeFiles.set(url, p);
        p.catch(() => shapeFiles.delete(url));
      }
      return shapeFiles.get(url).catch(() => null);                                    // (a control whose file doesn't come does nothing)
    };
    return Object.fromEntries(await Promise.all(M.Bd.filesOf(body, urls).map(async n => [n, await read(urls[n])])));
  }
  function builtAs(body, files) {
    const {rest} = view.base, p = M.Bd.poseOf(body, files, n => rest.get(n)?.map(x => x.toArray()));
    return p && M.Wr.sane(p, rest, body.own ? M.Wr.SANE : M.Wr.WIDE);
  }
  // what is worn over that build (worn-wrap.js), and what grows on it or hangs loose from it (way)
  let wrap = null;
  const wrapped = () => { if (view && wrap?.view !== view) wrap = M.Wr.createWrap(M.THREE, view, away); return wrap; };
  const fitted = async root => { if (view?.base?.pose && M) await wrapped().prepare(root, () => slicer.yield()); };       // before a piece is put on
  function overBuild(moving = false) {
    const v = view;
    if (!v?.base || !M || (!v.base.pose && !wrap)) return;
    if (idle.rig?.posed) idle.rig.neutral();
    wrapped().lay(v.base.pose, buildWas || shape, moving);
    idle.rig?.forget(); idle.rebind = true;                      // the bones were posed afresh
    if (idle.active && idle.amp > 0 && idle.holds === 0 && idleBind()) idle.rig.apply(idle.clock, M.I.ease(idle.amp));
  }
  // the body that stands there takes another build. moving: a slider is on its way: where the clothes take long they come
  // when it rests, and hair and loose things as well
  let buildJob = 0, buildRest = 0, stoodAs = '';                 // (stoodAs: the build the pose was last worked out for)
  async function reBuild(w, moving = false) {
    const body = bodyNow(w), word = M.Bd.wordOf(body), job = ++buildJob, v = view;
    clearTimeout(buildRest);
    if (!base || !v?.renderer || charBusy) return;
    if (word !== buildWas) {
      const files = await filesOf(body);
      if (job !== buildJob || v !== view || w !== who || !base || charBusy) return;
      buildWas = word;
      if (idle.rig?.posed) idle.rig.neutral();
      v.setPose(word ? builtAs(body, files) : null, false);
      if (moving && wrapped().ms > 45) { idle.rig?.forget(); idle.rebind = true; } else overBuild(moving);
      if (moving) redraw();
    }
    const rest = () => { if (v !== view || !base || charBusy) return; overBuild(); if (stoodAs === buildWas) return; stoodAs = buildWas; pose(true); afterChange(); };
    if (moving) buildRest = setTimeout(rest, 120); else rest();
  }
  // the Body shape sliders (worn.js): the body they show ({own, whole, parts}, host.bodyLive), null: as the save and its edits
  // have it. ready: what is worn is looked over before the first one moves
  function tryBody(body) {
    trying = body && who ? {who, body} : null;
    if (M && who && base && !charBusy) reBuild(who, !!body).catch(() => {});
  }
  async function readyBody() {
    if (!M || !view?.base) return;
    for (const s of [...view.slots.values()]) if (s.bound && view) await wrapped().prepare(s.root, () => slicer.yield());
  }
  // EXTRAS: other tattoos on the body that stands there, or another skin or build, without making it again
  async function reInk(w) {
    if (base && view?.renderer && !charBusy && buildNow(w) !== buildWas) await reBuild(w);
    const inks = inkNow(w), tone = toneNow(w);
    if (base && view?.renderer && tone !== toneWas) { toneWas = tone; inSkin(view.base.root, cache.get(base.key)?.tones); redraw(); }
    if (!base || C?.npc || inks === inkKey) return;
    const job = charJob, pics = await M.Tt.load(w, inks.split(','));
    if (job !== charJob || w !== who || !base || !view?.renderer || inks !== inkNow(w)) return;
    inkKey = inks; inked = pics;
    M.Tt.ink(M.THREE, view.base.root, bodyLayer, w, pics, {small: smallInk()});
    syncBar();
    redraw();
  }

  // the files a person is made of: the hair's (viewer-npc.js: up to two of them), as template() is asked for it
  const strandsOf = c => c.hairs || (c.hair ? [{slot: 'base-hair', src: c.hair}] : []);          // (EXTRAS: a person made of two files)
  const shapeSoon = (src, body) => Promise.race([body, inflight.get(fileKey(src))?.shaped.then(e => e || body) || body]);
  const hairFile = (c, x, body, o) => { const hd = x.src.hd && c.hairs && !phone(); return [hd ? x.src.hd : M.S.tiersFor(x.src, 'web')[0].src, hd ? 'hd' : 'web', {...o, ...(c.npc ? {onto: x.onto, body, full: x.full, wild: x.wild, turn: x.turn} : {})}]; };
  // the body's: the small one, which is there soon, and next the best, or that one at once when it was on the stage a moment ago
  function readyBodyOf(c) {
    const web = M.S.tiersFor(c.base, 'web')[0], best = hdWanted() ? M.S.tiersFor(c.base, quality, {hdplus: hdplus()}).pop() : null, next = best && best.tier !== 'web' ? best : null;
    return next && cache.has(fileKey(next.src)) ? next : {...web, next};
  }
  // a file fetched before its turn comes: template() finds it here
  const fetched = new Map();
  function early(src, tier, signal) {
    if (fetched.has(src.url) || cache.has(fileKey(src)) || !queue) return;
    const p = queue.get(src, {tier, priority: 1, signal});
    fetched.set(src.url, p);
    const gone = () => { if (fetched.get(src.url) === p) fetched.delete(src.url); };
    p.then(() => setTimeout(gone, 20000), gone);
  }
  // the clothes of somebody who isn't on the stage yet, one [id, entry] each. Not those that are made on the body they lie on
  function ahead(signal, kept) {
    return clothed(asked).filter(p => !slots.has(p.id) && drawable(p.id)).map(p => itemOf(p.id)).filter(it => !it.m3d.hair && !it.m3d.lent && it.part !== 'hair').map((it, i) => {
      const src = M.S.tiersFor(srcOf(it.m3d), 'web')[0].src, best = hdWanted() && !phone() && !rush() ? bestOf(it.m3d) : null;
      if (/[?&]src=lp&/.test(src.url)) return [it.id, null];
      if (best && best.tier !== 'web') early(best.src, 'hd', signal);
      return template(src, 'web', {signal, priority: i, item: clothOf(it)}).then(e => [it.id, {...hold(e, kept), tier: 'web'}], () => [it.id, null]);
    });
  }
  // EXTRAS: somebody the pointer rests on, or a finger has just come down on, is read in ahead, so picking them is quick. One at a time,
  // never with the browser's data saver on, and never while the stage itself is waiting for something
  let peekCtl = null, peeked = '', peekTimer = 0;
  async function peek(w, id) {
    const word = `${w}|${id}`;
    if (word === peeked || (w === who) === !id || paused || charBusy || rush() || !view?.renderer || !M?.N || globalThis.navigator?.connection?.saveData) return;
    const look = w === who ? M.N.lookId({id}) : npcNow(w);       // (no id: the other one of the two, as they are now)
    if (w === who && (!look || look === npcWant)) return;
    peeked = word; peekCtl?.abort();
    const {signal} = peekCtl = new AbortController(), v = view, n = look && (await npcIndex())?.[w]?.[look], own = charOf(w), c = n ? M.N.charFor(own, n) : w !== who && own;
    if (!c || signal.aborted || v !== view) return;
    const {src, tier} = readyBodyOf(c), body = template(src, tier, {signal, priority: 4, kind: 'base'}), head = shapeSoon(src, body), hairs = strandsOf(c).map(x => template(...hairFile(c, x, head, {signal, priority: 5})));
    await Promise.allSettled([body, ...hairs]);
    if (peeked === word) peeked = '';
  }
  const overPerson = e => {
    clearTimeout(peekTimer);
    const down = e.type === 'pointerdown', two = e.target.closest?.('[data-wdx-who]')?.dataset.wdxWho;
    if (two && two !== who) { if (down) peek(two).catch(() => {}); else if (e.pointerType === 'mouse') peekTimer = setTimeout(() => peek(two).catch(() => {}), 90); return; }
    // (a finger on a card may just be scrolling: only the button counts)
    const at = e.target.closest?.(`[data-act="cl-use"], [data-act="ns-use"]${down ? '' : ', .ns-card'}`), b = at && (at.matches('[data-act]') ? at : at.querySelector('[data-act="ns-use"], [data-act="cl-use"]')), {who: w, id} = b?.dataset || {};
    if (!id || b.disabled) return;
    if (down) peek(w, id).catch(() => {}); else if (e.pointerType === 'mouse') peekTimer = setTimeout(() => peek(w, id).catch(() => {}), 90);
  };

  // a pause in which the page can answer, without waiting for the next frame
  const nextTask = () => new Promise(r => setTimeout(r));
  // ---- the character
  async function setCharacter(w, opts = {}) {
    const cj = ++charJob;
    try { return await makeCharacter(w, opts, cj); } finally { if (charBusy === cj) charBusy = 0; if (cj === charJob) { if (view?.held) { view.held = false; view.render(); } if (swapping) { swapping = false; busy(); view?.render(); } } }
  }
  async function makeCharacter(w, {shape: sh = ''} = {}, cj = charJob) {
    if (w !== 'lucia' && w !== 'jason') return;
    const same = w === who && sh === shape && base && view?.renderer && !view.held && npcNow(w) === npcWant;
    const drawn = base ? who : '';
    who = w; shape = sh;
    if (same) { await reInk(w); emit('viewer:ready', {who}); return; }
    lookOver();
    if (!el || paused) return;
    C = charOf(w);
    if (!C) {
      const m = host.models3d?.();
      if (!m && host.loadModels3d) { waitModels = w; note(t('Loading the 3D model…')); try { host.loadModels3d(); } catch { /* the page says why */ } }
      else if (m && !m.manifest && !m.failed && !m.error) { waitModels = w; note(t('Loading the 3D model…')); }   // on its way already
      else if (m?.failed || m?.error) note(t('Couldn’t get the model. Check your internet connection and try again.'), true);
      return;
    }
    waitModels = null;
    charBusy = cj;
    if (!(await ensureView())) return;
    // the NPC's own model in place of the player's, when the assets have it
    const nid = npcWant = npcNow(w), build = bodyNow(w);
    toneWas = toneNow(w); buildWas = M.Bd.wordOf(build);
    if (nid) {
      const n = (await npcIndex())?.[w]?.[nid];
      if (w !== who || cj !== charJob) return;                  // another character was asked for meanwhile
      C = M.N.charFor(C, n) || C;
    }
    const v = view;
    const job = ++dressJob;
    dressCtl?.abort(); cancelHd();
    for (const l of loading.values()) l.ctl.abort();
    loading.clear();
    dressCtl = new AbortController();
    const signal = dressCtl.signal;
    swapping = !!v.base && drawn === w && !gated;
    if (swapping) busy(); else ghost(true);
    note('');
    let done = () => {};
    try { done = (await host.guard?.('wardrobe')) || done; } catch { /* never in the way */ }
    const kept = [];                                             // EXTRAS (hold)
    try {
      const {THREE, S, L} = M;
      const first = readyBodyOf(C), shapes = filesOf(build);
      const strands = strandsOf(C);
      const body = template(first.src, first.tier, {signal, priority: -10, kind: 'base'}).then(e => hold(e, kept));
      const head = shapeSoon(first.src, body);
      head.catch(() => {});
      const skin = C.npc ? ownBody(first.tier) : null;                // (their body may need the character's own skin: skinBody)
      if (skin) template(skin, first.tier === 'web' ? 'web' : 'hd', {signal, priority: -9, kind: 'base'}).then(e => hold(e, kept)).catch(() => {});
      // meanwhile: whatever their body lacks, where what is worn lies on it, and their tattoos
      const read = async () => { await Promise.all([host.tattoosReady?.(), M.Tt.ready()]); const inks = inkNow(w); return [inks, await M.Tt.load(w, inks.split(','))]; };
      const ready = body.then(async e => {
        if (first.next && !phone() && !rush()) early(first.next.src, 'hd', signal);
        if (strands.length && away.on) headSent(headOf(e.root, /\/jason\//.test(e.url) ? 'jason' : 'lucia'));
        await skinBody(e, first.tier, signal).catch(x => { if (isAbort(x)) throw x; });
        if (buildWas) await wrapped()?.ahead(e.root, [...slots.values()].filter(s => !s.item.m3d.hair).map(s => cache.get(s.key)?.root).filter(Boolean), () => slicer.yield());
      }), marks = read();
      ready.catch(() => {}); marks.catch(() => {});
      // what the other one of the two wears comes with them, not after them
      const dressed = drawn === w ? [] : ahead(signal, kept);
      const hairs = Promise.all(strands.map(x => template(...hairFile(C, x, head, {signal, priority: -5})).then(e => hold(e, kept)).catch(e => { if (isAbort(e)) throw e; return null; })));
      hairs.catch(() => {});
      // (the hair takes longest: on a computer they are dressed while it is still being laid)
      const eb = await body;
      await (phone() ? hairs : Promise.all(strands.map(x => { const [src, , {onto, turn}] = hairFile(C, x, head, {}); return inflight.get(fileKey(src, onto, turn))?.here; })));
      const [files] = await Promise.all([shapes, ready]);
      let [inks, pics] = await marks;
      if (inks !== inkNow(w)) [inks, pics] = await read();
      if (cj !== charJob || v !== view) throw abortErr();
      const worn = new Map();                                     // what they wear stays on, in the quality it has
      for (const [id, s] of slots) { const e = cache.get(s.key); if (e) { hold({key: s.key}, kept); worn.set(id, {...e, key: s.key, tier: s.tier}); } }
      if (dressed.length) {
        const all = await Promise.race([Promise.all(dressed), new Promise(r => setTimeout(r, 1500, []))]);
        if (cj !== charJob || v !== view) throw abortErr();
        for (const [id, e] of all) if (e) worn.set(id, e);
      }
      // put together while the last picture stays, a step a frame, so the page answers meanwhile
      const breath = async () => { await nextTask(); if (cj !== charJob || v !== view || !v.renderer) throw abortErr(); };
      swapping = false;
      v.held = true; stance.rel = null;
      clearAll();
      inkKey = inks; inked = pics;
      const U = L.pieceUniforms(THREE, {scalp: true});
      U.sgBrow.value = who === 'lucia' && !C.npc ? 1 : 0; L.ownColours(THREE, U, who, C, live?.body);
      const obj = instance(eb, U, {base: true});
      v.useBase(obj, {meshLayers: C.layers || {}});
      base = {key: eb.key, tier: first.tier, uniforms: U, src: C.base};
      putBrows(eb);
      await breath();
      if (sh) await applyShape(sh);
      else if (buildWas) v.setPose(builtAs(build, files), false);
      stoodAs = buildWas;
      stance.key = null; stance.feet = ''; stance.floor = v.ground ? v.ground.position.y : null; stance.y0 = v.base.root.position.y;
      pose(true, true);
      framed = true;
      camera(cam.preset, {instant: true});                       // (as they stand barefoot, whoever it is)
      await breath();
      stance.rel = null;
      want = clothed(asked);
      for (const p of want) {
        const e = worn.get(p.id), item = e && itemOf(p.id), m = item?.m3d;
        if (!m || m.lent || !drawable(p.id) || ![m.web, m.hd, m.hdp].some(x => x?.url === e.url)) continue;
        if (view.base.pose) await fitted(e.root);              // (looked at already, above)
        if (cj !== charJob || v !== view) throw abortErr();
        if (!slots.has(p.id)) dressOne({...p, item}, e, e.tier, true);
      }
      await breath();
      pose(true);
      const ehs = await hairs;
      if (cj !== charJob || v !== view) throw abortErr();
      const own = strands.map((x, i) => ({slot: x.slot, entry: ehs[i], tier: 'web', only: x.only})).filter(x => x.entry);
      if (own.length) putBaseHair(own, {fade: false});
      await breath();
      pose();
      await breath();
      gate(); if (slots.size) hairCover();
      v.cull(false); layering(); coverSoon();
      perf.bytesDirty = true;
      syncBar();                                                 // (EXTRAS: whether there's a tattoo to look at)
      v.held = false; v.render();
      gated = false; ghost(false); gate(); busy();
      emit('viewer:ready', {who});
      charBusy = 0;
      if (want.length) await dressNow(want, ++dressJob);         // the list as it is now
      requestAnimationFrame(() => requestAnimationFrame(() => done()));
      startHd();
      if (!asNow(w)) onHostUpdate();                             // EXTRAS: another look or skin was picked while this one was on its way
    } catch (e) {
      done();
      if (isAbort(e)) return;
      ghost(false);
      note(t(e?.code === 'offline' || e?.code === 'none' ? 'Couldn’t get the model. Check your internet connection and try again.' : 'The 3D viewer couldn’t start in this browser.'), true);
      emit('error', {module: NAME, code: e?.code || 'base', detail: String(e?.message || e)});
    } finally { letGo(kept); }
  }
  function clearAll() {
    endPreview(true);
    for (const s of slots.values()) unpin(s.key);
    for (const h of baseHair) unpin(h.key);
    if (base) unpin(base.key);
    lookCtl?.abort(); lk = null;
    slots.clear(); baseHair = []; base = null; lit = null;
    view?.clear();
    perf.bytesDirty = true;
  }
  async function applyShape(name) {
    const url = name && C?.poses?.[name];
    let pose = null;
    if (url) {
      try {
        const r = await fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', signal: AbortSignal.timeout?.(15000)});
        if (r.ok) pose = await r.json();
      } catch { /* the story's shape stays */ }
    }
    view?.setPose(pose, false);
  }
  // EXTRAS: Lucia's eyebrows, grown over the stubble her skin is painted with (viewer-brow.js); kept with her body's file
  async function browsOf(root) {
    const {THREE, H, V, L} = M, o = await M.Br.growBrows(THREE, root, L.isSkin, {yieldFn: () => slicer.yield()});
    if (!o) return null;
    await H.buildAll(THREE, o, {shared: hairShared, msaa: false, lamps: {U: live.lamps.U, PARS: M.La.PARS}, tier: 'hd', phone: phone()});
    o.traverse(x => { if (x.geometry) x.geometry.userData.sgBrow = 2; });
    V.shareTree(o);
    return o;
  }
  function putBrows(e) {
    if (view.slots.has('base-brow')) view.removeSlot('base-brow', false);
    if (e.brows) view.putSlot('base-brow', instance({root: e.brows}, M.L.pieceUniforms(M.THREE)), {defer: true});
  }
  // the default hair: one file (web, hd) or scalp and face files (HD+); nodes a worn hair piece covers stay hidden
  function putBaseHair(list, {fade = true} = {}) {
    const {THREE, L} = M, olds = baseHair, ins = [];
    const next = list.map(({slot, entry, tier, only}) => {
      const U = L.pieceUniforms(THREE), key = fade ? `${slot}#n` : slot;
      if (fade) U.sgFade.value = 0;
      const made = instance(entry, U);
      made.traverse(o => { if (o.userData?.sgHair) Object.assign(o.userData, {sgRamp: M.N.rampFor(C?.ramps, o.userData.sgHair, slot === 'base-cut', o.geometry?.userData?.sgTold), sgPerson: !!C?.npc}); });       // EXTRAS: the person's own colours
      view.putSlot(key, made, {defer: true});
      ins.push(U);
      return {slot, key: entry.key, slotKey: key, tier, uniforms: U, only};
    });
    baseHair = next;
    hairCover();
    if (!fade) { for (const h of olds) { if (!next.some(n => n.slotKey === h.slotKey)) view.removeSlot(h.slotKey, false); unpin(h.key); } view.render(); return Promise.resolve(); }
    return crossFade(ins, olds.map(h => h.uniforms)).then(() => {
      for (const h of olds) { view?.removeSlot(h.slotKey, false); unpin(h.key); }
      for (const h of next) { view?.renameSlot(h.slotKey, h.slot); h.slotKey = h.slot; }
      view?.render();
    });
  }
  // the default hair's strands under a worn piece's (a hairstyle replaces the scalp hair, keeps brows and lashes)
  function hairCover() {
    if (!view) return;
    const covered = new Set();
    for (const [k, s] of slots) {
      if (!s.item?.m3d?.hair || s.hidden || k.endsWith('#hd')) continue;
      const under = M.Hs?.UNDER.includes(k);                    // (a cut that leaves the crown bare: the character's own short hair stays under it)
      view.slots.get(k)?.root.traverse(o => { if (o.userData?.sgHair && !under) covered.add(o.userData.sgHair); });
    }
    if (pv?.key && view.slots.get(pv.key)) view.slots.get(pv.key).root.traverse(o => { if (o.userData?.sgHair) covered.add(o.userData.sgHair); });
    const scalp = baseHair.some(h => h.scalp && !h.fading);
    // sgHidden as well as visible: the layer culling sets every mesh's visible from sgHidden
    for (const h of baseHair) view.slots.get(h.slotKey)?.root.traverse(o => {
      if (!o.userData?.sgHair) return;
      const show = !covered.has(o.userData.sgHair) && !(scalp && !h.scalp && o.userData.sgHair === 'hair' && !o.userData.sgStray) && (!h.only || h.only.includes(o.userData.sgHair));
      o.visible = show; o.userData.sgHidden = !show;
    });
    view.slots.get('base-brow')?.root.traverse(o => { if (o.userData?.sgHair) o.visible = !(o.userData.sgHidden = covered.has('brows')); });
    attachLoose();
    dyeNow();
    scalpSoon();
  }
  // another colour on the hair shown: {hair, beard}, each '#rrggbb' or null for the file's own (the barber's colours are
  // a shade of their own in the game, not part of a hairstyle's file). Kept for what is put on later
  // (top: only the hair on top has it: shaved or faded sides stay as they grow)
  let dyed = {hair: null, beard: null, top: false};
  const CLOSE = 0.012, SHAVEN = 0.0025, close = (o, person = C?.npc) => hairKind(o) === 'hair' && o.geometry?.userData?.sgLong < (person ? SHAVEN : CLOSE);      // (hair cut to the skin, metres: it shows through)
  const onTop = () => { let long = false, short = false; if (dyed.top) for (const [k, s] of view.slots) if (!k.startsWith('base-')) s.root?.traverse(o => { if (hairKind(o) === 'hair') { long ||= o.geometry?.userData?.sgLong > 0.02; short ||= close(o); } }); return long && short; };
  const DYE = 0.42;                              // a swatch shows hair in light; the strands themselves are darker
  // a strong colour is taken darker still: lit, a red as light as a blonde glows
  const tone = (x, k) => { if (!x) return null; const c = new M.THREE.Color(x), hi = Math.max(c.r, c.g, c.b); return c.multiplyScalar(k * (hi ? 1 - 0.5 * (hi - Math.min(c.r, c.g, c.b)) / hi : 1)); };
  const isDye = x => /^#[0-9a-f]{6}$/i.test(x || '');
  // Jason's buzz cuts ship as brows; so does the stubble of his own head (own), which keeps its colour
  const hairKind = (o, own) => { const k = o.userData?.sgHair; return k === 'beard' ? 'beard' : k === 'hair' || (!own && k === 'brows' && o.geometry?.userData?.sgBrow === 0) ? 'hair' : ''; };
  function dye(o = {}) {
    dyed = {hair: isDye(o.hair) ? o.hair : null, beard: isDye(o.beard) ? o.beard : null, top: !!o.top};
    if (!view?.renderer) return;
    dyeNow(); scalpKey = ''; scalpNow(); view.render();
  }
  function dyeNow() {
    if (!M || !view) return;
    const top = onTop(), rgb = {hair: tone(dyed.hair, DYE), beard: tone(dyed.beard, DYE)}, lum = m => m[0] * 0.2126 + m[1] * 0.7152 + m[2] * 0.0722;
    const brown = m => { const w = [m[0], m[1] * 0.8, m[2] * 0.66], k = 0.7 * lum(m) / Math.max(1e-6, lum(w)); return {r: w[0] * k, g: w[1] * k, b: w[2] * k}; };      // (as viewer-hair.js warms the rest)
    // EXTRAS: a part of a style whose file leaves its colour out (all but black and without a hue: the game tints it)
    // takes the rest's, or a brown head has a black ponytail. The character's own hair is up to three files, one style
    const styles = new Map(), of = slot => (slot.startsWith('base-') ? 'base-' : slot);
    for (const [slot, s] of view.slots) s.root?.traverse(o => { if (o.material?.uniforms?.sgDye) { const k = of(slot); if (!styles.has(k)) styles.set(k, []); styles.get(k).push([o, slot]); } });
    for (const all of styles.values()) {
      const main = all.map(([o]) => o).filter(o => o.userData?.sgHair === 'hair' && o.geometry?.userData?.sgTold).map(o => o.geometry.userData.sgMean).sort((a, b) => lum(b) - lum(a))[0];      // (white strands say nothing)
      for (const [o, slot] of all) {
        const u = o.material.uniforms.sgDye, k = hairKind(o, slot === 'base-hair'), m = o.geometry?.userData?.sgMean;
        const none = main && k === 'hair' && m && lum(m) < 0.008 && Math.max(...m) - Math.min(...m) < lum(m) * 0.2 && lum(main) > lum(m) * 3;
        const short = close(o), mine = short && k === 'hair' && top ? null : rgb[k];
        const ramp = mine ? null : o.userData.sgRamp, c = mine || (none && !ramp ? brown(main) : null);           // (a colour picked for it goes first)
        if (c && m) u.value.set(c.r, c.g, c.b, Math.max(1e-4, lum(m)) / (mine && short ? (who === 'lucia' ? 2.6 : 1.6) : 1));
        else u.value.set(0, 0, 0, 0);
        M.H.setRamp(M.THREE, o, ramp, o.userData.sgPerson);
        o.userData.sgRoot = ramp ? ramp[0].map((x, i) => (x + ramp[1][i]) / 2) : null;
      }
    }
  }
  // the skin under the hair shown, darkened towards the hair's colour where strands start (viewer-look.js scalpShade)
  let scalpKey = '', scalpTimer = 0;
  function scalpSoon() { clearTimeout(scalpTimer); scalpTimer = setTimeout(scalpNow, 30); }
  // fair hair darkens the skin under it less. Under a crop the skin is as good as hair itself: of its colour, and all of it
  const shade = (fair, crop) => (1 - 0.55 * fair) * (1 - crop) + 2.5 * crop, cropped = long => 1 - M.THREE.MathUtils.smoothstep(long, 0.012, 0.02);
  const CROP = [1, 0.97, 0.94];                               // (a trace of the skin comes through)
  function scalpNow() {
    if (!view?.renderer || !base) return;
    const worn = [], brows = [], seen = new Set(), top = onTop();
    const add = (root, own) => root?.traverse(o => {
      const g = o.geometry, at = g?.userData?.sgRoots, k = o.userData?.sgHair;
      if (!at || !k || o.userData.sgHidden || o.visible === false || seen.has(at)) return;
      seen.add(at);
      if (g.userData.sgBrow) { if (g.userData.sgBrow === 1) brows.push({points: at}); return; }
      // the thinned tiers keep a share of the strands: each stands for more of them. A beard shades less than a scalp
      const all = g.userData.sgLod?.strands || at.length / 3;
      // the skin takes one colour: under dyed hair, stubble in its own colour would get the dye's (a blue lip)
      if (k === 'beard' && (dyed.hair || base.uniforms.sgEven?.value)) return;                             // (the game's people have the skin under their beards painted)
      if (dyed.hair && own) return;
      worn.push({points: at, most: close(o) ? (dyed.hair && !top ? 0.9 : who === 'lucia' ? 0.62 : 0.3) : 1, scale: (all / (at.length / 3)) * (k === 'beard' ? 0.07 * (all < 8000 ? 3 : 1) : 1), strands: k === 'beard' ? 0 : all, fair: o.userData.sgRamp && !dyed.hair ? M.H.lightOf(o.userData.sgRamp).fair : 0, mean: o.userData.sgRoot || g.userData.sgMean, n: k === 'beard' ? 0 : at.length, over: g.userData.sgOver,
        crop: base.uniforms.sgEven?.value && k !== 'beard' ? cropped(g.userData.sgLong) : 0, all: (o.material?.uniforms?.sgRamped?.value.x ? o.material.uniforms.sgRamp.value[0].toArray() : g.userData.sgMean?.map(x => x * 2))?.map(x => x * (o.material?.uniforms?.sgTone?.value ?? 1))});
    });
    for (const [slot, s] of view.slots) add(s.root, slot === 'base-hair');
    const key = `${base.key}|${[...worn, ...brows].map(w => aid(w.points)).join()}`;
    if (key === scalpKey) return;
    scalpKey = key;
    const most = worn.filter(w => w.n).sort((a, b) => b.n - a.n)[0] || worn[0], shaven = !!C?.npc && most?.most < 1, crop = !shaven && most?.crop && M.L.onSkin(M.THREE, view.base.root, most.points) > 0.8 ? most.crop : 0;
    // (a cut of few strands: each stands for more)
    const few = Math.max(1, Math.min(3, 24000 / Math.max(1, worn.reduce((n, w) => n + w.strands, 0))));
    for (const w of worn) w.scale *= shade(w.fair, w.n ? crop : 0) * (w.strands ? few : 1);
    M.L.scalpShade(M.THREE, view.base.root, worn, {crop, fore: base.uniforms.sgEven?.value && !shaven ? base.uniforms.sgFore.value : null, line: base.uniforms.sgEven?.value > 1.5 ? M.L.hairline(who) : null, whole: who === 'lucia'});
    M.L.scalpShade(M.THREE, view.base.root, brows, {attr: 'sgbrow', ...M.L.BROW});
    if (most && base.uniforms.sgScalpCol) {
      // (under hair cut to the skin: of the dye itself, or as grey as stubble looks)
      const skin = most.most < 1, dye = dyed.hair && !top, k = !skin ? [0.75, 0.6, 0.5] : dye ? [0.85, 0.85, 0.85] : [0.6, 0.6, 0.6];
      const c = (dye ? tone(dyed.hair, 1).toArray() : most.mean).map((x, i) => x * k[i]), own = !dyed.hair && crop && most.all;
      base.uniforms.sgScalpCol.value.setRGB(...c.map((x, i) => (own ? x + (own[i] * CROP[i] - x) * crop : x)));
      base.uniforms.sgCrop.value = (skin && dye) || shaven ? 1 : crop;       // (a shaved head: a shadow of the hair all over it, no more)
    }
    view.render();
  }

  // ---- dressing
  // exactly these pieces ([{id, state, hidden}]): web tier first, what is no longer worn comes off when what replaces it
  // is drawn (so nothing flashes bare), HD after. Answers when the web tier is on screen
  async function dress(pieces = []) {
    const seen = new Set();
    asked = (Array.isArray(pieces) ? pieces : []).filter(p => p && HEX8.test(p.id || '') && !seen.has(p.id) && seen.add(p.id)).map(p => ({id: p.id, hidden: !!p.hidden}));
    want = clothed(asked);
    gate();
    // pieces the list hasn't got yet (other characters'): put on once the page has added them
    const mine = asked, w = who, more = host.needPieces?.(w, mine.map(p => p.id));
    if (more && await more && asked === mine && who === w) return dress(pieces);
    if (more && asked !== mine) return;
    if (!base || !view?.renderer || charBusy) return;           // a model being made dresses itself when drawn
    lookCtl?.abort(); hideLook();
    const job = ++dressJob;
    return dressNow(want, job);
  }
  const loading = new Map();                     // id -> {ctl, promise}: web loads of pieces being put on
  // ---- nobody is shown bare (viewer-dress.js): what an outfit leaves uncovered gets plain underwear or clothes, on the stage only.
  // Until what is worn covers, the canvas isn't shown and the outline of a person stands there
  const broken = new Set();                      // pieces whose file didn't come: they cover nothing
  const pieceOf = id => { const g = chars()?.items?.[who]?.[id], it = itemOf(id); return {id, slot: g?.slot || it?.part || '', name: g?.n || '', layer: it?.m3d?.layer || ''}; };
  const drawable = id => !broken.has(id) && !!itemOf(id)?.m3d?.web && !underSkin(id);
  function clothed(list, {plus = [], minus = []} = {}) {
    if (!M?.D || !chars()) return list;
    const on = list.filter(p => !p.hidden && !minus.includes(p.id) && drawable(p.id)).map(p => pieceOf(p.id));
    const own = !C?.npc && !npcWant && !npcNow(who);            // (nobody else on the stage, asked for or on the way)
    const add = M.D.fills(who, [...on, ...plus.map(pieceOf)], own).filter(drawable);
    return [...list.filter(p => !(p.hidden && add.includes(p.id))), ...add.map(id => ({id, hidden: false, plain: true}))];
  }
  const shownIds = (but = null) => [...slots.values()].filter(s => !but?.has(s.id) && !view?.slots.get(s.id)?.hidden && !s.hidden).map(s => s.id).concat(pv?.key === 'preview' ? [pv.id] : []);
  const bare = () => !!base && !lk && !!M?.D && !M.D.covered(who, shownIds().map(pieceOf)).all;
  let gated = false;
  function gate() {
    const on = bare();
    if (on === gated) return;
    gated = on;
    if (dom.canvas) dom.canvas.style.visibility = on ? 'hidden' : '';
    if (base) ghost(on);
  }
  // the plain pieces again after something was hidden, shown, previewed or didn't load
  async function reclothe(o) {
    const next = clothed(asked, o), ids = l => l.map(p => p.id).join();
    if (ids(next) === ids(want)) { gate(); return; }
    want = next;
    if (base && view?.renderer && !charBusy) await dressNow(want, ++dressJob);
  }
  async function dressNow(list, job) {
    const v = view;
    const drawnList = [...slots.values()].map(x => ({id: x.id, hidden: !!x.hidden}));
    const plan = dressPlan(drawnList, [...loading.keys()], list, drawable);
    let changed = false;
    for (const [id, hidden] of plan.hide) { const sl = slots.get(id); if (sl) { sl.hidden = hidden; v.setHidden(id, hidden, false); changed = true; } }
    // a piece taken off before it arrived: its load stops (the fetch too, when nothing else wants the file)
    for (const id of plan.stop) { loading.get(id)?.ctl.abort(); loading.delete(id); changed = true; }
    const gone = plan.gone.map(id => [id, slots.get(id)]);
    const adds = plan.add.map(id => ({...list.find(p => p.id === id), item: itemOf(id)}));
    const waits = plan.wait.map(id => loading.get(id).promise);
    // a previewed piece being put on: the preview stays until the piece itself is drawn (no frame of the old piece)
    if (pv && adds.some(p => p.id === pv.id)) { pv.handoff = true; clearTimeout(pv.endTimer); }
    if (!gone.length && !adds.length && !waits.length) { if (changed) afterChange(); handoffDone(); startHd(); busy(); return; }
    adds.sort((a, b) => partRank(a.item.part) - partRank(b.item.part));
    const prog = progress = {loaded: 0, total: adds.length + waits.length};
    emitProgress();
    busy();
    const takeOff = () => {
      // only what nobody wants now: a newer dress() may want a piece this one was replacing (stillGone)
      const off = new Set(stillGone(gone.map(([id]) => id), want));
      for (const [k, sl] of gone) { if (!off.has(k) || slots.get(k) !== sl) continue; v.removeSlot(k, false); slots.delete(k); unpin(sl.key); if (lit === sl.id) lit = null; }
      // what lay under a piece that is gone is bare again now, not when the next comparison is done (or it is a hole)
      if (gone.length) v.base?.root.traverse(o => { if (o.userData.sgCover) o.userData.sgCover = o.userData.sgShow = null; });
      gone.length = 0;
      handoffDone();
      afterChange();
    };
    if (!adds.length && !waits.length) { takeOff(); if (job === dressJob) startHd(); busy(); return; }
    // what comes off goes when the new pieces are drawn, or after a moment at the latest
    // (not while nothing else covers her or him yet)
    const late = setTimeout(() => { if (M.D.covered(who, shownIds(new Set(gone.map(([id]) => id))).map(pieceOf)).all) takeOff(); }, 1200);
    let done = () => {};
    try { done = (await host.guard?.('wardrobe')) || done; } catch { /* never in the way */ }
    const fresh = adds.map((p, i) => {
      const ctl = new AbortController();
      const promise = putOn(p, i, ctl.signal).finally(() => { if (loading.get(p.id)?.ctl === ctl) loading.delete(p.id); });
      loading.set(p.id, {ctl, promise});
      return promise;
    });
    // this dress()'s own count: a newer one starts its own, and an older one's loads never move it
    for (const pr of [...fresh, ...waits]) pr.catch(() => {}).finally(() => { if (progress === prog) { prog.loaded++; emitProgress(); } busy(); });
    await Promise.all([...fresh, ...waits].map(x => x.catch(() => {})));
    clearTimeout(late);
    if (v !== view) { done(); return; }
    if (job === dressJob) takeOff();
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
    if (job === dressJob) startHd();
    busy();
  }
  // the preview handed over to the piece now drawn: it goes (quietly, the piece is there)
  function handoffDone() { if (pv?.handoff && [...slots.values()].some(x => x.id === pv.id)) endPreview(true); }
  // the stage's small spinner while pieces load (after BUSY_DELAY, so a quick change never flashes it); the view keeps
  // the outfit as it was until the new pieces are drawn
  function busy() {
    const on = (loading.size > 0 || swapping) && !paused;
    if (!on) {
      clearTimeout(busyTimer); busyTimer = 0; if (dom.busy) dom.busy.hidden = true;
      if (prefetchIds && base) { const ids = prefetchIds; prefetchIds = null; queueMicrotask(() => prefetch(ids)); }
      return;
    }
    if (prefetchCtl) { prefetchCtl.abort(); prefetchCtl = null; prefetchIds = prefetchLast; }   // a piece is wanted now: the rest after it
    if (busyTimer || (dom.busy && !dom.busy.hidden)) return;
    busyTimer = setTimeout(() => { busyTimer = 0; if (dom.busy) dom.busy.hidden = !((loading.size > 0 || swapping) && !paused); }, BUSY_DELAY);
  }
  // the bytes of the pieces Browse shows, fetched ahead one at a time at the lowest priority, and only while nothing is
  // loading (a new list stops the last one's), so putting one on only parses it and the outfit's own loads never wait
  // behind them. Not on Simple quality, in Quick mode or with the data saver on
  let prefetchIds = null, prefetchLast = null;
  function prefetch(ids = []) {
    prefetchCtl?.abort(); prefetchCtl = null; prefetchIds = null; prefetchLast = ids;
    if (paused || !queue || !M || quality === 'simple' || (typeof navigator !== 'undefined' && navigator.connection?.saveData)) return 0;
    const srcs = [];
    for (const id of ids) {
      if (srcs.length >= PREFETCH_MAX) break;
      if (!HEX8.test(id || '') || slots.has(id) || loading.has(id)) continue;
      const it = itemOf(id), src = it?.m3d?.web ? M.S.tiersFor(srcOf(it.m3d), 'web')[0]?.src : null;
      if (src?.url) srcs.push(src);
    }
    if (!srcs.length) return 0;
    if (loading.size || !base) { prefetchIds = ids; return srcs.length; }   // after the outfit's own loads (busy() starts it)
    const ctl = prefetchCtl = new AbortController();
    (async () => {
      for (const src of srcs) {
        if (ctl.signal.aborted || loading.size) return;
        try { await queue.get(src, {tier: 'web', priority: 1000, signal: ctl.signal}); } catch { /* stopped or missing: never in the way */ }
      }
    })();
    return srcs.length;
  }
  // the first files of these pieces, to fetch ahead
  function files(ids = []) {
    if (!M || !base) return [];
    return ids.map(id => { const it = itemOf(id), src = it?.m3d?.web ? M.S.tiersFor(srcOf(it.m3d), 'web')[0]?.src : null; return src?.url; }).filter(Boolean);
  }
  // Quick mode (1.60.0): the 3D view goes (its memory, its loads) and dress() keeps only the list; off again, the view
  // is made again wearing what is wanted
  async function pause(on) {
    on = !!on;
    if (on === paused) return;
    paused = on;
    if (on) { prefetchCtl?.abort(); teardown(); ghost(false); note(''); pill(false); busy(); return; }
    if (who) { const w = who; who = ''; await setCharacter(w, {shape}); }
  }
  function dressOne(p, e, tier, more = false) {                 // (more: others follow at once)
    const v = view, {THREE, L} = M, U = L.pieceUniforms(THREE), obj = instance(e, U, {item: clothOf(p.item)});
    obj.userData.sgShoe = p.item.part === 'feet'; obj.userData.sgCloth = CLOTH.has(p.item.part);
    v.putSlot(p.id, obj, {tint: tintOf(p.item.m3d, obj), layer: p.item.m3d.layer || '', hides: hidesOf(p.item.m3d), defer: true});
    ctx.paint?.(p.id, obj, THREE);                         // the Fursuit part's own colours (ui/fursuit.js)
    const hidden = !!want.find(x => x.id === p.id)?.hidden;
    slots.set(p.id, {id: p.id, key: e.key, tier, uniforms: U, hidden, item: p.item, part: p.item.part});
    if (hidden) v.setHidden(p.id, true, false);
    if (lit === p.id) setRim(U, ACCENT);
    if (!more) afterChange();
  }
  // one piece's web file onto the body
  async function putOn(p, i, signal) {
    const v = view, {S} = M;
    try {
      const best = hdWanted() && !phone() && !rush() ? bestOf(p.item.m3d) : null;
      if (best && best.tier !== 'web') early(best.src, 'hd', signal);                                       // (its full file is on the way meanwhile)
      const e = await template(S.tiersFor(srcOf(p.item.m3d), 'web')[0].src, 'web', {signal, priority: i, item: clothOf(p.item), ...lentTo(p.item)});
      await fitted(e.root);
        if (signal.aborted || v !== view || !want.some(x => x.id === p.id) || slots.has(p.id)) return;   // a stale load never lands
      dressOne(p, e, 'web');
    } catch (e) {
      if (!isAbort(e)) emit('error', {module: NAME, code: e?.code || 'piece', detail: `${p.id}: ${String(e?.message || e)}`});
      if (!isAbort(e) && v === view) { broken.add(p.id); queueMicrotask(() => reclothe().catch(() => {})); }
    }
  }
  const partRank = p => { const i = PART_ORDER.indexOf(p); return i < 0 ? PART_ORDER.length : i; };
  // after pieces came or went: the game's layer masks, the default hair under a hairstyle, one frame
  let culling = false;
  function afterChange() {
    gate();
    hairCover();
    pose();
    perf.bytesDirty = true;
    if (culling || !view) return;
    culling = true;
    queueMicrotask(() => { culling = false; if (view?.base) { overBuild(); view.cull(false); layering(); coverSoon(); } view?.render(); });
  }
  // ---- clothes over clothes where the masks stop: the vertices of a piece (or of the body, not its hands and face)
  // that lie under the surface of a piece covering it (as the layer masks say who covers whom) are found in the files'
  // shared bind space: the nearest vertex of the outer piece within 3 cm, the inner one at most 2 cm under its surface
  // or anywhere above it, both surfaces facing the same way (not a lining facing the body), and not at the outer
  // piece's edge (a hem, a cuff, an open front). A triangle with all three
  // covered isn't drawn (Viewer.cull, sgCover). Once per pair of files, in slices; see-through outer pieces never hide.
  const COVER = Object.freeze({cell: 0.02, near: 0.03, side: 0.012, under: 0.02, facing: 0.5});
  // the largest patch closed (its share of the piece), how much of it may lie at an edge, and how much of it at least must
  // have the outer piece beside it (at most far away, side along the surface): a bare waist between a crop top and a skirt
  // is shut in by covered skin as well, with nothing over it (skin: the same for the body, which lies close under its clothes,
  // past small, a patch of a few vertices)
  const PATCH = Object.freeze({most: 0.12, edge: 0.12, over: 0.75, far: 0.06, side: 0.022, skin: 0.008, small: 16});
  const coverCache = new Map();
  let coverRun = 0, coverBusy = false, coverTimer = 0;
  let coverMiss = 0;
  function coverSoon() { clearTimeout(coverTimer); coverTimer = setTimeout(() => { coverTimer = 0; coverAll().catch(e => { coverBusy = false; if (e instanceof TypeError && coverMiss++ < 5) coverSoon();         // a piece was let go meanwhile: compare what is worn now
    else if (!isAbort(e)) emit('error', {module: NAME, code: 'cover', quiet: true, detail: String(e?.message || e)}); }); }, 30); }
  const attrIds = new WeakMap();
  let attrNext = 0;
  const aid = a => { if (!a) return 0; let x = attrIds.get(a); if (!x) attrIds.set(a, x = ++attrNext); return x; };
  const hk = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0;
  const seeThrough = m => [].concat(m.material || []).some(x => x && (x.transparent || x.alphaTest > 0 || x.opacity < 1));
  function meshesUnder(root, skip) {
    const out = [];
    const walk = o => { if (o !== root && skip.has(o)) return; if (o.isMesh && o.geometry?.index && o.geometry.getAttribute('position') && !o.userData.sgHair && !o.geometry.isInstancedBufferGeometry) out.push(o); for (const c of o.children) walk(c); };
    walk(root);
    return out;
  }
  // an outer piece in model space, all its meshes in one: the vertices with their normals, whether they lie on an open edge
  // and which arm moves them (armSide), in cells, and the triangles in cells. Kept with its first mesh
  // EXTRAS: the files of other characters' pieces are packed: their points are in numbers of the file's own, and only its bones
  // say how these get back into the space all files share. (Compared as they are, a jacket stood somewhere else than the
  // shirt under it, and the shirt came through it.) rest: each bone's inverse at rest, as the character's own body has it
  const flat = g => g.userData.sgFlat || g.getAttribute('position');       // (a piece laid over another build has new ones: worn-wrap.js)
  const packed = o => !(flat(o.geometry)?.array instanceof Float32Array), rests = new WeakMap();
  function spaceOf(o, Rinv) {
    const {THREE} = M, m = new THREE.Matrix4().multiplyMatrices(Rinv, o.matrixWorld), base = view?.base;
    if (!o.isSkinnedMesh || !base || !packed(o)) return m;
    let rest = rests.get(base);
    if (!rest) {
      rests.set(base, rest = new Map());
      base.root.traverse(x => { if (x.isSkinnedMesh && !packed(x)) x.skeleton.bones.forEach((k, i) => { if (k?.name && !rest.has(k.name)) rest.set(k.name, x.skeleton.boneInverses[i]); }); });
    }
    const i = o.skeleton.bones.findIndex((k, n) => rest.has(k?.name) && o.skeleton.boneInverses[n]);
    return i < 0 ? m : m.copy(rest.get(o.skeleton.bones[i].name)).invert().multiply(o.skeleton.boneInverses[i]).multiply(o.bindMatrix);
  }
  async function shellOf(list, Rinv) {
    const {THREE} = M, at = list.map(m => flat(m.geometry)), mats = list.map(m => (flat(m.geometry) ? spaceOf(m, Rinv) : new THREE.Matrix4()));   // EXTRAS: spaceOf
    if (at.some(a => !a)) throw abortErr();          // let go while the pieces were being compared: the next round has it
    const key = at.map((a, k) => `${aid(a)}:${mats[k].elements.map(x => x.toFixed(5)).join(',')}`).join('|'), made = at[0].sgShell ||= new Map();
    if (made.has(key)) return made.get(key);
    const n = at.reduce((k, a) => k + a.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), id = new Int32Array(n), side = new Uint8Array(n), edge = new Uint8Array(n), ix = [];
    const p = new THREE.Vector3(), q = new THREE.Vector3(), weld = new Map(), edges = new Map(), cells = new Map(), tris = new Map(), C = COVER.cell, D = SEEN.cell;
    for (let k = 0, from = 0; k < list.length; from += at[k].count, k++) {
      const g = list[k].geometry, nor = g.userData.sgFace || g.getAttribute('normal'), nm = new THREE.Matrix3().getNormalMatrix(mats[k]), arm = armSide(list[k]), all = g.userData.sgAll || g.index.array;
      if (arm) side.set(arm, from);
      for (let v = 0, i = from; v < at[k].count; v++, i++) {
        p.fromBufferAttribute(at[k], v).applyMatrix4(mats[k]).toArray(P, i * 3);
        if (nor) q.fromBufferAttribute(nor, v).applyMatrix3(nm).normalize().toArray(N, i * 3);
        const s = `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)},${Math.round(p.z * 1e4)}`;
        let w = weld.get(s); if (w == null) weld.set(s, w = weld.size); id[i] = w;
        const h = hk(Math.floor(p.x / C), Math.floor(p.y / C), Math.floor(p.z / C));
        let l = cells.get(h); if (!l) cells.set(h, l = []); l.push(i);
      }
      await slicer.yield();
      for (let t = 0; t < all.length; t += 3) {
        const o = [from + all[t], from + all[t + 1], from + all[t + 2]], t3 = ix.length / 3, lo = [0, 0, 0], hi = [0, 0, 0];
        for (let e = 0; e < 3; e++) {
          const a = id[o[e]], b = id[o[(e + 1) % 3]], s = a < b ? a * 4194304 + b : b * 4194304 + a;
          edges.set(s, (edges.get(s) || 0) + 1);
          const x = P[o[0] * 3 + e], y = P[o[1] * 3 + e], z = P[o[2] * 3 + e];
          lo[e] = Math.floor(Math.min(x, y, z) / D); hi[e] = Math.floor(Math.max(x, y, z) / D);
        }
        for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const h = hk(x, y, z); let l = tris.get(h); if (!l) tris.set(h, l = []); l.push(t3); }
        ix.push(...o);
      }
      await slicer.yield();
    }
    const open = new Uint8Array(weld.size);
    for (const [k, c] of edges) if (c === 1) { open[Math.floor(k / 4194304)] = 1; open[k % 4194304] = 1; }
    for (let i = 0; i < n; i++) edge[i] = open[id[i]];
    const S = {key, wide: list.some(packed), P, N, side, edge, id, cells, tris, ix: Uint32Array.from(ix), mark: new Int32Array(ix.length / 3).fill(-1), ray: 0};
    if (made.size > 2) made.clear();
    made.set(key, S);
    return S;
  }
  // EXTRAS: the files of other characters' clothes are made of larger triangles than the shops' are, and covered() looks for
  // the outer piece's points: more of them, a good centimetre apart, or a shirt comes through the middle of every triangle
  function denser(S) {
    if (!S.wide || S.more) return S.more || S;
    const {P, N, edge, ix} = S, Q = [], M3 = [], E = [], cells = new Map(), C = COVER.cell, n = P.length / 3;
    for (const [k, l] of S.cells) cells.set(k, l.slice());
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3, far = (i, j) => Math.hypot(P[i] - P[j], P[i + 1] - P[j + 1], P[i + 2] - P[j + 2]);
      const k = Math.min(16, Math.ceil(Math.max(far(a, b), far(b, c), far(c, a)) / 0.012));
      for (let i = 0; k > 1 && i <= k; i++) for (let j = 0; j <= k - i; j++) {
        const u = i / k, v = j / k, w = 1 - u - v;
        if (i === k || j === k || i + j === 0) continue;        // the corners are there already
        const at = [0, 1, 2].map(e => P[a + e] * u + P[b + e] * v + P[c + e] * w), h = hk(Math.floor(at[0] / C), Math.floor(at[1] / C), Math.floor(at[2] / C));
        let nor = [0, 1, 2].map(e => N[a + e] * u + N[b + e] * v + N[c + e] * w);
        const len = Math.hypot(...nor) || 1;
        nor = nor.map(x => x / len);
        const border = (!i && edge[b / 3] && edge[c / 3]) || (!j && edge[a / 3] && edge[c / 3]) || (i + j === k && edge[a / 3] && edge[b / 3]);
        let l = cells.get(h); if (!l) cells.set(h, l = []);
        l.push(n + E.length); Q.push(...at); M3.push(...nor); E.push(border ? 1 : 0);
      }
    }
    const join = (T, x, y) => { const z = new T(x.length + y.length); z.set(x); z.set(y, x.length); return z; };
    return S.more = {...S, P: join(Float32Array, P, Q), N: join(Float32Array, N, M3), edge: join(Uint8Array, edge, E), cells};
  }
  let byEdge = false;                                // the point covered() looked at last has an outer piece's edge near it
  function covered(S, x, y, z, nx, ny, nz) {
    const C = COVER.cell, cx = Math.floor(x / C), cy = Math.floor(y / C), cz = Math.floor(z / C), w = S.wide ? 1.6 : 1, R = Math.ceil(w), far = (COVER.near * w) ** 2;   // EXTRAS: w, other characters' clothes stand off further
    let best = -1, d2 = far;
    byEdge = false;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
      const l = S.cells.get(hk(cx + i, cy + j, cz + k));
      if (l) for (const v of l) {
        const e = (S.P[v * 3] - x) ** 2 + (S.P[v * 3 + 1] - y) ** 2 + (S.P[v * 3 + 2] - z) ** 2;
        if (e < far && S.edge[v]) byEdge = true;
        if (e < d2 && nx * S.N[v * 3] + ny * S.N[v * 3 + 1] + nz * S.N[v * 3 + 2] >= COVER.facing) { d2 = e; best = v; }
      }
    }
    if (best < 0) return 0;
    if (S.edge[best]) return 2;
    const d = (x - S.P[best * 3]) * S.N[best * 3] + (y - S.P[best * 3 + 1]) * S.N[best * 3 + 1] + (z - S.P[best * 3 + 2]) * S.N[best * 3 + 2];
    return d > -COVER.under && d2 - d * d < (COVER.side * w) ** 2 ? 1 : 0;
  }
  // whether an outer piece's surface (not its edge) lies in front of or behind this point, further off than covered() looks
  function besideShell(S, x, y, z, side) {
    const C = COVER.cell, R = Math.ceil(PATCH.far / C), cx = Math.floor(x / C), cy = Math.floor(y / C), cz = Math.floor(z / C);
    let best = -1, d2 = PATCH.far * PATCH.far;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
      const l = S.cells.get(hk(cx + i, cy + j, cz + k));
      if (l) for (const v of l) { const e = (S.P[v * 3] - x) ** 2 + (S.P[v * 3 + 1] - y) ** 2 + (S.P[v * 3 + 2] - z) ** 2; if (e < d2) { d2 = e; best = v; } }
    }
    if (best < 0 || S.edge[best]) return false;
    const d = (x - S.P[best * 3]) * S.N[best * 3] + (y - S.P[best * 3 + 1]) * S.N[best * 3 + 1] + (z - S.P[best * 3 + 2]) * S.N[best * 3 + 2];
    return d2 - d * d < side * side;
  }
  // a loose sleeve under a slim one: folds that stand out further than covered() looks come through as patches. Vertices
  // left over (cov 0) that hang together and are shut in by covered ones, away from the outer piece's edges (2), are
  // covered as well. Ends with 0 and 1 only
  function closePatches({id, ix}, cov, beside) {
    const n = cov.length, up = new Int32Array(n), weld = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) { if (weld[id[i]] < 0) weld[id[i]] = i; up[i] = weld[id[i]]; }
    const at = up.slice();                       // the vertices at one point are one
    const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    // narrow necks first: a vertex with most of its neighbours covered goes with them
    for (let n4 = 0; n4 < 4; n4++) {
      const near = new Uint16Array(n), on = new Uint16Array(n), hit = [];
      for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const a = at[ix[t + e]], b = at[ix[t + (e + 1) % 3]]; near[a]++; near[b]++; if (cov[b] === 1) on[a]++; if (cov[a] === 1) on[b]++; }
      for (let i = 0; i < n; i++) if (cov[i] === 0 && on[at[i]] * 2 >= near[at[i]] && near[at[i]] && beside(i)) hit.push(i);
      if (!hit.length) break;
      for (const i of hit) cov[i] = 1;
    }
    for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const a = ix[t + e], b = ix[t + (e + 1) % 3]; if (cov[a] !== 1 && cov[b] !== 1) up[top(a)] = top(b); }
    const shut = new Set();                      // patches with a covered vertex beside them (a button on an open front has none)
    for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const a = ix[t + e], b = ix[t + (e + 1) % 3]; if ((cov[a] === 1) !== (cov[b] === 1)) shut.add(top(cov[a] === 1 ? b : a)); }
    const all = new Map();
    for (let i = 0; i < n; i++) if (cov[i] !== 1) { const k = top(i), x = all.get(k) || [0, 0]; x[0]++; if (cov[i] === 2) x[1]++; all.set(k, x); }
    for (let i = 0; i < n; i++) if (cov[i] !== 1) { const x = all.get(top(i)), [size, edge] = x; x[2] ??= shut.has(top(i)) && size < n * PATCH.most && edge <= size * PATCH.edge ? [] : null; if (x[2]) x[2].push(i); else cov[i] = 0; }
    for (const [, , list] of all.values()) if (list) { const on = list.reduce((k, i) => k + (beside(i, list.length <= PATCH.small) ? 1 : 0), 0) >= list.length * PATCH.over; for (const i of list) cov[i] = on ? 3 : 0; }
    for (let i = 0; i < n; i++) if (cov[i] === 3) cov[i] = 1;
  }
  // whether a point is seen past the outer pieces: rays straight out of the surface and slanted up to SEEN.wide off it, as
  // far as SEEN.far. A point that stands out through an outer piece (a fold of a loose shirt under a slim jacket: its face
  // lies behind the point, at most SEEN.out away) is not seen: that piece is meant to cover it
  const SEEN = Object.freeze({cell: 0.02, far: 0.3, wide: 62, mid: 34, out: 0.07, points: 4, strip: 0.04});
  const CONE = (() => {
    const out = [[0, 0, 1]], ring = (deg, n, turn) => { const a = deg * Math.PI / 180; for (let i = 0; i < n; i++) { const b = (i + turn) / n * 2 * Math.PI; out.push([Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]); } };
    ring(SEEN.wide, 8, 0); ring(SEEN.mid, 6, 0.5);
    return out;
  })();
  function hits(S, ox, oy, oz, dx, dy, dz, far = SEEN.far, front = false) {       // (front: only faces turned towards the start)
    const C = SEEN.cell, P = S.P, ix = S.ix, ray = ++S.ray;
    let x = Math.floor(ox / C), y = Math.floor(oy / C), z = Math.floor(oz / C);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const ax = dx ? Math.abs(C / dx) : Infinity, ay = dy ? Math.abs(C / dy) : Infinity, az = dz ? Math.abs(C / dz) : Infinity;
    let tx = dx ? ((x + (sx > 0 ? 1 : 0)) * C - ox) / dx : Infinity, ty = dy ? ((y + (sy > 0 ? 1 : 0)) * C - oy) / dy : Infinity, tz = dz ? ((z + (sz > 0 ? 1 : 0)) * C - oz) / dz : Infinity;
    for (let at = 0; at < far;) {
      const l = S.tris.get(hk(x, y, z));
      if (l) for (const t of l) {
        if (S.mark[t] === ray) continue;
        S.mark[t] = ray;
        const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3;
        const ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2], fx = P[c] - P[a], fy = P[c + 1] - P[a + 1], fz = P[c + 2] - P[a + 2];
        const px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz;
        if (front ? det < 1e-12 : Math.abs(det) < 1e-12) continue;
        const qx = ox - P[a], qy = oy - P[a + 1], qz = oz - P[a + 2], u = (qx * px + qy * py + qz * pz) / det;
        if (u < 0 || u > 1) continue;
        const rx = qy * ez - qz * ey, ry = qz * ex - qx * ez, rz = qx * ey - qy * ex, w = (dx * rx + dy * ry + dz * rz) / det;
        if (w < 0 || u + w > 1) continue;
        const s = (fx * rx + fy * ry + fz * rz) / det;
        if (s > 0 && s < far) return true;
      }
      if (tx <= ty && tx <= tz) { at = tx; tx += ax; x += sx; } else if (ty <= tz) { at = ty; ty += ay; y += sy; } else { at = tz; tz += az; z += sz; }
    }
    return false;
  }
  function seenPast(shells, x, y, z, nx, ny, nz) {
    if (shells.some(S => hits(S, x, y, z, -nx, -ny, -nz, SEEN.out, true))) return false;
    // a frame round the normal
    const ax = Math.abs(nx) < 0.6 ? 1 : 0, ay = ax ? 0 : 1;
    let ux = ny * 0 - nz * ay, uy = nz * ax - nx * 0, uz = nx * ay - ny * ax; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux;
    for (const [a, b, c] of CONE) {
      const dx = ux * a + wx * b + nx * c, dy = uy * a + wy * b + ny * c, dz = uz * a + wz * b + nz * c;
      if (!shells.some(S => hits(S, x, y, z, dx, dy, dz))) return true;
    }
    return false;
  }
  // from the edge of what is hidden inwards, and near the outer pieces' own edges (near, per vertex): a triangle that can be
  // seen past them (under a hem that stands off, through a gap or an open back, or where the game's masks hide more than
  // the piece covers: gone) is drawn after all, then the ones beside it are looked at. show: the vertices of
  // what is drawn whatever the masks say. kept: the ones a sleeve hides for good. All this is looked at with the arms held
  // out: when they come down an armhole moves over what lies under it, so SEEN.strip more of what the masks leave is drawn
  async function openSeen({P, N: Q, id: point, ix}, cov, gone, show, near, shells, stop, kept, strip = 0) {
    const n = ix.length / 3 | 0, nt = cov.length, first = new Int32Array(nt + 1), weld = new Int32Array(nt).fill(-1), id = new Int32Array(nt);
    for (let i = 0; i < nt; i++) { if (weld[point[i]] < 0) weld[point[i]] = i; id[i] = weld[point[i]]; }
    for (let t = 0; t < n * 3; t++) first[id[ix[t]] + 1]++;
    for (let i = 0; i < nt; i++) first[i + 1] += first[i];
    const list = new Int32Array(n * 3), fill = first.slice();
    for (let t = 0; t < n * 3; t++) list[fill[id[ix[t]]]++] = t / 3 | 0;
    const twins = new Map();
    for (let i = 0; i < nt; i++) if (id[i] !== i) { const l = twins.get(id[i]); if (l) l.push(i); else twins.set(id[i], [i]); }
    const cut = t => gone[ix[t * 3]] && gone[ix[t * 3 + 1]] && gone[ix[t * 3 + 2]];
    const hid = t => { const a = ix[t * 3], b = ix[t * 3 + 1], c = ix[t * 3 + 2]; return !(show[a] && show[b] && show[c]) && ((cov[a] === 1 && cov[b] === 1 && cov[c] === 1) || cut(t)); };
    const done = new Uint8Array(n), queue = [], push = i => { for (let k = first[id[i]]; k < first[id[i] + 1]; k++) { const t = list[k]; if (!done[t] && hid(t)) { done[t] = 1; queue.push(t); } } };
    for (let t = 0; t < n; t++) {
      if (!hid(t)) { push(ix[t * 3]); push(ix[t * 3 + 1]); push(ix[t * 3 + 2]); }
      else if (!done[t] && (near[ix[t * 3]] || near[ix[t * 3 + 1]] || near[ix[t * 3 + 2]])) { done[t] = 1; queue.push(t); }
    }
    const A = [], N = [];
    let work = 0, open = 0;
    while (queue.length) {
      const t = queue.pop();
      if (!hid(t) || (kept[ix[t * 3]] && kept[ix[t * 3 + 1]] && kept[ix[t * 3 + 2]])) continue;
      for (let e = 0; e < 3; e++) { const i = ix[t * 3 + e] * 3; A[e] = [P[i], P[i + 1], P[i + 2]]; N[e] = [Q[i], Q[i + 1], Q[i + 2]]; }
      let see = false;
      for (let q = 0; q < SEEN.points && !see; q++) {
        const w = q ? [0.15, 0.15, 0.15] : [1 / 3, 1 / 3, 1 / 3]; if (q) w[q - 1] = 0.7;
        const p = [0, 1, 2].map(k => A[0][k] * w[0] + A[1][k] * w[1] + A[2][k] * w[2]), m = [0, 1, 2].map(k => N[0][k] * w[0] + N[1][k] * w[1] + N[2][k] * w[2]), l = Math.hypot(...m) || 1;
        see = seenPast(shells, p[0], p[1], p[2], m[0] / l, m[1] / l, m[2] / l);
      }
      if (see) { open++; for (let e = 0; e < 3; e++) { const i = id[ix[t * 3 + e]]; if (kept[i]) continue; cov[i] = 0; show[i] = 1; for (const j of twins.get(i) || []) { cov[j] = 0; show[j] = 1; } } for (let e = 0; e < 3; e++) push(ix[t * 3 + e]); }
      if ((++work & 63) === 0 && await stop()) return -1;
    }
    if (!strip) return open;
    const far = new Float32Array(nt).fill(Infinity), out = new Int8Array(nt), next = [];
    // (what stands out through an outer piece stays hidden)
    const through = i => { if (!out[i]) { const k = i * 3; out[i] = shells.some(S => hits(S, P[k], P[k + 1], P[k + 2], -Q[k], -Q[k + 1], -Q[k + 2], SEEN.out, true)) ? 1 : -1; } return out[i] > 0; };
    for (let t = 0; t < n; t++) if (!hid(t)) for (let e = 0; e < 3; e++) { const i = id[ix[t * 3 + e]]; if (far[i]) { far[i] = 0; next.push(i); } }
    const grown = new Uint8Array(n);
    for (let h = 0; h < next.length; h++) {
      const i = next[h];
      for (let k = first[i]; k < first[i + 1]; k++) {
        const t = list[k], v = [ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]];
        if ((!grown[t] && !hid(t)) || cut(t) || v.some(j => kept[j] || through(j))) continue;
        grown[t] = 1;
        for (const j of v) {
          const w = id[j], d = far[i] + Math.hypot(P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]);
          if (d < far[w] - 1e-6) { far[w] = d; if (d < strip) next.push(w); }
        }
      }
      if ((h & 255) === 255 && await stop()) return -1;
    }
    // (a triangle is drawn with its first uncovered corner: none at the strip's own end)
    for (let t = 0; t < n; t++) if (grown[t]) for (let e = 0; e < 3; e++) {
      const i = id[ix[t * 3 + e]];
      if (!cov[i] || list.subarray(first[i], first[i + 1]).some(q => !grown[q] && hid(q))) continue;
      cov[i] = 0;
      for (const j of twins.get(i) || []) cov[j] = 0;
    }
    return open;
  }
  // SLEEVES. A loose sleeve under a slimmer one (a T-shirt's under a jacket's) hangs out through it. As far down the arm as
  // an outer piece goes all the way round it (seen from its middle line, in steps, on ARM.full of ARM.sides sides), none of
  // the sleeves under it is drawn, but for the last ARM.end, where a cuff looks out
  const ARM = Object.freeze({step: 0.025, bins: 40, top: 0.15, sides: 8, full: 7, end: 0.03, bone: /_([LR])_(UpperArm|Forearm|Elbow|Bicep|Tricep|Wrist|Hand)/});
  const armSides = new WeakMap();
  // both arms at rest, shoulder, elbow and wrist, in the space the files share
  function armsOf(base) {
    if (base.sgArms) return base.sgArms;
    const {THREE} = M, m4 = new THREE.Matrix4(), out = [];
    let own = null;
    base.root.traverse(o => { if (!own && o.isSkinnedMesh && o.skeleton.bones.some(b => b.name === 'SKEL_L_Hand')) own = o.skeleton; });
    for (const s of own ? ['L', 'R'] : []) {
      const at = ['UpperArm', 'Forearm', 'Hand'].map(n => own.bones.findIndex(b => b.name === `SKEL_${s}_${n}`));
      if (at.every(i => i >= 0)) out.push(at.map(i => new THREE.Vector3().setFromMatrixPosition(m4.copy(own.boneInverses[i]).invert()).toArray()));
    }
    return (base.sgArms = out.length === 2 ? out : null);
  }
  // for each vertex which arm moves it: 1 the left, 2 the right, 0 neither
  function armSide(m) {
    const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight');
    if (!si || !sw || !m.skeleton) return null;
    let out = armSides.get(si);
    if (out) return out;
    const side = m.skeleton.bones.map(b => ({L: 1, R: 2})[ARM.bone.exec(b.name)?.[1]] || 0);
    out = new Uint8Array(si.count);
    for (let i = 0; i < si.count; i++) {
      const w = [0, 0, 0];
      for (let k = 0; k < 4; k++) w[side[si.getComponent(i, k)] || 0] += sw.getComponent(i, k);
      out[i] = w[1] > w[0] + w[2] ? 1 : w[2] > w[0] + w[1] ? 2 : 0;
    }
    armSides.set(si, out);
    return out;
  }
  // how far down an arm a point lies, and on which side of its middle line
  function downArm(arm, x, y, z) {
    let near = Infinity, t = 0, side = 0, past = 0;
    for (let k = 0; k < 2; k++) {
      const [ax, ay, az] = arm[k], b = arm[k + 1], l = Math.hypot(b[0] - ax, b[1] - ay, b[2] - az), dx = (b[0] - ax) / l, dy = (b[1] - ay) / l, dz = (b[2] - az) / l;
      const s = (x - ax) * dx + (y - ay) * dy + (z - az) * dz, c = k ? Math.max(s, 0) : Math.min(s, l), ox = x - ax - dx * c, oy = y - ay - dy * c, oz = z - az - dz * c, r = Math.hypot(ox, oy, oz);
      if (r < near) {
        // two directions across the arm: u level, w = d x u
        const h = Math.hypot(dx, dy) || 1, ux = dy / h, uy = -dx / h, wx = -dz * uy, wy = dz * ux, wz = dx * uy - dy * ux;
        near = r; t = past + c; side = Math.floor((Math.atan2(ox * wx + oy * wy + oz * wz, ox * ux + oy * uy) / (2 * Math.PI) + 1) * ARM.sides) % ARM.sides;
      }
      past += l;
    }
    return [t, side, near];
  }
  // from where to where along each arm the outer pieces go all the way round it: [[], [from, to], [from, to]]
  function sleeves(shells, arms) {
    const bins = [null, new Uint8Array(ARM.bins), new Uint8Array(ARM.bins)], N = 4;
    for (const {ix, P, side: on} of shells) {
      for (let t = 0; t < ix.length; t += 3) {
        const s = on[ix[t]], a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
        if (!s || on[ix[t + 1]] !== s || on[ix[t + 2]] !== s) continue;
        for (let u = 0; u <= N; u++) for (let v = 0; u + v <= N; v++) {
          const p = u / N, q = v / N, r = 1 - p - q, [d, side] = downArm(arms[s - 1], P[a] * p + P[b] * q + P[c] * r, P[a + 1] * p + P[b + 1] * q + P[c + 1] * r, P[a + 2] * p + P[b + 2] * q + P[c + 2] * r);
          if (d > 0) bins[s][Math.min(ARM.bins - 1, d / ARM.step | 0)] |= 1 << side;
        }
      }
    }
    const full = x => { let n = 0; for (; x; x &= x - 1) n++; return n >= ARM.full; };
    return bins.map(b => {
      if (!b) return [0, 0];
      let i = 0;
      while (i * ARM.step < ARM.top && !full(b[i])) i++;
      const from = i * ARM.step;
      while (i < ARM.bins && full(b[i])) i++;
      return [from, i * ARM.step - ARM.end];
    });
  }
  // EXTRAS: a watch goes under a cuff: as far down the arm as a sleeve reaches on each side of it, none of the watch is drawn
  const CUFF = Object.freeze({near: 0.2, wide: 0.09, at: [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]});
  function cuffOf({ix, P, side: on}, arm) {
    const end = new Float32Array(ARM.sides), h = arm[2];
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      if (on[ix[t]] !== 1 || Math.hypot(P[a] - h[0], P[a + 1] - h[1], P[a + 2] - h[2]) > CUFF.near) continue;
      for (const [p, q, r] of CUFF.at) {
        const [d, side, off] = downArm(arm, P[a] * p + P[b] * q + P[c] * r, P[a + 1] * p + P[b + 1] * q + P[c + 1] * r, P[a + 2] * p + P[b + 2] * q + P[c + 2] * r);
        if (off < CUFF.wide) end[side] = Math.max(end[side], d);
      }
    }
    return end;
  }
  // m: a mesh of the watch, ends: how far each of the sleeves reaches. Which of its vertices are under one (null: none)
  function underCuff(v, m, ends, arm) {
    const {THREE} = M, w = v.base.wrist, n = m.geometry.getAttribute('position').count, ix = m.geometry.userData.sgAll || m.geometry.index.array, d = new Float32Array(n).fill(Infinity), side = new Uint8Array(n), p = new THREE.Vector3();
    const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight'), its = m.skeleton.bones.map(b => /^Watch_/.test(b.name)), on = i => { for (let j = 0; j < 4; j++) if (its[si.getComponent(i, j)] && sw.getComponent(i, j) > 0.5) return true; return false; };
    const back = new THREE.Matrix4().multiplyMatrices(w.rest, v.base.bones.get(w.bone).matrixWorld.clone().invert()).multiply(m.matrixWorld);      // (as the arm hangs in the files, where the sleeves are measured)
    for (let i = 0; i < n; i++) if (on(i)) { p.fromBufferAttribute(flat(m.geometry), i); m.applyBoneTransform(i, p); p.applyMatrix4(back); [d[i], side[i]] = downArm(arm, p.x, p.y, p.z); }
    const top = d.reduce((a, b) => Math.min(a, b), Infinity), over = ends.filter(e => e.filter(x => x > top).length >= ARM.full), cov = new Uint8Array(n);
    for (let t = 0; t < ix.length; t += 3) { const l = [ix[t], ix[t + 1], ix[t + 2]], at = (d[l[0]] + d[l[1]] + d[l[2]]) / 3; if (over.some(e => l.every(i => e[side[i]] > at))) for (const i of l) cov[i] = 1; }
    return over.length ? cov : null;
  }
  async function coverAll() {
    const v = view, run = ++coverRun;
    if (!v?.base || !M) return;
    coverBusy = true;
    const {THREE} = M, roots = new Set([...v.slots.values()].map(x => x.root));
    v.base.root.updateMatrixWorld(true);
    const Rinv = v.base.root.matrixWorld.clone().invert();
    const pieces = [...v.slots.values()].filter(x => !x.hidden && x.layer).map(x => ({slot: x, layer: x.layer, hides: (x.hides || []).filter(h => Array.isArray(h) && /[1-9a-f]/i.test(h[1] || '')).map(h => h[0]), meshes: meshesUnder(x.root, roots), kind: x.kind || {}}));
    const inner = [...pieces.map(pc => ({list: pc.meshes, layer: pc.layer, self: pc})), ...meshesUnder(v.base.root, roots).map(m => ({list: [m], layer: m.userData.sgLayer, self: null, body: true}))];
    const arms = armsOf(v.base), rounds = new Map();
    let changed = false;
    const put = (m, c, s = null) => { if (m.userData.sgCover !== c || (m.userData.sgShow || null) !== s) { m.userData.sgCover = c; m.userData.sgShow = s; changed = true; } };
    for (const it of inner) {
      const outers = it.layer ? pieces.filter(pc => pc !== it.self && !(it.self?.kind.tie && pc.kind.part === 'top') && (pc.hides.includes(it.layer) || (pc.kind.apron && ['top', 'bottom', 'outer'].includes(it.self?.kind.part))) && !(it.self && M.V.underLeg?.(pc.slot, it.self.slot, it.layer))).map(pc => pc.meshes.filter(m => m.visible !== false && !seeThrough(m))).filter(l => l.length) : [];
      if (!outers.length || it.list.some(m => !m.geometry.getAttribute('normal'))) { for (const m of it.list) put(m, null); continue; }
      const key = `${it.list.map(m => `${aid(flat(m.geometry))}/${(m.userData.sgHide || []).join('')}`).join()}|${it.body ? 'b' : ''}|${outers.flat().map(m => aid(flat(m.geometry))).sort().join(',')}`;
      let done = coverCache.get(key);
      if (!done) {
        const shells = [];
        for (const l of outers) { shells.push(denser(await shellOf(l, Rinv))); if (run !== coverRun || v !== view) return; }
        // (all the meshes a piece comes in as one: a seam between two of them is no end of it)
        const G = await shellOf(it.list, Rinv), {P, N, ix} = G, n = P.length / 3, ins = it.body ? it.list[0].geometry.getAttribute('sginset') : null;
        if (run !== coverRun || v !== view) return;
        const cov = new Uint8Array(n), show = new Uint8Array(n), gone = new Uint8Array(n), near = new Uint8Array(n), kept = new Uint8Array(n), mine = arms && !it.body && G.side, over = shells.map(S => S.key).join();
        let from = 0;
        for (const m of it.list) { const hide = m.userData.sgHide, reg = hide && m.geometry.getAttribute('color_1'), k = m.geometry.getAttribute('position').count; if (reg) for (let i = 0; i < k; i++) gone[from + i] = hide[Math.round(reg.getX(i) * 255)]; from += k; }
        if (mine && !rounds.has(over)) rounds.set(over, sleeves(shells, arms));
        const on = mine && rounds.get(over);
        for (let i = 0; i < n; i++) {
          if (ins && ins.getX(i) < 0.5) continue;
          const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
          if (mine?.[i]) { const [d] = downArm(arms[mine[i] - 1], x, y, z), [a, b] = on[mine[i]]; if (d >= a && d < b) { cov[i] = kept[i] = 1; continue; } }
          for (const S of shells) { const c = covered(S, x, y, z, N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); if (byEdge) near[i] = 1; if (c === 1) { cov[i] = 1; break; } if (c) cov[i] = c; }
          if (cov[i] !== 1) near[i] = 1;
          if ((i & 2047) === 2047) { await slicer.yield(); if (run !== coverRun || v !== view) return; }
        }
        if (ins) for (let i = 0; i < cov.length; i++) if (ins.getX(i) < 0.5) cov[i] = 2;     // hands and face stay
        closePatches(G, cov, (i, small) => shells.some(S => besideShell(S, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], it.body && !small ? PATCH.skin : PATCH.side)));
        // what shows past a hem that stands off, or under a patch closed too far, is drawn after all
        if (await openSeen(G, cov, gone, show, near, shells, async () => { await slicer.yield(); return run !== coverRun || v !== view; }, kept, it.body ? 0 : SEEN.strip) < 0) return;
        // skin beside bare skin stays: a corset's rim is folded over, so the vertex under it looks covered from inside
        if (it.body) {
          for (let k = 0; k < 2; k++) {
            const rim = new Set();
            for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]]; if (!cov[a] || !cov[b] || !cov[c]) rim.add(a).add(b).add(c); }
            for (const i of rim) cov[i] = 0;
          }
        }
        if (coverCache.size > 64) coverCache.delete(coverCache.keys().next().value);
        from = 0;
        done = it.list.map(m => { const k = m.geometry.getAttribute('position').count; from += k; return [cov.subarray(from - k, from), show.subarray(from - k, from)]; });
        coverCache.set(key, done);
      }
      it.list.forEach((m, k) => put(m, ...done[k]));
    }
    const watches = arms && v.base.wrist ? [...v.slots.values()].flatMap(x => meshesUnder(x.root, roots)).filter(m => m.userData.sgWatch) : [], ends = [];
    for (const pc of watches.length ? pieces : []) {
      if (['top', 'outer', 'full'].includes(pc.kind.part) && pc.meshes.length) ends.push(cuffOf(await shellOf(pc.meshes, Rinv), arms[0]));
      if (run !== coverRun || v !== view) return;
    }
    for (const m of watches) put(m, underCuff(v, m, ends, arms[0]));
    if (run !== coverRun || v !== view) return;
    coverBusy = false;
    // drawn again only when what is covered changed (nothing moves otherwise)
    if (changed) { v.cull(false); v.render(); }
  }
  // clothes over clothes: each piece drawn shown is inset (drawn a little further from the camera, its depth only) by
  // INSET for every layer of clothing over it, as the game's layer masks say (a piece covers another when it gives a
  // mask for that one's layer); the body by one more step where a piece covers its layer (not its hands and face)
  const INSET = 0.006, INSET_MAX = 0.015;
  const OTHER_IN = 0.045, otherFile = id => { const u = itemOf(id)?.m3d?.web?.url || ''; return /[?&]src=lp&/.test(u) ? u : ''; };      // EXTRAS: see layering()
  const isApron = id => /apron/.test(otherFile(id)), isOver = id => /apron|gilet|vest(?!i)|jacket|coat/.test(otherFile(id)), isTie = id => /neckweartie/.test(otherFile(id)), isSuit = id => itemOf(id)?.part === 'full' && /suit|overall/.test(otherFile(id)) && !/swim|wetsuit/.test(otherFile(id));
  const CLOTH = new Set(['top', 'bottom', 'full', 'outer']);
  // an accessory the size of a chest (a plate carrier, a backpack), not a watch or a pair of glasses
  const torso = new WeakMap();
  function onTorso(root) {
    if (!torso.has(root)) {
      const b = new M.THREE.Box3(), d = new M.THREE.Vector3();
      root.traverse(o => { if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox); } });
      b.getSize(d); const [, mid, most] = [d.x, d.y, d.z].sort((x, y) => x - y);
      torso.set(root, !b.isEmpty() && mid > 0.22 && most > 0.3);
    }
    return torso.get(root);
  }
  function layering() {
    const v = view;
    if (!v?.base) return;
    if (live) earsUnder();
    const list = [], GEAR = 0.02;
    let gear = 0;
    for (const [id, s] of v.slots) s.kind = {part: itemOf(id)?.part, apron: isApron(id), tie: isTie(id)};      // EXTRAS: for coverAll(), which comes after this
    for (const [id, s] of v.slots) if (!s.hidden && s.layer && s.root.userData.sgU) list.push({plain: want.some(p => p.id === id && p.plain), thin: M.D.thin(pieceOf(id)), top: itemOf(id)?.part === 'top', dress: ['top', 'bottom', 'outer'].includes(itemOf(id)?.part), gear: itemOf(id)?.part === 'accessory' && onTorso(s.root), on: M.D.thin(pieceOf(id)) ? [] : BODY_UNDER[itemOf(id)?.part] || [], cut: itemOf(id)?.part === 'bottom' || /[?&]src=lp&/.test(itemOf(id)?.m3d?.web || '') ? OTHER_CUT : 0, over: isOver(id), apron: isApron(id), tie: isTie(id), suit: isSuit(id), deep: 0, layer: s.layer, hides: (s.hides || []).filter(h => Array.isArray(h) && /[1-9a-f]/i.test(h[1] || '')).map(h => h[0]), U: s.root.userData.sgU, up: 0});
    const covers = (a, layer) => a.hides.includes(layer);
    for (let n = 0; n < list.length; n++) {
      let moved = false;
      for (const a of list) for (const b of list) if (a !== b && ((a.plain && b.thin) || (covers(a, b.layer) && !(b.plain && a.thin))) && b.up < a.up + 1) { b.up = Math.min(a.up + 1, 3); moved = true; }
      if (!moved) break;
    }
    // EXTRAS: what is worn under another character's jacket, waistcoat or apron, or with their tie, was cut for another one: it
    // may stand out of it by more than the few millimetres shop clothes do (an apron has no masks at all). So all the rest is
    // drawn that much further back, in the same order among itself; a tie lies between the two
    const over = list.some(a => a.over);
    if (over || list.some(a => a.tie)) { for (const x of list) if (!x.over && (x.tie || !x.gear)) { x.deep = x.tie ? (over ? OTHER_IN - 0.005 : 0) : OTHER_IN + Math.min(INSET_MAX, x.up * INSET); if (x.tie) x.gear = false; } }
    else if (list.some(a => a.suit)) for (const x of list) if (x.top) x.deep = OTHER_IN + Math.min(INSET_MAX, x.up * INSET);      // the shirt under an overall
    // a plate carrier, a bag: over the clothes though no mask says so, unless a piece covers it
    if (list.some(x => x.gear && !x.up)) gear = GEAR;
    // a corset is over a top only: pushed back as far, the skin would be behind the corset's own lining, and trousers
    // behind the skin
    const bodyGear = list.some(x => x.gear && !x.up && x.layer !== CORSET) ? GEAR : 0;
    for (const x of list) x.U.sgInset.value = Math.max(x.deep, Math.min(INSET_MAX, x.up * INSET)) + (x.gear ? 0 : x.top ? gear : bodyGear);
    const deepest = Math.max(0, ...list.map(x => x.deep));      // EXTRAS: the body stays behind them all
    // EXTRAS: the head's own mesh goes down over the shoulders, where it came through a shirt beside its collar: its neck
    // goes back by one step with the trunk (not the face: sginset)
    const [trunk] = BODY_UNDER.top, [legs] = BODY_UNDER.bottom, neck = list.some(x => covers(x, trunk) || x.on.includes(trunk)) ? Math.max(INSET * 2, deepest && deepest + INSET) : 0;
    // the body: per mesh, one step under the deepest piece that covers its layer
    v.base.root.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const layer = o.userData.sgLayer;
      let up = -1;
      if (layer) for (const x of list) if (covers(x, layer)) up = Math.max(up, x.up);
      // the part of the body a garment is worn on, also where its masks don't name it (a tube skirt's name the
      // underwear only); skirts, trousers and what is cut for another character's body by more, as the body is fuller in places
      let cut = 0;
      for (const x of list) if (x.on.includes(layer)) { up = Math.max(up, x.up); cut = Math.max(cut, x.cut); }
      if (deepest) cut = Math.max(cut, deepest + 0.006);       // EXTRAS
      for (const m of [].concat(o.material)) { const u = m.userData?.sgInset; if (u && !v.isSlotMesh(o)) u.value = (up < 0 ? (layer === trunk || layer === legs ? 0 : neck) : Math.max(cut, Math.min(INSET_MAX, (up + 1) * INSET) + 0.006)) + bodyGear; }
    });
  }
  // the colour a piece is dyed with. A few files say their colour is in the picture while there is none or it is plain white, and
  // the shop's swatch is dark: those are dyed with the swatch, or a black skirt would be drawn white
  const plain = new WeakMap();
  function isPlainWhite(img) {
    if (!img?.width) return false;
    if (plain.has(img)) return plain.get(img);
    let white = false;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 8;
      const g = c.getContext('2d', {willReadFrequently: true});
      g.drawImage(img, 0, 0, 8, 8);
      const px = g.getImageData(0, 0, 8, 8).data;
      white = true;
      for (let i = 0; i < px.length && white; i += 4) if (px[i + 3] > 200 && Math.min(px[i], px[i + 1], px[i + 2]) < 170) white = false;
    } catch { white = false; }
    plain.set(img, white);
    return white;
  }
  function tintOf(m3d, root) {
    if (m3d.tint || !Array.isArray(m3d.rgb) || Math.max(...m3d.rgb) > 90) return m3d.tint ?? null;
    let seen = 0, white = true;
    root?.traverse?.(o => { for (const m of [].concat(o.isMesh ? o.material : [])) if (m && white) { seen++; white = m.map ? isPlainWhite(m.map.image) : !!m.color && Math.min(m.color.r, m.color.g, m.color.b) > 0.9; } });
    return seen && white ? m3d.rgb : null;
  }
  // ---- the pose. The game's idle for the character (its heels idle while a mid or high heeled shoe is on, which the
  // flat idle would push the foot through), or the bind pose when "Arms out" is picked. Then the lowest point of the
  // feet (the body's or the shoes') goes onto the floor, and what isn't skinned (strand hair, brows and lashes, a few
  // accessories) goes with the part of the body it is on
  const guidOf = url => (/[/_]([0-9a-f]{8,16})\.[a-z0-9.]*glb(?:$|\?)/.exec(url || '') || [])[1] || '';
  // a shoe known by its garment's name says its heel there: _hh_ and _sh_ high, _mh_ mid (_fh_ flat)
  const heelOf = url => { const m = /(?:boots|shoes)[a-z0-9_]*_([hsm])h_[a-z0-9_]*\.glb/.exec(url || ''); return m ? (m[1] === 'm' ? 'mid' : 'high') : ''; };
  function feetWorn() {
    const out = [];
    for (const [k, s] of view?.slots || []) {
      if (s.hidden) continue;
      const it = k === 'preview' ? (pv?.id ? itemOf(pv.id) : null) : slots.get(k.replace(/#hd$/, ''))?.item;
      if (it?.part === 'feet') out.push(heelOf(it.m3d?.web?.url) || guidOf(it.m3d?.web?.url || it.m3d?.hd?.url || ''));
    }
    return out.sort();
  }
  const HEEL = Object.freeze({mid: 21, high: 35});   // how far the foot points down in a mid or a high heel, degrees
  function stanceFor(feet) {
    if (armsOut || !M?.St) return null;
    const H = M.St.HEELS || {}, all = new Set(['mid', 'high', ...(H.mid || []), ...(H.high || [])]), mine = M.St.STANCES?.[who] || {};
    return feet.some(g => all.has(g)) && mine.heels ? 'heels' : mine.idle ? 'idle' : null;
  }
  // EXTRAS: whoever stands there looks your way: the head of the game's own idle turned to where the editor looks from (the
  // three-quarter view), the neck taking its share, and most of its lean to one side taken out. Radians
  const FACE = Object.freeze({yaw: 0.36, pitch: -0.035, lean: 0.4, neck: 0.4});
  function faced(st) {
    const v = view, {THREE} = M, names = ['SKEL_Neck1', 'SKEL_Head'], [neck, head] = names.map(n => v.base.bones.get(n));
    let own = null;
    v.base.root.traverse(o => { if (!own && o.isSkinnedMesh && o.skeleton?.bones.some(b => b.name === 'SKEL_Head')) own = o.skeleton; });
    if (!neck?.parent || !head?.parent || !own) return st;
    const turnOf = m => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(m)), at = o => { o.updateWorldMatrix(true, false); return turnOf(o.matrixWorld); };
    const root = at(v.base.root), was = [neck, head].map(b => ({local: b.quaternion.clone(), world: at(b)}));
    // how it is turned from the files' own pose, in which it looks straight ahead
    const now = turnOf(new THREE.Matrix4().multiplyMatrices(head.matrixWorld, own.boneInverses[own.bones.findIndex(b => b.name === 'SKEL_Head')])).premultiply(root.clone().invert());
    const e = new THREE.Euler().setFromQuaternion(now, 'YXZ');
    e.set(-FACE.pitch, FACE.yaw, e.z * FACE.lean);
    const turn = new THREE.Quaternion().setFromEuler(e).multiply(now.invert()).premultiply(root).multiply(root.clone().invert()), bones = {...st.bones};
    [new THREE.Quaternion().slerp(turn, FACE.neck), turn].forEach((q, k) => {
      const b = [neck, head][k], old = st.bones[names[k]] || {};
      b.quaternion.copy(at(b.parent).invert().multiply(q).multiply(was[k].world)).normalize();
      bones[names[k]] = {...old, r: new THREE.Quaternion(...(old.r || [0, 0, 0, 1])).multiply(was[k].local.invert()).multiply(b.quaternion).normalize().toArray()};
    });
    return {...st, bones};
  }
  // EXTRAS: beside a body of another build the arms hang as far out as its sides need (worn-wrap.js room())
  function aside(st) {
    const v = view, {THREE} = M, room = v.base.pose ? wrapped().room() : [];
    if (!room.length) return st;
    const bones = {...st.bones}, root = v.base.root.matrixWorld.clone().invert(), front = new THREE.Vector3(0, 0, 1);
    for (const [upper, fore, out, back] of room) for (const [n, a] of [[upper, out], [fore, -back]]) {
      const W = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(new THREE.Matrix4().multiplyMatrices(root, v.base.bones.get(n).matrixWorld))), old = bones[n] || {};
      bones[n] = {...old, r: new THREE.Quaternion(...(old.r || [0, 0, 0, 1])).multiply(W.clone().invert()).multiply(new THREE.Quaternion().setFromAxisAngle(front, a)).multiply(W).normalize().toArray()};
    }
    return {...st, bones};
  }
  // bones: only how the body itself stands, for the camera; what is worn and hangs loose follows with the next one
  function pose(force = false, bones = false) {
    const v = view;
    if (!v?.base || !M) return;
    const feet = feetWorn(), key = stanceFor(feet), sig = feet.join(',');
    if (force || key !== stance.key || sig !== stance.feet) {
      const {THREE} = M, r = v.base.root, head = v.base.bones.get('SKEL_Head');
      stance.key = key; stance.feet = sig;
      v.setHeel?.(0);
      v.setStance(null, false);
      r.position.y = stance.y0 ?? r.position.y;
      r.updateMatrixWorld(true);
      const bind = head ? head.matrixWorld.clone() : null, R0 = r.matrixWorld.clone().invert();
      stance.rel = new Map(); stance.root0 = r.matrixWorld.clone();
      for (const [n, b] of v.base.bones) stance.rel.set(n, R0.clone().multiply(b.matrixWorld));
      const H = M.St.HEELS || {};
      v.setHeel?.(key !== 'heels' ? 0 : feet.some(g => g === 'high' || (H.high || []).includes(g)) ? HEEL.high : HEEL.mid);
      v.setStance(key ? M.St.STANCES[who][key] : null, false);
      if (key) { v.setStance(faced(M.St.STANCES[who][key]), false); v.setStance(aside(v.base.stance), false); v.setStance(M.Mu.muscled(THREE, v.base, stance.rel, v.base.stance), false); }
      if (v.base.pose && !bones) wrapped().lay(v.base.pose, buildWas || shape);                                 // (what is worn, as it lies on a body that stands like this)
      standOnFloor();
      r.updateMatrixWorld(true);
      stance.follow = bind ? head.matrixWorld.clone().multiply(bind.invert()) : new THREE.Matrix4();
      stance.ver = (stance.ver || 0) + 1;
      idle.rig?.forget();                          // it holds the last pose's bones: putting those back would mix two poses
      placeContact();
      if (lk || framed) v.render();
    }
    if (bones) return;
    attachLoose();
    // the idle rig again over the new pose (the same moment of its motion, so nothing jumps)
    idle.rebind = true;
    if (idle.active && idle.amp > 0 && idle.holds === 0 && idleBind()) idle.rig.apply(idle.clock, M.I.ease(idle.amp));
  }
  // what isn't skinned. Strand hair (scalp hair, brows, lashes, beards, body hair) is posed strand by strand with the
  // body bone under its root, found once per file from the body's nearest vertex: a ponytail moves with the head, chest
  // hair with the chest, arm hair with the arm. Any other loose piece (a bracelet, a hat) goes with the part of the body it
  // sits on (carried)
  function attachLoose() {
    const v = view;
    if (!v?.base || !stance.rel || !M) return;
    for (const s of v.slots.values()) {
      if (s.bound) continue;
      const r = s.root, home = r.userData.sgHome || (r.userData.sgHome = r.matrix.clone());
      let strands = false;
      r.traverse(o => { if (o.userData?.sgHair && o.geometry?.getAttribute?.('iA')) strands = true; });
      r.matrix.copy(home);
      const by = strands ? null : carried(r, home) || stance.follow;
      if (by) r.matrix.premultiply(by);
      r.matrix.decompose(r.position, r.quaternion, r.scale);
      r.updateMatrixWorld(true);
      if (strands) r.traverse(o => { if (o.userData?.sgHair && o.geometry?.getAttribute?.('iA')) { try { poseStrands(o); } catch (e) { emit('error', {module: NAME, code: 'hair-pose', quiet: true, detail: String(e?.message || e)}); } } });
    }
    if (live) fall().catch(e => emit('error', {module: NAME, code: 'hair-fall', quiet: true, detail: String(e?.message || e)}));
  }
  // EXTRAS: long hair falls over the body as it stands and what it wears (viewer-fit.js drape), a slice at a time
  let falling = 0, fallJob = 0, standing = null;
  async function fall() {
    const v = view, ver = stance.ver, {THREE, Ft} = M, todo = [], over = [], yieldFn = () => slicer.yield();
    for (const [k, s] of v.slots) if (s.bound && !s.hidden && CLOTH.has((k === 'preview' ? itemOf(pv?.id) : slots.get(k.replace(/#hd$/, ''))?.item)?.part)) over.push([k, s]);
    const key = `${ver}|${over.map(([k]) => k).sort().join()}|${over.some(([k]) => k === 'preview') ? pv?.id : ''}`;
    for (const s of v.slots.values()) s.root?.traverse(o => {
      const U = o.geometry?.userData, L = U?.sgLod;
      if (o.userData?.sgHair === 'hair' && !o.userData.sgHidden && L && U.sgPosed === ver && U.sgFell !== key && L.seg * U.sgHairSegments / L.strands > Ft.FIT.falls) todo.push(o);
    });
    if (!todo.length) return;
    const job = ++fallJob, gone = () => job !== fallJob || v !== view || !v.renderer || stance.ver !== ver;
    falling = job;
    try {
      if (standing?.base !== v.base || standing.ver !== ver) standing = {base: v.base, ver, bare: Ft.headShape(THREE, v.base.root, M.L.isSkin, {posed: true, yieldFn}), key: '', shape: null};
      const mine = standing, bare = await mine.bare, head = v.base.bones.get('SKEL_Head');
      if (!bare || !head || gone()) return;
      if (mine.key !== key) { mine.key = key; const meshes = []; for (const [, s] of over) s.root.traverse(o => { if (o.isSkinnedMesh && o.visible) meshes.push(o); }); mine.shape = meshes.length ? Ft.dressed(THREE, bare, meshes, {yieldFn}) : bare; }
      const body = await mine.shape;
      if (gone()) return;
      const below = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld).y - 0.02, back = new THREE.Matrix4();
      let p = new Float32Array(0);
      for (const o of todo) {
        const U = o.geometry.userData, L = U.sgLod, ia = U.sgWhole.iA, P = ia.data.array, first = ia.offset || 0, e = o.matrixWorld.elements, b = back.copy(o.matrixWorld).invert().elements;
        if (U.sgFell) { U.sgPosed = ''; poseStrands(o, true); }                          // (from the start again: other clothes)
        U.sgFell = '-';
        for (let n = 0; n < L.strands; n++) {
          if (n % 1500 === 1499) { await slicer.yield(); if (gone()) return; }
          const q0 = L.cum[n], m = L.cum[n + 1] - q0 + 1, end = first + (q0 + m - 2) * 6 + 3;
          if (m < 3 || e[1] * P[end] + e[5] * P[end + 1] + e[9] * P[end + 2] + e[13] > below) continue;
          if (p.length !== m * 3) p = new Float32Array(m * 3);
          for (let i = 0; i < m; i++) {
            const k = i ? first + (q0 + i - 1) * 6 + 3 : first + q0 * 6, x = P[k], y = P[k + 1], z = P[k + 2];
            p[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          }
          if (!Ft.drape(p, body, below, (n * 0.61803398875) % 1)) continue;
          for (let i = 0; i < m; i++) {
            const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], X = b[0] * x + b[4] * y + b[8] * z + b[12], Y = b[1] * x + b[5] * y + b[9] * z + b[13], Z = b[2] * x + b[6] * y + b[10] * z + b[14];
            if (i) { const k = first + (q0 + i - 1) * 6 + 3; P[k] = X; P[k + 1] = Y; P[k + 2] = Z; }
            if (i < m - 1) { const k = first + (q0 + i) * 6; P[k] = X; P[k + 1] = Y; P[k + 2] = Z; }
          }
        }
        ia.data.needsUpdate = true; U.sgFell = key;
        v.render();
      }
    } finally { if (falling === job) falling = 0; }
  }
  // EXTRAS: where a loose piece goes in this stance: as the bones around it go, each by how much of the piece it is under, so
  // a bracelet stays round the wrist however the hand is turned. On the head it is the head alone: no part of the face moves
  // a hat or glasses. The bones are looked up once per body (userData.sgSeat: at = the one under most of it)
  function carried(root, home) {
    const v = view, {THREE} = M, q = new THREE.Vector3();
    let seat = root.userData.sgSeat;
    if (seat?.base !== v.base) {
      const G = bodyGrid(), votes = new Map(), mid = new THREE.Vector3(), whole = n => {
        for (let b = v.base.bones.get(n); b; b = b.parent) if (b.name === 'SKEL_Head') return b.name;
        return n;
      };
      let all = 0;
      const pts = [], walk = (o, at) => {
        const pos = o.isMesh && o.geometry?.getAttribute('position');
        for (let i = 0, step = Math.max(1, Math.floor((pos?.count || 0) / 80)); pos && i < pos.count; i += step) {
          q.fromBufferAttribute(pos, i).applyMatrix4(at); mid.add(q); all++; pts.push(q.x, q.y, q.z);
          const n = whole(nearestBone(G, q.x, q.y, q.z)); votes.set(n, (votes.get(n) || 0) + 1);
        }
        for (const c of o.children) walk(c, new THREE.Matrix4().multiplyMatrices(at, c.matrix));
      };
      root.updateMatrixWorld(true);
      for (const c of root.children) walk(c, c.matrix);
      const bones = [...votes].sort((a, b) => b[1] - a[1]);
      seat = root.userData.sgSeat = {base: v.base, at: bones[0]?.[0] || 'SKEL_Head', bones, mid: mid.divideScalar(all || 1), pts};
    }
    const turn = new THREE.Quaternion(0, 0, 0, 0), to = new THREE.Vector3(), mid = seat.mid.clone().applyMatrix4(home), t = new THREE.Vector3(), r = new THREE.Quaternion(), s = new THREE.Vector3();
    // on a body of another build: as far out as the skin around it goes, and as much wider
    const from = mid.clone();
    let grown = 1;
    if (v.base.pose && wrap && seat.at !== 'SKEL_Head') {
      const P = new Float32Array(seat.pts.length), n = P.length / 3;
      for (let i = 0; i < n; i++) q.fromArray(seat.pts, i * 3).applyMatrix4(home).toArray(P, i * 3);
      const x = wrap.way(P, seat.near);
      if (x && n) {
        let a = 0, b = 0;
        seat.near = x.near;
        for (let i = 0; i < n; i++) { q.fromArray(x.way, i * 3); mid.addScaledVector(q, 1 / n); s.fromArray(P, i * 3).sub(from); a += s.dot(q); b += s.lengthSq(); }
        grown = b > 1e-9 ? THREE.MathUtils.clamp(1 + a / b, 0.85, 1.7) : 1;
      }
    }
    let sum = 0;
    for (const [n, w] of seat.bones) {
      const b = v.base.bones.get(n), b0 = stance.rel.get(n);
      if (!b || !b0) continue;
      const by = new THREE.Matrix4().multiplyMatrices(stance.root0, b0).invert().premultiply(b.matrixWorld);
      by.decompose(t, r, s);
      const k = turn.dot(r) < 0 ? -w : w;
      turn.set(turn.x + r.x * k, turn.y + r.y * k, turn.z + r.z * k, turn.w + r.w * k);
      to.addScaledVector(q.copy(mid).applyMatrix4(by), w); sum += w;
    }
    if (!sum) return null;
    turn.normalize(); to.divideScalar(sum);
    return new THREE.Matrix4().compose(to.sub(from.multiplyScalar(grown).applyQuaternion(turn)), turn, new THREE.Vector3(grown, grown, grown));
  }
  // the body's vertices in the base's own space with their main bone, in 3 cm cells (made once per body)
  function bodyGrid() {
    const v = view, {THREE} = M;
    if (stance.grid?.base === v.base) return stance.grid;
    const roots = new Set([...v.slots.values()].map(x => x.root)), Rinv = v.base.root.matrixWorld.clone().invert();
    const names = [], ix = new Map(), cells = new Map(), C = 0.03, p = new THREE.Vector3(), m = new THREE.Matrix4();
    const walk = o => {
      if (roots.has(o)) return;
      if (o.isSkinnedMesh && o.geometry?.getAttribute('skinIndex')) {
        const g = o.geometry, pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
        m.multiplyMatrices(Rinv, o.matrixWorld);
        for (let i = 0; i < pos.count; i += 2) {
          let best = 0, w = -1;
          for (let k = 0; k < 4; k++) { const x = sw.getComponent(i, k); if (x > w) { w = x; best = si.getComponent(i, k); } }
          const name = o.skeleton.bones[best]?.name;
          if (!name) continue;
          let id = ix.get(name);
          if (id == null) { id = names.length; names.push(name); ix.set(name, id); }
          p.fromBufferAttribute(pos, i).applyMatrix4(m);
          const key = M.L.cellOf(Math.floor(p.x / C), Math.floor(p.y / C), Math.floor(p.z / C));
          let list = cells.get(key);
          if (!list) cells.set(key, list = []);
          list.push(p.x, p.y, p.z, id);
        }
      }
      for (const c of o.children) walk(c);
    };
    walk(v.base.root);
    stance.grid = {base: v.base, names, cells, C};
    return stance.grid;
  }
  function nearestBone(G, x, y, z) {
    const cx = Math.floor(x / G.C), cy = Math.floor(y / G.C), cz = Math.floor(z / G.C);
    for (let r = 1; r <= 3; r++) {
      let best = -1, d = Infinity;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        const list = G.cells.get(M.L.cellOf(cx + i, cy + j, cz + k));
        if (!list) continue;
        for (let n = 0; n < list.length; n += 4) { const e = (list[n] - x) ** 2 + (list[n + 1] - y) ** 2 + (list[n + 2] - z) ** 2; if (e < d) { d = e; best = list[n + 3]; } }
      }
      if (best >= 0) return G.names[best];
    }
    return 'SKEL_Head';
  }
  // EXTRAS: on a body of another build every hair of the body starts where its skin is now: for each piece of a strand (W[2]
  // is 0 where one starts) which way it goes (of: -1 for the head's, which no build moves), in the mesh's own space
  function withSkin(U, W, B, first, segs, rel) {
    const {THREE} = M, q = new THREE.Vector3();
    if (U.sgOnBody?.base !== view.base) {
      const low = U.sgBoneNames.map(n => { for (let b = view.base.bones.get(n); b; b = b.parent) if (b.name === 'SKEL_Head') return false; return true; }), of = new Int32Array(segs).fill(-1), at = [];
      let mine = -1;
      for (let s = 0; s < segs; s++) {
        if (s === 0 || W[s * 4 + 2] === 0) { mine = -1; if (low[U.sgSegBone[s]]) { mine = at.length / 3; q.fromArray(B, first + s * 6).applyMatrix4(rel); at.push(q.x, q.y, q.z); } }
        of[s] = mine;
      }
      U.sgOnBody = {base: view.base, of, at: Float32Array.from(at), near: null};
    }
    const O = U.sgOnBody, x = O.at.length ? wrap.way(O.at, O.near) : null;
    if (!x) return null;
    O.near = x.near;
    const back = new THREE.Matrix3().setFromMatrix4(rel).invert();
    for (let i = 0; i < x.way.length; i += 3) q.fromArray(x.way, i).applyMatrix3(back).toArray(x.way, i);
    return {of: O.of, way: x.way};
  }
  function poseStrands(o, quiet = false) {
    const g = o.geometry, U = g.userData, {THREE} = M, v = view;
    if (U.sgPosed === stance.ver && U.sgPosedBase === v.base) return;
    const A = U.sgWhole || g.attributes, ia = A.iA, buf = ia.data, P = buf.array, W = A.iW?.array;
    if (!W) return;
    const first = ia.offset || 0, segs = Math.min(W.length / 4, Math.floor((P.length - first) / 6));      // (the buffer holds one more at each end: viewer-hair.js)
    if (!U.sgBindP) U.sgBindP = P.slice();
    const B = U.sgBindP;
    // the mesh in its slot root's space (the slot root sits at the model's origin, as the files are made)
    const roots = new Set([...v.slots.values()].map(x => x.root));
    const rel = new THREE.Matrix4();
    let top = o;
    for (let x = o; x && !roots.has(x); x = x.parent) { rel.premultiply(x.matrix); top = x.parent; }
    const relInv = rel.clone().invert();
    if (!U.sgSegBone || (U.sgSegBase !== v.base && U.sgSegOf !== base?.key)) {      // (the same body's file again: the same bones)
      const G = bodyGrid(), names = [], ix = new Map(), seg = new Uint16Array(segs), q = new THREE.Vector3();
      let cur = 0;
      for (let s = 0; s < segs; s++) {
        if (s === 0 || W[s * 4 + 2] === 0) {
          q.set(B[first + s * 6], B[first + s * 6 + 1], B[first + s * 6 + 2]).applyMatrix4(rel);
          const n = nearestBone(G, q.x, q.y, q.z);
          let id = ix.get(n);
          if (id == null) { id = names.length; names.push(n); ix.set(n, id); }
          cur = id;
        }
        seg[s] = cur;
      }
      U.sgSegBone = seg; U.sgBoneNames = names; U.sgSegOf = base?.key;
    }
    U.sgSegBase = v.base;
    const off = v.base.pose && wrap ? withSkin(U, W, B, first, segs, rel) : null;
    // per bone: mesh space -> model space -> the bone's own space at bind -> the world as posed now -> back into the
    // mesh's space under its slot root: rel^-1 x S^-1 x bone now x bone at bind^-1 x rel
    const Sinv = (top?.matrixWorld || new THREE.Matrix4()).clone().invert();
    const T = U.sgBoneNames.map(n => {
      const b = v.base.bones.get(n), b0 = stance.rel.get(n);
      if (!b || !b0) return new THREE.Matrix4();
      return relInv.clone().multiply(Sinv).multiply(b.matrixWorld).multiply(b0.clone().invert()).multiply(rel);
    });
    for (let s = 0; s < segs; s++) {
      const e = T[U.sgSegBone[s]].elements, k = first + s * 6, m = off ? off.of[s] * 3 : -1;
      for (let h = 0; h < 6; h += 3) {
        let x = B[k + h], y = B[k + h + 1], z = B[k + h + 2];
        if (m >= 0) { x += off.way[m]; y += off.way[m + 1]; z += off.way[m + 2]; }
        P[k + h] = e[0] * x + e[4] * y + e[8] * z + e[12];
        P[k + h + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        P[k + h + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
    }
    if (!quiet) { buf.needsUpdate = true; U.sgFell = ''; }
    o.frustumCulled = false;
    U.sgPosed = stance.ver; U.sgPosedBase = v.base;
  }
  // the lowest point of the body and the worn shoes on the floor (only the feet's height changes)
  function standOnFloor() {
    const v = view, r = v.base.root, {THREE} = M;
    if (stance.floor == null) return;
    r.updateMatrixWorld(true);
    const feetRoots = [], other = new Set();
    for (const [k, s] of v.slots) {
      const it = k === 'preview' ? (pv?.id ? itemOf(pv.id) : null) : slots.get(k.replace(/#hd$/, ''))?.item;
      if (it?.part === 'feet' && !s.hidden && s.bound) feetRoots.push(s.root); else other.add(s.root);
    }
    const p = new THREE.Vector3();
    let low = Infinity;
    const scan = o => {
      if (!o.isMesh || o.visible === false || o.userData.sgHidden || !o.geometry?.getAttribute?.('position') || o.geometry.isInstancedBufferGeometry) return;
      // only the lowest 25 cm of each mesh as modelled (its feet) can touch the floor in a standing pose
      const g = o.geometry, pos = g.getAttribute('position');
      let idx = g.userData.sgLow;
      if (!idx || idx.n !== pos.count) {
        let m = Infinity;
        for (let i = 0; i < pos.count; i++) m = Math.min(m, pos.getY(i));
        const list = [];
        for (let i = 0; i < pos.count; i++) if (pos.getY(i) < m + 0.25) list.push(i);
        idx = g.userData.sgLow = {n: pos.count, list: Uint32Array.from(list)};
      }
      for (const i of idx.list) { o.getVertexPosition(i, p); p.applyMatrix4(o.matrixWorld); if (p.y < low) low = p.y; }
    };
    const walk = o => { if (other.has(o)) return; scan(o); for (const c of o.children) walk(c); };
    walk(r);
    for (const f of feetRoots) f.traverse(scan);
    if (Number.isFinite(low)) { r.position.y += stance.floor + 0.002 - low; r.updateMatrixWorld(true); }
  }
  function setArmsOut(on) {
    armsOut = !!on; armsLent = false;
    ctx.prefs?.set?.('armsOut', armsOut);
    syncBar();
    pose(true);
    afterChange();
    if (!cam.moved && base) camera(cam.preset, {instant: true});
    emit('announce', {text: armsOut ? 'Arms out, to check the fit' : 'Standing pose'});
  }
  // EXTRAS: the arms out only while a tattoo they'd hide is looked at; the player's own choice isn't touched
  let armsLent = false;
  function lendArms(on) {
    if (on ? armsOut : !armsLent) return;
    armsLent = armsOut = on;
    syncBar(); pose(true); afterChange();
  }
  function emitProgress() { emit('viewer:progress', {loaded: progress.loaded, total: progress.total, hd: {...hd}}); hdBadge(); }

  // ---- HD in place
  const hdWanted = () => (quality === 'hd' || quality === 'hdp') && view?.quality !== 'simple';
  // the HD jobs of what is worn now: kept across dress() calls, so a piece still worn never restarts its download;
  // a piece taken off stops its own. Two run at a time, in hdOrder
  const hdJobs = new Map();                      // key ('base', 'hair', a garment id) -> {kind, tier, src, ctl, state}
  const hdRunning = new Set();                   // the jobs that hold one of the parallel places, a dropped one until it has ended
  function cancelHd() {
    for (const j of hdJobs.values()) j.ctl.abort();
    hdJobs.clear(); hdRunning.clear(); hdUnguard();
    hd.done = hd.total = 0;
  }
  // the default hair's tier: the HD+ scalp's when it is added over the web hair, else the hair file's
  const hairTier = () => (baseHair.find(h => h.scalp) || baseHair[0])?.tier || 'web';
  const rush = () => !!ctx.rush?.();
  const phone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 720px), (pointer: coarse)').matches;
  // the best file of a piece
  function bestOf(m3d) {
    // a garment's HD+ file at High as well, where it is no bigger than its hd file (25 % more at most) and not on a
    // phone: the HD+ tier's bakes have the stitch repair (no orange bands along jeans' seams, no ticks across leather)
    const plus = hdplus(), repaired = !plus && M.S.hdplusOk(chars()) && !phone() && !m3d.hair && m3d.hdp?.size > 0 && m3d.hd?.size > 0 && m3d.hdp.size <= m3d.hd.size * 1.25;
    return M.S.tiersFor(srcOf(m3d), quality, {hdplus: plus || repaired}).pop() || null;
  }
  function startHd() {
    if (!view?.renderer || !base) return;
    if (!hdWanted()) { cancelHd(); emitProgress(); return; }
    const {S} = M, plus = hdplus();
    const best = (src, o = {}) => { const t = S.tiersFor(src, quality, {hdplus: plus, ...o}); return t[t.length - 1] || null; };
    const plan = new Map(), target = new Map();     // jobs to run (where a piece isn't at its best tier yet); key -> tier
    const ask = (k, now, job) => { if (!job) return; target.set(k, job.tier); if (job.tier !== now) plan.set(`${k}@${job.tier}`, {...job, of: k}); };
    const bt = best(C.base);
    ask('base', base.tier, bt && {kind: 'base', tier: bt.tier, src: bt.src, size: bt.src.size});
    for (const [k, s] of slots) {
      if (s.hidden || (rush() && !s.item.m3d.hair)) continue;          // a small picture: the clothes' small files hold all it can show
      const tt = bestOf(s.item.m3d);
      // worn strand hair comes with the default hair, after the garments (brows and lashes before a hairstyle)
      const kind = s.item.m3d.hair ? (s.part === 'hair' ? 'hair' : 'face') : 'garment';
      ask(k, s.tier, tt && {kind, id: s.id, piece: true, tier: tt.tier, src: tt.src, size: tt.src.size, area: kind === 'garment' ? areaOf(k) : 0});
    }
    // the default hair: HD+ as scalp and face files (scalp alone over the web hair's brows and lashes when the page
    // has no face file), hd as one file. A phone draws a share of the strands while the view moves (viewer-hair.js liveSegs)
    if (C.hair) {
      const ht = best(C.hair);
      const face = C.hair.hdpFace || C.hair.hdp?.face || null;
      ask('hair', hairTier(), ht && {kind: ht.tier === 'hdp' ? 'face' : 'hair', hair: true, tier: ht.tier, src: ht.src, face: ht.tier === 'hdp' && face?.url ? face : null, size: ht.src.size});
    }
    for (const [k, j] of [...hdJobs]) {
      const still = j.of === 'base' || j.of === 'hair' || slots.has(j.of);
      const keep = plan.has(k) || (j.state === 'done' && still && target.get(j.of) === j.tier);
      if (!keep) { j.ctl.abort(); hdJobs.delete(k); }
    }
    for (const [k, j] of plan) if (!hdJobs.has(k)) hdJobs.set(k, {...j, key: k, ctl: new AbortController(), state: 'queued'});
    if (plan.size) hdGuard();
    pumpHd();
  }
  // the full models marked while they come in, as every other load is: a page that ends meanwhile starts one level lower
  let hdMark = null;
  function hdGuard() {
    if (hdMark || !host.guard) return;
    const mark = hdMark = {done: null, over: false};
    Promise.resolve(host.guard('people')).then(d => { mark.done = typeof d === 'function' ? d : () => {}; if (mark.over) mark.done(); }, () => {});
  }
  function hdUnguard() { const m = hdMark; if (!m) return; hdMark = null; m.over = true; m.done?.(); }
  function pumpHd() {
    const count = () => { hd.total = hdJobs.size; hd.done = [...hdJobs.values()].filter(j => j.state === 'done').length; emitProgress(); if (hd.done >= hd.total) hdUnguard(); };
    const order = M.S.hdOrder([...hdJobs.values()].filter(j => j.state === 'queued'));
    while (hdRunning.size < (rush() ? 4 : M.S.PARALLEL.hd) && order.length) {
      const j = order.shift();
      if (overBudget()) { hdJobs.delete(j.key); continue; }
      j.state = 'running'; hdRunning.add(j);
      hdOne(j, j.ctl.signal)
        .catch(e => { if (!isAbort(e)) emit('error', {module: NAME, code: e?.code || 'hd', quiet: true, detail: String(e?.message || e)}); })
        .finally(() => {
          if (!hdRunning.delete(j)) return;       // cancelHd has already cleared the queue
          if (hdJobs.get(j.key) === j) j.state = 'done';
          pumpHd();
        });
    }
    count();
  }
  function areaOf(k) {
    const r = view.slots.get(k)?.root;
    if (!r) return 0;
    const b = new M.THREE.Box3().setFromObject(r, true);
    return b.isEmpty() ? 0 : b.getSize(new M.THREE.Vector3()).length();
  }
  function overBudget() {
    const cap = M.S.GPU_BUDGET[phone() ? 'phone' : 'hd'];
    return stats().gpuBytes > cap;
  }
  async function hdOne(j, signal) {
    const {THREE, L} = M, v = view;
    if (j.kind === 'base') {
      const kept = [], e = hold(await template(j.src, 'hd', {signal, priority: 0, kind: 'base'}), kept);
      await skinBody(e, j.tier, signal).catch(x => { if (isAbort(x)) { letGo(kept); throw x; } });
      if (signal.aborted || v !== view || !base) { letGo(kept); throw abortErr(); }
      const U = L.pieceUniforms(THREE, {scalp: true});
      U.sgBrow.value = who === 'lucia' && !C.npc ? 1 : 0; L.ownColours(THREE, U, who, C, live?.body);
      U.sgFade.value = 0;
      const obj = instance(e, U, {base: true});
      letGo(kept);
      const r = v.replaceBase(obj, {meshLayers: C.layers || {}});
      if (!r) { unpin(e.key); return; }
      for (const o of r.old) o.userData.sgOld = true;
      const old = base;
      base = {key: e.key, tier: j.tier, uniforms: U, src: C.base};
      putBrows(e);
      scalpNow();
      afterChange();
      await crossFade([U], [old.uniforms]);
      v.dropMeshes(r.old);
      unpin(old.key);
      return;
    }
    if (j.piece) {
      const s = [...slots.values()].find(x => x.id === j.id);
      if (!s) return;
      const e = await template(j.src, 'hd', {signal, priority: 1, item: clothOf(s.item)});
      await fitted(e.root);
      const now = slots.get(j.id);
      if (signal.aborted || v !== view || now !== s) { if (!signal.aborted && now !== s) return; throw abortErr(); }
      const U = L.pieceUniforms(THREE);
      U.sgFade.value = 0;
      const tmp = `${j.id}#hd`, m3d = s.item.m3d;
      const made = instance(e, U, {item: clothOf(s.item)});
      made.userData.sgShoe = s.part === 'feet'; made.userData.sgCloth = CLOTH.has(s.part);
      v.putSlot(tmp, made, {tint: tintOf(m3d, made), layer: m3d.layer || '', hides: hidesOf(m3d), defer: true});
      ctx.paint?.(j.id, made, THREE);
      if (lit === s.id) setRim(U, ACCENT);
      afterChange();
      await crossFade([U], [s.uniforms]);
      if (slots.get(j.id) !== s || v !== view) { v.removeSlot(tmp); unpin(e.key); return; }
      v.removeSlot(j.id, false);
      v.renameSlot(tmp, j.id);
      unpin(s.key);
      Object.assign(s, {key: e.key, tier: j.tier, uniforms: U});
      if (s.hidden) v.setHidden(j.id, true, false);
      afterChange();
      return;
    }
    // the default hair: past the strand guard the hair shown stays (04-hdplus-contract.md 2.7)
    const e = await template(j.src, 'hd', {signal, priority: 3});
    if (e.segs > M.S.HAIR_MAX_SEGMENTS) return;
    let f = null;
    if (j.face) { f = await template(j.face, 'hd', {signal, priority: 2}); if (f.segs > M.S.HAIR_MAX_SEGMENTS) f = null; }
    if (signal.aborted || v !== view) throw abortErr();
    if (j.tier === 'hdp' && !f) { await addScalp(e, j.tier); return; }
    await putBaseHair([{slot: 'base-hair', entry: e, tier: j.tier}, ...(f ? [{slot: 'base-face', entry: f, tier: j.tier}] : [])]);
  }
  // an HD+ scalp over the hair shown, whose own scalp strands are then hidden (its brows, lashes and beard stay)
  async function addScalp(entry, tier) {
    const {THREE, L} = M, U = L.pieceUniforms(THREE);
    const old = baseHair.find(h => h.scalp);
    U.sgFade.value = 0;
    const slotKey = old ? 'base-scalp#n' : 'base-scalp';
    view.putSlot(slotKey, instance(entry, U), {defer: true});
    const h = {slot: 'base-scalp', key: entry.key, slotKey, tier, uniforms: U, scalp: true, fading: true};
    baseHair.push(h);
    hairCover();
    await crossFade([U], old ? [old.uniforms] : []);
    if (old) { view?.removeSlot(old.slotKey, false); unpin(old.key); baseHair = baseHair.filter(x => x !== old); view?.renameSlot(slotKey, 'base-scalp'); h.slotKey = 'base-scalp'; }
    h.fading = false;
    hairCover();
    view?.render();
  }
  // one set of uniforms dissolving in while the other dissolves out, over FADE_MS
  function crossFade(ins, outs) {
    if (!view) return Promise.resolve();
    if (rush() || stills) { for (const U of ins) { U.sgFade.value = 1; U.sgFadeSide.value = 0; } view.render(); return Promise.resolve(); }
    return new Promise(res => {
      const f = {ins, outs, t0: performance.now(), ms: FADE_MS, done: () => { for (const U of ins) { U.sgFade.value = 1; U.sgFadeSide.value = 0; } res(); }};
      fades.add(f);
      view.render();
    });
  }
  function hdBadge() {
    if (!dom.hd) return;
    const show = hdWanted() && hd.total > 0;
    dom.hd.hidden = !show;
    if (!show) return;
    const all = hd.done >= hd.total;
    dom.hd.classList.toggle('is-done', all);
    dom.hdText.textContent = all ? 'HD' : t('HD {0} of {1}', hd.done, hd.total);
    dom.hd.title = t('High detail: {0} of {1} pieces loaded', hd.done, hd.total);
  }

  // ---- a whole story look (lane F's request, CONTRACT.md 6): the manifest's file of the game's outfit, body and
  // clothes in one (HD only on this explicit call), in place of the pieces until showLook(null) or the next dress()
  let lk = null, lookCtl = null;                 // {slots: [keys], base: [[mesh, sgHidden]]}
  function lookOf(look) {
    const all = chars()?.looks?.[look?.who || who] || {};
    const id = look?.gameOutfit;                 // the Look's game outfit id (CONTRACT.md "Data shapes")
    return HEX8.test(id || '') && all[id]?.src ? all[id] : null;
  }
  async function showLook(look, {hd: wantHd = true} = {}) {
    lookCtl?.abort(); lookCtl = null;
    if (!look) { hideLook(); return true; }
    if ((look.who && look.who !== who) || !view?.renderer || !base) return false;
    const L = lookOf(look);
    if (!L) return false;
    const pick = x => (x ? (wantHd && x.hd) || x.web || x.hd : null);
    const src = pick(L.src), hairSrc = pick(L.hair);
    if (!src) return false;
    const ctl = lookCtl = new AbortController(), v = view;
    let done = () => {};
    try { done = (await host.guard?.('wardrobe')) || done; } catch { /* never in the way */ }
    try {
      const [e, h] = await Promise.all([template(src, wantHd ? 'hd' : 'web', {signal: ctl.signal, kind: 'base'}),
        hairSrc ? template(hairSrc, wantHd ? 'hd' : 'web', {signal: ctl.signal}).catch(x => { if (isAbort(x)) throw x; return null; }) : null]);
      if (ctl.signal.aborted || v !== view || !base) return false;
      hideLook();
      const {THREE, L: Lk} = M, U = Lk.pieceUniforms(THREE);
      U.sgFade.value = 0;
      const keys = ['look'];
      v.putSlot('look', instance(e, U, {whole: true}), {defer: true});
      if (h) { v.putSlot('look-hair', instance(h, U), {defer: true}); keys.push('look-hair'); }
      const hiddenBase = [];
      v.base.root.traverse(o => { if (o.isMesh && !v.isSlotMesh(o)) { hiddenBase.push([o, o.userData.sgHidden]); o.userData.sgHidden = true; } });
      for (const k of [...slots.keys(), ...baseHair.map(x => x.slotKey)]) v.setHidden(k, true, false);
      endPreview(true);
      lk = {slots: keys, base: hiddenBase, cacheKeys: [e.key, h?.key].filter(Boolean)};
      afterChange();
      await crossFade([U], []);
      return true;
    } catch (x) {
      if (!isAbort(x)) emit('error', {module: NAME, code: x?.code || 'look', detail: String(x?.message || x)});
      return false;
    } finally { done(); if (lookCtl === ctl) lookCtl = null; }
  }
  function hideLook() {
    const l = lk;
    if (!l) return;
    lk = null;
    if (!view) return;
    for (const k of l.slots) view.removeSlot(k, false);
    for (const k of l.cacheKeys) unpin(k);
    for (const [o, was] of l.base) o.userData.sgHidden = was;
    for (const [k, s] of slots) view.setHidden(k, !!s.hidden, false);
    for (const x of baseHair) view.setHidden(x.slotKey, false, false);
    afterChange();
  }

  // ---- previews (web tier only): what the piece would replace is hidden from view meanwhile
  async function previewNow(id, ctl) {
    const it = itemOf(id), v = view;
    if (!it?.m3d?.web || !v?.renderer || !base) return;
    if ([...slots.values()].some(s => s.id === id)) { pv = {id, key: id, hidden: [], ctl, worn: true}; setRim(slots.get(id).uniforms, PREVIEW_RIM); pill(true); v.render(); return; }
    const e = await template(M.S.tiersFor(srcOf(it.m3d), 'web')[0].src, 'web', {signal: ctl.signal, priority: -1, item: clothOf(it), ...lentTo(it)});
    await fitted(e.root);
    if (ctl.signal.aborted || v !== view || pv?.ctl !== ctl) return;
    const U = M.L.pieceUniforms(M.THREE);
    U.sgFade.value = 0;
    setRim(U, PREVIEW_RIM);
    const shown = instance(e, U, {item: clothOf(it)});
    shown.userData.sgShoe = it.part === 'feet'; shown.userData.sgCloth = CLOTH.has(it.part);
      v.putSlot('preview', shown, {tint: tintOf(it.m3d, shown), layer: it.m3d.layer || '', hides: it.m3d.hides || [], defer: true});
    const parts = M.S.covers(it.part);
    let hide = [...slots.entries()].filter(([, s]) => !s.hidden && parts.includes(s.part)).map(([k]) => k);
    // what the preview leaves bare is filled in before anything is hidden for it
    pv.key = 'preview'; pv.cacheKey = e.key;
    v.setHidden('preview', true, false);
    await reclothe({plus: [id], minus: hide});
    if (ctl.signal.aborted || v !== view || pv?.ctl !== ctl) return;
    v.setHidden('preview', false, false);
    hide = hide.filter(k => slots.has(k) && !want.find(p => p.id === k)?.plain);
    for (const k of hide) v.setHidden(k, true, false);
    Object.assign(pv, {key: 'preview', cacheKey: e.key, hidden: hide});
    pill(true);
    afterChange();
    crossFade([U], []);
  }
  // Browse has waited its hover or long-press delay already (CONTRACT.md 6): the preview starts at once
  function preview(id, {delay = 0} = {}) {
    if (!HEX8.test(id || '') || paused) return Promise.resolve();
    if (pv?.id === id) return Promise.resolve();
    endPreview(true);
    const ctl = new AbortController();
    pv = {id, ctl, hidden: []};
    return new Promise(res => {
      pv.timer = setTimeout(() => { Promise.resolve(host.needPieces?.(who, [id])).then(() => previewNow(id, ctl)).catch(e => { if (!isAbort(e)) emit('error', {module: NAME, code: 'preview', detail: String(e?.message || e)}); }).finally(res); }, Math.max(0, delay));
    });
  }
  function endPreview(quiet = false) {
    const p = pv;
    if (!p) return;
    pv = null;
    clearTimeout(p.timer); clearTimeout(p.endTimer);
    p.ctl?.abort();
    if (view) {
      if (p.worn) { const s = slots.get(p.id); if (s) setRim(s.uniforms, lit === p.id ? ACCENT : null); }
      if (p.key === 'preview') { view.removeSlot('preview', false); unpin(p.cacheKey); }
      for (const k of p.hidden || []) { const s = slots.get(k); if (s) view.setHidden(k, !!s.hidden, false); }
      afterChange();
    }
    pill(false);
    if (!quiet) view?.render();
    if (p.key === 'preview' && !p.handoff && base && !charBusy) reclothe().catch(() => {});
  }
  function pill(on) { if (dom.pill) dom.pill.hidden = !on; }

  // ---- selection and visibility
  function setRim(U, rgb) { if (U) U.sgRim.value.setRGB(...(rgb || [0, 0, 0])); }
  // EXTRAS: the rim says which piece is meant for a moment, then the clothes look as they are
  let rimT = 0;
  function dimRim(k) {
    const on = k > 0.05;
    for (const s of slots.values()) if (s.id === lit) setRim(s.uniforms, on ? ACCENT.map(x => x * k) : null);
    if (on) rimT = setTimeout(dimRim, 60, k * 0.6); else lit = null;
    view?.render();
  }
  function highlight(id) {
    const next = id && [...slots.values()].some(s => s.id === id) ? id : null;
    clearTimeout(rimT);
    for (const s of slots.values()) setRim(s.uniforms, s.id === next ? ACCENT : null);
    lit = next;
    if (next) rimT = setTimeout(dimRim, 1500, 0.7);
    view?.render();
    return !!next;
  }
  function setHidden(id, hidden) {
    const s = slots.get(id);
    if (s) { s.hidden = !!hidden; if (!lk) view?.setHidden(id, s.hidden, false); afterChange(); }
    for (const l of [asked, want]) { const p = l.find(x => x.id === id); if (p) p.hidden = !!hidden; }
    reclothe().catch(() => {});
  }

  // ---- camera
  function bodyBox() {
    const {THREE} = M, r = view.base?.root;
    view.root.updateMatrixWorld(true);
    const box = new THREE.Box3(), one = new THREE.Box3();
    r?.traverseVisible(o => { if (o.isMesh && o.geometry && !o.geometry.isInstancedBufferGeometry) { one.makeEmpty(); one.expandByObject(o, true); box.union(one); } });
    if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1.6, 1.75, 0.4));
    return box;
  }
  // the share of the view the camera bar and the top marks cover (name: the preset to be framed)
  function insets(name) {
    const H = dom.canvas?.clientHeight || 0;
    if (!H) return {bottom: 0, top: 0};
    const bar = dom.view?.querySelector('.wdx-cams')?.offsetHeight || 0;
    // EXTRAS (Vice Versa only): where the view is the whole window (ui/extras-wardrobe.css), the page's titles lie over its
    // top and the outfit over its foot. A portrait runs on past the foot of the window, as a picture of a person does
    if (typeof document !== 'undefined' && document.body?.classList.contains('vv-room')) {
      const r = dom.canvas.getBoundingClientRect(), at = q => document.querySelector(q)?.getBoundingClientRect(), bar = at('.wdx-bar'), who = at('.wdx-bar .wdx-chars-b') || at('.wdx-bar .wdx-who');
      const portrait = ['three-quarter', 'upper'].includes(name), beside = who && who.right < r.left + r.width / 2 - H * (name === 'face' ? 0.24 : name === 'upper' ? 0.13 : 0.08);
      const top = bar ? (beside ? bar.top - 8 : bar.bottom + 6) - r.top : 0, foot = portrait ? 0 : r.bottom - (at('.wdx-wearbox')?.top || r.bottom);
      return {top: Math.min(0.3, Math.max(0, top) / H), bottom: Math.min(0.4, Math.max(0, foot) / H)};
    }
    return {bottom: Math.min(0.3, bar / H), top: Math.min(0.08, (H < 440 ? 24 : 40) / H)};
  }
  // a view of a host's own instead of the presets (stage.js): {on: 'body' | 'head', fit: metres shown between the parts of
  // the view it covers, top, bottom: those parts in pixels, az, el: degrees, fov}. Kept through resizes; null: the presets
  let own = null;
  function frame(o, {instant = false} = {}) {
    own = o || null;
    cam.moved = false;
    if (view?.renderer && base) camera(cam.preset, {instant});
  }
  function ownView(at) {
    const {THREE} = M, H = Math.max(1, dom.canvas?.clientHeight || 1), top = own.top || 0, bottom = own.bottom || 0, free = Math.max(H * 0.25, H - top - bottom);
    const tall = own.fit * H / free, box = bodyBox(), target = box.getCenter(new THREE.Vector3());
    if (own.on === 'head') { const p = at('SKEL_Head'); if (p) { target.copy(p); target.y += 0.07; } }
    if (own.bone) { const p = at(own.bone); if (p) target.copy(p); }        // a hand, an arm: that part in the middle
    target.y += (own.up || 0) - tall * (bottom - top) / 2 / H;
    const cam3 = view.camera;
    // right: pixels at the right side that something else takes (below 0: at the left side). The lens moves, not the camera, so the person still turns on the spot
    const aside = (own.right || 0) / H * Math.tan(THREE.MathUtils.degToRad(own.fov) / 2) * cam3.getFilmWidth();
    if (cam3.fov !== own.fov || cam3.filmOffset !== aside) { cam3.fov = own.fov; cam3.filmOffset = aside; cam3.updateProjectionMatrix(); }
    const dist = tall / 2 / Math.tan(THREE.MathUtils.degToRad(own.fov) / 2), a = THREE.MathUtils.degToRad(own.az || 0), e = THREE.MathUtils.degToRad(own.el || 0);
    return {target, dist, position: target.clone().add(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(dist))};
  }
  function viewOf(name, box = null) {
    const {THREE, C: Cm} = M;
    const at = n => { const b = view.base?.bones.get(n); return b ? b.getWorldPosition(new THREE.Vector3()) : null; };
    if (own) return ownView(at);
    return Cm.presetView(THREE, name, {at, box: box || bodyBox(), fov: view.camera.fov, aspect: view.camera.aspect, side: cam.side, inset: insets(name)});
  }
  function camera(name, {instant = false} = {}) {
    if (name === 'reset') name = 'three-quarter';
    if (!CAMERAS.includes(name)) return;
    cam.moved = false;
    if (name === 'hands' && cam.preset === 'hands' && !instant) cam.side = cam.side === 'R' ? 'L' : 'R';
    else if (name !== 'hands') cam.side = 'R';
    else if (cam.preset !== 'hands' && [...slots.values()].some(s => s.part === 'watch' && !s.hidden)) cam.side = 'L';       // EXTRAS: the wrist with the watch first
    const prev = cam.preset;
    cam.preset = name;
    syncBar();
    if (store?.get && store.get().camera?.preset !== name) store.set({camera: {...store.get().camera, preset: name}});
    if (prev !== name || !instant) emit('camera:change', {preset: name});
    if (!view?.renderer || !base) return;
    const box = own ? null : bodyBox(), to = viewOf(name, box), c = view.controls;
    c.minDistance = 0.18; c.maxDistance = Math.max(4, viewOf('full', box).dist * 2.2);
    c.maxPolarAngle = Math.PI * 0.6;
    view.camera.near = 0.02; view.camera.far = 60; view.camera.updateProjectionMatrix();
    moveTo(to, instant);
  }
  function moveTo(to, instant) {
    const from = {target: view.controls.target.clone(), position: view.camera.position.clone()};
    if (instant || reduced() || !framed) {
      view.controls.target.copy(to.target); view.camera.position.copy(to.position); view.controls.update(); cam.tween = null; live?.cut(); view.render();
      return;
    }
    cam.tween = {path: M.C.orbitPath(M.THREE, from, to), t0: performance.now(), ms: M.C.EASE_MS};
    view.render();
  }
  function orbit(dTheta, dPhi) {
    const {THREE} = M, c = view.controls, off = view.camera.position.clone().sub(c.target);
    const s = new THREE.Spherical().setFromVector3(off);
    s.theta += dTheta;
    s.phi = Math.max(0.15, Math.min(c.maxPolarAngle || Math.PI * 0.6, s.phi + dPhi));
    view.camera.position.copy(c.target).add(off.setFromSpherical(s));
  }
  function turn(rad) {
    if (!view || !base) return;
    cam.moved = true;
    const {THREE} = M, c = view.controls, off = view.camera.position.clone().sub(c.target), s = new THREE.Spherical().setFromVector3(off);
    s.theta += rad;
    moveTo({target: c.target.clone(), position: c.target.clone().add(new THREE.Vector3().setFromSpherical(s))}, false);
  }
  function zoomBy(f) {
    if (!view || !base) return;
    cam.moved = true;
    const c = view.controls, off = view.camera.position.clone().sub(c.target);
    const d = Math.max(c.minDistance, Math.min(c.maxDistance, off.length() * f));
    moveTo({target: c.target.clone(), position: c.target.clone().add(off.setLength(d))}, false);
  }
  function setTurntable(on, save = true) {
    cam.turntable = !!on && !reduced();
    syncBar();
    if (save && store?.get) store.set({camera: {...store.get().camera, turntable: cam.turntable}});
    view?.wake?.();
  }
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    let used = true;
    if (k === 'ArrowLeft') turn(-0.26);
    else if (k === 'ArrowRight') turn(0.26);
    else if (k === 'ArrowUp') { if (view && base) { orbit(0, -0.12); view.controls.update(); view.render(); } }
    else if (k === 'ArrowDown') { if (view && base) { orbit(0, 0.12); view.controls.update(); view.render(); } }
    else if (k === '+' || k === '=') zoomBy(0.85);
    else if (k === '-' || k === '_') zoomBy(1 / 0.85);
    else if (/^[1-7]$/.test(k)) { lookOver(); camera(CAMERAS[Number(k) - 1]); }
    else if (k === 'r' || k === 'R') { lookOver(); camera('reset'); }
    else used = false;
    if (used) e.preventDefault();
  }
  // a click on the model: the garment under the pointer (viewer:pick), the body or nothing ({id: null}); double: frame it
  function pickAt(x, y, frame) {
    if (!view?.renderer || !base) return;
    const {THREE} = M, r = view.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, view.camera);
    const owner = new Map();
    for (const [k, s] of view.slots) owner.set(s.root, k);
    const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const list = [];
    view.root.traverse(o => { if ((o.isMesh) && shown(o)) list.push(o); });
    const hit = ray.intersectObjects(list, false)[0];
    let key = null;
    for (let p = hit?.object; p && key == null; p = p.parent) if (owner.has(p)) key = owner.get(p);
    const id = key && key !== 'preview' && !key.startsWith('base-') ? key.replace(/#hd$/, '') : null;
    const s = id ? slots.get(id) : null;
    if (frame && s) { frameSlot(id); return; }
    emit('viewer:pick', {id: s ? id : null, slot: s ? (s.item?.slot || s.part || null) : null});
  }
  function frameSlot(id) {
    cam.moved = true;
    const {THREE} = M, r = view.slots.get(id)?.root;
    if (!r) return;
    const box = new THREE.Box3().setFromObject(r, true);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
    const tt = Math.tan(THREE.MathUtils.degToRad(view.camera.fov) / 2);
    const d = Math.max(0.35, Math.max(size.y * 1.25 / 2 / tt, size.x * 1.25 / 2 / (tt * view.camera.aspect)));
    const dir = view.camera.position.clone().sub(view.controls.target).normalize();
    moveTo({target: centre, position: centre.clone().addScaledVector(dir, d)}, false);
  }
  // EXTRAS: a tattoo looked at (the list of tattoos, the outfit editor): it is on the skin at once, worn or not, and the
  // camera goes to the side it is seen best from; look: false leaves it where it is. Where the arms are in the way they go
  // out for the look. Without an id only the worn ones are there again, and the look is over.
  // -> null: not known where it goes, or no body of the character's own there; else {covered: clothes lie over it}
  async function tattoo(id, {look = true, instant = false, bar = false} = {}) {
    shownInk = id && who ? {who, id} : null;
    if (!bar) lookOver();
    if (!base || C?.npc || !view?.renderer) return null;
    await reInk(who);
    const find = () => (id && shownInk?.id === id && base && view?.renderer && !C?.npc ? M.Tt.whereIs(M.THREE, view.base.root, bodyLayer, who, id) : null);
    lendArms(false);
    let at = find();
    if (!at) return null;
    const {THREE} = M;
    if (look) {
      const half = Math.tan(THREE.MathUtils.degToRad(view.camera.fov) / 2) * Math.min(1, view.camera.aspect), far = () => Math.max(0.45, at.size * 0.95 / half);
      let side = M.Tt.sideOf(THREE, view.base.root, bodyLayer, at, far());
      if (side.seen < 0.7 && !armsOut) { lendArms(true); at = find() || at; side = M.Tt.sideOf(THREE, view.base.root, bodyLayer, at, far()); }
      cam.moved = true;
      moveTo({target: at.at.clone(), position: at.at.clone().addScaledVector(side.dir, far())}, instant);
    }
    return {covered: underCloth(at)};
  }
  // do clothes lie over a tattoo? (its middle and both ends: a sleeve that stops half way still shows some). An arm hangs
  // next to the clothes of the body, so only what is close to it counts
  function underCloth(place) {
    const {THREE} = M, over = [], far = place.arm ? 0.05 : 0.15;
    for (const [k, s] of view.slots) if (!k.startsWith('base-') && s.root?.visible) s.root.traverse(o => { if (o.isMesh && o.visible) over.push(o); });
    for (const o of over) if (o.isSkinnedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); o.boundingSphere.radius = Math.max(o.boundingSphere.radius, 1.5); }   // (the arms may have moved since)
    return [place, ...place.ends].every(p => !p.bare || new THREE.Raycaster(p.at.clone().addScaledVector(p.out, far), p.out.clone().negate(), 0, far - 0.001).intersectObjects(over, false).length > 0);
  }
  let inkAt = '', inkRow = {key: '', ids: []};
  // the bar of a look, in the place of the camera panel: the next one, and a line when there's something to say
  function lookBar(on, text = dom.ink?.textContent || '') {
    if (!dom.look) return;
    dom.ink.textContent = text; dom.ink.hidden = !text;
    dom.inkNext.hidden = inkRow.ids.length < 2;
    dom.look.hidden = !on || !inkAt || (!text && dom.inkNext.hidden);
  }
  function lookOver() { inkAt = ''; lookBar(false, ''); lendArms(false); }
  // the camera panel's own way to them: one worn tattoo after the other, the ones in sight first
  async function nextInk() {
    const all = inkNow(who).split(',').filter(Boolean), key = [who, inkNow(who), ...view.slots.keys()].join();
    if (!all.length || !base || C?.npc) return;
    if (inkRow.key !== key) {
      lendArms(true);                                                        // (free of the hips; the look puts them where it needs them)
      const under = new Set(all.filter(id => { const at = M.Tt.whereIs(M.THREE, view.base.root, bodyLayer, who, id); return !at || underCloth(at); }));
      inkRow = {key, ids: [...all.filter(id => !under.has(id)), ...all.filter(id => under.has(id))]};
    }
    const id = inkRow.ids[(inkRow.ids.indexOf(inkAt) + 1) % inkRow.ids.length], r = await tattoo(id, {bar: true});
    if (shownInk?.id !== id) return;
    shownInk = null; inkAt = id;
    const held = dom.camPop?.contains(document.activeElement);
    camPop(false);
    lookBar(true, r?.covered ? t('This tattoo is under the clothes.') : '');
    if (held && !dom.inkNext.hidden) dom.inkNext.focus({preventScroll: true});
  }

  // ---- quality
  async function setQuality(qq, {hdplus: plus} = {}) {
    let next = normQ(qq || host.quality?.());
    if (next === 'hdp') { next = 'hd'; plus = true; }
    const plusChanged = typeof plus === 'boolean' && plus !== hdPlus;
    if (typeof plus === 'boolean') hdPlus = plus;
    if (next === quality) { if (plusChanged && hdWanted()) startHd(); return; }
    const before = quality;
    quality = next;
    cancelHd();
    queue?.cancel(tier => tier !== 'web');
    if (!view?.renderer) return;
    // Simple is set when a view is made (no smoothing), so going in or out of it makes the view again
    if ((before === 'simple') !== (next === 'simple')) { await rebuild(); return; }
    view.setTier(next === 'hdp' ? 'hd' : next);
    cache.max = M.S.CACHE_BYTES[phone() && next !== 'simple' ? 'phone' : next === 'hdp' ? 'hd' : next] || cache.max;
    if (hdWanted()) startHd();
    else await downToWeb();
    hdBadge();
  }
  // back to the web files of every piece shown in HD (from the cache when they're kept)
  async function downToWeb() {
    const {THREE, L, S} = M, v = view;
    hd.done = hd.total = 0;
    if (base && base.tier !== 'web') {
      const e = await template(S.tiersFor(C.base, 'web')[0].src, 'web', {kind: 'base'}).catch(() => null);
      if (e) await skinBody(e, 'web').catch(() => {});
      if (e && v === view) {
        const U = L.pieceUniforms(THREE); U.sgFade.value = 0;
        const r = v.replaceBase(instance(e, U, {base: true}), {meshLayers: C.layers || {}});
        for (const o of r?.old || []) o.userData.sgOld = true;
        const old = base; base = {key: e.key, tier: 'web', uniforms: U, src: C.base};
        afterChange(); await crossFade([U], [old.uniforms]); v.dropMeshes(r?.old || []); unpin(old.key);
      }
    }
    for (const s of [...slots.values()]) {
      if (s.tier === 'web' || v !== view) continue;
      const e = await template(S.tiersFor(srcOf(s.item.m3d), 'web')[0].src, 'web').catch(() => null);
      if (!e || slots.get(s.id) !== s) continue;
      const U = L.pieceUniforms(THREE); U.sgFade.value = 0;
      const tmp = `${s.id}#hd`, m3d = s.item.m3d;
      const made = instance(e, U, {item: clothOf(s.item)});
      made.userData.sgShoe = s.part === 'feet'; made.userData.sgCloth = CLOTH.has(s.part);
      v.putSlot(tmp, made, {tint: tintOf(m3d, made), layer: m3d.layer || '', hides: hidesOf(m3d), defer: true});
      afterChange(); await crossFade([U], [s.uniforms]);
      v.removeSlot(s.id, false); v.renameSlot(tmp, s.id); unpin(s.key);
      Object.assign(s, {key: e.key, tier: 'web', uniforms: U});
      if (s.hidden) v.setHidden(s.id, true, false);
      afterChange();
    }
    if (hairTier() !== 'web' && C.hair) {
      const e = await template(S.tiersFor(C.hair, 'web')[0].src, 'web').catch(() => null);
      if (e && v === view) await putBaseHair([{slot: 'base-hair', entry: e, tier: 'web'}]);
    }
  }
  // the view made again (quality in or out of Simple, after a lost context): every piece loads on the new one
  async function rebuild() {
    if (paused) return;
    teardown();
    if (who) await setCharacter(who, {shape});
  }
  function teardown() {
    dressCtl?.abort(); peekCtl?.abort(); peeked = ''; fetched.clear(); cancelHd();
    for (const l of loading.values()) l.ctl.abort();
    loading.clear();
    clearTimeout(busyTimer); busyTimer = 0; if (dom.busy) dom.busy.hidden = true;
    endPreview(true);
    queue?.cancel();
    fades.clear(); cam.tween = null;
    still.obj?.dispose(); still.obj = null; still.go = false;
    live?.dispose(); live = null;
    idle.rig?.forget(); idle.rig = null; idle.roots = []; idle.active = false; idle.amp = 0; idle.rebind = true;
    clearTimeout(scalpTimer); scalpKey = '';
    coverRun++; coverBusy = false; clearTimeout(coverTimer); coverTimer = 0; coverCache.clear();
    if (contact) { for (const m of [contact.body, ...contact.feet]) { m.geometry.dispose(); m.material.dispose(); } contact.tex.dispose(); contact = null; }
    if (view) { try { view.dispose(); } catch { /* gone already */ } }
    lookCtl?.abort(); lk = null;
    view = null; base = null; baseHair = []; slots.clear(); lit = null; wrap = null; clearTimeout(buildRest);
    cache?.clear(); cache = null;
    perf.bytesDirty = true;
  }
  // the WebGL context lost (the graphics memory ran out): the page's rule, Simple from now on and the view made again;
  // on Simple already it says so and waits for Show in 3D
  function onLost(e) {
    e.stopPropagation?.();
    const lostQ = e.detail?.quality || view?.quality || quality;
    // the page's rule through the host (CONTRACT.md 3, host.lost); without one, again unless it was Simple already
    let again = lostQ !== 'simple';
    try { if (typeof host.lost === 'function') again = !!host.lost(lostQ); } catch { /* the page's rule failed: keep ours */ }
    emit('viewer:lost', {quality: lostQ});
    teardown();
    if (again) { quality = normQ(host.quality?.() || 'simple'); if (quality === normQ(lostQ)) quality = 'simple'; lostNote = t(quality === 'simple' ? 'The 3D view ran out of memory, so it’s on Simple quality now.' : 'The 3D view ran out of memory, so it’s a little less detailed now.'); note(lostNote); setTimeout(() => { if (!disposed) setCharacter(who, {shape}).then(() => setTimeout(() => { if (lostNote) { lostNote = ''; note(''); } }, 6000)); }, 0); }
    else note(t('The 3D view ran out of memory. Close other programs or browser tabs, then load it again.'), true);
  }
  function onHostUpdate() {
    const m3 = waitModels ? host.models3d?.() : null;
    if (m3 && !m3.manifest && (m3.failed || m3.error)) { waitModels = null; note(t('Couldn’t get the model. Check your internet connection and try again.'), true); }
    if (waitModels && host.models3d?.()?.manifest) { const w = waitModels; waitModels = null; setCharacter(w, {shape}); return; }
    const hq = normQ(host.quality?.() || quality);
    if (hq !== quality && !(quality === 'hdp' && hq === 'hd')) setQuality(hq);
    // another model picked (NPC swap's look, or the own look back): the stage draws it (1.61.0)
    else if (who && base && !paused && npcNow(who) !== npcWant) setCharacter(who, {shape});
    else if (who && base && !paused && !asNow(who)) reInk(who);                          // EXTRAS
  }

  // ---- stage (lane B), pictures, counters
  function setStage(s) {
    if (stage && stage !== s) { try { stage.dispose?.(); } catch { /* lane B's */ } }
    stage = s || null;
    if (view?.renderer && stage) { try { stage.apply?.(three()); } catch (e) { emit('error', {module: NAME, code: 'stage', detail: String(e?.message || e)}); } view.render(); }
  }
  function three() { return view?.renderer && M ? {THREE: M.THREE, scene: view.scene, camera: view.camera, renderer: view.renderer, viewer: view} : null; }
  // a still picture drawn off the screen: the view's drawing buffer is resized for one frame (so tone mapping and
  // smoothing are the view's own), read into a canvas, scaled down when supersampled, and the view drawn again
  async function renderTo(w, h, opts = {}) { return settled(() => renderNow(w, h, opts)); }
  // EXTRAS: fn draws a picture (here, or Photo mode and the share card in lighting.js): of someone dressed, in the still
  // pose, with nothing half way on or off, neither now nor while it is drawn (crossFade). null without anybody to draw
  let stills = 0;
  async function settled(fn) {
    holdPose(true); stills++;
    try { return await steady() ? await fn() : null; } finally { stills--; holdPose(false); }
  }
  async function steady(ms = 9000) {
    const v = view, t0 = performance.now(), wait = () => !base || !!charBusy || bare() || loading.size > 0 || culling || coverBusy || !!coverTimer || !!falling;
    while (v?.renderer && v === view && !paused && wait() && performance.now() - t0 < ms) await new Promise(r => setTimeout(r, 60));
    if (!v?.renderer || v !== view || !base || bare()) return false;
    for (let i = 0; i < 5 && fades.size; i++) {
      for (const f of [...fades]) { for (const U of f.outs) { U.sgFade.value = 1; U.sgFadeSide.value = 1; } fades.delete(f); f.done(); }
      await new Promise(r => setTimeout(r));                              // who waited for it takes the old copy off
    }
    return true;
  }
  // EXTRAS: fn with the whole person, from head to toe, in a picture that takes this part of the view's height, then the view
  // as it was. The person is as tall on a wide stage as on a narrow one
  async function headToToe(part, fn) {
    const v = view, c = v?.camera, t = v?.controls?.target;
    if (!v?.renderer || !base || !t) return fn();
    const was = {own, preset: cam.preset, moved: cam.moved, at: c.position.clone(), to: t.clone(), fov: c.fov, off: c.filmOffset};
    cam.tween = null;
    frame({on: 'body', fit: bodyBox().getSize(new M.THREE.Vector3()).y * 1.16 / part, fov: 24, az: -24, el: 3}, {instant: true});
    try { return await fn(); } finally {
      own = was.own;
      if (v === view && base) {
        camera(was.preset, {instant: true});
        c.fov = was.fov; c.filmOffset = was.off; c.updateProjectionMatrix();
        c.position.copy(was.at); t.copy(was.to); v.controls.update(); cam.moved = was.moved; v.render();
      }
    }
  }
  async function renderNow(w, h, {transparent = false, scale = 1} = {}) {
    const v = view;
    if (!v?.renderer || !base || typeof document === 'undefined') return null;
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const r = v.renderer, gl = r.getContext(), dims = gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [4096, 4096];
    const max = Math.min(8192, r.capabilities.maxTextureSize || 4096, dims[0], dims[1]);
    let s = Math.max(1, Math.min(4, Number(scale) || 1));
    while (s > 1 && (w * s > max || h * s > max)) s = Math.max(1, s - 0.5);
    if (w * s > max || h * s > max) { const k = max / Math.max(w * s, h * s); w = Math.floor(w * k); h = Math.floor(h * k); }
    if (live) return picture(w, h, {transparent});
    const W = Math.round(w * s), H = Math.round(h * s);
    const cam0 = v.camera, aspect0 = cam0.aspect, fov0 = cam0.fov, pr0 = r.getPixelRatio(), size0 = r.getSize(new M.THREE.Vector2());
    const bg0 = v.scene.background, clear0 = r.getClearAlpha(), res0 = hairShared.sgRes.value.clone();
    try {
      // the same subject: the vertical field of view kept, widened when the picture is narrower than the view
      const a = W / H;
      if (a < aspect0) cam0.fov = M.THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(M.THREE.MathUtils.degToRad(fov0) / 2) * aspect0 / a));
      cam0.aspect = a; cam0.updateProjectionMatrix();
      r.setPixelRatio(1); r.setSize(W, H, false);
      if (gl.drawingBufferWidth < W || gl.drawingBufferHeight < H) throw new Error('picture too large');
      if (transparent) { v.scene.background = null; r.setClearAlpha(0); if (stage?.override) stage.override.noRoom = true; }
      hairShared.sgRes.value.set(W, H);
      r.render(v.scene, cam0);
      const out = document.createElement('canvas');
      out.width = w; out.height = h;
      const g = out.getContext('2d');
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      // not transparent: the backdrop's colour under the picture (a plain backdrop is drawn behind the canvas, not in it)
      if (!transparent) {
        const c = v.scene.background?.isColor ? '#' + v.scene.background.getHexString() : store?.get?.().lighting?.colour;
        g.fillStyle = /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#16152b';
        g.fillRect(0, 0, w, h);
      }
      g.drawImage(r.domElement, 0, 0, W, H, 0, 0, w, h);
      return await new Promise(res => out.toBlob(b => res(b), 'image/png'));
    } catch (e) {
      emit('error', {module: NAME, code: 'picture', detail: String(e?.message || e)});
      return null;
    } finally {
      cam0.fov = fov0; cam0.aspect = aspect0; cam0.updateProjectionMatrix();
      v.scene.background = bg0; r.setClearAlpha(clear0); if (transparent && stage?.override) stage.override.noRoom = false;
      r.setPixelRatio(pr0); r.setSize(size0.x, size0.y, false);
      hairShared.sgRes.value.copy(res0);
      v.render?.();
    }
  }
  // EXTRAS: the same made of many frames (viewer-live.js), beside the view, which stays as it is
  async function picture(w, h, {transparent = false} = {}) {
    clearTimeout(scalpTimer); scalpNow();
    const v = view, cam = v.camera.clone(), a = w / h, aspect0 = v.camera.aspect;
    if (a < aspect0) cam.fov = M.THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(M.THREE.MathUtils.degToRad(cam.fov) / 2) * aspect0 / a));
    cam.aspect = a; cam.updateProjectionMatrix();
    const bg = v.scene.background, around = f => {
      if (!transparent) { f(); return; }
      v.scene.background = null; if (stage?.override) stage.override.noRoom = true;
      try { f(); } finally { v.scene.background = bg; if (stage?.override) stage.override.noRoom = false; }
    };
    try {
      const shot = await live.picture(v.scene, cam, w, h, {around, alive: () => v === view && !disposed, passes: rush() ? 14 : undefined});
      if (!shot) return null;
      let out = shot;
      if (!transparent) {
        // the backdrop's colour under the picture (a plain backdrop is drawn behind the canvas, not in it)
        out = document.createElement('canvas'); out.width = w; out.height = h;
        const g = out.getContext('2d'), c = store?.get?.().lighting?.colour;
        g.fillStyle = /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#16152b'; g.fillRect(0, 0, w, h); g.drawImage(shot, 0, 0);
      }
      return await new Promise(res => out.toBlob(b => res(b), 'image/png'));
    } catch (e) {
      emit('error', {module: NAME, code: 'picture', detail: String(e?.message || e)});
      return null;
    } finally { view?.render?.(); }
  }
  function stats() {
    const f = view?.stats?.() || {ms: 0, calls: 0, triangles: 0};
    if (perf.bytesDirty && view && M) { perf.bytes = M.S.estimateBytes(view.scene); perf.bytesDirty = false; }
    const tiers = new Set([base?.tier, ...[...slots.values()].map(s => s.tier)].filter(Boolean));
    return {fps: perf.draws.filter(x => performance.now() - x < 1000).length, frameMs: f.ms || 0, drawCalls: f.calls || 0, triangles: f.triangles || 0,
      gpuBytes: view ? perf.bytes : 0, hd: {...hd}, tier: tiers.size > 1 ? 'mixed' : [...tiers][0] || 'web', quality, build: buildWas, cache: cache ? {bytes: cache.bytes, entries: cache.size} : null,
      covering: culling || coverBusy || !!coverTimer || !!falling, queue: queue?.stats() || null, slicer: slicer?.stats() || null, hdJobs: [...hdJobs.values()].map(j => `${j.key}:${j.tier}:${j.state}`),
      still: live ? {passes: live.film.count, of: live.film.max, ms: Math.round(live.film.watch.ms * 10) / 10, size: live.film.size, lamps: live.lamps.lamps.length, waiting: live.lamps.waiting, cloth: live.tiles.waiting()} : still.obj ? {passes: still.obj.count, of: still.obj.max} : null, pose: armsOut ? 'bind' : stance.key || 'bind',
      // 1.62.0: the idle animation (on: the switch; active: moving now; fps: its frame rate; holds: photos and pictures)
      idle: {on: idle.on && !calm(), active: idle.active, amp: Math.round(idle.amp * 100) / 100, fps: idle.fps, gap: M ? Math.round(view ? idleGap() : 0) : 0, cost: Math.round(idle.cost * 10) / 10, holds: idle.holds,
        wanted: !!M && idleWanted(), seen: idle.seen, shown: idle.shown, clock: Math.round(idle.clock * 10) / 10,
        rig: idle.rig?.stats?.() || null},
      // 1.61.0: the NPC look drawn ('' for the player's own model); EXTRAS asked: the one asked for
      model: C?.npc || '', asked: npcWant, char: base ? who : '', making: !!charBusy,
      // 1.60.0: what is drawn and loading, and the camera (the QA probe checks a piece change never moves it)
      pieces: [...slots.values()].map(x => ({id: x.id, hidden: !!x.hidden, ...(want.some(p => p.id === x.id && p.plain) ? {plain: true} : {})})), dressed: !!base && !bare(), loading: [...loading.keys()], paused,
      camera: view?.camera ? {preset: cam.preset, moved: !!cam.moved, at: view.camera.position.toArray().map(x => Math.round(x * 1000) / 1000)} : null};
  }

  // ---- extras around the contract: view events by name, and one piece shown (view only, the outfit untouched)
  function on(name, fn) { const n = name.includes(':') ? name : `viewer:${name}`; return bus ? bus.on(n, fn) : () => {}; }
  function wear(id) { if (!HEX8.test(id || '') || asked.some(p => p.id === id)) return Promise.resolve(); return dress([...asked, {id, hidden: false}]); }

  // a drawn piece painted again (ctx.paint), and one frame for what it changed
  function repaint(wanted) { for (const id of slots.keys()) { const r = view?.slots.get(id)?.root; if (r && wanted(id)) ctx.paint?.(id, r, M.THREE); } }
  function redraw() { still.go = false; view?.render(); }

  function dispose() {
    disposed = true; clearTimeout(rimT); clearTimeout(peekTimer); trying = null;
    for (const f of offs.splice(0)) { try { f(); } catch { /* gone */ } }
    teardown();
    away?.dispose();
    queue?.dispose(); queue = null;
    el?.querySelector?.('[data-wdx-view]')?.remove?.();
    el = null; dom = {}; stage = null;
  }
  return {get live() { return live; }, mount, setCharacter, asNow, dress, preview, endPreview, camera, frame, turn, zoom: zoomBy, highlight, setHidden, setQuality, setStage, tattoo, tattoosChanged: () => (who ? reInk(who) : null), tryBody, readyBody, peek, renderTo, settled, headToToe, stats, three, showLook, on, wear, dye, lend, prefetch, files, pause, holdPose, idle: setIdle, repaint, redraw, dispose};
}
