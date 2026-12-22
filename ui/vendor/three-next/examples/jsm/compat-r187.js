// Vice Versa: the one piece these three.js dev files take from three.js that r187 does not have yet (it lands in r188).
// Same code as three.js dev src/nodes/utils/PostProcessingUtils.js clampHalfFloat (3927a1f, 2026-12-19).
import { Fn } from 'three/tsl';

export const clampHalfFloat = /*@__PURE__*/ Fn( ( [ color ] ) => {

	return color.clamp( 0, 65504 );

}, { color: 'vec4', return: 'vec4' } );
