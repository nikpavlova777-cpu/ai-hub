// Довідка, підказка моделі й помічник Orbita.
// Завантажується перед app.js; використовує його спільні функції лише під час виклику.

// ---------- яку модель обрати ----------
// Назви — сімейства моделей у списку Zemith. Точні версії Zemith оновлює сам.
const TASKS = [
  { id: 'write', label: 'Написати лист або текст', model: 'Claude Sonnet', pro: 'Claude Opus', why: 'пише природно й тримає потрібний тон',
    tip: 'Напишіть, кому текст, навіщо і яким тоном. Що більше подробиць, то менше доведеться виправляти.',
    template: 'Напиши [лист / пост / оголошення] для [кому].\nМета: [чого хочемо досягти].\nТон: [діловий / дружній / офіційний].\nВажливо згадати: [факти, дати, суми].' },
  { id: 'fix', label: 'Виправити чи скоротити текст', model: 'Claude Sonnet', why: 'акуратно редагує й не змінює зміст',
    tip: 'Вставте текст і коротко напишіть, що з ним зробити.',
    template: 'Виправ помилки й зроби текст зрозумілішим. Не змінюй зміст.\n[Якщо треба: скороти вдвічі / зроби офіційнішим]\n\nТекст:\n[вставте текст]' },
  { id: 'doc', label: 'Розібрати документ або PDF', model: 'Gemini', why: 'вміщує найбільший обсяг тексту за раз',
    tip: 'Прикріпіть файл скріпкою в полі для повідомлення Zemith і поставте конкретне питання.',
    template: 'Прочитай прикріплений документ і:\n1. Коротко перекажи головне (5–7 пунктів).\n2. Випиши дати, суми й зобов’язання.\n3. Що в ньому може бути ризикованим для нас?' },
  { id: 'search', label: 'Знайти свіжу інформацію в інтернеті', model: 'Perplexity Sonar', pro: 'Perplexity Sonar Pro', why: 'шукає в інтернеті й показує посилання на джерела',
    tip: 'Перевіряйте важливі факти за посиланнями, які він наводить.',
    template: 'Знайди актуальну інформацію: [тема].\nПотрібно: [ціни / новини / порівняння / контакти].\nДай посилання на джерела.' },
  { id: 'code', label: 'Формули Excel, таблиці, код', model: 'Claude Sonnet', pro: 'Claude Opus', why: 'найкраще пише формули й код',
    tip: 'Опишіть, що є в таблиці (які стовпці) і що має вийти.',
    template: 'У мене таблиця Excel: у стовпці A — [що], у стовпці B — [що].\nПотрібна формула, яка [що має рахувати].\nПоясни простими словами, куди її вставити.' },
  { id: 'quick', label: 'Швидке просте питання', model: 'Gemini Flash або Claude Haiku', why: 'відповідають миттєво й майже не витрачають кредити',
    tip: 'Для простих питань не беріть найсильніші моделі — так кредитів вистачить надовше.', template: '' },
  { id: 'think', label: 'Складне рішення чи аналіз', model: 'Claude Sonnet', pro: 'Claude Opus або GPT Astra', why: 'міркують довше й ретельніше',
    tip: 'Опишіть ситуацію, варіанти й що для вас важливо. Попросіть плюси й мінуси кожного варіанта.',
    template: 'Ситуація: [опишіть].\nВаріанти: [1, 2, 3].\nДля нас важливо: [гроші / час / ризики].\nПорівняй варіанти, назви плюси й мінуси кожного і порадь, з чого почати.' },
  { id: 'image', label: 'Картинка чи листівка', model: 'розділ Creative', why: 'там генерація зображень',
    tip: 'У Zemith ліворуч відкрийте «Creative» і опишіть картинку: що на ній, стиль, кольори.', template: '' },
];
function isPro() { return !!(S.plan && /professional|tester/.test(S.plan.plan || '')); }
function taskAdvice(t) {
  const pro = isPro();
  const model = pro && t.pro ? t.pro : t.model;
  const upsell = !pro && t.pro && S.plan && S.plan.plan ? `<div class="dim" style="font-size:13px">У тарифі Professional для цього є сильніша модель — ${esc(t.pro)}.</div>` : '';
  return `<div class="advice">
    <div class="adv-model"><span class="dim">Оберіть у Zemith</span><b>${esc(model)}</b><span class="muted">— ${esc(t.why)}</span></div>
    <div class="muted">${esc(t.tip)}</div>${upsell}
    <div class="row" style="flex-wrap:wrap">${t.template ? `<button class="btn small" data-tpl="${esc(t.id)}">Почати з шаблону</button>` : ''}<button class="btn ghost small" data-go="zemith">Відкрити чат із ШІ</button></div>
  </div>`;
}
function renderTaskPicker(el) {
  if (!el) return;
  const cur = TASKS.find(t => t.id === S.task);
  el.innerHTML = `<div class="tasks">${TASKS.map(t => `<button class="task ${S.task === t.id ? 'on' : ''}" data-task="${t.id}">${esc(t.label)}</button>`).join('')}</div>
    ${cur ? taskAdvice(cur) : '<div class="dim" style="font-size:13px;margin-top:12px">Натисніть на задачу, і Orbita підкаже, яку модель обрати в Zemith і як краще сформулювати запит.</div>'}`;
  $$('[data-task]', el).forEach(b => b.onclick = () => { S.task = S.task === b.dataset.task ? null : b.dataset.task; renderTaskPicker(el); });
  bindActions(el);
}
async function useTemplate(id) {
  const t = TASKS.find(x => x.id === id); if (!t || !t.template) return;
  const ok = await hub.zemithInsert(t.template);
  toast(ok ? 'Шаблон вставлено в Zemith. Замініть [дужки] своїм текстом' : 'Шаблон скопійовано. Вставте його в Zemith: Ctrl+V');
}

// ---------- довідка ----------
const step = (n, html) => `<li><span class="n">${n}</span><div>${html}</div></li>`;
const GUIDE = [
  { id: 'what', title: 'Що таке Orbita', body: () => `
    <p>Orbita — одне вікно для роботи з ШІ і з командою. Нічого не треба шукати по вкладках і пам’ятати паролі від різних сервісів.</p>
    <div class="map">
      <div><b>Чат із ШІ</b><span>Тут живуть нейромережі: ChatGPT, Claude, Gemini та інші. Усі вони працюють через сервіс Zemith — одна підписка замість кількох.</span></div>
      <div><b>Чат команди</b><span>Месенджер лише для своїх: загальний канал і особисті повідомлення. Питання, файли, посилання на спільні чати з ШІ.</span></div>
      <div><b>Готові запити</b><span>Шаблони вдалих запитів до ШІ від колег. Один клік — і запит уже в чаті з ШІ.</span></div>
      <div><b>Мій тариф</b><span>Скільки кредитів залишилось і коли вони оновляться. Тариф видає адміністратор — платити нічого не треба.</span></div>
    </div>` },
  { id: 'start', title: 'Старт за 5 хвилин', body: () => {
      const done = [true, !!S.settings.email, zConn(), chatReady(), Object.values(S.chat.general || {}).some(m => m && m.from === me()), phoneDone()];
      const items = [
        ['Встановити Orbita', 'Ви вже це зробили.'],
        ['Прив’язати робочу пошту', 'Під час першого запуску: «Я працівник», пошта й код від адміністратора.'],
        ['Увійти в Zemith', 'Розділ «Чат із ШІ» → «Увійти». Як саме — дивіться «Вхід у Zemith» нижче.', 'zemith', 'Увійти в Zemith'],
        ['Підключити чат команди', 'Вмикається кодом запрошення. Якщо чат не працює, попросіть в адміністратора свіжий код і вставте його в налаштуваннях.', 'settings', 'Налаштування'],
        ['Привітатися з командою', 'Напишіть у «Загальний» хоч кілька слів — так ви переконаєтеся, що все працює.', 'chat', 'Чат команди'],
        ['Підключити телефон', 'Zemith і Orbita на телефоні з тією самою поштою. «Налаштування» → «Orbita на телефоні».', 'phone', 'Показати QR-коди'],
        ['Поставити перше питання ШІ', 'На головній оберіть задачу, наприклад «Написати лист», і натисніть «Почати з шаблону».', 'home', 'На головну'],
      ];
      return `<ol class="check">${items.map(([t, d, go, lbl], i) => `<li class="${done[i] ? 'done' : ''}"><span class="n">${done[i] ? '✓' : i + 1}</span><div><b>${esc(t)}</b><span>${esc(d)}</span></div>${!done[i] && go ? `<button class="btn ghost small" data-go="${go}">${esc(lbl)}</button>` : ''}</li>`).join('')}</ol>`;
    } },
  { id: 'login', title: 'Вхід у Zemith', body: () => `
    <p>Google не дозволяє входити у вбудованих вікнах, тому Orbita відкриває для входу ваш звичайний браузер.</p>
    <ol class="steps">${[
      'Відкрийте «Чат із ШІ» і натисніть «Увійти».',
      'Відкриється ваш браузер (Chrome, Edge, Opera…). Увійдіть через Google <b>робочою поштою</b>.',
      'Дочекайтеся, поки в браузері відкриється Zemith під вашим акаунтом.',
      'Закрийте вікно браузера <b>хрестиком</b>. Orbita сама перенесе вхід — це до 30 секунд.',
    ].map((t, i) => step(i + 1, t)).join('')}</ol>
    <p class="dim">Окремо реєструватися не треба: акаунт Zemith створюється під час першого входу через Google. Входьте тією поштою, на яку адміністратор видав вам тариф. Вхід зберігається — наступного разу Zemith відкриється одразу.</p>` },
  { id: 'ask', title: 'Як ставити питання ШІ', body: () => `
    <p>Пишіть як людині, яка розумна, але нічого не знає про вашу ситуацію.</p>
    <ul class="dots">
      <li><b>Дайте контекст.</b> Не «напиши лист», а «напиши лист клієнту, який затримує оплату вже 2 тижні; тон ввічливий, але твердий».</li>
      <li><b>Уточнюйте.</b> Відповідь не сподобалась — напишіть, що змінити: «коротше», «без канцеляриту», «додай таблицю».</li>
      <li><b>Прикріплюйте файли.</b> Скріпка в полі для повідомлення Zemith: документ, PDF, таблиця, фото.</li>
      <li><b>Нова тема — новий чат.</b> Так ШІ не плутається в старому контексті.</li>
      <li><b>Перевіряйте факти.</b> ШІ іноді впевнено помиляється, особливо в цифрах і датах.</li>
    </ul>` },
  { id: 'models', title: 'Яку модель обрати', body: () => `
    <p>У Zemith зверху над полем для повідомлення є список моделей. Не обов’язково знати їх усі — ось шпаргалка.</p>
    <table class="mtable"><thead><tr><th>Задача</th><th>Модель</th><th>Чому</th></tr></thead><tbody>
    ${TASKS.map(t => `<tr><td>${esc(t.label)}</td><td><b>${esc(t.model)}</b>${t.pro ? `<div class="dim" style="font-size:12.5px">Professional: ${esc(t.pro)}</div>` : ''}</td><td class="muted">${esc(t.why)}</td></tr>`).join('')}
    </tbody></table>
    <p class="dim">Сильніші моделі витрачають більше кредитів. Для простих питань беріть швидкі.</p>` },
  { id: 'chat', title: 'Чат команди', body: () => `
    <ul class="dots">
      <li><b>Загальний</b> — бачить уся команда. <b>Особисті</b> — колеги в списку ліворуч.</li>
      <li><b>@ім’я</b> — згадати колегу: він отримає сповіщення. <b>@всі</b> — усю команду.</li>
      <li><b>Файл чи скриншот</b> — скріпка ліворуч від поля, або просто вставте скриншот через Ctrl+V.</li>
      <li><b>Відповісти, реакція, закріпити</b> — наведіть мишку на повідомлення, з’являться кнопки.</li>
      <li><b>Пошук</b> — поле вгорі розмови.</li>
    </ul>` },
  { id: 'collab', title: 'Спільна робота з ШІ', body: () => `
    <p><b>Ідея проста:</b> один чат із ШІ, у якому працюють кілька людей. Кожен бачить усю історію — питання, відповіді, файли — і може продовжити з того місця, де зупинився колега. Не треба пересилати шматки тексту й пояснювати контекст.</p>
    <div class="example"><b>Приклад.</b> Олена з ШІ готує комерційну пропозицію й запрошує Нікіту в цей чат. Нікіта бачить, що вже зроблено, просить ШІ додати розрахунок ціни — і Олена одразу бачить результат.</div>
    <ol class="steps">${[
      'Відкрийте «Чат із ШІ» і перейдіть у потрібну розмову (або почніть нову).',
      'Натисніть угорі <b>«Працювати разом»</b>. У Zemith відкриється панель <b>«Collaborate in this chat»</b>. Якщо не відкрилася — знайдіть цю кнопку в самому чаті Zemith.',
      'Введіть пошту колеги — ту, якою він входить у Zemith, — і натисніть <b>«Invite»</b>.',
      'Orbita запропонує надіслати колезі посилання на цей чат у «Чат команди» — він відкриє його одним кліком.',
    ].map((t, i) => step(i + 1, t)).join('')}</ol>
    <ul class="dots">
      <li>Чати, у які запросили вас, у Zemith лежать у розділі <b>«Shared with you»</b>.</li>
      <li>Запрошувати й видаляти учасників може лише автор чату.</li>
      <li>Посилання «Share» у Zemith — інше: воно лише для перегляду, для людей поза командою.</li>
    </ul>` },
  { id: 'phone', title: 'Телефон', body: () => `
    <p>На телефоні — той самий чат команди, ті самі готові запити й тариф. Прочитане теж спільне: прочитали на телефоні — на комп’ютері не висить. ШІ на телефоні працює в застосунку <b>Zemith</b>.</p>
    <ol class="steps">${[
      '<b>Встановіть Zemith</b> з App Store або Google Play і <b>увійдіть тією самою робочою поштою</b>, що й на комп’ютері. Тоді на телефоні будуть ваш тариф і всі ваші чати з ШІ.',
      'На комп’ютері: <b>«Налаштування» → «Orbita на телефоні»</b>. Наведіть камеру телефона на другий QR-код — Orbita відкриється й підключиться сама.',
      '<b>iPhone:</b> у Safari «Поділитися» → «На екран Домівка». <b>Android:</b> меню браузера → «Встановити застосунок», або Android-застосунок з orbita-hub.github.io.',
    ].map((t, i) => step(i + 1, t)).join('')}</ol>
    <div class="row"><button class="btn ghost small" data-go="phone">Показати QR-коди</button></div>` },
  { id: 'prompts', title: 'Готові запити', body: () => `
    <ul class="dots">
      <li>Знайшли запит, який добре спрацював? Збережіть його в «Готові запити» — і будь-хто з команди скористається ним одним кліком.</li>
      <li><b>«Вставити в чат із ШІ»</b> — запит з’явиться в полі Zemith, залишиться натиснути Enter.</li>
      <li>Місця, які треба заповнити, позначайте <b>[квадратними дужками]</b>.</li>
      <li>Найпопулярніші запити — вгорі.</li>
    </ul>` },
  { id: 'plan', title: 'Тариф і кредити', body: () => `
    <ul class="dots">
      <li><b>Кредити</b> — як хвилини на телефоні: кожен запит до ШІ трохи їх витрачає. Раз на місяць вони оновлюються.</li>
      <li>Сильні моделі (Claude Opus, GPT Astra) і великі файли витрачають більше, швидкі (Gemini Flash, Claude Haiku) — майже нічого.</li>
      <li><b>Plus</b> (у деяких країнах — <b>Go</b>) — для щоденної роботи: листи, тексти, документи, питання. <b>Professional</b> — найсильніші моделі й удвічі більше кредитів, для важких задач.</li>
      <li>Тариф видає адміністратор у спільному просторі Zemith. <b>Вам нічого платити не треба.</b> Кредити закінчуються — напишіть адміністратору.</li>
    </ul>` },
  { id: 'keys', title: 'Швидкий запит і клавіші', body: () => `
    <div class="keys">
      <kbd class="k">${mod()}+Shift+K</kbd><span>Швидкий запит з будь-якої програми: написали питання — Enter відправить його в ШІ</span>
      <kbd class="k">${mod()}+Shift+Space</kbd><span>Показати або сховати Orbita</span>
      <kbd class="k">${mod()}+1…6</kbd><span>Перемикання розділів</span>
      <kbd class="k">F1</kbd><span>Довідка</span>
      <kbd class="k">Enter</kbd><span>Надіслати повідомлення, Shift+Enter — новий рядок</span>
    </div>` },
  { id: 'trouble', title: 'Якщо щось не працює', body: () => `
    <ul class="dots">
      <li><b>Google пише «Не вдалося увійти».</b> Входьте через кнопку «Увійти» в Orbita: вона відкриє ваш браузер. У вбудованому вікні Google вхід блокує.</li>
      <li><b>Після входу в браузері нічого не сталося.</b> Закрийте вікно браузера саме хрестиком і зачекайте до 30 секунд.</li>
      <li><b>Чат команди не підключено.</b> Попросіть в адміністратора свіжий код запрошення й вставте його в «Налаштування».</li>
      <li><b>Не видно колег.</b> Адміністратор ще не додав їх у команду, або вони не запускали Orbita.</li>
      <li><b>Не надсилається файл.</b> Максимум 15 МБ. Великі файли надсилайте посиланням.</li>
      <li><b>Хочу оновитися.</b> Orbita оновлюється сама. Перевірити вручну: «Налаштування» → «Оновлення».</li>
    </ul>` },
  { id: 'admin', title: 'Для адміністратора', admin: true, body: () => `
    <ol class="steps">${[
      '<b>Додати людину в Orbita:</b> «Команда» → пошта й ім’я → «Додати».',
      '<b>Видати тариф Zemith:</b> «Мій тариф» → «Керувати командою в Zemith» → <b>Add member</b> → оберіть Plus або Professional і введіть пошту. Рахунок один — на вас.',
      '<b>Надіслати запрошення:</b> «Налаштування» → «Скопіювати запрошення» → вставте колезі в особисті. Там посилання на завантаження й код.',
      '<b>Хтось пішов з команди:</b> видаліть його в «Команда», заберіть місце в Zemith і натисніть «Змінити код запрошення».',
    ].map((t, i) => step(i + 1, t)).join('')}</ol>` },
];
function renderGuide() {
  const list = GUIDE.filter(g => !g.admin || isAdmin());
  $('#main').innerHTML = `
    <div class="page guide">
      <h1>Довідка</h1>
      <p class="lead">Усе, що потрібно, щоб почати працювати. Не знайшли відповідь — спитайте помічника в правому нижньому куті.</p>
      <div class="guide-wrap">
        <nav class="toc">${list.map(g => `<button data-sec="${g.id}">${esc(g.title)}</button>`).join('')}</nav>
        <div class="gsecs">${list.map(g => `<section class="box gsec" id="g-${g.id}"><h2>${esc(g.title)}</h2>${g.body()}</section>`).join('')}</div>
      </div>
    </div>`;
  $$('[data-sec]').forEach(b => b.onclick = () => gotoSection(b.dataset.sec));
  bindActions($('#main'));
  if (S.guideSection) { const id = S.guideSection; S.guideSection = null; setTimeout(() => gotoSection(id), 30); }
}
function gotoSection(id) {
  const el = $('#g-' + id); if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
}
function openGuide(section) {
  S.guideSection = section || null;
  if (S.state.current === 'guide') renderGuide(); else hub.open('guide');
}

// дії в довідці й відповідях помічника
function bindActions(root) {
  $$('[data-go]', root).forEach(b => b.onclick = () => {
    const g = b.dataset.go;
    if (g === 'zemith') hub.open(zemith().id);
    else if (g.startsWith('guide:')) openGuide(g.slice(6));
    else if (g === 'collab') startCollab();
    else if (g === 'workspace') hub.openAdminPage({ service: zemith().id, kind: 'workspace' });
    else if (g === 'pricing') hub.openAdminPage({ service: zemith().id, kind: 'billing' });
    else if (g === 'invite') { hub.open('settings'); }
    else if (g === 'phone') { S.goPhone = true; if (S.state.current === 'settings') renderSettings(); else hub.open('settings'); }
    else hub.open(g);
  });
  $$('[data-tpl]', root).forEach(b => b.onclick = () => act(b, () => useTemplate(b.dataset.tpl)));
}
async function startCollab() {
  const r = await hub.zemithCollab();
  if (r === 'nochat') return toast('Спершу відкрийте в «Чат із ШІ» розмову, над якою хочете працювати разом', true);
  if (r !== 'opened') toast('Знайдіть у чаті Zemith кнопку «Collaborate in this chat»', true);
  S.pendingShare = chatReady();
  renderTop();
  if (r === 'opened') toast(chatReady() ? 'Введіть пошту колеги в панелі Zemith і натисніть Invite. Потім — «Надіслати посилання колезі» вгорі' : 'Введіть пошту колеги в панелі Zemith і натисніть Invite');
}

// ---------- помічник ----------
// Відповідає за довідкою Orbita; інше можна переслати в Zemith.
const QA = [
  { k: ['що так orbit', 'что так orbit', 'що так програм', 'что так программ', 'orbit', 'орбит', 'для чого програм', 'навіщо програм', 'зачем программ', 'що вмі', 'что умее', 'як працю програм', 'как работ программ'], t: 'Що таке Orbita', sec: 'what' },
  { k: ['промпт', 'prompt', 'запит це', 'запрос это'], t: 'Що таке промпт', a: '<p><b>Промпт</b> — це просто ваш запит до ШІ: питання або завдання, написане звичайними словами. Що точніше ви опишете задачу, то кращою буде відповідь.</p><p>Вдалі запити варто зберігати в «Готові запити», щоб колеги теж ними користувалися.</p>', go: [['guide:ask', 'Як ставити питання ШІ'], ['prompts', 'Готові запити']] },
  { k: ['почат', 'старт', 'перш', 'нач', 'с чего', 'з чого', 'перв', 'новачок', 'новичок', 'інструкц', 'инструкц', 'гайд', 'навча', 'обуч'], t: 'Старт за 5 хвилин', sec: 'start' },
  { k: ['zemith увій', 'увійт', 'війти', 'вход', 'войти', 'логін', 'логин', 'акаунт', 'аккаунт', 'регістр', 'регистр', 'зареєстр', 'зарегистр', 'парол', 'google', 'гугл', 'не пуска'], t: 'Вхід у Zemith', sec: 'login', go: [['zemith', 'Відкрити чат із ШІ']] },
  { k: ['не вдало', 'не удало', 'помилк вход', 'ошибк вход', 'браузер', 'хрестик', 'крестик', 'закрит вікн', 'закрыт окн'], t: 'Проблеми з входом', sec: 'trouble' },
  { k: ['як пита', 'как спрос', 'запитан', 'вопрос ии', 'питанн ші', 'промпт', 'сформулю', 'писат ші', 'писать ии', 'спитат', 'спросить', 'попроси'], t: 'Як ставити питання ШІ', sec: 'ask' },
  { k: ['модел', 'gpt', 'claude', 'клод', 'gemini', 'джеміні', 'джемини', 'гемини', 'chatgpt', 'чатгпт', 'яку обра', 'какую выбр', 'нейросет', 'нейромереж', 'perplexity', 'sonnet', 'opus'], t: 'Яку модель обрати', sec: 'models' },
  { k: ['спільн', 'совместн', 'разом', 'вместе', 'проект', 'collaborat', 'запросит в чат', 'пригласит в чат', 'поділит', 'поделит', 'shared', 'колег в чат ші', 'общий чат', 'спільний чат'], t: 'Спільна робота з ШІ', sec: 'collab', go: [['collab', 'Працювати разом зараз']] },
  { k: ['чат команд', 'командн чат', 'написат колег', 'написать колл', 'повідомлен', 'сообщен', 'особист', 'личн', 'загальн', 'общий канал', 'згада', 'упомян', '@', 'файл', 'скриншот', 'скрин', 'закріп', 'закреп', 'реакц', 'відповіст', 'ответит'], t: 'Чат команди', sec: 'chat', go: [['chat', 'Відкрити чат команди']] },
  { k: ['готов запит', 'готов запрос', 'шаблон', 'промпт', 'збереж запит', 'сохран запрос', 'бібліотек', 'библиотек'], t: 'Готові запити', sec: 'prompts', go: [['prompts', 'Відкрити готові запити']] },
  { k: ['тариф', 'кредит', 'підписк', 'подписк', 'оплат', 'плати', 'платит', 'гроші', 'деньг', 'закінч', 'законч', 'ліміт', 'лимит', 'plus', 'professional', 'профешнл', 'скільки', 'сколько'], t: 'Тариф і кредити', sec: 'plan', go: [['subs', 'Мій тариф']] },
  { k: ['клавіш', 'клавиш', 'гаряч', 'горяч', 'швидк запит', 'быстр запрос', 'ctrl', 'shortcut', 'хоткей'], t: 'Швидкий запит і клавіші', sec: 'keys' },
  { k: ['не працю', 'не работ', 'зламал', 'сломал', 'помилк', 'ошибк', 'проблем', 'не відкрива', 'не открыва', 'не підключ', 'не подключ', 'не бачу', 'не вижу', 'не надсила', 'не отправля'], t: 'Якщо щось не працює', sec: 'trouble' },
  { k: ['оновл', 'оновит', 'обнов', 'версі', 'верси', 'update', 'апдейт'], t: 'Оновлення', a: 'Orbita оновлюється сама: перевіряє щогодини й щоразу, коли ви відкриваєте вікно. Коли нова версія завантажиться, внизу бокової панелі з’явиться кнопка «Перезапустити й оновити».', go: [['settings', 'Налаштування → Оновлення']] },
  { k: ['додат працівн', 'добавит сотрудн', 'новий працівн', 'нового сотрудн', 'додати колег', 'добавить колл', 'запрошенн', 'приглашен', 'код запрош', 'код приглаш', 'invite', 'видат тариф', 'выдать тариф', 'місце', 'место', 'seat', 'workspace'], t: 'Для адміністратора', sec: 'admin', admin: true, go: [['team', 'Команда'], ['workspace', 'Керувати командою в Zemith']] },
  { k: ['додат працівн', 'добавит сотрудн', 'додати колег', 'добавить колл', 'новий колег', 'новый сотрудн', 'новый коллег'], t: 'Як додати колегу', member: true, a: 'Додавати людей у команду може лише адміністратор. Напишіть йому пошту колеги — він додасть її в Orbita, видасть тариф у Zemith і надішле колезі запрошення.' },
  { k: ['код', 'запрош', 'приглаш'], t: 'Код запрошення', a: 'Код запрошення підключає вас до команди й чату. Його надсилає адміністратор. Новий код вставляється в «Налаштування» → «Код запрошення».', go: [['settings', 'Налаштування']] },
  { k: ['телефон', 'мобіл', 'мобил', 'смартфон', 'андроїд', 'андроид', 'android', 'айфон', 'iphone', 'ios', 'qr', 'кьюар', 'на ходу'], t: 'Orbita на телефоні', sec: 'phone', go: [['phone', 'Показати QR-коди']] },
  { k: ['тем', 'світл', 'светл', 'темн', 'вигляд', 'оформлен', 'колір', 'цвет'], t: 'Тема оформлення', a: 'Світла або темна тема перемикається в «Налаштування» → «Вигляд».', go: [['settings', 'Налаштування']] },
  { k: ['автозапуск', 'запуск з систем', 'запуск при включ', 'разом із систем', 'вместе с систем'], t: 'Запуск разом із комп’ютером', a: '«Налаштування» → «Профіль» → «Запускати Orbita разом із системою».', go: [['settings', 'Налаштування']] },
  { k: ['картин', 'зображен', 'изображен', 'фото', 'листівк', 'открытк', 'малюн', 'рисун', 'намалю', 'нарису'], t: 'Картинки', a: 'Картинки створюються в Zemith у розділі <b>Creative</b> (меню ліворуч у «Чат із ШІ»). Опишіть, що має бути на картинці, стиль і кольори.', go: [['zemith', 'Відкрити чат із ШІ']] },
  { k: ['документ', 'pdf', 'пдф', 'word', 'excel', 'таблиц', 'прикріп', 'прикреп', 'завантаж файл', 'загрузить файл'], t: 'Робота з документами', a: 'У «Чат із ШІ» натисніть скріпку в полі для повідомлення й оберіть файл. Для довгих документів краще обрати модель <b>Gemini</b>. Потім поставте конкретне питання: «перекажи головне», «знайди дати й суми».', go: [['zemith', 'Відкрити чат із ШІ']] },
  { k: ['приватн', 'конфіденц', 'конфиденц', 'безпек', 'безопас', 'дані', 'данн', 'хто бачить', 'кто видит', 'хто може бачит', 'кто может видет', 'секрет'], t: 'Приватність', a: 'Ваші запити до ШІ обробляє сервіс Zemith і компанії-розробники моделей. Паролі, номери карток і особисті дані клієнтів у ШІ краще не надсилати. Чат команди бачать лише учасники вашої команди.' },
];
function stems(text) {
  return String(text || '').toLowerCase().replace(/ё/g, 'е').replace(/[’'`]/g, '')
    .split(/[^\p{L}\p{N}@]+/u).filter(Boolean);
}
function matchQA(q) {
  const words = stems(q);
  const joined = ' ' + words.join(' ') + ' ';
  const scored = QA.filter(x => (!x.admin || isAdmin()) && (!x.member || !isAdmin())).map(x => {
    let s = 0;
    for (const key of x.k) {
      const parts = key.split(' ');
      if (parts.length > 1) { if (parts.filter(Boolean).every(p => words.some(w => w.startsWith(p)))) s += 3; }
      else if (key === '@' ? joined.includes('@') : words.some(w => w.startsWith(key) || (key.length >= 5 && w.length >= 4 && key.startsWith(w)))) s += key.length >= 5 ? 2 : 1;
    }
    return { x, s };
  }).filter(r => r.s > 0).sort((a, b) => b.s - a.s);
  return scored;
}
const ASK = { open: false, log: [] };
function plainText(html) { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+\n/g, '\n').replace(/[ \t]+/g, ' ').trim(); }
function answerFor(item) {
  if (item.a) return item.a;
  const g = GUIDE.find(x => x.id === item.sec);
  return g ? g.body() : '';
}
function asstReply(q) {
  const res = matchQA(q);
  if (!res.length) {
    ASK.log.push({ who: 'bot', html: `<p>У довідці Orbita я такого не знайшов.</p><p class="dim">Можу передати питання ШІ в Zemith разом із довідкою — він відповість ширше.</p>`, go: [['ask-zemith', 'Спитати ШІ в Zemith'], ['guide', 'Відкрити довідку']], q });
    return;
  }
  const best = res[0].x;
  const more = res.slice(1, 3).map(r => r.x).filter(x => x.t !== best.t);
  ASK.log.push({ who: 'bot', title: best.t, html: answerFor(best), go: [...(best.go || []), ...(best.sec ? [['guide:' + best.sec, 'Відкрити в довідці']] : [])], more: more.map(m => m.t), q });
}
function renderAssistant() {
  let host = $('#asst');
  if (!host) { host = document.createElement('div'); host.id = 'asst'; document.body.appendChild(host); }
  if (!S.settings.email) { host.innerHTML = ''; return; }
  if (!ASK.open) {
    host.innerHTML = `<button class="asst-fab" id="asst-fab" title="Помічник: спитайте, як щось зробити">${svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.6 1.3c0 1.7-2.1 2-2.1 3.2M12 17h.01"/>')}<span>Помічник</span></button>`;
    $('#asst-fab').onclick = () => openAssistant(true);
    return;
  }
  const sugg = ['З чого почати?', 'Як увійти в Zemith?', 'Як працювати разом над одним чатом?', 'Яку модель обрати?', 'Як надіслати файл колезі?', isAdmin() ? 'Як додати працівника?' : 'Що таке кредити?'];
  host.innerHTML = `
    <div class="asst-panel" role="dialog" aria-label="Помічник Orbita">
      <div class="asst-head"><b>Помічник Orbita</b><span class="dim">Підкаже, як що зробити</span><button class="tb" id="asst-x" title="Закрити">${svg('<path d="M6 6l12 12M18 6L6 18"/>')}</button></div>
      <div class="asst-log" id="asst-log">
        <div class="am bot"><p>Привіт! Спитайте своїми словами, наприклад: «як поділитися чатом з колегою» або «де подивитися кредити».</p></div>
        ${ASK.log.map((m, i) => m.who === 'me' ? `<div class="am me">${esc(m.text)}</div>`
          : `<div class="am bot">${m.title ? `<b class="at">${esc(m.title)}</b>` : ''}<div class="ab">${m.html}</div>
              ${m.go && m.go.length ? `<div class="row" style="flex-wrap:wrap;margin-top:10px">${m.go.map(([g, l]) => `<button class="btn small ${g === 'ask-zemith' || g === 'collab' ? '' : 'ghost'}" data-ago="${esc(g)}" data-i="${i}">${esc(l)}</button>`).join('')}</div>` : ''}
              ${m.more && m.more.length ? `<div class="more">Також може допомогти: ${m.more.map(t => `<button class="link" data-more="${esc(t)}">${esc(t)}</button>`).join(', ')}</div>` : ''}</div>`).join('')}
      </div>
      ${ASK.log.length ? '' : `<div class="asst-sugg">${sugg.map(s => `<button data-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>`}
      <form class="asst-in" id="asst-form"><input id="asst-q" placeholder="Як мені…" autocomplete="off"><button class="btn" title="Спитати">${I.send}</button></form>
    </div>`;
  const log = $('#asst-log'); const lastQ = $$('.am.me', log).pop(); log.scrollTop = lastQ ? lastQ.offsetTop - 12 : log.scrollHeight;
  const qi = $('#asst-q'); qi.value = ASK.draft || ''; qi.oninput = () => { ASK.draft = qi.value; };
  $('#asst-x').onclick = () => openAssistant(false);
  $('#asst-form').onsubmit = (e) => { e.preventDefault(); askAssistant($('#asst-q').value); };
  $$('[data-sug]', host).forEach(b => b.onclick = () => askAssistant(b.dataset.sug));
  $$('[data-more]', host).forEach(b => b.onclick = () => { const x = QA.find(q => q.t === b.dataset.more); if (x) { ASK.log.push({ who: 'me', text: x.t }); ASK.log.push({ who: 'bot', title: x.t, html: answerFor(x), go: [...(x.go || []), ...(x.sec ? [['guide:' + x.sec, 'Відкрити в довідці']] : [])] }); renderAssistant(); } });
  $$('[data-ago]', host).forEach(b => b.onclick = () => {
    const g = b.dataset.ago;
    if (g === 'ask-zemith') return askZemith(ASK.log[Number(b.dataset.i)].q);
    if (g === 'guide') return openGuide();
    const tmp = document.createElement('div'); tmp.innerHTML = `<button data-go="${esc(g)}"></button>`; bindActions(tmp); tmp.firstChild.click();
  });
  bindActions($('#asst-log'));
  setTimeout(() => $('#asst-q') && $('#asst-q').focus(), 30);
}
function askAssistant(q) {
  q = String(q || '').trim(); if (!q) return;
  ASK.draft = '';
  ASK.log.push({ who: 'me', text: q });
  asstReply(q);
  renderAssistant();
}
function openAssistant(on) {
  ASK.open = on;
  document.body.classList.toggle('asst-open', on);
  hub.assistant(on ? 380 : 0);
  renderAssistant();
}
async function askZemith(q) {
  const ctx = GUIDE.filter(g => !g.admin || isAdmin()).map(g => `## ${g.title}\n${plainText(g.body())}`).join('\n\n');
  const text = `Ти — помічник програми Orbita (робочий простір команди: чат із ШІ через Zemith, чат команди, готові запити). Відповідай коротко й простою мовою, українською. Ось довідка програми:\n\n${ctx}\n\nПитання користувача: ${q}`;
  const ok = await hub.zemithInsert(text);
  toast(ok ? 'Питання вставлено в Zemith разом із довідкою. Натисніть Enter, щоб надіслати' : 'Питання скопійовано. Вставте його в Zemith: Ctrl+V');
}
