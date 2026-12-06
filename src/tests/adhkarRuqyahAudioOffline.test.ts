import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { ADHKAR_ITEMS } from '../data/adhkarData';
import { RUQYAH_ITEMS } from '../data/ruqyahData';
import {
  BUNDLED_ADHKAR_AUDIO_DIR,
  buildBundledDhikrAudioUrl,
  computeDhikrAudioKey,
  normalizeDhikrAudioLookupText,
  prepareDhikrSpokenText,
  type BundledDhikrAudioManifest,
} from '../services/adhkarRuqyahAudioKeys';
import {
  buildAdhkarPlaylistTracks,
  collectAdhkarOfflineAudioTargets,
  collectAllAdhkarAndRuqyahOfflineTargets,
  collectRuqyahOfflineAudioTargets,
} from '../services/adhkarRuqyahAudioService';

export function runAdhkarRuqyahAudioOfflineTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;
  const test = (name: string, condition: boolean, details?: string) => {
    if (condition) {
      passed++;
      console.log(`  ✅ ${name}`);
    } else {
      failed++;
      console.error(`  ❌ ${name}${details ? ` (${details})` : ''}`);
    }
  };

  // 1. Deterministic keys & Arabic text preparation
  const sampleText = '  اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ ﷺ (ثلاثاً)  ';
  const prepared = prepareDhikrSpokenText(sampleText);
  test(
    'prepareDhikrSpokenText expands honorifics cleanly and preserves tashkeel',
    prepared.includes('صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ') &&
      !prepared.includes('ﷺ') &&
      prepared.includes('اللَّهُمَّ')
  );

  const keyA = computeDhikrAudioKey('سُبْحَانَ اللَّهِ   وَبِحَمْدِهِ');
  const keyB = computeDhikrAudioKey('  سُبْحَانَ اللَّهِ وَبِحَمْدِهِ ');
  test(
    'computeDhikrAudioKey normalizes whitespace and produces deterministic 16-hex keys',
    keyA === keyB && /^dhikr-[0-9a-f]{16}$/.test(keyA)
  );

  const urlA = buildBundledDhikrAudioUrl('سُبْحَانَ اللَّهِ وَبِحَمْدِهِ');
  test(
    'buildBundledDhikrAudioUrl builds canonical same-origin /audio/adhkar MP3 path',
    urlA === `${BUNDLED_ADHKAR_AUDIO_DIR}/${keyA}.mp3`
  );

  // 2. Religious-content routing boundary in Adhkar playlist builder
  const allTracks = buildAdhkarPlaylistTracks(ADHKAR_ITEMS);
  const quranTracks = allTracks.filter(t => t.kind === 'quran');
  const sunnahTracks = allTracks.filter(t => t.kind === 'sunnah');
  const quranItems = ADHKAR_ITEMS.filter(i => i.kind === 'quran');
  const nonQuranItems = ADHKAR_ITEMS.filter(i => i.kind !== 'quran');

  test(
    'buildAdhkarPlaylistTracks routes 100% of Quranic Adhkar exclusively to Qari ayahs (never TTS)',
    quranTracks.length > 0 &&
      quranTracks.every(
        t =>
          typeof t.surahNumber === 'number' &&
          typeof t.ayahNumber === 'number' &&
          typeof t.globalAyahNumber === 'number' &&
          t.globalAyahNumber >= 1 &&
          t.globalAyahNumber <= 6236 &&
          t.sunnahText === undefined
      ) &&
      quranItems.every(item => quranTracks.some(t => t.itemId === item.id))
  );

  test(
    'buildAdhkarPlaylistTracks routes 100% of Prophetic Adhkar exclusively to bundled/TTS sunnah tracks',
    sunnahTracks.length === nonQuranItems.length &&
      sunnahTracks.every(
        t => typeof t.sunnahText === 'string' && t.sunnahText.trim().length > 0 && t.globalAyahNumber === undefined
      )
  );

  // 3. Offline target coverage across Adhkar & Ruqyah
  const adhkarTargets = collectAdhkarOfflineAudioTargets(ADHKAR_ITEMS);
  const ruqyahTargets = collectRuqyahOfflineAudioTargets(RUQYAH_ITEMS);
  const combinedTargets = collectAllAdhkarAndRuqyahOfflineTargets();

  const expectedUniqueKeys = new Set<string>();
  for (const item of ADHKAR_ITEMS) {
    if (item.kind !== 'quran' && normalizeDhikrAudioLookupText(item.text)) {
      expectedUniqueKeys.add(computeDhikrAudioKey(item.text));
    }
  }
  for (const item of RUQYAH_ITEMS) {
    if (item.type === 'dua' && normalizeDhikrAudioLookupText(item.text)) {
      expectedUniqueKeys.add(computeDhikrAudioKey(item.text));
    }
  }

  test(
    'collectAllAdhkarAndRuqyahOfflineTargets covers every unique non-Quranic Adhkar and Ruqyah Dua plus Quran ayahs',
    adhkarTargets.sunnahUrls.length > 100 &&
      ruqyahTargets.sunnahUrls.length >= 15 &&
      combinedTargets.sunnahUrls.length === expectedUniqueKeys.size &&
      combinedTargets.uniqueGlobalAyahs.length >= 100,
    `combinedSunnah=${combinedTargets.sunnahUrls.length}, expected=${expectedUniqueKeys.size}, quranAyahs=${combinedTargets.uniqueGlobalAyahs.length}`
  );

  // 4. PWA & Vite precache integration for /audio/adhkar
  const swSource = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
  const viteSource = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');
  test(
    'Service Worker caches /audio/adhkar/*.mp3 cache-first and registers audio/mpeg MIME type',
    swSource.includes("'/audio/adhkar/'") &&
      swSource.includes("'.mp3': ['audio/mpeg', 'audio/mp3']") &&
      swSource.includes('ADHKAR_RUQYAH_DYNAMIC_CACHE_NAME')
  );
  test(
    'Vite offline precache manifest includes bundled public/audio/adhkar assets',
    viteSource.includes("path.join(publicDir, 'audio', 'adhkar')") &&
      viteSource.includes("'/audio/adhkar'")
  );

  // 5. UI wiring parity in Adhkar, Ruqyah, and Settings
  const adhkarCardSource = readFileSync(new URL('../components/adhkar/AdhkarCard.tsx', import.meta.url), 'utf8');
  const adhkarViewSource = readFileSync(new URL('../components/adhkar/AdhkarView.tsx', import.meta.url), 'utf8');
  const ruqyahViewSource = readFileSync(new URL('../components/ruqyah/RuqyahView.tsx', import.meta.url), 'utf8');
  const settingsViewSource = readFileSync(new URL('../components/settings/SettingsView.tsx', import.meta.url), 'utf8');

  test(
    'AdhkarCard exposes Play/Pause audio button for every card (both Quranic and Prophetic)',
    adhkarCardSource.includes('onPlayAudio') &&
      adhkarCardSource.includes('استماع') &&
      adhkarCardSource.includes('تلاوة') &&
      adhkarCardSource.includes('min-h-11')
  );
  test(
    'AdhkarView wires AdhkarAudioPlaylistController, full-section playback, and 1-tap offline caching',
    adhkarViewSource.includes('AdhkarAudioPlaylistController') &&
      adhkarViewSource.includes('استماع للقسم') &&
      adhkarViewSource.includes('prepareAdhkarRuqyahScopeOffline')
  );
  test(
    'RuqyahView supports instant Prophetic Dua playback through its single managed Audio element and offline caching',
    ruqyahViewSource.includes('resolvePropheticDhikrPlaybackSource') &&
      ruqyahViewSource.includes('استمع للدعاء') &&
      ruqyahViewSource.includes('prepareAdhkarRuqyahScopeOffline')
  );
  test(
    'SettingsView Offline tab includes dedicated Adhkar & Ruqyah offline audio preparation card',
    settingsViewSource.includes('settings-adhkar-ruqyah-offline-card') &&
      settingsViewSource.includes('تجهيز صوتيات الأذكار والرقية دون إنترنت')
  );

  // 6. Bundled static MP3 manifest, disk integrity & dual-cache cloud fallback check
  const audioServiceSource = readFileSync(new URL('../services/adhkarRuqyahAudioService.ts', import.meta.url), 'utf8');
  test(
    'Adhkar & Ruqyah offline service supports both pre-bundled MP3s and automatic /api/seerah-tts offline caching',
    audioServiceSource.includes('ADHKAR_RUQYAH_CONTENT_CACHE') &&
      audioServiceSource.includes('ADHKAR_RUQYAH_DYNAMIC_CACHE') &&
      audioServiceSource.includes("stylePreset: 'adhkar_ruqyah'") &&
      audioServiceSource.includes('fetchDevotionalTtsBlobWithRetry')
  );

  const audioDir = path.resolve(process.cwd(), 'public', 'audio', 'adhkar');
  const manifestPath = path.join(audioDir, 'manifest.json');
  const manifestExists = existsSync(manifestPath);
  if (manifestExists) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as BundledDhikrAudioManifest;
    const entryKeys = Object.keys(manifest.entries || {});
    let validOnDisk = 0;
    for (const key of entryKeys) {
      const mp3Path = path.join(audioDir, `${key}.mp3`);
      if (existsSync(mp3Path) && statSync(mp3Path).size >= 1024) {
        validOnDisk++;
      }
    }
    test(
      'Bundled Adhkar & Ruqyah audio manifest entries all exist as valid non-empty MP3 files on disk',
      entryKeys.length >= 16 &&
        validOnDisk === entryKeys.length &&
        manifest.totalEntries === entryKeys.length &&
        entryKeys.every(k => expectedUniqueKeys.has(k)),
      `manifest=${entryKeys.length}, validOnDisk=${validOnDisk}`
    );
  } else {
    test('Bundled Adhkar & Ruqyah audio manifest exists on disk', false, 'public/audio/adhkar/manifest.json missing');
  }

  return { passed, failed };
}
