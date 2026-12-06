import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronLeft, ChevronRight, Columns2, FileText, PanelLeft } from 'lucide-react';
import type { Ayah } from '../../types/quran';
import { computeMushafSpreadMaxWidthCss } from '../../services/mushafLayoutGeometry';
import { loadAppZoomPercent, subscribeAppZoom } from '../../services/appZoomPreferences';
import {
  DESKTOP_SPREAD_BREAKPOINT_PX,
  getSavedMushafSpreadMode,
  getSavedMushafTafsirLayout,
  resolveEffectiveSpreadMode,
  resolveSpreadLayout,
  saveMushafSpreadMode,
  saveMushafTafsirLayout,
  stepSpreadPage,
  type MushafSpreadMode,
  type MushafSurfaceId,
  type MushafTafsirDesktopLayout
} from '../../services/mushafSpreadService';
import type { MushafRibbonBookmark } from '../../services/mushafRibbonBookmarksService';
import {
  MushafPaperFlipStage,
  type ProgrammaticTurnRequest
} from './MushafPaperFlipStage';
import { QuranMushafFacsimilePage } from './QuranMushafFacsimilePage';
import { TafsirContentPane } from './TafsirContentPane';
import { TafsirSheet } from './TafsirSheet';

export interface PrintedMushafSpreadContext {
  isTwoPage: boolean;
  isOppositeTafsirActive: boolean;
  visiblePages: number[];
  readingPage: number;
}

interface PrintedMushafSpreadProps {
  surface: MushafSurfaceId;
  anchorPage: number;
  onAnchorPageChange?: (page: number) => void;
  selectedAyah: Ayah | null;
  playingAyah?: Ayah | null;
  ribbons?: MushafRibbonBookmark[];
  onSelectAyah: (ayah: Ayah | null) => void;
  tafsirAyah?: Ayah | null;
  onTafsirAyahChange?: (ayah: Ayah | null) => void;
  onAyahsResolved?: (resolved: { page: number; ayahs: Ayah[] }) => void;
  onFallback: () => void;
  maxWidthClass?: string;
  sessionAyahKeys?: Set<string>;
  autoOpenTafsirOnSelect?: boolean;
  onSpreadContextChange?: (context: PrintedMushafSpreadContext) => void;
  distractionFree?: boolean;
}

export const PrintedMushafSpread: React.FC<PrintedMushafSpreadProps> = ({
  surface,
  anchorPage,
  onAnchorPageChange,
  selectedAyah,
  playingAyah,
  ribbons,
  onSelectAyah,
  tafsirAyah,
  onTafsirAyahChange,
  onAyahsResolved,
  onFallback,
  maxWidthClass = 'max-w-7xl',
  sessionAyahKeys,
  autoOpenTafsirOnSelect = true,
  onSpreadContextChange,
  distractionFree = false,
}) => {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [spreadModePref, setSpreadModePref] = useState<MushafSpreadMode>(() =>
    getSavedMushafSpreadMode(surface)
  );
  const [desktopTafsirLayout, setDesktopTafsirLayout] = useState<MushafTafsirDesktopLayout>(() =>
    getSavedMushafTafsirLayout(surface)
  );
  const [resolvedByPage, setResolvedByPage] = useState<Record<number, Ayah[]>>({});
  const [activeTafsirPage, setActiveTafsirPage] = useState<number | null>(null);
  const [settledAnchorPage, setSettledAnchorPage] = useState<number>(anchorPage);
  const [programmaticTurn, setProgrammaticTurn] = useState<ProgrammaticTurnRequest | null>(null);
  const [appZoomPercent, setAppZoomPercent] = useState<number>(() => loadAppZoomPercent());
  const dragCommittedTargetRef = useRef<number | null>(null);
  const turnRequestCounterRef = useRef<number>(0);

  useEffect(() => subscribeAppZoom(setAppZoomPercent), []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isDesktopViewport = viewportWidth >= DESKTOP_SPREAD_BREAKPOINT_PX;
  const effectiveSpreadMode = resolveEffectiveSpreadMode(spreadModePref, viewportWidth);
  const isTwoPage = effectiveSpreadMode === 'double';

  const isControlledTafsir = tafsirAyah !== undefined;
  const activeTafsirAyah = isControlledTafsir ? tafsirAyah : selectedAyah;

  // Reset any in-flight programmatic curl cleanly when layout switches between 1-page and 2-page
  const prevIsTwoPageRef = useRef<boolean>(isTwoPage);
  useEffect(() => {
    if (prevIsTwoPageRef.current !== isTwoPage) {
      prevIsTwoPageRef.current = isTwoPage;
      dragCommittedTargetRef.current = null;
      setProgrammaticTurn(null);
      setSettledAnchorPage(anchorPage);
    }
  }, [isTwoPage, anchorPage]);

  // Determine whether an external anchorPage change (buttons/arrows) is a 1-spread step
  // that should play the smooth single-leaf curl animation, vs a completed drag or big jump.
  useEffect(() => {
    if (anchorPage === settledAnchorPage) return;

    if (dragCommittedTargetRef.current === anchorPage) {
      dragCommittedTargetRef.current = null;
      setProgrammaticTurn(null);
      setSettledAnchorPage(anchorPage);
      return;
    }

    const isOppositeTafsir =
      isDesktopViewport &&
      Boolean(activeTafsirAyah) &&
      isTwoPage &&
      desktopTafsirLayout === 'replace_opposite';
    const nextStep = stepSpreadPage(settledAnchorPage, 'next', isTwoPage, {
      isOppositeTafsirActive: isOppositeTafsir,
    });
    const prevStep = stepSpreadPage(settledAnchorPage, 'prev', isTwoPage, {
      isOppositeTafsirActive: isOppositeTafsir,
    });

    if (anchorPage === nextStep && anchorPage !== settledAnchorPage) {
      turnRequestCounterRef.current += 1;
      setProgrammaticTurn({
        id: turnRequestCounterRef.current,
        direction: 'next',
        targetAnchorPage: anchorPage,
      });
      return;
    }
    if (anchorPage === prevStep && anchorPage !== settledAnchorPage) {
      turnRequestCounterRef.current += 1;
      setProgrammaticTurn({
        id: turnRequestCounterRef.current,
        direction: 'prev',
        targetAnchorPage: anchorPage,
      });
      return;
    }

    // Large multi-page jump (e.g. Surah/Juz selector) -> settle immediately
    setProgrammaticTurn(null);
    setSettledAnchorPage(anchorPage);
  }, [
    anchorPage,
    settledAnchorPage,
    isDesktopViewport,
    activeTafsirAyah,
    isTwoPage,
    desktopTafsirLayout,
  ]);

  const handleProgrammaticTurnComplete = useCallback(
    (requestId: number) => {
      setProgrammaticTurn((current) => {
        if (!current || current.id !== requestId) return current;
        setSettledAnchorPage(current.targetAnchorPage);
        return null;
      });
    },
    []
  );

  // Use settledAnchorPage for visual layout during an in-flight programmatic curl so the
  // old spread stays underneath until the turning leaf finishes landing seamlessly.
  const visualAnchorPage = programmaticTurn ? settledAnchorPage : anchorPage;

  const spreadLayout = useMemo(
    () =>
      resolveSpreadLayout({
        anchorPage: visualAnchorPage,
        isTwoPage,
        isDesktopViewport,
        desktopTafsirLayout,
        isTafsirOpen: Boolean(activeTafsirAyah)
      }),
    [visualAnchorPage, isTwoPage, isDesktopViewport, desktopTafsirLayout, activeTafsirAyah]
  );

  const {
    rightPage,
    leftPage,
    visiblePages,
    readingPage,
    isOppositeTafsirActive,
    replaceRightSlotWithTafsir,
    replaceLeftSlotWithTafsir,
    showSideSlideOverPanel
  } = spreadLayout;

  useEffect(() => {
    onSpreadContextChange?.({
      isTwoPage,
      isOppositeTafsirActive,
      visiblePages,
      readingPage
    });
  }, [onSpreadContextChange, isTwoPage, isOppositeTafsirActive, visiblePages, readingPage]);

  const handleAyahsResolved = useCallback(
    (resolved: { page: number; ayahs: Ayah[] }) => {
      setResolvedByPage(prev => ({
        ...prev,
        [resolved.page]: resolved.ayahs
      }));
      onAyahsResolved?.(resolved);
    },
    [onAyahsResolved]
  );

  const handleToggleSpreadMode = (mode: 'single' | 'double') => {
    const saved = saveMushafSpreadMode(surface, mode);
    setSpreadModePref(saved);
  };

  const handleChangeTafsirLayout = (layout: MushafTafsirDesktopLayout) => {
    const saved = saveMushafTafsirLayout(surface, layout);
    setDesktopTafsirLayout(saved);
  };

  const setTafsirTarget = useCallback(
    (next: Ayah | null) => {
      if (onTafsirAyahChange) {
        onTafsirAyahChange(next);
      } else {
        onSelectAyah(next);
      }
    },
    [onTafsirAyahChange, onSelectAyah]
  );

  const handleSelectAyahFromPage = useCallback(
    (ayah: Ayah, ownerPage: number) => {
      if (ownerPage !== anchorPage) {
        onAnchorPageChange?.(ownerPage);
      }
      onSelectAyah(ayah);
      const shouldUpdateTafsir = autoOpenTafsirOnSelect || Boolean(activeTafsirAyah);
      if (shouldUpdateTafsir) {
        setActiveTafsirPage(ownerPage);
        if (onTafsirAyahChange) {
          onTafsirAyahChange(ayah);
        }
      }
    },
    [anchorPage, onAnchorPageChange, onSelectAyah, autoOpenTafsirOnSelect, activeTafsirAyah, onTafsirAyahChange]
  );

  const handleOpenPageTafsir = (targetPage: number, preferredLayout?: MushafTafsirDesktopLayout) => {
    const ayahs = resolvedByPage[targetPage];
    if (!ayahs?.length) return;
    if (preferredLayout) {
      handleChangeTafsirLayout(preferredLayout);
    }
    if (targetPage !== anchorPage) {
      onAnchorPageChange?.(targetPage);
    }
    setActiveTafsirPage(targetPage);
    setTafsirTarget(ayahs[0]);
  };

  const handleTafsirPaneSelectAyah = useCallback(
    (next: Ayah) => {
      setTafsirTarget(next);
      if (autoOpenTafsirOnSelect && surface !== 'session') {
        onSelectAyah(next);
      }
    },
    [autoOpenTafsirOnSelect, surface, onSelectAyah, setTafsirTarget]
  );

  const handleCloseTafsir = useCallback(() => {
    setActiveTafsirPage(null);
    setTafsirTarget(null);
    if (desktopTafsirLayout === 'replace_opposite') {
      const saved = saveMushafTafsirLayout(surface, 'panel');
      setDesktopTafsirLayout(saved);
    }
  }, [setTafsirTarget, desktopTafsirLayout, surface]);

  useEffect(() => {
    if (!showSideSlideOverPanel || !activeTafsirAyah) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleCloseTafsir();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSideSlideOverPanel, activeTafsirAyah, handleCloseTafsir]);

  // Determine which page owns the currently inspected ayah for index display & quick jump
  const inspectedOwnerPage = useMemo(() => {
    if (!activeTafsirAyah) return null;
    for (const pageNum of visiblePages) {
      const list = resolvedByPage[pageNum] || [];
      if (
        list.some(
          item =>
            item.surahNumber === activeTafsirAyah.surahNumber &&
            item.numberInSurah === activeTafsirAyah.numberInSurah
        )
      ) {
        return pageNum;
      }
    }
    return activeTafsirAyah.page || activeTafsirPage || readingPage;
  }, [activeTafsirAyah, visiblePages, resolvedByPage, activeTafsirPage, readingPage]);

  const activePageAyahs = inspectedOwnerPage ? resolvedByPage[inspectedOwnerPage] : undefined;
  const readingPageAyahs = resolvedByPage[readingPage];
  const syncReadingPageAction =
    isOppositeTafsirActive &&
    inspectedOwnerPage !== readingPage &&
    Boolean(readingPageAyahs?.length)
      ? {
          pageNumber: readingPage,
          onSync: () => handleOpenPageTafsir(readingPage)
        }
      : undefined;

  const spreadSlots = useMemo(
    () => (isTwoPage ? [rightPage, leftPage] : [readingPage]),
    [isTwoPage, rightPage, leftPage, readingPage]
  );

  const isMushafZoomedIn = appZoomPercent > 100;
  const spreadMaxWidthCss = useMemo(
    () =>
      computeMushafSpreadMaxWidthCss({
        surface,
        isTwoPage,
        distractionFree,
        isOppositeTafsirActive,
        zoomPercent: appZoomPercent,
      }),
    [surface, isTwoPage, distractionFree, isOppositeTafsirActive, appZoomPercent]
  );

  const canStepPrev = isTwoPage && !isOppositeTafsirActive ? rightPage > 1 : readingPage > 1;
  const canStepNext = isTwoPage && !isOppositeTafsirActive ? leftPage < 604 : readingPage < 604;

  const handleSideStep = (direction: 'prev' | 'next') => {
    const target = stepSpreadPage(readingPage, direction, isTwoPage, {
      isOppositeTafsirActive,
    });
    if (target !== anchorPage) {
      onAnchorPageChange?.(target);
    }
  };

  return (
    <div className={`mx-auto w-full ${maxWidthClass} space-y-2`} style={{ overflowAnchor: 'none' }}>
      {/* Ultra-Compact Spread & Opposite-Page Tafsir Bar (hidden in Mushaf-Only distraction-free mode) */}
      {!distractionFree && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--wird-radius-card)] border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)]/85 px-3 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] tabular-nums pe-1">
            {isOppositeTafsirActive
              ? `ص ${readingPage} · التفسير مقابلها`
              : isTwoPage
                ? `ص ${rightPage}–${leftPage}`
                : `ص ${readingPage}`}
          </span>

          {visiblePages.length > 1 ? (
            <label className="inline-flex items-center gap-1 rounded-[var(--wird-radius-control)] border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2 min-h-9">
              <BookOpen className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
              <select
                aria-label="تفسير صفحة من العرض المزدوج"
                value=""
                onChange={e => {
                  const chosen = Number(e.target.value);
                  if (Number.isInteger(chosen) && chosen > 0) {
                    handleOpenPageTafsir(chosen);
                  }
                }}
                className="bg-transparent text-xs font-bold text-[var(--wird-text)] py-1 focus:outline-none cursor-pointer"
              >
                <option value="">تفسير الصفحة...</option>
                {visiblePages.map(pageNum => (
                  <option
                    key={`page-tafsir-${pageNum}`}
                    value={pageNum}
                    disabled={!resolvedByPage[pageNum]?.length}
                  >
                    تفسير صفحة {pageNum}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <button
              type="button"
              disabled={!resolvedByPage[readingPage]?.length}
              onClick={() => handleOpenPageTafsir(readingPage)}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-[var(--wird-radius-control)] border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2.5 py-1 font-bold text-[var(--wird-text)] hover:border-[var(--wird-accent)] disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              <span>تفسير صفحة {readingPage}</span>
            </button>
          )}

          {/* Direct 1-tap Opposite-Page Tafsir shortcut in 2-page desktop mode */}
          {isDesktopViewport && isTwoPage && (
            <button
              type="button"
              aria-pressed={isOppositeTafsirActive}
              disabled={!isOppositeTafsirActive && !resolvedByPage[readingPage]?.length}
              onClick={() => {
                if (isOppositeTafsirActive) {
                  handleCloseTafsir();
                } else {
                  handleOpenPageTafsir(readingPage, 'replace_opposite');
                }
              }}
              className={`min-h-9 inline-flex items-center gap-1.5 rounded-[var(--wird-radius-control)] border px-2.5 py-1 font-bold transition-colors whitespace-nowrap disabled:opacity-40 ${
                isOppositeTafsirActive
                  ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                  : 'bg-[var(--wird-surface)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] border-[var(--wird-border-gold)] hover:bg-[var(--wird-accent-soft)]'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
              <span>{isOppositeTafsirActive ? 'العودة لعرض الصفحتين' : 'عرض التفسير مكان المقابلة'}</span>
            </button>
          )}
        </div>

        {isDesktopViewport && (
          <div
            role="group"
            aria-label="نمط صفحات المصحف المطبوع"
            className="inline-flex rounded-[var(--wird-radius-control)] border border-[var(--wird-border)] bg-[var(--wird-surface)] p-0.5"
          >
            <button
              type="button"
              aria-pressed={isTwoPage}
              onClick={() => handleToggleSpreadMode('double')}
              className={`min-h-8 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition-colors whitespace-nowrap ${
                isTwoPage
                  ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)]'
                  : 'text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>صفحتان</span>
            </button>
            <button
              type="button"
              aria-pressed={!isTwoPage}
              onClick={() => handleToggleSpreadMode('single')}
              className={`min-h-8 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition-colors whitespace-nowrap ${
                !isTwoPage
                  ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)]'
                  : 'text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>صفحة</span>
            </button>
          </div>
        )}
      </div>
      )}

      {/* Main Facing Spread inside Viewport-Fitted Fixed-Aspect Stage + Flanking RTL Turn Buttons */}
      <div className="flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-3" dir="rtl" style={{ overflowAnchor: 'none' }}>
        {/* Flanking Right Arrow = Previous Page in RTL (Wide Desktop >=1280px so 1024px spreads stay spacious) */}
        {isDesktopViewport && onAnchorPageChange && (
          <div className="hidden xl:flex items-center shrink-0">
            <button
              type="button"
              disabled={!canStepPrev}
              onClick={() => handleSideStep('prev')}
              aria-label="الصفحة السابقة من الجانب"
              title="الصفحة السابقة"
              className="w-11 h-11 rounded-full border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-text)] hover:border-[var(--wird-accent)] hover:bg-[var(--wird-accent-soft)] disabled:opacity-30 shadow-xs inline-flex items-center justify-center transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        )}

        <div
          className={`w-full min-w-0 flex-1 ${isMushafZoomedIn ? 'overflow-x-auto pb-2' : ''}`}
          style={{ overflowAnchor: 'none' }}
        >
        <div
          data-testid="mushaf-spread-scaler"
          data-mushaf-zoom={appZoomPercent}
          className={`mx-auto ${isMushafZoomedIn ? 'shrink-0' : 'w-full min-w-0'}`}
          style={
            isMushafZoomedIn
              ? {
                  width: spreadMaxWidthCss,
                  maxWidth: 'none',
                  overflowAnchor: 'none',
                }
              : {
                  maxWidth: spreadMaxWidthCss,
                  overflowAnchor: 'none',
                }
          }
        >
          {isOppositeTafsirActive && activeTafsirAyah ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3.5 items-stretch">
              {spreadSlots.map((pageNum, slotIdx) => {
                const shouldReplaceThisSlot =
                  (pageNum === rightPage && replaceRightSlotWithTafsir) ||
                  (pageNum === leftPage && replaceLeftSlotWithTafsir);

                if (shouldReplaceThisSlot) {
                  return (
                    <section
                      key={`opposite-tafsir-slot-${slotIdx}`}
                      aria-label="التفسير بدلاً من الصفحة المقابلة"
                      className="relative min-w-0 min-h-[460px] md:min-h-[500px] md:h-full rounded-[var(--wird-radius-card)] border border-[var(--wird-border-gold)] shadow-lg overflow-hidden bg-[var(--wird-surface)]"
                    >
                      <div className="h-full md:absolute md:inset-0 flex flex-col min-h-0">
                        <TafsirContentPane
                          ayah={activeTafsirAyah}
                          onSelectAyah={handleTafsirPaneSelectAyah}
                          onClose={handleCloseTafsir}
                          returnToMushafLabel="العودة لصفحة المصحف"
                          pageNumber={inspectedOwnerPage || pageNum}
                          pageAyahs={activePageAyahs}
                          desktopLayout={desktopTafsirLayout}
                          onChangeDesktopLayout={handleChangeTafsirLayout}
                          syncReadingPageAction={syncReadingPageAction}
                          compactHeader
                        />
                      </div>
                    </section>
                  );
                }

                return (
                  <div key={`opposite-mushaf-slot-${slotIdx}`} className="min-w-0">
                    <MushafPaperFlipStage
                      anchorPage={readingPage}
                      isTwoPage={false}
                      canTurnNext={readingPage < 604}
                      canTurnPrev={readingPage > 1}
                      onTurnNext={() => {
                        const target = stepSpreadPage(readingPage, 'next', isTwoPage, {
                          isOppositeTafsirActive: true,
                        });
                        dragCommittedTargetRef.current = target;
                        onAnchorPageChange?.(target);
                      }}
                      onTurnPrev={() => {
                        const target = stepSpreadPage(readingPage, 'prev', isTwoPage, {
                          isOppositeTafsirActive: true,
                        });
                        dragCommittedTargetRef.current = target;
                        onAnchorPageChange?.(target);
                      }}
                      ribbons={ribbons}
                      visiblePages={visiblePages}
                      programmaticTurn={programmaticTurn}
                      onProgrammaticTurnComplete={handleProgrammaticTurnComplete}
                      isZoomedIn={isMushafZoomedIn}
                    >
                      <QuranMushafFacsimilePage
                        page={pageNum}
                        onAyahsResolved={handleAyahsResolved}
                        selectedAyah={autoOpenTafsirOnSelect ? (activeTafsirAyah || selectedAyah) : (selectedAyah || activeTafsirAyah)}
                        playingAyah={playingAyah}
                        onSelectAyah={ayah => handleSelectAyahFromPage(ayah, pageNum)}
                        onFallback={onFallback}
                        maxWidthClass="max-w-none"
                        sessionAyahKeys={sessionAyahKeys}
                        bookHalf="single"
                        showPageHeader
                        isActiveReadingPage={pageNum === readingPage}
                      />
                    </MushafPaperFlipStage>
                  </div>
                );
              })}
            </div>
          ) : (
            <MushafPaperFlipStage
              anchorPage={readingPage}
              isTwoPage={isTwoPage}
              canTurnNext={isTwoPage ? leftPage < 604 : readingPage < 604}
              canTurnPrev={isTwoPage ? rightPage > 1 : readingPage > 1}
              onTurnNext={() => {
                const target = stepSpreadPage(readingPage, 'next', isTwoPage, {
                  isOppositeTafsirActive: false,
                });
                dragCommittedTargetRef.current = target;
                onAnchorPageChange?.(target);
              }}
              onTurnPrev={() => {
                const target = stepSpreadPage(readingPage, 'prev', isTwoPage, {
                  isOppositeTafsirActive: false,
                });
                dragCommittedTargetRef.current = target;
                onAnchorPageChange?.(target);
              }}
              ribbons={ribbons}
              visiblePages={visiblePages}
              programmaticTurn={programmaticTurn}
              onProgrammaticTurnComplete={handleProgrammaticTurnComplete}
              isZoomedIn={isMushafZoomedIn}
            >
              <div
                className={`grid items-stretch ${
                  isTwoPage ? 'grid-cols-1 md:grid-cols-2 gap-0' : 'grid-cols-1'
                }`}
              >
                {spreadSlots.map((pageNum, slotIdx) => (
                  <div key={`spread-slot-${slotIdx}`} className="min-w-0 h-full">
                    <QuranMushafFacsimilePage
                      page={pageNum}
                      onAyahsResolved={handleAyahsResolved}
                      selectedAyah={autoOpenTafsirOnSelect ? (activeTafsirAyah || selectedAyah) : (selectedAyah || activeTafsirAyah)}
                      playingAyah={playingAyah}
                      onSelectAyah={ayah => handleSelectAyahFromPage(ayah, pageNum)}
                      onFallback={onFallback}
                      maxWidthClass="max-w-none"
                      sessionAyahKeys={sessionAyahKeys}
                      bookHalf={
                        isTwoPage
                          ? pageNum === rightPage
                            ? 'right'
                            : 'left'
                          : 'single'
                      }
                      showPageHeader={isTwoPage}
                      isActiveReadingPage={pageNum === readingPage}
                    />
                  </div>
                ))}
              </div>
            </MushafPaperFlipStage>
          )}
        </div>
        </div>

        {/* Flanking Left Arrow = Next Page in RTL (Wide Desktop >=1280px so 1024px spreads stay spacious) */}
        {isDesktopViewport && onAnchorPageChange && (
          <div className="hidden xl:flex items-center shrink-0">
            <button
              type="button"
              disabled={!canStepNext}
              onClick={() => handleSideStep('next')}
              aria-label="الصفحة التالية من الجانب"
              title="الصفحة التالية"
              className="w-11 h-11 rounded-full border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-text)] hover:border-[var(--wird-accent)] hover:bg-[var(--wird-accent-soft)] disabled:opacity-30 shadow-xs inline-flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>

      {/* Desktop Bottom-Up Half-Page Tafsir Sheet (portaled to document.body so zoom/transform ancestors never trap fixed positioning) */}
      {showSideSlideOverPanel && activeTafsirAyah && (() => {
        const bottomSheetNode = (
          <>
            <div
              aria-hidden="true"
              onClick={handleCloseTafsir}
              className="fixed inset-0 z-[94] bg-black/25 backdrop-blur-[1.5px] transition-opacity animate-in fade-in duration-150"
            />
            <div className="fixed inset-x-0 bottom-0 z-[95] pointer-events-none flex justify-center px-3 sm:px-6 pb-0 sm:pb-3">
              <aside
                aria-label="نافذة التفسير السفلية"
                className="pointer-events-auto w-full max-w-3xl h-[min(56dvh,540px)] min-h-[320px] max-h-[68dvh] rounded-t-2xl sm:rounded-2xl border border-[var(--wird-border-gold)] shadow-2xl overflow-hidden flex flex-col bg-[var(--wird-surface)] animate-in slide-in-from-bottom-8 duration-200"
              >
                <div
                  aria-hidden="true"
                  className="flex justify-center pt-2 pb-0.5 shrink-0 bg-[var(--wird-surface-muted)]"
                >
                  <span className="h-1 w-10 rounded-full bg-[var(--wird-border-strong)]" />
                </div>
                <div className="flex-1 min-h-0 flex flex-col">
                  <TafsirContentPane
                    ayah={activeTafsirAyah}
                    onSelectAyah={handleTafsirPaneSelectAyah}
                    onClose={handleCloseTafsir}
                    pageNumber={inspectedOwnerPage || readingPage}
                    pageAyahs={activePageAyahs}
                    desktopLayout={isTwoPage ? desktopTafsirLayout : undefined}
                    onChangeDesktopLayout={isTwoPage ? handleChangeTafsirLayout : undefined}
                    compactHeader
                  />
                </div>
              </aside>
            </div>
          </>
        );
        return typeof document !== 'undefined' && document.body
          ? createPortal(bottomSheetNode, document.body)
          : bottomSheetNode;
      })()}

      {/* Mobile Modal Tafsir Sheet */}
      {!isDesktopViewport && activeTafsirAyah && (
        <TafsirSheet
          ayah={activeTafsirAyah}
          onSelectAyah={handleTafsirPaneSelectAyah}
          onClose={handleCloseTafsir}
          pageNumber={inspectedOwnerPage || readingPage}
          pageAyahs={activePageAyahs}
        />
      )}
    </div>
  );
};
