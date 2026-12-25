// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): Vice Studio takes the model straight from the editor.
// The editor's 3D view (ui/viewer3d.js, in the Vice Versa tab that opened this page) already holds the car or the
// character in memory: every mesh, its colours, its pictures. This file reads that and builds the same thing for this
// page's renderer. Nothing is written to a file and read back (that was the slow part: every picture was packed into a
// PNG and unpacked again), the vertex lists and pictures are used as they are, and what was taken before is kept, so
// after a pick in the Edit panel only what changed is made anew.
// The two pages run different versions of three.js, so nothing of the editor's is put into this page's scene: each
// mesh, material and texture is made here, from the plain numbers and pictures of the editor's.
import * as THREE from 'three/webgpu';
import {gone, pixelsOf} from './studio-pictures.js';

const QS = new URLSearchParams(location.search || (() => { try { return window.parent !== window ? window.parent.location.search : ''; } catch { return ''; } })());
const ARRAYS = {Float32Array, Float64Array, Uint8Array, Uint8ClampedArray, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array};
const kindOf = a => Object.prototype.toString.call(a).slice(8, -1);
// the same numbers as an array of this page's own kind (the other tab's arrays are not "instanceof" this tab's)
function mine(a, copy) {
  const T = ARRAYS[kindOf(a)];
  if (!T) throw new Error('a vertex list of an unknown kind (' + kindOf(a) + ')');
  const v = new T(a.buffer, a.byteOffset, a.length);
  return copy ? v.slice() : v;
}

const KEEP = ['position', 'normal', 'tangent', 'uv', 'uv1', 'uv2', 'color'];
// THE GAME'S LOOK OF A CAR. The editor draws a high-quality car the way the save describes it with numbers it keeps
// on every vertex (viewer3d.js mmApplyLook): the finish of its zone (roughness, metalness, a carbon weave), whether
// the livery's picture lies on it and where (mmDec, mmUv), its clear coat, flakes and pearl (mmFx) and the colour of
// its highlights (mmSpec). They come along, so the showroom can draw the same car (studio-next.js lookOf); and the
// stickers a livery prints on the body, glass or tyres come along as the thin layers the editor made of them
const LOOK = ['mmFin', 'mmDec', 'mmUv', 'mmFx', 'mmSpec', 'mmPrUv'];
const lookVer = g => LOOK.map(k => g.attributes[k]?.version ?? '').join('.');
const decOf = m => { const U = m?.userData?.mmFinPatched ? m.userData.mmU : null; return U ? {tex: U.mmDecOn.value ? U.mmDecTex.value : null, xf: U.mmDecXf.value} : null; };
const decSig = d => (d ? (d.tex ? d.tex.uuid + ':' + d.tex.version + ':' + (d.tex.image ? 1 : 0) + ':' + [d.xf.x, d.xf.y, d.xf.z, d.xf.w].join() : 'look') : '');
const prSig = P => (P ? P.mmPrTex.value.uuid + ':' + P.mmPrTex.value.version + ':' + (P.mmPrTex.value.image ? 1 : 0) + ':' + P.mmPrKind.value + ':' + P.mmPrXf.value.elements.join() + ':' + P.mmPrT.value.map(v => [v.x, v.y, v.z, v.w].join()).join() : '');
const NUM = ['opacity', 'alphaTest', 'side', 'roughness', 'metalness', 'aoMapIntensity', 'emissiveIntensity', 'envMapIntensity', 'clearcoat',
  'clearcoatRoughness', 'specularIntensity', 'ior', 'transmission', 'thickness', 'sheen', 'sheenRoughness', 'polygonOffsetFactor', 'polygonOffsetUnits'];
const FLAG = ['transparent', 'vertexColors', 'depthWrite', 'depthTest', 'flatShading', 'polygonOffset', 'toneMapped', 'visible'];
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap'];
const COLOURS = ['color', 'emissive', 'specularColor', 'sheenColor'];
const TEX = ['wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'flipY', 'colorSpace', 'generateMipmaps', 'premultiplyAlpha', 'unpackAlignment', 'channel', 'format', 'type'];

// what was made before, by what it was made from: a geometry or a texture of the editor's that hasn't changed is not
// made (and not sent to the graphics card) a second time
const cache = new Map();
let waiting = [], from = null;           // from: the renderer of the view that is being taken over

const skip = o => !o.visible || o.userData?.sgRef || (o.userData?.mmPrint && ![].concat(o.material)[0]?.userData?.mmPr);
// THE EYES as the character view draws them (wardrobe/viewer-coat.js EYE_COLOUR). The files have one blue-grey iris for all of the game's
// people, and a white of the eye that glows in a dark room: the iris takes this person's own colour (hue, five places from the pupil
// out: viewer-npc.js hueOf), is a well with a dark rim, and the white is as dull as an eye's under its lids
const irisOf = m => m?.userData?.sgIris?.value?.map(v => [v.x, v.y, v.z]) || null;
const irisSig = m => { const h = irisOf(m); return h ? 'eye' + h.map(v => v.map(x => x.toFixed(3)).join()).join(';') : ''; };
const part = (x, a, b) => { const v = Math.min(1, Math.max(0, (x - a) / (b - a))); return v * v * (3 - 2 * v); }, along = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
// c: a colour of the picture (linear light), r: how far from the middle of the eye (the picture is 1 wide). Changed in place
export function eyeColour(c, r, hue) {
  const f = Math.min(3.999, Math.max(0, (r - 0.085) / 0.028)), i = Math.floor(f), k = f - i, w = part(r, 0.198, 0.218), well = part(r, 0.09, 0.112), rim = 0.16 + 0.84 * along(0.209 - r, 0, 0.036);
  const red = 0.55 * part(r, 0.27, 0.42), lid = 0.5 + 0.5 * along(r - 0.209, 0, 0.03), own = [0, 1, 2].map(x => c[x] * (hue[i][x] + (hue[i + 1][x] - hue[i][x]) * k)), blue = part(own[2] / Math.max(own[0], 1e-3), 0.5, 0.95);
  for (let x = 0; x < 3; x++) {
    const iris = own[x] * ([0.45, 0.42, 0.52][x] * (1 - blue) + [0.9, 0.93, 0.84][x] * blue) * rim, dark = [0.004, 0.003, 0.0026][x];
    c[x] = (dark + (iris - dark) * well) * (1 - w) + ([0.4, 0.34, 0.3][x] * (1 - red) + [0.33, 0.16, 0.13][x] * red) * lid * w;
  }
  return c;
}
async function eyePicture(b, hue) {
  const w = b.width, h = b.height, g = Object.assign(document.createElement('canvas'), {width: w, height: h}).getContext('2d', {willReadFrequently: true});
  g.drawImage(b, 0, 0);
  const im = g.getImageData(0, 0, w, h), px = im.data, c = [0, 0, 0];
  const lin = Float32Array.from({length: 256}, (_, i) => (i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4)), out = Uint8Array.from({length: 4097}, (_, i) => Math.round(255 * (i / 4096 <= 0.0031308 ? i / 4096 * 12.92 : 1.055 * (i / 4096) ** (1 / 2.4) - 0.055)));
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) {
    for (let e = 0; e < 3; e++) c[e] = lin[px[k + e]];
    eyeColour(c, Math.hypot((x + 0.5) / w - 0.499, (y + 0.5) / h - 0.499), hue);
    for (let e = 0; e < 3; e++) px[k + e] = out[Math.min(4096, Math.round(c[e] * 4096))];
    px[k + 3] = 255;                      // (the picture's own is how high the clear front stands)
  }
  b.close?.();
  return createImageBitmap(im, {premultiplyAlpha: 'none', colorSpaceConversion: 'none'});
}
// strand hair (wardrobe/viewer-hair.js) is drawn by the editor from a list of short pieces of strand; hairOf makes shapes of them
const strands = o => !!(o.isMesh && o.userData?.sgHair && o.geometry?.isInstancedBufferGeometry && o.geometry.attributes.iA);
const drawn = o => o.isMesh && o.geometry?.attributes?.position && !o.isLineSegments2 && (strands(o) || !o.geometry.isInstancedBufferGeometry)
  && ![].concat(o.material).some(m => m?.isLineMaterial);
const dyeOf = o => { const d = [].concat(o.material)[0]?.uniforms?.sgDye?.value; return d && d.w > 0 ? [d.x, d.y, d.z, d.w] : null; };
// the hair colours of one of the game's people, root to tip (viewer-hair.js setRamp): the files' own strands are often plain white
const rampOf = o => { const u = [].concat(o.material)[0]?.uniforms; return u?.sgRamped?.value.x > 0.5 ? u.sgRamp.value.map(c => [c.x, c.y, c.z]) : null; };
const posed = o => (o.isSkinnedMesh && o.skeleton && o.geometry.attributes.skinIndex) || (o.morphTargetInfluences || []).some(x => x);

// the neon the editor hung on the car (viewer3d.js mmNeon): which colour on which mount point
const neonSig = viewer => (viewer.vehicle?.root?.userData?.mmNeon || []).map(t => t.col + t.along + t.p.toArray().map(v => v.toFixed(3)).join()).join('|');

// a short fingerprint of everything on show: when it is the same as last time, nothing changed and nothing is taken
export function fingerprint(viewer) {
  let h = 2166136261, n = 0;
  const add = s => { s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } };
  const walk = o => {
    if (skip(o)) return;
    if (drawn(o)) {
      n++;
      const g = o.geometry;
      if (strands(o)) add('hair' + dyeOf(o) + rampOf(o));
      add(g.uuid); add(g.attributes.position.version); add(g.attributes.color?.version ?? '-'); add(g.index?.version ?? '-'); add(lookVer(g));
      for (const e of o.matrixWorld.elements) add(e.toFixed(4));
      for (const m of [].concat(o.material)) {
        if (!m) continue;
        add(m.uuid); add(m.version); add(decSig(decOf(m))); add(prSig(m.userData?.mmPr)); add(irisSig(m));
        for (const k of COLOURS) if (m[k]?.isColor) add(m[k].getHex());
        for (const k of NUM) if (typeof m[k] === 'number') add(m[k].toFixed(3));
        for (const k of FLAG) add(m[k] ? 1 : 0);
        for (const k of MAPS) if (m[k]) { add(m[k].uuid); add(m[k].version); add(m[k].image ? 1 : 0); }
      }
    }
    for (const c of o.children) walk(c);
  };
  walk(viewer.root);
  add('flame:' + JSON.stringify(viewer.mmLookState?.flame || null));   // the exhaust flames' colour: another colour, another look
  add('neon:' + neonSig(viewer));   // the neon is lamps, not meshes: its colours count by themselves
  return n + ':' + (h >>> 0).toString(36);
}

// WHAT THE CAR LOOKS LIKE, by what it is made of rather than by which objects the editor made this time: a car picked
// again comes back from the editor as new objects with the same numbers. A few hundred values of each list, the
// pictures' sources and every material setting. Two cars with the same key look the same (studio-next.js keeps the last
// few cars it showed by this key, so going back to one shows it at once)
const sample = a => {
  if (!a) return '-';
  const n = a.length, k = Math.max(1, Math.floor(n / 256));
  let h = n;
  for (let i = 0; i < n; i += k) h = (Math.imul(h, 31) + Math.round(a[i] * 4096)) | 0;
  return h;
};
// a picture by its address, or (one read out of a car's file, the same each time) by its size and name
const srcOf = t => t?.image?.currentSrc || t?.image?.src || (t?.image ? t.image.width + 'x' + t.image.height + ':' + (t.name || '') : t?.uuid || '');
export function lookKey(viewer) {
  let h = 2166136261, n = 0;
  const add = s => { s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } };
  const walk = o => {
    if (skip(o)) return;
    if (drawn(o)) {
      n++;
      const g = o.geometry;
      add(o.name);
      if (strands(o)) add('hair' + sample(g.attributes.iA.data.array) + dyeOf(o) + rampOf(o));
      for (const k of [...KEEP, ...LOOK]) { const a = g.attributes[k]; if (a) add(k + sample(a.isInterleavedBufferAttribute ? a.data.array : a.array)); }
      add(sample(g.index?.array)); add(g.drawRange.start + ',' + g.drawRange.count);
      for (const e of o.matrixWorld.elements) add(e.toFixed(4));
      for (const m of [].concat(o.material)) {
        if (!m) continue;
        add(m.type); add(m.name); add(m.userData?.mmFinPatched ? 1 : 0); add(irisSig(m));
        const d = decOf(m); add(d ? (d.tex ? srcOf(d.tex) : 'look') + [d.xf.x, d.xf.y, d.xf.z, d.xf.w].join() : '');
        const P = m.userData?.mmPr; add(P ? srcOf(P.mmPrTex.value) + P.mmPrKind.value + P.mmPrXf.value.elements.join() + P.mmPrT.value.map(v => [v.x, v.y, v.z, v.w].join()).join() : '');
        for (const k of COLOURS) if (m[k]?.isColor) add(m[k].getHex());
        for (const k of NUM) if (typeof m[k] === 'number') add(m[k].toFixed(3));
        for (const k of FLAG) add(m[k] ? 1 : 0);
        for (const k of MAPS) if (m[k]) add(k + srcOf(m[k]));
      }
    }
    for (const c of o.children) walk(c);
  };
  walk(viewer.root);
  add('flame:' + JSON.stringify(viewer.mmLookState?.flame || null));   // the exhaust flames' colour: another colour, another look
  add('neon:' + neonSig(viewer));   // the neon is lamps, not meshes: its colours count by themselves
  return n + ':' + (h >>> 0).toString(36);
}

function attrOf(a, copy) {
  if (a.isInterleavedBufferAttribute) {
    // a few values of each vertex out of a mixed list: picked out into a list of their own
    const src = a.data.array, T = ARRAYS[kindOf(src)], out = new T(a.count * a.itemSize), st = a.data.stride;
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = src[i * st + a.offset + c];
    return new THREE.BufferAttribute(out, a.itemSize, a.normalized);
  }
  return new THREE.BufferAttribute(mine(a.array, copy), a.itemSize, a.normalized);
}

// ONE LIST FOR THE LOOK. WebGPU takes at most 8 lists of numbers per vertex for one drawing, and a high-quality piece
// comes with 9 or more (position, normal, picture place, colour and the look's own five). So the look's numbers
// travel woven into one list, which counts as one
function packLook(out) {
  const ks = LOOK.filter(k => out.attributes[k]);
  if (ks.length < 2) return;
  const n = out.attributes[ks[0]].count;
  if (ks.some(k => out.attributes[k].count !== n)) return;
  const stride = ks.reduce((t, k) => t + out.attributes[k].itemSize, 0), arr = new Float32Array(n * stride);
  let off = 0;
  const at = [];
  for (const k of ks) {
    const a = out.attributes[k];
    for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) arr[i * stride + off + c] = a.getComponent(i, c);
    at.push([k, a.itemSize, off]);
    off += a.itemSize;
  }
  const buf = new THREE.InterleavedBuffer(arr, stride);
  for (const [k, size, o] of at) out.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, size, o, false));
}

// HAIR. Every piece of strand becomes two crossed slips with the strand's own colour at both ends, turned to the light as the
// head under it is. The strands lie in a random order in the list, so a thick style is thinned by taking the first ones
// and drawing them wider
const HAIR_MOST = 70000;
// THE HAIR'S COLOUR as the character view draws it (wardrobe/viewer-hair.js): the files' strand colours are a greyish
// olive, turned warmer there at the same brightness; a strand takes in more light than a flat surface, and it is darker the
// more hair lies over it and towards its root. Without this dark hair came out grey. dye: another colour picked for it
const WARM = [1, 0.84, 0.7], OWN_WARM = [1, 0.9, 0.82], luma = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
function strandColour(c, t, over, tone, dye, ramp, lock) {
  if (ramp) ownColour(c, ramp, t, lock);
  const W = ramp ? OWN_WARM : WARM, y = luma(c), warm = y / Math.max(1e-5, luma([c[0], c[1] * W[1], c[2] * W[2]]));
  const root = Math.min(1, Math.max(0, t / 0.4)), k = 0.55 * tone * (0.68 + 0.32 * root * root * (3 - 2 * root)) * over;
  const lit = dye ? Math.min(2.2, Math.max(0.45, y / dye[3])) : 1;
  for (let i = 0; i < 3; i++) c[i] = Math.min(1, dye ? lit * dye[i] : c[i] * W[i] * warm) * k;
}
// a person's own colour at t, 0 at the root and 1 at the tip: most of the way to the tip's within the first inch or two; some
// locks stay dark for longer (viewer-hair.js sgOwn, the same numbers)
function ownColour(c, ramp, t, lock) {
  const soft = (a, b, x) => { const v = Math.min(1, Math.max(0, (x - a) / (b - a))); return v * v * (3 - 2 * v); };
  let q = Math.min(1, Math.max(0, t)) ** 0.2;
  q = Math.min(2.9999, q * 3 * soft(0, 0.12, q) * (0.65 + 0.35 * soft(0.24, 0.4, lock)));
  const i = Math.floor(q);
  for (let x = 0; x < 3; x++) c[x] = ramp[i][x] + (ramp[i + 1][x] - ramp[i][x]) * (q - i);
}
function hairOf(o, used) {
  const g = o.geometry, dye = dyeOf(o), ramp = rampOf(o), key = 'h' + g.uuid + ':' + dye + ':' + ramp;
  used.add(key);
  const had = cache.get(key);
  if (had) return had;
  const A = g.userData?.sgWhole || g.attributes, all = g.userData?.sgHairSegments || A.iA.data.count, cum = g.userData?.sgLod?.cum;
  let n = all;
  if (n > HAIR_MOST) { n = HAIR_MOST; if (cum?.length > 1) { let i = 1; while (i < cum.length - 1 && cum[i + 1] <= HAIR_MOST) i++; n = cum[i]; } }
  const wide = 1.5 * Math.min(2.2, Math.sqrt(all / n) * Math.sqrt(g.userData?.sgLod?.K || 1)) * (o.userData.sgHair === 'hair' ? 1 : 0.7);
  const P = new Float32Array(n * 24), N = new Float32Array(n * 24), C = new Float32Array(n * 24), I = new Uint32Array(n * 12);
  const c0 = g.boundingSphere?.center || {x: 0, y: 0, z: 0}, a = [0, 0, 0], b = [0, 0, 0], ca = [0, 0, 0], cb = [0, 0, 0];
  const get = (at, i, out) => { out[0] = at.getX(i); out[1] = at.getY(i); out[2] = at.getZ(i); };
  const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const tone = o.material?.uniforms?.sgTone?.value ?? 1, over = A.iO;
  for (let i = 0; i < n; i++) {
    get(A.iA, i, a); get(A.iB, i, b); get(A.cA, i, ca); get(A.cB, i, cb);
    const lock = ramp && A.iR ? A.iR.getY(i) * 0.7 + (A.iR.getX(i) * 131.31 % 1) * 0.3 : 1;
    strandColour(ca, A.iW.getZ(i), over ? over.getX(i) : 1, tone, dye, ramp, lock); strandColour(cb, A.iW.getW(i), over ? over.getY(i) : 1, tone, dye, ramp, lock);
    const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), out = [(a[0] + b[0]) / 2 - c0.x, (a[1] + b[1]) / 2 - c0.y, (a[2] + b[2]) / 2 - c0.z];
    const side = unit(cross(d, out)), up = unit(cross(side, d)), wa = A.iW.getX(i) * wide * 0.5, wb = A.iW.getY(i) * wide * 0.5;
    for (let q = 0; q < 2; q++) for (let v = 0; v < 4; v++) {
      const s = q ? up : side, k = (i * 8 + q * 4 + v) * 3, end = v > 1, w = (v & 1 ? 1 : -1) * (end ? wb : wa), p = end ? b : a, c = end ? cb : ca;
      for (let x = 0; x < 3; x++) { P[k + x] = p[x] + s[x] * w; N[k + x] = up[x]; C[k + x] = c[x]; }
    }
    for (let q = 0; q < 2; q++) { const k = i * 8 + q * 4; I.set([k, k + 1, k + 3, k, k + 3, k + 2], i * 12 + q * 6); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  cache.set(key, out);
  return out;
}
let hairMat = null;
const hairMaterial = () => (hairMat ||= Object.assign(new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.7, metalness: 0, envMapIntensity: 0.35, side: THREE.DoubleSide}), {name: 'hair'}));

// CLOTHES OVER SKIN. The editor's view draws what lies under a piece a few millimetres further from the camera, so the skin
// never comes through the cloth. Here the cloth itself is moved out by as much. So that trousers don't come through the shirt over
// them either, a piece goes in again where another one lies over it, never further than where it was (in: this far, metres; near: up to
// where that one's points count as over it, and from where on they don't)
const PUSH_MOST = 0.007, UNDER = {in: 0.006, near: [0.02, 0.035]};
const clothOf = o => { for (let p = o; p; p = p.parent) if (p.userData?.sgCloth) return true; return false; };
const insetOf = o => Math.max(0, ...[].concat(o.material).map(m => m?.userData?.sgInset?.value || 0));
function pushOf(list) {
  const cloth = list.filter(o => !strands(o) && clothOf(o)), deep = Math.max(0, ...list.filter(o => !strands(o)).map(insetOf));
  return new Map(cloth.map(o => [o, Math.min(PUSH_MOST, Math.max(0, deep - insetOf(o)))]).filter(([, d]) => d > 0));
}
const worldOf = (P, m) => { const e = m.elements, out = new Float32Array(P.length); for (let i = 0; i < P.length; i += 3) for (let x = 0; x < 3; x++) out[i + x] = e[x] * P[i] + e[4 + x] * P[i + 1] + e[8 + x] * P[i + 2] + e[12 + x]; return out; };
// which pieces go in, and under what: o => {sig: what lies over it as a word, of(P): how far in each of its points goes} or null. shape(o):
// that piece as it is made for this page
function tucksOf(list, shape) {
  const cloth = list.filter(o => !strands(o) && clothOf(o) && posed(o)), done = new Map();
  return o => {
    if (done.has(o)) return done.get(o);
    const mine = insetOf(o), over = cloth.includes(o) ? cloth.filter(b => insetOf(b) < mine - 1e-4) : [], most = Math.min(UNDER.in, mine - Math.min(mine, ...over.map(insetOf)));
    const made = over.map(b => [b, shape(b)]), t = made.length ? {sig: ':t' + most.toFixed(4) + made.map(([, g]) => g.uuid).join(), of: P => {
      const all = made.map(([b, g]) => worldOf(g.attributes.position.array, b.matrixWorld)), join = new Float32Array(all.reduce((n, a) => n + a.length, 0));
      let at = 0;
      for (const a of all) { join.set(a, at); at += a.length; }
      return tucked(worldOf(P, o.matrixWorld), join, most);
    }} : null;
    done.set(o, t);
    return t;
  };
}
// how far in each point of a piece goes that has others over it. at: its points, over: the points of those (all as they stand), most: how far
export function tucked(at, over, most, [near, far] = UNDER.near) {
  const out = new Float32Array(at.length / 3), box = new Map(), cell = v => Math.floor(v / far), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
  for (let i = 0; i < over.length; i += 3) { const k = key(cell(over[i]), cell(over[i + 1]), cell(over[i + 2])), had = box.get(k); if (had) had.push(i); else box.set(k, [i]); }
  for (let i = 0; i < at.length; i += 3) {
    const X = cell(at[i]), Y = cell(at[i + 1]), Z = cell(at[i + 2]);
    let d = far * far;
    look: for (let x = X - 1; x <= X + 1; x++) for (let y = Y - 1; y <= Y + 1; y++) for (let z = Z - 1; z <= Z + 1; z++) for (const j of box.get(key(x, y, z)) || []) {
      d = Math.min(d, (over[j] - at[i]) ** 2 + (over[j + 1] - at[i + 1]) ** 2 + (over[j + 2] - at[i + 2]) ** 2);
      if (d < near * near) break look;
    }
    out[i / 3] = most * (1 - part(Math.sqrt(d), near, far));
  }
  return out;
}

function geometryOf(o, used, push = 0, tuck = null) {
  const g = o.geometry, live = posed(o);
  let key = 'g' + g.uuid + ':' + g.attributes.position.version + ':' + (g.attributes.color?.version ?? '') + ':' + (g.index?.version ?? '') + ':' + g.groups.length + ':' + lookVer(g);
  // a posed mesh is the same as last time while its bones and shape keys stand as they stood
  if (live) {
    let h = 2166136261;
    const mix = x => { h ^= Math.round(x * 1e4); h = Math.imul(h, 16777619); };
    for (const x of o.skeleton?.boneMatrices || []) mix(x);
    for (const x of o.bindMatrix?.elements || []) mix(x);
    for (const x of o.morphTargetInfluences || []) mix(x);
    key += ':p' + (h >>> 0).toString(36) + ':' + push.toFixed(4) + (tuck?.sig || '');
  }
  used.add(key);
  const had = cache.get(key);
  if (had) return had;
  const out = new THREE.BufferGeometry();
  for (const k of KEEP) if (g.attributes[k]) out.setAttribute(k, attrOf(g.attributes[k], k === 'color'));   // colours are rewritten in place by the editor: a copy
  for (const k of LOOK) if (g.attributes[k]) out.setAttribute(k, attrOf(g.attributes[k], k !== 'mmUv' && k !== 'mmPrUv'));   // rewritten in place by the editor: copies
  packLook(out);
  if (g.index) out.setIndex(attrOf(g.index));
  for (const gr of g.groups) out.addGroup(gr.start, gr.count, gr.materialIndex);
  if (Number.isFinite(g.drawRange.count)) out.setDrawRange(g.drawRange.start, g.drawRange.count);
  if (live) bake(o, out, push, tuck);
  cache.set(key, out);
  return out;
}

// a mesh that bones or shape keys move (a character in a pose, a car's soft top): the editor's graphics card moves its
// vertices on every frame. Here it stands still, so each vertex is moved once, by the editor's own code, and kept
function bake(o, out, push = 0, tuck = null) {
  const src = o.geometry.attributes.position, n = src.count, V = o.position.constructor;
  const p = new V(), q = new V(), nrm = o.geometry.attributes.normal;
  const P = new Float32Array(n * 3), N = nrm ? new Float32Array(n * 3) : null;
  o.geometry.computeBoundingSphere?.();
  const e = (o.geometry.boundingSphere?.radius || 1) * 1e-3;
  for (let i = 0; i < n; i++) {
    o.getVertexPosition(i, p);
    P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z;
    if (!N) continue;
    // the normal goes the way a point a hair's breadth off the surface goes
    if (o.isSkinnedMesh) {
      p.fromBufferAttribute(src, i); q.fromBufferAttribute(nrm, i).multiplyScalar(e).add(p);
      o.applyBoneTransform(i, p); o.applyBoneTransform(i, q);
      q.sub(p).normalize();
    } else q.fromBufferAttribute(nrm, i);
    N[i * 3] = q.x; N[i * 3 + 1] = q.y; N[i * 3 + 2] = q.z;
    if (push) { P[i * 3] += q.x * push; P[i * 3 + 1] += q.y * push; P[i * 3 + 2] += q.z * push; }
  }
  if (tuck && N) tuck.of(P).forEach((d, i) => { if (d) for (let x = 0; x < 3; x++) P[i * 3 + x] -= N[i * 3 + x] * d; });
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  if (N) out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  else out.computeVertexNormals();
  out.deleteAttribute('tangent');
}

function textureOf(t, used, hue = null, sig = '') {
  const img = t?.image;
  if (!img) return null;
  if (t.isCompressedTexture || t.isCubeTexture || t.isData3DTexture) throw new Error('a picture of a kind this page can’t take over');
  const key = 't' + t.uuid + ':' + t.version + sig;
  used.add(key);
  const had = cache.get(key);
  if (had) return had;
  const raw = img.data && !img.tagName;
  const out = raw ? new THREE.DataTexture(mine(img.data, true), img.width, img.height) : new THREE.Texture();
  for (const k of TEX) if (k in t && k in out) out[k] = t[k];
  // a picture element of the other tab is not one this page's renderer knows: the same pixels as a bitmap of this
  // page's own (the picture is already unpacked, so this is quick). Until it is there the material is plain
  if (!raw) {
    out.flipY = false;
    waiting.push(createImageBitmap(gone(t) ? pixelsOf(from, t) : img, {premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: t.flipY ? 'flipY' : 'from-image'})
      .then(b => (hue ? eyePicture(b, hue) : b)).then(b => { out.image = b; out.needsUpdate = true; }));
  }
  for (const k of ['offset', 'repeat', 'center']) if (t[k]) out[k].set(t[k].x, t[k].y);
  out.rotation = t.rotation || 0;
  out.name = t.name || '';
  if (raw) out.needsUpdate = true;
  cache.set(key, out);
  return out;
}

function materialOf(m, used, done) {
  if (!m) return null;
  if (done.has(m.uuid)) return done.get(m.uuid);
  // the editor gives every mesh a material of its own, most of them alike to the last number. Each one this page has to
  // draw costs a shader to build (the slow part of showing a car), so materials that are alike are one material here
  let sig = (m.isMeshPhysicalMaterial ? 'P' : m.isMeshBasicMaterial ? 'B' : 'S') + '|' + (m.name || '');
  for (const k of NUM) sig += '|' + (typeof m[k] === 'number' ? +m[k].toFixed(4) : '');
  for (const k of FLAG) sig += typeof m[k] === 'boolean' ? (m[k] ? 1 : 0) : '-';
  for (const k of COLOURS) sig += '|' + (m[k]?.isColor ? m[k].getHexString() : '');
  for (const k of MAPS) sig += '|' + (m[k]?.image ? m[k].uuid + ':' + m[k].version : '');
  const dec = decOf(m), pr = m.userData?.mmPr || null;
  sig += '|' + (m.normalScale ? m.normalScale.x + ',' + m.normalScale.y : '') + '|' + decSig(dec) + '|' + prSig(pr) + '|' + irisSig(m);
  if (done.has(sig)) { done.set(m.uuid, done.get(sig)); return done.get(sig); }
  const p = m.isMeshPhysicalMaterial ? new THREE.MeshPhysicalMaterial() : m.isMeshBasicMaterial ? new THREE.MeshBasicMaterial() : new THREE.MeshStandardMaterial();
  p.name = String(m.name || '');
  for (const k of NUM) if (typeof m[k] === 'number' && k in p) p[k] = m[k];
  for (const k of FLAG) if (typeof m[k] === 'boolean' && k in p) p[k] = m[k];
  for (const k of COLOURS) if (m[k]?.isColor && p[k]?.isColor) p[k].setRGB(m[k].r, m[k].g, m[k].b);
  for (const k of MAPS) if (m[k] && k in p) p[k] = k === 'map' ? textureOf(m[k], used, irisOf(m), irisSig(m)) : textureOf(m[k], used);
  // A CHOSEN HEADLIGHT BULB. The editor shows a bulb option by making the headlight's lit surface glow in its colour at
  // six times full strength and the lens at half, lights on or off. Here the lamp keeps the file's own unlit look; the
  // bulb's
  // colour is the colour it shines in when the lamps are on (lampTints). ?bulb=old: as the editor draws it
  const b0 = m.userData?.mmBulb0;
  if (b0?.e?.isColor && QS.get('bulb') !== 'old') { if (p.emissive) p.emissive.setRGB(b0.e.r, b0.e.g, b0.e.b); p.emissiveIntensity = b0.i ?? 1; }
  if (m.normalScale && p.normalScale) p.normalScale.set(m.normalScale.x, m.normalScale.y);
  if (m.clearcoatNormalScale && p.clearcoatNormalScale) p.clearcoatNormalScale.set(m.clearcoatNormalScale.x, m.clearcoatNormalScale.y);
  // the look's own parts: the livery's picture and where it lies; a printed layer's picture, its place and its tints
  if (dec) p.userData.mm = {dec: dec.tex ? textureOf(dec.tex, used) : null, xf: [dec.xf.x, dec.xf.y, dec.xf.z, dec.xf.w]};
  if (pr) p.userData.mmPr = {tex: textureOf(pr.mmPrTex.value, used), xf: Array.from(pr.mmPrXf.value.elements), kind: pr.mmPrKind.value ? 1 : 0, tints: pr.mmPrT.value.map(v => [v.x, v.y, v.z, v.w]),
    blend: true, offset: [m.polygonOffsetFactor, m.polygonOffsetUnits]};
  done.set(m.uuid, p); done.set(sig, p);
  return p;
}

// THE MODEL ON SHOW in an editor's 3D view, made for this page: one flat group, each mesh where the editor has it.
// used: what it is made of (for tidy); pieces: how many meshes; fresh: how many of them had to be made anew
export async function take(viewer) {
  from = viewer.renderer;
  const top = viewer.root, used = new Set(), done = new Map(), root = new THREE.Group();
  top.updateMatrixWorld(true);
  top.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.update(); });
  const inv = new THREE.Matrix4().fromArray(top.matrixWorld.elements).invert(), m4 = new THREE.Matrix4();
  let pieces = 0, fresh = 0;
  // the pieces are listed first and then made a few at a time, with a breath between: a big car doesn't hold the page
  // while it is taken over
  const list = [];
  const walk = o => {
    if (skip(o)) return;
    if (drawn(o)) list.push(o);
    for (const c of o.children) walk(c);
  };
  walk(top);
  const push = pushOf(list), shape = o => geometryOf(o, used, push.get(o) || 0, tuckOf(o)), tuckOf = tucksOf(list, shape);
  let t = performance.now();
  for (const o of list) {
    const hair = strands(o), before = cache.size, g = hair ? hairOf(o, used) : shape(o);
    fresh += cache.size - before;
    const mats = hair ? [hairMaterial()] : [].concat(o.material).map(m => materialOf(m, used, done));
    const x = new THREE.Mesh(g, Array.isArray(o.material) && !hair ? mats : mats[0]);
    // its own name and its parent's: the wheels are found by these
    x.name = (o.name || '') + ' ' + (o.parent?.name || '');
    x.renderOrder = o.renderOrder || 0;
    // whether it sits beside a painted piece in the editor's own tree (this page's tree is flat): body trim does, the cabin does not
    x.userData.snBeside = !!o.parent?.children.some(c => c.isMesh && [].concat(c.material).some(m => /#paint$|^paint_P/i.test(m?.name || '')));
    x.matrixAutoUpdate = false;
    x.matrix.copy(m4.fromArray(o.matrixWorld.elements).premultiply(inv));
    // the wheel it turns with, and whether it is that wheel's rim or tyre: the Edit panel's size sliders move these
    // while they are dragged (studio-preview.js)
    let wc = null, rim = false;
    for (let p = o; p && p !== top; p = p.parent) {
      if (p.userData?.mmSwapRim || /_stock_rim$/.test(p.name || '')) rim = true;
      const m = /^wheel_(lf|rf|lr|rr|lm\d*|rm\d*)$/.exec(p.name || '');
      if (m) { wc = m[1]; break; }
    }
    if (wc) { x.userData.snWheel = wc; x.userData.snRim = rim; x.userData.snTyre = !rim && /tyre|tire|rubber|tread|sidewall/i.test(o.name || ''); }
    root.add(x);
    pieces++;
    if (performance.now() - t > 50) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); }
  }
  // WHERE THE LAMPS ARE. A car's file marks each lamp with a named point (headlight_l, taillight_r, brakelight_l…)
  // that carries no shape of its own. The showroom puts a glow and a beam at these, so the lamps light up where they
  // really are, whatever the lamp's glass is called
  const spots = [], e0 = inv.elements;
  top.traverse(o => {
    const n = String(o.name || '').toLowerCase();
    if (o.isMesh || /glass|case/.test(n)) return;
    const kind = /headlight(_hi)?_[lr]/.test(n) ? 'head' : /(taillight|brakelight)_[lrm]/.test(n) ? 'tail' : '';
    if (!kind) return;
    const w = o.matrixWorld.elements, x = w[12], y = w[13], z = w[14];
    spots.push({kind, p: [e0[0] * x + e0[4] * y + e0[8] * z + e0[12], e0[1] * x + e0[5] * y + e0[9] * z + e0[13], e0[2] * x + e0[6] * y + e0[10] * z + e0[14]]});
  });
  root.userData.snSpots = spots;
  // each wheel's hub, in this model's own space
  const hubs = {};
  top.traverse(o => {
    const m = /^wheel_(lf|rf|lr|rr|lm\d*|rm\d*)$/.exec(o.name || '');
    if (!m || hubs[m[1]]) return;
    const w = o.matrixWorld.elements, x = w[12], y = w[13], z = w[14];
    hubs[m[1]] = [e0[0] * x + e0[4] * y + e0[8] * z + e0[12], e0[1] * x + e0[5] * y + e0[9] * z + e0[13], e0[2] * x + e0[6] * y + e0[10] * z + e0[14]];
  });
  root.userData.snHubs = hubs;
  // where a person's head is, for the camera
  const head = viewer.base?.bones?.get('SKEL_Head');
  root.userData.snHead = head ? new THREE.Vector3().setFromMatrixPosition(m4.fromArray(head.matrixWorld.elements).premultiply(inv)).toArray() : null;
  // WHERE THE EXHAUSTS END. The car's file marks each pipe's end with a point (exhaust, exhaust_2…, side pipes too) that
  // looks out of the pipe along its own -Z. The showroom puts the exhaust flames there, in the colour the car's
  // Exhaust flames pick gives them (app.js mmHqSpec look.flame). Points of hidden pieces don't count; two at one place are one
  const flame = viewer.mmLookState?.flame || null, tips = [];
  if (flame) top.traverse(o => {
    if (o.isMesh || !/^exhaust(_\d+)?$/.test(o.name || '')) return;
    for (let p = o; p && p !== top; p = p.parent) if (p.visible === false) return;
    const w = o.matrixWorld.elements, x = w[12], y = w[13], z = w[14];
    const p = [e0[0] * x + e0[4] * y + e0[8] * z + e0[12], e0[1] * x + e0[5] * y + e0[9] * z + e0[13], e0[2] * x + e0[6] * y + e0[10] * z + e0[14]];
    const dx = -w[8], dy = -w[9], dz = -w[10];
    const d = [e0[0] * dx + e0[4] * dy + e0[8] * dz, e0[1] * dx + e0[5] * dy + e0[9] * dz, e0[2] * dx + e0[6] * dy + e0[10] * dz];
    const l = Math.hypot(...d) || 1;
    if (!tips.some(t => Math.hypot(t.p[0] - p[0], t.p[1] - p[1], t.p[2] - p[2]) < 0.03)) tips.push({p, d: d.map(v => v / l)});
  });
  root.userData.snFlames = tips.length ? {tips, ...flame} : null;
  // THE NEON (the game's underglow, viewer3d.js mmNeon): each lamp a line of light along its mount point, front, back
  // or a side, in its own colour. Brought as the two ends of each line, in this model's own space
  const neon = [], car = viewer.vehicle?.root;
  for (const t of car?.userData?.mmNeon || []) {
    if (!/^[0-9a-f]{6}$/i.test(t.col || '')) continue;
    const h = t.L / 2, a = t.p.clone(), b = t.p.clone();
    if (t.along === 'z') { a.z -= h; b.z += h; } else { a.x -= h; b.x += h; }
    const to = v => { car.localToWorld(v); return [e0[0] * v.x + e0[4] * v.y + e0[8] * v.z + e0[12], e0[1] * v.x + e0[5] * v.y + e0[9] * v.z + e0[13], e0[2] * v.x + e0[6] * v.y + e0[10] * v.z + e0[14]]; };
    neon.push({a: to(a), b: to(b), c: t.col});
  }
  root.userData.snNeon = neon.length ? neon : null;
  if (!pieces) throw new Error('nothing is on show in the editor’s 3D view yet');
  const w = waiting; waiting = [];
  await Promise.all(w);
  root.userData.snDirect = true;
  root.updateMatrixWorld(true);
  return {root, used, pieces, fresh, materials: new Set(done.values()).size};
}

// let go of what no model on show (or kept for Before) is made of any more
export function tidy(sets) {
  for (const [k, v] of cache) if (!sets.some(s => s?.has(k))) { v.dispose(); cache.delete(k); }
}
