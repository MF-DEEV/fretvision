import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import './label.css'
import LabelApp from './LabelApp.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LabelApp />
  </StrictMode>,
)
