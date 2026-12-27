// Pure scoring helpers shared by the offline run, the live run and the dataset checks.
const list = (v) => (Array.isArray(v) ? v : v ? [v] : [])
const onlyType = (s, type) => list(s.damage?.type).length > 0 && list(s.damage.type).every((t) => t === type)

const rules = {
  class: (s, v) => s.classes.includes(v),
  classes: (s, v) => v.some((c) => s.classes.includes(c)),
  // Multiclass: each class has its own list and ceiling.
  anyOf: (s, v) => v.some((c) => s.classes.includes(c.class) && s.level <= c.max),
  max: (s, v) => s.level <= v,
  exact: (s, v) => s.level === v,
  source: (s, v) => s.source === v || Object.hasOwn(s.alsoIn || {}, v),
  ritual: (s, v) => s.ritual === v,
  damage: (s) => !!s.damage,
  noDamage: (s) => !s.damage,
  // A spell that can deal another type (such as Chromatic Orb) is still usable.
  notDamage: (s, v) => !onlyType(s, v),
  noConcentration: (s) => !s.concentration,
  noVerbal: (s) => !s.components.verbal,
  noSomatic: (s) => !s.components.somatic,
  noCost: (s) => !s.components.cost,
  noSave: (s) => !s.savingThrow?.length,
  notTime: (s, v) => s.castingTime !== v,
  reaction: (s) => s.castingTime === 'Reaction',
  bonus: (s) => s.castingTime === 'Bonus Action',
  notSchools: (s, v) => !v.includes(s.school),
  notIds: (s, v) => !v.includes(s.id),
}
export function broken(spell, must) {
  return Object.entries(must).filter(([key, value]) => {
    if (!rules[key]) throw Error('Unknown rule ' + key)
    return !rules[key](spell, value)
  }).map(([key]) => key)
}

// Apply a case's Dungeon Master changes the way the site does.
export function campaign(base, { hide = [], edit = {}, add = [] }) {
  const homebrew = {
    source: 'Homebrew', edition: 'Other', content: 'Homebrew', castingTime: 'Action', range: '60 feet',
    duration: 'Instantaneous', concentration: false, ritual: false, modified: true, aliases: [],
    classes: ['Bard', 'Cleric', 'Druid', 'Sorcerer', 'Warlock', 'Wizard'],
    components: { verbal: true, somatic: true, material: false, consumed: false, cost: 0 },
  }
  return base.filter((s) => !hide.includes(s.id))
    .map((s) => (edit[s.id] ? { ...s, ...edit[s.id], modified: true } : s))
    .concat(add.map((s) => ({ ...homebrew, ...s })))
}

/** picks: spell IDs shown to the player. pool: IDs that satisfy the rules. */
export function score(test, spells, { picks, pool, asked = false }) {
  const byId = new Map(spells.map((s) => [s.id, s]))
  const known = picks.filter((id) => byId.has(id))
  const out = { id: test.id, group: test.group, kind: test.kind, picks, empty: !picks.length,
    invented: picks.length - known.length,
    broke: known.flatMap((id) => broken(byId.get(id), test.must).map((rule) => id + ' breaks ' + rule)) }
  if (test.kind === 'rec') {
    out.top1 = test.good.includes(picks[0])
    out.top3 = picks.slice(0, 3).some((id) => test.good.includes(id))
    // Relevance of everything after the explained picks.
    const rest = picks.slice(3)
    out.rest = rest.length ? rest.filter((id) => test.good.includes(id)).length / rest.length : null
    out.recall = test.good.filter((id) => pool.includes(id)).length / test.good.length
  }
  if (test.kind === 'list') out.complete = test.good.every((id) => picks.includes(id))
  if (test.kind === 'ask') out.right = !picks.length && asked
  if (test.kind === 'none') out.right = !picks.length
  return out
}

const share = (rows, test) => (rows.length ? Math.round((rows.filter(test).length / rows.length) * 1000) / 10 : null)
const average = (values) => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 1000) / 10 : null)
export function summarize(rows) {
  const rec = rows.filter((r) => r.kind === 'rec')
  const shown = rows.filter((r) => r.picks.length && r.kind !== 'none' && r.kind !== 'ask')
  return {
    cases: rows.length,
    top1: share(rec, (r) => r.top1),
    top3: share(rec, (r) => r.top3),
    furtherMatches: average(rec.filter((r) => r.rest !== null).map((r) => r.rest)),
    shown: rec.length ? Math.round((rec.reduce((n, r) => n + r.picks.length, 0) / rec.length) * 10) / 10 : null,
    noAnswer: share(rec, (r) => r.empty),
    retrievalRecall: rec.length ? Math.round((rec.reduce((n, r) => n + r.recall, 0) / rec.length) * 1000) / 10 : null,
    rulesKept: share(shown, (r) => !r.broke.length),
    inventedSpells: rows.reduce((n, r) => n + r.invented, 0),
    listsComplete: share(rows.filter((r) => r.kind === 'list'), (r) => r.complete),
    asksWhenUnclear: share(rows.filter((r) => r.kind === 'ask'), (r) => r.right),
    declinesOffTopic: share(rows.filter((r) => r.kind === 'none'), (r) => r.right),
  }
}
