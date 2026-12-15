// Orbita — спільний лаунчер ChatGPT / Claude / Gemini для команди
const {
  app, BaseWindow, WebContentsView, ipcMain, shell, Menu, Tray, Notification, dialog,
  globalShortcut, nativeImage, session, safeStorage, clipboard, BrowserWindow, screen,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { Monitor, SERVICES } = require('./monitor');
const { Sync } = require('./sync');
const { Chat } = require('./chat');
const { Updater } = require('./updater');
const updater = new Updater();
const { signInWithBrowser, cancelSignIn, finishSignIn, pickBrowser } = require('./google-auth');

let SIDEBAR_W = 248;
let ASSIST_W = 0;               // ширина панелі помічника справа
const IS_MAC = process.platform === 'darwin';
const TOPBAR_H = 52;
const PAGES = ['home', 'chat', 'prompts', 'subs', 'team', 'settings', 'guide'];

let win = null, ui = null, tray = null;
const views = new Map();
let current = 'home';
let billingMode = null;        // { service, kind } коли відкрито сторінку оплати/учасників
let settings = {};
let teamCache = { team: [], statuses: [], billing: {}, error: null, fetchedAt: null };
let monitor, sync, chat;
const startHidden = process.argv.includes('--hidden');

// ---------- налаштування ----------
const userDir = () => app.getPath('userData');
const settingsPath = () => path.join(userDir(), 'settings.json');
const statePath = () => path.join(userDir(), 'window.json');
const SECRET = ['adminToken', 'aiKey'];

function readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fb; } }
function writeJSON(p, d) { try { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(d, null, 2)); } catch {} }

function loadSettings() {
  const raw = readJSON(settingsPath(), {});
  for (const k of SECRET) {
    if (raw[k] && raw[k].enc) {
      try { raw[k] = safeStorage.decryptString(Buffer.from(raw[k].enc, 'base64')); } catch { raw[k] = ''; }
    }
  }
  return raw;
}
function saveSettings(s) {
  settings = s;
  const out = { ...s };
  for (const k of SECRET) {
    if (out[k] && safeStorage.isEncryptionAvailable()) out[k] = { enc: safeStorage.encryptString(out[k]).toString('base64') };
  }
  writeJSON(settingsPath(), out);
}
const isAdmin = () => settings.role === 'admin';
const isSetUp = () => !!settings.email;

function publicSettings() {
  return {
    role: settings.role || null, email: settings.email || '', name: settings.name || '',
    syncUrl: settings.syncUrl || '', synced: !!(settings.syncUrl && (settings.teamToken || settings.adminToken)),
    hasAiKey: !!settings.aiKey, autostart: settings.autostart !== false,
    invite: isAdmin() && ((settings.syncUrl && settings.teamToken) || settings.chat) ? Sync.makeInvite(settings.syncUrl, settings.teamToken, settings.chat) : '',
    chat: settings.chat ? { dbUrl: settings.chat.dbUrl } : null,
    platform: process.platform,
    urls: settings.urls || {},
  };
}

// ---------- вікно ----------
function createWindow() {
  const st = readJSON(statePath(), {});
  win = new BaseWindow({
    width: st.width || 1360, height: st.height || 860, x: st.x, y: st.y,
    minWidth: 1024, minHeight: 660, backgroundColor: '#0b0d12', title: 'Orbita',
    icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: IS_MAC ? 'hiddenInset' : 'hidden',
    ...(IS_MAC ? { trafficLightPosition: { x: 18, y: 18 } } : { titleBarOverlay: { color: '#0b0d12', symbolColor: '#c9cfdb', height: TOPBAR_H } }),
    show: false,
  });
  if (st.maximized) win.maximize();
  ui = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } });
  ui.setBackgroundColor('#0d0f14');
  win.contentView.addChildView(ui);
  ui.webContents.loadFile(path.join(__dirname, 'ui', 'index.html'));
  ui.webContents.once('did-finish-load', () => {
    if (!startHidden || !isSetUp()) win.show();
    if (process.env.AIHUB_SHOT) setTimeout(async () => {
      if (process.env.AIHUB_PAGE) { show(process.env.AIHUB_PAGE); await new Promise(r => setTimeout(r, 700)); }
      if (process.env.AIHUB_JS) { await ui.webContents.executeJavaScript(process.env.AIHUB_JS); await new Promise(r => setTimeout(r, 600)); }
      fs.writeFileSync(process.env.AIHUB_SHOT, (await ui.webContents.capturePage()).toPNG());
      app.isQuitting = true; app.exit(0);
    }, 1800);
  });
  attachShortcuts(ui.webContents);
  win.on('resize', layout);
  win.on('maximize', layout);
  win.on('unmaximize', layout);
  win.on('close', (e) => {
    writeJSON(statePath(), { ...win.getNormalBounds(), maximized: win.isMaximized(), last: current });
    if (!app.isQuitting) { e.preventDefault(); win.hide(); }
  });
  layout();
}

function layout() {
  if (!win) return;
  const [w, h] = win.getContentSize();
  ui.setBounds({ x: 0, y: 0, width: w, height: h });
  const v = views.get(current);
  if (v) v.setBounds({ x: SIDEBAR_W, y: TOPBAR_H, width: Math.max(0, w - SIDEBAR_W - ASSIST_W), height: Math.max(0, h - TOPBAR_H) });
}

// ---------- сервіси ----------
function partitionFor(serviceId) {
  const who = (settings.email || 'guest').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  return `persist:${who}--${serviceId}`;
}
const GOOGLE_AUTH = ['accounts.google.com', 'accounts.youtube.com'];
const isGoogleAuth = (u) => { try { return GOOGLE_AUTH.includes(new URL(u).hostname); } catch { return false; } };

// ---------- вхід через Google у справжньому браузері ----------
const LOGIN_START = Object.fromEntries(SERVICES.map(s => [s.id, s.loginStart || s.url]));
const signingIn = new Set();
function showLoginPage(serviceId, state, message, browserName) {
  const v = views.get(serviceId); if (!v) return;
  let b = browserName;
  if (!b) { try { const pb = pickBrowser(); b = pb ? pb.name : ''; } catch { b = ''; } }
  v.webContents.loadFile(path.join(__dirname, 'ui', 'google-login.html'), { query: { service: serviceId, name: SERVICES.find(s => s.id === serviceId).name, state, message: message || '', browser: b || '' } });
}
async function startBrowserSignIn(serviceId) {
  if (signingIn.has(serviceId)) return;
  signingIn.add(serviceId);
  const svc = SERVICES.find(s => s.id === serviceId);
  const part = partitionFor(serviceId);
  showLoginPage(serviceId, 'waiting');
  try {
    await signInWithBrowser({
      startUrl: LOGIN_START[serviceId],
      profileDir: path.join(userDir(), 'browser-login', part.replace(/[^a-z0-9_-]+/gi, '_')),
      ses: session.fromPartition(part),
      onStatus: (st) => { if (st.state === 'opened' || st.state === 'collecting') showLoginPage(serviceId, st.state === 'opened' ? 'waiting' : 'collecting', '', st.browser); },
      isDone: (cookies) => {
        const now = Date.now() / 1000;
        return cookies.some(c => c.domain.includes(svc.cookie.domain) && svc.cookie.test(c.name) && (!c.expires || c.expires < 0 || c.expires > now));
      },
    });
    const v = views.get(serviceId); if (v) v.webContents.loadURL(svc.url);
    monitor.checkAllConnections();
    if (win) { win.show(); win.focus(); }
  } catch (e) {
    showLoginPage(serviceId, 'error', e.message);
  } finally {
    signingIn.delete(serviceId);
  }
}

function chromeUA() {
  const os_ = IS_MAC ? 'Macintosh; Intel Mac OS X 10_15_7' : 'Windows NT 10.0; Win64; x64';
  return `Mozilla/5.0 (${os_}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;
}
const AUTH_HOSTS = ['zemith.com', 'accounts.google.com', 'auth.openai.com', 'auth0.openai.com', 'login.microsoftonline.com', 'appleid.apple.com', 'claude.ai', 'anthropic.com', 'chatgpt.com', 'openai.com', 'google.com', 'stripe.com', 'pay.google.com', 'payments.google.com'];
const isInternal = (u) => { try { const h = new URL(u).hostname; return AUTH_HOSTS.some(a => h === a || h.endsWith('.' + a)); } catch { return false; } };

function getView(serviceId) {
  if (views.has(serviceId)) return views.get(serviceId);
  const svc = SERVICES.find(s => s.id === serviceId);
  const part = partitionFor(serviceId);
  const ses = session.fromPartition(part);
  ses.setUserAgent(chromeUA());
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(['clipboard-read', 'clipboard-sanitized-write', 'notifications', 'media', 'fullscreen'].includes(perm)));
  const v = new WebContentsView({ webPreferences: { partition: part, contextIsolation: true, sandbox: true } });
  v.setBackgroundColor('#ffffff');
  const wc = v.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    if (isGoogleAuth(url)) { startBrowserSignIn(serviceId); return { action: 'deny' }; }
    if (isInternal(url)) return { action: 'allow', overrideBrowserWindowOptions: { width: 560, height: 760, autoHideMenuBar: true, webPreferences: { partition: part } } };
    shell.openExternal(url); return { action: 'deny' };
  });
  // Google не пускає у вбудованому вікні — показуємо свою сторінку з кнопкою входу через Edge
  const guard = (e, url) => {
    if (e.isMainFrame === false) return;
    if (url.startsWith('aihub://login')) { e.preventDefault(); startBrowserSignIn(serviceId); return; }
    if (url.startsWith('aihub://cancel')) { e.preventDefault(); cancelSignIn(); return; }
    if (url.startsWith('aihub://done')) { e.preventDefault(); finishSignIn(); return; }
    if (url.startsWith('aihub://back')) { e.preventDefault(); wc.loadURL(SERVICES.find(x => x.id === serviceId).url); return; }
    if (isGoogleAuth(url)) { e.preventDefault(); if (!signingIn.has(serviceId)) showLoginPage(serviceId, 'ask'); }
  };
  wc.on('will-navigate', guard);
  wc.on('will-redirect', guard);
  // спливаюче вікно входу, яке перенаправляє на Google (напр. «Продовжити через Google» у Claude)
  wc.on('did-create-window', (child) => {
    const stop = (e, url) => {
      if (e.isMainFrame === false || !isGoogleAuth(url)) return;
      e.preventDefault();
      setImmediate(() => { try { child.close(); } catch {} });
      startBrowserSignIn(serviceId);
    };
    child.webContents.on('will-navigate', stop);
    child.webContents.on('will-redirect', stop);
  });
  for (const ev of ['page-title-updated', 'did-navigate', 'did-navigate-in-page']) wc.on(ev, () => sendState());
  wc.on('did-start-loading', () => sendState(serviceId, true));
  wc.on('did-stop-loading', () => { sendState(serviceId, false); setTimeout(() => probeLogin(serviceId), 2500); });
  attachShortcuts(wc);
  wc.loadURL(svc.url);
  views.set(serviceId, v);
  return v;
}

// Перевірка входу по самій сторінці: якщо видно кнопку «Sign In / Увійти» — вхід не виконано
async function probeLogin(serviceId) {
  const v = views.get(serviceId); if (!v || v.webContents.isDestroyed()) return;
  const url = v.webContents.getURL();
  if (!/^https:/.test(url) || isGoogleAuth(url)) return;
  try {
    const loggedOut = await v.webContents.executeJavaScript(`[...document.querySelectorAll('button, a, [role=button]')].some(e => /^(sign in|log in|login|sign up|увійти|войти|зареєструватися)$/i.test((e.innerText || '').trim()))`);
    monitor.setProbe(serviceId, !loggedOut);
  } catch {}
}
setInterval(() => { for (const id of views.keys()) probeLogin(id); }, 60 * 1000);

// ---------- тариф Zemith ----------
// Zemith показує тариф на сторінці профілю: «Plan Summary», «Credits Left», «Credit Renewal Date».
// Відкриваємо її у прихованому вікні з тим самим входом і зчитуємо текст.
const PLAN_URL = 'https://www.zemith.com/app/profile?tab=account';
const PLAN_NAMES = { professional: 'Professional', plus: 'Plus', go: 'Go', lite: 'Lite', free: 'Free', tester: 'Tester' };
let planBusy = false, planWin = null;
function parsePlanText(t) {
  t = String(t || '').replace(/\r/g, '');
  const after = (re, n = 240) => { const m = t.match(re); return m ? t.slice(m.index + m[0].length, m.index + m[0].length + n) : ''; };
  const sect = after(/plan summary/i, 400) || t;
  const pm = sect.match(/\b(professional|plus|go|lite|free|tester)\b/i);
  const plan = pm ? pm[1].toLowerCase() : null;
  const cm = after(/credits left/i).match(/([\d][\d\s,.]*\d|\d)\s*(k|m)?\b/i);
  let credits = null;
  if (cm) { credits = Number(cm[1].replace(/[\s,]/g, '')); if (cm[2]) credits *= cm[2].toLowerCase() === 'k' ? 1e3 : 1e6; if (!isFinite(credits)) credits = null; }
  let renewal = null;
  const rl = after(/credit renewal date/i).split('\n').map(x => x.trim()).filter(Boolean)[0] || '';
  const d = Date.parse(rl.replace(/(\d)(st|nd|rd|th)\b/g, '$1'));
  if (!isNaN(d)) { const x = new Date(d); renewal = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }
  return { plan, planName: plan ? PLAN_NAMES[plan] : null, credits, renewal };
}
async function readPlan(force) {
  const z = SERVICES[0];
  if (planBusy || !isSetUp() || !(monitor.connections[z.id] || {}).connected) return settings.plan || null;
  const last = settings.plan && Date.parse(settings.plan.checkedAt);
  if (!force && last && Date.now() - last < 3 * 3600e3) return settings.plan;
  planBusy = true;
  try {
    planWin = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { partition: partitionFor(z.id), backgroundThrottling: false } });
    planWin.webContents.setAudioMuted(true);
    planWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    await planWin.loadURL(PLAN_URL).catch(() => {});
    let text = '';
    for (let i = 0; i < 25; i++) {
      await new Promise(r => setTimeout(r, 1000));
      if (!planWin || planWin.isDestroyed()) break;
      text = await planWin.webContents.executeJavaScript('document.body ? document.body.innerText : ""').catch(() => '');
      if (/plan summary/i.test(text) && /credit renewal date|credits left/i.test(text) && parsePlanText(text).plan) break;
    }
    const r = parsePlanText(text);
    if (r.plan) {
      saveSettings({ ...settings, plan: { ...r, checkedAt: new Date().toISOString() } });
      send('plan', settings.plan);
      report();
    }
    return settings.plan || null;
  } finally {
    if (planWin && !planWin.isDestroyed()) planWin.destroy();
    planWin = null; planBusy = false;
  }
}
setInterval(() => readPlan(false).catch(() => {}), 30 * 60 * 1000);

function show(id, opts = {}) {
  current = id;
  if (!opts.keepBilling) billingMode = null;
  for (const [vid, v] of views) if (vid !== id && win.contentView.children.includes(v)) win.contentView.removeChildView(v);
  if (!PAGES.includes(id)) {
    const v = getView(id);
    if (!win.contentView.children.includes(v)) win.contentView.addChildView(v);
    v.webContents.focus();
  }
  layout();
  sendState();
}

function destroyViews() {
  for (const v of views.values()) { if (win.contentView.children.includes(v)) win.contentView.removeChildView(v); v.webContents.close(); }
  views.clear();
}

function send(ch, data) { if (ui && !ui.webContents.isDestroyed()) ui.webContents.send(ch, data); }
function sendState(loadingId, loading) {
  const v = views.get(current);
  send('state', {
    current, loadingId, loading, billingMode,
    canBack: v ? v.webContents.navigationHistory.canGoBack() : false,
    canForward: v ? v.webContents.navigationHistory.canGoForward() : false,
    url: v ? v.webContents.getURL() : '',
  });
}

// ---------- гарячі клавіші ----------
function attachShortcuts(wc) {
  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const ctrl = input.control || input.meta;
    if (input.key === 'F1' && isSetUp()) { show('guide'); if (ui) ui.webContents.send('open-guide'); e.preventDefault(); return; }
    if (ctrl && /^[1-9]$/.test(input.key)) {
      const list = ['home', ...SERVICES.map(s => s.id), 'chat', 'prompts', 'subs', 'guide'];
      const id = list[Number(input.key) - 1];
      if (id && isSetUp()) { show(id); e.preventDefault(); }
    } else if (ctrl && input.key.toLowerCase() === 'r' && views.get(current)) {
      views.get(current).webContents.reload(); e.preventDefault();
    } else if (input.alt && input.key === 'ArrowLeft' && views.get(current)) {
      views.get(current).webContents.navigationHistory.goBack(); e.preventDefault();
    } else if (input.alt && input.key === 'ArrowRight' && views.get(current)) {
      views.get(current).webContents.navigationHistory.goForward(); e.preventDefault();
    }
  });
}

// ---------- синхронізація з командою ----------
let reportTimer = null, teamTimer = null;

async function report() {
  if (!sync.configured || !isSetUp()) return;
  try {
    const sts = {};
    for (const [id, c] of Object.entries(monitor.connections)) sts[id] = id === SERVICES[0].id && settings.plan ? { ...c, plan: settings.plan.plan, credits: settings.plan.credits, renewal: settings.plan.renewal } : c;
    await sync.call('report', { email: settings.email, device: os.hostname(), appVersion: app.getVersion(), statuses: sts });
  } catch (e) { teamCache.error = e.message; send('team', teamCache); }
}

async function refreshTeam() {
  if (!sync.configured) { send('team', teamCache); return teamCache; }
  try {
    const [t, s, b] = await Promise.all([sync.call('team'), sync.call('statuses'), sync.call('billing')]);
    teamCache = { team: t.team, statuses: s.statuses, billing: b.billing, error: null, fetchedAt: new Date().toISOString() };
  } catch (e) { teamCache.error = e.message; }
  send('team', teamCache);
  return teamCache;
}

async function pushBilling(service) {
  if (!isAdmin() || !sync.configured) return;
  const b = monitor.scrapes[`${service}:billing`], m = monitor.scrapes[`${service}:members`];
  try {
    await sync.call('putBilling', { service, data: { billing: b && b.data || null, billingHealth: b && b.health || null, members: m && m.data && m.data.members || null, membersHealth: m && m.health || null, checkedAt: new Date().toISOString() } });
  } catch (e) { teamCache.error = e.message; }
}

const notified = {};
function checkExpiry(service, res) {
  const d = res && res.data && res.data.renewal_date;
  if (!d || !isAdmin()) return;
  const days = Math.ceil((new Date(d + 'T23:59:59') - Date.now()) / 864e5);
  const key = `${service}:${d}:${new Date().toISOString().slice(0, 10)}`;
  if (days <= 3 && days >= 0 && !notified[key] && Notification.isSupported()) {
    notified[key] = true;
    const svc = SERVICES.find(s => s.id === service);
    new Notification({ title: `${svc.product}: залишилось ${days} дн.`, body: `Наступне списання ${d}. Перевірте спосіб оплати.` }).show();
  }
}

function startServices() {
  monitor.resetWatches();
  monitor.start({ admin: isAdmin() });
  clearInterval(reportTimer); clearInterval(teamTimer);
  reportTimer = setInterval(report, 15 * 60 * 1000);
  teamTimer = setInterval(refreshTeam, 60 * 1000);
  refreshTeam();
  chat.start();
}

// ---------- IPC ----------
ipcMain.handle('init', () => ({
  settings: publicSettings(), services: SERVICES.map(({ cookie, ...s }) => s), version: app.getVersion(),
  connections: monitor.connections, scrapes: monitor.scrapes, team: teamCache, plan: settings.plan || null,
}));
ipcMain.handle('plan-refresh', () => readPlan(true));

ipcMain.handle('setup-admin', async (_e, { email, name, syncUrl }) => {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Введіть коректну пошту');
  const next = { ...settings, role: 'admin', email, name: String(name || '').trim(), autostart: true };
  if (syncUrl) {
    next.syncUrl = String(syncUrl).trim();
    next.adminToken = next.adminToken || crypto.randomBytes(24).toString('base64url');
    next.teamToken = next.teamToken || crypto.randomBytes(18).toString('base64url');
    const tmp = new Sync(() => next);
    await tmp.call('init', { email, name: next.name, adminToken: next.adminToken, teamToken: next.teamToken });
  }
  saveSettings(next);
  applyAutostart();
  destroyViews();
  startServices();
  show('home');
  return publicSettings();
});

ipcMain.handle('setup-member', async (_e, { email, invite }) => {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Введіть коректну пошту');
  let inv;
  try { inv = Sync.parseInvite(invite); } catch { throw new Error('Невірний код запрошення'); }
  const next = { role: 'member', email, autostart: true, ...inv };
  if (next.syncUrl) {
    const r = await new Sync(() => next).call('whoami', { email });
    if (!r.member) throw new Error('Цієї пошти ще немає в команді. Попросіть адміністратора додати її');
    next.name = r.member.name || '';
  }
  if (next.chat) await Chat.test(next.chat.dbUrl, next.chat.teamId);
  saveSettings(next);
  applyAutostart();
  destroyViews();
  startServices();
  setTimeout(report, 3000);
  show('home');
  return publicSettings();
});

ipcMain.handle('add-member', async (_e, { email, name }) => {
  if (!isAdmin()) throw new Error('Лише для адміністратора');
  if (!sync.configured) throw new Error('Спочатку підключіть Google Таблицю в Налаштуваннях');
  await sync.call('addMember', { email: String(email).trim().toLowerCase(), name: String(name || '').trim() });
  return refreshTeam();
});
ipcMain.handle('remove-member', async (_e, email) => {
  if (!isAdmin()) throw new Error('Лише для адміністратора');
  await sync.call('removeMember', { email });
  return refreshTeam();
});
ipcMain.handle('refresh-team', () => refreshTeam());

ipcMain.handle('check-now', async (_e, { service, kind }) => {
  if (!isAdmin()) throw new Error('Лише для адміністратора');
  const svc = SERVICES.find(s => s.id === service);
  const urls = settings.urls || {};
  let kinds = kind ? [kind] : ['billing', 'members'];
  kinds = kinds.filter(k => k === 'billing' ? !/\/pricing/.test(monitor.urlFor(svc, 'billing')) : (svc.membersUrl || urls[`${service}:members`]));
  if (!kinds.length) throw new Error('Сторінку з вашою підпискою ще не вказано: відкрийте в Zemith налаштування акаунта з тарифом і натисніть «Запам’ятати як сторінку оплати»');
  for (const k of kinds) await monitor.scrape(service, k);
  await pushBilling(service);
  refreshTeam();
  return monitor.scrapes;
});

const ZEMITH_PAGES = {
  billing: 'https://www.zemith.com/uk/pricing',
  workspace: 'https://www.zemith.com/app/profile?tab=workspace',
  profile: 'https://www.zemith.com/app/profile?tab=account',
};
ipcMain.on('open-admin-page', (_e, { service, kind }) => {
  const url = ZEMITH_PAGES[kind]; if (!url) return;
  show(service);
  views.get(service).webContents.loadURL(url);
  sendState();
});
// відкрити в Zemith панель «Collaborate in this chat» для поточного чату
ipcMain.handle('zemith-collab', async () => {
  const v = views.get('zemith'); if (!v) return 'nochat';
  const url = v.webContents.getURL();
  if (!/zemith\.com\/app\/chat\/[^/?#]+/.test(url) || /\/chat\/history/.test(url)) { show('zemith'); return 'nochat'; }
  show('zemith');
  try {
    const r = await v.webContents.executeJavaScript(`(() => {
      const els = [...document.querySelectorAll('button, [role="button"], a')].filter(e => e.offsetParent !== null);
      const hit = els.find(e => /collaborat/i.test([e.textContent, e.getAttribute('aria-label'), e.getAttribute('title')].join(' ')));
      if (!hit) return false; hit.click(); return true;
    })()`);
    return r ? 'opened' : 'manual';
  } catch { return 'manual'; }
});
ipcMain.handle('remember-page', () => {
  if (!billingMode) return false;
  const v = views.get(billingMode.service);
  monitor.rememberUrl(billingMode.service, billingMode.kind, v.webContents.getURL());
  const { service, kind } = billingMode;
  setTimeout(async () => { await monitor.scrape(service, kind); await pushBilling(service); }, 500);
  return true;
});

ipcMain.handle('save-settings', async (_e, patch) => {
  const next = { ...settings };
  if (typeof patch.aiKey === 'string') next.aiKey = patch.aiKey.trim();
  if (typeof patch.autostart === 'boolean') next.autostart = patch.autostart;
  if (typeof patch.syncUrl === 'string' && isAdmin() && patch.syncUrl.trim() !== (settings.syncUrl || '')) {
    next.syncUrl = patch.syncUrl.trim();
    next.adminToken = crypto.randomBytes(24).toString('base64url');
    next.teamToken = crypto.randomBytes(18).toString('base64url');
    await new Sync(() => next).call('init', { email: next.email, name: next.name, adminToken: next.adminToken, teamToken: next.teamToken });
  }
  if (typeof patch.chatDbUrl === 'string' && isAdmin()) {
    const url = patch.chatDbUrl.trim().replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9-]+(-default-rtdb)?\.([a-z0-9-]+\.)?(firebaseio\.com|firebasedatabase\.app)$/i.test(url)) throw new Error('Невірна адреса бази. Вона виглядає так: https://назва-default-rtdb.europe-west1.firebasedatabase.app');
    const teamId = (settings.chat && settings.chat.dbUrl === url && settings.chat.teamId) || crypto.randomBytes(18).toString('base64url');
    await Chat.test(url, teamId);
    next.chat = { dbUrl: url, teamId };
  }
  if (typeof patch.invite === 'string' && !isAdmin()) {
    let inv; try { inv = Sync.parseInvite(patch.invite); } catch { throw new Error('Невірний код запрошення'); }
    if (inv.chat) await Chat.test(inv.chat.dbUrl, inv.chat.teamId);
    Object.assign(next, inv);
  }
  saveSettings(next);
  applyAutostart();
  startServices();
  return publicSettings();
});

// ---------- оновлення ----------
ipcMain.handle('update-state', () => ({ ...updater.state, enabled: updater.enabled, version: app.getVersion() }));
ipcMain.handle('update-check', async () => { await updater.check(true); return updater.state; });
ipcMain.handle('update-install', () => updater.install());

// ---------- чат ----------
// посилання для підключення телефона (QR-код): пошта, ім’я й код команди
ipcMain.handle('phone-link', () => {
  if (!isSetUp()) return null;
  const invite = Sync.makeInvite(settings.syncUrl, settings.teamToken, settings.chat);
  const j = Buffer.from(JSON.stringify({ e: settings.email, n: settings.name || '', i: invite })).toString('base64url');
  return `https://orbita-hub.github.io/app/#j=${j}`;
});
ipcMain.handle('chat-state', () => ({ status: chat.status, general: chat.general, inbox: chat.inbox, presence: chat.presence, dms: chat.dms, prompts: chat.prompts, pins: chat.pins, reads: settings.chatReads || {} }));
ipcMain.handle('chat-react', (_e, { channel, id, emoji }) => chat.react(channel, id, emoji));
ipcMain.handle('chat-pin', (_e, { id, on }) => chat.pin(id, on));
ipcMain.handle('prompt-save', (_e, p) => chat.savePrompt(p));
ipcMain.handle('prompt-delete', (_e, id) => chat.deletePrompt(id));
ipcMain.handle('prompt-use', async (_e, { id, text }) => { chat.usePrompt(id); return insertIntoZemith(text); });
ipcMain.handle('zemith-insert', (_e, text) => insertIntoZemith(text));
ipcMain.handle('upload-file', async (_e, f) => {
  if (!sync.configured) throw new Error('Щоб надсилати файли, потрібна підключена Google Таблиця');
  const r = await sync.call('upload', { email: settings.email, name: f.name, mime: f.mime, data: f.data });
  return r.file;
});
ipcMain.handle('rotate-code', async () => {
  if (!isAdmin()) throw new Error('Лише для адміністратора');
  const next = { ...settings };
  if (settings.syncUrl && settings.adminToken) {
    const t = crypto.randomBytes(18).toString('base64url');
    await sync.call('rotate', { newTeamToken: t });
    next.teamToken = t;
  }
  if (settings.chat) {
    const id = crypto.randomBytes(18).toString('base64url');
    await chat.migrate(id);
    next.chat = { ...settings.chat, teamId: id };
  }
  saveSettings(next);
  startServices();
  return publicSettings();
});

// Вставити текст у поле запиту Zemith (і в буфер обміну — про всяк випадок)
async function insertIntoZemith(text) {
  clipboard.writeText(String(text || ''));
  if (win) { win.show(); win.focus(); }
  show('zemith');
  const wc = views.get('zemith').webContents;
  const url = wc.getURL();
  if (!/zemith\.com\/app/.test(url) || wc.isLoading()) {
    if (!/zemith\.com\/app/.test(url)) wc.loadURL('https://www.zemith.com/app');
    await new Promise(r => { const t = setTimeout(r, 15000); wc.once('did-stop-loading', () => { clearTimeout(t); r(); }); });
  }
  for (let i = 0; i < 8; i++) {
    await new Promise(r => setTimeout(r, 700));
    const ok = await wc.executeJavaScript(`(() => {
      const t = ${JSON.stringify(String(text || ''))};
      const el = [...document.querySelectorAll('textarea, [contenteditable="true"]')].filter(e => e.offsetParent !== null).pop();
      if (!el) return false;
      el.focus();
      if (el.tagName === 'TEXTAREA') {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, t);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      } else { document.execCommand('selectAll'); document.execCommand('insertText', false, t); }
      return true;
    })()`).catch(() => false);
    if (ok) { wc.focus(); return true; }
  }
  return false; // текст лишився в буфері обміну
}

// ---------- вікно швидкого виклику ----------
let quick = null;
function toggleQuick() {
  if (quick && !quick.isDestroyed()) { if (quick.isVisible()) { quick.hide(); return; } }
  else {
    quick = new BrowserWindow({
      width: 620, height: 236, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, show: false,
      backgroundColor: '#141833', roundedCorners: true, ...(IS_MAC ? { vibrancy: 'under-window', visualEffectState: 'active' } : {}),
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
    });
    quick.loadFile(path.join(__dirname, 'ui', 'quick.html'));
    quick.on('blur', () => { if (quick && !quick.isDestroyed()) quick.hide(); });
  }
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  quick.setBounds({ x: Math.round(d.x + (d.width - 620) / 2), y: Math.round(d.y + d.height * 0.22), width: 620, height: 236 });
  quick.show(); quick.focus();
  quick.webContents.send('quick-open', { chat: !!settings.chat, name: settings.name || '' });
}
ipcMain.handle('quick-submit', async (_e, { mode, text }) => {
  if (quick && !quick.isDestroyed()) quick.hide();
  text = String(text || '').trim(); if (!text) return false;
  if (mode === 'chat') { await chat.send({ text }); return true; }
  return insertIntoZemith(text);
});
ipcMain.on('quick-close', () => { if (quick && !quick.isDestroyed()) quick.hide(); });
ipcMain.handle('chat-send', (_e, m) => chat.send(m));
ipcMain.handle('chat-open-dm', (_e, email) => { chat.openDm(email); return chat.dms[email.toLowerCase()] || {}; });
ipcMain.handle('chat-read', (_e, { channel, ts }) => {
  const next = { ...settings, chatReads: { ...(settings.chatReads || {}), [channel]: Math.max(ts || 0, (settings.chatReads || {})[channel] || 0) } };
  saveSettings(next); updateBadge(); chat.markRead(channel, ts); return next.chatReads;
});
ipcMain.handle('share-zemith', async (_e, { to, note }) => {
  const v = views.get('zemith');
  if (!v) throw new Error('Спочатку відкрийте чат у Zemith');
  const url = v.webContents.getURL();
  if (!/^https:\/\/(www\.)?zemith\.com\/app/.test(url) || /\/app\/?$/.test(url)) throw new Error('Відкрийте в Zemith конкретний чат, яким хочете поділитися');
  const title = (v.webContents.getTitle() || 'Чат із ШІ').replace(/\s*[|–-]\s*Zemith.*$/i, '').slice(0, 120);
  await chat.send({ to, text: note || '', link: { kind: 'zemith', url, title } });
  return true;
});
ipcMain.on('open-zemith-link', (_e, url) => {
  if (!/^https:\/\/(www\.)?zemith\.com\//.test(url)) return;
  show('zemith'); views.get('zemith').webContents.loadURL(url);
});
ipcMain.on('sidebar', (_e, w) => { SIDEBAR_W = Math.max(60, Math.min(320, Number(w) || 248)); layout(); });
ipcMain.on('assistant', (_e, w) => { ASSIST_W = Math.max(0, Math.min(480, Number(w) || 0)); layout(); });

function unreadCount() {
  const reads = settings.chatReads || {};
  const me = (settings.email || '').toLowerCase();
  let n = Object.values(chat.general).filter(m => m && m.from !== me && (m.ts || 0) > (reads.general || 0)).length;
  for (const [e, v] of Object.entries(chat.inbox)) if (v && v.from !== me && (v.last || 0) > (reads['dm:' + e] || 0)) n++;
  return n;
}
function updateBadge() {
  const n = unreadCount();
  if (IS_MAC) { if (app.dock) app.dock.setBadge(n ? String(n) : ''); }
  else if (win && n && !win.isFocused()) win.flashFrame(true);
  if (tray) tray.setToolTip(n ? `Orbita — ${n} непрочитаних` : 'Orbita');
  send('unread', n);
}
function notify(title, body, target, force) {
  if (!Notification.isSupported()) return;
  if (win && win.isFocused() && current === 'chat' && !force) return;
  const n = new Notification({ title, body: body.slice(0, 180), silent: false });
  n.on('click', () => { win.show(); win.focus(); show('chat'); send('chat-goto', target); });
  n.show();
}

ipcMain.handle('test-ai', async () => {
  if (!settings.aiKey) throw new Error('Ключ не вказано');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': settings.aiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 5, messages: [{ role: 'user', content: 'ok' }] }),
  });
  if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d?.error?.message || `HTTP ${res.status}`); }
  return true;
});

ipcMain.handle('reset-app', async () => {
  monitor.stop();
  await chat.goOffline(); chat.stop();
  settings = {};
  try { fs.unlinkSync(settingsPath()); } catch {}
  teamCache = { team: [], statuses: [], billing: {}, error: null, fetchedAt: null };
  destroyViews();
  show('home');
  return publicSettings();
});

ipcMain.on('open', (_e, id) => show(id));
ipcMain.on('nav', (_e, action) => {
  const v = views.get(current); if (!v) return;
  const wc = v.webContents;
  if (action === 'back') wc.navigationHistory.goBack();
  if (action === 'forward') wc.navigationHistory.goForward();
  if (action === 'reload') wc.reload();
  if (action === 'external') shell.openExternal(wc.getURL());
});
ipcMain.on('sign-out-service', async (_e, id) => {
  await session.fromPartition(partitionFor(id)).clearStorageData();
  if (settings.plan) { const { plan, ...rest } = settings; saveSettings(rest); send('plan', null); report(); }
  const v = views.get(id); if (v) v.webContents.loadURL(SERVICES.find(s => s.id === id).url);
  monitor.checkAllConnections();
});
ipcMain.on('open-link', (_e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });

// ---------- трей, автозапуск ----------
function applyAutostart() {
  if (!['win32', 'darwin'].includes(process.platform) || !app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: settings.autostart !== false && isSetUp(), args: ['--hidden'] });
}

function createTray() {
  const img = IS_MAC
    ? nativeImage.createFromPath(path.join(__dirname, 'build', 'trayTemplate.png'))
    : nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')).resize({ width: 16, height: 16 });
  if (IS_MAC) img.setTemplateImage(true);
  tray = new Tray(img);
  tray.setToolTip('Orbita');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Відкрити Orbita', click: () => { win.show(); win.focus(); } },
    { type: 'separator' },
    ...SERVICES.map(s => ({ label: 'Чат із ШІ', click: () => { win.show(); show(s.id); } })),
    { label: 'Чат команди', click: () => { win.show(); show('chat'); } },
    { label: 'Готові запити', click: () => { win.show(); show('prompts'); } },
    { label: 'Швидкий запит…', click: () => toggleQuick() },
    { label: 'Мій тариф', click: () => { win.show(); show('subs'); } },
    { label: 'Довідка', click: () => { win.show(); show('guide'); } },
    { type: 'separator' },
    { label: 'Вихід', click: () => { app.isQuitting = true; app.quit(); } },
  ]));
  tray.on('click', () => { win.isVisible() ? win.focus() : win.show(); });
}

if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  // папка налаштувань лишається «AI Hub», щоб після перейменування на Orbita нічого не загубилося
  app.setPath('userData', path.join(app.getPath('appData'), 'AI Hub'));
  if (process.env.AIHUB_DATA) app.setPath('userData', process.env.AIHUB_DATA);
  app.on('second-instance', () => { if (win) { win.show(); if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    // macOS: «установка» — пропонуємо перенести програму в «Програми»
    if (IS_MAC && app.isPackaged && !app.isInApplicationsFolder()) {
      const { response } = await dialog.showMessageBox({
        type: 'question', buttons: ['Перенести в «Програми»', 'Не зараз'], defaultId: 0, cancelId: 1,
        message: 'Встановити Orbita?', detail: 'Orbita перенесе себе в папку «Програми», щоб запускатися звідти й оновлюватися.',
      });
      if (response === 0) { try { if (app.moveToApplicationsFolder()) return; } catch (e) { dialog.showErrorBox('Orbita', 'Не вдалося перенести: ' + e.message); } }
    }
    if (IS_MAC) {
      Menu.setApplicationMenu(Menu.buildFromTemplate([
        { label: 'Orbita', submenu: [{ role: 'about', label: 'Про Orbita' }, { type: 'separator' }, { role: 'hide', label: 'Сховати' }, { role: 'quit', label: 'Вийти з Orbita' }] },
        { label: 'Редагування', submenu: [{ role: 'undo', label: 'Скасувати' }, { role: 'redo', label: 'Повторити' }, { type: 'separator' }, { role: 'cut', label: 'Вирізати' }, { role: 'copy', label: 'Копіювати' }, { role: 'paste', label: 'Вставити' }, { role: 'selectAll', label: 'Виділити все' }] },
        { label: 'Вікно', submenu: [{ role: 'minimize', label: 'Згорнути' }, { role: 'close', label: 'Закрити' }] },
      ]));
    }
    if (!IS_MAC) Menu.setApplicationMenu(null);
    app.userAgentFallback = chromeUA();
    app.setAppUserModelId('com.team.aihub');
    settings = loadSettings();
    sync = new Sync(() => settings);
    monitor = new Monitor({ partitionFor, getSettings: () => settings, saveSettings, chromeUA });
    monitor.on('connections', (c) => { send('connections', c); report(); const z = c[SERVICES[0].id]; if (z && z.connected) setTimeout(() => readPlan(false).catch(() => {}), 8000); });
    chat = new Chat(() => settings);
    chat.on('status', (st) => send('chat-status', st));
    chat.on('general', (g, fresh) => {
      send('chat-general', g); updateBadge();
      const meE = (settings.email || '').toLowerCase();
      for (const m of fresh) {
        if (m.from === meE) continue;
        const mentioned = Array.isArray(m.mentions) && (m.mentions.includes(meE) || m.mentions.includes('all'));
        notify(mentioned ? `${m.name || m.from} згадав(ла) вас` : `${m.name || m.from} у «Загальному»`, m.text || (m.link && m.link.title) || (m.file && m.file.name) || '', { channel: 'general', id: m.id }, mentioned);
      }
    });
    chat.on('inbox', (ib, fresh) => {
      send('chat-inbox', ib); updateBadge();
      for (const f of fresh) notify(f.name || f.with, f.preview || '', { channel: 'dm:' + f.with });
    });
    chat.on('presence', (p) => send('chat-presence', p));
    chat.on('dm', (other, msgs) => send('chat-dm', { other, msgs }));
    chat.on('prompts', (p) => send('chat-prompts', p));
    chat.on('pins', (p) => send('chat-pins', p));
    // прочитане на телефоні = прочитане на комп’ютері
    chat.on('reads', (r) => {
      const cur = settings.chatReads || {}; let changed = false; const next = { ...cur };
      for (const [ch, ts] of Object.entries(r)) if ((cur[ch] || 0) < ts) { next[ch] = ts; changed = true; }
      if (changed) { saveSettings({ ...settings, chatReads: next }); updateBadge(); send('chat-reads', next); }
    });
    monitor.on('scrape', (key, res) => {
      send('scrape', { key, res });
      if (!res.busy) { const [service] = key.split(':'); checkExpiry(service, res); pushBilling(service); }
    });
    createWindow();
    createTray();
    updater.on('state', (st) => send('update', { ...st, enabled: updater.enabled }));
    updater.start();
    win.on('focus', () => updater.poke());
    win.on('show', () => updater.poke());
    if (process.env.AIHUB_FAKE) {
      // лише для перевірки інтерфейсу: підставні дані без мережі
      const f = readJSON(process.env.AIHUB_FAKE, {});
      monitor.connections = f.connections || {}; monitor.scrapes = f.scrapes || {}; teamCache = f.team || teamCache;
      if (f.chat) { Object.assign(chat, f.chat); chat.status = 'online'; }
    } else if (isSetUp()) {
      startServices();
      const last = readJSON(statePath(), {}).last;
      if (last && last !== 'home' && (PAGES.includes(last) || SERVICES.find(s => s.id === last))) show(last);
    }
    globalShortcut.register(IS_MAC ? 'Command+Shift+K' : 'Control+Shift+K', () => { if (isSetUp()) toggleQuick(); });
    globalShortcut.register(IS_MAC ? 'Command+Shift+Space' : 'Control+Shift+Space', () => {
      if (win.isVisible() && win.isFocused()) win.hide(); else { win.show(); win.focus(); }
    });
  });
  app.on('before-quit', (e) => {
    app.isQuitting = true;
    if (chat && !app._offlineDone) { e.preventDefault(); app._offlineDone = true; Promise.race([chat.goOffline(), new Promise(r => setTimeout(r, 1500))]).finally(() => app.quit()); }
  });
  app.on('activate', () => { if (win) { win.show(); win.focus(); } });
  app.on('will-quit', () => globalShortcut.unregisterAll());
}
