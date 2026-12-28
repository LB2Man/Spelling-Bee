import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronDown, RotateCcw, RotateCw } from 'lucide-react'
import type { Spell } from '../types'
import { affects, aimOf, angleTo, areaOf, inside, mapScale, mapShapes, reach, snap, squares, type Area, type Point, type Rule } from '../utils/area.mjs'
import { feet } from '../utils/metadata.mjs'

const COLUMNS = 20,
  ROWS = 15
type Token = Point & { kind: 'enemy' | 'friend' }
type Mode = 'aim' | 'caster' | 'enemy' | 'friend' | 'remove'
const modes: [Mode, string][] = [
  ['aim', 'Aim'],
  ['caster', 'Move caster'],
  ['enemy', 'Add enemy'],
  ['friend', 'Add friend'],
  ['remove', 'Remove'],
]
const start: Token[] = [
  { x: 10, y: 6, kind: 'enemy' },
  { x: 11, y: 8, kind: 'enemy' },
  { x: 13, y: 7, kind: 'enemy' },
  { x: 8, y: 9, kind: 'friend' },
]
const count = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many)
const keep = (n: number, max: number) => Math.min(max, Math.max(0, n))

/** A flat grid to try where an area falls. Nothing here tracks turns, health or movement. */
export function AreaMap({ spell, use }: { spell?: Spell; use?: (enemies: number) => void }) {
  const given = useMemo(() => (spell ? areaOf(spell) : undefined), [spell])
  const [area, shape] = useState<Area>(given || { shape: 'Sphere', size: 20, width: 20, aim: 'point' })
  const [range, setRange] = useState(String((spell && feet(spell)) || ''))
  const [caster, place] = useState<Point>({ x: 4, y: 7 })
  const [aim, aimAt] = useState<Point>({ x: 11, y: 7.5 })
  const [angle, turn] = useState(0)
  const [tokens, setTokens] = useState(start)
  const [mode, setMode] = useState<Mode>('aim')
  const [cursor, setCursor] = useState<Point | null>(null)
  const [rule, setRule] = useState<Rule>('half')
  const drag = useRef(false)
  const scale = mapScale(area, 14)
  const point = snap(area, aim.x, aim.y, scale)
  const test = inside(area, { caster, point, angle, scale })
  const hit = useMemo(() => squares(inside(area, { caster, point: { x: point.x, y: point.y }, angle, scale }), COLUMNS, ROWS, rule), [area, caster, point.x, point.y, angle, scale, rule])
  const caught = tokens.filter((t) => affects(test, t, rule)),
    enemies = caught.filter((t) => t.kind === 'enemy').length,
    friends = caught.length - enemies
  const far = area.aim === 'point' ? reach(caster, point, scale) : 0,
    limit = Number(range)
  const change = (next: Partial<Area>) => shape((a) => {
    const to = { ...a, ...next }
    return { ...to, aim: next.shape ? aimOf(to.shape, spell?.range) : to.aim }
  })
  function act(p: Point, first: boolean) {
    const cell = { x: keep(Math.floor(p.x), COLUMNS - 1), y: keep(Math.floor(p.y), ROWS - 1) }
    if (mode === 'aim') {
      if (area.aim === 'direction') turn(Math.round(angleTo(caster, p) / 5) * 5 % 360)
      else aimAt({ x: keep(p.x, COLUMNS), y: keep(p.y, ROWS) })
    } else if (mode === 'caster') place(cell)
    else if (first) {
      const rest = tokens.filter((t) => t.x !== cell.x || t.y !== cell.y)
      setTokens(mode === 'remove' ? rest : [...rest, { ...cell, kind: mode }].slice(-40))
    }
  }
  const at = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * COLUMNS, y: ((e.clientY - r.top) / r.height) * ROWS }
  }
  function keys(e: KeyboardEvent) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (step) {
      e.preventDefault()
      const [dx, dy] = step
      if (mode === 'aim' && area.aim === 'direction') turn((angle + (dx || dy) * 15 + 360) % 360)
      else if (mode === 'aim') aimAt({ x: keep(aim.x + dx, COLUMNS), y: keep(aim.y + dy, ROWS) })
      else if (mode === 'caster') place({ x: keep(caster.x + dx, COLUMNS - 1), y: keep(caster.y + dy, ROWS - 1) })
      else setCursor((c) => (c ? { x: keep(c.x + dx, COLUMNS - 1), y: keep(c.y + dy, ROWS - 1) } : { x: 10, y: 7 }))
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor && !['aim', 'caster'].includes(mode)) {
      e.preventDefault()
      act({ x: cursor.x + 0.5, y: cursor.y + 0.5 }, true)
    }
  }
  const covered = area.aim === 'point' && affects(test, caster, rule)
  const summary = 'In the area: ' + count(enemies, 'enemy', 'enemies') + ', ' + count(friends, 'friend', 'friends') + (covered ? ' and you' : '') + '.'
  return (
    <div className="areaMap">
      {spell && !given && <p className="hint">{spell.name} has no measured area in its record. Choose a shape and size yourself.</p>}
      <details key={spell?.id} open={!given}>
        <summary>
          <span>
            Shape and size <small>{area.size ? area.size + '-foot ' : ''}{area.shape}</small>
          </span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
      <div className="editGrid fields">
        <label>
          Shape
          <select value={area.shape} onChange={(e) => change({ shape: e.target.value })}>
            {mapShapes.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          {area.shape === 'Cube' ? 'Side' : area.shape === 'Cone' || area.shape === 'Line' ? 'Length' : 'Radius'}, feet
          <input type="number" min={5} max={300} step={5} value={area.size || ''} onChange={(e) => change({ size: keep(+e.target.value, 300) })} />
        </label>
        {area.shape === 'Line' && (
          <label>
            Width, feet
            <input type="number" min={5} max={100} step={5} value={area.width || ''} onChange={(e) => change({ width: keep(+e.target.value, 100) })} />
          </label>
        )}
        {area.aim === 'point' && (
          <label>
            Range, feet
            <input type="number" min={0} max={2000} step={5} value={range} onChange={(e) => setRange(e.target.value)} />
          </label>
        )}
      </div>
      </details>
      <div className="chips" role="group" aria-label="What a tap on the map does">
        {modes.map(([id, name]) => (id !== 'aim' || area.aim !== 'self') && (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>
            {name}
          </button>
        ))}
        {area.aim === 'direction' && (
          <>
            <button type="button" aria-label="Turn left" onClick={() => turn((angle + 345) % 360)}>
              <RotateCcw size={16} />
            </button>
            <button type="button" aria-label="Turn right" onClick={() => turn((angle + 15) % 360)}>
              <RotateCw size={16} />
            </button>
          </>
        )}
      </div>
      <svg
        viewBox={`0 0 ${COLUMNS} ${ROWS}`}
        className="map"
        role="application"
        tabIndex={0}
        aria-label="Map of squares. Arrow keys move what you chose above. Enter adds or removes a creature."
        onPointerDown={(e) => {
          drag.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          setCursor(null)
          act(at(e), true)
        }}
        onPointerMove={(e) => drag.current && act(at(e), false)}
        onPointerUp={() => (drag.current = false)}
        onPointerCancel={() => (drag.current = false)}
        onKeyDown={keys}
      >
        {[...hit].map((key) => {
          const [x, y] = key.split(',').map(Number)
          return <rect key={key} x={x} y={y} width={1} height={1} className="hit" />
        })}
        <path className="lines" d={Array.from({ length: COLUMNS + 1 }, (_, i) => `M${i} 0V${ROWS}`).join('') + Array.from({ length: ROWS + 1 }, (_, i) => `M0 ${i}H${COLUMNS}`).join('')} />
        {tokens.map((t) => (
          <g key={t.x + ',' + t.y} className={t.kind + (caught.includes(t) ? ' caught' : '')}>
            {t.kind === 'enemy' ? <rect x={t.x + 0.12} y={t.y + 0.12} width={0.76} height={0.76} rx={0.12} /> : <circle cx={t.x + 0.5} cy={t.y + 0.5} r={0.4} />}
            <text x={t.x + 0.5} y={t.y + 0.7}>
              {t.kind === 'enemy' ? 'E' : 'F'}
            </text>
          </g>
        ))}
        <g className="you">
          <path d={`M${caster.x + 0.5} ${caster.y + 0.05}l.45 .45l-.45 .45l-.45 -.45z`} />
          <text x={caster.x + 0.5} y={caster.y + 0.69}>
            Y
          </text>
        </g>
        {area.aim === 'point' && <circle cx={point.x} cy={point.y} r={0.18} className="origin" />}
        {cursor && !['aim', 'caster'].includes(mode) && <rect x={cursor.x + 0.05} y={cursor.y + 0.05} width={0.9} height={0.9} className="cursor" />}
      </svg>
      <p className="mapKey">
        <b>Y</b> you · <b>E</b> enemy · <b>F</b> friend · each square is {scale} feet
      </p>
      <p role="status">
        {summary}
        {!!limit && far > limit && ' The point is ' + far + ' feet away, beyond the range of ' + limit + ' feet.'}
      </p>
      {use && !!enemies && (
        <button type="button" className="btn" onClick={() => use(enemies)}>
          Calculate damage for {count(enemies, 'enemy', 'enemies')}
        </button>
      )}
      <details>
        <summary>
          How squares are counted <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <label>
          A square is affected when the area covers
          <select value={rule} onChange={(e) => setRule(e.target.value as Rule)}>
            <option value="half">at least half of it</option>
            <option value="any">any part of it</option>
          </select>
        </label>
        <ul>
          <li>Tables count squares differently, so agree with your DM. “At least half” is the usual choice.</li>
          <li>Spheres and Cylinders are centered on a corner between squares. Cones, Lines and Cubes from you start at the edge of your square, and a Cone is as wide as it is far from you.</li>
          <li>Range counts a diagonal step as one square.</li>
          <li>The map is flat. Height isn’t shown, and neither are walls or cover, which can protect a creature.</li>
        </ul>
      </details>
    </div>
  )
}
