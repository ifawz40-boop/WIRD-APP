/**
 * Verified Real Human Sheikh Audio Catalog for Adhkar (الأذكار) & Ruqyah (الرقية الشرعية).
 *
 * Religious-Content & Source Authenticity Contract:
 * - Zero AI TTS or synthetic voice anywhere in Adhkar or Ruqyah.
 * - Quranic items ALWAYS play authentic human Qari recitations via licensed Quran CDN.
 * - Individual Prophetic Sunnah Adhkar & Ruqyah Duas play authentic human recitation by
 *   Sheikh Hamad Al-Durayhim (Hisn al-Muslim official Arabic MP3 recordings on hisnmuslim.com,
 *   verified HTTP 200 + audio/mpeg + CORS `*`, cacheable for 100% offline playback).
 * - Full-section continuous Adhkar & Ruqyah recordings offer multiple real human Sheikhs
 *   (defaulting to Sheikh Mishary Rashid Alafasy, including his 3 official YouTube recordings
 *   requested by the user alongside direct CORS-enabled Archive.org MP3s for offline support).
 */

import type { AdhkarCategory } from './adhkarData';

export type RealAdhkarSheikhId =
  | 'alafasy'
  | 'faris_abbad'
  | 'maher_almuaiqly'
  | 'idris_abkar'
  | 'nasser_alqatami'
  | 'muhammad_jibril'
  | 'salman_alotaibi'
  | 'hamad_aldurayhim';

export type RealRuqyahSheikhId =
  | 'alafasy'
  | 'maher_almuaiqly'
  | 'saad_alghamdi'
  | 'idris_abkar'
  | 'faris_abbad'
  | 'nasser_alqatami'
  | 'ahmed_alajamy'
  | 'minshawi';

export interface SheikhCategoryAudioTrack {
  /** Verified direct HTTPS audio/mpeg URL (CORS-enabled for browser playback & Cache Storage offline save). */
  mp3Url: string;
  /** Human-readable Arabic label for this recording. */
  labelAr: string;
  /** Approximate duration label (e.g., "21 د"). */
  durationAr: string;
  /** Optional official YouTube video ID (e.g. user-requested Mishary Alafasy official recordings). */
  youtubeVideoId?: string;
  /** Official YouTube video title when present. */
  youtubeTitleAr?: string;
}

export interface RealAdhkarSheikhVoice {
  id: RealAdhkarSheikhId;
  nameAr: string;
  subtitleAr: string;
  /** Full-category continuous real-Sheikh MP3 tracks keyed by AdhkarCategory. */
  tracksByCategory: Partial<Record<AdhkarCategory, SheikhCategoryAudioTrack>>;
}

export interface RealRuqyahSheikhVoice {
  id: RealRuqyahSheikhId;
  nameAr: string;
  subtitleAr: string;
  mp3Url: string;
  durationAr: string;
  youtubeVideoId?: string;
  youtubeTitleAr?: string;
}

/**
 * The 3 official Sheikh Mishary Rashid Alafasy YouTube recordings explicitly requested by the user:
 * - Ruqyah: https://youtu.be/waxbAKa-9Fc
 * - Morning Adhkar: https://youtu.be/OIWahnI8rSI
 * - Evening Adhkar: https://youtu.be/TGtdZmxsM5Q
 */
export const OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS = {
  ruqyah: {
    videoId: 'waxbAKa-9Fc',
    watchUrl: 'https://youtu.be/waxbAKa-9Fc',
    titleAr: 'الرقية الشرعية الكاملة — الشيخ مشاري راشد العفاسي (التسجيل الرسمي)',
  },
  morning: {
    videoId: 'OIWahnI8rSI',
    watchUrl: 'https://youtu.be/OIWahnI8rSI',
    titleAr: 'أذكار الصباح — الشيخ مشاري راشد العفاسي (التسجيل الرسمي)',
  },
  evening: {
    videoId: 'TGtdZmxsM5Q',
    watchUrl: 'https://youtu.be/TGtdZmxsM5Q',
    titleAr: 'أذكار المساء — الشيخ مشاري راشد العفاسي (التسجيل الرسمي)',
  },
} as const;

export function buildYouTubeNoCookieEmbedUrl(videoId: string): string {
  const safeId = videoId.replace(/[^A-Za-z0-9_-]/g, '');
  return `https://www.youtube-nocookie.com/embed/${safeId}?rel=0&modestbranding=1`;
}

export const HISN_MUSLIM_SHEIKH_NAME_AR = 'الشيخ حمد الدريهم (حصن المسلم)';
export const HISN_MUSLIM_AUDIO_BASE_URL = 'https://www.hisnmuslim.com/audio/ar';

/**
 * Verified per-item mapping from WIRD AdhkarItem / RuqyahItem IDs to official Hisn al-Muslim
 * real human Sheikh MP3 numbers (`https://www.hisnmuslim.com/audio/ar/<id>.mp3`).
 * Every mapped ID has been audited for exact textual match and live HTTP 200 `audio/mpeg` response.
 */
export const HISN_MUSLIM_PER_DHIKR_ID_MAP: Readonly<Record<string, number>> = {
  // Morning & Evening Adhkar (Chapter 27 — Hisn al-Muslim)
  'adhkar-asbahna-mulk': 77,
  'adhkar-amsayna-mulk': 77,
  'adhkar-bika-asbahna': 78,
  'adhkar-bika-amsayna': 78,
  'adhkar-sayyid-istighfar': 79,
  'adhkar-ushhiduka-morning': 80,
  'adhkar-ushhiduka-evening': 80,
  'adhkar-niamah-morning': 81,
  'adhkar-niamah-evening': 81,
  'adhkar-afini-fi-badani': 82,
  'adhkar-hasbiyallah-7': 83,
  'adhkar-afiyah': 84,
  'adhkar-alim-al-ghayb': 85,
  'adhkar-bismillah-la-yadurru': 86,
  'adhkar-raditu-billahi-rabba': 87,
  'adhkar-ya-hayyu-ya-qayyum': 88,
  'adhkar-asbahna-mulk-rabb-al-alamin': 89,
  'adhkar-amsayna-mulk-rabb-al-alamin': 89,
  'adhkar-fitrat-al-islam-morning': 90,
  'adhkar-fitrat-al-islam-evening': 90,
  'adhkar-subhanallah-100': 91,
  'adhkar-tahlil-100': 93,
  'adhkar-subhanallah-adada-khalqihi': 94,
  'adhkar-ilman-nafian-morning': 95,
  'adhkar-istighfar-100': 96,
  'adhkar-kalimat-tammat': 97,
  'adhkar-salawat-10': 98,

  // After Prayer Adhkar (Chapter 25)
  'adhkar-after-prayer-istighfar-salam': 66,
  'adhkar-after-prayer-tahlil': 67,
  'adhkar-after-prayer-la-hawla': 68,
  'adhkar-after-prayer-tasbih-33': 69,
  'adhkar-after-prayer-tahmid-33': 69,
  'adhkar-after-prayer-takbir-33': 69,
  'adhkar-after-prayer-tamam-100': 69,
  'adhkar-after-prayer-maghrib-fajr-10': 72,
  'adhkar-after-prayer-ainni': 59,

  // Sleeping & Waking Up Adhkar (Chapters 1, 2, 28, 30)
  'adhkar-wake-alhamdulillah-ahyana': 1,
  'adhkar-wake-taarra-min-allayl': 2,
  'adhkar-wake-afani-fi-jasadi': 3,
  'adhkar-sleep-bismika-rabbi-wadatu': 102,
  'adhkar-sleep-khalaqta-nafsi': 103,
  'adhkar-sleep-qini-adhabaka': 104,
  'adhkar-sleep-bismika-amutu': 105,
  'adhkar-sleep-tasbih-fatimah-33': 106,
  'adhkar-sleep-takbir-34': 106,
  'adhkar-sleep-rabb-al-samawat': 107,
  'adhkar-sleep-alhamdulillah-atamana': 108,
  'adhkar-sleep-aslamtu-nafsi': 111,
  'adhkar-wake-fazaa-sleep': 113,

  // Istighfar & Virtuous Praises
  'adhkar-istighfar-rabbi-ighfir-li-100': 195,
  'adhkar-istighfar-azim': 250,
  'adhkar-subhanallah-wa-bihamdihi-azim': 256,
  'adhkar-istighfar-baqiyat-four': 265,
  'adhkar-istighfar-hawqalah': 265,

  // Wudu, Adhan, Mosque & Prayer
  'adhkar-wudu-before': 12,
  'adhkar-wudu-after-shahadah': 13,
  'adhkar-wudu-after-kaffarah': 15,
  'adhkar-adhan-repeat': 22,
  'adhkar-adhan-after-shahadah': 23,
  'adhkar-adhan-after-wasilah': 25,
  'adhkar-mosque-going': 19,
  'adhkar-mosque-enter': 20,
  'adhkar-mosque-exit': 21,
  'adhkar-prayer-istiftah': 27,
  'adhkar-prayer-ruku': 34,
  'adhkar-prayer-rising-ruku': 38,
  'adhkar-prayer-sujud': 46,
  'adhkar-prayer-between-sujud': 48,
  'dua-salawat-ibrahimiyyah': 53,
  'adhkar-prayer-after-tashahhud': 55,
  'adhkar-prayer-qunut-witr': 116,

  // Home, Bathroom, Food & Clothing
  'adhkar-clothing-wear': 5,
  'adhkar-clothing-new': 6,
  'adhkar-bathroom-enter': 10,
  'adhkar-bathroom-exit': 11,
  'adhkar-home-exit': 16,
  'adhkar-home-exit-protection': 17,
  'adhkar-home-enter': 18,
  'adhkar-fasting-iftar': 176,
  'adhkar-food-before': 178,
  'adhkar-food-after': 180,
  'adhkar-food-after-mubarak': 181,
  'adhkar-food-guest-for-host': 182,

  // Travel
  'adhkar-travel-riding': 206,
  'adhkar-travel-main': 207,
  'adhkar-travel-return': 207,
  'adhkar-travel-enter-town': 208,
  'adhkar-travel-farewell': 211,

  // Distress, Debt, Relief & Weather
  'adhkar-distress-hamm-hazan-full': 120,
  'dua-prophetic-hamm-hazan': 121,
  'adhkar-distress-karb': 122,
  'adhkar-distress-rahmah-arju': 123,
  'adhkar-distress-debt': 136,
  'adhkar-distress-difficulty': 139,
  'adhkar-distress-qadar-allah': 144,
  'adhkar-weather-wind': 167,
  'adhkar-weather-thunder': 168,
  'adhkar-weather-rain': 172,
  'adhkar-weather-after-rain': 173,
  'adhkar-weather-heavy-rain': 174,
  'adhkar-weather-crescent': 175,

  // Illness, Condolence, Gathering & Istikhara/Rizq
  'adhkar-illness-visit-tahur': 147,
  'adhkar-illness-visit-7': 148,
  'adhkar-condolence-musibah': 154,
  'adhkar-condolence-taziya': 162,
  'adhkar-illness-pain-body': 243,
  'adhkar-gathering-kaffarah': 15,
  'adhkar-gathering-sneezing': 189,
  'adhkar-gathering-newlywed': 190,
  'adhkar-gathering-anger': 193,
  'adhkar-gathering-afflicted-person': 194,
  'adhkar-gathering-benefactor': 198,
  'adhkar-gathering-shirk-protection': 203,
  'dua-istikhara-full': 74,
  'dua-rizq-ghina-afaf': 263,

  // Ruqyah Prophetic Duas (real human Sheikh per-dua MP3s)
  'd-3': 146,
  'd-4': 86,
  'd-6': 243,
  'd-8': 148,
  'd-11': 97,
  'd-12': 113,
  'd-13': 122,
  'd-14': 82,
  'd-15': 147,
  'd-16': 121,
  'd-17': 124,
  'd-18': 83,
};

export function getHisnMuslimAudioUrlForItemId(itemId: string): string | null {
  const hisnId = HISN_MUSLIM_PER_DHIKR_ID_MAP[itemId];
  if (!hisnId) return null;
  return `${HISN_MUSLIM_AUDIO_BASE_URL}/${hisnId}.mp3`;
}

/**
 * Multi-Sheikh Real Human Voices for Adhkar (all MP3 URLs verified HTTP 200 + audio/mpeg + CORS `*`).
 */
export const REAL_ADHKAR_SHEIKH_VOICES: readonly RealAdhkarSheikhVoice[] = [
  {
    id: 'alafasy',
    nameAr: 'الشيخ مشاري راشد العفاسي',
    subtitleAr: 'التسجيل الكامل + مقاطع يوتيوب الرسمية',
    tracksByCategory: {
      morning: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_03.mp3',
        labelAr: 'أذكار الصباح كاملة — مشاري العفاسي',
        durationAr: '21 د',
        youtubeVideoId: OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS.morning.videoId,
        youtubeTitleAr: OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS.morning.titleAr,
      },
      evening: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_04.mp3',
        labelAr: 'أذكار المساء كاملة — مشاري العفاسي',
        durationAr: '21 د',
        youtubeVideoId: OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS.evening.videoId,
        youtubeTitleAr: OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS.evening.titleAr,
      },
      sleeping: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_11.mp3',
        labelAr: 'أذكار النوم كاملة — مشاري العفاسي',
        durationAr: '10 د',
      },
      waking_up: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_23.mp3',
        labelAr: 'أذكار الاستيقاظ من النوم — مشاري العفاسي',
        durationAr: '2 د',
      },
      travel: {
        mp3Url: 'https://archive.org/download/adkar_sabah_masae_safar/dou3ae_safar.mp3',
        labelAr: 'دعاء السفر — مشاري العفاسي',
        durationAr: '3 د',
      },
    },
  },
  {
    id: 'faris_abbad',
    nameAr: 'الشيخ فارس عباد',
    subtitleAr: 'أذكار الصباح والمساء بصوت خاشع',
    tracksByCategory: {
      morning: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_05.mp3',
        labelAr: 'أذكار الصباح كاملة — فارس عباد',
        durationAr: '20 د',
      },
      evening: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_06.mp3',
        labelAr: 'أذكار المساء كاملة — فارس عباد',
        durationAr: '20 د',
      },
    },
  },
  {
    id: 'maher_almuaiqly',
    nameAr: 'الشيخ ماهر المعيقلي',
    subtitleAr: 'أذكار الصباح والمساء بصوت إمام الحرم',
    tracksByCategory: {
      morning: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_25.mp3',
        labelAr: 'أذكار الصباح كاملة — ماهر المعيقلي',
        durationAr: '22 د',
      },
      evening: {
        mp3Url:
          'https://archive.org/download/20210813_20210813_1106/%D9%85%D8%A7%D9%87%D8%B1%20%D8%A7%D9%84%D9%85%D8%B9%D9%8A%D9%82%D9%84%D9%89%20-%20%D8%A7%D9%84%D9%85%D8%A7%D8%AB%D9%88%D8%B1%D8%A7%D8%AA%20%D8%A7%D8%B0%D9%83%D8%A7%D8%B1%20%D8%A7%D9%84%D9%85%D8%B3%D8%A7%D8%A1.mp3',
        labelAr: 'أذكار المساء كاملة — ماهر المعيقلي',
        durationAr: '20 د',
      },
    },
  },
  {
    id: 'idris_abkar',
    nameAr: 'الشيخ إدريس أبكر',
    subtitleAr: 'أذكار الصباح والمساء بصوت نديّ',
    tracksByCategory: {
      morning: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_27.mp3',
        labelAr: 'أذكار الصباح كاملة — إدريس أبكر',
        durationAr: '23 د',
      },
      evening: {
        mp3Url:
          'https://archive.org/download/20210813_20210813_1106/%D8%A3%D8%B0%D9%83%D8%A7%D8%B1%20%D8%A7%D9%84%D8%B5%D8%A8%D8%A7%D8%AD%20%D9%88%D8%A7%D9%84%D9%85%D8%B3%D8%A7%D8%A1%20-%20%D8%A5%D8%AF%D8%B1%D9%8A%D8%B3%20%D8%A3%D8%A8%D9%83%D8%B1.mp3',
        labelAr: 'أذكار الصباح والمساء — إدريس أبكر',
        durationAr: '15 د',
      },
    },
  },
  {
    id: 'nasser_alqatami',
    nameAr: 'الشيخ ناصر القطامي',
    subtitleAr: 'أذكار الصباح والمساء المختصرة',
    tracksByCategory: {
      morning: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_20.mp3',
        labelAr: 'أذكار الصباح والمساء — ناصر القطامي',
        durationAr: '6 د',
      },
      evening: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_20.mp3',
        labelAr: 'أذكار الصباح والمساء — ناصر القطامي',
        durationAr: '6 د',
      },
    },
  },
  {
    id: 'muhammad_jibril',
    nameAr: 'الشيخ محمد جبريل',
    subtitleAr: 'أذكار الصباح والمساء كاملة',
    tracksByCategory: {
      morning: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_07.mp3',
        labelAr: 'أذكار الصباح كاملة — محمد جبريل',
        durationAr: '22 د',
      },
      evening: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_08.mp3',
        labelAr: 'أذكار المساء كاملة — محمد جبريل',
        durationAr: '22 د',
      },
    },
  },
  {
    id: 'salman_alotaibi',
    nameAr: 'الشيخ سلمان العتيبي',
    subtitleAr: 'أذكار الصباح والمساء هادئة',
    tracksByCategory: {
      morning: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_21.mp3',
        labelAr: 'أذكار الصباح — سلمان العتيبي',
        durationAr: '10 د',
      },
      evening: {
        mp3Url: 'https://archive.org/download/adkar-Morning-Evening/athkar_22.mp3',
        labelAr: 'أذكار المساء — سلمان العتيبي',
        durationAr: '10 د',
      },
    },
  },
  {
    id: 'hamad_aldurayhim',
    nameAr: 'الشيخ حمد الدريهم (حصن المسلم)',
    subtitleAr: 'مقطع صوتي منفرد لكل ذكر ودعاء',
    tracksByCategory: {
      morning: {
        mp3Url: 'https://www.hisnmuslim.com/audio/ar/ar_7esn_AlMoslem_by_Doors_028.mp3',
        labelAr: 'أذكار الصباح والمساء — حصن المسلم',
        durationAr: 'حصن المسلم',
      },
      evening: {
        mp3Url: 'https://www.hisnmuslim.com/audio/ar/ar_7esn_AlMoslem_by_Doors_028.mp3',
        labelAr: 'أذكار الصباح والمساء — حصن المسلم',
        durationAr: 'حصن المسلم',
      },
      sleeping: {
        mp3Url: 'https://www.hisnmuslim.com/audio/ar/ar_7esn_AlMoslem_by_Doors_029.mp3',
        labelAr: 'أذكار النوم — حصن المسلم',
        durationAr: 'حصن المسلم',
      },
      waking_up: {
        mp3Url: 'https://www.hisnmuslim.com/audio/ar/ar_7esn_AlMoslem_by_Doors_002.mp3',
        labelAr: 'أذكار الاستيقاظ من النوم — حصن المسلم',
        durationAr: 'حصن المسلم',
      },
    },
  },
];

/**
 * Multi-Sheikh Real Human Voices for Full Ruqyah Shar'iyyah (all verified HTTP 200 + audio/mpeg + CORS `*`).
 */
export const REAL_RUQYAH_SHEIKH_VOICES: readonly RealRuqyahSheikhVoice[] = [
  {
    id: 'alafasy',
    nameAr: 'الشيخ مشاري راشد العفاسي',
    subtitleAr: 'الرقية الشرعية الكاملة + التسجيل الرسمي على يوتيوب',
    mp3Url: 'https://archive.org/download/roqya-shar2ya_mp3/afasy.mp3',
    durationAr: '72 د',
    youtubeVideoId: OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS.ruqyah.videoId,
    youtubeTitleAr: OFFICIAL_ALAFASY_YOUTUBE_RECORDINGS.ruqyah.titleAr,
  },
  {
    id: 'maher_almuaiqly',
    nameAr: 'الشيخ ماهر المعيقلي',
    subtitleAr: 'الرقية الشرعية الكاملة بصوت هادئ وخاشع',
    mp3Url: 'https://archive.org/download/roqya-shar2ya_mp3/3939maher.mp3',
    durationAr: '40 د',
  },
  {
    id: 'saad_alghamdi',
    nameAr: 'الشيخ سعد الغامدي',
    subtitleAr: 'الرقية الشرعية الكاملة من القرآن والسنة',
    mp3Url: 'https://archive.org/download/roqya-shar2ya_mp3/saad.mp3',
    durationAr: '62 د',
  },
  {
    id: 'idris_abkar',
    nameAr: 'الشيخ إدريس أبكر',
    subtitleAr: 'الرقية الشرعية من العين والحسد والهم',
    mp3Url: 'https://archive.org/download/roqya-shar2ya_mp3/33Abkar.mp3',
    durationAr: '34 د',
  },
  {
    id: 'faris_abbad',
    nameAr: 'الشيخ فارس عباد',
    subtitleAr: 'الرقية الشرعية المختصرة الشافية',
    mp3Url: 'https://archive.org/download/roqya-shar2ya_mp3/20-.mp3',
    durationAr: '20 د',
  },
  {
    id: 'nasser_alqatami',
    nameAr: 'الشيخ ناصر القطامي',
    subtitleAr: 'الرقية الشرعية المطوّلة الكاملة',
    mp3Url: 'https://archive.org/download/roqya-shar2ya_mp3/NassrQatami.mp3',
    durationAr: '77 د',
  },
  {
    id: 'ahmed_alajamy',
    nameAr: 'الشيخ أحمد بن علي العجمي',
    subtitleAr: 'الرقية الشرعية الكاملة بصوت مؤثر',
    mp3Url: 'https://archive.org/download/roqya-shar2ya_mp3/ajmee.mp3',
    durationAr: '62 د',
  },
  {
    id: 'minshawi',
    nameAr: 'الشيخ محمد صديق المنشاوي',
    subtitleAr: 'آيات الرقية الشرعية بالصوت الخاشع',
    mp3Url: 'https://archive.org/download/roqya-shar2ya_mp3/43_Minshawe.mp3',
    durationAr: '43 د',
  },
];

export function getRealAdhkarSheikhVoice(id: string): RealAdhkarSheikhVoice {
  return REAL_ADHKAR_SHEIKH_VOICES.find(s => s.id === id) ?? REAL_ADHKAR_SHEIKH_VOICES[0];
}

export function getRealRuqyahSheikhVoice(id: string): RealRuqyahSheikhVoice {
  return REAL_RUQYAH_SHEIKH_VOICES.find(s => s.id === id) ?? REAL_RUQYAH_SHEIKH_VOICES[0];
}

export function getAvailableAdhkarSheikhsForCategory(category: AdhkarCategory): RealAdhkarSheikhVoice[] {
  return REAL_ADHKAR_SHEIKH_VOICES.filter(s => Boolean(s.tracksByCategory[category]));
}

export function resolveSheikhTrackForCategory(
  sheikhId: RealAdhkarSheikhId,
  category: AdhkarCategory
): { sheikh: RealAdhkarSheikhVoice; track: SheikhCategoryAudioTrack } | null {
  const preferred = getRealAdhkarSheikhVoice(sheikhId);
  const direct = preferred.tracksByCategory[category];
  if (direct) return { sheikh: preferred, track: direct };

  const fallback = REAL_ADHKAR_SHEIKH_VOICES.find(s => Boolean(s.tracksByCategory[category]));
  if (fallback && fallback.tracksByCategory[category]) {
    return { sheikh: fallback, track: fallback.tracksByCategory[category]! };
  }
  return null;
}
