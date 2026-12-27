# Spelling Bee 3.0 progress

Read this first when continuing the work. It records what is done, what is left and why things are the way they are. The full brief is Yoni’s “Spelling Bee 3.0” text. Update this file in the same commit as the work.

| Phase | State |
|---|---|
| 1. Audit and baselines | Done |
| 2. Relevance, local search, speed, validation | Done on the device. The live Gemini run is still to do |
| 3. Conversational memory | Done |
| 4. Documents, backstories, character profiles | Done, except text recognition for scanned PDFs |
| 5. Advanced filters and metadata | Done |
| 6. Spell comparison | Done |
| 7. Design, accessibility, offline | Started: school colors, installable site, offline library, full-screen chat on phones |
| 8. Roles, DM approval, campaign isolation | Not started. Needs the owner to publish Firestore rules |
| 9. Spell editor and homebrew | Not started |
| 10. Combo Finder and Party Synergy | Not started |
| 11. Spell Playground | Not started. `average()` in `metadata.mjs` is the start of the dice math |
| 12. Rules Assistant | Not started |
| 13. Full regression and documentation | Not started |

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
| Acceptable spell first | 38% | 70% | 22% | 71% |
| Acceptable spell in the top three | 51% | 81% | 28% | 85% |
| No answer | 19% | 1% | 24% | 2% |
| Stated limits kept | 96% | 98% | 90% | 97% |
| Off-topic declined | 17% | 33% | 30% | 10% |

Read these with care. The same author wrote the held-out questions and the curated search words, so real questions will score lower. Declining off-topic questions got worse on the held-out set. A question takes about 70 ms (95th percentile under 100 ms) in Node on a development machine, most of it building the index, which the browser keeps after the first question. Phones haven’t been measured.

Gemini now receives up to 200 spells instead of up to 664. In the benchmark those 200 always include an acceptable spell. They hold 90% of all acceptable spells on the tuning set and 77% on the held-out set. The largest request fell from under 95 KB to under 55 KB. **The new version has not been tested with live Gemini.** The results in `tests/eval/results` are for the earlier version.

## Decisions

- **BM25 with curated words instead of embeddings.** A small static embedding model (7.5 MB or more) was tried with BM25. It added about 2 to 5 points to the top three on both sets, and alone it did worse. That didn’t justify the download on a phone.
- **Memory is computed, not generated.** Code folds earlier questions into a character, limits and a topic of up to 200 characters. Only that summary is sent. The player sees the character and limits as labels and can remove them.
- **Documents stay on the device.** Text is split into passages and matched locally. With the player’s consent for that conversation, up to 1,800 characters of matching passages are sent, marked as untrusted data. Beeatrice can’t change settings or permissions, so instructions hidden in a document have nothing to act on.
- **Story ideas are labelled as appearance only.** A line that mentions numbers, damage, saves or bonuses is dropped.
- **A character links to a spellbook** instead of copying its spells. The model has a version number for the future character sheet (`src/utils/character.mjs`).
- **pdf.js loads only when a PDF is opened.** The standalone HTML file leaves it out and asks for pasted text. DOCX needs one XML file from a ZIP, so a few lines replace a library.
- **Targets are read from the rules text.** The filter says so, and “Not stated” marks spells whose text isn’t clear.

## Next steps

1. Run a small live benchmark against the preview. The preview needs its Netlify login turned off for the run: `npm run eval:live -- --set=heldout --limit=20 --site=<preview address>`.
2. Finish phase 7: accessibility pass, scroll position, recently viewed and pinned spells if they earn their place.
3. Phase 8: write rules and tests for the Firestore emulator before any interface. Keep `spellChanges` public and untouched, and store campaigns, members, drafts and private notes in new collections.
4. Text recognition for scans (tesseract.js) needs a download of several megabytes. Decide after seeing whether players upload scans.
