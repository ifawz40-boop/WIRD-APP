import type { Ayah } from '../types/quran';
import { ALL_SURAHS } from '../data/quranMeta';
import { getAyahDisplayText, loadSurahVerses } from '../data/quranDataLoader';
import { MUTASHABIHAT_DATA } from '../data/mutashabihatData';

export type MutashabihMatchKind = 'e' | 'o' | 'c' | 'p';

export type CompactMutashabihTuple = [
  surahNumber: number,
  ayahNumber: number,
  kind: MutashabihMatchKind,
  score: number
];

export interface MutashabihatIndexPayload {
  v: number;
  source: string;
  totalAyahsScanned: number;
  indexedAyahsCount: number;
  entries: Record<string, CompactMutashabihTuple[]>;
}

export interface MutashabihDiffToken {
  word: string;
  isShared: boolean;
}

export interface ResolvedMutashabihMatch {
  id: string;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  kind: MutashabihMatchKind;
  kindLabelAr: string;
  score: number;
  targetAyah: Ayah;
  targetDisplayText: string;
  baseDiffTokens: MutashabihDiffToken[];
  targetDiffTokens: MutashabihDiffToken[];
  distinctionRule?: string;
}

const MUTASHABIHAT_INDEX_URL = '/data/mutashabihat-index.json';

let cachedIndex: MutashabihatIndexPayload | null = null;
let inflightLoad: Promise<MutashabihatIndexPayload | null> | null = null;

export function getMutashabihKindLabelAr(kind: MutashabihMatchKind): string {
  switch (kind) {
    case 'e':
      return 'تطابق لفظي تام';
    case 'o':
      return 'تشابه في المطلع';
    case 'c':
      return 'تشابه في الخاتمة';
    case 'p':
    default:
      return 'تشابه لفظي في موضع من الآية';
  }
}

export function normalizeArabicWordForMutashabihat(raw: string): string {
  return raw
    // Strip Arabic diacritics, waqf marks, rub-el-hizb, sajdah marks, and tatweel
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u063A\u0641-\u064A]/g, '')
    .trim();
}

/**
 * Pure deterministic word-level LCS diff between two verified Quran ayahs so the UI
 * highlights shared wording softly and visually distinguishes exact differing words.
 * Never modifies or rewrites the displayed Quranic tokens.
 */
export function tokenizeAyahForDiff(
  baseText: string,
  targetText: string
): {
  baseTokens: MutashabihDiffToken[];
  targetTokens: MutashabihDiffToken[];
} {
  const rawBase = baseText.trim().split(/\s+/).filter(Boolean);
  const rawTarget = targetText.trim().split(/\s+/).filter(Boolean);

  const normBase = rawBase.map(normalizeArabicWordForMutashabihat);
  const normTarget = rawTarget.map(normalizeArabicWordForMutashabihat);

  const m = rawBase.length;
  const n = rawTarget.length;

  // Guard for very long ayahs (e.g. Ayah al-Dayn): keep DP bounded and fast
  if (m * n > 25000) {
    const targetSet = new Set(normTarget.filter(Boolean));
    const baseSet = new Set(normBase.filter(Boolean));
    return {
      baseTokens: rawBase.map((word, idx) => ({
        word,
        isShared: Boolean(normBase[idx]) && targetSet.has(normBase[idx]),
      })),
      targetTokens: rawTarget.map((word, idx) => ({
        word,
        isShared: Boolean(normTarget[idx]) && baseSet.has(normTarget[idx]),
      })),
    };
  }

  // Standard LCS dynamic programming over normalized Arabic words
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    const bw = normBase[i];
    for (let j = n - 1; j >= 0; j--) {
      if (bw && bw === normTarget[j]) {
        row[j] = nextRow[j + 1] + 1;
      } else {
        row[j] = nextRow[j] >= row[j + 1] ? nextRow[j] : row[j + 1];
      }
    }
  }

  const sharedBase = new Uint8Array(m);
  const sharedTarget = new Uint8Array(n);
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (normBase[i] && normBase[i] === normTarget[j]) {
      sharedBase[i] = 1;
      sharedTarget[j] = 1;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }

  // Standalone waqf/sajdah marks (which normalize to '') inherit neutral shared styling
  return {
    baseTokens: rawBase.map((word, idx) => ({
      word,
      isShared: !normBase[idx] ? true : sharedBase[idx] === 1,
    })),
    targetTokens: rawTarget.map((word, idx) => ({
      word,
      isShared: !normTarget[idx] ? true : sharedTarget[idx] === 1,
    })),
  };
}

/**
 * Looks up any curated scholarly distinction rule from MUTASHABIHAT_DATA for an exact pair.
 */
export function findCuratedDistinctionRule(
  surahA: number,
  ayahA: number,
  surahB: number,
  ayahB: number
): string | undefined {
  for (const item of MUTASHABIHAT_DATA) {
    const forward =
      item.surah1.surahNumber === surahA &&
      item.surah1.ayahNumber === ayahA &&
      item.surah2.surahNumber === surahB &&
      item.surah2.ayahNumber === ayahB;
    const reverse =
      item.surah2.surahNumber === surahA &&
      item.surah2.ayahNumber === ayahA &&
      item.surah1.surahNumber === surahB &&
      item.surah1.ayahNumber === ayahB;
    if (forward || reverse) {
      return item.distinctionRule;
    }
  }
  return undefined;
}

export function setMutashabihatIndexForTesting(payload: MutashabihatIndexPayload | null): void {
  cachedIndex = payload;
  inflightLoad = null;
}

export async function loadMutashabihatIndex(): Promise<MutashabihatIndexPayload | null> {
  if (cachedIndex) return cachedIndex;
  if (inflightLoad) return inflightLoad;
  if (typeof fetch !== 'function') return null;

  inflightLoad = (async () => {
    try {
      const response = await fetch(MUTASHABIHAT_INDEX_URL, { cache: 'force-cache' });
      if (!response.ok) return null;
      const parsed = (await response.json()) as MutashabihatIndexPayload;
      if (!parsed || typeof parsed !== 'object' || !parsed.entries) return null;
      cachedIndex = parsed;
      return parsed;
    } catch {
      return null;
    } finally {
      inflightLoad = null;
    }
  })();

  return inflightLoad;
}

/**
 * Fallback tuples derived strictly from exact curated pairs if the static JSON index
 * is unavailable (e.g. first offline load before SW cache). Never returns unrelated ayahs.
 */
function getCuratedFallbackTuples(surahNumber: number, ayahNumber: number): CompactMutashabihTuple[] {
  const results: CompactMutashabihTuple[] = [];
  for (const item of MUTASHABIHAT_DATA) {
    if (item.surah1.surahNumber === surahNumber && item.surah1.ayahNumber === ayahNumber) {
      results.push([item.surah2.surahNumber, item.surah2.ayahNumber, 'p', 94]);
    } else if (item.surah2.surahNumber === surahNumber && item.surah2.ayahNumber === ayahNumber) {
      results.push([item.surah1.surahNumber, item.surah1.ayahNumber, 'p', 94]);
    }
  }
  return results;
}

async function resolveSafeAyahDisplayText(ayah: Ayah): Promise<string> {
  try {
    const text = await getAyahDisplayText(ayah);
    if (typeof text === 'string' && text.trim()) return text.trim();
  } catch {
    // Graceful fallback to canonical Uthmani text (e.g. in Node/tsx unit test runner)
  }
  return (ayah.text || '').trim();
}

/**
 * Resolves real, verified exact-ayah Mutashabihat for `(surahNumber, ayahNumber)`
 * using the deterministic full-Quran index + canonical verified Uthmani text.
 * Returns an empty array when this ayah has no genuine verbal Mutashabihat —
 * NEVER substitutes unrelated ayahs from the same surah.
 */
export async function getMutashabihatForAyah(
  surahNumber: number,
  ayahNumber: number,
  baseAyahText?: string
): Promise<ResolvedMutashabihMatch[]> {
  const index = await loadMutashabihatIndex();
  const key = `${surahNumber}:${ayahNumber}`;
  const rawTuples: CompactMutashabihTuple[] =
    index?.entries[key] ?? getCuratedFallbackTuples(surahNumber, ayahNumber);

  if (!rawTuples.length) return [];

  // Ensure base ayah verified text is available for accurate word-diff highlighting
  let resolvedBaseText = typeof baseAyahText === 'string' ? baseAyahText.trim() : '';
  if (!resolvedBaseText) {
    try {
      const baseVerses = await loadSurahVerses(surahNumber);
      const baseAyah = baseVerses.find((v) => v.numberInSurah === ayahNumber);
      if (baseAyah) {
        resolvedBaseText = await resolveSafeAyahDisplayText(baseAyah);
      }
    } catch {
      // Proceed gracefully
    }
  }

  // Batch load unique target surahs in parallel
  const uniqueSurahs = Array.from(new Set(rawTuples.map(([s]) => s)));
  const surahVersesMap = new Map<number, Ayah[]>();
  await Promise.all(
    uniqueSurahs.map(async (sNum) => {
      try {
        const verses = await loadSurahVerses(sNum);
        surahVersesMap.set(sNum, verses);
      } catch {
        surahVersesMap.set(sNum, []);
      }
    })
  );

  const resolved: ResolvedMutashabihMatch[] = [];
  const seenKeys = new Set<string>();

  for (const [targetSurah, targetAyahNum, kind, score] of rawTuples) {
    if (targetSurah === surahNumber && targetAyahNum === ayahNumber) continue;
    const targetKey = `${targetSurah}:${targetAyahNum}`;
    if (seenKeys.has(targetKey)) continue;
    seenKeys.add(targetKey);

    const targetVerses = surahVersesMap.get(targetSurah);
    const targetAyah = targetVerses?.find((v) => v.numberInSurah === targetAyahNum);
    if (!targetAyah) continue;

    const targetDisplayText = await resolveSafeAyahDisplayText(targetAyah);
    const surahMeta = ALL_SURAHS[targetSurah - 1];
    const { baseTokens, targetTokens } = tokenizeAyahForDiff(
      resolvedBaseText,
      targetDisplayText
    );

    resolved.push({
      id: `${key}->${targetKey}`,
      surahNumber: targetSurah,
      surahName: surahMeta?.name || `سورة ${targetSurah}`,
      ayahNumber: targetAyahNum,
      kind,
      kindLabelAr: getMutashabihKindLabelAr(kind),
      score,
      targetAyah,
      targetDisplayText,
      baseDiffTokens: baseTokens,
      targetDiffTokens: targetTokens,
      distinctionRule: findCuratedDistinctionRule(
        surahNumber,
        ayahNumber,
        targetSurah,
        targetAyahNum
      ),
    });
  }

  return resolved;
}
