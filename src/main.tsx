import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import Splash from './components/Splash'
import '@fontsource-variable/plus-jakarta-sans'
import './styles.css'
import { registerServiceWorker } from './pwa'

registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Splash />
  </StrictMode>,
)
