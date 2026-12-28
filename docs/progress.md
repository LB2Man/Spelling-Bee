# Spelling Bee progress

Read this first when continuing the work. It records what is done, what is left and why things are the way they are. The full briefs are Yoni’s “Spelling Bee 3.0” and “3.1” texts. Update this file in the same commit as the work.

## Version 3.1

The aim: more intelligence behind the scenes, less complexity on the screen.

| Part | State |
|---|---|
| Combination engine: 131 ideas for 328 spells, one card per idea | Done. See [combos](combos.md) |
| Combo Finder and Party Synergy, new windows | Done |
| Rules Assistant: source order, official rulings, own window | Done |
| Simpler Playground, area map, chat, characters and filters | Done |
| Shared characters and links between the tools | Done |
| Quality check before the merge | Done, 28 December 2026. See below |
| Merge and publish | Approved and merged on 28 December 2026. Yoni publishes the deploy by hand in Netlify |

### What the quality check found

- **Combinations.** The 2,112 pairs and trios came from 131 ideas. They are now folded into one card per idea. Every written pair and trio was read again, and samples of every rule.
- **Character sheets.** Of 160 real D&D Beyond characters only one was read correctly. Now class, level, abilities and species are right in all 160. `boxes.mjs` reads printed sheets by position. The files themselves belong to Wizards and aren’t in the repository.
- **Rules.** Passages that only came close were presented as the answer. Nine topics and 27 weapon, armor and inspiration passages were added. All 70 links to the two compendiums were compared with their text.
- **Gemini.** The benchmark stopped at 15 requests a minute, the free limit for each model. It wasn’t the daily limit.
- **Saved data.** Books, conversations, characters, documents and a party made in 3.0 were opened in 3.1 and again in 3.0. Nothing changed.

## Version 3.0

All of it is live since 27 December 2026.

| Phase | State |
|---|---|
| 1. Audit and baselines | Done |
| 2. Relevance, local search, speed, validation | Done. Compared with the earlier version on live Gemini |
| 3. Conversational memory | Done |
| 4. Documents, backstories, character profiles | Done, except text recognition for scanned PDFs |
| 5. Advanced filters and metadata | Done |
| 6. Spell comparison | Done |
| 7. Design, accessibility, offline | Done. The Tools menu came with phase 10, and phase 11 added the playground to it |
| 8. Roles, DM approval, campaign isolation | Done. The new Firestore rules are published |
| 9. Spell editor and homebrew | Done |
| 10. Combo Finder and Party Synergy | Done |
| 11. Spell Playground | Done |
| 12. Rules Assistant | Done |
| 13. Full regression and documentation | Done, except checks on real phones |

## Rules for this work

- It must stay free: no billing, no paid services, Firebase on the Spark plan, few production deploys on Netlify.
- Nothing merges to `main` without Yoni’s approval. Use pull request previews.
- Don’t weaken a safety check to raise a benchmark score.
- Don’t build character sheets, combat, initiative, slot or rest tracking.
- `bee:books`, `bee:finder:v1`, spell links, filter links and the `spellChanges` collection must keep working.

## Measured results

On-device search, no AI, 27 December 2026. The tuning set is the original 175 questions. The held-out set is 119 new questions written before the search was changed.

| | Tuning, before | Tuning, now | Held-out, before | Held-out, now |
|---|---|---|---|---|
| Acceptable spell first | 38% | 74% | 22% | 71% |
| Acceptable spell in the top three | 51% | 85% | 28% | 85% |
| No answer | 19% | 1% | 24% | 2% |
| Stated limits kept | 96% | 100% | 90% | 100% |
| Off-topic declined | 17% | 100% | 30% | 100% |

Phase 10 taught local search to suggest partners for a spell named in the question. That moved the 10 combo questions of the tuning set from 50% to 90% in the top three. The held-out set didn’t change.

Read these with care. The same author wrote the held-out questions and the curated search words, so real questions will score lower. Two missed limits in the held-out set were fixed after they were seen. Off-topic questions are recognized by patterns in `topic.mjs`, checked with 44 off-topic questions and 44 creative look-alikes (`tests/eval/offtopic.mjs`): all were sorted correctly, but the same author wrote both. A question takes about 70 ms (95th percentile under 100 ms) in Node on a development machine, most of it building the index, which the browser keeps after the first question. Phones haven’t been measured.

Gemini now receives up to 200 spells instead of up to 664. In the benchmark those 200 always include an acceptable spell. They hold 90% of all acceptable spells on the tuning set and 77% on the held-out set. The largest request fell from under 95 KB to under 55 KB. The live comparisons are in the README, with reports `v3-mixed`, `v3-heldout` and `v3-final`.

Phase 13 added 41 scenarios (`npm run eval:scenarios`), which found three mistakes: “Prepared:” in a character sheet wasn’t read as a spell list, correcting the class dropped the level, and “nothing with fire” still suggested fire. It also moved the chat and the larger tools out of the first download, which brought the first spells on a slow phone from 3.3 to 2.8 seconds.

## Decisions

- **BM25 with curated words instead of embeddings.** A small static embedding model (7.5 MB or more) was tried with BM25. It added about 2 to 5 points to the top three on both sets, and alone it did worse. That didn’t justify the download on a phone.
- **Memory is computed, not generated.** Code folds earlier questions into a character, limits and a topic of up to 200 characters. Only that summary is sent. The player sees the character and limits as labels and can remove them.
- **Documents stay on the device.** Text is split into passages and matched locally. With the player’s consent, which ends with a new document, another character or a new conversation, up to 1,800 characters of matching passages are sent, marked as untrusted data. Beeatrice can’t change settings or permissions, so instructions hidden in a document have nothing to act on.
- **Private text doesn’t steer what Gemini sees.** Without consent, a question about the story alone is answered locally, and other questions are ranked as if there were no story, because the order of the offered spells would hint at it. `tests/privacy-browser.cjs` watches every request.
- **A chosen character replaces the one described earlier** in a conversation. A later message can still correct it.
- **The service worker replaces its saved page only after the new one has loaded its files**, so a failed release or a hotel login page can’t break offline use.
- **Recently viewed, but no pins.** The last eight opened spells are one tap away. Spellbooks already do what pins would.
- **No feedback buttons.** There is nowhere private and free to send them, and a button that does nothing is worse than none.
- **Story ideas are labelled as appearance only.** A line that mentions numbers, damage, saves or bonuses is dropped.
- **A character links to a spellbook** instead of copying its spells. The model has a version number for the future character sheet (`src/utils/character.mjs`).
- **pdf.js loads only when a PDF is opened.** The standalone HTML file leaves it out and asks for pasted text. DOCX needs one XML file from a ZIP, so a few lines replace a library.
- **Targets are read from the rules text.** The filter says so, and “Not stated” marks spells whose text isn’t clear.

- **Rules before interface.** Every permission is in `firestore.rules` and tested in `tests/rules`. A DM’s role is a record only the owner can write, so no server code or custom claims are needed.
- **Campaigns restart the page** when switched. That is simpler to trust than clearing every piece of state by hand.
- **Players need an account to join a campaign.** Anonymous sign-in would lose the campaign with the browser’s data, and a DM couldn’t remove someone reliably.
- **The consistency check hints and never blocks.** `check.mjs` raises a remark on about 14 of the 664 library spells, so a remark usually means something.
- **An old version goes into the editor, not straight to players.** Publishing it is a normal save with the same conflict check.
- **Combinations come from written rules, not AI.** The same spells always give the same answer, offline and for free. Each recipe carries its own rule text and limits. A spell that a DM changed counts only while its text still supports the recipe.
- **A party is a list on this device.** Members are entered, taken from saved characters or read from a sheet. The JSON file that friends could exchange in 3.0 is gone, because nobody should need to know what that is. Characters can still move to another device through a file, folded away in the character form.
- **A sheet never joins a party unchecked.** What was read opens in the same form as a member entered by hand, with a note about what is missing.
- **Party advice counts only spells a member has.** A class alone says nothing. Questions with “could” or “learn” look at the whole class list and say so.
- **2024 first, and one edition per answer.** 2014 answers a question only when it is asked for, or when the 2024 text has nothing on it. The answer then says so.
- **Pages only where the text is.** The free documents’ pages are checked by a test. The handbook’s own pages can’t be checked here, so the answer names its section.
- **Only the Sage Advice Compendium counts as an official clarification.** It says itself that what staff write elsewhere is advice. The rulings are short paraphrases with the address of each original.
- **Gemini can’t name an authority.** An explanation that mentions a book, a page or a designer that isn’t in its passages is dropped.
- **Exact chances instead of simulated rolls.** `damage.mjs` adds up distributions, so results never wobble and tests can compare them with hand calculations. A test also checks that the lowest slot of every hand-written entry matches the library.
- **Refuse rather than guess.** Spells whose damage depends on the DM, a random table or another attack are refused or marked.
- **Rules answers are written by hand first.** 38 topics have a reviewed answer for each edition, and each one names the passages it rests on. The AI explains only what isn’t covered, or translates the written answer into Hebrew.
- **Quotes come from a file, never from a model.** `rules.json` is extracted from the two CC BY documents. The model returns passage numbers, and the site shows the text and page.
- **“Not found” isn’t “not allowed”.** The free documents leave rules out. One example is the 2014 rule on stacking the same spell, and the answer says so.
- **Rules questions stay out of conversation memory**, so “Can I cast while grappled?” doesn’t turn later suggestions into escapes.
- **Larger parts load after the first page.** `later()` in `src/components/Later.tsx` shows a reload message if a file is gone after a release. The offline worker is told about the files only after all parts have loaded, so offline use still covers everything. The standalone HTML has its own build with everything in one file.
- **Wishes about damage are a soft filter.** “Big damage” and “without killing them” narrow the on-device answer, but never to nothing, and Gemini reads the sentence itself.
- **A file attached before the saved conversations are read waits for them.** Loading used to overwrite it.
- **Tool windows space their own blocks.** Their styles start with `.editor.tool`, because the library has its own `.chips`, and the order in which style files load would otherwise decide the spacing. `tests/tools-browser.cjs` fails when blocks touch or controls overlap.
- **The area map has no turns, health or movement.** That keeps it out of combat tracking.

## Next steps

1. Merge the 3.1 pull requests in order with merge commits, with `[skip netlify]` on all but the last. Then publish one production deploy. The Firestore rules don’t change.
2. Check the live site: a combination, a party, a rules question with its source and an existing spellbook.
3. Try a DM request and an invitation with real accounts. The tests use the emulator and a simulated sign-in service, so confirmation emails are untested.
4. Try Safari and a real iPhone.
5. Text recognition for scans and photos (tesseract.js) needs a download of several megabytes. Offered to Yoni, not decided.
