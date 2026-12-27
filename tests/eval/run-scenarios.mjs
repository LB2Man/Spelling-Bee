import { scenarios } from './scenarios.mjs'
const groups = {}
for (const [group, name, run] of scenarios) {
  let result
  try {
    result = await run()
  } catch (error) {
    result = String(error)
  }
  const row = (groups[group] ||= { scenarios: 0, passed: 0 })
  row.scenarios++
  if (result === true) row.passed++
  else console.log('✗ ' + group + ': ' + name + ' (' + result + ')')
}
console.table(groups)
