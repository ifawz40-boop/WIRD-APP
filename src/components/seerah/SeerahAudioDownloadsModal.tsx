import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  HardDriveDownload,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  seerahAudioDownloadManager,
  type SeerahAudioDownloadsSnapshot,
} from '../../services/seerahAudioDownloadManager';
import { setSeerahAutoCacheOnPlay } from '../../services/seerahAudioNarratorService';
import type {
  SeerahBookManifest,
  SeerahOfflineTextStatus,
} from '../../services/seerahBookService';

interface SeerahAudioDownloadsModalProps {
  open: boolean;
  snapshot: SeerahAudioDownloadsSnapshot;
  manifest?: SeerahBookManifest | null;
  offlineTextStatus?: SeerahOfflineTextStatus | null;
  isPreparingOfflineText?: boolean;
  onPrepareOfflineText?: () => void;
  onClose: () => void;
  onOpenChapter: (chapterId: string) => void;
  onOpenCharacter: (characterId: string) => void;
}

export const SeerahAudioDownloadsModal: React.FC<SeerahAudioDownloadsModalProps> = ({
  open,
  snapshot,
  manifest,
  offlineTextStatus,
  isPreparingOfflineText = false,
  onPrepareOfflineText,
  onClose,
  onOpenChapter,
  onOpenCharacter,
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const activeAndQueued = snapshot.items.filter((i) => i.status !== 'completed');
  const completedItems = snapshot.items.filter((i) => i.status === 'completed');

  const orderedActiveQueue = snapshot.items.filter(
    (i) => i.status === 'downloading' || i.status === 'retrying' || i.status === 'queued'
  );
  const queueOrderIndex = new Map<string, number>();
  orderedActiveQueue.forEach((item, idx) => {
    queueOrderIndex.set(item.itemKey, idx + 1);
  });

  const overallPercent =
    snapshot.totalQueuedSegments > 0
      ? Math.min(
          100,
          Math.round((snapshot.totalCompletedSegments / snapshot.totalQueuedSegments) * 100)
        )
      : 0;

  const remainingChapters = manifest
    ? manifest.chapters.filter(
        (ch) =>
          !snapshot.items.some(
            (item) =>
              item.itemKey === `chapter:${ch.id}` &&
              (item.status === 'completed' ||
                item.status === 'downloading' ||
                item.status === 'retrying' ||
                item.status === 'queued')
          )
      )
    : [];

  const handleQuickQueueChapters = (count: number) => {
    if (!manifest || remainingChapters.length === 0) return;
    const ids = remainingChapters.slice(0, count).map((c) => c.id);
    seerahAudioDownloadManager.enqueueChapters(ids, manifest, 'manual');
  };

  const modalContent = (
    <div
      dir="rtl"
      data-testid="seerah-downloads-modal-backdrop"
      className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="seerah-downloads-modal-title"
        data-testid="seerah-downloads-modal-dialog"
        className="bg-[var(--wird-surface)] border border-[var(--wird-border-gold)] rounded-3xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden text-right"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--wird-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--wird-primary-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="seerah-downloads-modal-title"
                className="text-base sm:text-lg font-bold text-[var(--wird-text)] truncate"
              >
                قائمة التنزيلات الصوتية للسيرة النبوية
              </h2>
              <p className="text-xs text-[var(--wird-muted)] tabular-nums">
                محمّل بدون إنترنت: {snapshot.completedCount} · قيد التنزيل والانتظار:{' '}
                {snapshot.activeCount}
                {snapshot.pausedCount > 0 ? ` · متوقف: ${snapshot.pausedCount}` : ''}
                {snapshot.errorCount > 0 ? ` · يعاد عند الاتصال: ${snapshot.errorCount}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق قائمة التنزيلات الصوتية"
            className="min-h-11 min-w-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-text)] inline-flex items-center justify-center hover:border-[var(--wird-accent)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 text-xs">
          {/* 1. Full Seerah Book Offline Readiness Strip */}
          {offlineTextStatus && (
            <div
              data-testid="seerah-offline-text-card"
              className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                offlineTextStatus.isFullyCached
                  ? 'border-emerald-600/35 bg-emerald-600/8 dark:bg-emerald-500/10'
                  : 'border-[var(--wird-border-strong)] bg-[var(--wird-surface-muted)]/75'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    offlineTextStatus.isFullyCached
                      ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--wird-primary-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                  }`}
                >
                  {offlineTextStatus.isFullyCached ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <HardDriveDownload className="w-4 h-4" />
                  )}
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="font-bold text-xs sm:text-sm text-[var(--wird-text)]">
                    {offlineTextStatus.isFullyCached
                      ? 'كتاب السيرة النبوية بالكامل جاهز للعمل بدون إنترنت'
                      : 'تجهيز نصوص وفصول كتاب السيرة للعمل بدون إنترنت'}
                  </div>
                  <p className="text-[11px] text-[var(--wird-muted)] leading-relaxed tabular-nums">
                    {offlineTextStatus.isFullyCached
                      ? `جميع الملفات محفوظة محلياً (${offlineTextStatus.cachedCount} / ${offlineTextStatus.totalCount}): الفهرس، البحث، الـ 40 فصلاً، ودليل الشخصيات.`
                      : `تم حفظ ${offlineTextStatus.cachedCount} من ${offlineTextStatus.totalCount} ملف نصي (${offlineTextStatus.percent}%).`}
                  </p>
                </div>
              </div>

              {!offlineTextStatus.isFullyCached && onPrepareOfflineText && (
                <button
                  type="button"
                  disabled={isPreparingOfflineText}
                  onClick={onPrepareOfflineText}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {isPreparingOfflineText ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>جارٍ الحفظ ({offlineTextStatus.percent}%)</span>
                    </>
                  ) : (
                    <>
                      <HardDriveDownload className="w-3.5 h-3.5" />
                      <span>حفظ الكتاب كاملاً أوفلاين</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* 2. Auto-Download on Play Toggle */}
          <div className="rounded-2xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface-muted)]/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-bold text-sm text-[var(--wird-text)]">
                التحميل التلقائي عند تشغيل الصوت على الإنترنت
              </div>
              <p className="text-[11px] text-[var(--wird-muted)] leading-relaxed">
                بمجرد تشغيل أي فصل أو شخصية على الإنترنت يتم حفظ الصوت تلقائياً فصلاً تلو الآخر مع إعادة المحاولة تلقائياً عند أي انقطاع.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={snapshot.autoCacheOnPlay}
              aria-label="التحميل التلقائي عند تشغيل الصوت"
              onClick={() => setSeerahAutoCacheOnPlay(!snapshot.autoCacheOnPlay)}
              className={`min-h-11 px-4 py-2 rounded-xl border font-bold whitespace-nowrap transition-colors shrink-0 ${
                snapshot.autoCacheOnPlay
                  ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                  : 'bg-[var(--wird-surface)] text-[var(--wird-muted)] border-[var(--wird-border-strong)]'
              }`}
            >
              {snapshot.autoCacheOnPlay ? 'مفعّل تلقائياً' : 'متوقف'}
            </button>
          </div>

          {/* 3. Active & Queued Downloads (Strictly Sequential) */}
          <section aria-label="التنزيلات الجارية وفي قائمة الانتظار" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h3 className="font-bold text-xs sm:text-sm text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                  قائمة الانتظار والتقدم بالترتيب ({activeAndQueued.length})
                </h3>
                {activeAndQueued.length > 0 && (
                  <p className="text-[11px] text-[var(--wird-muted)]">
                    يُنزَّل كل فصل كاملاً بالترتيب واحداً تلو الآخر مع إعادة المحاولة تلقائياً عند فشل أي مقطع.
                  </p>
                )}
              </div>

              {activeAndQueued.length > 0 && (
                <div className="flex items-center gap-2">
                  {snapshot.isQueuePaused || snapshot.activeCount === 0 ? (
                    <button
                      type="button"
                      onClick={() => seerahAudioDownloadManager.resumeQueue()}
                      className="min-h-11 px-3.5 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold inline-flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>استئناف الكل</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => seerahAudioDownloadManager.pauseQueue()}
                      className="min-h-11 px-3.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-text)] font-bold inline-flex items-center gap-1.5"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>إيقاف مؤقت للكل</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Overall Queue Progress Bar when active */}
            {orderedActiveQueue.length > 0 && (
              <div
                data-testid="seerah-queue-overall-progress"
                className="rounded-2xl border border-[var(--wird-border-gold)]/55 bg-[var(--wird-accent-soft)]/30 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[var(--wird-text)] tabular-nums">
                  <span>
                    تقدم قائمة التنزيل النشطة ({orderedActiveQueue.length}{' '}
                    {orderedActiveQueue.length === 1 ? 'عنصر' : 'عناصر'} بالترتيب)
                  </span>
                  <span className="font-mono text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                    {snapshot.totalQueuedSegments > 0
                      ? `${snapshot.totalCompletedSegments} / ${snapshot.totalQueuedSegments} مقطع (${overallPercent}%)`
                      : 'جارٍ تجهيز المقاطع…'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--wird-border)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)] transition-all duration-300"
                    style={{ width: `${overallPercent}%` }}
                  />
                </div>
              </div>
            )}

            {activeAndQueued.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--wird-border)] p-4 text-center space-y-3">
                <p className="text-[var(--wird-muted)] leading-relaxed">
                  لا توجد تنزيلات جارية حالياً. يمكنك تحديد عدة فصول من فهرس السيرة أو البدء مباشرة بتحميل الفصول التالية بالترتيب.
                </p>
                {manifest && remainingChapters.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickQueueChapters(Math.min(5, remainingChapters.length))}
                      className="min-h-11 px-3.5 py-2 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        تحميل {Math.min(5, remainingChapters.length)} فصول بالترتيب
                      </span>
                    </button>
                    {remainingChapters.length > 5 && (
                      <button
                        type="button"
                        onClick={() => handleQuickQueueChapters(remainingChapters.length)}
                        className="min-h-11 px-3.5 py-2 rounded-xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface-muted)] text-[var(--wird-text)] font-bold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5 text-[var(--wird-accent)]" />
                        <span>تحميل جميع الفصول المتبقية ({remainingChapters.length}) بالترتيب</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5" data-testid="seerah-downloads-active-list">
                {activeAndQueued.map((item) => {
                  const pct =
                    item.totalSegments > 0
                      ? Math.min(100, Math.round((item.completedSegments / item.totalSegments) * 100))
                      : 0;
                  const queuePos = queueOrderIndex.get(item.itemKey);

                  return (
                    <div
                      key={item.itemKey}
                      data-testid={`seerah-download-item-${item.targetId}`}
                      data-status={item.status}
                      className={`rounded-2xl border p-3.5 space-y-2 ${
                        item.status === 'downloading'
                          ? 'border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)]/25'
                          : item.status === 'retrying'
                            ? 'border-amber-500/50 bg-amber-500/10'
                            : 'border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                            {queuePos !== undefined && (
                              <span className="px-2 py-0.5 rounded-full bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-mono">
                                #{queuePos}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 text-[var(--wird-accent)]">
                              {item.kind === 'chapter' ? (
                                <BookOpen className="w-3 h-3 shrink-0" />
                              ) : (
                                <Users className="w-3 h-3 shrink-0" />
                              )}
                              <span>{item.kind === 'chapter' ? 'فصل من السيرة' : 'شخصية تاريخية'}</span>
                            </span>
                            {item.source === 'auto_play' && (
                              <span className="text-[var(--wird-muted)]">· تلقائي عند التشغيل</span>
                            )}
                          </div>
                          <div className="font-bold text-xs sm:text-sm text-[var(--wird-text)] truncate">
                            {item.titleAr}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {(item.status === 'error' || item.status === 'paused') && (
                            <button
                              type="button"
                              onClick={() => seerahAudioDownloadManager.retryItem(item.itemKey)}
                              aria-label={`إعادة محاولة تنزيل ${item.titleAr}`}
                              className="min-h-11 px-3 rounded-xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-bold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>استئناف</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void seerahAudioDownloadManager.cancelOrRemoveItem(item.itemKey)}
                            aria-label={`إلغاء تنزيل ${item.titleAr}`}
                            className="min-h-11 min-w-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-rose-700 dark:text-rose-300 inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--wird-muted)] tabular-nums">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          {item.status === 'downloading' && (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--wird-accent)] shrink-0" />
                              <span className="font-semibold text-[var(--wird-text)]">
                                جارٍ التحميل الآن…
                              </span>
                            </>
                          )}
                          {item.status === 'retrying' && (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600 dark:text-amber-300 shrink-0" />
                              <span className="font-semibold text-amber-800 dark:text-amber-300">
                                {item.lastAttemptMessage ||
                                  `إعادة محاولة تلقائية (${item.retryCount || 1}/${item.maxRetries || 6})…`}
                              </span>
                            </>
                          )}
                          {item.status === 'queued' && (
                            <>
                              <Clock className="w-3.5 h-3.5 text-[var(--wird-muted)] shrink-0" />
                              <span>
                                {queuePos === 2
                                  ? 'التالي تلقائياً بعد اكتمال الفصل الحالي…'
                                  : `في قائمة الانتظار بالترتيب (#${queuePos ?? '—'})…`}
                              </span>
                            </>
                          )}
                          {item.status === 'paused' && <span>متوقف مؤقتاً</span>}
                          {item.status === 'error' && (
                            <span className="text-rose-700 dark:text-rose-300 inline-flex flex-wrap items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{item.errorMessage || 'تعذر التحميل'}</span>
                              {!item.fatalError && item.lastAttemptMessage && (
                                <span className="text-amber-700 dark:text-amber-300 font-semibold">
                                  · {item.lastAttemptMessage}
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                        <span className="font-mono shrink-0">
                          {item.totalSegments > 0
                            ? `${item.completedSegments} / ${item.totalSegments} (${pct}%)`
                            : 'بانتظار دوره'}
                        </span>
                      </div>

                      <div className="h-1.5 rounded-full bg-[var(--wird-border)] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            item.status === 'retrying'
                              ? 'bg-amber-500'
                              : 'bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 4. Downloaded & Ready Offline */}
          <section aria-label="الصوتيات المحمّلة للاستماع بدون إنترنت" className="space-y-2.5">
            <h3 className="font-bold text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
              محمّلة وجاهزة بدون إنترنت ({completedItems.length})
            </h3>

            {completedItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--wird-border)] p-4 text-center text-[var(--wird-muted)]">
                لم يتم حفظ فصول أو شخصيات صوتياً بعد.
              </div>
            ) : (
              <div className="space-y-2" data-testid="seerah-downloads-completed-list">
                {completedItems.map((item) => (
                  <div
                    key={item.itemKey}
                    className="rounded-2xl border border-emerald-600/30 bg-emerald-600/8 dark:bg-emerald-500/10 p-3.5 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.kind === 'chapter' ? 'فصل محمّل بالكامل' : 'شخصية محمّلة بالكامل'}</span>
                        <span className="font-mono">· {item.totalSegments} مقطع</span>
                      </div>
                      <div className="font-bold text-xs text-[var(--wird-text)] truncate">
                        {item.titleAr}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          if (item.kind === 'chapter') onOpenChapter(item.targetId);
                          else onOpenCharacter(item.targetId);
                        }}
                        className="min-h-11 px-3 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>فتح واستماع</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void seerahAudioDownloadManager.cancelOrRemoveItem(item.itemKey)}
                        aria-label={`حذف الصوت المحمّل لـ ${item.titleAr}`}
                        className="min-h-11 min-w-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-rose-700 dark:text-rose-300 inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
