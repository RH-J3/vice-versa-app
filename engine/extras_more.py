"""EXTRAS (Vice Versa only): Vice Studio's "More models" shelf: fetch a listed 3D file once and keep it on this computer.

The lists (ui/extras-more/*.json, made by extras-tools/gen_more_models.py) name files on two public fan sites built
from GTA VI's files: LeonidaPedia (leonidapedia.wiki) and GTA VI Explorer (six.mics.dev). Neither sends the header that
lets another page read its files, so the page can't fetch them itself: it asks this engine, which downloads the file
(only from those two sites, only model and picture paths), keeps it under Downloads/Vice Versa models/more, and hands it
over from there next time. Nothing about the player or their save is sent: only the file's path is asked for.

skin: the skin of someone whose face no 3D file has (ui/wardrobe/viewer-face.js). It is one picture inside LeonidaPedia's collection of
them, which is one large file: only the bytes of that picture are asked for (extras_skins.py says where they are), never all of it.

GET /api/extras/more/file?src=lp|six|skin&p=<path>    (loopback only)"""
import os
import re
import threading
import urllib.error
import urllib.request
import zlib
from pathlib import Path

import extras_skins

SOURCES = {
    'lp': 'https://leonidapedia.wiki/media/',          # LeonidaPedia: models/<kind>/<key>.glb, renders/<kind>/<key>/model.thumb.webp
    'six': 'https://six.mics.dev/explorer/',           # GTA VI Explorer: assets/glb/<name>.glb, assets/thumbs_hq/<name>.webp
    'skin': extras_skins.PACK,                         # LeonidaPedia's collection of the people's pictures: <name>.png
}
PATHS = {
    'lp': re.compile(r'(models|renders)/[a-z0-9_]+(/[a-z0-9_.@-]+){1,3}\.(glb|webp)'),
    'six': re.compile(r'assets/(glb|thumbs_hq)/[a-z0-9_]+\.(glb|webp)'),
    'skin': re.compile(r'(?:%s)\.png' % '|'.join(extras_skins.AT)),
}
MAX_BYTES = 96 << 20            # far above the largest listed file (a ped look is under 10 MB)
TIMEOUT = 60
LOCK = threading.Lock()
TYPES = {'.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png'}


class MoreError(Exception):
    pass


def folder():
    """Next to the HQ car files' zip (extras_models.folder()), in a folder of its own."""
    import extras_models
    return extras_models.folder() / 'more'


def check(src, path):
    if src not in SOURCES:
        raise MoreError('bad_source')
    path = (path or '').strip()
    if '..' in path or path.startswith('/') or not PATHS[src].fullmatch(path):
        raise MoreError('bad_path')
    return path


def _opener(proxy=''):
    import curlshim
    import extras_models
    url = SOURCES['lp']
    chosen, _mode = extras_models.system_proxy(url, proxy)
    handlers = [urllib.request.HTTPSHandler(context=curlshim.tls_context())]
    handlers.append(urllib.request.ProxyHandler({'https': chosen, 'http': chosen} if chosen else {}))
    return urllib.request.build_opener(*handlers)


def get(src, path, proxy='', opener=None):
    """(bytes, content type) of one listed file: from the folder when it was fetched before, else from its site."""
    path = check(src, path)
    local = folder() / src / path
    if local.is_file():
        return local.read_bytes(), TYPES[local.suffix]
    first, size, crc = extras_skins.AT[path[:-4]] if src == 'skin' else (0, 0, 0)
    req = urllib.request.Request(SOURCES[src] + ('' if size else path), headers={'User-Agent': 'ViceVersa (Vice Studio more models)'})
    if size:
        req.add_header('Range', 'bytes=%d-%d' % (first, first + size - 1))
    most = size or MAX_BYTES
    try:
        with (opener or _opener(proxy)).open(req, timeout=TIMEOUT) as r:
            n = int(r.headers.get('Content-Length') or 0)
            if n > most or (size and r.status != 206):            # (a site that doesn't know ranges would send all of it)
                raise MoreError('too_large')
            data = r.read(most + 1)
    except urllib.error.HTTPError as e:
        raise MoreError('not_found' if e.code == 404 else 'http_%d' % e.code) from None
    except (urllib.error.URLError, OSError, ValueError) as e:
        raise MoreError('offline') from e
    if len(data) > most:
        raise MoreError('too_large')
    if path.endswith('.glb') and data[:4] != b'glTF':
        raise MoreError('not_a_model')
    if path.endswith('.webp') and (data[:4] != b'RIFF' or data[8:12] != b'WEBP'):
        raise MoreError('not_a_picture')
    if size and (len(data) != size or zlib.crc32(data) != crc):       # another collection than the one the list was made from
        raise MoreError('not_that_picture')
    with LOCK:
        local.parent.mkdir(parents=True, exist_ok=True)
        tmp = local.with_name(local.name + '.part')
        tmp.write_bytes(data)
        os.replace(tmp, local)
    return data, TYPES[local.suffix]


def kept():
    """How much the folder holds (for the shelf's note)."""
    base, n, size = folder(), 0, 0
    if base.is_dir():
        for p in base.rglob('*'):
            if p.is_file() and p.suffix in TYPES:
                n += 1
                size += p.stat().st_size
    return {'folder': str(base), 'files': n, 'bytes': size}
