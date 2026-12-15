import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { reloadForNewVersion } from './lib/staleBuild';
import './styles/index.css';

// Vite zgłasza to zdarzenie, gdy leniwie ładowany plik nie istnieje (strona otwarta sprzed wdrożenia nowej wersji)
window.addEventListener('vite:preloadError', (e) => {
  if (reloadForNewVersion()) e.preventDefault();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
