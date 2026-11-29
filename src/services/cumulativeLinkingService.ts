import { StorageService } from './storageService';

export type CumulativeWindowMode = 'from_start' | 'last_n';
export type CumulativeWindowSize = 3 | 5 | 7 | 10;
export type CumulativeMemorizationMethod =
  | 'classic_ayah_link'
  | 'three_by_three'
  | 'halves_page_link'
  | 'five_fortresses';

export type AyahMemorizationStage =
  | 'listen_repeat'
  | 'conceal_recall'
  | 'cumulative_bridge'
  | 'connected_loop'
  | 'mastered';

export const CUMULATIVE_WINDOW_SIZES: readonly CumulativeWindowSize[] = [3, 5, 7, 10] as const;

export interface CumulativeMethodMeta {
  id: CumulativeMemorizationMethod;
  labelAr: string;
  shortLabelAr: string;
  originAr: string;
  summaryAr: string;
  bestForAr: string;
  recommendedRepeats: number;
  usesOverviewStage: boolean;
  usesWindowSelector: boolean;
}

export const CUMULATIVE_METHOD_PRESETS: readonly CumulativeMethodMeta[] = [
  {
    id: 'classic_ayah_link',
    labelAr: 'التراكمية الكلاسيكية (آية بآية مع الربط)',
    shortLabelAr: 'آية بآية (القاسم)',
    originAr: 'طريقة الشيخ عبد المحسن القاسم والحلقات التقليدية',
    summaryAr: 'تحفظ الآية الأولى بالتكرار، ثم الثانية وتربط (1–2)، ثم الثالثة وتربط (1–3) حتى يثبت المقطع كاملاً.',
    bestForAr: 'مثالية للأوراد اليومية (3 إلى 10 آيات) والرسوخ العميق',
    recommendedRepeats: 5,
    usesOverviewStage: false,
    usesWindowSelector: true,
  },
  {
    id: 'three_by_three',
    labelAr: 'التجزئة والربط الثلاثي (3×3)',
    shortLabelAr: 'الربط الثلاثي (3×3)',
    originAr: 'طريقة تقسيم الوجه إلى ثلاثيات مترابطة',
    summaryAr: 'تُقسِّم الجلسة تلقائياً لمجموعات من 3 آيات؛ تُتقن كل ثلاثية وتربطها، ثم تدمجها بما قبلها دون إرهاق.',
    bestForAr: 'عملية جداً للوجوه الطويلة والآيات القصيرة والمتوسطة',
    recommendedRepeats: 3,
    usesOverviewStage: false,
    usesWindowSelector: false,
  },
  {
    id: 'halves_page_link',
    labelAr: 'تقسيم الوجه (نصفين أو ثلاثة أثلاث)',
    shortLabelAr: 'تقسيم الوجه',
    originAr: 'طريقة الحفّاظ في تقسيم الصفحة ودمج أجزائها',
    summaryAr: 'تُقسِّم الورد إلى نصفين (أو 3 أثلاث إن زاد عن 9 آيات)؛ تُحكم كل قسم مستقلاً ثم تجمع الوجه كاملاً متصلاً.',
    bestForAr: 'مناسبة لحفظ صفحة كاملة أو نصف وجه بسرعة وتنظيم',
    recommendedRepeats: 3,
    usesOverviewStage: false,
    usesWindowSelector: false,
  },
  {
    id: 'five_fortresses',
    labelAr: 'منهج الحصون الخمسة (التحضير والربط)',
    shortLabelAr: 'الحصون الخمسة',
    originAr: 'منهج الشيخ د. سعيد أبو العلا حمزة',
    summaryAr: 'تبدأ بتهيئة واستماع للمقطع كاملاً بالنظر، ثم حفظ وتكرار وتسميع كل آية غيباً، ثم ربط المقطع متصلاً 3 مرات.',
    bestForAr: 'أقوى منهجية لمنع التفلّت وبناء ذاكرة بصرية وسمعية معاً',
    recommendedRepeats: 5,
    usesOverviewStage: true,
    usesWindowSelector: true,
  },
] as const;

export function getCumulativeMethodMeta(method: CumulativeMemorizationMethod): CumulativeMethodMeta {
  return (
    CUMULATIVE_METHOD_PRESETS.find(item => item.id === method) ||
    CUMULATIVE_METHOD_PRESETS[0]
  );
}

export function normalizeCumulativeMethod(value: unknown): CumulativeMemorizationMethod {
  if (
    value === 'classic_ayah_link' ||
    value === 'three_by_three' ||
    value === 'halves_page_link' ||
    value === 'five_fortresses'
  ) {
    return value;
  }
  return 'classic_ayah_link';
}

export interface CumulativeBlock {
  id: number;
  labelAr: string;
  startIndex: number;
  endIndex: number;
}

export function buildCumulativeBlocks(
  totalAyahs: number,
  method: CumulativeMemorizationMethod
): CumulativeBlock[] {
  if (totalAyahs <= 0) return [];

  if (method === 'three_by_three') {
    const blocks: CumulativeBlock[] = [];
    const step = 3;
    for (let start = 0; start < totalAyahs; start += step) {
      const end = Math.min(totalAyahs - 1, start + step - 1);
      const id = blocks.length + 1;
      blocks.push({
        id,
        labelAr: `المجموعة ${id}`,
        startIndex: start,
        endIndex: end,
      });
    }
    return blocks;
  }

  if (method === 'halves_page_link') {
    if (totalAyahs <= 3) {
      return [{ id: 1, labelAr: 'المقطع كاملاً', startIndex: 0, endIndex: totalAyahs - 1 }];
    }
    const parts = totalAyahs >= 10 ? 3 : 2;
    const blocks: CumulativeBlock[] = [];
    const baseSize = Math.floor(totalAyahs / parts);
    const remainder = totalAyahs % parts;
    const partNames = parts === 3 ? ['الثلث الأول', 'الثلث الثاني', 'الثلث الثالث'] : ['النصف الأول', 'النصف الثاني'];
    let cursor = 0;
    for (let i = 0; i < parts; i++) {
      const size = baseSize + (i < remainder ? 1 : 0);
      const end = Math.min(totalAyahs - 1, cursor + size - 1);
      blocks.push({
        id: i + 1,
        labelAr: partNames[i],
        startIndex: cursor,
        endIndex: end,
      });
      cursor = end + 1;
    }
    return blocks;
  }

  return [{ id: 1, labelAr: 'المقطع الكامل', startIndex: 0, endIndex: totalAyahs - 1 }];
}

export interface RecommendedLinkRange {
  startIndex: number;
  endIndex: number;
  isBlockBoundary: boolean;
  isFullPassageMerge: boolean;
  labelAr: string;
}

export function getRecommendedLinkRange(params: {
  method: CumulativeMemorizationMethod;
  currentIndex: number;
  totalAyahs: number;
  windowMode: CumulativeWindowMode;
  windowSize: CumulativeWindowSize;
}): RecommendedLinkRange {
  const { method, totalAyahs, windowMode, windowSize } = params;
  if (totalAyahs <= 0) {
    return {
      startIndex: 0,
      endIndex: 0,
      isBlockBoundary: false,
      isFullPassageMerge: false,
      labelAr: 'الربط التراكمي',
    };
  }

  const idx = Math.min(Math.max(0, Math.trunc(params.currentIndex)), totalAyahs - 1);

  if (method === 'three_by_three' || method === 'halves_page_link') {
    const blocks = buildCumulativeBlocks(totalAyahs, method);
    const currentBlock =
      blocks.find(b => idx >= b.startIndex && idx <= b.endIndex) || blocks[blocks.length - 1];
    const isBlockBoundary = idx === currentBlock.endIndex;
    const isLastBlock = currentBlock.id === blocks[blocks.length - 1].id;

    // Inside a block -> link from start of current block to current ayah.
    // At end of block 2+ -> bridge from start of session (0) through end of current block!
    const shouldBridgeFromStart = isBlockBoundary && currentBlock.id > 1;
    const startIndex = shouldBridgeFromStart ? 0 : currentBlock.startIndex;
    const labelAr = shouldBridgeFromStart
      ? isLastBlock
        ? 'دمج وربط كامل الورد'
        : `دمج ${currentBlock.labelAr} بما قبله`
      : `ربط داخل ${currentBlock.labelAr}`;

    return {
      startIndex,
      endIndex: idx,
      isBlockBoundary,
      isFullPassageMerge: shouldBridgeFromStart && isLastBlock,
      labelAr,
    };
  }

  const startIndex = getCumulativeLinkSliceStart(idx, windowMode, windowSize);
  return {
    startIndex,
    endIndex: idx,
    isBlockBoundary: idx === totalAyahs - 1,
    isFullPassageMerge: startIndex === 0 && idx === totalAyahs - 1,
    labelAr: startIndex === 0 ? 'الربط من أول الورد' : `ربط آخر ${idx - startIndex + 1} آيات`,
  };
}

export type GuidedStepKind =
  | 'prepare_overview'
  | 'repeat_ayah'
  | 'conceal_test'
  | 'link_and_master'
  | 'final_connect';

export interface GuidedCumulativeStep {
  kind: GuidedStepKind;
  stepNumber: number;
  totalSteps: number;
  titleAr: string;
  instructionAr: string;
  primaryActionLabelAr: string;
  linkStartIndex: number;
  linkEndIndex: number;
}

export function getNextGuidedCumulativeStep(params: {
  state: CumulativeSessionProgress;
  currentIndex: number;
  totalAyahs: number;
  repeatCount: number;
  targetRepeats: number;
  maskLevel: number;
  ayahNumbers: number[];
}): GuidedCumulativeStep {
  const { state, currentIndex, totalAyahs, repeatCount, targetRepeats, maskLevel, ayahNumbers } = params;
  const method = normalizeCumulativeMethod(state.method);
  const meta = getCumulativeMethodMeta(method);
  const safeIdx = Math.min(Math.max(0, currentIndex), Math.max(0, totalAyahs - 1));
  const currentAyahNo = ayahNumbers[safeIdx] ?? safeIdx + 1;
  const linkRange = getRecommendedLinkRange({
    method,
    currentIndex: safeIdx,
    totalAyahs,
    windowMode: state.windowMode,
    windowSize: state.windowSize,
  });
  const linkStartNo = ayahNumbers[linkRange.startIndex] ?? linkRange.startIndex + 1;
  const linkEndNo = ayahNumbers[linkRange.endIndex] ?? currentAyahNo;

  const isMastered = state.masteredIndices.includes(safeIdx);
  const isRecallVerified = state.recallVerifiedIndices.includes(safeIdx);
  const allMastered = totalAyahs > 0 && state.masteredIndices.length >= totalAyahs;
  const requiredPrepRepeats = Math.max(2, Math.min(meta.recommendedRepeats, Math.ceil(targetRepeats * 0.5)));

  // Step 0 for Five Fortresses: overview preparation
  if (meta.usesOverviewStage && !state.overviewCompleted && safeIdx === 0 && !isRecallVerified) {
    return {
      kind: 'prepare_overview',
      stepNumber: 1,
      totalSteps: 4,
      titleAr: 'التهيئة والقراءة بالنظر (الحصن الأول)',
      instructionAr: `اقرأ أو استمع لكامل المقطع (${ayahNumbers[0] ?? 1}–${ayahNumbers[totalAyahs - 1] ?? totalAyahs}) بالنظر مرة أو مرتين لفهم المعنى والربط قبل الحفظ.`,
      primaryActionLabelAr: 'أتممت التهيئة — ابدأ الحفظ',
      linkStartIndex: 0,
      linkEndIndex: Math.max(0, totalAyahs - 1),
    };
  }

  if (allMastered) {
    return {
      kind: 'final_connect',
      stepNumber: 4,
      totalSteps: 4,
      titleAr: 'الربط الختامي لكامل الورد',
      instructionAr: `أحسنت! أتقنت جميع الآيات (${totalAyahs}/${totalAyahs}). اسمع أو سمّع المقطع كاملاً متصلاً (${ayahNumbers[0] ?? 1}–${ayahNumbers[totalAyahs - 1] ?? totalAyahs}) ثم أتمّ الجلسة.`,
      primaryActionLabelAr: 'تشغيل الربط الختامي',
      linkStartIndex: 0,
      linkEndIndex: Math.max(0, totalAyahs - 1),
    };
  }

  if (!isRecallVerified && repeatCount < requiredPrepRepeats && maskLevel === 0) {
    return {
      kind: 'repeat_ayah',
      stepNumber: meta.usesOverviewStage ? 2 : 1,
      totalSteps: meta.usesOverviewStage ? 4 : 3,
      titleAr: `تكرار الآية ${currentAyahNo} وترسيخها (${repeatCount}/${requiredPrepRepeats})`,
      instructionAr: 'استمع للآية أو اقرأها بالنظر وكررها حتى يسهل نطقها، ثم انتقل فوراً لاختبار التسميع غيباً.',
      primaryActionLabelAr: `تكرار +1 (${repeatCount}/${requiredPrepRepeats})`,
      linkStartIndex: linkRange.startIndex,
      linkEndIndex: linkRange.endIndex,
    };
  }

  if (!isRecallVerified) {
    return {
      kind: 'conceal_test',
      stepNumber: meta.usesOverviewStage ? 3 : 2,
      totalSteps: meta.usesOverviewStage ? 4 : 3,
      titleAr: `تسميع الآية ${currentAyahNo} غيباً`,
      instructionAr:
        maskLevel === 0
          ? 'اخفِ كلمات الآية وجرّب تسميعها من ذاكرتك دون نظر، ثم أكّد تحقق الاسترجاع.'
          : 'الآية مخفية الآن — سمّعها غيباً بثبات، وإذا أتقنتها اضغط «أتممت التسميع غيباً».',
      primaryActionLabelAr: maskLevel === 0 ? 'إخفاء الآية للتسميع' : 'أتممت التسميع غيباً ✓',
      linkStartIndex: linkRange.startIndex,
      linkEndIndex: linkRange.endIndex,
    };
  }

  return {
    kind: 'link_and_master',
    stepNumber: meta.usesOverviewStage ? 4 : 3,
    totalSteps: meta.usesOverviewStage ? 4 : 3,
    titleAr:
      safeIdx > linkRange.startIndex
        ? `${linkRange.labelAr} (${linkStartNo}–${linkEndNo})`
        : `تثبيت إتقان الآية ${currentAyahNo}`,
    instructionAr:
      safeIdx > linkRange.startIndex
        ? `اربط الآن الآيات من ${linkStartNo} إلى ${linkEndNo} متصلة غيباً (أو استمع للربط)، ثم ثبّت الإتقان وانتقل للتالية.`
        : isMastered
          ? 'تم تثبيت إتقان هذه الآية — انتقل للآية التالية لبدء الربط التراكمي.'
          : 'أحسنت في التسميع غيباً! ثبّت إتقان الآية الآن وانتقل للآية التالية.',
    primaryActionLabelAr:
      safeIdx < totalAyahs - 1 ? 'تثبيت الإتقان والانتقال للتالية' : 'تثبيت إتقان الآية الأخيرة',
    linkStartIndex: linkRange.startIndex,
    linkEndIndex: linkRange.endIndex,
  };
}

export interface CumulativeSessionProgress {
  version: 1;
  scopeKey: string;
  surahNumber: number;
  startAyah: number;
  endAyah: number;
  currentIndex: number;
  stageByIndex: Record<number, AyahMemorizationStage>;
  listenCompletedIndices: number[];
  recallVerifiedIndices: number[];
  masteredIndices: number[];
  windowMode: CumulativeWindowMode;
  windowSize: CumulativeWindowSize;
  method?: CumulativeMemorizationMethod;
  overviewCompleted?: boolean;
  finalSegmentConfirmed: boolean;
  updatedAt: string;
}

const PROGRESS_STORAGE_KEY_PREFIX = 'wird_cumulative_session_v1_';
const PREFERRED_METHOD_STORAGE_KEY = 'wird_cumulative_preferred_method_v1';

export function buildCumulativeScopeKey(
  surahNumber: number,
  startAyah: number,
  endAyah: number
): string {
  return `${surahNumber}:${startAyah}:${endAyah}`;
}

export function normalizeCumulativeWindowSize(value: unknown): CumulativeWindowSize {
  const num = typeof value === 'number' ? value : Number(value);
  return (CUMULATIVE_WINDOW_SIZES as readonly number[]).includes(num)
    ? (num as CumulativeWindowSize)
    : 5;
}

export function getSavedPreferredCumulativeMethod(): CumulativeMemorizationMethod {
  if (typeof localStorage === 'undefined') return 'classic_ayah_link';
  try {
    const scope = StorageService.getStorageScope() || 'guest';
    const raw = localStorage.getItem(`${PREFERRED_METHOD_STORAGE_KEY}:${scope}`);
    return normalizeCumulativeMethod(raw);
  } catch {
    return 'classic_ayah_link';
  }
}

export function savePreferredCumulativeMethod(
  method: CumulativeMemorizationMethod
): CumulativeMemorizationMethod {
  const normalized = normalizeCumulativeMethod(method);
  if (typeof localStorage !== 'undefined') {
    try {
      const scope = StorageService.getStorageScope() || 'guest';
      localStorage.setItem(`${PREFERRED_METHOD_STORAGE_KEY}:${scope}`, normalized);
    } catch {
      // Ignore storage quota errors
    }
  }
  return normalized;
}

export function createInitialCumulativeProgress(
  surahNumber: number,
  startAyah: number,
  endAyah: number,
  method?: CumulativeMemorizationMethod
): CumulativeSessionProgress {
  return {
    version: 1,
    scopeKey: buildCumulativeScopeKey(surahNumber, startAyah, endAyah),
    surahNumber,
    startAyah,
    endAyah,
    currentIndex: 0,
    stageByIndex: { 0: 'listen_repeat' },
    listenCompletedIndices: [],
    recallVerifiedIndices: [],
    masteredIndices: [],
    windowMode: 'from_start',
    windowSize: 5,
    method: method ? normalizeCumulativeMethod(method) : getSavedPreferredCumulativeMethod(),
    overviewCompleted: false,
    finalSegmentConfirmed: false,
    updatedAt: new Date().toISOString()
  };
}

export function getCumulativeLinkSliceStart(
  targetIndex: number,
  windowMode: CumulativeWindowMode,
  windowSize: CumulativeWindowSize = 5
): number {
  const safeTarget = Math.max(0, Math.trunc(targetIndex));
  if (windowMode === 'from_start') return 0;
  const normalizedSize = normalizeCumulativeWindowSize(windowSize);
  return Math.max(0, safeTarget - normalizedSize + 1);
}

export function getCumulativeLinkSliceIndices(
  targetIndex: number,
  totalAyahs: number,
  windowMode: CumulativeWindowMode,
  windowSize: CumulativeWindowSize = 5
): number[] {
  if (totalAyahs <= 0) return [];
  const boundedTarget = Math.min(Math.max(0, Math.trunc(targetIndex)), totalAyahs - 1);
  const start = getCumulativeLinkSliceStart(boundedTarget, windowMode, windowSize);
  const result: number[] = [];
  for (let i = start; i <= boundedTarget; i++) {
    result.push(i);
  }
  return result;
}

function addUniqueSortedIndex(list: number[], index: number): number[] {
  if (list.includes(index)) return list;
  return [...list, index].sort((a, b) => a - b);
}

/**
 * Audio playback (single ayah or cumulative bridge) advances the acoustic familiarity
 * stage ONLY and strictly NEVER verifies recall or auto-marks an ayah as mastered.
 */
export function recordListeningProgress(
  state: CumulativeSessionProgress,
  index: number,
  isCumulativeBridge = false
): CumulativeSessionProgress {
  const existingStage = state.stageByIndex[index] || 'listen_repeat';
  const nextStage: AyahMemorizationStage = existingStage === 'mastered'
    ? 'mastered'
    : isCumulativeBridge && state.recallVerifiedIndices.includes(index)
      ? 'connected_loop'
      : existingStage === 'listen_repeat'
        ? 'conceal_recall'
        : existingStage;

  return {
    ...state,
    listenCompletedIndices: addUniqueSortedIndex(state.listenCompletedIndices, index),
    stageByIndex: {
      ...state.stageByIndex,
      [index]: nextStage
    },
    updatedAt: new Date().toISOString()
  };
}

/**
 * Explicit learner recall check (e.g. completing masked/blank recall check or explicit
 * confirmation that the learner recited from memory cleanly).
 */
export function recordRecallVerification(
  state: CumulativeSessionProgress,
  index: number
): CumulativeSessionProgress {
  const existingStage = state.stageByIndex[index] || 'listen_repeat';
  const nextStage: AyahMemorizationStage = existingStage === 'mastered'
    ? 'mastered'
    : index > 0
      ? 'cumulative_bridge'
      : 'connected_loop';

  return {
    ...state,
    recallVerifiedIndices: addUniqueSortedIndex(state.recallVerifiedIndices, index),
    stageByIndex: {
      ...state.stageByIndex,
      [index]: nextStage
    },
    updatedAt: new Date().toISOString()
  };
}

/**
 * Final mastery confirmation MUST require prior explicit recall verification
 * (`recallVerifiedIndices`). Never permit skipping recall verification via audio/next.
 */
export function confirmAyahMastery(
  state: CumulativeSessionProgress,
  index: number
): { state: CumulativeSessionProgress; confirmed: boolean; reasonAr?: string } {
  if (!state.recallVerifiedIndices.includes(index)) {
    return {
      state,
      confirmed: false,
      reasonAr: 'يرجى التحقق من الاسترجاع بدون نظر أولاً قبل تثبيت إتقان هذه الآية.'
    };
  }
  return {
    confirmed: true,
    state: {
      ...state,
      masteredIndices: addUniqueSortedIndex(state.masteredIndices, index),
      stageByIndex: {
        ...state.stageByIndex,
        [index]: 'mastered'
      },
      updatedAt: new Date().toISOString()
    }
  };
}

export function confirmFinalSegmentMastery(
  state: CumulativeSessionProgress
): CumulativeSessionProgress {
  return {
    ...state,
    finalSegmentConfirmed: true,
    updatedAt: new Date().toISOString()
  };
}

export function resetAyahStageForReview(
  state: CumulativeSessionProgress,
  index: number
): CumulativeSessionProgress {
  return {
    ...state,
    masteredIndices: state.masteredIndices.filter(i => i !== index),
    recallVerifiedIndices: state.recallVerifiedIndices.filter(i => i !== index),
    stageByIndex: {
      ...state.stageByIndex,
      [index]: 'conceal_recall'
    },
    finalSegmentConfirmed: false,
    updatedAt: new Date().toISOString()
  };
}

function getStorageKey(scopeKey: string): string {
  const scope = StorageService.getStorageScope() || 'guest';
  return `${PROGRESS_STORAGE_KEY_PREFIX}${scope}:${scopeKey}`;
}

export function loadCumulativeSessionProgress(
  surahNumber: number,
  startAyah: number,
  endAyah: number
): CumulativeSessionProgress {
  const fallback = createInitialCumulativeProgress(surahNumber, startAyah, endAyah);
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(getStorageKey(fallback.scopeKey));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CumulativeSessionProgress>;
    if (!parsed || parsed.scopeKey !== fallback.scopeKey) return fallback;
    const total = Math.max(1, endAyah - startAyah + 1);
    const validIndex = (i: unknown): i is number =>
      typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < total;

    const recallVerifiedIndices = Array.isArray(parsed.recallVerifiedIndices)
      ? Array.from(new Set(parsed.recallVerifiedIndices.filter(validIndex))).sort((a, b) => a - b)
      : [];
    const recallSet = new Set(recallVerifiedIndices);
    const masteredIndices = Array.isArray(parsed.masteredIndices)
      ? Array.from(new Set(parsed.masteredIndices.filter(i => validIndex(i) && recallSet.has(i)))).sort((a, b) => a - b)
      : [];
    const listenCompletedIndices = Array.isArray(parsed.listenCompletedIndices)
      ? Array.from(new Set(parsed.listenCompletedIndices.filter(validIndex))).sort((a, b) => a - b)
      : [];

    const stageByIndex: Record<number, AyahMemorizationStage> = {};
    if (parsed.stageByIndex && typeof parsed.stageByIndex === 'object') {
      for (const [k, v] of Object.entries(parsed.stageByIndex)) {
        const idx = Number(k);
        if (
          validIndex(idx) &&
          (v === 'listen_repeat' || v === 'conceal_recall' || v === 'cumulative_bridge' || v === 'connected_loop' || v === 'mastered')
        ) {
          stageByIndex[idx] = v === 'mastered' && !recallSet.has(idx) ? 'conceal_recall' : v;
        }
      }
    }

    return {
      version: 1,
      scopeKey: fallback.scopeKey,
      surahNumber,
      startAyah,
      endAyah,
      currentIndex: validIndex(parsed.currentIndex) ? parsed.currentIndex : 0,
      stageByIndex,
      listenCompletedIndices,
      recallVerifiedIndices,
      masteredIndices,
      windowMode: parsed.windowMode === 'last_n' ? 'last_n' : 'from_start',
      windowSize: normalizeCumulativeWindowSize(parsed.windowSize),
      method: parsed.method ? normalizeCumulativeMethod(parsed.method) : fallback.method,
      overviewCompleted: Boolean(parsed.overviewCompleted),
      finalSegmentConfirmed: Boolean(parsed.finalSegmentConfirmed),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : fallback.updatedAt
    };
  } catch {
    return fallback;
  }
}

export function saveCumulativeSessionProgress(state: CumulativeSessionProgress): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getStorageKey(state.scopeKey), JSON.stringify(state));
  } catch {
    // Graceful no-op if quota or private browsing blocks storage
  }
}

export type SessionStudyMethod = 'free' | 'cumulative_linking';
const STUDY_METHOD_KEY_PREFIX = 'wird_study_method_v1_';

function getStudyMethodKey(surahNumber: number, startAyah: number, endAyah: number): string {
  const scope = StorageService.getStorageScope() || 'guest';
  return `${STUDY_METHOD_KEY_PREFIX}${scope}:${buildCumulativeScopeKey(surahNumber, startAyah, endAyah)}`;
}

export function getSavedStudyMethod(
  surahNumber: number,
  startAyah: number,
  endAyah: number
): SessionStudyMethod {
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(getStudyMethodKey(surahNumber, startAyah, endAyah));
      if (saved === 'cumulative_linking' || saved === 'free') {
        return saved;
      }
    } catch {
      // Fall through to progress inspection
    }
  }
  const progress = loadCumulativeSessionProgress(surahNumber, startAyah, endAyah);
  if (progress.masteredIndices.length > 0 || progress.recallVerifiedIndices.length > 0) {
    return 'cumulative_linking';
  }
  return 'free';
}

export function saveStudyMethod(
  surahNumber: number,
  startAyah: number,
  endAyah: number,
  method: SessionStudyMethod
): SessionStudyMethod {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(getStudyMethodKey(surahNumber, startAyah, endAyah), method);
    } catch {
      // Ignore storage quota errors
    }
  }
  return method;
}

