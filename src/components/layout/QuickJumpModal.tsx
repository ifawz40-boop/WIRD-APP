import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  BookOpen,
  Play,
  Compass,
  FileText,
  Layers,
  CornerDownLeft,
} from 'lucide-react';
import type { NavTabId } from './Sidebar';
import {
  searchQuickJumpTargets,
  type QuickJumpItem,
} from '../../services/quickJumpService';

interface QuickJumpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (tab: NavTabId) => void;
  onOpenMushafPage: (page: number) => void;
  onStartSurahSession: (surahNumber: number, versesCount?: number) => void;
}

export const QuickJumpModal: React.FC<QuickJumpModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onOpenMushafPage,
  onStartSurahSession,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const groups = useMemo(() => searchQuickJumpTargets(query, 6), [query]);
  const flatItems = useMemo(
    () => groups.flatMap((group) => group.items),
    [groups]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setQuery('');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current?.isConnected) {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
    };
  }, [isOpen]);

  const executeItem = (item: QuickJumpItem, action: 'primary' | 'memorize' = 'primary') => {
    onClose();
    if (item.kind === 'tab' && item.tab) {
      onNavigate(item.tab);
      return;
    }
    if (item.kind === 'surah' && item.surahNumber) {
      if (action === 'memorize') {
        onStartSurahSession(item.surahNumber, item.versesCount);
      } else if (item.pageNumber) {
        onOpenMushafPage(item.pageNumber);
      } else {
        onNavigate('library');
      }
      return;
    }
    if ((item.kind === 'page' || item.kind === 'juz') && item.pageNumber) {
      onOpenMushafPage(item.pageNumber);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) =>
          flatItems.length === 0 ? 0 : (prev + 1) % flatItems.length
        );
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) =>
          flatItems.length === 0
            ? 0
            : (prev - 1 + flatItems.length) % flatItems.length
        );
        return;
      }
      if (event.key === 'Enter' && flatItems[activeIndex]) {
        event.preventDefault();
        executeItem(flatItems[activeIndex], 'primary');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, flatItems, activeIndex]);

  if (!isOpen) return null;

  let runningIndex = -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-start justify-center sm:pt-16 md:pt-20 p-0 sm:p-4"
      dir="rtl"
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/55 backdrop-blur-xs transition-opacity"
      />

      {/* Responsive Bottom Sheet on Mobile, Crisp Centered Palette on Tablet/Desktop */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="البحث والانتقال السريع في وِرد"
        className="relative z-10 w-full sm:max-w-xl bg-[var(--wird-surface)] border-t sm:border border-[var(--wird-border-strong)] rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] sm:max-h-[72vh]"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1.5 rounded-full bg-[var(--wird-border-strong)]" />
        </div>

        {/* Search Input Header */}
        <div className="px-4 py-3 border-b border-[var(--wird-border)] flex items-center gap-2.5">
          <Search className="w-5 h-5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن سورة، رقم صفحة (1–604)، جزء، أو قسم..."
            aria-label="بحث سريع في السور والصفحات والأقسام"
            className="flex-1 min-w-0 min-h-11 bg-transparent text-sm font-semibold text-[var(--wird-text)] placeholder:text-[var(--wird-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="مسح البحث"
              className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[var(--wird-muted)] hover:text-[var(--wird-text)] hover:bg-[var(--wird-surface-muted)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق البحث السريع"
            className="min-h-11 px-3 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-xs font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)] transition-colors shrink-0"
          >
            إغلاق
          </button>
        </div>

        {/* Quick Hint Chips when Empty */}
        {!query && (
          <div className="px-4 py-2.5 border-b border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/45 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-[var(--wird-muted)] font-semibold ml-1">جرّب:</span>
            {['الملك', 'الكهف', 'صفحة 293', 'جزء 30', 'الأذكار', 'الرقية'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setQuery(sample)}
                className="min-h-9 px-2.5 py-1 rounded-lg bg-[var(--wird-surface)] border border-[var(--wird-border)] text-[var(--wird-text)] font-semibold hover:border-[var(--wird-accent)] transition-colors"
              >
                {sample}
              </button>
            ))}
          </div>
        )}

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {groups.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-bold text-[var(--wird-text)]">
                لا توجد نتائج مطابقة لـ «{query}»
              </p>
              <p className="text-xs text-[var(--wird-muted)]">
                جرّب كتابة اسم سورة (مثل: يس أو البقرة)، أو رقم صفحة بين 1 و 604، أو اسم قسم.
              </p>
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.kind} className="space-y-1.5">
                <div className="px-2 text-[11px] font-bold text-[var(--wird-muted)]">
                  {group.labelAr}
                </div>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    runningIndex += 1;
                    const idx = runningIndex;
                    const isSelected = idx === activeIndex;
                    const Icon =
                      item.kind === 'surah'
                        ? BookOpen
                        : item.kind === 'page'
                        ? FileText
                        : item.kind === 'juz'
                        ? Layers
                        : Compass;

                    return (
                      <div
                        key={item.id}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={`flex items-center justify-between gap-2 p-2 rounded-xl border transition-colors ${
                          isSelected
                            ? 'bg-[var(--wird-surface-muted)] border-[var(--wird-border-gold)]'
                            : 'bg-transparent border-transparent hover:bg-[var(--wird-surface-muted)]/60'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => executeItem(item, 'primary')}
                          className="flex-1 min-w-0 min-h-11 flex items-center gap-3 text-right px-1"
                        >
                          <span className="w-9 h-9 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs sm:text-sm font-bold text-[var(--wird-text)] truncate">
                              {item.titleAr}
                            </span>
                            <span className="block text-[11px] text-[var(--wird-muted)] truncate wird-tabular">
                              {item.subtitleAr}
                            </span>
                          </span>
                        </button>

                        {item.kind === 'surah' && item.surahNumber && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => executeItem(item, 'primary')}
                              className="min-h-11 px-2.5 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] text-[11px] font-bold text-[var(--wird-text)] hover:border-[var(--wird-accent)] transition-colors whitespace-nowrap"
                            >
                              المصحف
                            </button>
                            <button
                              type="button"
                              onClick={() => executeItem(item, 'memorize')}
                              className="min-h-11 px-2.5 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-[11px] font-bold hover:bg-[var(--wird-primary-hover)] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>حفظ</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer keyboard hints (desktop only) */}
        <div className="hidden sm:flex items-center justify-between px-4 py-2.5 border-t border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/40 text-[11px] text-[var(--wird-muted)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="w-3 h-3" />
              Enter للفتح
            </span>
            <span>↑ ↓ للتنقل</span>
            <span>Esc للإغلاق</span>
          </div>
          <span className="font-mono">Ctrl + K</span>
        </div>
      </div>
    </div>
  );
};
