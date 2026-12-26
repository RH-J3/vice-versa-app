# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The redesigned frame and home page (ui/extras-nav.js, ui/extras-home.js, ui/extras-shell.css): every section Save
Garage has is in the menu and opens from it, on a laptop and on a phone; every panel on the home page goes where it
says; an edit reaches home and the save bar; the phone's menu closes and gives the focus back; Vice Studio, which copies
the page's style sheets into its own window, doesn't pick up this look."""
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import test_appearance as AP  # noqa: E402


STUDIO = {'studio': 'garage'}      # a save without a car has nothing to open the Car Editor Studio with


class Files(unittest.TestCase):
    def test_vice_studio_does_not_copy_the_look(self):
        page = (ROOT / 'ui' / 'index.html').read_text(encoding='utf-8')
        for name in ('extras-theme.css', 'extras-shell.css', 'extras-pages.css'):
            tag = re.search(r'<link[^>]*%s[^>]*>' % re.escape(name), page)
            self.assertIsNotNone(tag, name)
            self.assertIn('rel="stylesheet extras"', tag.group(0))      # not matched by link[rel="stylesheet"]

    def test_a_heart_that_is_on_is_full(self):
        page = (ROOT / 'ui' / 'index.html').read_text(encoding='utf-8')
        style = (ROOT / 'ui' / 'styles.css').read_text(encoding='utf-8')
        self.assertIn('<symbol id="i-heart" viewBox="0 0 24 24"><g fill="var(--heart-fill, none)" ', page)
        self.assertIn('[aria-pressed="true"] .icon { --heart-fill: currentColor; }', style)


@unittest.skipUnless(AP._playwright_node(), 'needs Node and Playwright')
class InTheBrowser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        port = AP._free_port()
        with tempfile.TemporaryDirectory() as tmp:
            env = {**os.environ, 'SAVEGARAGE_DATA': tmp, 'SAVEGARAGE_NO_BROWSER': '1'}
            app = subprocess.Popen([sys.executable, str(ROOT / 'engine' / 'main.py'), '--port', str(port)], cwd=str(ROOT), env=env,
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                for _ in range(300):
                    try:
                        socket.create_connection(('127.0.0.1', port), timeout=.2).close()
                        break
                    except OSError:
                        time.sleep(.1)
                r = subprocess.run(['node', str(HERE / 'extras_shell_browser.mjs'), 'http://127.0.0.1:%d/' % port],
                                   capture_output=True, text=True, encoding='utf-8', timeout=300, cwd=str(HERE))
            finally:
                app.terminate()
                app.wait(10)
        if r.returncode:
            raise AssertionError('extras_shell_browser.mjs failed:\n' + r.stderr[-3000:])
        cls.M = json.loads(r.stdout)

    def each(self):
        for name, m in self.M.items():
            with self.subTest(screen=name):
                yield name, m

    def test_every_section_is_in_the_menu_and_opens(self):
        for _, m in self.each():
            self.assertEqual(set(m['covered']), set(m['known']))       # no page of Save Garage's is without a tab
            self.assertEqual(sorted(m['listed']), sorted(m['first']))
            self.assertEqual(len(m['listed']), len(set(m['listed'])))
            for tab, got in m['menu'].items():
                self.assertEqual(got, [m['first'][tab], False, STUDIO.get(tab, tab)])

    def test_the_tap_view_is_off_until_it_is_turned_on(self):
        for _, m in self.each():
            self.assertFalse(m['tap'])

    def test_every_panel_on_home_goes_where_it_says(self):
        for _, m in self.each():
            self.assertGreaterEqual(len(m['doors']), 8)
            self.assertTrue(all(m['hits']) and len(m['hits']) >= 8, m['hits'])
            for want, got in m['doors'].values():
                self.assertEqual(got, STUDIO.get(want, want))

    def test_an_edit_reaches_home_and_the_save_bar(self):
        for _, m in self.each():
            self.assertTrue(m['bar'])
            self.assertTrue(m['homeMoney'])

    def test_settings_open_their_dialogs(self):
        for _, m in self.each():
            self.assertEqual(m['dialogs'], {'cv-pill': 1, 'ap-pill': 1})

    def test_each_row_shows_its_part(self):
        for _, m in self.each():
            for tab, rows in m['rows'].items():
                self.assertGreater(len(rows), 1, tab)
                for r in rows:
                    self.assertEqual(r[0], 1, tab)
                    self.assertTrue(all(r[1:]), (tab, r))

    def test_a_hidden_part_is_shown_when_something_scrolls_to_it(self):
        for _, m in self.each():
            self.assertEqual(m['found'], [0, True, '1'])

    def test_nothing_lies_over_a_section(self):
        for _, m in self.each():
            self.assertEqual(m['over'], [])

    def test_a_part_has_a_picture_about_it(self):
        want = {'Bank account': 'vault', 'Bed stash': 'motel-bed', 'Reveal the map': 'map-poster',
                'Radio tracks': 'studio', 'Heist prep': 'plan', 'In the game': 'workshop'}
        for _, m in self.each():
            self.assertGreaterEqual(len(m['pics']), 2)      # the other sections aren't in this small save
            self.assertEqual(m['pics'], {k: want[k] for k in m['pics']})

    def test_every_picture_named_is_in_the_folder_and_credited(self):
        nav = (ROOT / 'ui/extras-nav.js').read_text(encoding='utf-8')
        home = (ROOT / 'ui/extras-home.js').read_text(encoding='utf-8')
        block = nav[nav.index('const PICS = {'):nav.index('const FOCUS = {')]
        named = set(re.findall(r": '([a-z-]+)'", block)) | set(re.findall(r'art/scenes/([a-z-]+)\.webp', home))
        here = {p.stem for p in (ROOT / 'ui/art/scenes').glob('*.webp')}
        self.assertEqual(named, here)
        credits = (ROOT / 'ui/art/CREDITS.md').read_text(encoding='utf-8')
        self.assertEqual([n for n in sorted(here) if f'`scenes/{n}.webp`' not in credits], [])

    def test_the_menu_shows_whole_names_and_the_licence(self):
        for _, m in self.each():
            self.assertEqual(m['settings'], {'bad': [], 'legal': True})

    def test_a_chosen_fold_keeps_its_heading_and_stays_open(self):
        for _, m in self.each():
            self.assertEqual(m['fold'], [True, True])

    def test_the_outfit_editor_has_no_list(self):
        for _, m in self.each():
            self.assertEqual(m['editor'], 0)

    def test_the_keyboard(self):
        self.assertEqual(self.M['laptop']['keys'], ['1', True, 'overview'])

    def test_phone_menu(self):
        self.assertEqual(self.M['phone']['sheet'], {'open': True, 'inert': True, 'closed': True, 'focus': 'menu'})

    def test_no_errors_and_no_sideways_scrolling(self):
        for _, m in self.each():
            self.assertEqual(m['errors'], [])
            self.assertEqual(m['wide'], [])


if __name__ == '__main__':
    unittest.main()
