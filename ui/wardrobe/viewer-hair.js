// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// The new Wardrobe's strand hair (lane A, private to viewer.js). The assets export hair, brows, lashes and beards as the
// game stores them: strands of points (glTF lines, each strand `points` long, segments k to k+1), the strand's colour in
// COLOR_0, and in the HD+ tier its width in COLOR_0's alpha (width = alpha x 2 mm, 04-hdplus-contract.md 2.6). The
// page's old viewer drew each segment as an opaque ribbon of one width with flat colour: wire, or spaghetti close up.
// Here each segment is a camera-facing ribbon (one instanced quad) shaded as a thin cylinder:
// - width from the file (HD+) or from the strand's length (web and hd tiers, which dropped it), narrowing only over
//   the last part of the strand (an even taper from the root drew a style a fifth thinner than the game's strands);
// - the web and hd tiers keep a quarter and 0.6 of the game's strands, so each strand there is drawn with one or two
//   child strands beside it (the same data, read again per instance: no extra memory), slightly shorter and shaded
//   apart, which fills the scalp the thinned files leave bare;
// - level of detail by strand count, not by dropping whole grooms (1.57 hair pass): the strands are stored in a random
//   order, so the first n of them are an even sample of the style; where a strand would be thinner than LOD.px pixels
//   (full body, across the room) only that share of the strands is drawn, each one as much wider, so the hair covers
//   as much of the picture as all its strands would and a ponytail keeps its volume; close up every strand is drawn at
//   its own width. Fewer triangles far away, full detail near;
// - what is left under a pixel is coverage: each strand keeps a pixel at random with the share it covers, a different
//   draw for every strand (and every still pass), so a hundred thin strands over a pixel fill it as real hair does.
//   The old cut used the same random number for every strand at a pixel (and alpha to coverage gives the same samples
//   to the same alpha), so a thick ponytail never got denser than one strand: nearly invisible at full body. Alpha to
//   coverage now only softens a ribbon's own edges and tip, on a smoothed view; Simple and the still cut it as well;
// - a Kajiya-Kay highlight from the strand's direction (a narrow white primary and a wider, warm secondary lobe in the
//   hair's colour), a softer root; the file's colour turned a little warmer at the same brightness (SG_WARM);
// - the scene's real lights (directional, point, spot) and an ambient term that follows the image-based light;
// - self-shadowing (1.57 studio pass): every point's depth under the groom's outer surface (the scalp hair's shell,
//   found once on load from all its strands in spherical bins around the head) darkens the strands inside the volume,
//   diffuse and highlight alike, and a back-lit transmission lobe lights the outer strands from a rim light behind;
// - the still picture (viewer-still.js) draws the strands with a different random cut of their coverage each pass
//   (stochastic transparency), so the average is each strand's true coverage, soft and unsorted.
// Everything that touches three.js gets it as an argument, so this file loads in Node with no DOM.
export const NAME = 'viewer-hair';
export const LANE = 'A';

// widths in metres where the file gives none (web, hd): lashes, brows, beards fixed; scalp hair from its segment length
export const WIDTHS = Object.freeze({lashes: 0.00022, brows: 0.00034, beard: 0.00045, min: 0.0003, max: {web: 0.0013, hd: 0.0009}});
// level of detail: strands are kept down to the share that makes each about px pixels wide (never fewer than min of
// them) and widened to match; for any strand object of at least `strands` strands but lashes (a pair of brows has a
// few hundred and is drawn whole; Jason's buzz cut ships as 'brows' with 123,000)
export const LOD = Object.freeze({px: 0.75, min: 0.05, strands: 2000});
// the most strand segments one hair file draws while the view moves (all its objects together; children counted):
// past it the level of detail thins and widens a style further, near or far. The still picture is never capped
// (EXTRAS slow: without a graphics card, where every segment costs as much as a hundred dots)
export const LIVE_SEGS = Object.freeze({desktop: 220000, phone: 90000, slow: 9000});
let liveOverride = 0;                    // setLiveSegs: tests and QA only (0: the budgets above)
export const liveSegs = phone => liveOverride || LIVE_SEGS[phone === 'slow' ? 'slow' : phone ? 'phone' : 'desktop'];
export function setLiveSegs(n) { liveOverride = Math.max(0, n | 0); }
export function lodShare(pxWide, {px = LOD.px, min = LOD.min} = {}) {
  if (!(pxWide > 0)) return 1;
  return Math.max(min, Math.min(1, pxWide / px));
}
// the share of the game's strands each tier keeps (03-hd-assets.md 1.3), and the strands drawn for each kept one
export const DENSITY = Object.freeze({web: 0.25, hd: 0.6, hdp: 1});
export const clonesFor = tier => (tier === 'web' ? 3 : tier === 'hd' ? 2 : 1);
// the most triangles one hair file may draw, all its strand objects together (two per ribbon): fewer children where a
// style would pass it, so the body, the hair and an outfit stay inside the frame's triangle budget (index.BUDGETS: 300k
// web, 1.5M HD); phones get less. A strand itself is always drawn (children only are dropped).
export const HAIR_TRIS = Object.freeze({web: 180000, hd: 700000, hdp: Infinity, phone: 120000});
export function clonesWithin(tier, segs, {phone = false} = {}) {
  const most = clonesFor(tier), cap = phone ? Math.min(HAIR_TRIS.phone, HAIR_TRIS[tier] ?? HAIR_TRIS.web) : HAIR_TRIS[tier] ?? HAIR_TRIS.web;
  if (!(segs > 0) || !Number.isFinite(cap)) return most;
  return Math.max(1, Math.min(most, Math.floor(cap / (segs * 2))));
}
const SLOT = /^(hair|brows|lashes|beard)/i;
export const slotOf = o => String(o?.userData?.slot || (SLOT.exec(o?.name || '') || [])[1] || 'hair').toLowerCase();

// strand layout of a line list: every vertex's place along its strand, 0 at the root and 1 at the tip. Segments are
// index pairs (a, b); a strand goes on while a segment starts where the last one ended. Answers {t, strands, segments}
export function strandParams(index, count) {
  const t = new Float32Array(count), segs = index.length >> 1;
  let strands = 0, s0 = 0;
  const close = (from, to) => {          // segments [from, to) are one strand
    const n = to - from;
    if (n <= 0) return;
    strands++;
    for (let k = 0; k < n; k++) { t[index[(from + k) * 2]] = k / n; t[index[(from + k) * 2 + 1]] = (k + 1) / n; }
  };
  for (let s = 1; s <= segs; s++) {
    if (s === segs || index[s * 2] !== index[s * 2 - 1]) { close(s0, s); s0 = s; }
  }
  return {t, strands, segments: segs};
}

// the shader. View space throughout; iA/iB a segment's ends (iP, iN: the strand's points before and after them), cA/cB
// their colours, iW (widthA, widthB, tA, tB).
// EXTRAS (Vice Versa only): the files give a long strand a point every two or three centimetres, and a whole lock the
// same bends, so a ponytail was made of cut paper. A strand is drawn as a smooth curve through its points, in up to SLICES
// short pieces where they are far apart on screen, and no two lie quite alike: each drifts a little off its lock on its
// way to the tip (sgWild: how far, metres).
// The files hold a tenth of the hairs of a head. Under the soft lamps (SG_LIVE), where every pass adds to the ones before
// it, a strand stands for sgKins hairs beside each other: every pass draws it as another one of them (sgTurn; sgKin: how
// far apart, metres), so the picture ends with that many times the hair for the price of one. Strands this pass leaves
// out (LAMPED) are dropped here, before they cost anything
const VERT = /* glsl */`
attribute vec3 iA; attribute vec3 iB; attribute vec3 iP; attribute vec3 iN; attribute vec3 cA; attribute vec3 cB; attribute vec4 iW; attribute vec2 iR; attribute vec2 iO;
uniform vec2 sgRes; uniform float sgMinPx; uniform float sgWidth; uniform float sgTaper; uniform float sgHasOcc; uniform float sgLodWidth; uniform float sgLift; uniform float sgCuts; uniform float sgWild;
#ifdef SG_LIVE
uniform float sgTick; uniform float sgTurn; uniform float sgKin; uniform float sgKins; uniform float sgSparse; uniform vec3 sgMid;
#endif
varying vec3 vCol; varying float vLock; varying float vOwn; varying float vT; varying float vCov; varying vec3 vTan; varying vec3 vPos; varying float vSide; varying float vOcc; varying float vId;
void main() {
  float k = float(gl_InstanceID % SG_CLONES);                 // 0: the strand itself, 1 and 2: its children
  float sideOf = k < 0.5 ? 0.0 : (k < 1.5 ? 1.0 : -1.0), kin = 0.0;
  #ifdef SG_LIVE
  kin = floor(fract(iR.x * 411.7 + sgTurn) * sgKins);
  #endif
  vId = fract(iR.x * 0.7548777 + k * 0.5698403 + kin * 0.3819660); vLock = iR.y; vOwn = fract(iR.x * 131.31);
  #ifdef SG_LIVE
  float most = max(iW.x, iW.y) * sgWidth * sgLodWidth * projectionMatrix[1][1] * 0.5 * sgRes.y / max(1e-4, -(modelViewMatrix * vec4((iA + iB) * 0.5, 1.0)).z);
  if (most * 1.08 < sgMinPx * fract(vId * 977.13 + sgTick)) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  #endif
  float s = min(1.0, position.x * float(SG_SLICES) / sgCuts), s2 = s * s, s3 = s2 * s, t = mix(iW.z, iW.w, s);
  vec3 before = iW.z > 0.0 ? iP : 2.0 * iA - iB, after = iW.w < 1.0 ? iN : 2.0 * iB - iA, mA = (iB - before) * 0.5, mB = (after - iA) * 0.5;
  vec3 at = (2.0 * s3 - 3.0 * s2 + 1.0) * iA + (s3 - 2.0 * s2 + s) * mA + (3.0 * s2 - 2.0 * s3) * iB + (s3 - s2) * mB;
  vec3 along = (6.0 * s2 - 6.0 * s) * (iA - iB) + (3.0 * s2 - 4.0 * s + 1.0) * mA + (3.0 * s2 - 2.0 * s) * mB;
  if (sgWild > 0.0) {
    vec3 ph = iR.x * vec3(91.7, 157.3, 233.1), f1 = vec3(5.0, 6.5, 8.0) * (0.8 + 0.5 * fract(iR.x * 57.0)), f2 = vec3(13.0, 17.0, 11.0);
    float far = sgWild * (0.35 + 0.9 * fract(iR.x * 31.0)) * (fract(iR.x * 73.0) > 0.975 ? 3.0 : 1.0), grow = t * t * (3.0 - 2.0 * t);
    vec3 w0 = sin(f1 * t + ph) * 0.75 + sin(f2 * t + ph.yzx * 1.7) * 0.25, w1 = cos(f1 * t + ph) * f1 * 0.75 + cos(f2 * t + ph.yzx * 1.7) * f2 * 0.25;
    at += w0 * grow * far;
    along += (w1 * grow + w0 * 6.0 * t * (1.0 - t)) * far * (iW.w - iW.z);
  }
  #ifdef SG_LIVE
  if (kin > 0.5) {
    vec3 to = fract(iR.x * vec3(313.7, 571.3, 929.9) + kin * vec3(0.8191725, 0.6710436, 0.5497005)) - 0.5, on = normalize(along + 1e-9);
    to = normalize(to - on * dot(to, on) + 1e-6) * (0.35 + 0.65 * fract(iR.x * 177.7 + kin * 0.618)) * mix(0.3, 1.0, smoothstep(0.0, 0.25, t));
    // (where a file has few strands the sisters lie side by side on the head and start here and there, as far as the next strand:
    // else a hairline is a row of tufts)
    if (sgSparse > 0.0) {
      vec2 q = 2.0 * fract(iR.x * vec2(577.3, 823.1) + kin * vec2(0.7548777, 0.5698403)) - 1.0;
      vec3 flat3 = cross(on, normalize(at - sgMid));
      to = mix(to, normalize(flat3 + 1e-6) * q.x + on * q.y * (1.0 - t), sgSparse);
    }
    at += to * sgKin;
  }
  #endif
  vec3 p = (modelViewMatrix * vec4(at, 1.0)).xyz;
  vec3 T = mat3(modelViewMatrix) * along;
  T = length(T) > 1e-9 ? normalize(T) : vec3(0.0, 1.0, 0.0);
  vec3 V = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-p);   // (a lamp's own picture: castMaterial)
  vec3 side = cross(T, V);
  side = length(side) > 1e-6 ? normalize(side) : vec3(1.0, 0.0, 0.0);
  // the strand's own width (the game's), narrowing over its last part only; times the level of detail's widening
  float w = mix(iW.x, iW.y, s) * sgWidth * sgLodWidth * mix(1.0, sgTaper, smoothstep(0.55, 1.0, t))
    * mix(0.45, 1.0, smoothstep(0.0, 0.14, t));               // finer where it leaves the skin: a hairline, not a comb
  float px = w * projectionMatrix[1][1] * 0.5 * sgRes.y / max(1e-4, -p.z);
  float cov = clamp(px / sgMinPx, 0.0, 1.0);
  float wDraw = px < sgMinPx ? w * sgMinPx / max(px, 1e-6) : w;
  // children start close to their strand and spread towards the tip, each strand by its own amount (iR: 0..1)
  float r = fract(iR.x * (1.0 + k * 7.31));
  float spread = max(wDraw * 1.2, w * 1.6) * (0.8 + 1.6 * r) * mix(0.35, 1.3, t);
  p += side * (position.y * 0.5 * wDraw + sideOf * spread) + V * (sideOf * (r - 0.5) * w * 3.0);
  vCol = mix(cA, cB, s) * (1.0 + sideOf * (0.06 + 0.1 * r));
  vT = t + k * (0.05 + 0.12 * r);                              // children end a little sooner (the tip fade)
  vCov = cov; vTan = T; vPos = p; vSide = position.y;
  vOcc = sgHasOcc > 0.5 ? mix(iO.x, iO.y, s) * (1.0 - abs(sideOf) * 0.12) : 1.0;
  gl_Position = projectionMatrix * vec4(p, 1.0);
  // lashes lie on the skin: their depth is taken a little nearer, so the lids never cut them short
  if (sgLift > 0.0) { vec4 q = projectionMatrix * vec4(p + V * sgLift, 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }
}`;
// EXTRAS: a strand's colour: the file's, or that of the person who has it (setRamp): four of them, root to tip. A strand is
// most of the way to the colour of its tip within the first inch or two, as the game's own are; some locks stay dark for longer
const OWN = /* glsl */`uniform vec3 sgRamp[4]; uniform vec2 sgRamped;
vec3 sgOwn() {
  if (sgRamped.x < 0.5) return vCol;
  float q = pow(clamp(vT, 0.0, 1.0), 0.2);
  q *= 3.0 * smoothstep(0.0, 0.12, q) * mix(0.65, 1.0, smoothstep(0.24, 0.4, vLock * 0.7 + vOwn * 0.3));
  return q < 1.0 ? mix(sgRamp[0], sgRamp[1], q) : q < 2.0 ? mix(sgRamp[1], sgRamp[2], q - 1.0) : mix(sgRamp[2], sgRamp[3], q - 2.0);
}
`;
const FRAG = /* glsl */`
#include <common>
#include <lights_pars_begin>
uniform vec3 sgAmbient; uniform vec3 sgRim; uniform float sgFade; uniform float sgFadeSide; uniform float sgSpec;
uniform float sgStochastic; uniform float sgSeed; uniform float sgTone; uniform vec4 sgDye;
varying vec3 vCol; varying float vLock; varying float vOwn; varying float vT; varying float vCov; varying vec3 vTan; varying vec3 vPos; varying float vSide; varying float vOcc; varying float vId;
float sgHash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
${OWN}// a random number per pixel, per strand and per pass (pcg3d): strands over the same pixel draw independently
float sgRand(vec2 p, float id, float seed) {
  uvec3 v = uvec3(uvec2(max(p, vec2(0.0))), uint(id * 16777215.0) ^ (uint(seed * 977.0) * 2654435761u));
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.x & 16777215u) / 16777216.0;
}
vec3 sgStrand(vec3 T, vec3 N, vec3 V, vec3 L, vec3 col, float ao, float occ) {
  float tl = dot(T, L);
  float diff = mix(0.3, 1.0, sqrt(max(0.0, 1.0 - tl * tl))) * clamp(dot(N, L) * 0.6 + 0.4, 0.0, 1.0) * RECIPROCAL_PI * 0.55;
  vec3 H = normalize(L + V);
  vec3 T1 = normalize(T - N * 0.08), T2 = normalize(T + N * 0.12);
  float h1 = dot(T1, H), h2 = dot(T2, H);
  float s1 = pow(sqrt(max(0.0, 1.0 - h1 * h1)), 90.0), s2 = pow(sqrt(max(0.0, 1.0 - h2 * h2)), 22.0);
  float lit = smoothstep(-0.1, 0.35, dot(N, L)) * smoothstep(-0.2, 0.3, dot(N, V));
  // light through the outer strands from behind (a rim light): forward scattering, coloured by the hair; dark hair
  // swallows most of it (blond hair glows, brown hair barely)
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float tt = pow(max(0.0, dot(-V, L)), 6.0) * smoothstep(0.35, 0.9, occ) * 0.9 * clamp(luma * 4.0, 0.12, 1.0);
  float shade = ao * occ;
  // the highlights: a narrow white one off the surface and a wider, warmer one in the hair's own colour (light that went
  // through the strand and came back), which is what makes dark hair read brown rather than grey
  return col * diff * shade + (vec3(0.022) * s1 + col * vec3(0.5, 0.4, 0.3) * s2) * sgSpec * lit * shade * occ + col * tt * ao;
}
void main() {
  float h = sgHash(gl_FragCoord.xy);
  if (sgFadeSide < 0.5 ? h >= sgFade : h < sgFade) discard;
  vec3 V = normalize(-vPos), T = normalize(vTan);
  vec3 side = cross(T, V);
  side = length(side) > 1e-6 ? normalize(side) : vec3(1.0, 0.0, 0.0);
  vec3 Vp = V - T * dot(T, V);
  Vp = length(Vp) > 1e-6 ? normalize(Vp) : V;
  float x = clamp(vSide, -1.0, 1.0);
  vec3 N = normalize(side * x + Vp * sqrt(max(0.0, 1.0 - x * x)));
  float ao = mix(0.68, 1.0, smoothstep(0.0, 0.4, vT));
  float occ = vOcc;
  // the file's colour turned a little warmer at the same brightness: the exported strand colours are a greyish olive
  // (the game tints them again in its own hair shader); hair pigment absorbs blue and green most, so brown reads brown
  vec3 own = sgOwn() * mix(1.0, 0.62, sgRamped.x), warm = own * mix(SG_WARM, vec3(1.0, 0.9, 0.82), sgRamped.x);
  vec3 col = warm * (dot(own, vec3(0.2126, 0.7152, 0.0722)) / max(1e-5, dot(warm, vec3(0.2126, 0.7152, 0.0722))));
  // sgTone: darker than the file (lashes: the export gives them the scalp hair's mean colour). sgDye: another hair
  // colour (rgb) over the file's own light and dark (a = the file's mean brightness, 0 for none)
  if (sgDye.a > 0.0) col = sgDye.rgb * clamp(dot(vCol, vec3(0.2126, 0.7152, 0.0722)) / sgDye.a, 0.45, 2.2);
  col *= sgTone;
  vec3 outC = (sgAmbient + ambientLightColor) * col * ao * mix(0.35, 1.0, occ);
  IncidentLight L;
  #if NUM_DIR_LIGHTS > 0
  DirectionalLight dl;
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    dl = directionalLights[i];
    getDirectionalLightInfo(dl, L);
    outC += L.color * sgStrand(T, N, V, L.direction, col, ao, occ);
  }
  #pragma unroll_loop_end
  #endif
  #if NUM_POINT_LIGHTS > 0
  PointLight pl;
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    pl = pointLights[i];
    getPointLightInfo(pl, vPos, L);
    outC += L.color * sgStrand(T, N, V, L.direction, col, ao, occ);
  }
  #pragma unroll_loop_end
  #endif
  #if NUM_SPOT_LIGHTS > 0
  SpotLight sl;
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_SPOT_LIGHTS; i++) {
    sl = spotLights[i];
    getSpotLightInfo(sl, vPos, L);
    outC += L.color * sgStrand(T, N, V, L.direction, col, ao, occ);
  }
  #pragma unroll_loop_end
  #endif
  outC += sgRim * pow(1.0 - abs(dot(N, V)), 2.0);
  if (vT > 1.0) discard;
  // soft: the ribbon's rounded edge and the tip's fade; vCov: the share of the pixel a thinner strand covers
  float soft = (1.0 - smoothstep(0.72, 1.0, abs(x))) * (1.0 - 0.75 * smoothstep(0.7, 1.0, vT));
  float u = sgRand(gl_FragCoord.xy, vId, sgStochastic > 0.5 ? sgSeed + 1.0 : 0.0);
  float alpha = 1.0;
  #ifdef SG_HASHED
  if (vCov * soft < u) discard;
  #else
  if (sgStochastic > 0.5) { if (vCov * soft < u) discard; }
  else { if (vCov < u) discard; alpha = soft; }
  #endif
  gl_FragColor = vec4(outC, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// EXTRAS (Vice Versa only): the same strands under the soft lamps (viewer-lamps.js, whose shader text comes in as PARS)
// - LIGHT ON A STRAND in its three parts (Karis, "Physically Based Hair Shading in Unreal", SIGGRAPH 2016, after
//   Marschner): white off its surface, coloured straight through it (hair in front of a lamp glows), and coloured light
//   that went in, turned at the back and came out again, a little higher up. Black hair keeps the last two for itself;
// - HAIR IN ITS OWN SHADE: how deep a strand lies under the first ones a lamp meets, light fading with that depth;
// - THIN STRANDS as an even share of them: each strand is there or not for a whole pass, another share every pass, so the
//   running average (viewer-film.js) is each strand's true share of a dot. No dots, no sorting.
const LAMPED = /* glsl */`
#include <common>
SG_PARS
uniform vec3 sgAmbient; uniform vec3 sgSky; uniform vec3 sgRim; uniform float sgFade; uniform float sgFadeSide; uniform float sgSpec;
uniform float sgTick; uniform float sgTone; uniform vec4 sgDye; uniform float sgAlong; uniform float sgVelvet;
varying vec3 vCol; varying float vLock; varying float vOwn; varying float vT; varying float vCov; varying vec3 vTan; varying vec3 vPos; varying float vSide; varying float vOcc; varying float vId;
float sgHash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
${OWN}float sgF(float x) { float k = 1.0 - x, q = k * k; return 0.0465 + 0.9535 * q * q * k; }
float sgG(float b, float x) { return exp(-0.5 * x * x / (b * b)) / (2.5066 * b); }
void main() {
  float x = clamp(vSide, -1.0, 1.0);
  float soft = (1.0 - smoothstep(0.8, 1.0, abs(x))) * (1.0 - 0.8 * smoothstep(0.72, 1.0, vT));
  if (vT > 1.0 || vCov * soft < fract(vId * 977.13 + sgTick)) discard;
  float h0 = fract(sgHash(gl_FragCoord.xy) + sgTick);
  if (sgFadeSide < 0.5 ? h0 >= sgFade : h0 < sgFade) discard;
  vec3 V = normalize(-vPos), T = normalize(vTan);
  vec3 own = sgOwn(), warm = own * mix(vec3(1.0, 0.8, 0.66), vec3(1.0, 0.9, 0.82), sgRamped.x);
  float lum = dot(own, vec3(0.2126, 0.7152, 0.0722)), fair = sgRamped.y, calm = max(fair, 0.55 * sgRamped.x);          // (fair: how light the person's hair is, 0 to 1)
  vec3 col = warm * (lum * mix(mix(0.7, 0.92, smoothstep(0.05, 0.3, lum)), 1.0, sgRamped.x) / max(1e-5, dot(warm, vec3(0.2126, 0.7152, 0.0722))));
  if (sgDye.a > 0.0) col = sgDye.rgb * clamp(lum / sgDye.a, 0.45, 2.2);
  col = max(col * sgTone * (0.9 + 0.2 * fract(vId * 131.31)) * (0.86 + 0.28 * vLock), vec3(0.0004));                // (no two hairs the same brown, nor two locks)
  col *= mix(1.0, (0.45 + 1.1 * vOwn) * (0.7 + 0.6 * vLock), fair);                                                    // (fair hair shows it far more)
  float ink = dot(col, vec3(0.2126, 0.7152, 0.0722)), root = mix(0.62, 1.0, smoothstep(0.0, 0.35, vT)), occ = vOcc;
  float sV = dot(T, V), cV = sqrt(max(1.0 - sV * sV, 1e-4)), thru = mix(0.08, 0.6, smoothstep(0.02, 0.3, ink));
  vec3 n = normalize(V - T * sV), Vp = V - sV * T, hue = col / ink, root3 = mix(col, sqrt(col), 0.15), out3 = vec3(0.0), velvet = normalize(mix(n, T, 0.5 * sgVelvet));
  // (every strand's own shine: neighbours sit a little up or down)
  float tilt = 0.035 + (fract(vId * 53.7) - 0.5) * 0.02 + (vLock - 0.5) * 0.04 + (fract(vOwn * 7.3) - 0.5) * 0.12 * fair, wide = 0.17 + 0.08 * fract(vId * 17.3), w2 = wide * wide;
  for (int i = 0; i < SG_LAMPS; i++) {
    if (i >= sgLampN) break;
    vec3 L = sgLampDir[i].xyz, C = sgLampCol[i].rgb;
    // (a coloured lamp behind the head would dye fair hair in its colour)
    C = mix(C, vec3(dot(C, vec3(0.2126, 0.7152, 0.0722))), 0.6 * calm) * mix(1.0, mix(0.4, 1.0, smoothstep(-0.7, 0.3, dot(L, V))), calm);
    vec2 lit = sgLampLit(i, vPos);
    float deep = max(0.0, lit.y - 0.0015), pass = exp(-deep / mix(0.0055, mix(0.02, 0.007, sgRamped.x), smoothstep(0.02, 0.35, ink)));   // blond hair lets more through
    if (pass < 0.004) continue;
    float w = sgLampDir[i].w, sL = dot(T, L), h = sL + sV, cosD = cos(0.5 * abs(asin(clamp(sV, -1.0, 1.0)) - asin(clamp(sL, -1.0, 1.0))));
    vec3 Lp = L - sL * T;
    float cp = dot(Lp, Vp) * inversesqrt(dot(Lp, Lp) * dot(Vp, Vp) + 1e-4), ch = sqrt(clamp(0.5 + 0.5 * cp, 0.0, 1.0));
    float bR = w2 + w * 0.4, bT = 0.5 * w2 + w * 0.4, bB = 2.0 * w2 + w * 0.4;
    vec3 S = vec3(0.25 * ch * sgF(sqrt(clamp(0.5 + 0.5 * dot(L, V), 0.0, 1.0))) * sgG(bR, h + 2.0 * tilt)) * mix(vec3(1.0), hue, mix(0.75, 0.4, calm)) * mix(0.44, 1.0, fair) * sgSpec;
    S *= mix(0.3, 1.0, smoothstep(-0.75, 0.15, dot(L, V)));      // (a lamp behind the head: hair lying on a shoulder is a mat, not a mirror)
    float a = 1.0 / (1.19 / cosD + 0.36 * cosD), hh = ch * (1.0 + a * (0.6 - 0.8 * cp)), f = sgF(cosD * sqrt(clamp(1.0 - hh * hh, 0.0, 1.0)));
    S += pow(col, vec3((0.24 + 0.3 * sqrt(max(0.0, 1.0 - hh * hh * a * a))) / cosD)) * (1.0 - f) * (1.0 - f) * exp(-3.65 * cp - 3.98) * sgG(bT, h - tilt) * thru;
    f = sgF(cosD * 0.5);
    S += pow(col, vec3(0.8 / cosD)) * (1.0 - f) * (1.0 - f) * f * exp(17.0 * cp - 16.78) * sgG(bB, h - 4.0 * tilt) * 0.9 * sgSpec;
    S *= mix(1.0, 0.25, sgAlong * smoothstep(0.75, 0.97, abs(sV)) * (1.0 - smoothstep(0.03, 0.12, ink)));     // (looked at along dark hair combed back over a head: each strand hides behind the next)
    // the light that bounces about between the strands: soft, and in the hair's colour the deeper it goes (hair cut to the root is a velvet: it is lit as the head under it)
    S += root3 * (dot(velvet, L) + 1.0) * 0.0796 * pow(hue, vec3(1.0 - 0.5 * pass)) * mix(0.4, 1.6, sgVelvet);
    out3 += C * S * pass * mix(1.0, occ, 0.35);
  }
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  out3 += mix(sgAmbient, sgSky, 0.5 + 0.5 * dot(n, up)) * root3 * 0.07 * occ;
  out3 *= root;
  out3 += sgRim * pow(1.0 - abs(dot(n, V)), 2.0);
  gl_FragColor = vec4(out3, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// the strands as a lamp's picture sees them: one in a few, each as much wider, only how far off they are
const casts = new WeakMap();
export function castMaterial(THREE, o, {deep, res, end, cap = 36000}) {
  const L = o.geometry?.userData?.sgLod, by = casts.get(deep) || casts.set(deep, new Map()).get(deep);      // (one set for each view's lamps)
  if (!L || o.userData.sgHair === 'lashes' || (o.userData.sgHair === 'brows' && L.strands < LOD.strands)) return null;
  const key = L.K * 16 + L.M;
  if (!by.has(key)) by.set(key, new THREE.ShaderMaterial({vertexShader: VERT, side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false, defines: {SG_CLONES: L.K, SG_SLICES: L.M},
    fragmentShader: `uniform float sgDeep; varying vec3 vPos; varying float vT; void main() { if (vT > 1.0) discard; float vD = -vPos.z / sgDeep; ${end} }`,
    uniforms: {sgRes: {value: res}, sgMinPx: {value: 1}, sgWidth: {value: 1}, sgTaper: {value: 0.6}, sgHasOcc: {value: 0}, sgLodWidth: {value: 1}, sgLift: {value: 0}, sgCuts: {value: 1}, sgWild: {value: 0}, sgDeep: deep, sgCap: {value: cap}}}));
  return by.get(key);
}

// shared uniforms of every hair material in one view (the view keeps them current: size, ambient)
export function sharedUniforms(THREE) {
  return {sgRes: {value: new THREE.Vector2(800, 600)}, sgAmbient: {value: new THREE.Color(0.16, 0.16, 0.17)}, sgMinPx: {value: 1},
    sgSky: {value: new THREE.Color(0.16, 0.16, 0.17)}, sgTick: {value: 0}, sgTurn: {value: 0}, sgLive: {value: 1}, sgThin: {value: LOD.px}};   // EXTRAS: the light from above, the pass's two numbers, the share of strands a slow card draws, and how thin a strand may be drawn (dots) before there are fewer of them
}

// the material: msaa: the view (or picture) is drawn smoothed, so coverage goes through alpha to coverage; otherwise a
// hashed alpha test. The colour of each covered sample replaces what was there; alpha is blended so hair over the body
// stays opaque and hair over an empty background keeps soft edges in a transparent picture
export function hairMaterial(THREE, shared, {msaa = true, width = 1, taper = 0.35, spec = 1, clones = 1, slices = 1, lamps = null} = {}) {
  const U = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, {
    sgWidth: {value: width}, sgTaper: {value: taper}, sgSpec: {value: spec}, sgAlong: {value: 0}, sgVelvet: {value: 0}, sgRim: {value: new THREE.Color(0, 0, 0)},
    sgFade: {value: 1}, sgFadeSide: {value: 0}, sgStochastic: {value: 0}, sgSeed: {value: 0}, sgHasOcc: {value: 0}, sgLodWidth: {value: 1},
    sgLift: {value: 0}, sgCuts: {value: 1}, sgWild: {value: 0}, sgTone: {value: 1}, sgDye: {value: new THREE.Vector4(0, 0, 0, 0)},
    sgRamped: {value: new THREE.Vector2(0, 0)}, sgRamp: {value: [0, 1, 2, 3].map(() => new THREE.Vector3())}}]);
  Object.assign(U, shared);
  if (lamps) { Object.assign(U, lamps.U); U.sgKin = {value: 0}; U.sgKins = {value: 8}; U.sgSparse = {value: 0}; U.sgMid = {value: new THREE.Vector3()}; }         // EXTRAS
  const m = new THREE.ShaderMaterial({uniforms: U, vertexShader: VERT, fragmentShader: lamps ? LAMPED.replace('SG_PARS', lamps.PARS) : FRAG, lights: !lamps, side: THREE.DoubleSide,
    transparent: false, depthWrite: true, alphaToCoverage: !!msaa && !lamps, defines: {SG_CLONES: Math.max(1, clones | 0), SG_SLICES: slices, SG_WARM: 'vec3(1.0, 0.84, 0.7)', ...(msaa ? {} : {SG_HASHED: 1}), ...(lamps ? {SG_LIVE: 1} : {})}});
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.name = 'sg_hair';
  m.userData.sgHair = true;
  return m;
}

// EXTRAS: how much lighter hair looks than one strand of it is, and how fair it is, 0 to 1. Light goes from strand to strand many
// times in fair hair and comes out again, dark hair swallows it (measured on pictures of the game's hair colours, next to the cheek)
export function lightOf(ramp, kind = 'hair') {
  const y = Math.max(...ramp.map(c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722)), up = (a, b) => { const t = Math.max(0, Math.min(1, (y - a) / (b - a))); return t * t * (3 - 2 * t); };
  const k = kind === 'hair' ? 1 : kind === 'beard' ? 0.5 : 0, s = up(0.025, 0.07) * k;       // (a beard is thinner, a brow a single row on the skin)
  return {gain: 0.7 * (1 - s) + s * 0.64 * (1 - Math.exp(-4.5 * y)) / Math.max(y, 1e-4), fair: up(0.04, 0.16) * k};
}
// EXTRAS: these colours (four [r, g, b], root to tip) on a strand mesh, or the file's own (null)
export function setRamp(THREE, mesh, ramp, person = false) {
  const u = mesh.material?.uniforms;
  if (!u?.sgRamped) return;
  let {gain, fair} = ramp ? lightOf(ramp, mesh.userData.sgHair) : {gain: 1, fair: person && mesh.geometry?.userData?.sgTold ? lightOf([mesh.geometry.userData.sgMean.map(x => x * 3.8)], mesh.userData.sgHair).fair : 0};      // (a file's strands start at about a quarter of the light of their tips)
  // (hair cut to the root is all root: one colour, no light tips)
  if (ramp && mesh.userData.sgHair === 'hair' && mesh.geometry?.userData?.sgLong < 0.012) { const m = [0, 1, 2].map(i => (ramp[0][i] + ramp[1][i] + ramp[2][i]) / 3); ramp = [m, m, m, m]; fair *= 0.3; }
  if (ramp) u.sgRamp.value = ramp.map(x => new THREE.Vector3(...x).multiplyScalar(gain));       // (a material's copies share the old list)
  u.sgRamped.value = new THREE.Vector2(ramp ? 1 : 0, fair);
}

// EXTRAS: a smooth random number for a place in the hair, in patches three and nine millimetres wide
const spot = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function patch(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
  return mix(mix(mix(spot(i, j, k), spot(i + 1, j, k), f), mix(spot(i, j + 1, k), spot(i + 1, j + 1, k), f), g), mix(mix(spot(i, j, k + 1), spot(i + 1, j, k + 1), f), mix(spot(i, j + 1, k + 1), spot(i + 1, j + 1, k + 1), f), g), h);
}
export const lockOf = (x, y, z) => Math.max(0, Math.min(1, 0.5 + (patch(x * 330, y * 330, z * 330) - 0.5) * 1.1 + (patch(x * 110 + 7, y * 110, z * 110) - 0.5) * 0.7));

// the segments of a line object, two points each
export function lineIndex(o) {
  const g = o.geometry;
  if (g.index) return g.index.array;
  // a line strip: segments i, i+1 (a plain line list: pairs as stored)
  const n = g.getAttribute('position').count, idx = new Uint32Array(o.isLineSegments ? n - (n % 2) : Math.max(0, (n - 1) * 2));
  if (o.isLineSegments) for (let i = 0; i < idx.length; i++) idx[i] = i;
  else for (let i = 0; i + 1 < n; i++) { idx[i * 2] = i; idx[i * 2 + 1] = i + 1; }
  return idx;
}

// EXTRAS: how far apart the strands of a line object start (metres), from how near the next one is: points strewn evenly have it half as far
function rootGap(pos, idx, starts) {
  const n = starts.length, cell = 0.006, by = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512, at = i => { const a = idx[starts[i] * 2]; return [pos.getX(a), pos.getY(a), pos.getZ(a)]; };
  for (let i = 0; i < n; i++) { const k = key(...at(i).map(x => Math.floor(x / cell))); (by.get(k) || by.set(k, []).get(k)).push(i); }
  const near = [];
  for (let i = 0, step = Math.max(1, Math.floor(n / 200)); i < n; i += step) {
    const p = at(i), c = p.map(x => Math.floor(x / cell));
    let d = cell * cell;
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const j of by.get(key(c[0] + x, c[1] + y, c[2] + z)) || []) {
      if (j === i) continue;
      const q = at(j);
      d = Math.min(d, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2);
    }
    near.push(Math.sqrt(d));
  }
  return near.length ? 2 * near.sort((a, b) => a - b)[near.length >> 1] : 0;
}

// a line object's strands as one instanced ribbon mesh (async: long hair is built in slices, yieldFn between them).
// tier: 'web' | 'hd' | 'hdp' (the default widths); answers the mesh, or null for an empty line
// fileSegs: the segments of the whole file (buildAll), so the budget is the file's, not one strand object's
export async function buildHair(THREE, o, opts = {}) {
  const s = await strandsOf(THREE, o, opts);
  return s && ribbonsOf(THREE, s, opts);
}
// EXTRAS: the first half of it, all the counting: the numbers that go to the graphics card and what the material has to know. Plain
// arrays, nothing of the page, so that it can be done beside it (viewer-groom.js)
export async function strandsOf(THREE, o, {tier = 'web', occ = null, lamps = null, style = null, yieldFn = async () => {}, chunk = 40000} = {}) {
  const g = o.geometry, pos = g?.getAttribute('position'), col = g?.getAttribute('color');
  if (!pos || pos.count < 2) return null;
  const idx = lineIndex(o);
  const segs = idx.length >> 1;
  if (!segs) return null;
  const {t, strands} = strandParams(idx, pos.count);
  let slot = slotOf(o), stray = false;                        // (stray: a style's loose hairs)
  const U = o.userData || {};
  // EXTRAS: a style's loose hairs ship as 'brows' too. What is longer than a brow is hair: it goes when another style is put
  // on. And a style's file may hold a pair of brows as hair (short ones, in a low band across the face): the face has its own
  if (slot === 'brows' || (slot === 'hair' && strands < 4000)) {
    let len = 0;
    const lo = [9, 9], hi = [-9, -9];
    for (let s = 0; s < segs; s++) {
      const a = idx[s * 2], b = idx[s * 2 + 1];
      len += Math.hypot(pos.getX(b) - pos.getX(a), pos.getY(b) - pos.getY(a), pos.getZ(b) - pos.getZ(a));
      if (t[a] === 0) [pos.getX(a), pos.getY(a)].forEach((x, i) => { if (x < lo[i]) lo[i] = x; if (x > hi[i]) hi[i] = x; });
    }
    len /= Math.max(1, strands);
    if (slot === 'brows' && len > 0.035) { slot = 'hair'; stray = true; }
    else if (slot === 'hair' && len < 0.012 && hi[1] - lo[1] < 0.035 && hi[0] - lo[0] > 0.06) return null;
  }
  const fileWidth = Number(U.width_in_colour_alpha_max_m) > 0 && col && col.itemSize === 4 ? Number(U.width_in_colour_alpha_max_m) : 0;
  // the strand width where the file has none: lashes, brows and beards fixed; scalp hair a share of the mean segment
  let fixed = 0;
  if (!fileWidth) {
    if (slot === 'lashes') fixed = WIDTHS.lashes;
    else if (slot === 'brows') fixed = WIDTHS.brows;
    else if (slot === 'beard') fixed = WIDTHS.beard;
    else {
      let len = 0;
      const n = Math.min(segs, 4000), step = Math.max(1, Math.floor(segs / n));
      let k = 0;
      for (let s = 0; s < segs; s += step, k++) { const a = idx[s * 2], b = idx[s * 2 + 1]; len += Math.hypot(pos.getX(b) - pos.getX(a), pos.getY(b) - pos.getY(a), pos.getZ(b) - pos.getZ(a)); }
      fixed = Math.max(WIDTHS.min, Math.min(WIDTHS.max[tier === 'web' ? 'web' : 'hd'], (len / Math.max(1, k)) * 0.14));
    }
  }
  const P = new Float32Array((segs + 2) * 6), C = new Uint16Array(segs * 6), W = new Float32Array(segs * 4), R = new Float32Array(segs * 2);
  const O = occ ? new Uint8Array(segs * 2) : null;
  // the strands in a random (but fixed) order, so any first n of them are an even sample of the style (the level of
  // detail draws a prefix); cum[n]: the segments of the first n strands
  const starts = [];
  for (let s = 0; s < segs; s++) if (s === 0 || idx[s * 2] !== idx[s * 2 - 1]) starts.push(s);
  const ns = starts.length, order = new Uint32Array(ns);
  for (let i = 0; i < ns; i++) order[i] = i;
  let seed = (ns * 2654435761) >>> 0 || 1;
  for (let i = ns - 1; i > 0; i--) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const j = seed % (i + 1); const x = order[i]; order[i] = order[j]; order[j] = x; }
  const from = new Uint32Array(segs), cum = new Uint32Array(ns + 1);
  for (let i = 0, q = 0; i < ns; i++) {
    const k = order[i], a = starts[k], b = k + 1 < ns ? starts[k + 1] : segs;
    for (let s = a; s < b; s++) from[q++] = s;
    cum[i + 1] = q;
  }
  let strandR = 0.5, lock = 0.5, wSum = 0, long = 0, turns = 0;
  const c16 = v => Math.max(0, Math.min(65535, Math.round(v * 65535)));
  for (let s0 = 0; s0 < segs; s0 += chunk) {
    const s1 = Math.min(segs, s0 + chunk);
    for (let q = s0; q < s1; q++) {
      const s = from[q], a = idx[s * 2], b = idx[s * 2 + 1], c = q * 6, p = c + 6, w = q * 4;      // (P starts one segment ahead)
      P[p] = pos.getX(a); P[p + 1] = pos.getY(a); P[p + 2] = pos.getZ(a);
      P[p + 3] = pos.getX(b); P[p + 4] = pos.getY(b); P[p + 5] = pos.getZ(b);
      const X = P[p + 3] - P[p], Y = P[p + 4] - P[p + 1], Z = P[p + 5] - P[p + 2], l = Math.hypot(X, Y, Z);
      long += l;
      // (how sharply it turns from the piece before)
      if (s > 0 && a === idx[s * 2 - 1]) { const x = P[p - 3] - P[p - 6], y = P[p - 2] - P[p - 5], z = P[p - 1] - P[p - 4]; turns += Math.acos(Math.max(-1, Math.min(1, (x * X + y * Y + z * Z) / (Math.hypot(x, y, z) * l || 1)))) ** 2; }
      if (col) {
        C[c] = c16(col.getX(a)); C[c + 1] = c16(col.getY(a)); C[c + 2] = c16(col.getZ(a));
        C[c + 3] = c16(col.getX(b)); C[c + 4] = c16(col.getY(b)); C[c + 5] = c16(col.getZ(b));
      } else { C.fill(c16(0.03), c, c + 3); C.fill(c16(0.02), c + 3, c + 6); }
      W[w] = fileWidth ? Math.max(0.00005, col.getW(a) * fileWidth) : fixed;
      W[w + 1] = fileWidth ? Math.max(0.00005, col.getW(b) * fileWidth) : fixed;
      W[w + 2] = t[a]; W[w + 3] = t[b];
      wSum += W[w] + W[w + 1];
      if (O) { O[q * 2] = occ[a]; O[q * 2 + 1] = occ[b]; }
      if (s === 0 || idx[s * 2] !== idx[s * 2 - 1]) strandR = ((Math.imul(s + 1, 2654435761) >>> 0) % 10007) / 10007;   // a new strand
      // EXTRAS: which lock it lies in, 0 to 1 (hairs side by side share it): from where its middle is
      if (s === 0 || idx[s * 2] !== idx[s * 2 - 1]) { let e = s; while (e + 1 < segs && idx[e * 2 + 2] === idx[e * 2 + 1]) e++; const m = idx[(s + ((e - s) >> 1)) * 2]; lock = lockOf(pos.getX(m), pos.getY(m), pos.getZ(m)); }
      R[q * 2] = strandR; R[q * 2 + 1] = lock;
    }
    if (s1 < segs) await yieldFn();
  }
  // (baby: the short hairs along the hairline of a longer style, which are thinly sown and lie on the skin)
  const each = long / ns, baby = slot === 'hair' && !!lamps && each > 0.012 && each < 0.05 && style?.long > 2 * each, gap = baby ? rootGap(pos, idx, starts) : 0;
  // where the strands leave the skin, their mean colour and brightness
  const every = Math.max(1, Math.ceil(ns / 30000)), roots = new Float32Array(Math.ceil(ns / every) * 3), mean = [0, 0, 0];
  for (let i = 0, n = 0; i < ns; i += every, n += 3) {
    const a = idx[starts[i] * 2];
    roots[n] = pos.getX(a); roots[n + 1] = pos.getY(a); roots[n + 2] = pos.getZ(a);
    if (col) { mean[0] += col.getX(a); mean[1] += col.getY(a); mean[2] += col.getZ(a); }
  }
  let over = null;
  if (slot === 'hair' && long / Math.max(1, ns) > 0.02) {
    const step = Math.max(1, Math.ceil(ns / 2500)), points = [];
    for (let i = 0; i < ns; i += step) for (let s = starts[i]; s < segs && (s === starts[i] || idx[s * 2] === idx[s * 2 - 1]); s++) { const b = idx[s * 2 + 1]; points.push(pos.getX(b), pos.getY(b), pos.getZ(b)); }
    over = {points: new Float32Array(points), step};
  }
  if (!g.boundingSphere) g.computeBoundingSphere();
  return {P, C, W, R, O, cum, segs, ns, wSum, long, turns, slot, stray, baby, gap, roots, over, mean: col ? mean.map(x => x / (roots.length / 3)) : [0.03, 0.02, 0.015], told: !!col, sphere: g.boundingSphere,
    name: o.name, at: {position: o.position, quaternion: o.quaternion, scale: o.scale}, U, line: g};
}
// and the second: the mesh that is drawn
export function ribbonsOf(THREE, s, {shared, msaa = true, tier = 'web', phone = false, fileSegs = 0, lamps = null, style = null, person = false, bare = false} = {}) {
  const {P, C, W, R, O, cum, segs, ns, wSum, long, turns, slot, stray, baby, gap, roots, U} = s;
  const geo = new THREE.InstancedBufferGeometry();
  // a segment is drawn in M pieces at most, as many as its bend shows from close by (piecesAt; seg: the mean length)
  const seg = long / segs, bend = Math.sqrt(turns / Math.max(1, segs - ns)), M = Math.max(1, Math.min(phone ? 2 : 5, piecesAt(seg, bend, 4000))), at = [], tri = [];
  for (let i = 0; i <= M; i++) at.push(i / M, -1, 0, i / M, 1, 0);
  for (let i = 0; i < M; i++) tri.push(2 * i, 2 * i + 2, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 1);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geo.setIndex(tri);
  // every attribute moves on once per strand-and-children (meshPerAttribute), so the children read the same segment
  const K = slot === 'hair' || slot === 'beard' ? clonesWithin(tier, Math.max(segs, fileSegs || 0), {phone}) : 1;
  const buf = (a, n) => new THREE.InstancedInterleavedBuffer(a, n, K), at3 = (b, n, o, unit = false) => new THREE.InterleavedBufferAttribute(b, n, o, unit);
  const ib = buf(P, 6), cb = buf(C, 6), wb = buf(W, 4), rb = buf(R, 2), ob = O && buf(O, 2);
  // EXTRAS: the buffers as read from segment q on (hairLod draws another part of a thinned style every pass)
  const from0 = q => ({iP: at3(ib, 3, q * 6), iA: at3(ib, 3, q * 6 + 6), iB: at3(ib, 3, q * 6 + 9), iN: at3(ib, 3, q * 6 + 15), cA: at3(cb, 3, q * 6, true), cB: at3(cb, 3, q * 6 + 3, true),
    iW: at3(wb, 4, q * 4), iR: at3(rb, 2, q * 2), ...(ob ? {iO: at3(ob, 2, q * 2, true)} : {})});
  const whole = from0(0);
  for (const a in whole) geo.setAttribute(a, whole[a]);
  geo.instanceCount = segs * K;
  geo.boundingSphere = s.sphere.clone();
  geo.boundingSphere.radius += 0.01;
  geo.userData.sgHairSegments = segs;
  // the level of detail (hairLod): strands, segments per prefix, the mean width, children per strand, whether it is
  // thinned at all, and the share it may draw while the view moves (LIVE_SEGS over the whole file's segments)
  const on = slot !== 'lashes' && ns >= LOD.strands, all = Math.max(segs, fileSegs || 0) * K;
  geo.userData.sgLod = {strands: ns, cum, w: wSum / Math.max(1, segs * 2), K, M, seg, bend, on, cap: on ? Math.min(1, liveSegs(phone) / all) : 1, from: from0, sets: new Map([[0, whole]])};
  geo.userData.sgWhole = whole;
  const mesh = new THREE.Mesh(geo, hairMaterial(THREE, shared, {msaa, clones: K, slices: M, lamps}));
  if (slot === 'hair' || slot === 'brows') mesh.material.uniforms.sgWild.value = lamps ? Math.min(0.0015, long / ns * 0.0025) : Math.min(0.0045, long / ns * 0.007);
  // (as far as halfway to the next strand, were all of the style's spread over a scalp evenly; less for a curl or a braid, which would lose its shape)
  if (slot === 'hair' && lamps) {
    const each = long / ns, even = Math.sqrt(0.06 * segs / (ns * Math.max(segs, fileSegs || 0)));
    const apart = baby ? Math.max(even, gap) : even, few = Math.max(0, Math.min(1, (apart - 0.0024) / 0.0022)), curl = baby ? 1 : 1 - 0.6 * Math.max(0, Math.min(1, (bend / seg - 20) / 50));      // (apart: from root to root)
    const u = mesh.material.uniforms;
    let shade = 1;
    u.sgKin.value = Math.max(0.0006, Math.min(0.0017 + 0.0008 * few, 0.5 * apart) * curl);
    u.sgSparse.value = few * (baby || each > 0.03 ? 1 : 0);
    if (style) u.sgMid.value.fromArray(style.mid);
    if (u.sgSparse.value > 0) u.sgKins.value = 16;
    if (each < 0.012) { u.sgKins.value = 20; u.sgSpec.value *= 0.35; }       // (cut to the root: many, and dull)
    // (on Lucia and Jason themselves: hairs as fine as they are. Jason's skin has stubble painted on, which shows between them; Lucia's has none (bare): hers stand closer)
    if (each < 0.012 && !person) { u.sgWidth.value *= bare ? 0.62 : 0.45; shade = bare ? 0.26 : 0.42; }
    // (between braids and twists they lie in the braids' shadow: at the full light of fair hair they were a white band round the head)
    if (each < 0.012 && style) { const x = Math.max(0, Math.min(1, (style.tall - 0.3) / 0.25)); u.sgTone.value = 1 - 0.55 * x * x * (3 - 2 * x); }
    u.sgTone.value *= shade;
    u.sgAlong.value = Math.max(0, Math.min(1, (each - 0.03) / 0.03));
    u.sgVelvet.value = Math.max(0, Math.min(1, (0.018 - each) / 0.006));
  }
  mesh.material.uniforms.sgHasOcc.value = O ? 1 : 0;
  if (slot === 'beard') mesh.material.uniforms.sgWidth.value *= 0.32;   // stubble, not bristles: close up the full width reads as dashes
  if (slot === 'brows' && !on && lamps) { mesh.material.uniforms.sgTone.value = 0.6; mesh.material.uniforms.sgWidth.value *= 1.35; }      // EXTRAS: a pair of brows (stubble cut as brows has its own)
  if (slot === 'brows' && on && lamps && !person) { mesh.material.uniforms.sgTone.value = 0.42; mesh.material.uniforms.sgWidth.value *= 0.45; }       // (a buzz cut of Jason's that ships as brows)
  if (slot === 'brows' && !on && lamps && person) { mesh.material.uniforms.sgWidth.value *= 0.65; mesh.material.uniforms.sgKin.value = 0.0008; }      // (a person's: a third of the hairs a brow has)
  if (slot === 'lashes') { mesh.material.uniforms.sgTone.value = 0.3; mesh.material.uniforms.sgLift.value = 0.0012; }
  // where the strands leave the skin (viewer.js shades the scalp there), their mean colour and brightness
  geo.userData.sgRoots = roots;
  // EXTRAS: and where longer hair lies: the points of up to 2,500 strands past their roots (viewer-look.js covered)
  if (s.over) { geo.userData.sgOver = s.over.points; geo.userData.sgOver.step = s.over.step; }
  geo.userData.sgMean = s.mean;
  geo.userData.sgLong = long / Math.max(1, ns);                               // EXTRAS: how long a hair of it is
  geo.userData.sgTold = s.told && Math.min(...geo.userData.sgMean) < 0.9;     // EXTRAS: whether the file says what colour they are (some are stored white)
  mesh.name = s.name;
  mesh.position.copy(s.at.position); mesh.quaternion.copy(s.at.quaternion); mesh.scale.copy(s.at.scale);
  mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.userData = {...U, sgHair: slot, sgSegments: segs, ...(stray ? {sgStray: true} : {})};
  // a click on hair is tested against the strands' own lines (kept with the ribbons, never drawn)
  geo.userData.sgLine = s.line;
  mesh.raycast = hairRaycast(THREE);
  mesh.onBeforeRender = hairLod(THREE);
  return mesh;
}

// EXTRAS: how many straight pieces a segment of a strand needs to look round at ppm pixels a metre: seg metres long and turning
// by bend (radians) from the one before, one piece is seg * bend / 8 off the curve, n pieces that over n squared
export const piecesAt = (seg, bend, ppm) => Math.max(1, Math.ceil(Math.sqrt(seg * ppm * bend / 2.4) - 0.2));

// a ribbon mesh's level of detail, just before it is drawn (on every copy, as the pointer test): how wide its strands
// would be on screen at the hair's distance, the share of them drawn (lodShare) and how much wider each is drawn, so
// the hair covers the same share of the picture at any distance. Answers the share (for tests)
export function hairLod(THREE) {
  const c = new THREE.Vector3();
  return function (renderer, scene, camera, geometry, material) {
    const L = geometry?.userData?.sgLod, U = material?.uniforms;
    if (!L || !U?.sgLodWidth || !camera?.projectionMatrix) return 1;
    let share = 1, cuts = 1;
    if ((L.on || L.M > 1) && geometry.boundingSphere) {
      c.copy(geometry.boundingSphere.center).applyMatrix4(this.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const e = camera.projectionMatrix.elements, ry = U.sgRes?.value?.y || 600;
      // perspective: pixels per metre at that depth; orthographic: the same everywhere
      const ppm = camera.isOrthographicCamera ? e[5] * 0.5 * ry : e[5] * 0.5 * ry / Math.max(0.05, -c.z);
      if (L.on) share = lodShare(L.w * (U.sgWidth?.value ?? 1) * ppm, {px: U.sgLampN && U.sgThin ? U.sgThin.value : LOD.px});
      if (L.M > 1 && !U.sgCap) cuts = Math.min(L.M, piecesAt(L.seg, L.bend, ppm));
    }
    if (U.sgCuts) { U.sgCuts.value = cuts; geometry.setDrawRange(0, cuts * 6); }
    // while the view moves, a big style draws at most its share of LIVE_SEGS; the still picture draws it all
    if (U.sgCap) { share = Math.min(share, U.sgCap.value / Math.max(1, L.cum[L.strands] * L.K)); material.uniformsNeedUpdate = true; }     // EXTRAS: a lamp's picture (castMaterial)
    else if (U.sgLampN) share = Math.min(share, Math.max(L.cap ?? 1, U.sgLive?.value ?? 1));           // EXTRAS: all of them, unless the card is slow
    else if (!(U.sgStochastic?.value > 0.5)) share = Math.min(share, L.cap ?? 1);
    const n = Math.max(1, Math.min(L.strands, Math.round(share * L.strands)));
    // EXTRAS: under the lamps every pass draws another part of them (they lie in a random order), so all of them are in the
    // average of the passes, and a slow card's hair is as fine as a quick one's
    const parts = U.sgTurn && !U.sgCap ? Math.min(8, Math.ceil(L.strands / n - 0.001)) : 1, first = parts > 1 ? Math.round(Math.floor(U.sgTurn.value * parts) * (L.strands - n) / (parts - 1)) : 0;
    if (L.from && (L.first || 0) !== first) {
      L.first = first;
      if (L.sets.size > 40) L.sets = new Map([[0, L.sets.get(0)]]);
      const set = L.sets.get(first) || L.from(L.cum[first]);
      L.sets.set(first, set);
      for (const a in set) geometry.setAttribute(a, set[a]);
    }
    geometry.instanceCount = (L.cum[first + n] - L.cum[first]) * L.K;
    U.sgLodWidth.value = L.strands / n;
    return n / L.strands;
  };
}

// a ribbon mesh's pointer test (on every copy of it: a copy doesn't keep an own raycast): its lines, 4 mm wide
const proxies = new WeakMap();
export function hairRaycast(THREE) {
  return function (ray, hits) {
    const g = this.geometry?.userData?.sgLine;
    if (!g) return;
    let proxy = proxies.get(g);
    if (!proxy) { proxy = new THREE.LineSegments(g); proxies.set(g, proxy); }
    proxy.matrixWorld.copy(this.matrixWorld);
    const keep = ray.params.Line;
    ray.params.Line = {...(keep || {}), threshold: 0.004};
    const before = hits.length;
    try { proxy.raycast(ray, hits); } finally { ray.params.Line = keep; }
    for (let i = before; i < hits.length; i++) hits[i].object = this;
  };
}

// EXTRAS: a style as a whole: how long its strands are (long, metres), how much of all its hair is in strands of five centimetres and more
// (tall, 0 to 1) and about where the middle of the head under it is (mid)
function styleOf(lines) {
  let long = 0, n = 0, top = -Infinity, tall = 0, one = 0;
  const done = () => { long += one; if (one >= 0.05) tall += one; one = 0; };
  for (const o of lines) {
    const p = o.geometry.getAttribute('position'), idx = lineIndex(o);
    for (let s = 0; s < idx.length; s += 2) {
      const a = idx[s], b = idx[s + 1];
      if (!s || a !== idx[s - 1]) { done(); n++; top = Math.max(top, p.getY(a)); }
      one += Math.hypot(p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a));
    }
  }
  done();
  return n ? {long: long / n, tall: tall / Math.max(long, 1e-9), mid: [0, top - 0.09, 0]} : null;
}

// EXTRAS: up to five hairs that stand bolt upright on a head, left in one file by its makers, are taken out
export function dropStubs(root) {
  const out = [];
  root.traverse(o => { if ((o.isLineSegments || o.isLine) && stub(o)) out.push(o); });
  for (const o of out) o.removeFromParent();
}
function stub(o) {
  const p = o.geometry?.getAttribute('position'), i = p && lineIndex(o), n = i ? i.length >> 1 : 0, ends = [];
  for (let s = 0, from = 0; s < n; s++) if (s === n - 1 || i[s * 2 + 2] !== i[s * 2 + 1]) { if (ends.push([i[from * 2], i[(from + s + 1 >> 1) * 2], i[s * 2 + 1]]) > 5) return false; from = s + 1; }
  return ends.length > 0 && slotOf(o) === 'hair' && ends.every(([a, m, b]) => {
    const at = [a, m, b].map(k => [p.getX(k), p.getY(k), p.getZ(k)]), off = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]), long = off(at[0], at[2]);
    return long > 0.03 && at[2][1] - at[0][1] > 0.9 * long && off(at[0], at[1]) + off(at[1], at[2]) < 1.002 * long;
  });
}

// every strand line under root replaced by its ribbon mesh (slices between strands); answers the segments drawn
export async function buildAll(THREE, root, opts = {}) {
  const lines = linesOf(root);
  return drawAll(THREE, lines, await countAll(THREE, root, lines, opts), opts);
}
export const linesOf = root => { const l = []; root.traverse(o => { if (o.isLineSegments || o.isLine) l.push(o); }); return l; };
// EXTRAS: the two halves of it (strandsOf, ribbonsOf): all: for each line what is to be drawn, or null
export async function countAll(THREE, root, lines, opts = {}) {
  if (opts.fit) await opts.fit(root, lines.filter(o => slotOf(o) === 'hair'));                    // EXTRAS (viewer-fit.js)
  if (opts.lash) for (const o of lines) if (slotOf(o) === 'lashes') opts.lash(o, lineIndex(o));     // EXTRAS (viewer-brow.js)
  const fileSegs = countSegments(root);
  const occ = await shellOcclusion(THREE, lines.filter(o => slotOf(o) === 'hair'), opts.yieldFn);
  const style = opts.lamps && styleOf(lines.filter(o => slotOf(o) === 'hair')), all = [];         // EXTRAS
  for (const o of lines) {
    all.push(await strandsOf(THREE, o, {...opts, style, occ: occ.get(o) || null}));
    if (opts.yieldFn) await opts.yieldFn();
  }
  return {all, fileSegs, style};
}
export function drawAll(THREE, lines, {all, fileSegs, style}, opts = {}) {
  let segs = 0;
  lines.forEach((o, i) => {
    const m = all[i] && ribbonsOf(THREE, all[i], {...opts, fileSegs, style});
    if (!o.parent) return;
    if (m) { o.parent.add(m); segs += m.userData.sgSegments; }
    o.parent.remove(o);
    o.material?.dispose?.();
  });
  return segs;
}

// how deep each strand point sits under the groom's outer surface: the points of all the scalp strands in spherical
// bins around their centre (BINS), each bin's outer radius (the shell, smoothed over its neighbours), then per point
// 255 at the shell falling to about a fifth OCC_DEPTH metres inside. Answers Map(line object -> Uint8Array per vertex)
export const OCC_BINS = Object.freeze([24, 48]);
export const OCC_DEPTH = 0.014;
export async function shellOcclusion(THREE, lines, yieldFn = async () => {}) {
  const out = new Map();
  if (!lines.length) return out;
  const box = new THREE.Box3(), v = new THREE.Vector3();
  const pts = lines.map(o => { o.updateMatrix(); return {o, pos: o.geometry?.getAttribute('position'), m: o.matrix}; }).filter(x => x.pos && x.pos.count);
  for (const {pos, m} of pts) for (let i = 0; i < pos.count; i += 7) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m));
  if (box.isEmpty()) return out;
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  c.y -= size.y * 0.12;                          // nearer the skull's centre than the hair's (long hair hangs down)
  const [NT, NP] = OCC_BINS, rmax = new Float32Array(NT * NP);
  const bin = p => {
    const x = p.x - c.x, y = p.y - c.y, z = p.z - c.z, r = Math.hypot(x, y, z) || 1e-6;
    const th = Math.min(NT - 1, Math.floor(Math.acos(Math.max(-1, Math.min(1, y / r))) / Math.PI * NT));
    const ph = Math.min(NP - 1, Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 0.5) * NP));
    return [th * NP + ph, r];
  };
  for (const {pos, m} of pts) {
    for (let i = 0; i < pos.count; i++) { const [k, r] = bin(v.fromBufferAttribute(pos, i).applyMatrix4(m)); if (r > rmax[k]) rmax[k] = r; }
    await yieldFn();
  }
  // the shell smoothed: each bin the mean of the filled bins around it (stray strands don't make a shell of their own)
  const shell = new Float32Array(NT * NP);
  for (let t = 0; t < NT; t++) for (let p = 0; p < NP; p++) {
    let sum = 0, n = 0;
    for (let dt = -1; dt <= 1; dt++) for (let dp = -1; dp <= 1; dp++) {
      const tt = t + dt;
      if (tt < 0 || tt >= NT) continue;
      const r = rmax[tt * NP + ((p + dp + NP) % NP)];
      if (r > 0) { sum += r; n++; }
    }
    shell[t * NP + p] = n ? Math.max(rmax[t * NP + p], sum / n) : 0;
  }
  for (const {o, pos, m} of pts) {
    const a = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const [k, r] = bin(v.fromBufferAttribute(pos, i).applyMatrix4(m));
      const d = Math.max(0, shell[k] - r);
      a[i] = Math.round(255 * (0.18 + 0.82 * Math.exp(-d / OCC_DEPTH)));
    }
    out.set(o, a);
    await yieldFn();
  }
  return out;
}

// how many segments a hair file holds, before building it (the HD+ guard: past HAIR_MAX_SEGMENTS the web hair stays)
export function countSegments(root) {
  let n = 0;
  root?.traverse(o => {
    if (!(o.isLineSegments || o.isLine)) return;
    const g = o.geometry, c = g?.index ? g.index.count : g?.getAttribute('position')?.count || 0;
    n += o.isLineSegments ? c >> 1 : Math.max(0, c - 1);
  });
  return n;
}
