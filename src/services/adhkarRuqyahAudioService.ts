/**
 * Unified Real Human Sheikh Audio & Offline Preparation Engine
 * for Adhkar (الأذكار والأدعية) & Ruqyah (الرقية الشرعية).
 *
 * Religious-Content & Authenticity Contract:
 * - ZERO AI TTS or synthetic voice anywhere in Adhkar or Ruqyah.
 * - Quranic items (`kind === 'quran'` / `type === 'quran'`) ALWAYS play authentic human Qari
 *   recitations resolved via `offlineQuranAudioLibrary` / approved Quran CDN.
 * - Prophetic Sunnah adhkar (`kind === 'hadith'`) and Ruqyah duas (`type === 'dua'`) ALWAYS
 *   play verified real human Sheikh MP3 recordings:
 *   1) Per-dhikr authentic recitation by Sheikh Hamad Al-Durayhim (Hisn al-Muslim official MP3s).
 *   2) Full-section continuous recitations by multiple real human Sheikhs (Mishary Alafasy default,
 *      Faris Abbad, Maher Al-Muaiqly, Idris Abkar, Nasser Al-Qatami, Saad Al-Ghamdi, etc.).
 * - Every played or downloaded real Sheikh MP3 is cached in Cache Storage
 *   (`wird-app-adhkar-ruqyah-audio-v1`) for 100% offline playback.
 */
import { ADHKAR_ITEMS, type AdhkarItem } from '../data/adhkarData';
import { RUQYAH_ITEMS, type RuqyahItem } from '../data/ruqyahData';
import { ALL_SURAHS } from '../data/quranMeta';
import {
  HISN_MUSLIM_SHEIKH_NAME_AR,
  REAL_ADHKAR_SHEIKH_VOICES,
  REAL_RUQYAH_SHEIKH_VOICES,
  getHisnMuslimAudioUrlForItemId,
  type RealAdhkarSheikhId,
  type RealRuqyahSheikhId,
} from '../data/adhkarRuqyahSheikhAudio';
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

export const ADHKAR_RUQYAH_DYNAMIC_CACHE = 'wird-app-adhkar-ruqyah-audio-v1';
export const ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT = 'wird:adhkar-ruqyah-offline-changed';
export const ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT = 'wird:adhkar-ruqyah-sheikh-changed';

const ADHKAR_SHEIKH_STORAGE_KEY = 'wird.adhkar.sheikhVoice.v1';
const RUQYAH_SHEIKH_STORAGE_KEY = 'wird.ruqyah.sheikhVoice.v1';

export function getSavedAdhkarSheikhId(): RealAdhkarSheikhId {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(ADHKAR_SHEIKH_STORAGE_KEY) : null;
    if (raw && REAL_ADHKAR_SHEIKH_VOICES.some(s => s.id === raw)) {
      return raw as RealAdhkarSheikhId;
    }
  } catch {
    // ignore storage errors
  }
  return 'alafasy';
}

export function saveAdhkarSheikhId(sheikhId: RealAdhkarSheikhId): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ADHKAR_SHEIKH_STORAGE_KEY, sheikhId);
    }
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT));
  }
}

export function getSavedRuqyahSheikhId(): RealRuqyahSheikhId {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(RUQYAH_SHEIKH_STORAGE_KEY) : null;
    if (raw && REAL_RUQYAH_SHEIKH_VOICES.some(s => s.id === raw)) {
      return raw as RealRuqyahSheikhId;
    }
  } catch {
    // ignore storage errors
  }
  return 'alafasy';
}

export function saveRuqyahSheikhId(sheikhId: RealRuqyahSheikhId): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(RUQYAH_SHEIKH_STORAGE_KEY, sheikhId);
    }
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT));
  }
}

export interface OfflineAudioTargets {
  sunnahUrls: string[];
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
  sourceKind: 'offline-cache' | 'remote-sheikh-mp3';
  remoteUrl: string;
  sheikhNameAr: string;
}

export interface AdhkarPlaylistTrack {
  trackId: string;
  itemId: string;
  itemTitle: string;
  kind: 'quran' | 'sunnah' | 'sheikh_full';
  surahNumber?: number;
  ayahNumber?: number;
  globalAyahNumber?: number;
  sheikhAudioUrl?: string;
  sheikhNameAr?: string;
}

export interface AdhkarPlaylistSnapshot {
  active: boolean;
  playing: boolean;
  paused: boolean;
  loading: boolean;
  mode: 'single' | 'category' | 'sheikh_full';
  playlistLabel: string;
  currentItemId: string | null;
  currentItemTitle: string;
  currentKind: 'quran' | 'sunnah' | 'sheikh_full' | null;
  currentSheikhNameAr: string;
  currentTrackIndex: number;
  totalTracks: number;
  currentTime: number;
  duration: number;
  isOfflinePlayback: boolean;
  playbackRate: number;
  errorMessage: string | null;
}

export function hasRealSheikhAudioForAdhkarItem(item: AdhkarItem): boolean {
  if (item.kind === 'quran') {
    return Boolean(item.surahNumber && item.startAyah && item.endAyah);
  }
  return Boolean(getHisnMuslimAudioUrlForItemId(item.id));
}

export function hasRealSheikhPerItemAudioForRuqyahDua(itemId: string): boolean {
  return Boolean(getHisnMuslimAudioUrlForItemId(itemId));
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
  const sunnahUrlSet = new Set<string>();
  const quranRanges: MemorizedAyahRange[] = [];
  const globalSet = new Set<number>();

  for (const item of items) {
    if (item.kind === 'quran' && item.surahNumber && item.startAyah && item.endAyah) {
      addGlobalAyahRange(item.surahNumber, item.startAyah, item.endAyah, quranRanges, globalSet);
    } else if (item.kind !== 'quran') {
      const mp3Url = getHisnMuslimAudioUrlForItemId(item.id);
      if (mp3Url) sunnahUrlSet.add(mp3Url);
    }
  }

  return {
    sunnahUrls: Array.from(sunnahUrlSet),
    quranRanges,
    uniqueGlobalAyahs: Array.from(globalSet),
  };
}

export function collectRuqyahOfflineAudioTargets(items: RuqyahItem[]): OfflineAudioTargets {
  const sunnahUrlSet = new Set<string>();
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
    } else if (item.type === 'dua') {
      const mp3Url = getHisnMuslimAudioUrlForItemId(item.id);
      if (mp3Url) sunnahUrlSet.add(mp3Url);
    }
  }

  return {
    sunnahUrls: Array.from(sunnahUrlSet),
    quranRanges,
    uniqueGlobalAyahs: Array.from(globalSet),
  };
}

export function collectAllAdhkarAndRuqyahOfflineTargets(): OfflineAudioTargets {
  const adhkar = collectAdhkarOfflineAudioTargets(ADHKAR_ITEMS);
  const ruqyah = collectRuqyahOfflineAudioTargets(RUQYAH_ITEMS);

  const sunnahSet = new Set<string>([...adhkar.sunnahUrls, ...ruqyah.sunnahUrls]);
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
    sunnahUrls: Array.from(sunnahSet),
    quranRanges: mergedRanges,
    uniqueGlobalAyahs: Array.from(globalSet),
  };
}

/**
 * Expands a list of Adhkar items into an ordered audio playlist that strictly routes
 * Quranic items to authentic human Qari ayahs and Prophetic Sunnah items to verified
 * real human Sheikh MP3s (Sheikh Hamad Al-Durayhim — Hisn al-Muslim). Zero AI voice.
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
    } else if (item.kind !== 'quran') {
      const mp3Url = getHisnMuslimAudioUrlForItemId(item.id);
      if (mp3Url) {
        tracks.push({
          trackId: `${item.id}:sheikh:${mp3Url}`,
          itemId: item.id,
          itemTitle: item.title,
          kind: 'sunnah',
          sheikhAudioUrl: mp3Url,
          sheikhNameAr: HISN_MUSLIM_SHEIKH_NAME_AR,
        });
      }
    }
  }
  return tracks;
}

function isValidAudioResponse(res: Response): boolean {
  if (!res.ok || res.status !== 200) return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.startsWith('audio/') || ct.includes('octet-stream');
}

function notifyOfflineReadinessChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT));
  }
}

/**
 * Resolves any verified real human Sheikh MP3 URL with Cache Storage offline-first priority.
 * If cached offline, returns an instant Blob ObjectURL; otherwise streams the verified HTTPS
 * MP3 directly (zero waiting for full file download on long Sheikh recordings!) while
 * caching shorter clips automatically in the background for offline use.
 */
export async function resolveRealSheikhMp3Source(
  remoteUrl: string,
  sheikhNameAr: string,
  opts?: { signal?: AbortSignal; autoCacheOnPlay?: boolean }
): Promise<ResolvedPropheticAudioSource> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(ADHKAR_RUQYAH_DYNAMIC_CACHE);
      const cached = await cache.match(remoteUrl);
      if (cached && isValidAudioResponse(cached)) {
        const blob = await cached.blob();
        if (blob.size > 256) {
          const objectUrl = URL.createObjectURL(blob);
          return {
            src: objectUrl,
            revoke: () => URL.revokeObjectURL(objectUrl),
            sourceKind: 'offline-cache',
            remoteUrl,
            sheikhNameAr,
          };
        }
      }
    } catch {
      // ignore Cache Storage errors
    }
  }

  // Opportunistic background cache for short per-dhikr Hisn al-Muslim clips
  if (opts?.autoCacheOnPlay && typeof caches !== 'undefined') {
    void fetch(remoteUrl, { mode: 'cors', credentials: 'omit' })
      .then(async res => {
        if (isValidAudioResponse(res)) {
          const cache = await caches.open(ADHKAR_RUQYAH_DYNAMIC_CACHE);
          await cache.put(remoteUrl, res.clone());
          notifyOfflineReadinessChanged();
        }
      })
      .catch(() => undefined);
  }

  return {
    src: remoteUrl,
    sourceKind: 'remote-sheikh-mp3',
    remoteUrl,
    sheikhNameAr,
  };
}

/**
 * Resolves playable authentic human Sheikh audio for an individual Prophetic dhikr or Ruqyah dua.
 * Strictly zero AI TTS fallback.
 */
export async function resolvePropheticDhikrPlaybackSource(
  itemId: string,
  signal?: AbortSignal
): Promise<ResolvedPropheticAudioSource> {
  const mp3Url = getHisnMuslimAudioUrlForItemId(itemId);
  if (!mp3Url) {
    throw new Error('لا يتوفر تسجيل منفرد بصوت شيخ لهذا الدعاء حالياً؛ يمكنك تشغيل تسجيل الشيخ الكامل من الأعلى.');
  }
  return resolveRealSheikhMp3Source(mp3Url, HISN_MUSLIM_SHEIKH_NAME_AR, {
    signal,
    autoCacheOnPlay: true,
  });
}

export async function isRealSheikhUrlCachedOffline(remoteUrl: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(ADHKAR_RUQYAH_DYNAMIC_CACHE);
    const hit = await cache.match(remoteUrl);
    return Boolean(hit && isValidAudioResponse(hit));
  } catch {
    return false;
  }
}

export async function downloadRealSheikhUrlToOfflineCache(
  remoteUrl: string,
  signal?: AbortSignal
): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(ADHKAR_RUQYAH_DYNAMIC_CACHE);
    const existing = await cache.match(remoteUrl);
    if (existing && isValidAudioResponse(existing)) return true;

    const res = await fetch(remoteUrl, { mode: 'cors', credentials: 'omit', signal });
    if (!isValidAudioResponse(res)) return false;
    await cache.put(remoteUrl, res.clone());
    notifyOfflineReadinessChanged();
    return true;
  } catch {
    return false;
  }
}

/**
 * Inspects how many of the given real-Sheikh Sunnah MP3 URLs are already persisted in
 * Cache Storage (`wird-app-adhkar-ruqyah-audio-v1`) for 100% offline playback.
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
    const cache = await caches.open(ADHKAR_RUQYAH_DYNAMIC_CACHE);
    const missingUrls: string[] = [];
    let cached = 0;

    await Promise.all(
      uniqueUrls.map(async url => {
        const hit = await cache.match(url);
        if (hit && isValidAudioResponse(hit)) {
          cached++;
        } else {
          missingUrls.push(url);
        }
      })
    );

    return { cached, total: uniqueUrls.length, missingUrls };
  } catch {
    return { cached: 0, total: uniqueUrls.length, missingUrls: uniqueUrls };
  }
}

/**
 * Computes combined offline readiness for BOTH Real-Sheikh Sunnah MP3s AND Quranic Qari ayahs.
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

/**
 * Downloads all missing verified real-Sheikh Sunnah MP3s into Cache Storage
 * (`wird-app-adhkar-ruqyah-audio-v1`) in parallel. Strictly zero AI TTS.
 */
export async function downloadSunnahUrlsToOfflineCache(
  sunnahUrls: string[],
  opts?: {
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

  const cache = await caches.open(ADHKAR_RUQYAH_DYNAMIC_CACHE);
  const { missingUrls, cached: alreadyCached } = await inspectSunnahUrlsOfflineStatus(uniqueUrls);
  let completed = alreadyCached;
  let cachedCount = alreadyCached;
  let failedCount = 0;

  opts?.onProgress?.(completed, uniqueUrls.length);
  if (missingUrls.length === 0) {
    return { cached: cachedCount, failed: 0, total: uniqueUrls.length };
  }

  let cursor = 0;
  const workerCount = Math.min(opts?.concurrency ?? 6, missingUrls.length);

  async function worker() {
    while (cursor < missingUrls.length) {
      if (opts?.signal?.aborted) return;
      const url = missingUrls[cursor++];
      if (!url) return;
      try {
        const res = await fetch(url, { mode: 'cors', credentials: 'omit', signal: opts?.signal });
        if (isValidAudioResponse(res)) {
          await cache.put(url, res.clone());
          cachedCount++;
        } else {
          failedCount++;
        }
      } catch {
        if (opts?.signal?.aborted) return;
        failedCount++;
      } finally {
        completed++;
        opts?.onProgress?.(Math.min(completed, uniqueUrls.length), uniqueUrls.length);
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  notifyOfflineReadinessChanged();
  return { cached: cachedCount, failed: failedCount, total: uniqueUrls.length };
}

/**
 * One-click full offline preparation for ANY scope (single Adhkar category, single Ruqyah
 * category, or ALL Adhkar & Ruqyah across the entire app):
 * 1. Persists every verified real human Sheikh MP3 clip into Cache Storage (`wird-app-adhkar-ruqyah-audio-v1`).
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

  emitProgress('sunnah');
  const sunnahResult = await downloadSunnahUrlsToOfflineCache(params.targets.sunnahUrls, {
    signal: params.signal,
    onProgress: done => {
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
 * Unified single-audio-element controller for Adhkar:
 * - Plays authentic human Qari ayahs for Quranic items,
 * - Plays verified real human Sheikh MP3s (Hisn al-Muslim) for individual Sunnah items,
 * - Plays full-section continuous real human Sheikh MP3s (Mishary Alafasy, Faris Abbad,
 *   Maher Al-Muaiqly, Idris Abkar, Nasser Al-Qatami, Muhammad Jibril, Salman Al-Otaibi).
 */
export class AdhkarAudioPlaylistController {
  private audio: HTMLAudioElement | null = null;
  private tracks: AdhkarPlaylistTrack[] = [];
  private currentIndex = -1;
  private reciterId: ReciterId = 'alafasy';
  private playbackRate = 1;
  private mode: 'single' | 'category' | 'sheikh_full' = 'single';
  private playlistLabel = '';
  private active = false;
  private playing = false;
  private paused = false;
  private loading = false;
  private currentTime = 0;
  private duration = 0;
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
    audio.addEventListener('timeupdate', () => {
      this.currentTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      this.emit();
    });
    audio.addEventListener('loadedmetadata', () => {
      this.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      this.emit();
    });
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
      this.errorMessage = 'تعذر تشغيل صوت الشيخ؛ تحقق من الاتصال أو حفظ القسم دون إنترنت.';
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
      currentSheikhNameAr:
        current?.sheikhNameAr ||
        (current?.kind === 'quran' ? 'تلاوة قرآنية معتمدة' : HISN_MUSLIM_SHEIKH_NAME_AR),
      currentTrackIndex: Math.max(0, this.currentIndex),
      totalTracks: this.tracks.length,
      currentTime: this.currentTime,
      duration: this.duration,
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

  public seekTo(seconds: number): void {
    if (!this.audio || !Number.isFinite(this.audio.duration) || this.audio.duration <= 0) return;
    const clamped = Math.max(0, Math.min(this.audio.duration, seconds));
    this.audio.currentTime = clamped;
    this.currentTime = clamped;
    this.emit();
  }

  public async playSheikhFullRecording(opts: {
    trackKey: string;
    mp3Url: string;
    titleAr: string;
    sheikhNameAr: string;
  }): Promise<void> {
    this.stop();
    this.tracks = [
      {
        trackId: `sheikh-full:${opts.trackKey}`,
        itemId: opts.trackKey,
        itemTitle: opts.titleAr,
        kind: 'sheikh_full',
        sheikhAudioUrl: opts.mp3Url,
        sheikhNameAr: opts.sheikhNameAr,
      },
    ];
    this.mode = 'sheikh_full';
    this.playlistLabel = opts.titleAr;
    this.active = true;
    this.errorMessage = null;

    globalAudioCoordinator.claimFocus('adhkar');
    await this.playTrackAt(0);
  }

  public async playItems(
    items: AdhkarItem[],
    opts: { mode: 'single' | 'category'; label: string; reciterId: ReciterId; startItemId?: string }
  ): Promise<boolean> {
    const builtTracks = buildAdhkarPlaylistTracks(items);
    if (builtTracks.length === 0) return false;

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
    return true;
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
    this.currentTime = 0;
    this.duration = 0;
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
    this.currentTime = 0;
    this.duration = 0;
    this.loading = true;
    this.playing = false;
    this.paused = false;
    this.errorMessage = null;
    this.emit();

    try {
      if (track.kind === 'quran' && track.surahNumber && track.ayahNumber && track.globalAyahNumber) {
        const approvedReciter = resolveApprovedOfflineReciterId(this.reciterId);
        const fallbackUrl = formatAyahAudioUrl(track.surahNumber, track.ayahNumber, this.reciterId);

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
      } else if (track.sheikhAudioUrl) {
        const resolved = await resolveRealSheikhMp3Source(
          track.sheikhAudioUrl,
          track.sheikhNameAr || HISN_MUSLIM_SHEIKH_NAME_AR,
          {
            signal: abort.signal,
            autoCacheOnPlay: track.kind === 'sunnah',
          }
        );
        if (seq !== this.requestSeq || abort.signal.aborted) {
          resolved.revoke?.();
          return;
        }
        this.activeRevoke = resolved.revoke ?? null;
        this.isOfflinePlayback = resolved.sourceKind === 'offline-cache';
        audio.src = resolved.src;
      } else {
        throw new Error('لا يتوفر تسجيل صوتي حقيقي لهذا الذكر حالياً.');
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
    } catch (err: unknown) {
      if (seq !== this.requestSeq || abort.signal.aborted) return;
      this.loading = false;
      this.playing = false;
      this.paused = false;
      this.errorMessage =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر تشغيل صوت الشيخ حالياً؛ تحقق من الاتصال أو حفظ القسم دون إنترنت.';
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
        artist:
          track.kind === 'quran'
            ? 'تلاوة قرآنية معتمدة'
            : track.sheikhNameAr || HISN_MUSLIM_SHEIKH_NAME_AR,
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
