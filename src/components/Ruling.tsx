import { useState } from 'react'
import { documentLink, documentName, type RulesAnswer } from '../utils/rules.mjs'
import './ruling.css'

const verdicts = {
  rules: ['Rules as written', 'The quoted passages settle this.'],
  dm: ['Up to your DM', 'The rules leave room here, so this is a reading and not a ruling.'],
  unknown: ['Not found', 'I didn’t find this in the free rules. The full rulebooks or your DM may answer it.'],
} as const

/** A rules answer with the exact passages it rests on. Both editions are one tap apart. */
export function Ruling({ answer, he }: { answer: RulesAnswer; he: boolean }) {
  const [edition, choose] = useState<'2024' | '2014'>(answer.edition)
  const part = answer.parts[edition]
  // Gemini explains only the edition that was asked about.
  const explained = answer.source === 'gemini' && edition === answer.edition
  const [label, meaning] = answer.source === 'gemini' && !explained ? ['Closest passages', ''] : answer.source === 'passages' ? ['Closest passages', ''] : verdicts[answer.sure]
  return (
    <div className="ruling">
      <div className="editions" role="group" aria-label="Rules edition">
        {(['2024', '2014'] as const).map((e) => (
          <button type="button" key={e} aria-pressed={e === edition} onClick={() => choose(e)}>
            {e} rules
          </button>
        ))}
        <span title={meaning}>{label}</span>
      </div>
      {he && !explained && answer.source !== 'gemini' && (
        <p className="hint" dir="rtl">
          בלי AI, התשובה וציטוטי החוקים מופיעים באנגלית.
        </p>
      )}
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
      {part.example && (
        <p dir="auto">
          <b>{he && explained ? 'דוגמה' : 'Example'}</b> {part.example}
        </p>
      )}
      {!!part.except?.length && (
        <>
          <b>{he && explained ? 'יוצאי דופן' : 'Exceptions and limits'}</b>
          <ul dir={he && explained ? 'rtl' : undefined}>
            {part.except.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </>
      )}
      {answer.changed && answer.source === 'guide' && (
        <p>
          <b>Between editions</b> {answer.changed}
        </p>
      )}
      {answer.notes?.map((note) => (
        <p className="tableRule" key={note}>
          {note}
        </p>
      ))}
      {!!part.quotes.length && (
        <details open={answer.source === 'passages'}>
          <summary>
            {part.quotes.length === 1 ? 'The rule itself' : 'The rules themselves'} ({part.quotes.length})
          </summary>
          {part.quotes.map((q, i) => (
            <figure key={q.rule + i}>
              <blockquote>{q.text}</blockquote>
              <figcaption>
                {q.title.replace(/ \[.*/, '')} ·{' '}
                {q.page ? (
                  <a href={documentLink[q.edition as '2024']} target="_blank" rel="noreferrer">
                    {documentName[q.edition as '2024']}, page {q.page}
                  </a>
                ) : q.guide ? (
                  'this library’s summary of the spell, not its full rules'
                ) : (
                  'spell text in this library'
                )}
              </figcaption>
            </figure>
          ))}
        </details>
      )}
      <small>
        {explained ? 'Explained by Gemini from the passages above. It can misread them, so check the quotes. ' : ''}
        Covers the two free rules documents. Official clarifications and paid books aren’t included.
      </small>
    </div>
  )
}
