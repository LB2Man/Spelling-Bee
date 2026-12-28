import { useEffect, useState, useRef } from 'react'
import {
  Search,
  ChevronDown,
  BookOpen,
  X,
  SlidersHorizontal,
  Check,
  Ban,
  WandSparkles,
  Shield, Layers,
  ArrowUp,
  ArrowDown,
  LayoutGrid,
  List,
  Link2,
} from 'lucide-react'
import { NOT, filterGroups, flags, levels, options, sorts, writePref } from '../utils/library'
import type { Pref, Mode } from '../types'
import { School } from './Icons'
import { Dialog } from './Common'
import { MAX_PICKS } from './BeeResults'

const write = (f: Pref['filters'], k: string, values: string[]) => {
  const next = { ...f, [k]: values }
  if (!values.length) delete next[k]
  return next
}
/** Two opposite answers need no "leave out" state. */
const plain = (k: string) => options[k].length === 2 || k === 'Highest cost'
export function Filters({
  p,
  set,
  books,
  count,
  view,
  setView,
  share,
  bee,
}: {
  p: Pref
  set: (p: Pref) => void
  books: boolean
  count: number
  view: Mode
  setView: (v: Mode) => void
  share: (params: URLSearchParams) => void
  /** Beeatrice's list of spells, shown as one more removable filter. */
  bee?: { ids: string[]; clear: () => void }
}) {
  const [menu, show] = useState(''),
    [more, expand] = useState(false)
  const [full,showFull]=useState(()=>{try{return localStorage.getItem('bee:columns')==='yes'}catch{return false}})
  useEffect(()=>{document.documentElement.classList.toggle('fullColumns',full)},[full])
  const input = useRef<HTMLInputElement>(null),
    group = useRef<HTMLDivElement>(null)
  const f = p.filters,
    all = Object.entries(f).flatMap(([k, v]) => v.map((a) => [k, a]))
  const advanced = all.filter(([k]) => !['Level', 'Class', 'School'].includes(k)).length
  function toggle(k: string, v: string) {
    const values = f[k] || []
    set({ ...p, filters: write(f, k, values.includes(v) ? values.filter((t) => t !== v) : [...values, v]) })
  }
  /** Off, then included, then left out, then off again. */
  function cycle(k: string, v: string) {
    const on = f[k]?.includes(v),
      off = f[NOT + k]?.includes(v)
    const next = write(f, k, on ? f[k].filter((t) => t !== v) : off ? f[k] || [] : [...(f[k] || []), v])
    set({ ...p, filters: write(next, NOT + k, on ? [...(f[NOT + k] || []), v] : (f[NOT + k] || []).filter((t) => t !== v)) })
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') show('')
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    function outside(e: Event) {
      if (!group.current?.contains(e.target as Node)) show('')
    }
    document.addEventListener('keydown', keys)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('keydown', keys)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [])
  const opts = (key: string, drop = false) => (
    <div className={drop ? 'optionList' : 'chips'}>
      {options[key].map((v) => {
        const on = f[key]?.includes(v) ?? false
        const off = f[NOT + key]?.includes(v) ?? false
        const name = key==='Level'&&v!=='Cantrip'?'Level '+v:v
        return (
          <button type="button" key={v} className={off ? 'excluded' : undefined} aria-label={off ? 'Without ' + name : name} aria-pressed={on || off} onClick={() => (drop || plain(key) ? toggle(key, v) : cycle(key, v))}>
            {key === 'School' && <School name={v} size={18} />}
            {key==="Level"&&v!=="Cantrip"?"Level "+v:v}
            {on && <Check size={15} />}
            {off && <Ban size={15} />}
          </button>
        )
      })}
    </div>
  )
  const select = (k: string, label: string, icon: React.ReactNode) => (
    <div className="drop">
      <button className="control" aria-expanded={menu === k} onClick={() => show(menu === k ? '' : k)}>
        {icon}
        <span>
          {f[k]?.length === 1 ? (k==='Level'&&f[k][0]!=='Cantrip'?'Level '+f[k][0]:f[k][0]) : f[k]?.length ? f[k].length + ' ' + label : 'All ' + label}
        </span>
        <ChevronDown size={16} />
      </button>
      {menu === k && opts(k, true)}
    </div>
  )

  const tag = (k: string, v: string): string =>
    k.startsWith(NOT)
      ? 'Without ' + tag(k.slice(NOT.length), v)
      : k === 'Level'
      ? v === 'Cantrip'
        ? v
        : 'Level ' + v
      : ['Yes', 'No', 'Free', 'Costly', 'Required', 'Not required', 'Not stated'].includes(v)
        ? k + ' · ' + v
        : v
  const url = writePref(p)
  url.delete('Prepared')
  if (!url.size) url.set('all', '1')
  if (bee && bee.ids.length <= MAX_PICKS) url.set('picks', bee.ids.join(','))
  // A run of levels, such as everything up to level 5, reads better as one tag.
  const chosen = levels.filter((v) => f.Level?.includes(v))
  const run = chosen.length > 2 && levels.indexOf(chosen.at(-1)!) - levels.indexOf(chosen[0]) === chosen.length - 1
  const tags = run ? all.filter(([k]) => k !== 'Level') : all
  const without = (k: string) => {
    const next = { ...f }
    delete next[k]
    set({ ...p, filters: next })
  }
  const clearAll = () => {
    bee?.clear()
    set({ ...p, filters: {}, sort: p.sort === 'bee' ? 'name' : p.sort })
  }
  const label = count.toLocaleString() + ' ' + (count === 1 ? 'spell' : 'spells')
  return (
    <>
      <div className="searchStrip">
        <div className="search">
          <Search aria-hidden size={23} />
          <input
            ref={input}
            type="text"
            autoComplete="off"
            aria-label="Search spells"
            placeholder={
              books
                ? 'Search this spellbook…'
                : p.desc
                  ? 'Search names and descriptions…'
                  : 'Search spells…'
            }
            value={p.q}
            maxLength={120}
            onChange={(e) => set({ ...p, q: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (p.q) set({ ...p, q: '' })
                else input.current?.blur()
              }
            }}
          />
          {p.q ? (
            <button
              aria-label="Clear search"
              onClick={() => {
                set({ ...p, q: '' })
                input.current?.focus()
              }}
              className="icon"
            >
              <X size={18} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
          <button
            className="icon descSearch"
            title="Include descriptions in search"
            aria-label="Include descriptions in search"
            aria-pressed={p.desc}
            onClick={() => {
              set({ ...p, desc: !p.desc })
              input.current?.focus()
            }}
          >
            <BookOpen size={19} />
          </button>
        </div>
        <button
          className="btn gold mobileFilters"
          aria-label="Open filters"
          onClick={() => expand(true)}
        >
          <SlidersHorizontal size={20} />
          {all.length || ''}
        </button>
      </div>
      <section className="primaryFilters" aria-label="Primary filters">
        <div className="selectGroup" ref={group}>
          {select('Class', 'Classes', <Shield size={19} />)}
          {select('School', 'Schools', <WandSparkles size={19} />)}
          {select('Level','Levels',<Layers size={19}/>)} 
        </div>
        <button className="btn gold more" onClick={() => expand(true)}>
          <SlidersHorizontal size={18} />
          Advanced Filters{advanced ? ' (' + advanced + ')' : ''}
        </button>
      </section>
      {!!(all.length || p.desc || bee) && (

        <div className="activeTags">
          {p.desc && (
            <button onClick={() => set({ ...p, desc: false })}>
              Search descriptions
              <X size={14} />
            </button>
          )}
          {bee && (
            <button className="beeTag" title="Show every spell that matches the filters" onClick={bee.clear}>
              🐝 Beeatrice’s picks
              <X size={14} />
            </button>
          )}
          {run && (
            <button onClick={() => without('Level')}>
              {chosen[0] === 'Cantrip' ? 'Cantrips' : 'Level ' + chosen[0]} to level {chosen.at(-1)}
              <X size={14} />
            </button>
          )}
          {tags.map(([k, v]) => (
            <button key={k + v} onClick={() => toggle(k, v)}>
              {tag(k, v)}
              <X size={14} />
            </button>
          ))}
          {(all.length > 0 || bee) && (
            <button className="clear" onClick={clearAll}>
              Clear all
            </button>
          )}
        </div>
      )}
      <div className="tools">
        <div className="count" aria-live="polite">
          <strong>{count.toLocaleString()}</strong> {count === 1 ? 'spell' : 'spells'}
          {p.q || all.length || bee ? ' found' : ''}
        </div>
        <div className="grow" />
        {!books && (
          <button
            className="icon share"
            aria-label="Copy filtered link"
            title="Copy filtered link"
            onClick={() => share(url)}
          >
            <Link2 size={19} />
          </button>
        )}
        <button
          className="icon direction"
          title="Reverse sort direction"
          aria-label="Reverse sort direction"
          onClick={() => set({ ...p, reverse: !p.reverse })}
        >
          {p.reverse ? <ArrowDown size={17} /> : <ArrowUp size={17} />}
        </button>
        <label className="sort">
          <span className="sortLabel">Sort by</span> {sorts[p.sort] || 'Best match'}
          <ChevronDown size={15} />
          <select
            aria-label="Sort by"
            value={p.sort}
            onChange={(e) => set({ ...p, sort: e.target.value, reverse: false })}
          >
            {bee && <option value="bee">Best match</option>}
            {Object.entries(sorts).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <div className="viewToggle">
          {(['table', 'cards'] as const).map((v, i) => (
            <button
              key={v}
              title={i ? 'Card view' : 'Table view'}
              aria-label={i ? 'Card view' : 'Table view'}
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {i ? <LayoutGrid size={18} /> : <List size={20} />}
            </button>
          ))}
        </div>
      </div>
      {more && (
        <Dialog title="Advanced filters" icon={<SlidersHorizontal size={21} />} wide close={() => expand(false)}>
          <div className="scroll filterBody">
            <p className="hint">Tap once to include, twice to leave out, three times to clear.</p>
            {filterGroups.map(([title, keys]) => (
              <section key={title} className={title === 'Basics' ? 'mobileGroup' : ''}>
                <h3>{title}</h3>
                {keys
                  .filter((k) => (books ? k !== 'Saved' : k !== 'Prepared'))
                  .map((k) => {
                    const chosen = (f[k]?.length || 0) + (f[NOT + k]?.length || 0)
                    return (
                      <details key={k} open={!!chosen || ['Casting time', 'Effect', 'Level'].includes(k)}>
                        <summary>
                          {k}
                          {chosen ? <span> · {chosen}</span> : null}
                          <ChevronDown size={16} />
                        </summary>
                        {k === 'Targets' && <p className="hint">Read from each spell’s text. “Not stated” means the text doesn’t make it clear.</p>}
                        {opts(k)}
                      </details>
                    )
                  })}
              </section>
            ))}
            <label className="descCheck">
              <input
                type="checkbox"
                checked={p.desc}
                onChange={(e) => set({ ...p, desc: e.target.checked })}
              />{' '}
              Search descriptions
            </label>
            <label className="descCheck columnChoice"><input type="checkbox" checked={full} onChange={e=>{showFull(e.target.checked);try{localStorage.setItem('bee:columns',e.target.checked?'yes':'no')}catch{}}}/>Show component and ritual columns in table view</label>
          </div>
          <div className="dialogFoot">
            <button
              className="link"
              onClick={() => {
                bee?.clear()
                set({ ...p, filters: {}, desc: false, sort: p.sort === 'bee' ? 'name' : p.sort })
              }}
            >
              Clear all filters
            </button>
            <button className="btn gold" onClick={() => expand(false)}>
              Show {label}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
export function toggleSort(p: Pref, k: string) {
  return { ...p, sort: k, reverse: p.sort === k ? !p.reverse : false }
}
export const headLabels = [
  'Saved',
  'Spell',
  'Level',
  'School',
  'Casting time',
  'Range',
  'Duration',
  ...flags,
]
