import { areaOf } from '../utils/area.mjs'
import { useState, useEffect, useRef, Fragment } from 'react'
import {
  Star,
  Check,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  Clock3,
  MoveHorizontal,
  CircleCheck,
  Link2,
  Scale,
  NotebookPen,
  Timer,
  Dices,
  Sparkles,
  Flag,
} from 'lucide-react'
import { School } from './Icons'
import { headLabels, toggleSort } from './Filters'
import { ord, flags, checks, list, sourceName, level } from '../utils/library'
import type { Spell, Mode, Pref } from '../types'
type Props = {
  rows: Spell[]
  view: Mode
  p: Pref
  set: (p: Pref) => void
  saved: Set<string>
  opened: Set<string>
  expand: (id: string) => void
  star: (s: Spell) => void
  share: (params: URLSearchParams) => void
  prepared?: Set<string>
  prepare?: (id: string) => void
  /** Why Beeatrice picked a spell, by spell ID. */
  why?: Record<string, string>
  /** How a spell could look for the player's character. Never rules. */
  looks?: Record<string, string>
  /** Spells chosen for comparison. */
  compared: string[]
  compare: (s: Spell) => void
  combos: (s: Spell) => void
  play: (s: Spell) => void
  /** Tells the site owner about a spell. Only for spells that the campaign changed. */
  report?: (s: Spell) => void
  ours?: ReadonlyMap<string, unknown>
}
function mark(t: string, q: string) {
  const i = q.trim() ? t.toLowerCase().indexOf(q.trim().toLowerCase()) : -1
  if (i === -1) return t
  return (
    <>
      {t.slice(0, i)}
      <mark>{t.slice(i, i + q.trim().length)}</mark>
      {t.slice(i + q.trim().length)}
    </>
  )
}
const rich = (t: string) =>
  t
    .split(
      /(\*\*.+?\*\*|\b\d+d\d+(?:\s*[+-]\s*\d+)?\b|\b(?:Dexterity|Constitution|Charisma|Intelligence|Wisdom|Strength) saving throw|\b(?:Blinded|Charmed|Frightened|Poisoned|Stunned|Paralyzed|Restrained|Prone|Incapacitated)\b)/g,
    )
    .map((s, i) => (i % 2 ? <b key={i}>{s.replace(/\*\*/g, '')}</b> : s))
function Text({ value }: { value: string }) {
  return (
    <>
      {value.split(/\n\n+/).map((t, i) =>
        t.startsWith('|') ? (
          <div className="ruleTable" key={i}>
            <table>
              <tbody>
                {t.split('\n').map((r, j) => (
                  <tr key={j}>
                    {r
                      .slice(1, -1)
                      .split('|')
                      .map((s, k) =>
                        j ? <td key={k}>{rich(s)}</td> : <th key={k}>{s}</th>,
                      )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p key={i}>{rich(t)}</p>
        ),
      )}
    </>
  )
}
/** Everything a player reads about a spell. The DM's preview shows the same. */
export function SpellSheet({ s }: { s: Spell }) {
  const [brief, showBrief] = useState(false)
  const c = s.components
  const facts = [
    ['Casting time', s.castingTime + (s.ritual ? ' or Ritual' : '')],
    ['Range', s.range],
    ['Duration', (s.concentration ? 'Concentration, up to ' : '') + s.duration],
    [
      'Components',
      flags
        .slice(0, 3)
        .filter((_, i) => checks(s)[i])
        .map((v) => v[0])
        .concat(s.royalty ? ['Royalty'] : [])
        .join(', ') || 'None',
    ],
    ['Damage dice', s.damage?.dice],
    ['Damage type', list(s.damage?.type).join(', ')],
    ['Saving throw', list(s.savingThrow).join(', ')],
    ['Area', s.areaOfEffect],
    ['Attack', s.attack?.join(', ')],
    [
      'Effects',
      [
        s.healing && 'Healing',
        s.temporaryHP && 'Temporary HP',
        s.summons && 'Summoning',
      ]
        .filter(Boolean)
        .join(' · '),
    ],
    ['Conditions', s.conditions?.join(', ')],
    ['Conditions cleared', s.removes?.join(', ')],
  ].filter((pair) => pair[1])
  return (
    <>
      <div className="detailTitle">
        <h2>{s.name}</h2>
        <span>
          {level(s.level)} · {s.school}
        </span>
      </div>
      {s.dmNote && (
        <p className="note">
          <b>DM note</b>　{s.dmNote}
        </p>
      )}
      <dl>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="reading">
        {/* What sets the spell off comes before what it does. */}
        {s.trigger && (
          <>
            <h3>
              {s.castingTime === 'Reaction'
                ? 'Reaction trigger'
                : 'Casting trigger'}
            </h3>
            <p className="trigger">{s.trigger}</p>
          </>
        )}
        <h3>
          {s.content === 'Summary' ? 'Description · Play guide' : 'Description'}
        </h3>
        <Text value={s.description} />
        {s.higherLevels && (
          <>
            <h3>
              {s.level ? 'Using a higher-level spell slot' : 'Cantrip upgrade'}
            </h3>
            <Text value={s.higherLevels} />
          </>
        )}
        <button
          type="button"
          className="quickBrief"
          aria-expanded={brief}
          onClick={() => showBrief(!brief)}
        >
          <Sparkles size={15} />
          {brief ? 'Hide summary' : 'Show summary'}
          <ChevronDown size={14} />
        </button>
        {brief && (
          <div className="briefText">
            <Text value={s.summary || s.description} />
          </div>
        )}
        {c.material && (
          <>
            <h3>
              Material{c.cost ? ' · Costly' : ''}
              {c.consumed
                ? c.optionalConsumption
                  ? ' · Optional consumption'
                  : ' · Consumed'
                : ''}
            </h3>
            <p>{c.description}</p>
          </>
        )}
        {s.statBlock && (
          <details open>
            <summary>
              Creature statistics <ChevronDown size={16} />
            </summary>
            <Text value={s.statBlock} />
          </details>
        )}
        {s.content === 'Summary' && (
          <small>
            Play guide. See the cited book for complete rules
            {s.scalable && !s.higherLevels ? ' and scaling' : ''}.
          </small>
        )}
        {!!s.classes.length && (
          <>
            <h3>Available classes</h3>
            <p>{s.classes.join('  •  ')}</p>
          </>
        )}
        {s.limitation && <p>{s.limitation}</p>}
        {(!!s.subclasses?.length ||
          (!!s.settingClasses?.length && s.source !== 'WoW')) && (
          <details>
            <summary>
              Subclass and setting access <ChevronDown size={16} />
            </summary>
            {s.subclasses?.map((v) => (
              <p key={v}>{v}</p>
            ))}
            {s.settingClasses?.length && s.source !== 'WoW' ? (
              <p>World of Warcraft · {s.settingClasses.join(', ')}</p>
            ) : null}
          </details>
        )}
        {s.aliases?.length > 0 && <p>Also known as {s.aliases.join(', ')}</p>}
        <details>
          <summary>
            Sources &amp; editions <ChevronDown size={16} />
          </summary>
          <p>
            {sourceName(s.source)}
            {s.page
              ? ' · p. ' + s.page
              : s.publication
                ? ' · ' + s.publication
                : ''}{' '}
            · {s.edition} rules{' '}
            {s.content.startsWith('SRD') ? ' · ' + s.content : ''}
          </p>
          {s.alsoIn && (
            <small>
              Also published in{' '}
              {Object.entries(s.alsoIn)
                .map(([k, v]) => sourceName(k) + (v ? ' p. ' + v : ''))
                .join(' · ')}
            </small>
          )}
        </details>
      </div>
    </>
  )
}
function Details({ base, props }: { base: Spell; props: Props }) {
  const [original, change] = useState(false)
  const s = original && base.original ? base.original : base
  const saved = props.saved.has(s.id)
  return (
    <div className="details">
      <SpellSheet key={String(original)} s={s} />
      <div className="detailActions">
        <button
          className={'btn ' + (saved && props.prepared ? 'danger' : '')}
          onClick={() => props.star(base)}
        >
          <Star size={16} fill={saved ? 'currentColor' : 'none'} />
          {saved
            ? props.prepared
              ? 'Remove from spellbook'
              : 'Manage saved spell'
            : 'Add to spellbook'}
        </button>
        <button
          className="btn"
          onClick={() => props.share(new URLSearchParams({ spell: s.id }))}
        >
          <Link2 size={17} />
          Copy spell link
        </button>
        <button className={'btn ' + (props.compared.includes(s.id) ? 'compareOn' : '')} aria-pressed={props.compared.includes(s.id)} onClick={() => props.compare(base)}>
          <Scale size={17} />
          {props.compared.includes(s.id) ? 'Remove from comparison' : 'Compare'}
        </button>
        <button className="btn" onClick={() => props.combos(base)}>
          <Sparkles size={16} />
          Find combos
        </button>
        {(!!s.damage?.dice || !!areaOf(s)) && (
          <button className="btn" onClick={() => props.play(base)}>
            <Dices size={16} />
            {s.damage?.dice ? 'Calculate damage' : 'Show area'}
          </button>
        )}
        {props.report && props.ours?.has(s.id) && (
          <button className="btn" onClick={() => props.report!(base)}>
            <Flag size={16} />
            Report
          </button>
        )}
        {base.original && (
          <button
            className="btn"
            onClick={() => change(!original)}
          >
            {original ? 'View DM version' : 'View original'}
          </button>
        )}
        <button
          className="link"
          onClick={() => {
            props.expand(s.id)
            document
              .getElementById('row-' + s.id)
              ?.scrollIntoView({ block: 'start' })
          }}
        >
          Collapse <ChevronUp size={16} />
        </button>
      </div>
    </div>
  )
}
function SpellRow({ s, props }: { s: Spell; props: Props }) {
  const { view, p, saved, opened, expand, star, prepared, prepare } = props
  const on = saved.has(s.id),
    open = opened.has(s.id),
    ready = prepared?.has(s.id)
  const [shown, render] = useState(open)
  useEffect(() => {
    if (open) render(true)
    else {
      const t = setTimeout(() => render(false), 230)
      return () => clearTimeout(t)
    }
  }, [open])
  const badge = s.level === 0 ? 'Cantrip' : ord(s.level)
  const range = s.range.replace(' feet', ' ft.')
  const duration = s.duration
    .replace('Instantaneous', 'Instant')
    .replace(/Until dispelled.*/, 'Until dispelled')
    .replace('Up to ', '≤ ')
    .replace(/minutes?/, 'min')
    .replace(/hours?/, 'hr')
  return (
    <article
      className={'spell ' + (open ? 'opened ' : '') + (on ? 'saved ' : '')}
      id={'row-' + s.id}
    >
      <div className="row gridLine" onClick={() => expand(s.id)}>
        <button
          className={'star icon ' + (on ? 'chosen' : '')}
          title={on ? 'Manage saved spell' : 'Add to spellbook'}
          aria-label={'Save ' + s.name}
          aria-pressed={on}
          onClick={(e) => {
            e.stopPropagation()
            star(s)
          }}
        >
          <Star size={19} fill={on ? 'currentColor' : 'none'} />
        </button>
        <button
          className="spellName"
          aria-expanded={open}
          aria-controls={open ? 'panel-' + s.id : undefined}
        >
          <span>
            {mark(s.name, p.q)}
            {s.id === 'mass-polymorph-azeroth' && <small> · Azeroth</small>}
          </span>
          {s.modified && (
            <span className="dm" title="Homebrew">
              <img src="./bee.svg" width="19" alt="" /> Homebrew
            </span>
          )}
        </button>
        <div className="levelCell">
          <span className={s.level ? 'lvl' : 'lvl zero'}>
            {badge}
            {view === 'cards' && s.level ? ' level' : ''}
          </span>
        </div>
        <div className="schoolCell" title={s.school}>
          <School name={s.school} />
          <span>{s.school}</span>
        </div>
        <div className="casting">
          <Clock3 size={15} />
          {s.castingTime}
        </div>
        <div className="range">
          <MoveHorizontal size={15} />
          {range}
        </div>
        <div className="duration">
          <Timer size={15} />
          {duration}
          {(s.concentration || s.ritual) && (
            <small className="durationTags">
              {[s.concentration && 'Concentration', s.ritual && 'Ritual']
                .filter(Boolean)
                .join(' · ')}
            </small>
          )}
        </div>
        {checks(s).map((yes, i) => (
          <span
            key={i}
            className={'flag f' + i + (yes ? ' yes' : '')}
            title={flags[i] + (yes ? ' · Yes' : ' · No')}
            aria-label={flags[i] + (yes ? ' yes' : ' no')}
          >
            {yes ? (
              view === 'cards' ? (
                flags[i][0]
              ) : (
                <Check size={16} strokeWidth={2.5} />
              )
            ) : (
              '–'
            )}
          </span>
        ))}
        {prepared && (
          <button
            title={ready ? 'Unprepare' : 'Prepare'}
            aria-label={'Prepare ' + s.name}
            aria-pressed={ready}
            className={'icon prepare ' + (ready ? 'chosen' : '')}
            onClick={(e) => {
              e.stopPropagation()
              prepare?.(s.id)
            }}
          >
            <CircleCheck size={19} />
          </button>
        )}
        <ChevronDown className="expandArrow" size={17} />
      </div>
      {props.why?.[s.id] && (
        <p className="beeWhy" dir="auto" onClick={() => expand(s.id)}>
          {props.why[s.id]}
        </p>
      )}
      {props.looks?.[s.id] && (
        <p className="beeWhy beeLooks" dir="auto">
          <b>Story idea, appearance only:</b> {props.looks[s.id]}
        </p>
      )}
      {(open || shown) && (
        <div
          aria-hidden={!open}
          id={'panel-' + s.id}
          inert={!open}
          className="expandPanel"
        >
          <div>
            <Details base={s} props={props} />
          </div>
        </div>
      )}
    </article>
  )
}
function Head({ props }: { props: Props }) {
  const keys = [
    'saved',
    'name',
    'level',
    'school',
    'castingTime',
    'range',
    'duration',
    ...flags.map((s) => s.toLowerCase()),
  ]
  return (
    <div className="gridLine columnHead">
      {headLabels.map((t, i) => {
        const k = keys[i],
          active = props.p.sort === k
        return (
          <button
            key={k}
            title={t + ' · Sort'}
            aria-label={'Sort by ' + t}
            onClick={() => props.set(toggleSort(props.p, k))}
            className={active ? 'sorted' : ''}
          >
            {i === 0 ? <Star size={15} /> : i > 6 ? t[0] : t}
            {active &&
              (props.p.reverse ? (
                <ArrowDown size={13} />
              ) : (
                <ArrowUp size={13} />
              ))}
          </button>
        )
      })}
      {props.prepared && (
        <span title="Prepared">
          <NotebookPen size={15} />
        </span>
      )}
      <span />
    </div>
  )
}
export function SpellRows(props: Props) {
  const { rows, view, prepared } = props
  const [limit, setLimit] = useState(72)
  const end = useRef<HTMLDivElement>(null)
  const [hidden, hide] = useState<number[]>([])
  useEffect(() => {
    if (!end.current) return
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setLimit((l) => l + 72)
      },
      { rootMargin: '600px' },
    )
    obs.observe(end.current)
    return () => obs.disconnect()
  }, [limit, rows.length])
  const group = (spells: Spell[]) => (
    <div className={'spellGrid ' + view + (prepared ? ' inBook' : '')}>
      {view === 'table' && <Head props={props} />}
      {spells.map((s) => (
        <SpellRow key={s.id} s={s} props={props} />
      ))}
    </div>
  )
  if (!prepared)
    return (
      <>
        {group(rows.slice(0, limit))}
        {limit < rows.length && (
          <div ref={end} className="loadMore">
            <button className="btn" onClick={() => setLimit(limit + 72)}>
              More spells
            </button>
          </div>
        )}
      </>
    )
  return (
    <>
      {Array.from({ length: 10 }, (_, n) => n).map((n) => {
        const by = rows.filter((s) => s.level === n),
          closed = hidden.includes(n)
        return by.length ? (
          <Fragment key={n}>
            <button
              className="groupTitle"
              aria-expanded={!closed}
              onClick={() =>
                hide(closed ? hidden.filter((i) => i !== n) : [...hidden, n])
              }
            >
              <Sparkles size={17} />
              {n ? level(n) : 'Cantrips'} <span>{by.length}</span>
              <ChevronDown size={17} />
            </button>
            {!closed && group(by)}
          </Fragment>
        ) : null
      })}
    </>
  )
}
