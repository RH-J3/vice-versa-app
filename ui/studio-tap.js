// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only; not in official Save Garage): TAP THE CAR. In Vice Studio's car editor a tap on a part of the
// car opens the list that changes it: a wheel its rims, the hood its hoods, the paint the colours. The parts of the game's
// cars carry the names their files have (bonnet_mesh, door_dside_f, taillight_l), and the place comes from those.
// Without a DOM up to initTap, so Node can import and test placeOf.

// what was hit: [its name says, the section of the editor, the row that is opened there, what it is called,
// the last row of that name: the rear one].
// The first that fits counts. No row: the section alone
const PLACES = [
  [/^plate|plate(mount|frame)|^art_|^back_\d/, 'plate', null, 'Plate'],
  [/steering|^seat|^interior|dash|gear_?(stick|knob)|shifter|pedal|^brake$|^gas$|^clutch$|gauge|cage|doorcard|^mirror(_mount)?$/, 'interior', null, 'Interior'],
  [/brakedisc|caliper/, 'wheels', /^calipers$|brake ?discs|caliper/i, 'Brakes'],
  [/(^|_)(tread|sidewall|rubber|tyre|tire)/, 'wheels', /^tyres$/i, 'Tyres'],
  [/^rim|^hub|wheel/, 'wheels', /^rims$/i, 'Wheels'],
  [/light|lamp|indicator|neon/, 'lights', null, 'Lights'],
  [/window|windscreen|windshield|glass|sunroof/, 'lights', /tint/i, 'Windows'],
  [/bonnet|hood/, 'body', /^(hood|bonnet)s?$/i, 'Hood'],
  [/bullbar|bull_bar/, 'body', /bull ?bar/i, 'Bullbar'],
  [/grill/, 'body', /grill/i, 'Grille'],
  [/diffuser/, 'body', /^diffuser/i, 'Diffuser'],
  [/bumper_(r|rear)(_|$)/, 'body', /^(rear )?bumpers?$/i, 'Rear bumper', true],
  [/skirt/, 'body', /skirt/i, 'Side skirts'],
  [/bumper|splitter/, 'body', /^(front )?bumpers?$|^splitter/i, 'Front bumper'],
  [/scoop/, 'body', /scoop/i, 'Scoop'],
  [/^(boot|trunk|tailgate)/, 'body', /^(trunk|boot|tailgate)$/i, 'Trunk'],
  [/exhaust|muffler/, 'body', /exhaust|muffler/i, 'Exhaust'],
  [/spoiler|aerofoil|^wing$|^strut_/, 'body', /spoiler|^wing$|^trunk$/i, 'Spoiler'],
  [/sill|side_?step|running_?board/, 'body', /skirt|step|running/i, 'Side skirts'],
  [/mirror/, 'body', /mirror/i, 'Mirrors'],
  [/roof_?rack|roof_?bar|snorkel/, 'body', /rack|roof|snorkel/i, 'Roof'],
];
const PAINT = ['paint', null, 'Paint'];

// names: the names of the piece that was hit and of what holds it, the nearest first. material: what it is made of
export function placeOf(names, material = '') {
  const m = String(material).toLowerCase();
  if (/tyre/.test(m)) names = ['tyre', ...names];
  for (const n of names.map(x => String(x || '').toLowerCase()).map(x => (x.includes('@') ? x.split('@').pop() : x).split(' ')[0])) {
    const p = n && PLACES.find(([re]) => re.test(n));
    if (p) return p.slice(1);
  }
  if (/^lamp_|light_/.test(m)) return ['lights', null, 'Lights'];
  if (m === 'glass') return ['lights', /tint/i, 'Windows'];
  return PAINT;
}

// ctx: canvas, THREE, camera(), root() (the car on show, null when a tap means nothing), open(cat, row)
export function initTap(ctx) {
  const {canvas, THREE} = ctx, ray = new THREE.Raycaster();
  let down = null, many = 0;
  const seen = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  function hit(x, y) {
    const root = ctx.root(), r = canvas.getBoundingClientRect(), list = [];
    if (!root || !r.width) return null;
    // (the lens may be moved beside the panel: the projection the camera has now holds that)
    ray.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), ctx.camera());
    root.traverse(o => { if (o.isMesh && !/^sn(Beam|Glow|Flames)/.test(o.name || '') && seen(o)) list.push(o); });
    return ray.intersectObjects(list, false)[0] || null;
  }
  function mark(x, y, word) {
    const b = document.createElement('div');
    b.className = 'vt-tap'; b.setAttribute('role', 'status'); b.textContent = word;
    b.style.left = `${x}px`; b.style.top = `${y}px`;
    document.body.append(b); setTimeout(() => b.remove(), 1100);
  }
  canvas.addEventListener('pointerdown', e => { many = e.isPrimary ? 1 : many + 1; down = many === 1 && e.button === 0 ? {x: e.clientX, y: e.clientY, at: performance.now()} : null; });
  canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('pointerup', e => {
    const d = down; down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.at > 600) return;
    const h = hit(e.clientX, e.clientY);
    if (!h) return;
    const names = []; for (let o = h.object; o && o !== ctx.root(); o = o.parent) names.push(o.name);
    const m = [].concat(h.object.material)[h.face?.materialIndex || 0] || [].concat(h.object.material)[0];
    const [cat, row, word, last] = placeOf(names, m?.name);
    mark(e.clientX, e.clientY, word);
    ctx.open(cat, row, last);
  });
  return {hit};
}
