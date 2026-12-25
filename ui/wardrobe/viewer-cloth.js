// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): what clothes are made of. Most of the game's garments share a few plain models: near-white
// pictures, folds in the normal map, one roughness and a preset colour. The threads themselves are not in the files, so a
// pair of jeans, a tank top and a leather jacket came out of the same smooth plastic. Here each piece gets its fabric:
// - WHICH ONE: from the garment's name (denim, leather, knit, satin...), else from its kind (a T-shirt is jersey);
// - ITS SIZE: from the model itself (how many metres one step of its picture covers), so a thread is a thread's width on
//   a sock and on a coat;
// - ITS LOOK: small repeating scans (Poly Haven, CC0; ../cloth/, made by tools/cloth/make.py) of how high the threads
//   stand and how light they are, turned into bumps once on the graphics card. Skin has one too: its pores.
// Only the fabrics on screen are fetched. viewer-look.js draws with them; three.js comes in as an argument.

const HERE = new URL('../cloth/', import.meta.url).href;
// size: metres across one tile; deep: how high the threads stand, in dots of the picture (both from tools/cloth/make.py)
// bump, tone: how much of the scan's relief and of its light and dark shows; fuzz: light caught by loose fibres at the
// edge; rough: how matt; spec: how much of the plain shine a surface like this keeps; wash: worn and faded (denim; 2:
// bleached all over, in veins); of: the fabric whose scan it takes
const F = (size, deep, bump, tone, fuzz, rough, spec, wash = 0, of = '') => Object.freeze({size, deep, bump, tone, fuzz, rough, spec, wash, of});
export const FABRICS = Object.freeze({
  denim: F(0.2729, 0.469, 1.5, 0.95, 0.30, 0.88, 0.2, 1), denimdark: F(0.2702, 0.504, 1.5, 0.9, 0.30, 0.88, 0.2, 0.8), acid: F(0.2729, 0.469, 1.5, 0.95, 0.30, 0.88, 0.2, 2, 'denim'),
  jersey: F(0.2636, 0.214, 1.8, 0.7, 0.55, 0.92, 0.16), heather: F(0.2906, 0.991, 0.8, 0.8, 0.55, 0.92, 0.16),
  poplin: F(0.291, 0.234, 1.4, 0.7, 0.30, 0.82, 0.22), linen: F(0.2707, 0.542, 1.5, 0.9, 0.35, 0.9, 0.18),
  stretch: F(0.2646, 0.153, 1.5, 0.5, 0.18, 0.5, 0.45), fleece: F(0.2735, 0.538, 1.2, 0.8, 0.85, 0.96, 0.1),
  knit: F(0.2664, 0.865, 1.6, 0.9, 0.8, 0.95, 0.1), canvas: F(0.137, 1.43, 0.7, 0.8, 0.3, 0.9, 0.18),
  leather: F(0.3, 0.285, 2.6, 0.5, 0, 0.42, 1), suede: F(0.2852, 0.442, 1.4, 0.8, 0.9, 0.97, 0.08),
  velvet: F(0.2842, 1.099, 0.6, 0.7, 1.6, 0.85, 0.15), satin: F(0.2632, 0.141, 1.3, 0.4, 0, 0.34, 0.4),
  wool: F(0.2701, 0.758, 1.1, 0.9, 0.6, 0.93, 0.14), cord: F(0.2664, 1.932, 1.0, 0.9, 0.6, 0.94, 0.14),
  skin: F(0.02, 1.801, 0.5, 0.5, 0, 0, 1),
});
// by name first, in this order; then by kind (data.js SUBS), then by the part of the body
const NAMED = [
  [/denim|jean/i, 'denim'], [/suede|nubuck/i, 'suede'], [/leather|biker|moto\b|croc|snake|patent|pleather/i, 'leather'], [/velvet|velour/i, 'velvet'],
  [/corduroy|\bcords?\b/i, 'cord'], [/satin|silk|sequin|cocktail|slip dress|kimono|robe/i, 'satin'], [/knit|sweater|cardigan|beanie|crochet|cashmere|turtleneck|jumper/i, 'knit'],
  [/wool|tweed|herringbone|blazer|suit\b|slacks|peacoat|overcoat|vest(?!.*(bullet|tactical))/i, 'wool'], [/hoodie|sweat|fleece|jogger|lounge/i, 'fleece'],
  [/linen|guayabera|cuban|resort/i, 'linen'], [/nylon|windbreaker|track|swim|bikini|sport|gym|legging|yoga|spandex|compression|running|basketball|football|puffer|bomber|tights|stocking|lycra|mesh|thong|\bbra\b|rash/i, 'stretch'],
  [/cargo|chino|khaki|canvas|work|carpenter|twill|utility|tactical|overall|coverall|camo|field|parka|denim/i, 'canvas'], [/heather|marl|melange/i, 'heather'],
  [/flannel|plaid|oxford|poplin|button|dress shirt|blouse|pinstripe/i, 'poplin'], [/\btee\b|t-shirt|tank|crop|henley|polo|ringer|baby ?doll/i, 'jersey']];
const KIND = {tshirt: 'jersey', tank: 'jersey', shirt: 'poplin', sweat: 'fleece', hoodie: 'fleece', jacket: 'canvas', gilet: 'stretch', corset: 'satin', armour: 'canvas', trousers: 'canvas', shorts: 'canvas', skirt: 'canvas',
  leggings: 'stretch', dress: 'jersey', jumpsuit: 'jersey', costume: 'jersey', boots: 'leather', socks: 'jersey', hat: 'canvas', mask: '', wrap: 'jersey', bra: 'stretch', undies: 'stretch', swim: 'stretch', gloves: 'leather', bag: 'canvas', neckwear: 'satin'};
const PART = {top: 'jersey', outer: 'canvas', bottom: 'canvas', full: 'jersey', gloves: 'leather', hat: 'canvas'};
const NONE = new Set(['jewellery', 'glasses', 'hair']);
export function fabricOf(item) {
  if (!item) return '';
  if (NONE.has(item.cat) || ['neck', 'watch', 'bracelet', 'glasses', 'hair'].includes(item.part)) return '';
  const n = String(item.name || '');
  if (/denim|jean/i.test(n) && item.part !== 'feet' && /acid|bleach|snow ?wash/i.test(item.colour || '')) return 'acid';
  if (n) for (const [re, f] of NAMED) if (re.test(n)) return item.part === 'feet' && f !== 'leather' && f !== 'suede' ? '' : f;
  return (item.sub in KIND ? KIND[item.sub] : PART[item.part]) || '';
}
// rings, chains and bangles whose file says nothing of metal: gold, silver and steel by their colour (cords, beads and
// rubber stay as they are). c: its colour, in the light's own numbers
export function isMetal(item, c) {
  if (item?.cat !== 'jewellery' && !['neck', 'bracelet', 'ears', 'ring', 'watch'].includes(item?.part)) return false;
  const top = Math.max(c.r, c.g, c.b), low = Math.min(c.r, c.g, c.b);
  return top > 0.18 && (top - low < top * 0.25 || (c.r >= c.g && c.g > c.b && c.g > c.r * 0.45));
}
// metres one step of a mesh's picture covers: the middle of all its faces, by area. Kept with the shape
export function metresPerUv(g) {
  const kept = g?.userData?.sgPerUv;
  if (kept) return kept;
  const p = g?.getAttribute?.('position'), u = g?.getAttribute?.('uv'), ix = g?.index;
  let out = 1;
  if (p && u) {
    const n = Math.floor((ix ? ix.count : p.count) / 3), step = Math.max(1, Math.floor(n / 1500)), a = [];
    const at = k => (ix ? ix.getX(k) : k);
    for (let t = 0; t < n; t += step) {
      const i = at(t * 3), j = at(t * 3 + 1), k = at(t * 3 + 2);
      const x1 = p.getX(j) - p.getX(i), y1 = p.getY(j) - p.getY(i), z1 = p.getZ(j) - p.getZ(i), x2 = p.getX(k) - p.getX(i), y2 = p.getY(k) - p.getY(i), z2 = p.getZ(k) - p.getZ(i);
      const area = Math.hypot(y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2), uv = Math.abs((u.getX(j) - u.getX(i)) * (u.getY(k) - u.getY(i)) - (u.getY(j) - u.getY(i)) * (u.getX(k) - u.getX(i)));
      if (area > 1e-10 && uv > 1e-10) a.push([Math.sqrt(area / uv), area]);
    }
    a.sort((x, y) => x[0] - y[0]);
    let half = a.reduce((s, x) => s + x[1], 0) / 2;
    for (const [m, w] of a) { half -= w; if (half <= 0) { out = m; break; } }
  }
  out = Math.min(400, Math.max(0.05, out));
  if (g?.userData) g.userData.sgPerUv = out;
  return out;
}

// ---- the tiles, one set for each renderer: slopes in red and green, lightness in blue, with every smaller size made
const sets = new WeakMap();
const QUAD = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const MAKE = `uniform sampler2D src; uniform float deep; uniform int n;
float H(ivec2 p) { return texelFetch(src, ivec2((p.x + n) % n, n + (p.y + n) % n), 0).r; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 v = normalize(vec3((H(p - ivec2(1, 0)) - H(p + ivec2(1, 0))) * deep * .5, (H(p - ivec2(0, 1)) - H(p + ivec2(0, 1))) * deep * .5, 1.));
  gl_FragColor = vec4(v.xy * .5 + .5, texelFetch(src, p, 0).r, 1.);
}`;
export function tiles(THREE, renderer) {
  let S = sets.get(renderer);
  if (S) return S;
  const made = new Map(), got = new Map();
  const flat = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); flat.needsUpdate = true;
  async function make(name) {
    const f = FABRICS[name], {picture} = await import('../room.js'), img = await picture(THREE, `${HERE}${name}.webp`, 1);
    img.generateMipmaps = false; img.minFilter = img.magFilter = THREE.NearestFilter;
    if (S.gone) { img.dispose(); throw new Error('gone'); }
    const n = img.image.width, rt = new THREE.WebGLRenderTarget(n, n, {depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy())});
    const m = new THREE.ShaderMaterial({uniforms: {src: {value: img}, deep: {value: f.deep}, n: {value: n}}, vertexShader: QUAD, fragmentShader: MAKE, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending});
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), scene = new THREE.Scene(), was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    mesh.frustumCulled = false; scene.add(mesh); renderer.shadowMap.autoUpdate = false;
    try { renderer.setRenderTarget(rt); renderer.render(scene, new THREE.Camera()); } finally { renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto; }
    mesh.geometry.dispose(); m.dispose(); img.image.close?.(); img.dispose();
    made.set(name, rt);
    return rt.texture;
  }
  S = {flat, gone: false,
    // the tile, now if it is here, else the flat one and a word when it has come
    get(name, then) {
      if (!FABRICS[name]) return flat;
      const rt = made.get(name);
      if (rt) return rt.texture;
      let p = got.get(name);
      if (!p) { got.set(name, p = make(name)); p.catch(() => {}); }
      if (then) p.then(then, () => {});
      return flat;
    },
    waiting: () => [...got.keys()].filter(k => !made.has(k)).length,
    dispose() { S.gone = true; for (const r of made.values()) r.dispose(); made.clear(); flat.dispose(); sets.delete(renderer); }};
  sets.set(renderer, S);
  return S;
}
