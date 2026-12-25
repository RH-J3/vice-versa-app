// Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
// The outfits people wear (Closet): a wall of everything the people of Leonida have on, each outfit in a picture drawn with
// this app's own viewer (art/outfits/<id>.webp). A tap puts one on the character you play, whole or only a part of it.
// art/outfits/outfits.json (extras-tools/gen_moreoutfits.py) says which outfits there are; engine/moreoutfits.py works out what
// goes on in the save that is open, and wearoutfit.py writes it with the rest of the edits. app.js gives this file a place
// on the page ([data-wv-host]) and calls mount() after every drawing; without this file there is no such tab.
'use strict';
(() => {
  const FORMAT = 'vice-versa-outfits/1', DIR = 'art/outfits/', BASE = '44e21c90', PAGE = 60;
  const WHO = {lucia: 'Lucia', jason: 'Jason'};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  // the parts of an outfit one can take, and which pieces are which (the letters of outfits.json, as engine/moreoutfits.py PARTS)
  const PARTS = [['t', 'Top', 'fotu'], ['b', 'Bottoms', 'bk'], ['s', 'Shoes', 's'], ['h', 'Hat and glasses', 'hgm'], ['x', 'Everything else', 'nac']];
  const MODES = [['', 'Everything'], ['t', 'Only the top'], ['b', 'Only the bottoms'], ['s', 'Only the shoes'], ['h', 'Only the hat and glasses']];
  const partOf = letter => PARTS.find(p => p[2].includes(letter))?.[0] || 'x';
  const partsOf = o => PARTS.map(p => p[0]).filter(p => [...o.areas].some(a => partOf(a) === p || (p === 'b' && a === 'f')));
  let data = null, asked = false, failed = false;

  // outfits.json as it is used here, or null
  function read(doc) {
    if (!doc || doc.format !== FORMAT || !Array.isArray(doc.outfits) || !Array.isArray(doc.pieces) || !Array.isArray(doc.who)) return null;
    const kit = doc.pieces.map(x => { const [i, s] = String(x).split(':'); return [i, s || BASE]; });
    const list = doc.outfits.map(r => ({id: r[0], who: r[1] === 'L' ? 'lucia' : 'jason', w: r[2], name: doc.who[r[2]][1], own: !!doc.who[r[2]][0], n: r[3], of: r[4], themes: r[5], colours: r[6], areas: r[7], kits: r[8].map(i => kit[i])}));
    return {themes: doc.themes, colours: doc.colours, like: doc.like || {}, front: doc.front || [], list, by: new Map(list.map(o => [o.id, o]))};
  }
  const url = o => `${DIR}${o.id}.webp`;
  const keyOf = kits => (kits || []).map(k => k[0]).sort().join();

  // ---- finding one: a theme, a colour (of the top, the trousers, the jacket or the dress) and words
  const words = s => String(s || '').toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  function find(d, st, tr = x => x) {
    const q = words(st.q);
    return d.list.filter(o => {
      if (o.who !== st.who || (st.theme !== '' && st.theme != null && !o.themes.includes(+st.theme)) || (st.colour !== '' && st.colour != null && !o.colours.includes(+st.colour))) return false;
      if (!q.length) return true;
      const t = [...o.themes.map(i => d.themes[i][1]), ...o.colours.map(i => d.colours[i][1])], hay = words([o.name, tr(o.name), ...t, ...t.map(tr)].join(' '));
      return q.every(w => hay.some(h => h.startsWith(w)));
    });
  }
  // the ones to open with first, then everybody once before anybody twice, so the wall begins with many people and not with
  // thirty shirts of one
  function mixed(list, front = []) {
    const first = new Map(front.map((id, i) => [id, i - front.length])), seen = new Map();
    const at = new Map(list.map(o => { if (first.has(o.id)) return [o, first.get(o.id)]; const n = seen.get(o.w) || 0; seen.set(o.w, n + 1); return [o, n]; }));
    return list.map((o, i) => [o, i]).sort((a, b) => at.get(a[0]) - at.get(b[0]) || a[1] - b[1]).map(x => x[0]);
  }
  // the same person's next outfit (d 1) or the one before (d -1)
  function step(d, o, by) {
    const mine = d.list.filter(x => x.w === o.w && x.who === o.who), i = mine.indexOf(o);
    return mine[(i + by + mine.length) % mine.length];
  }
  // what a pick asks the engine for
  const request = (d, o, file, parts, prev) => ({file, who: o.who, kits: o.kits, take: partsOf(o).every(p => parts.includes(p)) ? 'all' : parts.join(''), ...(prev ? {base: prev} : {}),
    like: Object.fromEntries(o.kits.filter(k => d.like[k[0]]).map(k => [k[0], d.like[k[0]]]))});

  // ---- what the page shows
  const W = {who: '', theme: '', colour: '', q: '', mode: '', limit: PAGE, cur: {lucia: null, jason: null}, wide: false};
  const ic = (d, c = '') => `<svg class="wv-i${c ? ' ' + c : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const IC = {back: 'M15 5l-7 7 7 7', on: 'M9 5l7 7-7 7', check: 'M5 12.500l4.500 4.500L19 7.500', dice: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01', find: 'M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM15.500 15.500L20 20', x: 'M6 6l12 12M18 6L6 18', up: 'M6 15l6-6 6 6'};
  const nf = n => Number(n).toLocaleString('en-US');
  const nameHtml = o => `<b class="wv-n"${o.own ? ' data-no-i18n' : ''}>${esc(o.name)}</b>`;
  function tile(o, on) {
    return `<button type="button" class="wv-tile${on ? ' is-on' : ''}" data-wv="pick:${o.id}" aria-pressed="${!!on}"><img src="${url(o)}" alt="" width="240" height="408" loading="lazy" decoding="async" draggable="false"><span class="wv-cap">${nameHtml(o)}${o.of > 1 ? `<span class="wv-k" data-no-i18n>${o.n}/${o.of}</span>` : ''}</span><span class="wv-tick" aria-hidden="true">${ic(IC.check)}</span></button>`;
  }
  // a theme's card: the picture of one of its outfits, a quarter turn of the list so that no two cards show the same person
  function themeCards(d, st) {
    const mine = mixed(d.list.filter(o => o.who === st.who), d.front), used = new Set(), out = [];
    const card = (k, label, list) => {
      const o = list.find(x => !used.has(x.w) && x.themes[0] === k) || list.find(x => !used.has(x.w)) || list[0];
      if (!o) return;
      used.add(o.w);
      const on = String(st.theme) === String(k);
      out.push(`<button type="button" class="wv-theme${on ? ' is-on' : ''}" data-wv="theme:${k}" aria-pressed="${on}"><img src="${url(o)}" alt="" width="240" height="408" loading="lazy" decoding="async" draggable="false"><span class="wv-tl">${esc(label)}</span><span class="wv-tn" data-no-i18n>${nf(list.length)}</span></button>`);
    };
    card('', 'Everyone', mine);
    d.themes.forEach(([, label], i) => card(i, label, mine.filter(o => o.themes.includes(i))));
    return out.join('');
  }
  const dots = (d, st) => d.colours.map(([, label, hex], i) => `<button type="button" class="wv-dot${String(st.colour) === String(i) ? ' is-on' : ''}" data-wv="colour:${i}" data-c="${esc(hex)}" aria-pressed="${String(st.colour) === String(i)}" aria-label="${esc(label)}" title="${esc(label)}"></button>`).join('');
  const modes = st => MODES.map(([k, label]) => `<button type="button" class="wv-mode${st.mode === k ? ' is-on' : ''}" data-wv="mode:${k}" aria-pressed="${st.mode === k}">${esc(label)}</button>`).join('');
  const WHY = {no_room: 'no room left in this save', same_place: 'something is there already'};
  const ERR = {looks_layout: 'The clothes in this save are kept in a way this page doesn’t know, so nothing was changed.', half_dressed: 'This save has no room for this outfit, so nothing was changed.', offline: 'Vice Versa isn’t running any more. Start it again.'};
  // the outfit that is on: what is taken from it, and what this save has no room for
  function now(d, st, names = {}) {
    const c = st.cur[st.who], o = c && d.by.get(c.id);
    if (!o) return '';
    const r = c.r, has = partsOf(o), label = ids => ids.map(i => names[i]).filter(Boolean).join(', ');
    const rows = PARTS.filter(p => has.includes(p[0])).map(([p, text]) => {
      const ids = o.kits.filter((k, i) => partOf(o.areas[i]) === p || (p === 'b' && o.areas[i] === 'f' && !o.areas.includes('b'))).map(k => k[0]), on = c.parts.includes(p) || !!r?.more?.includes(p);
      return `<li><button type="button" class="wv-part${on ? ' is-on' : ''}" data-wv="part:${p}" aria-pressed="${on}"><span class="wv-box" aria-hidden="true">${ic(IC.check)}</span><span class="wv-pt"><b>${esc(o.areas.includes('f') && 'tb'.includes(p) ? 'Dress or overall' : text)}</b><span data-no-i18n>${esc(label(ids))}</span></span></button></li>`;
    }).filter((x, i, all) => !(o.areas.includes('f') && i && all[i].includes('Dress or overall')));
    const swap = r?.swap || [], left = r?.left || [];
    const say = c.err ? `<p class="wv-bad">${esc(ERR[c.err] || 'This outfit can’t be put on in this save, so nothing was changed.')}</p>` : c.busy ? '<p class="wv-ok">Putting it on…</p>' : `<p class="wv-ok">${ic(IC.check)}<span>${esc(WHO[st.who])} wears it when you save</span></p>`;
    const less = [swap.length ? `<p class="wv-less">This save has no room for some of the rare pieces. From the shops instead: <span data-no-i18n>${esc(label(swap.map(x => x[1])) || swap.length)}</span></p>` : '',
      ...Object.entries(left.reduce((m, [i, w]) => ((m[w] ||= []).push(i), m), {})).map(([w, ids]) => `<p class="wv-less">Left out, ${esc(WHY[w] || 'it can’t go on')}: <span data-no-i18n>${esc(label(ids) || ids.length)}</span></p>`)].join('');
    return `<div class="wv-now-in${c.err ? ' is-bad' : ''}"><div class="wv-now-pic"><img src="${url(o)}" alt="" width="240" height="408" decoding="async" draggable="false">
        ${o.of > 1 ? `<button type="button" class="wv-arrow is-back" data-wv="step:-1" aria-label="The outfit before">${ic(IC.back)}</button><button type="button" class="wv-arrow is-next" data-wv="step:1" aria-label="The next outfit">${ic(IC.on)}</button>` : ''}</div>
      <div class="wv-now-txt"><button type="button" class="wv-more" data-wv="open:" aria-expanded="${!!st.wide}" aria-label="What is in it">${ic(IC.up)}</button><h3>${nameHtml(o)}</h3>${o.of > 1 ? `<p class="wv-of">Outfit ${o.n} of ${o.of}</p>` : ''}${say}
        <ul class="wv-parts" aria-label="What to take from it">${rows.join('')}</ul>${less}
        <div class="wv-acts"><button type="button" class="btn quiet" data-wv="off:">Put my own clothes back</button></div>
        <p class="wv-note">Not tested on a console yet. In the game, load another save first, then this one.</p></div></div>`;
  }
  const none = d => `<div class="wv-none"><p>Nobody wears that.</p><button type="button" class="btn" data-wv="clear:">Show everyone</button></div>`;

  // ---- in the page
  if (typeof document !== 'undefined') {
    const H = () => window.SGExtrasHost, tr = s => window.SGI18N?.tr(s) ?? s;
    let root = null, io = null, shown = [], names = {}, last = {}, run = 0, typing = 0;
    const file = () => H().slotOf(H().S.slot)?.file || '';
    const put = (sel, html) => { if (last[sel] === html) return false; last[sel] = html; const el = root.querySelector(sel); if (el) el.innerHTML = html; return true; };
    function load() {
      if (asked) return;
      asked = true;
      fetch(`${DIR}outfits.json`).then(r => (r.ok ? r.json() : null)).then(j => { data = read(j); failed = !data; draw(); }).catch(() => { failed = true; draw(); });
    }
    // what is on may have been changed elsewhere (undone at the bottom of the page, or put on in the Outfit editor)
    function sync() {
      const f = file();
      for (const who of ['lucia', 'jason']) {
        const on = f ? H().woGet(f, who) : null, c = W.cur[who];
        if (c?.busy) continue;
        if (c && (c.file !== f || (!on && !c.err))) W.cur[who] = null;
        if (on && !W.cur[who]) { const k = keyOf(on), o = data.list.find(x => x.who === who && keyOf(x.kits) === k); if (o) W.cur[who] = {id: o.id, file: f, parts: partsOf(o), prev: null, undo: null}; }
      }
    }
    async function learn(ids) {
      const want = ids.filter(i => !(i in names));
      if (!want.length) return;
      Object.assign(names, await H().ppNames(want).catch(() => ({})));
      if (root) drawNow();
    }
    function drawNow() {
      const c = W.cur[W.who];
      root.classList.toggle('has-on', !!c); root.classList.toggle('is-open', W.wide);
      put('.wv-now', now(data, W, names));
      for (const b of root.querySelectorAll('.wv-tile.is-on')) if (b.dataset.wv !== 'pick:' + c?.id) { b.classList.remove('is-on'); b.setAttribute('aria-pressed', 'false'); }
      const t = c && root.querySelector(`.wv-tile[data-wv="pick:${c.id}"]`);
      if (t) { t.classList.add('is-on'); t.setAttribute('aria-pressed', 'true'); }
      for (const b of root.querySelectorAll('.wv-face')) b.classList.toggle('is-worn', !!W.cur[b.dataset.wv.slice(4)]);
      if (c) learn([...data.by.get(c.id).kits.map(k => k[0]), ...(c.r?.swap || []).map(x => x[1])]);
    }
    function drawWall() {
      shown = mixed(find(data, W, tr), data.front); W.limit = PAGE;
      const el = root.querySelector('.wv-wall');
      el.innerHTML = shown.length ? shown.slice(0, W.limit).map(o => tile(o, W.cur[W.who]?.id === o.id)).join('') : none(data);
      put('.wv-count', `${nf(shown.length)} outfits`);
    }
    function grow() {
      if (!shown.length || W.limit >= shown.length) return;
      const more = shown.slice(W.limit, W.limit + PAGE); W.limit += PAGE;
      root.querySelector('.wv-wall').insertAdjacentHTML('beforeend', more.map(o => tile(o, W.cur[W.who]?.id === o.id)).join(''));
    }
    function draw() {
      if (!root) return;
      const who = H().S.wd?.who === 'jason' ? 'jason' : 'lucia', fresh = who !== W.who;
      W.who = who; root.dataset.who = who;
      if (!data) { root.innerHTML = failed ? '<p class="wv-none">The outfits couldn’t be loaded. Reload the page and try again.</p>' : '<p class="wv-none">Loading…</p>'; last = {}; return; }
      if (!root.querySelector('.wv-wall')) {
        last = {};
        root.innerHTML = `<header class="wv-top"><div class="wv-who" role="group" aria-label="Who puts them on"></div>
            <div class="wv-head"><p>Tap one and it is on. What you had on comes off, your face and hair stay.</p></div>
            <button type="button" class="wv-luck" data-wv="luck:">${ic(IC.dice)}<span>Surprise me</span></button></header>
          <div class="wv-themes" role="group" aria-label="What they wear"></div>
          <div class="wv-bar"><label class="wv-q">${ic(IC.find)}<input type="search" placeholder="Search a name, a job or a colour" aria-label="Search the outfits" autocomplete="off" spellcheck="false" value="${esc(W.q)}"></label>
            <div class="wv-dots" role="group" aria-label="Colour"></div><div class="wv-modes" role="group" aria-label="What a tap puts on"></div><span class="wv-count" aria-live="polite"></span></div>
          <div class="wv-body"><div class="wv-main"><div class="wv-wall"></div><div class="wv-end" aria-hidden="true"></div></div><aside class="wv-now" aria-live="polite" aria-label="What is on now"></aside></div>`;
        io?.disconnect(); io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) grow(); }, {rootMargin: '900px 0px'}); io.observe(root.querySelector('.wv-end'));
      }
      sync();
      put('.wv-who', ['lucia', 'jason'].map(k => `<button type="button" class="wv-face${k === who ? ' is-on' : ''}" data-wv="who:${k}" aria-pressed="${k === who}"><img src="art/${k}-avatar-256.webp" alt="" width="64" height="64"><span data-no-i18n>${WHO[k]}</span></button>`).join(''));
      if (put('.wv-themes', themeCards(data, W))) {
        // a long word of another language is written smaller, or the card would cut it off
        for (const b of root.querySelectorAll('.wv-tl')) { const x = tr(b.textContent); if (!/[\u3040-\u30ff\u4e00-\u9fff]/.test(x)) b.style.setProperty('--w', Math.max(9, ...x.split(/\s+/).map(w => w.length))); }
        const on = root.querySelector('.wv-theme.is-on'); if (fresh) root.querySelector('.wv-themes').scrollLeft = 0; else on?.scrollIntoView?.({block: 'nearest', inline: 'nearest'}); }
      if (put('.wv-dots', dots(data, W))) for (const b of root.querySelectorAll('.wv-dot')) b.style.setProperty('--c', b.dataset.c);
      put('.wv-modes', modes(W));
      const sig = [who, W.theme, W.colour, W.q, document.documentElement.lang].join('|');
      if (last.sig !== sig) { last.sig = sig; drawWall(); }
      drawNow();
    }
    async function pick(o, {parts, prev} = {}) {
      const h = H(), f = file(), who = o.who, was = W.cur[who], staged = h.woGet(f, who);
      if (!f) return;
      const take = parts || (W.mode && partsOf(o).includes(W.mode) ? [W.mode] : partsOf(o)), before = prev !== undefined ? prev : staged, me = ++run;
      const c = W.cur[who] = {id: o.id, file: f, parts: take, prev: before, undo: was && was.file === f ? was.undo : staged, busy: true, r: was?.id === o.id ? was.r : null};
      drawNow();
      let r;
      try { r = await h.api('/api/extras/outfits/plan', request(data, o, f, take, before)); } catch { r = {refused: 'offline'}; }
      if (me !== run || W.cur[who] !== c) return;
      c.busy = false;
      if (r?.kits) { c.r = r; h.woSet(f, who, r.kits, r.like); } else { c.r = null; c.err = r?.refused || 'offline'; h.woSet(f, who, before); }
      h.dkSchedule(); h.wdRender(false); draw();
    }
    function off() {
      const c = W.cur[W.who], h = H();
      run++;
      if (c) h.woSet(c.file, W.who, c.undo);
      W.cur[W.who] = null; W.wide = false;
      h.dkSchedule(); h.wdRender(false); draw();
    }
    const seen = o => { if (!shown.includes(o)) return; while (shown.indexOf(o) >= W.limit) grow(); root.querySelector(`.wv-tile[data-wv="pick:${o.id}"]`)?.scrollIntoView({block: 'nearest', behavior: 'smooth'}); };
    // on a phone the bar can't stand higher than the wall begins: opened, the page goes up until all of it is seen
    const room = () => {
      const n = root.querySelector('.wv-now'), b = root.querySelector('.wv-body');
      if (!W.wide || !n || !b || !window.matchMedia('(max-width: 899.98px)').matches) return;
      const lack = b.getBoundingClientRect().top + n.offsetHeight + (parseFloat(getComputedStyle(n).insetBlockEnd) || 0) + 8 - innerHeight;
      if (lack > 0) window.scrollBy({top: lack, behavior: 'smooth'});
    };
    const DO = {
      who: k => { const S = H().S; if (S.wd.who === k) return; S.wd.who = k; W.theme = ''; W.colour = ''; H().wdRender(true); },
      theme: k => { W.theme = String(W.theme) === k ? '' : k; draw(); },
      colour: k => { W.colour = String(W.colour) === k ? '' : k; draw(); },
      mode: k => { W.mode = k; draw(); },
      clear: () => { W.theme = W.colour = W.q = ''; root.querySelector('.wv-q input').value = ''; draw(); },
      luck: () => { const l = shown.filter(o => o.id !== W.cur[W.who]?.id), o = l[Math.floor(Math.random() * l.length)]; if (o) { pick(o); seen(o); } },
      pick: k => { const o = data.by.get(k); if (!o) return; if (W.cur[W.who]?.id === k && !W.cur[W.who].err) { W.wide = !W.wide; drawNow(); room(); return; } pick(o); },
      step: k => { const c = W.cur[W.who], o = c && step(data, data.by.get(c.id), +k); if (o) { const p = partsOf(o).filter(x => c.parts.includes(x)); pick(o, {parts: p.length && p.length < partsOf(o).length && c.parts.length < partsOf(data.by.get(c.id)).length ? p : partsOf(o), prev: c.prev}); seen(o); } },
      part: k => { const c = W.cur[W.who], o = data.by.get(c.id), both = o.areas.includes('f') && 'tb'.includes(k) ? ['t', 'b'] : [k], has = both.some(x => c.parts.includes(x)), p = partsOf(o).filter(x => (both.includes(x) ? !has : c.parts.includes(x))); if (p.length) pick(o, {parts: p, prev: c.prev}); else off(); },
      open: () => { W.wide = !W.wide; drawNow(); room(); },
      off,
    };
    // the place for it on the page, after every drawing (app.js renderMain)
    window.addEventListener('keydown', e => {                    // left and right: the same person's other outfits
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || !root?.isConnected || !root.contains(document.activeElement) || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
      const c = W.cur[W.who];
      if (c && data.by.get(c.id).of > 1) { e.preventDefault(); DO.step((e.key === 'ArrowRight') === (document.documentElement.dir !== 'rtl') ? 1 : -1); }
    });
    window.SGOutfits = {
      mount(main) {
        const ph = main.querySelector('[data-wv-host]');
        if (!ph) return;
        if (!root) {
          root = document.createElement('div'); root.className = 'wv';
          root.addEventListener('click', e => { const b = e.target.closest('[data-wv]'); if (!b || !data) return; const [k, ...v] = b.dataset.wv.split(':'); DO[k]?.(v.join(':')); });
          root.addEventListener('input', e => { if (!e.target.closest('.wv-q')) return; clearTimeout(typing); typing = setTimeout(() => { W.q = e.target.value; draw(); }, 140); });
          root.addEventListener('error', e => { const t = e.target.closest?.('.wv-tile'); if (t) t.hidden = true; else e.target.hidden = true; }, true);      // no picture: not on the wall
        }
        if (root.parentNode !== ph) ph.append(root);
        load(); draw();
      },
    };
  }
  const API = {read, find, mixed, step, request, partsOf, now, tile, themeCards, FORMAT, W};
  if (typeof window !== 'undefined' && window.SGOutfits) Object.assign(window.SGOutfits, API);
  if (typeof module !== 'undefined') module.exports = API;
})();
