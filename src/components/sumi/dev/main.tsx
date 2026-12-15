import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import { AnimateUIProvider } from '@animate-ui/react/provider'
import { TooltipProvider } from '@/components/ui/tooltip'
import '../../../index.css'
import './showcase.css'
import Showcase from './Showcase'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <AnimateUIProvider tempo={0.9}>
        <TooltipProvider>
          <Showcase />
        </TooltipProvider>
      </AnimateUIProvider>
    </MotionConfig>
  </StrictMode>,
)
