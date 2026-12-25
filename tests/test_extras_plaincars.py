"""The plain builds (EXTRAS, engine/extras_plaincars.py): a car added under its model's own name is an ordinary build of
the game, never one of its one-offs, and its card shows the picture of the build that goes in. Not tested on a console."""
from pathlib import Path
import re
import struct
import unittest

import synth
import extras_plaincars as xpc
import featurelib as fl
import garage as g
import garagestock as gs
import standout
from money import joaat as J
from test_garage_upgrades import _make_garage_save
from test_vehicles_all_discovered import veh_save

APP = (Path(__file__).resolve().parents[1] / 'ui' / 'app.js').read_text(encoding='utf-8')
INJECTION, SLUDGE = J('bfinjection4'), 0x48c566ad


def words(d):
    if d.get('kind') == 'stock':
        b = bytes.fromhex(d['parts_hex'])
        return set(struct.unpack('<%dI' % (len(b) // 4), b))
    return set(g.record_words(bytes.fromhex(d['hex'])))


class TheBuilds(unittest.TestCase):
    def test_no_plain_car_is_a_one_off(self):
        same = []
        for mh in g.MODELS:
            d = g._donor(mh, False)
            if d is None:
                continue
            have = words(d)
            for (model, preset), r in standout.ALL.items():
                if model == mh and standout.kind(model, preset) in ('game', 'called') and len(have ^ set(r['parts'])) <= 4:
                    same.append((g.MODELS[mh]['label'], r['name']))
        self.assertEqual(same, [])

    def test_a_plain_build_is_written_as_a_stock_build_is(self):
        self.assertEqual(len(xpc.PLAIN), 27)
        for mh, d in xpc.PLAIN.items():
            m, w = g.MODELS[mh], words(d)
            self.assertEqual((d['kind'], d['model'], d['spec'], d['preset'], d['config'], d['source']),
                             ('stock', mh, J(m['name'] + '_base_spec'), 0, 0, 'native'), m['label'])
            self.assertEqual((d['words'], d['bytes']), (len(d['parts_hex']) // 8, 42 + len(d['parts_hex']) // 2 + 12 + g.PLATE_LEN + 12))
            self.assertFalse(w & (set(g.TRACKER_WORDS) | {int(x) for x in g.OMITTED_PARTS}), m['label'])
            self.assertEqual(d['upgrades'], ())
            self.assertEqual(g._record_raw_bytes(d, key=5)[0][20:24], struct.pack('<I', mh))
            if mh in gs.STOCK:                          # the model's own parts, as its stock build has them
                self.assertEqual(d['spec'], gs.STOCK[mh]['spec'])

    def test_the_picture_is_the_build(self):
        for mh, d in xpc.PLAIN.items():
            self.assertEqual(xpc.BUILD[mh], d['configNumber'])
        self.assertGreater(len(xpc.BUILD), 240)
        self.assertIn("m?.pictureConfig != null && C.configs[m.model]?.has(String(m.pictureConfig))", APP)


class AnAdd(unittest.TestCase):
    def setUp(self):
        garage, comp = fl.Save(_make_garage_save([])), fl.Save(veh_save())
        self.base = synth.container([(h, garage.text(h)) for h in (g.SEC_INV, g.SEC_VEH)]
                                    + [(e[0], d) for e, d in zip(comp.ents, comp.secs)])

    def added(self, **extra):
        r = g.read(self.base)
        before, spot = {c['guid'] for c in r['vehicles']}, next(o['id'] for o in r['spots'] if o['free'] and not o['experimental'])
        out, _ = g.apply(self.base, {'experimental': True, 'add': [
            dict({'model': fl.hexid(INJECTION), 'record': 'donor', 'spot': spot}, **extra)]})
        car, = [c for c in g.read(out)['vehicles'] if c['guid'] not in before]
        recs = fl.payload(fl.Save(out).text(g.SEC_VEH), g.SEC_VEH)[g.K_RECORDS]
        raw, = [g._record_raw(r) for r in recs if r[g.K_REC_ID] & 0xffffffff == int(car['key'], 16)]
        return set(g.record_words(raw))

    def test_the_injection_is_an_injection(self):
        plain, wraith = self.added(), self.added(standout=fl.hexid(SLUDGE))
        self.assertEqual(plain, words(xpc.PLAIN[INJECTION]))
        self.assertEqual(wraith, set(standout.recipe(INJECTION, SLUDGE)['parts']))
        self.assertGreater(len(plain ^ wraith), 100)

    def test_the_catalogue_tells_the_page(self):
        cat = {c['model']: c for c in g.read(self.base)['catalogue']}
        self.assertEqual(cat[fl.hexid(INJECTION)]['pictureConfig'], 9)
        self.assertFalse(cat[fl.hexid(INJECTION)]['gameBuild'])
        self.assertEqual(cat[fl.hexid(INJECTION)]['donor']['source'], 'native')


if __name__ == '__main__':
    unittest.main()
