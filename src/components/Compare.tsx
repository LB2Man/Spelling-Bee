import { useState } from 'react'
import { Scale, X } from 'lucide-react'
import type { Spell } from '../types'
import { flags, checks, level, list, sourceName } from '../utils/library'
import { areaShapes, averageDamage } from '../utils/metadata.mjs'
import { Dialog } from './Common'
import './compare.css'

export const MAX_COMPARE = 4

const facts: [string, (s: Spell) => string][] = [
  ['Level', (s) => level(s.level)],
  ['School', (s) => s.school],
  ['Classes', (s) => s.classes.join(', ')],
  ['Casting time', (s) => s.castingTime],
  ['Range', (s) => s.range],
  ['Duration', (s) => s.duration],
  ['Concentration', (s) => (s.concentration ? 'Yes' : 'No')],
  ['Ritual', (s) => (s.ritual ? 'Yes' : 'No')],
  ['Components', (s) => flags.slice(0, 3).filter((_, i) => checks(s)[i]).map((f) => f[0]).join(', ')],
  ['Material cost', (s) => (s.components.cost ? s.components.cost.toLocaleString('en') + ' gp' + (s.components.consumed ? ', consumed' : '') : 'None')],
  ['Damage', (s) => s.damage?.dice || (s.damage ? 'See description' : 'None')],
  ['Average damage', (s) => (s.damage ? String(averageDamage(s) ?? 'Varies') : '')],
  ['Damage type', (s) => list(s.damage?.type).join(', ')],
  ['Saving throw', (s) => list(s.savingThrow).join(', ') || 'None'],
  ['Attack', (s) => list(s.attack).join(', ')],
  ['Area', (s) => s.areaOfEffect || areaShapes(s).join(', ')],
  ['Healing', (s) => (s.healing ? 'Yes' : 'No')],
  ['Conditions', (s) => list(s.conditions).join(', ')],
  ['Higher levels', (s) => (s.higherLevels || (s.scalable ? 'Improves. See the book.' : 'No change listed')).replace(/\*\*/g, '')],
  ['Sourcebook', (s) => sourceName(s.source) + ' · ' + s.edition],
  ['DM changes', (s) => (s.modified ? 'Changed by your DM' + (s.dmNote ? ': ' + s.dmNote : '') : 'None')],
]

/** Floats at the bottom while at least one spell is chosen. */
export function CompareTray({ open, show, spells, remove, clear, ask }: { open: boolean; show: (open: boolean) => void; spells: Spell[]; remove: (id: string) => void; clear: () => void; ask: (question: string) => void }) {
  const [differences, only] = useState(false)
  if (!spells.length) return null
  const rows = facts
    .map(([name, read]) => {
      const values = spells.map((s) => read(s) || '—')
      return { name, values, same: values.every((v) => v === values[0]) }
    })
    .filter((r) => r.values.some((v) => v !== '—'))
  const visible = differences && spells.length > 1 ? rows.filter((r) => !r.same) : rows
  return (
    <>
      <section className="compareTray" aria-label="Spells to compare">
        <div>
          {spells.map((s) => (
            <button key={s.id} aria-label={'Remove ' + s.name + ' from comparison'} onClick={() => remove(s.id)}>
              {s.name} <X size={14} />
            </button>
          ))}
        </div>
        <button className="link" onClick={clear}>
          Clear all
        </button>
        <button className="btn gold" disabled={spells.length < 2} title={spells.length < 2 ? 'Add another spell first' : undefined} onClick={() => show(true)}>
          <Scale size={17} /> Compare {spells.length > 1 ? spells.length : ''}
        </button>
      </section>
      {open && spells.length > 1 && (
        <Dialog title="Compare spells" icon={<Scale size={21} />} wide close={() => show(false)}>
          <label className="descCheck">
            <input type="checkbox" checked={differences} onChange={() => only(!differences)} /> Show differences only
          </label>
          <div className="scroll compareScroll" tabIndex={0} role="region" aria-label="Comparison table">
            <table>
              <thead>
                <tr>
                  <td />
                  {spells.map((s) => (
                    <th key={s.id} scope="col">
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.name} className={r.same ? '' : 'differs'}>
                    <th scope="row">{r.name}</th>
                    {r.values.map((v, i) => (
                      <td key={spells[i].id}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">Average damage is for one roll at the lowest slot, before saving throws or misses.</p>
          <div className="dialogFoot">
            <button className="btn" onClick={() => show(false)}>
              Close comparison
            </button>
            <button
              className="btn gold"
              onClick={() => {
                show(false)
                ask('Which suits me best: ' + spells.map((s) => s.name).join(' or ') + '?')
              }}
            >
              🐝 Ask Beeatrice
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
