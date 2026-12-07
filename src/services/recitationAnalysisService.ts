/**
 * Pure Arabic Quranic Recitation Analysis & Word-Level Alignment Service
 * ----------------------------------------------------------------------
 * Compares a Gemini audio transcription of a learner's recitation against
 * the verified local Quran corpus (`targetAyahs` from Tanzil Simple),
 * producing per-ayah error detection, word-level diffs, and initial
 * selection state for the user-permission modal before adding weak verses.
 *
 * Religious-content boundary invariant:
 * - Every `expectedText` and `wordDiffs[i].word` is sourced exclusively
 *   from the verified local Quran corpus.
 * - Weak verses are NEVER added automatically without explicit user permission
 *   and per-ayah checkbox review.
 */

export interface RecitationTargetAyahInput {
  ayahNumber: number;
  expectedText: string;
}

export type RecitationWordDiffState = 'matched' | 'missing' | 'substituted';

export interface RecitationWordDiff {
  word: string;
  state: RecitationWordDiffState;
  spokenWord?: string;
}

export type RecitationAyahStatus = 'mastered' | 'minor_slip' | 'needs_revision' | 'omitted';

export interface RecitationAyahAnalysisResult {
  ayahNumber: number;
  expectedText: string;
  recitedExcerpt: string;
  status: RecitationAyahStatus;
  hasError: boolean;
  accuracyPercent: number;
  matchedWordCount: number;
  missingWordCount: number;
  substitutedWordCount: number;
  totalWordCount: number;
  errorSummaryAr: string;
  wordDiffs: RecitationWordDiff[];
}

export interface RecitationAnalysisReport {
  surahNumber: number;
  surahName: string;
  model: string;
  recitedTranscript: string;
  isSilentOrUnintelligible: boolean;
  overallAccuracyPercent: number;
  totalAyahsCount: number;
  masteredAyahNumbers: number[];
  flaggedAyahNumbers: number[];
  requiresPermissionToAddWeakVerses: boolean;
  summaryMessageAr: string;
  ayahResults: RecitationAyahAnalysisResult[];
}

export interface RecitationSelectionDraftItem {
  ayahNumber: number;
  selectedForWeakVerses: boolean;
  hasDetectedError: boolean;
  alreadyInWeakVerses: boolean;
  status: RecitationAyahStatus;
  accuracyPercent: number;
  customNoteAr: string;
  errorSummaryAr: string;
  wordDiffs: RecitationWordDiff[];
}

const ARABIC_DIACRITICS_AND_MARKS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const NON_ARABIC_LETTER_RE = /[^\u0621-\u063A\u0641-\u064A\u0671]/g;

/**
 * Normalizes an Arabic word for forgiving lexical recitation comparison
 * (strips tashkeel/pause marks and normalizes common orthographic variants
 * such as Alef forms, Taa Marbuta/Haa, Alef Maqsura/Yaa, and Uthmani spellings).
 */
export function normalizeArabicWordForRecitation(rawWord: string): string {
  if (!rawWord) return '';
  let w = rawWord
    .replace(ARABIC_DIACRITICS_AND_MARKS_RE, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627') // آ أ إ ٱ -> ا
    .replace(/\u0649/g, '\u064A') // ى -> ي
    .replace(/\u0629/g, '\u0647') // ة -> ه
    .replace(/\u0624/g, '\u0648') // ؤ -> و
    .replace(/\u0626/g, '\u064A') // ئ -> ي
    .replace(/\u0621/g, '') // standalone hamza ء
    .replace(NON_ARABIC_LETTER_RE, '');

  // Handle common Uthmani vs standard orthography equivalences
  if (w === 'صلوه' || w === 'الصلوه') w = w.replace('صلوه', 'صلاه');
  if (w === 'زكوه' || w === 'الزكوه') w = w.replace('زكوه', 'زكاه');
  if (w === 'حيوه' || w === 'الحيوه') w = w.replace('حيوه', 'حياه');
  if (w === 'سموت' || w === 'السموت') w = w.replace('سموت', 'سماوات');
  if (w === 'رحمت') w = 'رحمه';
  if (w === 'نعمت') w = 'نعمه';
  return w;
}

/**
 * Tokenizes a Quranic or spoken Arabic string into visual words (preserving display text)
 * while skipping standalone Quranic pause symbols (۝, ۞, صلے, قلے, etc.).
 */
export function tokenizeRecitationWords(text: string): string[] {
  if (!text || typeof text !== 'string') return [];
  return text
    .trim()
    .split(/\s+/)
    .map(token => token.trim())
    .filter(token => {
      if (!token) return false;
      const norm = normalizeArabicWordForRecitation(token);
      return norm.length > 0;
    });
}

/**
 * Strips leading spoken Isti'adha ("أعوذ بالله من الشيطان الرجيم") and Basmala
 * ("بسم الله الرحمن الرحيم") from the spoken token array when the first target
 * ayah does not itself begin with those phrases.
 */
export function stripSpokenIstiadhaAndBasmala(
  spokenWords: string[],
  firstExpectedWords: string[]
): string[] {
  const result = [...spokenWords];
  const firstExpectedNorms = firstExpectedWords.slice(0, 4).map(normalizeArabicWordForRecitation);

  const matchesPrefix = (tokens: string[], patternNorms: string[]): boolean => {
    if (tokens.length < patternNorms.length) return false;
    for (let i = 0; i < patternNorms.length; i++) {
      if (normalizeArabicWordForRecitation(tokens[i]) !== patternNorms[i]) {
        return false;
      }
    }
    return true;
  };

  const istiadhaNorms = ['اعوذ', 'بالله', 'من', 'الشيطان', 'الرجيم'];
  if (
    !matchesPrefix(firstExpectedWords, istiadhaNorms) &&
    matchesPrefix(result, istiadhaNorms)
  ) {
    result.splice(0, istiadhaNorms.length);
  }

  const basmalaNorms = ['بسم', 'الله', 'الرحمن', 'الرحيم'];
  const expectedStartsWithBasmala =
    firstExpectedNorms.length >= 2 &&
    firstExpectedNorms[0] === 'بسم' &&
    firstExpectedNorms[1] === 'الله';
  if (!expectedStartsWithBasmala && matchesPrefix(result, basmalaNorms)) {
    result.splice(0, basmalaNorms.length);
  }

  return result;
}

/**
 * Computes character-level Levenshtein distance between two normalized Arabic words.
 */
export function computeNormalizedWordEditDistance(normA: string, normB: string): number {
  if (normA === normB) return 0;
  const m = normA.length;
  const n = normB.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prevDiag = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = normA[i - 1] === normB[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prevDiag + cost);
      prevDiag = temp;
    }
  }
  return dp[n];
}

/**
 * Determines whether a spoken word matches an expected Quran word
 * (exact normalized match, or a 1-character ASR phonetic/orthographic variance on longer words).
 */
export function areRecitedWordsEquivalent(expectedWord: string, spokenWord: string): boolean {
  const normE = normalizeArabicWordForRecitation(expectedWord);
  const normS = normalizeArabicWordForRecitation(spokenWord);
  if (!normE || !normS) return false;
  if (normE === normS) return true;

  // Allow 1-char ASR variance (e.g. missing medial weak letter or silent alef) on words >= 5 letters
  const minLen = Math.min(normE.length, normS.length);
  if (minLen >= 5 && computeNormalizedWordEditDistance(normE, normS) === 1) {
    return true;
  }
  return false;
}

interface FlattenedExpectedWord {
  ayahIndex: number;
  ayahNumber: number;
  wordIndexInAyah: number;
  word: string;
}

/**
 * Aligns a spoken transcript against 1 or more target ayahs from the verified local Quran corpus
 * and produces a complete `RecitationAnalysisReport`.
 */
export function compareRecitedTranscriptToAyahs(params: {
  surahNumber: number;
  surahName: string;
  recitedTranscript: string;
  targetAyahs: RecitationTargetAyahInput[];
  model?: string;
}): RecitationAnalysisReport {
  const {
    surahNumber,
    surahName,
    recitedTranscript,
    targetAyahs,
    model = 'gemini-3.5-transcribe',
  } = params;

  const cleanTranscript = (recitedTranscript || '')
    .replace(/\[صوت غير واضح\]/g, '')
    .trim();

  const ayahWordsList: string[][] = targetAyahs.map(a => tokenizeRecitationWords(a.expectedText));
  const rawSpokenTokens = tokenizeRecitationWords(cleanTranscript);
  const spokenTokens = stripSpokenIstiadhaAndBasmala(
    rawSpokenTokens,
    ayahWordsList[0] || []
  );

  const isSilentOrUnintelligible = spokenTokens.length === 0;

  // Flatten all expected words across the target ayahs
  const expectedFlat: FlattenedExpectedWord[] = [];
  targetAyahs.forEach((ayah, ayahIndex) => {
    const words = ayahWordsList[ayahIndex];
    words.forEach((word, wordIndexInAyah) => {
      expectedFlat.push({
        ayahIndex,
        ayahNumber: ayah.ayahNumber,
        wordIndexInAyah,
        word,
      });
    });
  });

  const M = expectedFlat.length;
  const N = spokenTokens.length;

  // Dynamic programming table for global sequence alignment
  // Operations:
  //  - 'M': match or substitution between expectedFlat[i-1] and spokenTokens[j-1]
  //  - 'D': deletion (expectedFlat[i-1] was omitted by reciter)
  //  - 'I': insertion (spokenTokens[j-1] was extra/repeated by reciter)
  const dp: number[][] = Array.from({ length: M + 1 }, () => new Array<number>(N + 1).fill(0));
  const back: ('M' | 'D' | 'I')[][] = Array.from({ length: M + 1 }, () =>
    new Array<'M' | 'D' | 'I'>(N + 1).fill('D')
  );

  for (let i = 1; i <= M; i++) {
    dp[i][0] = i * 1.0;
    back[i][0] = 'D';
  }
  for (let j = 1; j <= N; j++) {
    dp[0][j] = j * 0.85;
    back[0][j] = 'I';
  }

  for (let i = 1; i <= M; i++) {
    const expWord = expectedFlat[i - 1].word;
    for (let j = 1; j <= N; j++) {
      const spkWord = spokenTokens[j - 1];
      const isMatch = areRecitedWordsEquivalent(expWord, spkWord);
      const subCost = isMatch ? 0 : 1.15 + i * 0.0001;

      const costM = dp[i - 1][j - 1] + subCost;
      const costD = dp[i - 1][j] + 1.0;
      const costI = dp[i][j - 1] + 0.85;

      if (costM <= costD && costM <= costI) {
        dp[i][j] = costM;
        back[i][j] = 'M';
      } else if (costD <= costI) {
        dp[i][j] = costD;
        back[i][j] = 'D';
      } else {
        dp[i][j] = costI;
        back[i][j] = 'I';
      }
    }
  }

  // Backtrack to assign a diff state to each expected word
  const expectedDiffsByAyah: RecitationWordDiff[][] = targetAyahs.map((_, idx) =>
    ayahWordsList[idx].map(w => ({ word: w, state: 'missing' as RecitationWordDiffState }))
  );
  const spokenWordsByAyah: string[][] = targetAyahs.map(() => []);

  let i = M;
  let j = N;
  let currentAyahBucket = Math.max(0, targetAyahs.length - 1);

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && back[i][j] === 'M') {
      const exp = expectedFlat[i - 1];
      const spk = spokenTokens[j - 1];
      currentAyahBucket = exp.ayahIndex;
      const matched = areRecitedWordsEquivalent(exp.word, spk);
      expectedDiffsByAyah[exp.ayahIndex][exp.wordIndexInAyah] = matched
        ? { word: exp.word, state: 'matched', spokenWord: spk }
        : { word: exp.word, state: 'substituted', spokenWord: spk };
      spokenWordsByAyah[exp.ayahIndex].unshift(spk);
      i--;
      j--;
    } else if (i > 0 && (j === 0 || back[i][j] === 'D')) {
      const exp = expectedFlat[i - 1];
      currentAyahBucket = exp.ayahIndex;
      expectedDiffsByAyah[exp.ayahIndex][exp.wordIndexInAyah] = {
        word: exp.word,
        state: 'missing',
      };
      i--;
    } else {
      const spk = spokenTokens[j - 1];
      spokenWordsByAyah[currentAyahBucket].unshift(spk);
      j--;
    }
  }

  // Build per-ayah analysis results
  const ayahResults: RecitationAyahAnalysisResult[] = targetAyahs.map((ayah, idx) => {
    const diffs = expectedDiffsByAyah[idx];
    const totalWordCount = Math.max(1, diffs.length);
    const matchedWordCount = diffs.filter(d => d.state === 'matched').length;
    const missingWords = diffs.filter(d => d.state === 'missing');
    const substitutedWords = diffs.filter(d => d.state === 'substituted');
    const missingWordCount = missingWords.length;
    const substitutedWordCount = substitutedWords.length;
    const accuracyPercent = Math.round((matchedWordCount / totalWordCount) * 100);
    const recitedExcerpt = spokenWordsByAyah[idx].join(' ').trim();

    let status: RecitationAyahStatus = 'mastered';
    if (matchedWordCount === 0 && substitutedWordCount === 0) {
      status = 'omitted';
    } else if (missingWordCount === 0 && substitutedWordCount === 0) {
      status = 'mastered';
    } else if (accuracyPercent >= 80 && missingWordCount + substitutedWordCount <= 1) {
      status = 'minor_slip';
    } else {
      status = 'needs_revision';
    }

    const hasError = status !== 'mastered';
    let errorSummaryAr = 'تسميع متقن ومطابق للنص القرآني بفضل الله.';

    if (status === 'omitted') {
      errorSummaryAr = isSilentOrUnintelligible
        ? 'لم يُلتقط صوت واضح في التسجيل لهذه الآية.'
        : 'لم يتم تسميع هذه الآية ضمن المقطع المسجّل.';
    } else if (hasError) {
      const parts: string[] = [];
      if (substitutedWords.length > 0) {
        const subPreview = substitutedWords
          .slice(0, 2)
          .map(d => `«${d.word}» (نُطقت: «${d.spokenWord || '—'}»)`)
          .join('، ');
        parts.push(`إبدال في ${subPreview}`);
      }
      if (missingWords.length > 0) {
        const missPreview = missingWords
          .slice(0, 4)
          .map(d => d.word)
          .join(' ');
        const suffix = missingWords.length > 4 ? '…' : '';
        parts.push(`نسيان/تخطي: «${missPreview}${suffix}»`);
      }
      errorSummaryAr = parts.join(' · ') || 'تعثر أثناء التسميع الغيبي يحتاج تثبيتاً.';
    }

    return {
      ayahNumber: ayah.ayahNumber,
      expectedText: ayah.expectedText,
      recitedExcerpt,
      status,
      hasError,
      accuracyPercent,
      matchedWordCount,
      missingWordCount,
      substitutedWordCount,
      totalWordCount,
      errorSummaryAr,
      wordDiffs: diffs,
    };
  });

  const masteredAyahNumbers = ayahResults
    .filter(r => !r.hasError)
    .map(r => r.ayahNumber);
  const flaggedAyahNumbers = ayahResults
    .filter(r => r.hasError)
    .map(r => r.ayahNumber);

  const totalExpectedWords = Math.max(
    1,
    ayahResults.reduce((acc, r) => acc + r.totalWordCount, 0)
  );
  const totalMatchedWords = ayahResults.reduce((acc, r) => acc + r.matchedWordCount, 0);
  const overallAccuracyPercent = Math.round((totalMatchedWords / totalExpectedWords) * 100);

  let summaryMessageAr = '';
  if (isSilentOrUnintelligible) {
    summaryMessageAr =
      'لم يلتقط Gemini صوتاً واضحاً في التسجيل. يمكنك إعادة التسجيل بصوت أوضح، أو تحديد الآيات التي رغبت في مراجعتها يدوياً أدناه.';
  } else if (flaggedAyahNumbers.length === 0) {
    summaryMessageAr = `ما شاء الله! تسميعك متقن بنسبة ${overallAccuracyPercent}% ولم يكتشف Gemini أي أخطاء في ${
      ayahResults.length === 1 ? `الآية ${ayahResults[0].ayahNumber}` : `الآيات (${ayahResults[0].ayahNumber}–${ayahResults[ayahResults.length - 1].ayahNumber})`
    }.`;
  } else {
    summaryMessageAr = `اكتشف Gemini ملاحظات أو تعثراً في ${flaggedAyahNumbers.length} من أصل ${ayahResults.length} آية (الدقة الإجمالية ${overallAccuracyPercent}%). استأذنك قبل إضافة أي آية لقائمة الآيات المتعثرة — يمكنك تعديل الاختيار بحرية أو الرفض.`;
  }

  return {
    surahNumber,
    surahName,
    model,
    recitedTranscript: cleanTranscript,
    isSilentOrUnintelligible,
    overallAccuracyPercent,
    totalAyahsCount: ayahResults.length,
    masteredAyahNumbers,
    flaggedAyahNumbers,
    requiresPermissionToAddWeakVerses: flaggedAyahNumbers.length > 0,
    summaryMessageAr,
    ayahResults,
  };
}

/**
 * Builds the editable per-ayah checklist items for the user-permission modal.
 * By default:
 * - Ayahs with detected errors (`hasError === true`) are checked (`selectedForWeakVerses: true`),
 *   unless the recording was completely silent/empty.
 * - Ayahs without errors (`hasError === false`) are unchecked (`selectedForWeakVerses: false`),
 *   but remain toggleable so the user has 100% control over what gets added and what doesn't.
 */
export function buildInitialWeakVerseSelectionDraft(
  report: RecitationAnalysisReport,
  existingWeakAyahKeys: ReadonlySet<string>
): RecitationSelectionDraftItem[] {
  return report.ayahResults.map(res => {
    const ayahKey = `${report.surahNumber}:${res.ayahNumber}`;
    const alreadyInWeakVerses = existingWeakAyahKeys.has(ayahKey);
    const shouldPreselect = res.hasError && !report.isSilentOrUnintelligible;
    return {
      ayahNumber: res.ayahNumber,
      selectedForWeakVerses: shouldPreselect,
      hasDetectedError: res.hasError,
      alreadyInWeakVerses,
      status: res.status,
      accuracyPercent: res.accuracyPercent,
      customNoteAr: res.hasError
        ? `تشخيص Gemini للتسميع: ${res.errorSummaryAr}`
        : 'مراجعة إضافية بطلب المتعلم بعد التسميع الصوتي',
      errorSummaryAr: res.errorSummaryAr,
      wordDiffs: res.wordDiffs,
    };
  });
}

/**
 * Toggles a single ayah's selection state in the user-permission checklist.
 */
export function toggleWeakVerseDraftSelection(
  draft: RecitationSelectionDraftItem[],
  ayahNumber: number
): RecitationSelectionDraftItem[] {
  return draft.map(item =>
    item.ayahNumber === ayahNumber
      ? { ...item, selectedForWeakVerses: !item.selectedForWeakVerses }
      : item
  );
}

/**
 * Updates a single ayah's custom note in the user-permission checklist.
 */
export function updateWeakVerseDraftNote(
  draft: RecitationSelectionDraftItem[],
  ayahNumber: number,
  noteAr: string
): RecitationSelectionDraftItem[] {
  return draft.map(item =>
    item.ayahNumber === ayahNumber
      ? { ...item, customNoteAr: noteAr.slice(0, 240) }
      : item
  );
}

/**
 * Batch selection helper for the user-permission checklist:
 * - `'errors_only'`: selects only ayahs where Gemini detected an error
 * - `'all'`: selects all ayahs in the recited range
 * - `'none'`: deselects all ayahs
 */
export function applyWeakVerseDraftPreset(
  draft: RecitationSelectionDraftItem[],
  preset: 'errors_only' | 'all' | 'none'
): RecitationSelectionDraftItem[] {
  return draft.map(item => ({
    ...item,
    selectedForWeakVerses:
      preset === 'all'
        ? true
        : preset === 'none'
          ? false
          : item.hasDetectedError,
  }));
}
