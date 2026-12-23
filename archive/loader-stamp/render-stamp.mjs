// Renders the loader's stamp (scripts/stamp-scene.js) to a short film with its own opacity, so the page
// ships no 3D. RUN THIS AFTER ANY CHANGE TO THE STAMP:
//   node --experimental-strip-types scripts/render-stamp.mjs <path to ffmpeg> [path to chrome]
// Writes src/assets/stamp/stamp.mp4 (each frame holds colour above and opacity below; the loader puts them
// together on a canvas, which works in every browser), stamp.webp (the stamp seen from above, for when
// video cannot play) and stamp.json (length, and the moment it hits the paper).
// TEST=0.4,0.9,1.5 renders those moments as stills instead.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { outlines, trumpet, CURL } from '../src/scripts/trumpet.ts';

const [ffmpeg, chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe'] = process.argv.slice(2);
if (!ffmpeg) throw new Error('usage: node --experimental-strip-types scripts/render-stamp.mjs <ffmpeg> [chrome]');
const FPS = 60, SIZE = 1200, OUT = 1080;
const root = fileURLToPath(new URL('../', import.meta.url)), out = root + 'src/assets/stamp/';
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(tmpdir() + '/stamp-').replaceAll('\\', '/');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const html = `<!doctype html><script>addEventListener("error",e=>window.failed=e.message);addEventListener("unhandledrejection",e=>window.failed=String(e.reason))</script><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as S from '/scripts/stamp-scene.js';window.info={hit:S.HIT,length:S.LENGTH,stage:S.STAGE};window.stamp=S.makeStamp({paths:${JSON.stringify(Object.values(outlines(trumpet(CURL))))},size:${SIZE}});</script>`;
const server = createServer((q, r) => {
  const p = q.url.split('?')[0];
  if (p === '/') return r.setHeader('content-type', 'text/html').end(html);
  try { r.setHeader('content-type', 'text/javascript').end(readFileSync(root + p.slice(1))); } catch { r.writeHead(404).end(); }
}).listen(9397, '127.0.0.1');
const chrome = spawn(chromePath, ['--headless=new', '--no-first-run', '--remote-debugging-port=9398', '--user-data-dir=' + tmp + '/profile', 'http://127.0.0.1:9397/'], { stdio: 'ignore' });
try {
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    await wait(300);
    try { page = (await (await fetch('http://127.0.0.1:9398/json')).json()).find((x) => x.type === 'page' && x.url.includes('9397')); } catch {}
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
  const ev = async (expression) => {
    const m = await new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
    if (m.error || m.result.exceptionDetails) throw new Error(m.error?.message || m.result.exceptionDetails.exception?.description);
    return m.result.result.value;
  };
  // the page may still be arriving: ask until the scene answers
  for (let n = 0; ; n++) {
    if (await ev('!!window.stamp').catch(() => false)) break;
    if (n > 60) throw new Error('the scene did not start: ' + (await ev('window.failed||"no error reported"')));
    await wait(250);
  }
  const info = await ev('info');
  if (process.env.TEST) {
    for (const t of process.env.TEST.split(',')) writeFileSync(`${process.env.TO || tmp}/still-${t}.png`, Buffer.from(await ev(`stamp.draw(${t})`), 'base64'));
  } else {
    const enc = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-qp', '0', '-pix_fmt', 'yuv444p', tmp + '/master.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
    const n = Math.round(info.length * FPS), began = Date.now();
    for (let k = 0; k <= n; k++) {
      if (!enc.stdin.write(Buffer.from(await ev(`stamp.draw(${k / FPS})`), 'base64'))) await new Promise((r) => enc.stdin.once('drain', r));
      if (k % 40 === 0) console.log(k, '/', n, Math.round((Date.now() - began) / 1000) + 's');
    }
    enc.stdin.end();
    await new Promise((r) => enc.on('close', r));
    const film = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', tmp + '/master.mp4', '-an', '-vf', `scale=${OUT}:${OUT * 2}:flags=lanczos:out_range=tv:out_color_matrix=bt709,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', process.env.CRF || '21', '-profile:v', 'high', '-g', '30', '-bf', '2', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', out + 'stamp.mp4'], { stdio: 'inherit' });
    if (film.status) throw new Error('ffmpeg failed');
    writeFileSync(tmp + '/top.png', Buffer.from(await ev(`stamp.draw(${info.hit + 0.08})`), 'base64'));
    // colour over opacity -> one still with transparency
    const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', tmp + '/top.png', '-filter_complex', `[0]split[a][b];[a]crop=${SIZE}:${SIZE}:0:0[c];[b]crop=${SIZE}:${SIZE}:0:${SIZE},format=gray[m];[c][m]alphamerge,crop=720:720,scale=540:540:flags=lanczos`, '-c:v', 'libwebp', '-quality', '82', out + 'stamp.webp'], { stdio: 'inherit' });
    if (r.status) throw new Error('ffmpeg failed');
    writeFileSync(out + 'stamp.json', JSON.stringify(info) + '\n');
  }
  console.log('done', tmp);
} finally {
  chrome.kill();
  server.close();
}
process.exit(0);
