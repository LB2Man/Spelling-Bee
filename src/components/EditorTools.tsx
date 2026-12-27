import { useEffect, useMemo, useState } from 'react'
import { CircleCheck, TriangleAlert } from 'lucide-react'
import type { Spell } from '../types'
import { checkSpell, differences } from '../utils/check.mjs'
import { readHistory, type Version } from '../services/campaign'

/** Things to look at before publishing. None of them stops the DM. */
export function Checks({ spell, fix }: { spell: Spell; fix: (p: Partial<Spell>) => void }) {
  const found = useMemo(() => checkSpell(spell), [spell])
  if (!spell.description.trim()) return null
  return (
    <section className="checks" aria-label="Consistency check">
      {found.length ? (
        <>
          <p>
            <TriangleAlert size={16} /> Worth checking, so filters and Beeatrice match your text:
          </p>
          <ul>
            {found.map((f) => (
              <li key={f.field + f.text}>
                <span>
                  <b>{f.field}</b> {f.text}
                </span>
                {f.fix && (
                  <button type="button" className="textButton" aria-label={'Fix ' + f.field.toLowerCase()} onClick={() => fix(f.fix!)}>
                    Fix
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="fine">
          <CircleCheck size={16} /> The description and the filter details agree.
        </p>
      )}
    </section>
  )
}

export function Differences({ from, to, labels }: { from: Spell; to: Spell; labels: [string, string] }) {
  const rows = differences(from, to)
  if (!rows.length) return <p className="hint">Nothing differs.</p>
  return (
    <div className="differences" tabIndex={0} role="region" aria-label="Changes">
      <table>
        <thead>
          <tr>
            <td />
            <th scope="col">{labels[0]}</th>
            <th scope="col">{labels[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <th scope="row">{r.name}</th>
              <td>{r.before}</td>
              <td>{r.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const actions = { published: 'Published', hidden: 'Hidden from players', restored: 'Original restored' }
export function History({ id, campaign, spell, use }: { id: string; campaign: string; spell: Spell; use: (v: Version) => void }) {
  const [rows, set] = useState<Version[]>()
  const [failed, fail] = useState('')
  const [open, look] = useState('')
  useEffect(() => {
    readHistory(id, campaign).then(set, (e) => fail(e.message))
  }, [id, campaign])
  if (failed) return <p role="alert">{failed}</p>
  if (!rows) return <p className="hint">Loading earlier versions…</p>
  if (!rows.length) return <p className="hint">No earlier versions. Every change you publish from now on is kept here.</p>
  return (
    <ul className="people">
      {rows.map((v) => (
        <li key={v.id}>
          <span>
            {actions[v.action]} <small>{new Date(v.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}{v.mine ? '' : ' · by another DM or the site owner'}</small>
          </span>
          {v.edit && (
            <span className="editBar">
              <button type="button" className="textButton" aria-expanded={open === v.id} onClick={() => look(open === v.id ? '' : v.id)}>
                Compare
              </button>
              <button type="button" className="btn" onClick={() => use(v)}>
                Use this version
              </button>
            </span>
          )}
          {v.edit && open === v.id && <Differences from={v.edit.spell} to={spell} labels={['That version', 'In the editor']} />}
        </li>
      ))}
    </ul>
  )
}
