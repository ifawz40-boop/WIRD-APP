/**
 * Pure geometry and sizing helpers for the Printed Mushaf (King Fahd Complex
 * 345:550 Madinah Mushaf proportions) so every page 1..604 renders inside an
 * identical fixed box that fits cleanly within the viewport without shifting
 * size or scroll level across page turns.
 */

export const MUSHAF_PAGE_CANONICAL_WIDTH = 345;
export const MUSHAF_PAGE_CANONICAL_HEIGHT = 550;
export const MUSHAF_PAGE_ASPECT_RATIO =
  MUSHAF_PAGE_CANONICAL_WIDTH / MUSHAF_PAGE_CANONICAL_HEIGHT; // ~0.62727
export const MUSHAF_SPREAD_ASPECT_RATIO = MUSHAF_PAGE_ASPECT_RATIO * 2; // ~1.25455

export interface MushafStageSizingOptions {
  isTwoPage: boolean;
  distractionFree?: boolean;
  isOppositeTafsirActive?: boolean;
  zoomPercent?: number;
  surface?: 'library' | 'session';
}

function resolveModeSizingMetrics(options: {
  isTwoPage: boolean;
  distractionFree: boolean;
  isOppositeTafsirActive: boolean;
  surface: 'library' | 'session';
}): {
  reservedVerticalPx: number;
  minLeafHeightPx: number;
  maxLeafHeightPx: number;
  ratio: number;
  bindingOverheadPx: number;
} {
  const { isTwoPage, distractionFree, isOppositeTafsirActive, surface } = options;
  const isWideSpread = isTwoPage || isOppositeTafsirActive;
  const isSession = surface === 'session';

  if (distractionFree) {
    return {
      reservedVerticalPx: 112,
      minLeafHeightPx: 480,
      maxLeafHeightPx: isWideSpread ? 840 : 820,
      ratio: isOppositeTafsirActive
        ? MUSHAF_SPREAD_ASPECT_RATIO * 1.12
        : isTwoPage
          ? MUSHAF_SPREAD_ASPECT_RATIO
          : MUSHAF_PAGE_ASPECT_RATIO,
      bindingOverheadPx: isWideSpread ? 44 : 24,
    };
  }

  if (isOppositeTafsirActive) {
    return {
      reservedVerticalPx: isSession ? 345 : 265,
      minLeafHeightPx: 470,
      maxLeafHeightPx: isSession ? 700 : 740,
      ratio: MUSHAF_SPREAD_ASPECT_RATIO * 1.12,
      bindingOverheadPx: 44,
    };
  }

  if (isTwoPage) {
    // Accounts for top chrome (library ~210px, session ~305px) + rendered leaf header/footer/padding (~56px)
    // so 1366x768, 1440x900, and 1920x1080 fit cleanly above the fold without feeling small.
    return {
      reservedVerticalPx: isSession ? 355 : 268,
      minLeafHeightPx: isSession ? 430 : 480,
      maxLeafHeightPx: isSession ? 680 : 740,
      ratio: MUSHAF_SPREAD_ASPECT_RATIO,
      bindingOverheadPx: 44,
    };
  }

  // Single-page mode (phones, portrait tablets, or desktop 1-page reading):
  // High minLeafHeightPx keeps small phones (375x667) edge-to-edge readable (~347px wide),
  // while vertical reservation keeps desktop/tablet 1-page completely above the fold.
  return {
    reservedVerticalPx: isSession ? 340 : 265,
    minLeafHeightPx: 515,
    maxLeafHeightPx: isSession ? 690 : 740,
    ratio: MUSHAF_PAGE_ASPECT_RATIO,
    bindingOverheadPx: 24,
  };
}

/**
 * Computes a responsive CSS `maxWidth` / `width` expression that guarantees the Printed
 * Mushaf spread (2 facing pages or 1 page) fits comfortably inside the viewport
 * height at 100% while genuinely magnifying (unclipped inside a scrollable viewport)
 * or shrinking proportionally when the user adjusts in-app zoom.
 */
export function computeMushafSpreadMaxWidthCss(
  options: MushafStageSizingOptions
): string {
  const {
    isTwoPage,
    distractionFree = false,
    isOppositeTafsirActive = false,
    zoomPercent = 100,
    surface = 'library',
  } = options;

  const {
    reservedVerticalPx,
    minLeafHeightPx,
    maxLeafHeightPx,
    ratio,
    bindingOverheadPx,
  } = resolveModeSizingMetrics({ isTwoPage, distractionFree, isOppositeTafsirActive, surface });

  const baseSpreadExpr = `clamp(${minLeafHeightPx}px, calc(100dvh - ${reservedVerticalPx}px), ${maxLeafHeightPx}px) * ${ratio.toFixed(5)} + ${bindingOverheadPx}px`;
  const safeZoom =
    typeof zoomPercent === 'number' && Number.isFinite(zoomPercent)
      ? Math.min(150, Math.max(75, Math.round(zoomPercent)))
      : 100;

  if (safeZoom === 100) {
    return `min(100%, calc(${baseSpreadExpr}))`;
  }

  const scale = (safeZoom / 100).toFixed(2);
  if (safeZoom > 100) {
    // Magnified view: intentionally uncap from 100% so the Mushaf genuinely enlarges inside
    // its scrollable stage instead of getting squished back to the same viewport box.
    return `calc((${baseSpreadExpr}) * ${scale})`;
  }

  return `min(100%, calc((${baseSpreadExpr}) * ${scale}))`;
}

/**
 * Pure numeric estimator used by unit tests to verify viewport-fit geometry
 * across common desktop, tablet, and mobile screens.
 */
export function estimateMushafSpreadDimensions(params: {
  viewportWidth: number;
  viewportHeight: number;
  isTwoPage: boolean;
  distractionFree?: boolean;
  isOppositeTafsirActive?: boolean;
  zoomPercent?: number;
  surface?: 'library' | 'session';
}): { spreadWidth: number; leafWidth: number; leafHeight: number; fitsViewportHeight: boolean } {
  const {
    viewportWidth,
    viewportHeight,
    isTwoPage,
    distractionFree = false,
    isOppositeTafsirActive = false,
    zoomPercent = 100,
    surface = 'library',
  } = params;
  const {
    reservedVerticalPx,
    minLeafHeightPx,
    maxLeafHeightPx,
    ratio,
    bindingOverheadPx,
  } = resolveModeSizingMetrics({ isTwoPage, distractionFree, isOppositeTafsirActive, surface });

  const targetLeafHeight = Math.min(
    maxLeafHeightPx,
    Math.max(minLeafHeightPx, viewportHeight - reservedVerticalPx)
  );
  const safeZoom =
    typeof zoomPercent === 'number' && Number.isFinite(zoomPercent)
      ? Math.min(150, Math.max(75, Math.round(zoomPercent)))
      : 100;
  const idealSpreadWidth = (targetLeafHeight * ratio + bindingOverheadPx) * (safeZoom / 100);
  const horizontalMargin = viewportWidth < 640 ? 16 : 24;
  const availableWidth = Math.max(280, viewportWidth - horizontalMargin);
  const spreadWidth = Math.round(
    safeZoom > 100 ? idealSpreadWidth : Math.min(availableWidth, idealSpreadWidth)
  );
  const innerWidth = Math.max(240, spreadWidth - bindingOverheadPx);
  const leafWidth = Math.round(isTwoPage || isOppositeTafsirActive ? innerWidth / 2 : innerWidth);
  const leafHeight = Math.round(leafWidth / MUSHAF_PAGE_ASPECT_RATIO);

  return {
    spreadWidth,
    leafWidth,
    leafHeight,
    fitsViewportHeight: leafHeight <= viewportHeight - 60,
  };
}

export type SettingsTabId = 'account' | 'offline' | 'sync' | 'appearance';

export interface SettingsTabDefinition {
  id: SettingsTabId;
  labelAr: string;
  shortDescAr: string;
}

/**
 * Canonical Settings sub-pages ordered strictly from highest everyday priority
 * (Account & Recitation, Offline Readiness, Cloud Sync & Backup) down to
 * Appearance last (since Light/Dark & Palette are already 1 tap away in Header).
 */
export const SETTINGS_TABS_ORDERED: readonly SettingsTabDefinition[] = [
  {
    id: 'account',
    labelAr: 'الحساب والتلاوة',
    shortDescAr: 'الملف الشخصي، القارئ المعتمد، وتكرار الآيات',
  },
  {
    id: 'offline',
    labelAr: 'العمل دون إنترنت',
    shortDescAr: 'تجهيز التطبيق وتحميل التلاوات للاستماع أوفلاين',
  },
  {
    id: 'sync',
    labelAr: 'المزامنة والبيانات',
    shortDescAr: 'المزامنة السحابية، الخزنة الخاصة، والنسخ الاحتياطي',
  },
  {
    id: 'appearance',
    labelAr: 'المظهر والعرض',
    shortDescAr: 'الخط القرآني، خامة الورق، وتكبير الصفحات',
  },
] as const;
