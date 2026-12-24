// EXTRAS: the Vice Studio button of this unofficial version (ui/extras-studio.js) in headless Chromium, for
// tests/test_extras_studio_open.py. A made-up page with a 3D pop-up like the app's (a modal <dialog>) presses the button
// the way a player does and prints what happened as JSON; the checks are in the Python test. The showroom's own code is
// left out (studio-next.js is answered with an empty module), so nothing is drawn and nothing is fetched from anywhere.
//   node tests/extras_studio_browser.mjs <address of the ui folder>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const UI = process.argv[2];
const PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><script type="importmap">{"imports": {}}</script>
<script src="extras-studio.js"></script></head><body><section id="panel"><button id="opener">3D</button></section>
<dialog class="dialog lightbox m3d" id="pop" style="width:90vw;height:80vh"><div class="m3d-canvas" id="host" style="width:300px;height:300px"></div>
<p class="m3d-msg"></p></dialog><div id="inpage" style="width:300px;height:300px"></div></body></html>`;
const out = {};
const browser = await chromium.launch(process.env.SG_CHROMIUM ? { executablePath: process.env.SG_CHROMIUM } : {});
for (const [name, width, height] of [['computer', 1280, 860], ['phone', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', colorScheme: 'dark' });
  const pg = await ctx.newPage(), errors = [], o = out[name] = { errors };
  pg.on('pageerror', e => errors.push(e.message));
  await ctx.route('**/studio-next.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export {};' }));
  await ctx.route('**/made-up.html', r => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await pg.goto(UI + 'made-up.html');
  await pg.evaluate(() => {
    window.pressed = [];
    document.addEventListener('click', e => { const b = e.target.closest?.('[data-act]'); if (b) window.pressed.push([b.dataset.act, b.dataset.car, !!b.closest('#panel')]); });
    // a car's view (it can load one) and a character's, neither with anything in it yet
    window.carView = { host: document.getElementById('host'), root: { children: [] }, vehicle: null, loadAssembly() {} };
    window.personView = { host: document.getElementById('inpage'), root: { children: [] } };
    window.SGExtras3D.add(window.carView); window.SGExtras3D.add(window.personView);
  });
  // what lies on top in the middle of the window, and what is open
  const seen = () => pg.evaluate(() => {
    const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2), f = document.querySelector('.vv-sn-frame'), d = f?.contentDocument?.documentElement;
    return { top: e?.className || e?.tagName, frames: document.querySelectorAll('.vv-sn-frame').length, windows: document.querySelectorAll('dialog.vv-sn-host').length,
      inWindow: !!f?.closest('dialog.vv-sn-host')?.matches(':modal'), onBody: f?.parentNode === document.body, pop: document.getElementById('pop').open,
      kind: d?.dataset.kind || null, focus: document.activeElement?.id || document.activeElement?.className || '' };
  });
  const opened = async () => { await pg.waitForFunction(() => document.querySelector('.vv-sn-frame')?.contentDocument?.getElementById('sn-leave')); await pg.waitForTimeout(150); return seen(); };
  const press = sel => pg.evaluate(s => document.querySelector(s).click(), sel);
  const popUp = car => pg.evaluate(c => { const d = document.getElementById('pop'); document.getElementById('opener').focus(); if (c) d.dataset.car = c; else delete d.dataset.car; d.showModal(); }, car);

  // 1. from the pop-up, before its car is in: in front of the pop-up, and as a car
  await popUp('v:12');
  await press('#host > .vv-sn-btn');
  o.over = await opened();
  // 2. its way out: the pop-up is there again, as it was
  await pg.evaluate(() => document.querySelector('.vv-sn-frame').contentDocument.getElementById('sn-leave').click());
  o.back = await seen();
  // 3. Esc, or a phone's back button: the same, and never the pop-up with it
  await press('#host > .vv-sn-btn'); await opened();
  await pg.evaluate(() => { document.querySelector('.vv-sn-host').dispatchEvent(new Event('cancel', { cancelable: true })); });
  o.esc = await seen();
  // 4. what the pop-up says about its model, for the showroom in front of it
  await press('#host > .vv-sn-btn'); await opened();
  o.says = await pg.evaluate(() => {
    const B = window.SGExtras3D.bridge, m = document.querySelector('.m3d-msg'), r = [B.says('car')];
    m.textContent = 'Loading the 3D model… 3 of 9 MB'; r.push(B.says('car'));
    m.textContent = 'The model could not be loaded.'; m.classList.add('is-err'); r.push(B.says('car'));
    m.textContent = ''; m.classList.remove('is-err');
    return r;
  });
  // 5. the row of buttons: next to each other, inside the window, clear of the place's name
  o.row = await pg.evaluate(() => {
    const d = document.querySelector('.vv-sn-frame').contentDocument, w = d.defaultView;
    for (const id of ['sn-edit-tab']) d.getElementById(id).hidden = false;
    const box = e => { const r = e.getBoundingClientRect(); return [e.id || e.className, r.left, r.top, r.right, r.bottom].map(v => typeof v === 'number' ? Math.round(v) : v); };
    const shown = [...d.querySelectorAll('.sn-top > *'), d.querySelector('.sn-title b')].filter(e => e.getClientRects().length && !e.closest('.sn-acts'));
    return { width: w.innerWidth, height: w.innerHeight, boxes: shown.map(box), panel: d.getElementById('sn-panel').getClientRects().length };
  });
  o.sheet = await pg.evaluate(() => {
    const d = document.querySelector('.vv-sn-frame').contentDocument, p = d.getElementById('sn-panel');
    d.documentElement.toggleAttribute('data-scene-open', true);
    const r = p.getBoundingClientRect(); d.documentElement.toggleAttribute('data-scene-open', false);
    return [r.left, r.top, r.right, r.bottom].map(Math.round);
  });
  // 6. Edit car: the garage page's own button for that car is pressed, with the showroom and the pop-up out of the way
  o.edit = await pg.evaluate(() => {
    const B = window.SGExtras3D.bridge, car = B.car(); window.pressed.length = 0;
    const done = B.edit(); return { car, done, pressed: window.pressed.slice(), chosen: B.chosen(), left: document.querySelectorAll('#panel [data-act="ge-open"]').length };
  });
  o.edited = await seen();
  // the studio opened with no car named: its list of cars first, as always
  o.unnamed = await pg.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'ge-open'; document.body.append(b); b.click(); b.remove(); return window.SGExtras3D.bridge.chosen(); });
  // 7. a pop-up of no car: nothing to edit
  await popUp(null); await press('#host > .vv-sn-btn'); await opened();
  o.noCar = await pg.evaluate(() => [window.SGExtras3D.bridge.car(), window.SGExtras3D.bridge.edit()]);
  await pg.evaluate(() => { window.SGExtras3D.unembed(); document.getElementById('pop').close(); });
  // 8. from a view in the page itself: over the page, in no window of its own, and as a character
  await press('#inpage > .vv-sn-btn');
  o.inPage = await opened();
  await pg.evaluate(() => window.SGExtras3D.unembed());
  o.gone = await seen();
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out));
