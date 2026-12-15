// Orbita — робочий простір команди: Claude, GPT і Gemini з перехресною перевіркою, чат команди
const {
  app, BaseWindow, WebContentsView, ipcMain, shell, Menu, Tray, Notification, dialog,
  globalShortcut, nativeImage, safeStorage, BrowserWindow, screen,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { Sync } = require('./sync');
const { Chat } = require('./chat');
const { Ai, ORDER } = require('./ai');
const { Agent } = require('./agent');
const { Updater } = require('./updater');
const updater = new Updater();

const IS_MAC = process.platform === 'darwin';
const TOPBAR_H = 52;
const PAGES = ['home', 'ai', 'projects', 'chat', 'prompts', 'subs', 'team', 'settings', 'guide'];

let win = null, ui = null, tray = null;
let current = 'home';
let settings = {};
let teamCache = { team: [], statuses: [], usage: null, error: null, fetchedAt: null };
let sync, chat, ai, agent;
const startHidden = process.argv.includes('--hidden');

// ---------- налаштування ----------
const userDir = () => app.getPath('userData');
const settingsPath = () => path.join(userDir(), 'settings.json');
const statePath = () => path.join(userDir(), 'window.json');
const SECRET = ['adminToken'];

function readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fb; } }
function writeJSON(p, d) { try { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(d, null, 2)); } catch {} }

function loadSettings() {
  const raw = readJSON(settingsPath(), {});
  for (const k of SECRET) {
    if (raw[k] && raw[k].enc) {
      try { raw[k] = safeStorage.decryptString(Buffer.from(raw[k].enc, 'base64')); } catch { raw[k] = ''; }
    }
  }
  delete raw.aiKey; delete raw.plan; delete raw.urls;   // залишки старих версій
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
    autostart: settings.autostart !== false,
    invite: isAdmin() && ((settings.syncUrl && settings.teamToken) || settings.chat) ? Sync.makeInvite(settings.syncUrl, settings.teamToken, settings.chat) : '',
    chat: settings.chat ? { dbUrl: settings.chat.dbUrl } : null,
    platform: process.platform,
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
  ui.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  ui.webContents.on('will-navigate', (e) => e.preventDefault());
  ui.webContents.once('did-finish-load', () => {
    if (!startHidden || !isSetUp()) win.show();
    if (process.env.AIHUB_SHOT) setTimeout(async () => {
      if (process.env.AIHUB_PAGE) { show(process.env.AIHUB_PAGE); await new Promise(r => setTimeout(r, 700)); }
      if (process.env.AIHUB_JS) { await ui.webContents.executeJavaScript(process.env.AIHUB_JS); await new Promise(r => setTimeout(r, 900)); }
      fs.writeFileSync(process.env.AIHUB_SHOT, (await ui.webContents.capturePage()).toPNG());
      app.isQuitting = true; app.exit(0);
    }, 1800);
  });
  attachShortcuts(ui.webContents);
  for (const ev of ['resize', 'maximize', 'unmaximize']) win.on(ev, layout);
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
}
function show(id) {
  if (!PAGES.includes(id)) id = 'home';
  current = id;
  sendState();
}
function send(ch, data) { if (ui && !ui.webContents.isDestroyed()) ui.webContents.send(ch, data); }
function sendState() { send('state', { current }); }

// ---------- гарячі клавіші ----------
function attachShortcuts(wc) {
  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const ctrl = input.control || input.meta;
    if (input.key === 'F1' && isSetUp()) { show('guide'); send('open-guide'); e.preventDefault(); return; }
    if (ctrl && /^[1-6]$/.test(input.key) && isSetUp()) {
      const list = ['home', 'ai', 'projects', 'chat', 'prompts', 'guide'];
      show(list[Number(input.key) - 1]); e.preventDefault();
    } else if (ctrl && !input.shift && input.key.toLowerCase() === 'n' && isSetUp()) {
      show('ai'); send('ai-new'); e.preventDefault();
    }
  });
}

// ---------- синхронізація з командою ----------
let reportTimer = null, teamTimer = null, aiTimer = null, pullTimer = null;

async function report() {
  if (!sync.configured || !isSetUp()) return;
  try {
    await sync.call('report', { email: settings.email, device: os.hostname(), appVersion: app.getVersion(),
      statuses: { orbita: { connected: true, checkedAt: new Date().toISOString() } } });
  } catch (e) { teamCache.error = e.message; send('team', teamCache); }
}
async function refreshTeam() {
  if (!sync.configured) { send('team', teamCache); return teamCache; }
  try {
    const [t, s, u] = await Promise.all([sync.call('team'), sync.call('statuses'), sync.call('usageReport', { email: settings.email }).catch(() => null)]);
    teamCache = { team: t.team, statuses: s.statuses, usage: u, error: null, fetchedAt: new Date().toISOString() };
  } catch (e) { teamCache.error = e.message; }
  send('team', teamCache);
  return teamCache;
}
function startServices() {
  clearInterval(reportTimer); clearInterval(teamTimer); clearInterval(aiTimer);
  reportTimer = setInterval(report, 15 * 60 * 1000);
  teamTimer = setInterval(refreshTeam, 2 * 60 * 1000);
  aiTimer = setInterval(() => { ai.loadConfig(); }, 30 * 60 * 1000);
  clearInterval(pullTimer); pullTimer = setInterval(() => ai.pullRemote(), 2 * 60 * 1000);
  refreshTeam();
  setTimeout(report, 3000);
  ai.loadConfig();
  ai.pullRemote();
  chat.start();
  agent.start();
}
const chatBase = () => settings.chat && settings.chat.dbUrl && settings.chat.teamId ? `${settings.chat.dbUrl.replace(/\/+$/, '')}/teams/${settings.chat.teamId}` : null;

// ---------- IPC: налаштування ----------
ipcMain.handle('init', () => ({ settings: publicSettings(), version: app.getVersion(), team: teamCache, ai: ai.status() }));

ipcMain.handle('setup-admin', async (_e, { email, name, syncUrl }) => {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Введіть коректну пошту');
  const next = { ...settings, role: 'admin', email, name: String(name || '').trim(), autostart: true };
  if (syncUrl) {
    next.syncUrl = String(syncUrl).trim();
    next.adminToken = next.adminToken || crypto.randomBytes(24).toString('base64url');
    next.teamToken = next.teamToken || crypto.randomBytes(18).toString('base64url');
    await new Sync(() => next).call('init', { email, name: next.name, adminToken: next.adminToken, teamToken: next.teamToken });
  }
  saveSettings(next); applyAutostart(); startServices(); show('home');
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
  saveSettings(next); applyAutostart(); startServices(); show('home');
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

ipcMain.handle('save-settings', async (_e, patch) => {
  const next = { ...settings };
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
  saveSettings(next); applyAutostart(); startServices();
  return publicSettings();
});

// ---------- IPC: нейромережі ----------
ipcMain.handle('ai-status', () => ai.status());
ipcMain.handle('ai-reload', async () => { await ai.loadConfig(); return ai.status(); });
ipcMain.handle('ai-set-keys', async (_e, d) => {
  if (!isAdmin()) throw new Error('Лише для адміністратора');
  if (!sync.configured) throw new Error('Спочатку підключіть Google Таблицю: ключі зберігаються в ній, а не на комп’ютері');
  const body = {};
  for (const p of ORDER) {
    const v = typeof d[p] === 'string' ? d[p].trim() : '';
    if (!v) continue;
    if (v !== '-') await Ai.testKey(p, v);
    body[p] = v;
  }
  if (d.daily != null && d.daily !== '') body.daily = Number(String(d.daily).replace(',', '.'));
  await sync.call('setAiKeys', body);
  await ai.loadConfig();
  return ai.status();
});
ipcMain.handle('ai-list', () => ai.list());
ipcMain.handle('ai-get', (_e, id) => ai.get(id));
ipcMain.handle('ai-new', (_e, o) => ai.create(o || {}));
ipcMain.handle('ai-delete', (_e, id) => ai.remove(id));
ipcMain.handle('ai-rename', (_e, { id, title }) => ai.rename(id, title));
ipcMain.handle('ai-stop', (_e, id) => ai.stop(id));
const bg = (p) => { p.catch(e => send('ai-error', e.message)); return true; };
ipcMain.handle('ai-send', async (_e, d) => {
  if (!d.convId) { const c = ai.create({ author: d.author, tier: d.tier, project: d.project }); d.convId = c.id; }
  if (ai.busy(d.convId)) throw new Error('Зачекайте, поки закінчиться попередня відповідь');
  bg(ai.send(d));
  return d.convId;
});
ipcMain.handle('ai-review', (_e, d) => bg(ai.review(d)));
ipcMain.handle('ai-revise', (_e, d) => bg(ai.revise(d)));
ipcMain.handle('ai-synth', (_e, d) => bg(ai.synthesize(d)));
ipcMain.handle('ai-retry', (_e, d) => bg(ai.retry(d)));
ipcMain.handle('ai-ask', (_e, d) => ai.ask(d));
ipcMain.handle('ai-share', async (_e, { convId, to, note }) => {
  const c = ai.get(convId); if (!c) throw new Error('Розмову не знайдено');
  const last = [...c.items].reverse().find(i => i.kind === 'answer' && i.status === 'done');
  const text = (note ? note + '\n\n' : '') + `«${c.title}»` + (last ? `\n\n${last.text.slice(0, 3500)}${last.text.length > 3500 ? '…' : ''}` : '');
  await chat.send({ to, text });
  return true;
});

// ---------- IPC: спільні проєкти ----------
// що бачить нейромережа в розмові ділянки: мета проєкту, своя ділянка, стисло — решта
function projectContext(c) {
  if (!c || !c.project) return '';
  const p = chat.projects[c.project]; if (!p) return '';
  const secs = Object.entries(p.sections || {}).map(([id, s]) => ({ id, ...s })).sort((a, b) => (a.order || 0) - (b.order || 0));
  const mine = secs.find(s => s.id === c.section);
  const who = (e) => e === 'agent' ? 'ШІ-агент' : e || 'ще ніхто';
  const others = secs.filter(s => s.id !== c.section).map(s => `- «${s.title}» (${who(s.owner)}, ${s.status || 'todo'}): ${String(s.text || '').replace(/\s+/g, ' ').slice(0, 700) || '(порожньо)'}`).join('\n');
  return `Ти працюєш у спільному проєкті команди «${p.title}».\nМета проєкту: ${p.goal || '(не вказано)'}\n` +
    (mine ? `Твоя ділянка: «${mine.title}». Поточний текст ділянки:\n${String(mine.text || '').slice(0, 30000) || '(поки порожньо)'}\n` : '') +
    (others ? `Інші ділянки проєкту (стисло, щоб не суперечити й не повторюватись):\n${others.slice(0, 20000)}\n` : '') +
    'Пиши саме для своєї ділянки так, щоб її можна було вставити в спільний документ.';
}
ipcMain.handle('proj-create', (_e, d) => chat.createProject(d));
ipcMain.handle('proj-update', (_e, { id, patch }) => chat.updateProject(id, patch));
ipcMain.handle('proj-delete', (_e, id) => chat.deleteProject(id));
ipcMain.handle('proj-add-section', (_e, { id, title, owner }) => chat.addSection(id, title, owner));
ipcMain.handle('proj-section', (_e, { id, sid, patch }) => chat.updateSection(id, sid, patch));
ipcMain.handle('proj-del-section', (_e, { id, sid }) => chat.deleteSection(id, sid));
ipcMain.handle('proj-editing', (_e, { id, sid, on }) => chat.setEditing(id, sid, on));
ipcMain.handle('proj-ai', (_e, { id, sid, author, tier }) => {
  const p = chat.projects[id] || {}; const s = (p.sections || {})[sid] || {};
  const existing = [...ai.convs.values()].find(c => c.project === id && c.section === sid);
  return existing || ai.create({ title: `${p.title || 'Проєкт'}: ${s.title || 'ділянка'}`, project: id, section: sid, author, tier });
});
// зберегти зібраний документ: Word (.doc з HTML), PDF або Markdown
ipcMain.handle('proj-export', async (_e, { format, title, markdown, html }) => {
  const safe = String(title || 'Документ').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Документ';
  const ext = { word: 'doc', pdf: 'pdf', md: 'md' }[format];
  const { canceled, filePath } = await dialog.showSaveDialog(BaseWindow.getFocusedWindow() || undefined, { defaultPath: path.join(app.getPath('documents'), `${safe}.${ext}`), filters: [{ name: { word: 'Word', pdf: 'PDF', md: 'Markdown' }[format], extensions: [ext] }] });
  if (canceled || !filePath) return null;
  const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${safe}</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.45;margin:2cm;color:#111}h1{font-size:20pt}h2{font-size:15pt;margin-top:18pt}h3,h4{font-size:12.5pt}table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px 8px}pre{background:#f3f3f3;padding:8px;white-space:pre-wrap}</style></head><body>${html}</body></html>`;
  if (format === 'md') fs.writeFileSync(filePath, markdown);
  else if (format === 'word') fs.writeFileSync(filePath, '\ufeff' + page.replace('<html>', '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">'));
  else {
    const w = new BrowserWindow({ show: false, webPreferences: { javascript: false } });
    const tmp = path.join(os.tmpdir(), `orbita-${Date.now()}.html`); fs.writeFileSync(tmp, page);
    try { await w.loadFile(tmp); } finally { setTimeout(() => fs.rm(tmp, () => {}), 5000); }
    fs.writeFileSync(filePath, await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true }));
    w.destroy();
  }
  shell.showItemInFolder(filePath);
  return filePath;
});

// ---------- IPC: ШІ-агент ----------
ipcMain.handle('agent-status', () => agent.status());
ipcMain.handle('agent-set', (_e, d) => {
  const cur = settings.agent || {};
  const next = { ...cur };
  if (typeof d.on === 'boolean') next.on = d.on;
  if (d.daily != null && isFinite(Number(d.daily)) && Number(d.daily) >= 0) next.daily = Number(d.daily);
  if (['econ', 'std', 'max'].includes(d.tier)) next.tier = d.tier;
  if (typeof d.review === 'boolean') next.review = d.review;
  if (typeof d.computer === 'boolean') next.computer = d.computer;
  if (d.waitMin != null && Number(d.waitMin) >= 1) next.waitMin = Math.min(240, Number(d.waitMin));
  saveSettings({ ...settings, agent: next });
  if (next.on) { agent.start(); if (!cur.on) agent.openBrowser('https://duckduckgo.com/'); }
  else agent.stopAll();
  return agent.status();
});
ipcMain.handle('agent-browser', (_e, url) => { agent.openBrowser(url && /^https:\/\//.test(url) ? url : null); return true; });
ipcMain.handle('agent-stop', () => { agent.stopTask(); return true; });
ipcMain.handle('agent-test', () => agent.desk.selfTest());
ipcMain.handle('skill-add', (_e, d) => chat.addSkill({ app: d.app, text: d.text }));
ipcMain.handle('skill-del', (_e, id) => chat.deleteSkill(id));
ipcMain.handle('agent-folder', () => shell.openPath(agent.status().folder));

// ---------- оновлення ----------
ipcMain.handle('update-state', () => ({ ...updater.state, enabled: updater.enabled, version: app.getVersion() }));
ipcMain.handle('update-check', async () => { await updater.check(true); return updater.state; });
ipcMain.handle('update-install', () => updater.install());

// ---------- чат ----------
ipcMain.handle('phone-link', () => {
  if (!isSetUp()) return null;
  const invite = Sync.makeInvite(settings.syncUrl, settings.teamToken, settings.chat);
  // адміністратору — з правом запрошувати людей з телефона
  const j = Buffer.from(JSON.stringify({ e: settings.email, n: settings.name || '', i: invite, ...(isAdmin() && settings.adminToken ? { a: settings.adminToken } : {}) })).toString('base64url');
  return `https://orbita-hub.github.io/app/#j=${j}`;
});
ipcMain.handle('chat-state', () => ({ projects: chat.projects, agents: chat.agents, skills: chat.skills, status: chat.status, general: chat.general, inbox: chat.inbox, presence: chat.presence, dms: chat.dms, prompts: chat.prompts, pins: chat.pins, reads: settings.chatReads || {} }));
ipcMain.handle('chat-react', (_e, { channel, id, emoji }) => chat.react(channel, id, emoji));
ipcMain.handle('chat-pin', (_e, { id, on }) => chat.pin(id, on));
ipcMain.handle('prompt-save', (_e, p) => chat.savePrompt(p));
ipcMain.handle('prompt-delete', (_e, id) => chat.deletePrompt(id));
ipcMain.handle('prompt-use', async (_e, { id, text }) => { chat.usePrompt(id); openInAi(text); return true; });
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
  saveSettings(next); startServices();
  return publicSettings();
});
// відкрити розділ «Чат із ШІ» з текстом у полі запиту
function openInAi(text, opts = {}) {
  if (win) { win.show(); win.focus(); }
  show('ai');
  send('ai-compose', { text: String(text || ''), ...opts });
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
  openInAi(text, { send: true });
  return true;
});
ipcMain.on('quick-close', () => { if (quick && !quick.isDestroyed()) quick.hide(); });
ipcMain.handle('chat-send', (_e, m) => chat.send(m));
ipcMain.handle('chat-open-dm', (_e, email) => { chat.openDm(email); return chat.dms[email.toLowerCase()] || {}; });
ipcMain.handle('chat-read', (_e, { channel, ts }) => {
  const next = { ...settings, chatReads: { ...(settings.chatReads || {}), [channel]: Math.max(ts || 0, (settings.chatReads || {})[channel] || 0) } };
  saveSettings(next); updateBadge(); chat.markRead(channel, ts); return next.chatReads;
});
ipcMain.on('sidebar', () => {});
ipcMain.on('assistant', () => {});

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

ipcMain.handle('reset-app', async () => {
  await chat.goOffline(); chat.stop();
  settings = {};
  try { fs.unlinkSync(settingsPath()); } catch {}
  teamCache = { team: [], statuses: [], usage: null, error: null, fetchedAt: null };
  show('home');
  return publicSettings();
});

ipcMain.on('open', (_e, id) => show(id));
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
  const go = (id) => () => { win.show(); show(id); };
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Відкрити Orbita', click: () => { win.show(); win.focus(); } },
    { type: 'separator' },
    { label: 'Чат із ШІ', click: go('ai') },
    { label: 'Чат команди', click: go('chat') },
    { label: 'Готові запити', click: go('prompts') },
    { label: 'Швидкий запит…', click: () => toggleQuick() },
    { label: 'Витрати', click: go('subs') },
    { label: 'Довідка', click: go('guide') },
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
    } else Menu.setApplicationMenu(null);
    app.setAppUserModelId('com.team.aihub');
    settings = loadSettings();
    sync = new Sync(() => settings);
    ai = new Ai({ dir: userDir(), getSettings: () => settings, saveSettings, sync, chatBase, context: projectContext });
    ai.on('conv', (c) => send('ai-conv', c));
    ai.on('list', (l) => send('ai-list', l));
    ai.on('status', (s) => send('ai-status', s));
    ai.on('notice', (t) => send('ai-notice', t));
    chat = new Chat(() => settings);
    chat.on('status', (st) => send('chat-status', st));
    chat.on('general', (g, fresh) => {
      send('chat-general', g); updateBadge();
      const meE = (settings.email || '').toLowerCase();
      for (const m of fresh) {
        if (m.from === meE) continue;
        const mentioned = Array.isArray(m.mentions) && (m.mentions.includes(meE) || m.mentions.includes('all'));
        notify(mentioned ? `${m.name || m.from} згадав(ла) вас` : `${m.name || m.from} у «Загальному»`, m.text || (m.file && m.file.name) || '', { channel: 'general', id: m.id }, mentioned);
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
    chat.on('projects', (p) => { send('projects', p); if (agent && agent.enabled && !agent.busy) setTimeout(() => agent.tick(), 1500); });
    chat.on('agents', (a) => send('agents', a));
    agent = new Agent({ getSettings: () => settings, saveSettings, chat, ai, dataDir: userDir() });
    agent.on('status', (st) => send('agent', st));
    agent.hideApp = () => { if (win && !win.isMinimized() && !process.env.AIHUB_SHOT) win.minimize(); };
    chat.on('skills', (k) => send('skills', k));
    chat.on('reads', (r) => {
      const cur = settings.chatReads || {}; let changed = false; const next = { ...cur };
      for (const [ch, ts] of Object.entries(r)) if ((cur[ch] || 0) < ts) { next[ch] = ts; changed = true; }
      if (changed) { saveSettings({ ...settings, chatReads: next }); updateBadge(); send('chat-reads', next); }
    });
    createWindow();
    createTray();
    updater.on('state', (st) => send('update', { ...st, enabled: updater.enabled }));
    updater.start();
    win.on('focus', () => { updater.poke(); if (isSetUp() && ai) ai.pullRemote(); });
    win.on('show', () => updater.poke());
    if (process.env.AIHUB_FAKE) {
      // лише для перевірки інтерфейсу: підставні дані без мережі
      const f = readJSON(process.env.AIHUB_FAKE, {});
      teamCache = f.team || teamCache;
      if (f.chat) { Object.assign(chat, f.chat); chat.status = 'online'; }
      if (f.ai) { Object.assign(ai, f.ai); ai.configAt = Date.now(); }
      if (f.live) { chat.start(); agent.start(); }
    } else if (isSetUp()) {
      startServices();
      const last = readJSON(statePath(), {}).last;
      if (last && PAGES.includes(last)) show(last);
    }
    globalShortcut.register(IS_MAC ? 'Command+Shift+K' : 'Control+Shift+K', () => { if (isSetUp()) toggleQuick(); });
    globalShortcut.register(IS_MAC ? 'Command+Shift+Space' : 'Control+Shift+Space', () => {
      if (win.isVisible() && win.isFocused()) win.hide(); else { win.show(); win.focus(); }
    });
  });
  app.on('before-quit', (e) => {
    app.isQuitting = true;
    if (chat && !app._offlineDone) {
      e.preventDefault(); app._offlineDone = true;
      Promise.race([Promise.all([chat.goOffline(), ai.flushUsage(), agent.enabled && chat.cfg ? chat.req(`agents/${agent.device}`, 'PATCH', { state: 'off' }).catch(() => {}) : null]), new Promise(r => setTimeout(r, 1800))]).finally(() => app.quit());
    }
  });
  app.on('activate', () => { if (win) { win.show(); win.focus(); } });
  app.on('will-quit', () => globalShortcut.unregisterAll());
}
