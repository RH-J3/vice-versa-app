// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): THE PICTURES THE 3D VIEW LET GO OF. Once the graphics card
// has a picture that was made in the page (one made smaller for a phone, a face put together), the view empties it, as
// Safari counts each of them against the page (wardrobe/viewer-look.js uploadTextures). Vice Studio needs the pixels again
// when it takes the model over (studio-direct.js) or writes it to a file (extras-studio.js), so they are read back from the
// card: byte for byte what was sent, whatever color space the picture is in.

// whether the picture of this texture was let go
export const gone = t => !!(t?.userData?.sgSize && t.image && !t.image.width);

// the pixels again, the way up the picture was. renderer: the view's own
export function pixelsOf(renderer, t) {
  const gl = renderer.getContext(), tex = renderer.properties.get(t).__webglTexture, [w, h] = t.userData.sgSize;
  if (!tex || gl.isContextLost()) throw new Error('a picture the graphics card no longer has');
  const px = new Uint8ClampedArray(w * h * 4), fb = gl.createFramebuffer();
  const had = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
  if (pack) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const ok = gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  if (ok) gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  if (pack) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, had);
  gl.deleteFramebuffer(fb);
  if (!ok) throw new Error('a picture the graphics card doesn’t give back');
  if (t.flipY) {                         // sent upside down
    const n = w * 4, row = new Uint8ClampedArray(n);
    for (let a = 0, b = (h - 1) * n; a < b; a += n, b -= n) { row.set(px.subarray(a, a + n)); px.copyWithin(a, b, b + n); px.set(row, b); }
  }
  return new ImageData(px, w, h);
}

// every picture under root that was let go is there again until the function given back is called
export async function lend(renderer, root) {
  const all = new Set(), lent = new Map();
  root.traverse(o => { for (const m of [].concat(o.material || [])) for (const t of Object.values(m || {})) if (t?.isTexture && gone(t)) all.add(t); });
  const back = () => { for (const [t, [im, b]] of lent) { t.image = im; b.close(); } lent.clear(); };
  try {
    for (const t of all) {
      if (!gone(t)) continue;            // two textures of one picture
      const im = t.image, b = await createImageBitmap(pixelsOf(renderer, t), {premultiplyAlpha: 'none', colorSpaceConversion: 'none'});
      lent.set(t, [im, b]);
      t.image = b;
    }
  } catch (e) { back(); throw e; }
  return back;
}
