import { useState } from 'react'
import { Search, X } from 'lucide-react'
import type { Spell } from '../types'

/** Choose a spell by typing part of its name. */
export function SpellPicker({ id, label, spells, value, pick, placeholder = 'Any spell', bare = false }: {
  id: string
  label: string
  spells: Spell[]
  value: string
  pick: (id: string) => void
  placeholder?: string
  /** One large search box, with its label only for screen readers. */
  bare?: boolean
}) {
  const [text, write] = useState(() => spells.find((s) => s.id === value)?.name || '')
  const [seen, see] = useState(value)
  if (seen !== value) {
    see(value)
    write(spells.find((s) => s.id === value)?.name || '')
  }
  return (
    <label className={bare ? 'bigPick' : undefined}>
      <span className={bare ? 'sr' : undefined}>{label}</span>
      <span className="pick">
        {bare && <Search size={18} aria-hidden="true" />}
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
