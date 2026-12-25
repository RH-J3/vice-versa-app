# Vice Versa: Xbox cloud saves without the Xbox app (Mac and Linux). GNU GPL v3; see LICENSE.
"""Microsoft sign-in for Xbox cloud saves where there is no Xbox app: a Mac, Linux, or Windows by choice.

Save Garage's own route (native_bridge.py) borrows the Windows Xbox app's sign-in, so it only works on Windows. This one
signs in the way a TV or console app does: Vice Versa shows a short code, the player opens microsoft.com/link in any
browser, signs in to Microsoft there and types the code. Vice Versa never sees the password.

What it does with that sign-in, and nothing else:
- Microsoft's device code sign-in (login.live.com) gives an access token for Xbox Live, held in this process's memory.
- A key pair made for this run (P-256, in memory) proves this computer to Xbox Live (device.auth.xboxlive.com), and the
  account's user token and that device token become one Xbox Live token (xsts.auth.xboxlive.com). That is the same kind
  of token the Windows broker gets from the Xbox app: an account and a device, no title.
- MicrosoftBroker answers the same requests as the Windows broker, under the same allowlist (native_storage_broker.ps1):
  the profile check, this account's Title Hub history and GTA VI's own entry (GETs only), and GTA VI's own Connected
  Storage for this account. Anything else is refused before it is signed.
No token, key, code or password is written to disk or to the log. Closing Vice Versa forgets the sign-in.

The sign-in steps follow Microsoft's public OAuth 2.0 device code flow and the Xbox Live token exchange as used by
xbox-cloud-save-downloader (MIT), which reads Xbox cloud saves the same way. This token reads only: Xbox cloud
storage refuses its writes (the lock answers HTTP 403, code 2016, "platform restriction policies"), so the controller
never sends on this route."""
from __future__ import annotations

import base64
import hashlib
import hmac
import http.client
import json
import os
import re
import secrets
import ssl
import struct
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

from .common import ToolError, require_gta6, target_metadata
from .errors import CodedError, socket_kind

# Microsoft's public client for Xbox Live sign-in by device code (the one xbox-cloud-save-downloader uses). A player
# who registers their own Microsoft app can put its ID in VV_XBOX_CLIENT_ID instead.
DEFAULT_CLIENT_ID = '0000000048183522'
SCOPE = 'service::user.auth.xboxlive.com::MBI_SSL'
CONNECT_URL = 'https://login.live.com/oauth20_connect.srf'
TOKEN_URL = 'https://login.live.com/oauth20_token.srf'
DEVICE_URL = 'https://device.auth.xboxlive.com/device/authenticate'
USER_URL = 'https://user.auth.xboxlive.com/user/authenticate'
XSTS_URL = 'https://xsts.auth.xboxlive.com/xsts/authorize'
PROFILE_URL = 'https://profile.xboxlive.com/users/me/profile/settings?settings=Gamertag'
# The page the player opens. Always this one, whatever an answer says: the page shows it as a plain link.
LINK_PAGE = 'https://www.microsoft.com/link'

ZERO_SCID = '00000000-0000-0000-0000-000000000000'
GTA6_SCID_SUFFIX = '7952987a'
GTA6_TITLE_ID = '2035456122'
STRIPPED = {'authorization', 'signature', 'host', 'content-length', 'cookie'}
KEPT = ('etag', 'x-xbl-lock-ext', 'retry-after', 'x-err', 'x-ms-error-code', 'date', 'ms-cv', 'content-type')
TIMEOUT = 30
MAX_RESPONSE = 64 * 1024 * 1024
LEEWAY = 120                                    # renew a token this many seconds before it runs out

# Xbox Live's own reasons for refusing a sign-in (XErr), with the code the page explains
XERR_CODES = {
    '2148916233': 'xbox_ms_no_profile',         # a Microsoft account with no Xbox profile yet
    '2148916235': 'xbox_ms_region',             # Xbox Live isn't offered in the account's country
    '2148916236': 'xbox_ms_adult_check',        # an adult check (South Korea) is due
    '2148916237': 'xbox_ms_adult_check',
    '2148916238': 'xbox_ms_child_account',      # a child account: an adult has to add it to a family first
}


def client_id():
    value = (os.environ.get('VV_XBOX_CLIENT_ID') or '').strip()
    return value if re.fullmatch(r'[A-Za-z0-9-]{8,64}', value) else DEFAULT_CLIENT_ID


def filetime(unix_seconds=None):
    """Now as a Windows FILETIME (100 ns steps since 1601), as Xbox Live's request signature wants it."""
    seconds = int(time.time() if unix_seconds is None else unix_seconds)
    return (seconds + 11644473600) * 10_000_000


def _b64url(data):
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode('ascii')


# P-256 (secp256r1) in plain Python: Vice Versa adds no package for this route, and one signature per request is quick
# enough. Affine points as (x, y), None for the point at infinity; signatures with RFC 6979 nonces (no randomness needed).
_P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff
_A = _P - 3
_B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b
_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
_G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296,
      0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5)


def _on_curve(pt):
    x, y = pt
    return (y * y - (x * x * x + _A * x + _B)) % _P == 0


def _jacobian_double(X, Y, Z):
    if not Y:
        return 0, 1, 0
    YY = Y * Y % _P
    S = 4 * X * YY % _P
    ZZ = Z * Z % _P
    M = (3 * X * X + _A * ZZ * ZZ) % _P
    X3 = (M * M - 2 * S) % _P
    return X3, (M * (S - X3) - 8 * YY * YY) % _P, 2 * Y * Z % _P


def _jacobian_add(X1, Y1, Z1, X2, Y2, Z2):
    if not Z1:
        return X2, Y2, Z2
    if not Z2:
        return X1, Y1, Z1
    Z1Z1, Z2Z2 = Z1 * Z1 % _P, Z2 * Z2 % _P
    U1, U2 = X1 * Z2Z2 % _P, X2 * Z1Z1 % _P
    S1, S2 = Y1 * Z2 * Z2Z2 % _P, Y2 * Z1 * Z1Z1 % _P
    if U1 == U2:
        return _jacobian_double(X1, Y1, Z1) if S1 == S2 else (0, 1, 0)
    H, R = (U2 - U1) % _P, (S2 - S1) % _P
    HH = H * H % _P
    HHH = H * HH % _P
    V = U1 * HH % _P
    X3 = (R * R - HHH - 2 * V) % _P
    return X3, (R * (V - X3) - S1 * HHH) % _P, H * Z1 * Z2 % _P


def _mul(k, pt):
    """k * pt (double and add, from the top bit)."""
    acc = (0, 1, 0)
    for bit in bin(k % _N)[2:]:
        acc = _jacobian_double(*acc)
        if bit == '1':
            acc = _jacobian_add(*acc, pt[0], pt[1], 1)
    X, Y, Z = acc
    if not Z:
        return None
    zi = pow(Z, -1, _P)
    zi2 = zi * zi % _P
    return X * zi2 % _P, Y * zi2 * zi % _P


def _add(p1, p2):
    if p1 is None:
        return p2
    if p2 is None:
        return p1
    X, Y, Z = _jacobian_add(p1[0], p1[1], 1, p2[0], p2[1], 1)
    if not Z:
        return None
    zi = pow(Z, -1, _P)
    return X * zi * zi % _P, Y * zi * zi * zi % _P


def _bits2int(data):
    return int.from_bytes(data, 'big') >> max(0, len(data) * 8 - 256)


def _rfc6979_nonces(secret, digest):
    """RFC 6979 section 3.2 with HMAC-SHA256: the nonces for this key and message, in order."""
    x = secret.to_bytes(32, 'big')
    h = (_bits2int(digest) % _N).to_bytes(32, 'big')
    V, K = b'\x01' * 32, b'\x00' * 32
    K = hmac.new(K, V + b'\x00' + x + h, hashlib.sha256).digest()
    V = hmac.new(K, V, hashlib.sha256).digest()
    K = hmac.new(K, V + b'\x01' + x + h, hashlib.sha256).digest()
    V = hmac.new(K, V, hashlib.sha256).digest()
    while True:
        V = hmac.new(K, V, hashlib.sha256).digest()
        k = _bits2int(V)
        if 0 < k < _N:
            yield k
        K = hmac.new(K, V + b'\x00', hashlib.sha256).digest()
        V = hmac.new(K, V, hashlib.sha256).digest()


def ecdsa_sign(secret, message):
    """(r, s), an ECDSA P-256 / SHA-256 signature of message."""
    digest = hashlib.sha256(message).digest()
    z = _bits2int(digest) % _N
    for k in _rfc6979_nonces(secret, digest):
        point = _mul(k, _G)
        r = point[0] % _N if point else 0
        if not r:
            continue
        s = pow(k, -1, _N) * (z + r * secret) % _N
        if s:
            return r, s


def ecdsa_verify(public, message, r, s):
    """True when (r, s) is a good ECDSA P-256 / SHA-256 signature of message by the key whose point is public."""
    if not (0 < r < _N and 0 < s < _N) or not _on_curve(public):
        return False
    z = _bits2int(hashlib.sha256(message).digest()) % _N
    w = pow(s, -1, _N)
    point = _add(_mul(z * w % _N, _G), _mul(r * w % _N, public))
    return point is not None and point[0] % _N == r


class Signer:
    """A P-256 key made for this run, held in memory only. It proves the device to Xbox Live and signs each request."""

    def __init__(self, secret=None):
        self._secret = secret or (secrets.randbelow(_N - 1) + 1)
        self.public = _mul(self._secret, _G)

    def proof_key(self):
        x, y = self.public
        return {'crv': 'P-256', 'alg': 'ES256', 'use': 'sig', 'kty': 'EC',
                'x': _b64url(x.to_bytes(32, 'big')), 'y': _b64url(y.to_bytes(32, 'big'))}

    @staticmethod
    def payload(method, url, body, authorization, stamp):
        p = urllib.parse.urlsplit(url)
        path = (p.path or '/') + ('?' + p.query if p.query else '')
        return b''.join([struct.pack('>I', 1), b'\0', struct.pack('>Q', stamp), b'\0', method.upper().encode('ascii'), b'\0',
                         path.encode('utf-8'), b'\0', (authorization or '').encode('utf-8'), b'\0', body or b'', b'\0'])

    def sign(self, method, url, body=b'', authorization='', unix_seconds=None):
        """The Signature header for one request: version 1, the time, and an ECDSA P-256 / SHA-256 signature (r || s)."""
        stamp = filetime(unix_seconds)
        r, s = ecdsa_sign(self._secret, self.payload(method, url, body, authorization, stamp))
        return base64.b64encode(struct.pack('>IQ', 1, stamp) + r.to_bytes(32, 'big') + s.to_bytes(32, 'big')).decode('ascii')

    def __repr__(self):
        return '<Signer P-256>'


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def https(method, url, headers, body, timeout=TIMEOUT):
    """One HTTPS request: TLS verified, no proxy, no cookies, no redirects. (status, lower-case headers, body)."""
    if not url.startswith('https://'):
        raise ToolError('Refused an unexpected Xbox address')
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect(),
                                         urllib.request.HTTPSHandler(context=ssl.create_default_context()))
    req = urllib.request.Request(url, data=body if body else (b'' if method in ('POST', 'PUT') else None),
                                 headers=headers or {}, method=method)
    try:
        with opener.open(req, timeout=timeout) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read(MAX_RESPONSE + 1)[:MAX_RESPONSE]
    except urllib.error.HTTPError as e:
        with e:
            return e.code, {k.lower(): v for k, v in (e.headers.items() if e.headers else ())}, e.read(65536)


def _json(body):
    try:
        value = json.loads(body or b'{}')
    except ValueError:
        return {}
    return value if isinstance(value, dict) else {}


def _clean(text, limit=120):
    """Words from an answer, safe for the job log: no address, nothing that could be a token, one short line."""
    text = re.sub(r'https?://\S+|eyJ[A-Za-z0-9_.-]+|[A-Za-z0-9_+/=-]{32,}', '[redacted]', str(text or ''))
    return re.sub(r'\s+', ' ', text).strip()[:limit]


def _until(value, fallback):
    """An Xbox token's NotAfter (ISO 8601) as a Unix time; `fallback` when it can't be read."""
    from datetime import datetime
    try:
        text = re.sub(r'(\.\d{6})\d*', r'\1', str(value)).replace('Z', '+00:00')
        return datetime.fromisoformat(text).timestamp()
    except (TypeError, ValueError):
        return fallback


class MicrosoftSignIn:
    """One player's Microsoft sign-in, in memory, for as long as Vice Versa runs (or until the next sign-in)."""

    def __init__(self, *, send=https, sleep=time.sleep, clock=time.time, signer=None):
        self.send, self.sleep, self.clock = send, sleep, clock
        self.client_id = client_id()
        self.signer = signer or Signer()
        self.device_id = '{%s}' % uuid.uuid4()
        self.serial = '{%s}' % uuid.uuid4()
        self._prompt = None
        self._msa = None                        # {'access', 'refresh', 'until'}
        self._xsts = None                       # {'token', 'uhs', 'xuid', 'gamertag', 'until'}
        self._lock = threading.Lock()

    def __repr__(self):                         # never a token, a code or a key
        return '<MicrosoftSignIn %s>' % ('signed in' if self._msa else 'not signed in')

    # -- the network, with its failures as the page's codes --------------------------------------------------------------
    def _call(self, what, method, url, headers, body):
        try:
            return self.send(method, url, headers, body)
        except (OSError, http.client.HTTPException) as e:
            kind = socket_kind(e)
            code = {'timeout': 'xbox_cloud_timeout'}.get(kind, 'xbox_network')
            raise CodedError(code, '%s: %s (%s)' % (what, kind, type(e).__name__)) from None

    def _form(self, what, url, fields):
        headers = {'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json'}
        status, _, body = self._call(what, 'POST', url, headers, urllib.parse.urlencode(fields).encode())
        return status, _json(body)

    def _xbox(self, what, url, document):
        body = json.dumps(document, separators=(',', ':')).encode()
        headers = {'Content-Type': 'application/json', 'Accept': 'application/json', 'x-xbl-contract-version': '1',
                   'Signature': self.signer.sign('POST', url, body)}
        status, answer_headers, raw = self._call(what, 'POST', url, headers, body)
        answer = _json(raw)
        if status != 200 or not isinstance(answer.get('Token'), str):
            xerr = str(answer.get('XErr') or answer_headers.get('x-err') or '')
            code = XERR_CODES.get(xerr, 'xbox_service_busy' if status == 429 or status >= 500 else 'xbox_ms_signin_failed')
            raise CodedError(code, '%s: HTTP %s%s' % (what, status, ', XErr ' + _clean(xerr, 12) if xerr else ''))
        return answer

    # -- step 1: the code the player types at microsoft.com/link ------------------------------------------------------
    def start(self):
        """Asks Microsoft for a sign-in code. Returns {'code', 'url', 'expiresIn'} for the page."""
        status, answer = self._form('Microsoft sign-in code', CONNECT_URL,
                                    {'client_id': self.client_id, 'scope': SCOPE, 'response_type': 'device_code'})
        code, device = answer.get('user_code'), answer.get('device_code')
        if status != 200 or not isinstance(code, str) or not isinstance(device, str) \
                or not re.fullmatch(r'[A-Za-z0-9-]{4,16}', code):
            raise CodedError('xbox_ms_signin_failed', 'Microsoft sign-in code: HTTP %s %s' % (status, _clean(answer.get('error'), 40)))
        try:
            expires = max(60, min(int(answer.get('expires_in', 900)), 3600))
            interval = max(1, min(int(answer.get('interval', 5)), 30))
        except (TypeError, ValueError):
            expires, interval = 900, 5
        self._prompt = {'device': device, 'until': self.clock() + expires, 'interval': interval}
        return {'code': code, 'url': LINK_PAGE, 'expiresIn': expires}

    # -- step 2: wait while the player signs in, then make the Xbox Live token ----------------------------------------
    def wait(self, cancelled=lambda: False):
        """Asks Microsoft every few seconds whether the player signed in with the code. Ends with the Xbox Live token, or
        a CodedError: xbox_signin_cancelled (Cancel), xbox_ms_code_expired, xbox_ms_declined, xbox_ms_signin_failed."""
        prompt = self._prompt
        if not prompt:
            raise CodedError('xbox_ms_signin_failed', 'no sign-in code was asked for')
        interval = prompt['interval']
        while True:
            for _ in range(interval * 4):           # a quarter second at a time, so Cancel is quick
                if cancelled():
                    self._prompt = None
                    raise CodedError('xbox_signin_cancelled', 'Microsoft sign-in cancelled')
                self.sleep(0.25)
            if self.clock() >= prompt['until']:
                self._prompt = None
                raise CodedError('xbox_ms_code_expired', 'the sign-in code ran out before it was used')
            status, answer = self._form('Microsoft sign-in', TOKEN_URL, {
                'client_id': self.client_id, 'grant_type': 'urn:ietf:params:oauth:grant-type:device_code',
                'device_code': prompt['device']})
            if status == 200 and isinstance(answer.get('access_token'), str):
                self._prompt = None
                self._keep_msa(answer)
                return self.xsts(force=True)
            error = str(answer.get('error') or '')
            if error == 'authorization_pending':
                continue
            if error == 'slow_down':
                interval = min(interval + 5, 30)
                continue
            self._prompt = None
            if error == 'expired_token':
                raise CodedError('xbox_ms_code_expired', 'the sign-in code ran out before it was used')
            if error in ('access_denied', 'authorization_declined', 'declined'):
                raise CodedError('xbox_ms_declined', 'the sign-in was declined on the Microsoft page')
            raise CodedError('xbox_ms_signin_failed', 'Microsoft sign-in: HTTP %s %s' % (status, _clean(error, 40)))

    def _keep_msa(self, answer):
        try:
            seconds = int(answer.get('expires_in', 3600))
        except (TypeError, ValueError):
            seconds = 3600
        refresh = answer.get('refresh_token')
        self._msa = {'access': answer['access_token'],
                     'refresh': refresh if isinstance(refresh, str) else (self._msa or {}).get('refresh'),
                     'until': self.clock() + seconds}

    def signed_in(self):
        return self._msa is not None

    def forget(self):
        """Drops every token and the device key's use: the next request needs a new sign-in."""
        with self._lock:
            self._prompt = self._msa = self._xsts = None

    def _renew_msa(self):
        refresh = (self._msa or {}).get('refresh')
        if not refresh:
            raise CodedError('xbox_signin_expired', 'the Microsoft sign-in ran out; sign in again')
        status, answer = self._form('Microsoft sign-in renewal', TOKEN_URL, {
            'client_id': self.client_id, 'grant_type': 'refresh_token', 'refresh_token': refresh, 'scope': SCOPE})
        if status != 200 or not isinstance(answer.get('access_token'), str):
            raise CodedError('xbox_signin_expired', 'Microsoft sign-in renewal: HTTP %s %s' % (status, _clean(answer.get('error'), 40)))
        self._keep_msa(answer)

    def xsts(self, force=False):
        """The Xbox Live token (account and device), renewed when it is close to running out or when `force`."""
        with self._lock:
            if self._msa is None:
                raise CodedError('xbox_signin_expired', 'not signed in to Microsoft')
            now = self.clock()
            if not force and self._xsts and self._xsts['until'] - LEEWAY > now:
                return dict(self._xsts)
            if self._msa['until'] - LEEWAY <= now:
                self._renew_msa()
            device = self._xbox('Xbox device sign-in', DEVICE_URL, {
                'RelyingParty': 'http://auth.xboxlive.com', 'TokenType': 'JWT',
                'Properties': {'AuthMethod': 'ProofOfPossession', 'Id': self.device_id, 'DeviceType': 'Win32',
                               'SerialNumber': self.serial, 'Version': '0.0.0', 'ProofKey': self.signer.proof_key()}})
            user = self._xbox('Xbox user sign-in', USER_URL, {
                'RelyingParty': 'http://auth.xboxlive.com', 'TokenType': 'JWT',
                'Properties': {'AuthMethod': 'RPS', 'SiteName': 'user.auth.xboxlive.com', 'RpsTicket': 't=' + self._msa['access']}})
            xsts = self._xbox('Xbox Live sign-in', XSTS_URL, {
                'RelyingParty': 'http://xboxlive.com', 'TokenType': 'JWT',
                'Properties': {'SandboxId': 'RETAIL', 'UserTokens': [user['Token']], 'DeviceToken': device['Token']}})
            claims = ((xsts.get('DisplayClaims') or {}).get('xui') or [{}])[0]
            uhs, xuid = str(claims.get('uhs') or ''), str(claims.get('xid') or '')
            if not re.fullmatch(r'[A-Za-z0-9]{1,64}', uhs) or not re.fullmatch(r'\d{1,20}', xuid):
                raise CodedError('xbox_ms_signin_failed', 'Xbox Live sign-in: the answer named no account')
            self._xsts = {'token': xsts['Token'], 'uhs': uhs, 'xuid': xuid, 'gamertag': str(claims.get('gtg') or ''),
                          'until': _until(xsts.get('NotAfter'), now + 3600)}
            return dict(self._xsts)

    @staticmethod
    def authorization(xsts):
        return 'XBL3.0 x=%s;%s' % (xsts['uhs'], xsts['token'])


def allowed(target, method, url):
    """None when the Windows broker would send this request for this account and game, else why not (its words)."""
    if not isinstance(url, str) or re.search(r'[\\#\s]', url):
        return 'Broker target outside confirmed account/title'
    path = url.split('?', 1)[0]
    if re.search(r'(?i)\.\.|%2e|%2f|%5c|%00', path) or '//' in path[8:]:
        return 'Broker target outside confirmed account/title'
    p = urllib.parse.urlsplit(url)
    if p.scheme != 'https' or '@' in p.netloc or p.port not in (None, 443):
        return 'Broker target outside confirmed account/title'
    xuid, scid = target['xuid'], target['scid']
    storage = 'https://titlestorage.xboxlive.com/connectedstorage/users/xuid(%s)/scids/%s' % (xuid, scid)
    history = 'https://titlehub.xboxlive.com/users/xuid(%s)/titles/titlehistory/' % xuid
    lookup = 'https://titlehub.xboxlive.com/users/xuid(%s)/titles/titleid(%s)/' % (xuid, GTA6_TITLE_ID)
    discovery = method == 'GET' and (url.startswith(history) or url.startswith(lookup))
    is_storage = scid != ZERO_SCID and (url == storage or url.startswith(storage + '/') or url.startswith(storage + '?'))
    if not (discovery or is_storage):
        return 'Broker target outside confirmed account/title'
    if method not in ('GET', 'POST', 'PUT', 'DELETE'):
        return 'Unsupported broker HTTP method'
    if method == 'DELETE' and not url.startswith(storage + '/lock?'):
        return 'Only lock release DELETE is permitted'
    return None


class MicrosoftBroker:
    """Takes the place of native_bridge.NativeBroker where there is no Xbox app: the same exchange() requests and
    answers, signed here with the Microsoft sign-in, under the same allowlist."""
    route = 'microsoft'

    def __init__(self, target=None, *, session, send=https):
        if target:
            self.target = require_gta6(target_metadata(target))
            if not self.target['xuid']:
                raise ToolError('Native broker requires a confirmed account XUID')
        else:   # sign-in: the profile and Title Hub only
            self.target = {'xuid': '', 'scid': ZERO_SCID, 'pfn': ''}
        scid = str(self.target['scid']).lower()
        if not re.fullmatch(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', scid) \
                or (scid != ZERO_SCID and not scid.endswith(GTA6_SCID_SUFFIX)):
            raise ToolError('Only GTA VI cloud storage is permitted')
        self.target['scid'] = scid
        if not session or not session.signed_in():
            raise CodedError('xbox_signin_expired', 'not signed in to Microsoft')
        self.session, self.send = session, send
        self.state = {}
        self.stream = None
        self.dropped = False
        self.restarts = 0
        self.pid = None
        self.used = None
        self._start()

    def _start(self):
        xsts = self.session.xsts()
        if self.target['xuid'] and xsts['xuid'] != self.target['xuid']:
            raise CodedError('xbox_account_changed', 'Microsoft sign-in account mismatch')
        self.target['xuid'] = xsts['xuid']
        self._check_profile()
        self.stream = True                      # open (NativeIdentity.validate looks for a link)
        self.dropped = False
        self.used = time.monotonic()

    def _check_profile(self):
        """The first signed request, as the Windows broker's: Xbox Live must accept the sign-in for this account."""
        reply = None
        for attempt in range(3):
            reply = self._signed('GET', PROFILE_URL, {'x-xbl-contract-version': '2', 'accept': 'application/json'},
                                 b'', force=attempt > 0 and reply is not None and reply[0] in (401, 403))
            if reply[0] == 200:
                break
            if not (reply[0] in (401, 403) or reply[0] == 429 or reply[0] >= 500):
                break
            self.session.sleep(2 * (attempt + 1))
        status, _, body = reply
        if status != 200:
            raise CodedError('xbox_service_busy' if status == 429 or status >= 500 else 'xbox_profile_check_failed',
                             'Native server profile verification failed: HTTP %s' % status)
        users = _json(body).get('profileUsers') or [{}]
        user = users[0] if isinstance(users[0], dict) else {}
        if str(user.get('id') or '') != self.target['xuid']:
            raise CodedError('xbox_account_changed', 'Native profile identity mismatch')
        tag = next((str(s.get('value')) for s in user.get('settings') or [] if isinstance(s, dict) and s.get('id') == 'Gamertag'), '')
        self.state = {'xuid': self.target['xuid'], 'gamertag': tag or self.session.xsts().get('gamertag', ''),
                      'server_profile_verified': True, 'route': 'microsoft'}

    def _signed(self, method, url, headers, body, force=False):
        xsts = self.session.xsts(force=force)
        auth = MicrosoftSignIn.authorization(xsts)
        out = {k: v for k, v in headers.items() if k.lower() not in STRIPPED}
        out['Authorization'] = auth
        out['Signature'] = self.session.signer.sign(method, url, body, auth)
        status, answer, raw = self.send(method, url, out, body)
        return status, answer, raw

    def exchange(self, payload):
        if payload.get('command') == 'close':
            return {'closed': True}
        if self.stream is None:
            raise ToolError('Native broker connection is closed')
        method = str(payload.get('method') or '').upper()
        url = str(payload.get('url') or '')
        why = allowed(self.target, method, url)
        if why:
            raise ToolError('Native request failed: 0x80131501 / Refused / RuntimeException / ' + why)
        headers = {}
        for name, value in (payload.get('headers') or {}).items():
            name, value = str(name), str(value)
            if not re.fullmatch(r"[A-Za-z0-9!#$%&'*+.^_`|~-]{1,64}", name) or re.search(r'[\r\n\x00]', value):
                raise ToolError('Native request failed: 0x80131501 / Refused / RuntimeException / Bad header')
            if name.lower() not in STRIPPED:    # the sign-in's own headers are set below, as the Windows broker does
                headers[name.lower()] = value
        try:
            body = base64.b64decode(payload.get('body_base64') or '', validate=True)
        except ValueError:
            raise ToolError('Native request failed: 0x80131501 / Refused / RuntimeException / Bad body') from None
        try:
            xsts = self.session.xsts(force=payload.get('force_refresh') is True)
        except CodedError as e:
            raise ToolError('Native request failed: 0x00000000 / GetNativeCredentials / CodedError / ' + e.code) from None
        auth = MicrosoftSignIn.authorization(xsts)
        headers['Authorization'] = auth
        headers['Signature'] = self.session.signer.sign(method, url, body, auth)
        try:
            status, answer, raw = self.send(method, url, headers, body)
        except (OSError, http.client.HTTPException) as e:
            inner = getattr(e, 'reason', None)
            inner = inner if isinstance(inner, BaseException) else e
            number = getattr(inner, 'errno', None)
            kind = socket_kind(e)
            words = {'timeout': 'timed out', 'unreachable': 'unable to connect'}.get(kind, 'connection lost')
            raise ToolError('Native request failed: 0x00000000 / HttpSend / %s / %s%s' % (
                type(inner).__name__, words, ' [socket %d]' % number if isinstance(number, int) else '')) from None
        self.used = time.monotonic()
        kept = {k: str(v) for k, v in answer.items() if k in KEPT}
        return {'status': int(status), 'headers': kept, 'body_base64': base64.b64encode(raw or b'').decode()}

    # the Windows broker's lifecycle, for Transport and the controller
    def drop(self):
        self.stream = None
        self.dropped = True

    def restart(self):
        self.restarts += 1
        try:
            self._start()
        except BaseException:
            self.dropped = True
            raise

    def loss_note(self):
        return ''

    def close(self):
        self.stream = None
        self.dropped = False
