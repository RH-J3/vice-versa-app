// EXTRAS (Vice Versa only): A GAME CONTROLLER IN THE CAR EDITOR, laid out as in the game's own shops: the D-pad or the left stick
// walks the list and the tiles, A opens, B goes one step back, the shoulder buttons change the tab, Y takes a picture, the
// right stick turns the car. It presses the same keys as the keyboard does (studio-dock.js keys), so both do the same.
// Looked at only while a controller is plugged in and the page is in front; it never saves by itself.
const REPEAT = [380, 95];           // held down: the first step again after, then every (ms)
const DEAD = 0.28;                  // a resting stick isn't quite at 0
const BUTTONS = {12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight', 0: 'A', 1: 'Escape', 3: 'Y', 4: 'q', 5: 'e'};

// what is held on a pad: the names of its keys, the left stick read as the D-pad
export function held(pad) {
  const on = new Set();
  for (const [i, k] of Object.entries(BUTTONS)) if (pad.buttons[i]?.pressed) on.add(k);
  const [x = 0, y = 0] = pad.axes || [];
  if (Math.max(Math.abs(x), Math.abs(y)) > 0.6) on.add(Math.abs(x) > Math.abs(y) ? (x < 0 ? 'ArrowLeft' : 'ArrowRight') : (y < 0 ? 'ArrowUp' : 'ArrowDown'));
  return on;
}
export const stick = v => (Math.abs(v || 0) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

// press(key): one press. turn(x, y): the right stick, once a frame, -1 to 1. used(on): a controller is in use from now on, or gone
export function initPad({press, turn, used}) {
  let raf = 0, was = new Set(), next = new Map(), known = false;
  const pads = () => { try { return [...navigator.getGamepads()].filter(p => p?.connected && p.buttons.length >= 12); } catch { return []; } };
  const front = () => { try { return parent.document.hasFocus(); } catch { return document.hasFocus(); } };     // the editor is a frame of the app's page
  function look(now) {
    const list = pads();
    if (!list.length) { raf = 0; was = new Set(); next.clear(); if (known) used(known = false); return; }
    raf = requestAnimationFrame(look);
    if (document.hidden || !front()) return;
    const on = new Set(list.flatMap(p => [...held(p)]));
    for (const k of on) {
      const at = next.get(k);
      if (was.has(k) && !(/^Arrow/.test(k) && now >= at)) continue;
      next.set(k, now + REPEAT[was.has(k) ? 1 : 0]);
      if (!known) used(known = true);
      press(k);
    }
    was = on;
    const x = stick(list[0].axes?.[2]), y = stick(list[0].axes?.[3]);
    if (x || y) turn(x, y);
  }
  const start = () => { raf ||= requestAnimationFrame(look); };
  addEventListener('gamepadconnected', start);
  if (pads().length) start();
}
