# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Optional native speed-up for jsonedit (Save Garage's byte-level JSON reader): skip() and _children() in Rust.
Also the save container's slow steps (xboxsave.py): the integrity trailer's SHA-256 and the LZ4 block both ways, and
featurelib's value_end, members and elements, Save Garage's other scanner (Items, Garage, Completion, Weapons), and the
game's name hash (money.joaat).

jsonedit walks a section byte by byte in Python, so reading one value deep in a big section costs a scan of most of
it, several times over. vvcore (extras-tools/vvcore, Rust, no dependencies) does the same scan natively. It is used
only when its library is next to this file; anything it isn't sure of (bad JSON, odd input) goes back to the Python
code, so answers and errors are the same either way. VV_NATIVE=0 turns it off.
"""
import ctypes
import os
import sys
import threading
from pathlib import Path

import featurelib as fl
import jsonedit as je
import money
import xboxsave as xs

NAMES = {'win32': 'vvcore.dll', 'darwin': 'libvvcore.dylib'}
LIB = None
PY_SKIP, PY_CHILDREN = je.skip, je._children
PY_SHA, PY_UNLZ4, PY_LZ4 = xs._sha256_blocks, xs.lz4_decompress, xs.lz4_compress
PY_VALUE_END, PY_MEMBERS, PY_ELEMENTS = fl.value_end, fl.members, fl.elements
PY_JOAAT = money.joaat
_CAP = 1024
_TLS = threading.local()               # one result buffer per thread (the app server is threaded)


def _open(f):
    """The library at f with its two functions typed, or None when it can't be loaded."""
    try:
        lib = ctypes.CDLL(str(f))
    except OSError:
        return None
    lib.vv_skip.argtypes = [ctypes.c_char_p, ctypes.c_size_t, ctypes.c_size_t]
    lib.vv_skip.restype = ctypes.c_int64
    lib.vv_children.argtypes = [ctypes.c_char_p, ctypes.c_size_t, ctypes.c_size_t,
                                ctypes.POINTER(ctypes.c_int64), ctypes.c_size_t]
    lib.vv_children.restype = ctypes.c_int64
    lib.container = hasattr(lib, 'vv_lz4_compress')          # an older library has the scanner only
    if lib.container:
        lib.vv_sha256_blocks.argtypes = [ctypes.POINTER(ctypes.c_uint32), ctypes.c_char_p, ctypes.c_size_t]
        for f in (lib.vv_lz4_decompress, lib.vv_lz4_compress):
            f.argtypes = [ctypes.c_char_p, ctypes.c_size_t, ctypes.c_char_p, ctypes.c_size_t]
        for f in (lib.vv_sha256_blocks, lib.vv_lz4_decompress, lib.vv_lz4_compress):
            f.restype = ctypes.c_int64
    lib.features = hasattr(lib, 'vv_value_end')
    if lib.features:
        lib.vv_value_end.argtypes = [ctypes.c_char_p, ctypes.c_size_t, ctypes.c_size_t]
        lib.vv_value_end.restype = ctypes.c_int64
    lib.names = hasattr(lib, 'vv_joaat')
    if lib.names:
        lib.vv_fl_items.argtypes = lib.vv_children.argtypes
        lib.vv_fl_items.restype = ctypes.c_int64
        lib.vv_joaat.argtypes = [ctypes.c_char_p, ctypes.c_size_t]
        lib.vv_joaat.restype = ctypes.c_uint32
    lib.guess = hasattr(lib, 'vv_guess')
    if lib.guess:
        lib.vv_guess.argtypes = [ctypes.c_char_p, ctypes.c_size_t, ctypes.c_size_t, ctypes.POINTER(ctypes.c_uint32),
                                 ctypes.c_size_t, ctypes.POINTER(ctypes.c_int32)]
        lib.vv_guess.restype = ctypes.c_int64
    return lib


def _load():
    if os.environ.get('VV_NATIVE') == '0':
        return None
    here = Path(__file__).resolve().parent
    folders = [here / 'native', here]
    if getattr(sys, '_MEIPASS', None):               # a PyInstaller build
        folders[:0] = [Path(sys._MEIPASS) / 'native', Path(sys._MEIPASS)]
    for folder in folders:
        f = folder / NAMES.get(sys.platform, 'libvvcore.so')
        if f.is_file():
            return _open(f)
    return None


def skip(txt, i):
    if type(txt) is bytes:
        e = LIB.vv_skip(txt, len(txt), i)
        if e >= 0:
            return e
    return PY_SKIP(txt, i)


def _spans(fn, txt, i):
    """fn's four numbers per member of the container at i, in one flat list, or None when Python should do it."""
    buf = getattr(_TLS, 'buf', None)
    while True:
        if buf is None:
            buf = _TLS.buf = (ctypes.c_int64 * (4 * _TLS.__dict__.setdefault('cap', _CAP)))()
        n = fn(txt, len(txt), i, buf, len(buf) // 4)
        if n != -3:
            return buf[:4 * n] if n >= 0 else None
        _TLS.cap = len(buf) // 4 * 8
        buf = None


def _children(txt, i):
    if type(txt) is bytes:
        s = _spans(LIB.vv_children, txt, i)
        if s is not None:
            try:
                return iter([(txt[s[q]:s[q + 1]].decode('utf-8') if s[q] >= 0 else q // 4, s[q + 2], s[q + 3])
                             for q in range(0, len(s), 4)])
            except UnicodeDecodeError:            # Python's walk raises this itself, at the member it reaches
                pass
    return PY_CHILDREN(txt, i)


def value_end(t, i):
    if type(t) is bytes and 0 <= i < len(t):
        e = LIB.vv_value_end(t, len(t), i)
        if e >= 0:
            return e
    return PY_VALUE_END(t, i)                          # anything it would raise on: Python raises it


def members(t, i):
    if type(t) is bytes and 0 <= i < len(t) and t[i] == 0x7b:
        s = _spans(LIB.vv_fl_items, t, i)
        if s is not None:
            try:
                return [(t[a:b].decode(), c, d) for a, b, c, d in zip(s[::4], s[1::4], s[2::4], s[3::4])]
            except UnicodeDecodeError:
                pass
    return PY_MEMBERS(t, i)


def elements(t, i):
    if type(t) is bytes and 0 <= i < len(t) and t[i] == 0x5b:
        s = _spans(LIB.vv_fl_items, t, i)
        if s is not None:
            return list(zip(s[2::4], s[3::4]))
    return PY_ELEMENTS(t, i)


def joaat(name):
    b = name.encode()
    return LIB.vv_joaat(b, len(b))


def guess(words, core, want):
    """{hash: its words} for the hashes in want that a name of one or two of words, or of three of the first core words,
    hits (extras_encnames.names); None when the library can't say."""
    if LIB is None or not LIB.guess:
        return None
    w = sorted(want)
    blob, out = ' '.join(words).encode(), (ctypes.c_int32 * (3 * len(w) or 1))()
    if LIB.vv_guess(blob, len(blob), core, (ctypes.c_uint32 * (len(w) or 1))(*w), len(w), out) != len(words):
        return None
    return {h: [words[i] for i in out[3 * k:3 * k + 3] if i >= 0] for k, h in enumerate(w) if out[3 * k] >= 0}


def _names(old, new):
    """money.joaat is kept under its own name by several modules (featurelib, savedit, standout): change it in each that
    is loaded. One loaded later takes money's."""
    for m in list(sys.modules.values()):
        if getattr(m, '__dict__', {}).get('joaat') is old:
            m.joaat = new


def _sha256_blocks(state, data):
    data = bytes(data)
    if len(data) % 64 == 0:
        st = (ctypes.c_uint32 * 8)(*state)
        if LIB.vv_sha256_blocks(st, data, len(data)) == 0:
            return tuple(st)
    return PY_SHA(state, data)


def lz4_decompress(src, limit=xs.MAX_JSAV):
    src = bytes(src)
    if 0 <= limit <= 1 << 30:
        out = ctypes.create_string_buffer(limit)
        n = LIB.vv_lz4_decompress(src, len(src), out, limit)
        if n >= 0:
            return out.raw[:n]
    return PY_UNLZ4(src, limit)                       # damaged or too big: Python says why


def lz4_compress(src):
    src = bytes(src)
    cap = len(src) + len(src) // 255 + 64              # LZ4's worst case
    out = ctypes.create_string_buffer(cap)
    n = LIB.vv_lz4_compress(src, len(src), out, cap)
    if n >= 0:
        return out.raw[:n]
    return PY_LZ4(src)


def install(lib=None):
    """Swap jsonedit's two scanners for the native ones when the library loads (or lib, a path, for the tests).
    Returns whether it did."""
    global LIB
    if lib is not None:
        LIB = _open(lib)
    elif LIB is None:
        LIB = _load()
    if LIB is None:
        return False
    je.skip, je._children = skip, _children
    if LIB.container:
        xs._sha256_blocks, xs.lz4_decompress, xs.lz4_compress = _sha256_blocks, lz4_decompress, lz4_compress
    if LIB.features:
        fl.value_end = value_end
    if LIB.names:
        fl.members, fl.elements = members, elements
        _names(PY_JOAAT, joaat)
    return True


def uninstall():
    """jsonedit's own Python scanners again."""
    je.skip, je._children = PY_SKIP, PY_CHILDREN
    xs._sha256_blocks, xs.lz4_decompress, xs.lz4_compress = PY_SHA, PY_UNLZ4, PY_LZ4
    fl.value_end, fl.members, fl.elements = PY_VALUE_END, PY_MEMBERS, PY_ELEMENTS
    _names(joaat, PY_JOAAT)
