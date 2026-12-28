import { useMemo, useState } from 'react'
import { ChevronDown, SlidersHorizontal, Sparkles, Star } from 'lucide-react'
import type { Book, Spell } from '../types'
import { findCombos, kinds, misleading, purposes } from '../utils/combos.mjs'
import { options } from '../utils/library'
import { member, nameOf, repertoire } from '../utils/party.mjs'
import { useCharacters } from '../services/characters'
import { Dialog } from './Common'
import { SpellPicker } from './SpellPicker'
import './tools.css'

export type Combo = ReturnType<typeof findCombos>['combos'][number]
/** What a card can lead to. The same for every tool that shows combinations. */
export type Links = {
  show: (id: string) => void
  ask: (question: string) => void
  rule: (question: string) => void
  compare: (ids: string[]) => void
  save: (id: string) => void
  saved: Set<string>
}

const either = (names: string[]) => names.slice(0, 4).join(', ') + (names.length > 4 ? ' and more' : '')

/** The idea first. Everything needed to cast it opens underneath. */
export function ComboCard({ combo, spells, links }: { combo: Combo; spells: Spell[]; links: Links }) {
  // Other spells that do the same share one card. Picking one shows its own steps and limits.
  const [other, swap] = useState('')
  const all = [combo, ...(combo.also || [])]
  const c = all.find((x) => x.id === other) || combo
  // The spell that stays the same in all of them.
  const same = combo.spells.find((id: string) => all.every((x) => x.spells.includes(id)))
  const parts = c.spells.map((id: string) => spells.find((s) => s.id === id)).filter((s: Spell | undefined): s is Spell => !!s)
  const caster = (i: number) => c.who[c.by[i]] || (c.casters === 1 ? '' : ['First caster', 'Second caster'][c.by[i]])
  const careful = [...c.weaknesses, ...c.limits]
  return (
    <article className="combo">
      <h3>{c.name}</h3>
      <p className="comboFor">
        {c.purpose}
        {c.casters === 2 && ' · ' + (c.who.length ? c.who.join(' and ') : 'Two casters')}
        {c.casters === 1 && c.who.length === 1 && ' · ' + c.who[0]}
        {c.dm && <span className="askDm">Ask your DM</span>}
      </p>
      <p>{c.benefit}</p>
      <details>
        <summary>
          How it works{all.length > 1 && ' · ' + (all.length - 1) + ' more ' + (all.length > 2 ? 'spells' : 'spell')} <ChevronDown size={17} aria-hidden="true" />
        </summary>
        {all.length > 1 && (
          <label className="swap">
            Works the same way with
            <select value={c.id} onChange={(e) => swap(e.target.value)}>
              {all.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.names.filter((_: string, i: number) => x.spells[i] !== same).join(' + ')}
                </option>
              ))}
            </select>
          </label>
        )}
        <ol>
          {c.order.map((t: string) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <ul className="comboSpells" aria-label="Spells">
          {parts.map((s: Spell, i: number) => (
            <li key={s.id}>
              <span>
                <button type="button" className="textButton" title={'Open ' + s.name} onClick={() => links.show(s.id)}>
                  {s.name}
                </button>
                <small>{[s.level ? 'Level ' + s.level : 'Cantrip', s.concentration && 'Concentration', caster(i)].filter(Boolean).join(' · ')}</small>
              </span>
              <button type="button" className="icon" aria-pressed={links.saved.has(s.id)} aria-label={(links.saved.has(s.id) ? 'Saved: ' : 'Add to spellbook: ') + s.name} title={links.saved.has(s.id) ? 'In your spellbook' : 'Add to spellbook'} onClick={() => links.save(s.id)}>
                <Star size={17} fill={links.saved.has(s.id) ? 'currentColor' : 'none'} />
              </button>
            </li>
          ))}
        </ul>
        <dl>
          {!c.who.length && (
            <>
              <dt>Who can do it</dt>
              <dd>{c.classes.map(either).join(', together with ')}.{!!c.alone?.length && ' Alone: ' + either(c.alone) + '.'}</dd>
            </>
          )}
          {c.dm && (
            <>
              <dt>Your DM decides</dt>
              <dd>{c.dm}</dd>
            </>
          )}
          {!!careful.length && <dt>Keep in mind</dt>}
          {careful.map((t: string) => (
            <dd key={t}>{t}</dd>
          ))}
          <dt>Rules</dt>
          {c.rules.map((t: string) => (
            <dd key={t}>{t}</dd>
          ))}
          <dd>Edition: {c.edition}.</dd>
        </dl>
        <div className="comboLinks">
          {c.ask && (
            <button type="button" className="textButton" onClick={() => links.rule(c.ask)}>
              Read the rule
            </button>
          )}
          <button type="button" className="textButton" onClick={() => links.compare(c.spells)}>
            Compare
          </button>
          <button type="button" className="textButton" onClick={() => links.ask('How do I get the most out of ' + c.names.join(' and ') + ' together?')}>
            Ask Beeatrice
          </button>
        </div>
      </details>
    </article>
  )
}

const page = 8
export function ComboFinder({ spells, books, start, close, links }: { spells: Spell[]; books: Book[]; start: string; close: () => void; links: Links }) {
  const [spell, setSpell] = useState(start)
  const [kind, setKind] = useState('')
  const [purpose, setPurpose] = useState('')
  const [casters, setCasters] = useState<0 | 1 | 2>(0)
  const [who, setWho] = useState('')
  const [max, setMax] = useState(9)
  const [advanced, unfold] = useState(false)
  const [limit, more] = useState(page)
  const characters = useCharacters()
  const chosen = spells.find((s) => s.id === spell)
  const own = characters.find((c) => 'own:' + c.id === who)
  const mine = useMemo(() => {
    if (!who) return
    if (!own) return { name: 'The ' + who, spells: new Set(spells.filter((s) => s.classes.includes(who)).map((s) => s.id)), guessed: false }
    const book = books.find((b) => b.id === own.bookId)
    const m = member({ id: own.id, profile: own, known: book?.spells || [], prepared: [] })
    // Without a list of spells, the class is all there is to go by. The page says so.
    return { name: nameOf(m), spells: repertoire(m, spells, m.known.length ? 'known' : 'all'), guessed: !m.known.length }
  }, [who, own, spells, books])
  const { combos, total } = useMemo(
    () => findCombos(spells, { spell: spell || undefined, kind: kind || undefined, purpose: purpose || undefined, casters, max, each: 2, mine: mine?.spells, people: mine && [mine.name, 'Another caster'], limit }),
    [spells, spell, kind, purpose, casters, max, mine, limit],
  )
  const wrong = useMemo(() => (spell ? misleading(spells, spell) : []), [spells, spell])
  const set = [who, casters, max < 9, purpose].filter(Boolean).length
  const change = (act: () => void) => { act(); more(page) }
  return (
    <Dialog title="Combo Finder" icon={<Sparkles size={21} />} wide close={close}>
      <div className="editor tool">
        <p>Find spells that work together.</p>
        <SpellPicker id="comboSpells" label="Spell" placeholder="Search for a spell" bare spells={spells} value={spell} pick={(id) => change(() => setSpell(id))} />
        <div className="chips kinds" role="group" aria-label="Kind of combination">
          {['', ...kinds].map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => change(() => { setKind(k); setPurpose('') })}>
              {k || 'All'}
            </button>
          ))}
        </div>
        <div className="between">
          <span role="status">{chosen || set || kind ? total + (total === 1 ? ' idea' : ' ideas') : 'Example combinations'}</span>
          <button type="button" className="textButton" aria-expanded={advanced} onClick={() => unfold(!advanced)}>
            Advanced filters{set ? ' (' + set + ')' : ''} <SlidersHorizontal size={15} />
          </button>
        </div>
        {advanced && (
          <div className="editGrid comboFields">
            <label>
              Who is casting
              <select value={who} onChange={(e) => change(() => setWho(e.target.value))}>
                <option value="">Anyone</option>
                {!!characters.length && (
                  <optgroup label="Your characters">
                    {characters.map((c) => (
                      <option key={c.id} value={'own:' + c.id}>
                        {c.name || c.classes[0].class || 'My character'}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Classes">
                  {options.Class.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label>
              Number of casters
              <select value={casters} onChange={(e) => change(() => setCasters(+e.target.value as 0 | 1 | 2))}>
                <option value={0}>One or two</option>
                <option value={1}>One caster</option>
                <option value={2}>Two casters</option>
              </select>
            </label>
            <label>
              Purpose
              <select value={purpose} onChange={(e) => change(() => { setPurpose(e.target.value); setKind('') })}>
                <option value="">Any purpose</option>
                {Object.keys(purposes).map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label>
              Highest spell level
              <select value={max} onChange={(e) => change(() => setMax(+e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n}>{n}</option>
                ))}
                <option value={9}>Any level</option>
              </select>
            </label>
          </div>
        )}
        {mine?.guessed && <p className="hint">{mine.name} has no spellbook yet, so this uses everything their class can cast.</p>}
        {combos.map((c) => (
          <ComboCard key={c.id} combo={c} spells={spells} links={links} />
        ))}
        {!total && (
          <p>
            {chosen ? 'No combination with ' + chosen.name + ' passed the checks' + (set || kind ? ' with these filters.' : '. It works well on its own.') : 'Nothing fits these filters.'}
          </p>
        )}
        {total > combos.length && (
          <button type="button" className="btn" onClick={() => more(limit + 12)}>
            Show more
          </button>
        )}
        {!!wrong.length && (
          <details className="wrong">
            <summary>
              Often suggested, but it doesn’t work <ChevronDown size={17} aria-hidden="true" />
            </summary>
            {wrong.map((w) => (
              <p key={w.why}>
                <b>{w.names.join(' + ')}</b> {w.why}
              </p>
            ))}
          </details>
        )}
        {chosen && (
          <button type="button" className="textButton" onClick={() => links.ask('What else goes well with ' + chosen.name + (mine && !own ? ' for a ' + who : '') + '?')}>
            Ask Beeatrice for more ideas
          </button>
        )}
      </div>
    </Dialog>
  )
}
