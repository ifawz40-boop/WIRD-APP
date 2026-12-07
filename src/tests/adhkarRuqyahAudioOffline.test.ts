import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ADHKAR_ITEMS } from '../data/adhkarData';
import { RUQYAH_ITEMS } from '../data/ruqyahData';
import {
  HISN_MUSLIM_PER_DHIKR_ID_MAP,
  OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS,
  REAL_ADHKAR_SHEIKH_VOICES,
  REAL_RUQYAH_SHEIKH_VOICES,
  buildYouTubeNoCookieEmbedUrl,
  getHisnMuslimAudioUrlForItemId,
  getRealAdhkarSheikhVoice,
  getRealRuqyahSheikhVoice,
  resolveSheikhTrackForCategory,
} from '../data/adhkarRuqyahSheikhAudio';
import {
  buildAdhkarPlaylistTracks,
  collectAdhkarOfflineAudioTargets,
  collectAllAdhkarAndRuqyahOfflineTargets,
  collectRuqyahOfflineAudioTargets,
  getSavedAdhkarSheikhId,
  getSavedRuqyahSheikhId,
  hasRealSheikhAudioForAdhkarItem,
  hasRealSheikhPerItemAudioForRuqyahDua,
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

  // 1. Official Sheikh Mishary Alafasy YouTube recordings requested by user
  test(
    'OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS maps exact verified YouTube IDs for Ruqyah, Morning, and Evening',
    OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS.ruqyah.videoId === 'waxbAKa-9Fc' &&
      OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS.morning.videoId === 'OIWahnI8rSI' &&
      OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS.evening.videoId === 'TGtdZmxsM5Q' &&
      buildYouTubeNoCookieEmbedUrl('waxbAKa-9Fc').startsWith('https://www.youtube-nocookie.com/embed/waxbAKa-9Fc?')
  );

  // 2. Multi-Sheikh real human voice catalogs for Adhkar and Ruqyah
  const defaultAdhkarSheikh = getRealAdhkarSheikhVoice(getSavedAdhkarSheikhId());
  const defaultRuqyahSheikh = getRealRuqyahSheikhVoice(getSavedRuqyahSheikhId());

  test(
    'REAL_ADHKAR_SHEIKH_VOICES provides multiple real human Sheikhs with Alafasy default covering Morning/Evening/Sleep/Wake/Travel',
    REAL_ADHKAR_SHEIKH_VOICES.length >= 7 &&
      defaultAdhkarSheikh.id === 'alafasy' &&
      Boolean(defaultAdhkarSheikh.tracksByCategory.morning?.mp3Url.startsWith('https://')) &&
      Boolean(defaultAdhkarSheikh.tracksByCategory.evening?.mp3Url.startsWith('https://')) &&
      Boolean(defaultAdhkarSheikh.tracksByCategory.sleeping?.mp3Url.startsWith('https://')) &&
      Boolean(defaultAdhkarSheikh.tracksByCategory.waking_up?.mp3Url.startsWith('https://')) &&
      Boolean(defaultAdhkarSheikh.tracksByCategory.travel?.mp3Url.startsWith('https://')) &&
      defaultAdhkarSheikh.tracksByCategory.morning?.youtubeVideoId === 'OIWahnI8rSI' &&
      defaultAdhkarSheikh.tracksByCategory.evening?.youtubeVideoId === 'TGtdZmxsM5Q'
  );

  test(
    'REAL_RUQYAH_SHEIKH_VOICES provides multiple real human Sheikhs with Alafasy default and valid HTTPS MP3s',
    REAL_RUQYAH_SHEIKH_VOICES.length >= 7 &&
      defaultRuqyahSheikh.id === 'alafasy' &&
      defaultRuqyahSheikh.youtubeVideoId === 'waxbAKa-9Fc' &&
      REAL_RUQYAH_SHEIKH_VOICES.every(s => s.mp3Url.startsWith('https://') && s.mp3Url.endsWith('.mp3'))
  );

  const farisMorning = resolveSheikhTrackForCategory('faris_abbad', 'morning');
  test(
    'resolveSheikhTrackForCategory resolves alternative real Sheikhs cleanly',
    farisMorning !== null &&
      farisMorning.sheikh.id === 'faris_abbad' &&
      farisMorning.track.mp3Url.startsWith('https://')
  );

  const hisnIds = Object.values(HISN_MUSLIM_PER_DHIKR_ID_MAP);
  const sayyidUrl = getHisnMuslimAudioUrlForItemId('adhkar-sayyid-istighfar');
  test(
    'HISN_MUSLIM_PER_DHIKR_ID_MAP maps 120+ individual Adhkar/Ruqyah items to verified real human Sheikh MP3s',
    hisnIds.length >= 120 &&
      hisnIds.every(n => Number.isInteger(n) && n > 0) &&
      sayyidUrl === 'https://www.hisnmuslim.com/audio/ar/79.mp3',
    `mapped=${hisnIds.length}, sayyidUrl=${sayyidUrl}`
  );

  // 3. Zero AI voice in Adhkar & Ruqyah (removed completely)
  const legacyAiDir = path.resolve(process.cwd(), 'public', 'audio', 'adhkar');
  const legacyAiKeysPath = path.resolve(process.cwd(), 'src', 'services', 'adhkarRuqyahAudioKeys.ts');
  const audioServiceSource = readFileSync(new URL('../services/adhkarRuqyahAudioService.ts', import.meta.url), 'utf8');
  const adhkarCardSource = readFileSync(new URL('../components/adhkar/AdhkarCard.tsx', import.meta.url), 'utf8');
  const adhkarViewSource = readFileSync(new URL('../components/adhkar/AdhkarView.tsx', import.meta.url), 'utf8');
  const ruqyahViewSource = readFileSync(new URL('../components/ruqyah/RuqyahView.tsx', import.meta.url), 'utf8');
  const sheikhDeckSource = readFileSync(new URL('../components/shared/RealSheikhAudioDeck.tsx', import.meta.url), 'utf8');
  const settingsViewSource = readFileSync(new URL('../components/settings/SettingsView.tsx', import.meta.url), 'utf8');
  const seerahTtsApiSource = readFileSync(new URL('../../api/seerah-tts.ts', import.meta.url), 'utf8');

  const combinedAdhkarRuqyahCode =
    audioServiceSource + adhkarCardSource + adhkarViewSource + ruqyahViewSource + sheikhDeckSource;

  test(
    'AI TTS and AI-generated MP3 assets are completely removed from Adhkar and Ruqyah',
    !existsSync(legacyAiDir) &&
      !existsSync(legacyAiKeysPath) &&
      !combinedAdhkarRuqyahCode.includes('/api/seerah-tts') &&
      !combinedAdhkarRuqyahCode.includes('fetchDevotionalTtsBlobWithRetry') &&
      !combinedAdhkarRuqyahCode.includes('adhkar_ruqyah') &&
      !seerahTtsApiSource.includes('adhkar_ruqyah')
  );

  // 4. Religious-content routing boundary in Adhkar playlist builder
  const allTracks = buildAdhkarPlaylistTracks(ADHKAR_ITEMS);
  const quranTracks = allTracks.filter(t => t.kind === 'quran');
  const sunnahTracks = allTracks.filter(t => t.kind === 'sunnah');
  const quranItems = ADHKAR_ITEMS.filter(i => i.kind === 'quran');
  const mappedNonQuranItems = ADHKAR_ITEMS.filter(
    i => i.kind !== 'quran' && hasRealSheikhAudioForAdhkarItem(i)
  );

  test(
    'buildAdhkarPlaylistTracks routes 100% of Quranic Adhkar exclusively to authentic Qari ayahs',
    quranTracks.length > 0 &&
      quranTracks.every(
        t =>
          typeof t.surahNumber === 'number' &&
          typeof t.ayahNumber === 'number' &&
          typeof t.globalAyahNumber === 'number' &&
          t.globalAyahNumber >= 1 &&
          t.globalAyahNumber <= 6236 &&
          t.sheikhAudioUrl === undefined
      ) &&
      quranItems.every(item => quranTracks.some(t => t.itemId === item.id))
  );

  test(
    'buildAdhkarPlaylistTracks routes Prophetic Adhkar exclusively to verified real human Sheikh MP3 URLs',
    sunnahTracks.length === mappedNonQuranItems.length &&
      sunnahTracks.length >= 100 &&
      sunnahTracks.every(
        t =>
          typeof t.sheikhAudioUrl === 'string' &&
          t.sheikhAudioUrl.startsWith('https://www.hisnmuslim.com/audio/ar/') &&
          t.globalAyahNumber === undefined
      ),
    `sunnahTracks=${sunnahTracks.length}, mapped=${mappedNonQuranItems.length}`
  );

  test(
    'hasRealSheikhPerItemAudioForRuqyahDua accurately distinguishes Hisn al-Muslim split duas from full-session Ruqyah duas',
    hasRealSheikhPerItemAudioForRuqyahDua('d-4') === true &&
      hasRealSheikhPerItemAudioForRuqyahDua('d-1') === false
  );

  // 5. Offline target coverage across Adhkar & Ruqyah (real Sheikh per-item MP3s + Quran ayahs)
  const adhkarTargets = collectAdhkarOfflineAudioTargets(ADHKAR_ITEMS);
  const ruqyahTargets = collectRuqyahOfflineAudioTargets(RUQYAH_ITEMS);
  const combinedTargets = collectAllAdhkarAndRuqyahOfflineTargets();

  test(
    'Offline audio target collectors cover verified real Sheikh per-item MP3s and Quran ayahs',
    adhkarTargets.sunnahUrls.length >= 80 &&
      ruqyahTargets.sunnahUrls.length >= 10 &&
      combinedTargets.sunnahUrls.length >= 90 &&
      combinedTargets.sunnahUrls.every(url => url.startsWith('https://www.hisnmuslim.com/audio/ar/')) &&
      combinedTargets.uniqueGlobalAyahs.length >= 100,
    `adhkarSunnah=${adhkarTargets.sunnahUrls.length}, ruqyahSunnah=${ruqyahTargets.sunnahUrls.length}, combinedSunnah=${combinedTargets.sunnahUrls.length}, quranAyahs=${combinedTargets.uniqueGlobalAyahs.length}`
  );

  // 6. PWA Service Worker & Vite config integration for real Sheikh MP3s
  const swSource = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
  const viteSource = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');
  test(
    'Service Worker caches verified real Sheikh MP3 hosts cache-first and no longer references deleted /audio/adhkar/',
    swSource.includes('www.hisnmuslim.com') &&
      swSource.includes('archive.org') &&
      swSource.includes('ADHKAR_RUQYAH_DYNAMIC_CACHE_NAME') &&
      !swSource.includes("'/audio/adhkar/'")
  );
  test(
    'Vite offline precache script no longer walks deleted public/audio/adhkar directory',
    !viteSource.includes("path.join(publicDir, 'audio', 'adhkar')")
  );

  // 7. UI wiring parity in Adhkar, Ruqyah, RealSheikhAudioDeck, and Settings
  test(
    'RealSheikhAudioDeck renders multi-Sheikh selector, direct MP3 controls, offline save, and official YouTube no-cookie embed',
    sheikhDeckSource.includes('buildYouTubeNoCookieEmbedUrl') &&
      sheikhDeckSource.includes('downloadRealSheikhUrlToOfflineCache') &&
      sheikhDeckSource.includes('التسجيل الرسمي (يوتيوب)') &&
      sheikhDeckSource.includes('min-h-11')
  );
  test(
    'AdhkarCard exposes Play/Pause audio button for supported items with min-h-11 mobile target',
    adhkarCardSource.includes('onPlayAudio') &&
      adhkarCardSource.includes('hasAudio') &&
      adhkarCardSource.includes('استماع') &&
      adhkarCardSource.includes('تلاوة') &&
      adhkarCardSource.includes('min-h-11')
  );
  test(
    'AdhkarView wires RealSheikhAudioDeck, AdhkarAudioPlaylistController, full-section playback, and offline caching',
    adhkarViewSource.includes('RealSheikhAudioDeck') &&
      adhkarViewSource.includes('adhkar-hub-sheikh-deck') &&
      adhkarViewSource.includes('adhkar-category-sheikh-deck') &&
      adhkarViewSource.includes('AdhkarAudioPlaylistController') &&
      adhkarViewSource.includes('استماع للقسم') &&
      adhkarViewSource.includes('prepareAdhkarRuqyahScopeOffline')
  );
  test(
    'RuqyahView wires RealSheikhAudioDeck and real Sheikh Prophetic Dua playback through its single managed Audio element',
    ruqyahViewSource.includes('RealSheikhAudioDeck') &&
      ruqyahViewSource.includes('ruqyah-sheikh-deck') &&
      ruqyahViewSource.includes('resolvePropheticDhikrPlaybackSource') &&
      ruqyahViewSource.includes('استمع للدعاء') &&
      ruqyahViewSource.includes('prepareAdhkarRuqyahScopeOffline')
  );
  test(
    'SettingsView Offline tab includes Adhkar & Ruqyah offline card and real Sheikh voice selectors',
    settingsViewSource.includes('settings-adhkar-ruqyah-offline-card') &&
      settingsViewSource.includes('تجهيز صوتيات الأذكار والرقية دون إنترنت') &&
      settingsViewSource.includes('اختيار صوت الشيخ المفضل للأذكار') &&
      settingsViewSource.includes('اختيار صوت الشيخ المفضل للرقية الشرعية')
  );

  return { passed, failed };
}
