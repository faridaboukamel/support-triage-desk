import type { Meta } from '../shared/types.ts'
import { useApi, useRoute } from './api.ts'
import { Dashboard } from './Dashboard.tsx'
import { HelpCentre } from './HelpCentre.tsx'
import { NewTicket } from './NewTicket.tsx'
import { Queue } from './Queue.tsx'

const PAGES = { queue: 'Queue', dashboard: 'Dashboard', articles: 'Help centre', new: 'New ticket' }

export function App() {
  const [page = 'queue', id] = useRoute()
  const { data: meta } = useApi<Meta>('/meta')

  return (
    <>
      <header className="topbar">
        <a className="brand" href="#/queue">
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <path d="M3 5h16M3 11h11M3 17h6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
          Shiftwren support
        </a>
        <nav aria-label="Main">
          {Object.entries(PAGES).map(([key, label]) => (
            <a key={key} href={`#/${key}`} aria-current={page === key ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
        {meta && (
          <span className="mode" title={meta.mode === 'demo' ? 'Add ANTHROPIC_API_KEY to .env to use Claude' : undefined}>
            {meta.mode === 'demo' ? 'Demo mode, rules only' : `Using ${meta.engine}`}
          </span>
        )}
      </header>
      <main>
        {page === 'dashboard' ? <Dashboard /> : page === 'articles' ? <HelpCentre id={id} /> : page === 'new' ? <NewTicket /> : <Queue id={id} />}
      </main>
    </>
  )
}
