import React from 'react';
import {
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
 * Practical, guided multi-method Cumulative Memorization Studio.
 * Supports 4 renowned Quran memorization methodologies:
 *  1. Classic Ayah-by-Ayah Linking (Al-Qasim)
 *  2. 3x3 Block Linking
 *  3. Page Halves / Thirds Merging
 *  4. Five Fortresses (Overview + Recall + Bridge)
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
      className="pt-3 border-t border-[var(--wird-border)] space-y-3.5"
    >
      {/* 1. Method Selector Row */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
            <span className="font-bold text-xs text-[var(--wird-text)]">
              اختر طريقة الحفظ التراكمي
            </span>
          </div>
          <span className="text-[11px] font-mono tabular-nums font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
            المتقنة: {masteredSet.size} / {sessionAyahs.length}
          </span>
        </div>

        <div
          role="group"
          aria-label="طرق الحفظ التراكمي المشهورة"
          className="grid grid-cols-2 lg:grid-cols-4 gap-1.5"
        >
          {CUMULATIVE_METHOD_PRESETS.map(preset => {
            const isSelected = preset.id === activeMethod;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectMethod(preset.id)}
                className={`min-h-11 px-3 py-2 rounded-xl border text-right transition-colors flex flex-col justify-center gap-0.5 ${
                  isSelected
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)] shadow-xs'
                    : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-border-gold)]'
                }`}
              >
                <span className="text-xs font-bold leading-snug">{preset.shortLabelAr}</span>
                <span
                  className={`text-[10px] leading-tight line-clamp-1 ${
                    isSelected ? 'text-white/80' : 'text-[var(--wird-muted)]'
                  }`}
                >
                  {preset.originAr}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--wird-muted)] bg-[var(--wird-surface-muted)]/60 rounded-xl px-3 py-2 border border-[var(--wird-border)]">
          <p className="leading-relaxed">
            <strong className="text-[var(--wird-text)]">{methodMeta.labelAr}: </strong>
            {methodMeta.summaryAr}
          </p>

          {methodMeta.usesWindowSelector && (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-pressed={progress.windowMode === 'from_start'}
                onClick={() => onChangeWindowMode('from_start')}
                className={`min-h-8 px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap ${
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
                className={`min-h-8 px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap ${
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
                  className="min-h-8 rounded-lg border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2 text-[11px] font-bold text-[var(--wird-text)]"
                >
                  {CUMULATIVE_WINDOW_SIZES.map(size => (
                    <option key={size} value={size}>{size} آيات</option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Guided Next Action Card ("خطوتك الآن") */}
      <div
        data-testid="cumulative-guided-step"
        data-step-kind={guidedStep.kind}
        className="rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface)] p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
              <span className="tabular-nums">
                خطوتك الآن ({guidedStep.stepNumber} / {guidedStep.totalSteps})
              </span>
              {linkRange.isBlockBoundary && currentAyahIndex > linkRange.startIndex && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{linkRange.labelAr}</span>
                </>
              )}
            </div>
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
              className="min-h-9 px-2.5 rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[11px] font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة تسميع الآية</span>
            </button>
          )}
        </div>

        {masteryFeedback && (
          <p role="alert" className="text-xs font-semibold text-amber-800 dark:text-[var(--wird-accent)]">
            {masteryFeedback}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {/* Primary Guided CTA */}
          <button
            type="button"
            onClick={handlePrimaryGuidedAction}
            className="min-h-11 px-4 py-2 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs whitespace-nowrap"
          >
            {guidedStep.kind === 'repeat_ayah' && <Plus className="w-4 h-4 shrink-0" />}
            {guidedStep.kind === 'conceal_test' && (maskLevel === 0 && !isMaskingDisabled ? <EyeOff className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />)}
            {guidedStep.kind === 'link_and_master' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {guidedStep.kind === 'prepare_overview' && <BookOpen className="w-4 h-4 shrink-0" />}
            {guidedStep.kind === 'final_connect' && <Play className="w-4 h-4 shrink-0" />}
            <span>{guidedStep.primaryActionLabelAr}</span>
          </button>

          {/* Method-aware Link Audio Playback */}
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
            {isCumulativePlaying ? <Square className="w-3.5 h-3.5 shrink-0" /> : <Link2 className="w-3.5 h-3.5 shrink-0 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />}
            <span>
              {isCumulativePlaying
                ? 'إيقاف صوت الربط'
                : guidedStep.kind === 'prepare_overview'
                  ? `استماع للمقطع كاملاً (${ayahNumbers[0] ?? 1}–${ayahNumbers[sessionAyahs.length - 1] ?? sessionAyahs.length})`
                  : `${linkRange.labelAr} (${linkStartAyahNo}–${linkEndAyahNo})`}
            </span>
          </button>

          {/* Direct Skip-to-Recall / Reveal helper so experienced memorizers are never slowed down */}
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
              <span>إظهار النص مؤقتاً</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Interactive Blocks & Ayahs Map */}
      <div className="space-y-2" aria-label="خريطة تقدم الآيات والمجموعات">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {blocks.map(block => {
            const blockIndices: number[] = [];
            for (let i = block.startIndex; i <= block.endIndex; i++) {
              blockIndices.push(i);
            }
            const blockMasteredCount = blockIndices.filter(i => masteredSet.has(i)).length;
            const isBlockComplete = blockMasteredCount === blockIndices.length;
            const isActiveBlock = currentAyahIndex >= block.startIndex && currentAyahIndex <= block.endIndex;

            return (
              <div
                key={block.id}
                className={`rounded-xl border p-2.5 space-y-2 ${
                  isActiveBlock
                    ? 'border-[var(--wird-border-gold)] bg-[var(--wird-surface)]'
                    : 'border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/55'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[var(--wird-text)]">
                    {block.labelAr}
                    <span className="text-[var(--wird-muted)] font-normal ms-1.5 tabular-nums">
                      (آية {ayahNumbers[block.startIndex]}–{ayahNumbers[block.endIndex]})
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        isBlockComplete
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-[var(--wird-muted)]'
                      }`}
                    >
                      {blockMasteredCount}/{blockIndices.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => onPlayLinkRange(block.startIndex, block.endIndex)}
                      aria-label={`استماع إلى ${block.labelAr}`}
                      title={`استماع إلى ${block.labelAr}`}
                      className="min-h-7 px-2 rounded-md border border-[var(--wird-border)] bg-[var(--wird-surface)] text-[10px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:border-[var(--wird-accent)] inline-flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      <span>ربط</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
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
                        className={`min-h-9 min-w-10 px-2.5 rounded-lg border text-xs font-mono tabular-nums font-bold inline-flex items-center justify-center gap-1 transition-colors ${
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
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
