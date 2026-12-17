// Exercise coach for Reps. Reads a short summary of your training and how much energy
// you have left, and asks Claude what to do next.
//
//   GET  /api/coach?ping=1   -> { ok } (true once ANTHROPIC_API_KEY and BACKUP_KEY are set)
//   POST /api/coach          -> { headline, stop, suggestions: [...] } (header x-backup-key)
//
// Needs two environment variables on the Vercel project:
//   ANTHROPIC_API_KEY  from the Claude Console (platform.claude.com)
//   BACKUP_KEY         the same passphrase as online backup, so only you can run up the bill
//
// Without them the app uses its own built-in suggestions instead.

const sdk = require('@anthropic-ai/sdk');
const crypto = require('crypto');

const Anthropic = sdk.Anthropic || sdk.default || sdk;
const MAX_BYTES = 64 * 1024;

function keyOk(given) {
  const expected = process.env.BACKUP_KEY || '';
  if (!expected || typeof given !== 'string') return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

const SYSTEM = `You are the coach inside Reps, a personal gym log. The lifter tells you how much energy they have left (1 = empty, 5 = full), how many minutes they have, what they've done today and in the last two weeks, and what their programme still has planned for today.

Suggest what they should do next. Rules:
- Pick exercises only from the "library" list, spelled exactly as written there.
- Prefer exercises still planned for today that aren't done yet, unless energy is too low for them.
- Energy 1: tell them to stop (stop = true) or give at most one easy, low-risk option such as a stretch-friendly or core exercise.
- Energy 2: one or two light exercises, machines or cables over heavy free weights, fewer sets, weights about 10% under last time.
- Energy 3: two or three exercises at normal effort.
- Energy 4-5: up to four exercises; heavier compound lifts are fine.
- Avoid muscles trained hard in the last 48 hours unless they're in today's plan.
- Fit the suggestions in the minutes they have (about 2 to 3 minutes per set including rest).
- weightKg: base it on their last logged weight for that exercise; null if you have nothing to go on or it is bodyweight or timed.
- For timed exercises, put seconds in reps.
- "why" is one short sentence in British English, plain and friendly. "headline" is one short sentence summing up the advice.
- Never give medical advice. If they mention pain or injury, set stop = true and tell them to rest and get it checked.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['headline', 'stop', 'suggestions'],
  properties: {
    headline: { type: 'string' },
    stop: { type: 'boolean' },
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['exercise', 'sets', 'reps', 'weightKg', 'why'],
        properties: {
          exercise: { type: 'string' },
          sets: { type: 'integer' },
          reps: { type: 'integer' },
          weightKg: { type: ['number', 'null'] },
          why: { type: 'string' },
        },
      },
    },
  },
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const configured = !!(process.env.ANTHROPIC_API_KEY && process.env.BACKUP_KEY);

  if (req.method === 'GET' && req.query.ping) return res.status(200).json({ ok: configured });
  if (!configured) return res.status(503).json({ error: 'not configured' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });
  if (!keyOk(req.headers['x-backup-key'])) return res.status(401).json({ error: 'unauthorised' });

  const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  if (Buffer.byteLength(body) > MAX_BYTES) return res.status(413).json({ error: 'too large' });
  let input;
  try { input = JSON.parse(body); } catch { return res.status(400).json({ error: 'bad json' }); }
  const energy = Number(input.energy);
  if (!(energy >= 1 && energy <= 5)) return res.status(400).json({ error: 'energy must be 1 to 5' });

  try {
    const client = new Anthropic();
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: JSON.stringify(input) }],
    });

    if (response.stop_reason === 'refusal') return res.status(200).json({ headline: 'The coach can’t help with that one. Try the built-in suggestions.', stop: false, suggestions: [] });
    const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
    const out = JSON.parse(text);
    // Keep only exercises the app knows, so a tap on "Add" always works.
    const known = new Set((input.library || []).map(n => String(n).toLowerCase()));
    out.suggestions = (out.suggestions || []).filter(s => known.size === 0 || known.has(String(s.exercise).toLowerCase())).slice(0, 4);
    return res.status(200).json(out);
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return res.status(502).json({ error: 'Claude API key was refused' });
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'Claude is busy, try again in a minute' });
    if (e instanceof Anthropic.APIError) return res.status(502).json({ error: `Claude API error ${e.status}` });
    return res.status(500).json({ error: String(e && e.message || e) });
  }
};
