# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Live updates: what may come in (engine/extras_live.py), how a version is put together and used, which one a start runs
(engine/extras_livestart.py), the files the workflow makes (extras-tools/live_pack.py), the settings and the open save
(engine/app.py), and the page's side (ui/extras-live.js). Here with a tiny app of a few files; the real app, with its
restarts and with versions that are broken, goes through extras-tools/live_try.py, on every package before it is out."""
import ast
import email.message
import gzip
import hashlib
import io
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'engine'), str(ROOT / 'extras-tools')]

import extras_live
import extras_livestart as livestart
import live_pack
from updater import UpdateError

NODE, GIT = shutil.which('node'), shutil.which('git')
REPO = 'somebody/some-app'

MAIN = """import os, sys
BASE = getattr(sys, 'vv_live', None) or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(BASE, 'engine'))
import extras_livestart
extras_livestart.start(BASE)
import part
print('runs', part.NAME, os.environ.get(extras_livestart.RUN_ENV, '-'))
extras_livestart.up()
"""


class Fetch:
    """In place of the network: the release's files from a folder, whole or in part."""

    def __init__(self, folder):
        self.folder, self.asked, self.whole_only, self.fail = pathlib.Path(folder), [], False, {}

    def get(self, url, limit, timeout, accept='*/*', sink=None, progress=None, stop=None, span=None):
        m = re.fullmatch(r'https://github\.com/%s/releases/download/vice-versa-live/([a-z0-9.-]+)' % re.escape(REPO), url)
        name = m.group(1)
        self.asked.append((name, span))
        if self.fail.get(name):
            raise self.fail[name].pop() if isinstance(self.fail[name], list) else self.fail[name]
        f = self.folder / name
        if not f.is_file():
            raise UpdateError('network', 'HTTP 404')
        data = f.read_bytes()
        if span and not self.whole_only:
            data = data[span[0]:span[1] + 1]
        if len(data) > limit:
            raise UpdateError('too_large')
        if progress:
            progress(len(data))
        if sink:
            sink(data)
            return None
        return data


@unittest.skipUnless(GIT, 'needs git')
class Case(unittest.TestCase):
    """A tiny app in a git folder of its own, its download, and the release its newer versions go to."""

    def setUp(self):
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.td = pathlib.Path(td.name).resolve()
        self.src, self.out, self.dl = self.td / 'src', self.td / 'release', self.td / 'download'
        env = mock.patch.dict(os.environ, {'GITHUB_REPOSITORY': REPO, 'SAVEGARAGE_DATA': str(self.td / 'data')})
        env.start()
        self.addCleanup(env.stop)
        for k in (livestart.OFF_ENV, livestart.RUN_ENV, extras_live.SERVER_ENV):
            os.environ.pop(k, None)
        quiet = mock.patch('builtins.print')
        quiet.start()
        self.addCleanup(quiet.stop)
        for path, text in {'engine/app.py': "VERSION = '1.2.3'\n", 'engine/main.py': MAIN, 'engine/part.py': "NAME = 'one'\n",
                           'engine/data.json': '{}', 'ui/index.html': '<!doctype html>', 'ui/app.js': '1\n',
                           'ui/big.txt': 'words ' * 90000, 'vendor/lib.py': 'V = 1\n', 'requirements.txt': '', 'LICENSE': 'free\n',
                           'scripts/start.sh': 'not part of the app\n'}.items():
            self.write(path, text)
        shutil.copyfile(ROOT / 'engine' / 'extras_livestart.py', self.src / 'engine' / 'extras_livestart.py')
        self.git('init', '-q')
        self.first = self.make('The first')
        shutil.copytree(self.src, self.dl, ignore=shutil.ignore_patterns('.git'))
        self.config = {}
        self.pages = []
        self.live = self.start()

    def write(self, path, text):
        f = self.src / path
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text, 'utf-8')

    def git(self, *a):
        return subprocess.run(['git', '-C', str(self.src), '-c', 'user.name=try', '-c', 'user.email=try@localhost',
                               '-c', 'commit.gpgsign=false', *a], check=True, capture_output=True).stdout.decode()

    def make(self, title):
        """Commit what is there and put it out. Its head.json."""
        self.git('add', '-A')
        self.git('commit', '-q', '--allow-empty', '-m', title)
        (self.src / 'engine' / livestart.STAMP).write_text(json.dumps(live_pack.stamp(self.src)), 'utf-8')
        return live_pack.pack(self.out, self.src)

    def start(self, root=None):
        """The app starting: from the download, or from a version in the data folder."""
        self.fetch = Fetch(self.out)
        with mock.patch.object(sys, 'vv_base', str(self.dl), create=True):
            return extras_live.Live('1.2.3', root or self.dl, config=lambda: self.config, use_page=self.pages.append, fetch=self.fetch)

    def put(self, manual=True):
        """Press Update, and let the thread's work happen here."""
        self.assertIsNone(self.live.install_now())
        self.live.check(manual)
        return self.live.public()

    @property
    def home(self):
        return self.td / 'data' / livestart.HOME

    def name(self, head):
        return livestart.name_of(head)

    def tree(self, head):
        return self.home / 'versions' / self.name(head)

    def run_app(self, **env):
        """Start the download as a player does. What it printed."""
        r = subprocess.run([sys.executable, str(self.dl / 'engine' / 'main.py')], capture_output=True, env=dict(os.environ, **env))
        return r.stdout.decode()


class Names(unittest.TestCase):
    def test_only_the_apps_own_files(self):
        for ok in ('engine/app.py', 'engine/workers/x.py', 'engine/data/a b.json', 'ui/index.html', 'ui/art/x@2.webp', 'vendor/a/b.py',
                   'LICENSE', 'requirements.txt'):
            self.assertTrue(extras_live.safe(ok), ok)
        for bad in ('', None, 7, 'x.py', '/etc/passwd', '../x', 'engine/../x.py', 'engine//x.py', 'engine/./x.py', 'engine\\x.py', 'C:/x.py',
                    'engine/x.py\n', 'ui/a:b.js', 'ui/con.js', 'ui/NUL', 'ui/a./b.js', 'ui/ a.js', 'ui/a ', 'engine/x.pyc',
                    'engine/__pycache__/x.py', 'ui/setup.exe', 'engine/x.DLL', 'engine/x.so', 'vendor/x.pyd', 'ui/x.bat', 'ui/x.command',
                    'engine/native/anything.txt', 'scripts/build.sh', 'Start Vice Versa.bat', 'ui/' + 'a/' * 12 + 'b', 'ui/é.js'):
            self.assertFalse(extras_live.safe(bad), bad)

    def test_every_file_of_this_app_fits(self):
        r = subprocess.run(['git', '-C', str(ROOT), 'ls-files', '-z', '--', 'engine', 'ui', 'vendor'], capture_output=True) if GIT else None
        if not r or r.returncode or not r.stdout:
            self.skipTest('not a git checkout')
        names = r.stdout.decode().split('\0')
        self.assertEqual([n for n in names if n and not extras_live.safe(n)], [])
        self.assertEqual(len({n.lower() for n in names}), len(names), 'two names that differ in capitals only')


class Outside(Case):
    """head.json, the list and the pack are read as something that could hold anything."""

    def head(self, **changes):
        h = json.loads((self.out / 'head.json').read_bytes())
        h.update(changes)
        return json.dumps(h).encode()

    def test_head(self):
        h = extras_live.read_head(self.head())
        self.assertEqual((h['build'], h['version'], h['notes']), (1, '1.2.3', [(1, 'The first')]))
        good = json.loads(self.head())
        for change in ({'format': 'x'}, {'build': 0}, {'build': '1'}, {'build': True}, {'commit': 'z' * 40}, {'version': '1.2'}, {'frame': -1},
                       {'engine': ''}, {'list': dict(good['list'], name='../list-1.json.gz')}, {'list': dict(good['list'], size=1 << 30)},
                       {'list': dict(good['list'], sha256='')}, {'pack': dict(good['pack'], name='files-2.zip')}, {'pack': None}, {'notes': [1]}):
            with self.assertRaises(UpdateError, msg=change) as e:
                extras_live.read_head(self.head(**change))
            self.assertEqual(e.exception.code, 'bad_version')
        for raw in (b'', b'[]', b'null', b'\xff', b'{'):
            self.assertRaises(UpdateError, extras_live.read_head, raw)
        self.assertEqual(extras_live.read_head(self.head(notes=[[1, 'a\u202eb\nc']]))['notes'], [(1, 'ab c')])

    def test_list(self):
        head = extras_live.read_head(self.head())
        raw = (self.out / 'list-1.json.gz').read_bytes()
        rows = extras_live.read_list(raw, head)
        self.assertEqual(set(rows), {'LICENSE', 'requirements.txt', 'engine/app.py', 'engine/data.json', 'engine/extras_livestart.py',
                                     'engine/live-build.json', 'engine/main.py', 'engine/part.py', 'ui/app.js', 'ui/big.txt', 'ui/index.html',
                                     'vendor/lib.py'})
        with self.assertRaises(UpdateError) as e:
            extras_live.read_list(raw + b'x', head)
        self.assertEqual(e.exception.code, 'bad_checksum')
        good = json.loads(gzip.decompress(raw))

        def other(v):
            new = gzip.compress(json.dumps(v).encode())
            return extras_live.read_list(new, dict(head, list=dict(head['list'], size=len(new), sha256=hashlib.sha256(new).hexdigest())))
        self.assertEqual(other(good), rows)
        row = good['files'][-1]
        for v in (dict(good, build=2), dict(good, files=[x for x in good['files'] if x[0] != 'engine/main.py']),
                  *(dict(good, files=good['files'] + [x]) for x in (
                      row, [row[0].upper(), *row[1:]], ['../x', *row[1:]], ['ui/x.exe', *row[1:]], ['ui/x', -1, *row[2:]],
                      ['ui/x', row[1], 'no', *row[3:]], ['ui/x', row[1], row[2], head['pack']['size'], *row[4:]], ['ui/x', *row[1:5], 9],
                      ['ui/x', 1 << 40, *row[2:]], ['ui/x']))):
            with self.assertRaises(UpdateError, msg=str(v)[-120:]) as e:
                other(v)
            self.assertEqual(e.exception.code, 'bad_package')

    def test_unpack(self):
        for method, packed in ((0, b'hello'), (8, live_deflate(b'hello'))):
            sha = hashlib.sha256(b'hello').hexdigest()
            self.assertEqual(extras_live.unpack(packed, 5, sha, method), b'hello')
            self.assertIsNone(extras_live.unpack(packed, 4, sha, method))
            self.assertIsNone(extras_live.unpack(packed, 5, 'a' * 64, method))
        self.assertIsNone(extras_live.unpack(b'\xff\xff\xff', 5, sha, 8))

    def test_spans(self):
        g = extras_live.GAP
        row = lambda at, n: (n, '', at, n, 0)
        a, b, c = ('a', row(0, 10)), ('b', row(10 + g, 10)), ('c', row(30 + 3 * g, 10))
        big = 100 * g
        self.assertEqual([x[:2] for x in extras_live.spans([c, a, b], big)], [[0, 20 + g], [30 + 3 * g, 40 + 3 * g]])
        self.assertEqual(extras_live.spans([a], 12), [[0, 12, [a]]], 'nearly all of it: the whole pack at once')


def live_deflate(data):
    import zlib
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    return c.compress(data) + c.flush()


class Updates(Case):
    def test_nothing_new(self):
        self.live.check()
        u = self.live.public()
        self.assertEqual((u['status'], u['current'], u['latest'], u['action'], u['back'], u['why']), ('current', '1.2.3.1', '1.2.3.1', None, False, None))
        self.assertEqual(self.live.install_now(), 'no_update')
        self.assertEqual(self.live.notes()['version'], None)

    def test_nothing_out_there_yet_is_no_error(self):
        (self.out / 'head.json').unlink()
        self.live.check()
        self.assertEqual(self.live.public()['status'], 'current')

    def test_no_connection_is_said_only_to_who_asked(self):
        self.fetch.fail['head.json'] = UpdateError('network', 'no route')
        self.live.check()
        self.assertEqual((self.live.public()['status'], self.live.public()['error']), ('idle', None))
        self.live.check(manual=True)
        self.assertEqual((self.live.public()['status'], self.live.public()['error']), ('check_failed', 'network'))

    def test_a_version_with_new_page_files(self):
        self.write('ui/app.js', '2\n')
        self.make('First of two')
        self.write('ui/new.js', 'x')
        h = self.make('Second of two')
        self.live.check()
        u = self.live.public()
        self.assertEqual((u['status'], u['latest'], u['action'], u['small']), ('available', '1.2.3.3', 'install', True))
        self.assertFalse(self.tree(h).exists(), 'nothing is downloaded before it is asked for')
        n = self.live.notes()
        self.assertEqual((n['version'], n['notes']), ('1.2.3.3', '- Second of two\n- First of two'))
        u = self.put()
        self.assertEqual((u['status'], u['action']), ('ready', 'restart'))
        self.assertTrue(self.live.ready())
        got = sum(s[1] - s[0] + 1 for n, s in self.fetch.asked if s)
        self.assertLess(got, h['pack']['size'], 'only what is new')
        self.live.swap()
        self.assertEqual(self.pages, [self.tree(h) / 'ui'])
        u = self.live.public()
        self.assertEqual((u['status'], u['current'], u['installed'], u['back'], u['action']), ('current', '1.2.3.3', '1.2.3.3', True, None))
        self.assertEqual((self.tree(h) / 'ui' / 'app.js').read_text(), '2\n')
        self.assertEqual((self.dl / 'ui' / 'app.js').read_text(), '1\n', 'the download stays as it is')
        self.assertEqual(self.run_app().split(), ['runs', 'one', self.name(h)])

    def test_a_version_with_a_new_engine(self):
        self.write('engine/part.py', "NAME = 'two'\n")
        h = self.make('Two')
        self.live.check()
        self.assertFalse(self.live.public()['small'])
        self.assertEqual(self.run_app().split(), ['runs', 'one', 'download'])
        self.put()
        self.assertEqual(self.run_app().split(), ['runs', 'two', self.name(h)])
        live = self.start(self.tree(h))
        u = live.public()
        self.assertEqual((u['installed'], u['current'], u['back']), ('1.2.3.2', '1.2.3.2', True))
        self.assertIsNone(self.start(self.tree(h)).public()['installed'], 'it says so once')
        self.assertTrue(live.go_back())
        self.assertEqual(self.run_app().split(), ['runs', 'one', 'download'])
        self.live = self.start()
        self.assertFalse(self.live.go_back(), 'the download itself: nothing to go back to')

    def test_files_that_are_here_are_copied(self):
        self.write('engine/part.py', "NAME = 'two'\n")
        h = self.make('Two')
        self.live.check()
        self.put()
        old = os.stat(self.tree(h) / 'ui' / 'big.txt')
        self.live = self.start(self.tree(h))
        self.write('ui/app.js', '3\n')
        h3 = self.make('Three')
        self.live.check()
        self.put()
        new = os.stat(self.tree(h3) / 'ui' / 'big.txt')
        if new.st_ino == old.st_ino:                      # one file, two names: changing one version must not change the other
            self.live._copy(self.src / 'ui' / 'app.js', self.tree(h3) / 'ui' / 'big.txt', linked=False)
            self.assertEqual((self.tree(h) / 'ui' / 'big.txt').stat().st_size, old.st_size)
        self.assertNotEqual((self.dl / 'ui' / 'big.txt').stat().st_ino, new.st_ino, 'the download shares nothing with them')

    def test_a_file_that_was_changed_on_the_way(self):
        self.write('ui/app.js', 'new words\n')
        h = self.make('Two')
        pack = self.out / h['pack']['name']
        rows = extras_live.read_list((self.out / h['list']['name']).read_bytes(), extras_live.read_head((self.out / 'head.json').read_bytes()))
        raw = bytearray(pack.read_bytes())
        raw[rows['ui/app.js'][2] + rows['ui/app.js'][3] // 2] ^= 0x55
        pack.write_bytes(raw)
        self.live.check()
        u = self.put()
        self.assertEqual((u['status'], u['error'], u['action']), ('failed', 'bad_checksum', 'install'))
        self.assertFalse(self.live.ready())
        self.assertEqual(self.run_app().split(), ['runs', 'one', 'download'])

    def test_a_dropped_connection_is_tried_again(self):
        self.write('ui/app.js', '2\n')
        h = self.make('Two')
        self.live.check()
        self.fetch.fail[h['pack']['name']] = [UpdateError('network', 'cut off')]
        with mock.patch('time.sleep'):
            self.assertEqual(self.put()['status'], 'ready')

    def test_a_server_that_sends_the_whole_pack(self):
        self.write('ui/app.js', '2\n')
        h = self.make('Two')
        self.fetch.whole_only = True
        self.live.check()
        self.assertEqual(self.put()['status'], 'ready')
        self.assertEqual(self.fetch.asked[-1], (h['pack']['name'], (0, h['pack']['size'] - 1)))

    def test_a_full_drive(self):
        self.write('ui/app.js', '2\n')
        self.make('Two')
        self.live.check()
        with mock.patch.object(shutil, 'disk_usage', return_value=mock.Mock(free=1 << 20)):
            self.assertEqual((self.put()['status'], self.live.public()['error']), ('failed', 'disk'))

    def test_a_download_that_was_cut_short_goes_on(self):
        self.write('ui/app.js', '2\n')
        h = self.make('Two')
        self.live.check()
        with mock.patch.object(self.live, '_compile', side_effect=UpdateError('network', 'closed')):
            self.assertEqual(self.put()['status'], 'failed')
        self.assertFalse(livestart.whole(self.tree(h)))
        self.live = self.start()
        self.live.check()
        self.put()
        self.assertFalse([1 for n, s in self.fetch.asked if s], 'what came the first time is still there')
        self.assertTrue(self.live.ready())

    def test_it_needs_more_than_this_download_brings(self):
        with mock.patch.object(livestart, 'FRAME', livestart.FRAME + 1):
            self.make('A new Python')
        self.live.check()
        u = self.live.public()
        self.assertEqual((u['status'], u['error'], u['action']), ('available', 'runtime', 'download'))
        self.assertEqual(u['notes'], 'https://github.com/%s/releases' % REPO)
        self.assertEqual(self.live.install_now(), 'not_installable')

    def test_skip_and_automatic(self):
        self.write('ui/app.js', '2\n')
        h = self.make('Two')
        self.config.update(liveAuto=True, liveSkip='1.2.3.2')
        self.live.check()
        self.assertEqual((self.live.public()['status'], self.live.public()['skip']), ('available', '1.2.3.2'))
        self.config.pop('liveSkip')
        self.live.check()
        self.assertEqual(self.live.public()['status'], 'ready')
        self.assertEqual(livestart.state(self.home)['use'], self.name(h))
        self.config['liveSkip'] = '1.2.3.2'               # skipped after it was put in: the next start doesn't run it
        self.live.settings_changed()
        self.assertIsNone(livestart.state(self.home)['use'])

    def test_a_version_left_here_isnt_put_in_again(self):
        self.config['liveAuto'] = True
        self.write('ui/app.js', '2\n')
        self.make('Two')
        self.live.check()
        self.live.swap()
        self.assertTrue(self.live.go_back(broken=True))
        self.live = self.start()
        self.live.check()
        self.assertEqual((self.live.public()['status'], self.live.public()['error']), ('failed', 'start_failed'))
        self.assertEqual(self.put()['status'], 'ready', 'unless the player asks for it')
        self.live.swap()
        self.live.go_back()                               # by hand: not called broken, and not put in by itself either
        self.live = self.start()
        self.live.check()
        self.assertEqual((self.live.public()['status'], self.live.public()['error']), ('available', None))

    def test_old_versions_are_dropped(self):
        heads = []
        for n in range(2, 6):
            self.write('ui/app.js', '%d\n' % n)
            heads.append(self.make('Number %d' % n))
            self.live.check()
            self.put()
            self.live.swap()
        self.live.tidy()
        self.assertEqual(sorted(p.name for p in (self.home / 'versions').iterdir()), sorted(self.name(h) for h in heads[-2:]))
        self.assertTrue(livestart.whole(self.tree(heads[-1])))

    def test_from_source_code_there_is_nothing_to_look_for(self):
        (self.dl / 'engine' / livestart.STAMP).unlink()
        live = self.start()
        u = live.public()
        self.assertEqual((u['mode'], u['why'], u['current'], u['notes']), ('notify', 'checkout', '1.2.3', None))
        live.start()
        self.assertIsNone(live.thread)

    def test_the_notes_are_titles_of_changes(self):
        self.git('checkout', '-q', '-b', 'side')
        self.write('ui/side.js', 's')
        self.git('add', '-A')
        self.git('commit', '-q', '-m', 'On the side')
        self.git('checkout', '-q', '-')
        self.write('ui/app.js', '2\n')
        self.git('add', '-A')
        self.git('commit', '-q', '-m', 'On the way')
        self.git('merge', '-q', '--no-ff', '-m', 'Bring the side in', 'side')
        self.write('ui/app.js', '3\n')
        self.assertEqual([t for _, t in self.make('Last')['notes']], ['Last', 'On the way', 'The first'])

    def test_a_change_beside_the_app_is_no_new_version(self):
        self.write('ui/app.js', '2\n')
        self.git('add', 'ui')
        self.git('commit', '-q', '-m', 'In the app')
        self.assertEqual(live_pack.build(root=self.src), 2)
        self.write('tests/test_part.py', 'pass\n')
        self.git('add', 'tests')
        self.git('commit', '-q', '-m', 'A test')
        self.assertEqual((live_pack.build(root=self.src), live_pack.notes(self.src)), (2, [[2, 'In the app'], [1, 'The first']]))


class Starts(Case):
    """Which version a start runs, and which ones it leaves."""

    def version(self, part):
        self.write('engine/part.py', part)
        h = self.make('Another')
        self.live.check()
        self.put()
        return h

    def test_one_that_cant_load_is_left_in_the_same_start(self):
        good = self.version("NAME = 'two'\n")
        self.run_app()
        self.live = self.start(self.tree(good))
        bad = self.version('raise RuntimeError("no")\n')
        out = self.run_app()
        self.assertEqual(out.split()[-3:], ['runs', 'two', self.name(good)], out)
        s = livestart.state(self.home)
        self.assertIn('could not load', s['bad'][self.name(bad)])
        self.assertEqual(s['use'], self.name(good))

    def test_one_that_dies_is_left_after_two_starts(self):
        self.version('import os; os._exit(3)\n')
        self.assertNotIn('runs', self.run_app())
        self.assertNotIn('runs', self.run_app())
        self.assertEqual(self.run_app().split()[-3:], ['runs', 'one', 'download'])

    def test_one_whose_page_never_worked_is_left(self):
        h = self.version("NAME = 'two'\n")
        live = self.start(self.tree(h))
        for _ in range(2):                                # two starts whose page never said that it works
            live = self.start(self.tree(h))
            live.page_asked()
            live.page_asked()
        self.assertEqual(self.run_app().split()[-3:], ['runs', 'one', 'download'])

    def test_a_page_that_worked_once_is_kept(self):
        h = self.version("NAME = 'two'\n")
        for _ in range(3):
            live = self.start(self.tree(h))
            live.page_asked()
            live.page_works()
        self.assertEqual(self.run_app().split(), ['runs', 'two', self.name(h)])

    def test_a_port_that_is_taken_says_nothing_about_the_version(self):
        tree = str(self.td)
        for e, its in ((OSError(98, 'in use'), False), (OSError(28, 'full'), False), (MemoryError(), False), (ValueError('x'), True),
                       (PermissionError(13, 'no', str(self.td / 'x')), True), (ImportError('x'), True)):
            self.assertIs(livestart.its_fault(e, tree), its, e)

    def test_a_missing_or_shortened_file_isnt_run(self):
        h = self.version("NAME = 'two'\n")
        (self.tree(h) / 'ui' / 'app.js').write_text('')
        self.assertEqual(self.run_app().split()[-3:], ['runs', 'one', 'download'])

    def test_a_newer_download_wins(self):
        self.version("NAME = 'two'\n")
        self.write('engine/part.py', "NAME = 'three'\n")
        self.make('Three')
        shutil.rmtree(self.dl)
        shutil.copytree(self.src, self.dl, ignore=shutil.ignore_patterns('.git'))
        self.assertEqual(self.run_app().split(), ['runs', 'three', 'download'])

    def test_it_can_be_turned_off(self):
        self.version("NAME = 'two'\n")
        self.assertEqual(self.run_app(VICE_VERSA_LIVE='off').split()[:2], ['runs', 'one'])


class ThisApp(unittest.TestCase):
    def test_one_data_folder(self):
        import app
        self.assertEqual(livestart.data_dir(app.ROOT).resolve(), app.DATA.resolve())

    def test_the_packages_a_download_has_to_bring(self):
        """A version that needs another package can't run in a download made before it: raise FRAME in extras_livestart.py
        with it, and the app says that a new download is needed."""
        files = [*(ROOT / 'engine').rglob('*.py'), *(ROOT / 'vendor').rglob('*.py')]
        own = {f.stem for f in files} | {f.parent.name for f in files}
        used = set()
        for f in files:
            for n in ast.walk(ast.parse(f.read_text('utf-8'))):
                names = [a.name for a in n.names] if isinstance(n, ast.Import) else [n.module] if isinstance(n, ast.ImportFrom) and not n.level else []
                used |= {x.split('.')[0] for x in names}
        if hasattr(sys, 'stdlib_module_names'):
            self.assertEqual((livestart.FRAME, used - own - set(sys.stdlib_module_names)), (1, {'cryptography', 'psutil', 'webview'}))

    def test_a_mac_with_apples_chip_is_asked_for_by_what_it_starts_with(self):
        # GitHub is often short of them: the release's first job asks for one only when one of these files has changed
        yml = (ROOT / '.github' / 'workflows' / 'extras-release.yml').read_text('utf-8')
        listed = yml[yml.index('git diff --quiet'):yml.index('then echo "macs=')].split(' -- ')[1]
        names = re.findall(r'[\w./-]+', listed.replace('\\\n', ' '))
        self.assertIn('engine/main.py', names)
        for name in names:
            self.assertTrue((ROOT / name).exists(), name)

    def test_the_stamp_never_gets_committed(self):
        self.assertIn('engine/live-build.json', (ROOT / '.gitignore').read_text('utf-8').splitlines())

    def test_the_page_has_its_side(self):
        html = (ROOT / 'ui' / 'index.html').read_text('utf-8')
        self.assertLess(html.index('src="extras-start.js"'), html.index('src="extras-live.js"'))
        self.assertIn('window.SGLive?.draw(', (ROOT / 'ui' / 'app.js').read_text('utf-8'))


class Endpoints(unittest.TestCase):
    """The page's requests, without a socket."""

    def setUp(self):
        import app
        self.app = app
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.td = pathlib.Path(td.name)
        self.live = extras_live.Live('1.2.3', self.td, config=lambda: app.CFG)
        for p in (mock.patch.object(app, 'UPDATER', self.live), mock.patch.object(app, 'DATA', self.td), mock.patch.dict(app.CFG, {}),
                  mock.patch.dict(app.STATE, {'localEdit': False, 'console': None})):
            p.start()
            self.addCleanup(p.stop)

    def request(self, path, body=None, client='127.0.0.1'):
        data = json.dumps(body or {}).encode()
        h = self.app.H.__new__(self.app.H)
        h.client_address, h.path, h.command, h.request_version = (client, 50000), path, 'GET' if body is None else 'POST', 'HTTP/1.1'
        h.requestline = path
        h.headers = email.message.Message()
        h.headers['Host'] = 'localhost'
        h.headers['Content-Type'], h.headers['Content-Length'] = 'application/json', str(len(data))
        h.rfile, h.wfile = io.BytesIO(data), io.BytesIO()
        (h.do_GET if body is None else h.do_POST)()
        head, _, answer = h.wfile.getvalue().partition(b'\r\n\r\n')
        return int(head.split()[1]), json.loads(answer)

    def config(self):
        f = self.td / 'config.json'
        return json.loads(f.read_text()) if f.is_file() else {}

    def test_settings(self):
        """In names of their own: Save Garage reads the same config.json, and its settings for updates stay as they are."""
        (self.td / 'config.json').write_text(json.dumps({'autoUpdate': True}))
        status, u = self.request('/api/update/settings', {'skip': '1.68.0.25'})
        self.assertEqual((status, u['skip'], u['auto'], u['look']), (200, '1.68.0.25', False, True))
        self.assertEqual(self.config(), {'autoUpdate': True, 'liveSkip': '1.68.0.25'})
        u = self.request('/api/update/settings', {'skip': None, 'auto': True, 'look': False})[1]
        self.assertEqual((u['skip'], u['auto'], u['look']), (None, True, False))
        self.assertEqual(self.config(), {'autoUpdate': True, 'liveAuto': True, 'liveLook': False})
        for bad in ({'skip': '1.68'}, {'skip': '../../x'}, {'skip': 168}, {'auto': 'yes'}, {'look': 1}, {}):
            self.assertEqual(self.request('/api/update/settings', bad)[1]['error'], 'bad_request', bad)

    def test_nothing_to_put_in(self):
        self.assertEqual(self.request('/api/update/install', {})[1]['error'], 'not_installable')
        self.assertEqual(self.request('/api/update/restart', {})[1]['error'], 'no_update')
        self.assertEqual(self.request('/api/update/back', {})[1]['error'], 'no_update')
        self.assertEqual(self.request('/api/update/ok', {}), (200, {'ok': True}))

    def test_a_phone_isnt_told(self):
        import extras_phone
        self.assertIsNotNone(self.request('/api/state')[1]['update'])
        with mock.patch.object(extras_phone, 'ON', True):
            self.assertIsNotNone(self.request('/api/state')[1]['update'])
            self.assertTrue(extras_phone.away('192.168.1.40'))
            self.assertFalse(extras_phone.away('127.0.0.1'))
        self.assertFalse(extras_phone.away('192.168.1.40'))


JS = r"""
import fs from 'node:fs'; import vm from 'node:vm';
const code = fs.readFileSync(process.argv[2], 'utf8');
async function run({errors = [], started = true, draws = 0, answers = {}}) {
  let now = 0, tick = null; const sent = [], page = {loads: 0};
  const S = {state: {version: '1'}};
  const w = {SGBoot: {started, errors}, SGExtrasHost: null};
  const box = {window: w, console, Error, JSON, Promise, Date: {now: () => now}, localStorage: {getItem: () => null, setItem() {}},
    location: {reload() { page.loads++; }}, setTimeout: (f, ms) => { now += ms; queueMicrotask(f); }, clearInterval() { tick = null; },
    setInterval(f) { tick = f; return 1; },
    document: {querySelectorAll: s => s === '#main > *' && w.SGExtrasHost ? [{tagName: 'SECTION', hasAttribute: () => false}] : [], querySelector: () => null},
    fetch: async (path, o) => { if (o?.method === 'POST') { sent.push([path, JSON.parse(o.body)]); return {ok: !answers[path], status: answers[path] || 200}; }
      return {ok: true, json: async () => ({version: sent.length ? '0' : '1'})}; }};
  vm.runInNewContext(code, box);
  for (let ms = 500; ms <= 60000 && tick; ms += 500) {
    now = Math.max(now, ms);
    if (draws && ms >= draws && !w.SGExtrasHost) w.SGExtrasHost = {S};
    tick(); for (let i = 0; i < 20; i++) await null;
  }
  for (let i = 0; i < 50; i++) await null;
  return {sent, at: now, loads: page.loads};
}
console.log(JSON.stringify([
  await run({draws: 2000}),
  await run({started: false, errors: ['SyntaxError']}),
  await run({errors: ['TypeError']}),
  await run({started: false}),
  await run({errors: ['one that did no harm'], draws: 4000}),
  await run({started: false, errors: ['SyntaxError'], answers: {'/api/update/back': 409}}),
]));
"""


@unittest.skipUnless(NODE, 'needs node')
class Page(unittest.TestCase):
    def test_what_the_page_tells_the_engine(self):
        r = subprocess.run([NODE, '--input-type=module', '-', str(ROOT / 'ui' / 'extras-live.js')], input=JS.encode(), capture_output=True)
        self.assertEqual(r.returncode, 0, r.stderr.decode())
        works, never, stopped, slow, harmless, download = json.loads(r.stdout)
        ok, back = ['/api/update/ok', {}], ['/api/update/back', {'broken': True}]
        self.assertEqual((works['sent'], works['loads']), ([ok], 0))
        self.assertEqual((never['sent'], never['loads']), ([back], 1), 'app.js never ran: the version before it, and the page again')
        self.assertEqual(stopped['sent'], [back], 'it ran and stopped')
        self.assertGreater(stopped['at'], never['at'])
        self.assertEqual(slow['sent'], [], 'no error: a slow computer is left in peace')
        self.assertEqual(harmless['sent'], [ok])
        self.assertEqual((download['sent'], download['loads']), ([back], 0), 'the download itself: nothing to go back to')


if __name__ == '__main__':
    unittest.main()
