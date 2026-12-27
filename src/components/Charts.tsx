import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

/** Checked for color blindness on this site's dark surface. The order is fixed. */
export const seriesColors = ['#c98500', '#3987e5', '#d95926', '#9085e9']
export type Series = { name: string; color: string; values: number[] }

function niceTicks(max: number) {
  if (!(max > 0)) return [0, 1]
  const rough = max / 4,
    power = 10 ** Math.floor(Math.log10(rough)),
    step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) || rough
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => +(i * step).toFixed(6))
}

/** One x-axis with columns for a single series or lines for several. Pointer, touch and arrow keys read values. */
export function Chart({ title, kind, labels, xName, series, format, now, describe }: {
  title: string
  kind: 'columns' | 'lines'
  labels: string[]
  xName: string
  series: Series[]
  format: (n: number) => string
  /** Index of the current choice, marked on the axis. */
  now?: number
  /** Full name of one position, such as "Slot level 4". */
  describe: (i: number) => string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, measure] = useState(600)
  const [at, point] = useState<number | null>(null)
  useEffect(() => {
    const seen = new ResizeObserver(([e]) => measure(Math.max(240, e.contentRect.width)))
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [])
  const height = 220,
    left = 42,
    right = 14,
    top = 12,
    bottom = 40
  const ticks = niceTicks(Math.max(...series.flatMap((s) => s.values), 0)),
    peak = ticks[ticks.length - 1]
  const band = (width - left - right) / labels.length,
    x = (i: number) => left + band * (i + 0.5),
    y = (v: number) => height - bottom - (v / peak) * (height - top - bottom)
  const every = Math.ceil(labels.length / Math.max(1, Math.floor((width - left) / 34)))
  const hover = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    point(Math.min(labels.length - 1, Math.max(0, Math.floor((((e.clientX - r.left) / r.width) * width - left) / band))))
  }
  const keys = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!move) return
    e.preventDefault()
    point(Math.min(labels.length - 1, Math.max(0, (at ?? now ?? 0) + (at === null ? 0 : move))))
  }
  // Two spells with the same numbers share a line, so the later one leaves gaps for the earlier color.
  const same = (n: number) => series.slice(0, n).some((o) => o.values.every((v, i) => Math.abs(v - series[n].values[i]) < 0.05))
  const read = at !== null && at < labels.length ? at : null
  const bar = Math.min(24, Math.max(1, band - 2))
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      {series.length > 1 && (
        <ul className="legend">
          {series.map((s) => (
            <li key={s.name}>
              <i style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <div ref={box} className="plot">
        <svg
          viewBox={'0 0 ' + width + ' ' + height}
          height={height}
          role="img"
          aria-label={title + '. Use the left and right arrow keys to read values, or open the table below.'}
          tabIndex={0}
          onPointerMove={hover}
          onPointerDown={hover}
          onPointerLeave={() => point(null)}
          onBlur={() => point(null)}
          onKeyDown={keys}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} className="grid" />
              <text x={left - 7} y={y(t) + 4} textAnchor="end">
                {format(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) => i % every === 0 && (
            <text key={i} x={x(i)} y={height - bottom + 17} textAnchor="middle">
              {l}
            </text>
          ))}
          <text x={(left + width - right) / 2} y={height - 5} textAnchor="middle">
            {xName}
          </text>
          {now !== undefined && now >= 0 && kind === 'lines' && <line x1={x(now)} x2={x(now)} y1={top} y2={height - bottom} className="now" />}
          {read !== null && kind === 'lines' && <line x1={x(read)} x2={x(read)} y1={top} y2={height - bottom} className="cross" />}
          {kind === 'columns'
            ? series[0].values.map((v, i) => {
                const h = height - bottom - y(v),
                  r = Math.min(4, bar / 2, h)
                return h > 0 && (
                  <path
                    key={i}
                    d={`M${x(i) - bar / 2} ${height - bottom}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`}
                    fill={series[0].color}
                    className={read === i ? 'lifted' : read === null && (now === undefined || now === i) ? '' : 'dim'}
                  />
                )
              })
            : series.map((s, n) => (
                <g key={s.name}>
                  <path d={s.values.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join('')} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={same(n) ? '8 8' : undefined} strokeLinejoin="round" strokeLinecap="round" />
                  {[read ?? now].map((i) => i !== undefined && i >= 0 && <circle key="dot" cx={x(i)} cy={y(s.values[i])} r={4.5} fill={s.color} stroke="#181817" strokeWidth={2} />)}
                </g>
              ))}
        </svg>
        {read !== null && (
          <div className={'readout' + (x(read) > width / 2 ? ' before' : '')} style={{ left: (x(read) / width) * 100 + '%' }}>
            <small>{describe(read)}</small>
            {series.map((s) => (
              <span key={s.name}>
                <i style={{ background: s.color }} />
                <b>{format(s.values[read])}</b> {series.length > 1 && s.name}
              </span>
            ))}
          </div>
        )}
      </div>
      <p className="srOnly" aria-live="polite">
        {read !== null && describe(read) + ': ' + series.map((s) => (series.length > 1 ? s.name + ' ' : '') + format(s.values[read])).join(', ')}
      </p>
      <details>
        <summary>Show as a table</summary>
        <div className="chartTable" tabIndex={0} role="region" aria-label={title + ', table'}>
          <table>
            <thead>
              <tr>
                <th scope="col">{xName}</th>
                {series.map((s) => (
                  <th scope="col" key={s.name}>
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((l, i) => (
                <tr key={i}>
                  <th scope="row">{l}</th>
                  {series.map((s) => (
                    <td key={s.name}>{format(s.values[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
