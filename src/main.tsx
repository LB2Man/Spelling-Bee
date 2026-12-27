import { createRoot } from 'react-dom/client'
import { local, readChanges, readSaved, saveChanges, type Changes } from './services/campaign'
import './editor.css'
import { App } from './pages/App'
import catalogURL from './data/catalog.json?url'
import { rulebookURL } from './services/rulebook'
import { loadAll } from './components/Later'
import type { Catalog } from './types'
import './style.css'
const root = createRoot(document.getElementById('root')!)
root.render(
  <main className="loading">
    <img src="./bee.svg" width="62" alt="Loading spells" />
  </main>,
)
fetch(catalogURL)
  .then((res) => {
    if (!res.ok) throw Error('Catalog unavailable')
    return res.json()
  })
  .then(async (catalog: Catalog) => {
    let failed = false
    let savedAt = 0
    const changes: Changes = await readChanges().then(
      (fresh) => {
        saveChanges(fresh)
        return fresh
      },
      () => {
        // Without a connection, the last campaign rules this browser saw are better than none.
        const last = readSaved()
        if (last) savedAt = last.at
        else failed = true
        return last?.changes || new Map()
      },
    )
    root.render(<App base={catalog} initialChanges={changes} failed={failed} savedAt={savedAt} />)
    if (!local && 'serviceWorker' in navigator) {
      // The rulebook is loaded only when someone asks about the rules, but it should work offline too.
      const files = () => [...new Set([...performance.getEntriesByType('resource').map((r) => r.name), rulebookURL])]
      navigator.serviceWorker
        .register('./sw.js')
        .then(() => navigator.serviceWorker.ready)
        // Images and fonts may still be loading.
        .then((worker) => setTimeout(() => void loadAll().then(() => worker.active?.postMessage({ files: files() })), 2500))
        .catch(() => {})
    }
  })
  .catch(() =>
    root.render(
      <main className="empty">
        <h2>Couldn’t load spells</h2>
        <p>Check your connection and try again.</p>
        <button className="btn gold" onClick={() => location.reload()}>
          Try again
        </button>
      </main>,
    ),
  )
import './responsive.css'

import './reading.css'
