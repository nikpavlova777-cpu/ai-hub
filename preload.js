const { contextBridge, ipcRenderer } = require('electron');

const invoke = async (ch, arg) => {
  try { return await ipcRenderer.invoke(ch, arg); }
  catch (e) { throw new Error(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
};

contextBridge.exposeInMainWorld('hub', {
  init: () => invoke('init'),
  setupAdmin: (d) => invoke('setup-admin', d),
  setupMember: (d) => invoke('setup-member', d),
  addMember: (d) => invoke('add-member', d),
  removeMember: (email) => invoke('remove-member', email),
  refreshTeam: () => invoke('refresh-team'),
  checkNow: (d) => invoke('check-now', d),
  rememberPage: () => invoke('remember-page'),
  saveSettings: (d) => invoke('save-settings', d),
  testAi: () => invoke('test-ai'),
  planRefresh: () => invoke('plan-refresh'),
  resetApp: () => invoke('reset-app'),
  openAdminPage: (d) => ipcRenderer.send('open-admin-page', d),
  open: (id) => ipcRenderer.send('open', id),
  nav: (a) => ipcRenderer.send('nav', a),
  signOutService: (id) => ipcRenderer.send('sign-out-service', id),
  openLink: (url) => ipcRenderer.send('open-link', url),
  chatState: () => invoke('chat-state'),
  chatSend: (m) => invoke('chat-send', m),
  chatOpenDm: (email) => invoke('chat-open-dm', email),
  chatRead: (d) => invoke('chat-read', d),
  shareZemith: (d) => invoke('share-zemith', d),
  openZemithLink: (url) => ipcRenderer.send('open-zemith-link', url),
  setSidebar: (w) => ipcRenderer.send('sidebar', w),
  assistant: (w) => ipcRenderer.send('assistant', w),
  zemithCollab: () => invoke('zemith-collab'),
  updateState: () => invoke('update-state'),
  updateCheck: () => invoke('update-check'),
  updateInstall: () => invoke('update-install'),
  chatReact: (d) => invoke('chat-react', d),
  chatPin: (d) => invoke('chat-pin', d),
  promptSave: (p) => invoke('prompt-save', p),
  promptDelete: (id) => invoke('prompt-delete', id),
  promptUse: (d) => invoke('prompt-use', d),
  zemithInsert: (t) => invoke('zemith-insert', t),
  uploadFile: (f) => invoke('upload-file', f),
  rotateCode: () => invoke('rotate-code'),
  quickSubmit: (d) => invoke('quick-submit', d),
  quickClose: () => ipcRenderer.send('quick-close'),
  on: (ch, cb) => ipcRenderer.on(ch, (_e, d) => cb(d)),
});
