# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Whose name stands where (ui/i18n.js brand): this copy is Vice Versa, and what belongs to Save Garage (its maker, its Discord,
its tips, its 3D models, its backup service) keeps its name, in every language."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

UI = Path(__file__).resolve().parent.parent / 'ui'
SCRIPT = r"""
const fs = require('fs'), ui = process.argv[1], js = fs.readFileSync(ui + '/i18n.js', 'utf8');
const code = js.slice(js.indexOf('  const VV_KEEP ='), js.indexOf('  const FIELDS ='));
const {brand, VV_PARTS, VV_THEIRS} = new Function(code + '\nreturn {brand, VV_PARTS, VV_THEIRS};')();
const langs = fs.readdirSync(ui + '/i18n').filter(f => /^[a-zA-Z-]+\.json$/.test(f) && !/^langs/.test(f)), out = {parts: VV_PARTS, langs: {}};
const inside = {closest: sel => (sel === VV_PARTS ? {} : null)};
out.inside = brand('Save Garage is great.', inside); out.outside = brand('Save Garage is great.', {closest: () => null});
for (const f of langs) { const d = JSON.parse(fs.readFileSync(ui + '/i18n/' + f, 'utf8')); if (typeof d !== 'object' || Array.isArray(d)) continue;
  out.langs[f.slice(0, -5)] = Object.keys(d).filter(k => k.includes('Save Garage') && typeof d[k] === 'string').map(k => [k, brand(k, null), brand(d[k], null, k), VV_THEIRS.test(k)]); }
console.log(JSON.stringify(out));
"""


@pytest.fixture(scope='module')
def names():
    if not shutil.which('node'):
        pytest.skip('needs node')
    r = subprocess.run(['node', '-e', SCRIPT, str(UI)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_the_app_goes_by_its_own_name(names):
    assert names['outside'] == 'Vice Versa is great.' and names['inside'] == 'Save Garage is great.'
    for part in ('.credits', '#support', '.support-card', '.dc-head', '.dc-body', '[data-vv-keep]'):
        assert part in names['parts']
    assert {'de', 'fr', 'ar', 'ja', 'zh-CN'} <= set(names['langs'])
    changed = [k for k, en, _, _ in names['langs']['de'] if 'Vice Versa' in en]
    assert len(changed) > 800, 'the pages name the app you are using'


def test_what_is_save_garages_stays_save_garages(names):
    theirs = ('Save Garage is made and run by HGM, with the contributors who open pull requests.', 'Join the Save Garage Discord', 'Support Save Garage',
              'Save Garage is free and made by a very small team. If it helps you, a tip or VIP keeps it going.', 'Save Garage’s backup service is working on it')
    de = {k: (en, x) for k, en, x, _ in names['langs']['de']}
    for t in theirs:
        assert de[t][0] == t and 'Vice Versa' not in de[t][1], t
    bad = re.compile(r'Vice Versa(?:’s|\'s)? (?:is made and run|Discord|staff|community|pool|backup service|website)|HGM[^.]*Vice Versa|Vice Versa[^.]*\bHGM\b|(?:tip|donat)\w*[^.]*Vice Versa')
    for lang, rows in names['langs'].items():
        for k, en, x, keeps in rows:
            assert not bad.search(en), en
            if keeps:         # the English words decide: kept in every language
                assert en == k and ('Vice Versa' not in x or 'Vice Versa' in k), (lang, k)


def test_nobody_is_sent_to_another_apps_download_for_this_one():
    js = (UI / 'app.js').read_text('utf-8')
    safe = js[js.index("['safe-download', "):][:1400]
    assert 'savegarage.dev' not in safe and 'https://github.com/RH-J3/vice-versa-app/releases/tag/vice-versa-latest' in safe
    head = js[js.index('<h1 id="dc-h">Join the Save Garage Discord</h1>'):][:600]
    assert 'data-vv-keep>It’s for official Save Garage: please don’t ask there about Vice Versa.<' in head


def test_the_small_person_cards_show_a_face_and_a_name():
    css, js = (UI / 'extras-pages.css').read_text('utf-8'), (UI / 'app.js').read_text('utf-8')
    assert ':is(.wd-who-sub, .ns-who-now, .ns-who-pick, .ns-who-wait) { position: absolute; width: 1px; height: 1px;' in css, 'what is picked is for screen readers there'
    assert '.ns-who-card.has-edits::after' in css and "${wait ? ' has-edits' : ''}" in js, 'a dot says that something is not saved yet'


def test_the_last_lines_of_a_page_can_be_read_and_lead_to_this_copys_source():
    html, css = (UI / 'index.html').read_text('utf-8'), (UI / 'extras-shell.css').read_text('utf-8')
    foot = html[html.index('<footer class="foot">'):html.index('</footer>')]
    assert '<a href="https://github.com/RH-J3/vice-versa-app" target="_blank" rel="noopener">Vice Versa source</a>' in foot, 'the source of the copy that is used'
    assert '.shell-main > .foot { box-sizing: border-box; padding-bottom: calc(var(--vm-bar) + ' in css, 'the fixed bar lies under them, not over them'
