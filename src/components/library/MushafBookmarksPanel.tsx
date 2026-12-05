import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Download,
  Flag,
  Layers,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_SURAHS } from '../../data/quranMeta';
import { QURAN_PAGE_INDEX } from '../../data/quranPageIndex.generated';
import {
  CUSTOM_RIBBON_COLOR_PALETTE,
  MAX_CUSTOM_MUSHAF_RIBBONS,
  isDefaultMushafRibbonId,
  type MushafRibbonBookmark,
  type MushafRibbonId,
} from '../../services/mushafRibbonBookmarksService';

interface MushafBookmarksPanelProps {
  currentPage: number;
  ribbons: MushafRibbonBookmark[];
  bookmarks: number[];
  onJumpToPage: (page: number) => void;
  onToggleCurrentPageBookmark: () => void;
  onRemovePageBookmark: (page: number) => void;
  onPlaceOrClearRibbon: (ribbonId: MushafRibbonId, currentRibbonPage: number | null) => void;
  onCreateCustomRibbon: (input: {
    labelAr: string;
    colorHex: string;
    page: number | null;
    note?: string;
  }) => void;
  onUpdateCustomRibbon: (
    ribbonId: MushafRibbonId,
    updates: { labelAr?: string; colorHex?: string; note?: string }
  ) => void;
  onDeleteCustomRibbon: (ribbonId: MushafRibbonId) => void;
  onOpenHizbPicker?: () => void;
  showOfflineDownload?: boolean;
  isDownloadingMushaf?: boolean;
  pinnedMushafStatus?: { cachedPages: number; totalPages: number; isComplete: boolean } | null;
  onDownloadFullPrintedMushaf?: () => void;
  compactMode?: boolean;
}

const PAGE_INDEX_MAP = QURAN_PAGE_INDEX as unknown as Record<
  string,
  Array<{ surahNumber: number; startAyah: number; endAyah: number }>
>;

const QUICK_RIBBON_SUGGESTIONS: ReadonlyArray<{ labelAr: string; colorHex: string }> = [
  { labelAr: 'ورد التراويح', colorHex: '#6B3FA0' },
  { labelAr: 'ختمة رمضان', colorHex: '#0F6A4B' },
  { labelAr: 'مراجعة المتشابهات', colorHex: '#9E2A3B' },
  { labelAr: 'ورد الفجر', colorHex: '#0E7490' },
  { labelAr: 'وقفة تدبر', colorHex: '#B8862D' },
] as const;

function getPageSurahLabel(pageNumber: number): string {
  const segs = PAGE_INDEX_MAP[String(pageNumber)];
  const approxJuz = Math.min(30, Math.max(1, Math.ceil((pageNumber - 1) / 20) || 1));
  if (!segs || !segs.length) return `ص ${pageNumber} · ج ${approxJuz}`;
  const surah = ALL_SURAHS.find(s => s.number === segs[0].surahNumber);
  return surah ? `سورة ${surah.name} · ص ${pageNumber}` : `ص ${pageNumber}`;
}

export const MushafBookmarksPanel: React.FC<MushafBookmarksPanelProps> = ({
  currentPage,
  ribbons,
  bookmarks,
  onJumpToPage,
  onToggleCurrentPageBookmark,
  onRemovePageBookmark,
  onPlaceOrClearRibbon,
  onCreateCustomRibbon,
  onUpdateCustomRibbon,
  onDeleteCustomRibbon,
  onOpenHizbPicker,
  showOfflineDownload = false,
  isDownloadingMushaf = false,
  pinnedMushafStatus = null,
  onDownloadFullPrintedMushaf,
  compactMode = false,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState<string>(CUSTOM_RIBBON_COLOR_PALETTE[0].hex);
  const [newNote, setNewNote] = useState('');
  const [placeOnCurrent, setPlaceOnCurrent] = useState(true);
  const [formError, setFormError] = useState('');

  const [editingRibbonId, setEditingRibbonId] = useState<MushafRibbonId | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editColor, setEditColor] = useState<string>(CUSTOM_RIBBON_COLOR_PALETTE[0].hex);
  const [editNote, setEditNote] = useState('');

  const isCurrentBookmarked = bookmarks.includes(currentPage);
  const customCount = useMemo(
    () => ribbons.filter(r => !isDefaultMushafRibbonId(r.id)).length,
    [ribbons]
  );

  const handleCreateSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed) {
      setFormError('أدخل اسماً واضحاً للفاصل الجديد.');
      return;
    }
    setFormError('');
    onCreateCustomRibbon({
      labelAr: trimmed,
      colorHex: newColor,
      page: placeOnCurrent ? currentPage : null,
      note: newNote.trim() || undefined,
    });
    setNewLabel('');
    setNewNote('');
    setNewColor(CUSTOM_RIBBON_COLOR_PALETTE[(customCount + 1) % CUSTOM_RIBBON_COLOR_PALETTE.length].hex);
    setPlaceOnCurrent(true);
    setShowAddForm(false);
  };

  const startEditing = (ribbon: MushafRibbonBookmark) => {
    setEditingRibbonId(ribbon.id);
    setEditLabel(ribbon.labelAr);
    setEditColor(ribbon.colorHex);
    setEditNote(ribbon.note || '');
  };

  const handleSaveEdit = (ribbonId: MushafRibbonId) => {
    const trimmed = editLabel.trim();
    if (!trimmed) return;
    onUpdateCustomRibbon(ribbonId, {
      labelAr: trimmed,
      colorHex: editColor,
      note: editNote.trim(),
    });
    setEditingRibbonId(null);
  };

  return (
    <div className="space-y-3 text-xs" dir="rtl" data-testid="mushaf-bookmarks-panel">
      {/* Top Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleCurrentPageBookmark}
            aria-label={isCurrentBookmarked ? 'إزالة العلامة المحفوظة' : 'حفظ علامة مرجعية'}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
              isCurrentBookmarked
                ? 'border-[var(--wird-accent)] bg-[var(--wird-accent-soft)] text-[var(--wird-accent)]'
                : 'border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-text)] hover:border-[var(--wird-accent)]'
            }`}
          >
            {isCurrentBookmarked ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
            <span>{isCurrentBookmarked ? `إزالة علامة ص ${currentPage}` : `حفظ علامة لـ ص ${currentPage}`}</span>
          </button>

          {!compactMode && onOpenHizbPicker && (
            <button
              type="button"
              onClick={onOpenHizbPicker}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-lg border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] hover:border-[var(--wird-accent)] px-3 py-1.5 text-xs font-bold text-[var(--wird-text)] transition-colors"
            >
              <Layers className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              <span>أرباع الأحزاب (240)</span>
            </button>
          )}

          {customCount < MAX_CUSTOM_MUSHAF_RIBBONS && (
            <button
              type="button"
              onClick={() => {
                setShowAddForm(prev => !prev);
                setFormError('');
              }}
              aria-expanded={showAddForm}
              className={`min-h-10 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                showAddForm
                  ? 'border-[var(--wird-accent)] bg-[var(--wird-primary)] text-[var(--wird-primary-ink)]'
                  : 'border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:border-[var(--wird-accent)]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة فاصل جديد</span>
            </button>
          )}
        </div>

        {!compactMode && showOfflineDownload && onDownloadFullPrintedMushaf && (
          <button
            type="button"
            onClick={onDownloadFullPrintedMushaf}
            className={`min-h-10 px-3 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors ${
              pinnedMushafStatus?.isComplete
                ? 'border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                : 'border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-text)] hover:border-[var(--wird-accent)]'
            }`}
          >
            <Download className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
            <span className="tabular-nums">
              {isDownloadingMushaf
                ? `جارٍ الحفظ (${pinnedMushafStatus?.cachedPages ?? 0}/604) — إيقاف`
                : pinnedMushafStatus?.isComplete
                  ? 'المصحف محفوظ أوفلاين (604/604)'
                  : pinnedMushafStatus && pinnedMushafStatus.cachedPages > 0
                    ? `استكمال الحفظ أوفلاين (${pinnedMushafStatus.cachedPages}/604)`
                    : 'حفظ المصحف كاملاً أوفلاين (604 ص)'}
            </span>
          </button>
        )}
      </div>

      {/* Add New Custom Ribbon Inline Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)] p-3 space-y-2.5"
          aria-label="إضافة فاصل مصحف جديد"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[var(--wird-text)]">إنشاء فاصل مخصص جديد</span>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="إغلاق نموذج إضافة الفاصل"
              className="p-1 rounded-md text-[var(--wird-muted)] hover:text-[var(--wird-text)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] font-bold text-[var(--wird-muted)] me-1">اقتراحات سريعة:</span>
            {QUICK_RIBBON_SUGGESTIONS.map(preset => (
              <button
                key={preset.labelAr}
                type="button"
                onClick={() => {
                  setNewLabel(preset.labelAr);
                  setNewColor(preset.colorHex);
                  if (formError) setFormError('');
                }}
                className="px-2 py-0.5 rounded-full border border-[var(--wird-border)] bg-[var(--wird-surface)] hover:border-[var(--wird-accent)] text-[10px] font-semibold text-[var(--wird-text)] inline-flex items-center gap-1"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: preset.colorHex }} />
                <span>{preset.labelAr}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={newLabel}
              onChange={e => {
                setNewLabel(e.target.value);
                if (formError) setFormError('');
              }}
              maxLength={40}
              placeholder="اسم الفاصل (مثال: ورد التراويح، مراجعة سورة البقرة)"
              aria-label="اسم الفاصل الجديد"
              className="min-h-10 rounded-lg border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
            />
            <input
              type="text"
              value={newNote}
              onChange={e => setNewNote(e.target.value)}
              maxLength={80}
              placeholder="ملاحظة قصيرة اختيارية..."
              aria-label="ملاحظة الفاصل الجديد"
              className="min-h-10 rounded-lg border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-3 py-1.5 text-xs text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[var(--wird-muted)]">اللون:</span>
              {CUSTOM_RIBBON_COLOR_PALETTE.map(swatch => {
                const selected = newColor.toUpperCase() === swatch.hex.toUpperCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => setNewColor(swatch.hex)}
                    title={swatch.labelAr}
                    aria-label={`اختيار لون ${swatch.labelAr}`}
                    aria-pressed={selected}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${
                      selected ? 'scale-110 border-[var(--wird-text)] ring-2 ring-[var(--wird-accent)]' : 'border-white/70'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}
              <label className="inline-flex items-center gap-1 text-[11px] text-[var(--wird-muted)] ms-1 cursor-pointer">
                <span>مخصص</span>
                <input
                  type="color"
                  aria-label="اختيار لون مخصص للفاصل"
                  value={newColor}
                  onChange={e => setNewColor(e.target.value)}
                  className="w-6 h-6 rounded border border-[var(--wird-border-strong)] bg-transparent cursor-pointer"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--wird-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={placeOnCurrent}
                onChange={e => setPlaceOnCurrent(e.target.checked)}
                className="accent-[var(--wird-primary)]"
              />
              <span>وضعه على ص {currentPage} الآن</span>
            </label>
          </div>

          {formError && (
            <p role="alert" className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="min-h-9 px-3 py-1 rounded-lg border border-[var(--wird-border)] text-[var(--wird-muted)] font-semibold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="min-h-9 px-3.5 py-1 rounded-lg bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] font-bold inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>حفظ الفاصل</span>
            </button>
          </div>
        </form>
      )}

      {/* Ribbons List (4 defaults + user custom ribbons) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--wird-muted)]">
            <Flag className="w-3.5 h-3.5 text-[var(--wird-accent)]" />
            <span>الفواصل الملونة ({ribbons.length})</span>
          </span>
          <span className="text-[10px] text-[var(--wird-muted)]">
            انقر «وضع هنا» لتثبيت الفاصل على ص {currentPage} أو «انتقال» للعودة إليه
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {ribbons.map(ribbon => {
            const isOnCurrentPage = ribbon.page === currentPage;
            const isCustom = !isDefaultMushafRibbonId(ribbon.id);
            const isEditing = editingRibbonId === ribbon.id;

            if (isEditing && isCustom) {
              return (
                <div
                  key={ribbon.id}
                  className="rounded-xl border border-[var(--wird-accent)] bg-[var(--wird-surface-muted)] p-2.5 space-y-2"
                >
                  <input
                    type="text"
                    value={editLabel}
                    onChange={e => setEditLabel(e.target.value)}
                    maxLength={40}
                    aria-label="تعديل اسم الفاصل"
                    className="w-full min-h-9 rounded-lg border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2.5 text-xs font-bold text-[var(--wird-text)]"
                  />
                  <input
                    type="text"
                    value={editNote}
                    onChange={e => setEditNote(e.target.value)}
                    maxLength={80}
                    placeholder="ملاحظة اختيارية..."
                    aria-label="تعديل ملاحظة الفاصل"
                    className="w-full min-h-9 rounded-lg border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2.5 text-xs text-[var(--wird-text)]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 flex-wrap">
                      {CUSTOM_RIBBON_COLOR_PALETTE.slice(0, 6).map(swatch => (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => setEditColor(swatch.hex)}
                          aria-label={`تغيير اللون إلى ${swatch.labelAr}`}
                          className={`w-5 h-5 rounded-full border ${
                            editColor.toUpperCase() === swatch.hex.toUpperCase()
                              ? 'border-[var(--wird-text)] ring-2 ring-[var(--wird-accent)]'
                              : 'border-white/70'
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="تغيير لون مخصص للفاصل"
                        value={editColor}
                        onChange={e => setEditColor(e.target.value)}
                        className="w-5 h-5 rounded border border-[var(--wird-border)] cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingRibbonId(null)}
                        className="min-h-8 px-2.5 rounded-lg border border-[var(--wird-border)] text-[var(--wird-muted)] font-semibold"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(ribbon.id)}
                        className="min-h-8 px-2.5 rounded-lg bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold"
                      >
                        حفظ
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={ribbon.id}
                data-ribbon-id={ribbon.id}
                className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                  isOnCurrentPage
                    ? 'border-[var(--wird-accent)] bg-[var(--wird-primary-soft)]'
                    : 'border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/75'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-7 rounded-sm shrink-0 shadow-xs border border-black/15"
                    style={{ backgroundColor: ribbon.colorHex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--wird-text)] truncate">
                      {ribbon.labelAr}
                    </div>
                    <div className="text-[10px] text-[var(--wird-muted)] truncate tabular-nums">
                      {ribbon.page !== null ? getPageSurahLabel(ribbon.page) : 'غير موضوع على صفحة بعد'}
                    </div>
                    {ribbon.note && (
                      <div className="text-[10px] text-[var(--wird-muted)]/90 truncate">
                        {ribbon.note}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlaceOrClearRibbon(ribbon.id, ribbon.page)}
                    title={
                      isOnCurrentPage
                        ? `إزالة ${ribbon.labelAr} من ص ${currentPage}`
                        : `وضع ${ribbon.labelAr} على ص ${currentPage}`
                    }
                    className={`min-h-9 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
                      isOnCurrentPage
                        ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)]'
                        : 'border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-text)] hover:border-[var(--wird-accent)]'
                    }`}
                  >
                    {isOnCurrentPage ? 'موضوع هنا' : 'وضع هنا'}
                  </button>

                  {ribbon.page !== null && !isOnCurrentPage && (
                    <button
                      type="button"
                      onClick={() => onJumpToPage(ribbon.page!)}
                      title={`الانتقال إلى ${ribbon.labelAr} (صفحة ${ribbon.page})`}
                      className="min-h-9 px-2.5 py-1 rounded-lg border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-bold text-[11px] hover:border-[var(--wird-accent)] whitespace-nowrap tabular-nums"
                    >
                      انتقال (ص {ribbon.page})
                    </button>
                  )}

                  {isCustom && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEditing(ribbon)}
                        aria-label={`تعديل ${ribbon.labelAr}`}
                        title="تعديل الاسم أو اللون"
                        className="min-h-9 min-w-8 inline-flex items-center justify-center rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface)] text-[var(--wird-muted)] hover:text-[var(--wird-text)] hover:border-[var(--wird-accent)]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomRibbon(ribbon.id)}
                        aria-label={`حذف ${ribbon.labelAr}`}
                        title="حذف الفاصل"
                        className="min-h-9 min-w-8 inline-flex items-center justify-center rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface)] text-[var(--wird-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Saved Page Bookmarks */}
      {bookmarks.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-[var(--wird-border)]">
          <span className="text-[11px] font-bold text-[var(--wird-muted)] block">
            الصفحات المحفوظة ({bookmarks.length}):
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {bookmarks.map(savedPage => (
              <div
                key={savedPage}
                className={`inline-flex items-center rounded-lg border overflow-hidden ${
                  savedPage === currentPage
                    ? 'bg-[var(--wird-accent)] text-[var(--wird-accent-ink)] border-[var(--wird-accent)]'
                    : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onJumpToPage(savedPage)}
                  className="min-h-9 px-2.5 py-1 text-[11px] font-bold tabular-nums hover:opacity-90"
                >
                  {getPageSurahLabel(savedPage)}
                </button>
                <button
                  type="button"
                  onClick={() => onRemovePageBookmark(savedPage)}
                  aria-label={`إزالة علامة صفحة ${savedPage}`}
                  className="min-h-9 px-1.5 border-s border-current/15 opacity-75 hover:opacity-100"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
