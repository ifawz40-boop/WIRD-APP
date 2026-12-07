import { ALL_SURAHS, JUZ_NAMES, TOTAL_QURAN_PAGES } from '../data/quranMeta.ts';
import type { NavTabId } from '../components/layout/Sidebar.tsx';

export type QuickJumpItemKind = 'tab' | 'surah' | 'page' | 'juz';

export interface QuickJumpItem {
  id: string;
  kind: QuickJumpItemKind;
  titleAr: string;
  subtitleAr: string;
  keywords: string;
  tab?: NavTabId;
  surahNumber?: number;
  versesCount?: number;
  pageNumber?: number;
  juzNumber?: number;
}

export interface QuickJumpSearchGroup {
  kind: QuickJumpItemKind;
  labelAr: string;
  items: QuickJumpItem[];
}

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const ARABIC_INDIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function normalizeArabicSearch(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => ARABIC_INDIC_DIGITS[d] || d)
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ');
}

export const QUICK_JUMP_TABS: readonly QuickJumpItem[] = [
  { id: 'tab-dashboard', kind: 'tab', tab: 'dashboard', titleAr: 'الرئيسية وورد اليوم', subtitleAr: 'ملخص الورد اليومي، المراجعة، ومواقيت الصلاة', keywords: 'الرئيسية اليوم وردي البداية dashboard home' },
  { id: 'tab-library', kind: 'tab', tab: 'library', titleAr: 'القرآن والمصحف المطبوع', subtitleAr: '604 صفحة مع التفسير، الاستماع، وختمات القراءة', keywords: 'القران المصحف السور المكتبة التفسير الختمة library mushaf quran' },
  { id: 'tab-session', kind: 'tab', tab: 'session', titleAr: 'جلسة الحفظ والتسميع', subtitleAr: 'الحفظ التفاعلي، التسميع الصوتي، والتكرار', keywords: 'جلسة الحفظ التسميع الصوتي التكرار session memorize' },
  { id: 'tab-plans', kind: 'tab', tab: 'plans', titleAr: 'خطط الحفظ الذكية', subtitleAr: 'إنشاء خطة مخصصة أو اختيار نموذج منهجي', keywords: 'خطط الحفظ الجدول اليومي الخطة plans schedule' },
  { id: 'tab-revision', kind: 'tab', tab: 'revision', titleAr: 'مركز المراجعة والتثبيت', subtitleAr: 'المراجعة الصغرى والكبرى والآيات المتعثرة', keywords: 'المراجعة التثبيت التكرار المتباعد المتعثرة revision review' },
  { id: 'tab-tests', kind: 'tab', tab: 'tests', titleAr: 'اختبارات الحفظ والمتشابهات', subtitleAr: 'أكمل الآية، الكلمات المفقودة، والمتشابهات اللفظية', keywords: 'اختبارات امتحان المتشابهات تقييم tests quiz' },
  { id: 'tab-progress', kind: 'tab', tab: 'progress', titleAr: 'التقدم والإنجاز', subtitleAr: 'خريطة حفظ المصحف، الإحصائيات، والتقارير', keywords: 'التقدم الانجاز الاحصائيات التقارير progress analytics' },
  { id: 'tab-adhkar', kind: 'tab', tab: 'adhkar', titleAr: 'الأذكار والأدعية والمسبحة', subtitleAr: 'أذكار الصباح والمساء وبعد الصلاة بصوت مشايخ', keywords: 'الاذكار الصباح المساء الادعية المسبحة التسبيح adhkar' },
  { id: 'tab-ruqyah', kind: 'tab', tab: 'ruqyah', titleAr: 'الرقية الشرعية', subtitleAr: 'آيات وأدعية الرقية الموثقة وجلسات صوتية', keywords: 'الرقية الشرعية التحصين العين الحسد ruqyah' },
  { id: 'tab-seerah', kind: 'tab', tab: 'seerah', titleAr: 'السيرة النبوية الشريفة', subtitleAr: 'كتاب السيرة المتصل في 40 فصلاً ودليل الشخصيات', keywords: 'السيرة النبوية التاريخ الغزوات الصحابة seerah' },
  { id: 'tab-series', kind: 'tab', tab: 'series', titleAr: 'السلاسل المرئية والدروس', subtitleAr: 'سلسلة بناء النفس المطمئنة وسلاسل التزكية', keywords: 'السلاسل المرئية الدروس الفيديو علاء حامد series video' },
  { id: 'tab-advisor', kind: 'tab', tab: 'advisor', titleAr: 'المساعد الذكي (Gemini)', subtitleAr: 'تخطيط ذكي وتحليل شخصي لرحلة حفظك', keywords: 'المساعد الذكي جيمناي التخطيط advisor gemini ai' },
  { id: 'tab-settings', kind: 'tab', tab: 'settings', titleAr: 'الإعدادات والمظهر والحساب', subtitleAr: 'القارئ، المظهر، المزامنة، والنسخ الاحتياطي', keywords: 'الاعدادات المظهر القارئ المزامنة الحساب settings' },
];

const JUZ_START_PAGES: readonly number[] = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
  201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

function buildSurahItems(): QuickJumpItem[] {
  return ALL_SURAHS.map((s) => ({
    id: `surah-${s.number}`,
    kind: 'surah',
    surahNumber: s.number,
    versesCount: s.versesCount,
    pageNumber: s.pageStart,
    juzNumber: s.juzStart,
    titleAr: `سورة ${s.name}`,
    subtitleAr: `رقم ${s.number} · ${s.versesCount} آية · ${s.revelationType} · صفحة ${s.pageStart}`,
    keywords: `سوره ${s.name} ${s.englishName} ${s.number} جزء ${s.juzStart} ${s.revelationType}`,
  }));
}

function buildJuzItems(): QuickJumpItem[] {
  return JUZ_NAMES.map((label, idx) => {
    const juzNumber = idx + 1;
    const pageNumber = JUZ_START_PAGES[idx] || 1;
    return {
      id: `juz-${juzNumber}`,
      kind: 'juz',
      juzNumber,
      pageNumber,
      titleAr: label,
      subtitleAr: `الجزء ${juzNumber} · يبدأ من صفحة ${pageNumber}`,
      keywords: `${label} جزء ${juzNumber} juz ${juzNumber}`,
    };
  });
}

const ALL_SURAH_ITEMS: readonly QuickJumpItem[] = buildSurahItems();
const ALL_JUZ_ITEMS: readonly QuickJumpItem[] = buildJuzItems();

const FEATURED_SURAH_NUMBERS = [1, 2, 18, 36, 55, 56, 67, 78];

export function searchQuickJumpTargets(rawQuery: string, maxPerGroup = 6): QuickJumpSearchGroup[] {
  const norm = normalizeArabicSearch(rawQuery);

  if (!norm) {
    const featuredSurahs = FEATURED_SURAH_NUMBERS
      .map((num) => ALL_SURAH_ITEMS[num - 1])
      .filter(Boolean);
    return [
      { kind: 'tab', labelAr: 'أقسام التطبيق السريعة', items: QUICK_JUMP_TABS.slice(0, 6) },
      { kind: 'surah', labelAr: 'سور يكثر قراءتها وحفظها', items: featuredSurahs },
    ];
  }

  const groups: QuickJumpSearchGroup[] = [];

  // 1. Direct Mushaf Page jump when numeric (1..604) or "صفحة N"
  const pageMatch = norm.match(/^(?:صفحه|صفحة|ص|page|p)?\s*(\d{1,3})$/);
  if (pageMatch) {
    const num = Number.parseInt(pageMatch[1], 10);
    if (Number.isFinite(num) && num >= 1 && num <= TOTAL_QURAN_PAGES) {
      const matchingSurah =
        ALL_SURAHS.find((s) => s.pageStart === num) ||
        ALL_SURAHS.find((s) => num >= s.pageStart && num <= s.pageEnd);
      groups.push({
        kind: 'page',
        labelAr: 'الانتقال المباشر في المصحف',
        items: [
          {
            id: `page-${num}`,
            kind: 'page',
            pageNumber: num,
            surahNumber: matchingSurah?.number,
            titleAr: `صفحة المصحف رقم ${num}`,
            subtitleAr: matchingSurah
              ? `سورة ${matchingSurah.name} · الجزء ${matchingSurah.juzStart}`
              : `فتح الصفحة ${num} من ${TOTAL_QURAN_PAGES}`,
            keywords: `${num}`,
          },
        ],
      });
    }
  }

  // 2. Matching App Tabs
  const matchedTabs = QUICK_JUMP_TABS.filter((item) => {
    const hay = normalizeArabicSearch(`${item.titleAr} ${item.subtitleAr} ${item.keywords}`);
    return hay.includes(norm);
  }).slice(0, maxPerGroup);

  if (matchedTabs.length > 0) {
    groups.push({ kind: 'tab', labelAr: 'أقسام التطبيق', items: matchedTabs });
  }

  // 3. Matching Surahs (exact name or number prioritized first)
  const numericQuery = /^\d{1,3}$/.test(norm) ? Number.parseInt(norm, 10) : null;
  const matchedSurahs = ALL_SURAH_ITEMS
    .map((item) => {
      const normName = normalizeArabicSearch(item.titleAr.replace(/^سورة\s+/, ''));
      const normHay = normalizeArabicSearch(`${item.titleAr} ${item.keywords}`);
      let score = 0;
      if (numericQuery !== null && item.surahNumber === numericQuery) score = 100;
      else if (normName === norm) score = 95;
      else if (normName.startsWith(norm)) score = 85;
      else if (normName.includes(norm)) score = 70;
      else if (normHay.includes(norm)) score = 50;
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (a.item.surahNumber || 0) - (b.item.surahNumber || 0))
    .slice(0, maxPerGroup)
    .map((entry) => entry.item);

  if (matchedSurahs.length > 0) {
    groups.push({ kind: 'surah', labelAr: 'سور القرآن الكريم', items: matchedSurahs });
  }

  // 4. Matching Juzs
  const matchedJuz = ALL_JUZ_ITEMS.filter((item) => {
    const hay = normalizeArabicSearch(`${item.titleAr} ${item.keywords}`);
    if (numericQuery !== null && item.juzNumber === numericQuery) return true;
    return hay.includes(norm);
  }).slice(0, 4);

  if (matchedJuz.length > 0) {
    groups.push({ kind: 'juz', labelAr: 'أجزاء المصحف', items: matchedJuz });
  }

  return groups;
}
