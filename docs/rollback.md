# Rollback plan

Roll back if the site doesn’t load, spellbooks or the DM panel break, or Beeatrice returns errors instead of either AI or local answers. A notice that AI is busy with local matches below it is normal and needs no rollback.

## 1. Restore the site (about a minute, no credits)

1. In Netlify, open **spelling-bee-dnd → Deploys**.
2. Open the last good production deploy. Before answers opened in the spell table, that is the one for commit `887e4e5`. Before the whole Beeatrice rework, it is `de7679f`.
3. Select **Publish deploy**. This restores the site and its function together.
4. Lock the restored deploy, so that a later push doesn’t replace it.

Spellbooks stay in each player’s browser and DM changes stay in Firebase, so neither is affected. Conversations, characters and documents stay in the browser too, and the earlier version ignores them. The offline worker always asks the network for the page first, so players get the restored version on their next visit. Reload the page and ask Beeatrice one question to confirm.

## 2. Undo the code

Revert the merge commits on `main`, newest first, through a pull request:

```sh
git revert -m 1 bbe8f73   # pull request 5, answers in the table
git revert -m 1 887e4e5   # pull request 4, one checked request
git revert -m 1 1d95ffa   # pull request 3, reliability and benchmark
```

To drop only the table view, stop after the first command. To drop the rework too but keep the reliability fixes, stop after the second. Don’t force-push `main`. Unlock deploys once the fix is live.

## If only the AI is a problem

Remove `GEMINI_API_KEY` from Netlify and redeploy. Beeatrice then answers from the local fallback and the rest of the site is unchanged. Do the same, and delete the key in Google AI Studio, if the key is ever exposed. Never turn on billing to fix a quota error. Quotas reset on their own.
