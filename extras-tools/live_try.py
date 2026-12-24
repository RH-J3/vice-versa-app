# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Tries live updates on a finished download, the way a player meets them (engine/extras_live.py, extras_livestart.py):

  python3 extras-tools/live_try.py <command that starts the download> [arguments]

It makes newer versions out of this checkout (in a clone of its own, never pushed), serves them on this computer in
place of GitHub, and goes through all of it with the real app: finding a version, using one that only changes page files
without a restart, restarting into one that changes the engine, its helper programs, coming back after the app was
closed, going back, and leaving versions that are broken: one that can't load, one that dies while it starts, one whose
page doesn't work. Everything it writes is in a folder of its own that it deletes again. Exits with 1 at the first
thing that isn't as it should be."""
import functools
import http.server
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'extras-tools'))
sys.path.insert(0, str(ROOT / 'engine'))

import extras_livestart as livestart
import live_pack

START = 180                                           # seconds a start may take (a first start on a slow computer)
PROBE = 'extras_live_probe'
TEMP = Path(tempfile.gettempdir()).resolve()


class Files(http.server.SimpleHTTPRequestHandler):
    """The release page's files, whole or in part (Range), as GitHub hands them out. asked: what was fetched."""
    asked = []

    def log_message(self, *a):
        pass

    def do_GET(self):
        m = re.fullmatch(r'/[^/]+/[^/]+/releases/download/vice-versa-live/([A-Za-z0-9.-]+)', self.path)
        f = Path(self.directory) / m.group(1) if m else None
        if not f or not f.is_file():
            self.send_error(404)
            return
        size, span = f.stat().st_size, re.fullmatch(r'bytes=(\d+)-(\d+)', self.headers.get('Range', ''))
        a, b = (int(span.group(1)), min(int(span.group(2)), size - 1)) if span else (0, size - 1)
        self.asked.append((m.group(1), b - a + 1))
        self.send_response(206 if span else 200)
        self.send_header('Content-Length', str(b - a + 1))
        if span:
            self.send_header('Content-Range', 'bytes %d-%d/%d' % (a, b, size))
        self.end_headers()
        with open(f, 'rb') as r:
            r.seek(a)
            self.wfile.write(r.read(b - a + 1))


class Versions:
    """Newer versions of this checkout, in a clone of its own."""

    def __init__(self, work, repo):
        self.repo, self.out, self.src = repo, work / 'release', work / 'source'
        self.out.mkdir()
        # one kind of line end on every system, as in the packages
        self.git('clone', '-q', '--no-hardlinks', '-c', 'advice.detachedHead=false', '-c', 'core.autocrlf=false',
                 '-c', 'core.eol=lf', str(ROOT), str(self.src), at=work)
        # what isn't committed here yet counts too, so this can be tried before a commit
        for f in subprocess.run(['git', '-C', str(ROOT), 'ls-files', '-moz', '--exclude-standard'], check=True,
                                capture_output=True).stdout.decode().split('\0'):
            if f and (ROOT / f).is_file():
                (self.src / f).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ROOT / f, self.src / f)
        os.environ['GITHUB_REPOSITORY'] = repo

    def git(self, *a, at=None):
        subprocess.run(['git', '-C', str(at or self.src), '-c', 'advice.detachedHead=false', '-c', 'user.name=try', '-c', 'user.email=try@localhost', *a], check=True)

    def make(self, title, change):
        """Commit a change, and put the version out. Its number, as people see it."""
        change(self.src)
        self.git('add', '-A')
        self.git('commit', '-q', '--allow-empty', '-m', title)
        s = live_pack.stamp(self.src)
        (self.src / 'engine' / livestart.STAMP).write_text(json.dumps(s), 'utf-8')
        live_pack.pack(self.out, self.src)
        return '%s.%d' % (s['version'], s['build']), livestart.name_of(s)


class App:
    """The download, started as a player starts it, but with a data folder of its own and no browser."""

    def __init__(self, cmd, work, server):
        self.cmd, self.data, self.p = cmd, work / 'data', None
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            self.port = s.getsockname()[1]
        self.env = dict(os.environ, SAVEGARAGE_DATA=str(self.data), SAVEGARAGE_PORT=str(self.port),
                        SAVEGARAGE_NO_BROWSER='1', VICE_VERSA_UPDATE_SERVER=server)
        for k in (livestart.RUN_ENV, livestart.OFF_ENV, 'GITHUB_REPOSITORY'):
            self.env.pop(k, None)
        self.log = open(work / 'app.log', 'a+b')

    def start(self, up=True):
        self.p = subprocess.Popen(self.cmd, env=self.env, stdin=subprocess.DEVNULL, stdout=self.log, stderr=subprocess.STDOUT)
        return self.wait(lambda s: s, 'the app to answer') if up else None

    def ask(self, path, body=None, raw=False):
        at = 'http://127.0.0.1:%d' % self.port
        r = urllib.request.Request(at + path, method='POST' if body is not None else 'GET',
                                   data=json.dumps(body).encode() if body is not None else None,
                                   headers={'Content-Type': 'application/json', 'Origin': at})
        with urllib.request.urlopen(r, timeout=20) as f:
            got = f.read()
        return got if raw else json.loads(got)

    def state(self):
        try:
            return self.ask('/api/state')
        except (OSError, ValueError):
            return None

    def wait(self, fn, what, seconds=START):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            s = self.state()
            if s and fn(s):
                return s
            time.sleep(0.3)
        raise SystemExit('waited %d s for %s. The app says: %s\n%s' % (seconds, what, json.dumps((s or {}).get('update')), self.tail()))

    def tail(self):
        self.log.flush()
        self.log.seek(0)
        return self.log.read().decode('utf-8', 'replace')[-6000:]

    def stop(self):
        try:
            self.ask('/api/quit', {})
        except (OSError, ValueError):
            pass
        for _ in range(100):
            if self.state() is None:
                break
            time.sleep(0.2)
        try:
            self.p.wait(20)
        except subprocess.TimeoutExpired:
            self.p.kill()
        time.sleep(0.5)

    def look(self, to):
        """Check for updates, until it says what it has to say about this version."""
        for _ in range(20):                           # one asked for right after another shows that one
            self.ask('/api/update/check', {})
            u = self.wait(lambda s: s['update']['status'] != 'checking', 'the look for %s' % to)['update']
            if u['latest'] == to:
                return u
            time.sleep(1)
        raise SystemExit('%s isn\'t found: %s' % (to, json.dumps(u)))

    def update(self, to, small):
        """The player's way to a version: it is found, Update is pressed, and it runs."""
        u = self.look(to)
        check(u['status'] == 'available' and u['action'] == 'install' and u['small'] is small, 'found', u)
        check(self.ask('/api/update/notes')['notes'], 'its notes')
        self.ask('/api/update/install', {})
        self.wait(lambda s: s['update']['status'] == 'ready', '%s to be put together' % to, 300)
        r = self.ask('/api/update/restart', {})
        check(bool(r.get('small')) is small, 'the restart', r)

    def runs(self, version):
        s = self.wait(lambda s: s['version'] == version and not s['update']['restarting'], '%s to run' % version)
        self.ask('/', raw=True)
        return s


def helper(cmd):
    """What the app itself starts its helper programs with: the same command, but for a launcher the Python behind it."""
    f = Path(cmd[-1])
    if f.suffix == '.bat':
        return [str(f.parent / 'app' / 'python' / 'python.exe'), str(f.parent / 'app' / 'engine' / 'main.py')]
    if f.suffix == '.command':
        return [str(Path.home() / 'Library' / 'Application Support' / 'SaveGarage' / 'venv' / 'bin' / 'python'),
                str(f.parent / 'app' / 'engine' / 'main.py')]
    return cmd


def check(ok, what, seen=None):
    if not ok:
        raise SystemExit('NOT AS IT SHOULD BE: %s: %s' % (what, json.dumps(seen)[:1500]))
    print('  ok: %s' % what, flush=True)


def write(root, path, text, add=False):
    f = root / path
    f.write_text((f.read_text('utf-8') if add else '') + text, 'utf-8')


def go(cmd, work):
    app = App(cmd, work, 'http://127.0.0.1:0')
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Files, directory=str(work / 'release')))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    app.env['VICE_VERSA_UPDATE_SERVER'] = 'http://127.0.0.1:%d' % server.server_address[1]
    try:
        print('the download itself', flush=True)
        s = app.start()
        first, u = s['version'], s['update']
        check(re.fullmatch(r'\d+\.\d+\.\d+\.\d+', first) and u['mode'] == 'install' and not u['back'], 'it knows its number', u)
        repo = re.fullmatch(r'https://github\.com/([^/]+/[^/]+)/releases', u['notes']).group(1)
        app.ask('/api/update/check', {})
        app.wait(lambda s: s['update']['status'] == 'current', 'a look that finds nothing')
        v = Versions(work, repo)

        print('a version that only changes page files', flush=True)
        page, page_name = v.make('The page says more', lambda r: write(r, 'ui/extras-live.js', '\n// tried 1\n', add=True))
        Files.asked.clear()
        app.update(page, small=True)
        check(app.state()['version'] == page, 'it is used at once')
        check(b'// tried 1' in app.ask('/extras-live.js', raw=True), 'its page is served')
        got = sum(n for name, n in Files.asked if name.startswith('files-'))
        # (a packaged build holds its Python files in a form of its own, so the first version brings all of those)
        check(got < 24 << 20, 'only what isn\'t here was downloaded (%d kB)' % (got >> 10), Files.asked)

        print('a version that changes the engine', flush=True)

        def engine(r):
            write(r, 'engine/%s.py' % PROBE, 'import sys\nopen(sys.argv[1], "w").write(__file__)\n')
            write(r, 'engine/extras_live.py', '\nTRIED = 2\n', add=True)
        good, name = v.make('The engine does more', engine)
        app.update(good, small=False)
        s = app.runs(good)
        check(s['update']['installed'] == good and s['update']['back'], 'it says that it was updated', s['update'])
        app.ask('/api/update/ok', {})
        said = work / 'probe.txt'
        subprocess.run(helper(app.cmd) + ['--mod', PROBE, str(said)], env=dict(app.env, **{livestart.RUN_ENV: name}), check=True, timeout=START)
        home = (app.data / livestart.HOME / 'versions' / name).resolve()
        check(said.is_file() and home in Path(said.read_text()).resolve().parents, 'its helper programs are its own', said.is_file() and said.read_text())

        print('closed and started again', flush=True)
        app.stop()
        app.start()
        s = app.runs(good)
        check(not s['update']['installed'], 'it still runs, and says so once')

        print('a version that can\'t load', flush=True)
        bad, _ = v.make('Broken', lambda r: write(r, 'engine/extras_live.py', '\nraise RuntimeError("broken")\n', add=True))
        app.update(bad, small=False)
        time.sleep(1)
        app.runs(good)
        u = app.look(bad)
        check(u['status'] == 'failed' and u['error'] == 'start_failed', 'it isn\'t offered as new again', u)

        print('a version that dies while it starts', flush=True)

        def dies(r):
            f = r / 'engine' / 'extras_live.py'
            f.write_text(f.read_text('utf-8').replace('\nraise RuntimeError("broken")\n', '\nos._exit(3)\n'), 'utf-8')
        dead, _ = v.make('Gone', dies)
        app.update(dead, small=False)
        for turn in range(4):                                 # the player starts it again, and again
            time.sleep(2)
            if app.state():
                break
            app.start(up=False)
            for _ in range(START):
                time.sleep(1)
                if app.state() or app.p.poll() is not None:
                    break
        app.runs(good)
        check(turn <= 2, 'the version before it runs after two dead starts')

        print('a version whose page doesn\'t work', flush=True)

        def heals(r):
            f = r / 'engine' / 'extras_live.py'
            f.write_text(f.read_text('utf-8').replace('\nos._exit(3)\n', ''), 'utf-8')
            write(r, 'ui/app.js', 'broken(')
        blank, _ = v.make('Blank', heals)
        app.update(blank, small=True)                         # the engine is the good version's again: only the page is new
        app.runs(blank)
        app.ask('/api/update/back', {'broken': True})
        time.sleep(1)
        s = app.runs(good)
        check(s['update']['latest'] != blank or s['update']['action'] != 'install' or s['update']['skip'] == blank, 'it is left', s['update'])

        print('back to the download', flush=True)
        app.ask('/api/update/back', {})
        time.sleep(1)
        now = app.wait(lambda s: s['version'] != good, 'the version before')['version']
        check(now in (page, first), 'a step back', now)
        while now != first:
            app.ask('/api/update/back', {})
            time.sleep(1)
            now = app.wait(lambda s, was=now: s['version'] != was, 'the version before that')['version']
        app.stop()
        check(app.state() is None, 'and it closes')
    except BaseException:
        print(app.tail(), flush=True)
        raise
    finally:
        if app.p and app.p.poll() is None:
            app.stop()
        server.shutdown()
        app.log.close()


def main(argv):
    if not argv:
        raise SystemExit(__doc__)
    work = Path(tempfile.mkdtemp(prefix='live-try-', dir=TEMP))
    try:
        go(argv, work)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    print('live updates work here', flush=True)


if __name__ == '__main__':
    main(sys.argv[1:])
