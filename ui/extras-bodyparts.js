// Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
/* Face and body, a tab of its own beside Body shape and Play as: every part of Lucia and of Jason by itself, with pictures.
   A row of parts across the top, the choices of the open one below it. One tap picks, the same tap again takes the pick back.
   Nothing is kept twice: what the Barber or Eye colour already do is picked into their own drafts (d.barber, d.eyeColour), and
   only the rest goes into d.extras.bodyparts = {experimental: true, who: {part: piece or 'none'}} (engine/bodyparts.py). What the
   save has now and what there is comes from GET /api/extras/read?what=bodyparts.
   Hooks, marked EXTRAS: app.js draws panel() and counts with count(), extras-main.js sends the draft, extras-review.js lists
   items(). Parts with a page of their own (hair, nails, piercings, the whole face ...) are doors to it. */
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const WHO = ['lucia', 'jason'], NAME = {lucia: 'Lucia', jason: 'Jason'}, OWN = {lucia: 'Lucia’s own', jason: 'Jason’s own'};
  const BARE = {beard: 'beard_none', grillz: 'teeth_mr1_000'};                 // what it looks like without one
  const BARBER = new Set(['brows', 'lashes', 'beard', 'beardColour']);       // parts the Barber has a draft for
  const COLOURS = new Set(['browColour', 'beardColour']);
  const ORDER = ['eyes', 'brows', 'browColour', 'lashes', 'lowerLashes', 'beard', 'beardColour', 'teeth', 'grillz', 'chestHair', 'bodyHair', 'armpitHair', 'legHair'];
  const NOTE = {
    eyes: 'The same eyes as in the Barber and Tools & hair. More colours don’t fit their own eyes.',
    browColour: 'The colours people in the game have. The swatches are close, not exact.',
    beardColour: 'The colours people in the game have. The swatches are close, not exact.',
    lowerLashes: 'A second row, under the eye. Most people in the game have none.',
    teeth: 'You see them when they talk or smile.',
    grillz: 'Worn over the teeth. You see them when he talks or smiles.',
    ...Object.fromEntries(['chestHair', 'bodyHair', 'armpitHair', 'legHair'].map(k => [k, 'You only see it where the clothes leave it bare. The pictures are drawn from the names.']))};
  // what has a page of its own: [name, what it says, picture, where it is]
  const DOORS = [
    ['Hair', 'Hairstyle and colour', 'door_hair', {tab: 'wardrobe', wd: 'barber'}],
    ['Whole face', 'Play as somebody else', 'door_face', {tab: 'npcswap'}],
    ['Tattoos', 'The parlours’ list', 'door_tattoos', {tab: 'wardrobe', wd: 'clothing', cat: 'tattoos'}],
    ['Makeup and nails', 'In Clothing & style', 'door_nails', {tab: 'wardrobe', wd: 'clothing', cat: 'cosmetics'}],
    ['Piercings', 'In Play as', 'door_piercings', {tab: 'npcswap', find: 'Body piercings'}],
    ['Body shape', 'Weight, muscle and skin', 'door_shape', {tab: 'body'}]];
  const R = {kind: {}, group: {}, q: '', data: new WeakMap()};

  const T = s => H().T(s), esc = s => H().esc(s), ic = n => H().ic(n), keys = Object.keys;
  const whoNow = () => H().S.wd.who === 'jason' ? 'jason' : 'lucia';
  // the Experimental options switch: Wardrobe and gear's own (app.js wdExp)
  function exp() { const on = H().S.wd.exp; if (on != null) return on; try { return localStorage.getItem('sg-wardrobe-experimental') === '1'; } catch { return false; } }

  // ---------------------------------------------------------------- what the save has and what there is
  function data(file) {
    const it = H().S.items[file];                                            // (read again whenever the looks are)
    if (!it || it.failed) return undefined;
    if (!R.data.has(it)) {
      const done = v => { R.data.set(it, v); if (H().S.tab === 'bodyparts') H().redraw(); };
      R.data.set(it, undefined);
      H().api('/api/extras/read?what=bodyparts&file=' + encodeURIComponent(file)).then(v => done(v?.kinds ? v : {failed: true}), () => done({failed: true}));
    }
    return R.data.get(it);
  }
  // a colour only the Barber has: his own two shades for it
  const swatch = (file, id) => (H().S.items[file]?.barber?.swatches?.[id] || []).filter(Boolean).join(' ');
  // the parts of one of them: [{kind, name, none: may it be left out, now, rows}]
  function parts(file, w) {
    const D = data(file), out = [];
    if (!D || D.failed) return out;
    const eyes = H().S.items[file]?.eyeColour?.[w];
    for (const k of ORDER) {
      if (k === 'eyes') {
        if (eyes?.on && eyes.offer?.length) out.push({kind: k, name: 'Eyes', now: eyes.current || null,
          rows: eyes.offer.map(o => ({id: o.hash, name: o.label, pic: 'eyes_' + o.hash}))});
        continue;
      }
      const rows = D[w].rows[k], K = D.kinds.find(x => x[0] === k);
      if (rows && K) out.push({kind: k, name: K[1], none: K[2], now: D[w].now[k] ?? null, rows: rows.map(r => r.pic ? r : {...r, pic: swatch(file, r.barber)})});
    }
    return out;
  }

  // ---------------------------------------------------------------- the picks
  function picked(d, w, P) {
    if (P.kind === 'eyes') return d.eyeColour?.[w]?.kit || '';
    const b = BARBER.has(P.kind) && d.barber?.[w]?.[P.kind];
    return b ? P.rows.find(r => r.barber === b)?.id || '' : d.extras?.bodyparts?.[w]?.[P.kind] || '';
  }
  const tidy = (box, k, w) => { if (box[k] && w in box[k] && !keys(box[k][w]).length) delete box[k][w]; if (box[k] && !WHO.some(v => box[k][v])) delete box[k]; };
  function drop(d, w, k) {
    if (k === 'eyes') { if (d.eyeColour) { delete d.eyeColour[w]; tidy(d, 'eyeColour', w); } return; }
    if (BARBER.has(k) && d.barber?.[w]) { delete d.barber[w][k]; tidy(d, 'barber', w); }
    if (d.extras?.bodyparts?.[w]) { delete d.extras.bodyparts[w][k]; tidy(d.extras, 'bodyparts', w); }
  }
  // a look without hair takes no Barber pick before a hairstyle (engine/barber.py): the piece itself is written instead
  const bald = (file, w) => !!H().S.items[file]?.barber?.characters?.find(c => c.key === w)?.bald;
  function pick(file, w, P, id) {
    const d = H().draftOf(file), r = P.rows.find(x => x.id === id);
    drop(d, w, P.kind);
    if (id === (P.now || 'none') || !(r || (id === 'none' && P.none))) return false;       // what it has already: nothing to write
    if (P.kind === 'eyes') (d.eyeColour ||= {})[w] = {kit: id};
    else if (r?.barber && (!bald(file, w) || r.group === 'Story')) ((d.barber ||= {})[w] ||= {})[P.kind] = r.barber;
    else (((d.extras ||= {}).bodyparts ||= {experimental: true})[w] ||= {})[P.kind] = id;
    return true;
  }
  // a pick made in the Barber after one here for the same part: the later one counts
  function settle(d) {
    for (const w of WHO) for (const k of BARBER) if (d.barber?.[w]?.[k] && d.extras?.bodyparts?.[w]?.[k]) { delete d.extras.bodyparts[w][k]; tidy(d.extras, 'bodyparts', w); }
    return d;
  }
  const own = d => WHO.reduce((n, w) => n + keys(settle(d).extras?.bodyparts?.[w] || {}).length, 0);
  // every pick the page shows, whoever's draft it is in
  const count = d => own(d) + WHO.reduce((n, w) => n + (d.eyeColour?.[w]?.kit ? 1 : 0) + keys(d.barber?.[w] || {}).filter(k => BARBER.has(k)).length, 0);

  // ---------------------------------------------------------------- words
  const nameOf = (r, w) => r.own || r.name === 'Own' ? T(OWN[w]) : r.called ? T(r.called) : T(r.name) + (r.n ? ' ' + r.n : '');
  const moreOf = r => (r.more || '').split('|').filter(Boolean).map(x => /^\d+$/.test(x) ? T(`Length ${x}`) : T(x)).join(' · ');
  const sayId = (P, id, w) => { if (id === 'none') return T(P.kind === 'beard' ? 'Clean-shaven' : 'None'); const r = P.rows.find(x => x.id === id); return r ? nameOf(r, w) + (P.kind === 'grillz' ? ', ' + moreOf(r) : '') : T('Another person’s'); };
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const KINDNAME = k => ({eyes: 'Eyes', brows: 'Eyebrows', browColour: 'Eyebrow colour', lashes: 'Eyelashes', lowerLashes: 'Lower lashes', beard: 'Beard', beardColour: 'Beard colour', teeth: 'Teeth',
    grillz: 'Grillz', chestHair: 'Chest hair', bodyHair: 'Body hair', armpitHair: 'Armpit hair', legHair: 'Leg hair'})[k] || k;
  // Check before saving (ui/extras-review.js): one line for each pick of our own; the Barber's and the eyes' are listed as theirs
  function items(d) {
    const file = H().S.slot, out = [];
    for (const w of WHO) for (const [k, id] of Object.entries(settle(d).extras?.bodyparts?.[w] || {})) {
      const P = parts(file, w).find(x => x.kind === k);
      out.push({c: {label: T(`${T(KINDNAME(k))} (${NAME[w]})`), plain: P ? sayId(P, id, w) : id === 'none' ? T('None') : id}, kind: 'extras', path: ['extras', 'bodyparts', w, k], grade: 'spare'});
    }
    return out;
  }

  // ---------------------------------------------------------------- drawing
  const HEX = /^#[0-9a-f]{6}$/;
  // a colour as a lock of hair: the shade the piece starts from, and the lighter one it goes to
  function lock(a, b) {
    const line = (y, c, o) => `<path d="M-6 ${y}C14 ${y - 13} 40 ${y + 15} 70 ${y - 4}" fill="none" stroke="${c}" stroke-width="3.2" stroke-linecap="round" opacity="${o}"/>`;
    return `<svg class="bp-lock" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="64" height="64" fill="${a}"/>${[4, 13, 22, 31, 40, 49, 58, 67].map((y, i) => line(y, i % 2 ? b : '#000000', i % 2 ? .75 : .2)).join('')}<rect width="64" height="64" fill="url(#bp-shine)"/></svg>`;
  }
  const SHINE = '<svg class="bp-defs" width="0" height="0" aria-hidden="true"><defs><linearGradient id="bp-shine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".26"/><stop offset=".5" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity=".3"/></linearGradient></defs></svg>';
  function pic(r) {
    const [a, b] = (r?.pic || '').split(' ');
    if (HEX.test(a)) return lock(a, HEX.test(b) ? b : a);
    return r?.pic ? `<img src="art/parts/${esc(r.pic.replace('~', ''))}.webp" alt="" width="240" height="240" loading="lazy" decoding="async">` : `<span class="bp-nopic">${ic('user')}</span>`;
  }
  // '~': no public 3D file of this piece, so the picture is the nearest one's or made from its name
  const like = r => (r?.pic || '')[0] === '~';
  const LIKE = '≈ No public 3D file has this one, so its picture is made from its name. In the game it can look a little different.';
  const hits = (P, r, w, q) => !q || q.every(x => plain([T(P.name), P.name, nameOf(r, w), r.name, r.n || '', moreOf(r), r.more || '', T(r.group || ''), r.group || ''].join(' ')).includes(x));

  function tile(P, r, w, at) {
    const id = r ? r.id : 'none', on = at.pick === id, now = (P.now || 'none') === id, name = r ? nameOf(r, w) : sayId(P, 'none', w), more = r ? moreOf(r) : '';
    return `<li><button type="button" class="bp-tile${on ? ' is-on' : ''}${now ? ' is-now' : ''}${r ? '' : ' is-none'}" data-act="bp-pick" data-part="${P.kind}" data-id="${esc(id)}" aria-pressed="${on}"${at.off ? ' aria-disabled="true"' : ''}>
      <span class="bp-pic" aria-hidden="true">${r ? pic(r) : BARE[P.kind] ? pic({pic: BARE[P.kind]}) : `<span class="bp-nopic">${ic('x')}</span>`}</span>
      <span class="bp-txt"><b data-no-i18n>${esc(name)}</b>${more ? `<small data-no-i18n>${esc(more)}</small>` : ''}${now ? `<em>${esc(T('Now'))}</em>` : ''}</span>${on ? `<span class="bp-tick" aria-hidden="true">${ic('check')}</span>` : like(r) ? '<span class="bp-like" aria-hidden="true">≈</span>' : ''}</button></li>`;
  }
  function wall(P, rows, w, at, none) {
    return `<ul class="bp-grid${COLOURS.has(P.kind) ? ' is-colours' : ''}" role="list">${none ? tile(P, null, w, at) : ''}${rows.map(r => tile(P, r, w, at)).join('')}</ul>`;
  }
  function open(P, w, d, on) {
    const at = {pick: picked(d, w, P), off: !on}, now = P.now || (P.none ? 'none' : '');
    const groups = [...new Set(P.rows.map(r => r.group).filter(Boolean))], g = groups.includes(R.group[P.kind]) ? R.group[P.kind] : '';
    const rows = P.rows.filter(r => !g || r.group === g);
    const chip = (v, t, n) => `<button type="button" class="bp-chip" data-act="bp-group" data-part="${P.kind}" data-id="${esc(v)}" aria-pressed="${v === g}">${esc(T(t))} <span class="n">${n}</span></button>`;
    return `<section class="bp-part" aria-labelledby="bp-h"><div class="bp-head"><h3 id="bp-h">${esc(P.name)}</h3>
        <p class="bp-is">${now ? `<span>${esc(T('Now:'))}</span> <b data-no-i18n>${esc(sayId(P, now, w))}</b>` : ''}${at.pick ? ` <span class="bp-arrow" aria-hidden="true">→</span> <b class="bp-new" data-no-i18n>${esc(sayId(P, at.pick, w))}</b>
          <button type="button" class="btn small quiet" data-act="bp-drop" data-part="${P.kind}">${ic('restore')}${esc(T('Undo'))}</button>` : ''}</p>
        ${NOTE[P.kind] ? `<p class="bp-note">${esc(NOTE[P.kind])}</p>` : ''}</div>
      ${groups.length > 1 ? `<div class="bp-chips" role="group" aria-label="${esc(T('Show'))}">${chip('', 'All', P.rows.length)}${groups.map(x => chip(x, x, P.rows.filter(r => r.group === x).length)).join('')}</div>` : ''}
      ${wall(P, rows, w, at, P.none && !g)}${rows.some(like) ? `<p class="bp-note">${esc(LIKE)}</p>` : ''}</section>`;
  }
  function found(all, w, d, on, q) {
    const got = all.map(P => [P, P.rows.filter(r => hits(P, r, w, q))]).filter(([, rows]) => rows.length);
    if (!got.length) return `<p class="note bp-empty" role="status">${esc(T('Nothing matches that search.'))}</p>`;
    return got.map(([P, rows]) => `<section class="bp-part"><div class="bp-head"><h3>${esc(P.name)} <span class="n">${rows.length}</span></h3></div>${wall(P, rows, w, {pick: picked(d, w, P), off: !on}, false)}</section>`).join('');
  }

  function panel(s) {
    const h = H(), w = whoNow(), d = settle(h.draftOf(s.file)), D = data(s.file), on = exp();
    const wrap = x => `<div class="bp-page" data-bp-file="${esc(s.file)}">${SHINE}<div class="section-head"><h2>Face and body</h2></div>${x}</div>`;
    const who = `<div class="bp-who" role="group" aria-label="${esc(T('Character'))}">${WHO.map(k => `<button type="button" class="bp-who-b" data-act="bp-who" data-id="${k}" aria-pressed="${k === w}"><img src="art/${k}-avatar-256.webp" alt="" width="64" height="64" decoding="async"><b data-no-i18n>${NAME[k]}</b>${n(d, k)}</button>`).join('')}</div>`;
    if (!D) return wrap(who + `<div class="loading" role="status">${esc(T('Reading this save…'))}</div>`);
    if (D.failed) return wrap(who + `<div class="callout">${esc(T('The parts can’t be read in this save.'))}</div><button type="button" class="btn small" data-act="bp-again">${esc(T('Try again'))}</button>`);
    if (D[w].why) return wrap(who + `<div class="callout warn"><strong>${esc(T(w === 'jason' ? 'Jason has no face in this save.' : 'Lucia has no face in this save.'))}</strong> <span>${esc(T('Give them one first: their own look, or somebody else’s. Then the parts can be picked here.'))}</span></div>
      <button type="button" class="btn small primary" data-act="bp-face">${esc(T('Open Play as'))}</button>`);
    const all = parts(s.file, w), P = all.find(x => x.kind === R.kind[w]) || all.find(x => x.kind === 'brows') || all[0], q = plain(R.q).split(/\s+/).filter(Boolean), mine = all.filter(x => picked(d, w, x));
    const gate = `<div class="ga-exp-top wd-exp-top bp-exp${on ? ' is-on' : ''}"><label class="toggle exp-switch"><input type="checkbox" role="switch" data-wd-exp aria-describedby="bp-exp-help" ${on ? 'checked' : ''}><span class="track" aria-hidden="true"></span> ${h.sign('caution')}<strong>Experimental options</strong></label>
      <p class="note" id="bp-exp-help">${esc(on ? 'Not tested on a console yet. The game may not show a part. Keep a backup of your save.' : 'Turn on Experimental options to pick a part. Not tested on a console yet, so keep a backup of your save.')}</p></div>`;
    const cell = x => { const id = picked(d, w, x), r = x.rows.find(y => y.id === (id || x.now)), none = !r && (id === 'none' || !x.now);
      return `<li><button type="button" class="bp-kind${x === P && !q.length ? ' is-open' : ''}${id ? ' has-pick' : ''}" data-act="bp-kind" data-id="${x.kind}" aria-pressed="${x === P && !q.length}"><span class="bp-kpic${none ? ' is-none' : ''}" aria-hidden="true">${pic(r || x.rows[0])}</span>
        <span class="bp-kname">${esc(x.name)}</span><span class="n" data-no-i18n>${x.rows.length}</span></button></li>`; };
    const door = ([name, say, p, go], i) => `<li><button type="button" class="bp-kind is-door" data-act="bp-door" data-id="${i}"><span class="bp-kpic" aria-hidden="true">${pic({pic: p})}</span><span class="bp-kname">${esc(name)}</span><span class="bp-kgo" aria-hidden="true">${ic('chevron-right')}</span></button></li>`;
    return wrap(`<div class="bp-top">${who}<label class="bp-find"><span class="vh">${esc(T('Search'))}</span>${ic('search')}<input type="search" data-bp-q value="${esc(R.q)}" placeholder="${esc(T('Search: goatee, blonde, cat-eye …'))}" autocomplete="off" spellcheck="false" enterkeyhint="search"></label></div>
      ${gate}
      ${mine.length ? `<div class="bp-mine" role="status"><b>${esc(T('Picked:'))}</b>${mine.map(x => `<button type="button" class="bp-pill" data-act="bp-drop" data-part="${x.kind}" aria-label="${esc(T('Take back:') + ' ' + T(x.name))}"><span>${esc(x.name)}</span> <b data-no-i18n>${esc(sayId(x, picked(d, w, x), w))}</b>${ic('x')}</button>`).join('')}
        ${mine.length > 1 ? `<button type="button" class="btn small quiet" data-act="bp-none">${esc(T('Undo all'))}</button>` : ''}</div>` : ''}
      <ul class="bp-kinds" role="list" aria-label="${esc(T('Parts'))}">${all.map(cell).join('')}${DOORS.map(door).join('')}</ul>
      ${q.length ? found(all, w, d, on, q) : open(P, w, d, on)}`);
  }
  const n = (d, w) => { const x = count({extras: {bodyparts: {[w]: d.extras?.bodyparts?.[w] || {}}}, barber: {[w]: d.barber?.[w] || {}}, eyeColour: {[w]: d.eyeColour?.[w]}}); return x ? ` <span class="n" data-no-i18n>${x}</span>` : ''; };

  // ---------------------------------------------------------------- the buttons
  const redraw = sel => { H().redraw(); if (sel) document.querySelector(sel)?.focus({preventScroll: true}); };
  function press(b) {
    const a = b.dataset.act, id = b.dataset.id, w = whoNow(), file = H().S.slot, d = H().draftOf(file), all = parts(file, w), P = all.find(x => x.kind === b.dataset.part);
    if (a === 'bp-who') { H().S.wd.who = id === 'jason' ? 'jason' : 'lucia'; redraw(`[data-act="bp-who"][data-id="${id}"]`); return; }
    if (a === 'bp-kind') { R.kind[w] = id; R.q = ''; redraw(`[data-act="bp-kind"][data-id="${id}"]`); show(); return; }
    if (a === 'bp-door') { H().findGo(DOORS[+id][3]); return; }
    if (a === 'bp-face') { H().findGo({tab: 'npcswap'}); return; }
    if (a === 'bp-again') { R.data.delete(H().S.items[file]); redraw(); return; }
    if (a === 'bp-none') { for (const x of all) drop(d, w, x.kind); redraw('[data-act="bp-kind"].is-open'); return; }
    if (!P) return;
    if (a === 'bp-group') { R.group[P.kind] = id; redraw(`[data-act="bp-group"][data-id="${CSS.escape(id)}"]`); return; }
    if (a === 'bp-drop') { drop(d, w, P.kind); redraw(`[data-act="bp-kind"][data-id="${P.kind}"]`); return; }
    if (a === 'bp-pick') {
      if (!exp()) { const x = document.querySelector('.bp-exp'); H().toast(T('Turn on Experimental options first.')); x?.scrollIntoView({block: 'center'}); x?.querySelector('input')?.focus({preventScroll: true}); return; }
      if (picked(d, w, P) === id) drop(d, w, P.kind); else pick(file, w, P, id);
      redraw(`[data-act="bp-pick"][data-part="${P.kind}"][data-id="${CSS.escape(id)}"]`);
    }
  }
  // the open part's cell in the row, in sight on a phone
  function show() { const el = document.querySelector('.bp-kind.is-open'), box = el?.closest('.bp-kinds'); if (box) box.scrollLeft += el.getBoundingClientRect().left - box.getBoundingClientRect().left - 12; }
  document.addEventListener('click', e => { const b = e.target.closest?.('.bp-page [data-act^="bp-"]'); if (b) press(b); });
  // the names are put together from words, so another language draws the page again
  new MutationObserver(() => { if (document.querySelector('.bp-page')) H().redraw(); }).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
  let late = 0;
  document.addEventListener('input', e => {
    if (!e.target.matches?.('[data-bp-q]')) return;
    R.q = e.target.value; clearTimeout(late);
    late = setTimeout(() => { const at = document.querySelector('[data-bp-q]')?.selectionStart; H().redraw(); const x = document.querySelector('[data-bp-q]'); if (x && document.activeElement !== x) { x.focus({preventScroll: true}); try { x.setSelectionRange(at, at); } catch { /* a search box without a caret */ } } }, 160);
  });

  globalThis.SGBodyParts = {panel, count, own, items, settle, drop, pick, picked, parts, open: k => { R.kind.lucia = R.kind.jason = k; R.q = ''; for (const t of [80, 500]) setTimeout(show, t); }, DOORS, ORDER, R};
})();
