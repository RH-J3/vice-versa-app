# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Tries "Use it from a Mac or phone" on a finished download (engine/extras_phone_boot.py):

  python3 extras-tools/pair_try.py <command that starts the download> [arguments]

It turns the switch on, waits for the restart, and comes in at this computer's own network address, which the app sees
as another device: refused without a code, let in with it, kept away from what is this computer's own, and refused again
once the switch is off. Exits with 1 at the first thing that isn't as it should be."""
import http.cookiejar
import json
import shutil
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

import live_try
from live_try import check

sys.path.insert(0, str(live_try.ROOT / 'engine'))
import extras_phone_boot


class Device:
    """A browser with cookies of its own."""

    def __init__(self, at):
        self.at = at
        self.open = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())).open

    def __call__(self, path, body=None):
        r = urllib.request.Request(self.at + path, data=None if body is None else json.dumps(body).encode(),
                                   headers={'Content-Type': 'application/json', 'Origin': self.at})
        try:
            with self.open(r, timeout=20) as f:
                return f.status, f.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()
        except OSError:
            return 0, b''


def until(fn, what):
    import time
    end = time.monotonic() + live_try.START
    while time.monotonic() < end:
        if fn():
            return
        time.sleep(0.5)
    raise SystemExit('waited too long for %s' % what)


def go(cmd, work):
    lan = extras_phone_boot.lan_address()
    check(lan, 'this computer has a network address')
    app = live_try.App(cmd, work, 'http://127.0.0.1:9')
    pc, mac = Device('http://127.0.0.1:%d' % app.port), Device('http://%s:%d' % (lan, app.port))
    try:
        app.start()
        check(mac('/')[0] == 0, 'off at first: nothing answers on the network')
        status, out = pc('/api/extras/phone', {'on': True})
        check(status == 200, 'it is turned on', out.decode())
        start = json.loads(out)['open']
        until(lambda: pc('/api/state')[0] == 403, 'the restart')
        check(pc(start)[0] == 200 and pc('/api/state')[0] == 200, 'this computer\'s own page opens again')
        check(mac('/')[0] == 403 and mac('/api/state')[0] == 403, 'another device is refused without a code')
        check(mac('/api/extras/phone', {'pair': True})[0] == 403, 'it can\'t make itself a code')
        code = json.loads(pc('/api/extras/phone', {'pair': True})[1])['code']
        check(mac('/pair')[0] == 200, 'the page for the code')
        check(mac('/pair?code=%08d' % ((int(code) + 1) % 10 ** 8))[0] == 403, 'a wrong code')
        check(mac('/pair?code=' + code)[0] == 200, 'the right code')
        s = json.loads(mac('/api/state')[1])
        check(bool(s['xboxCloud'].get('supported')) is (sys.platform == 'win32'), 'it sees the Xbox part as this computer does', s['xboxCloud'])
        check(mac('/api/quit', {})[0] == 403 and mac('/api/extras/phone', {'on': False})[0] == 403, 'the switch and Quit stay here')
        check(Device(mac.at)('/pair?code=' + code)[0] == 403, 'the code works once')
        check(pc('/api/extras/phone', {'on': False})[0] == 200, 'it is turned off')
        until(lambda: app.state() is not None, 'the restart')
        check(mac('/api/state')[0] == 0, 'nothing answers on the network any more')
    except BaseException:
        print(app.tail(), flush=True)
        raise
    finally:
        try:
            pc('/api/quit', {})
        finally:
            app.stop()
            app.log.close()


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    work = Path(tempfile.mkdtemp(prefix='pair-try-', dir=live_try.TEMP))
    try:
        go(sys.argv[1:], work)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    print('another device can use this one', flush=True)
