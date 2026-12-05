import { ALL_SURAHS } from '../data/quranMeta';

export interface AsbabAlNuzulResult {
  available: boolean;
  verseKey: string;
  bookName?: string;
  author?: string;
  text?: string;
  source?: 'cache' | 'network';
}

const CACHE_PREFIX = 'wird_asbab_nuzul_v1:';
const MAX_CACHED_ENTRIES = 80;
const memoryCache = new Map<string, AsbabAlNuzulResult>();

function readCached(key: string): AsbabAlNuzulResult | null {
  const mem = memoryCache.get(key);
  if (mem) return { ...mem, source: 'cache' };
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AsbabAlNuzulResult;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.available !== 'boolean') {
      localStorage.removeItem(key);
      return null;
    }
    memoryCache.set(key, parsed);
    return { ...parsed, source: 'cache' };
  } catch {
    return null;
  }
}

function writeCached(key: string, value: AsbabAlNuzulResult): void {
  memoryCache.set(key, value);
  try {
    if (typeof localStorage === 'undefined') return;
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(CACHE_PREFIX)) keys.push(k);
    }
    if (!keys.includes(key) && keys.length >= MAX_CACHED_ENTRIES) {
      localStorage.removeItem(keys[0]);
    }
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors cleanly
  }
}

/**
 * Fetches documented classical Asbab al-Nuzul (أسباب النزول) for an ayah
 * via the allowlisted `/api/tafsir?type=asbab` server proxy (QuranPedia:
 * «المحرر في أسباب نزول القرآن» / «أسباب النزول للواحدي»).
 * Returns `{ available: false }` cleanly when an ayah has no recorded story.
 */
export async function getAsbabAlNuzul(
  surahNumber: number,
  ayahNumber: number,
  signal?: AbortSignal
): Promise<AsbabAlNuzulResult> {
  const verseKey = `${surahNumber}:${ayahNumber}`;
  const surah = ALL_SURAHS.find(s => s.number === surahNumber);
  if (!surah || !Number.isInteger(ayahNumber) || ayahNumber < 1 || ayahNumber > surah.versesCount) {
    return { available: false, verseKey };
  }

  const cacheKey = `${CACHE_PREFIX}${verseKey}`;
  const cached = readCached(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(`/api/tafsir?type=asbab&surah=${surahNumber}&ayah=${ayahNumber}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal
    });
    if (!res.ok) return { available: false, verseKey };
    const data: unknown = await res.json();
    if (!data || typeof data !== 'object' || !('available' in data)) {
      return { available: false, verseKey };
    }
    const record = data as Record<string, unknown>;
    if (record.available !== true || typeof record.text !== 'string' || !record.text.trim()) {
      const empty: AsbabAlNuzulResult = { available: false, verseKey, source: 'network' };
      writeCached(cacheKey, empty);
      return empty;
    }

    const book = record.book && typeof record.book === 'object' ? (record.book as Record<string, unknown>) : null;
    const result: AsbabAlNuzulResult = {
      available: true,
      verseKey,
      bookName: typeof book?.name === 'string' && book.name.trim() ? book.name.trim() : 'أسباب النزول',
      ...(typeof book?.author === 'string' && book.author.trim() ? { author: book.author.trim() } : {}),
      text: record.text.trim(),
      source: 'network'
    };
    writeCached(cacheKey, result);
    return result;
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === 'AbortError')) throw error;
    return { available: false, verseKey };
  }
}
