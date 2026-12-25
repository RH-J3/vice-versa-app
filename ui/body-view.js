// Vice Versa - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): the body in 3D on the Body shape page. It stands on the small stage that the outfit wall and the
// tattoo page have (closet-stage.js), so whoever stands here is the one the Outfit editor shows: their own face, skin, hair
// and build, with the clothes laid over the shape the sliders give them. The page (app.js, b3dSync) says who, in which
// clothes, with which body and seen from where.
export const NAME = 'body-view';
// what the page's view buttons show (closet-stage.js frame)
const BODY = {on: 'body', fov: 26, el: 3}, WHOLE = {...BODY, fit: 2.12};
export const VIEWS = Object.freeze({
  front: {...WHOLE, az: 12}, left: {...WHOLE, az: 90}, back: {...WHOLE, az: 188},
  face: {on: 'head', fov: 20, fit: 0.56, az: 12, el: 2}, torso: {...BODY, fit: 1.15, up: 0.36, az: 12},
  legs: {...BODY, fit: 1.15, up: -0.4, az: 12}, feet: {...BODY, fit: 0.92, up: -0.6, az: 32, el: 12},
});

// box: the element it fills; host: the page's bridge (app.js nw3Host) with the person picked on the page; spare: see
// closet-stage.js; drawn: called after every picture that was drawn
export async function open(box, host, {who, spare, drawn}) {
  const {open: stage} = await import('./closet-stage.js' + new URL(import.meta.url).search);
  const s = await stage(box, host, {who, spare, drawn, idle: true}), {viewer} = s;
  let at = 'front';
  const look = (name = at, instant = false) => { at = VIEWS[name] ? name : 'front'; s.frame(VIEWS[at], {instant}); };
  s.lighting.backdrop('gradient');                             // (no room around: the page's own colours stand behind, extras-pages.css)
  look();
  return {
    look, spin: s.spin, turn: viewer.turn, zoom: viewer.zoom, three: viewer.three, dispose: s.dispose,
    body: b => viewer.tryBody(b),
    // who stands there and what they wear; false when they didn't come in time, or somebody else was asked for meanwhile
    async show(w, ids, signal) {
      if (!viewer.asNow(w)) box.classList.add('is-out');         // never one person on the way to another
      viewer.tryBody(null);
      await s.wear(w, ids);
      if (signal.aborted || !(await s.dressed(45000, signal))) return false;
      look(at, true);
      box.classList.remove('is-out');
      viewer.readyBody().catch(() => {});                        // the clothes are looked over before the first slider moves
      return true;
    },
  };
}
