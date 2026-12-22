"""Vice Versa: shop parts at the game's mounts (ui/extras-mounts.js, ui/extras-mounts.json, extras-tools/gen_mounts.py)."""
import json
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / 'ui'


def test_table_shape():
    d = json.loads((UI / 'extras-mounts.json').read_text())
    assert d['format'] == 'vice-versa-mounts/1'
    assert len(d['cars']) > 250
    for model, ms in d['cars'].items():
        for name, v in ms.items():
            assert len(v) == 7 and all(isinstance(x, (int, float)) for x in v), (model, name)
            assert abs(sum(x * x for x in v[3:]) - 1) < 0.01, (model, name)
    assert all(m in d['cars'] for m in d['hash'].values())


def test_elegy_rear_tow_mount_matches_save_garage_piece():
    # Save Garage's own '90 Elegy tow charm piece (hd/garage/0bba2261/p_53a600fc.glb) sits at (-0.444, 0.230, 2.281)
    m = json.loads((UI / 'extras-mounts.json').read_text())['cars']['elegy']['mod_towingr_attach']
    assert [round(x, 2) for x in m[:3]] == [-0.44, 0.23, 2.28]


def test_hooks():
    assert 'globalThis.SGExtrasMounts?.bones(car)' in (UI / 'viewer3d.js').read_text()
    assert 'globalThis.SGExtrasMounts?.donor(' in (UI / 'app.js').read_text()
    assert '<script defer src="extras-mounts.js"></script>' in (UI / 'index.html').read_text()
    js = (UI / 'extras-mounts.js').read_text()
    assert "fetch('extras-mounts.json')" in js and 'towing_front' in js
