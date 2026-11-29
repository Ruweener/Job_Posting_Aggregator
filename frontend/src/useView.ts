import { useCallback, useEffect, useState } from 'react'

// Which page is showing: the postings list (default) or the stats page (?view=stats).
// A query parameter instead of a path like /stats, so the server only ever has to serve
// one HTML page, and /stats stays free for the API.
export type View = 'postings' | 'stats'

function read(): View {
  return new URLSearchParams(window.location.search).get('view') === 'stats' ? 'stats' : 'postings'
}

export function useView(): [View, (v: View) => void] {
  const [view, setViewState] = useState<View>(read)

  const setView = useCallback((v: View) => {
    if (v === read()) return
    // Switching pages starts from a clean URL: the list's filters don't apply to stats
    window.history.pushState(null, '', v === 'stats' ? '?view=stats' : window.location.pathname)
    setViewState(v)
  }, [])

  useEffect(() => {
    const onPop = () => setViewState(read())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  return [view, setView]
}
