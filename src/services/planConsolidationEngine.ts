import { ALL_SURAHS, TOTAL_QURAN_VERSES } from '../data/quranMeta';
import { QURAN_PAGE_INDEX } from '../data/quranPageIndex.generated';
import { QURAN_HIZB_QUARTER_STARTS, QURAN_JUZ_STARTS } from '../data/quranNavigationIndex.generated';
import { QuranMath, VerseCoordinate } from './quranMath';

export type PlanMilestoneKind =
  | 'page'
  | 'two_pages'
  | 'rub'
  | 'half_hizb'
  | 'hizb'
  | 'juz'
  | 'surah';

export type PlanConsolidationMode = 'hierarchical_stop' | 'milestone_ladder' | 'standard';

export interface PlanConsolidationMilestone {
  kind: PlanMilestoneKind;
  labelAr: string;
  description: string;
  startCoord: VerseCoordinate;
  endCoord: VerseCoordinate;
  surahNumber?: number;
  surahName?: string;
  startAyah?: number;
  endAyah?: number;
  versesCount: number;
  estimatedMinutes: number;
  priority: number;
}

interface BoundaryInterval {
  index: number;
  startAbs: number;
  endAbs: number;
}

interface CachedBoundaries {
  pages: BoundaryInterval[];
  rubs: BoundaryInterval[];
  hizbs: BoundaryInterval[];
  juzs: BoundaryInterval[];
  surahs: Array<BoundaryInterval & { name: string; versesCount: number }>;
}

let cachedBoundaries: CachedBoundaries | null = null;

function buildQuranBoundaries(): CachedBoundaries {
  if (cachedBoundaries) return cachedBoundaries;

  const pages: BoundaryInterval[] = [];
  for (let p = 1; p <= 604; p++) {
    const segments = QURAN_PAGE_INDEX[String(p) as keyof typeof QURAN_PAGE_INDEX];
    if (!segments) continue;
    const first = segments[0];
    const last = segments[segments.length - 1];
    const startAbs = QuranMath.getAbsoluteAyahIndex(first.surahNumber, first.startAyah);
    const endAbs = QuranMath.getAbsoluteAyahIndex(last.surahNumber, last.endAyah);
    if (startAbs > 0 && endAbs >= startAbs) {
      pages.push({ index: p, startAbs, endAbs });
    }
  }

  const rubs: BoundaryInterval[] = [];
  for (let q = 1; q <= 240; q++) {
    const startInfo = QURAN_HIZB_QUARTER_STARTS[String(q) as keyof typeof QURAN_HIZB_QUARTER_STARTS];
    if (!startInfo) continue;
    const startAbs = QuranMath.getAbsoluteAyahIndex(startInfo.surahNumber, startInfo.ayahNumber);
    let endAbs = TOTAL_QURAN_VERSES;
    if (q < 240) {
      const nextInfo = QURAN_HIZB_QUARTER_STARTS[String(q + 1) as keyof typeof QURAN_HIZB_QUARTER_STARTS];
      if (nextInfo) {
        const nextStartAbs = QuranMath.getAbsoluteAyahIndex(nextInfo.surahNumber, nextInfo.ayahNumber);
        if (nextStartAbs > startAbs) {
          endAbs = nextStartAbs - 1;
        }
      }
    }
    if (startAbs > 0 && endAbs >= startAbs) {
      rubs.push({ index: q, startAbs, endAbs });
    }
  }

  const hizbs: BoundaryInterval[] = [];
  for (let h = 1; h <= 60; h++) {
    const firstRub = rubs[(h - 1) * 4];
    const lastRub = rubs[h * 4 - 1];
    if (firstRub && lastRub) {
      hizbs.push({ index: h, startAbs: firstRub.startAbs, endAbs: lastRub.endAbs });
    }
  }

  const juzs: BoundaryInterval[] = [];
  for (let j = 1; j <= 30; j++) {
    const startInfo = QURAN_JUZ_STARTS[String(j) as keyof typeof QURAN_JUZ_STARTS];
    if (!startInfo) continue;
    const startAbs = QuranMath.getAbsoluteAyahIndex(startInfo.surahNumber, startInfo.ayahNumber);
    let endAbs = TOTAL_QURAN_VERSES;
    if (j < 30) {
      const nextInfo = QURAN_JUZ_STARTS[String(j + 1) as keyof typeof QURAN_JUZ_STARTS];
      if (nextInfo) {
        const nextStartAbs = QuranMath.getAbsoluteAyahIndex(nextInfo.surahNumber, nextInfo.ayahNumber);
        if (nextStartAbs > startAbs) {
          endAbs = nextStartAbs - 1;
        }
      }
    }
    if (startAbs > 0 && endAbs >= startAbs) {
      juzs.push({ index: j, startAbs, endAbs });
    }
  }

  const surahs: Array<BoundaryInterval & { name: string; versesCount: number }> = [];
  for (const surah of ALL_SURAHS) {
    const startAbs = QuranMath.getAbsoluteAyahIndex(surah.number, 1);
    const endAbs = QuranMath.getAbsoluteAyahIndex(surah.number, surah.versesCount);
    if (startAbs > 0 && endAbs >= startAbs) {
      surahs.push({
        index: surah.number,
        name: surah.name,
        versesCount: surah.versesCount,
        startAbs,
        endAbs,
      });
    }
  }

  cachedBoundaries = { pages, rubs, hizbs, juzs, surahs };
  return cachedBoundaries;
}

function formatRangeAr(startCoord: VerseCoordinate, endCoord: VerseCoordinate): string {
  const startSurah = QuranMath.getSurah(startCoord.surahNumber);
  const endSurah = QuranMath.getSurah(endCoord.surahNumber);
  const startName = startSurah?.name || `سورة ${startCoord.surahNumber}`;
  const endName = endSurah?.name || `سورة ${endCoord.surahNumber}`;
  if (startCoord.surahNumber === endCoord.surahNumber) {
    return `${startName} (${startCoord.ayahNumber}-${endCoord.ayahNumber})`;
  }
  return `${startName} ${startCoord.ayahNumber} ← ${endName} ${endCoord.ayahNumber}`;
}

function createMilestoneFromAbs(
  kind: PlanMilestoneKind,
  labelAr: string,
  descriptionPrefix: string,
  startAbs: number,
  endAbs: number,
  priority: number,
  revisionType: 'minor' | 'major'
): PlanConsolidationMilestone {
  const safeStartAbs = Math.max(1, Math.min(TOTAL_QURAN_VERSES, startAbs));
  const safeEndAbs = Math.max(safeStartAbs, Math.min(TOTAL_QURAN_VERSES, endAbs));
  const startCoord = QuranMath.getCoordinateFromAbsoluteIndex(safeStartAbs);
  const endCoord = QuranMath.getCoordinateFromAbsoluteIndex(safeEndAbs);
  const versesCount = safeEndAbs - safeStartAbs + 1;
  const isSingleSurah = startCoord.surahNumber === endCoord.surahNumber;
  const surahMeta = isSingleSurah ? QuranMath.getSurah(startCoord.surahNumber) : undefined;
  const rangeText = formatRangeAr(startCoord, endCoord);

  return {
    kind,
    labelAr,
    description: `${descriptionPrefix}: ${rangeText}`,
    startCoord,
    endCoord,
    ...(isSingleSurah
      ? {
          surahNumber: startCoord.surahNumber,
          surahName: surahMeta?.name,
          startAyah: startCoord.ayahNumber,
          endAyah: endCoord.ayahNumber,
        }
      : {}),
    versesCount,
    estimatedMinutes: QuranMath.estimateRevisionMinutes(versesCount, revisionType),
    priority,
  };
}

export interface DayMilestoneEvaluation {
  minorMilestone?: PlanConsolidationMilestone;
  majorMilestone?: PlanConsolidationMilestone;
  firedMilestones: PlanConsolidationMilestone[];
}

export interface ConsolidationBoundaryChunk {
  start: VerseCoordinate;
  end: VerseCoordinate;
  totalVerses: number;
}

/**
 * Slices a Quranic range into daily memorization chunks while respecting
 * Surah boundaries AND (when pace <= 20 verses/day) Rub' al-Hizb boundaries,
 * so the learner finishes an entire Rub' cleanly and recites it before starting the next Rub'.
 */
export function sliceRangeAtConsolidationBoundaries(
  startCoord: VerseCoordinate,
  endCoord: VerseCoordinate,
  chunkSizeVerses: number
): ConsolidationBoundaryChunk[] {
  const safeChunk = Math.max(1, Math.trunc(chunkSizeVerses));
  if (safeChunk > 20) {
    return QuranMath.sliceRangeIntoChunks(startCoord, endCoord, safeChunk);
  }

  const boundaries = buildQuranBoundaries();
  const startAbs = QuranMath.getAbsoluteAyahIndex(startCoord.surahNumber, startCoord.ayahNumber);
  const endAbs = QuranMath.getAbsoluteAyahIndex(endCoord.surahNumber, endCoord.ayahNumber);
  if (startAbs <= 0 || endAbs < startAbs) return [];

  const majorStops = new Set<number>();
  for (const rub of boundaries.rubs) {
    if (rub.endAbs >= startAbs && rub.endAbs < endAbs) {
      majorStops.add(rub.endAbs);
    }
  }
  for (const surah of boundaries.surahs) {
    if (surah.endAbs >= startAbs && surah.endAbs < endAbs) {
      majorStops.add(surah.endAbs);
    }
  }

  const sortedStops = Array.from(majorStops).sort((a, b) => a - b);
  const chunks: ConsolidationBoundaryChunk[] = [];
  let cursorAbs = startAbs;
  let stopPtr = 0;

  while (cursorAbs <= endAbs) {
    while (stopPtr < sortedStops.length && sortedStops[stopPtr] < cursorAbs) {
      stopPtr++;
    }
    let chunkEndAbs = Math.min(endAbs, cursorAbs + safeChunk - 1);
    if (stopPtr < sortedStops.length && sortedStops[stopPtr] <= chunkEndAbs) {
      chunkEndAbs = sortedStops[stopPtr];
    }
    const start = QuranMath.getCoordinateFromAbsoluteIndex(cursorAbs);
    const end = QuranMath.getCoordinateFromAbsoluteIndex(chunkEndAbs);
    chunks.push({
      start,
      end,
      totalVerses: chunkEndAbs - cursorAbs + 1,
    });
    cursorAbs = chunkEndAbs + 1;
  }

  return chunks;
}

export function createPlanConsolidationTracker(
  planStart: VerseCoordinate,
  planEnd: VerseCoordinate,
  options?: { dailyPaceVerses?: number }
) {
  const boundaries = buildQuranBoundaries();
  const planStartAbs = QuranMath.getAbsoluteAyahIndex(planStart.surahNumber, planStart.ayahNumber);
  const planEndAbs = QuranMath.getAbsoluteAyahIndex(planEnd.surahNumber, planEnd.ayahNumber);
  const dailyPaceVerses = options?.dailyPaceVerses ?? 15;

  const completedPages: Array<{ pageNumber: number; startAbs: number; endAbs: number }> = [];
  const completedRubs: Array<{ rubNumber: number; startAbs: number; endAbs: number }> = [];
  const emittedPageIds = new Set<number>();
  const emittedRubIds = new Set<number>();
  const emittedHizbIds = new Set<number>();
  const emittedJuzIds = new Set<number>();
  const emittedSurahIds = new Set<number>();
  let deferredSinglePageMilestone: PlanConsolidationMilestone | undefined;

  return {
    advanceDay(taskStart: VerseCoordinate, taskEnd: VerseCoordinate): DayMilestoneEvaluation {
      const taskStartAbs = QuranMath.getAbsoluteAyahIndex(taskStart.surahNumber, taskStart.ayahNumber);
      const taskEndAbs = QuranMath.getAbsoluteAyahIndex(taskEnd.surahNumber, taskEnd.ayahNumber);
      if (taskStartAbs <= 0 || taskEndAbs < taskStartAbs || planStartAbs <= 0 || planEndAbs < planStartAbs) {
        return { firedMilestones: [] };
      }

      const minorCandidates: PlanConsolidationMilestone[] = [];
      const majorCandidates: PlanConsolidationMilestone[] = [];

      if (deferredSinglePageMilestone) {
        minorCandidates.push(deferredSinglePageMilestone);
        deferredSinglePageMilestone = undefined;
      }

      // 1. Page & Two-Page Consolidation Ladder
      for (const page of boundaries.pages) {
        if (page.endAbs < taskStartAbs) continue;
        if (page.endAbs > taskEndAbs) break;
        if (emittedPageIds.has(page.index)) continue;
        if (page.endAbs < planStartAbs) continue;

        emittedPageIds.add(page.index);
        const clampedStart = Math.max(planStartAbs, page.startAbs);
        completedPages.push({
          pageNumber: page.index,
          startAbs: clampedStart,
          endAbs: page.endAbs,
        });

        if (completedPages.length >= 2 && completedPages.length % 2 === 0) {
          deferredSinglePageMilestone = undefined;
          const prevPage = completedPages[completedPages.length - 2];
          const currPage = completedPages[completedPages.length - 1];
          minorCandidates.push(
            createMilestoneFromAbs(
              'two_pages',
              `تسميع صفحتين (ص ${prevPage.pageNumber}–${currPage.pageNumber})`,
              `محطة تثبيت: تسميع الصفحتين معاً في الماضي القريب (ص ${prevPage.pageNumber}–${currPage.pageNumber})`,
              prevPage.startAbs,
              currPage.endAbs,
              20,
              'minor'
            )
          );
        } else if (clampedStart < taskStartAbs) {
          // User memorized less than a full page per day and just completed this page
          minorCandidates.push(
            createMilestoneFromAbs(
              'page',
              `تسميع الصفحة كاملة (ص ${page.index})`,
              `محطة تثبيت: تسميع الصفحة كاملة في الماضي القريب (ص ${page.index})`,
              clampedStart,
              page.endAbs,
              10,
              'minor'
            )
          );
        } else if (dailyPaceVerses < 12 && page.endAbs < planEndAbs) {
          // Short Mushaf page (e.g. p. 2 with 5 ayahs) completed in 1 day while learner pace < 1 page:
          // schedule full-page near-past recitation on the next active day!
          deferredSinglePageMilestone = createMilestoneFromAbs(
            'page',
            `تسميع الصفحة كاملة (ص ${page.index})`,
            `محطة تثبيت: تسميع الصفحة كاملة في الماضي القريب (ص ${page.index})`,
            clampedStart,
            page.endAbs,
            12,
            'minor'
          );
        }
      }

      // 2. Rub' & Half-Hizb (Two Rub's) Consolidation Ladder
      for (const rub of boundaries.rubs) {
        if (rub.endAbs < taskStartAbs) continue;
        if (rub.endAbs > taskEndAbs) break;
        if (emittedRubIds.has(rub.index)) continue;
        if (rub.endAbs < planStartAbs) continue;

        emittedRubIds.add(rub.index);
        const clampedStart = Math.max(planStartAbs, rub.startAbs);
        completedRubs.push({
          rubNumber: rub.index,
          startAbs: clampedStart,
          endAbs: rub.endAbs,
        });

        if (
          completedRubs.length >= 2 &&
          completedRubs.length % 2 === 0 &&
          completedRubs[completedRubs.length - 2].startAbs < taskStartAbs
        ) {
          const prevRub = completedRubs[completedRubs.length - 2];
          const currRub = completedRubs[completedRubs.length - 1];
          majorCandidates.push(
            createMilestoneFromAbs(
              'half_hizb',
              'تسميع ربعَين معاً (نصف حزب)',
              `محطة تثبيت: تسميع الربعَين معاً قبل مواصلة الحفظ (ربع ${prevRub.rubNumber}–${currRub.rubNumber})`,
              prevRub.startAbs,
              currRub.endAbs,
              40,
              'major'
            )
          );
        } else if (clampedStart < taskStartAbs) {
          majorCandidates.push(
            createMilestoneFromAbs(
              'rub',
              `تسميع الربع كاملاً (ربع ${rub.index})`,
              `محطة تثبيت: تسميع الربع كاملاً على بعضه قبل بدء الربع الجديد`,
              clampedStart,
              rub.endAbs,
              30,
              'major'
            )
          );
        }
      }

      // 3. Full Hizb Consolidation (fires if plan covers at least 70% of the Hizb, e.g. starting at 2:1)
      for (const hizb of boundaries.hizbs) {
        if (hizb.endAbs < taskStartAbs) continue;
        if (hizb.endAbs > taskEndAbs) break;
        if (emittedHizbIds.has(hizb.index)) continue;
        const clampedStart = Math.max(planStartAbs, hizb.startAbs);
        const totalInHizb = Math.max(1, hizb.endAbs - hizb.startAbs + 1);
        const coveredFraction = (hizb.endAbs - clampedStart + 1) / totalInHizb;
        if (clampedStart >= taskStartAbs || coveredFraction < 0.7) continue;

        emittedHizbIds.add(hizb.index);
        majorCandidates.push(
          createMilestoneFromAbs(
            'hizb',
            `تسميع الحزب ${hizb.index} كاملاً`,
            `محطة تثبيت كبرى: تسميع الحزب ${hizb.index} كاملاً`,
            clampedStart,
            hizb.endAbs,
            50,
            'major'
          )
        );
      }

      // 4. Full Juz Consolidation (fires if plan covers at least 70% of the Juz, e.g. Al-Baqarah 2:1-141)
      for (const juz of boundaries.juzs) {
        if (juz.endAbs < taskStartAbs) continue;
        if (juz.endAbs > taskEndAbs) break;
        if (emittedJuzIds.has(juz.index)) continue;
        const clampedStart = Math.max(planStartAbs, juz.startAbs);
        const totalInJuz = Math.max(1, juz.endAbs - juz.startAbs + 1);
        const coveredFraction = (juz.endAbs - clampedStart + 1) / totalInJuz;
        if (clampedStart >= taskStartAbs || coveredFraction < 0.7) continue;

        emittedJuzIds.add(juz.index);
        majorCandidates.push(
          createMilestoneFromAbs(
            'juz',
            `تسميع الجزء ${juz.index} كاملاً`,
            `محطة تثبيت كبرى: تسميع الجزء ${juz.index} كاملاً`,
            clampedStart,
            juz.endAbs,
            60,
            'major'
          )
        );
      }

      // 5. Full Surah Consolidation (multi-day surah completed)
      for (const surah of boundaries.surahs) {
        if (surah.endAbs < taskStartAbs) continue;
        if (surah.endAbs > taskEndAbs) break;
        if (emittedSurahIds.has(surah.index)) continue;
        if (planStartAbs > surah.startAbs || surah.startAbs >= taskStartAbs) continue;

        emittedSurahIds.add(surah.index);
        majorCandidates.push(
          createMilestoneFromAbs(
            'surah',
            `تسميع سورة ${surah.name} كاملة`,
            `محطة ختام السورة: تسميع سورة ${surah.name} كاملة متصلة`,
            surah.startAbs,
            surah.endAbs,
            70,
            'major'
          )
        );
      }

      minorCandidates.sort((a, b) => b.priority - a.priority);
      majorCandidates.sort((a, b) => b.priority - a.priority);

      const minorMilestone = minorCandidates[0];
      const majorMilestone = majorCandidates[0];
      const firedMilestones = [
        ...(minorMilestone ? [minorMilestone] : []),
        ...(majorMilestone ? [majorMilestone] : []),
      ];

      return { minorMilestone, majorMilestone, firedMilestones };
    },
  };
}

export interface PlanMilestoneSummary {
  total: number;
  pages: number;
  twoPages: number;
  rubs: number;
  halfHizbs: number;
  hizbs: number;
  juzs: number;
  surahs: number;
}

export function summarizeScheduleMilestones(
  schedule: ReadonlyArray<{
    minorRevisionTask?: { milestoneKind?: PlanMilestoneKind };
    majorRevisionTask?: { milestoneKind?: PlanMilestoneKind };
  }>
): PlanMilestoneSummary {
  const summary: PlanMilestoneSummary = {
    total: 0,
    pages: 0,
    twoPages: 0,
    rubs: 0,
    halfHizbs: 0,
    hizbs: 0,
    juzs: 0,
    surahs: 0,
  };

  for (const day of schedule) {
    const kinds = [day.minorRevisionTask?.milestoneKind, day.majorRevisionTask?.milestoneKind];
    for (const kind of kinds) {
      if (!kind) continue;
      summary.total += 1;
      if (kind === 'page') summary.pages += 1;
      else if (kind === 'two_pages') summary.twoPages += 1;
      else if (kind === 'rub') summary.rubs += 1;
      else if (kind === 'half_hizb') summary.halfHizbs += 1;
      else if (kind === 'hizb') summary.hizbs += 1;
      else if (kind === 'juz') summary.juzs += 1;
      else if (kind === 'surah') summary.surahs += 1;
    }
  }

  return summary;
}
