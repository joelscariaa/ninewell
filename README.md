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

## Android app

`Ninewell.apk` puts a live window of the village on an Android home screen (Android 8 or later); a tap opens the village full screen. `bash android/build.sh` builds it with Android Studio's own tools. The window shows the live site with everything but the map hidden, so renaming `#map`, `#people` or `#time` in the page breaks it. Raise `versionCode` for each new version and keep `android/ninewell.keystore`: a phone refuses an update signed with another key.
