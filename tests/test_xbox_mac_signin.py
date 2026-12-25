"""Vice Versa: Xbox cloud saves without the Xbox app (a Mac). engine/xbox_cloud/msa_broker.py signs in to Microsoft by
code and stands in for the Windows broker; these tests drive it with a scripted network, so nothing here goes online."""
import base64
import hashlib
import json
import os
import re
import sys
import threading
import unittest
import urllib.parse
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
sys.path.insert(0, str(ROOT / 'engine'))
sys.path.insert(0, str(ROOT / 'vendor'))

import test_xbox_cloud as T                            # noqa: E402
from xbox_cloud import errors, msa_broker as m          # noqa: E402
from xbox_cloud.common import ToolError                 # noqa: E402
from xbox_cloud.errors import CodedError                # noqa: E402

XUID = '2533274800000001'
SCID = '00000000-0000-0000-0000-00007952987a'
TARGET = {'name': 'Grand Theft Auto VI', 'titleId': m.GTA6_TITLE_ID, 'scid': SCID, 'pfn': 'RockstarGames.GTAVI_abc123',
          'xuid': XUID}
STORAGE = 'https://titlestorage.xboxlive.com/connectedstorage/users/xuid(%s)/scids/%s' % (XUID, SCID)


class Clock:
    def __init__(self):
        self.now = 1_800_000_000.0

    def __call__(self):
        return self.now

    def sleep(self, seconds):
        self.now += seconds


class Net:
    """A scripted Microsoft and Xbox Live: answers by URL, and keeps every request."""

    def __init__(self, polls=('authorization_pending', 'ok'), xerr=None, profile_id=XUID, storage=None):
        self.polls = list(polls)
        self.xerr = xerr
        self.profile_id = profile_id
        self.storage = storage or (lambda method, url, headers, body: (200, {'etag': '"1"', 'set-cookie': 'x=1'}, b'blob'))
        self.calls = []
        self.refreshes = 0

    def __call__(self, method, url, headers, body):
        self.calls.append((method, url, dict(headers), body))
        if url == m.CONNECT_URL:
            return 200, {}, json.dumps({'user_code': 'ABCD-1234', 'device_code': 'dev-secret', 'expires_in': 900,
                                        'interval': 1}).encode()
        if url == m.TOKEN_URL:
            form = dict(urllib.parse.parse_qsl(body.decode()))
            if form['grant_type'] == 'refresh_token':
                self.refreshes += 1
                return 200, {}, json.dumps({'access_token': 'msa-2', 'refresh_token': 'r-2', 'expires_in': 3600}).encode()
            step = self.polls.pop(0) if self.polls else 'ok'
            if step == 'ok':
                return 200, {}, json.dumps({'access_token': 'msa-1', 'refresh_token': 'r-1', 'expires_in': 3600}).encode()
            return 400, {}, json.dumps({'error': step}).encode()
        if url in (m.DEVICE_URL, m.USER_URL, m.XSTS_URL):
            if url == m.XSTS_URL and self.xerr:
                return 401, {}, json.dumps({'XErr': self.xerr}).encode()
            answer = {'Token': 'tok-' + url.split('/')[2].split('.')[0], 'NotAfter': '2030-01-01T00:00:00Z'}
            if url == m.XSTS_URL:
                answer['DisplayClaims'] = {'xui': [{'uhs': 'UHS1', 'xid': XUID, 'gtg': 'PlayerTag'}]}
            return 200, {}, json.dumps(answer).encode()
        if url == m.PROFILE_URL:
            return 200, {}, json.dumps({'profileUsers': [{'id': self.profile_id, 'settings': [
                {'id': 'Gamertag', 'value': 'PlayerTag'}]}]}).encode()
        return self.storage(method, url, headers, body)


def signed_in(net=None, clock=None):
    net = net or Net()
    clock = clock or Clock()
    s = m.MicrosoftSignIn(send=net, sleep=clock.sleep, clock=clock)
    s.start()
    s.wait()
    return s, net, clock


def verify_header(signer, header, method, url, body, authorization):
    raw = base64.b64decode(header)
    version, stamp = int.from_bytes(raw[:4], 'big'), int.from_bytes(raw[4:12], 'big')
    r, s = int.from_bytes(raw[12:44], 'big'), int.from_bytes(raw[44:76], 'big')
    payload = m.Signer.payload(method, url, body, authorization, stamp)
    return version == 1 and len(raw) == 76 and m.ecdsa_verify(signer.public, payload, r, s)


class Signing(unittest.TestCase):
    def test_rfc6979_vector(self):
        # RFC 6979 A.2.5, P-256 with SHA-256, message "sample"
        key = 0xC9AFA9D845BA75166B5C215767B1D6934E50C3DB36E89B127B8A622B120F6721
        r, s = m.ecdsa_sign(key, b'sample')
        self.assertEqual(r, 0xEFD48B2AACB6A8FD1140DD9CD45E81D69D2C877B56AAF991C34D0EA84EAF3716)
        self.assertEqual(s, 0xF7CB1C942D657C41D436C7A1B6E29F65F3E900DBB9AFF4064DC4AB2F843ACDA8)
        public = m._mul(key, m._G)
        self.assertEqual(public[0], 0x60FED4BA255A9D31C961EB74C6356D68C049B8923B61FA6CE669622E60F29FB6)
        self.assertTrue(m.ecdsa_verify(public, b'sample', r, s))
        self.assertFalse(m.ecdsa_verify(public, b'samplf', r, s))

    def test_header_signs_method_path_query_auth_and_body(self):
        signer = m.Signer()
        url = STORAGE + '/savedgames?maxItems=100'
        h = signer.sign('PUT', url, b'data', 'XBL3.0 x=U;T', unix_seconds=1_800_000_000)
        self.assertTrue(verify_header(signer, h, 'PUT', url, b'data', 'XBL3.0 x=U;T'))
        self.assertFalse(verify_header(signer, h, 'PUT', url, b'datb', 'XBL3.0 x=U;T'))
        self.assertFalse(verify_header(signer, h, 'GET', url, b'data', 'XBL3.0 x=U;T'))
        stamp = int.from_bytes(base64.b64decode(h)[4:12], 'big')
        self.assertEqual(stamp, (1_800_000_000 + 11644473600) * 10_000_000)

    def test_proof_key_is_the_signing_key(self):
        signer = m.Signer()
        key = signer.proof_key()
        x = int.from_bytes(base64.urlsafe_b64decode(key['x'] + '=='), 'big')
        y = int.from_bytes(base64.urlsafe_b64decode(key['y'] + '=='), 'big')
        self.assertEqual((x, y), signer.public)
        self.assertEqual((key['crv'], key['alg'], key['kty']), ('P-256', 'ES256', 'EC'))
        self.assertTrue(m._on_curve(signer.public))

    def test_no_new_package(self):
        text = (ROOT / 'engine/xbox_cloud/msa_broker.py').read_text('utf-8')
        self.assertNotIn('cryptography', text)
        self.assertNotIn('requests', re.findall(r'^(?:import|from) (\S+)', text, re.M))


class SignIn(unittest.TestCase):
    def test_code_then_wait_then_xbox_live_token(self):
        clock = Clock()
        net = Net(polls=['authorization_pending', 'slow_down', 'authorization_pending', 'ok'])
        s = m.MicrosoftSignIn(send=net, sleep=clock.sleep, clock=clock)
        prompt = s.start()
        self.assertEqual(prompt, {'code': 'ABCD-1234', 'url': 'https://www.microsoft.com/link', 'expiresIn': 900})
        xsts = s.wait()
        self.assertEqual((xsts['xuid'], xsts['uhs'], xsts['gamertag']), (XUID, 'UHS1', 'PlayerTag'))
        self.assertTrue(s.signed_in())
        urls = [c[1] for c in net.calls]
        self.assertEqual(urls[0], m.CONNECT_URL)
        self.assertEqual(urls.count(m.TOKEN_URL), 4)
        self.assertEqual(urls[-3:], [m.DEVICE_URL, m.USER_URL, m.XSTS_URL])
        # each Xbox Live sign-in request is signed by the device key
        for method, url, headers, body in net.calls[-3:]:
            self.assertTrue(verify_header(s.signer, headers['Signature'], method, url, body, ''), url)
        xsts_doc = json.loads(net.calls[-1][3])
        self.assertEqual(xsts_doc['Properties']['SandboxId'], 'RETAIL')
        self.assertEqual(xsts_doc['RelyingParty'], 'http://xboxlive.com')
        # slow_down made the polls further apart (1 s, then 6 s)
        self.assertGreaterEqual(clock.now - 1_800_000_000.0, 1 + 1 + 6 + 6)

    def test_cancel_expired_and_declined(self):
        for polls, code in ((['expired_token'], 'xbox_ms_code_expired'), (['access_denied'], 'xbox_ms_declined'),
                            (['invalid_grant'], 'xbox_ms_signin_failed')):
            clock = Clock()
            s = m.MicrosoftSignIn(send=Net(polls=polls), sleep=clock.sleep, clock=clock)
            s.start()
            with self.assertRaises(CodedError) as c:
                s.wait()
            self.assertEqual(c.exception.code, code)
            self.assertFalse(s.signed_in())
        clock = Clock()
        s = m.MicrosoftSignIn(send=Net(polls=['authorization_pending'] * 99), sleep=clock.sleep, clock=clock)
        s.start()
        with self.assertRaises(CodedError) as c:
            s.wait(cancelled=lambda: clock.now > 1_800_000_003)
        self.assertEqual(c.exception.code, 'xbox_signin_cancelled')
        # a code nobody used runs out by the clock
        clock = Clock()
        s = m.MicrosoftSignIn(send=Net(polls=['authorization_pending'] * 10_000), sleep=clock.sleep, clock=clock)
        s.start()
        with self.assertRaises(CodedError) as c:
            s.wait()
        self.assertEqual(c.exception.code, 'xbox_ms_code_expired')

    def test_xbox_live_refusals_have_their_own_cards(self):
        for xerr, code in (('2148916233', 'xbox_ms_no_profile'), ('2148916238', 'xbox_ms_child_account'),
                           ('2148916235', 'xbox_ms_region'), ('2148916236', 'xbox_ms_adult_check'),
                           ('1', 'xbox_ms_signin_failed')):
            clock = Clock()
            s = m.MicrosoftSignIn(send=Net(xerr=xerr), sleep=clock.sleep, clock=clock)
            s.start()
            with self.assertRaises(CodedError) as c:
                s.wait()
            self.assertEqual(c.exception.code, code)
            js = (ROOT / 'ui/app.js').read_text('utf-8')
            self.assertIn('    %s: {' % code, js)

    def test_offline_is_the_network_card(self):
        def offline(*a):
            raise OSError(65, 'No route to host')
        s = m.MicrosoftSignIn(send=offline)
        with self.assertRaises(CodedError) as c:
            s.start()
        self.assertIn(c.exception.code, ('xbox_network', 'xbox_cloud_timeout'))

    def test_token_is_kept_until_it_runs_low_and_renewed_after(self):
        s, net, clock = signed_in()
        before = len(net.calls)
        s.xsts()
        self.assertEqual(len(net.calls), before)            # cached
        clock.now += 3600                                    # the Microsoft token ran out
        s.xsts(force=True)
        self.assertEqual(net.refreshes, 1)

    def test_nothing_secret_in_repr_or_on_disk(self):
        s, net, clock = signed_in()
        for text in (repr(s), repr(s.signer)):
            for secret in ('msa-1', 'r-1', 'tok-', 'dev-secret', str(s.signer._secret)):
                self.assertNotIn(secret, text)
        text = (ROOT / 'engine/xbox_cloud/msa_broker.py').read_text('utf-8')
        self.assertIsNone(re.search(r'(?<![.\w])open\(', text))   # no file opened (urllib's opener.open is the network)
        self.assertNotIn('write_text', text)
        s.forget()
        self.assertFalse(s.signed_in())
        with self.assertRaises(CodedError):
            s.xsts()

    def test_client_id_override_is_checked(self):
        with patch.dict(os.environ, {'VV_XBOX_CLIENT_ID': 'bad id; x'}):
            self.assertEqual(m.client_id(), m.DEFAULT_CLIENT_ID)
        with patch.dict(os.environ, {'VV_XBOX_CLIENT_ID': '00000000-1111-2222-3333-444444444444'}):
            self.assertEqual(m.client_id(), '00000000-1111-2222-3333-444444444444')


class Broker(unittest.TestCase):
    def broker(self, net=None, target=TARGET):
        s, net, clock = signed_in(net)
        return m.MicrosoftBroker(target, session=s, send=net), net

    def ask(self, b, method, url, headers=None, body=b'', **more):
        return b.exchange({'command': 'http', 'method': method, 'url': url, 'headers': headers or {},
                           'body_base64': base64.b64encode(body).decode(), **more})

    def test_profile_check_and_state(self):
        b, net = self.broker()
        self.assertEqual(b.state, {'xuid': XUID, 'gamertag': 'PlayerTag', 'server_profile_verified': True, 'route': 'microsoft'})
        self.assertEqual(net.calls[-1][1], m.PROFILE_URL)
        self.assertEqual(net.calls[-1][2]['x-xbl-contract-version'], '2')

    def test_other_account_is_refused(self):
        with self.assertRaises(CodedError) as c:
            self.broker(Net(profile_id='999'))
        self.assertEqual(c.exception.code, 'xbox_account_changed')
        with self.assertRaises(CodedError) as c:
            self.broker(target={**TARGET, 'xuid': '2533274899999999'})
        self.assertEqual(c.exception.code, 'xbox_account_changed')

    def test_only_gta6(self):
        other = {**TARGET, 'scid': '00000000-0000-0000-0000-0000000004d2'}
        with self.assertRaises(ToolError):
            self.broker(target=other)

    def test_signed_storage_request_with_kept_headers_only(self):
        b, net = self.broker()
        url = STORAGE + '/savedgames/x/blob?blobType=binary'
        out = self.ask(b, 'PUT', url, {'Content-Type': 'application/octet-stream', 'Authorization': 'Bearer theirs',
                                      'Cookie': 'c=1', 'If-Match': '"1"'}, b'save')
        self.assertEqual(out['status'], 200)
        self.assertEqual(out['headers'], {'etag': '"1"'})       # set-cookie dropped
        self.assertEqual(base64.b64decode(out['body_base64']), b'blob')
        method, sent_url, headers, body = net.calls[-1]
        self.assertEqual((method, sent_url, body), ('PUT', url, b'save'))
        self.assertEqual(headers['Authorization'], 'XBL3.0 x=UHS1;tok-xsts')
        self.assertNotIn('cookie', headers)
        self.assertNotIn('authorization', headers)
        self.assertEqual(headers['if-match'], '"1"')
        self.assertTrue(verify_header(b.session.signer, headers['Signature'], 'PUT', url, b'save', headers['Authorization']))

    def test_the_windows_brokers_allowlist(self):
        b, net = self.broker()
        refused = [
            ('GET', 'https://titlestorage.xboxlive.com/connectedstorage/users/xuid(1)/scids/%s/savedgames' % SCID),
            ('GET', 'https://titlestorage.xboxlive.com/connectedstorage/users/xuid(%s)/scids/00000000-0000-0000-0000-0000000004d2' % XUID),
            ('DELETE', STORAGE + '/savedgames/x'),
            ('POST', 'https://titlehub.xboxlive.com/users/xuid(%s)/titles/titlehistory/' % XUID),
            ('GET', 'https://titlehub.xboxlive.com/users/xuid(%s)/titles/titleid(1234)/' % XUID),
            ('GET', STORAGE + '/savedgames/../../x'),
            ('GET', STORAGE + '/savedgames/%2e%2e/x'),
            ('GET', 'http://titlestorage.xboxlive.com/connectedstorage/users/xuid(%s)/scids/%s' % (XUID, SCID)),
            ('GET', 'https://user@titlestorage.xboxlive.com/connectedstorage/users/xuid(%s)/scids/%s' % (XUID, SCID)),
            ('PATCH', STORAGE + '/savedgames'),
            ('GET', 'https://login.live.com/'),
        ]
        sent = len(net.calls)
        for method, url in refused:
            with self.assertRaises(ToolError, msg=(method, url)) as c:
                self.ask(b, method, url)
            self.assertIn('/ Refused /', str(c.exception))
            self.assertIsNone(errors.native_kind(str(c.exception)))
        self.assertEqual(len(net.calls), sent)                  # none of them went out
        self.ask(b, 'DELETE', STORAGE + '/lock?lockId=1')
        self.ask(b, 'GET', 'https://titlehub.xboxlive.com/users/xuid(%s)/titles/titlehistory/decoration/scid' % XUID)

    def test_bad_headers_refused(self):
        b, net = self.broker()
        for headers in ({'Bad Name': 'x'}, {'X-Ok': 'a\r\nInjected: 1'}):
            with self.assertRaises(ToolError):
                self.ask(b, 'GET', STORAGE, headers)

    def test_force_refresh_asks_for_a_new_token(self):
        b, net = self.broker()
        before = [c[1] for c in net.calls].count(m.XSTS_URL)
        self.ask(b, 'GET', STORAGE, force_refresh=True)
        self.assertEqual([c[1] for c in net.calls].count(m.XSTS_URL), before + 1)

    def test_failures_read_like_the_windows_brokers(self):
        def timeout(*a):
            raise TimeoutError('timed out')
        b, net = self.broker(Net(storage=timeout))
        with self.assertRaises(ToolError) as c:
            self.ask(b, 'GET', STORAGE)
        self.assertIn('/ HttpSend /', str(c.exception))
        self.assertEqual(errors.native_kind(str(c.exception)), 'timeout')

        def refused(*a):
            raise ConnectionRefusedError(61, 'refused')
        b, net = self.broker(Net(storage=refused))
        with self.assertRaises(ToolError) as c:
            self.ask(b, 'GET', STORAGE)
        self.assertIn(errors.native_kind(str(c.exception)), ('unreachable', 'dropped'))

        b, net = self.broker()
        b.session.forget()
        with self.assertRaises(ToolError) as c:
            self.ask(b, 'GET', STORAGE)
        self.assertEqual(errors.native_kind(str(c.exception)), 'signin')

    def test_close_and_restart(self):
        b, net = self.broker()
        self.assertEqual(b.exchange({'command': 'close'}), {'closed': True})
        b.drop()
        with self.assertRaises(ToolError):
            self.ask(b, 'GET', STORAGE)
        b.restart()
        self.assertEqual(self.ask(b, 'GET', STORAGE)['status'], 200)
        self.assertEqual(b.loss_note(), '')


class Controller(unittest.TestCase):
    def controller(self):
        from xbox_cloud.controller import Controller as C
        c = C.__new__(C)
        c.app = SimpleNamespace(LOCK=threading.RLock(), CANCEL=threading.Event(), stages=[], logs=[])
        c.app.stage = lambda s, **kw: c.app.stages.append(s)
        c.app.log = c.app.logs.append
        c.session = None
        c.signin_code = None
        return c

    def test_route(self):
        c = self.controller()
        with patch.object(sys, 'platform', 'darwin'), patch.dict(os.environ, {}, clear=False):
            os.environ.pop('VV_XBOX_SIGNIN', None)
            self.assertEqual(c.route(), 'microsoft')
            self.assertTrue(c.supported())
        with patch.object(sys, 'platform', 'darwin'), patch.dict(os.environ, {'VV_XBOX_SIGNIN': 'xbox-app'}):
            self.assertEqual(c.route(), 'xbox-app')
        with patch.object(sys, 'platform', 'linux'), patch.dict(os.environ, {'VV_XBOX_SIGNIN': 'microsoft'}):
            self.assertEqual(c.route(), 'microsoft')
        with patch.object(sys, 'platform', 'win32'), patch.dict(os.environ, {'VV_XBOX_SIGNIN': ''}):
            self.assertEqual(c.route(), 'xbox-app')

    def test_sign_in_shows_the_code_then_clears_it(self):
        c = self.controller()
        clock = Clock()
        net = Net()
        seen = {}

        real = m.MicrosoftSignIn

        def made(**kw):
            return real(send=net, sleep=clock.sleep, clock=clock)

        def stage(s, **kw):
            c.app.stages.append(s)
            seen['code'] = dict(c.signin_code)
        c.app.stage = stage
        with patch.object(m, 'MicrosoftSignIn', side_effect=made):
            c.microsoft_sign_in()
        self.assertEqual(c.app.stages, ['xbox_signin_code'])
        self.assertEqual(seen['code']['code'], 'ABCD-1234')
        self.assertEqual(seen['code']['url'], 'https://www.microsoft.com/link')
        self.assertIsNone(c.signin_code)
        self.assertTrue(c.session.signed_in())
        self.assertNotIn('msa-1', ' '.join(map(str, c.app.logs)))

    def test_cancel_clears_the_code_and_keeps_no_session(self):
        c = self.controller()
        clock = Clock()
        net = Net(polls=['authorization_pending'] * 99)
        c.app.stage = lambda s, **kw: c.app.CANCEL.set()
        real = m.MicrosoftSignIn
        with patch.object(m, 'MicrosoftSignIn', side_effect=lambda **kw: real(send=net, sleep=clock.sleep, clock=clock)):
            with self.assertRaises(CodedError) as e:
                c.microsoft_sign_in()
        self.assertEqual(e.exception.code, 'xbox_signin_cancelled')
        self.assertIsNone(c.signin_code)
        self.assertIsNone(c.session)

    def test_broker_needs_a_sign_in(self):
        c = self.controller()
        with patch.object(sys, 'platform', 'darwin'), patch.dict(os.environ, {'VV_XBOX_SIGNIN': ''}):
            with self.assertRaises(CodedError) as e:
                c.broker_for(TARGET)
        self.assertEqual(e.exception.code, 'xbox_signin_expired')


class Page(unittest.TestCase):
    def test_start_page_and_xbox_steps_show_the_code_and_cancel(self):
        for name in ('ui/extras-start.js', 'ui/xbox-download.js'):
            js = (ROOT / name).read_text('utf-8')
            self.assertIn('https://www.microsoft.com/link', js, name)
            self.assertIn('/api/cancel', js, name)
            self.assertIn('rel="noopener', js, name)
            self.assertRegex(js, r"route\s*===\s*'microsoft'", name)

    def test_signin_card_on_the_microsoft_route(self):
        js = (ROOT / 'ui/app.js').read_text('utf-8')
        self.assertIn("raw === 'xbox_signin_expired' && ctx.route === 'microsoft'", js)


class ReadOnly(unittest.TestCase):
    """Xbox cloud storage refuses this sign-in's writes: a Mac never sends, and gives the edited saves as a file."""
    setUp, tearDown = T.CloudRoundTrips.setUp, T.CloudRoundTrips.tearDown

    def test_no_write_is_started(self):
        with patch.dict(os.environ, {'VV_XBOX_SIGNIN': 'microsoft'}):
            self.assertFalse(self.c.public()['canSend'])
            for action in ('upload', 'restore', 'putback'):
                with self.assertRaises(T.app.Fail) as e:
                    self.c.dispatch(action, {'confirmed': True})
                self.assertEqual(e.exception.code, 'xbox_ms_no_send')

    def test_the_file_goes_into_a_slot_on_windows(self):
        X = T.X
        self.c.download()
        save = self.c.saves[0]
        with patch.dict(os.environ, {'VV_XBOX_SIGNIN': 'microsoft'}), self.assertRaises(T.app.Fail) as e:
            self.c.dispatch('edited', {})
        self.assertEqual(e.exception.code, 'xbox_no_changes')
        raw = X.encode(T.story_jsav(20), T.template(X.XBOX, percent=53.46), T.KEYS)
        (self.c.batch / save['dataPath']).write_bytes(raw)
        with patch.dict(os.environ, {'VV_XBOX_SIGNIN': 'microsoft'}):
            out = self.c.dispatch('edited', {})
        self.assertEqual(out['saves'], [save['slot']])
        self.assertEqual(self.c.storage.writes, [])
        info = T.app.platform_store(out['name'], base64.b64decode(out['zip']))
        self.assertTrue(info['supported'], info)
        (self.c.batch / save['dataPath']).write_bytes((self.c.batch / save['original']).read_bytes())
        self.c.place(info['id'], 0, save['container'])
        self.assertEqual((self.c.batch / save['dataPath']).read_bytes(), raw)
        self.c.upload()
        self.assertEqual(self.c.storage.writes, [save['container']])
        self.assertEqual(self.c.transfer['status'], 'verified')


if __name__ == '__main__':
    unittest.main()
