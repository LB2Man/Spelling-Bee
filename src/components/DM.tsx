import { useEffect, useMemo, useState } from 'react'
import { Dialog } from './Common'
import { Copy, Pencil, Plus, LockKeyhole, ChevronRight } from 'lucide-react'
import { list, options } from '../utils/library'
import { combine, local, ready, publish, readDrafts, saveDraft, type Changes, type RecordEdit } from '../services/campaign'
import { useAccount } from '../services/account'
import { leaveAccount, type Active } from '../services/campaigns'
import { SignIn } from './Account'
import { Checks, Differences, History } from './EditorTools'
import { SpellSheet } from './SpellRows'
import { duplicate } from '../utils/check.mjs'
import type { Spell, Catalog } from '../types'

const fresh = (): Spell => ({
  id: 'homebrew-' + crypto.randomUUID(),
  name: '',
  description: '',
  summary: '',
  content: 'Homebrew',
  source: 'Homebrew',
  edition: 'Other',
  level: 1,
  school: 'Evocation',
  classes: [],
  aliases: [],
  castingTime: 'Action',
  range: '60 feet',
  duration: 'Instantaneous',
  concentration: false,
  ritual: false,
  components: {
    verbal: true,
    somatic: true,
    material: false,
    consumed: false,
    cost: 0,
  },
})
type Tab = 'Edit' | 'Preview' | 'Changes' | 'History'
const split = (t: string) =>
  t
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
export function DM({
  base: standard,
  library,
  updateLibrary,
  failed,
  active,
  updateActive,
  stale,
  campaigns,
}: {
  base: Catalog
  /** The owner’s changes, which everyone sees. */
  library: Changes
  updateLibrary: (v: Changes) => void
  failed: boolean
  /** The campaign being played, whose DM edits only that campaign. */
  active: Active | null
  updateActive: (v: Changes) => void
  /** The campaign on screen is an older copy. */
  stale: boolean
  campaigns: () => void
}) {
  const me = useAccount()
  const runs = !!active && active.campaign.dm === me?.uid
  const [shared, share] = useState(false)
  // The owner can also reach the library that everyone sees while playing in a campaign.
  const inCampaign = runs && !(me?.owner && shared)
  const campaign = inCampaign ? active!.campaign.id : ''
  const changes = inCampaign ? active!.changes : library
  const update = inCampaign ? updateActive : updateLibrary
  const base = useMemo(() => (inCampaign ? combine(standard, library) : standard), [inCampaign, standard, library])
  const inside = local || inCampaign || !!me?.owner
  const [open, show] = useState(() =>
      new URLSearchParams(location.search).has('dm'),
    ),
    [busy, wait] = useState(false)
  const [draft, set] = useState<Spell>(),
    [hidden, hide] = useState(false),
    [query, search] = useState(''),
    [status, filter] = useState('All')
  const [error, fail] = useState(''),
    [notice, tell] = useState(''),
    [confirm, ask] = useState(''),
    [dirty, mark] = useState(false)
  const [revision, version] = useState<string>()
  const [fields, inputs] = useState<Record<string, string>>({})
  const [tab, turn] = useState<Tab>('Edit')
  // Drafts belong to a place, like the published spells.
  const [drafts, setDrafts] = useState<{ place: string; rows: Changes }>({ place: '-', rows: new Map() })
  const [fromDraft, continued] = useState(false)
  const originals = new Map(base.spells.map((s) => [s.id, s]))
  const all = new Map(originals)
  for (const [id, item] of changes) all.set(id, item.spell)
  const kept = drafts.place === campaign ? drafts.rows : new Map<string, RecordEdit>()
  // A draft of a new spell exists nowhere else.
  for (const [id, item] of kept) if (!all.has(id)) all.set(id, item.spell)
  const matches = [...all.values()]
    .filter(
      (s) =>
        s.name.toLowerCase().includes(query.trim().toLowerCase()) &&
        (status === 'All' ||
          (status === 'Hidden'
            ? changes.get(s.id)?.hidden
            : status === 'Custom'
              ? !originals.has(s.id)
              : status === 'Drafts'
                ? kept.has(s.id)
                : changes.has(s.id))),
    )
    .sort(
      (a, b) =>
        Number(b.name.toLowerCase() === query.toLowerCase()) -
          Number(a.name.toLowerCase() === query.toLowerCase()) ||
        a.name.localeCompare(b.name),
    )
  const words = (s: Spell) => ({
    damage: list(s.damage?.type).join(', '),
    savingThrow: list(s.savingThrow).join(', '),
    conditions: list(s.conditions).join(', '),
    attack: list(s.attack).join(', '),
    removes: list(s.removes).join(', '),
  })
  /** Opens the draft if there is one, because that is the work the DM left. */
  function edit(s: Spell, published = false) {
    const record = changes.get(s.id),
      saved = published ? undefined : kept.get(s.id)
    version(record?.version)
    hide(!!(saved || record)?.hidden)
    put(saved?.spell || (published ? record?.spell || originals.get(s.id) || s : s))
    continued(!!saved)
    mark(false)
    fail('')
    tell('')
    ask('')
    turn('Edit')
  }
  function put(s: Spell) {
    set(s)
    inputs(words(s))
  }
  function back() {
    set(undefined)
    ask('')
    mark(false)
    fail('')
  }
  function close() {
    if (busy) return
    if (dirty) {
      ask('Discard and close')
      return
    }
    back()
    show(false)
    tell('')
  }
  function patch(p: Partial<Spell>) {
    set({ ...draft!, ...p })
    mark(true)
    ask('')
    tell('')
  }
  async function run(action: () => Promise<void>) {
    wait(true)
    fail('')
    try {
      await action()
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not save changes.')
    } finally {
      wait(false)
    }
  }
  /** The spell as it would be published, with the comma-separated fields read back. */
  function built(): Spell {
    const s = {
      ...draft!,
      name: draft!.name.trim(),
      damage: { dice: draft!.damage?.dice?.trim(), type: split(fields.damage) },
      savingThrow: split(fields.savingThrow),
      attack: split(fields.attack),
      conditions: split(fields.conditions),
      removes: split(fields.removes),
    }
    if (!s.damage.dice && !s.damage.type.length) delete (s as Spell).damage
    for (const k of ['savingThrow', 'conditions', 'attack', 'removes'] as const)
      if (!s[k].length) delete (s as Spell)[k]
    if (s.description !== originals.get(s.id)?.description)
      s.content = 'Homebrew'
    // These are worked out again for every reader and don't belong in the record.
    delete (s as Spell).original
    delete (s as Spell).modified
    return s
  }
  function keep(id: string, saved: RecordEdit | null) {
    const rows: Changes = new Map(kept)
    if (saved) rows.set(id, saved)
    else rows.delete(id)
    setDrafts({ place: campaign, rows })
  }
  function saveForLater() {
    const s = built()
    if (!s.name) return fail('Give the spell a name first.')
    run(async () => {
      keep(s.id, await saveDraft(s.id, { spell: s, hidden }, kept.get(s.id)?.version, campaign))
      back()
      tell('Draft of ' + s.name + ' saved. Players can’t see it.')
    })
  }
  function dropDraft() {
    const s = draft!
    run(async () => {
      await saveDraft(s.id, null, undefined, campaign)
      keep(s.id, null)
      if (originals.has(s.id) || changes.has(s.id)) edit(s, true)
      else back()
      tell('Draft deleted.')
    })
  }
  useEffect(() => {
    if (!open || !inside || drafts.place === campaign) return
    let current = true
    // Without drafts the editor still works, for example until the owner publishes the new security rules.
    readDrafts(campaign).catch(() => new Map() as Changes).then((rows) => current && setDrafts({ place: campaign, rows }))
    return () => {
      current = false
    }
  })
  function save() {
    if (!draft) return
    const reset = confirm === 'Restore original' || confirm === 'Remove spell'
    const s = built()
    run(async () => {
      const result = await publish(
        s.name || s.id,
        s.id,
        reset ? null : { spell: s, hidden },
        revision,
        campaign,
      )
      const next = new Map(changes)
      if (result) next.set(s.id, result)
      else next.delete(s.id)
      update(next)
      keep(s.id, null)
      back()
      tell(
        s.name +
          (reset
            ? originals.has(s.id)
              ? ' restored.'
              : ' removed.'
            : local
              ? ' saved on this device.'
              : hidden
                ? ' hidden from players.'
                : ' published.'),
      )
    })
  }
  const txt = (key: keyof Spell, name: string, rows = 0, required = false) => {
    const props = {
      'aria-label': name,
      value: String(draft?.[key] ?? ''),
      required,
      onChange: (e: { target: { value: string } }) =>
        patch({ [key]: e.target.value }),
    }
    return (
      <label>
        {name}
        {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
      </label>
    )
  }
  const c = draft?.components
  const toggle = (name: string, val: boolean, change: (v: boolean) => void) => (
    <label key={name} className="tick">
      <input
        type="checkbox"
        checked={val}
        onChange={(e) => change(e.target.checked)}
      />
      {name}
    </label>
  )
  return (
    <>
      <button id="dm-panel" className="dmEntry" onClick={() => show(true)}>
        <LockKeyhole size={15} /> DM panel
      </button>
      {open && (
        <Dialog
          wide={inside}
          title={draft ? draft.name || 'New spell' : 'DM panel'}
          close={close}
        >
          <div className="editor" key={draft?.id || 'library'}>
            {local && (
              <p className="localMode">
                Local preview · Changes stay in this browser.
              </p>
            )}
            {(inCampaign ? stale : failed) ? (
              <p>Campaign changes could not load. Reload before editing.</p>
            ) : !local && !ready ? (
              <p>
                Owner sign-in has not been connected. Publishing is disabled.
              </p>
            ) : !me && !local ? (
              <SignIn>
                <p>Sign in to edit spells. DMs change only their own campaigns.</p>
              </SignIn>
            ) : !inside ? (
              <>
                <p>
                  {active
                    ? 'Only the DM of ' + active.campaign.name + ' can edit its spells.'
                    : 'Open a campaign you run to edit its spells, or ask to become a DM.'}
                </p>
                <button className="btn gold" onClick={() => { close(); campaigns() }}>
                  Open campaigns
                </button>
              </>
            ) : !draft || !c ? (
              <>
                <div className="editBar">
                  <button className="btn gold" onClick={() => edit(fresh())}>
                    <Plus size={16} />
                    New spell
                  </button>
                  {!local && (
                    <button
                      className="btn"
                      onClick={() => {
                        tell('')
                        leaveAccount()
                      }}
                    >
                      Sign out
                    </button>
                  )}
                </div>
                {!local &&
                  (runs && me?.owner ? (
                    <label>
                      Editing
                      <select value={shared ? 'all' : 'campaign'} onChange={(e) => { share(e.target.value === 'all'); tell('') }}>
                        <option value="campaign">{active!.campaign.name}, for its players</option>
                        <option value="all">Standard library, for everyone</option>
                      </select>
                    </label>
                  ) : (
                    <p className="hint">
                      {inCampaign ? 'Changes here reach only the players of ' + active!.campaign.name + '.' : 'Changes here reach everyone who uses the site.'}
                    </p>
                  ))}
                {notice && <p role="status">{notice}</p>}
                <div className="editBar">
                  <input
                    aria-label="Find a spell to edit"
                    placeholder="Find a spell to edit"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <select
                    aria-label="Show spells"
                    value={status}
                    onChange={(e) => filter(e.target.value)}
                  >
                    {['All', 'Edited', 'Custom', 'Hidden', 'Drafts'].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </div>
                <div className="editList" key={status + query}>
                  {matches.map((s) => (
                    <button key={s.id} onClick={() => edit(s)}>
                      <span>{s.name}</span>
                      <small>
                        {kept.has(s.id)
                          ? 'Draft'
                          : changes.get(s.id)?.hidden
                          ? 'Hidden'
                          : changes.has(s.id)
                            ? 'Homebrew'
                            : s.school}
                      </small>
                      <ChevronRight size={15} />
                    </button>
                  ))}
                  {!matches.length && <p>No matching spells.</p>}
                </div>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (
                    ![
                      draft.name,
                      draft.castingTime,
                      draft.range,
                      draft.duration,
                      draft.description,
                      draft.summary,
                    ].every((t) => t?.trim())
                  ) {
                    fail('Complete the spell details and summary first.')
                    return
                  }
                  fail('')
                  ask(
                    local
                      ? 'Save locally'
                      : hidden
                        ? 'Hide from players'
                        : 'Publish changes',
                  )
                }}
              >
                <div className="tabs" role="group" aria-label="Editor view">
                  {(['Edit', 'Preview', ...(originals.has(draft.id) || changes.has(draft.id) ? ['Changes'] : []), ...(revision || originals.has(draft.id) ? ['History'] : [])] as Tab[]).map((name) => (
                    <button key={name} type="button" aria-pressed={tab === name} onClick={() => turn(name)}>
                      {name}
                    </button>
                  ))}
                  {tab === 'Edit' && (
                    <button
                      type="button"
                      className="textButton copySpell"
                      onClick={() => {
                        const copy = duplicate(built(), 'homebrew-' + crypto.randomUUID())
                        version(undefined)
                        hide(false)
                        put(copy)
                        continued(false)
                        mark(true)
                        tell('This is a new spell. The original stays as it is.')
                      }}
                    >
                      <Copy size={15} /> Duplicate
                    </button>
                  )}
                </div>
                {notice && <p role="status">{notice}</p>}
                {fromDraft && tab === 'Edit' && (
                  <p className="localMode">
                    You are editing a draft that players can’t see.{' '}
                    <button type="button" className="textButton" disabled={busy} onClick={dropDraft}>
                      Delete draft
                    </button>
                  </p>
                )}
                {tab === 'Preview' && (
                  <div className="details preview">
                    <SpellSheet s={built()} />
                  </div>
                )}
                {tab === 'Changes' && (
                  <>
                    {originals.has(draft.id) && (
                      <>
                        <h3>Compared with the original</h3>
                        <Differences from={originals.get(draft.id)!} to={built()} labels={['Original', 'In the editor']} />
                      </>
                    )}
                    {changes.has(draft.id) && (
                      <>
                        <h3>Compared with what players see now</h3>
                        <Differences from={changes.get(draft.id)!.spell} to={built()} labels={['Published', 'In the editor']} />
                      </>
                    )}
                  </>
                )}
                {tab === 'History' && (
                  <History
                    id={draft.id}
                    campaign={campaign}
                    spell={built()}
                    use={(v) => {
                      put(v.edit!.spell)
                      hide(v.edit!.hidden)
                      mark(true)
                      turn('Edit')
                      tell('That version is in the editor. Publish it to give it to players.')
                    }}
                  />
                )}
                <fieldset disabled={busy || !!confirm} hidden={tab !== 'Edit'}>
                  <Checks
                    spell={built()}
                    fix={(p) => {
                      const next = { ...built(), ...p }
                      put(next)
                      mark(true)
                    }}
                  />
                  <div className="editGrid">
                    {txt('name', 'Spell name', 0, true)}
                    <label>
                      Level
                      <select
                        value={draft.level}
                        onChange={(e) => patch({ level: +e.target.value })}
                      >
                        {options.Level.map((l, i) => (
                          <option key={l} value={i}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      School
                      <select
                        value={draft.school}
                        onChange={(e) => patch({ school: e.target.value })}
                      >
                        {options.School.map((l) => (
                          <option key={l}>{l}</option>
                        ))}
                      </select>
                    </label>
                    {txt('castingTime', 'Casting time', 0, true)}
                    {txt('range', 'Range', 0, true)}
                    {txt('duration', 'Duration', 0, true)}
                  </div>
                  <div className="editBar">
                    {toggle('Concentration', draft.concentration, (v) =>
                      patch({ concentration: v }),
                    )}
                    {toggle('Ritual', draft.ritual, (v) =>
                      patch({ ritual: v }),
                    )}
                  </div>
                  {txt('description', 'Description', 6, true)}
                  {txt('summary', 'Quick summary', 2, true)}
                  {txt('higherLevels', 'Higher levels or cantrip upgrade', 2)}
                  {txt('dmNote', 'DM note · visible to players', 2)}
                  <details>
                    <summary>Classes and components</summary>
                    <div className="editBar">
                      {[...new Set([...options.Class, ...draft.classes])].map(
                        (name) =>
                          toggle(name, draft.classes.includes(name), (v) =>
                            patch({
                              classes: v
                                ? [...draft.classes, name]
                                : draft.classes.filter((x) => x !== name),
                            }),
                          ),
                      )}
                    </div>
                    <div className="editBar">
                      {(
                        ['verbal', 'somatic', 'material', 'consumed'] as const
                      ).map((k) =>
                        toggle(k, c[k], (v) =>
                          patch({ components: { ...c, [k]: v } }),
                        ),
                      )}
                    </div>
                    {c.material && (
                      <>
                        <label>
                          Material
                          <input
                            value={c.description || ''}
                            onChange={(e) =>
                              patch({
                                components: {
                                  ...c,
                                  description: e.target.value,
                                },
                              })
                            }
                          />
                        </label>
                        <label>
                          Cost in GP
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={c.cost}
                            onChange={(e) =>
                              patch({
                                components: { ...c, cost: +e.target.value },
                              })
                            }
                          />
                        </label>
                      </>
                    )}
                  </details>
                  <details>
                    <summary>Damage, saves and effects</summary>
                    <p>
                      Use commas for multiple values. Check that the description
                      matches the dice and effects.
                    </p>
                    <div className="editGrid">
                      <label>
                        Damage dice
                        <input
                          value={draft.damage?.dice || ''}
                          onChange={(e) =>
                            patch({
                              damage: { ...draft.damage, dice: e.target.value },
                            })
                          }
                        />
                      </label>
                      {Object.entries({
                        damage: 'Damage type',
                        savingThrow: 'Saving throw',
                        conditions: 'Conditions',
                        attack: 'Attacks',
                        removes: 'Conditions cleared',
                      }).map(([k, label]) => (
                        <label key={k}>
                          {label}
                          <input
                            value={fields[k]}
                            onChange={(e) => {
                              inputs({ ...fields, [k]: e.target.value })
                              mark(true)
                            }}
                          />
                        </label>
                      ))}
                      {txt('areaOfEffect', 'Area')}
                      {txt('trigger', 'Trigger')}
                    </div>
                    <div className="editBar">
                      {(['healing', 'temporaryHP', 'summons'] as const).map(
                        (k) => toggle(k, !!draft[k], (v) => patch({ [k]: v })),
                      )}
                    </div>
                    {txt('statBlock', 'Creature statistics', 5)}
                  </details>
                  {toggle('Hide from players', hidden, (v) => {
                    hide(v)
                    mark(true)
                  })}
                </fieldset>
                <div className="editBottom">
                  {error && <p role="alert">{error}</p>}
                  {confirm ? (
                    <>
                      <p>
                        {confirm}{' '}
                        {confirm.startsWith('Discard')
                          ? 'without saving'
                          : local
                            ? 'on this device'
                            : inCampaign
                              ? 'for ' + active!.campaign.name
                              : 'for all players'}
                        ?
                      </p>
                      <div className="editBar">
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() => ask('')}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="btn gold"
                          disabled={busy}
                          onClick={() => {
                            if (confirm.startsWith('Discard')) {
                              back()
                              if (confirm.endsWith('close')) show(false)
                            } else save()
                          }}
                        >
                          {busy ? 'Saving…' : confirm}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="editBar">
                      <button
                        type="button"
                        className="btn"
                        onClick={() => (dirty ? ask('Discard draft') : back())}
                      >
                        Back
                      </button>
                      <button type="button" className="btn" disabled={busy || !dirty} onClick={saveForLater}>
                        Save draft
                      </button>
                      {revision && (
                        <button
                          type="button"
                          className="resetEdit"
                          onClick={() =>
                            ask(
                              originals.has(draft.id)
                                ? 'Restore original'
                                : 'Remove spell',
                            )
                          }
                        >
                          {originals.has(draft.id)
                            ? 'Restore original'
                            : 'Remove spell'}
                        </button>
                      )}
                      <button className="btn gold" type="submit">
                        <Pencil size={15} />
                        {local ? 'Save preview' : 'Publish'}
                      </button>
                    </div>
                  )}
                </div>
              </form>
            )}
            {!draft && error && <p role="alert">{error}</p>}
          </div>
        </Dialog>
      )}
    </>
  )
}
