# Reps: notes for Claude Code

Reps is a personal gym log: one static web page (`index.html`) plus an optional iPod app. The person using this repo owns the app and their own data. Keep changes small, ask before big structural ones, and explain what you changed in plain English.

## How it fits together

- `index.html` is the whole app: React 18 and Babel standalone from `vendor/`, JSX compiled in the browser. No build step, no bundler. It must stay at the root (Vercel serves the root).
- `sw.js` keeps a copy of the app for offline use. When a file in `vendor/`, `fonts/` or `icons/` changes, raise the number in its `CACHE` name.
- `vendor/figure3d.js` draws the 3D exercise figure (WebGL 2, no library) and `vendor/body3d.js` holds its body, built from the MakeHuman base mesh (CC0). They load the first time a figure is shown; without WebGL 2 the app uses the flat drawing (`FlatFigure`).
- Data lives in the browser: `localStorage` keys starting `fitness_` (workouts, plan, bodyweight, settings) and IndexedDB database `fitness_app`, store `photos`.
- `api/backup.js` and `api/inbox.js` are Vercel serverless functions on a private Vercel Blob store, guarded by the `BACKUP_KEY` passphrase (header `x-backup-key`). They're optional: the app checks `/api/backup?ping=1` and hides online backup when it isn't there.
- `api/coach.js` asks Claude (`@anthropic-ai/sdk`, structured JSON output) for exercise suggestions; it needs `ANTHROPIC_API_KEY` and `BACKUP_KEY`. The app falls back to `localCoach()` in `index.html` when `/api/coach?ping=1` isn't ok.
- `api/vitals.js` is Vitals, the chat coach: Claude with structured JSON output (`reply` plus `actions` the app applies only when the person taps them). It needs `ANTHROPIC_API_KEY` (or `GEMINI_API_KEY`: Google's free plan, no name or bodyweight sent) and `VITALS_PASSCODE` (header `x-vitals-pass`); without them the app answers with `vitalsOffline()`. It drops actions naming exercises outside the library or sessions outside this week's plan.
- `api/garmin.js` reads the owner's watch with Garmin's official Personal API (`GARMIN_PERSONAL_API_KEY`, `GARMIN_PASSCODE`, header `x-garmin-pass`) and keeps nothing. The phone saves it in `fitness_garmin`, which stays out of `BACKUP_KEYS` on purpose: watch data isn't stored online or given to the AI.
- People on one phone: the person training now always uses the normal `fitness_*` keys. Switching (`switchPerson()`) parks the other keys in `fitness_profile_store` and their photos in the IndexedDB store `photos_parked`, then reloads. Keys in `DEVICE_KEYS` (profiles, the Vitals passcode, the cloud key) never move and are never in backups. New per-person keys need nothing extra; new per-device keys go in `DEVICE_KEYS`.
- `ipod/gym.lua` is a Rockbox Lua plugin. `scripts/ipod_sync.mjs` writes this week's plan to `/.rockbox/gym/plan.txt` on the iPod; `scripts/ipod_logs_up.mjs` reads `/.rockbox/gym/logs/*.txt` and posts them to `/api/inbox`, which the phone merges on open.
- Programmes are CSV: `Week,Day,Exercise,Sets,Reps,Weight`. "Day" is a session name. `scripts/validate_plan_csv.py` mirrors the app's parser; if you change the parser, change both, plus the format help on the Import screen.

## Don't break people's data

- Never rename or reshape an existing `fitness_*` key, the IndexedDB store, or the backup snapshot (`app: 'fitness-tracker'`, `version: 4`). People have logged workouts in them. Add new keys instead, and add them to `BACKUP_KEYS` so backups carry them.
- Logged sessions are never rewritten by programme actions.
- Never commit `.env` or any real passphrase. Settings go in `.env` (see `.env.example`) or the Vercel dashboard.

## Rockbox Lua limits (ipod/gym.lua)

- Whole numbers only: no decimal literals. Weights are stored in tenths of a kg.
- A function can have at most 30 upvalues, which is why top-level helpers are globals.
- Run `sh scripts/check_gym_lua.sh` after any change (needs `luac`).

## Checks

```
node scripts/test_inbox_api.mjs
sh scripts/check_gym_lua.sh
python3 scripts/validate_plan_csv.py examples/starter-programme.csv
```

To see a change, open `index.html` in a browser (or `python3 -m http.server` in this folder). Test with empty storage as well as with data: a brand new user must get a working app.

## Style

British English, sentence case, no emoji in the UI. Design tokens are CSS variables in `:root` in `index.html` (`--bg`, `--s1`, `--now` and so on); chart and celebration colours are JS constants (`C_ACCENT`, `SPECK_COLOURS`), so change both when changing the palette.
