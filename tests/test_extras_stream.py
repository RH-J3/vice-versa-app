"""EXTRAS: stream the high-quality car files from Save Garage's site (extras_stream.py)."""
import io
import json
import os
import sys
import urllib.error

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'engine'))
import extras_stream  # noqa: E402

GLB = b'glTF' + b'\x02\x00\x00\x00' + b'\x00' * 64
INDEX = json.dumps({'cars': {'8777ee43': 'akane'}, 'files': ['akane.glb', 'akane.opts.json']}).encode()


class Site:
    """A fake opener: answers from a dict, counts asks."""
    def __init__(self, files):
        self.files, self.asked = files, []

    def open(self, req, timeout=0):
        name = req.full_url.rsplit('/', 1)[1]
        self.asked.append(name)
        if name not in self.files:
            raise urllib.error.HTTPError(req.full_url, 404, 'nf', {}, None)
        body = self.files[name]
        r = io.BytesIO(body)
        r.headers = {'Content-Length': str(len(body))}
        return _Ctx(r)


class _Ctx:
    def __init__(self, r):
        self.r = r

    def __enter__(self):
        return self.r

    def __exit__(self, *a):
        return False


@pytest.fixture(autouse=True)
def fresh(tmp_path, monkeypatch):
    monkeypatch.setattr(extras_stream, 'old_folder', lambda: tmp_path / 'stream')
    monkeypatch.setattr(extras_stream, '_TIDY', [False])
    extras_stream.clear()


def test_fetch_once_then_from_memory_nothing_on_disk(tmp_path):
    site = Site({'index.json': INDEX, 'akane.glb': GLB})
    data, ctype = extras_stream.get('akane.glb', opener=site)
    assert data == GLB and ctype == 'model/gltf-binary'
    extras_stream.get('akane.glb', opener=site)
    extras_stream.get('index.json', opener=site)
    assert site.asked.count('akane.glb') == 1 and site.asked.count('index.json') == 1
    assert list(tmp_path.rglob('*')) == []                  # nothing written anywhere
    assert extras_stream.kept()['files'] == 1


def test_memory_cap_drops_oldest(monkeypatch):
    big = GLB + b'\x00' * 1000
    idx = json.dumps({'files': ['a.glb', 'b.glb', 'c.glb']}).encode()
    site = Site({'index.json': idx, 'a.glb': big, 'b.glb': big, 'c.glb': big})
    monkeypatch.setattr(extras_stream, 'MEM_MAX', 2 * len(big) + 10)
    extras_stream.get('a.glb', opener=site)
    extras_stream.get('b.glb', opener=site)
    extras_stream.get('a.glb', opener=site)                 # a used again: b is now the oldest
    extras_stream.get('c.glb', opener=site)
    assert set(extras_stream._MEM) == {'a.glb', 'c.glb'}
    extras_stream.get('b.glb', opener=site)
    assert site.asked.count('b.glb') == 2 and site.asked.count('a.glb') == 1


def test_no_index_asks_nothing_else():
    site = Site({'akane.glb': GLB})
    with pytest.raises(extras_stream.StreamError, match='not_found'):
        extras_stream.get('akane.glb', opener=site)
    assert 'akane.glb' not in site.asked


def test_old_disk_cache_tidied(tmp_path):
    old = tmp_path / 'stream'
    old.mkdir()
    (old / 'akane.glb').write_bytes(GLB)
    (old / 'index.json').write_bytes(INDEX)
    (old / 'x.glb.part').write_bytes(b'')
    extras_stream.get('index.json', opener=Site({'index.json': INDEX}))
    assert not old.exists()


def test_old_folder_with_other_files_kept(tmp_path):
    old = tmp_path / 'stream'
    old.mkdir()
    (old / 'akane.glb').write_bytes(GLB)
    (old / 'notes.txt').write_text('mine')
    extras_stream.get('index.json', opener=Site({'index.json': INDEX}))
    assert (old / 'notes.txt').exists() and not (old / 'akane.glb').exists()


def test_unlisted_name_never_asked():
    site = Site({'index.json': INDEX})
    with pytest.raises(extras_stream.StreamError, match='not_found'):
        extras_stream.get('tyrezones.json', opener=site)
    assert 'tyrezones.json' not in site.asked


def test_bad_names():
    for n in ('../x.glb', 'a/b.glb', 'x.exe', '', '.hidden.json'):
        with pytest.raises(extras_stream.StreamError, match='bad_name'):
            extras_stream.get(n, opener=Site({}))


def test_html_error_page_is_not_kept():
    site = Site({'index.json': INDEX, 'akane.opts.json': b'<!doctype html><html>'})
    with pytest.raises(extras_stream.StreamError, match='bad_file'):
        extras_stream.get('akane.opts.json', opener=site)
    assert 'akane.opts.json' not in extras_stream._MEM


def test_switch_off(monkeypatch):
    assert extras_stream.on({}) and not extras_stream.on({'hqStream': False})
    monkeypatch.setenv('VV_HQ_STREAM', '0')
    assert not extras_stream.on({})
