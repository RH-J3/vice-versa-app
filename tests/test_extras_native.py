# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""vvcore, the native jsonedit scanner (engine/extras_native.py, extras-tools/vvcore): the same answers and the same
errors as jsonedit's own Python code, on random valid JSON and on JSON broken on purpose; Python when the library is
missing. Also the save container's steps (xboxsave.py): SHA-256 blocks, LZ4 both ways. Builds the library with rustc into a temporary folder when engine/native has none; skipped without rustc."""
import json
import pathlib
import random
import shutil
import subprocess
import sys
import tempfile
import unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import synth  # noqa: E402,F401  (adds engine/ to sys.path)
import jsonedit as je  # noqa: E402
import xboxsave as xs  # noqa: E402
import featurelib as fl  # noqa: E402
import money  # noqa: E402
import hashlib  # noqa: E402
import struct  # noqa: E402
import extras_native as N  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[1]


def library(tmp):
    have = ROOT / 'engine' / 'native' / N.NAMES.get(sys.platform, 'libvvcore.so')
    if have.is_file():
        return have
    if not shutil.which('rustc'):
        return None
    out = pathlib.Path(tmp) / N.NAMES.get(sys.platform, 'libvvcore.so')
    subprocess.run(['rustc', '--edition', '2021', '-O', '--crate-type', 'cdylib', str(ROOT / 'extras-tools' / 'vvcore' / 'vvcore.rs'),
                    '-o', str(out)], check=True, capture_output=True)
    return out


def rand(r, d=0):
    t = r.random()
    if d > 4 or t < .45:
        return r.choice([r.randint(-10 ** 20, 10 ** 20), r.uniform(-1e6, 1e6), 1e-7, True, False, None, '', 'a"b', 'é✨',
                         'x\\y', '0x%08x' % r.getrandbits(32)])
    if t < .7:
        return [rand(r, d + 1) for _ in range(r.randint(0, 7))]
    return {r.choice(['$data', '$0x1', 'k', 'é', 'a\\"b']) + str(i): rand(r, d + 1) for i in range(r.randint(0, 6))}


def paths(d, p=()):
    out = [list(p)]
    if isinstance(d, dict):
        for k, v in d.items():
            out += paths(v, p + (json.dumps(k)[1:-1],))
    elif isinstance(d, list):
        for i, v in enumerate(d):
            out += paths(v, p + (i,))
    return out


def run(f):
    try:
        return ('ok', f())
    except Exception as e:                          # the same error type and text is part of "the same answer"
        return ('err', type(e).__name__, str(e))


class Native(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        lib = library(cls.tmp)
        if lib is None:
            raise unittest.SkipTest('no vvcore library and no rustc')
        if not N.install(lib):
            raise AssertionError('vvcore did not load')

    @classmethod
    def tearDownClass(cls):
        N.uninstall()
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def same(self, f):
        N.uninstall()
        try:
            want = run(f)
        finally:
            N.install()
        self.assertEqual(run(f), want)

    def test_same_answers_and_errors(self):
        r = random.Random(11)
        for _ in range(800):
            d = rand(r)
            t = json.dumps(d, separators=r.choice([(',', ':'), (', ', ': ')]), ensure_ascii=r.random() < .5,
                           indent=r.choice([None, None, 2])).encode()
            if r.random() < .3:                     # broken on purpose: a byte cut, changed or added
                k, c = r.randrange(len(t) + 1), bytes([r.choice(b'{}[],:"\\ 0-.e\n')])
                t = [t[:k], t[:k] + c + t[k + 1:], t[:k] + c + t[k:]][r.randrange(3)]
            for p in paths(d)[:25] + [['nope'], [0, 'x'], [99]]:
                self.same(lambda: je.find(t, p))
                self.same(lambda: je.members(t, p))
                self.same(lambda: je.put(t, p, b'1'))
            self.same(lambda: je.skip(t, 0))
            for i in {0, len(t) // 2, len(t) - 1, r.randrange(len(t) + 2)}:
                self.same(lambda: fl.value_end(t, i))
                self.same(lambda: fl.members(t, i))
                self.same(lambda: fl.elements(t, i))
            self.same(lambda: list(je._children(t, 0)))

    def test_names_hash_the_same(self):
        self.assertTrue(N.LIB.names)
        self.assertIs(fl.joaat, N.joaat)              # the copies other modules keep are changed too
        r = random.Random(3)
        for s in ['', 'currency_cash', 'é✨', '\x00a', '\ud800'] + [''.join(chr(r.randrange(1, 900)) for _ in range(r.randrange(40))) for _ in range(3000)]:
            self.same(lambda: money.joaat(s))
        self.assertEqual(money.joaat('currency_cash'), 2084597891)
        self.same(lambda: money.joaat(None))

    def test_guessed_names_are_the_same(self):
        import extras_encnames as E
        r = random.Random(5)
        core = E.CORE
        want = [money.joaat(''.join(r.choice(core) for _ in range(3))) for _ in range(40)] + \
            [money.joaat(''.join(r.choice(E.WORDS) for _ in range(k))) for k in (1, 2) for _ in range(40)] + \
            [money.joaat(s) for s in E.KNOWN] + [r.getrandbits(32) for _ in range(300)]
        fast = E.names(want)
        self.assertGreater(len(fast), 110)
        E._CACHE.clear()
        real, N.LIB.guess = N.LIB.guess, False
        try:
            self.assertEqual(E.names(want), fast)
        finally:
            N.LIB.guess = real
            E._CACHE.clear()
        self.assertEqual(E.names([]), {})

    def test_native_is_in_use(self):
        self.assertIs(je.skip, N.skip)
        big = json.dumps({'a': [{'x': i, 'y': [i] * 5} for i in range(20000)], 'b': 1}, separators=(',', ':')).encode()
        self.assertEqual(je.get(big, ['b']), b'1')
        self.assertGreater(N.LIB.vv_skip(big, len(big), 0), 0)

    def test_container_same_bytes_and_errors(self):
        self.assertTrue(N.LIB.container)
        self.assertIs(xs.lz4_compress, N.lz4_compress)
        r = random.Random(7)
        for i in range(1500):
            n = r.choice([0, 1, 5, 12, 13, 17, 64, 300, 4000])
            src = bytes(r.choice([r.randrange(256), 65, 66, 0]) for _ in range(n))
            self.same(lambda: xs.lz4_compress(src))
            self.assertEqual(xs.lz4_decompress(xs.lz4_compress(src), len(src)), src)
            blk = bytearray(xs.lz4_compress(src))
            if blk:
                blk[r.randrange(len(blk))] = r.randrange(256)
            for lim in (len(src), len(src) // 2, 10 ** 6):
                self.same(lambda: xs.lz4_decompress(bytes(blk), lim))
            st = tuple(r.getrandbits(32) for _ in range(8))
            m = bytes(r.getrandbits(8) for _ in range(64 * r.randrange(4)))
            self.same(lambda: xs._sha256_blocks(st, m))
            self.same(lambda: xs._sha256_blocks(st, m + b'x'))   # not whole blocks: Python's own answer

    def test_sha256_matches_hashlib(self):
        iv = (0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19)
        for msg in (b'', b'abc', bytes(range(256)) * 9):
            pad = msg + b'\x80' + bytes((55 - len(msg)) % 64) + struct.pack('>Q', len(msg) * 8)
            self.assertEqual(struct.pack('>8I', *xs._sha256_blocks(iv, pad)), hashlib.sha256(msg).digest())

    def test_python_when_missing(self):
        N.uninstall()
        try:
            self.assertIs(je.skip, N.PY_SKIP)
            self.assertIs(xs.lz4_compress, N.PY_LZ4)
            self.assertIs(fl.value_end, N.PY_VALUE_END)
            self.assertIs(fl.members, N.PY_MEMBERS)
            self.assertIs(fl.joaat, N.PY_JOAAT)
            self.assertEqual(je.get(b'{"a":[1,2]}', ['a', 1]), b'2')
        finally:
            N.install()


if __name__ == '__main__':
    unittest.main()
