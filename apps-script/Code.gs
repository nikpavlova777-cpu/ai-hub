/**
 * AI Hub — серверна частина в Google Таблиці (Apps Script).
 * Розгортання: Розширення → Apps Script → вставити цей код → Розгорнути → Нове розгортання →
 * тип «Вебзастосунок», «Виконувати від імені: Я», «Доступ: Усі». Скопіювати URL у AI Hub.
 *
 * Аркуші створюються автоматично: Team, Status, Billing, Log.
 * Перший виклик init від адміністратора зберігає токени; повторно перезаписати їх не можна.
 */

const SHEETS = {
  Team: ['email', 'name', 'role', 'addedAt'],
  Status: ['email', 'service', 'connected', 'checkedAt', 'device', 'appVersion', 'plan', 'credits', 'renewal'],
  Billing: ['service', 'json', 'updatedAt'],
  Log: ['time', 'email', 'event', 'details'],
};

function doGet() {
  return json_({ ok: true, app: 'AI Hub', initialized: !!props_().getProperty('ADMIN_TOKEN') });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_json' }); }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return json_(route_(req));
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function route_(req) {
  const p = props_();
  const adminToken = p.getProperty('ADMIN_TOKEN');
  const teamToken = p.getProperty('TEAM_TOKEN');

  if (req.action === 'init') {
    if (adminToken) {
      if (req.adminToken === adminToken) return { ok: true, already: true };
      return { ok: false, error: 'already_initialized' };
    }
    if (!req.adminToken || !req.teamToken || !req.email) return { ok: false, error: 'missing_fields' };
    p.setProperty('ADMIN_TOKEN', req.adminToken);
    p.setProperty('TEAM_TOKEN', req.teamToken);
    p.setProperty('ADMIN_EMAIL', norm_(req.email));
    upsertMember_(req.email, req.name || '', 'admin');
    log_(req.email, 'init', 'Команду створено');
    return { ok: true };
  }

  const isAdmin = !!adminToken && req.adminToken === adminToken;
  const isTeam = isAdmin || (!!teamToken && req.teamToken === teamToken);
  if (!isTeam) return { ok: false, error: 'unauthorized' };

  switch (req.action) {
    case 'whoami': {
      const m = team_().find(x => x.email === norm_(req.email));
      return { ok: true, member: m || null, admin: isAdmin };
    }
    case 'team':
      return { ok: true, team: team_() };
    case 'addMember': {
      if (!isAdmin) return { ok: false, error: 'admin_only' };
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(req.email || '')) return { ok: false, error: 'bad_email' };
      upsertMember_(req.email, req.name || '', 'member');
      log_(req.email, 'addMember', req.name || '');
      return { ok: true, team: team_() };
    }
    case 'removeMember': {
      if (!isAdmin) return { ok: false, error: 'admin_only' };
      if (norm_(req.email) === p.getProperty('ADMIN_EMAIL')) return { ok: false, error: 'cannot_remove_admin' };
      deleteRows_('Team', r => r[0] === norm_(req.email));
      deleteRows_('Status', r => r[0] === norm_(req.email));
      log_(req.email, 'removeMember', '');
      return { ok: true, team: team_() };
    }
    case 'report': {
      const email = norm_(req.email);
      if (!team_().find(x => x.email === email)) return { ok: false, error: 'not_in_team' };
      const sh = sheet_('Status');
      const rows = sh.getDataRange().getValues();
      const now = new Date().toISOString();
      Object.keys(req.statuses || {}).forEach(service => {
        const s = req.statuses[service];
        const row = [email, service, !!s.connected, s.checkedAt || now, req.device || '', req.appVersion || '', String(s.plan || '').slice(0, 40), typeof s.credits === 'number' ? s.credits : '', String(s.renewal || '').slice(0, 10)];
        let idx = rows.findIndex((r, i) => i > 0 && r[0] === email && r[1] === service);
        if (idx > 0) sh.getRange(idx + 1, 1, 1, row.length).setValues([row]);
        else { sh.appendRow(row); rows.push(row); }
      });
      return { ok: true };
    }
    case 'statuses': {
      const rows = sheet_('Status').getDataRange().getValues().slice(1);
      return { ok: true, statuses: rows.map(r => ({ email: r[0], service: r[1], connected: r[2] === true || r[2] === 'TRUE', checkedAt: r[3], device: r[4], appVersion: r[5], plan: r[6] || '', credits: r[7] === '' || r[7] == null ? null : Number(r[7]), renewal: r[8] instanceof Date ? Utilities.formatDate(r[8], 'UTC', 'yyyy-MM-dd') : String(r[8] || '') })) };
    }
    case 'putBilling': {
      if (!isAdmin) return { ok: false, error: 'admin_only' };
      const sh = sheet_('Billing');
      const rows = sh.getDataRange().getValues();
      const row = [req.service, JSON.stringify(req.data || {}), new Date().toISOString()];
      const idx = rows.findIndex((r, i) => i > 0 && r[0] === req.service);
      if (idx > 0) sh.getRange(idx + 1, 1, 1, 3).setValues([row]); else sh.appendRow(row);
      return { ok: true };
    }
    case 'billing': {
      const rows = sheet_('Billing').getDataRange().getValues().slice(1);
      const out = {};
      rows.forEach(r => { try { out[r[0]] = { ...JSON.parse(r[1]), updatedAt: r[2] }; } catch (e) {} });
      return { ok: true, billing: out };
    }
    case 'rotate': {
      // новий код команди: старі коди запрошення перестають працювати
      if (!isAdmin) return { ok: false, error: 'admin_only' };
      if (!req.newTeamToken || String(req.newTeamToken).length < 16) return { ok: false, error: 'missing_fields' };
      p.setProperty('TEAM_TOKEN', req.newTeamToken);
      log_(p.getProperty('ADMIN_EMAIL'), 'rotate', 'Код запрошення змінено');
      return { ok: true };
    }
    case 'upload': {
      // файл у теку на Google Диску адміністратора; доступ — за посиланням
      const size = Math.floor(String(req.data || '').length * 3 / 4);
      if (!req.data || !req.name) return { ok: false, error: 'missing_fields' };
      if (size > 15 * 1024 * 1024) return { ok: false, error: 'too_large' };
      const folders = DriveApp.getFoldersByName('AI Hub — файли команди');
      const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder('AI Hub — файли команди');
      const blob = Utilities.newBlob(Utilities.base64Decode(req.data), req.mime || 'application/octet-stream', String(req.name).slice(0, 120));
      const file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      file.setDescription('Завантажено з AI Hub: ' + norm_(req.email));
      return { ok: true, file: { id: file.getId(), url: file.getUrl(), name: file.getName(), mime: file.getMimeType(), size: file.getSize() } };
    }
    case 'log': {
      log_(req.email, req.event || 'event', req.details || '');
      return { ok: true };
    }
    default:
      return { ok: false, error: 'unknown_action' };
  }
}

// ---------- допоміжне ----------
function props_() { return PropertiesService.getScriptProperties(); }
function norm_(s) { return String(s || '').trim().toLowerCase(); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function sheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(SHEETS[name]); sh.setFrozenRows(1); }
  else if (sh.getLastColumn() < SHEETS[name].length) sh.getRange(1, 1, 1, SHEETS[name].length).setValues([SHEETS[name]]);
  return sh;
}

function team_() {
  return sheet_('Team').getDataRange().getValues().slice(1)
    .filter(r => r[0])
    .map(r => ({ email: r[0], name: r[1], role: r[2], addedAt: r[3] }));
}

function upsertMember_(email, name, role) {
  const sh = sheet_('Team');
  const rows = sh.getDataRange().getValues();
  const e = norm_(email);
  const idx = rows.findIndex((r, i) => i > 0 && r[0] === e);
  if (idx > 0) sh.getRange(idx + 1, 2, 1, 2).setValues([[name || rows[idx][1], role]]);
  else sh.appendRow([e, name, role, new Date().toISOString()]);
}

function deleteRows_(name, pred) {
  const sh = sheet_(name);
  const rows = sh.getDataRange().getValues();
  for (let i = rows.length - 1; i >= 1; i--) if (pred(rows[i])) sh.deleteRow(i + 1);
}

function log_(email, event, details) {
  sheet_('Log').appendRow([new Date().toISOString(), norm_(email), event, details]);
}

// Запустіть один раз у редакторі, щоб дозволити доступ до Диска (файли в чаті)
function authorizeDrive() { DriveApp.getRootFolder(); }
