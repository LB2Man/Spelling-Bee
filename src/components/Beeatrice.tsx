import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Copy, FileText, Paperclip, Pencil, Plus, RotateCcw, Trash2, UserRound, X } from 'lucide-react'
import type { Spell, Book, Filters } from '../types'
import { STORY, askServer, explain, isPersonal, recommend } from '../utils/assistant.mjs'
import { recall, remembered, wantsOthers } from '../utils/conversation.mjs'
import { blank, caster as casterOf, normalize, story as storyOf, summary, type Character } from '../utils/character.mjs'
import { extract } from '../utils/sheet.mjs'
import { clip, passages, type Doc } from '../utils/documents.mjs'
import { ReadError, readDocument } from '../services/readFile'
import { all, remove, save as store } from '../services/storage'
import { rulebook } from '../services/rulebook'
import { documentName, type RulesAnswer } from '../utils/rules.mjs'
import { Ruling } from './Ruling'
import { CharacterEditor, DocumentEditor } from './Profile'
import './beeatrice.css'

/** One question and its answer. The spells themselves are shown in the library table. */
export type Turn = {
  question: string
  ids: string[]
  note: string
  he: boolean
  at?: number
  reasons?: string[]
  /** How a spell could look for this character. Appearance only, never rules. */
  links?: (string | undefined)[]
  /** The passages the answer could draw on, such as "lore.pdf, page 2". */
  read?: string[]
  message?: string
  failure?: string
  table?: Filters
  /** An answer about how the rules work. Its `ids` are the spells it is about. */
  rules?: RulesAnswer
  /** A search from before conversations existed. It gives later questions no context. */
  alone?: boolean
  /** The campaign it was asked in. Answers can quote its private spells, so they show only there. */
  campaign?: string
}
type Conversation = {
  campaign?: string
  id: string
  title: string
  updated: number
  /** Newest first. */
  turns: Turn[]
  /** Labels the player removed from what Beeatrice remembers. */
  forgotten: string[]
  character: string
  /** When the character was chosen. It replaces whoever was described in earlier messages. */
  since?: number
  docs: string[]
  /** The player allowed short passages of their own text to be sent with questions. */
  share: boolean
}
/** Longer lists stay out of the address, which has a practical length limit. */
export const MAX_PICKS = 60
const MAX_TURNS = 40,
  MAX_CONVERSATIONS = 50,
  MAX_DOCS = 5,
  MAX_QUESTION = 600
const key = 'bee:finder:v1'
const pref = (name: string, value?: string) => {
  try {
    if (value === undefined) return localStorage.getItem('bee:' + name) || ''
    localStorage.setItem('bee:' + name, value)
  } catch {
    /* The choice still applies until the page closes. */
  }
  return value || ''
}
/** The latest answers, readable at once after a reload. Full conversations are in the browser's database. */
export function history(campaign = ''): Turn[] {
  return mirrored().filter((t) => (t.campaign || '') === campaign)
}
function mirrored(): Turn[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(rows)
      ? rows
          .filter((t) => t && typeof t.question === 'string' && typeof t.note === 'string' && Array.isArray(t.ids))
      : []
  } catch {
    return []
  }
}
function mirror(own: Turn[], campaign: string) {
  try {
    const turns = [...own.slice(0, 8), ...mirrored().filter((t) => (t.campaign || '') !== campaign)].slice(0, 24)
    if (turns.length) localStorage.setItem(key, JSON.stringify(turns))
    else localStorage.removeItem(key)
  } catch {
    /* Answers still show without it. */
  }
}
const said = (r: RulesAnswer) => {
  const part = r.parts[r.edition]
  return [part.short, part.why, part.example && 'Example: ' + part.example, ...(part.except || []).map((x) => '• ' + x), ...part.quotes.map((q) => '“' + q.text + '” ' + q.title + (q.page ? ', ' + documentName[q.edition as '2024'] + ', page ' + q.page : ''))]
}
const spellCount = (n: number) => n + (n === 1 ? ' spell' : ' spells')
const fresh = (character = '', campaign = ''): Conversation => ({ ...(campaign && { campaign }), id: crypto.randomUUID(), title: '', updated: Date.now(), turns: [], forgotten: [], character, docs: [], share: false })
/** What the last answer suggested, together with the answers it already added to with "What else?". */
function recentPicks(turns: Turn[]) {
  const ids: string[] = []
  for (const t of turns.filter((t) => !t.rules)) {
    ids.push(...t.ids)
    if (!wantsOthers(t.question)) break
  }
  return ids
}
const followUps = ['Without concentration', 'Something lower level', 'What else would work?']
const followUpsHe = ['בלי ריכוז', 'משהו ברמה נמוכה יותר', 'מה עוד יכול לעבוד?']

// Questions that could be about the rules even though they were answered with spells.
const maybeRules = /^\W*(?:can|could|does|do|did|is|are|am|will|would|if|when|how|why|האם|מותר|אפשר)(?=\s)[^?]*\?/i

export function Beeatrice({ spells, books, book, show, failed, control, addBook, campaign, house }: {
  spells: Spell[]
  books: Book[]
  book?: Book
  /** Opens an answer in the table, with one of its spells open if given. */
  show: (t: Turn, id?: string) => void
  failed: boolean
  /** Lets the results bar reopen the chat with a question to edit. */
  control: RefObject<(question?: string, rules?: boolean) => void>
  /** Saves spells found in a character sheet as a spellbook. Returns its ID, or nothing if it wasn't saved. */
  addBook: (name: string, ids: string[]) => string | undefined
  /** The campaign being played, or nothing for the standard library. */
  campaign: string
  /** That campaign's house rules, as its DM wrote them. */
  house: string
}) {
  const panel = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const pressedOutside = useRef(false)
  const work = useRef<AbortController | null>(null)
  const [talks, setTalks] = useState<Conversation[]>([])
  const [current, setCurrent] = useState<Conversation>(() => fresh('', campaign))
  const [characters, setCharacters] = useState<Character[]>([])
  const [docs, setDocs] = useState<Doc[]>([])
  const [ready, loaded] = useState(false)
  const [kept, keep] = useState(true)
  const [q, edit] = useState('')
  const [busy, wait] = useState(false)
  const [reading, setReading] = useState('')
  const [notice, setNotice] = useState('')
  const [renaming, rename] = useState(false)
  const [editing, setEditing] = useState<{ character: Character; spells: string[] } | null>(null)
  const [preview, setPreview] = useState<Doc | null>(null)
  const [useAI, allow] = useState(() => pref('localOnly') !== 'yes')
  const [caster, choose] = useState('')
  const [max, limit] = useState(9)
  const [focus, toggle] = useState(false)
  const [skip, hide] = useState(false)
  const [ruling, setRuling] = useState(false)

  useEffect(() => {
    void Promise.all([all<Conversation>('conversations'), all<Character>('characters'), all<Doc>('documents')]).then(([rows, people, files]) => {
      const first = !rows.length
      rows = rows.filter((r) => (r.campaign || '') === campaign).sort((a, b) => b.updated - a.updated)
      const old = campaign ? [] : history()
      // Searches saved before conversations existed are kept, but were never one conversation.
      if (first && old.length) {
        rows = [{ ...fresh(), title: 'Earlier searches', turns: old.map((t) => ({ ...t, alone: true })) }]
        void store('conversations', rows[0])
      }
      setTalks(rows)
      setCharacters(people.map((c) => normalize(c)))
      setDocs(files)
      const last = pref('conversation')
      setCurrent(rows.find((r) => r.id === last) || rows[0] || fresh('', campaign))
      loaded(true)
    })
  }, [])

  const character = characters.find((c) => c.id === current.character)
  const linked = books.find((b) => b.id === character?.bookId) || book
  const files = docs.filter((d) => current.docs.includes(d.id))
  const people = useMemo(() => (character ? casterOf(character, spells) : []), [character, spells])
  const questions = useMemo(() => current.turns.filter((t) => !t.alone && !t.rules).map((t) => t.question).reverse(), [current.turns])
  // Questions from before the character was chosen don't decide who is casting.
  const switched = useMemo(() => current.turns.filter((t) => !t.alone && !t.rules && (t.at || 0) <= (current.since || 0)).length, [current.turns, current.since])
  const memory = useMemo(() => remembered(recall(questions, spells, current.forgotten, people, switched)), [questions, spells, current.forgotten, people, switched])

  const close = () => panel.current?.close()
  function open(question?: string, rules?: boolean) {
    if (rules !== undefined) setRuling(rules)
    if (question) edit(question.slice(0, MAX_QUESTION - 1) + ' ')
    if (!panel.current?.open) panel.current?.showModal()
    input.current?.focus()
  }
  useEffect(() => {
    control.current = open
  })
  function put(next: Conversation) {
    setCurrent(next)
    pref('conversation', next.id)
    // An untouched conversation isn't worth a place in the list.
    if (!next.turns.length && !next.docs.length && !next.title) return
    const rows = [next, ...talks.filter((t) => t.id !== next.id)]
    for (const old of rows.slice(MAX_CONVERSATIONS)) discard(old)
    setTalks(rows.slice(0, MAX_CONVERSATIONS))
    void store('conversations', next).then(keep)
  }
  function discard(talk: Conversation) {
    void remove('conversations', talk.id)
    for (const id of talk.docs) void remove('documents', id)
    setDocs((d) => d.filter((x) => !talk.docs.includes(x.id)))
  }
  const unmirror = (gone: Turn[]) => mirror(history(campaign).filter((t) => !gone.some((g) => g.question === t.question && g.ids.join() === t.ids.join())), campaign)
  function start() {
    const next = fresh(current.character, campaign)
    setCurrent(next)
    pref('conversation', next.id)
    edit('')
    setNotice('')
    input.current?.focus()
  }
  function deleteTalk() {
    if (!confirm('Delete this conversation and the documents attached to it?')) return
    discard(current)
    unmirror(current.turns)
    const rest = talks.filter((t) => t.id !== current.id)
    setTalks(rest)
    setCurrent(rest[0] || fresh(current.character, campaign))
    pref('conversation', rest[0]?.id || '')
  }
  function present(turn: Turn, id?: string) {
    close()
    show(turn, id)
  }

  /** `instead` asks the same thing again and leaves out what that answer suggested. */
  async function ask(text = q, instead?: Turn, rules = ruling) {
    const question = text.trim()
    if (!question || work.current || failed || !ready) return
    const controller = (work.current = new AbortController())
    wait(true)
    setNotice('')
    const own = [...files]
    if (character && storyOf(character)) own.push({ id: '', name: (character.name || 'Character') + '’s profile', kind: 'text', added: 0, pages: [{ page: 0, text: storyOf(character) }] })
    const story = own.flatMap((d) => d.pages.map((p) => p.text)).join('\n').slice(0, 12000)
    // Only passages that suit the question leave the device, and only after the player agreed.
    const sent: { doc: string; page: number; text: string }[] = useAI && current.share && own.length && (files.length || isPersonal(question)) ? passages(own, question) : []
    const share = sent.map((p) => p.text).join('\n…\n').slice(0, STORY)
    try {
      const result = await recommend({
        spells, question, max, caster, focus, story, share,
        exclude: skip && linked ? linked.spells : [],
        history: questions,
        forgotten: current.forgotten,
        character: people,
        switched,
        shown: instead?.ids || recentPicks(current.turns),
        again: !!instead,
        rulebook,
        rules,
        ruling: current.turns[0]?.rules?.asked,
        about: current.turns.find((t) => t.ids.length)?.ids[0],
        house,
        ask: useAI ? (body: unknown) => askServer(body, fetch, controller.signal) : undefined,
      })
      if (controller.signal.aborted) return
      const via = { ai: 'Gemini', catalog: 'Catalog', rules: result.answer?.source === 'gemini' ? 'Rules · explained by Gemini' : 'Rules', local: result.kept ? 'Private match, nothing was sent' : result.failure ? 'Local matches' : 'Local' }[result.via]
      const turn: Turn = {
        ...(campaign && { campaign }),
        question,
        ids: result.ids,
        note: [via, ...result.filters].filter(Boolean).join(' · '),
        he: /[א-ת]/.test(question),
        at: Date.now(),
        reasons: result.reasons,
        links: result.links,
        read: result.via === 'ai' && sent.length ? [...new Set(sent.map((p) => p.doc + (p.page ? ', page ' + p.page : '')))] : undefined,
        message: result.message,
        failure: result.failure,
        table: result.table,
        rules: result.answer,
      }
      mirror([turn, ...history(campaign)], campaign)
      put({
        ...current,
        title: current.title || question.slice(0, 60),
        updated: Date.now(),
        turns: [turn, ...current.turns].slice(0, MAX_TURNS),
        // Saying something again brings it back.
        forgotten: current.forgotten.filter((l) => !result.memory.includes(l)),
      })
      edit('')
      if (turn.ids.length && !turn.rules) present(turn)
      else requestAnimationFrame(() => panel.current?.querySelector('article')?.scrollIntoView({ block: 'nearest' }))
    } finally {
      // After Stop, a new question may already be running.
      if (work.current === controller) {
        work.current = null
        wait(false)
      }
    }
  }

  async function attach(doc: Doc) {
    setDocs((d) => [...d, doc])
    void store('documents', doc).then(keep)
    // Permission covers what was there when it was given, so new text asks again.
    put({ ...current, docs: [...current.docs, doc.id], share: false, title: current.title || doc.name })
    setNotice([doc.cut && 'Only the first part of ' + doc.name + ' was read, because it is very long.', current.share && 'Sharing with Gemini is off again. Turn it on if this document may be used too.'].filter(Boolean).join(' '))
  }
  async function read(picked?: File) {
    if (!picked || work.current) return
    if (files.length >= MAX_DOCS) return setNotice('A conversation can hold ' + MAX_DOCS + ' documents. Remove one first.')
    const controller = (work.current = new AbortController())
    setNotice('')
    setReading('Opening…')
    try {
      await attach(await readDocument(picked, setReading, controller.signal))
    } catch (error) {
      if (!controller.signal.aborted) setNotice(error instanceof ReadError ? error.message : 'This file could not be read.')
    } finally {
      work.current = null
      setReading('')
    }
  }
  function detach(id: string) {
    void remove('documents', id)
    setDocs(docs.filter((d) => d.id !== id))
    put({ ...current, docs: current.docs.filter((d) => d !== id) })
  }
  function draft(doc: Doc) {
    const { character: found, spellIds } = extract(doc.pages.map((p) => p.text).join('\n\n'), doc.fields, spells)
    setPreview(null)
    setEditing({ character: { ...found, id: crypto.randomUUID() }, spells: spellIds })
  }
  function saveCharacter(next: Character) {
    setCharacters([...characters.filter((c) => c.id !== next.id), next])
    void store('characters', next).then(keep)
    put({ ...current, character: next.id, share: false, since: Date.now(), forgotten: [] })
    setEditing(null)
  }
  function deleteCharacter(id: string) {
    void remove('characters', id)
    setCharacters(characters.filter((c) => c.id !== id))
    put({ ...current, character: '', since: Date.now() })
    setEditing(null)
  }
  async function copy(turn: Turn) {
    const lines = turn.ids.map((id, i) => {
      const s = spells.find((x) => x.id === id)
      return s && '• ' + s.name + (turn.reasons?.[i] ? ': ' + turn.reasons[i] : '')
    })
    try {
      await navigator.clipboard.writeText([turn.question, turn.message, ...(turn.rules ? said(turn.rules) : lines)].filter(Boolean).join('\n'))
      setNotice('Answer copied.')
    } catch {
      setNotice('Your browser didn’t allow copying.')
    }
  }

  // A press that starts inside, such as selecting text, must not close the chat when it ends outside.
  const outside = (e: { clientX: number; clientY: number }) => {
    const r = panel.current!.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }
  const personal = files.length > 0 || !!(character && storyOf(character))
  const last = current.turns[0]
  return (
    <>
      <button className="beeLaunch" onClick={() => open()}>
        {busy ? '🐝 Searching…' : '🐝 Ask Beeatrice'}
      </button>
      <dialog
        className="beeChat"
        ref={panel}
        aria-label="Beeatrice"
        onPointerDown={(e) => {
          pressedOutside.current = e.target === panel.current && outside(e)
        }}
        onClick={(e) => {
          if (e.target === panel.current && pressedOutside.current && outside(e)) close()
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          void read(e.dataTransfer.files[0])
        }}
      >
        <header>
          <strong>🐝 Beeatrice</strong>
          <button type="button" disabled={busy} onClick={start}>
            <Plus size={16} /> New
          </button>
          <button type="button" aria-label="Close Beeatrice" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div className="beeTalk">
          {renaming ? (
            <input
              autoFocus
              aria-label="Conversation name"
              maxLength={60}
              defaultValue={current.title}
              onBlur={(e) => {
                rename(false)
                const title = e.target.value.trim()
                if (title && title !== current.title) put({ ...current, title })
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') {
                  e.preventDefault()
                  e.currentTarget.value = ''
                  e.currentTarget.blur()
                }
              }}
            />
          ) : (
            <select
              aria-label="Conversation"
              disabled={busy}
              value={current.id}
              onChange={(e) => {
                const next = talks.find((t) => t.id === e.target.value)
                if (!next) return
                setCurrent(next)
                pref('conversation', next.id)
              }}
            >
              {!talks.some((t) => t.id === current.id) && <option value={current.id}>New conversation</option>}
              {talks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title || 'Untitled'}
                </option>
              ))}
            </select>
          )}
          {talks.some((t) => t.id === current.id) && (
            <>
              <button type="button" className="beeIcon" aria-label="Rename conversation" title="Rename conversation" onClick={() => rename(true)}>
                <Pencil size={16} />
              </button>
              <button type="button" className="beeIcon" aria-label="Delete conversation" title="Delete conversation" disabled={busy} onClick={deleteTalk}>
                <Trash2 size={16} />
              </button>
            </>
          )}
          {!!current.turns.length && (
            <button
              type="button"
              className="beeText"
              disabled={busy}
              onClick={() => {
                unmirror(current.turns)
                put({ ...current, turns: [], forgotten: [] })
              }}
            >
              Clear history
            </button>
          )}
        </div>
        {!current.turns.length && (
          <p>
            Bzzzt! Tell me your class, level and what you want to do. Try “I want a big boom” or “List Warlock spells from
            Warcraft.” I’ll open the matches in the spell table, and you can keep asking from there.
          </p>
        )}
        <div className="beeWho">
          <UserRound size={17} aria-hidden />
          <select
            aria-label="Character"
            value={character ? character.id : ''}
            onChange={(e) => {
              if (e.target.value === 'new') setEditing({ character: blank(crypto.randomUUID()), spells: [] })
              else put({ ...current, character: e.target.value, share: false, since: Date.now(), forgotten: [] })
            }}
          >
            <option value="">No character · general questions</option>
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {[c.name || 'Unnamed', summary(c)].filter(Boolean).join(' · ')}
              </option>
            ))}
            <option value="new">+ New character…</option>
          </select>
          {character && (
            <button type="button" className="beeIcon" aria-label="Edit character" title="Edit character" onClick={() => setEditing({ character, spells: [] })}>
              <Pencil size={16} />
            </button>
          )}
        </div>
        {!!memory.length && (
          <div className="beeMemory" role="group" aria-label="What Beeatrice remembers">
            <small>Remembering</small>
            {memory.map((label) => (
              <button type="button" key={label} disabled={busy} title={'Forget ' + label} aria-label={'Forget ' + label} onClick={() => put({ ...current, forgotten: [...current.forgotten, label] })}>
                {label} <X size={13} />
              </button>
            ))}
          </div>
        )}
        <div className="beeKind" role="group" aria-label="What you’re asking">
          <button type="button" aria-pressed={!ruling} onClick={() => setRuling(false)}>
            Choose spells
          </button>
          <button type="button" aria-pressed={ruling} onClick={() => setRuling(true)}>
            Ask about rules
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void ask()
          }}
        >
          <textarea
            ref={input}
            dir="auto"
            aria-label="Your question"
            disabled={busy}
            maxLength={MAX_QUESTION}
            value={q}
            onChange={(e) => edit(e.target.value)}
            onPaste={(e) => {
              // A pasted backstory is too long for a question, so it becomes an attachment.
              const text = e.clipboardData.getData('text')
              if (text.length <= MAX_QUESTION || files.length >= MAX_DOCS) return
              e.preventDefault()
              const { pages, cut } = clip([{ page: 0, text }])
              void attach({ id: crypto.randomUUID(), name: 'Pasted text' + (files.length ? ' ' + (files.length + 1) : ''), kind: 'text', pages, cut, added: Date.now() })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void ask()
            }}
            placeholder={ruling ? 'Can I cast two spells in one turn?' : personal ? 'Which spells fit my character’s story?' : 'I’m a level 5 Wizard. Help me escape without concentration.'}
          />
          {(!!files.length || reading) && (
            <div className="beeFiles">
              {files.map((d) => (
                <span key={d.id}>
                  <button type="button" title="Read and correct the text" onClick={() => setPreview(d)}>
                    <FileText size={15} /> {d.name}
                  </button>
                  <button type="button" className="beeIcon" aria-label={'Remove ' + d.name} onClick={() => detach(d.id)}>
                    <X size={14} />
                  </button>
                </span>
              ))}
              {reading && (
                <span role="status">
                  {reading}{' '}
                  <button type="button" onClick={() => work.current?.abort()}>
                    Cancel
                  </button>
                </span>
              )}
            </div>
          )}
          {personal && useAI && !ruling && (
            <label className="beeShare">
              <input type="checkbox" checked={current.share} onChange={() => put({ ...current, share: !current.share })} /> Send short matching passages
              of my {files.length ? 'documents' : 'backstory'} to Google Gemini. When this is off, they stay on this device. Class, level and limits are
              always part of an AI question.
            </label>
          )}
          <div>
            <button type="button" className="beeIcon" aria-label="Attach a document" title="Attach a PDF, Word, Markdown or text file" disabled={!!reading || busy} onClick={() => file.current?.click()}>
              <Paperclip size={18} />
            </button>
            <input
              ref={file}
              type="file"
              hidden
              accept=".pdf,.docx,.txt,.md,.markdown"
              onChange={(e) => {
                void read(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            {!ruling && (<>
            <select aria-label="Class" value={caster} onChange={(e) => choose(e.target.value)}>
              <option value="">Detect class</option>
              {[...new Set(spells.flatMap((s) => s.classes))].sort().map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select aria-label="Highest spell level" value={max} onChange={(e) => limit(+e.target.value)}>
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i} value={i}>
                  {i ? 'Up to spell level ' + i : 'Cantrips only'}
                </option>
              ))}
            </select>
            </>)}
          </div>
          {!ruling && (
          <label>
            <input type="checkbox" checked={focus} onChange={() => toggle(!focus)} /> No concentration
          </label>
          )}
          {linked && !ruling && (
            <label>
              <input type="checkbox" checked={skip} onChange={() => hide(!skip)} /> Skip spells in {linked.name}
            </label>
          )}
          <small>
            {useAI && ruling
              ? 'Common rules questions are answered on this device. For others, your question and the matching rules passages go to Google Gemini, which may use them to improve Google’s products.'
              : useAI
              ? 'AI recommendations send your question, a short summary of this conversation and eligible spell details to Google Gemini. Google may use them to improve its products.'
              : 'Local search uses simpler matching. Nothing you write leaves this device.'}{' '}
            {kept ? 'Conversations are saved in this browser.' : 'This browser can’t save conversations, so they end when the page closes.'}
          </small>
          <button
            type="button"
            className="beeMode"
            disabled={busy}
            onClick={() => {
              pref('localOnly', useAI ? 'yes' : 'no')
              allow(!useAI)
            }}
          >
            {useAI ? 'Switch to local only' : 'Switch to AI search'}
          </button>
          {busy ? (
            // The keys keep these two buttons apart. Reusing one would turn the Stop press into a submit.
            <button
              key="stop"
              type="button"
              className="beeStop"
              onClick={() => {
                work.current?.abort()
                work.current = null
                wait(false)
              }}
            >
              <span className="beeFly" aria-hidden>
                🐝
              </span>{' '}
              Searching… Stop
            </button>
          ) : (
            <button key="find" disabled={failed || !ready || !q.trim()}>{failed ? 'Reload to check DM rules' : ruling ? 'Look it up →' : 'Find spells →'}</button>
          )}
        </form>
        {notice && (
          <p className="beeNotice" role="status">
            {notice}
          </p>
        )}
        <section aria-live="polite">
          {last && !last.alone && !last.rules && !busy && (
            <div className="beeNext" dir={last.he ? 'rtl' : undefined}>
              {(last.he ? followUpsHe : followUps).map((text) => (
                <button type="button" key={text} disabled={failed} onClick={() => void ask(text)}>
                  {text}
                </button>
              ))}
            </div>
          )}
          {current.turns.map((turn, i) => {
            const { question, ids, note, he, message, failure } = turn
            const found = ids.filter((id) => spells.some((s) => s.id === id)).length
            return (
              <article key={(turn.at || i) + question}>
                <b dir="auto">{question}</b>
                <small>{note}</small>
                {turn.read && <small>Read: {turn.read.join(' · ')}</small>}
                {failure && (!found || turn.rules) && <p className="beeNotice" dir={he ? 'rtl' : undefined}>{explain(failure, he)}</p>}
                {turn.rules && <Ruling answer={turn.rules} he={he} />}
                {(message || (!found && !turn.rules)) && (
                  <p dir="auto">
                    {message ||
                      (he
                        ? 'לא מצאתי התאמה. מה הלחש אמור לעשות?'
                        : 'No close match. Can you describe what should happen to the target?')}
                  </p>
                )}
                {!!found && (
                  <div className="beeSpells">
                    {ids.flatMap((id) => spells.find((s) => s.id === id) || []).slice(0, 4).map((s) => (
                      <button type="button" key={s.id} disabled={busy} title={'Open ' + s.name} onClick={() => present(turn, s.id)}>
                        {s.name}
                      </button>
                    ))}
                    {found > 4 && <small>and {found - 4} more</small>}
                  </div>
                )}
                <div className="beeTurn">
                  {!!found && !turn.rules && (
                    <button type="button" disabled={busy} onClick={() => present(turn)}>
                      Show {spellCount(found)} in the table
                    </button>
                  )}
                  <button type="button" className="beeRefine" disabled={busy || !!q.trim()} onClick={() => open(question, !!turn.rules)}>
                    {turn.rules ? 'Edit question' : 'Refine search'}
                  </button>
                  {failure && (
                    <button type="button" disabled={busy} onClick={() => void ask(question, undefined, !!turn.rules)}>
                      <RotateCcw size={14} /> Ask again
                    </button>
                  )}
                  {!failure && !i && found > 0 && found < 40 && !turn.alone && !turn.rules && (
                    <button type="button" disabled={busy || failed} title="Ask the same question and leave out these spells" onClick={() => void ask(question, turn)}>
                      <RotateCcw size={14} /> Other spells
                    </button>
                  )}
                  {!i && !turn.rules && !turn.alone && maybeRules.test(question) && (
                    <button type="button" disabled={busy || failed} title="Look this up in the rules instead" onClick={() => void ask(question, undefined, true)}>
                      Answer from the rules
                    </button>
                  )}
                  {(!!found || turn.rules) && (
                    <button type="button" className="beeIcon" aria-label="Copy answer" title="Copy answer" onClick={() => void copy(turn)}>
                      <Copy size={15} />
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </section>
      </dialog>
      {preview && (
        <DocumentEditor
          doc={preview}
          close={() => setPreview(null)}
          save={(next) => {
            setDocs(docs.map((d) => (d.id === next.id ? next : d)))
            void store('documents', next).then(keep)
            setPreview(null)
          }}
          character={draft}
        />
      )}
      {editing && (
        <CharacterEditor
          key={editing.character.id}
          initial={editing.character}
          found={editing.spells}
          existing={characters.some((c) => c.id === editing.character.id)}
          books={books}
          spells={spells}
          addBook={addBook}
          save={saveCharacter}
          remove={deleteCharacter}
          close={() => setEditing(null)}
        />
      )}
    </>
  )
}

/** Sits above the filters while the table shows an answer. */
export function BeeResults({ turn, refine, close }: { turn: Turn; refine: () => void; close: () => void }) {
  const { question, note, he, message, failure } = turn
  return (
    <section className="beeResults" id="beeResults" tabIndex={-1} aria-label="Beeatrice’s answer">
      <div>
        <strong dir="auto">🐝 {question || 'Spells picked by Beeatrice'}</strong>
        {note && <small>{note}</small>}
        {failure && (
          <p className="beeNotice" dir={he ? 'rtl' : undefined}>
            {explain(failure, he)}{' '}
            {he
              ? 'בינתיים, אלה התאמות פשוטות יותר מהספרייה, בלי AI.'
              : 'These are simpler matches from the library, without AI.'}
          </p>
        )}
        {message && <p dir="auto">{message}</p>}
      </div>
      <div className="beeTurn">
        <button className="btn" onClick={refine}>
          {question ? 'Refine search' : 'Ask Beeatrice'}
        </button>
        <button className="btn" onClick={close}>
          Close results
        </button>
      </div>
    </section>
  )
}
