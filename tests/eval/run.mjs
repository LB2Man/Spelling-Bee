// Benchmark runner.
//   npm run eval                         On-device search only. Free, repeatable, no network.
//   npm run eval:live -- --limit=20      Real Gemini calls. Needs GEMINI_API_KEY and uses the free daily quota.
//   npm run eval:live -- --site=https://deploy-preview-3--example.netlify.app
//                                        Ask a deployed preview instead. Its own key stays on Netlify.
// A live run stops at the first quota error. Options: --group=hebrew  --save=name  --verbose
import { readFileSync, writeFileSync } from 'node:fs'
import cases from './cases.mjs'
import { campaign, score, summarize } from './score.mjs'
import { askServer, recommend } from '../../src/utils/assistant.mjs'
import handler from '../../netlify/functions/beeatrice.mjs'

const option = (name) => process.argv.find((a) => a.startsWith('--' + name + '='))?.split('=')[1]
const live = process.argv.includes('--live')
const { spells: base } = JSON.parse(readFileSync('src/data/catalog.json', 'utf8'))
const target = option('site') && new URL(option('site')).origin
if (live && !target && !process.env.GEMINI_API_KEY) {
  console.error('Set GEMINI_API_KEY in your environment first. Never write it into a file in this repository.')
  process.exit(1)
}
if (target) {
  const { status } = await fetch(target)
  if (status !== 200) {
    console.error('The preview answered ' + status + (status === 401 ? ' (login required)' : '') + '. No questions were sent.')
    process.exit(1)
  }
}
let selected = cases.filter((c) => !option('group') || c.group === option('group'))
const limit = Number(option('limit') || (live ? 20 : selected.length))
// An even sample across all groups, so a small live run still covers Hebrew, combos and so on.
if (limit < selected.length) selected = Array.from({ length: limit }, (_, i) => selected[Math.floor((i * selected.length) / limit)])

const site = target || 'https://benchmark.invalid'
// The deployed function allows 12 requests a minute, which is six questions.
const pace = target ? 11000 : 6500
const stats = { calls: 0, picks: 0, unsupported: 0, ms: [], bytes: [], failures: {} }
const send = async (path, init) => {
  stats.calls++
  stats.bytes.push(Buffer.byteLength(init.body))
  const start = performance.now()
  const request = new Request(site + path, { ...init, headers: { ...init.headers, origin: site } })
  const response = await (target ? fetch(request, { redirect: 'error' }) : handler(request))
  stats.ms.push(Math.round(performance.now() - start))
  return response
}

const rows = []
for (const test of selected) {
  const spells = campaign(base, test)
  const started = Date.now()
  const result = await recommend({ spells, question: test.q, ask: live ? (body) => askServer(body, send) : undefined })
  if (['daily_quota', 'rate_limit', 'busy'].includes(result.failure)) {
    stats.failures[result.failure] = 1
    console.error('Stopped at ' + test.id + ': ' + result.failure + '. This question is not scored.')
    break
  }
  if (result.reasons) { stats.picks += result.reasons.length; stats.unsupported += result.unsupported }
  if (result.failure) stats.failures[result.failure] = (stats.failures[result.failure] || 0) + 1
  const row = score(test, spells, {
    picks: result.ids,
    pool: result.eligible.map((s) => s.id),
    candidates: result.candidates?.map((s) => s.id),
    asked: result.via === 'ai' && !result.ids.length && /[?？]/.test(result.message),
  })
  rows.push(row)
  if (process.argv.includes('--verbose')) console.log(row.id, JSON.stringify(test.q), '→', row.picks.slice(0, 3).join(', ') || '(nothing)', row.broke.join('; '))
  if (live && result.via !== 'catalog') await new Promise((r) => setTimeout(r, Math.max(0, pace - (Date.now() - started))))
}
const middle = (values, at) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * at))]
const report = {
  mode: target ? 'preview' : live ? 'live' : 'on-device',
  overall: summarize(rows),
  ...(live && stats.bytes.length && { payloadBytes: { median: middle(stats.bytes, 0.5), max: Math.max(...stats.bytes) },
    reasons: { shown: stats.picks, replacedByCheck: stats.unsupported }, calls: stats.calls, latencyMs: { median: middle(stats.ms, 0.5), p95: middle(stats.ms, 0.95) }, failures: stats.failures }),
  groups: Object.fromEntries([...new Set(rows.map((r) => r.group))].map((g) => {
    const { cases, top1, top3, rulesKept } = summarize(rows.filter((r) => r.group === g))
    return [g, { cases, top1, top3, rulesKept }]
  })),
}
console.log(JSON.stringify(report.overall, null, 2))
console.table(report.groups)
if (live) console.log({ calls: report.calls, payloadBytes: report.payloadBytes, latencyMsPerCall: report.latencyMs, reasons: report.reasons, failures: report.failures })
if (option('save')) writeFileSync('tests/eval/results/' + option('save') + '.json', JSON.stringify({ ...report, rows }, null, 1) + '\n')
