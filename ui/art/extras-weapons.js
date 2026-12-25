// Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
// Pictures of the weapons that art/pictures.js has none of (golf clubs, tools, kitchen knives, the launcher, what isn't a
// weapon but is carried like one): our own drawings of their 3D models, made by extras-tools/gen_weapon_pics.js; the
// sources are in CREDITS.md. One is found by its number, by its name in the game's files where that is known, or by the
// name on the page (app.js weaponArt; of several with the same name, the last one here).
// The pictures are not covered by the GPL: they show GTA VI, (c) Rockstar Games. See art/CREDITS.md.
'use strict';
(() => {
  const W = window.SG_ART && window.SG_ART.weapons;
  if (!W) return;
  for (const [id, spec, name, file] of [
    ['2b14d923', '', 'Golf Club', 'golf-iron'], ['6d3c24f6', '', 'Golf Club', 'golf-wedge'], ['74fbf8d2', '', 'Golf Club', 'golf-mini-putter'], ['1d1eabbb', '', 'Golf Club', 'golf-putter'],
    ['0208ac5f', '', 'Golf Club', 'golf-driver'],
    ['98e79c22', '', 'Chef\'s Knife', 'chefs-knife'], ['1f1a340c', '', 'Fillet Knife', 'fillet-knife'], ['8a545ec9', '', 'Vegetable Knife', 'vegetable-knife'], ['d5b28de0', '', 'Cleaver', 'cleaver'],
    ['3bb4edf6', '', 'Claw Hammer', 'claw-hammer-wrapped'], ['573fe73a', '', 'Claw Hammer', 'claw-hammer'], ['92b24a47', '', 'Club Hammer', 'club-hammer'], ['72e7b75c', '', 'Mallet', 'mallet'],
    ['027df103', 'weaponspec_melee_sledgehammer_01a', 'Sledgehammer', 'sledgehammer'],
    ['2ada4ba0', '', 'Pipe Wrench', 'pipe-wrench-small'], ['dc972f17', '', 'Pipe Wrench', 'pipe-wrench'], ['c64cc482', '', 'Torque Wrench', 'torque-wrench'],
    ['535741a4', '', 'Wrench', 'wrench-small'], ['6531e559', '', 'Wrench', 'wrench'], ['2edafb4b', '', 'Pipe', 'pipe'], ['d39bacd9', 'weaponspec_melee_crowbar_01a', 'Crowbar', 'crowbar'],
    ['25dcbacc', 'weaponspec_melee_poolcue_default', 'Pool Cue', 'pool-cue'], ['304358ed', 'weaponspec_melee_baton_default', 'Baton', 'baton'], ['a856495a', 'weaponspec_melee_bat_metal', 'Aluminum Bat', 'aluminum-bat'],
    ['57df654f', 'weaponspec_melee_shovel_02a', 'Shovel', 'shovel-short'], ['cd41efd4', 'weaponspec_melee_spade_02a', 'Shovel', 'shovel-square'], ['fb1f3128', 'weaponspec_melee_shovel_01a', 'Shovel', 'shovel'],
    ['44b3e022', 'weaponspec_melee_spade_01a', 'Spade', 'spade'], ['82ace2d4', 'weaponspec_thrown_flashbang_default', 'Flash Grenade', 'flash-grenade'],
    ['1fef3cbd', 'weaponspec_launched_rpg_default', 'Hauners H-AT', 'hauners-h-at'], ['5ddf8e20', 'weaponspec_launched_rpg_homing', 'Hauners H-AT', 'hauners-h-at'],
    ['ccca787d', 'weaponspec_sports_fishingrod_default', 'Fishing Rod', 'fishing-rod'], ['a120af7b', 'weaponspec_tool_binoculars_hightech', 'Binoculars', 'binoculars'],
    ['eba4bbde', 'weaponspec_tool_flashlight_default', 'Flashlight', 'flashlight'],
  ]) {
    const picture = [name, `more/${file}.webp`, 192, 96];
    for (const key of [id, spec]) if (key && !W[key]) W[key] = picture;
  }
})();
