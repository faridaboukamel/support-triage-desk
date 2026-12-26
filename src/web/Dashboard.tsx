import { CATEGORIES, ESCALATION_REASONS, PRIORITIES, type Stats } from '../shared/types.ts'
import { useApi } from './api.ts'
import { Problem, titleCase } from './ui.tsx'

const percent = (share: number) => `${(share * 100).toFixed(0)}%`

function Bars({ title, rows, total }: { title: string; rows: { label: string; count: number }[]; total: number }) {
  const max = Math.max(1, ...rows.map((row) => row.count))
  return (
    <section className="panel">
      <h2>{title}</h2>
      <dl className="bars">
        {rows.map(({ label, count }) => (
          <div key={label} data-tip={`${count} of ${total} tickets, ${percent(total ? count / total : 0)}`} tabIndex={0}>
            <dt>{label}</dt>
            <dd><i style={{ width: `calc((100% - 2.5rem) * ${count / max})` }} />{count}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function Dashboard() {
  const { data: stats, error } = useApi<Stats>('/stats')
  if (error) return <Problem message={error} />
  if (!stats) return <p className="empty">Loading dashboard…</p>

  const cell = (category: string, priority: string) =>
    stats.matrix.find((row) => row.category === category && row.priority === priority)?.count ?? 0
  const sum = (counts: number[]) => counts.reduce((a, b) => a + b, 0)
  const byCategory = CATEGORIES.map((c) => ({ label: titleCase(c), count: sum(PRIORITIES.map((p) => cell(c, p))) }))
  const byPriority = PRIORITIES.map((p) => ({ label: titleCase(p), count: sum(CATEGORIES.map((c) => cell(c, p))) }))

  return (
    <div className="dashboard">
      <header>
        <div className="hero">
          <strong>{percent(stats.escalationRate)}</strong>
          <h1>of tickets were escalated to a person</h1>
          <p>{stats.escalatedTotal} of {stats.total}, counted from the database. Tickets stay in this number after they are resolved.</p>
        </div>
        <dl className="tiles">
          <div><dt>Reply ready</dt><dd>{stats.status.open}</dd></div>
          <div><dt>Needs a person</dt><dd>{stats.status.escalated}</dd></div>
          <div><dt>Resolved</dt><dd>{stats.status.resolved}</dd></div>
        </dl>
      </header>

      <div className="panels">
        <Bars title="Tickets by category" rows={[...byCategory].sort((a, b) => b.count - a.count)} total={stats.total} />
        <Bars title="Tickets by priority" rows={byPriority} total={stats.total} />
        <Bars
          title="Why tickets were escalated"
          rows={stats.escalations.map(({ reason, count }) => ({ label: ESCALATION_REASONS[reason], count }))}
          total={stats.total}
        />
        <section className="panel">
          <h2>Category and priority together</h2>
          <table>
            <thead><tr><th scope="col">Category</th>{PRIORITIES.map((p) => <th key={p} scope="col">{titleCase(p)}</th>)}</tr></thead>
            <tbody>
              {CATEGORIES.map((c) => (
                <tr key={c}><th scope="row">{titleCase(c)}</th>{PRIORITIES.map((p) => <td key={p}>{cell(c, p)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="panel wide">
          <h2>Questions the help centre could not answer</h2>
          <p>Use this list to decide which article to write next.</p>
          <ul className="gaps">
            {stats.gaps.map((gap) => (
              <li key={gap.id}><a href={`#/queue/${gap.id}`} dir="auto">{gap.subject}</a> <span>{titleCase(gap.category)}</span></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
