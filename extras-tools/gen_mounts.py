"""Vice Versa: the game's mount points for car parts, read off the car bodies.

Each car body of the game carries empty nodes where the game hangs its add-on parts: mod_towingr_attach (rear tow
hook), mod_towingf_attach (front), mod_shifter_head_attach, mod_spoiler_attach, mod_aerial_attach, mod_plaque_attach,
the seat mounts and more. Save Garage's car files leave those nodes out, so a part that hangs on one is drawn only on
the cars Save Garage exported it on. This reads the nodes off the bodies that LeonidaPedia's GLB downloads carry
(leonidapedia.wiki, models/vehicle_body/<model>.glb, the game's own files of build 1.0.2.1) and writes, per car model,
each mount's place relative to the car's chassis bone: [x, y, z, qx, qy, qz, qw] in glTF metres (Save Garage's axes).

    python3 extras-tools/gen_mounts.py <folder of vehicle_body GLBs> ui/extras-mounts.json [Save Garage assets3d manifest.json]

With the manifest it also writes 'hash': Save Garage's car key -> model name, for the cars the table has.
"""
import json, math, re, struct, sys
from pathlib import Path

KEEP = re.compile(r'(attach|_mnt)$|^mod_|_attach_|^attach_')


def mat(n):
    if 'matrix' in n:
        m = n['matrix']
        return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
    x, y, z = n.get('translation', [0, 0, 0])
    qx, qy, qz, qw = n.get('rotation', [0, 0, 0, 1])
    sx, sy, sz = n.get('scale', [1, 1, 1])
    return [[(1 - 2 * (qy * qy + qz * qz)) * sx, (2 * (qx * qy - qz * qw)) * sy, (2 * (qx * qz + qy * qw)) * sz, x],
            [(2 * (qx * qy + qz * qw)) * sx, (1 - 2 * (qx * qx + qz * qz)) * sy, (2 * (qy * qz - qx * qw)) * sz, y],
            [(2 * (qx * qz - qy * qw)) * sx, (2 * (qy * qz + qx * qw)) * sy, (1 - 2 * (qx * qx + qy * qy)) * sz, z],
            [0, 0, 0, 1]]


def mul(a, b):
    return [[sum(a[r][k] * b[k][c] for k in range(4)) for c in range(4)] for r in range(4)]


def inv_rigid(m):
    rt = [[m[c][r] for c in range(3)] for r in range(3)]
    t = [-sum(rt[r][k] * m[k][3] for k in range(3)) for r in range(3)]
    return [rt[0] + [t[0]], rt[1] + [t[1]], rt[2] + [t[2]], [0, 0, 0, 1]]


def quat(m):
    tr = m[0][0] + m[1][1] + m[2][2]
    if tr > 0:
        s = math.sqrt(tr + 1) * 2
        return [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]
    if m[0][0] > m[1][1] and m[0][0] > m[2][2]:
        s = math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2
        return [s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s, (m[2][1] - m[1][2]) / s]
    if m[1][1] > m[2][2]:
        s = math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2
        return [(m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s, (m[0][2] - m[2][0]) / s]
    s = math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2
    return [(m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4, (m[1][0] - m[0][1]) / s]


def mounts(path):
    b = path.read_bytes()
    if b[:4] != b'glTF':
        return None
    n = struct.unpack('<I', b[12:16])[0]
    nodes = json.loads(b[20:20 + n]).get('nodes', [])
    parent = {c: i for i, x in enumerate(nodes) for c in x.get('children', [])}
    world = {}

    def w(i):
        if i not in world:
            world[i] = mul(w(parent[i]), mat(nodes[i])) if i in parent else mat(nodes[i])
        return world[i]
    ch = next((i for i, x in enumerate(nodes) if x.get('name') == 'chassis'), None)
    if ch is None:
        return None
    base = inv_rigid(w(ch))
    out = {}
    for i, x in enumerate(nodes):
        nm = x.get('name') or ''
        if not KEEP.search(nm) or nm in out or not re.fullmatch(r'[A-Za-z0-9_]{1,60}', nm):
            continue
        m = mul(base, w(i))
        out[nm] = [round(v, 4) for v in [m[0][3], m[1][3], m[2][3], *quat(m)]]
    return out


def main(src, dst, manifest=None):
    cars = {}
    for p in sorted(Path(src).glob('*.glb')):
        m = mounts(p)
        if m:
            cars[p.stem.lower()] = m
    doc = {'format': 'vice-versa-mounts/1',
           'about': 'Where the game hangs add-on parts on each car (mount nodes of the game\'s car bodies), relative to the '
                    'chassis bone, [x, y, z, qx, qy, qz, qw] in glTF metres. Read off LeonidaPedia\'s vehicle_body GLBs '
                    '(leonidapedia.wiki, game build 1.0.2.1) by extras-tools/gen_mounts.py.',
           'cars': cars}
    if manifest:
        vs = json.loads(Path(manifest).read_text()).get('vehicles', {})
        doc['hash'] = {h: v['model'].lower() for h, v in sorted(vs.items()) if isinstance(v.get('model'), str) and v['model'].lower() in cars}
    Path(dst).write_text(json.dumps(doc, separators=(',', ':'), sort_keys=True) + '\n')
    print(len(cars), 'cars', sum(len(v) for v in cars.values()), 'mounts')


if __name__ == '__main__':
    main(*sys.argv[1:4])
