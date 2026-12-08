import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './lib/leafletFix'
import App from './App'
import { saveMaisyForOffline } from './lib/maisyOffline'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Keep every Maisy picture on the phone so she still shows with no signal.
window.addEventListener('load', saveMaisyForOffline, { once: true })
