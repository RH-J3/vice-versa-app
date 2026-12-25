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
uniform float sgInset; uniform float sgInsetAll; attribute float sginset; varying vec2 vSgUv; varying vec3 vSgAt; varying float vSgPush;
#ifdef SG_SCALP
attribute float sgscalp; varying float vSgScalp; attribute float sgbrow; varying float vSgBrow;
#endif
#ifdef SG_SKIN
attribute vec2 sgseam; varying vec2 vSgSeam;
#endif
#ifdef SG_EYE
varying vec3 vSgX; varying vec3 vSgY; varying vec3 vSgZ;
#endif
`;
const VERT_BODY = `#include <project_vertex>
  vSgUv = uv;
  #if defined( SG_EYE ) && defined( USE_MAP )
  vSgUv = vMapUv;
  #endif
  #ifdef USE_SKINNING
  vSgAt = ( bindMatrix * vec4( position, 1.0 ) ).xyz;
  #else
  vSgAt = position;
  #endif
  #ifdef SG_SCALP
  vSgScalp = sgscalp; vSgBrow = sgbrow;
  #endif
  #ifdef SG_SKIN
  vSgSeam = sgseam;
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
    vSgPush = sgK;
    if ( sgK > 0.0 ) {
      vec4 sgQ = projectionMatrix * vec4( mvPosition.xyz + normalize( mvPosition.xyz ) * sgK, 1.0 );
      gl_Position.z = sgQ.z / sgQ.w * gl_Position.w;
    }
  }`;
const HEAD = `
uniform float sgFade; uniform float sgFadeSide; uniform vec3 sgRim; uniform float sgTick;
uniform sampler2D sgTile; uniform vec4 sgWeave; uniform vec4 sgFeel; uniform vec3 sgLow;
varying vec2 vSgUv; varying vec3 vSgAt; varying float vSgPush; vec3 sgFlatN; vec3 sgDots = vec3( 0.5 ); float sgHard = 0.0;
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
uniform vec3 sgScalpCol; varying float vSgScalp; uniform float sgBrow; varying float vSgBrow; uniform float sgEven; uniform float sgCrop; uniform vec2 sgFore; float sgHair = 0.0;
#endif
#ifdef SG_SKIN
uniform vec3 sgScatter; uniform vec3 sgWrap; uniform vec4 sgBody; varying vec2 vSgSeam;
#endif
#ifdef SG_LIPS
uniform float sgLip[ SG_LIPS ]; uniform vec3 sgLipEnd;
float sgBetween( vec3 p ) {                                                     // 1 on the line where the lips meet
  float f = p.x * 500.0 + 15.0; int i = int( floor( f ) );
  if ( i < 0 || i > SG_LIPS - 2 || p.z < sgLipEnd.y || abs( p.y - sgLipEnd.z ) > 0.02 ) return 0.0;
  float d = p.y - mix( sgLip[ i ], sgLip[ i + 1 ], fract( f ) ), out1 = abs( p.x ) / sgLipEnd.x;
  return smoothstep( 0.0013, 0.0004, abs( d ) * mix( 1.0, 1.5, out1 * out1 ) ) * smoothstep( 1.12, 0.92, out1 );
}
#endif
#ifdef SG_EYE
varying vec3 vSgX; varying vec3 vSgY; varying vec3 vSgZ; uniform vec4 sgBall[ 2 ]; uniform vec2 sgGaze[ 2 ]; uniform vec4 sgKey; uniform vec2 sgLids[ 18 ]; uniform vec3 sgIrisHue[ 5 ];
// (the iris in another colour than its picture's, from the pupil out: hueOf)
vec3 sgHueAt( float r ) { float f = clamp( ( r - 0.085 ) / 0.028, 0.0, 3.999 ); int i = int( f ); return mix( sgIrisHue[ i ], sgIrisHue[ i + 1 ], fract( f ) ); }
float sgLid = 1.0, sgIris = 0.0, sgTear = 0.0; vec2 sgRing = vec2( 0.0 ); vec3 sgCornea, sgKeyed = vec3( 0.0 );
#endif
`;
// ---- the diffuse and the highlight of one lamp, for each kind of surface (put in place of three.js's own two lines)
const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
const SHINE = 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );';
const SKIN_DIFFUSE = `{
    vec3 sgL = directLight.direction;
    vec3 sgNL = vec3( dot( normalize( mix( geometryNormal, sgFlatN, 0.72 ) ), sgL ), dot( normalize( mix( geometryNormal, sgFlatN, 0.38 ) ), sgL ), dot( normalize( mix( geometryNormal, sgFlatN, 0.15 ) ), sgL ) );
    vec3 sgD = saturate( ( sgNL + sgWrap ) / ( 1.0 + sgWrap ) );
    vec3 sgBand = sgScatter * 0.03 * max( sgD.r - saturate( sgNL.b ), 0.0 );
    float sgEdge = pow( 1.0 - saturate( dot( sgFlatN, geometryViewDir ) ), 4.0 ) * 0.10 * saturate( sgNL.g * 0.7 + 0.4 );
    reflectedLight.directDiffuse += ( ( sgD + sgBand ) * BRDF_Lambert( material.diffuseColor ) + sgEdge * RECIPROCAL_PI ) * directLight.color;
  }`;
const SKIN_SHINE = `{
    PhysicalMaterial sgM = material; float sgGate = saturate( 5.0 * dot( sgFlatN, directLight.direction ) );
    sgM.roughness = min( 1.0, material.roughness * 1.15 ); vec3 sgS = 0.85 * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, sgM );
    sgM.roughness = max( 0.09, material.roughness * 0.55 ); sgS += 0.15 * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, sgM );
    sgS *= 1.0 - 0.5 * pow( 1.0 - saturate( dot( sgFlatN, geometryViewDir ) ), 3.0 );                  // (down and pores: skin seen from the side never shines like glass)
    reflectedLight.directSpecular += irradiance * sgGate * sgS;
  }`;
const CLOTH_DIFFUSE = `{
    float sgNL = dot( geometryNormal, directLight.direction ), sgD = saturate( ( sgNL + 0.22 ) / 1.22 ); sgD *= mix( 0.86, 1.0, sgD );
    float sgE = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 ) * sgFeel.x * saturate( sgNL * 0.6 + 0.45 );
    reflectedLight.directDiffuse += directLight.color * ( sgD * BRDF_Lambert( material.diffuseColor ) + sgE * RECIPROCAL_PI * ( 0.35 * sqrt( material.diffuseColor ) * 0.5 + 0.006 ) );
  }`;
const EYE_DIFFUSE = `{
    // the iris turns towards the lamp's far side: light that came in through the clear front lands there
    vec3 sgL = directLight.direction; sgKeyed += directLight.color * step( 0.93, dot( sgL, sgKey.xyz ) ); vec2 sgAt2 = vec2( dot( sgL, normalize( vSgX ) ), dot( sgL, normalize( vSgY ) ) );
    float sgD = mix( saturate( dot( geometryNormal, sgL ) * 0.85 + 0.15 ), saturate( dot( normalize( vSgZ ), sgL ) ) * ( 1.0 + 1.6 * pow( saturate( dot( - sgRing, sgAt2 ) ), 2.0 ) ), sgIris );
    reflectedLight.directDiffuse += sgD * sgLid * directLight.color * BRDF_Lambert( material.diffuseColor );
  }`;
// what an eye mirrors: the other lamps as soft patches, the main one as a small round spot. The clear front bulges, so round
// its rim the same spot would show twice, on it and on the white beside it: it is on one of the two, where it is stronger
const EYE_SHINE = SHINE.replace('irradiance *', 'irradiance * step( dot( directLight.direction, sgKey.xyz ), 0.93 ) * 0.25 * sgLid * sgLid *');
const EYE_SPARK = `
{
  vec3 sgH = normalize( sgKey.xyz + geometryViewDir ); float sgIn = smoothstep( 0.76, 0.81, dot( sgH, normalize( vSgZ ) ) );
  reflectedLight.directSpecular += sgKeyed * smoothstep( 1.2, 0.72, length( geometryNormal - sgH ) / sgKey.w ) * mix( 0.35 * ( 1.0 - sgIn ), sgIn, sgIris ) * mix( 0.5, 1.0, sgLid ) * 0.036 / ( 12.566 * sgKey.w * sgKey.w );
  // the wet line where the ball meets the lower lid
  reflectedLight.directSpecular += sgKeyed * sgTear * 0.012;
}`;

const SCALP_COLOUR = `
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
// the colour of a surface, before any light. sgWeave: how often the tile repeats, its bumps, its light and dark, how worn;
// sgFeel: fibres at the edge, how matt, how much shine is left, the darkest a colour's weakest part may be
const SKIN_COLOUR = `
  sgDots = texture2D( sgTile, vSgUv * sgWeave.x ).rgb;
  {
    float n = sgNoise( vSgAt * 46.0 ), m = sgNoise( vSgAt * 17.0 + 7.0 );
    diffuseColor.rgb *= 1.0 + ( n - 0.5 ) * vec3( 0.07, 0.09, 0.09 ) + ( m - 0.5 ) * vec3( 0.05, 0.09, 0.1 );
    diffuseColor.rgb *= mix( 1.0, sgDots.b * 2.0, 0.22 * sgWeave.z );
    diffuseColor.rgb *= mix( sgBody.rgb, vec3( 1.0 ), smoothstep( sgBody.w - 0.05, sgBody.w + 0.05, vSgAt.y ) );      // (the files' bodies are paler than the faces on them)
  }`;
const CLOTH_COLOUR = `
  sgDots = texture2D( sgTile, vSgUv * sgWeave.x ).rgb;
  #ifdef USE_METALNESSMAP
  sgHard = smoothstep( 0.35, 0.7, texture2D( metalnessMap, vMetalnessMapUv ).b * metalness );         // (a button, a rivet, a zip)
  #endif
  {
    vec3 sgMetal = diffuseColor.rgb;
    #ifdef USE_MAP
    if ( min( diffuse.r, min( diffuse.g, diffuse.b ) ) < 0.85 ) {
      // a dyed piece's picture is white where it takes the dye. A button takes none: it is steel, or a little of its own colour
      vec3 p = sampledDiffuseColor.rgb; float hi = max( p.r, max( p.g, p.b ) ), lo = min( p.r, min( p.g, p.b ) ), grey = dot( p, vec3( 0.2126, 0.7152, 0.0722 ) );
      sgMetal = mix( vec3( grey ), p, 0.35 ) * vec3( 0.78, 0.76, 0.72 );
      #ifdef SG_WASH
      // (denim's is no colour at all: orange says which part, pink where it is worn. The hue is the dye's alone)
      diffuseColor.rgb = diffuse * mix( grey, hi, smoothstep( 0.3, 0.55, ( hi - lo ) / max( hi, 1e-3 ) ) );
      #endif
    }
    #endif
    // (the shop's picture of a black cloth is darker than any cotton: none takes in all the light)
    diffuseColor.rgb += vec3( 0.034, 0.0308, 0.0282 ) * smoothstep( 0.6, 0.85, sgFeel.y ) * exp( - 18.0 * dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) );
    // (cotton is spun of threads that are not all as thick or as dark: heather, seen from close by)
    diffuseColor.rgb *= 1.0 + smoothstep( 0.6, 0.85, sgFeel.y ) * ( ( sgNoise( vSgAt * vec3( 700.0, 260.0, 700.0 ) ) - 0.5 ) * 0.34 + ( sgNoise( vSgAt * 1500.0 + 3.0 ) - 0.5 ) * 0.3 + ( sgNoise( vSgAt * 60.0 + 9.0 ) - 0.5 ) * 0.16 );
    float top = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
    diffuseColor.rgb = max( diffuseColor.rgb, vec3( top * sgFeel.w ) );
    #ifdef SG_WASH
    {
      // denim: blue threads one way, white ones the other. Its blue is never a paint's: part of it is grey, and it has gone
      // where a leg bends and rubs: an oval down the front of each thigh, the knee, the seat, the creases that fan out from
      // the hip, the edge of every seam; there the white shows. The threads down the leg are never of one thickness
      vec3 a = vSgAt; float worn = min( sgWeave.w, 1.0 );
      if ( sgWeave.w > 1.5 ) {                                                 // (bleached: pale all over, darker in veins)
        float marble = sgNoise( a * vec3( 120.0, 90.0, 120.0 ) ) * 0.24 + sgNoise( a * 290.0 + 5.0 ) * 0.34 + sgNoise( a * 700.0 ) * 0.42; worn = 0.35;
        diffuseColor.rgb = mix( pow( diffuseColor.rgb, vec3( 0.83 ) ), pow( diffuseColor.rgb, vec3( 0.66 ) ), smoothstep( 0.26, 0.76, marble ) ) * vec3( 1.03, 1.0, 0.94 );
      }
      vec3 blue = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ) * vec3( 0.93, 1.0, 1.1 ), 0.38 ) * 0.88 + 0.006; float cloud = sgNoise( a * vec3( 9.0, 5.0, 9.0 ) ) * 0.6 + sgNoise( a * vec3( 31.0, 17.0, 31.0 ) + 3.0 ) * 0.4;
      float front = smoothstep( 0.0, 0.075, a.z ), leg = ( abs( a.x ) - 0.1 ) / 0.056, oval = exp( - leg * leg ), y = a.y + ( cloud - 0.5 ) * 0.05;
      float thigh = exp( - pow( ( y + 0.24 ) / 0.15, 2.0 ) ), knee = exp( - pow( ( y + 0.47 ) / 0.07, 2.0 ) ) * 0.6, shin = smoothstep( -0.5, -0.65, y ) * 0.28, seat = ( 1.0 - front ) * exp( - pow( ( y + 0.08 ) / 0.085, 2.0 ) ) * 0.75;
      float fan = atan( a.y + 0.1, abs( a.x ) + 0.02 ), crease = pow( 0.5 + 0.5 * sin( fan * 24.0 + sgNoise( a * 38.0 ) * 3.0 ), 3.0 ) * front * smoothstep( 0.02, 0.06, abs( a.x ) ) * smoothstep( -0.05, 0.15, fan ) * smoothstep( 1.0, 0.6, fan ) * smoothstep( 0.24, 0.14, length( vec2( a.x, a.y + 0.1 ) ) );
      float slub = sgNoise( vec3( a.x * 640.0, a.y * 7.0, a.z * 640.0 ) ) * 0.6 + sgNoise( vec3( a.x * 230.0, a.y * 4.0, a.z * 230.0 ) + 9.0 ) * 0.4, seam = 0.0;
      #ifdef USE_NORMALMAP_TANGENTSPACE
      { vec2 b = texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0, w = texture2D( normalMap, vNormalMapUv, 3.5 ).xy * 2.0 - 1.0; seam = smoothstep( 0.1, 0.42, length( b - w ) ); }
      #endif
      float pale = saturate( ( oval * max( front * max( thigh, max( knee, shin ) ), seat ) + crease * 0.42 ) * ( 0.55 + cloud * 0.7 ) + ( cloud - 0.5 ) * 0.3 + ( slub - 0.5 ) * 0.3 + seam * 0.4 ) * worn;
      diffuseColor.rgb = mix( blue * mix( 1.0, 0.8, worn * ( 1.0 - pale ) ), mix( blue, sqrt( blue ) * vec3( 0.74, 0.76, 0.78 ), 0.55 ), pale );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.45, 0.48 ) * ( 0.3 + top * 1.3 ), smoothstep( 0.5, 0.85, sgDots.b ) * ( 0.14 + 0.36 * pale ) * ( sgWeave.w > 1.5 ? 0.35 : 1.0 ) );
    }
    #endif
    #ifdef USE_NORMALMAP_TANGENTSPACE
    {
      // worn where it stands out, darker where it lies in: how the folds and seams of the bump picture turn, once at a
      // stitch's width and once at a fold's. turn: which way red and green run on the picture (a piece with tangents has
      // green up it, one without has it turned over by its scale)
      vec2 q = vNormalMapUv, z = vec2( textureSize( normalMap, 0 ) ), t = 1.5 / z, d0 = dFdx( q ) * z, d1 = dFdy( q ) * z;
      float l = max( 2.0, 0.5 * log2( max( max( dot( d0, d0 ), dot( d1, d1 ) ), 1e-6 ) ) ); vec2 T = 1.25 * exp2( l ) / z;
      vec2 turn = sign( normalScale );
      #ifdef USE_TANGENT
      turn.y = - turn.y;
      #endif
      float thin = dot( turn, vec2( texture2D( normalMap, q + vec2( t.x, 0.0 ) ).x - texture2D( normalMap, q - vec2( t.x, 0.0 ) ).x, texture2D( normalMap, q + vec2( 0.0, t.y ) ).y - texture2D( normalMap, q - vec2( 0.0, t.y ) ).y ) );
      float broad = dot( turn, vec2( textureLod( normalMap, q + vec2( T.x, 0.0 ), l ).x - textureLod( normalMap, q - vec2( T.x, 0.0 ), l ).x, textureLod( normalMap, q + vec2( 0.0, T.y ), l ).y - textureLod( normalMap, q - vec2( 0.0, T.y ), l ).y ) );
      float up = clamp( thin * 1.6 + broad * 0.9, -1.0, 1.0 ) * smoothstep( 0.25, 0.7, sgFeel.y ), light = saturate( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) );
      // (denim and work cloth wear pale along an edge; soft cotton hardly does, or a black shirt has folds of satin)
      diffuseColor.rgb = up > 0.0 ? mix( diffuseColor.rgb, diffuseColor.rgb * 1.45 + 0.03, up * ( 1.0 - light ) * SG_WORN ) : diffuseColor.rgb * ( 1.0 + up * mix( 0.72, 0.4, light ) );
      float old = sgNoise( vSgAt * 26.0 ) * 0.5 + sgNoise( vSgAt * 71.0 ) * 0.3 + sgNoise( vSgAt * 190.0 ) * 0.2;
      diffuseColor.rgb *= 1.0 + ( old - 0.5 ) * 0.3 * smoothstep( 0.45, 0.9, sgFeel.y ) * ( 1.0 - 0.6 * light );
    }
    #endif
    diffuseColor.rgb *= mix( 1.0, sgDots.b * 2.0, sgWeave.z );
    diffuseColor.rgb = mix( diffuseColor.rgb, sgMetal, sgHard );
  }`;
const EYE_COLOUR = `
  {
    // millimetres from the middle of the ball; the two eyes have mirrored pictures
    float sx = vSgAt.x > 0.0 ? 1.0 : -1.0; int side = vSgAt.x > 0.0 ? 0 : 1; vec3 e = ( vSgAt - sgBall[ side ].xyz ) * 1000.0;
    vec3 V = normalize( vViewPosition ), Ve = normalize( vec3( dot( V, normalize( vSgX ) ), dot( V, normalize( vSgY ) ), dot( V, normalize( vSgZ ) ) ) );
    // (sharper than the size on screen asks for: from two metres off an iris is eight dots of its picture, half of them the white. The
    // passes of a picture even it out)
    vec2 gx = dFdx( vSgUv ) * 0.1, gy = dFdy( vSgUv ) * 0.1; float ru = length( vSgUv - 0.499 ), high = textureGrad( map, vSgUv, gx, gy ).a;
    vec3 Rt = refract( - Ve, vec3( 0.0, 0.0, 1.0 ), 1.0 / 1.376 );
    vec2 q = vSgUv + vec2( sx, -1.0 ) * Rt.xy / max( - Rt.z, 0.35 ) * high * 0.082, d = q - 0.499; float r = length( d );
    vec3 iris = textureGrad( map, q, gx, gy ).rgb * sgHueAt( r );
    // (against the white of the eye a brown one is half as bright in the game as in its picture, a blue one as bright: measured on both of them)
    iris *= mix( vec3( 0.45, 0.42, 0.52 ), vec3( 0.90, 0.93, 0.84 ), smoothstep( 0.5, 0.95, iris.b / max( iris.r, 1e-3 ) ) ) * mix( 0.16, 1.0, saturate( ( 0.209 - r ) / 0.036 ) );
    iris = mix( vec3( 0.004, 0.003, 0.0026 ), iris, smoothstep( 0.090, 0.112, r ) );     // (behind the clear front it is a well: much of the light stays in it)
    // the clear front stands out from the ball like a smaller one set into it: that is what the lamps shine on
    vec2 m = ( vSgUv - 0.499 ) * vec2( sx, -1.0 ) * 27.0; vec3 clear = normalize( vec3( m / 7.9 + vec2( sx * 0.075, 0.004 ), sqrt( max( 0.05, 1.0 - dot( m, m ) / 62.4 ) ) ) );
    clear = normalize( mix( normalize( e ), clear, smoothstep( 6.4, 5.2, length( m ) ) ) ); sgCornea = normalize( vSgX * clear.x + vSgY * clear.y + vSgZ * clear.z );
    float n = sgNoise( vec3( vSgUv * 36.0, sx ) );
    vec3 white = mix( vec3( 0.40, 0.34, 0.30 ), vec3( 0.33, 0.16, 0.13 ), 0.55 * smoothstep( 0.27, 0.42, ru ) + ( n - 0.5 ) * 0.10 ) * mix( 0.5, 1.0, saturate( ( ru - 0.209 ) / 0.03 ) );
    float w = smoothstep( 0.198, 0.218, ru );
    diffuseColor = vec4( mix( iris, white, w ), 1.0 ); sgIris = 1.0 - w; sgRing = r > 1e-4 ? vec2( sx, -1.0 ) * d / 0.209 : vec2( 0.0 );
    // (the lids stay where they are when the eye turns: up, then round)
    vec2 g = sgGaze[ side ]; e.yz = vec2( e.y * cos( g.y ) + e.z * sin( g.y ), e.z * cos( g.y ) - e.y * sin( g.y ) ); e.xz = vec2( e.x * cos( g.x ) + e.z * sin( g.x ), e.z * cos( g.x ) - e.x * sin( g.x ) );
    // (the edges of the lids: over this point, the lower one's height; over the middle, how far up the upper one is)
    float over = clamp( ( e.x * sx + 12.0 ) / 3.0, 0.0, 7.999 ); int at = side * 9 + int( over ); vec2 lid = mix( sgLids[ at ], sgLids[ at + 1 ], fract( over ) ); vec2 mid = sgLids[ side * 9 + 4 ];
    sgLid = mix( 1.0, 0.36, smoothstep( mid.y - 3.4, mid.y, e.y ) ) * mix( 0.72, 1.0, smoothstep( mid.x, mid.x + 2.0, e.y ) ) * mix( 1.0, 0.6, smoothstep( 7.0, 13.0, abs( e.x ) ) );
    sgTear = smoothstep( 0.42, 0.12, e.y - lid.x ) * smoothstep( 1.0, 4.0, lid.y - lid.x );
  }`;

// Where two parts of a body meet (the head on the neck, the trunk on the hips) their colours and their shape are the same,
// and yet there is a line: each part's picture of fine bumps bends the light its own way. sgseam is 1 on such an edge and
// gone a few centimetres from it; there the skin is as smooth as its shape. (Not where the lips meet the mouth behind
// them.) Its second number is how shut in a point of the face is (shut). The trunk is drawn a
// little behind its clothes and the face is not (sginset): towards the neck that step is taken away, or it throws a shade
// of its own. Answers how many points were marked
export async function markSeams(THREE, root, isSkin, {far = 0.032, yieldFn = async () => {}} = {}) {
  const parts = [], v = new THREE.Vector3();
  root.traverse(o => { const m = [].concat(o.material)[0]; if (o.isMesh && o.geometry?.index && isSkin(m) && !m.aoMap) parts.push({o}); });
  if (parts.length < 2) return 0;
  for (const p of parts) {
    await yieldFn();
    const g = p.o.geometry, a = g.getAttribute('position'), n = a.count, inset = p.inset = g.getAttribute('sginset')?.array || null, I = g.index.array, ids = new Map(), own = new Uint32Array(n), P = p.P = new Float32Array(n * 3), at = p.o.bindMatrix || new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(at).toArray(P, i * 3);
      const k = (Math.round(P[i * 3] * 5e4) + 65536) * 17179869184 + (Math.round(P[i * 3 + 1] * 5e4) + 65536) * 131072 + Math.round(P[i * 3 + 2] * 5e4) + 65536, w = ids.get(k);
      if (w === undefined) { ids.set(k, i); own[i] = i; } else own[i] = w;
    }
    // an edge with a triangle on one side only is the part's rim
    const seen = new Map();
    for (let t = 0; t + 2 < I.length; t += 3) for (let k = 0; k < 3; k++) { const x = own[I[t + k]], y = own[I[t + (k + 1) % 3]]; if (x !== y) { const q = Math.min(x, y) * n + Math.max(x, y); seen.set(q, (seen.get(q) || 0) + 1); } }
    p.rim = []; for (const [q, c] of seen) if (c === 1) p.rim.push([Math.floor(q / n), q % n]);
    p.points = [...new Set(p.rim.flat())]; p.own = own;
  }
  const line = [];                                      // the rim edges both ends of which another part has as well
  for (const p of parts) for (const [x, y] of p.rim) {
    const has = i => parts.some(q => q !== p && q.points.some(j => Math.hypot(q.P[j * 3] - p.P[i * 3], q.P[j * 3 + 1] - p.P[i * 3 + 1], q.P[j * 3 + 2] - p.P[i * 3 + 2]) < 3e-4));
    if (has(x) && has(y)) line.push([...p.P.subarray(x * 3, x * 3 + 3), ...p.P.subarray(y * 3, y * 3 + 3), !!p.inset && !p.inset[x] && !p.inset[y]]);
  }
  let marked = 0;
  for (const {o, P, inset, own} of parts) {
    await yieldFn();
    const n = P.length / 3, out = new Uint8Array(n * 2), face = !!inset && inset.reduce((s, x) => s + (x ? 0 : 1), 0) > n * 0.6, close = face ? await shut(THREE, o, P, own, yieldFn) : null;
    for (let i = 0; i < n; i++) {
      if (close) out[i * 2 + 1] = Math.round(255 * close[own[i]]);
      let d = far, bare = far;
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      for (const e of line) {
        const ax = e[0] - x, ay = e[1] - y, az = e[2] - z;
        if (Math.abs(ay) > 0.08) continue;
        const bx = e[3] - e[0], by = e[4] - e[1], bz = e[5] - e[2], t = Math.max(0, Math.min(1, -(ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz || 1)));
        const q = Math.hypot(ax + bx * t, ay + by * t, az + bz * t);
        d = Math.min(d, q); if (e[6]) bare = Math.min(bare, q);
      }
      const s = 1 - d / far, w = Math.round(255 * Math.min(1, s * s * (3 - 2 * s) * 1.15));
      if (w) { out[i * 2] = w; marked++; }
      if (inset && inset[i] && bare < far) inset[i] = Math.round(inset[i] * Math.min(1, bare / far));
    }
    o.geometry.setAttribute('sgseam', new THREE.BufferAttribute(out, 2, true));
  }
  return marked;
}
// how shut in each point of a mesh is by the mesh itself, 0 to 1: it is looked at from many sides, each time through a
// small picture of how near everything is, and what few of them can see lies between lips or deep in a nostril.
// P: its points; own: which of them are one and the same
async function shut(THREE, o, P, own, yieldFn, {sides = 36, dot = 0.001, slack = 0.0014} = {}) {
  const n = P.length / 3, N = new Float32Array(n * 3), a = o.geometry.getAttribute('normal'), v = new THREE.Vector3(), out = new Float32Array(n), I = o.geometry.index.array, lo = [9, 9, 9], hi = [-9, -9, -9];
  if (!a) return out;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(a, i); if (o.bindMatrix) v.transformDirection(o.bindMatrix); v.toArray(N, i * 3);
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  }
  const m = lo.map((x, k) => (x + hi[k]) / 2), R = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, W = Math.ceil(2 * R / dot) + 2, near = new Float32Array(W * W), X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), got = new Float32Array(n), all = new Float32Array(n);
  for (let s = 0; s < sides; s++) {
    if (s % 6 === 5) await yieldFn();
    const dy = 1 - 2 * (s + 0.5) / sides, q = Math.sqrt(1 - dy * dy), g = s * 2.399963, dx = Math.cos(g) * q, dz = Math.sin(g) * q, l = Math.hypot(dx, dz) || 1, rx = dz / l, rz = -dx / l, ux = dy * rz, uy = dz * rx - dx * rz, uz = -dy * rx;
    for (let i = 0; i < n; i++) { const x = P[i * 3] - m[0], y = P[i * 3 + 1] - m[1], z = P[i * 3 + 2] - m[2]; X[i] = (x * rx + z * rz + R) / dot + 1; Y[i] = (x * ux + y * uy + z * uz + R) / dot + 1; Z[i] = x * dx + y * dy + z * dz; }
    near.fill(-9);
    for (let t = 0; t + 2 < I.length; t += 3) {
      const A = I[t], B = I[t + 1], C = I[t + 2], bx = X[B] - X[A], by = Y[B] - Y[A], cx = X[C] - X[A], cy = Y[C] - Y[A], det = bx * cy - by * cx;
      if (Math.abs(det) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(X[A], X[B], X[C]))), x1 = Math.min(W - 1, Math.floor(Math.max(X[A], X[B], X[C]))), y0 = Math.max(0, Math.floor(Math.min(Y[A], Y[B], Y[C]))), y1 = Math.min(W - 1, Math.floor(Math.max(Y[A], Y[B], Y[C])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const ex = x + 0.5 - X[A], ey = y + 0.5 - Y[A], b = (ex * cy - ey * cx) / det, c = (bx * ey - by * ex) / det;
        if (b < -0.01 || c < -0.01 || b + c > 1.01) continue;
        const z = Z[A] + b * (Z[B] - Z[A]) + c * (Z[C] - Z[A]);
        if (z > near[y * W + x]) near[y * W + x] = z;
      }
    }
    for (let i = 0; i < n; i++) {
      const w = N[i * 3] * dx + N[i * 3 + 1] * dy + N[i * 3 + 2] * dz;
      if (own[i] !== i || w < 0.1) continue;
      all[i] += w; if (Z[i] >= near[Math.floor(Y[i]) * W + Math.floor(X[i])] - slack / Math.max(0.35, w)) got[i] += w;
    }
  }
  for (let i = 0; i < n; i++) if (all[i]) { const k = Math.max(0, Math.min(1, 1 - got[i] / all[i] / 0.6)); out[i] = k * k * (3 - 2 * k); }
  // evened out over each point's neighbours
  const sum = new Float32Array(n), count = new Float32Array(n);
  for (let t = 0; t + 2 < I.length; t += 3) { const q = [own[I[t]], own[I[t + 1]], own[I[t + 2]]], e = (out[q[0]] + out[q[1]] + out[q[2]]) / 3; for (const j of q) { sum[j] += e; count[j]++; } }
  for (let i = 0; i < n; i++) if (count[i]) out[i] = out[i] * 0.5 + sum[i] / count[i] * 0.5;
  return out;
}

// the edges of the lids before each ball: at nine places across it, 3 mm apart with the temple last, how far the lower one
// and the upper one are from its middle (millimetres; the same number twice: shut). Eighteen of them, the left eye's first.
// It is the widest gap in the skin that lies before the ball
export function lidLines(THREE, o, balls, isSkin) {
  const N = 9, H = 130, v = new THREE.Vector3(), skins = [];
  (o.parent || o).traverse(x => { const g = x.isSkinnedMesh && x !== o && x.geometry; if (g?.index && g.getAttribute('position') && [].concat(x.material || []).some(isSkin)) skins.push(x); });
  return balls.flatMap((ball, side) => {
    const sx = side ? -1 : 1, seen = Array.from({length: N}, () => new Uint8Array(2 * H + 1)), r = ball.w * 1000 - 0.15;
    for (const x of skins) {
      const p = x.geometry.getAttribute('position'), I = x.geometry.index.array, at = new Map();
      // (millimetres from the middle of the ball, x towards the temple; null: not near its front)
      const get = i => {
        let q = at.get(i);
        if (q === undefined) {
          v.fromBufferAttribute(p, i).applyMatrix4(x.bindMatrix);
          q = [(v.x - ball.x) * sx * 1000, (v.y - ball.y) * 1000, (v.z - ball.z) * 1000];
          at.set(i, q = Math.abs(q[0]) < 17 && Math.abs(q[1]) < 17 && q[2] > 0 ? q : null);
        }
        return q;
      };
      for (let t = 0; t + 2 < I.length; t += 3) {
        const a = get(I[t]), b = a && get(I[t + 1]), c = b && get(I[t + 2]);
        if (!c) continue;
        const T = [a, b, c], from = Math.max(0, Math.ceil((Math.min(a[0], b[0], c[0]) + 12) / 3)), to = Math.min(N - 1, Math.floor((Math.max(a[0], b[0], c[0]) + 12) / 3));
        for (let k = from; k <= to; k++) {
          const X = k * 3 - 12, cut = [];
          for (let j = 0; j < 3; j++) { const m = T[j], n = T[(j + 1) % 3], u = m[0] - X, w = n[0] - X; if ((u < 0) !== (w < 0)) { const f = u / (u - w); cut.push([m[1] + (n[1] - m[1]) * f, m[2] + (n[2] - m[2]) * f]); } }
          if (cut.length < 2) continue;
          const [m, n] = cut[0][0] < cut[1][0] ? cut : [cut[1], cut[0]], long = n[0] - m[0];
          for (let y = Math.max(-H, Math.floor(m[0] * 10)); y <= Math.min(H, Math.ceil(n[0] * 10)); y++) if (Math.hypot(X, y / 10, m[1] + (n[1] - m[1]) * (long > 1e-4 ? Math.min(1, Math.max(0, (y / 10 - m[0]) / long)) : 0)) > r) seen[k][y + H] = 1;
        }
      }
    }
    return seen.map(q => {
      let low = 0, high = 0, s = -1;
      for (let y = 0; y <= 2 * H + 1; y++) { if (y <= 2 * H && !q[y]) { if (s < 0) s = y; } else if (s >= 0) { if (y - 1 - s > high - low) { low = s; high = y - 1; } s = -1; } }
      return high > low ? new THREE.Vector2((low - H) / 10, (high - H) / 10) : new THREE.Vector2();
    });
  });
}

// where a head's lips meet: its height every 2 mm from 30 mm to her right to 30 mm to her left, in the place the files have
// it, and how far from the middle the corners are; null for a mesh that has no mouth. The two lips of the files don't quite
// touch, and what shows between them is not dark: the materials draw this line over it. It is the sharpest fold across the
// front of the face: ball is the left eye's middle (metres), the lips lie some 6 cm under it
export const LIPS = 31;
export function lipLine(THREE, o, ball) {
  const pos = o.geometry?.getAttribute?.('position'), I = o.geometry?.index?.array;
  if (!pos || !I || !ball) return null;
  const D = 0.00025, W = 249, H = 200, x0 = -0.031, y0 = ball.y - 0.09, Z = new Float32Array(W * H).fill(-9), v = new THREE.Vector3(), at = o.bindMatrix || new THREE.Matrix4(), P = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) v.fromBufferAttribute(pos, i).applyMatrix4(at).toArray(P, i * 3);
  for (let t = 0; t + 2 < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ax = (P[a] - x0) / D, ay = (P[a + 1] - y0) / D, bx = (P[b] - x0) / D, by = (P[b + 1] - y0) / D, cx = (P[c] - x0) / D, cy = (P[c + 1] - y0) / D, det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (det < 1e-6 || Math.min(P[a + 2], P[b + 2], P[c + 2]) < ball.z - 0.02) continue;                              // (seen from the front only)
    const l = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), r = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx))), d = Math.max(0, Math.ceil(Math.min(ay, by, cy))), u = Math.min(H - 1, Math.floor(Math.max(ay, by, cy)));
    for (let y = d; y <= u; y++) for (let x = l; x <= r; x++) {
      const f = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / det, g = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det;
      if (f < -1e-3 || g < -1e-3 || f + g > 1.001) continue;
      const z = P[a + 2] * (1 - f - g) + P[b + 2] * f + P[c + 2] * g; if (z > Z[y * W + x]) Z[y * W + x] = z;
    }
  }
  // how deep a fold is at a height of one column: the skin 1.5 mm over and under it, against the skin there
  const K = 6, fold = (x, y) => { const m = Z[y * W + x], a = Z[(y + K) * W + x], b = Z[(y - K) * W + x]; return m < 0 || a < 0 || b < 0 ? 0 : Math.min(a, b) - m; };
  const best = (x, lo, hi) => { let y = -1, most = 0.0003; for (let j = Math.max(K, lo); j <= Math.min(H - 1 - K, hi); j++) { let f = 0; for (let k = -2; k <= 2; k++) f += fold(Math.max(0, Math.min(W - 1, x + k)), j) / 5; if (f > most) { most = f; y = j; } } return y; };
  const mid = (W - 1) / 2, first = best(mid, 40, H - 40);
  if (first < 0) return null;
  const line = new Float32Array(W).fill(-1), ends = [0, 0]; line[mid] = first;
  for (const [k, d] of [[0, -1], [1, 1]]) for (let x = mid + d, y = first, miss = 0; x >= 2 && x < W - 2; x += d) { const n = best(x, Math.round(y) - 3, Math.round(y) + 3); if (n < 0 && ++miss > 6) break; if (n >= 0) { miss = 0; y += (n - y) * 0.5; ends[k] = Math.abs(x - mid); } line[x] = y; }
  const end = Math.min(...ends) * D;
  if (end < 0.012) return null;
  const out = new Float32Array(LIPS); let last = first;
  for (let i = 0; i < LIPS; i++) { const c = Math.round((-0.03 + i * 0.002 - x0) / D); let s = 0, n = 0; for (let k = -3; k <= 3; k++) if (line[c + k] >= 0) { s += line[c + k]; n++; } out[i] = n ? s / n : -1; }
  for (const d of [-1, 1]) for (let i = 15; i >= 0 && i < LIPS; i += d) if (out[i] < 0) out[i] = last; else last = out[i];
  return {line: out.map(y => y0 + y * D), end};
}

const WORN = new Set(['canvas', 'leather', 'suede', 'cord']);          // cloth that goes pale along its edges, beside denim
// lamps: the lamps' uniforms (viewer-lamps.js U) and its shader text: {U, PARS, LOOP, AFTER}; gaze: how far each eye has
// turned (viewer-live.js), to its left and up, in radians; body: the skin's colour below the neck against the files' (w: the neck's height)
export function createCoat(THREE, {lamps, tick, look, cloth, tiles, skinWrap, gaze = {value: [new THREE.Vector2(), new THREE.Vector2()]}, body = {value: new THREE.Vector4(1, 1, 1, 0)}}) {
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
      const per = cloth.metresPerUv(o.geometry), step = Math.abs(m.map?.repeat?.x) || 1;
      // (a whole number of repeats to a picture, so the tile meets itself where the picture's edges do)
      weave.value.set(Math.max(1, Math.round(per / step / f.size)) * step, f.bump, f.tone, f.wash); feel.value.set(f.fuzz, f.rough, f.spec, f.wash ? 0.16 : 0.05);
      tile.value = tiles.get(f.of || name, t => { tile.value = t; redraw?.(); });
    }
    const scalp = skin && !!U.sgScalpCol, wash = !!f?.wash, worn = wash || WORN.has(name), own = !m.roughnessMap;
    if (!base && !f && !m.metalnessMap && !m.metalness && m.color && cloth.isMetal(item, m.color)) { m.metalness = 1; m.roughness = 0.24; if ('envMapIntensity' in m) m.envMapIntensity = 1.7; }
    // (the files let the head shine more than the body: on one skin that is a line round the neck)
    if (skin) { if ('envMapIntensity' in m) m.envMapIntensity = 0.65; if ('specularIntensity' in m) m.specularIntensity = 1; }
    // the teeth and the mouth behind closed lips (the one part of the body with a picture of its own shade): no light gets in
    if (skin && m.aoMap && !m.userData.sgDark) { m.userData.sgDark = true; m.color.multiplyScalar(0.04); m.specularIntensity = 0.02; }
    // the head, whose eyes are a mesh of their own beside it
    let eyes0 = null; for (let r = scalp && base ? o.parent : null; r && !eyes0; r = r.parent) r.traverse(x => { if (!eyes0 && x.isMesh && isEye([].concat(x.material)[0])) eyes0 = look.eyeballs(THREE, x)[0]; });
    const lips = eyes0 ? o.geometry.userData.sgLips !== undefined ? o.geometry.userData.sgLips : (o.geometry.userData.sgLips = lipLine(THREE, o, eyes0)) : null;
    const balls = eye ? {value: look.eyeballs(THREE, o)} : null, lids = eye ? {value: lidLines(THREE, o, balls.value, look.isSkin)} : null;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, lamps.U, {sgFade: U.sgFade, sgFadeSide: U.sgFadeSide, sgRim: U.sgRim, sgTick: tick, sgInset: inset, sgInsetAll: all, sgTile: tile, sgWeave: weave, sgFeel: feel});
      const def = `${skin ? '#define SG_SKIN\n' : ''}${eye ? '#define SG_EYE\n' : ''}${lips ? `#define SG_LIPS ${LIPS}\n` : ''}${scalp ? '#define SG_SCALP\n' : ''}${wash ? '#define SG_WASH\n' : ''}#define SG_WORN ${worn ? '1.0' : '0.28'}\n`;
      sh.vertexShader = def + sh.vertexShader.replace('void main() {', `${VERT_HEAD}void main() {`).replace('#include <project_vertex>', VERT_BODY);
      let t = sh.fragmentShader;
      const put = (a, b) => { if (!t.includes(a)) throw new Error('missing ' + a); t = t.replace(a, b); };
      let light = phys;
      if (skin) light = light.replace(DIFFUSE, SKIN_DIFFUSE).replace(SHINE, SKIN_SHINE);
      else if (eye) { light = light.replace(DIFFUSE, EYE_DIFFUSE).replace(SHINE, EYE_SHINE); Object.assign(sh.uniforms, {sgBall: balls, sgGaze: gaze, sgLids: lids, sgIrisHue: U.sgIrisHue || {value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3(1, 1, 1))}}); }
      else if (f) light = light.replace(DIFFUSE, CLOTH_DIFFUSE);
      if (skin) Object.assign(sh.uniforms, {sgScatter: {value: look.scatterColour(THREE, m)}, sgWrap: {value: new THREE.Vector3(...skinWrap)}, sgBody: body});
      if (scalp) Object.assign(sh.uniforms, {sgScalpCol: U.sgScalpCol, sgBrow: U.sgBrow, sgEven: U.sgEven, sgCrop: U.sgCrop, sgFore: U.sgFore});
      if (lips) Object.assign(sh.uniforms, {sgLip: {value: lips.line}, sgLipEnd: {value: new THREE.Vector3(lips.end, eyes0.z - 0.02, lips.line[15])}});
      // light a shadow lets through: none but in skin, a few millimetres of it, red the furthest
      const thru = skin ? 'max( vec3( v.x ), 0.36 * exp( - v.y * vec3( 300.0, 620.0, 900.0 ) ) )' : 'vec3( v.x )';
      put('#include <lights_physical_pars_fragment>', `${HEAD}#define SG_THRU( v ) ( ${thru} )\n${lamps.PARS}\n${light}`);
      if (skin) put('#include <map_fragment>', `#include <map_fragment>\n${SKIN_COLOUR}${scalp ? SCALP_COLOUR : ''}`);
      else if (eye) put('#include <map_fragment>', EYE_COLOUR);
      else if (f) put('#include <color_fragment>', `#include <color_fragment>\n${CLOTH_COLOUR}`);
      // how matt: a garment without a picture of it takes its fabric's
      if (scalp) put('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, 1.0, min( 1.0, sgHair * 3.0 ) );');
      else if (eye) put('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.05, 0.2, 1.0 - sgIris );');
      else if (f) put('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, sgFeel.y, ${own ? '0.9' : '0.4'} * ( 1.0 - sgHard ) ); roughnessFactor = clamp( roughnessFactor + ( 0.5 - sgDots.b ) * 0.25 * sgWeave.z * ( 1.0 - sgHard ), 0.05, 1.0 );`);
      if (eye) put('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;');
      put('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n  sgFlatN = nonPerturbedNormal;${eye ? ' normal = sgCornea;' : ''}`);
      if (f) put('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = sgBump( normal, - vViewPosition, vSgUv, ( sgDots.rg * 2.0 - 1.0 ) * sgWeave.y * ( 1.0 - sgHard ) );');
      else if (eye) put('#include <normal_fragment_maps>', '');
      else if (skin) put('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize( mix( normal, nonPerturbedNormal, max( vSgSeam.x, 0.28 ) ) );');
      let after = '#include <lights_physical_fragment>';
      if (skin) after += '\n  material.specularColor *= mix( 1.0, min( sgDots.b * 2.0, 1.4 ), 0.6 ); material.specularF90 *= 0.6;';
      if (scalp) after += '\n  material.specularColor *= 1.0 - 0.9 * min( 1.0, sgHair * 3.0 ); material.specularF90 *= 1.0 - 0.9 * min( 1.0, sgHair * 3.0 );';
      if (f && !skin) after += '\n  material.specularColor *= mix( sgFeel.z, 1.0, sgHard ); material.specularF90 *= mix( min( 1.0, sgFeel.z ) * 0.6, 1.0, sgHard );';
      put('#include <lights_physical_fragment>', after);
      put('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${lamps.LOOP}${eye ? EYE_SPARK : ''}`);
      put('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${lamps.AFTER}${eye ? '\n  radiance *= 0.25 * sgLid * sgLid; iblIrradiance *= sgLid;' : kind === 'cloth' ? '\n  radiance *= mix( clamp( sgFeel.z, 0.3, 1.0 ), 1.0, sgHard );' : ''}`);
      put('#include <aomap_fragment>', '#include <aomap_fragment>\n  #ifdef USE_AOMAP\n  reflectedLight.directDiffuse *= mix( 1.0, ambientOcclusion, 0.55 );\n  #endif');
      put('void main() {', `void main() {
  { float sgH = fract( sgHash( gl_FragCoord.xy ) + sgTick ); if ( sgFadeSide < 0.5 ? sgH >= sgFade : sgH < sgFade ) discard; }`);
      // (between the lips, in a nostril, behind an ear: skin close to skin sees no lamp, and what little comes is red)
      if (skin) put('#include <opaque_fragment>', `outgoingLight *= pow( vec3( 1.0 - 0.93 * vSgSeam.y ), vec3( 0.8, 1.05, 1.1 ) );${lips ? '\n  outgoingLight *= mix( vec3( 1.0 ), vec3( 0.13, 0.06, 0.055 ), sgBetween( vSgAt ) );' : ''}\n  #include <opaque_fragment>`);
      put('#include <opaque_fragment>', 'outgoingLight *= mix( sgLow.x, 1.0, smoothstep( sgLow.y, sgLow.z, vSgAt.y ) );\n  outgoingLight += sgRim * pow( 1.0 - saturate( abs( dot( normal, normalize( vViewPosition ) ) ) ), 2.5 );\n  #include <opaque_fragment>\n  #ifdef OPAQUE\n  gl_FragColor.a = 1.0 + vSgPush * 8.0;\n  #endif');      // (how far it was pushed back: viewer-film.js real)
      sh.fragmentShader = def + t;
    };
    m.customProgramCacheKey = () => `vvcoat-${kind}${scalp ? 's' : ''}${lips ? 'l' : ''}${wash ? 'w' : ''}${worn ? 'e' : ''}${own ? 'o' : ''}`;
    m.needsUpdate = true;
    return m;
  }
  return {coat};
}
