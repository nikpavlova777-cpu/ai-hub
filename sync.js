// Клієнт серверної частини (Google Apps Script у таблиці Workspace)
class Sync {
  constructor(getSettings) { this.getSettings = getSettings; }

  get configured() { const s = this.getSettings(); return !!(s.syncUrl && (s.teamToken || s.adminToken)); }

  async call(action, body = {}) {
    const s = this.getSettings();
    if (!s.syncUrl) throw new Error('Синхронізацію не налаштовано');
    if (/docs\.google\.com\/spreadsheets/.test(s.syncUrl))
      throw new Error('Це посилання на саму таблицю. Потрібне посилання вебзастосунку з Apps Script — воно починається з https://script.google.com/macros/s/ і закінчується на /exec.');
    if (!/^https:\/\/script\.google(usercontent)?\.com\/(a\/macros\/[^/]+\/|macros\/)s\/[^/]+\/(exec|dev)/.test(s.syncUrl))
      throw new Error('Невірне посилання. Потрібен URL вебзастосунку: https://script.google.com/macros/s/…/exec');
    const payload = { action, teamToken: s.teamToken, adminToken: s.adminToken || undefined, ...body };
    const res = await fetch(s.syncUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch {
      if (/accounts\.google\.com|ServiceLogin|signin/i.test(text) || /accounts\.google\.com/.test(res.url))
        throw new Error('Google вимагає входу: у розгортанні вебзастосунку виберіть «Хто має доступ: Усі» і розгорніть нову версію.');
      throw new Error('Сервер повернув не те, що очікувалось. Перевірте, що це URL вебзастосунку (закінчується на /exec).');
    }
    if (!data.ok) throw new Error(ERRORS[data.error] || data.error || 'Невідома помилка');
    return data;
  }

  // Код запрошення для працівників: адреса сервера + токен команди
  static makeInvite(url, teamToken, chat) {
    const o = { u: url || '', t: teamToken || '' };
    if (chat && chat.dbUrl && chat.teamId) o.c = { d: chat.dbUrl, i: chat.teamId };
    return 'AIHUB-' + Buffer.from(JSON.stringify(o)).toString('base64url');
  }
  static parseInvite(code) {
    const raw = String(code || '').trim().replace(/^AIHUB-/, '');
    const o = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!o.u && !o.c) throw new Error('bad');
    const out = {};
    if (o.u && o.t) { out.syncUrl = o.u; out.teamToken = o.t; }
    if (o.c && o.c.d && o.c.i) out.chat = { dbUrl: o.c.d, teamId: o.c.i };
    return out;
  }
}

const ERRORS = {
  unauthorized: 'Невірний код запрошення або токен',
  already_initialized: 'Ця таблиця вже прив’язана до іншого адміністратора',
  admin_only: 'Дія доступна лише адміністратору',
  bad_email: 'Невірна адреса пошти',
  not_in_team: 'Цієї пошти немає в команді. Попросіть адміністратора додати вас',
  cannot_remove_admin: 'Адміністратора видалити не можна',
  missing_fields: 'Не вистачає даних',
  too_large: 'Файл завеликий: максимум 15 МБ',
  unknown_action: 'Оновіть код Google Таблиці до нової версії (див. README)',
};

module.exports = { Sync };
