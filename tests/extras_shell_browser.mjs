// EXTRAS: the redesigned frame and home page of this unofficial version (ui/extras-nav.js, ui/extras-home.js) in headless
// Chromium, for tests/test_extras_shell.py. It presses every way into a section on a laptop and a phone and prints what
// happened as JSON; the checks are in the Python test. The save is SYNTHETIC (made-up values, no account, no ID).
//   node tests/extras_shell_browser.mjs <app url>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const APP = process.argv[2];
const STATE = {
  console: {host: '192.0.2.10', name: 'PS5', hostId: '000000000000', firmware: '14230000', sameSubnet: true},
  paired: true, pairingStatus: 'paired', rememberPairing: true, network: {ok: true, proxy: false}, reuseSummary: null,
  hasSession: true, titleCopy: {title: 'PPSA00000', region: 'europe', several: false}, readyToUpload: false,
  selectionId: 'synthetic0000000000000000', draftSession: 'synthetic0000000000000001',
  snapshot: {date: '20261201-120000', sent: false, older: false}, backupReady: true,
  slots: [{file: 'sdimg_SAVEDATASARC0001', subtitle: 'Synthetic mission', size: 1300000, sizeLimit: null, savedAt: '2026-12-01T12:00:00Z',
    modified: false, editedAt: null, recovered: false, changes: [], applied: null,
    items: [{inv: 0, idx: 1, kind: 'bank', value: 85000, max: 500000, maxStacks: 9000000, spendable: 85000, stuck: 0, boxMax: 500000, stacks: 0,
      stackCap: 100, foreignBoxes: 0, extraLimit: 0, tier: 'gold', extraRows: 0}],
    ammo: [{inv: 0, idx: 3, type: 'rifle', label: 'Assault rifle ammo', value: 120, full: 300, max: 300}]}],
  job: null, skipped: [], users: [{id: '00000000', name: 'Player'}], fileCount: 4, version: '0.0.0', canQuit: false, update: null,
  garlic: {signedIn: true, username: 'player', stored: true, devKey: false, refused: false, priority: false, accountCheck: null, inUse: false, here: true,
    signin: {status: 'idle', code: null, link: null, expiresIn: null, waitLeft: null, retryIn: null, error: null, http: null, detail: null}},
  garlicHealth: null, backupService: {available: false, on: true}, ownPs5: null, pool: {available: false, keys: false, crypt: false},
  queueWait: {on: true, minutes: 30, default: 30}, saveLine: {on: false, available: false, forced: false, needsQueueWait: false},
};
const out = {};
const browser = await chromium.launch(process.env.SG_CHROMIUM ? { executablePath: process.env.SG_CHROMIUM } : {});
for (const [name, width, height] of [['laptop', 1280, 900], ['phone', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', colorScheme: 'dark' });
  await ctx.route('**/api/state', r => r.fulfill({ json: STATE }));
  const pg = await ctx.newPage(), errors = [];
  pg.on('pageerror', e => errors.push(e.message));
  await pg.goto(APP);
  await pg.waitForSelector('body.vv-edit .vr-s', { state: 'attached' });
  const phone = name === 'phone';
  const at = () => pg.evaluate(() => { window.SGShell.tick(); return document.body.dataset.vvTab; });
  const menuOpen = () => pg.evaluate(() => document.body.classList.contains('vv-menu'));
  const menu = () => pg.click('.vm-bar [data-vm="menu"]');
  const go = async tab => { await menu(); await pg.click(tab === 'overview' ? '.vr-s[data-tab="overview"]' : `.vr-s[data-v="${tab}"]`); };
  const home = () => go('overview');
  const o = out[name] = { known: await pg.evaluate(() => window.SGExtrasHost.SECTIONS.map(x => x[0])), covered: await pg.evaluate(() => ['overview', ...window.SGShell.groups().flatMap(g => g.tabs.flatMap(t => t.has.map(x => (Array.isArray(x) ? x[0] : typeof x === 'string' ? x : '').split('|')[0]))).filter(Boolean)]),
    first: await pg.evaluate(() => Object.fromEntries([['overview', 'overview'], ...window.SGShell.groups().flatMap(g => g.tabs.map(t => { const x = t.has.find(y => Array.isArray(y) || typeof y === 'string'); return [t.id, (Array.isArray(x) ? x[0] : x).split('|')[0]]; }))])), tap: await pg.evaluate(() => document.body.classList.contains('vt-on')), menu: {}, doors: {}, wide: [], over: [], errors };
  o.listed = await pg.evaluate(() => [...document.querySelectorAll('.vr-s')].map(e => e.dataset.v || e.dataset.tab));
  for (const tab of o.listed) {
    await go(tab);
    o.menu[tab] = [await at(), await menuOpen(), await pg.locator('.vr-s[aria-current="page"]').evaluate(e => e.dataset.v || e.dataset.tab)];
    if (await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) o.wide.push(tab);
    // nothing of the frame lies over the page: an empty list over a section without one took its presses
    if (await pg.evaluate(() => { const l = document.querySelector('.vm-list'); return !l.textContent.trim() && l.getClientRects().length > 0; })) o.over.push(tab);
  }
  await home();
  // the slanted panels are next to each other: the middle of each is its own
  o.hits = await pg.evaluate(() => [...document.querySelectorAll('.vh2-go')].map(e => {
    e.scrollIntoView({ block: 'center' });
    const r = e.closest('.vh2-p').getBoundingClientRect(), x = Math.min(innerWidth - 4, Math.max(4, r.left + r.width / 2));
    return document.elementFromPoint(x, r.top + r.height / 2)?.closest('.vh2-p') === e.closest('.vh2-p');
  }));
  // a panel's own section buttons show when it is open (under the pointer or with the focus)
  const n = await pg.locator('#panel [data-vm="go"]').count();
  for (let i = 0; i < n; i++) {
    const d = pg.locator('#panel [data-vm="go"]').nth(i), want = await d.getAttribute('data-v');
    await d.evaluate(e => e.closest('.vh2-p').querySelector('.vh2-go').focus());
    if (!(await d.isVisible())) continue;
    await d.press('Enter'); await at(); o.doors[i + ' ' + want] = [want, await pg.evaluate(() => document.querySelector('.vr-s[aria-current]').dataset.v)]; await home();
  }
  if (phone) {
    await menu();
    const open = await menuOpen(), inert = await pg.evaluate(() => document.querySelector('.shell-main').inert);
    await pg.keyboard.press('Escape');
    o.sheet = { open, inert, closed: !(await menuOpen()), focus: await pg.evaluate(() => document.activeElement.dataset.vm) };
  }
  // the picture behind a part is about that part, and is there
  o.pics = {};
  for (const [tab, row] of [['money', 'Bank account'], ['money', 'Bed stash'], ['world', 'Reveal the map'], ['world', 'Radio tracks'], ['completion', 'Heist prep'], ['fix', 'In the game']]) {
    await go(tab);
    if (await pg.locator('.vm-r', { hasText: row }).count() === 0) continue;
    await pg.locator('.vm-r', { hasText: row }).first().click();
    await pg.waitForTimeout(700);
    o.pics[row] = await pg.evaluate(() => { const i = [...document.querySelectorAll('.vm-stage img')].at(-1); return i && i.naturalWidth > 0 ? i.getAttribute('src').replace(/.*scenes\/|\.webp/g, '') : ''; });
  }
  // the menu's settings have their whole names and pictures, and it ends with the credits and the licence
  await menu();
  o.settings = await pg.evaluate(() => {
    document.querySelector('.vr-more').open = true;
    const bad = [];
    for (const b of document.querySelectorAll('.vr-more-in :is(#help-pill, #discord-pill, #support-pill, #vip-pill, #cv-pill, #ap-pill)')) {
      const r = b.getBoundingClientRect(), i = b.querySelector('.icon').getBoundingClientRect(), range = document.createRange();
      range.selectNodeContents(b.querySelector('.mast-pill-label') || b.lastChild);
      const t = range.getBoundingClientRect(), l = b.querySelector('.mast-pill-label');
      if (r.width < 150 || i.left < r.left || t.width < 12 || t.right > r.right + 1 || (l && l.clientWidth < l.scrollWidth - 1)) bad.push(b.id);
    }
    return { bad, legal: /unofficial, modified version/.test(document.querySelector('.vs-foot')?.innerText || '') };
  });
  await pg.keyboard.press('Escape');
  // the list: each row shows its own part and nothing of the others; on a phone Back returns to the list
  o.rows = {};
  for (const tab of ['money', 'fix']) {
    await go(tab);
    const r = o.rows[tab] = [], count = await pg.locator('.vm-r').count();
    for (let i = 0; i < count; i++) {
      await pg.locator('.vm-r').nth(i).click();
      r.push(await pg.evaluate(() => [document.querySelectorAll('.vm-r[aria-current]').length, document.getElementById('panel').innerText.trim().length > 20,
        document.querySelectorAll('#panel [data-vm-off]').length > 0, document.documentElement.scrollWidth <= innerWidth + 1]));
      if (phone) { await pg.click('.vm-bar [data-vm="back"]'); r.at(-1).push(await pg.locator('.vm-list').isVisible()); }
    }
  }
  // a fold that is the chosen part keeps its heading for screen readers (its name is the card's own, once), and pressing it
  // doesn't fold it away
  await go('money');
  await pg.locator('.vm-r', { hasText: 'Why money might not show' }).click();
  await pg.evaluate(() => document.querySelector('#panel .mx-learn > summary').click());
  o.fold = await pg.evaluate(() => { const d = document.querySelector('#panel .mx-learn'); return [d.open, d.querySelector('summary').getClientRects().length > 0]; });
  // the Outfit editor has lists of its own: it gets the whole width
  await go('wardrobe');
  o.editor = await pg.evaluate(async () => {
    window.SGExtrasHost.S.wd = { ...window.SGExtrasHost.S.wd, sub: 'editor' }; window.SGShell.tick();
    return document.querySelectorAll('.vm-r').length;
  });
  // Find a feature reaches a part that isn't the chosen one
  await go('fix');
  o.found = await pg.evaluate(async () => {
    const h = window.SGExtrasHost, at = [...document.querySelectorAll('#panel .st3-fix-group')][1];
    const before = at.getClientRects().length; at.querySelector('h3').scrollIntoView();
    return [before, at.getClientRects().length > 0, document.querySelector('.vm-r[aria-current]').dataset.n];
  });
  if (!phone) {      // the keyboard: down the list, into the part, and home
    await go('money');
    await pg.evaluate(() => document.activeElement.blur());
    await pg.keyboard.press('Home'); await pg.keyboard.press('ArrowDown');
    const row = await pg.locator('.vm-r[aria-current]').getAttribute('data-n');
    await pg.keyboard.press('Enter');
    const inside = await pg.evaluate(() => !!document.activeElement.closest('#panel'));
    await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape');
    o.keys = [row, inside, await at()];
  }
  // a typed amount shows on home and in the save bar
  await go('money');
  await pg.locator('.vm-r').first().click();
  const box = pg.locator('#panel input[data-edit="money"]').first();
  await box.fill('91500'); await box.blur();
  o.bar = await pg.locator('#pending [data-act="save"]').first().waitFor({ timeout: 5000 }).then(() => true, () => false);
  await home(); await pg.focus('.vh2-p.is-money .vh2-go'); o.homeMoney = await pg.locator('.is-money', { hasText: '91,500' }).first().waitFor({ timeout: 5000 }).then(() => true, () => false);
  // dialogs opened from Settings and help
  o.dialogs = {};
  for (const id of ['cv-pill', 'ap-pill']) {
    if (!(await menuOpen())) await menu();
    await pg.evaluate(() => { document.querySelector('.vr-more').open = true; });
    await pg.click('#' + id);
    o.dialogs[id] = await pg.locator('dialog[open]').count(); await pg.keyboard.press('Escape');
  }
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out));
