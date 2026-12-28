import { BookOpen, ChevronDown, ExternalLink } from 'lucide-react'
import { sources, type Part, type RulesAnswer, type Source } from '../utils/rules.mjs'
import './ruling.css'

/** How official an answer is. Only the first four come from an official source. */
const standing = {
  rules: 'Rules as written',
  official: 'Official clarification',
  intent: 'Rules as intended, in the designers’ words',
  optional: 'Optional rule from an older official book',
  common: 'Common interpretation, not an official ruling',
  dm: 'Your DM decides',
  unknown: 'No official answer found',
} as const
const kinds: Record<string, string> = { official: 'Official clarification', intent: 'Designers’ intent', optional: 'Optional rule' }

/** A rules answer: the short version first, then where it comes from. Exact words and exceptions are one tap away. */
export function Ruling({ answer, he }: { answer: RulesAnswer; he: boolean }) {
  const { edition } = answer
  const other = edition === '2024' ? '2014' : '2024'
  const explained = answer.source === 'gemini'
  const spare = answer.parts[other]
  // The other edition is shown only when it matters, and never mixed into the answer.
  const matters = !!spare && !!(spare.short || spare.quotes.length) && (answer.compare || !!answer.changed || edition === '2014')
  return (
    <div className="ruling">
      <h3 dir="auto">{answer.title.replace(/ \[.*/, '')}</h3>
      <p className="standing">
        {standing[answer.sure]}
        {answer.sure !== 'optional' && ' · ' + edition + ' rules'}
      </p>
      {answer.older && <p className="note">The 2024 rules don’t answer this, so this comes from the 2014 rules.</p>}
      {he && !explained && (
        <p className="hint" dir="rtl">
          בלי AI, התשובה וציטוטי החוקים מופיעים באנגלית.
        </p>
      )}
      <Side part={answer.parts[edition]} he={he && explained} open={answer.source === 'passages'} />
      {answer.notes?.map((note) => (
        <p className="note" key={note}>
          {note}
        </p>
      ))}
      {explained && <p className="hint">Gemini explained this from the sources above. It can misread them, so check the exact words.</p>}
      {matters && (
        <details open={answer.compare}>
          <summary>
            {edition === '2024' ? 'What the 2014 rules said' : 'What the 2024 rules say'} <ChevronDown size={17} aria-hidden="true" />
          </summary>
          {answer.changed && <p>{answer.changed}</p>}
          <Side part={spare} he={false} open={false} />
        </details>
      )}
    </div>
  )
}

function Side({ part, he, open }: { part: Part; he: boolean; open: boolean }) {
  const extra = (part.clear || []).slice(part.led ? 1 : 0)
  const from = sources(part)
  return (
    <>
      {part.short && (
        <p className="short" dir="auto">
          {part.short}
        </p>
      )}
      {part.why.split('\n').filter(Boolean).map((line) => (
        <p key={line} dir="auto">
          {line}
        </p>
      ))}
      {extra.map((c) => (
        <p key={c.title}>
          <b>{kinds[c.kind]}:</b> {c.text} {c.more}
        </p>
      ))}
      {(part.example || !!part.except?.length) && (
        <details>
          <summary>
            {he ? 'דוגמה ויוצאי דופן' : part.example ? 'Example and exceptions' : 'Exceptions'} <ChevronDown size={17} aria-hidden="true" />
          </summary>
          {part.example && <p dir="auto">{part.example}</p>}
          {!!part.except?.length && (
            <ul dir={he ? 'rtl' : undefined}>
              {part.except.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
        </details>
      )}
      {!!part.quotes.length && (
        <details open={open}>
          <summary>
            Read the exact words <ChevronDown size={17} aria-hidden="true" />
          </summary>
          {part.quotes.map((q, i) => (
            <figure key={q.rule + i}>
              <figcaption>{q.title.replace(/ \[.*/, '')}</figcaption>
              <blockquote>{q.text}</blockquote>
            </figure>
          ))}
        </details>
      )}
      {!!from.length && (
        <div className="sources">
          <BookOpen size={20} aria-hidden="true" />
          <div>
            {books(from).map(([name, rows]) => (
              <div key={name}>
                <b>Source: {name}</b>
                {rows.map((s) => (
                  <p key={s.key}>
                    {s.section}
                    {kinds[s.kind] && <> · {kinds[s.kind]}</>}
                    {s.link ? (
                      <a href={s.link} target="_blank" rel="noreferrer">
                        {s.note || 'Read the official answer'} <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    ) : (
                      s.note && <small>{s.note}</small>
                    )}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
function books(rows: Source[]) {
  const out = new Map<string, Source[]>()
  for (const s of rows) {
    const name = s.book + (s.year ? ' (' + s.year + ')' : '')
    out.set(name, [...(out.get(name) || []), s])
  }
  return [...out]
}
