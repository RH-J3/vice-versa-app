// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): the light on Lucia and Jason. A person looks real or not by how softly the light falls and
// by where it doesn't reach: under the chin, in the bend of an arm, behind a strap. A plain 3D light is a point far away
// with one hard shadow, or none, and its sky is the same from every side.
//
// Here every light of a mood is a real lamp with a size: a large soft one at the front, the ceiling, the window behind.
// Each is drawn as a few small lamps spread over it, up to MAX in all, and every one of them casts a shadow:
// - A LAMP'S SHADOW is a picture of the character as the lamp sees them (how far off they are), all of them side by side
//   in one large picture, the map. It holds the distance bent by an exponential, and its square, so it can be blurred
//   like any picture and read once (exponential variance shadow maps, Lauritzen 2008): soft, no grain, no crawling dots,
//   and one look-up a lamp, which a phone or an old laptop does as well.
// - IT IS MADE ONLY WHEN NEEDED: a few lamps a frame while the character breathes or turns, none while they stand still.
//   The lamps look only at the part of the body in view, so a face gets shadows as fine as its size asks for.
// - THE LAMPS TURN WITH THE VIEW (the room stands still, the character turns: den.js).
// The materials (viewer-look.js, viewer-hair.js) read the lamps through the uniforms U and the shader text below.
// three.js comes in as an argument.
export const MAX = 16;
// the map: SIDE wide, 1.75 times as high. Four large places (the main lamp's), then twelve small ones: [x, y, side], in
// shares of its width
export const SIDE = Object.freeze({hd: 2048, web: 1536, phone: 1024});
const TALL = 1.75, PLACES = [];
for (let i = 0; i < 4; i++) PLACES.push([(i % 2) / 2, (i >> 1) / 2, 0.5]);
for (let i = 0; i < 12; i++) PLACES.push([(i % 4) / 4, 1 + (i >> 2) / 4, 0.25]);
const WARP = 5.4;                        // how strongly the distance is bent: the most a half float holds (e^(2 x 5.4))

// what a shader needs to ask for a lamp. sgLampLit: .x how much of its light arrives, .y how far under the first surface
// the point lies, in metres (light goes a little way into hair and skin)
export const PARS = `
#define SG_LAMPS ${MAX}
uniform int sgLampN; uniform float sgAmb; uniform float sgLampOff;
uniform highp vec4 sgLampDir[ SG_LAMPS ]; uniform highp vec4 sgLampCol[ SG_LAMPS ]; uniform highp vec4 sgLampA[ SG_LAMPS ]; uniform highp vec4 sgLampB[ SG_LAMPS ]; uniform highp vec4 sgLampC[ SG_LAMPS ]; uniform highp vec4 sgLampR[ SG_LAMPS ];
uniform highp sampler2D sgLampMap;
vec2 sgLampLit( int i, vec3 p ) {
  highp vec4 q = vec4( p, 1.0 ), R = sgLampR[ i ];
  highp vec2 u = vec2( dot( sgLampA[ i ], q ), dot( sgLampB[ i ], q ) );
  if ( u.x < R.x || u.y < R.y || u.x > R.z || u.y > R.w ) return vec2( 1.0, 0.0 );
  highp float z = clamp( dot( sgLampC[ i ], q ), -1.0, 1.0 ), w = exp( ${WARP} * z );
  highp vec2 m = textureLod( sgLampMap, u, 0.0 ).rg;
  highp float d = w - m.x;
  if ( d <= 0.0 ) return vec2( 1.0, 0.0 );
  highp float v = max( m.y - m.x * m.x, 0.0006 * w * w );
  return vec2( smoothstep( 0.1, 1.0, v / ( v + d * d ) ), max( 0.0, z - log( max( m.x, 1e-3 ) ) / ${WARP} ) * sgLampCol[ i ].w );
}
`;
// for three.js's own lit materials, after its lights. sgOpen: how much of the light around reaches this point. sgClear: the
// same for what the surface mirrors: whether the lamps that way are seen from here (the side of a nose doesn't mirror the
// window behind the cheek). SG_THRU( v ): the light a shadow lets through (viewer-look.js)
export const LOOP = `
float sgOpen = 1.0, sgClear = 1.0;
#if defined( RE_Direct )
{
  vec3 sgBack = reflect( - geometryViewDir, geometryNormal ); float sgSeen = 0.03, sgOf = 0.03;
  float sgAll = 0.0, sgGot = 0.0, sgR4 = pow2( pow2( material.roughness ) ), sgR0 = material.roughness;
  vec3 sgP = - vViewPosition + nonPerturbedNormal * sgLampOff;
  for ( int i = 0; i < SG_LAMPS; i ++ ) {
    if ( i >= sgLampN ) break;
    vec4 sgD = sgLampDir[ i ], sgC = sgLampCol[ i ];
    float sgK = dot( sgC.rgb, vec3( 0.3333 ) );
    vec2 sgL = sgLampLit( i, sgP );
    sgAll += sgK; sgGot += sgK * sgL.x;
    float sgNear = exp( 6.0 * ( dot( sgBack, sgD.xyz ) - 1.0 ) ); sgOf += sgNear; sgSeen += sgNear * sgL.x;
    directLight.direction = sgD.xyz; directLight.visible = true; directLight.color = sgC.rgb * SG_THRU( sgL );
    material.roughness = min( 1.0, sqrt( sqrt( sgR4 + sgD.w * sgD.w ) ) );
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
  material.roughness = sgR0;
  if ( sgAll > 0.0 ) sgOpen = sgGot / sgAll;
  sgClear = sgSeen / sgOf;
}
#endif
`;
export const AFTER = `
#if defined( RE_IndirectDiffuse )
iblIrradiance *= sgAmb * sgOpen;
#endif
#if defined( RE_IndirectSpecular )
radiance *= mix( 0.55, 1.0, sgOpen ) * mix( 0.15, 1.0, sgClear );
#endif
`;

export const CAST_END = `float sgW = exp( ${WARP} * clamp( vD, - 1.0, 1.0 ) ); gl_FragColor = vec4( sgW, sgW * sgW, 0.0, 1.0 );`;
const CAST_VS = `#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float sgDeep; varying float vD; varying vec2 vU;
void main() {
  vU = uv;
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vD = - mvPosition.z / sgDeep;
}`;
const CAST_FS = `varying float vD; varying vec2 vU;
#ifdef SG_CUT
uniform sampler2D map; uniform float cut;
#endif
void main() {
  #ifdef SG_CUT
  if ( texture2D( map, vU ).a < cut ) discard;
  #endif
  ${CAST_END}
}`;
const FULL = 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
// a soft disc 2.5 dots wide, in four pairs of looks (each between two dots, so the card blends them). part: the share of
// the picture that was drawn; lo, hi: its first and last dot, so nothing from beyond comes in
const BLUR = `uniform highp sampler2D src; uniform vec2 dir, part, lo, hi; varying vec2 vU;
highp vec2 at( vec2 u ) { return textureLod( src, clamp( u, lo, hi ), 0.0 ).rg; }
void main() {
  vec2 u = vU * part;
  highp vec2 s = at( u ) * 0.1610;
  s += ( at( u + dir * 1.4403 ) + at( u - dir * 1.4403 ) ) * 0.2655;
  s += ( at( u + dir * 3.3636 ) + at( u - dir * 3.3636 ) ) * 0.1232;
  s += ( at( u + dir * 5.2922 ) + at( u - dir * 5.2922 ) ) * 0.0308;
  gl_FragColor = vec4( s, 0.0, 1.0 );
}`;
// the floor: only the shade of who stands on it. The lamps' shadows, and round each shoe what it takes from the light of
// the whole room: all but black in the crack under its edge, gone a hand's width away
const FLOOR_VS = 'varying vec3 vP; varying vec2 vU, vW; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ), p = viewMatrix * w; vP = p.xyz; vW = w.xz; vU = uv - 0.5; gl_Position = projectionMatrix * p; }';
const FLOOR_FS = `#include <common>
${PARS}
uniform float dark; uniform vec3 up; uniform vec4 sole[ 2 ]; uniform vec2 press; varying vec3 vP; varying vec2 vU, vW;
float under( vec4 s, float k ) {
  vec2 a = vW - s.xy, e = s.zw - s.xy; float d = max( length( a - e * clamp( dot( a, e ) / max( dot( e, e ), 1e-6 ), 0.0, 1.0 ) ) - 0.03, 0.0 );
  return 1.0 - k * ( 0.7 * exp( - d / 0.024 ) + 0.28 * exp( - d * d / 0.022 ) );
}
void main() {
  float a = 0.0, b = 0.0;
  for ( int i = 0; i < SG_LAMPS; i ++ ) {
    if ( i >= sgLampN ) break;
    float c = max( dot( sgLampDir[ i ].xyz, up ), 0.0 ) * dot( sgLampCol[ i ].rgb, vec3( 0.3333 ) );
    if ( c <= 0.0 ) continue;
    a += c * sgLampLit( i, vP ).x; b += c;
  }
  float lit = ( 1.0 - dark * ( 1.0 - a / max( b, 1e-4 ) ) ) * under( sole[ 0 ], press.x ) * under( sole[ 1 ], press.y );
  gl_FragColor = vec4( 0.0, 0.0, 0.0, ( 1.0 - lit ) * ( 1.0 - smoothstep( 0.3, 0.5, length( vU ) ) ) );
}`;

const frac = x => x - Math.floor(x), still = () => {};
const cross = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], unit = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); };
// one light of a mood: {c: colour, e: strength, az, el: where from (degrees, as lighting.js), r: half its width as the
// character sees it (degrees), n: how many lamps it is drawn with, blur: how soft a shadow's edge is at least (metres),
// big: the main one, whose shadows are the finest}. Answers its lamps' directions; spin: another even spread each time
export function spread(lobe, spin = 0) {
  const n = Math.max(1, lobe.n | 0), out = [], a = lobe.az * Math.PI / 180, e = lobe.el * Math.PI / 180, d = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  const u = unit(cross(Math.abs(d[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], d)), v = cross(d, u), cap = 1 - Math.cos((lobe.r || 0) * Math.PI / 180);
  for (let j = 0; j < n; j++) {
    const k = n === 1 && !spin ? 0 : frac((j + 0.5 + spin * 0.618034) / n), ct = 1 - k * cap, st = Math.sqrt(Math.max(0, 1 - ct * ct)), p = Math.PI * 2 * (j * 0.618034 + 0.12 + spin * 0.381966);
    out.push(unit([0, 1, 2].map(i => d[i] * ct + (u[i] * Math.cos(p) + v[i] * Math.sin(p)) * st)));
  }
  return out;
}

export function createLamps(THREE, renderer, {phone = false, hd = true} = {}) {
  const W = Math.min(renderer.capabilities.maxTextureSize >> 1, SIDE[phone ? 'phone' : hd ? 'hd' : 'web']), H = W * TALL, most = W / 2;
  const own = [], keep = o => (own.push(o), o), v4 = () => Array.from({length: MAX}, () => new THREE.Vector4());
  const two = {type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false};
  const map = keep(new THREE.WebGLRenderTarget(W, H, {...two, depthBuffer: false})), draw = keep(new THREE.WebGLRenderTarget(most, most, {...two, depthBuffer: true})), half = keep(new THREE.WebGLRenderTarget(most, most, {...two, depthBuffer: false}));
  map.scissorTest = draw.scissorTest = true;
  const U = {sgLow: {value: new THREE.Vector3(1, 0, 1)}, sgKey: {value: new THREE.Vector4(0, 0, 1, 0.088)}, sgLampN: {value: 0}, sgAmb: {value: 0.3}, sgLampOff: {value: 0.002}, sgLampDir: {value: v4()}, sgLampCol: {value: v4()}, sgLampA: {value: v4()}, sgLampB: {value: v4()}, sgLampC: {value: v4()}, sgLampR: {value: v4()}, sgLampMap: {value: map.texture}};
  const deep = {value: 1}, res = new THREE.Vector2(512, 512);   // half the distance a lamp's picture spans; its size
  // ---- what casts: the body, the clothes and the hair, each drawn plainly
  const cast = (defines, uniforms = {}) => keep(new THREE.ShaderMaterial({vertexShader: CAST_VS, fragmentShader: CAST_FS, side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false, defines, uniforms: {sgDeep: deep, ...uniforms}}));
  const solid = cast({}), cuts = new WeakMap();
  function plain(m) {
    if (!m || m.visible === false || (m.transparent && m.opacity < 0.6)) return null;                          // (glass)
    const k = m.alphaTest > 0 && m.map ? m.alphaTest : m.transparent && m.map ? 0.5 : 0;
    if (!k) return solid;
    let c = cuts.get(m);
    if (!c) cuts.set(m, c = cast({SG_CUT: 1}, {map: {value: null}, cut: {value: 0.5}}));
    c.uniforms.map.value = m.map; c.uniforms.cut.value = k;
    return c;
  }
  let hair = () => null;                                // the material a strand mesh casts with (viewer-hair.js), or null
  function casters(roots) {
    const out = [];
    for (const r of roots) r?.traverseVisible(o => {
      if (!o.isMesh || !o.geometry || o.userData.sgNoCast) return;
      const m = o.userData.sgHair ? hair(o) : Array.isArray(o.material) ? o.material.map(x => plain(x) || solid) : plain(o.material);
      out.push([o, o.material, m]);
    });
    return out;
  }
  // ---- the lamps
  const lamps = [];                                     // {at: [x, y, z] in the room, c: [r, g, b], place, blur, seen: when its shadow was last made, ...}
  let lobes = [], turn = 0, spin = 0, clock = 1, gain = 1, most16 = MAX;
  // ---- a mood's lights as lamps. most: how many the machine takes (the light stays as strong with fewer)
  function set(list = lobes, most2 = most16) {
    lobes = list; most16 = most2;
    const want = list.reduce((s, l) => s + Math.max(1, l.n | 0), 0), k = Math.min(1, most16 / want);
    lamps.length = 0;
    let small = 4, large = 0;
    for (const l of [...list].sort((a, b) => !!b.big - !!a.big)) {
      const c = new THREE.Color(l.c), n = Math.max(1, Math.round((l.n | 0) * k)), own2 = {...l, n};
      for (let j = 0; j < n; j++) {
        const place = l.big && large < 4 ? large++ : small < PLACES.length ? small++ : large < 4 ? large++ : -1;
        if (place < 0) break;
        // a lamp is as wide as the share of the light it stands for: a highlight on leather is one soft patch, not n dots
        lamps.push({j, lobe: own2, place, c: [c.r, c.g, c.b].map(x => x * l.e / n), wide: Math.max(0.03, (l.r || 0) * Math.PI / 180 / Math.sqrt(n) * 0.5), blur: l.blur || 0.012, seen: 0});
      }
    }
    aim();
    U.sgLampN.value = 0; stale = lamps.length;
  }
  let key = null;                                       // the main light's middle, in the room
  function aim() { const big = lobes.find(l => l.big) || lobes[0]; key = big ? spread({...big, n: 1})[0] : null; let was = null, dirs = null; for (const l of lamps) { if (l.lobe !== was) { was = l.lobe; dirs = spread(l.lobe, spin); } l.at = dirs[l.j]; } }
  // ---- one lamp's shadow. V: the part of the character in view: {o: its middle, r, u, f: three axes, s: half its size along each}
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;
  const quad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2))), flat = new THREE.Camera(); quad.frustumCulled = false; flat.matrixWorldAutoUpdate = false;
  const blur = quad.material = keep(new THREE.ShaderMaterial({vertexShader: FULL, fragmentShader: BLUR, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    uniforms: {src: {value: null}, dir: {value: new THREE.Vector2()}, part: {value: new THREE.Vector2()}, lo: {value: new THREE.Vector2(0.5 / most, 0.5 / most)}, hi: {value: new THREE.Vector2()}}}));
  const L = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), UP = new THREE.Vector3(), far = new THREE.Color(); far.r = Math.exp(WARP); far.g = Math.exp(2 * WARP); far.b = 0;
  function look(l, V, roots) {
    const cs = Math.cos(turn), sn = Math.sin(turn), [x, y, z] = l.at;
    L.set(x * cs + z * sn, y, z * cs - x * sn);
    if (Math.abs(L.y) > 0.95) UP.set(0, 0, 1); else UP.set(0, 1, 0);
    X.crossVectors(UP, L).normalize(); Y.crossVectors(L, X);
    const size = a => Math.abs(a.dot(V.r)) * V.s.x + Math.abs(a.dot(V.u)) * V.s.y + Math.abs(a.dot(V.f)) * V.s.z;
    const p = PLACES[l.place], room = Math.round(p[2] * W), hx = size(X), hy = size(Y), hz = size(L) + 0.02, pad = 7;
    // one dot of its picture: as fine as its place allows, no finer than its blur needs
    const dot = Math.max(l.blur / 2.5, 2 * Math.max(hx, hy) / (room - 2 * pad)), w = Math.min(room, Math.ceil(2 * hx / dot) + 2 * pad), h = Math.min(room, Math.ceil(2 * hy / dot) + 2 * pad), ex = w * dot / 2, ey = h * dot / 2;
    // (what stands between the lamp and the part in view casts as well, however far it is: three metres are looked over)
    cam.left = -ex; cam.right = ex; cam.top = ey; cam.bottom = -ey; cam.near = -hz - 3; cam.far = hz; cam.updateProjectionMatrix();
    cam.matrixWorld.makeBasis(X, Y, L).setPosition(V.o); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    res.set(w, h); deep.value = hz;
    draw.viewport.set(0, 0, w, h); draw.scissor.set(0, 0, w, h);
    renderer.setRenderTarget(draw); renderer.setClearColor(far, 1); renderer.clear(true, true, false);
    for (const r of roots) renderer.render(r, cam);
    const B = blur.uniforms, px = Math.round(p[0] * W), py = Math.round(p[1] * W);
    B.part.value.set(w / most, h / most); B.hi.value.set((w - 0.5) / most, (h - 0.5) / most);
    B.src.value = draw.texture; B.dir.value.set(1 / most, 0); half.viewport.set(0, 0, w, h); renderer.setRenderTarget(half); renderer.render(quad, flat);
    B.src.value = half.texture; B.dir.value.set(0, 1 / most); map.viewport.set(px, py, w, h); map.scissor.set(px, py, w, h); renderer.setRenderTarget(map); renderer.render(quad, flat);
    // where a point of the world falls in it: across, up, and how deep (-1 nearest the lamp, 1 furthest)
    const row = (a, k, add) => new THREE.Vector4(a.x * k, a.y * k, a.z * k, add - k * a.dot(V.o));
    l.A = row(X, 1 / (dot * W), (px + w / 2) / W); l.B = row(Y, 1 / (dot * H), (py + h / 2) / H); l.C = row(L, -1 / hz, 0);
    l.R = [(px + 1) / W, (py + 1) / H, (px + w - 1) / W, (py + h - 1) / H]; l.deep = hz; l.dot = dot; l.dir = (l.dir || new THREE.Vector3()).copy(L); l.seen = ++clock;
  }
  // before a frame: the lamps whose shadow is old are made again (the oldest first, at most budget of them), and all of
  // them put in this camera's space. moved: the character is not as it was the last time. Answers how many were made
  let last = '', stale = 0;
  function frame(roots, camera, V, {budget = 2, moved = false} = {}) {
    if (!lamps.length) return 0;
    let n = 0;
    if (V) {
      const key = [turn.toFixed(3), spin, ...V.o.toArray(), ...V.s.toArray(), V.r.x, V.r.z].map(x => (typeof x === 'number' ? x.toFixed(2) : x)).join();
      if (moved || key !== last) { last = key; stale = lamps.length; }
      const todo = lamps.some(l => !l.seen) ? lamps.length : Math.min(stale, budget);
      if (todo > 0) {
        const s = {t: renderer.getRenderTarget(), c: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), auto: renderer.autoClear, sh: renderer.shadowMap.autoUpdate}, list = casters(roots);
        renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
        // the bones are worked out once for all of them, not once a lamp
        const bones = new Set(list.map(([o]) => o.skeleton).filter(Boolean)), on = roots.filter(Boolean), auto = on.map(r => r.matrixWorldAutoUpdate);
        for (const r of on) { r.updateWorldMatrix(true, false); r.updateMatrixWorld(); r.matrixWorldAutoUpdate = false; }
        for (const b of bones) { b.update(); b.update = still; }
        for (const [o, , m] of list) { if (m) o.material = m; else o.visible = false; }
        try {
          const old = [...lamps].sort((a, b) => a.seen - b.seen);
          for (; n < todo; n++) look(old[n], V, on);
        } finally {
          for (const b of bones) delete b.update;
          on.forEach((r, i) => { r.matrixWorldAutoUpdate = auto[i]; });
          for (const [o, m, k] of list) { o.material = m; if (!k) o.visible = true; }
          renderer.setRenderTarget(s.t); renderer.setClearColor(s.c, s.a); renderer.autoClear = s.auto; renderer.shadowMap.autoUpdate = s.sh;
        }
        stale = Math.max(0, stale - n);
        U.sgLampN.value = lamps.length;
        U.sgLampOff.value = Math.min(0.003, Math.max(0.0006, Math.min(...lamps.map(l => l.dot || 1)) * 1.2));
      }
    }
    into(camera);
    return n;
  }
  // the lamps hang at the height of a head: whoever stands there is darker towards the floor. low: [the share of the light
  // that is left, from which height down, up to which height there is all of it], in the files' own space. Seen from close
  // by there is none of it: whoever looks at a shoe wants to see it
  let low = null;
  function sink(camera, e) {
    const seen = 2 * Math.tan((camera.fov || 30) * Math.PI / 360) * Math.hypot(e[12], e[14]) / (camera.zoom || 1), k = THREE.MathUtils.smoothstep(seen, 0.6, 1.2);
    if (low) U.sgLow.value.set(1 - (1 - low[0]) * k, low[1], low[2]); else U.sgLow.value.set(1, 0, 1);
  }
  const dv = new THREE.Vector3(), put = (r, e, out) => out.set(r.x * e[0] + r.y * e[1] + r.z * e[2], r.x * e[4] + r.y * e[5] + r.z * e[6], r.x * e[8] + r.y * e[9] + r.z * e[10], r.x * e[12] + r.y * e[13] + r.z * e[14] + r.w);
  function into(camera) {
    const e = camera.matrixWorld.elements;
    sink(camera, e);
    if (key) { const cs = Math.cos(turn), sn = Math.sin(turn); dv.set(key[0] * cs + key[2] * sn, key[1], key[2] * cs - key[0] * sn).transformDirection(camera.matrixWorldInverse); U.sgKey.value.set(dv.x, dv.y, dv.z, 0.088); }
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      if (!l.seen) continue;
      dv.copy(l.dir).transformDirection(camera.matrixWorldInverse);
      U.sgLampDir.value[i].set(dv.x, dv.y, dv.z, l.wide);
      U.sgLampCol.value[i].set(l.c[0] * gain, l.c[1] * gain, l.c[2] * gain, l.deep);
      put(l.A, e, U.sgLampA.value[i]); put(l.B, e, U.sgLampB.value[i]); put(l.C, e, U.sgLampC.value[i]);
      U.sgLampR.value[i].set(...l.R);
    }
  }
  // ---- the floor
  const floor = keep(new THREE.ShaderMaterial({uniforms: {...U, dark: {value: 0.5}, up: {value: new THREE.Vector3(0, 1, 0)}, sole: {value: [new THREE.Vector4(), new THREE.Vector4()]}, press: {value: new THREE.Vector2()}}, vertexShader: FLOOR_VS, fragmentShader: FLOOR_FS, transparent: true, depthWrite: false, toneMapped: false}));
  const floorNow = (r, s, c) => { floor.uniforms.up.value.set(0, 1, 0).transformDirection(c.matrixWorldInverse); floor.uniforms.dark.value = floor.opacity; };
  // where the two shoes stand: bones by name, y: the floor's height
  const at = new THREE.Vector3(), to = new THREE.Vector3();
  function stand(bones, y) {
    ['L', 'R'].forEach((side, i) => {
      const foot = bones?.get(`SKEL_${side}_Foot`), toe = bones?.get(`SKEL_${side}_Toe0`), k = i ? 'y' : 'x';
      if (!foot || !toe) { floor.uniforms.press.value[k] = 0; return; }
      at.setFromMatrixPosition(foot.matrixWorld); to.setFromMatrixPosition(toe.matrixWorld);
      floor.uniforms.press.value[k] = Math.max(0, Math.min(1, 1.35 - (to.y - y) / 0.12));      // (a foot in the air leaves none)
      floor.uniforms.sole.value[i].set(at.x - (to.x - at.x) * 0.25, at.z - (to.z - at.z) * 0.25, to.x + (to.x - at.x) * 0.4, to.z + (to.z - at.z) * 0.4);
    });
  }
  return {U, map, res, deep, floor, floorNow, stand, set, frame, into, get lamps() { return lamps; }, get waiting() { return stale; }, get spun() { return spin; }, get angle() { return turn; },
    set hair(f) { hair = f; }, set gain(g) { gain = g; }, set low(l) { low = l; }, turn(a) { turn = a; },
    // the still picture: each time the lamps sit elsewhere on the light they stand for, so the average is one smooth light
    spin(i) { if (i !== spin) { spin = i; aim(); } },
    dispose() { for (const o of own.splice(0)) o.dispose(); }};
}
