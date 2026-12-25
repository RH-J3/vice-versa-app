# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The game look of the pages (ui/extras-vc.css and what ui/extras-nav.js, extras-shell.css and extras-pages.css build from
it): the fonts are ours to ship and stand in the page; a player's own colours, text size and theme still come later; the
notice behind the small Experimental switch stays in the page; only a studio picture of a car is cut out of its ground; a
sum shows its commas without changing the field; the Back button has words of its own; and the shared pieces have a value
in every language."""
import re
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
UI = HERE.parent / 'ui'
read = lambda name: (UI / name).read_text(encoding='utf-8')      # noqa: E731
FONTS = {'vc-head': 'Bebas Neue', 'vc-text': 'Figtree', 'vc-cash': 'Bungee', 'vc-head-ru': 'Oswald', 'vc-head-vi': 'Barlow'}


def rules(css):
    """Every innermost rule: (selector, declarations)."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    return [(a.strip(), b) for a, b in re.findall(r'([^{}]+)\{([^{}]*)\}', css)]


class Fonts(unittest.TestCase):
    def test_each_font_is_there_small_and_with_its_licence(self):
        ofl = read('fonts/VC-OFL.txt')
        self.assertIn('SIL OPEN FONT LICENSE Version 1.1', ofl)
        for name, face in FONTS.items():
            f = UI / 'fonts' / (name + '.woff2')
            self.assertEqual(f.read_bytes()[:4], b'wOF2', name)
            self.assertLess(f.stat().st_size, 40_000, name)          # the download goes to everybody
            self.assertIn(face, ofl)
            self.assertIn(name + '.woff2', ofl)

    def test_the_page_asks_only_for_fonts_it_ships(self):
        asked = set(re.findall(r'url\("([^"]+\.woff2)"\)', read('extras-vc.css')))
        self.assertEqual({'fonts/%s.woff2' % n for n in FONTS}, asked)

    def test_no_letters_from_another_site(self):
        for name in ('extras-vc.css', 'extras-shell.css', 'extras-pages.css'):
            self.assertNotRegex(read(name), r'url\(["\']?(https?:)?//', name)
            self.assertNotIn('@import', read(name), name)


class Order(unittest.TestCase):
    def test_a_players_own_settings_come_after_the_look(self):
        links = re.findall(r'<link rel="stylesheet(?: extras)?" href="([^"]+)">', read('index.html'))
        at = links.index
        self.assertLess(at('extras-theme.css'), at('extras-vc.css'))
        for later in ('colour-vision.css', 'appearance.css', 'themes.css', 'extras-shell.css', 'extras-pages.css'):
            self.assertLess(at('extras-vc.css'), at(later), later)

    def test_vice_studio_does_not_copy_it(self):
        self.assertIn('<link rel="stylesheet extras" href="extras-vc.css">', read('index.html'))


class Values(unittest.TestCase):
    def test_every_shared_value_that_is_used_is_set(self):
        vc = read('extras-vc.css')
        set_here = set(re.findall(r'(--v[cm]-[\w-]+)\s*:', vc + read('extras-shell.css') + read('extras-pages.css') + read('extras-theme.css')))
        for name in ('extras-vc.css', 'extras-shell.css', 'extras-pages.css'):
            used = set(re.findall(r'var\((--vc-[\w-]+)\s*[,)]', read(name)))
            self.assertEqual(set(), used - set_here, name)

    def test_nothing_moves_for_a_player_who_asked_for_less_movement(self):
        vc = read('extras-vc.css')
        less = vc[vc.index('prefers-reduced-motion: reduce'):]
        times = {t for t in re.findall(r'(--vc-t-[\w-]+)\s*:', vc) if t != '--vc-t-tap'}      # a tap only changes a colour
        for t in times:
            self.assertRegex(less, re.escape(t) + r':\s*1ms', t)

    def test_letters_the_narrow_capitals_lack_have_another_face(self):
        by = dict((s, d) for s, d in rules(read('extras-vc.css')) if ':lang(' in s)
        self.assertIn(':root:lang(ru)', by)
        self.assertIn('"VC Head VI"', by[':root:lang(vi)'])
        rest = by[':root:is(:lang(ar), :lang(ja), :lang(ko), :lang(zh))']
        self.assertIn('var(--sg-font-display)', rest)
        self.assertIn('var(--sg-font-text)', rest)

    def test_the_languages_that_bring_their_own_font_name_it(self):
        """extras-vc.css hands Arabic, Japanese, Korean and Chinese the font tokens.css names for them: without one of
        their own the two would only point at each other."""
        tokens = dict((s, d) for s, d in rules(read('tokens.css')) if s.startswith(':root:lang('))
        for lang in ('ar', 'ja', 'ko', 'zh'):
            self.assertRegex(tokens[':root:lang(%s)' % lang], r'--sg-font-display:\s*"', lang)
            self.assertRegex(tokens[':root:lang(%s)' % lang], r'--sg-font-text:\s*"', lang)


class Hooks(unittest.TestCase):
    nav = read('extras-nav.js')
    pages = read('extras-pages.css')

    def test_it_is_a_script_that_runs(self):
        try:
            r = subprocess.run(['node', '--check', str(UI / 'extras-nav.js')], capture_output=True, text=True, timeout=60)
        except FileNotFoundError:
            self.skipTest('needs Node')
        self.assertEqual(r.returncode, 0, r.stderr[:400])

    def test_the_warning_behind_the_switch_stays_in_the_page(self):
        """The notice next to an Experimental switch is a round "?" while the switch is off, never gone for a screen
        reader; switched on it is there in full."""
        bars = [(s, d) for s, d in rules(self.pages) if '.exp-top' in s.replace('-exp-top', '.exp-top') and s.rstrip().endswith('> .note')]
        self.assertTrue(bars)
        hidden = [s for s, d in bars if re.search(r'display:\s*none|visibility:\s*hidden', d) and ':not(.vm-exp)' not in s]
        self.assertEqual([], hidden)

    def test_only_a_studio_picture_of_a_car_is_cut_out(self):
        fn = self.nav[self.nav.index('const carPic'):][:500]
        self.assertIn('.is-render', fn)

    def test_a_sum_shows_its_commas_and_the_field_keeps_its_number(self):
        fn = self.nav[self.nav.index('function figures'):][:900]
        self.assertIn("'data-fig'", fn)
        self.assertNotRegex(fn, r'\.value\s*=[^=]')                     # what is typed is never rewritten
        self.assertIn('[data-fig]:not(:has(> input:focus))', self.pages)

    def test_back_is_not_the_back_of_a_body(self):
        self.assertIn("tr('Go back')", self.nav)

    def test_a_count_reads_done_first_in_every_language(self):
        line = next(x for x in self.nav.splitlines() if x.strip().startswith('completion: p =>'))
        self.assertIn('.sort(', line)


if __name__ == '__main__':
    unittest.main()
