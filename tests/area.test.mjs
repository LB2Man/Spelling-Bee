import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { angleTo, areaOf, inside, mapScale, reach, snap, squares } from '../src/utils/area.mjs'

const { spells } = JSON.parse(fs.readFileSync('src/data/catalog.json', 'utf8'))
const get = (id) => spells.find((s) => s.id === id)
const caster = { x: 2, y: 10 }
const count = (area, at, rule) => squares(inside(area, { caster, point: { x: 12, y: 10 }, angle: 0, ...at }), 30, 24, rule).size

test('areas are read from the library', () => {
  assert.deepEqual(areaOf(get('fireball')), { shape: 'Sphere', size: 20, width: 20, aim: 'point' })
  assert.deepEqual(areaOf(get('burning-hands')), { shape: 'Cone', size: 15, width: 15, aim: 'direction' })
  assert.deepEqual(areaOf(get('lightning-bolt')), { shape: 'Line', size: 100, width: 5, aim: 'direction' })
  assert.deepEqual(areaOf(get('thunderwave')), { shape: 'Cube', size: 15, width: 15, aim: 'direction' })
  assert.equal(areaOf(get('spirit-guardians')).aim, 'self')
  assert.equal(areaOf(get('web')).aim, 'point')
  assert.equal(areaOf(get('call-lightning')).size, 5)
  assert.equal(areaOf(get('magic-missile')), undefined)
})
test('shapes cover the usual number of squares', () => {
  // A 20-foot radius on a corner covers 52 squares by the half-square rule, 60 when any part counts.
  assert.equal(count({ shape: 'Sphere', size: 20, width: 20, aim: 'point' }), 52)
  assert.equal(count({ shape: 'Sphere', size: 20, width: 20, aim: 'point' }, {}, 'any'), 60)
  assert.equal(count({ shape: 'Cube', size: 15, width: 15, aim: 'direction' }), 9)
  assert.equal(count({ shape: 'Line', size: 60, width: 5, aim: 'direction' }), 12)
  assert.equal(count({ shape: 'Cube', size: 20, width: 20, aim: 'point' }), 16)
  // The caster's square and the eight around it.
  assert.equal(count({ shape: 'Emanation', size: 5, width: 5, aim: 'self' }), 9)
})
test('a cone points where it is aimed and never covers the caster', () => {
  const cone = { shape: 'Cone', size: 15, width: 15, aim: 'direction' }
  const right = squares(inside(cone, { caster, point: caster, angle: 0 }), 30, 24),
    down = squares(inside(cone, { caster, point: caster, angle: 90 }), 30, 24)
  assert.ok(right.has('4,10') && !right.has('2,10') && !right.has('2,12'))
  assert.ok(down.has('2,12') && !down.has('4,10'))
  assert.equal(right.size, down.size)
  assert.equal(angleTo(caster, { x: 2.5, y: 20 }), 90)
})
test('points snap to corners and range counts diagonals once', () => {
  const sphere = { shape: 'Sphere', size: 20, width: 20, aim: 'point' }
  assert.deepEqual(snap(sphere, 7.4, 3.6), { x: 7, y: 4 })
  assert.deepEqual(snap({ ...sphere, shape: 'Cube', size: 5 }, 7.4, 3.6), { x: 7.5, y: 3.5 })
  assert.equal(reach({ x: 0, y: 0 }, { x: 4, y: 4 }), 15)
  assert.equal(reach({ x: 0, y: 0 }, { x: 4.5, y: 0.5 }), 20)
})
test('big areas zoom out until they fit', () => {
  assert.equal(mapScale(areaOf(get('fireball')), 14), 5)
  assert.ok(mapScale(areaOf(get('sunburst')), 14) >= 10)
})
