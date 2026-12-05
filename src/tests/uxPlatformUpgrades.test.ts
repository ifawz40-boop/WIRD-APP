import {
  APP_ZOOM_PRESETS,
  DEFAULT_APP_ZOOM_PERCENT,
  MAX_APP_ZOOM_PERCENT,
  MIN_APP_ZOOM_PERCENT,
  clampAppZoomPercent,
  computePinchZoomPercent,
  loadAppZoomPercent,
  resetAppZoomPercent,
  saveAppZoomPercent,
  stepAppZoomPercent,
} from '../services/appZoomPreferences';
import {
  DEFAULT_MUSHAF_RIBBONS,
  MAX_CUSTOM_MUSHAF_RIBBONS,
  createCustomMushafRibbon,
  deleteCustomMushafRibbon,
  placeMushafRibbon,
  readMushafRibbons,
  sanitizeRibbonColorHex,
  updateCustomMushafRibbon,
} from '../services/mushafRibbonBookmarksService';
import {
  applyMergedAuxiliaryDomainSnapshot,
  captureAuxiliaryDomainSnapshot,
  isValidAuxiliaryDomainSnapshot,
  mergeAuxiliaryDomainSnapshots,
} from '../services/auxiliaryDomainsSchema';
import {
  compactSingleEnginePlan,
  expandCompactEnginePlan,
} from '../services/accountCloudBundleService';
import { PlanningEngine, type PlanGenerationInput } from '../services/planningEngine';
import { summarizeScheduleMilestones } from '../services/planConsolidationEngine';
import { readRuqyahFavorites, toggleRuqyahFavorite } from '../services/ruqyahFavoritesService';
import {
  SeerahAudioDownloadManager,
} from '../services/seerahAudioDownloadManager';
import {
  isSeerahAutoCacheOnPlayEnabled,
  setSeerahAutoCacheOnPlay,
} from '../services/seerahAudioNarratorService';
import type {
  SeerahBookManifest,
  SeerahChapterDocument,
  SeerahCharacterDocument,
} from '../services/seerahBookService';
import { StorageService } from '../services/storageService';

function createMemoryLocalStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

export async function runUxPlatformUpgradesTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, message: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  ❌ [FAIL] ${message}`);
    }
  };

  const originalLocalStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const memoryStorage = createMemoryLocalStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });

  try {
    StorageService.setStorageScope('guest');

    // 1. App-wide zoom preferences & two-finger pinch math
    assert(clampAppZoomPercent(50) === MIN_APP_ZOOM_PERCENT, 'clampAppZoomPercent clamps below minimum to 75');
    assert(clampAppZoomPercent(220) === MAX_APP_ZOOM_PERCENT, 'clampAppZoomPercent clamps above maximum to 150');
    assert(clampAppZoomPercent(112) === 110, 'clampAppZoomPercent rounds to nearest 5%');
    assert(clampAppZoomPercent(Number.NaN) === DEFAULT_APP_ZOOM_PERCENT, 'clampAppZoomPercent falls back to 100 on NaN');
    assert(stepAppZoomPercent(100, 'in') === 110, 'stepAppZoomPercent steps up by 10%');
    assert(stepAppZoomPercent(100, 'out') === 90, 'stepAppZoomPercent steps down by 10%');
    assert(APP_ZOOM_PRESETS.includes(100) && APP_ZOOM_PRESETS.includes(125), 'APP_ZOOM_PRESETS includes 100 and 125');

    assert(computePinchZoomPercent(100, 100, 125) === 125, 'computePinchZoomPercent scales pinch-out proportionally');
    assert(computePinchZoomPercent(100, 200, 160) === 80, 'computePinchZoomPercent scales pinch-in proportionally');
    assert(computePinchZoomPercent(100, 10, 50) === 100, 'computePinchZoomPercent ignores tiny noise finger distance');

    saveAppZoomPercent(120);
    assert(loadAppZoomPercent() === 120, 'saveAppZoomPercent persists zoom percentage');
    resetAppZoomPercent();
    assert(loadAppZoomPercent() === DEFAULT_APP_ZOOM_PERCENT, 'resetAppZoomPercent restores default 100%');

    // 2. Custom Mushaf Ribbons + Cloud Sync V4 CRDT merge + HLC tombstones
    assert(sanitizeRibbonColorHex('#abc') === '#AABBCC', 'sanitizeRibbonColorHex expands 3-digit hex');
    assert(sanitizeRibbonColorHex('not-a-color', '#1D4E89') === '#1D4E89', 'sanitizeRibbonColorHex rejects invalid strings');

    const created = createCustomMushafRibbon({
      labelAr: 'فاصل سورة الكهف',
      colorHex: '#6b3fa0',
      page: 293,
      note: 'ورد الجمعة',
    });
    assert(created.created !== null && created.created.id.startsWith('custom-ribbon-'), 'createCustomMushafRibbon creates valid custom ribbon');
    assert(created.created?.colorHex === '#6B3FA0', 'createCustomMushafRibbon normalizes color hex');
    assert(created.ribbons.length === DEFAULT_MUSHAF_RIBBONS.length + 1, 'load/create includes defaults plus custom ribbon');

    const customId = created.created!.id;
    updateCustomMushafRibbon(customId, {
      labelAr: 'فاصل الكهف المحدث',
      colorHex: '#0e7490',
      note: 'ملاحظة محدثة',
    });
    const updated = placeMushafRibbon(customId, 295);
    const updatedItem = updated.find((r) => r.id === customId);
    assert(
      updatedItem?.labelAr === 'فاصل الكهف المحدث' && updatedItem.page === 295 && updatedItem.colorHex === '#0E7490',
      'updateCustomMushafRibbon & placeMushafRibbon update custom ribbon name, color, page, and note'
    );

    // Capture device A snapshot before deletion
    const snapshotWithCustom = captureAuxiliaryDomainSnapshot((key) => StorageService.getRawItem(key));
    assert(isValidAuxiliaryDomainSnapshot(snapshotWithCustom), 'Auxiliary snapshot with custom ribbon passes schema validation');
    assert(
      snapshotWithCustom.ribbons.some((r) => r.id === customId),
      'Auxiliary snapshot includes custom ribbon'
    );

    // Delete on device B -> tombstone must prevent resurrection when merging device A's older snapshot
    const afterDelete = deleteCustomMushafRibbon(customId);
    assert(!afterDelete.some((r) => r.id === customId), 'deleteCustomMushafRibbon removes custom ribbon locally');
    const snapshotAfterDelete = captureAuxiliaryDomainSnapshot((key) => StorageService.getRawItem(key));
    assert(isValidAuxiliaryDomainSnapshot(snapshotAfterDelete), 'Auxiliary snapshot after deletion passes schema validation');

    const mergedAfterDelete = mergeAuxiliaryDomainSnapshots(snapshotAfterDelete, snapshotWithCustom);
    assert(
      !mergedAfterDelete.ribbons.some((r) => r.id === customId),
      'CRDT merge with HLC tombstone prevents resurrection of deleted custom ribbon'
    );

    // Also test reverse merge direction (commutativity)
    const reverseMerged = mergeAuxiliaryDomainSnapshots(snapshotWithCustom, snapshotAfterDelete);
    assert(
      !reverseMerged.ribbons.some((r) => r.id === customId),
      'Reverse CRDT merge also prevents resurrection of deleted custom ribbon'
    );

    // Cap enforcement at MAX_CUSTOM_MUSHAF_RIBBONS
    for (let i = 0; i < MAX_CUSTOM_MUSHAF_RIBBONS + 3; i++) {
      createCustomMushafRibbon({ labelAr: `فاصل ${i + 1}`, colorHex: '#0F6A4B', page: i + 1 });
    }
    const allRibbons = readMushafRibbons();
    const customCount = allRibbons.filter((r) => r.isCustom).length;
    assert(
      customCount === MAX_CUSTOM_MUSHAF_RIBBONS,
      `Custom ribbons strictly bounded at MAX_CUSTOM_MUSHAF_RIBBONS (${MAX_CUSTOM_MUSHAF_RIBBONS}), got ${customCount}`
    );

    // 3. Plan Milestone Consolidation Ladder Engine
    const baseInput: PlanGenerationInput = {
      title: 'خطة البقرة التراكمية',
      startSurah: 2,
      startAyah: 1,
      endSurah: 2,
      endAyah: 141, // Full Juz 1 of Al-Baqarah (141 ayahs -> ~20 pages, 8 rubs, 2 hizbs, 1 juz)
      level: 'intermediate',
      dailyAvailableMinutes: 30,
      dailyRevisionMinutes: 15,
      paceType: 'verses_per_day',
      paceQuantity: 5, // Less than 1 page per day
      activeDays: [0, 1, 2, 3, 4, 5, 6],
      restDays: [],
      startDate: '2026-12-01',
      schedulePreference: 'single_session',
      consolidationMode: 'milestone_ladder',
    };

    const ladderPlan = PlanningEngine.generatePlan(baseInput);
    const ladderSummary = summarizeScheduleMilestones(ladderPlan.schedule);
    assert(ladderPlan.input.consolidationMode === 'milestone_ladder', 'Generated plan preserves consolidationMode');
    assert(ladderSummary.pages > 0, `Milestone ladder emits full-page consolidation tasks (got ${ladderSummary.pages})`);
    assert(ladderSummary.twoPages > 0, `Milestone ladder emits two-page consolidation tasks (got ${ladderSummary.twoPages})`);
    assert(ladderSummary.rubs > 0, `Milestone ladder emits full-rub consolidation tasks (got ${ladderSummary.rubs})`);
    assert(ladderSummary.halfHizbs > 0, `Milestone ladder emits half-hizb (two-rub) consolidation tasks (got ${ladderSummary.halfHizbs})`);
    assert(ladderSummary.hizbs > 0, `Milestone ladder emits full-hizb consolidation tasks (got ${ladderSummary.hizbs})`);
    assert(ladderSummary.juzs >= 1, `Milestone ladder emits full-juz consolidation task (got ${ladderSummary.juzs})`);

    // Single-surah milestone coordinates must be populated for 1-tap review launch
    const firstMilestoneDay = ladderPlan.schedule.find(
      (d) => d.minorRevisionTask?.milestoneKind === 'page' || d.minorRevisionTask?.milestoneKind === 'two_pages'
    );
    assert(
      Boolean(
        firstMilestoneDay?.minorRevisionTask?.surahNumber === 2 &&
          firstMilestoneDay.minorRevisionTask.startAyah &&
          firstMilestoneDay.minorRevisionTask.endAyah
      ),
      'Single-surah milestone tasks populate surahNumber/startAyah/endAyah for 1-tap review launch'
    );

    // Full surah completion milestone (Al-Mulk 30 ayahs at 5 ayahs/day -> finishes on day 6)
    const surahPlan = PlanningEngine.generatePlan({
      ...baseInput,
      title: 'خطة سورة الملك',
      startSurah: 67,
      startAyah: 1,
      endSurah: 67,
      endAyah: 30,
    });
    const surahSummary = summarizeScheduleMilestones(surahPlan.schedule);
    assert(surahSummary.surahs === 1, `Multi-day full surah completion emits surah milestone (got ${surahSummary.surahs})`);

    // Standard mode must not emit milestone ladder markers
    const standardPlan = PlanningEngine.generatePlan({
      ...baseInput,
      startSurah: 67,
      startAyah: 1,
      endSurah: 67,
      endAyah: 30,
      consolidationMode: 'standard',
    });
    const standardSummary = summarizeScheduleMilestones(standardPlan.schedule);
    assert(standardSummary.total === 0, 'Standard consolidation mode emits zero milestone ladder markers');

    // StorageService persistence round-trip preserves milestoneKind & milestoneLabelAr
    const savedOk = StorageService.saveEnginePlans([surahPlan]);
    assert(savedOk, 'StorageService.saveEnginePlans accepts plan with milestone ladder fields');
    const reloaded = StorageService.getEnginePlans();
    const reloadedSurahMilestone = reloaded[0]?.schedule.some(
      (d) => d.majorRevisionTask?.milestoneKind === 'surah' && Boolean(d.majorRevisionTask.milestoneLabelAr)
    );
    assert(reloadedSurahMilestone, 'StorageService round-trip preserves milestoneKind and milestoneLabelAr');

    // 4. Hierarchical Stop Consolidation Mode (Page 1 -> Pages 1-2 -> Dedicated Rub' Day -> Two-Rub' Day)
    const hierarchicalPlan = PlanningEngine.generatePlan({
      ...baseInput,
      title: 'خطة الجمع المرحلي المتقن',
      consolidationMode: 'hierarchical_stop',
    });
    const consolidationDays = hierarchicalPlan.schedule.filter((d) => d.isConsolidationDay);
    assert(
      consolidationDays.length >= 8,
      `Hierarchical stop mode inserts dedicated consolidation days for Rub/Half-Hizb/Hizb/Juz (got ${consolidationDays.length})`
    );
    assert(
      consolidationDays.every((d) => !d.memorizationTask && Boolean(d.majorRevisionTask)),
      'Dedicated consolidation days carry no new memorization task and focus on major milestone recitation'
    );
    // Verify no daily memorization chunk crosses Rub' 1 end (2:25 -> Rub' 2 starts at 2:26)
    const crossesFirstRub = hierarchicalPlan.schedule.some(
      (d) =>
        d.memorizationTask &&
        d.memorizationTask.surahNumber === 2 &&
        d.memorizationTask.startAyah <= 25 &&
        d.memorizationTask.endAyah >= 26
    );
    assert(!crossesFirstRub, 'Hierarchical stop mode slices cleanly at Rub boundaries before starting next Rub');

    const compactedHierarchical = compactSingleEnginePlan(hierarchicalPlan);
    const expandedHierarchical = expandCompactEnginePlan(compactedHierarchical);
    assert(
      expandedHierarchical !== null &&
        expandedHierarchical.schedule.filter((d) => d.isConsolidationDay).length === consolidationDays.length,
      'Cloud Sync V4 compact/expand round-trips hierarchical_stop consolidation days losslessly'
    );

    // 5. Seerah Audio Download Queue, Multi-Select Chapters & Characters, and Auto-Cache Toggle
    assert(isSeerahAutoCacheOnPlayEnabled() === true, 'Seerah auto-cache on play defaults to enabled');
    setSeerahAutoCacheOnPlay(false);
    assert(isSeerahAutoCacheOnPlayEnabled() === false, 'setSeerahAutoCacheOnPlay disables auto-cache on play');

    const mockManifest = {
      schemaVersion: 1,
      title: 'السيرة',
      subtitle: '',
      totalEras: 1,
      totalSections: 1,
      totalChapters: 2,
      totalCharacters: 2,
      eras: [],
      sections: [],
      places: [],
      sources: [],
      chapters: [
        {
          id: 'ch-1',
          order: 1,
          eraId: 'e1',
          sectionId: 's1',
          title: 'الفصل الأول',
          subtitle: 'مدخل',
          periodLabel: 'مكة',
          datePrecision: 'approximate',
          status: 'published',
          wordCount: 100,
          estimatedReadingMinutes: 3,
        },
        {
          id: 'ch-2',
          order: 2,
          eraId: 'e1',
          sectionId: 's1',
          title: 'الفصل الثاني',
          subtitle: 'البعثة',
          periodLabel: 'مكة',
          datePrecision: 'approximate',
          status: 'published',
          wordCount: 100,
          estimatedReadingMinutes: 4,
        },
      ],
      characters: [
        {
          id: 'char-1',
          name: 'أبو بكر الصديق',
          epithet: 'الصديق',
          category: 'العشرة المبشرون',
          summary: 'رفيق الهجرة',
          estimatedReadingMinutes: 3,
          linkedChapterIds: ['ch-1'],
        },
      ],
    } as unknown as SeerahBookManifest;

    const testManager = new SeerahAudioDownloadManager();
    let downloadedSegmentCalls = 0;
    let deletedSegmentBatches = 0;
    testManager.configureForTesting({
      loadChapter: async (id: string) =>
        ({
          id,
          order: id === 'ch-1' ? 1 : 2,
          eraId: 'e1',
          sectionId: 's1',
          title: id,
          subtitle: 'فرعي',
          periodLabel: 'مكة',
          datePrecision: 'approximate',
          status: 'published',
          reviews: { historical: 'ok', language: 'ok', quotation: 'ok' },
          wordCount: 50,
          estimatedReadingMinutes: 2,
          openingHook: 'مقدمة الفصل',
          historicalContext: '',
          scenes: [],
          closingBridge: '',
          keyTakeaways: [],
          characterIds: [],
          placeIds: [],
          sourceIds: [],
          encyclopediaSourceRefs: [],
          disputeIds: [],
          previousChapterId: null,
          nextChapterId: null,
        }) as unknown as SeerahChapterDocument,
      loadCharacter: async (id: string) =>
        ({
          id,
          name: 'أبو بكر الصديق',
          epithet: 'الصديق',
          category: 'الصحابة',
          introduction: 'مقدمة الشخصية',
          backgroundAndContext: 'سياق',
          relationshipWithProphet: 'صحبة',
          narrativeStoryParagraphs: ['فقرة قصصية أولى'],
          documentedVirtues: [],
          moments: [],
          linkedChapterIds: [],
          encyclopediaStats: { pagesCount: 5, volumes: [1] },
        }) as unknown as SeerahCharacterDocument,
      downloadSegment: async () => {
        downloadedSegmentCalls++;
        return true;
      },
      deleteCachedSegments: async () => {
        deletedSegmentBatches++;
      },
    });

    // When autoCacheOnPlay is false, auto_play enqueue must be ignored
    const skippedAuto = testManager.enqueueDirectItem({
      kind: 'chapter',
      targetId: 'ch-1',
      titleAr: 'الفصل الأول',
      source: 'auto_play',
    });
    assert(skippedAuto === null, 'Auto-play download is skipped when auto-cache toggle is disabled');

    // Re-enable auto-cache and verify auto_play enqueues
    setSeerahAutoCacheOnPlay(true);
    const acceptedAuto = testManager.enqueueDirectItem({
      kind: 'chapter',
      targetId: 'ch-1',
      titleAr: 'الفصل الأول',
      source: 'auto_play',
    });
    assert(acceptedAuto !== null, 'Auto-play download enqueues item when auto-cache toggle is enabled');

    // Multi-select batch enqueue for chapters + characters
    testManager.enqueueChapters(['ch-1', 'ch-2'], mockManifest, 'manual');
    testManager.enqueueCharacters(['char-1'], mockManifest, 'manual');

    await new Promise((r) => setTimeout(r, 40));
    const dlSnap = testManager.getSnapshot();
    assert(
      dlSnap.completedCount === 3 && downloadedSegmentCalls >= 3,
      `SeerahDownloadManager completes batch chapters + character downloads (completed=${dlSnap.completedCount})`
    );

    await testManager.cancelOrRemoveItem('character:char-1');
    assert(
      testManager.getSnapshot().completedCount === 2 && deletedSegmentBatches === 1,
      'cancelOrRemoveItem removes item and cleans up cached segments'
    );

    // 6. Ruqyah Favorites + Cloud Sync V4 CRDT & HLC Tombstone Anti-Resurrection
    assert(readRuqyahFavorites().length === 0, 'Ruqyah favorites starts empty');
    const favAdded = toggleRuqyahFavorite('ruqyah-fatiha');
    toggleRuqyahFavorite('ruqyah-kursi');
    assert(
      favAdded.added === true && readRuqyahFavorites().length === 2,
      'toggleRuqyahFavorite adds Ruqyah items to favorites'
    );

    const snapWithRuqyahFavs = captureAuxiliaryDomainSnapshot((k) => StorageService.getRawItem(k));
    assert(
      isValidAuxiliaryDomainSnapshot(snapWithRuqyahFavs) &&
        snapWithRuqyahFavs.ruqyahFavorites?.includes('ruqyah-fatiha') === true,
      'Auxiliary snapshot captures and validates ruqyahFavorites'
    );

    // Unfavorite 'ruqyah-fatiha' -> HLC tombstone must block resurrection from stale remote snapshot
    const favRemoved = toggleRuqyahFavorite('ruqyah-fatiha');
    assert(
      favRemoved.added === false && !readRuqyahFavorites().includes('ruqyah-fatiha'),
      'toggleRuqyahFavorite removes unfavorited item'
    );
    const snapAfterUnfav = captureAuxiliaryDomainSnapshot((k) => StorageService.getRawItem(k));
    const mergedRuqyahFavs = mergeAuxiliaryDomainSnapshots(snapAfterUnfav, snapWithRuqyahFavs);
    const reverseMergedRuqyahFavs = mergeAuxiliaryDomainSnapshots(snapWithRuqyahFavs, snapAfterUnfav);
    assert(
      !mergedRuqyahFavs.ruqyahFavorites?.includes('ruqyah-fatiha') &&
        mergedRuqyahFavs.ruqyahFavorites?.includes('ruqyah-kursi') === true &&
        !reverseMergedRuqyahFavs.ruqyahFavorites?.includes('ruqyah-fatiha'),
      'Commutative Cloud Sync V4 merge honors HLC tombstone for unfavorited Ruqyah item while keeping remaining favorites'
    );
    assert(
      applyMergedAuxiliaryDomainSnapshot(mergedRuqyahFavs, (k, v) => StorageService.setRawItem(k, v)) &&
        readRuqyahFavorites().length === 1 &&
        readRuqyahFavorites()[0] === 'ruqyah-kursi',
      'applyMergedAuxiliaryDomainSnapshot persists merged Ruqyah favorites cleanly'
    );
  } finally {
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  }

  return { passed, failed };
}
