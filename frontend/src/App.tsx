import { PostingsPage } from './PostingsPage'
import { StatsPage } from './StatsPage'
import { useView } from './useView'
import './App.css'

/** The page shell: title, the Postings / Stats switch, then whichever page is selected.
 *  Only the selected page is rendered, so the stats page doesn't fetch postings and vice versa. */
export default function App() {
  const [view, setView] = useView()

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>Internship postings</h1>
          <p className="subtitle">Greenhouse, Lever and Ashby boards, scored against my skills. Updated daily.</p>
        </div>
        <nav className="tabs" aria-label="Pages">
          {/* aria-current tells screen readers which page is showing */}
          <button aria-current={view === 'postings' ? 'page' : undefined} onClick={() => setView('postings')}>
            Postings
          </button>
          <button aria-current={view === 'stats' ? 'page' : undefined} onClick={() => setView('stats')}>
            Stats
          </button>
        </nav>
      </header>

      {view === 'stats' ? <StatsPage /> : <PostingsPage />}
    </div>
  )
}
