# Rollback plan

Roll back if the site doesn’t load, spellbooks or the DM panel break, or Beeatrice returns errors instead of either AI or local answers. A notice that AI is busy with local matches below it is normal and needs no rollback.

## 1. Restore the site (about a minute, no credits)

1. In Netlify, open **spelling-bee-dnd → Deploys**.
2. Open the last good production deploy. Before the Beeatrice rework, that is the one for commit `de7679f`.
3. Select **Publish deploy**. This restores the site and its function together.
4. Lock the restored deploy, so that a later push doesn’t replace it.

Spellbooks stay in each player’s browser and DM changes stay in Firebase, so neither is affected. Reload the page and ask Beeatrice one question to confirm.

## 2. Undo the code

Revert the two merge commits on `main`, newest first, through a pull request:

```sh
git revert -m 1 <merge commit of pull request 4>
git revert -m 1 <merge commit of pull request 3>
```

To drop only the rework, revert pull request 4 and keep 3. Don’t force-push `main`. Unlock deploys once the fix is live.

## If only the AI is a problem

Remove `GEMINI_API_KEY` from Netlify and redeploy. Beeatrice then answers from the local fallback and the rest of the site is unchanged. Do the same, and delete the key in Google AI Studio, if the key is ever exposed. Never turn on billing to fix a quota error. Quotas reset on their own.
