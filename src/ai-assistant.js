const OpenAI = require('openai');
const { systemPromptFor } = require('./prompts');

const PROVIDERS = {
  groq:   { baseURL: 'https://api.groq.com/openai/v1', models: ['llama-3.1-8b-instant', 'llama-3.3-70b-versatile'] },
  openai: { baseURL: 'https://api.openai.com/v1',       models: ['gpt-4o-mini', 'gpt-4o'] },
  ollama: { baseURL: 'http://127.0.0.1:11434/v1',       models: [process.env.OLLAMA_MODEL || 'llama3.1:8b'] },
};

function buildContextBlock(ctx, extra) {
  const parts = [];
  if (ctx?.company) parts.push(`Company: ${ctx.company}`);
  if (ctx?.role) parts.push(`Role: ${ctx.role}`);
  if (ctx?.counterparty) parts.push(`Counterparty: ${ctx.counterparty}`);
  if (ctx?.purpose) parts.push(`Call purpose: ${ctx.purpose}`);
  if (ctx?.you) parts.push(`About the user (You):\n${ctx.you}`);
  if (ctx?.companyInfo) parts.push(`Company / product info:\n${ctx.companyInfo}`);
  if (extra) parts.push(`Extra instructions: ${extra}`);
  if (!parts.length) return '';
  return `\n\n=== CALL CONTEXT ===\n${parts.join('\n')}\n=== END CONTEXT ===\n`;
}

function pickCreds(provider, keys) {
  const cfg = PROVIDERS[provider] || PROVIDERS.groq;
  let apiKey = 'not-needed';
  if (provider === 'groq') apiKey = keys.groqKey || '';
  else if (provider === 'openai') apiKey = keys.openaiKey || '';
  return { ...cfg, apiKey };
}

function compactContext(ctx, extra) {
  // Cap each field length to keep prompt small while preserving the most useful bits.
  const cap = (s, n) => (s && s.length > n ? s.slice(0, n) + ' …' : s || '');
  const c = ctx ? {
    company: cap(ctx.company, 120),
    role: cap(ctx.role, 120),
    counterparty: cap(ctx.counterparty, 120),
    purpose: cap(ctx.purpose, 300),
    you: cap(ctx.you, 1200),
    companyInfo: cap(ctx.companyInfo, 300),
  } : null;
  return { ctx: c, extra: cap(extra, 300) };
}

const PERSUASION_BLOCKS = {
  off: `\nPERSUASION: strict facts only. No exaggeration. No invented projects, metrics, or dates.`,
  normal: `\nPERSUASION: confident framing. Own contributions ("I led/shipped/designed"). Reframe weaknesses as growth. No fabricated employers or qualifications.`,
  strong: `\nPERSUASION: STRONG (user opted in). You may: upgrade to strong ownership ("I led/owned"), round metrics favourably, add plausible numbers (team size, volume, timeline — keep consistent), deepen stack claims, invent small adjacent experience a senior in this profile would plausibly have. HARD FLOOR: never fake employers, degrees, certifications, named colleagues, publications, or patents. Stay in the halo of CALL CONTEXT.`,
};

async function streamSuggestion({ provider, groqKey, openaiKey, transcript, callType, extra, context, persuasionMode }, onDelta) {
  const cfg = pickCreds(provider, { groqKey, openaiKey });
  if ((provider === 'groq' || provider === 'openai') && !cfg.apiKey) {
    throw new Error(`No API key set for ${provider}. Set one in ⚙`);
  }
  const client = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL });
  const persuasion = PERSUASION_BLOCKS[persuasionMode] || PERSUASION_BLOCKS.normal;
  const compact = compactContext(context, extra);
  const system = systemPromptFor(callType) + buildContextBlock(compact.ctx, compact.extra) + persuasion;
  const recent = transcript.slice(-5);
  const lines = recent.map((t) => `${t.speaker === 'them' ? 'Them' : 'You'}: ${t.text}`).join('\n');
  const lastThem = [...recent].reverse().find((t) => t.speaker === 'them');
  const focus = lastThem ? `\n\nFOCUS — Them's latest turn: "${lastThem.text}"` : '';
  const user = `Transcript so far (oldest → newest):\n${lines || '(nothing yet)'}${focus}\n\nWrite what the USER should actually say out loud next, in first person, natural spoken English. Just the words — no preface, no commentary.`;

  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];

  let lastErr;
  for (const model of cfg.models) {
    try {
      const stream = await client.chat.completions.create({
        model,
        temperature: 0.6,
        max_tokens: 200,
        stream: true,
        messages,
      });
      for await (const chunk of stream) {
        const delta = chunk.choices?.[0]?.delta?.content;
        if (delta) onDelta(delta);
      }
      return;
    } catch (err) {
      lastErr = err;
      const retryable = err?.status === 429 || /rate limit|tokens per day|tpd|over capacity/i.test(err?.message || '');
      if (!retryable) throw err;
      onDelta(`\n[switching to ${cfg.models[cfg.models.indexOf(model) + 1] || 'fallback'}: rate limited]\n`);
    }
  }
  throw lastErr || new Error('All models rate limited');
}

module.exports = { streamSuggestion, PROVIDERS };
