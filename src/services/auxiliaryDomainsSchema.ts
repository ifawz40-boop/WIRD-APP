import {
  DEFAULT_MUSHAF_RIBBONS,
  MAX_CUSTOM_MUSHAF_RIBBONS,
  isDefaultMushafRibbonId,
  normalizeMushafRibbonsList,
  type MushafRibbonBookmark,
} from './mushafRibbonBookmarksService';
import {
  SYNC_TOMBSTONES_STORAGE_KEY,
  isItemDeletedInLedger,
  mergeSyncTombstoneLedgers,
  normalizeSyncTombstoneLedger,
  type SyncTombstoneLedgerV1,
} from './syncTombstoneRegistry';

export const AUXILIARY_SYNC_DOCUMENT_ID = 'auxiliaryDomainsV1';

export const SYNCED_AUXILIARY_KEYS = {
  READING_KHATMAS_V2: 'wird.reading.khatmas.v2',
  PAGE_BOOKMARKS: 'wird.quran.pageBookmarks.v1',
  RIBBONS: 'wird.quran.ribbons.v1',
  LAST_PAGE: 'wird.quran.lastPage.v1',
  LAST_READING_POS: 'wird.quran.lastReadingPosition.v1',
  ADHKAR_PROGRESS: 'wird.adhkar.progress.v1',
  RUQYAH_FAVORITES: 'wird.ruqyah.favorites.v1',
  SEERAH_V2: 'wird.seerah.v2',
  VIDEO_SERIES: 'wird.video.series.v1',
  TOMBSTONES: SYNC_TOMBSTONES_STORAGE_KEY,
} as const;

export interface AuxiliaryDomainSnapshotV1 {
  schemaVersion: 1;
  updatedAtMs: number;
  pageBookmarks: number[];
  ribbons: MushafRibbonBookmark[];
  lastPage: { page: number; updatedAtMs: number } | null;
  lastReadingPositionRaw: string | null;
  readingKhatmasRaw: string | null;
  adhkarProgressRaw: string | null;
  ruqyahFavorites?: string[];
  seerahV2Raw: string | null;
  videoSeriesRaw: string | null;
  tombstoneLedger?: SyncTombstoneLedgerV1;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isValidPage(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 604;
}

function sanitizePageBookmarks(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter(isValidPage);
  return [...new Set(valid)].sort((a, b) => a - b);
}

function sanitizeRibbons(raw: unknown): MushafRibbonBookmark[] {
  return normalizeMushafRibbonsList(raw);
}

function sanitizeRuqyahFavorites(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0 && trimmed.length <= 80) {
        unique.add(trimmed);
      }
    }
    if (unique.size >= 200) break;
  }
  return Array.from(unique);
}

function safeJsonParse(raw: string | null): unknown {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function parseIsoMs(iso: unknown): number {
  if (typeof iso !== 'string' || !iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function isValidAuxiliaryDomainSnapshot(value: unknown): value is AuxiliaryDomainSnapshotV1 {
  if (!isPlainRecord(value)) return false;
  if (value.schemaVersion !== 1) return false;
  if (typeof value.updatedAtMs !== 'number' || !Number.isFinite(value.updatedAtMs) || value.updatedAtMs < 0) {
    return false;
  }
  if (!Array.isArray(value.pageBookmarks) || value.pageBookmarks.length > 604 || !value.pageBookmarks.every(isValidPage)) {
    return false;
  }
  if (!Array.isArray(value.ribbons) || value.ribbons.length > DEFAULT_MUSHAF_RIBBONS.length + MAX_CUSTOM_MUSHAF_RIBBONS) {
    return false;
  }
  if (value.lastPage !== null) {
    if (!isPlainRecord(value.lastPage) || !isValidPage(value.lastPage.page) || typeof value.lastPage.updatedAtMs !== 'number') {
      return false;
    }
  }
  const nullableBoundedString = (field: unknown, maxLen: number) =>
    field === null || (typeof field === 'string' && field.length <= maxLen);

  const validRuqyahFavorites =
    value.ruqyahFavorites === undefined ||
    (Array.isArray(value.ruqyahFavorites) &&
      value.ruqyahFavorites.length <= 200 &&
      value.ruqyahFavorites.every(
        (id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 80
      ));

  return (
    validRuqyahFavorites &&
    nullableBoundedString(value.lastReadingPositionRaw, 8_000) &&
    nullableBoundedString(value.readingKhatmasRaw, 120_000) &&
    nullableBoundedString(value.adhkarProgressRaw, 120_000) &&
    nullableBoundedString(value.seerahV2Raw, 48_000) &&
    nullableBoundedString(value.videoSeriesRaw, 120_000)
  );
}

function pruneAdhkarRawForSync(raw: string | null): string | null {
  if (!raw) return null;
  const parsed = safeJsonParse(raw);
  if (!isPlainRecord(parsed)) return null;
  if (raw.length <= 90_000) return raw;

  const daysSource = isPlainRecord(parsed.days) ? parsed.days : null;
  const legacySource = isPlainRecord(parsed.countsByDate) ? parsed.countsByDate : null;
  const sortedDays = daysSource
    ? Object.keys(daysSource).sort((a, b) => {
        const aMs = isPlainRecord(daysSource[a]) && typeof daysSource[a].updatedAtMs === 'number'
          ? Number(daysSource[a].updatedAtMs)
          : 0;
        const bMs = isPlainRecord(daysSource[b]) && typeof daysSource[b].updatedAtMs === 'number'
          ? Number(daysSource[b].updatedAtMs)
          : 0;
        return bMs - aMs || b.localeCompare(a);
      })
    : [];
  const sortedLegacyDates = legacySource
    ? Object.keys(legacySource).sort((a, b) => b.localeCompare(a))
    : [];

  for (const dayCap of [90, 45, 21, 7, 3, 1, 0]) {
    const nextRecord: Record<string, unknown> = { ...parsed };
    if (daysSource) {
      const prunedDays: Record<string, unknown> = {};
      for (const key of sortedDays.slice(0, dayCap)) {
        prunedDays[key] = daysSource[key];
      }
      nextRecord.days = prunedDays;
    }
    if (legacySource) {
      const prunedLegacy: Record<string, unknown> = {};
      for (const key of sortedLegacyDates.slice(0, dayCap)) {
        prunedLegacy[key] = legacySource[key];
      }
      nextRecord.countsByDate = prunedLegacy;
    }
    if (dayCap === 0 && Array.isArray(nextRecord.customTasbihPhrases)) {
      nextRecord.customTasbihPhrases = nextRecord.customTasbihPhrases.slice(0, 50);
    }
    const serialized = JSON.stringify(nextRecord);
    if (serialized.length <= 110_000) {
      return serialized;
    }
  }
  return null;
}

function pruneReadingKhatmasRawForSync(raw: string | null): string | null {
  if (!raw) return null;
  const parsed = safeJsonParse(raw);
  if (!isPlainRecord(parsed)) return null;
  if (raw.length <= 90_000) return raw;
  const khatmas = Array.isArray(parsed.khatmas)
    ? parsed.khatmas.slice(0, 30).map((k) => {
        if (!isPlainRecord(k)) return k;
        const dailyLogs = Array.isArray(k.dailyLogs) ? k.dailyLogs.slice(-45) : [];
        const completedCycles = Array.isArray(k.completedCycles) ? k.completedCycles.slice(-20) : [];
        return { ...k, dailyLogs, completedCycles };
      })
    : [];
  const completedCycles = Array.isArray(parsed.completedCycles) ? parsed.completedCycles.slice(-30) : [];
  const compact = JSON.stringify({ ...parsed, khatmas, completedCycles });
  return compact.length <= 120_000 ? compact : null;
}

function pruneVideoSeriesRawForSync(raw: string | null): string | null {
  if (!raw) return null;
  const parsed = safeJsonParse(raw);
  if (!isPlainRecord(parsed)) return null;
  if (raw.length <= 90_000) return raw;
  const customSeries = Array.isArray(parsed.customSeries)
    ? parsed.customSeries.slice(0, 20).map((s) => {
        if (!isPlainRecord(s)) return s;
        const videos = Array.isArray(s.videos)
          ? s.videos.slice(0, 120).map((v) =>
              isPlainRecord(v) ? { ...v, description: undefined } : v
            )
          : [];
        return { ...s, description: undefined, videos };
      })
    : [];
  const step1 = JSON.stringify({ ...parsed, customSeries });
  if (step1.length <= 115_000) return step1;

  // Trim per-lesson notes cleanly without ever cutting JSON mid-string
  const lessonsBySeries = isPlainRecord(parsed.lessonsBySeries) ? parsed.lessonsBySeries : {};
  for (const noteCap of [160, 40, 0]) {
    const trimmedBySeries: Record<string, unknown> = {};
    for (const [seriesId, seriesLessons] of Object.entries(lessonsBySeries)) {
      if (!isPlainRecord(seriesLessons)) continue;
      const trimmedLessons: Record<string, unknown> = {};
      for (const [videoId, item] of Object.entries(seriesLessons)) {
        if (!isPlainRecord(item)) continue;
        const rawNote = typeof item.notes === 'string' ? item.notes : '';
        trimmedLessons[videoId] = {
          ...item,
          notes: noteCap > 0 && rawNote ? rawNote.slice(0, noteCap) : undefined,
        };
      }
      trimmedBySeries[seriesId] = trimmedLessons;
    }
    const candidate = JSON.stringify({
      ...parsed,
      customSeries: noteCap === 0 ? customSeries.slice(0, 8) : customSeries,
      lessonsBySeries: trimmedBySeries,
    });
    if (candidate.length <= 118_000) {
      return candidate;
    }
  }
  return null;
}

function pruneValidJsonBounded(raw: string | null, maxChars: number): string | null {
  if (!raw) return null;
  if (raw.length <= maxChars && safeJsonParse(raw) !== null) return raw;
  return null;
}

export function captureAuxiliaryDomainSnapshot(
  getRawItem: (key: string) => string | null,
  nowMs: number = Date.now()
): AuxiliaryDomainSnapshotV1 {
  const bookmarksParsed = safeJsonParse(getRawItem(SYNCED_AUXILIARY_KEYS.PAGE_BOOKMARKS));
  const ribbonsParsed = safeJsonParse(getRawItem(SYNCED_AUXILIARY_KEYS.RIBBONS));
  const ruqyahFavoritesParsed = safeJsonParse(getRawItem(SYNCED_AUXILIARY_KEYS.RUQYAH_FAVORITES));
  const lastPageRaw = getRawItem(SYNCED_AUXILIARY_KEYS.LAST_PAGE);
  const lastPageNum = lastPageRaw ? Number(lastPageRaw) : NaN;
  const tombstonesParsed = safeJsonParse(getRawItem(SYNCED_AUXILIARY_KEYS.TOMBSTONES));

  return {
    schemaVersion: 1,
    updatedAtMs: Math.max(0, Math.trunc(nowMs)),
    pageBookmarks: sanitizePageBookmarks(bookmarksParsed),
    ribbons: sanitizeRibbons(ribbonsParsed),
    lastPage: isValidPage(lastPageNum) ? { page: lastPageNum, updatedAtMs: Math.max(0, Math.trunc(nowMs)) } : null,
    lastReadingPositionRaw: pruneValidJsonBounded(getRawItem(SYNCED_AUXILIARY_KEYS.LAST_READING_POS), 8_000),
    readingKhatmasRaw: pruneReadingKhatmasRawForSync(getRawItem(SYNCED_AUXILIARY_KEYS.READING_KHATMAS_V2)),
    adhkarProgressRaw: pruneAdhkarRawForSync(getRawItem(SYNCED_AUXILIARY_KEYS.ADHKAR_PROGRESS)),
    ruqyahFavorites: sanitizeRuqyahFavorites(ruqyahFavoritesParsed),
    seerahV2Raw: pruneValidJsonBounded(getRawItem(SYNCED_AUXILIARY_KEYS.SEERAH_V2), 48_000),
    videoSeriesRaw: pruneVideoSeriesRawForSync(getRawItem(SYNCED_AUXILIARY_KEYS.VIDEO_SERIES)),
    tombstoneLedger: normalizeSyncTombstoneLedger(tombstonesParsed),
  };
}

function mergeReadingKhatmasJson(
  localRaw: string | null,
  remoteRaw: string | null,
  ledger: SyncTombstoneLedgerV1
): string | null {
  if (!localRaw && !remoteRaw) return null;
  const localObj = safeJsonParse(localRaw) ?? { schemaVersion: 2, activeKhatmaId: null, khatmas: [], completedCycles: [] };
  const remoteObj = safeJsonParse(remoteRaw) ?? { schemaVersion: 2, activeKhatmaId: null, khatmas: [], completedCycles: [] };
  if (!isPlainRecord(localObj) && !isPlainRecord(remoteObj)) return null;
  const safeLocal = isPlainRecord(localObj) ? localObj : {};
  const safeRemote = isPlainRecord(remoteObj) ? remoteObj : {};

  const localKhatmas = Array.isArray(safeLocal.khatmas) ? safeLocal.khatmas.filter(isPlainRecord) : [];
  const remoteKhatmas = Array.isArray(safeRemote.khatmas) ? safeRemote.khatmas.filter(isPlainRecord) : [];
  const byId = new Map<string, Record<string, unknown>>();

  const isKhatmaDeleted = (item: Record<string, unknown>): boolean => {
    if (typeof item.id !== 'string') return true;
    const startedMs = parseIsoMs(item.startedAt);
    return isItemDeletedInLedger(ledger, 'readingKhatmas', item.id, startedMs);
  };

  const filterPagesWithTombstones = (khatmaId: string, pages: number[]): number[] =>
    pages.filter((page) => !isItemDeletedInLedger(ledger, 'khatmaPages', `${khatmaId}:${page}`));

  for (const item of localKhatmas) {
    if (typeof item.id === 'string' && !isKhatmaDeleted(item)) {
      const filteredPages = filterPagesWithTombstones(
        item.id,
        sanitizePageBookmarks(Array.isArray(item.completedPages) ? item.completedPages : [])
      );
      const filteredLogs = Array.isArray(item.dailyLogs)
        ? item.dailyLogs
            .filter(isPlainRecord)
            .map((entry) => ({
              date: String(entry.date || ''),
              pages: filterPagesWithTombstones(item.id as string, sanitizePageBookmarks(entry.pages)),
            }))
            .filter((entry) => entry.date && entry.pages.length > 0)
        : [];
      byId.set(item.id, { ...item, completedPages: filteredPages, dailyLogs: filteredLogs });
    }
  }

  for (const rItem of remoteKhatmas) {
    if (typeof rItem.id !== 'string' || isKhatmaDeleted(rItem)) continue;
    const rFilteredPages = filterPagesWithTombstones(
      rItem.id,
      sanitizePageBookmarks(Array.isArray(rItem.completedPages) ? rItem.completedPages : [])
    );
    const lItem = byId.get(rItem.id);
    if (!lItem) {
      const rFilteredLogs = Array.isArray(rItem.dailyLogs)
        ? rItem.dailyLogs
            .filter(isPlainRecord)
            .map((entry) => ({
              date: String(entry.date || ''),
              pages: filterPagesWithTombstones(rItem.id as string, sanitizePageBookmarks(entry.pages)),
            }))
            .filter((entry) => entry.date && entry.pages.length > 0)
        : [];
      byId.set(rItem.id, { ...rItem, completedPages: rFilteredPages, dailyLogs: rFilteredLogs });
      continue;
    }
    const mergedPages = filterPagesWithTombstones(
      rItem.id,
      sanitizePageBookmarks([
        ...(Array.isArray(lItem.completedPages) ? lItem.completedPages : []),
        ...rFilteredPages,
      ])
    );
    const logMap = new Map<string, number[]>();
    for (const srcLogs of [lItem.dailyLogs, rItem.dailyLogs]) {
      if (!Array.isArray(srcLogs)) continue;
      for (const entry of srcLogs) {
        if (isPlainRecord(entry) && typeof entry.date === 'string' && Array.isArray(entry.pages)) {
          const prev = logMap.get(entry.date) || [];
          const cleanPages = filterPagesWithTombstones(
            rItem.id,
            sanitizePageBookmarks([...prev, ...entry.pages])
          );
          if (cleanPages.length > 0) {
            logMap.set(entry.date, cleanPages);
          }
        }
      }
    }
    const cycleMap = new Map<string, Record<string, unknown>>();
    for (const srcCycles of [lItem.completedCycles, rItem.completedCycles]) {
      if (!Array.isArray(srcCycles)) continue;
      for (const c of srcCycles) {
        if (isPlainRecord(c) && typeof c.id === 'string') cycleMap.set(c.id, c);
      }
    }
    const remoteNewer = parseIsoMs(rItem.lastReadAt) >= parseIsoMs(lItem.lastReadAt);
    const primary = remoteNewer ? rItem : lItem;
    const secondary = remoteNewer ? lItem : rItem;
    byId.set(rItem.id, {
      ...secondary,
      ...primary,
      completedPages: mergedPages,
      completedCycles: [...cycleMap.values()],
      dailyLogs: [...logMap.entries()]
        .map(([date, pages]) => ({ date, pages }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    });
  }

  const cycleUnion = new Map<string, Record<string, unknown>>();
  for (const srcCycles of [safeLocal.completedCycles, safeRemote.completedCycles]) {
    if (!Array.isArray(srcCycles)) continue;
    for (const c of srcCycles) {
      if (isPlainRecord(c) && typeof c.id === 'string' && !isItemDeletedInLedger(ledger, 'readingKhatmas', c.id)) {
        cycleUnion.set(c.id, c);
      }
    }
  }

  const mergedKhatmas = [...byId.values()];
  const activeKhatmaId =
    (typeof safeRemote.activeKhatmaId === 'string' && byId.has(safeRemote.activeKhatmaId)
      ? safeRemote.activeKhatmaId
      : null) ??
    (typeof safeLocal.activeKhatmaId === 'string' && byId.has(safeLocal.activeKhatmaId)
      ? safeLocal.activeKhatmaId
      : null) ??
    (mergedKhatmas[0]?.id as string | undefined) ??
    null;

  return JSON.stringify({
    schemaVersion: 2,
    activeKhatmaId,
    khatmas: mergedKhatmas,
    completedCycles: [...cycleUnion.values()],
  });
}

function mergeAdhkarJson(
  localRaw: string | null,
  remoteRaw: string | null,
  ledger: SyncTombstoneLedgerV1
): string | null {
  if (!localRaw && !remoteRaw) return null;
  const localObj = safeJsonParse(localRaw) ?? {};
  const remoteObj = safeJsonParse(remoteRaw) ?? {};
  if (!isPlainRecord(localObj) && !isPlainRecord(remoteObj)) return null;
  const safeLocal = isPlainRecord(localObj) ? localObj : {};
  const safeRemote = isPlainRecord(remoteObj) ? remoteObj : {};

  const favoriteIds = [
    ...new Set([
      ...(Array.isArray(safeLocal.favoriteIds) ? safeLocal.favoriteIds.filter((x): x is string => typeof x === 'string') : []),
      ...(Array.isArray(safeRemote.favoriteIds) ? safeRemote.favoriteIds.filter((x): x is string => typeof x === 'string') : []),
    ]),
  ].filter((id) => !isItemDeletedInLedger(ledger, 'adhkarFavorites', id));

  const allDates = new Set<string>([
    ...(isPlainRecord(safeLocal.countsByDate) ? Object.keys(safeLocal.countsByDate) : []),
    ...(isPlainRecord(safeRemote.countsByDate) ? Object.keys(safeRemote.countsByDate) : []),
  ]);
  const countsByDate: Record<string, Record<string, number>> = {};
  for (const dateKey of [...allDates].sort((a, b) => b.localeCompare(a)).slice(0, 90)) {
    const lDay = isPlainRecord(safeLocal.countsByDate) && isPlainRecord(safeLocal.countsByDate[dateKey])
      ? (safeLocal.countsByDate[dateKey] as Record<string, unknown>)
      : {};
    const rDay = isPlainRecord(safeRemote.countsByDate) && isPlainRecord(safeRemote.countsByDate[dateKey])
      ? (safeRemote.countsByDate[dateKey] as Record<string, unknown>)
      : {};
    const mergedDay: Record<string, number> = {};
    for (const itemId of new Set([...Object.keys(lDay), ...Object.keys(rDay)])) {
      if (isItemDeletedInLedger(ledger, 'adhkarCounts', `${dateKey}:${itemId}`)) {
        continue;
      }
      const lVal = typeof lDay[itemId] === 'number' && Number.isFinite(lDay[itemId]) ? Math.max(0, Math.trunc(lDay[itemId] as number)) : 0;
      const rVal = typeof rDay[itemId] === 'number' && Number.isFinite(rDay[itemId]) ? Math.max(0, Math.trunc(rDay[itemId] as number)) : 0;
      if (Math.max(lVal, rVal) > 0) mergedDay[itemId] = Math.max(lVal, rVal);
    }
    if (Object.keys(mergedDay).length > 0) countsByDate[dateKey] = mergedDay;
  }

  const VALID_SOURCE_KINDS = new Set(['manual', 'adhkar_favorite', 'quran']);
  const customPhraseMap = new Map<string, {
    id: string;
    phrase: string;
    virtue?: string;
    sourceKind?: 'manual' | 'adhkar_favorite' | 'quran';
    sourceLabel?: string;
    defaultTarget: number;
    createdAtMs: number;
    updatedAtMs: number;
  }>();
  const ingestCustomList = (rawList: unknown, preferOnTie: boolean) => {
    if (!Array.isArray(rawList)) return;
    for (const entry of rawList) {
      if (!isPlainRecord(entry)) continue;
      const id = typeof entry.id === 'string' ? entry.id.trim() : '';
      const phrase = typeof entry.phrase === 'string' ? entry.phrase.trim().replace(/\s+/g, ' ').slice(0, 600) : '';
      if (!/^custom-tasbih-[a-zA-Z0-9_-]{4,64}$/.test(id) || phrase.length < 2) continue;
      const createdAtMs =
        typeof entry.createdAtMs === 'number' && Number.isFinite(entry.createdAtMs) && entry.createdAtMs >= 0
          ? Math.trunc(entry.createdAtMs)
          : 0;
      const updatedAtMs =
        typeof entry.updatedAtMs === 'number' && Number.isFinite(entry.updatedAtMs) && entry.updatedAtMs >= 0
          ? Math.max(createdAtMs, Math.trunc(entry.updatedAtMs))
          : createdAtMs;
      if (isItemDeletedInLedger(ledger, 'customTasbih', id, updatedAtMs)) {
        continue;
      }
      const virtue =
        typeof entry.virtue === 'string' && entry.virtue.trim()
          ? entry.virtue.trim().replace(/\s+/g, ' ').slice(0, 240)
          : undefined;
      const sourceKind =
        typeof entry.sourceKind === 'string' && VALID_SOURCE_KINDS.has(entry.sourceKind)
          ? (entry.sourceKind as 'manual' | 'adhkar_favorite' | 'quran')
          : undefined;
      const sourceLabel =
        typeof entry.sourceLabel === 'string' && entry.sourceLabel.trim()
          ? entry.sourceLabel.trim().replace(/\s+/g, ' ').slice(0, 120)
          : undefined;
      const defaultTarget =
        typeof entry.defaultTarget === 'number' && Number.isSafeInteger(entry.defaultTarget) && entry.defaultTarget >= 0
          ? Math.min(10000, entry.defaultTarget)
          : 33;
      const existing = customPhraseMap.get(id);
      if (
        !existing ||
        updatedAtMs > existing.updatedAtMs ||
        (updatedAtMs === existing.updatedAtMs && preferOnTie)
      ) {
        customPhraseMap.set(id, {
          id,
          phrase,
          ...(virtue ? { virtue } : {}),
          ...(sourceKind ? { sourceKind } : {}),
          ...(sourceLabel ? { sourceLabel } : {}),
          defaultTarget,
          createdAtMs,
          updatedAtMs,
        });
      }
    }
  };
  ingestCustomList(safeLocal.customTasbihPhrases, false);
  ingestCustomList(safeRemote.customTasbihPhrases, true);
  const customTasbihPhrases = [...customPhraseMap.values()]
    .sort((a, b) => b.createdAtMs - a.createdAtMs || a.id.localeCompare(b.id))
    .slice(0, 50);

  const lTasbih = isPlainRecord(safeLocal.freeTasbih) ? safeLocal.freeTasbih : {};
  const rTasbih = isPlainRecord(safeRemote.freeTasbih) ? safeRemote.freeTasbih : {};
  const lLife = typeof lTasbih.totalLifetimeCount === 'number' ? lTasbih.totalLifetimeCount : 0;
  const rLife = typeof rTasbih.totalLifetimeCount === 'number' ? rTasbih.totalLifetimeCount : 0;
  const primaryTasbih = rLife >= lLife ? rTasbih : lTasbih;
  const candidatePresetId =
    typeof primaryTasbih.presetId === 'string' ? primaryTasbih.presetId : 'subhanallah_wabihamdihi';
  const resolvedPresetId =
    candidatePresetId.startsWith('custom-tasbih-') && !customPhraseMap.has(candidatePresetId)
      ? 'subhanallah_wabihamdihi'
      : candidatePresetId;

  return JSON.stringify({
    schemaVersion: 1,
    countsByDate,
    favoriteIds,
    freeTasbih: {
      presetId: resolvedPresetId,
      currentCount: Math.max(
        typeof lTasbih.currentCount === 'number' ? lTasbih.currentCount : 0,
        typeof rTasbih.currentCount === 'number' ? rTasbih.currentCount : 0
      ),
      targetCount: typeof primaryTasbih.targetCount === 'number' ? primaryTasbih.targetCount : 100,
      totalLifetimeCount: Math.max(lLife, rLife),
    },
    customTasbihPhrases,
    readingPrefs: isPlainRecord(safeLocal.readingPrefs)
      ? safeLocal.readingPrefs
      : isPlainRecord(safeRemote.readingPrefs)
        ? safeRemote.readingPrefs
        : { fontScale: 'md', showVirtueAndSource: true, autoAdvance: true },
  });
}

function mergeSeerahV2Json(
  localRaw: string | null,
  remoteRaw: string | null,
  ledger: SyncTombstoneLedgerV1
): string | null {
  if (!localRaw && !remoteRaw) return null;
  const localObj = safeJsonParse(localRaw) ?? {};
  const remoteObj = safeJsonParse(remoteRaw) ?? {};
  if (!isPlainRecord(localObj) && !isPlainRecord(remoteObj)) return null;
  const safeLocal = isPlainRecord(localObj) ? localObj : {};
  const safeRemote = isPlainRecord(remoteObj) ? remoteObj : {};

  const completedChapterIds = [
    ...new Set([
      ...(Array.isArray(safeLocal.completedChapterIds) ? safeLocal.completedChapterIds.filter((x): x is string => typeof x === 'string') : []),
      ...(Array.isArray(safeRemote.completedChapterIds) ? safeRemote.completedChapterIds.filter((x): x is string => typeof x === 'string') : []),
    ]),
  ]
    .filter((chapterId) => !isItemDeletedInLedger(ledger, 'seerahChapters', chapterId))
    .sort();

  const lPos = isPlainRecord(safeLocal.lastPosition) ? safeLocal.lastPosition : null;
  const rPos = isPlainRecord(safeRemote.lastPosition) ? safeRemote.lastPosition : null;
  const lastPosition =
    lPos && rPos
      ? parseIsoMs(rPos.updatedAt) >= parseIsoMs(lPos.updatedAt)
        ? rPos
        : lPos
      : rPos || lPos;

  return JSON.stringify({
    schemaVersion: 2,
    fontSize: typeof safeLocal.fontSize === 'string' ? safeLocal.fontSize : safeRemote.fontSize || 'md',
    completedChapterIds,
    lastPosition,
  });
}

function mergeVideoSeriesJson(
  localRaw: string | null,
  remoteRaw: string | null,
  ledger: SyncTombstoneLedgerV1
): string | null {
  if (!localRaw && !remoteRaw) return null;
  const localObj = safeJsonParse(localRaw) ?? {};
  const remoteObj = safeJsonParse(remoteRaw) ?? {};
  if (!isPlainRecord(localObj) && !isPlainRecord(remoteObj)) return null;
  const safeLocal = isPlainRecord(localObj) ? localObj : {};
  const safeRemote = isPlainRecord(remoteObj) ? remoteObj : {};

  const customMap = new Map<string, unknown>();
  for (const list of [safeLocal.customSeries, safeRemote.customSeries]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (
        isPlainRecord(item) &&
        typeof item.id === 'string' &&
        !isItemDeletedInLedger(ledger, 'customVideoSeries', item.id)
      ) {
        customMap.set(item.id, item);
      }
    }
  }

  const lProgMap = isPlainRecord(safeLocal.progressBySeries) ? safeLocal.progressBySeries : {};
  const rProgMap = isPlainRecord(safeRemote.progressBySeries) ? safeRemote.progressBySeries : {};
  const mergedProgress: Record<string, unknown> = {};

  for (const seriesId of new Set([...Object.keys(lProgMap), ...Object.keys(rProgMap)])) {
    if (seriesId.startsWith('custom:') && isItemDeletedInLedger(ledger, 'customVideoSeries', seriesId)) {
      continue;
    }
    const lProg = isPlainRecord(lProgMap[seriesId]) ? lProgMap[seriesId] : null;
    const rProg = isPlainRecord(rProgMap[seriesId]) ? rProgMap[seriesId] : null;
    const baseProg = lProg || rProg;
    if (!baseProg) continue;

    const completedVideoIds = [
      ...new Set([
        ...(lProg && Array.isArray(lProg.completedVideoIds) ? lProg.completedVideoIds.filter((x): x is string => typeof x === 'string') : []),
        ...(rProg && Array.isArray(rProg.completedVideoIds) ? rProg.completedVideoIds.filter((x): x is string => typeof x === 'string') : []),
      ]),
    ].filter((videoId) => !isItemDeletedInLedger(ledger, 'watchedVideos', `${seriesId}:${videoId}`));

    const completedSet = new Set(completedVideoIds);
    const inProgressVideoIds = [
      ...new Set([
        ...(lProg && Array.isArray(lProg.inProgressVideoIds) ? lProg.inProgressVideoIds.filter((x): x is string => typeof x === 'string') : []),
        ...(rProg && Array.isArray(rProg.inProgressVideoIds) ? rProg.inProgressVideoIds.filter((x): x is string => typeof x === 'string') : []),
      ]),
    ].filter((id) => !completedSet.has(id) && !isItemDeletedInLedger(ledger, 'watchedVideos', `${seriesId}:${id}`));

    const remoteNewer =
      lProg && rProg ? parseIsoMs(rProg.lastUpdatedAt) >= parseIsoMs(lProg.lastUpdatedAt) : Boolean(rProg);
    const primary = (remoteNewer ? rProg : lProg) || baseProg;
    const secondary = (remoteNewer ? lProg : rProg) || baseProg;
    const rawVideoNotes = {
      ...(isPlainRecord(secondary.videoNotes) ? secondary.videoNotes : {}),
      ...(isPlainRecord(primary.videoNotes) ? primary.videoNotes : {}),
    };
    const videoNotes: Record<string, unknown> = {};
    for (const [vid, note] of Object.entries(rawVideoNotes)) {
      if (!isItemDeletedInLedger(ledger, 'videoNotes', `${seriesId}:${vid}`)) {
        videoNotes[vid] = note;
      }
    }

    mergedProgress[seriesId] = {
      completedVideoIds,
      inProgressVideoIds,
      lastWatchedVideoId: primary.lastWatchedVideoId ?? secondary.lastWatchedVideoId,
      videoNotes,
      lastUpdatedAt: primary.lastUpdatedAt ?? secondary.lastUpdatedAt ?? new Date().toISOString(),
    };
  }

  const candidateFeatured = safeRemote.featuredSeriesId ?? safeLocal.featuredSeriesId ?? 'bina-al-nafs-al-mutmainnah';
  const featuredSeriesId =
    typeof candidateFeatured === 'string' &&
    !(candidateFeatured.startsWith('custom:') && isItemDeletedInLedger(ledger, 'customVideoSeries', candidateFeatured))
      ? candidateFeatured
      : 'bina-al-nafs-al-mutmainnah';

  return JSON.stringify({
    schemaVersion: 1,
    featuredSeriesId,
    dailySelection: safeLocal.dailySelection ?? safeRemote.dailySelection ?? null,
    progressBySeries: mergedProgress,
    customSeries: [...customMap.values()],
  });
}

/**
 * Deterministic, commutative/idempotent LWW-Element-Set CRDT merge across all auxiliary user domains.
 * Preserves concurrent additions AND honors explicit deletions/unmarks via `SyncTombstoneLedgerV1`.
 */
export function mergeAuxiliaryDomainSnapshots(
  local: AuxiliaryDomainSnapshotV1,
  remote: AuxiliaryDomainSnapshotV1,
  externalLedger?: SyncTombstoneLedgerV1
): AuxiliaryDomainSnapshotV1 {
  const mergedLedger = externalLedger
    ? mergeSyncTombstoneLedgers(
        mergeSyncTombstoneLedgers(local.tombstoneLedger, remote.tombstoneLedger),
        externalLedger
      )
    : mergeSyncTombstoneLedgers(local.tombstoneLedger, remote.tombstoneLedger);

  const pageBookmarks = sanitizePageBookmarks([...local.pageBookmarks, ...remote.pageBookmarks]).filter(
    (page) => !isItemDeletedInLedger(mergedLedger, 'pageBookmarks', String(page))
  );

  const localRibbons = sanitizeRibbons(local.ribbons);
  const remoteRibbons = sanitizeRibbons(remote.ribbons);
  const localRibbonById = new Map(localRibbons.map((r) => [r.id, r]));
  const remoteRibbonById = new Map(remoteRibbons.map((r) => [r.id, r]));

  const defaultRibbons = DEFAULT_MUSHAF_RIBBONS.map((def) => {
    const lRib = localRibbonById.get(def.id) || { ...def };
    const rRib = remoteRibbonById.get(def.id);
    const chosen = !rRib ? lRib : rRib.updatedAtMs >= lRib.updatedAtMs ? rRib : lRib;
    if (isItemDeletedInLedger(mergedLedger, 'ribbons', chosen.id, chosen.updatedAtMs)) {
      return {
        ...chosen,
        page: null,
        note: undefined,
        updatedAtMs: Math.max(chosen.updatedAtMs, mergedLedger.deletedAtMs.ribbons?.[chosen.id] ?? 0),
      };
    }
    return chosen;
  });

  const customRibbonIds = new Set<string>();
  for (const r of [...localRibbons, ...remoteRibbons]) {
    if (!isDefaultMushafRibbonId(r.id)) {
      customRibbonIds.add(r.id);
    }
  }
  const mergedCustomRibbons: MushafRibbonBookmark[] = [];
  for (const id of customRibbonIds) {
    const lRib = localRibbonById.get(id);
    const rRib = remoteRibbonById.get(id);
    const chosen = !lRib ? rRib! : !rRib ? lRib : rRib.updatedAtMs >= lRib.updatedAtMs ? rRib : lRib;
    if (isItemDeletedInLedger(mergedLedger, 'ribbons', id, chosen.updatedAtMs)) {
      continue;
    }
    mergedCustomRibbons.push(chosen);
  }
  mergedCustomRibbons.sort((a, b) => a.updatedAtMs - b.updatedAtMs || a.id.localeCompare(b.id));
  const ribbons = [...defaultRibbons, ...mergedCustomRibbons.slice(-MAX_CUSTOM_MUSHAF_RIBBONS)];

  let lastPage = local.lastPage;
  if (remote.lastPage && (!local.lastPage || remote.lastPage.updatedAtMs >= local.lastPage.updatedAtMs)) {
    lastPage = remote.lastPage;
  }

  const remoteIsNewerOverall = remote.updatedAtMs >= local.updatedAtMs;
  const lastReadingPositionRaw = remoteIsNewerOverall
    ? remote.lastReadingPositionRaw ?? local.lastReadingPositionRaw
    : local.lastReadingPositionRaw ?? remote.lastReadingPositionRaw;

  const ruqyahFavorites = sanitizeRuqyahFavorites([
    ...(local.ruqyahFavorites || []),
    ...(remote.ruqyahFavorites || []),
  ]).filter((itemId) => !isItemDeletedInLedger(mergedLedger, 'ruqyahFavorites', itemId));

  return {
    schemaVersion: 1,
    updatedAtMs: Math.max(local.updatedAtMs, remote.updatedAtMs, mergedLedger.updatedAtMs),
    pageBookmarks,
    ribbons,
    lastPage,
    lastReadingPositionRaw,
    readingKhatmasRaw: mergeReadingKhatmasJson(local.readingKhatmasRaw, remote.readingKhatmasRaw, mergedLedger),
    adhkarProgressRaw: mergeAdhkarJson(local.adhkarProgressRaw, remote.adhkarProgressRaw, mergedLedger),
    ruqyahFavorites,
    seerahV2Raw: mergeSeerahV2Json(local.seerahV2Raw, remote.seerahV2Raw, mergedLedger),
    videoSeriesRaw: mergeVideoSeriesJson(local.videoSeriesRaw, remote.videoSeriesRaw, mergedLedger),
    tombstoneLedger: mergedLedger,
  };
}

export function applyMergedAuxiliaryDomainSnapshot(
  merged: AuxiliaryDomainSnapshotV1,
  setRawItem: (key: string, value: string) => boolean
): boolean {
  if (merged.tombstoneLedger && !setRawItem(SYNCED_AUXILIARY_KEYS.TOMBSTONES, JSON.stringify(merged.tombstoneLedger))) {
    return false;
  }
  if (!setRawItem(SYNCED_AUXILIARY_KEYS.PAGE_BOOKMARKS, JSON.stringify(merged.pageBookmarks))) return false;
  if (!setRawItem(SYNCED_AUXILIARY_KEYS.RIBBONS, JSON.stringify(merged.ribbons))) return false;
  if (merged.lastPage && !setRawItem(SYNCED_AUXILIARY_KEYS.LAST_PAGE, String(merged.lastPage.page))) return false;
  if (merged.lastReadingPositionRaw !== null && !setRawItem(SYNCED_AUXILIARY_KEYS.LAST_READING_POS, merged.lastReadingPositionRaw)) {
    return false;
  }
  if (merged.readingKhatmasRaw !== null && !setRawItem(SYNCED_AUXILIARY_KEYS.READING_KHATMAS_V2, merged.readingKhatmasRaw)) {
    return false;
  }
  if (merged.adhkarProgressRaw !== null && !setRawItem(SYNCED_AUXILIARY_KEYS.ADHKAR_PROGRESS, merged.adhkarProgressRaw)) {
    return false;
  }
  if (
    Array.isArray(merged.ruqyahFavorites) &&
    !setRawItem(SYNCED_AUXILIARY_KEYS.RUQYAH_FAVORITES, JSON.stringify(merged.ruqyahFavorites))
  ) {
    return false;
  }
  if (merged.seerahV2Raw !== null && !setRawItem(SYNCED_AUXILIARY_KEYS.SEERAH_V2, merged.seerahV2Raw)) {
    return false;
  }
  if (merged.videoSeriesRaw !== null && !setRawItem(SYNCED_AUXILIARY_KEYS.VIDEO_SERIES, merged.videoSeriesRaw)) {
    return false;
  }
  return true;
}
