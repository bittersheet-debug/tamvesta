import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Cegah pinch-to-zoom multi-touch pada perangkat mobile
if (typeof window !== 'undefined') {
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) {
      e.preventDefault();
    }
  }, { passive: false });

  document.addEventListener('gesturestart', (e) => {
    e.preventDefault();
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('SW registration skipped:', err);
      });
    });

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'tamvesta_push_navigate') {
        const linkType = event.data.linkType;
        if (linkType === 'announcement') {
          window.dispatchEvent(new CustomEvent('tamvesta_navigate', { detail: 'pengumuman' }));
        } else if (linkType === 'tsid' || linkType === 'events') {
          window.dispatchEvent(new CustomEvent('tamvesta_navigate', { detail: 'qr' }));
        } else if (linkType === 'music') {
          window.dispatchEvent(new CustomEvent('tamvesta_navigate', { detail: 'music' }));
        } else {
          window.dispatchEvent(new CustomEvent('tamvesta_navigate', { detail: 'home' }));
        }
      }
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
