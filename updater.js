// Автооновлення з релізів GitHub (публічний репозиторій), без сторонніх бібліотек.
// Windows: завантажує інсталятор і запускає його тихо (/S --force-run), програма перезапускається сама.
// macOS: завантажує zip, розпаковує й замінює AI Hub.app, потім перезапускає.
const { app } = require('electron');
const { EventEmitter } = require('events');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Заповнюється при збиранні: власник і назва репозиторію з релізами
const REPO = process.env.AIHUB_UPDATE_REPO || require('./update-repo.json').repo || '';

const newer = (a, b) => {
  const pa = String(a).replace(/^v/, '').split('.').map(Number), pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) > (pb[i] || 0)) return true; if ((pa[i] || 0) < (pb[i] || 0)) return false; }
  return false;
};

class Updater extends EventEmitter {
  constructor() { super(); this.state = { status: 'idle' }; this.timer = null; }
  get enabled() { return !!REPO && app.isPackaged; }
  set(s) { this.state = { ...this.state, ...s }; this.emit('state', this.state); }

  assetFor(rel) {
    const names = rel.assets || [];
    if (process.platform === 'win32') return names.find(a => /Setup.*\.exe$/i.test(a.name));
    if (process.platform === 'darwin') {
      const arm = process.arch === 'arm64';
      return names.find(a => (arm ? /AppleSilicon/i : /Intel/i).test(a.name) && /\.zip$/i.test(a.name));
    }
    return null;
  }

  async check(manual = false) {
    if (!this.enabled) { if (manual) this.set({ status: 'disabled' }); return; }
    if (['downloading', 'ready'].includes(this.state.status)) return;
    this.set({ status: 'checking' });
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'AI-Hub' } });
      if (!res.ok) throw new Error(`GitHub: HTTP ${res.status}`);
      const rel = await res.json();
      const version = String(rel.tag_name || '').replace(/^v/, '');
      if (!newer(version, app.getVersion())) { this.set({ status: 'latest', checkedAt: Date.now() }); return; }
      const asset = this.assetFor(rel);
      if (!asset) { this.set({ status: 'latest', checkedAt: Date.now() }); return; }
      this.set({ status: 'downloading', version, notes: rel.body || '', progress: 0 });
      const file = await this.download(asset);
      this.set({ status: 'ready', version, file });
    } catch (e) {
      this.set({ status: 'error', message: e.message, checkedAt: Date.now() });
    }
  }

  async download(asset) {
    const dir = path.join(os.tmpdir(), 'aihub-update');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, asset.name);
    const res = await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'AI-Hub' }, redirect: 'follow' });
    if (!res.ok) throw new Error(`Завантаження: HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || asset.size || 0;
    const out = fs.createWriteStream(file);
    const reader = res.body.getReader();
    let got = 0, last = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise(r => out.once('drain', r));
      if (total && Date.now() - last > 400) { last = Date.now(); this.set({ progress: Math.round(got / total * 100) }); }
    }
    await new Promise((r, j) => out.end(err => err ? j(err) : r()));
    if (asset.size && fs.statSync(file).size !== asset.size) throw new Error('Файл оновлення завантажився не повністю');
    return file;
  }

  // Встановити й перезапустити
  install() {
    const { file } = this.state;
    if (this.state.status !== 'ready' || !file) return false;
    if (process.platform === 'win32') {
      const child = spawn(file, ['/S', '--force-run'], { detached: true, stdio: 'ignore' });
      child.unref();
      app.isQuitting = true;
      setTimeout(() => app.exit(0), 300);
      return true;
    }
    if (process.platform === 'darwin') {
      // шлях до поточного AI Hub.app
      const bundle = path.resolve(process.execPath, '..', '..', '..');
      const stage = path.join(os.tmpdir(), 'aihub-update', 'unpacked');
      fs.rmSync(stage, { recursive: true, force: true });
      fs.mkdirSync(stage, { recursive: true });
      execFileSync('ditto', ['-x', '-k', file, stage]);
      const newApp = path.join(stage, 'AI Hub.app');
      if (!fs.existsSync(newApp)) throw new Error('В архіві оновлення немає AI Hub.app');
      // заміна після виходу програми
      const script = `sleep 1; rm -rf "${bundle}.old"; mv "${bundle}" "${bundle}.old" && mv "${newApp}" "${bundle}" && rm -rf "${bundle}.old"; open "${bundle}"`;
      spawn('/bin/sh', ['-c', script], { detached: true, stdio: 'ignore' }).unref();
      app.isQuitting = true;
      setTimeout(() => app.exit(0), 200);
      return true;
    }
    return false;
  }

  start() {
    clearInterval(this.timer);
    setTimeout(() => this.check(), 20 * 1000);
    this.timer = setInterval(() => this.check(), 60 * 60 * 1000);
  }

  // перевірка, коли людина відкриває вікно: не частіше ніж раз на 10 хвилин
  poke() {
    const last = this.state.checkedAt || 0;
    if (Date.now() - last > 10 * 60 * 1000 && this.state.status !== 'checking') this.check();
  }
}

module.exports = { Updater, REPO };
