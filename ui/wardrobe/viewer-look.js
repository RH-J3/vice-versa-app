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
const SCALP_VERT = 'attribute float sgscalp; varying float vSgScalp; attribute float sgbrow; varying float vSgBrow; varying vec3 vSgAt;\n';
export const NOISE = `
float sgNoise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  vec4 a = vec4( 0.0, 1.0, 0.0, 1.0 ) + dot( i, vec3( 1.0, 57.0, 113.0 ) ), h = a + vec4( 0.0, 0.0, 57.0, 57.0 );
  h.xy = a.xy; vec4 u = fract( sin( h ) * 43758.5453 ), v = fract( sin( h + 113.0 ) * 43758.5453 );
  vec2 x = mix( mix( u.xz, u.yw, f.x ), mix( v.xz, v.yw, f.x ), f.z );
  return mix( x.x, x.y, f.y );
}
`;
export const SCALP_HEAD = `
uniform vec3 sgScalpCol; varying float vSgScalp; uniform float sgBrow; varying float vSgBrow; uniform float sgEven; uniform float sgCrop; uniform vec2 sgFore; float sgHair = 0.0;
`;
// the colour of the skin there, in either light (viewer-coat.js has it from here)
export const SCALP_COLOUR = `
  sgHair = vSgScalp; float sgMost = 1.0;
  #ifdef USE_MAP
  { vec3 sgB = texture2D( map, vMapUv, 3.0 ).rgb, sgW = texture2D( map, vMapUv, 6.2 ).rgb; float sgD = saturate( dot( sgW - sgB, vec3( 0.2126, 0.7152, 0.0722 ) ) / max( 0.02, dot( sgW, vec3( 0.2126, 0.7152, 0.0722 ) ) ) - 0.03 ); sgB *= 1.0 - 0.9 * saturate( sgD * 3.0 ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuse * mix( sgB, sampledDiffuseColor.rgb, 0.3 ), sgBrow * smoothstep( 0.05, 0.3, vSgBrow ) ); }
  if ( sgEven > 0.0 ) {
    // the skin of many a face has its own hair painted on it, partings and all: how much darker than the forehead it is here
    float sgTop = log2( float( textureSize( map, 0 ).x ) ); const vec3 sgY = vec3( 0.2126, 0.7152, 0.0722 );
    vec3 sgClear = textureLod( map, sgFore, max( 0.0, sgTop - 5.0 ) ).rgb, sgSoft = textureLod( map, vMapUv, max( 0.0, sgTop - 5.5 ) ).rgb, sgHigh = textureLod( map, vec2( 0.5, 0.176 ), max( 0.0, sgTop - 5.0 ) ).rgb; float sgLit = max( 0.004, dot( sgClear, sgY ) );
    // (many a forehead is darker right under the hair: the scalp goes on from there, unless that is hair already)
    sgMost = 0.75 * max( 0.3 * sgLit, dot( sgHigh, sgY ) ); float sgPaint = min( sgLit, dot( sgHigh, sgY ) );
    sgClear = mix( sgClear, sgHigh, smoothstep( 0.62, 0.74, dot( sgHigh, sgY ) / sgLit ) ); sgLit = max( 0.004, dot( sgClear, sgY ) );
    float sgNear = smoothstep( 0.02, 0.07, vSgScalp ) * smoothstep( 0.2, 0.0, vSgBrow ), sgDark = dot( textureLod( map, vMapUv, max( 0.0, sgTop - 7.0 ) ).rgb, sgY ) / sgLit;
    // round a cropped cut it is of the cut's colour. Between the first hairs of a longer one the skin still shows
    float sgFull = saturate( ( vSgScalp - 0.08 ) / 0.92 ), sgOwn = step( sgEven, 1.5 );
    sgHair = max( mix( smoothstep( 0.4, 1.0, sgFull ), sgFull, sgCrop ), 0.92 * sgOwn * sgCrop * sgNear * smoothstep( 0.8, 0.45, sgDark ) );
    // painted for somebody else's haircut: it goes, all of it inside the hairline, and what is dark just outside
    if ( sgEven > 1.5 ) {
      // (is there any? The darkest of seven places a haircut covers tells: 0.75 of the forehead at most with paint, 0.8 at least without)
      const vec2 SG_SPOTS[ 7 ] = vec2[ 7 ]( vec2( 0.5, 0.03 ), vec2( 0.5, 0.09 ), vec2( 0.5, 0.125 ), vec2( 0.27, 0.2 ), vec2( 0.73, 0.2 ), vec2( 0.06, 0.35 ), vec2( 0.94, 0.35 ) );
      float sgLeast = 9.0; for ( int i = 0; i < 7; i ++ ) sgLeast = min( sgLeast, dot( textureLod( map, SG_SPOTS[ i ], max( 0.0, sgTop - 5.0 ) ).rgb, sgY ) );
      sgPaint = smoothstep( 0.84, 0.76, sgLeast / max( 0.004, sgPaint ) );
      float sgIn = smoothstep( 0.045, 0.075, vSgScalp ) * smoothstep( 0.05, 0.16, abs( sgDark - 1.0 ) ), sgRim = smoothstep( 0.004, 0.035, vSgScalp ) * smoothstep( 0.2, 0.0, vSgBrow ) * smoothstep( 0.98, 0.85, dot( sampledDiffuseColor.rgb, sgY ) / sgLit );
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuse * sgClear, sgPaint * max( sgIn, sgRim ) ); sgSoft = mix( sgSoft, sgClear, sgPaint );
    }
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuse * sgSoft, smoothstep( 0.02, 0.2, sgHair ) );
  }
  #endif
  // (between short hairs on their own heads skin is as grey as a shaved chin)
  if ( sgEven < 0.5 && sgCrop < 0.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) * vec3( 1.1, 0.98, 0.86 ), 0.75 * min( 1.0, sgHair * 2.2 ) );
  // (a crop is short hairs, near and far. Under longer hair the skin only gets darker: grey or fair roots made dark skin glow)
  vec3 sgRoots = sgScalpCol * mix( min( 1.0, min( sgMost, 0.6 * dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ) / max( 0.001, dot( sgScalpCol, vec3( 0.2126, 0.7152, 0.0722 ) ) ) ), 0.5 + 0.55 * sgNoise( vSgAt * 1500.0 ) + 0.45 * sgNoise( vSgAt * 620.0 + 5.0 ), sgCrop );
  diffuseColor.rgb = mix( diffuseColor.rgb, sgRoots, sgHair * mix( 0.86, 0.97, sgCrop ) );`;
const INSET_PROJECT = `#include <project_vertex>
  {
    float sgK = sgInset * ( sgInsetAll > 0.5 ? 1.0 : sginset );
    if ( sgK > 0.0 ) {
      vec4 sgQ = projectionMatrix * vec4( mvPosition.xyz + normalize( mvPosition.xyz ) * sgK, 1.0 );
      gl_Position.z = sgQ.z / sgQ.w * gl_Position.w;
    }
  }`;

// EXTRAS: the other people's files have two thin sheets over the eyes (the wet edge of the lids and the shade under them), which the
// game draws in a way of its own: drawn like the rest they are a white line across the eye. Taken out of a file, in place. So is the
// monster suit one man has round his body: it stood out of every shirt
const SPARE = /_0b220a0d$|^(6a7a1966cdaa912e|cc9b7ce66a920805)\//;
export function dropCaps(root) {
  const out = [];
  root.traverse(o => { if (o.isMesh && [].concat(o.material).every(m => SPARE.test(m?.name || ''))) out.push(o); });
  for (const o of out) o.removeFromParent();
  return out.length;
}

// EXTRAS: the picture of Jason's skin has a spot under the left of his neck where something was painted over: hard corners of light and
// dark skin that show in every open collar. box: where on the picture (0 to 1). It gets the colours round it, evened out between them
const SPOTS = [{of: /^84f9e7fa4e1f616d\//, box: [0.504, 0.4535, 0.5715, 0.5605]}];
export function mendSkin(root) {
  let n = 0;
  root.traverse(o => {
    for (const m of o.isMesh ? [].concat(o.material) : []) for (const {of, box} of SPOTS) {
      const map = of.test(m?.name || '') && m.map, im = map && map.image;
      if (!im?.width || map.source.data !== im || map.source.sgMended) continue;
      const c = document.createElement('canvas'), W = c.width = im.width, H = c.height = im.height, g = c.getContext('2d', {willReadFrequently: true});
      const x = Math.round(box[0] * W) - 1, y = Math.round(box[1] * H) - 1, w = Math.round(box[2] * W) + 1 - x, h = Math.round(box[3] * H) + 1 - y;
      try { g.drawImage(im, 0, 0); mend(g, x, y, w, h); } catch { continue; }
      map.image = c; map.source.sgMended = true; map.needsUpdate = true; n++;
    }
  });
  return n;
}
// the inside of a piece of a picture made anew from its rim: every dot ends up as the middle of the four beside it
function mend(g, x, y, w, h) {
  const d = g.getImageData(x, y, w, h), px = d.data;
  for (let k = 0; k < 3; k++) {
    const v = new Float32Array(w * h);
    let sum = 0, rim = 0;
    for (let i = 0; i < v.length; i++) { v[i] = px[i * 4 + k]; const a = i % w, b = i / w | 0; if (!a || !b || a === w - 1 || b === h - 1) { sum += v[i]; rim++; } }
    for (let b = 1; b < h - 1; b++) v.fill(sum / rim, b * w + 1, b * w + w - 1);
    for (let t = 0; t < 120; t++) for (let b = 1; b < h - 1; b++) for (let i = b * w + 1; i < b * w + w - 1; i++) v[i] += 1.9 * ((v[i - 1] + v[i + 1] + v[i - w] + v[i + w]) / 4 - v[i]);
    for (let b = 1; b < h - 1; b++) for (let i = b * w + 1; i < b * w + w - 1; i++) px[i * 4 + k] = v[i];
  }
  g.putImageData(d, x, y);
}

// EXTRAS: the picture of a garment that comes in many colours can be a key and not a colour: white where the first dye goes, pure magenta
// for the second. Times the dye it made pink clouds and a glaring patch under the arm. Such a picture is full of red and blue all
// over and has a good part of pure magenta: only its light and dark are kept, so the garment has the colour it is sold in
const KEY = 64;
export function unkey(root) {
  let n = 0;
  root.traverse(o => {
    for (const m of o.isMesh ? [].concat(o.material) : []) {
      const map = m?.map, im = map?.image;
      if (!im?.width || map.source.data !== im || map.source.sgMended) continue;
      const paint = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(im, 0, 0, w, h); return {c, g, d: g.getImageData(0, 0, w, h)}; };
      try {
        const px = paint(KEY, KEY).d.data; let key = 0, other = 0;
        for (let i = 0; i < px.length; i += 4) { if (px[i] < 180 || px[i + 2] < 180) other++; else if (px[i + 1] < 50) key++; }
        if (key < KEY || other > KEY) continue;                  // (of 4,096 dots: 1.6 in a hundred)
        const {c, g, d} = paint(im.width, im.height), q = d.data;
        for (let i = 0; i < q.length; i += 4) q[i] = q[i + 1] = q[i + 2] = Math.max(q[i], q[i + 1], q[i + 2]);
        g.putImageData(d, 0, 0);
        map.image = c; map.source.sgMended = true; map.needsUpdate = true; n++;
      } catch { /* a picture that can't be read stays */ }
    }
  });
  return n;
}

// EXTRAS: two of the files have no normals for their head (all but a few look down) and its triangles turned after them: a face full of holes. A
// head has every triangle wound one way on the skin's picture, that tells which way each one goes. The normals are made from them
function newNormals(THREE, o) {
  const g = o.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv'), I = g.index, [v, a, b] = [0, 1, 2].map(() => new THREE.Vector3());
  if (!n || !uv || !I) return false;
  let same = 0, all = 0;
  for (let i = 97; i < n.count; i += 97) { all++; same += Math.abs(n.getX(i) - n.getX(i - 97)) + Math.abs(n.getY(i) - n.getY(i - 97)) + Math.abs(n.getZ(i) - n.getZ(i - 97)) < 0.01; }
  if (same * 2 < all) return false;
  const at = new Map(), sum = Array.from({length: p.count}, (_, i) => { const k = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`; return at.get(k) || at.set(k, new THREE.Vector3()).get(k); });      // (corners at one place share theirs)
  for (let t = 0; t < I.count; t += 3) {
    const i = I.getX(t); let j = I.getX(t + 1), k = I.getX(t + 2);
    if ((uv.getX(j) - uv.getX(i)) * (uv.getY(k) - uv.getY(i)) > (uv.getY(j) - uv.getY(i)) * (uv.getX(k) - uv.getX(i))) { [j, k] = [k, j]; I.setX(t + 1, j); I.setX(t + 2, k); }
    v.fromBufferAttribute(p, i); a.fromBufferAttribute(p, j).sub(v).cross(b.fromBufferAttribute(p, k).sub(v));
    for (const c of [i, j, k]) sum[c].add(a);
  }
  sum.forEach((q, i) => { v.copy(q).normalize(); n.setXYZ(i, v.x, v.y, v.z); });
  n.needsUpdate = I.needsUpdate = true;
  return true;
}
// EXTRAS: what lies inside a head came through the skin of some faces as a black speck beside the nose. The gum over the upper teeth ends
// in a rim that nobody ever sees, eight millimetres high: down and in with it. And the walls of the nose, seen from behind: a head is
// drawn from outside only. Answers how many corners it moved
export function closeFace(THREE, root) {
  const v = new THREE.Vector3(), back = new THREE.Matrix4(); let n = 0;
  root.traverse(o => {
    const m = [].concat(o.material || [])[0], p = o.isSkinnedMesh && o.geometry?.getAttribute?.('position');
    if (p && /_379efcef$/.test(m?.name || '')) { m.side = THREE.FrontSide; m.shadowSide = THREE.DoubleSide; newNormals(THREE, o); }
    if (!p || !isSkin(m) || !m.aoMap || o.geometry.userData.sgTucked) return;
    const at = Array.from({length: p.count}, (_, i) => v.fromBufferAttribute(p, i).applyMatrix4(o.bindMatrix).toArray()), rim = Math.max(...at.map(c => c[1])) - 0.008;
    back.copy(o.bindMatrix).invert();
    at.forEach(([x, y, z], i) => { if (y > rim) { v.set(x * 0.95, rim + (y - rim) * 0.2, z - 0.004).applyMatrix4(back); p.setXYZ(i, v.x, v.y, v.z); n++; } });
    p.needsUpdate = true; o.geometry.userData.sgTucked = true;
  });
  return n;
}

// EXTRAS: the two eyeballs of a mesh, from the points on them: [the left one's middle and radius, the right one's], in the
// place the files have them (metres)
export function eyeballs(THREE, o) {
  const p = o.geometry.getAttribute('position'), v = new THREE.Vector3(), at = o.bindMatrix || new THREE.Matrix4();
  return [1, -1].map(side => {
    // a ball through many points: x2 + y2 + z2 = 2ax + 2by + 2cz + d, by least squares
    const A = Array.from({length: 4}, () => new Float64Array(5));
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(at);
      if (v.x * side <= 0) continue;
      const r = [2 * v.x, 2 * v.y, 2 * v.z, 1, v.lengthSq()];
      for (let a = 0; a < 4; a++) for (let b = 0; b < 5; b++) A[a][b] += r[a] * r[b];
    }
    for (let a = 0; a < 4; a++) {
      let k = a; for (let b = a + 1; b < 4; b++) if (Math.abs(A[b][a]) > Math.abs(A[k][a])) k = b;
      [A[a], A[k]] = [A[k], A[a]];
      if (Math.abs(A[a][a]) < 1e-12) return new THREE.Vector4(side * 0.03, 0.65, 0.085, 0.014);
      for (let b = 0; b < 4; b++) if (b !== a) { const f = A[b][a] / A[a][a]; for (let c = a; c < 5; c++) A[b][c] -= f * A[a][c]; }
    }
    const [x, y, z, d] = A.map((r, i) => r[4] / r[i]);
    return new THREE.Vector4(x, y, z, Math.sqrt(Math.max(0, d + x * x + y * y + z * z)));
  });
}

// EXTRAS: a person's eyes and mouth, moved to where that face has them. The files give all the men one man's eyes, and everybody one mouth, at
// one place; lids and lips are up to a centimetre from there, so eyes stared or sank behind their lids and teeth came through
// lips. to: the middle of the left ball, of the right one, how far the mouth goes (nine numbers in metres, npc-more.json sits)
export function seat(THREE, root, to) {
  const v = new THREE.Vector3(), back = new THREE.Matrix4(); let moved = 0;
  if (to?.length === 9) root.traverse(o => {
    const m = [].concat(o.material || [])[0], p = o.isSkinnedMesh && o.geometry?.getAttribute?.('position'), eye = /_89a1cf72$/.test(m?.name || '');
    if (!p || !(eye || (isSkin(m) && m.aoMap))) return;
    const by = eye ? eyeballs(THREE, o).map((b, i) => [to[i * 3] - b.x, to[i * 3 + 1] - b.y, to[i * 3 + 2] - b.z]) : [to.slice(6), to.slice(6)], out = new Float32Array(p.count * 3);
    back.copy(o.bindMatrix).invert();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.bindMatrix); const d = by[v.x > 0 ? 0 : 1]; v.set(v.x + d[0], v.y + d[1], v.z + d[2]).applyMatrix4(back).toArray(out, i * 3); }
    o.geometry.setAttribute('position', new THREE.BufferAttribute(out, 3));                                // (the files' whole numbers have no room for a step)
    o.geometry.boundingBox = o.geometry.boundingSphere = null; moved++;
  });
  return moved;
}

// EXTRAS: the iris in another colour than its picture's, for the small preview and Simple quality (viewer-coat.js has it in its eyes). hue: hueOf
export function tintIris(THREE, root, hue) {
  root.traverse(o => { for (const m of o.isMesh ? [].concat(o.material) : []) {
    if (!hue || !/_89a1cf72$/.test(m?.name || '')) continue;
    const was = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (sh, r) => {
      was.call(m, sh, r);
      sh.uniforms.sgIrisHue = {value: hue.map(x => new THREE.Vector3(...x))};
      sh.fragmentShader = 'uniform vec3 sgIrisHue[ 5 ];\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  { float sgR = length( vMapUv - 0.499 ), sgF = clamp( ( sgR - 0.085 ) / 0.028, 0.0, 3.999 ); int sgI = int( sgF ); if ( sgR > 0.09 && sgR < 0.212 ) diffuseColor.rgb *= mix( sgIrisHue[ sgI ], sgIrisHue[ sgI + 1 ], fract( sgF ) ); }`);
    };
    m.customProgramCacheKey = () => key() + 'iris';
    m.needsUpdate = true;
  } });
}

// (where Vice Studio finds that colour: ../studio-direct.js)
export function keepIris(root, U) { root.traverse(o => { for (const m of o.isMesh ? [].concat(o.material) : []) if (/_89a1cf72$/.test(m?.name || '')) m.userData.sgIris = U.sgIrisHue; }); }

// one piece's uniforms, shared by all its materials: fade (1 shown), fadeSide (0 fades in as fade goes 0 to 1, 1 fades
// out), rim (the glow colour, black for none)
// inset: how far under other pieces it is drawn (metres, viewer.js sets it from the game's layer masks)
export function pieceUniforms(THREE, {scalp = false} = {}) {
  return {...(scalp ? {sgScalpCol: {value: new THREE.Color(0.02, 0.014, 0.01)}, sgBrow: {value: 0}, sgEven: {value: 0}, sgCrop: {value: 0}, sgFore: {value: new THREE.Vector2()}, sgIrisHue: {value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3(1, 1, 1))}} : {}), sgFade: {value: 1}, sgFadeSide: {value: 0}, sgRim: {value: new THREE.Color(0, 0, 0)}, sgInset: {value: 0}};
}
// the skin's wrap width per colour channel (red light travels furthest)
export const SKIN_WRAP = Object.freeze([0.3, 0.14, 0.1]);
export const COAT_WRAP = Object.freeze([0.2, 0.13, 0.1]);      // (EXTRAS: the same under lamps with a size, which soften an edge themselves)
// EXTRAS: what the players' own skin and eyes are in the game against the files' pictures of them (measured on pictures of the game).
// body: the skin below the neck, and how high that is (metres); iris: at five places from the pupil out
export const OWN = Object.freeze({lucia: {body: [1, 0.88, 0.84, 0.47], iris: null}, jason: {body: [1, 1, 1, 0.57], iris: null}});
// these or, for one of the game's people, their eyes (C.hue), into the uniforms of a body (U) and the skin's of the view
export function ownColours(THREE, U, who, C, body) {
  const own = C.npc ? null : OWN[who], hue = C.hue || own?.iris;
  U.sgEven.value = C.npc ? (C.paint ? 2 : 1) : 0;                                  // (2: the hair painted on the skin is somebody else's)
  U.sgIrisHue.value = [0, 1, 2, 3, 4].map(i => new THREE.Vector3(...(hue?.[i] || [1, 1, 1])));
  body?.set(...(own?.body || [1, 1, 1, 0]));
}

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
      for (const k of ['sgScalpCol', 'sgBrow', 'sgEven', 'sgCrop', 'sgFore']) sh.uniforms[k] = U[k];
      sh.vertexShader = SCALP_VERT + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vSgScalp = sgscalp; vSgBrow = sgbrow;
  #ifdef USE_SKINNING
  vSgAt = ( bindMatrix * vec4( position, 1.0 ) ).xyz;
  #else
  vSgAt = position;
  #endif`);
      f = `varying vec3 vSgAt;${NOISE}${SCALP_HEAD}` + f.replace('#include <map_fragment>', `#include <map_fragment>\n${SCALP_COLOUR}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, 1.0, min( 1.0, sgHair * 3.0 ) );').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  material.specularColor *= 1.0 - 0.9 * min( 1.0, sgHair * 3.0 ); material.specularF90 *= 1.0 - 0.9 * min( 1.0, sgHair * 3.0 );');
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
  m.customProgramCacheKey = () => (skin ? (U.sgScalpCol ? 'sgwdx-skin-3s' : 'sgwdx-skin-2') : 'sgwdx-2');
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
const OVER = 60;                                               // EXTRAS: as thick as hair lies on a full head (covered)
// attr, near and full: the brows' own (BROW), which marks the skin of the brows the same way
export const BROW = Object.freeze({near: 0.02, full: 3});
// EXTRAS: where the hair of a head ends. All heads of the game share the places on the picture of their skin, and the hair painted there
// stops at the same line on each: how far down that is, in 256ths of the picture, at every 64th of its width from the left edge to the
// middle (the right half is the same the other way round). hairline(who)(u, v): how far inside it a place is, in metres, less than nothing outside
const LINE = Object.freeze({lucia: [137, 137, 137, 137, 137, 136, 134, 132, 129, 112, 82, 76, 74, 75, 76, 79, 82, 86, 81, 74, 70, 63, 56, 49, 44, 42, 40, 39, 39, 40, 40, 39, 39],
  jason: [137, 136, 136, 136, 134, 134, 132, 128, 120, 91, 79, 74, 72, 72, 72, 75, 79, 85, 83, 74, 69, 64, 57, 43, 38, 38, 38, 38, 37, 37, 37, 37, 37]}), ACROSS = 0.47;
export function hairline(who) {
  const at = LINE[who] || LINE.jason, n = at.length - 1, w = 0.5 / n;
  return (u, v) => {
    const x = Math.min(u, 1 - u), k = Math.min(n - 1, Math.max(0, Math.floor(x / w))), y = (at[k] + (at[k + 1] - at[k]) * (x / w - k)) / 256;
    let near = 1;
    for (let i = 0; i < n; i++) {
      const a = x - i * w, b = v - at[i] / 256, h = (at[i + 1] - at[i]) / 256, t = Math.max(0, Math.min(1, (a * w + b * h) / (w * w + h * h)));
      near = Math.min(near, Math.hypot(a - t * w, b - t * h));
    }
    return ACROSS * (v < y ? near : -near);
  };
}
// the same for the corners of a mesh, by the picture its material has: inside(i), or null without one
export function insideOf(THREE, o, line) {
  const uv = o.geometry?.getAttribute('uv'), map = [].concat(o.material)[0]?.map, v = new THREE.Vector2();
  if (!uv || !map?.matrix) return null;
  if (map.matrixAutoUpdate !== false) map.updateMatrix?.();
  return i => { v.fromBufferAttribute(uv, i).applyMatrix3(map.matrix); return line(v.x, v.y); };
}
// crop: how much of a cropped cut it is, 0 to 1 (covered); fore: for one of the game's people, whose own cut may be painted on the skin:
// takes the place of the forehead in the skin's picture, and the attribute says how near the hair a corner is as well (its lowest twelfth);
// line: the hairline, when what is painted is somebody else's cut: then that twelfth says how far inside it a corner is. whole: hair goes
// all the way to it, also where the strands start further back (a woman's; some men's cuts leave the temples or the sides bare)
export function scalpShade(THREE, root, roots, {attr = 'sgscalp', near = SCALP.near, full = SCALP.full, crop = 0, fore = null, line = null, whole = false} = {}) {
  let hits = 0;
  // (most: hair cut to the skin only shades it so far, however thick it grows)
  const soft = roots.filter(r => r.most < 1), n = roots.some(r => r.points.length), at = sown(soft.length ? roots.filter(r => !(r.most < 1)) : roots, near), thin = soft.length ? sown(soft.map(r => ({...r, scale: (r.scale ?? 1) / full})), near) : null, cap = soft.reduce((m, r) => Math.max(m, r.most), 0), laid = roots.filter(r => r.over && !crop).map(({over, scale = 1}) => ({points: over, scale: scale * over.step})), over = laid.length && sown(laid, 0.008);
  const v = new THREE.Vector3();
  root.traverse(o => {
    const a = o.isSkinnedMesh && o.geometry?.getAttribute(attr), p = o.geometry?.getAttribute('position');
    if (!a || !p) return;
    let any = false;
    const part = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      let w = 0;
      if (n) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.bindMatrix);
        w = at(v.x, v.y, v.z);
      }
      part[i] = Math.min(1, w / full);
      if (thin) part[i] = Math.max(part[i], cap * Math.min(1, thin(v.x, v.y, v.z)));
    }
    if (crop || fore || over) covered(THREE, o, part, crop, fore, over, line, whole);
    for (let i = 0; i < p.count; i++) {
      const s = Math.round(255 * part[i]);
      if (s) hits++;
      if (a.array[i] !== s) { a.array[i] = s; any = true; }
    }
    if (any) a.needsUpdate = true;
  });
  return hits;
}

// EXTRAS: points strewn in space, asked how thick they lie round one: each counts as much as its scale, less the further off it is,
// none from `near` on
function sown(lists, near) {
  const grid = new Map(), key = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0, C = near;
  for (const {points, scale = 1} of lists) for (let i = 0; i < points.length; i += 3) {
    const k = key(Math.floor(points[i] / C), Math.floor(points[i + 1] / C), Math.floor(points[i + 2] / C));
    let l = grid.get(k); if (!l) grid.set(k, l = []);
    l.push(points[i], points[i + 1], points[i + 2], scale);
  }
  return (px, py, pz) => {
    const x = Math.floor(px / C), y = Math.floor(py / C), z = Math.floor(pz / C);
    let w = 0;
    for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) {
      const l = grid.get(key(x + dx, y + dy, z + dz));
      if (l) for (let j = 0; j < l.length; j += 4) { const d = Math.hypot(l[j] - px, l[j + 1] - py, l[j + 2] - pz); if (d < C) w += (1 - d / C) * l[j + 3]; }
    }
    return w;
  };
}

// EXTRAS: how much of these points is on the skin of the head under root, 0 to 1 (a braid is made of short hairs too, few of them there)
export function onSkin(THREE, root, points, {near = 0.006, most = 1500} = {}) {
  const v = new THREE.Vector3(), cells = new Map(), key = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0, at = x => Math.floor(x / near), n = points.length / 3, step = Math.max(1, Math.ceil(n / most));
  root.traverse(o => {
    const p = o.isSkinnedMesh && o.geometry?.getAttribute('sgscalp') && o.geometry.getAttribute('position');
    for (let i = 0; p && i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.bindMatrix); const k = key(at(v.x), at(v.y), at(v.z)); (cells.get(k) || cells.set(k, []).get(k)).push(v.x, v.y, v.z); }
  });
  let on = 0, all = 0;
  for (let i = 0; i < n; i += step) {
    const x = points[i * 3], y = points[i * 3 + 1], z = points[i * 3 + 2];
    let hit = false;
    for (let a = -1; a < 2 && !hit; a++) for (let b = -1; b < 2 && !hit; b++) for (let c = -1; c < 2 && !hit; c++) {
      const l = cells.get(key(at(x) + a, at(y) + b, at(z) + c)) || [];
      for (let j = 0; j < l.length && !hit; j += 3) hit = (l[j] - x) ** 2 + (l[j + 1] - y) ** 2 + (l[j + 2] - z) ** 2 < near * near;
    }
    all++; if (hit) on++;
  }
  return all ? on / all : 0;
}
// three whole numbers (up to 65,535 either way) as one, for a Map to be asked for
export const cellOf = (x, y, z) => ((x + 65536) * 131072 + (y + 65536)) * 131072 + (z + 65536);
// the corners of a mesh of skin as covered() needs them, worked out once per file: where they are, which are one, and what joins them
const skins = new WeakMap();
function skinOnce(THREE, o) {
  // corners in one place are one: the picture's seams cut the mesh there
  const g = o.geometry, p = g.getAttribute('position'), idx = g.index.array, n = p.count, now = `${p.version}|${o.bindMatrix.elements.join()}`;
  let k = skins.get(g);
  if (k?.now === now) return k;
  const v = new THREE.Vector3(), P = new Float32Array(n * 3), one = new Uint32Array(n), at = new Map();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(o.bindMatrix).toArray(P, i * 3);
    const w = cellOf(Math.round(v.x * 2e4), Math.round(v.y * 2e4), Math.round(v.z * 2e4)), first = at.get(w);
    if (first === undefined) at.set(w, i);
    one[i] = first ?? i;
  }
  const edges = [], up = Array.from({length: n}, () => []);
  for (let t = 0; t + 2 < idx.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const x = one[idx[t + a]], y = one[idx[t + b]];
    if (x === y) continue;
    edges.push(x, y); up[x].push(y); up[y].push(x);
  }
  const long = new Float32Array(edges.length / 2);
  for (let e = 0; e < long.length; e++) { const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3; long[e] = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); }
  skins.set(g, k = {now, P, one, edges, up, long});
  return k;
}
// EXTRAS: a cropped cut covers the top of a head whole. Its file has few strands there, or none in some places (the game paints
// them on the skin): from a little inside the hairline on, all of it is hair. part: what scalpShade found for each corner of a
// mesh, 0 to 1, raised in place, on the skin that faces up; by: how much.
// Longer hair combed back leaves skin without roots under it, which shows from the front, where one looks along the hair. over
// tells how thick it lies at a spot: inside the hairline (gaps of 2 cm in it don't count) that skin is dark too
export function covered(THREE, o, part, by, fore = null, over = null, line = null, whole = false) {
  const g = o.geometry, p = g.getAttribute('position'), nor = g.getAttribute('normal'), idx = g.index?.array, n = p.count;
  if (!idx || !nor || !part.some(x => x > 0.3)) return;
  const v = new THREE.Vector3(), {P, one, edges, up, long} = skinOnce(THREE, o);
  // the bare skin: the largest piece of it is the face and the neck, any other is a hole in the cut
  const seen = new Uint8Array(n);
  const largest = free => {
    let most = [];
    seen.fill(0);
    for (let i = 0; i < n; i++) {
      if (one[i] !== i || seen[i] || !free(i)) continue;
      const all = [i]; seen[i] = 1;
      for (let q = 0; q < all.length; q++) for (const j of up[all[q]]) if (!seen[j] && free(j)) { seen[j] = 1; all.push(j); }
      if (all.length > most.length) most = all;
    }
    return most;
  };
  const bare = largest(i => part[i] < 0.3);
  const farFrom = (is, turns) => {                             // how far each corner is from these, over the skin (metres)
    const far = new Float32Array(n).fill(1);
    for (const i of is) far[i] = 0;
    for (let turn = 0; turn < turns; turn++) for (let e = 0; e < long.length; e++) { const a = edges[e * 2], b = edges[e * 2 + 1]; if (far[a] + long[e] < far[b]) far[b] = far[a] + long[e]; else if (far[b] + long[e] < far[a]) far[a] = far[b] + long[e]; }
    return far;
  };
  const s = THREE.MathUtils.smoothstep, turn = new THREE.Matrix3().getNormalMatrix(o.bindMatrix), hair = [];
  for (let i = 0; i < n; i++) if (one[i] === i && part[i] >= 0.3) hair.push(i);
  if (by) { const far = farFrom(bare, 9); for (let i = 0; i < n; i++) part[i] = Math.max(part[i], by * s(far[one[i]], 0.005, 0.015) * s(v.fromBufferAttribute(nor, i).applyMatrix3(turn).normalize().y, 0.1, 0.45)); }
  if (over) {
    const near = farFrom(hair, 9), far = farFrom(largest(i => near[i] > 0.012), 16);
    for (let i = 0; i < n; i++) if (part[i] < 0.95 && far[one[i]] > 0.012) part[i] = Math.max(part[i], 0.95 * s(far[one[i]], 0.012, 0.02) * Math.min(1, over(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) / OVER));
  }
  const uv = fore && g.getAttribute('uv'), map = [].concat(o.material)[0]?.map, inside = line && insideOf(THREE, o, line);
  if (!uv) return;
  // where the paint of another cut goes, a parting would be as light as the face: short hairs grow there as well
  if (inside && !by) {
    const near = whole ? null : farFrom(hair, 9), off = whole ? null : farFrom(largest(i => near[i] > 0.012), 16);
    for (let i = 0; i < n; i++) part[i] = Math.max(part[i], 0.72 * (whole ? 1 : s(off[one[i]], 0.012, 0.022)) * s(inside(i), 0.002, 0.01));
  } else {
    // on their own face: a bare spot in the middle of the hair, no wider than a thumb (a bald crown stays bald)
    const near = farFrom(hair, 9), off = farFrom(largest(i => near[i] > 0.012), 16);
    for (let i = 0; i < n; i++) part[i] = Math.max(part[i], 0.97 * s(off[one[i]], 0.012, 0.022) * (1 - s(near[one[i]], 0.013, 0.02)));
  }
  const far = farFrom(hair, 14);
  let top = -Infinity, front = -1;
  for (let i = 0; i < n; i++) top = Math.max(top, P[i * 3 + 1]);
  // (longer hair: not in front of the ears below the eyes, where a beard may be painted that is there)
  // (on the forehead the first hairs painted reach further down than beside the ears, where the beard begins)
  const out = i => { const y = 0.009 * s(P[i * 3 + 1], top - 0.09, top - 0.07); return s(inside(i), -0.014 - y, -0.004 - y); };
  for (let i = 0; i < n; i++) part[i] = 0.08 * (inside ? 0.5 * (out(i) + s(inside(i), -0.012, 0.002)) : (1 - s(far[one[i]], 0.02, 0.032)) * Math.max(by, s(P[i * 3 + 1], top - 0.13, top - 0.105), s(-P[i * 3 + 2], 0.015, 0.03))) + 0.92 * part[i];
  for (let i = 0; i < n; i++) if (Math.abs(P[i * 3]) < 0.012 && Math.abs(P[i * 3 + 1] - top + 0.066) < 0.008 && (front < 0 || P[i * 3 + 2] > P[front * 3 + 2])) front = i;
  if (front >= 0) { if (map?.matrixAutoUpdate) map.updateMatrix(); fore.fromBufferAttribute(uv, front); if (map?.matrix) fore.applyMatrix3(map.matrix); }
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

// the colour of a mesh's picture where its vertices are (linear, times the material's colour), read from the picture before
// the graphics card takes it. low: the mean of only the lowest share of the vertices (a head's neck). Without it the middle one
// of them all, so that a body's tattoos and palms don't count. null: no picture
export function toneOf(THREE, o, low = 1) {
  const m = [].concat(o.material)[0], t = m?.map, im = t?.image, uv = o.geometry?.getAttribute(t?.channel ? `uv${t.channel}` : 'uv'), pos = o.geometry?.getAttribute('position');
  if (!im?.width || !uv || !pos || typeof document === 'undefined') return null;
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', {willReadFrequently: true});
  try { g.drawImage(im, 0, 0, N, N); } catch { return null; }
  const px = g.getImageData(0, 0, N, N).data, v = new THREE.Vector2(), p = new THREE.Vector3(), ys = new Float32Array(pos.count);
  c.width = c.height = 0;
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); if (o.bindMatrix) p.applyMatrix4(o.bindMatrix); ys[i] = p.y; }
  const cut = low < 1 ? ys.slice().sort()[Math.floor((pos.count - 1) * low)] : Infinity, all = [0, 1, 2].map(() => new Float32Array(pos.count)), one = new THREE.Color();
  t.updateMatrix();
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    if (ys[i] > cut) continue;
    v.fromBufferAttribute(uv, i).applyMatrix3(t.matrix);
    const x = Math.min(N - 1, Math.floor((v.x - Math.floor(v.x)) * N)), y = Math.min(N - 1, Math.floor((v.y - Math.floor(v.y)) * N)), k = ((t.flipY ? N - 1 - y : y) * N + x) * 4;
    one.setRGB(px[k] / 255, px[k + 1] / 255, px[k + 2] / 255, THREE.SRGBColorSpace);
    all[0][n] = one.r; all[1][n] = one.g; all[2][n++] = one.b;
  }
  const of = a => (low < 1 ? a.reduce((s, x) => s + x, 0) / n : a.subarray(0, n).sort()[n >> 1]);
  return n ? [of(all[0]) * m.color.r, of(all[1]) * m.color.g, of(all[2]) * m.color.b] : null;
}
// the same picture for another material. It is already on the graphics card, and may be gone from the page, so the copy must
// not count as a change of it
export function borrowMap(t) {
  const n = t.source.version, c = t.clone();
  t.source.version = n;
  c.userData = {...t.userData, sgCached: true};
  return c;
}
