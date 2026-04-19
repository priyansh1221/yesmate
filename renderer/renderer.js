const el = (id) => document.getElementById(id);

const state = {
  running: false,
  settings: null,
  mic: null,
  sys: null,
  transcript: [],
  private: true,
  suggestingLock: false,
  lastThemAt: 0,
  sysLoudAt: 0,
  micLoudAt: 0,
};

const HALLUCINATION_PHRASES = new Set([
  'you', 'thanks', 'thank you', 'thanks for watching', 'thanks for watching!',
  'bye', 'bye bye', 'okay', 'ok', 'uh', 'um', 'mm', 'hmm', 'yeah', 'hi',
  'subscribe', 'please subscribe', 'like and subscribe', 'foreign',
]);
function isHallucination(text) {
  const t = text.trim().toLowerCase();
  if (!t) return true;
  const clean = t.replace(/[^\w\s]/g, '').trim();
  if (clean.length < 3) return true;
  if (/^\.+$/.test(t)) return true;
  if (/^\[.*\]$/.test(t)) return true;
  if (/^\(.*\)$/.test(t)) return true;
  if (HALLUCINATION_PHRASES.has(clean)) return true;
  if (clean.split(/\s+/).length === 1 && clean.length < 4) return true;
  return false;
}

function normalize(s) { return s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim(); }
function similar(a, b) {
  a = normalize(a); b = normalize(b);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const wa = new Set(a.split(' ')); const wb = b.split(' ');
  let hit = 0; for (const w of wb) if (wa.has(w)) hit++;
  return hit / Math.max(wa.size, wb.length) > 0.7;
}

function addLine(speaker, text) {
  if (!text) return;
  if (isHallucination(text)) return;
  const now = Date.now();
  const last = state.transcript[state.transcript.length - 1];
  if (last && similar(last.text, text) && now - last.t < 3500) return;
  if (speaker === 'you') {
    const recentThem = state.transcript.slice(-4).reverse().find((t) => t.speaker === 'them' && now - t.t < 3500);
    if (recentThem && similar(recentThem.text, text)) return;
  }
  const prev = state.transcript[state.transcript.length - 1];
  state.transcript.push({ speaker, text, t: now });
  const hideLabels = (state.settings && state.settings.sourceMode) === 'sys-only';
  const box = el('transcript');
  const gap = prev ? now - prev.t : 0;
  const shouldBreak = prev && (gap > 2500 || prev.speaker !== speaker);
  if (shouldBreak) box.appendChild(document.createElement('br'));
  const frag = document.createElement('span');
  frag.className = 't-frag ' + (speaker === 'them' ? 'them' : 'you');
  const trimmed = text.trim().replace(/[.!?]+$/, '');
  const punct = /[.!?]$/.test(text.trim()) ? text.trim().slice(-1) : '.';
  const prefix = hideLabels ? '' : (speaker === 'them' ? 'Them: ' : 'You: ');
  const leading = box.childNodes.length && !shouldBreak ? ' ' : '';
  frag.textContent = leading + prefix + trimmed + punct + ' ';
  box.appendChild(frag);
  box.scrollTop = box.scrollHeight;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function setLevel(which, rms) {
  const b = el(which === 'mic' ? 'levelMic' : 'levelSys');
  if (!b) return;
  b.classList.toggle('on', rms > 0.01);
}

function floatToWav(float32, sampleRate) {
  const len = float32.length;
  const buf = new ArrayBuffer(44 + len * 2);
  const view = new DataView(buf);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); view.setUint32(4, 36 + len * 2, true); ws(8, 'WAVE');
  ws(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  ws(36, 'data'); view.setUint32(40, len * 2, true);
  let off = 44;
  for (let i = 0; i < len; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    off += 2;
  }
  return buf;
}

async function openStream(label, deviceId) {
  const isMic = label === 'mic';
  if (label === 'sys' && !deviceId) {
    // Native system audio via ScreenCaptureKit. We request video too (required by API)
    // then immediately drop the video track.
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    stream.getVideoTracks().forEach((t) => t.stop());
    if (!stream.getAudioTracks().length) throw new Error('macOS refused system audio capture');
    return stream;
  }
  const audio = deviceId
    ? { deviceId: { exact: deviceId }, echoCancellation: isMic, noiseSuppression: isMic, autoGainControl: isMic }
    : { echoCancellation: isMic, noiseSuppression: isMic, autoGainControl: isMic };
  return navigator.mediaDevices.getUserMedia({ audio, video: false });
}

async function buildCapture(deviceId, label) {
  let stream;
  try {
    stream = await openStream(label, deviceId);
  } catch (e) {
    throw new Error(`Could not open ${label}${deviceId ? ` (${deviceId.slice(0, 8)}…)` : ''}: ${e.message}`);
  }
  const ctx = new AudioContext();
  await ctx.audioWorklet.addModule('pcm-worklet.js');
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'pcm-processor');
  src.connect(node);
  node.port.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === 'level') {
      setLevel(label, m.rms);
      return;
    }
    if (m.type !== 'chunk') return;
    handleChunk(label, m);
  };
  return { stream, ctx, node };
}

const ARBITER_WINDOW_MS = 600;
const pendingChunks = { mic: null, sys: null };
let arbiterTimer = null;

function handleChunk(label, m) {
  if (!m.chunkRms || m.chunkRms < 0.006) return;
  pendingChunks[label] = { ...m, at: Date.now() };
  if (!pendingChunks.mic || !pendingChunks.sys) {
    clearTimeout(arbiterTimer);
    arbiterTimer = setTimeout(flushArbiter, ARBITER_WINDOW_MS);
  } else {
    flushArbiter();
  }
}

async function flushArbiter() {
  const { mic, sys } = pendingChunks;
  pendingChunks.mic = null;
  pendingChunks.sys = null;

  const swap = !!(state.settings && state.settings.swapSpeakers);
  const mode = (state.settings && state.settings.sourceMode) || 'direct';

  const send = async (m, speaker) => {
    const wav = floatToWav(m.pcm, m.sampleRate);
    const res = await window.api.transcribe({ wavBuffer: wav, speaker });
    if (res && res.ok && res.text) {
      addLine(speaker, res.text);
      if (speaker === 'them') { state.lastThemAt = Date.now(); maybeAutoSuggest(); }
    }
  };

  const labelMic = swap ? 'them' : 'you';
  const labelSys = swap ? 'you' : 'them';

  if (mode === 'mic-only') {
    if (mic) await send(mic, labelMic);
    return;
  }
  if (mode === 'sys-only') {
    if (sys) await send(sys, 'them');
    return;
  }
  if (mode === 'direct') {
    if (mic) await send(mic, labelMic);
    if (sys) await send(sys, labelSys);
    return;
  }

  // auto: energy arbitration
  const bothClose = mic && sys && Math.abs(mic.at - sys.at) < 2000;
  if (bothClose) {
    const winner = mic.chunkRms >= sys.chunkRms ? 'mic' : 'sys';
    if (winner === 'mic') await send(mic, labelMic);
    else await send(sys, labelSys);
  } else {
    if (mic) await send(mic, labelMic);
    if (sys) await send(sys, labelSys);
  }
}

const QUESTION_WORDS = /\b(what|why|how|when|where|who|which|tell me|explain|describe|walk me|can you|could you|would you|do you|have you|are you|is there|should|difference|example)\b/i;
function isQuestionLike(text) {
  const t = (text || '').trim();
  if (t.length < 15) return false;
  if (/\?\s*$/.test(t)) return true;
  if (QUESTION_WORDS.test(t)) return true;
  if (t.split(/\s+/).length >= 10) return true;
  return false;
}
function newThemSinceLastFire() {
  // Only fire if a genuine new "them" turn has arrived since lastFireAt
  // AND combined new content looks like a question. Prevents noise/filler
  // ("okay", "mm-hmm", stray hallucinations) from wiping the good answer.
  const fresh = state.transcript.filter((t) => t.speaker === 'them' && t.t > lastFireAt);
  if (!fresh.length) return false;
  const merged = fresh.map((t) => t.text).join(' ').trim();
  return isQuestionLike(merged);
}

let autoTimer = null;
let lastFireAt = 0;
const POST_FIRE_COOLDOWN_MS = 10000;
const END_OF_UTTERANCE_MS = 1600;
function maybeAutoSuggest() {
  if (state.settings.autoSuggest === false) return;
  clearTimeout(autoTimer);
  autoTimer = setTimeout(() => {
    if (Date.now() - state.lastThemAt < END_OF_UTTERANCE_MS) return;
    if (Date.now() - lastFireAt < POST_FIRE_COOLDOWN_MS) return;
    if (!newThemSinceLastFire()) return;
    lastFireAt = Date.now();
    triggerSuggest();
  }, END_OF_UTTERANCE_MS);
}

async function triggerSuggest() {
  if (state.suggestingLock) return;
  state.suggestingLock = true;
  // Do NOT clear the suggestion box yet — keep the previous answer on screen
  // until the new stream actually produces its first token. That way, if the
  // request fails or is slow, the user still has the last good answer.
  state.pendingClear = true;
  el('aiStatus').textContent = 'thinking…';
  try {
    await window.api.suggest({
      transcript: state.transcript,
      callType: el('callType').value,
      extra: state.settings.extra || '',
      context: {
        company: state.settings.ctxCompany || '',
        role: state.settings.ctxRole || '',
        counterparty: state.settings.ctxCounterparty || '',
        purpose: state.settings.ctxPurpose || '',
        you: state.settings.ctxYou || '',
        companyInfo: state.settings.ctxCompanyInfo || '',
      },
    });
  } catch (e) {
    el('aiStatus').textContent = 'error: ' + e.message;
    state.suggestingLock = false;
  }
}

window.api.onAIDelta(({ delta }) => {
  const s = el('suggestion');
  if (state.pendingClear) { s.textContent = ''; state.pendingClear = false; }
  s.textContent += delta;
  s.scrollTop = s.scrollHeight;
});
window.api.onAIDone(() => { el('aiStatus').textContent = ''; state.suggestingLock = false; state.pendingClear = false; });
window.api.onAIError(({ error }) => {
  // Keep the previous answer on screen; just surface the error in status.
  el('aiStatus').textContent = 'error: ' + error;
  state.suggestingLock = false;
  state.pendingClear = false;
});

async function listDevices() {
  const mode = (state.settings && state.settings.sourceMode) || 'sys-only';
  const haveSys = !!(state.settings && state.settings.systemAudioDeviceId);
  // Only ask for mic permission (needed to get device labels) if mic is actually going to be used
  // OR the user hasn't yet picked a system device (so they need labels to choose BlackHole)
  if (mode !== 'sys-only' || !haveSys) {
    try { await navigator.mediaDevices.getUserMedia({ audio: true }); } catch {}
  }
  const devs = await navigator.mediaDevices.enumerateDevices();
  const inputs = devs.filter((d) => d.kind === 'audioinput');
  const mic = el('micDevice');
  const sys = el('sysDevice');
  mic.innerHTML = '';
  sys.innerHTML = '<option value="">— none —</option>';
  for (const d of inputs) {
    const label = d.label || `Device ${d.deviceId.slice(0, 6)}`;
    mic.appendChild(new Option(label, d.deviceId));
    sys.appendChild(new Option(label, d.deviceId));
    if (/blackhole|loopback|aggregate|soundflower/i.test(label) && !sys.value) sys.value = d.deviceId;
  }
  if (state.settings.micDeviceId) mic.value = state.settings.micDeviceId;
  if (state.settings.systemAudioDeviceId) sys.value = state.settings.systemAudioDeviceId;
}

async function start() {
  const p = state.settings.provider || 'groq';
  const hasKey = (p === 'groq' && state.settings.groqKey) || (p === 'openai' && state.settings.openaiKey) || p === 'ollama';
  if (!hasKey) {
    el('aiStatus').textContent = 'Set a key in ⚙ (Groq is free)';
    el('settings').classList.remove('hidden');
    return;
  }
  const mode = state.settings.sourceMode || 'sys-only';
  const micId = state.settings.micDeviceId || undefined;
  const sysId = state.settings.systemAudioDeviceId || undefined;
  try {
    if (mode !== 'sys-only') state.mic = await buildCapture(micId, 'mic');
    if (mode !== 'mic-only') state.sys = await buildCapture(sysId || '', 'sys');
  } catch (e) {
    if (/Could not open sys/.test(e.message)) {
      await window.api.setSettings({ systemAudioDeviceId: '' });
      state.settings.systemAudioDeviceId = '';
      el('aiStatus').textContent = 'System device not available. Re-pick in ⚙.';
      el('settings').classList.remove('hidden');
      await listDevices();
      return;
    }
    el('aiStatus').textContent = 'mic error: ' + e.message;
    return;
  }
  state.running = true;
  el('recDot').classList.add('live');
  el('btnStart').textContent = 'Stop';
  el('btnStart').classList.add('stop');
}

function stop() {
  for (const s of [state.mic, state.sys]) {
    if (!s) continue;
    try { s.stream.getTracks().forEach((t) => t.stop()); } catch {}
    try { s.node.disconnect(); } catch {}
    try { s.ctx.close(); } catch {}
  }
  state.mic = state.sys = null;
  state.running = false;
  el('recDot').classList.remove('live');
  el('btnStart').textContent = 'Start';
  el('btnStart').classList.remove('stop');
}

async function refreshLocalStatus() {
  const info = await window.api.localAvailable();
  el('localStatus').textContent = info ? `found: ${info.bin}` : 'not found in PATH';
}

function applyProviderUI(provider) {
  el('rowGroqKey').classList.toggle('hidden', provider !== 'groq');
  el('rowOpenaiKey').classList.toggle('hidden', provider !== 'openai');
  el('ollamaHint').classList.toggle('hidden', provider !== 'ollama');
}

async function loadSettings() {
  state.settings = await window.api.getSettings();
  el('callType').value = state.settings.callType || 'interview';
  el('provider').value = state.settings.provider || 'groq';
  el('groqKey').value = state.settings.groqKey || '';
  el('openaiKey').value = state.settings.openaiKey || '';
  el('preferLocal').checked = !!state.settings.preferLocal;
  el('autoSuggest').checked = state.settings.autoSuggest !== false;
  applyProviderUI(el('provider').value);
  el('extra').value = state.settings.extra || '';
  el('ctxCompany').value = state.settings.ctxCompany || '';
  el('ctxRole').value = state.settings.ctxRole || '';
  el('ctxCounterparty').value = state.settings.ctxCounterparty || '';
  el('ctxPurpose').value = state.settings.ctxPurpose || '';
  el('ctxYou').value = state.settings.ctxYou || '';
  el('ctxCompanyInfo').value = state.settings.ctxCompanyInfo || '';
  el('persuasionMode').value = state.settings.persuasionMode || 'normal';
  el('privateMode').checked = !!state.settings.privateMode;
  el('privateStatus').textContent = state.settings.privateMode ? '(ON)' : '(OFF — visible in screen share)';
}

async function saveSettings() {
  const patch = {
    provider: el('provider').value,
    groqKey: el('groqKey').value.trim(),
    openaiKey: el('openaiKey').value.trim(),
    preferLocal: el('preferLocal').checked,
    autoSuggest: el('autoSuggest').checked,
    extra: el('extra').value,
    micDeviceId: el('micDevice').value || '',
    systemAudioDeviceId: el('sysDevice').value || '',
    callType: el('callType').value,
    ctxCompany: el('ctxCompany').value,
    ctxRole: el('ctxRole').value,
    ctxCounterparty: el('ctxCounterparty').value,
    ctxPurpose: el('ctxPurpose').value,
    ctxYou: el('ctxYou').value,
    ctxCompanyInfo: el('ctxCompanyInfo').value,
    persuasionMode: el('persuasionMode').value,
    privateMode: el('privateMode').checked,
  };
  state.settings = await window.api.setSettings(patch);
  el('settings').classList.add('hidden');
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();
  await listDevices();
  await refreshLocalStatus();

  el('btnStart').addEventListener('click', () => (state.running ? stop() : start()));
  el('btnAsk').addEventListener('click', triggerSuggest);
  el('btnSettings').addEventListener('click', () => el('settings').classList.remove('hidden'));
  el('btnCloseSettings').addEventListener('click', () => el('settings').classList.add('hidden'));
  el('btnSaveSettings').addEventListener('click', saveSettings);
  el('btnMin').addEventListener('click', () => window.api.minimize());
  el('btnClose').addEventListener('click', () => window.api.close());
  el('privateMode').addEventListener('change', async () => {
    const want = el('privateMode').checked;
    const cur = state.settings.privateMode;
    if (want === cur) return;
    const on = await window.api.togglePrivate();
    state.settings.privateMode = on;
    el('privateMode').checked = on;
    el('privateStatus').textContent = on ? '(ON)' : '(OFF — visible in screen share)';
  });
  el('callType').addEventListener('change', () => window.api.setSettings({ callType: el('callType').value }));
  el('installBh').addEventListener('click', (e) => {
    e.preventDefault();
    window.api.openExternal('https://existential.audio/blackhole/');
  });
  el('getGroqKey').addEventListener('click', (e) => {
    e.preventDefault();
    window.api.openExternal('https://console.groq.com/keys');
  });
  el('provider').addEventListener('change', () => applyProviderUI(el('provider').value));
  el('btnSwap').addEventListener('click', async () => {
    const next = !state.settings.swapSpeakers;
    state.settings = await window.api.setSettings({ swapSpeakers: next });
    el('btnSwap').classList.toggle('off', next);
    el('btnSwap').title = next ? 'Speakers swapped (click to restore)' : 'Swap YOU / THEM if reversed';
  });
  if (state.settings.swapSpeakers) el('btnSwap').classList.add('off');
  el('sourceMode').value = state.settings.sourceMode || 'direct';
  el('sourceMode').addEventListener('change', async () => {
    state.settings = await window.api.setSettings({ sourceMode: el('sourceMode').value });
  });
});
