/* EXTRAS (Vice Versa): "Check before saving" - the Save bar's Review list, made into a last look before a save is written.

   - Every change gets a grade: Safe, Check in game, or Spare save first (experimental, raw and untested edits).
   - A count of each grade at the top, so a risky edit can't hide in a long list.
   - Extras edits (forced looks, encounters and waits, clock, tough lab, spec test, missable clothes) are listed too.
     The upstream list counts them but doesn't show them.
   - Remove takes one change out of the draft without discarding the rest. Put it back works for 15 seconds after.
   - With "Always check before saving" on (the default), the first press of Save opens this list instead of saving.
     Looks right, save then saves. Send to Xbox is held the same way when it would save first.

   Hooks in ui/app.js are marked "EXTRAS: Check before saving": the review list, the bar's Save, and the Xbox send's save.
   Read only until a button here is pressed; it only ever takes parts out of the draft (and puts them back). */
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const T = s => (H().T || (x => x))(s);   // the page's own translation leaves .review out (names in it stay as the game has them), so this list asks for its words here
  const low = w => { const t = T(w); return t === w ? w.toLowerCase() : t.charAt(0).toLowerCase() + t.slice(1); };   // inside the sum line
  const KEY = 'vv-review-first';
  const C = {ok: {}, gone: null, timer: 0, items: []};
  const on = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
  const setOn = v => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* private mode: on for this page only */ } };

  // ---- grades
  const GRADE = {
    safe: ['tested', 'Safe'],
    check: ['caution', 'Check in game'],
    spare: ['danger', 'Spare save first'],
  };
  const SPARE = /experimental|untested|^Equip 0x|^Unequip 0x|^Outfit slot |Stuck mission fix|^Story fix|Hideout watch|model swap|^Raw /i;
  const SAFE = /^(Health|Armour|Unread news|Radio station|Locked radio|Phone contact|Guns added|Guns copied|Standout weapons|Gun finishes|Gun extra parts|Weapons and finishes|Items added|Compendium|Map: every|Challenges|Gym memberships|Meditation spots|Basketball hoops|Vehicle compendium|Profile awards|Special meter|Skills|Map regions uncovered|Named regions visited|Collectibles?|Saved outfits added)\b/i;
  function grade(item) {
    if (item.kind === 'raw') return 'spare';
    if (item.grade) return item.grade;
    const l = String(item.c.label || '');
    if (SPARE.test(l)) return 'spare';
    if (item.kind === 'money' || item.kind === 'ammo' || item.kind === 'stats') return 'safe';
    if (SAFE.test(l)) return 'safe';
    return 'check';
  }

  // ---- where each change lives in the draft, so Remove can take that one part out
  const WORLD = [[/^Time of day$/, ['time']], [/^Health$/, ['health']], [/^Armour$/, ['armour']], [/^Unread news articles$/, ['news']],
    [/^No hunger, tiredness or fitness loss \(Lucia\)$/, ['needs', 'lucia']], [/^No hunger, tiredness or fitness loss \(Jason\)$/, ['needs', 'jason']],
    [/^Relationship$/, ['relationship']], [/^Load-in position$/, ['teleport']], [/^Radio station: The Vault Radio$/, ['radio', 'vault']],
    [/^Locked radio tracks$/, ['radio', 'unlock']], [/^(Map regions uncovered|Named regions visited|Region left for the game)$/, ['fog']]];
  const COMP = [[/^Compendium: /, 'compendium'], [/^Map: every shop/, 'discovery'], [/^Challenges: /, 'challenges'], [/^Gym memberships/, 'gyms'],
    [/^Meditation spots/, 'activities'], [/^Robberies: /, 'robberies'], [/^Fencing: /, 'fencing'], [/^Activities: /, 'activities2'],
    [/^Basketball hoops/, 'hoops'], [/^Vehicle compendium/, 'vehicles'], [/^Optional tasks recorded/, 'sidemissions'], [/^Profile awards/, 'awards'],
    [/^Mod shop intros/, 'shopIntros'], [/^Shooting range rewards/, 'rangeRewards']];
  function where(c, d) {
    for (const k of ['money', 'ammo', 'stats', 'raw']) {
      const box = d[k];
      if (!box) continue;
      for (const [key, v] of Object.entries(box)) if (v === c) return {kind: k, path: [k, key]};
    }
    const l = String(c.label || '');
    for (const [re, p] of WORLD) if (re.test(l) && d.world && has(d.world, p)) return {kind: 'world', path: ['world', ...p]};
    for (const [re, k] of COMP) if (re.test(l) && d.completion && d.completion[k]) return {kind: 'completion', path: ['completion', k]};
    return {kind: '', path: null};
  }
  const has = (o, p) => p.reduce((x, k) => (x && typeof x === 'object' ? x[k] : undefined), o) !== undefined;

  // ---- the Extras edits, which the upstream list leaves out
  const WHO = {lucia: 'Lucia', jason: 'Jason'};
  const EXTRAS = {
    cooldowns: ['Encounters and waits (Extras)', 'check', x => [x.families === 'all' ? 'every encounter' : Array.isArray(x.families) ? `${x.families.length} encounter${x.families.length === 1 ? '' : 's'}` : '', x.groups ? 'place waits ended' : ''].filter(Boolean).join(', ') || 'reset'],
    missables: ['Missable clothes (Extras)', 'check', x => [x.yardSales ? 'yard sales reopened' : '', (x.prizes || []).length ? `${x.prizes.length} prize${x.prizes.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ') || 'on'],
    clock: ['Clock test (Extras)', 'spare', () => 'on'],
    tough: ['Tough lab (Extras)', 'spare', x => Object.keys(x).filter(k => k !== 'experimental').join(', ') || 'on'],
    radio: ['Car radio stations (Extras)', 'spare', x => { const c = Object.values(x.cars || {}); return `${c.length} car${c.length === 1 ? '' : 's'}: ${[...new Set(c)].map(st => globalThis.SGCarFun?.stationName(st) || st).join(', ')}`; }],
    modes: ['Game mode (Extras)', 'spare', x => T(globalThis.SGCarFun?.modeName(x.mode) || x.mode)],
    spec: ['Car spec test (Extras)', 'spare', x => `${Object.keys(x.cars || {}).length} car${Object.keys(x.cars || {}).length === 1 ? '' : 's'}`],
  };
  function extrasItems(d) {
    const out = [];
    for (const [k, [label, g, val]] of Object.entries(EXTRAS)) {
      const x = d.extras && d.extras[k];
      if (x) out.push({c: {label, plain: val(x)}, kind: 'extras', path: ['extras', k], grade: g});
    }
    for (const w of ['lucia', 'jason']) {
      (((d.extrasGameSlots || {})[w]) || []).forEach((e, i) => out.push({c: {label: `Forced look: outfit slot ${e.slot} (${WHO[w]}, Extras)`,
        plain: e.kits ? 'put back' : e.add ? 'vest added' : 'outfit swapped in'}, kind: 'extras', path: ['extrasGameSlots', w, i], grade: 'spare'}));
    }
    if (globalThis.SGBodyParts) out.push(...globalThis.SGBodyParts.items(d));   // a line for each part picked in Face and body
    return out;
  }

  // ---- taking one part out of the draft, and putting it back
  function take(d, path) {
    const last = path[path.length - 1], parents = [];
    let o = d;
    for (const k of path.slice(0, -1)) { parents.push([o, k]); o = o && o[k]; if (!o || typeof o !== 'object') return undefined; }
    let v;
    if (Array.isArray(o)) v = o.splice(last, 1)[0]; else { v = o[last]; delete o[last]; }
    // empty boxes go too (an empty {} or [] can still count as an edit somewhere), but never the draft's own top-level boxes
    for (let i = parents.length - 1; i >= 1; i--) {
      const [p, k] = parents[i], x = p[k];
      if (x && typeof x === 'object' && (Array.isArray(x) ? !x.length : !Object.keys(x).filter(y => y !== 'experimental').length)) delete p[k]; else break;
    }
    return v;
  }
  function put(d, path, v) {
    let o = d;
    for (let i = 0; i < path.length - 1; i++) {
      const k = path[i];
      if (!o[k] || typeof o[k] !== 'object') o[k] = typeof path[i + 1] === 'number' ? [] : {};
      o = o[k];
    }
    const last = path[path.length - 1];
    if (Array.isArray(o)) o.splice(Math.min(last, o.length), 0, v); else o[last] = v;
  }

  // ---- what the draft is now: Looks right is for exactly this
  const sig = file => { try { return JSON.stringify(H().draftList(H().draftOf(file))); } catch { return ''; } };
  const hold = file => !!file && on() && C.ok[file] !== sig(file);

  // ---- the list
  function html(list, s, d, fmt, dirty = true) {
    const h = H(), esc = h.esc;
    const items = list.map(c => ({c, ...where(c, d)})).concat(extrasItems(d));
    items.forEach(x => { x.g = grade(x); });
    C.items = items; C.file = s.file;
    const n = {safe: 0, check: 0, spare: 0};
    items.forEach(x => { n[x.g]++; });
    const order = ['spare', 'check', 'safe'];
    const sorted = items.map((x, i) => [x, i]).sort((a, b) => order.indexOf(a[0].g) - order.indexOf(b[0].g) || a[1] - b[1]);
    const tag = g => `<span class="risk ${GRADE[g][0]}">${h.sign(GRADE[g][0] === 'danger' ? 'caution' : GRADE[g][0])}${esc(T(GRADE[g][1]))}</span>`;
    const rm = T('Remove');
    const val = x => esc(x.kind === 'extras' ? x.c.plain : fmt(x.c));
    const rows = sorted.map(([x, i]) => `<li class="vv-rv-li vv-rv-${x.g}"><span class="vv-rv-l"><span>${esc(x.c.label || 'Change')}</span>${tag(x.g)}</span>
      <span class="vv-rv-v">${val(x)}${x.path ? ` <button type="button" class="btn small quiet vv-rv-x" data-rv="drop" data-i="${i}" aria-label="${esc(rm === 'Remove' ? `Remove ${x.c.label || 'this change'}` : `${rm}: ${x.c.label || ''}`)}">${esc(rm)}</button>` : ''}</span></li>`).join('');
    const sum = `${T(`${items.length} change${items.length === 1 ? '' : 's'}:`)} ` + order.filter(g => n[g]).map(g => `${n[g]} ${low(GRADE[g][1])}`).join(' · ');
    const held = dirty && hold(s.file);
    const gone = C.gone && C.gone.file === s.file ? `<li class="vv-rv-gone"><span>${esc(T('Removed:'))} ${esc(C.gone.label)}</span><button type="button" class="btn small" data-rv="back">${h.ic('restore')}${esc(T('Put it back'))}</button></li>` : '';
    const head = `<li class="vv-rv-head"><div><b>${esc(sum)}</b>${n.spare ? `<small>${esc(T('Changes marked Spare save first haven’t been proven on every save. Keep a backup.'))}</small>` : ''}${dirty ? '' : `<small class="vv-rv-hint">${esc(T('Already saved. Remove a change, then save again, and it comes out of this save before you send it.'))}</small>`}</div>
      ${held ? `<button type="button" class="btn primary small" data-rv="ok">${h.ic('save')}${esc(T('Looks right, save'))}</button>` : ''}
      <label class="vv-rv-always"><input type="checkbox" data-rv="always" ${on() ? 'checked' : ''}> ${esc(T('Always check before saving'))}</label></li>`;
    return `<ul class="review vv-rv" aria-label="${esc(T('Changes to check before saving'))}">${head}${gone}${rows}</ul>`;
  }

  function drop(i) {
    const x = C.items[i], h = H();
    if (!x || !x.path || !C.file) return;
    const d = h.draftOf(C.file), v = take(d, x.path);
    if (v === undefined) return;
    clearTimeout(C.timer);
    C.gone = {file: C.file, path: x.path, v, label: x.c.label || 'Change'};
    C.timer = setTimeout(() => { C.gone = null; h.redraw(); }, 15000);
    after(`Removed: ${x.c.label || 'Change'}`);
  }
  function back() {
    const g = C.gone, h = H();
    if (!g) return;
    put(h.draftOf(g.file), g.path, g.v);
    C.gone = null; clearTimeout(C.timer);
    after(`Put back: ${g.label}`);
  }
  function after(msg) {
    const h = H();
    h.redraw();
    try { globalThis.SGKeepDrafts && globalThis.SGKeepDrafts(); } catch { /* kept with the next change */ }
    h.toast(msg, 'ok');
  }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-rv]');
    if (!b || b.dataset.rv === 'always') return;
    e.preventDefault();
    const a = b.dataset.rv;
    if (a === 'drop') drop(+b.dataset.i);
    else if (a === 'back') back();
    else if (a === 'ok') {
      const f = C.file;
      if (!f) return;
      C.ok[f] = sig(f);
      const save = document.querySelector('#pending [data-act="save"]');
      if (save && !save.disabled) save.click(); else H().redraw();
    }
  });
  document.addEventListener('change', e => {
    const b = e.target.closest && e.target.closest('[data-rv="always"]');
    if (b) { setOn(b.checked); H().redraw(); }
  });

  globalThis.SGExtrasReview = {html, hold, grade, where, take, put, extrasItems, sig};
})();
