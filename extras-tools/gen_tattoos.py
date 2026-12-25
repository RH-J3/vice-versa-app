# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Makes ui/wardrobe/tattoos.json (what the Tattoos page knows of each design) and the pictures in ui/art/tattoo.

    gen_tattoos.py list SHOPS.zip LINKS
        SHOPS.zip: LeonidaPedia's pack "Shops, prices and shop catalogs" (the game's own shop tables, build 1.0.2.1):
        the price, the part of the body the parlour's menu lists a design under, the names the game's text has.
        LINKS: the folder data/item_links of gta6-runtime-hashes (stores.tsv, stock_items.tsv): which parlour sells it.
        Which picture belongs to which design stays as it is in the file: that was worked out from how alike the shop's
        picture and the drawings are, and then looked at one by one.
    gen_tattoos.py art DRAWINGS OUT
        DRAWINGS: LeonidaPedia's pack textures-ped-decorations, unpacked (<n>_<16 hex>_m0.png). Writes one small webp for
        each picture the list names. A drawing that is all green, orange and blue is not in its real colours: green is the
        first ink, orange the second, blue the third. One ink is drawn black. (needs Pillow and numpy)

The five pictures made before this tool (OLD) are larger and stay as they are.
"""
import collections
import csv
import json
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILE = os.path.join(ROOT, 'ui', 'wardrobe', 'tattoos.json')
sys.path.insert(0, os.path.join(ROOT, 'engine'))
AREAS = ('Head & Neck', 'Torso', 'Back', 'Right Arm', 'Left Arm', 'Right Leg', 'Left Leg', 'Front Legs', 'Back Right Leg',
         'Back Left Leg', 'Back Legs')
# flags: the black design stands in for one in colour whose inks nobody has written down; bare skin, shown by name only; a
# drawing in real colours (more than a twentieth of what is painted is no grey, no black and no dark blue-green)
BLACK_FOR_COLOUR, NAME_ONLY, IN_COLOUR = 1, 2, 4
LANG = {'en': 'en', 'de': 'de', 'es-419': 'es', 'fr': 'fr', 'it': 'it', 'ja': 'ja', 'ko': 'ko', 'pl': 'pl', 'pt-BR': 'pt-BR',
        'ru': 'ru', 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW'}
OLD = ('45e03e32f8e2c8a5', '49ba99c868698ecb', 'b9706d87ccbdfb1b', 'bfe26b48c4c52eb3', 'e1a6445455d1f532')


def tidy(name):
    return ' '.join(str(name or '').replace("'", '’').split())


def make_list(shops, links, match=None):
    """The list as it ships. match: {item: [art or 0, flags]}, else what the file says now."""
    import tattoodata
    if match is None:
        with open(FILE, encoding='utf-8') as f:
            match = {i: [r[3], r[4]] for i, r in json.load(f)['items'].items()}
    with zipfile.ZipFile(shops) as z:
        rows = {}
        for line in z.read('catalog_tattoos.jsonl').decode('utf-8').splitlines():
            r = json.loads(line)
            rows[r['item'][2:].lower()] = r

    def table(name):
        with open(os.path.join(links, name), encoding='utf-8', newline='') as f:
            return [r for r in csv.DictReader(f, delimiter='\t') if 'tattoo' in r['shop_type']]
    store = {r['stock_list']: tidy(r['store']) for r in table('stores.tsv')}
    parlours, sold = sorted(set(store.values())), collections.defaultdict(set)
    for r in table('stock_items.tsv'):
        sold[r['hash'].lower()].add(store[r['stock_list']])
    items, names = {}, {}
    for i, (_who, name, *_rest) in sorted(tattoodata.TATTOOS.items()):
        r = rows[i]
        path = r['menu_paths'][0].split(' > ')
        area = AREAS.index(path[path.index('Tattoos') + 1])
        # a parlour's own designs are under "Signature" in its menu; the others are the ones every parlour's menu has
        own = sorted(sold[i]) if path[-1] == 'Signature' else []
        art, flags = match.get(i, [0, 0])
        items[i] = [area, r['price'], parlours.index(own[0]) if len(own) == 1 else -1, art or 0, flags]
        if not name and r.get('names'):
            n = {LANG[k]: tidy(v) for k, v in r['names'].items() if k in LANG and v}
            names[i] = {k: v for k, v in n.items() if k == 'en' or v != n.get('en')}
    return {'format': 'vice-versa-tattoos/1', 'areas': list(AREAS), 'parlours': parlours, 'items': items, 'names': names}


def write(doc):
    with open(FILE, 'w', encoding='utf-8', newline='\n') as f:
        f.write('{\n' + ',\n'.join(
            f'"{k}": ' + ('{\n' + ',\n'.join(f'"{i}": {json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for i, v in doc[k].items()) + '\n}'
                          if k in ('items', 'names') else json.dumps(doc[k], ensure_ascii=False)) for k in doc) + '\n}\n')


def draw(job):
    """One picture: cropped, made small with the colour carried on under the clear parts (no rim), black where it is one ink."""
    import numpy as np
    from PIL import Image
    src, out, long = job
    a = np.asarray(Image.open(src).convert('RGBA')).astype(np.float32)
    solid = a[..., 3] > (128 if (a[..., 3] > 128).sum() >= 50 else 20)
    ink = (abs(a[solid][:, 1] - 128) < 7).mean() > .8
    m = a[..., 3] > 8                               # a row or a column counts from three painted dots
    c, r = np.where(m.sum(0) >= 3)[0], np.where(m.sum(1) >= 3)[0]
    pad = int(round(max(c[-1] - c[0], r[-1] - r[0]) * .012)) + 1
    x0, y0, x1, y1 = max(0, c[0] - pad), max(0, r[0] - pad), min(m.shape[1], c[-1] + 1 + pad), min(m.shape[0], r[-1] + 1 + pad)
    a = a[y0:y1, x0:x1]
    f = min(1, long / max(a.shape[:2]))
    size = max(1, round(a.shape[1] * f)), max(1, round(a.shape[0] * f))

    def fit(x, how, size=size):
        return np.dstack([np.asarray(Image.fromarray(np.ascontiguousarray(x[..., i], np.float32)).resize(size, how)) for i in range(x.shape[2])])
    p = fit(np.dstack([a[..., :3] * a[..., 3:] / 255, a[..., 3:]]), Image.HAMMING)
    alpha = p[..., 3].clip(0, 255)
    rgb = (p[..., :3] / np.maximum(alpha[..., None] / 255, 1e-3)).clip(0, 255)
    if ink:
        rgb[:] = (20, 21, 26)
    else:
        k = (alpha > 10).astype(np.float32)
        steps = [np.dstack([rgb * k[..., None], k])]
        while max(steps[-1].shape[:2]) > 1:
            steps.append(fit(steps[-1], Image.BOX, (max(1, (steps[-1].shape[1] + 1) // 2), max(1, (steps[-1].shape[0] + 1) // 2))))
        full = steps[-1][..., :3] / np.maximum(steps[-1][..., 3:], 1e-6)
        for s in steps[-2::-1]:
            w = np.clip(s[..., 3:] * 4, 0, 1)
            full = fit(full, Image.BILINEAR, (s.shape[1], s.shape[0])) * (1 - w) + w * s[..., :3] / np.maximum(s[..., 3:], 1e-6)
        full[alpha > 10] = rgb[alpha > 10]
        rgb = full
    im = Image.fromarray(np.dstack([rgb, alpha]).clip(0, 255).round().astype(np.uint8), 'RGBA')
    big = long > 400
    im.save(out, 'WEBP', quality=64 if big else 68, alpha_quality=60 if big else 64, method=6, exact=True)


def make_art(drawings, out):
    with open(FILE, encoding='utf-8') as f:
        doc = json.load(f)
    back = AREAS.index('Back')                      # back pieces are the large ones: 512 dots, the others 384
    size = {}
    for area, _price, _shop, art, _flags in doc['items'].values():
        if art:
            size[art] = max(size.get(art, 0), 512 if area == back else 384)
    have = {f.split('_')[1]: f for f in os.listdir(drawings) if f.endswith('_m0.png')}
    os.makedirs(out, exist_ok=True)
    for art, long in sorted(size.items()):
        if art not in OLD:
            draw((os.path.join(drawings, have[art]), os.path.join(out, art + '.webp'), long))


if __name__ == '__main__':
    if len(sys.argv) == 4 and sys.argv[1] == 'list':
        write(make_list(sys.argv[2], sys.argv[3]))
    elif len(sys.argv) == 4 and sys.argv[1] == 'art':
        make_art(sys.argv[2], sys.argv[3])
    else:
        sys.exit(__doc__)
