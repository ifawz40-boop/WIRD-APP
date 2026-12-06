/**
 * Pure deterministic key & spoken-text helpers shared between the build-time
 * Adhkar/Ruqyah audio generator and the browser runtime audio player.
 *
 * Zero Node-only dependencies so it runs identically in browser, Node, and tests.
 */

export const BUNDLED_ADHKAR_AUDIO_DIR = '/audio/adhkar';
export const BUNDLED_ADHKAR_MANIFEST_URL = `${BUNDLED_ADHKAR_AUDIO_DIR}/manifest.json`;

/**
 * Prepares an Arabic Prophetic dhikr or Ruqyah supplication for crystal-clear
 * classical Arabic TTS pronunciation while preserving every tashkeel diacritic.
 */
export function prepareDhikrSpokenText(rawText: string): string {
  return String(rawText || '')
    .replace(/ﷺ/g, ' صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ ')
    .replace(/ﷻ/g, ' جَلَّ جَلَالُهُ ')
    .replace(/[«»""]/g, ' ')
    .replace(/\(([^)]+)\)/g, '، $1، ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes whitespace for stable deduplication across identical dhikr texts
 * appearing in multiple categories or shared between Adhkar and Ruqyah.
 */
export function normalizeDhikrAudioLookupText(rawText: string): string {
  return String(rawText || '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic 16-hex-character dual FNV-1a hash of the normalized Arabic text.
 * Identical texts across Adhkar & Ruqyah automatically share one compact MP3.
 */
export function computeDhikrAudioKey(rawText: string): string {
  const normalized = normalizeDhikrAudioLookupText(rawText);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `dhikr-${part1}${part2}`;
}

/**
 * Returns the canonical same-origin static MP3 path for any Prophetic dhikr or Ruqyah dua.
 */
export function buildBundledDhikrAudioUrl(rawText: string): string {
  return `${BUNDLED_ADHKAR_AUDIO_DIR}/${computeDhikrAudioKey(rawText)}.mp3`;
}

export interface BundledDhikrAudioManifestEntry {
  key: string;
  url: string;
  bytes: number;
  durationSec: number;
  sampleTitle: string;
  itemIds: string[];
}

export interface BundledDhikrAudioManifest {
  schemaVersion: 1;
  voice: string;
  codec: 'mp3';
  bitrateKbps: number;
  sampleRateHz: number;
  totalEntries: number;
  totalBytes: number;
  generatedAtIso: string;
  entries: Record<string, BundledDhikrAudioManifestEntry>;
}
