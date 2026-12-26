/* EXTRAS (Vice Versa): a radio station for each car, a vehicle's gun on another car, and the game modes.

   - Radio station: in a car's "Change this car" panel, and "every car" from there. d.extras.radio = {experimental, cars:
     {vehicle GUID: station}} (engine/extras_radio.py: the LastRadioStations cell of the car's row).
   - Guns: in the same panel. A gun of a vehicle is ONE part of it, so it goes on another car as any part of another car
     does: g.mm[key][place] in the shape the Car Editor Studio keeps (from, slot, part, put, drop), which draws it in 3D and
     takes it off too. garage.py PART SWAP writes it. One gun for each place; never on what flies, floats or runs on rails.
   - Game modes: a page of the Extras. d.extras.modes = {experimental, mode} (engine/extras_modes.py). The list under a
     mode is what it would change in this save, tried on a copy.

   Which part is which gun: Vice Custom by NexusRisen and Astra XO by JazzBuzz (both GPL-3.0), and garage.py ARMED BUILDS.
   Hooks in ui/app.js (gaCustomizePanel, ga3CarCount) and ui/extras-main.js are marked EXTRAS. Needs a car's record for the
   guns, its row for the radio. Nothing is written until the save is. */
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const T = s => (H().T || (x => x))(s);
  const R = {radio: {}, modes: {}};
  const draftX = file => (H().draftOf(file).extras ||= {});
  const tidyX = file => { const d = H().draftOf(file); if (d.extras && !Object.keys(d.extras).length) delete d.extras; };
  const badge = () => `<span class="risk caution">${H().sign('caution')}${H().esc(T('Experimental, back up first'))}</span>`;
  const done = msg => { H().redraw(); H().toast(msg, 'ok'); };

  // what the save holds, read once for each version of the file; a redraw when it comes
  const stamp = file => { const s = H().slotOf?.(file); return `${file}|${s?.savedAt || ''}|${s?.modifiedAt || s?.modified || ''}|${s?.size || ''}`; };
  function read(box, what, file) {
    const k = `${what}|${stamp(file)}`;
    if (k in box) return box[k];
    box[k] = undefined;
    H().api(`/api/extras/read?what=${what}&file=${encodeURIComponent(file)}`).then(v => { box[k] = v; }, e => { box[k] = {problem: e.code || 'request_failed'}; }).then(() => H().redraw());
    return undefined;
  }

  // ---- radio
  const NONE = '00000000';
  const picks = file => H().draftOf(file).extras?.radio?.cars || {};
  function setRadio(file, was, to) {      // {guid: station}: what the car has already is no pick
    const cars = {...picks(file)};
    for (const [g, st] of Object.entries(to)) if (st === was[g]) delete cars[g]; else cars[g] = st;
    const x = draftX(file);
    if (Object.keys(cars).length) x.radio = {experimental: true, cars}; else delete x.radio;
    tidyX(file);
  }
  function radioSec(file, v, sid) {
    const {esc} = H(), D = v.guid && read(R.radio, 'radio', file);
    if (!D || D.problem || !(v.guid in D.cars)) return '';
    const was = D.cars[v.guid], now = picks(file)[v.guid] ?? was, id = `${sid}-radio`;
    const known = D.stations.some(x => x.id === was) || was === NONE;
    const opt = (st, name) => `<option value="${st}"${st === now ? ' selected' : ''} ${st === NONE ? '' : 'data-no-i18n'}>${esc(name)}</option>`;
    const all = Object.entries(D.cars), same = all.every(([g, st]) => (picks(file)[g] ?? st) === now);
    return `<div class="ga-mod-sec cf-radio"><div class="ga-mod-sec-head"><span class="ga-mod-sec-title">${esc(T('Radio station'))} ${badge()}</span>
        ${v.guid in picks(file) ? `<button type="button" class="btn small quiet" data-cf="radio-undo" data-guid="${esc(v.guid)}">${H().ic('restore')}${esc(T('Reset'))}</button>` : ''}</div>
      <div class="cf-row"><select id="${id}" data-cf-radio="${esc(v.guid)}" aria-label="${esc(T('Radio station'))}">${opt(NONE, T('No station'))}${known ? '' : opt(was, was)}${D.stations.map(x => opt(x.id, x.name)).join('')}</select>
        ${all.length > 1 ? `<button type="button" class="btn small" data-cf="radio-all" data-guid="${esc(v.guid)}" ${same ? 'disabled' : ''}>${esc(T(same ? 'Set in every car' : 'Use in every car'))}</button>` : ''}</div>
      <p class="ga-mod-note">${esc(T('The game keeps the last station of each car. This sets it, so it should be on when you get in.'))}</p></div>`;
  }

  // ---- guns: [part, its place, the vehicle it is from, what it is, that vehicle's name]
  const TURRET = 'f77d2a3e';                        // joaat('turret')
  const GUNS = [['341de5d4', TURRET, '45990315', 'Roof gun', 'Ridgway'], ['2534d3db', TURRET, 'd80f4a44', 'Roof gun', '’92 Patriot'],
    ['4dabe7f6', TURRET, '5a9ec131', 'Roof gun', 'Brigade'], ['c94ce5e2', TURRET, '2ea68690', 'Machine gun', 'Rhino Tank'],
    ['07b616d2', TURRET, '2189d250', 'Turret cannon', 'APC'],
    ['42def39b', '9a9019bc', 'a09e15fd', 'Nose gun', 'Valkyrie'], ['d0675fd2', '9a9019bc', '2f03547b', 'Rocket pods', 'Buzzard'],
    ['f41b5611', 'ae14c0c5', 'a09e15fd', 'Rocket pods', 'Valkyrie'], ['9cb0e25f', 'ae14c0c5', 'd4ae63d9', 'Machine gun', 'Sea Sparrow'],
    ['c2b52987', 'c057654a', 'd4ae63d9', 'Rockets', 'Sea Sparrow']].map(([part, slot, from, what, car]) => ({part, slot, from, what, car}));
  const GUN = Object.fromEntries(GUNS.map(g => [g.part, g]));
  const NOT_ON = new Set(['Aircraft', 'Watercraft', 'Trains', 'Trailers']);
  const FLIES = new Set(['2f03547b', 'a09e15fd', 'fcfcb68b', 'b39b0ae6']);      // Buzzard, Valkyrie, Cargobob, LAZER: Military in the list
  const takesGuns = (file, v) => !!(v.key && v.modEdit) && !FLIES.has(v.model)
    && !NOT_ON.has((H().S.garage[file]?.catalogue || []).find(m => m.model === v.model)?.class);
  const words = v => (v.mods?.words || []).map(w => String(w).toLowerCase());
  const flat = set => { const put = new Set(), drop = new Set();
    for (const m of Object.values(set || {})) if (m && !m.hidden && !m.gone) { (m.put || []).forEach(w => put.add(w)); (m.drop || []).forEach(w => drop.add(w)); }
    return {put, drop}; };
  const saved = v => words(v).filter(w => GUN[w]);
  function gunsNow(file, v) {
    const {put, drop} = flat(H().gaDraft(file).mm?.[v.key]);
    return new Set([...saved(v).filter(w => !drop.has(w) || put.has(w)), ...[...put].filter(w => GUN[w])]);
  }
  const gunsChanged = (file, v) => { const now = gunsNow(file, v), was = saved(v); return now.size !== was.length || was.some(w => !now.has(w)); };
  function pickGun(file, v, part) {
    const g = H().gaDraft(file), x = GUN[part], on = gunsNow(file, v).has(part), had = saved(v).filter(w => GUN[w].slot === x.slot);
    const set = (g.mm[v.key] ||= {});
    for (const [k, m] of Object.entries(set)) if (k === x.slot || (m?.put || []).some(w => GUN[w]?.slot === x.slot)) delete set[k];      // one gun for each place
    if (on) { if (had.length) set[x.slot] = {clean: true, from: '', slot: x.slot, put: [], drop: had}; }
    else if (!had.includes(part)) set[x.slot] = {from: x.from, slot: x.slot, part, put: [part], drop: had};
    if (!Object.keys(set).length) delete g.mm[v.key];
    H().gaTidy(file);
    return !on;
  }
  function noGuns(file, v) {
    const g = H().gaDraft(file), set = g.mm[v.key] || {};
    for (const [k, m] of Object.entries(set)) if ([...(m?.put || []), ...(m?.drop || [])].some(w => GUN[w])) delete set[k];
    if (!Object.keys(set).length) delete g.mm[v.key];
    H().gaTidy(file);
  }
  function gunSec(file, v, sid) {
    if (!takesGuns(file, v)) return '';
    const {esc} = H(), now = gunsNow(file, v), changed = gunsChanged(file, v);
    const tile = x => `<button type="button" class="cf-gun${now.has(x.part) ? ' is-on' : ''}" data-cf="gun" data-key="${esc(v.key)}" data-part="${x.part}" aria-pressed="${now.has(x.part)}">
      <b>${esc(T(x.what))}</b><small data-no-i18n>${esc(x.car)}</small></button>`;
    return `<div class="ga-mod-sec cf-guns"><div class="ga-mod-sec-head"><span class="ga-mod-sec-title" id="${sid}-guns">${esc(T('Guns'))} ${badge()}</span>
        ${changed ? `<button type="button" class="btn small quiet" data-cf="gun-undo" data-key="${esc(v.key)}">${H().ic('restore')}${esc(T('Reset'))}</button>` : ''}</div>
      <div class="cf-tiles" role="group" aria-labelledby="${sid}-guns">${GUNS.map(tile).join('')}</div>
      <p class="ga-mod-note">${esc(T('Tap a gun to put it on, tap again to take it off. Each place on a car holds one gun, so a new one can take the place of another.'))}</p>
      ${now.size ? `<button type="button" class="btn small" data-act="ge-open" data-car="v:${esc(v.key)}">${H().ic('car')}${esc(T('See it on the car in 3D'))}</button>` : ''}
      <p class="ga-mod-note">${esc(T('Nobody has confirmed yet that they shoot from another car. If they do, pick them on the weapon wheel while you sit in it.'))}
        ${esc(T('Most cars have no place for a gun, so the game may put it in the middle of the car. Under a closed roof you may not see it: try an open car or a bike first.'))}</p></div>`;
  }

  const sections = (file, v, sid) => [gunSec(file, v, sid), radioSec(file, v, sid)].filter(Boolean);
  const count = (file, v) => (v?.guid && v.guid in picks(file) ? 1 : 0);      // the car's "changes waiting" (a gun counts with the parts)

  // ---- game modes
  const MODES = [['tough', 'Unstoppable', 'The hardest Lucia and Jason to kill. Every bar, level and skill at the top.', 'armour'],
    ['broke', 'From nothing', 'Start over with almost no money, weak, at night. Your story, cars and guns stay.', 'restore'],
    ['rich', 'Living large', 'Full bank and pockets, the best relationship and a Professional profile.', 'cash']];
  const STATE = {done: ['', ''], already: ['is-same', 'Already so'], cannot: ['is-no', 'Not possible in this save']};
  const plain = x => typeof x === 'number' ? H().nf.format(Math.round(x)) : String(x ?? '');
  function modeHtml(s, k) {
    const {esc, ic} = H(), file = s.file, on = H().draftOf(file).extras?.modes?.mode || '', auto = H().isAuto(s), open = on === k;
    const [, name, what, icon] = MODES.find(m => m[0] === k), D = read(R.modes, 'mode-' + k, file), steps = D?.steps || [];
    const none = steps.length > 0 && steps.every(x => x.state === 'cannot'), same = steps.length > 0 && !none && steps.every(x => x.state !== 'done');
    const body = D === undefined ? `<p class="detail">${ic('spinner')} ${esc(T('Reading this save…'))}</p>`
      : D.problem ? `<p class="detail">${esc(T('This save couldn’t be read for this mode.'))}</p>`
      : `<ul class="cf-steps" role="list">${steps.map(x => { const [cls, say] = STATE[x.state];
          return `<li class="${cls}">${ic(x.state === 'cannot' ? 'x' : 'check')}<div><b>${esc(T(x.what))}</b>${say ? `<small>${esc(T(say))}</small>` : ''}
            ${x.changes.length ? `<details><summary>${esc(T('What changes'))}</summary><ul>${x.changes.map(c => `<li><span>${esc(T(c.label))}</span> <span data-no-i18n dir="ltr">${esc(plain(c.from))} → ${esc(plain(c.to))}</span></li>`).join('')}</ul></details>` : ''}</div></li>`; }).join('')}</ul>`;
    return `<section class="panel rx-card cf-mode${open ? ' is-on' : ''}"><div class="rx-h"><h3>${esc(T(name))}</h3>${badge()}</div><p class="detail">${esc(T(what))}</p>
      ${auto ? `<div class="callout"><strong>${esc(T('This is the Autosave.'))}</strong> ${esc(T('Pick a manual save.'))}</div>` : ''}
      <div class="cf-row"><button type="button" class="btn${open ? '' : ' primary'}" data-cf="mode" data-mode="${k}" aria-pressed="${open}" ${!open && (auto || none || same || D === undefined || D?.problem) ? 'disabled' : ''}>${ic(open ? 'restore' : icon)}${esc(T(open ? 'Take this mode off' : same ? 'This save is already like this' : 'Use this mode'))}</button>
        ${on && !open ? `<small>${esc(T('Another mode is picked now. This one takes its place.'))}</small>` : ''}</div>
      ${body}
      <p class="detail">${esc(T('Use a spare save: a mode goes over what you changed by hand, and only an older copy brings the old numbers back. Your story and missions stay as they are.'))}</p></section>`;
  }

  const fileOf = () => H().S.slot || '';
  document.addEventListener('change', e => {
    const guid = e.target.dataset?.cfRadio;
    if (!guid || !H()) return;
    const file = fileOf(), D = read(R.radio, 'radio', file);
    if (!D?.cars) return;
    setRadio(file, D.cars, {[guid]: e.target.value});
    H().redraw();
  });
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-cf]');
    if (!b || b.disabled || !H()) return;
    const file = fileOf(), a = b.dataset.cf, G = H().S.garage[file], v = (G?.vehicles || []).find(x => (b.dataset.key ? x.key === b.dataset.key : x.guid === b.dataset.guid));
    if (a === 'mode') {
      const x = draftX(file), k = b.dataset.mode, off = x.modes?.mode === k;
      if (off) delete x.modes; else x.modes = {experimental: true, mode: k};
      tidyX(file);
      done(T(off ? 'The mode is off again.' : 'The mode is on. Press Save when you’re ready.'));
    } else if (a === 'gun' && v) { pickGun(file, v, b.dataset.part); H().redraw(); }
    else if (a === 'gun-undo' && v) { noGuns(file, v); H().redraw(); }
    else if (a === 'radio-undo' || a === 'radio-all') {
      const D = read(R.radio, 'radio', file);
      if (!D?.cars) return;
      const g = b.dataset.guid, now = picks(file)[g] ?? D.cars[g];
      setRadio(file, D.cars, a === 'radio-undo' ? {[g]: D.cars[g]} : Object.fromEntries(Object.keys(D.cars).map(x => [x, now])));
      H().redraw();
    }
  });
  // for the last look before saving (ui/extras-review.js)
  const stationName = id => { for (const D of Object.values(R.radio)) { const x = D?.stations?.find(y => y.id === id); if (x) return x.name; } return id === NONE ? 'No station' : id; };
  const modeName = k => MODES.find(m => m[0] === k)?.[1] || k;
  globalThis.SGCarFun = {sections, count, modeHtml, stationName, modeName, GUNS, gunsNow, pickGun, takesGuns, setRadio};
})();
