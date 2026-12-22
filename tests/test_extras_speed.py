# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""The Extras readers' shortcuts give the same answers as a plain full walk.

The reference walkers below search every section from its top, with no shortcuts, and are checked against the real
readers (Scout, Clock lab, the relationship reader, Compare two saves) on random JSON. Synthetic data."""
import json
import pathlib
import random
import sys
import unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import synth  # noqa: E402  (adds engine/ to sys.path)
import jsonedit as je  # noqa: E402
import savebrowse  # noqa: E402
import extras_clock  # noqa: E402
import extras_compare  # noqa: E402
import extras_scout  # noqa: E402
import extras_temper  # noqa: E402


def old_scout(txt, path, out, budget):
    for k, raw in je.members(txt, path):
        if len(out) >= budget:
            return
        p = list(path) + [k]
        kind = savebrowse._kind(raw)
        if kind in ('object', 'array'):
            kids = je.members(raw)
            if kind == 'array' and len(kids) > extras_scout.MAX_ARRAY:
                out.append({'path': p, 'label': extras_scout._lab(p), 'kind': 'array', 'count': len(kids),
                            'first': [r.decode('utf-8', 'replace')[:40] for _, r in kids[:extras_scout.MAX_ARRAY]
                                      if savebrowse._kind(r) not in ('object', 'array')]})
                continue
            old_scout(txt, p, out, budget)
        else:
            item = {'path': p, 'label': extras_scout._lab(p), 'kind': kind, 'raw': raw.decode('utf-8', 'replace')[:120]}
            m = savebrowse._means(kind, raw)
            if m:
                item['means'] = m
            out.append(item)


def old_clock(txt, path, out, budget):
    for k, raw in je.members(txt, path):
        if len(out) >= budget:
            return
        p = list(path) + [k]
        kind = savebrowse._kind(raw)
        if kind in ('object', 'array'):
            kids = je.members(raw)
            if kind == 'array' and len(kids) > extras_clock.MAX_ARRAY and all(
                    savebrowse._kind(r) not in ('object', 'array') for _, r in kids):
                out.append({'path': p, 'label': extras_clock._lab(p), 'kind': 'array', 'count': len(kids),
                            'first': [r.decode('utf-8', 'replace')[:40] for _, r in kids[:extras_clock.MAX_ARRAY]]})
                continue
            old_clock(txt, p, out, budget)
        else:
            out.append({'path': p, 'label': extras_clock._lab(p), 'kind': kind, 'raw': raw.decode('utf-8', 'replace')[:120]})


def old_temper(txt, path, out):
    for k, raw in je.members(txt, path):
        p = list(path) + [k]
        kind = savebrowse._kind(raw)
        if kind in ('object', 'array'):
            old_temper(txt, p, out)
        elif k in extras_temper.KEYS and kind in ('int', 'float'):
            out.append({'what': extras_temper.KEYS[k], 'path': p, 'raw': raw.decode(), 'kind': kind,
                        'value': float(raw) if kind == 'float' else int(raw)})


KEYS = ['$0x4dd72bd6', '$0x3ad16e12', '$0x650b110b', '$data', '$content', '$0x085ee24c']


def rand_json(r, d=0):
    t = r.random()
    if d > 3 or t < .4:
        return r.choice([r.randint(-9, 99), round(r.uniform(-5, 5), 6), True, False, None, 'k%d' % r.randint(0, 9),
                         '0x%08x' % r.getrandbits(32)])
    if t < .7:
        return [rand_json(r, d + 1) for _ in range(r.randint(0, 30 if r.random() < .2 else 6))]
    return {r.choice(KEYS) + ('' if r.random() < .3 else str(i)): rand_json(r, d + 1) for i in range(r.randint(0, 6))}


def texts(n, seed):
    r = random.Random(seed)
    while n:
        d = rand_json(r)
        if isinstance(d, (dict, list)):
            n -= 1
            yield r, json.dumps(d, separators=(',', ':')).encode()


class SameAnswers(unittest.TestCase):
    def test_scout_clock_temper_match_old_walk(self):
        for r, t in texts(300, 7):
            budget = r.choice([3, 40, 600, 10 ** 6])
            a, b = [], []
            old_scout(t, (), a, budget)
            extras_scout._walk(je.members(t), (), b, budget)
            self.assertEqual(a, b)
            a, b = [], []
            old_clock(t, (), a, budget)
            extras_clock._walk(je.members(t), (), b, budget)
            self.assertEqual(a, b)
            a, b = [], []
            old_temper(t, (), a)
            extras_temper._find(t, (), b)
            self.assertEqual(a, b)

    def test_compare_skips_same_sections_but_finds_changes(self):
        r = random.Random(3)
        for _ in range(60):
            secs = [rand_json(r) for _ in range(4)]
            other = [json.loads(json.dumps(s)) if r.random() < .6 else rand_json(r) for s in secs]
            a = synth.container([(0x100 + i, synth.code_section(0x100 + i, s)) for i, s in enumerate(secs)])
            b = synth.container([(0x100 + i, synth.code_section(0x100 + i, s)) for i, s in enumerate(other)])
            got = extras_compare.compare(a, b)
            want = []                                  # walks every section, no shortcuts
            for i, (x, y) in enumerate(zip(secs, other)):
                rows = []
                old_cmp(extras_compare._doc(synth.code_section(0x100 + i, x)),
                        extras_compare._doc(synth.code_section(0x100 + i, y)), '', rows)
                if rows:
                    want.append(('%08x' % (0x100 + i), len(rows), rows[:extras_compare.ROWS_PER_SECTION]))
            self.assertEqual(sorted((s['section'], s['changes'], [(x['path'], x['a'], x['b']) for x in s['rows']])
                                    for s in got['sections']), sorted(want))


def old_cmp(a, b, path, out):
    a, b = extras_compare._unwrap(a), extras_compare._unwrap(b)
    N, T = extras_compare._name, extras_compare._txt
    if isinstance(a, dict) and isinstance(b, dict):
        for k in list(a) + [k for k in b if k not in a]:
            p = path + '/' + N(k) if path else N(k)
            if k not in a:
                out.append((p, '(none)', T(b[k])))
            elif k not in b:
                out.append((p, T(a[k]), '(none)'))
            else:
                old_cmp(a[k], b[k], p, out)
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            out.append((path + ' (items)', str(len(a)), str(len(b))))
        for i in range(max(len(a), len(b))):
            p = '%s[%d]' % (path, i)
            if i >= len(a):
                out.append((p, '(none)', T(b[i])))
            elif i >= len(b):
                out.append((p, T(a[i]), '(none)'))
            else:
                old_cmp(a[i], b[i], p, out)
    elif a != b:
        out.append((path, T(a), T(b)))


if __name__ == '__main__':
    unittest.main()
