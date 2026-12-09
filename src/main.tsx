import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Offline support caches only the versioned UI shell and public visual assets.
// API traffic and private conversations are never handled by this worker.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/offline-sw.js').catch(() => {
      // The app remains usable online without a service worker.
    });
  });
}
