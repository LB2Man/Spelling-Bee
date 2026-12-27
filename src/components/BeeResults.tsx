import type { Filters } from '../types'
import { explain } from '../utils/failures.mjs'
import type { RulesAnswer } from '../utils/rules.mjs'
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
/** Longer lists stay out of the address, which has a practical length limit. */
export const MAX_PICKS = 60
const key = 'bee:finder:v1'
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
export function mirror(own: Turn[], campaign: string) {
  try {
    const turns = [...own.slice(0, 8), ...mirrored().filter((t) => (t.campaign || '') !== campaign)].slice(0, 24)
    if (turns.length) localStorage.setItem(key, JSON.stringify(turns))
    else localStorage.removeItem(key)
  } catch {
    /* Answers still show without it. */
  }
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
