import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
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
  compactMode?: boolean;
}

const PAGE_INDEX_MAP = QURAN_PAGE_INDEX as unknown as Record<
  string,
  Array<{ surahNumber: number; startAyah: number; endAyah: number }>
>;

const QUICK_RIBBON_SUGGESTIONS: ReadonlyArray<{ labelAr: string; colorHex: string }> = [
  { labelAr: 'ورد التراويح', colorHex: '#6B3FA0' },
  { labelAr: 'ختمة رمضان', colorHex: '#0F6A4B' },
  { labelAr: 'ورد الفجر', colorHex: '#0E7490' },
  { labelAr: 'مراجعة المتشابهات', colorHex: '#9E2A3B' },
] as const;

function getShortPageLabel(pageNumber: number): string {
  const segs = PAGE_INDEX_MAP[String(pageNumber)];
  if (!segs || !segs.length) return `صفحة ${pageNumber}`;
  const surah = ALL_SURAHS.find(s => s.number === segs[0].surahNumber);
  return surah ? `${surah.name} · ص ${pageNumber}` : `صفحة ${pageNumber}`;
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
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState<string>(CUSTOM_RIBBON_COLOR_PALETTE[0].hex);
  const [placeOnCurrent, setPlaceOnCurrent] = useState(true);
  const [formError, setFormError] = useState('');

  const [editingRibbonId, setEditingRibbonId] = useState<MushafRibbonId | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editColor, setEditColor] = useState<string>(CUSTOM_RIBBON_COLOR_PALETTE[0].hex);

  const isCurrentBookmarked = bookmarks.includes(currentPage);
  const customCount = useMemo(
    () => ribbons.filter(r => !isDefaultMushafRibbonId(r.id)).length,
    [ribbons]
  );

  const placedRibbons = useMemo(
    () => ribbons.filter(r => r.page !== null),
    [ribbons]
  );

  const handleCreateSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed) {
      setFormError('أدخل اسماً للفاصل الجديد.');
      return;
    }
    setFormError('');
    onCreateCustomRibbon({
      labelAr: trimmed,
      colorHex: newColor,
      page: placeOnCurrent ? currentPage : null,
    });
    setNewLabel('');
    setNewColor(CUSTOM_RIBBON_COLOR_PALETTE[(customCount + 1) % CUSTOM_RIBBON_COLOR_PALETTE.length].hex);
    setPlaceOnCurrent(true);
    setShowAddForm(false);
  };

  const startEditing = (ribbon: MushafRibbonBookmark) => {
    setEditingRibbonId(ribbon.id);
    setEditLabel(ribbon.labelAr);
    setEditColor(ribbon.colorHex);
  };

  const handleSaveEdit = (ribbonId: MushafRibbonId) => {
    const trimmed = editLabel.trim();
    if (!trimmed) return;
    onUpdateCustomRibbon(ribbonId, {
      labelAr: trimmed,
      colorHex: editColor,
    });
    setEditingRibbonId(null);
  };

  return (
    <div className="space-y-2.5 text-xs" dir="rtl" data-testid="mushaf-bookmarks-panel">
      {/* Compact Top Control Bar: Save Page + Quick Jump Dropdown + Add Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleCurrentPageBookmark}
            aria-label={isCurrentBookmarked ? 'إزالة العلامة المحفوظة' : 'حفظ علامة مرجعية'}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
              isCurrentBookmarked
                ? 'border-[var(--wird-accent)] bg-[var(--wird-accent-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                : 'border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-text)] hover:border-[var(--wird-accent)]'
            }`}
          >
            {isCurrentBookmarked ? (
              <BookmarkCheck className="h-3.5 w-3.5 text-[var(--wird-accent)]" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
            <span>{isCurrentBookmarked ? `إزالة علامة ص ${currentPage}` : `حفظ ص ${currentPage}`}</span>
          </button>

          {customCount < MAX_CUSTOM_MUSHAF_RIBBONS && (
            <button
              type="button"
              onClick={() => {
                setShowAddForm(prev => !prev);
                setFormError('');
              }}
              aria-expanded={showAddForm}
              className={`min-h-9 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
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

        {(placedRibbons.length > 0 || bookmarks.length > 0) && (
          <select
            aria-label="الانتقال السريع إلى فاصل أو علامة محفوظة"
            value=""
            onChange={event => {
              const target = Number(event.target.value);
              if (Number.isInteger(target) && target >= 1 && target <= 604) {
                onJumpToPage(target);
              }
            }}
            className="min-h-9 rounded-lg border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
          >
            <option value="">الانتقال السريع إلى فاصل...</option>
            {placedRibbons.map(ribbon => (
              <option key={`jump-ribbon-${ribbon.id}`} value={ribbon.page!}>
                {ribbon.labelAr} — {getShortPageLabel(ribbon.page!)}
              </option>
            ))}
            {bookmarks.map(savedPage => (
              <option key={`jump-bm-${savedPage}`} value={savedPage}>
                علامة — {getShortPageLabel(savedPage)}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Compact Add Custom Ribbon Inline Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)] p-2.5 space-y-2"
          aria-label="إضافة فاصل مصحف جديد"
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newLabel}
              onChange={e => {
                setNewLabel(e.target.value);
                if (formError) setFormError('');
              }}
              maxLength={40}
              placeholder="اسم الفاصل (مثال: ورد التراويح)"
              aria-label="اسم الفاصل الجديد"
              className="flex-1 min-w-[160px] min-h-9 rounded-lg border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
            />

            <select
              aria-label="لون الفاصل الجديد"
              value={newColor}
              onChange={e => setNewColor(e.target.value)}
              className="min-h-9 rounded-lg border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2 text-xs font-semibold text-[var(--wird-text)]"
            >
              {CUSTOM_RIBBON_COLOR_PALETTE.map(swatch => (
                <option key={swatch.hex} value={swatch.hex}>
                  {swatch.labelAr}
                </option>
              ))}
            </select>

            <input
              type="color"
              aria-label="اختيار لون مخصص للفاصل"
              value={newColor}
              onChange={e => setNewColor(e.target.value)}
              className="w-8 h-9 rounded-lg border border-[var(--wird-border-strong)] bg-transparent cursor-pointer shrink-0"
            />

            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--wird-text)] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={placeOnCurrent}
                onChange={e => setPlaceOnCurrent(e.target.checked)}
                className="accent-[var(--wird-primary)]"
              />
              <span>ص {currentPage}</span>
            </label>

            <button
              type="submit"
              className="min-h-9 px-3 py-1 rounded-lg bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] font-bold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>حفظ الفاصل</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="إغلاق نموذج إضافة الفاصل"
              className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg border border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-[var(--wird-text)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_RIBBON_SUGGESTIONS.map(preset => (
              <button
                key={preset.labelAr}
                type="button"
                onClick={() => {
                  setNewLabel(preset.labelAr);
                  setNewColor(preset.colorHex);
                  if (formError) setFormError('');
                }}
                className="px-2 py-0.5 rounded-md border border-[var(--wird-border)] bg-[var(--wird-surface)] hover:border-[var(--wird-accent)] text-[11px] font-semibold text-[var(--wird-muted)] hover:text-[var(--wird-text)] inline-flex items-center gap-1.5"
              >
                <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: preset.colorHex }} />
                <span>{preset.labelAr}</span>
              </button>
            ))}
          </div>

          {formError && (
            <p role="alert" className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              {formError}
            </p>
          )}
        </form>
      )}

      {/* Clean Compact Ribbons Grid (Tight single-row cards, zero verbose clutter) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
        {ribbons.map(ribbon => {
          const isOnCurrentPage = ribbon.page === currentPage;
          const isCustom = !isDefaultMushafRibbonId(ribbon.id);
          const isEditing = editingRibbonId === ribbon.id;

          if (isEditing && isCustom) {
            return (
              <div
                key={ribbon.id}
                className="sm:col-span-2 rounded-lg border border-[var(--wird-accent)] bg-[var(--wird-surface-muted)] p-2 flex flex-wrap items-center gap-1.5"
              >
                <input
                  type="text"
                  value={editLabel}
                  onChange={e => setEditLabel(e.target.value)}
                  maxLength={40}
                  aria-label="تعديل اسم الفاصل"
                  className="flex-1 min-w-[120px] min-h-8 rounded-md border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2 text-xs font-bold text-[var(--wird-text)]"
                />
                <input
                  type="color"
                  aria-label="تغيير لون مخصص للفاصل"
                  value={editColor}
                  onChange={e => setEditColor(e.target.value)}
                  className="w-7 h-8 rounded border border-[var(--wird-border)] cursor-pointer shrink-0"
                />
                <button
                  type="button"
                  onClick={() => handleSaveEdit(ribbon.id)}
                  className="min-h-8 px-2.5 rounded-md bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold"
                >
                  حفظ
                </button>
                <button
                  type="button"
                  onClick={() => setEditingRibbonId(null)}
                  className="min-h-8 px-2 rounded-md border border-[var(--wird-border)] text-[var(--wird-muted)] font-semibold"
                >
                  إلغاء
                </button>
              </div>
            );
          }

          return (
            <div
              key={ribbon.id}
              data-ribbon-id={ribbon.id}
              className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors ${
                isOnCurrentPage
                  ? 'border-[var(--wird-accent)] bg-[var(--wird-primary-soft)]'
                  : 'border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/60'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-5 rounded-xs shrink-0"
                  style={{ backgroundColor: ribbon.colorHex }}
                  aria-hidden="true"
                />
                <div className="min-w-0 leading-tight">
                  <div className="font-bold text-[var(--wird-text)] truncate text-xs">
                    {ribbon.labelAr}
                  </div>
                  <div className="text-[10px] text-[var(--wird-muted)] truncate tabular-nums">
                    {ribbon.page !== null ? `ص ${ribbon.page}` : '—'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {ribbon.page !== null && !isOnCurrentPage && (
                  <button
                    type="button"
                    onClick={() => onJumpToPage(ribbon.page!)}
                    aria-label={`الانتقال إلى ${ribbon.labelAr} صفحة ${ribbon.page}`}
                    title={`الانتقال إلى ص ${ribbon.page}`}
                    className="min-h-8 px-2 rounded-md border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-bold text-[11px] hover:border-[var(--wird-accent)] whitespace-nowrap tabular-nums"
                  >
                    ص {ribbon.page}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onPlaceOrClearRibbon(ribbon.id, ribbon.page)}
                  title={
                    isOnCurrentPage
                      ? `إزالة ${ribbon.labelAr} من ص ${currentPage}`
                      : `وضع ${ribbon.labelAr} على ص ${currentPage}`
                  }
                  className={`min-h-8 px-2 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                    isOnCurrentPage
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)]'
                      : 'border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-text)] hover:border-[var(--wird-accent)]'
                  }`}
                >
                  {isOnCurrentPage ? 'هنا ✓' : 'تثبيت'}
                </button>

                {isCustom && (
                  <>
                    <button
                      type="button"
                      onClick={() => startEditing(ribbon)}
                      aria-label={`تعديل ${ribbon.labelAr}`}
                      title="تعديل"
                      className="min-h-8 min-w-7 inline-flex items-center justify-center rounded-md text-[var(--wird-muted)] hover:text-[var(--wird-text)]"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomRibbon(ribbon.id)}
                      aria-label={`حذف ${ribbon.labelAr}`}
                      title="حذف"
                      className="min-h-8 min-w-7 inline-flex items-center justify-center rounded-md text-[var(--wird-muted)] hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Compact Saved Page Bookmarks Strip (only when saved pages exist) */}
      {bookmarks.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap pt-1.5 border-t border-[var(--wird-border)]">
          <span className="text-[11px] font-bold text-[var(--wird-muted)]">
            علامات الصفحات:
          </span>
          {bookmarks.map(savedPage => (
            <div
              key={savedPage}
              className={`inline-flex items-center rounded-md border overflow-hidden ${
                savedPage === currentPage
                  ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                  : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
              }`}
            >
              <button
                type="button"
                onClick={() => onJumpToPage(savedPage)}
                className="min-h-8 px-2 py-0.5 text-[11px] font-bold tabular-nums hover:opacity-90"
              >
                ص {savedPage}
              </button>
              <button
                type="button"
                onClick={() => onRemovePageBookmark(savedPage)}
                aria-label={`إزالة علامة صفحة ${savedPage}`}
                className="min-h-8 px-1.5 border-s border-current/15 opacity-75 hover:opacity-100"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
