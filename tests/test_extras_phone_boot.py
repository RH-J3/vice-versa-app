"""Phone mode as a saved switch (extras_phone_boot.py) and the pairing code (extras_phone.py)."""
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'engine'))
import extras_phone
import extras_phone_boot as B

LAN = lambda: '192.168.1.20'


class Boot(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.d = pathlib.Path(t.name)

    def test_off_by_default(self):
        env = {}
        self.assertFalse(B.run(self.d, env, LAN))
        self.assertEqual(env, {})

    def test_on_is_the_home_network_with_a_key(self):
        c = B.save(self.d, True)
        env = {}
        self.assertTrue(B.run(self.d, env, LAN))
        self.assertEqual(env['SAVEGARAGE_ALLOW'], '127.0.0.0/8,192.168.1.0/24')
        self.assertEqual((env['SAVEGARAGE_HOST'], env['SAVEGARAGE_EXTRAS_PHONE'], env['SAVEGARAGE_EXTRAS_LAN'], env['SAVEGARAGE_TOKEN']),
                         ('0.0.0.0', '1', '192.168.1.20', c['token']))

    def test_the_key_lasts_while_it_is_on(self):
        a = B.save(self.d, True)['token']
        self.assertEqual(B.save(self.d, True)['token'], a)
        B.save(self.d, False)
        self.assertNotEqual(B.save(self.d, True)['token'], a)

    def test_off_again_takes_its_settings_back_out(self):
        B.save(self.d, True)
        env = {'OTHER': 'x'}
        B.run(self.d, env, LAN)
        B.save(self.d, False)
        self.assertFalse(B.run(self.d, env, LAN))            # the restart hands the old settings to the next start
        self.assertEqual(env, {'OTHER': 'x'})

    def test_left_alone(self):
        B.save(self.d, True)
        for env in ({'SAVEGARAGE_EXTRAS_PHONE': '1'}, {'SAVEGARAGE_HOST': '192.168.1.20'}):   # the .bat's start; a --host start
            before = dict(env)
            self.assertFalse(B.run(self.d, env, LAN))
            self.assertEqual(env, before)
        self.assertFalse(B.run(self.d, {}, lambda: None))     # no home network address
        env = {'SAVEGARAGE_TOKEN': 'a' * 40}                  # a start that came with a key keeps it
        self.assertTrue(B.run(self.d, env, LAN))
        self.assertEqual(env['SAVEGARAGE_TOKEN'], 'a' * 40)

    def test_bad_file_is_off(self):
        for text in ('{"on": true, "token": "short"}', 'not json', '[]'):
            (self.d / B.FILE).write_text(text, 'utf-8')
            self.assertFalse(B.run(self.d, {}, LAN))

    def test_firewall_rule(self):
        s = B.firewall_script("C:\\Users\\O'Brien\\ViceVersa.exe", 7283)
        self.assertIn("'C:\\Users\\O''Brien\\ViceVersa.exe'", s)
        for x in ('-Profile Private', '-LocalPort 7283', '-RemoteAddress LocalSubnet', '-Program $p'):
            self.assertIn(x, s)


class Pair(unittest.TestCase):
    def test_once(self):
        code = extras_phone.pair_new()['code']
        self.assertRegex(code, r'^[0-9]{8}$')
        self.assertTrue(extras_phone.pair_check(code[:4] + ' ' + code[4:]))      # as the page shows it
        self.assertFalse(extras_phone.pair_check(code))       # used

    def test_wrong_tries_end_it(self):
        code = extras_phone.pair_new()['code']
        wrong = '%08d' % ((int(code) + 1) % 10 ** 8)
        for _ in range(extras_phone.PAIR_TRIES):
            self.assertFalse(extras_phone.pair_check(wrong))
        self.assertFalse(extras_phone.pair_check(code))

    def test_runs_out(self):
        code = extras_phone.pair_new()['code']
        extras_phone.PAIR['until'] = 0
        self.assertFalse(extras_phone.pair_check(code))
        self.assertFalse(extras_phone.pair_check(''))


if __name__ == '__main__':
    unittest.main()
