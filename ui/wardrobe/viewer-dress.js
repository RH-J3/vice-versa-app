// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// Vice Versa: Lucia and Jason are always shown dressed (private to viewer.js). An outfit may lack a top or trousers, hold
// a piece the 3D files have no model of, or be only fishnets. What is missing is filled in with something plain, for
// the picture only: it is never part of the outfit, the draft or the save. No DOM, no three.js here.
export const NAME = 'viewer-dress';
// top and legs: for nothing there at all; bra and briefs: under what is worn but doesn't cover (an open jacket, tights)
export const PLAIN = Object.freeze({
  lucia: Object.freeze({top: 'd2240e19', legs: 'f53b2587', bra: '4d6818a9', briefs: '50724f1e'}),
  jason: Object.freeze({top: '1a4cbff0', legs: '7f78bcdd', bra: '', briefs: '08006a1c'}),
});
// worn, but nothing that covers: pasties, G-strings, harnesses, fishnets, mesh and net pieces
const SHEER = new Set(['c0c41438', '7d769fff', 'de83cfed', '05839b0c', 'fea8ef09', 'bf973a9e', '5d61ba5b', '11a1bdcf', '18b3299a',
  '6acd0b77', '09633417', '18d0d2f2', 'e4b4eabb', '0fc8e536', '32682a74', '821f49e1', '93dded5e']);
const SHEER_NAME = /tights|gstring|pasties|stocking/;
// one-pieces the 3D list keeps with the trousers, and bustiers it keeps there or with the accessories
const WHOLE_NAME = /swimsuit|bodysuit|costume|onesie/;
const WHOLE = new Set(['1e886604', 'ad480381', 'ca1e3d2d', 'ad37e894']);
const CORSET = 'f272ee21';                       // the layer the corsets are on
const BUST_NAME = /corset|bustier/;

export const thin = ({id = '', name = ''} = {}) => SHEER.has(id) || SHEER_NAME.test(name);
// what one piece covers: {id, slot, name, layer} -> {top, legs}, each 2 (covered), 1 (worn there, but it doesn't cover) or 0
export function covers({id = '', slot = '', name = '', layer = ''} = {}) {
  const on = thin({id, name}) ? 1 : 2;
  if (BUST_NAME.test(name) || layer === CORSET) return {top: on, legs: slot === 'full' ? on : 0};
  if (slot === 'full' || (slot === 'bottom' && (WHOLE.has(id) || WHOLE_NAME.test(name)))) return {top: on, legs: on};
  if (slot === 'top') return {top: on, legs: 0};
  if (slot === 'outer') return {top: 1, legs: 0};      // it may hang open
  if (slot === 'bottom') return {top: 0, legs: on};
  return {top: 0, legs: 0};
}
export function covered(who, pieces) {
  let top = 0, legs = 0;
  for (const p of pieces) { const c = covers(p); top = Math.max(top, c.top); legs = Math.max(legs, c.legs); }
  // Jason's bare chest is one of the game's own looks
  return {top: who === 'jason' ? 2 : top, legs, all: (who === 'jason' || top === 2) && legs === 2};
}
// the ids to add to these pieces so that nobody is bare; [] when they cover by themselves
export function fills(who, pieces) {
  const P = PLAIN[who];
  if (!P) return [];
  const c = covered(who, pieces), out = [];
  if (c.top < 2) out.push(c.top || !P.top ? P.bra : P.top);
  if (c.legs < 2) out.push(c.legs ? P.briefs : P.legs);
  return out.filter(id => id && !pieces.some(p => p.id === id));
}
