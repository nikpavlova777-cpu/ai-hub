// Керування комп’ютером для ШІ-агента: знімок екрана, мишка, клавіатура, запуск програм.
// Без нативних модулів: Windows — постійний процес PowerShell (user32), macOS — JXA (CoreGraphics + System Events),
// Linux — xdotool. Координати агент дає у просторі знімка (ширина до 1280), тут вони перераховуються в екран.
const { desktopCapturer, screen, clipboard } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SHOT_W = 1280;
const VK = {
  ctrl: 0x11, control: 0x11, shift: 0x10, alt: 0x12, win: 0x5B, cmd: 0x5B, super: 0x5B, meta: 0x5B,
  enter: 0x0D, return: 0x0D, tab: 0x09, esc: 0x1B, escape: 0x1B, space: 0x20, backspace: 0x08, delete: 0x2E, del: 0x2E, insert: 0x2D,
  home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22, left: 0x25, up: 0x26, right: 0x27, down: 0x28, capslock: 0x14, printscreen: 0x2C,
};
for (let i = 1; i <= 12; i++) VK['f' + i] = 0x6F + i;
const EXT = new Set([0x2E, 0x2D, 0x24, 0x23, 0x21, 0x22, 0x25, 0x26, 0x27, 0x28, 0x5B]);
const MAC_KEY = { enter: 36, return: 36, tab: 48, space: 49, backspace: 51, delete: 117, esc: 53, escape: 53, left: 123, right: 124, down: 125, up: 126, home: 115, end: 119, pageup: 116, pagedown: 121,
  f1: 122, f2: 120, f3: 99, f4: 118, f5: 96, f6: 97, f7: 98, f8: 100, f9: 101, f10: 109, f11: 103, f12: 111 };
const XKEY = { ctrl: 'ctrl', control: 'ctrl', shift: 'shift', alt: 'alt', win: 'super', cmd: 'super', super: 'super', meta: 'super', enter: 'Return', return: 'Return', tab: 'Tab', esc: 'Escape', escape: 'Escape',
  space: 'space', backspace: 'BackSpace', delete: 'Delete', del: 'Delete', home: 'Home', end: 'End', pageup: 'Prior', pagedown: 'Next', left: 'Left', right: 'Right', up: 'Up', down: 'Down' };

const PS_HELPER = `
$ErrorActionPreference = 'Stop'
Add-Type @"
using System; using System.Runtime.InteropServices;
public class OrbU {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, int d, UIntPtr e);
  [DllImport("user32.dll")] public static extern void keybd_event(byte v, byte s, uint f, UIntPtr e);
}
"@
[OrbU]::SetProcessDPIAware() | Out-Null
function Btn($b) { if ($b -eq 'right') { return @(8, 16) } elseif ($b -eq 'middle') { return @(32, 64) } else { return @(2, 4) } }
while ($true) {
  $line = [Console]::In.ReadLine(); if ($line -eq $null) { break }
  try {
    $c = $line | ConvertFrom-Json
    switch ($c.a) {
      'move' { [OrbU]::SetCursorPos($c.x, $c.y) | Out-Null }
      'click' { [OrbU]::SetCursorPos($c.x, $c.y) | Out-Null; Start-Sleep -Milliseconds 40; $f = Btn $c.b; for ($i = 0; $i -lt $c.n; $i++) { [OrbU]::mouse_event($f[0], 0, 0, 0, [UIntPtr]::Zero); [OrbU]::mouse_event($f[1], 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60 } }
      'drag' { [OrbU]::SetCursorPos($c.x, $c.y) | Out-Null; [OrbU]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); for ($i = 1; $i -le 12; $i++) { [OrbU]::SetCursorPos([int]($c.x + ($c.x2 - $c.x) * $i / 12), [int]($c.y + ($c.y2 - $c.y) * $i / 12)) | Out-Null; Start-Sleep -Milliseconds 25 }; [OrbU]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero) }
      'scroll' { [OrbU]::SetCursorPos($c.x, $c.y) | Out-Null; [OrbU]::mouse_event(0x0800, 0, 0, [int]$c.d * 120, [UIntPtr]::Zero) }
      'keys' { foreach ($v in $c.v) { $fl = 0; if ($c.ext -contains $v) { $fl = 1 }; [OrbU]::keybd_event([byte]$v, 0, $fl, [UIntPtr]::Zero) }; Start-Sleep -Milliseconds 30; $r = @($c.v); [array]::Reverse($r); foreach ($v in $r) { $fl = 2; if ($c.ext -contains $v) { $fl = 3 }; [OrbU]::keybd_event([byte]$v, 0, $fl, [UIntPtr]::Zero) } }
      'open' { Start-Process $c.app }
    }
    [Console]::Out.WriteLine('ok')
  } catch { [Console]::Out.WriteLine('err ' + $_.Exception.Message) }
}
`;

class Desktop {
  constructor() { this.ps = null; this.queue = []; this.buf = ''; this.platform = process.platform; }
  display() { return screen.getPrimaryDisplay(); }
  // розмір знімка, який бачить агент
  shotSize() { const { width, height } = this.display().size; const k = Math.min(1, SHOT_W / width); return { w: Math.round(width * k), h: Math.round(height * k) }; }
  // координати знімка → координати для системи (Windows — фізичні пікселі, інші — логічні)
  map(x, y) {
    const d = this.display(); const s = this.shotSize();
    const f = this.platform === 'win32' ? d.scaleFactor : 1;
    const X = Math.round(Number(x) / s.w * d.size.width * f + d.bounds.x * f), Y = Math.round(Number(y) / s.h * d.size.height * f + d.bounds.y * f);
    if (!isFinite(X) || !isFinite(Y)) throw new Error('Потрібні координати x і y');
    return { x: X, y: Y };
  }
  async screenshot() {
    const s = this.shotSize();
    const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: s.w, height: s.h } });
    const disp = this.display();
    const pick = src.find(x => String(x.display_id) === String(disp.id)) || src[0];
    if (!pick || pick.thumbnail.isEmpty()) throw new Error(this.platform === 'darwin' ? 'Немає знімка екрана: дозвольте Orbita «Запис екрана» в Системних параметрах → Приватність і безпека' : 'Не вдалося зробити знімок екрана');
    return { jpeg: pick.thumbnail.toJPEG(72).toString('base64'), w: s.w, h: s.h };
  }

  // ---------- Windows ----------
  winCall(cmd) {
    if (!this.ps || this.ps.exitCode != null) {
      const file = path.join(os.tmpdir(), 'orbita-desktop.ps1');
      fs.writeFileSync(file, PS_HELPER);
      this.ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
      this.ps.stdout.setEncoding('utf8');
      this.ps.stdout.on('data', (d) => {
        this.buf += d; let i;
        while ((i = this.buf.indexOf('\n')) >= 0) { const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); const q = this.queue.shift(); if (q) line.startsWith('err') ? q.rej(new Error(line.slice(4))) : q.res(); }
      });
      this.ps.on('exit', () => { for (const q of this.queue.splice(0)) q.rej(new Error('Помічник керування закрився')); });
    }
    return new Promise((res, rej) => {
      this.queue.push({ res, rej });
      this.ps.stdin.write(JSON.stringify(cmd) + '\n');
      setTimeout(() => rej(new Error('Немає відповіді від помічника керування')), 15000);
    });
  }
  // ---------- macOS ----------
  jxa(code) {
    return new Promise((res, rej) => execFile('osascript', ['-l', 'JavaScript', '-e', code], { timeout: 15000 }, (e, _o, err) => e ? rej(new Error(/not allowed|1002|assistive/i.test(String(err)) ? 'Дозвольте Orbita «Універсальний доступ» у Системних параметрах → Приватність і безпека' : String(err || e.message).slice(0, 200))) : res()));
  }
  macMouse(x, y, kind, n = 1) {
    const [down, up, btn] = kind === 'right' ? [3, 4, 1] : [1, 2, 0];
    return this.jxa(`ObjC.import('CoreGraphics'); const p = {x:${x}, y:${y}};
      $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateMouseEvent(null, 5, p, 0)); delay(0.05);
      for (let i = 1; i <= ${n}; i++) { const d = $.CGEventCreateMouseEvent(null, ${down}, p, ${btn}); $.CGEventSetIntegerValueField(d, 1, i); $.CGEventPost($.kCGHIDEventTap, d);
        const u = $.CGEventCreateMouseEvent(null, ${up}, p, ${btn}); $.CGEventSetIntegerValueField(u, 1, i); $.CGEventPost($.kCGHIDEventTap, u); delay(0.05); }`);
  }
  // ---------- Linux (xdotool) ----------
  xdo(args) { return new Promise((res, rej) => execFile('xdotool', args, { timeout: 15000 }, (e, _o, err) => e ? rej(new Error(String(err || e.message).slice(0, 200))) : res())); }

  async click(x, y, button = 'left', n = 1) {
    const p = this.map(x, y);
    if (this.platform === 'win32') return this.winCall({ a: 'click', x: p.x, y: p.y, b: button, n });
    if (this.platform === 'darwin') return this.macMouse(p.x, p.y, button, n);
    return this.xdo(['mousemove', String(p.x), String(p.y), 'click', '--repeat', String(n), String(button === 'right' ? 3 : button === 'middle' ? 2 : 1)]);
  }
  async move(x, y) {
    const p = this.map(x, y);
    if (this.platform === 'win32') return this.winCall({ a: 'move', x: p.x, y: p.y });
    if (this.platform === 'darwin') return this.jxa(`ObjC.import('CoreGraphics'); $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateMouseEvent(null, 5, {x:${p.x}, y:${p.y}}, 0));`);
    return this.xdo(['mousemove', String(p.x), String(p.y)]);
  }
  async drag(x, y, x2, y2) {
    const a = this.map(x, y), b = this.map(x2, y2);
    if (this.platform === 'win32') return this.winCall({ a: 'drag', x: a.x, y: a.y, x2: b.x, y2: b.y });
    if (this.platform === 'darwin') return this.jxa(`ObjC.import('CoreGraphics'); const post = (t, x, y) => $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateMouseEvent(null, t, {x, y}, 0));
      post(5, ${a.x}, ${a.y}); post(1, ${a.x}, ${a.y}); for (let i = 1; i <= 12; i++) { post(6, ${a.x} + (${b.x} - ${a.x}) * i / 12, ${a.y} + (${b.y} - ${a.y}) * i / 12); delay(0.02); } post(2, ${b.x}, ${b.y});`);
    return this.xdo(['mousemove', String(a.x), String(a.y), 'mousedown', '1', 'mousemove', '--sync', String(b.x), String(b.y), 'mouseup', '1']);
  }
  async scroll(x, y, dir = 'down', amount = 3) {
    const p = this.map(x, y); const n = Math.max(1, Math.min(15, Number(amount) || 3));
    if (this.platform === 'win32') return this.winCall({ a: 'scroll', x: p.x, y: p.y, d: dir === 'up' ? n : -n });
    if (this.platform === 'darwin') {
      await this.move(x, y);
      try { return await this.jxa(`ObjC.import('CoreGraphics'); $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateScrollWheelEvent2(null, 1, 1, ${dir === 'up' ? n : -n}, 0, 0));`); }
      catch { const k = dir === 'up' ? 116 : 121; for (let i = 0; i < Math.ceil(n / 3); i++) await this.jxa(`Application('System Events').keyCode(${k})`); return; }
    }
    return this.xdo(['mousemove', String(p.x), String(p.y), 'click', '--repeat', String(n), dir === 'up' ? '4' : '5']);
  }
  // текст вставляється через буфер обміну — так працює будь-яка мова й розкладка
  async type(text) {
    text = String(text || ''); if (!text) return;
    // буфер обміну лише записуємо: читання/відновлення на Linux (X11) може підвісити програму
    clipboard.writeText(text);
    await new Promise(r => setTimeout(r, 120));
    await this.key(this.platform === 'darwin' ? 'cmd+v' : 'ctrl+v');
  }
  async key(combo) {
    const parts = String(combo || '').toLowerCase().replace(/\s+/g, '').split('+').filter(Boolean);
    if (!parts.length) throw new Error('Вкажіть клавіші, наприклад ctrl+s або enter');
    if (this.platform === 'win32') {
      const v = parts.map(k => VK[k] || (k.length === 1 ? k.toUpperCase().charCodeAt(0) : null));
      if (v.some(x => !x)) throw new Error('Невідома клавіша: ' + combo);
      return this.winCall({ a: 'keys', v, ext: v.filter(x => EXT.has(x)) });
    }
    if (this.platform === 'darwin') {
      const mods = parts.slice(0, -1).map(m => ({ ctrl: 'control down', control: 'control down', shift: 'shift down', alt: 'option down', option: 'option down', cmd: 'command down', win: 'command down', meta: 'command down' })[m]).filter(Boolean);
      const k = parts[parts.length - 1];
      const call = MAC_KEY[k] != null ? `keyCode(${MAC_KEY[k]}, {using: ${JSON.stringify(mods)}})` : `keystroke(${JSON.stringify(k)}, {using: ${JSON.stringify(mods)}})`;
      return this.jxa(`Application('System Events').${call}`);
    }
    return this.xdo(['key', parts.map(k => XKEY[k] || k).join('+')]);
  }
  async openApp(name) {
    name = String(name || '').trim(); if (!name) throw new Error('Вкажіть програму');
    const aliases = { excel: 'excel', word: 'winword', ворд: 'winword', ексель: 'excel', телеграм: 'telegram', telegram: 'telegram', блокнот: 'notepad', notepad: 'notepad', калькулятор: 'calc' };
    if (this.platform === 'win32') return this.winCall({ a: 'open', app: aliases[name.toLowerCase()] || name });
    if (this.platform === 'darwin') return new Promise((res, rej) => execFile('open', ['-a', name], (e) => e ? rej(new Error(`Програму «${name}» не знайдено. Відкрийте її через Spotlight: cmd+space`)) : res()));
    return new Promise((res) => { const p = spawn(name.toLowerCase(), [], { detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref(); setTimeout(res, 300); });
  }
  // самоперевірка для налаштувань: знімок + рух мишки
  async selfTest() {
    const s = await this.screenshot();
    await this.move(Math.round(s.w / 2), Math.round(s.h / 2));
    return { ok: true, w: s.w, h: s.h, platform: this.platform };
  }
  stop() { if (this.ps) { try { this.ps.kill(); } catch {} this.ps = null; } }
}

module.exports = { Desktop };
