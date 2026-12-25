/* EXTRAS (Vice Versa): shop prices on car parts and a car facts card in Car Editor Studio.

   Data: ui/extras-carfacts.json (extras-tools/gen_carfacts.py), numbers decoded from the game files by LeonidaPedia
   (leonidapedia.wiki/downloads/game-data, build 1.0.2.1). Shown only: nothing here writes the save.

   - Every part in a list gets its shop price, or "Not in the shop list" when the game's shop catalogue has no price.
   - The Car section gets a card: what the build costs in the shop, what your changes would cost, and the car's
     facts (gearbox top speed, power, weight, drive, toughness, the game's own rating meters), plus a side by side
     compare with any other car.
   Hook: stEditor calls SGExtrasCar.seen(s, car, info) (one line in app.js, marked EXTRAS). */
(() => {
  'use strict';
  const D = {d: null, state: 'idle', car: null, cmp: ''};
  const nf = new Intl.NumberFormat('en-US');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const money = n => '$' + nf.format(Math.round(n));

  const waiting = [];
  function load(then) {
    if (then) { if (D.state === 'ok' || D.state === 'none') then(); else waiting.push(then); }
    if (D.state !== 'idle') return;
    D.state = 'wait';
    fetch('extras-carfacts.json').then(r => (r.ok ? r.json() : null)).then(j => {
      D.d = j && j.format === 'vice-versa-carfacts/1' ? j : null;
      D.state = D.d ? 'ok' : 'none';
      paint();
      waiting.splice(0).forEach(f => f());
    }).catch(() => { D.state = 'none'; waiting.splice(0).forEach(f => f()); });
  }
  const price = p => (D.d && p ? D.d.prices[String(p).toLowerCase()] : undefined);

  // the build's cost: every slot's part now, and the slots this editor changed
  function cost(c) {
    let all = 0, mine = 0, unk = 0, n = 0;
    for (const sl of c.slots) {
      if (!sl.cur) continue;
      const v = price(sl.cur);
      if (v === undefined) { if (sl.changed) unk++; continue; }
      all += v;
      if (sl.changed) { mine += v; n++; }
    }
    return {all, mine, unk, n};
  }

  const ROWS = [
    ['Top speed (gearbox)', f => (f.kmh ? `${nf.format(Math.round(f.mph))} mph · ${nf.format(Math.round(f.kmh))} km/h` : ''), f => f.kmh],
    ['Power', f => (f.hp ? `${nf.format(f.hp)} hp` : ''), f => f.hp],
    ['Weight', f => (f.kg ? `${nf.format(Math.round(f.kg))} kg` : ''), f => (f.kg ? -f.kg : undefined)],
    ['Power to weight', f => (f.hp && f.kg ? `${(f.hp / f.kg * 1000).toFixed(0)} hp per tonne` : ''), f => (f.hp && f.kg ? f.hp / f.kg : undefined)],
    ['Drive', f => [f.drive, f.ev ? 'electric' : '', f.gears ? `${f.gears} gears` : ''].filter(Boolean).join(' · '), null],
    ['Brakes', f => (f.brake != null ? f.brake.toFixed(2) : ''), f => f.brake],
    ['Bullet damage taken', f => (f.gun != null ? `× ${f.gun}` : ''), f => (f.gun != null ? -f.gun : undefined)],
    ['Crash damage taken', f => (f.crash != null ? `× ${f.crash}` : ''), f => (f.crash != null ? -f.crash : undefined)],
    ['Fuel tank', f => (f.tank ? `${f.tank} L` : ''), f => f.tank],
  ];
  const METERS = ['Speed', 'Acceleration', 'Asphalt Handling', 'Off-Road Handling', 'Strength'];

  function meters(f) {
    if (!f.rate) return '';
    return `<div class="vv-cf-m">${METERS.filter(k => f.rate[k] != null).map(k => `<div class="vv-cf-mr"><span>${esc(k.replace(' Handling', ''))}</span><i style="--v:${Math.max(0, Math.min(10, f.rate[k])) * 10}%"></i><b>${f.rate[k]}</b></div>`).join('')}</div>`;
  }

  function factsTable(a, b, an, bn) {
    const cell = (row, f, o) => {
      const t = row[1](f || {});
      const win = row[2] && f && o && row[2](f) !== undefined && row[2](o) !== undefined && row[2](f) > row[2](o);
      return `<td${win ? ' class="is-win"' : ''}>${esc(t || '·')}</td>`;
    };
    const head = b ? `<tr><th></th><th>${esc(an)}</th><th>${esc(bn)}</th></tr>` : '';
    return `<table class="vv-cf-t">${head}${ROWS.filter(r => r[1](a || {}) || (b && r[1](b))).map(r => `<tr><th>${esc(r[0])}</th>${cell(r, a, b)}${b ? cell(r, b, a) : ''}</tr>`).join('')}</table>`;
  }

  function card(c) {
    const f = D.d.cars[c.model] || {}, k = cost(c), name = f.name || c.label;
    const list = Object.entries(D.d.cars).filter(([m, x]) => m !== c.model && x.name).sort((x, y) => x[1].name.localeCompare(y[1].name));
    const o = D.cmp && D.d.cars[D.cmp];
    const got = [f.standout ? 'Standout (one of a kind)' : '', f.cls || '', f.how ? `How: ${f.how}` : '', f.where ? `Where: ${f.where}` : ''].filter(Boolean);
    return `<div class="st-card vv-cf" data-vv-cf data-no-i18n>
      <div class="st-card-k">Shop price of this build <span class="vv-cf-src">game prices</span></div>
      <div class="st-card-v">${money(k.all)}</div>
      <div class="st-card-s">${k.n ? `Your ${k.n} change${k.n === 1 ? '' : 's'} would cost ${money(k.mine)} in a mod shop. Here it's free.` : 'No part changes yet.'}${k.unk ? ` ${k.unk} picked part${k.unk === 1 ? ' is' : 's are'} not in the shop list.` : ''}</div>
      ${Object.keys(f).length ? `<div class="st-card-k vv-cf-h">Car facts</div>${got.length ? `<div class="st-card-s">${esc(got.join(' · '))}</div>` : ''}${meters(f)}${factsTable(f)}` : '<div class="st-card-s">No game facts for this car yet.</div>'}
      <label class="vv-cf-cmp"><span>Compare with</span><select data-vv-cmp><option value="">Pick a car…</option>${list.map(([m, x]) => `<option value="${esc(m)}"${m === D.cmp ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      ${o ? `${factsTable(f, o, name, o.name)}${o.rate && f.rate ? `<div class="vv-cf-2">${meters(f)}${meters(o)}</div>` : ''}` : ''}
      <div class="vv-cf-foot">Numbers from the game files (build 1.0.2.1), decoded by LeonidaPedia. Top speed is the gearbox limit; power is their reading of the engine numbers. Upgrades not counted.</div>
    </div>`;
  }

  function paint() {
    if (D.state !== 'ok') { if (D.state === 'idle' && document.querySelector('[data-st]')) load(); return; }
    const st = document.querySelector('[data-st]');
    if (!st) return;
    for (const b of st.querySelectorAll('.st-opt[data-p]:not([data-vv-p])')) {
      b.setAttribute('data-vv-p', '');
      const p = b.getAttribute('data-p');
      if (!p) continue;
      const v = price(p), s = document.createElement('span');
      s.className = 'vv-price' + (v === undefined ? ' is-none' : v === 0 ? ' is-free' : '');
      s.setAttribute('data-no-i18n', '');
      s.textContent = v === undefined ? 'Not in shop' : v === 0 ? 'Free' : money(v);
      s.title = v === undefined ? 'The game\'s shop list has no price for this part: you can\'t buy it in a mod shop.' : 'Price in the game\'s mod shop';
      b.appendChild(s);
    }
    const c = D.car, old = st.querySelector('[data-vv-cf]');
    const carTab = !!st.querySelector('.st-rail-b.is-on[data-cat="car"]');
    if (!c || !carTab) { if (old) old.remove(); return; }
    if (!st.querySelector('.st-card:not([data-vv-cf])')) return;
    const k = key(c);
    if (old && old.dataset.k === k) return;
    if (old) old.remove();
    const host = [...st.querySelectorAll('.st-card:not([data-vv-cf])')].pop();
    host.insertAdjacentHTML('afterend', card(c));
    const el = host.nextElementSibling;
    el.dataset.k = k;
    el.querySelector('[data-vv-cmp]')?.addEventListener('change', e => { D.cmp = e.target.value; el.dataset.k = ''; paint(); });
  }
  const key = c => (c ? `${c.model}|${D.cmp}|${c.slots.map(s => s.cur || '').join(',')}` : '');

  let queued = false;
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } };

  globalThis.SGExtrasCar = {
    // called by stEditor while it draws: the car and each slot's part now
    seen(s, car, info) {
      try {
        D.car = {model: car.model, label: car.label,
          slots: (info.slots || []).map(sl => ({slot: sl.slot, cur: info.cur(sl) || null, changed: !!info.changed(sl)}))};
      } catch { D.car = null; }
      load();
      later();
    },
    now: () => D.car,      // the car the editor has open and each slot's part (the car editor's card: ui/studio-card.js)
    price, data: () => D.d, load, cost, _paint: paint,
  };
  if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
    const go = () => new MutationObserver(later).observe(document.body, {childList: true, subtree: true});
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  }
})();
