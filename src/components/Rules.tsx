import { useEffect, useRef, useState } from 'react'
import { ScrollText } from 'lucide-react'
import type { Spell } from '../types'
import { askServer } from '../utils/assistant.mjs'
import { explain } from '../utils/failures.mjs'
import { answerRules, type Preference, type RulesAnswer } from '../utils/rules.mjs'
import { get, put } from '../services/books'
import { rulebook } from '../services/rulebook'
import { Dialog } from './Common'
import { Ruling } from './Ruling'
import './tools.css'

type Asked = { question: string; answer?: RulesAnswer; problem?: string }
const examples = ['Can I cast two spells in one turn?', 'What breaks Concentration?', 'Can I cast while grappled?']
const preferences: [Preference, string][] = [['2024', '2024 first'], ['2014', '2014 rules'], ['both', 'Compare both']]

export function RulesAssistant({ spells, house, start, close, show, ask }: { spells: Spell[]; house: string; start: string; close: () => void; show: (id: string) => void; ask: (question: string) => void }) {
  const [question, write] = useState(start)
  const [prefer, choose] = useState<Preference>(() => preferences.find(([p]) => p === get('rulesPreference'))?.[0] || '2024')
  const [asked, set] = useState<Asked[]>([])
  const [busy, wait] = useState(false)
  const work = useRef<AbortController | null>(null)
  const localOnly = get('localOnly') === 'yes'
  async function look(text: string, preference = prefer) {
    text = text.trim()
    if (!text) return
    work.current?.abort()
    const controller = (work.current = new AbortController())
    wait(true)
    write(text)
    const earlier = asked.filter((a) => a.question !== text)
    let next: Asked
    try {
      const rules = await rulebook()
      const answer = await answerRules({
        rules, spells, question: text, before: earlier[0]?.answer?.asked, house, prefer: preference,
        language: /[א-ת]/.test(text) ? 'Hebrew' : 'English',
        ask: localOnly ? undefined : (body: unknown) => askServer(body, fetch, controller.signal),
      })
      next = { question: text, answer }
    } catch {
      next = { question: text, problem: 'The rulebook isn’t on this device yet. Connect to the internet once and ask again.' }
    }
    if (controller.signal.aborted) return
    set([next, ...earlier].slice(0, 8))
    wait(false)
  }
  useEffect(() => {
    if (start) void look(start)
    return () => work.current?.abort()
  }, [])
  const [now, ...before] = asked
  return (
    <Dialog title="Rules Assistant" icon={<ScrollText size={21} />} wide close={close}>
      <div className="editor tool">
        <form className="partyAsk" onSubmit={(e) => { e.preventDefault(); void look(question) }}>
          <input dir="auto" aria-label="Your rules question" placeholder="Can I concentrate on two spells at once?" maxLength={600} value={question} onChange={(e) => write(e.target.value)} />
          <button className="btn gold" disabled={!question.trim() || busy}>
            Ask
          </button>
        </form>
        <label className="between preference">
          Rules preference
          <select
            value={prefer}
            onChange={(e) => {
              const next = e.target.value as Preference
              choose(next)
              put('rulesPreference', next)
              if (now) void look(now.question, next)
            }}
          >
            {preferences.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        {!now && !busy && (
          <div className="chips" role="group" aria-label="Example questions">
            {examples.map((t) => (
              <button key={t} type="button" onClick={() => void look(t)}>
                {t}
              </button>
            ))}
          </div>
        )}
        <div role="status" className="rulesAnswer">
          {busy && <p>Looking it up…</p>}
          {!busy && now && (
            <article className="combo">
              {now.problem && <p>{now.problem}</p>}
              {now.answer?.failure && <p className="hint">{explain(now.answer.failure)} The passages below come straight from the rules.</p>}
              {now.answer && <Ruling answer={now.answer} he={/[א-ת]/.test(now.question)} />}
              {!!now.answer?.spells.length && (
                <div className="comboLinks">
                  {now.answer.spells.map((id) => spells.find((s) => s.id === id)).filter((s) => !!s).map((s) => (
                    <button key={s.id} type="button" className="textButton" onClick={() => show(s.id)}>
                      Open {s.name}
                    </button>
                  ))}
                </div>
              )}
            </article>
          )}
        </div>
        {!!before.length && (
          <section aria-label="Earlier questions">
            <h3>Earlier questions</h3>
            <div className="chips">
              {before.map((a) => (
                <button key={a.question} type="button" onClick={() => void look(a.question)}>
                  {a.question}
                </button>
              ))}
            </div>
          </section>
        )}
        <p className="hint">
          {localOnly ? 'Answers are found on this device, because you chose local only.' : 'Common questions are answered on this device. For others, your question and the matching rules go to Google Gemini.'}{' '}
          Looking for a spell instead?{' '}
          <button type="button" className="textButton inline" onClick={() => ask(question)}>
            Ask Beeatrice
          </button>
        </p>
      </div>
    </Dialog>
  )
}
