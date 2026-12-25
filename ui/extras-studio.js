// EXTRAS: "Vice Studio" (Vice Versa only, not part of Save Garage by NotHGM).
// Every 3D view (ui/viewer3d.js calls SGExtras3D.add(viewer)) gets a small "Vice Studio" button. It writes the model on
// show (the car as built, or the character as dressed and posed) to one GLB with three.js's own GLTFExporter, keeps it in
// this browser's IndexedDB, and opens studio-next.html, the showroom (ui/studio-next.js): a garage over a city, a light
// sweep, camera views, wallpapers and a path traced Photo mode. The last car and the last character are each kept, so
// the showroom can stand the character by the car. Nothing leaves this computer.
(() => {
  'use strict';
  const DB = 'vv-studio-next', STORE = 'h';
  // a slanted white plate, as every main button of the app
  const style = 'position:absolute;top:10px;left:10px;z-index:5;display:flex;gap:7px;align-items:center;min-height:36px;padding:0 17px;border:0;border-radius:0;'
    + 'background:rgba(255,255,255,.94);color:#17141f;font:700 16px/1 var(--sg-font-display,system-ui),sans-serif;font-stretch:66%;letter-spacing:.03em;'
    + 'text-transform:uppercase;cursor:pointer;clip-path:polygon(7px 0,100% 0,calc(100% - 7px) 100%,0 100%)';

  function idb() {
    return new Promise((ok, no) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  }
  // 'last': the one this press sends; 'car' / 'person': the newest of each kind, for the showroom's "Together";
  // 'carPrev' / 'personPrev': the one before it
  async function keep(value) {
    const db = await idb();
    await new Promise((ok, no) => {
      const t = db.transaction(STORE, 'readwrite'), s = t.objectStore(STORE);
      // the one this replaces is kept once more ('carPrev' / 'personPrev'): the showroom's Before and after
      const was = s.get(value.kind);
      was.onsuccess = () => { if (was.result?.glb) s.put(was.result, value.kind + 'Prev'); s.put(value, value.kind); };
      s.put(value, 'last');
      t.oncomplete = ok; t.onerror = () => no(t.error);
    });
    db.close();
  }

  // the model on show as one GLB. Strand hair (fat lines) and other non-mesh helpers can't go into a glTF: hidden while
  // the file is written, then shown again
  async function exportView(viewer) {
    const {GLTFExporter} = await import('./vendor/three-exporter/GLTFExporter.js');
    const off = [];
    viewer.root.traverse(o => {
      if (o.visible && !o.isMesh && (o.isLine || o.isPoints || o.isSprite)) { off.push(o); o.visible = false; }
      else if (o.visible && o.isMesh && (o.isLineSegments2 || o.material?.isLineMaterial || o.geometry?.isInstancedBufferGeometry)) { off.push(o); o.visible = false; }
    });
    let back = null;
    try {
      back = await (await import('./studio-pictures.js')).lend(viewer.renderer, viewer.root);
      return await new GLTFExporter().parseAsync(viewer.root, {binary: true, onlyVisible: true, maxTextureSize: 2048});
    } finally { back?.(); for (const o of off) o.visible = true; }
  }

  // The showroom takes the model straight from this page's 3D view (ui/studio-direct.js): nothing is written first, so
  // it opens at once. A showroom that is already open is used again (a character joins the car that is there).
  // Only where that can't be (the new tab can't reach this one) is a file written and kept
  let win = null;
  async function go(viewer, btn) {
    const kind = viewer.vehicle ? 'car' : 'person';
    if (kind === 'car') sent = viewer; else sentPerson = viewer;
    const label = btn.querySelector('span');
    const done = t => { label.textContent = t; setTimeout(() => { label.textContent = 'Vice Studio'; }, 4000); };
    try {
      if (win && !win.closed && win.ViceStudio?.take) {
        win.focus();
        label.textContent = 'Sending…';
        if (await win.ViceStudio.take(kind, {keep: false})) return done('Shown in Vice Studio');
      }
    } catch (e) { console.warn('Vice Studio: the open showroom didn’t take it', e); }
    // opened now, inside the click, so the browser doesn't block it
    const token = Math.random().toString(36).slice(2);
    win = window.open('studio-next.html#d=' + kind + '&t=' + token, '_blank');
    if (!win) return done('Pop-up blocked: allow it, then press again');
    let reach = false;
    try { reach = win.opener === window; } catch { /* another process */ }
    if (reach) return done('Opened in a new tab');
    label.textContent = 'Preparing…';
    try {
      const glb = await exportView(viewer);
      await keep({token, kind, glb, at: Date.now()});
      done('Opened in a new tab');
    } catch (e) {
      console.error('Vice Studio export', e);
      done('Couldn’t copy this model (' + (e?.message || 'error') + ')');
      try { win?.close(); } catch { /* closed */ }
    }
  }

  // THE BRIDGE the showroom's Edit panel uses (ui/studio-edit.js, from the tab this button opened): which 3D view the
  // car came from, whether it is still building the car, and a fresh copy of the car after a pick. The picks themselves
  // are this page's own buttons, pressed for the player: nothing is written to a save any other way.
  const views = new Set();
  let sent = null, sentPerson = null;
  // VICE VERSA (faster car swaps): while the showroom covers the page, the editor's own 3D views are not
  // seen, so drawing them would only slow a pick down. The showroom
  // takes the car from the view's scene, not its picture, so the views skip drawing (only their scene's places are
  // brought up to date, which the showroom reads) until it closes, and are drawn once then. The randomizer's small
  // view keeps drawing (its picture is shown over the showroom). ?vshide=0 or localStorage vv-studio-hide = 0: off
  const hideOff = () => { try { return /[?&]vshide=0/.test(location.search) || localStorage.getItem('vv-studio-hide') === '0'; } catch { return false; } };
  function hush(v) {
    if (!v || v.vvHushed || hideOff() || v.host?.closest?.('[data-rz-host]')) return;
    v.vvHushed = {draw: Object.hasOwn(v, 'draw') ? v.draw : null, aaKick: Object.hasOwn(v, 'aaKick') ? v.aaKick : null, owed: false};
    try { v.aaKick?.(false); } catch { /* nothing under way */ }
    v.draw = function (...a) { if (this.host?.closest?.('[data-rz-host]')) { unhush(this); return this.draw(...a); } this.vvHushed.owed = true; try { this.scene?.updateMatrixWorld(); } catch { /* a view being taken down */ } };
    v.aaKick = function () {};
  }
  function unhush(v) {
    const h = v?.vvHushed;
    if (!h) return;
    v.vvHushed = null;
    if (h.draw) v.draw = h.draw; else delete v.draw;
    if (h.aaKick) v.aaKick = h.aaKick; else delete v.aaKick;
    if (h.owed) try { v.render?.(); } catch (e) { console.error('Vice Studio', e); }
  }
  const hushAll = on => { for (const v of views) if (on) hush(v); else unhush(v); };
  function watch(viewer) {
    if (views.has(viewer) || typeof viewer.loadAssembly !== 'function') return;
    views.add(viewer);
    if (emb) hush(viewer);
    viewer.vvBusy = 0; viewer.vvStamp = 0;
    for (const fn of ['loadAssembly', 'loadVehicle', 'setConfig']) {
      const was = viewer[fn];
      if (typeof was !== 'function') continue;
      viewer[fn] = async function (...a) {
        viewer.vvBusy++;
        try { return await was.apply(this, a); } finally { viewer.vvBusy--; viewer.vvStamp++; }
      };
    }
  }
  const bridge = {
    // the car view on the page now: the Car Editor Studio's if it is open, else the one the button was pressed on
    viewer() {
      for (const v of views) if (!v.host?.isConnected) views.delete(v);
      const all = [...views].filter(v => v.vehicle);
      return all.find(v => v.host.closest?.('.st-view') && !v.host.closest('[data-rz-host]')) || (sent && views.has(sent) ? sent : null) || all[0] || null;
    },
    // the view of one kind: the car's, or the character's the button was last pressed on
    view(kind) { return kind === 'person' ? (sentPerson?.host?.isConnected ? sentPerson : null) : bridge.viewer(); },
    panel: () => document.querySelector('aside.st-panel'),
    // the rest of the studio the showroom stands in for: its strip of cars, and its top bar (title, Undo, Redo, Save)
    strip: () => document.querySelector('.st aside.st-strip'),
    top: () => document.querySelector('.st header.st-top'),
    auto: () => !!emb?.auto,
    chosen: () => chosen,
    // EDIT CAR where no car editor is open: the button was pressed in the 3D pop-up of a car on the garage page. The car
    // that pop-up shows ('' when it isn't one), and the Car Editor Studio opened on it, with this showroom in front
    car: () => (sent && !bridge.panel() && sent.host?.closest?.('dialog.m3d')?.dataset.car) || '',
    edit() {
      const car = bridge.car(), list = document.querySelector('#panel');
      if (!car || !list) return false;
      const pop = sent.host.closest('dialog');
      unembed(); pop.close();
      const b = document.createElement('button');                 // the garage page's own button for it, pressed for the player
      b.type = 'button'; b.hidden = true; b.dataset.act = 'ge-open'; b.dataset.car = car;
      list.append(b); b.click(); b.remove();
      return true;
    },
    // what the 3D pop-up says while its model is on the way (the megabytes so far), for the showroom in front of it.
    // bad: why there won't be one
    says(kind) {
      const m = bridge.view(kind)?.host?.closest?.('dialog.m3d')?.querySelector('.m3d-msg'), text = m?.textContent.trim();
      return text ? {text, bad: m.classList.contains('is-err')} : null;
    },
    state() { const v = bridge.viewer(); return v ? {busy: v.vvBusy, stamp: v.vvStamp} : null; },
    // the car the Car Editor Studio is on now, by its name (the showroom checks it is the car it shows)
    carName: () => (document.querySelector('.st #st-car-n') || document.querySelector('.st .st-title > b'))?.textContent.trim() || '',
    // the pictures on the tiles of an open part (ui/studio-rimpics.js partPic): the 3D files one option is made of, null
    // where there are none, and the bytes of one of them
    partFiles(slot, part) {
      const m = globalThis.SGExtrasCar?.now?.()?.model, P = globalThis.SGExtrasPartFiles;
      try { return (m && part && P?.of(m, slot, part)) || null; } catch { return null; }
    },
    partBytes: src => globalThis.SGExtrasPartFiles.load(src),
    async copy(kind) {
      const v = bridge.view(kind || 'car');
      if (!v) return null;
      try { v.root.updateMatrixWorld(true); v.render?.(); } catch { /* drawn or not, the copy is taken */ }
      return exportView(v);
    }};

  // IN THE SAME PAGE: the showroom covers the whole window, on top of the editor, with its own Edit car panel; closing
  // it shows the editor again as it was left. It is a frame without an address of its own, filled with studio-next.html
  // as it is: same files, same rules for what the page may load (the frame takes this page's), and this page's own
  // import map word for word, so nothing new is allowed in. The frame hangs on <body>: the editor redraws itself
  // after every press, and a frame moved along with it would start over.
  let emb = null;
  // THE 3D POP-UP IS A WINDOW OF ITS OWN, above everything on the page (a modal <dialog>). A frame on <body> opened
  // behind it: nothing seemed to happen, and once the pop-up was closed its 3D view was gone, so the model never came.
  // With a pop-up open the showroom gets a window of its own, in front of it, and closing it shows the pop-up again
  const popUp = () => [...document.querySelectorAll('dialog[open]')].some(d => { try { return d.matches(':modal'); } catch { return false; } });
  function onTop(me) {
    const d = me.over = document.createElement('dialog');
    d.className = 'vv-sn-host';
    d.setAttribute('aria-label', 'Vice Studio');
    d.setAttribute('style', 'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:#07080c');
    d.append(me.frame);
    d.addEventListener('cancel', e => { e.preventDefault(); if (emb === me) leave(); });      // Esc, or a phone's back button
    d.addEventListener('close', () => { if (emb === me) leave(); });
    document.body.append(d);
    d.showModal();
  }
  async function embed(kind = 'car') {
    unembed();
    const me = emb = {frame: document.createElement('iframe'), focus: document.activeElement};
    try {
      const html = await (await fetch('studio-next.html')).text(), map = document.querySelector('script[type="importmap"]').textContent;
      if (emb !== me) return false;
      const editing = kind === 'car' && document.querySelector('.st .st-view');
      me.frame.srcdoc = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, () => '<script type="importmap">' + map + '</script>')
        .replace('<html', '<html' + (editing ? ' data-car-editor' : '') + ' data-embed="full" data-kind="' + (kind === 'person' ? 'person' : 'car') + '"')
        .replace('id="sn-leave" hidden', 'id="sn-leave"');
    } catch (e) { console.error('Vice Studio', e); if (emb === me) emb = null; return false; }
    me.frame.className = 'vv-sn-frame';
    me.frame.title = 'Vice Studio';
    me.frame.setAttribute('style', 'position:fixed;inset:0;width:100%;height:100%;z-index:940;border:0;background:#07080c;color-scheme:dark');
    if (popUp()) onTop(me); else document.body.append(me.frame);
    // the way out works from the first moment, before the showroom's own code has loaded
    const wire = setInterval(() => {
      const b = emb === me ? me.frame.contentDocument?.getElementById('sn-leave') : null;
      if (b || emb !== me) clearInterval(wire);
      b?.addEventListener('click', leave);
    }, 60);
    hushAll(true);
    clearInterval(rzTimer); rzTimer = setInterval(rzMirror, 250);
    me.frame.focus();
    return true;
  }
  // THE RANDOMIZER'S SMALL VIEW (Discover > Randomizer: a copy of the car with random parts, drawn at the top right of
  // the studio's own 3D view) is under the showroom. While the
  // showroom is up its picture is shown over it, in a box of this page; a click on a part goes to the real view
  let rzBox = null, rzTimer = 0;
  function rzMirror() {
    const src = emb && document.querySelector('.st .st-rz [data-rz-host] canvas');
    if (!src || !src.width || !src.height) { rzBox?.remove(); rzBox = null; return; }
    if (!rzBox) {
      rzBox = document.createElement('div');
      rzBox.className = 'vv-sn-rz';
      rzBox.setAttribute('style', 'position:fixed;right:14px;bottom:56px;width:min(34vw,460px);aspect-ratio:16/10;z-index:941;background:#0b0c10;border:1px solid rgba(255,255,255,.16);border-radius:12px;overflow:hidden;cursor:pointer');
      const c = document.createElement('canvas'), cap = document.createElement('span');
      c.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%');
      cap.setAttribute('style', 'position:absolute;left:0;right:0;bottom:0;padding:5px 8px;font:700 12px/1.3 system-ui,sans-serif;background:rgba(7,8,11,.72);color:#e8eaf0;pointer-events:none');
      rzBox.append(c, cap);
      // a click on a part: the same press, at the same place, on the view underneath (it picks the part's row)
      const pass = (type, e) => {
        const to = document.querySelector('.st .st-rz [data-rz-host] canvas');
        if (!to) return;
        const a = rzBox.getBoundingClientRect(), b = to.getBoundingClientRect();
        to.dispatchEvent(new PointerEvent(type, {bubbles: true, button: 0, clientX: b.left + (e.clientX - a.left) / a.width * b.width, clientY: b.top + (e.clientY - a.top) / a.height * b.height}));
      };
      rzBox.addEventListener('pointerdown', e => { if (e.isTrusted && e.button === 0) pass('pointerdown', e); });
      rzBox.addEventListener('pointerup', e => { if (e.isTrusted && e.button === 0) pass('pointerup', e); });
      (emb.over || document.body).append(rzBox);
    }
    const c = rzBox.firstChild, w = Math.min(src.width, 920), h = Math.round(w * src.height / src.width);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    try { c.getContext('2d').drawImage(src, 0, 0, w, h); } catch { /* a view that was just lost: the next tick draws */ }
    const cap = document.querySelector('.st .st-rz .st-rz-cap')?.textContent || '';
    if (rzBox.lastChild.textContent !== cap) rzBox.lastChild.textContent = cap;
  }
  function unembed() {
    if (!emb) return;
    const was = emb;
    clearInterval(rzTimer); rzTimer = 0; rzBox?.remove(); rzBox = null;
    emb = null;
    was.frame.remove();
    if (was.over) { was.over.close(); was.over.remove(); }
    hushAll(false);
    try { was.focus?.focus?.(); } catch { /* gone with a redraw */ }
  }
  try { localStorage.removeItem('vv-studio-inplace'); } catch { /* private window */ }   // an earlier version's choice

  // THE CAR EDITOR STUDIO IS VICE STUDIO: opening the studio opens the showroom over it at once, with the studio's own
  // lists, its car strip and its Save, Undo and Redo inside (ui/studio-edit.js). The editor underneath keeps doing the
  // work; the showroom is what is looked at. "Plain editor" in the showroom shows the old view until the studio
  // is closed; ?vsauto=0 or localStorage vv-studio-auto = 0 keeps the old view for good (a computer that can't draw it)
  let plain = false;
  const autoOff = () => { try { return /[?&]vsauto=0/.test(location.search) || localStorage.getItem('vv-studio-auto') === '0'; } catch { return false; } };
  function auto(viewer, tries = 0) {
    const host = viewer?.host;
    if (emb || plain || autoOff() || !host) return;
    if (!host.isConnected) { if (tries < 20) setTimeout(() => auto(viewer, tries + 1), 100); return; }
    if (!host.closest('.st-view')) return;
    sent = viewer;
    embed('car').then(ok => { if (ok && emb) emb.auto = true; });
  }
  // opened on one car (that car's own Car Editor Studio button, or Edit car in the showroom), the studio starts with
  // that car; opened without one, it starts with the list of cars
  let chosen = false;
  // the studio was closed (its own X or Done, pressed there or passed on from the showroom): the showroom goes with it
  document.addEventListener('click', e => {
    const open = e.target?.closest?.('[data-act="ge-open"], [data-act="st-enter"]');
    if (open) chosen = !!open.dataset.car;
    if (!e.target?.closest?.('[data-act="st-exit"]')) return;
    plain = false;
    if (emb?.auto) unembed();
  }, true);
  // out of the showroom: back to the garage when it stands in for the studio, else back to the view it was opened on
  function leave() {
    const out = emb?.auto && document.querySelector('.st .st-top [data-act="st-exit"]');
    if (out) out.click(); else unembed();
  }
  function usePlain() { plain = true; unembed(); }

  function add(viewer) {
    watch(viewer);
    auto(viewer);
    const host = viewer?.host;
    if (!host || host.querySelector(':scope > .vv-sn-btn')) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vv-sn-btn';
    b.title = 'Open this in Vice Studio, here in this page: the garage showroom, light sweep, camera views, wallpapers and Photo mode (best in a recent Chrome or Edge)';
    b.setAttribute('style', style);
    // the Wardrobe has its Lighting and Photo mode buttons in that corner: there it goes under the HD badge
    if (host.closest('.wdx')) Object.assign(b.style, {top: '58px', left: 'auto', right: '10px'});
    b.innerHTML = '<b aria-hidden="true">✦</b><span>Vice Studio</span>';
    b.addEventListener('click', e => {
      e.stopPropagation();
      // in this page, over the whole window; Shift or Ctrl with the press opens it in a tab of its own instead
      if (e.shiftKey || e.ctrlKey || e.metaKey) return void go(viewer, b);
      // a car's view is told by what it can load: the button may be pressed before its car is in
      const kind = viewer.vehicle || typeof viewer.loadAssembly === 'function' ? 'car' : 'person';
      if (kind === 'car') sent = viewer; else sentPerson = viewer;
      embed(kind);
    });
    b.addEventListener('pointerdown', e => e.stopPropagation());
    host.append(b);
  }

  globalThis.SGExtras3D = {add, exportView, bridge, embed, unembed, leave, usePlain};
})();
