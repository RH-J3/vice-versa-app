// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// The new Wardrobe's materials (lane A, private to viewer.js): what the models need on top of what their files say.
// - Normal maps: files made before 1.57 carry the game's DirectX maps (green down), so their Y is turned over here; the
//   fixed files (<stem>.n1.glb, the hd bases, HD+) are glTF maps already (04-hdplus-contract.md 1).
// - Skin: a soft scatter past the light's edge, tinted with the game's subsurface colour (extras.sg_skin.profile in the
//   HD+ files, the same skin_default profile otherwise), and a little less image-based shine. Cheap, no extra pass.
// - The neck and wrist seams: the body's skin meshes meet at duplicated vertices whose normals differ, which drew a line
//   around the neck; their normals are averaged where they meet.
// - Cross-fades: each piece's materials can dissolve in or out with a screen-space dither (two copies of one piece, web
//   and HD, fade one into the other with no pop and no sorting), and glow at the rim (the selected piece, a preview).
// - Pictures go to the graphics card one or two a frame before a piece is shown, so a try-on never stalls a frame.
// three.js comes in as an argument, so this file loads in Node with no DOM.
export const NAME = 'viewer-look';
export const LANE = 'A';

// the game's skin shaders in the bases (web and hd tiers have no sg_skin extras): body, hands and feet, and the head
export const SKIN_SHADERS = Object.freeze(['210fbc6a', '379efcef']);
const shaderOf = name => (/shader\d+_([0-9a-f]{8})/.exec(String(name || '')) || [])[1] || '';
export const isSkin = m => !!(m?.userData?.sg_skin || SKIN_SHADERS.includes(shaderOf(m?.name)));
// the game's skin_default scatter colour (ff0d21, linear) mixed towards white so it tints rather than paints
export function scatterColour(THREE, m) {
  const hex = String(m?.userData?.sg_skin?.profile?.scatter_color || 'ff0d21ff').slice(0, 6);
  const c = new THREE.Color().setRGB(parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255);
  return new THREE.Color(1, 1, 1).lerp(c, 0.55).multiplyScalar(0.5);
}

const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
// skin (1.57 studio pass): a pre-integrated look without a lookup table. Each colour channel is lit from its own
// normal, red from one close to the surface's own (light travels further in skin for red), blue from the detailed
// normal map's, and wrapped past the terminator by its own width (red most), so the shadow edge warms and softens while
// the specular keeps the HD+ normals' detail
const SKIN_DIFFUSE = `{
    vec3 sgL = directLight.direction;
    vec3 sgNL = vec3( dot( normalize( mix( geometryNormal, sgFlatN, 0.7 ) ), sgL ),
      dot( normalize( mix( geometryNormal, sgFlatN, 0.35 ) ), sgL ), dot( geometryNormal, sgL ) );
    vec3 sgD = saturate( ( sgNL + sgWrap ) / ( 1.0 + sgWrap ) );
    vec3 sgBand = sgScatter * 0.35 * max( sgD.r - saturate( sgNL.b ), 0.0 );
    reflectedLight.directDiffuse += ( sgD + sgBand ) * directLight.color * BRDF_Lambert( material.diffuseColor );
  }`;
const FADE = `
uniform float sgFade; uniform float sgFadeSide; uniform vec3 sgRim;
float sgHash( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
`;
// clothes over clothes (1.57 studio pass): a piece under another is drawn as if a few millimetres further from the
// camera (its depth only, the picture stays where it is), so where it pokes a little through what covers it, the outer
// piece wins. sgInset: metres; the body moves only where sginset (per vertex: not the hands and face) says so
const INSET_VERT = `
uniform float sgInset; uniform float sgInsetAll; attribute float sginset;
`;
// the scalp under strand hair (scalpShade): how much of each skin vertex is hair roots, 0 to 1
// sgbrow: how near a skin vertex is to the brows. A head whose brows are painted as separate dots (sgBrow 1) reads
// them softened there, as brow hair looks from any distance
const SCALP_VERT = 'attribute float sgscalp; varying float vSgScalp; attribute float sgbrow; varying float vSgBrow;\n';
const INSET_PROJECT = `#include <project_vertex>
  {
    float sgK = sgInset * ( sgInsetAll > 0.5 ? 1.0 : sginset );
    if ( sgK > 0.0 ) {
      vec4 sgQ = projectionMatrix * vec4( mvPosition.xyz + normalize( mvPosition.xyz ) * sgK, 1.0 );
      gl_Position.z = sgQ.z / sgQ.w * gl_Position.w;
    }
  }`;

// one piece's uniforms, shared by all its materials: fade (1 shown), fadeSide (0 fades in as fade goes 0 to 1, 1 fades
// out), rim (the glow colour, black for none)
// inset: how far under other pieces it is drawn (metres, viewer.js sets it from the game's layer masks)
export function pieceUniforms(THREE, {scalp = false} = {}) {
  return {...(scalp ? {sgScalpCol: {value: new THREE.Color(0.02, 0.014, 0.01)}, sgBrow: {value: 0}} : {}), sgFade: {value: 1}, sgFadeSide: {value: 0}, sgRim: {value: new THREE.Color(0, 0, 0)}, sgInset: {value: 0}};
}
// the skin's wrap width per colour channel (red light travels furthest)
export const SKIN_WRAP = Object.freeze([0.3, 0.14, 0.1]);
export const COAT_WRAP = Object.freeze([0.2, 0.13, 0.1]);      // (EXTRAS: the same under lamps with a size, which soften an edge themselves)

// a mesh material patched with the piece's uniforms (and the skin's light when skin): compiled once per kind and shared
export function patchMaterial(THREE, m, U, {skin = false, base = false} = {}) {
  if (!m || m.isShaderMaterial) return m;
  const scatter = skin ? {value: scatterColour(THREE, m)} : null;
  // the body's inset is its own per material (viewer.js sets each body mesh's from what covers its layer)
  const inset = base ? (m.userData.sgInset ||= {value: 0}) : (U.sgInset || {value: 0});
  if (!base) m.userData.sgInset = inset;
  const all = {value: base ? 0 : 1};
  if (skin && 'envMapIntensity' in m) m.envMapIntensity = 0.65;
  m.onBeforeCompile = sh => {
    sh.uniforms.sgFade = U.sgFade; sh.uniforms.sgFadeSide = U.sgFadeSide; sh.uniforms.sgRim = U.sgRim;
    sh.uniforms.sgInset = inset; sh.uniforms.sgInsetAll = all;
    sh.vertexShader = sh.vertexShader.replace('void main() {', `${INSET_VERT}void main() {`).replace('#include <project_vertex>', INSET_PROJECT);
    let f = sh.fragmentShader;
    if (skin && U.sgScalpCol) {
      sh.uniforms.sgScalpCol = U.sgScalpCol;
      sh.vertexShader = SCALP_VERT + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vSgScalp = sgscalp; vSgBrow = sgbrow;');
      sh.uniforms.sgBrow = U.sgBrow;
      f = 'uniform vec3 sgScalpCol; varying float vSgScalp; uniform float sgBrow; varying float vSgBrow;\n' + f.replace('#include <map_fragment>', '#include <map_fragment>\n  #ifdef USE_MAP\n  { vec3 sgB = texture2D( map, vMapUv, 3.0 ).rgb, sgW = texture2D( map, vMapUv, 6.2 ).rgb; float sgD = saturate( dot( sgW - sgB, vec3( 0.2126, 0.7152, 0.0722 ) ) / max( 0.02, dot( sgW, vec3( 0.2126, 0.7152, 0.0722 ) ) ) - 0.03 ); sgB *= 1.0 - 0.75 * saturate( sgD * 2.2 ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuse * mix( sgB, sampledDiffuseColor.rgb, 0.3 ), sgBrow * smoothstep( 0.05, 0.3, vSgBrow ) ); }\n  #endif\n  diffuseColor.rgb = mix( diffuseColor.rgb, sgScalpCol, vSgScalp * 0.86 );').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, 1.0, vSgScalp );').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  material.specularColor *= 1.0 - 0.9 * vSgScalp; material.specularF90 *= 1.0 - 0.9 * vSgScalp;');
    }
    if (skin && scatter) {
      sh.uniforms.sgScatter = scatter;
      sh.uniforms.sgWrap = {value: new THREE.Vector3(...SKIN_WRAP)};
      const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
      if (chunk.includes(DIFFUSE)) {
        f = f.replace('#include <lights_physical_pars_fragment>', 'uniform vec3 sgScatter; uniform vec3 sgWrap; vec3 sgFlatN;\n' + chunk.replace(DIFFUSE, SKIN_DIFFUSE));
        f = f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  sgFlatN = nonPerturbedNormal;');
      }
    }
    f = f.replace('void main() {', `${FADE}void main() {
  { float sgH = sgHash( gl_FragCoord.xy ); if ( sgFadeSide < 0.5 ? sgH >= sgFade : sgH < sgFade ) discard; }`);
    f = f.replace('#include <opaque_fragment>', `outgoingLight += sgRim * pow( 1.0 - saturate( abs( dot( normal, normalize( vViewPosition ) ) ) ), 2.5 );
  #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (skin ? (U.sgScalpCol ? 'sgwdx-skin-2s' : 'sgwdx-skin-2') : 'sgwdx-2');
  m.needsUpdate = true;
  return m;
}

// the body's vertices that may be drawn inset under clothes: all but those of the hands and the face (their main bone),
// which sit in front of clothes (a hand against a jacket) and are never covered. A per-vertex attribute, sginset (0 or
// 1), made once per kept body
const NO_INSET = /hand|finger|head|facial|^fb_|jaw|lip|eye|brow|lid|tongue|cheek|nose/i;
export function markInset(THREE, root) {
  let n = 0;
  root.traverse(o => {
    if (!o.isSkinnedMesh || !o.geometry || o.geometry.getAttribute('sginset')) return;
    const g = o.geometry, si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), pos = g.getAttribute('position');
    if (!si || !sw || !pos) return;
    const names = o.skeleton.bones.map(b => NO_INSET.test(b?.name || ''));
    const a = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      let best = 0, w = -1;
      for (let k = 0; k < 4; k++) { const x = sw.getComponent(i, k); if (x > w) { w = x; best = si.getComponent(i, k); } }
      a[i] = names[best] ? 0 : 255;
    }
    g.setAttribute('sginset', new THREE.BufferAttribute(a, 1, true));
    g.setAttribute('sgbrow', new THREE.BufferAttribute(new Uint8Array(pos.count), 1, true));
    g.setAttribute('sgscalp', new THREE.BufferAttribute(new Uint8Array(pos.count), 1, true));
    n++;
  });
  return n;
}

// the scalp under strand hair: each skin vertex darkened towards the hair's colour by how many strands start within
// SCALP.near metres of it, so a parting, a short cut and the hairline fade into the skin as they do on a head, instead
// of bare skin between black roots. roots: [Float32Array of points in the bind space]; answers the vertices shaded
export const SCALP = Object.freeze({near: 0.007, full: 26});
// attr, near and full: the brows' own (BROW), which marks the skin of the brows the same way
export const BROW = Object.freeze({near: 0.02, full: 3});
export function scalpShade(THREE, root, roots, {attr = 'sgscalp', near = SCALP.near, full = SCALP.full} = {}) {
  const C = near, grid = new Map(), key = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0;
  let hits = 0, n = 0;
  for (const {points} of roots) n += points.length / 3;
  for (const {points, scale = 1} of roots) for (let i = 0; i < points.length; i += 3) {
    const k = key(Math.floor(points[i] / C), Math.floor(points[i + 1] / C), Math.floor(points[i + 2] / C));
    let l = grid.get(k); if (!l) grid.set(k, l = []);
    l.push(points[i], points[i + 1], points[i + 2], scale);
  }
  const v = new THREE.Vector3();
  root.traverse(o => {
    const a = o.isSkinnedMesh && o.geometry?.getAttribute(attr), p = o.geometry?.getAttribute('position');
    if (!a || !p) return;
    let any = false;
    for (let i = 0; i < p.count; i++) {
      let w = 0;
      if (n) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.bindMatrix);
        const x = Math.floor(v.x / C), y = Math.floor(v.y / C), z = Math.floor(v.z / C);
        for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) {
          const l = grid.get(key(x + dx, y + dy, z + dz));
          if (l) for (let j = 0; j < l.length; j += 4) { const d = Math.hypot(l[j] - v.x, l[j + 1] - v.y, l[j + 2] - v.z); if (d < C) w += (1 - d / C) * l[j + 3]; }
        }
      }
      const s = Math.round(255 * Math.min(1, w / full));
      if (s) hits++;
      if (a.array[i] !== s) { a.array[i] = s; any = true; }
    }
    if (any) a.needsUpdate = true;
  });
  return hits;
}

// every material of a copy patched with its piece's uniforms; hair materials (ShaderMaterial) get the piece's and the
// view's uniform objects (a material's copy has copies of its uniforms). base: the body (its skin is lit as skin);
// raycast and lod: strand hair's pointer test and level of detail (a copy keeps neither)
// paint(o, m): another way to patch a mesh's material (EXTRAS: viewer-coat.js)
export function patchTree(THREE, root, U, {base = false, shared = null, raycast = null, lod = null, paint = null} = {}) {
  root.traverse(o => {
    if (!o.material) return;
    if (raycast && o.userData?.sgHair && o.geometry?.userData?.sgLine) o.raycast = raycast;
    if (lod && o.userData?.sgHair && o.geometry?.userData?.sgLod) o.onBeforeRender = lod;
    for (const m of [].concat(o.material)) {
      if (m.isShaderMaterial && m.userData?.sgHair) {
        Object.assign(m.uniforms, {sgFade: U.sgFade, sgFadeSide: U.sgFadeSide, sgRim: U.sgRim}, shared || {});
      } else if (o.isMesh && paint) paint(o, m);
      else if (o.isMesh) patchMaterial(THREE, m, U, {skin: base && isSkin(m), base});
    }
  });
}

// normal maps of a file read as glTF maps: a pre-1.57 file's are DirectX (green down), turned over once per kept model
export function fixNormals(root, greenUp) {
  let n = 0;
  root.traverse(o => {
    for (const m of [].concat(o.material || [])) {
      if (!m?.normalMap || m.userData.sgNormalFixed) continue;
      m.userData.sgNormalFixed = true;
      if (!greenUp) { m.normalScale.y = -m.normalScale.y; n++; }
    }
  });
  return n;
}

// the tangents of the full-detail clothes are the game's own: their bitangent runs down the picture, while a glTF normal
// map's green points up it, and in places both directions are back to front. Folds, seams and hems were lit from the wrong
// side. Made again from the surface where more than a few are off: the tangent along the picture's right, the bitangent up
// it. Answers how many meshes changed
export function fixTangents(THREE, root) {
  let changed = 0;
  root.traverse(o => {
    const g = o.geometry, map = [].concat(o.material || []).find(m => m?.normalMap)?.normalMap, was = map && g?.getAttribute?.('tangent');
    const p = was && g.getAttribute('position'), nor = was && g.getAttribute('normal'), uv = was && g.getAttribute(map.channel ? `uv${map.channel}` : 'uv');
    if (!was || !nor || !uv || g.userData.sgTangents) return;
    g.userData.sgTangents = true;
    if (map.matrixAutoUpdate) map.updateMatrix();
    const n = p.count, m = map.matrix.elements, ix = g.index?.array, count = ix ? ix.length : n, P = new Float64Array(n * 3), U = new Float64Array(n * 2), T = new Float64Array(n * 3), B = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      P[i * 3] = p.getX(i); P[i * 3 + 1] = p.getY(i); P[i * 3 + 2] = p.getZ(i);
      U[i * 2] = m[0] * u + m[3] * v; U[i * 2 + 1] = m[1] * u + m[4] * v;
    }
    const at = k => (ix ? ix[k] : k), t = [0, 0, 0], b = [0, 0, 0];
    let off = 0, all = 0;
    for (let k = 0; k + 2 < count; k += 3) {
      const i = at(k), j = at(k + 1), l = at(k + 2), u1 = U[j * 2] - U[i * 2], v1 = U[j * 2 + 1] - U[i * 2 + 1], u2 = U[l * 2] - U[i * 2], v2 = U[l * 2 + 1] - U[i * 2 + 1], det = u1 * v2 - u2 * v1;
      if (Math.abs(det) < 1e-14) continue;
      let tt = 0, bb = 0, x = 0, y = 0;
      for (let c = 0; c < 3; c++) {
        const e = P[j * 3 + c] - P[i * 3 + c], f = P[l * 3 + c] - P[i * 3 + c];
        t[c] = (e * v2 - f * v1) / det; b[c] = (e * u2 - f * u1) / det;                      // (up the picture: against v)
        tt += t[c] * t[c]; bb += b[c] * b[c]; x += e * e; y += f * f;
      }
      if (!(tt > 0) || !(bb > 0)) continue;
      const w = Math.sqrt(x * y), a = w / Math.sqrt(tt), d = w / Math.sqrt(bb);
      for (const q of [i, j, l]) for (let c = 0; c < 3; c++) { T[q * 3 + c] += t[c] * a; B[q * 3 + c] += b[c] * d; }
    }
    const out = new Int16Array(n * 4);
    for (let i = 0; i < n; i++) {
      const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i), k = i * 3, s = nx * T[k] + ny * T[k + 1] + nz * T[k + 2];
      let x = T[k] - nx * s, y = T[k + 1] - ny * s, z = T[k + 2] - nz * s, r = Math.hypot(x, y, z);
      const fx = was.getX(i), fy = was.getY(i), fz = was.getZ(i), fw = was.getW(i);
      if (!(r > 1e-12)) { x = fx; y = fy; z = fz; r = Math.hypot(x, y, z) || 1; }              // (no picture there: as it was)
      x /= r; y /= r; z /= r;
      const up = (a, c, e, h) => ((ny * e - nz * c) * B[k] + (nz * a - nx * e) * B[k + 1] + (nx * c - ny * a) * B[k + 2]) * h, w = up(x, y, z, 1) < 0 ? -1 : 1;
      if (B[k] || B[k + 1] || B[k + 2]) { all++; if (x * fx + y * fy + z * fz < 0 || up(fx, fy, fz, fw) < 0) off++; }
      out[i * 4] = Math.round(x * 32767); out[i * 4 + 1] = Math.round(y * 32767); out[i * 4 + 2] = Math.round(z * 32767); out[i * 4 + 3] = w * 32767;
    }
    if (off * 50 <= all) return;
    g.setAttribute('tangent', new THREE.BufferAttribute(out, 4, true));
    changed++;
  });
  return changed;
}

// the body's skin meshes meet at the neck, wrists and ankles at duplicated vertices: each such vertex takes the mean of
// their normals, so the light runs over the seam. Answers how many vertices changed
export function weldSeams(THREE, root, {test = isSkin, tol = 1e-4} = {}) {
  const meshes = [];
  root.traverse(o => { if (o.isMesh && [].concat(o.material).some(test) && o.geometry?.getAttribute('normal')) meshes.push(o); });
  if (meshes.length < 2) return 0;
  const key = (x, y, z) => `${Math.round(x / tol)},${Math.round(y / tol)},${Math.round(z / tol)}`;
  const at = new Map(), v = new THREE.Vector3();
  meshes.forEach((o, mi) => {
    const p = o.geometry.getAttribute('position'), M = o.isSkinnedMesh ? o.bindMatrix : null;
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i), p.getZ(i));
      if (M) v.applyMatrix4(M);
      const k = key(v.x, v.y, v.z);
      let list = at.get(k);
      if (!list) at.set(k, list = []);
      list.push(mi, i);
    }
  });
  let changed = 0;
  const n = new THREE.Vector3(), sum = new THREE.Vector3();
  for (const list of at.values()) {
    if (list.length < 4) continue;
    let many = false;
    for (let j = 2; j < list.length; j += 2) if (list[j] !== list[0]) { many = true; break; }
    if (!many) continue;
    sum.set(0, 0, 0);
    for (let j = 0; j < list.length; j += 2) {
      const a = meshes[list[j]].geometry.getAttribute('normal'), i = list[j + 1];
      sum.add(n.set(a.getX(i), a.getY(i), a.getZ(i)).normalize());
    }
    if (sum.lengthSq() < 1e-8) continue;
    sum.normalize();
    for (let j = 0; j < list.length; j += 2) {
      const a = meshes[list[j]].geometry.getAttribute('normal');
      a.setXYZ(list[j + 1], sum.x, sum.y, sum.z);
      a.needsUpdate = true;
      changed++;
    }
  }
  return changed;
}

// the pictures of a model sent to the graphics card a few a frame (a big one alone), before the model is shown
export async function uploadTextures(renderer, root, slicer) {
  if (!renderer?.initTexture) return 0;
  const seen = new Set();
  root.traverse(o => { for (const m of [].concat(o.material || [])) for (const v of Object.values(m || {})) if (v?.isTexture && v.image) seen.add(v); });
  let n = 0;
  const sent = new Map(), kept = new Set();      // canvas -> its textures; those a failed upload still needs
  for (const t of seen) {
    const im = t.image, px = (im.naturalWidth || im.width || 0) * (im.naturalHeight || im.height || 0);
    if (px >= 1024 * 1024) await slicer.frame(); else await slicer.yield();
    try {
      renderer.initTexture(t); n++;
      if (im.getContext) { const l = sent.get(im); if (l) l.push(t); else sent.set(im, [t]); }
    } catch { kept.add(im); /* drawn as it comes, then */ }
  }
  // a picture made smaller for a phone (viewer3d.js shrinkTexture) is a canvas: let go once the card has it, as Safari
  // counts every canvas against the page. Only after every texture that shares it is sent: one sent later would be black
  for (const [im, l] of sent) {
    if (kept.has(im) || !im.width) continue;
    for (const t of l) t.userData.sgSize = [im.width, im.height];
    im.width = im.height = 0;
  }
  return n;
}

// the mean colour of a mesh's picture where its vertices are (linear, times the material's colour), read from the picture
// before the graphics card takes it. low: only the lowest share of the vertices (a head's neck). null: no picture
export function meanTone(THREE, o, low = 1) {
  const m = [].concat(o.material)[0], t = m?.map, im = t?.image, uv = o.geometry?.getAttribute(t?.channel ? `uv${t.channel}` : 'uv'), pos = o.geometry?.getAttribute('position');
  if (!im?.width || !uv || !pos || typeof document === 'undefined') return null;
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', {willReadFrequently: true});
  try { g.drawImage(im, 0, 0, N, N); } catch { return null; }
  const px = g.getImageData(0, 0, N, N).data, v = new THREE.Vector2(), p = new THREE.Vector3(), ys = new Float32Array(pos.count);
  c.width = c.height = 0;
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); if (o.bindMatrix) p.applyMatrix4(o.bindMatrix); ys[i] = p.y; }
  const cut = low < 1 ? ys.slice().sort()[Math.floor((pos.count - 1) * low)] : Infinity, sum = [0, 0, 0], one = new THREE.Color();
  t.updateMatrix();
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    if (ys[i] > cut) continue;
    v.fromBufferAttribute(uv, i).applyMatrix3(t.matrix);
    const x = Math.min(N - 1, Math.floor((v.x - Math.floor(v.x)) * N)), y = Math.min(N - 1, Math.floor((v.y - Math.floor(v.y)) * N)), k = ((t.flipY ? N - 1 - y : y) * N + x) * 4;
    one.setRGB(px[k] / 255, px[k + 1] / 255, px[k + 2] / 255, THREE.SRGBColorSpace);
    sum[0] += one.r; sum[1] += one.g; sum[2] += one.b; n++;
  }
  return n ? [sum[0] / n * m.color.r, sum[1] / n * m.color.g, sum[2] / n * m.color.b] : null;
}
// the same picture for another material. It is already on the graphics card, and may be gone from the page, so the copy must
// not count as a change of it
export function borrowMap(t) {
  const n = t.source.version, c = t.clone();
  t.source.version = n;
  c.userData = {...t.userData, sgCached: true};
  return c;
}
