import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Hand,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  X
} from 'lucide-react';
import { FREE_TASBIH_PRESETS } from '../../data/adhkarData';
import type {
  AdhkarProgressStore,
  CustomTasbihPhrase
} from '../../services/adhkarProgressService';
import {
  AUTO_TASBIH_PRESET_SECONDS,
  formatAutoIntervalLabel,
  parseAutoTasbihSeconds,
  readTasbihErgonomicsPrefs,
  saveTasbihErgonomicsPrefs,
  shouldAutoStopOnTarget,
  type TasbihErgonomicsPrefs,
  type TasbihRingAlignment
} from '../../services/tasbihAutoCounter';
import { LargeTasbihRing } from './CircularCountdownRing';

interface TasbihStudioPanelProps {
  tasbih: AdhkarProgressStore['freeTasbih'];
  customPhrases: CustomTasbihPhrase[];
  onIncrement: () => void;
  onResetCurrent: () => void;
  onSelectPreset: (presetId: string) => void;
  onSelectTarget: (target: number) => void;
  onAddCustomPhrase: (input: {
    phrase: string;
    defaultTarget: number;
    virtue?: string;
  }) => { ok: true } | { ok: false; errorAr: string };
  onRemoveCustomPhrase: (phraseId: string) => void;
}

const TARGET_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 33, label: '33' },
  { value: 99, label: '99' },
  { value: 100, label: '100' },
  { value: 0, label: 'مفتوح' }
];

const ALIGNMENT_OPTIONS: Array<{
  value: TasbihRingAlignment;
  label: string;
  icon: typeof AlignRight;
}> = [
  { value: 'right', label: 'يمين', icon: AlignRight },
  { value: 'center', label: 'وسط', icon: AlignCenter },
  { value: 'left', label: 'يسار', icon: AlignLeft }
];

/**
 * Dedicated standalone Electronic Tasbih Studio tab — completely separated from daily Adhkar lists.
 * Supports built-in Prophetic presets, user-defined synced custom phrases, iPad/tablet thumb-reach ergonomics,
 * full-area tapping, and a configurable interval auto-counter.
 */
export const TasbihStudioPanel: React.FC<TasbihStudioPanelProps> = ({
  tasbih,
  customPhrases,
  onIncrement,
  onResetCurrent,
  onSelectPreset,
  onSelectTarget,
  onAddCustomPhrase,
  onRemoveCustomPhrase
}) => {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [phraseDraft, setPhraseDraft] = useState('');
  const [virtueDraft, setVirtueDraft] = useState('');
  const [targetDraft, setTargetDraft] = useState<number>(33);
  const [formError, setFormError] = useState<string | null>(null);

  // Tablet ergonomics & Auto-counter preferences
  const [prefs, setPrefs] = useState<TasbihErgonomicsPrefs>(() => readTasbihErgonomicsPrefs());
  const [manualSecondsInput, setManualSecondsInput] = useState<string>(() =>
    String(readTasbihErgonomicsPrefs().autoIntervalSeconds)
  );
  const [intervalError, setIntervalError] = useState<string | null>(null);
  const [isAutoRunning, setIsAutoRunning] = useState(false);
  const [autoProgressRatio, setAutoProgressRatio] = useState(0);
  const [autoSecondsRemaining, setAutoSecondsRemaining] = useState(prefs.autoIntervalSeconds);
  const [autoNotice, setAutoNotice] = useState<string | null>(null);

  const onIncrementRef = useRef(onIncrement);
  const currentCountRef = useRef(tasbih.currentCount);
  const targetCountRef = useRef(tasbih.targetCount);
  const stopAtTargetRef = useRef(prefs.stopAtTarget);
  const lastTickAtRef = useRef<number>(Date.now());

  onIncrementRef.current = onIncrement;
  currentCountRef.current = tasbih.currentCount;
  targetCountRef.current = tasbih.targetCount;
  stopAtTargetRef.current = prefs.stopAtTarget;

  const updatePrefs = (patch: Partial<TasbihErgonomicsPrefs>) => {
    setPrefs(prev => {
      const next = { ...prev, ...patch };
      saveTasbihErgonomicsPrefs(next);
      return next;
    });
  };

  // Pause auto-counter cleanly if user switches to a different Dhikr preset
  useEffect(() => {
    setIsAutoRunning(false);
    setAutoProgressRatio(0);
    setAutoNotice(null);
  }, [tasbih.presetId]);

  // Interval engine for the automatic Tasbih counter
  useEffect(() => {
    if (!isAutoRunning) {
      setAutoProgressRatio(0);
      setAutoSecondsRemaining(prefs.autoIntervalSeconds);
      return;
    }

    const intervalMs = Math.max(500, Math.round(prefs.autoIntervalSeconds * 1000));
    lastTickAtRef.current = Date.now();
    setAutoSecondsRemaining(prefs.autoIntervalSeconds);
    setAutoProgressRatio(0);

    const timerId = window.setInterval(() => {
      const now = Date.now();
      const elapsed = now - lastTickAtRef.current;

      if (elapsed >= intervalMs) {
        const nextCount = currentCountRef.current + 1;
        // Prevent burst jumps if the browser tab was backgrounded
        lastTickAtRef.current = elapsed > intervalMs * 2 ? now : lastTickAtRef.current + intervalMs;
        onIncrementRef.current();

        if (shouldAutoStopOnTarget(nextCount, targetCountRef.current, stopAtTargetRef.current)) {
          setIsAutoRunning(false);
          setAutoProgressRatio(0);
          setAutoSecondsRemaining(prefs.autoIntervalSeconds);
          setAutoNotice(`اكتمل هدف الدورة (${targetCountRef.current}) وتوقّف العداد التلقائي.`);
          return;
        }

        setAutoProgressRatio(0);
        setAutoSecondsRemaining(prefs.autoIntervalSeconds);
        return;
      }

      setAutoProgressRatio(Math.min(1, elapsed / intervalMs));
      setAutoSecondsRemaining(Math.max(0, (intervalMs - elapsed) / 1000));
    }, 100);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isAutoRunning, prefs.autoIntervalSeconds]);

  const handleSelectAutoPreset = (seconds: number) => {
    setIntervalError(null);
    setAutoNotice(null);
    setManualSecondsInput(String(seconds));
    updatePrefs({ autoIntervalSeconds: seconds });
  };

  const handleManualSecondsChange = (raw: string) => {
    setManualSecondsInput(raw);
    setAutoNotice(null);
    if (!raw.trim()) {
      setIntervalError(null);
      return;
    }
    const parsed = parseAutoTasbihSeconds(raw);
    if (parsed.ok) {
      setIntervalError(null);
      updatePrefs({ autoIntervalSeconds: parsed.seconds });
    } else {
      setIntervalError(parsed.errorAr);
    }
  };

  const handleManualSecondsBlur = () => {
    const parsed = parseAutoTasbihSeconds(manualSecondsInput);
    if (parsed.ok) {
      setIntervalError(null);
      setManualSecondsInput(String(parsed.seconds));
      updatePrefs({ autoIntervalSeconds: parsed.seconds });
    } else {
      setIntervalError(parsed.errorAr);
    }
  };

  const handleToggleAutoCounter = () => {
    setAutoNotice(null);
    if (isAutoRunning) {
      setIsAutoRunning(false);
      return;
    }
    const parsed = parseAutoTasbihSeconds(manualSecondsInput);
    if (!parsed.ok) {
      setIntervalError(parsed.errorAr);
      return;
    }
    setIntervalError(null);
    if (parsed.seconds !== prefs.autoIntervalSeconds) {
      updatePrefs({ autoIntervalSeconds: parsed.seconds });
    }
    setIsAutoRunning(true);
  };

  const handleStageSurfaceTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!prefs.tapAnywhere) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, label, select, textarea, a')) {
      return;
    }
    onIncrement();
  };

  const activeCustom = customPhrases.find(p => p.id === tasbih.presetId);
  const activeBuiltIn = FREE_TASBIH_PRESETS.find(p => p.id === tasbih.presetId);
  const activePreset = activeCustom
    ? {
        id: activeCustom.id,
        phrase: activeCustom.phrase,
        virtue: activeCustom.virtue || 'ذكر مخصص أضفته إلى مسبحتك',
        defaultTarget: activeCustom.defaultTarget
      }
    : activeBuiltIn || FREE_TASBIH_PRESETS[0];

  const completedCycles =
    tasbih.targetCount > 0 ? Math.floor(tasbih.currentCount / tasbih.targetCount) : 0;

  const handleSubmitCustomPhrase = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const result = onAddCustomPhrase({
      phrase: phraseDraft,
      defaultTarget: targetDraft,
      virtue: virtueDraft || undefined
    });
    if (result.ok === false) {
      setFormError(result.errorAr);
      return;
    }
    setPhraseDraft('');
    setVirtueDraft('');
    setTargetDraft(33);
    setIsAddOpen(false);
  };

  const stageLayoutClass =
    prefs.alignment === 'right'
      ? 'flex flex-col md:flex-row-reverse md:items-center md:justify-between gap-6 items-start text-right'
      : prefs.alignment === 'left'
      ? 'flex flex-col md:flex-row md:items-center md:justify-between gap-6 items-end text-right'
      : 'flex flex-col items-center text-center gap-6';

  return (
    <section
      aria-labelledby="tasbih-studio-heading"
      className="space-y-6"
    >
      {/* Top Studio Header & Interactive Tasbih Stage */}
      <div className="wird-card p-5 md:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--wird-border)]">
          <div className="space-y-0.5">
            <h3
              id="tasbih-studio-heading"
              className="text-xl font-bold font-quran text-[var(--wird-text)]"
            >
              المسبحة الإلكترونية المستقلة
            </h3>
            <p className="text-xs sm:text-sm text-[var(--wird-muted)]">
              تُحفظ عدّاداتك وأذكارك المخصصة وتُزامن تلقائياً عبر أجهزتك.
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs sm:text-sm text-[var(--wird-muted)] tabular-nums">
            <div>
              <span>الإجمالي: </span>
              <strong className="font-mono font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                {tasbih.totalLifetimeCount.toLocaleString('en-US')}
              </strong>
            </div>
            {tasbih.targetCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <div>
                  <span>الدورات: </span>
                  <strong className="font-mono font-bold text-[var(--wird-text)]">
                    {completedCycles}
                  </strong>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Ergonomics Bar for Tablets / Large Touch Screens (iPad thumb reach + full-area tap) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="group"
            aria-label="موضع دائرة التسبيح لسهولة الوصول باليد"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)]"
          >
            <span className="px-2 text-xs font-semibold text-[var(--wird-muted)] whitespace-nowrap">
              موضع الدائرة:
            </span>
            {ALIGNMENT_OPTIONS.map(opt => {
              const Icon = opt.icon;
              const isSelected = prefs.alignment === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updatePrefs({ alignment: opt.value })}
                  className={`min-h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] shadow-xs'
                      : 'text-[var(--wird-text)] hover:bg-[var(--wird-surface)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-pressed={prefs.tapAnywhere}
            onClick={() => updatePrefs({ tapAnywhere: !prefs.tapAnywhere })}
            className={`min-h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
              prefs.tapAnywhere
                ? 'bg-[var(--wird-accent-soft)] border-[var(--wird-border-gold)] text-[var(--wird-text)]'
                : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
            }`}
          >
            <Hand className="w-4 h-4 text-[var(--wird-accent)]" />
            <span>اللمس في كامل المساحة: {prefs.tapAnywhere ? 'مفعّل' : 'متوقف'}</span>
          </button>
        </div>

        {/* Tactile Tasbih Surface (Full-area tap supported for effortless iPad/tablet thumb reach) */}
        <div
          data-testid="tasbih-tap-surface"
          data-alignment={prefs.alignment}
          onClick={handleStageSurfaceTap}
          className={`rounded-2xl border p-5 sm:p-7 transition-colors ${
            prefs.tapAnywhere
              ? 'cursor-pointer bg-[var(--wird-surface-muted)]/60 border-[var(--wird-border-gold)]/60 hover:border-[var(--wird-border-gold)] active:bg-[var(--wird-accent-soft)]/35'
              : 'bg-[var(--wird-surface-muted)]/35 border-[var(--wird-border)]'
          }`}
        >
          <div className={stageLayoutClass}>
            <div className={`space-y-2 ${prefs.alignment === 'center' ? 'max-w-2xl' : 'flex-1 min-w-0'}`}>
              <p className="font-quran text-2xl sm:text-3xl font-bold leading-relaxed text-[var(--wird-text)]">
                {activePreset.phrase}
              </p>
              <p className="text-xs sm:text-sm text-[var(--wird-muted)]">
                {activePreset.virtue}
              </p>
              {prefs.tapAnywhere && (
                <p className="text-[11px] font-medium text-[var(--wird-muted)] pt-1">
                  يمكنك اللمس في أي مكان داخل هذه المساحة للتسبيح بسهولة على الشاشات الكبيرة.
                </p>
              )}
            </div>

            <div className="shrink-0">
              <LargeTasbihRing
                currentCount={tasbih.currentCount}
                targetCount={tasbih.targetCount}
                onTap={onIncrement}
                autoActive={isAutoRunning}
                autoProgressRatio={autoProgressRatio}
                autoSecondsRemaining={autoSecondsRemaining}
              />
            </div>
          </div>
        </div>

        {/* Cycle Target Selector & Reset */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="تحديد هدف دورة التسبيح"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)]"
          >
            <span className="px-2.5 text-xs font-semibold text-[var(--wird-muted)] whitespace-nowrap">
              هدف الدورة:
            </span>
            {TARGET_OPTIONS.map(opt => {
              const isSelected = tasbih.targetCount === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectTarget(opt.value)}
                  className={`min-h-10 px-3.5 rounded-lg text-xs font-bold tabular-nums whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] shadow-xs'
                      : 'text-[var(--wird-text)] hover:bg-[var(--wird-surface)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setIsAutoRunning(false);
              setAutoNotice(null);
              onResetCurrent();
            }}
            disabled={tasbih.currentCount === 0}
            className="min-h-11 px-4 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-xs font-bold text-[var(--wird-text)] hover:border-[var(--wird-border-gold)] disabled:opacity-45 flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>تصفير الدورة</span>
          </button>
        </div>

        {/* Automatic Interval Counter Controls */}
        <div
          aria-label="العداد التلقائي للمسبحة"
          className="rounded-2xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
              <div>
                <h4 className="text-sm font-bold text-[var(--wird-text)]">
                  العداد التلقائي بالزمن
                </h4>
                <p className="text-xs text-[var(--wird-muted)]">
                  يحتسب تسبيحة واحدة تلقائياً كل {formatAutoIntervalLabel(prefs.autoIntervalSeconds)}.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleAutoCounter}
              aria-pressed={isAutoRunning}
              className={`min-h-11 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                isAutoRunning
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] hover:opacity-95'
              }`}
            >
              {isAutoRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isAutoRunning ? 'إيقاف العداد التلقائي' : 'تشغيل العداد التلقائي'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="قيم افتراضية لفاصل العداد التلقائي">
              {AUTO_TASBIH_PRESET_SECONDS.map(sec => {
                const isSelected = Math.abs(prefs.autoIntervalSeconds - sec) < 0.05;
                return (
                  <button
                    key={sec}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectAutoPreset(sec)}
                    className={`min-h-9 px-3 rounded-lg text-xs font-bold tabular-nums border transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-primary)]'
                        : 'bg-[var(--wird-surface)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-border-gold)]'
                    }`}
                  >
                    {formatAutoIntervalLabel(sec)}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] rounded-xl px-2.5 py-1">
              <label
                htmlFor="wird-auto-tasbih-seconds"
                className="text-xs font-semibold text-[var(--wird-muted)] whitespace-nowrap"
              >
                يدوي (ثانية):
              </label>
              <input
                id="wird-auto-tasbih-seconds"
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={manualSecondsInput}
                onChange={e => handleManualSecondsChange(e.target.value)}
                onBlur={handleManualSecondsBlur}
                aria-invalid={Boolean(intervalError)}
                className="w-16 min-h-8 text-center font-mono text-sm font-bold text-[var(--wird-text)] bg-transparent focus:outline-none"
              />
            </div>

            {tasbih.targetCount > 0 && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--wird-text)] cursor-pointer select-none px-1">
                <input
                  type="checkbox"
                  checked={prefs.stopAtTarget}
                  onChange={e => updatePrefs({ stopAtTarget: e.target.checked })}
                  className="w-4 h-4 rounded accent-[var(--wird-primary)]"
                />
                <span>إيقاف تلقائي عند اكتمال الهدف ({tasbih.targetCount})</span>
              </label>
            )}
          </div>

          {intervalError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              {intervalError}
            </p>
          )}
          {autoNotice && !intervalError && (
            <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {autoNotice}
            </p>
          )}
        </div>
      </div>

      {/* Custom User Tasbih Phrases Section + Inline Add Form */}
      <div className="wird-card p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h4 className="text-sm font-bold text-[var(--wird-text)]">
              أذكارك المخصصة في المسبحة
            </h4>
            <p className="text-xs text-[var(--wird-muted)]">
              أضف أي صيغة ذكر ترغب في المداومة عليها، وستُحفظ وتُزامن تلقائياً مع حسابك.
            </p>
          </div>

          <button
            type="button"
            aria-expanded={isAddOpen}
            onClick={() => {
              setFormError(null);
              setIsAddOpen(prev => !prev);
            }}
            className="min-h-11 px-4 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] hover:opacity-95 text-xs font-bold inline-flex items-center gap-1.5 transition-opacity whitespace-nowrap"
          >
            {isAddOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{isAddOpen ? 'إغلاق النموذج' : 'إضافة ذكر للمسبحة'}</span>
          </button>
        </div>

        {isAddOpen && (
          <form
            onSubmit={handleSubmitCustomPhrase}
            className="p-4 rounded-2xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] space-y-4"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="wird-custom-tasbih-phrase"
                className="block text-xs font-bold text-[var(--wird-text)]"
              >
                صيغة الذكر
              </label>
              <input
                id="wird-custom-tasbih-phrase"
                type="text"
                required
                maxLength={240}
                value={phraseDraft}
                onChange={e => setPhraseDraft(e.target.value)}
                placeholder="مثال: اللهم إنك عفو تحب العفو فاعف عني"
                className="w-full min-h-11 px-3.5 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] text-sm text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="wird-custom-tasbih-target"
                  className="block text-xs font-bold text-[var(--wird-text)]"
                >
                  العدد المستهدف للدورة (0 = مفتوح)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="wird-custom-tasbih-target"
                    type="number"
                    min={0}
                    max={10000}
                    value={targetDraft}
                    onChange={e => {
                      const num = Number(e.target.value);
                      setTargetDraft(Number.isFinite(num) && num >= 0 ? Math.min(10000, Math.floor(num)) : 0);
                    }}
                    className="w-28 min-h-11 px-3 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] text-sm font-mono tabular-nums text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
                  />
                  <div className="flex flex-wrap items-center gap-1">
                    {TARGET_OPTIONS.map(opt => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setTargetDraft(opt.value)}
                        className={`min-h-9 px-2.5 rounded-lg text-xs font-bold tabular-nums border transition-colors ${
                          targetDraft === opt.value
                            ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-primary)]'
                            : 'bg-[var(--wird-surface)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-border-gold)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="wird-custom-tasbih-virtue"
                  className="block text-xs font-bold text-[var(--wird-text)]"
                >
                  فضل أو ملاحظة مختصرة (اختياري)
                </label>
                <input
                  id="wird-custom-tasbih-virtue"
                  type="text"
                  maxLength={180}
                  value={virtueDraft}
                  onChange={e => setVirtueDraft(e.target.value)}
                  placeholder="مثال: ورد يومي بعد الفجر"
                  className="w-full min-h-11 px-3.5 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] text-xs text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
                />
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsAddOpen(false);
                  setFormError(null);
                }}
                className="min-h-10 px-4 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] text-xs font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)] transition-colors"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="min-h-10 px-5 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity"
              >
                <Plus className="w-4 h-4" />
                <span>حفظ وإضافة للمسبحة</span>
              </button>
            </div>
          </form>
        )}

        {customPhrases.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {customPhrases.map(item => {
              const isSelected = item.id === activePreset.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border transition-all flex items-stretch overflow-hidden ${
                    isSelected
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-border-gold)] shadow-xs'
                      : 'bg-[var(--wird-surface)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-border-gold)]'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectPreset(item.id)}
                    className="flex-1 text-right p-4 flex flex-col justify-between gap-2 min-h-[84px] min-w-0"
                  >
                    <span className="font-quran text-base font-bold leading-relaxed break-words">
                      {item.phrase}
                    </span>
                    <span
                      className={`text-xs ${
                        isSelected ? 'text-white/80' : 'text-[var(--wird-muted)]'
                      }`}
                    >
                      {item.virtue ? `${item.virtue} · ` : 'ذكر مخصص · '}
                      الهدف: {item.defaultTarget === 0 ? 'مفتوح' : item.defaultTarget}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`حذف الذكر المخصص ${item.phrase}`}
                    title="حذف هذا الذكر المخصص"
                    onClick={() => onRemoveCustomPhrase(item.id)}
                    className={`px-3.5 min-w-11 flex items-center justify-center border-r transition-colors ${
                      isSelected
                        ? 'border-white/15 text-white/80 hover:text-white hover:bg-white/10'
                        : 'border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-[var(--wird-surface-muted)]'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          !isAddOpen && (
            <p className="text-xs text-[var(--wird-muted)] bg-[var(--wird-surface-muted)] rounded-xl px-4 py-3 border border-[var(--wird-border)]">
              لم تضف أذكاراً مخصصة بعد. اضغط على «إضافة ذكر للمسبحة» لإدراج صيغك الخاصة ومزامنتها بين أجهزتك.
            </p>
          )
        )}
      </div>

      {/* Formula Presets Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-[var(--wird-text)]">
            الصيغ المأثورة
          </h4>
          <span className="text-xs text-[var(--wird-muted)] tabular-nums">
            {FREE_TASBIH_PRESETS.length} صيغ مأثورة
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {FREE_TASBIH_PRESETS.map(preset => {
            const isSelected = preset.id === activePreset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectPreset(preset.id)}
                className={`text-right p-4 rounded-2xl border transition-all flex flex-col justify-between gap-2 min-h-[84px] ${
                  isSelected
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-border-gold)] shadow-xs'
                    : 'bg-[var(--wird-surface)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-border-gold)]'
                }`}
              >
                <span className="font-quran text-base font-bold leading-relaxed">
                  {preset.phrase}
                </span>
                <span
                  className={`text-xs ${
                    isSelected ? 'text-white/80' : 'text-[var(--wird-muted)]'
                  }`}
                >
                  {preset.virtue} · الهدف المقترح: {preset.defaultTarget}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
