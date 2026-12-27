# Campaigns and DMs

Anyone can use the library, spellbooks and Beeatrice without an account. Accounts exist only for private campaigns. Every permission is decided by [firestore.rules](../firestore.rules) on Google’s side. Hiding a button is never the protection.

## Turn it on

The new rules allow everything the old ones did, so publish them **before** the site goes live. The current site keeps working with them.

1. Open the Firebase console → **spelling-bee-dnd-88cf3** → **Firestore Database** → **Rules**.
2. Copy the current rules somewhere safe. They are also in this repository’s history.
3. Replace them with the whole content of [firestore.rules](../firestore.rules) and select **Publish**.
4. In **Authentication** → **Settings** → **Authorized domains**, check that `spelling-bee-dnd.netlify.app` is listed.
5. In **Authentication** → **Sign-in method**, only **Email/Password** should be on. New accounts must be allowed, because players and DMs create their own.

Until the rules are published, the Campaigns window says that you don’t have access, and everything else works. To go back, publish the old rules. Campaign data then stays stored but nobody can read it.

## Who can do what

| | Player | Approved DM | Site owner |
|---|---|---|---|
| Read the standard library | Yes, without an account | Yes | Yes |
| Change the standard library | No | No | Yes |
| Create a campaign | No | Yes | Yes |
| Read a campaign’s spells and house rules | Members | Their own | All |
| Change a campaign’s spells, invite and remove players | No | Their own | All |
| Read a campaign’s drafts and private notes | No | Their own | No, only in the Firebase console |
| Approve, reject and withdraw DMs, close campaigns, read reports | No | No | Yes |

- **Approval.** A person confirms their email and sends a request. Only the owner can write the list of DMs, so nobody can approve themselves. Withdrawing access stops the DM at once. Their players can keep reading the campaign unless the owner closes it.
- **Invitations.** A link holds a random 16-character code that works for seven days. Only the DM can read or replace it. Removing a player also blocks them from using a link again until the DM lets them back in.
- **Isolation.** Campaign spells sit on top of the standard library, only for that campaign. Switching campaigns restarts the page. Conversations with Beeatrice belong to the campaign they started in. Leaving, being removed or signing out deletes the saved copy from the browser.
- **Conflicts.** Every save names the version it started from. If someone saved in between, nothing is overwritten.

## Moving your own changes

Your published changes stay where they are, visible to everyone. If some belong to one campaign, create the campaign, open **Manage → Copy them here**, and check it. Then use **Restore original** in the DM panel’s standard library for each one that others shouldn’t see. Nothing is moved or deleted by itself.

## What is stored

| Collection | Holds | Readable by |
|---|---|---|
| `spellChanges` | The owner’s published changes, as before | Everyone |
| `spellHistory`, `spellDrafts` | The owner’s history and drafts | Owner |
| `dmRequests`, `dms` | Requests and approved DMs, with name and email | Owner, and each person their own |
| `players` | The campaigns a person joined | That person |
| `campaigns` | Name, DM name, house rules | Members, its DM, owner |
| `campaigns/…/spells` | Its spells | Members, its DM, owner |
| `campaigns/…/members`, `invites`, `blocked`, `history` | Who plays, and past versions | Its DM, owner |
| `campaigns/…/drafts`, `notes` | Drafts and private notes | Its DM |
| `reports` | Spells reported by members | Owner |

A sign-in is kept in the browser, like Firebase’s own library does, unless “Stay signed in” is off. Deleting an account removes its memberships, its list of campaigns and its open request.

## Free limits

Firebase’s free Spark plan allows 50,000 reads and 20,000 writes a day, and stops instead of charging. Opening a campaign reads one record per changed spell plus a few for the permission checks. A campaign with 40 changed spells can be opened about 1,000 times a day. When the limit is used up, players see their last saved copy.

## Test the rules

`npm run test:rules` starts Google’s Firestore emulator with this repository’s rules and tries every permission as a visitor, a player, two DMs and the owner. It needs Java and downloads the emulator once. `node tests/campaigns-browser.cjs` then plays the whole story in real browsers against the same rules. Neither touches the real project.
