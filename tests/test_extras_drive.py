# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Drive: front, all or rear (engine/garagedrive.py, garage.py DRIVE SETS), from DriveBay by ImWeeabooTrash (GPL-3.0).
tests/fixtures/drive-save.bin is DriveBay's own made-up save: three parked cars, nothing in it is from a real save."""
import struct
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
import extras_restore  # noqa: E402
import extras_spec  # noqa: E402
import featurelib as fl  # noqa: E402
import garage as g  # noqa: E402
import vehicleshare  # noqa: E402

SAVE = (ROOT / 'tests' / 'fixtures' / 'drive-save.bin').read_bytes()


def cars(b):
    return {v['key']: v for v in g.read(b)['vehicles']}


def records(b):
    return fl.payload(fl.Save(b).text(g.SEC_VEH), g.SEC_VEH)[g.K_RECORDS]


def put(b, key, to, **more):
    return g.apply(b, {'experimental': True, 'drives': [{'key': key, 'set': to}], **more})


class Drive(unittest.TestCase):
    def each(self):
        r = g.read(SAVE)
        for v in r['vehicles']:
            self.assertTrue(v['driveEdit'], v['label'])
            for to in r['drives']['offers'][v['model']]:
                with self.subTest(car=v['label'], to=to):
                    yield v, to

    def test_only_the_handling_word_of_that_car_changes(self):
        was = [bytes(g._record_raw(x)) for x in records(SAVE)]
        for v, to in self.each():
            out, log = put(SAVE, v['key'], to)
            now = [bytes(g._record_raw(x)) for x in records(out)]
            diff = [(a, b) for a, b in zip(was, now) if a != b]
            self.assertEqual((len(was), len(diff), len(log)), (len(now), 1, 1))
            a, b = diff[0]
            self.assertEqual((a[:20], a[24:]), (b[:20], b[24:]))
            self.assertEqual(struct.unpack_from('<I', b, 20)[0], int(to, 16))

    def test_the_car_stays_itself_and_goes_back(self):
        for v, to in self.each():
            out, _ = put(SAVE, v['key'], to)
            now = cars(out)[v['key']]
            self.assertEqual(now['driveSet'], to)
            for k in ('model', 'label', 'plate', 'mods', 'spotId', 'plateEdit', 'upgradeEdit'):
                self.assertEqual(now[k], v[k], k)
            back, _ = g.apply(out, {'drives': [{'key': v['key'], 'set': None}]})      # its own needs no Experimental
            self.assertEqual(records(back), records(SAVE))
            vehicleshare.export(out, v['key'])                                        # it can still be shared

    def test_with_a_new_plate_in_the_same_save(self):
        for v, to in self.each():
            out, _ = put(SAVE, v['key'], to, plates=[{'key': v['key'], 'from': v['plate'], 'to': 'ABC123'}])
            now = cars(out)[v['key']]
            self.assertEqual((now['driveSet'], now['plate'].replace(' ', '')), (to, 'ABC123'))

    def test_refusals(self):
        v = next(iter(cars(SAVE).values()))
        to = g.read(SAVE)['drives']['offers'][v['model']][0]
        for edit, code in (({'drives': [{'key': v['key'], 'set': to}]}, 'experimental_only'),
                           ({'experimental': True, 'drives': [{'key': v['key'], 'set': 'deadbeef'}]}, 'bad_drive_set'),
                           ({'experimental': True, 'drives': [{'key': '0badf00d', 'set': to}]}, 'stale_item')):
            with self.assertRaises(fl.FeatureError) as e:
                g.apply(SAVE, edit)
            self.assertEqual(str(e.exception), code)

    def test_car_restore_says_the_drive_differs(self):
        v = next(iter(cars(SAVE).values()))
        to = g.read(SAVE)['drives']['offers'][v['model']][0]
        out, _ = put(SAVE, v['key'], to)
        rows = {r['key']: r for r in extras_restore.compare(SAVE, out)['cars']}
        self.assertEqual({k for k, r in rows.items() if r.get('drive')}, {v['key']})
        self.assertFalse(any(r.get('drive') for r in extras_restore.compare(SAVE, SAVE)['cars']))
        with self.assertRaises(fl.FeatureError):        # the spec test leaves such a car alone
            extras_spec.apply(out, {'experimental': True, 'cars': {v['key']: ''}})


class Page(unittest.TestCase):
    def test_wired(self):
        app = (ROOT / 'ui' / 'app.js').read_text('utf-8')
        for need in ('gaDriveCtl(file, v)', 'data-ga-drive=', "a === 'ga-drive-reset'", '...(drives.length ? {drives'):
            self.assertIn(need, app)
        self.assertIn("'drives'", (ROOT / 'ui' / 'extras-restore.js').read_text('utf-8'))
        self.assertIn('ImWeeabooTrash/DriveBay', (ROOT / 'CREDITS.md').read_text('utf-8'))


if __name__ == '__main__':
    unittest.main()
