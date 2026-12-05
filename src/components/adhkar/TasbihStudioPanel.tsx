import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Hand,
  Loader2,
  Pause,
  PenLine,
  Play,
  Plus,
  RotateCcw,
  Search,
  Star,
  Timer,
  Trash2,
  X
} from 'lucide-react';
import { FREE_TASBIH_PRESETS, type AdhkarItem } from '../../data/adhkarData';
import { ALL_SURAHS } from '../../data/quranMeta';
import { loadSurahVerses } from '../../data/quranDataLoader';
import type { Ayah } from '../../types/quran';
import {
  MAX_CUSTOM_TASBIH_PHRASE_LENGTH,
  MAX_CUSTOM_TASBIH_VIRTUE_LENGTH,
  type AdhkarProgressStore,
  type CustomTasbihPhrase,
  type CustomTasbihSourceKind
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
  favoriteItems?: AdhkarItem[];
  verifiedQuranAyahsById?: Record<string, Ayah[]>;
  onIncrement: () => void;
  onResetCurrent: () => void;
  onSelectPreset: (presetId: string) => void;
  onSelectTarget: (target: number) => void;
  onAddCustomPhrase: (input: {
    phrase: string;
    defaultTarget: number;
    virtue?: string;
    sourceKind?: CustomTasbihSourceKind;
    sourceLabel?: string;
  }) => { ok: true } | { ok: false; errorAr: string };
  onRemoveCustomPhrase: (phraseId: string) => void;
}

type AddSourceTab = 'favorites' | 'quran' | 'manual';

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

function formatSourceKindLabel(kind?: CustomTasbihSourceKind): string {
  if (kind === 'quran') return 'من المصحف الشريف';
  if (kind === 'adhkar_favorite') return 'من الأذكار المفضلة';
  return 'إدخال يدوي';
}

function normalizeComparisonText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, MAX_CUSTOM_TASBIH_PHRASE_LENGTH);
}

/**
 * Dedicated standalone Electronic Tasbih Studio tab — completely separated from daily Adhkar lists.
 * Supports built-in Prophetic presets, user-defined synced custom phrases from 3 sources
 * (Adhkar Favorites, Holy Quran ayahs, or manual input), dignified Adhkar-style cards,
 * iPad/tablet thumb-reach ergonomics, full-area tapping, and a configurable interval auto-counter.
 */
export const TasbihStudioPanel: React.FC<TasbihStudioPanelProps> = ({
  tasbih,
  customPhrases,
  favoriteItems = [],
  verifiedQuranAyahsById = {},
  onIncrement,
  onResetCurrent,
  onSelectPreset,
  onSelectTarget,
  onAddCustomPhrase,
  onRemoveCustomPhrase
}) => {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addSourceTab, setAddSourceTab] = useState<AddSourceTab>('favorites');
  const [phraseDraft, setPhraseDraft] = useState('');
  const [virtueDraft, setVirtueDraft] = useState('');
  const [targetDraft, setTargetDraft] = useState<number>(33);
  const [formError, setFormError] = useState<string | null>(null);
  const [addFeedback, setAddFeedback] = useState<string | null>(null);
  const [copiedCustomId, setCopiedCustomId] = useState<string | null>(null);

  // Favorites picker filter
  const [favoriteSearchQuery, setFavoriteSearchQuery] = useState('');

  // Quran ayah picker state
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(2);
  const [selectedStartAyah, setSelectedStartAyah] = useState<number>(255);
  const [selectedEndAyah, setSelectedEndAyah] = useState<number>(255);
  const [quranTargetDraft, setQuranTargetDraft] = useState<number>(33);
  const [loadedSurahAyahs, setLoadedSurahAyahs] = useState<Ayah[]>([]);
  const [isLoadingSurah, setIsLoadingSurah] = useState(false);
  const [quranLoadError, setQuranLoadError] = useState<string | null>(null);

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

  const stageRef = useRef<HTMLDivElement | null>(null);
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

  // Load verified Surah ayahs when Quran picker tab is open
  useEffect(() => {
    if (!isAddOpen || addSourceTab !== 'quran') return;
    let cancelled = false;
    setIsLoadingSurah(true);
    setQuranLoadError(null);

    loadSurahVerses(selectedSurahNumber)
      .then(ayahs => {
        if (cancelled) return;
        setLoadedSurahAyahs(ayahs);
        setIsLoadingSurah(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadedSurahAyahs([]);
        setQuranLoadError('تعذر تحميل آيات السورة من النص القرآني المحلي.');
        setIsLoadingSurah(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAddOpen, addSourceTab, selectedSurahNumber]);

  const selectedSurahMeta = useMemo(
    () => ALL_SURAHS.find(s => s.number === selectedSurahNumber) || ALL_SURAHS[0],
    [selectedSurahNumber]
  );

  const selectedQuranAyahs = useMemo(() => {
    if (loadedSurahAyahs.length === 0) return [];
    return loadedSurahAyahs.filter(
      a => a.numberInSurah >= selectedStartAyah && a.numberInSurah <= selectedEndAyah
    );
  }, [loadedSurahAyahs, selectedStartAyah, selectedEndAyah]);

  const selectedQuranPhrase = useMemo(() => {
    if (selectedQuranAyahs.length === 0) return '';
    return selectedQuranAyahs
      .map(a =>
        selectedQuranAyahs.length > 1 ? `${a.text} ﴿${a.numberInSurah}﴾` : a.text
      )
      .join(' ')
      .trim();
  }, [selectedQuranAyahs]);

  const selectedQuranIsTruncated = selectedQuranPhrase.length > MAX_CUSTOM_TASBIH_PHRASE_LENGTH;

  const customPhraseNormalizedSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of customPhrases) {
      set.add(normalizeComparisonText(item.phrase));
    }
    return set;
  }, [customPhrases]);

  const filteredFavoriteItems = useMemo(() => {
    const query = favoriteSearchQuery.trim().toLowerCase();
    if (!query) return favoriteItems;
    return favoriteItems.filter(item => {
      const resolvedAyahs = verifiedQuranAyahsById[item.id];
      const text =
        resolvedAyahs && resolvedAyahs.length > 0
          ? resolvedAyahs.map(a => a.text).join(' ')
          : item.text;
      return (
        item.title.toLowerCase().includes(query) ||
        text.toLowerCase().includes(query) ||
        (item.surahName && item.surahName.toLowerCase().includes(query))
      );
    });
  }, [favoriteItems, favoriteSearchQuery, verifiedQuranAyahsById]);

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
        virtue:
          activeCustom.virtue ||
          activeCustom.sourceLabel ||
          'ذكر مخصص أضفته إلى مسبحتك',
        sourceLabel: activeCustom.sourceLabel,
        sourceKind: activeCustom.sourceKind,
        defaultTarget: activeCustom.defaultTarget
      }
    : {
        ...(activeBuiltIn || FREE_TASBIH_PRESETS[0]),
        sourceLabel: undefined,
        sourceKind: undefined
      };

  const completedCycles =
    tasbih.targetCount > 0 ? Math.floor(tasbih.currentCount / tasbih.targetCount) : 0;

  const handleSubmitManualPhrase = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setAddFeedback(null);
    const result = onAddCustomPhrase({
      phrase: phraseDraft,
      defaultTarget: targetDraft,
      virtue: virtueDraft || undefined,
      sourceKind: 'manual'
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

  const handleAddFromFavorite = (item: AdhkarItem) => {
    setFormError(null);
    setAddFeedback(null);
    const resolvedAyahs = verifiedQuranAyahsById[item.id];
    const phrase =
      resolvedAyahs && resolvedAyahs.length > 0
        ? resolvedAyahs
            .map(a =>
              resolvedAyahs.length > 1 ? `${a.text} ﴿${a.numberInSurah}﴾` : a.text
            )
            .join(' ')
            .trim()
        : item.text;

    const result = onAddCustomPhrase({
      phrase,
      defaultTarget: item.repeatTarget > 0 ? item.repeatTarget : 33,
      virtue: item.virtue,
      sourceKind: 'adhkar_favorite',
      sourceLabel: item.title
    });
    if (result.ok === false) {
      setFormError(result.errorAr);
      return;
    }
    setAddFeedback(`تمت إضافة «${item.title}» إلى المسبحة وتحديدها للعدّ.`);
  };

  const handleAddFromQuran = () => {
    setFormError(null);
    setAddFeedback(null);
    if (!selectedQuranPhrase) {
      setFormError('يرجى اختيار سورة وآية صالحة أولاً.');
      return;
    }
    const ayahRangeLabel =
      selectedStartAyah === selectedEndAyah
        ? `سورة ${selectedSurahMeta.name} · الآية ${selectedStartAyah}`
        : `سورة ${selectedSurahMeta.name} · الآيات ${selectedStartAyah}–${selectedEndAyah}`;

    const result = onAddCustomPhrase({
      phrase: selectedQuranPhrase,
      defaultTarget: quranTargetDraft,
      virtue: `من كتاب الله الكريم — ${ayahRangeLabel}`,
      sourceKind: 'quran',
      sourceLabel: ayahRangeLabel
    });
    if (result.ok === false) {
      setFormError(result.errorAr);
      return;
    }
    setAddFeedback(`تمت إضافة ${ayahRangeLabel} إلى المسبحة.`);
    setIsAddOpen(false);
  };

  const handleCopyCustomPhrase = (item: CustomTasbihPhrase) => {
    const formatted = item.sourceLabel
      ? `${item.sourceLabel}\n${item.phrase}${item.virtue ? `\n— ${item.virtue}` : ''}`
      : `${item.phrase}${item.virtue ? `\n— ${item.virtue}` : ''}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(formatted);
      setCopiedCustomId(item.id);
      window.setTimeout(() => {
        setCopiedCustomId(prev => (prev === item.id ? null : prev));
      }, 2000);
    }
  };

  const handleSelectAndFocusStage = (presetId: string) => {
    onSelectPreset(presetId);
    stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const stageLayoutClass =
    prefs.alignment === 'right'
      ? 'flex flex-col md:flex-row-reverse md:items-center md:justify-between gap-6 items-start text-right'
      : prefs.alignment === 'left'
      ? 'flex flex-col md:flex-row md:items-center md:justify-between gap-6 items-end text-right'
      : 'flex flex-col items-center text-center gap-6';

  const maxSelectableEndAyah = Math.min(
    selectedSurahMeta.versesCount,
    selectedStartAyah + 3
  );

  return (
    <section aria-labelledby="tasbih-studio-heading" className="space-y-6">
      {/* Top Studio Header & Interactive Tasbih Stage */}
      <div ref={stageRef} className="wird-card p-5 md:p-7 space-y-5">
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
              {(activePreset.sourceLabel || activePreset.sourceKind) && (
                <p className="text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                  {activePreset.sourceLabel || formatSourceKindLabel(activePreset.sourceKind)}
                  {activePreset.sourceLabel &&
                    activePreset.sourceKind &&
                    activePreset.sourceLabel !== formatSourceKindLabel(activePreset.sourceKind) && (
                      <span className="font-normal text-[var(--wird-muted)]">
                        {' · '}
                        {formatSourceKindLabel(activePreset.sourceKind)}
                      </span>
                    )}
                </p>
              )}
              <p className="font-quran text-2xl sm:text-3xl font-bold leading-[2.1] text-[var(--wird-text)]">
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
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="قيم افتراضية لفاصل العداد التلقائي"
            >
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

      {/* Custom User Tasbih Phrases Section — 3-Source Add Flow + Adhkar-Style Cards */}
      <div className="space-y-4">
        <div className="wird-card p-5 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h4 className="text-base md:text-lg font-bold font-quran text-[var(--wird-text)]">
                أذكارك المضافة للمسبحة ({customPhrases.length})
              </h4>
              <p className="text-xs text-[var(--wird-muted)]">
                أضف ذكراً من الأذكار المفضلة أو آية من المصحف الشريف أو بإدخال يدوي، وتُعرض بنفس تنسيق بطاقات الأذكار المأثورة.
              </p>
            </div>

            <button
              type="button"
              aria-expanded={isAddOpen}
              onClick={() => {
                setFormError(null);
                setAddFeedback(null);
                setIsAddOpen(prev => !prev);
              }}
              className="min-h-11 px-4 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] hover:opacity-95 text-xs font-bold inline-flex items-center gap-1.5 transition-opacity whitespace-nowrap"
            >
              {isAddOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{isAddOpen ? 'إغلاق لوحة الإضافة' : 'إضافة ذكر أو آية للمسبحة'}</span>
            </button>
          </div>

          {addFeedback && (
            <p
              role="status"
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-600/25 rounded-xl px-3.5 py-2.5"
            >
              {addFeedback}
            </p>
          )}

          {isAddOpen && (
            <div className="p-4 rounded-2xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] space-y-4">
              {/* 3-Source Tabs */}
              <div
                role="tablist"
                aria-label="مصدر الذكر المضاف للمسبحة"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                {(
                  [
                    {
                      id: 'favorites' as const,
                      label: `من الأذكار المفضلة (${favoriteItems.length})`,
                      icon: Star
                    },
                    {
                      id: 'quran' as const,
                      label: 'من المصحف الشريف',
                      icon: BookOpen
                    },
                    {
                      id: 'manual' as const,
                      label: 'إدخال يدوي',
                      icon: PenLine
                    }
                  ] as const
                ).map(tab => {
                  const Icon = tab.icon;
                  const active = addSourceTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setAddSourceTab(tab.id);
                        setFormError(null);
                      }}
                      className={`min-h-11 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                        active
                          ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-border-gold)] shadow-xs'
                          : 'bg-[var(--wird-surface)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-border-gold)]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* SOURCE 1: Adhkar Favorites (includes Ruqyah items starred into Adhkar Favorites) */}
              {addSourceTab === 'favorites' && (
                <div className="space-y-3">
                  {favoriteItems.length > 4 && (
                    <div className="relative">
                      <Search className="w-4 h-4 text-[var(--wird-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        aria-label="بحث في الأذكار المفضلة"
                        value={favoriteSearchQuery}
                        onChange={e => setFavoriteSearchQuery(e.target.value)}
                        placeholder="ابحث داخل أذكارك المفضلة..."
                        className="w-full min-h-11 pr-10 pl-3.5 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] text-xs text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
                      />
                    </div>
                  )}

                  {filteredFavoriteItems.length > 0 ? (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pl-0.5">
                      {filteredFavoriteItems.map(item => {
                        const resolvedAyahs = verifiedQuranAyahsById[item.id];
                        const resolvedText =
                          resolvedAyahs && resolvedAyahs.length > 0
                            ? resolvedAyahs.map(a => `${a.text} ﴿${a.numberInSurah}﴾`).join(' ')
                            : item.text;
                        const alreadyAdded = customPhraseNormalizedSet.has(
                          normalizeComparisonText(resolvedText)
                        );
                        return (
                          <div
                            key={item.id}
                            className="rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2 text-xs">
                                <span className="font-bold text-[var(--wird-text)]">
                                  {item.title}
                                </span>
                                <span aria-hidden="true" className="text-[var(--wird-muted)]">·</span>
                                <span className="text-[11px] text-[var(--wird-muted)]">
                                  {item.grade}
                                </span>
                                <span aria-hidden="true" className="text-[var(--wird-muted)]">·</span>
                                <span className="text-[11px] text-[var(--wird-muted)] tabular-nums">
                                  التكرار: {item.repeatTarget}
                                </span>
                              </div>
                              <p className="font-quran text-sm leading-relaxed text-[var(--wird-text)] line-clamp-2">
                                {resolvedText}
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={alreadyAdded}
                              onClick={() => handleAddFromFavorite(item)}
                              className={`min-h-11 px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap transition-colors ${
                                alreadyAdded
                                  ? 'bg-emerald-600/10 border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 cursor-default'
                                  : 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] hover:opacity-95'
                              }`}
                            >
                              {alreadyAdded ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>مضاف بالفعل</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>إضافة للمسبحة</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] p-5 text-center space-y-1.5">
                      <p className="text-xs font-bold text-[var(--wird-text)]">
                        {favoriteItems.length === 0
                          ? 'لا توجد أذكار في المفضلة بعد'
                          : 'لا توجد نتائج مطابقة للبحث في المفضلة'}
                      </p>
                      <p className="text-[11px] text-[var(--wird-muted)]">
                        يمكنك تمييز أي ذكر أو آية بنجمة من «الأذكار» أو «الرقية الشرعية» لتظهر هنا مباشرة، أو الإضافة الآن من المصحف الشريف أو بالإدخال اليدوي.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* SOURCE 2: Holy Quran Surah + Ayah Picker */}
              {addSourceTab === 'quran' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1.5">
                      <span className="block text-xs font-bold text-[var(--wird-text)]">
                        السورة
                      </span>
                      <select
                        aria-label="اختيار السورة للمسبحة"
                        value={selectedSurahNumber}
                        onChange={e => {
                          const nextSurah = Number(e.target.value);
                          setSelectedSurahNumber(nextSurah);
                          setSelectedStartAyah(1);
                          setSelectedEndAyah(1);
                        }}
                        className="w-full min-h-11 px-3 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] text-xs font-bold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
                      >
                        {ALL_SURAHS.map(surah => (
                          <option key={surah.number} value={surah.number}>
                            {surah.number}. سورة {surah.name} ({surah.versesCount} آية)
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="block text-xs font-bold text-[var(--wird-text)]">
                        من الآية
                      </span>
                      <select
                        aria-label="اختيار رقم الآية الأولى للمسبحة"
                        value={selectedStartAyah}
                        onChange={e => {
                          const start = Number(e.target.value);
                          setSelectedStartAyah(start);
                          if (selectedEndAyah < start || selectedEndAyah > start + 3) {
                            setSelectedEndAyah(start);
                          }
                        }}
                        className="w-full min-h-11 px-3 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] text-xs font-mono font-bold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
                      >
                        {Array.from(
                          { length: selectedSurahMeta.versesCount },
                          (_, i) => i + 1
                        ).map(num => (
                          <option key={num} value={num}>
                            الآية {num}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="block text-xs font-bold text-[var(--wird-text)]">
                        إلى الآية
                      </span>
                      <select
                        aria-label="اختيار رقم الآية الأخيرة للمسبحة"
                        value={selectedEndAyah}
                        onChange={e => setSelectedEndAyah(Number(e.target.value))}
                        className="w-full min-h-11 px-3 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] text-xs font-mono font-bold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
                      >
                        {Array.from(
                          { length: maxSelectableEndAyah - selectedStartAyah + 1 },
                          (_, i) => selectedStartAyah + i
                        ).map(num => (
                          <option key={num} value={num}>
                            الآية {num}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {/* Verified Local Quran Preview */}
                  <div className="rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--wird-muted)]">
                      <span className="font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                        معاينة النص القرآني المعتمد · سورة {selectedSurahMeta.name} (
                        {selectedStartAyah === selectedEndAyah
                          ? `الآية ${selectedStartAyah}`
                          : `الآيات ${selectedStartAyah}–${selectedEndAyah}`}
                        )
                      </span>
                      <span className="font-mono tabular-nums">
                        {selectedQuranPhrase.length} / {MAX_CUSTOM_TASBIH_PHRASE_LENGTH}
                      </span>
                    </div>

                    {isLoadingSurah ? (
                      <div className="py-4 flex items-center justify-center gap-2 text-xs text-[var(--wird-muted)]">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جارٍ تحميل النص القرآني المعتمد...</span>
                      </div>
                    ) : quranLoadError ? (
                      <p className="text-xs text-rose-700 dark:text-rose-300 font-semibold">
                        {quranLoadError}
                      </p>
                    ) : (
                      <p className="font-quran text-lg leading-[2.25] text-[var(--wird-text)] text-right">
                        {selectedQuranPhrase}
                      </p>
                    )}

                    {selectedQuranIsTruncated && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
                        النطاق المختار طويل؛ يُفضّل اختيار آية واحدة أو آيتين قصيرتين لتظهر كاملة دون اقتطاع.
                      </p>
                    )}
                  </div>

                  {/* Target & Submit */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[var(--wird-text)] ml-1">
                        العدد المستهدف:
                      </span>
                      {TARGET_OPTIONS.map(opt => (
                        <button
                          key={`quran-target-${opt.value}`}
                          type="button"
                          onClick={() => setQuranTargetDraft(opt.value)}
                          className={`min-h-10 px-3 rounded-lg text-xs font-bold tabular-nums border transition-colors ${
                            quranTargetDraft === opt.value
                              ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-primary)]'
                              : 'bg-[var(--wird-surface)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-border-gold)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={isLoadingSurah || !selectedQuranPhrase}
                      onClick={handleAddFromQuran}
                      className="min-h-11 px-5 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-45 transition-opacity"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة الآية للمسبحة</span>
                    </button>
                  </div>
                </div>
              )}

              {/* SOURCE 3: Manual Input */}
              {addSourceTab === 'manual' && (
                <form onSubmit={handleSubmitManualPhrase} className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="wird-custom-tasbih-phrase"
                        className="block text-xs font-bold text-[var(--wird-text)]"
                      >
                        صيغة الذكر أو الآية
                      </label>
                      <span className="text-[11px] font-mono tabular-nums text-[var(--wird-muted)]">
                        {phraseDraft.length} / {MAX_CUSTOM_TASBIH_PHRASE_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="wird-custom-tasbih-phrase"
                      required
                      rows={3}
                      maxLength={MAX_CUSTOM_TASBIH_PHRASE_LENGTH}
                      value={phraseDraft}
                      onChange={e => setPhraseDraft(e.target.value)}
                      placeholder="مثال: اللهم إنك عفو تحب العفو فاعف عني"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] text-sm font-quran leading-relaxed text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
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
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          id="wird-custom-tasbih-target"
                          type="number"
                          min={0}
                          max={10000}
                          value={targetDraft}
                          onChange={e => {
                            const num = Number(e.target.value);
                            setTargetDraft(
                              Number.isFinite(num) && num >= 0
                                ? Math.min(10000, Math.floor(num))
                                : 0
                            );
                          }}
                          className="w-24 min-h-11 px-3 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] text-sm font-mono tabular-nums text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
                        />
                        <div className="flex flex-wrap items-center gap-1">
                          {TARGET_OPTIONS.map(opt => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setTargetDraft(opt.value)}
                              className={`min-h-10 px-2.5 rounded-lg text-xs font-bold tabular-nums border transition-colors ${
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
                        maxLength={MAX_CUSTOM_TASBIH_VIRTUE_LENGTH}
                        value={virtueDraft}
                        onChange={e => setVirtueDraft(e.target.value)}
                        placeholder="مثال: ورد يومي بعد الفجر"
                        className="w-full min-h-11 px-3.5 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border-strong)] text-xs text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddOpen(false);
                        setFormError(null);
                      }}
                      className="min-h-11 px-4 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] text-xs font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)] transition-colors"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      className="min-h-11 px-5 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity"
                    >
                      <Plus className="w-4 h-4" />
                      <span>حفظ وإضافة للمسبحة</span>
                    </button>
                  </div>
                </form>
              )}

              {formError && (
                <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {formError}
                </p>
              )}
            </div>
          )}

          {customPhrases.length === 0 && !isAddOpen && (
            <p className="text-xs text-[var(--wird-muted)] bg-[var(--wird-surface-muted)] rounded-xl px-4 py-3 border border-[var(--wird-border)]">
              لم تضف أذكاراً أو آيات إلى المسبحة بعد. اضغط على «إضافة ذكر أو آية للمسبحة» للاختيار من الأذكار المفضلة أو المصحف الشريف أو الإدخال اليدوي.
            </p>
          )}
        </div>

        {/* Custom Added Tasbih Items — Dignified AdhkarCard Editorial Layout */}
        {customPhrases.length > 0 && (
          <div className="space-y-3.5" aria-label="قائمة أذكارك المضافة للمسبحة">
            {customPhrases.map((item, idx) => {
              const isSelected = item.id === activePreset.id;
              const formattedIndex = String(idx + 1).padStart(2, '0');
              const isCopied = copiedCustomId === item.id;
              const targetLabel =
                item.defaultTarget === 0
                  ? 'مفتوح'
                  : item.defaultTarget === 1
                  ? 'مرة واحدة'
                  : `${item.defaultTarget} مرة`;
              return (
                <article
                  key={item.id}
                  onClick={() => handleSelectAndFocusStage(item.id)}
                  className={`wird-card p-5 md:p-6 cursor-pointer transition-all duration-150 ${
                    isSelected
                      ? 'border-[var(--wird-border-gold)] ring-1 ring-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)]/20'
                      : 'hover:border-[var(--wird-border-gold)] active:scale-[0.997]'
                  }`}
                >
                  {/* Top Row: Editorial Title + Quiet Zero-Pill Metadata + Utility Actions */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[var(--wird-border)]">
                    <div className="space-y-1 min-w-0 flex-1">
                      <h5 className="text-base md:text-lg font-bold font-quran text-[var(--wird-text)] leading-snug">
                        <span className="font-mono text-xs font-bold text-[var(--wird-muted)] tabular-nums ml-2">
                          {formattedIndex}.
                        </span>
                        {item.sourceLabel || 'ذكر مخصص'}
                      </h5>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--wird-muted)]">
                        <span className="font-semibold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                          {formatSourceKindLabel(item.sourceKind)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">الهدف المقترح: {targetLabel}</span>
                        {isSelected && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-emerald-700 dark:text-emerald-300">
                              نشط في المسبحة الآن
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={e => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectAndFocusStage(item.id)}
                        className={`min-h-11 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)]'
                            : 'bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-[var(--wird-text)] hover:border-[var(--wird-border-gold)]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{isSelected ? 'نشط الآن' : 'اختيار للتسبيح'}</span>
                      </button>

                      <button
                        type="button"
                        aria-label={`نسخ الذكر ${item.sourceLabel || item.phrase.slice(0, 32)}`}
                        onClick={() => handleCopyCustomPhrase(item)}
                        className="min-h-11 min-w-11 flex items-center justify-center rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-[var(--wird-primary)] dark:hover:text-[var(--wird-accent)] transition-colors"
                      >
                        {isCopied ? (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        aria-label={`حذف الذكر المخصص ${item.phrase}`}
                        title="حذف هذا الذكر من المسبحة"
                        onClick={() => onRemoveCustomPhrase(item.id)}
                        className="min-h-11 min-w-11 flex items-center justify-center rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Body: Prominent Vocalized Arabic / Quranic Text */}
                  <div className="pt-4">
                    <p className="font-quran text-lg md:text-xl leading-[2.3] text-[var(--wird-text)] text-right break-words">
                      {item.phrase}
                    </p>
                  </div>

                  {/* Optional Virtue Footer */}
                  {item.virtue && (
                    <div className="mt-4 pt-3 border-t border-[var(--wird-border)] text-xs leading-relaxed text-[var(--wird-muted)]">
                      <strong className="text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                        الفضل والبيان:{' '}
                      </strong>
                      {item.virtue}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Formula Presets — Harmonized Dignified Adhkar-Style Cards */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h4 className="text-base font-bold font-quran text-[var(--wird-text)]">
            الصيغ المأثورة
          </h4>
          <span className="text-xs text-[var(--wird-muted)] tabular-nums">
            {FREE_TASBIH_PRESETS.length} صيغ مأثورة
          </span>
        </div>

        <div className="space-y-3">
          {FREE_TASBIH_PRESETS.map((preset, idx) => {
            const isSelected = preset.id === activePreset.id;
            const formattedIndex = String(idx + 1).padStart(2, '0');
            return (
              <article
                key={preset.id}
                onClick={() => handleSelectAndFocusStage(preset.id)}
                className={`wird-card p-5 cursor-pointer transition-all duration-150 ${
                  isSelected
                    ? 'border-[var(--wird-border-gold)] ring-1 ring-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)]/20'
                    : 'hover:border-[var(--wird-border-gold)] active:scale-[0.997]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--wird-border)]">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--wird-muted)]">
                    <span className="font-mono font-bold tabular-nums">{formattedIndex}.</span>
                    <span className="font-semibold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                      صيغة مأثورة
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">الهدف المقترح: {preset.defaultTarget}</span>
                  </div>

                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={e => {
                      e.stopPropagation();
                      handleSelectAndFocusStage(preset.id);
                    }}
                    className={`min-h-10 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)]'
                        : 'bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-[var(--wird-text)] hover:border-[var(--wird-border-gold)]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{isSelected ? 'نشط الآن' : 'اختيار للتسبيح'}</span>
                  </button>
                </div>

                <p className="pt-3.5 font-quran text-lg md:text-xl leading-[2.2] text-[var(--wird-text)] text-right">
                  {preset.phrase}
                </p>

                <p className="mt-3 pt-2.5 border-t border-[var(--wird-border)] text-xs text-[var(--wird-muted)]">
                  <strong className="text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                    الفضل والبيان:{' '}
                  </strong>
                  {preset.virtue}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
