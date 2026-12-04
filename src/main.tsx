import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './App.css'
import { applyTheme, initialTheme } from './theme'

// Before the first render, so the page never flashes the other theme.
applyTheme(initialTheme())

// Register the offline app shell on the deployed HTTPS site. The worker
// precaches the built app, explainer, fonts and local assets during install.
if (!__CHIRP_SINGLE_FILE__ && 'serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      console.warn('Chirp could not register its offline service worker:', error)
    })
  })
}

// Find the root element and render our App
const rootElement = document.getElementById('root')
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}
