import fs from 'node:fs';
import path from 'node:path';
import type { SuiteResult } from './runAllTests';
import {
  SeerahAudioDownloadManager,
  SeerahDownloadError,
} from '../services/seerahAudioDownloadManager';
import {
  listAllSeerahOfflineJsonUrls,
  type SeerahBookManifest,
  type SeerahChapterDocument,
} from '../services/seerahBookService';
import type { SeerahAudioSegment } from '../services/seerahAudioNarratorService';

function makeChapterDoc(order: number): SeerahChapterDocument {
  const id = `ch-${String(order).padStart(2, '0')}`;
  return {
    id,
    order,
    eraId: 'era-1',
    sectionId: 'sec-1',
    title: `فصل اختباري ${order}`,
    subtitle: 'عنوان فرعي',
    periodLabel: 'الفترة التجريبية',
    datePrecision: 'exact',
    status: 'Published',
    reviews: {
      historical: 'approved',
      language: 'approved',
      quotation: 'approved',
    },
    wordCount: 120,
    estimatedReadingMinutes: 2,
    openingHook: `مقدمة الفصل رقم ${order} للتحقق من التنزيل المتسلسل.`,
    historicalContext: `سياق تاريخي مختصر للفصل رقم ${order}.`,
    scenes: [
      {
        id: `${id}-sc-1`,
        order: 1,
        title: `مشهد ${order}`,
        blocks: [
          {
            id: `${id}-b-1`,
            type: 'paragraph',
            text: `فقرة السرد الأساسية في الفصل رقم ${order} للتحقق من إكمال جميع المقاطع.`,
          },
        ],
        characterIds: [],
        placeIds: [],
      },
    ],
    closingBridge: `خاتمة الفصل رقم ${order}.`,
    keyTakeaways: [],
    characterIds: [],
    placeIds: [],
    sourceIds: [],
    encyclopediaSourceRefs: [],
    disputeIds: [],
    previousChapterId: null,
    nextChapterId: null,
  };
}

function makeMiniManifest(chapterOrders: number[]): SeerahBookManifest {
  return {
    schemaVersion: 1,
    bookVersion: 'test',
    publishedAt: '2026-01-01',
    title: 'كتاب السيرة النبوية',
    subtitle: 'نسخة اختبارية',
    primaryResearchSource: 'test',
    totalEras: 1,
    totalSections: 1,
    totalChapters: chapterOrders.length,
    totalCharacters: 0,
    totalWords: 500,
    verifiedQuranQuotations: 0,
    verifiedHadithQuotations: 0,
    eras: [
      {
        id: 'era-1',
        order: 1,
        title: 'العصر الأول',
        periodLabel: '1',
        summary: 'ملخص',
      },
    ],
    sections: [
      {
        id: 'sec-1',
        eraId: 'era-1',
        order: 1,
        title: 'القسم الأول',
        periodLabel: '1',
        summary: 'ملخص',
      },
    ],
    chapters: chapterOrders.map((order) => ({
      id: `ch-${String(order).padStart(2, '0')}`,
      order,
      eraId: 'era-1',
      sectionId: 'sec-1',
      title: `فصل ${order}`,
      subtitle: 'فرعي',
      periodLabel: 'فترة',
      datePrecision: 'exact',
      wordCount: 120,
      estimatedReadingMinutes: 2,
      sceneCount: 1,
      characterIds: [],
      previousChapterId: null,
      nextChapterId: null,
      status: 'Published',
    })),
    characters: [],
    places: [],
    sources: [],
  };
}

async function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 3000,
  stepMs = 10
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, stepMs));
  }
  return predicate();
}

export async function runSeerahAudioDownloadsTests(): Promise<SuiteResult> {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, message: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  ❌ [FAIL]: ${message}`);
    }
  };

  // 1. Strictly sequential execution in ascending canonical chapter order (never concurrent)
  {
    const manager = new SeerahAudioDownloadManager();
    const manifest = makeMiniManifest([1, 2, 5]);
    const executionLog: string[] = [];
    let activeNow = 0;
    let maxConcurrent = 0;

    manager.configureForTesting({
      retryBaseDelayMs: 2,
      segmentDelayMs: 0,
      autoRecoveryDelayMs: 15,
      loadChapter: async (id) => {
        const order = Number(id.replace('ch-', ''));
        return makeChapterDoc(order);
      },
      downloadSegment: async (seg) => {
        activeNow++;
        if (activeNow > maxConcurrent) maxConcurrent = activeNow;
        await new Promise((r) => setTimeout(r, 4));
        const chTag = seg.spokenText?.match(/رقم (\d+)/)?.[1] || 'x';
        executionLog.push(`ch-${chTag}:${seg.id}`);
        activeNow--;
        return true;
      },
      deleteCachedSegments: async () => {},
    });

    // Enqueue intentionally out of order: ch-05, ch-02, ch-01
    const added = manager.enqueueChapters(['ch-05', 'ch-02', 'ch-01'], manifest, 'manual');
    assert(added === 3, 'enqueueChapters should add all 3 unique chapters');

    const done = await waitForCondition(
      () => manager.getSnapshot().completedCount === 3,
      3000
    );
    assert(done, 'All 3 sequential chapters should finish downloading');
    assert(maxConcurrent === 1, `Multi-chapter downloads must be strictly sequential (maxConcurrent=${maxConcurrent})`);

    const chOrderSeq = executionLog
      .map((entry) => Number(entry.split(':')[0].replace('ch-', '')))
      .filter((n) => Number.isFinite(n));
    const isMonotonicNonDecreasing = chOrderSeq.every((v, i) => i === 0 || v >= chOrderSeq[i - 1]);
    assert(
      isMonotonicNonDecreasing && chOrderSeq[0] === 1 && chOrderSeq[chOrderSeq.length - 1] === 5,
      `Chapters must download strictly in ascending order 1 -> 2 -> 5 (got ${chOrderSeq.join(',')})`
    );
  }

  // 2. Automatic segment retry on transient errors & HTTP 429 Retry-After completes full chapter
  {
    const manager = new SeerahAudioDownloadManager();
    const attemptsBySeg = new Map<string, number>();
    let sawRetryingState = false;

    const customSegments: SeerahAudioSegment[] = [
      { id: 'seg-1', domElementId: 'dom-1', kind: 'narration', labelAr: 'مقدمة', spokenText: 'مقطع أول للاختبار' },
      { id: 'seg-2', domElementId: 'dom-2', kind: 'narration', labelAr: 'فقرة', spokenText: 'مقطع ثان للاختبار' },
      { id: 'seg-3', domElementId: 'dom-3', kind: 'narration', labelAr: 'خاتمة', spokenText: 'مقطع ثالث للاختبار' },
    ];

    manager.configureForTesting({
      retryBaseDelayMs: 3,
      segmentDelayMs: 0,
      autoRecoveryDelayMs: 20,
      maxSegmentRetries: 4,
      downloadSegment: async (seg) => {
        const count = (attemptsBySeg.get(seg.id) || 0) + 1;
        attemptsBySeg.set(seg.id, count);
        if (seg.id === 'seg-1' && count <= 2) {
          throw new SeerahDownloadError('تهدئة مؤقتة', {
            retryable: true,
            retryAfterMs: 5,
            statusCode: 429,
            code: 'RATE_LIMITED',
          });
        }
        if (seg.id === 'seg-2' && count === 1) {
          throw new SeerahDownloadError('انقطاع مؤقت', { retryable: true, code: 'NETWORK' });
        }
        return true;
      },
      deleteCachedSegments: async () => {},
    });

    const unsub = manager.subscribe((snap) => {
      if (snap.items.some((i) => i.status === 'retrying')) {
        sawRetryingState = true;
      }
    });

    manager.enqueueDirectItem({
      kind: 'chapter',
      targetId: 'ch-01',
      titleAr: 'الفصل 1',
      segments: customSegments,
      source: 'manual',
    });

    const finished = await waitForCondition(
      () => manager.getItemStatus('chapter', 'ch-01')?.status === 'completed',
      3000
    );
    unsub();

    const rec = manager.getItemStatus('chapter', 'ch-01');
    assert(finished, 'Chapter must complete automatically after transient 429 and network errors');
    assert(sawRetryingState, 'Manager should expose retrying status during automatic retry');
    assert(rec?.completedSegments === 3 && rec?.totalSegments === 3, 'All 3 segments must be accounted as completed');
    assert((attemptsBySeg.get('seg-1') || 0) === 3, 'Segment 1 should succeed on 3rd attempt');
  }

  // 3. Background auto-recovery after non-fatal error cycle exhaustion (and respect fatalError & pause)
  {
    const manager = new SeerahAudioDownloadManager();
    let outageActive = true;
    let callCount = 0;

    const segments: SeerahAudioSegment[] = [
      { id: 's1', domElementId: 'dom-s1', kind: 'narration', labelAr: 'مقدمة', spokenText: 'نص اختباري للاسترداد التلقائي' },
    ];

    manager.configureForTesting({
      retryBaseDelayMs: 2,
      segmentDelayMs: 0,
      autoRecoveryDelayMs: 25,
      maxSegmentRetries: 1,
      maxItemRetryCycles: 1,
      downloadSegment: async () => {
        callCount++;
        if (outageActive) {
          if (callCount >= 2) {
            outageActive = false;
          }
          throw new SeerahDownloadError('خادم غير متاح مؤقتاً', { retryable: true, statusCode: 503 });
        }
        return true;
      },
      deleteCachedSegments: async () => {},
    });

    manager.enqueueDirectItem({
      kind: 'chapter',
      targetId: 'ch-07',
      titleAr: 'الفصل 7',
      segments,
      source: 'manual',
    });

    const recovered = await waitForCondition(
      () => manager.getItemStatus('chapter', 'ch-07')?.status === 'completed',
      3000
    );
    assert(recovered, 'Non-fatal error item must auto-recover via scheduled background retry timer');

    // Verify fatal error (TTS_KEY_MISSING) does NOT auto-retry infinitely
    let fatalCalls = 0;
    manager.configureForTesting({
      retryBaseDelayMs: 2,
      segmentDelayMs: 0,
      autoRecoveryDelayMs: 15,
      maxSegmentRetries: 2,
      maxItemRetryCycles: 2,
      downloadSegment: async () => {
        fatalCalls++;
        throw new SeerahDownloadError('خدمة الصوت غير مفعّلة', {
          retryable: false,
          statusCode: 503,
          code: 'TTS_KEY_MISSING',
        });
      },
      deleteCachedSegments: async () => {},
    });

    manager.enqueueDirectItem({
      kind: 'chapter',
      targetId: 'ch-08',
      titleAr: 'الفصل 8',
      segments,
      source: 'manual',
    });

    await waitForCondition(
      () => manager.getItemStatus('chapter', 'ch-08')?.status === 'error',
      1500
    );
    await new Promise((r) => setTimeout(r, 60));
    assert(
      fatalCalls === 1 && manager.getItemStatus('chapter', 'ch-08')?.fatalError === true,
      `Fatal non-retryable error must stop immediately after 1 call (got ${fatalCalls})`
    );
  }

  // 4. Resume skips already-cached segments without redownloading them
  {
    const manager = new SeerahAudioDownloadManager();
    const downloadedIds: string[] = [];
    const segments: SeerahAudioSegment[] = [
      { id: 'c1', domElementId: 'dom-c1', kind: 'narration', labelAr: '1', spokenText: 'أول' },
      { id: 'c2', domElementId: 'dom-c2', kind: 'narration', labelAr: '2', spokenText: 'ثان' },
      { id: 'c3', domElementId: 'dom-c3', kind: 'narration', labelAr: '3', spokenText: 'ثالث' },
      { id: 'c4', domElementId: 'dom-c4', kind: 'narration', labelAr: '4', spokenText: 'رابع' },
    ];

    manager.configureForTesting({
      retryBaseDelayMs: 2,
      segmentDelayMs: 0,
      isSegmentCached: async (seg) => seg.id === 'c1' || seg.id === 'c2',
      downloadSegment: async (seg) => {
        downloadedIds.push(seg.id);
        return true;
      },
      deleteCachedSegments: async () => {},
    });

    manager.enqueueDirectItem({
      kind: 'chapter',
      targetId: 'ch-09',
      titleAr: 'الفصل 9',
      segments,
      source: 'manual',
    });

    const completed = await waitForCondition(
      () => manager.getItemStatus('chapter', 'ch-09')?.status === 'completed',
      2000
    );
    assert(completed, 'Resumed chapter should finish cleanly');
    assert(
      downloadedIds.length === 2 && downloadedIds[0] === 'c3' && downloadedIds[1] === 'c4',
      `Already-cached segments must be skipped (downloaded=${downloadedIds.join(',')})`
    );
  }

  // 5. Full Seerah offline asset inclusion in static corpus, Vite precache, and Service Worker
  {
    const rootDir = process.cwd();
    const manifestPath = path.join(rootDir, 'public/data/seerah/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as SeerahBookManifest;
    const urls = listAllSeerahOfflineJsonUrls(manifest);

    assert(urls.length === 43, `Expected 43 Seerah offline JSON assets (3 core + 40 chapters), got ${urls.length}`);
    const missingFiles = urls.filter((url) => !fs.existsSync(path.join(rootDir, 'public', url)));
    assert(missingFiles.length === 0, `All 43 Seerah offline JSON files must exist on disk (missing: ${missingFiles.join(', ')})`);

    const swContent = fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf-8');
    assert(
      swContent.includes("pathname.startsWith('/data/seerah/')") &&
        swContent.includes('wird-app-seerah-audio-v1'),
      'Service Worker must cache /data/seerah/ JSON corpus and preserve wird-app-seerah-audio-v1'
    );

    const viteConfigContent = fs.readFileSync(path.join(rootDir, 'vite.config.ts'), 'utf-8');
    assert(
      viteConfigContent.includes("'data', 'seerah'") || viteConfigContent.includes('data/seerah'),
      'Vite precache manifest generator must include public/data/seerah assets for full offline readiness'
    );
  }

  return { passed, failed };
}
