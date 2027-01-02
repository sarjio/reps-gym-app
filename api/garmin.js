// Garmin: reads one person's own watch data with Garmin's official Personal API and hands it to
// their phone. Nothing is kept here: the phone saves it. Personal use only, as Garmin's terms ask.
//
//   GET /api/garmin?ping=1            -> { ok } (true once both settings are right), else { ok: false, needs: [names], passcode: why }
//   GET /api/garmin?check=1           -> 200 { ok: true } if header x-garmin-pass is right, else 401
//   GET /api/garmin?from=D&to=D       -> { days: [...], workouts: [...], missing: [names] } for up to 28 days (header x-garmin-pass)
//
// Environment variables on the Vercel project:
//   GARMIN_PERSONAL_API_KEY  from connect.garmin.com/app/settings/personalApiToken. Lasts up to a year.
//   GARMIN_PASSCODE          a passcode only the owner of the watch knows: 8 characters or more, and not the Vitals one,
//                            because that one is shared with friends.

const crypto = require('crypto');

const BASE = 'https://personal.connectapi.garmin.com';
const MAX_DAYS = 28, TIMEOUT = 12000, DAY = 86400000;
const hash = s => crypto.createHash('sha256').update(s).digest();
const env = n => (process.env[n] || '').trim();
const fail = (status, message) => Object.assign(new Error(message), { status });

function needs() {
  const out = [], pass = env('GARMIN_PASSCODE');
  if (!env('GARMIN_PERSONAL_API_KEY')) out.push('GARMIN_PERSONAL_API_KEY');
  if (pass.length < 8 || pass === env('VITALS_PASSCODE')) out.push('GARMIN_PASSCODE');
  return out;
}
// Why the passcode isn't accepted, for whoever is setting it up. Never the passcode, and only while nothing can be read with it.
const passWhy = () => { const pass = env('GARMIN_PASSCODE'); return !pass ? 'missing' : pass.length < 8 ? 'too short' : 'same as Vitals'; };
const passOk = given => typeof given === 'string' && !!given && crypto.timingSafeEqual(hash(given), hash(env('GARMIN_PASSCODE')));

// Garmin swaps the key for an access token that lasts 24 hours. Kept in memory while this function stays warm, and only for the same key.
let token = null;
async function getToken(fresh) {
  const key = env('GARMIN_PERSONAL_API_KEY'), id = hash(key).toString('hex');
  if (!fresh && token && token.id === id && token.until > Date.now()) return token.value;
  const r = await fetch(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, { method: 'POST', headers: { accept: '*/*', authorization: `ApiKey ${key}` }, signal: AbortSignal.timeout(TIMEOUT) });
  if (r.status === 429) throw fail(429, 'Garmin is busy');
  if (r.status >= 500) throw fail(502, 'Garmin is not answering');
  if (!r.ok) throw fail(502, 'key refused');
  const value = (await r.text()).trim().replace(/^"|"$/g, '');
  if (!value) throw fail(502, 'Garmin sent no access');
  let exp = 0;
  try { exp = JSON.parse(Buffer.from(value.split('.')[1], 'base64url').toString()).exp * 1000; } catch {}
  token = { id, value, until: (exp > 0 ? exp : Date.now() + 2 * 3600000) - 3600000 };
  return value;
}
async function read(path, access) {
  const r = await fetch(BASE + path, { headers: { accept: 'application/json', authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(TIMEOUT) });
  if (r.status === 204 || r.status === 404) return null;   // nothing there, as with a watch that has no HRV
  if (!r.ok) throw fail(r.status, `Garmin answered ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
const list = v => (Array.isArray(v) ? v : []);
const isDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const mins = s => { const v = num(s, 0, 100000); return v === undefined ? undefined : Math.round(v / 60); };

// Only what Reps shows, in its own short names. What Garmin doesn't have stays out: never a zero in its place.
function shape(got, from, to) {
  const days = new Map(), inside = d => isDay(d) && d >= from && d <= to;
  const put = (date, o) => {
    if (!inside(date)) return;
    const clean = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
    if (Object.keys(clean).length) days.set(date, { date, ...days.get(date), ...clean });
  };
  list(got.sleep).forEach(s => {
    const all = num(s && s.sleepTimeSeconds, 1, 100000); if (!all) return;   // naps are a separate number and don't count
    put(s.calendarDate, { sleep: mins(all), deep: mins(s.deepSleepSeconds), light: mins(s.lightSleepSeconds), rem: mins(s.remSleepSeconds), awake: mins(s.awakeSleepSeconds), score: num(s.sleepScores && s.sleepScores.overall && s.sleepScores.overall.value, 1, 100) });
  });
  list(got.hrv && got.hrv.hrvSummaries).forEach(h => h && put(h.calendarDate, { hrv: num(h.lastNightAvg, 1, 400) }));
  list(got.daily && got.daily.data).forEach(d => d && put(d.calendarDate, { rhr: num(d.heartRate && d.heartRate.restingValue, 20, 200), steps: num(d.movement && d.movement.steps && d.movement.steps.value, 1, 300000) }));
  const workouts = list(got.workouts).map(a => {
    const start = String((a && a.startTimeLocal) || '').slice(0, 19).replace(' ', 'T'), secs = num(a && a.duration, 60, 400000);
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(start) || !inside(start.slice(0, 10)) || !secs || !a.activityId) return null;
    const m = num(a.distance, 1, 2000000), o = { id: String(a.activityId), type: String((a.activityType && a.activityType.typeKey) || 'other').slice(0, 40), start, mins: Math.round(secs / 60), km: m && Math.round(m / 10) / 100, hr: num(a.averageHR, 30, 240), max: num(a.maxHR, 30, 250) };
    Object.keys(o).forEach(k => (o[k] === undefined || o[k] === 0) && delete o[k]);
    return o;
  }).filter(Boolean);
  return { days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)), workouts };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const missing = needs();
  if (req.method !== 'GET') return res.status(405).json({ error: 'method not allowed' });
  if (req.query.ping) return res.status(200).json(missing.length ? { ok: false, needs: missing, ...(missing.includes('GARMIN_PASSCODE') && { passcode: passWhy() }) } : { ok: true });
  if (missing.length) return res.status(503).json({ error: 'not configured' });
  if (!passOk(req.headers['x-garmin-pass'])) {
    await new Promise(r => setTimeout(r, 600));   // slows down guessing
    return res.status(401).json({ error: 'wrong passcode' });
  }
  if (req.query.check) return res.status(200).json({ ok: true });
  const { from, to } = req.query;
  if (!isDay(from) || !isDay(to) || from > to || (Date.parse(to) - Date.parse(from)) / DAY >= MAX_DAYS) return res.status(400).json({ error: 'bad dates' });

  const q = `startDate=${from}&endDate=${to}`;
  const paths = {
    sleep: `/sleep-service/sleep/dailySleepSummariesByDate?${q}`,
    hrv: `/hrv-service/hrv/daily/${from}/${to}`,
    daily: `/usersummary-service/v2/dailysummaries?${q}`,
    workouts: `/activitylist-service/activities/search/activities?start=0&limit=200&${q}`,
  };
  const names = Object.keys(paths);
  try {
    const go = async fresh => { const access = await getToken(fresh); return Promise.allSettled(names.map(n => read(paths[n], access))); };
    let out = await go(false);
    if (out.some(o => o.status === 'rejected' && o.reason.status === 401)) out = await go(true);   // an access token can end early: one new one, then stop
    const lost = names.filter((n, i) => out[i].status === 'rejected');
    lost.forEach(n => console.error('garmin', n, (out[names.indexOf(n)].reason || {}).status || 'no answer'));   // never the data
    if (lost.length === names.length) {
      const codes = out.map(o => o.reason.status);
      throw codes.includes(429) ? fail(429, 'Garmin is busy') : codes.every(c => c === 401 || c === 403) ? fail(502, 'key refused') : fail(502, 'Garmin is not answering');
    }
    const got = Object.fromEntries(names.map((n, i) => [n, out[i].value]));
    return res.status(200).json({ ...shape(got, from, to), missing: lost });
  } catch (e) { return res.status(e.status || 502).json({ error: e.status ? e.message : 'Garmin is not answering' }); }
};
