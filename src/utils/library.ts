import Fuse from '../services/fuse.mjs'
import sources from '../data/sources.json' with {type:'json'}
import schools from '../data/schools.json'
import classes from '../data/classes.json'
import { areaShapes, averageDamage, damageTypesOf, effectNames, effects, feet, improves, shapes, targetNames, targets } from './metadata.mjs'
import type { Spell, Pref, Filters } from '../types'

export const sourceName = (s: string) => (sources as Record<string, string>)[s] || s
export const ord = (n: number) => n + (['th', 'st', 'nd', 'rd'][n] || 'th')
export const level = (n: number) => (n ? ord(n) + ' Level' : 'Cantrip')
export const list = (v?: string | string[]) => (Array.isArray(v) ? v : v ? [v] : [])
export const flags = ['Verbal', 'Somatic', 'Material', 'Concentration', 'Ritual']
export const checks = (s: Spell) => [
  s.components.verbal,
  s.components.somatic,
  s.components.material,
  s.concentration,
  s.ritual,
]
export const levels = ['Cantrip', ...'123456789']
export const sorts: Record<string, string> = {
  name: 'Name',
  level: 'Level',
  school: 'School',
  castingTime: 'Casting time',
  range: 'Range',
  duration: 'Duration',
  saved: 'Saved',
  verbal: 'Verbal',
  somatic: 'Somatic',
  material: 'Material',
  concentration: 'Concentration',
  ritual: 'Ritual',
}
const yes = ['Yes', 'No'],
  req = ['Required', 'Not required']
const yn = (v: unknown) => (v ? 'Yes' : 'No')
const time = (s: Spell) =>
  ['Action', 'Bonus Action', 'Reaction'].includes(s.castingTime) ? s.castingTime : 'Longer'
const duration = (s: Spell) =>
  /instant/i.test(s.duration)
    ? 'Instantaneous'
    : /round/i.test(s.duration)
      ? 'Rounds'
      : /minute/i.test(s.duration)
        ? 'Minutes'
        : /hour/i.test(s.duration)
          ? 'Hours'
          : 'Longer'
const slots: Record<string, number> = {
  Rounds: 6,
  Minutes: 60,
  Hours: 3600,
  Longer: 86400,
  Instantaneous: 0,
}
export const options: Record<string, string[]> = {
  Class: classes.filter(
    (c) => !['Mage', 'Hunter', 'Evoker', 'Death Knight', 'Demon Hunter', 'Priest', 'Monk'].includes(c),
  ),
  School: schools,
  Level: levels,
  'Casting time': ['Action', 'Bonus Action', 'Reaction', 'Longer'],
  Concentration: yes,
  Ritual: yes,
  Verbal: req,
  Somatic: req,
  Material: req,
  'Material cost': ['Free', 'Costly'],
  'Consumed material': yes,
  'Highest cost': ['No cost', 'Up to 50 gp', 'Up to 100 gp', 'Up to 300 gp', 'Up to 1,000 gp'],
  Range: ['Self', 'Touch', 'Distance', '30 feet or more', '60 feet or more', '120 feet or more', '300 feet or more', 'Unlimited', 'Special'],
  Targets: [...targetNames, 'Not stated'],
  'Area shape': [...shapes, 'No area'],
  Duration: Object.keys(slots).sort((a, b) => slots[a] - slots[b]),
  'Damage type': [
    'Acid',
    'Bludgeoning',
    'Cold',
    'Fire',
    'Force',
    'Lightning',
    'Necrotic',
    'Piercing',
    'Poison',
    'Psychic',
    'Radiant',
    'Slashing',
    'Thunder',
    'No damage',
  ],
  'Average damage': ['Under 10', '10 to 24', '25 to 49', '50 or more'],
  Effect: effectNames,
  'Saving throw': ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA', 'No saving throw'],
  'Attack type': ['Melee', 'Ranged', 'Saving throw', 'Other'],
  Healing: yes,
  Conditions: [
    'Blinded',
    'Charmed',
    'Deafened',
    'Exhaustion',
    'Frightened',
    'Grappled',
    'Incapacitated',
    'Invisible',
    'Paralyzed',
    'Petrified',
    'Poisoned',
    'Prone',
    'Restrained',
    'Stunned',
    'Unconscious',
  ],
  Sourcebook: Object.values(sources),
  Edition: ['2014', '2024', 'Other'],
  'Stronger with level': yes,
  'DM modified': ['Modified', 'Unmodified'],
  Saved: ['Saved', 'Unsaved'],
  'Azeroth class': [
    'Death Knight',
    'Demon Hunter',
    'Druid',
    'Evoker',
    'Hunter',
    'Mage',
    'Paladin',
    'Priest',
    'Warlock',
  ],
  Prepared: yes,
}
/** How the advanced filters are arranged. Class, School and Level also have their own menus. */
export const filterGroups: [string, string[]][] = [
  ['Basics', ['Class', 'School', 'Level']],
  ['Casting', ['Casting time', 'Concentration', 'Ritual', 'Duration']],
  ['Effects', ['Effect', 'Healing', 'Conditions', 'Attack type']],
  ['Damage', ['Damage type', 'Average damage']],
  ['Saving throws', ['Saving throw']],
  ['Components', ['Verbal', 'Somatic', 'Material', 'Material cost', 'Highest cost', 'Consumed material']],
  ['Targeting', ['Targets', 'Range', 'Area shape']],
  ['Source and more', ['Sourcebook', 'Edition', 'Stronger with level', 'DM modified', 'Saved', 'Prepared', 'Azeroth class']],
]
/** Excluded values are kept beside the included ones, under the same name with this prefix. */
export const NOT = 'not.'
const costs: [string, number][] = [['No cost', 0], ['Up to 50 gp', 50], ['Up to 100 gp', 100], ['Up to 300 gp', 300], ['Up to 1,000 gp', 1000]]
const damageBand = (n?: number) => (n === undefined ? [] : [n < 10 ? 'Under 10' : n < 25 ? '10 to 24' : n < 50 ? '25 to 49' : '50 or more'])
export function configure(rows: Spell[]) {
  for (const x of rows) {
    for (const c of x.classes)
      if (!options.Class.includes(c) && x.source !== 'WoW') options.Class.push(c)
    if (!options.Sourcebook.includes(sourceName(x.source)))
      options.Sourcebook.push(sourceName(x.source))
  }
}
export function fields(s: Spell) {
  const c = s.components
  const distance = feet(s)
  const area = areaShapes(s)
  const aimed = targets(s)
  return {
    Class: s.classes,
    School: [s.school],
    Level: [levels[s.level]],
    'Casting time': [time(s)],
    Concentration: [yn(s.concentration)],
    Ritual: [yn(s.ritual)],
    Verbal: [req[+!c.verbal]],
    Somatic: [req[+!c.somatic]],
    Material: [req[+!c.material]],
    'Material cost': [c.cost ? 'Costly' : 'Free'],
    'Consumed material': c.optionalConsumption ? yes : [yn(c.consumed)],
    'Highest cost': costs.filter(([, most]) => (c.cost || 0) <= most).map(([name]) => name),
    Range: [
      ['Self', 'Touch', 'Unlimited', 'Special'].includes(s.range) ? s.range : 'Distance',
      ...[30, 60, 120, 300].filter((n) => (distance ?? (s.range === 'Unlimited' || s.range === 'Sight' ? Infinity : 0)) >= n).map((n) => n + ' feet or more'),
    ],
    Targets: aimed.length ? aimed : ['Not stated'],
    'Area shape': area.length ? area : ['No area'],
    Duration: [duration(s)],
    'Damage type': s.damage ? damageTypesOf(s) : ['No damage'],
    'Average damage': damageBand(averageDamage(s)),
    Effect: effects(s),
    'Saving throw': s.savingThrow?.length ? list(s.savingThrow).map((v) => v.slice(0, 3).toUpperCase()) : ['No saving throw'],
    'Attack type': [
      ...(s.attack || []),
      ...(s.savingThrow?.length ? ['Saving throw'] : s.attack?.length ? [] : ['Other']),
    ],
    Healing: [yn(s.healing)],
    Conditions: [...(s.conditions || []), ...(s.removes || [])],
    Sourcebook: [s.source, ...Object.keys(s.alsoIn || {})].map(sourceName),
    Edition: [s.edition],
    'Stronger with level': [yn(improves(s))],
    'DM modified': [s.modified ? 'Modified' : 'Unmodified'],
    'Azeroth class': s.settingClasses || [],
  } as Filters
}
const normalize = (t: string) =>
  t
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\u0300-\u036f’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
export function buildIndex(spells: Spell[]) {
  const entries = spells.map((s) => ({
    s,
    names: [s.name, ...(s.aliases || [])].map(normalize),
    description: normalize(
      [
        s.description,
        s.higherLevels,
        s.dmNote,
        s.components.description,
        s.trigger,
        s.statBlock,
        s.limitation,
      ].join(' '),
    ),
    values: fields(s),
  }))
  const fuse = new Fuse(entries, {
    keys: ['names'],
    ignoreLocation: true,
    threshold: 0.29,
    includeScore: true,
  })
  return (p: Pref, saved: Set<string>, inBook?: Set<string>, prepared?: Set<string>) => {
    const q = normalize(p.q),
      categories = Object.entries(p.filters)
    const close = new Map<string, number>()
    if (q.length >= 4) for (const h of fuse.search(q)) close.set(h.item.s.id, h.score)
    const hits = []
    for (const { s, names, description, values } of entries) {
      if (inBook && !inBook.has(s.id)) continue
      const rank = !q
        ? 0
        : names.includes(q)
          ? 0
          : names.some((n) => n.startsWith(q))
            ? 0.5
            : names.some((n) => n.includes(q))
              ? 1
              : p.desc && description.includes(q)
                ? 2
                : close.has(s.id)
                  ? 3 + close.get(s.id)!
                  : 10
      if (rank >= 10) continue
      if (
        !categories.every(([name, opts]) => {
          const not = name.startsWith(NOT)
          const key = not ? name.slice(NOT.length) : name
          const match =
            key === 'Saved'
              ? [saved.has(s.id) ? 'Saved' : 'Unsaved']
              : key === 'Prepared'
                ? [yn(prepared?.has(s.id))]
                : values[key]
          return !opts.length || opts.some((v) => match?.includes(v)) !== not
        })
      )
        continue
      hits.push({ s, rank })
    }
    const order = (s: Spell): string | number => {
      const idx = flags.findIndex((t) => t.toLowerCase() === p.sort)
      if (idx !== -1) return +checks(s)[idx]
      switch (p.sort) {
        case 'level':
          return s.level
        case 'saved':
          return +saved.has(s.id)
        case 'school':
          return s.school
        case 'castingTime':
          return options['Casting time'].indexOf(time(s))
        case 'duration':
          return (
            slots[duration(s)] *
            (Number(s.duration.match(/\d+/)?.[0]) || (/dispel/i.test(s.duration) ? 1e7 : 1))
          )
        case 'range':
          return s.range === 'Self'
            ? 0
            : s.range === 'Touch'
              ? 1
              : (parseInt(s.range) || 1e8) * (/mile/.test(s.range) ? 5280 : 1)
        default:
          return s.name
      }
    }
    return hits
      .sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank
        const u = order(a.s),
          v = order(b.s)
        return (
          (p.reverse ? -1 : 1) * (typeof u === 'number' ? u - Number(v) : u.localeCompare(String(v))) ||
          a.s.name.localeCompare(b.s.name)
        )
      })
      .map((x) => x.s)
  }
}
export const empty: Pref = { q: '', desc: false, filters: {}, sort: 'name', reverse: false }
export function readPref(params: URLSearchParams): Pref {
  const filters: Filters = {}
  for (const [k, vs] of Object.entries(options)) {
    for (const name of [k, NOT + k]) {
      const selected = vs.filter((v) => params.getAll(name).includes(v))
      if (selected.length) filters[name] = selected
    }
  }
  const sort = params.get('sort') || 'name'
  return {
    q: (params.get('q') || '').slice(0, 120),
    desc: params.has('text'),
    sort: Object.hasOwn(sorts, sort) || (sort === 'bee' && params.has('picks')) ? sort : 'name',
    reverse: params.has('desc'),
    filters,
  }
}
export function writePref(p: Pref) {
  const params = new URLSearchParams()
  if (p.q) params.set('q', p.q)
  if (p.desc) params.set('text', '1')
  if (p.sort !== 'name') params.set('sort', p.sort)
  if (p.reverse) params.set('desc', '1')
  for (const [key, values] of Object.entries(p.filters)) for (const v of values) params.append(key, v)
  return params
}
