/* EXTRAS (Vice Versa): "My garage" - every vehicle in the save at a glance, with the game's numbers (ui/extras-carfacts.json):
   build value at shop prices, gearbox top speed, power, the Strength meter, class, where it is and its tracker; sort by
   any of them, and the models you have more than once. Read only. Needs ui/extras-carfacts.js (SGExtrasCar). */
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const R = {sort: 'value', file: ''};
  const nf = new Intl.NumberFormat('en-US');
  const WHERE = {garage: 'Garage', storage: 'Storage', impound: 'Impound', exclusive: 'Exclusive', local: 'Out in the game', new: 'New'};
  const SORTS = [['value', 'Build value'], ['speed', 'Top speed'], ['power', 'Power'], ['strength', 'Strength'], ['name', 'Name']];

  function rows(G) {
    const C = globalThis.SGExtrasCar, D = C?.data();
    return (G.vehicles || []).map(v => {
      const m = String(v.model || '').toLowerCase(), f = (D?.cars || {})[m] || {};
      const parts = [...Object.values(v.mods?.slots || {}).map(x => x && x.part), ...(v.mods?.words || [])].filter(Boolean).map(p => String(p).toLowerCase());
      let value = 0, priced = 0;
      for (const p of new Set(parts)) { const x = C?.price(p); if (x !== undefined) { value += x; priced++; } }
      return {v, m, f, name: v.standoutName || f.name || v.label || v.model || '?', value, priced, parts: parts.length,
        speed: f.mph || 0, power: f.hp || 0, strength: f.rate?.Strength || 0};
    });
  }

  function html(s) {
    const h = H(), esc = h.esc, G = h.S.garage[s.file];
    R.file = s.file;
    const head = `<section class="panel rx-card"><div class="rx-h"><h3>My garage</h3><span class="risk tested">${h.sign('tested')}The list reads only</span></div>
      <p class="detail">Every vehicle in this save with the game’s own numbers: what its parts cost in a mod shop, its top speed, power and Strength meter. Sort to find your fastest or toughest car.</p>`;
    if (!G) {
      h.api('/api/garage?file=' + encodeURIComponent(s.file)).then(r => { h.S.garage[s.file] = r; h.redraw(); }, e => { h.S.garage[s.file] = {failed: e.code || 'request_failed'}; h.redraw(); });
      return head + '<p class="detail">Reading your garage…</p></section>';
    }
    if (G.failed) return head + `<p class="detail">Couldn’t read the garage (${esc(G.failed)}).</p></section>`;
    const C = globalThis.SGExtrasCar;
    if (!C) return head + '<p class="detail">Car facts didn’t load.</p></section>';
    if (!C.data()) { C.load(() => h.redraw()); return head + '<p class="detail">Loading the game’s numbers…</p></section>'; }
    const list = rows(G);
    if (!list.length) return head + '<p class="detail">No vehicles in this save.</p></section>';
    const by = {value: (a, b) => b.value - a.value, speed: (a, b) => b.speed - a.speed, power: (a, b) => b.power - a.power,
      strength: (a, b) => b.strength - a.strength, name: (a, b) => a.name.localeCompare(b.name)}[R.sort];
    list.sort((a, b) => by(a, b) || a.name.localeCompare(b.name));
    const total = list.reduce((a, r) => a + r.value, 0), top = [...list].sort((a, b) => b.speed - a.speed)[0];
    const count = {}; for (const r of list) count[r.m] = (count[r.m] || 0) + 1;
    const dup = Object.entries(count).filter(([, n]) => n > 1).map(([m, n]) => `${list.find(r => r.m === m).name} ×${n}`);
    const sum = `<div class="vv-gg-sum"><div><b>${nf.format(list.length)}</b><span>vehicles</span></div><div><b>$${nf.format(total)}</b><span>parts at shop prices</span></div>
      ${top && top.speed ? `<div><b data-no-i18n>${esc(top.name)}</b><span>fastest, ${nf.format(Math.round(top.speed))} mph</span></div>` : ''}</div>
      ${dup.length ? `<p class="detail"><b>More than one:</b> <span data-no-i18n>${esc(dup.join(', '))}</span></p>` : ''}
      <div class="row rx-subs" role="group" aria-label="Sort by">${SORTS.map(([k, n]) => `<button type="button" class="chip-btn" data-vgg="${k}" aria-pressed="${R.sort === k}">${esc(n)}</button>`).join('')}</div>`;
    const tr = r => `<tr><td><b data-no-i18n>${esc(r.name)}</b><small>${esc([WHERE[r.v.where] || r.v.where || '', r.f.cls || '', r.v.owner ? r.v.owner[0].toUpperCase() + r.v.owner.slice(1) : '', r.v.trackerKind ? 'Tracker' : '', r.v.policeLook ? 'Police' : ''].filter(Boolean).join(' · '))}</small></td>
      <td>${r.priced ? '$' + nf.format(r.value) : '·'}</td><td>${r.speed ? nf.format(Math.round(r.speed)) : '·'}</td><td>${r.power ? nf.format(r.power) : '·'}</td><td>${r.strength ? r.strength : '·'}</td></tr>`;
    return head + sum + fleet(s, G) + `<div class="vv-gg-wrap"><table class="vv-gg"><thead><tr><th>Vehicle</th><th>Parts value</th><th>mph</th><th>hp</th><th>Strength</th></tr></thead><tbody>${list.map(tr).join('')}</tbody></table></div>
      <p class="detail vv-cc-foot">Numbers from the game files (build 1.0.2.1), decoded by LeonidaPedia. Parts value counts the parts the save lists for each car at mod shop prices; top speed is the gearbox limit.</p></section>`;
  }

  // FIX UP EVERY CAR: repair, refuel and clean all cars in one go.
  // Save Garage's own Condition switches (garage.py CONDITION, experimental) on each car that has something to do,
  // the same edit as ticking Repair / Refuel / Clean on every car by hand. Only cars whose record holds a condition
  // (conditionEdit: out in the street form) can take it; parked garage cars hold none
  const NEED = {repair: v => !!(v.condition?.damaged || v.repairCost), refuel: v => v.condition?.fuel != null && v.condition.fuel < 1, clean: v => v.condition?.dirt != null && v.condition.dirt > 0};
  const LBL = {repair: 'Repair', refuel: 'Refuel', clean: 'Clean'};
  const expOn = () => { try { return localStorage.getItem('sg-garage-experimental') === '1' || !!H().S.ga?.exp; } catch { return !!H().S.ga?.exp; } };
  function fleet(s, G) {
    const h = H(); if (typeof h.gaDraft !== 'function') return '';
    const esc = h.esc, g = h.gaDraft(s.file), cars = (G.vehicles || []).filter(v => v.key && v.conditionEdit && v.condition);
    const need = f => cars.filter(v => NEED[f](v));
    const set = f => cars.filter(v => g.condition?.[v.key]?.[f]).length;
    const pills = ['repair', 'refuel', 'clean'].map(f => { const n = need(f).length, on = set(f);
      return `<button type="button" class="chip-btn vv-fl" data-vfl="${f}" aria-pressed="${!!n && on >= n}" ${n ? '' : 'disabled'}>${LBL[f]} all <span data-no-i18n>${on && on >= n ? '✓ ' : ''}${nf.format(n)}</span></button>`; }).join('');
    const any = ['repair', 'refuel', 'clean'].some(f => need(f).length);
    return `<div class="vv-fleet"><h4>Fix up every car <span class="risk caution">${h.sign('caution')}Experimental, not tested on a console</span></h4>
      ${!expOn() ? '<p class="detail">Turn on Experimental at the top of the Garage tab to use these.</p>' : !cars.length ? '<p class="detail">No car in this save holds fuel, dirt or damage to change: cars parked in a garage keep none. Cars out in the game do.</p>'
      : `<p class="detail">${nf.format(cars.length)} car${cars.length === 1 ? '' : 's'} out in the game can be fixed up. Each button ticks the same Repair, Refuel or Clean switch every one of them has in the Garage tab; nothing is written until you save.</p>
      <div class="row rx-subs" role="group" aria-label="Fix up every car">${pills}${any ? '<button type="button" class="chip-btn" data-vfl="all">All three</button>' : ''}${Object.keys(g.condition || {}).length ? '<button type="button" class="chip-btn" data-vfl="none">Clear</button>' : ''}</div>`}</div>`;
  }
  function fleetPick(f) {
    const h = H(), file = R.file;
    const G = h.S.garage[file]; if (!G || !expOn() || typeof h.gaDraft !== 'function') return;
    const g = h.gaDraft(file); g.condition ||= {};
    const cars = (G.vehicles || []).filter(v => v.key && v.conditionEdit && v.condition);
    if (f === 'none') { for (const v of cars) delete g.condition[v.key]; }
    else for (const k of f === 'all' ? ['repair', 'refuel', 'clean'] : [f]) {
      const want = cars.filter(v => NEED[k](v)), allOn = f !== 'all' && want.every(v => g.condition[v.key]?.[k]);
      for (const v of want) { const c = {...(g.condition[v.key] || {})}; if (allOn) delete c[k]; else c[k] = true; if (Object.values(c).some(Boolean)) g.condition[v.key] = c; else delete g.condition[v.key]; }
    }
    h.redraw();
  }

  document.addEventListener('click', e => {
    const fl = e.target.closest('[data-vfl]');
    if (fl && H()) { fleetPick(fl.dataset.vfl); return; }
    const b = e.target.closest('[data-vgg]');
    if (!b || !H()) return;
    R.sort = b.dataset.vgg; H().redraw();
  });
  globalThis.SGExtrasGarage = {html, rows};
})();
