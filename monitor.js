// Моніторинг: входи в сервіси (в реальному часі) і сторінки оплати/учасників (для адміністратора)
const { WebContentsView, session } = require('electron');
const { EventEmitter } = require('events');

// Cookies аналітики, які є й без входу — їх не враховуємо
const NOISE = /^(_ga|_gcl|_fbp|_gid|FPLC|FPID|capifeed|sidebar_state|ph_|__cf|cf_|_hj|NEXT_LOCALE|intercom|_clck|_clsk|ajs_|__stripe|AMP_)/i;

const SERVICES = [
  {
    id: 'zemith', name: 'Zemith', short: 'Ze', color: '#7C5CFF', product: 'Zemith',
    tiers: { professional: 'Professional', plus: 'Go / Plus' },
    url: 'https://www.zemith.com/app',
    loginStart: 'https://www.zemith.com/app',
    loginHosts: ['accounts.google.com'],
    // точних назв cookie входу Zemith не публікує: вважаємо входом будь-яку не-аналітичну cookie сайту
    cookie: { domain: 'zemith.com', test: n => !NOISE.test(n) },
    // окремої сторінки оплати чи адмінки команди в Zemith немає: тарифи купуються на сторінці цін
    billingUrl: 'https://www.zemith.com/uk/pricing',
    membersUrl: null,
  },
];

const AI_MODEL = 'claude-haiku-5-5';
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Monitor extends EventEmitter {
  constructor({ partitionFor, getSettings, saveSettings, chromeUA }) {
    super();
    this.partitionFor = partitionFor;
    this.getSettings = getSettings;
    this.saveSettings = saveSettings;
    this.chromeUA = chromeUA;
    this.connections = {};   // serviceId -> { connected, checkedAt }
    this.scrapes = {};       // `${service}:${kind}` -> result
    this.running = new Set();
    this.timers = [];
    this.watched = new Set();
  }

  // ---------- входи ----------
  async checkConnection(svc) {
    const ses = session.fromPartition(this.partitionFor(svc.id));
    if (!this.watched.has(ses)) {
      this.watched.add(ses);
      let t;
      ses.cookies.on('changed', (_e, cookie) => {
        if (!cookie.domain.includes(svc.cookie.domain)) return;
        clearTimeout(t); t = setTimeout(() => this.checkConnection(svc), 800);
      });
    }
    const now = Date.now() / 1000;
    const cookies = await ses.cookies.get({});
    let connected = cookies.some(c => c.domain.includes(svc.cookie.domain) && svc.cookie.test(c.name) && (!c.expirationDate || c.expirationDate > now));
    // якщо вкладка сервісу відкрита, точніше дивитися на саму сторінку (є кнопка «Sign In» чи ні)
    const pr = this.probes && this.probes[svc.id];
    if (pr && Date.now() - pr.at < 10 * 60 * 1000) connected = pr.loggedIn;
    const prev = this.connections[svc.id];
    this.connections[svc.id] = { connected, checkedAt: new Date().toISOString() };
    if (!prev || prev.connected !== connected) this.emit('connections', this.connections);
    return connected;
  }
  async checkAllConnections() {
    for (const s of SERVICES) await this.checkConnection(s);
    this.emit('connections', this.connections);
    return this.connections;
  }
  resetWatches() { this.watched.clear(); this.connections = {}; this.probes = {}; }
  setProbe(serviceId, loggedIn) {
    this.probes = this.probes || {};
    this.probes[serviceId] = { loggedIn, at: Date.now() };
    const svc = SERVICES.find(s => s.id === serviceId);
    if (svc) this.checkConnection(svc);
  }

  // ---------- сторінки оплати та учасників ----------
  urlFor(svc, kind) {
    const o = (this.getSettings().urls || {})[`${svc.id}:${kind}`];
    return o || (kind === 'billing' ? svc.billingUrl : svc.membersUrl);
  }
  rememberUrl(serviceId, kind, url) {
    const s = this.getSettings();
    s.urls = { ...(s.urls || {}), [`${serviceId}:${kind}`]: url };
    this.saveSettings(s);
  }

  async loadPage(svc, url) {
    if (this.onSession) this.onSession(session.fromPartition(this.partitionFor(svc.id)));
    const view = new WebContentsView({ webPreferences: { partition: this.partitionFor(svc.id), contextIsolation: true, sandbox: true, backgroundThrottling: false } });
    const wc = view.webContents;
    wc.setAudioMuted(true);
    try {
      await Promise.race([wc.loadURL(url, { userAgent: this.chromeUA() }), sleep(30000)]);
      // SPA довантажують дані після завантаження сторінки — чекаємо, поки текст перестане змінюватися
      let last = '';
      for (let i = 0; i < 12; i++) {
        await sleep(1500);
        const len = await wc.executeJavaScript('document.body ? document.body.innerText.length : 0').catch(() => 0);
        if (i > 2 && String(len) === last) break;
        last = String(len);
      }
      const finalUrl = wc.getURL();
      const page = await wc.executeJavaScript(`(() => ({
        text: (document.body ? document.body.innerText : '').slice(0, 25000),
        title: document.title,
        links: [...document.querySelectorAll('a[href]')].slice(0, 250).map(a => ({ t: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 80), h: a.href }))
      }))()`).catch(() => ({ text: '', title: '', links: [] }));
      return { ...page, finalUrl };
    } finally {
      wc.close();
    }
  }

  needsLogin(svc, finalUrl, text) {
    if (svc.loginHosts.some(h => finalUrl.includes(h))) return true;
    return /^(log in|sign in|увійти|войти)\b/im.test(text.slice(0, 400)) && text.length < 1500;
  }

  async scrape(serviceId, kind, { heal = true } = {}) {
    const svc = SERVICES.find(s => s.id === serviceId);
    const key = `${serviceId}:${kind}`;
    if (this.running.has(key)) return this.scrapes[key];
    this.running.add(key);
    this.emit('scrape', key, { ...(this.scrapes[key] || {}), busy: true });
    let result;
    try {
      const url = this.urlFor(svc, kind);
      const page = await this.loadPage(svc, url);
      if (this.needsLogin(svc, page.finalUrl, page.text)) {
        result = { health: 'need_login', message: `Увійдіть у ${svc.name} як адміністратор`, url };
      } else {
        let data = kind === 'billing' ? parseBillingHeuristic(page.text) : parseMembersHeuristic(page.text);
        let source = 'regex';
        const ai = this.aiKey();
        if (ai && !this.isGood(kind, data, true)) {
          try { data = await aiExtract(ai, kind, svc, page); source = 'ai'; } catch (e) { this.emit('log', `ШІ-розбір ${svc.name}: ${e.message}`); }
        }
        if (this.isGood(kind, data)) {
          result = { health: 'ok', data, source, url };
        } else if (heal && ai) {
          // самолагодження: просимо ШІ знайти правильну сторінку серед посилань
          const found = await aiFindLink(ai, kind, svc, page).catch(() => null);
          if (found && found !== url) {
            this.rememberUrl(serviceId, kind, found);
            this.running.delete(key);
            const retry = await this.scrape(serviceId, kind, { heal: false });
            if (retry.health === 'ok') { retry.health = 'healed'; retry.message = 'Сайт змінився — нову сторінку знайдено автоматично'; this.scrapes[key] = retry; this.emit('scrape', key, retry); return retry; }
            this.rememberUrl(serviceId, kind, url);
            result = retry;
          } else {
            result = { health: 'broken', message: 'Не вдалося розпізнати сторінку. Відкрийте потрібну сторінку і натисніть «Запам’ятати»', url };
          }
        } else {
          result = { health: 'broken', message: ai ? 'Не вдалося розпізнати сторінку' : 'Не вдалося розпізнати сторінку. Додайте ключ Claude API в Налаштуваннях для ШІ-розбору', url, data };
        }
      }
    } catch (e) {
      result = { health: 'error', message: e.message };
    } finally {
      this.running.delete(key);
    }
    result.checkedAt = new Date().toISOString();
    this.scrapes[key] = result;
    this.emit('scrape', key, result);
    return result;
  }

  isGood(kind, d, strict = false) {
    if (!d) return false;
    if (kind === 'billing') return strict ? !!(d.renewal_date && d.plan) : !!(d.renewal_date || d.plan);
    return Array.isArray(d.members) && d.members.length > 0 && (!strict || d.members.some(m => m.seat));
  }

  aiKey() { return this.getSettings().aiKey || ''; }

  // ---------- розклад ----------
  start({ admin }) {
    this.stop();
    this.checkAllConnections();
    this.timers.push(setInterval(() => this.checkAllConnections(), 60 * 1000));
    if (admin) {
      const runAll = async () => {
        for (const s of SERVICES) {
          if (!(await this.checkConnection(s))) continue;
          if (s.billingScrape !== false && !/\/pricing/.test(this.urlFor(s, 'billing'))) await this.scrape(s.id, 'billing');
          if (s.membersUrl || (this.getSettings().urls || {})[`${s.id}:members`]) await this.scrape(s.id, 'members');
        }
      };
      setTimeout(runAll, 15 * 1000);
      this.timers.push(setInterval(runAll, 6 * 60 * 60 * 1000));
    }
  }
  stop() { this.timers.forEach(clearInterval); this.timers = []; }
}

// ---------- евристики без ШІ ----------
const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
  січ: 1, січня: 1, лют: 2, лютого: 2, бер: 3, березня: 3, квіт: 4, квітня: 4, трав: 5, травня: 5, черв: 6, червня: 6,
  лип: 7, липня: 7, серп: 8, серпня: 8, вер: 9, вересня: 9, жовт: 10, жовтня: 10, лист: 11, листопада: 11, груд: 12, грудня: 12,
  янв: 1, января: 1, фев: 2, февраля: 2, мар: 3, марта: 3, апр: 4, апреля: 4, мая: 5, июн: 6, июня: 6, июл: 7, июля: 7,
  авг: 8, августа: 8, сен: 9, сентября: 9, окт: 10, октября: 10, ноя: 11, ноября: 11, дек: 12, декабря: 12,
};
const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31) ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;

function findDates(line) {
  const out = [];
  let m;
  const re1 = /(\d{4})-(\d{2})-(\d{2})/g; while ((m = re1.exec(line))) out.push(iso(+m[1], +m[2], +m[3]));
  const re2 = /(\d{1,2})[./](\d{1,2})[./](\d{4})/g; while ((m = re2.exec(line))) out.push(iso(+m[3], +m[2], +m[1]));
  const re3 = /([A-Za-zА-Яа-яІіЇїЄєҐґ]{3,10})\.?\s+(\d{1,2}),?\s+(\d{4})/g; while ((m = re3.exec(line))) { const mo = MONTHS[m[1].toLowerCase()]; if (mo) out.push(iso(+m[3], mo, +m[2])); }
  const re4 = /(\d{1,2})\s+([A-Za-zА-Яа-яІіЇїЄєҐґ]{3,10})\.?,?\s+(\d{4})/g; while ((m = re4.exec(line))) { const mo = MONTHS[m[2].toLowerCase()]; if (mo) out.push(iso(+m[3], mo, +m[1])); }
  return out.filter(Boolean);
}

function parseBillingHeuristic(text) {
  const lines = text.split('\n').map(s => s.trim()).filter(Boolean);
  const KEY = /(renew|next (billing|payment|invoice|charge)|billing date|продовж|наступн|списанн|оплата до|продлен|следующ)/i;
  const today = new Date().toISOString().slice(0, 10);
  let renewal = null;
  lines.forEach((l, i) => {
    if (!KEY.test(l)) return;
    const ds = [...findDates(l), ...findDates(lines[i + 1] || '')].filter(d => d >= today).sort();
    if (ds[0] && (!renewal || ds[0] < renewal)) renewal = ds[0];
  });
  let plan = null;
  const pm = text.match(/(Zemith (for )?Teams?|Teams? plan|Professional|Plus)/i);
  if (pm) plan = pm[0];
  const annual = /(annual|yearly|річн|годов|per year|\/\s*year)/i.test(text);
  const amount = (text.match(/(?:[$€£₴][ \u00a0]?\d[\d.,\u00a0 ]*\d|\d[\d.,\u00a0 ]*[ \u00a0]?(?:USD|EUR|UAH|грн|€|\$))/) || [null])[0];
  return { plan, renewal_date: renewal, billing_period: annual ? 'annual' : (renewal ? 'monthly' : null), amount: amount ? amount.trim() : null };
}

function parseMembersHeuristic(text) {
  const lines = text.split('\n').map(s => s.trim()).filter(Boolean);
  const members = [];
  const seen = new Set();
  lines.forEach((l, i) => {
    const em = l.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
    if (!em) return;
    const email = em[0].toLowerCase();
    if (seen.has(email)) return;
    seen.add(email);
    let end = i + 1;
    while (end < lines.length && end < i + 6 && !/@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(lines[end])) end++;
    const around = lines.slice(i, end).join(' ');
    const seat = /professional|premium|преміум|премиум/i.test(around) ? 'professional' : /\bplus\b|\bgo\b|standard|стандарт/i.test(around) ? 'plus' : null;
    const status = /invited|pending|запрош|приглаш/i.test(around) ? 'invited' : 'active';
    members.push({ email, seat, status });
  });
  return { members };
}

// ---------- ШІ-розбір через Claude API ----------
async function claude(key, prompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: AI_MODEL, max_tokens: 1500, messages: [{ role: 'user', content: prompt }] }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  const t = (data.content || []).map(c => c.text || '').join('');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('ШІ не повернув JSON');
  return JSON.parse(t.slice(a, b + 1));
}

async function aiExtract(key, kind, svc, page) {
  const today = new Date().toISOString().slice(0, 10);
  const schema = kind === 'billing'
    ? '{"is_billing_page":bool,"plan":string|null,"seats_total":number|null,"seats":{"plus":number|null,"professional":number|null}|null,"amount":string|null,"billing_period":"monthly"|"annual"|null,"renewal_date":"YYYY-MM-DD"|null,"period_start":"YYYY-MM-DD"|null,"status":"active"|"past_due"|"canceled"|"trial"|null}'
    : '{"is_members_page":bool,"members":[{"email":string,"name":string|null,"seat":"professional"|"plus"|null,"status":"active"|"invited"|null,"role":string|null}]}';
  const prompt = `Today is ${today}. Below is the visible text of a ${svc.product} admin page (${page.finalUrl}). ` +
    `Extract ${kind === 'billing' ? 'the subscription and billing details (the next renewal or billing date)' : 'the list of organization members with their seat type'}. ` +
    `Use only what the text states; use null when unknown. Reply with JSON only, matching: ${schema}\n\n<page>\n${page.text.slice(0, 20000)}\n</page>`;
  const d = await claude(key, prompt);
  if (kind === 'billing' && d.is_billing_page === false) return null;
  if (kind === 'members' && d.is_members_page === false) return null;
  if (kind === 'members' && Array.isArray(d.members)) d.members.forEach(m => { m.email = String(m.email || '').toLowerCase(); });
  return d;
}

async function aiFindLink(key, kind, svc, page) {
  const links = page.links.filter(l => /^https:/.test(l.h)).slice(0, 200).map(l => `${l.t} -> ${l.h}`).join('\n');
  const want = kind === 'billing' ? 'the billing / subscription / plan page' : 'the members / users / people management page';
  const d = await claude(key, `From these links on the ${svc.product} admin site, pick the URL of ${want}. Reply with JSON only: {"url": string|null}\n\n${links}`);
  const u = d && d.url;
  try { const h = new URL(u).hostname; const base = new URL(svc.billingUrl).hostname; return h.endsWith(base.split('.').slice(-2).join('.')) ? u : null; } catch { return null; }
}

module.exports = { Monitor, SERVICES, parseBillingHeuristic, parseMembersHeuristic, findDates };
