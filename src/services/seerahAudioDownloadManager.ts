import {
  computeGlobalAyahNumber,
  resolveApprovedOfflineReciterId,
} from './audioService';
import { buildQuranAyahAudioUrl } from './ruqyahAudioService';
import { getSavedPreferredReciter } from './audioPreferences';
import {
  loadSeerahChapter,
  loadSeerahCharacter,
  type SeerahBookManifest,
  type SeerahChapterDocument,
  type SeerahCharacterDocument,
} from './seerahBookService';
import {
  SEERAH_AUDIO_CACHE_NAME,
  buildChapterAudioSegments,
  buildCharacterAudioSegments,
  buildSeerahQariAyahCacheUrl,
  buildSeerahSegmentCacheUrl,
  getSavedSeerahVoicePreset,
  isSeerahAutoCacheOnPlayEnabled,
  type SeerahAudioSegment,
} from './seerahAudioNarratorService';

export const SEERAH_AUDIO_DOWNLOADS_KEY = 'wird.seerah.audioDownloads.v1';

export type SeerahDownloadItemKind = 'chapter' | 'character';
export type SeerahDownloadStatus =
  | 'queued'
  | 'downloading'
  | 'retrying'
  | 'paused'
  | 'completed'
  | 'error';

export interface SeerahAudioDownloadRecord {
  itemKey: string; // `chapter:<id>` | `character:<id>`
  kind: SeerahDownloadItemKind;
  targetId: string;
  titleAr: string;
  subtitleAr?: string;
  voice: 'Charon' | 'Kore';
  source: 'manual' | 'auto_play';
  status: SeerahDownloadStatus;
  completedSegments: number;
  totalSegments: number;
  sequenceOrder?: number;
  enqueuedOrder?: number;
  retryCount?: number;
  maxRetries?: number;
  nextRetryAtMs?: number;
  lastAttemptMessage?: string;
  errorMessage?: string;
  fatalError?: boolean;
  updatedAtMs: number;
}

export interface SeerahAudioDownloadsSnapshot {
  items: SeerahAudioDownloadRecord[];
  activeCount: number;
  completedCount: number;
  pausedCount: number;
  errorCount: number;
  isQueuePaused: boolean;
  autoCacheOnPlay: boolean;
  activeItemKey: string | null;
  totalCompletedSegments: number;
  totalQueuedSegments: number;
}

export interface SeerahDownloadAdapters {
  loadChapter: (id: string) => Promise<SeerahChapterDocument>;
  loadCharacter: (id: string) => Promise<SeerahCharacterDocument | null>;
  downloadSegment: (
    seg: SeerahAudioSegment,
    voice: 'Charon' | 'Kore',
    signal: AbortSignal
  ) => Promise<boolean>;
  deleteCachedSegments: (segments: SeerahAudioSegment[], voice: 'Charon' | 'Kore') => Promise<void>;
  isSegmentCached?: (seg: SeerahAudioSegment, voice: 'Charon' | 'Kore') => Promise<boolean>;
  retryBaseDelayMs?: number;
  segmentDelayMs?: number;
  autoRecoveryDelayMs?: number;
  maxSegmentRetries?: number;
  maxItemRetryCycles?: number;
}

export class SeerahDownloadError extends Error {
  public readonly retryable: boolean;
  public readonly retryAfterMs?: number;
  public readonly statusCode?: number;
  public readonly code?: string;

  constructor(
    message: string,
    opts: { retryable: boolean; retryAfterMs?: number; statusCode?: number; code?: string }
  ) {
    super(message);
    this.name = 'SeerahDownloadError';
    this.retryable = opts.retryable;
    this.retryAfterMs = opts.retryAfterMs;
    this.statusCode = opts.statusCode;
    this.code = opts.code;
  }
}

const DEFAULT_REQUEST_TIMEOUT_MS = 32_000;
const DEFAULT_RETRY_BASE_DELAY_MS = 1_600;
const DEFAULT_SEGMENT_DELAY_MS = 750;
const DEFAULT_AUTO_RECOVERY_DELAY_MS = 25_000;
const DEFAULT_MAX_SEGMENT_RETRIES = 6;
const DEFAULT_MAX_RATE_LIMIT_WAITS = 24;
const DEFAULT_MAX_ITEM_RETRY_CYCLES = 5;
const MAX_RATE_LIMIT_WAIT_SEC = 65;

/**
 * Splits a long Arabic narration string cleanly near its midpoint on punctuation or a word
 * boundary so a timed-out segment can be synthesized in two fast halves and stitched seamlessly.
 */
export function splitArabicTextInHalf(text: string): [string, string] | null {
  const cleaned = text.trim();
  if (cleaned.length <= 140) return null;

  const mid = Math.floor(cleaned.length / 2);
  const windowStart = Math.max(30, Math.floor(cleaned.length * 0.25));
  const windowEnd = Math.min(cleaned.length - 30, Math.ceil(cleaned.length * 0.75));

  // Prefer punctuation boundary nearest midpoint
  let bestPunctIdx = -1;
  let bestPunctDist = Infinity;
  for (let i = windowStart; i <= windowEnd; i++) {
    const ch = cleaned[i];
    if (ch === '.' || ch === '؟' || ch === '!' || ch === '؛' || ch === '،' || ch === ':') {
      const dist = Math.abs(i - mid);
      if (dist < bestPunctDist) {
        bestPunctDist = dist;
        bestPunctIdx = i;
      }
    }
  }
  if (bestPunctIdx > 0) {
    const first = cleaned.slice(0, bestPunctIdx + 1).trim();
    const second = cleaned.slice(bestPunctIdx + 1).trim();
    if (first.length >= 16 && second.length >= 16) {
      return [first, second];
    }
  }

  // Fallback to whitespace boundary nearest midpoint
  let bestSpaceIdx = -1;
  let bestSpaceDist = Infinity;
  for (let i = windowStart; i <= windowEnd; i++) {
    if (cleaned[i] === ' ') {
      const dist = Math.abs(i - mid);
      if (dist < bestSpaceDist) {
        bestSpaceDist = dist;
        bestSpaceIdx = i;
      }
    }
  }
  if (bestSpaceIdx > 0) {
    const first = cleaned.slice(0, bestSpaceIdx).trim();
    const second = cleaned.slice(bestSpaceIdx + 1).trim();
    if (first.length >= 16 && second.length >= 16) {
      return [first, second];
    }
  }

  return null;
}

/**
 * Concatenates multiple PCM RIFF/WAVE audio buffers of the same format into a single
 * standards-compliant WAV buffer by stripping the 44-byte RIFF header from clips 2..N
 * and updating the RIFF chunk size (bytes 4..7) and `data` subchunk size (bytes 40..43).
 */
export function concatWavBuffers(buffers: ArrayBuffer[]): ArrayBuffer {
  if (buffers.length === 0) return new ArrayBuffer(0);
  if (buffers.length === 1) return buffers[0];

  const findDataChunk = (buf: ArrayBuffer): { dataOffset: number; dataSize: number } | null => {
    if (buf.byteLength < 44) return null;
    const view = new DataView(buf);
    // Check "RIFF" (0x52494646) and "WAVE" (0x57415645)
    if (view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) {
      return null;
    }
    let offset = 12;
    while (offset + 8 <= buf.byteLength) {
      const chunkId = view.getUint32(offset, false);
      const chunkSize = view.getUint32(offset + 4, true);
      if (chunkId === 0x64617461) {
        // "data"
        const available = Math.min(chunkSize, buf.byteLength - (offset + 8));
        return { dataOffset: offset + 8, dataSize: Math.max(0, available) };
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
    return null;
  };

  const firstChunk = findDataChunk(buffers[0]);
  if (!firstChunk) {
    // Non-WAV container fallback: return first buffer untouched
    return buffers[0];
  }

  const headerSize = firstChunk.dataOffset;
  const pcmSlices: Uint8Array[] = [];
  let totalPcmBytes = 0;

  for (const buf of buffers) {
    const info = findDataChunk(buf);
    if (!info) return buffers[0];
    const slice = new Uint8Array(buf, info.dataOffset, info.dataSize);
    pcmSlices.push(slice);
    totalPcmBytes += slice.byteLength;
  }

  const out = new ArrayBuffer(headerSize + totalPcmBytes);
  const outBytes = new Uint8Array(out);
  // Copy original RIFF + fmt header verbatim
  outBytes.set(new Uint8Array(buffers[0], 0, headerSize), 0);

  let writePos = headerSize;
  for (const slice of pcmSlices) {
    outBytes.set(slice, writePos);
    writePos += slice.byteLength;
  }

  const outView = new DataView(out);
  // Update RIFF chunk size (file size - 8)
  outView.setUint32(4, headerSize + totalPcmBytes - 8, true);
  // Update `data` subchunk size (4 bytes immediately before dataOffset)
  outView.setUint32(headerSize - 4, totalPcmBytes, true);

  return out;
}

function inferSequenceOrder(kind: SeerahDownloadItemKind, targetId: string): number | undefined {
  if (kind === 'chapter') {
    const match = /^ch-(\d+)$/.exec(targetId);
    if (match) return Number(match[1]);
  }
  return undefined;
}

function compareQueueOrder(a: SeerahAudioDownloadRecord, b: SeerahAudioDownloadRecord): number {
  const seqA = typeof a.sequenceOrder === 'number' ? a.sequenceOrder : Number.MAX_SAFE_INTEGER;
  const seqB = typeof b.sequenceOrder === 'number' ? b.sequenceOrder : Number.MAX_SAFE_INTEGER;
  if (seqA !== seqB) return seqA - seqB;

  const enqA = typeof a.enqueuedOrder === 'number' ? a.enqueuedOrder : Number.MAX_SAFE_INTEGER;
  const enqB = typeof b.enqueuedOrder === 'number' ? b.enqueuedOrder : Number.MAX_SAFE_INTEGER;
  if (enqA !== enqB) return enqA - enqB;

  return a.updatedAtMs - b.updatedAtMs;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function sleepAbortable(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  if (ms <= 0) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function waitForOnlineAbortable(signal: AbortSignal, maxWaitMs = 15_000): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  if (!isBrowserOffline() || typeof window === 'undefined') return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener('online', onOnline);
      signal.removeEventListener('abort', onAbort);
    };
    const onOnline = () => {
      cleanup();
      resolve(true);
    };
    const onAbort = () => {
      cleanup();
      resolve(false);
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve(!signal.aborted);
    }, maxWaitMs);

    window.addEventListener('online', onOnline, { once: true });
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function createLinkedTimeoutSignal(
  outerSignal: AbortSignal,
  timeoutMs: number
): { signal: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  const inner = new AbortController();
  let timedOut = false;

  const onOuterAbort = () => inner.abort();
  if (outerSignal.aborted) {
    inner.abort();
  } else {
    outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    inner.abort();
  }, timeoutMs);

  return {
    signal: inner.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      outerSignal.removeEventListener('abort', onOuterAbort);
    },
  };
}

async function defaultIsSegmentCached(
  seg: SeerahAudioSegment,
  voice: 'Charon' | 'Kore'
): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(SEERAH_AUDIO_CACHE_NAME);
    if (seg.kind === 'quran_ayahs') {
      const surah = seg.surahNumber ?? 1;
      const start = seg.startAyah ?? 1;
      const end = seg.endAyah ?? start;
      const reciter = getSavedPreferredReciter();
      const approvedReciter = resolveApprovedOfflineReciterId(reciter);
      if (!approvedReciter) {
        // Stream-only unlicensed reciters are never cached offline per WIRD licensing boundary.
        return true;
      }
      for (let ayah = start; ayah <= end; ayah++) {
        const globalAyah = computeGlobalAyahNumber(surah, ayah);
        const hit = await cache.match(buildSeerahQariAyahCacheUrl(reciter, globalAyah));
        if (!hit) return false;
      }
      return true;
    }
    if (!seg.spokenText) return true;
    const hit = await cache.match(buildSeerahSegmentCacheUrl(voice, seg.spokenText));
    return Boolean(hit);
  } catch {
    return false;
  }
}

async function fetchAyahBlobWithProxyFallback(
  surah: number,
  ayah: number,
  reciter: Parameters<typeof resolveApprovedOfflineReciterId>[0],
  signal: AbortSignal
): Promise<{ blob: Blob; contentType: string } | null> {
  const globalAyah = computeGlobalAyahNumber(surah, ayah);
  const approvedReciter = resolveApprovedOfflineReciterId(reciter);
  if (!approvedReciter) {
    return null;
  }
  const proxyUrl = `/api/quran-audio?type=ayah&reciter=${encodeURIComponent(approvedReciter)}&ayah=${globalAyah}`;
  const directUrl = buildQuranAyahAudioUrl(approvedReciter, globalAyah);

  for (const candidateUrl of [proxyUrl, directUrl]) {
    if (signal.aborted) return null;
    const linked = createLinkedTimeoutSignal(signal, 18_000);
    try {
      const res = await fetch(candidateUrl, { signal: linked.signal });
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || 'audio/mpeg';
      if (!contentType.startsWith('audio/') && !contentType.includes('octet-stream')) continue;
      const blob = await res.blob();
      if (blob.size > 128) {
        return { blob, contentType };
      }
    } catch {
      // Try next candidate URL
    } finally {
      linked.cleanup();
    }
  }
  return null;
}

async function fetchSingleTtsAudio(
  spokenText: string,
  voice: 'Charon' | 'Kore',
  signal: AbortSignal
): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  const linked = createLinkedTimeoutSignal(signal, DEFAULT_REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch('/api/seerah-tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: spokenText, voice }),
      signal: linked.signal,
    });

    if (!res.ok) {
      let errorCode: string | undefined;
      let retryAfterSeconds: number | undefined;

      const retryAfterHeader = res.headers.get('retry-after');
      if (retryAfterHeader) {
        const parsed = Number(retryAfterHeader);
        if (Number.isFinite(parsed) && parsed > 0) {
          retryAfterSeconds = parsed;
        }
      }

      try {
        const payload = (await res.json()) as {
          code?: string;
          retryAfterSeconds?: number;
        };
        if (typeof payload?.code === 'string') errorCode = payload.code;
        if (typeof payload?.retryAfterSeconds === 'number' && payload.retryAfterSeconds > 0) {
          retryAfterSeconds = payload.retryAfterSeconds;
        }
      } catch {
        // Non-JSON error body
      }

      if (res.status === 503 && errorCode === 'TTS_KEY_MISSING') {
        throw new SeerahDownloadError(
          'خدمة الصوت العصبي السحابي غير مفعّلة حالياً؛ يمكنك الاستماع بالصوت المحلي أوفلاين.',
          { retryable: false, statusCode: 503, code: 'TTS_KEY_MISSING' }
        );
      }

      if (res.status === 429) {
        const waitSec = Math.max(4, Math.min(MAX_RATE_LIMIT_WAIT_SEC, retryAfterSeconds ?? 15));
        throw new SeerahDownloadError(
          `تهدئة مؤقتة لطلبات الصوت — جارٍ المتابعة تلقائياً خلال ${waitSec} ث…`,
          {
            retryable: true,
            retryAfterMs: waitSec * 1000,
            statusCode: 429,
            code: 'RATE_LIMITED',
          }
        );
      }

      if (res.status >= 400 && res.status < 500 && res.status !== 408) {
        throw new SeerahDownloadError(
          'تعذر تجهيز هذا المقطع الصوتي من الخادم.',
          { retryable: false, statusCode: res.status }
        );
      }

      throw new SeerahDownloadError(
        'تعذر الوصول المؤقت لخادم الصوت — جارٍ إعادة المحاولة تلقائياً…',
        { retryable: true, statusCode: res.status, code: res.status === 504 ? 'TIMEOUT' : undefined }
      );
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.startsWith('audio/')) {
      throw new SeerahDownloadError('استجابة غير صوتية مؤقتة — جارٍ إعادة المحاولة…', {
        retryable: true,
      });
    }

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength < 128) {
      throw new SeerahDownloadError('ملف صوتي غير مكتمل — جارٍ إعادة المحاولة…', {
        retryable: true,
      });
    }

    return { buffer, contentType };
  } catch (err) {
    if (err instanceof SeerahDownloadError) throw err;
    if (linked.didTimeout()) {
      throw new SeerahDownloadError('تأخر استجابة خادم الصوت — جارٍ إعادة المحاولة تلقائياً…', {
        retryable: true,
        statusCode: 504,
        code: 'TIMEOUT',
      });
    }
    throw new SeerahDownloadError(
      'انقطع الاتصال مؤقتاً أثناء التحميل — جارٍ إعادة المحاولة تلقائياً…',
      { retryable: true, code: 'NETWORK' }
    );
  } finally {
    linked.cleanup();
  }
}

export async function fetchTtsWithTimeoutSplitFallback(
  spokenText: string,
  voice: 'Charon' | 'Kore',
  signal: AbortSignal,
  fetcher: (
    text: string,
    v: 'Charon' | 'Kore',
    sig: AbortSignal
  ) => Promise<{ buffer: ArrayBuffer; contentType: string }> = fetchSingleTtsAudio
): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  try {
    return await fetcher(spokenText, voice, signal);
  } catch (err) {
    if (signal.aborted) throw err;
    const isTimeoutOr504 =
      err instanceof SeerahDownloadError &&
      (err.code === 'TIMEOUT' || err.statusCode === 504);
    const halves = isTimeoutOr504 ? splitArabicTextInHalf(spokenText) : null;
    if (!halves) throw err;

    const first = await fetcher(halves[0], voice, signal);
    if (signal.aborted) throw err;
    const second = await fetcher(halves[1], voice, signal);
    const stitched = concatWavBuffers([first.buffer, second.buffer]);
    return { buffer: stitched, contentType: first.contentType };
  }
}

async function defaultDownloadSegment(
  seg: SeerahAudioSegment,
  voice: 'Charon' | 'Kore',
  signal: AbortSignal
): Promise<boolean> {
  if (signal.aborted) return false;

  if (seg.kind === 'quran_ayahs') {
    const surah = seg.surahNumber ?? 1;
    const start = seg.startAyah ?? 1;
    const end = seg.endAyah ?? start;
    const reciter = getSavedPreferredReciter();

    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(SEERAH_AUDIO_CACHE_NAME);
        for (let ayah = start; ayah <= end; ayah++) {
          if (signal.aborted) return false;
          const globalAyah = computeGlobalAyahNumber(surah, ayah);
          const cacheKey = buildSeerahQariAyahCacheUrl(reciter, globalAyah);
          const existing = await cache.match(cacheKey);
          if (existing) continue;

          const fetched = await fetchAyahBlobWithProxyFallback(surah, ayah, reciter, signal);
          if (fetched) {
            await cache.put(
              cacheKey,
              new Response(fetched.blob, { headers: { 'Content-Type': fetched.contentType } })
            );
          }
        }
      } catch {
        // Interleaved Quran ayahs are cached best-effort so narration never stalls
      }
    }
    return true;
  }

  if (!seg.spokenText) return true;
  const cacheUrl = buildSeerahSegmentCacheUrl(voice, seg.spokenText);

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(SEERAH_AUDIO_CACHE_NAME);
      const hit = await cache.match(cacheUrl);
      if (hit) return true;
    } catch {
      // ignore cache read error
    }
  }

  try {
    const { buffer, contentType } = await fetchTtsWithTimeoutSplitFallback(
      seg.spokenText,
      voice,
      signal
    );

    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(SEERAH_AUDIO_CACHE_NAME);
        await cache.put(
          cacheUrl,
          new Response(buffer.slice(0), { headers: { 'Content-Type': contentType } })
        );
      } catch (cacheErr: any) {
        if (cacheErr?.name === 'QuotaExceededError') {
          throw new SeerahDownloadError(
            'مساحة التخزين في المتصفح ممتلئة — يرجى حذف بعض الفصول المحمّلة سابقاً لإتاحة مساحة.',
            { retryable: false, code: 'QUOTA_EXCEEDED' }
          );
        }
        throw cacheErr;
      }
    }
    return true;
  } catch (err) {
    if (signal.aborted) return false;
    if (err instanceof SeerahDownloadError) throw err;
    throw new SeerahDownloadError(
      'انقطع الاتصال مؤقتاً أثناء التحميل — جارٍ إعادة المحاولة تلقائياً…',
      { retryable: true, code: 'NETWORK' }
    );
  }
}

async function defaultDeleteCachedSegments(
  segments: SeerahAudioSegment[],
  voice: 'Charon' | 'Kore'
): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(SEERAH_AUDIO_CACHE_NAME);
    const reciter = getSavedPreferredReciter();
    for (const seg of segments) {
      if (seg.kind === 'quran_ayahs') {
        const surah = seg.surahNumber ?? 1;
        const start = seg.startAyah ?? 1;
        const end = seg.endAyah ?? start;
        for (let ayah = start; ayah <= end; ayah++) {
          const globalAyah = computeGlobalAyahNumber(surah, ayah);
          await cache.delete(buildSeerahQariAyahCacheUrl(reciter, globalAyah));
        }
      } else if (seg.spokenText) {
        await cache.delete(buildSeerahSegmentCacheUrl('Charon', seg.spokenText));
        await cache.delete(buildSeerahSegmentCacheUrl('Kore', seg.spokenText));
        await cache.delete(buildSeerahSegmentCacheUrl(voice, seg.spokenText));
      }
    }
  } catch {
    // ignore cleanup errors
  }
}

function readPersistedRecords(): SeerahAudioDownloadRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(SEERAH_AUDIO_DOWNLOADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (r): r is SeerahAudioDownloadRecord =>
          Boolean(
            r &&
              typeof r === 'object' &&
              typeof r.itemKey === 'string' &&
              (r.kind === 'chapter' || r.kind === 'character') &&
              typeof r.targetId === 'string' &&
              typeof r.titleAr === 'string'
          )
      )
      .slice(0, 120)
      .map((r, index) => ({
        ...r,
        sequenceOrder:
          typeof r.sequenceOrder === 'number'
            ? r.sequenceOrder
            : inferSequenceOrder(r.kind, r.targetId),
        enqueuedOrder: typeof r.enqueuedOrder === 'number' ? r.enqueuedOrder : index + 1,
        // Any previously mid-flight 'downloading' or 'retrying' item resumes automatically after reload
        status: r.status === 'downloading' || r.status === 'retrying' ? 'queued' : r.status,
        retryCount: 0,
        nextRetryAtMs: undefined,
        lastAttemptMessage: undefined,
      }));
  } catch {
    return [];
  }
}

export class SeerahAudioDownloadManager {
  private records = new Map<string, SeerahAudioDownloadRecord>();
  private prebuiltSegments = new Map<string, SeerahAudioSegment[]>();
  private listeners = new Set<(snapshot: SeerahAudioDownloadsSnapshot) => void>();
  private isProcessing = false;
  private isQueuePaused = false;
  private activeItemKey: string | null = null;
  private activeAbort: AbortController | null = null;
  private hydratedFromStorage = false;
  private orderCounter = 0;
  private bootTimer: ReturnType<typeof setTimeout> | null = null;
  private autoRecoveryTimer: ReturnType<typeof setTimeout> | null = null;
  private autoRecoveryAttempts = 0;
  private wakeLockSentinel: { release?: () => Promise<void> } | null = null;
  private adapters: SeerahDownloadAdapters = {
    loadChapter: loadSeerahChapter,
    loadCharacter: loadSeerahCharacter,
    downloadSegment: defaultDownloadSegment,
    deleteCachedSegments: defaultDeleteCachedSegments,
    isSegmentCached: defaultIsSegmentCached,
    retryBaseDelayMs: DEFAULT_RETRY_BASE_DELAY_MS,
    segmentDelayMs: DEFAULT_SEGMENT_DELAY_MS,
    autoRecoveryDelayMs: DEFAULT_AUTO_RECOVERY_DELAY_MS,
    maxSegmentRetries: DEFAULT_MAX_SEGMENT_RETRIES,
    maxItemRetryCycles: DEFAULT_MAX_ITEM_RETRY_CYCLES,
  };

  constructor() {
    this.ensureHydrated();
    if (typeof window !== 'undefined') {
      window.addEventListener('wird:seerah-auto-cache-changed', () => {
        this.emit();
      });
      window.addEventListener('online', () => {
        this.autoRecoveryAttempts = 0;
        void this.resumeInterruptedOnReconnect();
      });
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            if (this.isProcessing && !this.isQueuePaused) {
              void this.acquireWakeLock();
            }
            void this.resumeInterruptedOnReconnect();
          }
        });
      }
      // Gently auto-resume any unfinished queued chapters after boot if online
      this.bootTimer = setTimeout(() => {
        this.bootTimer = null;
        if (!isBrowserOffline() && !this.isQueuePaused) {
          const hasQueued = Array.from(this.records.values()).some(
            (r) => r.status === 'queued' || (r.status === 'error' && !r.fatalError)
          );
          if (hasQueued) {
            void this.resumeInterruptedOnReconnect();
          }
        }
      }, 1500);
    }
  }

  public configureForTesting(overrides?: Partial<SeerahDownloadAdapters>): void {
    if (this.bootTimer) {
      clearTimeout(this.bootTimer);
      this.bootTimer = null;
    }
    this.clearAutoRecoveryTimer();
    this.autoRecoveryAttempts = 0;
    this.activeAbort?.abort();
    this.activeAbort = null;
    this.activeItemKey = null;
    this.isProcessing = false;
    this.isQueuePaused = false;
    this.records.clear();
    this.prebuiltSegments.clear();
    this.hydratedFromStorage = false;
    this.orderCounter = 0;
    this.adapters = {
      loadChapter: loadSeerahChapter,
      loadCharacter: loadSeerahCharacter,
      downloadSegment: defaultDownloadSegment,
      deleteCachedSegments: defaultDeleteCachedSegments,
      isSegmentCached: undefined,
      retryBaseDelayMs: 5,
      segmentDelayMs: 0,
      autoRecoveryDelayMs: 30,
      maxSegmentRetries: DEFAULT_MAX_SEGMENT_RETRIES,
      maxItemRetryCycles: DEFAULT_MAX_ITEM_RETRY_CYCLES,
      ...overrides,
    };
    this.ensureHydrated();
  }

  private clearAutoRecoveryTimer(): void {
    if (this.autoRecoveryTimer) {
      clearTimeout(this.autoRecoveryTimer);
      this.autoRecoveryTimer = null;
    }
  }

  private async acquireWakeLock(): Promise<void> {
    if (this.wakeLockSentinel) return;
    try {
      const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
      if (nav?.wakeLock && typeof nav.wakeLock.request === 'function') {
        this.wakeLockSentinel = await nav.wakeLock.request('screen');
      }
    } catch {
      // Wake Lock is a best-effort mobile enhancement; ignore if denied or unsupported
    }
  }

  private async releaseWakeLock(): Promise<void> {
    const sentinel = this.wakeLockSentinel;
    this.wakeLockSentinel = null;
    try {
      await sentinel?.release?.();
    } catch {
      // ignore release errors
    }
  }

  private scheduleAutoRecoveryIfNeeded(): void {
    if (this.isQueuePaused || this.autoRecoveryTimer) return;
    const retryableErrors = Array.from(this.records.values()).filter(
      (r) => r.status === 'error' && !r.fatalError
    );
    if (retryableErrors.length === 0) {
      this.autoRecoveryAttempts = 0;
      return;
    }

    const baseRecoveryMs = this.adapters.autoRecoveryDelayMs ?? DEFAULT_AUTO_RECOVERY_DELAY_MS;
    if (baseRecoveryMs <= 0) return;

    const multiplier = Math.min(4, Math.pow(1.8, this.autoRecoveryAttempts));
    const delayMs = Math.round(baseRecoveryMs * multiplier);
    const nextRetryAtMs = Date.now() + delayMs;
    this.autoRecoveryAttempts = Math.min(this.autoRecoveryAttempts + 1, 6);

    for (const rec of retryableErrors) {
      this.records.set(rec.itemKey, {
        ...rec,
        nextRetryAtMs,
        lastAttemptMessage: `ستُعاد المحاولة تلقائياً خلال ${Math.max(1, Math.round(delayMs / 1000))} ث…`,
      });
    }
    this.emit();

    this.autoRecoveryTimer = setTimeout(() => {
      this.autoRecoveryTimer = null;
      if (this.isQueuePaused) return;
      void this.resumeInterruptedOnReconnect();
    }, delayMs);
  }

  private ensureHydrated(): void {
    if (this.hydratedFromStorage) return;
    this.hydratedFromStorage = true;
    for (const rec of readPersistedRecords()) {
      this.records.set(rec.itemKey, rec);
      if (typeof rec.enqueuedOrder === 'number' && rec.enqueuedOrder > this.orderCounter) {
        this.orderCounter = rec.enqueuedOrder;
      }
    }
  }

  private persist(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const arr = Array.from(this.records.values())
        .sort(compareQueueOrder)
        .slice(0, 120);
      localStorage.setItem(SEERAH_AUDIO_DOWNLOADS_KEY, JSON.stringify(arr));
    } catch {
      // ignore storage errors
    }
  }

  public getSnapshot(): SeerahAudioDownloadsSnapshot {
    this.ensureHydrated();
    const orderWeight = (s: SeerahDownloadStatus): number => {
      if (s === 'downloading' || s === 'retrying') return 0;
      if (s === 'queued') return 1;
      if (s === 'paused') return 2;
      if (s === 'error') return 3;
      return 4;
    };

    const items = Array.from(this.records.values()).sort((a, b) => {
      const diff = orderWeight(a.status) - orderWeight(b.status);
      return diff !== 0 ? diff : compareQueueOrder(a, b);
    });

    let activeCount = 0;
    let completedCount = 0;
    let pausedCount = 0;
    let errorCount = 0;
    let totalCompletedSegments = 0;
    let totalQueuedSegments = 0;

    for (const item of items) {
      if (item.status === 'downloading' || item.status === 'retrying' || item.status === 'queued') {
        activeCount++;
        totalCompletedSegments += item.completedSegments;
        totalQueuedSegments += item.totalSegments;
      } else if (item.status === 'completed') {
        completedCount++;
      } else if (item.status === 'paused') {
        pausedCount++;
      } else if (item.status === 'error') {
        errorCount++;
      }
    }

    return {
      items,
      activeCount,
      completedCount,
      pausedCount,
      errorCount,
      isQueuePaused: this.isQueuePaused,
      autoCacheOnPlay: isSeerahAutoCacheOnPlayEnabled(),
      activeItemKey: this.activeItemKey,
      totalCompletedSegments,
      totalQueuedSegments,
    };
  }

  public getItemStatus(kind: SeerahDownloadItemKind, targetId: string): SeerahAudioDownloadRecord | undefined {
    this.ensureHydrated();
    return this.records.get(`${kind}:${targetId}`);
  }

  public getQueuePosition(itemKey: string): number | null {
    const snap = this.getSnapshot();
    const orderedActive = snap.items.filter(
      (i) => i.status === 'downloading' || i.status === 'retrying' || i.status === 'queued'
    );
    const idx = orderedActive.findIndex((i) => i.itemKey === itemKey);
    return idx >= 0 ? idx + 1 : null;
  }

  public subscribe(listener: (snapshot: SeerahAudioDownloadsSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private resolveActiveVoice(): 'Charon' | 'Kore' {
    const saved = getSavedSeerahVoicePreset();
    return saved === 'Kore' ? 'Kore' : 'Charon';
  }

  public enqueueDirectItem(params: {
    kind: SeerahDownloadItemKind;
    targetId: string;
    titleAr: string;
    subtitleAr?: string;
    segments?: SeerahAudioSegment[];
    source?: 'manual' | 'auto_play';
    sequenceOrder?: number;
    deferPump?: boolean;
  }): SeerahAudioDownloadRecord | null {
    this.ensureHydrated();
    const source = params.source || 'manual';
    if (source === 'auto_play' && !isSeerahAutoCacheOnPlayEnabled()) {
      return null;
    }

    const itemKey = `${params.kind}:${params.targetId}`;
    if (params.segments && params.segments.length > 0) {
      this.prebuiltSegments.set(itemKey, params.segments);
    }

    const resolvedSeqOrder =
      typeof params.sequenceOrder === 'number'
        ? params.sequenceOrder
        : inferSequenceOrder(params.kind, params.targetId);

    const existing = this.records.get(itemKey);
    if (
      existing &&
      (existing.status === 'completed' ||
        existing.status === 'downloading' ||
        existing.status === 'retrying' ||
        existing.status === 'queued')
    ) {
      if (resolvedSeqOrder !== undefined && existing.sequenceOrder === undefined) {
        const updated = { ...existing, sequenceOrder: resolvedSeqOrder };
        this.records.set(itemKey, updated);
        this.persist();
        return updated;
      }
      return existing;
    }

    const voice = this.resolveActiveVoice();
    const record: SeerahAudioDownloadRecord = {
      itemKey,
      kind: params.kind,
      targetId: params.targetId,
      titleAr: params.titleAr,
      subtitleAr: params.subtitleAr,
      voice,
      source,
      status: this.isQueuePaused && source !== 'manual' ? 'paused' : 'queued',
      completedSegments: existing?.completedSegments || 0,
      totalSegments: params.segments?.length || existing?.totalSegments || 0,
      sequenceOrder: resolvedSeqOrder ?? existing?.sequenceOrder,
      enqueuedOrder: existing?.enqueuedOrder ?? ++this.orderCounter,
      retryCount: 0,
      maxRetries: this.adapters.maxSegmentRetries ?? DEFAULT_MAX_SEGMENT_RETRIES,
      nextRetryAtMs: undefined,
      lastAttemptMessage: undefined,
      errorMessage: undefined,
      fatalError: false,
      updatedAtMs: Date.now(),
    };

    if (source === 'manual' && this.isQueuePaused) {
      this.isQueuePaused = false;
    }

    this.records.set(itemKey, record);
    this.persist();
    this.emit();
    if (!params.deferPump) {
      void this.pumpQueue();
    }
    return record;
  }

  /**
   * Enqueues multiple chapters strictly sorted in canonical ascending book order (1 → 2 → 3 ...).
   * Chapters always download sequentially one after another without concurrency.
   */
  public enqueueChapters(
    chapterIds: string[],
    manifest: SeerahBookManifest,
    source: 'manual' | 'auto_play' = 'manual'
  ): number {
    this.ensureHydrated();
    const chapterMap = new Map(manifest.chapters.map((c) => [c.id, c]));
    const uniqueSorted = [...new Set(chapterIds)]
      .map((id) => chapterMap.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .sort((a, b) => a.order - b.order);

    let added = 0;
    for (const meta of uniqueSorted) {
      const existing = this.records.get(`chapter:${meta.id}`);
      const alreadyActiveOrDone =
        existing &&
        (existing.status === 'completed' ||
          existing.status === 'downloading' ||
          existing.status === 'retrying' ||
          existing.status === 'queued');

      const res = this.enqueueDirectItem({
        kind: 'chapter',
        targetId: meta.id,
        titleAr: `الفصل ${meta.order}: ${meta.title}`,
        subtitleAr: meta.periodLabel,
        sequenceOrder: meta.order,
        source,
        deferPump: true,
      });
      if (res && !alreadyActiveOrDone) added++;
    }

    if (uniqueSorted.length > 0) {
      this.persist();
      this.emit();
      void this.pumpQueue();
    }
    return added;
  }

  /**
   * Enqueues multiple characters strictly sorted in ascending directory order.
   */
  public enqueueCharacters(
    characterIds: string[],
    manifest: SeerahBookManifest,
    source: 'manual' | 'auto_play' = 'manual'
  ): number {
    this.ensureHydrated();
    const charMap = new Map(manifest.characters.map((c) => [c.id, c]));
    const uniqueSorted = [...new Set(characterIds)]
      .map((id) => charMap.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .sort((a, b) => a.order - b.order);

    let added = 0;
    for (const meta of uniqueSorted) {
      const existing = this.records.get(`character:${meta.id}`);
      const alreadyActiveOrDone =
        existing &&
        (existing.status === 'completed' ||
          existing.status === 'downloading' ||
          existing.status === 'retrying' ||
          existing.status === 'queued');

      const res = this.enqueueDirectItem({
        kind: 'character',
        targetId: meta.id,
        titleAr: meta.name,
        subtitleAr: meta.epithet,
        sequenceOrder: 1000 + meta.order,
        source,
        deferPump: true,
      });
      if (res && !alreadyActiveOrDone) added++;
    }

    if (uniqueSorted.length > 0) {
      this.persist();
      this.emit();
      void this.pumpQueue();
    }
    return added;
  }

  public pauseQueue(): void {
    this.isQueuePaused = true;
    this.clearAutoRecoveryTimer();
    this.activeAbort?.abort();
    for (const [key, rec] of this.records.entries()) {
      if (rec.status === 'downloading' || rec.status === 'retrying' || rec.status === 'queued') {
        this.records.set(key, {
          ...rec,
          status: 'paused',
          nextRetryAtMs: undefined,
          lastAttemptMessage: undefined,
          updatedAtMs: Date.now(),
        });
      }
    }
    this.persist();
    this.emit();
  }

  public resumeQueue(): void {
    this.isQueuePaused = false;
    this.clearAutoRecoveryTimer();
    this.autoRecoveryAttempts = 0;
    for (const [key, rec] of this.records.entries()) {
      if (rec.status === 'paused' || rec.status === 'error') {
        this.records.set(key, {
          ...rec,
          status: 'queued',
          retryCount: 0,
          nextRetryAtMs: undefined,
          lastAttemptMessage: undefined,
          errorMessage: undefined,
          fatalError: false,
          updatedAtMs: Date.now(),
        });
      }
    }
    this.persist();
    this.emit();
    void this.pumpQueue();
  }

  /**
   * Called automatically on `online` reconnect or runtime coordinator resume.
   * Respects explicit user pause and fatal config errors.
   */
  public resumeInterruptedOnReconnect(): number {
    this.ensureHydrated();
    if (this.isQueuePaused || isBrowserOffline()) return 0;

    let resumed = 0;
    for (const [key, rec] of this.records.entries()) {
      if (rec.status === 'error' && !rec.fatalError) {
        this.records.set(key, {
          ...rec,
          status: 'queued',
          retryCount: 0,
          nextRetryAtMs: undefined,
          lastAttemptMessage: 'عاد الاتصال — جارٍ استئناف التحميل تلقائياً…',
          errorMessage: undefined,
          updatedAtMs: Date.now(),
        });
        resumed++;
      } else if (rec.status === 'queued') {
        resumed++;
      }
    }

    if (resumed > 0) {
      this.persist();
      this.emit();
      void this.pumpQueue();
    }
    return resumed;
  }

  public retryItem(itemKey: string): void {
    const rec = this.records.get(itemKey);
    if (!rec) return;
    this.isQueuePaused = false;
    this.records.set(itemKey, {
      ...rec,
      status: 'queued',
      retryCount: 0,
      nextRetryAtMs: undefined,
      lastAttemptMessage: undefined,
      errorMessage: undefined,
      fatalError: false,
      updatedAtMs: Date.now(),
    });
    this.persist();
    this.emit();
    void this.pumpQueue();
  }

  public async cancelOrRemoveItem(itemKey: string): Promise<void> {
    const rec = this.records.get(itemKey);
    if (!rec) return;
    if (this.activeItemKey === itemKey) {
      this.activeAbort?.abort();
    }
    const knownSegments = this.prebuiltSegments.get(itemKey);
    this.records.delete(itemKey);
    this.prebuiltSegments.delete(itemKey);
    this.persist();
    this.emit();

    try {
      let segments = knownSegments;
      if (!segments && rec.status === 'completed') {
        if (rec.kind === 'chapter') {
          const doc = await this.adapters.loadChapter(rec.targetId);
          segments = buildChapterAudioSegments(doc);
        } else {
          const doc = await this.adapters.loadCharacter(rec.targetId);
          if (doc) segments = buildCharacterAudioSegments(doc);
        }
      }
      if (segments && segments.length > 0) {
        await this.adapters.deleteCachedSegments(segments, rec.voice);
      }
    } catch {
      // ignore cleanup errors
    }
  }

  private async resolveSegmentsForItem(rec: SeerahAudioDownloadRecord): Promise<SeerahAudioSegment[]> {
    const cached = this.prebuiltSegments.get(rec.itemKey);
    if (cached && cached.length > 0) return cached;

    if (rec.kind === 'chapter') {
      const doc = await this.adapters.loadChapter(rec.targetId);
      const built = buildChapterAudioSegments(doc);
      this.prebuiltSegments.set(rec.itemKey, built);
      return built;
    }

    const doc = await this.adapters.loadCharacter(rec.targetId);
    if (!doc) {
      throw new SeerahDownloadError('تعذر تحميل بيانات الشخصية.', { retryable: false });
    }
    const built = buildCharacterAudioSegments(doc);
    this.prebuiltSegments.set(rec.itemKey, built);
    return built;
  }

  private async downloadSegmentWithAutoRetry(
    itemKey: string,
    seg: SeerahAudioSegment,
    voice: 'Charon' | 'Kore',
    abort: AbortController,
    maxRetries: number,
    baseDelayMs: number
  ): Promise<boolean> {
    let attempt = 0;
    let rateLimitWaits = 0;

    while (!abort.signal.aborted && this.records.has(itemKey) && !this.isQueuePaused) {
      if (isBrowserOffline()) {
        const cur = this.records.get(itemKey);
        if (cur) {
          this.records.set(itemKey, {
            ...cur,
            status: 'retrying',
            lastAttemptMessage: 'انقطع الإنترنت — بانتظار عودة الاتصال للمتابعة تلقائياً…',
            updatedAtMs: Date.now(),
          });
          this.emit();
        }
        const resumed = await waitForOnlineAbortable(abort.signal, 15_000);
        if (!resumed || abort.signal.aborted || !this.records.has(itemKey) || this.isQueuePaused) {
          return false;
        }
        if (isBrowserOffline()) {
          continue;
        }
      }

      try {
        const ok = await this.adapters.downloadSegment(seg, voice, abort.signal);
        if (abort.signal.aborted || !this.records.has(itemKey)) return false;
        if (ok) return true;
        throw new SeerahDownloadError('تعذر حفظ المقطع الصوتي — جارٍ إعادة المحاولة…', {
          retryable: true,
        });
      } catch (err) {
        if (abort.signal.aborted || !this.records.has(itemKey) || this.isQueuePaused) {
          return false;
        }

        const isFatal = err instanceof SeerahDownloadError && !err.retryable;
        if (isFatal) {
          throw err;
        }

        const isRateLimit =
          err instanceof SeerahDownloadError &&
          (err.statusCode === 429 || err.code === 'RATE_LIMITED');

        if (isRateLimit) {
          rateLimitWaits++;
          if (rateLimitWaits > DEFAULT_MAX_RATE_LIMIT_WAITS) {
            throw err;
          }
        } else {
          attempt++;
          if (attempt > maxRetries) {
            throw err;
          }
        }

        const delayMs =
          err instanceof SeerahDownloadError && typeof err.retryAfterMs === 'number'
            ? Math.min(MAX_RATE_LIMIT_WAIT_SEC * 1000, Math.max(baseDelayMs, err.retryAfterMs))
            : Math.min(25_000, Math.round(baseDelayMs * Math.pow(2, Math.max(0, attempt - 1))));

        const current = this.records.get(itemKey);
        if (current) {
          this.records.set(itemKey, {
            ...current,
            status: 'retrying',
            retryCount: isRateLimit ? rateLimitWaits : attempt,
            maxRetries: isRateLimit ? DEFAULT_MAX_RATE_LIMIT_WAITS : maxRetries,
            nextRetryAtMs: Date.now() + delayMs,
            lastAttemptMessage: isRateLimit
              ? `تهدئة مؤقتة لطلبات الصوت — جارٍ المتابعة تلقائياً خلال ${Math.max(1, Math.round(delayMs / 1000))} ث…`
              : err instanceof Error
                ? `${err.message} (محاولة ${attempt}/${maxRetries})`
                : `إعادة محاولة تحميل المقطع تلقائياً (${attempt}/${maxRetries})…`,
            updatedAtMs: Date.now(),
          });
          this.emit();
        }

        const woke = await sleepAbortable(delayMs, abort.signal);
        if (!woke || abort.signal.aborted || !this.records.has(itemKey) || this.isQueuePaused) {
          return false;
        }
      }
    }

    return false;
  }

  private async pumpQueue(): Promise<void> {
    if (this.isProcessing || this.isQueuePaused) return;
    this.isProcessing = true;
    void this.acquireWakeLock();

    const maxSegRetries = this.adapters.maxSegmentRetries ?? DEFAULT_MAX_SEGMENT_RETRIES;
    const maxItemCycles = this.adapters.maxItemRetryCycles ?? DEFAULT_MAX_ITEM_RETRY_CYCLES;
    const baseDelayMs = this.adapters.retryBaseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS;
    const segmentDelayMs = this.adapters.segmentDelayMs ?? DEFAULT_SEGMENT_DELAY_MS;

    try {
      while (!this.isQueuePaused) {
        // Strictly pick ONE item at a time in canonical ascending book/queue order
        const next = Array.from(this.records.values())
          .filter((r) => r.status === 'queued')
          .sort(compareQueueOrder)[0];
        if (!next) break;

        const abort = new AbortController();
        this.activeItemKey = next.itemKey;
        this.activeAbort = abort;

        try {
          const segments = await this.resolveSegmentsForItem(next);
          if (!this.records.has(next.itemKey) || abort.signal.aborted || this.isQueuePaused) {
            continue;
          }

          const total = Math.max(1, segments.length);

          // Pre-check already cached segments so interrupted downloads continue seamlessly
          const cachedFlags = new Array<boolean>(segments.length).fill(false);
          let initialDone = 0;
          if (this.adapters.isSegmentCached) {
            for (let i = 0; i < segments.length; i++) {
              if (abort.signal.aborted) break;
              const isCached = await this.adapters.isSegmentCached(segments[i], next.voice);
              cachedFlags[i] = isCached;
              if (isCached) initialDone++;
            }
          }

          if (!this.records.has(next.itemKey) || abort.signal.aborted || this.isQueuePaused) {
            continue;
          }

          this.records.set(next.itemKey, {
            ...this.records.get(next.itemKey)!,
            status: 'downloading',
            completedSegments: initialDone,
            totalSegments: total,
            retryCount: 0,
            maxRetries: maxSegRetries,
            nextRetryAtMs: undefined,
            lastAttemptMessage: undefined,
            errorMessage: undefined,
            fatalError: false,
            updatedAtMs: Date.now(),
          });
          this.persist();
          this.emit();

          let itemCycle = 0;
          let completedAll = false;

          while (!completedAll && !abort.signal.aborted && !this.isQueuePaused && this.records.has(next.itemKey)) {
            let doneCount = 0;
            let cycleFailedErr: unknown = null;

            for (let idx = 0; idx < segments.length; idx++) {
              if (abort.signal.aborted || !this.records.has(next.itemKey) || this.isQueuePaused) {
                break;
              }

              if (cachedFlags[idx]) {
                doneCount++;
                continue;
              }

              try {
                const ok = await this.downloadSegmentWithAutoRetry(
                  next.itemKey,
                  segments[idx],
                  next.voice,
                  abort,
                  maxSegRetries,
                  baseDelayMs
                );
                if (!ok) break;

                cachedFlags[idx] = true;
                doneCount++;

                const current = this.records.get(next.itemKey);
                if (current) {
                  this.records.set(next.itemKey, {
                    ...current,
                    status: 'downloading',
                    completedSegments: doneCount,
                    totalSegments: total,
                    retryCount: 0,
                    nextRetryAtMs: undefined,
                    lastAttemptMessage: undefined,
                    errorMessage: undefined,
                    updatedAtMs: Date.now(),
                  });
                  if (doneCount % 3 === 0 || doneCount === total) {
                    this.persist();
                  }
                  this.emit();
                }

                // Gentle inter-segment pacing prevents rate-limit bursts across long chapters
                if (segmentDelayMs > 0 && idx < segments.length - 1) {
                  const keptGoing = await sleepAbortable(segmentDelayMs, abort.signal);
                  if (!keptGoing) break;
                }
              } catch (segErr) {
                cycleFailedErr = segErr;
                break;
              }
            }

            if (abort.signal.aborted || !this.records.has(next.itemKey) || this.isQueuePaused) {
              break;
            }

            if (!cycleFailedErr && doneCount >= segments.length) {
              completedAll = true;
              break;
            }

            const isFatal = cycleFailedErr instanceof SeerahDownloadError && !cycleFailedErr.retryable;
            itemCycle++;

            if (isFatal || itemCycle >= maxItemCycles) {
              throw cycleFailedErr || new Error('تعذر إكمال تنزيل الملفات الصوتية.');
            }

            const cycleDelayMs =
              cycleFailedErr instanceof SeerahDownloadError &&
              typeof cycleFailedErr.retryAfterMs === 'number'
                ? Math.min(MAX_RATE_LIMIT_WAIT_SEC * 1000, Math.max(baseDelayMs * 2, cycleFailedErr.retryAfterMs))
                : Math.min(25_000, baseDelayMs * (itemCycle + 1) * 2);

            const cur = this.records.get(next.itemKey);
            if (cur) {
              this.records.set(next.itemKey, {
                ...cur,
                status: 'retrying',
                retryCount: itemCycle,
                maxRetries: maxItemCycles,
                nextRetryAtMs: Date.now() + cycleDelayMs,
                lastAttemptMessage: `إعادة محاولة إكمال الفصل تلقائياً (جولة ${itemCycle + 1}/${maxItemCycles})…`,
                updatedAtMs: Date.now(),
              });
              this.persist();
              this.emit();
            }

            const woke = await sleepAbortable(cycleDelayMs, abort.signal);
            if (!woke) break;
          }

          if (completedAll && !abort.signal.aborted && this.records.has(next.itemKey)) {
            this.autoRecoveryAttempts = 0;
            const latest = this.records.get(next.itemKey)!;
            this.records.set(next.itemKey, {
              ...latest,
              status: 'completed',
              completedSegments: total,
              totalSegments: total,
              retryCount: 0,
              nextRetryAtMs: undefined,
              lastAttemptMessage: undefined,
              errorMessage: undefined,
              fatalError: false,
              updatedAtMs: Date.now(),
            });
            this.persist();
            this.emit();
          }
        } catch (err) {
          if (abort.signal.aborted || this.isQueuePaused) continue;
          const latest = this.records.get(next.itemKey);
          if (latest) {
            const fatal = err instanceof SeerahDownloadError && !err.retryable;
            this.records.set(next.itemKey, {
              ...latest,
              status: 'error',
              nextRetryAtMs: undefined,
              lastAttemptMessage: undefined,
              fatalError: fatal,
              errorMessage:
                err instanceof Error
                  ? err.message
                  : 'تعذر إكمال تنزيل الملفات الصوتية؛ سيعاد المحاولة تلقائياً عند استقرار الاتصال.',
              updatedAtMs: Date.now(),
            });
            this.persist();
            this.emit();
          }
        } finally {
          if (this.activeItemKey === next.itemKey) {
            this.activeItemKey = null;
            this.activeAbort = null;
          }
        }
      }
    } finally {
      this.isProcessing = false;
      void this.releaseWakeLock();
      this.scheduleAutoRecoveryIfNeeded();
    }
  }
}

export const seerahAudioDownloadManager = new SeerahAudioDownloadManager();
