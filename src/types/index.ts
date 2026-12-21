export type Components = {
  verbal: boolean
  somatic: boolean
  material: boolean
  description?: string
  cost: number
  consumed: boolean
  optionalConsumption?: boolean
}
export type Spell = {
  id: string
  name: string
  level: number
  school: string
  castingTime: string
  range: string
  duration: string
  components: Components
  concentration: boolean
  ritual: boolean
  classes: string[]
  settingClasses?: string[]
  subclasses?: string[]
  summary?: string
  description: string
  content: string
  source: string
  edition: string
  page?: number
  publication?: string
  royalty?: number
  damage?: { dice?: string; type?: string | string[] }
  savingThrow?: string[]
  areaOfEffect?: string
  conditions?: string[]
  removes?: string[]
  attack?: string[]
  healing?: boolean
  temporaryHP?: boolean
  trigger?: string
  statBlock?: string
  summons?: boolean
  limitation?: string
  higherLevels?: string
  scalable?: boolean
  aliases: string[]
  alsoIn?: Record<string, number>
  modified?: boolean
  original?: Spell
  dmNote?: string
}
export type Catalog = { spells: Spell[]; disabled: { id: string; name: string }[] }
export type Book = { id: string; name: string; spells: string[]; prepared: string[] }
export type Filters = Record<string, string[]>
export type Pref = { q: string; desc: boolean; filters: Filters; sort: string; reverse: boolean }
export type Mode = 'table' | 'cards'
export type Notices = (msg: string) => void
export type RecommendationMetadata = {
  tags?: string[]
  roles?: string[]
  themes?: string[]
  combatUse?: boolean
  explorationUse?: boolean
  socialUse?: boolean
  beginnerFriendly?: boolean
}
