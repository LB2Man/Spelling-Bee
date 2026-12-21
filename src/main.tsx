import { createRoot } from 'react-dom/client'
import { readChanges } from './services/campaign'
import './editor.css'
import { App } from './pages/App'
import catalogURL from './data/catalog.json?url'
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
    const changes = await readChanges().catch(() => {
      failed = true
      return new Map()
    })
    root.render(<App base={catalog} initialChanges={changes} failed={failed} />)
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
