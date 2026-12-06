import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Ayah } from '../../types/quran';
import { TafsirContentPane } from './TafsirContentPane';

interface TafsirSheetProps {
  ayah: Ayah | null;
  onClose: () => void;
  onSelectAyah?: (nextAyah: Ayah) => void;
  pageNumber?: number;
  pageAyahs?: Ayah[];
}

export const TafsirSheet: React.FC<TafsirSheetProps> = ({
  ayah,
  onClose,
  onSelectAyah,
  pageNumber,
  pageAyahs
}) => {
  const [steppedAyah, setSteppedAyah] = useState<Ayah | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setSteppedAyah(null);
  }, [ayah]);

  const currentAyah = ayah ? (steppedAyah ?? ayah) : null;

  // Trap keyboard focus inside modal when opened; restore opener focus on close.
  const isOpen = Boolean(currentAyah);
  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const handleDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!dialogRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleDialogKeyDown);
    return () => {
      document.removeEventListener('keydown', handleDialogKeyDown);
      previousFocus?.focus();
    };
  }, [isOpen]);

  if (!currentAyah) return null;

  const handleSelectAyah = (nextAyah: Ayah) => {
    setSteppedAyah(nextAyah);
    onSelectAyah?.(nextAyah);
  };

  const sheetNode = (
    <div
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:px-4 sm:pb-3 transition-opacity animate-in fade-in duration-150"
      onClick={onClose}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wird-tafsir-dialog-title"
        onClick={event => event.stopPropagation()}
        className="w-full sm:max-w-3xl h-[74dvh] max-h-[82dvh] sm:h-[min(56dvh,540px)] sm:min-h-[320px] sm:max-h-[68dvh] bg-[var(--wird-surface)] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[var(--wird-border-gold)] overflow-hidden flex flex-col animate-in slide-in-from-bottom-8 duration-200 pb-[env(safe-area-inset-bottom)]"
      >
        <div
          aria-hidden="true"
          className="flex justify-center pt-2 pb-0.5 shrink-0 bg-[var(--wird-surface-muted)]"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--wird-border-strong)]" />
        </div>
        <div className="flex-1 min-h-0 flex flex-col">
          <TafsirContentPane
            ayah={currentAyah}
            onSelectAyah={handleSelectAyah}
            onClose={onClose}
            closeButtonRef={closeButtonRef}
            titleId="wird-tafsir-dialog-title"
            pageNumber={pageNumber}
            pageAyahs={pageAyahs}
          />
        </div>
      </section>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(sheetNode, document.body);
  }
  return sheetNode;
};

