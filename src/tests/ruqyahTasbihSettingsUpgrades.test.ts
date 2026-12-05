import {
  adjustRuqyahProgressCounter,
  createEmptyRuqyahProgressSnapshot,
  getRuqyahScopedCounterKey,
  isValidRuqyahProgressSnapshotV2,
  mergeRuqyahProgressSnapshots,
  resetRuqyahProgressCounter
} from '../services/ruqyahProgressSchema';
import {
  addCustomTasbihPhrase,
  incrementAdhkarItemCount,
  isRuqyahAdhkarFavoriteId,
  isValidAdhkarFavoriteId,
  readAdhkarProgressStore,
  removeCustomTasbihPhrase,
  resolveFavoriteAdhkarItem,
  toRuqyahAdhkarFavoriteId,
  toggleRuqyahInAdhkarFavorites
} from '../services/adhkarProgressService';
import {
  applyMergedAuxiliaryDomainSnapshot,
  captureAuxiliaryDomainSnapshot,
  isValidAuxiliaryDomainSnapshot,
  mergeAuxiliaryDomainSnapshots
} from '../services/auxiliaryDomainsSchema';
import { StorageService } from '../services/storageService';
import { RUQYAH_ITEMS } from '../data/ruqyahData';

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
    }
  };
}

export async function runRuqyahTasbihSettingsUpgradesTests(): Promise<{
  passed: number;
  failed: number;
}> {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, message: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  ❌ FAIL: ${message}`);
    }
  };

  const originalLocalStorage = globalThis.localStorage;
  const originalScope = StorageService.getStorageScope();

  try {
    // 1. Per-section Ruqyah counter key isolation & schema compatibility
    const briefFatihaKey = getRuqyahScopedCounterKey('brief', 'q-fatiha');
    const mediumFatihaKey = getRuqyahScopedCounterKey('medium', 'q-fatiha');
    const fullFatihaKey = getRuqyahScopedCounterKey('full', 'q-fatiha');
    const eyeEnvyFatihaKey = getRuqyahScopedCounterKey('eye_envy', 'q-fatiha');
    const favFatihaKey = getRuqyahScopedCounterKey('favorites', 'q-fatiha');

    assert(briefFatihaKey !== mediumFatihaKey, 'Ruqyah brief & medium counter keys must be distinct');
    assert(mediumFatihaKey !== fullFatihaKey, 'Ruqyah medium & full counter keys must be distinct');
    assert(briefFatihaKey !== eyeEnvyFatihaKey, 'Ruqyah brief & eye_envy counter keys must be distinct');
    assert(briefFatihaKey !== favFatihaKey, 'Ruqyah brief & favorites counter keys must be distinct');
    assert(/^[a-z0-9][a-z0-9-]{0,99}$/.test(eyeEnvyFatihaKey), 'Underscores in category scope must normalize to Firestore-safe hyphen pattern');

    const snapshotA = adjustRuqyahProgressCounter(
      createEmptyRuqyahProgressSnapshot(1000),
      briefFatihaKey,
      'dev-a',
      2,
      1000
    );
    const snapshotB = adjustRuqyahProgressCounter(
      createEmptyRuqyahProgressSnapshot(2000),
      mediumFatihaKey,
      'dev-b',
      1,
      2000
    );

    assert(
      isValidRuqyahProgressSnapshotV2(snapshotA),
      'Scoped Ruqyah snapshot A must pass RuqyahProgressSnapshotV2 validation'
    );
    assert(
      isValidRuqyahProgressSnapshotV2(snapshotB),
      'Scoped Ruqyah snapshot B must pass RuqyahProgressSnapshotV2 validation'
    );

    const mergedRuqyah = mergeRuqyahProgressSnapshots(snapshotA, snapshotB);
    assert(
      mergedRuqyah.counts[briefFatihaKey] === 2 && mergedRuqyah.counts[mediumFatihaKey] === 1,
      'CRDT merge must preserve independent counts per Ruqyah section without cross-contamination'
    );
    assert(
      (mergedRuqyah.counts[fullFatihaKey] ?? 0) === 0,
      'Untouched Ruqyah section must remain at 0 after counting same item in other sections'
    );
    const afterBriefReset = resetRuqyahProgressCounter(mergedRuqyah, briefFatihaKey, 'dev-a', 3000);
    assert(
      (afterBriefReset.counts[briefFatihaKey] ?? 0) === 0 && afterBriefReset.counts[mediumFatihaKey] === 1,
      'Resetting brief section counter must leave medium section counter intact'
    );

    // 2. Ruqyah -> Adhkar Favorites bridge + Cloud Sync V4 CRDT preservation
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryLocalStorage(),
      configurable: true,
      writable: true
    });
    StorageService.setStorageScope('user:test-ruqyah-tasbih');

    const sampleQuranRuqyah = RUQYAH_ITEMS.find(item => item.type === 'quran');
    const sampleDuaRuqyah = RUQYAH_ITEMS.find(item => item.type === 'dua');
    assert(Boolean(sampleQuranRuqyah && sampleDuaRuqyah), 'Ruqyah corpus must include both Quran and Dua items');

    if (sampleQuranRuqyah && sampleDuaRuqyah) {
      const qFavId = toRuqyahAdhkarFavoriteId(sampleQuranRuqyah.id);
      const dFavId = toRuqyahAdhkarFavoriteId(sampleDuaRuqyah.id);

      assert(isRuqyahAdhkarFavoriteId(qFavId), 'Prefixed Ruqyah favorite ID must be detected');
      assert(isValidAdhkarFavoriteId(qFavId), 'Prefixed Quran Ruqyah favorite ID must be valid');
      assert(isValidAdhkarFavoriteId(dFavId), 'Prefixed Dua Ruqyah favorite ID must be valid');
      assert(!isValidAdhkarFavoriteId('ruqyah:non-existent-xyz'), 'Invalid Ruqyah ID must be rejected');

      const toggleQuranRes = toggleRuqyahInAdhkarFavorites(sampleQuranRuqyah.id);
      assert(toggleQuranRes.added === true, 'Toggling Ruqyah Quran item must add it to Adhkar Favorites');
      toggleRuqyahInAdhkarFavorites(sampleDuaRuqyah.id);

      const storeAfterFavs = readAdhkarProgressStore();
      assert(
        storeAfterFavs.favoriteIds.includes(qFavId) && storeAfterFavs.favoriteIds.includes(dFavId),
        'AdhkarProgressStore.favoriteIds must persist both Ruqyah Quran and Dua favorites'
      );

      const resolvedQuran = resolveFavoriteAdhkarItem(qFavId);
      const resolvedDua = resolveFavoriteAdhkarItem(dFavId);
      assert(
        resolvedQuran !== null &&
          resolvedQuran.kind === 'quran' &&
          resolvedQuran.surahNumber === sampleQuranRuqyah.surahNumber,
        'Resolved favorited Ruqyah Quran item must keep canonical Quran coordinates'
      );
      assert(
        resolvedDua !== null &&
          resolvedDua.kind === 'hadith' &&
          resolvedDua.text === sampleDuaRuqyah.text,
        'Resolved favorited Ruqyah Dua item must preserve authentic text'
      );

      const afterCount = incrementAdhkarItemCount(dFavId, '2026-12-05');
      assert(
        afterCount.currentCount === 1 &&
          afterCount.store.countsByDate['2026-12-05']?.[dFavId] === 1,
        'Incrementing a favorited Ruqyah item inside Adhkar Favorites must record count cleanly'
      );

      // 3. Multi-source Custom Tasbih phrases (Quran > 240 chars, Adhkar Favorite, Manual)
      const longQuranVerse =
        'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ لَّهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ وَلَا يَئُودُهُ حِفْظُهُمَا وَهُوَ الْعَلِيُّ الْعَظِيمُ';
      assert(longQuranVerse.length > 240 && longQuranVerse.length < 600, 'Test Quran ayah must exceed legacy 240-char cap');

      const addQuranRes = addCustomTasbihPhrase({
        phrase: longQuranVerse,
        defaultTarget: 3,
        virtue: 'أعظم آية في كتاب الله',
        sourceKind: 'quran',
        sourceLabel: 'سورة البقرة · الآية 255'
      });
      assert(addQuranRes.ok === true, 'Adding a 300+ char Quranic ayah to Tasbih must succeed');

      const addFavRes = addCustomTasbihPhrase({
        phrase: sampleDuaRuqyah.text,
        defaultTarget: 7,
        virtue: sampleDuaRuqyah.explanation,
        sourceKind: 'adhkar_favorite',
        sourceLabel: sampleDuaRuqyah.title
      });
      assert(addFavRes.ok === true, 'Adding an Adhkar/Ruqyah favorite to Tasbih must succeed');

      const addManualRes = addCustomTasbihPhrase({
        phrase: 'اللهم إنك عفو تحب العفو فاعف عني',
        defaultTarget: 33,
        virtue: 'ورد يومي',
        sourceKind: 'manual',
        sourceLabel: 'إدخال يدوي'
      });
      assert(addManualRes.ok === true, 'Adding a manual Tasbih phrase must succeed');

      const persisted = readAdhkarProgressStore();
      const quranCustom = persisted.customTasbihPhrases.find(p => p.sourceKind === 'quran');
      const favCustom = persisted.customTasbihPhrases.find(p => p.sourceKind === 'adhkar_favorite');
      const manualCustom = persisted.customTasbihPhrases.find(p => p.sourceKind === 'manual');

      assert(
        Boolean(quranCustom && quranCustom.phrase === longQuranVerse && quranCustom.sourceLabel === 'سورة البقرة · الآية 255'),
        'Persisted Quran Tasbih item must retain full >240 char text and sourceLabel'
      );
      assert(
        Boolean(favCustom && favCustom.sourceLabel === sampleDuaRuqyah.title),
        'Persisted favorite Tasbih item must retain sourceKind and sourceLabel'
      );
      assert(Boolean(manualCustom), 'Persisted manual Tasbih item must exist');

      // 4. Auxiliary Domain V4 Cloud Sync CRDT round-trip (preserves Ruqyah favorites, 600-char Quran Tasbih, source metadata, and deletions)
      const snapDeviceA = captureAuxiliaryDomainSnapshot(k => StorageService.getRawItem(k));
      assert(isValidAuxiliaryDomainSnapshot(snapDeviceA), 'Captured auxiliary snapshot must be valid');

      // Simulate Device B with fresh storage merging Device A's snapshot
      Object.defineProperty(globalThis, 'localStorage', {
        value: createMemoryLocalStorage(),
        configurable: true,
        writable: true
      });
      StorageService.setStorageScope('user:test-ruqyah-tasbih');
      const snapDeviceBEmpty = captureAuxiliaryDomainSnapshot(k => StorageService.getRawItem(k));
      const mergedAB = mergeAuxiliaryDomainSnapshots(snapDeviceBEmpty, snapDeviceA);
      applyMergedAuxiliaryDomainSnapshot(mergedAB, (k, v) => StorageService.setRawItem(k, v));

      const syncedStore = readAdhkarProgressStore();
      assert(
        syncedStore.favoriteIds.includes(qFavId) && syncedStore.favoriteIds.includes(dFavId),
        'V4 CRDT merge must replicate Ruqyah items stored in Adhkar Favorites to Device B'
      );
      const syncedQuranCustom = syncedStore.customTasbihPhrases.find(p => p.sourceKind === 'quran');
      assert(
        Boolean(
          syncedQuranCustom &&
            syncedQuranCustom.phrase === longQuranVerse &&
            syncedQuranCustom.sourceLabel === 'سورة البقرة · الآية 255'
        ),
        'V4 CRDT merge must preserve full 600-char Quran Tasbih phrase and source metadata'
      );

      // Test HLC tombstone deletion propagation for removed custom Tasbih item
      if (manualCustom) {
        removeCustomTasbihPhrase(manualCustom.id);
        const snapDeviceBAfterDelete = captureAuxiliaryDomainSnapshot(k => StorageService.getRawItem(k));
        const mergedAfterDelete = mergeAuxiliaryDomainSnapshots(snapDeviceA, snapDeviceBAfterDelete);
        applyMergedAuxiliaryDomainSnapshot(mergedAfterDelete, (k, v) => StorageService.setRawItem(k, v));
        const storeAfterDeleteMerge = readAdhkarProgressStore();
        assert(
          !storeAfterDeleteMerge.customTasbihPhrases.some(p => p.id === manualCustom.id),
          'V4 HLC tombstone must prevent resurrection of deleted custom Tasbih item'
        );
      }
    }
  } finally {
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true
    });
    StorageService.setStorageScope(originalScope);
  }

  return { passed, failed };
}
