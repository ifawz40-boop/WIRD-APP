import fs from 'node:fs';
import path from 'node:path';
import {
  MUSHAF_PAGE_ASPECT_RATIO,
  MUSHAF_PAGE_CANONICAL_HEIGHT,
  MUSHAF_PAGE_CANONICAL_WIDTH,
  MUSHAF_SPREAD_ASPECT_RATIO,
  SETTINGS_TABS_ORDERED,
  computeMushafSpreadMaxWidthCss,
  estimateMushafSpreadDimensions,
} from '../services/mushafLayoutGeometry';

export function runMushafStabilityAndSettingsTabsTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  const test = (name: string, fn: () => void) => {
    try {
      fn();
      console.log(`  ✅ ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ❌ ${name}:`, err?.message || err);
      failed++;
    }
  };

  const assert = (cond: boolean, msg: string) => {
    if (!cond) throw new Error(msg);
  };

  test('Canonical Mushaf page geometry locks exact 345:550 aspect ratio across all 604 pages', () => {
    assert(MUSHAF_PAGE_CANONICAL_WIDTH === 345, 'Expected canonical width 345');
    assert(MUSHAF_PAGE_CANONICAL_HEIGHT === 550, 'Expected canonical height 550');
    assert(
      Math.abs(MUSHAF_PAGE_ASPECT_RATIO - 345 / 550) < 1e-6,
      'Single-page aspect ratio must equal 345/550'
    );
    assert(
      Math.abs(MUSHAF_SPREAD_ASPECT_RATIO - (345 * 2) / 550) < 1e-6,
      'Two-page spread aspect ratio must equal 690/550'
    );
  });

  test('Desktop 2-page spread fits cleanly inside 1440x900 viewport without vertical overflow', () => {
    const dims = estimateMushafSpreadDimensions({
      viewportWidth: 1440,
      viewportHeight: 900,
      isTwoPage: true,
      distractionFree: false,
    });
    assert(dims.leafWidth > 320 && dims.leafWidth <= 520, `Unexpected leaf width ${dims.leafWidth}`);
    assert(dims.leafHeight < 780, `Leaf height ${dims.leafHeight} must fit within 900px viewport`);
    assert(dims.spreadWidth <= 1120, `Spread width ${dims.spreadWidth} must fit within container`);
    assert(dims.fitsViewportHeight, 'Desktop 2-page spread must fit within viewport height');
    assert(
      Math.abs(dims.leafWidth / dims.leafHeight - MUSHAF_PAGE_ASPECT_RATIO) < 0.01,
      'Computed page dimensions must preserve canonical aspect ratio'
    );

    const css = computeMushafSpreadMaxWidthCss({ isTwoPage: true, distractionFree: false });
    assert(css.includes('100dvh') && css.includes('min('), 'Spread max-width CSS must bound height to 100dvh');
  });

  test('Mobile single-page Mushaf stays bounded to viewport height without jumping', () => {
    const dims = estimateMushafSpreadDimensions({
      viewportWidth: 390,
      viewportHeight: 844,
      isTwoPage: false,
      distractionFree: false,
    });
    assert(dims.leafWidth <= 390, `Mobile page width ${dims.leafWidth} must fit 390px viewport`);
    assert(dims.leafHeight <= 660, `Mobile page height ${dims.leafHeight} must stay compact`);
    assert(dims.fitsViewportHeight, 'Mobile single-page Mushaf must fit within viewport height');
  });

  test('Settings tabs are prioritized with Account & Recitation first and Appearance last', () => {
    const ids = SETTINGS_TABS_ORDERED.map(t => t.id);
    assert(ids.length === 4, `Expected 4 settings tabs, got ${ids.length}`);
    assert(ids[0] === 'account', `First tab must be account, got ${ids[0]}`);
    assert(ids[1] === 'offline', `Second tab must be offline, got ${ids[1]}`);
    assert(ids[2] === 'sync', `Third tab must be sync, got ${ids[2]}`);
    assert(ids[3] === 'appearance', `Last tab must be appearance, got ${ids[3]}`);
  });

  test('BrandDesignShowcase removed the handcrafted UI components demo section while keeping color tokens', () => {
    const showcaseSource = fs.readFileSync(
      path.resolve('./src/components/brand/BrandDesignShowcase.tsx'),
      'utf8'
    );
    assert(
      !showcaseSource.includes('المكونات الأساسية المصممة يدوياً'),
      'BrandDesignShowcase must not contain the handcrafted components section'
    );
    assert(
      showcaseSource.includes('توكنز الألوان'),
      'BrandDesignShowcase must still display the color tokens reference'
    );
  });

  test('SettingsView implements Ruqyah-style role=tablist sub-pages and dropdown menus without clutter', () => {
    const settingsSource = fs.readFileSync(
      path.resolve('./src/components/settings/SettingsView.tsx'),
      'utf8'
    );
    assert(settingsSource.includes('role="tablist"'), 'SettingsView must expose an accessible tablist');
    assert(settingsSource.includes("useState<SettingsTabId>('account')"), 'SettingsView must open on account tab by default');
    assert(settingsSource.includes('التجهيز للعمل دون إنترنت'), 'SettingsView offline tab must preserve E2E heading');
    assert(
      settingsSource.includes('aria-label="نطاق تحميل التلاوات أوفلاين"'),
      'SettingsView must use a dropdown for offline audio download scope'
    );
  });

  test('Printed Mushaf facsimile and bookmarks panel maintain fixed aspect ratio and compact controls', () => {
    const facsimileSource = fs.readFileSync(
      path.resolve('./src/components/library/QuranMushafFacsimilePage.tsx'),
      'utf8'
    );
    const bookmarksSource = fs.readFileSync(
      path.resolve('./src/components/library/MushafBookmarksPanel.tsx'),
      'utf8'
    );
    assert(
      facsimileSource.includes('aspect-[345/550]'),
      'QuranMushafFacsimilePage must lock canonical 345/550 frame height'
    );
    assert(
      facsimileSource.includes("preserveAspectRatio', 'xMidYMid meet'"),
      'QuranMushafFacsimilePage must use preserveAspectRatio xMidYMid meet for zero-jump paging'
    );
    assert(
      bookmarksSource.includes('aria-label="الانتقال السريع إلى فاصل أو علامة محفوظة"'),
      'MushafBookmarksPanel must expose compact quick-jump dropdown'
    );
    assert(
      !bookmarksSource.includes('أرباع الأحزاب'),
      'MushafBookmarksPanel must not mix unrelated Hizb quarters controls into bookmarks'
    );
  });

  test('Opposite-page Tafsir spread gives generous reading width while staying viewport-fitted', () => {
    const regular = estimateMushafSpreadDimensions({
      viewportWidth: 1440,
      viewportHeight: 900,
      isTwoPage: true,
      isOppositeTafsirActive: false,
    });
    const opposite = estimateMushafSpreadDimensions({
      viewportWidth: 1440,
      viewportHeight: 900,
      isTwoPage: true,
      isOppositeTafsirActive: true,
    });
    assert(
      opposite.spreadWidth > regular.spreadWidth,
      `Opposite-page Tafsir spread (${opposite.spreadWidth}) should be wider than standard spread (${regular.spreadWidth})`
    );
    assert(opposite.leafWidth >= 420, `Opposite-page Tafsir column width ${opposite.leafWidth} should be >= 420px on 1440px desktop`);
    assert(opposite.fitsViewportHeight, 'Opposite-page Tafsir spread must remain viewport-fitted');

    const tabletOpposite = estimateMushafSpreadDimensions({
      viewportWidth: 1024,
      viewportHeight: 768,
      isTwoPage: true,
      isOppositeTafsirActive: true,
    });
    assert(tabletOpposite.spreadWidth <= 1000, `Tablet opposite spread ${tabletOpposite.spreadWidth} must not overflow 1024px`);
  });

  test('TafsirContentPane collapses settings behind compact toggle and preserves responsive bounds across views', () => {
    const tafsirSource = fs.readFileSync(
      path.resolve('./src/components/library/TafsirContentPane.tsx'),
      'utf8'
    );
    const seriesSource = fs.readFileSync(
      path.resolve('./src/components/series/VideoSeriesView.tsx'),
      'utf8'
    );
    const seerahLandingSource = fs.readFileSync(
      path.resolve('./src/components/seerah/SeerahBookLanding.tsx'),
      'utf8'
    );
    const librarySource = fs.readFileSync(
      path.resolve('./src/components/library/QuranLibraryView.tsx'),
      'utf8'
    );

    assert(
      tafsirSource.includes('useState(false)') && tafsirSource.includes('aria-label="إعدادات التفسير"'),
      'TafsirContentPane must collapse settings behind a compact settings toggle by default'
    );
    assert(
      tafsirSource.includes('data-testid="tafsir-settings-panel"'),
      'TafsirContentPane must expose the collapsible settings panel region'
    );
    assert(
      seriesSource.includes('w-full sm:w-auto sm:max-w-[260px] max-w-full min-w-0'),
      'VideoSeriesView selector must stay constrained within mobile viewport width'
    );
    assert(
      seerahLandingSource.includes('w-full sm:w-auto max-w-full min-w-0'),
      'SeerahBookLanding era selector must not overflow small mobile screens'
    );
    assert(
      librarySource.includes('grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'),
      'QuranLibraryView directory grid must use 2 columns on 1024px tablets to prevent card action clipping'
    );
  });

  test('Bottom-up half-page Tafsir sheet keeps Mushaf centered and wires conditional AsbabAlNuzulSection', () => {
    const spreadSource = fs.readFileSync(
      path.resolve('./src/components/library/PrintedMushafSpread.tsx'),
      'utf8'
    );
    const tafsirPaneSource = fs.readFileSync(
      path.resolve('./src/components/library/TafsirContentPane.tsx'),
      'utf8'
    );
    const tafsirSheetSource = fs.readFileSync(
      path.resolve('./src/components/library/TafsirSheet.tsx'),
      'utf8'
    );
    const asbabSectionSource = fs.readFileSync(
      path.resolve('./src/components/shared/AsbabAlNuzulSection.tsx'),
      'utf8'
    );

    assert(
      spreadSource.includes('aria-label="نافذة التفسير السفلية"') &&
        spreadSource.includes('fixed inset-x-0 bottom-0') &&
        spreadSource.includes('slide-in-from-bottom-8'),
      'PrintedMushafSpread must render desktop panel mode as a bottom-up half-page floating sheet'
    );
    assert(
      !spreadSource.includes('aria-label="لوحة التفسير الجانبية"'),
      'Legacy side-panel aria-label must be replaced with نافذة التفسير السفلية'
    );
    assert(
      tafsirPaneSource.includes('<span>نافذة سفلية</span>') &&
        tafsirPaneSource.includes('<AsbabAlNuzulSection ayah={ayah} />'),
      'TafsirContentPane must label the sheet نافذة سفلية and mount AsbabAlNuzulSection'
    );
    assert(
      tafsirSheetSource.includes('flex items-end justify-center') &&
        tafsirSheetSource.includes('slide-in-from-bottom-8'),
      'TafsirSheet must rise smoothly from bottom to top across viewports'
    );
    assert(
      asbabSectionSource.includes('if (!data?.available || !data.text) return null;') &&
        asbabSectionSource.includes('سبب النزول'),
      'AsbabAlNuzulSection must hide completely when no authentic story exists and show سبب النزول when available'
    );
  });

  return { passed, failed };
}
