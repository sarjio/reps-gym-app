// Test for the Gemini side of api/vitals.js, against a stand-in for Google. Nothing leaves this machine.
//   node scripts/test_vitals_api.mjs
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
console.error = () => {};
const say = console.log; console.log = (...a) => { if (a[0] !== 'gemini') say(...a); };
const handler = createRequire(import.meta.url)(path.join(ROOT, 'api/vitals.js'));
let n = 0, bad = 0;
const ok = (name, v) => { n++; if (!v) { bad++; console.log('FAIL', name); } };
async function call(method, { pass = 'pw', body, query = {} } = {}) {
  let status = 200, json = null;
  const res = { setHeader() {}, status(c) { status = c; return this; }, json(j) { json = j; return this; } };
  await handler({ method, headers: { 'x-vitals-pass': pass }, body, query }, res);
  return { status, json };
}
let sent = [], answers = [];
globalThis.fetch = async (url, o) => { sent.push({ url: String(url), headers: o.headers, body: JSON.parse(o.body) }); const [status, j] = answers.length > 1 ? answers.shift() : answers[0]; return new Response(JSON.stringify(j), { status }); };
const good = (out, more = {}) => [200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'hmm', thought: true }, { text: JSON.stringify(out) }] }, ...more }] }];
const context = { name: 'Zed', bodyweight: { latestKg: 81.3 }, goal: { targetKg: 77.7 }, history: { bodyweightKgByMonth: { '2026-12': 81.3 }, totalWorkouts: 5 }, library: ['Face Pull'], programme: { name: 'Split' }, longestRun: { km: 9 }, recent: [1, 2, 3, 4, 5].map(i => ({ id: `w${i}` })), bests: [{ exercise: 'Barbell Bench Press', kg: 61 }, { exercise: 'Back Squat', kg: 92 }] };
const ask = (q = 'What next?', old = 1) => call('POST', { body: { history: [...Array.from({ length: old }, (_, i) => [{ role: 'user', text: `old${i}` }, { role: 'assistant', text: 'b' }]).flat(), { role: 'user', text: q }], context } });

delete process.env.ANTHROPIC_API_KEY; delete process.env.GEMINI_API_KEY; process.env.VITALS_PASSCODE = 'pw';
ok('off without a key', (await call('GET', { query: { ping: '1' } })).json.ok === false);
ok('says what is missing', (await call('GET', { query: { ping: '1' } })).json.needs.join() === 'GEMINI_API_KEY');
process.env.GEMINI_API_KEY = 'test-key';
let r = await call('GET', { query: { ping: '1' } });
ok('on, by google', r.json.ok === true && r.json.by === 'google');
ok('wrong passcode', (await call('GET', { pass: 'no', query: { check: '1' } })).status === 401);
ok('no passcode, no call', (await call('POST', { pass: '', body: {} })).status === 401 && sent.length === 0);

answers = [good({ reply: 'Do face pulls.', actions: [{ kind: 'add_exercise', label: 'Add', exercise: 'face pull', sets: 3, reps: 15, weightKg: null }, { kind: 'add_exercise', label: 'x', exercise: 'Made Up', sets: 3, reps: 1 }] })];
r = await ask();
ok('reply without thoughts', r.status === 200 && r.json.reply === 'Do face pulls.');
ok('only known exercises', r.json.actions.length === 1 && r.json.actions[0].exercise === 'Face Pull');
const all = JSON.stringify(sent[0].body);
ok('no name or bodyweight sent', !/Zed|81\.3|77\.7/.test(all));
const first = sent[0];
const got = async (q, old) => { sent = []; await ask(q, old); return JSON.stringify(sent[0].body.contents); };
let g = await got('What should I train today?', 6);
ok('everyday question: plan and last 3 workouts only', /Split/.test(g) && /w3/.test(g) && !/w4|Squat|longestRun|totalWorkouts/.test(g));
ok('only the last few messages', !/old3/.test(g) && /old4/.test(g) && sent[0].body.contents[0].role === 'user');
g = await got('How am I progressing?'); ok('progress question: older training too, no weight', /w5/.test(g) && /Squat/.test(g) && /totalWorkouts/.test(g) && !/81\.3|77\.7|Zed/.test(g));
g = await got('Swap my bench press'); ok('only the lift they name', /Bench/.test(g) && !/Squat/.test(g));
await ask(); 
ok('roles', first.body.contents.map(c => c.role).join() === 'user,model,user');
ok('key in the header only', first.headers['x-goog-api-key'] === 'test-key' && !first.url.includes('test-key') && !all.includes('test-key'));

sent = []; answers = [[429, { error: { code: 429 } }], [404, { error: { code: 404 } }], good({ reply: 'Third.', actions: [] })];
r = await ask(); ok('next model when one is used up', r.json.reply === 'Third.' && new Set(sent.map(s => s.url)).size === 3);
sent = []; answers = [good({ reply: 'Quick.', actions: [] })]; r = await ask(); ok('goes straight to the one that worked', r.json.reply === 'Quick.' && sent.length === 1 && !/3\.5-flash-lite/.test(sent[0].url));
answers = [[429, { error: { code: 429 } }]]; r = await ask(); ok('all used up', r.status === 429 && /limit/.test(r.json.error));
sent = []; answers = [[400, { error: { code: 400, message: 'API key not valid. Please pass a valid API key.' } }]]; r = await ask(); ok('bad key, one call', r.status === 502 && /refused/.test(r.json.error) && sent.length === 1);
sent = []; answers = [[400, { error: { code: 400, message: 'schema too complex' } }], good({ reply: 'Plain.', actions: [] })]; r = await ask();
ok('plainer request when turned down', r.json.reply === 'Plain.' && sent.length === 2 && sent[0].url === sent[1].url && !sent[1].body.generationConfig.responseFormat);
ok('still no personal details', !/Zed|81\.3|77\.7/.test(JSON.stringify(sent[1].body)));
answers = [[403, { error: { code: 403, message: 'Not enabled in project 123456789 see https://x.y/z' } }]]; r = await ask(); ok('says why, no project number', r.status === 502 && /403 Not enabled/.test(r.json.error) && !/123456789|https/.test(r.json.error));
answers = [[200, { promptFeedback: { blockReason: 'SAFETY' } }]]; r = await ask(); ok('blocked question', r.status === 200 && /can’t help/.test(r.json.reply));
answers = [[200, { candidates: [{ finishReason: 'MAX_TOKENS' }] }]]; r = await ask(); ok('too long', /too long/.test(r.json.reply));
// Coach words
const coach = (kind, facts, pass = 'pw') => { sent = []; return call('POST', { pass, body: { coach: kind, facts, context, history: [{ role: 'user', text: 'secret chat' }] } }); };
const facts = { session: 'Leg Day', name: 'Zed', bodyweightKg: 81.3, lift: { exercise: 'Back Squat', lastTime: '80 kg × 8', aimToday: '80 kg × 9', why: 'one more rep than last time', note: 'Zed' } };
answers = [good({ reply: '“Leg day. 80 kg for 8 last time, so go for 9.” 💪' })]; r = await coach('before', facts);
ok('coach: words back, tidied', r.status === 200 && /^“?Leg day\. 80 kg for 8 last time, so go for 9\.”?$/.test(r.json.reply));
ok('coach: only the listed facts go', /Back Squat/.test(JSON.stringify(sent[0].body)) && !/Zed|81\.3|secret chat|Split/.test(JSON.stringify(sent[0].body)));
answers = [good({ reply: 'Go for 100 kg today.' })]; r = await coach('before', facts); ok('coach: a made-up number is turned down', r.status === 502 && !r.json.reply);
answers = [good({ reply: 'word '.repeat(80) })]; ok('coach: too long is turned down', (await coach('before', facts)).status === 502);
ok('coach: needs the passcode', (await coach('before', facts, 'no')).status === 401 && sent.length === 0);
ok('coach: unknown kind or no facts', (await coach('toString', facts)).status === 400 && (await coach('week', {})).status === 400 && sent.length === 0);
answers = [[429, { error: { code: 429 } }]]; ok('coach: gives up after two', (await coach('after', { session: 'Leg Day', sets: 12 })).status === 429 && sent.length === 2);
process.env.ANTHROPIC_API_KEY = 'x'; ok('claude first with both', (await call('GET', { query: { ping: '1' } })).json.by === 'claude');
console.log(`vitals api: ${n} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
