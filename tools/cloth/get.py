# fetches the fabric scans (Poly Haven, CC0) that make.py turns into the page's fabric tiles:
#   python get.py SCANS       then   python make.py SCANS OUT
import concurrent.futures as cf, json, os, sys, urllib.request
OUT = sys.argv[1]; UA = {'User-Agent': 'room-bake/1.0'}
SCANS = '''denim_fabric_04 denim_fabric_05 cotton_jersey jersey_melange stretch_poplin rough_linen bi_stretch jogging_melange knitted_fleece hessian_380 leather_white scuba_suede
velour_velvet crepe_satin poly_wool_herringbone ribbed_corduroy'''.split()
def get(u, tries=3):
    for i in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
        except Exception as e: err = e
    raise err
def scan(i):
    d = f'{OUT}/{i}'; os.makedirs(d, exist_ok=True)
    if os.path.exists(f'{d}/ok'): return i
    j = json.loads(get('https://api.polyhaven.com/files/' + i)); info = json.loads(get('https://api.polyhaven.com/info/' + i))
    json.dump({k: info.get(k) for k in ('name', 'dimensions', 'authors')}, open(f'{d}/info.json', 'w'))
    for k, n in (('Diffuse', 'col'), ('nor_gl', 'nor')): open(f'{d}/{n}.jpg', 'wb').write(get(j[k]['2k']['jpg']['url']))
    open(f'{d}/ok', 'w').close(); return i
with cf.ThreadPoolExecutor(8) as ex:
    for i in ex.map(scan, SCANS): print(i)
