import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_TASBIH_PRESET_SECONDS,
  DEFAULT_TASBIH_ERGONOMICS_PREFS,
  MAX_AUTO_TASBIH_SECONDS,
  MIN_AUTO_TASBIH_SECONDS,
  formatAutoIntervalLabel,
  normalizeNumericInputDigits,
  parseAutoTasbihSeconds,
  readTasbihErgonomicsPrefs,
  saveTasbihErgonomicsPrefs,
  shouldAutoStopOnTarget,
  type TasbihErgonomicsPrefs
} from '../services/tasbihAutoCounter';

describe('tasbihAutoCounter service', () => {
  it('parses standard, decimal, and Arabic-Indic digit intervals within bounds', () => {
    assert.equal(normalizeNumericInputDigits('٢٫٥'), '2.5');
    assert.equal(normalizeNumericInputDigits(' ١٠ '), '10');

    const okAscii = parseAutoTasbihSeconds('3.5');
    assert.equal(okAscii.ok, true);
    if (okAscii.ok) assert.equal(okAscii.seconds, 3.5);

    const okArabic = parseAutoTasbihSeconds('٢٫٥');
    assert.equal(okArabic.ok, true);
    if (okArabic.ok) assert.equal(okArabic.seconds, 2.5);

    const okMin = parseAutoTasbihSeconds(MIN_AUTO_TASBIH_SECONDS);
    assert.equal(okMin.ok, true);

    const okMax = parseAutoTasbihSeconds(MAX_AUTO_TASBIH_SECONDS);
    assert.equal(okMax.ok, true);

    assert.equal(parseAutoTasbihSeconds('0.2').ok, false);
    assert.equal(parseAutoTasbihSeconds('999').ok, false);
    assert.equal(parseAutoTasbihSeconds('abc').ok, false);
  });

  it('exposes clean default presets and formats interval labels', () => {
    assert.ok(AUTO_TASBIH_PRESET_SECONDS.includes(1));
    assert.ok(AUTO_TASBIH_PRESET_SECONDS.includes(2));
    assert.ok(AUTO_TASBIH_PRESET_SECONDS.includes(5));
    assert.equal(formatAutoIntervalLabel(2), '2 ث');
    assert.equal(formatAutoIntervalLabel(1.5), '1.5 ث');
  });

  it('evaluates target-completion auto-stop accurately', () => {
    assert.equal(shouldAutoStopOnTarget(33, 33, true), true);
    assert.equal(shouldAutoStopOnTarget(66, 33, true), true);
    assert.equal(shouldAutoStopOnTarget(32, 33, true), false);
    assert.equal(shouldAutoStopOnTarget(33, 33, false), false);
    assert.equal(shouldAutoStopOnTarget(33, 0, true), false);
  });

  it('persists and safely restores tablet ergonomics preferences', () => {
    const bag = new Map<string, string>();
    const storage = {
      getItem: (k: string) => bag.get(k) ?? null,
      setItem: (k: string, v: string) => {
        bag.set(k, v);
      }
    };

    assert.deepEqual(readTasbihErgonomicsPrefs(storage), DEFAULT_TASBIH_ERGONOMICS_PREFS);

    const custom: TasbihErgonomicsPrefs = {
      alignment: 'right',
      tapAnywhere: true,
      autoIntervalSeconds: 3.5,
      stopAtTarget: true
    };
    saveTasbihErgonomicsPrefs(custom, storage);
    assert.deepEqual(readTasbihErgonomicsPrefs(storage), custom);
  });
});
