import { useMemo, useState } from 'react'
import { Dices, ScrollText, Sparkles, Users, X } from 'lucide-react'
import type { Spell } from '../types'
import { findCombos, kinds } from '../utils/combos.mjs'
import { options } from '../utils/library'
import { Dialog } from './Common'
import './tools.css'

export type Combo = ReturnType<typeof findCombos>['combos'][number]
export type Tool = 'combos' | 'party' | 'play'

export function ToolsMenu({ close, choose }: { close: () => void; choose: (t: Tool | 'rules') => void }) {
  const tools = [
    ['combos', Sparkles, 'Combo Finder', 'Spells that work together, and how to cast them'],
    ['party', Users, 'Party Synergy', 'What your group can do together'],
    ['play', Dices, 'Spell Playground', 'Expected damage, charts and an area map'],
    ['rules', ScrollText, 'Rules Assistant', 'Rules questions, answered with the exact text'],
  ] as const
  return (
    <Dialog title="Tools" close={close}>
      <div className="toolList">
        {tools.map(([id, Icon, name, text]) => (
          <button key={id} type="button" onClick={() => choose(id)}>
            <Icon size={22} />
            <span>
              <b>{name}</b>
              <small>{text}</small>
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  )
}

/** Choose a spell by typing part of its name. */
export function SpellPicker({ id, label, spells, value, pick, placeholder = 'Any spell' }: {
  id: string
  label: string
  spells: Spell[]
  value: string
  pick: (id: string) => void
  placeholder?: string
}) {
  const [text, write] = useState(() => spells.find((s) => s.id === value)?.name || '')
  const [seen, see] = useState(value)
  if (seen !== value) {
    see(value)
    write(spells.find((s) => s.id === value)?.name || '')
  }
  return (
    <label>
      {label}
      <span className="pick">
        <input
          list={id}
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            write(e.target.value)
            const found = spells.find((s) => s.name.toLowerCase() === e.target.value.trim().toLowerCase())
            if (found) pick(found.id)
            else if (!e.target.value.trim()) pick('')
          }}
        />
        {!!text && (
          <button type="button" className="icon" aria-label={'Clear ' + label.toLowerCase()} onClick={() => { write(''); pick('') }}>
            <X size={15} />
          </button>
        )}
      </span>
      <datalist id={id}>
        {spells.map((s) => (
          <option key={s.id} value={s.name} />
        ))}
      </datalist>
    </label>
  )
}

export function ComboCard({ combo: c, show }: { combo: Combo; show: (id: string) => void }) {
  return (
    <article className="combo">
      <h3>
        {c.spells.map((id: string, i: number) => (
          <span key={id}>
            {!!i && ' + '}
            <button type="button" onClick={() => show(id)} title={'Open ' + c.names[i]}>
              {c.names[i]}
            </button>
          </span>
        ))}
      </h3>
      <p className="comboTags">
        <span>{c.kind}</span>
        <span>{c.casters === 2 ? (c.who.length ? c.who.join(' and ') : 'Two casters') : c.who.length ? c.who.slice(0, 4).join(', ') + (c.who.length > 4 ? ' and more' : '') : 'One caster'}</span>
        {c.dm && <span className="ask">Ask your DM</span>}
      </p>
      <p>{c.benefit}</p>
      <details>
        <summary>How it works</summary>
        <ol>
          {c.order.map((t: string) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <dl>
          <dt>Costs</dt>
          <dd>{c.slots.join('. ')}.</dd>
          {!!c.weaknesses.length && <dt>Can go wrong</dt>}
          {c.weaknesses.map((t: string) => (
            <dd key={t}>{t}</dd>
          ))}
          {!!c.limits.length && <dt>Keep in mind</dt>}
          {c.limits.map((t: string) => (
            <dd key={t}>{t}</dd>
          ))}
          {!!c.rules.length && <dt>Rules</dt>}
          {c.rules.map((t: string) => (
            <dd key={t}>{t}</dd>
          ))}
          {c.dm && <dt>Your DM decides</dt>}
          {c.dm && <dd>{c.dm}</dd>}
        </dl>
      </details>
    </article>
  )
}

export function ComboFinder({ spells, start, close, show, ask }: { spells: Spell[]; start: string; close: () => void; show: (id: string) => void; ask: (question: string) => void }) {
  const [spell, setSpell] = useState(start)
  const [kind, setKind] = useState('')
  const [casters, setCasters] = useState<0 | 1 | 2>(0)
  const [caster, setCaster] = useState('')
  const chosen = spells.find((s) => s.id === spell)
  const [max, setMax] = useState(Math.max(chosen?.level || 0, 5))
  const [limit, more] = useState(8)
  const { combos, total } = useMemo(() => {
    const mine = caster ? new Set(spells.filter((s) => s.classes.includes(caster)).map((s) => s.id)) : undefined
    return findCombos(spells, { spell: spell || undefined, kind: kind || undefined, casters, max, mine, people: mine && ['The ' + caster, 'Another character'], limit })
  }, [spells, spell, kind, casters, caster, max, limit])
  return (
    <Dialog title="Combo Finder" wide close={close}>
      <div className="editor tool">
        <div className="editGrid comboFields">
          <SpellPicker id="comboSpells" label="Spell" spells={spells} value={spell} pick={(id) => { setSpell(id); setMax(Math.max(max, spells.find((s) => s.id === id)?.level || 0)); more(8) }} />
          <label>
            Your class
            <select value={caster} onChange={(e) => { setCaster(e.target.value); more(8) }}>
              <option value="">Any class</option>
              {options.Class.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Highest spell level
            <select value={max} onChange={(e) => { setMax(+e.target.value); more(8) }}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Casters
            <select value={casters} onChange={(e) => { setCasters(+e.target.value as 0 | 1 | 2); more(8) }}>
              <option value={0}>Alone or together</option>
              <option value={1}>Alone</option>
              <option value={2}>With another caster</option>
            </select>
          </label>
        </div>
        <div className="chips" role="group" aria-label="Kind of combination">
          {['', ...kinds].map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); more(8) }}>
              {k || 'All'}
            </button>
          ))}
        </div>
        <p className="hint" role="status">
          {total ? total + (total === 1 ? ' combination' : ' combinations') + '. Checked against concentration, casting time and duration.' : chosen ? 'No rule here pairs ' + chosen.name + ' with another spell like that. Other ideas may still work at your table.' : 'Nothing fits. Try a higher level or another kind.'}
        </p>
        {combos.map((c) => (
          <ComboCard key={c.id} combo={c} show={show} />
        ))}
        <div className="editBar">
          {total > combos.length && (
            <button type="button" className="btn" onClick={() => more(limit + 12)}>
              Show more
            </button>
          )}
          {chosen && (
            <button type="button" className="btn" onClick={() => ask('What combos well with ' + chosen.name + (caster ? ' for a ' + caster : '') + '?')}>
              🐝 Ask Beeatrice instead
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
