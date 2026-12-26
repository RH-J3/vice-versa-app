// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): the home page as Lucia, Jason or a car that is tapped.
// One of them fills the screen. A tap on a place (hair, chest, wrist, leg...) moves the camera there and opens a sheet
// with everything that goes there, as pictures; a tap on a picture is on the body at once and in the unsaved edits.
// Cars open in Vice Studio, whose car is tapped the same way (ui/studio-tap.js). What isn't on a person or a car is under Game.
// Nothing is written here in a way of its own: every pick goes into the draft the page of that thing uses (the Barber's,
// Face and body's, the tattoos', the outfit to put on now), so the old pages show it, and Save edits writes it.
// PLACES says what goes where; MOVED says where every page of the list went. The list (ui/extras-home.js) is one tap away.
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const KEY = 'vv-tap-view', HEX = /^[0-9a-f]{8}$/;
  const T = s => H().T(s), esc = s => H().esc(s), ic = n => H().ic(n), E = s => esc(T(s));
  const TT = (s, ...a) => String(T(s)).replace(/\{(\d+)\}/g, (m, i) => a[i] ?? m);
  const NAME = {lucia: 'Lucia', jason: 'Jason'};
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------- what goes where
  // a tab: [kind, title, ...]. wear: clothes of these categories ([category, sub]); ink: tattoos of these places; hair: a kind of
  // the Barber's; part: a part of Face and body; go: the page of the list with the rest of it
  const wear = (title, ...cats) => ({kind: 'wear', title, cats}), hair = (title, k) => ({kind: 'hair', title, k}), part = (title, k) => ({kind: 'part', title, k}), ink = (title, ...at) => ({kind: 'ink', title, at});
  const PLACES = {
    hair: {name: 'Hair', view: {on: 'head', fit: 0.56, az: -18, el: 3}, tabs: [hair('Cut', 'style'), hair('Colour', 'colour'), wear('Hats', ['hats'])]},
    face: {name: 'Face', view: {on: 'head', fit: 0.36, up: -0.02, az: -10, el: 1}, tabs: [part('Eyes', 'eyes'), part('Beard', 'beard'), part('Beard colour', 'beardColour'), part('Brows', 'brows'), part('Brow colour', 'browColour'), part('Lashes', 'lashes'), part('Lower lashes', 'lowerLashes'),
      wear('Glasses', ['glasses']), part('Teeth', 'teeth'), part('Grillz', 'grillz'), wear('Piercings', ['jewellery', 'piercing'])], go: {tab: 'npcswap'}, goName: 'Somebody else’s face'},
    neck: {name: 'Neck', view: {on: 'head', fit: 0.6, up: -0.2, az: -8, el: 2}, tabs: [wear('Necklaces', ['jewellery', 'necklace']), wear('Ties and scarves', ['other', 'neckwear']), ink('Tattoos', 'head')]},
    chest: {name: 'Chest', view: {fit: 0.95, up: 0.32, az: -10, el: 2}, tabs: [wear('Tops', ['tops']), wear('Jackets', ['tops', 'jacket']), wear('One-pieces', ['full']), wear('Underwear', ['under', 'bra'], ['under', 'swim']), wear('Armour', ['tops', 'armour']), ink('Tattoos', 'torso'), part('Chest hair', 'chestHair')]},
    back: {name: 'Back', view: {fit: 0.95, up: 0.32, az: 176, el: 2}, tabs: [ink('Tattoos', 'back'), wear('Bags', ['other', 'bag']), wear('Tops', ['tops'])]},
    armR: {name: 'Right arm', view: {bone: 'SKEL_R_Forearm', up: 0.06, fit: 0.8, az: -64, el: 2}, tabs: [ink('Tattoos', 'armR'), wear('Tops', ['tops'])]},
    armL: {name: 'Left arm', view: {bone: 'SKEL_L_Forearm', up: 0.06, fit: 0.8, az: 64, el: 2}, tabs: [ink('Tattoos', 'armL'), wear('Tops', ['tops'])]},
    hand: {name: 'Hands', view: {bone: 'SKEL_L_Hand', fit: 0.42, az: 56, el: 4}, tabs: [wear('Watches', ['jewellery', 'watch']), wear('Bracelets', ['jewellery', 'bracelet']), wear('Rings', ['jewellery', 'ring']), wear('Gloves', ['other', 'gloves']), wear('Nails', ['other', 'nails'])]},
    waist: {name: 'Waist', view: {fit: 0.75, up: 0.1, az: -14, el: 2}, tabs: [wear('Bottoms', ['bottoms']), wear('Belts and holsters', ['other', 'belt']), wear('Underwear', ['under', 'undies']), wear('Other', ['other', 'misc'])]},
    legs: {name: 'Legs', view: {fit: 1.15, up: -0.38, az: -14, el: 2}, tabs: [wear('Bottoms', ['bottoms']), wear('One-pieces', ['full']), ink('Tattoos', 'legR', 'legL', 'calfR', 'calfL'), part('Leg hair', 'legHair')]},
    feet: {name: 'Feet', view: {bone: 'SKEL_Pelvis', fit: 0.55, up: -0.78, az: -30, el: 8}, tabs: [wear('Shoes', ['shoes', 'shoes'], ['shoes', 'boots'], ['shoes', 'misc']), wear('Socks', ['shoes', 'socks'])]},
    body: {name: 'Body shape', view: {fit: 1.8, az: -18, el: 3}, tabs: [{kind: 'shape', title: 'Shape'}], go: {tab: 'body'}, goName: 'Reset and body codes'},
  };
  // the words beside the person: [place, side, the bone it points at]
  const LABELS = [['hair', 'start', 'SKEL_Head', 0.17], ['face', 'end', 'SKEL_Head', 0.05], ['neck', 'start', 'SKEL_Neck1', 0.02], ['chest', 'end', 'SKEL_Spine4', 0], ['armR', 'start', 'SKEL_R_Forearm', 0.05], ['armL', 'end', 'SKEL_L_Forearm', 0.05],
    ['hand', 'end', 'SKEL_L_Hand', -0.03], ['waist', 'start', 'SKEL_Pelvis', 0.04], ['legs', 'end', 'SKEL_L_Calf', 0.08], ['feet', 'start', 'SKEL_R_Foot', 0]];
  // the lines a tap is measured to, on the screen: [place, bone, bone, how wide it is (in m)]
  const LINES = [['head', 'SKEL_Neck2', 'SKEL_Head', 0.14], ['neck', 'SKEL_Neck0', 'SKEL_Neck2', 0.07], ['trunk', 'SKEL_Spine1', 'SKEL_Spine6', 0.17], ['waist', 'SKEL_Pelvis', 'SKEL_Spine0', 0.17],
    ['armR', 'SKEL_R_UpperArm', 'SKEL_R_Hand', 0.055], ['armL', 'SKEL_L_UpperArm', 'SKEL_L_Hand', 0.055], ['hand', 'SKEL_R_Hand', 'SKEL_R_Finger20', 0.07], ['hand', 'SKEL_L_Hand', 'SKEL_L_Finger20', 0.07],
    ['legs', 'SKEL_R_Thigh', 'SKEL_R_Foot', 0.1], ['legs', 'SKEL_L_Thigh', 'SKEL_L_Foot', 0.1], ['feet', 'SKEL_R_Foot', 'SKEL_R_Toe0', 0.09], ['feet', 'SKEL_L_Foot', 'SKEL_L_Toe0', 0.09]];
  // what is about all of them: under the person
  const WHOLE = [['Outfits', 'shirt', {tab: 'wardrobe', wd: 'outfits'}], ['Body shape', 'user', 'body'], ['Play as', 'user', {tab: 'npcswap'}], ['Health and skills', 'health', w => ({tab: 'world', find: NAME[w]})], ['Guns', 'gun', {tab: 'ammo'}], ['Items', 'health', {tab: 'consumables'}]];
  // Game: what is neither on a person nor on a car. [name, one line, picture, where the picture's subject is, page]
  const GAME = [['Money', 'Bank, savings and cash', 'vault', 48, {tab: 'money'}], ['100% and activities', 'Story, side tasks, collectibles', 'robbery', 82, {tab: 'completion'}], ['Missions', 'Every chapter', 'story', 50, {tab: 'missions'}], ['Where you wake up', 'Pick a place on the map', 'map-poster', 50, {tab: 'teleport'}],
    ['Trophies', 'What counts and what is left', 'party', 50, {tab: 'trophies'}], ['Stats', 'Time, distance, records', 'skyline', 50, {tab: 'stats'}], ['Together', 'Lucia and Jason, time of day, radio', 'crew', 66, {tab: 'world'}], ['Extras', 'Only in Vice Versa', 'workshop', 55, {tab: 'extras'}],
    ['Fix a problem', 'When something is stuck', 'phone-call', 50, {tab: 'fix'}], ['Every number', 'The whole save, to search', 'gadget', 55, {tab: 'all'}], ['Save data', 'What the save holds', 'plan', 50, {tab: 'data'}], ['This save', 'Its name, its note, sending it back', 'road-trip', 50, 'save']];
  const CARS = [['Add a car', 'car-lot', 45, {tab: 'garage', ga: 'add'}], ['Special cars', 'collection', 50, {tab: 'garage', ga: 'special'}], ['Police cars', 'news-chase', 50, {tab: 'garage', ga: 'police'}], ['Trunks', 'gun-seat', 50, {tab: 'garage', ga: 'trunks'}], ['Garages', 'house', 50, {tab: 'garage', ga: 'props'}], ['Garage list', 'hood-up', 50, {tab: 'garage', ga: 'mine'}], ['Share codes', 'race-car', 50, {tab: 'garage', ga: 'share'}]];
  // where every page of the list went: [its name, where it was, where it is now, how to get there]
  const at = (region, tab = 0) => ({region, tab}), page = (tab, more) => ({page: {tab, ...more}});
  const MOVED = [
    ['On Lucia and Jason', [['Tops, jackets, dresses', 'Closet', 'Tap the chest', at('chest')], ['Bottoms', 'Closet', 'Tap the legs', at('legs')], ['Shoes and socks', 'Closet', 'Tap the feet', at('feet')], ['Hats', 'Closet', 'Tap the hair', at('hair', 2)], ['Glasses', 'Closet', 'Tap the face', at('face', 7)],
      ['Watches, bracelets, rings, gloves', 'Closet', 'Tap a hand', at('hand')], ['Necklaces', 'Closet', 'Tap the neck', at('neck')], ['Bags', 'Closet', 'Turn around, tap the back', at('back', 1)], ['Tattoos', 'Closet, 4 taps in', 'Tap the arm, leg, neck, chest or back', at('armL')], ['Hair and hair colour', 'Closet, Barber', 'Tap the hair', at('hair')],
      ['Eyes, brows, beard, teeth', 'Crew, Face and body', 'Tap the face', at('face')], ['Body shape', 'Crew', 'Button under the person', at('body')], ['Play as somebody else', 'Crew', 'Button under the person', page('npcswap')], ['Saved outfits', 'Closet', 'Button under the person', page('wardrobe', {wd: 'outfits'})], ['Outfits people wear', 'Closet', 'Outfits, under the person', page('wardrobe', {wd: 'people'})], ['Outfit editor', 'Closet', 'Still there, as its own page', page('wardrobe', {wd: 'editor'})],
      ['Health and skills', 'Crew', 'Button under the person', page('world')], ['Guns and ammo', 'Guns', 'Button under the person', page('ammo')], ['Weapon parts', 'Closet', 'Still there, as its own page', page('wardrobe', {wd: 'weapons'})], ['Items', 'Guns', 'Button under the person', page('consumables')], ['Tools and hair', 'Closet', 'Still there, as its own page', page('wardrobe', {wd: 'tools'})]]],
    ['On your cars', [['Car Editor Studio, Vice Studio', 'Garage', 'Cars, tap a car', {place: 'cars'}], ['Paint, wheels, body, lights, tuning', 'Garage, 3 taps in', 'Tap that spot on the car', {place: 'cars'}], ...[['Add a car', 'add'], ['Trunks', 'trunks'], ['Police cars', 'police'], ['Edition and special', 'special'], ['Garages and properties', 'props'], ['Share', 'share']].map(([n, ga]) => [n, 'Garage', 'Cars, at the top', page('garage', {ga})])]],
    ['In the game', [['Money', 'Money', 'Game', page('money')], ['100%, missions, trophies, stats', 'Progress', 'Game', {place: 'game'}], ['Map', 'Map', 'Game, Where you wake up', page('teleport')], ['Extras, fix a problem, all stats, save data', 'Extras', 'Game', {place: 'game'}], ['This save, send back', 'Bottom of the home page', 'Game, This save', {place: 'game'}]]],
  ];

  // ---------------------------------------------------------------- state
  const V = {place: 'lucia', region: '', tab: 0, q: '', all: false, limit: 48, colours: '', busy: false, failed: ''};
  let on = false; try { on = localStorage.getItem(KEY) === '1'; } catch { /* this page only */ }
  let root = null, stage = null, opening = null, wants = 0, away = 0, last = '', shownKey = '', data = null, dataReady = {}, cut = null, picture = null, raf = 0, car = '', lentNow = {};
  const undo = [];
  const $ = (s, p = root) => p?.querySelector(s), $$ = (s, p = root) => [...(p?.querySelectorAll(s) || [])];
  const host = () => H().closet(), base = () => host().base, file = () => H().S.slot;
  const who = () => (V.place === 'jason' ? 'jason' : 'lucia'), person = () => V.place === 'lucia' || V.place === 'jason';
  const draft = () => H().draftOf(file());
  const say = (t, k = 'ok') => H().toast(t, k);

  // ---------------------------------------------------------------- a change, and the way back
  // the first pick turns the Experimental options on (the switch of the pages of the list): asked for by the tap itself
  function experimental() {
    if (base().experimental()) return;
    host().expOn();
    say(T('Not tested on a console yet. Keep a backup of your save.'));
  }
  async function change(name, fn) {
    const f = file(), d = draft(), was = JSON.stringify(d);
    const r = await fn(d);
    if (r === false || JSON.stringify(d) === was) return false;
    undo.push({f, was, name}); if (undo.length > 40) undo.shift();
    after();
    return true;
  }
  function takeBack() {
    const u = undo.pop();
    if (!u || u.f !== file()) { undo.length = 0; bar(); return; }
    const d = draft(), old = JSON.parse(u.was);
    for (const k of Object.keys(d)) delete d[k];
    Object.assign(d, old);
    say(`${T('Undone')}: ${u.name}`);
    after();
  }
  function after() { H().dkSchedule(); H().redraw(); bar(); sheet(); dress(); }

  // ---------------------------------------------------------------- what they have on
  let rules = null, rulesFor = '';
  async function readRules() {
    const f = file();
    if (rules && rulesFor === f && !rules.loading) return rules;
    for (let i = 0; i < 40; i++) {
      const d = await base().outfitEditor(false);
      if (file() !== f) return null;
      if (d && !d.loading) { rules = d; rulesFor = f; return d; }
      await new Promise(r => setTimeout(r, 300));
    }
    return null;
  }
  const charOf = w => (rulesFor === file() && rules?.characters || []).find(c => c.key === w && !c.problem) || null;
  const wearing = w => host().wearGet(w) || (c => { const look = new Set(c?.lookPieces || []), seen = new Set(); return (c?.kits || []).filter(k => HEX.test(k.id || '') && !look.has(k.id) && !seen.has(k.id) && seen.add(k.id)).map(k => [k.id, HEX.test(k.state || '') ? k.state : '']); })(charOf(w)?.current);
  const partOf = (w, id) => base().models3d()?.manifest?.items?.[w]?.[id]?.slot || data?.item(id, w)?.part || '';
  const TOPS = ['full', 'top', 'outer'], LOW = ['full', 'bottom'];
  const slots = new Map();
  function slotOf(w, id) {
    if (!slots.size || slots.of !== rules) { slots.clear(); slots.of = rules; for (const c of rules?.characters || []) for (const r of [c.current, ...(c.slots || [])]) for (const k of r?.kits || []) if (HEX.test(k?.slot || '')) slots.set(k.id, k.slot); }
    return slots.get(id) || data?.item(id, w)?.slot || pieces?.get(id)?.slot || '';
  }
  let pieces = null;
  // does putting g on take x off? The rules of the Outfit editor (ui/wardrobe/builder.js clash)
  const ONE = new Set(['top', 'bottom', 'outer', 'dress']), UNDER = new Set(['75eb6957', '3edc3c10']);
  function clash(w, g, x) {
    const a = slotOf(w, g), z = slotOf(w, x), pg = partOf(w, g), px = partOf(w, x), [t = [], u = []] = rules?.pieceLayers || [];
    if (a && a === z) return !((t.includes(g) && u.includes(x)) || (t.includes(x) && u.includes(g)));
    if (!pg || !px || pg === 'accessory' || px === 'accessory') return false;
    const same = pg === px, one = (pg === 'full' && ONE.has(px)) || (px === 'full' && ONE.has(pg));
    if (!same && !one) return false;
    if (a && z && ((rules?.layers || []).some(p => p.includes(a) && p.includes(z)) || UNDER.has(a) !== UNDER.has(z))) return false;
    return true;
  }
  // the way a piece is worn: as the save or the game's own outfits have it, else as its other colours are
  function stateOf(w, id) {
    const c = charOf(w), it = data?.item(id, w), ok = s => (HEX.test(s || '') ? s : '');
    const r = ok(c?.shown?.[id]?.[0]) || ok(c?.modelStates?.[id]) || ok(c?.guessStates?.[id]) || ok(it?.states?.[0]);
    if (r) return r;
    for (const x of it?.colours || []) { const s = ok(c?.shown?.[x]?.[0]) || ok(c?.modelStates?.[x]); if (s) return s; }
    return '44e21c90';
  }
  const covered = (w, kits) => { const p = kits.map(k => (host().isTop(k[0]) ? 'top' : partOf(w, k[0]))); return {top: w === 'jason' || p.some(x => TOPS.includes(x)), legs: p.some(x => LOW.includes(x))}; };
  const WHY = {no_data: 'The game’s drawing data for this one isn’t known, so it would be invisible.', no_room: 'There’s no room for more rare pieces in this save.', not_compatible: 'It’s made for the other character.', hides_outfit: 'It hides the rest of the outfit.',
    garment_dropped: 'The game takes this one off again.', not_shown: 'The game doesn’t show this one.', look_piece: 'It’s part of a face or body, not clothes.', bad_state: 'It can’t be worn that way.', same_place: 'Something else is worn there.'};
  let asking = 0;
  async function wearIt(id, off) {
    const w = who(), n = ++asking, had = wearing(w), nm = nameNow(id, w);
    if (!had.length && !charOf(w)) { say(T('The clothes in this save can’t be read.'), 'err'); return; }
    let kits = off ? had.filter(k => k[0] !== id) : [...had.filter(k => k[0] !== id && !clash(w, id, k[0])), [id, stateOf(w, id)]];
    // clothes put on in place of others that leave the body bare: a plain piece goes on with them. Taken off is taken off: the
    // stage fills in underwear, for the picture only (wardrobe/viewer-dress.js)
    const c = covered(w, kits), [top, legs] = off ? [] : host().plain(w);
    const plain = [!c.top && top, !c.legs && legs].filter(Boolean);
    kits = [...kits, ...plain.map(x => [x, stateOf(w, x)])];
    busy(id);
    const r = await host().wearCheck(w, kits);
    if (n !== asking || who() !== w) return;
    busy('');
    if (r.error) { say(T(r.error === 'offline' ? 'Vice Versa isn’t answering. Is it still running?' : 'This can’t be put on in this save.'), 'err'); return; }
    const left = new Map(r.left || []);
    if (left.has(id)) { say(`${nm}: ${T(WHY[left.get(id)] || 'This can’t be put on in this save.')}`, 'err'); return; }
    experimental();
    const go = kits.filter(k => !left.has(k[0]));
    await change(nm, () => host().wearSet(w, go));
    if (plain.length) say(T('Plain clothes went on where it left the body bare.'));
  }
  function busy(id) { for (const b of $$('.vt-tile.is-busy')) b.classList.remove('is-busy'); if (id) $(`.vt-tile[data-id="${CSS.escape(id)}"]`)?.classList.add('is-busy'); }

  // ---------------------------------------------------------------- the 3D stage
  const VIEW = {fit: 1.95, az: -18, el: 3};
  const viewNow = () => ({on: 'body', fov: 26, ...(V.region ? PLACES[V.region].view : VIEW)});
  function aim(instant) {
    if (!stage) return;
    const v = viewNow();
    stage.relight(v.on === 'head' ? (who() === 'jason' ? 'headDark' : 'head') : 'body');
    stage.frame(v, {instant});
  }
  const three = () => stage?.viewer.three();
  function bone(name) { const x = three(), b = x?.viewer?.base?.bones?.get(name); return b ? b.getWorldPosition(new x.THREE.Vector3()) : null; }
  async function openStage() {
    if (stage || opening) return opening;
    const el = $('.vt-stage');
    V.failed = ''; loading(true);
    cut ||= await import('./closet.js' + H().ttBody.ver());
    const head = await cut.headOf(who(), host()); lentNow = head.lent || {};
    const mine = opening = H().ttBody.open(el, {who: who(), isTop: id => host().isTop(id), lent: lentNow}).then(s => {
      if (opening !== mine) { s.dispose(); return null; }
      stage = s; opening = null;
      return dress();
    }).catch(e => { if (opening !== mine) return; opening = null; V.failed = 'offline'; console.error('Tap:', e); loading(false); });
    return mine;
  }
  function closeStage() {
    clearTimeout(away); away = 0; opening = null; last = ''; cancelAnimationFrame(raf); raf = 0;
    try { stage?.dispose(); } catch { /* gone already */ }
    stage = null; still = ''; $('.vt-labels')?.classList.remove('is-on');
    const el = $('.vt-stage'); if (el) { const n = el.cloneNode(false); n.classList.add('is-out'); el.replaceWith(n); }
  }
  // the person as the unsaved edits leave them. One at a time: a later pick takes over from one on its way
  async function dress() {
    if (!person() || !stage) return;
    const w = who(), n = ++wants;
    const [, head] = await Promise.all([readRules(), cut.headOf(w, host())]);
    if (n !== wants || !stage) return;
    const ids = [...new Set([...wearing(w).map(k => k[0]), ...head.ids])], key = JSON.stringify([w, ids, head.dye, base().npcLook(w)?.id || '', base().skinNow(w), base().bodyNow(w), base().tattoos(w)]);
    if (key === last) { loading(false); return; }
    const other = !last.startsWith(`["${w}"`);
    if (other) { loading(true); $('.vt-stage').classList.add('is-out'); }
    try {
      aim(other);
      await stage.wear(w, ids, head.dye);
      if (n !== wants || !stage) return;
      const ok = await stage.dressed(60000);
      if (n !== wants || !stage) return;
      if (!ok) throw new Error('not drawn');
      stage.viewer.tattoosChanged();
      last = key;
      if (other) aim(true);
      $('.vt-stage').classList.remove('is-out'); loading(false);
      if (!raf) follow();
    } catch (e) { if (n === wants && stage) { console.error('Tap:', e); V.failed = 'offline'; loading(false); } }
  }
  function loading(x) { V.busy = x; const el = $('.vt-load'); if (el) { el.hidden = !x && !V.failed; el.innerHTML = V.failed && !x ? `<p>${E('The 3D person didn’t load. Everything below still works.')}</p><button type="button" class="vt-btn" data-vt="again">${E('Try again')}</button>` : `<i class="vt-spin"></i><p>${esc(TT('{0} is getting dressed…', NAME[who()]))}</p>`; } }

  // the words beside the body follow it
  function screen(p) { const x = three(), r = $('.vt-stage')?.getBoundingClientRect(); if (!x || !r || !p) return null; const v = p.clone().project(x.camera); return {x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height, z: v.z}; }
  function behind() { const x = three(); if (!x) return false; const t = bone('SKEL_Spine4'), a = bone('SKEL_L_UpperArm'), b = bone('SKEL_R_UpperArm'); if (!t || !a || !b) return false; const side = a.sub(b), look = x.camera.position.clone().sub(t); return side.x * look.z - side.z * look.x < 0; }
  let turned = null, still = '', calmed = 0;
  function follow() {
    raf = requestAnimationFrame(follow);
    if (!stage || V.region || !shown() || !person()) return;
    const box = $('.vt-labels'), cam = three()?.camera;
    if (!box || !cam) return;
    const k = [...cam.position.toArray(), box.clientWidth, box.clientHeight].map(v => v.toFixed(3)).join();
    if (k !== still) { still = k; calmed = 0; } else if (++calmed > 12) return;                // (the camera's place is drawn a moment after it is set)
    const back = behind(), W = box.clientWidth, Ht = box.clientHeight, rtl = getComputedStyle(box).direction === 'rtl';
    if (back !== turned) { turned = back; const b = $('[data-label="chest"]', box); if (b) { b.dataset.region = back ? 'back' : 'chest'; $('b', b).textContent = T(PLACES[b.dataset.region].name); } }
    const at = LABELS.map(([id, side, bn, dy]) => { const p = bone(bn); if (p) p.y += dy; return {id, left: (side === 'start') !== rtl, p: screen(p)}; }).filter(l => l.p);
    for (const left of [true, false]) {
      const list = at.filter(l => l.left === left).sort((a, b) => a.p.y - b.p.y);
      let y = 26; for (const l of list) { l.y = Math.max(y, l.p.y); y = l.y + 50; }
      let max = Ht - 26; for (const l of [...list].reverse()) { l.y = Math.min(l.y, max); max = l.y - 50; }
    }
    const side = Math.max(10, W / 2 - 340);                                                  // (on a wide screen the words stay near the body)
    const paths = [];
    for (const l of at) {
      const b = $(`[data-label="${l.id}"]`, box);
      b.style.transform = `translate(${l.left ? side : W - side - b.offsetWidth}px, ${Math.round(l.y - 22)}px)`;
      const x0 = l.left ? side + b.offsetWidth : W - side - b.offsetWidth;
      paths.push(`<path d="M${x0} ${l.y.toFixed(1)}L${l.p.x.toFixed(1)} ${l.p.y.toFixed(1)}"/><circle cx="${l.p.x.toFixed(1)}" cy="${l.p.y.toFixed(1)}" r="4"/>`);
    }
    $('.vt-lines', box).innerHTML = paths.join('');
    box.classList.add('is-on');
  }
  // which place is under a finger: the nearest line of the body, as wide as that part is; '' beside the body
  function placeAt(px, py) {
    const a = bone('SKEL_Head'), z = bone('SKEL_Pelvis'); if (!a || !z) return '';
    const pa = screen(a), pz = screen(z), scale = Math.hypot(pa.x - pz.x, pa.y - pz.y) / a.distanceTo(z);     // pixels to the metre
    let best = null;
    for (const [id, b0, b1, wide] of LINES) {
      const p = bone(b0), q = bone(b1); if (!p || !q) continue;
      const s = screen(p), e = screen(q), dx = e.x - s.x, dy = e.y - s.y, u = Math.max(0, Math.min(1, ((px - s.x) * dx + (py - s.y) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(px - s.x - u * dx, py - s.y - u * dy) / (wide * scale) + (s.z + e.z) * 0.01;
      if (!best || d < best.d) best = {id, d, u};
    }
    if (!best || best.d > 1.7) return '';
    const back = behind();
    if (best.id === 'head') return back || py < pa.y - 0.1 * scale ? 'hair' : 'face';
    if (best.id === 'trunk') return back ? 'back' : 'chest';
    if (best.id === 'waist') return back ? 'legs' : 'waist';
    return best.id;
  }

  // ---------------------------------------------------------------- the sheet
  // the parts a character has are only known once they are read; a tab with nothing in it isn't shown
  function tabsOf(id) {
    const w = who(), P = globalThis.SGBodyParts?.parts(file(), w) || [], hk = host().hair(w)?.kinds || {};
    return PLACES[id].tabs.map((t, n) => ({...t, n})).filter(t => t.kind === 'part' ? P.some(p => p.kind === t.k) : t.kind === 'hair' ? hk[t.k] : t.kind === 'wear' && dataReady[w] ? count(t) : true);
  }
  const count = t => t.cats.some(([cat, sub]) => data.query({who: who(), cat, sub: sub || '', facets: {fits: V.all ? [] : ['own', 'kit']}, limit: 1}).total);
  async function catalogue(w) {
    if (dataReady[w]) return;
    data ||= (await import('./wardrobe/data.js' + H().ttBody.ver())).create({host: base()});
    base().playerPieces().then(p => { pieces = p; }).catch(() => {});
    const r = await data.load(w);
    if (r.count) { await data.names([], w); dataReady[w] = true; if (V.region) sheet(); } else setTimeout(() => { if (V.region && who() === w) data.load(w, {force: true}).then(x => { if (x.count) { dataReady[w] = true; sheet(); } }); }, 3000);
  }
  const nameNow = (id, w = who()) => named[id] || data?.item(id, w)?.name || T('This piece'), named = {};
  function thumb(t) {
    if (!t) return `<span class="vt-none">${ic('shirt')}</span>`;
    if (t.sheet) return `<span class="vt-cell" style="background-image:url('${esc(t.sheet)}');background-size:${(t.sw / t.w * 100).toFixed(2)}% ${(t.sh / t.h * 100).toFixed(2)}%;background-position:${(t.x / Math.max(1, t.sw - t.w) * 100).toFixed(3)}% ${(t.y / Math.max(1, t.sh - t.h) * 100).toFixed(3)}%"></span>`;
    return `<img src="${esc(t.url)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  }
  const tile = ({id, name, pic, on: sel, now, kind, cls = '', small = ''}) => `<li><button type="button" class="vt-tile ${cls}${sel ? ' is-on' : ''}" data-vt="${kind}" data-id="${esc(id)}" aria-pressed="${!!sel}"><span class="vt-pic" aria-hidden="true">${pic}</span><span class="vt-n" data-no-i18n>${esc(name)}</span>${small ? `<small data-no-i18n>${esc(small)}</small>` : ''}${now ? `<em>${E('Now')}</em>` : ''}${sel ? `<i class="vt-tick" aria-hidden="true">${ic('check')}</i>` : ''}</button></li>`;
  const COL = {hair: 'hair', part: 'part', ink: 'ink', wear: 'wear'};
  const match = (q, ...t) => { const f = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), h = f(t.join(' ')); return f(q).split(/\s+/).every(x => h.includes(x)); };
  const swatch = sw => (sw && /^#[0-9a-f]{6}$/i.test(sw[0] || '') ? `<span class="vt-sw" style="--a:${sw[0]};--b:${/^#[0-9a-f]{6}$/i.test(sw[1] || '') ? sw[1] : sw[0]}"></span>` : `<span class="vt-none">${ic('palette')}</span>`);

  // the tiles of a tab: {rows, total, note, top}
  function list(t) {
    const w = who(), q = V.q.trim(), lim = V.limit;
    if (t.kind === 'hair') {
      const K = host().hair(w)?.kinds[t.k]; if (!K) return {rows: [], note: 'The hair in this save can’t be read.'};
      const at = K.pick || K.now?.id, all = K.list.filter(x => !q || match(q, x.name, T(x.name)));
      return {total: all.length, note: K.block, off: !!K.block, rows: all.slice(0, lim).map(x => { const u = t.k === 'colour' || t.k === 'beardColour' ? '' : cut?.pictureFor(w, x.model); return tile({id: x.id, name: x.name, kind: 'hair', on: x.id === at, now: x.id === K.now?.id, pic: u ? `<img src="${esc(u)}" alt="" loading="lazy" decoding="async">` : x.sw ? swatch(x.sw) : `<span class="vt-none">${ic('user')}</span>`}); })};
    }
    if (t.kind === 'part') {
      const P = globalThis.SGBodyParts.parts(file(), w).find(p => p.kind === t.k); if (!P) return {rows: []};
      const at = globalThis.SGBodyParts.picked(draft(), w, P) || P.now || (P.none ? 'none' : ''), nm = r => (r.own || r.name === 'Own' ? T(w === 'jason' ? 'Jason’s own' : 'Lucia’s own') : r.called ? T(r.called) : T(r.name) + (r.n ? ' ' + r.n : ''));
      const all = P.rows.filter(r => !q || match(q, nm(r), r.name, r.more, r.group)), hex = /^#[0-9a-f]{6}/i;
      const rows = all.slice(0, lim).map(r => tile({id: r.id, name: nm(r), kind: 'part', on: r.id === at, now: r.id === P.now, pic: hex.test(r.pic || '') ? swatch(r.pic.split(' ')) : r.pic ? `<img src="art/parts/${esc(r.pic.replace('~', ''))}.webp" alt="" loading="lazy" decoding="async">` : `<span class="vt-none">${ic('user')}</span>`}));
      if (P.none && !q) rows.unshift(tile({id: 'none', name: T(P.kind === 'beard' ? 'Clean-shaven' : 'None'), kind: 'part', on: at === 'none', now: !P.now, pic: `<span class="vt-none">${ic('x')}</span>`}));
      return {total: all.length, rows, note: ['eyes', 'teeth', 'grillz', 'lowerLashes', 'browColour', 'chestHair', 'legHair'].includes(t.k) ? 'You see this one in the game. The 3D person here keeps their own.' : ''};
    }
    if (t.kind === 'ink') {
      const R = H().S.items[file()]?.tattoos, X = globalThis.SGExtrasTattoos; if (!R) return {rows: [], note: 'Reading this save…'};
      if (X && !X.facts(R.offer?.[0]?.id)) { X.load(); if (tried < 60) { tried++; setTimeout(() => { if (V.region) sheet(); }, 200); } return {rows: [], note: 'Reading this save…'}; }
      const have = new Set(base().tattoos(w)), c = R.characters?.[w], AREA = {head: ['Head & Neck'], torso: ['Torso'], back: ['Back'], armR: ['Right Arm'], armL: ['Left Arm'], legR: ['Right Leg', 'Front Legs'], legL: ['Left Leg', 'Front Legs'], calfR: ['Back Right Leg', 'Back Legs'], calfL: ['Back Left Leg', 'Back Legs']};
      const areas = new Set(t.at.flatMap(k => AREA[k])), all = (R.offer || []).filter(o => o.who === w && areas.has(X?.facts(o.id)?.area) && (!q || match(q, o.name, o.style)));
      all.sort((a, b) => have.has(b.id) - have.has(a.id) || !X.facts(a.id).art - !X.facts(b.id).art);
      return {total: all.length, wide: true, rows: all.slice(0, lim).map(o => { const f = X.facts(o.id); return tile({id: o.id, name: o.name || T('Tattoo with no name'), small: f.price ? '$' + H().nf.format(f.price) : '', kind: 'ink', cls: 'is-ink', on: have.has(o.id), now: !!c?.have?.[o.id]?.worn, pic: f.art ? `<img src="art/tattoo/${f.art}.webp" alt="" loading="lazy" decoding="async">` : `<span class="vt-none">${ic('sparkles')}</span>`}); })};
    }
    if (!dataReady[w]) return {rows: [], note: 'Fetching the clothes…', wait: true};
    const worn = new Set(wearing(w).map(k => k[0])), ids = [], seen = new Set(), models = new Set();
    const facets = {fits: V.all ? [] : ['own', 'kit']}, fit = id => t.cats.some(([cat, sub]) => { const i = data.item(id, w); return i && i.cat === cat && (!sub || i.sub === sub); });
    const add = id => { const i = data.item(id, w); if (!i || seen.has(id) || models.has(i.model)) return; seen.add(id); models.add(i.model); ids.push(id); };
    if (!q) for (const id of worn) if (fit(id)) add(id);                                // what is on comes first, in the colour that is on
    for (const [cat, sub] of t.cats) for (const id of data.query({who: w, cat, sub: sub || '', q, facets}).ids) add(id);
    // the other colours of what is on
    const cur = ids.find(id => worn.has(id)), cols = cur ? (data.item(cur, w)?.colours || []) : [];
    const top = cols.length > 1 ? `<div class="vt-cols" role="group" aria-label="${E('Colours')}">${cols.slice(0, 40).map(id => { const i = data.item(id, w), rgb = i?.colour?.rgb; return `<button type="button" data-vt="wear" data-id="${id}" class="${worn.has(id) ? 'is-on' : ''}" aria-pressed="${worn.has(id)}" aria-label="${esc(i?.colour?.name || nameNow(id, w))}" title="${esc(i?.colour?.name || '')}"${rgb ? ` style="--a:${rgb}"` : ''}>${rgb ? '' : `<span class="vt-pic">${thumb(i?.thumb)}</span>`}</button>`; }).join('')}</div>` : '';
    const show = ids.slice(0, lim), miss = show.filter(id => !data.item(id, w)?.name && !named[id]);
    if (miss.length) host().names(miss).then(n => { let k = 0; for (const id of miss) { const x = n[id] || ''; if (x && !named[id]) { named[id] = x; k++; } else named[id] ||= ''; } if (k && V.region) sheet(); });
    return {total: ids.length, top, all: true, rows: show.map(id => { const i = data.item(id, w), nm = nameNow(id, w).replace(/\s*\([^()]*\)$/, ''); return tile({id, name: nm, small: i.colours.length > 1 ? TT('{0} colours', i.colours.length) : '', kind: 'wear', cls: 'is-wear', on: worn.has(id), pic: thumb(i.thumb)}); })};
  }

  // the body sliders: the page's own (data-cl-slider), so a slider let go is staged by app.js
  function shape() {
    const w = who(), R = H().S.items[file()]?.charLooks, SL = R?.sliders || [], pick = draft().charLooks?.[w], sh = pick?.shape || {}, has = pick?.resetShape ? {} : R?.characters?.[w]?.shape || {};
    if (!SL.length || !R?.characters?.[w]) return `<p class="vt-note">${E('The body in this save can’t be read.')}</p>`;
    const by = new Map();
    for (const x of SL) { const [g, p] = x.name.split(': '); if (/control [0-9a-f]{8}/.test(x.name)) continue; if (!by.has(g)) by.set(g, []); by.get(g).push([x, p]); }
    return `<p class="vt-note">${E('Move a slider and watch the body. Not tested on a console yet for every slider.')}</p>${[...by].map(([g, list], n) => `<details class="vt-grp"${n < 3 ? ' open' : ''}><summary>${E(g)}</summary>${list.map(([x, p]) => { const kit = x.id in sh ? sh[x.id] : has[x.id] || '', i = x.opts.findIndex(o => o[1] === kit), zero = Math.max(0, x.opts.findIndex(o => o[0] === 0)), v = i >= 0 ? i : zero;
      return `<label class="vt-sl"><span>${E(p ? p[0].toUpperCase() + p.slice(1) : g)}</span><input type="range" min="0" max="${x.opts.length - 1}" step="1" value="${v}" data-cl-slider="${esc(x.id)}" data-who="${w}" id="vt-sl-${esc(x.id)}"><output class="cl-sl-v" data-no-i18n>${H().slideText(x.opts[v][0])}</output></label>`; }).join('')}</details>`).join('')}`;
  }

  let sheetKey = '', tried = 0;
  function sheet() {
    const el = $('.vt-sheet'); if (!el) return;
    root.classList.toggle('has-sheet', !!V.region && person());
    if (!V.region || !person()) { el.hidden = true; el.innerHTML = ''; sheetKey = ''; return; }
    catalogue(who());
    const P = PLACES[V.region], tabs = tabsOf(V.region), t = tabs.find(x => x.n === V.tab) || tabs[0];
    const key = [who(), V.region, t?.n].join(), same = key === sheetKey && !el.hidden, y = same ? $('.vt-body', el)?.scrollTop || 0 : 0, tx = same ? $('.vt-tabs', el)?.scrollLeft || 0 : 0, f = el.contains(document.activeElement) ? document.activeElement : null;
    const focus = f && (f.matches('[data-vt-q]') ? '[data-vt-q]' : f.dataset.id ? `.vt-body [data-id="${CSS.escape(f.dataset.id)}"]` : f.dataset.vt ? `[data-vt="${f.dataset.vt}"]${f.dataset.n ? `[data-n="${f.dataset.n}"]` : ''}` : ''), sel = f?.matches('[data-vt-q]') ? f.selectionStart : 0;
    if (same && t?.kind === 'shape' && f?.matches('[data-cl-slider]')) return;                  // a slider being moved is left alone
    const L = !t ? {rows: [], note: 'Reading this save…'} : t.kind === 'shape' ? null : list(t);
    el.hidden = false; sheetKey = key;
    el.innerHTML = `<header class="vt-sh"><h2>${E(P.name)}</h2>${L ? `<label class="vt-q"><span class="vh">${E('Search')}</span>${ic('search')}<input type="search" data-vt-q value="${esc(V.q)}" placeholder="${E('Search')}" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>` : '<span class="vt-gap"></span>'}<button type="button" class="vt-x" data-vt="close" aria-label="${E('Close')}">${ic('x')}</button></header>
      ${tabs.length > 1 ? `<div class="vt-tabs" role="group" aria-label="${E(P.name)}">${tabs.map(x => `<button type="button" data-vt="tab" data-n="${x.n}" aria-pressed="${x === t}">${E(x.title)}</button>`).join('')}</div>` : ''}
      <div class="vt-body">${L ? `${L.note ? `<p class="vt-note">${E(L.note)}</p>` : ''}${L.top || ''}<ul class="vt-grid" role="list">${L.rows.join('')}</ul>${!L.rows.length && !L.wait && !L.note ? `<p class="vt-note">${E(V.q ? 'Nothing matches that search.' : 'Nothing goes here yet.')}</p>` : ''}
        ${L.total > V.limit ? `<button type="button" class="vt-btn is-more" data-vt="more">${esc(TT('Show more ({0} left)', L.total - V.limit))}</button>` : ''}
        ${L.all ? `<button type="button" class="vt-btn is-quiet" data-vt="all" aria-pressed="${V.all}">${E(V.all ? 'Only their own clothes' : 'Show clothes other people wear too')}</button>` : ''}` : shape()}
        ${P.go ? `<button type="button" class="vt-btn is-quiet" data-vt="go">${E(P.goName)}${ic('chevron-right')}</button>` : ''}</div>`;
    if (same) { $('.vt-body', el).scrollTop = y; const tb = $('.vt-tabs', el); if (tb) tb.scrollLeft = tx; }
    else $('.vt-tabs [aria-pressed="true"]', el)?.scrollIntoView({block: 'nearest', inline: 'center'});
    if (focus) { const n = $(focus, el); n?.focus({preventScroll: true}); if (sel) try { n.setSelectionRange(sel, sel); } catch { /* no caret */ } }
  }
  function open(region, tab = 0) {
    if (region === V.region && V.tab === tab) return;
    const other = region !== V.region;
    Object.assign(V, {region, tab, q: '', limit: 48});
    const tabs = region && person() ? tabsOf(region) : [];
    if (tabs.length && !tabs.some(t => t.n === tab)) V.tab = tabs[0].n;
    if (stage && other) stage.viewer.tattoo(null);
    if (!region) { stage?.viewer.tryBody(null); still = ''; }
    sheet();
    if (other) requestAnimationFrame(() => aim(calm()));      // once the stage has its new height
  }

  // ---------------------------------------------------------------- the picks
  async function pick(b) {
    const id = b.dataset.id, w = who(), t = tabsOf(V.region).find(x => x.n === V.tab), nm = b.querySelector('.vt-n')?.textContent || '';
    if (b.dataset.vt === 'wear') return wearIt(id, wearing(w).some(k => k[0] === id));
    if (b.dataset.vt === 'hair') {
      const K = host().hair(w)?.kinds[t.k]; if (!K) return;
      if (K.block) { say(T(K.block)); return; }
      experimental();
      return change(nm, () => { host().pickHair(w, t.k, id === K.now?.id || id === K.pick ? '' : id); });
    }
    if (b.dataset.vt === 'part') {
      const B = globalThis.SGBodyParts, P = B.parts(file(), w).find(p => p.kind === t.k); if (!P) return;
      experimental();
      return change(nm, d => { if (B.picked(d, w, P) === id) B.drop(d, w, P.kind); else B.pick(file(), w, P, id); });
    }
    if (b.dataset.vt === 'ink') {
      const c = H().S.items[file()]?.tattoos?.characters?.[w], h = c?.have?.[id] || {owned: false, worn: false}, putOn = !base().tattoos(w).includes(id), k = `${w}:${id}`;
      experimental();
      const done = await change(nm, d => {
        const op = putOn ? (h.owned && h.worn ? null : 'add') : (h.owned || h.worn ? 'remove' : null);
        if (op) (d.tattoos ||= {})[k] = {owner: w, item: id, op}; else if (d.tattoos) { delete d.tattoos[k]; if (!Object.keys(d.tattoos).length) delete d.tattoos; }
      });
      if (!done || !stage) return;
      const r = await stage.viewer.tattoo(putOn ? id : null);
      if (putOn && r?.covered) say(TT('{0} is on, under the clothes.', nm));
      else if (putOn && !r) say(TT(base().npcLook(w)?.id ? '{0} is on. This body is another person’s, so tattoos aren’t drawn on it here.' : '{0} is on. Its place isn’t known in 3D, so you see it in the game.', nm));
    }
  }

  // ---------------------------------------------------------------- cars, and the game
  function cars() {
    const s = H().slotOf(file()), G = H().S.garage[file()];
    if (!G || G.failed || G.problem) return `<p class="vt-note">${E(G ? 'The garage in this save can’t be read.' : 'Reading this save…')}</p>`;
    let list = []; try { list = H().carList(s); } catch (e) { console.error('Tap: the cars', e); }
    return `<div class="vt-chips">${CARS.map(([n, , , go], i) => `<button type="button" data-vt="carpage" data-n="${i}">${E(n)}</button>`).join('')}</div>
      <p class="vt-lead">${E('Tap a car. Then tap its wheels, hood, paint, windows or lights to change them.')}</p>
      <ul class="vt-cars" role="list">${list.map(c => `<li><button type="button" class="vt-car" data-vt="car" data-id="${esc(c.id)}"><span class="vt-carpic" aria-hidden="true">${c.pic}</span><b data-no-i18n>${esc(c.label)}</b><small>${esc(c.where)}</small>${c.edits ? `<i class="vt-dot" title="${E('Changed')}"></i>` : ''}</button></li>`).join('')}</ul>${list.length ? '' : `<p class="vt-note">${E('No car in your garages yet.')}</p>`}`;
  }
  const game = () => `<button type="button" class="vt-where" data-vt="map">${ic('search')}<span><b>${E('Where did everything go?')}</b><small>${E('Every old page and its new place')}</small></span>${ic('chevron-right')}</button>
    <ul class="vt-game" role="list">${GAME.map(([n, l, p, x], i) => `<li><button type="button" class="vt-g" data-vt="game" data-n="${i}"><img src="art/scenes/${p}.webp" alt="" loading="lazy" decoding="async" style="object-position:${x}% 30%"><span><b>${E(n)}</b><small>${E(l)}</small></span></button></li>`).join('')}</ul>`;
  const map = () => `<header class="vt-sh"><button type="button" class="vt-x" data-vt="place" data-id="game" aria-label="${E('Go back')}"><span class="vt-flip">${ic('chevron-right')}</span></button><h2>${E('Where everything went')}</h2></header><p class="vt-lead">${E('Tap a line and it opens there. Nothing was taken out.')}</p>
    ${MOVED.map(([g, rows], a) => `<section class="vt-moved"><h3>${E(g)}</h3><ul role="list">${rows.map(([n, was, now], b) => `<li><button type="button" data-vt="moved" data-n="${a}.${b}"><b>${E(n)}</b><span><s>${E(was)}</s>${ic('arrow-right')}<em>${E(now)}</em></span></button></li>`).join('')}</ul></section>`).join('')}`;
  // a car in Vice Studio: the garage page's own button for it, pressed for the player
  function openCar(id) {
    car = 'wait'; H().findGo({tab: 'garage', ga: 'mine'});
    let n = 0;
    const go = () => { const p = document.querySelector('#panel'); if (!p?.querySelector('.ga-subtabs')) { if (++n < 60) setTimeout(go, 50); else car = ''; return; } const b = document.createElement('button'); b.type = 'button'; b.hidden = true; b.dataset.act = 'ge-open'; b.dataset.car = id; p.append(b); b.click(); b.remove(); };
    setTimeout(go, 0);
  }

  // ---------------------------------------------------------------- the screen
  function build() {
    root = document.createElement('div');
    root.id = 'vt'; root.className = 'vt'; root.hidden = true;
    root.innerHTML = `<header class="vt-top"></header>
      <div class="vt-main"><div class="vt-stage is-out"></div><div class="vt-labels"><svg class="vt-lines" aria-hidden="true"></svg>${LABELS.map(([id]) => `<button type="button" data-vt="label" data-label="${id}" data-region="${id}"><b></b></button>`).join('')}</div>
        <div class="vt-load" role="status"></div><div class="vt-whole"></div></div>
      <section class="vt-sheet" hidden></section><div class="vt-page" hidden></div>`;
    document.body.append(root);
    root.addEventListener('click', press);
    // a tap on the body: not a drag. Its place is the nearest part of the body (placeAt)
    let down = null;
    const m = $('.vt-main');
    m.addEventListener('pointerdown', e => { down = e.isPrimary && e.target.closest('.vt-stage') ? {x: e.clientX, y: e.clientY, at: performance.now()} : null; }, true);
    m.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || performance.now() - down.at > 600 || !stage || V.busy) return;
      const r = $('.vt-stage').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, p = placeAt(x, y);
      if (p) { ring(x, y); open(p); } else if (V.region) open('');
    }, true);
    let late = 0;
    root.addEventListener('input', e => {
      if (e.target.matches('[data-vt-q]')) { V.q = e.target.value; V.limit = 48; clearTimeout(late); late = setTimeout(sheet, 180); }
      if (e.target.matches('[data-cl-slider]')) {
        experimental();
        const b = base().bodyNow(who()), R = H().S.items[file()]?.charLooks, x = R?.sliders.find(y => y.id === e.target.dataset.clSlider), o = x?.opts[+e.target.value];
        if (b && o) stage?.viewer.tryBody({...b, parts: {...b.parts, [x.name]: o[0]}});
      }
    }, true);
    let was = '';
    root.addEventListener('change', e => { if (e.target.matches('[data-cl-slider]')) { was = JSON.stringify(draft()); const f = file(); setTimeout(() => { if (JSON.stringify(draft()) !== was) { undo.push({f, was, name: T('Body shape')}); H().dkSchedule(); H().redraw(); bar(); dress().then(() => stage?.viewer.tryBody(null)); } }, 0); } }, true);
    root.addEventListener('scroll', e => { const b = e.target; if (b.classList?.contains('vt-body') && b.scrollTop + b.clientHeight > b.scrollHeight - 500 && $('[data-vt="more"]', b)) { V.limit += 48; sheet(); } }, true);
    document.addEventListener('keydown', e => { if (e.key !== 'Escape' || !shown() || document.querySelector('dialog[open]')) return; if (V.region) { open(''); e.stopPropagation(); } else if (V.place === 'map') { go('game'); e.stopPropagation(); } }, true);
    new MutationObserver(() => { shownKey = ''; }).observe(document.documentElement, {attributes: true, attributeFilter: ['lang', 'dir']});
  }
  function ring(x, y) { if (calm()) return; const i = document.createElement('i'); i.className = 'vt-ring'; i.style.left = x + 'px'; i.style.top = y + 'px'; $('.vt-main').append(i); setTimeout(() => i.remove(), 600); }
  function bar() {
    const el = $('.vt-top'); if (!el) return;
    const s = H().slotOf(file()), n = s ? H().editCount(s) : 0;
    const html = `<div class="vt-seg" role="group" aria-label="${E('What to edit')}">${[['lucia', 'Lucia'], ['jason', 'Jason'], ['cars', 'Cars'], ['game', 'Game']].map(([k, x]) => `<button type="button" data-vt="place" data-id="${k}" aria-pressed="${k === V.place || (k === 'game' && V.place === 'map')}">${E(x)}</button>`).join('')}</div>
      <div class="vt-tools"><button type="button" data-vt="find">${ic('search')}<span>${E('Find')}</span></button><button type="button" data-vt="list">${ic('list')}<span>${E('Normal view')}</span></button>${undo.length && undo.at(-1).f === file() ? `<button type="button" data-vt="undo">${ic('restore')}<span>${E('Undo')}</span></button>` : ''}
      <button type="button" class="vt-save${n ? ' has' : ''}" data-vt="save"${n ? '' : ' disabled'}>${ic('save')}<span>${esc(n ? TT(n === 1 ? '{0} change' : '{0} changes', n) : T('No changes'))}</span></button></div>`;
    if (el.innerHTML !== html) { const f = el.contains(document.activeElement) ? document.activeElement.dataset : null; el.innerHTML = html; if (f) $(`[data-vt="${f.vt}"]${f.id ? `[data-id="${f.id}"]` : ''}`, el)?.focus({preventScroll: true}); }
  }
  function draw() {
    bar();
    const p = person(), pg = $('.vt-page');
    root.dataset.place = V.place; root.dataset.theme = 'night';
    $('.vt-main').hidden = !p; pg.hidden = p;
    if (p) {
      H().S.wd.who = V.place;
      for (const b of $$('.vt-labels button')) b.firstChild.textContent = T(PLACES[b.dataset.region].name);
      $('.vt-whole').innerHTML = WHOLE.map(([n, i], k) => `<button type="button" data-vt="whole" data-n="${k}">${ic(i)}<span>${E(n)}</span></button>`).join('');
      still = ''; sheet();
      if (stage) dress(); else openStage();
      catalogue(who());
    } else {
      sheet(); pg.innerHTML = V.place === 'cars' ? cars() : V.place === 'map' ? map() : game(); pg.scrollTop = 0;
      for (const i of $$('img[data-src]', pg)) { i.src = i.dataset.src; i.classList.add('is-in'); }
    }
  }
  function go(place, region = '', tab = 0) {
    if (place === V.place && !region) { if (V.region) open(''); return; }
    const other = place !== V.place;
    if (other) { V.place = place; V.region = ''; if (person()) root.classList.remove('has-sheet'); $('.vt-labels').classList.remove('is-on'); draw(); }
    if (region) open(region, tab);
  }
  function press(e) {
    const b = e.target.closest('[data-vt]'); if (!b) return;
    const k = b.dataset.vt, n = +b.dataset.n;
    if (['wear', 'hair', 'part', 'ink'].includes(k)) return void pick(b);
    if (k === 'place') return go(b.dataset.id);
    if (k === 'label') return open(b.dataset.region);
    if (k === 'close') return open('');
    if (k === 'tab') { Object.assign(V, {tab: n, q: '', limit: 48}); return sheet(); }
    if (k === 'more') { V.limit += 96; return sheet(); }
    if (k === 'all') { V.all = !V.all; V.limit = 48; return sheet(); }
    if (k === 'again') { closeStage(); return openStage(); }
    if (k === 'undo') return takeBack();
    if (k === 'save') { document.body.classList.toggle('vt-bar'); return; }
    if (k === 'find') { document.querySelector('#find-pill')?.click(); return; }
    if (k === 'list') return mode(false);
    if (k === 'go') return H().findGo(PLACES[V.region].go);
    if (k === 'whole') { const w = WHOLE[n][2]; if (typeof w === 'string') return open(w); return H().findGo(typeof w === 'function' ? w(who()) : w); }
    if (k === 'carpage') return H().findGo(CARS[n][3]);
    if (k === 'car') return openCar(b.dataset.id);
    if (k === 'map') return go('map');
    if (k === 'game') { const g = GAME[n][4]; if (g === 'save') { mode(false); setTimeout(() => document.querySelector('#vv-save')?.scrollIntoView({block: 'start'}), 60); return; } return H().findGo(g); }
    if (k === 'moved') { const [a, c] = b.dataset.n.split('.'), x = MOVED[a][1][c][3]; if (x.page) return H().findGo(x.page); if (x.place) return go(x.place); return go(H().S.wd.who === 'jason' ? 'jason' : 'lucia', x.region, x.tab); }
  }
  function mode(x) { on = x; try { localStorage.setItem(KEY, x ? '1' : '0'); } catch { /* this page only */ } tick(); if (!x) window.scrollTo(0, 0); }

  // ---------------------------------------------------------------- shown while the home page is, and only then
  const shown = () => { const h = H(); return !!h?.S.state && on && h.view() === 'edit' && !!h.slotOf(h.S.slot) && h.S.shownView !== 'vv-start' && h.S.tab === 'overview'; };
  let counted = '';
  function tick() {
    const h = H(); if (!h?.S.state) return;
    // back from the studio it was opened in: the cars again
    if (car && h.S.tab === 'garage') { const st = !!document.querySelector('.st, .vv-sn-frame'); if (st) car = 'in'; else if (car === 'in') { car = ''; h.go('overview'); } } else if (h.S.tab !== 'garage') car = car === 'wait' ? car : '';
    const now = shown();
    if (!root) { if (!now) { back(); return; } build(); }
    back();
    document.body.classList.toggle('vt-on', now);
    if (!now) { document.body.classList.remove('vt-bar'); if (!root.hidden) { root.hidden = true; shownKey = ''; } if ((stage || opening) && !away) away = setTimeout(closeStage, 900); return; }
    if (away) { clearTimeout(away); away = 0; }
    if (!h.S.items[file()]) h.looks(file());
    const s = h.S.items[file()], key = [file(), !!s, !!h.S.garage[file()], document.documentElement.lang, !!(s && globalThis.SGBodyParts?.parts(file(), who()).length)].join();
    if (root.hidden) { root.hidden = false; still = ''; turned = null; if (person() && ['lucia', 'jason'].includes(h.S.wd.who)) V.place = h.S.wd.who; }
    if (key !== shownKey) { const f = shownKey.split(',')[0]; if (f && f !== file()) { undo.length = 0; closeStage(); } shownKey = key; draw(); }
    const n = h.slotOf(file()) ? h.editCount(h.slotOf(file())) : 0, c = n + '|' + undo.length;
    if (c !== counted) { counted = c; bar(); if (!n) document.body.classList.remove('vt-bar'); }
  }
  // its switch, under Settings and help in the menu: off until somebody turns it on
  let sw = null;
  function back() {
    if (!sw?.isConnected) {
      const box = document.querySelector('.nav-prefs'); if (!box) return;
      sw = document.createElement('button'); sw.type = 'button'; sw.className = 'mast-pill vt-switch'; sw.id = 'tap-pill';
      sw.addEventListener('click', () => { mode(!on); if (on) { globalThis.SGShell?.menu(false); H().go('overview'); } });
      box.append(sw);
    }
    const key = on + document.documentElement.lang;
    if (sw.dataset.is === key) return;
    sw.dataset.is = key; sw.setAttribute('aria-pressed', on);
    sw.innerHTML = `${ic('user')}<span class="mast-pill-label">${E('Tap view')}: ${E(on ? 'On' : 'Off')}</span>`;
  }
  setInterval(tick, 200);
  globalThis.SGTouch = {V, open, go, mode, dress, PLACES, get stage() { return stage; }};
})();
