import { useRef, useState } from 'react'
import { ChevronDown, Download, Plus, Trash2, Upload, UserRound, X } from 'lucide-react'
import type { Book, Spell } from '../types'
import { abilities, allClasses, importCharacter, normalize, serialize, spellNumbers, type Character } from '../utils/character.mjs'
import type { Doc } from '../utils/documents.mjs'
import { Dialog } from './Common'

export function DocumentEditor({ doc, close, save, character }: { doc: Doc; close: () => void; save: (d: Doc) => void; character: (d: Doc) => void }) {
  const [pages, setPages] = useState(doc.pages)
  const [at, go] = useState(0)
  const next = { ...doc, pages: pages.filter((p) => p.text.trim()) }
  const fields = Object.entries(doc.fields || {})
  return (
    <Dialog title={doc.name} wide close={close}>
      <div className="scroll">
        <p className="hint">This is the text Beeatrice reads. It stays in this browser. Correct anything that came out wrong.</p>
        {pages.length > 1 && (
          <label className="profilePage">
            Page{' '}
            <select className="field" value={at} onChange={(e) => go(+e.target.value)}>
              {pages.map((p, i) => (
                <option key={i} value={i}>
                  {p.page || i + 1}
                </option>
              ))}
            </select>
          </label>
        )}
        {!!pages.length && (
          <textarea
            className="field profileText"
            dir="auto"
            aria-label="Document text"
            value={pages[at].text}
            onChange={(e) => setPages(pages.map((p, i) => (i === at ? { ...p, text: e.target.value } : p)))}
          />
        )}
        {!!fields.length && (
          <details>
            <summary>{fields.length} filled-in form fields</summary>
            <dl className="profileFields">
              {fields.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd dir="auto">{v.slice(0, 300)}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
      </div>
      <div className="dialogFoot">
        <button className="btn" onClick={() => character(next)}>
          <UserRound size={16} /> Make a character
        </button>
        <button className="btn gold" onClick={() => save(next)}>
          Save text
        </button>
      </div>
    </Dialog>
  )
}

const labels = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' } as Record<string, string>
const longText = [
  ['backstory', 'Backstory', 'Where they come from, what they lost, what they want'],
  ['personality', 'Personality', 'Traits, fears, relationships'],
  ['preferences', 'Magic they like', 'Ice, illusions, nothing gruesome'],
  ['feats', 'Feats', ''],
  ['features', 'Class features', ''],
  ['equipment', 'Equipment', ''],
] as const

export function CharacterEditor({ initial, found, existing, books, spells, addBook, save, remove, close }: {
  initial: Character
  /** Spells recognized in the document this draft came from. */
  found: string[]
  existing: boolean
  books: Book[]
  spells: Spell[]
  addBook: (name: string, ids: string[]) => string | undefined
  save: (c: Character) => void
  remove: (id: string) => void
  close: () => void
}) {
  const [c, set] = useState(initial)
  const [error, setError] = useState('')
  const [withBook, choose] = useState(true)
  const file = useRef<HTMLInputElement>(null)
  const numbers = spellNumbers(c)
  const book = books.find((b) => b.id === c.bookId)
  const names = found.map((id) => spells.find((s) => s.id === id)?.name).filter(Boolean)
  const change = (part: Partial<Character>) => set({ ...c, ...part })
  const row = (i: number, part: Partial<Character['classes'][number]>) => change({ classes: c.classes.map((r, j) => (i === j ? { ...r, ...part } : r)) })
  const number = (v: string) => (v === '' ? undefined : Number(v))
  function submit() {
    if (!c.name.trim() && !c.classes.some((r) => r.class)) return setError('Add a name or a class first.')
    const bookId = !c.bookId && found.length && withBook ? addBook((c.name.trim() || 'Character') + '’s spells', found) : c.bookId
    save({ ...normalize({ ...c, bookId }), updated: Date.now() })
  }
  async function load(picked?: File) {
    if (!picked) return
    try {
      if (picked.size > 1000000) throw Error('This file is over 1 MB.')
      set(importCharacter(await picked.text(), c.id))
      setError('')
    } catch (e) {
      setError(e instanceof SyntaxError ? 'Choose a character file exported from Spelling Bee.' : (e as Error).message)
    }
  }
  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([serialize(c)], { type: 'application/json' }))
    link.download = (c.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Character') + '.character.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 2000)
  }
  return (
    <Dialog title={existing ? 'Edit character' : 'New character'} icon={<UserRound size={21} />} wide close={close}>
      <form
        className="profile"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="scroll">
          {!!found.length || initial.backstory ? !existing && <p className="note">Taken from your document. Check it before saving, because reading a sheet can go wrong.</p> : null}
          <div className="profileName">
            <label>
              Name
              <input className="field" dir="auto" maxLength={60} value={c.name} onChange={(e) => change({ name: e.target.value })} />
            </label>
          </div>
          {c.classes.map((r, i) => (
            <div className="profileClass" key={i}>
              <label>
                Class
                <select className="field" value={r.class} onChange={(e) => row(i, { class: e.target.value })}>
                  <option value="">Choose…</option>
                  {allClasses.map((k) => (
                    <option key={k} disabled={c.classes.some((o, j) => j !== i && o.class === k)}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Level
                <input className="field" type="number" min={1} max={20} required value={r.level || ''} onChange={(e) => row(i, { level: Number(e.target.value) })} />
              </label>
              <label>
                Subclass
                <input className="field" maxLength={60} value={r.subclass} onChange={(e) => row(i, { subclass: e.target.value })} />
              </label>
              {c.classes.length > 1 && (
                <button type="button" className="icon" aria-label={'Remove ' + (r.class || 'class')} onClick={() => change({ classes: c.classes.filter((_, j) => j !== i) })}>
                  <X size={17} />
                </button>
              )}
            </div>
          ))}
          {c.classes.length < 5 && (
            <button type="button" className="link" onClick={() => change({ classes: [...c.classes, { class: '', level: 1, subclass: '' }] })}>
              <Plus size={15} /> Add a class
            </button>
          )}
          <label>
            Spellbook
            <select className="field" value={c.bookId} onChange={(e) => change({ bookId: e.target.value })}>
              <option value="">Not linked</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.spells.length})
                </option>
              ))}
            </select>
          </label>
          <p className="hint">
            {book ? book.spells.length + ' known and ' + book.prepared.length + ' prepared spells come from this spellbook.' : 'Known and prepared spells come from the linked spellbook.'}
          </p>
          {!!found.length && !c.bookId && (
            <label className="descCheck">
              <input type="checkbox" checked={withBook} onChange={() => choose(!withBook)} /> Create a spellbook with the {found.length} spells found: {names.slice(0, 8).join(', ')}
              {names.length > 8 ? '…' : ''}
            </label>
          )}
          <details>
            <summary>
              <span>
                Ability scores and spell numbers <small>{[numbers.attack !== undefined && 'attack ' + ((c.attackBonus ?? numbers.attack) < 0 ? '−' : '+') + Math.abs(c.attackBonus ?? numbers.attack), numbers.dc !== undefined && 'save DC ' + (c.saveDC ?? numbers.dc)].filter(Boolean).join(' · ') || 'Optional'}</small>
              </span>
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
          <fieldset className="profileScores">
            <legend>Ability scores</legend>
            {abilities.map((a) => (
              <label key={a}>
                {labels[a]}
                <input className="field" type="number" min={1} max={30} value={c.abilities[a] ?? ''} onChange={(e) => change({ abilities: { ...c.abilities, [a]: number(e.target.value) } })} />
              </label>
            ))}
          </fieldset>
          <div className="profileClass">
            <label>
              Casts with
              <select className="field" value={c.spellAbility} onChange={(e) => change({ spellAbility: e.target.value })}>
                <option value="">{numbers.ability ? 'Automatic · ' + labels[numbers.ability] : 'Automatic'}</option>
                {abilities.map((a) => (
                  <option key={a} value={a}>
                    {labels[a]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Spell attack
              <input className="field" type="number" min={-5} max={30} placeholder={String(c.attackBonus ?? numbers.attack ?? '')} value={c.attackBonus ?? ''} onChange={(e) => change({ attackBonus: number(e.target.value) })} />
            </label>
            <label>
              Save DC
              <input className="field" type="number" min={1} max={40} placeholder={String(c.saveDC ?? numbers.dc ?? '')} value={c.saveDC ?? ''} onChange={(e) => change({ saveDC: number(e.target.value) })} />
            </label>
          </div>
          </details>
          <details open={!existing && !!initial.backstory}>
            <summary>
              <span>
                Story and personality <small>{c.backstory || c.personality || c.preferences ? 'Filled in' : 'Optional'}</small>
              </span>
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
          {longText.slice(0, 3).map(([key, label, hint]) => (
            <label key={key}>
              {label}
              <textarea className="field" dir="auto" rows={key === 'backstory' ? 6 : 2} placeholder={hint} value={c[key]} onChange={(e) => change({ [key]: e.target.value })} />
            </label>
          ))}
          </details>
          <details>
            <summary>
              <span>
                Species, feats and equipment <small>{c.species || c.feats || c.features || c.equipment ? 'Filled in' : 'Optional'}</small>
              </span>
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <label>
              Species
              <input className="field" dir="auto" maxLength={60} value={c.species} onChange={(e) => change({ species: e.target.value })} />
            </label>
          {longText.slice(3).map(([key, label, hint]) => (
            <label key={key}>
              {label}
              <textarea className="field" dir="auto" rows={key === 'backstory' ? 6 : 2} placeholder={hint} value={c[key]} onChange={(e) => change({ [key]: e.target.value })} />
            </label>
          ))}
          </details>
          <details>
            <summary>
              <span>
                Move to another device <small>Character file</small>
              </span>
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
          <input
            ref={file}
            type="file"
            hidden
            accept=".json,application/json"
            onChange={(e) => {
              void load(e.target.files?.[0])
              e.target.value = ''
            }}
          />
            <p className="hint">Characters stay in this browser. Save this one as a file, then open it in Spelling Bee on the other device.</p>
            <div className="row">
              <button type="button" className="btn" onClick={download}>
                <Download size={16} /> Save as a file
              </button>
            <button type="button" className="btn" onClick={() => file.current?.click()}>
              <Upload size={16} /> Open a character file
            </button>
            </div>
          </details>
          <p className="hint">Saved in this browser only. Backstory, personality and preferences are never sent to the AI unless you allow it in the chat.</p>
          {error && <p role="alert" className="note">{error}</p>}
        </div>
        <div className="dialogFoot">
          {existing && (
              <button type="button" className="icon red" aria-label="Delete character" title="Delete character" onClick={() => confirm('Delete this character? Its spellbook stays.') && remove(c.id)}>
                <Trash2 size={18} />
              </button>
          )}
          <button className="btn gold">Save character</button>
        </div>
      </form>
    </Dialog>
  )
}
