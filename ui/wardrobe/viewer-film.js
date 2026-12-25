// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): the picture of Lucia and Jason, frame by frame. The view used to be drawn once a frame with
// four samples a dot (stepped edges, hair made of dots) and was only cleaned up once everything stood still, which with
// the breathing on was never. Here every frame adds to the ones before it, the way the game itself draws:
// - EACH FRAME LOOKS FROM A PART OF A DOT ASIDE, and draws another even share of the thin hair strands. The picture shown
//   is the running average, so edges, hair and cloth are as smooth as if every frame were drawn a few dozen times.
// - WHAT MOVES TAKES ITS PAST WITH IT: when the camera turns, and when the character breathes, every dot asks where it was
//   a frame ago (from its distance and from the bones near it), so nothing smears.
// - A SLOW GRAPHICS CARD draws fewer dots a frame, and the average fills in the rest. The time a frame takes on the card
//   is measured, and the size follows it, so an old laptop runs it as well.
// - Creases and contact points are a little darker (from the distances, viewer-still.js has the same idea).
// - THE LAST STEP is a camera's: a soft shoulder for bright light, blacks that are not quite black, a little bloom.
// Once nothing moves it goes on for MAX_STILL frames and then stops drawing. three.js comes in as an argument.
export const MAX_STILL = Object.freeze({hd: 64, web: 40, phone: 32});
export const SCALES = Object.freeze([1, 0.84, 0.7, 0.58, 0.48]);          // the size drawn, as a share of the view's dots
export const SEGMENTS = 18;
const VERT = 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const RESOLVE = `
#define BONES ${SEGMENTS}
uniform highp sampler2D tNew, tDepth, tOld;
uniform vec2 uIn, uOut, uJit, uTex, uSide; uniform float uMix, uClip, uFirst, uSeed, uAO, uReach, uMost, uMoved; uniform vec4 uProj; uniform vec2 uZ;
uniform highp mat4 uBack, uNow, uWas;
uniform int uBones; uniform highp vec4 uA[ BONES ], uB[ BONES ], uX[ BONES ], uY[ BONES ], uQ[ BONES ];
varying vec2 vU;
float hash( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec4 fresh( vec2 p ) { return texelFetch( tNew, ivec2( clamp( p, vec2( 0.0 ), uIn - 1.0 ) ), 0 ); }
float depth( vec2 p ) { return texelFetch( tDepth, ivec2( clamp( p, vec2( 0.0 ), uIn - 1.0 ) ), 0 ).r; }
// where a dot of the small picture lies in front of the camera (metres; z away from it is positive here)
vec3 place( vec2 p, float d ) { float z = uZ.y / ( d * 2.0 - 1.0 + uZ.x ); vec2 n = ( p + 0.5 ) / uIn * 2.0 - 1.0; return vec3( ( n + uProj.zw ) / uProj.xy * z, - z ); }
// the same where it really is: what lies under clothes is drawn a little further off, and its alpha says how much (viewer-coat.js)
vec3 real( vec2 p ) { vec3 P = place( p, depth( p ) ); float by = fresh( p ).a - 1.0; return by > 0.0 ? P * ( 1.0 - by * 0.125 / length( P ) ) : P; }
float shade( vec2 p ) {
  vec3 P = real( p );
  vec3 r = real( p + vec2( 1.0, 0.0 ) ) - P, l = P - real( p - vec2( 1.0, 0.0 ) );
  vec3 t = real( p + vec2( 0.0, 1.0 ) ) - P, b = P - real( p - vec2( 0.0, 1.0 ) );
  vec3 N = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( t.z ) < abs( b.z ) ? t : b ) );
  float px = clamp( uReach * uProj.y * 0.5 * uIn.y / max( - P.z, 0.02 ), 3.0, uMost ), a = ( hash( p ) + uSeed ) * 6.2831853, s = 0.0, reach = px * 2.0 * max( - P.z, 0.02 ) / ( uProj.y * uIn.y );
  for ( int i = 0; i < 9; i ++ ) {
    float k = ( float( i ) + fract( hash( p.yx + 17.0 ) + uSeed * 1.7 ) ) / 9.0, g = a + float( i ) * 2.39996323;
    vec2 q = floor( p + 0.5 + vec2( cos( g ), sin( g ) ) * ( 1.0 + px * k * k ) );
    if ( q.x < 0.0 || q.y < 0.0 || q.x >= uIn.x || q.y >= uIn.y ) continue;
    vec3 v = real( q ) - P; float m = length( v );
    s += max( 0.0, dot( v, N ) / max( m, 1e-5 ) - 0.12 ) * clamp( 1.0 - m / ( reach * 1.6 ), 0.0, 1.0 );
  }
  return clamp( 1.0 - uAO * s / 9.0 * 1.9, 0.0, 1.0 );
}
vec3 ycc( vec3 c ) { return vec3( dot( c, vec3( 0.25, 0.5, 0.25 ) ), dot( c, vec3( 0.5, 0.0, -0.5 ) ), dot( c, vec3( -0.25, 0.5, -0.25 ) ) ); }
vec3 rgb( vec3 c ) { return vec3( c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z ); }
// the last picture between its dots, sharp (Catmull-Rom in five looks)
vec4 old( vec2 u ) {
  vec2 s = u * uOut, c = floor( s - 0.5 ) + 0.5, f = s - c, w0 = f * ( -0.5 + f * ( 1.0 - 0.5 * f ) ), w1 = 1.0 + f * f * ( -2.5 + 1.5 * f ), w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) ), w3 = f * f * ( -0.5 + 0.5 * f );
  vec2 w12 = w1 + w2, a = ( c - 1.0 ) / uOut, m = ( c + w2 / w12 ) / uOut, z = ( c + 2.0 ) / uOut;
  vec4 r = textureLod( tOld, vec2( m.x, a.y ), 0.0 ) * ( w12.x * w0.y ) + textureLod( tOld, vec2( a.x, m.y ), 0.0 ) * ( w0.x * w12.y ) + textureLod( tOld, m, 0.0 ) * ( w12.x * w12.y ) + textureLod( tOld, vec2( z.x, m.y ), 0.0 ) * ( w3.x * w12.y ) + textureLod( tOld, vec2( m.x, z.y ), 0.0 ) * ( w12.x * w3.y );
  r /= ( w12.x * w0.y ) + ( w0.x * w12.y ) + ( w12.x * w12.y ) + ( w3.x * w12.y ) + ( w12.x * w3.y );
  // (never brighter or darker than the four dots round the spot: a moving edge would grow an outline)
  ivec2 k = ivec2( c - 0.5 ), n = ivec2( uOut ) - 1;
  vec4 t0 = texelFetch( tOld, clamp( k, ivec2( 0 ), n ), 0 ), t1 = texelFetch( tOld, clamp( k + ivec2( 1, 0 ), ivec2( 0 ), n ), 0 ), t2 = texelFetch( tOld, clamp( k + ivec2( 0, 1 ), ivec2( 0 ), n ), 0 ), t3 = texelFetch( tOld, clamp( k + ivec2( 1, 1 ), ivec2( 0 ), n ), 0 );
  return clamp( r, min( min( t0, t1 ), min( t2, t3 ) ), max( max( t0, t1 ), max( t2, t3 ) ) );
}
void main() {
  vec2 q = vU * uIn, p = clamp( floor( q - uJit ), vec2( 0.0 ), uIn - 1.0 ), off = ( p + 0.5 + uJit - q ) * uOut / uIn;
  float d = depth( p );
  vec4 c = fresh( p );
  if ( uFirst > 0.5 && uIn.x < uOut.x - 0.5 ) c = textureLod( tNew, clamp( q - uJit, vec2( 0.5 ), uIn - 0.5 ) / uTex, 0.0 );
  c = min( c, vec4( vec3( 24.0 ), 1.0 ) );
  float dark = d < 1.0 && uAO > 0.0 ? shade( p ) : 1.0;
  vec3 mid = vec3( 0.0 ), wide = vec3( 0.0 ); vec2 near = p; float dn = d;
  if ( uClip > 0.0 || uMoved > 0.5 ) {
    vec3 m = vec3( 0.0 ), v = vec3( 0.0 );
    for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
      vec2 o = p + vec2( float( x ), float( y ) ); vec3 k = ycc( min( fresh( o ).rgb, vec3( 24.0 ) ) ); m += k; v += k * k;
      float z = depth( o ); if ( z < dn ) { dn = z; near = o; }
    }
    // what the past may look like here: what is around this dot now, and a little more where a crease comes and goes
    m /= 9.0; mid = m * dark; wide = sqrt( max( v / 9.0 - m * m, 0.0 ) ) * uClip + abs( m ) * 0.08 + 0.003;
  }
  c.rgb *= pow( vec3( dark ), vec3( 0.86, 1.02, 1.08 ) );                    // (a crease in skin is warm)
  if ( uFirst > 0.5 ) { gl_FragColor = c; return; }
  vec2 h = vU;
  if ( uMoved > 0.5 && dn < 1.0 ) {
    vec4 w = uBack * vec4( ( near + 0.5 ) / uIn * 2.0 - 1.0, dn * 2.0 - 1.0, 1.0 );
    vec3 P = w.xyz / w.w, D = vec3( 0.0 ); float all = 1e-9;
    for ( int i = 0; i < BONES; i ++ ) {
      if ( i >= uBones ) break;
      vec3 a = uA[ i ].xyz, e = uB[ i ].xyz - a, k = P - a; float t = clamp( dot( k, e ) / max( dot( e, e ), 1e-6 ), 0.0, 1.0 ), r = max( length( k - e * t ) - uA[ i ].w, 0.004 ), g = 1.0 / ( r * r * r );
      D += g * vec3( dot( uX[ i ], vec4( P, 1.0 ) ), dot( uY[ i ], vec4( P, 1.0 ) ), dot( uQ[ i ], vec4( P, 1.0 ) ) ); all += g;
    }
    vec4 s0 = uNow * vec4( P, 1.0 ), s1 = uWas * vec4( P + D / all, 1.0 );
    h += ( s1.xy / s1.w - s0.xy / s0.w ) * 0.5;
  }
  bool out2 = h.x < uSide.x || h.y < 0.0 || h.x > uSide.y || h.y > 1.0;
  vec2 far = abs( h - vU ) * uOut;
  vec4 o = max( far.x, far.y ) < 0.002 ? texelFetch( tOld, ivec2( gl_FragCoord.xy ), 0 ) : old( h );
  if ( uClip > 0.0 ) o.rgb = max( rgb( clamp( ycc( o.rgb ), mid - wide, mid + wide ) ), 0.0 );
  float k = out2 ? 1.0 : uMix;
  if ( uIn.x < uOut.x - 0.5 ) k = min( 1.0, k * exp( -1.6 * dot( off, off ) ) * 1.9 );
  c = mix( o, c, k );
  // (the picture is kept in 16 bits: small steps are rounded up or down by chance, so they are not lost)
  c *= 1.0 + ( hash( gl_FragCoord.xy + uSeed * 1013.0 ) - 0.5 ) / 1024.0;
  gl_FragColor = c;
}`;
const GLOW = `uniform highp sampler2D tNew; uniform vec2 px; uniform float uExposure; varying vec2 vU;
void main() {
  vec4 a = textureLod( tNew, vU + px * vec2( -1.0, -1.0 ), 0.0 ), b = textureLod( tNew, vU + px * vec2( 1.0, -1.0 ), 0.0 ), c = textureLod( tNew, vU + px * vec2( -1.0, 1.0 ), 0.0 ), d = textureLod( tNew, vU + px * vec2( 1.0, 1.0 ), 0.0 );
  vec3 s = ( a.rgb / ( 1.0 + max( a.r, max( a.g, a.b ) ) ) + b.rgb / ( 1.0 + max( b.r, max( b.g, b.b ) ) ) + c.rgb / ( 1.0 + max( c.r, max( c.g, c.b ) ) ) + d.rgb / ( 1.0 + max( d.r, max( d.g, d.b ) ) ) ) * 0.25 * uExposure;
  gl_FragColor = vec4( max( s - 0.42, 0.0 ) * 2.2, 1.0 );
}`;
// the tone curves: 0 none, 1 ACES, 2 Khronos Neutral (both as three.js has them), 3 ours
export const TONE = `
vec3 rrtOdt( vec3 v ) { vec3 a = v * ( v + 0.0245786 ) - 0.000090537; vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }
vec3 aces( vec3 c ) {
  const mat3 IN = mat3( vec3( 0.59719, 0.07600, 0.02840 ), vec3( 0.35458, 0.90834, 0.13383 ), vec3( 0.04823, 0.01566, 0.83777 ) );
  const mat3 OUT = mat3( vec3( 1.60475, -0.10208, -0.00327 ), vec3( -0.53108, 1.10813, -0.07276 ), vec3( -0.07367, -0.00605, 1.07602 ) );
  return clamp( OUT * rrtOdt( IN * ( c / 0.6 ) ), 0.0, 1.0 );
}
vec3 neutral( vec3 c ) {
  float x = min( c.r, min( c.g, c.b ) ), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float peak = max( c.r, max( c.g, c.b ) );
  if ( peak < 0.76 ) return c;
  float d = 0.24, np = 1.0 - d * d / ( peak + d - 0.76 );
  c *= np / peak;
  return mix( c, vec3( np ), 1.0 - 1.0 / ( 0.15 * ( peak - np ) + 1.0 ) );
}
// a film camera's: straight in the middle, a long soft shoulder, colours that pale as they burn. The curve is worked out
// on the light's brightness and on each colour, half and half, so skin keeps its hue and a lamp still turns white
vec3 curve( vec3 x ) { return x * ( 1.0 + x * 0.14 ) / ( 1.0 + x * 1.02 ); }
vec3 film( vec3 c, vec4 look ) {
  float l = max( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-5 );
  l = pow( l / 0.18, look.x ) * 0.18 / l; c *= l;                              // contrast, round a middle grey
  float g = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 a = c * ( curve( vec3( g ) ) / max( g, 1e-5 ) ), b = curve( c );
  c = mix( b, a, 0.45 );
  g = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = max( mix( vec3( g ), c, look.y ), 0.0 );
  return clamp( c, 0.0, 1.0 );
}
vec3 srgb( vec3 c ) { return mix( pow( c, vec3( 0.41666 ) ) * 1.055 - 0.055, c * 12.92, vec3( lessThanEqual( c, vec3( 0.0031308 ) ) ) ); }
// mode as above; look: contrast, saturation, how far black is lifted (towards a cool violet), bloom
vec3 developed( vec3 c, vec3 glow, float exposure, int mode, vec4 look ) {
  c = c * exposure + glow * look.w;
  if ( mode == 3 ) { c = srgb( film( c, look ) ); return c + look.z * vec3( 0.85, 0.72, 1.1 ) * ( 1.0 - c ) * ( 1.0 - c ); }
  c = mode == 1 ? aces( c ) : mode == 2 ? neutral( c ) : clamp( c, 0.0, 1.0 );
  return srgb( clamp( c, 0.0, 1.0 ) );
}`;
const SHOW = `uniform highp sampler2D tNew; uniform highp sampler2D tGlow; uniform vec2 px; uniform float uExposure, uSharp, uSeed, uMono, uWhole; uniform int uMode; uniform vec4 uLook, uFrom; varying vec2 vU;
${TONE}
float hash( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec3 one( vec4 a ) { return a.rgb / max( a.a, 0.001 ); }
void main() {
  vec4 a = textureLod( tNew, vU, 0.0 );
  if ( a.a <= 0.0005 ) { gl_FragColor = vec4( 0.0 ); return; }
  vec3 c = one( a );
  if ( uSharp > 0.0 ) {
    // a touch sharper, never past what is around it
    vec4 n = textureLod( tNew, vU + vec2( 0.0, px.y ), 0.0 ), s = textureLod( tNew, vU - vec2( 0.0, px.y ), 0.0 ), e = textureLod( tNew, vU + vec2( px.x, 0.0 ), 0.0 ), w = textureLod( tNew, vU - vec2( px.x, 0.0 ), 0.0 );
    if ( min( min( n.a, s.a ), min( e.a, w.a ) ) > 0.98 ) {
      vec3 lo = min( c, min( min( n.rgb, s.rgb ), min( e.rgb, w.rgb ) ) ), hi = max( c, max( max( n.rgb, s.rgb ), max( e.rgb, w.rgb ) ) );
      c = clamp( c + ( c - ( n.rgb + s.rgb + e.rgb + w.rgb ) * 0.25 ) * uSharp, lo, hi );
    }
  }
  vec2 g = uFrom.xy + vU * uFrom.zw;
  vec3 glow = uLook.w > 0.0 ? textureLod( tGlow, g, 1.0 ).rgb * 0.4 + textureLod( tGlow, g, 2.5 ).rgb * 0.35 + textureLod( tGlow, g, 4.0 ).rgb * 0.25 : vec3( 0.0 );
  c = developed( max( c, 0.0 ), glow, uExposure, uMode, uLook );
  if ( uMono > 0.5 ) c = vec3( clamp( ( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) - 0.5 ) * 1.08 + 0.5, 0.0, 1.0 ) );
  float al = a.a > 0.995 ? 1.0 : a.a;                        // an average of many passes: whole is whole
  c = clamp( c + ( hash( gl_FragCoord.xy + uSeed * 517.0 ) - 0.5 ) / 255.0, 0.0, 1.0 );      // (no bands in a soft shade)
  gl_FragColor = vec4( uWhole > 0.5 ? c : c * al, al );
}`;

// how long the card takes for a frame, in milliseconds, smoothed. Read a few frames later, so nothing waits for it
function stopwatch(gl) {
  let ext = null; try { ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch { /* not offered */ }
  const open = [], S = {ms: 0, seen: 0};
  let on = null, t0 = 0;
  const add = ms => { if (!(ms >= 0 && ms < 2000)) return; S.seen++; S.ms = S.seen < 4 ? ms : S.ms * 0.85 + Math.min(ms, S.ms * 2.5) * 0.15; };          // (one long frame, while something loads, is no slow card)
  S.start = () => {
    S.read();
    if (ext) { if (open.length > 5) return; try { on = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, on); } catch { on = null; } } else t0 = performance.now();
  };
  S.stop = () => {
    if (ext) { if (on) { gl.endQuery(ext.TIME_ELAPSED_EXT); open.push(on); on = null; } return; }
    // without the timer: from the frame handed over to the card's word that it is done (a little too long, never too short)
    if (S.busy || !gl.fenceSync) return;
    const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), from = t0; gl.flush(); S.busy = true;
    const ask = () => { if (gl.isContextLost()) { S.busy = false; return; } const r = gl.clientWaitSync(f, 0, 0); if (r === gl.TIMEOUT_EXPIRED && performance.now() - from < 400) { setTimeout(ask, 1); return; } gl.deleteSync(f); S.busy = false; add(performance.now() - from); };
    setTimeout(ask, 1);
  };
  S.read = () => {
    if (!ext) return;
    const off = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (open.length && gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE)) { const q = open.shift(); if (!off) add(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
  };
  S.forget = () => { S.seen = 0; };
  return S;
}

// three: the THREE namespace. size: {w, h} for a picture off the screen, else the view's own
export function createFilm(THREE, renderer, {kind = 'hd', size = null} = {}) {
  const half = {type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false}, own = [], keep = o => (own.push(o), o), v4 = () => Array.from({length: SEGMENTS}, () => new THREE.Vector4());
  const scn = keep(new THREE.WebGLRenderTarget(1, 1, {...half, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1)}));
  const past = [0, 1].map(() => keep(new THREE.WebGLRenderTarget(1, 1, {...half, depthBuffer: false})));
  const glow = keep(new THREE.WebGLRenderTarget(1, 1, {...half, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter}));
  const mat = (fragmentShader, uniforms) => keep(new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false}));
  const v2 = () => ({value: new THREE.Vector2()}), m4 = () => ({value: new THREE.Matrix4()}), val = value => ({value});
  const resolve = mat(RESOLVE, {tNew: val(scn.texture), tDepth: val(scn.depthTexture), tOld: val(null), uIn: v2(), uOut: v2(), uJit: v2(), uTex: v2(), uSide: v2(), uMix: val(1), uClip: val(0), uFirst: val(1), uSeed: val(0), uAO: val(0.6), uReach: val(0.05), uMost: val(80), uMoved: val(0),
    uProj: val(new THREE.Vector4()), uZ: v2(), uBack: m4(), uNow: m4(), uWas: m4(), uBones: val(0), uA: val(v4()), uB: val(v4()), uX: val(v4()), uY: val(v4()), uQ: val(v4())});
  const bright = mat(GLOW, {tNew: val(null), px: v2(), uExposure: val(1)});
  const show = mat(SHOW, {tNew: val(null), tGlow: val(glow.texture), px: v2(), uExposure: val(1), uSharp: val(0.2), uSeed: val(0), uMode: val(3), uMono: val(0), uWhole: val(0), uFrom: val(new THREE.Vector4(0, 0, 1, 1)), uLook: val(new THREE.Vector4(1, 1, 0, 0))});
  const quad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2))), flat = new THREE.Camera(); quad.frustumCulled = false; flat.matrixWorldAutoUpdate = false;
  const watch = stopwatch(renderer.getContext()), buf = new THREE.Vector2(), kept = new THREE.Vector4(), now = new THREE.Matrix4(), was = new THREE.Matrix4(), back = new THREE.Matrix4();
  const st = {w: 0, h: 0, x0: 0, x1: 0, n: 0, i: 0, at: 0, level: 0, now: 0, calm: 0, wait: 24, grew: -1e9, first: true};
  const max = MAX_STILL[kind] || MAX_STILL.web;
  function fit() {
    if (size) buf.set(size.w, size.h); else renderer.getDrawingBufferSize(buf);
    const w = Math.max(1, buf.x | 0), h = Math.max(1, buf.y | 0);
    if (w === st.w && h === st.h) return;
    st.w = w; st.h = h; st.first = true; st.n = 0;
    scn.setSize(w, h); for (const p of past) p.setSize(w, h); glow.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
  }
  const inner = () => { const k = SCALES[st.now]; return [Math.max(1, Math.round(st.w * k)), Math.max(1, Math.round(st.h * k))]; };
  const run = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(quad, flat); };
  // only the part of the canvas inside the window is worked on (the view may reach past its edge). part: its two sides, 0 to 1
  function cut(part) {
    const a = part ? Math.max(0, Math.floor(part[0] * st.w)) : 0, z = part ? Math.min(st.w, Math.ceil(part[1] * st.w)) : st.w;
    if (a < st.x0 || z > st.x1) st.first = true;
    st.x0 = a; st.x1 = z;
    for (const p of past) { p.scissor.set(a, 0, z - a, st.h); p.scissorTest = z - a < st.w; }
    resolve.uniforms.uSide.value.set(a / st.w, z / st.w);
  }
  // the card's time decides the size drawn. want: the milliseconds a frame may take. A smaller picture saves its dots' time
  // and not the rest (measured: a third of it is shadows and strands), so what a larger one will take is known beforehand;
  // where it took longer after all, the next try waits
  const cost = l => 0.37 + 0.63 * SCALES[l] * SCALES[l];
  function pace(want) {
    if (size || watch.seen < 8) return;
    if (watch.ms > want * 1.35 && st.level < SCALES.length - 1) { if (st.i - st.grew < 300) st.wait = Math.min(2400, st.wait * 4); st.level++; st.calm = 0; watch.forget(); }
    else if (st.level > 0 && watch.ms * cost(st.level - 1) / cost(st.level) < want * 1.15) { if (++st.calm > st.wait) { st.level--; st.calm = 0; st.grew = st.i; watch.forget(); } } else st.calm = 0;
  }
  // the size of the next frame: a picture that stands still is finished with all its dots, on any card that takes less
  // than a blink for it. Answers its level
  function plan(still = false) { return st.now = still && st.n >= 5 && watch.ms / cost(st.level) < 70 ? 0 : st.level; }
  // one frame, in passes parts. first(): the shadows, counted in the frame's time; changed: what is drawn is not what it was; segments():
  // the bones that moved (createTrail); before(i, w, h): before each part is drawn, its number and its size; exposure, mode, look, mono:
  // how it is developed; want: the milliseconds it may take; part: the sides of what can be seen (cut); silent: not shown yet;
  // view: this is a part of a larger picture, {W, H: all of it, x, y: where this part begins, most: how far a crease may reach}.
  // Answers {calls, triangles}
  function frame(scene, camera, {passes = 1, changed = false, segments = null, before = null, exposure = 1, mode = 1, look = null, mono = false, want = 11, ao = 0.6, sharp = 0.2, first = null, part = null, silent = false, view = null} = {}) {
    fit(); cut(part); if (st.now === st.level) pace(want);
    const s = {t: renderer.getRenderTarget(), c: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), auto: renderer.autoClear, aspect: camera.aspect};
    const [w, h] = inner(), R = resolve.uniforms;
    let info = null;
    const timed = st.now === st.level;
    if (timed) watch.start(); else watch.read();
    try {
      first?.();
      renderer.setClearColor(0x000000, 0);
      camera.updateMatrixWorld();
      now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const turned = !st.first && !same(now, was), bones = segments ? segments() : 0;
      if (st.first) was.copy(now);
      // how much the new part counts: all of it at first, an even share while nothing moves, more while something does
      const cap = turned ? 7 : changed ? 9 : bones ? 22 : Infinity;
      for (let p = 0; p < passes; p++) {
        const i = ++st.i, fr = x => x - Math.floor(x), jx = fr(0.5 + i * 0.7548776662) - 0.5, jy = fr(0.5 + i * 0.5698402910) - 0.5, moved = p === 0 && (turned || bones > 0);
        before?.(i, w, h);
        const V = view || {W: st.w, H: st.h, x: 0, y: 0, most: 0.09 * h};
        camera.setViewOffset(V.W, V.H, V.x + jx * st.w / w, V.y + jy * st.h / h, st.w, st.h); R.uMost.value = V.most;
        scn.viewport.set(0, 0, w, h); scn.scissor.set(Math.floor(st.x0 * w / st.w), 0, Math.min(w, Math.ceil((st.x1 - st.x0) * w / st.w) + 1), h); scn.scissorTest = true;
        renderer.setRenderTarget(scn); renderer.autoClear = true; renderer.render(scene, camera);
        const ri = renderer.info.render; info = {calls: ri.calls, triangles: ri.triangles};
        const e = camera.projectionMatrix.elements;
        R.uProj.value.set(e[0], e[5], e[8], e[9]); R.uZ.value.set(e[10], e[14]);
        back.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
        camera.clearViewOffset();
        st.n = st.first ? 1 : Math.min(st.n + 1, cap);
        R.uBack.value.copy(back); R.uNow.value.copy(now); R.uWas.value.copy(was); R.uBones.value = moved ? bones : 0;
        R.uIn.value.set(w, h); R.uOut.value.set(st.w, st.h); R.uTex.value.set(st.w, st.h); R.uJit.value.set(jx, -jy);
        R.uFirst.value = st.first ? 1 : 0; R.uMix.value = 1 / st.n; R.uMoved.value = moved && !st.first ? 1 : 0; R.uClip.value = turned || changed ? 1.6 : 0; R.uSeed.value = fr(i * 0.618034); R.uAO.value = ao;
        R.tOld.value = past[st.at].texture; st.at ^= 1;
        renderer.autoClear = false;
        run(resolve, past[st.at]);
        st.first = false;
      }
      was.copy(now);
      if (!silent) develop(null, {exposure, mode, look, mono, sharp});
    } finally {
      camera.clearViewOffset(); camera.aspect = s.aspect; camera.updateProjectionMatrix();
      renderer.setRenderTarget(s.t); renderer.setClearColor(s.c, s.a); renderer.autoClear = s.auto;
      if (timed) watch.stop();
    }
    return info;
  }
  // the light that spills over from what is bright: a small picture of it
  function spill(exposure = 1) { bright.uniforms.tNew.value = past[st.at].texture; bright.uniforms.px.value.set(1 / st.w, 1 / st.h); bright.uniforms.uExposure.value = exposure; renderer.autoClear = false; run(bright, glow); return glow.texture; }
  // the average as the screen shows it, on the screen (null) or in a picture. For a picture: from: a whole picture's spill() and
  // which part of it this is ({texture, at: [left, bottom, width, height], 0 to 1}); whole: the colours not times their share
  function develop(target, {exposure = 1, mode = 1, look = null, mono = false, sharp = 0.2, from = null, whole = false} = {}) {
    const S = show.uniforms;
    renderer.autoClear = false;
    if (look?.[3] > 0 && !from) spill(exposure);
    S.tGlow.value = from?.texture || glow.texture; S.uFrom.value.set(...(from?.at || [0, 0, 1, 1])); S.uWhole.value = whole ? 1 : 0;
    S.tNew.value = past[st.at].texture; S.px.value.set(1 / st.w, 1 / st.h); S.uExposure.value = exposure; S.uMode.value = mode; S.uMono.value = mono ? 1 : 0; S.uSharp.value = sharp; S.uSeed.value = (st.i * 0.618034) % 1; S.uLook.value.set(...(look || [1, 1, 0, 0]));
    const some = !target && st.x1 - st.x0 < st.w, test = renderer.getScissorTest(), pr = renderer.getPixelRatio();
    if (some) { renderer.getScissor(kept); renderer.setScissor(st.x0 / pr, 0, (st.x1 - st.x0) / pr, st.h / pr); renderer.setScissorTest(true); }
    run(show, target);
    if (some) { renderer.setScissor(kept); renderer.setScissorTest(test); }
  }
  const same = (a, b) => { for (let i = 0; i < 16; i++) if (Math.abs(a.elements[i] - b.elements[i]) > 1e-6) return false; return true; };
  return {frame, plan, develop, spill, uniforms: resolve.uniforms, target: scn, watch, get past() { return past[st.at]; },
    // what is drawn has changed for good (another outfit, another light): the average starts over, softly
    renew() { st.n = Math.min(st.n, 3); }, restart() { st.first = true; st.n = 0; },
    get done() { return st.n >= max; }, get count() { return st.n; }, get max() { return max; }, get level() { return st.level; }, set level(l) { st.now = st.level = Math.max(0, Math.min(SCALES.length - 1, l)); }, get size() { return inner(); },
    dispose() { scn.depthTexture?.dispose(); for (const o of own.splice(0)) o.dispose(); }};
}

// ---- where each part of the body was a frame ago: [bone, the next one along, how thick (metres)]
export const BODY = Object.freeze([['SKEL_Head', null, 0.09], ['SKEL_Neck0', 'SKEL_Head', 0.05], ['SKEL_Spine6', 'SKEL_Neck0', 0.1], ['SKEL_Spine4', 'SKEL_Spine6', 0.11], ['SKEL_Spine2', 'SKEL_Spine4', 0.11], ['SKEL_Spine_Root', 'SKEL_Spine2', 0.11], ['SKEL_Pelvis', 'SKEL_Spine_Root', 0.12],
  ['SKEL_L_UpperArm', 'SKEL_L_Forearm', 0.045], ['SKEL_L_Forearm', 'SKEL_L_Hand', 0.035], ['SKEL_L_Hand', null, 0.04], ['SKEL_R_UpperArm', 'SKEL_R_Forearm', 0.045], ['SKEL_R_Forearm', 'SKEL_R_Hand', 0.035], ['SKEL_R_Hand', null, 0.04],
  ['SKEL_L_Thigh', 'SKEL_L_Calf', 0.075], ['SKEL_L_Calf', 'SKEL_L_Foot', 0.05], ['SKEL_R_Thigh', 'SKEL_R_Calf', 0.075], ['SKEL_R_Calf', 'SKEL_R_Foot', 0.05]]);
export function createTrail(THREE) {
  let last = null, base = null;
  const inv = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    // R: the film's uniforms. Fills in the bones' moves since the last call and answers how many there are (0: none moved)
    step(from, R) {
      const list = BODY.map(([n, to, thick]) => [from?.bones?.get(n), to && from?.bones?.get(to), thick]).filter(x => x[0]);
      if (!list.length) { last = null; return 0; }
      const nowAt = list.map(([bone]) => bone.matrixWorld.clone());
      let n = 0;
      if (last && base === from && last.length === nowAt.length) {
        let most = 0;
        list.forEach(([bone, to, thick], i) => {
          a.setFromMatrixPosition(bone.matrixWorld);
          if (to) b.setFromMatrixPosition(to.matrixWorld); else b.copy(a).addScaledVector(a.clone().sub(bone.parent ? b.setFromMatrixPosition(bone.parent.matrixWorld).clone() : a).normalize(), 0.08);
          const D = inv.copy(nowAt[i]).invert().premultiply(last[i]).elements;
          R.uA.value[i].set(a.x, a.y, a.z, thick); R.uB.value[i].set(b.x, b.y, b.z, 0);
          R.uX.value[i].set(D[0] - 1, D[4], D[8], D[12]); R.uY.value[i].set(D[1], D[5] - 1, D[9], D[13]); R.uQ.value[i].set(D[2], D[6], D[10] - 1, D[14]);
          most = Math.max(most, Math.abs(last[i].elements[12] - nowAt[i].elements[12]), Math.abs(last[i].elements[13] - nowAt[i].elements[13]), Math.abs(last[i].elements[14] - nowAt[i].elements[14]), Math.abs(D[4]) * 0.3, Math.abs(D[8]) * 0.3, Math.abs(D[9]) * 0.3);
        });
        n = most > 1e-6 ? list.length : 0;
      }
      last = nowAt; base = from;
      return n;
    },
    forget() { last = null; },
  };
}
