// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): the Edit car panel's own layout.
// The lists are still the Car Editor
// Studio's own: studio-edit.js copies them into the panel's frame and passes every press on to the editor. This file only
// lays them out again:
//   - five tabs (Paint, Wheels, Body, Lights, Tune) over the editor's twelve sections, with Randomize, Presets, Merge
//     and the 3D viewer's settings as tools beside them;
//   - each fitment row (rim size, offset, tyre width, camber...) as one slider instead of up to forty chips;
//   - a part list opens in place, under its row, with ◀ ▶ to step through it (no page of its own, no Back). Rims are a
//     grid of pictures drawn from each rim's own 3D file (studio-rimpics.js). Sliders only where they
//     make sense (a size), not for swapping the whole rim, and real previews like the game's, not drawings;
//   - the sections of a tab fold, and the ones used most come first.
// A pick goes through a button of the editor itself (the same data-act and data-* its own option buttons carry), so it
// is the same edit, with the same undo step. Everything this file adds to the copy carries data-vv: the copy
// and the editor are paired element by element (studio-edit.js), and those are left out of the pairing.

import {rimPic} from './studio-rimpics.js';
import {kindOf} from './studio-preview.js';

const svg = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  paint: svg('<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.6-2.1-.5-1.3.4-2.4 1.8-2.4H18a3 3 0 0 0 3-3c0-5-4-8.5-9-8.5z"/><circle cx="7.5" cy="11" r="1.1" fill="currentColor"/><circle cx="10.5" cy="7.2" r="1.1" fill="currentColor"/><circle cx="15" cy="7.8" r="1.1" fill="currentColor"/>'),
  wheels: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>'),
  facTab: svg('<path d="M3 20V10l5 3V10l5 3V6h3l1 7h4v7z"/><path d="M7 17h2M12 17h2M17 17h1"/>'),
  body: svg('<path d="M3 15v-3l2.5-5h9l4 5H21v3"/><circle cx="7" cy="16" r="2"/><circle cx="17" cy="16" r="2"/><path d="M9 16h6"/>'),
  lights: svg('<path d="M14 6a6 6 0 0 1 0 12h-2V6z"/><path d="M3 8l6 1M3 12h6M3 16l6-1"/>'),
  tune: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  discover: svg('<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/><circle cx="16" cy="16" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="16" cy="8" r="1.2" fill="currentColor"/><circle cx="8" cy="16" r="1.2" fill="currentColor"/>'),
  presets: svg('<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6L12 16.8 6.6 19.6l1.1-6-4.5-4.2 6.1-.8z"/>'),
  merge: svg('<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M6 8.5V14a4 4 0 0 0 4 4h5.5M18 15.5V10a4 4 0 0 0-4-4H8.5"/>'),
  view: svg('<path d="M12 3 3 8v8l9 5 9-5V8z"/><path d="m3 8 9 5 9-5M12 13v8"/>'),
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

// the editor's twelve sections, as five tabs and four tools. A tab with more than one section shows them as pills
export const TABS = [
  {k: 'paint', label: 'Paint', cats: [['paint', 'Paint']]},
  {k: 'wheels', label: 'Wheels', cats: [['wheels', 'Wheels']]},
  {k: 'body', label: 'Body', cats: [['body', 'Body'], ['interior', 'Interior'], ['plate', 'Plate']]},
  {k: 'lights', label: 'Lights', cats: [['lights', 'Lights & windows']]},
  {k: 'tune', label: 'Tune', cats: [['car', 'Handling'], ['more', 'Engine & more']]},
  // Vice Versa's own: the parts the game fits in its factory builds, and wear (ui/extras-factory.js, drawn by this page)
  {k: 'factory', label: 'Factory', icon: 'facTab', cats: []},
];
export const TOOLS = [['discover', 'Randomize', 'Random parts and your favourites'], ['presets', 'Presets', 'Looks to put on in one go'],
  ['merge', 'Merge', 'Parts from other cars'], ['view', '3D view', 'The 3D viewer’s settings']];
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
// a number in an option's words: "Lower 0.05" -> -0.05, "Raise 0.10 (Air suspension)" -> 0.1, "Camber -4.5°" -> -4.5
export const numIn = t => {
  t = String(t || '').replace(/\u2212/g, '-');
  const lr = /\b(lower|raise)\s+([\d.]+)/i.exec(t);
  if (lr) return (/^l/i.test(lr[1]) ? -1 : 1) * Number(lr[2]);
  const m = /([+-]?\d+(?:\.\d+)?)/.exec(t.replace(/^[^:]*:\s*/, ''));
  return m ? Number(m[1]) : null;
};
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
const SHUT = /^(Fitment from other cars|Details|Hidden lists of the game|Badges|Stickers|Wear|Bay|Engine|Extra|Wipers|Materials|Textile|Props)$/i;
const RIM_CAT = '1606258253';      // the game's rim list (app.js: the rim models, rim_<word>.glb)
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
  let sheetKey = '';      // the part whose list is open on its sheet (this visit only)
  const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify({fold})); } catch { /* private window */ } };
  const lists = new Map();      // an opened list, read from the editor: by row and what the row shows now
  let catNow = '', carNow = '';

  // ---- the dock's head: tabs, pills, tools, the car's name and counts ----
  let waitT = 0;
  function press(cat) {
    const b = ctx.B()?.panel()?.querySelector(`[data-act="st-cat"][data-cat="${cat}"]`);
    if (!b) return;
    if (facOn) fac(false);
    // a list or a search that is open over the section is closed first, as Back would
    const p = ctx.B().panel();
    p.querySelector('[data-act="st-chclose"],[data-act="st-close-list"]')?.click();
    if (p.querySelector('.st-gsearch.is-on')) { const q = p.querySelector('#st-gq'); if (q) { q.value = ''; q.dispatchEvent(new (ctx.op().Event)('input', {bubbles: true})); } }
    const was = p.querySelector('.st-rail-b.is-on')?.dataset.cat;
    if (was !== cat) { $('vd-wait').hidden = false; clearTimeout(waitT); waitT = setTimeout(() => { $('vd-wait').hidden = true; }, 8000); }
    ctx.B().panel().querySelector(`[data-act="st-cat"][data-cat="${cat}"]`)?.click();
    ctx.changed();
    sync();
  }
  function build() {
    $('vd-tabs').innerHTML = TABS.map(t => `<button type="button" class="vd-tab" data-tab="${t.k}" aria-pressed="false">${ICONS[t.icon || t.k]}<span>${t.label}</span></button>`).join('');
    $('vd-tools').innerHTML = TOOLS.map(([k, label, tip]) => `<button type="button" class="vd-tool" data-cat="${k}" aria-pressed="false" title="${esc(tip)}">${ICONS[k]}<span>${label}</span></button>`).join('');
    $('vd-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; const t = TABS.find(x => x.k === b.dataset.tab);
      if (t.k === 'factory') { fac(true); return; }
      const last = saved['tab-' + t.k]; press(t.cats.some(([c]) => c === last) ? last : t.cats[0][0]); });
    $('vd-tools').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) press(b.dataset.cat); });
    $('vd-subs').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; const t = tabOf(b.dataset.cat); saved['tab-' + t.k] = b.dataset.cat; press(b.dataset.cat); });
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
    P()?.querySelector('[data-act="st-chclose"],[data-act="st-close-list"]')?.click();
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
      P()?.querySelector('[data-act="st-chclose"],[data-act="st-close-list"]')?.click();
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
  $('vd-quick').innerHTML = `<span class="vd-quick-h">Stance</span><div class="vd-looks">${STANCE.map(l => `<button type="button" class="vd-look" data-look="${l.k}" title="${esc(l.tip)}">${ICONS[l.k]}<span>${l.label}</span></button>`).join('')}</div>`;
  $('vd-quick').addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (b) stance(b.dataset.look); });
  // EXPERIMENTAL, AS A SWITCH: one line here, and the switch is the Garage tab's own (#ga-exp)
  $('vd-exp').innerHTML = `<span><b>Experimental is off.</b> Most parts are only tried on in 3D, not saved.</span><button type="button" class="vd-exp-b">Turn on</button>`;
  $('vd-exp').querySelector('button').addEventListener('click', async () => {
    const op = ctx.op(); let sw = op?.document.querySelector('input#ga-exp, input[data-ga-exp]');
    if (!sw) { await toCat('car'); sw = P()?.querySelector('input[data-ga-exp]'); }
    if (sw && !sw.checked) { sw.click(); await idle(); }
    ctx.changed(); sync();
  });
  function sync() {
    const p = ctx.B()?.panel(), top = ctx.B()?.top?.();
    if (!p) return;
    const cat = p.querySelector('.st-rail-b.is-on')?.dataset.cat || '';
    if (cat !== catNow) { catNow = cat; sheetKey = ''; }
    const t = tabOf(cat), dots = {};
    for (const b of p.querySelectorAll('.st-rail-b')) dots[b.dataset.cat] = parseInt(txt(b.querySelector('.st-dot')), 10) || 0;
    for (const b of $('vd-tabs').children) {
      const on = facOn ? b.dataset.tab === 'factory' : t?.k === b.dataset.tab;
      b.setAttribute('aria-pressed', String(on)); b.classList.toggle('is-on', on);
    }
    for (const b of $('vd-tools').children) { const on = b.dataset.cat === cat; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('is-on', on); }
    const subs = !facOn && t && t.cats.length > 1 ? t.cats : null;
    $('vd-subs').hidden = !subs;
    if (subs) $('vd-subs').innerHTML = subs.map(([c, l]) => `<button type="button" class="vd-sub${c === cat ? ' is-on' : ''}" data-cat="${c}" aria-pressed="${c === cat}">${esc(l)}${dots[c] ? `<b>${dots[c]}</b>` : ''}</button>`).join('');
    if (t) saved['tab-' + t.k] = cat;
    // the car and its counts
    const name = txt(top?.querySelector('.st-title b')), where = txt(top?.querySelector('.st-kicker'));
    carNow = name;
    const pills = [...(top?.querySelectorAll('.st-pill') || [])].map(x => txt(x));
    const cnt = [...(top?.querySelectorAll('.st-count b') || [])].map(x => txt(x));
    $('vd-where').textContent = where;
    $('vd-where').hidden = !where;
    $('vd-stats').innerHTML = top ? [
      [cnt[0] || '0', 'changes', +(cnt[0] || 0) > 0 ? 'is-hot' : ''],
      [cnt[1] || '0', cnt[1] === '1' ? 'car edited' : 'cars edited', ''],
      [pills.some(x => /high quality/i.test(x)) ? 'HQ' : 'Std', pills.some(x => /high quality/i.test(x)) ? 'high-quality 3D' : 'Save Garage 3D', ''],
    ].map(([v, k, c]) => `<span class="vd-stat ${c}"><b>${esc(v)}</b><small>${esc(k)}</small></span>`).join('') : '';
    const ro = pills.find(x => /shown only|try it on/i.test(x));
    $('vd-ro').textContent = ro || ''; $('vd-ro').hidden = !ro;
    $('vd-exp').hidden = !p.querySelector('.st-nudge');
    $('vd-quick').hidden = facOn || t?.k !== 'wheels';
    if (facOn && carNow !== facCar) { facCar = carNow; facDraw(); }
  }

  // ---- the copy of the lists, laid out again after every redraw ----
  let doc = null, root = null;
  function enhance(d, r) {
    doc = d; root = r;
    $('vd-wait').hidden = true;
    if (!root) return;
    const q = root.querySelector('#st-gq');
    if (q) q.placeholder = 'Search every part of every car';
    const list = root.querySelector(':scope > .st-list:not([role])');
    if (list) { sections(list); rows(list); }
    for (const f of root.querySelectorAll('.st-fit')) fitSlider(f);
    if (!doc.vvEsc) { doc.vvEsc = true; doc.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetKey) { sheetKey = ''; redo(); } }); }
    const lb = root.querySelector(':scope > .st-list[role="listbox"]');
    if (lb) stepper(root.querySelector(':scope > .st-ph'), [...lb.querySelectorAll(':scope > .st-opt')], lb);
  }

  // sections that fold, in the order that makes sense for the tab
  function sections(list) {
    const kids = [...list.children].filter(n => !n.hasAttribute('data-vv'));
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
      for (const n of g.items) { n.style.order = ord * 2 + 1; n.classList.toggle('vv-hid', shut); }
    }
  }

  // A PART'S LIST ON A SHEET OF ITS OWN. The parts of a tab are tiles now (what it is, what is on), and a tile opens its list on a sheet
  // over the lists: the picture or colour of the one on, ◀ ▶, a slider where the list is a scale, search, and Back. One
  // list at a time, always in sight; the tiles stay where they were underneath
  function rows(list) {
    for (const row of list.querySelectorAll(':scope > .st-row[data-act="st-chopen"], :scope > .st-row[data-act="st-open"], :scope > .st-row[data-act="st-fit"], :scope > .st-row[data-act="st-hmv"]')) {
      const key = catNow + '|' + txt(row.querySelector('.st-row-t') || row.querySelector('.st-row-n'));
      row.dataset.vvKey = key;
      row.classList.add('vv-tile');
      const on = sheetKey === key && !row.disabled;
      row.classList.toggle('vv-open', on);
      row.setAttribute('aria-expanded', String(on));
      if (!on) continue;
      const data = listOf(row);
      if (!data) { sheetKey = ''; continue; }
      const sh = doc.createElement('div');
      sh.setAttribute('data-vv', '');
      sh.className = 'vv-sheet';
      sh.setAttribute('role', 'dialog');
      const tags = txt(row.querySelector('.st-row-tags'));
      sh.innerHTML = `<div class="vv-sh-h"><button type="button" class="vv-back" aria-label="Back to the parts">${ICONS.prev}<span>Back</span></button><div class="vv-sh-t"><b>${esc(txt(row.querySelector('.st-row-t') || row.querySelector('.st-row-n')))}</b>${tags ? `<small>${esc(tags)}</small>` : ''}</div></div><div class="vv-sh-b"></div>`;
      doc.body.append(sh);
      sh.querySelector('.vv-back').addEventListener('click', () => { sheetKey = ''; redo(); });
      drawList(sh.querySelector('.vv-sh-b'), data, row);
    }
  }
  // the options of a row, read from the editor: the row opens its list there and closes it again at once, so the editor
  // looks the same afterwards (it draws itself again twice; nothing is picked)
  function listOf(row) {
    const k = carNow + '|' + row.dataset.vvKey + '|' + txt(row.querySelector('.st-row-v'));
    if (lists.has(k)) return lists.get(k);
    const src = ctx.twin(row), P = () => ctx.B()?.panel();
    if (!src || !P()) return null;
    let data = null;
    try {
      src.click();
      const lb = P().querySelector('.st-list[role="listbox"]');
      if (lb) {
        const opts = [...lb.querySelectorAll('[data-act="st-chpick"], [data-act="st-pick"]')].filter(b => !b.closest('.st-fav'));
        data = {title: txt(P().querySelector('.st-ph h3')), opts: opts.map(b => ({
          attrs: Object.fromEntries(Object.entries(b.dataset).filter(([n]) => !/^vv/.test(n))),
          label: txt(b.querySelector('.st-opt-n')) || b.getAttribute('aria-label') || b.title || '',
          on: b.classList.contains('is-on') || b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true',
          sw: (b.getAttribute('style') || '').match(/--sw:\s*(#[0-9a-f]{3,8})/i)?.[1] || b.querySelector('.st-swd')?.getAttribute('style')?.match(/--sw:\s*(#[0-9a-f]{3,8})/i)?.[1] || '',
          fac: [...b.querySelectorAll('.st-tag')].some(t => /factory/i.test(txt(t))),
          lack: !!b.querySelector('.st-lack, .st-no3d'),
          disabled: b.disabled,
        })).filter((o, i, a) => !o.sw || a.findIndex(x => x.attrs.w === o.attrs.w && x.attrs.p === o.attrs.p) === i)};
      }
    } catch (e) { console.error('Vice Studio dock', e); }
    finally { P()?.querySelector('[data-act="st-chclose"],[data-act="st-close-list"]')?.click(); }
    if (data) { lists.set(k, data); if (lists.size > 80) lists.delete(lists.keys().next().value); }
    return data;
  }
  // a pick from a list opened in place: a button of the editor's own kind, pressed there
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
  function drawList(box, data, row) {
    const opts = data.opts, n = opts.length;
    if (!n) { box.innerHTML = '<p class="vv-none">Nothing to pick here on this car.</p>'; return; }
    let at = Math.max(0, opts.findIndex(o => o.on));
    const swatch = opts.filter(o => o.sw).length >= Math.max(6, n * 0.6);
    const rims = opts.some(o => o.attrs.cat === RIM_CAT) || /^rims?\b/i.test(data.title);
    const head = `<div class="vv-step${rims ? ' vv-rims' : ''}">
        <button type="button" class="vv-arr" data-d="-1" aria-label="Previous">${ICONS.prev}</button>
        <div class="vv-cap">${rims ? `<span class="vv-rimpic is-big"><img alt="" hidden></span>` : ''}<b class="vv-nm"></b><small class="vv-of"></small></div>
        <button type="button" class="vv-arr" data-d="1" aria-label="Next">${ICONS.next}</button>
      </div>`;
    const find = n > 24 ? `<label class="vv-find"><input type="search" placeholder="Search ${n.toLocaleString()} ${esc(data.title.toLowerCase())}…" autocomplete="off"></label>` : '';
    const grid = rims
      ? `<div class="vv-rimg">${opts.map((o, i) => `<button type="button" class="vv-rimc${o.on ? ' is-on' : ''}" data-i="${i}" aria-pressed="${o.on}"${o.disabled ? ' disabled' : ''} title="${esc(o.label)}"><span class="vv-rimpic"><img alt="" loading="lazy" hidden></span><span class="vv-rimn">${esc(o.label)}</span>${o.fac ? '<em>Factory</em>' : ''}${o.lack ? '<em class="is-dim">no 3D</em>' : ''}</button>`).join('')}</div>`
      : swatch
      ? `<div class="vv-balls">${opts.map((o, i) => `<button type="button" class="vv-ball${o.on ? ' is-on' : ''}" data-i="${i}" style="--c:${esc(o.sw || '#444')}" title="${esc(o.label)}" aria-label="${esc(o.label)}" aria-pressed="${o.on}"></button>`).join('')}</div>`
      : `<div class="vv-opts${n > 10 ? ' is-long' : ''}">${opts.map((o, i) => `<button type="button" class="vv-opt${o.on ? ' is-on' : ''}" data-i="${i}" aria-pressed="${o.on}"${o.disabled ? ' disabled' : ''}><span>${esc(o.label)}</span>${o.fac ? '<em>Factory</em>' : ''}${o.lack ? '<em class="is-dim">no 3D</em>' : ''}</button>`).join('')}</div>`;
    // A LIST THAT IS A SCALE (ride height Lower 0.30 … Raise 0.30, camber, spacing, sizes) gets a slider over its numbers:
    // the car moves while it is dragged (studio-preview.js), the pick is made when it is let go
    const unitOf = t => /\b(lower|raise)\s+[\d.]/i.test(t) ? 'm' : /°/.test(t) ? '°' : /\bcm\b/i.test(t) ? 'cm' : /\bmm\b/i.test(t) ? 'mm' : /%/.test(t) ? '%' : '';
    const vals = rims || swatch ? [] : opts.map(o => (/^factory\b/i.test(o.label) ? null : numIn(o.label)));
    let scale = null;
    if (!rims && !swatch) {
      const idx = opts.map((o, i) => i).filter(i => vals[i] != null).sort((a, b) => vals[a] - vals[b] || a - b);
      const units = new Set(idx.map(i => unitOf(opts[i].label)));
      if (idx.length >= 3 && idx.length >= n * 0.5 && units.size === 1) scale = {idx, u: [...units][0]};
    }
    const slide = scale ? `<div class="vv-scale"><input type="range" class="vv-range" min="0" max="${scale.idx.length - 1}" step="1" aria-label="Pick by sliding"><span class="vv-scale-l"><small>${esc(opts[scale.idx[0]].label)}</small><small>${esc(opts[scale.idx[scale.idx.length - 1]].label)}</small></span></div>` : '';
    box.innerHTML = head + slide + find + grid;
    const nm = box.querySelector('.vv-nm'), of = box.querySelector('.vv-of'), big = box.querySelector('.vv-rimpic.is-big img');
    // nothing of the list on the car (its own factory part, which the list doesn't name): said so until one is picked
    let none = !opts.some(o => o.on);
    // what the row says is on, when the list names none of its options as on (a part the list doesn't hold): said so,
    // not "Factory"
    const rowNow = txt(row?.querySelector('.st-row-v'));
    const show = i => {
      nm.textContent = none ? (rowNow && !/^factory$/i.test(rowNow) ? rowNow : 'Factory') : opts[i].label;
      of.textContent = none ? (rowNow && !/^factory$/i.test(rowNow) ? `on now · ${n} to pick from` : `as it came · ${n} to pick from`) : `${i + 1} / ${n}${opts[i].fac ? ' · factory' : ''}`;
      if (big) picOf(big, none ? null : opts[i].attrs.w);
      for (const b of box.querySelectorAll('[data-i].is-on')) { b.classList.remove('is-on'); b.setAttribute('aria-pressed', 'false'); }
      const b = !none && box.querySelector(`[data-i="${i}"]`); if (b) { b.classList.add('is-on'); b.setAttribute('aria-pressed', 'true'); }
    };
    const range = box.querySelector('.vv-scale input');
    const near = i => { const j = scale.idx.indexOf(i); if (j >= 0) return j; return scale.idx.reduce((b, x, jj) => (Math.abs(vals[x]) < Math.abs(vals[scale.idx[b]]) ? jj : b), 0); };
    const paint = j => { if (!range) return; range.value = j; range.style.setProperty('--p', j / Math.max(1, scale.idx.length - 1) * 100 + '%'); };
    const show0 = show;
    const showS = i => { show0(i); if (range) paint(near(none ? -1 : i)); };
    showS(at);
    const go = i => { i = (i + n) % n; at = i; none = false; showS(i); if (!opts[i].on) { pick(opts[i]); } };
    if (range) {
      const kind = kindOf(data.title), k = {m: 1, cm: 0.01, mm: 0.001, '°': Math.PI / 180}[scale.u];
      const onI = opts.findIndex(o => o.on), base = onI >= 0 && vals[onI] != null ? vals[onI] : 0;
      const live = i => ctx.preview?.(kind && k ? {...kind, d: (vals[i] - base) * k} : null);
      range.addEventListener('input', () => { const i = scale.idx[Number(range.value)]; paint(Number(range.value)); nm.textContent = opts[i].label; of.textContent = `${Number(range.value) + 1} / ${scale.idx.length}`; live(i); });
      range.addEventListener('change', () => go(scale.idx[Number(range.value)]));
    }
    box.addEventListener('click', e => {
      const a = e.target.closest('.vv-arr'); if (a) { go(at + Number(a.dataset.d)); return; }
      const b = e.target.closest('[data-i]'); if (b) go(Number(b.dataset.i));
    });
        box.querySelector('.vv-find input')?.addEventListener('input', e => {
      const q = e.target.value.trim().toLowerCase();
      for (const b of box.querySelectorAll('[data-i]')) b.hidden = !!q && !opts[b.dataset.i].label.toLowerCase().includes(q);
    });
    // each rim's picture, drawn from its own 3D file when its card comes into sight (studio-rimpics.js)
    if (rims) {
      const IO = box.ownerDocument.defaultView.IntersectionObserver;
      const io = new IO(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); picOf(e.target.querySelector('img'), opts[e.target.dataset.i].attrs.w); } }, {rootMargin: '200px 0px'});
      for (const c of box.querySelectorAll('.vv-rimc')) io.observe(c);
    }
    // the picked one in sight
    box.querySelector('.vv-rimg .is-on, .vv-opts .is-on, .vv-balls .is-on')?.scrollIntoView?.({block: 'nearest'});
  }
  function picOf(img, w) {
    if (!img) return;
    img.dataset.w = w ?? '';
    if (w == null || w === '') { img.hidden = true; img.parentElement.classList.remove('is-wait'); return; }
    img.parentElement.classList.add('is-wait');
    rimPic(w).then(u => { if (img.dataset.w !== String(w)) return; img.parentElement.classList.remove('is-wait'); img.parentElement.classList.toggle('is-none', !u); if (u) { img.src = u; img.hidden = false; } else img.hidden = true; });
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
    const rims = opts.some(o => o.dataset.cat === RIM_CAT);
    const w = doc.createElement('div');
    w.setAttribute('data-vv', '');
    w.className = 'vv-step is-head' + (rims ? ' vv-rims' : '');
    w.innerHTML = `<button type="button" class="vv-arr" data-d="-1" aria-label="Previous">${ICONS.prev}</button>
      <div class="vv-cap">${rims ? '<span class="vv-rimpic is-big"><img alt="" hidden></span>' : ''}<b class="vv-nm"></b><small class="vv-of"></small></div>
      <button type="button" class="vv-arr" data-d="1" aria-label="Next">${ICONS.next}</button>`;
    ph.append(w);
    const nm = w.querySelector('.vv-nm'), of = w.querySelector('.vv-of');
    const show = i => { nm.textContent = lab(opts[i]); of.textContent = `${i + 1} / ${n}`; if (rims) picOf(w.querySelector('.vv-rimpic img'), opts[i].dataset.w); };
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
    if (rims || m < 3 || m < n * 0.6 || new Set(idx.map(i => vals[i].u)).size !== 1) return;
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
    if (row && !e.target.closest('.st-fav')) {
      const k = row.dataset.vvKey;
      sheetKey = sheetKey === k ? '' : k;
      keep();
      redo();
      return true;
    }
    return false;
  }
  // lay the copy out again as it stands (a fold or a list opened changes nothing in the editor)
  function redo() {
    if (!root) return;
    const sc = root.scrollTop;
    for (const n of root.querySelectorAll('[data-vv]')) n.remove();
    for (const n of doc.querySelectorAll('body > .vv-sheet')) n.remove();
    root.querySelectorAll('.vv-sl').forEach(n => n.classList.remove('vv-sl'));
    enhance(doc, root);
    root.scrollTop = sc;
  }
  return {sync, enhance, intercept, forget: () => lists.clear()};
}
