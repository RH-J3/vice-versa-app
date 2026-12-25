// Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
/* Clothing & style, Tattoos: the parlours' designs as pictures on skin, with a body to pick the place on, the price, the
   parlour and what the character has now. wardrobe/tattoos.json (extras-tools/gen_tattoos.py) says what is known of each
   design, art/tattoo has the pictures. Nothing is written here: a card's switch is the page's own (data-tt, onTattoo in
   app.js, engine/tattoos.py). Hooks in app.js, marked EXTRAS: ttList asks wall() first, renderMain keeps the cards from
   one drawing to the next. Without the file the page is the list of names it was.
   figure() is for the tattoos of other characters too (extras-npctattoos.js): where a tattoo goes, on a small body. */
(() => {
  'use strict';
  const H = () => globalThis.SGExtrasHost;
  const FORMAT = 'vice-versa-tattoos/1', FILE = 'wardrobe/tattoos.json', DIR = 'art/tattoo/';
  const BLACK = 1, HIDDEN = 2, COLOUR = 4;                 // gen_tattoos.py: the flags of a design
  const D = {doc: null, busy: false, failed: false};
  // the two figures of the body map, our own drawing: a zone each, half of it mirrored; L and R are the sides of the picture
  const BODY = {
    lucia: {
      head: 'M100 9C103 9 106.5 9.3 109 11C111.5 12.7 113.7 15.7 114.8 19C115.9 22.3 115.8 27 115.6 31C115.4 35 114.6 39.5 113.6 43C112.6 46.5 110.7 49.7 109.6 52C108.5 54.3 107.7 54.8 107.2 57C106.7 59.2 106.6 62.8 106.8 65C107 67.2 107.1 68.4 108.4 70C109.7 71.6 115.9 73.5 114.5 74.5C113.1 75.5 104.8 76 100 76C95.2 76 86.9 75.5 85.5 74.5C84.1 73.5 90.3 71.6 91.6 70C92.9 68.4 93 67.2 93.2 65C93.4 62.8 93.3 59.2 92.8 57C92.3 54.8 91.5 54.3 90.4 52C89.3 49.7 87.4 46.5 86.4 43C85.4 39.5 84.6 35 84.4 31C84.2 27 84.1 22.3 85.2 19C86.3 15.7 88.5 12.7 91 11C93.5 9.3 97 9 100 9Z',
      torso: 'M100 78.5C104.7 78.5 110.2 76.8 114 77C117.8 77.2 120.9 78.8 123 80C125.1 81.2 125.9 81.5 126.5 84C127.1 86.5 126.9 91 126.6 95C126.3 99 125 104.2 124.6 108C124.2 111.8 124.6 114 124 118C123.4 122 121.9 127.3 121 132C120.1 136.7 118.7 141.3 118.6 146C118.5 150.7 119.4 155 120.6 160C121.8 165 124.3 171 125.6 176C126.9 181 127.9 186.5 128.4 190C128.9 193.5 133.3 195.8 128.6 197C123.9 198.2 109.5 197 100 197C90.5 197 76.1 198.2 71.4 197C66.7 195.8 71.1 193.5 71.6 190C72.1 186.5 73.1 181 74.4 176C75.7 171 78.2 165 79.4 160C80.6 155 81.5 150.7 81.4 146C81.3 141.3 79.9 136.7 79 132C78.1 127.3 76.6 122 76 118C75.4 114 75.8 111.8 75.4 108C75 104.2 73.7 99 73.4 95C73.1 91 72.9 86.5 73.5 84C74.1 81.5 74.9 81.2 77 80C79.1 78.8 82.2 77.2 86 77C89.8 76.8 95.3 78.5 100 78.5Z',
      armR: 'M128.6 82C129.5 79.8 132.7 82.2 134.5 83.5C136.3 84.8 138.1 86.8 139.2 90C140.3 93.2 140.5 98.3 141 103C141.5 107.7 141.4 113.2 142 118C142.6 122.8 143.4 127 144.5 132C145.6 137 147.2 142.3 148.6 148C149.9 153.7 151.3 160 152.6 166C153.9 172 155.2 179 156.4 184C157.6 189 158.6 192.2 159.6 196C160.6 199.8 162.1 203.2 162.6 207C163.1 210.8 163.1 216.2 162.4 219C161.7 221.8 159.9 224.5 158.6 224C157.3 223.5 155.5 219.3 154.6 216C153.7 212.7 153.7 208.2 153 204C152.3 199.8 151.7 196.3 150.4 191C149.1 185.7 147.1 178.2 145.4 172C143.7 165.8 141.6 159.7 140 154C138.4 148.3 137.1 143 136 138C134.9 133 134.3 128.7 133.4 124C132.5 119.3 131.2 114.5 130.4 110C129.6 105.5 129.1 101.7 128.8 97C128.5 92.3 127.6 84.2 128.6 82Z',
      armL: 'M71.4 82C70.5 79.8 67.3 82.2 65.5 83.5C63.7 84.8 61.9 86.8 60.8 90C59.7 93.2 59.5 98.3 59 103C58.5 107.7 58.6 113.2 58 118C57.4 122.8 56.6 127 55.5 132C54.4 137 52.8 142.3 51.4 148C50 153.7 48.7 160 47.4 166C46.1 172 44.8 179 43.6 184C42.4 189 41.4 192.2 40.4 196C39.4 199.8 37.9 203.2 37.4 207C36.9 210.8 36.9 216.2 37.6 219C38.3 221.8 40.1 224.5 41.4 224C42.7 223.5 44.5 219.3 45.4 216C46.3 212.7 46.3 208.2 47 204C47.7 199.8 48.3 196.3 49.6 191C50.9 185.7 52.9 178.2 54.6 172C56.3 165.8 58.4 159.7 60 154C61.6 148.3 62.9 143 64 138C65.1 133 65.7 128.7 66.6 124C67.5 119.3 68.8 114.5 69.6 110C70.4 105.5 70.9 101.7 71.2 97C71.5 92.3 72.4 84.2 71.4 82Z',
      legR: 'M128.8 199.5C133.2 201.9 130.4 207.9 130.6 214C130.8 220.1 130.5 228.3 129.8 236C129.1 243.7 127.8 252.3 126.6 260C125.4 267.7 123.2 276 122.6 282C122 288 122.9 291 123.2 296C123.5 301 124.7 306 124.6 312C124.5 318 123.7 325 122.6 332C121.5 339 119.4 347 118.2 354C117 361 115.7 368.3 115.4 374C115.1 379.7 115.9 384 116.4 388C116.9 392 118.8 395.3 118.6 398C118.4 400.7 116.8 403.1 115 404C113.2 404.9 109.1 404.8 107.6 403.5C106.1 402.2 106 399.6 106 396C106 392.4 107.3 387 107.6 382C107.9 377 107.9 372.3 107.8 366C107.7 359.7 107.5 351.3 107.2 344C106.9 336.7 106.1 329 106 322C105.9 315 106.3 308 106.6 302C106.9 296 108 292 108 286C108 280 107.2 273.7 106.6 266C106 258.3 104.9 248 104.2 240C103.5 232 102.9 224.3 102.6 218C102.3 211.7 102.2 205.1 102.4 202C102.6 198.9 99.6 199.9 104 199.5C108.4 199.1 124.4 197.1 128.8 199.5Z',
      legL: 'M71.2 199.5C66.8 201.9 69.6 207.9 69.4 214C69.2 220.1 69.5 228.3 70.2 236C70.9 243.7 72.2 252.3 73.4 260C74.6 267.7 76.8 276 77.4 282C78 288 77.1 291 76.8 296C76.5 301 75.3 306 75.4 312C75.5 318 76.3 325 77.4 332C78.5 339 80.6 347 81.8 354C83 361 84.3 368.3 84.6 374C84.9 379.7 84.1 384 83.6 388C83.1 392 81.2 395.3 81.4 398C81.6 400.7 83.2 403.1 85 404C86.8 404.9 90.9 404.8 92.4 403.5C93.9 402.2 94 399.6 94 396C94 392.4 92.7 387 92.4 382C92.1 377 92.1 372.3 92.2 366C92.3 359.7 92.5 351.3 92.8 344C93.1 336.7 93.9 329 94 322C94.1 315 93.7 308 93.4 302C93.1 296 92 292 92 286C92 280 92.8 273.7 93.4 266C94 258.3 95.1 248 95.8 240C96.5 232 97.1 224.3 97.4 218C97.7 211.7 97.8 205.1 97.6 202C97.4 198.9 100.4 199.9 96 199.5C91.6 199.1 75.6 197.1 71.2 199.5Z',
    },
    jason: {
      head: 'M100 8C103.3 8 107.3 8.3 110 10C112.7 11.7 114.8 14.5 116 18C117.2 21.5 117.1 26.8 117 31C116.9 35.2 116.4 39.3 115.4 43C114.4 46.7 112 50.5 111 53C110 55.5 109.8 56 109.6 58C109.4 60 109.3 63.1 109.8 65C110.3 66.9 110.7 68 112.4 69.5C114.1 71 122.1 72.8 120 74C117.9 75.2 106.7 76.5 100 76.5C93.3 76.5 82.1 75.2 80 74C77.9 72.8 85.9 71 87.6 69.5C89.3 68 89.7 66.9 90.2 65C90.7 63.1 90.6 60 90.4 58C90.2 56 90 55.5 89 53C88 50.5 85.6 46.7 84.6 43C83.6 39.3 83.1 35.2 83 31C82.9 26.8 82.8 21.5 84 18C85.2 14.5 87.3 11.7 90 10C92.7 8.3 96.7 8 100 8Z',
      torso: 'M100 79C106.3 79 114.2 76.4 119 76.6C123.8 76.8 126.6 78.6 129 80C131.4 81.4 132.8 82.2 133.6 85C134.4 87.8 134.4 92.8 134 97C133.6 101.2 132.1 105.8 131.4 110C130.7 114.2 130.8 117.3 130 122C129.2 126.7 127.6 133 126.8 138C126 143 125.2 147.3 125 152C124.8 156.7 125.1 161.3 125.4 166C125.7 170.7 126.5 175.7 127 180C127.5 184.3 128 189.2 128.2 192C128.4 194.8 132.7 196.2 128 197C123.3 197.8 109.3 197 100 197C90.7 197 76.7 197.8 72 197C67.3 196.2 71.6 194.8 71.8 192C72 189.2 72.5 184.3 73 180C73.5 175.7 74.3 170.7 74.6 166C74.9 161.3 75.2 156.7 75 152C74.8 147.3 74 143 73.2 138C72.4 133 70.8 126.7 70 122C69.2 117.3 69.3 114.2 68.6 110C67.9 105.8 66.4 101.2 66 97C65.6 92.8 65.6 87.8 66.4 85C67.2 82.2 68.6 81.4 71 80C73.4 78.6 76.2 76.8 81 76.6C85.8 76.4 93.7 79 100 79Z',
      armR: 'M135.8 82C137.1 79.6 141.2 81.9 143.6 83.5C146 85.1 148.5 87.9 150 91.5C151.5 95.1 152 100.4 152.4 105C152.8 109.6 152.1 114.3 152.4 119C152.7 123.7 153 128.2 154 133C155 137.8 157.3 142.7 158.6 148C159.9 153.3 161 159.2 161.6 165C162.2 170.8 161.9 178 162.4 183C162.9 188 163.6 191.2 164.6 195C165.6 198.8 167.9 202 168.6 206C169.3 210 169.4 215.8 168.6 219C167.8 222.2 165.5 225.3 164 225C162.5 224.7 160.5 220.3 159.4 217C158.3 213.7 158.3 209.2 157.6 205C156.9 200.8 156.5 197.2 155.2 192C153.9 186.8 151.8 180 150 174C148.2 168 146.1 161.5 144.6 156C143.1 150.5 142 145.8 141 141C140 136.2 139.5 131.8 138.8 127C138.1 122.2 137.1 116.8 136.6 112C136.1 107.2 136.1 103 136 98C135.9 93 134.5 84.4 135.8 82Z',
      armL: 'M64.2 82C62.9 79.6 58.8 81.9 56.4 83.5C54 85.1 51.5 87.9 50 91.5C48.5 95.1 48 100.4 47.6 105C47.2 109.6 47.9 114.3 47.6 119C47.3 123.7 47 128.2 46 133C45 137.8 42.7 142.7 41.4 148C40.1 153.3 39 159.2 38.4 165C37.8 170.8 38.1 178 37.6 183C37.1 188 36.4 191.2 35.4 195C34.4 198.8 32.1 202 31.4 206C30.7 210 30.6 215.8 31.4 219C32.2 222.2 34.5 225.3 36 225C37.5 224.7 39.5 220.3 40.6 217C41.7 213.7 41.7 209.2 42.4 205C43.1 200.8 43.5 197.2 44.8 192C46.1 186.8 48.2 180 50 174C51.8 168 53.9 161.5 55.4 156C56.9 150.5 58 145.8 59 141C60 136.2 60.5 131.8 61.2 127C61.9 122.2 62.9 116.8 63.4 112C63.9 107.2 63.9 103 64 98C64.1 93 65.5 84.4 64.2 82Z',
      legR: 'M128.2 199.5C132.6 201.9 130 207.9 130.4 214C130.8 220.1 130.8 228.3 130.4 236C130 243.7 129 252.3 128 260C127 267.7 124.9 276 124.4 282C123.9 288 124.7 291 125.2 296C125.7 301 127.2 306 127.2 312C127.2 318 126.3 325 125.2 332C124.1 339 121.7 347 120.4 354C119.1 361 117.7 368.3 117.4 374C117.1 379.7 117.7 384 118.4 388C119.1 392 121.5 395.2 121.4 398C121.3 400.8 119.7 403.5 117.6 404.5C115.5 405.5 110.4 405.4 108.6 404C106.8 402.6 106.6 399.7 106.6 396C106.6 392.3 108.1 387 108.4 382C108.7 377 108.4 372.3 108.2 366C108 359.7 107.5 351.3 107 344C106.5 336.7 105.5 329 105.4 322C105.3 315 105.8 308 106.2 302C106.6 296 107.8 292 107.8 286C107.8 280 106.6 273.7 106 266C105.4 258.3 104.6 248 104 240C103.4 232 102.9 224.3 102.6 218C102.3 211.7 102.2 205.1 102.4 202C102.6 198.9 99.7 199.9 104 199.5C108.3 199.1 123.8 197.1 128.2 199.5Z',
      legL: 'M71.8 199.5C67.4 201.9 70 207.9 69.6 214C69.2 220.1 69.2 228.3 69.6 236C70 243.7 71 252.3 72 260C73 267.7 75.1 276 75.6 282C76.1 288 75.3 291 74.8 296C74.3 301 72.8 306 72.8 312C72.8 318 73.7 325 74.8 332C75.9 339 78.3 347 79.6 354C80.9 361 82.3 368.3 82.6 374C82.9 379.7 82.3 384 81.6 388C80.9 392 78.5 395.2 78.6 398C78.7 400.8 80.3 403.5 82.4 404.5C84.5 405.5 89.6 405.4 91.4 404C93.2 402.6 93.4 399.7 93.4 396C93.4 392.3 91.9 387 91.6 382C91.3 377 91.6 372.3 91.8 366C92 359.7 92.5 351.3 93 344C93.5 336.7 94.5 329 94.6 322C94.7 315 94.2 308 93.8 302C93.4 296 92.2 292 92.2 286C92.2 280 93.4 273.7 94 266C94.6 258.3 95.4 248 96 240C96.6 232 97.1 224.3 97.4 218C97.7 211.7 97.8 205.1 97.6 202C97.4 198.9 100.3 199.9 96 199.5C91.7 199.1 76.2 197.1 71.8 199.5Z',
    },
  };
  // thin lines that tell the front from the back
  const LINES = {front: 'M80 90C86 88 92 89 97 92M120 90C114 88 108 89 103 92M100 104V126M98.600 168C99.500 170 100.500 170 101.400 168M91 34H95M105 34H109M97 45C99 46 101 46 103 45',
    back: 'M100 84V180M84 96C83 106 86 116 92 120M116 96C117 106 114 116 108 120M91 184C94 188 97 190 100 190C103 190 106 188 109 184M90 294H96M104 294H110'};
  // the parts of the body to pick from, and what the parlours' menu calls them. on: [figure, zone]
  const PARTS = [
    {k: 'head', name: 'Head and neck', areas: ['Head & Neck'], on: [['front', 'head'], ['back', 'head']]},
    {k: 'torso', name: 'Torso', areas: ['Torso'], on: [['front', 'torso']]},
    {k: 'back', name: 'The back', areas: ['Back'], on: [['back', 'torso']]},
    {k: 'armR', name: 'Right arm', areas: ['Right Arm'], on: [['front', 'armL'], ['back', 'armR']]},
    {k: 'armL', name: 'Left arm', areas: ['Left Arm'], on: [['front', 'armR'], ['back', 'armL']]},
    {k: 'legR', name: 'Right leg', areas: ['Right Leg', 'Front Legs'], on: [['front', 'legL']]},
    {k: 'legL', name: 'Left leg', areas: ['Left Leg', 'Front Legs'], on: [['front', 'legR']]},
    {k: 'calfR', name: 'Back of the right leg', areas: ['Back Right Leg', 'Back Legs'], on: [['back', 'legR']]},
    {k: 'calfL', name: 'Back of the left leg', areas: ['Back Left Leg', 'Back Legs'], on: [['back', 'legL']]},
  ];
  const AREA = {'Head & Neck': 'Head and neck', Torso: 'Torso', Back: 'The back', 'Right Arm': 'Right arm', 'Left Arm': 'Left arm', 'Right Leg': 'Right leg', 'Left Leg': 'Left leg',
    'Front Legs': 'Both legs, front', 'Back Right Leg': 'Back of the right leg', 'Back Left Leg': 'Back of the left leg', 'Back Legs': 'Both legs, back'};
  const ZONES = ['torso', 'legR', 'legL', 'armR', 'armL', 'head'];
  const partOf = k => PARTS.find(p => p.k === k);
  const has = (area, k) => !!partOf(k)?.areas.includes(area);

  async function load() {
    if (D.busy || D.doc) return;
    D.busy = true;
    try {
      const r = await fetch(FILE), j = r.ok ? await r.json() : null;
      if (j?.format !== FORMAT || !j.items || !Array.isArray(j.areas) || !Array.isArray(j.parlours)) throw new Error('not the list');
      D.doc = j;
    } catch { D.failed = true; }
    D.busy = false;
    H()?.ttDraw?.();
  }
  // what is known of a design, or null
  function facts(id) {
    const r = D.doc && Object.hasOwn(D.doc.items, id) ? D.doc.items[id] : null;
    if (!r) return null;
    const [a, price, shop, art, flags] = r;
    return {area: D.doc.areas[a] || '', price, parlour: D.doc.parlours[shop] || '', art: /^[0-9a-f]{16}$/.test(art) ? art : '', black: !!(flags & BLACK), hidden: !!(flags & HIDDEN), colour: !!(flags & (COLOUR | BLACK))};
  }
  // what the search looks in, besides the name the page has
  function words(id, lang) {
    const f = facts(id), n = D.doc?.names?.[id];
    return f ? [n?.[lang], n?.en, f.parlour, AREA[f.area], AREA[f.area] && H().T(AREA[f.area])] : [];
  }
  const url = f => (f?.art ? `${DIR}${f.art}.webp` : '');

  // one figure. lit: {zone: class}, marks: {zone: number}, tap: the zones are places to pick, part: only its 'top' or its 'low' half, dot: a spot on it
  function figure(who, side, {lit = {}, marks = {}, tap = false, part = '', dot = null} = {}) {
    const B = BODY[who] || BODY.lucia, {esc} = H();
    const zone = z => {
      const p = tap && PARTS.find(x => x.on.some(([f, q]) => f === side && q === z));
      return `<path class="z ${esc(lit[z] || '')}" d="${B[z]}"${p ? ` data-ttw-part="${p.k}"` : ''}/>`;
    };
    const at = {head: [100, 32], torso: [100, side === 'back' ? 118 : 136], armR: [who === 'jason' ? 152 : 144, 142], armL: [who === 'jason' ? 48 : 56, 142], legR: [117, 262], legL: [83, 262]};
    const mark = z => (marks[z] ? `<g class="m" transform="translate(${at[z]})"><circle r="13"/><text y="5.5" text-anchor="middle">${marks[z]}</text></g>` : '');
    return `<svg class="ttw-body is-${side}" viewBox="${tap ? '24 0 152 412' : {top: '26 2 148 222', low: '26 186 148 222'}[part] || '30 2 140 408'}" aria-hidden="true" focusable="false">${ZONES.map(zone).join('')}<path class="ln" d="${LINES[side]}"/>${ZONES.map(mark).join('')}${dot ? `<circle class="d" cx="${dot[0]}" cy="${dot[1]}" r="9.5"/>` : ''}</svg>`;
  }

  // the place names of the game's other people's tattoos (engine/npctattoos.py) -> the zone on the small body
  const NPC = [[/neck|head|brow|temple|forehead|face/i, 'front', 'head'], [/collarbone|chest|stomach|belly|ribs|torso|breast|hip/i, 'front', 'torso'],
    [/right (upper |fore)?(arm|elbow|shoulder|wrist|hand)/i, 'front', 'armL'], [/left (upper |fore)?(arm|elbow|shoulder|wrist|hand)/i, 'front', 'armR'],
    [/right calf/i, 'back', 'legR'], [/left calf/i, 'back', 'legL'], [/right (thigh|leg|knee|foot)/i, 'front', 'legL'], [/left (thigh|leg|knee|foot)/i, 'front', 'legR']];
  // the spot in that zone: how far from the middle, how far down
  const SPOTS = [[/hand/i, 62, 210], [/forearm/i, 50, 168], [/wrist/i, 56, 190], [/elbow/i, 45, 136], [/shoulder/i, 34, 91], [/upper arm/i, 39, 114], [/neck/i, 6, 65], [/chest \((left|right)/i, 13, 103],
    [/ribs/i, 19, 131], [/lower belly/i, 0, 184], [/belly/i, 10, 160], [/upper back/i, 14, 100], [/lower back/i, 0, 176], [/thigh/i, 16, 236], [/calf/i, 15, 314]];
  function placeFigure(who, place) {
    const p = String(place || '');
    if (!p) return `<span class="ttw-mini is-none">${figure(who, 'front', {part: 'top'})}</span>`;
    let side = 'front', zones = [];
    if (/^back of neck/i.test(p)) { side = 'back'; zones = ['head']; }
    else if (/^backs of legs/i.test(p)) { side = 'back'; zones = ['legR', 'legL']; }
    else if (/arms/i.test(p)) { side = 'back'; zones = ['torso', 'armR', 'armL']; }
    else if (/\bback\b/i.test(p) && !/calf/i.test(p)) { side = 'back'; zones = ['torso']; }
    else { const m = NPC.find(([re]) => re.test(p)); if (m) { side = m[1]; zones = [m[2]]; } }
    const s = zones.length === 1 && SPOTS.find(([re]) => re.test(p)), sign = (/left/i.test(p) ? 1 : /right/i.test(p) ? -1 : 0) * (side === 'front' ? 1 : -1);
    const dot = s ? [Math.round(100 + sign * s[1] * (who === 'jason' && /^arm/.test(zones[0]) ? 1.13 : 1)), s[2]] : null;
    return `<span class="ttw-mini">${figure(who, side, {lit: Object.fromEntries(zones.map(z => [z, dot ? 'lit' : 'on'])), dot, part: /^leg/.test(zones[0]) ? 'low' : 'top'})}</span>`;
  }

  // ---- the body in 3D (ui/closet-stage.js), in a white tank top and shorts, so that arms, legs and neck are free: what the
  // save and the picks put on the skin, and the design that is being looked at, worn or not. The drawing on the skin is
  // wardrobe/viewer-tattoo.js; what lies under the top or the shorts is drawn on over them here (print3d), nobody undresses
  // for it. On a computer it opens with the page, on a phone when it is asked for.
  const WEAR = {lucia: ['cd418e98', '2c1bc754'], jason: ['dea658c2', 'a5eaa271']};
  const VIEWS = {'': {fit: 1.86, az: -18, el: 3}, head: {on: 'head', fit: 0.62, az: -16, el: 2}, torso: {fit: 0.95, up: 0.32, az: -8, el: 2}, back: {fit: 0.95, up: 0.32, az: 176, el: 2},
    armR: {fit: 1.05, up: 0.28, az: -64, el: 2}, armL: {fit: 1.05, up: 0.28, az: 64, el: 2}, legR: {fit: 1.1, up: -0.42, az: -34, el: 2}, legL: {fit: 1.1, up: -0.42, az: 34, el: 2}, calfR: {fit: 0.95, up: -0.5, az: 200, el: 2}, calfL: {fit: 0.95, up: -0.5, az: 160, el: 2}};
  const B3 = {can: null, el: null, box: null, stage: null, opening: null, who: '', look: '', part: '', over: 0, watch: 0, gone: 0, failed: false, asked: false, job: 0, Tt: null, N: null, worn: [], prints: new Map(), cloth: '', turn: Promise.resolve()};
  const wide = () => !globalThis.matchMedia || matchMedia('(min-width: 900px)').matches;
  // is the drawing on the skin there at all, and is a 3D view something this computer shows?
  function body3d() {
    const h = H().ttBody;
    if (!h || B3.failed || H().S.models3d?.failed) return false;
    if (B3.can == null) { B3.can = false; Promise.all(['tattoo', 'npc'].map(f => import(`./wardrobe/viewer-${f}.js${h.ver()}`))).then(([m, n]) => { if (typeof m.whereIs === 'function') { B3.can = true; B3.Tt = m; B3.N = n.BODY_LAYERS; H().ttDraw(); } }).catch(() => {}); }
    return B3.can;
  }
  const open3d = () => body3d() && (wide() ? !navigator.connection?.saveData || B3.asked : B3.asked);
  const say3d = (name = '', text = '') => { const e = B3.el?.querySelector('.ttw-say'); if (e) e.innerHTML = `${name ? `<b data-no-i18n>${H().esc(name)}</b> ` : ''}${text ? `<span>${H().esc(H().T(text))}</span>` : ''}`; };
  function drop3d() {
    clearInterval(B3.watch); clearTimeout(B3.over); unprint();
    try { B3.stage?.dispose(); } catch { /* gone already */ }
    B3.el?.remove();
    Object.assign(B3, {el: null, box: null, stage: null, opening: null, who: '', look: '', watch: 0, gone: 0, job: B3.job + 1});
  }
  // after every drawing of the wall: the one 3D view into its place, and in it what the page says now
  function put3d(who, part) {
    const ph = document.querySelector('.ttw-live');
    if (!ph) return;
    if (!B3.el) {
      B3.el = document.createElement('div'); B3.el.className = 'ttw-l3';
      B3.el.innerHTML = '<div class="clo-stage"></div><p class="ttw-say" role="status"></p>'; B3.box = B3.el.firstChild;
      say3d('', 'Loading the 3D model…');
      B3.watch = setInterval(() => { if (B3.el?.isConnected) { B3.gone = 0; if (signOf(cloth()) !== B3.cloth) prints3d(); } else if (++B3.gone > 2) drop3d(); }, 1500);      // the page was left: the graphics memory back
    }
    if (B3.el.parentNode !== ph) ph.append(B3.el);
    const box = B3.box;
    if (!B3.stage && !B3.opening) B3.opening = H().ttBody.open(box, {who}).then(s => {
      if (B3.box !== box) { s.dispose(); return; }
      B3.stage = s; s.lighting?.backdrop('gradient', {colour: '#33213f'}); sync3d(who, part);      // no room around: the camera goes close to the body from every side
    }).catch(e => { console.error('Tattoos in 3D:', e); B3.failed = true; drop3d(); H().ttDraw(); }).finally(() => { B3.opening = null; });
    else if (B3.stage) sync3d(who, part);
  }
  async function sync3d(who, part) {
    const s = B3.stage, job = ++B3.job;
    try {
      if (B3.who !== who) {
        B3.who = who; B3.look = ''; B3.part = part; say3d('', 'Loading the 3D model…'); unprint(); B3.el.classList.remove('is-on');
        s.frame({on: 'body', fov: 26, ...VIEWS[part]}, {instant: true});
        await s.wear(who, WEAR[who]);
        const ok = await s.dressed(45000);
        if (B3.stage !== s || B3.who !== who) return;
        if (!ok) throw new Error('not drawn');
        B3.el.classList.add('is-on');
        s.frame({on: 'body', fov: 26, ...VIEWS[B3.part]}, {instant: true});
      } else if (B3.part !== part) { B3.part = part; B3.look = ''; s.frame({on: 'body', fov: 26, ...VIEWS[part]}); }
      if (job === B3.job || !B3.look) await look3d(B3.look, !!B3.look);
    } catch (e) { if (B3.stage === s) { console.error('Tattoos in 3D:', e); B3.failed = true; drop3d(); H().ttDraw(); } }
  }
  // a design on the skin and the camera at its place; none: only what is worn
  async function look3d(id, go = true) {
    const s = B3.stage;
    B3.look = id || '';
    if (!s || !B3.el?.classList.contains('is-on')) return;
    const o = id && nameFor(id), at = await s.viewer.tattoo?.(id || null, {look: go});
    if (B3.stage !== s || B3.look !== (id || '')) return;
    if (id && !at && go) s.frame({on: 'body', fov: 26, ...VIEWS[PARTS.find(p => has(facts(id)?.area, p.k))?.k || '']});
    await prints3d();
    if (B3.stage !== s || B3.look !== (id || '')) return;
    if (!id) say3d('', wide() ? 'Point at a design to see it on the body.' : 'Tap a design to see it on the body.');
    else say3d(o, !at ? 'Where exactly it goes isn’t known.' : B3.prints.get(id)?.under ? 'Under the clothes. Drawn on top of them here, so you can see it.' : at.covered ? 'This tattoo is under the clothes.' : AREA[facts(id)?.area]);
  }
  // ---- a design over the clothes: where its place lies under the top or the shorts it is drawn on them, as if printed, so
  // spot and size can be seen. The cloth's own points and bones carry it, so it moves with the body
  const layerOf = o => Object.entries(B3.N || {}).find(([g]) => o.name.startsWith(g))?.[1] || '';
  function cloth() {
    const v = B3.stage?.viewer.three?.()?.viewer, out = [];
    for (const [k, x] of v?.slots || []) if (!k.startsWith('base-') && x.root?.visible) x.root.traverse(o => { if (o.isSkinnedMesh && o.visible && o.geometry.getAttribute('position')) out.push(o); });
    return out;
  }
  const signOf = over => over.map(o => `${o.uuid}${o.geometry.uuid}${o.geometry.getAttribute('position').version}`).join();
  const OWN = ['position', 'normal', 'skinIndex', 'skinWeight'];             // the cloth's own points, shared with it and not to be thrown away
  function unprint(keep = []) {
    for (const [id, p] of B3.prints) if (!keep.includes(id)) { p.list.forEach(m => { m.removeFromParent(); OWN.forEach(x => m.geometry.deleteAttribute(x)); m.geometry.dispose(); }); p.mat?.map.dispose(); p.mat?.dispose(); B3.prints.delete(id); }
  }
  // the worn ones and the one looked at, no others; all of them anew when the clothes were (a finer model came in)
  const prints3d = () => (B3.turn = B3.turn.then(drawPrints));
  const pics = new Map();
  const picOf = id => {
    if (!pics.has(id)) { const i = new Image(); i.src = `${DIR}${B3.Tt.spotOf(id).art}.webp`; pics.set(id, i.decode().then(() => i, () => null)); }
    return pics.get(id);
  };
  async function drawPrints() {
    const s = B3.stage;
    if (!s || !B3.Tt || !B3.el?.classList.contains('is-on')) return;
    try {
      const want = [...new Set([...B3.worn, B3.look])].filter(id => id && B3.Tt.spotOf(id)), imgs = await Promise.all(want.map(picOf));
      for (const id of pics.keys()) if (!want.includes(id)) pics.delete(id);
      if (B3.stage !== s || !B3.el?.classList.contains('is-on')) return;
      const over = cloth(), now = signOf(over), old = B3.prints.size;
      unprint(now === B3.cloth ? want : []); B3.cloth = now;
      let n = old - B3.prints.size;
      want.forEach((id, i) => { if (imgs[i] && !B3.prints.has(id)) { B3.prints.set(id, print3d(s, over, id, B3.Tt.spotOf(id), imgs[i])); n++; } });
      // the design looked at stands alone on its place: a worn one it would lie on goes from the cloth for as long
      const seen = B3.prints.get(B3.look);
      for (const [, p] of B3.prints) {
        const on = p === seen || !seen?.at || !p.at || seen.at.distanceTo(p.at) > (seen.size + p.size) * 0.4;
        for (const m of p.list) if (m.visible !== on) { m.visible = on; n++; }
      }
      if (n) s.viewer.three()?.viewer.render?.();
    } catch (e) { console.warn('Tattoos in 3D, over the clothes:', e); }
  }
  function print3d(s, over, id, spot, img) {
    const {THREE, viewer: v} = s.viewer.three();
    v.scene.updateMatrixWorld(true);                                             // (a piece that has just come in isn't where it belongs yet)
    const none = {list: [], mat: null, under: false, at: null}, at = B3.Tt.whereIs(THREE, v.base.root, layerOf, B3.who, id);
    if (!at) return none;
    const mark = [...spot.marks].sort((a, b) => b[3] - a[3])[0], c = mark[5] || [0, 0, 1, 1], cw = (c[2] - c[0]) * img.width, ch = (c[3] - c[1]) * img.height;
    const wide = (mark[6] || 1) * cw / ch, W = wide >= 1 ? at.size : at.size * wide, tall = W / wide, S = 512, E = 4 / S;
    const p = new THREE.Vector3(), [A, B, C, N, sum, right] = Array.from({length: 6}, () => new THREE.Vector3()), out = at.out.clone(), up = at.up.clone();
    const pts = over.map(o => { const n = o.geometry.getAttribute('position').count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld).sub(at.at).toArray(a, i * 3); return a; });
    const corners = over.map((o, k) => o.geometry.index?.array || Uint32Array.from({length: pts[k].length / 3}, (_, i) => i));
    const tri = (k, t) => { const a = pts[k], ix = corners[k]; A.fromArray(a, ix[t] * 3); B.fromArray(a, ix[t + 1] * 3); C.fromArray(a, ix[t + 2] * 3); N.copy(B).sub(A).cross(p.copy(C).sub(A)); };
    // the way the cloth faces there as a whole: one corner of the skin alone may be tilted
    corners.forEach((ix, k) => { for (let t = 0; t + 2 < ix.length; t += 3) { tri(k, t); const d = p.copy(A).add(B).add(C).divideScalar(3).dot(out); if (d > -0.12 && d < 0.3 && N.dot(out) > 0.2 * N.length() && p.addScaledVector(out, -d).length() < at.size / 2) sum.add(N); } });
    if (sum.lengthSq()) out.copy(sum.normalize());
    if (mark[0] === 'T') { out.y = 0; out.normalize(); }                         // chest and back: seen level, as the skin's own drawing runs down them
    up.addScaledVector(out, -up.dot(out)).normalize(); right.copy(up).cross(out);
    const list = [], meshes = [];
    let under = false;
    over.forEach((o, k) => {
      const a = pts[k], ix = corners[k], n = a.length / 3, uv = new Float32Array(n * 2), deep = new Float32Array(n), keep = [];
      for (let i = 0; i < n; i++) { p.fromArray(a, i * 3); uv[i * 2] = E + (1 - 2 * E) * (p.dot(right) / W + 0.5); uv[i * 2 + 1] = E + (1 - 2 * E) * (p.dot(up) / tall + 0.5); deep[i] = p.dot(out); }
      for (let t = 0; t + 2 < ix.length; t += 3) {
        const q = [ix[t], ix[t + 1], ix[t + 2]], x = q.map(i => uv[i * 2]), y = q.map(i => uv[i * 2 + 1]), d = q.map(i => deep[i]);
        if (Math.max(...x) < 0 || Math.min(...x) > 1 || Math.max(...y) < 0 || Math.min(...y) > 1 || Math.min(...d) < -0.15 || Math.max(...d) > 0.3) continue;
        tri(k, t);
        if (N.dot(out) < 0.05 * N.length()) continue;
        keep.push(...q);
        const side = (i, j) => (x[j] - x[i]) * (0.5 - y[i]) - (y[j] - y[i]) * (0.5 - x[i]), r = [side(0, 1), side(1, 2), side(2, 0)];
        under ||= r.every(z => z >= 0) || r.every(z => z <= 0);
      }
      if (keep.length) meshes.push([o, uv, keep]);
    });
    if (!meshes.length) return none;
    // white leaves the cloth as it is, so its folds and its light stay in the picture
    const cv = document.createElement('canvas'), g = (cv.width = cv.height = S, cv.getContext('2d'));
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.globalAlpha = 0.92; g.drawImage(img, c[0] * img.width, c[1] * img.height, cw, ch, 4, 4, S - 8, S - 8);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({map, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false, fog: false});
    for (const [o, uv, keep] of meshes) {
      const geo = new THREE.BufferGeometry();
      for (const x of OWN) if (o.geometry.getAttribute(x)) geo.setAttribute(x, o.geometry.getAttribute(x));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(keep);
      const m = new THREE.SkinnedMesh(geo, mat);
      m.frustumCulled = false; m.renderOrder = 6; m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.bindMode = o.bindMode; m.bind(o.skeleton, o.bindMatrix); v.scene.add(m); list.push(m);
    }
    return {list, mat, under, at: at.at.clone(), size: at.size};
  }
  let nameFor = () => '';

  const SORTS = [['name', 'Name'], ['low', 'Lowest price'], ['high', 'Highest price']];
  const INKS = [['', 'Any ink'], ['black', 'Black ink'], ['colour', 'In color']];
  const LIMB = a => (/Arm|Leg/.test(a) ? 'is-limb' : a === 'Back' ? 'is-back' : 'is-flat');

  // c: {who, W, R, list: the designs that pass the search and "Show", state, name, exp, page, lang, any: whether a search or a filter is on}
  function wall(c) {
    if (!D.doc) { if (D.failed) return ''; load(); return `<p class="note" role="status">${H().esc(H().T('Loading…'))}</p>`; }
    const {esc, T, ic, nf} = H(), {W, who} = c, her = who === 'lucia';
    const nameOf = o => { const n = D.doc.names?.[o.id]; return n ? n[c.lang] || n.en : c.name(o); };
    const opt = (rows, now) => rows.map(([v, l, own]) => `<option value="${esc(v)}"${v === now ? ' selected' : ''}${own ? ' data-no-i18n' : ''}>${esc(own ? l : T(l))}</option>`).join('');
    const shopNow = W.ttShop || '', inkNow = W.ttInk || '', sort = W.ttSort || 'name', part = partOf(W.ttPart) ? W.ttPart : '';
    const rows = c.list.map(o => ({o, f: facts(o.id) || {area: '', price: 0, parlour: '', art: ''}})).filter(({f}) => (!shopNow || (shopNow === '-' ? !f.parlour : f.parlour === shopNow)) && (!inkNow || f.colour === (inkNow === 'colour')));
    const count = k => rows.filter(({f}) => has(f.area, k)).length, shown = part ? rows.filter(({f}) => has(f.area, part)) : rows;
    const coll = new Intl.Collator(c.lang), byName = (a, b) => coll.compare(nameOf(a.o), nameOf(b.o)) || (a.o.style || '').localeCompare(b.o.style || '') || a.o.id.localeCompare(b.o.id);
    shown.sort((a, b) => (sort === 'low' ? a.f.price - b.f.price : sort === 'high' ? b.f.price - a.f.price : 0) || byName(a, b));

    // what the character wears once the picks are saved, by the zone it is on
    const worn = c.all.filter(o => c.state(o.id).show.worn).map(o => ({o, f: facts(o.id)})), marks = {front: {}, back: {}}, lit = {front: {}, back: {}};
    for (const p of PARTS) {
      const n = worn.filter(({f}) => f && has(f.area, p.k)).length;
      for (const [side, z] of p.on) {
        if (p.k === part) lit[side][z] = 'on'; else if (!count(p.k)) lit[side][z] = 'off';
        if (n && side === p.on[0][0]) marks[side][z] = n;
      }
    }
    const chips = [['', 'Whole body', rows.length], ...PARTS.map(p => [p.k, p.name, count(p.k)])].map(([k, l, n]) =>
      `<li><button type="button" class="ttw-chip${k === part ? ' is-on' : ''}" data-ttw-part="${k}" aria-pressed="${k === part}"${n || k === part ? '' : ' disabled'}><span>${esc(T(l))}</span> <b data-no-i18n>${nf.format(n)}</b></button></li>`).join('');
    const thumb = ({o, f}) => `<li><span class="ttw-dot">${f?.art ? `<img src="${esc(url(f))}" alt="" width="48" height="48" loading="lazy" decoding="async">` : ic('palette')}</span><span data-no-i18n>${esc(nameOf(o))}</span></li>`;
    const live = open3d(), most = live && wide() ? 3 : 6;
    nameFor = id => { const o = c.all.find(x => x.id === id); return o ? nameOf(o) : ''; };
    if (live) { B3.worn = worn.map(x => x.o.id); queueMicrotask(() => put3d(who, part)); }
    const ask = !live && body3d() && !wide() ? `<button type="button" class="btn small ttw-ask" data-ttw-3d>${ic('eye')}<span>${esc(T('See them on the body'))}</span></button>` : '';
    const side = `<div class="ttw-side">${live ? '<div class="ttw-live" data-key="ttw-live" data-morph-own></div>' : ''}<div class="ttw-map"><div class="ttw-figs">${figure(who, 'front', {lit: lit.front, marks: marks.front, tap: true})}${figure(who, 'back', {lit: lit.back, marks: marks.back, tap: true})}</div>
        <p class="ttw-cap" aria-hidden="true"><span>${esc(T('Front view'))}</span><span>${esc(T('Back view'))}</span></p></div>
        <div class="ttw-now"><h4>${esc(T(her ? 'Tattoos on Lucia' : 'Tattoos on Jason'))}</h4>${worn.length ? `<ul role="list">${worn.slice(0, most).map(thumb).join('')}</ul>${worn.length > most ? `<p class="note">${esc(T(`and ${nf.format(worn.length - most)} more`))}</p>` : ''}` : `<p class="note">${esc(T('No parlour tattoo yet.'))}</p>`}${ask}</div></div>`;

    const card = ({o, f}) => {
      const {h, p, show} = c.state(o.id), k = `${who}:${o.id}`, name = nameOf(o), add = p ? p.op !== 'remove' : false;
      const half = h.owned !== h.worn && !p, can = mark => (p ? true : show[mark] ? c.exp : o.way === 'game' || c.exp), free = can('worn') || (half && can('owned'));
      const state = p ? (add ? 'is-add' : 'is-out') : h.owned && h.worn ? 'is-has' : half ? 'is-half' : '';
      const line = p ? (add ? 'Added when you save' : 'Removed when you save') : h.owned && h.worn ? 'Has it now' : half ? (h.owned ? 'Owned, not worn' : 'Worn, not owned') : '';
      const verb = p ? 'Undo' : show.worn ? 'Remove' : 'Add', label = `${name}${o.style ? `, ${T(o.style)}` : ''}`;
      const sw = (mark, text) => `<label class="ttw-do"><input type="checkbox" role="switch" data-tt="${esc(k)}" data-tt-mark="${mark}" aria-label="${esc(half ? `${label}: ${T(mark === 'owned' ? 'Owned' : 'Worn')}` : label)}"${show[mark] ? ' checked' : ''}${can(mark) ? '' : ' disabled'}><span>${esc(T(text))}</span></label>`;
      const why = f.hidden ? 'This design shows bare skin, so there is no picture of it here.' : 'There is no picture of this one yet.';
      return `<li class="ttw-card ${state}${free ? '' : ' is-locked'}" data-key="tt-${esc(o.id)}"><span class="ttw-pic ${LIMB(f.area)}">${f.art ? `<img src="${esc(url(f))}" alt="" loading="lazy" decoding="async">` : `<span class="ttw-none">${ic('palette')}<span>${esc(T(why))}</span></span>`}
          ${line ? `<span class="ttw-state">${esc(T(line))}</span>` : ''}</span>
        <span class="ttw-txt"><b class="nm" data-no-i18n>${esc(name)}</b><span class="ttw-where">${f.area ? `<span>${esc(T(AREA[f.area]))}</span>` : ''}${o.style ? `<span${f.colour ? ' class="ttw-ink"' : ''}>${esc(T(o.style))}</span>` : ''}</span>
          <span class="ttw-shop"><b data-no-i18n>$${nf.format(f.price)}</b>${f.parlour ? `<span data-no-i18n>${esc(f.parlour)}</span>` : `<span>${esc(T('Standard design'))}</span>`}</span></span>
        ${half ? `<span class="ttw-two">${sw('owned', show.owned ? 'Remove' : 'Mark as owned')}${sw('worn', show.worn ? 'Remove' : 'Show on body')}</span>` : sw('worn', verb)}</li>`;
    };
    const lim = W.ttLimit || c.page, cards = shown.slice(0, lim), left = shown.length - cards.length;
    const bar = `<div class="ttw-bar"><label><span>${esc(T('Ink'))}</span><select data-ttw-f="ttInk">${opt(INKS, inkNow)}</select></label>
        <label><span>${esc(T('Parlour'))}</span><select data-ttw-f="ttShop">${opt([['', 'Any parlour'], ['-', 'Standard designs'], ...D.doc.parlours.map(x => [x, x, 1])], shopNow)}</select></label>
        <label><span>${esc(T('Sort by'))}</span><select data-ttw-f="ttSort">${opt(SORTS, sort)}</select></label></div>`;
    return `<div class="ttw${live ? ' has-live' : ''} is-${who}">${side}<div class="ttw-main"><ul class="ttw-parts" role="list" aria-label="${esc(T('Where on the body'))}">${chips}</ul>${bar}
        <p class="note tt-count" role="status">${esc(T(`${nf.format(shown.length)} tattoos shown.`))}</p>
        ${cards.some(({f}) => f.black && f.art) ? `<p class="note ttw-black">${esc(T('The designs marked Colored are in color in the game. Their colors aren’t known, so the picture shows the same design in black.'))}</p>` : ''}
        ${cards.length ? `<ul class="ttw-grid" role="list">${cards.map(card).join('')}</ul>` : `<div class="empty"><p>${esc(T('No tattoos match. Clear the search or pick another filter.'))}</p></div>`}
        ${left > 0 ? `<div class="more"><button type="button" class="btn small" data-act="wd-tt-more">${esc(T(`Show more (${nf.format(left)} left)`))}</button></div>` : ''}</div></div>`;
  }

  // renderMain draws the page new: the wall that is on it is patched instead, so its pictures stay loaded
  function keep(main, morph) {
    const old = main.querySelector('#tt-items');
    if (!old?.querySelector('.ttw-grid')) return null;
    return () => {
      const now = main.querySelector('#tt-items');
      if (!now?.querySelector('.ttw-grid') || !now.querySelector('.ttw')?.classList.contains(old.querySelector('.ttw').className.split(' ').pop())) return;
      now.replaceWith(old); morph(old, now);
    };
  }

  const set = (k, v) => { const W = H().S.wd; if (v) W[k] = v; else delete W[k]; delete W.ttLimit; H().ttDraw(); };
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-ttw-part]');
    if (b) {
      const k = b.dataset.ttwPart, fig = !!b.closest('svg');
      set('ttPart', fig && H().S.wd.ttPart === k ? '' : k);            // a second tap on the figure: the whole body again
      const on = document.querySelector('.ttw-parts .is-on'), ul = on?.closest('ul');         // the row of places on a phone
      if (ul) { const x = on.getBoundingClientRect(), y = ul.getBoundingClientRect(); ul.scrollBy({left: x.left + x.width / 2 - y.left - y.width / 2, behavior: 'smooth'}); }
      return;
    }
    if (e.target.closest?.('.ttw-card.is-locked')) H().toast(H().T('Turn on Experimental options at the top of this page first.'));
  });
  // a design pointed at, or put on: it is on the 3D body at once
  const cardId = e => e.target.closest?.('.ttw-card')?.dataset.key?.slice(3) || '';
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || !B3.stage) return;
    const id = cardId(e);
    if (!id || id === B3.look) return;
    clearTimeout(B3.over); B3.over = setTimeout(() => look3d(id), 180);
  });
  document.addEventListener('focusin', e => { const id = B3.stage && e.target.matches?.('.ttw-do input:focus-visible') && cardId(e); if (id && id !== B3.look) look3d(id); });
  document.addEventListener('click', e => {
    if (e.target.closest?.('[data-ttw-3d]')) { B3.asked = true; H().ttDraw(); return; }
    const id = B3.stage && e.target.closest?.('.ttw-card.is-locked, .ttw-pic') && cardId(e);              // (a tap on its picture shows it, "Add" puts it on)
    if (id) { clearTimeout(B3.over); look3d(id); }
  });
  document.addEventListener('change', e => {
    const el = B3.stage && e.target.matches?.('.ttw-do input') ? e.target : null;
    if (el) { clearTimeout(B3.over); look3d(el.checked ? cardId(e) : '', el.checked); }
  });
  document.addEventListener('change', e => { const el = e.target.closest?.('[data-ttw-f]'); if (el) set(el.dataset.ttwF, el.value); });
  globalThis.SGExtrasTattoos = {wall, keep, facts, words, placeFigure, load};
})();
