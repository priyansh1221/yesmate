const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const FormData = require('form-data');

const ENDPOINTS = {
  openai: { url: 'https://api.openai.com/v1/audio/transcriptions', model: 'gpt-4o-mini-transcribe' },
  groq:   { url: 'https://api.groq.com/openai/v1/audio/transcriptions', model: 'whisper-large-v3-turbo' },
};

function hasLocalWhisper() {
  const candidates = ['whisper-cli', 'whisper-cpp', 'whisper'];
  for (const bin of candidates) {
    const r = spawnSync('which', [bin], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return { bin, path: r.stdout.trim() };
  }
  return null;
}

async function transcribeHTTP(wavBuffer, { url, model, apiKey }) {
  if (!apiKey) throw new Error('API key not set for selected provider');
  const form = new FormData();
  form.append('file', wavBuffer, { filename: 'audio.wav', contentType: 'audio/wav' });
  form.append('model', model);
  form.append('response_format', 'text');

  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, ...form.getHeaders() },
    body: form.getBuffer(),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Transcription ${res.status}: ${txt.slice(0, 200)}`);
  }
  return (await res.text()).trim();
}

function transcribeLocal(wavBuffer, localInfo) {
  return new Promise((resolve, reject) => {
    const tmp = path.join(os.tmpdir(), `aicall-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`);
    fs.writeFileSync(tmp, wavBuffer);
    const modelPath = process.env.WHISPER_MODEL || '';
    const args = ['-f', tmp, '-nt', '-np', '-otxt'];
    if (modelPath) args.unshift('-m', modelPath);
    const proc = spawn(localInfo.bin, args);
    let out = '';
    let err = '';
    proc.stdout.on('data', (d) => (out += d.toString()));
    proc.stderr.on('data', (d) => (err += d.toString()));
    proc.on('close', (code) => {
      try { fs.unlinkSync(tmp); } catch {}
      const txtFile = tmp + '.txt';
      let text = out.trim();
      if (fs.existsSync(txtFile)) {
        try { text = fs.readFileSync(txtFile, 'utf8').trim(); } catch {}
        try { fs.unlinkSync(txtFile); } catch {}
      }
      if (code !== 0 && !text) return reject(new Error(`whisper exit ${code}: ${err.slice(0, 200)}`));
      resolve(text);
    });
    proc.on('error', (e) => reject(e));
  });
}

async function transcribeBuffer(wavBuffer, { provider, groqKey, openaiKey, preferLocal }) {
  if (preferLocal) {
    const local = hasLocalWhisper();
    if (local) {
      try { return await transcribeLocal(wavBuffer, local); } catch (e) {
        if (provider === 'ollama') throw e;
      }
    }
    if (provider === 'ollama') {
      const local = hasLocalWhisper();
      if (!local) throw new Error('Ollama mode requires local whisper-cli. Run: brew install whisper-cpp');
      return transcribeLocal(wavBuffer, local);
    }
  }
  if (provider === 'ollama') {
    const local = hasLocalWhisper();
    if (!local) throw new Error('Ollama mode requires local whisper-cli. Run: brew install whisper-cpp');
    return transcribeLocal(wavBuffer, local);
  }
  const p = provider === 'openai' ? 'openai' : 'groq';
  const ep = ENDPOINTS[p];
  const key = p === 'openai' ? openaiKey : groqKey;
  return transcribeHTTP(wavBuffer, { url: ep.url, model: ep.model, apiKey: key });
}

module.exports = { transcribeBuffer, hasLocalWhisper };
