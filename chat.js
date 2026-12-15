// Командний чат через Firebase Realtime Database (REST + потокові оновлення, без SDK).
// Структура: /teams/{teamId}/
//   channels/general/messages/{id}: { from, name, text, ts, link? }
//   dm/{keyA__keyB}/messages/{id}
//   inbox/{myKey}/{otherKey}: { last, preview, from }
//   presence/{key}: { name, email, online, at }
//   reads/{key}/{general | dm_<key>}: ts — що прочитано (спільне для комп’ютера й телефона)
//   projects/{id}: { title, goal, owner, created, updated, sections/{sid}: { title, order, owner, status, text, updated, by, editing } }
// Доступ: знає teamId (у коді запрошення) — має доступ. Корінь бази закритий правилами.
const { EventEmitter } = require('events');

const keyOf = (email) => String(email || '').trim().toLowerCase().replace(/\./g, ',').replace(/@/g, '_at_').replace(/[#$\[\]\/]/g, '_');
const emailOf = (key) => String(key).replace(/_at_/g, '@').replace(/,/g, '.');
const pairKey = (a, b) => [keyOf(a), keyOf(b)].sort().join('__');
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Chat extends EventEmitter {
  constructor(getSettings) {
    super();
    this.getSettings = getSettings;
    this.streams = new Map();     // path -> { abort }
    this.general = {};            // id -> msg
    this.dms = {};                // otherEmail -> { id -> msg }
    this.inbox = {};              // otherEmail -> { last, preview, from }
    this.presence = {};           // email -> { name, online, at }
    this.prompts = {};            // id -> { title, text, author, name, ts, uses }
    this.pins = {};               // msgId -> { by, ts }
    this.projects = {};           // id -> проєкт
    this.agents = {};             // комп’ютер-агент -> стан
    this.skills = {};             // навички ШІ-агента
    this.timer = null;
    this.status = 'off';
  }

  get cfg() { const s = this.getSettings(); return s.chat && s.chat.dbUrl && s.chat.teamId ? s.chat : null; }
  get me() { return String(this.getSettings().email || '').toLowerCase(); }
  base() { const c = this.cfg; return `${c.dbUrl.replace(/\/+$/, '')}/teams/${c.teamId}`; }

  async req(path, method = 'GET', body) {
    const res = await fetch(`${this.base()}/${path}.json`, {
      method, headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const t = await res.text().catch(() => '');
      throw new Error(res.status === 401 || res.status === 403 ? 'Firebase відхилив доступ: перевірте правила бази' : `Firebase: HTTP ${res.status} ${t.slice(0, 120)}`);
    }
    return res.json();
  }

  // Потокове читання (Server-Sent Events) з автоматичним перепідключенням
  listen(path, query, onEvent) {
    this.unlisten(path);
    const ctl = { stopped: false, abort: null };
    this.streams.set(path, ctl);
    (async () => {
      let delay = 1000;
      while (!ctl.stopped && this.cfg) {
        const ac = new AbortController(); ctl.abort = () => ac.abort();
        try {
          const res = await fetch(`${this.base()}/${path}.json${query ? '?' + query : ''}`, { headers: { Accept: 'text/event-stream' }, signal: ac.signal });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          this.setStatus('online');
          delay = 1000;
          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let buf = '';
          while (!ctl.stopped) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            let i;
            while ((i = buf.indexOf('\n\n')) >= 0) {
              const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
              const ev = (chunk.match(/^event: (.*)$/m) || [])[1];
              const data = (chunk.match(/^data: (.*)$/m) || [])[1];
              if (ev === 'put' || ev === 'patch') { try { onEvent(ev, JSON.parse(data)); } catch {} }
              if (ev === 'cancel' || ev === 'auth_revoked') throw new Error('Доступ скасовано правилами бази');
            }
          }
        } catch (e) {
          if (ctl.stopped) break;
          this.setStatus('reconnecting', e.message);
        }
        if (ctl.stopped) break;
        await sleep(delay); delay = Math.min(delay * 2, 30000);
      }
    })();
  }
  unlisten(path) { const s = this.streams.get(path); if (s) { s.stopped = true; s.abort && s.abort(); this.streams.delete(path); } }
  setStatus(st, msg) { if (this.status !== st) { this.status = st; this.emit('status', { status: st, message: msg || '' }); } }

  // застосувати put/patch до локального об'єкта колекції
  static apply(coll, ev, { path, data }) {
    if (path === '/') {
      if (ev === 'put') { for (const k of Object.keys(coll)) delete coll[k]; if (data) Object.assign(coll, data); }
      else if (data) Object.assign(coll, data);
      return;
    }
    const [k, ...rest] = path.replace(/^\//, '').split('/');
    if (!rest.length) { if (data === null) delete coll[k]; else if (ev === 'patch') coll[k] = { ...(coll[k] || {}), ...data }; else coll[k] = data; }
    else { coll[k] = coll[k] || {}; let o = coll[k]; for (let j = 0; j < rest.length - 1; j++) o = o[rest[j]] = o[rest[j]] || {}; o[rest[rest.length - 1]] = data; }
  }

  start() {
    this.stop();
    if (!this.cfg || !this.me) { this.setStatus('off'); return; }
    this.setStatus('connecting');
    const myKey = keyOf(this.me);
    this.listen('channels/general/messages', 'orderBy="$key"&limitToLast=300', (ev, d) => {
      const before = new Set(Object.keys(this.general));
      Chat.apply(this.general, ev, d);
      const fresh = Object.entries(this.general).filter(([k]) => !before.has(k)).map(([id, m]) => ({ id, ...m }));
      this.emit('general', this.general, d.path === '/' ? [] : fresh);
    });
    this.listen(`inbox/${myKey}`, '', (ev, d) => {
      const raw = {};
      for (const [k, v] of Object.entries(this.inbox)) raw[keyOf(k)] = v;
      Chat.apply(raw, ev, d);
      const prev = this.inbox;
      this.inbox = Object.fromEntries(Object.entries(raw).map(([k, v]) => [emailOf(k), v]));
      const fresh = d.path === '/' ? [] : Object.entries(this.inbox).filter(([e, v]) => v && v.from !== this.me && (!prev[e] || prev[e].last !== v.last)).map(([e, v]) => ({ with: e, ...v }));
      this.emit('inbox', this.inbox, fresh);
    });
    this.listen('presence', '', (ev, d) => {
      const raw = {};
      for (const [k, v] of Object.entries(this.presence)) raw[keyOf(k)] = v;
      Chat.apply(raw, ev, d);
      this.presence = Object.fromEntries(Object.entries(raw).map(([k, v]) => [emailOf(k), v]));
      this.emit('presence', this.presence);
    });
    this.listen('prompts', '', (ev, d) => { Chat.apply(this.prompts, ev, d); this.emit('prompts', this.prompts); });
    this.listen('channels/general/pins', '', (ev, d) => { Chat.apply(this.pins, ev, d); this.emit('pins', this.pins); });
    this.listen('projects', '', (ev, d) => { Chat.apply(this.projects, ev, d); this.emit('projects', this.projects, d.path); });
    this.listen('agents', '', (ev, d) => { Chat.apply(this.agents, ev, d); this.emit('agents', this.agents); });
    this.listen('agentSkills', '', (ev, d) => { Chat.apply(this.skills, ev, d); this.emit('skills', this.skills); });
    this.reads = {};
    this.listen(`reads/${myKey}`, '', (ev, d) => { Chat.apply(this.reads, ev, d); this.emit('reads', Chat.readsToChannels(this.reads)); });
    const beat = () => this.req(`presence/${myKey}`, 'PUT', { name: this.getSettings().name || '', email: this.me, online: true, at: { '.sv': 'timestamp' } }).catch(e => this.setStatus('error', e.message));
    beat();
    this.timer = setInterval(beat, 45 * 1000);
  }

  static readKey(channel) { return channel === 'general' ? 'general' : 'dm_' + keyOf(String(channel).replace(/^dm:/, '')); }
  static readsToChannels(r) {
    const out = {};
    for (const [k, v] of Object.entries(r || {})) if (typeof v === 'number') out[k === 'general' ? 'general' : 'dm:' + emailOf(k.replace(/^dm_/, ''))] = v;
    return out;
  }
  markRead(channel, ts) {
    if (!this.cfg || !this.me || !ts) return;
    const k = Chat.readKey(channel);
    if ((this.reads && this.reads[k] || 0) >= ts) return;
    this.req(`reads/${keyOf(this.me)}/${k}`, 'PUT', ts).catch(() => {});
  }

  async goOffline() {
    if (!this.cfg || !this.me) return;
    try { await this.req(`presence/${keyOf(this.me)}`, 'PATCH', { online: false, at: { '.sv': 'timestamp' } }); } catch {}
  }

  stop() { clearInterval(this.timer); for (const p of [...this.streams.keys()]) this.unlisten(p); this.dms = {}; this.prompts = {}; this.pins = {}; this.reads = {}; this.projects = {}; this.agents = {}; this.skills = {}; }

  msgPath(channel, id) {
    return channel === 'general' ? `channels/general/messages/${id}` : `dm/${pairKey(this.me, channel.replace(/^dm:/, ''))}/messages/${id}`;
  }
  // реакція: повторне натискання знімає
  async react(channel, id, emoji) {
    const coll = channel === 'general' ? this.general : this.dms[channel.replace(/^dm:/, '')] || {};
    const r = (coll[id] && coll[id].reactions) || {};
    const bucket = r[emoji] || r[encodeURIComponent(emoji)] || {};
    const has = !!bucket[keyOf(this.me)];
    await this.req(`${this.msgPath(channel, id)}/reactions/${encodeURIComponent(emoji)}/${keyOf(this.me)}`, has ? 'DELETE' : 'PUT', has ? undefined : true);
  }
  async pin(id, on) {
    if (on) await this.req(`channels/general/pins/${id}`, 'PUT', { by: this.me, ts: { '.sv': 'timestamp' } });
    else await this.req(`channels/general/pins/${id}`, 'DELETE');
  }
  async savePrompt({ id, title, text, tags }) {
    const data = { title: String(title || '').slice(0, 120), text: String(text || '').slice(0, 8000), tags: String(tags || '').slice(0, 120) };
    if (!data.title || !data.text) throw new Error('Вкажіть назву й текст промпту');
    if (id) return this.req(`prompts/${id}`, 'PATCH', { ...data, editedBy: this.me, editedAt: { '.sv': 'timestamp' } });
    return this.req('prompts', 'POST', { ...data, author: this.me, name: this.getSettings().name || this.me, ts: { '.sv': 'timestamp' }, uses: 0 });
  }
  deletePrompt(id) { return this.req(`prompts/${id}`, 'DELETE'); }
  usePrompt(id) { const p = this.prompts[id]; if (p) return this.req(`prompts/${id}/uses`, 'PUT', (p.uses || 0) + 1).catch(() => {}); }

  // ---------- спільні проєкти ----------
  async createProject({ title, goal, sections }) {
    title = String(title || '').trim().slice(0, 140); if (!title) throw new Error('Вкажіть назву проєкту');
    const now = { '.sv': 'timestamp' };
    const secs = {};
    (sections || []).map(t => String(t).trim()).filter(Boolean).slice(0, 40).forEach((t, i) => {
      secs['s' + Date.now().toString(36) + i] = { title: t.slice(0, 140), order: i, owner: '', status: 'todo', text: '', updated: now, by: this.me };
    });
    const r = await this.req('projects', 'POST', { title, goal: String(goal || '').slice(0, 4000), owner: this.me, created: now, updated: now, sections: secs });
    return r.name;
  }
  updateProject(id, patch) { return this.req(`projects/${id}`, 'PATCH', { ...patch, updated: { '.sv': 'timestamp' } }); }
  deleteProject(id) { return this.req(`projects/${id}`, 'DELETE'); }
  async addSection(id, title, owner) {
    const p = this.projects[id] || {}; const order = Object.values(p.sections || {}).reduce((m, s) => Math.max(m, (s && s.order) || 0), -1) + 1;
    const r = await this.req(`projects/${id}/sections`, 'POST', { title: String(title || 'Нова ділянка').slice(0, 140), order, owner: owner || '', status: 'todo', text: '', updated: { '.sv': 'timestamp' }, by: this.me });
    this.req(`projects/${id}/updated`, 'PUT', { '.sv': 'timestamp' }).catch(() => {});
    return r.name;
  }
  async updateSection(id, sid, patch) {
    const allowed = {};
    for (const k of ['title', 'owner', 'status', 'text', 'order', 'note', 'task']) if (patch[k] !== undefined) allowed[k] = k === 'text' || k === 'task' ? String(patch[k]).slice(0, 200000) : patch[k];
    await this.req(`projects/${id}/sections/${sid}`, 'PATCH', { ...allowed, updated: { '.sv': 'timestamp' }, by: patch.by || this.me });
    this.req(`projects/${id}/updated`, 'PUT', { '.sv': 'timestamp' }).catch(() => {});
  }
  deleteSection(id, sid) { return this.req(`projects/${id}/sections/${sid}`, 'DELETE'); }
  // хто зараз редагує ділянку (оновлюється, поки курсор у полі)
  setEditing(id, sid, on) {
    return this.req(`projects/${id}/sections/${sid}/editing`, on ? 'PUT' : 'DELETE', on ? { email: this.me, name: this.getSettings().name || '', at: { '.sv': 'timestamp' } } : undefined).catch(() => {});
  }

  addSkill({ app, text, by }) { return this.req('agentSkills', 'POST', { app: String(app || 'Загальне').slice(0, 60), text: String(text || '').slice(0, 500), by: by || this.me, at: { '.sv': 'timestamp' } }); }
  deleteSkill(id) { return this.req(`agentSkills/${id}`, 'DELETE'); }

  // перенести всі дані команди на новий секретний код (стара адреса перестає працювати)
  async migrate(newTeamId) {
    const all = await this.req('', 'GET');
    const c = this.cfg; const base = c.dbUrl.replace(/\/+$/, '');
    const put = await fetch(`${base}/teams/${newTeamId}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(all || { ping: { at: Date.now() } }) });
    if (!put.ok) throw new Error(`Firebase: HTTP ${put.status}`);
    await this.req('', 'DELETE');
  }

  openDm(other) {
    other = other.toLowerCase();
    const path = `dm/${pairKey(this.me, other)}/messages`;
    if (this.streams.has(path)) return;
    this.dms[other] = this.dms[other] || {};
    this.listen(path, 'orderBy="$key"&limitToLast=300', (ev, d) => { Chat.apply(this.dms[other], ev, d); this.emit('dm', other, this.dms[other]); });
  }

  async send({ to, text, link, file, replyTo, mentions }) {
    text = String(text || '').trim().slice(0, 4000);
    if (!text && !link && !file) return;
    const msg = { from: this.me, name: this.getSettings().name || this.me, text, ts: { '.sv': 'timestamp' },
      ...(link ? { link } : {}), ...(file ? { file } : {}),
      ...(replyTo ? { replyTo: { id: replyTo.id, name: String(replyTo.name || '').slice(0, 80), text: String(replyTo.text || '').slice(0, 160) } } : {}),
      ...(mentions && mentions.length ? { mentions: mentions.slice(0, 20) } : {}) };
    if (!to) return this.req('channels/general/messages', 'POST', msg);
    to = to.toLowerCase();
    await this.req(`dm/${pairKey(this.me, to)}/messages`, 'POST', msg);
    const preview = (text || (link && link.title) || (file && ('Файл: ' + file.name)) || 'Посилання').slice(0, 140);
    const entry = { last: { '.sv': 'timestamp' }, preview, from: this.me };
    await Promise.all([
      this.req(`inbox/${keyOf(to)}/${keyOf(this.me)}`, 'PUT', { ...entry, name: this.getSettings().name || '' }),
      this.req(`inbox/${keyOf(this.me)}/${keyOf(to)}`, 'PUT', entry),
    ]);
  }

  // перевірка підключення (для налаштувань)
  static async test(dbUrl, teamId) {
    const res = await fetch(`${dbUrl.replace(/\/+$/, '')}/teams/${teamId}/ping.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ at: { '.sv': 'timestamp' } }) });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'Firebase відхилив запис: перевірте правила бази' : `Firebase: HTTP ${res.status}`);
    return true;
  }
}

module.exports = { Chat, keyOf, emailOf };
