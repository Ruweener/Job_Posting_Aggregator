import { useEffect, useState } from 'react'
import { fetchStats, type Stats } from './api'
import './Stats.css'

const WEEKS = 12
const shortDate = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' })

// ---- Data helpers ----

/** Monday of the week containing `d`, as YYYY-MM-DD (UTC). Postgres date_trunc('week') also uses Mondays. */
function mondayOf(d: Date): string {
  const day = (d.getUTCDay() + 6) % 7 // Mon=0 ... Sun=6
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day))
  return monday.toISOString().slice(0, 10)
}

/** The API only returns weeks that had postings. Fill the gaps with 0, oldest week first,
 *  so a quiet week shows as an empty column instead of silently disappearing. */
function fillWeeks(byWeek: Stats['by_week']): { week: string; posted: number }[] {
  const counts = new Map(byWeek.map((w) => [w.week_start, w.posted]))
  const thisMonday = new Date(`${mondayOf(new Date())}T00:00:00Z`)
  return Array.from({ length: WEEKS }, (_, i) => {
    const d = new Date(thisMonday)
    d.setUTCDate(d.getUTCDate() - 7 * (WEEKS - 1 - i))
    const week = d.toISOString().slice(0, 10)
    return { week, posted: counts.get(week) ?? 0 }
  })
}

/** A round number at or above `max` for the top of the axis: 5, 10, 15, 20, 30, 40, 50... */
function niceMax(max: number): number {
  const steps = [5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 300, 500, 1000]
  return steps.find((s) => s >= max) ?? Math.ceil(max / 1000) * 1000
}

// ---- Pieces ----

function StatTile({ label, value, hero = false }: { label: string; value: number; hero?: boolean }) {
  return (
    <div className={`tile ${hero ? 'hero' : ''}`}>
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value.toLocaleString('en-CA')}</div>
    </div>
  )
}

/** A table version of each chart, so every number is readable without the chart (and by screen readers). */
function TableView({ caption, headers, rows }: { caption: string; headers: [string, string]; rows: [string, number][] }) {
  return (
    <details className="table-view">
      <summary>Show as table</summary>
      <table>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr><th scope="col">{headers[0]}</th><th scope="col">{headers[1]}</th></tr>
        </thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}><td>{label}</td><td>{value}</td></tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

/** Horizontal bars, largest first, with the value at the end of each bar. One series, so no legend. */
function BarList({ rows, muted = [] }: { rows: [string, number][]; muted?: string[] }) {
  const max = Math.max(1, ...rows.map(([, v]) => v))
  return (
    <ul className="barlist">
      {rows.map(([label, value]) => (
        <li key={label} className={muted.includes(label) ? 'muted' : ''}>
          <span className="bar-label">{label}</span>
          <span className="bar-track">
            {/* width is the value as a share of the largest bar */}
            <span className="bar" style={{ width: `${(value / max) * 100}%` }} />
            <span className="bar-value">{value}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Columns over time. Values aren't printed on every column (that's noise): the axis gives the
 *  scale, the tallest column is labelled, and hover/keyboard focus shows each exact value. */
function WeekColumns({ weeks }: { weeks: { week: string; posted: number }[] }) {
  const [active, setActive] = useState<number | null>(null)
  const peak = Math.max(...weeks.map((w) => w.posted))
  const top = niceMax(Math.max(1, peak))
  const ticks = [top, top / 2, 0]
  const peakIndex = weeks.findIndex((w) => w.posted === peak)

  return (
    <div className="columns-chart">
      <div className="y-axis" aria-hidden="true">
        {ticks.map((t) => <span key={t}>{t}</span>)}
      </div>
      <div className="plot">
        {ticks.map((t) => (
          <div key={t} className="gridline" style={{ bottom: `${(t / top) * 100}%` }} aria-hidden="true" />
        ))}
        <div className="cols">
          {weeks.map((w, i) => {
            const label = `Week of ${shortDate.format(new Date(w.week))}: ${w.posted} posting${w.posted === 1 ? '' : 's'}`
            return (
              <div
                key={w.week}
                className="col-slot"
                tabIndex={0} // keyboard users can tab through the weeks and get the same readout
                aria-label={label}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              >
                <div className={`col ${active === i ? 'is-active' : ''}`} style={{ height: `${(w.posted / top) * 100}%` }}>
                  {i === peakIndex && peak > 0 && active === null && <span className="col-cap">{peak}</span>}
                  {/* Inside the column, so it sits just above the hovered column's top */}
                  {active === i && (
                    <div className="tooltip" role="tooltip">
                      <div><strong>{w.posted}</strong> posted</div>
                      <span>week of {shortDate.format(new Date(w.week))}</span>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="x-axis" aria-hidden="true">
        {/* every other week, so the dates don't collide */}
        {weeks.map((w, i) => <span key={w.week}>{i % 2 === 0 ? shortDate.format(new Date(w.week)) : ''}</span>)}
      </div>
    </div>
  )
}

// ---- Page ----

export function StatsPage() {
  const [result, setResult] = useState<{ stats?: Stats; error?: string } | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    fetchStats(ctrl.signal, WEEKS)
      .then((stats) => setResult({ stats }))
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setResult({ error: e instanceof Error ? e.message : String(e) })
      })
    return () => ctrl.abort()
  }, [])

  if (!result) return <p className="status">Loading…</p>
  if (result.error || !result.stats) return <p className="status error">Couldn't load stats: {result.error}</p>

  const s = result.stats
  const weeks = fillWeeks(s.by_week)
  const companies: [string, number][] = s.by_company
    .filter((c) => c.open > 0)
    .map((c): [string, number] => [c.company, c.open])
    .sort((a, b) => b[1] - a[1])
  // Real terms first, largest first; "Unknown" always last and greyed out (it's missing data, not a term)
  const terms: [string, number][] = [
    ...s.by_term.filter((t) => t.term !== 'Unknown').sort((a, b) => b.open - a.open),
    ...s.by_term.filter((t) => t.term === 'Unknown'),
  ].map((t) => [t.term, t.open])
  const lastFourWeeks = weeks.slice(-4).reduce((sum, w) => sum + w.posted, 0)

  return (
    <div className="stats">
      <section className="tiles" aria-label="Summary">
        <StatTile label="Open postings" value={s.open} hero />
        <StatTile label="Companies hiring" value={companies.length} />
        <StatTile label="Posted in the last 4 weeks" value={lastFourWeeks} />
      </section>

      <section className="panel">
        <h2>Postings per week</h2>
        <p className="panel-sub">New internships by the week they were posted, last {WEEKS} weeks</p>
        <WeekColumns weeks={weeks} />
        <TableView
          caption="Postings per week"
          headers={['Week of', 'Posted']}
          rows={weeks.map((w) => [shortDate.format(new Date(w.week)), w.posted])}
        />
      </section>

      <div className="panel-row">
        <section className="panel">
          <h2>Open postings by company</h2>
          <p className="panel-sub">Internships currently listed on each board</p>
          <BarList rows={companies} />
          <TableView caption="Open postings by company" headers={['Company', 'Open']} rows={companies} />
        </section>

        <section className="panel">
          <h2>Open postings by term</h2>
          <p className="panel-sub">"Unknown" means the posting doesn't name a term</p>
          <BarList rows={terms} muted={['Unknown']} />
          <TableView caption="Open postings by term" headers={['Term', 'Open']} rows={terms} />
        </section>
      </div>
    </div>
  )
}
