// Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
/* Tattoos from other characters, on the NPC swap page: every tattoo the game's other people wear, by character (GET
   /api/charlooks/npc-tattoos, engine/npctattoos.py), added with one press. A picked tattoo is a custom hash (part
   'overlay'), so it is written, listed and taken out as one; this file only fills in the hash. Hooks in app.js, marked
   EXTRAS: panelNpcSwap draws html(), onNpcSwap sends the 'ns-nt-' buttons to press(). */
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const MAX = 32;                                // engine charlookshash.MAX: custom hashes on one character in one edit
  const NONE = '?';                              // the filter for tattoos whose place nobody has read yet
  const R = {data: null, busy: false, failed: false, place: {}};
  const NOT_KNOWN = 'Place not known';

  async function load() {
    if (R.busy || R.data) return;
    R.busy = true; R.failed = false;
    try {
      const r = await H().api('/api/charlooks/npc-tattoos');
      if (!Array.isArray(r?.lucia) || !Array.isArray(r?.jason)) throw new Error('bad answer');
      R.data = r;
    } catch { R.failed = true; }
    R.busy = false;
    if (H().S.tab === 'npcswap') H().redraw();
  }
  const placeOf = t => t.place || NONE;
  // picked tattoos that go in the same place as another picked one, by the game's own category
  function clash(list, custom) {
    const cat = new Map(list.flatMap(c => c.tattoos.map(t => [t.hash, t]))), seen = {};
    for (const e of custom) { const t = cat.get(e.hash); if (t?.cat) (seen[t.cat] ||= []).push(t); }
    return Object.values(seen).filter(x => x.length > 1).map(x => x[0].place || NOT_KNOWN);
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
      const two = clash(list, custom), n = list.reduce((s, c) => s + c.tattoos.filter(t => picked.has(t.hash)).length, 0) && custom.filter(e => list.some(c => c.tattoos.some(t => t.hash === e.hash))).length;
      body = `<div class="nt-bar"><label class="nt-f"><span>${esc(T('Place on the body'))}</span><select data-nt-place data-who="${who}"><option value="">${esc(T('Anywhere'))}</option>${places.map(p => `<option value="${esc(p)}" ${p === want ? 'selected' : ''}>${esc(T(p === NONE ? NOT_KNOWN : p))}</option>`).join('')}</select></label>
          <span class="nt-n" role="status">${esc(n ? T(`${n} picked, written when you save`) : T('Nothing picked yet'))}</span>
          ${n ? `<button type="button" class="btn small quiet" data-act="ns-nt-none" data-who="${who}">${esc(T('Remove all'))}</button>` : ''}</div>
        ${two.length ? `<p class="note warn" role="status">${esc(T('Two picked tattoos go in the same place, so the game may show only one of them:'))} <b>${esc([...new Set(two)].map(T).join(', '))}</b></p>` : ''}
        ${full ? `<p class="note warn">${esc(T(`${MAX} is the most in one edit. Save, then add more.`))}</p>` : ''}
        <ul class="nt-cards" role="list">${list.map(card).join('')}</ul>`;
    }
    return `<details class="group ns-npct ns-fold" id="ns-npct" data-keep="nsNpctFold" ${S.keep?.nsNpctFold || document.body.classList.contains('vm-has') ? 'open' : ''}><summary class="ns-fold-h"><span class="icon" aria-hidden="true">${H().ic('chevron-down')}</span><h3>${esc(T('Tattoos from other characters'))}</h3><span class="risk experimental">${H().sign('caution')}${esc(T('Experimental'))}</span></summary>
      <div class="ns-fold-body"><p class="note">${esc(T(her ? 'Put the tattoos other characters wear on Lucia. Only tattoos the game made for her body are listed.' : 'Put the tattoos other characters wear on Jason. Only tattoos the game made for his body are listed.'))}</p>
      <div class="callout warn" role="note"><p>${esc(T('Not tested on a console by us. Each tattoo is written with the game’s own drawing data, but it may not show. Keep a backup. The game gives these tattoos no names and there are no pictures of them, so a small body shows where each one goes.'))}</p></div>
      ${on ? '' : `<p class="note">${esc(T('Turn on Experimental options at the top of this page to add a tattoo.'))}</p>`}
      ${body}</div></details>`;
  }

  // a = the button's data-act. ctx: {who, picked(): the custom hashes now, add(entry), drop(index)}
  async function press(a, b, {who, picked, add, drop}) {
    if (a === 'ns-nt-retry') { R.failed = false; await load(); return; }
    const list = R.data?.[who];
    if (!list) return;
    const known = h => list.some(c => c.tattoos.some(t => t.hash === h));
    const out = async hs => { for (let i = picked().length - 1; i >= 0; i--) if (hs.includes(picked()[i].hash)) await drop(i); };
    const put = async hs => { for (const hash of hs) if (!picked().some(e => e.hash === hash)) await add({part: 'overlay', hash}); };
    const has = h => picked().some(e => e.hash === h), focus = sel => document.querySelector(sel)?.focus({preventScroll: true});
    if (a === 'ns-nt-none') { await out(picked().map(e => e.hash).filter(known)); focus('[data-nt-place]'); return; }
    if (a === 'ns-nt-pick') {
      const h = b.dataset.hash;
      if (!known(h)) return;
      await (has(h) ? out([h]) : put([h]));
      focus(`[data-act="ns-nt-pick"][data-hash="${h}"]`);
      return;
    }
    if (a === 'ns-nt-all') {
      const c = list.find(x => x.name === b.dataset.name), hs = c?.tattoos.map(t => t.hash) || [];
      await (hs.every(has) ? out(hs) : put(hs));
      if (c) focus(`[data-act="ns-nt-all"][data-name="${CSS.escape(c.name)}"]`);
    }
  }
  document.addEventListener('change', e => {
    const el = e.target;
    if (!el.matches?.('[data-nt-place]')) return;
    R.place[el.dataset.who] = el.value;
    H().redraw();
    document.querySelector('[data-nt-place]')?.focus({preventScroll: true});
  });
  globalThis.SGExtrasNpcTattoos = {html, press};
})();
