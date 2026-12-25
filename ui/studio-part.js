// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): ONE PART OPEN IN THE CAR EDITOR.
// The list of parts gives way to a block at the bottom left (ui/studio-menus.css .vc-part): what the part costs in the
// game's shops, its name, its options as square tiles, "2 / 9" and one line that says where it stands. The option that
// is lit is the one on the car: the arrow keys walk along the row and the car follows.
//   - a colour is a big swatch of it (and a long list of colours can be narrowed to one family: reds, blues, ...);
//   - a rim, a bumper, a spoiler is a picture drawn from its own 3D file (studio-rimpics.js), where there is one;
//   - a list that is a scale (ride height, sizes, angles) has a slider over its numbers, and the car moves while it is
//     dragged (studio-preview.js).
// The options are the editor's own (studio-dock.js listOf), and a pick is a press on one of the editor's own buttons
// (ctx.pick): this file writes nothing.
import {rimPic, partPic, settle} from './studio-rimpics.js';
import {kindOf} from './studio-preview.js';

const RIM_CAT = '1606258253';      // the game's rim list (app.js: the rim models, rim_<word>.glb)
const WALK = 420;                  // the arrow keys: how long the row has to rest on an option before it goes on the car
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const money = n => '$' + Math.round(n).toLocaleString('en-US');

// a number in an option's words: "Lower 0.05" -> -0.05, "Raise 0.10 (Air suspension)" -> 0.1, "Camber -4.5°" -> -4.5
export const numIn = t => {
  t = String(t || '').replace(/\u2212/g, '-');
  const lr = /\b(lower|raise)\s+([\d.]+)/i.exec(t);
  if (lr) return (/^l/i.test(lr[1]) ? -1 : 1) * Number(lr[2]);
  const m = /([+-]?\d+(?:\.\d+)?)/.exec(t.replace(/^[^:]*:\s*/, ''));
  return m ? Number(m[1]) : null;
};
const unitOf = t => /\b(lower|raise)\s+[\d.]/i.test(t) ? 'm' : /°/.test(t) ? '°' : /\bcm\b/i.test(t) ? 'cm' : /\bmm\b/i.test(t) ? 'mm' : /%/.test(t) ? '%' : '';
// a list that is a scale: at least half of its options are numbers of one unit -> {idx: the options in order, u: the unit}
export function scaleOf(opts) {
  const vals = opts.map(o => (/^factory\b/i.test(o.label) ? null : numIn(o.label)));
  const idx = opts.map((o, i) => i).filter(i => vals[i] != null).sort((a, b) => vals[a] - vals[b] || a - b);
  const units = new Set(idx.map(i => unitOf(opts[i].label)));
  return idx.length >= 3 && idx.length >= opts.length * 0.5 && units.size === 1 && (units.has('') ? idx.length >= opts.length - 1 : true) ? {idx, vals, u: [...units][0]} : null;
}
// the family a colour belongs to, by its hue: what a list of two hundred paints is narrowed down with
export const FAMILIES = ['Black', 'Grey', 'White', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink', 'Brown'];
export function familyOf(hex) {
  const h = String(hex || '').replace('#', ''), n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h.slice(0, 6), 16);
  if (!Number.isFinite(n)) return '';
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (hi < 0.13) return 'Black';
  if (s < 0.14 || d < 0.045) return l > 0.8 ? 'White' : l < 0.13 ? 'Black' : 'Grey';
  let a = hi === r ? (g - b) / d % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  a = (a * 60 + 360) % 360;
  if (a >= 12 && a < 48 && (l < 0.36 || s < 0.42)) return 'Brown';
  if (a < 12 || a >= 345) return 'Red';
  if (a < 42) return 'Orange';
  if (a < 68) return 'Yellow';
  if (a < 165) return 'Green';
  if (a < 255) return 'Blue';
  if (a < 290) return 'Purple';
  return 'Pink';
}
// what a finish is made of, by its name: its tile shows a ball of it (ui/studio-menus.css .is-mat). '' where the name doesn't say
const MATS = [['carbon', /carbon|fib(re|er)\b|kevlar/i], ['gold', /\b(gold|brass|bronze|copper)\b/i], ['chrome', /chrome|mirror|polished/i], ['brushed', /brushed|steel|alumini?um|titanium/i], ['shift', /\bflip\b|shift|holograph|chameleon|iridescent/i],
  ['pearl', /pearl/i], ['flake', /flake|glitter|metallic|metal\b/i], ['matte', /matte|\braw\b|primer|plastic|rubber/i], ['satin', /satin|smooth/i], ['gloss', /gloss|paint|solid|lacquer/i]];
export const matOf = t => { const m = MATS.find(([, re]) => re.test(t))?.[0] || ''; return m && m !== 'matte' && /matte|satin/i.test(t) && m !== 'satin' ? m + ' m-dull' : m; };
// what an option does to the car's numbers, as the editor's own list says it: "This car: torque 535 → 575 Nm, brake force 0.34 → 0.36"
export function effectsIn(t) {
  const m = /This car:\s*([^·]*)/i.exec(String(t || ''));
  if (!m) return [];
  return m[1].split(/,\s*/).map(x => /^\s*(.+?)\s+(-?[\d.]+)\s*(\S*?)\s*→\s*(-?[\d.]+)\s*(\S*)\s*$/.exec(x)).filter(Boolean)
    .map(x => ({what: x[1][0].toUpperCase() + x[1].slice(1), from: Number(x[2]), to: Number(x[4]), u: x[5] || x[3] || ''}));
}

// which view shows a part, from its tab, its section and its name (studio-next.js viewOf). '': the camera stays where it is
export function shotOf({tab = '', cat = '', section = '', title = ''} = {}) {
  const t = (section + ' ' + title).toLowerCase(), rear = /\b(rear|back)\b/.test(t);
  if (cat === 'interior' || /\b(seats?|steering wheel|dash|dashboard|shifter|gear knob|roll cage|gauges?|pedals?|upholstery|interior|cabin)\b/.test(t)) return 'inside';
  if (/ride height|suspension/.test(t)) return 'side';
  if (tab === 'wheels' || /\b(rims?|wheels?|tyres?|tires?|brakes?|calipers?|spacers?|camber)\b/.test(t)) return rear ? 'wheel-rear' : 'wheel-front';
  if (tab === 'paint') return '';
  if (cat === 'plate' || /\b(plates?|exhausts?|mufflers?|tail|trunk|boot|spoilers?|wings?|diffuser|tailgate|truck ?bed|tow)\b/.test(t) || rear) return 'part-rear';
  if (/\b(engine|filter|strut|intake|supercharger|turbo|bay)\b/.test(t)) return 'part-engine';
  if (/\b(roof|sunroof|rack|antenna|aerial|light ?bar|roll ?bar|snorkel)\b/.test(t)) return 'part-roof';
  if (/\b(skirts?|side|sills?|steps?|running|neons?|underglow)\b/.test(t)) return 'part-sill';
  if (/\b(doors?|mirrors?|windows?|glass|fenders?|arch(es)?|flares?|decals?|stickers?)\b/.test(t)) return 'part-side';
  if (/\b(front|hood|bonnet|grille|grill|bumpers?|splitter|head ?lights?|headlamps?|lamps?|bulbs?|fog|bull ?bar|winch|canards?|badges?|ornament)\b/.test(t)) return 'part-front';
  return '';
}

export function initPart(ctx) {
  // ctx: $, pick(option) presses the editor's own button, price(attrs) the shop price (a number, or undefined), preview(q)
  // moves the car while a slider is dragged, look(part) turns the camera to it, effect(list) the card shows what an
  // option does, closed() after the block went away, pic(attrs, shot) the 3D files of an option (null: none), exp() whether
  // the editor's Experimental switch is on, flip() turns it
  const box = ctx.$('vc-part');
  box.tabIndex = -1;
  let cur = null, at = 0, walkT = 0, sent = -1, owed = -1;      // owed: the option waiting for the Experimental switch
  const doc = document;
  const say = t => { const e = box.querySelector('.vc-p-foot span'); if (e) { e.textContent = t.text; e.classList.toggle('is-new', !!t.fresh); } const x = box.querySelector('.vc-p-exp'); if (x) x.hidden = !t.lock; };
  const locked = () => ctx.exp?.() === false;

  function status(i) {
    const o = cur.data.opts[i], on = cur.none ? -1 : cur.data.opts.findIndex(x => x.on);
    if (sent >= 0 && sent !== on) return {text: i === sent ? 'Going on the car…' : '', fresh: true};
    if (cur.data.only) return {text: 'Shown here only, not written to the save'};
    if (o?.lack && i === on) return {text: 'On the car. There is no 3D model of it, so it looks the same here', fresh: cur.changed};
    if (i === on) return cur.changed ? {text: 'On the car, not saved yet', fresh: true} : {text: o?.fac ? 'On the car, from the factory' : 'On the car'};
    if (cur.none && i < 0) return {text: cur.now && !/^(factory|not set)$/i.test(cur.now) ? 'On the car' : 'As the car came'};
    if (o?.disabled) return locked() ? {text: 'Needs Experimental on', lock: true} : {text: 'Not for this car'};
    if (o?.lack) return {text: 'No 3D model of it here, but it is saved like any other'};
    return {text: o?.fac ? 'The factory part' : o?.sub || ''};
  }
  // the words over the tiles for option i (-1: what is on now, where the list has no name for it)
  function words(i) {
    const o = i >= 0 ? cur.data.opts[i] : null, n = cur.data.opts.length;
    const cash = o ? ctx.price?.(o.attrs) : undefined;
    const c = box.querySelector('.vc-p-cash'), chip = box.querySelector('.vc-p-k em');
    c.textContent = cash === undefined ? '' : cash === 0 ? 'Free' : money(cash);
    c.title = cash === undefined ? '' : 'What it costs in the game’s mod shop';
    chip.textContent = o?.fac ? 'Factory' : o?.lack ? 'No 3D' : ''; chip.hidden = !chip.textContent;
    box.querySelector('.vc-p-name').textContent = o ? o.label : cur.now || 'Factory';
    box.querySelector('.vc-p-foot b').textContent = o ? `${i + 1} / ${n}` : `${n}`;
    say(status(i));
    ctx.effect?.(o ? effectsIn(o.sub) : []);
  }
  function light(i, scroll) {
    for (const t of box.querySelectorAll('.vc-tile[aria-selected="true"]')) { t.setAttribute('aria-selected', 'false'); t.classList.remove('is-on'); t.tabIndex = -1; }
    const t = box.querySelector(`.vc-tile[data-i="${i}"]`);
    if (t) {
      t.setAttribute('aria-selected', 'true'); t.classList.add('is-on'); t.tabIndex = 0;
      if (scroll) { const s = t.parentElement, w = s.clientWidth, x = t.offsetLeft - s.offsetLeft; if (x < s.scrollLeft + t.offsetWidth || x > s.scrollLeft + w - 2 * t.offsetWidth) s.scrollTo({left: x - w / 2 + t.offsetWidth / 2, behavior: scroll === 'now' ? 'auto' : 'smooth'}); }
    }
    if (cur.scale) knob(i);
    words(i);
  }
  // the corner marks: a tick on the option the save holds, a diamond on one picked and not saved yet
  function marks() {
    const on = cur.data.opts.findIndex(x => x.on);
    for (const m of box.querySelectorAll('.vc-tile > i')) m.remove();
    const t = on >= 0 && box.querySelector(`.vc-tile[data-i="${on}"]`);
    if (t) { const i = doc.createElement('i'); i.className = cur.changed ? 'is-new' : 'is-car'; t.append(i); }
    const r = box.querySelector('.vc-p-reset'); if (r) r.hidden = !(cur.changed && cur.data.reset);
  }
  const near = i => { const j = cur.scale.idx.indexOf(i), v = cur.scale.vals; return j >= 0 ? j : cur.scale.idx.reduce((b, x, jj) => (Math.abs(v[x]) < Math.abs(v[cur.scale.idx[b]]) ? jj : b), 0); };
  function knob(i) { const r = box.querySelector('.vc-range'); if (!r) return; const j = near(i); r.value = j; r.style.setProperty('--p', j / Math.max(1, cur.scale.idx.length - 1) * 100 + '%'); }

  function pick(i) {
    clearTimeout(walkT);
    const o = cur?.data.opts[i];
    if (o?.disabled && locked()) { owed = i; say(status(i)); }
    if (!o || o.disabled || (o.on && sent < 0)) return;
    sent = i;
    say(status(i));
    ctx.pick(o);
  }
  // to option i: lit and named at once; on the car right away, or (walking with the arrow keys) once the row rests on it
  function go(i, walk) {
    const n = cur.data.opts.length, vis = shown();
    if (!vis.length) return;
    i = (i + n) % n;
    at = i; cur.none = false;
    light(i, true);
    if (walk) { clearTimeout(walkT); walkT = setTimeout(() => pick(i), WALK); } else pick(i);
  }
  const shown = () => [...box.querySelectorAll('.vc-tile:not([hidden])')].map(t => Number(t.dataset.i));
  function step(d) {
    if (!cur) return;
    const v = shown().filter(i => !cur.data.opts[i].disabled || locked()); if (!v.length) return;
    const j = v.indexOf(at);
    go(j < 0 ? v[d > 0 ? 0 : v.length - 1] : v[(j + d + v.length) % v.length], true);
    if (box.contains(doc.activeElement) || doc.activeElement === doc.body) box.querySelector('.vc-tile.is-on')?.focus({preventScroll: true});
  }

  function draw() {
    const {data} = cur, opts = data.opts, n = opts.length;
    const swatch = opts.filter(o => o.sw).length >= Math.max(4, n * 0.6), rims = opts.some(o => o.attrs.cat === RIM_CAT) || /^rims?\b/i.test(cur.title);
    cur.scale = rims || swatch ? null : scaleOf(opts); cur.rims = rims;
    const shot = shotOf(cur), pics = !swatch && !cur.scale && (rims || opts.some(o => ctx.pic?.(o.attrs, shot)));
    const mats = !swatch && !cur.scale && !pics && opts.filter(o => matOf(o.label)).length >= Math.max(2, n * 0.5);
    const fam = swatch && n > 24 ? FAMILIES.filter(f => opts.some(o => o.sw && familyOf(o.sw) === f)) : [];
    const big = o => cur.scale && numIn(o.label) != null && !/^factory\b/i.test(o.label);
    const short = o => (big(o) ? (() => { const v = numIn(o.label), u = cur.scale.u; return (v > 0 && /\braise\b|\+/i.test(o.label) ? '+' : '') + (u === 'm' ? Math.round(v * 100) : v) + (u === '°' || u === '%' ? u : ''); })() : o.label);
    const rows = swatch && n > 60 ? 3 : (rims && n > 40) || (swatch && n > (matchMedia('(max-width: 760px)').matches ? 5 : 24)) ? 2 : 1;
    box.innerHTML = `<p class="vc-p-what"><button type="button" class="vc-p-back"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 5-7 7 7 7"/></svg><span>${esc(cur.group || 'Parts')}</span></button><b>${esc(cur.title)}</b></p>
      <p class="vc-p-k"><b class="vc-p-cash"></b><em hidden></em></p>
      <h2 class="vc-p-name" aria-live="polite"></h2>
      ${cur.scale ? `<div class="vc-scale"><input type="range" class="vc-range" min="0" max="${cur.scale.idx.length - 1}" step="1" aria-label="${esc(cur.title)}"><span class="vc-scale-l"><span>${esc(opts[cur.scale.idx[0]].label)}</span><span>${esc(opts[cur.scale.idx.at(-1)].label)}</span></span></div>` : ''}
      ${n ? `<div class="vc-strip${rows > 1 ? ' is-rows' : ''}${swatch ? ' is-sws' : ''}" role="listbox" aria-label="${esc(cur.title)}" aria-orientation="horizontal">${opts.map((o, i) => `<button type="button" class="vc-tile${o.sw ? ' is-sw' : pics ? ' is-pic' : mats && matOf(o.label) ? ' is-mat m-' + matOf(o.label) : ''}${big(o) ? ' is-big' : ''}" role="option" data-i="${i}" tabindex="-1" aria-selected="false" title="${esc(o.label)}"${o.disabled ? locked() ? ' aria-disabled="true"' : ' disabled' : ''}${o.sw ? ` data-fam="${familyOf(o.sw)}"` : ''}>${pics ? '<img alt="" hidden>' : ''}<span>${esc(short(o))}</span></button>`).join('')}</div>` : '<p class="vc-p-none">Nothing to pick here on this car.</p>'}
      ${fam.length > 2 ? `<div class="vc-fams" role="group" aria-label="Colour family"><button type="button" class="vc-fam" data-fam="" aria-pressed="true"><span>All</span></button>${fam.map(f => `<button type="button" class="vc-fam" data-fam="${f}" aria-pressed="false"><span>${f}</span></button>`).join('')}</div>` : ''}
      <div class="vc-p-foot"><b></b><span></span><button type="button" class="vc-b vc-p-exp" hidden title="Changing parts is experimental: not tested on a console yet. Keep a backup of the save">Switch it on</button>${data.reset ? '<button type="button" class="vc-b vc-p-reset" hidden title="Back to what the save holds">Undo this part</button>' : ''}${n > 14 && !cur.scale ? `<label class="vc-p-find"><input type="search" placeholder="Search ${n.toLocaleString('en-US')}" aria-label="Search ${esc(cur.title)}" autocomplete="off"></label>` : ''}</div>`;
    const strip = box.querySelector('.vc-strip');
    if (strip) {
      strip.style.setProperty('--rows', rows);
      for (const t of strip.children) { const sw = opts[t.dataset.i].sw; if (sw) t.style.setProperty('--c', sw); }
      // a mouse wheel moves the row sideways, as a finger does
      strip.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { strip.scrollLeft += e.deltaY; e.preventDefault(); } }, {passive: false});
    }
    // each option's picture when its tile comes into sight (the first new one after the camera has got there)
    if (pics && strip) {
      settle(700);
      const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); picture(e.target, opts[e.target.dataset.i], rims, shot); } }, {root: strip, rootMargin: '0px 400px'});
      for (const t of strip.children) io.observe(t);
    }
    const range = box.querySelector('.vc-range');
    if (range) {
      const {idx, vals, u} = cur.scale, kind = kindOf(cur.title), k = {m: 1, cm: 0.01, mm: 0.001, '°': Math.PI / 180}[u];
      const hold = on => doc.body.classList.toggle('vc-hold', on);
      range.addEventListener('pointerdown', () => hold(true));
      for (const ev of ['pointerup', 'pointercancel', 'blur']) range.addEventListener(ev, () => hold(false));
      range.addEventListener('input', () => {
        const i = idx[Number(range.value)], onI = opts.findIndex(o => o.on), base = onI >= 0 && vals[onI] != null ? vals[onI] : 0;
        at = i; cur.none = false; light(i, true);
        ctx.preview?.(kind && k ? {...kind, d: (vals[i] - base) * k} : null);
      });
      range.addEventListener('change', () => { hold(false); pick(idx[Number(range.value)]); });
    }
    box.querySelector('.vc-p-find input')?.addEventListener('input', e => narrow(e.target.value, null));
  }
  let word = '', family = '';
  function narrow(q, fam) {
    if (q != null) word = q.trim().toLowerCase();
    if (fam != null) family = fam;
    let n = 0;
    for (const t of box.querySelectorAll('.vc-tile')) { const o = cur.data.opts[t.dataset.i]; t.hidden = !((!word || o.label.toLowerCase().includes(word)) && (!family || t.dataset.fam === family)); if (!t.hidden) n++; }
    for (const b of box.querySelectorAll('.vc-fam')) b.setAttribute('aria-pressed', String(b.dataset.fam === family));
    box.querySelector('.vc-strip').scrollLeft = 0;
    if (!n) say({text: 'Nothing by that name'}); else say(status(at));
  }
  // a rim of the high-quality files, else the option's own 3D files; none: the tile keeps its name
  async function picture(tile, o, rims, shot) {
    const img = tile.querySelector('img'), w = rims && o.attrs.w ? o.attrs.w : null, want = ctx.pic?.(o.attrs, shot);
    if (!img || (w == null && !want)) return;
    tile.classList.add('is-wait');
    const u = (w != null && await rimPic(w)) || (want && await partPic(want)) || null;
    tile.classList.remove('is-wait');
    if (u) { img.src = u; img.hidden = false; tile.classList.add('has-pic'); }
  }

  box.addEventListener('click', e => {
    if (e.target.closest('.vc-p-back')) { close(); return; }
    const f = e.target.closest('.vc-fam'); if (f) { narrow(null, f.dataset.fam); return; }
    if (e.target.closest('.vc-p-exp')) { owed = at; say({text: 'Going on the car…', fresh: true}); ctx.flip?.(); return; }
    if (e.target.closest('.vc-p-reset')) { const r = cur.data.reset; sent = -1; ctx.pick(r); return; }
    const t = e.target.closest('.vc-tile'); if (t) go(Number(t.dataset.i));
  });

  // part: {key, title, group, now: what the list says is on, changed, data: {opts, reset}}
  function open(part) {
    cur = {...part}; sent = -1; owed = -1; word = ''; family = '';
    draw();
    const on = part.data.opts.findIndex(o => o.on);
    cur.none = on < 0; at = Math.max(0, on);
    box.hidden = false;
    doc.body.classList.add('vc-open');
    light(cur.none ? -1 : at, 'now'); marks();
    ctx.look?.(part);
    (box.querySelector('.vc-tile.is-on') || box).focus({preventScroll: true});      // none of them is on: no tile is marked
  }
  // the editor has answered: which option is on now. The row keeps its place
  function update(part) {
    if (!cur || part.key !== cur.key) return;
    const same = part.data.opts.length === cur.data.opts.length && part.data.opts.every((o, i) => o.label === cur.data.opts[i].label);
    const was = cur.data.opts.some(o => o.disabled) && !part.data.opts.some(o => o.disabled);
    Object.assign(cur, {now: part.now, changed: part.changed, data: part.data});
    if (!same) { open(cur); return; }
    // the Experimental switch has just been turned on: the option that waited for it goes on the car
    if (was) { for (const t of box.querySelectorAll('.vc-tile[aria-disabled]')) t.removeAttribute('aria-disabled'); if (owed >= 0) { const i = owed; owed = -1; at = i; pick(i); return; } }
    const on = part.data.opts.findIndex(o => o.on);
    if (sent >= 0 && on !== sent && part.busy) return;             // still being fitted
    const walked = sent >= 0 && at !== sent;                          // the player has walked on since
    sent = -1; cur.none = on < 0;
    if (!walked) { at = Math.max(0, on); light(on, false); } else words(at);
    marks();
  }
  function close() {
    if (!cur) return false;
    clearTimeout(walkT);
    const was = cur; cur = null; sent = -1;
    box.hidden = true; box.replaceChildren();
    doc.body.classList.remove('vc-open', 'vc-hold');
    ctx.preview?.(null); ctx.effect?.([]);
    ctx.closed?.(was);
    return true;
  }
  return {open, update, close, step, get key() { return cur?.key || ''; }, get busy() { return sent >= 0; }, find: () => { const i = box.querySelector('.vc-p-find input'); i?.focus(); return !!i; }};
}
