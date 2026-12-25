# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Every weapon has a picture: the ones Save Garage has none of are found in ui/art/extras-weapons.js, by their number, by
their name in the game's files or by the name on the page (ui/app.js weaponArt), and drawn by extras-tools/gen_weapon_pics.js."""
import json
import re
import shutil
import struct
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'engine'))

import itemcatalog  # noqa: E402
import money  # noqa: E402

UI, MORE = ROOT / 'ui', ROOT / 'ui' / 'art' / 'weapons' / 'more'
TABLE = (UI / 'art' / 'extras-weapons.js').read_text(encoding='utf-8')
ROWS = re.findall(r"\['([0-9a-f]{8})', '(\w*)', '((?:[^'\\]|\\.)+)', '([a-z-]+)'\]", TABLE)


def weapons():
    """The weapons of the catalogue: [number, name in the files or None, name on the page or None]."""
    text = Path(itemcatalog.__file__).read_text(encoding='utf-8')
    rows = [json.loads(r) for r in re.findall(r'^\s*(\{"id":.*\}),?$', text, re.M)]
    return [[r['id'], r.get('n'), r.get('t')] for r in rows if r['k'] == 'weapon']


class Table(unittest.TestCase):
    def test_each_row_has_its_picture_and_no_picture_is_left_over(self):
        self.assertGreater(len(ROWS), 30)
        self.assertEqual(len({r[0] for r in ROWS}), len(ROWS))
        self.assertEqual({r[3] for r in ROWS}, {p.stem for p in MORE.iterdir()})

    def test_a_name_in_the_files_gives_the_number(self):
        for number, spec, _, _ in ROWS:
            if spec:
                self.assertEqual('%08x' % money.joaat(spec), number, spec)

    def test_the_pictures_are_small_and_all_of_one_size(self):
        for p in sorted(MORE.iterdir()):
            b = p.read_bytes()
            self.assertEqual((b[:4], b[8:16]), (b'RIFF', b'WEBPVP8X'), p.name)     # with a clear background
            size = [1 + int.from_bytes(b[at:at + 3], 'little') for at in (24, 27)]
            self.assertEqual(size, [384, 192], p.name)
            self.assertEqual(struct.unpack('<I', b[4:8])[0] + 8, len(b), p.name)
            self.assertLess(len(b), 24000, p.name)

    def test_the_drawing_tool_knows_every_picture(self):
        tool = (ROOT / 'extras-tools' / 'gen_weapon_pics.js').read_text(encoding='utf-8')
        draw = tool[tool.index('const DRAW = {'):tool.index('\n};')]
        self.assertEqual(set(re.findall(r"(?:^|[ {])'?([a-z][a-z-]*)'?: \[\[", draw)), {r[3] for r in ROWS})


@unittest.skipUnless(shutil.which('node'), 'needs Node')
class Lookup(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app = (UI / 'app.js').read_text(encoding='utf-8')
        look = '\n'.join(re.search(rf'^  const {n} = .*$', app, re.M).group(0) for n in ('ART', 'WEAPON_BY_NAME', 'weaponArt'))
        script = f'''const vm = require('vm'), fs = require('fs'), box = {{window: {{}}}}; vm.createContext(box);
const run = f => vm.runInContext(fs.readFileSync(f, 'utf8'), box);
run({json.dumps(str(UI / 'art' / 'pictures.js'))}); const before = JSON.stringify(box.window.SG_ART);
run({json.dumps(str(UI / 'art' / 'extras-weapons.js'))}); const window = box.window;
{look}
const own = JSON.parse(before).weapons, all = {json.dumps(weapons())};
console.log(JSON.stringify({{found: all.map(([id, n, t]) => (weaponArt(n, t, id) || [])[1] || null), kept: Object.keys(own).every(k => JSON.stringify(own[k]) === JSON.stringify(ART.weapons[k])),
  named: ['Golf Club', 'wrench', 'Bat', 'nothing'].map(t => (weaponArt(null, t) || [])[1] || null)}}));
vm.runInContext('delete window.SG_ART', box); run({json.dumps(str(UI / 'art' / 'extras-weapons.js'))});'''
        r = subprocess.run(['node', '-e', script], capture_output=True, encoding='utf-8', timeout=60)
        if r.returncode:
            raise AssertionError(r.stderr[-1500:])
        cls.got = json.loads(r.stdout)

    def test_every_weapon_has_a_picture_that_is_there(self):
        for w, name in zip(weapons(), self.got['found']):
            self.assertTrue(name, w)
            self.assertTrue((UI / 'art' / 'weapons' / name).is_file(), (w, name))

    def test_two_of_the_same_name_keep_their_own(self):
        by = {w[0]: name for w, name in zip(weapons(), self.got['found'])}
        clubs = [by[k] for k in ('0208ac5f', '1d1eabbb', '2b14d923', '6d3c24f6', '74fbf8d2')]
        self.assertEqual(len(set(clubs)), 5)
        self.assertNotEqual(by['3bb4edf6'], by['573fe73a'])

    def test_save_garages_own_pictures_stay(self):
        self.assertTrue(self.got['kept'])
        self.assertEqual(self.got['named'], ['more/golf-driver.webp', 'more/wrench.webp', 'bat-192.webp', None])


class Page(unittest.TestCase):
    def test_the_file_comes_after_the_pictures_and_before_the_page(self):
        html = (UI / 'index.html').read_text(encoding='utf-8')
        at = [html.index(f'src="{f}"') for f in ('art/pictures.js', 'art/extras-weapons.js', 'app.js')]
        self.assertEqual(at, sorted(at))

    def test_the_cards_look_by_number_too(self):
        app = (UI / 'app.js').read_text(encoding='utf-8')
        self.assertEqual(app.count('weaponArt(e.n, e.t, e.id)'), 3)
        self.assertNotIn('weaponArt(e.n, e.t)', app)


if __name__ == '__main__':
    unittest.main()
