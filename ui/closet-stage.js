// Vice Versa's own 3D stage: Lucia or Jason in the game's walk-in wardrobe under one warm light, without the Wardrobe
// editor around them. The outfit wall and the hair screen (ui/closet.js) use it. It is the new Wardrobe's own viewer and
// lighting (wardrobe/viewer.js, lighting.js) on a small context of its own, so nothing here changes the editor's draft or its
// lighting. One picture at a time: open() answers the handle, dispose() lets the graphics memory go.
export const NAME = 'stage';

// the lights: a soft key from the front left, a little fill, and a warm edge from behind
const key = {c: '#fff0e0', i: 5, az: -42, el: 34, spot: {angle: 0.27, penumbra: 1}};
const side = {c: '#ffe8d6', i: 1.3, az: 45, el: 12, spot: {angle: 0.27, penumbra: 1}};
const head = (back, rim) => ({lights: [key, side, {c: '#fff6ec', i: back, az: 160, el: 38}, {c: '#ffdcb8', i: rim, az: -150, el: 30}],
  hemi: null, env: 0.42, exposure: 1, ground: 0.75, tint: '#1b222b'});
export const LIGHT = Object.freeze({
  body: {lights: [key, {c: '#ffe8d6', i: 1.15, az: 45, el: 12, spot: {angle: 0.27, penumbra: 1}}, {c: '#fff6ec', i: 1.7, az: 160, el: 38}],
    hemi: null, env: 0.3, exposure: 1.12, ground: 0.75, tint: '#1b222b'},
  head: head(1.5, 1), headDark: head(3, 2.2),       // more light from behind for short dark hair
});
// how the pictures and the live view are framed (viewer.js frame)
export const VIEW = Object.freeze({
  body: {on: 'body', fit: 1.86, az: -24, el: 3, fov: 30},
  card: {on: 'body', fit: 1.5, up: 0.26, az: -24, el: 2, fov: 15},
  head: {on: 'head', fit: 0.42, az: -16, el: 2, fov: 18},
});
const query = () => { try { return new URL(import.meta.url).search; } catch { return ''; } };

// root: an element the stage fills; host: the page's bridge (app.js nw3Host)
// isTop: id => true for a piece the 3D list calls an accessory that is a top all the same (a corset)
// spare: who => [a plain top, plain trousers], worn when what is asked for has none that can be drawn
// rush: nobody is looking (the wall's pictures), so everything goes in at once with no fades and no waiting for frames
// the code of all this, fetched before it is needed
export const warm = () => { const v = query(); return Promise.all(['bus', 'store', 'viewer', 'lighting', 'avatar-stream', 'viewer-look', 'viewer-hair', 'viewer-live', 'viewer-lamps', 'viewer-film', 'viewer-cloth', 'viewer-coat', 'viewer-still', 'viewer-camera', 'viewer-idle', 'viewer-stances', 'viewer-npc', 'viewer-dress'].map(n => import(`./wardrobe/${n}.js${v}`))).catch(() => {}); };
export async function open(root, host, {who = 'lucia', light = 'body', spare = () => [], isTop = () => false, rush = false} = {}) {
  const v = query(), abort = new AbortController();
  const [Bus, Store, Viewer, Lighting] = await Promise.all(['bus', 'store', 'viewer', 'lighting'].map(n => import(`./wardrobe/${n}.js${v}`)));
  const ctx = {
    root, host, signal: abort.signal, rush: () => rush, rig: LIGHT[light] || LIGHT.body,
    t: (s, ...a) => String(host.T?.(s) ?? s).replace(/\{(\d+)\}/g, (m, i) => a[i] ?? m),
    esc: host.esc,
    css(name) {
      if (document.querySelector(`link[data-wdx-css="${name}"]`)) return;
      document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="${new URL('wardrobe/' + name, import.meta.url).pathname + v}" data-wdx-css="${name}">`);
    },
    announce() {}, layout: () => 'phone',
    prefs: {get: (k, d = null) => (k === 'idle' ? false : d), set() {}},   // its own light and camera; standing still, so the smooth still picture is drawn
  };
  ctx.bus = (Bus.create || (() => Bus))(ctx);
  ctx.store = Store.create({bus: ctx.bus, session: null, initial: {who, file: '', quality: host.quality?.() || 'web'}});
  ctx.store.set({lighting: {mood: 'neutral', backdrop: 'room', colour: '#1b222b', lights: []}});
  const viewer = ctx.viewer = Viewer.create(ctx);
  const lighting = ctx.lighting = Lighting.create(ctx);
  root.classList.add('wdx');
  viewer.mount(root);
  let closed = false;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // the room is on, or there is none to wait for
  const placed = () => { const x = viewer.three?.()?.viewer, b = x?.bd; return !b?.kind || b.on || b.state === 'failed' || x.quality === 'simple'; };
  // nobody is ever shown half dressed: which of these pieces cover the top and the legs, and whether both are on (an
  // outfit of Jason's may leave his chest bare, as in the game)
  const partOf = (w, id) => { const g = host.models3d?.()?.manifest?.items?.[w]?.[id]; return g?.src?.web ? g.slot : ''; };
  const covers = (w, ids) => { const p = ids.map(id => { const s = partOf(w, id); return s === 'accessory' && isTop(id) ? 'top' : s; }); return {top: w === 'jason' || p.some(x => ['full', 'top', 'outer'].includes(x)), legs: p.some(x => ['full', 'bottom'].includes(x))}; };
  const decent = () => { const s = viewer.stats(); if (!s.dressed) return false; const c = covers(s.char, s.pieces.filter(x => !x.hidden).map(x => x.id)); return c.top && c.legs; };
  const settled = () => { const s = viewer.stats(); return !!s.char && !s.making && !s.loading.length && !s.covering && decent(); };
  const full = () => { const s = viewer.stats(); return settled() && placed() && s.hd.done >= s.hd.total && !(s.queue?.running || s.queue?.queued); };
  // until test() holds for two looks in a row, or the time is up; false when it never did
  async function until(test, ms, signal) {
    for (const t0 = performance.now(); performance.now() - t0 < ms;) {
      if (closed || signal?.aborted) return false;
      if (test()) { await sleep(rush ? 30 : 90); if (!closed && test()) return true; }
      await sleep(rush ? 25 : 120);
    }
    return false;
  }
  return {
    viewer, bus: ctx.bus,
    get who() { return viewer.stats().char || ''; },
    rush(on) { rush = !!on; },
    files: ids => viewer.files(ids),
    relight(name) { if (LIGHT[name] && ctx.rig !== LIGHT[name]) { ctx.rig = LIGHT[name]; ctx.bus.emit('quality:change', {}); } },
    async wear(w, ids, dye = null) {
      // the 3D list first: the viewer only waits for it when the page tells it so
      if (!host.models3d?.()) host.loadModels3d?.();
      await until(() => { const m = host.models3d?.(); return m?.manifest || m?.failed || m?.error; }, 30000);
      if (closed) return;
      if (w !== viewer.stats().char) await viewer.setCharacter(w);
      if (closed) return;
      viewer.dye(dye || {});
      await host.needPieces?.(w, ids);
      if (closed) return;
      const on = covers(w, ids), [top, legs] = spare(w);
      if (!on.top && top) ids = [...ids, top];
      if (!on.legs && legs) ids = [...ids, legs];
      await viewer.dress([...new Set(ids)].map(id => ({id})));
    },
    dressed: (ms = 20000, signal) => until(settled, ms, signal),       // every piece on, in some quality
    placed: (ms = 6000) => until(() => settled() && placed(), ms),     // and in the room
    get full() { return full(); },
    ready: (ms = 45000, signal) => until(full, ms, signal),            // and in the best one
    frame: (o, opts) => viewer.frame(o, opts),
    // a still picture as a Blob (JPEG), framed on its own; the view on screen goes back as it was
    async shot(o, w, h, back = null) {
      if (closed) return null;
      viewer.frame(o, {instant: true});
      const png = await viewer.renderTo(w, h, {scale: 1.5});
      viewer.frame(back || o, {instant: true});
      if (!png) return null;
      const url = URL.createObjectURL(png);
      try {
        const img = new Image(); img.src = url; await img.decode();
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
      } catch { return null; } finally { URL.revokeObjectURL(url); }
    },
    dispose() {
      if (closed) return;
      closed = true; abort.abort();
      for (const m of [lighting, viewer, ctx.store]) { try { m.dispose(); } catch { /* gone already */ } }
      root.classList.remove('wdx');
    },
  };
}
