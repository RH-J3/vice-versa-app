# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The car editor's menus (ui/studio-dock.js, studio-part.js, studio-card.js, studio-photo.js, studio-menus.css): what is
read out of the names of parts and colours, which camera shows which part, that every list the menus add is marked as
theirs, and that nothing in them switches a lamp or a shadow while the page runs (that rebuilds every shader)."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / 'ui'
NEW = ['studio-dock.js', 'studio-part.js', 'studio-card.js', 'studio-photo.js', 'studio-pad.js', 'studio-rimpics.js']


def source(name):
    return (UI / name).read_text(encoding='utf-8')


def script(name):
    """A module of the menus without what it imports, for the small functions in it."""
    return "const rimPic = () => {}, partPic = rimPic, settle = rimPic, kindOf = () => '';\n" + re.sub(r'(?m)^import .*$', '', source(name))


@unittest.skipUnless(shutil.which('node'), 'needs Node')
class WhatNamesSay(unittest.TestCase):
    def ask(self, name, expr):
        r = subprocess.run(['node', '--input-type=module', '-e', script(name) + '\nconsole.log(JSON.stringify(' + expr + '));'],
                           capture_output=True, text=True, encoding='utf-8', timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        return json.loads(r.stdout)

    def test_numbers_and_scales(self):
        got = self.ask('studio-part.js', """[numIn('Lower 0.05'), numIn('Raise 0.10 (Air suspension)'), numIn('Sizing: 22'), numIn('Camber \\u22124.5°'), numIn('Race Splitter'),
          scaleOf([{label: 'Factory'}, {label: 'Raise 0.10'}, {label: 'Lower 0.05'}, {label: 'Lower 0.10'}]), scaleOf([{label: 'Race Splitter'}, {label: 'Option 2'}, {label: 'Custom Splitter'}])]""")
        self.assertEqual(got[:5], [-0.05, 0.1, 22, -4.5, None])
        self.assertEqual((got[5]['idx'], got[5]['u']), ([3, 2, 1], 'm'))      # low to high, whatever order the list has
        self.assertIsNone(got[6])                                            # names with a number in them are no scale

    def test_colours_have_a_family(self):
        got = self.ask('studio-part.js', "['#050505', '#808080', '#fafafa', '#c01818', '#ff7a10', '#ffd400', '#1f8a3c', '#1546c0', '#6a1fc0', '#ff3fa0', '#5a3a1e', 'x'].map(familyOf)")
        self.assertEqual(got, ['Black', 'Grey', 'White', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink', 'Brown', ''])

    def test_finishes_show_their_material(self):
        got = self.ask('studio-part.js', "['Carbon 1 Gloss', 'Carbon 1 Matte', 'Chrome', 'Brushed Steel', 'Painted', 'Matte', 'Large Flake Glitter Flip', 'Option 3'].map(matOf)")
        self.assertEqual(got, ['carbon', 'carbon m-dull', 'chrome', 'brushed', 'gloss', 'matte', 'shift', ''])
        css = source('studio-menus.css')
        for m in ('carbon', 'chrome', 'brushed', 'matte', 'shift', 'dull'):   # gloss is the ball as it is
            self.assertIn('.m-' + m, css)

    def test_what_a_part_does_to_the_numbers(self):
        got = self.ask('studio-part.js', "[effectsIn('Race brakes · This car: torque 535 → 575 Nm, brake force 0.34 → 0.36 · $900'), effectsIn('Race brakes')]")
        self.assertEqual(got[0], [{'what': 'Torque', 'from': 535, 'to': 575, 'u': 'Nm'}, {'what': 'Brake force', 'from': 0.34, 'to': 0.36, 'u': ''}])
        self.assertEqual(got[1], [])

    def test_the_camera_goes_to_the_part(self):
        got = self.ask('studio-part.js', """[{tab: 'wheels', title: 'Rims'}, {tab: 'wheels', title: 'Rear brake calipers'}, {title: 'Spoiler'}, {title: 'Splitter'}, {title: 'Roof scoop'}, {title: 'Side skirts'},
          {cat: 'interior', title: 'Steering wheel'}, {title: 'Ride height, whole car'}, {tab: 'paint', title: 'Colour'}, {title: 'Something else'}].map(shotOf)""")
        self.assertEqual(got, ['wheel-front', 'wheel-rear', 'part-rear', 'part-front', 'part-roof', 'part-sill', 'inside', 'side', '', ''])
        known = re.search(r'\^part-\(([a-z|]+)\)\$', source('studio-next.js')).group(1).split('|')
        self.assertLessEqual({x[5:] for x in got if x.startswith('part-')}, set(known))      # views the showroom has

    def test_the_maker_stands_over_the_name(self):
        got = self.ask('studio-card.js', """(all => [split("'90 Annis Elegy", all, 'Sports Cars'), split('Piccia Furia', all, 'Supercars'), split('Sea Shark', all, 'Watercraft'), split('Faggio', all, 'Bikes')])
          ({a: {name: "'90 Annis Elegy"}, b: {name: 'Annis Euros'}, c: {name: 'Piccia Furia'}, d: {name: 'Sea Shark'}})""")
        self.assertEqual([(x['maker'], x['name'], x['year']) for x in got], [('Annis', 'Elegy', "'90"), ('Piccia', 'Furia', ''), ('', 'Sea Shark', ''), ('', 'Faggio', '')])


    def test_a_controller_presses_the_same_keys(self):
        got = self.ask('studio-pad.js', """(() => { const b = (...on) => ({buttons: Array.from({length: 16}, (_, i) => ({pressed: on.includes(i)})), axes: [0, 0, 0, 0]});
          return [[...held(b(13))], [...held(b(0, 4))], [...held({...b(), axes: [0.9, 0.2]})], [...held({...b(), axes: [0.3, -0.3]})], stick(0.1), stick(1), stick(-1)]; })()""")
        self.assertEqual(got, [['ArrowDown'], ['A', 'q'], ['ArrowRight'], [], 0, 1, -1])
        pad = source('studio-pad.js')
        self.assertIn("addEventListener('gamepadconnected', start)", pad)     # nothing runs while there is none
        self.assertNotRegex(re.sub(r'(?m)//.*$', '', pad), r'save|fetch\(')                             # and it never saves


class HowTheyAreBuilt(unittest.TestCase):
    def test_nothing_switches_a_lamp_or_a_shadow(self):
        for name in NEW[:5]:
            js = source(name)
            self.assertNotRegex(js, r'castShadow|receiveShadow|PointLight|SpotLight|RectAreaLight|DirectionalLight', name)
        photo = re.search(r'function traceKeep\(\).*?\n}\n', source('studio-next.js') + '\n', re.S)
        self.assertIsNotNone(photo)                                          # what the film render adds to the car goes again
        js = source('studio-next.js')
        self.assertLess(js.index('traceKeep();'), js.index('await pt.setScene(scene, camera);'))
        self.assertIn('traceDrop();\n  photoPrep(false);', js)

    def test_rows_of_the_menus_are_marked(self):
        dock, edit = source('studio-dock.js'), source('studio-edit.js')
        self.assertIn('vv-own', dock)
        self.assertIn('.vv-own', edit)
        self.assertIn('data-vv', dock + edit)

    def test_one_switch_and_one_way_back(self):
        html = source('studio-next.html')
        ids = re.findall(r' id="([^"]+)"', html)
        self.assertEqual(len(ids), len(set(ids)))
        for one in ('vd-exp', 'sn-leave', 'sn-save', 'sn-undo', 'sn-redo', 'vc-photo', 'vc-ph-back', 'sn-sc-photo'):
            self.assertEqual(ids.count(one), 1, one)
        self.assertNotRegex(html, r' style="')                               # the page's rules allow no styles in the markup

    def test_a_picture_of_a_part_comes_from_its_own_files(self):
        app = source('app.js')
        i = app.index('globalThis.SGExtrasPartFiles = {')
        self.assertIn('EXTRAS', app[i - 400:i])
        self.assertIn('m.checkGlb(b', app[i:i + 1200])                       # never an unchecked file
        self.assertIn('SGExtrasPartFiles', source('extras-studio.js'))

    def test_a_list_shows_at_once(self):
        edit, css = source('studio-edit.js'), source('studio-menus.css')
        self.assertIn(r"a.className.replace(/\bis-entering\b/, '')", edit)      # no fade each time the list is drawn again
        self.assertIn('animation:none!important', edit[edit.index('.vv-wrap{'):edit.index('label:has(')])
        frame = re.search(r'\.vd-body > iframe \{[^}]*\}', css).group(0)
        self.assertNotIn('transition', frame)

    def test_phones_get_a_sheet_and_their_own_sizes(self):
        css = source('studio-menus.css')
        phone = css[css.index('@media (max-width: 760px)'):]
        self.assertIn('--sheet:', phone)
        self.assertIn('env(safe-area-inset-bottom)', phone)
        self.assertIn('prefers-reduced-motion', css)
        self.assertIn('html:not([data-car-editor]) .sn-leave > svg', css)    # Vice Studio on its own keeps its own arrow


if __name__ == '__main__':
    unittest.main()
