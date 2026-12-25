# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Phone mode: use the Extras page from a phone on the home Wi-Fi while the PC runs Save Garage.

Off unless SAVEGARAGE_EXTRAS_PHONE=1 (the start screen's switch, extras_phone_boot.py, or scripts/extras_phone.bat). Then, and only with a session token
(SAVEGARAGE_TOKEN, required), a device on the allowed home network that carries the token cookie is treated like this
computer for the editor and for the Xbox steps that need no window on the PC: sign-in check, download, open in the
editor, send, list backups, put a backup back, leave. Never from the phone: the /api/local-* file routes, workers, the
Xbox app window, folder pickers, the PS5 file routes, updates and quit.

Upstream, a device other than this computer can use the editor but is shut out while an Xbox download is open
(app.py _local_only, localEdit); this lifts that for the token-carrying phone only.
"""
import hmac
import ipaddress
import os
import secrets
import threading
import time

ON = os.environ.get('SAVEGARAGE_EXTRAS_PHONE') == '1'
LAN = os.environ.get('SAVEGARAGE_EXTRAS_LAN', '').strip()
XBOX_OK = {'signin', 'confirm', 'download', 'editor', 'upload', 'backups', 'restore', 'putback', 'leave'}
NEVER_PREFIX = ('/api/local-', '/api/worker/', '/api/xbox/', '/api/update/', '/api/mymods/hq')
NEVER = {'/api/open-history', '/api/recover-slot', '/api/offline-backups', '/api/open-backup-slot', '/api/quit',
         '/api/firewall/disable', '/api/extras/phone', '/api/signout'}


def _lan():
    try:
        ip = ipaddress.ip_address(LAN)
    except ValueError:
        return None
    return LAN if ip.is_private and not ip.is_loopback else None


def extra_hosts():
    """The PC's home network address, as a Host the page may be asked for (app.py OK_HOSTS)."""
    h = _lan() if ON else None
    return [h] if h else []


def never(path):
    """What stays with the PC itself: refused to every other device, paired or not (app.py _local_only)."""
    return path != '/api/update/ok' and (path.startswith(NEVER_PREFIX) or path in NEVER)


def phone_ok(client, path, method, allow_nets, token_set, has_token):
    """Whether this request is the phone, to be treated like this computer. has_token: a function (the cookie check)."""
    if not (ON and token_set) or client.is_loopback or not client.is_private:
        return False
    if not any(client in n for n in allow_nets) or not has_token():
        return False
    if never(path):
        return False
    if method == 'POST' and path.startswith('/api/outfit-art'):
        return False
    if path.startswith('/api/xbox-cloud/'):
        return path[len('/api/xbox-cloud/'):] in XBOX_OK
    return True


def away(client):
    """Whether this address (as text) is another device in phone mode: it isn't told about updates, as it can't do them."""
    return ON and not ipaddress.ip_address(client).is_loopback


def link(port, token):
    h = _lan()
    if not (ON and token and h):
        return {'on': False, 'reason': 'off' if not ON else 'no_token' if not token else 'no_lan'}
    return {'on': True, 'url': 'http://%s:%d/?sg_token=%s&extras=1' % (h, port, token), 'host': h, 'port': port}


# ---------------------------------------------------------------- pairing: a short code instead of typing the key
# The key is 64 characters. The PC's page shows an 8-digit code instead (good for 10 minutes, one device, 5 wrong
# tries); the Mac or phone opens http://<the PC's address>:<port>/pair, types it and gets the key as its cookie.
PAIR = {'code': '', 'until': 0.0, 'tries': 0}
PAIR_LOCK = threading.Lock()
PAIR_SECONDS, PAIR_TRIES = 600, 5
PAIR_PAGE = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vice Versa: pair this device</title><style>:root{color-scheme:light dark}body{font:18px system-ui;max-width:26em;margin:3em auto;padding:0 1em}
h1{font-size:24px}input{font:28px ui-monospace,monospace;width:9em;max-width:100%%;padding:.3em;box-sizing:border-box}button{font:18px system-ui;padding:.6em 1.2em;margin-top:.8em;display:block}</style>
<h1>Pair this device</h1>%s<p>Type the 8 digits Vice Versa shows on your PC, under <b>Use it from a Mac or phone</b>.</p>
<form method="get" action="/pair"><input name="code" aria-label="8-digit code" inputmode="numeric" autocomplete="off" maxlength="9" autofocus required>
<button type="submit">Pair</button></form></html>"""


def pair_new():
    with PAIR_LOCK:
        PAIR.update(code='%08d' % secrets.randbelow(10 ** 8), until=time.time() + PAIR_SECONDS, tries=0)
        return {'code': PAIR['code'], 'seconds': PAIR_SECONDS}


def pair_check(code):
    """True once for the code now shown; a wrong try counts, and the fifth ends the code."""
    with PAIR_LOCK:
        if not PAIR['code'] or time.time() > PAIR['until']:
            PAIR['code'] = ''
            return False
        ok = hmac.compare_digest(str(code).replace(' ', '').encode('utf-8', 'replace'), PAIR['code'].encode())
        PAIR['tries'] += 1
        if ok or PAIR['tries'] >= PAIR_TRIES:
            PAIR['code'] = ''
        return ok


def pair_page(wrong=False):
    return (PAIR_PAGE % ('<p role="alert"><b>That code is not right, or it ran out.</b> Make a new one on the PC.</p>' if wrong else '')).encode()
