/* EXTRAS (Vice Versa): "My garage" - every vehicle in the save at a glance, with the game's numbers (ui/extras-carfacts.json):
   build value at shop prices, gearbox top speed, power, the Strength meter, class, where it is and its tracker; sort by
   any of them, and the models you have more than once. The list reads only; "Every car at once" makes Garage picks. Needs ui/extras-carfacts.js (SGExtrasCar). */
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
    const tr = r => `<tr><td><b data-no-i18n>${esc(r.name)}</b><small>${esc([WHERE[r.v.where] || r.v.where || '', r.f.cls || '', r.v.owner ? r.v.owner[0].toUpperCase() + r.v.owner.slice(1) : '', r.v.trackerKind ? 'Tracker' : '', r.v.policeLook ? 'Police' : ''].filter(Boolean).map(x => (H().T || String)(x)).join(' · '))}</small></td>
      <td>${r.priced ? '$' + nf.format(r.value) : '·'}</td><td>${r.speed ? nf.format(Math.round(r.speed)) : '·'}</td><td>${r.power ? nf.format(r.power) : '·'}</td><td>${r.strength ? r.strength : '·'}</td></tr>`;
    return head + sum + fleet(s, G) + `<div class="vv-gg-wrap"><table class="vv-gg"><thead><tr><th>Vehicle</th><th>Parts value</th><th>mph</th><th>hp</th><th>Strength</th></tr></thead><tbody>${list.map(tr).join('')}</tbody></table></div>
      <p class="detail vv-cc-foot">Numbers from the game files (build 1.0.2.1), decoded by LeonidaPedia. Parts value counts the parts the save lists for each car at mod shop prices; top speed is the gearbox limit.</p></section>`;
  }

  // EVERY CAR AT ONCE: one press does a job on every car that still needs it, and a second press takes it back.
  // Each job makes the same pick as doing it car by car in the Garage tab, through Save Garage's own code:
  //   bullet  Make Bulletproof (garage.py PROTECTION, experimental): windows, run-flat tyres and body armour
  //   perf    every performance upgrade the car can still take (upgrades.canAdd)
  //   trunk   a trunk the car already has, made 10 slots. Only its size is sent, so what is inside is never rewritten
  //   repair, refuel, clean  the Condition switches (garage.py CONDITION, experimental). Only cars out in the street
  //           form hold a condition; cars parked in a garage hold none
  // A car this edit takes out or replaces is left alone, and so is a pick made by hand that asks for more
  const TRUNK_MAX = 10;
  const cond = (k, name, needs) => ({k, name, exp: true, can: v => !!(v.key && v.conditionEdit && v.condition && needs(v)),
    on: (g, v) => !!g.condition?.[v.key]?.[k],
    set: (g, v, yes) => { const c = {...(g.condition[v.key] || {})}; if (yes) c[k] = true; else delete c[k]; if (Object.values(c).some(Boolean)) g.condition[v.key] = c; else delete g.condition[v.key]; }});
  const JOBS = [
    {k: 'bullet', name: 'Bulletproof', exp: true, can: v => !!(v.key && v.protectionEdit) && !v.protectionStacked && (v.protection || []).length < 3,
      on: (g, v) => g.bulletproof?.[v.key] === true || g.bulletproof?.[v.key] === 'stack',
      set: (g, v, yes) => { if (yes) g.bulletproof[v.key] = true; else if (g.bulletproof[v.key] === true) delete g.bulletproof[v.key]; }},
    {k: 'perf', name: 'Max performance', can: v => !!(v.key && v.upgradeEdit && v.upgrades?.canAdd?.length),
      on: (g, v) => v.upgrades.canAdd.every(id => (g.upgrades?.[v.key] || []).includes(id)),
      set: (g, v, yes) => { if (yes) g.upgrades[v.key] = [...v.upgrades.canAdd]; else delete g.upgrades[v.key]; }},
    {k: 'trunk', name: 'Max trunk', can: v => !!v.guid && v.trunk?.size > 0 && v.trunk.size < TRUNK_MAX,
      on: (g, v) => g.trunks?.[v.guid]?.size >= TRUNK_MAX,
      set: (g, v, yes) => {
        const t = g.trunks[v.guid];
        if (yes) { if (t) t.size = TRUNK_MAX; else g.trunks[v.guid] = {guid: v.guid, size: TRUNK_MAX}; }
        else if (t.size > TRUNK_MAX) return;                    // 16 slots, picked by hand
        else if (t.slots) { t.size = v.trunk.size; t.slots = t.slots.filter(x => x.slotIndex < v.trunk.size); }   // bags put in by hand stay
        else delete g.trunks[v.guid];
      }},
    cond('repair', 'Repair', v => v.condition.damaged || v.repairCost),
    cond('refuel', 'Refuel', v => v.condition.fuel != null && v.condition.fuel < 1),
    cond('clean', 'Clean', v => v.condition.dirt != null && v.condition.dirt > 0)];
  const expOn = () => { try { return localStorage.getItem('sg-garage-experimental') === '1' || !!H().S.ga?.exp; } catch { return !!H().S.ga?.exp; } };
  const staying = (G, g) => {
    const going = new Set([...Object.values(g.remove || {}), ...Object.values(g.replace || {})].map(x => x?.ident).concat(Object.values(g.shared || {}).map(x => x?.replace)).filter(Boolean));
    return (G.vehicles || []).filter(v => !(v.key && going.has(v.key)) && !(v.spotId && (going.has(v.spotId) || g.remove?.[v.spotId] || g.replace?.[v.spotId])));
  };
  const jobCars = (j, G, g) => staying(G, g).filter(j.can);
  const jobsOpen = () => JOBS.filter(j => !j.exp || expOn());
  function fleet(s, G) {
    const h = H(); if (typeof h.gaDraft !== 'function') return '';
    const g = h.gaDraft(s.file), exp = expOn();
    const st = JOBS.map(j => { const c = jobCars(j, G, g), on = c.filter(v => j.on(g, v)).length; return {j, n: c.length, on, off: j.exp && !exp}; });
    const pill = ({j, n, on, off}) => { const all = !!n && on === n;
      return `<button type="button" class="chip-btn vv-fl" data-vfl="${j.k}" aria-pressed="${all}" ${n && !off ? '' : 'disabled'}>${j.name} <span data-no-i18n>${!n ? '·' : all ? '✓ ' + nf.format(n) : on ? `${nf.format(on)}/${nf.format(n)}` : nf.format(n)}</span></button>`; };
    const left = st.some(x => !x.off && x.on < x.n), any = st.some(x => !x.off && x.on);
    return `<div class="vv-fleet"><h4>Every car at once <span class="risk caution">${h.sign('caution')}Experimental, back up first</span></h4>
      <p class="detail">The number is how many cars still need it. Press once to pick them all, again to undo. Nothing is written until you save.</p>
      <div class="row rx-subs" role="group" aria-label="Every car at once">${left ? '<button type="button" class="chip-btn vv-fl-all" data-vfl="all">Do it all</button>' : ''}${st.map(pill).join('')}${any ? '<button type="button" class="chip-btn" data-vfl="none">Undo all</button>' : ''}</div>
      ${exp ? '' : '<p class="detail">Bulletproof, Repair, Refuel and Clean need Experimental on, at the top of the Garage tab.</p>'}
      <p class="detail">Max trunk only grows a trunk the car already has, to ${TRUNK_MAX} slots. Repair, Refuel and Clean only count cars out in the game: parked cars hold no fuel, dirt or damage.</p></div>`;
  }
  function fleetPick(f) {
    const h = H(), G = h.S.garage[R.file];
    if (!G?.vehicles || typeof h.gaDraft !== 'function') return;
    const g = h.gaDraft(R.file), bulk = f === 'all' || f === 'none';
    for (const j of jobsOpen()) {
      if (!bulk && j.k !== f) continue;
      const cars = jobCars(j, G, g), yes = f === 'all' || (f !== 'none' && !cars.every(v => j.on(g, v)));
      for (const v of cars) if (j.on(g, v) !== yes) j.set(g, v, yes);
    }
    h.gaTidy?.(R.file);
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
