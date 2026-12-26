// Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
// Play as, the wall of faces: a picture of everyone who has a 3D model (art/people/<id>.webp, drawn with this app's own
// viewer), and ways to find people by their hair. art/people/people.json (extras-tools/gen_people_pics.py) says who has
// a picture and what hair they have: see `tags` below. app.js draws the list and asks here for the pictures
// (window.SGPeople); without this file, or without people.json, its list is what it was.
'use strict';
(() => {
  const FORMAT = 'vice-versa-people/1', DIR = 'art/people/', ID = /^[a-z0-9_]{1,80}$/;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  // the game's other people by where they are met: a look's own `more` (engine/morepeople.py), else what its model's name says
  const KINDS = [['', 'All'], ['street', 'Streets'], ['mission', 'Missions and encounters'], ['face', 'More faces']];
  const MISSION = /^(m|csc|css|cti|con|com|ie|cmp|ex|ag|ho|fro|ci|sws|act)_/;
  const kindOf = p => p.more || (MISSION.test(p.model || '') ? 'mission' : 'street');
  let data = null;
  const failed = new Set();
  // the words of a list box: the page's own translation leaves those out (ui/i18n.js)
  const T = s => (typeof window !== 'undefined' && window.SGExtrasHost?.T || (x => x))(s);

  // people.json as it is used here, or null
  function read(doc) {
    if (!doc || doc.format !== FORMAT || !doc.people || typeof doc.people !== 'object') return null;
    const rows = x => (Array.isArray(x) ? x.filter(r => Array.isArray(r) && typeof r[0] === 'string' && r[0].length === 1 && typeof r[1] === 'string') : []);
    return {tones: rows(doc.tones), groups: rows(doc.groups), styles: rows(doc.styles), people: doc.people};
  }
  const nameOf = (rows, letter) => rows.find(r => r[0] === letter)?.[1] || '';
  // what is known of someone's hair, or null. A code: '-' for no picture, then the letters of the colour, the kind of
  // haircut and the cut, 'b' for a beard, 1 to 7 where something in the picture is only like theirs (1 the haircut, 2 the
  // beard, 4 the face, added up), 'o' where the look has no face of its own, 'x' where the 3D view can't show them, and 's'
  // where a picture would give away some of the story
  function tags(id) {
    const c = data && Object.hasOwn(data.people, id) ? String(data.people[id]) : '';
    if (!c) return null;
    const pic = c[0] !== '-', s = pic ? c : c.slice(1);
    return {pic, tone: s[0] || '', group: s[1] || '', cut: nameOf(data.styles, s[2]), beard: s[3] === 'b', like: +(/[1-7]/.exec(s.slice(3))?.[0] || 0), view: pic && !s.endsWith('x'), how: /[os]/.exec(s.slice(3))?.[0] || ''};
  }
  const url = id => (ID.test(String(id)) && !failed.has(id) && tags(id)?.pic ? `${DIR}${id}.webp` : '');
  const shows = id => !!url(id) && tags(id).view;             // whether "See in 3D" has them
  const NOBODY = '<svg class="ns-nobody" viewBox="0 0 100 125" aria-hidden="true"><path d="M50 27c-12.500 0-20 9.500-20 22.500 0 8.500 3.200 16.500 8.500 21.200v8.300c0 3.500-2.200 5.500-6.500 7C19 90.500 8 95.500 8 111v14h84v-14c0-15.500-11-20.500-24-25-4.300-1.500-6.500-3.500-6.500-7v-8.300C66.800 66 70 58 70 49.500 70 36.500 62.500 27 50 27z"/></svg>';
  // the picture a tile is
  function pic(p) {
    const u = url(p.id);
    return `<span class="ns-pic${u ? '' : ' is-none'}">${u ? `<img src="${esc(u)}" alt="" width="320" height="400" loading="lazy" decoding="async" data-ns-pic="${esc(p.id)}">` : NOBODY}${!u && tags(p.id)?.how === 's' ? '<span class="ns-hid">Story spoiler</span>' : ''}</span>`;
  }
  // the name on a tile: everybody in a list is a woman, or everybody a man, so "(F, young)" says "(young)" there
  const short = p => String(p.name || '').replace(/ \([FM]\)/, '').replace(/ \([FM], /, ' (');
  // everybody there is a picture of first, in the order they came
  const order = list => (data ? [...list.filter(p => url(p.id)), ...list.filter(p => !url(p.id))] : list);
  // what the picture can't show, in a sentence ('' for nothing)
  const LIKE = ['',
    'The picture shows a haircut like theirs. In the game they have their own.',
    'The picture shows a beard like theirs. In the game they have their own.',
    'The picture shows a haircut and a beard like theirs. In the game they have their own.',
    'The picture shows a face like theirs. In the game they have their own.',
    'The picture shows a face and a haircut like theirs. In the game they have their own.',
    'The picture shows a face and a beard like theirs. In the game they have their own.',
    'The picture shows a face, a haircut and a beard like theirs. In the game they have their own.'];
  const WHY = {o: 'This look has no face of its own, so the face in the picture stays. It changes the body.', s: 'There is no picture here, because it would give away some of the story.'};
  const note = p => (url(p.id) ? WHY[tags(p.id).how] || LIKE[tags(p.id).like] : p.custom ? '' : WHY[tags(p.id)?.how] || 'There is no 3D model of this person, so there is no picture.');
  // someone on the wall: a tile that is one button, or, picked, everything app.js has to say about them
  function card(p, {st, picked, gives = [], now, from, tag, notes, cov, act}) {
    const head = `<li class="ns-card is-${st}${picked ? ' is-picked' : gives.length ? ' is-giving' : ''}" data-nsid="${esc(p.id)}" data-key="ns-${esc(p.id)}">${pic(p)}`, mark = now ? '<span class="ns-card-now">Look now</span>' : '';
    if (!picked) return `${head}<span class="ns-card-txt"><b class="ns-card-n" data-no-i18n>${esc(short(p))}</b>${mark}${st === 'untested' ? '' : `<span class="ns-card-tag">${tag}</span>`}</span><span class="ns-card-act">${act}</span></li>`;
    const say = note(p);
    return `${head}<span class="ns-card-txt"><b class="ns-card-n" data-no-i18n>${esc(p.name)}</b>${mark}<span class="ns-card-by">${from}</span><span class="ns-card-tag">${tag}</span></span>
        <span class="ns-card-act">${act}</span><div class="ns-card-more">${notes}${say ? `<p>${esc(say)}</p>` : ''}${cov}</div></li>`;
  }

  // ---- finding people. W is the page's own state (S.wd): nsG where they are met, nsTone the colour, nsHair the kind, nsBeard
  const chosen = W => !!(data && (W.nsTone || W.nsHair || W.nsBeard));
  function match(p, W, f) {
    if (data && f === 'people' && W.nsG && kindOf(p) !== W.nsG) return false;
    if (!chosen(W)) return true;
    const t = tags(p.id);
    return !!t && (!W.nsTone || t.tone === W.nsTone) && (!W.nsHair || t.group === W.nsHair) && (!W.nsBeard || t.beard);
  }
  // the words a search finds someone by, besides their name: "blonde", "mohawk", "beard"
  function says(id) {
    const t = tags(id);
    return t ? ` ${nameOf(data.tones, t.tone)} ${t.cut} ${nameOf(data.groups, t.group)}${t.beard ? ' beard' : ''}` : '';
  }
  // somebody is picked: what the next one pressed gives, the whole look or only the face or the hair (app.js clCombine)
  const ONE = [['', 'Everything'], ['face', 'Only the face'], ['hair', 'Only the hair']];
  const one = W => (ONE.some(([k]) => k && k === W.nsOne) ? W.nsOne : '');
  // the rows under the filters: where the other people are met, and everyone's hair; mix: somebody is picked who can take
  // another one's face or hair
  function tools(W, who, list, f, mix) {
    if (!data) return '';
    if (!mix) W.nsOne = '';
    const now = f === 'people' ? list.filter(p => p.kind === 'people') : list, n = x => x.toLocaleString('en-US');
    const pill = (go, on, label, count) => `<button type="button" class="ga-pill${on ? ' is-on' : ''}" data-ns-go="${go}" aria-pressed="${!!on}"><span>${esc(label)}</span>${count == null ? '' : `<span class="n" data-no-i18n>${n(count)}</span>`}</button>`;
    const kinds = f !== 'people' ? '' : `<div class="wd-mode-bar ns-filters ns-kinds" role="group" aria-label="Where they are met">${KINDS.map(([k, label]) =>
      pill('g:' + k, (W.nsG || '') === k, label, now.filter(p => !k || kindOf(p) === k).length)).join('')}</div>`;
    const has = new Set(now.map(p => tags(p.id)?.group));
    return `${kinds}<div class="ns-hair" role="group" aria-label="Find by hair">
        <label class="ns-sel"><span>Hair</span><select data-ns-hair><option value="">${esc(T('Any'))}</option>${data.groups.filter(([l]) => has.has(l)).map(([l, name]) => `<option value="${esc(l)}"${W.nsHair === l ? ' selected' : ''}>${esc(T(name))}</option>`).join('')}</select></label>
        <span class="ns-tones" role="group" aria-label="Hair colour">${data.tones.map(([l, name]) => `<button type="button" class="ns-tone is-${esc(l)}${W.nsTone === l ? ' is-on' : ''}" data-ns-go="t:${esc(l)}" aria-pressed="${W.nsTone === l}" aria-label="${esc(name)}" title="${esc(name)}"></button>`).join('')}</span>
        ${who === 'jason' ? pill('b:', W.nsBeard, 'With a beard') : ''}${chosen(W) ? '<button type="button" class="link" data-ns-go="x:">Show everyone</button>' : ''}</div>${!mix ? '' : `<div class="ns-one" role="group" aria-label="Take from the next one you tap"><b>Take from the next one you tap</b><span class="wd-mode-bar">${ONE.map(([k, label]) => pill('o:' + k, one(W) === k, label)).join('')}</span></div>`}`;
  }
  // a press on one of those: true when it changed what the list shows
  function press(go, W) {
    const [k, v] = [go[0], go.slice(2)];
    if (k === 'g') W.nsG = KINDS.some(([x]) => x === v) ? v : '';
    else if (k === 't') W.nsTone = W.nsTone === v ? '' : v;
    else if (k === 'h') W.nsHair = v;
    else if (k === 'b') W.nsBeard = !W.nsBeard;
    else if (k === 'o') W.nsOne = v;
    else if (k === 'x') { W.nsTone = W.nsHair = ''; W.nsBeard = false; } else return false;
    return true;
  }
  // which list the wall holds: one and the same is kept from one drawing of the page to the next
  const key = (W, who, f) => [who, f, W.nsQ || '', W.nsG || '', W.nsTone || '', W.nsHair || '', W.nsBeard ? 1 : 0].join('|');
  // the long parts of the page around the wall, a line each that opens: what a pick changes, and how to see it in the game
  const PART = {face: 'face', hair: 'hair', body: 'body', outfit: 'clothes'};
  const open = new Set();
  function folds(opts, after, parts) {
    const said = parts.map(p => PART[p]).filter(Boolean), list = said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : parts[0] === 'body' && said.length ? 'body and skin' : said[0] || '';   // "Body" alone is a car's in the dictionaries
    const fold = (k, name, more, html) => `<details class="ns-fold" data-ns-fold="${k}"${open.has(k) ? ' open' : ''}><summary><b>${esc(name)}</b>${more ? `<span>${esc(more)}</span>` : ''}<svg class="icon" aria-hidden="true"><use href="#i-chevron-down"/></svg></summary>${html}</details>`;
    return `<div class="ns-folds">${fold('opts', 'What to change', list && list[0].toUpperCase() + list.slice(1), opts)}${fold('after', 'How to see it in the game', '', after)}</div>`;
  }

  // ---- in the page
  if (typeof document !== 'undefined') {
    const H = () => window.SGExtrasHost;
    let asked = false, pressed = '', io = null, hands = 0;
    for (const x of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(x, () => { hands = performance.now(); }, {capture: true, passive: true});
    // the list of pictures, once, when Play as is first open
    function want() {
      if (asked) return;
      asked = true;
      fetch(`${DIR}people.json`).then(r => (r.ok ? r.json() : null)).then(j => { data = read(j); if (data && document.querySelector('.ns-page, .cl-list, .cl-mend')) H()?.redraw?.(); }).catch(() => {});
    }
    const redraw = () => { H().S.wd.nsLimit = 0; H().redraw(); };
    document.addEventListener('click', e => {
      pressed = e.target.closest?.('.ns-wall .ns-card')?.dataset.nsid || pressed;
      const b = e.target.closest?.('[data-ns-go]'), more = e.target.closest?.('.ns-wall ~ .row [data-act="ns-more"]');
      if (more) { e.preventDefault(); e.stopPropagation(); grow(); return; }
      if (!b || !H() || !press(b.dataset.nsGo, H().S.wd)) return;
      const go = b.dataset.nsGo;
      if (go[0] === 'o') H().redraw(); else redraw();            // (the same people stay in view)
      document.querySelector(`[data-ns-go="${CSS.escape(go)}"]`)?.focus({preventScroll: true});
    }, true);
    // nobody can be picked before the switch at the top of the page is on: a tap on a face goes there and says so
    const locked = card => { const b = card?.querySelector('[data-act="ns-use"]'); return !!b?.disabled; };
    document.addEventListener('click', e => {
      const sw = locked(e.target.closest?.('.ns-wall .ns-card')) && document.querySelector('.ns-page [data-wd-exp]');
      if (!sw || sw.checked) return;
      H()?.toast?.('Turn on Experimental options at the top of this page first.');
      sw.closest('.ga-exp-top')?.scrollIntoView({block: 'center'}); sw.focus({preventScroll: true});
    });
    document.addEventListener('change', e => { if (e.target.matches?.('[data-ns-hair]') && H() && press('h:' + e.target.value, H().S.wd)) { redraw(); document.querySelector('[data-ns-hair]')?.focus({preventScroll: true}); } });
    document.addEventListener('toggle', e => { const k = e.target.dataset?.nsFold; if (k) open[e.target.open ? 'add' : 'delete'](k); }, true);
    document.addEventListener('error', e => {        // a picture that isn't there
      const id = e.target.dataset?.nsPic, box = id && e.target.closest('.ns-pic');
      if (!box) return;
      failed.add(id); box.classList.add('is-none'); box.innerHTML = NOBODY;
    }, true);

    // the next people come by themselves as the end of the wall comes near
    function grow() {
      const wall = document.querySelector('.ns-wall'), t = document.createElement('template');
      if (!wall || !H()?.nsGrow) return;
      t.innerHTML = H().nsGrow();
      const has = new Set([...wall.querySelectorAll('.ns-card')].map(x => x.dataset.key)), end = wall.querySelector('.ns-soon');
      for (const ul of t.content.querySelectorAll('.ns-wall > .ns-grid')) {
        const mine = [...wall.querySelectorAll('.ns-grid')].find(x => x.dataset.g === ul.dataset.g), cards = [...ul.children].filter(x => !has.has(x.dataset.key));
        if (mine) mine.append(...cards);
        else if (cards.length) { let h = ul.previousElementSibling; const heads = []; while (h && !h.matches('.ns-grid')) { heads.unshift(h); h = h.previousElementSibling; } end.before(...heads, ul); }
      }
      const row = document.querySelector('.ns-wall ~ .row:has([data-act="ns-more"])'), next = t.content.querySelector('.row:has([data-act="ns-more"])');
      if (next) row?.replaceWith(next); else row?.remove();
      watch();
    }
    function watch() {
      io?.disconnect(); io = null;
      const end = document.querySelector('.ns-wall .ns-soon');
      if (!end || !document.querySelector('.ns-wall ~ .row [data-act="ns-more"]') || !('IntersectionObserver' in window)) return;
      io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io?.disconnect(); requestAnimationFrame(grow); } });
      io.observe(end);
    }
    // the wall stays over a drawing of the page while it holds the same list: its pictures stay loaded, and the tile
    // pressed stays where it was on the screen. Returns the function that puts it back; its `anchor` is for after the scroll
    function keep(main, morph) {
      const old = main.querySelector('.ns-wall'), top = 150, bottom = innerHeight - 240;            // what the frame's bars leave free
      // the tile pressed, else the first one in view once the wall is all there is to see
      const id = pressed || (old?.getBoundingClientRect().top < top ? [...old.querySelectorAll('.ns-card')].find(x => x.getBoundingClientRect().bottom > top + 20)?.dataset.nsid : '');
      const tile = x => (id ? x.querySelector(`[data-nsid="${CSS.escape(id)}"]`) : null), at = old && tile(old)?.getBoundingClientRect().top, was = pressed;
      pressed = '';
      const put = () => {
        const now = main.querySelector('.ns-wall');
        if (now && old && now.dataset.wall === old.dataset.wall) { now.replaceWith(old); morph(old, now); }
        if (now) watch();
      };
      put.anchor = (from = performance.now()) => {
        const b = at == null || hands > from ? null : tile(main)?.getBoundingClientRect();
        if (!b) return;
        const y = was ? Math.max(top, Math.min(at, bottom - b.height)) : at;                                     // (all of a picked one in view)
        if (Math.abs(b.top - y) >= 1) window.scrollBy(0, b.top - y);
        // the frame (extras-nav.js) hides the page's other parts after this, sooner or later: held until then, or until somebody scrolls
        if (performance.now() < from + 600) requestAnimationFrame(() => put.anchor(from));
      };
      return put;
    }
    window.SGPeople = {want, on: () => !!data, state: () => (data ? 1 + failed.size : 0), url, pic, shows, order, card, match, says, tools, one, key, folds, keep, tags};
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = {read, use(doc) { data = read(doc); return data; }, url, shows, pic, short, order, note, card, match, says, tools, one, press, key, folds, tags, kindOf, KINDS};
})();
