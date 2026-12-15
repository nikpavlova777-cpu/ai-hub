// Режим «ШІ-агент»: Orbita на окремому комп’ютері сама бере ділянки проєктів, призначені агенту,
// і виконує їх — у власному вікні браузера та у своїй робочій папці. Результат проходить перехресну перевірку
// і повертається в ділянку зі станом «На перевірці». Небезпечні дії (оплата, надсилання, видалення, паролі) агент не робить.
const { EventEmitter } = require('events');
const { BrowserWindow, session } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { streamOne, ORDER, PROVIDERS, TIERS, prettyModel } = require('./ai');

const API = process.env.ORBITA_API_CLAUDE || 'https://api.anthropic.com';
const MAX_STEPS = 120;
const RISKY = /(оплат|сплат|купит|придба|замов|pay|buy|purchase|checkout|order now|place order|надісл|відправ|send|submit|publish|опублік|видал|delete|remove|знищ|підтвердит|confirm|transfer|переказ|sign out|вийти з акаунт)/i;
const today = () => new Date().toISOString().slice(0, 10);

const SYSTEM = `Ти — ШІ-агент команди в програмі Orbita. Ти самостійно виконуєш завдання з ділянки спільного проєкту, як уважний працівник-людина.
У тебе є власне вікно браузера (інструменти browser_*) і робоча папка (file_*). Працюй крок за кроком: відкрий сторінку, прочитай її (browser_read), дій, перевіряй результат.
Правила:
- Ти НЕ виконуєш дій, які витрачають гроші, надсилають щось від імені компанії, публікують, видаляють або змінюють акаунти. Якщо завдання цього потребує — підготуй усе до останнього кроку й додай дію в needs_human у finish.
- Ти ніколи не вводиш паролі й коди. Якщо сайт просить увійти — додай це в needs_human.
- Не вигадуй факти: що знайшов — посилайся на джерело (адресу сторінки).
- Шукай в інтернеті через browser_open на https://duckduckgo.com/html/?q=...
- Коли закінчив — виклич finish: result_markdown — готовий текст ділянки для спільного документа (Markdown), summary — 1–3 речення, що зроблено.
- Пиши мовою завдання.`;

const TOOLS = [
  { name: 'browser_open', description: 'Відкрити адресу у вікні браузера агента.', input_schema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] } },
  { name: 'browser_read', description: 'Прочитати поточну сторінку: адреса, заголовок, текст і пронумерований список елементів, з якими можна взаємодіяти ([n]).', input_schema: { type: 'object', properties: {} } },
  { name: 'browser_click', description: 'Натиснути елемент за номером [n] з browser_read.', input_schema: { type: 'object', properties: { ref: { type: 'integer' } }, required: ['ref'] } },
  { name: 'browser_type', description: 'Ввести текст у поле [n] (попередній текст замінюється). submit=true натисне Enter.', input_schema: { type: 'object', properties: { ref: { type: 'integer' }, text: { type: 'string' }, submit: { type: 'boolean' } }, required: ['ref', 'text'] } },
  { name: 'browser_select', description: 'Обрати варіант у списку [n] за текстом варіанта.', input_schema: { type: 'object', properties: { ref: { type: 'integer' }, option: { type: 'string' } }, required: ['ref', 'option'] } },
  { name: 'browser_scroll', description: 'Прокрутити сторінку вниз або вгору.', input_schema: { type: 'object', properties: { direction: { type: 'string', enum: ['down', 'up'] } }, required: ['direction'] } },
  { name: 'browser_back', description: 'Повернутися на попередню сторінку.', input_schema: { type: 'object', properties: {} } },
  { name: 'browser_screenshot', description: 'Знімок вікна браузера — коли важливий вигляд (графіки, картинки, розкладка).', input_schema: { type: 'object', properties: {} } },
  { name: 'file_list', description: 'Список файлів у робочій папці агента.', input_schema: { type: 'object', properties: {} } },
  { name: 'file_read', description: 'Прочитати текстовий файл з робочої папки.', input_schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] } },
  { name: 'file_write', description: 'Записати текстовий файл (txt, md, csv, json, html) у робочу папку.', input_schema: { type: 'object', properties: { name: { type: 'string' }, content: { type: 'string' } }, required: ['name', 'content'] } },
  { name: 'note', description: 'Коротко записати в журнал ділянки, що зараз робиш (бачать колеги).', input_schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  { name: 'finish', description: 'Завершити завдання.', input_schema: { type: 'object', properties: { result_markdown: { type: 'string' }, summary: { type: 'string' }, needs_human: { type: 'array', items: { type: 'string' }, description: 'Дії, які має зробити людина (оплата, надсилання, вхід на сайт тощо).' } }, required: ['result_markdown', 'summary'] } },
];
TOOLS[TOOLS.length - 1].cache_control = { type: 'ephemeral' };

// що бачить агент на сторінці: текст + пронумеровані елементи
const SNAPSHOT_JS = `(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
  document.querySelectorAll('[data-orbita-ref]').forEach(e => e.removeAttribute('data-orbita-ref'));
  const els = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),textarea,select,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[contenteditable=true],summary')].filter(vis).slice(0, 220);
  const lines = els.map((el, i) => {
    el.setAttribute('data-orbita-ref', i + 1);
    const tag = el.tagName.toLowerCase(); const type = el.getAttribute('type') || '';
    const label = (el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('name') || '').replace(/\\s+/g, ' ').trim().slice(0, 90);
    const role = tag === 'a' ? 'посилання' : tag === 'select' ? 'список' : tag === 'textarea' || (tag === 'input' && !/button|submit|checkbox|radio/.test(type)) || el.isContentEditable ? 'поле' + (type === 'password' ? ' пароля' : '') : type === 'checkbox' ? 'прапорець' : 'кнопка';
    return '[' + (i + 1) + '] ' + role + ': ' + (label || '(без назви)') + (tag === 'a' ? ' → ' + (el.href || '').slice(0, 120) : '');
  });
  const text = (document.body ? document.body.innerText : '').replace(/\\n{3,}/g, '\\n\\n').slice(0, 14000);
  return { url: location.href, title: document.title, text, elements: lines.join('\\n') };
})()`;

class Agent extends EventEmitter {
  constructor({ getSettings, saveSettings, chat, ai, dataDir }) {
    super();
    Object.assign(this, { getSettings, saveSettings, chat, ai, dataDir });
    this.state = 'off'; this.task = null; this.stopFlag = false; this.win = null; this.timer = null; this.busy = false; this.lastStep = '';
  }
  get cfg() { return { tier: 'std', daily: 20, review: true, ...(this.getSettings().agent || {}) }; }
  get enabled() { return !!(this.getSettings().agent && this.getSettings().agent.on); }
  get folder() { const f = this.cfg.folder || path.join(os.homedir(), 'Documents', 'Orbita Agent'); fs.mkdirSync(f, { recursive: true }); return f; }
  get device() { return os.hostname().replace(/[.#$[\]/]/g, '_').slice(0, 60) || 'agent'; }
  spent() { const s = this.getSettings().agentSpend || {}; return s.date === today() ? s.usd || 0 : 0; }
  addSpent(usd) {
    this.saveSettings({ ...this.getSettings(), agentSpend: { date: today(), usd: this.spent() + usd } });
    this.ai.pendingUsage.usd += usd; this.ai.pendingUsage.n++;
  }
  status() {
    return { on: this.enabled, state: this.state, task: this.task && { pid: this.task.pid, sid: this.task.sid, title: this.task.title, project: this.task.project }, step: this.lastStep,
      spent: this.spent(), daily: this.cfg.daily, tier: this.cfg.tier, review: this.cfg.review, folder: this.enabled ? this.folder : (this.cfg.folder || path.join(os.homedir(), 'Documents', 'Orbita Agent')), device: this.device };
  }
  emitStatus() {
    const st = this.status(); this.emit('status', st);
    if (this.enabled && this.chat.cfg) this.chat.req(`agents/${this.device}`, 'PUT', { state: st.state, task: st.task || null, step: st.step.slice(0, 200), spent: Math.round(st.spent * 100) / 100, daily: st.daily, at: { '.sv': 'timestamp' } }).catch(() => {});
  }

  start() {
    clearInterval(this.timer);
    if (!this.enabled) { this.state = 'off'; this.emitStatus(); return; }
    this.state = this.state === 'work' ? 'work' : 'idle'; this.emitStatus();
    this.timer = setInterval(() => this.tick(), 20000);
    setTimeout(() => this.tick(), 3000);
  }
  stopAll() { clearInterval(this.timer); this.stopFlag = true; if (this.state !== 'work') { this.state = this.enabled ? 'idle' : 'off'; this.emitStatus(); } }
  stopTask() { this.stopFlag = true; }

  // знайти наступну ділянку для агента
  nextTask() {
    for (const [pid, p] of Object.entries(this.chat.projects || {})) {
      if (!p || !p.sections) continue;
      const secs = Object.entries(p.sections).filter(([, s]) => s && s.owner === 'agent' && (s.status === 'todo' || !s.status) && (s.task || s.text))
        .sort((a, b) => (a[1].order || 0) - (b[1].order || 0));
      for (const [sid, s] of secs) {
        const lock = s.agentLock;
        if (lock && lock.device !== this.device && Date.now() - (lock.at || 0) < 15 * 60 * 1000) continue;
        return { pid, sid, title: s.title, project: p.title, goal: p.goal || '', task: s.task || s.text || '', previous: s.task ? s.text || '' : '', others: Object.entries(p.sections).filter(([k]) => k !== sid).map(([, x]) => x) };
      }
    }
    return null;
  }
  async tick() {
    if (!this.enabled || this.busy) return;
    if (!this.ai.keys.claude) { this.lastStep = 'Немає ключа Claude — агент працює лише на Claude'; this.emitStatus(); return; }
    if (this.cfg.daily && this.spent() >= this.cfg.daily) { this.state = 'limit'; this.lastStep = `Денний ліміт агента $${this.cfg.daily} вичерпано`; this.emitStatus(); return; }
    const t = this.nextTask(); if (!t) { if (this.state !== 'idle') { this.state = 'idle'; this.lastStep = ''; this.emitStatus(); } return; }
    this.busy = true; this.stopFlag = false; this.task = t; this.state = 'work';
    try { await this.run(t); }
    catch (e) {
      await this.log(t, 'Помилка: ' + e.message);
      await this.chat.updateSection(t.pid, t.sid, { status: 'review', note: 'Агент зупинився з помилкою: ' + e.message, by: 'agent' }).catch(() => {});
    } finally {
      this.busy = false; this.task = null; this.state = this.enabled ? 'idle' : 'off'; this.lastStep = ''; this.emitStatus();
      this.chat.req(`projects/${t.pid}/sections/${t.sid}/agentLock`, 'DELETE').catch(() => {});
    }
  }
  async log(t, text) {
    this.lastStep = text; this.emitStatus();
    await this.chat.req(`projects/${t.pid}/sections/${t.sid}/agentLog`, 'POST', { at: { '.sv': 'timestamp' }, text: String(text).slice(0, 400) }).catch(() => {});
  }

  // ---------- вікно браузера агента ----------
  browser() {
    if (this.win && !this.win.isDestroyed()) return this.win;
    this.win = new BrowserWindow({ width: 1280, height: 860, title: 'Orbita — браузер ШІ-агента', show: true, autoHideMenuBar: true,
      webPreferences: { partition: 'persist:orbita-agent', sandbox: true, contextIsolation: true } });
    this.win.webContents.setWindowOpenHandler(({ url }) => { this.win.loadURL(url).catch(() => {}); return { action: 'deny' }; });
    this.win.webContents.session.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    this.win.webContents.session.on('will-download', (_e, item) => { item.setSavePath(path.join(this.folder, path.basename(item.getFilename()))); });
    this.win.loadURL('about:blank');
    return this.win;
  }
  openBrowser(url) { const w = this.browser(); w.show(); w.focus(); if (url) w.loadURL(url).catch(() => {}); }
  async settle() { const w = this.browser(); for (let i = 0; i < 30 && w.webContents.isLoading(); i++) await new Promise(r => setTimeout(r, 300)); await new Promise(r => setTimeout(r, 700)); }
  async snapshot() { await this.settle(); return this.browser().webContents.executeJavaScript(SNAPSHOT_JS); }
  async element(ref) {
    return this.browser().webContents.executeJavaScript(`(() => { const el = document.querySelector('[data-orbita-ref="${Number(ref)}"]'); if (!el) return null;
      el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), type: el.getAttribute('type') || '', tag: el.tagName.toLowerCase(),
        label: (el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('title') || '').replace(/\\s+/g, ' ').slice(0, 120),
        form: !!el.closest('form') }; })()`);
  }

  async tool(name, input, t) {
    const w = this.browser(); const wc = w.webContents;
    switch (name) {
      case 'browser_open': {
        let url = String(input.url || '').trim(); if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
        if (!/^https:\/\//i.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) return 'Відкриваються лише адреси https://';
        await wc.loadURL(url).catch(() => {}); await this.settle();
        return `Відкрито: ${wc.getURL()} — «${wc.getTitle()}». Щоб побачити вміст, виклич browser_read.`;
      }
      case 'browser_read': { const s = await this.snapshot(); return `Адреса: ${s.url}\nЗаголовок: ${s.title}\n\nЕлементи:\n${s.elements || '(немає)'}\n\nТекст сторінки:\n${s.text}`; }
      case 'browser_click': case 'browser_type': case 'browser_select': {
        const el = await this.element(input.ref);
        if (!el) return `Елемента [${input.ref}] немає. Виклич browser_read ще раз.`;
        if (el.type === 'password') return 'Паролі агент не вводить. Додай вхід на сайт у needs_human.';
        if (name === 'browser_click' && RISKY.test(el.label)) return `Дія «${el.label}» може витратити гроші, щось надіслати чи видалити. Агент таке не робить — додай її в needs_human і продовжуй інше.`;
        if (name === 'browser_type' && input.submit && el.form && RISKY.test(await wc.executeJavaScript(`(document.querySelector('[data-orbita-ref="${Number(input.ref)}"]').closest('form').innerText || '').slice(0, 400)`).catch(() => ''))) {
          input.submit = false;
        }
        if (name === 'browser_select') {
          const ok = await wc.executeJavaScript(`(() => { const el = document.querySelector('[data-orbita-ref="${Number(input.ref)}"]'); const o = [...(el.options || [])].find(o => o.text.trim().toLowerCase().includes(${JSON.stringify(String(input.option || '').toLowerCase())})); if (!o) return false; el.value = o.value; el.dispatchEvent(new Event('change', { bubbles: true })); return o.text; })()`);
          return ok ? `Обрано «${ok}».` : 'Такого варіанта немає.';
        }
        const click = async () => { for (const type of ['mouseDown', 'mouseUp']) wc.sendInputEvent({ type, x: el.x, y: el.y, button: 'left', clickCount: 1 }); };
        await click(); await new Promise(r => setTimeout(r, 300));
        if (name === 'browser_type') {
          await wc.executeJavaScript(`(() => { const el = document.querySelector('[data-orbita-ref="${Number(input.ref)}"]'); el.focus(); if ('value' in el) { el.select && el.select(); } else { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } })()`);
          wc.insertText(String(input.text || ''));
          if (input.submit) { wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' }); wc.sendInputEvent({ type: 'char', keyCode: '\r' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' }); }
          await this.settle();
          return input.submit ? `Введено й надіслано Enter. Тепер: ${wc.getURL()}` : 'Введено.';
        }
        await this.settle();
        return `Натиснуто «${el.label || input.ref}». Тепер: ${wc.getURL()} — «${wc.getTitle()}».`;
      }
      case 'browser_scroll': await wc.executeJavaScript(`scrollBy(0, ${input.direction === 'up' ? -700 : 700})`); return 'Прокручено.';
      case 'browser_back': if (wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack()) { wc.navigationHistory ? wc.navigationHistory.goBack() : wc.goBack(); await this.settle(); } return `Тепер: ${wc.getURL()}`;
      case 'browser_screenshot': {
        await this.settle();
        const img = (await wc.capturePage()).resize({ width: 1024 });
        return [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: img.toJPEG(70).toString('base64') } }, { type: 'text', text: `Знімок ${wc.getURL()}` }];
      }
      case 'file_list': return fs.readdirSync(this.folder).map(f => { const st = fs.statSync(path.join(this.folder, f)); return `${f} (${Math.round(st.size / 1024)} КБ)`; }).join('\n') || '(порожньо)';
      case 'file_read': {
        const f = path.join(this.folder, path.basename(String(input.name || '')));
        if (!fs.existsSync(f)) return 'Файлу немає.';
        return fs.readFileSync(f, 'utf8').slice(0, 60000);
      }
      case 'file_write': {
        const name = path.basename(String(input.name || 'файл.txt'));
        if (!/\.(txt|md|csv|json|html?)$/i.test(name)) return 'Можна записувати лише txt, md, csv, json, html.';
        fs.writeFileSync(path.join(this.folder, name), String(input.content || ''));
        return `Записано ${name}.`;
      }
      case 'note': await this.log(t, input.text); return 'Записано в журнал.';
      default: return 'Невідомий інструмент.';
    }
  }

  async claude(body) {
    const res = await fetch(`${API}/v1/messages`, { method: 'POST', headers: { 'x-api-key': this.ai.keys.claude, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((j.error && j.error.message) || 'Claude: помилка ' + res.status);
    return j;
  }

  async run(t) {
    const tier = this.cfg.tier || 'std';
    const model = (this.ai.models.claude && this.ai.models.claude[tier]) || TIERS[tier].claude.ids[0];
    const [pi, po] = TIERS[tier].claude.price;
    await this.chat.updateSection(t.pid, t.sid, { status: 'work', by: 'agent' });
    await this.chat.req(`projects/${t.pid}/sections/${t.sid}/agentLock`, 'PUT', { device: this.device, at: { '.sv': 'timestamp' } });
    await this.log(t, `Почав роботу (${prettyModel(model)})`);
    const others = t.others.map(s => `- «${s.title}»: ${String(s.text || '').replace(/\s+/g, ' ').slice(0, 500) || '(порожньо)'}`).join('\n');
    const first = `Проєкт: «${t.project}». Мета проєкту: ${t.goal || '(не вказано)'}\n\nТвоя ділянка: «${t.title}».\n\nЗавдання:\n${t.task}\n\n` +
      (t.previous ? `Попередній результат цієї ділянки (доопрацюй його з урахуванням завдання):\n${t.previous.slice(0, 20000)}\n\n` : '') +
      (others ? `Інші ділянки проєкту (стисло):\n${others.slice(0, 12000)}\n\n` : '') + `Сьогодні ${new Date().toLocaleDateString('uk-UA')}. Робоча папка: ${this.folder}`;
    const messages = [{ role: 'user', content: first }];
    let cost = 0, final = null;
    for (let step = 1; step <= MAX_STEPS; step++) {
      if (this.stopFlag) throw new Error('Зупинено людиною');
      if (this.cfg.daily && this.spent() >= this.cfg.daily) throw new Error(`Денний ліміт агента $${this.cfg.daily} вичерпано`);
      this.prune(messages);
      const r = await this.claude({ model, max_tokens: 6000, system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }], tools: TOOLS, messages });
      const u = r.usage || {};
      const c = ((u.input_tokens || 0) * pi + (u.cache_creation_input_tokens || 0) * pi * 1.25 + (u.cache_read_input_tokens || 0) * pi * 0.1 + (u.output_tokens || 0) * po) / 1e6;
      cost += c; this.addSpent(c);
      messages.push({ role: 'assistant', content: r.content });
      const uses = r.content.filter(b => b.type === 'tool_use');
      if (!uses.length) { final = { result_markdown: r.content.filter(b => b.type === 'text').map(b => b.text).join('\n'), summary: 'Готово.' }; break; }
      const results = [];
      for (const tu of uses) {
        if (tu.name === 'finish') { final = tu.input; results.push({ type: 'tool_result', tool_use_id: tu.id, content: 'Прийнято.' }); continue; }
        this.lastStep = `Крок ${step}: ${tu.name.replace('browser_', 'браузер: ').replace('file_', 'файл: ')}${tu.input.url ? ' ' + tu.input.url : ''}`; this.emitStatus();
        let out; try { out = await this.tool(tu.name, tu.input || {}, t); } catch (e) { out = 'Помилка: ' + e.message; }
        results.push({ type: 'tool_result', tool_use_id: tu.id, content: typeof out === 'string' ? out.slice(0, 20000) : out });
      }
      messages.push({ role: 'user', content: results });
      if (final) break;
    }
    if (!final) throw new Error(`Не встиг за ${MAX_STEPS} кроків. Спростіть завдання або поділіть його на частини`);
    let text = String(final.result_markdown || '').trim();
    let note = final.summary || '';
    // перехресна перевірка результату іншими нейромережами
    if (this.cfg.review && text) {
      const reviewers = ORDER.filter(p => p !== 'claude' && this.ai.keys[p]);
      if (reviewers.length) {
        await this.log(t, `Перевіряють: ${reviewers.map(p => PROVIDERS[p].name).join(' і ')}`);
        const prompt = `Завдання ділянки «${t.title}» (проєкт «${t.project}», мета: ${t.goal}):\n${t.task}\n\nРезультат ШІ-агента:\n${text}`;
        const revs = await Promise.all(reviewers.map(async p => {
          const m = (this.ai.models[p] && this.ai.models[p][tier]) || TIERS[tier][p].ids[0];
          try {
            const r = await streamOne({ provider: p, model: m, key: this.ai.keys[p], system: 'Ти — незалежний рецензент. Перевір роботу ШІ-агента суворо й чесно. Формат: **Оцінка:** N/10 — чому. **Помилки:** список. **Що виправити:** список. Мовою завдання.', messages: [{ role: 'user', text: prompt }], onDelta: () => {}, maxTokens: 2500 });
            const [a, b] = TIERS[tier][p].price; const c = (r.inTok * a + r.outTok * b) / 1e6; cost += c; this.addSpent(c);
            return `### ${PROVIDERS[p].name}\n${r.text}`;
          } catch (e) { return null; }
        }));
        const ok = revs.filter(Boolean);
        if (ok.length) {
          const fix = await this.claude({ model, max_tokens: 8000, system: SYSTEM, messages: [{ role: 'user', content: `${prompt}\n\nЗауваження рецензентів:\n${ok.join('\n\n')}\n\nВиправ результат з урахуванням слушних зауважень. Видай лише повний виправлений текст ділянки в Markdown, без пояснень.` }] });
          const u = fix.usage || {}; const c = ((u.input_tokens || 0) * pi + (u.output_tokens || 0) * po) / 1e6; cost += c; this.addSpent(c);
          const fixed = fix.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
          if (fixed) text = fixed;
          const scores = ok.map(r => { const m = /оцінка[^0-9]{0,12}(\d{1,2})\s*\/\s*10/i.exec(r); return m ? `${r.split('\n')[0].replace('### ', '')} ${m[1]}/10` : null; }).filter(Boolean);
          if (scores.length) note += ` Перевірка: ${scores.join(', ')}; зауваження враховано.`;
        }
      }
    }
    const human = (final.needs_human || []).filter(Boolean);
    if (human.length) note += ` Потрібно зробити людині: ${human.join('; ')}.`;
    await this.chat.updateSection(t.pid, t.sid, { text: text || t.previous || '', status: 'review', note: `${note} Вартість: $${cost.toFixed(2)}.`.trim(), by: 'agent' });
    await this.log(t, `Готово, передано на перевірку людині. Вартість $${cost.toFixed(2)}`);
    if (human.length) await this.chat.send({ to: this.ownerOf(t), text: `ШІ-агент закінчив «${t.title}» у проєкті «${t.project}». Потрібна ваша дія: ${human.join('; ')}` }).catch(() => {});
  }
  ownerOf(t) { const p = this.chat.projects[t.pid] || {}; return p.owner || null; }
  // старі знімки й довгі сторінки прибираємо з історії — щоб кожен крок не дорожчав
  prune(messages) {
    let images = 0;
    for (let i = messages.length - 1; i >= 1; i--) {
      const m = messages[i]; if (m.role !== 'user' || !Array.isArray(m.content)) continue;
      const age = messages.length - i;
      for (const b of m.content) {
        if (b.type !== 'tool_result') continue;
        if (Array.isArray(b.content)) { if (b.content.some(x => x.type === 'image') && ++images > 2) b.content = '[старий знімок прибрано]'; }
        else if (age > 8 && typeof b.content === 'string' && b.content.length > 1500) b.content = b.content.slice(0, 1500) + '\n…[скорочено]';
      }
    }
  }
}

module.exports = { Agent, SNAPSHOT_JS, RISKY };
