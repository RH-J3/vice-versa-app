// VICE VERSA: SHOP PARTS AT THE GAME'S MOUNTS. The game hangs some add-on parts (tow hooks and tow charms, gear knobs,
// spoilers, aerials, plaques) on empty nodes of the car body: mod_towingr_attach, mod_towingf_attach,
// mod_shifter_head_attach ... Save Garage's car files leave those nodes out, so such a part is drawn only on the cars it
// was exported on, and a pick of it on any other car showed nothing. ui/extras-mounts.json (extras-tools/gen_mounts.py,
// read off the game's car bodies that LeonidaPedia's downloads carry) has where each car's mounts are. With it:
//   - the Mod shop and the Car Editor Studio borrow the part from a car it is drawn on (app.js geRimDonor), and
//   - the 3D view gives this car its mount bones before it fits a borrowed part (viewer3d.js fitForeign), so the part
//     lands where the game puts it.
// Only the picture changes: the save gets the pick itself.
(() => {
  'use strict';
  // the slots whose parts hang on a mount, and the mounts a car must have for them (Save Garage's slot names)
  const SLOT_MOUNTS = {
    towing: ['mod_towingr_attach'], towing_front: ['mod_towingf_attach'],
    interior_shifter_head: ['mod_shifter_head_attach'], '3997fad5': ['mod_shifter_head_attach'],   // the 3D assets name no slot 3997fad5 (the shifter head)
    spoiler: ['mod_spoiler_attach'],
    aerials: ['mod_aerial_attach'], plaques: ['mod_plaque_attach'],
  };
  const M = {data: null, state: 'none', byGv: new WeakMap(), donors: new Map()};
  function load() {
    if (M.state !== 'none' || typeof fetch !== 'function') return;
    M.state = 'loading';
    fetch('extras-mounts.json').then(r => (r.ok ? r.json() : null)).then(j => {
      M.data = j && j.format === 'vice-versa-mounts/1' && j.cars && typeof j.cars === 'object' ? j : null;
      M.state = M.data ? 'ok' : 'bad';
    }).catch(() => { M.state = 'bad'; });
  }
  load();
  const has = (model, names) => !!(model && M.data?.cars[model] && names.every(n => M.data.cars[model][n]));
  // a garage entry's model name (garage3d.js readGarage keeps no model name: found by its key in the garage)
  function modelOf(gv, garage) {
    if (!gv || !M.data) return '';
    if (M.byGv.has(gv)) return M.byGv.get(gv);
    let model = '';
    for (const [h, d] of Object.entries(garage || {})) if (d === gv) { model = M.data.hash?.[h] || ''; break; }
    M.byGv.set(gv, model);
    return model;
  }
  // the garage key of a car that has a model of part in a mount slot and has the slot's mounts itself (so the part's
  // bones are named after them), for a car (gv) with the mounts but no model of its own; '' when none
  function donor(gv, slotName, part, hasModel, garage) {
    const need = SLOT_MOUNTS[slotName];
    if (!need || !M.data || !gv || hasModel(gv, part) || !has(modelOf(gv, garage), need)) return '';
    const key = slotName + ':' + part;
    if (!M.donors.has(key) || M.donors.get(key).of !== garage) {
      let pick = '';
      for (const h of Object.keys(garage || {}).sort()) {
        const d = garage[h];
        if (d !== gv && hasModel(d, part) && has(M.data.hash?.[h], need)) { pick = h; break; }
      }
      M.donors.set(key, {of: garage, h: pick});
    }
    return M.donors.get(key).h;
  }
  // gives a car in the 3D view the mount bones its model has and its files lack: each a copy of the chassis bone (so the
  // view's own Bone class), under the chassis, where the game has it. The car's model name is the chassis bone's parent's
  function bones(car) {
    if (!M.data || !car) return 0;
    let added = 0;
    for (const c of car.children || []) {
      if (c.userData?.sgForeign) continue;
      const chs = [];
      c.traverse(o => { if (o.isBone && o.name === 'chassis') chs.push(o); });
      for (const ch of chs) {
        const ms = M.data.cars[String(ch.parent?.name || '').toLowerCase()];
        if (!ms) continue;
        const there = new Set(ch.children.map(o => o.name));
        for (const [name, v] of Object.entries(ms)) {
          if (there.has(name) || !Array.isArray(v) || v.length !== 7 || !v.every(Number.isFinite)) continue;
          const b = ch.clone(false);
          b.name = name; b.userData = {vvMount: true};
          b.position.set(v[0], v[1], v[2]); b.quaternion.set(v[3], v[4], v[5], v[6]); b.scale.set(1, 1, 1);
          ch.add(b); added++;
        }
      }
    }
    if (added) car.updateMatrixWorld(true);
    return added;
  }
  globalThis.SGExtrasMounts = {donor, bones, has, model: modelOf, SLOT_MOUNTS, get ready() { return M.state === 'ok'; }};
})();
