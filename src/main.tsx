import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

const wanted = new URLSearchParams(location.search)
if (wanted.has('debug')) void import('./debug')
if (['corner', 'stand', 'heavy', 'place', 'time', 'weather', 'level'].some((k) => wanted.has(k))) void import('./measure')
if (wanted.has('sight')) void import('./sight')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
