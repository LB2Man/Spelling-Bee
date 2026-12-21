# Spelling Bee

Open the standalone HTML file in Chrome to play locally. Export books before changing browsers, files or domains. On the hosted site share individual spells with Copy spell link or use the chain icon to share a filter. Books and prepared spells stay in this browser.

## Publish

Unzip Spelling-Bee-Netlify.zip and drag the folder containing index.html and assets to https://app.netlify.com/drop while signed into the intended account. For later releases upload the new dist folder on that same project's Deploys page. No functions, accounts for players or hosted database are needed. Test before publishing and monitor free usage. For a Git build use npm run build and publish dist. Keep automatic publishing off during development.

## Edit locally

Use Node 22.18 or later in the project directory. Run npm install, then npm run dev. Reload the printed local address after each rebuild. Run npm test and npm run build before uploading dist. To regenerate the standalone file run npm run offline. Optional browser tests use npm install --no-save playwright and npm run test:browser with Chrome installed after building the unmodified project.

## DM changes

Look up stable IDs in src/data/spells-2024.json or spells-expansions.json. Edit src/data/spell-overrides.json. For example, to change Fireball, use this object.

```json
{"fireball":{"damage":{"dice":"6d6"},"range":"120 feet","dmNote":"Rebalanced for this campaign."}}
```

Nested fields merge. Arrays replace. Simple unique dice and numeric range references update automatically. Supply a complete revised description for complex changes and review higherLevels, conditions and all tags for consistency. Use {"fireball":{"disabled":true}} to hide a spell. Remove its key to restore it. Copy an existing record into the array in custom-spells.json for homebrew, assign a unique lowercase hyphenated ID, change source and content to Homebrew and edition to Other, remove old page and reprint references, and supply your own rules. Never reuse IDs. Only the compiled player catalog is needed online. Keep private notes out of it. Saved IDs reference current data on reload.

See COVERAGE.md for limits and public/credits.txt for licenses.

## DM panel

Open Quick guide and choose Open DM panel, or visit /?dm. The standalone HTML and an unconfigured localhost build use a local preview. They store changes only in the browser. On a hosted build without configuration, the panel will not accept edits.

This build is configured for spelling-bee-dnd-88cf3. For a separate installation, use a dedicated Firebase project with email/password authentication. Create the DM user and a default Firestore database in production mode. Replace the existing owner UID in firestore.rules with that Firebase Authentication UID and publish these rules to that project. Test as an anonymous visitor and another signed-in user to confirm both are denied writes. Add the Firebase web app's projectId and public apiKey and the same ownerUid to src/data/firebase.json. Never store a password, private key or service account file in the project. Rebuild and upload dist to the existing Netlify site. After that, the DM publishes individual changes from the panel. Players receive changes on refresh.

All posted data is public, including DM notes and hidden records. Hiding removes a spell from normal lists. Restoring removes the published override. Sign in again after reloading or when the session expires. Changes use revision checks to avoid overwriting another save. Spell text is edited separately from the quick summary and filter metadata. Review all three together.

The catalog includes 339 adapted SRD descriptions and 325 independently written play guides. Guides can omit detailed exceptions, tables and companion statistics. Check cited books. Use your own text for campaign-specific details.
