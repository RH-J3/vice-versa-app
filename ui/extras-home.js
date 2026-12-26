// EXTRAS: the Edit step's home page in this unofficial version of Save Garage (not in official Save Garage). It takes
// the place of the title, the task cards and At a glance: the game's cover art as a menu, one slanted panel for each
// group of sections. The panel under the pointer (or with the focus) opens wide and says what the save holds there now,
// or will with the edits waiting, and lists its sections. The save itself (its name, note, other saves, sending or
// closing a file) is on the second screen. The panels, their tabs and what is in them: GROUPS in extras-nav.js.
// Called by viewEdit and panelOverview in ui/app.js; the groups are extras-nav.js's. Looks: ui/extras-shell.css.
(() => {
  'use strict';
  const H = () => window.SGExtrasHost;
  const RATES = [['muscle', 'Strength', 5], ['cardio', 'Cardio', 4], ['focus', 'Focus', 4]];
  const GUNS = ['duke-556-star-spangled', 'girardi-es18', 'vom-feuer-vf-g1'];

  // the save, under the panels
  function head(s, st) {
    const h = H(), {esc, T} = h;
    return `<section class="vh2-save" id="vv-save" aria-labelledby="save-h">
      <p class="vh2-k">${h.slotTag(s)}${h.saved(s.savedAt)}${s.modified && !st.localEdit ? '<span class="m">Edited</span>' : ''}</p>
      ${h.pendingDec(s) ? `<h1 id="save-h">${esc(h.label(s))}</h1>` : `<h1 id="save-h" data-no-i18n>${esc(h.missionName(s))}</h1>`}
      ${h.saveInfo(s)}${st.user?.name ? `<p>PS5 account: <strong>${esc(st.user.name)}</strong></p>` : ''}
      <div class="vh2-act">${h.noteBlock(s, 'head')}${h.removeSaveBtn(s, st)}</div>
      ${s.modified && !st.localEdit ? `<p>${esc(T('This save has edits waiting to be sent back.'))}</p>` : ''}
      ${h.isAuto(s) && !st.localEdit ? `<div class="callout autosave-head" role="note"><strong>This is the Autosave.</strong>
        <span>The game writes over the Autosave as soon as it saves again, so edits to it are easy to lose.</span>
        <span>For edits that stick, save to a manual slot in the game, download again and edit that save.</span></div>` : ''}
    </section>`;
  }

  const draft = (s, x) => { const e = x && H().draftOf(s.file).money[`${x.inv}:${x.idx}`]; return e ? e.newValue : x?.value; };

  // Lucia's and Jason's levels, as they are and as the edits will leave them
  function levels(s) {
    const h = H(), {esc, T} = h, W = h.S.world[s.file], dw = h.draftOf(s.file).world || {}, L = W?.levels;
    if (W?.failed || L?.problem) return '';      // not readable: the page itself says why, here it stays a picture with its name
    return `<span class="vh2-lv">${[['lucia', 'Lucia'], ['jason', 'Jason']].map(([key, name]) => {
      const c = L?.characters?.find(x => x.key === key), lv = dw.levels?.[key] || {};
      return `<span><b data-no-i18n>${name}</b>${RATES.map(([a, label, most]) => {
        const x = c?.levels?.[a], n = x ? Math.max(x.max, x.value) + 1 : most, now = x ? x.value + 1 : 0, to = lv[a] != null ? lv[a] + 1 : now;
        return `<span class="vh2-b"><i>${esc(T(label))}</i>${Array.from({length: n}, (_, i) => `<u class="${i < Math.min(now, to) ? 'on' : i < to ? 'new' : ''}"></u>`).join('')}<span class="vh">${x ? esc(T(`level ${to} of ${n}`)) : ''}</span></span>`;
      }).join('')}</span>`;
    }).join('')}</span>`;
  }

  // what a group's panel shows: its picture, and the lines under its name
  function face(id, s) {
    const h = H(), {esc, T, nf, nf2, S} = h, items = s.items || [], one = k => items.find(x => x.kind === k), line = (...x) => x.filter(Boolean).map(y => `<span>${y}</span>`).join('');
    if (id === 'crew') return {img: 'art/scenes/crew.webp', at: '66% 20%', more: levels(s)};
    if (id === 'closet') return {img: 'art/scenes/shirt.webp', at: '42% 20%', more: line(esc(T('Clothes, shoes, jewellery and saved outfits')))};
    if (id === 'garage') {
      const G = S.garage[s.file], cars = G && !G.failed && !G.problem ? G : null, n = cars?.vehicles?.length || 0;
      const names = [...new Set((cars?.vehicles || []).map(v => v.label || v.nice || '').filter(Boolean))].slice(0, 3);
      return {img: 'art/scenes/lowrider.webp', at: '24% 50%', more: cars ? line(esc(T(`${nf.format(n)} vehicles, ${nf.format(cars.freeSpots ?? 0)} free spots`)), names.length ? `<span data-no-i18n>${esc(names.join(', '))}</span>` : '') : ''};
    }
    if (id === 'guns') {
      const a = s.ammo || [], full = a.filter(x => x.full && x.value >= x.full).length;
      return {rack: true, more: a.length ? line(esc(T(`${nf.format(full)} of ${nf.format(a.length)} ammo types full`))) : ''};
    }
    if (id === 'money') {
      const b = one('bank'), v = one('savings'), changed = b && draft(s, b) !== b.value;
      return {img: 'art/scenes/vault.webp', at: '48% 20%', fig: b ? `<b class="vh2-fig" data-face="${b.inv}:${b.idx}" data-no-i18n>$${nf.format(draft(s, b))}</b>` : '',
        more: line(v ? `${esc(T('Family Savings'))} <b data-face="${v.inv}:${v.idx}" data-no-i18n>$${nf.format(draft(s, v))}</b>` : '', changed ? `${esc(T('was'))} <b data-no-i18n>$${nf.format(b.value)}</b>` : '')};
    }
    if (id === 'progress') { const p = h.overallOf(s), a = h.afterOf(s); return {img: 'art/scenes/robbery.webp', at: '82% 20%', fig: p != null ? `<b class="vh2-fig" data-no-i18n>${esc(nf2.format(a ?? p))}%</b>` : ''}; }
    if (id === 'map') return {img: 'art/scenes/map-poster.webp', at: '50% 45%', more: line(esc(T('Pick where you wake up')))};
    return {img: 'art/scenes/workshop.webp', at: '55% 50%', more: line(esc(T('Only in Vice Versa')))};
  }

  // a name is as big as its place allows. How wide it is depends on its letters (one of Japanese is as wide as two of ours), so it is
  // measured once it is there, and again when its font has come
  let soon = 0;
  const fit = () => {
    soon = 0;
    // the name stands on what is under it (its tabs), however many lines that takes
    for (const e of document.querySelectorAll('.vh2-in')) { if (grown && !watched.has(e)) { watched.add(e); grown.observe(e); } if (e.offsetHeight) e.parentElement.style.setProperty('--in', e.offsetHeight + 'px'); }
    for (const n of document.querySelectorAll('.vh2-n')) {
      const w = n.offsetWidth / parseFloat(getComputedStyle(n).fontSize);
      if (w) n.style.setProperty('--n', Math.max(6, w / .52).toFixed(2));
    }
  };
  // its tabs take another line when their words come in another language
  const grown = globalThis.ResizeObserver && new ResizeObserver(() => fitSoon()), watched = new WeakSet();
  const fitSoon = () => { soon ||= requestAnimationFrame(fit); };
  window.addEventListener('resize', fitSoon, {passive: true});
  document.addEventListener('transitionend', e => { if (e.propertyName === 'flex-grow') fitSoon(); });      // a panel is as wide as it gets: its lines are what they stay
  document.fonts?.addEventListener?.('loadingdone', fitSoon);

  let last = 'crew';      // the panel that is open; the one touched last stays open
  function panel(s) {
    const h = H(), {esc, T} = h, Sh = window.SGShell, W = h.S.world[s.file];
    fitSoon();
    return `<ul class="vh2" role="list">${Sh.groups().map(g => {
      const f = face(g.id, s), many = g.tabs.length > 1;
      return `<li class="vh2-p is-${g.id}${g.id === last ? ' is-open' : ''}" data-g="${g.id}">
        <div class="vh2-art" aria-hidden="true">${f.rack ? GUNS.map(x => `<img src="art/weapons/${x}-192.webp" alt="" decoding="async">`).join('') : `<img src="${esc(f.img)}" alt="" decoding="async"${f.at ? ` style="object-position:${f.at}"` : ''}>`}</div>
        <button type="button" class="vh2-go" data-vm="go" data-v="${esc(g.tabs[0].id)}"><span class="vh2-n" style="--n:${Math.max(6, T(g.name).length)}">${esc(T(g.name))}</span></button>
        <span class="vh2-t">${g.tabs.filter(t => t.count).map(t => `<span class="tag" data-count="${esc(t.count)}"></span>`).join('')}</span>
        <div class="vh2-in">${f.fig || ''}${f.more ? `<div class="vh2-l">${f.more}</div>` : ''}${many ? `<div class="vh2-subs">${g.tabs.map(t => `<button type="button" data-vm="go" data-v="${esc(t.id)}">${esc(Sh.nameOf(t.id))}</button>`).join('')}</div>` : ''}</div>
      </li>`;
    }).join('')}</ul>${!W ? `<p class="vh" role="status">${esc(T('Reading this save…'))}</p>` : ''}`;
  }
  const open = e => {
    const li = e.target.closest?.('.vh2-p');
    if (!li || li.classList.contains('is-open') || (e.type === 'pointerover' && e.pointerType === 'touch')) return;
    li.parentElement.querySelector('.is-open')?.classList.remove('is-open');
    li.classList.add('is-open'); last = li.dataset.g;
  };
  document.addEventListener('pointerover', open);
  document.addEventListener('focusin', open);

  // the bottom of the screen: the save's name, and the way on
  function bar(prompts) {
    const h = H(), {esc, T, S} = h, s = h.slotOf(S.slot), local = S.state.localEdit && !S.state.xboxCloud?.editorActive;
    const to = [...document.querySelectorAll('#route .step')].at(-1);
    return `<p class="vm-n"><b data-no-i18n>${esc(h.pendingDec(s) ? h.label(s) : h.missionName(s))}</b></p><div class="vm-acts">${prompts([['down', 'This save', '↓'], ['find', 'Find', '/'], ['menu', 'Menu', 'M']])}${
      to && !local && !to.disabled ? `<button type="button" class="vm-send" data-vm="send"><span>${esc(T(S.state.xboxCloud?.editorActive ? (S.state.xboxCloud.canSend === false ? 'Get my edited saves' : 'Send to Xbox') : 'Send back'))}</span></button>` : ''}</div>`;
  }
  window.SGHome = {head, panel, bar};
})();
