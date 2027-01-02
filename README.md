# Reps

A simple gym app you own. Log your sets, see your progress, track your bodyweight, and (if you have an old iPod) log your workout on the click wheel and send it back to your phone.

It's one web page. There's no account, no sign up and no tracking. Your data stays on your phone unless you switch on the optional online backup, which runs on your own free Vercel account.

Made by Sam Jordan and given away for free. Copy it, change it, make it yours.

## Screenshots

Screenshots to add (put them in `docs/screenshots/` and link them here):

1. Home with "Up next" and the week's rings
2. A workout in progress (sets, the tick, the rest timer)
3. The finish screen
4. Progress graphs
5. Body (bodyweight graph and goal)
6. Plan (programme, backup, exercise names)
7. The GYM app on the iPod

## What's in the box

| Folder or file | What it is |
|---|---|
| `index.html` | The whole app. React and Babel are in `vendor/`, so there's nothing to build. |
| `manifest.webmanifest`, `icons/`, `fonts/` | Makes it installable on your home screen, with its own icon and fonts. |
| `api/` | Two small serverless functions for the optional online backup and the iPod inbox. Only used on Vercel. |
| `ipod/gym.lua` | The iPod app (a Rockbox Lua plugin). |
| `scripts/` | Helpers you run on your computer: put your plan on the iPod, send iPod workouts back, check a plan file, run the tests. |
| `examples/starter-programme.csv` | A 6 week, 3 day full body starter programme. |
| `examples/4-day-split.csv` | A 6 week split: legs, chest, back, shoulders, plus an optional run. |
| `examples/5-day-split.csv` | A 6 week split: push, pull, legs, upper, lower. Suggested days are Monday to Wednesday, Friday and Saturday. |

## Quick start

### Option 1: just try it on your computer (2 minutes)

1. Download this project (green **Code** button on GitHub, then **Download ZIP**) and unzip it.
2. Double click `index.html`. It opens in your browser and works straight away.

   (Chrome won't load the app's fonts from a file, so it shows a plain font. For the real look, open a terminal in the folder, run `python3 -m http.server` and go to <http://localhost:8000>.)

Everything you log is saved in that browser on that computer. That's fine for a look around, but to use it at the gym you'll want it on your phone, so read on.

### Option 2: put it on your phone (free, about 10 minutes)

The easiest way is to host it on [Vercel](https://vercel.com), which is free for personal projects.

1. Make a free account on [GitHub](https://github.com) and on [Vercel](https://vercel.com) (sign in to Vercel with GitHub).
2. On GitHub, click **Fork** on this project to get your own copy. (Or click **Use this template** if you see it.)
3. On Vercel, click **Add New > Project**, pick your copy of `reps-gym-app` and click **Deploy**. You don't need to change any settings.
4. When it finishes, Vercel gives you an address like `https://reps-gym-app-yourname.vercel.app`. Open it on your phone.
5. Add it to your home screen:
   - **iPhone:** open it in Safari, tap the Share button, then **Add to Home Screen**.
   - **Android:** open it in Chrome, tap the three dots, then **Add to Home screen** or **Install app**.

It now opens full screen like a normal app. It needs a signal when you open it (the app loads its building blocks from the internet each time), but once it's open, logging works with patchy gym wifi.

**Your data lives on your phone.** If you delete the app from your home screen or clear Safari's data, it's gone. So either:

- go to **Plan > Backup > Download backup** every now and then, or
- switch on the online backup (below), which saves every change for you.

### Load a programme

1. Open the app and go to **Plan > Choose a plan**.
2. Tap a ready-made plan, or **Build your own** to pick your days and exercises in the app. You can also tap **Import a plan file** and pick `examples/starter-programme.csv` (or your own file, see "Make your own programme" below).
3. Check the preview, give it a name and tap **Start programme**.

Or skip all that: tap **Start an empty session** and add exercises as you go.

The starter programme has no weights in it, because only you know what you lift. Put in a weight you can do for all the reps with one or two left in the tank. Next time, the app shows what you did last time, so you can add a little.

## Online backup (optional)

This saves your data to your own Vercel account every time something changes, so a new phone or a cleared browser is no problem. It's also what lets iPod workouts get back to your phone.

You need it deployed on Vercel first (Option 2 above). Then:

1. In Vercel, open your project and go to **Storage > Create Database > Blob**. Create it and connect it to your project. This adds a setting called `BLOB_READ_WRITE_TOKEN` for you.
2. Go to **Settings > Environment Variables** and add one:
   - Name: `BACKUP_KEY`
   - Value: a long passphrase you make up (think four random words). Anyone with your app's address and this passphrase can read your backup, so make it a good one.
3. Go to **Deployments**, open the menu on the latest one and click **Redeploy**.
4. On your phone, open the app, go to **Plan > Backup**, type the same passphrase and tap **Turn on**.

That's it. Backups are private, and the server keeps a copy for each day so you can roll back.

**Tip:** on a brand new or empty phone, restore your data first (**Restore from online backup** or **Restore file**) before you do anything else. Turning the backup on with an empty app saves that empty app over your latest backup. The daily copies stay, but it's a hassle.

| Setting | Where it goes | Needed? | How to get it |
|---|---|---|---|
| `BLOB_READ_WRITE_TOKEN` | Vercel project | Only for online backup | Added for you when you connect a Blob store |
| `BACKUP_KEY` | Vercel project | Only for online backup | A passphrase you make up |
| `ANTHROPIC_API_KEY` | Vercel project | Only for the Claude coach and Vitals | Claude Console > API keys |
| `GEMINI_API_KEY` | Vercel project | Only for Vitals on Google's free plan | Google AI Studio > API keys |
| `GARMIN_PERSONAL_API_KEY` | Vercel project | Only for a Garmin watch | Garmin Connect > Personal API key |
| `GARMIN_PASSCODE` | Vercel project | Only for a Garmin watch | A passcode only you know, 8 characters or more, not the Vitals one |
| `VITALS_PASSCODE` | Vercel project | Only for the full Vitals chat | A passcode you make up and give to the people you let use it |
| `REPS_URL` | `.env` on your computer | Only for the iPod sync | Your app's address, e.g. `https://reps-gym-app-yourname.vercel.app` |
| `REPS_BACKUP_KEY` | `.env` on your computer | Only for the iPod sync | The same passphrase as `BACKUP_KEY` |

Without any of these, the app works fully on its own. You just don't get online backup or the iPod sync.

## How-to figures

In a workout, tap the play button on an exercise (or **How** on a coach suggestion) to see an animated figure doing the move. The muscles it works glow orange: bright for the main ones, faint for the helpers. It also gives three short form tips. Every exercise in the app's built-in library (110 of them) has one. Exercises you add yourself don't, unless you add a line for them to `MOVE_OF`. They're drawn in code (`MOVES` and `MOVE_OF` in `index.html`), so there are no image files and they work offline.

### Warm-ups and running

Before your first set, a workout shows a **Warm up** button. It opens its own page with a short warm-up picked from what's in the workout (leg swings and squats for legs, arm circles and band pull-aparts for upper body), plus ramp-up sets for the first heavy lift. Every move animates; tap one for tips. Tap **Done, start the workout** when finished. The button goes away once you log a set.

`examples/4-day-split.csv` includes an optional **Run Day** on the treadmill: a brisk walk, an easy run that builds from 15 to 25 minutes, 1-minute intervals and an incline walk. Treadmill and other cardio moves are typed in minutes; they're stored in seconds like any timed exercise, so nothing about the saved data changes. You can also add the distance (km); the app shows your average speed from it.

A session whose name ends in **(optional)**, like `Run Day (optional)`, can be done any week but doesn't count towards finishing it: the week moves on once the other sessions are done.

### The weekly check-in

At the start of a week, Home shows how last week went. It lists the lifts that are ready for more weight (every planned rep done, two sessions in a row) and the ones to stay on, what got stronger, any lift with no gain in three workouts, and up to three things to do this week. **Use these weights this week** writes the heavier weights into your plan from this week on. Logged workouts never change. It works offline, without Claude. Once Vitals has its passcode, you can also ask it about your week from there.

### Readiness and fitness

Tap how long you slept on Home and **Readiness** gives a score out of 100: 25 parts sleep (against 8 hours) and 15 parts how hard the last 7 days of training were against the last 6 weeks. Those are the shares they'd have beside HRV and resting heart rate from a watch, which join in once a Garmin is connected (below). With nothing from last night there's no score. Training counts after 14 days of logs, and your normal sleep range after 14 nights. Progress shows the same two averages as **Fitness and tiredness**. Training load is an estimate: 3 points a set and 1.7 a minute of cardio. It's worked out on your phone, isn't sent anywhere, and isn't medical advice.

### Garmin watch (optional)

Reps can read your own sleep, HRV, resting heart rate, steps and workouts with Garmin's official [Personal API](https://developer.garmin.com/gc-developer-program/personal/personal-faq/). It's for one person's own, non-commercial use, so it reads the watch of whoever set up the app and nobody else's.

1. On [Garmin's key page](https://connect.garmin.com/app/settings/personalApiToken), choose **Create Key**, one year, and copy it. Garmin shows it once.
2. In Vercel, under **Settings > Environment Variables**, add `GARMIN_PERSONAL_API_KEY` (the key) and `GARMIN_PASSCODE` (a new passcode, 8 characters or more, not the Vitals one). Redeploy.
3. In Reps, open **Plan > Garmin watch** and type that passcode.

It loads the last 16 weeks, then updates about once an hour while Reps is open, reading the last 7 days again each time. A workout that's in both Reps and Garmin counts once. Watch data stays on that phone: it isn't in backups, isn't kept on the server and isn't sent to the AI. When a key runs out, make a new one and replace it in Vercel.

### During a workout

- When you hit every rep at the same weight two sessions in a row, the next session starts a step heavier (2.5 kg, or 2 kg for dumbbells) and says why. Miss a rep and the weight holds.
- Tap the kg box on a barbell lift to see the plates for each side. Tap **Bar** to set that exercise's bar to 10, 15, 20 kg or any weight you type.

- After you log a set, the next sets start at the weight you just used.
- Beat your best on a lift and a **New best** banner shows at the top for a few seconds.
- When a rest ends the phone vibrates (Android) and plays a short double beep (all phones, once you've tapped something in the app).

## Exercise coach (optional Claude upgrade)

In a workout, tap **Ask the coach**, say how much energy you have left (Empty to Full) and how much time, and it suggests what to do next. Tap **Add** to put a suggestion in your session.

- **Built in:** works with no setup. It finishes today's plan first, skips heavy barbell lifts when you're low, and otherwise picks muscles you haven't trained for a while.
- **With Claude:** turn on online backup first (above), then in Vercel add `ANTHROPIC_API_KEY` (from the [Claude Console](https://platform.claude.com)) under **Settings > Environment Variables** and redeploy. The coach then sends a short summary of today and your last two weeks (exercise names, sets and weights, never photos or bodyweight) to Claude, which uses `claude-opus-5-5`. It uses your backup passphrase, so only you can run it. Each suggestion costs a fraction of a penny on your Claude account.

## Vitals: chat with your coach (optional AI upgrade, with a free choice)

Tap **Ask Vitals** on Home, or **Chat with Vitals** in a workout. Ask anything about your training: what to do today, what to do with 30 minutes, how a lift is going, what to swap when something is sore, or for a whole new plan. Vitals sees your plan, your recent workouts, best lifts, bodyweight trend, runs and which muscles you've trained this week, and answers with your real numbers.

It can look back too. It always has your best weight each month on your main lifts (up to two years), and when you ask about a date or a lift ("what did I do in June?", "my last squat session", "show my last 3 workouts", "last Tuesday") it gets those exact workouts, set by set, and offers **Open** to see or edit one.

When it suggests a change it shows a button. Nothing changes until you tap it:

- **Add an exercise** to today's workout (it starts one if none is open).
- **Swap an exercise** in a planned session, from this week on. Weeks you've done stay as they were.
- **Start a session** from your plan.
- **Open a past workout** it talked about.
- **Start a new plan** it wrote for you. Your old programme moves to Previous blocks; logged workouts are never touched.

Setting it up:

- **Without anything set up**, Vitals gives built-in tips: today's session, a shorter version for when you're short of time, your best lifts, and rest advice if something hurts.
- **For the full chat**, add two settings in Vercel under **Settings > Environment Variables**, then redeploy: `ANTHROPIC_API_KEY` from the [Claude Console](https://platform.claude.com), and `VITALS_PASSCODE`, a passcode you make up. The first time someone opens Vitals on a phone, they tap **Passcode** and type it. Anyone without it gets the built-in tips, so strangers who find your link can't run up your bill.
- Each message sends a summary of that person's training (exercise names, sets, weights, bodyweight trend; never photos) and the last few messages to Claude (`claude-opus-5-5`). It costs roughly 2 to 5 US cents a message on your Claude account.
- **For free, with Google Gemini:** get a key from [Google AI Studio](https://aistudio.google.com/apikey), then add `GEMINI_API_KEY` (not `ANTHROPIC_API_KEY`) and `VITALS_PASSCODE` in Vercel and redeploy. Use a Google project without billing so it can't cost anything. On the free plan Google limits how many messages you can send, people at Google may read them, and Google may use them to improve its products. So Reps leaves out your name, bodyweight and weight goal. It sends what you type, this week's plan and your last three workouts. Older workouts and best lifts go only when your question is about them. When the limit is used up, Vitals gives its built-in tips. If both keys are set, Claude answers.
- **Log water and weight by telling Vitals:** "I drank 2 glasses", "500 ml water" or "I weigh 80 kg". Your phone reads these itself, so they work offline and aren't sent to the AI. A glass is 250 ml and a bottle 500 ml. Each one has an **Undo**.
- **AI words (off until you turn them on):** Home has a short message before each workout, the finish screen has one after it, and the weekly check-in has a coach report. Reps writes these itself, offline. Once Vitals has its passcode, tap **Use AI words** to let Gemini (or Claude) write them instead. It gets only a few facts, like "Bench Press 60 kg x 8, 3 sessions this week": never your name, bodyweight, photos or chats. Reps works out every weight, and a message with any other number in it is thrown away. Each workout and each week is asked for once, at most 8 a day on each phone. If it's slow or used up, you see the app's own words.
- Vitals is not a doctor. If you mention pain or injury it tells you to stop and get it checked.

## Export my workouts

**Plan > Backup > Export my workouts** gives you a copy to read or share:

- **Excel spreadsheet** (.xlsx): sheets for Workouts (one row each), Sets (every set with weight, reps, time and distance), Best lifts, Bodyweight and Runs. Opens in Excel, Numbers and Google Sheets.
- **PDF report**: totals, best lifts, best weight each month, bodyweight, longest run and your recent workouts. Tap **Save as PDF**; on iPhone, use the share button at the top of the print screen, then **Save to Files**.

The **Download backup** file is different: it's a .json file the app reads back to restore everything on a new phone. Keep doing that too. Exports only ever hold the person training now.

## People on this phone

Several people can share one phone (or one browser). In **Plan > People on this phone**, add someone: the app switches to them as a fresh start, with their own plan, workouts, bodyweight, photos and Vitals chat. When more than one person is set up, Home shows who's training (tap it to switch), and the app asks **Who's training?** when it's opened after an hour away.

- The first person on the phone keeps the online backup. Everyone else can use **Download backup**, which only ever contains their own training.
- **Start fresh** with several people set up wipes only the person training now.
- Friends on their own phones just open your Reps link: their data stays on their phone. They need the Vitals passcode for the full chat.

## Run it on an iPod

The iPod app is called **GYM**. It shows this week's sessions from your programme, you pick one, and you log every set with the click wheel: the wheel changes the number, centre ticks the set, and a rest timer runs between sets. Music keeps playing the whole time.

### Which iPods

It needs [Rockbox](https://www.rockbox.org), free replacement software for old iPods, with Lua plugins and a colour screen.

- **Tested:** iPod classic (6th and 7th generation, Rockbox target `ipod6g`).
- **Should work, not tested:** iPod Video (5th and 5.5th gen), iPod nano 1st and 2nd gen, iPod Color and Photo (4th gen colour). The screens are smaller, so some text may sit tight.
- **Won't work:** iPod touch, iPod shuffle, nano 3rd gen and later (Rockbox doesn't run on them), and black and white screen models.

### Install Rockbox

Follow the official guide for your model: <https://www.rockbox.org/wiki/RockboxUtility>. In short: back up your iPod's music, download **Rockbox Utility**, plug the iPod in, choose your model and click **Install**. Take a moment to read the guide first; it's your iPod and the install changes its startup software.

### Install GYM and put your plan on it

You need [Node.js](https://nodejs.org) (version 20 or newer) on your computer.

1. Load your programme into the app on your phone (see "Load a programme").
2. Get your plan to the computer. Pick one:
   - **With online backup:** copy `.env.example` to a new file called `.env` and fill in `REPS_URL` and `REPS_BACKUP_KEY`.
   - **Without online backup:** in the app, go to **Plan > Backup > Download backup** and get the file (`fitness-backup-<date>.json`) onto your computer.
3. Plug the iPod in (it shows up as a drive), open a terminal in this folder and run one of these:

   ```
   node scripts/ipod_sync.mjs                         # with online backup
   node scripts/ipod_sync.mjs --from fitness-backup-2026-12-07.json   # with a downloaded backup file
   ```

   On a Mac the iPod is found by itself. On Windows or Linux, add where it's mounted, e.g. `--ipod E:\` or `--ipod /media/you/IPOD`.

   This writes this week's plan to `/.rockbox/gym/plan.txt` and copies the app to `/.rockbox/rocks/apps/gym.lua`. If you'd rather copy the app by hand, that's the only file it needs.

4. Eject the iPod. On the iPod, go to **Plugins > Applications > gym**.

Run the sync again whenever you start a new week, so the iPod has the right sessions and your latest weights.

### Log a workout on the iPod

| Button | During a set |
|---|---|
| Wheel | Change the number that's picked |
| `<<` | Pick the weight. Press again to change the step (2.5, 1 or 0.5 kg) |
| `>>` | Pick the reps (or seconds, for a timed exercise) |
| Centre | Tick the set and start the rest timer |
| Hold centre | Fix the last set |
| Play/pause | Play or pause music |
| Menu | Back to the exercise list |

- In the exercise list, do exercises in any order. **Hold centre** on one to swap it for something else.
- During rest, centre skips it and the wheel adds or takes off 15 seconds.
- From the exercise list, **Menu** takes you to Finish: centre saves, `>>` leaves it to carry on later, `<<` throws it away.
- The Music screen can shuffle a folder called `/Music/Gym` if you make one, or all your music.

### Send iPod workouts back to your phone

This needs the online backup switched on and `.env` filled in.

1. Plug the iPod in and run:

   ```
   node scripts/ipod_logs_up.mjs --dry   # shows what it found, sends nothing
   node scripts/ipod_logs_up.mjs         # sends them
   ```

2. Open the app on your phone. A "From the iPod" card shows the workout, and it's added to your history.

Sent logs move to `/.rockbox/gym/sent/` on the iPod so nothing is sent twice. If the iPod's clock was wrong (it says so), add the time you finished: `--ended "2026-12-07 19:30"`.

## Make your own programme

A programme is a CSV file (a spreadsheet saved as CSV). One row per exercise per week:

```
Week,Day,Exercise,Sets,Reps,Weight
1,Push,Bench Press,4,8,60kg
1,Push,Incline Dumbbell Press,3,10,20kg
1,Pull,Lat Pulldown,3,10,
1,Legs,Back Squat,4,8,80kg
2,Push,Bench Press,4,6,62.5kg
```

- **Week:** 1, 2, 3 and so on.
- **Day:** the session's name (Push, Legs A, Upper). You can do them in any order, on any day. A week moves on when you've done all its sessions, not when the calendar says so.
- **Sets** and **Reps:** whole numbers. For timed exercises (planks, holds, carries), put the seconds in Reps.
- **Weight:** optional.
- Notes in brackets, like `Romanian Deadlift (slow, 3 sec down)`, show in the app but don't count as part of the name.

You can write it in Google Sheets, Excel or Numbers, or ask an AI to write it for you in this format. Check it before you import it:

```
python3 scripts/validate_plan_csv.py my-plan.csv
```

You can also change a programme inside the app: on **Train**, tap **Edit** under a session, or swap an exercise and choose "For the rest of the programme".

## Change the app with Claude Code

Everything is in plain files, so you can ask an AI coding tool to change it. With [Claude Code](https://claude.com/claude-code):

1. Install it and open a terminal in this folder.
2. Run `claude` and ask for what you want in plain English, for example:
   - "Make the main colour blue instead of yellow."
   - "Add a food log tab with calories and protein for each day."
   - "Make the rest timer default to 2 minutes."
   - "Write me a 4 day upper/lower programme CSV in the Reps format."
3. Open `index.html` in your browser to check the change, then push it to GitHub and Vercel updates your app by itself.

`CLAUDE.md` in this folder tells Claude how the project fits together and what not to break (mainly: don't change how data is stored, or people's logged workouts stop loading).

## Checks

```
node scripts/test_inbox_api.mjs     # tests the iPod inbox function with a fake store, offline
sh scripts/check_gym_lua.sh         # checks the iPod app for Rockbox's limits (needs luac, e.g. brew install lua)
python3 scripts/validate_plan_csv.py examples/starter-programme.csv
```

## Your data and privacy

- Workouts, plans, bodyweight and settings are saved in your browser's storage. Progress photos are saved in the browser's database. None of it leaves your phone unless you switch on the online backup.
- The online backup goes to a private store on your own Vercel account. Nobody else, including Sam, can see it.
- Progress photos are never sent to the online backup. They're only in the downloaded backup file.
- Vitals (if you set it up) sends a summary of your training and the chat to Claude, or to Google if you chose Gemini, when you send a message. If you turn on **AI words**, a few facts about a workout or a week also go when you open Home, finish a workout or get the weekly check-in. With AI words off, nothing is sent when you just open the app.
- With several people on one phone, everyone's data is on that phone. Anyone who can unlock the phone can switch person, so only share a phone with people you'd share your log with.
- Garmin (if you connect it) sends your watch data through your own Vercel app to your phone. The server keeps none of it.
- No analytics, no ads, no tracking.

## Licence

MIT, see `LICENSE`. The fonts (Bricolage Grotesque and Familjen Grotesk) are under the SIL Open Font Licence, see `fonts/`.

This is a personal project shared as is. It isn't medical or training advice; lift sensibly.

### Progress and weekly summary

- On Home, a **Last week** card sums up sessions, weight lifted, distance run and new bests, against the week before. Tap Got it to hide it until next week.
- The Progress tab has a **Muscles trained** map (front and back) for this week or last, and lists the muscles you haven't trained.
- For treadmill moves, Progress shows time, distance or average speed per session, plus a 3, 5 or 10 km goal for one run.
