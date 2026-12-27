import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Pencil, Plus, Trash2, Upload, UserRound, X } from 'lucide-react'
import type { Book, Spell } from '../types'
import { allClasses, blank, importCharacter, type Character } from '../utils/character.mjs'
import * as party from '../utils/party.mjs'
import type { Member } from '../utils/party.mjs'
import { get, put } from '../services/books'
import { all } from '../services/storage'
import { Dialog } from './Common'
import { ComboCard, SpellPicker } from './Tools'

type Mode = 'ready' | 'known' | 'all'
const fresh = (): Member => ({ id: crypto.randomUUID(), from: '', profile: { ...blank(), classes: [{ class: '', level: 5, subclass: '' }] }, known: [], prepared: [] })

export function PartySynergy({ spells, books, close, show, ask }: { spells: Spell[]; books: Book[]; close: () => void; show: (id: string) => void; ask: (question: string) => void }) {
  const [stored, store] = useState<Member[]>(() => party.readParty(get('party')))
  const [characters, setCharacters] = useState<Character[]>([])
  const [editing, edit] = useState<Member | null>(null)
  const [goal, setGoal] = useState('combos')
  const [about, setAbout] = useState('')
  const [mode, setMode] = useState<Mode>('ready')
  const [question, write] = useState('')
  const [notice, tell] = useState('')
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => void all<Character>('characters').then(setCharacters), [])
  // One of the player's own characters stays up to date with its profile and spellbook.
  const rows = useMemo(
    () =>
      stored.map((m) => {
        const profile = characters.find((c) => c.id === m.from),
          book = profile && books.find((b) => b.id === profile.bookId)
        return profile ? party.member({ id: m.id, from: m.from, profile, known: book?.spells || m.known, prepared: book?.prepared || m.prepared }) : m
      }),
    [stored, characters, books],
  )
  function save(next: Member[]) {
    store(next)
    if (!put('party', JSON.stringify(next))) tell('This browser can’t save the party, so it lasts until the page closes.')
  }
  const add = (m: Member) => save([...stored, m].slice(0, party.MAX_MEMBERS))
  async function shared(picked?: File) {
    if (!picked) return
    try {
      if (picked.size > 1000000) throw Error('This file is over 1 MB.')
      const m = party.member({ id: crypto.randomUUID(), profile: importCharacter(await picked.text()), known: [], prepared: [] })
      add(m)
      edit(m)
      tell('Added without their backstory. Now add their spells.')
    } catch (e) {
      tell(e instanceof SyntaxError ? 'Choose a character file exported from Spelling Bee.' : (e as Error).message)
    }
  }
  const covered = useMemo(() => party.coverage(rows, spells, mode), [rows, spells, mode])
  const sections = useMemo(() => (rows.length ? party.answer(rows, spells, { goal, about, mode }) : []), [rows, spells, goal, about, mode])
  const who = rows.find((m) => m.id === about)
  const full = rows.length >= party.MAX_MEMBERS
  if (editing)
    return (
      <MemberEditor
        start={editing}
        spells={spells}
        notice={notice}
        cancel={() => edit(null)}
        save={(m) => {
          save(stored.some((x) => x.id === m.id) ? stored.map((x) => (x.id === m.id ? m : x)) : [...stored, m])
          edit(null)
          tell('')
        }}
      />
    )
  return (
    <Dialog title="Party Synergy" wide close={close}>
      <div className="editor tool">
        <ul className="people party">
          {rows.map((m) => (
            <li key={m.id}>
              <span>
                <b>{party.title(m)}</b>{' '}
                <small>{[m.known.length ? m.known.length + ' spells' + (m.prepared.length ? ', ' + m.prepared.length + ' prepared' : '') : 'No spells added', m.from && 'Your character', m.profile.preferences].filter(Boolean).join(' · ')}</small>
              </span>
              <span className="editBar">
                {!m.from && (
                  <button type="button" className="icon" aria-label={'Edit ' + party.nameOf(m)} title="Edit" onClick={() => { tell(''); edit(m) }}>
                    <Pencil size={17} />
                  </button>
                )}
                <button type="button" className="icon red" aria-label={'Remove ' + party.nameOf(m)} title="Remove from party" onClick={() => { save(stored.filter((x) => x.id !== m.id)); if (about === m.id) setAbout('') }}>
                  <Trash2 size={17} />
                </button>
              </span>
            </li>
          ))}
        </ul>
        {!rows.length && <p>Add the people you play with. Then see which spells work together and who can help whom. The party stays in this browser.</p>}
        <div className="editBar">
          <button type="button" className="btn" disabled={full} onClick={() => { tell(''); edit(fresh()) }}>
            <Plus size={16} /> Add someone
          </button>
          {characters
            .filter((c) => !stored.some((m) => m.from === c.id))
            .slice(0, 5)
            .map((c) => (
              <button key={c.id} type="button" className="btn" disabled={full} onClick={() => add(party.member({ id: crypto.randomUUID(), from: c.id, profile: c, known: [], prepared: [] }))}>
                <UserRound size={16} /> Add {c.name || c.classes[0].class || 'my character'}
              </button>
            ))}
          <button type="button" className="btn" disabled={full} onClick={() => file.current?.click()}>
            <Upload size={16} /> Shared character file
          </button>
          <input ref={file} type="file" hidden accept=".json,application/json" onChange={(e) => { void shared(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        {notice && <p role="status">{notice}</p>}
        {!!rows.length && (
          <>
            <form
              className="partyAsk"
              onSubmit={(e) => {
                e.preventDefault()
                const found = party.understand(question, rows)
                if (!found) return ask('Our party is ' + party.describe(rows) + '. ' + question)
                setGoal(found.goal)
                setAbout(found.about)
                if (found.mode) setMode(found.mode as Mode)
              }}
            >
              <input aria-label="Ask about your party" placeholder="How can we protect our Rogue?" value={question} maxLength={300} onChange={(e) => write(e.target.value)} />
              <button className="btn gold" disabled={!question.trim()}>
                Ask
              </button>
            </form>
            <div className="editGrid partyFields">
              <label>
                Question
                <select value={goal} onChange={(e) => { setGoal(e.target.value); if (e.target.value === 'with' && !about) setAbout(rows[0].id) }}>
                  {party.asks.map(([id, text]) => (
                    <option key={id} value={id}>
                      {text.replace('…', who ? party.nameOf(who) : 'someone')}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                About
                <select value={about} onChange={(e) => setAbout(e.target.value)}>
                  <option value="">The whole party</option>
                  {rows.map((m) => (
                    <option key={m.id} value={m.id}>
                      {party.nameOf(m)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Spells to use
                <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
                  <option value="ready">Prepared, if marked</option>
                  <option value="known">All added spells</option>
                  <option value="all">Anything their class can cast</option>
                </select>
              </label>
            </div>
            {sections.map((s) => (
              <section key={s.title} aria-label={s.title}>
                <h3>{s.title}</h3>
                {!!s.spells.length && (
                  <ul className="people">
                    {s.spells.map((r) => (
                      <li key={r.id}>
                        <span>
                          <button type="button" className="textButton" onClick={() => show(r.id)}>
                            {r.name}
                          </button>{' '}
                          <small>
                            {r.level ? 'Level ' + r.level : 'Cantrip'}
                            {r.concentration ? ' · Concentration' : ''} · {r.by.join(', ')}
                          </small>
                          <br />
                          {r.why}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {s.combos.map((c) => (
                  <ComboCard key={c.id} combo={c} show={show} />
                ))}
              </section>
            ))}
            {!sections.length && <p role="status">Nobody has a spell for that yet. {mode !== 'all' && 'Choose “Anything their class can cast” to see what someone could prepare.'}</p>}
            <h3>What your spells cover</h3>
            <ul className="cover">
              {covered.map((c) => (
                <li key={c.name} className={c.by.length ? '' : 'none'}>
                  <b>{c.name}</b> {c.by.join(', ') || 'Nobody'}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Dialog>
  )
}

function MemberEditor({ start, spells, notice, save, cancel }: { start: Member; spells: Spell[]; notice: string; save: (m: Member) => void; cancel: () => void }) {
  const [m, set] = useState(start)
  const [error, fail] = useState('')
  const profile = (part: Partial<Character>) => set({ ...m, profile: { ...m.profile, ...part } })
  const main = m.profile.classes[0]
  const role = (part: Partial<typeof main>) => profile({ classes: [{ ...main, ...part }, ...m.profile.classes.slice(1)] })
  const known = m.known.map((id) => spells.find((s) => s.id === id)).filter((s) => !!s)
  return (
    <Dialog title={start.profile.classes[0].class ? 'Edit ' + party.nameOf(start) : 'Add someone'} wide close={cancel}>
      <form
        className="editor tool"
        onSubmit={(e) => {
          e.preventDefault()
          if (!main.class) return fail('Choose a class.')
          save(party.member(m))
        }}
      >
        <button type="button" className="textButton" onClick={cancel}>
          <ArrowLeft size={15} /> Back to the party
        </button>
        {notice && <p role="status">{notice}</p>}
        <div className="editGrid memberFields">
          <label>
            Name
            <input maxLength={60} value={m.profile.name} onChange={(e) => profile({ name: e.target.value })} />
          </label>
          <label>
            Class
            <select value={main.class} onChange={(e) => role({ class: e.target.value })}>
              <option value="">Choose a class</option>
              {allClasses.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Level
            <input type="number" min={1} max={20} value={main.level || ''} onChange={(e) => role({ level: +e.target.value })} />
          </label>
          <label>
            Subclass
            <input maxLength={60} value={main.subclass} onChange={(e) => role({ subclass: e.target.value })} />
          </label>
          <label>
            Playstyle
            <input maxLength={200} placeholder="Fights up close" value={m.profile.preferences} onChange={(e) => profile({ preferences: e.target.value })} />
          </label>
          <label>
            Notable abilities
            <input maxLength={300} placeholder="Sneak Attack, darkvision" value={m.profile.features} onChange={(e) => profile({ features: e.target.value })} />
          </label>
        </div>
        <SpellPicker key={m.known.length} id="memberSpells" label="Add a spell they know" placeholder="Type a spell name" spells={spells} value="" pick={(id) => id && !m.known.includes(id) && set({ ...m, known: [...m.known, id] })} />
        {!!known.length && (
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
        )}
        {!!known.length && <p className="hint">Tick the prepared ones. If none are ticked, all of them count.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="editBar">
          <button className="btn gold">Save</button>
        </div>
      </form>
    </Dialog>
  )
}
