// EXTRAS (Vice Versa only): bakes the light of Vice Studio's garage into ui/studio-bake/ (see tracer.js for what and how).
// Run it again whenever the room in ui/studio-next.js changes (a wall, a lamp, a colour, a time of day):
//
//     node extras-tools/studio-bake/bake.mjs            all three times of day
//     node extras-tools/studio-bake/bake.mjs night      one of them
//
// Needs Node and Playwright with its Chromium (npm i playwright). A few minutes on an ordinary processor; no graphics
// card is used for the light itself. Options: --rays=256 --lampRays=256 --bounces=4 --lamp=1 --sky=1 --sun=1 --bounce=1 --png
import {createServer} from 'node:http';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url)), UI = path.resolve(here, '../../ui'), OUT = path.join(UI, 'studio-bake');
const {chromium} = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), opt = {};
for (const a of args.filter(a => a.startsWith('--'))) { const [k, v] = a.slice(2).split('='); opt[k] = v === undefined ? true : Number(v); }
const tods = args.filter(a => !a.startsWith('--'));
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.hdr': 'application/octet-stream'};

const server = createServer(async (req, res) => {
  const file = path.join(UI, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(UI)) { res.writeHead(403).end(); return; }
  try { const body = await readFile(file); res.writeHead(200, {'content-type': TYPES[path.extname(file)] || 'application/octet-stream'}).end(body); } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  const page = await browser.newPage({viewport: {width: 640, height: 360}});
  page.on('console', m => { if (m.text().startsWith('[bake')) console.log(m.text()); });
  page.on('pageerror', e => console.error(String(e)));
  // ?bake=0: the room as it is built, without an older bake on it; ?hold=1: the page draws nothing by itself
  await page.goto(`http://127.0.0.1:${server.address().port}/studio-next.html?gl=1&hold=1&level=lite&bake=0`);
  await page.waitForFunction(() => globalThis.ViceStudio, null, {timeout: 180000});
  await page.addScriptTag({content: await readFile(path.join(here, 'tracer.js'), 'utf8')});
  const all = await page.evaluate(() => Object.keys(ViceStudio.TOD));
  let meta = {};
  try { meta = JSON.parse(await readFile(path.join(OUT, 'garage.json'), 'utf8')); } catch { /* the first bake */ }
  const hash = await page.evaluate(() => ViceStudio.BAKE.hash);
  if (meta.hash !== hash) meta = {hash, tods: {}};
  await mkdir(OUT, {recursive: true});
  for (const tod of tods.length ? tods : all) {
    if (!all.includes(tod)) throw new Error('no such time of day: ' + tod + ' (' + all.join(', ') + ')');
    const got = await page.evaluate(([t, o]) => window.bakeGarage(t, o), [tod, opt]);
    const file = `garage-${tod}.webp`;
    await writeFile(path.join(OUT, file), Buffer.from(got.webp.split(',')[1], 'base64'));
    if (got.png) await writeFile(path.join(OUT, `garage-${tod}.png`), Buffer.from(got.png.split(',')[1], 'base64'));
    meta.tods[tod] = {file, scale: got.stats.scale};
    await writeFile(path.join(OUT, 'garage.json'), JSON.stringify(meta, null, 1) + '\n');
    console.log('wrote', file, got.stats.seconds + ' s');
  }
} finally {
  await browser.close();
  server.close();
}
