export type TasbihRingAlignment = 'right' | 'center' | 'left';

export interface TasbihErgonomicsPrefs {
  alignment: TasbihRingAlignment;
  tapAnywhere: boolean;
  autoIntervalSeconds: number;
  stopAtTarget: boolean;
}

export const AUTO_TASBIH_PRESET_SECONDS: readonly number[] = [1, 1.5, 2, 3, 5, 10] as const;
export const MIN_AUTO_TASBIH_SECONDS = 0.5;
export const MAX_AUTO_TASBIH_SECONDS = 120;
export const DEFAULT_AUTO_TASBIH_SECONDS = 2;

export const TASBIH_ERGONOMICS_STORAGE_KEY = 'wird.tasbih.ergonomics.v1';

export const DEFAULT_TASBIH_ERGONOMICS_PREFS: TasbihErgonomicsPrefs = {
  alignment: 'center',
  tapAnywhere: true,
  autoIntervalSeconds: DEFAULT_AUTO_TASBIH_SECONDS,
  stopAtTarget: false,
};

/**
 * Normalize Arabic-Indic digits (٠-٩) and Arabic decimal separator (٫ / ,) to ASCII
 * so Arabic mobile/tablet keyboards work smoothly when typing manual auto-counter intervals.
 */
export function normalizeNumericInputDigits(raw: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  const easternArabic = '۰۱۲۳۴۵۶۷۸۹';
  let out = raw.trim().replace(/[٫,]/g, '.');
  for (let i = 0; i < 10; i++) {
    out = out.replaceAll(arabicIndic[i], String(i)).replaceAll(easternArabic[i], String(i));
  }
  return out;
}

export function parseAutoTasbihSeconds(
  raw: string | number
): { ok: true; seconds: number } | { ok: false; errorAr: string } {
  const numeric =
    typeof raw === 'number'
      ? raw
      : Number(normalizeNumericInputDigits(String(raw ?? '')));

  if (!Number.isFinite(numeric)) {
    return {
      ok: false,
      errorAr: 'يرجى إدخال عدد ثوانٍ صحيح (مثال: 2 أو 1.5).',
    };
  }
  if (numeric < MIN_AUTO_TASBIH_SECONDS) {
    return {
      ok: false,
      errorAr: `الحد الأدنى للفاصل الزمني هو ${MIN_AUTO_TASBIH_SECONDS} ثانية.`,
    };
  }
  if (numeric > MAX_AUTO_TASBIH_SECONDS) {
    return {
      ok: false,
      errorAr: `الحد الأقصى للفاصل الزمني هو ${MAX_AUTO_TASBIH_SECONDS} ثانية.`,
    };
  }

  // Round cleanly to 1 decimal place (100ms resolution)
  const rounded = Math.round(numeric * 10) / 10;
  return { ok: true, seconds: rounded };
}

/**
 * Determines whether the auto-counter should automatically pause after reaching
 * a cycle boundary when `stopAtTarget` is enabled.
 */
export function shouldAutoStopOnTarget(
  nextCount: number,
  targetCount: number,
  stopAtTarget: boolean
): boolean {
  if (!stopAtTarget) return false;
  if (!Number.isFinite(targetCount) || targetCount <= 0) return false;
  if (!Number.isFinite(nextCount) || nextCount <= 0) return false;
  return nextCount % targetCount === 0;
}

export function formatAutoIntervalLabel(seconds: number): string {
  if (Number.isInteger(seconds)) {
    return `${seconds} ث`;
  }
  return `${seconds.toFixed(1)} ث`;
}

export function readTasbihErgonomicsPrefs(
  storage?: Pick<Storage, 'getItem'> | null
): TasbihErgonomicsPrefs {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return { ...DEFAULT_TASBIH_ERGONOMICS_PREFS };

  try {
    const raw = store.getItem(TASBIH_ERGONOMICS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TASBIH_ERGONOMICS_PREFS };
    const parsed = JSON.parse(raw) as Partial<TasbihErgonomicsPrefs>;
    const alignment: TasbihRingAlignment =
      parsed.alignment === 'right' || parsed.alignment === 'left' || parsed.alignment === 'center'
        ? parsed.alignment
        : DEFAULT_TASBIH_ERGONOMICS_PREFS.alignment;
    const intervalParsed = parseAutoTasbihSeconds(parsed.autoIntervalSeconds ?? DEFAULT_AUTO_TASBIH_SECONDS);
    return {
      alignment,
      tapAnywhere:
        typeof parsed.tapAnywhere === 'boolean'
          ? parsed.tapAnywhere
          : DEFAULT_TASBIH_ERGONOMICS_PREFS.tapAnywhere,
      autoIntervalSeconds: intervalParsed.ok
        ? intervalParsed.seconds
        : DEFAULT_AUTO_TASBIH_SECONDS,
      stopAtTarget: Boolean(parsed.stopAtTarget),
    };
  } catch {
    return { ...DEFAULT_TASBIH_ERGONOMICS_PREFS };
  }
}

export function saveTasbihErgonomicsPrefs(
  prefs: TasbihErgonomicsPrefs,
  storage?: Pick<Storage, 'setItem'> | null
): TasbihErgonomicsPrefs {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (store) {
    try {
      store.setItem(TASBIH_ERGONOMICS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }
  return prefs;
}
