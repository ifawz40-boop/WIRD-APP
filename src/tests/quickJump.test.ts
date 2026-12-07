import {
  QUICK_JUMP_TABS,
  normalizeArabicSearch,
  searchQuickJumpTargets,
} from '../services/quickJumpService';
import type { SuiteResult } from './runAllTests';

export function runQuickJumpTests(): SuiteResult {
  let passed = 0;
  let failed = 0;

  const test = (name: string, fn: () => void) => {
    try {
      fn();
      console.log(`  ✅ ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ❌ ${name}:`, err?.message || err);
      failed++;
    }
  };

  const assert = (cond: unknown, msg: string) => {
    if (!cond) throw new Error(msg);
  };

  test('normalizeArabicSearch strips diacritics, normalizes alef/ta-marbuta/alef-maksura and Arabic-Indic digits', () => {
    assert(normalizeArabicSearch('سُورَةُ الْإِخْلَاصِ') === 'سوره الاخلاص', 'Expected normalized surah name');
    assert(normalizeArabicSearch('صَفْحَة ٢٩٣') === 'صفحه 293', 'Expected Arabic-Indic digits normalized');
    assert(normalizeArabicSearch('  آل عِمرَان  ') === 'ال عمران', 'Expected trimmed normalized alef');
  });

  test('empty query returns featured tabs and featured Surahs', () => {
    const groups = searchQuickJumpTargets('');
    assert(groups.length === 2, `Expected 2 default groups, got ${groups.length}`);
    assert(groups[0].kind === 'tab' && groups[0].items.length === 6, 'Expected 6 featured tabs');
    assert(groups[1].kind === 'surah' && groups[1].items.length === 8, 'Expected 8 featured Surahs');
  });

  test('covers all 13 primary navigation views in QUICK_JUMP_TABS', () => {
    assert(QUICK_JUMP_TABS.length === 13, `Expected 13 nav tabs, got ${QUICK_JUMP_TABS.length}`);
    const ids = new Set(QUICK_JUMP_TABS.map((t) => t.tab));
    for (const expected of [
      'dashboard',
      'library',
      'session',
      'plans',
      'revision',
      'tests',
      'progress',
      'adhkar',
      'ruqyah',
      'seerah',
      'series',
      'advisor',
      'settings',
    ] as const) {
      assert(ids.has(expected), `Missing tab '${expected}' in QUICK_JUMP_TABS`);
    }
  });

  test('direct Mushaf page search matches Arabic prefix, bare numbers, and Arabic-Indic numerals within 1..604', () => {
    const g1 = searchQuickJumpTargets('صفحة 293');
    const pageGroup1 = g1.find((g) => g.kind === 'page');
    assert(pageGroup1 && pageGroup1.items[0].pageNumber === 293, 'Expected page 293 result');
    assert(pageGroup1?.items[0]?.surahNumber === 18, `Expected Surah Al-Kahf (18) for page 293, got ${pageGroup1?.items[0]?.surahNumber}`);

    const g2 = searchQuickJumpTargets('ص ٦٠٤');
    const pageGroup2 = g2.find((g) => g.kind === 'page');
    assert(pageGroup2 && pageGroup2.items[0].pageNumber === 604, 'Expected page 604 for Arabic-Indic query');

    const gInvalid = searchQuickJumpTargets('صفحة 605');
    assert(!gInvalid.some((g) => g.kind === 'page'), 'Must not return page > 604');
  });

  test('Surah search prioritizes exact name and exact Surah number matches', () => {
    const byName = searchQuickJumpTargets('الملك');
    const surahGroup = byName.find((g) => g.kind === 'surah');
    assert(surahGroup && surahGroup.items[0].surahNumber === 67, 'Expected Surah Al-Mulk (67) first');

    const byNum = searchQuickJumpTargets('36');
    const surahByNum = byNum.find((g) => g.kind === 'surah');
    assert(surahByNum && surahByNum.items[0].surahNumber === 36, 'Expected Surah Yasin (36) first for query "36"');
  });

  test('Juz search matches Arabic Juz names and Juz numbers', () => {
    const g = searchQuickJumpTargets('عم');
    const juzGroup = g.find((g) => g.kind === 'juz');
    assert(juzGroup && juzGroup.items.some((j) => j.juzNumber === 30), 'Expected Juz 30 (عم) match');

    const gByNum = searchQuickJumpTargets('30');
    const juzByNum = gByNum.find((g) => g.kind === 'juz');
    assert(juzByNum && juzByNum.items.some((j) => j.juzNumber === 30 && j.pageNumber === 582), 'Expected Juz 30 starting at page 582');
  });

  test('Tab search matches Arabic and English keywords', () => {
    const ruqyahRes = searchQuickJumpTargets('الرقية');
    assert(
      ruqyahRes.some((g) => g.kind === 'tab' && g.items.some((i) => i.tab === 'ruqyah')),
      'Expected Ruqyah tab match'
    );

    const engRes = searchQuickJumpTargets('seerah');
    assert(
      engRes.some((g) => g.kind === 'tab' && g.items.some((i) => i.tab === 'seerah')),
      'Expected Seerah tab match for English keyword'
    );
  });

  return { passed, failed };
}
