import fs from 'node:fs';
import path from 'node:path';
import {
  computeMushafSpreadMaxWidthCss,
  estimateMushafSpreadDimensions,
} from '../services/mushafLayoutGeometry';
import {
  getMutashabihatForAyah,
  setMutashabihatIndexForTesting,
  tokenizeAyahForDiff,
  type MutashabihatIndexPayload,
} from '../services/mutashabihatService';
import {
  buildChapterAudioSegments,
  buildCharacterAudioSegments,
  splitLongTextIntoBoundedChunks,
} from '../services/seerahAudioNarratorService';
import {
  concatWavBuffers,
  fetchTtsWithTimeoutSplitFallback,
  SeerahAudioDownloadManager,
  SeerahDownloadError,
  splitArabicTextInHalf,
} from '../services/seerahAudioDownloadManager';
import type { SeerahChapterDocument, SeerahCharacterDocument } from '../services/seerahBookService';

function createFakeWavBuffer(pcmBytes: number[]): ArrayBuffer {
  const headerSize = 44;
  const buf = new ArrayBuffer(headerSize + pcmBytes.length);
  const view = new DataView(buf);
  // "RIFF"
  view.setUint32(0, 0x52494646, false);
  view.setUint32(4, headerSize + pcmBytes.length - 8, true);
  // "WAVE"
  view.setUint32(8, 0x57415645, false);
  // "fmt "
  view.setUint32(12, 0x666d7420, false);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 24000, true);
  view.setUint32(28, 48000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  // "data"
  view.setUint32(36, 0x64617461, false);
  view.setUint32(40, pcmBytes.length, true);
  const bytes = new Uint8Array(buf, headerSize);
  pcmBytes.forEach((b, i) => {
    bytes[i] = b;
  });
  return buf;
}

export async function runZoomMutashabihatSeerahReliabilityTests(): Promise<{
  passed: number;
  failed: number;
}> {
  let passed = 0;
  let failed = 0;

  const assert = (cond: boolean, msg: string) => {
    if (cond) {
      passed++;
    } else {
      failed++;
      console.error(`  ❌ [FAIL] ${msg}`);
    }
  };

  // =========================================================================
  // 1. Zoom & Printed Mushaf Geometry (GoldenQuran-style native pinch + real Mushaf scale)
  // =========================================================================
  const css100 = computeMushafSpreadMaxWidthCss({ isTwoPage: true, zoomPercent: 100 });
  const css130 = computeMushafSpreadMaxWidthCss({ isTwoPage: true, zoomPercent: 130 });
  const css80 = computeMushafSpreadMaxWidthCss({ isTwoPage: true, zoomPercent: 80 });

  assert(
    css100.startsWith('min(100%, calc('),
    'computeMushafSpreadMaxWidthCss at 100% keeps exact viewport-fitted min(100%, ...) expression'
  );
  assert(
    css130.startsWith('calc((') && css130.includes('* 1.30') && !css130.startsWith('min(100%'),
    'computeMushafSpreadMaxWidthCss at 130% uncaps from 100% and multiplies by 1.30 so Mushaf genuinely enlarges'
  );
  assert(
    css80.startsWith('min(100%, calc((') && css80.includes('* 0.80'),
    'computeMushafSpreadMaxWidthCss at 80% scales down cleanly by 0.80'
  );

  const dims100 = estimateMushafSpreadDimensions({
    viewportWidth: 1440,
    viewportHeight: 900,
    isTwoPage: true,
    zoomPercent: 100,
  });
  const dims130 = estimateMushafSpreadDimensions({
    viewportWidth: 1440,
    viewportHeight: 900,
    isTwoPage: true,
    zoomPercent: 130,
  });
  const dims80 = estimateMushafSpreadDimensions({
    viewportWidth: 1440,
    viewportHeight: 900,
    isTwoPage: true,
    zoomPercent: 80,
  });
  assert(
    dims130.spreadWidth > dims100.spreadWidth + 150,
    `130% zoom genuinely enlarges Mushaf spread width (${dims130.spreadWidth}px > ${dims100.spreadWidth}px)`
  );
  assert(
    dims80.spreadWidth < dims100.spreadWidth - 100,
    `80% zoom shrinks Mushaf spread width (${dims80.spreadWidth}px < ${dims100.spreadWidth}px)`
  );

  // Verify App.tsx does NOT hijack Ctrl+Wheel or two-finger pinch via preventDefault()
  const appSource = fs.readFileSync(path.join(process.cwd(), 'src', 'App.tsx'), 'utf8');
  assert(
    !appSource.includes('handleWheelZoom') && !appSource.includes('handleTouchMove'),
    'App.tsx does not hijack native browser Ctrl+Wheel or two-finger pinch-zoom gestures'
  );

  // =========================================================================
  // 2. Full-Quran Exact-Ayah Mutashabihat Index & Highlighted LCS Diff
  // =========================================================================
  const indexPath = path.join(process.cwd(), 'public', 'data', 'mutashabihat-index.json');
  assert(fs.existsSync(indexPath), 'public/data/mutashabihat-index.json exists');

  const rawIndex = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as MutashabihatIndexPayload;
  assert(
    rawIndex.totalAyahsScanned === 6236 && rawIndex.indexedAyahsCount >= 2000,
    `mutashabihat-index.json scanned all 6236 ayahs and indexed ${rawIndex.indexedAyahsCount} ayahs`
  );

  setMutashabihatIndexForTesting(rawIndex);
  try {
    const m25 = await getMutashabihatForAyah(2, 5);
    assert(
      m25.some((m) => m.surahNumber === 31 && m.ayahNumber === 5 && m.kind === 'e'),
      '2:5 exact-ayah Mutashabihat resolves exact match 31:5 (أولئك على هدى من ربهم)'
    );

    const m260 = await getMutashabihatForAyah(2, 60);
    assert(
      m260.some((m) => m.surahNumber === 7 && m.ayahNumber === 160 && Boolean(m.distinctionRule)),
      '2:60 resolves 7:160 with curated scholarly distinctionRule'
    );

    const m6725 = await getMutashabihatForAyah(67, 25);
    assert(
      m6725.some((m) => m.surahNumber === 36 && m.ayahNumber === 48) &&
        m6725.some((m) => m.surahNumber === 10 && m.ayahNumber === 48),
      '67:25 resolves exact Quranic matches across multiple surahs (10:48, 36:48, etc.)'
    );

    const m297 = await getMutashabihatForAyah(2, 97);
    assert(
      !m297.some((m) => m.surahNumber === 2 && (m.ayahNumber === 2 || m.ayahNumber === 7)),
      '2:97 NEVER falls back to unrelated surah pairs like 2:2 or 2:7'
    );
    assert(
      m297.some((m) => m.surahNumber === 3 && m.ayahNumber === 3),
      '2:97 resolves genuine verbal match 3:3 (مصدقا لما بين يديه)'
    );

    // Pure LCS diff highlights shared vs differing words cleanly without rewriting Quran text
    const diff = tokenizeAyahForDiff(
      'فَانفَجَرَتْ مِنْهُ اثْنَتَا عَشْرَةَ عَيْنًا',
      'فَانبَجَسَتْ مِنْهُ اثْنَتَا عَشْرَةَ عَيْنًا'
    );
    assert(
      diff.baseTokens[0].isShared === false &&
        diff.targetTokens[0].isShared === false &&
        diff.baseTokens[1].isShared === true &&
        diff.targetTokens[4].isShared === true,
      'tokenizeAyahForDiff marks فانفجرت/فانبجست as different and shared words as shared'
    );
  } finally {
    setMutashabihatIndexForTesting(null);
  }

  // =========================================================================
  // 3. Seerah TTS Bounded Chunking, WAV Stitching, Split Fallback & 429 Patience
  // =========================================================================
  const longArabicParagraph =
    'كان رسول الله صلى الله عليه وسلم يسير في مكة يدعو الناس إلى توحيد الله عز وجل، ' +
    'ويصبر على أذى قريش وشدتهم، حتى أذن الله بالهجرة إلى المدينة المنورة. ' +
    'وقد بايعه الأنصار بيعة العقبة الأولى والثانية على النصرة والحماية، ' +
    'فكان ذلك فتحاً عظيماً ومبدأً لدولة الإسلام المباركة التي أشرق نورها في الآفاق، ' +
    'وجمعت القلوب على الإيمان والأخوة والعدل والرحمة في كل شأن من شؤون الحياة.';
  const chunks = splitLongTextIntoBoundedChunks(longArabicParagraph, 320);
  assert(
    chunks.length >= 2 && chunks.every((c) => c.length <= 320),
    `splitLongTextIntoBoundedChunks keeps every chunk <= 320 chars (got ${chunks.length} chunks)`
  );

  const longChar: SeerahCharacterDocument = {
    id: 'test-char',
    order: 1,
    name: 'شخصية اختبارية',
    epithet: 'الصحابي الجليل',
    category: 'companions',
    summary: 'العهد النبوي',
    status: 'Published',
    reviews: {
      historical: 'verified',
      language: 'verified',
      quotation: 'verified',
    },
    wordCount: 450,
    estimatedReadingMinutes: 3,
    introduction: longArabicParagraph.repeat(2),
    backgroundAndContext: longArabicParagraph.repeat(3),
    relationshipWithProphet: longArabicParagraph.repeat(3),
    narrativeStoryParagraphs: [longArabicParagraph.repeat(2)],
    documentedVirtues: [longArabicParagraph, longArabicParagraph],
    chronologicalMoments: [],
    linkedChapterIds: ['ch-01'],
    encyclopediaStats: {
      mentions: 10,
      pagesCount: 4,
      firstAppearance: { volume: 1, page: 12 },
    },
  };
  const charSegments = buildCharacterAudioSegments(longChar);
  assert(
    charSegments.every((s) => !s.spokenText || s.spokenText.length <= 320),
    `buildCharacterAudioSegments bounds EVERY field (intro/bg/virtues/story) to <= 320 chars`
  );

  // Verify real chapter 1 from public/data/seerah/chapters/ch-01.json has all segments <= 320 chars
  const ch1Path = path.join(process.cwd(), 'public', 'data', 'seerah', 'chapters', 'ch-01.json');
  if (fs.existsSync(ch1Path)) {
    const ch1Doc = JSON.parse(fs.readFileSync(ch1Path, 'utf8')) as SeerahChapterDocument;
    const ch1Segs = buildChapterAudioSegments(ch1Doc);
    assert(
      ch1Segs.length > 5 && ch1Segs.every((s) => !s.spokenText || s.spokenText.length <= 320),
      `Chapter 1 real segments (${ch1Segs.length}) are all bounded to <= 320 chars`
    );
  }

  // WAV concatenation math
  const wavA = createFakeWavBuffer([1, 2, 3, 4, 5, 6]);
  const wavB = createFakeWavBuffer([7, 8, 9, 10]);
  const stitched = concatWavBuffers([wavA, wavB]);
  const stitchedView = new DataView(stitched);
  assert(
    stitched.byteLength === 44 + 10 &&
      stitchedView.getUint32(4, true) === 44 + 10 - 8 &&
      stitchedView.getUint32(40, true) === 10 &&
      new Uint8Array(stitched, 44)[0] === 1 &&
      new Uint8Array(stitched, 44)[9] === 10,
    'concatWavBuffers strips second 44-byte RIFF header and updates RIFF + data lengths accurately'
  );

  // Split-and-stitch fallback on TIMEOUT / 504
  const halves = splitArabicTextInHalf(longArabicParagraph);
  assert(
    halves !== null && halves[0].length > 50 && halves[1].length > 50,
    'splitArabicTextInHalf splits long Arabic text cleanly into two substantial halves'
  );

  const seenCalls: string[] = [];
  const splitRes = await fetchTtsWithTimeoutSplitFallback(
    longArabicParagraph,
    'Charon',
    new AbortController().signal,
    async (text) => {
      seenCalls.push(text);
      if (seenCalls.length === 1) {
        throw new SeerahDownloadError('timeout', {
          retryable: true,
          statusCode: 504,
          code: 'TIMEOUT',
        });
      }
      return {
        buffer: createFakeWavBuffer(seenCalls.length === 2 ? [11, 22, 33, 44] : [55, 66]),
        contentType: 'audio/wav',
      };
    }
  );
  assert(
    seenCalls.length === 3 && splitRes.buffer.byteLength === 44 + 6,
    'fetchTtsWithTimeoutSplitFallback automatically splits timed-out segment in half and stitches both WAV clips'
  );

  // 429 Rate-limit patience should NOT exhaust failure retries prematurely
  const mgr = new SeerahAudioDownloadManager();
  let rlHits = 0;
  mgr.configureForTesting({
    maxSegmentRetries: 2,
    retryBaseDelayMs: 1,
    segmentDelayMs: 0,
    autoRecoveryDelayMs: 0,
    downloadSegment: async () => {
      rlHits++;
      if (rlHits <= 5) {
        throw new SeerahDownloadError('429 rate limited', {
          retryable: true,
          retryAfterMs: 1,
          statusCode: 429,
          code: 'RATE_LIMITED',
        });
      }
      return true;
    },
  });
  mgr.enqueueDirectItem({
    kind: 'chapter',
    targetId: 'ch-rl-test',
    titleAr: 'اختبار التهدئة',
    segments: [
      {
        id: 'seg-1',
        domElementId: 'dom-1',
        kind: 'narration',
        labelAr: 'مقطع 1',
        spokenText: 'نص تجريبي قصير لاختبار التهدئة.',
      },
    ],
  });
  for (let t = 0; t < 40; t++) {
    const rec = mgr.getItemStatus('chapter', 'ch-rl-test');
    if (rec?.status === 'completed' || rec?.status === 'error') break;
    await new Promise((r) => setTimeout(r, 10));
  }
  const finalRlRec = mgr.getItemStatus('chapter', 'ch-rl-test');
  assert(
    finalRlRec?.status === 'completed' && rlHits === 6,
    `429 rate-limit patience survived 5 consecutive 429s even with maxSegmentRetries=2 (status=${finalRlRec?.status}, hits=${rlHits})`
  );

  return { passed, failed };
}
