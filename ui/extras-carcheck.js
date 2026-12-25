/* EXTRAS (Vice Versa): "Car check" - before you send, every part your edits put on a car, checked against that car's
   own part lists from the game (Save Garage's ui/studio/studio-cars.json), the fit lists, and the parts Vice Versa
   players have already proven on an Xbox. Read only: it changes nothing, it tells you what is safe and what is a test.

   Reads the draft the way the editor keeps it: gaDraft(file).mods[key][slot] = part (Mod shop picks),
   .swaps[key][slot].part (parts from other cars), .mm[key][k].put = words (Merge cars and the Extras cards),
   .add[key] (cars being added: .model, .mods, .mm) and .extras.spec.cars (the spec test). */
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const C = {d: null, state: 'idle'};
  // parts proven in the game on an Xbox by Vice Versa players
  const PROVEN = {
    b8f23806: 'Bulletproof windows: worked on Xbox (16 cars of every type)',
    '814a5969': 'Run-flat tires: worked on Xbox (they still pop on spike strips)',
    '701436fd': 'Run-flat tires, grade 2: worked on Xbox',
    f9951ee2: 'Bulletproof body: worked on Xbox (16 cars of every type)',
  };
  const TINT = {'46439b70': 'Black 10%', '24de9186': 'Black 30%', '174ff8a9': 'Black 50%', '758f0146': 'Black 70%', ee04746f: 'Black 90%',
    '6d956233': 'Red', '33003d0a': 'Blue', '9ee476b4': 'Green', c92ebbd3: 'Yellow', '3da95474': 'Orange', '85d43c26': 'Pink',
    '50bee929': 'Purple', aced1616: 'Cyan', ef849027: 'None'};
  // light_tint_front_<same colours>, same order as ui/extras-main.js FRONT_W (headlight tints)
  const TINT_F = {'60c13f50': 'Black 10%', '808b0177': 'Black 30%', '4c177b88': 'Black 50%', b576d0dd: 'Black 70%', '094b7189': 'Black 90%',
    '701cdf46': 'Red', '7cbe8f76': 'Blue', cdd1ee8d: 'Green', '87781935': 'Yellow', bc710f8a: 'Orange', '8019a39f': 'Pink',
    f1a7326b: 'Purple', '1696f267': 'Cyan', '23ec9125': 'None'};
  // indicator_tint_rear_<same colours> and indicator_tint_front_<same colours>, same order (ui/extras-main.js IND_W, IND_F)
  const IND = ['6f0c1df1', '5bac716a', '68260ba5', 'abef5466', 'd191a1ee', 'c3b5e57d', '9eb4c60d', '4d64a41c', '9ece0de0', 'ad04da35', '990dafd3', '0efa82fc', '59803541', '6ddd22dd',
    '8e58abd0', '7231f5b3', '4da807bc', '7023e483', '8e3122cd', 'a541695b', '6b67bfce', '587d2bd8', '8e3a7586', 'fd418471', '619d791b', '6ca41845', '9be0fd10', '606434c7']
    .reduce((o, w, i) => (o[w] = Object.values(TINT)[i % 14] + (i < 14 ? ' rear' : ' front'), o), {});
  const LEVEL = {
    own: ['tested', 'On this car’s own list'],
    proven: ['tested', 'Worked on Xbox'],
    fits: ['tested', 'Fits this car (game fit list)'],
    other: ['caution', 'From another car: may not show'],
    test: ['caution', 'Test: not proven on this car'],
    unknown: ['danger', 'Not on any car’s list'],
    danger: ['danger', 'Crashed an Xbox before'],
  };
  // a level's name inside a sentence, in the page's language (joined pieces are not found by the page's own translation)
  const first = w => { const t = (H().T || (x => x))(w); return t.charAt(0).toLowerCase() + t.slice(1); };
  const RANK = ['danger', 'unknown', 'other', 'test', 'fits', 'proven', 'own'];

  function load() {
    if (C.state !== 'idle') return;
    C.state = 'wait';
    fetch('studio/studio-cars.json').then(r => (r.ok ? r.json() : null)).then(j => {
      if (j && j.cars) {
        const slotOf = new Map();   // part -> the slots it is listed in, on any car
        for (const car of Object.values(j.cars)) for (const [sl, opts] of Object.entries(car.o || {})) for (const p of opts) {
          if (!slotOf.has(p)) slotOf.set(p, new Set());
          slotOf.get(p).add(sl);
        }
        C.d = j; C.slotOf = slotOf; C.state = 'ok';
      } else C.state = 'none';
      H()?.redraw();
    }).catch(() => { C.state = 'none'; H()?.redraw(); });
  }

  const low = v => String(v ?? '').toLowerCase();
  const own = (model, p, slot) => {
    const o = C.d.cars[low(model)]?.o || {};
    return slot ? (o[slot] || []).includes(p) : Object.values(o).some(l => l.includes(p));
  };
  const SHORT = {b8f23806: 'Bulletproof windows', '814a5969': 'Run-flat tires', '701436fd': 'Run-flat tires, grade 2', f9951ee2: 'Bulletproof body'};
  const name = p => C.d.names?.[p] || SHORT[p] || (TINT[p] ? `${TINT[p]} light tint` : TINT_F[p] ? `${TINT_F[p]} headlight tint` : IND[p] ? `${IND[p]} indicator tint` : '');

  // one part a car gets: how safe it is
  function judge(model, p, slot, how) {
    p = low(p);
    if (!p) return {p, level: 'own', why: 'Back to the factory part'};
    if (PROVEN[p]) return {p, level: 'proven', why: PROVEN[p]};
    if (TINT[p]) {
      return {p, level: own(model, p) ? 'own' : 'test', why: `Tail or head light tint ${TINT[p]}${own(model, p) ? '' : '. Tail tint worked on Xbox on a Caracara 4x4; other cars are a test'}`};
    }
    if (IND[p]) {
      return {p, level: own(model, p) ? 'own' : 'test', why: `Indicator tint ${IND[p]}${own(model, p) ? '' : '. Not tried on Xbox yet; a test'}`};
    }
    if (TINT_F[p]) {
      return {p, level: own(model, p) ? 'own' : 'test', why: `Headlight tint ${TINT_F[p]}${own(model, p) ? '' : '. Not tried on Xbox yet; a test'}`};
    }
    if (own(model, p, slot)) return {p, level: 'own', why: ''};
    if (!slot && own(model, p)) return {p, level: 'own', why: ''};
    const fit = C.d.fit?.[p];
    if (fit && fit.includes(low(model))) return {p, level: 'fits', why: 'The game lists it as fitting this car'};
    if (C.slotOf.has(p)) return {p, level: how === 'force' ? 'test' : 'other', why: `Another car’s ${[...C.slotOf.get(p)].join(', ')} part`};
    return {p, level: 'unknown', why: 'No car in the game data lists this part'};
  }

  function review(s) {
    const h = H(), G = h.S.garage[s.file], g = h.gaDraft(s.file) || {}, out = [];
    const veh = new Map((G?.vehicles || []).map(v => [v.key, v]));
    const add = (key, model, label, rows) => { if (rows.length) out.push({key, model, label, rows}); };
    const carRows = (model, mods, swaps, mm) => {
      const rows = [];
      for (const [slot, p] of Object.entries(mods || {})) rows.push({slot, ...judge(model, p, slot)});
      for (const [slot, x] of Object.entries(swaps || {})) if (x && x.part) rows.push({slot, ...judge(model, x.part, slot, 'swap')});
      for (const [k, m] of Object.entries(mm || {})) for (const w of (m && m.put) || []) rows.push({slot: k.replace(/^mg:/, ''), ...judge(model, w, null, 'force')});
      return rows;
    };
    const keys = new Set([...Object.keys(g.mods || {}), ...Object.keys(g.swaps || {}), ...Object.keys(g.mm || {})]);
    for (const key of keys) {
      const v = veh.get(key);
      if (!v) continue;
      add(key, v.model, v.standoutName || v.label || v.model, carRows(v.model, g.mods?.[key], g.swaps?.[key], g.mm?.[key]));
    }
    for (const [key, a] of Object.entries(g.add || {})) add('a:' + key, a.model, `${a.label || a.model} (being added)`, carRows(a.model, a.mods, null, a.mm));
    for (const [key] of Object.entries(g.extras?.spec?.cars || {})) {
      const v = veh.get(key);
      out.push({key, model: v?.model, label: v ? (v.standoutName || v.label || v.model) : key,
        rows: [{slot: 'spec', p: '', level: 'danger', why: 'Spec test: another car’s spec on this car can crash the game. Undo it in Extras > Pickup tail lights unless you are testing.'}]});
    }
    for (const c of out) c.worst = RANK.find(l => c.rows.some(r => r.level === l)) || 'own';
    out.sort((a, b) => RANK.indexOf(a.worst) - RANK.indexOf(b.worst));
    return out;
  }

  const tag = l => `<span class="risk ${LEVEL[l][0]}">${H().sign(LEVEL[l][0] === 'danger' ? 'caution' : LEVEL[l][0])}${LEVEL[l][1]}</span>`;

  function html(s) {
    const h = H(), esc = h.esc;
    const G = h.S.garage[s.file];
    if (!G) {
      h.api('/api/garage?file=' + encodeURIComponent(s.file)).then(r => { h.S.garage[s.file] = r; h.redraw(); }, e => { h.S.garage[s.file] = {failed: e.code || 'request_failed'}; h.redraw(); });
    }
    load();
    const head = `<section class="panel rx-card"><div class="rx-h"><h3>Car check</h3><span class="risk tested">${h.sign('tested')}Read only, changes nothing</span></div>
      <p class="detail">Before you send: every part your edits put on a car, checked against that car’s own part lists from the game, the game’s fit lists, and the parts already proven on an Xbox.</p>`;
    if (!G || C.state === 'wait' || C.state === 'idle') return head + '<p class="detail">Reading your garage and the game’s part lists…</p></section>';
    if (G.failed) return head + `<p class="detail">Couldn’t read the garage (${esc(G.failed)}).</p></section>`;
    if (C.state !== 'ok') return head + '<p class="detail">The game’s part lists didn’t load.</p></section>';
    const list = review(s);
    if (!list.length) return head + '<p class="detail">No car changes in this save’s edits yet. Change a car in Car Editor Studio or the Garage, then come back.</p></section>';
    const n = {}; for (const c of list) for (const r of c.rows) n[r.level] = (n[r.level] || 0) + 1;
    const total = Object.values(n).reduce((a, b) => a + b, 0), bad = (n.danger || 0) + (n.unknown || 0);
    const sum = `<p class="vv-cc-sum"><b>${list.length} car${list.length === 1 ? '' : 's'}, ${total} part${total === 1 ? '' : 's'}.</b> ${RANK.filter(l => n[l]).map(l => `${n[l]} ${first(LEVEL[l][1])}`).join(' · ')}</p>
      ${bad ? `<div class="callout danger"><strong>${bad} part${bad === 1 ? '' : 's'} could break a car.</strong> Back up the save, or undo ${bad === 1 ? 'it' : 'them'} in Car Editor Studio before you send.</div>`
        : n.other || n.test ? '<div class="callout">Some parts are tests: they may not show in the game. Nothing here is known to break a save.</div>'
          : '<div class="callout">Every part is on the car’s own list or proven on an Xbox.</div>'}`;
    const cars = list.map(c => `<details class="vv-cc-car"${RANK.indexOf(c.worst) < 4 ? ' open' : ''}><summary><b data-no-i18n>${esc(c.label)}</b> ${tag(c.worst)} <span class="detail">${c.rows.length} part${c.rows.length === 1 ? '' : 's'}</span></summary>
      <ul class="rx-list rx-open vv-cc-rows" role="list">${c.rows.sort((a, b) => RANK.indexOf(a.level) - RANK.indexOf(b.level)).map(r => `<li><div><span class="vv-cc-slot">${esc(r.slot)}</span> <b data-no-i18n>${esc(name(r.p) || (r.p ? r.p : 'Factory'))}</b>${r.p ? ` <code>${esc(r.p)}</code>` : ''}<p class="detail">${esc(r.why)}</p></div>${tag(r.level)}</li>`).join('')}</ul></details>`).join('');
    return head + sum + cars + '<p class="detail vv-cc-foot">“Worked on Xbox” means a Vice Versa player loaded that part in the game on a real Xbox. Part lists: Save Garage’s own game extraction.</p></section>';
  }

  globalThis.SGExtrasCarCheck = {html, review, judge: (m, p, sl) => (C.d ? judge(m, p, sl) : null), _data: () => C};
})();
