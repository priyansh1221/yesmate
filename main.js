const { app, BrowserWindow, ipcMain, systemPreferences, desktopCapturer, shell, session } = require('electron');
const path = require('path');
const Store = require('electron-store');
const { transcribeBuffer, hasLocalWhisper } = require('./src/transcription');
const { streamSuggestion } = require('./src/ai-assistant');

const store = new Store({
  defaults: {
    provider: 'groq',
    groqKey: '',
    openaiKey: '',
    preferLocal: false,
    privateMode: true,
    callType: 'interview',
    systemAudioDeviceLabel: '',
    autoSuggest: true,
    swapSpeakers: false,
    sourceMode: 'sys-only',
    persuasionMode: 'normal',
  },
});

// One-time migration: force mic off for existing users who want sys-only behavior
if (!store.get('migratedSysOnly')) {
  store.set('sourceMode', 'sys-only');
  store.set('migratedSysOnly', true);
}

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 460,
    height: 640,
    x: 40,
    y: 60,
    frame: false,
    transparent: true,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  applyPrivateMode(store.get('privateMode'));

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  if (process.argv.includes('--dev')) win.webContents.openDevTools({ mode: 'detach' });
}

function applyPrivateMode(enabled) {
  if (!win) return;
  win.setContentProtection(!!enabled);
}

app.whenReady().then(async () => {
  if (process.platform === 'darwin' && store.get('sourceMode') !== 'sys-only') {
    const mic = systemPreferences.getMediaAccessStatus('microphone');
    if (mic !== 'granted') {
      try { await systemPreferences.askForMediaAccess('microphone'); } catch {}
    }
  }

  // Enable native system audio capture (ScreenCaptureKit on macOS) via getDisplayMedia.
  // No BlackHole required; speakers continue to work.
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      callback({ video: sources[0], audio: 'loopback' });
    } catch (err) {
      callback({});
    }
  }, { useSystemPicker: false });

  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

ipcMain.handle('settings:get', () => store.store);
ipcMain.handle('settings:set', (_e, patch) => {
  for (const [k, v] of Object.entries(patch)) store.set(k, v);
  if ('privateMode' in patch) applyPrivateMode(patch.privateMode);
  return store.store;
});

ipcMain.handle('window:minimize', () => win && win.minimize());
ipcMain.handle('window:close', () => win && win.close());
ipcMain.handle('window:togglePrivate', () => {
  const next = !store.get('privateMode');
  store.set('privateMode', next);
  applyPrivateMode(next);
  return next;
});

ipcMain.handle('transcribe', async (_e, { wavBuffer, speaker }) => {
  const provider = store.get('provider');
  const groqKey = store.get('groqKey');
  const openaiKey = store.get('openaiKey');
  const preferLocal = store.get('preferLocal');
  const buf = Buffer.from(wavBuffer);
  try {
    const text = await transcribeBuffer(buf, { provider, groqKey, openaiKey, preferLocal });
    return { ok: true, text, speaker };
  } catch (err) {
    return { ok: false, error: err.message, speaker };
  }
});

ipcMain.handle('ai:suggest', async (event, { transcript, callType, extra, context }) => {
  const provider = store.get('provider');
  const groqKey = store.get('groqKey');
  const openaiKey = store.get('openaiKey');
  const persuasionMode = store.get('persuasionMode');
  const id = Date.now() + Math.random();
  try {
    await streamSuggestion(
      { provider, groqKey, openaiKey, transcript, callType, extra, context, persuasionMode },
      (delta) => event.sender.send('ai:delta', { id, delta }),
    );
    event.sender.send('ai:done', { id });
    return { ok: true, id };
  } catch (err) {
    event.sender.send('ai:error', { id, error: err.message });
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('local:available', async () => hasLocalWhisper());

ipcMain.handle('shell:open', (_e, url) => shell.openExternal(url));
