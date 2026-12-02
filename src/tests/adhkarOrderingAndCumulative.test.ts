import assert from 'node:assert/strict';
import { getAdhkarItemsByCategory } from '../data/adhkarData';
import {
  CUMULATIVE_METHOD_PRESETS,
  buildCumulativeBlocks,
  confirmAyahMastery,
  createInitialCumulativeProgress,
  getNextGuidedCumulativeStep,
  getRecommendedLinkRange,
  recordRecallVerification,
} from '../services/cumulativeLinkingService';

export function runAdhkarOrderingAndCumulativeTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void) {
    try {
      fn();
      passed++;
      console.log(`  ✅ ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  ❌ ${name}: ${err?.message || err}`);
    }
  }

  test('places tamam-100 immediately after tasbih (33), tahmid (33), and takbir (33) in after_prayer', () => {
    const items = getAdhkarItemsByCategory('after_prayer');
    const ids = items.map((item) => item.id);

    assert.equal(ids[0], 'adhkar-after-prayer-istighfar-salam');
    const tasbihIdx = ids.indexOf('adhkar-after-prayer-tasbih-33');
    const tahmidIdx = ids.indexOf('adhkar-after-prayer-tahmid-33');
    const takbirIdx = ids.indexOf('adhkar-after-prayer-takbir-33');
    const tamam100Idx = ids.indexOf('adhkar-after-prayer-tamam-100');

    assert.ok(tasbihIdx >= 0, 'tasbih-33 must exist');
    assert.equal(tahmidIdx, tasbihIdx + 1, 'tahmid-33 must immediately follow tasbih-33');
    assert.equal(takbirIdx, tahmidIdx + 1, 'takbir-33 must immediately follow tahmid-33');
    assert.equal(tamam100Idx, takbirIdx + 1, 'tamam-100 must immediately follow takbir-33');
  });

  test('orders sleeping adhkar with Mu-awwidhat & Ayat al-Kursi early and aslamtu-nafsi at the very end', () => {
    const items = getAdhkarItemsByCategory('sleeping');
    const ids = items.map((item) => item.id);
    assert.equal(ids[ids.length - 1], 'adhkar-sleep-aslamtu-nafsi');
    assert.ok(ids.indexOf('adhkar-ayat-alkursi') >= 0);
    assert.ok(ids.indexOf('adhkar-sleep-bismika-amutu') >= 0);
    assert.ok(ids.indexOf('adhkar-ayat-alkursi') < ids.indexOf('adhkar-sleep-bismika-amutu'));
  });

  test('starts morning and evening adhkar with Ayat al-Kursi and the three Quls in canonical order', () => {
    const morningIds = getAdhkarItemsByCategory('morning').map((item) => item.id);
    assert.equal(morningIds[0], 'adhkar-ayat-alkursi');
    assert.equal(morningIds[1], 'adhkar-ikhlas');
    assert.equal(morningIds[2], 'adhkar-falaq');
    assert.equal(morningIds[3], 'adhkar-nas');

    const eveningIds = getAdhkarItemsByCategory('evening').map((item) => item.id);
    assert.equal(eveningIds[0], 'adhkar-ayat-alkursi');
    assert.ok(eveningIds.indexOf('adhkar-ikhlas') < eveningIds.indexOf('adhkar-falaq'));
    assert.ok(eveningIds.indexOf('adhkar-falaq') < eveningIds.indexOf('adhkar-nas'));
  });

  test('supports 4 renowned memorization methods with proper block partitioning', () => {
    assert.equal(CUMULATIVE_METHOD_PRESETS.length, 4);

    const blocks3x3 = buildCumulativeBlocks(8, 'three_by_three');
    assert.equal(blocks3x3.length, 3);
    assert.deepEqual(
      blocks3x3.map((b) => [b.startIndex, b.endIndex]),
      [
        [0, 2],
        [3, 5],
        [6, 7],
      ]
    );

    const halves = buildCumulativeBlocks(8, 'halves_page_link');
    assert.equal(halves.length, 2);
    assert.deepEqual(
      halves.map((b) => [b.startIndex, b.endIndex]),
      [
        [0, 3],
        [4, 7],
      ]
    );

    const thirds = buildCumulativeBlocks(12, 'halves_page_link');
    assert.equal(thirds.length, 3);
    assert.deepEqual(
      thirds.map((b) => [b.startIndex, b.endIndex]),
      [
        [0, 3],
        [4, 7],
        [8, 11],
      ]
    );
  });

  test('computes intra-block and merge link ranges for 3x3 method', () => {
    const insideBlock = getRecommendedLinkRange({
      method: 'three_by_three',
      currentIndex: 4,
      totalAyahs: 9,
      windowMode: 'from_start',
      windowSize: 5,
    });
    assert.equal(insideBlock.startIndex, 3);
    assert.equal(insideBlock.endIndex, 4);
    assert.equal(insideBlock.isBlockBoundary, false);

    const atBoundary = getRecommendedLinkRange({
      method: 'three_by_three',
      currentIndex: 5,
      totalAyahs: 9,
      windowMode: 'from_start',
      windowSize: 5,
    });
    assert.equal(atBoundary.startIndex, 0);
    assert.equal(atBoundary.endIndex, 5);
    assert.equal(atBoundary.isBlockBoundary, true);
  });

  test('guides the learner step-by-step and enforces Five Fortresses overview + recall-before-mastery', () => {
    const ayahs = [1, 2, 3, 4, 5];
    let state = createInitialCumulativeProgress(112, 1, 5, 'five_fortresses');

    const step0 = getNextGuidedCumulativeStep({
      state,
      currentIndex: 0,
      totalAyahs: 5,
      repeatCount: 0,
      targetRepeats: 6,
      maskLevel: 0,
      ayahNumbers: ayahs,
    });
    assert.equal(step0.kind, 'prepare_overview');

    state = { ...state, overviewCompleted: true };
    const step1 = getNextGuidedCumulativeStep({
      state,
      currentIndex: 0,
      totalAyahs: 5,
      repeatCount: 0,
      targetRepeats: 6,
      maskLevel: 0,
      ayahNumbers: ayahs,
    });
    assert.equal(step1.kind, 'repeat_ayah');

    const blocked = confirmAyahMastery(state, 0);
    assert.equal(blocked.confirmed, false);

    state = recordRecallVerification(state, 0);
    const step3 = getNextGuidedCumulativeStep({
      state,
      currentIndex: 0,
      totalAyahs: 5,
      repeatCount: 3,
      targetRepeats: 6,
      maskLevel: 4,
      ayahNumbers: ayahs,
    });
    assert.equal(step3.kind, 'link_and_master');

    const mastered = confirmAyahMastery(state, 0);
    assert.equal(mastered.confirmed, true);
  });

  return { passed, failed };
}

if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('adhkarOrderingAndCumulative.test')) {
  const res = runAdhkarOrderingAndCumulativeTests();
  if (res.failed > 0) process.exit(1);
}
