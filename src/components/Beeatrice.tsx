import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Spell, Book, Filters } from '../types'
import { askServer, explain, recommend } from '../utils/assistant.mjs'
import './beeatrice.css'

/** One question and its answer. The spells themselves are shown in the library table. */
export type Turn = {
  question: string
  ids: string[]
  note: string
  he: boolean
  reasons?: string[]
  message?: string
  failure?: string
  table?: Filters
}
/** Longer lists stay out of the address, which has a practical length limit. */
export const MAX_PICKS = 60
const key = 'bee:finder:v1'
export function history(): Turn[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(rows)
      ? rows
          .filter((t) => t && typeof t.question === 'string' && typeof t.note === 'string' && Array.isArray(t.ids))
          .slice(0, 8)
      : []
  } catch {
    return []
  }
}
const spellCount = (n: number) => n + (n === 1 ? ' spell' : ' spells')

export function Beeatrice({ spells, book, show, failed, control }: {
  spells: Spell[]
  book?: Book
  show: (t: Turn) => void
  failed: boolean
  /** Lets the results bar reopen the chat with a question to edit. */
  control: RefObject<(question?: string) => void>
}) {
  const panel = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const pressedOutside = useRef(false)
  const [turns, set] = useState(history)
  const [q, edit] = useState('')
  const [busy, wait] = useState(false)
  const [useAI, allow] = useState(() => {
    try {
      return localStorage.getItem('bee:localOnly') !== 'yes'
    } catch {
      return true
    }
  })
  const [caster, choose] = useState('')
  const [max, limit] = useState(9)
  const [focus, toggle] = useState(false)
  const [skip, hide] = useState(false)
  const close = () => panel.current?.close()
  function open(question?: string) {
    if (question) edit(question.slice(0, 599) + ' ')
    if (!panel.current?.open) panel.current?.showModal()
    input.current?.focus()
  }
  useEffect(() => {
    control.current = open
  })
  function save(next: Turn[]) {
    set(next)
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
    } catch {
      /* History is a convenience. Answers still show without it. */
    }
  }
  function present(turn: Turn) {
    close()
    show(turn)
  }
  async function ask() {
    const question = q.trim()
    if (!question || busy || failed) return
    wait(true)
    const exclude = skip && book ? book.spells : []
    const result = await recommend({ spells, question, max, caster, exclude, focus, ask: useAI ? askServer : undefined })
    const via = { ai: 'Gemini', catalog: 'Catalog', local: result.failure ? 'Local matches' : 'Local' }[result.via]
    const turn: Turn = {
      question,
      ids: result.ids,
      note: [result.intent, via, ...result.filters].filter(Boolean).join(' · '),
      he: /[א-ת]/.test(question),
      reasons: result.reasons,
      message: result.message,
      failure: result.failure,
      table: result.table,
    }
    save([turn, ...turns].slice(0, 8))
    edit('')
    wait(false)
    if (turn.ids.length) present(turn)
    else requestAnimationFrame(() => panel.current?.querySelector('article')?.scrollIntoView({ block: 'nearest' }))
  }
  // A press that starts inside, such as selecting text, must not close the chat when it ends outside.
  const outside = (e: { clientX: number; clientY: number }) => {
    const r = panel.current!.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }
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
      >
        <header>
          <strong>🐝 Beeatrice</strong>
          <button disabled={busy} onClick={() => save([])}>
            Clear history
          </button>
          <button aria-label="Close Beeatrice" onClick={close}>
            ✕
          </button>
        </header>
        <p>
          Bzzzt! Tell me your class, level and what you want to do. Try “I want a big boom” or “List Warlock spells from
          Warcraft.” I’ll open the matches in the spell table.
        </p>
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
            maxLength={600}
            value={q}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void ask()
            }}
            placeholder="I’m a level 5 Wizard. Help me escape without concentration."
          />
          <div>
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
          </div>
          <label>
            <input type="checkbox" checked={focus} onChange={() => toggle(!focus)} /> No concentration
          </label>
          {book && (
            <label>
              <input type="checkbox" checked={skip} onChange={() => hide(!skip)} /> Skip spells in {book.name}
            </label>
          )}
          <small>
            {useAI
              ? 'AI recommendations send your question and eligible spell details to Google Gemini. Google may use them to improve its products.'
              : 'Local search uses simpler matching on this device.'}{' '}
            Last 8 searches saved here.
          </small>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              try {
                localStorage.setItem('bee:localOnly', useAI ? 'yes' : 'no')
              } catch {
                /* The choice still applies until the page closes. */
              }
              allow(!useAI)
            }}
          >
            {useAI ? 'Switch to local only' : 'Switch to AI search'}
          </button>
          <button disabled={failed || busy || !q.trim()}>
            {failed ? 'Reload to check DM rules' : busy ? 'Searching…' : 'Find spells →'}
          </button>
        </form>
        <section aria-live="polite">
          {turns.map((turn, i) => {
            const { question, ids, note, he, message, failure } = turn
            const found = ids.filter((id) => spells.some((s) => s.id === id)).length
            return (
              <article key={i + question}>
                <b dir="auto">{question}</b>
                <small>{note}</small>
                {failure && !found && <p className="beeNotice" dir={he ? 'rtl' : undefined}>{explain(failure, he)}</p>}
                {(message || !found) && (
                  <p dir="auto">
                    {message ||
                      (he
                        ? 'לא מצאתי התאמה. מה הלחש אמור לעשות?'
                        : 'No close match. Can you describe what should happen to the target?')}
                  </p>
                )}
                <div className="beeTurn">
                  {!!found && (
                    <button type="button" disabled={busy} onClick={() => present(turn)}>
                      Show {spellCount(found)} in the table
                    </button>
                  )}
                  <button type="button" className="beeRefine" disabled={busy || !!q.trim()} onClick={() => open(question)}>
                    Refine search
                  </button>
                </div>
              </article>
            )
          })}
        </section>
      </dialog>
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
