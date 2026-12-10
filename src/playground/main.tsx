import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { ThemeProvider } from '../contexts/ThemeContext'
import { Playground } from './Playground'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <Playground />
    </ThemeProvider>
  </StrictMode>,
)
