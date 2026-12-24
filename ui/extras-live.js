// EXTRAS: live updates, the page's side (engine/extras_live.py; not in official Save Garage).
// 1. While a newer version of this app is out: an Update button at the top of the home page and of the steps before it,
//    and at the top of the Menu. They open the update window (openUpdate in app.js), which also opens by itself once.
// 2. After an update: one line that says so, once.
// 3. Tells the engine that this version's page works on this computer (POST /api/update/ok). When the page of a version
//    that was put in never gets to work, the version before it runs again (POST /api/update/back), without anybody having
//    to find out how. This part leans on nothing but boot-check.js, because it has to run when app.js doesn't.
(() => {
  'use strict';
  const H = () => window.SGExtrasHost, boot = window.SGBoot || {started: false, errors: []};
  const SAID = 'vice-versa-updated';                // localStorage: the version the line was shown for
  const LOOK = 500, SLOW = 30000, BROKEN = 12000;   // ms
  const sleep = ms => new Promise(go => setTimeout(go, ms));
  const post = async (path, body) => {
    const r = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body || {})});
    if (!r.ok) throw new Error(path + ' ' + r.status);
  };
  const version = async () => (await (await fetch('/api/state', {cache: 'no-store'})).json()).version;

  // ---------------------------------------------------------------- the button
  const made = [];
  function button(cls, put) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.dataset.act = 'update-open'; b.hidden = true;
    b.innerHTML = `${H().ic('refresh')}<span>Update</span>`;
    put(b); made.push(b);
  }
  // u: state.update, or null where nothing about updates shows; isNew: a newer version is out and wasn't skipped
  function draw(u, isNew) {
    if (!H()) return;
    const top = document.querySelector('.mast .nav-top'), menu = document.querySelector('#vv-tools .vr');
    if (!made.length && isNew && top && menu) {
      button('vv-new', b => top.append(b));                       // the steps before a save is open: in the header
      button('vv-new is-home', b => document.body.append(b));     // the home page: over the pictures
      button('vv-new is-row', b => menu.before(b));               // the Menu
    }
    const on = !!(u && isNew && !u.restarting && !H().S.restarting), say = u ? `Update available: Save Garage ${u.latest}` : '';
    for (const b of made) {
      if (b.hidden === on) b.hidden = !on;
      if (on && b.title !== say) { b.title = say; b.setAttribute('aria-label', say); }
    }
    if (u?.installed) updated(u.installed);
  }
  function updated(v) {
    try {
      if (localStorage.getItem(SAID) === v) return;
      localStorage.setItem(SAID, v);
    } catch { return; }                             // nothing is kept here: not said, rather than said on every load
    H().toast(`Save Garage was updated to ${v}.`, 'ok');
  }

  // ---------------------------------------------------------------- does this version's page work here?
  const works = () => boot.started && !!H()?.S?.state
    && [...document.querySelectorAll('#main > *')].some(e => e.tagName !== 'NOSCRIPT' && !e.hasAttribute('data-boot-card'));
  async function back() {
    const was = await version();
    await post('/api/update/back', {broken: true});               // refused when the download itself runs: nothing to go back to
    for (let i = 0; i < 180; i++) {
      await sleep(1000);
      const now = await version().catch(() => null);
      if (now && now !== was) { location.reload(); return; }
    }
  }
  const from = Date.now(), timer = setInterval(() => {
    const ms = Date.now() - from;
    if (works()) { clearInterval(timer); post('/api/update/ok').catch(() => { /* an older engine: nothing to tell */ }); return; }
    if (!boot.errors.length || ms < (boot.started ? SLOW : BROKEN)) return;      // no error: a slow computer, or nothing answers yet
    clearInterval(timer);
    back().catch(() => { /* boot-check.js's card says what to do */ });
  }, LOOK);

  window.SGLive = {draw, works};
})();
