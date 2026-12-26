// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
'use strict';
// Save Garage translations. The page is written in English; this swaps the text people read for the chosen language,
// as it appears (the page re-renders often), sentence by sentence where a whole text has no translation. Game names
// (missions, vehicles, places, stats) stay as the game writes them. Translations live in i18n/<code>.json as
// {"English text": "translation"}; numbers in a text are {0}, {1}, ... in both.
(() => {
  const LANGS = [['en', 'English'], ['de', 'Deutsch'], ['nl', 'Nederlands'], ['fr', 'Français'], ['es', 'Español'],
    ['pt-BR', 'Português (Brasil)'], ['it', 'Italiano'], ['pl', 'Polski'], ['ru', 'Русский'], ['ar', 'العربية'],
    ['ja', '日本語'], ['ko', '한국어'], ['zh-CN', '中文（简体）'], ['zh-TW', '繁體中文'], ['tr', 'Türkçe'], ['vi', 'Tiếng Việt']];
  const RTL = new Set(['ar']);
  const NO_SPACE = new Set(['ja', 'zh-CN', 'zh-TW']);  // sentences are joined without a space
  const KEY = 'save-garage-language';
  // parts of the page that hold names from the game or the save, never translated
  const SKIP = 'script, style, input, textarea, select, option, [data-no-i18n], .weapons, #allrows, .crumbs, .review, .ck td.key small, .means, #version';
  // the same for attributes, except that a text box's placeholder and aria-label are the page's own words (its value never is)
  const SKIP_ATTRS = SKIP.replace('input, textarea, ', '');
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  // No lookbehind here (nor in any script the page loads at start): Safari, and the macOS app's window, before WebKit
  // 16.4 (macOS 11 and 12 without the Safari updates) refuse a whole file over one regular expression with it, and the
  // page stays empty (1.56.0 Mac app, Discord, 10 Dec 2026). These two check the character before by hand instead.
  // numbers, not the 5 in PS5: a number right after a letter, a digit or a dot isn't one
  const NUM = /[-+]?\$?\d(?:[\d,]*\d)?(?:\.\d+)?%?(?![A-Za-z0-9])/g;
  const NUM_AFTER = /[A-Za-z0-9.]/;
  function numbersOut(t) {                             // each number in t as \u0000
    let out = '', at = 0, m;
    NUM.lastIndex = 0;
    while ((m = NUM.exec(t))) {
      if (m.index > 0 && NUM_AFTER.test(t[m.index - 1])) { NUM.lastIndex = m.index + 1; continue; }   // try from the next character
      out += t.slice(at, m.index) + '\u0000';
      at = NUM.lastIndex;
    }
    return out + t.slice(at);
  }
  // sentences: t split at the spaces after . ! ? … or : where a capital, a digit, a quote, $, ( or ¡ ¿ follows
  const SPLIT = /\s+(?=[A-Z0-9"“'‘$(¡¿])/g;
  function sentences(t) {
    const out = [];
    let at = 0, m;
    SPLIT.lastIndex = 0;
    while ((m = SPLIT.exec(t))) {
      if (m.index > 0 && '.!?…:'.includes(t[m.index - 1])) { out.push(t.slice(at, m.index)); at = SPLIT.lastIndex; }
    }
    out.push(t.slice(at));
    return out;
  }

  const norm = s => String(s).replace(/\s+/g, ' ').trim();
  // a text's translation key: numbers become {0}, {1}, ...
  function templateOf(s) {
    let k = 0;
    const t = norm(s).split(/(\{\d+\})/).map(p => /^\{\d+\}$/.test(p) ? '\u0000' : numbersOut(p)).join('');
    return t.replace(/\u0000/g, () => `{${k++}}`);
  }
  // the units a text is translated in: the whole text, and each sentence of it
  function units(s) {
    const t = norm(s);
    if (!/[A-Za-z]{2}/.test(t)) return [];
    const parts = sentences(t).filter(p => /[A-Za-z]{2}/.test(p));
    const out = new Set([renumber(templateOf(t))]);
    if (parts.length > 1) for (const p of parts) out.add(renumber(templateOf(p)));
    return [...out];
  }
  // placeholders numbered in order of appearance
  function renumber(t) { let k = 0; const map = {}; return t.replace(/\{(\d+)\}/g, (_, d) => `{${map[d] ??= k++}}`); }

  let lang = 'en', exact = new Map(), tpls = [];
  // 1.60.0 (uilag-160): one()'s answers, kept until the language changes. A text with no exact translation (a garment's
  // name, a number, a sentence that is only translated in parts) was tried against every template, over 1,300 regular
  // expressions, each time it was drawn again, and the page draws the same texts again on every click and keystroke
  const seenOne = new Map();
  const SEEN_MAX = 50000;
  function compile(dict) {
    exact = new Map(); tpls = []; seenOne.clear();
    for (const [src, dst] of Object.entries(dict || {})) {
      if (!dst) continue;
      if (!/\{\d+\}/.test(src)) { exact.set(src, dst); continue; }
      const letters = src.replace(/\{\d+\}/g, '').replace(/[^A-Za-z]/g, '').length;
      const ph = letters < 8 ? '([-+]?\\$?\\d[\\d,]*(?:\\.\\d+)?%?)' : '((?:(?![.!?…:]\\s+[A-Z0-9"“\'‘$(¡¿]).)+?)';
      const order = [];
      const re = '^' + src.split(/(\{\d+\})/).map(p => { const m = /^\{(\d+)\}$/.exec(p); if (m) { order.push(+m[1]); return ph; } return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('') + '$';
      tpls.push({re: new RegExp(re), order, dst, weight: letters});
    }
    tpls.sort((a, b) => b.weight - a.weight);
  }
  function one(t) {
    if (exact.has(t)) return exact.get(t);
    if (seenOne.has(t)) return seenOne.get(t);
    const out = oneScan(t);
    if (seenOne.size >= SEEN_MAX) seenOne.clear();
    seenOne.set(t, out);
    return out;
  }
  function oneScan(t) {
    for (const p of tpls) {
      const m = p.re.exec(t);
      if (!m) continue;
      const val = {};
      p.order.forEach((idx, i) => { val[idx] = exact.get(m[i + 1]) ?? m[i + 1]; });   // a piece that is a text of its own (a menu path) is translated too
      return p.dst.replace(/\{(\d+)\}/g, (_, d) => val[d] ?? '');
    }
    return null;
  }
  // the translation of a text, or null to leave it in English
  function tr(s) {
    const t = norm(s);
    if (!t || lang === 'en') return null;
    const whole = one(t);
    if (whole != null) return whole;
    const parts = sentences(t);
    if (parts.length < 2) return null;
    let any = false;
    const out = parts.map(p => { const x = one(p); if (x != null) any = true; return x ?? p; });
    return any ? out.join(NO_SPACE.has(lang) ? '' : ' ') : null;
  }

  // ------------------------------------------------------------ applying it to the page
  const seen = new WeakMap();                          // text node -> {en, out}
  const seenAttr = new WeakMap();                      // element -> {attr: {en, out}}
  const skipped = el => !!(el && el.closest && el.closest(SKIP));
  const skippedAttrs = el => !!(el && el.closest && el.closest(SKIP_ATTRS));
  // EXTRAS: this unofficial copy shows its own name, Vice Versa, where the page names the app; the page's source keeps
  // Save Garage's words (so updates from Save Garage apply cleanly) and the credits, footer and notices ([data-vv-keep])
  // keep naming Save Garage and NotHGM, as Save Garage's NOTICE asks
  const VV_KEEP = /(?:[Oo]fficial |[Vv]ersion of |[Bb]ased on |[Ss]upport )Save Garage|Save Garage(?: by NotHGM| ©|’s Discord|'s Discord| releases)/g;
  // What is Save Garage's and not this copy's keeps its name whole: who makes it, its Discord, its tips, its 3D models and its
  // backup service. The English words decide, so every language says the same; the credits, the Discord page and the
  // Support window are Save Garage's from top to bottom
  const VV_THEIRS = /\bHGM\b|[Oo]fficial Save Garage|[Ss]upport(?:ing)? Save Garage|Save Garage (?:Discord|website|pool|community|staff)|Save Garage[’']s (?:backup service|3D models|own(?:, exported| (?:3D models|services?|tool|high-detail)))|made in spare time|made by a very small team|telling a friend about/;
  const VV_PARTS = '[data-vv-keep], .credits, #support, .support-card, .support-nudge, .dc-head, .dc-body, #help-support';
  // Places have other names here than in Save Garage (GROUPS and CALLED in extras-nav.js), so a sentence that sends the player
  // to one says that name: [the English sentences meant, the name in them, the name here]. A sentence that is only the old
  // name stays (the lists, the pictures and Find go by it). In another language the two names are looked up in its words
  const VV_PLACES = [
    [/player model swap is in Tools & hair/, 'Tools & hair', 'Play as'], [/hairstyle.*Tools & hair/, 'Tools & hair', 'Face and hair'], [/Tools & hair/, 'Tools & hair', 'Codes and fixes'],
    [/Wardrobe and gear/, 'Wardrobe and gear', 'Closet'], [/(?:in|In|from|now:|open|Open|Check it in|for it in) NPC swap/, 'NPC swap', 'Play as'],
    [/(?:NPC swap,|under|look, in) Custom hash/, 'Custom hash', 'Look by code'], [/hash, in Player model swap/, 'Player model swap', 'Full body swap'],
    [/(?:\bin|Open|Go to|body, and) Character looks/, 'Character looks', 'Face swap'], [/Add by item code/, 'Add by item code', 'Add by code'], [/Equip item by hash/, 'Equip item by hash', 'Wear by code'],
    [/(?:under|Opens) Body sliders/, 'Body sliders', 'Body shape'], [/[Tt]attoo.*Clothing & style/, 'Clothing & style', 'Crew'], [/In Clothing & style/, 'Clothing & style', 'Clothes'],
    [/Garages and properties/, 'Garages and properties', 'Properties'], [/Your garages/, 'Your garages', 'My cars'], [/under Edition & Special/, 'Edition & Special', 'Add a car'], [/Standout vehicles/, 'Standout vehicles', 'Rare cars'],
    [/Car Editor Studio/, 'Car Editor Studio', 'Mod shop'], [/Guns and ammo page/, 'Guns and ammo', 'Weapons'], [/All stats/, 'All stats', 'Every stat'], [/All stats and Save data/, 'Save data', 'Raw data'],
    [/World tab (?:takes Lucia|in the same save)/, 'World', 'Lucia and Jason'], [/Extras > Pickup tail lights/, 'Extras', 'Special parts'], [/Extras > Pickup tail lights/, 'Pickup tail lights', 'Tail lights'],
    [/\(Compare, Vault and Scout\)/, 'Compare, Vault and Scout', 'Save history'], [/Car restore uses/, 'Car restore', 'Get a car back']];
  const VV_ANY = new RegExp([...new Set(VV_PLACES.map(x => x[1]))].join('|'));
  function places(t, en) {
    if (!t || !VV_ANY.test(en)) return t;
    const own = norm(en);
    for (const [re, old, now] of VV_PLACES) {
      if ((own === old && old !== 'Car Editor Studio') || !re.test(own)) continue;
      const was = lang !== 'en' && one(old) || old, is = lang !== 'en' && one(now) || now;
      t = t.split(was).join(is);
      if (was !== old) t = t.split(old).join(is);       // a sentence that keeps the English name
    }
    return t;
  }
  const brand = (t, el, en = t) => places(ours(t, el, en), en);
  const ours = (t, el, en) => !t || t.indexOf('Save Garage') < 0 || VV_THEIRS.test(en) || (el && el.closest && el.closest(VV_PARTS)) ? t
    : t.replace(VV_KEEP, m => m.replace('Save Garage', '\u0001')).replace(/Save Garage/g, 'Vice Versa').replace(/\u0001/g, 'Save Garage');
  const FIELDS = 'input[placeholder], input[aria-label], textarea[placeholder], textarea[aria-label]';
  function doText(node) {
    const rec = seen.get(node);
    let en = node.data;
    if (rec && node.data === rec.out) en = rec.en;     // our own earlier write
    const lead = en.match(/^\s*/)[0], trail = en.match(/\s*$/)[0];
    const x = tr(en);
    const out = brand(x == null ? en : lead + x + trail, node.parentElement, en);   // EXTRAS: brand()
    seen.set(node, {en, out});
    if (node.data !== out) node.data = out;
  }
  function doAttrs(el) {
    let rec = seenAttr.get(el);
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      const cur = el.getAttribute(a);
      rec ??= {};
      const r = rec[a];
      const en = r && cur === r.out ? r.en : cur;
      const x = tr(en), out = brand(x == null ? en : x, el, en);   // EXTRAS: brand()
      rec[a] = {en, out};
      if (cur !== out) el.setAttribute(a, out);
    }
    if (rec) seenAttr.set(el, rec);
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (!skipped(root.parentElement)) doText(root); return; }
    if (root.nodeType !== 1) return;
    if (root.querySelectorAll) {                       // text boxes, which the walk below leaves out: their placeholder and aria-label
      for (const el of [root, ...root.querySelectorAll(FIELDS)]) if (el.matches?.(FIELDS) && !skippedAttrs(el)) doAttrs(el);
    }
    if (skipped(root)) return;
    doAttrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.nodeType === 1 ? (skipped(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) : NodeFilter.FILTER_ACCEPT});
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) { if (/\S/.test(n.data)) doText(n); } else doAttrs(n); }
  }
  let busy = false;
  const obs = new MutationObserver(list => {
    if (busy) return;
    busy = true;
    try {
      for (const m of list) {
        if (m.type === 'characterData') { if (!skipped(m.target.parentElement)) doText(m.target); }
        else if (m.type === 'attributes') { if (!skippedAttrs(m.target)) doAttrs(m.target); }
        else for (const n of m.addedNodes) walk(n);
      }
    } finally { obs.takeRecords(); busy = false; }
  });

  async function setLang(code, save) {
    if (!LANGS.some(([c]) => c === code)) code = 'en';
    let dict = {};
    if (code !== 'en') {
      try { dict = await (await fetch(`i18n/${code}.json`, {cache: 'no-cache'})).json(); } catch { code = 'en'; }
    }
    lang = code; compile(dict);
    if (save) try { localStorage.setItem(KEY, code); } catch { /* private mode */ }
    document.documentElement.lang = code;
    document.documentElement.dir = RTL.has(code) ? 'rtl' : 'ltr';
    const sel = document.getElementById('lang');
    if (sel && sel.value !== code) sel.value = code;
    busy = true; try { walk(document.body); document.title = 'Vice Versa'; /* EXTRAS */ } finally { obs.takeRecords(); busy = false; }
  }

  function start() {
    const sel = document.getElementById('lang');
    if (sel) {
      sel.innerHTML = LANGS.map(([c, n]) => `<option value="${c}" lang="${c}">${n}</option>`).join('');
      sel.addEventListener('change', () => setLang(sel.value, true));
    }
    let saved = 'en';
    try { saved = localStorage.getItem(KEY) || 'en'; } catch { /* private mode */ }
    obs.observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS});
    setLang(saved, false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  // used by the build script that collects the English text to translate
  window.SGI18N = {units, templateOf, renumber, tr, setLang, LANGS,
    // texts on the page left in English (for the coverage check)
    untranslated() {
      const out = new Set();
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {acceptNode: n => skipped(n.parentElement) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const r = seen.get(n);
        if (r && r.out === brand(r.en, n.parentElement) && /[A-Za-z]{3}/.test(r.en)) out.add(norm(r.en));
      }
      return [...out];
    },
    collect() {
      const out = new Set();
      const add = s => { for (const u of units(s)) out.add(u); };
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode: n => n.nodeType === 1 ? (skipped(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) : NodeFilter.FILTER_ACCEPT});
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (n.nodeType === 3) { const r = seen.get(n); add(r && n.data === r.out ? r.en : n.data); }
        else for (const a of ATTRS) if (n.hasAttribute(a)) add(n.getAttribute(a));
      }
      return [...out];
    }};
})();
