import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

const wanted = new URLSearchParams(location.search)
if (wanted.has('debug')) void import('./debug')
if (wanted.has('corner') || wanted.has('stand')) void import('./measure')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
