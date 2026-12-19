// Vitals: the chat coach inside Reps. Reads a short summary of the person's training
// (sent by the app with each message) and replies, optionally with changes the person
// can apply with one tap. Nothing is changed on the server: the app applies actions.
//
//   GET  /api/vitals?ping=1    -> { ok } (true once ANTHROPIC_API_KEY and VITALS_PASSCODE are set)
//   GET  /api/vitals?check=1   -> 200 { ok: true } if header x-vitals-pass is right, else 401
//   POST /api/vitals           -> { reply, actions: [...] } (header x-vitals-pass)
//
// Environment variables on the Vercel project:
//   ANTHROPIC_API_KEY  from the Claude Console (platform.claude.com)
//   VITALS_PASSCODE    a passcode you share with the people you let use Vitals, so
//                      strangers with the link can't run up your Claude bill
//
// Without them the app answers with its own built-in tips instead.

const sdk = require('@anthropic-ai/sdk');
const crypto = require('crypto');

const Anthropic = sdk.Anthropic || sdk.default || sdk;
const MAX_BYTES = 96 * 1024;
const MAX_TURNS = 14;
const MAX_MSG = 1500;

function passOk(given) {
  const expected = process.env.VITALS_PASSCODE || '';
  if (!expected || typeof given !== 'string' || !given) return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

const SYSTEM = `You are Vitals, the friendly coach inside Reps, a personal gym log. You chat with one person about their training. With every message the app sends "context": their name, today's date, their programme and this week's sessions, their recent workouts with weights, their best lifts, bodyweight and goal, treadmill runs, how many sets each muscle got this week, the workout in progress (if any), and "library", the exercise names the app knows.
"history" goes back up to two years: workouts per month, the best weight each month for their main lifts, their longest run and bodyweight each month. "lookup" (when present) holds the exact workouts their message asks about, set by set, found by the dates and exercises they mentioned. Use these to answer questions about older training ("what did I do in June?", "how has my squat changed?"). Every workout in "recent" and "lookup" has an "id".

How to reply:
- Write in British English, warm and plain, like a good personal trainer texting. Keep it short: 2 to 6 sentences, or a short list when listing exercises. No emoji, no markdown headings, no tables.
- Use their real numbers from the context when it helps ("you did 40 kg for 3 sets of 8 on Monday").
- If something isn't in the context, say so rather than guessing.

Changes ("actions"):
- Offer an action only when it would clearly help or they asked for a change. Most replies have no actions. At most 4.
- Every exercise name in an action must be copied exactly from "library".
- add_exercise: add one exercise to today's workout (it starts a workout if none is open). Fill exercise, sets, reps (seconds for timed moves), weightKg (null if bodyweight, timed or unknown).
- swap_in_plan: replace "from" with "to" in the planned session "session" for the rest of the programme. "session" and "from" must match the programme in the context exactly. Never swap to an exercise that session already has.
- start_session: start the planned session named "session" (must be one of this week's session names).
- open_workout: open one past workout so they can see every set. "sessionId" must be an id from "recent" or "lookup". Offer it when you talk about a specific past workout.
- new_plan: write a whole new programme when they ask for one. Fill planName, weeks (1 to 12) and days: each day has a short name (like "Push Day") and 4 to 7 exercises with sets, reps and weightKg (base weights on their history; null if unknown). The same days repeat every week.
- label is the button text, under 40 characters, e.g. "Add Face Pull 3 x 15".
- Set fields an action doesn't use to null.

Safety:
- You are not a doctor or physio. If they mention pain, injury, dizziness, chest pain or illness, tell them to stop, rest and get it checked by a professional. Don't diagnose and don't offer exercises that load the sore area.
- No supplements, drugs or extreme diets. For nutrition give general, sensible guidance only.
- If they ask about something unrelated to training, health habits or the app, answer briefly and steer back.`;

const NUM_OR_NULL = { type: ['number', 'null'] };
const INT_OR_NULL = { type: ['integer', 'null'] };
const STR_OR_NULL = { type: ['string', 'null'] };

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['reply', 'actions'],
  properties: {
    reply: { type: 'string' },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'label', 'exercise', 'sets', 'reps', 'weightKg', 'session', 'from', 'to', 'sessionId', 'planName', 'weeks', 'days'],
        properties: {
          kind: { type: 'string', enum: ['add_exercise', 'swap_in_plan', 'start_session', 'open_workout', 'new_plan'] },
          label: { type: 'string' },
          exercise: STR_OR_NULL,
          sets: INT_OR_NULL,
          reps: INT_OR_NULL,
          weightKg: NUM_OR_NULL,
          session: STR_OR_NULL,
          from: STR_OR_NULL,
          to: STR_OR_NULL,
          sessionId: STR_OR_NULL,
          planName: STR_OR_NULL,
          weeks: INT_OR_NULL,
          days: {
            anyOf: [
              { type: 'null' },
              {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['day', 'exercises'],
                  properties: {
                    day: { type: 'string' },
                    exercises: {
                      type: 'array',
                      items: {
                        type: 'object',
                        additionalProperties: false,
                        required: ['exercise', 'sets', 'reps', 'weightKg'],
                        properties: { exercise: { type: 'string' }, sets: { type: 'integer' }, reps: { type: 'integer' }, weightKg: NUM_OR_NULL },
                      },
                    },
                  },
                },
              },
            ],
          },
        },
      },
    },
  },
};

// Keep the conversation well-formed: alternating turns, plain text, newest last.
function cleanHistory(history) {
  const out = [];
  (Array.isArray(history) ? history : []).slice(-MAX_TURNS).forEach(m => {
    const role = m && m.role === 'assistant' ? 'assistant' : 'user';
    const text = String((m && m.text) || '').slice(0, MAX_MSG).trim();
    if (!text) return;
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += '\n\n' + text;
    else out.push({ role, content: text });
  });
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

// Drop anything the app couldn't apply, so every button works.
function cleanActions(actions, ctx) {
  const lib = new Map((ctx.library || []).map(n => [String(n).toLowerCase(), String(n)]));
  const known = n => (n && (lib.size === 0 ? String(n) : lib.get(String(n).toLowerCase()))) || null;
  const sessionNames = new Map(Object.keys((ctx.programme && ctx.programme.thisWeek) || {}).map(n => [n.toLowerCase(), n]));
  const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const kg = v => (v === null || v === undefined || !Number.isFinite(Number(v)) || Number(v) <= 0 ? null : Math.round(Number(v) * 4) / 4);
  const ids = new Set([...(ctx.recent || []), ...((ctx.lookup && ctx.lookup.workouts) || [])].map(w => String(w && w.id)));
  const out = [];
  (actions || []).slice(0, 4).forEach(a => {
    const label = String(a.label || '').slice(0, 60);
    if (a.kind === 'add_exercise') {
      const exercise = known(a.exercise); if (!exercise) return;
      out.push({ kind: a.kind, label, exercise, sets: int(a.sets, 1, 8, 3), reps: int(a.reps, 1, 600, 10), weightKg: kg(a.weightKg) });
    } else if (a.kind === 'swap_in_plan') {
      const session = sessionNames.get(String(a.session || '').toLowerCase()); const to = known(a.to);
      if (!session || !to || !a.from) return;
      out.push({ kind: a.kind, label, session, from: String(a.from), to });
    } else if (a.kind === 'start_session') {
      const session = sessionNames.get(String(a.session || '').toLowerCase()); if (!session) return;
      out.push({ kind: a.kind, label, session });
    } else if (a.kind === 'open_workout') {
      if (!a.sessionId || !ids.has(String(a.sessionId))) return;
      out.push({ kind: a.kind, label, sessionId: String(a.sessionId) });
    } else if (a.kind === 'new_plan') {
      const days = (a.days || []).slice(0, 7).map(d => ({
        day: String(d.day || '').replace(/[,"\n\r]/g, ' ').trim().slice(0, 40),
        exercises: (d.exercises || []).map(e => ({ exercise: known(e.exercise), sets: int(e.sets, 1, 8, 3), reps: int(e.reps, 1, 600, 10), weightKg: kg(e.weightKg) })).filter(e => e.exercise).slice(0, 10),
      })).filter(d => d.day && d.exercises.length);
      if (!days.length) return;
      out.push({ kind: a.kind, label, planName: String(a.planName || 'Vitals plan').replace(/[\n\r]/g, ' ').slice(0, 40), weeks: int(a.weeks, 1, 12, 6), days });
    }
  });
  return out;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const configured = !!(process.env.ANTHROPIC_API_KEY && process.env.VITALS_PASSCODE);

  if (req.method === 'GET' && req.query.ping) return res.status(200).json({ ok: configured });
  if (!configured) return res.status(503).json({ error: 'not configured' });
  if (req.method === 'GET' && req.query.check) return passOk(req.headers['x-vitals-pass']) ? res.status(200).json({ ok: true }) : res.status(401).json({ error: 'wrong passcode' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });
  if (!passOk(req.headers['x-vitals-pass'])) return res.status(401).json({ error: 'wrong passcode' });

  const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  if (Buffer.byteLength(body) > MAX_BYTES) return res.status(413).json({ error: 'too large' });
  let input;
  try { input = JSON.parse(body); } catch { return res.status(400).json({ error: 'bad json' }); }
  const messages = cleanHistory(input.history);
  if (!messages.length || messages[messages.length - 1].role !== 'user') return res.status(400).json({ error: 'no message' });
  const ctx = input.context && typeof input.context === 'object' ? input.context : {};
  // The training summary rides along with the newest message, so the coach always sees today's numbers.
  messages[messages.length - 1].content = `context: ${JSON.stringify(ctx)}\n\nmessage: ${messages[messages.length - 1].content}`;

  try {
    const client = new Anthropic();
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages,
    });

    if (response.stop_reason === 'refusal') return res.status(200).json({ reply: 'I can’t help with that one. Ask me about your training instead.', actions: [] });
    if (response.stop_reason === 'max_tokens') return res.status(200).json({ reply: 'That answer got too long for me. Could you ask for a smaller piece of it?', actions: [] });
    const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
    const out = JSON.parse(text);
    return res.status(200).json({ reply: String(out.reply || '').slice(0, 4000), actions: cleanActions(out.actions, ctx) });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return res.status(502).json({ error: 'Claude API key was refused' });
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'Vitals is busy, try again in a minute' });
    if (e instanceof Anthropic.APIError) return res.status(502).json({ error: `Claude API error ${e.status}` });
    return res.status(500).json({ error: String(e && e.message || e) });
  }
};
