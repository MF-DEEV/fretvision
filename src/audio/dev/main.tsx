import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './audioDev.css'
import AudioDev from './AudioDev.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AudioDev />
  </StrictMode>,
)
