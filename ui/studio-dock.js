// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): THE CAR EDITOR'S LIST OF PARTS.
// The lists are still the Car Editor Studio's own: studio-edit.js copies them into the page's frame and passes every
// press on to the editor. This file only lays them out again:
//   - the editor's twelve sections as slanted tabs across the top (Paint, Wheels, Body, Lights, Tune, Factory, More);
//   - a tab's parts as rows on a dark edge, a white bar on the one chosen, its sections in the order used most;
//   - each fitment row (rim size, offset, tire width, camber...) as one slider instead of up to forty chips;
//   - a press on a part opens it as a block at the bottom left (studio-part.js): its options as square tiles;
//   - Experimental as one switch under the list.
// A pick goes through a button of the editor itself (the same data-act and data-* its own option buttons carry), so it
// is the same edit, with the same undo step. Everything this file adds to the copy carries data-vv: the copy
// and the editor are paired element by element (studio-edit.js), and those are left out of the pairing.

import {kindOf} from './studio-preview.js';
import {initPart, numIn, familyOf} from './studio-part.js';
import {initCard} from './studio-card.js';
export {numIn};

const svg = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  lowered: svg('<path d="M3 13h18"/><path d="M5 13l2-4h10l2 4"/><circle cx="7.5" cy="16" r="2"/><circle cx="16.5" cy="16" r="2"/><path d="M12 3v4m-2-2 2 2 2-2"/>'),
  stance: svg('<path d="M3 12h18"/><path d="M5 12l2-4h10l2 4"/><path d="m5 14 1.5 5M19 14l-1.5 5"/><path d="M3 21h18"/>'),
  slammed: svg('<path d="M3 15h18"/><path d="M5 15l2-3h10l2 3"/><path d="m5 16 1 3M19 16l-1 3"/><path d="M3 20h18"/><path d="M12 3v6m-2.5-2.5L12 9l2.5-2.5"/>'),
  lifted: svg('<path d="M3 9h18"/><path d="M5 9l2-4h10l2 4"/><circle cx="7" cy="17" r="3.2"/><circle cx="17" cy="17" r="3.2"/><path d="M7 9v4.8M17 9v4.8"/>'),
  squat: svg('<path d="M4 9l16 5"/><path d="M6 9.6 8 6h8l3 5.4"/><circle cx="7" cy="16" r="2"/><circle cx="17.5" cy="18" r="2"/>'),
  donk: svg('<path d="M3 8h18"/><path d="M5 8l2-4h10l2 4"/><circle cx="7" cy="16" r="4.2"/><circle cx="17" cy="16" r="4.2"/><circle cx="7" cy="16" r="2"/><circle cx="17" cy="16" r="2"/>'),
  factory: svg('<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/>'),
  prev: svg('<path d="m15 5-7 7 7 7"/>'),
  next: svg('<path d="m9 5 7 7-7 7"/>'),
};

// the editor's twelve sections, as tabs. A tab with more than one section shows them as words under its title
const EDITOR = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-car-editor');
export const TABS = [
  {k: 'paint', label: 'Paint', cats: [['paint', 'Paint']]},
  {k: 'wheels', label: 'Wheels', cats: [['wheels', 'Wheels']]},
  {k: 'body', label: 'Body', cats: [['body', 'Body'], ['interior', 'Interior'], ['plate', 'Plate']]},
  {k: 'lights', label: 'Lights', cats: [['lights', 'Lights and glass']]},
  {k: 'tune', label: 'Tune', cats: [['car', 'Handling'], ['more', 'Engine']]},
  // Vice Versa's own: the parts the game fits in its factory builds, and wear (ui/extras-factory.js, drawn by this page)
  {k: 'factory', label: 'Factory', icon: 'facTab', cats: []},
  // random parts and favourites, looks in one go, parts of other cars; the simple 3D view's settings where that is in use
  {k: 'extra', label: 'More', cats: [['discover', 'Randomize'], ['presets', 'Presets'], ['merge', 'Merge'], ...(EDITOR ? [] : [['view', '3D view']])]},
];
const tabOf = cat => TABS.find(t => t.cats.some(([c]) => c === cat)) || null;
// FACTORY PARTS IN THE STUDIO: the Factory tab shows
// ui/extras-factory.js's panel for the car the editor has open, in place of the copy of the editor's lists.
const FAC_DELAY = 400;

// ONE-TAP STANCE (Lowered / Slammed / Lifted / Squat / Donk). Each look is a few of the editor's own picks, made one after the other through its own lists: the
// ride height lists (Tune > Handling), camber, wheel spacing, wheel and rim size (Wheels). A value is the nearest the
// car's list has: 'min' / 'max' the end of the list, a number the option nearest to it, half(min|max) half way there.
// A row the car doesn't have is skipped. Every pick is its own undo step, as if pressed by hand. Not tested on a console:
// the rows say so themselves (Experimental).
const R = {
  ride: {cat: 'car', sel: '[data-act="st-hmv"][data-k="susp"]', name: 'Ride height'},
  rideF: {cat: 'car', sel: '[data-act="st-hmv"][data-k="suspFront"]', name: 'Front ride height'},
  rideR: {cat: 'car', sel: '[data-act="st-hmv"][data-k="suspRear"]', name: 'Rear ride height'},
  camber: {cat: 'wheels', sel: '[data-slot="wheel_camber"]', fit: /^camber$/i, name: 'Camber'},
  spacing: {cat: 'wheels', sel: '[data-slot="wheel_spacing"]', fit: /^wheel spacing$/i, name: 'Wheel spacing'},
  size: {cat: 'wheels', sel: '[data-slot="wheel_size"]', fit: /^tyre radius$/i, name: 'Wheel size'},
  width: {cat: 'wheels', sel: '[data-slot="wheel_width"]', fit: /^tyre width$/i, name: 'Wheel width'},
  rim: {cat: 'wheels', sel: '[data-slot="wheel_rim_size"]', fit: /^rim size$/i, name: 'Rim size'},
};
export const STANCE = [
  {k: 'lowered', label: 'Lowered', tip: 'A little lower, the rest as it came', set: [['ride', -0.05]]},
  {k: 'stance', label: 'Stance', tip: 'Low, wheels pushed out, some camber', set: [['ride', -0.08], ['camber', 'half-min'], ['spacing', 'half-max']]},
  {k: 'slammed', label: 'Slammed', tip: 'As low as the car goes, full camber, wheels out', set: [['ride', 'min'], ['camber', 'min'], ['spacing', 'max']]},
  {k: 'lifted', label: 'Lifted', tip: 'Raised, on the biggest, widest wheels', set: [['ride', 'max'], ['size', 'max'], ['width', 'max']]},
  {k: 'squat', label: 'Squat', tip: 'Nose up, tail down', set: [['rideF', 'max'], ['rideR', 'min']]},
  {k: 'donk', label: 'Donk', tip: 'Sky high on the biggest rims', set: [['ride', 'max'], ['rim', 'max'], ['size', 'max']]},
  {k: 'factory', label: 'Factory', tip: 'Ride height and wheels back to how the car came', set: [['ride', 'factory'], ['rideF', 'factory'], ['rideR', 'factory'], ['camber', 'factory'], ['spacing', 'factory'], ['size', 'factory'], ['width', 'factory'], ['rim', 'factory']]},
];
// which option of a list a wanted value is: [{t, on}] -> index or -1
export function choose(opts, want) {
  if (want === 'factory') return opts.findIndex(o => /^factory\b/i.test(o.t));
  const nums = opts.map((o, i) => ({i, v: /^factory\b/i.test(o.t) ? null : numIn(o.t)})).filter(x => x.v != null && Number.isFinite(x.v));
  if (!nums.length) return -1;
  const lo = Math.min(...nums.map(x => x.v)), hi = Math.max(...nums.map(x => x.v));
  const goal = want === 'min' ? lo : want === 'max' ? hi : want === 'half-min' ? lo / 2 : want === 'half-max' ? hi / 2 : Number(want);
  return nums.reduce((a, b) => (Math.abs(b.v - goal) < Math.abs(a.v - goal) ? b : a)).i;
}

// the order the sections of a tab come in (the rest after them, as the editor has them), and the ones folded at first
const FIRST = {wheels: ['Rims', 'Fitment', 'Tyres', 'Colour', 'Brakes', 'Details'], paint: ['Body paint', 'Liveries', 'Respray', 'Doors'],
  lights: ['Headlight bulbs', 'Lamp tint', 'Window tint', 'Neon'], car: ['Handling from other cars', 'Bulletproof']};
const ABOUT = 'About this car';
const GLASS = ['#9db4bf', '#66757d', '#3a454b', '#1b2125', '#07090a'];      // the five window tints, as glass looks through them
const SHUT = /^(About this car|Fitment from other cars|Details|Hidden lists of the game|Badges|Stickers|Wear|Bay|Engine|Extra|Wipers|Materials|Textile|Props)$/i;
const SAVE = 'vv-dock';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const txt = el => (el?.textContent || '').replace(/\s+/g, ' ').trim();
// a section's name: the head's own words, without the count and notes after them
const headOf = h => (h.firstChild?.nodeType === 3 ? h.firstChild.textContent : txt(h)).replace(/\s+/g, ' ').replace(/\s+\d[\d,.]*$/, '').trim();

export function initDock(ctx) {
  // ctx: B() the editor's bridge, op() its window, twin(el) the editor's element for one of the copy, changed() after a
  // press, picked() a part was picked, $ for this page's elements
  const {$} = ctx;
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(SAVE) || '{}') || {}; } catch { saved = {}; }
  const fold = saved.fold || {};
  const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify({fold})); } catch { /* private window */ } };
  const lists = new Map();      // an opened list, read from the editor: by row and what the row shows now
  let rowAt = '';               // the row the white bar is on, by its key
  let catNow = '', carNow = '';

  // ---- the dock's head: tabs, pills, tools, the car's name and counts ----
  let waitT = 0;
  function press(cat) {
    const b = ctx.B()?.panel()?.querySelector(`[data-act="st-cat"][data-cat="${cat}"]`);
    if (!b) return;
    if (facOn) fac(false);
    // a part, a list or a search that is open over the section is closed first, as Back would
    part.close();
    const p = ctx.B().panel();
    shut(p);
    if (p.querySelector('.st-gsearch.is-on')) { const q = p.querySelector('#st-gq'); if (q) { q.value = ''; q.dispatchEvent(new (ctx.op().Event)('input', {bubbles: true})); } }
    const was = p.querySelector('.st-rail-b.is-on')?.dataset.cat;
    if (was !== cat) { doc?.activeElement?.blur?.(); if (root) root.scrollTop = 0; }            // the new list starts at its top
    if (was !== cat) { $('vd-wait').hidden = false; clearTimeout(waitT); waitT = setTimeout(() => { $('vd-wait').hidden = true; }, 8000); }
    ctx.B().panel().querySelector(`[data-act="st-cat"][data-cat="${cat}"]`)?.click();
    ctx.changed();
    sync();
  }
  // the list the editor has open, closed with its own Back button
  function shut(p) { p?.querySelector('.st-ph .st-back[data-act]:not([data-act="st-gclose"])')?.click(); }
  const seen = {};              // the section a tab was last on (this visit)
  function tab(k) {
    const t = TABS.find(x => x.k === k);
    if (!t) return;
    if (k === 'factory') { part.close(); fac(true); return; }
    press(t.cats.some(([c]) => c === seen[k]) ? seen[k] : t.cats[0][0]);
  }
  // A TAP ON THE CAR (studio-tap.js): its section, and there the row whose name fits, opened. Without such a row: the section
  let goes = 0;
  function go(cat, re, last = false) {
    const n = ++goes;
    press(cat);
    if (!re) return;
    let tries = 0;
    const look = () => {
      if (n !== goes || ++tries > 40) return;
      const row = catNow === cat && $('vd-wait').hidden && [...(root?.querySelectorAll('.st-row[data-vv-key]') || [])][last ? 'findLast' : 'find'](r => !r.disabled && re.test(nameOf(r)));
      if (!row) { setTimeout(look, 150); return; }
      openRow(row); row.scrollIntoView({block: 'nearest'});
    };
    setTimeout(look, 60);
  }
  // the tab before or after this one (Q and E, a pad's shoulder buttons)
  function turn(d) { const ks = TABS.map(t => t.k), i = ks.indexOf(facOn ? 'factory' : tabOf(catNow)?.k); tab(ks[(i + d + ks.length) % ks.length]); }
  function build() {
    $('vd-tabs').innerHTML = TABS.map(t => `<button type="button" class="vd-tab" data-tab="${t.k}" aria-pressed="false"><span>${t.label}</span><i class="vd-dot" hidden></i></button>`).join('');
    $('vd-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) tab(b.dataset.tab); });
    $('vd-subs').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) press(b.dataset.cat); });
    $('vd-find').addEventListener('click', () => search(!finding));
  }
  // SEARCH EVERY PART OF EVERY CAR: the editor's own box over the list, asked for with the glass beside the title
  let finding = false;
  function search(on) {
    finding = on;
    $('vd-find').setAttribute('aria-pressed', String(on));
    doc?.body.classList.toggle('vv-find', on);
    const q = root?.querySelector('#st-gq');
    if (on) { if (facOn) fac(false); q?.focus(); }
    else if (q?.value) { q.value = ''; const src = ctx.twin(q); if (src) { src.value = ''; src.dispatchEvent(new (ctx.op().Event)('input', {bubbles: true})); ctx.changed(); } }
  }
  build();

  // ---- the Factory tab ----
  let facOn = false, facCar = '', facT = 0;
  const F = () => ctx.op()?.SGExtrasFactory;
  function fac(on) {
    facOn = on;
    $('vd-fac').hidden = !on;
    $('sn-edit-frame').style.visibility = on ? 'hidden' : '';
    if (on) facDraw();
    sync();
  }
  function facDraw() {
    if (!facOn) return;
    const el = $('vd-fac'), y = el.scrollTop;
    el.innerHTML = F()?.studio() || '<p class="vv-fac-msg">Factory parts didn’t load. Reload the page.</p>';
    el.scrollTop = y;
    clearTimeout(facT);
    if (el.querySelector('.vv-fac-msg') && /Loading/.test(el.textContent)) facT = setTimeout(facDraw, FAC_DELAY);
  }
  $('vd-fac').addEventListener('click', e => {
    const b = e.target.closest('[data-vfa]'); if (!b || b.disabled) return;
    F()?.press({...b.dataset});
    if (b.dataset.vfa === 'exp') ctx.changed();
    ctx.changed(); facDraw();
    const done = {pick: 'Part picked', build: 'Factory build picked', wearall: 'Wear set', undo: 'This car is back to what the save holds'}[b.dataset.vfa];
    if (done) ctx.say?.(done + '. It goes in with your other edits when you save.', 4000);
  });
  $('vd-fac').addEventListener('input', e => { const sl = e.target.dataset?.vfaWear; if (!sl) return;
    const em = e.target.closest('label')?.querySelector('em'); if (em) em.textContent = F()?.LEVEL?.[Number(e.target.value)] || ''; });
  $('vd-fac').addEventListener('change', e => { const sl = e.target.dataset?.vfaWear; if (!sl) return; F()?.wear(sl, e.target.value); ctx.changed(); facDraw(); });

  // ---- the look buttons (stance) over the Wheels tab, and the Experimental switch ----
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const idle = async () => { await wait(60); for (let i = 0; i < 200 && ctx.B()?.state?.()?.busy; i++) await wait(150); await wait(60); };
  const P = () => ctx.B()?.panel();
  async function toCat(cat) {
    if (P()?.querySelector('.st-rail-b.is-on')?.dataset.cat === cat) return;
    shut(P());
    P()?.querySelector(`[data-act="st-cat"][data-cat="${cat}"]`)?.click();
    await idle();
  }
  // one value on one row of the editor: its list opened there, the option picked, the list closed
  async function setOne(r, want) {
    await toCat(r.cat);
    const row = [...(P()?.querySelectorAll(r.sel) || [])].find(x => !x.disabled && x.getClientRects);
    if (row) {
      row.click(); await idle();
      const lb = P()?.querySelector('.st-list[role="listbox"]');
      let out = 'none';
      if (lb) {
        const bs = [...lb.querySelectorAll('button[data-act]')].filter(b => !b.closest('.st-fav') && !/close|fav|cat|help/.test(b.dataset.act));
        const opts = bs.map(b => ({b, t: txt(b.querySelector('.st-opt-n')) || txt(b), on: b.classList.contains('is-on') || b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true'}));
        const i = choose(opts, want);
        if (i >= 0 && opts[i].on) out = 'same';
        else if (i >= 0 && !opts[i].b.disabled) { opts[i].b.click(); out = 'set'; await idle(); }
      }
      shut(P());
      await idle();
      return out;
    }
    // the car's own fitment (high-quality cars): a row of chips, the same choice over them
    if (r.fit) {
      const f = [...(P()?.querySelectorAll('.st-fit:not(.is-mg)') || [])].find(x => r.fit.test(txt(x.querySelector('.st-fit-n'))));
      if (!f) return 'none';
      const cs = [...f.querySelectorAll('.st-fitc')];
      const opts = cs.map(c => ({b: c, t: (c.dataset.n || c.title || txt(c)).replace(/^[^:]*:\s*/, ''), on: c.classList.contains('is-on')}));
      const i = choose(opts, want);
      if (i >= 0 && opts[i].on) return 'same';
      if (i >= 0 && !opts[i].b.disabled) { opts[i].b.click(); await idle(); return 'set'; }
    }
    return 'none';
  }
  let running = false;
  async function stance(k) {
    const look = STANCE.find(x => x.k === k);
    if (!look || running || !P()) return;
    running = true;
    const back = P()?.querySelector('.st-rail-b.is-on')?.dataset.cat || 'wheels';
    const q = $('vd-quick');
    q.classList.add('is-busy');
    for (const b of q.querySelectorAll('[data-look]')) b.classList.toggle('is-on', b.dataset.look === k);
    let set = 0, same = 0;
    try {
      for (let i = 0; i < look.set.length; i++) {
        const [rk, want] = look.set[i];
        ctx.say?.(`${look.label}: ${R[rk].name.toLowerCase()} (${i + 1} of ${look.set.length})…`);
        const r = await setOne(R[rk], want);
        if (r === 'set') set++; else if (r === 'same') same++;
      }
    } catch (e) { console.error('Vice Studio stance', e); }
    finally {
      await toCat(back);
      running = false; q.classList.remove('is-busy');
      ctx.say?.(set ? `${look.label}: ${set} change${set === 1 ? '' : 's'} made. Undo takes them back one by one.` : same ? `${look.label}: this car is already set that way.` : `${look.label}: this car has none of the lists it needs. Turn on Experimental for more.`, 6000);
      ctx.changed(); sync();
    }
  }
  $('vd-quick').innerHTML = `<div class="vd-looks">${STANCE.map(l => `<button type="button" class="vd-look" data-look="${l.k}" title="${esc(l.tip)}">${ICONS[l.k]}<span>${l.label}</span></button>`).join('')}</div>`;
  $('vd-quick').addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (b) stance(b.dataset.look); });
  // EXPERIMENTAL, AS ONE SWITCH under the list: the switch is the Garage tab's own (#ga-exp), pressed there
  $('vd-exp').addEventListener('click', async () => {
    const op = ctx.op(); let sw = op?.document.querySelector('input#ga-exp, input[data-ga-exp]');
    if (!sw) { const back = catNow; await toCat('car'); sw = P()?.querySelector('input[data-ga-exp]'); if (back) setTimeout(() => toCat(back), 0); }
    if (sw) { $('vd-exp').setAttribute('aria-checked', String(!sw.checked)); sw.click(); lists.clear(); await idle(); }
    ctx.changed(); sync();
  });
  const expOn = () => { const p = P(), sw = ctx.op()?.document.querySelector('input#ga-exp, input[data-ga-exp]'); return sw ? sw.checked : p ? !p.querySelector('.st-nudge') : null; };
  function sync() {
    const p = ctx.B()?.panel(), top = ctx.B()?.top?.();
    if (!p) return;
    const cat = p.querySelector('.st-rail-b.is-on')?.dataset.cat || '';
    if (cat && cat !== catNow) { catNow = cat; rowAt = ''; if (finding) search(false); }
    const t = tabOf(cat), dots = {};
    for (const b of p.querySelectorAll('.st-rail-b')) dots[b.dataset.cat] = parseInt(txt(b.querySelector('.st-dot')), 10) || 0;
    for (const b of $('vd-tabs').children) {
      const on = facOn ? b.dataset.tab === 'factory' : t?.k === b.dataset.tab, me = TABS.find(x => x.k === b.dataset.tab);
      b.setAttribute('aria-pressed', String(on));
      if (on && !b.classList.contains('is-on')) b.scrollIntoView?.({block: 'nearest', inline: 'nearest'});
      b.classList.toggle('is-on', on);
      b.querySelector('.vd-dot').hidden = !me.cats.some(([c]) => dots[c]);
    }
    if (t) seen[t.k] = cat;
    const subs = !facOn && t && t.cats.length > 1 ? t.cats : null;
    $('vd-subs').hidden = !subs;
    if (subs) $('vd-subs').innerHTML = subs.map(([c, l]) => `<button type="button" class="vd-sub${c === cat ? ' is-on' : ''}" data-cat="${c}" aria-pressed="${c === cat}">${esc(l)}${dots[c] ? `<b>${dots[c]}</b>` : ''}</button>`).join('');
    const name = txt(top?.querySelector('.st-title b')), where = txt(top?.querySelector('.st-kicker')), other = name !== carNow;
    if (other) { lists.clear(); part.close(); rowAt = ''; }
    carNow = name;
    $('vd-h').textContent = doc?.body.classList.contains('vv-cars') ? 'Your cars' : facOn ? 'Factory' : t?.label || '';
    // which car it is, where it stands, and whether it is only tried on: the card at the bottom right
    $('vd-where').textContent = where; $('vd-where').hidden = !where;
    const ro = [...(top?.querySelectorAll('.st-pill') || [])].map(x => txt(x)).find(x => /shown only|try it on/i.test(x));
    $('vd-ro').textContent = ro ? 'Only tried on: this car is not in a garage of the save' : ''; $('vd-ro').hidden = !ro;
    const ex = expOn();
    $('vd-exp').hidden = ex === null || !!ro; $('vd-exp').setAttribute('aria-checked', String(!!ex));
    $('vd-quick').hidden = facOn || t?.k !== 'wheels';
    card.draw(); hints();
    if (facOn && carNow !== facCar) { facCar = carNow; facDraw(); }
    count();
  }
  // "3 / 12" under the list: where the white bar is
  function count() {
    const rs = facOn || !root ? [] : rowsNow(), i = rs.findIndex(r => r.classList.contains('vv-at'));
    $('vd-n').textContent = rs.length > 1 ? `${i + 1 || 1} / ${rs.length}` : '';
  }

  // THE CAR'S CARD and THE OPEN PART (studio-card.js, studio-part.js)
  const card = initCard({$, B: ctx.B, op: ctx.op});
  const hex = w => (w ? (Number(w) >>> 0).toString(16).padStart(8, '0') : '');
  const FROM = {'part-rear': [-1, 0.62, 0.72], 'part-front': [-1, 0.5, -0.72], 'wheel-rear': [-1, 0.2, 0.4], 'part-sill': [-1, 0.3, -0.42], 'part-side': [-1, 0.24, -0.3], 'part-roof': [-0.7, 0.85, -0.9], 'part-engine': [-0.45, 0.9, -0.8], inside: [0.5, 0.6, 0.9]};
  const part = initPart({$, preview: ctx.preview, effect: l => card.effect(l), look: p => ctx.look?.(p), closed: () => { ctx.look?.(null); hints(); focusRow(); },
    price: a => { const C = ctx.op()?.SGExtrasCar, w = a.p || (a.w ? (Number(a.w) >>> 0).toString(16).padStart(8, '0') : ''); return w && C?.price ? C.price(w) : undefined; },
    pick: o => pick(o), exp: expOn, flip: () => $('vd-exp').click(),
    // the 3D files of an option, and where its picture is taken from (x: the car's right, y: up, z: its back)
    pic: (a, shot) => { const b = ctx.B(), f = b?.partFiles?.(a.slot || hex(a.cat), a.p || hex(a.w)); return f ? {...f, bytes: b.partBytes, from: FROM[shot]} : null; }});

  // ---- the copy of the lists, laid out again after every redraw ----
  let doc = null, root = null;
  function enhance(d, r) {
    doc = d; root = r;
    $('vd-wait').hidden = true;
    if (!root) return;
    const q = root.querySelector('#st-gq');
    if (q) q.placeholder = ctx.op()?.SGExtrasPartFiles?.everyCar?.() ? 'Search every part of every car' : 'Search this car’s parts';
    if (q?.value) finding = true;
    doc.body.classList.toggle('vv-find', finding);
    const list = root.querySelector(':scope > .st-list:not([role])');
    if (list) { choices(list); sections(list); rows(list); }
    for (const f of root.querySelectorAll('.st-fit')) fitSlider(f);
    if (!doc.vvKeys) {
      doc.vvKeys = true;
      doc.addEventListener('keydown', keys);
      doc.addEventListener('focusin', e => { const x = e.target.closest?.('.vv-row'); if (x && !x.classList.contains('vv-at')) mark(x); });   // the bar goes where the Tab key is
      // the white bar goes where the pointer is
      doc.addEventListener('pointermove', e => { const x = e.pointerType !== 'touch' && e.target.closest?.('.vv-row'); if (x && !x.classList.contains('vv-at')) mark(x); });
    }
    const lb = root.querySelector(':scope > .st-list[role="listbox"]');
    if (lb) stepper(root.querySelector(':scope > .st-ph'), [...lb.querySelectorAll(':scope > .st-opt')], lb);
    count();
    fresh();
  }
  // the open part, after the editor has drawn its answer
  function fresh() {
    if (!part.key) return;
    const row = root.querySelector(`.st-row[data-vv-key="${CSS.escape(part.key)}"]`);
    if (!row) { if (!root.querySelector('.st-ph')) part.close(); return; }
    if (ctx.B()?.state?.()?.busy) return;
    const p = partOf(row);
    if (p) part.update(p);
  }

  // A SET OF BUTTONS the editor draws side by side (the colours of a car whose paint the save doesn't tell, the paint
  // finishes): one row like the others, and its buttons are the options of the part it opens
  function choices(list) {
    let h = null, set = null;
    const sets = [];
    for (const n of [...list.children]) {
      if (n.hasAttribute('data-vv')) continue;
      if (n.matches('h4.st-gh')) { h = n; set = null; continue; }
      const bs = h && n.matches('.st-sw, .st-chips[role="radiogroup"]') || h && n.matches('.st-chips') && n.querySelector('[data-act="ge-tint"]') ? [...n.querySelectorAll('button[data-act]')] : [];
      if (!set && h) sets.push(set = {h, all: [], bs: []});
      if (set) { set.all.push(n); set.bs.push(...bs); }
    }
    for (const s of sets) {
      if (s.bs.length < 4) continue;
      const sw = b => (b.getAttribute('style') || '').match(/--sw:\s*(#[0-9a-f]{3,8})/i)?.[1] || '', isOn = b => b.matches('.is-on, [aria-checked="true"], [aria-pressed="true"]');
      const attrs = b => Object.fromEntries(Object.entries(b.dataset).filter(([n]) => !/^vv/.test(n)));
      const colour = !!sw(s.bs[0]), only = /^ge-(paint|tint)$/.test(s.bs[0].dataset.act), on = s.bs.find(isOn), back = s.all.flatMap(n => [...n.querySelectorAll('.st-note [data-act], p [data-act]')]).find(b => !s.bs.includes(b));
      // no Reset button, but a finish is on and the save names none: it was picked here
      const mine = back || (on && on.dataset.act === 'ge-finish' && !s.all.some(n => n.matches('.st-note') && n.querySelector('b[data-no-i18n]')));
      const name = b => (sw(b) && /^#|colou?r #/i.test(b.title || b.getAttribute('aria-label') || '#') ? familyOf(sw(b)) : txt(b) || b.getAttribute('aria-label') || b.title);
      const row = doc.createElement('button');
      row.type = 'button'; row.className = 'st-row vv-own' + (mine ? ' is-changed' : ''); row.setAttribute('data-vv', '');
      row.dataset.vvKey = catNow + '|own|' + headOf(s.h);
      row.innerHTML = '<span class="st-row-n"><span class="st-row-t"></span></span><span class="st-row-v"></span>';
      row.querySelector('.st-row-t').textContent = colour ? 'Colour' : /finish/i.test(headOf(s.h)) ? 'Finish' : headOf(s.h);
      row.querySelector('.st-row-v').textContent = on ? name(on) : 'Factory';
      if (on && colour) { const c = doc.createElement('span'); c.className = 'st-swd'; c.style.setProperty('--sw', sw(on)); row.querySelector('.st-row-v').prepend(c); }
      row.vvOwn = {title: headOf(s.h), only, reset: back ? {attrs: attrs(back), label: ''} : null, opts: s.bs.map(b => ({attrs: attrs(b), label: name(b), on: isOn(b), sw: sw(b) || (b.dataset.act === 'ge-tint' ? GLASS[b.dataset.tint] || '' : ''), sub: colour ? '' : b.title || '', fac: false, lack: false, disabled: b.disabled}))};
      s.h.after(row);
      for (const n of s.all) n.classList.add('vv-hid', 'vv-as-row');
      if (/finish/i.test(headOf(s.h)) && list.querySelector('h4.st-gh:not([hidden])') !== s.h) s.h.hidden = true;      // the finish belongs under Paint
    }
  }

  // sections that fold, in the order that makes sense for the tab
  function sections(list) {
    // TUNE: what the editor says about the car as such (its model, its count of changes) comes last, folded: the rows come first
    if (catNow === 'car' && !list.querySelector(':scope > h4.vv-own')) {
      const all = [...list.children], h4 = all.findIndex(n => n.matches('h4.st-gh')), head = h4 < 0 ? all : all.slice(0, h4), info = head.filter(n => !n.matches('.st-exp, .st-note, .st-row, .st-fit, [data-vv]'));
      for (const n of head) if (n.matches('.st-exp')) n.classList.add('vv-gone');
      if (info.length) {
        const h = doc.createElement('h4');
        h.className = 'st-gh vv-own'; h.setAttribute('data-vv', ''); h.textContent = ABOUT; h.vvOwn = info;
        list.append(h);
      }
    }
    const about = list.querySelector(':scope > h4.vv-own'), moved = new Set(about?.vvOwn || []);
    const kids = [...list.children].filter(n => (!n.hasAttribute('data-vv') || n.vvOwn) && !moved.has(n)).concat([...moved]);
    const first = FIRST[catNow] || [];
    let cur = null, i = 0;
    const groups = [];
    for (const n of kids) {
      if (n.matches('h4.st-gh') && !n.hidden) { cur = {h: n, name: headOf(n), items: []}; groups.push(cur); continue; }
      if (!cur) { cur = {h: null, name: '', items: []}; groups.push(cur); }
      cur.items.push(n);
    }
    for (const g of groups) {
      const at = first.findIndex(x => x.toLowerCase() === g.name.toLowerCase());
      const ord = g.h ? (at >= 0 ? at + 1 : 50 + i++) : 0;
      const key = catNow + '|' + g.name, shut = g.h ? (fold[key] ?? SHUT.test(g.name)) : false;
      if (g.h) { g.h.style.order = ord * 2; g.h.classList.add('vv-fold'); g.h.classList.toggle('vv-shut', shut); g.h.dataset.vvKey = key; g.h.setAttribute('aria-expanded', String(!shut)); }
      // the name alone: what its badges say (Experimental, shown only) is said where a part is picked
      if (g.h?.firstChild?.nodeType === 3 && g.h.firstChild.textContent.trim()) for (const c of g.h.children) c.classList.add('vv-hid');
      for (const n of g.items) { n.style.order = ord * 2 + 1; n.classList.toggle('vv-hid', shut || n.classList.contains('vv-as-row')); }
    }
  }

  // THE ROWS: every row that opens a list gets a key (the section and its name) and opens as a block of its own
  // (studio-part.js). A paint layer's three cells (finish, colour, highlight) carry the layer's name
  const OPENS = '[data-act="st-chopen"], [data-act="st-open"], [data-act="st-fit"], [data-act="st-hmv"], [data-act="st-light"], [data-act="st-hand"], [data-act="st-dec"]';
  const nameOf = row => { const lay = row.closest('.st-lay'), t = txt(row.querySelector('.st-row-t') || row.querySelector('.st-row-n') || row.querySelector('small')).replace(/not shown in 3D$/, '').trim(); return lay ? txt(lay.querySelector('.st-lay-n')) + ', ' + t.toLowerCase() : t; };
  function rows(list) {
    for (const row of list.querySelectorAll('.st-row')) {
      row.classList.add('vv-row');
      if (row.matches(OPENS) && !row.disabled) row.dataset.vvKey = catNow + '|' + nameOf(row);
      const key = row.dataset.vvKey || txt(row); if (key === rowAt) row.classList.add('vv-at');
    }
    if (!root.querySelector('.vv-at')) { const f = rowsNow()[0]; if (f) f.classList.add('vv-at'); }
  }
  // the rows in sight, in the order they stand (a section can be moved up: CSS order)
  const rowsNow = () => [...(root?.querySelectorAll('.vv-row') || [])].filter(r => !r.disabled && r.getClientRects().length).map(r => [r.getBoundingClientRect(), r]).sort((a, b) => a[0].top - b[0].top || a[0].left - b[0].left).map(x => x[1]);
  function mark(row) {
    for (const x of root.querySelectorAll('.vv-at')) x.classList.remove('vv-at');
    if (!row) return;
    row.classList.add('vv-at'); rowAt = row.dataset.vvKey || txt(row);
    count();
  }
  function focusRow() { const r = root?.querySelector('.vv-at'); if (r) { try { doc.defaultView.focus(); r.focus({preventScroll: true}); r.scrollIntoView({block: 'nearest'}); } catch { /* being drawn again */ } } }
  function partOf(row) {
    const data = listOf(row);
    if (!data) return null;
    const head = [...(row.closest('.st-list')?.querySelectorAll('h4.st-gh') || [])].filter(h => h.compareDocumentPosition(row) & 4).pop(), t = tabOf(catNow);
    return {key: row.dataset.vvKey, title: nameOf(row), tab: t?.k || '', cat: catNow, group: (t?.cats.find(([c]) => c === catNow) || [0, t?.label])[1], section: head ? headOf(head) : '', now: txt(row.querySelector('.st-row-v')), changed: row.classList.contains('is-changed'), data};
  }
  function openRow(row) {
    mark(row);
    const p = partOf(row);
    if (!p || !p.data.opts.length) return false;
    part.open(p); hints();
    return true;
  }
  // the options of a row, read from the editor: the row opens its list there and closes it again at once, so the editor
  // looks the same afterwards (it draws itself again twice; nothing is picked)
  function listOf(row) {
    if (row.vvOwn) return row.vvOwn;
    const k = carNow + '|' + row.dataset.vvKey + '|' + txt(row.querySelector('.st-row-v')) + '|' + row.classList.contains('is-changed');
    if (lists.has(k)) return lists.get(k);
    const src = ctx.twin(row), P = () => ctx.B()?.panel();
    if (!src || !P()) return null;
    let data = null;
    const sw = b => (b.getAttribute('style') || '').match(/--sw:\s*(#[0-9a-f]{3,8})/i)?.[1] || b.querySelector('.st-swd')?.getAttribute('style')?.match(/--sw:\s*(#[0-9a-f]{3,8})/i)?.[1] || '';
    const attrsOf = b => Object.fromEntries(Object.entries(b.dataset).filter(([n]) => !/^vv/.test(n)));
    try {
      src.click();
      const lb = P().querySelector('.st-list[role="listbox"]');
      if (lb) {
        const opts = [...lb.querySelectorAll('button[data-act]')].filter(b => !b.closest('.st-fav') && /pick|^st-mg-|^st-noop/.test(b.dataset.act) && b.dataset.act !== 'st-fav');
        const back = P().querySelector('.st-was [data-act]');
        data = {title: txt(P().querySelector('.st-ph h3')), reset: back ? {attrs: attrsOf(back), label: ''} : null, opts: opts.map(b => ({
          attrs: attrsOf(b),
          label: txt(b.querySelector('.st-opt-n')) || b.getAttribute('aria-label') || b.title || '',
          on: b.classList.contains('is-on') || b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true',
          sw: sw(b), sub: txt(b.querySelector('.st-hsub')),
          fac: [...b.querySelectorAll('.st-tag')].some(t => /factory/i.test(txt(t))),
          lack: !!b.querySelector('.st-lack, .st-no3d, .st-tag-no3d'),
          disabled: b.disabled,
        })).filter((o, i, a) => !o.sw || a.findIndex(x => x.attrs.w === o.attrs.w && x.attrs.p === o.attrs.p) === i)};
      }
    } catch (e) { console.error('Vice Studio dock', e); }
    finally { shut(P()); }
    if (data) { lists.set(k, data); if (lists.size > 80) lists.delete(lists.keys().next().value); }
    return data;
  }
  // a pick from an open part: a button of the editor's own kind, pressed there
  function pick(o) {
    const op = ctx.op(), P = ctx.B()?.panel();
    if (!op || !P || o.disabled) return;
    const b = op.document.createElement('button');
    b.type = 'button'; b.hidden = true;
    for (const [n, v] of Object.entries(o.attrs)) b.dataset[n] = v;
    P.append(b);
    b.click();
    b.remove();
    ctx.picked();
  }

  // KEYS, the way a pad walks the game's menus: up and down the list, Enter opens, left and right along an open part's
  // tiles, Esc goes one step back, Q and E turn the tabs. Typing in a box is left alone
  function keys(e) {
    const el = e.target, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName) && !/^(range|checkbox|radio|button)$/.test(el.type);
    if (e.defaultPrevented || (typing && e.key !== 'Escape')) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) { const k = e.key.toLowerCase(); if (k === 'z' || k === 'y') { $(k === 'y' || e.shiftKey ? 'sn-redo' : 'sn-undo').click(); e.preventDefault(); } return; }
    if (e.altKey || $('sn-edit').hidden || document.body.classList.contains('vc-shoot')) return;      // taking a picture: no menus to walk
    const k = e.key, stop = () => e.preventDefault();
    if (k === 'Escape') { if (back()) stop(); return; }
    if (el?.type === 'range' && /^(Arrow|Home|End|Page)/.test(k)) return;
    if (k === 'q' || k === 'Q') { turn(-1); stop(); return; }
    if (k === 'e' || k === 'E') { turn(1); stop(); return; }
    if (k === 'f' || k === 'F' || k === '/') { if (!part.key || !part.find()) { part.close(); search(true); } stop(); return; }
    if (part.key) { if (k === 'ArrowRight' || k === 'ArrowDown') { part.step(1); stop(); } else if (k === 'ArrowLeft' || k === 'ArrowUp') { part.step(-1); stop(); } return; }
    const rs = rowsNow(), i = Math.max(0, rs.findIndex(r => r.classList.contains('vv-at')));
    if (!rs.length || facOn) return;
    if (k === 'ArrowDown' || k === 'ArrowUp') { const r = rs[Math.min(rs.length - 1, Math.max(0, i + (k === 'ArrowDown' ? 1 : -1)))]; mark(r); focusRow(); stop(); }
    else if (k === 'Enter' && !el?.closest?.('button, a')) { rs[i].click(); stop(); }
  }
  // one step back: an open part, a search, a list the editor opened, the list of cars -> true when there was one
  function back() {
    if (part.close()) return true;
    if (finding) { search(false); return true; }
    const b = P()?.querySelector('.st-ph .st-back[data-act]');
    if (b) { b.click(); ctx.changed(); return true; }
    return !!ctx.back?.();
  }
  document.addEventListener('keydown', keys);
  // what the keys do right now, at the bottom right (only where there is a mouse and a keyboard: studio-menus.css)
  let hinted = '', pad = false;
  addEventListener('vc-pad', e => { pad = !!e.detail; hints(); });
  function hints() {
    const k = pad ? (part.key ? [['◄', '►', 'Choose'], ['A', 'Done'], ['B', 'Back']] : [['▲', '▼', 'Choose'], ['A', 'Open'], ['LB', 'RB', 'Tabs'], ['Y', 'Picture']]) : part.key ? [['←', '→', 'Choose'], ['Esc', 'Back']] : [['↑', '↓', 'Choose'], ['Enter', 'Open'], ['Q', 'E', 'Tabs'], ['F', 'Search']];
    const h = k.map(x => `<span>${x.slice(0, -1).map(c => `<kbd>${c}</kbd>`).join('')}${x.at(-1)}</span>`).join('');
    if (h !== hinted) $('vc-keys').innerHTML = hinted = h;
  }

  // a fitment row (rim size, offset, tyre width...) as a slider over its values
  function fitSlider(f) {
    let chips = [...f.querySelectorAll('.st-fitcs > .st-fitc')];
    if (chips.length < 3 || f.querySelector(':scope > .vv-fit')) return;
    const name = txt(f.querySelector('.st-fit-n'));
    const full = c => (c.dataset.n || c.title || txt(c)).replace(/^[^:]*:\s*/, '');
    const isFac = c => c.dataset.w === '' || /^factory$/i.test(full(c)) || /\(factory\)|·F$/i.test(full(c) + txt(c.querySelector('.st-opt-n')));
    // what a step says, short: "Rim size 74% (Factory)" -> "74%", "Tyre width +3 cm (Baller ST-D)" -> "+3 cm"
    const re = new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'i');
    const short = c => /^factory$/i.test(full(c)) ? 'Factory' : full(c).replace(/^Sizing:\s*\d+\s*·\s*/i, '').replace(re, '').replace(/^rim size\s*/i, '')
      .replace(/\s*\((?:factory|[^)]*)\)\s*$/i, '').replace(/^Rim scale\s*(.+)$/i, '$1 scale').trim() || txt(c);
    // a number and its unit. "Rim scale 0.6×" is a share of the factory rim: counted as that share of the factory size
    // when the others are sizes in % ("rim size 74%"), so the slider runs from the smallest rim to the biggest
    const num = c => { const m = [...full(c).replace(/\u2212/g, '-').matchAll(/([+-]?\d+(?:\.\d+)?)\s*(cm|mm|×|x|%|°|deg)?/gi)].pop(); return m ? {v: Number(m[1]), u: (m[2] || '').toLowerCase().replace('x', '×')} : null; };
    const facC = chips.find(isFac), facPct = facC && num(facC)?.u === '%' ? num(facC).v : null;
    const val = c => { const x = num(c); if (!x) return null; if (x.u === '×' && facPct != null) return {v: x.v * facPct, u: '%'}; return x; };
    const nums = chips.filter(c => !/^factory$/i.test(full(c))).map(val);
    if (nums.every(Boolean) && new Set(nums.map(x => x.u)).size === 1) {
      const signed = nums.some(x => x.v < 0);
      const key = c => /^factory$/i.test(full(c)) ? (signed ? 0 : -Infinity) : val(c).v;
      chips = chips.map((c, i) => ({c, i, v: key(c)})).sort((x, y) => x.v - y.v || x.i - y.i).map(x => x.c);
    }
    const lab = c => short(c) + (isFac(c) && short(c) !== 'Factory' ? ' · factory' : '');
    const n = chips.length;
    let at = chips.findIndex(c => c.classList.contains('is-on'));
    const fac = chips.findIndex(isFac);
    const w = doc.createElement('div');
    w.setAttribute('data-vv', '');
    w.className = 'vv-fit';
    w.innerHTML = `<button type="button" class="vv-arr is-sm" data-d="-1" aria-label="Less">${ICONS.prev}</button>
      <span class="vv-track"><input type="range" class="vv-range" min="0" max="${n - 1}" step="1" value="${Math.max(0, at < 0 ? fac : at)}" aria-label="${esc(name)}">${fac >= 0 ? `<i class="vv-fac" style="--f:${fac / (n - 1)}" title="Factory"></i>` : ''}</span>
      <button type="button" class="vv-arr is-sm" data-d="1" aria-label="More">${ICONS.next}</button>`;
    f.append(w);
    f.classList.add('vv-sl');
    const v = f.querySelector('.st-fit-v'), range = w.querySelector('input');
    // nothing picked yet: the car keeps its own fit, so the label stays as the editor wrote it and the knob rests on factory
    const show = i => {
      const unset = i < 0;
      const k = unset ? Math.max(0, fac) : i;
      if (v && !unset) v.textContent = lab(chips[i]);
      range.value = k;
      range.style.setProperty('--p', k / (n - 1) * 100 + '%');
      w.classList.toggle('is-unset', unset);
    };
    show(at);
    // INSTANT: while the knob moves, the showroom's car is moved at
    // once (studio-preview.js); the pick itself goes to the editor when the knob is let go
    const kind = kindOf(name), from = () => chips[at >= 0 ? at : fac] || null;
    const amount = i => {
      const f0 = from(), b = val(chips[i]);
      if (!kind || !f0 || !b) return null;
      // the car's own size ("Factory", no number) counts as nothing added
      const now = val(f0) || (/^factory$/i.test(full(f0)) ? {v: 0, u: b.u} : null);
      if (!now || now.u !== b.u) return null;
      if (kind.prop === 'rim') return b.u === '%' && now.v > 0 ? b.v / now.v : null;
      const k = {cm: 0.01, mm: 0.001, '°': Math.PI / 180, deg: Math.PI / 180}[b.u];
      return k ? (b.v - now.v) * k : null;
    };
    const live = i => { const d = amount(i); ctx.preview?.(d == null || !kind ? null : {...kind, d}); };
    const go = i => { i = Math.min(n - 1, Math.max(0, i)); live(i); at = i; show(i); if (!chips[i].classList.contains('is-on') && !chips[i].disabled) chips[i].click(); else ctx.preview?.(null); };
    range.addEventListener('input', () => { show(Number(range.value)); live(Number(range.value)); });
    range.addEventListener('change', () => go(Number(range.value)));
    w.addEventListener('click', e => { const a = e.target.closest('.vv-arr'); if (a) go((at < 0 ? Math.max(0, fac) : at) + Number(a.dataset.d)); });
  }


  // a list opened on a page of its own (a search, or a list the editor opens itself): ◀ ▶ and a slider in its head
  function stepper(ph, opts, lb) {
    if (!ph || opts.length < 3 || ph.querySelector('.vv-step')) return;
    const n = opts.length, lab = o => txt(o.querySelector('.st-opt-n')) || o.title || '';
    let at = Math.max(0, opts.findIndex(o => o.classList.contains('is-on')));
    const w = doc.createElement('div');
    w.setAttribute('data-vv', '');
    w.className = 'vv-step is-head';
    w.innerHTML = `<button type="button" class="vv-arr" data-d="-1" aria-label="Previous">${ICONS.prev}</button>
      <div class="vv-cap"><b class="vv-nm"></b><small class="vv-of"></small></div>
      <button type="button" class="vv-arr" data-d="1" aria-label="Next">${ICONS.next}</button>`;
    ph.append(w);
    const nm = w.querySelector('.vv-nm'), of = w.querySelector('.vv-of');
    const show = i => { nm.textContent = lab(opts[i]); of.textContent = `${i + 1} / ${n}`; };
    show(at);
    const go = i => { i = (i + n) % n; at = i; show(i); if (!opts[i].classList.contains('is-on')) opts[i].click(); };
    w.addEventListener('click', e => { const a = e.target.closest('.vv-arr'); if (a) go(at + Number(a.dataset.d)); });
    // A LIST THAT IS ONE SCALE (ride height: Lower 0.30 … Raise 0.30, in the order of their numbers) gets a slider too. While it is dragged the
    // showroom's car moves at once (studio-preview.js); the pick goes to the editor when it is let go
    const numOf = o => {
      const t = lab(o).replace(/\u2212/g, '-'), lr = /^(lower|raise)\s+([\d.]+)/i.exec(t);
      if (lr) return {v: (/^l/i.test(lr[1]) ? -1 : 1) * Number(lr[2]), u: 'm'};
      const m = /^[^\d+-]*([+-]?\d+(?:\.\d+)?)\s*(cm|°)?\s*$/.exec(t);
      return m ? {v: Number(m[1]), u: m[2] || ''} : null;
    };
    // the options that are a number (a list may end with ones that list no change): the slider runs over those
    const vals = opts.map(numOf), idx = opts.map((o, i) => i).filter(i => vals[i]), m = idx.length;
    if (m < 3 || m < n * 0.6 || new Set(idx.map(i => vals[i].u)).size !== 1) return;
    for (let j = 1; j < m; j++) if (vals[idx[j]].v < vals[idx[j - 1]].v) return;      // not in the order of their numbers
    const kind = kindOf(txt(ph.querySelector('h3')) || txt(ph)), on = opts.findIndex(o => o.classList.contains('is-on'));
    const near = i => { const j = idx.indexOf(i); return j >= 0 ? j : idx.reduce((b, x, jj) => (Math.abs(vals[x].v) < Math.abs(vals[idx[b]].v) ? jj : b), 0); };
    const range = doc.createElement('input');
    Object.assign(range, {type: 'range', className: 'vv-range', min: 0, max: m - 1, step: 1, value: near(on)});
    range.setAttribute('aria-label', 'Pick by sliding');
    w.append(range);
    const paint = j => range.style.setProperty('--p', j / (m - 1) * 100 + '%');
    paint(near(on));
    const k = {m: 1, cm: 0.01, '°': Math.PI / 180}[vals[idx[0]].u];
    const live = i => ctx.preview?.(kind && k ? {...kind, d: (vals[i].v - (on >= 0 && vals[on] ? vals[on].v : 0)) * k} : null);
    range.addEventListener('input', () => { const j = Number(range.value); show(idx[j]); paint(j); live(idx[j]); });
    range.addEventListener('change', () => go(idx[Number(range.value)]));
  }

  // a press in the copy that this layout answers itself: a section head folds, a part row opens its list in place
  function intercept(e) {
    const h = e.target.closest?.('h4.vv-fold');
    if (h && !e.target.closest('button, a, input, [data-act]')) {
      const k = h.dataset.vvKey, shut = !h.classList.contains('vv-shut');
      fold[k] = shut; keep();
      redo();
      return true;
    }
    const row = e.target.closest?.('.st-row[data-vv-key]');
    if (row && !row.disabled && !e.target.closest('.st-fav')) return openRow(row);
    return false;
  }
  // lay the copy out again as it stands (a fold or a list opened changes nothing in the editor)
  function redo() {
    if (!root) return;
    const sc = root.scrollTop;
    for (const n of root.querySelectorAll('[data-vv]')) n.remove();
    root.querySelectorAll('.vv-sl').forEach(n => n.classList.remove('vv-sl'));
    enhance(doc, root);
    root.scrollTop = sc;
  }
  return {sync, enhance, intercept, back, turn, go, forget: () => lists.clear(), get part() { return part.key; }};
}
