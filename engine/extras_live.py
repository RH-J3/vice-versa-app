# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Live updates: newer versions of this app, found and put in from inside it (docs/API.md, "Updates").

Where they come from: the release named TAG on this app's own GitHub page (the one its build stamp names). The workflow
that makes the downloads fills it last, once their smoke tests have passed (extras-tools/live_pack.py):

  head.json              the newest version: build number, commit, date, notes, and the list's name, size and SHA-256
  list-<build>.json.gz   every file of the app: path, size, SHA-256, and where it sits in the pack
  files-<build>.zip      the pack

A version is put together in the data folder, and extras_livestart.py starts it from there. Files this computer already
has are copied; only the others are downloaded, out of the middle of the pack. Every file has to match the SHA-256 the
list gives it, the list the one head.json gives, and head.json comes from github.com over HTTPS. What comes is the app's
own pages and Python code: never a program, a library or a launcher. Nothing outside <data>/vice-versa-live is written,
so the download, the saves, the backups and the settings stay as they are.

The app looks a few seconds after it starts and once an hour, and says when a version is out ("liveLook": false in
config.json turns the looking off). A version goes in when the player presses Update, or at the next start with "Update
automatically" on ("liveAuto", off unless turned on). When only page files changed, the version is used at once: no
restart, and the open save stays open."""
import gzip
import hashlib
import importlib.util
import json
import os
import py_compile
import re
import shutil
import sys
import threading
import time
import zlib
from pathlib import Path

import extras_livestart as livestart
import updater
from updater import UpdateError

FORMAT = 'vice-versa-live/1'
TAG = 'vice-versa-live'
AGENT = 'ViceVersa-update-check (+https://github.com/%s)'
SERVER_ENV = 'VICE_VERSA_UPDATE_SERVER'          # tests: http://127.0.0.1:<port> in place of GitHub
AGAIN_ENV = 'VICE_VERSA_AGAIN'                   # set by the Windows zip's launcher: the exit code it starts the app again for
REPO_RE = re.compile(r'[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}')
SHA_RE = re.compile(r'[0-9a-f]{64}')
FIRST_LOOK = 3                                   # seconds after the start: once the page has had its own files
LOOK_EVERY = 3600
WENT_BACK = 'you went back'                       # why a version was left: by the player, not because it is broken
MANUAL_GAP = 5                                   # a look asked for this soon after the last one shows that one
HEAD_LIMIT, LIST_LIMIT, PACK_LIMIT = 256 << 10, 8 << 20, 400 << 20
FILE_LIMIT, MOST_FILES = 64 << 20, 20000
GAP = 256 << 10                                  # files closer together than this in the pack come in one request
WHOLE = 0.7                                      # more of the pack than this is missing: the whole pack in one request
NOTES_SHOWN = 40
PLACES = ('engine/', 'ui/', 'vendor/')
TOP = {'LICENSE', 'NOTICE', 'CREDITS.md', 'README.md', 'requirements.txt'}
PART_RE = re.compile(r'[A-Za-z0-9_@+()=, .-]{1,120}')
PROGRAMS = ('.exe', '.dll', '.so', '.dylib', '.pyd', '.pyc', '.msi', '.bat', '.cmd', '.command', '.com', '.scr', '.lnk')
NATIVE = 'engine/native/'                        # vvcore, built for each system: it stays the download's own


# ---------------------------------------------------------------- what comes from outside
def safe(path):
    """Whether a listed file may be written: in one of the app's own folders, no program, and a name every system takes."""
    if not isinstance(path, str) or not (path in TOP or path.startswith(PLACES)) or path.startswith(NATIVE):
        return False
    parts = path.split('/')
    return len(parts) <= 12 and not path.lower().endswith(PROGRAMS) and '__pycache__' not in parts and all(
        PART_RE.fullmatch(p) and p not in ('.', '..') and p.rstrip(' .') == p and p.lstrip(' ') == p
        and not updater.WIN_RESERVED.fullmatch(p.split('.')[0]) for p in parts)


def whole_number(v, most):
    return isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= most


def read_head(raw):
    """head.json, checked. UpdateError('bad_version') when it isn't one this app can read."""
    try:
        h = json.loads(raw.decode('utf-8'))
        got, pack = h['list'], h['pack']
        ok = (h['format'] == FORMAT and whole_number(h['build'], 10 ** 7) and h['build'] > 0
              and re.fullmatch(r'[0-9a-f]{40}', h['commit']) and updater.parse_version(h['version'])
              and whole_number(h['frame'], 10 ** 4) and SHA_RE.fullmatch(h['engine'])
              and got['name'] == 'list-%d.json.gz' % h['build'] and whole_number(got['size'], LIST_LIMIT)
              and SHA_RE.fullmatch(got['sha256'])
              and pack['name'] == 'files-%d.zip' % h['build'] and whole_number(pack['size'], PACK_LIMIT))
        notes = []
        for n in h.get('notes') or []:
            text = updater.clean_text(n[1], 200, one_line=True)[0]
            if whole_number(n[0], 10 ** 7) and text:
                notes.append((n[0], text))
        date = updater.clean_text(h.get('date'), 40, one_line=True)[0]
    except (ValueError, KeyError, TypeError, IndexError, AttributeError):
        ok = False
    if not ok:
        raise UpdateError('bad_version', 'head.json can\'t be read')
    return {'build': h['build'], 'commit': h['commit'], 'version': h['version'], 'frame': h['frame'], 'date': date,
            'engine': h['engine'], 'list': dict(got), 'pack': dict(pack), 'notes': notes}


def read_list(raw, head):
    """list-<build>.json.gz, checked against head.json: {path: (size, sha256, offset, packed size, method)}."""
    if len(raw) != head['list']['size'] or hashlib.sha256(raw).hexdigest() != head['list']['sha256']:
        raise UpdateError('bad_checksum', 'the list')
    try:
        d = zlib.decompressobj(31)
        text = d.decompress(raw, 64 << 20)
        if d.unconsumed_tail:
            raise ValueError('too long')
        v = json.loads(text.decode('utf-8'))
        rows, seen, total = {}, set(), 0
        if v['format'] != FORMAT or v['build'] != head['build'] or len(v['files']) > MOST_FILES:
            raise ValueError('another list')
        for path, size, sha, offset, packed, method in v['files']:
            if not (safe(path) and path.lower() not in seen and whole_number(size, FILE_LIMIT) and SHA_RE.fullmatch(sha)
                    and whole_number(offset, PACK_LIMIT) and whole_number(packed, FILE_LIMIT)
                    and offset + packed <= head['pack']['size'] and method in (0, 8)):
                raise ValueError('a file it can\'t hold: %r' % (path,))
            seen.add(path.lower())
            total += size
            rows[path] = (size, sha, offset, packed, method)
        if total > PACK_LIMIT or 'engine/main.py' not in rows or 'ui/index.html' not in rows or 'engine/' + livestart.STAMP not in rows:
            raise ValueError('not this app')
    except (ValueError, KeyError, TypeError, AttributeError, zlib.error) as e:
        raise UpdateError('bad_package', str(e)[:200])
    return rows


def unpack(data, size, sha, method):
    """One file out of the pack, or None when it isn't the file the list names."""
    if method == 8:
        try:
            d = zlib.decompressobj(-15)
            out = d.decompress(data, size + 1)
        except zlib.error:
            return None
        data = out
    return data if len(data) == size and hashlib.sha256(data).hexdigest() == sha else None


def sha_of(path, size):
    """The SHA-256 of a file on this computer, or None when it isn't a plain file of that size."""
    try:
        if os.path.islink(path) or os.stat(path).st_size != size:
            return None
        h = hashlib.sha256()
        with open(path, 'rb') as f:
            for b in iter(lambda: f.read(1 << 20), b''):
                h.update(b)
        return h.hexdigest()
    except OSError:
        return None


def spans(rows, size):
    """What to ask the pack for: [[first byte, one past the last, [(path, row), ...]], ...], near neighbours in one."""
    out = []
    for path, row in sorted(rows, key=lambda x: x[1][2]):
        a, b = row[2], row[2] + row[3]
        if out and a - out[-1][1] <= GAP:
            out[-1][1] = max(b, out[-1][1])
            out[-1][2].append((path, row))
        else:
            out.append([a, b, [(path, row)]])
    if sum(b - a for a, b, _ in out) > WHOLE * size:
        return [[0, size, [x for s in out for x in s[2]]]]
    return out


# ---------------------------------------------------------------- the updates
class Live:
    """What GET /api/state's update says, and the work behind it. Its shape is updater.Updater's, whose place it takes:
    the page's update window is the same. root: the app that runs (app.py's ROOT). config(): the settings now;
    use_page(folder): serve the page from there from now on."""

    def __init__(self, version, root, proxy='', config=None, use_page=None, fetch=None, busy=None):
        self.version, self.root = version, Path(root)
        self.base = Path(getattr(sys, 'vv_base', None) or root)
        self.config = config or (lambda: {})
        self.use_page = use_page or (lambda folder: None)
        self.busy = busy or (lambda: False)
        self.mine = livestart.stamp(self.root)            # the version whose Python runs
        self.page = dict(self.mine) if self.mine else None        # the version whose page is served
        own = livestart.stamp(self.base) or self.mine or {}
        self.frame, self.own = own.get('frame', 0), own.get('build', 0)
        self.home = livestart.data_dir(self.base) / livestart.HOME
        self.why = self._cannot()
        self.mode = 'notify' if self.why else 'install'
        self.repo = self.mine['repo'] if self.mine and REPO_RE.fullmatch(str(self.mine.get('repo'))) else None
        self.looks = bool(self.repo) and self.why != 'other'      # whether this copy can say that a version is out
        self.fetch = fetch or updater.Fetcher(proxy, user_agent=AGENT % (self.repo or 'unknown'))
        server = os.environ.get(SERVER_ENV, '')
        self.site = server if re.fullmatch(r'http://127\.0\.0\.1:[0-9]{2,5}', server) else 'https://github.com'
        self.lock = threading.Lock()
        self.wake = threading.Event()
        self.thread = None
        self.last = None
        self.manual = self.want = False
        self.head = None                                  # the newest version seen in this run
        self.chosen = None                                # the version the player chose to put in, by name
        self.asked = None
        self.st = {'status': 'idle', 'latest': None, 'error': None, 'progress': None, 'total': None, 'checked': None,
                   'installed': None, 'phase': None}
        if self.mode == 'install':
            self._first_run()

    def _cannot(self):
        """Why this copy can't put versions in itself, or None."""
        if not self.mine or not REPO_RE.fullmatch(str(self.mine.get('repo'))):
            return 'checkout'                             # no build stamp: it runs from source code
        if os.environ.get(livestart.OFF_ENV) == 'off':
            return 'other'
        d = self.home.parent
        while not d.exists() and d != d.parent:
            d = d.parent
        return None if os.access(d, os.W_OK) else 'read_only'

    def _first_run(self):
        """Say so once when this is the first run of a version that was put in, or that a start went back from one."""
        name = self.running()
        if not (self.home / 'state.json').is_file():
            return
        try:
            s = livestart.state(self.home)
            if name and s.get('told') != name:
                livestart.change(self.home, lambda s: s.__setitem__('told', name))
                self.st['installed'] = self.shown()
        except OSError:
            pass

    # --- the version that runs
    def running(self):
        """The name of the version the page is from, or None for the download itself."""
        name = livestart.name_of(self.page) if self.page else None
        return name if name and self.page['build'] > self.own else None

    def text(self, s):
        return '%s.%d' % (s['version'], s['build'])

    def shown(self):
        """The version number people see, also in the page's own addresses: "1.68.0.23" is build 23 on 1.68.0."""
        return self.text(self.page) if self.page else self.version

    def page_url(self):
        return 'https://github.com/%s/releases' % self.repo if self.repo else None

    def newer(self):
        return bool(self.head and self.page and self.head['build'] > self.page['build'])

    def small(self):
        """Whether the newest version only brings page files: it is used without a restart."""
        return bool(self.head and self.mine and self.head['engine'] == self.mine.get('engine'))

    # --- for the page
    def auto(self):
        return self.config().get('liveAuto') is True

    def look(self):
        return self.config().get('liveLook', True) is not False

    def skip(self):
        v = self.config().get('liveSkip')
        return v if isinstance(v, str) else None

    def action(self, s):
        if s['status'] == 'checking' or not self.newer():
            return None
        if s['status'] == 'ready':
            return 'restart'
        return 'install' if self.mode == 'install' and s['error'] != 'runtime' else 'download'

    def public(self):
        with self.lock:
            s = dict(self.st)
            chosen = self.chosen
        head = self.head
        return {'live': True, 'auto': self.auto(), 'look': self.look(), 'mode': self.mode, 'why': self.why, 'flavour': None,
                'status': s['status'], 'current': self.shown(), 'latest': s['latest'], 'error': s['error'],
                'progress': s['progress'], 'total': s['total'], 'checked': s['checked'], 'installed': s['installed'],
                'notes': self.page_url(), 'phase': s['phase'], 'skip': self.skip(),
                'chosen': self.text(head) if head and chosen else None, 'action': self.action(s),
                'small': self.small(), 'back': bool(self.running())}

    def notes(self):
        """What the versions since this one bring, newest first, for GET /api/update/notes."""
        h = self.head
        if not self.newer():
            return {'version': None, 'title': '', 'notes': '', 'cut': False, 'url': self.page_url()}
        new = [t for b, t in sorted(h['notes'], key=lambda x: -x[0]) if b > self.page['build']]
        return {'version': self.text(h), 'title': '', 'notes': '\n'.join('- ' + t for t in new[:NOTES_SHOWN]),
                'cut': len(new) > NOTES_SHOWN, 'url': self.page_url()}

    def ready(self):
        """Whether a version is there for the next start."""
        if self.mode != 'install' or not self.newer() or self.st['status'] != 'ready':
            return False
        return livestart.whole(self._tree(self.head))

    def _wanted(self, head):
        return self.chosen == livestart.name_of(head) or (self.auto() and self.skip() != self.text(head))

    def settings_changed(self):
        """liveAuto, liveLook or liveSkip changed: what was put in and isn't wanted any more waits again."""
        h = self.head
        if h and self.mode == 'install':
            name = livestart.name_of(h)
            if self.skip() == self.text(h) and self.chosen == name:
                self.chosen = None
            wanted = self._wanted(h)
            if self.st['status'] == 'ready':
                if wanted:
                    self._next(name)
                else:
                    self._not_next(name)
            elif self.st['status'] == 'available' and wanted:
                self.manual = True
        self.wake.set()

    def install_now(self):
        """The player chose the newest version (the update window's button). None, or why not."""
        with self.lock:
            s = dict(self.st)
            act = self.action(s)
            if self.mode != 'install' or act == 'download':
                return 'not_installable'
            if s['status'] == 'checking':
                self.want = self.manual = True
                return None
            if act is None:
                return 'no_update'
            self.chosen = livestart.name_of(self.head)
            if s['status'] == 'downloading':
                return None
            if act == 'restart':
                self._next(self.chosen)
                return None
            self.want = self.manual = True
            self.st.update(status='checking', error=None, progress=None, phase=None)
        self.wake.set()
        return None

    def check_now(self):
        with self.lock:
            recent = self.last is not None and time.monotonic() - self.last < MANUAL_GAP and self.st['checked']
            if not self.looks or self.st['status'] in ('checking', 'downloading') or recent:
                return
            self.manual = True
            if self.thread is not None:
                self.st.update(status='checking', error=None, progress=None, phase=None)
        self.wake.set()

    def start(self):
        if self.thread is None and self.looks:
            self.thread = threading.Thread(target=self._loop, name='live-updates', daemon=True)
            self.thread.start()

    # --- whether the version's page works (extras_livestart.py leaves one whose page never did)
    def page_asked(self):
        """index.html is served."""
        name = self.running()
        if not name or self.asked == name:
            return
        self.asked = name
        try:
            if not livestart.state(self.home)['ok'].get(name):
                livestart.change(self.home, lambda s: s['pages'].__setitem__(name, s['pages'].get(name, 0) + 1))
        except OSError:
            pass

    def page_works(self):
        """The page says it has started and drawn itself."""
        name = self.running()
        try:
            if name and not livestart.state(self.home)['ok'].get(name):
                def fn(s):
                    s['ok'][name] = True
                    s['pages'].pop(name, None)
                livestart.change(self.home, fn)
        except OSError:
            pass

    def go_back(self, broken=False):
        """Leave the version that runs, for the one before it (or the download): the player asked for it, or its page is
        broken here. The next start does the rest. False when the download itself runs."""
        name, why = self.running(), 'its page did not work here' if broken else WENT_BACK
        if not name:
            return False
        livestart.change(self.home, lambda s: livestart.leave(s, name, why))
        livestart.say(self.home, '%s is left: %s' % (name, why))
        return True

    # --- the thread
    def _set(self, **kw):
        with self.lock:
            self.st.update(kw)

    def _log(self, line):
        livestart.say(self.home, line)

    def _tree(self, head):
        return self.home / 'versions' / livestart.name_of(head)

    def _next(self, name):
        """The version the next start runs."""
        def fn(s):
            if s.get('use') != name:
                s['before'], s['use'] = self.running(), name
            s['bad'].pop(name, None)
        livestart.change(self.home, fn)

    def _not_next(self, name):
        def fn(s):
            if s.get('use') == name:
                s['use'], s['before'] = s.get('before'), None
        livestart.change(self.home, fn)

    def _loop(self):
        self.wake.wait(FIRST_LOOK)
        due = time.monotonic()
        tidy = due + 60
        while True:
            with self.lock:
                manual, self.manual = self.manual, False
            if manual or (self.look() and time.monotonic() >= due):
                try:
                    self.check(manual)
                except Exception as e:                    # never let the thread end
                    self._set(status='failed', error='internal', progress=None, phase=None)
                    self._log('looking for a new version stopped: %r' % (e,))
                due = time.monotonic() + LOOK_EVERY
            if tidy and time.monotonic() >= tidy:
                tidy = None
                self.tidy()
            self.wake.clear()
            with self.lock:
                again = self.manual
            if not again:
                waits = [t - time.monotonic() for t in (due if self.look() else None, tidy) if t]
                self.wake.wait(max(1.0, min(waits)) if waits else None)

    def _get(self, name, limit, timeout, **kw):
        return self.fetch.get('%s/%s/releases/download/%s/%s' % (self.site, self.repo, TAG, name), limit, timeout, **kw)

    def check(self, manual=False):
        """One look, and the download when the version it finds is wanted."""
        self.last = time.monotonic()
        with self.lock:
            want, self.want = self.want, False
            prev = dict(self.st)
        ready = self.ready()
        self._set(status='checking', error=None, progress=None, phase=None)
        try:
            head = read_head(self._get('head.json', HEAD_LIMIT, 30))
        except UpdateError as e:
            if ready:
                self._set(status='ready', latest=prev['latest'])
            elif ' 404' in e.detail:                      # nothing is out there yet
                self._set(status='current', latest=self.shown(), checked=int(time.time()))
            else:                                         # a look nobody asked for says nothing when it couldn't
                self._set(status='check_failed' if manual else 'idle', latest=None, error=e.code if manual else None)
            return
        self._set(checked=int(time.time()))
        if ready and self.head['build'] >= head['build']:
            self._set(status='ready', latest=prev['latest'])
            return
        self.head = head
        if not self.newer():
            self._set(status='current', latest=self.shown())
            return
        name, text = livestart.name_of(head), self.text(head)
        if want:
            self.chosen = name
        if head['frame'] > self.frame:                    # it needs more than this download brings
            self._set(status='available', latest=text, error='runtime')
            return
        left = livestart.state(self.home)['bad'].get(name)
        if left and left != WENT_BACK and not want:       # it didn't work here
            self._set(status='failed', latest=text, error='start_failed')
            return
        if self.mode != 'install' or ((left or self.skip() == text) and not want):
            self._set(status='available', latest=text)
            return
        if not self._wanted(head):
            self._set(status='available', latest=text)
            return
        self._set(status='downloading', latest=text, progress=0, total=None, phase='download')
        try:
            self.bring(head)
        except (UpdateError, OSError, MemoryError) as e:
            code = e.code if isinstance(e, UpdateError) else 'disk'
            if code == 'cancelled':
                self._set(status='available', progress=None, phase=None)
                return
            self._log('%s was not put in: %s' % (text, e if isinstance(e, UpdateError) else repr(e)[:200]))
            self._set(status='available' if code == 'runtime' else 'failed', error=code, progress=None, phase=None)
            return
        if not self._wanted(head):                        # skipped, or automatic updates turned off, as it finished
            self._set(status='available', progress=None, phase=None)
            return
        self._next(name)
        self._log('%s is ready' % text)
        self._set(status='ready', progress=None, phase=None)

    # --- putting a version together
    def roots(self):
        """The folders that may hold a file already: the running app, the versions kept here, the download."""
        out = [self.root]
        try:
            kept = sorted((self.home / 'versions').iterdir(), key=lambda p: -livestart.number(p.name))
        except OSError:
            kept = []
        for p in [*kept, self.base]:
            if p not in out and p.is_dir():
                out.append(p)
        return out

    @staticmethod
    def _in(root, path):
        """Where root would hold a listed file. A packaged build keeps the engine's data files beside its modules."""
        yield root.joinpath(*path.split('/'))
        if path.startswith('engine/'):
            yield root.joinpath(*path.split('/')[1:])

    def _take(self, tree, path, size, sha, roots):
        """Put a file this computer already has in place. True when it did."""
        to = tree.joinpath(*path.split('/'))
        if sha_of(to, size) == sha:                       # from a download that was cut short
            return True
        for root in roots:
            if root == tree:
                continue
            for f in self._in(root, path):
                if sha_of(f, size) != sha:
                    continue
                to.parent.mkdir(parents=True, exist_ok=True)
                self._copy(f, to, linked=root.parent == tree.parent)
                pyc = self._pyc(f)
                if pyc and os.path.isfile(pyc) and root.parent == tree.parent:      # Python's own copy goes along
                    mine = Path(self._pyc(to))
                    mine.parent.mkdir(exist_ok=True)
                    self._copy(pyc, mine, linked=True)
                return True
        return False

    @staticmethod
    def _pyc(f):
        try:
            return importlib.util.cache_from_source(str(f)) if str(f).endswith('.py') else None
        except NotImplementedError:
            return None

    @staticmethod
    def _copy(f, to, linked):
        """Between two versions kept here, two names for one file (no second copy on the drive); else a copy. A file
        that is there already is replaced, never written into: another version may share it."""
        try:
            os.unlink(to)
        except FileNotFoundError:
            pass
        if linked:
            try:
                os.link(f, to)
                return
            except (OSError, NotImplementedError, AttributeError):
                pass
        shutil.copyfile(f, to)
        try:
            shutil.copystat(f, to)
        except OSError:
            pass

    def bring(self, head):
        """Put the version together under versions/. ready.json last: without it the folder is an unfinished one, which
        the next try goes on with."""
        tree = self._tree(head)
        if livestart.whole(tree):
            return tree
        raw = self._get(head['list']['name'], head['list']['size'], 120)
        rows = read_list(raw, head)
        tree.mkdir(parents=True, exist_ok=True)
        need = sum(r[0] for r in rows.values()) * 3 // 2 + (64 << 20)
        free = shutil.disk_usage(tree).free
        if free < need:
            raise UpdateError('disk', '%d MB free, %d MB needed' % (free >> 20, need >> 20))
        stop = lambda: not self._wanted(head)             # noqa: E731
        roots = self.roots()
        missing = []
        for path, row in rows.items():
            if stop():
                raise UpdateError('cancelled')
            if not self._take(tree, path, row[0], row[1], roots):
                missing.append((path, row))
        if missing:
            self._download(head, tree, missing, stop)
        self._set(phase='verify', progress=None)
        for f in self._native():
            to = tree / 'engine' / 'native' / f.name
            to.parent.mkdir(parents=True, exist_ok=True)
            self._copy(f, to, linked=False)
        for path in rows:
            if path.endswith('.py') and path.startswith('engine/'):
                if stop():
                    raise UpdateError('cancelled')
                self._compile(tree.joinpath(*path.split('/')))
        stamp = livestart.stamp(tree)
        if not stamp or livestart.name_of(stamp) != tree.name or stamp['build'] != head['build']:
            raise UpdateError('bad_version', 'the stamp says %s' % (stamp and livestart.name_of(stamp)))
        livestart.write(tree / livestart.READY, dict(
            {k: head[k] for k in ('build', 'commit', 'version', 'frame', 'date', 'engine')},
            files=[[p, r[0]] for p, r in rows.items()]))
        return tree

    def _native(self):
        d = self.root / 'engine' / 'native'
        try:
            return [f for f in d.iterdir() if f.is_file() and not f.is_symlink()]
        except OSError:
            return []

    def _compile(self, f):
        pyc = self._pyc(f)
        if not pyc or os.path.isfile(pyc):
            return
        try:
            py_compile.compile(str(f), cfile=pyc, doraise=True)
        except py_compile.PyCompileError as e:            # code for a newer Python than this computer's
            raise UpdateError('runtime', '%s: %s' % (f.name, str(e.msg)[:160]))

    def _download(self, head, tree, missing, stop):
        size = head['pack']['size']
        todo = spans(missing, size)
        done, total = 0, sum(b - a for a, b, _ in todo)
        self._set(progress=0, total=total)
        part = self.home / ('part-%d' % os.getpid())
        self._log('%s: %d files to download, %.1f MB in %d pieces' % (self.text(head), len(missing), total / 1e6, len(todo)))
        try:
            while todo:
                a, b, rows = todo.pop(0)
                try:
                    self._piece(head, part, a, b, stop, lambda n: self._set(progress=done + n))
                except UpdateError as e:
                    if e.code != 'too_large' or (a, b) == (0, size):
                        raise
                    # the server sent more than it was asked for (something on the way drops the range): all in one then
                    rest = rows + [x for s in todo for x in s[2]]
                    done, todo = 0, [[0, size, rest]]
                    self._set(progress=0, total=size)
                    continue
                with open(part, 'rb') as f:
                    for path, (length, sha, offset, packed, method) in rows:
                        f.seek(offset - a)
                        data = unpack(f.read(packed), length, sha, method)
                        if data is None:
                            raise UpdateError('bad_checksum', path)
                        to = tree.joinpath(*path.split('/'))
                        to.parent.mkdir(parents=True, exist_ok=True)
                        try:
                            os.unlink(to)
                        except FileNotFoundError:
                            pass
                        to.write_bytes(data)
                done += b - a
        finally:
            try:
                part.unlink()
            except OSError:
                pass

    def _piece(self, head, part, a, b, stop, progress):
        """Bytes a to b of the pack into the file part; a dropped connection is tried again."""
        for turn in range(3):
            try:
                with open(part, 'wb') as f:
                    self._get(head['pack']['name'], b - a, max(120, (b - a) // 40000), sink=f.write, progress=progress,
                              stop=stop, span=(a, b - 1))
                    f.flush()
                    got = f.tell()
                if got == b - a:
                    return
                raise UpdateError('network', '%d of %d bytes' % (got, b - a))
            except UpdateError as e:
                if e.code != 'network' or turn == 2:
                    raise
                self._log('a download stopped, trying again: %s' % e.detail[:160])
                for _ in range(20):
                    if stop():
                        raise UpdateError('cancelled')
                    time.sleep(0.1)

    # --- using it
    def swap(self):
        """The version that is ready only changes page files: serve its page from now on. The open pages see the new
        version number and load again, with the edits not saved yet and the open save."""
        head = self.head
        tree = self._tree(head)
        self._next(livestart.name_of(head))
        self.page = livestart.stamp(tree)
        self.use_page(tree / 'ui')
        self._log('%s runs, without a restart' % self.text(head))
        try:
            livestart.change(self.home, lambda s: s.__setitem__('told', livestart.name_of(head)))
        except OSError:
            pass
        self._set(status='current', latest=self.shown(), installed=self.shown(), error=None)

    def tidy(self):
        """Drop the versions nothing needs any more: older than the one before this one, or left half made."""
        try:
            s = livestart.state(self.home)
            keep = {s.get('use'), s.get('before'), self.running(), self.root.name}
            if self.head and self.st['status'] in ('downloading', 'ready'):
                keep.add(livestart.name_of(self.head))
            for p in list((self.home / 'versions').iterdir()):
                old = p.name not in keep or livestart.number(p.name) <= self.own
                if old and p != self.root and livestart.ID_RE.fullmatch(p.name) and not p.is_symlink():
                    shutil.rmtree(p, ignore_errors=True)
                    self._log('%s was removed: not needed any more' % p.name)
        except OSError:
            pass


def again():
    """How the app starts itself again: the exit code its launcher waits for (the Windows zip), or None to start a new
    process (updater.restart_process)."""
    code = os.environ.get(AGAIN_ENV, '')
    return int(code) if os.name == 'nt' and re.fullmatch(r'[1-9][0-9]{0,2}', code) else None
