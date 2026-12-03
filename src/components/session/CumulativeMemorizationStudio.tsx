import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  HelpCircle,
  Layers,
  Link2,
  Play,
  Plus,
  RotateCcw,
  Square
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
  type CumulativeWindowSize
} from '../../services/cumulativeLinkingService';

interface CumulativeMemorizationStudioProps {
  sessionAyahs: Ayah[];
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
}

/**
 * Streamlined, intuitive Cumulative & Systematic Linking Studio.
 * Guides the learner through a clear 3-step loop per ayah:
 *   1. Repeat & familiarize -> 2. Recall from memory -> 3. Link & lock mastery
 */
export const CumulativeMemorizationStudio: React.FC<CumulativeMemorizationStudioProps> = ({
  sessionAyahs,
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
  onPlayLinkRange
}) => {
  const [showMethodGuide, setShowMethodGuide] = useState(false);

  const activeMethod = normalizeCumulativeMethod(progress.method);
  const methodMeta = getCumulativeMethodMeta(activeMethod);
  const ayahNumbers = sessionAyahs.map(a => a.numberInSurah);

  const blocks = buildCumulativeBlocks(sessionAyahs.length, activeMethod);
  const linkRange = getRecommendedLinkRange({
    method: activeMethod,
    currentIndex: currentAyahIndex,
    totalAyahs: sessionAyahs.length,
    windowMode: progress.windowMode,
    windowSize: progress.windowSize
  });
  const guidedStep = getNextGuidedCumulativeStep({
    state: progress,
    currentIndex: currentAyahIndex,
    totalAyahs: sessionAyahs.length,
    repeatCount,
    targetRepeats,
    maskLevel,
    ayahNumbers
  });

  const masteredSet = new Set(progress.masteredIndices);
  const recallSet = new Set(progress.recallVerifiedIndices);
  const isCurrentRecallVerified = recallSet.has(currentAyahIndex);
  const isCurrentMastered = masteredSet.has(currentAyahIndex);

  const linkStartAyahNo = ayahNumbers[linkRange.startIndex] ?? linkRange.startIndex + 1;
  const linkEndAyahNo = ayahNumbers[linkRange.endIndex] ?? currentAyahIndex + 1;
  const masteryPct = sessionAyahs.length > 0 ? Math.round((masteredSet.size / sessionAyahs.length) * 100) : 0;

  // Determine the 3 clear visual stages for the current ayah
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
      ? [{ id: 0, label: 'التهيئة بالنظر', done: Boolean(progress.overviewCompleted) || isCurrentRecallVerified || isCurrentMastered }]
      : []),
    { id: 1, label: 'كرّر الآية', done: activeStageIndex > 1 || isCurrentRecallVerified || isCurrentMastered },
    { id: 2, label: 'سمّع غيباً', done: isCurrentRecallVerified || isCurrentMastered },
    { id: 3, label: 'اربط وثبّت', done: isCurrentMastered || guidedStep.kind === 'final_connect' }
  ];

  // Visual chain of ayahs in the current cumulative link range (capped visually if long)
  const linkChainAyahs: number[] = [];
  for (let i = linkRange.startIndex; i <= linkRange.endIndex; i++) {
    linkChainAyahs.push(ayahNumbers[i] ?? i + 1);
  }
  const compactLinkChain =
    linkChainAyahs.length > 6
      ? [linkChainAyahs[0], linkChainAyahs[1], -1, linkChainAyahs[linkChainAyahs.length - 2], linkChainAyahs[linkChainAyahs.length - 1]]
      : linkChainAyahs;

  const handlePrimaryGuidedAction = () => {
    switch (guidedStep.kind) {
      case 'prepare_overview':
        onCompleteOverview();
        return;
      case 'repeat_ayah':
        onIncrementRepeat();
        return;
      case 'conceal_test':
        if (maskLevel === 0 && !isMaskingDisabled) {
          onApplyMaskLevel(4);
        } else {
          onVerifyRecall();
        }
        return;
      case 'link_and_master':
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
      className="pt-3 border-t border-[var(--wird-border)] space-y-3"
    >
      {/* 1. Compact Header: Method Selector + Guide Toggle + Mastery Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--wird-text)]">
            <Layers className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
            <label htmlFor="cumulative-method-select" className="whitespace-nowrap">
              المنهجية:
            </label>
          </div>

          <select
            id="cumulative-method-select"
            aria-label="اختيار طريقة الحفظ التراكمي"
            value={activeMethod}
            onChange={event => onSelectMethod(event.target.value as CumulativeMemorizationMethod)}
            className="min-h-10 rounded-xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-3 text-xs font-bold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
          >
            {CUMULATIVE_METHOD_PRESETS.map(preset => (
              <option key={preset.id} value={preset.id}>
                {preset.shortLabelAr}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-expanded={showMethodGuide}
            onClick={() => setShowMethodGuide(open => !open)}
            className="min-h-10 px-2.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[11px] font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)] hover:border-[var(--wird-accent)] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" />
            <span>كيف تعمل؟</span>
            <ChevronDown className={`w-3 h-3 transition-transform ${showMethodGuide ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono tabular-nums font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
            المتقنة: {masteredSet.size} / {sessionAyahs.length}
          </span>
          <div className="w-16 h-1.5 rounded-full bg-[var(--wird-border)] overflow-hidden hidden sm:block" aria-hidden="true">
            <div
              className="h-full rounded-full bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)] transition-all duration-300"
              style={{ width: `${masteryPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Optional Collapsible Method Guide & Window Range Controls */}
      {showMethodGuide && (
        <div className="rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/75 p-3 space-y-2.5 text-xs">
          <div className="space-y-1">
            <p className="font-bold text-[var(--wird-text)]">
              {methodMeta.labelAr}
              <span className="text-[11px] font-normal text-[var(--wird-muted)] ms-1.5">({methodMeta.originAr})</span>
            </p>
            <p className="text-[11px] text-[var(--wird-muted)] leading-relaxed">{methodMeta.summaryAr}</p>
          </div>

          {methodMeta.usesWindowSelector && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--wird-border)]">
              <span className="text-[11px] font-bold text-[var(--wird-text)]">نطاق الربط:</span>
              <button
                type="button"
                aria-pressed={progress.windowMode === 'from_start'}
                onClick={() => onChangeWindowMode('from_start')}
                className={`min-h-9 px-2.5 rounded-lg border text-[11px] font-bold whitespace-nowrap ${
                  progress.windowMode === 'from_start'
                    ? 'bg-[var(--wird-primary-soft)] border-[var(--wird-primary)] dark:border-[var(--wird-accent)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                    : 'bg-[var(--wird-surface)] border-[var(--wird-border)] text-[var(--wird-muted)]'
                }`}
              >
                من أول الورد
              </button>
              <button
                type="button"
                aria-pressed={progress.windowMode === 'last_n'}
                onClick={() => onChangeWindowMode('last_n')}
                className={`min-h-9 px-2.5 rounded-lg border text-[11px] font-bold whitespace-nowrap ${
                  progress.windowMode === 'last_n'
                    ? 'bg-[var(--wird-primary-soft)] border-[var(--wird-primary)] dark:border-[var(--wird-accent)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                    : 'bg-[var(--wird-surface)] border-[var(--wird-border)] text-[var(--wird-muted)]'
                }`}
              >
                آخر {progress.windowSize} آيات
              </button>
              {progress.windowMode === 'last_n' && (
                <select
                  aria-label="عدد آيات نافذة الربط التراكمي"
                  value={progress.windowSize}
                  onChange={event => onChangeWindowSize(Number(event.target.value) as CumulativeWindowSize)}
                  className="min-h-9 rounded-lg border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2 text-[11px] font-bold text-[var(--wird-text)]"
                >
                  {CUMULATIVE_WINDOW_SIZES.map(size => (
                    <option key={size} value={size}>{size} آيات</option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. Clear 3-Step Visual Stepper */}
      <ol
        aria-label="مراحل حفظ الآية الحالية"
        className="grid grid-cols-3 sm:flex sm:items-center gap-1.5 rounded-xl bg-[var(--wird-surface-muted)] p-1.5 border border-[var(--wird-border)]"
      >
        {stages.map((stage, idx) => {
          const isActive = stage.id === activeStageIndex && !isCurrentMastered && guidedStep.kind !== 'final_connect';
          return (
            <li
              key={stage.id}
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors ${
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

      {/* 3. Focused Action Card ("خطوتك الآن") */}
      <div
        data-testid="cumulative-guided-step"
        data-step-kind={guidedStep.kind}
        className="rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface)] p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <h4 className="text-sm font-bold text-[var(--wird-text)]">
              {guidedStep.titleAr}
            </h4>
            <p className="text-xs text-[var(--wird-muted)] leading-relaxed">
              {guidedStep.instructionAr}
            </p>
          </div>

          {isCurrentMastered && (
            <button
              type="button"
              onClick={onResetCurrentAyah}
              className="min-h-10 px-2.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[11px] font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة التسميع</span>
            </button>
          )}
        </div>

        {/* Visual Linking Chain (shows the actual ayah-to-ayah connection clearly) */}
        {linkChainAyahs.length > 1 && (
          <div
            aria-label="سلسلة الربط التراكمي الحالية"
            className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[var(--wird-surface-muted)]/75 border border-[var(--wird-border)] px-3 py-2 text-[11px]"
          >
            <span className="font-bold text-[var(--wird-muted)] inline-flex items-center gap-1">
              <Link2 className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              <span>سلسلة الربط:</span>
            </span>
            {compactLinkChain.map((num, idx) =>
              num === -1 ? (
                <span key={`gap-${idx}`} className="text-[var(--wird-muted)] font-bold px-0.5">
                  …
                </span>
              ) : (
                <React.Fragment key={`chain-${num}-${idx}`}>
                  <span
                    className={`px-2 py-0.5 rounded-md font-mono tabular-nums font-bold ${
                      num === ayahNumbers[currentAyahIndex]
                        ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)]'
                        : 'bg-[var(--wird-surface)] text-[var(--wird-text)] border border-[var(--wird-border)]'
                    }`}
                  >
                    آية {num}
                  </span>
                  {idx < compactLinkChain.length - 1 && (
                    <ArrowLeft className="w-3 h-3 text-[var(--wird-muted)] shrink-0" aria-hidden="true" />
                  )}
                </React.Fragment>
              )
            )}
          </div>
        )}

        {masteryFeedback && (
          <p role="alert" className="text-xs font-semibold text-amber-800 dark:text-[var(--wird-accent)]">
            {masteryFeedback}
          </p>
        )}

        {/* Clear, uncluttered action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrimaryGuidedAction}
            className="min-h-11 px-4 py-2 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs whitespace-nowrap"
          >
            {guidedStep.kind === 'repeat_ayah' && <Plus className="w-4 h-4 shrink-0" />}
            {guidedStep.kind === 'conceal_test' &&
              (maskLevel === 0 && !isMaskingDisabled ? (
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
            onClick={() => onPlayLinkRange(guidedStep.linkStartIndex, guidedStep.linkEndIndex)}
            disabled={!sessionAyahs.length}
            className={`min-h-11 px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              isCumulativePlaying
                ? 'bg-[var(--wird-accent)] text-[var(--wird-accent-ink)] border-[var(--wird-accent)]'
                : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border-strong)] hover:border-[var(--wird-accent)]'
            }`}
          >
            {isCumulativePlaying ? (
              <Square className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Link2 className="w-3.5 h-3.5 shrink-0 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
            )}
            <span>
              {isCumulativePlaying
                ? 'إيقاف صوت الربط'
                : guidedStep.kind === 'prepare_overview'
                  ? `استماع للمقطع (${ayahNumbers[0] ?? 1}–${ayahNumbers[sessionAyahs.length - 1] ?? sessionAyahs.length})`
                  : `استماع للربط (${linkStartAyahNo}–${linkEndAyahNo})`}
            </span>
          </button>

          {!isCurrentRecallVerified && guidedStep.kind === 'repeat_ayah' && (
            <button
              type="button"
              onClick={onVerifyRecall}
              className="min-h-11 px-3 py-2 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-xs font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)] hover:border-[var(--wird-accent)] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>سمّعتها غيباً مباشرة</span>
            </button>
          )}

          {!isMaskingDisabled && maskLevel > 0 && (
            <button
              type="button"
              onClick={() => onApplyMaskLevel(0)}
              className="min-h-11 px-3 py-2 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-xs font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>إظهار النص</span>
            </button>
          )}
        </div>
      </div>

      {/* 4. Clean Compact Ayah Progress Strip */}
      <div className="space-y-1.5" aria-label="خريطة تقدم الآيات والمجموعات">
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
                    className="min-h-8 px-2 rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[10px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:border-[var(--wird-accent)] inline-flex items-center gap-1 whitespace-nowrap"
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
                      className={`min-h-9 min-w-9 px-2.5 rounded-lg border text-xs font-mono tabular-nums font-bold inline-flex items-center justify-center gap-1 transition-colors ${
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
