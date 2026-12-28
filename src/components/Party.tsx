import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, FileText, Pencil, Plus, Trash2, UserRound, Users, X } from 'lucide-react'
import type { Book, Spell } from '../types'
import { allClasses, blank, summary, type Character } from '../utils/character.mjs'
import * as party from '../utils/party.mjs'
import type { Member } from '../utils/party.mjs'
import { kinds } from '../utils/combos.mjs'
import { extract } from '../utils/sheet.mjs'
import { get, put } from '../services/books'
import { keepCharacter, useCharacters } from '../services/characters'
import { ReadError, readDocument } from '../services/readFile'
import { Dialog } from './Common'
import { ComboCard, type Combo, type Links } from './Combos'
import { SpellPicker } from './SpellPicker'
import './tools.css'

type AddBook = (name: string, ids: string[]) => string | undefined
type Draft = { member: Member; note: string; isNew: boolean }
const icon = <Users size={21} />
const fresh = (): Member => ({ id: crypto.randomUUID(), from: '', profile: { ...blank(), classes: [{ class: '', level: 5, subclass: '' }] }, known: [], prepared: [] })
const short = 4

export function PartySynergy({ spells, books, addBook, close, links }: { spells: Spell[]; books: Book[]; addBook: AddBook; close: () => void; links: Links }) {
  const [stored, store] = useState<Member[]>(() => party.readParty(get('party')))
  const characters = useCharacters()
  const [adding, add] = useState(false)
  const [draft, edit] = useState<Draft | null>(null)
  const [found, find] = useState(false)
  const [notice, tell] = useState('')
  // One of the player's own characters stays up to date with its profile and spellbook.
  const rows = useMemo(
    () =>
      party.distinct(
        stored.map((m) => {
          const profile = characters.find((c) => c.id === m.from),
            book = profile && books.find((b) => b.id === profile.bookId)
          return profile ? party.member({ id: m.id, from: m.from, profile, known: book?.spells || m.known, prepared: book?.prepared || m.prepared }) : m
        }),
      ),
    [stored, characters, books],
  )
  function save(next: Member[]) {
    store(next)
    tell(put('party', JSON.stringify(next)) ? '' : 'This browser can’t save the party, so it lasts until the page closes.')
  }
  const insert = (m: Member) => save(stored.some((x) => x.id === m.id) ? stored.map((x) => (x.id === m.id ? m : x)) : [...stored, m].slice(0, party.MAX_MEMBERS))
  if (draft)
    return (
      <MemberEditor
        draft={draft}
        spells={spells}
        book={books.find((b) => b.id === characters.find((c) => c.id === draft.member.from)?.bookId)}
        cancel={() => edit(null)}
        save={async (m, keep) => {
          let next = m
          const own = characters.find((c) => c.id === m.from)
          if (own || keep) {
            const id = own?.id || crypto.randomUUID()
            const bookId = own?.bookId || (keep && m.known.length ? addBook((party.nameOf(m) || 'Character') + '’s spells', m.known) : '') || ''
            await keepCharacter({ ...(own || m.profile), name: m.profile.name, classes: m.profile.classes, id, bookId })
            next = { ...m, from: id }
          }
          insert(next)
          edit(null)
          add(false)
        }}
      />
    )
  if (adding)
    return (
      <AddMember
        spells={spells}
        characters={characters.filter((c) => !stored.some((m) => m.from === c.id))}
        back={() => add(false)}
        start={edit}
        choose={(c) => {
          insert(party.member({ id: crypto.randomUUID(), from: c.id, profile: c, known: [], prepared: [] }))
          add(false)
        }}
      />
    )
  return (
    <Dialog title="Party Synergy" icon={icon} wide close={close}>
      <div className="editor tool">
        <p>Discover what your party can accomplish together.</p>
        {!!rows.length && (
          <ul className="members">
            {rows.map((m) => (
              <li key={m.id}>
                <UserRound size={24} aria-hidden="true" />
                <span>
                  <b>{party.nameOf(m)}</b>
                  <small>{[party.role(m), m.known.length ? m.known.length + (m.known.length === 1 ? ' spell' : ' spells') : party.casts(m, spells) && 'no spells added'].filter(Boolean).join(' · ')}</small>
                </span>
                <button type="button" className="icon" aria-label={'Edit ' + party.nameOf(m)} title="Edit" onClick={() => edit({ member: m, note: '', isNew: false })}>
                  <Pencil size={18} />
                </button>
                <button type="button" className="icon" aria-label={'Remove ' + party.nameOf(m)} title="Remove from party" onClick={() => save(stored.filter((x) => x.id !== m.id))}>
                  <Trash2 size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="addMember" disabled={rows.length >= party.MAX_MEMBERS} onClick={() => add(true)}>
          <Plus size={18} /> Add party member
        </button>
        {notice && <p role="status">{notice}</p>}
        {!!rows.length && !found && (
          <button type="button" className="btn gold big" onClick={() => find(true)}>
            Find party synergies
          </button>
        )}
        {!!rows.length && found && <Synergies rows={rows} spells={spells} links={links} />}
      </div>
    </Dialog>
  )
}

/** What this party can do. It follows every change to the party, so nobody has to search again. */
function Synergies({ rows, spells, links }: { rows: Member[]; spells: Spell[]; links: Links }) {
  const [only, prepared] = useState(true)
  const [kind, setKind] = useState('')
  const [limit, more] = useState(short)
  const [question, write] = useState('')
  const [asked, set] = useState<{ goal: string; about: string; mode?: string; text: string } | null>(null)
  const mode = only ? 'ready' : 'known'
  const combos: Combo[] = useMemo(() => party.partyCombos(rows, spells, { mode, limit: 60 }), [rows, spells, mode])
  const support = useMemo(() => party.support(rows, spells, mode), [rows, spells, mode])
  const insights = useMemo(() => party.insights(rows, spells, mode, combos), [rows, spells, mode, combos])
  const cover = useMemo(() => party.coverage(rows, spells, mode), [rows, spells, mode])
  const answer = useMemo(() => (asked ? party.answer(rows, spells, { goal: asked.goal, about: asked.about, mode: asked.mode || mode }) : []), [asked, rows, spells, mode])
  const shown = combos.filter((c) => !kind || c.kind === kind)
  const someone = rows.find((m) => !m.known.length) || rows[0]
  function ask(text: string) {
    const reading = party.understand(text, rows)
    if (!reading) return links.ask('Our party is ' + party.describe(rows) + '. ' + text)
    set({ ...reading, text })
  }
  if (!rows.some((m) => m.known.length))
    return <p role="status">Add the spells your party has first. Choose the pencil next to a name. I don’t guess spells from a class, because each character picks their own.</p>
  return (
    <>
      <section aria-label="Works well together">
        <h3>Works well together</h3>
        {!!combos.length && (
          <div className="chips kinds" role="group" aria-label="Kind of combination">
            {['', ...kinds.filter((k) => combos.some((c) => c.kind === k))].map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); more(short) }}>
                {k || 'All'}
              </button>
            ))}
          </div>
        )}
        {shown.slice(0, limit).map((c) => (
          <ComboCard key={c.id} combo={c} spells={spells} links={links} />
        ))}
        {!combos.length && <p>These spells don’t have a dependable combination yet.</p>}
        {shown.length > limit && (
          <button type="button" className="btn" onClick={() => more(limit + 8)}>
            Show more
          </button>
        )}
      </section>
      {support.map((m) => (
        <section key={m.name} aria-label={'Help for ' + m.name}>
          <h3>Help for {m.name}</h3>
          <ul className="points">
            {m.rows.map((r) => (
              <li key={r.id}>
                <b>
                  {r.by.join(' or ')} casts {r.name}.
                </b>{' '}
                {r.why}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!!insights.length && (
        <section aria-label="Your party at a glance">
          <h3>Your party at a glance</h3>
          <dl className="glance">
            {insights.map((s) => (
              <div key={s.title}>
                <dt>{s.title}</dt>
                {s.lines.map((l) => (
                  <dd key={l}>{l}</dd>
                ))}
              </div>
            ))}
          </dl>
          <details className="wrong">
            <summary>
              Who covers what <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <ul className="cover">
              {cover.map((c) => (
                <li key={c.name} className={c.by.length ? '' : 'none'}>
                  <b>{c.name}</b> {c.by.join(', ') || 'Nobody'}
                </li>
              ))}
            </ul>
          </details>
          {rows.some((m) => m.prepared.length) && (
            <label className="tick">
              <input type="checkbox" checked={only} onChange={() => prepared(!only)} /> Use only prepared spells
            </label>
          )}
        </section>
      )}
      <section aria-label="Ask about your party">
        <h3>Ask about your party</h3>
        <form className="partyAsk" onSubmit={(e) => { e.preventDefault(); ask(question) }}>
          <input aria-label="Your question about the party" placeholder={'How can we protect ' + party.nameOf(someone) + '?'} value={question} maxLength={300} onChange={(e) => write(e.target.value)} />
          <button className="btn gold" disabled={!question.trim()}>
            Ask
          </button>
        </form>
        <div className="chips">
          {['How can we protect ' + party.nameOf(someone) + '?', 'How do we reach flying enemies?', 'What can we do without fighting?'].map((t) => (
            <button key={t} type="button" onClick={() => ask(t)}>
              {t}
            </button>
          ))}
        </div>
        {asked && (
          <div className="answer" role="status">
            <b>{asked.text}</b>
            {asked.mode === 'all' && <p className="hint">These are spells your classes could learn or prepare, not only the ones you have.</p>}
            {answer.map((s) => (
              <div key={s.title}>
                <h4>{s.title}</h4>
                {!!s.spells.length && (
                  <ul className="points">
                    {s.spells.map((r) => (
                      <li key={r.id}>
                        <button type="button" className="textButton" onClick={() => links.show(r.id)}>
                          {r.name}
                        </button>{' '}
                        <small>
                          {r.by.join(', ')}
                          {r.concentration ? ' · Concentration' : ''}
                        </small>
                        <br />
                        {r.why}
                      </li>
                    ))}
                  </ul>
                )}
                {s.combos.slice(0, short).map((c: Combo) => (
                  <ComboCard key={c.id} combo={c} spells={spells} links={links} />
                ))}
              </div>
            ))}
            {!answer.length && <p>Nobody has a spell for that yet.</p>}
          </div>
        )}
      </section>
    </>
  )
}

function AddMember({ spells, characters, back, start, choose }: { spells: Spell[]; characters: Character[]; back: () => void; start: (d: Draft) => void; choose: (c: Character) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const work = useRef<AbortController | null>(null)
  const [reading, setReading] = useState('')
  const [error, fail] = useState('')
  async function read(picked?: File) {
    if (!picked) return
    const controller = (work.current = new AbortController())
    fail('')
    setReading('Opening…')
    try {
      const doc = await readDocument(picked, setReading, controller.signal)
      const { character, spellIds } = extract(doc.pages.map((p) => p.text).join('\n\n'), doc.fields, spells)
      if (!character.classes[0].class) throw new ReadError('I couldn’t find a class in ' + picked.name + ', so this layout can’t be read. Enter the details yourself instead.')
      const m = party.member({ id: crypto.randomUUID(), profile: character, known: spellIds, prepared: [] })
      start({ member: m, isNew: true, note: 'Read from ' + picked.name + '. Check every field before you add them.' + (spellIds.length ? '' : ' I didn’t find any spells, so please add them yourself.') })
    } catch (e) {
      if (!controller.signal.aborted) fail(e instanceof ReadError ? e.message : 'This file could not be read. Enter the details yourself instead.')
    } finally {
      setReading('')
    }
  }
  return (
    <Dialog title="Add party member" icon={icon} wide close={() => { work.current?.abort(); back() }}>
      <div className="editor tool">
        <button type="button" className="textButton" onClick={() => { work.current?.abort(); back() }}>
          <ArrowLeft size={15} /> Back to the party
        </button>
        {!!characters.length && (
          <section aria-label="Your characters">
            <h3>Your characters</h3>
            <div className="toolList">
              {characters.map((c) => (
                <button key={c.id} type="button" onClick={() => choose(c)}>
                  <UserRound size={22} />
                  <span>
                    <b>{c.name || 'Unnamed'}</b>
                    <small>{summary(c)}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
        <section aria-label="Someone new">
          {!!characters.length && <h3>Someone new</h3>}
          <div className="toolList">
            <button type="button" onClick={() => start({ member: fresh(), note: '', isNew: true })}>
              <Pencil size={22} />
              <span>
                <b>Enter their details</b>
                <small>Class, level and spells</small>
              </span>
            </button>
            <button type="button" disabled={!!reading} onClick={() => file.current?.click()}>
              <FileText size={22} />
              <span>
                <b>Read a character sheet</b>
                <small>PDF or Word. You check the result before adding them.</small>
              </span>
            </button>
          </div>
          <input ref={file} type="file" hidden accept=".pdf,.docx,.txt,.md" aria-label="Character sheet" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
          {reading && <p role="status">{reading}</p>}
          {error && <p role="alert">{error}</p>}
          <p className="hint">The sheet is read on this device and isn’t sent anywhere. Scanned pages can’t be read.</p>
        </section>
      </div>
    </Dialog>
  )
}

function MemberEditor({ draft, spells, book, save, cancel }: { draft: Draft; spells: Spell[]; book?: Book; save: (m: Member, keep: boolean) => void; cancel: () => void }) {
  const [m, set] = useState(draft.member)
  const [keep, setKeep] = useState(false)
  const [error, fail] = useState('')
  const profile = (part: Partial<Character>) => set({ ...m, profile: { ...m.profile, ...part } })
  const classes = m.profile.classes
  const role = (i: number, part: Partial<Character['classes'][number]>) => profile({ classes: classes.map((c, j) => (i === j ? { ...c, ...part } : c)) })
  const known = m.known.map((id) => spells.find((s) => s.id === id)).filter((s) => !!s)
  return (
    <Dialog title={draft.isNew ? 'Add party member' : 'Edit ' + party.nameOf(draft.member)} icon={icon} wide close={cancel}>
      <form
        className="editor tool"
        onSubmit={(e) => {
          e.preventDefault()
          if (!classes[0].class) return fail('Choose a class.')
          save(party.member(m), keep)
        }}
      >
        <button type="button" className="textButton" onClick={cancel}>
          <ArrowLeft size={15} /> Back
        </button>
        {draft.note && (
          <p className="found" role="status">
            {draft.note}
          </p>
        )}
        <label>
          Name
          <input dir="auto" maxLength={60} value={m.profile.name} placeholder="Optional" onChange={(e) => profile({ name: e.target.value })} />
        </label>
        {classes.map((c, i) => (
          <div className="classRow" key={i}>
            <label>
              Class
              <select value={c.class} onChange={(e) => role(i, { class: e.target.value })}>
                <option value="">Choose a class</option>
                {allClasses.map((k) => (
                  <option key={k} disabled={classes.some((o, j) => j !== i && o.class === k)}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Level
              <input type="number" min={1} max={20} required value={c.level || ''} onChange={(e) => role(i, { level: +e.target.value })} />
            </label>
            <label>
              Subclass
              <input maxLength={60} placeholder="Optional" value={c.subclass} onChange={(e) => role(i, { subclass: e.target.value })} />
            </label>
            {i > 0 && (
              <button type="button" className="icon" aria-label={'Remove ' + (c.class || 'this class')} onClick={() => profile({ classes: classes.filter((_, j) => j !== i) })}>
                <X size={17} />
              </button>
            )}
          </div>
        ))}
        {classes.length < 5 && !!classes[0].class && (
          <button type="button" className="textButton" onClick={() => profile({ classes: [...classes, { class: '', level: 1, subclass: '' }] })}>
            <Plus size={15} /> Add another class
          </button>
        )}
        {book ? (
          <p className="hint">
            {known.length} spells come from the spellbook “{book.name}”. Change them there, and the party follows.
          </p>
        ) : (
          <section aria-label="Spells they have">
            <SpellPicker key={m.known.length} id="memberSpells" label="Add a spell they have" placeholder="Type a spell name" spells={spells} value="" pick={(id) => id && !m.known.includes(id) && set({ ...m, known: [...m.known, id] })} />
            {!!known.length && (
              <>
                <ul className="knownSpells">
                  {known.map((s) => (
                    <li key={s.id}>
                      <label className="tick">
                        <input
                          type="checkbox"
                          aria-label={s.name + ' is prepared'}
                          checked={m.prepared.includes(s.id)}
                          onChange={(e) => set({ ...m, prepared: e.target.checked ? [...m.prepared, s.id] : m.prepared.filter((x) => x !== s.id) })}
                        />
                        {s.name}
                      </label>
                      <button type="button" className="icon" aria-label={'Remove ' + s.name} onClick={() => set({ ...m, known: m.known.filter((x) => x !== s.id), prepared: m.prepared.filter((x) => x !== s.id) })}>
                        <X size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="hint">Tick the prepared ones, or leave them all empty to use every spell.</p>
              </>
            )}
          </section>
        )}
        {!m.from && (
          <label className="tick">
            <input type="checkbox" checked={keep} onChange={() => setKeep(!keep)} /> Also save as one of my characters, for Beeatrice and the other tools
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="btn gold big">{draft.isNew ? 'Add to party' : 'Save changes'}</button>
      </form>
    </Dialog>
  )
}
