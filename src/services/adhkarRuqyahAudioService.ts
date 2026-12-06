/**
 * Unified Audio & Offline Preparation Engine for Adhkar (الأذكار والأدعية) & Ruqyah (الرقية الشرعية).
 *
 * Religious-Content Boundary:
 * - Quranic items (`kind === 'quran'` / `type === 'quran'`) ALWAYS play authentic human Qari
 *   recitations resolved via `offlineQuranAudioLibrary` / approved Quran CDN — NEVER AI TTS.
 * - Prophetic Sunnah adhkar (`kind === 'hadith'`) and Ruqyah duas (`type === 'dua'`) play from
 *   pre-generated static classical Arabic MP3s (`/audio/adhkar/dhikr-<hash>.mp3`) with instant
 *   zero-wait playback, automatic offline caching in `wird-app-content-v1`, graceful `/api/seerah-tts`
 *   fallback for any unbundled item, and Arabic neural browser speech fallback if completely offline.
 */
import { ADHKAR_ITEMS, type AdhkarItem } from '../data/adhkarData';
import { RUQYAH_ITEMS, type RuqyahItem } from '../data/ruqyahData';
import { ALL_SURAHS } from '../data/quranMeta';
import type { ReciterId } from '../types/quran';
import type { MemorizedAyahRange } from './memorizedRangeService';
import { parseRuqyahVerseRange } from './ruqyahContentService';
import {
  computeGlobalAyahNumber,
  formatAyahAudioUrl,
  getLicensedAyahAudioUrl,
  requestOfflineAudioCache,
  resolveApprovedOfflineReciterId,
} from './audioService';
import { getSavedPlaybackRate } from './audioPreferences';
import { globalAudioCoordinator } from './globalAudioCoordinator';
import { offlineQuranAudioLibrary } from './offlineQuranAudioLibrary';
import {
  buildBundledDhikrAudioUrl,
  computeDhikrAudioKey,
  prepareDhikrSpokenText,
} from './adhkarRuqyahAudioKeys';

export const ADHKAR_RUQYAH_CONTENT_CACHE = 'wird-app-content-v1';
export const ADHKAR_RUQYAH_DYNAMIC_CACHE = 'wird-app-adhkar-ruqyah-audio-v1';
export const ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT = 'wird:adhkar-ruqyah-offline-changed';

export interface OfflineAudioTargets {
  sunnahUrls: string[];
  sunnahTexts: string[];
  quranRanges: MemorizedAyahRange[];
  uniqueGlobalAyahs: number[];
}

export interface OfflineAudioReadiness {
  sunnahCached: number;
  sunnahTotal: number;
  quranCached: number;
  quranTotal: number;
  totalCached: number;
  totalItems: number;
  isReady: boolean;
  percent: number;
}

export interface OfflineAudioPrepareProgress {
  stage: 'sunnah' | 'quran' | 'done';
  completed: number;
  total: number;
  sunnahCompleted: number;
  sunnahTotal: number;
  quranCompleted: number;
  quranTotal: number;
}

export interface ResolvedPropheticAudioSource {
  src: string;
  revoke?: () => void;
  sourceKind: 'offline-cache' | 'bundled-static' | 'cloud-tts';
  bundledUrl: string;
}

export interface AdhkarPlaylistTrack {
  trackId: string;
  itemId: string;
  itemTitle: string;
  kind: 'quran' | 'sunnah';
  surahNumber?: number;
  ayahNumber?: number;
  globalAyahNumber?: number;
  sunnahText?: string;
}

export interface AdhkarPlaylistSnapshot {
  active: boolean;
  playing: boolean;
  paused: boolean;
  loading: boolean;
  mode: 'single' | 'category';
  playlistLabel: string;
  currentItemId: string | null;
  currentItemTitle: string;
  currentKind: 'quran' | 'sunnah' | null;
  currentTrackIndex: number;
  totalTracks: number;
  isOfflinePlayback: boolean;
  playbackRate: number;
  errorMessage: string | null;
}

function addGlobalAyahRange(
  surahNumber: number,
  startAyah: number,
  endAyah: number,
  quranRanges: MemorizedAyahRange[],
  globalSet: Set<number>
): void {
  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) return;
  const meta = ALL_SURAHS[surahNumber - 1];
  if (!meta) return;
  const safeStart = Math.max(1, startAyah);
  const safeEnd = Math.min(meta.versesCount, endAyah);
  if (safeEnd < safeStart) return;
  quranRanges.push({ surahNumber, startAyah: safeStart, endAyah: safeEnd });
  for (let a = safeStart; a <= safeEnd; a++) {
    globalSet.add(computeGlobalAyahNumber(surahNumber, a));
  }
}

export function collectAdhkarOfflineAudioTargets(items: AdhkarItem[]): OfflineAudioTargets {
  const urlMap = new Map<string, string>();
  const quranRanges: MemorizedAyahRange[] = [];
  const globalSet = new Set<number>();

  for (const item of items) {
    if (item.kind === 'quran' && item.surahNumber && item.startAyah && item.endAyah) {
      addGlobalAyahRange(item.surahNumber, item.startAyah, item.endAyah, quranRanges, globalSet);
    } else if (item.kind !== 'quran' && item.text.trim()) {
      const url = buildBundledDhikrAudioUrl(item.text);
      if (!urlMap.has(url)) urlMap.set(url, item.text);
    }
  }

  return {
    sunnahUrls: Array.from(urlMap.keys()),
    sunnahTexts: Array.from(urlMap.values()),
    quranRanges,
    uniqueGlobalAyahs: Array.from(globalSet),
  };
}

export function collectRuqyahOfflineAudioTargets(items: RuqyahItem[]): OfflineAudioTargets {
  const urlMap = new Map<string, string>();
  const quranRanges: MemorizedAyahRange[] = [];
  const globalSet = new Set<number>();

  for (const item of items) {
    if (item.type === 'quran' && item.surahNumber && item.verseRange) {
      try {
        const range = parseRuqyahVerseRange(item.verseRange);
        addGlobalAyahRange(item.surahNumber, range.start, range.end, quranRanges, globalSet);
      } catch {
        // ignore invalid coordinate
      }
    } else if (item.type === 'dua' && item.text.trim()) {
      const url = buildBundledDhikrAudioUrl(item.text);
      if (!urlMap.has(url)) urlMap.set(url, item.text);
    }
  }

  return {
    sunnahUrls: Array.from(urlMap.keys()),
    sunnahTexts: Array.from(urlMap.values()),
    quranRanges,
    uniqueGlobalAyahs: Array.from(globalSet),
  };
}

export function collectAllAdhkarAndRuqyahOfflineTargets(): OfflineAudioTargets {
  const adhkar = collectAdhkarOfflineAudioTargets(ADHKAR_ITEMS);
  const ruqyah = collectRuqyahOfflineAudioTargets(RUQYAH_ITEMS);

  const urlMap = new Map<string, string>();
  adhkar.sunnahUrls.forEach((u, i) => urlMap.set(u, adhkar.sunnahTexts[i]));
  ruqyah.sunnahUrls.forEach((u, i) => {
    if (!urlMap.has(u)) urlMap.set(u, ruqyah.sunnahTexts[i]);
  });

  const rangeKeySet = new Set<string>();
  const mergedRanges: MemorizedAyahRange[] = [];
  for (const r of [...adhkar.quranRanges, ...ruqyah.quranRanges]) {
    const k = `${r.surahNumber}:${r.startAyah}-${r.endAyah}`;
    if (!rangeKeySet.has(k)) {
      rangeKeySet.add(k);
      mergedRanges.push(r);
    }
  }

  const globalSet = new Set<number>([...adhkar.uniqueGlobalAyahs, ...ruqyah.uniqueGlobalAyahs]);

  return {
    sunnahUrls: Array.from(urlMap.keys()),
    sunnahTexts: Array.from(urlMap.values()),
    quranRanges: mergedRanges,
    uniqueGlobalAyahs: Array.from(globalSet),
  };
}

/**
 * Expands a list of Adhkar items (single item or whole category) into an ordered audio
 * playlist that strictly routes Quranic items to authentic human Qari ayahs and Prophetic
 * Sunnah items to instant devotional Arabic audio.
 */
export function buildAdhkarPlaylistTracks(items: AdhkarItem[]): AdhkarPlaylistTrack[] {
  const tracks: AdhkarPlaylistTrack[] = [];
  for (const item of items) {
    if (item.kind === 'quran' && item.surahNumber && item.startAyah && item.endAyah) {
      for (let ayah = item.startAyah; ayah <= item.endAyah; ayah++) {
        tracks.push({
          trackId: `${item.id}:q:${item.surahNumber}:${ayah}`,
          itemId: item.id,
          itemTitle: item.title,
          kind: 'quran',
          surahNumber: item.surahNumber,
          ayahNumber: ayah,
          globalAyahNumber: computeGlobalAyahNumber(item.surahNumber, ayah),
        });
      }
    } else if (item.kind !== 'quran' && item.text.trim()) {
      tracks.push({
        trackId: `${item.id}:s:${computeDhikrAudioKey(item.text)}`,
        itemId: item.id,
        itemTitle: item.title,
        kind: 'sunnah',
        sunnahText: item.text,
      });
    }
  }
  return tracks;
}

function buildDynamicTtsCacheUrl(text: string): string {
  const key = computeDhikrAudioKey(text);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://wird.local';
  return `${origin}/__wird-adhkar-tts/${key}`;
}

function buildDynamicTtsCacheUrlFromBundledUrl(bundledUrl: string): string {
  const match = /\/(dhikr-[0-9a-f]+)\.mp3(?:\?.*)?$/i.exec(bundledUrl);
  const key = match ? match[1] : bundledUrl;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://wird.local';
  return `${origin}/__wird-adhkar-tts/${key}`;
}

function isValidAudioResponse(res: Response): boolean {
  if (!res.ok || res.status !== 200) return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.startsWith('audio/') || ct.includes('octet-stream');
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchDevotionalTtsBlobWithRetry(
  spokenText: string,
  signal?: AbortSignal,
  maxAttempts = 3
): Promise<Blob> {
  let lastError = 'تعذر تحميل صوت الذكر حالياً؛ تأكد من الاتصال بالإنترنت أو جهّز الصوتيات للعمل دون نت.';
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const res = await fetch('/api/seerah-tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: spokenText,
        voice: 'Charon',
        stylePreset: 'adhkar_ruqyah',
      }),
      signal,
    });

    if (isValidAudioResponse(res)) {
      const blob = await res.blob();
      if (blob.size > 256) return blob;
      lastError = 'ملف الصوت غير مكتمل.';
    } else if (res.status === 429 && attempt < maxAttempts) {
      const retryHeader = Number(res.headers.get('retry-after') || '0');
      const waitSec = Number.isFinite(retryHeader) && retryHeader > 0 ? Math.min(25, retryHeader) : 8;
      lastError = 'تم الوصول مؤقتاً لحد التوليد الصوتي؛ حاول مرة أخرى بعد لحظات.';
      await sleepWithAbort(waitSec * 1000, signal);
      continue;
    } else if (res.status >= 500 && attempt < maxAttempts) {
      await sleepWithAbort(attempt * 1500, signal);
      continue;
    } else {
      break;
    }
  }
  throw new Error(lastError);
}

/**
 * Resolves playable audio for ANY Prophetic dhikr or Ruqyah supplication with zero-wait
 * offline-cache & bundled-MP3 priority + automatic offline caching + cloud TTS fallback.
 */
export async function resolvePropheticDhikrPlaybackSource(
  rawText: string,
  signal?: AbortSignal
): Promise<ResolvedPropheticAudioSource> {
  const bundledUrl = buildBundledDhikrAudioUrl(rawText);
  const dynamicCacheUrl = buildDynamicTtsCacheUrl(rawText);

  // 1. Check persistent offline Cache Storage first (instant & 100% offline)
  if (typeof caches !== 'undefined') {
    try {
      const contentCache = await caches.open(ADHKAR_RUQYAH_CONTENT_CACHE);
      const cachedBundled = await contentCache.match(bundledUrl);
      if (cachedBundled && isValidAudioResponse(cachedBundled)) {
        const blob = await cachedBundled.blob();
        if (blob.size > 256) {
          const objectUrl = URL.createObjectURL(blob);
          return {
            src: objectUrl,
            revoke: () => URL.revokeObjectURL(objectUrl),
            sourceKind: 'offline-cache',
            bundledUrl,
          };
        }
      }

      const dynamicCache = await caches.open(ADHKAR_RUQYAH_DYNAMIC_CACHE);
      const cachedDynamic = await dynamicCache.match(dynamicCacheUrl);
      if (cachedDynamic && isValidAudioResponse(cachedDynamic)) {
        const blob = await cachedDynamic.blob();
        if (blob.size > 256) {
          const objectUrl = URL.createObjectURL(blob);
          return {
            src: objectUrl,
            revoke: () => URL.revokeObjectURL(objectUrl),
            sourceKind: 'offline-cache',
            bundledUrl,
          };
        }
      }
    } catch {
      // ignore Cache Storage errors and fall through to static fetch
    }
  }

  // 2. Fetch instant pre-generated bundled MP3 from same-origin `/audio/adhkar/*.mp3`
  try {
    const res = await fetch(bundledUrl, { signal, credentials: 'same-origin' });
    if (isValidAudioResponse(res)) {
      const cloneForCache = res.clone();
      const blob = await res.blob();
      if (blob.size > 256) {
        if (typeof caches !== 'undefined') {
          void caches
            .open(ADHKAR_RUQYAH_CONTENT_CACHE)
            .then(cache => cache.put(bundledUrl, cloneForCache))
            .then(() => notifyOfflineReadinessChanged())
            .catch(() => undefined);
        }
        const objectUrl = URL.createObjectURL(blob);
        return {
          src: objectUrl,
          revoke: () => URL.revokeObjectURL(objectUrl),
          sourceKind: 'bundled-static',
          bundledUrl,
        };
      }
    }
  } catch (err: any) {
    if (err?.name === 'AbortError' || signal?.aborted) throw err;
  }

  // 3. Fallback to `/api/seerah-tts` with devotional `adhkar_ruqyah` style (for any unbundled item)
  const spokenText = prepareDhikrSpokenText(rawText);
  const blob = await fetchDevotionalTtsBlobWithRetry(spokenText, signal, 2);

  if (typeof caches !== 'undefined') {
    const cacheResp = new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': blob.type || 'audio/wav',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
    void caches
      .open(ADHKAR_RUQYAH_DYNAMIC_CACHE)
      .then(cache => cache.put(dynamicCacheUrl, cacheResp))
      .then(() => notifyOfflineReadinessChanged())
      .catch(() => undefined);
  }

  const objectUrl = URL.createObjectURL(blob);
  return {
    src: objectUrl,
    revoke: () => URL.revokeObjectURL(objectUrl),
    sourceKind: 'cloud-tts',
    bundledUrl,
  };
}

/**
 * Inspects how many of the given Sunnah audio items are already persisted in browser
 * Cache Storage (either bundled static MP3 in `wird-app-content-v1` OR cached TTS in
 * `wird-app-adhkar-ruqyah-audio-v1`) for 100% offline playback.
 */
export async function inspectSunnahUrlsOfflineStatus(
  sunnahUrls: string[]
): Promise<{ cached: number; total: number; missingUrls: string[] }> {
  const uniqueUrls = Array.from(new Set(sunnahUrls));
  if (uniqueUrls.length === 0) {
    return { cached: 0, total: 0, missingUrls: [] };
  }
  if (typeof caches === 'undefined') {
    return { cached: 0, total: uniqueUrls.length, missingUrls: uniqueUrls };
  }

  try {
    const [contentCache, dynamicCache] = await Promise.all([
      caches.open(ADHKAR_RUQYAH_CONTENT_CACHE),
      caches.open(ADHKAR_RUQYAH_DYNAMIC_CACHE),
    ]);
    const missingUrls: string[] = [];
    let cached = 0;

    await Promise.all(
      uniqueUrls.map(async url => {
        const hitStatic = await contentCache.match(url);
        if (hitStatic && isValidAudioResponse(hitStatic)) {
          cached++;
          return;
        }
        const dynamicUrl = buildDynamicTtsCacheUrlFromBundledUrl(url);
        const hitDynamic = await dynamicCache.match(dynamicUrl);
        if (hitDynamic && isValidAudioResponse(hitDynamic)) {
          cached++;
          return;
        }
        missingUrls.push(url);
      })
    );

    return { cached, total: uniqueUrls.length, missingUrls };
  } catch {
    return { cached: 0, total: uniqueUrls.length, missingUrls: uniqueUrls };
  }
}

/**
 * Computes combined offline readiness for BOTH Prophetic Sunnah audio AND Quranic Qari ayahs.
 */
export async function getAdhkarRuqyahOfflineReadiness(
  targets: OfflineAudioTargets,
  reciterId: string
): Promise<OfflineAudioReadiness> {
  const approvedReciter = resolveApprovedOfflineReciterId(reciterId as ReciterId) || 'ar.husary';
  const [sunnahStatus, cachedAyahsSet] = await Promise.all([
    inspectSunnahUrlsOfflineStatus(targets.sunnahUrls),
    targets.uniqueGlobalAyahs.length > 0
      ? offlineQuranAudioLibrary
          .getAvailableGlobalAyahsForReciter(approvedReciter)
          .catch(() => new Set<number>())
      : Promise.resolve(new Set<number>()),
  ]);

  const quranTotal = targets.uniqueGlobalAyahs.length;
  const quranCached = targets.uniqueGlobalAyahs.filter(g => cachedAyahsSet.has(g)).length;
  const totalItems = sunnahStatus.total + quranTotal;
  const totalCached = sunnahStatus.cached + quranCached;

  return {
    sunnahCached: sunnahStatus.cached,
    sunnahTotal: sunnahStatus.total,
    quranCached,
    quranTotal,
    totalCached,
    totalItems,
    isReady: totalItems > 0 && totalCached === totalItems,
    percent: totalItems > 0 ? Math.round((totalCached / totalItems) * 100) : 100,
  };
}

function notifyOfflineReadinessChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT));
  }
}

/**
 * Downloads all missing Sunnah audio items into persistent Cache Storage:
 * - Tries instant pre-generated static `/audio/adhkar/*.mp3` first (`wird-app-content-v1`).
 * - Falls back seamlessly to `/api/seerah-tts` (`wird-app-adhkar-ruqyah-audio-v1`) if a text
 *   is provided and the static file is not yet bundled.
 */
export async function downloadSunnahUrlsToOfflineCache(
  sunnahUrls: string[],
  opts?: {
    textByUrl?: Map<string, string>;
    onProgress?: (completed: number, total: number) => void;
    signal?: AbortSignal;
    concurrency?: number;
  }
): Promise<{ cached: number; failed: number; total: number }> {
  const uniqueUrls = Array.from(new Set(sunnahUrls));
  if (uniqueUrls.length === 0) return { cached: 0, failed: 0, total: 0 };
  if (typeof caches === 'undefined') {
    return { cached: 0, failed: uniqueUrls.length, total: uniqueUrls.length };
  }

  const [contentCache, dynamicCache] = await Promise.all([
    caches.open(ADHKAR_RUQYAH_CONTENT_CACHE),
    caches.open(ADHKAR_RUQYAH_DYNAMIC_CACHE),
  ]);
  const { missingUrls, cached: alreadyCached } = await inspectSunnahUrlsOfflineStatus(uniqueUrls);
  let completed = alreadyCached;
  let cachedCount = alreadyCached;
  let failedCount = 0;

  opts?.onProgress?.(completed, uniqueUrls.length);
  if (missingUrls.length === 0) {
    return { cached: cachedCount, failed: 0, total: uniqueUrls.length };
  }

  // Phase 1: Fast parallel fetch of bundled static `/audio/adhkar/*.mp3`
  const unbundledForTts: Array<{ url: string; text: string }> = [];
  let cursor = 0;
  const workerCount = Math.min(opts?.concurrency ?? 6, missingUrls.length);

  async function staticWorker() {
    while (cursor < missingUrls.length) {
      if (opts?.signal?.aborted) return;
      const url = missingUrls[cursor++];
      if (!url) return;
      try {
        const res = await fetch(url, { signal: opts?.signal, credentials: 'same-origin' });
        if (isValidAudioResponse(res)) {
          await contentCache.put(url, res.clone());
          cachedCount++;
          completed++;
          opts?.onProgress?.(Math.min(completed, uniqueUrls.length), uniqueUrls.length);
          continue;
        }
      } catch {
        if (opts?.signal?.aborted) return;
      }

      const fallbackText = opts?.textByUrl?.get(url);
      if (fallbackText) {
        unbundledForTts.push({ url, text: fallbackText });
      } else {
        failedCount++;
        completed++;
        opts?.onProgress?.(Math.min(completed, uniqueUrls.length), uniqueUrls.length);
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => staticWorker()));

  // Phase 2: Sequential paced cloud TTS synthesis for any item not yet statically bundled
  for (const item of unbundledForTts) {
    if (opts?.signal?.aborted) break;
    try {
      const spokenText = prepareDhikrSpokenText(item.text);
      const blob = await fetchDevotionalTtsBlobWithRetry(spokenText, opts?.signal, 3);
      const dynamicUrl = buildDynamicTtsCacheUrlFromBundledUrl(item.url);
      await dynamicCache.put(
        dynamicUrl,
        new Response(blob, {
          status: 200,
          headers: {
            'Content-Type': blob.type || 'audio/wav',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        })
      );
      cachedCount++;
    } catch {
      if (opts?.signal?.aborted) break;
      failedCount++;
    } finally {
      completed++;
      opts?.onProgress?.(Math.min(completed, uniqueUrls.length), uniqueUrls.length);
    }
  }

  notifyOfflineReadinessChanged();
  return { cached: cachedCount, failed: failedCount, total: uniqueUrls.length };
}

/**
 * One-click full offline preparation for ANY scope (single Adhkar category, single Ruqyah
 * category, or ALL Adhkar & Ruqyah across the entire app):
 * 1. Persists every Prophetic Sunnah audio clip into Cache Storage (`wird-app-content-v1` / `wird-app-adhkar-ruqyah-audio-v1`).
 * 2. Downloads every Quranic ayah in the scope via `offlineQuranAudioLibrary` for the approved Qari.
 */
export async function prepareAdhkarRuqyahScopeOffline(params: {
  labelAr: string;
  targets: OfflineAudioTargets;
  reciterId: string;
  onProgress?: (progress: OfflineAudioPrepareProgress) => void;
  signal?: AbortSignal;
}): Promise<{ readiness: OfflineAudioReadiness; failedSunnah: number; quranError?: string }> {
  const approvedReciter = resolveApprovedOfflineReciterId(params.reciterId as ReciterId) || 'ar.husary';
  const sunnahTotal = params.targets.sunnahUrls.length;
  const quranTotal = params.targets.uniqueGlobalAyahs.length;
  const grandTotal = Math.max(1, sunnahTotal + quranTotal);

  let sunnahCompleted = 0;
  let quranCompleted = 0;

  const emitProgress = (stage: 'sunnah' | 'quran' | 'done') => {
    params.onProgress?.({
      stage,
      completed: Math.min(grandTotal, sunnahCompleted + quranCompleted),
      total: grandTotal,
      sunnahCompleted,
      sunnahTotal,
      quranCompleted,
      quranTotal,
    });
  };

  const textByUrl = new Map<string, string>();
  params.targets.sunnahUrls.forEach((url, idx) => {
    const txt = params.targets.sunnahTexts[idx];
    if (txt) textByUrl.set(url, txt);
  });

  emitProgress('sunnah');
  const sunnahResult = await downloadSunnahUrlsToOfflineCache(params.targets.sunnahUrls, {
    textByUrl,
    signal: params.signal,
    onProgress: (done) => {
      sunnahCompleted = done;
      emitProgress('sunnah');
    },
  });
  sunnahCompleted = sunnahResult.cached;

  let quranError: string | undefined;
  if (params.targets.quranRanges.length > 0 && !params.signal?.aborted) {
    emitProgress('quran');
    try {
      const job = await offlineQuranAudioLibrary.enqueueDownloadJob({
        scopeKind: 'ruqyah',
        labelAr: params.labelAr,
        reciterId: approvedReciter,
        ranges: params.targets.quranRanges,
      });
      quranCompleted = job.completedItems;
      emitProgress('quran');

      if (job.status !== 'completed') {
        const unsub = offlineQuranAudioLibrary.subscribe(() => {
          void offlineQuranAudioLibrary.listJobs().then(jobs => {
            const latest = jobs.find(j => j.jobId === job.jobId);
            if (latest) {
              quranCompleted = latest.completedItems;
              emitProgress('quran');
            }
          });
        });
        try {
          const finished = await offlineQuranAudioLibrary.startOrResumeJob(job.jobId);
          if (finished) {
            quranCompleted = finished.completedItems;
            if (finished.status !== 'completed' && finished.lastError) {
              quranError = finished.lastError;
            }
          }
        } finally {
          unsub();
        }
      }
    } catch (err) {
      quranError = err instanceof Error ? err.message : 'تعذر تنزيل التلاوات القرآنية المصاحبة.';
    }
  }

  notifyOfflineReadinessChanged();
  const readiness = await getAdhkarRuqyahOfflineReadiness(params.targets, approvedReciter);
  emitProgress('done');
  return { readiness, failedSunnah: sunnahResult.failed, quranError };
}

/**
 * Unified single-audio-element controller for Adhkar (handles both single-card playback
 * and full-category continuous playback interleaving authentic Qari recitation & bundled Sunnah MP3s).
 */
export class AdhkarAudioPlaylistController {
  private audio: HTMLAudioElement | null = null;
  private tracks: AdhkarPlaylistTrack[] = [];
  private currentIndex = -1;
  private reciterId: ReciterId = 'alafasy';
  private playbackRate = 1;
  private mode: 'single' | 'category' = 'single';
  private playlistLabel = '';
  private active = false;
  private playing = false;
  private paused = false;
  private loading = false;
  private isOfflinePlayback = false;
  private errorMessage: string | null = null;
  private requestSeq = 0;
  private activeAbort: AbortController | null = null;
  private activeRevoke: (() => void) | null = null;
  private listeners = new Set<(snap: AdhkarPlaylistSnapshot) => void>();

  constructor() {
    this.playbackRate = getSavedPlaybackRate();
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (this.audio) return this.audio;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.addEventListener('play', () => {
      this.playing = true;
      this.paused = false;
      this.loading = false;
      this.emit();
    });
    audio.addEventListener('pause', () => {
      if (this.active && !audio.ended) {
        this.playing = false;
        this.paused = true;
        this.emit();
      }
    });
    audio.addEventListener('ended', () => {
      if (!this.active) return;
      const nextIdx = this.currentIndex + 1;
      if (nextIdx < this.tracks.length) {
        void this.playTrackAt(nextIdx);
      } else {
        this.stop();
      }
    });
    audio.addEventListener('error', () => {
      if (!this.active) return;
      this.loading = false;
      this.playing = false;
      this.paused = false;
      this.errorMessage = 'تعذر تشغيل المقطع الصوتي؛ تحقق من الاتصال أو حفظ القسم دون إنترنت.';
      this.emit();
    });
    this.audio = audio;
    return audio;
  }

  public subscribe(listener: (snap: AdhkarPlaylistSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): AdhkarPlaylistSnapshot {
    const current = this.tracks[this.currentIndex] ?? null;
    return {
      active: this.active,
      playing: this.playing,
      paused: this.paused,
      loading: this.loading,
      mode: this.mode,
      playlistLabel: this.playlistLabel,
      currentItemId: current?.itemId ?? null,
      currentItemTitle: current?.itemTitle ?? '',
      currentKind: current?.kind ?? null,
      currentTrackIndex: Math.max(0, this.currentIndex),
      totalTracks: this.tracks.length,
      isOfflinePlayback: this.isOfflinePlayback,
      playbackRate: this.playbackRate,
      errorMessage: this.errorMessage,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public setReciter(reciterId: ReciterId): void {
    this.reciterId = reciterId;
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.75, Math.min(1.5, rate));
    if (this.audio) this.audio.playbackRate = this.playbackRate;
    this.emit();
  }

  public async playItems(
    items: AdhkarItem[],
    opts: { mode: 'single' | 'category'; label: string; reciterId: ReciterId; startItemId?: string }
  ): Promise<void> {
    const builtTracks = buildAdhkarPlaylistTracks(items);
    if (builtTracks.length === 0) return;

    this.stop();
    this.reciterId = opts.reciterId;
    this.tracks = builtTracks;
    this.mode = opts.mode;
    this.playlistLabel = opts.label;
    this.active = true;
    this.errorMessage = null;

    let startIndex = 0;
    if (opts.startItemId) {
      const idx = builtTracks.findIndex(t => t.itemId === opts.startItemId);
      if (idx >= 0) startIndex = idx;
    }

    globalAudioCoordinator.claimFocus('adhkar');
    await this.playTrackAt(startIndex);
  }

  public togglePauseResume(): void {
    const audio = this.audio;
    if (!this.active || !audio) return;
    if (this.playing) {
      audio.pause();
      this.playing = false;
      this.paused = true;
      globalAudioCoordinator.releaseFocus('adhkar');
      this.emit();
      return;
    }
    if (this.paused && audio.src) {
      globalAudioCoordinator.claimFocus('adhkar');
      audio.playbackRate = this.playbackRate;
      void audio.play().catch(() => {
        this.errorMessage = 'تعذر استئناف الصوت.';
        this.emit();
      });
    }
  }

  public jumpItem(delta: -1 | 1): void {
    if (!this.active || this.tracks.length === 0) return;
    const currentItemId = this.tracks[this.currentIndex]?.itemId;
    if (delta > 0) {
      for (let i = this.currentIndex + 1; i < this.tracks.length; i++) {
        if (this.tracks[i].itemId !== currentItemId) {
          void this.playTrackAt(i);
          return;
        }
      }
    } else {
      let targetItemId: string | null = null;
      for (let i = this.currentIndex - 1; i >= 0; i--) {
        if (this.tracks[i].itemId !== currentItemId) {
          targetItemId = this.tracks[i].itemId;
          break;
        }
      }
      if (targetItemId) {
        const firstIdx = this.tracks.findIndex(t => t.itemId === targetItemId);
        if (firstIdx >= 0) void this.playTrackAt(firstIdx);
      }
    }
  }

  public stop(): void {
    this.requestSeq += 1;
    this.activeAbort?.abort();
    this.activeAbort = null;
    this.activeRevoke?.();
    this.activeRevoke = null;
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    this.tracks = [];
    this.currentIndex = -1;
    this.active = false;
    this.playing = false;
    this.paused = false;
    this.loading = false;
    this.isOfflinePlayback = false;
    this.errorMessage = null;
    globalAudioCoordinator.releaseFocus('adhkar');
    this.emit();
  }

  private async playTrackAt(index: number): Promise<void> {
    const audio = this.ensureAudio();
    const track = this.tracks[index];
    if (!audio || !track) {
      this.stop();
      return;
    }

    const seq = ++this.requestSeq;
    this.activeAbort?.abort();
    const abort = new AbortController();
    this.activeAbort = abort;

    this.activeRevoke?.();
    this.activeRevoke = null;

    this.currentIndex = index;
    this.loading = true;
    this.playing = false;
    this.paused = false;
    this.errorMessage = null;
    this.emit();

    try {
      if (track.kind === 'quran' && track.surahNumber && track.ayahNumber && track.globalAyahNumber) {
        const approvedReciter = resolveApprovedOfflineReciterId(this.reciterId);
        const fallbackUrl = formatAyahAudioUrl(track.surahNumber, track.ayahNumber, this.reciterId);

        // Opportunistically pre-cache next few Quran ayahs via SW
        const upcomingQuranUrls = this.tracks
          .slice(index, index + 12)
          .filter(t => t.kind === 'quran' && t.surahNumber && t.ayahNumber)
          .map(t => getLicensedAyahAudioUrl(t.surahNumber!, t.ayahNumber!, this.reciterId).url);
        if (upcomingQuranUrls.length > 0) {
          requestOfflineAudioCache(upcomingQuranUrls);
        }

        const resolved = await offlineQuranAudioLibrary.resolvePlaybackSource(
          approvedReciter,
          track.globalAyahNumber,
          fallbackUrl
        );
        if (seq !== this.requestSeq || abort.signal.aborted) {
          resolved.revoke?.();
          return;
        }
        this.activeRevoke = resolved.revoke ?? null;
        this.isOfflinePlayback = resolved.sourceKind === 'local-cache';
        audio.src = resolved.src;
      } else if (track.sunnahText) {
        const resolved = await resolvePropheticDhikrPlaybackSource(track.sunnahText, abort.signal);
        if (seq !== this.requestSeq || abort.signal.aborted) {
          resolved.revoke?.();
          return;
        }
        this.activeRevoke = resolved.revoke ?? null;
        this.isOfflinePlayback = resolved.sourceKind === 'offline-cache';
        audio.src = resolved.src;
      } else {
        throw new Error('لا يوجد نص صوتي صالح لهذا الذكر.');
      }

      audio.playbackRate = this.playbackRate;
      audio.load();
      this.updateMediaSession(track);
      await audio.play();
      if (seq !== this.requestSeq) return;
      this.playing = true;
      this.paused = false;
      this.loading = false;
      this.emit();
    } catch (err: any) {
      if (seq !== this.requestSeq || abort.signal.aborted) return;
      this.loading = false;
      this.playing = false;
      this.paused = false;
      this.errorMessage =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر تشغيل الصوت حالياً؛ تحقق من الاتصال أو جهّز الصوتيات للعمل دون نت.';
      this.emit();
    }
  }

  private updateMediaSession(track: AdhkarPlaylistTrack): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.itemTitle,
        artist: track.kind === 'quran' ? 'تلاوة قرآنية معتمدة' : 'أذكار وأدعية نبوية — وِرد',
        album: this.playlistLabel || 'الأذكار اليومية — وِرد',
        artwork: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      });
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('play', () => this.togglePauseResume());
      navigator.mediaSession.setActionHandler('pause', () => this.togglePauseResume());
      navigator.mediaSession.setActionHandler('stop', () => this.stop());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.jumpItem(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => this.jumpItem(1));
    } catch {
      // ignore unsupported MediaSession actions
    }
  }
}
