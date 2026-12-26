// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): Vice Studio's Edit panel.
// The car is edited here with the editor's own lists: the Car Editor Studio's panel (parts, wheels, paint, plates) in
// the Vice Versa tab that opened this page is shown here as a live copy, and a press here is passed to the very same
// button there. So every pick goes through Save Garage's own code and lands in the same unsaved changes the editor
// shows and saves; this file writes nothing itself. After a pick the car in the editor's 3D view is looked at again and,
// if anything on it changed, taken over (ui/studio-direct.js) and shown in the showroom; Before shows it as it came in.
// The copy lives in an inline frame made here (no address of its own), so the editor's styles can't touch this page.
import {initDock} from './studio-dock.js';
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function initEdit({showCar, changed: differs, say, first = null, preview = null, look = null}) {
  const dock = $('sn-edit'), frame = $('sn-edit-frame'), note = $('sn-edit-note'), tab = $('sn-edit-tab'), busy = $('sn-edit-busy');
  let op = null, obs = null, last = '', timer = 0, stampSeen = -1, working = false, again = false, open = false;

  // the page with the editor in it: the one this showroom lies over, or the tab that opened it
  const opener = () => { try { const w = document.documentElement.dataset.embed ? window.parent : window.opener; return w && !w.closed && w.SGExtras3D?.bridge ? w : null; } catch { return null; } };
  const tell = t => { note.textContent = t || ''; note.hidden = !t; frame.hidden = !!t; };
  // the same element in the other tree: by its place among its parent's children, from the panel down
  // (what the panel's own layout adds to the copy, data-vv, has no place in the editor and is left out: studio-dock.js)
  const own = n => [...n.children].filter(c => !c.hasAttribute('data-vv'));
  const pathOf = (el, root) => { const p = []; for (let n = el; n && n !== root; n = n.parentElement) p.unshift(own(n.parentElement).indexOf(n)); return p; };
  const at = (root, path) => { let n = root; for (const i of path) { n = n && i >= 0 ? own(n)[i] : null; } return n || null; };
  // THE STYLES: every style sheet of the editor's page and the styles written into the page itself, in its order.
  // The Car Editor Studio has two looks, one style sheet each, only one switched on (Studio look, in its 3D viewer tab).
  // This panel always takes the Save Garage look (mm-studio.css), whichever is on in the editor: it is the one checked
  // at this panel's narrow width. The Workshop look (mm-studio-mymods.css) is laid out for a wide window, so it is not
  // used here
  const sheets = () => [...op.document.querySelectorAll('link[rel="stylesheet"], style')].filter(n => n.tagName === 'STYLE'
    ? !n.disabled : /mm-studio-mymods\.css/.test(n.href) ? false : /mm-studio\.css/.test(n.href) ? true : !n.hasAttribute('disabled'));
  const mark = () => sheets().map(n => n.tagName === 'LINK' ? n.href : 's' + n.textContent.length).join('|');
  let looks = '';
  const mirrorRoot = () => frame.contentDocument?.querySelector('aside.st-panel');
  // THE WHOLE STUDIO, not only its lists: the strip of cars is copied too (shown in place of the lists by "Your cars"),
  // and the top bar's Undo, Redo and Save are this page's own buttons that press the editor's. A copied piece and the
  // editor's piece it stands for go as a pair: [the editor's, the copy]
  let cars = false, asked = false;
  // CHOOSE THE CAR FIRST. With first, the studio opens with no car built yet and the list of cars in this panel: the car is taken over (first)
  // only once one is picked there (or the list is left with "Keep this car", which keeps the editor's own car)
  let chose = false;
  const B = () => op?.SGExtras3D.bridge;
  // THE MENUS' OWN LAYOUT: tabs, rows, sliders, one part open at a time (studio-dock.js)
  const lay = initDock({$, B, preview, look, op: () => op, twin: el => { const r = mirrorRoot(), src = B()?.panel(); return r && src ? at(src, pathOf(el, r)) : null; },
    changed: () => changed(), picked: () => { picked = true; shown = false; status('Updating the car…'); changed(); }, say: (t, ms) => status(t, ms),
    back: () => { if (cars && !first) { setCars(false); return true; } if (document.documentElement.hasAttribute('data-scene-open')) { $('sn-scene-tab').click(); return true; } return false; }});
  // ONE WAY BACK, at the top left: it closes what is open first (a part, a search, the list of cars, the light settings), and
  // goes back to the garage when nothing is. Caught on its way down, before the page round this one hears it (extras-studio.js)
  document.addEventListener('click', e => { if (open && e.target.closest?.('#sn-leave') && lay.back()) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  const pairs = () => { const d = frame.contentDocument, out = [[B()?.panel(), mirrorRoot()]]; const st = B()?.strip?.(); if (st) out.push([st, d?.querySelector('aside.st-strip')]); return out.filter(p => p[0] && p[1]); };
  const acts = {undo: $('sn-undo'), redo: $('sn-redo'), save: $('sn-save')}, SEL = {undo: '[data-act="st-undo"]', redo: '[data-act="st-redo"]', save: '[data-act="save"]'};
  function top() {
    const t = B()?.top?.(), on = !!t && !!B()?.auto?.();
    $('sn-acts').hidden = !on; $('sn-edit-plain').hidden = !on; $('sn-edit-cars').hidden = !B()?.strip?.();
    const leave = $('sn-leave'); if (leave && on) leave.title = 'Back: out of an open part, or to your garage';
    try { lay.sync(); } catch (e) { console.error('Vice Studio dock', e); }
    const previewOnly = !$('vd-ro').hidden;
    if (on) $('sn-edit-foot').textContent = previewOnly ? 'Preview only. Changes to this car cannot be saved.' : 'Save writes all pending changes.';
    if (!on) return;
    for (const k in acts) {
      const src = t.querySelector(SEL[k]);
      acts[k].disabled = !src || src.disabled;
    }
    // the one Keep: how many changes it writes, on the button itself
    const n = parseInt(t.querySelector('.st-count b')?.textContent, 10) || 0;
    acts.save.innerHTML = '<span>Save' + (n ? ' <b>' + n + '</b>' : '') + '</span>';
    acts.save.setAttribute('aria-label', n ? 'Save ' + n + (n === 1 ? ' change' : ' changes') : 'Save');
    acts.save.title = 'Write every change into this save';
  }
  for (const k in acts) acts[k]?.addEventListener('click', () => { const src = B()?.top?.()?.querySelector(SEL[k]); if (src && !src.disabled) { src.click(); changed(); setTimeout(top, 60); } });
  function setCars(on) {
    cars = on;
    $('sn-edit-cars').setAttribute('aria-pressed', String(on));
    $('sn-edit-cars').textContent = on ? (first ? 'Keep this car' : 'Back to parts') : 'Switch car';
    document.body.classList.toggle('vv-cars', on);
    frame.contentDocument?.body?.classList.toggle('vv-cars', on);
    top();
  }
  $('sn-edit-cars').addEventListener('click', () => { if (cars && first) { chose = true; changed(); } setCars(!cars); });
  $('sn-edit-plain').addEventListener('click', () => { try { op?.SGExtras3D.usePlain(); } catch (e) { console.error('Vice Studio', e); } });

  // NEVER A GREY PANEL. A style sheet that does not load (a file being swapped by an update, a copy of the app not yet started
  // again after one) would leave the editor's buttons bare. Each sheet is checked once the panel
  // is built; one missing is asked for again, fresh, twice, and if it still is not there the panel says what to do
  // instead of showing bare buttons. The Save Garage look is added here even when the editor's page has none
  const fresh = (href, bust) => { if (!bust) return href; const u = new URL(href, document.baseURI); u.searchParams.set('vvr', String(Date.now())); return u.href; };
  let tries = 0, broken = false;
  function shell(bust) {
    // the style sheets the editor has switched on, in its order. One it has switched off (the Car Editor Studio has two
    // looks, one of them off) must stay off here too: both at once laid the rows over each other
    const d = op.document, list = sheets(), look = list.some(l => l.tagName === 'LINK' && /mm-studio\.css/.test(l.href))
      ? '' : `<link rel="stylesheet" href="${fresh(new URL('mm-studio.css', d.baseURI).href, bust)}">`;
    const links = list.map(l => l.tagName === 'STYLE' ? `<style>${l.textContent.replace(/<\/style/gi, '<\\/style')}</style>`
      : `<link rel="stylesheet" href="${fresh(l.href, bust)}"${l.media ? ` media="${l.media}"` : ''}>`).join('') + look;
    looks = mark();
    const attrs = el => [...el.attributes].map(a => `${a.name}="${a.value.replace(/"/g, '&quot;')}"`).join(' ');
    // the panel's own ancestors are kept as empty wrappers (the editor's styles name them), laid out as plain blocks
    frame.srcdoc = `<!doctype html><html ${attrs(d.documentElement)}><head><meta charset="utf-8">${links}
      <link rel="stylesheet" href="${fresh(new URL('studio-dock.css', document.baseURI).href, bust)}">
      <style>html,body{margin:0;height:100%;overflow:hidden;background:transparent!important}
      .vv-wrap{display:block!important;position:static!important;margin:0!important;padding:0!important;border:0!important;height:100%!important;width:100%!important;max-width:none!important;min-width:0!important;overflow:hidden!important;background:transparent!important;transform:none!important;animation:none!important;opacity:1!important}
      label:has(> select[data-st-look]){display:none!important}
      aside.st-panel,aside.st-strip{position:static!important;width:100%!important;max-width:none!important;height:100%!important;max-height:none!important;overflow:auto!important;box-sizing:border-box!important;margin:0!important}
      aside.st-strip{display:none!important} body.vv-cars aside.st-panel{display:none!important}
      /* YOUR CARS, as a list with names. This frame is narrow, so the editor's own phone rules turned the strip into a
         row of small pictures without names; here it is the full list again, whatever the window's width */
      body.vv-cars aside.st-strip{display:flex!important;flex-direction:column!important;align-items:stretch!important;padding:.5rem!important;gap:.5rem!important;overflow:hidden!important}
      aside.st-strip .st-strip-h{display:none!important}
      aside.st-strip .st-allb{display:flex!important;flex:none!important;width:100%!important;min-height:2.75rem!important;justify-content:flex-start!important;gap:.5rem!important;padding:.4rem .8rem!important;font-size:.9rem!important}
      aside.st-strip .st-allb span{display:inline!important}
      aside.st-strip .st-cars{display:grid!important;flex:1 1 auto!important;min-height:0!important;align-content:start!important;gap:.3rem!important;overflow-x:hidden!important;overflow-y:auto!important}
      aside.st-strip .st-car{display:grid!important;flex:none!important;width:100%!important;height:auto!important;min-height:3.4rem!important;grid-template-columns:3.6rem minmax(0,1fr)!important;justify-items:stretch!important;align-items:center!important;gap:.6rem!important;padding:.35rem .5rem!important;text-align:start!important}
      aside.st-strip .st-car-pic{width:3.6rem!important;height:2.4rem!important}
      aside.st-strip .st-car-t{display:grid!important;min-width:0!important}
      </style></head><body ${attrs(d.body)}></body></html>`;
    return new Promise(r => {
      frame.onload = () => {
        const bad = [...(frame.contentDocument?.querySelectorAll('link[rel="stylesheet"]') || [])].filter(l => { try { return !l.sheet?.cssRules.length; } catch { return false; } }).map(l => l.href);
        if (bad.length && tries < 2) { tries++; console.warn('Vice Studio: style sheets did not load, asking again', bad); shell(true).then(r); return; }
        tries = 0;
        broken = bad.length > 0;
        if (broken) {
          console.error('Vice Studio: style sheets still missing', bad);
          tell('Part of the editor did not load. Close Vice Versa fully and open it again (this finishes an update), then open the car again.');
        }
        wire(); frame.contentDocument?.body?.classList.toggle('vv-cars', cars); r();
      };
    });
  }
  let held = false, owed = false;
  function draw(force) {
    const src = op?.SGExtras3D.bridge.panel(), doc = frame.contentDocument;
    if (!doc?.body) return;
    if (held && !force) { owed = true; return; }
    if (!src) { tell('Open this car in the Car Editor Studio in the Vice Versa tab (Garage, pick the car, Car Editor Studio). Its parts, wheels and paint lists show up here.'); last = ''; return; }
    if (mark() !== looks) { last = ''; shell().then(() => draw(true)); return; }   // the editor's look was switched
    const strip = op.SGExtras3D.bridge.strip?.(), html = (strip ? strip.outerHTML : '') + src.outerHTML;
    top();
    if (html === last && !force) return;
    last = html;
    if (broken) return;
    tell('');
    // where things were: scroll places and the box being typed in
    const old = mirrorRoot(), keep = [], act = doc.activeElement && old?.contains(doc.activeElement) ? {path: pathOf(doc.activeElement, old), a: doc.activeElement.selectionStart, b: doc.activeElement.selectionEnd} : null;
    if (old) for (const el of [old, ...old.querySelectorAll('*')]) if (el.scrollTop > 0) keep.push([pathOf(el, old), el.scrollTop]);
    let wrap = '', end = '';
    for (const a of (function* () { const chain = []; for (let n = src.parentElement; n && n !== op.document.body; n = n.parentElement) chain.unshift(n); yield* chain; })()) {
      // (without the editor's "a new screen rises in": the copy is made anew with every redraw and would fade in each time)
      wrap += `<${a.localName} class="${a.className.replace(/\bis-entering\b/, '')} vv-wrap"${a.id ? ` id="${a.id}"` : ''}>`; end = `</${a.localName}>` + end;
    }
    doc.body.innerHTML = wrap + html + end;
    const now = mirrorRoot();
    for (const [p, y] of keep) { const el = at(now, p); if (el) el.scrollTop = y; }
    if (act) { const el = at(now, act.path); if (el?.focus) { el.focus(); try { el.setSelectionRange(act.a, act.b); } catch { /* not a text box */ } } }
    // form values are not in the markup: copied over
    const A = src.querySelectorAll('input,select,textarea'), Bm = now.querySelectorAll('input,select,textarea');
    A.forEach((el, i) => { const m = Bm[i]; if (!m) return; if (el.type === 'checkbox' || el.type === 'radio') m.checked = el.checked; else if (m !== doc.activeElement) m.value = el.value; });
    // laid out again: tabs, sliders, lists opened in place (after the copy's form values, which are paired by order)
    const y = now?.scrollTop || 0;
    try { lay.enhance(doc, now); } catch (e) { console.error('Vice Studio dock', e); }
    if (now && y) now.scrollTop = y;
  }
  // two buttons are the same one when they do the same thing (data-*) and say the same
  const sameBtn = (a, b) => { const da = {...a.dataset}, db = {...b.dataset}; for (const k of Object.keys(da)) if (/^vv/.test(k)) delete da[k]; for (const k of Object.keys(db)) if (/^vv/.test(k)) delete db[k];
    return JSON.stringify(da) === JSON.stringify(db) && (a.textContent || '').replace(/\s+/g, ' ').trim() === (b.textContent || '').replace(/\s+/g, ' ').trim(); };
  // SEEN AT ONCE.
  // A pick shows in the copy only once the editor has built the car and drawn its lists again: two to four seconds. The
  // pressed button lights at once (and the others of its
  // row go out), with a soft pulse until the editor's own answer replaces it
  function feedback(b, root) {
    if (!b || b.disabled || !root.contains(b)) return;
    b.classList.add('vv-press');
    const act = b.dataset.act || '';
    if (/pick|paint|tint|finish|carbon|neon|bulb|lamp|plate|livery/i.test(act) && !/fav|open|close|cat|help|exit/i.test(act)) {
      for (const x of b.parentElement?.children || []) if (x !== b && x.dataset?.act === act && x.classList.contains('is-on')) { x.classList.remove('is-on'); x.setAttribute('aria-pressed', 'false'); }
      b.classList.add('is-on'); if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', 'true');
      status('Updating the car…');
    }
  }
  // WHAT OPENS BEHIND THE SHOWROOM: a press here is done in the editor, which lies under this page. A box the editor
  // opens for it (a question, a note such as "No 3D models imported yet") would open there, out of sight. Such a box is
  // shown here instead, with its own buttons, each pressing the editor's
  const popups = () => op ? [...op.document.querySelectorAll('dialog[open], .st-imp-box')].filter(d => d.getClientRects().length && !B()?.panel()?.contains(d) && !d.closest('#vv-sn-host, .vv-sn-host')) : [];
  let relayT = 0;
  function watchPopups(seen) {
    clearTimeout(relayT);
    let n = 0;
    const look = () => {
      const fresh = popups().filter(d => !seen.includes(d));
      if (fresh.length) { relay(fresh[0]); return; }
      if (++n < 6) relayT = setTimeout(look, 250 * n);
    };
    relayT = setTimeout(look, 120);
  }
  function relay(box) {
    $('vv-relay')?.remove();
    const btns = [...box.querySelectorAll('button, a[href], [role="button"]')].filter(x => x.getClientRects().length);
    const head = (box.querySelector('h1,h2,h3,h4,strong,b')?.textContent || '').replace(/\s+/g, ' ').trim();
    const body = [...box.querySelectorAll('p, li')].map(x => x.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).filter(t => t !== head).slice(0, 4);
    const w = document.createElement('div');
    w.id = 'vv-relay'; w.className = 'vv-relay'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
    const card = document.createElement('div'); card.className = 'vv-relay-card';
    const h = document.createElement('b'); h.textContent = head || 'The editor says'; card.append(h);
    for (const t of (body.length ? body : [box.textContent.replace(/\s+/g, ' ').trim().slice(0, 300)])) { const p = document.createElement('p'); p.textContent = t; card.append(p); }
    const row = document.createElement('div'); row.className = 'vv-relay-btns';
    btns.slice(0, 4).forEach((x, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'vv-relay-b' + (i === 0 ? ' is-main' : ''); b.textContent = x.textContent.replace(/\s+/g, ' ').trim() || x.getAttribute('aria-label') || 'OK';
      b.addEventListener('click', () => { w.remove(); x.click(); changed(); watchPopups(popups()); }); row.append(b); });
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'vv-relay-b'; ok.textContent = btns.length ? 'Close' : 'OK';
    ok.addEventListener('click', () => { w.remove(); if (box.tagName === 'DIALOG') try { box.close(); } catch { /* closed */ } });
    row.append(ok); card.append(row); w.append(card);
    w.addEventListener('click', e => { if (e.target === w) ok.click(); });
    document.body.append(w);
    (row.querySelector('.is-main') || ok).focus();
  }
  // a press here is done to the editor's own control
  function wire() {
    const doc = frame.contentDocument;
    const pass = (e, kind) => {
      if (e.target.closest?.('[data-vv]:not(.vv-own)')) return;      // the panel's own layout answers those itself
      if (kind === 'click' && lay.intercept(e)) { e.preventDefault(); e.stopPropagation(); return; }
      const pair = !e.target.closest?.('[data-vv]') && pairs().find(p => p[1].contains(e.target));
      if (!pair) return;
      const [src, root] = pair;
      let t = at(src, pathOf(e.target, root));
      // THE SAME BUTTON, NOT ONLY THE SAME PLACE: the copy is paired with the editor by place, and the editor
      // may have drawn itself again since the copy was made (a pick still building the car). A press then landed on
      // whatever sits in that place now, or on nothing. The button pressed is looked for by what it is when the place
      // holds another one
      const cb = e.target.closest?.('[data-act]');
      if (cb && root.contains(cb)) {
        const tb = t?.closest?.('[data-act]');
        if (!tb || !sameBtn(cb, tb)) { const m = [...src.querySelectorAll(`[data-act="${CSS.escape(cb.dataset.act)}"]`)].find(x => sameBtn(cb, x)); if (m) t = m; else if (tb) t = null; }
      }
      if (!t) { draw(true); return; }
      if (kind === 'click') {
        if (/^(INPUT|SELECT|TEXTAREA|OPTION|LABEL)$/.test(e.target.tagName) && e.target.type !== 'button') return;   // these speak through input/change
        e.preventDefault();
        const seen = popups();
        t.dispatchEvent(new op.MouseEvent('click', {bubbles: true, cancelable: true, view: op}));
        feedback(cb, root);
        watchPopups(seen);
        if (e.target.closest('[data-act="st-pick"],[data-act="st-chpick"]')) { picked = true; shown = false; }
        if (e.target.closest('[data-act="st-car"],[data-act="st-pickcar"]')) chose = true;
        // a car was picked: back to its lists. "All vehicles" too: its list of every car is drawn in the lists' place
        if (root.matches('aside.st-strip')) { setCars(false); status(e.target.closest('[data-act="st-all"]') ? 'Every vehicle: pick one from the list.' : 'Bringing that car in…', 4000); }
      } else {
        if (e.target.type === 'checkbox' || e.target.type === 'radio') t.checked = e.target.checked; else t.value = e.target.value;
        t.dispatchEvent(new op.Event(kind, {bubbles: true}));
      }
      changed();
    };
    // NO REDRAW UNDER THE FINGER: the copy is drawn again whenever the editor's panel changes. A redraw between the
    // press and the release of a click would replace the button being clicked and lose the click. While a button is
    // held the redraw waits, and comes right after
    doc.addEventListener('pointerdown', () => { held = true; }, true);
    const let_go = () => { if (!held) return; held = false; if (owed) { owed = false; setTimeout(() => draw(), 60); } };
    doc.addEventListener('pointerup', let_go, true); doc.addEventListener('pointercancel', let_go, true); doc.defaultView.addEventListener('blur', let_go);
    doc.addEventListener('click', e => pass(e, 'click'), true);
    doc.addEventListener('input', e => pass(e, 'input'), true);
    doc.addEventListener('change', e => pass(e, 'change'), true);
    doc.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { const root = mirrorRoot(), src = op?.SGExtras3D.bridge.panel(), t = root && src && at(src, pathOf(e.target, root)); t?.dispatchEvent(new op.KeyboardEvent('keydown', {key: 'Enter', bubbles: true})); changed(); } }, true);
  }
  // after something was pressed: once the editor's view has finished building, the car is looked at again, and taken
  // over if anything on it changed: a part, a wheel, a colour, a finish. Looked at a few times, since some picks
  // (a livery, a picture) arrive a moment after the press
  let round = 0, picked = false, shown = false, noteT = 0;
  const status = (t, ms) => { clearTimeout(noteT); busy.textContent = t; busy.hidden = false; if (ms) noteT = setTimeout(() => { busy.hidden = true; busy.textContent = 'Updating the car…'; }, ms); };
  function changed() {
    clearTimeout(timer);
    round = 0;
    timer = setTimeout(update, 350);
  }
  async function update() {
    if (working) { again = true; return; }
    working = true;
    try {
      const Br = op?.SGExtras3D.bridge;
      if (!Br) return;
      let st = Br.state();
      for (let i = 0; i < 150 && st?.busy; i++) { busy.hidden = false; await sleep(200); st = Br.state(); }
      draw();
      if (!st) return;
      if (first) {
        if (!chose) return;                       // still choosing: nothing is built in the showroom yet
        const f = first; first = null;
        status('Bringing that car in…');
        try { await f(); } finally { busy.hidden = true; }
        stampSeen = Br.state()?.stamp ?? stampSeen;
        return;
      }
      if (differs()) {
        status('Updating the car…'); shown = true;
        await sleep(30);
        if (!await showCar()) {
          // the slow, sure way: only when the car's parts were rebuilt
          if (st.stamp !== stampSeen) { const glb = await Br.copy(); if (glb) await showCar(glb); }
        }
      }
      stampSeen = Br.state()?.stamp ?? stampSeen;
    } catch (e) { console.error('Vice Studio edit', e); say('Couldn’t bring the changed car over: ' + (e?.message || e)); }
    finally {
      working = false;
      if (busy.textContent === 'Updating the car…') busy.hidden = true;
      if (again) { again = false; changed(); }
      else if (round < 3) { clearTimeout(timer); timer = setTimeout(update, [700, 1500, 3000][round++]); }
      // a pick that changed nothing to look at: the editor has no 3D model for it (it says so above its lists). The pick
      // itself is in the unsaved changes all the same, so the player is told, not left wondering
      else { if (picked && !shown) status('Picked. No 3D model for this one, so the car looks the same.', 6000); else if (picked) status('Car updated.', 2500); picked = false; shown = false; }
    }
  }

  // the editor's lists are there to be copied, or the car on show can be opened in the editor (bridge.edit). A character,
  // or a car of no garage: neither, and no button that leads nowhere. In a tab of its own the button stays: the car can
  // be opened in the editor's tab at any time
  const usable = () => { const b = opener()?.SGExtras3D.bridge; return !document.documentElement.dataset.embed || !!(b?.panel() || b?.car?.()); };
  async function show(on) {
    if (on && !usable()) return;
    if (on && document.documentElement.dataset.embed && !opener().SGExtras3D.bridge.panel()) { opener().SGExtras3D.bridge.edit(); return; }
    open = on;
    dock.hidden = !on;
    tab.setAttribute('aria-pressed', String(on));
    document.body.classList.toggle('sn-editing', on);
    if (!on) { obs?.disconnect(); obs = null; if (first) { chose = true; changed(); } return; }
    op = opener();
    if (!op) { tell('To edit here, open Vice Studio with the ✦ Vice Studio button in Vice Versa and keep that tab open. This page was opened by itself, so there is no car in an editor to change.'); return; }
    stampSeen = op.SGExtras3D.bridge.state()?.stamp ?? -1;
    // The first time the
    // panel opens it starts on the list of cars (the one showing now is lit); a car picked there opens its parts. When
    // the studio was opened on one car, it starts on that car's parts
    if (!asked && op.SGExtras3D.bridge.strip?.()) { asked = true; cars = !op.SGExtras3D.bridge.chosen?.(); }
    if (first && !cars) chose = true;        // no list to choose from: the editor's car comes in at once
    await shell();
    draw(true);
    if (cars) setCars(true);
    // the editor redraws its panel after every press: the copy follows
    let t = 0;
    // only what can change the lists counts (not a spinner or a clock elsewhere on the page), and the copy waits until the
    // editor has finished building the car: copying the lists over and over while it works made both pages stall
    const go = () => { if (!open) return; if (op.SGExtras3D.bridge.state()?.busy) { busy.hidden = false; t = setTimeout(go, 250); return; } draw(); changed(); };
    obs = new op.MutationObserver(ms => {
      const panel = op.SGExtras3D.bridge.panel();
      if (!ms.some(m => m.type === 'childList' || panel?.contains(m.target))) return;
      clearTimeout(t); t = setTimeout(go, 150);
    });
    obs.observe(op.document.body, {childList: true, subtree: true, attributes: true, characterData: true});
  }
  tab.addEventListener('click', () => show(!open));
  $('sn-edit-close').addEventListener('click', () => show(false));
  tab.hidden = !usable();
  return {show, get open() { return open; }, go: lay.go, get cars() { return cars; }};
}
