three.js dev (github.com/mrdoob/three.js, commit 3927a1f, 2026-12-19; MIT, see LICENSE): the newer examples/jsm files
Vice Studio (ui/studio-next.js) uses on top of r187 (ui/vendor/three187), until three.js r188 is out:
  tsl/display/TAAUNode.js (temporal upscaling), lighting/vxgi/* (voxel bounce light), and what they import
  (tsl/utils/TAAUtils.js, tsl/utils/RNoise.js, utils/Reprojection.js, math/Halton.js; newer than r187's own copies,
  which TRAANode and SSRNode keep using).
They import 'three/webgpu' and 'three/tsl', so they run on r187's build. Changes, each marked "Vice Versa":
  - compat-r187.js (new): clampHalfFloat, copied from dev src/nodes/utils/PostProcessingUtils.js (not in r187).
  - tsl/display/TAAUNode.js: takes clampHalfFloat from compat-r187.js.
  - lighting/vxgi/VXGINode.js: a resolutionScale (the cone tracing at a share of the drawing buffer).
Vice Versa only (Extras). Import map prefix: three/addons-next/.
