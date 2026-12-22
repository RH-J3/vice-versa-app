// EXTRAS (Vice Versa only): THE SIZE SLIDERS MOVE THE CAR WHILE THEY ARE DRAGGED. A pick in the editor rebuilds the whole car there and the
// showroom takes it again: seconds. So while a slider of the Edit panel is dragged, the showroom's own copy of the car
// is moved here at once (the wheels out or in, tilted, wider, bigger rims, the body up or down), and only the pick on
// letting go goes to the editor, whose car then replaces this one. Close to what the editor draws, not the same: the
// tyre's inner edge doesn't follow a bigger rim here, and a front or rear ride height tilts the body as a whole.
// The pieces were marked when the car was taken (studio-direct.js take: snWheel, snRim, snTyre; snHubs on the model)
// ?preview=0: off (the car changes once the editor has built it)
import * as THREE from 'three/webgpu';

let cur = null;            // {root, base: Map(mesh -> its own matrix)}
const M = () => new THREE.Matrix4();
const T = (x, y, z) => M().makeTranslation(x, y, z);

// what a slider is about, from its name: the kind of change, the axle, and the unit its steps are written in
export function kindOf(name) {
  const n = String(name || '').toLowerCase();
  const axle = /\bfront\b/.test(n) ? 'f' : /\brear\b/.test(n) ? 'r' : '';
  const prop = /camber/.test(n) ? 'camber' : /offset/.test(n) ? 'rimOffset' : /spac/.test(n) ? 'spacing' : /rim (size|scale)|^rims? size/.test(n) ? 'rim'
    : /tyre width|tire width|^width/.test(n) ? 'width' : /tyre (size|radius)|tire (size|radius)/.test(n) ? 'radius'
    : /ride height|suspension|lower|raise/.test(n) ? 'ride' : '';
  return prop ? {prop, axle} : null;
}

function start(root) {
  if (cur?.root === root) return cur;
  end();
  const base = new Map();
  root.traverse(o => { if (o.isMesh) base.set(o, o.matrix.clone()); });
  cur = {root, base};
  return cur;
}
// the car as it was taken (before a slider was dragged); also when another car comes in
export function end() {
  if (!cur) return;
  for (const [o, m] of cur.base) { o.matrix.copy(m); o.matrixWorldNeedsUpdate = true; }
  cur.root.updateMatrixWorld(true);
  cur = null;
}

// q: {prop, axle, d}: d the change from what the car has now, in metres, radians, or for rim a ratio (new / now)
export function preview(root, q) {
  if (!root || !q?.prop || !Number.isFinite(q.d)) return false;
  let model = null;
  root.traverse(o => { if (!model && o.isMesh && o.userData.snWheel && o.parent?.userData?.snHubs) model = o.parent; });
  if (!model) return false;
  const c = start(root), hubs = model.userData.snHubs;
  for (const [o, m] of c.base) o.matrix.copy(m);
  const zs = Object.entries(hubs).map(([k, p]) => ({k, z: p[2]}));
  const front = k => k[1] === 'f', on = k => !q.axle || (q.axle === 'f') === front(k);
  // which way the car's front is, along z: the front hubs' side
  const zf = avg(zs.filter(x => front(x.k)).map(x => x.z)), zr = avg(zs.filter(x => !front(x.k)).map(x => x.z));
  const meshes = [...c.base.keys()].filter(o => o.parent === model);
  const tyreBox = k => { const b = new THREE.Box3(), t = new THREE.Box3(); for (const o of meshes) if (o.userData.snWheel === k && o.userData.snTyre) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.union(t.copy(o.geometry.boundingBox).applyMatrix4(o.matrix)); } return b; };
  let lift = 0;
  if (q.prop === 'ride') {
    // the body (everything but the wheels) up or down; one axle only: tilted about the other axle
    let m;
    if (!q.axle || !Number.isFinite(zf) || !Number.isFinite(zr) || Math.abs(zf - zr) < 0.1) m = T(0, q.d, 0);
    else { const zT = q.axle === 'f' ? zf : zr, zO = q.axle === 'f' ? zr : zf, k = q.d / (zT - zO); m = M().set(1, 0, 0, 0, 0, 1, k, -k * zO, 0, 0, 1, 0, 0, 0, 0, 1); }
    for (const o of meshes) if (!o.userData.snWheel) o.matrix.premultiply(m);
  } else {
    for (const [k, p] of Object.entries(hubs)) {
      if (!on(k)) continue;
      const side = Math.abs(p[0]) < 0.02 ? 0 : Math.sign(p[0]);
      const mine = meshes.filter(o => o.userData.snWheel === k);
      const about = x => T(p[0], p[1], p[2]).multiply(x).multiply(T(-p[0], -p[1], -p[2]));
      let m = null, only = null;
      if (q.prop === 'spacing') m = T(side * q.d, 0, 0);
      else if (q.prop === 'rimOffset') { m = T(side * q.d, 0, 0); only = o => o.userData.snRim; }
      else if (q.prop === 'camber') m = about(M().makeRotationZ(side * q.d));
      else if (q.prop === 'rim') { m = about(M().makeScale(1, q.d, q.d)); only = o => o.userData.snRim; }
      else if (q.prop === 'width' || q.prop === 'radius') {
        const b = tyreBox(k);
        if (b.isEmpty()) continue;
        const s = b.getSize(new THREE.Vector3());
        if (q.prop === 'width') m = about(M().makeScale(Math.max(0.2, (s.x + q.d) / s.x), 1, 1));
        else { const r0 = Math.max(s.y, s.z) / 2, f = Math.max(0.2, (r0 + q.d) / r0); m = about(M().makeScale(1, f, f)); lift = Math.max(lift, q.d); }
      }
      if (m) for (const o of mine) if (!only || only(o)) o.matrix.premultiply(m);
    }
  }
  // bigger tyres stand the car up by as much (the ground stays where it is)
  if (lift) for (const o of meshes) o.matrix.premultiply(T(0, lift, 0));
  for (const o of c.base.keys()) o.matrixWorldNeedsUpdate = true;
  root.updateMatrixWorld(true);
  return true;
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
