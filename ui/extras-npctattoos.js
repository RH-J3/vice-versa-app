// Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
/* Tattoos from other characters, on the NPC swap page, added with one press. Two ways to look: by place on the body, every
   tattoo of the game's files that no parlour sells (GET /api/charlooks/npc-tattoos-all, engine/npctattoolist.py), and by
   character, the ones whose wearer is known (GET /api/charlooks/npc-tattoos, engine/npctattoos.py). A picked tattoo is a
   custom hash (part 'overlay'), so it is written, listed and taken out as one; this file only fills in the hash. Hooks in
   app.js, marked EXTRAS: panelNpcSwap draws html(), onNpcSwap sends the 'ns-nt-' buttons to press(). What only changes the
   view (data-nt-do, the search, the place) is handled here. */
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const MAX = 32;                                // engine charlookshash.MAX: custom hashes on one character in one edit
  const NONE = '?';                              // the filter for tattoos whose place nobody has read yet
  const PAGE = 48;
  const NOT_KNOWN = 'Place not known';
  // the parts of the body to pick from, in the order the list has them. The first that fits a place's name takes it
  const AREAS = [['head', 'Head and neck', /neck|head/i], ['legs', 'Legs', /thigh|calf|legs?\b/i], ['back', 'The back', /back/i], ['torso', 'Front of the body', /chest|belly|ribs|torso/i],
    ['armL', 'Left arm', /^left/i], ['armR', 'Right arm', /^right/i], [NONE, NOT_KNOWN, /^$/]];
  const ORDER = ['head', 'torso', 'back', 'armL', 'armR', 'legs', NONE];
  const R = {data: null, all: null, busy: false, failed: false, place: {}, view: 'place', area: '', spot: '', q: '', limit: PAGE, open: new Set()};
  const areaOf = place => AREAS.find(([, , re]) => re.test(place))?.[0] || NONE;

  async function load() {
    if (R.busy || R.data) return;
    R.busy = true; R.failed = false;
    try {
      const [r, all] = await Promise.all(['/api/charlooks/npc-tattoos', '/api/charlooks/npc-tattoos-all'].map(u => H().api(u)));
      if (![r, all].every(x => Array.isArray(x?.lucia) && Array.isArray(x?.jason)) || !Array.isArray(all.places)) throw new Error('bad answer');
      const areas = all.places.map(areaOf);
      const full = list => list.map(d => ({...d, place: all.places[d.at] || '', area: areas[d.at] || NONE, all: [d.hash, ...d.more.map(m => m[1])]}))
        .sort((a, b) => ORDER.indexOf(a.area) - ORDER.indexOf(b.area) || a.at - b.at || a.n - b.n);
      R.all = {lucia: full(all.lucia), jason: full(all.jason)};
      R.data = r;
    } catch { R.failed = true; }
    R.busy = false;
    if (H().S.tab === 'npcswap') H().redraw();
  }
  const placeOf = t => t.place || NONE;
  // picked tattoos that go in the same place as another picked one, by the game's own category
  function clash(who, custom) {
    const cat = new Map([...R.all[who].flatMap(d => d.all.map(h => [h, d])), ...R.data[who].flatMap(c => c.tattoos.map(t => [t.hash, t]))]), seen = {};
    for (const e of custom) { const t = cat.get(e.hash); if (t?.cat) (seen[t.cat] ||= []).push(t); }
    return Object.values(seen).filter(x => x.length > 1).map(x => x[0].place || NOT_KNOWN);
  }

  const known = (who, h) => R.data[who].some(c => c.tattoos.some(t => t.hash === h)) || R.all[who].some(d => d.all.includes(h));
  const nameOf = d => `${H().T(d.place || NOT_KNOWN)} ${d.n}`;

  // by place: the designs of one part of the body (or all), a page at a time
  function byPlace(who, on, custom) {
    const {esc, T} = H(), list = R.all[who], picked = new Set(custom.map(e => e.hash)), full = custom.length >= MAX;
    const isIn = d => d.all.some(h => picked.has(h)), mine = list.filter(isIn), count = {};
    for (const d of list) count[d.area] = (count[d.area] || 0) + 1;
    if (R.area === 'picked' && !mine.length) R.area = '';
    const here = R.area === 'picked' ? mine : R.area ? list.filter(d => d.area === R.area) : list;
    const spots = [...new Set(here.map(d => d.place))], spot = spots.includes(R.spot) ? R.spot : '';
    const q = R.q.trim().toLowerCase().replace(/\s+/g, ' '), code = q.replace(/^0x/, '');
    const show = here.filter(d => (!spot || d.place === spot) && (!q || nameOf(d).toLowerCase().includes(q) || `${d.place} ${d.n}`.toLowerCase().includes(q)
      || d.who.some(w => w.toLowerCase().includes(q)) || (/^[0-9a-f]{3,8}$/.test(code) && d.all.some(h => h.startsWith(code)))));
    const chip = (k, name, n) => `<button type="button" class="nt-chip" data-nt-do="area" data-k="${esc(k)}" aria-pressed="${R.area === k}">${esc(T(name))} <span data-no-i18n>${n}</span></button>`;
    const item = d => {
      const has = isIn(d), now = d.all.find(h => picked.has(h)) || d.hash, open = R.open.has(d.hash), name = nameOf(d), id = `nt-v-${d.hash}`;
      const ver = (label, h) => `<button type="button" class="nt-chip" id="nt-h-${h}" data-act="ns-nt-pick" data-who="${who}" data-hash="${h}" aria-pressed="${picked.has(h)}" aria-label="${esc(`${name}: ${label}`)}" ${on && (picked.has(h) || has || !full) ? '' : 'disabled'}>${esc(label)}</button>`;
      return `<li class="nt-d${has ? ' is-in' : ''}"><div class="nt-row">${globalThis.SGExtrasTattoos?.placeFigure(who, d.place) || ''}<span class="nt-place"><b>${esc(name)}</b><code data-no-i18n>${esc(now.toUpperCase())}</code>${d.who.length ? `<small>${esc(T('Worn by'))} <span data-no-i18n>${esc(d.who.join(', '))}</span></small>` : ''}</span>
        <button type="button" class="btn small${has ? ' is-on' : ''}" id="nt-b-${d.hash}" data-act="ns-nt-pick" data-main data-who="${who}" data-hash="${now}" aria-pressed="${has}" aria-label="${esc(`${name} ${now.toUpperCase()}`)}" ${on && (has || !full) ? '' : 'disabled'}>${esc(T(has ? 'Added' : 'Add'))}</button></div>
        ${d.more.length ? `<button type="button" class="nt-more" data-nt-do="open" data-k="${d.hash}" aria-expanded="${open}" aria-controls="${id}">${H().ic('chevron-down')}${esc(T(d.more.length === 1 ? '1 other version' : `${d.more.length} other versions`))}</button>
        <div class="nt-vers" id="${id}" ${open ? '' : 'hidden'}>${open ? `<p class="note">${esc(T('The same tattoo with another number in the game’s files. We don’t know yet what the number changes.'))}</p>${ver(T('Standard'), d.hash)}${d.more.map(([n, h]) => ver(n, h)).join('')}` : ''}</div>` : ''}</li>`;
    };
    return `<div class="nt-chips" role="group" aria-label="${esc(T('Part of the body'))}">${chip('', 'All', list.length)}${ORDER.filter(k => count[k]).map(k => chip(k, AREAS.find(a => a[0] === k)[1], count[k])).join('')}${mine.length ? chip('picked', 'Picked', mine.length) : ''}</div>
      <div class="nt-bar"><label class="nt-f"><span>${esc(T('Exact place'))}</span><select data-nt-spot><option value="">${esc(T('Anywhere'))}</option>${spots.filter(Boolean).map(p => `<option value="${esc(p)}" ${p === spot ? 'selected' : ''}>${esc(T(p))}</option>`).join('')}</select></label>
        <label class="nt-f nt-q"><span>${esc(T('Search'))}</span><input type="search" id="nt-q" data-nt-q value="${esc(R.q)}" placeholder="${esc(T('Place, person or code'))}" autocomplete="off" spellcheck="false"></label>
        <span class="nt-n" role="status">${esc(T(show.length === 1 ? '1 tattoo' : `${show.length} tattoos`))}</span></div>
      ${show.length ? `<ul class="nt-grid" role="list">${show.slice(0, R.limit).map(item).join('')}</ul>` : `<p class="note">${esc(T('Nothing found. Try another word, or press All.'))}</p>`}
      ${show.length > R.limit ? `<p class="nt-foot"><button type="button" class="btn" data-nt-do="page">${esc(T('Show more'))}</button> <span class="note">${esc(T(`${R.limit} of ${show.length}`))}</span></p>` : ''}`;
  }

  function html({who, on, custom, face}) {
    const {esc, T, S} = H(), her = who === 'lucia';
    let body;
    if (R.failed) body = `<p class="note warn">${esc(T('The tattoo list couldn’t be read.'))}</p><button type="button" class="btn small" data-act="ns-nt-retry" data-who="${who}" ${on ? '' : 'disabled'}>${esc(T('Try again'))}</button>`;
    else if (!R.data) { load(); body = `<p class="note" role="status">${esc(T('Loading…'))}</p>`; }
    else {
      const list = R.data[who], picked = new Set(custom.map(e => e.hash)), full = custom.length >= MAX;
      const places = [...new Set(list.flatMap(c => c.tattoos.map(placeOf)))].sort((a, b) => (a === NONE) - (b === NONE) || a.localeCompare(b));
      const want = places.includes(R.place[who]) ? R.place[who] : '';
      const row = (c, t) => {
        const has = picked.has(t.hash), name = T(t.place || NOT_KNOWN);
        return `<li>${globalThis.SGExtrasTattoos?.placeFigure(who, t.place) || ''}<span class="nt-place"><b>${esc(name)}</b><code data-no-i18n>${esc(t.hash.toUpperCase())}</code></span>
          <button type="button" class="btn small${has ? ' is-on' : ''}" data-act="ns-nt-pick" data-who="${who}" data-hash="${t.hash}" aria-pressed="${has}" aria-label="${esc(`${c.name}: ${name} ${t.hash.toUpperCase()}`)}" ${on && (has || !full) ? '' : 'disabled'}>${esc(T(has ? 'Added' : 'Add'))}</button></li>`;
      };
      const card = c => {
        const show = c.tattoos.filter(t => !want || placeOf(t) === want), left = c.tattoos.filter(t => !picked.has(t.hash)).length;
        if (!show.length) return '';
        const letter = `<span class="nt-letter" aria-hidden="true" data-no-i18n>${esc(c.name[0])}</span>`;
        return `<li class="nt-card"><div class="nt-who">${c.model && face ? face({name: c.name, model: c.model}, letter) : letter}<h4 data-no-i18n>${esc(c.name)}</h4>
          ${!want && c.tattoos.length > 1 ? `<button type="button" class="btn small quiet" data-act="ns-nt-all" data-who="${who}" data-name="${esc(c.name)}" ${on && (!left || custom.length + left <= MAX) ? '' : 'disabled'}>${esc(left ? T(`Add all ${c.tattoos.length}`) : T('Remove all'))}</button>` : ''}</div>
          <ul class="nt-list" role="list">${show.map(t => row(c, t)).join('')}</ul></li>`;
      };
      const two = clash(who, custom), n = custom.filter(e => known(who, e.hash)).length;
      const see = (k, name) => `<button type="button" class="nt-chip" data-nt-do="view" data-k="${k}" aria-pressed="${R.view === k}">${esc(T(name))}</button>`;
      const chars = () => `<div class="nt-bar"><label class="nt-f"><span>${esc(T('Place on the body'))}</span><select data-nt-place data-who="${who}"><option value="">${esc(T('Anywhere'))}</option>${places.map(p => `<option value="${esc(p)}" ${p === want ? 'selected' : ''}>${esc(T(p === NONE ? NOT_KNOWN : p))}</option>`).join('')}</select></label></div>
        <ul class="nt-cards" role="list">${list.map(card).join('')}</ul>`;
      body = `<div class="nt-bar nt-top"><div class="nt-chips" role="group" aria-label="${esc(T('Sort the tattoos'))}">${see('place', 'By body place')}${see('who', 'By character')}</div>
          <span class="nt-n" role="status">${esc(n ? T(`${n} picked, written when you save`) : '')}</span>
          ${n ? `<button type="button" class="btn small quiet" data-act="ns-nt-none" data-who="${who}">${esc(T('Remove all'))}</button>` : ''}</div>
        ${two.length ? `<p class="note warn" role="status">${esc(T('Two picked tattoos go in the same place, so the game may show only one of them:'))} <b>${esc([...new Set(two)].map(T).join(', '))}</b></p>` : ''}
        ${full ? `<p class="note warn">${esc(T(`${MAX} is the most in one edit. Save, then add more.`))}</p>` : ''}
        ${R.view === 'place' ? byPlace(who, on, custom) : chars()}`;
    }
    return `<details class="group ns-npct ns-fold" id="ns-npct" data-keep="nsNpctFold" ${S.keep?.nsNpctFold || document.body.classList.contains('vm-has') ? 'open' : ''}><summary class="ns-fold-h"><span class="icon" aria-hidden="true">${H().ic('chevron-down')}</span><h3>${esc(T('Tattoos from other characters'))}</h3><span class="risk experimental">${H().sign('caution')}${esc(T('Experimental'))}</span></summary>
      <div class="ns-fold-body"><div class="callout warn" role="note"><p>${esc(T(`Tattoos from the game’s files that no parlour sells, for ${her ? 'Lucia' : 'Jason'}’s body. Not tested on a console by us, so one may not show: keep a backup. There are no names or pictures of them yet. The small body shows where each one goes.`))}</p></div>
      ${on ? '' : `<p class="note">${esc(T('Turn on Experimental options at the top of this page to add a tattoo.'))}</p>`}
      ${body}</div></details>`;
  }

  // a = the button's data-act. ctx: {who, picked(): the custom hashes now, add(entry), drop(index)}
  async function press(a, b, {who, picked, add, drop}) {
    if (a === 'ns-nt-retry') { R.failed = false; await load(); return; }
    const list = R.data?.[who];
    if (!list) return;
    const out = async hs => { for (let i = picked().length - 1; i >= 0; i--) if (hs.includes(picked()[i].hash)) await drop(i); };
    const put = async hs => { for (const hash of hs) if (!picked().some(e => e.hash === hash)) await add({part: 'overlay', hash}); };
    const has = h => picked().some(e => e.hash === h), focus = sel => document.querySelector(sel)?.focus({preventScroll: true});
    if (a === 'ns-nt-none') { await out(picked().map(e => e.hash).filter(h => known(who, h))); focus('[data-nt-do="view"]'); return; }
    if (a === 'ns-nt-pick') {
      const h = b.dataset.hash;
      if (!known(who, h)) return;
      const id = b.id, d = R.all[who].find(x => x.all.includes(h));
      if (has(h)) await out([h]);
      else { await out(d ? d.all : []); await put([h]); }        // one version of a tattoo at a time
      focus(id ? `#${id}` : `[data-act="ns-nt-pick"][data-hash="${h}"]`);
      return;
    }
    if (a === 'ns-nt-all') {
      const c = list.find(x => x.name === b.dataset.name), hs = c?.tattoos.map(t => t.hash) || [];
      await (hs.every(has) ? out(hs) : put(hs));
      if (c) focus(`[data-act="ns-nt-all"][data-name="${CSS.escape(c.name)}"]`);
    }
  }
  function again(sel, at) {
    H().redraw();
    const e = document.querySelector(sel);
    e?.focus({preventScroll: true});
    if (at != null) e?.setSelectionRange?.(at, at);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-nt-do]');
    if (!b) return;
    const {ntDo: a, k} = b.dataset, first = R.limit;
    if (a === 'open') { if (!R.open.delete(k)) R.open.add(k); }
    else if (a === 'page') R.limit += PAGE;
    else { if (a === 'view') R.view = k; else { R.area = k; R.spot = ''; } R.limit = PAGE; }
    again(a === 'page' ? `.nt-grid > :nth-child(${first + 1}) button:not(:disabled)` : `[data-nt-do="${a}"][data-k="${CSS.escape(k)}"]`);
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.matches?.('[data-nt-place]')) { R.place[el.dataset.who] = el.value; again('[data-nt-place]'); }
    else if (el.matches?.('[data-nt-spot]')) { R.spot = el.value; R.limit = PAGE; again('[data-nt-spot]'); }
  });
  let wait = 0;
  document.addEventListener('input', e => {
    const el = e.target;
    if (!el.matches?.('[data-nt-q]')) return;
    R.q = el.value; R.limit = PAGE;
    clearTimeout(wait);
    if (!e.isComposing) wait = setTimeout(() => { if (document.activeElement === el) again('[data-nt-q]', el.selectionStart); else H().redraw(); }, 180);
  });
  globalThis.SGExtrasNpcTattoos = {html, press};
})();
