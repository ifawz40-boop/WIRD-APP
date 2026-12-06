#!/usr/bin/env node
/**
 * Deterministic Full-Quran Exact-Ayah Mutashabihat Index Generator.
 *
 * Reads all 114 verified Tanzil local surah files (`src/data/quran-simple-surahs/*.json`)
 * and builds a compact, high-precision concordance (`public/data/mutashabihat-index.json`)
 * containing genuine verbal Mutashabihat (exact matches, shared openings, shared endings,
 * and distinctive shared phrases) for every matching ayah across the entire 6,236-ayah Quran.
 *
 * Religious-content boundary:
 * - Zero AI generation, zero external API calls.
 * - Strictly derived from the canonical verified local Tanzil corpus.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SURAHS_DIR = path.join(ROOT, 'src', 'data', 'quran-simple-surahs');
const OUTPUT_FILE = path.join(ROOT, 'public', 'data', 'mutashabihat-index.json');

// Exact curated scholarly pairs from src/data/mutashabihatData.ts (always prioritized when matching)
const CURATED_PAIRS = [
  ['2:2', '27:2'],
  ['2:7', '6:46'],
  ['2:212', '3:37'],
  ['2:60', '7:160'],
  ['22:18', '24:41'],
  ['67:19', '24:41'],
  ['67:25', '36:48'],
  ['18:4', '23:91'],
  ['18:42', '2:259'],
  ['74:24', '83:13'],
];

// Ultra-common Arabic function words that should not drive false similarity alone
const FUNCTION_WORDS = new Set([
  'و', 'في', 'من', 'علي', 'الي', 'عن', 'ان', 'لا', 'ما', 'لم', 'لن', 'قد',
  'هو', 'هم', 'هي', 'كم', 'له', 'لهم', 'لها', 'بها', 'به', 'بهم', 'فيه', 'فيها',
  'فيهم', 'منه', 'منها', 'منهم', 'عليه', 'عليها', 'عليهم', 'اليه', 'اليهم',
  'الا', 'او', 'بل', 'ثم', 'اذا', 'اذ', 'كل', 'كان', 'كانوا', 'الذي', 'الذين',
  'التي', 'هذا', 'هذه', 'ذلك', 'تلك', 'اولئك', 'يا', 'ايها', 'قل', 'قال', 'قالوا',
  'الله', 'لله', 'بالله', 'ربك', 'ربهم', 'ربكم', 'انهم', 'انكم', 'انا', 'انتم',
]);

function normalizeArabicWord(raw) {
  return raw
    // Remove Quranic pause/sajdah/rub-el-hizb marks & diacritics/tatweel
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    // Normalize alif variants & alif wasla
    .replace(/[أإآٱ]/g, 'ا')
    // Normalize ya & alif maqsura
    .replace(/ى/g, 'ي')
    // Normalize ta marbuta
    .replace(/ة/g, 'ه')
    // Normalize hamza carriers
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    // Keep only Arabic letters
    .replace(/[^\u0621-\u063A\u0641-\u064A]/g, '')
    .trim();
}

function tokenizeAyah(text) {
  return text
    .split(/\s+/)
    .map(normalizeArabicWord)
    .filter((w) => w.length > 0);
}

// 1. Load all 6,236 ayahs from verified local corpus
const ayahs = [];
const ayahByKey = new Map();

for (let surahNum = 1; surahNum <= 114; surahNum++) {
  const filePath = path.join(SURAHS_DIR, `${surahNum}.json`);
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  for (const row of parsed.ayahs) {
    const tokens = tokenizeAyah(row.text);
    const key = `${row.surahNumber}:${row.ayahNumber}`;
    const entry = {
      idx: ayahs.length,
      key,
      surah: row.surahNumber,
      ayah: row.ayahNumber,
      tokens,
      normText: tokens.join(' '),
    };
    ayahs.push(entry);
    ayahByKey.set(key, entry);
  }
}

console.log(`Loaded ${ayahs.length} verified ayahs across 114 surahs.`);

// 2. Compute document frequency & IDF per normalized word
const totalDocs = ayahs.length;
const docFreq = new Map();
for (const a of ayahs) {
  const uniq = new Set(a.tokens);
  for (const w of uniq) {
    docFreq.set(w, (docFreq.get(w) || 0) + 1);
  }
}

const wordIdf = new Map();
for (const [w, df] of docFreq.entries()) {
  const baseIdf = Math.log((totalDocs + 1) / (df + 1)) + 1;
  wordIdf.set(w, FUNCTION_WORDS.has(w) ? baseIdf * 0.45 : baseIdf);
}

const getIdf = (w) => wordIdf.get(w) || 1.0;

// 3. Build candidate inverted indices
const exactMap = new Map(); // normText -> idx[]
const trigramMap = new Map(); // "w1 w2 w3" -> idx[]
const openingBigramMap = new Map(); // "w0 w1" -> idx[]
const shortWordMap = new Map(); // distinctive word -> short ayah idx[]

for (const a of ayahs) {
  if (a.tokens.length >= 2) {
    const list = exactMap.get(a.normText) || [];
    list.push(a.idx);
    exactMap.set(a.normText, list);
  }

  // Trigrams
  const seenTri = new Set();
  for (let i = 0; i <= a.tokens.length - 3; i++) {
    const tri = `${a.tokens[i]} ${a.tokens[i + 1]} ${a.tokens[i + 2]}`;
    if (seenTri.has(tri)) continue;
    seenTri.add(tri);
    const list = trigramMap.get(tri) || [];
    list.push(a.idx);
    trigramMap.set(tri, list);
  }

  // Opening 2-word key (for short/medium verses with identical opening)
  if (a.tokens.length >= 3) {
    const openKey = `${a.tokens[0]} ${a.tokens[1]}`;
    const list = openingBigramMap.get(openKey) || [];
    list.push(a.idx);
    openingBigramMap.set(openKey, list);
  }

  // Short-ayah distinctive word index (catches e.g. 2:12 vs 2:13 or 67:19-like short verses)
  if (a.tokens.length >= 3 && a.tokens.length <= 8) {
    const uniq = new Set(a.tokens);
    for (const w of uniq) {
      if (FUNCTION_WORDS.has(w)) continue;
      if ((docFreq.get(w) || 0) <= 90) {
        const list = shortWordMap.get(w) || [];
        list.push(a.idx);
        shortWordMap.set(w, list);
      }
    }
  }
}

/**
 * Finds the longest contiguous matching word span between two token arrays,
 * preferring spans with higher total IDF weight.
 */
function findBestContiguousSpan(tokensA, tokensB) {
  const m = tokensA.length;
  const n = tokensB.length;
  let bestLen = 0;
  let bestIdf = 0;
  let bestStartA = -1;
  let bestStartB = -1;

  // DP over matching runs (ayah token lengths are typically 3..45, very fast)
  const prev = new Int16Array(n + 1);
  const curr = new Int16Array(n + 1);
  const prevIdf = new Float32Array(n + 1);
  const currIdf = new Float32Array(n + 1);

  for (let i = 1; i <= m; i++) {
    const wa = tokensA[i - 1];
    const waIdf = getIdf(wa);
    for (let j = 1; j <= n; j++) {
      if (wa === tokensB[j - 1]) {
        const runLen = prev[j - 1] + 1;
        const runIdf = prevIdf[j - 1] + waIdf;
        curr[j] = runLen;
        currIdf[j] = runIdf;

        if (
          runLen > bestLen ||
          (runLen === bestLen && runIdf > bestIdf)
        ) {
          bestLen = runLen;
          bestIdf = runIdf;
          bestStartA = i - runLen;
          bestStartB = j - runLen;
        }
      } else {
        curr[j] = 0;
        currIdf[j] = 0;
      }
    }
    prev.set(curr);
    prevIdf.set(currIdf);
  }

  return {
    len: bestLen,
    idf: bestIdf,
    startA: bestStartA,
    endA: bestStartA + bestLen,
    startB: bestStartB,
    endB: bestStartB + bestLen,
  };
}

/**
 * Computes weighted lexical Dice similarity between two ayahs.
 */
function computeWeightedDice(tokensA, tokensB) {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let sumA = 0;
  let sumB = 0;
  let shared = 0;
  let sharedContentWords = 0;

  for (const w of setA) {
    const idf = getIdf(w);
    sumA += idf;
    if (setB.has(w)) {
      shared += idf;
      if (!FUNCTION_WORDS.has(w)) sharedContentWords++;
    }
  }
  for (const w of setB) {
    sumB += getIdf(w);
  }
  const dice = sumA + sumB > 0 ? (2 * shared) / (sumA + sumB) : 0;
  return { dice, sharedIdf: shared, sharedContentWords };
}

/**
 * Evaluates a candidate pair (a, b) and returns null if below high-precision Hifz threshold,
 * or `{ kind: 'e'|'o'|'c'|'p', score: number }`.
 */
function scorePair(a, b) {
  if (a.idx === b.idx) return null;

  // 1. Exact textual match
  if (a.tokens.length >= 2 && a.normText === b.normText) {
    const crossSurahBonus = a.surah !== b.surah ? 2 : 0;
    return { kind: 'e', score: Math.min(100, 97 + crossSurahBonus) };
  }

  const minLen = Math.min(a.tokens.length, b.tokens.length);
  const maxLen = Math.max(a.tokens.length, b.tokens.length);
  const span = findBestContiguousSpan(a.tokens, b.tokens);
  const { dice, sharedIdf, sharedContentWords } = computeWeightedDice(a.tokens, b.tokens);

  const isOpeningSpan = span.startA <= 1 && span.startB <= 1;
  const isClosingSpan =
    span.endA >= a.tokens.length - 1 && span.endB >= b.tokens.length - 1;

  // Count non-function content words inside the contiguous span
  let spanContentWords = 0;
  if (span.len > 0 && span.startA >= 0) {
    for (let k = span.startA; k < span.endA; k++) {
      if (!FUNCTION_WORDS.has(a.tokens[k])) spanContentWords++;
    }
  }

  // 2. Shared opening Mutashabih (very high value for Hifz!)
  if (
    isOpeningSpan &&
    ((span.len >= 4 && spanContentWords >= 2 && span.idf >= 11.5) ||
      (span.len >= 3 && spanContentWords >= 2 && span.idf >= 12.5 && (dice >= 0.34 || minLen <= 9)) ||
      (span.len >= 2 && minLen <= 5 && spanContentWords >= 2 && dice >= 0.52))
  ) {
    const raw = 58 + Math.min(24, span.len * 3.8) + Math.min(15, dice * 20) + (a.surah !== b.surah ? 2 : 0);
    return { kind: 'o', score: Math.min(96, Math.round(raw)) };
  }

  // 3. Shared distinctive phrase (interior or multi-clause match)
  if (
    (span.len >= 5 && spanContentWords >= 2 && span.idf >= 14.5) ||
    (span.len >= 4 && spanContentWords >= 3 && span.idf >= 15.0 && dice >= 0.24) ||
    (span.len >= 3 && spanContentWords >= 3 && span.idf >= 16.5 && dice >= 0.38)
  ) {
    const kind = isOpeningSpan ? 'o' : isClosingSpan ? 'c' : 'p';
    const raw = 52 + Math.min(26, span.len * 3.6) + Math.min(16, dice * 22) + (a.surah !== b.surah ? 2 : 0);
    return { kind, score: Math.min(95, Math.round(raw)) };
  }

  // 4. Shared distinctive closing (khatimah) — require genuinely distinctive ending, not generic 2-word closings
  if (
    isClosingSpan &&
    span.len >= 4 &&
    spanContentWords >= 2 &&
    span.idf >= 15.0 &&
    dice >= 0.32
  ) {
    const raw = 50 + Math.min(22, span.len * 3.4) + Math.min(16, dice * 20);
    return { kind: 'c', score: Math.min(92, Math.round(raw)) };
  }

  // 5. High lexical overlap for short/medium Mutashabihat verses with a single swapped word in the middle
  // (e.g., 2:12 vs 2:13: "ألا إنهم هم المفسدون ولكن لا يشعرون" vs "ألا إنهم هم السفهاء ولكن لا يعلمون")
  if (
    maxLen <= 14 &&
    minLen >= 4 &&
    sharedContentWords >= 2 &&
    dice >= 0.56 &&
    sharedIdf >= 14.0
  ) {
    const kind = a.tokens[0] === b.tokens[0] && a.tokens[1] === b.tokens[1] ? 'o' : 'p';
    const raw = 50 + Math.min(28, dice * 38) + Math.min(12, span.len * 2.5);
    return { kind, score: Math.min(91, Math.round(raw)) };
  }

  return null;
}

// 4. Collect candidates per ayah and rank top 5 genuine Mutashabihat
const MAX_MATCHES_PER_AYAH = 5;
const MAX_TRIGRAM_POSTINGS = 32; // Filters ultra-generic formulaic phrases like "في السماوات والأرض"
const MAX_OPENING_BIGRAM_POSTINGS = 28;
const entries = {};

let totalPairsIndexed = 0;

for (const a of ayahs) {
  const candidates = new Set();

  // Exact matches (cap extreme refrains like 55:13 to first 4 distinct spots)
  if (a.tokens.length >= 2) {
    const exactList = exactMap.get(a.normText);
    if (exactList && exactList.length > 1) {
      let added = 0;
      for (const idx of exactList) {
        if (idx === a.idx) continue;
        candidates.add(idx);
        added++;
        if (added >= 6) break;
      }
    }
  }

  // Trigram candidates
  for (let i = 0; i <= a.tokens.length - 3; i++) {
    const tri = `${a.tokens[i]} ${a.tokens[i + 1]} ${a.tokens[i + 2]}`;
    const list = trigramMap.get(tri);
    if (!list || list.length < 2 || list.length > MAX_TRIGRAM_POSTINGS) continue;
    for (const idx of list) {
      if (idx !== a.idx) candidates.add(idx);
    }
  }

  // Opening bigram candidates
  if (a.tokens.length >= 3) {
    const openKey = `${a.tokens[0]} ${a.tokens[1]}`;
    const list = openingBigramMap.get(openKey);
    if (list && list.length >= 2 && list.length <= MAX_OPENING_BIGRAM_POSTINGS) {
      for (const idx of list) {
        if (idx !== a.idx) candidates.add(idx);
      }
    }
  }

  // Short-ayah distinctive word candidates
  if (a.tokens.length >= 3 && a.tokens.length <= 8) {
    const overlapCounter = new Map();
    for (const w of new Set(a.tokens)) {
      if (FUNCTION_WORDS.has(w)) continue;
      const list = shortWordMap.get(w);
      if (!list || list.length > 45) continue;
      for (const idx of list) {
        if (idx !== a.idx) {
          overlapCounter.set(idx, (overlapCounter.get(idx) || 0) + 1);
        }
      }
    }
    for (const [idx, cnt] of overlapCounter.entries()) {
      if (cnt >= 2) candidates.add(idx);
    }
  }

  const scored = [];
  for (const candIdx of candidates) {
    const b = ayahs[candIdx];
    const res = scorePair(a, b);
    if (!res) continue;
    scored.push({
      s: b.surah,
      a: b.ayah,
      k: res.kind,
      sc: res.score,
    });
  }

  // Sort by score desc, preferring exact > opening > phrase > closing, then canonical Quran order
  const kindRank = { e: 4, o: 3, p: 2, c: 1 };
  scored.sort(
    (x, y) =>
      y.sc - x.sc ||
      kindRank[y.k] - kindRank[x.k] ||
      x.s - y.s ||
      x.a - y.a
  );

  // Deduplicate & cap to top 5 (limiting repetitive same-surah refrains like Surah Ar-Rahman to max 2 same-surah exact hits)
  const finalList = [];
  let sameSurahExactCount = 0;
  for (const item of scored) {
    if (item.k === 'e' && item.s === a.surah) {
      sameSurahExactCount++;
      if (sameSurahExactCount > 2) continue;
    }
    finalList.push([item.s, item.a, item.k, item.sc]);
    if (finalList.length >= MAX_MATCHES_PER_AYAH) break;
  }

  if (finalList.length > 0) {
    entries[a.key] = finalList;
    totalPairsIndexed += finalList.length;
  }
}

// 5. Merge curated scholarly Mutashabihat pairs so every curated pair is guaranteed present
for (const [k1, k2] of CURATED_PAIRS) {
  const a1 = ayahByKey.get(k1);
  const a2 = ayahByKey.get(k2);
  if (!a1 || !a2) continue;

  const ensurePair = (srcKey, target) => {
    const list = entries[srcKey] || [];
    const exists = list.some(([s, a]) => s === target.surah && a === target.ayah);
    if (!exists) {
      const kind = a1.normText === a2.normText ? 'e' : 'p';
      list.unshift([target.surah, target.ayah, kind, 94]);
      entries[srcKey] = list.slice(0, MAX_MATCHES_PER_AYAH);
    }
  };

  ensurePair(k1, a2);
  ensurePair(k2, a1);
}

const payload = {
  v: 1,
  source: 'Tanzil Project Quran Text (Simple v1.1) — Deterministic Verbal Concordance',
  totalAyahsScanned: ayahs.length,
  indexedAyahsCount: Object.keys(entries).length,
  entries,
};

fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
fs.writeFileSync(OUTPUT_FILE, JSON.stringify(payload), 'utf8');

const sizeKb = (fs.statSync(OUTPUT_FILE).size / 1024).toFixed(1);
console.log(
  `Wrote ${OUTPUT_FILE} (${sizeKb} KB) — ${payload.indexedAyahsCount} ayahs with genuine Mutashabihat (${totalPairsIndexed} links).`
);

// Spot-check well-known Hifz Mutashabihat
const spotKeys = ['2:5', '2:6', '2:12', '2:25', '2:48', '2:60', '2:97', '2:255', '18:4', '55:13', '67:19', '67:25'];
for (const key of spotKeys) {
  const matches = entries[key] || [];
  console.log(`  ${key} ->`, matches.map(([s, a, k, sc]) => `${s}:${a}(${k}:${sc})`).join(', ') || '(none)');
}
