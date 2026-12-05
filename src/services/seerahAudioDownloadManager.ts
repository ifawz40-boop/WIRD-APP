import { computeGlobalAyahNumber, formatAyahAudioUrl } from './audioService';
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
export type SeerahDownloadStatus = 'queued' | 'downloading' | 'paused' | 'completed' | 'error';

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
  errorMessage?: string;
  updatedAtMs: number;
}

export interface SeerahAudioDownloadsSnapshot {
  items: SeerahAudioDownloadRecord[];
  activeCount: number;
  completedCount: number;
  isQueuePaused: boolean;
  autoCacheOnPlay: boolean;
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
    for (let ayah = start; ayah <= end; ayah++) {
      if (signal.aborted) return false;
      const globalAyah = computeGlobalAyahNumber(surah, ayah);
      const cacheKey = buildSeerahQariAyahCacheUrl(reciter, globalAyah);
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(SEERAH_AUDIO_CACHE_NAME);
          const existing = await cache.match(cacheKey);
          if (existing) continue;
          const url = formatAyahAudioUrl(surah, ayah, reciter);
          const res = await fetch(url, { signal });
          if (res.ok) {
            const blob = await res.blob();
            if (blob.size > 128) {
              await cache.put(
                cacheKey,
                new Response(blob, { headers: { 'Content-Type': res.headers.get('content-type') || 'audio/mpeg' } })
              );
            }
          }
        } catch {
          // Non-fatal for interleaved ayahs
        }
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
      // ignore
    }
  }

  const res = await fetch('/api/seerah-tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: seg.spokenText, voice }),
    signal,
  });
  if (!res.ok) {
    throw new Error(
      res.status === 503
        ? 'خدمة الصوت العصبي السحابي غير مفعّلة حالياً؛ يمكنك الاستماع بالصوت المحلي أوفلاين.'
        : 'تعذر تحميل المقطع الصوتي؛ تأكد من الاتصال بالإنترنت.'
    );
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.startsWith('audio/')) {
    throw new Error('استجابة غير صوتية من الخادم.');
  }
  const blob = await res.blob();
  if (blob.size < 128) {
    throw new Error('ملف صوتي غير مكتمل.');
  }
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(SEERAH_AUDIO_CACHE_NAME);
    await cache.put(
      cacheUrl,
      new Response(blob.slice(0), { headers: { 'Content-Type': contentType } })
    );
  }
  return true;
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
    // ignore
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
      .map((r) => ({
        ...r,
        // Any previously mid-flight 'downloading' item after page reload becomes 'paused' or 'queued'
        status: r.status === 'downloading' ? 'queued' : r.status,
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
  private adapters: SeerahDownloadAdapters = {
    loadChapter: loadSeerahChapter,
    loadCharacter: loadSeerahCharacter,
    downloadSegment: defaultDownloadSegment,
    deleteCachedSegments: defaultDeleteCachedSegments,
  };

  constructor() {
    this.ensureHydrated();
    if (typeof window !== 'undefined') {
      window.addEventListener('wird:seerah-auto-cache-changed', () => {
        this.emit();
      });
    }
  }

  public configureForTesting(overrides?: Partial<SeerahDownloadAdapters>): void {
    this.activeAbort?.abort();
    this.activeAbort = null;
    this.activeItemKey = null;
    this.isProcessing = false;
    this.isQueuePaused = false;
    this.records.clear();
    this.prebuiltSegments.clear();
    this.hydratedFromStorage = false;
    this.adapters = {
      loadChapter: loadSeerahChapter,
      loadCharacter: loadSeerahCharacter,
      downloadSegment: defaultDownloadSegment,
      deleteCachedSegments: defaultDeleteCachedSegments,
      ...overrides,
    };
    this.ensureHydrated();
  }

  private ensureHydrated(): void {
    if (this.hydratedFromStorage) return;
    this.hydratedFromStorage = true;
    for (const rec of readPersistedRecords()) {
      this.records.set(rec.itemKey, rec);
    }
  }

  private persist(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const arr = Array.from(this.records.values())
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
        .slice(0, 120);
      localStorage.setItem(SEERAH_AUDIO_DOWNLOADS_KEY, JSON.stringify(arr));
    } catch {
      // ignore
    }
  }

  public getSnapshot(): SeerahAudioDownloadsSnapshot {
    this.ensureHydrated();
    const items = Array.from(this.records.values()).sort((a, b) => {
      const orderWeight = (s: SeerahDownloadStatus) =>
        s === 'downloading' ? 0 : s === 'queued' ? 1 : s === 'error' ? 2 : s === 'paused' ? 3 : 4;
      const diff = orderWeight(a.status) - orderWeight(b.status);
      return diff !== 0 ? diff : b.updatedAtMs - a.updatedAtMs;
    });
    const activeCount = items.filter((i) => i.status === 'downloading' || i.status === 'queued').length;
    const completedCount = items.filter((i) => i.status === 'completed').length;
    return {
      items,
      activeCount,
      completedCount,
      isQueuePaused: this.isQueuePaused,
      autoCacheOnPlay: isSeerahAutoCacheOnPlayEnabled(),
    };
  }

  public getItemStatus(kind: SeerahDownloadItemKind, targetId: string): SeerahAudioDownloadRecord | undefined {
    this.ensureHydrated();
    return this.records.get(`${kind}:${targetId}`);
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

    const existing = this.records.get(itemKey);
    if (existing && (existing.status === 'completed' || existing.status === 'downloading' || existing.status === 'queued')) {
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
      updatedAtMs: Date.now(),
    };

    if (source === 'manual' && this.isQueuePaused) {
      this.isQueuePaused = false;
    }

    this.records.set(itemKey, record);
    this.persist();
    this.emit();
    void this.pumpQueue();
    return record;
  }

  public enqueueChapters(
    chapterIds: string[],
    manifest: SeerahBookManifest,
    source: 'manual' | 'auto_play' = 'manual'
  ): number {
    this.ensureHydrated();
    const chapterMap = new Map(manifest.chapters.map((c) => [c.id, c]));
    let added = 0;
    for (const id of chapterIds) {
      const meta = chapterMap.get(id);
      if (!meta) continue;
      const res = this.enqueueDirectItem({
        kind: 'chapter',
        targetId: meta.id,
        titleAr: `الفصل ${meta.order}: ${meta.title}`,
        subtitleAr: meta.periodLabel,
        source,
      });
      if (res) added++;
    }
    return added;
  }

  public enqueueCharacters(
    characterIds: string[],
    manifest: SeerahBookManifest,
    source: 'manual' | 'auto_play' = 'manual'
  ): number {
    this.ensureHydrated();
    const charMap = new Map(manifest.characters.map((c) => [c.id, c]));
    let added = 0;
    for (const id of characterIds) {
      const meta = charMap.get(id);
      if (!meta) continue;
      const res = this.enqueueDirectItem({
        kind: 'character',
        targetId: meta.id,
        titleAr: meta.name,
        subtitleAr: meta.epithet,
        source,
      });
      if (res) added++;
    }
    return added;
  }

  public pauseQueue(): void {
    this.isQueuePaused = true;
    this.activeAbort?.abort();
    for (const [key, rec] of this.records.entries()) {
      if (rec.status === 'downloading' || rec.status === 'queued') {
        this.records.set(key, { ...rec, status: 'paused', updatedAtMs: Date.now() });
      }
    }
    this.persist();
    this.emit();
  }

  public resumeQueue(): void {
    this.isQueuePaused = false;
    for (const [key, rec] of this.records.entries()) {
      if (rec.status === 'paused' || rec.status === 'error') {
        this.records.set(key, {
          ...rec,
          status: 'queued',
          errorMessage: undefined,
          updatedAtMs: Date.now(),
        });
      }
    }
    this.persist();
    this.emit();
    void this.pumpQueue();
  }

  public retryItem(itemKey: string): void {
    const rec = this.records.get(itemKey);
    if (!rec) return;
    this.isQueuePaused = false;
    this.records.set(itemKey, {
      ...rec,
      status: 'queued',
      errorMessage: undefined,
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
    if (!doc) throw new Error('تعذر تحميل بيانات الشخصية.');
    const built = buildCharacterAudioSegments(doc);
    this.prebuiltSegments.set(rec.itemKey, built);
    return built;
  }

  private async pumpQueue(): Promise<void> {
    if (this.isProcessing || this.isQueuePaused) return;
    this.isProcessing = true;

    try {
      while (!this.isQueuePaused) {
        const next = Array.from(this.records.values())
          .filter((r) => r.status === 'queued')
          .sort((a, b) => a.updatedAtMs - b.updatedAtMs)[0];
        if (!next) break;

        const abort = new AbortController();
        this.activeItemKey = next.itemKey;
        this.activeAbort = abort;

        try {
          const segments = await this.resolveSegmentsForItem(next);
          if (!this.records.has(next.itemKey)) continue;
          if (abort.signal.aborted) continue;

          const total = Math.max(1, segments.length);
          this.records.set(next.itemKey, {
            ...next,
            status: 'downloading',
            totalSegments: total,
            errorMessage: undefined,
            updatedAtMs: Date.now(),
          });
          this.persist();
          this.emit();

          let done = 0;
          for (const seg of segments) {
            if (abort.signal.aborted || !this.records.has(next.itemKey)) break;
            await this.adapters.downloadSegment(seg, next.voice, abort.signal);
            done++;
            const current = this.records.get(next.itemKey);
            if (current) {
              this.records.set(next.itemKey, {
                ...current,
                status: 'downloading',
                completedSegments: done,
                totalSegments: total,
                updatedAtMs: Date.now(),
              });
              this.emit();
            }
          }

          if (!abort.signal.aborted && this.records.has(next.itemKey)) {
            const latest = this.records.get(next.itemKey)!;
            this.records.set(next.itemKey, {
              ...latest,
              status: 'completed',
              completedSegments: total,
              totalSegments: total,
              errorMessage: undefined,
              updatedAtMs: Date.now(),
            });
            this.persist();
            this.emit();
          }
        } catch (err) {
          if (abort.signal.aborted) continue;
          const latest = this.records.get(next.itemKey);
          if (latest) {
            this.records.set(next.itemKey, {
              ...latest,
              status: 'error',
              errorMessage:
                err instanceof Error ? err.message : 'تعذر إكمال تنزيل الملفات الصوتية.',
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
    }
  }
}

export const seerahAudioDownloadManager = new SeerahAudioDownloadManager();
