// Records the README's scenes frame by frame: npm run record -- [--scene <name>] [--out <folder>] [--gif]
//
// A scene is a demo page in tools/demo/<name>.html: an invented Steam window (invented games, art
// drawn by tools/demo/art.js, no account, no friends, no names) styled by the real theme, dist/arkada
// (their CSS, our overlay, the tokens). No Steam is needed and none is touched.
//
// The page is drawn by a headless Chromium (nothing shows on screen): chrome-headless-shell or Chrome
// from the puppeteer cache (~/.cache/puppeteer), or the browser named by CHROME_PATH. It is driven over
// the DevTools protocol with Node's own WebSocket (Node 22), no dependencies.
//
// Every frame is drawn at its own time, not in real time: tools/demo/demo.js runs the scene's steps
// due by then and sets every animation and transition on the page to that moment, so the frames come
// out the same on a slow machine. 25 frames a second; the scene says how long it is.
//
//   <out>/<scene>/0001.png, 0002.png, …     (default out: out/record, in .gitignore)
//   --gif     then builds docs/<scene>.gif with ../kit.txt/tools/gif.ps1 (needs ffmpeg)
//   --at <ms> one still, <out>/<scene>.png, instead of the frames (--eval <js>: and print what it returns)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const classes = require('./classes');

const root = path.join(__dirname, '..');
const demoDir = path.join(__dirname, 'demo');
const dist = path.join(root, 'dist', 'arkada');
const FPS = 25;

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
// A scene is a page, or another run of a page (its steps chosen by the address's ?name)
const VARIANTS = { look: 'hero' };
const pageOf = (scene) => VARIANTS[scene] || scene;
const scenes = [...fs.readdirSync(demoDir).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)), ...Object.keys(VARIANTS)].sort();
const wanted = opt('--scene') ? [opt('--scene')] : scenes;
for (const s of wanted) {
  if (!scenes.includes(s)) {
    console.error(`No scene "${s}". Scenes: ${scenes.join(', ')}`);
    process.exit(1);
  }
}
const out = path.resolve(root, opt('--out') || path.join('out', 'record'));
const at = opt('--at') !== undefined ? Number(opt('--at')) : null;

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = path.join(os.homedir(), '.cache', 'puppeteer');
  const tries = [];
  for (const [kind, exe] of [['chrome-headless-shell', 'chrome-headless-shell.exe'], ['chrome', 'chrome.exe']]) {
    const dir = path.join(cache, kind);
    if (!fs.existsSync(dir)) continue;
    for (const v of fs.readdirSync(dir).sort().reverse()) {
      for (const sub of fs.readdirSync(path.join(dir, v))) tries.push(path.join(dir, v, sub, exe));
    }
  }
  const pf = [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
  for (const p of pf) {
    tries.push(path.join(p, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    tries.push(path.join(p, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
  }
  return tries.find((f) => fs.existsSync(f));
}

// The theme's stylesheets a demo page gets for {{theme}}, in the order Steam gets them: their loader's
// (client/loader.js) for the main window, then our patches (skin.json) and the default «Подложка окна»
const THEME = [
  'core/font.css', 'core/tokens.css', 'core/icons-nav.css', 'core/icons-ui.css', 'core/motion.css', 'core/images.css',
  'client/shared/popup-layer.css', 'client/shared/menu.css',
  'client/home/stage/stage.css', 'client/home/stage/stage-hero.css', 'client/home/stage/stage-settings.css',
  'client/home/stage/stage-tray.css', 'client/home/stage/stage-shelves.css', 'client/home/stage/stage-panels.css',
  'client/home/stage/stage-narrow.css',
  'client/dialogs/dialogs.css', 'client/shared/hover-cards.css', 'client/library/game-menu.css',
  'client/shared/text-menu.css',
  'compat/hltb-for-steam/hltb-for-steam.css',
  'client/game-page/layout.css', 'client/game-page/play-bar.css', 'client/game-page/overview.css',
  'client/game-page/achievements.css', 'client/game-page/friends.css', 'client/game-page/cards.css',
  'client/game-page/activity.css',
  'core/scrollbars.css',
  'arkada/tokens.css', 'arkada/brand.css', 'arkada/win11.css', 'arkada/backdrop.css', 'arkada/i18n.css',
  'arkada/options/backdrop-blur.css',
];

// tools/demo/<scene>.html → a page in <out>/pages: Steam's classes written by name (class="@PlayBar",
// "@Container@PlayBar", as in theme/src) get their hashes from steam-classes.json; {{theme}} becomes
// the theme's stylesheets, {{dist}} and {{demo}} the folders' file:// addresses
function buildPage(scene, idx) {
  let html = fs.readFileSync(path.join(demoDir, scene + '.html'), 'utf8');
  const errors = [];
  html = html.replace(/class="([^"]*)"/g, (whole, list) => 'class="' + list.split(/\s+/).map((c) => {
    const m = /^@([A-Za-z_][\w-]*)((?:@[A-Za-z_][\w-]*)*)$/.exec(c);
    if (!m) return c;
    const r = classes.resolve(idx, m[1], m[2] ? m[2].split('@').filter(Boolean) : []);
    if (r.error) errors.push(`${scene}.html: ${c}: ${r.error}`);
    return r.hash || c;
  }).join(' ') + '"');
  if (errors.length) throw new Error(errors.join('\n'));
  for (const f of THEME) if (!fs.existsSync(path.join(dist, f))) throw new Error('dist/arkada has no ' + f + ' (tools/record.js THEME)');
  html = html.replace('{{theme}}', THEME.map((f) => `<link rel="stylesheet" href="{{dist}}/${f}">`).join('\n'));
  html = html.replace(/\{\{dist\}\}/g, pathToFileURL(dist).href).replace(/\{\{demo\}\}/g, pathToFileURL(demoDir).href);
  const dir = path.join(out, 'pages');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, scene + '.html');
  fs.writeFileSync(file, html);
  return pathToFileURL(file).href;
}

async function launch(exe) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'arkada-record-'));
  const proc = spawn(exe, [
    '--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--allow-file-access-from-files', '--disable-extensions', '--mute-audio', 'about:blank',
  ], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await new Promise((r) => setTimeout(r, 50));
  if (!fs.existsSync(portFile)) throw new Error('The browser did not start: ' + exe);
  const [port] = fs.readFileSync(portFile, 'utf8').split('\n');
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  const waiting = new Map(); // event → resolve
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.method && waiting.has(m.method)) {
      waiting.get(m.method)();
      waiting.delete(m.method);
    }
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(m.error.message));
      else resolve(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, { resolve, reject });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const once = (method) => new Promise((r) => waiting.set(method, r));
  const close = () => {
    try { ws.close(); } catch {}
    proc.kill();
    setTimeout(() => fs.rmSync(profile, { recursive: true, force: true }), 500);
  };
  return { send, once, close };
}

async function evaluate(send, expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
  return r.result.value;
}

async function main() {
  if (!fs.existsSync(path.join(dist, 'skin.json'))) {
    console.log('dist/arkada is not built: node tools/build-se.js');
    const r = spawnSync(process.execPath, [path.join(__dirname, 'build-se.js')], { stdio: 'inherit' });
    if (r.status !== 0) process.exit(r.status || 1);
  }
  const exe = findChrome();
  if (!exe) {
    console.error('No Chromium found. Name one in CHROME_PATH, or get one: npx @puppeteer/browsers install chrome-headless-shell@stable --path %USERPROFILE%\\.cache\\puppeteer');
    process.exit(1);
  }
  const idx = classes.load();
  const { send, once, close } = await launch(exe);
  try {
    for (const scene of wanted) {
      // A run of a page is told by the address's query: another document, so it loads anew
      const url = buildPage(pageOf(scene), idx) + (VARIANTS[scene] ? '?' + scene : '');
      await send('Page.enable');
      await send('Runtime.enable');
      const loaded = once('Page.loadEventFired');
      await send('Page.navigate', { url });
      await Promise.race([loaded, new Promise((r, j) => setTimeout(() => j(new Error(scene + ': the page did not load in 15 s')), 15000))]);
      // demo.js says the size and length and waits for fonts and art
      let info = null;
      for (let i = 0; i < 100 && !info; i++) {
        info = await evaluate(send, 'window.demo && window.demo.loaded ? window.demo.info() : null').catch(() => null);
        if (!info) await new Promise((r) => setTimeout(r, 100));
      }
      if (!info) throw new Error(scene + ': the page did not load (tools/demo/demo.js)');
      await send('Emulation.setDeviceMetricsOverride', { width: info.width, height: info.height, deviceScaleFactor: 1, mobile: false });
      await evaluate(send, 'window.demo.ready()');
      const shoot = async (t, file) => {
        const pointer = await evaluate(send, `window.demo.seek(${t})`);
        // The mouse follows the drawn pointer (or leaves the page): :hover and its transitions start here,
        // and the second seek holds them at this frame
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pointer ? pointer.x : 0, y: pointer ? pointer.y : 0 });
        await evaluate(send, `window.demo.seek(${t})`);
        const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        fs.writeFileSync(file, Buffer.from(data, 'base64'));
      };
      if (at !== null) {
        fs.mkdirSync(out, { recursive: true });
        const file = path.join(out, scene + '.png');
        await shoot(at, file);
        console.log(`${scene}: ${file}`);
        if (opt('--eval')) console.log(JSON.stringify(await evaluate(send, opt('--eval')), null, 1));
        continue;
      }
      const dir = path.join(out, scene);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      const frames = Math.round((info.duration / 1000) * FPS);
      for (let f = 0; f < frames; f++) await shoot((f * 1000) / FPS, path.join(dir, String(f + 1).padStart(4, '0') + '.png'));
      console.log(`${scene}: ${frames} frames, ${info.width}×${info.height} → ${dir}`);
      if (args.includes('--gif')) {
        const gif = path.join(root, '..', 'kit.txt', 'tools', 'gif.ps1');
        if (!fs.existsSync(gif)) throw new Error('No ../kit.txt/tools/gif.ps1 for --gif');
        const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', gif, '-Frames', dir, '-Out', path.join(root, 'docs', scene + '.gif')], { stdio: 'inherit' });
        if (r.status !== 0) throw new Error('gif.ps1 failed for ' + scene);
      }
    }
  } finally {
    close();
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
