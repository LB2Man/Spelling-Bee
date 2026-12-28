# 🐝 Spelling Bee

[Open Spelling Bee](https://spelling-bee-dnd.netlify.app/) · [Spell coverage](COVERAGE.md) · [Credits and licenses](public/credits.txt)

Spelling Bee helps D&D players find spells during a session, build personal spellbooks and see their DM’s house rules. The base library contains **664 spells**. It prioritizes revised 2024 versions and keeps older spells that have no replacement.

## What’s new

Version 3.1, December 2026: more happens behind the scenes, and less is on the screen. The [progress document](docs/progress.md) records the decisions and measurements behind it.

- **Combo Finder.** 131 distinct ideas for 328 spells, including plans with three spells. Each card shows one idea, and the other spells that work the same way are inside it. It also lists popular ideas that don’t work.
- **Party Synergy.** Add party members by hand, from your saved characters or from a character sheet. It explains who does what and what the party lacks. There are no files to exchange any more.
- **Rules Assistant.** It has its own window, starts with the 2024 rules and names the source of every answer, with a link to the page. Official clarifications and common interpretations are labelled as such.
- **One set of characters.** A saved character works in Beeatrice, the Combo Finder, Party Synergy and the Spell Playground.
- **Calmer windows.** Rarely used settings are folded away in the Playground, the area map, the chat and the character form.

Version 3.0 added conversations with memory, characters and documents, advanced filters, comparison, private campaigns, the spell editor with drafts and history, the tools, and offline use.

## Find a spell

- Search by name or combine class, school and level filters. Open a result to read the rules and check components, concentration and ritual casting.
- Click the star to save a spell. In **My Spellbooks**, organize characters and mark prepared spells.
- **Advanced Filters** groups the rest. Tap a value once to include it, again to leave it out. Targets are read from each spell’s text, so check the entry.
- Open a spell and choose **Compare** to add it to the comparison, up to four.
- After a first visit, the library, your books and local search also work offline. The campaign’s rules are then the last ones your browser saw.
- The last spells you opened are listed above the table. Back, a reload and switching pages return to the same place in the list.
- Copy a spell link or use the chain icon to share a filtered list. Links share the view. Your books stay on your device.
- Export your books before switching devices, browsers or domains, or clearing site data. Import the backup to restore them.

## Ask Beeatrice

Describe the situation in your own words. Include your class, level and any restrictions that matter.

> I’m a level 5 Wizard. We’re sleeping in a dungeon. How can I tell if someone comes through the door?

Beeatrice can suggest **Alarm** and explain why it fits. Her answer opens in the spell table, best matches first, so you can open each full entry there. She sets the library filters that fit your question. When filters can’t express the answer, a **Beeatrice’s picks** tag marks her own list. Remove the tag to see everything that matches the filters. **Close results** brings back your earlier view.

- **Refine search** reopens the chat with your question, ready to edit.
- Ask a follow-up, such as “without concentration” or “forget the ice theme”. The labels under **Remembering** show what still applies. Remove any that don’t.
- Earlier answers stay in the conversation. Select a spell’s name to open it, or show the whole answer in the table again. **Other spells** asks the same question and leaves out what she just suggested.
- The chain icon copies a link to the results. It includes her list of up to 60 spells, but not your question.

The line above the results shows the limits Beeatrice used. Check special class features with your DM. Suggestions can miss exceptions. See [how it works](#how-beeatrice-works) and its [known limits](#known-limits).

### Characters and documents

Choose **New character** in the chat, or attach a file with the paper clip and select **Make a character**. Check the result before saving, because reading a sheet can go wrong. A character sets the class and level for your questions, and can link to one of your spellbooks. Choose **No character** for general questions.

Files are read on your device: PDF with text or form fields, Word, Markdown and plain text, up to 15 MB and 150 PDF pages. A long pasted text becomes an attachment. Scanned PDFs have no text to read, so paste it instead.

Documents and backstories stay on your device unless you tick **Send short matching passages** in that conversation. Then up to 1,800 characters that match your question go to Gemini, and the answer lists the pages used. Beeatrice asks again when you add a document, choose another character or start a conversation. With the box empty, a question about your story alone is answered on your device and nothing is sent. Your class, level and limits are part of every AI question, also when they come from a saved character. A **Story idea** describes appearance only. It doesn’t change what the spell does.

**Privacy and fallback.** AI search is on by default. A search sends the question, a short summary of the conversation (character, limits and topic), your form settings and the spells your character can use, with their rules text or summary, to Google Gemini through a Netlify Function. Google may use free-tier inputs to improve its products. Leave private information out of the question. Choose **Switch to local only** before searching to keep the request on your device. The browser remembers this choice. Local search uses simpler matching with the same character limits, and also runs if Gemini is unavailable. When that happens, Beeatrice says so and gives the reason, such as a used-up daily allowance or a timeout. Conversations, characters and documents are saved in this browser only. Clearing site data removes them.

### Rules questions

Ask “Can I cast two spells in one turn?” or “Does Counterspell work against Misty Step?” in **Tools → Rules Assistant**, or in the chat. Beeatrice notices most rules questions herself. Under an answer with spells, **Answer from the rules** looks up the same question.

The answer comes first, then the reason. Exceptions and the exact words are one tap away. Every answer from the rules ends with its **source**: the book, its edition, the section and a link.

**Which source wins**

1. The 2024 core rules, read from the free SRD 5.2.1.
2. The official [Sage Advice Compendium](https://www.dndbeyond.com/sources/dnd/sae/sage-advice-compendium) for 2024, where the rules leave a question open.
3. The 2014 core rules (SRD 5.1), when the 2024 rules don’t answer it. The answer then says so.
4. An older official book, only for a few optional rules, such as identifying a spell as it is cast.

**Rules preference** changes this to the 2014 rules or to both editions side by side. The editions are never mixed in one answer.

**A label says how firm the answer is:** rules as written, an official clarification, the designers’ stated intent, an optional rule, a common interpretation that isn’t official, up to your DM, or no official answer found. Spells your DM changed and your campaign’s house rules are pointed out separately.

- 38 common topics, plus Counterspell, forced movement and “what changed”, have written answers. They include the rules that differ most between 2014 and 2024, such as surprise, hiding, grappling, potions and Divine Smite. They work offline and use the records of the spells you name. 73 official rulings are paraphrased, each with the address of the original.
- Other questions search the rulebook. With AI on, Gemini explains the passages found, and the question and passages are sent to Google. With AI off, you see the passages themselves. If they only come close, the page says that it has no answer.
- Page numbers are those of the free documents, because the text stands there and can be checked. The Player’s Handbook gets a chapter or section, without a page. The Dungeon Master’s Guide, the Monster Manual and other paid books can’t be read or quoted.

## Tools

Open **Tools** at the top of the page.

- **Combo Finder.** Type a spell, or open one and choose **Find combos**. Pick damage, control, defense or creative ideas. **Advanced filters** narrow it to your character, a class, one or two casters, a purpose or a spell level. **How it works** on a card shows the steps, who can do it, what to keep in mind and the rule. From there you can open or save a spell, compare them, read the rule or ask Beeatrice.
- **Party Synergy.** Choose **Add party member** and pick a saved character, enter the details or read a PDF or Word character sheet. You check what was read before anyone is added. **Find party synergies** then shows what the members’ own spells can do together, who holds Concentration, overlaps and gaps. You can also ask, such as “How can we protect our Rogue?”.
- **Spell Playground.** Choose a spell, a slot and a target to see expected damage, the chance of every result and how a higher slot, another Armor Class or another save changes it. Compare up to four spells. The **area map** shows which creatures a Sphere, Cone, Cube, Line, Cylinder, Radius or Emanation catches. You can also open it from a spell’s details.

All three work without AI and without a connection, and use the spells of the campaign you have open. The combinations come from written rules and 93 checked pairs and plans, tested against each spell’s record: who concentrates, how long the first spell lasts and what the second one needs. [How combinations are checked](docs/combos.md) has the details. They miss ideas nobody wrote down, and they don’t know your feats or items. Beeatrice uses the same rules when you ask what goes well with a spell. The party is saved in this browser only, without backstories.

The damage numbers are exact probabilities, not simulations. They follow the rounding rules: half damage first, then Resistance or Vulnerability, each rounded down for its own damage type. Critical hits double the dice and not the bonus. 82 spells with several rolls, shots or situations are entered by hand in `src/utils/damage.mjs`, and the rest are read from their records. When a spell can’t be calculated, such as Prismatic Spray, the playground says why. When the reading is uncertain, or a DM changed the spell, it says that too. Weapon damage, feats and class features aren’t included. The map is flat, and tables count partly covered squares differently, so you can choose the rule.

## Run locally

Use Node.js 22.18 or later. In the repository root, run

```sh
npm install
npm test
npm run dev
```

Open the address printed in the terminal. Reload after a rebuild. Run `npm run build` for the production bundle or `npm run offline` for standalone HTML. The plain local server and standalone HTML support local search. Test the Gemini integration on a Netlify preview.

## How it is built

The site is a React and TypeScript page with one small server function for the AI. Everything that can run in the browser does, which keeps it free, private and usable offline.

```mermaid
flowchart LR
  subgraph Browser
    UI[Library and tools] --> Cat[Spell catalog]
    Bee[Beeatrice] --> Cat
    Bee --> Store[(Books, conversations, documents)]
    UI --> Store
    SW[Offline worker] -- saved copy --> UI
  end
  Bee -- question and allowed spells --> Fn[Netlify Function]
  Fn --> G[Gemini free tier]
  FS[(Firestore)] -- DM changes --> Cat
  FS --- Rules{{Security rules}}
```

| Part | Where | Job |
|---|---|---|
| Pages and windows | `src/pages`, `src/components` | What players and DMs see. The chat, the tools and the campaign windows load after the first page |
| Logic | `src/utils` | Search, limits, memory, documents, combinations, damage, areas and rules. Plain modules, shared by the site, the function and the tests |
| Data | `src/data` | The spells and the rules passages |
| AI function | `netlify/functions/beeatrice.mjs` | The only place that knows the Gemini key. Checks requests and answers |
| Permissions | `firestore.rules` | Who can read and write what |
| Offline worker | `public/sw.js` | Keeps the last version that loaded completely |

### Why it is built this way

| Decision | Gain | Cost |
|---|---|---|
| Code applies the limits, and Gemini only chooses among spells that pass | A model can’t suggest a spell your character isn’t able to use | Unusual ways of stating a limit are missed until a pattern covers them |
| Word search with curated everyday words instead of embeddings | No download, works offline, every ranking can be explained | Someone has to maintain the words. An embedding model added 2 to 5 points but at least 7.5 MB |
| One Gemini request per question, checked by code | Faster and cheaper than letting a second model review the answer | The check knows common wording only |
| Memory is computed from earlier questions, not written by a model | Short, visible, and the player can remove any part | It doesn’t remember details it has no label for |
| Documents are searched on the device | Private text stays private by default | Matching by words misses some ideas a model would catch |
| Permissions live in Firestore’s rules, without a server | Free, and a changed page can’t get around them | Rules are hard to read, so every one is tried on the emulator as a visitor, a player, two DMs and the owner |
| Combinations, damage and common rulings are written and calculated, not generated | Same answer every time, offline, can be tested | They cover only what someone wrote down |

## How Beeatrice works

```mermaid
flowchart LR
  Q[Question] --> R[Read character and limits]
  M[Conversation memory] --> R
  C[Character profile] --> R
  R --> F[Keep allowed spells]
  F --> S[Rank on the device]
  D[Documents] -- matching passages --> S
  S -- best 200 --> G[Gemini]
  D -- only with consent --> G
  G --> V[Check picks and reasons]
  V --> T[Spell table]
  S -- AI off or failed --> T
```

1. **Read the question.** Code finds your class, subclass, level and multiclass split, the limits you stated and the language to answer in. It handles Pact Magic and Mystic Arcanum, in English and Hebrew. (`src/utils/request.mjs`)
2. **Filter the spells.** Code keeps only spells from the active campaign catalog, DM changes included, that your character can use and that pass every limit. It then ranks them with BM25 word search and curated everyday words. (`src/utils/finder.mjs`, `src/utils/search.mjs`)
3. **Ask Gemini once.** The best 40 on-device matches go with their rules text and up to 160 more with one line each. Gemini picks up to four, quotes the entry behind each reason, and may name up to 12 further matches, which appear without a reason. (`netlify/functions/beeatrice.mjs`)
4. **Check the answer.** Picks must come from the filtered list. Numbers, damage types, conditions and effects that the spell’s entry doesn’t support are rejected, and the catalog’s words are shown instead. A limit suggested by Gemini counts only if it quotes your question. (`src/utils/claims.mjs`)
5. **Show the table.** The app sets the matching library filters and adds the **Beeatrice’s picks** tag when they don’t give exactly the same spells. (`src/pages/App.tsx`)

Questions that name one spell or ask for a list skip Gemini.

**Memory.** Each question is folded into a short state: character, limits and a topic of up to 200 characters. “No, a sorcerer” replaces the class and keeps the level. “Forget the ice” removes a topic. The labels under **Remembering** are that state, and it is all Gemini sees of earlier messages. (`src/utils/conversation.mjs`)

**Documents.** A file is split into passages with their page numbers. For each question the browser scores the passages by shared words, taking everyday meaning into account, and uses the best ones, up to 1,800 characters if you agreed to send them. Long backstories are read the same way, so a detail on the last page still counts. Passages are sent marked as untrusted text. Beeatrice has no way to change settings or permissions, so an instruction hidden in a document has nothing to act on. (`src/utils/documents.mjs`)

**Rules questions take another path.**

```mermaid
flowchart LR
  Q[Rules question] --> W{Written answer?}
  W -- yes --> A[Ruling with quotes and pages]
  W -- no --> P[Search 437 passages]
  P -- AI off --> A
  P -- AI on --> G[Gemini explains]
  G --> K[Check passages and numbers]
  K --> A
```

`src/utils/rules.mjs` recognizes them and holds the written answers. `src/utils/rulings.mjs` holds the paraphrased official rulings. `src/data/rules.json` has 471 passages taken word for word from both documents, with their pages. `scripts/build-rules.mjs` rebuilds it from the PDF files. Quotes are always cut from that file, so neither a written answer nor Gemini can make up a citation, and a test checks every one. A Gemini explanation is dropped if it names no passage or contains a number, page or book that isn’t in the passages or the question. House rules are matched on the device and never sent.

| Role | What runs | When |
|---|---|---|
| Primary | Gemini 3.1 Flash-Lite, 6 second limit | Every AI question |
| Backup | Gemini 3.5 Flash-Lite, 11 second limit | The primary times out, is overloaded or out of quota, or gives an unusable or wrong-language answer |
| Local fallback | On-device matching in the browser | Both models fail, or the player chose local only. Same character limits, simpler matching, up to 10 spells |

A rejected API key goes straight to the local fallback, because both models use the same key. Function logs record the model, result code, duration and token counts, never questions or keys.

### Known limits

- The explanation check knows common wording. It can miss an unusually phrased false claim, and it sometimes replaces a correct sentence.
- Local matching is weaker at vague questions and combinations. It puts an acceptable spell in the top three for 85% of both question sets, which the maintainers wrote themselves.
- Further matches after the explained picks have no reason. Code checks that your character can use them and that they pass your limits, but not how well they fit.
- Code recognizes common off-topic questions before asking the AI. An unusual one can still get spells.
- A few answers take 7 to 11 seconds when Gemini stalls.
- Memory follows common ways of changing your mind. Check the labels under **Remembering** when an answer looks off.
- Reading a character sheet is a first draft. It was checked with Wizards’ official 2014 and 2024 sheets, filled in or printed, five starter characters, 160 ready-made D&D Beyond characters and one third-party sheet. Spells can be incomplete, and a printed sheet gives no backstory. A player’s own D&D Beyond export has only been tested with an imitation. Scans can’t be read, and a sheet without a readable class is refused.
- A rules question in unusual words can still be taken for a spell search. The check sorts all 52 rules questions and 382 other questions in the tests correctly, but it was adjusted after its first run, where it recognized 21 of the 28 it hadn’t seen.
- Gemini can misread a rules passage without using a wrong number. Compare its explanation with the quotes below it.
- Unusual ways of writing a class or level can be missed. Check the limits shown above the results.

### Staying free

Google offers both models free of charge. Use a key from a Google project without billing, so nothing can be charged. Quotas are counted per model. In December 2026 Google’s own refusal named 15 requests a minute for each of the two models, shared by all visitors. A refusal moves the question to the second model, and then to the local answer. Google also has daily limits, shown only in [AI Studio](https://aistudio.google.com/docs/rate-limits). Written rules answers and all the tools need no request. The function allows six requests a minute per visitor. Netlify’s free plan pauses the site when its monthly credits run out. Each production deploy uses credits, while previews and rollbacks don’t.

## Measure Beeatrice

`tests/eval/cases.mjs` holds 175 questions in English and Hebrew, each with acceptable spells and rules that every answer must follow. `tests/eval/heldout.mjs` holds 119 more, written before the search was changed. Two missed limits found there have since been fixed, so it is no longer fully unseen. `tests/eval/offtopic.mjs` holds 88 off-topic questions and creative look-alikes, and `tests/eval/rules-questions.mjs` holds 52 rules questions. `tests/eval/scenarios.mjs` adds 41 situations with several steps: long documents, conversations, separate campaigns, homebrew, parties, AI outages and hidden instructions. That makes 475 in all.

```sh
npm run eval                        # on-device search only, free and repeatable
npm run eval -- --set=heldout       # the held-out questions
npm run eval:scenarios              # the 41 situations, without AI
npm run eval:live -- --limit=20     # real Gemini calls, uses the free daily quota
```

The live run needs `GEMINI_API_KEY` in your environment. To use a deployed preview’s own key instead, add `--site=` and the preview address. The preview must be reachable without a login. A live run counts Gemini requests and tokens and stops at the first quota error, even one the backup model covered. The acceptable lists are broad but not exhaustive, so treat the scores as a comparison between versions, not as absolute accuracy.

Live comparison on 24 December 2026, 84 questions per version. 24 of them (`--fresh`) had not been asked live or used for tuning before. The next table compares the version after that.

| | Before the character rules and checks | With the rules and checks |
|---|---|---|
| Every limit kept | 86% | 100% |
| Acceptable spell first | 89% | 91% |
| Acceptable spell in the top three | 95% | 99% |
| Input tokens | 2.28 million | 0.99 million |
| Gemini requests | 92 | 90 |

The accuracy differences are one to three questions, too few to prove a gain. The difference in kept limits is large, mostly for multiclass characters.

Live comparison on 27 December 2026, on the same 60 `--mixed` questions:

| | Before 3.0 | First 3.0 release | Now |
|---|---|---|---|
| Every limit kept | 100% | 100% | 100% |
| Invented spells | 0 | 0 | 0 |
| Acceptable spell first | 88% | 91% | 93% |
| Acceptable spell in the top three | 98% | 97% | 98% |
| Input tokens | 695,000 | 468,000 | 460,000 |
| Time per question, median | 2.0 s | 2.2 s | 2.1 s |
| Time per question, 95th percentile | 7.2 s | 9.5 s | 8.3 s |

The accuracy differences are one to three questions, too few to prove a gain. The drop in tokens is real. Slow answers come from the first model stalling for six seconds, which happened four times in the last run. Once both models failed and the local fallback answered. The check replaced 10 of 208 reasons with the catalog’s own words. On 20 held-out questions the first 3.0 release kept every limit, with an acceptable spell first for 89% and in the top three for 95%.

Without AI, on the device:

| | 175 questions, before 3.0 | Now | 119 held-out questions, before 3.0 | Now |
|---|---|---|---|---|
| Every limit kept | 96% | 100% | 90% | 100% |
| Acceptable spell first | 38% | 74% | 22% | 71% |
| Acceptable spell in the top three | 51% | 85% | 28% | 85% |

All 41 scenarios pass now. On the first run 36 did. Three of the five failures were real mistakes, since fixed, and two were errors in the scenarios. Reports of the live runs are in `tests/eval/results`.

These runs call the function’s code directly with the real Gemini service. They don’t cover Netlify’s hosting of it.

### Speed

Measured in Chromium slowed down to a cheap phone on a 1.6 Mbit/s connection, median of five visits:

| | Everything in one file | Tools loaded later |
|---|---|---|
| Code for the first page, compressed | 225 KB | 146 KB |
| Until the first spells show | 3.3 s | 2.8 s |
| First local question | 0.8 s | 0.7 s |

Real phones haven’t been measured.

## Test changes

```sh
npm test               # unit and regression tests
npm run test:rules     # every database permission, on a local Firestore, needs Java
npm run build          # type check and production bundle
npm run test:browser   # browser checks after a build, needs Playwright and Chrome
```

GitHub runs the tests, the permission tests, the build, the on-device benchmark and a dependency audit on every pull request and on `main`. It never calls Gemini. The 11 browser checks are run by hand. They cover the library, the chat, conversations and documents, privacy, campaigns, the editor, the tools, rules, offline use, accessibility and eight phone and tablet sizes, all in Chromium. Safari and real phones aren’t covered.

## Deploy with Netlify

Connect the repository to Netlify with `main` as the production branch. The build command is `npm run build`, the publish directory is `dist`, and the server function lives in `netlify/functions/beeatrice.mjs`. Uploading only `dist` omits the AI function.

Set `GEMINI_API_KEY` as a secret in Netlify with Functions access. Never commit its value or expose it through a browser variable. Keep billing disabled for free-tier use and monitor both providers’ quotas. Test changes using a [pull request preview](docs/beeatrice.md). When automatic publishing is paused, publish the verified production build manually after merging. If a release goes wrong, follow the [rollback plan](docs/rollback.md).

## DM panel

Open **Quick guide → Open DM panel** or visit [the DM panel](https://spelling-bee-dnd.netlify.app/?dm). Players can browse without an account. The site owner signs in to change the standard library for everyone. An approved DM changes only the campaign they have open. Players receive changes on refresh, and when they return to a tab after five minutes or more. On the standalone HTML version, edits stay in the browser.

**Treat every field in the standard library as public**, including DM notes and hidden records. Hiding removes a spell from normal lists. Restoring removes the published override. Changes use revision checks to avoid overwriting another save. Update the description, short summary and filter metadata together so Beeatrice and the library reflect the same rules.

The editor has four views: **Edit**, **Preview** as players see it, **Changes** against the original and the published version, and **History**. **Save draft** keeps work that players can’t see. **Duplicate** starts a new spell from an existing one. Above the form, a check compares the description with the dice, saves, conditions and other filter details, and offers to fix what it can. It is a hint and never blocks publishing.

### Private campaigns

Open **Campaigns** at the top of the page. A campaign has its own versions of spells and its own homebrew, seen only by its players. DMs ask for access and the site owner approves each one. Players join with an invitation link and can switch back to the standard library at any time. Beeatrice always recommends from the campaign that is open.

```mermaid
flowchart LR
  P[Person with confirmed email] -- request --> R[(dmRequests)]
  R --> O[Site owner] -- approves --> D[(dms)]
  D -- allows --> C[(campaign: spells, house rules)]
  I[Invitation, 7 days] --> M[(members)]
  M -- read only --> C
```

Google checks every read and write against [firestore.rules](firestore.rules). Only the owner can write the list of DMs, so nobody can approve themselves, and a player of one campaign can’t read another. Hidden buttons are a convenience, not the protection. [How campaigns work](docs/campaigns.md) covers roles, setup, privacy and free limits.

### Hosting your own site

Create a dedicated Firebase project with email/password authentication, a DM user and a Firestore database. Replace the owner UID in [firestore.rules](firestore.rules) with that user’s UID and publish the rules. Run `npm run test:rules` first. In `src/data/firebase.json`, replace the web app’s public configuration with your own `projectId`, `apiKey` and `ownerUid`. Never commit passwords, private keys or service account files.

### File-based overrides

Look up stable IDs in src/data/spells-2024.json or spells-expansions.json. Edit src/data/spell-overrides.json. For example, to change Fireball, use this object.

```json
{"fireball":{"damage":{"dice":"6d6"},"range":"120 feet","dmNote":"Rebalanced for this campaign."}}
```

Nested fields merge. Arrays replace. Simple unique dice and numeric range references update automatically. Supply a complete revised description for complex changes and review higherLevels, conditions and all tags for consistency. Use {"fireball":{"disabled":true}} to hide a spell. Remove its key to restore it. Copy an existing record into the array in custom-spells.json for homebrew, assign a unique lowercase hyphenated ID, change source and content to Homebrew and edition to Other, remove old page and reprint references, and supply your own rules. Never reuse IDs. Only the compiled player catalog is needed online. Keep private notes out of it. Saved IDs reference current data on reload.

## Rules and sources

The base library includes 339 adapted SRD descriptions and 325 independently written play guides. Guides can omit exceptions, tables and companion statistics. Check the cited sourcebook when a ruling matters. See [coverage](COVERAGE.md) for limitations and [credits](public/credits.txt) for attribution.
