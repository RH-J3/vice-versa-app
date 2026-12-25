/* EXTRAS (Vice Versa): "Car restore" - put a car back the way it was in an earlier download, in one tap.
   The engine (engine/extras_restore.py, GET /api/extras/restore) compares the cars of a kept Xbox download with the save
   open now; "Put it back" puts the earlier car in the Garage draft as a shared car (Save Garage's own "shared" edit:
   a free spot, or the spot of the car it replaces), after Save Garage's own trial of it (POST /api/garage/import).
   Nothing is written until Save, and nothing reaches the Xbox until Send. EXPERIMENTAL: not tested on an Xbox yet. */
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const R = {file: '', vault: null, pick: '', res: null, busy: '', msg: '', err: ''};
  const nf = new Intl.NumberFormat('en-US');
  const T = s => (globalThis.SGExtrasHost.T || (x => x))(s);   // lines joined from pieces are not found by the page's own translation: each piece asks for its words
  const STATUS = {changed: ['Changed since', 'rx-warn'], gone: ['Missing now', 'rx-bad'], elsewhere: ['Out in the game now', 'rx-warn'],
    same: ['Same as then', 'rx-ok'], cant: ['Can’t restore', '']};
  const WHY = {share_not_parked: 'It wasn’t parked in a garage in that save.', read_only: 'It was in a safehouse parking or a spot Save Garage only reads.',
    share_edition_car: 'Edition cars can’t be moved between saves.', vehicle_active: 'It was out in the game (tracked) in that save.',
    model_held_back: 'Save Garage holds this model back.', share_no_record: 'That save has no parts record for it.', no_record: 'That save has no parts record for it.',
    record_shared: 'It shared its record with another car.', share_unsupported: 'Its record has a layout a share can’t carry.'};

  const when = t => { try { return t ? new Date(t).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : '?'; } catch { return '?'; } };
  const saves = () => (R.vault?.backups || []).flatMap(b => (b.saves || []).map(x => ({...x, id: b.id + '|' + x.container, kind: b.kind, at: x.savedAt || b.createdAt})))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const partName = p => globalThis.SGExtrasCar?.data()?.names?.[p] || '';
  const price = p => globalThis.SGExtrasCar?.price?.(p);

  // the restore picks already in the Garage draft, by the earlier car's key
  const inDraft = (g, c) => Object.values(g.shared || {}).find(x => x.vvRestore === (R.pick + '|' + c.key));
  // a free garage spot nothing in the draft takes yet (adds, shared cars, moves)
  function freeSpot(g, res) {
    const taken = new Set([...Object.values(g.add || {}).map(a => a.spot || a.at).filter(Boolean),
      ...Object.values(g.shared || {}).map(x => x.spot).filter(Boolean), ...(g.moves || []).map(m => m.to)]);
    const adds = Object.keys(g.add || {}).length + Object.values(g.shared || {}).filter(x => x.spot).length - Object.keys(g.remove || {}).length;
    if (res.room - adds <= 0) return '';
    return res.freeSpots.find(id => !taken.has(id)) || '';
  }
  function entry(g, c) {
    if (c.status === 'changed') return {car: c.car, replace: c.target.replace};
    const spot = freeSpot(g, R.res);
    return spot ? {car: c.car, spot} : null;
  }

  function diffText(c) {
    const d = c.diff || {}, out = [];
    if (d.partsBack?.length) {
      const named = d.partsBack.map(partName).filter(Boolean).slice(0, 3);
      const worth = d.partsBack.reduce((a, p) => a + (price(p) || 0), 0);
      out.push(`${T(d.partsBack.length === 1 ? '1 part comes back' : `${d.partsBack.length} parts come back`)}${named.length ? ` (${named.join(', ')}${d.partsBack.length > named.length ? '…' : ''})` : ''}${worth ? `, ${T(`worth $${nf.format(worth)}`)}` : ''}`);
    }
    if (d.partsOff?.length) out.push(T(d.partsOff.length === 1 ? '1 newer part comes off' : `${d.partsOff.length} newer parts come off`));
    if (d.plate) out.push(T(`plate back to ${d.plate.then.trim() || 'the game’s'} (now ${d.plate.now.trim() || 'the game’s'})`));
    if (d.rows) out.push(T(d.rows === 1 ? '1 upgrade or mod row differs' : `${d.rows} upgrade or mod rows differ`));
    if (d.preset || d.name || d.spec || d.order) out.push(`${T('as it was then:')} ${[d.name && 'phone name', d.preset && 'preset', d.spec && 'police spec', d.order && 'part order'].filter(Boolean).map(T).join(', ')}`);
    return out.join(' · ');
  }

  function row(h, g, c) {
    const esc = h.esc, [tag, cls] = STATUS[c.status], at = inDraft(g, c);
    const sub = c.status === 'changed' ? diffText(c) + (c.drive ? ` · ${T('its drive goes to the car’s own')}` : '') : c.status === 'gone' ? 'Not in this save now. Goes back into a free garage spot.'
      : c.status === 'elsewhere' ? 'It’s in this save but not parked in a garage, so it can’t be swapped. A copy can go into a free spot.'
        : c.status === 'cant' ? (WHY[c.why] || c.why || '') : c.drive ? 'Parts and looks are the same. Only its drive differs: set that under Garage, Your garages.' : 'Nothing to do.';
    const can = ['changed', 'gone', 'elsewhere'].includes(c.status);
    const btn = at ? `<span class="rx-tag rx-ok">In your changes</span><button type="button" class="btn small quiet" data-vr="undo" data-k="${esc(c.key)}">Undo</button>`
      : can ? `<button type="button" class="btn small primary" data-vr="one" data-k="${esc(c.key)}" ${R.busy ? 'disabled' : ''}>${h.ic('restore')}${c.status === 'elsewhere' ? 'Add a copy' : 'Put it back'}</button>` : '';
    return `<li><div><b data-no-i18n>${esc(c.label)}</b><small>${esc([c.plate ? c.plate.trim() : '', c.appName || ''].filter(Boolean).join(' · '))}${c.plate || c.appName ? ' · ' : ''}<span class="rx-tag ${cls}">${tag}</span></small>
      ${sub ? `<small>${esc(sub)}</small>` : ''}</div><div class="vv-rs-acts">${btn}</div></li>`;
  }

  function html(s) {
    const h = H(), esc = h.esc;
    if (R.file !== s.file) Object.assign(R, {file: s.file, res: null, msg: '', err: ''});
    const head = `<section class="panel rx-card vv-rs"><div class="rx-h"><h3>Car restore</h3><span class="risk caution">${h.sign('caution')}Experimental, not tested on an Xbox</span></div>
      <p class="detail">Messed up a car, sold it or lost it? Pick an earlier download and put any car back exactly as it was then: parts, paint, plate, upgrades and name. One tap per car.</p>`;
    if (!R.vault) {
      h.api('/api/extras/vault').then(v => { R.vault = v; h.redraw(); }, e => { R.vault = {error: e.code || e.message || 'request_failed'}; h.redraw(); });
      return head + '<p class="detail">Reading the saves kept on this PC…</p></section>';
    }
    if (R.vault.error) return head + `<p class="detail">Can’t list kept saves (${esc(R.vault.error)}). Car restore uses the Xbox downloads Vice Versa keeps on this PC.</p></section>`;
    const list = saves();
    if (!list.length) return head + '<p class="detail">No earlier downloads kept yet. Every Xbox download is kept on this PC, so after your next download, the one before it shows here.</p></section>';
    if (!R.pick || !list.some(x => x.id === R.pick)) R.pick = (list.find(x => x.kind === 'download') || list[0]).id;
    const pickBox = `<div class="row vv-rs-pick"><label for="vv-rs-save"><b>Earlier save</b></label>
      <select id="vv-rs-save" data-vr="pick">${list.slice(0, 80).map(x => `<option value="${esc(x.id)}" ${x.id === R.pick ? 'selected' : ''}>${esc(`${x.title || x.slot} · ${x.slot} · ${when(x.at)} · ${T(x.kind === 'download' ? 'downloaded' : 'before a send')}`)}</option>`).join('')}</select>
      <button type="button" class="btn small" data-vr="load" ${R.busy ? 'disabled' : ''}>${h.ic('search')}Find my cars</button></div>`;
    let body = '';
    if (R.busy === 'load') body = '<p class="detail">Comparing cars…</p>';
    else if (R.err) body = `<div class="callout danger">${esc(R.err)}</div>`;
    else if (R.res) {
      const g = h.gaDraft(s.file), res = R.res, n = res.counts;
      const todo = res.cars.filter(c => (c.status === 'changed' || c.status === 'gone') && !inDraft(g, c));
      body = `<div class="vv-gg-sum"><div><b>${nf.format(n.changed)}</b><span>changed since</span></div><div><b>${nf.format(n.gone)}</b><span>missing now</span></div><div><b>${nf.format(n.same)}</b><span>same as then</span></div><div><b>${nf.format(res.freeSpots.length)}</b><span>free garage spots</span></div></div>
        ${todo.length > 1 ? `<div class="row"><button type="button" class="btn primary" data-vr="all" ${R.busy ? 'disabled' : ''}>${h.ic('restore')}Put back all ${todo.length} (changed and missing)</button></div>` : ''}
        <ul class="rx-list vv-rs-list" role="list">${res.cars.map(c => row(h, g, c)).join('')}</ul>
        ${Object.values(g.shared || {}).some(x => x.vvRestore) ? '<div class="callout"><strong>Next:</strong> press <b>Save edits to this save</b>, then <b>Send to Xbox</b>. Load the save in the game and check the car in your garage.</div>' : ''}`;
    }
    return head + pickBox + (R.msg ? `<p class="detail" role="status">${esc(R.msg)}</p>` : '') + body
      + '<p class="detail vv-cc-foot">A restored car is a fresh copy of the earlier one (Save Garage’s shared car import, with its own checks). Money, missions and other cars stay as they are now. Cargo in the trunk doesn’t come back.</p></section>';
  }

  async function load() {
    const h = H(), [b, c] = R.pick.split('|');
    Object.assign(R, {busy: 'load', err: '', msg: '', res: null}); h.redraw();
    try { R.res = await h.api(`/api/extras/restore?backup=${encodeURIComponent(b)}&container=${encodeURIComponent(c)}&file=${encodeURIComponent(R.file)}`); }
    catch (e) { R.err = `Couldn’t compare (${e.code || e.message || 'request_failed'}).`; }
    R.busy = ''; h.redraw();
  }

  // Save Garage's own trial of the car going in (nothing kept), then the pick in the Garage draft as its Import does it
  async function put(c, quiet) {
    const h = H(), g = h.gaDraft(R.file), e = entry(g, c);
    if (!e) return 'No free garage spot left (or Save Garage’s 40 vehicle limit is reached). Free a spot first.';
    const target = e.spot ? {spot: e.spot} : {replace: e.replace};
    let r;
    try { r = await h.api('/api/garage/import', {file: R.file, car: c.car, target}); } catch (err) { r = {refused: err.code || 'request_failed'}; }
    const t = r.refused ? {refused: r.refused} : (r.cars?.[0]?.trial || {refused: r.cars?.[0]?.refused || 'request_failed'});
    if (t.refused) return `${c.label}: Save Garage won’t put it back (${t.refused}).`;
    if (e.replace) {
      delete g.remove[e.replace]; delete g.replace[e.replace];
      for (const k of ['plates', 'upgrades', 'mods', 'mm', 'swaps', 'finish', 'sirens', 'specs', 'drives', 'trunks', 'condition', 'bulletproof']) if (g[k]) delete g[k][c.keyNow];
    }
    const uid = String(++g.seq);
    g.shared[uid] = {...e, uid, label: c.label, replaceLabel: e.replace ? c.label : '', appName: c.appName || '', vvRestore: R.pick + '|' + c.key};
    if (!quiet) h.toast(`${c.label} added to your changes. Save, then Send to Xbox.`, 'ok');
    return '';
  }

  document.addEventListener('change', e => {
    const el = e.target.closest?.('[data-vr="pick"]');
    if (!el || !H()) return;
    R.pick = el.value; R.res = null; R.msg = ''; H().redraw();
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest?.('button[data-vr]');
    if (!b || !H() || R.busy) return;
    const h = H(), a = b.dataset.vr, c = R.res?.cars.find(x => x.key === b.dataset.k);
    if (a === 'load') return load();
    if (a === 'undo' && c) {
      const g = h.gaDraft(R.file);
      for (const [uid, x] of Object.entries(g.shared || {})) if (x.vvRestore === R.pick + '|' + c.key) delete g.shared[uid];
      R.msg = `${c.label} taken out of your changes.`; h.redraw(); return;
    }
    if (a === 'one' && c) { R.busy = 'put'; h.redraw(); const err = await put(c); R.busy = ''; R.msg = err; if (err) h.toast(err, 'error'); h.redraw(); return; }
    if (a === 'all' && R.res) {
      R.busy = 'put'; h.redraw();
      const g = h.gaDraft(R.file), todo = R.res.cars.filter(x => (x.status === 'changed' || x.status === 'gone') && !inDraft(g, x));
      const bad = [];
      for (const x of todo) { const err = await put(x, true); if (err) bad.push(err); }
      R.busy = ''; R.msg = `${todo.length - bad.length} of ${todo.length} cars added to your changes.${bad.length ? ' ' + bad.join(' ') : ' Save, then Send to Xbox.'}`;
      h.toast(R.msg, bad.length ? 'warn' : 'ok'); h.redraw(); return;
    }
  });
  globalThis.SGExtrasRestore = {html, _R: R};
})();
