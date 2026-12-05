import React, { useEffect } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  Loader2,
  Pause,
  Play,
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

interface SeerahAudioDownloadsModalProps {
  open: boolean;
  snapshot: SeerahAudioDownloadsSnapshot;
  onClose: () => void;
  onOpenChapter: (chapterId: string) => void;
  onOpenCharacter: (characterId: string) => void;
}

export const SeerahAudioDownloadsModal: React.FC<SeerahAudioDownloadsModalProps> = ({
  open,
  snapshot,
  onClose,
  onOpenChapter,
  onOpenCharacter,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeAndQueued = snapshot.items.filter((i) => i.status !== 'completed');
  const completedItems = snapshot.items.filter((i) => i.status === 'completed');

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="seerah-downloads-modal-title"
        className="bg-[var(--wird-surface)] border border-[var(--wird-border-gold)] rounded-3xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden text-right"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--wird-border)] flex items-center justify-between gap-3">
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
                محمّل بدون إنترنت: {snapshot.completedCount} · قيد التحميل والانتظار: {snapshot.activeCount}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق قائمة التنزيلات الصوتية"
            className="min-h-11 min-w-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-text)] inline-flex items-center justify-center hover:border-[var(--wird-accent)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* 1. Auto-Download on Play Toggle */}
          <div className="rounded-2xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface-muted)]/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-bold text-sm text-[var(--wird-text)]">
                التحميل التلقائي عند تشغيل الصوت على الإنترنت
              </div>
              <p className="text-[11px] text-[var(--wird-muted)] leading-relaxed">
                بمجرد تشغيل أي فصل أو شخصية على الإنترنت يتم حفظ الصوت تلقائياً للعمل بدون إنترنت لاحقاً. يمكنك إيقافه في أي وقت.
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

          {/* 2. Active & Queued Downloads */}
          <section aria-label="التنزيلات الجارية وفي قائمة الانتظار" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-xs text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                قيد التحميل والانتظار ({activeAndQueued.length})
              </h3>
              {activeAndQueued.length > 0 && (
                <div className="flex items-center gap-2">
                  {snapshot.isQueuePaused ? (
                    <button
                      type="button"
                      onClick={() => seerahAudioDownloadManager.resumeQueue()}
                      className="min-h-10 px-3 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold inline-flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>استئناف الكل</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => seerahAudioDownloadManager.pauseQueue()}
                      className="min-h-10 px-3 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-text)] font-bold inline-flex items-center gap-1.5"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>إيقاف مؤقت للكل</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {activeAndQueued.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--wird-border)] p-4 text-center text-[var(--wird-muted)]">
                لا توجد تنزيلات جارية حالياً. يمكنك تحديد عدة فصول أو شخصيات لتحميلها معاً بضغطة واحدة.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeAndQueued.map((item) => {
                  const pct =
                    item.totalSegments > 0
                      ? Math.round((item.completedSegments / item.totalSegments) * 100)
                      : 0;
                  return (
                    <div
                      key={item.itemKey}
                      className="rounded-2xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/60 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--wird-accent)]">
                            {item.kind === 'chapter' ? (
                              <BookOpen className="w-3 h-3 shrink-0" />
                            ) : (
                              <Users className="w-3 h-3 shrink-0" />
                            )}
                            <span>{item.kind === 'chapter' ? 'فصل من السيرة' : 'شخصية تاريخية'}</span>
                            {item.source === 'auto_play' && <span>· تلقائي عند التشغيل</span>}
                          </div>
                          <div className="font-bold text-xs text-[var(--wird-text)] truncate">
                            {item.titleAr}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {(item.status === 'error' || item.status === 'paused') && (
                            <button
                              type="button"
                              onClick={() => seerahAudioDownloadManager.retryItem(item.itemKey)}
                              aria-label={`إعادة محاولة تنزيل ${item.titleAr}`}
                              className="min-h-10 px-2.5 rounded-xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-bold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>استئناف</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void seerahAudioDownloadManager.cancelOrRemoveItem(item.itemKey)}
                            aria-label={`إلغاء تنزيل ${item.titleAr}`}
                            className="min-h-10 min-w-10 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-rose-700 dark:text-rose-300 inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[var(--wird-muted)] tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          {item.status === 'downloading' && (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--wird-accent)]" />
                              <span>جارٍ التحميل…</span>
                            </>
                          )}
                          {item.status === 'queued' && <span>في قائمة الانتظار…</span>}
                          {item.status === 'paused' && <span>متوقف مؤقتاً</span>}
                          {item.status === 'error' && (
                            <span className="text-rose-700 dark:text-rose-300 inline-flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5" />
                              <span>{item.errorMessage || 'تعذر التحميل'}</span>
                            </span>
                          )}
                        </span>
                        <span className="font-mono">
                          {item.totalSegments > 0
                            ? `${item.completedSegments} / ${item.totalSegments} (${pct}%)`
                            : 'تجهيز المقاطع'}
                        </span>
                      </div>

                      <div className="h-1.5 rounded-full bg-[var(--wird-border)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Downloaded & Ready Offline */}
          <section aria-label="الصوتيات المحمّلة للاستماع بدون إنترنت" className="space-y-2.5">
            <h3 className="font-bold text-xs text-emerald-700 dark:text-emerald-300">
              محمّلة وجاهزة بدون إنترنت ({completedItems.length})
            </h3>

            {completedItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--wird-border)] p-4 text-center text-[var(--wird-muted)]">
                لم يتم حفظ فصول أو شخصيات صوتياً بعد.
              </div>
            ) : (
              <div className="space-y-2">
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
                        className="min-h-10 px-3 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>فتح واستماع</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void seerahAudioDownloadManager.cancelOrRemoveItem(item.itemKey)}
                        aria-label={`حذف الصوت المحمّل لـ ${item.titleAr}`}
                        className="min-h-10 min-w-10 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-rose-700 dark:text-rose-300 inline-flex items-center justify-center"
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
};
