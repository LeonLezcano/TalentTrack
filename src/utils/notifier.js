/**
 * TalentTrack Notification System & Mobile Screen WakeLock (AiAppFactory Standard)
 * Provides toast alerts, status badges, and Screen Wake Lock API auto-recovery.
 */

export class Notifier {
  /**
   * Displays an interactive toast notification.
   * @param {string} message 
   * @param {'success'|'warning'|'danger'|'info'} [type='info']
   * @param {number} [durationMs=4000]
   */
  static showToast(message, type = 'info', durationMs = 4000) {
    if (typeof document === 'undefined') return;

    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.className = 'pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg text-sm font-medium transition-all transform translate-y-4 opacity-0 border';

    let colorStyles = 'bg-slate-900 text-white border-slate-700';
    let label = 'INFO';

    if (type === 'success') {
      colorStyles = 'bg-emerald-900 text-emerald-50 border-emerald-700';
      label = 'OK';
    } else if (type === 'warning') {
      colorStyles = 'bg-amber-900 text-amber-50 border-amber-700';
      label = 'AVISO';
    } else if (type === 'danger' || type === 'error') {
      colorStyles = 'bg-red-900 text-red-50 border-red-700';
      label = 'ERROR';
    }

    toast.className += ` ${colorStyles}`;
    const badge = document.createElement('span');
    badge.className = 'text-xs font-bold tracking-wide px-1.5 py-0.5 rounded bg-white/15 shrink-0';
    badge.textContent = label;
    const msgSpan = document.createElement('span');
    msgSpan.textContent = String(message || '');
    toast.appendChild(badge);
    toast.appendChild(msgSpan);

    container.appendChild(toast);

    // Animate in
    requestAnimationFrame(() => {
      toast.classList.remove('translate-y-4', 'opacity-0');
      toast.classList.add('translate-y-0', 'opacity-100');
    });

    // Auto dismiss
    setTimeout(() => {
      toast.classList.remove('translate-y-0', 'opacity-100');
      toast.classList.add('translate-y-4', 'opacity-0');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, durationMs);
  }

  /**
   * Screen Wake Lock API (Mandatory for field/driving roles)
   * Auto-reengages when returning from background (visibilitychange) cleanly without spam.
   */
  static _wakeLockInitialized = false;
  static _wakeLockSentinel = null;

  static initScreenWakeLock() {
    if (this._wakeLockInitialized) return;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;

    this._wakeLockInitialized = true;

    const requestLock = async () => {
      // Evitar solicitar si ya está activo
      if (this._wakeLockSentinel && !this._wakeLockSentinel.released) return;
      try {
        this._wakeLockSentinel = await navigator.wakeLock.request('screen');
        this._wakeLockSentinel.addEventListener('release', () => {
          this._wakeLockSentinel = null;
        }, { once: true });
      } catch {
        // Fallback silencioso sin polución de consola
        this._wakeLockSentinel = null;
      }
    };

    requestLock();

    // Re-enganche controlado al volver a la pestaña activa
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          requestLock();
        }
      });
    }
  }
}
