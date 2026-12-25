# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Where the pictures of the skins are that the 3D view puts on the faces no 3D file has: engine/extras_skins.py, for
engine/extras_more.py and ui/wardrobe/viewer-face.js.

    python3 extras-tools/gen_faceskins.py [--check]

Which skins: every one that people_faces.json names (made: ... skin). They are in LeonidaPedia's collection of the people's
pictures (its Downloads page), one zip of 1.9 GB that holds each picture as it is, not packed any further. So a single one can
be asked for by its bytes, and nothing else of the zip is read, here or in the app: this tool reads its table of contents and the
few bytes before each picture (where it begins), and writes down where it is, how long it is and its checksum, which the zip has too.
When the collection gets a new address, put it into PACK and run this again. --check: compare with the file that is there.
"""
import argparse
import json
import struct
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'engine' / 'extras_skins.py'
PACK = 'https://leonidapedia.wiki/media/downloads/images/textures-peds-58e41116fc.zip'
HEAD = '''# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Where %d skins of the game's people are in LeonidaPedia's public collection of the game's pictures, for extras_more.py: the 3D view
puts them on the faces that no 3D file has (ui/wardrobe/viewer-face.js). The collection is one file of 1.9 GB with every picture in it as it
is, so the app asks for the bytes of the one it needs, and keeps it. Made by extras-tools/gen_faceskins.py. Don't edit it by hand.

AT: the name of the picture -> (where it begins, how long it is, its checksum)."""
PACK = %r
AT = {
%s}
'''


def ask(first, last):
    r = urllib.request.Request(PACK, headers={'Range': 'bytes=%d-%d' % (first, last), 'User-Agent': 'ViceVersa (tables)'})
    with urllib.request.urlopen(r, timeout=60) as f:
        if f.status != 206:
            sys.exit('the site sends the whole file and not a part of it')
        return f.read(), int(f.headers['Content-Range'].rsplit('/', 1)[1])


def contents():
    """{name of the picture: (where its entry begins, how long it is, its checksum)} of those that are stored as they are"""
    _, size = ask(0, 0)
    tail, _ = ask(size - 65558, size - 1)
    end = tail.rfind(b'PK\x05\x06')
    count, length, at = struct.unpack('<HII', tail[end + 10:end + 20])
    d, _ = ask(at, at + length - 1)
    out, o = {}, 0
    while d[o:o + 4] == b'PK\x01\x02':
        how, crc, packed, full, n, x, c = struct.unpack('<H4xIIIHHH', d[o + 10:o + 34])
        entry, name = struct.unpack('<I', d[o + 42:o + 46])[0], d[o + 46:o + 46 + n].decode('utf-8', 'replace')
        if name.endswith('_m0.png') and not how and packed == full:
            out[name.rsplit('/', 1)[-1][:-7].lower()] = (entry, full, crc)
        o += 46 + n + x + c
    if len(out) * 2 < count:
        sys.exit('only %d of %d pictures could be read' % (len(out), count))
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    made = json.loads((HERE / 'people_faces.json').read_text(encoding='utf-8'))['made']
    want, have, rows = sorted({x['skin'] for who in made.values() for x in who.values() if x.get('skin')}), contents(), []
    for h in want:
        if h not in have:
            sys.exit('%s is not in the collection' % h)
        entry, size, crc = have[h]
        b, _ = ask(entry, entry + 29)
        n, x = struct.unpack('<HH', b[26:30])
        rows.append('    %r: (%d, %d, %d),\n' % (h, entry + 30 + n + x, size, crc))
    text = HEAD % (len(want), PACK, ''.join(rows))
    if a.check:
        sys.exit(0 if OUT.read_text(encoding='utf-8') == text else 'extras_skins.py is not what this tool makes')
    OUT.write_text(text, encoding='utf-8')
    print(len(want), 'skins,', sum(have[h][1] for h in want) >> 20, 'MB in all')


if __name__ == '__main__':
    main()
