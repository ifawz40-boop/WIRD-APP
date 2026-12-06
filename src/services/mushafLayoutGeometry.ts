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
  } = options;

  // Vertical chrome reservation (px): header + toolbar + thin spread bar + margins
  // Keeps 100% of both facing pages visible above the fold on 1440x900 laptops (matching goldenquran.org),
  // while Mushaf-Only mode expands to command almost the entire screen.
  const reservedVerticalPx = distractionFree ? 104 : isOppositeTafsirActive ? 250 : 300;
  // Minimum leaf height floor so tiny landscape windows remain legible
  const minLeafHeightPx = distractionFree ? 440 : isOppositeTafsirActive ? 450 : 390;
  const maxLeafHeightPx = distractionFree ? 840 : isOppositeTafsirActive ? 690 : 640;

  // Target width for a 2-page spread (or opposite-tafsir 2-column spread) vs 1-page
  const ratio = isOppositeTafsirActive
    ? MUSHAF_SPREAD_ASPECT_RATIO * 1.12
    : isTwoPage
    ? MUSHAF_SPREAD_ASPECT_RATIO
    : MUSHAF_PAGE_ASPECT_RATIO;

  // Include ~52px for horizontal padding + fore-edge binding thickness
  const bindingOverheadPx = isTwoPage || isOppositeTafsirActive ? 52 : 34;

  const baseSpreadExpr = `clamp(${minLeafHeightPx}px, calc(100dvh - ${reservedVerticalPx}px), ${maxLeafHeightPx}px) * ${ratio.toFixed(5)} + ${bindingOverheadPx}px`;
  const safeZoom =
    typeof zoomPercent === 'number' && Number.isFinite(zoomPercent)
      ? Math.min(150, Math.max(75, Math.round(zoomPercent)))
      : 100;

  if (safeZoom === 100) {
    // Example on 1440×900 desktop (2-page, normal mode):
    // leafH = clamp(390px, 100dvh - 300px, 640px) -> 600px
    // spreadMaxW = 600 * 1.25455 + 52 ≈ 805px -> each page ~376×600px (fits 100% inside 900px viewport!)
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
}): { spreadWidth: number; leafWidth: number; leafHeight: number; fitsViewportHeight: boolean } {
  const {
    viewportWidth,
    viewportHeight,
    isTwoPage,
    distractionFree = false,
    isOppositeTafsirActive = false,
    zoomPercent = 100,
  } = params;
  const reservedVerticalPx = distractionFree ? 104 : isOppositeTafsirActive ? 250 : 300;
  const minLeafHeightPx = distractionFree ? 440 : isOppositeTafsirActive ? 450 : 390;
  const maxLeafHeightPx = distractionFree ? 840 : isOppositeTafsirActive ? 690 : 640;
  const ratio = isOppositeTafsirActive
    ? MUSHAF_SPREAD_ASPECT_RATIO * 1.12
    : isTwoPage
    ? MUSHAF_SPREAD_ASPECT_RATIO
    : MUSHAF_PAGE_ASPECT_RATIO;
  const bindingOverheadPx = isTwoPage || isOppositeTafsirActive ? 52 : 34;

  const targetLeafHeight = Math.min(
    maxLeafHeightPx,
    Math.max(minLeafHeightPx, viewportHeight - reservedVerticalPx)
  );
  const safeZoom =
    typeof zoomPercent === 'number' && Number.isFinite(zoomPercent)
      ? Math.min(150, Math.max(75, Math.round(zoomPercent)))
      : 100;
  const idealSpreadWidth = (targetLeafHeight * ratio + bindingOverheadPx) * (safeZoom / 100);
  const availableWidth = Math.max(280, viewportWidth - 24);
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
