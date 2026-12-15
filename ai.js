// Прямі запити до Claude (Anthropic), GPT (OpenAI) і Gemini (Google): відповідь, перехресна перевірка,
// виправлення за зауваженнями й перехресне створення. Ключі приходять із Google Таблиці адміністратора
// і живуть лише в пам’яті програми.
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ORDER = ['claude', 'gpt', 'gemini'];
// адреси API (змінні середовища — лише для перевірки на підставному сервері)
const URL_ = {
  claude: process.env.ORBITA_API_CLAUDE || 'https://api.anthropic.com',
  gpt: process.env.ORBITA_API_GPT || 'https://api.openai.com',
  gemini: process.env.ORBITA_API_GEMINI || 'https://generativelanguage.googleapis.com',
};
const PROVIDERS = {
  claude: { name: 'Claude', vendor: 'Anthropic' },
  gpt: { name: 'GPT', vendor: 'OpenAI' },
  gemini: { name: 'Gemini', vendor: 'Google' },
};
// Рівні: точні назви моделей (перша доступна) + запасний шаблон; ціна, $ за 1 млн токенів [вхід, вихід]
const TIERS = {
  econ: {
    claude: { ids: ['claude-haiku-5-5'], re: /haiku/, price: [0.10, 0.50] },
    gpt: { ids: ['gpt-6-luna'], re: /luna/, price: [0.10, 0.50] },
    gemini: { ids: ['gemini-3.1-flash-lite', 'gemini-3.1-flash-lite-preview'], re: /flash-lite/, price: [0.25, 1.50] },
  },
  std: {
    claude: { ids: ['claude-sonnet-5-5'], re: /sonnet/, price: [2, 10] },
    gpt: { ids: ['gpt-6.2-sol'], re: /-sol\b/, price: [2, 10] },
    gemini: { ids: ['gemini-3.1-pro-preview', 'gemini-3.1-pro'], re: /-pro\b/, price: [2, 12] },
  },
  max: {
    claude: { ids: ['claude-opus-5-5'], re: /opus/, price: [4, 20] },
    gpt: { ids: ['gpt-6.3-astra'], re: /astra/, price: [8, 40] },
    gemini: { ids: ['gemini-3.1-pro-preview', 'gemini-3.1-pro'], re: /-pro\b/, price: [2, 12] },
  },
};
const TIER_NAMES = { econ: 'Економ', std: 'Стандарт', max: 'Максимум' };
const SKIP_MODEL = /(audio|realtime|tts|image|embed|transcri|search|live|native|computer|robotics|codex|mini-|nano)/;

function prettyModel(id) {
  const out = [];
  for (const t of String(id || '').split('-').filter(t => !/^\d{8}$/.test(t))) {
    if (/^\d+$/.test(t) && out.length && /^\d+(\.\d+)*$/.test(out[out.length - 1])) out[out.length - 1] += '.' + t;
    else out.push(t);
  }
  return out.map(t => t === 'gpt' ? 'GPT' : /^\d/.test(t) ? t : t[0].toUpperCase() + t.slice(1)).join(' ');
}
const uid = () => Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
const today = () => new Date().toISOString().slice(0, 10);

// ---------- потокове читання SSE ----------
async function* sse(res, signal) {
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
  while (true) {
    if (signal && signal.aborted) { try { await reader.cancel(); } catch {} return; }
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
      const event = (chunk.match(/^event: ?(.*)$/m) || [])[1] || '';
      const data = chunk.split('\n').filter(l => l.startsWith('data:')).map(l => l.replace(/^data: ?/, '')).join('\n');
      if (data) yield { event, data };
    }
  }
}
function niceError(p, status, msg) {
  const n = PROVIDERS[p].name;
  if (status === 401 || status === 403) return `${n}: ключ не підходить або вимкнений. Адміністратору: перевірте ключ у Налаштуваннях`;
  if (status === 402 || /credit|balance|billing|quota|insufficient/i.test(msg)) return `${n}: закінчились гроші на рахунку ${PROVIDERS[p].vendor}. Адміністратору: поповніть баланс`;
  if (status === 429) return `${n}: забагато запитів одночасно. Спробуйте за хвилину`;
  if (status === 404) return `${n}: модель недоступна для цього ключа (${msg.slice(0, 80)})`;
  if (status >= 500) return `${n} зараз перевантажений. Спробуйте ще раз або оберіть іншу нейромережу`;
  return `${n}: ${msg || 'помилка ' + status}`;
}
async function fail(p, res) {
  let msg = '';
  try { const t = await res.text(); try { const j = JSON.parse(t); msg = (j.error && (j.error.message || j.error.status)) || j.message || t; } catch { msg = t; } } catch {}
  throw new Error(niceError(p, res.status, String(msg)));
}

// ---------- вміст повідомлень ----------
// msg: { role: 'user'|'assistant', text, files?: [{ name, mime, data(base64) }] }
const isText = (f) => /^text\/|json|csv|xml|markdown/.test(f.mime) || /\.(txt|md|csv|json|xml|html?|log|ya?ml)$/i.test(f.name);
function textOfFile(f) { return `Файл «${f.name}»:\n\`\`\`\n${Buffer.from(f.data, 'base64').toString('utf8').slice(0, 400000)}\n\`\`\``; }
function partsClaude(m) {
  if (!m.files || !m.files.length) return m.text;
  const c = [];
  for (const f of m.files) {
    if (isText(f)) c.push({ type: 'text', text: textOfFile(f) });
    else if (f.mime === 'application/pdf') c.push({ type: 'document', source: { type: 'base64', media_type: f.mime, data: f.data }, title: f.name });
    else if (/^image\//.test(f.mime)) c.push({ type: 'image', source: { type: 'base64', media_type: f.mime, data: f.data } });
  }
  c.push({ type: 'text', text: m.text || '(див. файли)' });
  return c;
}
function partsGpt(m) {
  if (!m.files || !m.files.length || m.role !== 'user') return m.text;
  const c = [];
  for (const f of m.files) {
    if (isText(f)) c.push({ type: 'text', text: textOfFile(f) });
    else if (f.mime === 'application/pdf') c.push({ type: 'file', file: { filename: f.name, file_data: `data:${f.mime};base64,${f.data}` } });
    else if (/^image\//.test(f.mime)) c.push({ type: 'image_url', image_url: { url: `data:${f.mime};base64,${f.data}` } });
  }
  c.push({ type: 'text', text: m.text || '(див. файли)' });
  return c;
}
function partsGemini(m) {
  const p = [];
  for (const f of m.files || []) {
    if (isText(f)) p.push({ text: textOfFile(f) });
    else if (f.mime === 'application/pdf' || /^image\//.test(f.mime)) p.push({ inline_data: { mime_type: f.mime, data: f.data } });
  }
  p.push({ text: m.text || '(див. файли)' });
  return p;
}

// ---------- запит до однієї моделі ----------
async function streamOne({ provider, model, key, system, messages, onDelta, signal, maxTokens = 8000 }) {
  let text = '', inTok = 0, outTok = 0;
  if (provider === 'claude') {
    const res = await fetch(`${URL_.claude}/v1/messages`, {
      method: 'POST', signal,
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: maxTokens, system, stream: true, messages: messages.map(m => ({ role: m.role, content: partsClaude(m) })) }),
    });
    if (!res.ok) await fail(provider, res);
    for await (const { event, data } of sse(res, signal)) {
      let d; try { d = JSON.parse(data); } catch { continue; }
      if (event === 'message_start') { const u = d.message.usage || {}; inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0); }
      else if (event === 'content_block_delta' && d.delta && d.delta.type === 'text_delta') { text += d.delta.text; onDelta(text); }
      else if (event === 'message_delta' && d.usage) outTok = d.usage.output_tokens || outTok;
      else if (event === 'error') throw new Error(niceError(provider, 500, (d.error && d.error.message) || ''));
    }
  } else if (provider === 'gpt') {
    const res = await fetch(`${URL_.gpt}/v1/chat/completions`, {
      method: 'POST', signal,
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, stream: true, stream_options: { include_usage: true }, max_completion_tokens: Math.max(maxTokens, 16000),
        messages: [{ role: 'system', content: system }, ...messages.map(m => ({ role: m.role, content: partsGpt(m) }))] }),
    });
    if (!res.ok) await fail(provider, res);
    for await (const { data } of sse(res, signal)) {
      if (data === '[DONE]') break;
      let d; try { d = JSON.parse(data); } catch { continue; }
      if (d.error) throw new Error(niceError(provider, 500, d.error.message || ''));
      const piece = d.choices && d.choices[0] && d.choices[0].delta && d.choices[0].delta.content;
      if (piece) { text += piece; onDelta(text); }
      if (d.usage) { inTok = d.usage.prompt_tokens || 0; outTok = d.usage.completion_tokens || 0; }
    }
  } else {
    const res = await fetch(`${URL_.gemini}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
      method: 'POST', signal,
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, generationConfig: { maxOutputTokens: Math.max(maxTokens, 24000) },
        contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: partsGemini(m) })) }),
    });
    if (!res.ok) await fail(provider, res);
    for await (const { data } of sse(res, signal)) {
      let d; try { d = JSON.parse(data); } catch { continue; }
      if (d.error) throw new Error(niceError(provider, d.error.code || 500, d.error.message || ''));
      const parts = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
      for (const p of parts) if (p.text && !p.thought) { text += p.text; onDelta(text); }
      const u = d.usageMetadata; if (u) { inTok = u.promptTokenCount || inTok; outTok = (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0); }
    }
  }
  return { text, inTok, outTok };
}

async function listModels(provider, key) {
  const ctl = AbortSignal.timeout(15000);
  if (provider === 'claude') {
    const r = await fetch(`${URL_.claude}/v1/models?limit=1000`, { signal: ctl, headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } });
    if (!r.ok) await fail(provider, r);
    return (await r.json()).data.map(m => m.id);
  }
  if (provider === 'gpt') {
    const r = await fetch(`${URL_.gpt}/v1/models`, { signal: ctl, headers: { authorization: `Bearer ${key}` } });
    if (!r.ok) await fail(provider, r);
    return (await r.json()).data.map(m => m.id);
  }
  const r = await fetch(`${URL_.gemini}/v1beta/models?pageSize=1000`, { signal: ctl, headers: { 'x-goog-api-key': key } });
  if (!r.ok) await fail(provider, r);
  return ((await r.json()).models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''));
}
function pickModel(available, spec) {
  if (!available) return spec.ids[0];
  for (const id of spec.ids) if (available.includes(id)) return id;
  const hits = available.filter(id => spec.re.test(id) && !SKIP_MODEL.test(id)).sort().reverse();
  return hits[0] || null;
}

// ---------- підказки ----------
const SYSTEM_MAIN = 'Ти — помічник у робочій програмі Orbita. Відповідай мовою користувача, по суті, без води. Для структури використовуй Markdown (заголовки, списки, таблиці), коли це допомагає.';
const SYSTEM_REVIEW = `Ти — незалежний рецензент. Інша нейромережа виконала завдання користувача; перевір її роботу суворо й чесно.
Відповідай мовою завдання, у такому форматі:
**Оцінка:** N/10 — одне речення, чому.
**Помилки й неточності:** нумерований список (факти, цифри, логіка, код). Якщо немає — «Не знайдено».
**Чого бракує:** що варто додати.
**Що виправити:** конкретні правки, від найважливішої.
Не переписуй усю відповідь. Не хвали без причини.`;
const SYSTEM_SYNTH = 'Ти збираєш фінальну відповідь із чернеток трьох нейромереж. Візьми найкраще з кожної, виправ помилки й суперечності, прибери повтори. Відповідай мовою завдання. Видай лише готовий результат, без пояснень, звідки що взято.';

function transcript(items, upto) {
  const out = [];
  for (const it of items) {
    if (it.id === upto) { if (it.kind === 'answer') out.push(`### Відповідь (${PROVIDERS[it.provider].name})\n${it.text}`); break; }
    if (it.kind === 'user') out.push(`### Користувач\n${it.text}${it.files && it.files.length ? `\n[Файли: ${it.files.map(f => f.name).join(', ')}]` : ''}`);
    else if (it.kind === 'answer' && it.status === 'done') out.push(`### Відповідь (${PROVIDERS[it.provider].name})\n${it.text}`);
  }
  const s = out.join('\n\n');
  return s.length > 120000 ? '…\n' + s.slice(-120000) : s;
}

class Ai extends EventEmitter {
  constructor({ dir, getSettings, saveSettings, sync, chatBase, context }) {
    super();
    this.context = context || (() => '');
    this.dir = dir; this.getSettings = getSettings; this.saveSettings = saveSettings; this.sync = sync; this.chatBase = chatBase;
    this.keys = {}; this.models = {}; this.health = {}; this.daily = 5; this.configAt = null; this.configError = null;
    this.convs = new Map(); this.running = new Map(); this.pendingUsage = { usd: 0, n: 0 }; this.emitT = new Map();
    fs.mkdirSync(path.join(dir, 'ai-files'), { recursive: true });
    for (const c of Object.values(this.readJSON(path.join(dir, 'ai-chats.json'), {}))) this.convs.set(c.id, c);
    setInterval(() => this.flushUsage(), 60 * 1000);
  }
  readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fb; } }
  persist() {
    clearTimeout(this.persistT);
    this.persistT = setTimeout(() => {
      try { fs.writeFileSync(path.join(this.dir, 'ai-chats.json'), JSON.stringify(Object.fromEntries(this.convs))); } catch {}
    }, 400);
  }

  // ---------- налаштування з таблиці ----------
  async loadConfig() {
    const s = this.getSettings();
    if (!this.sync.configured || !s.email) { this.configError = 'Ще не підключено Google Таблицю'; this.emit('status', this.status()); return; }
    try {
      const r = await this.sync.call('aiConfig', { email: s.email });
      this.keys = r.keys || {}; this.daily = Number(r.daily) >= 0 ? Number(r.daily) : 5; this.configAt = Date.now(); this.configError = null;
      if (r.spentToday != null) this.mergeSpent(Number(r.spentToday) || 0);
      await this.resolveModels();
    } catch (e) { this.configError = e.message; }
    this.emit('status', this.status());
  }
  async resolveModels() {
    await Promise.all(ORDER.map(async p => {
      if (!this.keys[p]) { this.health[p] = { ok: false, error: 'Ключ ще не додано' }; this.models[p] = {}; return; }
      let avail = null;
      try { avail = await listModels(p, this.keys[p]); this.health[p] = { ok: true }; }
      catch (e) { this.health[p] = { ok: false, error: e.message }; }
      this.models[p] = {};
      for (const t of Object.keys(TIERS)) this.models[p][t] = pickModel(avail, TIERS[t][p]) || TIERS[t][p].ids[0];
    }));
  }
  spent() { const a = this.getSettings().aiSpend || {}; return a.date === today() ? a.usd || 0 : 0; }
  mergeSpent(usd) { const cur = this.spent(); if (usd > cur) this.saveSettings({ ...this.getSettings(), aiSpend: { date: today(), usd } }); }
  addSpent(usd) {
    this.saveSettings({ ...this.getSettings(), aiSpend: { date: today(), usd: this.spent() + usd } });
    this.pendingUsage.usd += usd; this.pendingUsage.n++;
    this.emit('status', this.status());
  }
  async flushUsage() {
    const u = this.pendingUsage; if (!u.n || !this.sync.configured) return;
    this.pendingUsage = { usd: 0, n: 0 };
    try { await this.sync.call('usage', { email: this.getSettings().email, date: today(), usd: Math.round(u.usd * 1e5) / 1e5, n: u.n }); }
    catch { this.pendingUsage.usd += u.usd; this.pendingUsage.n += u.n; }
  }
  status() {
    return {
      providers: Object.fromEntries(ORDER.map(p => [p, { name: PROVIDERS[p].name, ok: !!(this.health[p] && this.health[p].ok), hasKey: !!this.keys[p], error: this.health[p] && this.health[p].error || null,
        models: Object.fromEntries(Object.keys(TIERS).map(t => [t, this.models[p] && this.models[p][t] ? prettyModel(this.models[p][t]) : null])) }])),
      tiers: Object.fromEntries(Object.keys(TIERS).map(t => [t, { name: TIER_NAMES[t], price: Object.fromEntries(ORDER.map(p => [p, TIERS[t][p].price])) }])),
      daily: this.daily, spent: this.spent(), loaded: !!this.configAt, error: this.configError,
    };
  }
  // понад денний ліміт — лише «Економ»; понад півтора ліміту — стоп до завтра
  checkLimit(tier) {
    if (!this.daily) return tier;
    const s = this.spent();
    if (s >= this.daily * 1.5) throw new Error(`Денний ліміт витрат ($${this.daily}) вичерпано. Завтра він оновиться; якщо треба зараз — напишіть адміністратору`);
    if (s >= this.daily && tier !== 'econ') { this.emit('notice', `Денний ліміт $${this.daily} вичерпано — до кінця дня працює рівень «Економ»`); return 'econ'; }
    return tier;
  }
  ready(p) {
    if (!this.keys[p]) throw new Error(this.configError && !this.configAt ? `Немає зв’язку з таблицею: ${this.configError}` : `${PROVIDERS[p].name} ще не підключено: адміністратор має додати ключ у Налаштуваннях`);
  }

  // ---------- розмови ----------
  list() {
    return [...this.convs.values()].sort((a, b) => b.updated - a.updated).map(c => ({ id: c.id, title: c.title, updated: c.updated, author: c.author, project: c.project || null, section: c.section || null }));
  }
  get(id) { return this.convs.get(id) || null; }
  create(opts = {}) {
    const c = { id: uid(), title: opts.title || 'Нова розмова', created: Date.now(), updated: Date.now(), author: opts.author || 'claude', tier: opts.tier || 'std', items: [], project: opts.project || null, section: opts.section || null };
    this.convs.set(c.id, c); this.changed(c, true); return c;
  }
  remove(id) { this.stop(id); this.convs.delete(id); this.persist(); this.emit('list', this.list()); this.remote(id, null); }
  rename(id, title) { const c = this.convs.get(id); if (!c) return; c.title = String(title).slice(0, 120) || c.title; this.changed(c, true); }
  changed(c, now) {
    c.updated = Date.now();
    clearTimeout(this.emitT.get(c.id));
    const fire = () => { this.emit('conv', c); this.persist(); };
    if (now) { fire(); this.emit('list', this.list()); this.remote(c.id, c); }
    else this.emitT.set(c.id, setTimeout(fire, 70));
  }
  // копія розмови в базі команди — щоб бачити її на інших пристроях (без самих файлів)
  remote(id, c) {
    const base = this.chatBase(); if (!base) return;
    const key = String(this.getSettings().email || '').toLowerCase().replace(/\./g, ',').replace(/@/g, '_at_');
    const body = c ? JSON.stringify({ ...c, items: c.items.map(it => ({ ...it, files: (it.files || []).map(({ name, mime, size }) => ({ name, mime, size })) })) }) : 'null';
    fetch(`${base}/aiChats/${key}/${id}.json`, { method: c ? 'PUT' : 'DELETE', headers: { 'content-type': 'application/json' }, body: c ? body : undefined }).catch(() => {});
  }
  async pullRemote() {
    const base = this.chatBase(); if (!base) return;
    const key = String(this.getSettings().email || '').toLowerCase().replace(/\./g, ',').replace(/@/g, '_at_');
    try {
      const r = await fetch(`${base}/aiChats/${key}.json`); if (!r.ok) return;
      const all = await r.json() || {};
      let n = 0;
      for (const c of Object.values(all)) {
        if (!c || !c.id) continue;
        const loc = this.convs.get(c.id);
        if (this.busy(c.id)) continue;
        if (!loc || (c.updated || 0) > (loc.updated || 0)) {
          // файли з комп’ютера в копії бази лежать без вмісту — зберігаємо локальні посилання
          const files = new Map(); if (loc) for (const it of loc.items) if (it.files) files.set(it.id, it.files);
          const items = (c.items || []).map(it => files.has(it.id) ? { ...it, files: files.get(it.id) } : it);
          this.convs.set(c.id, { ...c, items }); n++;
          this.emit('conv', this.convs.get(c.id));
        }
      }
      if (n) { this.persist(); this.emit('list', this.list()); }
    } catch {}
  }

  saveFile(f) {
    const id = uid();
    fs.writeFileSync(path.join(this.dir, 'ai-files', id), Buffer.from(f.data, 'base64'));
    return { id, name: String(f.name).slice(0, 160), mime: f.mime || 'application/octet-stream', size: f.size || Buffer.from(f.data, 'base64').length };
  }
  loadFiles(files) {
    return (files || []).map(f => { try { return { ...f, data: fs.readFileSync(path.join(this.dir, 'ai-files', f.id)).toString('base64') }; } catch { return null; } }).filter(Boolean);
  }
  // історія для автора: питання + підсумкова відповідь на кожне з них
  // (виправлена версія чи зібрана з трьох замінює попередню; без відповіді — чернетка автора)
  history(c, uptoId) {
    const out = [];
    let seg = null;
    const close = () => {
      if (!seg) return;
      const done = seg.answers.filter(a => a.status === 'done' && a.text);
      let text = done.length ? done[done.length - 1].text : null;
      if (!text && seg.drafts) { const d = seg.drafts.list.find(x => x.provider === c.author && x.status === 'done') || seg.drafts.list.find(x => x.status === 'done'); if (d) text = d.text; }
      if (text) out.push({ role: 'assistant', text });
      seg = null;
    };
    for (const it of c.items) {
      if (it.id === uptoId) break;
      if (it.kind === 'user') { close(); out.push({ role: 'user', text: it.text, files: this.loadFiles(it.files) }); seg = { answers: [], drafts: null }; }
      else if (seg && it.kind === 'answer') seg.answers.push(it);
      else if (seg && it.kind === 'drafts') seg.drafts = it;
    }
    close();
    // поспіль два повідомлення однієї ролі API не приймають — склеюємо
    const merged = [];
    for (const m of out) {
      const last = merged[merged.length - 1];
      if (last && last.role === m.role) { last.text += '\n\n' + m.text; last.files = [...(last.files || []), ...(m.files || [])]; }
      else merged.push({ ...m });
    }
    return merged;
  }
  filesOf(c) { return this.loadFiles(c.items.filter(i => i.kind === 'user').flatMap(i => i.files || [])); }

  async run(c, target, { provider, tier, system, messages, maxTokens }) {
    const model = (this.models[provider] && this.models[provider][tier]) || TIERS[tier][provider].ids[0];
    Object.assign(target, { provider, tier, model: prettyModel(model), text: '', status: 'streaming', error: null, cost: 0, ts: Date.now() });
    this.changed(c);
    const ac = new AbortController();
    const set = this.running.get(c.id) || new Set(); set.add(ac); this.running.set(c.id, set);
    try {
      this.ready(provider);
      const r = await streamOne({ provider, model, key: this.keys[provider], system, messages, signal: ac.signal, maxTokens,
        onDelta: (t) => { target.text = t; this.changed(c); } });
      const [pi, po] = TIERS[tier][provider].price;
      target.cost = (r.inTok * pi + r.outTok * po) / 1e6; target.inTok = r.inTok; target.outTok = r.outTok;
      target.status = ac.signal.aborted ? 'stopped' : 'done';
      if (!target.text) { target.status = 'error'; target.error = 'Порожня відповідь. Спробуйте ще раз'; }
      this.addSpent(target.cost);
    } catch (e) {
      if (ac.signal.aborted) { target.status = target.text ? 'stopped' : 'error'; target.error = target.text ? null : 'Зупинено'; }
      else { target.status = 'error'; target.error = e.message; }
    } finally {
      set.delete(ac);
      this.changed(c, true);
    }
    return target;
  }
  ctx(c) { try { const t = this.context(c); return t ? t + '\n\n' : ''; } catch { return ''; } }
  sys(c) { const t = this.ctx(c); return t ? `${SYSTEM_MAIN}\n\n${t}` : SYSTEM_MAIN; }
  stop(id) { const set = this.running.get(id); if (set) for (const ac of set) ac.abort(); }
  busy(id) { const s = this.running.get(id); return !!(s && s.size); }

  // Нове питання: одна модель або «Усі три» (перехресне створення)
  async send({ convId, text, files, author, tier, mode }) {
    let c = this.convs.get(convId) || this.create({ author, tier });
    if (this.busy(c.id)) throw new Error('Зачекайте, поки закінчиться попередня відповідь');
    tier = this.checkLimit(tier || c.tier);
    c.author = author || c.author; c.tier = tier;
    const saved = (files || []).map(f => this.saveFile(f));
    const u = { id: uid(), kind: 'user', text: String(text || '').trim(), files: saved, ts: Date.now(), by: this.getSettings().email };
    if (!u.text && !saved.length) throw new Error('Напишіть запит');
    if (c.title === 'Нова розмова') c.title = (u.text || saved[0].name).replace(/\s+/g, ' ').slice(0, 70);
    c.items.push(u);
    const messages = this.history(c);
    if (mode === 'cross') {
      const it = { id: uid(), kind: 'drafts', list: ORDER.filter(p => this.keys[p]).map(p => ({ provider: p })), ts: Date.now() };
      if (it.list.length < 2) throw new Error('Для перехресного створення потрібні щонайменше дві підключені нейромережі');
      c.items.push(it); this.changed(c, true);
      await Promise.all(it.list.map(d => this.run(c, d, { provider: d.provider, tier, system: this.sys(c), messages })));
    } else {
      const a = { id: uid(), kind: 'answer' }; c.items.push(a); this.changed(c, true);
      await this.run(c, a, { provider: c.author, tier, system: this.sys(c), messages });
    }
    return c.id;
  }
  // Повторити відповідь (той самий автор або інший)
  async retry({ convId, itemId, provider }) {
    const c = this.convs.get(convId); if (!c) return;
    const a = c.items.find(i => i.id === itemId); if (!a || a.kind !== 'answer') return;
    const tier = this.checkLimit(a.tier || c.tier);
    const sys = a.label === 'synthesis' ? SYSTEM_SYNTH + this.ctx(c) : this.sys(c);
    const messages = a.prompt ? [...this.history(c, a.id), { role: 'user', text: a.prompt }] : this.history(c, a.id);
    await this.run(c, a, { provider: provider || a.provider, tier, system: sys, messages: this.mergeTail(messages) });
  }
  mergeTail(ms) { const out = []; for (const m of ms) { const l = out[out.length - 1]; if (l && l.role === m.role) l.text += '\n\n' + m.text; else out.push({ ...m }); } return out; }

  // Надіслати на перевірку: дві інші нейромережі рецензують відповідь
  async review({ convId, answerId, draftsId, provider }) {
    const c = this.convs.get(convId); if (!c) return;
    let ans, ansProvider;
    if (draftsId) { const d = c.items.find(i => i.id === draftsId); ans = d && d.list.find(x => x.provider === provider); ansProvider = provider; }
    else { ans = c.items.find(i => i.id === answerId); ansProvider = ans && ans.provider; }
    if (!ans || !ans.text) throw new Error('Немає відповіді для перевірки');
    const tier = this.checkLimit(ans.tier || c.tier);
    const reviewers = ORDER.filter(p => p !== ansProvider && this.keys[p]);
    if (!reviewers.length) throw new Error('Для перевірки потрібна ще хоча б одна підключена нейромережа');
    const it = { id: uid(), kind: 'reviews', of: answerId || draftsId, ofProvider: ansProvider, list: reviewers.map(p => ({ provider: p })), ts: Date.now() };
    const pos = c.items.findIndex(i => i.id === (answerId || draftsId));
    let at = pos + 1; while (c.items[at] && c.items[at].kind === 'reviews') at++;
    c.items.splice(at, 0, it); this.changed(c, true);
    const hist = transcript(c.items, answerId || '__none__');
    const task = draftsId ? `${transcript(c.items, draftsId)}\n\n### Відповідь (${PROVIDERS[ansProvider].name})\n${ans.text}` : hist;
    const prompt = `${this.ctx(c)}Нижче — розмова користувача з нейромережею ${PROVIDERS[ansProvider].name}. Перевір ОСТАННЮ відповідь.\n\n${task}`;
    const files = this.filesOf(c);
    await Promise.all(it.list.map(r => this.run(c, r, { provider: r.provider, tier, system: SYSTEM_REVIEW, messages: [{ role: 'user', text: prompt, files }], maxTokens: 3000 })));
  }
  // Виправити з урахуванням зауважень — автор перероблює свою відповідь
  async revise({ convId, reviewsId }) {
    const c = this.convs.get(convId); if (!c) return;
    const rv = c.items.find(i => i.id === reviewsId); if (!rv) return;
    const done = rv.list.filter(r => r.status === 'done' && r.text);
    if (!done.length) throw new Error('Дочекайтеся зауважень рецензентів');
    const target = c.items.find(i => i.id === rv.of);
    let original = target && target.kind === 'answer' ? target.text : (target && target.list.find(x => x.provider === rv.ofProvider) || {}).text;
    const tier = this.checkLimit((target && target.tier) || c.tier);
    const prompt = `Твою відповідь перевірили інші нейромережі. Ось їхні зауваження:\n\n${done.map(r => `### ${PROVIDERS[r.provider].name}\n${r.text}`).join('\n\n')}\n\n` +
      `Ось твоя відповідь:\n\n${original}\n\nВиправ її з урахуванням слушних зауважень і видай повну виправлену версію. Якщо якесь зауваження хибне — не враховуй його. Наприкінці додай короткий розділ «Що змінено» (2–5 пунктів).`;
    const hist = this.history(c, target && target.kind === 'answer' ? target.id : rv.of);
    const a = { id: uid(), kind: 'answer', label: 'revision', prompt };
    let at = c.items.findIndex(i => i.id === reviewsId) + 1;
    c.items.splice(at, 0, a); this.changed(c, true);
    await this.run(c, a, { provider: rv.ofProvider, tier, system: this.sys(c), messages: this.mergeTail([...hist, { role: 'user', text: prompt }]) });
  }
  // Зібрати найкраще з трьох чернеток
  async synthesize({ convId, draftsId, provider }) {
    const c = this.convs.get(convId); if (!c) return;
    const d = c.items.find(i => i.id === draftsId); if (!d) return;
    const ok = d.list.filter(x => x.status === 'done' && x.text);
    if (ok.length < 2) throw new Error('Потрібні щонайменше дві готові чернетки');
    const tier = this.checkLimit(ok[0].tier || c.tier);
    const prompt = `Завдання й розмова:\n\n${transcript(c.items, draftsId)}\n\nЧернетки:\n\n${ok.map(x => `### ${PROVIDERS[x.provider].name}\n${x.text}`).join('\n\n')}\n\nЗбери з них одну найкращу відповідь.`;
    const a = { id: uid(), kind: 'answer', label: 'synthesis' };
    let at = c.items.findIndex(i => i.id === draftsId) + 1;
    while (c.items[at] && c.items[at].kind === 'reviews') at++;
    c.items.splice(at, 0, a); this.changed(c, true);
    await this.run(c, a, { provider: provider || c.author, tier, system: SYSTEM_SYNTH + this.ctx(c), messages: [{ role: 'user', text: prompt, files: this.filesOf(c) }] });
  }

  // Разове питання без розмови (помічник програми, підсумки)
  async ask({ text, system, provider, tier = 'econ' }) {
    provider = provider || ORDER.find(p => this.keys[p]);
    if (!provider) throw new Error('Нейромережі ще не підключено: адміністратор має додати ключі в Налаштуваннях');
    tier = this.checkLimit(tier);
    const model = (this.models[provider] && this.models[provider][tier]) || TIERS[tier][provider].ids[0];
    const r = await streamOne({ provider, model, key: this.keys[provider], system: system || SYSTEM_MAIN, messages: [{ role: 'user', text }], onDelta: () => {}, maxTokens: 2000 });
    const [pi, po] = TIERS[tier][provider].price; this.addSpent((r.inTok * pi + r.outTok * po) / 1e6);
    return r.text;
  }
  // Перевірка ключів адміністратором до збереження
  static async testKey(provider, key) { const ids = await listModels(provider, key); return ids.length; }
}

module.exports = { Ai, ORDER, PROVIDERS, TIERS, TIER_NAMES, prettyModel, streamOne, listModels, pickModel };
