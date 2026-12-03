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
  captureAuxiliaryDomainSnapshot,
  isValidAuxiliaryDomainSnapshot,
  mergeAuxiliaryDomainSnapshots,
} from '../services/auxiliaryDomainsSchema';
import { PlanningEngine, type PlanGenerationInput } from '../services/planningEngine';
import { summarizeScheduleMilestones } from '../services/planConsolidationEngine';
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
  } finally {
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  }

  return { passed, failed };
}
