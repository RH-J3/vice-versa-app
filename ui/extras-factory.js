/* EXTRAS (Vice Versa): "Factory parts" - the parts the game itself puts on a car in its factory builds, many of which no
   shop sells (offroad or lowrider tyres on a muscle car, another caliper, centre caps, sun strip, fenders, seats...).
   Swap one part for another, put a whole factory build on in one tap, or set how worn each part looks. Data: ui/extras-factory.json
   (extras-tools/gen_factory.py). A pick goes through the Garage's own part swap (g.mm[key].extrasFactory = {put, drop}):
   one word in for the word the car holds in that slot, nothing else. EXPERIMENTAL, NOT TESTED ON A CONSOLE. */
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const KEY = 'extrasFactory';
  const R = {file: '', car: '', open: '', ok: false, data: null, loading: false, failed: false};

  function load() {
    if (R.data || R.loading) return;
    R.loading = true;
    fetch('extras-factory.json').then(r => r.ok ? r.json() : Promise.reject(new Error(String(r.status))))
      .then(d => { R.data = d; }, () => { R.failed = true; })
      .finally(() => { R.loading = false; H()?.redraw(); });
  }

  const low = w => String(w || '').toLowerCase();
  const label = sl => { const x = R.data.slots[sl]?.label || ''; return /^Part [0-9a-f]{8}$/.test(x) ? 'Other part' : x; };
  const pname = (w, i) => R.data.names[w] || `Option ${i + 1}`;
  // What a build headline leads with: the parts you see first on a car, then the small ones.
  const LOOK = ['Rims', 'Tyres', 'Livery / wrap', 'Front bumper', 'Rear bumper', 'Spoiler', 'Hood', 'Splitter', 'Skirts', 'Side steps',
    'Exhaust', 'Roof', 'Roof rack', 'Bull bars', 'Grille', 'Left fender', 'Right fender', 'Diffuser', 'Truck bed'];
  const rank = l => { const i = LOOK.indexOf(l); return i < 0 ? LOOK.length : i; };

  // The slots of a car that can be swapped: the record holds one of the slot's words (or the editor's slot names one
  // that isn't locked by a shop row), and there's at least one other factory part for it.
  function slotsOf(v) {
    const car = R.data?.cars[low(v.model)];
    if (!car) return [];
    const words = new Set((v.mods?.words || []).map(low)), out = [];
    for (const [sl, opts] of Object.entries(car.s)) {
      const sg = R.data.slots[sl]?.sg, ed = sg ? v.mods?.slots?.[sg] : null;
      if (ed?.locked) continue;
      const now = opts.find(o => words.has(o[0]))?.[0] || (ed?.part && words.has(low(ed.part)) ? low(ed.part) : '');
      if (!now) continue;
      out.push({sl, now, opts, label: label(sl)});
    }
    return out.sort((a, b) => a.label.localeCompare(b.label));
  }

  // Wear: the game's wear list of each part the record holds one of (restored, then five wear styles).
  const LEVEL = ['Like new', 'Light wear', 'Used', 'Worn', 'Heavily worn', 'Most worn'];
  function wearOf(v) {
    const words = new Set((v.mods?.words || []).map(low)), out = [];
    for (const [sl, x] of Object.entries(R.data?.wear || {})) {
      const now = x.w.find(w => words.has(w));
      if (now) out.push({sl, now, opts: x.w.map(w => [w, [], 0]), label: x.label, wear: true});
    }
    return out;
  }
  const allOf = v => [...slotsOf(v), ...wearOf(v)];

  // The picks kept in the draft: each put word belongs to one of the car's slots.
  function picks(v, list, g) {
    const m = g.mm?.[v.key]?.[KEY], out = {};
    for (const w of m?.put || []) { const s = list.find(x => x.opts.some(o => o[0] === w)); if (s) out[s.sl] = w; }
    return out;
  }
  function write(v, list, p) {
    const h = H(), g = h.gaDraft(R.file);
    g.mm ||= {};
    const m = (g.mm[v.key] ||= {});
    const live = list.filter(s => p[s.sl] && p[s.sl] !== s.now);
    if (live.length) m[KEY] = {put: live.map(s => p[s.sl]), drop: live.map(s => s.now)};
    else delete m[KEY];
    if (!Object.keys(m).length) delete g.mm[v.key];
  }

  // Factory builds: what each one would change on this car (slots it fills with another word), the same build
  // offered once however many build numbers share it.
  function builds(car, list, p) {
    const seen = new Map();
    for (let i = 0; i < car.n; i++) {
      const diff = [];
      for (const s of list) {
        const o = s.opts.find(x => x[1].includes(i));
        if (o && o[0] !== (p[s.sl] || s.now)) diff.push([s, o[0]]);
      }
      const id = diff.map(([s, w]) => s.sl + w).sort().join();
      if (!diff.length || seen.has(id)) continue;
      diff.sort((a, b) => rank(a[0].label) - rank(b[0].label));
      seen.set(id, {i, diff});
    }
    return [...seen.values()].sort((a, b) => a.diff.length - b.diff.length).slice(0, 12);
  }

  function html(s) {
    const h = H(), esc = h.esc;
    R.file = s.file; R.studio = false;
    const head = (body, extra = '') => `<section class="panel rx-card vv-fac"><div class="rx-h"><h3>Factory parts</h3><span class="risk caution">${h.sign('caution')}Test: not tried on Xbox yet</span></div>
      <p class="detail">The parts the game itself fits to each car in its factory builds, many of which no shop sells: other tyres, calipers, centre caps, fenders, seats and more. Swap one, or put a whole factory build on in one tap.</p>${extra}${body}</section>`;
    const G = h.S.garage[s.file];
    if (!G) {
      h.api('/api/garage?file=' + encodeURIComponent(s.file)).then(r => { h.S.garage[s.file] = r; h.redraw(); }, e => { h.S.garage[s.file] = {failed: e.code || 'request_failed'}; h.redraw(); });
      return head('<p class="detail">Reading your garage…</p>');
    }
    if (G.failed) return head(`<p class="detail">Couldn’t read the garage (${esc(G.failed)}).</p>`);
    if (R.failed) return head('<p class="detail">The factory parts list didn’t load. Reload the page to try again.</p>');
    if (!R.data) { load(); return head('<p class="detail">Loading the factory parts list…</p>'); }
    const cars = (G.vehicles || []).filter(v => v.key && v.where === 'garage' && v.record && v.modEdit).map(v => ({v, list: allOf(v)})).filter(x => x.list.length);
    if (!cars.length) return head('<p class="detail">No car parked in a garage here has factory parts to swap. Park the car in one of your garages, save in the game, and get the save again.</p>');
    const pick = cars.find(x => x.v.key === R.car) || cars[0];
    R.car = pick.v.key;
    return head(body(s.file, pick, cars, false),
      `<div class="callout danger"><strong>Use a spare manual save and back it up first.</strong> These parts go on by their codes, one for one. If the car looks wrong or won’t load, load your backup.</div>
      <label class="toggle"><input type="checkbox" data-vfa-ok ${R.ok ? 'checked' : ''}><span class="track" aria-hidden="true"></span> I have a backup of this save</label>`);
  }

  // In Vice Studio the switch is the Garage's own Experimental one (the studio's own edits need it too).
  const expOn = () => { try { return localStorage.getItem('sg-garage-experimental') === '1' || !!H().S.ga?.exp; } catch { return !!H().S.ga?.exp; } };
  const gate = () => (R.studio ? expOn() : R.ok);

  // One car's builds, part tiles, open sheet and wear sliders: the Extras card and Vice Studio's Factory tab.
  function body(file, pick, cars, studio) {
    const h = H(), esc = h.esc, g = h.gaDraft(file), ok = gate(), dis = ok ? '' : 'disabled';
    const {v, list} = pick, car = R.data.cars[low(v.model)] || {n: 0, s: {}}, p = picks(v, list, g);
    const parts = list.filter(x => !x.wear), wear = list.filter(x => x.wear);
    const nameOf = x => x.v.standoutName || x.v.label || R.data.cars[low(x.v.model)]?.name || x.v.model;
    const chips = studio ? '' : `<div class="row rx-subs vv-fac-cars" role="group" aria-label="Car">${cars.map(x => { const n = Object.keys(picks(x.v, x.list, g)).length;
      return `<button type="button" class="chip-btn" data-vfa="car" data-k="${esc(x.v.key)}" aria-pressed="${x === pick}">${esc(nameOf(x))}${n ? ` <span class="vv-fac-n" data-no-i18n>${n}</span>` : ''}</button>`; }).join('')}</div>`;
    const bl = builds(car, parts, p);
    const bcards = bl.map(b => `<button type="button" class="vv-fac-build" data-vfa="build" data-i="${b.i}" ${dis}>
        <b>Factory build ${b.i + 1}</b><span>${esc(b.diff.slice(0, 2).map(([sl, w]) => `${sl.label}: ${pname(w, 0)}`).join(' · '))}${b.diff.length > 2 ? ` +${b.diff.length - 2}` : ''}</span>
        <em>${b.diff.length} change${b.diff.length === 1 ? '' : 's'}</em></button>`).join('');
    const tiles = parts.map(x => { const w = p[x.sl] || x.now, i = x.opts.findIndex(o => o[0] === w);
      return `<button type="button" class="vv-fac-tile${R.open === x.sl ? ' open' : ''}${p[x.sl] ? ' picked' : ''}" data-vfa="open" data-sl="${x.sl}" aria-expanded="${R.open === x.sl}">
        <small>${esc(x.label)}</small><b>${esc(i >= 0 ? pname(w, i) : 'Your shop part')}</b><span>${x.opts.length} factory options</span></button>`; }).join('');
    const open = parts.find(x => x.sl === R.open);
    const sheet = open ? `<div class="vv-fac-sheet" role="group" aria-label="${esc(open.label)}"><div class="vv-fac-sh"><b>${esc(open.label)}</b><button type="button" class="chip-btn" data-vfa="close">Done</button></div>
      <div class="vv-fac-opts">${open.opts.map((o, i) => { const on = (p[open.sl] || open.now) === o[0];
        return `<button type="button" class="vv-fac-opt" data-vfa="pick" data-sl="${open.sl}" data-w="${o[0]}" aria-pressed="${on}" ${dis}>
          <b>${esc(pname(o[0], i))}</b><span>${o[0] === open.now ? '<i class="vv-tag now">On your car</i>' : ''}<i class="vv-tag">${o[1].length === car.n ? 'Every build' : `${o[1].length} of ${car.n} builds`}</i>${/^Damaged /.test(R.data.names[o[0]] || '') ? '<i class="vv-tag">Worn look</i>' : ''}${o[2] ? '<i class="vv-tag">Also in shops</i>' : '<i class="vv-tag rare">Factory only</i>'}</span></button>`; }).join('')}</div></div>` : '';
    const n = Object.keys(p).length;
    const off = ok ? '' : studio ? `<div class="vv-fac-gate"><span>Turn on Experimental to pick factory parts. They’re untested on a console.</span><button type="button" class="vv-fac-go" data-vfa="exp">Turn on</button></div>` : '';
    return `${chips}${off}
      ${bl.length ? `<h4>One-tap factory builds</h4><div class="vv-fac-builds">${bcards}</div>` : ''}
      ${parts.length ? `<h4>Parts <span class="detail">${parts.length} you can swap</span></h4>
      <div class="vv-fac-tiles">${tiles}</div>${sheet}` : ''}
      ${wear.length ? `<h4>Wear and tear <span class="detail">the game’s own wear looks</span></h4>
      <div class="row rx-subs vv-fac-wl" role="group" aria-label="Wear on every part"><button type="button" class="chip-btn" data-vfa="wearall" data-l="0" ${dis}>Like new everywhere</button><button type="button" class="chip-btn" data-vfa="wearall" data-l="3" ${dis}>Well used look</button><button type="button" class="chip-btn" data-vfa="wearall" data-l="5" ${dis}>Barn find</button></div>
      <div class="vv-fac-wear">${wear.map(x => { const i = x.opts.findIndex(o => o[0] === (p[x.sl] || x.now)), was = x.opts.findIndex(o => o[0] === x.now);
        return `<label class="vv-fac-wr${p[x.sl] ? ' picked' : ''}"><span><b>${esc(x.label)}</b><em>${esc(LEVEL[i] || '')}${p[x.sl] ? ` <small>(was ${esc(LEVEL[was])})</small>` : ''}</em></span>
          <input type="range" min="0" max="${x.opts.length - 1}" step="1" value="${i}" data-vfa-wear="${x.sl}" aria-label="${esc(x.label)} wear" ${dis}></label>`; }).join('')}</div>` : ''}
      <div class="vv-fac-foot"><span>${n ? `${n} part${n === 1 ? '' : 's'} picked on this car. ${studio ? 'They go in with your other edits when you save.' : 'Press Save edits to this save when you’re ready.'}` : 'Nothing picked on this car yet.'}</span>${n ? '<button type="button" class="btn small" data-vfa="undo">Put this car back</button>' : ''}</div>`;
  }

  // Vice Studio's Factory tab: the car the Car Editor Studio has open (S.ga.ge.sel = 'v:<record key>').
  function studio() {
    const h = H(); if (!h) return '';
    const file = h.S.slot, key = String(h.S.ga?.ge?.sel || '').replace(/^v:/, ''), G = h.S.garage?.[file];
    R.studio = true; R.file = file;
    if (!R.data) { load(); return '<p class="vv-fac-msg">Loading the factory parts list…</p>'; }
    const v = (G?.vehicles || []).find(x => x.key === key);
    if (!v || !v.modEdit) return '<p class="vv-fac-msg">Factory parts work on cars from your garage that the editor can write. Pick one of your parked cars.</p>';
    const list = allOf(v);
    if (!list.length) return '<p class="vv-fac-msg">This car has no factory parts or wear looks to swap.</p>';
    if (R.car !== key) { R.car = key; R.open = ''; }
    return body(file, {v, list}, [], true);
  }

  function act(b) {
    const h = H(), G = h.S.garage[R.file], a = b.dataset.vfa;
    if (a === 'car') { R.car = b.dataset.k; R.open = ''; h.redraw(); return; }
    if (a === 'close') { R.open = ''; h.redraw(); return; }
    if (a === 'open') { R.open = R.open === b.dataset.sl ? '' : b.dataset.sl; h.redraw(); return; }
    const v = (G?.vehicles || []).find(x => x.key === R.car);
    if (!v || !R.data) return;
    const list = allOf(v), g = h.gaDraft(R.file), p = picks(v, list, g);
    if (a === 'undo') { write(v, list, {}); h.toast('This car is back to what the save holds.', 'ok'); h.redraw(); return; }
    if (a === 'exp') { const sw = document.querySelector('input#ga-exp, input[data-ga-exp]'); if (sw && !sw.checked) sw.click(); h.redraw(); return; }
    if (!gate()) return;
    if (a === 'pick') { const s = list.find(x => x.sl === b.dataset.sl); if (!s) return;
      if (b.dataset.w === s.now) delete p[s.sl]; else p[s.sl] = b.dataset.w;
      write(v, list, p); h.redraw(); return; }
    if (a === 'wearall') { const l = Number(b.dataset.l);
      for (const x of list.filter(y => y.wear)) { const w = x.opts[Math.min(l, x.opts.length - 1)][0]; if (w === x.now) delete p[x.sl]; else p[x.sl] = w; }
      write(v, list, p); h.redraw(); return; }
    if (a === 'build') { const i = Number(b.dataset.i), car = R.data.cars[low(v.model)];
      const bl = builds(car, list.filter(x => !x.wear), p).find(x => x.i === i); if (!bl) return;
      for (const [s, w] of bl.diff) { if (w === s.now) delete p[s.sl]; else p[s.sl] = w; }
      write(v, list, p);
      h.toast(`Factory build ${i + 1}: ${bl.diff.length} part${bl.diff.length === 1 ? '' : 's'} picked. Press Save edits to this save when you’re ready.`, 'ok'); h.redraw(); }
  }

  document.addEventListener('click', e => { const b = e.target.closest('[data-vfa]'); if (b && H() && !b.disabled) act(b); });
  document.addEventListener('change', e => {
    if (!H()) return;
    if (e.target.matches?.('[data-vfa-ok]')) { R.ok = e.target.checked; H().redraw(); return; }
    const sl = e.target.dataset?.vfaWear;
    if (sl && gate()) { const v = (H().S.garage[R.file]?.vehicles || []).find(x => x.key === R.car); if (!v) return;
      const list = allOf(v), x = list.find(y => y.sl === sl), p = picks(v, list, H().gaDraft(R.file)); if (!x) return;
      const w = x.opts[Number(e.target.value)]?.[0]; if (!w) return;
      if (w === x.now) delete p[sl]; else p[sl] = w;
      write(v, list, p); H().redraw(); }
  });
  // the slider's words while dragging, before the pick is made on release
  document.addEventListener('input', e => { const sl = e.target.dataset?.vfaWear; if (!sl) return;
    const em = e.target.closest('label')?.querySelector('em'); if (em) em.textContent = LEVEL[Number(e.target.value)] || ''; });
  // Vice Studio calls these from its own page: the tab's html, a press ({vfa, ...data}) and a wear slider's value.
  const press = d => { R.studio = true; act({dataset: d, disabled: false}); };
  function wear(sl, value) { R.studio = true; const v = (H().S.garage[R.file]?.vehicles || []).find(x => x.key === R.car); if (!v || !gate()) return;
    const list = allOf(v), x = list.find(y => y.sl === sl), p = picks(v, list, H().gaDraft(R.file)); if (!x) return;
    const w = x.opts[Number(value)]?.[0]; if (!w) return;
    if (w === x.now) delete p[sl]; else p[sl] = w;
    write(v, list, p); H().redraw(); }
  globalThis.SGExtrasFactory = {html, studio, press, wear, LEVEL, slotsOf, wearOf, builds, _R: R};
})();
