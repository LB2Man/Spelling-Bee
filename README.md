# 🐝 Spelling Bee

[Open Spelling Bee](https://spelling-bee-dnd.netlify.app/) · [Spell coverage](COVERAGE.md) · [Credits and licenses](public/credits.txt)

Spelling Bee helps D&D players find spells during a session, build personal spellbooks and see their DM’s house rules. The base library contains **664 spells**. It prioritizes revised 2024 versions and keeps older spells that have no replacement.

## What’s new

Released in December 2026.

**In the library**

- Beeatrice’s answers open in the main spell table instead of a small popup, with fitting filters already set.
- She can suggest up to 16 spells per question instead of 3, and the first ones come with a reason.
- The chat is larger and closes when you click outside it. It works better on phones, and the first result is no longer highlighted.
- Reaction and other casting triggers appear before the description.

**In the answers**

- Beeatrice understands class, subclass, level, multiclassing, Pact Magic and Mystic Arcanum, in English and Hebrew. She answers in the language of the question.
- Code enforces the limits you state and checks each reason against the spell’s entry.
- Each question needs one Gemini request. A second free model and on-device search step in when the first fails, and a notice explains why.
- Questions about one named spell, and lists such as a sourcebook’s Warlock spells, are answered without AI.

**For maintainers**

- A 175-question benchmark, automated checks on GitHub, pinned dependencies and a [rollback plan](docs/rollback.md).

## Find a spell

- Search by name or combine class, school and level filters. Open a result to read the rules and check components, concentration and ritual casting.
- Click the star to save a spell. In **My Spellbooks**, organize characters and mark prepared spells.
- Copy a spell link or use the chain icon to share a filtered list. Links share the view. Your books stay on your device.
- Export your books before switching devices, browsers or domains, or clearing site data. Import the backup to restore them.

## Ask Beeatrice

Describe the situation in your own words. Include your class, level and any restrictions that matter.

> I’m a level 5 Wizard. We’re sleeping in a dungeon. How can I tell if someone comes through the door?

Beeatrice can suggest **Alarm** and explain why it fits. Her answer opens in the spell table, best matches first, so you can open each full entry there. She sets the library filters that fit your question. When filters can’t express the answer, a **Beeatrice’s picks** tag marks her own list. Remove the tag to see everything that matches the filters. **Close results** brings back your earlier view.

- **Refine search** reopens the chat with your question, ready to edit.
- Earlier searches stay in the chat. Each one can be opened in the table again.
- The chain icon copies a link to the results. It includes her list of up to 60 spells, but not your question.

The line above the results shows the limits Beeatrice used. Check special class features with your DM. Suggestions can miss exceptions. See [how it works](#how-beeatrice-works) and its [known limits](#known-limits).

**Privacy and fallback.** AI search is on by default. A search sends the question, your form settings and the spells your character can use, with their rules text or summary, to Google Gemini through a Netlify Function. Google may use free-tier inputs to improve its products. Leave private information out of the question. Choose **Switch to local only** before searching to keep the request on your device. The browser remembers this choice. Local search uses simpler matching with the same character limits, and also runs if Gemini is unavailable. When that happens, Beeatrice says so and gives the reason, such as a used-up daily allowance or a timeout. The last eight searches are saved in this browser. Use **Clear history** to remove them.

## Run locally

Use Node.js 22.18 or later. In the repository root, run

```sh
npm install
npm test
npm run dev
```

Open the address printed in the terminal. Reload after a rebuild. Run `npm run build` for the production bundle or `npm run offline` for standalone HTML. The plain local server and standalone HTML support local search. Test the Gemini integration on a Netlify preview.

## How Beeatrice works

1. **Read the question.** Code finds your class, subclass, level and multiclass split, the limits you stated and the language to answer in. It handles Pact Magic and Mystic Arcanum, in English and Hebrew. (`src/utils/request.mjs`)
2. **Filter the spells.** Code keeps only spells from the active campaign catalog, DM changes included, that your character can use and that pass every limit. (`src/utils/finder.mjs`)
3. **Ask Gemini once.** The best 40 on-device matches go with their rules text and the rest with one line each. Gemini picks up to four, quotes the entry behind each reason, and may name up to 12 further matches, which appear without a reason. (`netlify/functions/beeatrice.mjs`)
4. **Check the answer.** Picks must come from the filtered list. Numbers, damage types, conditions and effects that the spell’s entry doesn’t support are rejected, and the catalog’s words are shown instead. A limit suggested by Gemini counts only if it quotes your question. (`src/utils/claims.mjs`)

5. **Show the table.** The app sets the matching library filters and adds the **Beeatrice’s picks** tag when they don’t give exactly the same spells. (`src/pages/App.tsx`)

Questions that name one spell or ask for a list skip Gemini.

| Role | What runs | When |
|---|---|---|
| Primary | Gemini 3.1 Flash-Lite, 6 second limit | Every AI question |
| Backup | Gemini 3.5 Flash-Lite, 11 second limit | The primary times out, is overloaded or out of quota, or gives an unusable or wrong-language answer |
| Local fallback | On-device matching in the browser | Both models fail, or the player chose local only. Same character limits, simpler matching, up to 10 spells |

A rejected API key goes straight to the local fallback, because both models use the same key. Function logs record the model, result code, duration and token counts, never questions or keys.

### Known limits

- The explanation check knows common wording. It can miss an unusually phrased false claim, and it sometimes replaces a correct sentence.
- Local matching is much weaker at vague questions. It puts an acceptable spell in the top three for 51% of the full question set.
- Further matches after the explained picks have no reason. Code checks that your character can use them and that they pass your limits, but not how well they fit.
- Some off-topic questions still get spells, such as a question about tomorrow’s weather.
- A few answers take 7 to 11 seconds when Gemini stalls.
- Each question stands alone. Beeatrice doesn’t remember earlier ones.
- Unusual ways of writing a class or level can be missed. Check the limits shown above the results.

### Staying free

Google offers both models free of charge. Use a key from a Google project without billing, so nothing can be charged. Quotas are counted per model. When they run out, Google refuses requests and the local fallback takes over. The function allows six requests a minute per visitor. Netlify’s free plan pauses the site when its monthly credits run out. Each production deploy uses credits, while previews and rollbacks don’t.

## Measure Beeatrice

`tests/eval/cases.mjs` holds 175 questions in English and Hebrew, each with acceptable spells and rules that every answer must follow.

```sh
npm run eval                        # on-device search only, free and repeatable
npm run eval:live -- --limit=20     # real Gemini calls, uses the free daily quota
```

The live run needs `GEMINI_API_KEY` in your environment. To use a deployed preview’s own key instead, add `--site=` and the preview address. The preview must be reachable without a login. A live run counts Gemini requests and tokens and stops at the first quota error, even one the backup model covered. The acceptable lists are broad but not exhaustive, so treat the scores as a comparison between versions, not as absolute accuracy.

Live comparison on 24 December 2026, 84 questions per version. 24 of them (`--fresh`) had not been asked live or used for tuning before. A few small wording and off-topic fixes came after these runs, and so did the table view with its further matches. The benchmark hasn’t been run live since.

| | Before the character rules and checks | With the rules and checks |
|---|---|---|
| Every limit kept | 86% | 100% |
| Acceptable spell first | 89% | 91% |
| Acceptable spell in the top three | 95% | 99% |
| Input tokens | 2.28 million | 0.99 million |
| Gemini requests | 92 | 90 |

The accuracy differences are one to three questions, too few to prove a gain. The difference in kept limits is large, mostly for multiclass characters. Reports are in `tests/eval/results`.

## Test changes

```sh
npm test               # unit and regression tests
npm run build          # type check and production bundle
npm run test:browser   # browser checks after a build, needs Playwright and Chrome
```

GitHub runs the tests, the build, the on-device benchmark and a dependency audit on every pull request and on `main`. It never calls Gemini. The browser checks are run by hand.

## Deploy with Netlify

Connect the repository to Netlify with `main` as the production branch. The build command is `npm run build`, the publish directory is `dist`, and the server function lives in `netlify/functions/beeatrice.mjs`. Uploading only `dist` omits the AI function.

Set `GEMINI_API_KEY` as a secret in Netlify with Functions access. Never commit its value or expose it through a browser variable. Keep billing disabled for free-tier use and monitor both providers’ quotas. Test changes using a [pull request preview](docs/beeatrice.md). When automatic publishing is paused, publish the verified production build manually after merging. If a release goes wrong, follow the [rollback plan](docs/rollback.md).

## DM panel

Open **Quick guide → Open DM panel** or visit [the DM panel](https://spelling-bee-dnd.netlify.app/?dm). Players can browse without an account. The DM signs in to publish shared edits through Firebase. Players receive changes on refresh. On the standalone HTML version, edits stay in the browser.

**Treat every posted field as public**, including DM notes and hidden records. Hiding removes a spell from normal lists. Restoring removes the published override. Sign in again after reloading or when the session expires. Changes use revision checks to avoid overwriting another save. Update the description, short summary and filter metadata together so Beeatrice and the library reflect the same rules.

### Hosting your own campaign

Create a dedicated Firebase project with email/password authentication, a DM user and a Firestore database. Replace the owner UID in [firestore.rules](firestore.rules) with that user’s UID and publish the rules. Confirm anonymous visitors and other signed-in users cannot write. In `src/data/firebase.json`, replace the web app’s public configuration with your own `projectId`, `apiKey` and `ownerUid`. Never commit passwords, private keys or service account files.

### File-based overrides

Look up stable IDs in src/data/spells-2024.json or spells-expansions.json. Edit src/data/spell-overrides.json. For example, to change Fireball, use this object.

```json
{"fireball":{"damage":{"dice":"6d6"},"range":"120 feet","dmNote":"Rebalanced for this campaign."}}
```

Nested fields merge. Arrays replace. Simple unique dice and numeric range references update automatically. Supply a complete revised description for complex changes and review higherLevels, conditions and all tags for consistency. Use {"fireball":{"disabled":true}} to hide a spell. Remove its key to restore it. Copy an existing record into the array in custom-spells.json for homebrew, assign a unique lowercase hyphenated ID, change source and content to Homebrew and edition to Other, remove old page and reprint references, and supply your own rules. Never reuse IDs. Only the compiled player catalog is needed online. Keep private notes out of it. Saved IDs reference current data on reload.

## Rules and sources

The base library includes 339 adapted SRD descriptions and 325 independently written play guides. Guides can omit exceptions, tables and companion statistics. Check the cited sourcebook when a ruling matters. See [coverage](COVERAGE.md) for limitations and [credits](public/credits.txt) for attribution.
