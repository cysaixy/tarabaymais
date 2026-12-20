import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './lib/leafletFix'
import App from './App'
import { saveMaisyForOffline } from './lib/maisyOffline'
import { reloadOnceForStaleChunk } from './lib/staleChunkReload'

// After a deploy, an open app may ask for an old screen file: reload once.
window.addEventListener('vite:preloadError', (event) => reloadOnceForStaleChunk(event))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Keep every Maisy picture on the phone so she still shows with no signal.
window.addEventListener('load', saveMaisyForOffline, { once: true })
