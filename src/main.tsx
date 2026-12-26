import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

if (new URLSearchParams(location.search).has('debug')) void import('./debug')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
