# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""An Autosave the game has nothing in right now (ui/app.js emptyAuto): one quiet line under the saves, and not a word of it in the box
about saves that couldn't be read. engine/app.py empty_copy tells such a one from a damaged copy (test_empty_slot_153.py)."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

UI, NODE = Path(__file__).resolve().parents[1] / 'ui', shutil.which('node')
AUTO, SAVE = 'sdimg_sce_sdmemory', 'sdimg_SAVEDATASARC0003'


class EmptyAutosave(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = (UI / 'app.js').read_text(encoding='utf-8')

    @unittest.skipUnless(NODE, 'Node.js is not installed')
    def test_who_is_in_the_box_and_what_the_line_says(self):
        parts = [re.search(r'^  const %s = .*$' % name, self.app, re.M).group(0) for name in ('isAuto', 'cantRead', 'emptyAuto')]
        cases = [None, [], [(AUTO, 'empty')], [(AUTO, 'damaged')], [(SAVE, 'empty')], [(AUTO, 'empty'), (SAVE, 'damaged')]]
        states = [{'skipped': c and [{'file': f, 'why': w} for f, w in c]} for c in cases]
        r = subprocess.run([NODE, '-'], input='const esc = s => s;\n%s\nconsole.log(JSON.stringify(%s.map(st => [cantRead(st).map(x => x.file), emptyAuto(st)])));' % (
            '\n'.join(parts), json.dumps(states)), capture_output=True, text=True, encoding='utf-8', timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        out = json.loads(r.stdout)
        self.assertEqual([x[0] for x in out], [[], [], [], [AUTO], [SAVE], [SAVE]])
        self.assertEqual([bool(x[1]) for x in out], [False, False, True, False, False, True])
        self.assertIn('There is nothing in the Autosave right now.', out[2][1])
        self.assertIn('Your other saves are all here.', out[2][1])
        self.assertNotIn('Your other saves are all here.', out[5][1])                    # (one of them isn't)

    def test_the_page_uses_them(self):
        self.assertIn('${cantRead(st).length ? `<div class="callout skipped">', self.app)
        self.assertIn('<ul class="skipped-list">${cantRead(st).map(', self.app)
        self.assertEqual(self.app.count('emptyAuto(st)'), 1)

    def test_in_every_language(self):
        said = re.search(r"^  const emptyAuto = .*$", self.app, re.M).group(0)
        files = sorted((UI / 'i18n').glob('*.json'))
        self.assertGreaterEqual(len(files), 15)
        for line in ('There is nothing in the Autosave right now.', 'The game fills it the next time it saves by itself.', 'Your other saves are all here.'):
            self.assertIn(line, said)
            for f in files:
                with self.subTest(line, language=f.stem):
                    self.assertTrue(json.loads(f.read_text(encoding='utf-8')).get(line))


if __name__ == '__main__':
    unittest.main()
