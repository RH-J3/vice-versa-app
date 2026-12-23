// EXTRAS: the "Extras" section of this unofficial version of Save Garage (not in official Save Garage). It draws inside
// the main app's Edit step with the main app's own styles, and every edit goes into the main app's draft, so the main
// pending bar, Save edits and Send work as for any other section.
// Hooks in ui/app.js are marked EXTRAS: SECTIONS/TASKS entry 'extras', panel(), seedDraft(), draftList(), the
// empty-save check, renderCounts() and window.SGExtrasHost at the end. Draft keys of ours: d.extrasGameSlots and
// d.extras (engine: extras_gameslots.py and extras_layer.py, hooks marked EXTRAS in app.py and savedit.py).
(() => {
  'use strict';
  const H = () => window.SGExtrasHost;
  const nf = new Intl.NumberFormat('en-US');
  const R = {sub: 'looks', file: null, data: {}, tpMsg: {}, gsOk: false, gw: 'lucia', gsrc: '', cdOk: false, cdTimed: false, vault: null, vPick: [], recap: null, scout: null, scoutMsg: '', clock: null, clockMsg: '', recipe: '', recipeMsg: '', deep: null, deepMsg: ''};
  const SUBS = [['looks', 'Forced looks', 'hanger'], ['encounters', 'Bring back encounters', 'refresh'], ['check', 'Check my save', 'check-circle'], ['vault', 'Compare, Vault and Scout', 'data'], ['tint', 'Pickup tail lights', 'car'], ['lens', 'Inner lens tint', 'car'], ['carcheck', 'Car check', 'check-circle'], ['garage', 'My garage', 'car'], ['restore', 'Car restore', 'restore'], ['hitch', 'Tow hitch test', 'car'], ['factory', 'Factory parts', 'car'], ['cop', 'Police kit test', 'car'], ['engine', 'Engine swap test', 'car'], ['clock', 'Clock lab', 'time'], ['tough', 'Tough lab', 'health'], ['missables', 'Missable clothes', 'hat'], ['standouts', 'Standout spawns', 'car'], ['studio', 'Vice Studio 3D', 'car']];
  const UNDO = 'extras-gameslots-undo-v1', LOG = 'extras-sent-v1';
  const MONEY = {bank: 'Bank (BuckMe)', savings: 'Family Savings', stash: 'Bed stash', cash: 'Cash'};
  const LEVEL = {muscle: 'Strength', cardio: 'Cardio', focus: 'Focus'};
  const CHAR = {0: 'Lucia', 1: 'Jason'};
  const esc = v => H().esc(v), ic = (n, f) => H().ic(n, f);
  const badge = k => ({ok: `<span class="risk tested">${H().sign('tested')}Tested on Xbox</span>`,
    exp: `<span class="risk caution">${H().sign('caution')}Experimental, not tested on an Xbox</span>`,
    read: `<span class="risk tested">${H().sign('tested')}Read only, changes nothing</span>`})[k] || '';
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || '{}') || {}; localStorage.setItem(k, JSON.stringify(v)); } catch { return {}; } };
  const card = (title, bdg, sub, body) => `<section class="panel rx-card"><div class="rx-h"><h3>${title}</h3>${bdg || ''}</div>
    ${sub ? `<p class="detail">${sub}</p>` : ''}${body}</section>`;
  const toggle = (id, on, text, dis) => `<label class="toggle"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><span class="track" aria-hidden="true"></span> ${text}</label>`;
  const note = (kind, html) => `<div class="callout ${kind || ''}">${html}</div>`;

  // ---- data this section reads, per save (asked for when the section opens; a redraw when it arrives)
  async function get(path) {
    const r = await fetch(path); let d = null;
    try { d = JSON.parse(await r.text()); } catch { /* empty */ }
    if (!r.ok) throw new Error((d && d.error) || 'request_failed');
    return d;
  }
  function need(key, path) {
    const D = R.data;
    if (key in D) return D[key];
    D[key] = undefined;
    get(path).then(v => { if (R.data === D) { D[key] = v; H().redraw(); } }, e => { if (R.data === D) { D[key] = {problem: e.message}; H().redraw(); } });
    return undefined;
  }
  const f = () => encodeURIComponent(R.file);
  const world = () => need('world', '/api/world?file=' + f());
  const loading = () => `<p class="detail">${ic('spinner')} Reading this save…</p>`;

  // ---- the main draft: our keys, merged so a second pick keeps the first
  const draft = () => H().draftOf(R.file);
  function seed(d, a) {
    if (a.extrasGameSlots && typeof a.extrasGameSlots === 'object') d.extrasGameSlots = JSON.parse(JSON.stringify(a.extrasGameSlots));
    if (a.extras && typeof a.extras === 'object') d.extras = JSON.parse(JSON.stringify(a.extras));
  }
  const gsCount = g => g ? ['lucia', 'jason'].reduce((n, w) => n + ((g[w] || []).length), 0) : 0;
  const soCount = so => so ? ['hideout', 'justParked', 'owned'].reduce((n, k) => n + ((so[k] || []).length), 0) : 0;
  const rlKeys = d => ['cooldowns', 'clock', 'tough', 'spec', 'missables', 'standouts'].filter(k => d.extras && d.extras[k] && (k !== 'standouts' || soCount(d.extras[k])));
  const count = d => gsCount(d.extrasGameSlots) + rlKeys(d).length;
  const list = d => ({...(gsCount(d.extrasGameSlots) ? {extrasGameSlots: {...JSON.parse(JSON.stringify(d.extrasGameSlots)), experimental: true}} : {}),
    ...(rlKeys(d).length ? {extras: JSON.parse(JSON.stringify(Object.fromEntries(rlKeys(d).map(k => [k, d.extras[k]]))))} : {})});
  const changed = msg => { H().redraw(); H().toast(msg + ' Press Save edits to this save when you’re ready.', 'ok'); };

  // ---- Forced looks: the game's own outfit slots (extras_gameslots.py). The nightwear override was tested on an Xbox (Lucia).
  function looksHtml(s) {
    const G = need('gs', '/api/extras/gameslots?file=' + f());
    if (G === undefined) return loading();
    if (!G || G.problem || !G.who) return note('', `Can’t read the outfits in this save${G && G.problem ? ` (${esc(G.problem)})` : ''}.`);
    const auto = H().isAuto(s), who = R.gw, c = G.who[who], locked = !R.gsOk || auto, name = who === 'jason' ? 'Jason' : 'Lucia';
    const pend = ((draft().extrasGameSlots || {})[who] || []).map(x => x.slot);
    const undo = (store(UNDO)[R.file]) || {};
    const short = n => String(n).split(/\s*[(,]/)[0];
    const real = k => k.filter(x => x.n && !/^(hair|brow|eyebrow|body|head|teeth|eyes?)\b/i.test(x.n));
    const clothes = k => { const a = real(k); if (!a.length) return k.length ? `${k.length} piece${k.length === 1 ? '' : 's'}` : 'Nothing in it';
      return esc(a.slice(0, 4).map(x => short(x.n)).join(', ')) + (a.length > 4 ? ` +${a.length - 4} more` : ''); };
    const ORD = ['nightwear', 'underwear', 'swimwear', 'workout', 'dive'], rank = x => (ORD.indexOf(x.kind) + 1 || 9);
    const game = c.game.filter(x => !x.worn && x.kits.length).sort((x, y) => rank(x) - rank(y) || x.number - y.number), empty = c.game.filter(x => !x.worn && !x.kits.length).length;
    const worn = c.game.find(x => x.worn) || null;
    const gameTitle = x => KIND[x.kind] || (real(x.kits).length ? short(real(x.kits)[0].n) + ' outfit' : 'Game outfit ' + x.number);
    const src = R.gsrc || (c.saved[0] ? 'from:' + c.saved[0].slot : 'outfit:' + (c.outfits[0] || {}).id);
    const row = (x, title, kind, why) => { const open = R.gsOpen === who + ':' + x.slot, has = !!c.vest && x.kits.some(k => k.id === c.vest), hasLock = x.kits.some(k => k.id === c.lock);
      return `<li class="rx-o${open ? ' rx-o-open' : ''}"><button type="button" class="rx-o-top" data-ra="gs-open" data-slot="${x.slot}" aria-expanded="${open}">
          <span><b>${esc(title)}</b>${has ? ' <span class="rx-tag rx-ok">Vest</span>' : ''}${hasLock ? ' <span class="rx-tag rx-ok">Lock piece</span>' : ''}${pend.includes(x.slot) ? ' <span class="rx-tag rx-warn">Changed</span>' : ''}${kind === 'nightwear' && who === 'lucia' ? ' <span class="rx-tag rx-ok">Worked on Xbox</span>' : ''}
          <small>${clothes(x.kits)}</small></span><span class="rx-o-arrow" aria-hidden="true">${open ? '−' : '+'}</span></button>
        ${open ? `<div class="rx-o-act">${why ? `<p class="detail">${why}</p>` : ''}
          ${c.vest ? `<button type="button" class="btn small primary" data-ra="gs-add" data-m="vest" data-slot="${x.slot}" ${locked || has ? 'disabled' : ''}>${has ? 'Vest is in it' : 'Add my vest'}</button>
            <button type="button" class="btn small" data-ra="gs-add" data-m="vestlock" data-slot="${x.slot}" ${locked || (has && hasLock) ? 'disabled' : ''}>Add my vest + lock piece</button>` : `<p class="detail">${name} has no vest in the wardrobe. Buy one in the game first.</p>`}
          ${kind !== 'saved' ? `<div class="rx-o-rep"><select id="rx-gsrc" aria-label="Outfit to put in">
              ${c.saved.length ? `<optgroup label="${name}’s saved outfits">${c.saved.map((o, i) => `<option value="from:${o.slot}" ${src === 'from:' + o.slot ? 'selected' : ''}>${esc(savedTitle(o, i))}: ${clothes(o.kits)}</option>`).join('')}</optgroup>` : ''}
              <optgroup label="Ready-made outfits">${c.outfits.map(o => `<option value="outfit:${esc(o.id)}" ${src === 'outfit:' + o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</optgroup></select>
            <button type="button" class="btn small" data-ra="gs" data-slot="${x.slot}" ${locked ? 'disabled' : ''}>Swap in this outfit</button></div>` : ''}
          ${undo[who + ':' + x.slot] ? `<button type="button" class="btn small quiet" data-ra="gs-undo" data-k="${who}:${x.slot}" ${locked ? 'disabled' : ''}>${ic('restore')}Put it back how it was</button>` : ''}
          ${locked ? '<p class="detail">Turn on the switch at the top first.</p>' : ''}</div>` : ''}</li>`; };
    const savedTitle = (o, i) => (o.name && o.name !== 'Outfit' ? o.name : 'Saved outfit ' + (i + 1));
    const WHY = {nightwear: 'The game puts this on for sleeping.', underwear: 'The game puts this on when undressed.', swimwear: 'The game puts this on for swimming.', workout: 'The game puts this on for working out.', dive: 'The game puts this on for diving.'};
    return card('Outfits', badge('exp'), 'Every outfit in this save. Tap one to add your vest to it or swap its clothes.',
      `${toggle('rx-gs-ok', R.gsOk, 'This is a spare save and I have a backup', auto)}
      ${auto ? note('', '<strong>This is the Autosave.</strong> Pick a manual save.') : ''}
      <div class="rx-who" role="group" aria-label="Character">${['lucia', 'jason'].map(w => `<button type="button" class="btn${w === who ? ' primary' : ''}" data-ra="gs-who" data-k="${w}" aria-pressed="${w === who}">${w === 'jason' ? 'Jason' : 'Lucia'}</button>`).join('')}</div>
      ${worn ? `<h4>Wearing now</h4><ul class="rx-list rx-all" role="list">${row(worn, 'What ' + name + ' has on', 'worn', 'This is what ' + name + ' wears when the save loads.')}</ul>` : ''}
      <h4>${name}’s saved outfits (${c.saved.length})</h4>
      <ul class="rx-list rx-all" role="list">${c.saved.map((o, i) => row(o, savedTitle(o, i), 'saved', 'Add the lock piece too, so the game can’t take the vest back off this outfit.')).join('') || `<li><p class="detail">No saved outfits in this save.</p></li>`}</ul>
      <h4>The game’s own outfits (${game.length})</h4>
      <ul class="rx-list rx-all" role="list">${game.map(x => row(x, gameTitle(x), x.kind, WHY[x.kind] || 'One of the game’s own outfits. What it is for isn’t known yet.')).join('') || `<li><p class="detail">None with clothes in them.</p></li>`}</ul>
      ${empty ? `<p class="detail">${empty} more game outfits are empty and not shown.</p>` : ''}
      <div class="row"><button type="button" class="btn small quiet" data-ra="gs-copy">Copy the outfit list</button>${R.gsMsg ? ` <small>${esc(R.gsMsg)}</small>` : ''}</div>`);
  }
  const KIND = {nightwear: 'Nightwear', underwear: 'Underwear', swimwear: 'Swimwear', workout: 'Workout wear', dive: 'Dive kit'};
  function gsPut(slotHex, kits, mode) {
    const G = R.data.gs, who = R.gw, c = G.who[who];
    const d = draft(), g = d.extrasGameSlots || (d.extrasGameSlots = {});
    const cur = [...c.game, ...c.saved].find(x => x.slot === slotHex);
    if (!cur) return;
    let e;
    if (kits) e = {slot: slotHex, kits};
    else {
      if (mode) { if (!c.vest) return; e = {slot: slotHex, add: [[c.vest, c.base], ...(mode === 'vestlock' ? [[c.lock, c.base]] : [])]}; }
      else { const src = R.gsrc || (c.saved[0] ? 'from:' + c.saved[0].slot : 'outfit:' + (c.outfits[0] || {}).id), i = src.indexOf(':'); e = {slot: slotHex, [src.slice(0, i)]: src.slice(i + 1)}; }
      const all = store(UNDO), mine = all[R.file] = all[R.file] || {}, k = who + ':' + slotHex;
      if (!(k in mine)) { mine[k] = cur.kits.map(x => [x.id, x.state]); store(UNDO, all); }   // how it was first
    }
    g[who] = [...(g[who] || []).filter(x => x.slot !== slotHex), e];
    changed(kits ? 'Outfit put back.' : mode ? 'Vest added to the outfit.' : 'Outfit swapped in.');
  }

  // ---- Missable clothes (extras_missables.py, experimental): reopen the two yard sales the game closes for good, and
  // give the Rusty Anchor prize and the Delights Cap the game's way (award + store unlock). The second
  // button here is the main app's own add: the pieces go straight into the wardrobe.
  const msDraft = () => { const d = draft(); d.extras ||= {}; return (d.extras.missables ||= {experimental: true}); };
  const msOn = () => (draft().extras || {}).missables || {};
  function msClean() { const d = draft(), m = (d.extras || {}).missables; if (m && !m.yardSales && !(m.prizes || []).length) delete d.extras.missables; }
  const WHERE = {jason: 'Jason', lucia: 'Lucia'};
  function missablesHtml(s) {
    const M = need('ms', '/api/extras/read?what=missables&file=' + f());
    if (M === undefined) return loading();
    if (!M || M.problem) return note('', `Can’t read this save${M && M.problem ? ` (${esc(M.problem)})` : ''}.`);
    const on = msOn(), auto = H().isAuto(s), closed = (M.sales || []).filter(x => x.closed);
    const sales = M.salesProblem ? note('', 'This save’s shop list isn’t in the shape the game writes. Nothing to do here.') :
      `<ul class="rx-list rx-open" role="list">${M.sales.map(x => `<li><div><span><b>${esc(x.name)}</b> <span class="rx-tag ${x.closed ? 'rx-warn' : 'rx-ok'}">${x.closed ? 'Closed for good' : 'Open'}</span></span>
        <small>${esc(x.where)}${R.tpMsg[x.id] ? ' · ' + esc(R.tpMsg[x.id]) : ''}</small></div>
        <button type="button" class="btn small" data-ra="ms-go" data-k="${esc(x.id)}">${ic('flag')}Go here</button></li>`).join('')}</ul>
      ${(M.otherClosed || []).length ? `<p class="detail">Also turned off by the game, left alone: ${M.otherClosed.map(esc).join(', ')}.</p>` : ''}
      <div class="row"><button type="button" class="btn small${on.yardSales ? '' : ' primary'}" data-ra="${on.yardSales ? 'ms-sales-off' : 'ms-sales'}" ${closed.length || on.yardSales ? '' : 'disabled'}>${on.yardSales ? `${ic('check')}Reopen added (tap to undo)` : closed.length ? `Reopen ${closed.length === 2 ? 'both sales' : esc(closed[0].name)}` : 'Both are open'}</button></div>
      <p class="detail">Key Lento came back on a player’s PS5. Port Gellhorn didn’t show at once: its script also checks the map and a 5-minute wait after any sale ends. Go there, wait a few in-game hours, and try another day if it isn’t there.</p>`;
    const prizes = M.prizesProblem ? note('', `Can’t read the prizes in this save (${esc(M.prizesProblem)}).`) :
      `<ul class="rx-list rx-open" role="list">${M.prizes.map(p => { const pend = (on.prizes || []).includes(p.key);
        return `<li><div><span><b>${esc(p.name)}</b> <span class="rx-tag ${p.done ? 'rx-ok' : 'rx-warn'}">${p.done ? 'Already yours' : p.given ? 'Half given' : 'Missing'}</span></span>
          <small>${p.items.map(i => `${esc(i.name)} (${WHERE[i.owner]})${i.inStore ? ' ✓' : ''}`).join(' · ')}</small>
          <small>${p.key === 'rustyAnchor' ? 'Normally won in Cal’s side mission in Chapter 1. Shows on the Rusty Anchor merch rack.' : 'Normally from the Port Gellhorn yard sale. Buy it in the store on Jason and Lucia.'}</small></div>
          <div class="row"><button type="button" class="btn small${pend ? '' : ' primary'}" data-ra="${pend ? 'ms-prize-off' : 'ms-prize'}" data-k="${p.key}" ${p.done && !pend ? 'disabled' : ''}>${pend ? `${ic('check')}Added (tap to undo)` : p.done ? 'Done' : 'Give it the game’s way'}</button>
          <button type="button" class="btn small" data-ra="ms-wd" data-k="${p.key}">${ic('hanger')}Put in wardrobe now</button></div></li>`; }).join('')}</ul>
      <p class="detail">“The game’s way” adds the prize the game would give and unlocks the pieces in the store, as a player did on PS5. “Put in wardrobe now” is the normal Wardrobe add: the pieces go straight into the wardrobe.</p>`;
    return card('Missable clothes', badge('exp'), 'Two yard sales close for good after the early chapters, and two prizes can be missed. This gets them back.',
      `${auto ? note('', '<strong>This is the Autosave.</strong> Pick a manual save.') : ''}<h4>Yard sales</h4>${sales}<h4>Prizes</h4>${prizes}
      <ol class="rx-steps"><li>Use a spare save (a fresh manual save in an empty slot).</li><li>Tap what you want, then Save edits to this save and Send to Xbox.</li><li>Load it and tap Go here, or drive to the sale. For prizes, check the store or merch rack.</li></ol>`);
  }
  const SALE_XY = {'903454c4': ['Key Lento Yard Sale', -2253, -5574], 'd7118077': ['Port Gellhorn Yard Sale', -6505, 2951]};
  async function msGo(id) {
    const p = SALE_XY[id]; if (!p) return;
    try { await H().api(`/api/teleport/ground?x=${p[1]}&y=${p[2]}&level=street`); }
    catch (e) { R.tpMsg[id] = 'can’t land there' + (e.code ? ': ' + e.code : ''); H().redraw(); return; }
    const d = draft(); d.world ||= {}; d.world.teleport = {marker: {x: p[1], y: p[2], level: 'street'}};
    changed(`Teleport set: ${p[0]}.`);
  }
  const MS_ITEMS = {rustyAnchor: [['jason', 'c459682e'], ['jason', '5d1a200e']], delightsCap: [['jason', 'ff5e50aa'], ['lucia', '771890c7']]};

  // ---- Encounters and place waits (extras_cooldowns.py, experimental). Bring back missed street encounters
  // one by one, and only the ones Save Garage itself doesn't (its Street encounters, under Completion, has the
  // Dumpster Lawyer and the VR guy; those are pointed there, not offered twice). Names: extras_encnames.py.
  const famPicked = (cd, id) => cd.families === 'all' || (Array.isArray(cd.families) && cd.families.includes(id));
  const famName = x => x.name || `Unknown encounter (${x.id})`;
  function encountersHtml() {
    const c = need('cd', '/api/extras/read?what=cooldowns&file=' + f());
    if (c === undefined) return loading();
    if (!c || c.problem) return note('', `Can’t read them in this save${c && c.problem ? ` (${esc(c.problem)})` : ''}.`);
    const fams = c.families || [], cd = (draft().extras || {}).cooldowns || {};
    const sg = fams.filter(x => x.upstream), ours = fams.filter(x => !x.upstream);
    const gone = ours.filter(x => x.never || (R.cdTimed && x.timed)), back = ours.filter(x => !x.never && !(R.cdTimed && x.timed));
    const named = gone.filter(x => x.name).length, picked = gone.filter(x => famPicked(cd, x.id)).length;
    const places = (c.places || []).filter(p => p.state !== 'free');
    const row = x => {
      const on = famPicked(cd, x.id), n = x.never + (R.cdTimed ? x.timed : 0);
      return `<li><div><b>${esc(famName(x))}</b><small>${x.never ? `Done for good (${x.never} of ${x.records} parts)` : `${x.timed} of ${x.records} parts waiting`}${x.reward ? ` · Gives: ${esc(x.reward)}` : ''}${x.name && !x.known ? ' · name read from the game’s script name' : ''}</small></div>
        <button type="button" class="btn small${on ? '' : ' primary'}" data-ra="cd-one" data-k="${esc(x.id)}" ${R.cdOk && n ? '' : 'disabled'}>${on ? `${ic('check')}Coming back` : 'Bring back'}</button></li>`;
    };
    const sgRow = x => `<li><div><b>${esc(famName(x))}</b><small>${x.never ? `Done for good (${x.never} of ${x.records} parts)` : x.records ? 'Not blocked' : 'Not met yet'}${x.reward ? ` · Gives: ${esc(x.reward)}` : ''}</small></div>
        <button type="button" class="btn small quiet" data-ra="cd-sg">${ic('checklist')}Use Save Garage’s reset</button></li>`;
    return card('Bring back street encounters', badge('exp'), 'Some street encounters never come back once you’ve played them. That can cost you a reward, like the watch in the VR guy’s safe. Pick one and tap Bring back, then save. Only the game’s cooldown is cleared: nothing is deleted.',
      `${sg.length ? `<h4>Already in Save Garage</h4><p class="detail">Save Garage does these itself (Completion › Street encounters, with Experimental on). Players tested them on an Xbox and a PS5.</p>
        <ul class="rx-list" role="list">${sg.map(sgRow).join('')}</ul>` : ''}
      <h4>New here: ${nf.format(gone.length)} you can bring back</h4>
      <p class="detail">${named} of them have a name. The rest are unnamed in the game files: tap Copy my list to share it so more can be named. None of these are tested on an Xbox yet.</p>
      ${toggle('rx-cd-ok', R.cdOk, 'I made a copy of this save first')}
      ${toggle('rx-cd-timed', R.cdTimed, 'Also end ones that are only waiting')}
      <ul class="rx-list" role="list">${gone.map(row).join('') || '<li><p class="detail">Nothing is blocked in this save.</p></li>'}</ul>
      ${back.length ? `<p class="detail">${nf.format(back.length)} more will come back on their own.</p>` : ''}
      <div class="row"><button type="button" class="btn small" data-ra="cd-fam" ${R.cdOk && gone.length && picked < gone.length ? '' : 'disabled'}>Bring back all ${nf.format(gone.length)}</button>
        <button type="button" class="btn small" data-ra="cd-copy">${ic('copy')}Copy my list</button>
        ${cd.families || cd.groups ? `<button type="button" class="btn small quiet" data-ra="cd-undo">${ic('x')}Take these off</button>` : ''}</div>
      <h4>Re-rob waits</h4>
      <p class="detail">Places waiting: <b>${places.length}</b>${places.length ? ` (${places.slice(0, 10).map(p => esc(p.name || p.id)).join(', ')}${places.length > 10 ? '…' : ''})` : ''}</p>
      <div class="row"><button type="button" class="btn small${cd.groups ? '' : ' primary'}" data-ra="cd-place" ${R.cdOk && places.length ? '' : 'disabled'}>${cd.groups ? `${ic('check')}Waits ended` : `End all place waits (${places.length})`}</button></div>`);
  }
  function famToggle(id) {
    const c0 = need('cd', '/api/extras/read?what=cooldowns&file=' + f()) || {};
    const d = draft(), c = ((d.extras ||= {}).cooldowns ||= {experimental: true});
    const all = (c0.families || []).filter(x => !x.upstream).map(x => x.id);
    let l = c.families === 'all' ? all : Array.isArray(c.families) ? [...c.families] : [];
    const on = l.includes(id);
    l = on ? l.filter(x => x !== id) : [...l, id];
    if (l.length) c.families = l; else delete c.families;
    if (R.cdTimed) c.timed = true; else delete c.timed;
    if (!c.families && !c.groups) delete d.extras.cooldowns;
    const x = (c0.families || []).find(y => y.id === id);
    changed(on ? `${famName(x || {id})} taken off.` : `${famName(x || {id})} will come back.`);
  }
  function famCopy() {
    const c0 = R.data.cd || {};
    const txt = 'Street encounters in my save:\n' + (c0.families || []).map(x => `${x.id} ${x.script || '-'} records ${x.records} never ${x.never} timed ${x.timed}`).join('\n');
    const done = () => H().toast('List copied. Paste it where you share it.', 'ok');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => window.prompt('Copy this list:', txt));
    else window.prompt('Copy this list:', txt);
  }

  // ---- Check my save: the Xbox safety scan (fixes go into the main draft) and Did it stick?
  function scan(s, W, detail) {
    const out = [];
    for (const x of (s.items || []).filter(i => i.kind === 'bank')) {
      const to = Math.min(x.value, x.max);
      if (x.stuck > 0) out.push({bad: true, text: `$${nf.format(x.stuck)} of your bank can’t be spent (an earlier edit put it in the wrong boxes).`,
        money: {inv: x.inv, idx: x.idx, value: x.value, newValue: to, stacks: false, ...(x.foreignBoxes > 0 ? {repair: true} : {})}, fixText: `Move it into spendable boxes ($${nf.format(to)})`});
      else if (x.value > x.max) out.push({bad: true, text: `Your bank has $${nf.format(x.value - x.max)} in extra stacks. Players couldn’t spend it, and many stacks can freeze the game when it pays.`,
        money: {inv: x.inv, idx: x.idx, value: x.value, newValue: x.max, stacks: false}, fixText: `Set the bank to $${nf.format(x.max)}`});
      else if (x.extraRows > 0 || x.foreignBoxes > 0) out.push({bad: false, text: 'BuckMe shows a bigger limit than the game really gives (left by an earlier edit).',
        money: {inv: x.inv, idx: x.idx, value: x.value, newValue: x.value, stacks: false, repair: true}, fixText: 'Fix the BuckMe limit'});
    }
    const lv = W && W.levels;
    if (lv && !lv.problem && lv.repair) out.push({bad: true, text: 'A strength, cardio or focus level is past what the game allows (Jason at strength 5 was reported stuck).', world: {levels: lv.repair}, fixText: 'Put the levels back in range'});
    const gd = detail && detail.guns, max = (gd && gd.itemMax) || 5492;
    for (const c of (gd && gd.characters) || []) if ((c.items || 0) > max) out.push({bad: false, text: `${c.name || c.key} has ${nf.format(c.items)} items, more than any save known to load (${nf.format(max)}). Don’t add more.`});
    if (s.sizeLimit && s.size > s.sizeLimit * 0.95) out.push({bad: false, text: 'This Autosave is nearly full. Big edits may be refused. Use a manual save.'});
    return out;
  }
  function fix(x) {
    const d = draft();
    if (x.money) { d.money[`${x.money.inv}:${x.money.idx}`] = x.money; if (x.money.repair) (d.repairOn ||= {})[`${x.money.inv}:${x.money.idx}`] = true; if (d.stacksOn) delete d.stacksOn[`${x.money.inv}:${x.money.idx}`]; }
    if (x.world) { d.world ||= {}; for (const [k, v] of Object.entries(x.world)) d.world[k] = {...(d.world[k] || {}), ...v}; }
  }
  const nowVals = (s, W) => {
    const o = {};
    for (const x of s.items || []) if (MONEY[x.kind]) o[`m:${x.kind}:${x.inv}`] = x.value;
    for (const c of (W && W.levels && W.levels.characters) || []) for (const [k, v] of Object.entries(c.levels || {})) if (LEVEL[k]) o[`l:${c.key}:${k}`] = v.value;
    const r = W && W.player && W.player.relationship; if (r) o.rel = r.value;
    return o;
  };
  function remember(s) {                    // what was last saved to this save, for Did it stick? (this browser only)
    const a = s.applied; if (!a || !s.modified) return;
    const picks = [];
    for (const m of a.money || []) { const it = (s.items || []).find(x => x.inv === m.inv && x.idx === m.idx); if (it && MONEY[it.kind]) picks.push({key: `m:${it.kind}:${it.inv}`, label: it.kind === 'cash' ? `Cash, ${CHAR[it.inv] || ''}` : MONEY[it.kind], money: true, before: m.value, want: m.newValue}); }
    for (const [who, v] of Object.entries((a.world || {}).levels || {})) for (const [k, n] of Object.entries(v || {})) if (LEVEL[k]) picks.push({key: `l:${who}:${k}`, label: `${LEVEL[k]}, ${who === 'jason' ? 'Jason' : 'Lucia'}`, level: true, want: n});
    if (typeof (a.world || {}).relationship === 'number') picks.push({key: 'rel', label: 'Jason and Lucia relationship', want: a.world.relationship});
    if (!picks.length) return;
    const all = store(LOG), sig = JSON.stringify(picks);
    if (all[s.file] && all[s.file].sig === sig) return;
    all[s.file] = {at: new Date().toISOString(), title: s.subtitle || s.file, picks, sig}; store(LOG, all);
  }
  function checkHtml(s) {
    const W = world(), detail = need('detail', '/api/slot?file=' + f());
    if (W === undefined || detail === undefined) return loading();
    const list = scan(s, W && !W.problem ? W : null, detail && !detail.problem ? detail : null), fixes = list.filter(x => x.money || x.world);
    R.scan = list;
    const sc = card('Xbox safety scan', badge('read'), 'Looks for things known to freeze, break or be lost on a console. A fix goes into your edits like any other change.',
      `${list.length ? list.map((x, i) => note(x.bad ? 'danger' : '', `${esc(x.text)}${x.money || x.world ? ` <button type="button" class="btn small" data-ra="fix" data-i="${i}">${esc(x.fixText)}</button>` : ''}`)).join('')
        : note('info', 'Nothing risky found in this save.')}
      ${fixes.length > 1 ? `<div class="row"><button type="button" class="btn small primary" data-ra="fixall">Fix everything</button></div>` : ''}
      <p class="detail">Not checked: police cars in a garage and called aircraft (a called LAZER crashed an Xbox). Don’t store or call those.</p>`);
    remember(s);
    const rec = store(LOG)[s.file];
    let stick;
    if (!rec) stick = card('Did it stick?', badge('read'), '', `<p class="detail">After you save edits, send them, play, save in the game and download again, this shows what the game kept.</p>`);
    else {
      const now = nowVals(s, W && !W.problem ? W : null);
      const show = (p, n) => n === undefined ? '?' : p.level ? `Level ${n + 1}` : p.money ? '$' + nf.format(n) : nf.format(n);
      stick = card('Did it stick?', badge('read'), `Last saved ${esc(new Date(rec.at).toLocaleString())}. Only means something after you’ve played, saved in the game and downloaded again.`,
        `<ul class="rx-list" role="list">${rec.picks.map(p => { const v = now[p.key];
          const st = v === undefined ? ['rx-warn', 'Can’t read it now'] : v === p.want ? ['rx-ok', 'Kept'] : p.level && v > p.want ? ['rx-ok', 'Kept, and levelled up since']
            : p.money && v === p.before ? ['rx-bad', 'Dropped, or spent back to the old amount'] : p.money ? ['rx-warn', 'Changed since: earned or spent'] : ['rx-bad', 'Dropped: the game put it back'];
          return `<li><div><b>${esc(p.label)}</b><small>You set ${esc(show(p, p.want))} · now ${esc(show(p, v))}</small></div><span class="rx-tag ${st[0]}">${esc(st[1])}</span></li>`; }).join('')}</ul>
        <div class="row"><button type="button" class="btn small quiet" data-ra="forget">Clear this record</button></div>`);
    }
    return sc + stick;
  }

  // ---- Vault (every Xbox download kept on this PC) and Scout (read-only report)
  // ---- Compare two saves (extras_compare.py, read only): every value that differs, to find where the game keeps a
  // state that has no name yet (a standout car taken or sold, a hideout item). Save before, do the thing, save after.
  function cmpHtml() {
    const slots = (H().S.state?.slots || []).filter(x => x.file), C = R.cmp;
    R.cmpA ||= (slots[1] || slots[0] || {}).file || ''; R.cmpB ||= (slots[0] || {}).file || '';
    const pick = (id, v) => `<select id="${id}" class="rx-cmp-sel">${slots.map(x => `<option value="${esc(x.file)}"${x.file === v ? ' selected' : ''}>${esc((x.subtitle || x.file) + ' · ' + x.file)}</option>`).join('')}</select>`;
    const q = (R.cmpQ || '').toLowerCase();
    let body = `<ol class="rx-steps"><li>In the game, make a manual save in one slot (before).</li><li>Do the thing (take a standout car to a garage, sell it, lose it).</li><li>Make a manual save in another slot (after), then download your saves again.</li><li>Pick before and after here and compare.</li></ol>
      <div class="rx-cmp-row"><label>Before ${pick('rx-cmp-a', R.cmpA)}</label><label>After ${pick('rx-cmp-b', R.cmpB)}</label></div>
      <div class="row"><button type="button" class="btn small primary" data-ra="cmp" ${slots.length > 1 && R.cmpA !== R.cmpB ? '' : 'disabled'}>${ic('eye')}Compare</button></div>`;
    if (slots.length < 2) body += '<p class="detail">Download at least two saves first.</p>';
    if (R.cmpMsg) body += `<p class="detail">${esc(R.cmpMsg)}</p>`;
    if (C && C.problem) body += note('danger', `Couldn’t compare: ${esc(C.problem)}`);
    else if (C) {
      const hit = r => !q || (r.path + ' ' + r.a + ' ' + r.b).toLowerCase().includes(q);
      body += `<p class="detail">${nf.format(C.total)} values differ in ${C.sections.length} parts of the save. Parts with the fewest changes are first: a flag hides there, not in the noise.${C.cut ? ' Long lists are cut; the file has the same cut.' : ''}</p>
        <input id="rx-cmp-q" class="rx-cmp-q" type="search" placeholder="Filter: a car name, a word, a number" value="${esc(R.cmpQ || '')}" aria-label="Filter the changes">
        ${C.sections.map(x => { const rows = x.rows.filter(hit); return rows.length ? `<details class="rx-scout"${q ? ' open' : ''}><summary><b>${esc(x.name || x.section)}</b> <small>${nf.format(x.changes)} changed</small></summary>
          ${rows.slice(0, 200).map(r => `<div class="rx-leaf">${esc(r.path)}: ${esc(r.a)} → <b>${esc(r.b)}</b></div>`).join('')}</details>` : ''; }).join('')}
        <div class="row"><button type="button" class="btn small" data-ra="cmp-file">${ic('copy')}Save the report as a file</button></div>`;
    }
    return card('Compare two saves', badge('read'), 'Shows every value that is different between two of your saves. Use it to find where the game remembers something, like a standout car you already took.', body);
  }
  // the game's own label in ordinary letters: "TIMES WANTED (Jason)" -> "Times wanted (Jason)"
  const statName = k => { const [a, ...b] = String(k).split(' ('), low = a === a.toUpperCase() ? (a[0] + a.slice(1).toLowerCase()).replace(/\b(vc|k9|cctv|noose|atvs|atv|ufo)\b/gi, x => x.toUpperCase()) : a; return [low, ...b].join(' ('); };
  function vaultHtml() {
    const V = R.vault, Rc = R.recap;
    // a value of the recap: money, a time (the save counts it in milliseconds), a percentage or a plain number
    const val = (n, r) => n == null ? '?' : r.kind === 'money' ? '$' + nf.format(Math.round(n))
      : r.time ? (n >= 3.6e6 ? `${nf.format(Math.floor(n / 3.6e6))} h ` : '') + `${Math.floor(n / 6e4) % 60} min`
      : / COMPLETION$/.test(r.label) ? `${Math.round(n * 100) / 100}%` : nf.format(Math.round(n));
    let body = `<div class="row"><button type="button" class="btn small" data-ra="vault">${ic('list')}Show my timeline</button></div>`;
    if (V && V.error) body = `<p class="detail">Can’t list kept saves (${esc(V.error)}).</p>`;
    else if (V) {
      const all = V.backups.flatMap(b => b.saves.map(x => ({...x, b: b.id, kind: b.kind, at: b.createdAt})));
      body = all.length ? `<p class="detail">Pick two to compare, or one to compare with the save open now. Newest first.</p>
        <ul class="rx-list" role="list">${all.slice(0, 60).map(x => { const id = x.b + '|' + x.container, on = R.vPick.includes(id);
          return `<li><div><b>${esc(x.title || x.slot)}${x.percent != null ? ` · ${esc(x.percent)}%` : ''}</b><small>${esc(x.slot)} · saved ${esc(x.savedAt ? new Date(x.savedAt).toLocaleString() : '?')} · ${x.kind === 'download' ? 'downloaded' : 'before a send'}</small></div>
          <button type="button" class="btn small${on ? ' primary' : ''}" data-ra="vpick" data-k="${esc(id)}">${on ? 'Picked' : 'Pick'}</button></li>`; }).join('')}</ul>
        <div class="row"><button type="button" class="btn small primary" data-ra="recap" ${R.vPick.length ? '' : 'disabled'}>${R.vPick.length === 2 ? 'Compare these two' : 'Compare with the save open now'}</button></div>`
        : '<p class="detail">No kept saves yet. Every Xbox download is kept on this PC.</p>';
    }
    if (Rc && Rc.error) body += note('danger', `Couldn’t compare: ${esc(Rc.error)}`);
    else if (Rc) body += `<h4>What changed</h4>${Rc.rows.length ? `<ul class="rx-list" role="list">${Rc.rows.map(r => `<li><div><b>${esc(statName(r.label))}</b><small>${esc(val(r.from, r))} → ${esc(val(r.to, r))}</small></div>
      <span class="rx-tag ${r.change > 0 ? 'rx-ok' : 'rx-warn'}">${r.change > 0 ? '+' : '−'}${esc(val(Math.abs(r.change), r))}</span></li>`).join('')}</ul>` : '<p class="detail">Nothing changed.</p>'}`;
    const sc = R.scout;
    let sbody = `<div class="row"><button type="button" class="btn small" data-ra="scout">${ic('eye')}Scout this save</button></div>`;
    if (sc && sc.problem) sbody = `<p class="detail">Couldn’t scout (${esc(sc.problem)}).</p>`;
    else if (sc) sbody = `${sc.sections.map(x => `<details class="rx-scout"><summary><b>${esc(x.name)}</b> <small>${x.missing ? 'not in this save' : x.problem ? 'can’t read: ' + esc(x.problem) : x.leaves.length + ' values'}</small></summary>
        ${(x.leaves || []).slice(0, 120).map(l => `<div class="rx-leaf">${esc(l.label)} = ${esc(l.raw ?? ('[' + l.count + '] ' + (l.first || []).join(', ')))}${l.means ? ' (' + esc(typeof l.means === 'string' ? l.means : JSON.stringify(l.means)) + ')' : ''}</div>`).join('')}</details>`).join('')}
      <div class="row"><button type="button" class="btn small" data-ra="scout-copy">${ic('copy')}Copy the report</button></div>${R.scoutMsg ? `<p class="detail">${esc(R.scoutMsg)}</p>` : ''}`;
    return cmpHtml() + card('Save Vault', badge('read'), 'Every save you’ve downloaded is kept on this PC. Compare two to see money earned, cars gained and stats.', body)
      + card('Scout', badge('read'), 'Looks inside parts of the save that aren’t editable yet: heat, fences, shops, timers, weather and story outfits. Copy the report to share what’s in it.', sbody);
  }
  function diffSum(a, b) {
    const rows = [], head = Object.keys({...a.headline, ...b.headline}), times = new Set([...(a.times || []), ...(b.times || [])]);
    if (a.total !== b.total) rows.push({kind: 'money', label: 'All money', from: a.total, to: b.total, change: (b.total || 0) - (a.total || 0)});
    for (const k of new Set([...Object.keys(a.money || {}), ...Object.keys(b.money || {})])) { const x = (a.money || {})[k] || 0, y = (b.money || {})[k] || 0; if (x !== y) rows.push({kind: 'money', label: k, from: x, to: y, change: y - x}); }
    if (a.cars != null && b.cars != null && a.cars !== b.cars) rows.push({kind: 'cars', label: 'Cars kept', from: a.cars, to: b.cars, change: b.cars - a.cars});
    const st = [];
    for (const k of new Set([...Object.keys(a.stats || {}), ...Object.keys(b.stats || {})])) { const x = (a.stats || {})[k] || 0, y = (b.stats || {})[k] || 0; if (x !== y) st.push({kind: 'stat', label: k, time: times.has(k), from: x, to: y, change: y - x}); }
    st.sort((p, q) => (!head.includes(p.label)) - (!head.includes(q.label)) || Math.abs(q.change) - Math.abs(p.change));
    return rows.concat(st.slice(0, 40));
  }
  async function recap() {
    const sum = id => { const [b, c] = id.split('|'); return get(`/api/extras/vault/summary?backup=${encodeURIComponent(b)}&container=${encodeURIComponent(c)}`); };
    try {
      const a = await sum(R.vPick[0]), b = R.vPick[1] ? await sum(R.vPick[1]) : await get('/api/extras/read?what=summary&file=' + f());
      const when = id => { const [bk, c] = id.split('|'), B = ((R.vault || {}).backups || []).find(z => z.id === bk), sv = B && B.saves.find(z => z.container === c); return (sv && sv.savedAt) || ''; };
      const [x, y] = R.vPick[1] && when(R.vPick[1]) < when(R.vPick[0]) ? [b, a] : [a, b];
      R.recap = {rows: diffSum(x, y)};
    } catch (e) { R.recap = {error: e.message}; }
    H().redraw();
  }

  // ---- Bulletproof cars (EXPERIMENTAL): two part words the game's own bulletproof standouts carry, put on a parked car
  // through the Garage's own part swap (garage.py PART SWAP, "mmSwaps"). 0xb8f23806 (bulletproof glass) is only on the
  // Devil's Rope Gauntlet, Bourbon Windsor and Emancipator Stallion; 0x814a5969 (run-flat tyres) only on the Tsunami
  // Zorrusso, Bourbon Windsor, Emancipator Stallion and Beast Chino. Both tested on other models on an Xbox and a PS5. Body armour is its own part, below.
  const ARMOR = [
    {id: 'glass', name: 'Bulletproof windows', why: 'Part 0xB8F23806. Bullets don’t break the glass. A window you lower can’t be raised again, as on the game’s own bulletproof cars.', w: ['b8f23806']},
    {id: 'tyres', name: 'Run-flat tires', why: 'Part 0x814A5969. Shot tires smoke but don’t go flat. Also raises the car’s Strength rating. Like the game’s own bulletproof cars, spike strips (police and military) and police gunfire can still pop them (player report).', w: ['814a5969']},
    {id: 'body', name: 'Bulletproof body', why: 'Part 0xF9951EE2 (game name cmn_body_armour_statmod_bulletproof_03). Worked on Xbox: the body stops bullets. Explosions can still destroy the car. Don’t add the body test levels below on the same car.', w: ['f9951ee2']},
    // TEST: the Emancipator Stallion's body is said to stop bullets too (not confirmed). It has the
    // two parts above; these 25 are on no other standout or variant in Save Garage's data, so if it has an armoured
    // body, its part is likely among them. Off unless ticked; may also add parts you can see.
    {id: 'stallion', test: true, name: 'Test: Stallion-only parts (body armour)', why: 'The 25 parts only the Emancipator Stallion has (it already shares the window and tire parts above). Its body is said to stop bullets; if so, the part is probably here. A test: they may add visible parts or change nothing. Back up first.', w: ['1caf5f06', '270e4388', '2a22af5e', '3a5b8a74', '43e54c9b', '4739b4f0', '50f2a24c', '5acc8309', '80441f8c', '85658fbe', '8a7ea842', '922088ce', '98499a00', '9ec9d94e', 'a6ef4390', 'abc58d2a', 'bdc69bcc', 'c0ad5bb4', 'cdc3d1fe', 'cf302e6a', 'e0ce7beb', 'e0df69e6', 'ec664350', 'f07d6f7b', 'fcc656ff']},
    {id: 'tank', test: true, name: 'Test: Rhino Tank parts', why: 'The 24 parts only the Rhino Tank record has (no car or standout has them). A test: may add odd visible parts or do nothing. Back up first.', w: ['05aad0d5', '08f13ade', '1cbe2760', '2457cc45', '315d3d76', '471dec8e', '70e70600', '7ae119c2', '7b0d3ed8', 'a933cdad', 'b6d241f0', 'bd80aa31', 'c1320e5e', 'c4432696', 'c94ce5e2', 'd1e27c1b', 'd4dc001a', 'daf2e6fb', 'db966df9', 'e4e3b01a', 'f281a5d0', 'f672466b', 'fa1bd766', 'fca5d8b6']},
    {id: 'stockade', test: true, name: 'Test: \'99 Stockade parts', why: 'The 13 parts only the armored \'99 Stockade truck has. A test: may add visible parts or do nothing. Back up first.', w: ['01c23826', '09f5dea3', '14212860', '190ee4e1', '2a662887', '5752c4f4', '730ceb83', '7456f6dd', '85423329', 'c48f90bc', 'd4f4f125', 'd541118d', 'f7d5f187']},
    {id: 'patriot', test: true, name: 'Test: \'92 Patriot parts', why: 'The 8 parts only the military \'92 Patriot has (it already has the window and tire parts above). A test: may add visible parts or do nothing. Back up first.', w: ['102c686b', '2f0a4d3b', '5f5efe78', '8ebc0cec', '9d4708d8', 'afe03950', 'cb8a9ec9', 'f1ff640c']},
    {id: 'military', test: true, name: 'Test: Brigade, Marshall and Ridgway parts', why: 'The 27 parts only these three military trucks have. A test: may add visible parts or do nothing. Back up first.', w: ['1eb7deb8', '1fba8aba', '3c0b8bc1', '47202894', '49f20aac', 'a28fc36b', 'b1fcd15f', 'cc607c55', 'fa728998', 'ff264962', '1bca6488', 'd505ecfb', '12a8124e', '16d9617d', '1ea04717', '284de88d', '2bfc9974', '2ce8712d', '35d2a0e0', '3c0fa1c2', '43e06da2', '6403b828', '76d0dfde', '7ccaf49c', 'b6db33f3', 'df4d406f', 'ea20c5fc']},
    {id: 'body1', test: true, name: 'Test: Body armour level 1', why: 'Game part name cmn_body_armour_statmod_bulletproof_01 (on the Bourbon Windsor). Turn on only ONE body armour level, on a car that never had another body test. Check the Strength rating and how many shots it takes. Back up first.', w: ['cdfb47ab']},
    {id: 'body2', test: true, name: 'Test: Body armour level 2', why: 'Game part name cmn_body_armour_statmod_bulletproof_02 (on the Emancipator Stallion). Turn on only ONE body armour level, on a car that never had another body test. Check the Strength rating and how many shots it takes. Back up first.', w: ['db37e224']}];
  // the bulletproof parts a parked car's record already has (the Garage's own read: vehicles[].mods.words), so a car
  // armoured before isn't offered again (the save would change nothing and say "Nothing to save yet")
  const armorHas = v => { const ws = new Set((v?.mods?.words || []).map(w => String(w).toLowerCase())); return ARMOR.flatMap(g => g.w).filter(w => ws.has(w)); };
  const armorWords = () => [...new Set(ARMOR.filter(g => (R.arG || ['glass', 'tyres', 'body']).includes(g.id)).flatMap(g => g.w))];
  const ARMOR_KEY = 'extrasArmor';
  function armorHtml(s) {
    const h = H(), G = h.S.garage[s.file];
    if (!G) { h.api('/api/garage?file=' + encodeURIComponent(s.file)).then(r => { h.S.garage[s.file] = r; h.redraw(); }, e => { h.S.garage[s.file] = {failed: e.code || 'request_failed'}; h.redraw(); });
      return card('Bulletproof cars', '', '', loading()); }
    if (G.failed) return card('Bulletproof cars', '', '', `<p class="detail">Couldn’t read the garage (${esc(G.failed)}).</p>`);
    const g = h.gaDraft(s.file), cars = (G.vehicles || []).filter(v => v.key && v.where === 'garage' && v.record);
    R.arG ||= ['glass', 'tyres', 'body'];
    const picked = Object.entries(g.mm || {}).filter(([, m]) => m && m[ARMOR_KEY]).map(([k]) => k);
    const row = v => { const on = picked.includes(v.key), name = v.standoutName || v.label || v.model;
      const has = armorHas(v), done = !on && armorWords().every(w => has.includes(w));
      if (done) return `<li><div><b>${esc(name)}</b><p class="detail">Plate ${esc(v.plate || '?')}</p></div>
        <span class="risk tested">${H().sign('tested')}Already bulletproof in this save</span></li>`;
      return `<li><div><b>${esc(name)}</b><p class="detail">Plate ${esc(v.plate || '?')}${(gs => gs.length ? ` · already has ${gs.join(' and ')}` : '')(ARMOR.filter(g => g.w.every(w => has.includes(w))).map(g => g.test ? 'the Stallion test parts' : g.id === 'glass' ? 'bulletproof windows' : 'run-flat tires'))}</p></div>
        <button type="button" class="btn small${on ? '' : ' primary'}" data-ra="${on ? 'ar-off' : 'ar-on'}" data-k="${esc(v.key)}" ${R.arOk ? '' : 'disabled'}>${on ? `${ic('check')}Added (undo)` : `${ic('lock')}Make bulletproof`}</button></li>`; };
    const list = cars.length ? `<ul class="rx-list" role="list">${cars.map(row).join('')}</ul>`
      : '<p class="detail">No car parked in a garage in this save. Park the car in one of your garages, save in the game, and get the save again.</p>';
    return card('Bulletproof cars', `<span class="risk caution">${H().sign('caution')}Experimental, tested on Xbox and PS5</span>`,
      'Gives a car parked in a garage bulletproof windows, run-flat tires and a bulletproof body. Explosions can still destroy it, and spike strips still pop the tires. Garage, Customize a car, Bulletproof does the same, and also handles factory armour and cars being added.',
      `${note('danger', '<strong>Back up your save first.</strong> This adds parts by their code. It isn’t an official Save Garage option, and a wrong part can stop a car from loading. If a car looks or drives wrong, load your backup.')}
      ${toggle('rx-ar-ok', R.arOk, 'I have a backup of this save')}
      <ul class="rx-list" role="list">${ARMOR.map(g => `<li><label class="toggle"><input type="checkbox" id="rx-arg-${g.id}" ${R.arG.includes(g.id) ? 'checked' : ''}><span class="track" aria-hidden="true"></span> <b>${esc(g.name)}</b></label><p class="detail">${esc(g.why)}</p></li>`).join('')}</ul>
      ${list}
      <ol class="rx-steps"><li>Pick a car, then press Save edits to this save and send it as usual.</li><li>Load the save and take the car out of the garage.</li></ol>`);
  }

  // ---- Clock lab (EXPERIMENTAL): the Pause time of day effect without the cheat. Using a cheat turns saving off for
  // the session inside the game, so this looks for a clock speed or a held clock the save itself carries
  // (engine/extras_clock.py). A test is an ordinary Save data edit in the main draft; a recipe is a list of them.
  const CLOCK_SPEEDS = [[2, 'Half speed'], [10, 'Real time (1 game minute = 1 minute)'], [600, 'Almost frozen (1 game minute = 1 hour)']];
  const clockRaw = () => H().draftOf(R.file).raw;
  function clockPut(c, v, label) { clockRaw()[H().rawKey(c.section, c.path)] = {section: c.section, path: c.path, value: c.raw, newValue: v, label}; }
  const PAUSE_ID = 'd5998d92', FLAG_ID = 'ca39875f';
  const ON_TESTS = [[255, 'Test A: every bit on (255)'], [15, 'Test B: the “got it” value (15)'], [30, 'Test C: value 30'], [18, 'Test D: value 18'], [6, 'Test E: value 6']];
  const onDraft = () => ((draft().extras || {}).clock || {}).cheatStates || {};
  function onHtml() {
    const cur = onDraft()[PAUSE_ID];
    return `<ol class="rx-steps"><li>Use a spare save. Pick one test, then Save edits to this save and Send to Xbox.</li><li>Load it. Do not type any cheat. Watch the phone clock for 2 minutes.</li><li>Try a manual save. Then look in Progress, Cheats to see how Pause time of day is shown.</li><li>Note: clock stopped or not, save worked or not. If Test A does nothing, skip the others.</li></ol>
      <div class="row">${ON_TESTS.map(([v, t]) => `<button type="button" class="btn small${cur === v ? ' primary' : ''}" data-ra="on-set" data-k="${v}">${cur === v ? ic('check') : ''}${esc(t)}</button>`).join(' ')}</div>
      ${cur != null ? `<div class="row"><button type="button" class="btn small quiet" data-ra="on-undo">Take the test off</button></div><p class="detail">Added: Pause time of day state ${cur}, and cheats allowed before the ending.</p>` : ''}`;
  }
  function deepHtml() {
    const D = R.deep;
    let h = `<div class="row"><button type="button" class="btn small" data-ra="deep">${ic('eye')}Deep scan this save</button></div>`;
    if (D && D.problem) h += `<p class="detail">Couldn’t scan (${esc(D.problem)}).</p>`;
    else if (D) h += `<p class="detail">${D.sections.length} sections read. Tap Save the report as a file to keep it.</p>
      <div class="row"><button type="button" class="btn small primary" data-ra="deep-file">${ic('copy')}Save the report as a file</button> <button type="button" class="btn small" data-ra="deep-copy">${ic('copy')}Copy it instead</button></div>`;
    return h + (R.deepMsg ? `<p class="detail">${esc(R.deepMsg)}</p>` : '');
  }
  function clockHtml() {
    const C = R.clock, d = clockRaw();
    const steps = `<ol class="rx-steps"><li>Use a spare save (a fresh manual save in an empty slot).</li><li>Tap Scan the clock, then Copy the report.</li><li>If a test shows up below, add one test only, then Save edits to this save and Send to Xbox.</li><li>Load it, open the phone clock and count: normal is 10 game minutes per real minute. Make a manual save to check saving still works.</li></ol>`;
    let body = `${steps}<div class="row"><button type="button" class="btn small primary" data-ra="clock">${ic('eye')}Scan the clock</button></div>`;
    if (C && C.problem) body += `<p class="detail">Couldn’t scan (${esc(C.problem)}).</p>`;
    else if (C) {
      const k = C.clock, M = C.cheatMarks || {}, pad = n => String(n).padStart(2, '0');
      const marks = [['Clock in this save', k ? `${pad(k.hour)}:${pad(k.minute)} · ${k.year}-${pad(k.month)}-${pad(k.day)}` : 'not read'],
        ['Money cheat mark (moneyCheated)', M.moneyCheated ?? 'not found'],
        ['Cheat lock stat (cheatsactive) listed', M.cheatsActiveStat == null ? 'not read' : M.cheatsActiveStat ? 'yes' : 'no'],
        ...(M.stats || []).map(x => [`Stat ${x.stat}${x.owner ? ' · ' + x.owner : ''}`, String(x.value)]),
        ...(M.unlocks || []).map(x => [`Cheat: ${x.name}`, x.unlocked ? 'unlocked' : 'locked']),
        ['Cheats before the ending', M.storyFlag ? (M.storyFlag.set ? 'on' : 'off') : 'not read']];
      body += `<h4>What this save says</h4><ul class="rx-list" role="list">${marks.map(m => `<li><div><b>${esc(m[0])}</b></div><span class="rx-tag">${esc(m[1])}</span></li>`).join('')}</ul>`;
      const cs = C.candidates || [];
      body += `<h4>Tests found (${cs.length})</h4>` + (cs.length ? `<ul class="rx-list" role="list">${cs.map((c, i) => {
        const on = d[H().rawKey(c.section, c.path)], num = c.kind !== 'bool' ? parseFloat(c.raw) : 0;
        const btns = on ? `<button type="button" class="btn small" data-ra="ck-off" data-i="${i}">${ic('check')}Test added: ${esc(String(on.newValue))} (undo)</button>`
          : c.kind === 'bool' ? `<button type="button" class="btn small" data-ra="ck-flip" data-i="${i}">Flip to ${c.raw === 'true' ? 'false' : 'true'}</button>`
          : c.lead === 'rate' && num > 0 ? CLOCK_SPEEDS.map(([m, t]) => `<button type="button" class="btn small" data-ra="ck-rate" data-i="${i}" data-k="${m}">${esc(t)}</button>`).join(' ') : '';
        return `<li><div><b>${esc(c.label)}</b><small>now ${esc(c.raw)} · ${esc(c.why)}</small><div class="row">${btns}</div></div>
          <span class="rx-tag ${c.lead === 'rate' ? 'rx-ok' : 'rx-warn'}">${c.lead === 'rate' ? 'Clock speed' : c.lead === 'hold' ? 'Held clock' : 'Cheat mark'}</span></li>`; }).join('')}</ul>`
        : '<p class="detail">No known clock setting found in this save. The report lists every value.</p>');
      body += C.sections.map(x => `<details class="rx-scout"><summary><b>${esc(x.name)}</b> <small>${x.missing ? 'not in this save' : x.problem ? 'can’t read: ' + esc(x.problem) : x.leaves.length + ' values'}</small></summary>
        ${(x.leaves || []).slice(0, 160).map(l => `<div class="rx-leaf">${esc(l.label)} = ${esc(l.raw ?? ('[' + l.count + '] ' + (l.first || []).join(', ')))}</div>`).join('')}</details>`).join('');
      body += `<div class="row"><button type="button" class="btn small" data-ra="clock-copy">${ic('copy')}Copy the report</button></div>${R.clockMsg ? `<p class="detail">${esc(R.clockMsg)}</p>` : ''}`;
    }
    const rec = `<p class="detail">Paste a test recipe here. It adds the edits to this save’s draft, and the app refuses any that don’t match the save.</p>
      <textarea id="rx-recipe" rows="4" spellcheck="false" placeholder='[{"section":"765fb4e3","path":[...],"value":"6000","newValue":60000}]' style="width:100%">${esc(R.recipe)}</textarea>
      <div class="row"><button type="button" class="btn small" data-ra="recipe">${ic('plus')}Add the recipe</button></div>${R.recipeMsg ? `<p class="detail">${esc(R.recipeMsg)}</p>` : ''}`;
    return card('Clock lab', '<span class="rx-tag rx-warn">Experimental test</span>',
      'Looks for a slow or stopped clock in the save itself, so saving stays on (the Pause time of day cheat turns saving off). None of the Xbox and PS5 saves looked at so far holds a clock speed, so expect an empty list. The scan is here for saves from a later game version.', body)
      + card('Cheat already on', '<span class="rx-tag rx-warn">Experimental test</span>',
        'Typing a cheat turns saving off. This marks Pause time of day as already on inside the save, so the game may start with a stopped clock and saving still on. The effect in the game is unknown.', onHtml())
      + card('Deep scan', badge('read'), 'Reads the shape of the whole save: every section, every key and the small tables. Use it to look for clock settings outside the six clock sections.', deepHtml())
      + card('Test recipe', badge('exp'), '', rec);
  }

  // ---- Tough lab (EXPERIMENTAL): health, health bar and vest armour past Save Garage's limits (engine/extras_tough.py).
  // God mode is in the game's code; this tests how far the saved values go. One step at a time, on a spare save.
  const BOTH = v => ({lucia: v, jason: v});
  // Steps that had no effect on Xbox are left out. Their engine edits in extras_tough.py stay, so an old draft or recipe
  // still applies.
  const TOUGH = [
    {g: 'Vest', list: [
      {id: 'W', name: 'Load with the vest on', why: 'The game takes the vest off in most of its own saves, so a reload comes back without it (the armor number is kept). This puts it on in the save. It stays added with whichever step you pick.', e: {}}]},
    {g: 'Armor slots and the outfit lock (not proven). The save has 6 armor slots and the game uses 1. Put the vest on in the game before you make the save', list: [
      {id: 'K1', name: 'K1: outfit lock + vest on + armor 300', why: 'Adds one piece the game can\'t put on, which stops it taking the vest off a saved outfit, and sets armor to 300.', e: {outfitLock: ['lucia', 'jason'], vest: BOTH(300)}, vest: true},
      {id: 'K2', name: 'K2: outfit lock + vest on, armor left at 150', why: 'Only checks that the vest stays on after loading.', e: {outfitLock: ['lucia', 'jason']}, vest: true},
      {id: 'K3', name: 'K3: outfit lock + vest on + armor 5000', why: 'Same as K1 with a very high number.', e: {outfitLock: ['lucia', 'jason'], vest: BOTH(5000)}, vest: true},
      {id: 'S1', name: 'S1: all 6 armor slots at 150', why: 'Fills all six slots to the game\'s own limit of 150. Count the hits you take before health drops.', e: {allParts: BOTH(150)}},
      {id: 'S2', name: 'S2: all 6 armor slots at 100', why: 'The same, below the limit.', e: {allParts: BOTH(100)}},
      {id: 'S3', name: 'S3: normal vest, unknown switch on', why: 'Each armor slot has a switch that is always off in game-made saves. Its effect is unknown. Spare save only.', e: {partFlag: BOTH([1])}},
      {id: 'S4', name: 'S4: all 6 at 150, all switches on', why: 'S1 and S3 together. Spare save only.', e: {allParts: BOTH(150), partFlag: BOTH([0, 1, 2, 3, 4, 5])}}]},
    {g: 'Grit and Strength (not proven). Two hidden meters on each character, normally at 50 of 100', list: [
      {id: 'G1', name: 'G1: Grit 100 and Strength 100 (both)', why: 'Compare with an unchanged save: count the hits it takes to go down. More hits here means it works.', e: {attrs: BOTH({19: 100, 20: 100})}},
      {id: 'G2', name: 'G2: Grit 1000 and Strength 1000 (both)', why: 'Far past the top of the meter, in case the game does not cap it.', e: {attrs: BOTH({19: 1000, 20: 1000})}},
      {id: 'G3', name: 'G3: Grit 100 only (both)', why: 'Tells the two meters apart if G1 changes something.', e: {attrs: BOTH({20: 100})}},
      {id: 'G4', name: 'G4: Grit 0 and Strength 0 (both)', why: 'The opposite check: if you go down faster, the meters matter.', e: {attrs: BOTH({19: 0, 20: 0})}}]}];
  const TOUGH_ALL = TOUGH.flatMap(x => x.list);
  const tDraft = () => (draft().extras || {}).tough;
  function toughHtml() {
    const T = need('tough', '/api/extras/read?what=tough&file=' + f());
    if (T === undefined) return card('Tough lab', '', '', loading());
    if (!T || T.problem) return card('Tough lab', '', '', note('', `Can’t read health in this save${T && T.problem ? ` (${esc(T.problem)})` : ''}.`));
    const d = tDraft() || {}, n = v => v == null ? '?' : nf.format(Math.round(v)), W = w => w === 'jason' ? 'Jason' : 'Lucia';
    const cap = w => (T.capacity || {})[w], vest = w => (T.vest || {})[w], parts = w => (T.parts || {})[w] || [];
    const E = T.effects, eff = !E ? 'not in this save' : E.count == null ? 'can’t read the list' : E.count ? `${E.count} running` : 'none running';
    const rows = [['Health now (the character you saved as)', `${n(T.health)} of max ${n(T.maxHealth)}`],
      ...['lucia', 'jason'].map(w => [`${W(w)}’s health bar`, cap(w) ? `${n(cap(w).value)}${new Set(cap(w).copies).size > 1 ? ` (copies: ${cap(w).copies.join(', ')})` : ''}` : 'not read']),
      ...['lucia', 'jason'].map(w => [`${W(w)}’s armor`, vest(w) ? `vest ${vest(w).max > 0 ? `${n(vest(w).armour)} of ${n(vest(w).max)}` : 'not owned yet'} · ${parts(w).filter(x => x.max > 0).length} of ${parts(w).length || 6} body parts have armor` : 'not read']),
      ...['lucia', 'jason'].filter(w => (T.wear || {})[w]).map(w => [`${W(w)}’s vest right now`, {worn: 'worn', stored: 'owned, taken off', can_add: 'owned, not on', no_vest: 'not owned', bare: 'not owned', unknown: 'can’t tell'}[T.wear[w].state] || T.wear[w].state]),
      ['Running effects (Adrenaline, food buffs)', eff]];
    const cur = JSON.stringify(Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'experimental' && k !== 'wearVest')));
    // a step's edit as the Add button writes it: a vest step only names the characters who own a vest
    const asPut = x => { const e = JSON.parse(JSON.stringify(x.e)); if (e.vest) for (const w of Object.keys(e.vest)) if (!(((T.vest || {})[w] || {}).max > 0)) delete e.vest[w]; return JSON.stringify(e); };
    const picked = tDraft() && cur !== '{}' ? TOUGH_ALL.find(x => x.id !== 'W' && (JSON.stringify(x.e) === cur || asPut(x) === cur)) : null;
    const stable = o => JSON.stringify(o, (key, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(q => [q, v[q]])) : v);
    const kept = stable(tDraft() || null) === stable(((H().slotOf(R.file) || {}).applied || {}).extras?.tough || null);   // already saved on this computer
    const canWear = ['lucia', 'jason'].some(w => ((T.wear || {})[w] || {}).canWear && T.wear[w].state !== 'worn');
    const anyVest = ['lucia', 'jason'].some(w => vest(w) && vest(w).max > 0);
    const body = `${note('danger', '<strong>Use a spare manual save, one step per save.</strong> These are untested. The game may set a value back, or a bad value could stop the save loading. Keep your backup.')}
      <ul class="rx-list" role="list">${rows.map(([a, b]) => `<li><div><b>${esc(a)}</b><p class="detail">${esc(b)}</p></div></li>`).join('')}</ul>
      ${(T.problems || []).length ? note('', esc(T.problems.join('; '))) : ''}
      <p class="detail">No effect on Xbox, so not offered: a health bar past 100, a vest past 150, health above full or below 0, and regeneration. Adrenaline and food buffs are not kept in saves.</p>
      ${TOUGH.map(grp => `<h4>${esc(grp.g)}</h4><ul class="rx-list" role="list">${grp.list.map(x => { const on = x.id === 'W' ? !!d.wearVest : picked && picked.id === x.id, dis = (x.vest && !anyVest) || (x.id === 'W' && !canWear);
        return `<li><div><b>${esc(x.name)}</b>${on ? ` <span class="rx-tag rx-ok">${kept ? 'Saved on this computer. Ready to send to Xbox' : 'Added, not saved yet'}</span>` : ''}<p class="detail">${esc(dis ? (x.id === 'W' ? 'The vest is already on, or not in your wardrobe.' : 'Buy the Body Armor vest in the game first.') : x.why)}</p></div>
        <button type="button" class="btn small${on ? '' : ' primary'}" data-ra="${on ? 'tg-off' : 'tg-on'}" data-k="${x.id}" ${dis ? 'disabled' : ''}>${on ? `${ic('check')}Added (undo)` : 'Add'}</button></li>`; }).join('')}</ul>`).join('')}
      <ol class="rx-steps"><li>Add one step. Don’t change health or armor on the World tab in the same save. Save edits to this save, then Send to Xbox.</li>
        <li>Load the save. Play for 2 minutes with 1 star, count the shots it takes to go down, and compare with your normal save.</li>
        <li>Heal fully, make a manual save, get your saves again and open this tab. See whether the numbers here stayed.</li></ol>
      <div class="row"><button type="button" class="btn small" data-ra="tg-copy">${ic('copy')}Copy the report</button></div>${R.tMsg ? `<p class="detail">${esc(R.tMsg)}</p>` : ''}`;
    return card('Tough lab', badge('exp'), 'Tests armor and hidden meters that may make Jason and Lucia harder to kill. God mode itself isn’t something a save can hold.', body);
  }
  // ---- Pickup tail light tint (EXPERIMENTAL TEST): the game's tail light tint slot (light_tint_rear) has 14 words, the
  // same on every model (garagemods LISTS). Save Garage offers it only on models its data or a save showed one on, and
  // no pickup was among them, but a Caracara 4x4 with tinted tail lights was seen in Port Gellhorn.
  // This puts one tint word on a pickup parked in a garage, through the Garage's own part swap (as Bulletproof cars),
  // and takes out any other rear tint word the car has, so it holds one, as every game-written car does.
  const TINTS = [['46439b70', 'Black 10%'], ['24de9186', 'Black 30%'], ['174ff8a9', 'Black 50%'], ['758f0146', 'Black 70%'], ['ee04746f', 'Black 90%'],
    ['6d956233', 'Red'], ['33003d0a', 'Blue'], ['9ee476b4', 'Green'], ['c92ebbd3', 'Yellow'], ['3da95474', 'Orange'], ['85d43c26', 'Pink'],
    ['50bee929', 'Purple'], ['aced1616', 'Cyan'], ['ef849027', 'None']];
  const TINT_W = TINTS.map(t => t[0]);
  // the pickups (class Pickups in Save Garage's model table)
  const PICKUPS = new Set(['fefd644f', '17b17bf8', '50a8bee2', 'ab092c04', '3fc5d440', 'f3a5f200', '28b67aca', '4e393796', '39dd8bb8', 'a4a4e453', 'ddc0337e', '8ef5e388']);
  // pickups the game's data shows no rear tint slot on ('86 Rancher, '84 Rebel, '70 Reclaimer, Sandking XT, '81 Walton). A
  // tail tint word did nothing on a Sandking XT (Xbox). They do have the rear indicator tint slot
  // (indicator_tint_rear, d3e631b2, 14 options), so on these the card puts that slot's word for the same colour. The
  // rear tint words are the hashes of light_tint_rear_<colour>_01, _black_<n> and _none; the indicator words below are
  // the same names with indicator_tint_rear: worked out, never seen in a save.
  const PICKUPS_NOSLOT = new Set(['52db01e0', 'b802dd46', 'b9ab1496', '5255a737', '62d848c4']);
  const IND_W = ['6f0c1df1', '5bac716a', '68260ba5', 'abef5466', 'd191a1ee', 'c3b5e57d', '9eb4c60d', '4d64a41c', '9ece0de0', 'ad04da35', '990dafd3', '0efa82fc', '59803541', '6ddd22dd'];
  // indicator_tint_front_<same names>; black_70 of both families is seen on a real game build, the rest follow the name
  const IND_F = ['8e58abd0', '7231f5b3', '4da807bc', '7023e483', '8e3122cd', 'a541695b', '6b67bfce', '587d2bd8', '8e3a7586', 'fd418471', '619d791b', '6ca41845', '9be0fd10', '606434c7'];
  // the other truck beds of the '70 Reclaimer (its truckbed options less the stock bed; the Sandking XT has only the stock bed): their lamps may take a tint the stock bed's don't
  // light_tint_front_<same names> (13 of them are Save Garage's own headlight tint words)
  const FRONT_W = ['60c13f50', '808b0177', '4c177b88', 'b576d0dd', '094b7189', '701cdf46', '7cbe8f76', 'cdd1ee8d', '87781935', 'bc710f8a', '8019a39f', 'f1a7326b', '1696f267', '23ec9125'];
  // spec test (engine/extras_spec.py): the sister model whose base spec has a tail light tint slot
  const SPEC_OF = {'5255a737': 'sandking_4dr'};
  const specDraft = k => ((draft().extras || {}).spec || {}).cars?.[k];
  const noSlot = v => PICKUPS_NOSLOT.has(String(v?.model || '').toLowerCase());
  const wordFor = (v, w) => noSlot(v) ? IND_W[TINT_W.indexOf(w)] : w;
  const TINT_KEY = 'extrasTint';
  const tintHas = v => (v?.mods?.words || []).map(w => String(w).toLowerCase()).filter(w => TINT_W.includes(w) || IND_W.includes(w) || IND_F.includes(w));
  const frontHas = v => noSlot(v) ? (v?.mods?.words || []).map(w => String(w).toLowerCase()).filter(w => FRONT_W.includes(w)) : [];
  const tintName = w => FRONT_W.includes(w) ? TINTS[FRONT_W.indexOf(w)][1] + ' (headlights)' : IND_F.includes(w) ? TINTS[IND_F.indexOf(w)][1] + ' (front indicator)' : IND_W.includes(w) ? TINTS[IND_W.indexOf(w)][1] + ' (rear indicator)' : (TINTS.find(t => t[0] === w) || [, w])[1];
  function tintHtml(s) {
    const h = H(), G = h.S.garage[s.file];
    if (!G) { h.api('/api/garage?file=' + encodeURIComponent(s.file)).then(r => { h.S.garage[s.file] = r; h.redraw(); }, e => { h.S.garage[s.file] = {failed: e.code || 'request_failed'}; h.redraw(); });
      return card('Pickup tail lights', '', '', loading()); }
    if (G.failed) return card('Pickup tail lights', '', '', `<p class="detail">Couldn’t read the garage (${esc(G.failed)}).</p>`);
    const g = h.gaDraft(s.file), cars = (G.vehicles || []).filter(v => v.key && v.where === 'garage' && v.record && (PICKUPS.has(String(v.model || '').toLowerCase()) || PICKUPS_NOSLOT.has(String(v.model || '').toLowerCase())));
    R.tw ||= 'aced1616';
    const row = v => { const m = (g.mm || {})[v.key]?.[TINT_KEY], name = v.standoutName || v.label || v.model, has = tintHas(v);
      return `<li><div><b>${esc(name)}</b>${noSlot(v) ? ' <span class="risk caution">No tail tint part on this truck: puts the tint on every lamp, front and back (test)</span>' : ''}<p class="detail">Plate ${esc(v.plate || '?')} · tail lights now: ${esc(has.length ? has.map(tintName).join(', ') : 'no tint')}${m ? ` · will be ${esc(m.put.map(tintName).join(', '))}` : ''}</p>${SPEC_OF[String(v.model || '').toLowerCase()] ? `<p><button type="button" class="btn small" data-ra="tn-spec" data-k="${esc(v.key)}" data-v="own" ${R.tnOk ? '' : 'disabled'}>Undo the spec test (it can crash the game)</button></p>` : ''}</div>
        <button type="button" class="btn small${m ? '' : ' primary'}" data-ra="${m ? 'tn-off' : 'tn-on'}" data-k="${esc(v.key)}" ${R.tnOk ? '' : 'disabled'}>${m ? `${ic('check')}Added (undo)` : `${ic('car')}Tint tail lights`}</button></li>`; };
    const list = cars.length ? `<ul class="rx-list" role="list">${cars.map(row).join('')}</ul>`
      : '<p class="detail">No pickup parked in a garage in this save. Park one (a Caracara 4x4, Bison, Sandking and so on) in one of your garages, save in the game, and get the save again.</p>';
    return card('Pickup tail lights', `<span class="risk tested">${H().sign('tested')}Worked on Xbox: Caracara 4x4, Cyan</span>`,
      'Puts a tail light tint on a pickup. The game uses the same 14 tints on every car. It worked on the Caracara 4x4; on other pickups the lights may stay as they are.',
      `${note('danger', '<strong>Back up your save first.</strong> This adds a part by its code. If the car looks wrong or won’t load, load your backup.')}
      ${toggle('rx-tn-ok', R.tnOk, 'I have a backup of this save')}
      <label class="detail" for="rx-tn-w">Tint</label> <select id="rx-tn-w">${TINTS.map(([w, n]) => `<option value="${w}" ${R.tw === w ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      ${list}
      <ol class="rx-steps"><li>Pick a bright tint (Cyan is easiest to see) and a pickup.</li><li>Press Save edits to this save and send it as usual.</li><li>Load the save, take the pickup out and look at the tail lights with the lights on, at night.</li><li>Make a manual save, get your saves again and open this card. If “tail lights now” lost the tint, the game took it off.</li></ol>`);
  }
  // ---- Inner lens tint (EXPERIMENTAL TEST). The game has four lamp tint slots, and no more: light_tint_front
  // (1ead7c99, headlights), light_tint_rear (95786aeb, tail lights), indicator_tint_front (d0fabda3) and
  // indicator_tint_rear (d3e631b2). The slot names are proven by their hashes (joaat of the name = the slot key in the
  // game's car data), and no other lamp, lens, reverse or brake tint name matches any of the game's 259 unnamed slots.
  // Save Garage's Car Editor Studio offers only the first two. A tail light tint colours the tail light's own lens; the
  // inner part of most rear lamp clusters is the indicator (and the reversing lamp, which has no tint slot), and that is
  // what this tints: the rear indicator slot's word for the colour, with the tail light word too if asked (both lenses
  // the same colour). The words are the slot's name + the colour, as the tail light words are; Black 70% of both
  // indicator slots is on a factory '25 PMP 700 in the game's data, the rest were never seen in a save. Never tried on
  // Xbox: a test. Whether a car needs the slot in its own spec is unknown (a tail tint on a truck without that slot did
  // nothing; the Caracara 4x4 has both indicator slots).
  const LENS_KEY = 'extrasLens';
  const lensHas = v => (v?.mods?.words || []).map(w => String(w).toLowerCase()).filter(w => IND_W.includes(w) || TINT_W.includes(w));
  function lensHtml(s) {
    const h = H(), G = h.S.garage[s.file];
    if (!G) { h.api('/api/garage?file=' + encodeURIComponent(s.file)).then(r => { h.S.garage[s.file] = r; h.redraw(); }, e => { h.S.garage[s.file] = {failed: e.code || 'request_failed'}; h.redraw(); });
      return card('Inner lens tint', '', '', loading()); }
    if (G.failed) return card('Inner lens tint', '', '', `<p class="detail">Couldn’t read the garage (${esc(G.failed)}).</p>`);
    const g = h.gaDraft(s.file), cars = (G.vehicles || []).filter(v => v.key && v.where === 'garage' && v.record);
    R.lw ||= 'aced1616';
    const row = v => { const m = (g.mm || {})[v.key]?.[LENS_KEY], name = v.standoutName || v.label || v.model, has = lensHas(v);
      return `<li><div><b>${esc(name)}</b><p class="detail">Plate ${esc(v.plate || '?')} · now: ${esc(has.length ? has.map(tintName).join(', ') : 'no tint')}${m ? ` · will be ${esc(m.put.map(tintName).join(', ') || 'as now')}` : ''}</p></div>
        <button type="button" class="btn small${m ? '' : ' primary'}" data-ra="${m ? 'ln-off' : 'ln-on'}" data-k="${esc(v.key)}" ${R.lnOk ? '' : 'disabled'}>${m ? `${ic('check')}Added (undo)` : `${ic('car')}Tint inner lens`}</button></li>`; };
    const list = cars.length ? `<ul class="rx-list" role="list">${cars.map(row).join('')}</ul>`
      : '<p class="detail">No car parked in a garage in this save. Park one in one of your garages, save in the game, and get the save again.</p>';
    return card('Inner lens tint', `<span class="risk caution">${H().sign('caution')}Test: not tried on Xbox yet</span>`,
      'Tints the inside part of the tail lights (on most cars that is the rear indicator) with the same 14 colours as the tail light tint. The lens may change, or nothing may happen.',
      `${note('danger', '<strong>Back up your save first.</strong> This adds a part by its code. If the car looks wrong or won’t load, load your backup.')}
      ${toggle('rx-ln-ok', R.lnOk, 'I have a backup of this save')}
      <label class="detail" for="rx-ln-w">Tint</label> <select id="rx-ln-w">${TINTS.map(([w, n]) => `<option value="${w}" ${R.lw === w ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      ${toggle('rx-ln-both', R.lnBoth, 'Tint the tail light lens the same colour too')}
      ${list}
      <ol class="rx-steps"><li>Pick a bright tint (Cyan is easiest to see) and a car. A car that already has a tail light tint shows the difference best.</li><li>Press Save edits to this save and send it as usual.</li><li>Load the save, take the car out at night and look at the tail lights with the lights on, then with an indicator on.</li><li>Make a manual save, get your saves again and open this card. If “now” lost the tint, the game took it off.</li></ol>`);
  }
  // ---- Tow hitch on any car (EXPERIMENTAL TEST): a tow hitch is a part of the 'towing' slot, which 103 models have
  // (garagemods MODS), each with a hitch word of its own (there is no shared hitch part). The '92 Patriot, '20 Marshall
  // and Ridgway have no towing slot. A visible part of another model did show on a Thrax (the Sandking's bull bars, a
  // floating cage, on Xbox), so another model's hitch may show, maybe in the wrong place; whether a trailer
  // then hooks on is the test. This puts one donor's hitch word on a car parked in a garage, through the Garage's own
  // part swap (as the tail light card), and takes off any other hitch word, so the car holds one.
  // Player report: the Rebla GTS hitch on a '92 Patriot sits right and tows the car trailer, but
  // high. Each hitch sits where it does on its own car, so a lower car's hitch may sit lower; the game data here holds no
  // heights, so the low hitch is found by trying: the pack is the Rebla (to compare) and the Tow Hitch of SUVs and saloons.
  const HITCH_DONORS = [['1f338d72', 'Rebla GTS (tows, sits high)'], ['b0f147f3', 'Baller'], ['3054a87b', 'Baller ST-D'], ['5c87d09d', 'Astron'], ['13d446f1', 'Toros'],
    ['cf749170', 'XLS'], ['5536b7dd', 'Allander'], ['6a2ed7f6', 'Landstalker XL'], ['93f2fa18', 'Aleutian'], ['3113f374', 'Stanier G2'], ['744de1c1', 'Greta'], ['9c3626e8', 'Animus'],
    ['9b94b000', 'Mesa'], ['34840ddb', 'Sandking XL'], ['f00dac98', 'Montagne XL'], ['034fbc48', 'Caracara 4x4'], ['66f2d516', 'Kamacho'], ['c24ca478', 'Granger']];
  // every Tow Hitch and Ball Tow Hitch word of Save Garage 1.63's data (garagemods NAMES)
  const HITCH_ALL = new Set(('01fb2358 034fbc48 04bfbfa2 11e5c366 132a35ca 13d446f1 15cbe8f3 19b16147 1f338d72 20d8ae65 2358e857 24816fd9 2b767c4e 3054a87b 3113f374 34840ddb ' +
    '35ee1870 3b9d8ec4 3f9b30c1 41745377 46610df9 53bbe9ae 5536b7dd 5c87d09d 5d38e188 66f2d516 6a2ed7f6 6eed2bcd 7118c837 72e3b81e 744de1c1 798c1979 7f77f741 8f46a9d1 ' +
    '9075a9db 910610fc 93f2fa18 9938abed 9af7d4ed 9b94b000 9c3626e8 9e369bfa 9e3a0be8 9e982070 a5734fb4 a90ad950 b0f147f3 b25f49b8 b5eeb338 b690a4cd b6b480ba b9f92ddd ' +
    'bb17369d bfd78218 c24ca478 c6a350f0 cf749170 ee8478b3 f00dac98 f58d3e0d').split(' '));
  // models with no towing slot in the game's data to put a hitch on ('92 Patriot, '20 Marshall, Ridgway)
  const NO_TOW = {d80f4a44: "'92 Patriot", '49863e9c': "'20 Marshall", '45990315': 'Ridgway'};
  // every car Save Garage can park that the mod shop gives no Tow Hitch or Ball Tow Hitch (garagemods 1.63; editions, aircraft,
  // boats, trailers, trucks, bikes and emergency vehicles left out). Off-road and military ones (garage_unseen) need Experimental.
  const HITCH_KEY = 'extrasHitch';
  const hitchHas = v => (v?.mods?.words || []).map(w => String(w).toLowerCase()).filter(w => HITCH_ALL.has(w));
  const hitchName = w => (HITCH_DONORS.find(d => d[0] === w) || [, 'another car'])[1].replace(/ \(.*/, '') + '’s hitch';
  function hitchHtml(s) {
    const h = H(), G = h.S.garage[s.file];
    if (!G) { h.api('/api/garage?file=' + encodeURIComponent(s.file)).then(r => { h.S.garage[s.file] = r; h.redraw(); }, e => { h.S.garage[s.file] = {failed: e.code || 'request_failed'}; h.redraw(); });
      return card('Tow hitch test', '', '', loading()); }
    if (G.failed) return card('Tow hitch test', '', '', `<p class="detail">Couldn’t read the garage (${esc(G.failed)}).</p>`);
    const g = h.gaDraft(s.file), md = v => String(v.model || '').toLowerCase();
    const cars = (G.vehicles || []).filter(v => v.key && v.where === 'garage' && v.record && v.modEdit)
      .sort((a, b) => (md(b) in NO_TOW) - (md(a) in NO_TOW));
    R.hw ||= HITCH_DONORS[0][0];
    const row = v => { const m = (g.mm || {})[v.key]?.[HITCH_KEY], name = v.standoutName || v.label || NO_TOW[md(v)] || v.model, has = hitchHas(v);
      return `<li><div><b>${esc(name)}</b>${md(v) in NO_TOW ? ' <span class="risk caution">No towing slot in the game’s data</span>' : ''}<p class="detail">Plate ${esc(v.plate || '?')} · hitch now: ${esc(has.length ? has.map(hitchName).join(', ') : 'none')}${m ? ` · will be ${esc(m.put.concat(has.filter(x => !m.drop.includes(x))).map(hitchName).join(', '))}` : ''}</p>
        </div>
        <button type="button" class="btn small${m ? '' : ' primary'}" data-ra="${m ? 'hc-off' : 'hc-on'}" data-k="${esc(v.key)}" ${R.hcOk ? '' : 'disabled'}>${m ? `${ic('check')}Added (undo)` : `${ic('car')}Add the hitch`}</button></li>`; };
    const list = cars.length ? `<ul class="rx-list" role="list">${cars.map(row).join('')}</ul>`
      : '<p class="detail">No car parked in a garage in this save. Park the car you want (or add a ’92 Patriot in Garage, Experimental), save in the game, and get the save again.</p>';
    return card('Tow hitch test', `<span class="risk tested">${H().sign('tested')}Player report: Rebla hitch tows on a ’92 Patriot</span>`,
      'Puts another car’s tow hitch on a car the mod shop won’t give one, like the ’92 Patriot. Every hitch is made for its own car, so it may float or sit in the wrong spot. Check whether a boat or car trailer hooks on.',
      `${note('danger', '<strong>Use a spare manual save and back it up first.</strong> This adds a part by its code. If the car looks wrong or won’t load, load your backup.')}
      ${toggle('rx-hc-ok', R.hcOk, 'I have a backup of this save')}
      <label class="detail" for="rx-hc-w">Hitch from</label> <select id="rx-hc-w">${HITCH_DONORS.map(([w, n]) => `<option value="${w}" ${R.hw === w ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      ${list}
      <ol class="rx-steps"><li>Pick a hitch (the Rebla GTS one is known to tow, but sits high) and press Add the hitch on the car.</li><li>Looking for a lower one? Saloons and smaller SUVs may sit lower; compare each with the Rebla.</li><li>Press Save edits to this save and send it as usual.</li><li>Load the save, take the car out and look at the back: is there a hitch, and where?</li><li>Back slowly into a trailer (a boat trailer by a ramp, or the car trailer at Qwick-Fix in Port Gellhorn). Does it hook on?</li></ol>`);
  }

  // ---- Police kit on any car (EXPERIMENTAL TEST).
  // Save Garage's own Lights and siren (garage.py LIGHTS AND SIREN) works on patrol cars only. This puts the same parts
  // on any car parked in a garage, through the Garage's own part swap (as the tail light card): a roof light bar of the
  // game's five (garagepolice.ROOF_BARS), a light pattern set (slot 2964c66a: eceabcd5 is the red and blue set most
  // police models use, 870403ea the Highway Patrol's blue), the siren sound part e98f6ca0 and the police scanner bae6a806
  // (POLICE_MARKERS). What the game does with them on a civilian model is unknown: a light set addresses the lamps of the
  // cars it was made for, and the bar sits where a police car's roof is. A test, one car at a time.
  const COP_KEY = 'extrasCop';
  const COP_BARS = [['5d95d924', 'Light bar 1'], ['b7ec0dd7', 'Light bar 2'], ['60199928', 'Light bar 2, tinted'], ['e858eeb0', 'Light bar 3'], ['2d16f82b', 'Light bar 5'], ['', 'No bar (hidden lights only)']];
  const COP_SETS = [['eceabcd5', 'Red and blue'], ['870403ea', 'Blue (Highway Patrol)']];
  const COP_BAR_W = new Set(COP_BARS.map(b => b[0]).filter(Boolean));
  const COP_SET_W = new Set(["17d1d9dd", "5603ac09", "62b94dc3", "7e6c0562", "82972784", "870403ea", "eceabcd5"]);
  const COP_SOUND_W = new Set(["0e9c0de4", "1c31db84", "2b131af2", "2f9a0694", "aa2305b4", "da316d9e", "df00dd2c", "e2ac8285", "e98f6ca0"]);
  const copHas = v => (v?.mods?.words || []).map(w => String(w).toLowerCase()).filter(w => COP_BAR_W.has(w) || COP_SET_W.has(w) || COP_SOUND_W.has(w) || w === 'bae6a806');
  const copName = w => (COP_BARS.find(b => b[0] === w) || COP_SETS.find(b => b[0] === w) || [, COP_SOUND_W.has(w) ? 'siren' : w === 'bae6a806' ? 'scanner' : w])[1];
  function copHtml(s) {
    const h = H(), G = h.S.garage[s.file];
    if (!G) { h.api('/api/garage?file=' + encodeURIComponent(s.file)).then(r => { h.S.garage[s.file] = r; h.redraw(); }, e => { h.S.garage[s.file] = {failed: e.code || 'request_failed'}; h.redraw(); });
      return card('Police kit test', '', '', loading()); }
    if (G.failed) return card('Police kit test', '', '', `<p class="detail">Couldn’t read the garage (${esc(G.failed)}).</p>`);
    const g = h.gaDraft(s.file), cars = (G.vehicles || []).filter(v => v.key && v.where === 'garage' && v.record && v.modEdit);
    R.cb ??= COP_BARS[0][0]; R.cs ||= COP_SETS[0][0];
    const row = v => { const m = (g.mm || {})[v.key]?.[COP_KEY], name = v.standoutName || v.label || v.model, has = copHas(v);
      return `<li><div><b>${esc(name)}</b>${v.policeLook ? ' <span class="risk tested">Already a police car: use Garage, Lights and siren</span>' : ''}<p class="detail">Plate ${esc(v.plate || '?')} · police parts now: ${esc(has.length ? has.map(copName).join(', ') : 'none')}${m ? ` · will be ${esc(m.put.concat(has.filter(x => !m.drop.includes(x))).map(copName).join(', '))}` : ''}</p></div>
        <button type="button" class="btn small${m ? '' : ' primary'}" data-ra="${m ? 'cp-off' : 'cp-on'}" data-k="${esc(v.key)}" ${R.cpOk ? '' : 'disabled'}>${m ? `${ic('check')}Added (undo)` : `${ic('car')}Add the kit`}</button></li>`; };
    const list = cars.length ? `<ul class="rx-list" role="list">${cars.map(row).join('')}</ul>`
      : '<p class="detail">No car parked in a garage in this save. Park the car you want in one of your garages, save in the game, and get the save again.</p>';
    return card('Police kit test', `<span class="risk caution">${H().sign('caution')}Test: not tried on Xbox yet</span>`,
      'Puts a police light bar, flashing lights and a siren on any car, not only police cars. The parts are the game’s own police parts, but the game may not show them on other cars.',
      `${note('danger', '<strong>Use a spare manual save and back it up first.</strong> This adds parts by their codes. If the car looks wrong or won’t load, load your backup.')}
      ${toggle('rx-cp-ok', R.cpOk, 'I have a backup of this save')}
      <label class="detail" for="rx-cp-b">Roof</label> <select id="rx-cp-b">${COP_BARS.map(([w, n]) => `<option value="${w}" ${R.cb === w ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <label class="detail" for="rx-cp-s">Lights</label> <select id="rx-cp-s">${COP_SETS.map(([w, n]) => `<option value="${w}" ${R.cs === w ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      ${list}
      <ol class="rx-steps"><li>Pick a roof bar and light colours, then press Add the kit on a car.</li><li>Press Save edits to this save and send it as usual.</li><li>Load the save, take the car out and try to switch on the lights and siren the way you do in a police car.</li></ol>`);
  }

  // ---- Engine swap (EXPERIMENTAL TEST): takes the engine part out of a car's record and puts another in, through the
  // Garage's own part swap (Merge Cars: drop + put, and the engine shop row replaced through its rows). The game's mod
  // shop sells an engine family per model (EN_FAM: 71 of the models Save Garage knows have an engine slot), but every
  // family's Stage N carries the same numbers (HQ pack handling records, checked): the family changes the name
  // and the price only. So the test is (1) does a swapped word stick and change the car (Street Stage 1 in place of a
  // Stage 4 should slow it), (2) does a car with no engine slot take one at all, (3) do the hidden Engine Tune words
  // (cmn_statmod_engine1-4) add on top of a Stage 4. Engine sound, gears and drive are in the game files, not the save.
  // Nothing here is proven on an Xbox yet.
  const EN_FAM = {'00abb0c0': 'bike', '0443b4f4': 'muscle', '08852855': 'street', '0aaa8b43': 'bike', '0b6cd7a4': 'offroad', '0bba2261': 'street', '0d4e5f4d': 'retro', '1044926f': 'hiend', '11cbc051': 'bike', '14d69010': 'lowrider', '17420102': 'bike', '1779bdf3': 'muscle', '196f9418': 'sport', '23ca25f2': 'muscle', '25676eaf': 'bike', '26321e67': 'bike', '28b67aca': 'offroad', '2d6d913b': 'bike', '2ef89e46': 'bike', '3944d5a0': 'hiend', '39da2754': 'street', '3c4e2113': 'muscle', '3e3d1f59': 'hiend', '440851d8': 'sport', '457926d1': 'retro', '462fe277': 'offroad', '49863e9c': 'offroad', '4dc079d7': 'sport', '4e4efe36': 'bike', '4ee74355': 'hiend', '52db01e0': 'retro', '59e0fbf3': 'muscle', '6882fa73': 'bike', '734c5e50': 'sport', '7836ce2f': 'retro', '78529595': 'hiend', '7b8ab45f': 'hiend', '817afaad': 'muscle', '81e38f7f': 'bike', '831a21d5': 'muscle', '8a7c7ac3': 'bike', '8ef5e388': 'offroad', '98f65a5e': 'hiend', 'a5325278': 'bike', 'a6a7128a': 'muscle', 'a774b5a6': 'sport', 'a91f52d1': 'bike', 'b802dd46': 'retro', 'ba5334ac': 'hiend', 'bb78956a': 'hiend', 'c189e231': 'retro', 'c1e908d2': 'sport', 'cb84df29': 'retro', 'cc891feb': 'lowrider', 'cf37bcc3': 'retro', 'cff986eb': 'sport', 'd7278283': 'lowrider', 'd756460c': 'muscle', 'de05fb87': 'bike', 'e2234987': 'muscle', 'e43c11e5': 'street', 'e550775b': 'hiend', 'e5ba6858': 'bike', 'ea6a047f': 'retro', 'edb3aebd': 'street', 'f26ceff9': 'muscle', 'f38c4245': 'sport', 'f3a5f200': 'offroad', 'f8c2e0e7': 'offroad', 'fc878c91': 'retro', 'fd128dfd': 'muscle'};
  const EN_ALL = new Set(('04bf7d0e 05f7b77f 1046941c 11edcf6b 13910c13 194a586e 1d07c02c 1d0c2cd7 1e8930a1 202b6be6 21d5a89c 2711e7f7 2894c4fc 2d588206 390a5705 55231e1c 659a0d44 6824b465 71f2d7bb 77b196af 78871b1f 83fd8e1a 84e1fd99 86e837e1 86eb3522 8824d259 93cc2db7 94e099b5 a06346e5 a4136f72 a6445f6c a80762f2 ad4b8624 af0083dc b2780acf b46a82a2 b5a62d4f ba45b69a c0b22743 c2fb98da d11fcc53 d4aa3c37 df3a6888 e138dc3e eab2ba57 ee815092 efeb79a3').split(' '));
  const EN_NAME = {'04bf7d0e': 'Sport Stage 3', '05f7b77f': 'High-end Stage 4', '1046941c': 'Sport Stage 2', '11edcf6b': 'High-end Stage 3', '13910c13': 'Hidden Tune 1', '194a586e': 'Muscle Stage 3', '1d07c02c': 'Street Stage 1', '1e8930a1': 'Sport Stage 1', '202b6be6': 'High-end Stage 2', '21d5a89c': 'Hidden Tune 2', '2711e7f7': 'Off-road Stage 3', '2894c4fc': 'Lowrider Stage 4', '2d588206': 'Retro Stage 4', '390a5705': 'Hidden Tune 4', '55231e1c': 'Lowrider Stage 3', '659a0d44': 'Electric Motor Stage 4', '71f2d7bb': 'Lowrider Stage 1', '77b196af': 'Retro Stage 1', '78871b1f': 'Bike Stage 3', '83fd8e1a': 'Street Stage 4', '84e1fd99': 'Lowrider Stage 2', '86e837e1': 'Bike Stage 4', '86eb3522': 'Retro Stage 2', '93cc2db7': 'Street Stage 3', 'a06346e5': 'Street Stage 2', 'a4136f72': 'Retro Stage 3', 'a6445f6c': 'Donk Stage 1', 'a80762f2': 'Donk Stage 2', 'ad4b8624': 'High-end Stage 1', 'af0083dc': 'Muscle Stage 4', 'b2780acf': 'Muscle Stage 2', 'b46a82a2': 'Off-road Stage 4', 'c0b22743': 'Muscle Stage 1', 'c2fb98da': 'Donk Stage 3', 'd11fcc53': 'Bike Stage 1', 'd4aa3c37': 'Donk Stage 4', 'df3a6888': 'Bike Stage 2', 'e138dc3e': 'Off-road Stage 1', 'eab2ba57': 'Hidden Tune 3', 'ee815092': 'Sport Stage 4', 'efeb79a3': 'Off-road Stage 2'};
  const EN_KEY = 'extrasEngine';
  const EN_ITEM = {'1d07c02c': '78cbc50b', af0083dc: 'f73945bd', '05f7b77f': 'e76c57be', '390a5705': '9504945a', '659a0d44': '5cfed764'};
  const EN_TESTS = [['Engine out (stock)', []], ['Street Stage 1 (weakest)', ['1d07c02c']], ['Muscle Stage 4', ['af0083dc']], ['High-end Stage 4', ['05f7b77f']],
    ['Hidden Tune 4 alone', ['390a5705']], ['Stage 4 + Hidden Tune 4', ['af0083dc', '390a5705']], ['Electric Motor Stage 4', ['659a0d44']]];
  const enHas = v => (v?.mods?.words || []).map(w => String(w).toLowerCase()).filter(w => EN_ALL.has(w));
  const enName = w => EN_NAME[w] || 'engine part ' + w;
  const FAM_LABEL = {bike: 'Bike', donk: 'Donk', hiend: 'High-end', lowrider: 'Lowrider', muscle: 'Muscle', offroad: 'Off-road', retro: 'Retro', sport: 'Sport', street: 'Street'};
  // the swap for one test on car v: its engine words out, the test's in; the shop row follows when the model has an engine slot
  function enSpec(v, words) {
    const has = enHas(v), fam = EN_FAM[String(v?.model || '').toLowerCase()];
    const put = words.filter(w => !has.includes(w)), drop = has.filter(w => !words.includes(w));
    const rows = fam && words.length ? [{item: EN_ITEM[words[0]], slot: 'engine'}] : [];
    return put.length || drop.length ? {put, drop, ...(rows.length ? {rows} : {})} : null;   // nothing to change: the car has this engine
  }
  function engineHtml(s) {
    const h = H(), G = h.S.garage[s.file];
    if (!G) { h.api('/api/garage?file=' + encodeURIComponent(s.file)).then(r => { h.S.garage[s.file] = r; h.redraw(); }, e => { h.S.garage[s.file] = {failed: e.code || 'request_failed'}; h.redraw(); });
      return card('Engine swap test', '', '', loading()); }
    if (G.failed) return card('Engine swap test', '', '', `<p class="detail">Couldn’t read the garage (${esc(G.failed)}).</p>`);
    const g = h.gaDraft(s.file), md = v => String(v.model || '').toLowerCase();
    const cars = (G.vehicles || []).filter(v => v.key && v.where === 'garage' && v.record && v.modEdit)
      .sort((a, b) => enHas(b).length - enHas(a).length || !!EN_FAM[md(b)] - !!EN_FAM[md(a)]);
    R.ew ||= 1;
    const row = v => { const m = (g.mm || {})[v.key]?.[EN_KEY], name = v.standoutName || v.label || v.model, has = enHas(v), fam = EN_FAM[md(v)];
      const now = has.length ? has.map(enName).join(' + ') : 'stock (no engine part)';
      return `<li><div><b>${esc(name)}</b> ${fam ? `<span class="risk tested">${esc(FAM_LABEL[fam])} engines in its shop</span>` : '<span class="risk caution">No engine upgrade in its shop</span>'}<p class="detail">Plate ${esc(v.plate || '?')} · engine now: ${esc(now)}${m ? ` · will be ${esc(m.put.concat(has.filter(x => !m.drop.includes(x))).map(enName).join(' + ') || 'stock')}` : ''}</p>
        </div>
        <button type="button" class="btn small${m ? '' : ' primary'}" data-ra="${m ? 'en-off' : 'en-on'}" data-k="${esc(v.key)}" ${R.enOk ? '' : 'disabled'}>${m ? `${ic('check')}Swapped (undo)` : `${ic('car')}Swap the engine`}</button></li>`; };
    const list = cars.length ? `<ul class="rx-list" role="list">${cars.map(row).join('')}</ul>`
      : '<p class="detail">No car parked in a garage in this save. Park the car you want, save in the game, and get the save again.</p>';
    return card('Engine swap test', `<span class="risk caution">${H().sign('caution')}Not tested on Xbox yet</span>`,
      'Takes the engine part out of a car and puts another in, even one its mod shop doesn’t sell. Every engine family’s Stage 4 has the same power in the game’s data. Not proven to stick yet.',
      `${note('danger', '<strong>Use a spare manual save and back it up first.</strong> This writes engine parts by their code. If the car won’t load, load your backup.')}
      ${toggle('rx-en-ok', R.enOk, 'I have a backup of this save')}
      <label class="detail" for="rx-en-w">Engine to put in</label> <select id="rx-en-w">${EN_TESTS.map(([n], i) => `<option value="${i}" ${R.ew === i ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      ${list}
      <ol class="rx-steps"><li>Best car to test: one with a Stage 4 engine now (listed first).</li><li>Pick an engine, press the button on the car, then Save edits to this save and send it.</li><li>Load the save. At a mod shop, open Engine and write down the Acceleration and Top speed bars. Don’t buy anything.</li><li>Also time the same straight run, 0 to top speed, before and after.</li><li>See if the shop shows the engine as bought. Street Stage 1 slower than Stage 4 means the swap works.</li></ol>`);
  }
  // EXTRAS: Vice Studio, the 3D showroom (studio-next.html; the button comes from extras-studio.js)
  function studioHtml() {
    return card('Vice Studio', `<span class="risk caution">${H().sign('caution')}Looks only: changes nothing in your save</span>`,
      'A showroom for your cars and characters: a garage over the bay at dusk, at night or by day, a wet floor that mirrors the car, a light sweep over the paint, camera views down to the wheels, your character beside your car, 4K wallpapers and a path traced Photo mode.',
      `<ol class="rx-steps"><li>Open any 3D view (Car Editor Studio, View in 3D, the Wardrobe).</li><li>Press the <b>✦ Vice Studio</b> button in its top-left corner. The model opens in a new tab as you built it.</li>
      <li>Do the same on a character: the last car and the last character are both kept, so <b>Together</b> stands them side by side.</li>
      <li>Try <b>▶ Light sweep</b>, the camera views, and <b>4K desktop</b> under Wallpaper.</li></ol>
      <p class="detail">Best in a recent Chrome or Edge with WebGPU. Without it the page uses WebGL 2 and Photo mode is off. <a href="studio-next.html" target="_blank" rel="noopener">Open Vice Studio on its own</a> (then open a .glb file there).</p>`);
  }
  // ---- Standout spawns (extras_standouts.py, EXPERIMENTAL, not tested on a console). Hideout cars: the gang hideout item slot's
  // taken flag back to false. Just parked: VehicleBitSets 32 -> 0x2000, the way the game parks a car it doesn't own.
  const soDraft = () => { const d = draft(); return ((d.extras ||= {}).standouts ||= {experimental: true}); };
  const soHas = (k, v) => ((((draft().extras || {}).standouts || {})[k]) || []).some(x => JSON.stringify(x) === JSON.stringify(v));
  function standoutsHtml() {
    const c = need('so', '/api/extras/read?what=standouts&file=' + f());
    if (c === undefined) return loading();
    if (!c || c.problem) return note('', `Can’t read this save${c && c.problem ? ` (${esc(c.problem)})` : ''}.`);
    const hide = (c.hideout || {}).cars || [], cars = c.cars || [];
    const hrow = x => { const v = {owner: x.owner, slot: x.slot}, on = soHas('hideout', v);
      return `<li><div><b>${esc(x.place)}</b><small>${esc(x.item)}${x.gang ? ' · ' + esc(x.gang) : ''} · ${x.taken ? 'taken' : 'still there'}${x.cleared ? ' · hideout cleared' : ''}${x.recovering ? ' · restocking' : ''}</small></div>
        ${x.taken ? `<button type="button" class="btn small${on ? '' : ' primary'}" data-ra="${on ? 'so-hide-off' : 'so-hide'}" data-k="${esc(JSON.stringify(v))}" ${R.soOk || on ? '' : 'disabled'}>${on ? `${ic('check')}Put back (undo)` : 'Put it back'}</button>` : '<span class="rx-tag rx-ok">Waiting there</span>'}</li>`; };
    const crow = x => { const jp = soHas('justParked', x.key), ow = soHas('owned', x.key);
      const btn = x.justParked ? `<button type="button" class="btn small${ow ? '' : ' primary'}" data-ra="${ow ? 'so-own-off' : 'so-own'}" data-k="${esc(x.key)}" ${R.soOk || ow ? '' : 'disabled'}>${ow ? `${ic('check')}Owned again (undo)` : 'Make it owned again'}</button>`
        : x.canJustPark ? `<button type="button" class="btn small${jp ? '' : ' primary'}" data-ra="${jp ? 'so-park-off' : 'so-park'}" data-k="${esc(x.key)}" ${R.soOk || jp ? '' : 'disabled'}>${jp ? `${ic('check')}Just parked (undo)` : 'Make it just parked'}</button>`
        : `<span class="rx-tag rx-warn">${x.parked ? 'Can’t change this one' : 'Not in a garage spot'}</span>`;
      return `<li><div><b>${esc(x.standout || x.model)}</b><small>${x.justParked ? 'Just parked, not owned' : 'Owned'}${x.parked ? ' · garage spot ' + x.spot : ''} · ${esc(x.owner)}</small></div>${btn}</li>`; };
    return card('Before you test', '', '', `${toggle('rx-so-ok', R.soOk, 'I made a copy first (this is untested)')}
        <ol class="rx-steps"><li>Use a fresh manual save, not your main one.</li><li>Tick the box, pick one change below, then Save edits to this save and Send to Xbox.</li><li>Load it. For a hideout car, wait for the hideout to restock and go look. For just parked, take the car out and try to sell it.</li></ol>`)
      + card('Hideout cars', badge('exp'), 'Gang hideout cars you took. Put it back clears the “taken” mark so the hideout may give the car again when it restocks. Your money, stats and hideout progress stay.',
        `${(c.hideout || {}).problem ? note('', `Can’t read the hideouts (${esc(c.hideout.problem)}).`) : ''}
        <ul class="rx-list" role="list">${hide.map(hrow).join('') || '<li><p class="detail">No hideout cars seen in this save yet.</p></li>'}</ul>`)
      + card('Just parked (not owned)', badge('exp'), 'Standouts in your garages. Just parked stores the car the way the game keeps a car you parked without registering it. The idea: take it out and sell it again.',
        `${c.carsProblem ? note('', `Can’t read the garage (${esc(c.carsProblem)}).`) : ''}
        <ul class="rx-list" role="list">${cars.map(crow).join('') || '<li><p class="detail">No standout in a garage in this save. Add one in Garage, Standout vehicles first.</p></li>'}</ul>`)
      + card('Street standouts', '', 'Where the game marks a street standout as taken isn’t known yet. Use Compare two saves (Compare, Vault and Scout) with a save from before and after you take one.', `<div class="row"><button type="button" class="btn small" data-ra="sub" data-k="vault">${ic('data')}Open Compare two saves</button></div>`);
  }

  function panel(s) {
    if (R.file !== s.file) { R.file = s.file; R.soOk = false; R.data = {}; R.tpMsg = {}; R.gsOk = false; R.cdOk = false; R.recap = null; R.scout = null; R.clock = null; R.clockMsg = ''; R.recipeMsg = ''; R.deep = null; R.deepMsg = ''; R.vPick = []; R.arOk = false; R.tMsg = ''; R.tnOk = false; R.lnOk = false; R.hcOk = false; R.enOk = false; }
    const body = {looks: () => looksHtml(s), encounters: encountersHtml, check: () => checkHtml(s), vault: vaultHtml, armor: () => armorHtml(s), tint: () => tintHtml(s), lens: () => lensHtml(s), hitch: () => hitchHtml(s), factory: () => (window.SGExtrasFactory ? window.SGExtrasFactory.html(s) : ''), cop: () => copHtml(s), engine: () => engineHtml(s), garage: () => (window.SGExtrasGarage ? window.SGExtrasGarage.html(s) : ''), restore: () => (window.SGExtrasRestore ? window.SGExtrasRestore.html(s) : ''), carcheck: () => (window.SGExtrasCarCheck ? window.SGExtrasCarCheck.html(s) : ''), clock: () => clockHtml(s), tough: toughHtml, missables: () => missablesHtml(s), standouts: standoutsHtml, studio: studioHtml}[R.sub] || (() => '');
    return `<div class="rx"><div class="section-head"><h2>Extras</h2></div>
      <p class="detail">Extra tools in this unofficial version. Changes here join your other edits: press Save edits to this save, then send as usual.</p>
      <div class="row rx-subs" role="group" aria-label="Extras">${SUBS.map(([id, name, icon]) => `<button type="button" class="chip-btn" data-ra="sub" data-k="${id}" aria-pressed="${R.sub === id}">${ic(icon)}<span>${name}</span></button>`).join('')}</div>
      ${body()}</div>`;
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ra]');
    if (!b || !H()) return;
    const a = b.dataset.ra, k = b.dataset.k;
    if (a === 'sub') { R.sub = k; H().redraw(); return; }
    if (a === 'ms-sales') { msDraft().yardSales = true; changed('Yard sales set to reopen.'); return; }
    if (a === 'ms-sales-off') { msDraft().yardSales = false; msClean(); H().redraw(); return; }
    if (a === 'ms-prize') { const m = msDraft(); m.prizes = [...new Set([...(m.prizes || []), k])]; changed('Prize added.'); return; }
    if (a === 'ms-prize-off') { const m = msDraft(); m.prizes = (m.prizes || []).filter(x => x !== k); msClean(); H().redraw(); return; }
    if (a === 'ms-wd') { const d = draft(); d.items ||= {}; for (const [w, id] of MS_ITEMS[k] || []) d.items[H().wdKey(w, id)] = {owner: w, item: id}; changed('Pieces added to the wardrobe.'); return; }
    if (a === 'ms-go') { msGo(k); return; }
    if (a === 'ar-on' || a === 'ar-off') { if (a === 'ar-on' && !R.arOk) return; const g = H().gaDraft(R.file); const m = (g.mm[k] ||= {});
      if (a === 'ar-on') { const v = (H().S.garage[R.file]?.vehicles || []).find(x => x.key === k), has = armorHas(v), w = armorWords().filter(x => !has.includes(x));
        if (!w.length) { if (!Object.keys(m).length) delete g.mm[k]; H().toast('That car already has these parts.'); H().redraw(); return; } m[ARMOR_KEY] = {put: w}; } else { delete m[ARMOR_KEY]; if (!Object.keys(m).length) delete g.mm[k]; }
      changed(a === 'ar-on' ? 'Bulletproof parts added.' : 'Bulletproof parts taken off.'); return; }
    if (a === 'tn-spec') { if (!R.tnOk) return;
      const d = draft(), v = (H().S.garage[R.file]?.vehicles || []).find(x => x.key === k), to = b.dataset.v;
      const sp = ((d.extras ||= {}).spec ||= {experimental: true, cars: {}});
      if (to !== 'own') return; sp.cars[k] = '';
      if (!Object.keys(sp.cars).length) delete d.extras.spec;
      changed(to === 'on' ? 'Spec test added. Also add the tint, then send.' : to === 'own' ? 'Its own list will be put back.' : 'Spec test taken off.'); return; }
    if (a === 'cp-on' || a === 'cp-off') { if (a === 'cp-on' && !R.cpOk) return; const g = H().gaDraft(R.file); const m = (g.mm[k] ||= {});
      if (a === 'cp-on') { const v = (H().S.garage[R.file]?.vehicles || []).find(x => x.key === k), has = copHas(v);
        const keepSound = has.filter(x => COP_SOUND_W.has(x)), put = [...(R.cb ? [R.cb] : []), R.cs, ...(keepSound.length ? keepSound : ['e98f6ca0']), 'bae6a806'];
        if (has.length === put.length && put.every(x => has.includes(x))) { if (!Object.keys(m).length) delete g.mm[k]; H().toast('That car already has this kit.'); H().redraw(); return; }
        m[COP_KEY] = {put: put.filter(x => !has.includes(x)), drop: has.filter(x => !put.includes(x))}; } else { delete m[COP_KEY]; if (!Object.keys(m).length) delete g.mm[k]; }
      changed(a === 'cp-on' ? 'Police kit added.' : 'Police kit taken off.'); return; }
    if (a === 'hc-on' || a === 'hc-off') { if (a === 'hc-on' && !R.hcOk) return; const g = H().gaDraft(R.file); const m = (g.mm[k] ||= {});
      if (a === 'hc-on') { const v = (H().S.garage[R.file]?.vehicles || []).find(x => x.key === k), has = hitchHas(v);
        if (has.length === 1 && has[0] === R.hw) { if (!Object.keys(m).length) delete g.mm[k]; H().toast('That car already has this hitch.'); H().redraw(); return; }
        m[HITCH_KEY] = {put: has.includes(R.hw) ? [] : [R.hw], drop: has.filter(x => x !== R.hw)}; } else { delete m[HITCH_KEY]; if (!Object.keys(m).length) delete g.mm[k]; }
      changed(a === 'hc-on' ? 'Tow hitch added.' : 'Tow hitch taken off.'); return; }
    if (a === 'en-on' || a === 'en-off') { if (a === 'en-on' && !R.enOk) return; const g = H().gaDraft(R.file); const m = (g.mm[k] ||= {});
      if (a === 'en-on') { const v = (H().S.garage[R.file]?.vehicles || []).find(x => x.key === k), sp = enSpec(v, EN_TESTS[R.ew][1]);
        if (!sp) { if (!Object.keys(m).length) delete g.mm[k]; H().toast('That car already has this engine.'); H().redraw(); return; }
        m[EN_KEY] = sp; } else { delete m[EN_KEY]; if (!Object.keys(m).length) delete g.mm[k]; }
      changed(a === 'en-on' ? 'Engine swapped.' : 'Engine swap taken off.'); return; }
    if (a === 'ln-on' || a === 'ln-off') { if (a === 'ln-on' && !R.lnOk) return; const g = H().gaDraft(R.file); const m = (g.mm[k] ||= {});
      if (a === 'ln-on') { const v = (H().S.garage[R.file]?.vehicles || []).find(x => x.key === k), all = lensHas(v), ti = TINT_W.indexOf(R.lw);
        // the indicator word for the colour; the tail light word too if asked, else the car's own tail tint stays
        const keepTail = R.lnBoth ? [] : all.filter(x => TINT_W.includes(x)), put = [IND_W[ti], ...(R.lnBoth ? [R.lw] : keepTail)];
        if (all.length === put.length && put.every(x => all.includes(x))) { if (!Object.keys(m).length) delete g.mm[k]; H().toast('That car already has this tint.'); H().redraw(); return; }
        m[LENS_KEY] = {put: put.filter(x => !all.includes(x)), drop: all.filter(x => !put.includes(x))}; } else { delete m[LENS_KEY]; if (!Object.keys(m).length) delete g.mm[k]; }
      changed(a === 'ln-on' ? 'Inner lens tint added.' : 'Inner lens tint taken off.'); return; }
    if (a === 'tn-on' || a === 'tn-off') { if (a === 'tn-on' && !R.tnOk) return; const g = H().gaDraft(R.file); const m = (g.mm[k] ||= {});
      if (a === 'tn-on') { const v = (H().S.garage[R.file]?.vehicles || []).find(x => x.key === k), has = tintHas(v);
        const w = wordFor(v, R.tw), ti = TINT_W.indexOf(R.tw), put = noSlot(v) ? [w, IND_F[ti], R.tw, FRONT_W[ti]] : [w];
        const all = [...has, ...frontHas(v)];
        if (all.length === put.length && put.every(x => all.includes(x))) { if (!Object.keys(m).length) delete g.mm[k]; H().toast('That pickup already has this tint.'); H().redraw(); return; }
        m[TINT_KEY] = {put: put.filter(x => !all.includes(x)), drop: all.filter(x => !put.includes(x))}; } else { delete m[TINT_KEY]; if (!Object.keys(m).length) delete g.mm[k]; }
      changed(a === 'tn-on' ? 'Tail light tint added.' : 'Tail light tint taken off.'); return; }
    if (a === 'gs') { const s = H().slotOf(R.file); if (R.gsOk && s && !H().isAuto(s)) gsPut(b.dataset.slot); return; }
    if (a === 'gs-add') { const s = H().slotOf(R.file); if (R.gsOk && s && !H().isAuto(s)) gsPut(b.dataset.slot, null, b.dataset.m); return; }
    if (a === 'gs-open') { const key = R.gw + ':' + b.dataset.slot; R.gsOpen = R.gsOpen === key ? '' : key; H().redraw(); return; }
    if (a === 'gs-who') { R.gw = k; R.gsrc = ''; R.gsOpen = ''; H().redraw(); return; }
    if (a === 'gs-copy') { const G = R.data.gs; if (!G || !G.who) return;
      const t = JSON.stringify({save: (H().slotOf(R.file) || {}).subtitle, at: new Date().toISOString(), outfits: Object.fromEntries(Object.entries(G.who).map(([w, c]) => [w, {worn: c.worn, vest: c.vest, saved: c.saved.map(x => ({slot: x.slot, name: x.name, kits: x.kits.map(k => k.id + (k.n ? ' ' + k.n : ''))})), game: c.game.map(x => ({slot: x.slot, n: x.number, kind: x.kind, kits: x.kits.map(k => k.id + (k.n ? ' ' + k.n : ''))}))}]))}, null, 1);
      const done = m => { R.gsMsg = m; H().redraw(); };
      const old = () => { let ok = false; const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
        document.body.appendChild(ta); try { ta.focus(); ta.select(); ta.setSelectionRange(0, t.length); ok = document.execCommand('copy'); } catch {} ta.remove();
        if (ok) return done('Copied.');
        try { const u = URL.createObjectURL(new Blob([t], {type: 'text/plain'})); const l = document.createElement('a'); l.href = u; l.download = 'game-outfits.txt'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); done('Saved as a file: game-outfits.txt'); } catch { done('Couldn’t copy here.'); } };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(() => done('Copied.'), old); else old();
      return; }
    if (a === 'gs-undo') { const mine = (store(UNDO)[R.file] || {}); if (R.gsOk && mine[k]) { R.gw = k.split(':')[0]; gsPut(k.split(':')[1], mine[k]); } return; }
    if (a === 'cd-fam' || a === 'cd-place') {
      if (!R.cdOk) return;
      const d = draft(), c = ((d.extras ||= {}).cooldowns ||= {experimental: true});
      if (a === 'cd-fam') { c.families = ((R.data.cd || {}).families || []).filter(x => !x.upstream && (x.never || (R.cdTimed && x.timed))).map(x => x.id); if (R.cdTimed) c.timed = true; } else c.groups = 'all';
      changed(a === 'cd-fam' ? 'Encounters set to re-arm.' : 'Place waits set to end.'); return;
    }
    if (a.startsWith('so-')) {
      const [, kind, off] = a.split('-'), key = {hide: 'hideout', park: 'justParked', own: 'owned'}[kind], v = kind === 'hide' ? JSON.parse(k) : k;
      if (!key || (!off && !R.soOk)) return;
      const so = soDraft(), same = x => JSON.stringify(x) === JSON.stringify(v);
      so[key] = (so[key] || []).filter(x => !same(x));
      if (!off) so[key].push(v);
      if (!soCount(so)) delete draft().extras.standouts;
      if (off) { H().redraw(); return; }
      changed(kind === 'hide' ? 'Hideout car set to come back.' : kind === 'park' ? 'Set to just parked.' : 'Set to owned again.'); return;
    }
    if (a === 'cd-one') { if (R.cdOk) famToggle(k); return; }
    if (a === 'cd-copy') { famCopy(); return; }
    if (a === 'cd-sg') { H().go('completion'); return; }
    if (a === 'cd-undo') { const d = draft(); if (d.extras) delete d.extras.cooldowns; H().redraw(); return; }
    if (a === 'fix') { const x = (R.scan || [])[+b.dataset.i]; if (x) { fix(x); changed('Fix added.'); } return; }
    if (a === 'fixall') { for (const x of R.scan || []) if (x.money || x.world) fix(x); changed('Every fix added.'); return; }
    if (a === 'forget') { const all = store(LOG); delete all[R.file]; store(LOG, all); H().redraw(); return; }
    if (a === 'cmp') { R.cmpMsg = 'Comparing the two saves…'; R.cmp = null; H().redraw();
      get(`/api/extras/read?what=compare&file=${encodeURIComponent(R.cmpA)}&other=${encodeURIComponent(R.cmpB)}`).then(v => { R.cmp = v; R.cmpMsg = ''; H().redraw(); }, e2 => { R.cmp = {problem: e2.message}; R.cmpMsg = ''; H().redraw(); }); return; }
    if (a === 'cmp-file') { const sl = f2 => (H().slotOf(f2) || {}).subtitle || f2, t = JSON.stringify({before: sl(R.cmpA), after: sl(R.cmpB), at: new Date().toISOString(), ...R.cmp});
      const u = URL.createObjectURL(new Blob([t], {type: 'application/json'})), l = document.createElement('a'); l.href = u; l.download = 'vice-versa-compare.json'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); return; }
    if (a === 'vault') { get('/api/extras/vault').then(v => { R.vault = v; H().redraw(); }, e2 => { R.vault = {error: e2.message}; H().redraw(); }); return; }
    if (a === 'vpick') { R.vPick = R.vPick.includes(k) ? R.vPick.filter(x => x !== k) : [...R.vPick, k].slice(-2); R.recap = null; H().redraw(); return; }
    if (a === 'recap') { recap(); return; }
    if (a === 'on-set' || a === 'on-undo') {
      const d = draft(); d.extras ||= {};
      if (a === 'on-undo') delete d.extras.clock; else d.extras.clock = {experimental: true, cheatStates: {[PAUSE_ID]: +k, [FLAG_ID]: 2}};
      if (a === 'on-undo') { H().redraw(); return; }
      changed('Cheat test added.'); return; }
    if (a === 'deep') { R.deepMsg = 'Reading the whole save…'; H().redraw(); get('/api/extras/read?what=deep&file=' + f()).then(v => { R.deep = v; R.deepMsg = ''; H().redraw(); }, e2 => { R.deep = {problem: e2.message}; R.deepMsg = ''; H().redraw(); }); return; }
    if (a === 'deep-file' || a === 'deep-copy') {
      const t = JSON.stringify({save: (H().slotOf(R.file) || {}).subtitle, at: new Date().toISOString(), ...R.deep});
      if (a === 'deep-file') { const u = URL.createObjectURL(new Blob([t], {type: 'application/json'})), l = document.createElement('a'); l.href = u; l.download = 'vice-versa-deep-scan.json'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); R.deepMsg = 'Saved as vice-versa-deep-scan.json in your Downloads.'; H().redraw(); return; }
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { R.deepMsg = 'Copied.'; H().redraw(); }, () => { R.deepMsg = 'Couldn’t copy here. Use Save the report as a file.'; H().redraw(); });
      return; }
    if (a === 'clock') { get('/api/extras/read?what=clock&file=' + f()).then(v => { R.clock = v; R.clockMsg = ''; H().redraw(); }, e2 => { R.clock = {problem: e2.message}; H().redraw(); }); return; }
    if (a === 'clock-copy') {
      const t = JSON.stringify({save: (H().slotOf(R.file) || {}).subtitle, at: new Date().toISOString(), ...R.clock}, null, 1);
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { R.clockMsg = 'Copied.'; H().redraw(); },
        () => { R.clockMsg = 'Couldn’t copy here. Open the lists above and select the text instead.'; H().redraw(); });
      return; }
    if (a === 'ck-rate' || a === 'ck-flip' || a === 'ck-off') {
      const c = ((R.clock || {}).candidates || [])[+b.dataset.i]; if (!c) return;
      if (a === 'ck-off') { delete clockRaw()[H().rawKey(c.section, c.path)]; H().redraw(); return; }
      if (a === 'ck-flip') clockPut(c, c.raw !== 'true', 'Clock lab: ' + c.label);
      else clockPut(c, Math.round(parseFloat(c.raw) * +k), 'Clock lab: clock speed');
      changed('Clock test added.'); return; }
    if (a === 'recipe') {
      const box = document.getElementById('rx-recipe'); R.recipe = box ? box.value : R.recipe;
      let list; try { list = JSON.parse(R.recipe); if (!Array.isArray(list) && list && Array.isArray(list.edits)) list = list.edits; } catch { list = null; }
      const ok = Array.isArray(list) && list.length && list.length <= 40 && list.every(x => x && /^[0-9a-f]{8}$/.test(x.section) && Array.isArray(x.path) && x.path.length && x.value != null && ['number', 'boolean'].includes(typeof x.newValue));
      if (!ok) { R.recipeMsg = 'That recipe can’t be read. Paste the whole block.'; H().redraw(); return; }
      for (const x of list) clockRaw()[H().rawKey(x.section, x.path)] = {section: x.section, path: x.path, value: String(x.value), newValue: x.newValue, label: x.label || 'Clock lab recipe'};
      R.recipeMsg = `${list.length} edit${list.length === 1 ? '' : 's'} added.`; changed('Recipe added.'); return; }
    if (a === 'tg-on' || a === 'tg-off') {
      const d = draft(); d.extras ||= {};
      const T = R.data.tough || {}, prev = d.extras.tough || {};
      const wear = ['lucia', 'jason'].filter(w => ((T.wear || {})[w] || {}).canWear && T.wear[w].state !== 'worn');
      const put = t => { if (Object.keys(t).length > 1) d.extras.tough = t; else delete d.extras.tough; };
      if (k === 'W') {                            // the vest toggle stays with whatever step is picked
        const t = {...prev, experimental: true};
        if (a === 'tg-off') delete t.wearVest; else if (wear.length) t.wearVest = wear;
        put(t); if (a === 'tg-off') { H().redraw(); return; } changed('Vest will be on when you load.'); return; }
      if (a === 'tg-off') { put(prev.wearVest ? {experimental: true, wearVest: prev.wearVest} : {}); H().redraw(); return; }
      const x = TOUGH_ALL.find(y => y.id === k); if (!x) return;
      const e = JSON.parse(JSON.stringify(x.e));
      if (e.vest) for (const w of Object.keys(e.vest)) if (!(((T.vest || {})[w] || {}).max > 0)) delete e.vest[w];
      if (e.outfitLock) e.outfitLock = e.outfitLock.filter(w => ((T.vest || {})[w] || {}).max > 0);
      const keepWear = 'ASK'.includes(x.id[0]) ? prev.wearVest || ('AK'.includes(x.id[0]) && wear.length ? wear : null) : null;   // the vest mark stays with armor steps only
      put({experimental: true, ...e, ...(keepWear ? {wearVest: keepWear} : {})});
      changed('Tough lab step ' + x.id + ' added.'); return; }
    if (a === 'tg-copy') {
      const t = JSON.stringify({save: (H().slotOf(R.file) || {}).subtitle, at: new Date().toISOString(), ...R.data.tough}, null, 1);
      const ok = () => { R.tMsg = 'Copied.'; H().redraw(); };
      const old = () => {   // a phone on http has no clipboard API: try the old copy, then hand the report over as a file
        let done = false; const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
        document.body.appendChild(ta); try { ta.focus(); ta.select(); ta.setSelectionRange(0, t.length); done = document.execCommand('copy'); } catch {} ta.remove();
        if (done) return ok();
        try { const u = URL.createObjectURL(new Blob([t], {type: 'text/plain'})); const l = document.createElement('a'); l.href = u; l.download = 'tough-report.txt'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
          R.tMsg = 'Couldn’t copy here, so the report was saved as the file tough-report.txt instead.'; } catch { R.tMsg = 'Couldn’t copy here.'; }
        H().redraw(); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t).then(ok, old); else old();
      return; }
    if (a === 'scout') { get('/api/extras/read?what=scout&file=' + f()).then(v => { R.scout = v; H().redraw(); }, e2 => { R.scout = {problem: e2.message}; H().redraw(); }); return; }
    if (a === 'scout-copy') {
      const t = JSON.stringify({save: (H().slotOf(R.file) || {}).subtitle, at: new Date().toISOString(), ...R.scout}, null, 1);
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { R.scoutMsg = 'Copied.'; H().redraw(); },
        () => { R.scoutMsg = 'Couldn’t copy here. Select the text above instead.'; H().redraw(); });
    }
  });
  document.addEventListener('input', e => { const t = e.target; if (H() && t.id === 'rx-recipe') R.recipe = t.value;
    if (H() && t.id === 'rx-cmp-q') { R.cmpQ = t.value; clearTimeout(R.cmpT); R.cmpT = setTimeout(() => { H().redraw(); const i = document.getElementById('rx-cmp-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); } });
  document.addEventListener('change', e => {
    const t = e.target; if (!H() || !t.id || !t.id.startsWith('rx-')) return;
    if (t.id === 'rx-gs-ok') R.gsOk = t.checked; else if (t.id === 'rx-gw') { R.gw = t.value; R.gsrc = ''; } else if (t.id === 'rx-gsrc') R.gsrc = t.value;
    else if (t.id === 'rx-ar-ok') R.arOk = t.checked;
    else if (t.id === 'rx-tn-ok') R.tnOk = t.checked; else if (t.id === 'rx-tn-w') R.tw = t.value;
    else if (t.id === 'rx-ln-ok') R.lnOk = t.checked; else if (t.id === 'rx-ln-w') R.lw = t.value; else if (t.id === 'rx-ln-both') R.lnBoth = t.checked;
    else if (t.id === 'rx-cp-ok') R.cpOk = t.checked; else if (t.id === 'rx-cp-b') R.cb = t.value; else if (t.id === 'rx-cp-s') R.cs = t.value; else if (t.id === 'rx-hc-ok') R.hcOk = t.checked; else if (t.id === 'rx-hc-w') R.hw = t.value; else if (t.id === 'rx-en-ok') R.enOk = t.checked; else if (t.id === 'rx-en-w') R.ew = Number(t.value);
    else if (t.id.startsWith('rx-arg-')) { const g = t.id.slice(7); R.arG = t.checked ? [...new Set([...(R.arG || []), g])] : (R.arG || []).filter(x => x !== g); }
    else if (t.id === 'rx-cmp-a' || t.id === 'rx-cmp-b') { R[t.id === 'rx-cmp-a' ? 'cmpA' : 'cmpB'] = t.value; R.cmp = null; }
    else if (t.id === 'rx-so-ok') R.soOk = t.checked;
    else if (t.id === 'rx-cd-ok') R.cdOk = t.checked; else if (t.id === 'rx-cd-timed') R.cdTimed = t.checked; else return;
    H().redraw();
  });
  // ---- NPC swap pictures (extras-tools/gen_npcpics.py): the main app draws a letter in each look's avatar (.pa-av);
  // where six.mics.dev (GTA VI Explorer) has a render of that look's model, the letter becomes that site's picture,
  // loaded from it when shown (none is bundled). Tap it to see it big.
  let NPC = null, NPCB = '';
  fetch('extras-npcpics.json').then(r => r.ok ? r.json() : null).then(j => { NPC = new Map(Object.entries((j && j.pics) || {})); NPCB = (j && j.base) || ''; paint(); }, () => { NPC = new Map(); });
  const npcSrc = hx => NPCB + NPC.get(hx);
  const joaat = t => { let h = 0; for (const ch of String(t).toLowerCase()) { h = (h + ch.charCodeAt(0)) >>> 0; h = (h + (h << 10)) >>> 0; h = (h ^ (h >>> 6)) >>> 0; }
    h = (h + (h << 3)) >>> 0; h = (h ^ (h >>> 11)) >>> 0; return (h + (h << 15)) >>> 0; };
  const mhex = m => (/^0x[0-9a-f]{1,8}$/i.test(m) ? parseInt(m, 16) >>> 0 : joaat(m)).toString(16).padStart(8, '0');
  function modelOf(id) {
    const h = H(); if (!h) return null;
    const P = h.S.items?.[h.S.slot]?.charLooks?.presets || {}, first = h.S.wd?.who === 'jason' ? ['jason', 'lucia'] : ['lucia', 'jason'];
    for (const w of first) { const p = (P[w] || []).find(x => x.id === id); if (p && p.model) return p; }
    return null;
  }
  function paint() {
    if (!NPC || !NPC.size) return;
    for (const el of document.querySelectorAll('.pa-av[data-pa-av]:not([data-rx])')) {
      el.dataset.rx = '1';
      const p = modelOf(el.dataset.paAv); if (!p) continue;
      const hx = mhex(p.model); if (!NPC.has(hx)) continue;
      el.classList.add('rx-npc');
      el.innerHTML = `<img src="${npcSrc(hx)}" alt="" loading="lazy" referrerpolicy="no-referrer" width="180" height="300">`;
      el.removeAttribute('aria-hidden');
      el.setAttribute('role', 'button'); el.tabIndex = 0;
      el.setAttribute('aria-label', 'See ' + p.name + ' bigger');
      el.dataset.rxBig = hx; el.dataset.rxName = p.name;
    }
  }
  new MutationObserver(() => paint()).observe(document.documentElement, {childList: true, subtree: true});
  function big(el) {
    const d = document.createElement('div');
    d.className = 'rx-big'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', el.dataset.rxName);
    d.innerHTML = `<figure><img src="${npcSrc(el.dataset.rxBig)}" alt="" referrerpolicy="no-referrer"><figcaption>${el.dataset.rxName.replace(/[<>&]/g, '')}<small>Picture from six.mics.dev. It shows the model, so hair can be missing. Tap to close.</small></figcaption></figure>`;
    d.addEventListener('click', () => d.remove());
    document.body.appendChild(d);
  }
  document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('.rx-npc'); if (el) { e.preventDefault(); e.stopPropagation(); big(el); } }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelector('.rx-big')?.remove();
    const el = e.target.closest && e.target.closest('.rx-npc'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); big(el); } });

  window.SGExtras = {panel, seed, list, count, ready() {}, SUBS, sub: k => { if (k) R.sub = k; return R.sub; }};
})();
