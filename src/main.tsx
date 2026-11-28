import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import Splash, { SPLASH_MS } from './components/Splash'
import { splash } from './tour'
import '@fontsource-variable/plus-jakarta-sans'
import './styles.css'
import { registerServiceWorker } from './pwa'

registerServiceWorker()
// El recorrido guiado espera a que el splash termine de desvanecerse.
splash.until = Date.now() + SPLASH_MS + 300

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Splash />
  </StrictMode>,
)
