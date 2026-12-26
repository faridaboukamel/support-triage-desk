import { PRIORITIES, type Priority, type Status } from '../shared/types.ts'

export const titleCase = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

export const STATUS_LABELS: Record<Status, string> = { open: 'Reply ready', escalated: 'Needs a person', resolved: 'Resolved' }

/** Four bars, filled by level, so priority can be read without relying on colour. */
export function PriorityMark({ priority }: { priority: Priority }) {
  const level = PRIORITIES.length - PRIORITIES.indexOf(priority)
  return (
    <span className={`priority priority-${priority}`}>
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <rect key={n} x={(n - 1) * 3.7} y={12 - n * 3} width="2.6" height={n * 3} rx="0.8" className={n <= level ? 'on' : 'off'} />
        ))}
      </svg>
      {titleCase(priority)}
    </span>
  )
}

export function StatusMark({ status }: { status: Status }) {
  return <span className={`status status-${status}`}>{STATUS_LABELS[status]}</span>
}

export function ago(iso: string): string {
  const hours = (Date.now() - new Date(iso).getTime()) / 3_600_000
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`
  return hours < 48 ? `${Math.round(hours)} h` : `${Math.round(hours / 24)} days`
}

export function Problem({ message }: { message: string }) {
  return <p className="problem" role="alert">{message}</p>
}
