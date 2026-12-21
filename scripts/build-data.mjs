import { readFileSync, writeFileSync } from 'node:fs'
import { compile } from './catalog.mjs'
const read = (f) => JSON.parse(readFileSync('src/data/' + f + '.json', 'utf8'))
const rows = ['2024', '2014', 'expansions'].flatMap((f) => read('spells-' + f))
const catalog = compile(
  rows,
  read('spell-aliases'),
  read('custom-spells'),
  read('spell-overrides'),
  read('schools'),
)
const sources = read('sources')
const counted = (list, test) => list.filter(test).length
const active = catalog.spells
const summaries=read('summaries'),guides=read('play-guides')
for(const spell of active){
  if(spell.content==='Summary' && !spell.modified){
    spell.summary=spell.description
    spell.description=guides[spell.id]
  }else spell.summary ||= summaries[spell.id] || spell.description.split('\n')[0]
  if(!spell.description?.trim() || !spell.summary?.trim())throw Error('Missing text for '+spell.id)
}
const counts = {
  published: active.length,
  disabled: catalog.disabled.length,
  officialRows: rows.length,
  merged: rows.length - new Set(rows.map((s) => s.id)).size,
  revised: counted(active, (s) => s.edition === '2024'),
  legacy: counted(active, (s) => s.edition === '2014'),
  srdRules: counted(active, (s) => s.content?.startsWith('SRD')),
  summaries: counted(active, (s) => s.content === 'Summary'),
  missingDescription: counted(active, (s) => !s.description),
  modified: counted(active, (s) => s.modified),
}
const report = {
  counts,
  sources: Object.entries(sources).map(([key, name]) => ({
    key,
    name,
    records: counted(rows, (s) => s.source === key),
    selected: counted(active, (s) => s.source === key),
    indexed: counted(active, (s) => s.source === key || s.alsoIn?.[key] != null),
  })),
  summaryOnly: active.filter((s) => s.content === 'Summary').map((s) => s.id),
  outsideHandbookComparison: active
    .filter((s) => !['PHB', 'XPHB', 'Homebrew'].includes(s.source))
    .map((s) => s.id),
  summaryWithScaling: counted(active, (s) => s.content === 'Summary' && s.higherLevels),
  verificationScope:
    'See COVERAGE.md. Expansion rows are not certified against every primary publication.',
  unverifiedAgainstFullPrimaryText: active.filter((s) => s.content === 'Summary').map((s) => s.id),
  archivedMetadataOnly: rows
    .filter((s) => s.content === 'Metadata')
    .map((s) => s.source + ': ' + s.name),
}
writeFileSync('src/data/catalog.json', JSON.stringify(catalog))
writeFileSync('coverage.json', JSON.stringify(report, null, 2) + '\n')
console.log(counts)
