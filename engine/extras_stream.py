"""EXTRAS (Vice Versa only): stream the high-quality car files from Save Garage's own site, one car at a time.

Save Garage hosts the same high-quality car files that Import 3D models brings in (index.json, <car>.glb,
<car>.opts.json, parts, rims, liveries) at https://savegarage.dev/assets3d/mm-hq/. The Car Editor Studio reads those
files as ui/mm-hq/<name>. When a name is not on this computer (nothing imported), the engine fetches that one file
from Save Garage's site and serves it. Nothing is written to disk: the files live in memory only, so opening the same
car again while Vice Versa runs is instant, and closing Vice Versa leaves nothing behind. When memory holds more than
MEM_MAX, the car used longest ago is dropped first (it is fetched again if opened again).

An imported ui/mm-hq always wins: this only answers for names that are not there, and only for names index.json lists.
Nothing about the player or the save goes with a request: only the file's name. VV_HQ_STREAM=0 (or "hqStream": false
in config.json) turns it off. VV_HQ_STREAM_MB sets the memory cap in MB.
"""
import collections
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request

BASE = os.environ.get('VV_HQ_STREAM_BASE') or 'https://savegarage.dev/assets3d/mm-hq/'
NAME = re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.@-]{0,159}')     # the pack is flat: no folders in a name
TYPES = {'.glb': 'model/gltf-binary', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png'}
MAX_BYTES = 96 << 20            # the largest car file is about 30 MB
TIMEOUT = 60
INDEX_TTL = 6 * 3600            # index.json is asked again after this, so a new pack is seen
MISS_TTL = 600                  # a name the site doesn't have is not asked again for this long


def _mem_max():
    try:
        return max(64, int(os.environ.get('VV_HQ_STREAM_MB') or 768)) << 20
    except ValueError:
        return 768 << 20


MEM_MAX = _mem_max()            # about 25-50 cars; the oldest used is dropped past this
LOCK = threading.Lock()
_BUSY = {}                      # name -> Lock: one fetch per file at a time
_MISS = {}                      # name -> when the site said it doesn't have it
_INDEX = {'at': 0.0, 'files': None, 'data': None}
_MEM = collections.OrderedDict()  # name -> bytes, least recently used first (index.json is kept in _INDEX)
_SIZE = [0]
_TIDY = [False]


class StreamError(Exception):
    pass


def on(cfg=None):
    if (os.environ.get('VV_HQ_STREAM') or '').strip() == '0':
        return False
    return (cfg or {}).get('hqStream', True) is not False


def old_folder():
    """The folder an earlier version kept streamed files in (Downloads/Vice Versa models/stream): only tidied away."""
    import extras_models
    return extras_models.folder() / 'stream'


def tidy_old():
    """Once per run: remove the old on-disk stream cache, only the pack files it wrote, then the folder if empty."""
    if _TIDY[0]:
        return
    _TIDY[0] = True
    try:
        base = old_folder()
        if not base.is_dir():
            return
        for p in base.iterdir():
            if p.is_file() and (p.suffix.lower() in TYPES or p.name.endswith('.part')) and NAME.fullmatch(p.name):
                p.unlink()
        base.rmdir()                    # fails (kept) if anything else is in there
    except Exception:
        pass


def check(name):
    name = (name or '').strip()
    if '..' in name or not NAME.fullmatch(name) or os.path.splitext(name)[1].lower() not in TYPES:
        raise StreamError('bad_name')
    return name


def _opener(proxy=''):
    import curlshim
    import extras_models
    chosen, _mode = extras_models.system_proxy(BASE, proxy)
    handlers = [urllib.request.HTTPSHandler(context=curlshim.tls_context())]
    handlers.append(urllib.request.ProxyHandler({'https': chosen, 'http': chosen} if chosen else {}))
    return urllib.request.build_opener(*handlers)


def _looks_right(name, data):
    ext = os.path.splitext(name)[1].lower()
    if ext == '.glb':
        return data[:4] == b'glTF'
    if ext == '.webp':
        return data[:4] == b'RIFF' and data[8:12] == b'WEBP'
    if ext == '.png':
        return data[:8] == b'\x89PNG\r\n\x1a\n'
    try:                                                    # .json: a file host's HTML error page is not JSON
        json.loads(data.decode('utf-8'))
        return True
    except (UnicodeDecodeError, ValueError):
        return False


def _fetch(name, proxy='', opener=None):
    req = urllib.request.Request(BASE + name, headers={'User-Agent': 'ViceVersa (Vice Studio HQ cars)'})
    try:
        with (opener or _opener(proxy)).open(req, timeout=TIMEOUT) as r:
            if int(r.headers.get('Content-Length') or 0) > MAX_BYTES:
                raise StreamError('too_large')
            data = r.read(MAX_BYTES + 1)
    except urllib.error.HTTPError as e:
        raise StreamError('not_found' if e.code == 404 else 'http_%d' % e.code) from None
    except (urllib.error.URLError, OSError, ValueError) as e:
        raise StreamError('offline') from e
    if len(data) > MAX_BYTES:
        raise StreamError('too_large')
    if not _looks_right(name, data):
        raise StreamError('bad_file')
    return data


def _index(proxy='', opener=None):
    """index.json's bytes, from memory while fresh, else from the site (the old copy if the site can't be reached)."""
    if _INDEX['data'] is not None and time.time() - _INDEX['at'] < INDEX_TTL:
        return _INDEX['data']
    with LOCK:
        busy = _BUSY.setdefault('index.json', threading.Lock())
    with busy:
        if _INDEX['data'] is not None and time.time() - _INDEX['at'] < INDEX_TTL:
            return _INDEX['data']
        try:
            data = _fetch('index.json', proxy, opener)
        except StreamError:
            if _INDEX['data'] is not None:                  # offline: the index we have still works
                return _INDEX['data']
            raise
        try:
            files = set(json.loads(data.decode('utf-8')).get('files') or ())
        except (UnicodeDecodeError, ValueError, AttributeError):
            files = None
        _INDEX.update(at=time.time(), files=files, data=data)
        return data


def _listed(name, proxy='', opener=None):
    """Whether index.json lists the name. Keeps every other ask off the site."""
    try:
        _index(proxy, opener)
    except StreamError:
        return False                    # no index: ask for nothing else
    files = _INDEX['files']
    return files is not None and name in files


def _remember(name, data):
    with LOCK:
        old = _MEM.pop(name, None)
        if old is not None:
            _SIZE[0] -= len(old)
        _MEM[name] = data
        _SIZE[0] += len(data)
        while _SIZE[0] > MEM_MAX and len(_MEM) > 1:
            _n, d = _MEM.popitem(last=False)
            _SIZE[0] -= len(d)


def _recall(name):
    with LOCK:
        data = _MEM.get(name)
        if data is not None:
            _MEM.move_to_end(name)
        return data


def get(name, proxy='', opener=None):
    """(bytes, content type) of one pack file: from memory when fetched before in this run, else from the site."""
    tidy_old()
    name = check(name)
    ctype = TYPES[os.path.splitext(name)[1].lower()]
    if name == 'index.json':
        return _index(proxy, opener), ctype
    data = _recall(name)
    if data is not None:
        return data, ctype
    if time.time() - _MISS.get(name, 0) < MISS_TTL or not _listed(name, proxy, opener):
        raise StreamError('not_found')
    with LOCK:
        busy = _BUSY.setdefault(name, threading.Lock())
    with busy:
        data = _recall(name)                                # another ask fetched it meanwhile
        if data is not None:
            return data, ctype
        try:
            data = _fetch(name, proxy, opener)
        except StreamError as e:
            if str(e) == 'not_found':
                _MISS[name] = time.time()
            raise
        _remember(name, data)
    return data, ctype


def kept():
    """What memory holds right now (nothing is on disk)."""
    with LOCK:
        return {'files': len(_MEM), 'bytes': _SIZE[0], 'max': MEM_MAX, 'base': BASE}


def clear():
    with LOCK:
        _MEM.clear()
        _SIZE[0] = 0
    _MISS.clear()
    _INDEX.update(at=0.0, files=None, data=None)
