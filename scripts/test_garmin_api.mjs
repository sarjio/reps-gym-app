// Test for api/garmin.js against a stand-in for Garmin. Nothing leaves this machine, and every number is made up.
//   node scripts/test_garmin_api.mjs
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const logs = []; console.error = (...a) => logs.push(a.join(' '));
const handler = createRequire(import.meta.url)(path.join(ROOT, 'api/garmin.js'));
let n = 0, bad = 0;
const ok = (name, v) => { n++; if (!v) { bad++; console.log('FAIL', name); } };
async function call(query, pass = 'long-enough', method = 'GET') {
  let status = 200, json = null;
  const res = { setHeader() {}, status(c) { status = c; return this; }, json(j) { json = j; return this; } };
  await handler({ method, headers: { 'x-garmin-pass': pass }, query }, res);
  return { status, json };
}
const jwt = `x.${Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 86400 })).toString('base64url')}.y`;
const DATA = {
  sleep: [{ calendarDate: '2026-12-30', sleepTimeSeconds: 27000, napTimeSeconds: 3600, deepSleepSeconds: 5400, lightSleepSeconds: 15000, remSleepSeconds: 6600, awakeSleepSeconds: 900, sleepScores: { overall: { value: 81 } } }, { calendarDate: '2026-12-31', sleepTimeSeconds: 0 }, { calendarDate: '2026-11-01', sleepTimeSeconds: 27000 }],
  hrv: { hrvSummaries: [{ calendarDate: '2026-12-30', lastNightAvg: 52, weeklyAvg: 50 }, { calendarDate: '2026-12-31', lastNightAvg: null }] },
  daily: { data: [{ calendarDate: '2026-12-30', userProfilePk: 987654, heartRate: { restingValue: 51 }, movement: { steps: { value: 8123 } } }, { calendarDate: '2026-12-31', heartRate: {}, movement: { steps: { value: 0 } } }] },
  workouts: [{ activityId: 77, activityName: 'Secret Street Run', startTimeLocal: '2026-12-30 07:10:00', activityType: { typeKey: 'running' }, duration: 1800.4, distance: 5012, averageHR: 151.0, maxHR: 176 }, { activityId: 78, startTimeLocal: '2026-12-30 18:00:00', activityType: { typeKey: 'strength_training' }, duration: 3000, distance: 0 }, { activityId: 79, startTimeLocal: 'rubbish', duration: 3000 }],
};
const which = u => (u.includes('/token') ? 'token' : u.includes('sleep-service') ? 'sleep' : u.includes('hrv-service') ? 'hrv' : u.includes('dailysummaries') ? 'daily' : 'workouts');
let sent = [], status = {};
globalThis.fetch = async (url, o = {}) => {
  const k = which(String(url)), code = typeof status[k] === 'function' ? status[k]() : status[k] || 200;
  sent.push({ k, url: String(url), method: o.method || 'GET', auth: o.headers.authorization });
  return new Response(code === 204 ? null : code >= 400 ? '{}' : k === 'token' ? jwt : JSON.stringify(DATA[k]), { status: code });
};
const week = { from: '2026-12-26', to: '2027-01-01' };

['GARMIN_PERSONAL_API_KEY', 'GARMIN_PASSCODE', 'VITALS_PASSCODE'].forEach(k => delete process.env[k]);
ok('off, and says what is missing', (await call({ ping: '1' })).json.needs.join() === 'GARMIN_PERSONAL_API_KEY,GARMIN_PASSCODE');
process.env.GARMIN_PERSONAL_API_KEY = ' secret-key \n'; process.env.GARMIN_PASSCODE = 'short';
ok('a short passcode is not accepted', (await call({ ping: '1' })).json.needs.join() === 'GARMIN_PASSCODE' && (await call(week, 'short')).status === 503);
process.env.GARMIN_PASSCODE = process.env.VITALS_PASSCODE = 'long-enough';
ok('nor the Vitals one', (await call({ ping: '1' })).json.ok === false);
ok('says why', (await call({ ping: '1' })).json.passcode === 'same as Vitals');
process.env.GARMIN_PASSCODE = 'short'; ok('says too short', (await call({ ping: '1' })).json.passcode === 'too short');
delete process.env.GARMIN_PASSCODE; ok('says missing', (await call({ ping: '1' })).json.passcode === 'missing');
process.env.GARMIN_PASSCODE = 'long-enough'; process.env.VITALS_PASSCODE = 'other';
ok('on', (await call({ ping: '1' })).json.ok === true);
ok('wrong passcode, nothing asked', (await call(week, 'nope')).status === 401 && sent.length === 0);
ok('no passcode', (await call(week, '')).status === 401 && sent.length === 0);
ok('right passcode', (await call({ check: '1' })).json.ok === true && sent.length === 0);
ok('bad dates', (await Promise.all([{}, { from: '2026-12-01', to: '2026-12-29' }, { from: '2026-13-01', to: '2026-13-02' }, { from: '2026-12-02', to: '2026-12-01' }, { from: '../x', to: '2026-12-01' }].map(q => call(q)))).every(r => r.status === 400) && sent.length === 0);
ok('only reads', (await call(week, 'long-enough', 'POST')).status === 405);

let r = await call(week); const d = r.json.days[0];
ok('one day, others have nothing', r.status === 200 && r.json.days.length === 1 && d.date === '2026-12-30' && r.json.missing.length === 0);
ok('numbers, nap left out', JSON.stringify(d) === JSON.stringify({ date: '2026-12-30', sleep: 450, deep: 90, light: 250, rem: 110, awake: 15, score: 81, hrv: 52, rhr: 51, steps: 8123 }));
ok('workouts', JSON.stringify(r.json.workouts) === JSON.stringify([{ id: '77', type: 'running', start: '2026-12-30T07:10:00', mins: 30, km: 5.01, hr: 151, max: 176 }, { id: '78', type: 'strength_training', start: '2026-12-30T18:00:00', mins: 50 }]));
ok('no names or ids it does not need', !/Secret|987654/.test(JSON.stringify(r.json)));
ok('signs in the official way', sent[0].method === 'POST' && sent[0].auth === 'ApiKey secret-key' && sent.slice(1).every(s => s.method === 'GET' && s.auth === `Bearer ${jwt}`) && sent.every(s => s.url.startsWith('https://personal.connectapi.garmin.com/') && !s.url.includes('secret-key')));
sent = []; await call(week); ok('access kept for the next time', sent.length === 4 && sent.every(s => s.k !== 'token'));
sent = []; status = { hrv: 500 }; r = await call(week); ok('one part missing: the rest still comes', r.status === 200 && r.json.missing.join() === 'hrv' && r.json.days[0].sleep === 450 && !('hrv' in r.json.days[0]));
status = { hrv: 204 }; r = await call(week); ok('no HRV from this watch', r.status === 200 && !r.json.missing.length && !('hrv' in r.json.days[0]));
sent = []; let first = 4; status = Object.fromEntries(['sleep', 'hrv', 'daily', 'workouts'].map(k => [k, () => (first-- > 0 ? 401 : 200)])); r = await call(week); ok('access ended early: renewed once', r.status === 200 && sent.filter(s => s.k === 'token').length === 1);
sent = []; status = { sleep: 401, hrv: 401, daily: 401, workouts: 401 }; r = await call(week); ok('still refused: stops', r.status === 502 && r.json.error === 'key refused' && sent.length === 9);
status = { sleep: 429, hrv: 429, daily: 429, workouts: 429 }; ok('busy', (await call(week)).status === 429);
process.env.GARMIN_PERSONAL_API_KEY = 'new-key'; status = { token: 403 }; r = await call(week); ok('key refused', r.status === 502 && r.json.error === 'key refused');
status = { token: 503 }; ok('Garmin down is not a bad key', (await call(week)).json.error === 'Garmin is not answering');
ok('no key or values in the logs', !/key-|secret|long-enough|450|8123/.test(logs.join(' ')));
console.log(`garmin api: ${n} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
