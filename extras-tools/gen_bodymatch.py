# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Which skin of the body goes with which face: engine/bodymatchdata.py, for engine/bodymatch.py. Made from public tables of
the game's data:

    python3 extras-tools/gen_bodymatch.py --kits ped_kits.tsv --heads headnames.tsv --street street_parts.json
        --necks necks.json [--pack textures-peds.zip] [--check]

--kits     gta6-runtime-hashes, data/item_links/ped_kits.tsv: every piece a person can have, its place and how many have it
--heads    one 'joaat<tab>name' line for every head shape the game names (gta6-hash-database)
--street   six.mics.dev (GTA VI Explorer): the pieces of look 1 of every street person
--necks    {the picture of a head's skin: [r, g, b]}: the colour of its neck. The ones that aren't in it are read out of --pack
           and written to it
--pack     LeonidaPedia's pack of the people's pictures (its Downloads page): a file, or its address, of which only the
           pictures that are missing are read. Of a picture only the colour of the neck is kept. Seven heads of the table
           have none in there: theirs was measured in the people's 3D files that View in 3D loads
--check    compare with the file that is there instead of writing it

THE RULE
  A person is drawn as a head, an upper and a lower body, each with a skin picture of its own. There are six skins for a
  body (TONES), and the neck in every head's picture is painted in the colour of one of them, so that no seam shows. It is
  the same colour to a point or two for all the heads of a skin. The street people wear exactly that pair (the run prints
  how many do), and so do the looks that players confirmed on a console.
  Lucia's own body has the colour of one of the six, and the game files Jason's own with one of them too: a face of that
  skin keeps the player's own body (engine/bodymatch.py).
AGED SKIN
  Four of the skins have a second picture for older people. A head whose name says it is an old person's ('_o') takes it.
THE BUILD
  Every skin comes for eight to ten builds of the body (another relief on the same shape). The first of each skin here is the
  one nearest to the player's own: Lucia's is one of the game's, Jason's is his alone and has the athletic one nearest.
"""
import argparse
import collections
import concurrent.futures
import io
import json
import re
import struct
import sys
import urllib.request
import zipfile
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'engine'))
sys.path.insert(0, str(ROOT / 'tools'))
import charlooks as L  # noqa: E402
from gen_charlooksnpc import murmur64  # noqa: E402

OUT = ROOT / 'engine' / 'bodymatchdata.py'
HEAD, UPPER, LOWER = '378ad10c', '3817131d', '44925bfd'                     # the places on the body
SKIN, SHAPE = '0e56e910', '4bfd27dd'                                        # tags of a piece: which skin, which head shape
# the six skins, fairest first: the game's mark of it on a body piece, and the colour of a neck that goes with it
TONES = {'porcelain': ('e9f4717c', (194, 168, 157)), 'rose': ('bcd99747', (170, 123, 110)), 'sand': ('c68aaaa9', (169, 130, 101)),
         'olive': ('9311440f', (156, 119, 95)), 'brown': ('a15ae0a2', (102, 71, 58)), 'deep': ('727202d1', (75, 54, 45))}
# what the game's own names of head shapes say, for a head whose picture doesn't tell
NAMED = {'cau': 'rose', 'asi': 'sand', 'lat': 'olive', 'mea': 'olive', 'sas': 'olive', 'nat': 'olive', 'afr': 'brown'}
MESH = {'%016x' % murmur64('%s_%s_000_nude_cull' % (part, body)): (who, place) for who, body in (('lucia', 'fr1'), ('jason', 'mr1'))
        for part, place in (('hand', UPPER), ('feet', LOWER))}
FACE = {'cabdb7bff241a3ec': 'lucia', '512d17003df0721d': 'jason'}           # the head either body takes
NEAR = {'lucia': ('9d337dab', '4eb7fa6c'), 'jason': ('1095ff70', '3a317f79')}           # the builds nearest to the player's own
OWN = {'lucia': ('492eee75', '07d27af3'), 'jason': ('b9bab173', '25789079')}            # the player's own body (bodymatch.OWN)
ASK = {'User-Agent': 'gen_bodymatch/1'}                                       # the site wants a name
FAR = 13                                                                    # how far a neck may be off, of 255


def table(path):
    """{piece: (its place, how many have it)}"""
    out = {}
    with open(path, encoding='utf-8') as f:
        for line in f:
            c = line.rstrip('\n').split('\t')
            if len(c) > 6 and c[6].isdigit():
                out[c[0].lower()] = (c[2].lower(), int(c[6]))
    return out


def drawn(kit):
    """The piece's drawing data: its mesh, its skin picture, its build and its tags."""
    e = L.CUSTOM_CACHE.get(kit)
    if not e:
        return None
    j = json.loads(e)
    hx = lambda v: (v['$data'] if isinstance(v, dict) else v)[2:]           # noqa: E731
    v = j['$0xebacf18c'][0]['$0xe7cb9e1b']
    return {'mesh': hx(v['$0x41acf8eb']), 'skin': hx(v['$0xead733fc']), 'build': hx(v['$0xd689b17f'])[:8],
            'tags': {t['$key'][2:]: hx(t['$0x063fa3f2']) for t in j['$0x12f85293']}}


class Pack:
    """The pictures of the pack, one at a time: out of the file, or by ranges of its address."""

    def __init__(self, where):
        self.where, self.names = where, {}
        if where.startswith('https://'):
            with urllib.request.urlopen(urllib.request.Request(where, method='HEAD', headers=ASK), timeout=60) as x:
                self.size = int(x.headers['Content-Length'])
            for name, row in self._list().items():
                self._add(name, row)
        else:
            self.zip = zipfile.ZipFile(where)
            for name in self.zip.namelist():
                self._add(name, name)

    def _add(self, name, row):
        m = re.search(r'([0-9a-f]{16})_m\d\.png$', name)
        if m:
            self.names.setdefault(m[1], row)

    def _part(self, a, z):
        r = urllib.request.Request(self.where, headers={**ASK, 'Range': 'bytes=%d-%d' % (a, z)})
        with urllib.request.urlopen(r, timeout=60) as x:
            if x.status != 206:
                raise SystemExit('the pack is not given in parts')
            return x.read()

    def _list(self):
        """{name: (where it starts, its length in the pack, how it is packed)} from the list at the end of the pack."""
        tail = self._part(self.size - 65558, self.size - 1)
        n, length, at = struct.unpack('<HII', tail[(i := tail.rfind(b'PK\x05\x06')) + 10:i + 20])
        if 0xffffffff in (at, length) or n == 0xffff:
            i = tail.rfind(b'PK\x06\x07')
            far = struct.unpack('<Q', tail[i + 8:i + 16])[0]
            length, at = struct.unpack('<QQ', self._part(far, far + 55)[40:56])
        d, o, out = self._part(at, at + length - 1), 0, {}
        while d[o:o + 4] == b'PK\x01\x02':
            how, small, big, nl, xl, cl = struct.unpack('<H8xIIHHH', d[o + 10:o + 34])
            start, name = struct.unpack('<I', d[o + 42:o + 46])[0], d[o + 46:o + 46 + nl].decode('utf-8', 'replace')
            x, p = d[o + 46 + nl:o + 46 + nl + xl], 0
            while p + 4 <= len(x):
                i, q = struct.unpack('<HH', x[p:p + 4])
                if i == 1:                                                  # the long numbers, in this order, where they are needed
                    more = iter(struct.unpack('<%dQ' % (q // 8), x[p + 4:p + 4 + q // 8 * 8]))
                    big = next(more) if big == 0xffffffff else big
                    small = next(more) if small == 0xffffffff else small
                    start = next(more) if start == 0xffffffff else start
                p += 4 + q
            out[name] = (start, small, how)
            o += 46 + nl + xl + cl
        return out

    def read(self, skin):
        if not self.where.startswith('https://'):
            return self.zip.read(self.names[skin])
        start, small, how = self.names[skin]
        nl, xl = struct.unpack('<HH', self._part(start, start + 29)[26:30])
        d = self._part(start + 30 + nl + xl, start + 30 + nl + xl + small - 1)
        return zlib.decompress(d, -15) if how == 8 else d


def neck(png):
    """The colour of the neck in a head's skin picture: the middle of its lower edge."""
    from PIL import Image
    im = Image.open(io.BytesIO(png)).convert('RGB')
    w, h = im.size
    im = im.crop((int(w * .4), int(h * .88), int(w * .6), int(h * .98)))
    return [sorted(b)[len(b) // 2] for b in (c.tobytes() for c in im.split())]


def necks(path, want, pack):
    """--necks, with what `want` needs and it hasn't, read out of the pack."""
    path = Path(path)
    have = json.loads(path.read_text('utf-8')) if path.is_file() else {}
    miss = sorted(set(want) - set(have))
    if miss and pack:
        pack = Pack(pack)
        with concurrent.futures.ThreadPoolExecutor(4) as ex:
            got = ex.map(lambda s: (s, neck(pack.read(s))) if s in pack.names else (s, None), miss)
            have.update((s, c) for s, c in got if c)
        path.write_text(json.dumps(dict(sorted(have.items())), separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    return have


def off(a, b):
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** .5


def make(a):
    kits = table(a.kits)
    with open(a.heads, encoding='utf-8') as f:
        names = dict(line.rstrip('\n').split('\t')[:2] for line in f if '\t' in line)
    by_mark = {mark: tone for tone, (mark, _) in TONES.items()}
    # the body's pieces of the six skins, and every head: those of the players' own two bodies, and whose else is on the lists
    body, heads = {}, {}
    listed = {(w, k) for w in L.WHO for (who, pid), p in (*L.PRESETS.items(), *L.library().items()) if who == w and pid != 'own'
              for k, _ in p.get('face') or [] if (L.ROLES.get(k) or L.LK.role(k)) == 'head' and k not in L.C.OWN[w]}
    for kit, (place, n) in kits.items():
        if place not in (HEAD, UPPER, LOWER):
            continue
        d = drawn(kit)
        if not d:
            continue
        if place == HEAD:
            for who in {FACE.get(d['mesh'])} - {None} | {w for w, k in listed if k == kit}:
                if kit not in L.C.OWN[who]:
                    m = re.search(r'_[a-z]{2}1_([a-z]{3})_\d+_([a-z])', names.get(d['tags'].get(SHAPE, ''), ''))
                    heads[who, kit] = (d['skin'], *(m.groups() if m else ('', '')))
        elif d['mesh'] in MESH and d['tags'].get(SKIN) in by_mark:
            who, at = MESH[d['mesh']]
            body[kit] = (who, at, by_mark[d['tags'][SKIN]], d['skin'], d['build'], n)
    # what the street people have together: a head and its body, and which build of the lower body goes with one of the upper
    street, both = collections.defaultdict(collections.Counter), collections.Counter()
    for rows in json.loads(Path(a.street).read_text('utf-8'))['p'].values():
        worn = [r[1] for r in rows]
        up, low = ([k for k in worn if k in body and body[k][1] == at] for at in (UPPER, LOWER))
        if len(up) == len(low) == 1:
            both[body[up[0]][4], body[low[0]][4]] += 1
            for k in worn:
                if kits.get(k, ('',))[0] == HEAD:
                    street[k][up[0], low[0]] += 1
    lower_of = {}
    for (u, w), _ in both.most_common():
        lower_of.setdefault(u, w)
    # every head's skin: the colour of its neck; else what the street people with it have; else its name
    colour = necks(a.necks, {s for s, _, _ in heads.values()}, a.pack)
    tone, how, fits = {}, collections.Counter(), collections.Counter()
    for (who, kit), (skin, code, _) in heads.items():
        near = min((off(colour[skin], c), t) for t, (_, c) in TONES.items()) if skin in colour else (999, '')
        worn = collections.Counter()
        for (up, _), n in street[kit].items():
            worn[body[up][2]] += n
        if near[0] <= FAR:
            tone[who, kit], by = near[1], 'neck'
            fits.update({t == near[1]: n for t, n in worn.items()})
        elif worn:
            tone[who, kit], by = worn.most_common(1)[0][0], 'street'
        elif code in NAMED:
            tone[who, kit], by = NAMED[code], 'name'
        else:
            by = 'left out'
        how[by] += 1
    print('heads:', dict(how), '| street people whose body has the skin of the neck:', fits[True], 'of', sum(fits.values()), file=sys.stderr)
    # the picture for older people of a skin: the one that heads named so wear more than others
    old = collections.defaultdict(collections.Counter)
    for (who, kit), (_, _, age) in heads.items():
        for pair, n in street[kit].items():
            for k in pair:
                old[body[k][3]][age == 'o'] += n
    aged = {s for s, c in old.items() if c[True] > c[False]}
    rows, code = {}, {}
    for who in L.WHO:
        count, ups, lows = collections.Counter(), {}, {}
        for kit, (w, at, t, s, b, n) in sorted(body.items(), key=lambda x: (x[1][5], x[0])):       # the one most people have last
            if w == who and kit not in OWN[who]:
                (ups if at == UPPER else lows)[t, s in aged, b] = kit
                count[b] += n if at == UPPER else 0
        order = [*NEAR[who], *(b for b, _ in count.most_common() if b not in NEAR[who])]
        rows[who] = [(t, int(o), order.index(b), ups[t, o, b], lows[t, o, lower_of[b]]) for t in TONES for o in (False, True) for b in order
                     if (t, o, b) in ups and (t, o, lower_of.get(b)) in lows]
        code[who] = collections.defaultdict(list)
        for (w, kit), t in sorted(tone.items()):
            if w == who:
                code[who][t, int(heads[w, kit][2] == 'o' and any(r[0] == t and r[1] for r in rows[who]))].append(kit)
    return rows, code


HEADER = '''# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Which skin of the body goes with which face, for bodymatch.py. Made by extras-tools/gen_bodymatch.py from public tables of the
game's data (it says which, and how). Don't edit it by hand."""
# fairest first
TONES = %s
# who -> ((tone, for older people, build, upper body, lower body), ...): the first of a tone is the build nearest to the player's own
BODIES = {
%s}
# who -> {(tone, for older people): the heads with that skin}
HEADS = {
%s}
'''


def text(rows, code):
    bodies = ''.join('    %r: (\n%s    ),\n' % (who, ''.join('        %r,\n' % (r,) for r in rows[who])) for who in rows)
    out = []
    for who in code:
        out.append('    %r: {\n' % who)
        for key in sorted(code[who], key=lambda x: (list(TONES).index(x[0]), x[1])):
            kits = code[who][key]
            lines = [' '.join(kits[i:i + 12]) for i in range(0, len(kits), 12)]
            out.append('        %r: (\n%s        ),\n' % (key, ''.join("            '%s%s'\n" % (x, ' ' if x is not lines[-1] else '') for x in lines)))
        out.append('    },\n')
    return HEADER % (tuple(TONES), bodies, ''.join(out))


def main():
    p = argparse.ArgumentParser()
    for k in ('kits', 'heads', 'street', 'necks'):
        p.add_argument('--' + k, required=True)
    p.add_argument('--pack', default='')
    p.add_argument('--check', action='store_true')
    a = p.parse_args()
    got = text(*make(a))
    if a.check:
        sys.exit(0 if OUT.read_text('utf-8') == got else 'engine/bodymatchdata.py is not what the tables give')
    OUT.write_text(got, encoding='utf-8', newline='\n')
    print('engine/bodymatchdata.py: %d bytes' % len(got.encode()), file=sys.stderr)


if __name__ == '__main__':
    main()
