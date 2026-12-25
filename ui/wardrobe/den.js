// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): the dressing room at night, where the character editor stands Lucia and Jason: an open
// closet full of clothes, a lamp in the corner, the street's neon through the blinds. Built and lit by script
// (tools/room/den.py), its light kept in three pictures, so a phone draws it as easily as a desktop.
//
// THE CHARACTER TURNS, THE ROOM STANDS. Dragging the view turns the camera; the room, its lamps and its reflections
// turn with it, so the closet is always behind whoever is dressed and the light falls the way it does in a fitting room.
//
// IT IS DRAWN AS A PICTURE BEHIND THE CHARACTER, made again only when the camera moves: the room itself, then a lens
// that is sharp where the character stands and soft further off (a face is taken with the closet melting behind it),
// then the glow round the lamps.
const HERE = new URL('../dressing/', import.meta.url).href, X = [-4.4, 4.4], Z = [-2.6, 5.4];
const files = {};
export function load(THREE, small) {
  const s = small ? '-s' : '';
  return files[s] ||= import('../room.js').then(R => {
    const get = (n, a) => R.picture(THREE, HERE + n + '.webp', a);
    return Promise.all([R.unzip(HERE + 'room.gz'), get('floor', small ? 4 : 12), get('shell' + s, 8), get('props' + s, 8), R.parts]);
  }).catch(e => { delete files[s]; throw e; });
}
const VS = 'varying vec2 vU; varying float vZ; void main() { vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vZ = -p.z; gl_Position = projectionMatrix * p; }';
const FULL = 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 1., 1.); }';
// the lens: every point spreads over a disc as large as it is out of focus; nothing sharp bleeds into what lies behind it.
// Each look takes in as much of the picture as lies between it and the next one (a smaller copy of it), so a thin bright
// line melts away and doesn't come back as many faint ones
const LENS = `uniform sampler2D src; uniform vec2 px; uniform float focus, lens, most, step0; varying vec2 vU;
float disc(float z) { return min(abs(1. / focus - 1. / max(z, .05)) * lens, most); }
void main() {
  float own = disc(texture2D(src, vU).a), n = 1., r = sqrt(step0), wide = max(0., log2(6.2832 * step0) * .5 - .5);
  vec4 c = textureLod(src, vU, clamp(log2(max(own, 1.)) - 1., 0., wide)); vec3 sum = c.rgb;
  for (float a = 0.; r < most && n < 140.; a += 2.39996323) {
    vec4 s = textureLod(src, vU + vec2(cos(a), sin(a)) * px * r, min(wide, log2(max(r, 1.)))); float d = disc(s.a); if (s.a > c.a) d = min(d, own * 2.);
    sum += mix(sum / n, s.rgb, smoothstep(r - .5, r + .5, d)); n += 1.; r += step0 / r;
  }
  gl_FragColor = vec4(sum / n, 1.);
}`;
const HOT = 'uniform sampler2D src; varying vec2 vU; void main() { vec3 c = texture2D(src, vU).rgb; gl_FragColor = vec4(max(c - .8, 0.), 1.); }';
const SHOW = `uniform sampler2D src, hot; uniform vec4 part; uniform vec2 hx; uniform float glow, dim; uniform vec2 calm; varying vec2 vU;
vec3 soft(vec2 u, float l) { vec2 d = hx * exp2(l) * .5; return (textureLod(hot, u + d, l).rgb + textureLod(hot, u - d, l).rgb + textureLod(hot, u + vec2(d.x, -d.y), l).rgb + textureLod(hot, u + vec2(-d.x, d.y), l).rgb) * .25; }
void main() {
  vec2 u = vU * part.zw + part.xy, q = u - .5;
  vec3 c = texture2D(src, u).rgb + (soft(u, 1.) * .5 + soft(u, 2.) * .45 + soft(u, 3.) * .4 + soft(u, 4.) * .35 + soft(u, 5.) * .3) * glow;
  c = max(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, calm.x), 0.) * calm.y;
  gl_FragColor = vec4(c * dim * (1. - .55 * dot(q, q)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function make(THREE, renderer, [buf, floorT, shellT, propsT, parts]) {
  const P = parts(THREE, buf), scene = new THREE.Scene(), G = new THREE.Group(), k = {value: P.scale * 1.35}, lamps = {value: 0}, own = [];
  scene.add(G);
  const keep = o => (own.push(o), o);
  const lit = map => keep(new THREE.ShaderMaterial({uniforms: {map: {value: map}, k}, vertexShader: VS, blending: THREE.NoBlending, toneMapped: false,
    fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 vU; varying float vZ; void main() { vec3 c = texture2D(map, vU).rgb; gl_FragColor = vec4(c * c * c * k, vZ); }'}));
  const add = (g, m) => { const o = new THREE.Mesh(keep(g), m); o.frustumCulled = false; G.add(o); return o; };
  add(P.shell, lit(shellT)); add(P.props, lit(propsT));
  const f = new THREE.PlaneGeometry(X[1] - X[0], Z[1] - Z[0]); f.rotateX(-Math.PI / 2); f.translate(0, 0, (Z[0] + Z[1]) / 2);
  add(f, lit(floorT));
  // the lamps: all but white where the light is white, their own colour where it is a neon tube; at their full strength
  // only in the picture that lights the character (lamps = 1)
  add(P.lamps, keep(new THREE.ShaderMaterial({uniforms: {lamps}, side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false,
    vertexShader: 'attribute vec3 color; varying vec3 vC; varying float vZ; void main() { vC = color; vec4 p = modelViewMatrix * vec4(position, 1.); vZ = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float lamps; varying vec3 vC; varying float vZ; void main() { float t = max(vC.r, max(vC.g, vC.b)), pure = 1. - min(vC.r, min(vC.g, vC.b)) / t; gl_FragColor = vec4(mix(vC / t * min(t * .2, mix(5., 2.6, pure)), vC, lamps), vZ); }'})));
  // what the skin, the leather and the eyes mirror
  let env = null;
  const light = () => {
    if (env) return env.texture;
    const pm = new THREE.PMREMGenerator(renderer), at = G.position.clone(), turn = G.rotation.y;
    G.position.set(0, 0, 0); G.rotation.y = 0; G.updateMatrixWorld(true); lamps.value = 0.3;
    env = pm.fromScene(scene, 0.03, 0.1, 30, {size: 256, position: new THREE.Vector3(0, 1.35, 0.35)});
    lamps.value = 0; G.position.copy(at); G.rotation.y = turn; pm.dispose();
    return env.texture;
  };
  // ---- the picture behind the character
  const half = {type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false};
  const room = new THREE.WebGLRenderTarget(4, 4, {...half, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter}), soft = new THREE.WebGLRenderTarget(4, 4, {...half, depthBuffer: false});
  const hot = new THREE.WebGLRenderTarget(4, 4, {...half, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter});
  const quad = keep(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Camera(), pass = new THREE.Scene(), tri = new THREE.Mesh(quad); tri.frustumCulled = false; pass.add(tri);
  const full = (fragmentShader, uniforms, more) => keep(new THREE.ShaderMaterial({uniforms, vertexShader: FULL, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...more}));
  const lens = full(LENS, {src: {value: room.texture}, px: {value: new THREE.Vector2()}, focus: {value: 4}, lens: {value: 0}, most: {value: 0}, step0: {value: 1}}, {toneMapped: false});
  const bright = full(HOT, {src: {value: soft.texture}}, {toneMapped: false});
  const show = full(SHOW, {src: {value: soft.texture}, hot: {value: hot.texture}, part: {value: new THREE.Vector4(0, 0, 1, 1)}, hx: {value: new THREE.Vector2()}, glow: {value: 0.55}, dim: {value: 1}, calm: {value: new THREE.Vector2(0.8, 0.82)}});
  const back = new THREE.Mesh(quad, show); back.name = 'dressing-room'; back.frustumCulled = false; back.renderOrder = -10000; back.castShadow = back.receiveShadow = false; back.raycast = () => {};
  const was = {key: ''}, size = new THREE.Vector2(), spot = new THREE.Vector3(), look = new THREE.Vector3(), eye = new THREE.PerspectiveCamera(); eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
  let small = false, slow = false;
  // draws the room for this camera, if it moved. at: where the character stands; answers how far the room is turned
  function update(camera, at) {
    camera.getWorldDirection(look);
    const turn = Math.hypot(look.x, look.z) > 0.02 ? Math.atan2(-look.x, -look.z) : was.turn || 0;
    G.position.copy(at); G.rotation.y = turn;
    const v = camera.view?.enabled ? camera.view : null, tile = v && (v.width < v.fullWidth - 1 || v.height < v.fullHeight - 1), target = renderer.getRenderTarget();
    if (target) size.set(target.width, target.height); else renderer.getDrawingBufferSize(size);
    let w = size.x, h = size.y, cam = camera;
    if (tile) { cam = camera.clone(); cam.clearViewOffset(); w = v.fullWidth; h = v.fullHeight; show.uniforms.part.value.set(v.offsetX / w, 1 - (v.offsetY + v.height) / h, v.width / w, v.height / h); }
    else {
      // (the view's camera, which may stand a part of a dot aside for a moment: the room is drawn from where it stands)
      show.uniforms.part.value.set(0, 0, 1, 1);
      eye.fov = camera.fov; eye.near = camera.near; eye.far = camera.far; eye.zoom = camera.zoom; eye.aspect = w / h; eye.updateProjectionMatrix();
      camera.matrixWorld.decompose(eye.position, eye.quaternion, eye.scale); eye.matrixWorld.copy(camera.matrixWorld); eye.matrixWorldInverse.copy(camera.matrixWorld).invert(); cam = eye;
    }
    const cap = slow ? 640 : small ? 1100 : 1800, s = Math.min(1, cap / Math.max(w, h)); w = Math.max(2, Math.round(w * s)); h = Math.max(2, Math.round(h * s));
    const key = [w, h, ...cam.matrixWorld.elements, ...cam.projectionMatrix.elements, ...at.toArray()].map(x => x.toFixed(4)).join();
    if (key === was.key) return turn;
    was.key = key; was.turn = turn;
    for (const t of [room, soft]) if (t.width !== w || t.height !== h) t.setSize(w, h);
    const hw = Math.max(2, w >> 2), hh = Math.max(2, h >> 2); if (hot.width !== hw || hot.height !== hh) hot.setSize(hw, hh);
    // in focus: the character. The lens is a fast portrait lens; the wall behind them is where it blurs the most
    spot.copy(at).setY(cam.position.y); const zf = Math.max(0.3, Math.hypot(cam.position.x - at.x, cam.position.z - at.z)), f = cam.projectionMatrix.elements[5] * h / 2;
    const L = lens.uniforms; L.focus.value = zf; L.lens.value = 0.017 * f; L.most.value = Math.min(small ? 34 : 62, Math.max(0.75, L.lens.value * Math.abs(1 / zf - 1 / (zf + 3.4))) * 1.05); L.px.value.set(1 / w, 1 / h);
    L.step0.value = Math.max(0.6, L.most.value ** 2 / (slow ? 24 : small ? 120 : 200));
    show.uniforms.hx.value.set(1 / hw, 1 / hh);
    const auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate; renderer.autoClear = true; renderer.shadowMap.autoUpdate = false;
    G.updateMatrixWorld(true);
    renderer.setRenderTarget(room); renderer.render(scene, cam);
    tri.material = lens; renderer.setRenderTarget(soft); renderer.render(pass, flat);
    tri.material = bright; renderer.setRenderTarget(hot); renderer.render(pass, flat);
    renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadows;
    renderer.setRenderTarget(target);
    return turn;
  }
  return {back, update, light, dim: show.uniforms.dim, small(on) { small = !!on; },
    // a computer without a graphics card: a smaller picture and fewer looks, before the first one is drawn
    slow(on) { slow = !!on; if (slow) room.samples = 0; }, again() { was.key = ''; },
    dispose() { for (const o of own) o.dispose(); room.dispose(); soft.dispose(); hot.dispose(); env?.dispose(); back.removeFromParent(); }};
}
