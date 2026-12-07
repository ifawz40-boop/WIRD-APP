import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  HardDriveDownload,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Users,
  X
} from 'lucide-react';
import {
  computeSeerahBookProgress,
  searchSeerahItemsSync,
  type SeerahBookManifest,
  type SeerahOfflineTextStatus,
  type SeerahProgressState,
  type SeerahSearchItem
} from '../../services/seerahBookService';
import {
  seerahAudioDownloadManager,
  type SeerahAudioDownloadsSnapshot,
} from '../../services/seerahAudioDownloadManager';
import { WirdIslamicPattern } from '../brand/WirdPattern';

interface SeerahBookLandingProps {
  manifest: SeerahBookManifest;
  progressState: SeerahProgressState;
  searchIndex: SeerahSearchItem[] | null;
  downloadsSnapshot: SeerahAudioDownloadsSnapshot;
  offlineTextStatus?: SeerahOfflineTextStatus | null;
  isPreparingOfflineText?: boolean;
  onPrepareOfflineText?: () => void;
  onEnsureSearchIndex: () => void;
  onOpenChapter: (chapterId: string, sceneId?: string) => void;
  onToggleChapterRead: (chapterId: string) => void;
  onOpenCharacterDirectory: () => void;
  onOpenCharacter: (characterId: string) => void;
  onOpenDownloadsModal: () => void;
  onToast?: (message: string, type?: 'success' | 'info' | 'warn' | 'error') => void;
}

export const SeerahBookLanding: React.FC<SeerahBookLandingProps> = ({
  manifest,
  progressState,
  searchIndex,
  downloadsSnapshot,
  offlineTextStatus,
  isPreparingOfflineText = false,
  onPrepareOfflineText,
  onEnsureSearchIndex,
  onOpenChapter,
  onToggleChapterRead,
  onOpenCharacterDirectory,
  onOpenCharacter,
  onOpenDownloadsModal,
  onToast,
}) => {
  const [selectedEraId, setSelectedEraId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [batchSelectMode, setBatchSelectMode] = useState(false);
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);

  const downloadStatusByKey = useMemo(
    () => new Map(downloadsSnapshot.items.map((item) => [item.itemKey, item])),
    [downloadsSnapshot.items]
  );

  const toggleSelectChapterForAudio = (chapterId: string) => {
    setSelectedChapterIds((prev) =>
      prev.includes(chapterId) ? prev.filter((id) => id !== chapterId) : [...prev, chapterId]
    );
  };

  const visibleChapterIds = useMemo(() => {
    const visibleSecIds = new Set(
      manifest.sections
        .filter((s) => selectedEraId === 'all' || s.eraId === selectedEraId)
        .map((s) => s.id)
    );
    return manifest.chapters.filter((c) => visibleSecIds.has(c.sectionId)).map((c) => c.id);
  }, [manifest.chapters, manifest.sections, selectedEraId]);

  const handleBatchDownloadSelected = () => {
    if (selectedChapterIds.length === 0) return;
    const count = seerahAudioDownloadManager.enqueueChapters(selectedChapterIds, manifest, 'manual');
    setSelectedChapterIds([]);
    setBatchSelectMode(false);
    onToast?.(
      count > 0
        ? `تمت إضافة ${count} فصل إلى قائمة التنزيلات الصوتية.`
        : 'الفصول المحددة مضافة بالفعل إلى قائمة التنزيلات.',
      'success'
    );
    onOpenDownloadsModal();
  };

  const summary = useMemo(
    () => computeSeerahBookProgress(progressState, manifest),
    [progressState, manifest]
  );

  const completedSet = useMemo(
    () => new Set(progressState.completedChapterIds),
    [progressState.completedChapterIds]
  );

  const resumeChapter = useMemo(() => {
    if (progressState.lastPosition) {
      const exact = manifest.chapters.find(
        (c) => c.id === progressState.lastPosition?.chapterId
      );
      if (exact) return exact;
    }
    // Next unread chapter, or Chapter 1
    return manifest.chapters.find((c) => !completedSet.has(c.id)) || manifest.chapters[0];
  }, [manifest.chapters, progressState.lastPosition, completedSet]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim() || searchQuery.trim().length < 2) return null;
    if (!searchIndex) return [];
    return searchSeerahItemsSync(searchQuery, searchIndex, 'all');
  }, [searchQuery, searchIndex]);

  const visibleEras = useMemo(
    () =>
      selectedEraId === 'all'
        ? manifest.eras
        : manifest.eras.filter((e) => e.id === selectedEraId),
    [manifest.eras, selectedEraId]
  );

  return (
    <div id="seerah-book-landing" className="max-w-5xl mx-auto space-y-6">
      {/* 1. Calm Digital Book Hero & Progress */}
      <section
        aria-labelledby="seerah-book-hero-title"
        className="wird-hero-surface relative p-5 sm:p-6 md:p-7 overflow-hidden"
      >
        <WirdIslamicPattern opacity={0.05} variant="gold" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 wird-section-badge">
              <BookOpen className="w-3.5 h-3.5" />
              <span>
                كتاب السيرة النبوية الشريفة · {manifest.totalSections} قسماً · {manifest.totalChapters} فصلاً متصلاً
              </span>
            </div>

            <h1
              id="seerah-book-hero-title"
              className="text-2xl sm:text-3xl font-extrabold font-quran text-[#F5F1E8] leading-snug"
            >
              {manifest.title}
            </h1>

            <p className="text-xs sm:text-sm text-[#F2EDE2]/90 leading-relaxed">
              {manifest.subtitle}. قراءة سردية عربية هادئة وموثقة تجمع دقة التحقيق التاريخي وحفظ الآيات والأحاديث بنصها الحرفي.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center">
            {resumeChapter && (
              <button
                type="button"
                onClick={() =>
                  onOpenChapter(
                    resumeChapter.id,
                    progressState.lastPosition?.chapterId === resumeChapter.id
                      ? progressState.lastPosition.sceneId
                      : undefined
                  )
                }
                className="wird-btn-accent min-h-11 px-4 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-2"
              >
                <BookOpen className="w-4 h-4" />
                <span>
                  {progressState.lastPosition
                    ? `متابعة القراءة: ${resumeChapter.title}`
                    : `ابدأ الرحلة: ${resumeChapter.title}`}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Slim Progress & Offline Book Readiness Bar */}
        <div className="relative z-10 mt-5 pt-4 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-[#F2EDE2]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span>
              تقدمك في قراءة السيرة:{' '}
              <strong className="font-mono">
                {summary.completedCount} من {summary.totalCount} فصلاً ({summary.percent}%)
              </strong>
            </span>
            {offlineTextStatus && (
              offlineTextStatus.isFullyCached ? (
                <span
                  data-testid="seerah-landing-offline-ready"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-300/35 text-emerald-100 text-[11px] font-bold tabular-nums"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    متاح بالكامل بدون إنترنت ({offlineTextStatus.cachedCount}/{offlineTextStatus.totalCount})
                  </span>
                </span>
              ) : onPrepareOfflineText ? (
                <button
                  type="button"
                  disabled={isPreparingOfflineText}
                  onClick={onPrepareOfflineText}
                  data-testid="seerah-landing-prepare-offline"
                  className="inline-flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-[#F5F1E8] text-xs font-bold transition-colors disabled:opacity-60 tabular-nums"
                >
                  {isPreparingOfflineText ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>جارٍ تجهيز السيرة أوفلاين ({offlineTextStatus.percent}%)</span>
                    </>
                  ) : (
                    <>
                      <HardDriveDownload className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        حفظ كتاب السيرة بدون إنترنت ({offlineTextStatus.cachedCount}/{offlineTextStatus.totalCount})
                      </span>
                    </>
                  )}
                </button>
              ) : null
            )}
          </div>
          <div
            role="progressbar"
            aria-label="نسبة الفصول المقروءة في كتاب السيرة النبوية"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={summary.percent}
            className="w-full sm:w-56 h-1.5 rounded-full bg-white/15 overflow-hidden shrink-0"
          >
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#F6D78B] to-[#C59B27] transition-all duration-300"
              style={{ width: `${summary.percent}%` }}
            />
          </div>
        </div>
      </section>

      {/* 2. Unified Compact Search, Era Filter & Character Directory Toolbar */}
      <div
        data-testid="seerah-top-toolbar"
        className="wird-card p-3.5 sm:p-4 flex flex-col xl:flex-row xl:items-center gap-2.5"
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--wird-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="ابحث في فصول وشخصيات السيرة النبوية"
              value={searchQuery}
              onFocus={onEnsureSearchIndex}
              onChange={(e) => {
                onEnsureSearchIndex();
                setSearchQuery(e.target.value);
              }}
              placeholder="ابحث عن حدث، غزوة، فصل، أو شخصية..."
              className="w-full min-h-11 pr-10 pl-8 py-2 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-xs sm:text-sm text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="مسح البحث"
                onClick={() => setSearchQuery('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 min-h-9 min-w-9 flex items-center justify-center text-[var(--wird-muted)] hover:text-[var(--wird-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            aria-label="تصفية حسب العصر التاريخي"
            value={selectedEraId}
            onChange={(e) => setSelectedEraId(e.target.value)}
            className="min-h-11 w-full sm:w-auto max-w-full min-w-0 shrink-0 px-3 py-2 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-xs font-bold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
          >
            <option value="all">جميع العصور ({manifest.totalEras})</option>
            {manifest.eras.map((era) => (
              <option key={era.id} value={era.id}>
                {era.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 xl:flex xl:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCharacterDirectory}
            className="min-h-11 px-3 py-2 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] hover:border-[var(--wird-border-gold)] text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>دليل الشخصيات ({manifest.totalCharacters})</span>
          </button>

          <button
            type="button"
            aria-pressed={batchSelectMode}
            onClick={() => {
              setBatchSelectMode((v) => !v);
              if (batchSelectMode) setSelectedChapterIds([]);
            }}
            className={`min-h-11 px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              batchSelectMode
                ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] hover:border-[var(--wird-border-gold)] text-[var(--wird-text)]'
            }`}
          >
            <Download className="w-4 h-4 shrink-0 text-[var(--wird-accent)]" />
            <span>{batchSelectMode ? 'إنهاء تحديد الفصول' : 'تحميل عدة فصول'}</span>
          </button>

          <button
            type="button"
            data-testid="seerah-open-downloads-btn"
            onClick={onOpenDownloadsModal}
            className="min-h-11 px-3 py-2 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] hover:border-[var(--wird-border-gold)] text-xs font-bold text-[var(--wird-text)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-4 h-4 shrink-0 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
            <span>قائمة التنزيلات</span>
            {(downloadsSnapshot.activeCount > 0 ||
              downloadsSnapshot.completedCount > 0 ||
              downloadsSnapshot.errorCount > 0) && (
              <span className="px-1.5 py-0.5 rounded-md bg-[var(--wird-accent-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-mono text-[10px]">
                {downloadsSnapshot.activeCount > 0
                  ? `جارٍ ${downloadsSnapshot.activeCount}`
                  : downloadsSnapshot.errorCount > 0
                    ? `يعاد ${downloadsSnapshot.errorCount}`
                    : downloadsSnapshot.completedCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Live Sequential Audio Downloads Mini-Banner */}
      {(downloadsSnapshot.activeCount > 0 || downloadsSnapshot.errorCount > 0) && (() => {
        const activeItem =
          downloadsSnapshot.items.find(
            (i) => i.status === 'downloading' || i.status === 'retrying'
          ) ||
          downloadsSnapshot.items.find((i) => i.status === 'queued') ||
          downloadsSnapshot.items.find((i) => i.status === 'error');
        const activePct =
          activeItem && activeItem.totalSegments > 0
            ? Math.min(100, Math.round((activeItem.completedSegments / activeItem.totalSegments) * 100))
            : 0;
        return (
          <div
            data-testid="seerah-live-downloads-banner"
            className="wird-card p-3.5 sm:p-4 border border-[var(--wird-border-gold)]/65 bg-[var(--wird-accent-soft)]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 font-bold text-[var(--wird-text)]">
                {activeItem?.status === 'retrying' ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-600 dark:text-amber-300 shrink-0" />
                ) : activeItem?.status === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0" />
                ) : (
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--wird-accent)] shrink-0" />
                )}
                <span className="truncate">
                  {activeItem
                    ? `${activeItem.status === 'retrying' ? 'إعادة محاولة تلقائية:' : activeItem.status === 'error' ? 'بانتظار إعادة المحاولة:' : 'جارٍ التنزيل بالترتيب:'} ${activeItem.titleAr}`
                    : 'جارٍ التنزيل الصوتي بالترتيب…'}
                </span>
                {downloadsSnapshot.activeCount > 1 && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--wird-surface)] border border-[var(--wird-border)] text-[10px] font-mono text-[var(--wird-muted)]">
                    +{downloadsSnapshot.activeCount - 1} في الانتظار
                  </span>
                )}
              </div>
              {activeItem && activeItem.totalSegments > 0 && (
                <div className="flex items-center gap-2.5">
                  <div className="flex-1 h-1.5 rounded-full bg-[var(--wird-border)] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        activeItem.status === 'retrying'
                          ? 'bg-amber-500'
                          : 'bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)]'
                      }`}
                      style={{ width: `${activePct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-[var(--wird-muted)] tabular-nums shrink-0">
                    {activeItem.completedSegments}/{activeItem.totalSegments} ({activePct}%)
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenDownloadsModal}
              className="min-h-11 px-3.5 py-2 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>عرض تقدم التنزيلات</span>
            </button>
          </div>
        );
      })()}

      {/* Multi-Chapter Audio Batch Selection Bar */}
      {batchSelectMode && (
        <section
          aria-label="شريط التحميل الصوتي الجماعي للفصول"
          className="wird-card p-4 border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)]/35 dark:bg-[var(--wird-surface)] flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="space-y-0.5">
            <div className="font-bold text-[var(--wird-text)]">
              تم تحديد {selectedChapterIds.length} فصل للتحميل الصوتي بدون إنترنت
            </div>
            <p className="text-[11px] text-[var(--wird-muted)]">
              اختر الفصول التي ترغب بسماعها لاحقاً دون الحاجة للدخول إلى كل فصل على حدة.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedChapterIds(visibleChapterIds)}
              className="min-h-11 px-3 py-2 rounded-xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-text)] font-bold whitespace-nowrap"
            >
              تحديد الفصول المعروضة ({visibleChapterIds.length})
            </button>
            {selectedChapterIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedChapterIds([])}
                className="min-h-11 px-3 py-2 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-[var(--wird-muted)] font-bold whitespace-nowrap"
              >
                مسح التحديد
              </button>
            )}
            <button
              type="button"
              disabled={selectedChapterIds.length === 0}
              onClick={handleBatchDownloadSelected}
              className="wird-btn-primary min-h-11 px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>تحميل الفصول المحددة ({selectedChapterIds.length})</span>
            </button>
          </div>
        </section>
      )}

      {/* Instant Search Results Panel */}
      {searchResults !== null && (
        <section className="wird-card p-5 sm:p-6 space-y-3" aria-label="نتائج البحث في السيرة">
          <div className="flex items-center justify-between text-xs text-[var(--wird-muted)]">
            <span>
              نتائج البحث عن «<strong className="text-[var(--wird-text)]">{searchQuery}</strong>»:{' '}
              <strong className="font-mono">{searchResults.length}</strong>
            </span>
          </div>

          {searchResults.length === 0 ? (
            <p className="text-xs text-[var(--wird-muted)] py-4 text-center">
              لم يُعثر على نتائج مطابقة. جرّب كلمة أخرى.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto pl-1">
              {searchResults.map((hit) => (
                <button
                  key={`${hit.kind}:${hit.id}`}
                  type="button"
                  onClick={() =>
                    hit.kind === 'chapter'
                      ? onOpenChapter(hit.id)
                      : onOpenCharacter(hit.id)
                  }
                  className="p-4 rounded-xl bg-[var(--wird-surface-muted)] hover:border-[var(--wird-border-gold)] border border-[var(--wird-border)] text-right space-y-1 transition-all"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[var(--wird-accent)]">
                      {hit.kind === 'chapter' ? `الفصل ${hit.order}` : 'شخصية تاريخية'}
                    </span>
                    <span className="text-[var(--wird-muted)]">{hit.periodLabel}</span>
                  </div>
                  <div className="text-sm font-bold font-quran text-[var(--wird-text)]">
                    {hit.title}
                  </div>
                  <p className="text-xs text-[var(--wird-muted)] line-clamp-2">{hit.preview}</p>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. Chronological Eras -> Sections -> Chapters */}
      <div className="space-y-8">
        {visibleEras.map((era) => {
          const eraSections = manifest.sections.filter((s) => s.eraId === era.id);
          return (
            <section key={era.id} className="space-y-4">
              <div className="px-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg sm:text-xl font-extrabold font-quran text-[var(--wird-primary)] dark:text-[var(--wird-accent)] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[var(--wird-accent)]" />
                    <span>{era.title}</span>
                  </h2>
                  <span className="text-xs font-mono text-[var(--wird-muted)]">
                    {era.periodLabel}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[var(--wird-muted)] leading-relaxed">
                  {era.summary}
                </p>
              </div>

              <div className="space-y-5">
                {eraSections.map((sec) => {
                  const secChapters = manifest.chapters.filter(
                    (c) => c.sectionId === sec.id
                  );
                  const secProg = summary.bySection[sec.id] || {
                    completed: 0,
                    total: secChapters.length,
                    percent: 0,
                  };

                  return (
                    <div key={sec.id} className="wird-card p-5 sm:p-6 space-y-4">
                      <div className="pb-3 border-b border-[var(--wird-border)] flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 max-w-2xl">
                          <div className="text-[11px] font-bold text-[var(--wird-accent)]">
                            القسم {sec.order} · {sec.periodLabel}
                          </div>
                          <h3 className="text-base sm:text-lg font-bold font-quran text-[var(--wird-text)]">
                            {sec.title}
                          </h3>
                          <p className="text-xs text-[var(--wird-muted)] leading-relaxed">
                            {sec.summary}
                          </p>
                        </div>

                        <span className="text-xs font-mono font-bold tabular-nums text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0">
                          {secProg.completed} / {secProg.total} مكتمل
                        </span>
                      </div>

                      <div className="divide-y divide-[var(--wird-border)]/70">
                        {secChapters.map((ch) => {
                          const isDone = completedSet.has(ch.id);
                          const isLastRead =
                            progressState.lastPosition?.chapterId === ch.id;
                          const dlItem = downloadStatusByKey.get(`chapter:${ch.id}`);
                          const isAudioSelected = selectedChapterIds.includes(ch.id);

                          return (
                            <div
                              key={ch.id}
                              className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                {batchSelectMode && (
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={isAudioSelected}
                                    aria-label={`تحديد الفصل ${ch.order}: ${ch.title} للتحميل الصوتي`}
                                    onClick={() => toggleSelectChapterForAudio(ch.id)}
                                    className={`mt-1 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${
                                      isAudioSelected
                                        ? 'bg-[var(--wird-primary)] border-[var(--wird-primary)] text-white'
                                        : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border-strong)]'
                                    }`}
                                  >
                                    {isAudioSelected && <Check className="w-3.5 h-3.5" />}
                                  </button>
                                )}

                                <div className="space-y-1 min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                    <span className="font-mono font-bold text-[var(--wird-accent)]">
                                      الفصل {ch.order}
                                    </span>
                                    <span className="text-[var(--wird-muted)]">·</span>
                                    <span className="text-[var(--wird-muted)]">
                                      {ch.periodLabel}
                                    </span>
                                    <span className="text-[var(--wird-muted)]">·</span>
                                    <span className="inline-flex items-center gap-1 text-[var(--wird-muted)]">
                                      <Clock className="w-3 h-3" />
                                      <span>{ch.estimatedReadingMinutes} د</span>
                                    </span>
                                    {isLastRead && (
                                      <span className="px-2 py-0.5 rounded-full bg-[var(--wird-primary)]/15 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-bold">
                                        آخر موضع قراءة
                                      </span>
                                    )}
                                    {dlItem?.status === 'completed' && (
                                      <span className="px-2 py-0.5 rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-bold">
                                        محمّل صوتياً
                                      </span>
                                    )}
                                    {dlItem &&
                                      (dlItem.status === 'downloading' ||
                                        dlItem.status === 'retrying' ||
                                        dlItem.status === 'queued') && (
                                        <span
                                          className={`px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1 ${
                                            dlItem.status === 'retrying'
                                              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                              : 'bg-[var(--wird-accent-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                                          }`}
                                        >
                                          {dlItem.status === 'retrying' ? (
                                            <RefreshCw className="w-3 h-3 animate-spin" />
                                          ) : (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          )}
                                          <span>
                                            {dlItem.status === 'retrying'
                                              ? 'إعادة محاولة تلقائية…'
                                              : dlItem.status === 'downloading' && dlItem.totalSegments > 0
                                                ? `جارٍ التحميل ${Math.round((dlItem.completedSegments / dlItem.totalSegments) * 100)}%`
                                                : 'في قائمة التنزيل بالترتيب'}
                                          </span>
                                        </span>
                                      )}
                                    {dlItem?.status === 'error' && (
                                      <span className="px-2 py-0.5 rounded-full bg-rose-600/15 text-rose-700 dark:text-rose-300 font-bold inline-flex items-center gap-1">
                                        <AlertCircle className="w-3 h-3" />
                                        <span>سيُعاد تلقائياً</span>
                                      </span>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      batchSelectMode
                                        ? toggleSelectChapterForAudio(ch.id)
                                        : onOpenChapter(ch.id)
                                    }
                                    className="text-right group block w-full min-h-11 py-1"
                                  >
                                    <h4 className="text-sm sm:text-base font-bold font-quran text-[var(--wird-text)] group-hover:text-[var(--wird-primary)] dark:group-hover:text-[var(--wird-accent)] transition-colors">
                                      {ch.title}
                                    </h4>
                                    <p className="text-xs text-[var(--wird-muted)] leading-relaxed">
                                      {ch.subtitle}
                                    </p>
                                  </button>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto justify-end sm:self-center">
                                {!batchSelectMode && (
                                  <button
                                    type="button"
                                    aria-label={
                                      dlItem?.status === 'completed'
                                        ? `الصوت محمّل لـ ${ch.title}`
                                        : dlItem?.status === 'downloading' ||
                                            dlItem?.status === 'retrying' ||
                                            dlItem?.status === 'queued'
                                          ? `عرض تقدم تحميل ${ch.title}`
                                          : `تحميل صوت الفصل ${ch.order}: ${ch.title}`
                                    }
                                    title={
                                      dlItem?.status === 'completed'
                                        ? 'الصوت محمّل بدون إنترنت (اضغط لفتح قائمة التنزيلات)'
                                        : dlItem?.status === 'downloading' ||
                                            dlItem?.status === 'retrying' ||
                                            dlItem?.status === 'queued'
                                          ? 'عرض تقدم التحميل في قائمة التنزيلات'
                                          : 'تحميل الفصل صوتياً للعمل بدون إنترنت'
                                    }
                                    onClick={() => {
                                      if (
                                        dlItem &&
                                        (dlItem.status === 'completed' ||
                                          dlItem.status === 'downloading' ||
                                          dlItem.status === 'retrying' ||
                                          dlItem.status === 'queued')
                                      ) {
                                        onOpenDownloadsModal();
                                      } else {
                                        seerahAudioDownloadManager.enqueueChapters([ch.id], manifest, 'manual');
                                        onToast?.(`تمت إضافة «${ch.title}» إلى قائمة التنزيلات بالترتيب.`, 'info');
                                        onOpenDownloadsModal();
                                      }
                                    }}
                                    className={`min-h-11 min-w-11 px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                                      dlItem?.status === 'completed'
                                        ? 'bg-emerald-600/15 border-emerald-600/40 text-emerald-800 dark:text-emerald-300'
                                        : dlItem?.status === 'retrying'
                                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                                          : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-[var(--wird-text)] hover:border-[var(--wird-accent)]'
                                    }`}
                                  >
                                    {dlItem?.status === 'completed' ? (
                                      <CheckCircle2 className="w-4 h-4" />
                                    ) : dlItem?.status === 'retrying' ? (
                                      <RefreshCw className="w-4 h-4 animate-spin" />
                                    ) : dlItem?.status === 'downloading' || dlItem?.status === 'queued' ? (
                                      <Loader2 className="w-4 h-4 animate-spin text-[var(--wird-accent)]" />
                                    ) : (
                                      <Download className="w-4 h-4" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-pressed={isDone}
                                  aria-label={
                                    isDone
                                      ? `إلغاء تحديد ${ch.title} كمقروء`
                                      : `تحديد ${ch.title} كمقروء`
                                  }
                                  onClick={() => onToggleChapterRead(ch.id)}
                                  className={`min-h-11 px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                                    isDone
                                      ? 'bg-emerald-600/15 border-emerald-600/40 text-emerald-800 dark:text-emerald-300'
                                      : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
                                  }`}
                                >
                                  {isDone ? (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>مقروء</span>
                                    </>
                                  ) : (
                                    <>
                                      <Circle className="w-3.5 h-3.5" />
                                      <span>غير مقروء</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onOpenChapter(ch.id)}
                                  className="min-h-11 flex-1 sm:flex-initial justify-center px-4 py-1.5 rounded-xl bg-[var(--wird-primary)] text-white text-xs font-bold inline-flex items-center gap-1.5"
                                >
                                  <BookOpen className="w-3.5 h-3.5 text-[var(--wird-accent)]" />
                                  <span>اقرأ الفصل</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
