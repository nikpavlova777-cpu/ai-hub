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
  book: svg('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7M8 11h5"/>'),
  clip: svg('<path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/>'),
};

const S = {
  settings: {}, services: [], connections: {}, scrapes: {}, team: { team: [], statuses: [], billing: {} },
  state: { current: 'home' }, loading: {}, onboarding: null, version: '',
  chat: { status: 'off', general: {}, inbox: {}, presence: {}, dms: {}, reads: {} },
  target: 'general', unread: 0, update: {}, reply: null, search: '', promptQuery: '', editing: null,
};
S.chat.prompts = {}; S.chat.pins = {};
const EMOJI = ['👍', '❤️', '😂', '🎉', '👀', '🙏'];
const PAGES = ['home', 'chat', 'prompts', 'subs', 'team', 'settings'];
const isMac = () => S.settings.platform === 'darwin';
const mod = () => isMac() ? '⌘' : 'Ctrl';

// ---------- утиліти ----------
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
const svcById = (id) => S.services.find(s => s.id === id);
const zemith = () => S.services[0];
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
function billingFor(id) {
  const local = S.scrapes[`${id}:billing`];
  if (local && local.data) return { ...local };
  const remote = S.team.billing && S.team.billing[id];
  if (remote && remote.billing) return { data: remote.billing, health: remote.billingHealth, checkedAt: remote.checkedAt, remote: true };
  return local || null;
}
function membersFor(id) {
  const local = S.scrapes[`${id}:members`];
  if (local && local.data && local.data.members) return local.data.members;
  const remote = S.team.billing && S.team.billing[id];
  return remote && remote.members || null;
}
const DOWNLOAD_URL = 'https://nikpavlova777-cpu.github.io/ai-hub/';
const PLAN_LABEL = { professional: 'Professional', plus: 'Plus', go: 'Go', lite: 'Lite', free: 'Free', tester: 'Tester' };
function planOf(email) {
  if (email.toLowerCase() === me()) return S.plan && S.plan.plan ? S.plan : null;
  const st = (S.team.statuses || []).find(x => x.email === email.toLowerCase() && x.service === 'zemith');
  return st && st.plan ? { plan: st.plan, credits: st.credits, renewal: st.renewal } : null;
}
function fmtCredits(n) { if (n == null || n === '') return ''; n = Number(n); return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.0', '') + ' млн' : n >= 1e3 ? Math.round(n / 1e3) + ' тис.' : String(n); }
function planBadge(email) {
  const p = planOf(email); if (!p) return '';
  const free = p.plan === 'free';
  return `<span class="chip ${free ? 'amber' : 'violet'}">${esc(PLAN_LABEL[p.plan] || p.plan)}${free ? ', без підписки' : ''}</span>`;
}
function planLine(email) {
  const p = planOf(email); if (!p) return '';
  const parts = [];
  if (p.credits != null && p.credits !== '') parts.push('кредитів: ' + fmtCredits(p.credits));
  if (p.renewal) parts.push('оновлення ' + fmtDate(p.renewal));
  return parts.length ? `<div class="dim" style="font-size:12.5px;margin-top:4px">${esc(parts.join(', '))}</div>` : '';
}
function seatOf(email, id) {
  const list = membersFor(id); if (!list) return null;
  return list.find(x => (x.email || '').toLowerCase() === email.toLowerCase()) || { missing: true };
}
function connOf(email, id) {
  if (email.toLowerCase() === me()) return S.connections[id] ? { ...S.connections[id] } : null;
  const st = (S.team.statuses || []).find(x => x.email === email.toLowerCase() && x.service === id);
  if (!st) return null;
  return { ...st, stale: Date.now() - new Date(st.checkedAt) > 25 * 60 * 1000 };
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
  const c = S.state.current, z = zemith();
  const un = unreadTotal();
  const nav = (id, icon, label, extra = '') => `<button class="nav ${c === id ? 'active' : ''}" data-id="${id}" title="${esc(label)}">${icon}<span class="lbl">${esc(label)}</span>${extra}</button>`;
  $('#side').innerHTML = `
    <div class="team-block"><div class="logo"><svg viewBox="0 0 1024 1024" width="38" height="38" aria-hidden="true"><rect width="1024" height="1024" rx="260" fill="#222852"/><g transform="translate(512 512)"><ellipse rx="300" ry="118" fill="none" stroke="#8b6cff" stroke-width="64" transform="rotate(-32)"/><ellipse rx="300" ry="118" fill="none" stroke="#3ddc97" stroke-width="64" transform="rotate(32)"/><circle r="96" fill="#ffb547"/></g></svg></div><div><div class="team-name">Orbita</div><div class="team-sub">${isAdmin() ? 'Адміністратор' : 'Команда'}</div></div></div>
    ${nav('home', I.home, 'Головна')}
    ${z ? nav(z.id, `<span class="ze">Ze</span>`, 'Zemith — ШІ', `<span class="st ${S.connections[z.id]?.connected ? 'on' : ''}"></span>`) : ''}
    ${nav('chat', I.chat, 'Командний чат', un ? `<span class="pill">${un}</span><span class="badge-dot"></span>` : '')}
    ${nav('prompts', I.book, 'Промпти команди')}
    <div class="side-sep"></div>
    ${nav('subs', I.subs, 'Підписка')}
    ${isAdmin() ? nav('team', I.team, 'Команда') : ''}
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
  const s = svcById(S.state.current);
  if (!s) {
    const titles = { home: 'Головна', chat: 'Командний чат', prompts: 'Промпти команди', subs: 'Підписка', team: 'Команда', settings: 'Налаштування' };
    $('#top').innerHTML = `<div class="top-title">${S.settings.email ? titles[S.state.current] || 'Orbita' : 'Orbita'}</div>`;
    return;
  }
  let host = ''; try { const u = new URL(S.state.url); host = u.host + (u.pathname.length > 1 ? u.pathname : ''); } catch {}
  const bm = S.state.billingMode;
  $('#top').innerHTML = `
    <button class="tb" id="b-back" ${S.state.canBack ? '' : 'disabled'} title="Назад">${I.back}</button>
    <button class="tb" id="b-fwd" ${S.state.canForward ? '' : 'disabled'} title="Вперед">${I.fwd}</button>
    <button class="tb" id="b-reload" title="Оновити">${I.reload}</button>
    <span class="host">${esc(host)}</span>
    <span class="grow"></span>
    ${bm ? `<button class="tb-btn" id="b-subs">До підписки</button><button class="tb-btn primary" id="b-remember">Запам’ятати як сторінку ${bm.kind === 'billing' ? 'оплати' : 'учасників'}</button>`
         : (chatReady() ? `<button class="tb-btn primary" id="b-share">${I.share}Поділитися в чат</button>` : '')}
    <button class="tb" id="b-ext" title="Відкрити в браузері">${I.ext}</button>`;
  $('#b-back').onclick = () => hub.nav('back');
  $('#b-fwd').onclick = () => hub.nav('forward');
  $('#b-reload').onclick = () => hub.nav('reload');
  $('#b-ext').onclick = () => hub.nav('external');
  if (bm) {
    $('#b-subs').onclick = () => hub.open('subs');
    $('#b-remember').onclick = (e) => act(e.currentTarget, async () => { await hub.rememberPage(); toast('Сторінку збережено, перевіряю'); });
  } else if ($('#b-share')) {
    $('#b-share').onclick = () => openShareDialog();
  }
}
function openShareDialog() {
  // поверх сторінки Zemith меню не показати, тому обираємо розмову на сторінці чату
  S.pendingShare = true;
  hub.open('chat');
}

// ---------- онбординг ----------
function renderOnboarding() {
  const mode = S.onboarding;
  if (!mode) {
    $('#main').innerHTML = `
      <div class="onb"><div class="onb-card">
        <h1>Вітаємо в Orbita</h1>
        <p class="lead">Робочий простір команди: GPT, Claude, Gemini та інші моделі через Zemith, командний чат і стан підписок — в одному вікні.</p>
        <div class="choice">
          <div class="box" data-mode="admin">${I.team}<div class="t">Я адміністратор</div><div class="muted">Створюю команду, додаю працівників, стежу за підписками.</div></div>
          <div class="box" data-mode="member">${I.chat}<div class="t">Я працівник</div><div class="muted">У мене є код запрошення від адміністратора.</div></div>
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
      <p class="lead">${admin ? 'Вкажіть свою робочу пошту. Google Таблицю й чат можна підключити зараз або пізніше в налаштуваннях.' : 'Адміністратор має додати вашу пошту в команду й надіслати код запрошення.'}</p>
      <div class="form" style="margin-top:24px">
        <label>Робоча пошта<input id="f-email" type="email" placeholder="you@company.com"></label>
        ${admin ? `<label>Ім’я<input id="f-name" placeholder="Як вас бачитиме команда"></label>
          <label>Адреса Google Таблиці (вебзастосунок)<input id="f-url" placeholder="https://script.google.com/macros/s/…/exec"></label>`
          : `<label>Код запрошення<input id="f-invite" placeholder="AIHUB-…"></label>`}
        <div><button class="btn" id="go">${admin ? 'Прив’язати пошту' : 'Підключитися'}</button></div>
      </div>
    </div></div>`;
  $('#back').onclick = () => { S.onboarding = null; render(); };
  $('#go').onclick = (e) => act(e.currentTarget, async () => {
    S.settings = admin
      ? await hub.setupAdmin({ email: $('#f-email').value, name: $('#f-name').value, syncUrl: $('#f-url').value })
      : await hub.setupMember({ email: $('#f-email').value, invite: $('#f-invite').value });
    S.onboarding = null; toast('Готово. Тепер увійдіть у Zemith'); render();
  });
}

// ---------- головна ----------
function renderHome() {
  const h = new Date().getHours();
  const hi = h < 6 ? 'Доброї ночі' : h < 12 ? 'Доброго ранку' : h < 18 ? 'Добрий день' : 'Добрий вечір';
  const date = new Date().toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });
  const z = zemith(), zc = S.connections[z.id];
  const ppl = people();
  const onlineN = ppl.filter(online).length;
  // стрічка останніх повідомлень
  const feed = [
    ...msgsOf(S.chat.general).slice(-6).map(m => ({ ...m, ch: 'general', where: 'Загальний' })),
    ...Object.entries(S.chat.inbox).map(([e, v]) => ({ from: v.from === me() ? me() : e, name: nameOf(v.from === me() ? me() : e), text: v.preview, ts: v.last, ch: 'dm:' + e, where: 'Особисто: ' + nameOf(e) })),
  ].sort((a, b) => b.ts - a.ts).slice(0, 5);
  const b = billingFor(z.id), bd = b && b.data || {};
  $('#main').innerHTML = `
    <div class="page home">
      <section class="hero">
        <div class="date">${esc(date[0].toUpperCase() + date.slice(1))}</div>
        <h1>${hi}, ${esc((S.settings.name || '').split(' ')[0] || 'колего')}</h1>
        <p class="lead">${zc && zc.connected ? 'Zemith підключено — усі моделі під рукою.' : 'Увійдіть у Zemith робочою поштою, щоб відкрити GPT, Claude, Gemini та інші моделі.'}
          ${chatReady() ? (onlineN ? ` Зараз онлайн: ${onlineN} з команди.` : '') : ''}</p>
        <div class="actions">
          <button class="btn" id="h-zemith">${zc && zc.connected ? 'Новий чат із ШІ' : 'Увійти в Zemith'} <kbd>${mod()}+2</kbd></button>
          <button class="btn ghost" id="h-chat">${I.chat}Написати команді</button>
        </div>
      </section>

      <aside class="side-col">
        <div class="box">
          <h2>Команда зараз</h2>
          ${!chatReady() ? `<div class="empty">Командний чат ще не підключено.${isAdmin() ? ' <button class="link" id="h-setup">Підключити</button>' : ' Попросіть в адміністратора новий код запрошення.'}</div>`
            : ppl.length ? `<div class="people">${ppl.slice(0, 7).map(e => `
              <div class="person click" data-dm="${esc(e)}">${avatar(e)}<div><div class="nm">${esc(nameOf(e))}</div>
                <div class="sub">${online(e) ? 'онлайн' : (S.chat.presence[e] && S.chat.presence[e].at ? 'був(ла) ' + ago(S.chat.presence[e].at) : 'ще не заходив(ла)')}</div></div></div>`).join('')}</div>`
            : `<div class="empty">Тут з’являться колеги, щойно вони підключаться.</div>`}
        </div>
        <div class="box">
          <h2>Гарячі клавіші</h2>
          <div class="keys">
            <kbd class="k">${mod()}+1…6</kbd><span>Перемикання розділів</span>
            <kbd class="k">${mod()}+Shift+K</kbd><span>Швидкий запит з будь-якої програми</span>
            <kbd class="k">${mod()}+Shift+Space</kbd><span>Показати або сховати Orbita</span>
            <kbd class="k">${mod()}+R</kbd><span>Оновити сторінку Zemith</span>
            <kbd class="k">Enter</kbd><span>Надіслати в чаті, Shift+Enter — новий рядок</span>
          </div>
        </div>
      </aside>

      <div class="below">
        <div class="box">
          <h2>Останнє в чаті</h2>
          ${feed.length ? `<div class="feed">${feed.map(m => `
            <div class="feed-item" data-goto="${esc(m.ch)}">${avatar(m.from, 's', false)}<div style="min-width:0">
              <div class="hd"><b>${esc(nameOf(m.from))}</b><span>${esc(m.where)}, ${esc(hm(m.ts))}</span></div>
              <div class="txt">${esc(m.text || (m.link && 'Поділився чатом Zemith') || '')}</div></div></div>`).join('')}</div>`
            : `<div class="empty">Поки тихо. Напишіть першим — питання, ідею або посилання на чат Zemith.</div>`}
        </div>
        <div class="box stack">
          <h2 style="margin:0">Ваш Zemith</h2>
          <div class="row">${zc && zc.connected ? '<span class="chip mint"><span class="dot ok"></span>Підключено</span>' : '<span class="chip"><span class="dot"></span>Не підключено</span>'}
            ${planBadge(me()) || seatBadge(seatOf(me(), z.id), z)}</div>
          ${S.plan && S.plan.renewal ? `<div><div class="stat-big">${Math.max(0, daysLeft(S.plan.renewal))} дн.</div><div class="muted" style="margin-top:6px">до оновлення кредитів, ${esc(fmtDate(S.plan.renewal))}${S.plan.credits != null ? `, залишилось ${esc(fmtCredits(S.plan.credits))}` : ''}</div></div>`
            : bd.renewal_date ? `<div><div class="stat-big">${Math.max(0, daysLeft(bd.renewal_date))} дн.</div><div class="muted" style="margin-top:6px">до наступного списання, ${esc(fmtDate(bd.renewal_date))}</div></div>`
            : `<div class="muted">Тарифи Zemith: Go для щоденної роботи, Professional — для важких задач і фонових агентів.</div>`}
          <div class="row"><button class="btn ghost small" id="h-subs">Підписка</button>${zc && zc.connected ? `<button class="btn ghost small" id="h-out">Вийти з Zemith</button>` : ''}</div>
        </div>
      </div>
    </div>`;
  $('#h-zemith').onclick = () => hub.open(z.id);
  $('#h-chat').onclick = () => { S.target = 'general'; hub.open('chat'); };
  $('#h-subs').onclick = () => hub.open('subs');
  if ($('#h-out')) $('#h-out').onclick = () => { if (confirm('Вийти з Zemith на цьому комп’ютері?')) { hub.signOutService(z.id); toast('Ви вийшли з Zemith'); } };
  if ($('#h-setup')) $('#h-setup').onclick = () => hub.open('settings');
  $$('[data-dm]').forEach(p => p.onclick = () => { S.target = 'dm:' + p.dataset.dm; hub.open('chat'); });
  $$('[data-goto]').forEach(p => p.onclick = () => { S.target = p.dataset.goto; hub.open('chat'); });
}
function seatBadge(seat, svc) {
  if (!seat) return '';
  if (seat.missing) return '<span class="chip coral">Немає місця</span>';
  const label = (svc.tiers && svc.tiers[seat.seat]) || seat.seat || 'Учасник';
  return `<span class="chip violet">${esc(label)}${seat.status === 'invited' ? ', запрошено' : ''}</span>`;
}

// ---------- чат ----------
function renderChat() {
  if (!chatReady()) {
    $('#main').innerHTML = `<div class="page"><h1>Командний чат</h1>
      <p class="lead">Загальний канал для всієї команди, особисті повідомлення й посилання на спільні чати Zemith.</p>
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
            <button class="btn ghost" id="c-share" title="Надіслати поточний чат Zemith">${I.share}</button>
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
    $('#c-share').onclick = () => act($('#c-share'), async () => {
      await hub.shareZemith({ to: S.target === 'general' ? null : S.target.slice(3) }); toast('Чат Zemith надіслано');
    });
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
function renderPending() {
  const el = $('#c-pending'); if (!el) return;
  if (!S.pendingShare) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="zcard" style="margin:0 22px 4px"><span class="ze" style="width:26px;height:26px;border-radius:8px;background:var(--violet);display:grid;place-items:center;font:700 10px/1 var(--display);color:#fff">Ze</span>
    <div class="t"><b>Поділитися поточним чатом Zemith</b><span>Оберіть розмову зліва й натисніть «Надіслати сюди»</span></div>
    <button class="btn small" id="p-send">Надіслати сюди</button><button class="btn ghost small" id="p-cancel">Скасувати</button></div>`;
  $('#p-send').onclick = (e) => act(e.currentTarget, async () => {
    await hub.shareZemith({ to: toWho(), note: $('#c-input').value.trim() });
    $('#c-input').value = ''; S.pendingShare = false; renderPending(); toast('Чат Zemith надіслано');
  });
  $('#p-cancel').onclick = () => { S.pendingShare = false; renderPending(); };
}
function renderChatList() {
  const el = $('#c-list'); if (!el) return;
  const ug = unreadGeneral();
  const ppl = people();
  const last = msgsOf(S.chat.general).slice(-1)[0];
  el.innerHTML = `
    <button class="ch ${S.target === 'general' ? 'active' : ''}" data-t="general"><div class="hash">#</div>
      <div class="meta"><div class="nm">Загальний</div><div class="pv">${last ? esc(nameOf(last.from) + ': ' + (last.text || (last.file ? 'файл' : 'чат Zemith'))) : 'Канал усієї команди'}</div></div>${ug ? `<span class="pill">${ug}</span>` : ''}</button>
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
        ${m.link && m.link.url ? `<div class="zcard"><span class="ze" style="width:26px;height:26px;border-radius:8px;background:var(--violet);display:grid;place-items:center;font:700 10px/1 var(--display);color:#fff">Ze</span>
          <div class="t"><b>${esc(m.link.title || 'Чат Zemith')}</b><span>Спільний чат у Zemith</span></div>
          <button class="btn small" data-z="${esc(m.link.url)}">Відкрити</button></div>` : ''}
        ${reacts.length ? `<div class="reacts">${reacts.map(([em, w]) => `<button class="react ${w.includes(myKey) ? 'mine' : ''}" data-react="${esc(em)}" title="${esc(w.map(k => nameOf(k.replace(/_at_/g, '@').replace(/,/g, '.'))).join(', '))}">${em} ${w.length}</button>`).join('')}</div>` : ''}
        <div class="tm">${esc(hm(m.ts))}</div></div></div>`;
    prev = m;
  }
  box.innerHTML = html || (q ? `<div class="empty" style="margin:auto">Нічого не знайдено за «${esc(S.search)}»</div>`
    : `<div class="empty" style="margin:auto;max-width:420px">${isG ? 'Тут спілкується вся команда. Поставте питання або поділіться чатом Zemith, щоб працювати з ШІ разом.' : `Напишіть ${esc(nameOf(other))} перше повідомлення.`}</div>`);
  if (atBottom || !box.dataset.t || box.dataset.t !== S.target) box.scrollTop = box.scrollHeight;
  box.dataset.t = S.target;
  $$('[data-z]', box).forEach(b => b.onclick = () => hub.openZemithLink(b.dataset.z));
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
    $('#main').innerHTML = `<div class="page"><h1>Промпти команди</h1><p class="lead">Спільна бібліотека вдалих запитів до ШІ. Працює разом із командним чатом — підключіть його в налаштуваннях.</p>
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
      <h1>Промпти команди</h1>
      <p class="lead">Зберігайте запити, які добре спрацювали, — і будь-хто з команди вставить їх у Zemith одним кліком. Найпопулярніші вгорі.</p>
      ${ed ? `<div class="box editor" style="margin-top:22px">
          <h2 style="margin:0">${ed.id ? 'Редагувати промпт' : 'Новий промпт'}</h2>
          <input id="e-title" placeholder="Назва, наприклад «Аналіз конкурентів»" value="${esc(ed.title || '')}">
          <textarea id="e-text" placeholder="Текст запиту. Місця для заповнення позначайте так: [назва компанії]">${esc(ed.text || '')}</textarea>
          <input id="e-tags" placeholder="Теги через кому: маркетинг, листи" value="${esc(ed.tags || '')}">
          <div class="row"><button class="btn" id="e-save">Зберегти</button><button class="btn ghost" id="e-cancel">Скасувати</button></div>
        </div>` : ''}
      <div class="prompts-top"><input id="pp-q" placeholder="Пошук промптів" value="${esc(S.promptQuery)}">${ed ? '' : `<button class="btn" id="pp-new">${I.plus}Новий промпт</button>`}</div>
      ${list.length ? `<div class="prompt-grid">${list.map(p => `
        <div class="box prompt">
          <h2 style="margin:0">${esc(p.title)}</h2>
          <div class="tx">${esc(p.text)}</div>
          ${p.tags ? `<div class="tags">${p.tags.split(',').map(t => t.trim()).filter(Boolean).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
          <div class="meta">${esc(p.name || nameOf(p.author))}${p.uses ? `, використано ${p.uses} раз` : ''}</div>
          <div class="row">
            <button class="btn small" data-use="${esc(p.id)}">Вставити в Zemith</button>
            <button class="btn ghost small" data-copy="${esc(p.id)}">Копіювати</button>
            ${p.author === me() || isAdmin() ? `<button class="btn ghost small" data-edit="${esc(p.id)}">Змінити</button><button class="btn danger small" data-del="${esc(p.id)}">Видалити</button>` : ''}
          </div>
        </div>`).join('')}</div>`
      : `<div class="empty" style="margin-top:20px">${q ? 'Нічого не знайдено' : 'Поки порожньо. Додайте перший промпт — наприклад, ваш найкращий запит для листів клієнтам.'}</div>`}
    </div>`;
  const qi = $('#pp-q');
  qi.oninput = () => { S.promptQuery = qi.value; const pos = qi.selectionStart; renderPrompts(); const n = $('#pp-q'); n.focus(); n.setSelectionRange(pos, pos); };
  if ($('#pp-new')) $('#pp-new').onclick = () => { S.editing = {}; renderPrompts(); $('#e-title').focus(); };
  if (ed) {
    $('#e-cancel').onclick = () => { S.editing = null; renderPrompts(); };
    $('#e-save').onclick = (e) => act(e.currentTarget, async () => {
      await hub.promptSave({ id: ed.id, title: $('#e-title').value, text: $('#e-text').value, tags: $('#e-tags').value });
      S.editing = null; toast('Промпт збережено'); renderPrompts();
    });
  }
  const byId = (id) => ({ id, ...S.chat.prompts[id] });
  $$('[data-use]').forEach(b => b.onclick = () => act(b, async () => {
    const ok = await hub.promptUse({ id: b.dataset.use, text: byId(b.dataset.use).text });
    toast(ok ? 'Промпт вставлено в Zemith' : 'Промпт скопійовано — вставте його в Zemith (Ctrl+V)');
  }));
  $$('[data-copy]').forEach(b => b.onclick = () => { navigator.clipboard.writeText(byId(b.dataset.copy).text); toast('Скопійовано'); });
  $$('[data-edit]').forEach(b => b.onclick = () => { S.editing = byId(b.dataset.edit); renderPrompts(); });
  $$('[data-del]').forEach(b => b.onclick = () => { if (confirm('Видалити цей промпт для всієї команди?')) act(b, async () => { await hub.promptDelete(b.dataset.del); toast('Промпт видалено'); }); });
}

// ---------- підписка ----------
function daysLeft(d) { return Math.ceil((new Date(d + 'T23:59:59') - Date.now()) / 864e5); }
function renderSubs() {
  const z = zemith(); const b = billingFor(z.id); const d = { ...(b && b.data || {}) };
  if (S.plan && S.plan.plan) { d.plan = PLAN_LABEL[S.plan.plan] || S.plan.plan; if (S.plan.renewal) d.renewal_date = S.plan.renewal; }
  let term = '';
  if (d.renewal_date) {
    const end = new Date(d.renewal_date + 'T23:59:59');
    const start = d.period_start ? new Date(d.period_start + 'T00:00:00') : new Date(end);
    if (!d.period_start) { if (d.billing_period === 'annual') start.setFullYear(start.getFullYear() - 1); else start.setMonth(start.getMonth() - 1); }
    const left = Math.max(0, daysLeft(d.renewal_date)), total = Math.max(1, Math.round((end - start) / 864e5));
    const used = Math.min(1, Math.max(0, (Date.now() - start) / (end - start)));
    term = `<div><div class="stat-big">${left} дн.</div><div class="muted" style="margin:6px 0 12px">із ${total}, до ${esc(fmtDate(d.renewal_date))}</div>
      <div class="bar"><i style="width:${Math.round((1 - used) * 100)}%;background:${left <= 3 ? 'var(--coral)' : left <= 7 ? 'var(--amber)' : 'var(--violet)'}"></i></div></div>`;
  }
  $('#main').innerHTML = `
    <div class="page">
      <h1>Підписка</h1>
      <p class="lead">Кожен працівник має власний тариф Zemith. Купити чи змінити його можна тут же — сторінка тарифів відкриється в Orbita, дані картки вводяться на офіційній сторінці оплати.</p>
      <div class="grid2">
        <div class="box stack">
          <div class="row"><div class="big-tile" style="background:var(--violet)">Ze</div><div><h2 style="margin:0">Zemith</h2><div class="muted">${esc(d.plan || 'Ваш тариф')}</div></div></div>
          ${term || '<div class="empty">Термін підписки ще не визначено</div>'}
          ${d.amount ? `<div class="kv"><span>Сума</span><span>${esc(d.amount)}${d.billing_period ? (d.billing_period === 'annual' ? ', щороку' : ', щомісяця') : ''}</span></div>` : ''}
          <div class="row" style="flex-wrap:wrap"><button class="btn" id="s-buy">Купити або змінити тариф</button>${zConn() ? '<button class="btn ghost" id="s-check">Оновити дані</button>' : ''}</div>
          ${S.plan && S.plan.credits != null ? `<div class="kv"><span>Кредитів залишилось</span><span>${esc(fmtCredits(S.plan.credits))}</span></div>` : ''}
          ${S.plan && S.plan.checkedAt ? `<div class="dim" style="font-size:12.5px">Дані з профілю Zemith, ${esc(ago(S.plan.checkedAt))}</div>` : zConn() ? '' : '<div class="dim" style="font-size:12.5px">Увійдіть у Zemith, і Orbita покаже ваш тариф і залишок кредитів.</div>'}
          ${b && b.health && b.health !== 'ok' && b.message ? `<div class="health"><span class="dot warn"></span><span>${esc(b.message)}</span></div>` : ''}
        </div>
        <div class="box stack">
          <h2 style="margin:0">Тарифи Zemith</h2>
          <div class="kv"><span>Go</span><span>Усі моделі, у 32 рази більше використання, ніж безкоштовно. Для щоденної роботи.</span>
            <span>Professional</span><span>Усі моделі, у 80 разів більше, фонові агенти й завдання за розкладом. Для важких задач.</span></div>
          <div class="dim" style="font-size:13px">Кредити витрачаються залежно від моделі: Claude Opus і великі документи коштують більше, швидкі моделі — менше.</div>
        </div>
      </div>
    </div>`;
  $('#s-buy').onclick = () => hub.openAdminPage({ service: z.id, kind: 'billing' });
  if ($('#s-check')) $('#s-check').onclick = (e) => act(e.currentTarget, async () => { const p = await hub.planRefresh(); if (p) { S.plan = p; renderSubs(); toast('Дані оновлено'); } else toast('Не вдалося прочитати тариф у Zemith. Спробуйте пізніше', true); });
}
function zConn() { const z = zemith(); return !!(S.connections[z.id] && S.connections[z.id].connected); }

// ---------- команда ----------
function renderTeam() {
  const t = S.team, z = zemith();
  const list = (t.team || []).slice().sort((a, b) => (b.role === 'admin') - (a.role === 'admin'));
  $('#main').innerHTML = `
    <div class="page">
      <h1>Команда</h1>
      <p class="lead">Додайте колег за робочою поштою. Orbita на кожному комп’ютері сама повідомляє, чи підключений працівник до Zemith і чи він зараз онлайн.</p>
      ${!S.settings.synced ? `<div class="box" style="margin-top:24px;max-width:640px"><p>Щоб додавати працівників, підключіть Google Таблицю в налаштуваннях.</p><div style="margin-top:16px"><button class="btn" id="to-settings">Відкрити налаштування</button></div></div>` : `
      <div class="box" style="margin-top:24px">
        <h2>Додати працівника</h2>
        <div class="addrow"><input id="m-email" type="email" placeholder="Робоча пошта"><input id="m-name" placeholder="Ім’я"><button class="btn" id="m-add">${I.plus}Додати</button></div>
        <p class="dim" style="margin-top:12px;font-size:13px">Потім надішліть колезі інсталятор Orbita і код запрошення з налаштувань.</p>
      </div>
      <div class="box" style="margin-top:20px;padding:10px 8px">
        ${t.error ? `<p class="bad-t" style="padding:10px 14px">${esc(t.error)}</p>` : ''}
        ${list.length ? `<table><thead><tr><th>Працівник</th><th>Zemith</th><th>Чат</th><th></th></tr></thead><tbody>
          ${list.map(m => { const c = connOf(m.email, z.id); return `<tr>
            <td><div class="row">${avatar(m.email)}<div><div style="font-weight:700">${esc(m.name || m.email)}${m.role === 'admin' ? ' <span class="chip">адмін</span>' : ''}</div><div class="dim" style="font-size:12.5px">${esc(m.email)}</div></div></div></td>
            <td>${!c ? '<span class="chip">Orbita ще не запускалася</span>' : c.stale ? `<span class="chip amber">Офлайн, ${esc(ago(c.checkedAt))}</span>` : c.connected ? '<span class="chip mint">Підключено</span>' : '<span class="chip">Не підключено</span>'} ${planBadge(m.email) || seatBadge(seatOf(m.email, z.id), z)}${planLine(m.email)}</td>
            <td>${online(m.email) || m.email === me() ? '<span class="chip mint">онлайн</span>' : '<span class="dim">офлайн</span>'}</td>
            <td style="text-align:right">${m.role === 'admin' ? '' : `<button class="btn danger small" data-rm="${esc(m.email)}">Видалити</button>`}</td></tr>`; }).join('')}
          </tbody></table>` : '<div class="empty">Поки нікого немає</div>'}
      </div>`}
    </div>`;
  if (!S.settings.synced) { $('#to-settings').onclick = () => hub.open('settings'); return; }
  $('#m-add').onclick = (e) => act(e.currentTarget, async () => {
    const email = $('#m-email').value.trim(); if (!email) throw new Error('Вкажіть пошту');
    S.team = await hub.addMember({ email, name: $('#m-name').value }); toast('Працівника додано'); renderTeam();
  });
  $$('[data-rm]').forEach(b => b.onclick = () => { if (confirm(`Видалити ${b.dataset.rm} з команди Orbita?`)) act(b, async () => { S.team = await hub.removeMember(b.dataset.rm); renderTeam(); }); });
}

// ---------- налаштування ----------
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
        ${isAdmin() ? `
        <div class="box form" style="max-width:none">
          <h2 style="margin:0">Командний чат (Firebase)</h2>
          <div class="note">Адреса бази Firebase Realtime Database. Після підключення оновіть код запрошення для команди.</div>
          <label>Адреса бази<input id="s-fb" value="${esc(st.chat ? st.chat.dbUrl : '')}" placeholder="https://назва-default-rtdb.europe-west1.firebasedatabase.app"></label>
          <div><button class="btn" id="s-fb-save">Підключити чат</button></div>
        </div>
        <div class="box form" style="max-width:none">
          <h2 style="margin:0">Google Таблиця</h2>
          <label>Адреса вебзастосунку<input id="s-url" value="${esc(st.syncUrl)}" placeholder="https://script.google.com/macros/s/…/exec"></label>
          <div><button class="btn" id="s-url-save">Зберегти</button></div>
        </div>
        <div class="box form" style="max-width:none">
          <h2 style="margin:0">Код запрошення</h2>
          ${st.invite ? `<div class="code">${esc(st.invite)}</div><div class="row"><button class="btn" id="s-copy-msg">Скопіювати запрошення</button><button class="btn ghost" id="s-copy">Лише код</button></div>
            <div class="note">«Скопіювати запрошення» дає готове повідомлення для колеги: посилання на завантаження Orbita і код. Надішліть його в особисті повідомлення. Код містить доступ до таблиці й чату — не публікуйте його.</div>
            <div class="note">Якщо хтось пішов з команди або код потрапив не туди — змініть його. Старий перестане працювати, історія чату й промпти збережуться. Усім іншим потрібно буде вставити новий код у налаштуваннях.</div>
            <div><button class="btn danger" id="s-rotate">Змінити код запрошення</button></div>`
            : '<div class="note">З’явиться після підключення таблиці або чату.</div>'}
        </div>` : `
        <div class="box form" style="max-width:none">
          <h2 style="margin:0">Код запрошення</h2>
          <div class="note">Якщо адміністратор надіслав новий код (наприклад, щоб увімкнути чат), вставте його сюди.</div>
          <label>Код<input id="s-inv" placeholder="AIHUB-…"></label>
          <div><button class="btn" id="s-inv-save">Застосувати</button></div>
        </div>`}
        <div class="box stack">
          <h2 style="margin:0">Відв’язати пошту</h2>
          <div class="muted">Orbita на цьому комп’ютері забуде вашу пошту. Вхід у Zemith залишиться.</div>
          <div><button class="btn danger" id="s-reset">Відв’язати</button></div>
        </div>
      </div>
    </div>`;
  $('#s-auto').onchange = (e) => act(null, async () => { S.settings = await hub.saveSettings({ autostart: e.target.checked }); });
  let pref = 'dark'; try { pref = localStorage.getItem('aihub-theme') || 'dark'; } catch {}
  $('#s-theme').value = pref;
  $('#s-theme').onchange = (e) => { try { localStorage.setItem('aihub-theme', e.target.value); } catch {} applyTheme(); };
  $('#s-upd').onclick = (e) => act(e.currentTarget, async () => { S.update = await hub.updateCheck(); renderSettings(); renderSide(); });
  if ($('#s-upd-go')) $('#s-upd-go').onclick = () => hub.updateInstall();
  if ($('#s-rotate')) $('#s-rotate').onclick = (e) => { if (confirm('Змінити код запрошення? Старий код перестане працювати для всіх, кому ви його надсилали.')) act(e.currentTarget, async () => { S.settings = await hub.rotateCode(); toast('Код змінено. Надішліть новий команді'); renderSettings(); }); };
  $('#s-reset').onclick = () => { if (confirm('Відв’язати пошту на цьому комп’ютері?')) act(null, async () => { S.settings = await hub.resetApp(); render(); }); };
  if (isAdmin()) {
    $('#s-fb-save').onclick = (e) => act(e.currentTarget, async () => { S.settings = await hub.saveSettings({ chatDbUrl: $('#s-fb').value }); toast('Чат підключено'); renderSettings(); renderSide(); });
    $('#s-url-save').onclick = (e) => act(e.currentTarget, async () => { S.settings = await hub.saveSettings({ syncUrl: $('#s-url').value }); toast('Таблицю підключено'); renderSettings(); });
    if ($('#s-dlpage')) $('#s-dlpage').onclick = () => hub.openLink(DOWNLOAD_URL);
    if ($('#s-copy')) $('#s-copy').onclick = () => { navigator.clipboard.writeText(st.invite); toast('Код скопійовано'); };
    if ($('#s-copy-msg')) $('#s-copy-msg').onclick = () => {
      navigator.clipboard.writeText(`Привіт! Запрошую в Orbita — робочий простір нашої команди (Zemith, командний чат, промпти).\n\n1. Завантаж програму для свого комп’ютера: ${DOWNLOAD_URL}\n2. Встанови й обери «Я працівник».\n3. Введи свою робочу пошту і цей код:\n\n${st.invite}`);
      toast('Запрошення скопійовано');
    };
    if ($('#s-ai-save')) $('#s-ai-save').onclick =(e) => act(e.currentTarget, async () => { S.settings = await hub.saveSettings({ aiKey: $('#s-ai').value }); toast('Ключ збережено'); renderSettings(); });
    if ($('#s-ai-test')) $('#s-ai-test').onclick = (e) => act(e.currentTarget, async () => { await hub.testAi(); toast('Ключ працює'); });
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
  renderSide(); renderTop();
  if (!S.settings.email) return renderOnboarding();
  const c = S.state.current;
  if (c === 'home') renderHome();
  else if (c === 'chat') renderChat();
  else if (c === 'prompts') renderPrompts();
  else if (c === 'subs') renderSubs();
  else if (c === 'team') renderTeam();
  else if (c === 'settings') renderSettings();
}
function soft() {
  // оновлення без втрати введеного тексту
  renderSide();
  const c = S.state.current;
  if (c === 'chat' && $('#main .chat')) { renderChatList(); renderThread(); return; }
  if (c === 'prompts') return;
  if (PAGES.includes(c) && !document.activeElement?.matches('input, textarea')) render(); else renderTop();
}

hub.on('state', (s) => {
  if (s.loadingId) S.loading[s.loadingId] = s.loading;
  const changed = s.current !== S.state.current;
  S.state = { ...S.state, ...s };
  if (changed && PAGES.includes(S.state.current)) render(); else { renderSide(); renderTop(); }
});
hub.on('connections', (c) => { S.connections = { ...c }; soft(); });
hub.on('scrape', ({ key, res }) => { S.scrapes[key] = res; if (S.state.current !== 'chat') soft(); });
hub.on('team', (t) => { S.team = t; soft(); });
hub.on('plan', (p) => { S.plan = p; soft(); });
hub.on('chat-status', (st) => { S.chat.status = st.status; S.chat.message = st.message; if (S.state.current === 'chat') renderChatList(); });
hub.on('chat-general', (g) => { S.chat.general = g; soft(); });
hub.on('chat-inbox', (ib) => { S.chat.inbox = ib; soft(); });
hub.on('chat-presence', (p) => { S.chat.presence = p; soft(); });
hub.on('chat-dm', ({ other, msgs }) => { S.chat.dms[other] = msgs; if (S.state.current === 'chat') renderThread(); });
hub.on('chat-prompts', (p) => { S.chat.prompts = p; if (S.state.current === 'prompts' && !S.editing && !document.activeElement?.matches('input, textarea')) renderPrompts(); });
hub.on('chat-pins', (p) => { S.chat.pins = p; if (S.state.current === 'chat') renderThread(); });
hub.on('update', (u) => { S.update = u; renderSide(); if (S.state.current === 'settings' && !document.activeElement?.matches('input, textarea')) renderSettings(); });
hub.on('chat-goto', (t) => { if (t && t.channel) { S.target = t.channel; if (S.state.current === 'chat') renderChat(); } });
window.addEventListener('focus', () => { if (S.state.current === 'chat') renderThread(); });
setInterval(() => { if (S.state.current !== 'chat') soft(); }, 60 * 1000);

(async () => {
  const d = await hub.init();
  Object.assign(S, { settings: d.settings, services: d.services, connections: d.connections || {}, scrapes: d.scrapes || {}, team: d.team, version: d.version, plan: d.plan || null });
  if (isMac()) document.body.classList.add('mac');
  applyTheme();
  try { if (localStorage.getItem('aihub-collapsed')) setCollapsed(true); } catch {}
  try { const c = await hub.chatState(); S.chat = { ...S.chat, ...c, dms: c.dms || {}, prompts: c.prompts || {}, pins: c.pins || {} }; } catch {}
  try { S.update = await hub.updateState(); } catch {}
  render();
  document.activeElement?.blur();
})();
