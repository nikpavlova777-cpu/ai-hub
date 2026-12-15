// «Чат із ШІ»: Claude, GPT і Gemini напряму, перехресна перевірка й перехресне створення.
// Завантажується перед app.js; спільні функції (esc, toast, act, S, I…) бере з нього під час виклику.

const PROV = {
  claude: { name: 'Claude', color: '#d4825f' },
  gpt: { name: 'GPT', color: '#3fbf8f' },
  gemini: { name: 'Gemini', color: '#6f9bff' },
};
const PORDER = ['claude', 'gpt', 'gemini'];
const TIER_LABEL = { econ: 'Економ', std: 'Стандарт', max: 'Максимум' };
const TIER_HINT = {
  econ: 'Швидко й майже безкоштовно: прості питання, чернетки, переклад',
  std: 'Для щоденної роботи: листи, документи, аналіз',
  max: 'Найсильніші моделі: важливі документи, складні рішення',
};
const AI = {
  list: [], conv: null, status: null, files: [], q: '', sigs: new Map(), draft: '',
  author: lsGet('orbita-ai-author', 'claude'), tier: lsGet('orbita-ai-tier', 'std'),
};
function lsGet(k, d) { try { return localStorage.getItem(k) || d; } catch { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch {} }
const money = (n) => n == null ? '' : n < 0.01 ? (n > 0 ? '<$0.01' : '$0') : '$' + n.toFixed(n < 1 ? 2 : 2);
const anyKey = () => AI.status && PORDER.some(p => AI.status.providers[p] && AI.status.providers[p].hasKey);
const okProviders = () => AI.status ? PORDER.filter(p => AI.status.providers[p] && AI.status.providers[p].hasKey) : [];

// ---------- Markdown → HTML (безпечно: спершу екранування) ----------
function inlineMd(s) {
  return s
    .replace(/`([^`]+)`/g, (m, c) => `<code>${c}</code>`)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="#" class="link" data-href="$2">$1</a>')
    .replace(/(^|[\s(])(https:\/\/[^\s<)]+)/g, '$1<a href="#" class="link" data-href="$2">$2</a>');
}
function md(src) {
  const out = []; const lines = esc(src || '').split('\n');
  let i = 0;
  const para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inlineMd(para.join('<br>'))}</p>`); para.length = 0; } };
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) {
      flush(); const code = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
      i++; out.push(`<pre><code>${code.join('\n')}</code><button class="copy-code" title="Копіювати код">Копіювати</button></pre>`); continue;
    }
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) { flush(); const n = Math.min(4, m[1].length + 1); out.push(`<h${n}>${inlineMd(m[2])}</h${n}>`); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      flush();
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map(c => inlineMd(c.trim()));
      const head = cells(l); i += 2; const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push(`<div class="tbl"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) {
      flush(); const ordered = /^\s*\d/.test(l); const items = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) {
        let t = lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ''); i++;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) t += '<br>' + lines[i++].trim();
        items.push(`<li>${inlineMd(t)}</li>`);
      }
      out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`); continue;
    }
    if (/^&gt;\s?/.test(l)) { flush(); const q = []; while (i < lines.length && /^&gt;\s?/.test(lines[i])) q.push(lines[i++].replace(/^&gt;\s?/, '')); out.push(`<blockquote>${inlineMd(q.join('<br>'))}</blockquote>`); continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { flush(); out.push('<hr>'); i++; continue; }
    if (!l.trim()) { flush(); i++; continue; }
    para.push(l); i++;
  }
  flush();
  return out.join('');
}
const plain = (t) => String(t || '');

// ---------- рендер сторінки ----------
function renderAi() {
  const st = AI.status;
  const keys = anyKey();
  $('#main').innerHTML = `
    <div class="aiw">
      <aside class="ai-side">
        <button class="btn" id="ai-new">${I.plus}Нова розмова</button>
        <input id="ai-q" class="ai-search" placeholder="Пошук розмов" value="${esc(AI.q)}">
        <div class="ai-convs" id="ai-convs"></div>
      </aside>
      <section class="ai-main">
        <div class="ai-thread" id="ai-thread"></div>
        <div class="ai-comp">
          ${!keys ? `<div class="ai-banner">${st && !st.loaded && st.error ? `Немає зв’язку з таблицею команди: ${esc(st.error)}` : isAdmin() ? 'Нейромережі ще не підключено. Додайте ключі Claude, GPT і Gemini — це 5 хвилин.' : 'Адміністратор ще не підключив нейромережі. Щойно він додасть ключі, тут усе запрацює.'}
            ${isAdmin() ? '<button class="btn small" id="ai-keys">Додати ключі</button>' : '<button class="btn ghost small" id="ai-reload">Перевірити ще раз</button>'}</div>` : ''}
          <div class="ai-opts">
            <div class="seg" id="ai-author" role="radiogroup" aria-label="Хто відповідає">
              ${PORDER.map(p => segBtn('author', p, `<span class="pdot" style="background:${PROV[p].color}"></span>${PROV[p].name}`, modelTitle(p))).join('')}
              ${segBtn('author', 'cross', `${I.team2}Усі три`, 'Перехресне створення: три нейромережі пишуть свої варіанти, потім одна збирає найкраще')}
            </div>
            <div class="seg" id="ai-tier" role="radiogroup" aria-label="Рівень">
              ${['econ', 'std', 'max'].map(t => segBtn('tier', t, TIER_LABEL[t], TIER_HINT[t])).join('')}
            </div>
            <span class="spend" id="ai-spend">${spendText()}</span>
          </div>
          <div class="ai-files" id="ai-files"></div>
          <div class="ai-input">
            <button class="tb" id="ai-attach" title="Прикріпити файл: PDF, фото, текст, таблиця CSV">${I.clip}</button>
            <textarea id="ai-text" rows="1" placeholder="${AI.author === 'cross' ? 'Завдання для всіх трьох нейромереж…' : `Запитайте ${PROV[AI.author] ? PROV[AI.author].name : 'ШІ'}…`}">${esc(AI.draft)}</textarea>
            <button class="btn" id="ai-send" title="Надіслати (Enter)">${I.send}</button>
            <input type="file" id="ai-file" multiple hidden accept=".pdf,.txt,.md,.csv,.json,.xml,.html,.log,.yaml,.yml,image/*">
          </div>
        </div>
      </section>
    </div>`;
  AI.sigs.clear();
  renderConvList(); renderAiThread(true); renderFiles();
  $('#ai-new').onclick = () => newConv();
  const q = $('#ai-q'); q.oninput = () => { AI.q = q.value; renderConvList(); };
  if ($('#ai-keys')) $('#ai-keys').onclick = () => { S.goKeys = true; hub.open('settings'); };
  if ($('#ai-reload')) $('#ai-reload').onclick = (e) => act(e.currentTarget, async () => { AI.status = await hub.aiReload(); renderAi(); });
  $$('#ai-author [data-v]').forEach(b => b.onclick = () => { AI.author = b.dataset.v; lsSet('orbita-ai-author', AI.author); refreshOpts(); });
  $$('#ai-tier [data-v]').forEach(b => b.onclick = () => { AI.tier = b.dataset.v; lsSet('orbita-ai-tier', AI.tier); refreshOpts(); });
  const ta = $('#ai-text');
  const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(260, ta.scrollHeight) + 'px'; };
  ta.oninput = () => { AI.draft = ta.value; grow(); };
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendAi(); } };
  ta.onpaste = (e) => {
    const fs = [...(e.clipboardData && e.clipboardData.files || [])];
    if (fs.length) { e.preventDefault(); addFiles(fs); }
  };
  grow();
  $('#ai-send').onclick = () => sendAi();
  $('#ai-attach').onclick = () => $('#ai-file').click();
  $('#ai-file').onchange = (e) => { addFiles([...e.target.files]); e.target.value = ''; };
  const main = $('.ai-main');
  main.ondragover = (e) => { e.preventDefault(); main.classList.add('drop'); };
  main.ondragleave = () => main.classList.remove('drop');
  main.ondrop = (e) => { e.preventDefault(); main.classList.remove('drop'); addFiles([...e.dataTransfer.files]); };
  setTimeout(() => ta.focus(), 30);
}
function segBtn(kind, v, html, title) {
  const on = (kind === 'author' ? AI.author : AI.tier) === v;
  return `<button data-v="${v}" class="${on ? 'on' : ''}" role="radio" aria-checked="${on}" title="${esc(title || '')}">${html}</button>`;
}
function modelTitle(p) {
  const s = AI.status && AI.status.providers[p];
  if (!s || !s.hasKey) return `${PROV[p].name} ще не підключено`;
  return `${PROV[p].name}: ${['econ', 'std', 'max'].map(t => `${TIER_LABEL[t]} — ${s.models[t] || '?'}`).join('; ')}`;
}
function refreshOpts() {
  $$('#ai-author [data-v]').forEach(b => { const on = b.dataset.v === AI.author; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  $$('#ai-tier [data-v]').forEach(b => { const on = b.dataset.v === AI.tier; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  const ta = $('#ai-text'); if (ta) ta.placeholder = AI.author === 'cross' ? 'Завдання для всіх трьох нейромереж…' : `Запитайте ${PROV[AI.author].name}…`;
}
function spendText() {
  const st = AI.status; if (!st || !st.loaded) return '';
  const lim = st.daily ? ` з $${st.daily}` : '';
  const over = st.daily && st.spent >= st.daily;
  return `<span class="${over ? 'bad-t' : ''}" title="Скільки ви витратили на нейромережі сьогодні${st.daily ? ' і ваш денний ліміт' : ''}">Сьогодні ${money(st.spent)}${lim}</span>`;
}

function renderConvList() {
  const el = $('#ai-convs'); if (!el) return;
  const q = AI.q.trim().toLowerCase();
  const list = AI.list.filter(c => !c.project && (!q || c.title.toLowerCase().includes(q)));
  const groups = {};
  for (const c of list) { const k = dayLabel(c.updated); (groups[k] = groups[k] || []).push(c); }
  el.innerHTML = list.length ? Object.entries(groups).map(([k, cs]) => `<div class="ai-day">${esc(k)}</div>${cs.map(c => `
    <button class="ai-conv ${AI.conv && AI.conv.id === c.id ? 'on' : ''}" data-c="${esc(c.id)}"><span class="pdot" style="background:${(PROV[c.author] || PROV.claude).color}"></span><span class="t">${esc(c.title)}</span></button>`).join('')}`).join('')
    : `<div class="dim" style="padding:12px 6px;font-size:13px">${q ? 'Нічого не знайдено' : 'Тут з’являться ваші розмови з ШІ. Вони синхронізуються з телефоном.'}</div>`;
  $$('[data-c]', el).forEach(b => b.onclick = () => openConv(b.dataset.c));
}
async function openConv(id) {
  AI.conv = await hub.aiGet(id);
  if (AI.conv) { AI.author = AI.conv.author || AI.author; AI.tier = AI.conv.tier || AI.tier; }
  AI.sigs.clear();
  if (S.state.current !== 'ai') return hub.open('ai');
  renderConvList(); refreshOpts(); renderAiThread(true);
}
function newConv() {
  AI.conv = null; AI.sigs.clear(); AI.files = [];
  if (S.state.current !== 'ai') return hub.open('ai');
  renderConvList(); renderAiThread(true); renderFiles();
  const ta = $('#ai-text'); if (ta) ta.focus();
}

// ---------- стрічка розмови ----------
function sigOf(it) {
  if (it.kind === 'reviews' || it.kind === 'drafts') return it.kind + it.list.map(x => (x.status || '') + (x.text || '').length + (x.error || '')).join('|');
  return it.kind + (it.status || '') + (it.text || '').length + (it.error || '') + (it.provider || '');
}
function renderAiThread(force) {
  const el = $('#ai-thread'); if (!el) return;
  const c = AI.conv;
  const head = $('.ai-head');
  if (!c || !c.items.length) {
    el.innerHTML = aiWelcome(); AI.sigs.clear();
    bindThread(el);
    return;
  }
  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  if (force || !el.querySelector('.ai-titlebar')) {
    const pj = c.project && PJ.list[c.project];
    el.innerHTML = `${pj ? `<div class="ai-pjbar"><button class="link" id="ai-topj">← До проєкту «${esc(pj.title)}»</button><span class="dim">Нейромережа бачить мету проєкту, вашу ділянку й стисло — решту.</span></div>` : ''}<div class="ai-titlebar"><h2 class="ai-title" id="ai-title" title="Двічі клацніть, щоб перейменувати">${esc(c.title)}</h2>
      <div class="row">${chatReady() ? `<button class="btn ghost small" id="ai-share">${I.share}Надіслати колезі</button>` : ''}<button class="btn ghost small" id="ai-del">Видалити</button></div></div>
      <div class="ai-items"></div>`;
    AI.sigs.clear();
    $('#ai-del').onclick = () => { if (confirm('Видалити цю розмову? Її не можна буде відновити.')) act(null, async () => { await hub.aiDelete(c.id); AI.conv = null; renderAiThread(true); }); };
    if ($('#ai-share')) $('#ai-share').onclick = (e) => shareMenu(e.currentTarget);
    if ($('#ai-topj')) $('#ai-topj').onclick = () => { PJ.cur = c.project; PJ.sec = c.section; hub.open('projects'); };
    $('#ai-title').ondblclick = () => { const t = prompt('Нова назва розмови', c.title); if (t && t.trim()) hub.aiRename({ id: c.id, title: t.trim() }); };
  } else $('#ai-title').textContent = c.title;
  const box = el.querySelector('.ai-items');
  const seen = new Set();
  let prev = null;
  for (const it of c.items) {
    seen.add(it.id);
    const sig = sigOf(it) + (c.items[c.items.length - 1] === it ? 'L' : '');
    let node = box.querySelector(`[data-item="${CSS.escape(it.id)}"]`);
    if (!node || AI.sigs.get(it.id) !== sig) {
      const tmp = document.createElement('div'); tmp.innerHTML = itemHtml(it, c);
      const fresh = tmp.firstElementChild;
      if (node) node.replaceWith(fresh); else if (prev) prev.after(fresh); else box.prepend(fresh);
      node = fresh; AI.sigs.set(it.id, sig);
      bindThread(node);
    }
    prev = node;
  }
  $$('[data-item]', box).forEach(n => { if (!seen.has(n.dataset.item)) n.remove(); });
  if (force || nearBottom) el.scrollTop = el.scrollHeight;
}
function aiWelcome() {
  const ok = okProviders();
  return `<div class="ai-welcome">
    <h1>Чат із ШІ</h1>
    <p class="lead">Оберіть, хто відповідає — Claude, GPT чи Gemini, — і напишіть завдання. Під кожною відповіддю є кнопка <b>«Надіслати на перевірку»</b>: дві інші нейромережі перевірять роботу, а автор виправить її за їхніми зауваженнями.</p>
    <div class="ai-how">
      <div><span class="n">1</span><b>Відповідь</b><span>Одна нейромережа виконує завдання.</span></div>
      <div><span class="n">2</span><b>Перевірка</b><span>Дві інші шукають помилки й ставлять оцінку.</span></div>
      <div><span class="n">3</span><b>Виправлення</b><span>Автор переробляє з урахуванням зауважень.</span></div>
    </div>
    <p class="muted">Режим <b>«Усі три»</b> — перехресне створення: три нейромережі пишуть свої варіанти одночасно, а потім одна збирає з них найкращий.</p>
    ${ok.length ? `<div class="dim" style="font-size:13px">Підключено: ${ok.map(p => PROV[p].name).join(', ')}.</div>` : ''}
    <div class="box task-box" style="margin-top:18px"><h2>Що потрібно зробити?</h2><div id="ai-tasks"></div></div>
  </div>`;
}
function provHead(x, extra = '') {
  const p = PROV[x.provider] || { name: x.provider, color: '#888' };
  const score = x.text && /оцінка[^0-9]{0,12}(\d{1,2})\s*\/\s*10/i.exec(x.text);
  return `<div class="ah"><span class="pdot" style="background:${p.color}"></span><b>${esc(p.name)}</b><span class="dim">${esc(x.model || '')}${x.tier ? ', ' + esc(TIER_LABEL[x.tier] || '') : ''}</span>${score ? `<span class="chip ${Number(score[1]) >= 8 ? 'mint' : Number(score[1]) >= 5 ? 'amber' : 'coral'}">${score[1]}/10</span>` : ''}${extra}</div>`;
}
function bodyHtml(x) {
  if (x.status === 'error') return `<div class="ai-err">${esc(x.error || 'Помилка')}</div>`;
  if (!x.text && (!x.status || x.status === 'streaming')) return `<div class="ai-wait"><i></i><i></i><i></i></div>`;
  return `<div class="md">${md(x.text)}${x.status === 'streaming' ? '<span class="caret"></span>' : ''}</div>`;
}
function itemHtml(it, c) {
  if (it.kind === 'user') {
    const mine = !it.by || it.by === me();
    return `<div class="ai-u" data-item="${esc(it.id)}">${mine ? '' : `<div class="dim" style="font-size:12px;margin-bottom:4px">${esc(nameOf(it.by))}</div>`}
      ${it.files && it.files.length ? `<div class="ai-files">${it.files.map(f => `<span class="fchip">${I.clip}${esc(f.name)}</span>`).join('')}</div>` : ''}
      <div class="bubble">${esc(it.text).replace(/\n/g, '<br>')}</div></div>`;
  }
  if (it.kind === 'answer') {
    const label = it.label === 'revision' ? '<span class="chip violet">Виправлена версія</span>' : it.label === 'synthesis' ? '<span class="chip violet">Зібрано з трьох</span>' : '';
    const done = it.status === 'done' || it.status === 'stopped';
    const reviewed = c.items.some(x => x.kind === 'reviews' && x.of === it.id);
    return `<div class="ai-a card" data-item="${esc(it.id)}">${provHead(it, label)}${bodyHtml(it)}
      <div class="af">
        ${it.status === 'streaming' ? `<button class="btn ghost small" data-stop>Зупинити</button>` : ''}
        ${done ? `<button class="btn small ${reviewed ? 'ghost' : ''}" data-review="${esc(it.id)}" title="Дві інші нейромережі перевірять цю відповідь">${reviewed ? 'Перевірити ще раз' : 'Надіслати на перевірку'}</button>
          <button class="btn ghost small" data-copy="${esc(it.id)}">Копіювати</button>${c.project ? `<button class="btn ghost small" data-ins="${esc(it.id)}">Вставити в ділянку</button>` : ''}` : ''}
        ${it.status === 'error' || done ? `<button class="btn ghost small" data-retry="${esc(it.id)}">${it.status === 'error' ? 'Спробувати ще раз' : 'Інакше'}</button>` : ''}
        <span class="grow"></span>${it.cost ? `<span class="dim cost" title="Вартість цієї відповіді">${money(it.cost)}</span>` : ''}
      </div></div>`;
  }
  if (it.kind === 'reviews') {
    const done = it.list.every(r => r.status && r.status !== 'streaming');
    const ok = it.list.some(r => r.status === 'done');
    const hasFix = c.items.some(x => x.kind === 'answer' && x.label === 'revision' && c.items.indexOf(x) === c.items.indexOf(it) + 1);
    return `<div class="ai-rv" data-item="${esc(it.id)}">
      <div class="rv-title">Перевірка відповіді ${esc(PROV[it.ofProvider] ? PROV[it.ofProvider].name : '')}</div>
      <div class="rv-grid">${it.list.map(r => `<div class="card">${provHead(r)}${bodyHtml(r)}</div>`).join('')}</div>
      <div class="af">${done && ok && !hasFix ? `<button class="btn small" data-revise="${esc(it.id)}">Виправити з урахуванням зауважень</button>` : ''}
        ${!done ? '<button class="btn ghost small" data-stop>Зупинити</button>' : ''}<span class="grow"></span>
        <span class="dim cost">${money(it.list.reduce((s, r) => s + (r.cost || 0), 0))}</span></div>
    </div>`;
  }
  if (it.kind === 'drafts') {
    const done = it.list.every(r => r.status && r.status !== 'streaming');
    const ready = it.list.filter(r => r.status === 'done').length;
    const synthed = c.items[c.items.indexOf(it) + 1] && c.items[c.items.indexOf(it) + 1].label === 'synthesis';
    return `<div class="ai-dr" data-item="${esc(it.id)}">
      <div class="rv-title">Три варіанти</div>
      <div class="dr-grid">${it.list.map(r => `<div class="card">${provHead(r)}${bodyHtml(r)}
        ${r.status === 'done' ? `<div class="af"><button class="btn ghost small" data-review-draft="${esc(r.provider)}" data-d="${esc(it.id)}">На перевірку</button><button class="btn ghost small" data-copy-draft="${esc(r.provider)}" data-d="${esc(it.id)}">Копіювати</button><span class="grow"></span><span class="dim cost">${money(r.cost)}</span></div>` : ''}</div>`).join('')}</div>
      <div class="af">${done && ready >= 2 && !synthed ? `<span class="dim">Хто збирає:</span><select class="mini-sel" data-synth-by>${okProviders().map(p => `<option value="${p}" ${p === (c.author === 'cross' ? 'claude' : c.author) ? 'selected' : ''}>${PROV[p].name}</option>`).join('')}</select>
        <button class="btn small" data-synth="${esc(it.id)}">Зібрати найкраще</button>` : ''}
        ${!done ? '<button class="btn ghost small" data-stop>Зупинити</button>' : ''}</div>
    </div>`;
  }
  return '';
}
function bindThread(root) {
  const c = AI.conv;
  $$('[data-href]', root).forEach(a => a.onclick = (e) => { e.preventDefault(); hub.openLink(a.dataset.href); });
  $$('.copy-code', root).forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.previousElementSibling.textContent); toast('Код скопійовано'); });
  if ($('#ai-tasks', root)) renderTaskPicker($('#ai-tasks', root));
  if (!c) return;
  const item = (id) => c.items.find(i => i.id === id);
  $$('[data-stop]', root).forEach(b => b.onclick = () => hub.aiStop(c.id));
  $$('[data-copy]', root).forEach(b => b.onclick = () => { navigator.clipboard.writeText(plain(item(b.dataset.copy).text)); toast('Скопійовано'); });
  $$('[data-copy-draft]', root).forEach(b => b.onclick = () => { const d = item(b.dataset.d).list.find(x => x.provider === b.dataset.copyDraft); navigator.clipboard.writeText(plain(d.text)); toast('Скопійовано'); });
  $$('[data-review]', root).forEach(b => b.onclick = () => act(b, () => hub.aiReview({ convId: c.id, answerId: b.dataset.review })));
  $$('[data-review-draft]', root).forEach(b => b.onclick = () => act(b, () => hub.aiReview({ convId: c.id, draftsId: b.dataset.d, provider: b.dataset.reviewDraft })));
  $$('[data-revise]', root).forEach(b => b.onclick = () => act(b, () => hub.aiRevise({ convId: c.id, reviewsId: b.dataset.revise })));
  $$('[data-synth]', root).forEach(b => b.onclick = () => { const sel = $('[data-synth-by]', b.parentElement); act(b, () => hub.aiSynth({ convId: c.id, draftsId: b.dataset.synth, provider: sel && sel.value })); });
  $$('[data-ins]', root).forEach(b => b.onclick = () => { const apply = insertToSection(c, item(b.dataset.ins).text); if (apply) popMenu(b, [['Замінити текст ділянки', () => apply('replace')], ['Додати в кінець ділянки', () => apply('append')]]); });
  $$('[data-retry]', root).forEach(b => b.onclick = (e) => retryMenu(e.currentTarget, b.dataset.retry));
}
function retryMenu(btn, itemId) {
  const c = AI.conv; const it = c.items.find(i => i.id === itemId);
  if (it.status === 'error') return act(btn, () => hub.aiRetry({ convId: c.id, itemId }));
  popMenu(btn, okProviders().map(p => [p === it.provider ? `Ще раз — ${PROV[p].name}` : `Відповісти через ${PROV[p].name}`, () => hub.aiRetry({ convId: c.id, itemId, provider: p })]));
}
function shareMenu(btn) {
  const c = AI.conv; if (!c) return;
  const ppl = people();
  popMenu(btn, [['У «Загальний»', () => hub.aiShare({ convId: c.id }).then(() => toast('Надіслано в «Загальний»'))],
    ...ppl.map(e => [nameOf(e), () => hub.aiShare({ convId: c.id, to: e }).then(() => toast('Надіслано: ' + nameOf(e)))])]);
}
function popMenu(anchor, items) {
  $$('.pop').forEach(p => p.remove());
  const m = document.createElement('div'); m.className = 'pop';
  m.innerHTML = items.map(([l], i) => `<button data-i="${i}">${esc(l)}</button>`).join('');
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  m.style.left = Math.min(window.innerWidth - m.offsetWidth - 12, r.left) + 'px';
  m.style.top = (r.bottom + 6 + m.offsetHeight > window.innerHeight ? r.top - m.offsetHeight - 6 : r.bottom + 6) + 'px';
  $$('[data-i]', m).forEach(b => b.onclick = () => { m.remove(); Promise.resolve(items[b.dataset.i][1]()).catch(e => toast(e.message, true)); });
  setTimeout(() => document.addEventListener('mousedown', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', off); } }), 0);
}

// ---------- файли ----------
async function addFiles(list) {
  for (const f of list) {
    if (f.size > 20 * 1024 * 1024) { toast(`«${f.name}» завеликий: максимум 20 МБ`, true); continue; }
    const okType = f.type === 'application/pdf' || /^image\//.test(f.type) || /^text\//.test(f.type) || /\.(txt|md|csv|json|xml|html?|log|ya?ml)$/i.test(f.name);
    if (!okType) { toast(`«${f.name}»: такий формат ШІ не прочитає. Збережіть як PDF`, true); continue; }
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(f); });
    AI.files.push({ name: f.name || 'знімок.png', mime: f.type || 'text/plain', size: f.size, data });
  }
  renderFiles();
}
function renderFiles() {
  const el = $('#ai-files'); if (!el) return;
  el.innerHTML = AI.files.map((f, i) => `<span class="fchip">${I.clip}${esc(f.name)}<button data-rmf="${i}" title="Прибрати">×</button></span>`).join('');
  $$('[data-rmf]', el).forEach(b => b.onclick = () => { AI.files.splice(Number(b.dataset.rmf), 1); renderFiles(); });
}

// ---------- надсилання ----------
async function sendAi() {
  const ta = $('#ai-text'); if (!ta) return;
  const text = ta.value.trim();
  if (!text && !AI.files.length) return;
  if (!anyKey()) return toast(isAdmin() ? 'Спершу додайте ключі нейромереж у Налаштуваннях' : 'Адміністратор ще не підключив нейромережі', true);
  const mode = AI.author === 'cross' ? 'cross' : 'single';
  const author = mode === 'cross' ? (AI.conv && AI.conv.author !== 'cross' ? AI.conv.author : 'claude') : AI.author;
  if (mode === 'single' && !okProviders().includes(author)) return toast(`${PROV[author].name} ще не підключено. Оберіть іншу нейромережу`, true);
  const files = AI.files; AI.files = []; renderFiles();
  ta.value = ''; AI.draft = ''; ta.style.height = 'auto';
  try {
    const id = await hub.aiSend({ convId: AI.conv && AI.conv.id, text, files, author, tier: AI.tier, mode });
    if (!AI.conv || AI.conv.id !== id) { AI.conv = await hub.aiGet(id); AI.sigs.clear(); renderAiThread(true); renderConvList(); }
  } catch (e) { toast(e.message, true); ta.value = text; AI.draft = text; AI.files = files; renderFiles(); }
}
// текст ззовні (готові запити, шаблони, швидкий запит)
async function composeAi(d) {
  if (d.author) AI.author = d.author;
  if (d.tier) AI.tier = d.tier;
  if (d.fresh !== false) { AI.conv = null; AI.sigs.clear(); }
  AI.draft = d.text || '';
  if (S.state.current !== 'ai') { S.state.current = 'ai'; }
  renderAi();
  const ta = $('#ai-text');
  if (ta && d.text) { const i = ta.value.indexOf('['); ta.focus(); if (i >= 0) ta.setSelectionRange(i, ta.value.indexOf(']', i) + 1); }
  if (d.send) sendAi();
}

// ---------- події ----------
hub.on('ai-conv', (c) => {
  if (AI.conv && AI.conv.id === c.id) { AI.conv = c; if (S.state.current === 'ai') renderAiThread(); }
});
hub.on('ai-list', (l) => { AI.list = l; if (S.state.current === 'ai') renderConvList(); });
hub.on('ai-status', (s) => {
  const had = anyKey(); AI.status = s;
  if (S.state.current === 'ai') { if (had !== anyKey()) renderAi(); else { const sp = $('#ai-spend'); if (sp) sp.innerHTML = spendText(); } }
});
hub.on('ai-error', (m) => toast(m, true));
hub.on('ai-notice', (m) => toast(m));
hub.on('ai-compose', (d) => composeAi(d));
hub.on('ai-new', () => newConv());
async function initAi() {
  try { AI.status = await hub.aiStatus(); AI.list = await hub.aiList(); } catch {}
}
