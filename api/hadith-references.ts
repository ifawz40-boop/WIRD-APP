import fs from 'node:fs/promises';
import path from 'node:path';
import { ALL_SURAHS } from '../src/data/quranMeta.ts';
import {
  detectAyahThemes,
  findVerifiedThematicHadiths,
  isAcceptedHadithGrade,
  type HadithMatchType
} from '../src/data/verifiedThematicHadiths.ts';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 25;
const MAX_HADITHS_PER_AYAH = 5;
const TARGET_FALLBACK_HADITH_COUNT = 4;
const HADEETHENC_CACHE_TTL_MS = 60 * 60 * 1000;
const rateLimits = new Map<string, { count: number; resetAt: number }>();
let cachedToken: { value: string; expiresAt: number } | null = null;
let pendingToken: Promise<string> | null = null;

export type HadithItem = {
  name: string;
  collection: string;
  hadithNumber: string;
  body: string;
  intro?: string;
  matn?: string;
  narrator?: string;
  grades: Array<{ graded_by: string; grade: string }>;
  authenticityBasis: 'explicit_grade' | 'sahih_collection';
  matchType?: HadithMatchType;
  sourceLabel?: string;
  bookNumber?: string;
  chapterId?: string;
  chapterNumber?: string;
  chapterTitle?: string;
  referenceUrn?: number;
  urn?: number;
};

const THEME_TO_HADEETHENC_CATEGORY: Record<string, string> = {
  tawhid_iman: '73',
  hamd_shukr_dhikr: '278',
  salah_ibadah: '457',
  zakah_sadaqah_infaq: '136',
  sabr_ibtila: '280',
  tawbah_maghfirah_rahmah: '321',
  dua_tawakkul: '279',
  quran_tilawah_ilm: '39',
  birr_walidayn_silah: '273',
  akhlaq_sidq_amanah: '282',
  jannah_nar_akhirah: '324',
  taqwa_ikhlas_amal: '277',
  siyam_hajj: '137',
  adl_zulm_qist: '283',
  anbiya_risalah: '62',
  rizq_dunya: '265',
};

const hadeethEncCategoryCache = new Map<string, { expiresAt: number; items: HadithItem[] }>();
const surahTextCache = new Map<number, Map<number, string>>();

function send(res: any, status: number, body: unknown) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(status).json(body);
}

function record(value: unknown): value is Record<string, any> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

async function parseLimitedJson(response: Response, maxBytes = 200_000): Promise<unknown | null> {
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    await response.body?.cancel();
    return null;
  }
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const joined = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      joined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder().decode(joined)) as unknown;
  } catch {
    return null;
  }
}

const MAX_RATE_LIMIT_BUCKETS = 1000;
function getClientIp(req: any): string {
  const realIp = req.headers?.['x-real-ip'];
  const candidate = Array.isArray(realIp) ? realIp[0] : realIp;
  if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  if (typeof req.ip === 'string' && req.ip.trim()) return req.ip.trim();
  return String(req.socket?.remoteAddress || 'unknown');
}

function isLimited(ip: string): boolean {
  const now = Date.now();
  if (rateLimits.size > MAX_RATE_LIMIT_BUCKETS) {
    for (const [key, entry] of rateLimits) if (now >= entry.resetAt) rateLimits.delete(key);
    while (rateLimits.size > MAX_RATE_LIMIT_BUCKETS) {
      const oldestKey = rateLimits.keys().next().value;
      if (typeof oldestKey !== 'string') break;
      rateLimits.delete(oldestKey);
    }
  }
  const entry = rateLimits.get(ip);
  if (!entry || now >= entry.resetAt) {
    rateLimits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX;
}

function getEnvironment() {
  return process.env.QF_ENV === 'prelive' ? 'prelive' : 'production';
}
function apiBase() {
  return getEnvironment() === 'prelive' ? 'https://apis-prelive.quran.foundation' : 'https://apis.quran.foundation';
}
function oauthBase() {
  return getEnvironment() === 'prelive' ? 'https://prelive-oauth2.quran.foundation' : 'https://oauth2.quran.foundation';
}

async function getToken(fetcher: typeof fetch): Promise<string> {
  const clientId = process.env.QF_CLIENT_ID;
  const clientSecret = process.env.QF_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('CONFIGURATION_MISSING');
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  if (pendingToken) return pendingToken;
  pendingToken = (async () => {
    const response = await fetcher(`${oauthBase()}/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json'
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        scope: process.env.QF_CONTENT_SCOPE || 'content.hadith.read'
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('AUTH_UNAVAILABLE');
    const data: unknown = await response.json();
    if (!record(data) || typeof data.access_token !== 'string' || !data.access_token || !Number.isFinite(data.expires_in)) {
      throw new Error('INVALID_AUTH_RESPONSE');
    }
    cachedToken = { value: data.access_token, expiresAt: Date.now() + Math.max(60, Number(data.expires_in)) * 1000 };
    return cachedToken.value;
  })().finally(() => {
    pendingToken = null;
  });
  return pendingToken;
}

function normalizeHadithBody(value: string): string {
  const withoutUnsafeBlocks = value.replace(/<(script|style|iframe|object|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const withLineBreaks = withoutUnsafeBlocks.replace(/<\s*br\s*\/?\s*>|<\s*\/(?:p|div|li|blockquote|h[1-6])\s*>/gi, '\n');
  const decoded = withLineBreaks.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|laquo|raquo|hellip|ndash|mdash);/gi, (_entity, code) => {
    const named: Record<string, string> = {
      amp: '&',
      lt: '<',
      gt: '>',
      quot: '"',
      apos: "'",
      nbsp: ' ',
      laquo: '«',
      raquo: '»',
      hellip: '…',
      ndash: '–',
      mdash: '—'
    };
    if (code[0] !== '#') return named[code.toLowerCase()] ?? ' ';
    const number = code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
    return Number.isFinite(number) && number > 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff)
      ? String.fromCodePoint(number)
      : ' ';
  });
  return decoded.replace(/<[^>]*>/g, ' ').replace(/[\t\f\v ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function safeUrn(value: unknown): number | null {
  if (Number.isSafeInteger(value) && Number(value) > 0) return Number(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function readGrades(part: any): Array<{ graded_by: string; grade: string }> {
  if (!record(part) || !Array.isArray(part.grades)) return [];
  return part.grades
    .filter((grade: any) => record(grade) && typeof grade.graded_by === 'string' && grade.graded_by.trim() && typeof grade.grade === 'string' && grade.grade.trim())
    .map((grade: any) => ({ graded_by: grade.graded_by.trim().slice(0, 160), grade: grade.grade.trim().slice(0, 80) }));
}

/**
 * Extracts verified authentic hadiths from Quran Foundation responses.
 * Accepts canonical Sahih collections (Bukhari/Muslim) AND explicit accepted
 * scholarly grades (متفق عليه، صحيح، صحيح لغيره، حسن صحيح، حسن، حسن لغيره),
 * while strictly excluding weak (ضعيف) and fabricated (موضوع) narrations.
 */
function extractSahihHadiths(payload: unknown, gradingPayload?: unknown, referencesPayload?: unknown): HadithItem[] | null {
  if (!record(payload) || !Array.isArray(payload.hadiths) || payload.hadiths.length > MAX_HADITHS_PER_AYAH || typeof payload.has_more !== 'boolean') {
    return null;
  }

  const englishGradesByTextUrn = new Map<number, Array<{ graded_by: string; grade: string }>>();
  const englishGradesByReferenceUrn = new Map<number, Array<{ graded_by: string; grade: string }>>();
  const gradingRecords = record(gradingPayload) && Array.isArray(gradingPayload.hadiths) ? gradingPayload.hadiths : [];
  for (const item of gradingRecords) {
    if (!record(item) || !Array.isArray(item.hadith)) continue;
    const english = item.hadith.find((part: any) => record(part) && part.lang === 'en');
    const grades = readGrades(english);
    if (!grades.length) continue;
    const textUrn = safeUrn(english?.urn);
    const referenceUrn = safeUrn(item.urn);
    if (textUrn !== null) englishGradesByTextUrn.set(textUrn, grades);
    if (referenceUrn !== null) englishGradesByReferenceUrn.set(referenceUrn, grades);
  }

  const englishUrnByArabicUrn = new Map<number, number>();
  const referenceRecords = record(referencesPayload) && Array.isArray(referencesPayload.hadith_references) ? referencesPayload.hadith_references : [];
  for (const reference of referenceRecords) {
    if (!record(reference)) continue;
    const arabicUrn = safeUrn(reference.arabic_urn);
    const englishUrn = safeUrn(reference.english_urn);
    if (arabicUrn !== null && englishUrn !== null) englishUrnByArabicUrn.set(arabicUrn, englishUrn);
  }

  const out: HadithItem[] = [];
  for (const item of payload.hadiths) {
    if (
      !record(item) ||
      typeof item.name !== 'string' || !item.name.trim() ||
      typeof item.collection !== 'string' || !item.collection.trim() ||
      typeof item.hadithNumber !== 'string' || !item.hadithNumber.trim() ||
      !Array.isArray(item.hadith)
    ) {
      return null;
    }
    const arabic = item.hadith.find((part: any) => record(part) && part.lang === 'ar');
    if (!arabic || typeof arabic.body !== 'string' || arabic.body.length > 50_000) continue;
    const cleanBody = normalizeHadithBody(arabic.body);
    if (!cleanBody || cleanBody.length > 25_000) continue;

    const arabicGrades = readGrades(arabic);
    const englishTextUrn = safeUrn(arabic.urn);
    const mappedEnglishUrn = englishTextUrn === null ? null : englishUrnByArabicUrn.get(englishTextUrn) ?? null;
    const englishGrades = mappedEnglishUrn !== null
      ? (englishGradesByTextUrn.get(mappedEnglishUrn) || [])
      : (safeUrn(item.urn) !== null ? (englishGradesByReferenceUrn.get(safeUrn(item.urn)!) || []) : []);
    const gradeMap = new Map<string, { graded_by: string; grade: string }>();
    for (const grade of [...arabicGrades, ...englishGrades]) {
      gradeMap.set(`${grade.graded_by.toLocaleLowerCase()}|${grade.grade.toLocaleLowerCase()}`, grade);
    }
    const grades = [...gradeMap.values()];
    const hasAcceptedExplicitGrade = grades.some(grade => isAcceptedHadithGrade(grade.grade));
    const isSahihCollection = item.collection === 'bukhari' || item.collection === 'muslim';
    if (!hasAcceptedExplicitGrade && !isSahihCollection) continue;

    const referenceUrn = safeUrn(item.urn);
    const arabicTextUrn = safeUrn(arabic.urn);
    out.push({
      name: item.name.trim().slice(0, 120),
      collection: item.collection.trim().slice(0, 80),
      hadithNumber: item.hadithNumber.trim().slice(0, 50),
      body: cleanBody,
      grades: hasAcceptedExplicitGrade ? grades : [],
      authenticityBasis: hasAcceptedExplicitGrade ? 'explicit_grade' : 'sahih_collection',
      matchType: 'direct_ayah',
      sourceLabel: 'Quran Foundation',
      ...(typeof item.bookNumber === 'string' && item.bookNumber.trim() ? { bookNumber: item.bookNumber.trim().slice(0, 40) } : {}),
      ...(typeof item.chapterId === 'string' && item.chapterId.trim() ? { chapterId: item.chapterId.trim().slice(0, 40) } : {}),
      ...(typeof arabic.chapterNumber === 'string' && arabic.chapterNumber.trim() ? { chapterNumber: arabic.chapterNumber.trim().slice(0, 40) } : {}),
      ...(typeof arabic.chapterTitle === 'string' && arabic.chapterTitle.trim() ? { chapterTitle: arabic.chapterTitle.trim().slice(0, 240) } : {}),
      ...(referenceUrn !== null ? { referenceUrn } : {}),
      ...(arabicTextUrn !== null ? { urn: arabicTextUrn } : {})
    });
  }
  return out.slice(0, MAX_HADITHS_PER_AYAH);
}

/**
 * Reads the verified local Tanzil Simple text for a specific ayah so thematic
 * matching relies strictly on the verified local Quran corpus.
 */
async function readVerifiedLocalAyahText(surahNumber: number, ayahNumber: number): Promise<string> {
  const cached = surahTextCache.get(surahNumber);
  if (cached) return cached.get(ayahNumber) || '';
  try {
    const filePath = path.resolve(process.cwd(), 'src', 'data', 'quran-simple-surahs', `${surahNumber}.json`);
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as { ayahs?: Array<{ ayahNumber?: number; text?: string }> };
    const map = new Map<number, string>();
    if (Array.isArray(parsed.ayahs)) {
      for (const entry of parsed.ayahs) {
        if (Number.isInteger(entry.ayahNumber) && typeof entry.text === 'string') {
          map.set(entry.ayahNumber as number, entry.text);
        }
      }
    }
    if (surahTextCache.size > 30) {
      const oldest = surahTextCache.keys().next().value;
      if (typeof oldest === 'number') surahTextCache.delete(oldest);
    }
    surahTextCache.set(surahNumber, map);
    return map.get(ayahNumber) || '';
  } catch {
    return '';
  }
}

/**
 * Parses a single HadeethEnc (`hadeethenc.com`) API v1 record into a verified
 * HadithItem, accepting only explicitly graded Sahih / Hasan / Muttafaq narrations.
 */
function parseHadeethEncRecord(raw: unknown): HadithItem | null {
  if (!record(raw)) return null;
  const id = typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id).trim() : '';
  const rawBody = typeof raw.hadeeth === 'string' ? raw.hadeeth : '';
  const rawGrade = typeof raw.grade === 'string' ? raw.grade.trim() : '';
  const rawAttribution = typeof raw.attribution === 'string' ? raw.attribution.trim() : '';
  const rawIntro = typeof raw.hadeeth_intro === 'string' ? normalizeHadithBody(raw.hadeeth_intro) : '';
  if (!id || !rawBody || !rawGrade || !isAcceptedHadithGrade(rawGrade)) return null;

  const cleanBody = normalizeHadithBody(rawBody);
  if (!cleanBody || cleanBody.length > 25_000) return null;

  const attributionLabel = rawAttribution || 'موسوعة الأحاديث النبوية';
  const gradeDisplay = /متفق\s*عليه/i.test(rawAttribution) && !/متفق/i.test(rawGrade)
    ? `متفق عليه (${rawGrade})`
    : rawGrade;

  // Separate prophetic matn when hadeeth_intro is provided by HadeethEnc
  let matn = cleanBody;
  if (rawIntro && cleanBody.startsWith(rawIntro)) {
    const rest = cleanBody.slice(rawIntro.length).trim();
    const unwrapped = rest.replace(/^[«"“]+\s*/, '').replace(/\s*[»"”]+([.،؛!؟]*)$/, '$1').trim();
    if (unwrapped.length >= 8) matn = unwrapped;
  }

  return {
    name: attributionLabel.slice(0, 120),
    collection: 'hadeethenc',
    hadithNumber: id.slice(0, 40),
    body: cleanBody,
    ...(rawIntro ? { intro: rawIntro } : {}),
    ...(matn ? { matn } : {}),
    grades: [{ graded_by: 'موسوعة الأحاديث النبوية (hadeethenc)', grade: gradeDisplay.slice(0, 80) }],
    authenticityBasis: 'explicit_grade',
    matchType: 'thematic_meaning',
    sourceLabel: 'موسوعة الأحاديث النبوية (HadeethEnc)',
  };
}

async function fetchHadeethEncCategorySupplement(
  categoryId: string,
  fetcher: typeof fetch,
  limit = 2
): Promise<HadithItem[]> {
  if (!/^\d{1,4}$/.test(categoryId)) return [];
  const now = Date.now();
  const cached = hadeethEncCategoryCache.get(categoryId);
  if (cached && cached.expiresAt > now) {
    return cached.items.slice(0, limit);
  }

  try {
    const listUrl = `https://hadeethenc.com/api/v1/hadeeths/list/?language=ar&category_id=${categoryId}&page=1&per_page=4`;
    const listRes = await fetcher(listUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500)
    });
    if (!listRes.ok) return [];
    const listJson = await parseLimitedJson(listRes, 120_000);
    if (!record(listJson) || !Array.isArray(listJson.data)) return [];

    const ids = listJson.data
      .map((entry: any) => (record(entry) && (typeof entry.id === 'string' || typeof entry.id === 'number') ? String(entry.id).trim() : ''))
      .filter((id: string) => /^\d{1,8}$/.test(id))
      .slice(0, Math.min(3, limit + 1));

    const fetched = await Promise.all(
      ids.map(async id => {
        try {
          const oneUrl = `https://hadeethenc.com/api/v1/hadeeths/one/?language=ar&id=${id}`;
          const oneRes = await fetcher(oneUrl, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(4500)
          });
          if (!oneRes.ok) return null;
          const oneJson = await parseLimitedJson(oneRes, 150_000);
          return parseHadeethEncRecord(oneJson);
        } catch {
          return null;
        }
      })
    );

    const valid = fetched.filter((item): item is HadithItem => Boolean(item));
    if (hadeethEncCategoryCache.size > 40) {
      const oldest = hadeethEncCategoryCache.keys().next().value;
      if (typeof oldest === 'string') hadeethEncCategoryCache.delete(oldest);
    }
    hadeethEncCategoryCache.set(categoryId, { expiresAt: now + HADEETHENC_CACHE_TTL_MS, items: valid });
    return valid.slice(0, limit);
  } catch {
    return [];
  }
}

function deduplicateHadiths(items: HadithItem[], maxCount = MAX_HADITHS_PER_AYAH): HadithItem[] {
  const seen = new Set<string>();
  const out: HadithItem[] = [];
  for (const item of items) {
    const normalizedSnippet = (item.matn || item.body)
      .replace(/[\u064B-\u065F\u0670\s«»"'.،؛:!؟]/g, '')
      .slice(0, 48);
    const key = item.referenceUrn
      ? `ref:${item.collection}:${item.referenceUrn}`
      : `txt:${normalizedSnippet || `${item.collection}:${item.hadithNumber}`}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= maxCount) break;
  }
  return out;
}

async function resolveVerifiedThematicAndEncHadiths(
  surahNumber: number,
  ayahNumber: number,
  fetcher: typeof fetch,
  enableLiveHadeethEnc: boolean
): Promise<{ hadiths: HadithItem[]; source: string }> {
  const verifiedAyahText = await readVerifiedLocalAyahText(surahNumber, ayahNumber);
  const localMatches: HadithItem[] = findVerifiedThematicHadiths(
    surahNumber,
    ayahNumber,
    verifiedAyahText,
    TARGET_FALLBACK_HADITH_COUNT
  );

  let combined = [...localMatches];
  let usedEnc = false;

  // Optionally enrich with 1-2 scholar-verified narrations from HadeethEnc if we have room (< 4)
  if (enableLiveHadeethEnc && combined.length < TARGET_FALLBACK_HADITH_COUNT) {
    const themes = detectAyahThemes(verifiedAyahText);
    const categoryId = themes.map(t => THEME_TO_HADEETHENC_CATEGORY[t]).find(Boolean);
    if (categoryId) {
      const needed = Math.min(2, TARGET_FALLBACK_HADITH_COUNT - combined.length);
      const liveItems = await fetchHadeethEncCategorySupplement(categoryId, fetcher, needed);
      if (liveItems.length > 0) {
        combined = deduplicateHadiths([...combined, ...liveItems], TARGET_FALLBACK_HADITH_COUNT);
        usedEnc = true;
      }
    }
  }

  return {
    hadiths: deduplicateHadiths(combined, MAX_HADITHS_PER_AYAH),
    source: usedEnc
      ? 'المكتبة الحديثية الموثقة وموسوعة الأحاديث النبوية'
      : 'المكتبة الحديثية الموثقة (كتب السنة المعتمدة)'
  };
}

export default async function handler(
  req: any,
  res: any,
  deps: { fetch?: typeof fetch; enableLiveHadeethEnc?: boolean } = {}
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return send(res, 405, { error: 'METHOD_NOT_ALLOWED' });
  }
  const query = req.query || {};
  const surahNumber = Number(Array.isArray(query.surah) ? query.surah[0] : query.surah);
  const ayahNumber = Number(Array.isArray(query.ayah) ? query.ayah[0] : query.ayah);
  const requestedPage = Number(Array.isArray(query.page) ? query.page[0] : (query.page ?? 1));
  const surah = ALL_SURAHS.find(item => item.number === surahNumber);
  if (
    !surah ||
    !Number.isInteger(ayahNumber) ||
    ayahNumber < 1 ||
    ayahNumber > surah.versesCount ||
    !Number.isInteger(requestedPage) ||
    requestedPage < 1 ||
    requestedPage > 100
  ) {
    return send(res, 400, { error: 'INVALID_QURAN_COORDINATES' });
  }
  if (isLimited(getClientIp(req))) {
    res.setHeader('Retry-After', '60');
    return send(res, 429, { error: 'RATE_LIMITED' });
  }

  const fetcher = deps.fetch || fetch;
  const enableLiveHadeethEnc = deps.enableLiveHadeethEnc ?? !deps.fetch;
  const key = `${surahNumber}:${ayahNumber}`;

  const clientId = process.env.QF_CLIENT_ID;
  const clientSecret = process.env.QF_CLIENT_SECRET;

  // Tier 1: Quran Foundation API when server credentials are configured
  if (clientId && clientSecret) {
    try {
      let token = await getToken(fetcher);
      const upstreamGet = async (endpointPath: string) => {
        const makeRequest = () => fetcher(`${apiBase()}${endpointPath}`, {
          headers: { Accept: 'application/json', 'x-auth-token': token, 'x-client-id': clientId },
          signal: AbortSignal.timeout(10_000)
        });
        let response = await makeRequest();
        if (response.status === 401) {
          cachedToken = null;
          token = await getToken(fetcher);
          response = await makeRequest();
        }
        return response;
      };

      const [referencesResponse, arabicResponse, gradingResponse] = await Promise.all([
        upstreamGet(`/content/api/v4/hadith_references/by_ayah/${key}?language=ar`),
        upstreamGet(`/content/api/v4/hadith_references/by_ayah/${key}/hadiths?language=ar&page=${requestedPage}&limit=${MAX_HADITHS_PER_AYAH}`),
        upstreamGet(`/content/api/v4/hadith_references/by_ayah/${key}/hadiths?language=en&page=${requestedPage}&limit=${MAX_HADITHS_PER_AYAH}`)
      ]);

      if (arabicResponse.ok) {
        const [referencesPayload, payload, gradingPayload] = await Promise.all([
          referencesResponse.ok ? parseLimitedJson(referencesResponse) : Promise.resolve(null),
          parseLimitedJson(arabicResponse),
          gradingResponse.ok ? parseLimitedJson(gradingResponse) : Promise.resolve(null)
        ]);
        const hadiths = extractSahihHadiths(payload, gradingPayload, referencesPayload);
        if (hadiths) {
          const hasMore = Boolean((payload as Record<string, unknown>).has_more);
          if (hadiths.length > 0 || requestedPage > 1 || hasMore) {
            res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
            return send(res, 200, {
              verseKey: key,
              source: 'Quran Foundation Hadith References',
              hadiths,
              page: requestedPage,
              hasMore
            });
          }
        }
      }
    } catch {
      // Fall through cleanly to verified classical & HadeethEnc sources
    }
  }

  // Tier 2: Verified Classical Thematic Bank + HadeethEnc Live API (works without QF keys!)
  if (requestedPage > 1) {
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return send(res, 200, {
      verseKey: key,
      source: 'المكتبة الحديثية الموثقة (كتب السنة المعتمدة)',
      hadiths: [],
      page: requestedPage,
      hasMore: false
    });
  }

  const resolved = await resolveVerifiedThematicAndEncHadiths(
    surahNumber,
    ayahNumber,
    fetcher,
    enableLiveHadeethEnc
  );
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  return send(res, 200, {
    verseKey: key,
    source: resolved.source,
    hadiths: resolved.hadiths,
    page: 1,
    hasMore: false
  });
}

export const __testing = {
  extractSahihHadiths,
  normalizeHadithBody,
  parseLimitedJson,
  parseHadeethEncRecord,
  isAcceptedHadithGrade,
  clearTokenCache: () => {
    cachedToken = null;
    pendingToken = null;
    hadeethEncCategoryCache.clear();
  }
};
