import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  Link2,
  Play,
  Plus,
  RotateCcw,
  Square,
} from 'lucide-react';
import type { Ayah } from '../../types/quran';
import {
  CUMULATIVE_METHOD_PRESETS,
  CUMULATIVE_WINDOW_SIZES,
  buildCumulativeBlocks,
  getCumulativeMethodMeta,
  getNextGuidedCumulativeStep,
  getRecommendedLinkRange,
  normalizeCumulativeMethod,
  type CumulativeMemorizationMethod,
  type CumulativeSessionProgress,
  type CumulativeWindowMode,
  type CumulativeWindowSize,
} from '../../services/cumulativeLinkingService';

interface CumulativeMemorizationStudioProps {
  sessionAyahs: Ayah[];
  verifiedAyahTexts?: string[];
  currentAyahIndex: number;
  repeatCount: number;
  targetRepeats: number;
  maskLevel: number;
  isMaskingDisabled: boolean;
  progress: CumulativeSessionProgress;
  isCumulativePlaying: boolean;
  masteryFeedback: string | null;
  onSelectMethod: (method: CumulativeMemorizationMethod) => void;
  onChangeWindowMode: (mode: CumulativeWindowMode) => void;
  onChangeWindowSize: (size: CumulativeWindowSize) => void;
  onSelectAyahIndex: (index: number) => void;
  onCompleteOverview: () => void;
  onIncrementRepeat: () => void;
  onApplyMaskLevel: (level: number) => void;
  onVerifyRecall: () => void;
  onConfirmMastery: () => void;
  onResetCurrentAyah: () => void;
  onPlayLinkRange: (startIndex: number, endIndex: number) => void;
  onOpenAyahTafsir?: (ayah: Ayah) => void;
}

const METHOD_VISUAL_FORMULAS: Record<CumulativeMemorizationMethod, string> = {
  classic_ayah_link: 'آية ١ ← آية ٢ ← ربط (١–٢) ← آية ٣ ← ربط (١–٣)',
  three_by_three: 'إتقان ثلاثية (١–٣) ← ثلاثية (٤–٦) ← دمج الكل',
  halves_page_link: 'إحكام النصف الأول ← النصف الثاني ← جمع الوجه كاملاً',
  five_fortresses: 'تهيئة بالنظر ← تكرار الآية ← تسميع غيبي ← ربط متصل',
};

function maskAyahTextForRecall(text: string, hideAllExceptFirstWord: boolean): string {
  if (!hideAllExceptFirstWord) return text;
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return text;
  return [
    words[0],
    ...words.slice(1).map(w => '•'.repeat(Math.min(6, Math.max(2, Array.from(w.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')).length)))),
  ].join(' ');
}

function splitTrailingWordForBadge(text: string): { prefix: string; tail: string } {
  const trimmed = (text || '').trim();
  const lastSpaceIdx = trimmed.lastIndexOf(' ');
  if (lastSpaceIdx === -1) return { prefix: '', tail: trimmed };
  return {
    prefix: trimmed.slice(0, lastSpaceIdx + 1),
    tail: trimmed.slice(lastSpaceIdx + 1),
  };
}

/**
 * Rebuilt Interactive Cumulative & Systematic Linking Studio.
 * Makes cumulative Hifz crystal-clear and effortless:
 *  - Visual method cards showing the exact formula in plain Arabic
 *  - Live embedded Quranic passage box showing the exact ayah(s) required right now
 *  - Inline 1-tap recall concealment + 1-tap link audio + 1 primary "Next Step" CTA
 */
export const CumulativeMemorizationStudio: React.FC<CumulativeMemorizationStudioProps> = ({
  sessionAyahs,
  verifiedAyahTexts,
  currentAyahIndex,
  repeatCount,
  targetRepeats,
  maskLevel,
  isMaskingDisabled,
  progress,
  isCumulativePlaying,
  masteryFeedback,
  onSelectMethod,
  onChangeWindowMode,
  onChangeWindowSize,
  onSelectAyahIndex,
  onCompleteOverview,
  onIncrementRepeat,
  onApplyMaskLevel,
  onVerifyRecall,
  onConfirmMastery,
  onResetCurrentAyah,
  onPlayLinkRange,
  onOpenAyahTafsir,
}) => {
  const [concealLinkPreview, setConcealLinkPreview] = useState(false);
  const [showMethodPickerCards, setShowMethodPickerCards] = useState(false);

  const activeMethod = normalizeCumulativeMethod(progress.method);
  const methodMeta = getCumulativeMethodMeta(activeMethod);
  const ayahNumbers = sessionAyahs.map(a => a.numberInSurah);

  const blocks = buildCumulativeBlocks(sessionAyahs.length, activeMethod);
  const linkRange = getRecommendedLinkRange({
    method: activeMethod,
    currentIndex: currentAyahIndex,
    totalAyahs: sessionAyahs.length,
    windowMode: progress.windowMode,
    windowSize: progress.windowSize,
  });
  const guidedStep = getNextGuidedCumulativeStep({
    state: progress,
    currentIndex: currentAyahIndex,
    totalAyahs: sessionAyahs.length,
    repeatCount,
    targetRepeats,
    maskLevel,
    ayahNumbers,
  });

  const masteredSet = new Set(progress.masteredIndices);
  const recallSet = new Set(progress.recallVerifiedIndices);
  const isCurrentRecallVerified = recallSet.has(currentAyahIndex);
  const isCurrentMastered = masteredSet.has(currentAyahIndex);

  const linkStartAyahNo = ayahNumbers[linkRange.startIndex] ?? linkRange.startIndex + 1;
  const linkEndAyahNo = ayahNumbers[linkRange.endIndex] ?? currentAyahIndex + 1;
  const masteryPct =
    sessionAyahs.length > 0 ? Math.round((masteredSet.size / sessionAyahs.length) * 100) : 0;

  const activeStageIndex =
    guidedStep.kind === 'prepare_overview'
      ? 0
      : guidedStep.kind === 'repeat_ayah'
        ? 1
        : guidedStep.kind === 'conceal_test'
          ? 2
          : 3;

  const stages = [
    ...(methodMeta.usesOverviewStage
      ? [
          {
            id: 0,
            label: '١. قراءة تهيئة',
            done: Boolean(progress.overviewCompleted) || isCurrentRecallVerified || isCurrentMastered,
          },
        ]
      : []),
    {
      id: 1,
      label: methodMeta.usesOverviewStage ? '٢. كرّر الآية' : '١. كرّر الآية بالنظر',
      done: activeStageIndex > 1 || isCurrentRecallVerified || isCurrentMastered,
    },
    {
      id: 2,
      label: methodMeta.usesOverviewStage ? '٣. سمّعها غيباً' : '٢. سمّعها غيباً',
      done: isCurrentRecallVerified || isCurrentMastered,
    },
    {
      id: 3,
      label: methodMeta.usesOverviewStage ? '٤. اربطها بما قبلها' : '٣. اربطها بما قبلها',
      done: isCurrentMastered || guidedStep.kind === 'final_connect',
    },
  ];

  // Determine the exact ayahs the learner is working with in THIS step
  const isRangeStep =
    guidedStep.kind === 'prepare_overview' ||
    guidedStep.kind === 'link_and_master' ||
    guidedStep.kind === 'final_connect';
  const previewStartIdx = isRangeStep ? guidedStep.linkStartIndex : currentAyahIndex;
  const previewEndIdx = isRangeStep ? guidedStep.linkEndIndex : currentAyahIndex;
  const previewAyahs = sessionAyahs.slice(previewStartIdx, previewEndIdx + 1);

  const shouldMaskPreviewText =
    guidedStep.kind === 'conceal_test'
      ? maskLevel > 0 || concealLinkPreview
      : concealLinkPreview;

  const linkChainAyahs: number[] = [];
  for (let i = linkRange.startIndex; i <= linkRange.endIndex; i++) {
    linkChainAyahs.push(ayahNumbers[i] ?? i + 1);
  }
  const compactLinkChain =
    linkChainAyahs.length > 6
      ? [
          linkChainAyahs[0],
          linkChainAyahs[1],
          -1,
          linkChainAyahs[linkChainAyahs.length - 2],
          linkChainAyahs[linkChainAyahs.length - 1],
        ]
      : linkChainAyahs;

  const handlePrimaryGuidedAction = () => {
    switch (guidedStep.kind) {
      case 'prepare_overview':
        setConcealLinkPreview(false);
        onCompleteOverview();
        return;
      case 'repeat_ayah':
        onIncrementRepeat();
        return;
      case 'conceal_test':
        if (maskLevel === 0 && !concealLinkPreview && !isMaskingDisabled) {
          onApplyMaskLevel(4);
          setConcealLinkPreview(true);
        } else {
          setConcealLinkPreview(false);
          onVerifyRecall();
        }
        return;
      case 'link_and_master':
        setConcealLinkPreview(false);
        onConfirmMastery();
        return;
      case 'final_connect':
        onPlayLinkRange(0, Math.max(0, sessionAyahs.length - 1));
        return;
    }
  };

  return (
    <div
      data-testid="cumulative-memorization-studio"
      data-cumulative-method={activeMethod}
      className="pt-3.5 border-t border-[var(--wird-border)] space-y-3.5"
    >
      {/* 1. Top Bar: Plain-Arabic Method Formula + Quick Method Switcher + Mastery Counter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl bg-[var(--wird-surface-muted)]/80 border border-[var(--wird-border)] p-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--wird-text)]">
            <Layers className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
            <label htmlFor="cumulative-method-select" className="whitespace-nowrap">
              طريقة الربط:
            </label>
          </div>

          <select
            id="cumulative-method-select"
            aria-label="اختيار طريقة الحفظ التراكمي"
            value={activeMethod}
            onChange={event => onSelectMethod(event.target.value as CumulativeMemorizationMethod)}
            className="min-h-11 rounded-xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-3 text-xs font-bold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
          >
            {CUMULATIVE_METHOD_PRESETS.map(preset => (
              <option key={preset.id} value={preset.id}>
                {preset.shortLabelAr}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-expanded={showMethodPickerCards}
            onClick={() => setShowMethodPickerCards(v => !v)}
            className="min-h-11 px-3 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-[11px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:border-[var(--wird-accent)] transition-colors whitespace-nowrap"
          >
            {showMethodPickerCards ? 'إخفاء شرح الطرق' : 'مقارنة الطرق الأربع'}
          </button>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5">
          <span className="text-[11px] text-[var(--wird-muted)] hidden xl:inline">
            {METHOD_VISUAL_FORMULAS[activeMethod]}
          </span>
          <div className="inline-flex items-center gap-2 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] px-3 py-1.5">
            <span className="text-[11px] font-mono tabular-nums font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
              المتقنة: {masteredSet.size} / {sessionAyahs.length}
            </span>
            <div className="w-14 h-1.5 rounded-full bg-[var(--wird-border)] overflow-hidden" aria-hidden="true">
              <div
                className="h-full rounded-full bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)] transition-all duration-300"
                style={{ width: `${masteryPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Optional Visual Comparison Cards + Window Selector */}
      {showMethodPickerCards && (
        <div className="rounded-2xl border border-[var(--wird-border)] bg-[var(--wird-surface)] p-3.5 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {CUMULATIVE_METHOD_PRESETS.map(preset => {
              const selected = preset.id === activeMethod;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectMethod(preset.id)}
                  className={`text-right rounded-xl border p-3 transition-all space-y-1 ${
                    selected
                      ? 'bg-[var(--wird-primary-soft)] border-[var(--wird-primary)] dark:border-[var(--wird-accent)]'
                      : 'bg-[var(--wird-surface-muted)]/60 border-[var(--wird-border)] hover:border-[var(--wird-accent)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--wird-text)]">{preset.shortLabelAr}</span>
                    {selected && (
                      <span className="text-[10px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                        مفعّلة الآن
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                    {METHOD_VISUAL_FORMULAS[preset.id]}
                  </p>
                  <p className="text-[11px] text-[var(--wird-muted)] leading-relaxed">
                    {preset.summaryAr}
                  </p>
                </button>
              );
            })}
          </div>

          {methodMeta.usesWindowSelector && (
            <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--wird-border)]">
              <span className="text-[11px] font-bold text-[var(--wird-text)]">مدى الربط للخلف:</span>
              <button
                type="button"
                aria-pressed={progress.windowMode === 'from_start'}
                onClick={() => onChangeWindowMode('from_start')}
                className={`min-h-10 px-3 rounded-xl border text-[11px] font-bold whitespace-nowrap ${
                  progress.windowMode === 'from_start'
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                    : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-text)]'
                }`}
              >
                من أول الورد (الأقوى رسوخاً)
              </button>
              <button
                type="button"
                aria-pressed={progress.windowMode === 'last_n'}
                onClick={() => onChangeWindowMode('last_n')}
                className={`min-h-10 px-3 rounded-xl border text-[11px] font-bold whitespace-nowrap ${
                  progress.windowMode === 'last_n'
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                    : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-text)]'
                }`}
              >
                نافذة متحركة (آخر {progress.windowSize} آيات)
              </button>
              {progress.windowMode === 'last_n' && (
                <select
                  aria-label="عدد آيات نافذة الربط التراكمي"
                  value={progress.windowSize}
                  onChange={event => onChangeWindowSize(Number(event.target.value) as CumulativeWindowSize)}
                  className="min-h-10 rounded-xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2.5 text-[11px] font-bold text-[var(--wird-text)]"
                >
                  {CUMULATIVE_WINDOW_SIZES.map(size => (
                    <option key={size} value={size}>
                      {size} آيات
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. Clear 3-Step Loop Indicator */}
      <ol
        aria-label="مراحل حفظ الآية الحالية"
        className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 rounded-xl bg-[var(--wird-surface-muted)] p-1.5 border border-[var(--wird-border)]"
      >
        {stages.map((stage, idx) => {
          const isActive =
            stage.id === activeStageIndex && !isCurrentMastered && guidedStep.kind !== 'final_connect';
          return (
            <li
              key={stage.id}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-bold transition-colors ${
                isActive
                  ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] shadow-xs'
                  : stage.done
                    ? 'bg-emerald-600/12 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-200'
                    : 'text-[var(--wird-muted)]'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] shrink-0 ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : stage.done
                      ? 'bg-emerald-600 text-white'
                      : 'border border-[var(--wird-border-strong)]'
                }`}
              >
                {stage.done ? <Check className="w-2.5 h-2.5" /> : idx + 1}
              </span>
              <span className="truncate">{stage.label}</span>
            </li>
          );
        })}
      </ol>

      {/* 3. Main Interactive Step Card ("المطلوب منك الآن" + Embedded Live Quranic Passage!) */}
      <div
        data-testid="cumulative-guided-step"
        data-step-kind={guidedStep.kind}
        className="rounded-2xl border-2 border-[var(--wird-border-gold)] bg-[var(--wird-surface)] p-4 sm:p-5 space-y-3.5 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[var(--wird-accent-soft)] text-[11px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
              الخطوة الحالية ({guidedStep.stepNumber} من {guidedStep.totalSteps})
            </span>
            <h4 className="text-sm sm:text-base font-bold text-[var(--wird-text)]">
              {guidedStep.titleAr}
            </h4>
            <p className="text-xs text-[var(--wird-muted)] leading-relaxed">
              {guidedStep.instructionAr}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const nextConceal = !shouldMaskPreviewText;
                setConcealLinkPreview(nextConceal);
                if (!isMaskingDisabled && !isRangeStep) {
                  onApplyMaskLevel(nextConceal ? 4 : 0);
                }
              }}
              className={`min-h-10 px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                shouldMaskPreviewText
                  ? 'bg-[var(--wird-accent-soft)] border-[var(--wird-accent)] text-[var(--wird-text)]'
                  : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-text)] hover:border-[var(--wird-accent)]'
              }`}
            >
              {shouldMaskPreviewText ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{shouldMaskPreviewText ? 'إظهار الكلمات' : 'إخفاء للتسميع الغيبي'}</span>
            </button>

            {isCurrentMastered && (
              <button
                type="button"
                onClick={onResetCurrentAyah}
                className="min-h-10 px-2.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[11px] font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)] inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة الآية</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Quranic Passage for the Exact Current Step (Single Ayah OR Connected Link Passage!) */}
        {previewAyahs.length > 0 && (
          <div
            aria-label="نص المقطع المطلوب في الخطوة الحالية"
            className="rounded-2xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/65 p-3.5 sm:p-4 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--wird-muted)] pb-1.5 border-b border-[var(--wird-border)]">
              <span className="font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                {isRangeStep
                  ? `مقطع الربط المتصل المطلوب قراءته الآن (الآيات ${ayahNumbers[previewStartIdx] ?? 1}–${ayahNumbers[previewEndIdx] ?? previewAyahs.length})`
                  : `الآية المطلوبة الآن (آية ${ayahNumbers[currentAyahIndex] ?? currentAyahIndex + 1})`}
              </span>
              {linkChainAyahs.length > 1 && (
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Link2 className="w-3.5 h-3.5 text-[var(--wird-accent)]" />
                  {compactLinkChain.map((num, idx) =>
                    num === -1 ? (
                      <span key={`gap-${idx}`}>…</span>
                    ) : (
                      <React.Fragment key={`c-${num}-${idx}`}>
                        <span className={num === ayahNumbers[currentAyahIndex] ? 'font-bold text-[var(--wird-text)]' : ''}>
                          {num}
                        </span>
                        {idx < compactLinkChain.length - 1 && <ArrowLeft className="w-2.5 h-2.5 inline" />}
                      </React.Fragment>
                    )
                  )}
                </span>
              )}
            </div>

            <p className="quran-text font-quran text-lg sm:text-xl leading-loose text-[var(--wird-text)] text-right">
              {previewAyahs.map((ayah, idx) => {
                const absIdx = previewStartIdx + idx;
                const isTargetAyah = absIdx === currentAyahIndex;
                const rawText = verifiedAyahTexts?.[absIdx] || ayah.text;
                const maskedText = maskAyahTextForRecall(rawText, shouldMaskPreviewText);
                const { prefix, tail } = splitTrailingWordForBadge(maskedText);
                return (
                  <button
                    key={ayah.number}
                    type="button"
                    onClick={() => onOpenAyahTafsir?.(ayah)}
                    title={`عرض تفسير الآية ${ayah.numberInSurah}`}
                    className={`inline text-right cursor-pointer rounded-lg px-1 py-0.5 transition-colors hover:bg-[var(--wird-surface-hover)] ${
                      isTargetAyah && isRangeStep
                        ? 'bg-[var(--wird-primary-soft)]'
                        : ''
                    }`}
                  >
                    {prefix && <span>{prefix}</span>}
                    <span className="whitespace-nowrap">
                      <span>{tail}</span>
                      {'\u00A0'}
                      <span className="ayah-number mx-1">{ayah.numberInSurah}</span>
                    </span>
                  </button>
                );
              })}
            </p>
          </div>
        )}

        {masteryFeedback && (
          <p role="alert" className="text-xs font-semibold text-amber-800 dark:text-[var(--wird-accent)]">
            {masteryFeedback}
          </p>
        )}

        {/* Primary CTA + Audio Listen */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handlePrimaryGuidedAction}
            className="min-h-11 px-4 py-2.5 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs whitespace-nowrap"
          >
            {guidedStep.kind === 'repeat_ayah' && <Plus className="w-4 h-4 shrink-0" />}
            {guidedStep.kind === 'conceal_test' &&
              (maskLevel === 0 && !concealLinkPreview && !isMaskingDisabled ? (
                <EyeOff className="w-4 h-4 shrink-0" />
              ) : (
                <Check className="w-4 h-4 shrink-0" />
              ))}
            {guidedStep.kind === 'link_and_master' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {guidedStep.kind === 'prepare_overview' && <BookOpen className="w-4 h-4 shrink-0" />}
            {guidedStep.kind === 'final_connect' && <Play className="w-4 h-4 shrink-0" />}
            <span>{guidedStep.primaryActionLabelAr}</span>
          </button>

          <button
            type="button"
            onClick={() => onPlayLinkRange(previewStartIdx, previewEndIdx)}
            disabled={!sessionAyahs.length}
            className={`min-h-11 px-3.5 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              isCumulativePlaying
                ? 'bg-[var(--wird-accent)] text-[var(--wird-accent-ink)] border-[var(--wird-accent)]'
                : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border-strong)] hover:border-[var(--wird-accent)]'
            }`}
          >
            {isCumulativePlaying ? (
              <Square className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Play className="w-3.5 h-3.5 shrink-0 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
            )}
            <span>
              {isCumulativePlaying
                ? 'إيقاف التلاوة'
                : isRangeStep
                  ? `استمع لمقطع الربط (${linkStartAyahNo}–${linkEndAyahNo})`
                  : `استمع للآية ${ayahNumbers[currentAyahIndex] ?? currentAyahIndex + 1}`}
            </span>
          </button>

          {!isCurrentRecallVerified && guidedStep.kind === 'repeat_ayah' && (
            <button
              type="button"
              onClick={onVerifyRecall}
              className="min-h-11 px-3.5 py-2.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-xs font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)] hover:border-[var(--wird-accent)] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>حفظتها — انتقل للربط فوراً</span>
            </button>
          )}
        </div>
      </div>

      {/* 4. Interactive Ayah & Block Progress Map */}
      <div className="space-y-1.5" aria-label="خريطة تقدم الآيات والمجموعات">
        <div className="flex items-center justify-between text-[11px] text-[var(--wird-muted)]">
          <span className="font-bold">خريطة آيات الورد (اضغط على أي آية للانتقال إليها):</span>
          <span>أخضر = مثبتة بالربط · ذهبي = تم تسميعها</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {blocks.map(block => {
            const blockIndices: number[] = [];
            for (let i = block.startIndex; i <= block.endIndex; i++) {
              blockIndices.push(i);
            }
            const showGroupHeader = blocks.length > 1;
            const isActiveBlock = currentAyahIndex >= block.startIndex && currentAyahIndex <= block.endIndex;

            return (
              <div
                key={block.id}
                className={`flex flex-wrap items-center gap-1.5 ${
                  showGroupHeader
                    ? `rounded-xl border px-2.5 py-2 ${
                        isActiveBlock
                          ? 'border-[var(--wird-border-gold)] bg-[var(--wird-surface)]'
                          : 'border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/55'
                      }`
                    : ''
                }`}
              >
                {showGroupHeader && (
                  <button
                    type="button"
                    onClick={() => onPlayLinkRange(block.startIndex, block.endIndex)}
                    aria-label={`استماع إلى ${block.labelAr}`}
                    title={`استماع لربط ${block.labelAr}`}
                    className="min-h-9 px-2.5 rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[10px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:border-[var(--wird-accent)] inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Play className="w-2.5 h-2.5 shrink-0" />
                    <span>{block.labelAr}</span>
                  </button>
                )}

                {blockIndices.map(idx => {
                  const ayahNo = ayahNumbers[idx] ?? idx + 1;
                  const isCurrent = idx === currentAyahIndex;
                  const isMastered = masteredSet.has(idx);
                  const isVerified = recallSet.has(idx);

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSelectAyahIndex(idx)}
                      aria-current={isCurrent ? 'step' : undefined}
                      aria-label={`آية ${ayahNo}${isMastered ? ' (مثبتة)' : isVerified ? ' (تم تسميعها)' : ''}`}
                      className={`min-h-10 min-w-10 px-2.5 rounded-xl border text-xs font-mono tabular-nums font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                        isCurrent
                          ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)] ring-2 ring-[var(--wird-accent)]/30'
                          : isMastered
                            ? 'bg-emerald-600/12 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-200 border-emerald-600/35'
                            : isVerified
                              ? 'bg-[var(--wird-accent-soft)] text-[var(--wird-text)] border-[var(--wird-border-gold)]'
                              : 'bg-[var(--wird-surface)] text-[var(--wird-muted)] border-[var(--wird-border)] hover:border-[var(--wird-accent)] hover:text-[var(--wird-text)]'
                      }`}
                    >
                      {isMastered && <Check className="w-3 h-3 shrink-0" />}
                      <span>{ayahNo}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
