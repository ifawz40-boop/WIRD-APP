export const APP_ZOOM_STORAGE_KEY = 'wird:app-zoom-percent:v1';
export const MIN_APP_ZOOM_PERCENT = 75;
export const MAX_APP_ZOOM_PERCENT = 150;
export const APP_ZOOM_MIN_PERCENT = MIN_APP_ZOOM_PERCENT;
export const APP_ZOOM_MAX_PERCENT = MAX_APP_ZOOM_PERCENT;
export const DEFAULT_APP_ZOOM_PERCENT = 100;
export const APP_ZOOM_STEP = 10;

export const APP_ZOOM_PRESETS: readonly number[] = [80, 90, 100, 110, 125, 140] as const;

type AppZoomListener = (zoomPercent: number) => void;
const listeners = new Set<AppZoomListener>();

export function clampAppZoomPercent(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_APP_ZOOM_PERCENT;
  const rounded = Math.round(num / 5) * 5;
  return Math.min(MAX_APP_ZOOM_PERCENT, Math.max(MIN_APP_ZOOM_PERCENT, rounded));
}

export function stepAppZoomPercent(current: number, direction: 'in' | 'out', step: number = APP_ZOOM_STEP): number {
  const safeCurrent = clampAppZoomPercent(current);
  const delta = direction === 'in' ? Math.abs(step) : -Math.abs(step);
  return clampAppZoomPercent(safeCurrent + delta);
}

/**
 * Pure pinch-gesture scale helper: converts a two-finger distance ratio into a clamped zoom percentage.
 */
export function computePinchZoomPercent(
  startZoomPercent: number,
  initialDistancePx: number,
  currentDistancePx: number
): number {
  if (
    !Number.isFinite(initialDistancePx) ||
    !Number.isFinite(currentDistancePx) ||
    initialDistancePx < 16 ||
    currentDistancePx < 16
  ) {
    return clampAppZoomPercent(startZoomPercent);
  }
  const ratio = currentDistancePx / initialDistancePx;
  return clampAppZoomPercent(startZoomPercent * ratio);
}

export function loadAppZoomPercent(): number {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_APP_ZOOM_PERCENT;
    const raw = localStorage.getItem(APP_ZOOM_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_ZOOM_PERCENT;
    return clampAppZoomPercent(Number(raw));
  } catch {
    return DEFAULT_APP_ZOOM_PERCENT;
  }
}

export function applyAppZoomToDocument(zoomPercent: number): number {
  const clamped = clampAppZoomPercent(zoomPercent);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-wird-app-zoom', String(clamped));
    root.style.setProperty('--wird-app-zoom', String(clamped / 100));
    // Never mutate root fontSize: keeping :root at 100% lets browser-native pinch-zoom
    // and Ctrl +/- work cleanly (matching goldenquran.org) while the in-app +/- controls
    // scale the Printed Mushaf spread and reading typography directly via --wird-app-zoom
    // without bloating the Header, Sidebar, or bottom sheets.
    if (root.style.fontSize) {
      root.style.fontSize = '';
    }
  }
  return clamped;
}

export function saveAppZoomPercent(zoomPercent: number): number {
  const clamped = applyAppZoomToDocument(zoomPercent);
  try {
    if (typeof localStorage !== 'undefined') {
      if (clamped === DEFAULT_APP_ZOOM_PERCENT) {
        localStorage.removeItem(APP_ZOOM_STORAGE_KEY);
      } else {
        localStorage.setItem(APP_ZOOM_STORAGE_KEY, String(clamped));
      }
    }
  } catch {
    // Graceful degradation when localStorage is restricted
  }
  for (const listener of listeners) {
    listener(clamped);
  }
  return clamped;
}

export function resetAppZoomPercent(): number {
  return saveAppZoomPercent(DEFAULT_APP_ZOOM_PERCENT);
}

export function subscribeAppZoom(listener: AppZoomListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
