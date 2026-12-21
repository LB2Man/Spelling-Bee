const priority = (s) =>
  s.source === 'XPHB' ? 4 : s.edition === '2024' ? 3 : s.source === 'PHB' ? 2 : 1
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
export function merge(a, b) {
  if (!object(b)) return b
  const copy = object(a) ? { ...a } : {}
  for (const [k, v] of Object.entries(b)) {
    if (['constructor', 'prototype', '__proto__'].includes(k)) throw Error('Unsafe key ' + k)
    copy[k] = merge(copy[k], v)
  }
  return copy
}
export function modify(base, patch) {
  if ('id' in patch || 'original' in patch) throw Error('Spell identity is immutable')
  const out = merge(base, patch)
  // Updating a unique roll or distance is safe. Require replacement text when ambiguous.
  for (const [prev, next] of [
    [base.damage?.dice, patch.damage?.dice],
    [base.range, patch.range],
  ]) {
    if (!prev || !next || prev === next) continue
    for (const field of ['description', 'higherLevels', 'statBlock']) {
      if (!base[field] || field in patch) continue
      if (base[field].includes(prev)) {
        if (base[field].split(prev).length > 2 || !/^\d+(?:d\d+| feet| miles?)$/.test(prev))
          throw Error(base.id + ' needs an explicit ' + field + ' to resolve multiple references')
        out[field] = out[field].replace(prev, next)
      } else if (field === 'description' && next === patch.damage?.dice && base.content !== 'Summary') {
        throw Error(base.id + ' requires replacement text for changed dice')
      }
    }
  }
  const explicit = [
    'school',
    'range',
    'damage',
    'duration',
    'castingTime',
    'level',
    'components',
    'concentration',
    'ritual',
    'areaOfEffect',
    'savingThrow',
    'attack',
    'healing',
    'conditions',
    'removes',
    'temporaryHP',
    'summons',
    'scalable',
    'trigger',
  ]
  if (
    !patch.description &&
    explicit.some(
      (k) =>
        k in patch &&
        k !== 'range' &&
        !(k === 'damage' && Object.keys(patch.damage || {}).every((j) => j === 'dice')),
    )
  )
    throw Error(base.id + ' needs a reviewed description for this change')
  if (
    patch.damage?.dice &&
    base.higherLevels &&
    !('higherLevels' in patch) &&
    !base.description.includes(base.damage?.dice) &&
    base.content !== 'Summary'
  )
    throw Error('Review scaling for ' + base.id)
  return { ...out, modified: true, original: base }
}
export function validate(s, schools) {
  const error = (k) => {
    throw Error((s.id || 'unknown') + ' invalid ' + k)
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id || '')) error('id')
  if (!Number.isInteger(s.level) || s.level < 0 || s.level > 9) error('level')
  if (!schools.includes(s.school)) error('school')
  for (const k of ['name', 'castingTime', 'range', 'duration', 'source', 'edition', 'description']) {
    if (typeof s[k] !== 'string' || !s[k].trim() || /\{@|\bundefined\b/.test(s[k])) error(k)
  }
  for (const k of ['verbal', 'somatic', 'material', 'consumed'])
    if (typeof s.components?.[k] !== 'boolean') error(k)
  for (const k of ['concentration', 'ritual']) if (typeof s[k] !== 'boolean') error(k)
  if (!Number.isFinite(s.components.cost) || s.components.cost < 0) error('cost')
  if (!Array.isArray(s.classes) || !s.classes.every((v) => typeof v === 'string')) error('classes')
  if (s.components.material && !s.components.description) error('material description')
}
export function compile(rows, aliases, custom, overrides, schools) {
  const map = new Map()
  for (const r of rows) {
    const old = map.get(r.id)
    if (old && priority(r) === priority(old) && old.source === r.source)
      throw Error('Duplicate ' + r.id)
    if (!old || priority(r) > priority(old)) map.set(r.id, r)
  }
  for (const r of custom) {
    if (map.has(r.id)) throw Error('Custom ID already exists: ' + r.id)
    map.set(r.id, { source: 'Homebrew', edition: 'Other', content: 'Homebrew', ...r, modified: true })
  }
  for (const k of Object.keys(overrides)) if (!map.has(k)) throw Error('Unknown override ' + k)
  const active = [],
    disabled = []
  for (const r of map.values()) {
    const base = { ...r, aliases: aliases[r.id] || r.aliases || [] }
    validate(base, schools)
    const p = overrides[r.id]
    if (p?.disabled || p?.banned || r.disabled || r.banned) {
      disabled.push({ id: r.id, name: r.name })
      continue
    }
    const spell = p ? modify(base, p) : base
    validate(spell, schools)
    active.push(spell)
  }
  active.sort((a, b) => a.name.localeCompare(b.name, 'en'))
  return { spells: active, disabled }
}
