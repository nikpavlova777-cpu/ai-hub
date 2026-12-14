// Вхід через Google у справжньому браузері з перенесенням сесії в Orbita.
// Google блокує вхід у вбудованих вікнах, тож відкриваємо окреме вікно браузера (за замовчуванням —
// той, що встановлено основним у Windows) з окремим профілем, чекаємо входу, забираємо cookies
// через DevTools Protocol і закриваємо вікно.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const LA = process.env.LOCALAPPDATA || '';
const PF = process.env.ProgramFiles || 'C:\\Program Files';
const PF86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

// Браузери на Chromium: лише вони вміють віддавати cookies через DevTools Protocol
const KNOWN = [
  { name: 'Google Chrome', exe: 'chrome.exe', paths: [`${PF}\\Google\\Chrome\\Application\\chrome.exe`, `${PF86}\\Google\\Chrome\\Application\\chrome.exe`, `${LA}\\Google\\Chrome\\Application\\chrome.exe`] },
  { name: 'Microsoft Edge', exe: 'msedge.exe', paths: [`${PF86}\\Microsoft\\Edge\\Application\\msedge.exe`, `${PF}\\Microsoft\\Edge\\Application\\msedge.exe`, `${LA}\\Microsoft\\Edge\\Application\\msedge.exe`] },
  { name: 'Brave', exe: 'brave.exe', paths: [`${PF}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`, `${PF86}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`, `${LA}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`] },
  { name: 'Vivaldi', exe: 'vivaldi.exe', paths: [`${LA}\\Vivaldi\\Application\\vivaldi.exe`, `${PF}\\Vivaldi\\Application\\vivaldi.exe`] },
  { name: 'Yandex Browser', exe: 'browser.exe', paths: [`${LA}\\Yandex\\YandexBrowser\\Application\\browser.exe`] },
  { name: 'Opera', exe: 'opera.exe', paths: [`${LA}\\Programs\\Opera\\opera.exe`, `${LA}\\Programs\\Opera GX\\opera.exe`] },
  { name: 'Chromium', exe: 'chromium.exe', paths: [`${LA}\\Chromium\\Application\\chrome.exe`] },
];
const HOME = process.env.HOME || '';
const macApp = (app, bin) => [`/Applications/${app}.app/Contents/MacOS/${bin || app}`, `${HOME}/Applications/${app}.app/Contents/MacOS/${bin || app}`];
const KNOWN_MAC = [
  { name: 'Google Chrome', bundle: 'com.google.chrome', paths: macApp('Google Chrome') },
  { name: 'Microsoft Edge', bundle: 'com.microsoft.edgemac', paths: macApp('Microsoft Edge') },
  { name: 'Brave', bundle: 'com.brave.browser', paths: macApp('Brave Browser') },
  { name: 'Opera', bundle: 'com.operasoftware.opera', paths: macApp('Opera') },
  { name: 'Opera GX', bundle: 'com.operasoftware.operagx', paths: macApp('Opera GX', 'Opera') },
  { name: 'Vivaldi', bundle: 'com.vivaldi.vivaldi', paths: macApp('Vivaldi') },
  { name: 'Yandex Browser', bundle: 'ru.yandex.desktop.yandex-browser', paths: macApp('Yandex') },
  { name: 'Chromium', bundle: 'org.chromium.chromium', paths: macApp('Chromium') },
];
const IS_MAC = process.platform === 'darwin';

// macOS: основний браузер з налаштувань LaunchServices
function defaultBrowserMac() {
  try {
    const plist = `${HOME}/Library/Preferences/com.apple.LaunchServices/com.apple.launchservices.secure.plist`;
    const json = JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', plist], { encoding: 'utf8', timeout: 4000 }));
    const h = (json.LSHandlers || []).find(x => x.LSHandlerURLScheme === 'https') || (json.LSHandlers || []).find(x => x.LSHandlerURLScheme === 'http');
    const bundle = h && (h.LSHandlerRoleAll || h.LSHandlerRoleViewer);
    if (!bundle) return null;
    const k = KNOWN_MAC.find(b => b.bundle === String(bundle).toLowerCase());
    return { progId: bundle, path: k ? k.paths.find(exists) || null : null, name: k ? k.name : null };
  } catch { return null; }
}

const KEEP_DOMAINS = ['google.com', 'youtube.com', 'gstatic.com', 'claude.ai', 'anthropic.com', 'chatgpt.com', 'openai.com'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const exists = p => { try { return !!p && fs.existsSync(p); } catch { return false; } };

function reg(key, value) {
  try {
    const args = ['query', key, ...(value ? ['/v', value] : ['/ve'])];
    const out = execFileSync('reg', args, { encoding: 'utf8', windowsHide: true, timeout: 4000 });
    const line = out.split(/\r?\n/).find(l => /REG_(EXPAND_)?SZ/.test(l));
    return line ? line.replace(/^.*?REG_(EXPAND_)?SZ\s+/, '').trim() : null;
  } catch { return null; }
}

// Основний браузер Windows (UserChoice для https)
function defaultBrowser() {
  if (process.platform !== 'win32') return null;
  const progId = reg('HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', 'ProgId');
  if (!progId) return null;
  const cmd = reg(`HKCR\\${progId}\\shell\\open\\command`) || reg(`HKCU\\Software\\Classes\\${progId}\\shell\\open\\command`) || reg(`HKLM\\Software\\Classes\\${progId}\\shell\\open\\command`);
  if (!cmd) return { progId, path: null };
  const m = cmd.match(/^"([^"]+)"/) || cmd.match(/^(\S+\.exe)/i);
  const exe = m ? m[1].replace(/%([^%]+)%/g, (_, v) => process.env[v] || '') : null;
  return { progId, path: exe };
}

// Opera: launcher.exe / opera.exe у корені лише передають запуск далі; справжній браузер — у теці версії
function resolveOpera(p) {
  try {
    const dir = path.dirname(p);
    const vers = fs.readdirSync(dir).filter(d => /^\d+(\.\d+)+$/.test(d) && exists(path.join(dir, d, 'opera.exe')))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    if (vers[0]) return path.join(dir, vers[0], 'opera.exe');
  } catch {}
  return p;
}
const isOpera = (p) => /opera/i.test(p);

// Список кандидатів: спершу основний браузер (якщо він на Chromium), потім усі інші встановлені
function browserCandidates() {
  if (IS_MAC) {
    const list = [];
    const def = defaultBrowserMac();
    if (def && def.path) list.push({ name: def.name, path: def.path, isDefault: true });
    for (const b of KNOWN_MAC) { const p = b.paths.find(exists); if (p && !list.some(x => x.path === p)) list.push({ name: b.name, path: p, isDefault: false }); }
    return list;
  }
  const list = [];
  const add = (name, p, isDefault) => {
    if (!p || !exists(p)) return;
    if (isOpera(p)) p = resolveOpera(p);
    if (!list.some(b => b.path.toLowerCase() === p.toLowerCase())) list.push({ name, path: p, isDefault });
  };
  const def = defaultBrowser();
  if (def && def.path && exists(def.path)) {
    const base = path.basename(def.path).toLowerCase();
    const k = KNOWN.find(b => b.exe === base) || (base === 'launcher.exe' && isOpera(def.path) ? KNOWN.find(b => b.name === 'Opera') : null);
    if (k) add(k.name, def.path, true);
  }
  for (const b of KNOWN) for (const p of b.paths) add(b.name, p, false);
  return list;
}
function pickBrowser() { return browserCandidates()[0] || null; }

async function readPort(dir, timeoutMs = 25000) {
  const f = path.join(dir, 'DevToolsActivePort');
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { const [port, ws] = fs.readFileSync(f, 'utf8').split('\n'); if (port && ws) return `ws://127.0.0.1:${port.trim()}${ws.trim()}`; } catch {}
    await sleep(300);
  }
  throw new Error('Браузер не відповів. Закрийте вікно входу, якщо воно відкрите, і спробуйте ще раз');
}

function cdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let id = 0; const pending = new Map();
    ws.onopen = () => resolve({
      send: (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params })); }),
      close: () => { try { ws.close(); } catch {} },
      get closed() { return ws.readyState >= 2; },
    });
    ws.onerror = () => reject(new Error('Не вдалося підключитися до браузера'));
    ws.onmessage = (ev) => {
      const m = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    };
    ws.onclose = () => { for (const p of pending.values()) p.rej(new Error('closed')); pending.clear(); };
  });
}

const sameSite = (s) => ({ Strict: 'strict', Lax: 'lax', None: 'no_restriction' }[s] || 'unspecified');

async function copyCookies(cookies, ses) {
  let n = 0;
  for (const c of cookies) {
    const host = c.domain.replace(/^\./, '');
    if (!KEEP_DOMAINS.some(d => host === d || host.endsWith('.' + d))) continue;
    try {
      await ses.cookies.set({
        url: `https://${host}${c.path || '/'}`,
        name: c.name, value: c.value, path: c.path,
        domain: c.domain.startsWith('.') ? c.domain : undefined,
        secure: c.secure, httpOnly: c.httpOnly,
        expirationDate: c.expires && c.expires > 0 ? c.expires : undefined,
        sameSite: sameSite(c.sameSite),
      });
      n++;
    } catch {}
  }
  await ses.cookies.flushStore();
  return n;
}

let active = null; // поточний вхід (один за раз)

function cancelSignIn() { if (active) { active.cancelled = true; active.wake && active.wake(); } }
function finishSignIn() { if (active) { active.userDone = true; active.wake && active.wake(); } }

const lockPath = (dir) => path.join(dir, 'lockfile');            // Windows: існує, поки браузер працює з профілем
const singletonPath = (dir) => path.join(dir, 'SingletonLock');  // Linux/macOS
const lexists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };
const profileInUse = (dir) => lexists(lockPath(dir)) || lexists(singletonPath(dir));

// PID процесів браузера, запущених з нашим профілем
function profilePids(dir) {
  if (process.platform !== 'win32') {
    try { return execFileSync('pgrep', ['-f', dir], { encoding: 'utf8' }).split('\n').map(Number).filter(Boolean); } catch { return []; }
  }
  try {
    const esc = dir.replace(/'/g, "''");
    const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command',
      `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${esc}*' } | ForEach-Object { $_.ProcessId }`],
      { encoding: 'utf8', windowsHide: true, timeout: 15000 });
    return out.split(/\r?\n/).map(Number).filter(Boolean);
  } catch { return []; }
}
function closeProfile(dir, force) {
  for (const pid of profilePids(dir)) {
    try {
      if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(pid), '/T', ...(force ? ['/F'] : [])], { windowsHide: true, stdio: 'ignore', timeout: 8000 });
      else process.kill(pid, force ? 'SIGKILL' : 'SIGTERM');
    } catch {}
  }
}
async function waitFree(dir, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (!profileInUse(dir)) return true; await sleep(500); } return !profileInUse(dir); }

function spawnBrowser(browser, args) {
  const child = spawn(browser.path, args, { detached: true, stdio: 'ignore', windowsHide: false });
  child.on('error', () => {});
  child.unref();
}
const baseArgs = (dir) => [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen', '--disable-background-mode'];

// Крок 1: звичайне вікно браузера БЕЗ жодного підключення — Google бачить звичайний браузер
function openForLogin(browser, dir, startUrl) {
  const args = [...baseArgs(dir), '--window-size=560,800'];
  if (isOpera(browser.path)) args.push('--new-window', startUrl); else args.push(`--app=${startUrl}`);
  spawnBrowser(browser, args);
}

// Крок 2: після закриття вікна — запускаємо той самий профіль у фоні, читаємо cookies і закриваємо
async function readProfileCookies(browser, dir) {
  try { fs.unlinkSync(path.join(dir, 'DevToolsActivePort')); } catch {}
  const args = [...baseArgs(dir), '--remote-debugging-port=0'];
  if (isOpera(browser.path)) args.push('--no-startup-window', '--window-position=-32000,-32000', '--window-size=1,1');
  else args.push('--headless=new', 'about:blank');
  spawnBrowser(browser, args);
  const client = await cdp(await readPort(dir, 20000));
  try {
    await sleep(800);
    return (await client.send('Storage.getCookies')).cookies;
  } finally {
    try { await client.send('Browser.close'); } catch {}
    client.close();
    await waitFree(dir, 8000);
    if (profileInUse(dir)) closeProfile(dir, true);
  }
}

/**
 * Відкриває вікно браузера на startUrl. Коли користувач закриє вікно (або натисне «Я увійшов»),
 * читає cookies профілю, перевіряє isDone(cookies) і переносить їх у сесію Electron.
 */
async function signInWithBrowser({ startUrl, profileDir, ses, isDone, onStatus = () => {}, timeoutMs = 15 * 60 * 1000 }) {
  const candidates = browserCandidates();
  if (!candidates.length) throw new Error('Не знайдено браузер на основі Chromium (Chrome, Edge, Brave, Opera, Vivaldi, Яндекс). Встановіть один із них або увійдіть поштою без Google');
  const job = { cancelled: false, userDone: false };
  job.wake = () => {};
  active = job;
  let browser = null, dir = null;
  try {
    // запускаємо основний браузер; якщо він не стартував з окремим профілем — пробуємо наступний
    for (const b of candidates) {
      if (job.cancelled) break;
      const d = path.join(profileDir, b.name.replace(/[^a-z0-9]+/gi, '_'));
      fs.mkdirSync(d, { recursive: true });
      if (profileInUse(d)) { closeProfile(d, true); await waitFree(d, 5000); }
      onStatus({ state: 'opened', browser: b.name });
      openForLogin(b, d, startUrl);
      const s0 = Date.now();
      while (!profileInUse(d) && Date.now() - s0 < 20000 && !job.cancelled) await sleep(400);
      if (profileInUse(d)) { browser = b; dir = d; break; }
    }
    if (job.cancelled) throw new Error('Вхід скасовано');
    if (!browser) throw new Error('Жоден браузер не запустився. Закрийте всі вікна браузера й спробуйте ще раз');
    const t0 = Date.now();
    // чекаємо, поки користувач закриє вікно або натисне «Я увійшов»
    while (profileInUse(dir) && !job.cancelled && !job.userDone && Date.now() - t0 < timeoutMs) {
      await new Promise(r => { job.wake = r; setTimeout(r, 800); });
    }
    if (job.cancelled) { closeProfile(dir, false); throw new Error('Вхід скасовано'); }
    if (profileInUse(dir)) {
      onStatus({ state: 'collecting', browser: browser.name });
      await sleep(2000);
      closeProfile(dir, false);                       // м'яко закриваємо, щоб браузер зберіг cookies
      if (!(await waitFree(dir, 15000))) { closeProfile(dir, true); await waitFree(dir, 5000); }
    }
    onStatus({ state: 'collecting', browser: browser.name });
    const cookies = await readProfileCookies(browser, dir);
    if (!isDone(cookies)) throw new Error('Вхід не завершено. Увійдіть у вікні браузера до кінця, дочекайтеся відкриття сервісу, а потім закрийте вікно');
    const n = await copyCookies(cookies, ses);
    onStatus({ state: 'done', browser: browser.name });
    return n;
  } finally {
    if (active === job) active = null;
  }
}

module.exports = { signInWithBrowser, cancelSignIn, finishSignIn, pickBrowser, defaultBrowser };
