// EXTRAS (Vice Versa only): Vice Studio's "More models" shelf (studio-next.html, section #sn-more).
// Creatures (the alien and the demons), the story cast, the people of Leonida, the animals, a few vehicles Save Garage
// has no model of, and thousands of the game's own moves to put them in a pose. The lists are ui/extras-more/*.json
// (extras-tools/gen_more_models.py, from LeonidaPedia's and GTA VI Explorer's public catalogues). A pick is fetched by
// Vice Versa's engine the first time (those sites don't let a page read their files itself), kept on this computer
// (engine/extras_more.py), then stood in the studio next to the car.
//
// Poses: the clips name the game's bones, which every person of the game shares (and each animal species its own), so
// a clip plays on a model picked here. A character taken straight from the editor comes in already posed (its bones
// baked into its shape), so it can't take another pose: pick the person from this shelf for that.
import * as THREE from 'three/webgpu';

const $ = id => document.getElementById(id);
const PAGE = 36;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const fileUrl = (src, p) => '/api/extras/more/file?src=' + src + '&p=' + encodeURIComponent(p);
// a list's path: LeonidaPedia's under models/ (models/character/sc_alien.glb), GTA VI Explorer's as it is
const modelPath = (src, p) => (src === 'lp' ? 'models/' + p : p);
// LeonidaPedia's picture of a model: the model's path under renders/, model.thumb.webp
const thumbOf = (src, p) => (src === 'lp' && p.endsWith('.glb') && !p.startsWith('anim/') ? fileUrl(src, 'renders/' + p.slice(0, -4) + '/model.thumb.webp') : '');
const mb = n => (n / 1048576 >= 1 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

export function initMore(api) {
  const box = $('sn-more');
  if (!box) return null;
  const M = {index: null, lists: {}, group: '', q: '', shown: PAGE, mixer: null, on: null, action: null, playing: false, last: 0, busy: false};

  async function json(u) {
    const r = await fetch(u, {cache: 'no-cache'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  async function bytes(src, p) {
    const r = await fetch(fileUrl(src, p));
    if (!r.ok) {
      let why = 'HTTP ' + r.status;
      try { why = (await r.json()).error || why; } catch { /* not JSON */ }
      throw new Error({offline: 'the site couldn’t be reached (is this computer online?)', not_found: 'the site no longer has that file',
        forbidden: 'only the computer that runs Vice Versa can fetch models'}[why] || why);
    }
    return r.arrayBuffer();
  }
  const say = t => { $('sn-more-note').textContent = t; };

  async function list(key) {
    if (M.lists[key]) return M.lists[key];
    M.lists[key] = key === 'animal-poses' ? await json('extras-more/animal-poses.json') : await json('extras-more/' + key + '.json');
    return M.lists[key];
  }

  function rowsNow() {
    const g = M.index.groups[M.group], all = M.lists[M.group];
    if (!all) return [];
    let rows = all;
    if (g.kind === 'animal-pose') {
      const sp = M.on?.species;
      rows = sp && all[sp] ? all[sp] : [];
    }
    const q = M.q.trim().toLowerCase();
    return q ? rows.filter(r => r[0].toLowerCase().includes(q)) : rows;
  }

  function draw() {
    const g = M.index.groups[M.group], rows = rowsNow(), out = $('sn-more-list');
    const pose = g.kind === 'pose' || g.kind === 'animal-pose';
    $('sn-more-group-note').textContent = g.note + (g.kind === 'animal-pose' && !M.on?.species ? ' Pick an animal first: its own moves show here.' : '');
    const html = rows.slice(0, M.shown).map((r, i) => {
      const pic = pose ? '' : thumbOf(g.src, r[1]);
      const sub = pose ? (r[2] ? r[2].toFixed(1) + ' s' : '') : mb(r[2]);
      return `<button type="button" class="sn-more-it${pic ? '' : ' txt'}" data-i="${i}" title="${esc(r[0])}">` +
        (pic ? `<img loading="lazy" alt="" src="${esc(pic)}">` : '') + `<span>${esc(r[0])}</span><small>${esc(sub)}</small></button>`;
    }).join('');
    out.innerHTML = html || '<p class="sn-small">Nothing matches.</p>';
    out.dataset.kind = pose ? 'pose' : 'model';
    $('sn-more-moreb').hidden = rows.length <= M.shown;
    $('sn-more-count').textContent = rows.length.toLocaleString() + (rows.length === 1 ? ' item' : ' items');
    for (const img of out.querySelectorAll('img')) img.addEventListener('error', () => img.remove(), {once: true});
  }

  async function pickGroup(key) {
    M.group = key; M.shown = PAGE;
    $('sn-more-list').innerHTML = '<p class="sn-small">Loading the list…</p>';
    try { await list(key); } catch (e) { say('Couldn’t read the list: ' + (e?.message || e)); return; }
    draw();
  }

  // a model of the shelf: stood in the studio (people, animals, creatures in the character's place; vehicles as the car)
  async function load(row) {
    const g = M.index.groups[M.group];
    if (M.busy) return;
    M.busy = true;
    try {
      say('Fetching ' + row[0] + ' (' + mb(row[2]) + ')… The first time it comes from ' + M.index.sources[g.src].name + ', then from this computer.');
      const buf = await bytes(g.src, modelPath(g.src, row[1]));
      stop();
      await api.showModel(buf, g.kind, row[0]);
      const root = api.S[g.kind]?.root;
      // which animal it is, for its own moves: crm_dog_rottweiler_m_00 in animal_look/crm_dog_rottweiler_m_00/0.glb
      const species = /^animal_look\/([a-z0-9_]+)\//.exec(row[1])?.[1] || '';
      let bones = 0;
      root?.traverse(o => { if (o.isBone) bones++; });
      M.on = g.kind === 'person' && bones ? {root, species, label: row[0]} : null;
      say(row[0] + ' is on show.' + (M.on ? ' It can take a pose: pick one under Poses' + (species ? ' or Animal moves' : '') + '.' : ''));
      if (M.index.groups[M.group].kind === 'animal-pose') draw();
    } catch (e) {
      say('Couldn’t load ' + row[0] + ': ' + (e?.message || e));
    } finally { M.busy = false; }
  }

  function stop() {
    if (M.mixer) { M.mixer.stopAllAction(); M.mixer.uncacheRoot(M.mixer.getRoot()); }
    M.mixer = null; M.action = null; M.playing = false;
    $('sn-more-pose').hidden = true;
  }

  async function pose(row) {
    const g = M.index.groups[M.group];
    if (!M.on || api.S.person?.root !== M.on.root) {
      say('Pick a person, creature or animal from this shelf first: a character from the editor comes in with its pose baked in.');
      return;
    }
    if (M.busy) return;
    M.busy = true;
    try {
      say('Fetching the move ' + row[0] + '…');
      const gltf = await api.parse(await bytes(g.src, modelPath(g.src, row[1])));
      const clip = gltf.animations?.[0];
      if (!clip) throw new Error('the file holds no move');
      // only the bones this model has (a clip may name a few the model leaves out)
      const names = new Set();
      M.on.root.traverse(o => { if (o.name) names.add(THREE.PropertyBinding.sanitizeNodeName(o.name)); });
      clip.tracks = clip.tracks.filter(t => names.has(THREE.PropertyBinding.parseTrackName(t.name).nodeName));
      if (!clip.tracks.length) throw new Error('this move is for another skeleton');
      stop();
      M.mixer = new THREE.AnimationMixer(M.on.root);
      M.action = M.mixer.clipAction(clip);
      M.action.play();
      M.playing = true; M.last = performance.now();
      $('sn-more-pose').hidden = false;
      $('sn-more-play').setAttribute('aria-pressed', 'true');
      $('sn-more-time').max = String(Math.round(clip.duration * 100));
      $('sn-more-posename').textContent = row[0];
      say(row[0] + ': playing. Pause holds the pose for a picture.');
      api.poke();
    } catch (e) {
      say('Couldn’t use that move: ' + (e?.message || e));
    } finally { M.busy = false; }
  }

  // called every frame by Vice Studio: true while a move plays (the page keeps drawing)
  function step(now) {
    if (!M.mixer) return false;
    if (api.S.person?.root !== M.on?.root) { stop(); return false; }
    if (!M.playing) { M.last = now; return false; }
    const dt = Math.min(0.1, (now - M.last) / 1000);
    M.last = now;
    M.mixer.update(dt);
    $('sn-more-time').value = String(Math.round((M.action.time || 0) * 100));
    return true;
  }

  function wire() {
    const sel = $('sn-more-group');
    const opts = Object.entries(M.index.groups);
    const groupOf = kind => opts.filter(([, g]) => (kind === 'model' ? g.kind === 'person' || g.kind === 'car' : g.kind === kind));
    sel.innerHTML = '<optgroup label="Models">' + groupOf('model').map(([k, g]) => `<option value="${esc(k)}">${esc(g.title)} (${g.n.toLocaleString()})</option>`).join('') + '</optgroup>' +
      '<optgroup label="Poses">' + groupOf('pose').map(([k, g]) => `<option value="${esc(k)}">${esc(g.title)} (${g.n.toLocaleString()})</option>`).join('') + '</optgroup>' +
      groupOf('animal-pose').map(([k, g]) => `<option value="${esc(k)}">${esc(g.title)} (${g.n.toLocaleString()})</option>`).join('');
    sel.addEventListener('change', () => pickGroup(sel.value));
    $('sn-more-q').addEventListener('input', e => { M.q = e.target.value; M.shown = PAGE; if (M.lists[M.group]) draw(); });
    $('sn-more-moreb').addEventListener('click', () => { M.shown += PAGE * 2; draw(); });
    $('sn-more-list').addEventListener('click', e => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      const row = rowsNow()[Number(b.dataset.i)], kind = M.index.groups[M.group].kind;
      if (row) (kind === 'pose' || kind === 'animal-pose' ? pose(row) : load(row));
    });
    $('sn-more-play').addEventListener('click', e => {
      if (!M.action) return;
      M.playing = !M.playing; M.last = performance.now();
      e.currentTarget.setAttribute('aria-pressed', String(M.playing));
      api.poke();
    });
    $('sn-more-time').addEventListener('input', e => {
      if (!M.action) return;
      M.playing = false; $('sn-more-play').setAttribute('aria-pressed', 'false');
      M.action.time = Number(e.target.value) / 100; M.mixer.update(0);
      api.poke();
    });
    $('sn-more-stop').addEventListener('click', () => {
      if (!M.mixer) return;
      M.mixer.stopAllAction(); M.mixer.update(0);      // back to the model's own stance
      stop(); api.poke();
    });
    const src = M.index.sources;
    $('sn-more-src').innerHTML = 'From <a href="' + esc(src.lp.site) + '" target="_blank" rel="noopener noreferrer">' + esc(src.lp.name) + '</a> and <a href="' +
      esc(src.six.site) + '" target="_blank" rel="noopener noreferrer">' + esc(src.six.name) + '</a>, fan sites built from the game’s files (' + esc(src.lp.build) +
      '). Not made by Vice Versa or Save Garage; the models are Rockstar’s. Each file is downloaded once and kept on this computer.';
    pickGroup(opts.find(([, g]) => g.kind === 'person')?.[0] || opts[0][0]);
  }

  (async () => {
    try { M.index = await json('extras-more/index.json'); } catch (e) { box.hidden = true; return; }
    wire();
    fetch('/api/extras/more/kept').then(r => (r.ok ? r.json() : null)).then(k => {
      if (k?.files) $('sn-more-kept').textContent = k.files.toLocaleString() + ' kept on this computer (' + mb(k.bytes) + '), in ' + k.folder;
    }).catch(() => {});
  })();
  return {step, stop};
}
