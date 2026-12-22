// VICE VERSA: SHARE CARD IN THE CAR EDITOR STUDIO. A "Share card" button in the 3D view's camera row (app.js stEditor,
// the .st-cams row) makes a picture of the build to post: the 3D view as it is now, the car's name, the parts changed
// on it (the studio's own names) and "Made with Vice Versa", as a PNG in one of two sizes (1200 x 630, a link preview;
// 1080 x 1350, a portrait post), and downloads it. Where Vice Versa has the game's shop prices (ui/extras-carfacts.json,
// the Car facts extra) each part shows its price and the card the total; without that file the card has no prices.
// Only a picture is made: nothing is written to the save.
//
// Hook: stEditor calls SGExtrasShare.seen(s, car, info, rows) (one line in app.js, marked EXTRAS); rows() gives the
// changed lists as [list name, part name, part word] only when a card is made.
(() => {
  'use strict';
  const SIZES = {wide: [1200, 630], tall: [1080, 1350]};
  const SH = {s: null, car: null, info: null, rows: null, vw: null, prices: null, priceState: 'none'};

  // the shop prices, if this copy of Vice Versa has them: the Car facts extra's own, else its data file
  function loadPrices() {
    if (SH.priceState !== 'none' || typeof fetch !== 'function') return;
    SH.priceState = 'loading';
    fetch('extras-carfacts.json').then(r => (r.ok ? r.json() : null)).then(j => {
      SH.prices = j && j.format === 'vice-versa-carfacts/1' && j.prices && typeof j.prices === 'object' ? j.prices : null;
      SH.priceState = SH.prices ? 'ok' : 'none-file';
    }).catch(() => { SH.priceState = 'none-file'; });
  }
  const priceOf = w => {
    if (!w) return undefined;
    const p = globalThis.SGExtrasCar?.price?.(w);
    if (p !== undefined) return p;
    return SH.prices ? SH.prices[String(w).toLowerCase()] : undefined;
  };
  const money = n => '$' + Math.round(n).toLocaleString('en-US');

  // what goes on the card: the car, the changed parts with any prices, and how many of them fit
  function cardData(carLabel, where, rows, price = priceOf) {
    const list = (Array.isArray(rows) ? rows : []).filter(r => Array.isArray(r) && r[0]).map(([slot, name, word]) => {
      const p = price(word);
      return {slot: String(slot), name: String(name || ''), price: typeof p === 'number' && p >= 0 ? p : null};
    });
    const priced = list.filter(r => r.price !== null);
    return {title: String(carLabel || 'My car'), where: String(where || ''), rows: list,
      total: priced.length ? priced.reduce((a, r) => a + r.price, 0) : null, priced: priced.length};
  }
  // the card's layout for a size: where the 3D picture goes, where the text goes, how many part rows fit
  function layout(size) {
    const [W, H] = SIZES[size] || SIZES.wide;
    if (size === 'tall') {
      const img = {x: 0, y: 0, w: W, h: 700};
      const text = {x: 64, y: img.h + 40, w: W - 128};
      const k = 1.25, rowH = 50, footer = 90, top = text.y + 175, per = Math.max(1, Math.floor((H - footer - 40 - top) / rowH));
      return {W, H, k, img, text, rowH, top, per, cols: 2, maxRows: per * 2};   // two columns when one is not enough
    }
    const img = {x: 0, y: 0, w: 700, h: H};
    const text = {x: img.w + 44, y: 56, w: W - img.w - 88};
    const k = 1, rowH = 36, footer = 70, top = text.y + 142, per = Math.max(1, Math.floor((H - footer - 30 - top) / rowH));
    return {W, H, k, img, text, rowH, top, per, cols: 1, maxRows: per};
  }
  // the rows shown: all when they fit, else as many as fit with "+ n more" in the last line
  function shownRows(rows, maxRows) {
    if (rows.length <= maxRows) return {rows, more: 0};
    return {rows: rows.slice(0, maxRows - 1), more: rows.length - (maxRows - 1)};
  }
  const fileName = (title, size) => 'vice-versa-' + (String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'car')
    + '-' + (SIZES[size] || SIZES.wide).join('x') + '.png';

  // a line cut to fit with an ellipsis
  function fit(ctx, text, w) {
    if (ctx.measureText(text).width <= w) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > w) t = t.slice(0, -1);
    return t + '…';
  }
  const FONT_D = '"Archivo SG", "Archivo", system-ui, sans-serif', FONT_T = '"Onest SG", "Onest", system-ui, sans-serif';
  // draw the card on a 2D context; shot: the 3D view's canvas (or any image), or null
  function draw(ctx, size, d, shot) {
    const L = layout(size), {W, H, img, text, k} = L, px = n => Math.round(n * k);
    ctx.fillStyle = '#0c0d12'; ctx.fillRect(0, 0, W, H);
    // the 3D picture, cropped to fill its box, over the studio's dark backdrop
    const g = ctx.createLinearGradient(0, img.y, 0, img.y + img.h);
    g.addColorStop(0, '#1c1f29'); g.addColorStop(1, '#07080b');
    ctx.fillStyle = g; ctx.fillRect(img.x, img.y, img.w, img.h);
    if (shot && shot.width && shot.height) {
      const s = Math.max(img.w / shot.width, img.h / shot.height), sw = img.w / s, sh = img.h / s;
      ctx.drawImage(shot, (shot.width - sw) / 2, (shot.height - sh) / 2, sw, sh, img.x, img.y, img.w, img.h);
    }
    // the car
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f5c518'; ctx.font = `700 ${px(15)}px ${FONT_T}`;
    ctx.fillText('MY BUILD', text.x, text.y + px(14));
    ctx.fillStyle = '#ffffff'; ctx.font = `800 ${px(44)}px ${FONT_D}`;
    ctx.fillText(fit(ctx, d.title, text.w), text.x, text.y + px(62));
    ctx.fillStyle = '#9aa0ad'; ctx.font = `500 ${px(18)}px ${FONT_T}`;
    const sub = `${d.rows.length} ${d.rows.length === 1 ? 'part' : 'parts'} changed` + (d.total !== null ? ` · shop price ${money(d.total)}` + (d.priced < d.rows.length ? ' (priced parts)' : '') : '') + (d.where ? ` · ${d.where}` : '');
    ctx.fillText(fit(ctx, sub, text.w), text.x, text.y + px(94));
    // the parts
    const {rows, more} = shownRows(d.rows, L.maxRows);
    const two = L.cols > 1 && rows.length + (more ? 1 : 0) > L.per, gap = px(36), cw = two ? (text.w - gap) / 2 : text.w;
    let y = L.top, i = 0, x0 = text.x;
    if (!d.rows.length) { ctx.fillStyle = '#9aa0ad'; ctx.font = `500 ${px(20)}px ${FONT_T}`; ctx.fillText('As it came from the factory', text.x, y + 4); }
    for (const r of rows) {
      if (two && i++ === Math.ceil((rows.length + (more ? 1 : 0)) / 2)) { x0 = text.x + cw + gap; y = L.top; }
      ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(x0, y - Math.round(L.rowH * 0.62), cw, 1);
      const pw = r.price !== null ? px(110) : 0;
      ctx.font = `500 ${px(15)}px ${FONT_T}`; ctx.fillStyle = '#8b91a0';
      const sw = Math.min(cw * 0.42, ctx.measureText(r.slot).width);
      ctx.fillText(fit(ctx, r.slot, cw * 0.42), x0, y);
      ctx.font = `700 ${px(17)}px ${FONT_T}`; ctx.fillStyle = '#eef0f4';
      ctx.fillText(fit(ctx, r.name, cw - sw - px(18) - pw), x0 + sw + px(14), y);
      if (pw) { ctx.font = `600 ${px(16)}px ${FONT_T}`; ctx.fillStyle = '#7fd69a'; ctx.textAlign = 'right'; ctx.fillText(money(r.price), x0 + cw, y); ctx.textAlign = 'left'; }
      y += L.rowH;
    }
    if (more) { ctx.font = `600 ${px(16)}px ${FONT_T}`; ctx.fillStyle = '#9aa0ad'; ctx.fillText(`+ ${more} more`, x0, y); }
    // the footer
    const fy = H - px(34);
    ctx.fillStyle = '#f5c518'; ctx.fillRect(text.x, fy - px(15), px(4), px(20));
    ctx.fillStyle = '#ffffff'; ctx.font = `800 ${px(18)}px ${FONT_D}`;
    ctx.fillText('Made with Vice Versa', text.x + px(14), fy);
    return {shown: rows.length, more};
  }

  // the 3D view's picture now: one frame drawn and copied in the same task (the canvas keeps no drawing buffer)
  function grab(vw) {
    const r = vw?.renderer;
    if (!r || vw.lost || typeof document === 'undefined') return null;
    try {
      r.render(vw.scene, vw.camera);
      const src = r.domElement, c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      c.getContext('2d').drawImage(src, 0, 0);
      return c;
    } catch { return null; }
  }
  function make(size) {
    const L = layout(size), c = document.createElement('canvas');
    c.width = L.W; c.height = L.H;
    let rows = [];
    try { rows = SH.rows ? SH.rows() : []; } catch { rows = []; }
    const d = cardData(SH.car?.label, SH.car?.where, rows);
    draw(c.getContext('2d'), size, d, grab(SH.vw));
    return {canvas: c, data: d};
  }
  function download(size) {
    const {canvas, data} = make(size), name = fileName(data.title, size);
    const go = url => { const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); };
    if (canvas.toBlob) canvas.toBlob(b => { if (!b) return; const u = URL.createObjectURL(b); go(u); setTimeout(() => URL.revokeObjectURL(u), 4000); }, 'image/png');
    else go(canvas.toDataURL('image/png'));
    return name;
  }

  // ---------------------------------------------------------------- the button and its two sizes
  const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
  function cams(vw, ok) {
    if (vw) SH.vw = vw;
    loadPrices();
    return `<button type="button" data-vv-share aria-haspopup="true" ${ok ? '' : 'disabled'} aria-label="Share card" title="Share card: a picture of this build to post">${ICON}</button>`;
  }
  function closePop() { document.querySelectorAll('.vv-share-pop').forEach(p => p.remove()); }
  function openPop(btn) {
    closePop();
    const host = btn.closest('.st-view') || document.body, p = document.createElement('div');
    p.className = 'vv-share-pop'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Share card');
    p.innerHTML = `<b>Share card</b><span>A picture of this build, downloaded as a PNG. Nothing is saved to the save.</span>
      <button type="button" data-vv-share-size="wide">Landscape · 1200 × 630</button>
      <button type="button" data-vv-share-size="tall">Portrait · 1080 × 1350</button>
      <button type="button" class="vv-share-x" data-vv-share-close>Close</button>`;
    host.append(p);
    p.querySelector('[data-vv-share-size]')?.focus();
  }
  if (typeof document !== 'undefined') document.addEventListener('click', e => {
    const t = e.target;
    const b = t?.closest?.('[data-vv-share]');
    if (b && !b.disabled) { e.preventDefault(); if (document.querySelector('.vv-share-pop')) closePop(); else openPop(b); return; }
    const sz = t?.closest?.('[data-vv-share-size]');
    if (sz) { e.preventDefault(); download(sz.dataset.vvShareSize); closePop(); return; }
    if (t?.closest?.('[data-vv-share-close]')) { e.preventDefault(); closePop(); }
  });

  globalThis.SGExtrasShare = {
    seen(s, car, info, rows) { SH.s = s; SH.car = car; SH.info = info; SH.rows = typeof rows === 'function' ? rows : null; },
    cams, make, download, draw, layout, cardData, shownRows, fileName, SIZES,
    get prices() { return SH.priceState; },
  };
})();
