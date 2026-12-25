#!/usr/bin/env python3
# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The hair screen's pictures (ui/closet.js): every cut and beard on Lucia or Jason, as the app's own 3D view draws them.

    python3 extras-tools/gen_hair_pics.py draw --port 7539 --token TOKEN --masters DIR [--only ID,ID]
    python3 extras-tools/gen_hair_pics.py cut --masters DIR [--out ui/art/hair]

draw    needs Playwright, a computer with a graphics card, and the app running there with any save open (nothing of the save
        gets into a picture: both wear their plain top). DIR gets <who>_<id>.webp, 672 x 840 with nothing behind them, and
        what is there already is skipped
cut     336 x 420 against a dark wall, light where the hair is dark, into ui/art/hair/<who>/<id>.webp, and the lists of
        hair.json: lucia, jason (who has a picture of what), dye (the colour a cut comes with), pattern (cuts with a drawing
        shaved in, which the 3D files don't have), lent (cuts with no 3D file of their own: another cut with the same drawing,
        or which of the game's people wear it, the best first: viewer.js lend)
"""
import argparse
import asyncio
import base64
import json
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FLAGS = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--enable-gpu-rasterization', '--no-sandbox', '--enable-unsafe-webgpu', '--enable-features=Vulkan']
SIZE = (672, 840)
PASSES = 40
LIFT = 0.87                                        # the person a little lighter: the pictures are shown small
BROWN = '#3b2a20'                                  # a lent cut has its owner's colour: this one instead
# metres: how high the picture is and how far above the head's bone its middle lies; degrees: from which side
VIEW = {'lucia': {'high': 0.48, 'up': 0.005, 'yaw': -13, 'pitch': 2, 'x': 0.0}, 'jason': {'high': 0.44, 'up': 0.02, 'yaw': -13, 'pitch': 2, 'x': 0.0}}

OPEN = '''async lent => {
  const H = __closet.host(), m = await import('./closet-stage.js' + __closet.query());
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:480px;height:600px;z-index:9999'; document.body.append(box);
  window.__st = await m.open(box, H.base, {who: 'lucia', light: 'head', spare: w => H.plain(w), isTop: id => H.isTop(id), lent, rush: true});
  return Object.keys(__st).length;
}'''
SHOOT = '''async ([who, id, dye, X]) => {
  const st = __st, H = __closet.host(), t0 = performance.now();
  st.relight('headDark');
  await st.wear(who, [id, ...H.plain(who)], dye ? {hair: dye, top: true} : null);
  const ok = await st.ready(40000) || await st.dressed(3000); if (!ok) return {err: 'not on: ' + JSON.stringify(st.viewer.stats()).slice(0, 300)};
  const t = st.viewer.three(), v = t.viewer, T = t.THREE, h = v.base.bones.get('SKEL_Head').getWorldPosition(new T.Vector3());
  const a = X.yaw * Math.PI / 180, e = X.pitch * Math.PI / 180, d = 1.7, at = new T.Vector3(h.x + X.x, h.y + X.up, h.z + 0.02);
  const cam = new T.PerspectiveCamera(2 * Math.atan(X.high / 2 / d) * 180 / Math.PI, X.w / X.h, 0.05, 30);
  cam.position.set(at.x + d * Math.sin(a) * Math.cos(e), at.y + d * Math.sin(e), at.z + d * Math.cos(a) * Math.cos(e)); cam.lookAt(at); cam.updateMatrixWorld(true);
  const O = st.lighting.stage.override, shot = await v.vvLive.picture(t.scene, cam, X.w, X.h, {passes: X.passes, around: f => { O.noRoom = true; try { f(); } finally { O.noRoom = false; } }});
  if (!shot) return {err: 'no picture'};
  return {url: shot.toDataURL('image/webp', 0.95), ms: Math.round(performance.now() - t0), on: st.viewer.stats().pieces.map(p => p.id).join()};
}'''


async def draw(a):
    from playwright.async_api import async_playwright
    out = Path(a.masters)
    out.mkdir(parents=True, exist_ok=True)
    lists = json.loads((ROOT / 'ui/art/hair/hair.json').read_text())
    lent = lists.get('lent', {})
    todo = [(w, i) for w in ('lucia', 'jason') for i in dict.fromkeys([*lists[w], *lent.get(w, {})]) if (not a.only or i in a.only.split(',')) and not (out / f'{w}_{i}.webp').exists()]
    todo = todo[a.part::a.parts]
    print(len(todo), 'to draw', flush=True)
    async with async_playwright() as p:
        while todo:
            b = await p.chromium.launch(channel='chromium', headless=True, args=FLAGS)
            try:
                page = await (await b.new_context(viewport={'width': 1280, 'height': 800}, bypass_csp=True)).new_page()
                log = []
                page.on('console', lambda m: log.append(m.text[:300]) if m.type == 'error' else None)
                page.on('pageerror', lambda e: log.append(str(e)[:300]))

                async def closet(route):          # the closet's own bridge to the page, within reach
                    r = await route.fetch()
                    await route.fulfill(response=r, body=await r.text() + '\nglobalThis.__closet = {host: () => host, query};\n')
                await page.route('**/closet.js*', closet)
                await page.goto(f'http://127.0.0.1:{a.port}/?sg_token={a.token}')
                await page.wait_for_function('window.SGExtrasHost?.findGo && document.querySelector("#panel")', timeout=30000)
                await page.wait_for_timeout(900)
                await page.evaluate("SGExtrasHost.findGo({tab: 'wardrobe', wd: 'barber', find: ''})")
                await page.wait_for_function('window.__closet?.host()', timeout=30000)
                await page.evaluate(OPEN, lent)
                for who, i in todo[:70]:
                    t0 = time.time()
                    try:
                        r = await asyncio.wait_for(page.evaluate(SHOOT, [who, i, lists['dye'].get(i) or (BROWN if i in lent.get(who, {}) else None), {**VIEW[who], 'w': SIZE[0], 'h': SIZE[1], 'passes': PASSES}]), 90)
                    except Exception as e:
                        r = {'err': str(e)[:200]}
                    todo = [x for x in todo if x != (who, i)]
                    if not r.get('err') and i not in r['on']:
                        r = {'err': 'not worn: ' + r['on']}
                    if r.get('err'):
                        print('FAILED', who, i, r['err'], flush=True)
                        if 'Target' in r['err'] or 'crash' in r['err']:
                            break
                        continue
                    (out / f'{who}_{i}.webp').write_bytes(base64.b64decode(r['url'].split(',')[1]))
                    print(who, i, round(time.time() - t0, 1), 's', r['on'], flush=True)
                if log:
                    print('\n'.join(dict.fromkeys(log))[:1200], flush=True)
            finally:
                await b.close()


def wall(w, h, light):
    """a dark wall with a soft light on it behind the head and a warm one at the side: the darker the hair, the lighter"""
    import numpy as np
    y, x = np.mgrid[0:h, 0:w].astype('float32')
    spot = np.exp(-0.9 * (((x - w * 0.46) / (w * 0.60)) ** 2 + ((y - h * 0.38) / (h * 0.48)) ** 2))
    side = np.exp(-(((x - w * 1.04) / (w * 0.30)) ** 2 + ((y - h * 0.60) / (h * 0.55)) ** 2))
    down = 1 - 0.35 * (y / h) ** 2
    return np.stack([(base + lit * light * spot + warm * side) * down for base, lit, warm in ((0.060, 0.60, 0.20), (0.050, 0.505, 0.10), (0.057, 0.485, 0.085))], -1)


def cut(a):
    import numpy as np
    from PIL import Image
    out, size = Path(a.out), (336, 420)
    lists = json.loads((out / 'hair.json').read_text())
    rng, total, n = np.random.default_rng(7), 0, 0
    for f in sorted(Path(a.masters).glob('*_*.webp')):
        who, i = f.stem.split('_', 1)
        if who not in ('lucia', 'jason') or (a.only and i not in a.only.split(',')):
            continue
        im = np.asarray(Image.open(f).convert('RGBA'), 'float32') / 255
        rgb, al, h, w = im[..., :3], im[..., 3:], im.shape[0], im.shape[1]
        # how light the hair is where it ends: the first dots of every column and row that are there
        top = al[: h // 2, :, 0] > 0.9
        rim = top & ((np.cumsum(top, 0) < 30) | (np.cumsum(top, 1) < 30))
        lum = float(np.median(rgb[: h // 2][rim] @ np.array([0.2126, 0.7152, 0.0722], 'float32'))) if rim.any() else 0.2
        back = wall(w, h, 0.30 + 0.45 * (1 - min(1, lum / 0.45)))
        rgb = np.clip(rgb, 0, 1) ** LIFT
        pic = np.clip(rgb * al + back * (1 - al), 0, 1) * 255 + rng.random((h, w, 1), 'float32') - 0.5       # (no bands in the wall)
        to = out / who / f'{i}.webp'
        to.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(np.clip(pic, 0, 255).round().astype('uint8')).resize(size, Image.LANCZOS).save(to, quality=a.quality, method=6)
        total, n = total + to.stat().st_size, n + 1
        if i not in lists[who]:
            lists[who].append(i)
    for who in ('lucia', 'jason'):
        lists[who].sort()
    (out / 'hair.json').write_text(json.dumps(lists, separators=(',', ':')) + '\n')
    print(n, 'pictures', round(total / 1024), 'KB')


def main():
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    s = p.add_subparsers(dest='do', required=True)
    d = s.add_parser('draw')
    d.add_argument('--port', type=int, required=True)
    d.add_argument('--token', required=True)
    d.add_argument('--masters', required=True)
    d.add_argument('--only', default='')
    d.add_argument('--part', type=int, default=0)
    d.add_argument('--parts', type=int, default=1)
    c = s.add_parser('cut')
    c.add_argument('--masters', required=True)
    c.add_argument('--out', default=str(ROOT / 'ui/art/hair'))
    c.add_argument('--only', default='')
    c.add_argument('--quality', type=int, default=80)
    a = p.parse_args()
    if a.do == 'cut':
        cut(a)
    else:
        asyncio.run(draw(a))


if __name__ == '__main__':
    main()
