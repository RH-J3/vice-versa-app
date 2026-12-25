// EXTRAS: the frame of this unofficial version of Save Garage (not in official Save Garage): it works like the game's own
// menus. A picture fills the screen, a list stands on the left, and only what is chosen in the list is shown next to it.
//
// Nothing of Save Garage's is copied or moved. Its section is drawn in #panel as always; ROWS below names the parts of
// each section, the list is made from the parts that are there, and every part but the chosen one is switched off with an
// attribute (data-vm-off, ui/extras-shell.css). So each control keeps its id, data-act and behaviour, and whatever a Save
// Garage update adds that ROWS doesn't name stays in sight. A section ROWS doesn't know is shown whole, without a list.
//   part:  {title, els}            shows these elements
//   press: {title, els, btn}       presses Save Garage's own button (a category, a chapter) and shows els
// The menu (Settings, help, the steps, every section) is a sheet behind the Menu button. Home: ui/extras-home.js.
(() => {
  'use strict';
  const H = () => window.SGExtrasHost;
  const $ = (s, p = document) => p.querySelector(s), $$ = (s, p = document) => [...p.querySelectorAll(s)];
  const NARROW = window.matchMedia('(max-width: 899.98px)');
  const tr = s => (H().T || (x => x))(s);

  // the panels on the home page, and the tabs across the top inside one. A section named in none of them joins the last
  const GROUPS = [
    {id: 'crew', name: 'Crew', tabs: ['world', 'body', 'bodyparts', 'npcswap']}, {id: 'closet', name: 'Closet', tabs: ['wardrobe']}, {id: 'garage', name: 'Garage', tabs: ['garage']},
    {id: 'guns', name: 'Guns', tabs: ['ammo', 'consumables']}, {id: 'money', name: 'Money', tabs: ['money']}, {id: 'progress', name: 'Progress', tabs: ['completion', 'missions', 'trophies', 'stats']},
    {id: 'map', name: 'Map', tabs: ['teleport']}, {id: 'tools', name: 'Extras', tabs: ['extras', 'fix', 'all', 'data']}];
  function groups() {
    const known = new Set(GROUPS.flatMap(g => g.tabs)), all = H().SECTIONS.map(x => x[0]), rest = all.filter(x => x !== 'overview' && !known.has(x));
    return GROUPS.map((g, i) => ({...g, tabs: [...g.tabs.filter(t => all.includes(t)), ...(i === GROUPS.length - 1 ? rest : [])]})).filter(g => g.tabs.length);
  }
  const SHORT = {world: 'Lucia and Jason', body: 'Body shape', npcswap: 'Play as', ammo: 'Weapons and ammo', completion: '100%'};
  const nameOf = id => tr(SHORT[id] || H().SECTIONS.find(x => x[0] === id)?.[1] || id);
  // The picture behind each part: Rockstar's own screenshots and artwork (art/scenes, credited in art/CREDITS.md). A key is
  // a section (or section|tab): '' is its picture, '@lucia' and '@jason' the one for their parts, and the others are parts by
  // their English title, with lucia/ or jason/ before it where the two differ. A part with no picture of its own gets its section's.
  const PICS = {
    money: {'': 'vault', 'Family Savings': 'cash-shop', 'BuckMe pending': 'phone-pay', 'Bed stash': 'motel-bed'},
    ammo: {'': 'gun-table', '@lucia': 'lucia-police', '@jason': 'jason-bullets', 'lucia/Weapons carried': 'lucia-aims', 'jason/Weapons carried': 'jason-rifle', 'Fill everything': 'lock-and-load', 'Add guns': 'gun-seat'},
    consumables: {'': 'bar', '@lucia': 'lucia-drink', '@jason': 'jason-drink'},
    world: {'': 'crew', 'lucia/Strength, cardio and focus': 'lucia-gym', 'jason/Strength, cardio and focus': 'jason-gym', 'lucia/Health, stamina, melee and focus bars': 'lucia-fight', 'jason/Health, stamina, melee and focus bars': 'jason-fight', 'lucia/Weight': 'full-look', 'jason/Weight': 'shirt', 'jason/Repair body after an edit': 'jason-hurt', 'lucia/Special meter': 'lucia-police', 'jason/Special meter': 'jason-sparks', 'lucia/Skills': 'lucia-car-gun', 'jason/Skills': 'jason-bike', 'lucia/Criminal profile': 'lucia-prison', 'jason/Criminal profile': 'jason-police', 'Vest': 'vault', 'Wear the vest': 'vault', 'Remove body armour': 'vault', 'Armour': 'vault', 'Health': 'jason-hurt', 'Relationship': 'kiss', 'Time of day': 'sunset-tree', 'Reveal the map': 'map-poster', 'Reveal the map, but leave one region': 'map-poster', 'Radio tracks': 'studio', 'The Vault Radio': 'singers', 'News articles': 'news-chase', 'Phone contacts': 'phone-call'},
    body: {'': 'full-look', '@jason': 'jason-gym', 'lucia/Muscle': 'lucia-gym'},
    npcswap: {'': 'cast', '@jason': 'boobie'},
    bodyparts: {'': 'makeup'},
    'wardrobe|wd-tab-clothing': {'': 'clothes-shop', 'Tops': 'shirt', 'Bottoms': 'full-look', 'Shoes': 'boots', 'Hats and masks': 'hats', 'Glasses': 'glasses', 'Jewellery and watches': 'rings', 'Underwear and swimwear': 'lucia-drink', 'Bags and gloves': 'bag', 'Other clothing': 'merch', 'Worn by other characters': 'cast', 'Makeup, nails and grillz': 'makeup', 'Piercings': 'makeup', 'Hair': 'hair', 'Tattoos': 'tattoo', 'Phone cases and mods': 'phone-pay', 'Play as another character': 'cast'},
    'wardrobe|wd-tab-weapons': {'': 'lock-and-load', 'Weapon parts': 'gun-scope'},
    'wardrobe|wd-tab-outfits': {'': 'outfits', 'Story outfits': 'vintage-looks'},
    'wardrobe|wd-tab-editor': {'': 'shop-counter'},
    'wardrobe|wd-tab-barber': {'': 'salon', 'Hairstyle': 'hair', 'Eye colour': 'makeup', 'Character looks': 'nails', 'Play as another character': 'cast'},
    'wardrobe|wd-tab-tools': {'': 'shop-counter', 'Why the salon may be stuck': 'salon', 'Character glitches': 'full-look'},
    completion: {'': 'robbery', 'Where you are': 'road-trip', 'Story and side tasks': 'story', 'Collectibles': 'diving', 'Activities': 'fishing', 'Discovery': 'swamp', 'Missed events': 'street', 'Cheats': 'party', 'Clear gang operations already found': 'gang', 'Gang hideout watches': 'gunman', 'Heist prep': 'plan', 'Mod shop intros': 'workshop', 'Shooting range rewards': 'range', 'Stunt challenges on the map': 'dirt-bikes', 'Street encounters': 'street', 'What’s left to play in the game': 'road-trip'},
    missions: {'': 'story'},
    trophies: {'': 'party'},
    stats: {'': 'skyline', 'Progress': 'road-trip', 'Skills': 'jason-bike', 'Time and distance': 'swamp', 'Money earned': 'till', 'Wanted levels': 'news-chase', 'Records': 'range', 'Trophy counters': 'party', 'Gadgets': 'gadget'},
    teleport: {'': 'map-poster'},
    extras: {'': 'workshop', 'Forced looks': 'clothes-shop', 'Bring back encounters': 'street', 'Compare, Vault and Scout': 'vault', 'Pickup tail lights': 'tail-light', 'Inner lens tint': 'tail-light', 'My garage': 'collection', 'Tow hitch test': 'mud-truck', 'Factory parts': 'suv', 'Police kit test': 'news-chase', 'Engine swap test': 'hood-up', 'Clock lab': 'sunset-tree', 'Tough lab': 'jason-sparks', 'Missable clothes': 'shop-counter', 'Standout spawns': 'pickup', 'Vice Studio 3D': 'cheetah'},
    fix: {'': 'workshop', 'Pairing, sending and PS Plus': 'phone-call'},
    all: {'': 'skyline'},
    data: {'': 'skyline'},
    'garage|mine': {'': 'house', 'Upgrade all parked cars': 'hood-up', 'Find or filter cars': 'collection'},
    'garage|trunks': {'': 'gun-seat'},
    'garage|add': {'': 'car-lot', 'Sports cars': 'cheetah', 'Supercars': 'cheetah-front', 'Muscle Cars': 'off-road', 'Coupes': 'classic', 'Sedans': 'lowrider', 'SUVs': 'suv', 'Pickups': 'pickup', 'Bikes': 'motorbike'},
    'garage|police': {'': 'news-chase'},
    'garage|special': {'': 'collection', 'Edition cars': 'cheetah', 'Special vehicles': 'mud-truck'},
    'garage|props': {'': 'house'},
    'garage|share': {'': 'race-car'},
  };
  // where the subject of a picture is, from its left side (%), when it isn't in the middle
  const FOCUS = {'lucia-aims': 45, 'jason-police': 42, bag: 60, bar: 55, 'car-lot': 45, 'cash-shop': 55, cheetah: 35, 'cheetah-front': 55, classic: 45, 'clothes-shop': 45, crew: 70, 'dirt-bikes': 45, diving: 45, fishing: 12, gadget: 55, 'gun-scope': 35, 'gun-seat': 80, 'gun-table': 60, gunman: 80, hair: 55, house: 35, 'jason-bike': 55, 'jason-bullets': 28, 'jason-drink': 60, 'jason-fight': 85, 'jason-sparks': 35, 'lock-and-load': 45, 'lucia-car-gun': 60, 'lucia-drink': 45, 'lucia-fight': 65, 'lucia-police': 16, merch: 65, motorbike: 45, nails: 40, 'news-chase': 40, 'off-road': 45, outfits: 45, party: 45, 'phone-call': 60, plan: 55, 'race-car': 60, range: 25, 'road-trip': 60, robbery: 60, salon: 25, story: 45, 'sunset-tree': 40, tattoo: 55, vault: 55, 'vintage-looks': 45, workshop: 55};
  const scene = name => ({img: `art/scenes/${name}.webp`, at: FOCUS[name] ?? 50});
  let sceneFor = '', sceneIs = null;
  function pictureOf(tab, r) {
    const sub = tab === 'garage' ? 'garage|' + (H().S.ga?.sub || 'mine') : tab === 'wardrobe' ? ctx() : tab, id = [sub, r?.key, r?.title, r?.face].join('|');
    if (id === sceneFor) return sceneIs;
    const all = PICS[sub] || PICS.data, face = r?.face || '', named = r && Object.keys(all).find(k => k && k[0] !== '@' && (k.includes('/') ? k.startsWith(face + '/') && face : true) && tr(k.replace(/^(lucia|jason)\//, '')) === r.title);
    sceneFor = id;
    return sceneIs = scene(all[named] || all['@' + face] || all['']);
  }

  // ---------------------------------------------------------------- what stands in the list
  // the words of an element without its badges, counts and pictures
  function words(el) {
    if (!el) return '';
    const c = el.cloneNode(true);
    for (const x of c.querySelectorAll('.risk, .tag, .n, .exp-mark, .mx-count, .mg3-count, .ga3-h-n, .fig, .tgrade, svg, .cp3-sum-s, .wd3-tab-sub, .ga-tab-n, .vh')) x.remove();
    return c.textContent.replace(/\s+/g, ' ').trim();
  }
  const HEAD = 'summary .cp3-sum-t, summary .pm-text > span, .mg3-name, .pp3-field-head .name, .me-event .name, h2, h3, h4, legend, summary';
  const part = (els, o = {}) => { els = [els].flat().filter(Boolean); return els.length ? {els, title: o.title ? tr(o.title) : words($(HEAD, els[0])), ...o, ...(o.title ? {title: tr(o.title)} : {})} : null; };
  const parts = (p, sel, o = {}) => $$(sel, p).map(e => part(e, typeof o === 'function' ? o(e) : o));
  const press = (btn, els, o = {}) => ({btn, els: [els].flat().filter(Boolean), title: words(btn), on: btn.getAttribute('aria-pressed') === 'true' || btn.getAttribute('aria-selected') === 'true' || btn.classList.contains('is-on'), ...o});
  const count = (n, one, many) => n ? `${H().nf.format(n)}` : '';
  const HELP = 'About';
  const money = el => { const i = $('input[data-edit="money"]', el); return i && i.value !== '' ? '$' + H().nf.format(+i.value) : $('.mg3-now .fig', el)?.textContent || ''; };
  const levels = el => $$('.ring-val', el).map(x => x.textContent.trim()).join(' · ');
  // a list of categories Save Garage draws as buttons, with its own group headings
  function cats(p, nav, els) {
    let group = '';
    return $$(`${nav} > li`, p).flatMap(li => {
      if (li.classList.contains('wd-group')) { group = words(li); return []; }
      const b = $('button', li);
      return b ? [press(b, els, {title: words($('.nm, .wd-cat-l', b) || b), val: $('.n', b)?.textContent.trim() || '', group})] : [];
    });
  }
  // the car fills the screen when there is a studio picture of it. A photo from the game's phone is small and has its street
  // in it: that one stands in the card (body.vm-photo), in front of the garage's own scene
  const carPic = li => {
    const h = H(), G = h.S.garage[h.S.slot], b = $('.ga-vcard-pic.is-render', li), key = $('.wd-3d-link', li)?.dataset.key;
    const so = key && (G?.standouts || []).find(x => x.model === key && x.image);
    return so ? {img: 'art/standouts/' + so.image} : {img: b?.dataset.src || '', cut: true};
  };
  // a wall with nothing on it is no wall: its words get a card, and the picture is seen
  const bare = p => !!$('#wd-items > .empty', p) && !$('[data-wd-q]', p)?.value && !$('[data-wd-game]', p)?.checked;
  const ROWS = {
    money: p => [...parts(p, '.mg3-main', e => ({val: money(e), fig: money(e)})), ...parts(p, '.mx-more .mg3-card', e => ({val: money(e), fig: money(e)})), ...parts(p, '.mx-learn', {group: HELP})],
    ammo: p => [part($('.mg3-hero', p), {title: 'Fill everything'}), ...$$('.mg3-who', p).flatMap((s, i) => {
      const group = words($('h3', s)), who = i ? 'jason' : 'lucia';
      return [part($('.mg3-cards', s), {title: 'Ammo', group, val: String($$('.mg3-ammo', s).length), face: who}), part($('.mg3-carried', s), {title: 'Weapons carried', group, val: $('.mg3-carried .mg3-count', s)?.textContent, face: who, full: true})];
    }), ...parts(p, '.mg3-guns > .exp-fold', {group: 'More'}), ...parts(p, '.guns', {group: 'More', full: true})],
    consumables: p => [part($('.mg3-hero', p), {title: 'Fill everything'}), ...$$('.mg3-who', p).map((e, i) => part(e, {val: String($$('.cons > li', e).length), face: i ? 'jason' : 'lucia'})), ...parts(p, '.mg3-about', {group: HELP})],
    world: p => [...$$('.pp3-char', p).flatMap(s => { const who = s.id.replace('who-', ''), group = words($('h3', s)); return parts(s, '.pp3-field', e => ({group, val: levels(e), face: who})); }),
      ...$$('.pp3-group', p).flatMap(s => { const f = $$('.pp3-field', s), group = words($('h3, h2', s)); return f.length ? f.map(e => part(e, {group})) : [part(s, {group: 'Together', over: group, title: 'Relationship', val: $('input', s)?.value || ''})]; })],
    body: p => {
      const l = $('.cl-sl-list', p), out = [];
      for (const e of l ? l.children : []) { if (e.classList.contains('cl-sl-g')) out.push(part(e, {title: words(e), group: 'Body sliders', els: [e]})); else out.at(-1)?.els.push(e); }
      for (const r of out) r.val = String(r.els.filter(e => e.classList.contains('cl-sl')).length);
      return [...out, part($('.bs-code', p), {title: 'Body code', group: 'More'})].map(r => r && Object.assign(r, {face: who(p)}));
    },
    npcswap: p => [part([$('.ns-pick', p), $('.bs-link', p)], {title: 'Pick a character', full: true}), part($('.ns-npct', p), {title: 'Tattoos from others', full: true}), ...parts(p, '.ns-hash, .ns-addc, .ns-adv', {group: 'More'}), ...parts(p, '.ns-page > .wd3-fold', {group: HELP})].map(r => r && Object.assign(r, {face: who(p)})),
    wardrobe: p => {
      if (['editor', 'fursuit', 'people'].includes(H().S.wd?.sub)) return [];      // the Outfit editor and the Fursuit are one tool each, with lists of their own: they get the whole width
      const views = $$('.wd3-view', p), w = who(p);
      const own = views.length ? views.map(b => press(b, $('.wd-stage-card', p), {full: true, title: words($('.wd3-view-lbl', b) || b), val: $('.wd3-view-n', b)?.textContent.trim() || ''}))
        : $('.wd-tools-grid', p) ? [...parts(p, '.wd-tools-grid > .wd-tool-sec, .wd-fixes-wrap > *')]
        : $('.wd-barber, .wd-eyes', p) ? [part($('.wd-barber', p), {title: 'Hairstyle'}), part($('.wd-eyes', p), {title: 'Eye colour'}), part($('.cl-stage', p), {title: 'Character looks', full: true})]
        : [...$$('.wd-mode-bar button', p).map(b => press(b, $$('#wd-stage > :not(.wd3-fold, .wd-mode-bar)', p), {title: words($('span', b) || b), val: $('.n', b)?.textContent.trim() || '', full: !bare(p)})), ...cats(p, '.wd-cats', $('.wd-layout', p)).map(r => Object.assign(r, {full: true}))];
      return [...own, ...(views.length || $('.wd-mode-bar', p) ? [] : [part($('.wd3-intro', p), {title: 'Unlock everything', group: 'More'})]), part($('.cl-promo', p), {group: 'More'}), part($('.wd3-foot', p), {group: 'More'}), ...parts(p, '#wd-stage > .wd3-fold', {group: HELP})].map(r => r && Object.assign(r, {face: w}));
    },
    garage: p => GARAGE[H().S.ga?.sub || 'mine']?.(p) || [],
    completion: p => [part($('.comp-summary', p), {title: 'Where you are', val: $('.comp-summary .big', p)?.textContent.trim()}), ...parts(p, '.cp3-card', e => ({group: 'Checklist', val: ($('.cp3-of', e)?.textContent.match(/\d[\d.,]*/g) || []).slice(0, 2).sort((a, z) => a.replace(/\D/g, '') - z.replace(/\D/g, '')).join(' / ')})),
      ...parts(p, '.cp3-rest .cp3-fold', {group: 'More you can do'}), ...parts(p, '.cp3-exp .cp3-fold', {group: 'Experiments'})],
    missions: p => [part($('.ms-hero', p), {title: 'Up next', img: $('.ms-hero-art img', p)?.src, word: words($('.ms-hero-t [data-no-i18n]', p))}), ...$$('.ms-stop', p).map(b => press(b, $('.ms-ch', p), {title: words($('.ms-stop-t', b)), val: words($('.ms-stop-c', b)).replace('/', ' / '), full: true, group: 'Story', img: $('img', b)?.src.replace('-sm.', '.'), on: b.getAttribute('aria-selected') === 'true'})),
      ...parts(p, '.ms-how', {group: HELP})],
    trophies: p => [part($('.comp-summary', p), {title: 'Where you are', val: words($('.comp-summary .big', p))}), ...parts(p, '#panel > section', {}), part($('.cp3-riskbox', p), {title: 'Trophies and risk', group: HELP})],
    stats: p => [...parts(p, '.pp3-sgroup', e => ({val: String($$('.pp3-stat', e).length)})), part($('.pp3-boost', p), {title: 'Max all stats', group: 'More'})],
    data: p => parts(p, '.pp3-sgroup', e => ({val: String($$('.pp3-item', e).length), title: words($('h3', e)).split(':')[0]})),
    extras: p => $$('.rx-subs [data-ra="sub"]', p).map(b => press(b, $$('.rx > :not(.section-head, .section-head + .detail, .rx-subs)', p))),
    fix: p => [...parts(p, '.st3-fix-group', e => ({val: String($$('.st3-fix', e).length)})), part($('.st3-other', p), {title: 'Something else', group: 'More'})],
  };
  const GARAGE = {
    mine: p => [...$$('.ga-gsec', p).flatMap(s => {
      const group = words($('.ga-gsec-title .nm, h4, h5', s)), free = $('.ga3-frees', s);
      return [...$$('.ga-vcard:not(.ga3-free)', s).map(li => { const title = words($('.ga-vcard-title .nm', li)); return part(li, {title, id: li.id, group, val: words($('.ga-mini-plate', li)).replace(/\s+/g, ' '), ...carPic(li), word: title, car: true}); }),
        free && part(free, {title: $('.ga3-free:not(.is-taken-slot)', free) ? 'Free spots' : 'Taken', id: 'free' + (s.querySelector('[id^="ga-g-"]')?.id || group), group, val: String($$('.ga3-free:not(.is-taken-slot)', free).length || '')})];
    }), part($('.ga-up-bar', p), {title: 'Upgrade all parked cars', group: 'All your cars'}), ...parts(p, '.ga-bulk-d', {group: 'All your cars'}), part([$('.ga-mine-bar', p), $('.ga-loose-sec > .ga-gsec-head', p)], {title: 'Find or filter cars', group: 'All your cars'}), ...parts(p, '.ga-tracker', {group: 'All your cars'})],
    trunks: p => $$('.gtr-veh', p).map(b => press(b, $('.gtr-wrap', p), {title: words($('.gtr-vname', b) || b), id: b.dataset.guid, full: true, val: $('.gtr-vmeta', b)?.textContent.match(/\$[\d,.]+\w?|\d+\/\d+/g)?.at(-1)?.replace('/', ' / ') || ''})),
    add: p => cats(p, '.wd-cats', $('.ga-add', p)).map(r => Object.assign(r, {full: true})),
    police: p => [...parts(p, '.gp-group', e => ({full: true, val: String($$('li', e).length)})), ...parts(p, '.gp-editor', {group: 'More'})],
    special: p => parts(p, '.ga-eds, .ga-standouts, .ga-specials', {full: true}),
    props: p => [part($('.ga-props > .ga-prop-grid', p), {title: 'Garages and properties', full: true}), ...parts(p, '.ga-unown', {}), part($('.ga-props > .ga-exp', p), {title: 'Experimental places'})],
    share: p => parts(p, '#ga-stage > .group', {}),
  };
  const EXP = ':is(.ga-exp-top, .ns-exp, .comp-exp-top, .wd-exp-top, .cons-exp-top, .guns-exp-top)';
  const who = p => $('.is-on.is-jason, .is-jason[aria-pressed="true"]', p) ? 'jason' : 'lucia';
  // a section's own title and introduction: the frame says the name, so these are the list's last row
  const INTRO = '.mx-head, #panel > .section-head:first-child, .pp3-adv, .mg3 > .section-head, .ns-head, .bs-head, .rx > .section-head, .rx > .section-head + .detail, .fix > .section-head, .fix > .section-head + .detail, .ga3-lead, .ga-sum, .ga-own > .note, .ga-own > .section-head + .note, .gp > .section-head, .ga-add > .section-head, .ms-credit';

  // ---------------------------------------------------------------- the frame
  let ui = null, sheet = null, rail = null, back = null, rows = [], cur = null, lastKey = '', timer = 0;
  const pick = {};      // section|sub -> the key of the row chosen there
  const shown = () => { const h = H(); return h.view() === 'edit' && !!h.slotOf(h.S.slot) && h.S.shownView !== 'vv-start'; };
  const tabNow = () => { const h = H(); return h.SECTIONS.some(x => x[0] === h.S.tab) ? h.S.tab : 'overview'; };
  const subs = tab => tab === 'garage' ? $$('#panel .ga-subtabs [role="tab"]') : tab === 'wardrobe' ? $$('#panel .wd3-tabs [role="tab"]') : [];
  const ctx = () => { const t = tabNow(), s = subs(t).find(b => b.getAttribute('aria-selected') === 'true'); return t + '|' + (s?.id || ''); };
  const searching = p => $$('[data-pp3-q]', p).some(i => i.value.trim());

  function read(p) {
    const tab = tabNow(), make = ROWS[tab];
    let out = [];
    if (make && !(tab === 'garage' && H().S.ga?.sub === 'merge')) { try { out = make(p).filter(r => r && r.els.length && r.title); } catch (e) { console.error('extras-nav: the list', e); out = []; } }
    if (!out.length) return [];
    const intro = $$(INTRO, p).filter(e => !e.parentElement.closest(INTRO));
    if (intro.length) out.push({els: intro, title: tr('About this page'), group: HELP, about: true});
    if (out.length < 2) return [];
    const seen = {};
    // about rows and extras last, whatever order they were found in
    out = [...out.filter(r => r.group !== HELP), ...out.filter(r => r.group === HELP)];
    for (const r of out) { const k = (r.btn ? 'b' : '') + (r.id || (r.group || '') + '/' + r.title); seen[k] = (seen[k] || 0) + 1; r.key = k + (seen[k] > 1 ? seen[k] : ''); }
    return out;
  }

  // shows the chosen part and switches the others off; safe to run as often as wanted
  function apply() {
    const p = $('#panel');
    if (!ui || !shown() || tabNow() === 'overview' || !p) { rows = []; cur = null; document.body.classList.remove('vm-has', 'vm-wide', 'vm-full', 'vm-about', 'vm-car', 'vm-photo', 'vm-nobody', 'vm-studio', 'vm-detail', 'vm-notabs'); return; }
    rows = read(p);
    const c = ctx(), all = searching(p);
    cur = rows.find(r => r.key === pick[c]) || null;
    if (cur?.btn && !cur.on) cur = rows.find(r => r.btn && r.on) || cur;      // Save Garage's own button says which one is on
    cur ||= rows.find(r => r.btn && r.on) || rows[0] || null;
    const want = new Set(all ? rows.filter(r => !r.about).flatMap(r => r.els) : cur?.els || []), off = new Set(), path = new Set(), on = new Set();
    for (const r of rows) for (const e of r.els) {
      if (!want.has(e)) off.add(e);
      for (let a = e.parentElement; a && a !== p; a = a.parentElement) (want.has(e) ? on : path).add(a);
    }
    for (const a of path) if (!on.has(a) && !want.has(a)) off.add(a);
    for (const e of [...want]) for (let a = e; a && a !== p; a = a.parentElement) off.delete(a);
    for (const e of $$('[data-vm-off]', p)) if (!off.has(e)) e.removeAttribute('data-vm-off');
    for (const e of off) if (!e.hasAttribute('data-vm-off')) e.setAttribute('data-vm-off', '');
    const open = new Set([...want, ...on].filter(e => e.tagName === 'DETAILS'));
    for (const e of $$('[data-vm-open]', p)) if (!open.has(e)) { e.removeAttribute('data-vm-open'); $(':scope > summary', e)?.removeAttribute('tabindex'); }
    // the chosen part's own fold stays open, and its summary is its heading (with its badges); one around it needs no heading
    for (const e of open) {
      const v = !want.has(e) ? 'around' : $$('h3, h4, h5', e).some(x => !x.closest('summary') && words(x) === words($(HEAD, e))) ? 'twin' : '';
      if (!e.open) e.open = true;
      if (e.getAttribute('data-vm-open') !== v) { e.setAttribute('data-vm-open', v); $(':scope > summary', e)?.setAttribute('tabindex', '-1'); }
    }
    const b = document.body;
    b.classList.toggle('vm-has', rows.length > 0);
    b.classList.toggle('vm-wide', !rows.length);
    b.classList.toggle('vm-full', !!cur?.full || all);
    b.classList.toggle('vm-about', !!cur?.about);
    b.classList.toggle('vm-car', !!cur?.car && !all); b.classList.toggle('vm-nobody', !!cur && !cur.face && !all);
    const M = H().S.models3d; b.classList.toggle('vm-photo', !!cur?.car && !cur.img && !!M && !M.loading && (!!M.failed || M.manifest !== undefined));
    b.classList.toggle('vm-studio', tabNow() === 'garage' && H().S.ga?.sub === 'merge');
    if (!rows.length) b.classList.remove('vm-detail');
    // the outfit wall and the hair card are the page itself: on a phone they open at once, with the list a step back.
    // So does a page with a card that says a face is gone: behind the list nobody would find its button
    else if (fresh && ($('[data-closet]', p) || $$('.cl-mend', p).some(e => !e.closest('[data-vm-off]')))) { fresh = false; b.classList.add('vm-detail'); }
    name(p, all);
    figures(p); sideways(p);
    duo();
    draw();
  }
  // the part's card is called by its name in the list (extras-shell.css writes it from data-word, whose it is from
  // data-over), so the same name inside the part is left to screen readers
  const TWIN = 'summary .cp3-sum-t, summary .pm-text > span, .mg3-name, .pp3-field-head .name, .ga-vcard-title .nm, .pp3-char-head h3, .cl-sl-g, h2, h3, h4, legend, summary';
  function name(p, all) {
    const card = !!cur && !cur.full && !all, twins = new Map(), set = (k, v) => { if (!v) p.removeAttribute(k); else if (p.getAttribute(k) !== v) p.setAttribute(k, v); };
    const over = !card ? '' : cur.over || (cur.group && cur.group !== HELP && cur.group !== cur.title && (cur.car || tabNow() === 'world') ? cur.group : '');
    set('data-word', card ? cur.title : ''); set('data-over', over && tr(over));
    if (card) for (const box of cur.els) {
      const all = [...(box.matches(TWIN) ? [box] : []), ...$$(TWIN, box)], e = all.find(x => words(x) === cur.title), g = over && all.find(x => words(x) === over);
      if (e) twins.set(e, e.tagName === 'SUMMARY' && $('.risk, .tag, .cp3-sum-s, .note', e) ? 'badges' : '');
      if (g) twins.set(g, '');
    }
    if (over && cur.face) { const h = $(`#who-${cur.face} > .pp3-char-head h3`, p); if (h) twins.set(h, ''); }
    else if (over) { const g = cur.els[0].closest('.pp3-group'), h = g && $$('h3, h2', g).find(x => words(x) === over); if (h) twins.set(h, ''); }
    for (const e of $$('[data-vm-twin]', p)) if (!twins.has(e)) e.removeAttribute('data-vm-twin');
    for (const [e, v] of twins) if (e.getAttribute('data-vm-twin') !== v) e.setAttribute('data-vm-twin', v);
  }
  // how far a line is pulled (--p, for its white part), and a sum of money with its commas (data-fig), for extras-pages.css
  function figures(p = $('#panel')) {
    if (!p) return;
    for (const i of $$('input[type="range"]', p)) {
      const a = +i.min || 0, z = i.max === '' ? 100 : +i.max, v = (z > a ? (i.value - a) / (z - a) * 100 : 0).toFixed(1) + '%';
      if (i.style.getPropertyValue('--p') !== v) i.style.setProperty('--p', v);
    }
    for (const i of $$('input[data-edit="money"]', p)) {
      const b = i.closest('.with-unit'), v = i.value === '' ? '' : H().nf.format(+i.value);
      if (b && (b.getAttribute('data-fig') || '') !== v) b.toggleAttribute('data-fig', !!v) && b.setAttribute('data-fig', v);
    }
  }
  // the row of guns goes sideways: the wheel turns it, and it stays where it was when the page is drawn again
  let gunsAt = 0;
  function sideways(p) {
    const s = $('.wd-gun-strip', p);
    if (!s || s.vvWheel) return;
    s.vvWheel = true; s.scrollLeft = gunsAt;
    const on = $('.is-on', s), a = on?.getBoundingClientRect(), b = s.getBoundingClientRect();
    if (a && (a.left < b.left || a.right > b.right)) s.scrollLeft += a.left - b.left - b.width / 3;
    s.addEventListener('scroll', () => { gunsAt = s.scrollLeft; }, {passive: true});
    s.addEventListener('wheel', e => {
      if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const at = s.scrollLeft; s.scrollLeft += document.dir === 'rtl' ? -e.deltaY : e.deltaY;
      if (s.scrollLeft !== at) e.preventDefault();
    }, {passive: false});
  }
  const later = () => { if (!timer) timer = requestAnimationFrame(() => { timer = 0; apply(); }); };

  // the Lucia and Jason switch above a part follows the part on show, and picks the same part of the other one
  const twinOf = who => cur && cur.face !== who ? rows.find(r => r.face === who && r.title === cur.title) || rows.find(r => r.face === who) : null;
  function duo() {
    if (tabNow() !== 'world' || !cur?.face) return;
    const S = H().S, box = $('#panel .pp3-duo');
    S.pp3Who = cur.face;
    if (box && box.dataset.show !== cur.face) box.dataset.show = cur.face;
    for (const b of $$('#panel [data-act="pp3-who"]')) { const v = String(b.dataset.who === cur.face); if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); }
  }
  function choose(r, by) {
    if (!r) return;
    pick[ctx()] = r.key;
    if (r.btn && r.btn.isConnected && !r.on) r.btn.click();
    if (by) { document.body.classList.add('vm-detail'); window.scrollTo(0, 0); }
    apply();
    // a car opens with its settings, not with one more button
    if (r.car && by) { const b = $('.ga-cust-btn:not(.is-open)', cur?.els[0]); if (b) { b.click(); apply(); } }
  }
  // something outside the list asks for an element (Find a feature, a problem's own link): show the part it is in
  function reveal(el) {
    if (!shown() || !el?.closest?.('#panel')) return;
    apply();
    let r = rows.find(x => !x.about && x.els.some(e => e.contains(el)) && (!x.btn || x.on)) || null;
    // a heading over several parts: the first part under it
    for (let a = el.parentElement; !r && a && a.id !== 'panel' && !a.parentElement?.matches('#panel'); a = a.parentElement) r = rows.find(x => !x.about && !x.btn && x.els.some(e => a.contains(e))) || null;
    if (r && r !== cur) { pick[ctx()] = r.key; apply(); }
    if (rows.length) document.body.classList.add('vm-detail');
  }
  const hid = el => !!el.closest('#panel') && !el.closest(INTRO) && (!!el.closest('[data-vm-off]') || (NARROW.matches && document.body.classList.contains('vm-has') && !document.body.classList.contains('vm-detail')));

  // how long a title is, in letters of ours: on a phone a long one is set smaller, so it doesn't run into the cash next to it
  const wide = s => [...s].reduce((n, c) => n + (c > '\u2e7f' ? 2.2 : 1), 0).toFixed(1);
  const put = (el, html) => { if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; return true; } return false; };
  // big words get smaller until the longest of them fits its box: none is cut or broken over two lines
  let sizes = new WeakMap();
  function fit(el, least) {
    const key = [innerWidth, document.documentElement.dataset.textSize, el?.textContent].join('|');
    if (!el || !el.clientWidth || sizes.get(el) === key) return;
    el.style.fontSize = '';
    const over = el.scrollWidth / el.clientWidth;
    if (over > 1) el.style.fontSize = Math.max(least, parseFloat(getComputedStyle(el).fontSize) / over * .98).toFixed(1) + 'px';
    sizes.set(el, key);
  }
  // on a phone a long name, or the sign beside the way back, may need the room of the words before the sums: those go, the sums stay.
  // A sign too long for that too is only its mark there (the page says it in full)
  let headKey = '', tight = '';
  function fitHead() {
    const t = $('.vm-t', ui.ti), risk = $('.risk', ui.ti), top = ui.ti.parentElement, root = document.documentElement;
    const at = [innerWidth, root.lang, root.dataset.textSize, document.fonts?.status].join('|'), key = [at, ui.ti.textContent, ui.cash.textContent.length].join('|');
    if (!t?.clientWidth || (key === headKey && sizes.has(t))) return;
    headKey = key;
    const long = () => !!risk && risk.scrollWidth > risk.clientWidth + 1;
    const set = on => { top.classList.toggle('is-tight', on); sizes.delete(t); fit(t, 17); };
    risk?.classList.remove('is-sign');
    set(NARROW.matches && tight === at);
    const name = t.scrollWidth > t.clientWidth + 1;
    if (NARROW.matches && tight !== at && (name || long())) { set(true); if (name || !long()) tight = at; else set(false); }
    if (NARROW.matches && long()) risk.classList.add('is-sign');
  }
  function draw() {
    const h = H(), {esc, ic, nf, S} = h, tab = tabNow(), g = groups().find(x => x.tabs.includes(tab)) || groups()[0], own = subs(tab), s = h.slotOf(S.slot);
    // the name, and the way back
    const here = own.find(b => b.getAttribute('aria-selected') === 'true');
    const title = here ? words($('.ga-tab-lbl', here) || here) : nameOf(tab);
    const risk = $('#panel .mx-eyebrow .risk, #panel > .section-head > .risk, #panel .pp3-adv-head .risk, #panel .section-head > .risk')?.outerHTML.replace(/ id="[^"]*"/g, '') || '';
    put(ui.ti, `<button type="button" class="vm-crumb" data-vm="back">${ic('chevron-right')}<span>${esc(title === tr(g.name) ? tr('Home') : tr(g.name))}</span></button><p class="vm-t" style="--n: ${wide(title)}">${esc(title)}</p>${risk}`);
    const d = h.draftOf(s.file), it = k => (s.items || []).find(x => x.kind === k), val = x => { const e = d.money[`${x.inv}:${x.idx}`]; return e ? e.newValue : x.value; };
    put(ui.cash, [['bank', 'Bank'], ['savings', 'Savings']].map(([k, n]) => [it(k), n]).filter(x => x[0]).map(([x, n]) => `<div><small>${esc(tr(n))}</small> <b data-no-i18n>$${nf.format(val(x))}</b></div>`).join(''));
    fitHead();
    // the slanted tabs: a section's own, else the sections of this group
    const tabs = own.length ? own.map((b, n) => `<button type="button" data-vm="sub" data-n="${n}"${b === here ? ' aria-current="true"' : ''}><span>${esc(words($('.ga-tab-lbl', b) || b))}</span></button>`)
      : g.tabs.length > 1 ? g.tabs.map(t => `<button type="button" data-act="tab" data-tab="${esc(t)}"${t === tab ? ' aria-current="page"' : ''}><span>${esc(nameOf(t))}</span><span class="tag" data-count="${esc(t)}"></span></button>`) : [];
    const was = ui.tabs.contains(document.activeElement);
    if (put(ui.tabs, tabs.join(''))) { h.counts?.(); const a = $('[aria-current]', ui.tabs); a?.scrollIntoView?.({block: 'nearest', inline: 'center'}); if (was) a?.focus({preventScroll: true}); }
    ui.tabs.hidden = !tabs.length;
    document.body.classList.toggle('vm-notabs', !tabs.length);
    // the list
    let group;
    const html = rows.map((r, n) => {
      const head = r.group && r.group !== group ? `<li class="vm-g">${esc(tr(r.group))}</li>` : ''; group = r.group;
      const changed = r.els.some(e => $('.changed, .is-changed', e)) && !r.btn;
      return `${head}<li><button type="button" class="vm-r" data-vm="row" data-n="${n}"${r === cur ? ' aria-current="true"' : ''}><span>${esc(r.title)}</span>${changed ? `<i class="vm-ch" title="${esc(tr('Changed'))}"></i>` : ''}${r.val ? `<b data-no-i18n>${esc(r.val)}</b>` : ''}</button></li>`;
    }).join('');
    const top = ui.list.scrollTop, f = ui.list.contains(document.activeElement) ? document.activeElement.dataset.n : null;
    if (put(ui.list, rows.length ? `<ul>${html}</ul>` : '')) {
      ui.list.scrollTop = top;
      if (f != null) $('[aria-current]', ui.list)?.focus({preventScroll: true});
      const a = $('[aria-current]', ui.list);
      if (a && ui.list.dataset.at !== ctx() + cur?.key) { ui.list.dataset.at = ctx() + cur?.key; const y = a.offsetTop; if (y < ui.list.scrollTop + 40 || y > ui.list.scrollTop + ui.list.clientHeight - 70) ui.list.scrollTop = y - ui.list.clientHeight / 3; }
    }
    if (cur?.img) stage(cur.img, !!cur.cut); else { const s = pictureOf(tab, cur); stage(s.img, false, s.at); }
    const word = cur?.word || cur?.fig || cur?.title || title;
    put(ui.hero, `<p class="${word.length > 13 || /\S{9}/.test(word) ? 'is-long' : ''}">${esc(word)}</p>${cur?.car && cur.val ? `<span data-no-i18n>${esc(cur.val)}</span>` : cur?.fig ? `<span>${esc(cur.title)}</span>` : cur?.group && !cur.about ? `<span>${esc(tr(cur.group))}</span>` : ''}`);
    fit($('p', ui.hero), 28);
    // what the buttons do from here
    const lead = words($('#panel :is(.mx-lead, .wd3-lead, .pp3-adv-line, .mg3-lead), #panel > .section-head > p, #panel .rx > .detail'));
    const n = rows.indexOf(cur);
    put(ui.bar, `<p class="vm-n">${rows.length ? `<b data-no-i18n>${n + 1} / ${rows.length}</b>` : ''}<span>${esc(lead)}</span></p><div class="vm-acts">${prompts([['back', backWord(), 'Esc'], ['find', 'Find', '/'], ['menu', 'Menu', 'M']])}</div>`);
  }
  // "Back" is the back of a car or a body in the dictionaries: the button asks for "Go back" there
  const backWord = () => { const t = tr('Go back'); return t === 'Go back' ? 'Back' : t; };
  const prompts = list => list.map(([k, name, key]) => `<button type="button" data-vm="${k}"${k === 'menu' ? ` aria-haspopup="true" aria-expanded="${isOpen()}"` : ''}><span>${H().esc(tr(name))}</span><kbd aria-hidden="true" data-no-i18n>${key}</kbd></button>`).join('');

  let shotNow = '', fresh = false;             // fresh: another page since the list was last drawn
  function stage(src, cut, at) {
    if (src === shotNow) return;
    shotNow = src;
    const i = document.createElement('img');
    i.alt = ''; i.decoding = 'async'; i.className = cut ? 'is-cut' : at != null ? 'is-scene' : '';
    if (at != null) i.style.setProperty('--at', at + '%');
    i.onload = () => { if (shotNow !== src) return; const old = $$('img', ui.stage), c = ui.stage.classList; if (cut || c.contains('is-cut')) old.forEach(x => x.remove()); ui.stage.append(i); c.toggle('is-cut', cut); void i.offsetWidth; i.classList.add('is-in'); setTimeout(() => old.forEach(x => x.remove()), 420); };
    i.src = src;
  }

  function setBar(html) { if (put(ui.bar, html)) H().counts?.(); }

  // ---------------------------------------------------------------- the sheet: every section, the steps, settings, help
  const isOpen = () => document.body.classList.contains('vv-menu');
  // the credits and licence lines at the foot of every page: inside a section there is no foot, so the menu ends with them
  function legal() {
    const from = $('.shell-main > .foot'), box = $('.vs-foot', sheet);
    if (!from || !box) return;
    const c = from.cloneNode(true);
    for (const e of $$('[id]', c)) e.removeAttribute('id');
    put(box, c.innerHTML);
  }
  function setOpen(v) {
    if (v === isOpen()) return;
    if (v) { back = document.activeElement; legal(); }
    document.body.classList.toggle('vv-menu', v);
    const more = $('.vr-more', sheet);
    if (v && more && !document.body.classList.contains('vv-edit')) more.open = true;      // no sections to list here: show what there is
    for (const b of $$('[data-vm="menu"]')) b.setAttribute('aria-expanded', v);
    for (const el of [$('.shell-main'), $('#pending'), ui.frame]) if (el) el.inert = v;      // the page under the sheet can't be tabbed into
    if (v) { sheet.scrollTop = 0; [$('[aria-current="page"]', sheet), $('.vs-x', sheet)].find(b => b?.offsetParent)?.focus({preventScroll: true}); }
    else [back, ...$$('[data-vm="menu"]')].find(b => b?.isConnected && b.offsetParent)?.focus({preventScroll: true});
  }
  function drawRail() {
    const h = H(), {esc, ic} = h, at = tabNow();
    const row = (id, name) => { const x = h.SECTIONS.find(y => y[0] === id); return `<li><button type="button" class="vr-s" data-act="tab" data-tab="${esc(id)}"${at === id ? ' aria-current="page"' : ''}>${ic(id === 'overview' ? 'grid' : x[2])}<span>${esc(name || nameOf(id))}</span><span class="tag" data-count="${esc(id)}"></span></button></li>`; };
    if (put(rail, `<section><ul>${row('overview', tr('Home'))}</ul></section>` + groups().map(g => `<section><h2 class="vr-h">${esc(tr(g.name))}</h2><ul>${g.tabs.map(t => row(t)).join('')}</ul></section>`).join(''))) h.counts?.();
  }

  function build() {
    const mast = $('#mast'), h = H();
    sheet = document.createElement('div');
    sheet.className = 'vv-side'; sheet.id = 'vv-tools';
    sheet.innerHTML = `<div class="vs-top"><p class="vm-t">${h.esc(tr('Menu'))}</p><button type="button" class="vs-x" data-vm="menu" aria-label="${h.esc(tr('Close'))}">${h.ic('x')}</button></div>`;
    rail = document.createElement('nav');
    rail.className = 'vr'; rail.setAttribute('aria-label', 'What to edit');
    sheet.append(rail);
    const bottom = $('.nav-bottom', mast);
    if (bottom) {
      const more = document.createElement('details');
      more.className = 'vr-more';
      more.innerHTML = `<summary>${h.ic('sliders')}<span>${h.esc(tr('Settings and help'))}</span></summary><div class="vr-more-in"></div>`;
      const box = more.lastElementChild, status = $('.status', bottom);
      if (status) sheet.append(status);
      sheet.append(more);
      for (const s of ['.nav-prefs', '.nav-links', '.nav-foot']) { const el = $(s, bottom); if (el) box.append(el); }
      if (!bottom.children.length) bottom.remove(); else sheet.append(bottom);
      $('summary', more).addEventListener('click', () => setTimeout(() => more.open && more.scrollIntoView({block: 'start'}), 0));
    }
    const foot = document.createElement('div');
    foot.className = 'vs-foot'; sheet.append(foot);
    mast.append(sheet);
    const menu = document.createElement('button');
    menu.type = 'button'; menu.className = 'vv-menu-btn'; menu.dataset.vm = 'menu'; menu.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-controls', 'vv-tools');
    menu.innerHTML = `${h.ic('list')}<span>${h.esc(tr('Menu'))}</span>`;
    $('.nav-top', mast).append(menu);

    const frame = document.createElement('div');
    frame.className = 'vm'; frame.id = 'vm';
    frame.innerHTML = `<div class="vm-stage" aria-hidden="true"></div><div class="vm-hero" aria-hidden="true"></div><header class="vm-top"><div class="vm-ti"></div><div class="vm-cash"></div></header><nav class="vm-tabs" aria-label="${h.esc(tr('Sections'))}"></nav><nav class="vm-list" aria-label="${h.esc(tr('On this page'))}"></nav>`;
    mast.after(frame);
    const bar = document.createElement('div');
    bar.className = 'vm-bar'; document.body.append(bar);
    ui = {frame, bar, stage: $('.vm-stage', frame), hero: $('.vm-hero', frame), ti: $('.vm-ti', frame), cash: $('.vm-cash', frame), tabs: $('.vm-tabs', frame), list: $('.vm-list', frame)};

    document.addEventListener('click', e => {
      // by the path, not closest(): Save Garage may have redrawn what was pressed before this runs
      const hit = sel => e.composedPath().find(x => x.matches?.(sel));
      const b = hit('[data-vm]');
      if (b) {
        const k = b.dataset.vm;
        if (k === 'menu') setOpen(!isOpen());
        else if (k === 'row') choose(rows[+b.dataset.n], true);
        else if (k === 'sub') { const t = subs(tabNow())[+b.dataset.n]; document.body.classList.remove('vm-detail'); t?.click(); window.scrollTo(0, 0); apply(); }
        else if (k === 'back') goBack(b.classList.contains('vm-crumb') && !NARROW.matches);
        else if (k === 'find') $('#find-pill')?.click();
        else if (k === 'send') { const st = $$('#route .step').at(-1); st?.click(); }
        else if (k === 'down') $('#vv-save')?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
        return;
      }
      const who = hit('#panel [data-act="pp3-who"]')?.dataset.who;
      if (who) { const r = twinOf(who); if (r) choose(r); return; }
      // the experimental switch is small and stands next to the title: what it does is behind its ?, and opens by itself when it is pressed
      const exp = hit(EXP), asked = hit(EXP + ' > .note'), was = document.body.classList.contains('vm-exp');
      if (exp || was) document.body.classList.toggle('vm-exp', !!exp && !(asked && was));
      if (isOpen() && (hit('.vr-s') || e.target.closest?.('.mast button:not([aria-haspopup]), .mast a'))) setOpen(false);     // a dialog opens over the sheet and comes back to it
      if (hit('.vm-tabs [data-act="tab"], .vr-s, #help-pill, .vh2-go, .vh2-subs button')) setTimeout(() => window.scrollTo(0, 0), 0);
      setTimeout(tick, 0);
    });
    document.addEventListener('click', e => { if (e.target.closest?.('[data-vm-open] > summary') && !e.target.closest('button, a, input')) e.preventDefault(); }, true);
    document.addEventListener('input', e => { if (e.target.closest?.('#panel')) later(); });
    document.addEventListener('change', e => { if (e.target.closest?.('#panel')) later(); });
    document.addEventListener('keydown', keys);
    // a phone's list scrolls away under the name and the tabs: they get a ground to stand on
    const far = () => document.body.classList.toggle('vm-scrolled', window.scrollY > 90);
    window.addEventListener('scroll', far, {passive: true}); far();
    window.addEventListener('resize', later, {passive: true});
    document.fonts?.ready.then(() => { sizes = new WeakMap(); later(); });
    new MutationObserver(m => { if (m.some(x => x.addedNodes.length || x.removedNodes.length)) { sync(); apply(); } }).observe($('#main'), {childList: true, subtree: true});
    // Save Garage scrolls to a thing it wants seen; a thing in a part that is switched off is shown first
    const to = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (...a) { if (hid(this)) reveal(this); return to.apply(this, a); };
  }

  // one step back: from a part to the list (phone), from the list to home
  function goBack(home) {
    if (!home && NARROW.matches && document.body.classList.contains('vm-detail')) { document.body.classList.remove('vm-detail'); window.scrollTo(0, 0); $('[aria-current]', ui.list)?.focus({preventScroll: true}); return; }
    $('.vr-s[data-tab="overview"]', rail)?.click();
  }
  // the game's own controls, on a keyboard: up and down in the list, Enter into the part, Esc back, Q and E along the tabs
  function keys(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || $('dialog[open]')) return;
    if (e.key === 'Escape' && isOpen()) { setOpen(false); e.stopPropagation(); return; }
    if (isOpen() || !shown() || document.body.classList.contains('vm-studio')) return;
    const t = e.target, typing = t.matches?.('input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable="true"]'), inList = ui.list.contains(t), home = tabNow() === 'overview';
    if (e.key === 'Escape') {
      if (typing || t.closest?.('#pending, .lm3, .m3d-stage, .gp-stage')) return;
      if (home) return;
      if (rows.length && t.closest?.('#main')) { $('[aria-current]', ui.list)?.focus(); if (NARROW.matches) goBack(); } else goBack();
      e.preventDefault(); return;
    }
    if (typing || t.closest?.('[role="tablist"], [role="application"], [role="tree"], .lm3')) return;
    if (e.key === 'm' || e.key === 'M') { setOpen(true); e.preventDefault(); return; }
    if (home) return;
    if (/^[qe]$/i.test(e.key)) {
      const b = $$('button', ui.tabs), n = b.findIndex(x => x.hasAttribute('aria-current')) + (/q/i.test(e.key) ? -1 : 1);
      if (b[n]) { b[n].click(); e.preventDefault(); }
      return;
    }
    if (!rows.length || !(inList || t === document.body)) return;
    const step = {ArrowDown: 1, ArrowUp: -1}[e.key], b = $$('.vm-r', ui.list), at = inList ? +t.dataset.n : rows.indexOf(cur);
    if (step || e.key === 'Home' || e.key === 'End') {
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? b.length - 1 : Math.max(0, Math.min(b.length - 1, at + step));
      e.preventDefault(); choose(rows[n]); $(`.vm-r[data-n="${n}"]`, ui.list)?.focus(); return;
    }
    if (inList && (e.key === 'Enter' || e.key === 'ArrowRight')) {
      e.preventDefault(); choose(rows[at], true);
      const p = $('#panel'), f = $$('input:not([type="hidden"]), select, textarea, button, summary, a[href]', p).find(x => x.offsetParent && !x.disabled && x.tabIndex >= 0) || p;
      if (f === p) p.tabIndex = -1;      // words only: they can still be read and scrolled from the keyboard
      f.focus({preventScroll: true});
    }
  }

  // which kind of page is shown (the body says it, for extras-shell.css)
  function sync() {
    const h = H(), on = shown(), b = document.body, tab = tabNow();
    b.classList.toggle('vv-edit', on);
    b.classList.toggle('vm-on', on && tab !== 'overview');
    b.dataset.vvTab = on ? h.S.tab : h.S.shownView === 'vv-start' ? 'start' : h.view() || '';
    const key = [on, tab, h.S.wd?.sub, h.S.ga?.sub, document.documentElement.lang].join('|');
    if (key === lastKey) return false;
    const other = lastKey.split('|')[1] !== tab;
    lastKey = key; fresh = true;
    if (other) b.classList.remove('vm-detail');
    drawRail();
    if (on && tab === 'overview') setBar(window.SGHome.bar(prompts));
    return true;
  }
  function tick() {
    if (!H()?.S.state) return;
    if (!ui) build();
    if (sync()) apply();
    else if (shown() && tabNow() === 'overview') setBar(window.SGHome.bar(prompts));
  }
  setInterval(tick, 250);
  window.SGShell = {tick, menu: setOpen, reveal, hid, groups, nameOf};
})();
