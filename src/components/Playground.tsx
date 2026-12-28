import { useMemo, useState } from 'react'
import { ChevronDown, Dices, X } from 'lucide-react'
import type { Spell } from '../types'
import { calculate, highestSlot, model, tier, type Against, type Defense, type Model } from '../utils/damage.mjs'
import { spellNumbers, totalLevel } from '../utils/character.mjs'
import { useCharacters } from '../services/characters'
import { areaOf } from '../utils/area.mjs'
import { targets as targetsOf } from '../utils/metadata.mjs'
import { AreaMap } from './AreaMap'
import { Chart, seriesColors } from './Charts'
import { Dialog } from './Common'
import { SpellPicker } from './SpellPicker'
import './playground.css'

const one = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en')
const percent = (n: number) => (n > 0 && n < 0.01 ? '<1%' : Math.round(n * 100) + '%')
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
const signed = (n: number) => (n < 0 ? '−' + -n : '+' + n)
type Cast = { slot: number; level: number; variant?: number }
type View = 'chances' | 'growth' | 'ac' | 'save'

/** What two or more dice results have in common once there are more than about 40 of them. */
function bins(d: number[]) {
  const first = Math.max(0, d.findIndex((p) => p > 1e-5)),
    last = d.reduce((m, p, i) => (p > 1e-5 ? i : m), 0),
    size = Math.ceil((last - first + 1) / 40)
  // No damage at all is its own column, because a miss isn't a low roll.
  const from = first === 0 && last > 0 ? 1 : first
  const out = first === 0 ? [{ from: 0, to: 0, p: d[0] || 0 }] : []
  for (let i = from; i <= last; i += size) out.push({ from: i, to: Math.min(last, i + size - 1), p: d.slice(i, i + size).reduce((a, b) => a + b, 0) })
  return out
}

export function Playground({ spells, start, area, close, show }: { spells: Spell[]; start: string; area?: boolean; close: () => void; show: (id: string) => void }) {
  const damaging = useMemo(() => spells.filter((s) => s.damage?.dice), [spells])
  const [id, setId] = useState(start || (damaging.some((s) => s.id === 'fireball') ? 'fireball' : damaging[0]?.id || ''))
  const [tab, setTab] = useState<'damage' | 'area'>(area ? 'area' : 'damage')
  const spell = spells.find((s) => s.id === id)
  const [others, setOthers] = useState<string[]>([])
  const [slot, setSlot] = useState(0)
  const [level, setLevel] = useState(Math.max(5, (spell?.level || 0) * 2 - 1))
  const [variant, setVariant] = useState(0)
  // Left empty, these follow the character level.
  const [own, setOwn] = useState<{ mod?: number; attack?: number; dc?: number }>({})
  const [ac, setAc] = useState(15)
  const [save, setSave] = useState(2)
  const [roll, setRoll] = useState<Against['roll']>('normal')
  const [defenses, setDefenses] = useState<Record<string, Defense>>({})
  const [targets, setTargets] = useState(1)
  const [view, setView] = useState<View>('chances')
  const characters = useCharacters()
  /** Takes the level and spell numbers from a saved character, so nobody types them twice. */
  function use(characterId: string) {
    const c = characters.find((x) => x.id === characterId)
    if (!c) return setOwn({})
    const n = spellNumbers(c), score = n.ability ? c.abilities[n.ability] : undefined
    setLevel(Math.min(20, Math.max(1, totalLevel(c))))
    setOwn({ mod: score === undefined ? undefined : Math.floor((score - 10) / 2), attack: n.attack, dc: n.dc })
  }
  function pick(next: string) {
    const s = spells.find((x) => x.id === next)
    if (!s) return
    setId(next)
    setSlot(0)
    setVariant(0)
    setDefenses({})
    setTargets(1)
    setOthers((o) => o.filter((x) => x !== next))
    setLevel((l) => Math.max(l, s.level * 2 - 1))
  }

  const proficiency = 2 + Math.floor((level - 1) / 4),
    mod = own.mod ?? (level >= 8 ? 5 : level >= 4 ? 4 : 3),
    attack = own.attack ?? proficiency + mod,
    dc = own.dc ?? 8 + proficiency + mod
  const against: Against = { attack, dc, ac, save, mod, roll, defenses }
  const cast: Cast = { slot: Math.max(slot, spell?.level || 0), level, variant }
  const m = spell && model(spell, cast)
  const compared = others.map((o) => spells.find((s) => s.id === o)).filter((s): s is Spell => !!s)
  const lines = [spell, ...compared].flatMap((s, i) => {
    if (!s) return []
    const read = model(s, i ? { slot: cast.slot, level } : cast)
    return read.ok ? [{ s, read, color: seriesColors[i], cast: i ? { slot: cast.slot, level } : cast }] : []
  })
  const rolls = new Set(lines.flatMap((l) => l.read.stages.map((g) => g.roll)))
  const result = m?.ok ? calculate(m, against) : undefined
  const attacks = !!m?.ok && m.stages.some((g) => g.roll === 'attack'),
    saves = m?.ok ? m.stages.find((g) => g.roll === 'save') : undefined
  const shots = m?.ok ? m.stages.find((g) => (g.count || 1) > 1) : undefined
  const several = !!spell && !shots && (!!areaOf(spell) || targetsOf(spell).includes('Multiple creatures'))
  const people = several ? targets : 1

  const views: [View, string][] = [['chances', 'Chances'], ['growth', spell?.level ? 'By slot' : 'By character level'], ...(rolls.has('attack') ? [['ac', 'By Armor Class'] as [View, string]] : []), ...(rolls.has('save') ? [['save', 'By save'] as [View, string]] : [])]
  const shown = views.some(([v]) => v === view) ? view : 'chances'
  const steps = !spell?.level ? [1, 5, 11, 17] : range(spell.level, highestSlot)
  const xs = shown === 'growth' ? steps : shown === 'ac' ? range(8, 26) : range(-4, 14)
  const value = (l: { s: Spell; read: Model; cast: Cast }, x: number) => {
    if (shown === 'growth') {
      const read = model(l.s, { ...l.cast, ...(spell?.level ? { slot: x } : { level: x }) })
      return read.ok ? calculate(read, against).expected : 0
    }
    return calculate(l.read, { ...against, ...(shown === 'ac' ? { ac: x } : { save: x }) }).expected
  }
  const spread = result && shown === 'chances' ? bins(result.distribution) : []
  const number = (label: string, value: number, set: (n: number) => void, min: number, max: number) => (
    <label>
      {label}
      <input type="number" min={min} max={max} value={value} onChange={(e) => set(Math.min(max, Math.max(min, Math.round(+e.target.value) || 0)))} />
    </label>
  )
  const growth = spell && m?.ok ? steps.map((n) => { const r = model(spell, { ...cast, ...(spell.level ? { slot: n } : { level: n }) }); return r.ok ? calculate(r, against).expected : 0 }) : []
  const here = spell?.level ? steps.indexOf(cast.slot) : tier(level) - 1
  return (
    <Dialog title="Spell Playground" icon={<Dices size={21} />} wide close={close}>
      <div className="editor tool playground">
        <div className="chips" role="group" aria-label="Part of the playground">
          <button type="button" aria-pressed={tab === 'damage'} onClick={() => setTab('damage')}>
            Damage
          </button>
          <button type="button" aria-pressed={tab === 'area'} onClick={() => setTab('area')}>
            Area map
          </button>
        </div>
        <div className="editGrid fields">
          <SpellPicker id="playSpells" label="Spell" spells={tab === 'damage' ? damaging : spells} value={id} pick={pick} placeholder="Choose a spell" />
          {tab === 'damage' && !!spell?.level && (
            <label>
              Slot level
              <select value={cast.slot} onChange={(e) => setSlot(+e.target.value)}>
                {range(spell.level, highestSlot).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          )}
          {tab === 'damage' && m?.ok && m.variants.length > 0 && (
            <label>
              Situation
              <select value={variant} onChange={(e) => setVariant(+e.target.value)}>
                {m.variants.map((v, i) => (
                  <option key={v} value={i}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tab === 'damage' && !spell?.level && number('Character level', level, setLevel, 1, 20)}
          {tab === 'damage' && m?.ok && (
            <>
              {rolls.has('attack') && number('Target’s Armor Class', ac, setAc, 5, 30)}
              {rolls.has('save') && number('Target’s save modifier', save, setSave, -5, 20)}
              {several && number('Targets', targets, setTargets, 1, 50)}
            </>
          )}
        </div>
        {tab === 'area' && <AreaMap key={id} spell={spell} use={m?.ok ? (n) => { setTargets(n); setTab('damage') } : undefined} />}
        {tab === 'damage' && m && !m.ok && (
          <p className="localMode">
            <b>No calculation for {spell?.name}.</b> {m.why}
          </p>
        )}
        {tab === 'damage' && m?.ok && result && spell && (
          <>
            <details>
              <summary>
                <span>
                  Your numbers and resistances <small>{[spell.level && 'Level ' + level, rolls.has('attack') && 'attack ' + signed(attack), rolls.has('save') && 'save DC ' + dc].filter(Boolean).join(' · ')}</small>
                </span>
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
            <div className="editGrid fields">
              {!!characters.length && (
                <label>
                  Use a character
                  <select defaultValue="" onChange={(e) => use(e.target.value)}>
                    <option value="">Typical numbers</option>
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name || c.classes[0].class || 'My character'}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!!spell.level && number('Character level', level, setLevel, 1, 20)}
              {(lines.some((l) => l.read.usesMod) || own.mod !== undefined) && number('Spellcasting modifier', mod, (n) => setOwn({ ...own, mod: n }), -5, 10)}
              {rolls.has('attack') && number('Spell attack bonus', attack, (n) => setOwn({ ...own, attack: n }), -5, 20)}
              {rolls.has('save') && number('Save DC', dc, (n) => setOwn({ ...own, dc: n }), 5, 30)}
              {(rolls.has('attack') || rolls.has('save')) && (
                <label>
                  {rolls.has('attack') ? (rolls.has('save') && !attacks ? 'Attack or target’s save' : 'Your attack roll') : 'Target’s save roll'}
                  <select value={roll} onChange={(e) => setRoll(e.target.value as Against['roll'])}>
                    <option value="normal">Normal</option>
                    <option value="advantage">Advantage</option>
                    <option value="disadvantage">Disadvantage</option>
                  </select>
                </label>
              )}
              {m.types.map((t) => (
                <label key={t}>
                  {t === 'Its damage' ? 'Damage' : t + (/type|damage/i.test(t) ? '' : ' damage')}
                  <select value={defenses[t] || 'normal'} onChange={(e) => setDefenses({ ...defenses, [t]: e.target.value as Defense })}>
                    <option value="normal">Normal</option>
                    <option value="resistant">Resistant</option>
                    <option value="vulnerable">Vulnerable</option>
                    <option value="immune">Immune</option>
                  </select>
                </label>
              ))}
            </div>
            </details>
            <section className="results" aria-label="Results">
              <p className="expected" role="status">
                <strong>{one(result.expected * people)}</strong> expected damage
                {people > 1 ? ' in total, ' + one(result.expected) + ' to each of ' + people + ' targets' : shots ? ' if ' + (shots.count === 2 ? 'both ' : 'all ' + shots.count + ' ') + shots.name + 's have the same target' : ''}
                {m.each && ', ' + m.each}
              </p>
              <dl>
                <div>
                  <dt>{attacks ? 'On a hit' : saves ? 'On a failed save' : 'Damage'}</dt>
                  <dd>
                    {result.min}–{result.max}
                  </dd>
                </div>
                <div>
                  <dt>Dice average</dt>
                  <dd>{one(result.dice)}</dd>
                </div>
                {result.hit !== undefined && (
                  <div>
                    <dt>Chance to hit</dt>
                    <dd>{percent(result.hit)}</dd>
                  </div>
                )}
                {result.crit !== undefined && (
                  <div>
                    <dt>Critical hit</dt>
                    <dd>
                      {percent(result.crit)} <small>up to {result.critMax}</small>
                    </dd>
                  </div>
                )}
                {result.fails !== undefined && (
                  <div>
                    <dt>{saves?.ability} save fails</dt>
                    <dd>
                      {percent(result.fails)} <small>{saves?.half ? 'half on a success' : 'nothing on a success'}</small>
                    </dd>
                  </div>
                )}
                {here > 0 && growth.length > 1 && (
                  <div>
                    <dt>{spell.level ? 'More than slot ' + steps[here - 1] : 'More than before'}</dt>
                    <dd>{signed(Math.round((growth[here] - growth[here - 1]) * people * 10) / 10)}</dd>
                  </div>
                )}
              </dl>
            </section>
            {(m.unsure || !!m.notes.length) && (
              <details open={m.unsure}>
                <summary>{m.unsure ? 'Uncertain: check these points' : 'What this includes'}</summary>
                <ul>
                  {m.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </details>
            )}
            <div className="chips" role="group" aria-label="Chart">
              {views.map(([v, name]) => (
                <button key={v} type="button" aria-pressed={shown === v} onClick={() => setView(v)}>
                  {name}
                </button>
              ))}
            </div>
            {shown === 'chances' ? (
              <Chart
                title={'Chance of each result, ' + spell.name + (people > 1 ? ', one target' : '')}
                kind="columns"
                labels={spread.map((b) => String(b.from))}
                xName="Damage"
                series={[{ name: 'Chance', color: seriesColors[0], values: spread.map((b) => b.p) }]}
                format={(n) => (n && n < 0.1 ? (n * 100).toFixed(1).replace(/\.0$/, '') + '%' : Math.round(n * 100) + '%')}
                describe={(i) => (spread[i].from === spread[i].to ? spread[i].from + ' damage' : spread[i].from + ' to ' + spread[i].to + ' damage')}
              />
            ) : (
              <Chart
                title={'Expected damage to one target ' + (shown === 'growth' ? (spell.level ? 'by slot level' : 'by character level') : shown === 'ac' ? 'by Armor Class' : 'by save modifier')}
                kind={shown === 'growth' && lines.length === 1 ? 'columns' : 'lines'}
                labels={xs.map((n) => (shown === 'save' ? signed(n) : String(n)))}
                xName={shown === 'growth' ? (spell.level ? 'Slot level' : 'Character level') : shown === 'ac' ? 'Armor Class' : 'Save modifier'}
                series={lines.map((l) => ({ name: l.s.name, color: l.color, values: xs.map((x) => value(l, x)) }))}
                format={one}
                now={shown === 'growth' ? here : xs.indexOf(shown === 'ac' ? ac : save)}
                describe={(i) => (shown === 'growth' ? (spell.level ? 'Slot level ' : 'Character level ') + xs[i] : shown === 'ac' ? 'Armor Class ' + xs[i] : 'Save modifier ' + signed(xs[i]))}
              />
            )}
            <section>
              <h3>Compare with other spells</h3>
              {!!compared.length && (
                <ul className="versus">
                  {[spell, ...compared].map((s, i) => {
                    const line = lines.find((l) => l.s.id === s.id)
                    return (
                      <li key={s.id}>
                        <i style={{ background: seriesColors[i] }} />
                        <button type="button" className="link" onClick={() => show(s.id)}>
                          {s.name}
                        </button>
                        <span>{line ? one(calculate(line.read, against).expected) : 'Can’t be calculated'}</span>
                        <small>{line && (s.level ? 'slot ' + Math.max(cast.slot, s.level) : 'cantrip') + (line.read.each ? ', ' + line.read.each : '') + (line.read.unsure ? ', uncertain' : '')}</small>
                        {i > 0 && (
                          <button type="button" className="icon" aria-label={'Remove ' + s.name} onClick={() => setOthers(others.filter((o) => o !== s.id))}>
                            <X size={15} />
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
              {compared.length < 3 && (
                <SpellPicker
                  key={others.length}
                  id="versusSpells"
                  label="Add a spell to compare"
                  spells={damaging.filter((s) => s.id !== id && !others.includes(s.id))}
                  value=""
                  pick={(o) => {
                    if (!o) return
                    setOthers([...others, o])
                    if (shown === 'chances') setView('growth')
                  }}
                  placeholder="Up to three"
                />
              )}
              {!!compared.length && <p className="hint">Expected damage to one target. All spells face the same Armor Class and save modifier, even when their saves use different abilities. Resistances count for damage types the spells share.</p>}
            </section>
          </>
        )}
      </div>
    </Dialog>
  )
}
