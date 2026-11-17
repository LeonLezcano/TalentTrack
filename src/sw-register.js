/**
 * TalentTrack Service Worker Registration (External Module for Strict CSP)
 */
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('[PWA] Service Worker registration note:', err.message);
    });
  });
}
