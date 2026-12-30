// Not in use since 30 Dec 2026: the hero plays the client's own film (hero-sunrise-*). Kept for our 3D version.
// Renders the home hero's film from the 3D bay scene (src/scripts/bay), frame by frame, so it plays as an
// ordinary video: 60 fps everywhere, no 3D on the visitor's device. RUN THIS AFTER ANY CHANGE TO THE SCENE.
//   1. npm run dev
//   2. node scripts/render-hero-film.mjs <path to ffmpeg> [path to chrome]     (a few minutes on a separate graphics card)
// The camera, sun and light are keyed in src/scripts/bay/journey.ts (FILM_LENGTH there must match LENGTH here).
// Writes hero-film-{wide,tall}.mp4 and their opening frames (hero-still-*.webp) into seed/media. On a site that is already running, put them in
// place in the media library instead (open the film, Replace). The last DISSOLVE seconds melt into the held opening frame, so the loop has no cut.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const [ffmpeg, chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe'] = process.argv.slice(2);
if (!ffmpeg) throw new Error('usage: node scripts/render-hero-film.mjs <ffmpeg> [chrome]');
const LENGTH = 13, DISSOLVE = 1, FPS = 60;
// drawn larger than shown, then scaled down: finer edges than the browser could draw live
const CUTS = [
  { name: 'wide', draw: [2880, 1440], out: [1920, 960], crf: 28, rate: 5 },
  { name: 'tall', draw: [1200, 2000], out: [900, 1500], crf: 29, rate: 3 },
].filter((c) => !process.env.ONLY || c.name === process.env.ONLY);
const TEST = Number(process.env.TEST || 0); // render only every nth second, as stills, to check framing
const out = fileURLToPath(new URL('../seed/media/', import.meta.url));
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(tmpdir() + '/hero-film-').replaceAll('\\', '/');
// SITE: another dev server; with ONLY, the two cuts can be rendered side by side
const SITE = process.env.SITE || 'http://localhost:4321', PORT = process.env.ONLY === 'tall' ? 9392 : 9391;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (args) => {
  const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
  if (r.status) throw new Error('ffmpeg failed');
};

const chrome = spawn(chromePath, ['--headless=new', '--no-first-run', '--force_high_performance_gpu', '--remote-debugging-port=' + PORT, '--window-size=1600,1200', '--user-data-dir=' + tmp + '/profile', 'about:blank'], { stdio: 'ignore' });
try {
  let page;
  for (let i = 0; i < 40 && !page; i++) {
    await wait(300);
    try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch {}
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m.result); waiting.delete(m.id); };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (code) => {
    const r = await send('Runtime.evaluate', { expression: '(async()=>{' + code + '})()', awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  for (const c of CUTS) {
    const load = `document.body.innerHTML='<canvas></canvas>';const c=document.querySelector('canvas');c.style.cssText='position:fixed;left:0;top:0;width:${c.draw[0]}px;height:${c.draw[1]}px;max-width:none';
      const m=await import('/src/scripts/bay/engine.ts');window.__film=await m.initStory(c,{mobile:false,hero:{length:${LENGTH}}});
      window.__shot=async(t)=>{const b=await __film.renderFilm(t,${c.draw[0]},${c.draw[1]});const r=new FileReader();return new Promise((ok)=>{r.onload=()=>ok(r.result.split(',')[1]);r.readAsDataURL(b)})}`;
    // the dev server may re-prepare its libraries on the first import and drop it: load again if so
    for (let tries = 1; ; tries++) {
      await send('Page.navigate', { url: SITE + '/404' });
      await wait(4000);
      try { await ev(load); break; } catch (e) { if (tries === 3) throw e; }
    }
    await wait(6000); // let every texture arrive
    for (let k = 0; k < 20; k++) await ev('await __shot(-1)');
    if (TEST) {
      for (let t = 0; t <= LENGTH; t += TEST) writeFileSync(`${tmp}/${c.name}-${String(t).padStart(5, '0')}.jpg`, Buffer.from(await ev(`return __shot(${t})`), 'base64'));
      console.log('stills in', tmp);
      continue;
    }
    const raw = `${tmp}/${c.name}.mp4`;
    const enc = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', `scale=${c.out.join(':')}:flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', raw], { stdio: ['pipe', 'inherit', 'inherit'] });
    const first = -Math.round(DISSOLVE * FPS), last = LENGTH * FPS, began = Date.now();
    for (let k = first; k < last; k++) {
      const jpg = Buffer.from(await ev(`return __shot(${k / FPS})`), 'base64');
      if (!enc.stdin.write(jpg)) await new Promise((r) => enc.stdin.once('drain', r));
      if ((k - first) % 200 === 0) console.log(c.name, k - first, '/', last - first, Math.round((Date.now() - began) / 1000) + 's');
    }
    enc.stdin.end();
    await new Promise((r) => enc.on('close', r));
    // [held opening][journey] -> journey, its tail dissolving into the held opening
    run(['-i', raw, '-filter_complex', `[0]split[a][b];[a]trim=end=${DISSOLVE},setpts=PTS-STARTPTS,settb=1/${FPS}[pre];[b]trim=start=${DISSOLVE},setpts=PTS-STARTPTS,settb=1/${FPS}[main];[main][pre]xfade=transition=fade:duration=${DISSOLVE}:offset=${LENGTH - DISSOLVE},hqdn3d=1:1:3:3,format=yuv420p`, '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', String(c.crf), '-maxrate', c.rate + 'M', '-bufsize', c.rate * 2 + 'M', '-profile:v', 'high', '-r', String(FPS), '-g', '120', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', `${out}hero-film-${c.name}.mp4`]);
    run(['-i', `${out}hero-film-${c.name}.mp4`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '78', `${out}hero-still-${c.name}-${c.out[0]}.webp`]);
    console.log(c.name, 'done');
  }
} finally {
  chrome.kill();
}
