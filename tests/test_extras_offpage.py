# Vice Versa - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""EXTRAS (Vice Versa only): the long work done beside the page (ui/wardrobe/off-page.js, off-page-worker.js, viewer-groom.js):
hair counted over there is the same as hair counted on the page, a head goes along once, and where there are no workers the
page is told, so it does the work itself. Runs in Node: the worker is a stand-in that answers through the same messages."""
import unittest

from test_wardrobe3d_hair import GROOM
from test_wardrobe3d_viewer import NODE, Sandbox, node, url


@unittest.skipUnless(NODE, 'Node.js is not installed')
class OffPage(unittest.TestCase):
    def test_hair_counted_beside_the_page_is_the_same(self):
        with Sandbox() as box:
            out = node(GROOM % url('viewer-hair.js') + '''
const Gr = await import(%s);
const make = () => { const r = new THREE.Group(); r.add(groom(300, 'hair_a', 'hair'), groom(40, 'lash_b', 'lashes')); r.children[0].position.set(0, 0.02, 0); return r; };
const M = {THREE, H, Ft: {FIT: {}}, Hs: {}, Br: await import(%s), Rc: null}, how = {draw: {tier: 'web', lamps: false}};
const heads = Gr.createHeads({THREE, Ft: M.Ft, isSkin: () => false});
const here = make(), a = await Gr.groom(M, heads, here, how);
const there = make(), lines = H.linesOf(there), sent = structuredClone(Gr.packLines(THREE, there, lines));
const go = [], got = structuredClone(Gr.packCount(await Gr.groom(M, heads, Gr.unpackLines(THREE, sent), how), go));
const b = Gr.unpackCount(THREE, got, lines);
H.drawAll(THREE, H.linesOf(here), a.count, {shared, tier: 'web'}); H.drawAll(THREE, lines, b, {shared, tier: 'web'});
const say = r => { const out = []; r.traverse(o => { const g = o.geometry; if (g) out.push([o.name, Object.entries(g.attributes).map(([k, x]) => [k, x.count, Array.from((x.data || x).array).reduce((s, y, i) => (s + y * (i %% 97 + 1)) %% 1e9, 0)]), g.userData.sgRoots?.length]); }); return JSON.stringify(out); };
console.log(JSON.stringify({same: say(here) === say(there), many: say(here).length, moved: go.length}));
''' % (url('viewer-groom.js'), url('viewer-brow.js')), cwd=box)
        self.assertTrue(out['same'])
        self.assertGreater(out['many'], 200)
        self.assertGreater(out['moved'], 0)

    def test_the_crew(self):
        out = node('''
const {createOffPage} = await import(%s);
const seen = [], stand = broken => () => { const w = {postMessage(m) { seen.push(m); setTimeout(() => broken ? w.onerror({message: 'no'}) : w.onmessage({data: m.kind === 'bad' ? {id: m.id, error: 'x'} : {id: m.id, out: m.data.n}})); }, terminate() { w.gone = true; }}; return w; };
const head = {}, ok = createOffPage({size: 1, url: 'x', make: stand(false)}), keep = () => ({key: ok.keyOf(head), data: () => 'the head'});
const all = await Promise.all([1, 2, 3].map(n => ok.run('hair', {n, on: keep()}, ['on'])));
const bad = await ok.run('bad', {}).catch(e => e.message), after = await ok.run('hair', {n: 9});
const off = createOffPage({size: 1, url: 'x', make: stand(true)}), said = await Promise.allSettled([off.run('hair', {n: 1}), off.run('hair', {n: 2})]);
const none = createOffPage({url: 'x'});
ok.dispose();
console.log(JSON.stringify({all, heads: seen.slice(0, 3).map(m => m.data.on.data || null), bad, after, said: said.map(x => x.status), off: off.on, none: none.on, gone: ok.on}));
''' % url('off-page.js'))
        self.assertEqual(out['all'], [1, 2, 3])
        self.assertEqual(out['heads'], ['the head', None, None])      # sent once
        self.assertEqual((out['bad'], out['after']), ('x', 9))        # one job that goes wrong stops nothing
        self.assertEqual(out['said'], ['rejected', 'rejected'])
        self.assertEqual((out['off'], out['none'], out['gone']), (False, False, False))


if __name__ == '__main__':
    unittest.main()
