import '@fontsource-variable/archivo/wdth.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import './estilo.css'

createRoot(document.getElementById('app')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
)
