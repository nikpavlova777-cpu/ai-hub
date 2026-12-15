// Інтерфейс Orbita
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (d) => `<svg class="i" viewBox="0 0 24 24">${d}</svg>`;
const I = {
  home: svg('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
  chat: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  subs: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/>'),
  team: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  back: svg('<path d="M15 18l-6-6 6-6"/>'), fwd: svg('<path d="M9 18l6-6-6-6"/>'),
  reload: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
  ext: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  share: svg('<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>'),
  send: svg('<path d="M4 12l16-8-6 16-2.5-6.5z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  side: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.6 1.3c0 1.7-2.1 2-2.1 3.2M12 17h.01"/>'),
  team2: svg('<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2.5 19a5.5 5.5 0 0 1 11 0M10.5 19a5.5 5.5 0 0 1 11 0"/>'),
  book: svg('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7M8 11h5"/>'),
  folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M8 13h8"/>'),
  spark: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  clip: svg('<path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/>'),
};

const S = {
  settings: {}, team: { team: [], statuses: [], usage: null },
  state: { current: 'home' }, loading: {}, onboarding: null, version: '',
  chat: { status: 'off', general: {}, inbox: {}, presence: {}, dms: {}, reads: {} },
  target: 'general', task: null, guideSection: null, unread: 0, update: {}, reply: null, search: '', promptQuery: '', editing: null,
};
S.chat.prompts = {}; S.chat.pins = {};
const EMOJI = ['👍', '❤️', '😂', '🎉', '👀', '🙏'];
const PAGES = ['home', 'ai', 'projects', 'chat', 'prompts', 'subs', 'team', 'settings', 'guide'];
const isMac = () => S.settings.platform === 'darwin';
const mod = () => isMac() ? '⌘' : 'Ctrl';

// ---------- утиліти ----------
function qrSvg(text, px = 220, ecc = 'M') {
  try { const q = qrcode(0, ecc); q.addData(text); q.make(); const n = q.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c},${r}h1v1h-1z`;
    return `<svg class="qr" viewBox="-3 -3 ${n + 6} ${n + 6}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect x="-3" y="-3" width="${n + 6}" height="${n + 6}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  } catch { return ''; }
}
function phoneBox() {
  return `<div class="box stack phone-box" id="phone">
    <h2 style="margin:0">Orbita на телефоні</h2>
    <div class="muted">Чат команди, готові запити й витрати — на телефоні. Прочитане спільне з комп’ютером.</div>
    <div class="qr-row">
      <div class="qr-step"><span class="n">1</span><b>Наведіть камеру телефона на код</b><span class="muted">Orbita на телефоні відкриється й підключиться сама — під вашою поштою ${esc(S.settings.email)}.</span><div id="phone-qr" class="qr-wrap"><div class="dim">Готую код…</div></div></div>
      <div class="qr-step"><span class="n">2</span><b>Додайте на екран телефона</b><span class="muted"><b>iPhone:</b> у Safari «Поділитися» → «На екран Домівка».<br><b>Android:</b> встановіть застосунок Orbita з сайту або в меню браузера «Встановити застосунок».</span></div>
    </div>
    <div class="dim" style="font-size:12.5px">${isAdmin() ? 'Код підключає вас як адміністратора: з телефона можна буде запрошувати й видаляти людей. ' : ''}Код підключає саме вас до команди — не показуйте його стороннім. Інструкції: <button class="link" id="ph-site">orbita-hub.github.io</button></div>
  </div>`;
}
async function fillPhoneQr() {
  const el = $('#phone-qr'); if (!el) return;
  const link = await hub.phoneLink().catch(() => null);
  el.innerHTML = link ? qrSvg(link, 230, 'L') : '<div class="dim">Спершу прив’яжіть пошту</div>';
  if ($('#ph-site')) $('#ph-site').onclick = () => hub.openLink(DOWNLOAD_URL);
}
function toast(t, err) { const el = $('#toast'); el.textContent = t; el.className = 'toast on' + (err ? ' err' : ''); clearTimeout(el._t); el._t = setTimeout(() => el.className = 'toast', err ? 4500 : 1900); }
function ago(iso) {
  if (!iso) return '';
  const s = Math.round((Date.now() - new Date(iso)) / 1000);
  if (s < 60) return 'щойно';
  if (s < 3600) return `${Math.round(s / 60)} хв тому`;
  if (s < 86400) return `${Math.round(s / 3600)} год тому`;
  return `${Math.round(s / 86400)} дн. тому`;
}
const hm = (ts) => new Date(ts).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
function dayLabel(ts) {
  const d = new Date(ts), t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return 'Сьогодні';
  if (d.toDateString() === y.toDateString()) return 'Вчора';
  return d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
}
function fmtDate(d) { if (!d) return '—'; try { return new Date(d + 'T12:00:00').toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return d; } }
const isAdmin = () => S.settings.role === 'admin';
const me = () => (S.settings.email || '').toLowerCase();
async function act(btn, fn) {
  const t = btn && btn.innerHTML; if (btn) { btn.disabled = true; btn.innerHTML = 'Зачекайте…'; }
  try { return await fn(); } catch (e) { toast(e.message, true); } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = t; } }
}
const HUES = ['#8b6cff', '#4f8bff', '#25b88a', '#e0763a', '#d1508f', '#3fa7c9', '#b07cff', '#c9a227'];
function color(email) { let h = 0; for (const c of String(email)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; }
function nameOf(email) {
  email = String(email || '').toLowerCase();
  if (email === me()) return S.settings.name || email;
  const t = (S.team.team || []).find(m => m.email === email); if (t && t.name) return t.name;
  const p = S.chat.presence[email]; if (p && p.name) return p.name;
  const ib = S.chat.inbox[email]; if (ib && ib.name) return ib.name;
  return email.split('@')[0];
}
function initials(n) { return String(n).trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?'; }
function online(email) { const p = S.chat.presence[String(email).toLowerCase()]; return !!(p && p.online && Date.now() - (p.at || 0) < 150000); }
function avatar(email, size = '', showOnline = true) {
  const n = nameOf(email);
  return `<div class="av ${size}" style="background:${color(email)}">${esc(initials(n))}${showOnline && online(email) ? '<span class="on"></span>' : ''}</div>`;
}

// ---------- дані ----------
const DOWNLOAD_URL = 'https://orbita-hub.github.io/';
function lastSeen(email) {
  const st = (S.team.statuses || []).filter(x => x.email === email.toLowerCase()).sort((a, b) => String(b.checkedAt).localeCompare(String(a.checkedAt)))[0];
  return st ? st.checkedAt : null;
}
function usageRows() { return (S.team.usage && S.team.usage.rows) || []; }
function monthOf(email, month) {
  month = month || (S.team.usage && S.team.usage.month) || new Date().toISOString().slice(0, 7);
  return usageRows().filter(r => (!email || r.email === email.toLowerCase()) && r.date.slice(0, 7) === month).reduce((a, r) => ({ usd: a.usd + r.usd, n: a.n + r.n }), { usd: 0, n: 0 });
}
function people() {
  const set = new Set();
  (S.team.team || []).forEach(m => set.add(m.email.toLowerCase()));
  Object.keys(S.chat.presence).forEach(e => set.add(e));
  Object.keys(S.chat.inbox).forEach(e => set.add(e));
  set.delete(me());
  return [...set].sort((a, b) => (online(b) - online(a)) || nameOf(a).localeCompare(nameOf(b), 'uk'));
}
const msgsOf = (obj) => Object.entries(obj || {}).map(([id, m]) => ({ id, ...m })).filter(m => m && m.ts).sort((a, b) => a.ts - b.ts);
function unreadGeneral() { const r = S.chat.reads.general || 0; return msgsOf(S.chat.general).filter(m => m.from !== me() && m.ts > r).length; }
function unreadDm(e) { const v = S.chat.inbox[e]; return v && v.from !== me() && (v.last || 0) > (S.chat.reads['dm:' + e] || 0) ? 1 : 0; }
function unreadTotal() { return unreadGeneral() + Object.keys(S.chat.inbox).reduce((n, e) => n + unreadDm(e), 0); }
const chatReady = () => !!S.settings.chat;
const phoneDone = () => { try { return !!localStorage.getItem('orbita-phone-done'); } catch { return false; } };

// ---------- тема ----------
function applyTheme() {
  let pref = 'dark'; try { pref = localStorage.getItem('aihub-theme') || 'dark'; } catch {}
  const resolved = pref === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : pref;
  document.documentElement.dataset.theme = resolved;
  try { localStorage.setItem('aihub-theme-resolved', resolved); } catch {}
  return pref;
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);

// ---------- бокова панель ----------
function setCollapsed(c) {
  document.body.classList.toggle('collapsed', c);
  try { localStorage.setItem('aihub-collapsed', c ? '1' : ''); } catch {}
  hub.setSidebar(c ? 76 : 248);
}
function renderSide() {
  const st = S.settings;
  if (!st.email) { $('#side').innerHTML = `<div class="team-block"><div class="logo"><svg viewBox="0 0 1024 1024" width="38" height="38" aria-hidden="true"><rect width="1024" height="1024" rx="260" fill="#222852"/><g transform="translate(512 512)"><ellipse rx="300" ry="118" fill="none" stroke="#8b6cff" stroke-width="64" transform="rotate(-32)"/><ellipse rx="300" ry="118" fill="none" stroke="#3ddc97" stroke-width="64" transform="rotate(32)"/><circle r="96" fill="#ffb547"/></g></svg></div><div><div class="team-name">Orbita</div></div></div>`; return; }
  const c = S.state.current;
  const un = unreadTotal();
  const nav = (id, icon, label, extra = '') => `<button class="nav ${c === id ? 'active' : ''}" data-id="${id}" title="${esc(label)}">${icon}<span class="lbl">${esc(label)}</span>${extra}</button>`;
  $('#side').innerHTML = `
    <div class="team-block"><div class="logo"><svg viewBox="0 0 1024 1024" width="38" height="38" aria-hidden="true"><rect width="1024" height="1024" rx="260" fill="#222852"/><g transform="translate(512 512)"><ellipse rx="300" ry="118" fill="none" stroke="#8b6cff" stroke-width="64" transform="rotate(-32)"/><ellipse rx="300" ry="118" fill="none" stroke="#3ddc97" stroke-width="64" transform="rotate(32)"/><circle r="96" fill="#ffb547"/></g></svg></div><div><div class="team-name">Orbita</div><div class="team-sub">${isAdmin() ? 'Адміністратор' : 'Команда'}</div></div></div>
    ${nav('home', I.home, 'Головна')}
    ${nav('ai', I.spark, 'Чат із ШІ')}
    ${nav('projects', I.folder, 'Проєкти')}
    ${nav('chat', I.chat, 'Чат команди', un ? `<span class="pill">${un}</span><span class="badge-dot"></span>` : '')}
    ${nav('prompts', I.book, 'Готові запити')}
    <div class="side-sep"></div>
    ${nav('subs', I.subs, 'Витрати')}
    ${isAdmin() ? nav('team', I.team, 'Команда') : ''}
    ${nav('guide', I.help, 'Довідка')}
    ${nav('settings', I.gear, 'Налаштування')}
    <div class="spacer"></div>
    ${updateCard()}
    <div class="me-card">${avatar(me(), 's')}<div class="who"><div class="nm">${esc(st.name || st.email)}</div><div class="em">${esc(st.email)}</div></div>
      <button class="collapse" id="collapse" title="Згорнути панель">${I.side}</button></div>`;
  $$('#side [data-id]').forEach(b => b.onclick = () => hub.open(b.dataset.id));
  if ($('#upd-go')) $('#upd-go').onclick = () => hub.updateInstall();
  $('#collapse').onclick = () => setCollapsed(!document.body.classList.contains('collapsed'));
}

function updateCard() {
  const u = S.update || {};
  if (u.status === 'ready') return `<div class="upd"><b>Оновлення ${esc(u.version)} готове</b><button class="btn small" id="upd-go">Перезапустити й оновити</button></div>`;
  if (u.status === 'downloading') return `<div class="upd"><b>Завантажую оновлення ${esc(u.version)}</b><div class="bar"><i style="width:${u.progress || 0}%;background:var(--violet)"></i></div></div>`;
  return '';
}

// ---------- верхня панель ----------
function renderTop() {
  const titles = { home: 'Головна', ai: 'Чат із ШІ', projects: 'Проєкти', chat: 'Чат команди', prompts: 'Готові запити', subs: 'Витрати', team: 'Команда', settings: 'Налаштування', guide: 'Довідка' };
  $('#top').innerHTML = `<div class="top-title">${S.settings.email ? titles[S.state.current] || 'Orbita' : 'Orbita'}</div><span class="grow"></span>
    ${S.settings.email && S.state.current === 'ai' ? `<button class="tb-btn" id="b-help" title="Помічник: спитайте, як щось зробити">${I.help}Помічник</button>` : ''}`;
  if ($('#b-help')) $('#b-help').onclick = () => openAssistant(!ASK.open);
}

// ---------- онбординг ----------
function renderOnboarding() {
  const mode = S.onboarding;
  if (!mode) {
    $('#main').innerHTML = `
      <div class="onb"><div class="onb-card">
        <h1>Вітаємо в Orbita</h1>
        <p class="lead">Claude, GPT і Gemini, які перевіряють роботу одне одного, і чат команди — в одному вікні. Налаштування займе пару хвилин.</p>
        <div class="choice">
          <div class="box" data-mode="member">${I.chat}<div class="t">Я працівник</div><div class="muted">Адміністратор надіслав мені код запрошення.</div></div>
          <div class="box" data-mode="admin">${I.team}<div class="t">Я адміністратор</div><div class="muted">Створюю команду й додаю колег. Обирає одна людина в команді.</div></div>
        </div>
      </div></div>`;
    $$('[data-mode]').forEach(c => c.onclick = () => { S.onboarding = c.dataset.mode; render(); });
    return;
  }
  const admin = mode === 'admin';
  $('#main').innerHTML = `
    <div class="onb"><div class="onb-card">
      <button class="link" id="back">Назад</button>
      <h1 style="margin-top:16px">${admin ? 'Підключення адміністратора' : 'Підключення працівника'}</h1>
      <p class="lead">${admin ? 'Вкажіть свою робочу пошту. Google Таблицю й чат можна підключити зараз або пізніше в налаштуваннях.' : 'Введіть пошту, на яку вас додав адміністратор, і код із його повідомлення.'}</p>
      <div class="form" style="margin-top:24px">
        <label>Робоча пошта<input id="f-email" type="email" placeholder="you@company.com"></label>
        ${admin ? `<label>Ім’я<input id="f-name" placeholder="Як вас бачитиме команда"></label>
          <label>Адреса Google Таблиці (можна пізніше)<input id="f-url" placeholder="https://script.google.com/macros/s/…/exec"></label>`
          : `<label>Код запрошення<input id="f-invite" placeholder="Довгий код від адміністратора"></label>`}
        <div><button class="btn" id="go">${admin ? 'Прив’язати пошту' : 'Підключитися'}</button></div>
      </div>
    </div></div>`;
  $('#back').onclick = () => { S.onboarding = null; render(); };
  $('#go').onclick = (e) => act(e.currentTarget, async () => {
    S.settings = admin
      ? await hub.setupAdmin({ email: $('#f-email').value, name: $('#f-name').value, syncUrl: $('#f-url').value })
      : await hub.setupMember({ email: $('#f-email').value, invite: $('#f-invite').value });
    S.onboarding = null; toast('Готово. Ось короткий старт'); S.guideSection = 'start'; hub.open('guide'); render();
  });
}

// ---------- головна ----------
function renderHome() {
  const h = new Date().getHours();
  const hi = h < 6 ? 'Доброї ночі' : h < 12 ? 'Доброго ранку' : h < 18 ? 'Добрий день' : 'Добрий вечір';
  const date = new Date().toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });
  const ppl = people();
  const onlineN = ppl.filter(online).length;
  const ok = okProviders();
  const st = AI.status || {};
  const recent = AI.list.filter(c => !c.project).slice(0, 4);
  const feed = [
    ...msgsOf(S.chat.general).slice(-6).map(m => ({ ...m, ch: 'general', where: 'Загальний' })),
    ...Object.entries(S.chat.inbox).map(([e, v]) => ({ from: v.from === me() ? me() : e, name: nameOf(v.from === me() ? me() : e), text: v.preview, ts: v.last, ch: 'dm:' + e, where: 'Особисто: ' + nameOf(e) })),
  ].sort((a, b) => b.ts - a.ts).slice(0, 5);
  $('#main').innerHTML = `
    <div class="page home">
      <section class="hero">
        <div class="date">${esc(date[0].toUpperCase() + date.slice(1))}</div>
        <h1>${hi}, ${esc((S.settings.name || '').split(' ')[0] || 'колего')}</h1>
        <p class="lead">${ok.length ? `Готові до роботи: ${ok.map(p => PROV[p].name).join(', ')}. Дайте завдання одній нейромережі — інші перевірять.` : isAdmin() ? 'Почніть із ключів нейромереж: без них Claude, GPT і Gemini не відповідатимуть.' : 'Адміністратор ще підключає нейромережі. Чат команди вже працює.'}
          ${chatReady() && onlineN ? ` Зараз онлайн: ${onlineN} з команди.` : ''}</p>
        <div class="actions">
          ${!ok.length && isAdmin() ? `<button class="btn" id="h-keys">Додати ключі нейромереж</button>` : `<button class="btn" id="h-ai">${I.spark}Нове завдання для ШІ</button>`}
          <button class="btn ghost" id="h-chat">${I.chat}Написати команді</button>
          ${isAdmin() && setupSteps().some(x => !x.done) ? `<button class="btn ghost" data-go="guide:setup">Повне налаштування: ${setupSteps().filter(x => x.done).length} з ${setupSteps().length}</button>` : ''}
          <button class="btn ghost" id="h-guide">${I.help}Як усе працює</button>
        </div>
      </section>

      <aside class="side-col">
        <div class="box">
          <h2>Команда зараз</h2>
          ${!chatReady() ? `<div class="empty">Чат команди ще не підключено.${isAdmin() ? ' <button class="link" id="h-setup">Підключити</button>' : ' Попросіть в адміністратора новий код запрошення.'}</div>`
            : ppl.length ? `<div class="people">${ppl.slice(0, 7).map(e => `
              <div class="person click" data-dm="${esc(e)}">${avatar(e)}<div><div class="nm">${esc(nameOf(e))}</div>
                <div class="sub">${online(e) ? 'онлайн' : (S.chat.presence[e] && S.chat.presence[e].at ? 'був(ла) ' + ago(S.chat.presence[e].at) : 'ще не заходив(ла)')}</div></div></div>`).join('')}</div>`
            : `<div class="empty">Тут з’являться колеги, щойно вони підключаться.</div>`}
        </div>
        <div class="box stack">
          <h2 style="margin:0">Мої витрати</h2>
          ${st.loaded ? `<div><div class="stat-big">${esc(money(st.spent))}</div><div class="muted" style="margin-top:6px">сьогодні${st.daily ? `, ліміт $${st.daily} на день` : ''}</div></div>
            ${st.daily ? `<div class="bar"><i style="width:${Math.min(100, st.spent / st.daily * 100)}%;background:${st.spent >= st.daily ? 'var(--coral)' : 'var(--mint)'}"></i></div>` : ''}`
            : `<div class="muted">З’являться після підключення нейромереж.</div>`}
          <div><button class="btn ghost small" id="h-subs">Докладніше</button></div>
        </div>
        ${phoneDone() ? '' : `<div class="box stack phone-nudge">
          <h2 style="margin:0">Orbita на телефоні</h2>
          <div class="muted">Чат команди й готові запити — на телефоні. Наведіть камеру на QR-код у налаштуваннях.</div>
          <div class="row" style="flex-wrap:wrap"><button class="btn small" id="h-phone">Підключити телефон</button><button class="btn ghost small" id="h-phone-ok">Уже зроблено</button></div>
        </div>`}
      </aside>

      <div class="box task-box">
        <h2>Що потрібно зробити?</h2>
        <div id="h-tasks"></div>
      </div>

      <div class="below">
        <div class="box">
          <h2>Останні розмови з ШІ</h2>
          ${recent.length ? `<div class="feed">${recent.map(c => `
            <div class="feed-item" data-conv="${esc(c.id)}"><span class="pdot big" style="background:${(PROV[c.author] || PROV.claude).color}"></span><div style="min-width:0">
              <div class="hd"><b>${esc(c.title)}</b><span>${esc(dayLabel(c.updated))}, ${esc(hm(c.updated))}</span></div></div></div>`).join('')}</div>`
            : `<div class="empty">Тут з’являться ваші розмови з ШІ.</div>`}
        </div>
        <div class="box">
          <h2>Останнє в чаті команди</h2>
          ${feed.length ? `<div class="feed">${feed.map(m => `
            <div class="feed-item" data-goto="${esc(m.ch)}">${avatar(m.from, 's', false)}<div style="min-width:0">
              <div class="hd"><b>${esc(nameOf(m.from))}</b><span>${esc(m.where)}, ${esc(hm(m.ts))}</span></div>
              <div class="txt">${esc(m.text || (m.file && 'Файл') || '')}</div></div></div>`).join('')}</div>`
            : `<div class="empty">Поки тихо. Напишіть першим — питання чи ідею.</div>`}
        </div>
      </div>
    </div>`;
  if ($('#h-ai')) $('#h-ai').onclick = () => newConv();
  if ($('#h-keys')) $('#h-keys').onclick = () => { S.goKeys = true; hub.open('settings'); };
  $('#h-chat').onclick = () => { S.target = 'general'; hub.open('chat'); };
  $('#h-subs').onclick = () => hub.open('subs');
  $('#h-guide').onclick = () => openGuide('start');
  if ($('#h-phone')) $('#h-phone').onclick = () => { S.goPhone = true; hub.open('settings'); };
  if ($('#h-phone-ok')) $('#h-phone-ok').onclick = () => { try { localStorage.setItem('orbita-phone-done', '1'); } catch {} renderHome(); };
  renderTaskPicker($('#h-tasks'));
  bindActions($('.hero'));
  if ($('#h-setup')) $('#h-setup').onclick = () => hub.open('settings');
  $$('[data-dm]').forEach(p => p.onclick = () => { S.target = 'dm:' + p.dataset.dm; hub.open('chat'); });
  $$('[data-goto]').forEach(p => p.onclick = () => { S.target = p.dataset.goto; hub.open('chat'); });
  $$('[data-conv]').forEach(p => p.onclick = () => openConv(p.dataset.conv));
}

// ---------- чат ----------
function renderChat() {
  if (!chatReady()) {
    $('#main').innerHTML = `<div class="page"><h1>Чат команди</h1>
      <p class="lead">Месенджер для своїх: загальний канал, особисті повідомлення, файли й посилання на спільні чати з ШІ.</p>
      <div class="box" style="margin-top:24px;max-width:640px">${isAdmin()
        ? `<p>Щоб увімкнути чат, підключіть базу Firebase в налаштуваннях. Після цього надішліть команді оновлений код запрошення.</p><div style="margin-top:16px"><button class="btn" id="c-set">Відкрити налаштування</button></div>`
        : `<p>Чат ще не підключено. Попросіть адміністратора надіслати новий код запрошення й вставте його в налаштуваннях.</p><div style="margin-top:16px"><button class="btn" id="c-set">Відкрити налаштування</button></div>`}</div></div>`;
    $('#c-set').onclick = () => hub.open('settings');
    return;
  }
  if (!$('#main .chat')) {
    $('#main').innerHTML = `
      <div class="chat">
        <div class="chat-list" id="c-list"></div>
        <div class="thread">
          <div class="thread-head" id="c-head"></div>
          <div id="c-pins"></div>
          <div class="msgs" id="c-msgs"></div>
          <div id="c-pending"></div>
          <div id="c-reply"></div>
          <div id="c-suggest"></div>
          <div class="composer">
            <input type="file" id="c-file" hidden>
            <button class="btn ghost" id="c-attach" title="Надіслати файл або скриншот">${I.clip}</button>
            <textarea id="c-input" rows="1" placeholder="Напишіть повідомлення. @ — згадати колегу"></textarea>
            <button class="btn ghost" id="c-share" title="Надіслати сюди відповідь із вашої розмови з ШІ">${I.spark}</button>
            <button class="btn" id="c-send" title="Надіслати (Enter)">${I.send}</button>
          </div>
        </div>
      </div>`;
    const ta = $('#c-input');
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; renderSuggest(); });
    ta.addEventListener('keydown', (e) => {
      const sug = $$('#c-suggest button');
      if (sug.length && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
        e.preventDefault();
        let i = sug.findIndex(b => b.classList.contains('sel'));
        if (e.key === 'ArrowDown') i = (i + 1) % sug.length;
        else if (e.key === 'ArrowUp') i = (i - 1 + sug.length) % sug.length;
        else if (e.key === 'Escape') { $('#c-suggest').innerHTML = ''; return; }
        else { (sug[i] || sug[0]).click(); return; }
        sug.forEach((b, j) => b.classList.toggle('sel', j === i));
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendMsg(); }
      if (e.key === 'Escape' && S.reply) { S.reply = null; renderReply(); }
    });
    ta.addEventListener('paste', (e) => {
      const f = [...(e.clipboardData && e.clipboardData.files || [])][0];
      if (f) { e.preventDefault(); uploadAndSend(f); }
    });
    $('#c-send').onclick = sendMsg;
    $('#c-attach').onclick = () => $('#c-file').click();
    $('#c-file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) uploadAndSend(f); };
    $('#c-share').onclick = (e) => {
      const list = AI.list.filter(c => !c.project).slice(0, 12);
      if (!list.length) return toast('У вас ще немає розмов із ШІ', true);
      popMenu(e.currentTarget, list.map(c => [c.title, () => hub.aiShare({ convId: c.id, to: toWho() }).then(() => toast('Надіслано'))]));
    };
  }
  if (S.target.startsWith('dm:')) hub.chatOpenDm(S.target.slice(3)).then(m => { S.chat.dms[S.target.slice(3)] = m; renderThread(); });
  renderChatList(); renderThread(); renderPending(); renderReply();
  $('#c-input').focus();
}
const toWho = () => S.target === 'general' ? null : S.target.slice(3);
function mentionsIn(text) {
  const out = new Set();
  if (/@(всі|все|all|усі)\b/i.test(text)) out.add('all');
  for (const e of [me(), ...people()]) {
    const n = nameOf(e);
    if (text.includes('@' + n) || text.toLowerCase().includes('@' + e.split('@')[0].toLowerCase())) out.add(e);
  }
  out.delete(me());
  return [...out];
}
async function sendMsg() {
  const ta = $('#c-input'); const text = ta.value.trim(); if (!text) return;
  const reply = S.reply;
  ta.value = ''; ta.style.height = 'auto'; S.reply = null; renderReply(); $('#c-suggest').innerHTML = '';
  try { await hub.chatSend({ to: toWho(), text, replyTo: reply, mentions: mentionsIn(text) }); }
  catch (e) { ta.value = text; S.reply = reply; renderReply(); toast(e.message, true); }
}
async function uploadAndSend(file) {
  if (file.size > 15 * 1024 * 1024) return toast('Файл завеликий: максимум 15 МБ', true);
  const btn = $('#c-attach');
  await act(btn, async () => {
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });
    const name = file.name && file.name !== 'image.png' ? file.name : `Скриншот ${new Date().toLocaleString('uk-UA').replace(/[/:]/g, '-')}.png`;
    const f = await hub.uploadFile({ name, mime: file.type || 'application/octet-stream', data });
    const text = $('#c-input').value.trim(); $('#c-input').value = '';
    await hub.chatSend({ to: toWho(), text, file: f, mentions: mentionsIn(text) });
    toast('Файл надіслано');
  });
}
function renderSuggest() {
  const el = $('#c-suggest'); const ta = $('#c-input'); if (!el || !ta) return;
  const before = ta.value.slice(0, ta.selectionStart);
  const m = before.match(/@([^\s@]{0,20})$/);
  if (!m) { el.innerHTML = ''; return; }
  const q = m[1].toLowerCase();
  const opts = [['all', 'всі', 'Згадати всю команду'], ...people().map(e => [e, nameOf(e), e])]
    .filter(([e, n]) => !q || n.toLowerCase().includes(q) || e.toLowerCase().startsWith(q)).slice(0, 6);
  if (!opts.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="suggest">${opts.map(([e, n, sub], i) => `<button data-n="${esc(n)}" class="${i === 0 ? 'sel' : ''}">${e === 'all' ? '<div class="hash" style="width:28px;height:28px;font-size:12px">@</div>' : avatar(e, 's')}<span>${esc(n)}</span><span class="dim" style="margin-left:auto;font-size:12px">${esc(sub)}</span></button>`).join('')}</div>`;
  $$('button', el).forEach(b => b.onmousedown = (e) => {
    e.preventDefault();
    const start = ta.selectionStart - m[0].length;
    ta.value = ta.value.slice(0, start) + '@' + b.dataset.n + ' ' + ta.value.slice(ta.selectionStart);
    el.innerHTML = ''; ta.focus();
  });
}
function renderReply() {
  const el = $('#c-reply'); if (!el) return;
  const r = S.reply;
  el.innerHTML = r ? `<div class="bar-strip"><span>Відповідь</span><div class="t"><b>${esc(r.name)}</b>: ${esc(r.text)}</div><button class="btn ghost small" id="r-x">Скасувати</button></div>` : '';
  if (r) $('#r-x').onclick = () => { S.reply = null; renderReply(); };
}
function renderPending() { const el = $('#c-pending'); if (el) el.innerHTML = ''; }
function renderChatList() {
  const el = $('#c-list'); if (!el) return;
  const ug = unreadGeneral();
  const ppl = people();
  const last = msgsOf(S.chat.general).slice(-1)[0];
  el.innerHTML = `
    <button class="ch ${S.target === 'general' ? 'active' : ''}" data-t="general"><div class="hash">#</div>
      <div class="meta"><div class="nm">Загальний</div><div class="pv">${last ? esc(nameOf(last.from) + ': ' + (last.text || (last.file ? 'файл' : 'чат із ШІ'))) : 'Канал усієї команди'}</div></div>${ug ? `<span class="pill">${ug}</span>` : ''}</button>
    <div class="grp">Особисті повідомлення</div>
    ${ppl.length ? ppl.map(e => {
      const ib = S.chat.inbox[e];
      return `<button class="ch ${S.target === 'dm:' + e ? 'active' : ''}" data-t="dm:${esc(e)}">${avatar(e)}
        <div class="meta"><div class="nm">${esc(nameOf(e))}</div><div class="pv">${ib ? esc((ib.from === me() ? 'Ви: ' : '') + (ib.preview || '')) : online(e) ? 'онлайн' : esc(e)}</div></div>${unreadDm(e) ? '<span class="pill">1</span>' : ''}</button>`;
    }).join('') : `<div class="empty" style="margin:6px 4px">Колеги з’являться тут, коли адміністратор додасть їх у команду.</div>`}
    <div class="chat-status" style="padding:14px 10px">${S.chat.status === 'online' ? '' : S.chat.status === 'connecting' ? 'Підключаюся до чату…' : S.chat.status === 'reconnecting' ? 'Немає з’єднання, перепідключаюся…' : esc(S.chat.message || '')}</div>`;
  $$('[data-t]', el).forEach(b => b.onclick = () => { S.target = b.dataset.t; S.search = ''; S.reply = null; renderChat(); });
}
function threadMsgs() {
  const isG = S.target === 'general';
  return isG ? msgsOf(S.chat.general) : msgsOf(S.chat.dms[S.target.slice(3)]);
}
function renderThread() {
  const head = $('#c-head'), box = $('#c-msgs'); if (!head || !box) return;
  const isG = S.target === 'general';
  const other = isG ? null : S.target.slice(3);
  const all = threadMsgs();
  const pinsN = isG ? Object.keys(S.chat.pins || {}).filter(id => S.chat.general[id]).length : 0;
  if (!head.dataset.t || head.dataset.t !== S.target) {
    head.dataset.t = S.target;
    head.innerHTML = `<div id="c-head-info" class="row"></div><input class="search" id="c-search" placeholder="Пошук у розмові">`;
    $('#c-search').addEventListener('input', (e) => { S.search = e.target.value; renderThread(); });
  }
  $('#c-head-info').innerHTML = isG
    ? `<div class="hash">#</div><div><div class="nm">Загальний</div><div class="dim" style="font-size:12.5px">Уся команда${people().filter(online).length ? ', онлайн: ' + people().filter(online).length : ''}${pinsN ? `, закріплено: ${pinsN}` : ''}</div></div>`
    : `${avatar(other, 'l')}<div><div class="nm">${esc(nameOf(other))}</div><div class="dim" style="font-size:12.5px">${online(other) ? 'онлайн' : esc(other)}</div></div>`;
  // закріплені
  const pinsEl = $('#c-pins');
  const pinned = isG ? Object.entries(S.chat.pins || {}).filter(([id]) => S.chat.general[id]).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0)).slice(0, 3) : [];
  pinsEl.innerHTML = pinned.length ? `<div class="pins">${pinned.map(([id]) => { const m = S.chat.general[id];
    return `<div class="pin-row" data-jump="${esc(id)}">📌 <b>${esc(nameOf(m.from))}</b><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.text || (m.file && m.file.name) || (m.link && m.link.title) || '')}</span></div>`; }).join('')}</div>` : '';
  $$('[data-jump]', pinsEl).forEach(r => r.onclick = () => jumpTo(r.dataset.jump));

  const q = S.search.trim().toLowerCase();
  const list = q ? all.filter(m => (m.text || '').toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q) || (m.file && m.file.name.toLowerCase().includes(q))) : all;
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  let html = '', lastDay = '', prev = null;
  for (const m of list) {
    const d = dayLabel(m.ts);
    if (d !== lastDay) { html += `<div class="day">${esc(d)}</div>`; lastDay = d; prev = null; }
    const cont = !q && prev && prev.from === m.from && m.ts - prev.ts < 5 * 60 * 1000 && !m.replyTo;
    const mine = m.from === me();
    const tagged = Array.isArray(m.mentions) && (m.mentions.includes(me()) || m.mentions.includes('all')) && !mine;
    const reacts = Object.entries(m.reactions || {}).map(([em, who]) => [decodeURIComponent(em), Object.keys(who || {}).filter(k => who[k])]).filter(([, w]) => w.length);
    const myKey = me().replace(/\./g, ',').replace(/@/g, '_at_');
    const isPinned = isG && S.chat.pins && S.chat.pins[m.id];
    html += `<div class="msg ${mine ? 'mine' : ''} ${cont ? 'cont' : ''} ${tagged ? 'tagged' : ''}" id="m-${esc(m.id)}" data-id="${esc(m.id)}">${avatar(m.from, 's', false)}
      <div class="tools">${EMOJI.slice(0, 4).map(e => `<button data-react="${e}" title="Реакція">${e}</button>`).join('')}<button data-act="reply" title="Відповісти">↩</button>${isG ? `<button data-act="pin" title="${isPinned ? 'Відкріпити' : 'Закріпити'}">${isPinned ? '📍' : '📌'}</button>` : ''}<button data-act="copy" title="Копіювати текст">⧉</button></div>
      <div class="bubble">${cont ? '' : `<div class="who">${esc(m.name || nameOf(m.from))}${isPinned ? ' 📌' : ''}</div>`}
        ${m.replyTo ? `<div class="quote" data-jump="${esc(m.replyTo.id)}"><b>${esc(m.replyTo.name)}</b>: ${esc(m.replyTo.text)}</div>` : ''}
        ${m.text ? `<div class="tx">${richText(m.text, q)}</div>` : ''}
        ${m.file ? fileBlock(m.file) : ''}
        ${m.link && m.link.url ? `<div class="zcard">${I.ext}
          <div class="t"><b>${esc(m.link.title || 'Посилання')}</b><span>Відкриється в браузері</span></div>
          <button class="btn small" data-z="${esc(m.link.url)}">Відкрити</button></div>` : ''}
        ${reacts.length ? `<div class="reacts">${reacts.map(([em, w]) => `<button class="react ${w.includes(myKey) ? 'mine' : ''}" data-react="${esc(em)}" title="${esc(w.map(k => nameOf(k.replace(/_at_/g, '@').replace(/,/g, '.'))).join(', '))}">${em} ${w.length}</button>`).join('')}</div>` : ''}
        <div class="tm">${esc(hm(m.ts))}</div></div></div>`;
    prev = m;
  }
  box.innerHTML = html || (q ? `<div class="empty" style="margin:auto">Нічого не знайдено за «${esc(S.search)}»</div>`
    : `<div class="empty" style="margin:auto;max-width:420px">${isG ? 'Тут спілкується вся команда. Напишіть питання або привітайтеся.' : `Напишіть ${esc(nameOf(other))} перше повідомлення.`}</div>`);
  if (atBottom || !box.dataset.t || box.dataset.t !== S.target) box.scrollTop = box.scrollHeight;
  box.dataset.t = S.target;
  $$('[data-z]', box).forEach(b => b.onclick = () => hub.openLink(b.dataset.z));
  $$('a[data-href]', box).forEach(a => a.onclick = (e) => { e.preventDefault(); hub.openLink(a.dataset.href); });
  $$('[data-open]', box).forEach(a => a.onclick = (e) => { e.preventDefault(); hub.openLink(a.dataset.open); });
  $$('[data-jump]', box).forEach(a => a.onclick = () => jumpTo(a.dataset.jump));
  $$('[data-react]', box).forEach(b => b.onclick = () => { const id = b.closest('.msg').dataset.id; hub.chatReact({ channel: S.target, id, emoji: b.dataset.react }).catch(e => toast(e.message, true)); });
  $$('[data-act]', box).forEach(b => b.onclick = () => {
    const id = b.closest('.msg').dataset.id; const m = all.find(x => x.id === id); if (!m) return;
    if (b.dataset.act === 'reply') { S.reply = { id, name: m.name || nameOf(m.from), text: (m.text || (m.file && m.file.name) || (m.link && m.link.title) || '').slice(0, 160) }; renderReply(); $('#c-input').focus(); }
    if (b.dataset.act === 'pin') hub.chatPin({ id, on: !(S.chat.pins && S.chat.pins[id]) }).catch(e => toast(e.message, true));
    if (b.dataset.act === 'copy') { navigator.clipboard.writeText(m.text || (m.link && m.link.url) || (m.file && m.file.url) || ''); toast('Скопійовано'); }
  });
  // позначити прочитаним
  const lastTs = isG ? (all.slice(-1)[0] || {}).ts : (S.chat.inbox[other] || {}).last;
  if (lastTs && document.hasFocus() && (S.chat.reads[S.target] || 0) < lastTs) hub.chatRead({ channel: S.target, ts: lastTs }).then(r => { S.chat.reads = r; renderSide(); renderChatList(); });
}
function jumpTo(id) {
  const el = $('#m-' + CSS.escape(id));
  if (!el) { if (S.search) { S.search = ''; $('#c-search').value = ''; renderThread(); return jumpTo(id); } return toast('Повідомлення вже не в історії', true); }
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
}
function fileBlock(f) {
  const size = f.size ? (f.size > 1048576 ? (f.size / 1048576).toFixed(1) + ' МБ' : Math.max(1, Math.round(f.size / 1024)) + ' КБ') : '';
  if (/^image\//.test(f.mime || '')) return `<img class="img-msg" src="https://drive.google.com/thumbnail?id=${encodeURIComponent(f.id)}&sz=w1000" alt="${esc(f.name)}" data-open="${esc(f.url)}" title="Відкрити в повному розмірі">`;
  return `<div class="filecard">${I.clip}<div class="t"><b>${esc(f.name)}</b><span>${esc(size)}</span></div><button class="btn small" data-open="${esc(f.url)}">Відкрити</button></div>`;
}
function richText(t, q) {
  let h = esc(t).replace(/https:\/\/[^\s<]+/g, u => `<a href="#" data-href="${u}" class="link">${u}</a>`);
  h = h.replace(/(^|\s)@([^\s@<,.!?;:]+(?: [А-ЯІЇЄҐA-Z][^\s@<,.!?;:]*)?)/g, (m0, sp, n) => `${sp}<span class="mention">@${n}</span>`);
  if (q) h = h.replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![^<]*>)', 'gi'), '<mark>$1</mark>');
  return h;
}

// ---------- промпти ----------
function renderPrompts() {
  if (!chatReady()) {
    $('#main').innerHTML = `<div class="page"><h1>Готові запити</h1><p class="lead">Шаблони вдалих запитів до ШІ, спільні для всієї команди. Запрацюють, щойно підключиться чат команди.</p>
      <div style="margin-top:20px"><button class="btn" id="pp-set">Відкрити налаштування</button></div></div>`;
    $('#pp-set').onclick = () => hub.open('settings'); return;
  }
  const q = S.promptQuery.trim().toLowerCase();
  const list = Object.entries(S.chat.prompts || {}).map(([id, p]) => ({ id, ...p }))
    .filter(p => !q || [p.title, p.text, p.tags].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (b.uses || 0) - (a.uses || 0) || (b.ts || 0) - (a.ts || 0));
  const ed = S.editing;
  $('#main').innerHTML = `
    <div class="page">
      <h1>Готові запити</h1>
      <p class="lead">Запит до ШІ добре спрацював? Збережіть його тут — і будь-хто з команди скористається ним одним кліком. Найпопулярніші вгорі.</p>
      ${ed ? `<div class="box editor" style="margin-top:22px">
          <h2 style="margin:0">${ed.id ? 'Змінити запит' : 'Новий запит'}</h2>
          <input id="e-title" placeholder="Назва, наприклад «Аналіз конкурентів»" value="${esc(ed.title || '')}">
          <textarea id="e-text" placeholder="Текст запиту. Те, що щоразу змінюється, беріть у квадратні дужки: [назва компанії]">${esc(ed.text || '')}</textarea>
          <input id="e-tags" placeholder="Теги через кому: маркетинг, листи" value="${esc(ed.tags || '')}">
          <div class="row"><button class="btn" id="e-save">Зберегти</button><button class="btn ghost" id="e-cancel">Скасувати</button></div>
        </div>` : ''}
      <div class="prompts-top"><input id="pp-q" placeholder="Пошук запитів" value="${esc(S.promptQuery)}">${ed ? '' : `<button class="btn" id="pp-new">${I.plus}Новий запит</button>`}</div>
      ${list.length ? `<div class="prompt-grid">${list.map(p => `
        <div class="box prompt">
          <h2 style="margin:0">${esc(p.title)}</h2>
          <div class="tx">${esc(p.text)}</div>
          ${p.tags ? `<div class="tags">${p.tags.split(',').map(t => t.trim()).filter(Boolean).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
          <div class="meta">${esc(p.name || nameOf(p.author))}${p.uses ? `, використано ${p.uses} раз` : ''}</div>
          <div class="row">
            <button class="btn small" data-use="${esc(p.id)}">Використати</button>
            <button class="btn ghost small" data-copy="${esc(p.id)}">Копіювати</button>
            ${p.author === me() || isAdmin() ? `<button class="btn ghost small" data-edit="${esc(p.id)}">Змінити</button><button class="btn danger small" data-del="${esc(p.id)}">Видалити</button>` : ''}
          </div>
        </div>`).join('')}</div>`
      : `<div class="empty" style="margin-top:20px">${q ? 'Нічого не знайдено' : 'Поки порожньо. Додайте перший запит — наприклад, ваш найкращий запит для листів клієнтам.'}</div>`}
    </div>`;
  const qi = $('#pp-q');
  qi.oninput = () => { S.promptQuery = qi.value; const pos = qi.selectionStart; renderPrompts(); const n = $('#pp-q'); n.focus(); n.setSelectionRange(pos, pos); };
  if ($('#pp-new')) $('#pp-new').onclick = () => { S.editing = {}; renderPrompts(); $('#e-title').focus(); };
  if (ed) {
    $('#e-cancel').onclick = () => { S.editing = null; renderPrompts(); };
    $('#e-save').onclick = (e) => act(e.currentTarget, async () => {
      await hub.promptSave({ id: ed.id, title: $('#e-title').value, text: $('#e-text').value, tags: $('#e-tags').value });
      S.editing = null; toast('Запит збережено'); renderPrompts();
    });
  }
  const byId = (id) => ({ id, ...S.chat.prompts[id] });
  $$('[data-use]').forEach(b => b.onclick = () => act(b, async () => {
    await hub.promptUse({ id: b.dataset.use, text: byId(b.dataset.use).text });
    toast('Запит у полі чату з ШІ. Замініть [дужки] і натисніть Enter');
  }));
  $$('[data-copy]').forEach(b => b.onclick = () => { navigator.clipboard.writeText(byId(b.dataset.copy).text); toast('Скопійовано'); });
  $$('[data-edit]').forEach(b => b.onclick = () => { S.editing = byId(b.dataset.edit); renderPrompts(); });
  $$('[data-del]').forEach(b => b.onclick = () => { if (confirm('Видалити цей запит для всієї команди?')) act(b, async () => { await hub.promptDelete(b.dataset.del); toast('Запит видалено'); }); });
}

// ---------- витрати ----------
// приблизна вартість: звичайна відповідь ≈ 4 тис. токенів запиту + 1 тис. відповіді; перевірка ≈ 35 тис. разом
function priceOf(tier, p, inT, outT) { const pr = AI.status && AI.status.tiers[tier] && AI.status.tiers[tier].price[p]; return pr ? (inT * pr[0] + outT * pr[1]) / 1e6 : null; }
function renderSubs() {
  const st = AI.status || {}, admin = isAdmin();
  const mine = monthOf(me());
  const adminP = ((S.team.team || []).find(m => m.role === 'admin') || {}).email;
  const tiers = ['econ', 'std', 'max'];
  const avg = (t, a, b) => { const v = PORDER.map(p => priceOf(t, p, a, b)).filter(x => x != null); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  $('#main').innerHTML = `
    <div class="page">
      <h1>Витрати</h1>
      <p class="lead">Нейромережі оплачуються за фактом: кожна відповідь коштує частки цента. ${admin ? 'Рахунки — на компанію, ви бачите витрати всієї команди.' : 'Платить компанія, вам нічого платити не треба — лише тримайтеся денного ліміту.'}</p>
      <div class="grid2">
        <div class="box stack">
          <h2 style="margin:0">Сьогодні</h2>
          ${st.loaded ? `<div><div class="stat-big">${esc(money(st.spent))}</div><div class="muted" style="margin-top:6px">${st.daily ? `з денного ліміту $${st.daily}` : 'денного ліміту немає'}</div></div>
            ${st.daily ? `<div class="bar"><i style="width:${Math.min(100, st.spent / st.daily * 100)}%;background:${st.spent >= st.daily ? 'var(--coral)' : 'var(--mint)'}"></i></div>
            <div class="dim" style="font-size:13px">Коли ліміт вичерпано, до кінця дня працює рівень «Економ». Ліміт оновлюється опівночі за Гринвічем (о 02:00 за Києвом).</div>` : ''}`
            : `<div class="muted">${esc(st.error || 'Нейромережі ще не підключено')}</div>`}
          <div class="kv"><span>Цього місяця</span><span>${esc(money(mine.usd))}, запитів: ${mine.n}</span></div>
          ${!admin && adminP && chatReady() ? '<div><button class="btn ghost small" id="s-ask">Написати адміністратору</button></div>' : ''}
        </div>
        <div class="box stack">
          <h2 style="margin:0">Скільки коштує</h2>
          <table class="mtable"><thead><tr><th>Рівень</th><th>Відповідь</th><th>З перевіркою</th></tr></thead><tbody>
            ${tiers.map(t => `<tr><td><b>${TIER_LABEL[t]}</b><div class="dim" style="font-size:12.5px">${esc(TIER_HINT[t])}</div></td><td>${esc(money(avg(t, 4000, 1000)) || '—')}</td><td>${esc(money(avg(t, 24000, 6000)) || '—')}</td></tr>`).join('')}
          </tbody></table>
          <div class="dim" style="font-size:12.5px">Орієнтовно, для відповіді на сторінку тексту. Великі файли й довгі розмови коштують більше: нейромережа щоразу перечитує всю розмову. Нова тема — нова розмова.</div>
        </div>
      </div>
      ${admin ? adminUsage() : ''}
    </div>`;
  if ($('#s-ask')) $('#s-ask').onclick = () => { S.target = 'dm:' + adminP; hub.open('chat'); };
  if ($('#u-keys')) $('#u-keys').onclick = () => { S.goKeys = true; hub.open('settings'); };
  if ($('#u-ref')) $('#u-ref').onclick = (e) => act(e.currentTarget, async () => { S.team = await hub.refreshTeam(); renderSubs(); });
}
function adminUsage() {
  const u = S.team.usage;
  const month = u && u.month;
  const list = (S.team.team || []).map(m => ({ ...m, cur: monthOf(m.email), today: usageRows().filter(r => r.email === m.email && r.date === new Date().toISOString().slice(0, 10)).reduce((a, r) => a + r.usd, 0) }))
    .sort((a, b) => b.cur.usd - a.cur.usd);
  const total = monthOf(null);
  const prevM = month ? (Number(month.slice(5)) === 1 ? `${Number(month.slice(0, 4)) - 1}-12` : `${month.slice(0, 4)}-${String(Number(month.slice(5)) - 1).padStart(2, '0')}`) : null;
  const prev = prevM ? monthOf(null, prevM) : null;
  return `<div class="box stack" style="margin-top:20px">
    <div class="row"><h2 style="margin:0">Команда цього місяця</h2><span class="grow"></span><button class="btn ghost small" id="u-ref">Оновити</button><button class="btn ghost small" id="u-keys">Ключі й ліміт</button></div>
    ${!S.settings.synced ? '<div class="muted">Підключіть Google Таблицю в налаштуваннях — витрати команди збираються в ній.</div>'
      : !u ? '<div class="muted">Оновіть код Google Таблиці до нової версії — тоді тут з’являться витрати (див. «Довідка» → «Для адміністратора»).</div>' : `
    <div class="kv"><span>Разом за місяць</span><span><b>${esc(money(total.usd))}</b>, запитів: ${total.n}${prev && prev.usd ? `. Минулого місяця: ${esc(money(prev.usd))}` : ''}</span></div>
    <table><thead><tr><th>Працівник</th><th>Сьогодні</th><th>За місяць</th><th>Запитів</th></tr></thead><tbody>
      ${list.map(m => `<tr><td><div class="row">${avatar(m.email)}<div><div style="font-weight:700">${esc(m.name || m.email)}</div><div class="dim" style="font-size:12.5px">${esc(m.email)}</div></div></div></td>
        <td>${esc(money(m.today))}</td><td><b>${esc(money(m.cur.usd))}</b></td><td>${m.cur.n}</td></tr>`).join('')}
    </tbody></table>
    <div class="dim" style="font-size:12.5px">Точні суми з рахунками — у кабінетах Anthropic, OpenAI і Google: Orbita рахує за опублікованими цінами, тож можлива різниця в кілька відсотків.</div>`}
  </div>`;
}

// ---------- команда ----------
function renderTeam() {
  const t = S.team;
  const list = (t.team || []).slice().sort((a, b) => (b.role === 'admin') - (a.role === 'admin'));
  $('#main').innerHTML = `
    <div class="page">
      <h1>Команда</h1>
      <p class="lead">Хто в команді, коли востаннє запускав Orbita і скільки витратив на нейромережі цього місяця.</p>
      ${!S.settings.synced ? `<div class="box" style="margin-top:24px;max-width:640px"><p>Щоб додавати працівників, підключіть Google Таблицю в налаштуваннях.</p><div style="margin-top:16px"><button class="btn" id="to-settings">Відкрити налаштування</button></div></div>` : `
      <div class="box" style="margin-top:24px">
        <h2>Додати працівника</h2>
        <div class="addrow"><input id="m-email" type="email" placeholder="Робоча пошта"><input id="m-name" placeholder="Ім’я"><button class="btn" id="m-add">${I.plus}Додати</button></div>
        <p class="dim" style="margin-top:12px;font-size:13px">Далі надішліть колезі запрошення: <button class="link" data-go="settings">Налаштування → Скопіювати запрошення</button>. Нейромережі в нього запрацюють одразу — окремих акаунтів не треба.</p>
      </div>
      <div class="box" style="margin-top:20px;padding:10px 8px">
        ${t.error ? `<p class="bad-t" style="padding:10px 14px">${esc(t.error)}</p>` : ''}
        ${list.length ? `<table><thead><tr><th>Працівник</th><th>Orbita</th><th>Витрати за місяць</th><th>Зараз</th><th></th></tr></thead><tbody>
          ${list.map(m => { const seen = lastSeen(m.email); const cur = monthOf(m.email); return `<tr>
            <td><div class="row">${avatar(m.email)}<div><div style="font-weight:700">${esc(m.name || m.email)}${m.role === 'admin' ? ' <span class="chip">адмін</span>' : ''}</div><div class="dim" style="font-size:12.5px">${esc(m.email)}</div></div></div></td>
            <td>${seen ? `<span class="chip ${Date.now() - new Date(seen) < 864e5 ? 'mint' : ''}">${esc(ago(seen))}</span>` : '<span class="chip amber">Ще не запускав(ла)</span>'}</td>
            <td>${esc(money(cur.usd))}<span class="dim">, запитів: ${cur.n}</span></td>
            <td>${online(m.email) || m.email === me() ? '<span class="chip mint">онлайн</span>' : '<span class="dim">офлайн</span>'}</td>
            <td style="text-align:right">${m.role === 'admin' ? '' : `<button class="btn danger small" data-rm="${esc(m.email)}">Видалити</button>`}</td></tr>`; }).join('')}
          </tbody></table>` : '<div class="empty">Поки нікого немає</div>'}
      </div>`}
    </div>`;
  if (!S.settings.synced) { $('#to-settings').onclick = () => hub.open('settings'); return; }
  bindActions($('#main'));
  $('#m-add').onclick = (e) => act(e.currentTarget, async () => {
    const email = $('#m-email').value.trim(); if (!email) throw new Error('Вкажіть пошту');
    S.team = await hub.addMember({ email, name: $('#m-name').value }); toast('Працівника додано'); renderTeam();
  });
  $$('[data-rm]').forEach(b => b.onclick = () => { if (confirm(`Видалити ${b.dataset.rm} з команди Orbita?`)) act(b, async () => { S.team = await hub.removeMember(b.dataset.rm); renderTeam(); }); });
}

// ---------- налаштування ----------
function agentStateText() {
  const a = S.agent || {};
  if (!a.on) return '<span class="dim">Вимкнено на цьому комп’ютері</span>';
  const st = { idle: 'Чекає на завдання', work: 'Працює', limit: 'Денний ліміт вичерпано', off: 'Вимкнено' }[a.state] || a.state;
  return `<b>${esc(st)}</b>${a.task ? ` над «${esc(a.task.title)}» (${esc(a.task.project)})` : ''}${a.step ? `<div class="dim" style="font-size:12.5px">${esc(a.step)}</div>` : ''}<div class="dim" style="font-size:12.5px">Сьогодні витрачено $${(a.spent || 0).toFixed(2)}${a.daily ? ` з $${a.daily}` : ''}</div>`;
}
function agentSettings() {
  const a = S.agent || {};
  return `<div class="box form" style="max-width:none;grid-column:1/-1" id="agent">
    <h2 style="margin:0">${I.spark}ШІ-агент</h2>
    <div class="note">Увімкніть на окремому комп’ютері (наприклад, купленому для агента ноутбуці з Orbita). Агент сам бере ділянки проєктів, де «Хто» = «ШІ-агент», і виконує їх у власному вікні браузера та в папці ${esc(a.folder || '')}. Результат перевіряють GPT і Gemini, а потім людина. Оплат, надсилань, видалень і входу з паролями агент не робить — залишає це людині. Працює на Claude.</div>
    <label class="chk"><input type="checkbox" id="ag-on" ${a.on ? 'checked' : ''}> Цей комп’ютер працює як ШІ-агент</label>
    <div class="row" style="flex-wrap:wrap;gap:14px">
      <label class="mini-l">Рівень<select class="mini-sel" id="ag-tier">${['econ', 'std', 'max'].map(t => `<option value="${t}" ${(a.tier || 'std') === t ? 'selected' : ''}>${TIER_LABEL[t]}</option>`).join('')}</select></label>
      <label class="mini-l">Денний ліміт агента, $<input id="ag-daily" type="number" min="0" step="1" value="${esc(a.daily != null ? a.daily : 20)}" style="width:90px"></label>
      <label class="chk"><input type="checkbox" id="ag-rev" ${a.review !== false ? 'checked' : ''}> Перехресна перевірка результату</label>
      <label class="mini-l">Чекати відповіді людини, хв<input id="ag-wait" type="number" min="1" max="240" value="${esc(a.waitMin || 20)}" style="width:80px"></label>
    </div>
    <label class="chk"><input type="checkbox" id="ag-comp" ${a.computer ? 'checked' : ''}> Керувати програмами на цьому комп’ютері: мишка, клавіатура, знімки екрана (Telegram, Excel, Word, 1С та інші)</label>
    ${a.computer ? `<div class="note">Агент працюватиме на справжньому екрані — поки він працює, не користуйтеся цим комп’ютером. ${a.platform === 'darwin' ? 'На Mac дозвольте Orbita «Універсальний доступ» і «Запис екрана» в Системних параметрах → Приватність і безпека.' : ''} Сайти агент і далі відкриває у своєму браузері — так точніше й дешевше.</div>
      <div class="row"><button class="btn ghost small" id="ag-test">Перевірити керування</button></div>` : ''}
    <div class="pj-note" id="ag-state">${agentStateText()}</div>
    <div class="row" style="flex-wrap:wrap"><button class="btn ghost small" id="ag-br">Відкрити браузер агента</button><button class="btn ghost small" id="ag-fold">Робоча папка</button>${a.state === 'work' ? '<button class="btn danger small" id="ag-stop">Зупинити поточне завдання</button>' : ''}</div>
    <div class="pj-note">Агент питає людину (власника проєкту) в чаті команди, якщо не знає, як щось зробити, і просить дозволу перед тим, як щось надіслати, опублікувати чи видалити. Оплат, покупок і паролів не робить ніколи.</div>
    <div class="dim" style="font-size:12.5px">Потрібно, щоб агент працював у вашій CRM, пошті чи кабінеті? Відкрийте браузер агента й увійдіть туди самі — агент користуватиметься цим входом. Комп’ютер має бути увімкнений і не засинати.</div>
  </div>`;
}
function skillsList() {
  const list = Object.entries(S.skills || {}).map(([id, k]) => ({ id, ...k })).filter(k => k.text).sort((a, b) => (b.at || 0) - (a.at || 0));
  return list.length ? list.slice(0, 80).map(k => `<div class="skill"><b>${esc(k.app || 'Загальне')}</b><span>${esc(k.text)}</span><span class="dim">${k.by === 'agent' ? 'агент навчився сам' : esc(nameOf(k.by))}</span><button class="tb" data-skdel="${esc(k.id)}" title="Видалити навичку">×</button></div>`).join('')
    : '<div class="dim" style="font-size:13px">Поки порожньо. Агент додаватиме сюди те, чого навчився, а ви можете навчити його самі.</div>';
}
function bindSkills() {
  $$('[data-skdel]').forEach(b => b.onclick = () => { if (confirm('Видалити цю навичку агента?')) hub.skillDel(b.dataset.skdel).catch(e => toast(e.message, true)); });
}
function skillsBox() {
  return `<div class="box form" style="max-width:none;grid-column:1/-1">
    <h2 style="margin:0">Навички ШІ-агента</h2>
    <div class="note">Що агент знає про ваші програми й сайти. Він записує сюди сам, коли розібрався, як щось зробити, і коли ви відповідаєте на його питання. Спільно для всіх комп’ютерів-агентів команди.</div>
    <div class="addrow"><input id="sk-app" placeholder="Програма або сайт: Excel, 1С, Telegram…" style="max-width:240px"><input id="sk-text" placeholder="Як це робиться: наприклад, звіти — меню «Звіти» → «Продажі», період угорі праворуч"><button class="btn" id="sk-add">Навчити</button></div>
    <div class="skills" id="skills">${skillsList()}</div>
  </div>`;
}
function bindAgent() {
  bindSkills();
  if ($('#sk-add')) $('#sk-add').onclick = (e) => act(e.currentTarget, async () => { const t = $('#sk-text').value.trim(); if (!t) throw new Error('Опишіть, як це робиться'); await hub.skillAdd({ app: $('#sk-app').value.trim() || 'Загальне', text: t }); $('#sk-text').value = ''; toast('Агент запам’ятав'); });
  if (!$('#ag-on')) return;
  const set = (d) => hub.agentSet(d).then(st => { S.agent = st; renderSettings(); }).catch(e => toast(e.message, true));
  $('#ag-on').onchange = (e) => { if (e.target.checked && !confirm('Увімкнути режим ШІ-агента на цьому комп’ютері? Агент сам виконуватиме завдання з проєктів і витрачатиме до денного ліміту.')) { e.target.checked = false; return; } set({ on: e.target.checked }); };
  $('#ag-tier').onchange = (e) => set({ tier: e.target.value });
  $('#ag-daily').onchange = (e) => set({ daily: e.target.value });
  $('#ag-rev').onchange = (e) => set({ review: e.target.checked });
  $('#ag-wait').onchange = (e) => set({ waitMin: e.target.value });
  $('#ag-comp').onchange = (e) => { if (e.target.checked && !confirm('Дозволити агенту керувати мишкою й клавіатурою цього комп’ютера? Поки він працює, комп’ютером користуватися не можна.')) { e.target.checked = false; return; } set({ computer: e.target.checked }); };
  if ($('#ag-test')) $('#ag-test').onclick = (e) => act(e.currentTarget, async () => { const r = await hub.agentTest(); toast(`Працює: екран ${r.w}×${r.h}, мишка рухається`); });
  $('#ag-br').onclick = () => hub.agentBrowser();
  $('#ag-fold').onclick = () => hub.agentFolder();
  if ($('#ag-stop')) $('#ag-stop').onclick = () => hub.agentStop().then(() => toast('Агент зупиниться після поточного кроку'));
}

const KEY_HELP = {
  claude: ['Anthropic Console', 'https://platform.claude.com/settings/keys', 'sk-ant-…'],
  gpt: ['OpenAI Platform', 'https://platform.openai.com/api-keys', 'sk-…'],
  gemini: ['Google AI Studio', 'https://aistudio.google.com/apikey', 'AIza…'],
};
function keysBox() {
  const st = AI.status || { providers: {} };
  return `<div class="box form" style="max-width:none" id="keys">
    <h2 style="margin:0">Нейромережі</h2>
    <div class="note">Ключ — це «пропуск» компанії до нейромережі, рахунок за використання приходить на компанію. Створіть по ключу в кожному кабінеті й вставте сюди. Ключі зберігаються у вашій Google Таблиці, працівники їх не бачать і не вводять.</div>
    ${PORDER.map(p => { const s = st.providers[p] || {}; const [cab, url, ph] = KEY_HELP[p]; return `
      <div class="keyrow">
        <div class="kname"><span class="pdot" style="background:${PROV[p].color}"></span><b>${PROV[p].name}</b>
          ${s.hasKey ? (s.ok ? '<span class="chip mint">Працює</span>' : `<span class="chip coral" title="${esc(s.error || '')}">Помилка</span>`) : '<span class="chip">Немає ключа</span>'}</div>
        <input type="password" id="k-${p}" placeholder="${s.hasKey ? 'Ключ збережено. Вставте новий, щоб замінити' : ph}" autocomplete="off" spellcheck="false">
        <button class="link" data-cab="${esc(url)}">Отримати в ${esc(cab)}</button>
        ${s.hasKey && s.ok ? `<div class="dim kmodels">${['econ', 'std', 'max'].map(t => `${TIER_LABEL[t]}: ${esc(s.models[t] || '—')}`).join('. ')}</div>` : s.error && s.hasKey ? `<div class="bad-t kmodels">${esc(s.error)}</div>` : ''}
      </div>`; }).join('')}
    <label>Денний ліміт на людину, $<input id="k-daily" type="number" min="0" step="0.5" value="${esc(st.daily != null ? st.daily : 5)}" style="max-width:140px"></label>
    <div class="note">Понад ліміт працює лише рівень «Економ», понад півтора ліміту — запити зупиняються до завтра. 0 — без ліміту. Додатково поставте місячний ліміт у кабінеті кожної нейромережі — це страховка від будь-яких помилок.</div>
    <div class="row"><button class="btn" id="k-save">Перевірити й зберегти</button><button class="btn ghost" id="k-reload">Оновити стан</button></div>
  </div>`;
}
function bindKeys() {
  if (!$('#k-save')) return;
  $$('[data-cab]').forEach(b => b.onclick = () => hub.openLink(b.dataset.cab));
  $('#k-save').onclick = (e) => act(e.currentTarget, async () => {
    const d = { daily: $('#k-daily').value };
    for (const p of PORDER) d[p] = $('#k-' + p).value;
    AI.status = await hub.aiSetKeys(d);
    toast('Збережено. Нейромережі вже доступні всій команді'); renderSettings();
  });
  $('#k-reload').onclick = (e) => act(e.currentTarget, async () => { AI.status = await hub.aiReload(); renderSettings(); });
}

function renderSettings() {
  const st = S.settings;
  $('#main').innerHTML = `
    <div class="page">
      <h1>Налаштування</h1>
      <div class="settings">
        <div class="box stack">
          <h2 style="margin:0">Профіль</h2>
          <div class="kv"><span>Пошта</span><span>${esc(st.email)}</span><span>Роль</span><span>${isAdmin() ? 'Адміністратор' : 'Працівник'}</span><span>Версія</span><span>${esc(S.version)}</span></div>
          <label class="toggle"><input type="checkbox" id="s-auto" ${st.autostart ? 'checked' : ''}> Запускати Orbita разом із системою</label>
        </div>
        ${phoneBox()}
        <div class="box stack">
          <h2 style="margin:0">Вигляд</h2>
          <label class="form" style="max-width:none"><span class="muted" style="font-weight:600;font-size:13px">Тема</span>
            <select id="s-theme"><option value="dark">Темна</option><option value="light">Світла</option><option value="system">Як у системі</option></select></label>
        </div>
        <div class="box stack">
          <h2 style="margin:0">Оновлення</h2>
          <div class="muted">${updateText()}</div>
          <div class="row"><button class="btn ghost" id="s-upd">Перевірити оновлення</button><button class="btn ghost" id="s-dlpage">Сторінка завантаження</button>${S.update && S.update.status === 'ready' ? '<button class="btn" id="s-upd-go">Перезапустити й оновити</button>' : ''}</div>
        </div>
        <h2 class="set-group">ШІ-агент</h2>
        ${agentSettings()}
        ${skillsBox()}
        ${isAdmin() ? `
        <h2 class="set-group">Для адміністратора</h2>
        ${keysBox()}
        <div class="box form" style="max-width:none">
          <h2 style="margin:0">Запросити колегу</h2>
          ${st.invite ? `<div class="note">Готове повідомлення для колеги: посилання на завантаження Orbita, що обрати при першому запуску, і код. Надішліть його в особисті.</div>
            <div class="row"><button class="btn" id="s-copy-msg">Скопіювати запрошення</button><button class="btn ghost" id="s-copy">Лише код</button></div>
            <div class="code">${esc(st.invite)}</div>
            <div class="note">Код дає доступ до чату й даних команди — не публікуйте його. Якщо хтось пішов з команди, змініть код: старий перестане працювати, решті треба буде вставити новий.</div>
            <div><button class="btn danger" id="s-rotate">Змінити код запрошення</button></div>`
            : '<div class="note">З’явиться після підключення таблиці або чату.</div>'}
        </div>
        <div class="box form" style="max-width:none">
          <h2 style="margin:0">Чат команди (Firebase)</h2>
          <div class="note">Адреса бази Firebase Realtime Database. Після підключення оновіть код запрошення для команди.</div>
          <label>Адреса бази<input id="s-fb" value="${esc(st.chat ? st.chat.dbUrl : '')}" placeholder="https://назва-default-rtdb.europe-west1.firebasedatabase.app"></label>
          <div><button class="btn" id="s-fb-save">Підключити чат</button></div>
        </div>
        <div class="box form" style="max-width:none">
          <h2 style="margin:0">Google Таблиця</h2>
          <label>Адреса вебзастосунку<input id="s-url" value="${esc(st.syncUrl)}" placeholder="https://script.google.com/macros/s/…/exec"></label>
          <div><button class="btn" id="s-url-save">Зберегти</button></div>
        </div>
` : `
        <div class="box form" style="max-width:none">
          <h2 style="margin:0">Код запрошення</h2>
          <div class="note">Адміністратор надіслав новий код? Вставте його сюди — наприклад, якщо не працює чат команди.</div>
          <label>Код<input id="s-inv" placeholder="Довгий код від адміністратора"></label>
          <div><button class="btn" id="s-inv-save">Застосувати</button></div>
        </div>`}
        <div class="box stack">
          <h2 style="margin:0">Відв’язати пошту</h2>
          <div class="muted">Потрібно, лише якщо за цим комп’ютером тепер працюватиме інша людина. Ваші розмови з ШІ залишаться в базі команди.</div>
          <div><button class="btn danger" id="s-reset">Відв’язати</button></div>
        </div>
      </div>
    </div>`;
  fillPhoneQr();
  if (S.goKeys) { S.goKeys = false; S.goTo = 'keys'; }
  if (S.goTo) { const id = S.goTo; S.goTo = null; setTimeout(() => { const p = $('#' + id); if (p) { const box = p.closest('.box') || p; box.scrollIntoView({ block: 'start' }); box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash'); } }, 50); }
  if (S.goPhone) { S.goPhone = false; setTimeout(() => { const p = $('#phone'); if (p) { p.scrollIntoView({ block: 'center' }); p.classList.add('flash'); } }, 50); }
  $('#s-auto').onchange = (e) => act(null, async () => { S.settings = await hub.saveSettings({ autostart: e.target.checked }); });
  let pref = 'dark'; try { pref = localStorage.getItem('aihub-theme') || 'dark'; } catch {}
  $('#s-theme').value = pref;
  $('#s-theme').onchange = (e) => { try { localStorage.setItem('aihub-theme', e.target.value); } catch {} applyTheme(); };
  if ($('#s-dlpage')) $('#s-dlpage').onclick = () => hub.openLink(DOWNLOAD_URL);
  $('#s-upd').onclick = (e) => act(e.currentTarget, async () => { S.update = await hub.updateCheck(); renderSettings(); renderSide(); });
  if ($('#s-upd-go')) $('#s-upd-go').onclick = () => hub.updateInstall();
  if ($('#s-rotate')) $('#s-rotate').onclick = (e) => { if (confirm('Змінити код запрошення? Старий код перестане працювати для всіх, кому ви його надсилали.')) act(e.currentTarget, async () => { S.settings = await hub.rotateCode(); toast('Код змінено. Надішліть новий команді'); renderSettings(); }); };
  $('#s-reset').onclick = () => { if (confirm('Відв’язати пошту на цьому комп’ютері?')) act(null, async () => { S.settings = await hub.resetApp(); render(); }); };
  if (isAdmin()) {
    $('#s-fb-save').onclick = (e) => act(e.currentTarget, async () => { S.settings = await hub.saveSettings({ chatDbUrl: $('#s-fb').value }); toast('Чат підключено'); renderSettings(); renderSide(); });
    $('#s-url-save').onclick = (e) => act(e.currentTarget, async () => { S.settings = await hub.saveSettings({ syncUrl: $('#s-url').value }); toast('Таблицю підключено'); renderSettings(); });
    if ($('#s-copy')) $('#s-copy').onclick = () => { navigator.clipboard.writeText(st.invite); toast('Код скопійовано'); };
    if ($('#s-copy-msg')) $('#s-copy-msg').onclick = () => {
      navigator.clipboard.writeText(`Привіт! Запрошую в Orbita — робочий простір нашої команди: Claude, GPT і Gemini, які перевіряють роботу одне одного, і чат команди в одному вікні.\n\n1. Завантаж програму: ${DOWNLOAD_URL}\n2. Встанови й обери «Я працівник».\n3. Введи свою робочу пошту і цей код:\n\n${st.invite}\n\nДалі програма сама покаже короткий старт, а помічник у правому нижньому куті відповість на питання.`);
      toast('Запрошення скопійовано');
    };
    bindKeys(); bindAgent();
  } else {
    $('#s-inv-save').onclick = (e) => act(e.currentTarget, async () => { S.settings = await hub.saveSettings({ invite: $('#s-inv').value }); toast('Код застосовано'); render(); });
  }
}

function updateText() {
  const u = S.update || {};
  const v = `Версія ${esc(S.version)}.`;
  if (!u.enabled) return `${v} Автооновлення увімкнеться після першого випуску на GitHub.`;
  return v + ' ' + ({ checking: 'Перевіряю…', latest: 'У вас остання версія.', downloading: `Завантажую ${esc(u.version)}: ${u.progress || 0}%`, ready: `Версія ${esc(u.version)} готова до встановлення.`, error: 'Не вдалося перевірити: ' + esc(u.message || ''), disabled: 'Автооновлення вимкнене.' }[u.status] || 'Orbita перевіряє оновлення щогодини й щоразу, коли ви відкриваєте вікно.');
}

// ---------- рендер ----------
function render() {
  document.body.classList.toggle('page-ai', S.state.current === 'ai');
  renderSide(); renderTop();
  if (!S.settings.email) { renderAssistant(); return renderOnboarding(); }
  const c = S.state.current;
  if (c === 'home') renderHome();
  else if (c === 'ai') renderAi();
  else if (c === 'projects') renderProjects();
  else if (c === 'chat') renderChat();
  else if (c === 'prompts') renderPrompts();
  else if (c === 'subs') renderSubs();
  else if (c === 'team') renderTeam();
  else if (c === 'settings') renderSettings();
  else if (c === 'guide') renderGuide();
  renderAssistant();
}
function soft() {
  // оновлення без втрати введеного тексту
  renderSide();
  const c = S.state.current;
  if (c === 'chat' && $('#main .chat')) { renderChatList(); renderThread(); return; }
  if (c === 'prompts' || c === 'guide' || c === 'ai' || c === 'projects') return;
  if (PAGES.includes(c) && !document.activeElement?.matches('input, textarea')) render(); else renderTop();
}

hub.on('state', (s) => {
  if (s.loadingId) S.loading[s.loadingId] = s.loading;
  const changed = s.current !== S.state.current;
  S.state = { ...S.state, ...s };
  if (changed && PAGES.includes(S.state.current)) render(); else { renderSide(); renderTop(); }
});
hub.on('team', (t) => { S.team = t; soft(); });
hub.on('projects', (p) => onProjects(p));
hub.on('agents', (a) => onAgents(a));
hub.on('skills', (k) => { S.skills = k || {}; const el = $('#skills'); if (el) el.innerHTML = skillsList(); bindSkills(); });
hub.on('agent', (st) => { S.agent = st; if (S.state.current === 'settings') { const el = $('#ag-state'); if (el) el.innerHTML = agentStateText(); } });
hub.on('chat-status', (st) => { S.chat.status = st.status; S.chat.message = st.message; if (S.state.current === 'chat') renderChatList(); });
hub.on('chat-general', (g) => { S.chat.general = g; soft(); });
hub.on('chat-inbox', (ib) => { S.chat.inbox = ib; soft(); });
hub.on('chat-presence', (p) => { S.chat.presence = p; soft(); });
hub.on('chat-dm', ({ other, msgs }) => { S.chat.dms[other] = msgs; if (S.state.current === 'chat') renderThread(); });
hub.on('chat-prompts', (p) => { S.chat.prompts = p; if (S.state.current === 'prompts' && !S.editing && !document.activeElement?.matches('input, textarea')) renderPrompts(); });
hub.on('chat-reads', (r) => { S.chat.reads = { ...S.chat.reads, ...r }; soft(); });
hub.on('chat-pins', (p) => { S.chat.pins = p; if (S.state.current === 'chat') renderThread(); });
hub.on('update', (u) => { S.update = u; renderSide(); if (S.state.current === 'settings' && !document.activeElement?.matches('input, textarea')) renderSettings(); });
hub.on('chat-goto', (t) => { if (t && t.channel) { S.target = t.channel; if (S.state.current === 'chat') renderChat(); } });
window.addEventListener('focus', () => { if (S.state.current === 'chat') renderThread(); });
window.addEventListener('keydown', (e) => {
  if (e.key === 'F1') { e.preventDefault(); if (S.settings.email) openGuide(); }
  if (e.key === 'Escape' && ASK.open && document.activeElement && document.activeElement.closest('#asst')) openAssistant(false);
});
hub.on('open-guide', () => { if (S.settings.email) openGuide(); });
setInterval(() => { if (S.state.current !== 'chat') soft(); }, 60 * 1000);

(async () => {
  const d = await hub.init();
  Object.assign(S, { settings: d.settings, team: d.team, version: d.version });
  AI.status = d.ai || null;
  try { S.agent = await hub.agentStatus(); } catch {}
  await initAi();
  if (isMac()) document.body.classList.add('mac');
  applyTheme();
  try { if (localStorage.getItem('aihub-collapsed')) setCollapsed(true); } catch {}
  try { const c = await hub.chatState(); PJ.list = c.projects || {}; PJ.agents = c.agents || {}; S.skills = c.skills || {}; S.chat = { ...S.chat, ...c, dms: c.dms || {}, prompts: c.prompts || {}, pins: c.pins || {} }; } catch {}
  try { S.update = await hub.updateState(); } catch {}
  render();
  document.activeElement?.blur();
})();
