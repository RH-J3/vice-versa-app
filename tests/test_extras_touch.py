"""EXTRAS: the person and the car that are tapped (ui/extras-touch.js, ui/studio-tap.js)."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / 'ui'
PARTS = {'bonnet_mesh': 'body Hood', 'bumper_f': 'body Front bumper', 'bumper_r': 'body Rear bumper', 'door_dside_f': 'paint Paint', 'wing_lf': 'paint Paint', 'wing': 'body Spoiler', 'rim_highend_040_hi': 'wheels Wheels',
         'tyre_track_002_hi@sidewall tyre_7015': 'wheels Tyres', 'brakedisc_std_001': 'wheels Brakes', 'brakelight_l': 'lights Lights', 'headlight_l_glass': 'lights Lights', 'windscreen': 'lights Windows', 'steeringwheel': 'interior Interior', 'art_0': 'plate Plate', 'veh_plateframe_1': 'plate Plate'}


class Tap(unittest.TestCase):
    @unittest.skipUnless(shutil.which('node'), 'needs Node')
    def test_a_part_of_the_car_opens_its_own_list(self):
        code = (UI / 'studio-tap.js').read_text('utf-8') + f"\nconsole.log(JSON.stringify(Object.fromEntries({json.dumps(list(PARTS))}.map(n => {{ const [c, , w] = placeOf([n]); return [n, c + ' ' + w]; }}))));"
        out = subprocess.run(['node', '--input-type=module'], input=code, capture_output=True, text=True, timeout=30, check=True)
        self.assertEqual(json.loads(out.stdout), PARTS)

    def test_the_page_loads_it_and_every_page_it_names_exists(self):
        html, js, app = ((UI / f).read_text('utf-8') for f in ('index.html', 'extras-touch.js', 'app.js'))
        self.assertIn('extras-touch.js', html)
        self.assertIn('extras-touch.css', html)
        tabs = set(re.findall(r"\['([a-z]+)', ", app[app.index('const SECTIONS ='):][:6000]))
        for t in set(re.findall(r"\{tab: '([a-z]+)'", js)) | set(re.findall(r"page\('([a-z]+)'", js)):
            self.assertIn(t, tabs)

    def test_no_eval_and_no_long_dashes(self):
        for f in ('extras-touch.js', 'extras-touch.css', 'studio-tap.js'):
            text = (UI / f).read_text('utf-8')
            self.assertNotRegex(text, r'\beval\(|new Function|\u2014')


if __name__ == '__main__':
    unittest.main()
