// Vice Versa - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): the hair of a file made ready for a head: cut, laid on it, styled, and counted into the numbers the
// graphics card draws (viewer-recut.js, viewer-fit.js, viewer-style.js, viewer-hair.js). It is the longest work when somebody else is
// put on the stage, so it is done beside the page (off-page.js), or on it where a browser can't. pack() and unpack() carry
// a head and a file's strands over there as plain arrays. No DOM, nothing of the view.
export const NAME = 'viewer-groom';

// the heads hair is laid on, each looked at once: its ears, its shape (with and without them) and its skin.
// head: {root, eye, inside(mesh)}: eye: where the left one is; inside: how far inside the hairline each corner of a mesh is
export function createHeads({THREE, Ft, isSkin}, yieldFn = async () => {}) {
  const heads = new WeakMap();
  const of = head => {
    let s = heads.get(head.root);
    if (!s) heads.set(head.root, s = {...head, shapes: {}, bare: null, ears: Ft.findEars(THREE, head.root, isSkin, {yieldFn}).catch(() => null)});
    return s;
  };
  const shape = (s, flat) => s.shapes[flat.join('')] ||= s.ears.then(ears => Ft.headShape(THREE, s.root, isSkin, {...(ears && flat.some(Boolean) ? {ears, flat} : {}), yieldFn})).catch(() => null);
  const skin = s => s.bare ||= Ft.skinOf(THREE, s.root, isSkin, {inside: s.inside});
  return {of, shape, skin, has: root => heads.has(root)};
}

// root: a file with strands. onto: {from, to}: made on another's face; on: the head it goes on, null when it stays where it is (then
// own: the character's own head, for a style that is worn). full, wild, turn: as in viewer.js template(); cut: the number of
// the style's model; left: shaved to this (metres); drop: how far the lids are let down. draw: viewer-hair.js countAll. Answers {lines, count, ears}
export async function groom({THREE, Ft, H, Hs, Br, Rc}, heads, root, {onto = null, on = null, own = null, person = false, full = false, wild = false, turn = '', cut = '', named = '', worn = false, left = 0, drop = 0, draw = {}} = {}, yieldFn = async () => {}) {
  const how = turn && person ? Rc.recipeOf(turn) : null, out = {ears: null};
  let head = null;                                              // (longer hair is worn by them as by the character)
  if (person) {
    if (how) await Rc.recut(THREE, root, how.long, {index: H.lineIndex, kind: H.slotOf, write: Ft.write, yieldFn});
    const r = await Ft.moveOnto(THREE, root, onto, on && heads.skin(heads.of(on)), H.lineIndex, H.slotOf, yieldFn, {full, loose: true});
    if (r.loose) head = on;
  }
  if (left) Hs.shave(THREE, H.linesOf(root).filter(o => H.slotOf(o) === 'hair'), H.lineIndex, left);
  // hair is laid on the head it is worn on, as it is worn and not as the file hangs it (viewer-style.js)
  const fit = async (tree, lines) => {
    const s = head ? heads.of(head) : own && heads.of(own);
    if (!lines.length || !s) return;
    const key = cut || (head ? '' : named), few = wild ? 90 : 26, look = how?.look;
    const ears = await s.ears, flat = ears ? Ft.overEars(THREE, lines, ears, H.lineIndex) : [0, 0], shape = await heads.shape(s, flat);
    out.ears = flat;
    if (!shape) return;
    const {eye} = s, skin = !head && Ft.FULL.has(key) ? heads.skin(s) : null;
    await Ft.settleLines(THREE, tree, lines, shape, H.lineIndex, yieldFn, {skin, ...(eye ? {long: look ? look.wave[1] / 7 : Hs.pieceOf(key), most: 7,
      wear: (groups, h) => Hs.styled(groups, h, {eye, key, few: head ? few : 0, yieldFn, ...(look ? {look: {...Hs.STYLE, ...Hs.WORN[key], ...look}} : {})})} : {})});
  };
  out.lines = H.linesOf(root);
  out.count = await H.countAll(THREE, root, out.lines, {...draw, yieldFn, lash: (o, index) => Br.shapeLashes(THREE, o, index, {drop}), fit: (worn || head) && fit});
  return out;
}

// ---- over to the other side and back
// an attribute as plain numbers; one that shares its buffer with others gets its own
const plain = a => {
  if (!a) return null;
  if (!a.isInterleavedBufferAttribute) return {array: a.array, size: a.itemSize, unit: !!a.normalized};
  const n = a.itemSize, array = new Float32Array(a.count * n);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) array[i * n + k] = a.getComponent(i, k);
  return {array, size: n, unit: false};
};
const attribute = (THREE, a) => new THREE.BufferAttribute(a.array, a.size, a.unit);
// what JSON can say of it (the files' own notes, and ours)
const notes = x => { const out = {}; for (const [k, v] of Object.entries(x || {})) if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out[k] = v; return out; };

// the strands under root
export function packLines(THREE, root, lines) {
  root.updateMatrixWorld(true);
  return lines.map(o => {
    const g = o.geometry, attributes = {};
    for (const k of ['position', 'color']) if (g.getAttribute(k)) attributes[k] = plain(g.getAttribute(k));
    return {name: o.name, pairs: !!o.isLineSegments, notes: notes(o.userData), attributes, index: g.index ? g.index.array : null, up: o.parent.matrixWorld.toArray(),
      at: [o.position.toArray(), o.quaternion.toArray(), o.scale.toArray()]};
  });
}
export function unpackLines(THREE, list) {
  const root = new THREE.Group();
  for (const x of list) {
    const g = new THREE.BufferGeometry(), up = new THREE.Group();
    for (const [k, a] of Object.entries(x.attributes)) g.setAttribute(k, attribute(THREE, a));
    if (x.index) g.setIndex(new THREE.BufferAttribute(x.index, 1));
    const o = new (x.pairs ? THREE.LineSegments : THREE.Line)(g);
    o.name = x.name; o.userData = x.notes;
    o.position.fromArray(x.at[0]); o.quaternion.fromArray(x.at[1]); o.scale.fromArray(x.at[2]);
    up.matrixAutoUpdate = false; up.matrix.fromArray(x.up);
    up.add(o); root.add(up);
  }
  root.updateMatrixWorld(true);
  return root;
}
// the skin of a head: {root, eye, inside}, as createHeads has it
export function packHead(THREE, {root, eye, inside}, isSkin) {
  root.updateMatrixWorld(true);
  const list = [];
  root.traverse(o => {
    const m = [].concat(o.material)[0], g = o.geometry;
    if (!o.isMesh || !isSkin(m) || !g?.getAttribute('position')) return;
    const say = inside?.(o), n = g.getAttribute('position').count, was = g.userData.sgWas;
    list.push({skinned: !!o.isSkinnedMesh, material: {name: m.name, notes: notes(m.userData)}, position: plain(g.getAttribute('position')), was: was && was !== g.getAttribute('position') ? plain(was) : null, normal: plain(g.getAttribute('normal')),
      index: g.index?.array || null, bind: o.bindMatrix?.toArray() || null, world: o.matrixWorld.toArray(), inside: say ? Float32Array.from({length: n}, (_, i) => say(i)) : null});
  });
  return {list, eye, world: root.matrixWorld.toArray()};
}
export function unpackHead(THREE, {list, eye, world}) {
  const root = new THREE.Group(), said = new Map(), fixed = (o, m) => { o.matrixAutoUpdate = false; o.matrix.copy(m); };
  fixed(root, new THREE.Matrix4().fromArray(world));
  const back = root.matrix.clone().invert();
  for (const x of list) {
    const g = new THREE.BufferGeometry(), m = new THREE.MeshBasicMaterial();
    g.setAttribute('position', attribute(THREE, x.position));
    if (x.was) g.userData.sgWas = attribute(THREE, x.was);
    if (x.normal) g.setAttribute('normal', attribute(THREE, x.normal));
    if (x.index) g.setIndex(new THREE.BufferAttribute(x.index, 1));
    m.name = x.material.name; m.userData = x.material.notes;
    const o = new (x.skinned ? THREE.SkinnedMesh : THREE.Mesh)(g, m);
    if (x.bind) { o.bindMatrix.fromArray(x.bind); o.bindMatrixInverse.copy(o.bindMatrix).invert(); }
    fixed(o, new THREE.Matrix4().multiplyMatrices(back, new THREE.Matrix4().fromArray(x.world)));
    if (x.inside) said.set(o, i => x.inside[i]);
    root.add(o);
  }
  root.updateMatrixWorld(true);
  return {root, eye, inside: o => said.get(o) || null};
}
// what groom() counted, as plain arrays, and into what viewer-hair.js drawAll takes. go: the buffers that can be handed over
export function packCount({count, lines, ears}, go = []) {
  const all = count.all.map((s, i) => {
    if (!s) return null;
    for (const a of [s.P, s.C, s.W, s.R, s.O, s.cum, s.roots, s.over?.points]) if (a) go.push(a.buffer);
    const p = plain(s.line.getAttribute('position')), {sphere, line, at, ...rest} = s;
    return {...rest, sphere: [...sphere.center.toArray(), sphere.radius], line: {position: p, index: line.index?.array || null}, pairs: !!lines[i].isLineSegments};
  });
  return {all, fileSegs: count.fileSegs, style: count.style, ears};
}
export function unpackCount(THREE, {all, fileSegs, style}, lines) {
  return {fileSegs, style, all: all.map((s, i) => {
    if (!s) return null;
    const g = new THREE.BufferGeometry(), o = lines[i], [x, y, z, r] = s.sphere;
    g.setAttribute('position', attribute(THREE, s.line.position));
    if (s.line.index) g.setIndex(new THREE.BufferAttribute(s.line.index, 1));
    return {...s, U: {...o.userData, ...s.U}, line: g, sphere: new THREE.Sphere(new THREE.Vector3(x, y, z), r), at: {position: o.position, quaternion: o.quaternion, scale: o.scale}};
  })};
}
