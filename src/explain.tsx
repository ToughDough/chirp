// Entry for /explain/: the "how it works" article on a page of its own, so its
// sound demos never share a page with the app's microphone or transmitter.
import React from 'react'
import ReactDOM from 'react-dom/client'
import Explainer from './explainer/Explainer'
import './index.css'
import './App.css'

// The explainer is a separate Vite entry point and can be the first page
// someone opens. Register the same root-scoped worker here as on the app page.
if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      console.warn('Chirp could not register its offline service worker:', error)
    })
  })
}

const rootElement = document.getElementById('root')
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <div className="ex-page">
        <Explainer />
      </div>
    </React.StrictMode>,
  )
}
