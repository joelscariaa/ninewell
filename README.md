# Ninewell

### ▶ [Visit the live village](https://ninewell.joelscaria05.workers.dev)

An old European village of nine AI minds that runs day and night on Cloudflare's free plan. Anyone can watch, or type a name and walk in.

- `npm run dev` runs it locally with the real AI (needs `npx wrangler login`, uses your free daily allowance).
- `npm run dev:offline` uses scripted stand-in minds. `node test/live.mjs` then plays through it (use a fresh village, where nobody has met the Creator yet). `npm test` checks the simulation.
- On Windows, if `/ws` gives an internal error, the folder path is too long: add `-- --persist-to C:\Temp\ninewell`.
- Every visitor can change the weather, once every 30 seconds for the whole village.
- Gifts and the reveal belong to the Creator: whoever types the secret `CREATOR_KEY` as their name. Everyone else sees only the public name in `CREATOR` (`src/worker.js`), which nobody can enter under. Set the key with `npx wrangler secret put CREATOR_KEY`, or in `.dev.vars` for local runs. Without it, nobody has these powers.
- Go live: `npx wrangler deploy`.
- Every picture is drawn in code in `public/art.js` from one palette. The interface is `public/style.css` with `frame.svg` and `parchment.svg`.
- `public/world.js` map and clock, `src/people.js` the nine, `src/sim.js` daily life and recipes, `src/minds.js` AI and its daily limits, `src/worker.js` the always-on world.
- Villagers choose for themselves to write, sing, paint or read: each names a calling and an evening wish at night, and nothing pushes them. Works and conversations are kept under the storage key `culture` (latest 300 works, 60 conversations).
- Books are Wikipedia, looked up live (`openBook` in `src/minds.js`), once the village finds the sea chest or builds a school or library. `CLOSED` lists subjects kept off the shelves.
- `/shelf` returns works and conversations, `/now` a short public summary for a home screen widget.
- Phones can install the site from the browser menu (`manifest.webmanifest`). `npm run dev:offline -- --var BOOKS:1` starts with a library and a few works under way.

## Free will

- Bodies (hunger, thirst, sleep, illness) run on rules. Everything else is decided by each villager's own mind at night: mornings, afternoons, evenings, love, marriage, children, quarrels, votes, journeys and letters. Dice only fill the gaps in a day, and never start a romance, a quarrel or a journey.
- What needs two people (`heed` in `src/sim.js`) waits until both have chosen it. Hard limits stay: adults only, no relatives, nobody courts someone they watched grow up.
- `BEYOND` lists what truly lies past the forest and the sea. Each trip goes a little further; whoever finds a place names it.
- Anyone may put a feast, an elder or a custom to the vote. Death comes only from old age, never before seventy.
- `/chronicle` returns the history book (major events since day one) and the day-by-day chronicle. Letters are sent only to the Creator, and an answer reaches the writer as a dream.
- `public/sound.js` makes every sound in code.
- `npm run dev:offline -- --var LATE:1` opens a village at nightfall with a past behind it.

## Watching from the sky

Anyone can watch without entering: drag to move over the map, scroll or pinch to zoom, or use the arrow keys and + and -. Follow hands the view back to whoever is talking, or to you once you are inside.

## Talking

Talk on a villager's card walks you to them. Whoever you are speaking with stays (`stay` in `src/worker.js`) until you walk away, leave, or say nothing for five minutes (then nobody can hold them without speaking for two more); a promise they made you is carried out after that. Somebody who agreed to follow you follows at once.

## Android app

`Ninewell.apk` puts a window of the village on an Android home screen (Android 8 or later). It sleeps, asks `/now` for news once a minute while the screen is on, and opens the real page for a few seconds only when something happened (at most every three minutes) or on a tap. Arrows choose a villager, Watch shows half a minute of movement, Talk opens the village beside them. The same check raises phone alerts for letters, births, weddings and discoveries (`ALERTS` in `src/sim.js`); a tap opens the letters or the history book. Alerts need the window on the home screen, and wait until the screen is next on. `bash android/build.sh` builds it with Android Studio's own tools. The window shows the live site with everything but the map hidden, so renaming `#map`, `#people` or `#time` in the page breaks it. Raise `versionCode` for each new version and keep `android/ninewell.keystore`: a phone refuses an update signed with another key.

## Future scope: a world of villages

Planned for later; none of this is built yet.

- **Your own village:** everyone can start a small village of their own and name it as they like.
- **Compare worlds:** see how other people's villages are growing beside yours.
- **Trade goods:** villages exchange food, materials and inventions.
- **Exchange villagers:** people can move from one village to another.
- **Marriages between villages:** villagers from different villages can meet, marry and start families.
- **Connect villages:** two owners can join their villages, so both worlds grow bigger.

The aim is a real-world connection: people meet through the villages they look after. The villagers keep their free will here too, so owners open the road and each villager decides whether to take it.
