// EXTRAS (Vice Versa only, not part of Save Garage by NotHGM): THE CAR'S CARD, at the bottom right of the car editor.
// Maker, name and class, and the game's own five ratings, read from its files (ui/extras-carfacts.json: the same facts
// the Car tab shows). Only numbers the app has: a car without ratings gets a card without bars, and an open part moves a
// bar only where the editor knows what it does ("This car: torque 535 → 575 Nm": studio-part.js effectsIn).
const RATES = [['Speed', 'Speed'], ['Acceleration', 'Acceleration'], ['Asphalt Handling', 'Asphalt'], ['Off-Road Handling', 'Off-road'], ['Strength', 'Strength']];
// the top of the bar for a number that isn't a rating: the most any car of the game has of it, rounded up
const TOPS = {torque: 1500, 'brake force': 1.5, 'steering lock': 80};
const CLASS = {'Sports Cars': 'Sports', 'Muscle Cars': 'Muscle', Supercars: 'Super', Sedans: 'Sedan', Coupes: 'Coupe', SUVs: 'SUV', Pickups: 'Pickup', Vans: 'Van', Trucks: 'Truck', Bikes: 'Bike', 'Off-Road Vehicles': 'Off-road',
  'Emergency Vehicles': 'Emergency', 'Military Vehicles': 'Military', 'Industrial Vehicles': 'Industrial', 'Utility Vehicles': 'Utility', 'Transport Vehicles': 'Transport', Watercraft: 'Boat', Aircraft: 'Aircraft'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// "'90 Annis Elegy" -> {maker: 'Annis', name: "Elegy", year: "'90"}: the first word is the maker where more than one car of the
// game has it, and always on a car for the road (every one of those has its maker in front: Piccia Furia)
const ROAD = new Set(['Sports Cars', 'Muscle Cars', 'Supercars', 'Sedans', 'Coupes', 'SUVs', 'Pickups', 'Vans', 'Bikes']);
let makers = null;
export function split(name, all, cls = '') {
  if (!makers || makers.of !== all) {
    const n = new Map();
    for (const c of Object.values(all || {})) { const w = String(c.name || '').replace(/^'\d\d\s+/, '').split(' '); if (w.length > 1) n.set(w[0], (n.get(w[0]) || 0) + 1); }
    makers = {of: all, n};
  }
  const m = /^('\d\d)?\s*(.*)$/.exec(String(name || '').trim()), w = m[2].split(' ');
  return w.length > 1 && (makers.n.get(w[0]) > 1 || ROAD.has(cls)) ? {maker: w[0], name: w.slice(1).join(' '), year: m[1] || ''} : {maker: '', name: m[2], year: m[1] || ''};
}

export function initCard({$, B, op}) {
  const el = $('vc-card'), bars = $('vc-bars');
  let shown = '', fx = [];
  const C = () => op()?.SGExtrasCar;
  const facts = () => { const c = C(), d = c?.data?.(), now = c?.now?.(); if (!d) { c?.load?.(draw); return null; } return now ? {...(d.cars[now.model] || {}), label: now.label, all: d.cars, cost: c.cost(now)} : null; };
  const row = (name, v, num, from) => {      // v, from: 0 to 1
    const a = from == null ? v : Math.min(v, from), d = from == null ? 0 : Math.abs(v - from), way = from == null || !d ? '' : v > from ? ' is-more' : ' is-less';
    return `<div class="vc-bar${way}" data-k="${esc(name)}"><span>${esc(name)}</span><i><u data-v="${a.toFixed(4)}"></u><s data-a="${a.toFixed(4)}" data-d="${d.toFixed(4)}"></s></i><em>${esc(num)}</em></div>`;
  };
  // the bars slide from where they were: the row stays, only its numbers change
  function set(html) {
    const was = new Map([...bars.children].map(r => [r.dataset.k, r]));
    const t = document.createElement('template'); t.innerHTML = html;
    const rows = [...t.content.children].map(n => { const o = was.get(n.dataset.k); if (!o) return n; o.className = n.className; o.querySelector('em').textContent = n.querySelector('em').textContent;
      const [u, s, nu, ns] = [o.querySelector('u'), o.querySelector('s'), n.querySelector('u'), n.querySelector('s')]; u.dataset.v = nu.dataset.v; s.dataset.a = ns.dataset.a; s.dataset.d = ns.dataset.d; return o; });
    if (rows.length !== bars.children.length || rows.some((r, i) => bars.children[i] !== r)) bars.replaceChildren(...rows);
    void bars.offsetWidth;
    for (const u of bars.querySelectorAll('u')) u.style.setProperty('--v', u.dataset.v);
    for (const s of bars.querySelectorAll('s')) { s.style.setProperty('--a', s.dataset.a); s.style.setProperty('--d', s.dataset.d); }
  }
  function draw() {
    const top = B()?.top?.(), on = !!top || !!B()?.panel?.();
    el.hidden = !on || $('sn-edit').hidden;
    if (!on) return;
    const cars = $('sn-edit-cars').getAttribute('aria-pressed') === 'true';
    const label = (top?.querySelector('.st-title b')?.textContent || '').replace(/\s+/g, ' ').trim();
    const f = facts(), who = split(f?.name && (!label || f.name.includes(label) || label.includes(f.name) || f.label === label) ? f.name : label, f?.all, f?.cls);
    const n = label && !label.includes(who.name) && !who.name.includes(label) ? label : who.name || label || 'This car';
    $('sn-edit-name').textContent = n;
    $('sn-edit-name').title = [who.year, who.maker, n].filter(Boolean).join(' ');
    $('vc-mk').textContent = [who.maker, who.year].filter(Boolean).join(' ') || (f?.how || 'Vehicle').split(':')[0];
    $('vc-mark').textContent = (who.maker || n).slice(0, 1).toUpperCase();
    $('vc-cls').textContent = f?.cls ? CLASS[f.cls] || f.cls : '';
    const live = fx.map(e => ({...e, top: TOPS[e.what.toLowerCase()]})).filter(e => e.top);
    const key = [label, f?.name, JSON.stringify(f?.rate || 0), JSON.stringify(live), cars].join('|');
    if (key === shown) return;
    shown = key;
    const num = v => String(Math.round(v * 100) / 100);
    set(live.map(e => row(e.what, Math.min(1, e.to / e.top), num(e.to) + (e.u && e.u !== 'Nm' ? e.u : ''), Math.min(1, e.from / e.top))).join('')
      + (f?.rate ? RATES.filter(([k]) => f.rate[k] != null).slice(0, 5).map(([k, l]) => row(l, Math.max(0, Math.min(10, f.rate[k])) / 10, Number(f.rate[k]).toFixed(1))).join('') : ''));
  }
  // what the option that is lit does to this car, as far as the editor knows it (none: only the ratings)
  function effect(list) { fx = list || []; draw(); }
  return {draw, effect};
}
