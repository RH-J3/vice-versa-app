// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): what Lucia, Jason and their clothes are made of, under the soft lamps (viewer-lamps.js).
// viewer-look.js does the same work for a plain 3D light (Simple quality); this is the full version:
// - SKIN. Light goes in and comes out a little further on, red furthest: every lamp lights red, green and blue with their
//   own softness, and a shadow's edge glows red where the skin is thin. Two highlights, a broad and a fine one, both
//   broken by pores (viewer-cloth.js). A soft down catches the light at the edge.
// - EYES. The white is shaded by the lids, the iris lies behind the clear cornea and moves behind it as you look round it,
//   its edge is dark, and the lamp makes it glow on the far side. (The files give the picture of an iris on a ball.)
// - CLOTH. The threads of its fabric, matt or shiny as that fabric is, light caught in loose fibres at the edge, and
//   denim that is worn pale where denim wears.
// - Everything the viewer already asks of a material: cross-fades, the glow of a picked piece, the scalp under the hair,
//   a piece drawn a little behind the one over it.
// three.js comes in as an argument.
export const EYE_SHADER = '89a1cf72';
const shaderOf = name => (/shader\d+_([0-9a-f]{8})/.exec(String(name || '')) || [])[1] || '';
export const isEye = m => shaderOf(m?.name) === EYE_SHADER;

const VERT_HEAD = `
uniform float sgInset; uniform float sgInsetAll; attribute float sginset; varying vec2 vSgUv; varying vec3 vSgAt;
#ifdef SG_SCALP
attribute float sgscalp; varying float vSgScalp; attribute float sgbrow; varying float vSgBrow;
#endif
#ifdef SG_EYE
varying vec3 vSgX; varying vec3 vSgY; varying vec3 vSgZ;
#endif
`;
const VERT_BODY = `#include <project_vertex>
  vSgUv = uv;
  #ifdef USE_SKINNING
  vSgAt = ( bindMatrix * vec4( position, 1.0 ) ).xyz;
  #else
  vSgAt = position;
  #endif
  #ifdef SG_SCALP
  vSgScalp = sgscalp; vSgBrow = sgbrow;
  #endif
  #ifdef SG_EYE
  {
    #ifdef USE_SKINNING
    mat3 sgM = mat3( modelViewMatrix * bindMatrixInverse * ( boneMatX * skinWeight.x + boneMatY * skinWeight.y + boneMatZ * skinWeight.z + boneMatW * skinWeight.w ) );
    #else
    mat3 sgM = mat3( modelViewMatrix );
    #endif
    vSgX = sgM[ 0 ]; vSgY = sgM[ 1 ]; vSgZ = sgM[ 2 ];
  }
  #endif
  {
    float sgK = sgInset * ( sgInsetAll > 0.5 ? 1.0 : sginset );
    if ( sgK > 0.0 ) {
      vec4 sgQ = projectionMatrix * vec4( mvPosition.xyz + normalize( mvPosition.xyz ) * sgK, 1.0 );
      gl_Position.z = sgQ.z / sgQ.w * gl_Position.w;
    }
  }`;
const HEAD = `
uniform float sgFade; uniform float sgFadeSide; uniform vec3 sgRim; uniform float sgTick;
uniform sampler2D sgTile; uniform vec4 sgWeave; uniform vec4 sgFeel;
varying vec2 vSgUv; varying vec3 vSgAt; vec3 sgFlatN; vec3 sgDots = vec3( 0.5 );
float sgHash( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float sgNoise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  vec4 a = vec4( 0.0, 1.0, 0.0, 1.0 ) + dot( i, vec3( 1.0, 57.0, 113.0 ) ), h = a + vec4( 0.0, 0.0, 57.0, 57.0 );
  h.xy = a.xy; vec4 u = fract( sin( h ) * 43758.5453 ), v = fract( sin( h + 113.0 ) * 43758.5453 );
  vec2 x = mix( mix( u.xz, u.yw, f.x ), mix( v.xz, v.yw, f.x ), f.z );
  return mix( x.x, x.y, f.y );
}
// bumps along the picture's own directions, whatever the mesh knows of them
vec3 sgBump( vec3 N, vec3 p, vec2 uv, vec2 s ) {
  vec3 q0 = dFdx( p ), q1 = dFdy( p ); vec2 s0 = dFdx( uv ), s1 = dFdy( uv );
  vec3 a = cross( q1, N ), b = cross( N, q0 ), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max( dot( T, T ), dot( B, B ) ), k = d > 0.0 ? inversesqrt( d ) : 0.0;
  return normalize( N + T * k * s.x + B * k * s.y );
}
#ifdef SG_SCALP
uniform vec3 sgScalpCol; varying float vSgScalp; uniform float sgBrow; varying float vSgBrow;
#endif
#ifdef SG_SKIN
uniform vec3 sgScatter; uniform vec3 sgWrap;
#endif
#ifdef SG_EYE
varying vec3 vSgX; varying vec3 vSgY; varying vec3 vSgZ; float sgLid = 1.0; float sgIris = 0.0;
#endif
`;
// ---- the diffuse and the highlight of one lamp, for each kind of surface (put in place of three.js's own two lines)
const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
const SHINE = 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );';
const SKIN_DIFFUSE = `{
    vec3 sgL = directLight.direction;
    vec3 sgNL = vec3( dot( normalize( mix( geometryNormal, sgFlatN, 0.72 ) ), sgL ), dot( normalize( mix( geometryNormal, sgFlatN, 0.38 ) ), sgL ), dot( normalize( mix( geometryNormal, sgFlatN, 0.15 ) ), sgL ) );
    vec3 sgD = saturate( ( sgNL + sgWrap ) / ( 1.0 + sgWrap ) );
    vec3 sgBand = sgScatter * 0.35 * max( sgD.r - saturate( sgNL.b ), 0.0 );
    float sgEdge = pow( 1.0 - saturate( dot( sgFlatN, geometryViewDir ) ), 4.0 ) * 0.10 * saturate( sgNL.g * 0.7 + 0.4 );
    reflectedLight.directDiffuse += ( ( sgD + sgBand ) * BRDF_Lambert( material.diffuseColor ) + sgEdge * RECIPROCAL_PI ) * directLight.color;
  }`;
const SKIN_SHINE = `{
    PhysicalMaterial sgM = material; float sgGate = saturate( 5.0 * dot( sgFlatN, directLight.direction ) );
    sgM.roughness = min( 1.0, material.roughness * 1.15 ); vec3 sgS = 0.85 * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, sgM );
    sgM.roughness = max( 0.09, material.roughness * 0.55 ); sgS += 0.15 * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, sgM );
    reflectedLight.directSpecular += irradiance * sgGate * sgS;
  }`;
const CLOTH_DIFFUSE = `{
    float sgNL = dot( geometryNormal, directLight.direction ), sgD = saturate( ( sgNL + 0.22 ) / 1.22 ); sgD *= mix( 0.86, 1.0, sgD );
    float sgE = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 ) * sgFeel.x * saturate( sgNL * 0.6 + 0.45 );
    reflectedLight.directDiffuse += directLight.color * ( sgD * BRDF_Lambert( material.diffuseColor ) + sgE * RECIPROCAL_PI * ( 0.35 * sqrt( material.diffuseColor ) * 0.5 + 0.006 ) );
  }`;
const EYE_DIFFUSE = `{
    // the iris turns towards the lamp's far side: light that came in through the clear front lands there
    vec3 sgL = directLight.direction; vec2 sgAt2 = vec2( dot( sgL, normalize( vSgX ) ), dot( sgL, normalize( vSgY ) ) );
    float sgD = mix( saturate( dot( geometryNormal, sgL ) * 0.85 + 0.15 ), saturate( dot( normalize( vSgZ ), sgL ) ) * ( 1.0 + 1.6 * pow( saturate( dot( - sgRing, sgAt2 ) ), 2.0 ) ), sgIris );
    reflectedLight.directDiffuse += sgD * sgLid * directLight.color * BRDF_Lambert( material.diffuseColor );
  }`;

const SCALP_COLOUR = `
  #ifdef USE_MAP
  { vec3 sgB = texture2D( map, vMapUv, 3.0 ).rgb, sgW = texture2D( map, vMapUv, 6.2 ).rgb; float sgD = saturate( dot( sgW - sgB, vec3( 0.2126, 0.7152, 0.0722 ) ) / max( 0.02, dot( sgW, vec3( 0.2126, 0.7152, 0.0722 ) ) ) - 0.03 ); sgB *= 1.0 - 0.75 * saturate( sgD * 2.2 ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuse * mix( sgB, sampledDiffuseColor.rgb, 0.3 ), sgBrow * smoothstep( 0.05, 0.3, vSgBrow ) ); }
  #endif
  diffuseColor.rgb = mix( diffuseColor.rgb, sgScalpCol, vSgScalp * 0.86 );`;
// the colour of a surface, before any light. sgWeave: how often the tile repeats, its bumps, its light and dark, how worn;
// sgFeel: fibres at the edge, how matt, how much shine is left, the darkest a colour's weakest part may be
const SKIN_COLOUR = `
  sgDots = texture2D( sgTile, vSgUv * sgWeave.x ).rgb;
  {
    float n = sgNoise( vSgAt * 46.0 ), m = sgNoise( vSgAt * 17.0 + 7.0 );
    diffuseColor.rgb *= 1.0 + ( n - 0.5 ) * vec3( 0.07, 0.09, 0.09 ) + ( m - 0.5 ) * vec3( 0.05, 0.09, 0.1 );
    diffuseColor.rgb *= mix( 1.0, sgDots.b * 2.0, 0.22 * sgWeave.z );
  }`;
const CLOTH_COLOUR = `
  sgDots = texture2D( sgTile, vSgUv * sgWeave.x ).rgb;
  {
    float top = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
    diffuseColor.rgb = max( diffuseColor.rgb, vec3( top * sgFeel.w ) );
    #ifdef SG_WASH
    {
      // worn denim: pale where a leg bends and rubs (the front of the thigh, the knee), cloudy all over, darker at the
      // sides; the white threads show where the blue has gone
      vec3 a = vSgAt; float cloud = sgNoise( a * vec3( 9.0, 5.0, 9.0 ) ) * 0.6 + sgNoise( a * vec3( 31.0, 17.0, 31.0 ) + 3.0 ) * 0.4;
      float front = smoothstep( -0.01, 0.07, a.z ), thigh = exp( - pow( ( a.y + 0.2 ) / 0.17, 2.0 ) ), knee = exp( - pow( ( a.y + 0.45 ) / 0.06, 2.0 ) ) * 0.55, seat = ( 1.0 - front ) * exp( - pow( ( a.y + 0.06 ) / 0.09, 2.0 ) ) * 0.6;
      float pale = saturate( ( front * max( thigh, knee ) + seat ) * ( 0.45 + cloud * 0.75 ) + ( cloud - 0.5 ) * 0.35 ) * sgWeave.w;
      vec3 worn = mix( diffuseColor.rgb * 2.4 + 0.012, vec3( top * 1.2 + 0.05 ) * vec3( 0.86, 0.93, 1.0 ), 0.35 );
      diffuseColor.rgb = mix( diffuseColor.rgb * mix( 1.0, 0.82, sgWeave.w * ( 1.0 - pale ) ), worn, pale * 0.55 );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.36, 0.39, 0.42 ) * ( 0.35 + top * 1.4 ), smoothstep( 0.52, 0.86, sgDots.b ) * ( 0.1 + 0.3 * pale ) );
    }
    #endif
    diffuseColor.rgb *= mix( 1.0, sgDots.b * 2.0, sgWeave.z );
  }`;
const EYE_COLOUR = `
  vec2 sgRing = vec2( 0.0 );
  {
    // millimetres from the middle of the ball (its place in the files); the two eyes have mirrored pictures
    float sx = vSgAt.x > 0.0 ? 1.0 : -1.0; vec3 e = ( vSgAt - vec3( sx * 0.0295, 0.6027, 0.0858 ) ) * 1000.0;
    vec3 V = normalize( vViewPosition ), Ve = normalize( vec3( dot( V, normalize( vSgX ) ), dot( V, normalize( vSgY ) ), dot( V, normalize( vSgZ ) ) ) );
    float ru = length( vSgUv - 0.499 ), high = texture2D( map, vSgUv ).a;
    vec3 Rt = refract( - Ve, vec3( 0.0, 0.0, 1.0 ), 1.0 / 1.376 );
    vec2 q = vSgUv + vec2( sx, -1.0 ) * Rt.xy / max( - Rt.z, 0.35 ) * high * 0.082, d = q - 0.499; float r = length( d );
    vec3 iris = texture2D( map, q ).rgb * 1.5 * mix( 0.1, 1.0, saturate( ( 0.209 - r ) / 0.033 ) );
    iris = mix( vec3( 0.002 ), iris, smoothstep( 0.064, 0.078, r ) );
    float n = sgNoise( vec3( vSgUv * 36.0, sx ) );
    vec3 white = mix( vec3( 0.55, 0.47, 0.42 ), vec3( 0.42, 0.21, 0.18 ), 0.55 * smoothstep( 0.27, 0.42, ru ) + ( n - 0.5 ) * 0.10 ) * mix( 0.5, 1.0, saturate( ( ru - 0.209 ) / 0.03 ) );
    float w = smoothstep( 0.198, 0.218, ru );
    diffuseColor = vec4( mix( iris, white, w ), 1.0 ); sgIris = 1.0 - w; sgRing = r > 1e-4 ? vec2( sx, -1.0 ) * d / 0.209 : vec2( 0.0 );
    sgLid = mix( 1.0, 0.34, smoothstep( 0.2, 3.6, e.y ) ) * mix( 0.7, 1.0, smoothstep( -5.4, -3.2, e.y ) ) * mix( 1.0, 0.6, smoothstep( 7.0, 13.0, abs( e.x ) ) );
  }`;

// lamps: the lamps' uniforms (viewer-lamps.js U) and its shader text: {U, PARS, LOOP, AFTER}
export function createCoat(THREE, {lamps, tick, look, cloth, tiles, skinWrap}) {
  const phys = THREE.ShaderChunk.lights_physical_pars_fragment;
  if (!phys.includes(DIFFUSE) || !phys.includes(SHINE)) throw new Error('three.js has other light code');
  const flat = new THREE.Vector4(0, 0, 0, 0);
  // kind: 'skin' | 'eye' | 'cloth' | '' (metal, glass, plastic: as the file says). scalp: the head and body under the hair
  // whole: a file with the body and its clothes in one
  function coat(o, m, U, {base = false, whole = false, item = null, redraw = null} = {}) {
    if (!m || m.isShaderMaterial) return m;
    const skin = (base || whole) && look.isSkin(m), eye = (base || whole) && isEye(m), name = skin ? 'skin' : eye || base ? '' : cloth.fabricOf(item), f = name && cloth.FABRICS[name], kind = skin ? 'skin' : eye ? 'eye' : f ? 'cloth' : '';
    const inset = base ? (m.userData.sgInset ||= {value: 0}) : (U.sgInset || {value: 0}), all = {value: base ? 0 : 1};
    if (!base) m.userData.sgInset = inset;
    const tile = {value: tiles.flat}, weave = {value: flat.clone()}, feel = {value: flat.clone()};
    if (f) {
      const per = cloth.metresPerUv(o.geometry);
      // (a whole number of repeats, so the tile meets itself where a picture's edges do)
      weave.value.set(Math.max(1, Math.round(per / f.size)), f.bump, f.tone, f.wash); feel.value.set(f.fuzz, f.rough, f.spec, f.wash ? 0.16 : 0.05);
      tile.value = tiles.get(name, t => { tile.value = t; redraw?.(); });
    }
    const scalp = skin && !!U.sgScalpCol, wash = !!f?.wash, own = !m.roughnessMap;
    if (skin && 'envMapIntensity' in m) m.envMapIntensity = 0.65;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, lamps.U, {sgFade: U.sgFade, sgFadeSide: U.sgFadeSide, sgRim: U.sgRim, sgTick: tick, sgInset: inset, sgInsetAll: all, sgTile: tile, sgWeave: weave, sgFeel: feel});
      const def = `${skin ? '#define SG_SKIN\n' : ''}${eye ? '#define SG_EYE\n' : ''}${scalp ? '#define SG_SCALP\n' : ''}${wash ? '#define SG_WASH\n' : ''}`;
      sh.vertexShader = def + sh.vertexShader.replace('void main() {', `${VERT_HEAD}void main() {`).replace('#include <project_vertex>', VERT_BODY);
      let t = sh.fragmentShader;
      const put = (a, b) => { if (!t.includes(a)) throw new Error('missing ' + a); t = t.replace(a, b); };
      let light = phys;
      if (skin) light = light.replace(DIFFUSE, SKIN_DIFFUSE).replace(SHINE, SKIN_SHINE);
      else if (eye) light = light.replace(DIFFUSE, EYE_DIFFUSE).replace(SHINE, SHINE.replace('irradiance *', 'irradiance * sgLid * sgLid *'));
      else if (f) light = light.replace(DIFFUSE, CLOTH_DIFFUSE);
      if (skin) Object.assign(sh.uniforms, {sgScatter: {value: look.scatterColour(THREE, m)}, sgWrap: {value: new THREE.Vector3(...skinWrap)}});
      if (scalp) Object.assign(sh.uniforms, {sgScalpCol: U.sgScalpCol, sgBrow: U.sgBrow});
      // light a shadow lets through: none but in skin, a few millimetres of it, red the furthest
      const thru = skin ? 'max( vec3( v.x ), 0.5 * exp( - v.y * vec3( 170.0, 480.0, 760.0 ) ) )' : 'vec3( v.x )';
      put('#include <lights_physical_pars_fragment>', `${HEAD}${eye ? 'vec2 sgRing = vec2( 0.0 );\n' : ''}#define SG_THRU( v ) ( ${thru} )\n${lamps.PARS}\n${light}`);
      if (skin) put('#include <map_fragment>', `#include <map_fragment>\n${SKIN_COLOUR}${scalp ? SCALP_COLOUR : ''}`);
      else if (eye) put('#include <map_fragment>', EYE_COLOUR.replace('vec2 sgRing = vec2( 0.0 );', ''));
      else if (f) put('#include <color_fragment>', `#include <color_fragment>\n${CLOTH_COLOUR}`);
      // how matt: a garment without a picture of it takes its fabric's
      if (scalp) put('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, 1.0, vSgScalp );');
      else if (eye) put('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.06, 0.22, 1.0 - sgIris );');
      else if (f) put('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, sgFeel.y, ${own ? '0.9' : '0.4'} ); roughnessFactor = clamp( roughnessFactor + ( 0.5 - sgDots.b ) * 0.25 * sgWeave.z, 0.05, 1.0 );`);
      if (eye) put('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;');
      put('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  sgFlatN = nonPerturbedNormal;');
      if (f) put('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = sgBump( normal, - vViewPosition, vSgUv, ( sgDots.rg * 2.0 - 1.0 ) * sgWeave.y );');
      else if (eye) put('#include <normal_fragment_maps>', '');
      let after = '#include <lights_physical_fragment>';
      if (skin) after += '\n  material.specularColor *= 0.72 * mix( 1.0, min( sgDots.b * 2.0, 1.4 ), 0.6 );';
      if (scalp) after += '\n  material.specularColor *= 1.0 - 0.9 * vSgScalp; material.specularF90 *= 1.0 - 0.9 * vSgScalp;';
      if (f && !skin) after += '\n  material.specularColor *= sgFeel.z; material.specularF90 *= min( 1.0, sgFeel.z ) * 0.6;';
      put('#include <lights_physical_fragment>', after);
      put('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${lamps.LOOP}`);
      put('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${lamps.AFTER}${eye ? '\n  radiance *= sgLid * sgLid; iblIrradiance *= sgLid;' : ''}`);
      put('#include <aomap_fragment>', '#include <aomap_fragment>\n  #ifdef USE_AOMAP\n  reflectedLight.directDiffuse *= mix( 1.0, ambientOcclusion, 0.55 );\n  #endif');
      put('void main() {', `void main() {
  { float sgH = fract( sgHash( gl_FragCoord.xy ) + sgTick ); if ( sgFadeSide < 0.5 ? sgH >= sgFade : sgH < sgFade ) discard; }`);
      put('#include <opaque_fragment>', 'outgoingLight += sgRim * pow( 1.0 - saturate( abs( dot( normal, normalize( vViewPosition ) ) ) ), 2.5 );\n  #include <opaque_fragment>');
      sh.fragmentShader = def + t;
    };
    m.customProgramCacheKey = () => `vvcoat-${kind}${scalp ? 's' : ''}${wash ? 'w' : ''}${own ? 'o' : ''}`;
    m.needsUpdate = true;
    return m;
  }
  return {coat};
}
