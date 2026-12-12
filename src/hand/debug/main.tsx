import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import HandDebug from './HandDebug'
import './debug.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HandDebug />
  </StrictMode>,
)
