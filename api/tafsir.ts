import { ALL_SURAHS } from '../src/data/quranMeta.ts';

export interface SupportedTafsirBook {
  id: number;
  name: string;
  slug: string;
  author?: string;
  source: 'qurancom' | 'quranpedia';
}

export const SUPPORTED_TAFSIR_BOOKS: Record<number, SupportedTafsirBook> = {
  16: {
    id: 16,
    name: 'التفسير الميسر',
    slug: 'ar-tafsir-muyassar',
    author: 'مجمع الملك فهد لطباعة المصحف الشريف',
    source: 'qurancom'
  },
  91: {
    id: 91,
    name: 'تفسير السعدي',
    slug: 'ar-tafseer-al-saddi',
    author: 'الشيخ عبد الرحمن بن ناصر السعدي',
    source: 'qurancom'
  },
  14: {
    id: 14,
    name: 'تفسير ابن كثير',
    slug: 'ar-tafsir-ibn-kathir',
    author: 'الحافظ ابن كثير الدمشقي',
    source: 'qurancom'
  },
  94: {
    id: 94,
    name: 'تفسير البغوي',
    slug: 'ar-tafsir-al-baghawi',
    author: 'الإمام البغوي',
    source: 'qurancom'
  },
  90: {
    id: 90,
    name: 'تفسير القرطبي',
    slug: 'ar-tafseer-al-qurtubi',
    author: 'الإمام القرطبي',
    source: 'qurancom'
  },
  27809: {
    id: 27809,
    name: 'التفسير الميسر',
    slug: 'ar-tafsir-muyassar',
    author: 'مجمع الملك فهد',
    source: 'quranpedia'
  }
};

const DEFAULT_BOOK_ID = 27809;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;
const MAX_RATE_LIMIT_BUCKETS = 1000;
const rateLimits = new Map<string, { count: number; resetAt: number }>();

function send(res: any, statusCode: number, payload: unknown) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(statusCode).json(payload);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseUpstreamJson(raw: string): unknown | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('<')) return null;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return null;
  }
}

function getClientIp(req: any): string {
  const realIp = req.headers?.['x-real-ip'];
  const realCandidate = Array.isArray(realIp) ? realIp[0] : realIp;
  if (typeof realCandidate === 'string' && realCandidate.trim()) return realCandidate.trim();
  if (typeof req.ip === 'string' && req.ip.trim()) return req.ip.trim();
  const remoteAddress = req.socket?.remoteAddress;
  if (typeof remoteAddress === 'string' && remoteAddress.trim()) return remoteAddress.trim();
  const forwarded = req.headers?.['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return typeof raw === 'string' && raw.trim() ? raw.split(',')[0].trim() : 'unknown';
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  if (rateLimits.size > MAX_RATE_LIMIT_BUCKETS) {
    for (const [key, record] of rateLimits.entries()) {
      if (now >= record.resetAt) rateLimits.delete(key);
    }
    while (rateLimits.size > MAX_RATE_LIMIT_BUCKETS) {
      const oldestKey = rateLimits.keys().next().value;
      if (typeof oldestKey !== 'string') break;
      rateLimits.delete(oldestKey);
    }
  }
  const current = rateLimits.get(ip);
  if (!current || now >= current.resetAt) {
    rateLimits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  current.count += 1;
  return current.count > RATE_LIMIT_MAX;
}

function createTimeoutSignal(timeoutMs: number): AbortSignal {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), timeoutMs);
  return controller.signal;
}

function cleanAsbabHtmlToPlainText(raw: string): string {
  return raw
    .replace(/<(script|style|iframe|object|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\s*br\s*\/?\s*>|<\s*\/(?:p|div|li|blockquote|h[1-6])\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function handleAsbabAlNuzul(surahNumber: number, ayahNumber: number, res: any) {
  const listUrl = `https://api.quranpedia.net/v1/ayah/${surahNumber}/${ayahNumber}/asbab`;
  const listRes = await fetch(listUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: createTimeoutSignal(7_000)
  });
  if (!listRes.ok) {
    res.setHeader('Cache-Control', 'no-store');
    return send(res, 200, { verseKey: `${surahNumber}:${ayahNumber}`, available: false });
  }
  const listRaw = (await listRes.text()).slice(0, 120_000);
  const listParsed = parseUpstreamJson(listRaw);
  const books = Array.isArray(listParsed)
    ? listParsed.filter((item): item is Record<string, unknown> => isRecord(item) && Number.isInteger(item.id))
    : [];
  if (books.length === 0) {
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return send(res, 200, { verseKey: `${surahNumber}:${ayahNumber}`, available: false });
  }

  // Prefer «المحرر في أسباب نزول القرآن من خلال الكتب التسعة» (460), then «أسباب نزول القرآن — الواحدي» (2919)
  const preferredOrder = [460, 2919];
  const orderedBooks = [...books].sort((a, b) => {
    const idxA = preferredOrder.indexOf(Number(a.id));
    const idxB = preferredOrder.indexOf(Number(b.id));
    return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  });

  for (const candidate of orderedBooks.slice(0, 2)) {
    const candidateId = Number(candidate.id);
    if (!Number.isInteger(candidateId) || candidateId <= 0 || candidateId > 999_999) continue;
    try {
      const bookUrl = `https://api.quranpedia.net/v1/ayah/${surahNumber}/${ayahNumber}/book/${candidateId}`;
      const bookRes = await fetch(bookUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: createTimeoutSignal(7_000)
      });
      if (!bookRes.ok) continue;
      const bookPayload = parseUpstreamJson((await bookRes.text()).slice(0, 180_000));
      if (!isRecord(bookPayload) || !Array.isArray(bookPayload.content)) continue;
      const cleanedParts = bookPayload.content
        .map(part => (isRecord(part) && typeof part.text === 'string' ? cleanAsbabHtmlToPlainText(part.text) : ''))
        .filter(text => text.length > 0);
      const joined = cleanedParts.join('\n\n').slice(0, 12_000).trim();
      if (!joined) continue;

      const bookObj = isRecord(bookPayload.book) ? bookPayload.book : null;
      const authorObj = bookObj && isRecord(bookObj.author) ? bookObj.author : null;
      const bookName =
        (typeof bookObj?.short_name === 'string' && bookObj.short_name.trim()) ||
        (typeof bookObj?.name === 'string' && bookObj.name.trim()) ||
        (typeof candidate.name === 'string' && candidate.name.trim()) ||
        'أسباب النزول';
      const authorName =
        (typeof authorObj?.ar_name === 'string' && authorObj.ar_name.trim()) ||
        (typeof candidate.author === 'string' && candidate.author.trim()) ||
        (candidateId === 2919 ? 'الإمام أبو الحسن الواحدي' : '');

      res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
      return send(res, 200, {
        verseKey: `${surahNumber}:${ayahNumber}`,
        available: true,
        book: {
          id: candidateId,
          name: bookName.slice(0, 160),
          ...(authorName ? { author: authorName.slice(0, 120) } : {})
        },
        text: joined
      });
    } catch {
      continue;
    }
  }

  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  return send(res, 200, { verseKey: `${surahNumber}:${ayahNumber}`, available: false });
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return send(res, 405, { error: 'METHOD_NOT_ALLOWED' });
  }

  try {
    const query = req.query || {};
    const surahNumber = Number(Array.isArray(query.surah) ? query.surah[0] : query.surah);
    const ayahNumber = Number(Array.isArray(query.ayah) ? query.ayah[0] : query.ayah);
    const requestType = String(Array.isArray(query.type) ? query.type[0] : (query.type ?? 'tafsir')).trim().toLowerCase();
    const rawBook = query.book || query.tafsir_id;
    const requestedBookId = Number(Array.isArray(rawBook) ? rawBook[0] : rawBook);

    const bookId = Number.isInteger(requestedBookId) && SUPPORTED_TAFSIR_BOOKS[requestedBookId]
      ? requestedBookId
      : DEFAULT_BOOK_ID;

    const bookMeta = SUPPORTED_TAFSIR_BOOKS[bookId];

    const surahMeta = ALL_SURAHS.find(surah => surah.number === surahNumber);
    if (!surahMeta || !Number.isInteger(ayahNumber) || ayahNumber < 1 || ayahNumber > surahMeta.versesCount) {
      return send(res, 400, { error: 'INVALID_QURAN_COORDINATES' });
    }

    const clientIp = getClientIp(req);
    if (isRateLimited(clientIp)) {
      res.setHeader('Retry-After', '60');
      return send(res, 429, { error: 'RATE_LIMITED' });
    }

    if (requestType === 'asbab') {
      return await handleAsbabAlNuzul(surahNumber, ayahNumber, res);
    }

    let content: Array<{ text: string; part?: number; page?: number; ayahs?: string }> = [];

    if (bookMeta.source === 'qurancom') {
      // Official Quran.com API v4
      const url = `https://api.quran.com/api/v4/tafsirs/${bookId}/by_ayah/${surahNumber}:${ayahNumber}`;
      const upstream = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: createTimeoutSignal(10_000)
      });
      if (!upstream.ok) {
        res.setHeader('Cache-Control', 'no-store');
        return send(res, 502, { error: 'TAFSIR_SOURCE_UNAVAILABLE' });
      }

      const payload = parseUpstreamJson(await upstream.text());
      if (!isRecord(payload) || !isRecord(payload.tafsir)) {
        res.setHeader('Cache-Control', 'no-store');
        return send(res, 502, { error: 'INVALID_TAFSIR_SOURCE_RESPONSE' });
      }
      const rawText = payload.tafsir.text;
      if (typeof rawText !== 'string' || !rawText.trim()) {
        res.setHeader('Cache-Control', 'no-store');
        return send(res, 404, { error: 'TAFSIR_NOT_FOUND' });
      }

      content = [{ text: rawText.slice(0, 50_000) }];
    } else {
      // Quranpedia / Legacy Book ID 27809
      const url = `https://api.quranpedia.net/v1/ayah/${surahNumber}/${ayahNumber}/book/${bookId}`;
      const upstream = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: createTimeoutSignal(10_000)
      });
      if (!upstream.ok) {
        res.setHeader('Cache-Control', 'no-store');
        return send(res, 502, { error: 'TAFSIR_SOURCE_UNAVAILABLE' });
      }

      const payload = parseUpstreamJson(await upstream.text());
      const bookRecord = isRecord(payload) && isRecord(payload.book) ? payload.book : null;
      const contentParts = isRecord(payload) && Array.isArray(payload.content) ? payload.content : null;
      if (!payload || bookRecord?.id !== bookId || !contentParts || contentParts.length > 50) {
        res.setHeader('Cache-Control', 'no-store');
        return send(res, 502, { error: 'INVALID_TAFSIR_SOURCE_RESPONSE' });
      }

      content = contentParts
        .filter((part): part is Record<string, unknown> =>
          isRecord(part) && typeof part.text === 'string' && part.text.trim().length > 0
        )
        .map(part => ({
          text: String(part.text).slice(0, 20_000),
          part: Number.isInteger(part.part) ? Number(part.part) : undefined,
          page: Number.isInteger(part.page) ? Number(part.page) : undefined,
          ayahs: typeof part.ayahs === 'string' ? part.ayahs.slice(0, 100) : undefined
        }));

      if (content.length === 0) {
        res.setHeader('Cache-Control', 'no-store');
        return send(res, 404, { error: 'TAFSIR_NOT_FOUND' });
      }
    }

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return send(res, 200, {
      book: {
        id: bookMeta.id,
        name: bookMeta.name,
        slug: bookMeta.slug,
        author: bookMeta.author
      },
      content,
      verseKey: `${surahNumber}:${ayahNumber}`
    });
  } catch (error: any) {
    res.setHeader('Cache-Control', 'no-store');
    return send(res, 502, {
      error: 'TAFSIR_SOURCE_ERROR',
      message: error?.name === 'TimeoutError' ? 'SOURCE_TIMEOUT' : 'SOURCE_ERROR'
    });
  }
}
