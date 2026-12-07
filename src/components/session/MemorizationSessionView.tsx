import React, { useState, useRef, useEffect, useId, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Pause,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  Volume2,
  BookOpen,
  ArrowRight,
  Flame,
  Award,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  BookText,
  FileImage,
  Repeat,
  AlertTriangle,
  Link2,
  Check,
  Loader2,
  X
} from 'lucide-react';
import { ALL_SURAHS } from '../../data/quranMeta';
import { loadSurahVerses, getAyahWords, loadSimpleAyahText, loadSimpleAyahRange } from '../../data/quranDataLoader';
import { QuranBasmala } from '../shared/QuranBasmala';
import { Ayah, ReciterId, UserProfile } from '../../types/quran';
import { RECITERS, computeGlobalAyahNumber, formatAyahAudioUrl, getLicensedAyahAudioUrl, resolveApprovedOfflineReciterId } from '../../services/audioService';
import { offlineQuranAudioLibrary } from '../../services/offlineQuranAudioLibrary';
import { createSecureId } from '../../services/secureId';
import { QuranAudioQueueController } from '../../services/audioQueueController';
import {
  getSavedAudioRepeatCount,
  getSavedPlaybackRate,
  getSavedPreferredReciter,
  getSavedSegmentRepeatCount,
  normalizeAyahSegmentRepeatCount,
  saveAudioRepeatCount,
  savePlaybackRate,
  savePreferredReciter,
  saveSegmentRepeatCount,
  subscribeAudioPreferences
} from '../../services/audioPreferences';
import type { AudioRepeatCount, PlaybackRate } from '../../services/audioPreferences';
import { globalAudioCoordinator } from '../../services/globalAudioCoordinator';
import { AudioPlaybackRateControl } from '../shared/AudioPlaybackRateControl';
import { attachAyahRepeatHandler } from '../../services/audioRepeatController';
import { SessionTafsirPanel } from './SessionTafsirPanel';
import { SelfRecitationRecorderCard } from './SelfRecitationRecorderCard';
import { PrintedMushafSpread, type PrintedMushafSpreadContext } from '../library/PrintedMushafSpread';
import { TafsirSheet } from '../library/TafsirSheet';
import { stepSpreadPage } from '../../services/mushafSpreadService';
import {
  DEFAULT_MEMORIZATION_DISPLAY_PREFERENCES,
  getMemorizationDisplayPreferences,
  saveMemorizationDisplayPreferences,
  type MemorizationDisplayPreferences,
  type MemorizationSessionPageWidth
} from '../../services/memorizationDisplayPreferences';
import {
  confirmAyahMastery,
  confirmFinalSegmentMastery,
  getRecommendedLinkRange,
  getSavedStudyMethod,
  loadCumulativeSessionProgress,
  normalizeCumulativeMethod,
  recordListeningProgress,
  recordRecallVerification,
  resetAyahStageForReview,
  saveCumulativeSessionProgress,
  savePreferredCumulativeMethod,
  saveStudyMethod,
  type CumulativeMemorizationMethod,
  type CumulativeSessionProgress,
  type CumulativeWindowSize
} from '../../services/cumulativeLinkingService';
import { CumulativeMemorizationStudio } from './CumulativeMemorizationStudio';

const SESSION_PAGE_WIDTH_CLASSES: Record<MemorizationSessionPageWidth, string> = {
  comfortable: 'max-w-5xl',
  wide: 'max-w-6xl',
  full: 'max-w-none'
};

const PRINTED_SESSION_PAGE_WIDTH_CLASSES: Record<MemorizationSessionPageWidth, string> = {
  comfortable: 'max-w-7xl',
  wide: 'max-w-7xl',
  full: 'max-w-none'
};

interface MemorizationSessionViewProps {
  initialSurahNumber?: number;
  initialStartAyah?: number;
  initialEndAyah?: number;
  mode?: 'memorize' | 'review';
  profile: UserProfile;
  onCompleteSession: (memorizedAyahs: number, reviewedPages: number, minutes: number, taskName: string, mode?: 'memorize' | 'review') => boolean | Promise<boolean>;
  onAddVerseToRevision?: (surahNumber: number, surahName: string, ayahNumber: number, text: string, notes: string, mutationId: string) => boolean | Promise<boolean>;
  onRangeChange?: (surahNumber: number, startAyah: number, endAyah: number) => void;
  onExit: () => void;
  onProgressChange?: (inProgress: boolean) => void;
  onToast?: (message: string, type?: 'success' | 'warn' | 'error' | 'info') => void;
}

export const MemorizationSessionView: React.FC<MemorizationSessionViewProps> = ({
  initialSurahNumber = 67, // Default Al-Mulk
  initialStartAyah = 1,
  initialEndAyah = 5,
  mode = 'memorize',
  profile,
  onCompleteSession,
  onAddVerseToRevision,
  onRangeChange,
  onExit,
  onProgressChange,
  onToast
}) => {
  const [surahNumber, setSurahNumber] = useState(initialSurahNumber);
  const [startAyah, setStartAyah] = useState(() => Math.max(1, initialStartAyah));
  const [endAyah, setEndAyah] = useState(() => {
    const initialMeta = ALL_SURAHS[initialSurahNumber - 1] || ALL_SURAHS[66];
    const safeStart = Math.min(Math.max(1, initialStartAyah || 1), initialMeta.versesCount);
    return Math.min(Math.max(safeStart, initialEndAyah || initialMeta.versesCount), initialMeta.versesCount);
  });
  const [isRangeEditorOpen, setIsRangeEditorOpen] = useState(false);
  const [cumulativeProgress, setCumulativeProgress] = useState<CumulativeSessionProgress>(() =>
    loadCumulativeSessionProgress(
      initialSurahNumber,
      Math.max(1, initialStartAyah),
      Math.min(
        Math.max(Math.max(1, initialStartAyah), initialEndAyah || (ALL_SURAHS[initialSurahNumber - 1] || ALL_SURAHS[66]).versesCount),
        (ALL_SURAHS[initialSurahNumber - 1] || ALL_SURAHS[66]).versesCount
      )
    )
  );
  const [currentAyahIndex, setCurrentAyahIndex] = useState(() => Math.max(0, cumulativeProgress.currentIndex));
  const [allSurahAyahs, setAllSurahAyahs] = useState<Ayah[]>([]);
  const [isLoadingAyahs, setIsLoadingAyahs] = useState(true);
  const [loadRetry, setLoadRetry] = useState(0);

  const [activeReciter, setActiveReciter] = useState<ReciterId>(() =>
    getSavedPreferredReciter(profile.preferredReciter || 'alafasy')
  );

  useEffect(() => {
    const meta = ALL_SURAHS[initialSurahNumber - 1] || ALL_SURAHS[66];
    const safeStart = Math.min(Math.max(1, initialStartAyah || 1), meta.versesCount);
    const safeEnd = Math.min(Math.max(safeStart, initialEndAyah || meta.versesCount), meta.versesCount);
    setSurahNumber(meta.number);
    setStartAyah(safeStart);
    setEndAyah(safeEnd);
    const restored = loadCumulativeSessionProgress(meta.number, safeStart, safeEnd);
    setCumulativeProgress(restored);
    setStudyMethod(getSavedStudyMethod(meta.number, safeStart, safeEnd));
    setCurrentAyahIndex(Math.min(restored.currentIndex, Math.max(0, safeEnd - safeStart)));
  }, [initialSurahNumber, initialStartAyah, initialEndAyah]);

  // Load only the active surah's verses into the memorization session.
  const surahMeta = ALL_SURAHS.find(s => s.number === surahNumber) || ALL_SURAHS[66];
  useEffect(() => {
    let cancelled = false;
    setAllSurahAyahs([]);
    setIsLoadingAyahs(true);
    loadSurahVerses(surahNumber)
      .then(ayahs => { if (!cancelled) setAllSurahAyahs(ayahs); })
      .catch(error => { if (!cancelled) console.error('[WIRD Session] Failed to load Surah ' + surahNumber, error); })
      .finally(() => { if (!cancelled) setIsLoadingAyahs(false); });
    return () => { cancelled = true; };
  }, [surahNumber, loadRetry]);
  
  // Filter ayahs within selected range
  const sessionAyahs = useMemo(
    () =>
      allSurahAyahs.length > 0
        ? allSurahAyahs.filter(a => a.numberInSurah >= startAyah && a.numberInSurah <= endAyah)
        : [],
    [allSurahAyahs, startAyah, endAyah]
  );

  // Pre-cache only approved licensed active-session recitation files (bounded in SW).
  useEffect(() => {
    if (!sessionAyahs.length || currentAyahIndex % 10 !== 0 || !('serviceWorker' in navigator)) return;
    let cancelled = false;
    const urls = sessionAyahs.slice(currentAyahIndex, currentAyahIndex + 20)
      .map(ayah => getLicensedAyahAudioUrl(surahNumber, ayah.numberInSurah, activeReciter))
      .filter(descriptor => !descriptor.streamOnly)
      .map(descriptor => descriptor.url);
    if (!urls.length) return;
    navigator.serviceWorker.ready
      .then(registration => {
        if (cancelled) return;
        const worker = navigator.serviceWorker.controller || registration.active || registration.waiting;
        worker?.postMessage({ type: 'WIRD_CACHE_SESSION_AUDIO', urls });
      })
      .catch(error => console.warn('[WIRD Session] Audio cache unavailable:', error));
    return () => { cancelled = true; };
  }, [surahNumber, activeReciter, sessionAyahs, currentAyahIndex]);

  const currentAyah: Ayah | undefined = sessionAyahs[currentAyahIndex];

  const [displayPreferences, setDisplayPreferences] = useState<MemorizationDisplayPreferences>(
    () => getMemorizationDisplayPreferences()
  );
  useEffect(() => {
    saveMemorizationDisplayPreferences(displayPreferences);
  }, [displayPreferences]);
  const updateDisplayPreferences = useCallback((updates: Partial<MemorizationDisplayPreferences>) => {
    setDisplayPreferences(previous => ({ ...previous, ...updates }));
  }, []);

  const settingsPanelId = useId();
  const settingsStorageKey = 'wird:memorization-display-panel-open:v1';
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') return false;
    try {
      return localStorage.getItem(settingsStorageKey) === 'true';
    } catch {
      return false;
    }
  });
  const settingsToggleRef = useRef<HTMLButtonElement | null>(null);
  const setSettingsOpenPersist = useCallback((nextValue: boolean | ((prev: boolean) => boolean)) => {
    setIsSettingsOpen(prev => {
      const next = typeof nextValue === 'function' ? nextValue(prev) : nextValue;
      try { localStorage.setItem(settingsStorageKey, String(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSettingsOpenPersist(false);
        settingsToggleRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSettingsOpen, setSettingsOpenPersist]);

  const [pageDisplayTexts, setPageDisplayTexts] = useState<string[]>([]);
  const [pageDisplayError, setPageDisplayError] = useState(false);
  const activePageAyahRef = useRef<HTMLButtonElement | null>(null);
  const sessionPages = useMemo(
    () => Array.from(new Set(sessionAyahs.map(ayah => ayah.page))).sort((a, b) => a - b),
    [sessionAyahs]
  );
  const sessionAyahKeys = useMemo(
    () => new Set(sessionAyahs.map(ayah => `${ayah.surahNumber}:${ayah.numberInSurah}`)),
    [sessionAyahs]
  );
  const [printedPage, setPrintedPage] = useState<number>(() => currentAyah?.page || 1);
  const [printedSpreadContext, setPrintedSpreadContext] = useState<PrintedMushafSpreadContext | null>(null);
  const manualPrintedBrowseRef = useRef(false);
  const lastSyncedAyahNumRef = useRef<number | null>(null);
  const [outOfRangeNotice, setOutOfRangeNotice] = useState<string | null>(null);
  const [printedTafsirAyah, setPrintedTafsirAyah] = useState<Ayah | null>(null);
  const [isCompleting, setIsCompleting] = useState(false);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [awaitingFinalConfirm, setAwaitingFinalConfirm] = useState(false);
  const modalConfirmButtonRef = useRef<HTMLButtonElement | null>(null);

  const prevSyncedTafsirAyahNumberRef = useRef<number | null>(null);

  useEffect(() => {
    if (!currentAyah?.page) return;
    const ayahChanged = lastSyncedAyahNumRef.current !== currentAyah.number;
    lastSyncedAyahNumRef.current = currentAyah.number;
    if (!ayahChanged) return;
    manualPrintedBrowseRef.current = false;
    const alreadyVisible =
      printedSpreadContext?.visiblePages?.includes(currentAyah.page) &&
      !printedSpreadContext.isOppositeTafsirActive;
    if (!alreadyVisible) {
      setPrintedPage(currentAyah.page);
    }
  }, [currentAyah?.number, currentAyah?.page, printedSpreadContext]);

  // Keep open session Tafsir synced when advancing verses in the memorization session
  useEffect(() => {
    const prevNum = prevSyncedTafsirAyahNumberRef.current;
    prevSyncedTafsirAyahNumberRef.current = currentAyah?.number ?? null;
    if (!currentAyah || prevNum === null || prevNum === currentAyah.number) return;
    setPrintedTafsirAyah(existing => {
      if (!existing) return null;
      return existing.number === prevNum ? currentAyah : existing;
    });
  }, [currentAyah]);

  const handleToggleCurrentAyahTafsir = useCallback(() => {
    if (!currentAyah) return;
    setPrintedTafsirAyah(existing => {
      const isSameOpen =
        existing &&
        existing.surahNumber === currentAyah.surahNumber &&
        existing.numberInSurah === currentAyah.numberInSurah;
      return isSameOpen ? null : currentAyah;
    });
    if (displayPreferences.viewMode === 'page' && displayPreferences.mushafStyle === 'printed') {
      manualPrintedBrowseRef.current = false;
      setOutOfRangeNotice(null);
      setPrintedPage(currentAyah.page);
    }
  }, [currentAyah, displayPreferences.viewMode, displayPreferences.mushafStyle]);

  useEffect(() => {
    if (!awaitingFinalConfirm) return;
    const timer = window.setTimeout(() => {
      modalConfirmButtonRef.current?.focus();
    }, 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isCompleting) {
        setAwaitingFinalConfirm(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [awaitingFinalConfirm, isCompleting]);

  useEffect(() => {
    if (
      isLoadingAyahs ||
      sessionAyahs.length === 0 ||
      sessionAyahs[0].surahNumber !== surahNumber
    ) {
      setPageDisplayTexts([]);
      setPageDisplayError(false);
      return;
    }
    let cancelled = false;
    setPageDisplayTexts([]);
    setPageDisplayError(false);
    const rangeStart = sessionAyahs[0].numberInSurah;
    const rangeEnd = sessionAyahs[sessionAyahs.length - 1].numberInSurah;
    loadSimpleAyahRange(surahNumber, rangeStart, rangeEnd)
      .then(texts => {
        if (cancelled) return;
        if (
          texts.length !== sessionAyahs.length ||
          texts.some(item => typeof item !== 'string' || item.trim().length === 0)
        ) {
          throw new Error('Verified Tanzil Simple range did not match the selected memorization range.');
        }
        setPageDisplayTexts(texts);
      })
      .catch(error => {
        if (cancelled) return;
        console.error('[WIRD Session] Whole-session verified text unavailable:', error);
        setPageDisplayError(true);
      });
    return () => { cancelled = true; };
  }, [isLoadingAyahs, surahNumber, sessionAyahs]);

  // Keep the selected verse visible when the user jumps from the sticky selector or the page list.
  useEffect(() => {
    if (displayPreferences.viewMode !== 'page' || displayPreferences.mushafStyle !== 'connected') return;
    if (pageDisplayTexts.length !== sessionAyahs.length) return;
    activePageAyahRef.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  }, [currentAyahIndex, displayPreferences.viewMode, displayPreferences.mushafStyle, pageDisplayTexts.length, sessionAyahs.length]);

  // 1. Audio recitation state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(() => getSavedPlaybackRate());
  const [audioRepeatCount, setAudioRepeatCount] = useState<AudioRepeatCount>(() => getSavedAudioRepeatCount());
  const [segmentRepeatCount, setSegmentRepeatCount] = useState<AudioRepeatCount>(() => getSavedSegmentRepeatCount());
  const [segmentStartIndex, setSegmentStartIndex] = useState(0);
  const [segmentEndIndex, setSegmentEndIndex] = useState(Math.max(0, sessionAyahs.length - 1));
  const [isSegmentPlaying, setIsSegmentPlaying] = useState(false);
  const [isSegmentPaused, setIsSegmentPaused] = useState(false);
  const [segmentProgress, setSegmentProgress] = useState<{ ayahNumber: number; cycle: number; ayahIteration: number } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const segmentAudioQueueRef = useRef<QuranAudioQueueController | null>(null);
  const activeObjectUrlRevokersRef = useRef<Set<() => void>>(new Set());
  const playbackRequestSeqRef = useRef(0);
  const queueAdvanceRef = useRef(false);
  const currentAyahIndexRef = useRef(currentAyahIndex);
  const playbackIterationRef = useRef(1);
  const repeatTargetRef = useRef<number | null>(audioRepeatCount === -1 ? null : audioRepeatCount);
  const completionInProgressRef = useRef(false);
  const stopAudioRef = useRef<() => void>(() => {});

  // Track 3: Durable 5-stage Cumulative Linking & Instant Weak-Verse Capture
  const [studyMethod, setStudyMethod] = useState<'free' | 'cumulative_linking'>(() =>
    getSavedStudyMethod(
      initialSurahNumber,
      Math.max(1, initialStartAyah),
      Math.min(
        Math.max(Math.max(1, initialStartAyah), initialEndAyah || (ALL_SURAHS[initialSurahNumber - 1] || ALL_SURAHS[66]).versesCount),
        (ALL_SURAHS[initialSurahNumber - 1] || ALL_SURAHS[66]).versesCount
      )
    )
  );
  const [masteryFeedback, setMasteryFeedback] = useState<string | null>(null);
  const [isCumulativePlaying, setIsCumulativePlaying] = useState(false);
  const [weakMarkedAyahs, setWeakMarkedAyahs] = useState<Set<string>>(new Set());
  const [isCapturingWeakVerse, setIsCapturingWeakVerse] = useState(false);
  const [weakCaptureFeedback, setWeakCaptureFeedback] = useState<{ ayahKey: string; message: string; success: boolean } | null>(null);
  const weakCaptureMutationIdsRef = useRef<Map<string, string>>(new Map());
  const weakCaptureInFlightRef = useRef(false);

  const masteredIndices = useMemo(
    () => new Set(cumulativeProgress.masteredIndices),
    [cumulativeProgress.masteredIndices]
  );
  const recallVerifiedIndices = useMemo(
    () => new Set(cumulativeProgress.recallVerifiedIndices),
    [cumulativeProgress.recallVerifiedIndices]
  );

  useEffect(() => {
    saveCumulativeSessionProgress({
      ...cumulativeProgress,
      currentIndex: currentAyahIndex
    });
  }, [cumulativeProgress, currentAyahIndex]);

  const handlePlaybackRateChange = (rate: PlaybackRate) => {
    const savedRate = savePlaybackRate(rate);
    setPlaybackRate(savedRate);
    if (audioRef.current) audioRef.current.playbackRate = savedRate;
    segmentAudioQueueRef.current?.setPlaybackRate(savedRate);
  };

  const handleAudioRepeatCountChange = (count: AudioRepeatCount) => {
    const savedCount = saveAudioRepeatCount(count);
    repeatTargetRef.current = savedCount === -1 ? null : savedCount;
    setAudioRepeatCount(savedCount);
    segmentAudioQueueRef.current?.setAyahRepeatCount(normalizeAyahSegmentRepeatCount(savedCount));
  };

  const handleSegmentRepeatCountChange = (count: AudioRepeatCount) => {
    const savedCount = saveSegmentRepeatCount(count);
    setSegmentRepeatCount(savedCount);
    segmentAudioQueueRef.current?.setRepeatCount(savedCount === -1 ? null : savedCount);
  };

  const handleReciterChange = (reciterId: ReciterId) => {
    stopAudioRef.current();
    const prefs = savePreferredReciter(reciterId);
    setActiveReciter(prefs.preferredReciter);
  };

  // 2. Progressive word masking: 0 = none, 1 = 30%, 2 = 60%, 3 = 100% (hidden)
  const [maskLevel, setMaskLevel] = useState<number>(0);
  const [revealedWordIndices, setRevealedWordIndices] = useState<Set<number>>(new Set());

  // 3. Repetition counter
  const [repeatCount, setRepeatCount] = useState(0);
  const targetRepeats = profile.repetitionTarget || 10;

  // Session elapsed timer
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsElapsed(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    onProgressChange?.(repeatCount > 0 && !isCompleted);
  }, [repeatCount, isCompleted, onProgressChange]);

  // Keyboard shortcut: Spacebar repeats only when focus is outside interactive controls.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('button, a, input, select, textarea, [contenteditable="true"], [role="button"], [role="link"]')) return;
      event.preventDefault();
      setRepeatCount(count => count + 1);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Reset revealed words when ayah or mask changes
  useEffect(() => {
    currentAyahIndexRef.current = currentAyahIndex;
  }, [currentAyahIndex]);

  useEffect(() => {
    setSegmentStartIndex(0);
    setSegmentEndIndex(Math.max(0, sessionAyahs.length - 1));
  }, [sessionAyahs.length, surahNumber, startAyah, endAyah]);

  const revokeAllActiveAudioUrls = useCallback(() => {
    for (const revoke of activeObjectUrlRevokersRef.current) {
      try { revoke(); } catch { /* ignore */ }
    }
    activeObjectUrlRevokersRef.current.clear();
  }, []);

  const handleStopAudio = useCallback(() => {
    playbackRequestSeqRef.current += 1;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.onplaying = null;
      audioRef.current.pause();
      audioRef.current = null;
      setIsPlaying(false);
      setIsAudioLoading(false);
    }
    segmentAudioQueueRef.current?.stop();
    segmentAudioQueueRef.current = null;
    setIsSegmentPlaying(false);
    setIsSegmentPaused(false);
    setIsCumulativePlaying(false);
    setSegmentProgress(null);
    queueAdvanceRef.current = false;
    playbackIterationRef.current = 1;
    revokeAllActiveAudioUrls();
    globalAudioCoordinator.releaseFocus('session');
  }, [revokeAllActiveAudioUrls]);
  stopAudioRef.current = handleStopAudio;

  useEffect(() => {
    const unregisterAudio = globalAudioCoordinator.register('session', () => stopAudioRef.current());
    const unsubscribePrefs = subscribeAudioPreferences(prefs => {
      setActiveReciter(prev => {
        if (prev !== prefs.preferredReciter) {
          stopAudioRef.current();
          return prefs.preferredReciter;
        }
        return prev;
      });
      setPlaybackRate(prefs.playbackRate);
      if (audioRef.current) audioRef.current.playbackRate = prefs.playbackRate;
      segmentAudioQueueRef.current?.setPlaybackRate(prefs.playbackRate);
      setAudioRepeatCount(prefs.repeatCount);
      repeatTargetRef.current = prefs.repeatCount === -1 ? null : prefs.repeatCount;
      segmentAudioQueueRef.current?.setAyahRepeatCount(normalizeAyahSegmentRepeatCount(prefs.repeatCount));
      setSegmentRepeatCount(prefs.segmentRepeatCount);
      segmentAudioQueueRef.current?.setRepeatCount(prefs.segmentRepeatCount === -1 ? null : prefs.segmentRepeatCount);
    });
    return () => {
      unregisterAudio();
      unsubscribePrefs();
      globalAudioCoordinator.releaseFocus('session');
    };
  }, []);

  const applySessionRange = useCallback((nextSurah: number, nextStart: number, nextEnd: number) => {
    const meta = ALL_SURAHS[nextSurah - 1] || ALL_SURAHS[66];
    const safeStart = Math.min(Math.max(1, nextStart), meta.versesCount);
    const safeEnd = Math.min(Math.max(safeStart, nextEnd), meta.versesCount);
    handleStopAudio();
    setOutOfRangeNotice(null);
    setMasteryFeedback(null);
    setAwaitingFinalConfirm(false);
    setRevealedWordIndices(new Set());
    setRepeatCount(0);
    setSurahNumber(meta.number);
    setStartAyah(safeStart);
    setEndAyah(safeEnd);
    const restored = loadCumulativeSessionProgress(meta.number, safeStart, safeEnd);
    setCumulativeProgress(restored);
    setCurrentAyahIndex(Math.min(restored.currentIndex, Math.max(0, safeEnd - safeStart)));
    onRangeChange?.(meta.number, safeStart, safeEnd);
  }, [handleStopAudio, onRangeChange]);

  useEffect(() => {
    setRevealedWordIndices(new Set());
    setMasteryFeedback(null);
  }, [currentAyahIndex, maskLevel]);

  useEffect(() => {
    setAwaitingFinalConfirm(false);
  }, [currentAyahIndex]);

  const isMaskingDisabled = displayPreferences.viewMode === 'page' && displayPreferences.mushafStyle === 'printed';

  useEffect(() => {
    if (isMaskingDisabled) {
      setMaskLevel(0);
      setRevealedWordIndices(new Set());
    }
  }, [isMaskingDisabled]);

  // Progressive masking cue when cumulative_linking method is active and user repeats beyond the initial sight-reading stage
  useEffect(() => {
    if (studyMethod !== 'cumulative_linking' || isMaskingDisabled) return;
    const sightPrepRepeats = Math.max(2, Math.ceil(targetRepeats * 0.6));
    if (repeatCount >= targetRepeats && maskLevel < 3) {
      setMaskLevel(3);
    } else if (repeatCount > sightPrepRepeats && maskLevel < 2) {
      setMaskLevel(2);
    }
  }, [studyMethod, isMaskingDisabled, repeatCount, targetRepeats, maskLevel]);

  useEffect(() => {
    setRepeatCount(0);
    if (queueAdvanceRef.current) {
      queueAdvanceRef.current = false;
      return;
    }
    handleStopAudio();
  }, [currentAyahIndex, handleStopAudio]);

  // Audio Playback (Local-First from Offline Audio Library with Network Fallback)
  const handleToggleAudio = async () => {
    if (!currentAyah) return;
    segmentAudioQueueRef.current?.stop();
    segmentAudioQueueRef.current = null;
    setIsSegmentPlaying(false);
    setIsSegmentPaused(false);
    setIsCumulativePlaying(false);

    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current = null;
      playbackIterationRef.current = 1;
      setIsPlaying(false);
      setIsAudioLoading(false);
      revokeAllActiveAudioUrls();
      globalAudioCoordinator.releaseFocus('session');
      return;
    }

    globalAudioCoordinator.claimFocus('session');
    const requestSeq = ++playbackRequestSeqRef.current;
    const approvedReciterId = resolveApprovedOfflineReciterId(activeReciter);
    const globalAyah = computeGlobalAyahNumber(surahNumber, currentAyah.numberInSurah);
    const fallbackUrl = formatAyahAudioUrl(surahNumber, currentAyah.numberInSurah, activeReciter);
    const resolved = await offlineQuranAudioLibrary.resolvePlaybackSource(
      approvedReciterId,
      globalAyah,
      fallbackUrl
    );
    if (requestSeq !== playbackRequestSeqRef.current) {
      resolved.revoke?.();
      return;
    }
    if (resolved.revoke) activeObjectUrlRevokersRef.current.add(resolved.revoke);

    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.pause();
    }

    const audio = new Audio(resolved.src);
    audio.playbackRate = getSavedPlaybackRate();
    audio.preload = 'auto';
    audioRef.current = audio;
    playbackIterationRef.current = 1;
    setIsPlaying(true);
    setIsAudioLoading(true);

    audio.onplaying = () => {
      if (audioRef.current === audio) setIsAudioLoading(false);
    };
    const resetFailedPlayback = () => {
      // Request sequence is authoritative: a late error from a superseded audio element
      // must not tear down a newer playback request.
      if (requestSeq !== playbackRequestSeqRef.current) return;
      if (audioRef.current === audio) audioRef.current = null;
      audio.onended = null;
      audio.onerror = null;
      audio.onplaying = null;
      try { audio.pause(); } catch { /* element may already be detached */ }
      playbackIterationRef.current = 1;
      setIsPlaying(false);
      setIsAudioLoading(false);
      revokeAllActiveAudioUrls();
      globalAudioCoordinator.releaseFocus('session');
    };
    audio.onerror = () => {
      console.warn('Audio playback failed to load', audio.error);
      resetFailedPlayback();
    };

    audio.play().catch(e => {
      console.warn("Audio playback error", e);
      resetFailedPlayback();
    });

    attachAyahRepeatHandler(
      audio,
      playbackIterationRef,
      repeatTargetRef,
      () => setRepeatCount(count => count + 1),
      () => {
        if (audioRef.current !== audio) return;
        audio.onended = null;
        audioRef.current = null;
        setIsPlaying(false);
        setIsAudioLoading(false);
        revokeAllActiveAudioUrls();
        globalAudioCoordinator.releaseFocus('session');
        setCumulativeProgress(prev => recordListeningProgress(prev, currentAyahIndexRef.current, false));
      },
      () => {
        if (audioRef.current !== audio) return;
        audio.onended = null;
        audioRef.current = null;
        playbackIterationRef.current = 1;
        setIsPlaying(false);
        setIsAudioLoading(false);
        revokeAllActiveAudioUrls();
        globalAudioCoordinator.releaseFocus('session');
      }
    );
  };

  const startRangeQueuePlayback = async (
    startIdx: number,
    endIdx: number,
    options: { cumulativeMode: boolean; returnToIndex?: number }
  ) => {
    if (!sessionAyahs.length || startIdx > endIdx) return;
    handleStopAudio();
    globalAudioCoordinator.claimFocus('session');
    const requestSeq = ++playbackRequestSeqRef.current;
    const approvedReciterId = resolveApprovedOfflineReciterId(activeReciter);

    const tracks = await Promise.all(
      sessionAyahs.map(async ayah => {
        const fallbackUrl = formatAyahAudioUrl(surahNumber, ayah.numberInSurah, activeReciter);
        const globalAyah = computeGlobalAyahNumber(surahNumber, ayah.numberInSurah);
        const resolved = await offlineQuranAudioLibrary.resolvePlaybackSource(
          approvedReciterId,
          globalAyah,
          fallbackUrl
        );
        if (resolved.revoke) activeObjectUrlRevokersRef.current.add(resolved.revoke);
        return { id: String(ayah.number), url: resolved.src };
      })
    );

    if (requestSeq !== playbackRequestSeqRef.current) {
      revokeAllActiveAudioUrls();
      return;
    }

    const controller = new QuranAudioQueueController({
      onTrackChange: (index, cycle, ayahIteration) => {
        if (index !== currentAyahIndexRef.current) {
          queueAdvanceRef.current = true;
          currentAyahIndexRef.current = index;
          setCurrentAyahIndex(index);
        }
        setSegmentProgress({
          ayahNumber: sessionAyahs[index]?.numberInSurah ?? 1,
          cycle,
          ayahIteration
        });
      },
      onPlaying: () => {
        setIsSegmentPlaying(true);
        setIsSegmentPaused(false);
        setIsCumulativePlaying(options.cumulativeMode);
      },
      onPaused: () => {
        setIsSegmentPlaying(false);
        setIsSegmentPaused(true);
      },
      onComplete: () => {
        if (segmentAudioQueueRef.current !== controller) return;
        segmentAudioQueueRef.current = null;
        setIsSegmentPlaying(false);
        setIsSegmentPaused(false);
        setIsCumulativePlaying(false);
        setSegmentProgress(null);
        revokeAllActiveAudioUrls();
        globalAudioCoordinator.releaseFocus('session');
        if (options.cumulativeMode && typeof options.returnToIndex === 'number') {
          // Audio playback records listening/cumulative-bridge familiarity ONLY;
          // mastery requires explicit recall verification + confirmation.
          const targetIdx = options.returnToIndex;
          setCumulativeProgress(prev => recordListeningProgress(prev, targetIdx, true));
          queueAdvanceRef.current = true;
          currentAyahIndexRef.current = targetIdx;
          setCurrentAyahIndex(targetIdx);
        }
      },
      onError: error => {
        console.warn('[WIRD Session] Segment audio queue failed:', error);
        if (segmentAudioQueueRef.current !== controller) return;
        segmentAudioQueueRef.current = null;
        setIsSegmentPlaying(false);
        setIsSegmentPaused(false);
        setIsCumulativePlaying(false);
        setSegmentProgress(null);
        revokeAllActiveAudioUrls();
        globalAudioCoordinator.releaseFocus('session');
      }
    });
    segmentAudioQueueRef.current = controller;
    try {
      controller.start({
        tracks,
        startIndex: startIdx,
        endIndex: endIdx,
        ayahRepeatCount: options.cumulativeMode ? 1 : normalizeAyahSegmentRepeatCount(audioRepeatCount),
        repeatCount: options.cumulativeMode ? 1 : (segmentRepeatCount === -1 ? null : segmentRepeatCount),
        playbackRate: getSavedPlaybackRate()
      });
      setIsSegmentPlaying(true);
      setIsSegmentPaused(false);
      setIsCumulativePlaying(options.cumulativeMode);
    } catch (error) {
      controller.stop();
      segmentAudioQueueRef.current = null;
      setIsSegmentPlaying(false);
      setIsSegmentPaused(false);
      setIsCumulativePlaying(false);
      setSegmentProgress(null);
      revokeAllActiveAudioUrls();
      globalAudioCoordinator.releaseFocus('session');
      console.warn('[WIRD Session] Could not start segment audio:', error);
    }
  };

  const handleToggleSegmentAudio = () => {
    const activeQueue = segmentAudioQueueRef.current;
    if (activeQueue?.getState().active && !isCumulativePlaying) {
      if (activeQueue.getState().paused) {
        globalAudioCoordinator.claimFocus('session');
        activeQueue.resume();
        setIsSegmentPaused(false);
      } else {
        activeQueue.pause();
        globalAudioCoordinator.releaseFocus('session');
      }
      return;
    }
    void startRangeQueuePlayback(segmentStartIndex, segmentEndIndex, { cumulativeMode: false });
  };

  const recommendedLinkRange = useMemo(
    () =>
      getRecommendedLinkRange({
        method: normalizeCumulativeMethod(cumulativeProgress.method),
        currentIndex: currentAyahIndex,
        totalAyahs: sessionAyahs.length,
        windowMode: cumulativeProgress.windowMode,
        windowSize: cumulativeProgress.windowSize
      }),
    [
      cumulativeProgress.method,
      cumulativeProgress.windowMode,
      cumulativeProgress.windowSize,
      currentAyahIndex,
      sessionAyahs.length
    ]
  );

  const handleCumulativeLinkPlayback = (customStartIndex?: number, customEndIndex?: number) => {
    if (isCumulativePlaying) {
      handleStopAudio();
      return;
    }
    const startIdx = typeof customStartIndex === 'number' ? customStartIndex : recommendedLinkRange.startIndex;
    const endIdx = typeof customEndIndex === 'number' ? customEndIndex : recommendedLinkRange.endIndex;
    void startRangeQueuePlayback(startIdx, endIdx, {
      cumulativeMode: true,
      returnToIndex: currentAyahIndex
    });
  };

  const handleSelectCumulativeMethod = (method: CumulativeMemorizationMethod) => {
    const normalized = savePreferredCumulativeMethod(method);
    setMasteryFeedback(null);
    setCumulativeProgress(prev => ({
      ...prev,
      method: normalized,
      updatedAt: new Date().toISOString()
    }));
  };

  const handleCompleteOverviewStage = () => {
    setCumulativeProgress(prev => ({
      ...prev,
      overviewCompleted: true,
      updatedAt: new Date().toISOString()
    }));
  };

  const handleResetCurrentCumulativeAyah = () => {
    setMasteryFeedback(null);
    setCumulativeProgress(prev => resetAyahStageForReview(prev, currentAyahIndex));
  };

  const handleVerifyRecallForCurrentAyah = () => {
    setMasteryFeedback(null);
    setCumulativeProgress(prev => recordRecallVerification(prev, currentAyahIndex));
  };

  const handleConfirmCurrentAyahMastery = () => {
    const outcome = confirmAyahMastery(cumulativeProgress, currentAyahIndex);
    if (!outcome.confirmed) {
      setMasteryFeedback(outcome.reasonAr || 'تحقق من الاسترجاع بدون نظر أولاً قبل تثبيت الإتقان.');
      return;
    }
    setMasteryFeedback(null);
    setCumulativeProgress(outcome.state);
    if (currentAyahIndex < sessionAyahs.length - 1) {
      handleStopAudio();
      setMaskLevel(0);
      setCurrentAyahIndex(prev => prev + 1);
    }
  };

  const handleCaptureWeakVerse = async () => {
    if (!currentAyah || !onAddVerseToRevision || weakCaptureInFlightRef.current || isCapturingWeakVerse) return;
    const ayahKey = `${surahNumber}:${currentAyah.numberInSurah}`;
    const mutationId = weakCaptureMutationIdsRef.current.get(ayahKey) || `weak-${createSecureId()}`;
    weakCaptureMutationIdsRef.current.set(ayahKey, mutationId);
    weakCaptureInFlightRef.current = true;
    setIsCapturingWeakVerse(true);
    let saved = false;
    try {
      saved = await onAddVerseToRevision(
        surahNumber,
        surahMeta.name,
        currentAyah.numberInSurah,
        currentAyah.text,
        `توثيق تعثر أثناء ${mode === 'review' ? 'المراجعة' : 'جلسة الحفظ'}`,
        mutationId
      );
    } catch (error) {
      console.error('[WIRD Session] Weak verse capture failed:', error);
    } finally {
      weakCaptureInFlightRef.current = false;
      setIsCapturingWeakVerse(false);
    }
    if (saved) {
      weakCaptureMutationIdsRef.current.delete(ayahKey);
      setWeakMarkedAyahs(prev => new Set(prev).add(ayahKey));
      onToast?.(`تم توثيق الآية ${currentAyah.numberInSurah} في مركز المراجعة العاجلة دون تعطيل جلستك.`, 'success');
    }
    setWeakCaptureFeedback({
      ayahKey,
      success: saved,
      message: saved
        ? `تم توثيق الآية ${currentAyah.numberInSurah} في المراجعة العاجلة مع استمرار جلستك.`
        : 'تعذر حفظ الآية المتعثرة الآن؛ أعد المحاولة بعد التأكد من التخزين.'
    });
  };

  const handleBatchCaptureWeakVerses = async (
    approvedAyahs: Array<{ ayahNumber: number; noteAr: string }>
  ): Promise<{ savedCount: number; savedAyahNumbers: number[] }> => {
    if (!onAddVerseToRevision || approvedAyahs.length === 0) {
      return { savedCount: 0, savedAyahNumbers: [] };
    }
    const savedAyahNumbers: number[] = [];
    for (const candidate of approvedAyahs) {
      const targetAyah = sessionAyahs.find(a => a.numberInSurah === candidate.ayahNumber);
      if (!targetAyah) continue;
      const ayahKey = `${surahNumber}:${targetAyah.numberInSurah}`;
      const mutationId =
        weakCaptureMutationIdsRef.current.get(ayahKey) || `weak-${createSecureId()}`;
      weakCaptureMutationIdsRef.current.set(ayahKey, mutationId);
      try {
        // Strictly uses verified local Quran text (targetAyah.text)
        const saved = await onAddVerseToRevision(
          surahNumber,
          surahMeta.name,
          targetAyah.numberInSurah,
          targetAyah.text,
          candidate.noteAr || `تشخيص Gemini للتسميع أثناء ${mode === 'review' ? 'المراجعة' : 'جلسة الحفظ'}`,
          mutationId
        );
        if (saved) {
          weakCaptureMutationIdsRef.current.delete(ayahKey);
          savedAyahNumbers.push(targetAyah.numberInSurah);
        }
      } catch (err) {
        console.error('[WIRD Session] Batch weak verse capture failed for ayah:', candidate.ayahNumber, err);
      }
    }

    if (savedAyahNumbers.length > 0) {
      setWeakMarkedAyahs(prev => {
        const next = new Set(prev);
        for (const no of savedAyahNumbers) {
          next.add(`${surahNumber}:${no}`);
        }
        return next;
      });
      onToast?.(
        savedAyahNumbers.length === 1
          ? `تمت إضافة الآية ${savedAyahNumbers[0]} إلى مركز المراجعة العاجلة بناءً على موافقتك.`
          : `تمت إضافة ${savedAyahNumbers.length} آيات (${savedAyahNumbers.join('، ')}) إلى مركز المراجعة العاجلة بناءً على موافقتك.`,
        'success'
      );
    }

    return { savedCount: savedAyahNumbers.length, savedAyahNumbers };
  };

  useEffect(() => () => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    segmentAudioQueueRef.current?.stop();
    segmentAudioQueueRef.current = null;
    revokeAllActiveAudioUrls();
  }, [revokeAllActiveAudioUrls]);

  const handleExit = () => {
    handleStopAudio();
    onExit();
  };

  // Word Masking Logic
  const [displayWords, setDisplayWords] = useState<string[]>([]);
  const [displayTextError, setDisplayTextError] = useState(false);
  useEffect(() => {
    let active = true;
    if (!currentAyah) { setDisplayWords([]); setDisplayTextError(false); return () => { active = false; }; }
    setDisplayWords([]);
    setDisplayTextError(false);
    loadSimpleAyahText(currentAyah.surahNumber, currentAyah.numberInSurah)
      .then(text => {
        if (!active) return;
        if (!text) {
          setDisplayTextError(true);
          return;
        }
        const normalizedInput = text.trim().replace(/\s+/g, ' ');
        const tokenized = getAyahWords(normalizedInput);
        if (tokenized.length === 0 || tokenized.join(' ') !== normalizedInput) {
          console.error('[WIRD Memorization] Ayah tokenization mismatch detected:', currentAyah.surahNumber, currentAyah.numberInSurah);
          setDisplayTextError(true);
          return;
        }
        setDisplayWords(tokenized);
      })
      .catch(error => {
        console.error('[WIRD Memorization] Could not load local Tanzil Simple text:', error);
        if (active) setDisplayTextError(true);
      });
    return () => { active = false; };
  }, [currentAyah?.surahNumber, currentAyah?.numberInSurah, currentAyah?.text]);
  const words = displayWords;
  
  const isWordMasked = (index: number) => {
    if (maskLevel === 0) return false;
    if (revealedWordIndices.has(index)) return false;
    if (maskLevel === 4) return index > 0; // first-word cue only
    if (maskLevel === 3) return true; // all hidden
    if (maskLevel === 2) return index % 2 === 0; // 50-60% hidden
    if (maskLevel === 1) return index % 3 === 0; // 33% hidden
    return false;
  };

  const handleToggleWordReveal = (index: number) => {
    setRevealedWordIndices(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const finalizeSessionCompletion = async () => {
    handleStopAudio();
    if (completionInProgressRef.current) return;
    completionInProgressRef.current = true;
    setIsCompleting(true);
    setCompletionError(null);
    const minutesSpent = Math.max(1, Math.round(secondsElapsed / 60));
    try {
      const saved = await onCompleteSession(
        mode === 'memorize' ? sessionAyahs.length : 0,
        mode === 'review' ? Math.max(1, new Set(sessionAyahs.map(ayah => ayah.page)).size) : 0,
        minutesSpent,
        `${mode === 'review' ? 'مراجعة' : 'إتمام حفظ'} سورة ${surahMeta.name} الآيات (${sessionAyahs[0]?.numberInSurah}-${sessionAyahs[sessionAyahs.length - 1]?.numberInSurah})`,
        mode
      );
      if (!saved) {
        completionInProgressRef.current = false;
        setCompletionError('تعذر حفظ إتمام الجلسة في التخزين المحلي؛ راجع الإشعار أو أعد المحاولة.');
        return;
      }
      handleStopAudio();
      setIsCompleted(true);
    } catch (error) {
      completionInProgressRef.current = false;
      console.error('[WIRD Session] Completion persistence failed:', error);
      setCompletionError('حدث خطأ أثناء حفظ تقدم الجلسة؛ لم يُفقد تقدمك ويمكنك إعادة المحاولة.');
    } finally {
      setIsCompleting(false);
    }
  };

  const handleRequestCompleteSession = async () => {
    if (isCompleting) return;
    setCompletionError(null);
    if (studyMethod === 'cumulative_linking' && !cumulativeProgress.finalSegmentConfirmed) {
      setAwaitingFinalConfirm(true);
      return;
    }
    await finalizeSessionCompletion();
  };

  // Next / Previous Ayah (Semantic RTL: Next is on Left, Prev is on Right)
  const handleNextAyah = async () => {
    if (currentAyahIndex < sessionAyahs.length - 1) {
      handleStopAudio();
      setCurrentAyahIndex(prev => prev + 1);
      return;
    }
    await handleRequestCompleteSession();
  };

  const handlePrevAyah = () => {
    if (currentAyahIndex > 0) {
      handleStopAudio();
      setCurrentAyahIndex(prev => prev - 1);
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handlePrintedPageStep = (direction: 'prev' | 'next') => {
    manualPrintedBrowseRef.current = true;
    setOutOfRangeNotice(null);
    const next = stepSpreadPage(
      printedPage,
      direction,
      Boolean(printedSpreadContext?.isTwoPage),
      { isOppositeTafsirActive: printedSpreadContext?.isOppositeTafsirActive }
    );
    setPrintedPage(next);
  };

  const handlePrintedAyahsResolved = useCallback(({ ayahs }: { page: number; ayahs: Ayah[] }) => {
    if (!currentAyah || manualPrintedBrowseRef.current) return;
    const hasCurrent = ayahs.some(item => item.surahNumber === currentAyah.surahNumber && item.numberInSurah === currentAyah.numberInSurah);
    if (!hasCurrent && ayahs.length > 0 && printedPage === currentAyah.page) {
      const first = ayahs[0];
      if (first.surahNumber === currentAyah.surahNumber) {
        if (currentAyah.numberInSurah < first.numberInSurah && printedPage > 1) {
          setPrintedPage(printedPage - 1);
        } else if (currentAyah.numberInSurah > ayahs[ayahs.length - 1].numberInSurah && printedPage < 604) {
          setPrintedPage(printedPage + 1);
        }
      }
    }
  }, [currentAyah, printedPage]);

  const handlePrintedSelectAyah = useCallback((ayah: Ayah) => {
    const matchIndex = sessionAyahs.findIndex(
      item => item.surahNumber === ayah.surahNumber && item.numberInSurah === ayah.numberInSurah
    );
    if (matchIndex === -1) {
      const firstNum = sessionAyahs[0]?.numberInSurah ?? startAyah;
      const lastNum = sessionAyahs[sessionAyahs.length - 1]?.numberInSurah ?? endAyah;
      setOutOfRangeNotice(`الآية ${ayah.numberInSurah} خارج نطاق جلسة الحفظ الحالية (من آية ${firstNum} إلى آية ${lastNum}).`);
      return;
    }
    setOutOfRangeNotice(null);
    manualPrintedBrowseRef.current = false;
    if (matchIndex !== currentAyahIndex) {
      handleStopAudio();
      setCurrentAyahIndex(matchIndex);
    }
  }, [sessionAyahs, currentAyahIndex, startAyah, endAyah, handleStopAudio]);

  const handlePrintedFallback = useCallback(() => {
    updateDisplayPreferences({ mushafStyle: 'connected' });
  }, [updateDisplayPreferences]);

  const handleMaskLevelChange = useCallback((nextLevel: number) => {
    if (isMaskingDisabled && nextLevel > 0) return;
    setMaskLevel(nextLevel);
  }, [isMaskingDisabled]);

  if (isLoadingAyahs) {
    return (
      <div className="wird-card rounded-3xl p-8 text-center space-y-3 max-w-lg mx-auto shadow-sm">
        <BookOpen className="w-8 h-8 mx-auto text-[var(--wird-primary)] dark:text-[var(--wird-accent)] animate-pulse" />
        <p className="text-sm font-bold text-[var(--wird-text)]">جارٍ تحميل سورة {surahMeta.name}...</p>
        <p className="text-xs text-[var(--wird-muted)]">يتم تحميل نص السورة المطلوبة فقط.</p>
      </div>
    );
  }

  if (!currentAyah) {
    const isInvalidRange = allSurahAyahs.length > 0 && sessionAyahs.length === 0;
    return (
      <div className="wird-card rounded-3xl p-8 text-center space-y-5 max-w-lg mx-auto shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-[var(--wird-accent-soft)] text-[var(--wird-accent)] flex items-center justify-center mx-auto border border-[var(--wird-border-gold)]">
          <BookOpen className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <span className="text-[11px] font-bold text-[var(--wird-accent)] tracking-wider">
            {isInvalidRange ? 'نطاق الآيات غير صالح' : 'تعذر تحميل النص القرآني'}
          </span>
          <h3 className="font-bold text-[var(--wird-text)] text-lg">
            سورة {surahMeta.name} ({surahMeta.versesCount} آية)
          </h3>
          <p className="text-xs text-[var(--wird-muted)] leading-relaxed max-w-md mx-auto">
            {isInvalidRange
              ? `النطاق المحدد (من آية ${startAyah} إلى آية ${endAyah}) خارج حدود آيات سورة ${surahMeta.name}. اختر جلسة صحيحة للمتابعة.`
              : 'تعذر تحميل النص القرآني العثماني لهذه السورة من الملفات المحلية. تحقق من سلامة ملفات التطبيق ثم أعد المحاولة؛ لم يتم استبدال النص بأي مصدر غير موثوق.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            onClick={() => setLoadRetry(value => value + 1)}
            className="w-full sm:w-auto min-h-11 px-5 py-2.5 bg-[var(--wird-accent)] text-[var(--wird-accent-ink)] rounded-xl text-xs font-bold shadow-xs hover:opacity-90 transition-opacity"
          >
            إعادة تحميل النص
          </button>
          <button
            onClick={() => applySessionRange(67, 1, 10)}
            className="w-full sm:w-auto min-h-11 px-5 py-2.5 bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] rounded-xl text-xs font-bold shadow-xs hover:bg-[var(--wird-primary-hover)] transition-colors"
          >
            جلسة سورة الملك (الآيات 1-10)
          </button>
          <button
            onClick={() => applySessionRange(1, 1, 7)}
            className="w-full sm:w-auto min-h-11 px-5 py-2.5 bg-[var(--wird-surface-muted)] hover:bg-[var(--wird-surface-hover)] text-[var(--wird-text)] border border-[var(--wird-border)] rounded-xl text-xs font-semibold transition-colors"
          >
            سورة الفاتحة (كاملة)
          </button>
        </div>
      </div>
    );
  }

  // Completion Celebration View
  if (isCompleted) {
    return (
      <div className="wird-card rounded-3xl p-8 text-center space-y-6 max-w-xl mx-auto shadow-sm">
        <div className="w-16 h-16 rounded-2xl bg-[var(--wird-accent-soft)] text-[var(--wird-accent)] flex items-center justify-center mx-auto shadow-inner border border-[var(--wird-border-gold)]">
          <Award className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <span className="text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] uppercase tracking-wider">
            {mode === 'review' ? 'مبارك إتمام المراجعة' : 'مبارك الإنجاز القرآني'}
          </span>
          <h2 className="text-2xl font-bold text-[var(--wird-text)]">
            {mode === 'review' ? 'أتممت جلسة المراجعة بنجاح!' : 'أتممت وِرد الحفظ اليومي بنجاح!'}
          </h2>
          <p className="text-xs text-[var(--wird-muted)] max-w-sm mx-auto leading-relaxed">
            {mode === 'review' ? `تمت مراجعة الآيات المحددة من سورة ${surahMeta.name}.` : `تم حفظ وتكرار وتثبيت الآيات المقررة لسورة ${surahMeta.name}. ثبّت الله القرآن في قلبك ونفعك به في الدنيا والآخرة.`}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 p-4 bg-[var(--wird-surface-muted)] rounded-xl border border-[var(--wird-border)] text-xs">
          <div>
            <div className="text-[var(--wird-muted)]">{mode === 'review' ? 'الآيات المراجعة' : 'الآيات المحفوظة'}</div>
            <div className="text-lg font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-mono tabular-nums">
              {sessionAyahs.length}
            </div>
          </div>
          <div>
            <div className="text-[var(--wird-muted)]">زمن الجلسة</div>
            <div className="text-lg font-bold text-[var(--wird-text)] font-mono tabular-nums">
              {formatTime(secondsElapsed)}
            </div>
          </div>
          <div>
            <div className="text-[var(--wird-muted)]">سلسلة المواظبة</div>
            <div className="text-lg font-bold text-[var(--wird-accent)] font-mono tabular-nums flex items-center justify-center gap-1">
              <Flame className="w-4 h-4 fill-[var(--wird-accent)]" />
              <span>{profile.streakDays} يوم</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            onClick={() => {
              completionInProgressRef.current = false;
              setIsCompleted(false);
              setCurrentAyahIndex(0);
              setSecondsElapsed(0);
            }}
            className="min-h-11 px-4 py-2.5 bg-[var(--wird-surface-muted)] hover:bg-[var(--wird-surface-hover)] text-[var(--wird-text)] border border-[var(--wird-border)] rounded-xl text-xs font-semibold"
          >
            {mode === 'review' ? 'إعادة المراجعة' : 'تكرار الجلسة للتثبيت'}
          </button>

          <button
            onClick={handleExit}
            className="min-h-11 px-6 py-2.5 bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] rounded-xl text-xs font-bold shadow-xs transition-colors"
          >
            العودة للرئيسية
          </button>
        </div>
      </div>
    );
  }

  const formatRepeatBadge = (count: AudioRepeatCount, continuousLabel: string) => {
    if (count === -1) return continuousLabel;
    if (count === 1) return 'مرة';
    if (count === 2) return 'مرتين';
    return `${count} مرات`;
  };

  const renderMaskedWords = () => (
    <>
      {displayTextError ? (
        <span role="alert" className="text-sm text-rose-700 dark:text-rose-300">
          تعذر تحميل النص الإملائي المعتمد لهذه الآية؛ أعد المحاولة قبل متابعة التسميع.
        </span>
      ) : words.length === 0 ? <span role="status" className="text-sm text-[var(--wird-muted)]">جارٍ تجهيز نص الآية للتسميع...</span> : (
        words.map((word, idx) => {
          const masked = isWordMasked(idx);
          if (masked) {
            const baseCharCount = word.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u06DE\u06E9\s]/g, '').length;
            const dotCount = Math.min(5, Math.max(2, Math.round(baseCharCount / 2)));
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleToggleWordReveal(idx)}
                aria-label={`إظهار الكلمة رقم ${idx + 1}`}
                className="min-h-11 px-3 py-0.5 inline-flex items-center justify-center rounded-lg select-none bg-[var(--wird-surface-muted)] text-[var(--wird-accent)]/85 cursor-pointer active:scale-95 border border-dashed border-[var(--wird-border-gold)] text-[0.7em] tracking-widest transition-colors"
                title="اضغط لإظهار الكلمة للتسميع"
              >
                <span aria-hidden="true">{'•'.repeat(dotCount)}</span>
              </button>
            );
          }
          return (
            <span key={idx} className="inline-block px-2 py-0.5 select-none">
              {word}
            </span>
          );
        })
      )}
    </>
  );

  const isPrintedMushafMode =
    displayPreferences.viewMode === 'page' && displayPreferences.mushafStyle === 'printed';
  const sessionContainerWidthClass = (
    isPrintedMushafMode ? PRINTED_SESSION_PAGE_WIDTH_CLASSES : SESSION_PAGE_WIDTH_CLASSES
  )[displayPreferences.pageWidth];

  const sessionProgressPct = Math.round(
    ((currentAyahIndex + 1) / Math.max(1, sessionAyahs.length)) * 100
  );
  const repeatProgressPct = Math.min(
    100,
    Math.round((repeatCount / Math.max(1, targetRepeats)) * 100)
  );

  return (
    <div
      data-session-page-width={displayPreferences.pageWidth}
      className={`w-full mx-auto ${isPrintedMushafMode ? 'space-y-2.5 sm:space-y-3' : 'space-y-3.5 sm:space-y-4'} ${sessionContainerWidthClass}`}
    >
      {/* 1. Streamlined Single-Row Desktop / Clean Two-Row Mobile Session Header Bar */}
      <header className="wird-card rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 shadow-xs space-y-2">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
          {/* Right + Center Group: Exit + Session Identity + Timer + Range Switcher */}
          <div className="flex flex-wrap items-center justify-between md:justify-start gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleExit}
              className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--wird-border)] px-3 py-2 text-xs font-bold text-[var(--wird-text)] hover:border-[var(--wird-accent)] dark:text-[var(--wird-text)] transition-colors shrink-0"
            >
              <ArrowRight className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              <span>خروج من الجلسة</span>
            </button>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 text-xs">
              <span className="font-bold text-sm text-[var(--wird-text)] font-quran whitespace-nowrap">
                سورة {surahMeta.name}
              </span>
              <span aria-hidden="true" className="text-[var(--wird-muted)]/50">·</span>
              <span aria-live="polite" className="text-[var(--wird-muted)] font-mono tabular-nums font-semibold whitespace-nowrap">
                الآية {currentAyah.numberInSurah} (نطاق {startAyah}–{endAyah})
              </span>
              <span aria-hidden="true" className="text-[var(--wird-muted)]/50">·</span>
              <span className="font-mono tabular-nums font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] whitespace-nowrap">
                {formatTime(secondsElapsed)}
              </span>
              <button
                type="button"
                onClick={() => setIsRangeEditorOpen(prev => !prev)}
                aria-expanded={isRangeEditorOpen}
                className={`min-h-9 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  isRangeEditorOpen
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                    : 'bg-[var(--wird-surface-muted)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] border-[var(--wird-border)] hover:border-[var(--wird-accent)]'
                }`}
              >
                <span>تغيير النطاق</span>
                {isRangeEditorOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* Left Group: Settings Toggle + Complete Session CTA */}
          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              ref={settingsToggleRef}
              type="button"
              onClick={() => setSettingsOpenPersist(prev => !prev)}
              aria-expanded={isSettingsOpen}
              aria-controls={settingsPanelId}
              className={`min-h-11 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] ${
                isSettingsOpen
                  ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                  : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-accent)]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span>إعدادات العرض والصوت</span>
              <span className={`hidden xl:inline text-[10px] font-mono tabular-nums ${
                isSettingsOpen ? 'text-white/90' : 'text-[var(--wird-muted)]'
              }`}>
                {displayPreferences.uiScale}% · {displayPreferences.fontSize}px
              </span>
              {isSettingsOpen ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
            </button>

            <button
              type="button"
              disabled={isCompleting}
              onClick={() => void handleRequestCompleteSession()}
              className="min-h-11 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] px-3.5 py-2 text-xs font-bold shadow-xs transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {isCompleting ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
              <span>{isCompleting ? 'جارٍ الحفظ...' : 'إنهاء وإتمام الجلسة'}</span>
            </button>
          </div>
        </div>

        {isRangeEditorOpen && (
          <div
            role="region"
            aria-label="نطاق السورة والآيات في الجلسة"
            className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] p-3 text-xs"
          >
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="font-bold text-[var(--wird-text)]">السورة</span>
              <select
                aria-label="اختيار سورة جلسة الحفظ"
                value={surahNumber}
                onChange={event => {
                  const nextSurahNum = Number(event.target.value);
                  const nextMeta = ALL_SURAHS[nextSurahNum - 1];
                  if (nextMeta) applySessionRange(nextMeta.number, 1, nextMeta.versesCount);
                }}
                className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] px-3 text-xs font-semibold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)]"
              >
                {ALL_SURAHS.map(s => (
                  <option key={s.number} value={s.number}>
                    {s.number}. سورة {s.name} ({s.versesCount} آية)
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-bold text-[var(--wird-text)]">من آية</span>
              <select
                aria-label="بداية نطاق الجلسة من الآية"
                value={startAyah}
                onChange={event => {
                  const nextStart = Number(event.target.value);
                  applySessionRange(surahNumber, nextStart, Math.max(nextStart, endAyah));
                }}
                className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] px-3 text-xs font-semibold text-[var(--wird-text)] tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)]"
              >
                {Array.from({ length: surahMeta.versesCount }, (_, i) => i + 1).map(num => (
                  <option key={num} value={num}>آية {num}</option>
                ))}
              </select>
            </label>

            <div className="flex items-end gap-2">
              <label className="flex flex-col gap-1 flex-1">
                <span className="font-bold text-[var(--wird-text)]">إلى آية</span>
                <select
                  aria-label="نهاية نطاق الجلسة إلى الآية"
                  value={endAyah}
                  onChange={event => applySessionRange(surahNumber, startAyah, Number(event.target.value))}
                  className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] px-3 text-xs font-semibold text-[var(--wird-text)] tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)]"
                >
                  {Array.from({ length: surahMeta.versesCount - startAyah + 1 }, (_, i) => startAyah + i).map(num => (
                    <option key={num} value={num}>آية {num}</option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => applySessionRange(surahNumber, 1, surahMeta.versesCount)}
                className="min-h-11 px-3 rounded-xl border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] text-[var(--wird-accent)] text-[11px] font-bold whitespace-nowrap hover:bg-[var(--wird-accent-soft)] transition-colors"
                title="تحديد كامل آيات السورة"
              >
                كاملة
              </button>
            </div>
          </div>
        )}

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--wird-muted)]">
            <span>
              تقدم الورد: الآية <strong className="font-mono tabular-nums text-[var(--wird-text)]">{currentAyahIndex + 1}</strong> من <strong className="font-mono tabular-nums text-[var(--wird-text)]">{sessionAyahs.length}</strong>
              {' · '}
              الجزء <strong className="font-mono tabular-nums text-[var(--wird-text)]">{currentAyah.juz}</strong>
              {' · '}
              ص <strong className="font-mono tabular-nums text-[var(--wird-text)]">{currentAyah.page}</strong>
            </span>
            <span className="font-mono tabular-nums font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
              {sessionProgressPct}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="تقدم جلسة الحفظ"
            aria-valuemin={0}
            aria-valuemax={sessionAyahs.length}
            aria-valuenow={currentAyahIndex + 1}
            aria-valuetext={`الآية ${currentAyah.numberInSurah} من ${sessionAyahs.length}`}
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wird-primary-soft)] dark:bg-[var(--wird-surface-muted)]"
          >
            <div
              className="h-full rounded-full bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)] transition-all duration-300"
              style={{ width: `${((currentAyahIndex + 1) / Math.max(1, sessionAyahs.length)) * 100}%` }}
            />
          </div>
        </div>

        {isSettingsOpen && (
          <div
            id={settingsPanelId}
            className="border-t border-[var(--wird-border)] pt-4 mt-1"
          >
            {/* Display & Mushaf Controls (Audio, Reciter, Range & Repeat are now unified directly in the Audio Bar below) */}
            <section aria-label="إعدادات عرض جلسة الحفظ" className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--wird-border)]">
                <h3 className="text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                  إعدادات العرض والمصحف
                </h3>
                <button
                  type="button"
                  onClick={() => setDisplayPreferences({ ...DEFAULT_MEMORIZATION_DISPLAY_PREFERENCES })}
                  className="min-h-11 inline-flex items-center gap-1.5 rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--wird-text)] hover:border-[var(--wird-accent)] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة ضبط العرض</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="session-ui-scale" className="text-xs font-bold text-[var(--wird-text)]">
                      حجم واجهة الجلسة
                    </label>
                    <output htmlFor="session-ui-scale" aria-live="polite" className="text-xs font-mono tabular-nums text-[var(--wird-muted)]">
                      {displayPreferences.uiScale}%
                    </output>
                  </div>
                  <input
                    id="session-ui-scale"
                    aria-label="حجم واجهة جلسة الحفظ"
                    type="range"
                    min={80}
                    max={110}
                    step={5}
                    value={displayPreferences.uiScale}
                    aria-valuetext={`${displayPreferences.uiScale}%`}
                    onChange={event => updateDisplayPreferences({ uiScale: Number(event.target.value) })}
                    className="min-h-11 w-full accent-[var(--wird-primary)] dark:accent-[var(--wird-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="session-ayah-font-size" className="text-xs font-bold text-[var(--wird-text)]">
                      حجم خط الآيات
                    </label>
                    <output htmlFor="session-ayah-font-size" aria-live="polite" className="text-xs font-mono tabular-nums text-[var(--wird-muted)]">
                      {displayPreferences.fontSize}px
                    </output>
                  </div>
                  <input
                    id="session-ayah-font-size"
                    aria-label="حجم خط الآيات"
                    type="range"
                    min={20}
                    max={44}
                    step={2}
                    value={displayPreferences.fontSize}
                    aria-valuetext={`${displayPreferences.fontSize} بكسل`}
                    onChange={event => updateDisplayPreferences({ fontSize: Number(event.target.value) })}
                    className="min-h-11 w-full accent-[var(--wird-primary)] dark:accent-[var(--wird-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-bold text-[var(--wird-muted)]">عرض الآيات</span>
                  <div role="group" aria-label="طريقة عرض الآيات" className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      aria-pressed={displayPreferences.viewMode === 'focused'}
                      onClick={() => updateDisplayPreferences({ viewMode: 'focused' })}
                      className={`min-h-11 px-2.5 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                        displayPreferences.viewMode === 'focused'
                          ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                          : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
                      }`}
                    >
                      آية واحدة
                    </button>
                    <button
                      type="button"
                      aria-pressed={displayPreferences.viewMode === 'page'}
                      onClick={() => updateDisplayPreferences({ viewMode: 'page' })}
                      className={`min-h-11 px-2.5 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                        displayPreferences.viewMode === 'page'
                          ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                          : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
                      }`}
                    >
                      كل آيات الجلسة
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[11px] font-bold text-[var(--wird-muted)]">المسافات والسطور</span>
                  <div role="group" aria-label="كثافة عرض العناصر" className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      aria-pressed={displayPreferences.density === 'comfortable'}
                      onClick={() => updateDisplayPreferences({ density: 'comfortable' })}
                      className={`min-h-11 px-2.5 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                        displayPreferences.density === 'comfortable'
                          ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                          : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
                      }`}
                    >
                      مريحة
                    </button>
                    <button
                      type="button"
                      aria-pressed={displayPreferences.density === 'compact'}
                      onClick={() => updateDisplayPreferences({ density: 'compact' })}
                      className={`min-h-11 px-2.5 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                        displayPreferences.density === 'compact'
                          ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                          : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
                      }`}
                    >
                      مضغوطة
                    </button>
                  </div>
                </div>

                {displayPreferences.viewMode === 'page' && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <span className="block text-[11px] font-bold text-[var(--wird-muted)]">نمط المصحف عند عرض كل الآيات</span>
                    <div role="group" aria-label="نمط المصحف في الجلسة" className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        aria-pressed={displayPreferences.mushafStyle === 'connected'}
                        onClick={() => updateDisplayPreferences({ mushafStyle: 'connected' })}
                        className={`min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                          displayPreferences.mushafStyle === 'connected'
                            ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                            : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
                        }`}
                      >
                        <BookText className="w-3.5 h-3.5 shrink-0" />
                        <span>صفحة مصحف متصلة</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={displayPreferences.mushafStyle === 'printed'}
                        onClick={() => {
                          setMaskLevel(0);
                          updateDisplayPreferences({ mushafStyle: 'printed' });
                        }}
                        className={`min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                          displayPreferences.mushafStyle === 'printed'
                            ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                            : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
                        }`}
                      >
                        <FileImage className="w-3.5 h-3.5 shrink-0" />
                        <span>المصحف المطبوع بالرسم</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 sm:col-span-2">
                  <span className="block text-[11px] font-bold text-[var(--wird-muted)]">اتساع مساحة الصفحة</span>
                  <div role="group" aria-label="عرض مساحة صفحة الحفظ" className="grid grid-cols-3 gap-1.5">
                    {([
                      { value: 'comfortable', label: 'قياسية' },
                      { value: 'wide', label: 'واسعة' },
                      { value: 'full', label: 'ملء العرض' }
                    ] as const).map(option => (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={displayPreferences.pageWidth === option.value}
                        onClick={() => updateDisplayPreferences({ pageWidth: option.value })}
                        className={`min-h-11 px-2.5 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                          displayPreferences.pageWidth === option.value
                            ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                            : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[var(--wird-muted)]">
                تُحفظ إعدادات العرض على هذا الجهاز فقط دون مزامنة مع تقدم الحفظ. جميع عناصر التلاوة وتحديد المقطع والتكرار مدمجة مباشرة في شريط التشغيل الصوتي أسفل الآيات.
              </p>
            </section>
          </div>
        )}
      </header>

      {/* 2. Memorization Stage (Content-Only Zoom) + Organized Practice Workstation */}
      <div className="space-y-3.5" style={{ zoom: displayPreferences.uiScale / 100 }}>
        {displayPreferences.viewMode === 'page' ? (
          <section
            aria-label="كل آيات الجلسة"
            className={`mushaf-page-frame rounded-2xl sm:rounded-3xl bg-[var(--wird-surface-muted)] shadow-md ${
              displayPreferences.mushafStyle === 'printed'
                ? 'px-1.5 py-2 sm:px-3.5 sm:py-3 space-y-2'
                : 'px-3.5 py-3 sm:px-6 sm:py-4 space-y-2.5'
            }`}
          >
            {/* Streamlined Single-Row Mushaf Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wird-border-gold)] pb-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h3 className="text-sm sm:text-base font-bold font-quran text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                  سورة {surahMeta.name}
                </h3>
                <span className="text-[11px] text-[var(--wird-muted)] tabular-nums">
                  (آية {sessionAyahs[0]?.numberInSurah ?? startAyah}–{sessionAyahs[sessionAyahs.length - 1]?.numberInSurah ?? endAyah})
                </span>
                <span aria-hidden="true" className="text-[var(--wird-muted)]/50 hidden sm:inline">·</span>
                <span className="text-[11px] text-[var(--wird-muted)] hidden sm:inline">
                  اضغط على أي آية للتفسير
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {displayPreferences.mushafStyle === 'printed' && (
                  <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] p-0.5 text-xs">
                    <button
                      type="button"
                      disabled={printedPage <= 1}
                      onClick={() => handlePrintedPageStep('prev')}
                      className="min-h-9 px-2.5 rounded-lg font-bold text-[var(--wird-text)] disabled:opacity-40 hover:bg-[var(--wird-surface-hover)]"
                      aria-label="صفحة المصحف السابقة في الجلسة"
                    >
                      السابقة
                    </button>
                    <span className="px-2 font-mono tabular-nums font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                      ص {printedPage}
                      {sessionPages.length > 1 ? ` (${sessionPages[0]}–${sessionPages[sessionPages.length - 1]})` : ''}
                    </span>
                    <button
                      type="button"
                      disabled={printedPage >= 604}
                      onClick={() => handlePrintedPageStep('next')}
                      className="min-h-9 px-2.5 rounded-lg font-bold text-[var(--wird-text)] disabled:opacity-40 hover:bg-[var(--wird-surface-hover)]"
                      aria-label="صفحة المصحف التالية في الجلسة"
                    >
                      التالية
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  aria-pressed={Boolean(printedTafsirAyah)}
                  onClick={handleToggleCurrentAyahTafsir}
                  className={`min-h-10 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
                    printedTafsirAyah
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                      : 'border-[var(--wird-border-strong)] bg-[var(--wird-surface)] hover:border-[var(--wird-accent)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>تفسير الآية الحالية</span>
                </button>

                <label className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] px-2.5 min-h-10">
                  <span className="text-[11px] font-bold text-[var(--wird-muted)] whitespace-nowrap">العرض:</span>
                  <select
                    aria-label="تبديل نمط عرض صفحة المصحف"
                    value={displayPreferences.mushafStyle}
                    onChange={event => {
                      const nextStyle = event.target.value as 'connected' | 'printed';
                      if (nextStyle === 'printed') setMaskLevel(0);
                      updateDisplayPreferences({ mushafStyle: nextStyle });
                    }}
                    className="bg-transparent text-xs font-bold text-[var(--wird-text)] py-1 focus:outline-none cursor-pointer"
                  >
                    <option value="connected">صفحة متصلة</option>
                    <option value="printed">مصحف مطبوع</option>
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => updateDisplayPreferences({ viewMode: 'focused' })}
                  aria-label="التبديل إلى عرض آية واحدة"
                  title="التركيز على آية واحدة فقط"
                  className="min-h-10 inline-flex items-center gap-1 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] hover:border-[var(--wird-accent)] px-2.5 py-1 text-xs font-bold text-[var(--wird-text)] whitespace-nowrap transition-colors"
                >
                  <span>عرض آية واحدة</span>
                </button>
              </div>
            </div>

            {displayPreferences.mushafStyle === 'printed' ? (
              <div className="space-y-3">
                {(() => {
                  const isCurrentVisible = printedSpreadContext?.visiblePages?.length
                    ? printedSpreadContext.isOppositeTafsirActive
                      ? printedSpreadContext.readingPage === currentAyah.page
                      : printedSpreadContext.visiblePages.includes(currentAyah.page)
                    : printedPage === currentAyah.page;
                  if (isCurrentVisible) return null;
                  return (
                    <div
                      role="status"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] px-3.5 py-2 text-xs"
                    >
                      <span className="font-semibold text-[var(--wird-text)] tabular-nums">
                        تصفح حر · ص {printedPage} (الآية الحالية في ص {currentAyah.page})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          manualPrintedBrowseRef.current = false;
                          setOutOfRangeNotice(null);
                          setPrintedPage(currentAyah.page);
                        }}
                        className="min-h-10 rounded-xl bg-[var(--wird-primary)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--wird-primary-hover)] transition-colors"
                      >
                        العودة إلى آية الجلسة (آية {currentAyah.numberInSurah})
                      </button>
                    </div>
                  );
                })()}

                <PrintedMushafSpread
                  surface="session"
                  anchorPage={printedPage}
                  onAnchorPageChange={nextPage => {
                    manualPrintedBrowseRef.current = true;
                    setPrintedPage(nextPage);
                  }}
                  selectedAyah={currentAyah}
                  onSelectAyah={(ayah: Ayah | null) => {
                    if (ayah) handlePrintedSelectAyah(ayah);
                  }}
                  tafsirAyah={printedTafsirAyah}
                  onTafsirAyahChange={(nextAyah: Ayah | null) => {
                    setPrintedTafsirAyah(nextAyah);
                  }}
                  onAyahsResolved={handlePrintedAyahsResolved}
                  onFallback={handlePrintedFallback}
                  maxWidthClass={displayPreferences.pageWidth === 'full' ? 'max-w-none' : 'max-w-7xl'}
                  sessionAyahKeys={sessionAyahKeys}
                  autoOpenTafsirOnSelect={true}
                  onSpreadContextChange={setPrintedSpreadContext}
                />

                {outOfRangeNotice && (
                  <p role="status" className="text-center text-xs font-semibold text-[var(--wird-accent)]">
                    {outOfRangeNotice}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="surah-header-banner rounded-2xl py-2.5 px-5 text-white text-center shadow-xs">
                  <div className="flex items-center justify-between text-[11px] text-white/90 font-sans-ui">
                    <span>{surahMeta.revelationType}</span>
                    <span className="font-quran text-xl md:text-2xl font-bold text-[var(--wird-accent)]">سورة {surahMeta.name}</span>
                    <span>الجزء {currentAyah.juz}</span>
                  </div>
                </div>

                {sessionAyahs[0]?.numberInSurah === 1 && surahNumber !== 1 && surahNumber !== 9 && (
                  <p className="font-quran text-xl md:text-2xl text-[var(--wird-primary)] dark:text-[var(--wird-accent)] text-center py-0.5">
                    <QuranBasmala surahNumber={surahNumber} />
                  </p>
                )}

                {pageDisplayError ? (
                  <p role="alert" className="px-3 py-5 text-sm text-rose-700 dark:text-rose-300 text-center">
                    تعذر تحميل النص القرآني المعتمد لهذا النطاق؛ لم نعرض نصًا بديلًا. أعد المحاولة أو استخدم عرض الآية الواحدة.
                  </p>
                ) : pageDisplayTexts.length !== sessionAyahs.length ? (
                  <p role="status" className="px-3 py-5 text-sm text-[var(--wird-muted)] text-center">
                    جارٍ تحميل نص الآيات المعتمد...
                  </p>
                ) : (
                  <div
                    dir="rtl"
                    className={`quran-text font-quran text-right text-[var(--wird-text)] ${
                      sessionAyahs.length > 10 ? 'max-h-[75vh] overflow-y-auto overscroll-contain' : ''
                    } px-1 sm:px-3 pb-3 ${
                      displayPreferences.density === 'compact' ? 'pt-1' : 'pt-2'
                    }`}
                    style={{
                      fontSize: `${displayPreferences.fontSize}px`,
                      lineHeight: displayPreferences.density === 'compact' ? 1.95 : 2.3
                    }}
                  >
                    {sessionAyahs.map((ayah, index) => {
                      const isActive = index === currentAyahIndex;
                      const isMastered = masteredIndices.has(index);
                      if (isActive && maskLevel > 0) {
                        return (
                          <span
                            key={ayah.numberInSurah}
                            id="active-connected-ayah"
                            className="inline-flex flex-wrap items-center gap-x-2 gap-y-2 rounded-xl bg-[var(--wird-primary-soft)] ring-1 ring-[var(--wird-accent)]/60 mx-1 px-2.5 py-1 align-baseline"
                          >
                            {renderMaskedWords()}
                            <button
                              ref={activePageAyahRef}
                              type="button"
                              aria-pressed={true}
                              aria-label={`الآية ${ayah.numberInSurah}`}
                              onClick={() => setMaskLevel(0)}
                              title="اضغط لإظهار نص الآية كاملاً"
                              className="ayah-number cursor-pointer"
                            >
                              {ayah.numberInSurah}
                            </button>
                          </span>
                        );
                      }
                      const rawText = (pageDisplayTexts[index] || '').trim();
                      const lastSpaceIdx = rawText.lastIndexOf(' ');
                      const leadingWords = lastSpaceIdx === -1 ? '' : rawText.slice(0, lastSpaceIdx + 1);
                      const trailingWord = lastSpaceIdx === -1 ? rawText : rawText.slice(lastSpaceIdx + 1);
                      return (
                        <button
                          ref={isActive ? activePageAyahRef : undefined}
                          type="button"
                          key={ayah.numberInSurah}
                          aria-pressed={index === currentAyahIndex}
                          title={`عرض تفسير الآية ${ayah.numberInSurah} من سورة ${surahMeta.name}`}
                          onClick={() => {
                            if (index !== currentAyahIndex) {
                              handleStopAudio();
                              setCurrentAyahIndex(index);
                            }
                            setPrintedTafsirAyah(ayah);
                          }}
                          className={`inline text-right rounded-xl transition-colors cursor-pointer mx-0.5 px-1.5 py-0.5 ${
                            isActive
                              ? 'bg-[var(--wird-primary-soft)] ring-1 ring-[var(--wird-accent)]/60'
                              : isMastered
                                ? 'bg-[var(--wird-accent-soft)] hover:bg-[var(--wird-primary-soft)]'
                                : 'hover:bg-[var(--wird-surface-hover)]'
                          }`}
                        >
                          <span className="sr-only">{pageDisplayTexts[index]}</span>
                          {leadingWords && <span aria-hidden="true">{leadingWords}</span>}
                          <span aria-hidden="true" className="whitespace-nowrap">
                            <span>{trailingWord}</span>
                            {'\u00A0'}
                            <span className="ayah-number">{ayah.numberInSurah}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        ) : (
          /* Single Focused Ayah Studio (only when viewMode === 'focused') */
          <div className={`bg-[var(--wird-surface)] rounded-3xl ${displayPreferences.density === 'compact' ? 'p-4 md:p-6 space-y-3' : 'p-5 md:p-8 space-y-4'} border border-[var(--wird-border-gold)] shadow-xs text-center relative`}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--wird-border-gold)] text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold font-quran text-sm text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                  سورة {surahMeta.name} · الآية {currentAyah.numberInSurah}
                </span>
                <span aria-hidden="true" className="text-[var(--wird-muted)]/50">·</span>
                <span className="text-[11px] text-[var(--wird-muted)] tabular-nums">
                  الجزء {currentAyah.juz} · ص {currentAyah.page}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={Boolean(printedTafsirAyah)}
                  onClick={handleToggleCurrentAyahTafsir}
                  className={`min-h-10 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
                    printedTafsirAyah
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                      : 'border-[var(--wird-border-strong)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>تفسير الآية الحالية</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateDisplayPreferences({ viewMode: 'page' })}
                  aria-label="التبديل إلى عرض كل آيات الجلسة"
                  className="min-h-10 inline-flex items-center gap-1 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] px-2.5 py-1 text-xs font-bold text-[var(--wird-text)] whitespace-nowrap transition-colors"
                >
                  <span>عرض كل آيات الجلسة</span>
                </button>
              </div>
            </div>

            {currentAyah.numberInSurah === 1 && surahNumber !== 1 && surahNumber !== 9 && (
              <div className="font-quran text-lg text-[var(--wird-primary)] dark:text-[var(--wird-accent)] pb-2 border-b border-[var(--wird-border-gold)]">
                <QuranBasmala surahNumber={surahNumber} />
              </div>
            )}

            <div className="min-h-[130px] flex items-center justify-center py-2">
              <p
                onClick={maskLevel === 0 ? () => setPrintedTafsirAyah(currentAyah) : undefined}
                title={maskLevel === 0 ? `عرض تفسير الآية ${currentAyah.numberInSurah} من سورة ${surahMeta.name}` : undefined}
                className={`quran-text font-quran text-[var(--wird-text)] flex flex-wrap items-center justify-center gap-x-3 gap-y-4 ${
                  maskLevel === 0 ? 'cursor-pointer rounded-2xl px-3 py-1.5 hover:bg-[var(--wird-surface-muted)]/70 transition-colors' : ''
                }`}
                style={{
                  fontSize: `${displayPreferences.fontSize}px`,
                  lineHeight: displayPreferences.density === 'compact' ? 1.8 : 2.25
                }}
              >
                {renderMaskedWords()}
                <button
                  type="button"
                  onClick={event => {
                    event.stopPropagation();
                    setPrintedTafsirAyah(currentAyah);
                  }}
                  aria-label={`تفسير الآية ${currentAyah.numberInSurah} من سورة ${surahMeta.name}`}
                  title={`عرض تفسير الآية ${currentAyah.numberInSurah}`}
                  className="ayah-number cursor-pointer"
                >
                  {currentAyah.numberInSurah}
                </button>
              </p>
            </div>
          </div>
        )}

        {/* Unified Practice & Study Method Workstation (Masking + Repetition Counter + Study Mode + Weak-Verse Capture + Cumulative Studio) */}
        <div className="wird-card rounded-2xl p-3.5 sm:p-4 shadow-xs space-y-3.5 text-xs">
          {/* Top Row: Word Masking Controls + Manual Repetition Counter */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
            {/* Masking Controls (Enabled in both Connected and Focused views; disabled only in Printed facsimile view) */}
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2.5">
                <div className="inline-flex items-center gap-1.5 text-[var(--wird-muted)] font-semibold">
                  <EyeOff className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
                  <span>الإخفاء:</span>
                </div>

                <div
                  role="group"
                  aria-label="خيارات إخفاء الكلمات للتسميع"
                  className={`flex flex-wrap items-center bg-[var(--wird-surface-muted)] p-1 rounded-xl border border-[var(--wird-border)] gap-1 ${
                    isMaskingDisabled ? 'opacity-65' : ''
                  }`}
                >
                  {[
                    { level: 0, label: 'إظهار كامل' },
                    { level: 4, label: 'أول كلمة' },
                    { level: 1, label: 'إخفاء 30%' },
                    { level: 2, label: 'إخفاء 60%' },
                    { level: 3, label: 'إخفاء تام' },
                  ].map(m => (
                    <button
                      key={m.level}
                      type="button"
                      disabled={isMaskingDisabled}
                      aria-disabled={isMaskingDisabled}
                      aria-pressed={!isMaskingDisabled && maskLevel === m.level}
                      onClick={() => handleMaskLevelChange(m.level)}
                      title={isMaskingDisabled ? 'أوقف وضع المصحف المطبوع لتفعيل الإخفاء التفاعلي على الآية الحالية' : undefined}
                      className={`min-h-11 px-3 py-1.5 rounded-lg font-bold transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
                        !isMaskingDisabled && maskLevel === m.level
                          ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] shadow-xs'
                          : 'text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {isMaskingDisabled && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--wird-muted)]">
                  <span>الإخفاء التفاعلي متاح في العرض المتصل وآية واحدة</span>
                  <button
                    type="button"
                    onClick={() => updateDisplayPreferences({ mushafStyle: 'connected' })}
                    className="min-h-11 px-3 py-1.5 rounded-xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-bold hover:border-[var(--wird-accent)] transition-colors whitespace-nowrap"
                  >
                    العودة للعرض المتصل
                  </button>
                </div>
              )}
            </div>

            <div className="h-px lg:h-8 lg:w-px bg-[var(--wird-primary-soft)] dark:bg-[var(--wird-accent-soft)] shrink-0" aria-hidden="true" />

            {/* Manual Repetition Counter */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <Repeat className="w-4 h-4 text-[var(--wird-accent)]" />
                  <h4 className="font-bold text-xs text-[var(--wird-text)]">
                    عدّاد التكرار والتثبيت ({repeatCount} / {targetRepeats})
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-20 h-1.5 rounded-full bg-[var(--wird-border)] overflow-hidden" aria-hidden="true">
                    <div
                      className="h-full rounded-full bg-[var(--wird-accent)] transition-all duration-200"
                      style={{ width: `${repeatProgressPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--wird-muted)]">
                    مسافة (Space)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRepeatCount(c => Math.max(0, c - 1))}
                  className="min-h-11 min-w-11 rounded-xl bg-[var(--wird-surface-muted)] hover:bg-[var(--wird-surface-hover)] text-[var(--wird-text)] font-bold text-xs flex items-center justify-center border border-[var(--wird-border)]"
                  title="إنقاص مرة واحدة"
                >
                  -1
                </button>

                <button
                  type="button"
                  onClick={() => setRepeatCount(c => c + 1)}
                  className="min-h-11 px-4 py-2 wird-btn-accent font-bold rounded-xl text-xs sm:text-sm shadow-xs transition-transform active:scale-95 whitespace-nowrap"
                  title="زيادة التكرار (أو اضغط مسافة)"
                >
                  + تكرار ({repeatCount})
                </button>
              </div>
            </div>
          </div>

          {/* Second Row: Study Method Strip & Instant Weak-Verse Capture */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-[var(--wird-border)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-[var(--wird-muted)]">أسلوب الحفظ:</span>
              <div role="group" aria-label="اختيار أسلوب جلسة الحفظ" className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={studyMethod === 'free'}
                  onClick={() => setStudyMethod(saveStudyMethod(surahNumber, startAyah, endAyah, 'free'))}
                  className={`min-h-11 px-3 py-1.5 rounded-xl font-bold border transition-colors whitespace-nowrap ${
                    studyMethod === 'free'
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                      : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
                  }`}
                >
                  حفظ حر
                </button>
                <button
                  type="button"
                  aria-pressed={studyMethod === 'cumulative_linking'}
                  onClick={() => setStudyMethod(saveStudyMethod(surahNumber, startAyah, endAyah, 'cumulative_linking'))}
                  className={`min-h-11 px-3 py-1.5 rounded-xl font-bold border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    studyMethod === 'cumulative_linking'
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                      : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)]'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>الربط التراكمي والمنهجي</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onAddVerseToRevision && (
                <button
                  type="button"
                  onClick={handleCaptureWeakVerse}
                  disabled={isCapturingWeakVerse}
                  className={`min-h-11 px-3.5 py-2 rounded-xl border font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    weakMarkedAyahs.has(`${surahNumber}:${currentAyah.numberInSurah}`)
                      ? 'bg-[var(--wird-accent-soft)] border-[var(--wird-accent)] text-[var(--wird-accent)]'
                      : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border-gold)] text-[var(--wird-text)] hover:border-[var(--wird-accent)]'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--wird-accent)] shrink-0" />
                  <span>
                    {isCapturingWeakVerse
                      ? 'جارٍ التوثيق...'
                      : weakMarkedAyahs.has(`${surahNumber}:${currentAyah.numberInSurah}`)
                      ? 'مُوثّقة في المراجعة العاجلة'
                      : 'توثيق تعثر في هذه الآية'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {weakCaptureFeedback && weakCaptureFeedback.ayahKey === `${surahNumber}:${currentAyah.numberInSurah}` && (
            <p
              role="status"
              aria-live="polite"
              className={`text-[11px] font-semibold ${weakCaptureFeedback.success ? 'text-[var(--wird-primary)] dark:text-[var(--wird-accent)]' : 'text-rose-600 dark:text-rose-300'}`}
            >
              {weakCaptureFeedback.message}
            </p>
          )}

          {studyMethod === 'cumulative_linking' && (
            <CumulativeMemorizationStudio
              sessionAyahs={sessionAyahs}
              verifiedAyahTexts={pageDisplayTexts}
              currentAyahIndex={currentAyahIndex}
              repeatCount={repeatCount}
              targetRepeats={targetRepeats}
              maskLevel={maskLevel}
              isMaskingDisabled={isMaskingDisabled}
              progress={cumulativeProgress}
              isCumulativePlaying={isCumulativePlaying}
              masteryFeedback={masteryFeedback}
              onSelectMethod={handleSelectCumulativeMethod}
              onChangeWindowMode={mode =>
                setCumulativeProgress(prev => ({ ...prev, windowMode: mode }))
              }
              onChangeWindowSize={size =>
                setCumulativeProgress(prev => ({ ...prev, windowSize: size }))
              }
              onSelectAyahIndex={idx => {
                if (idx === currentAyahIndex) return;
                handleStopAudio();
                setCurrentAyahIndex(idx);
              }}
              onCompleteOverview={handleCompleteOverviewStage}
              onIncrementRepeat={() => setRepeatCount(c => c + 1)}
              onApplyMaskLevel={handleMaskLevelChange}
              onVerifyRecall={handleVerifyRecallForCurrentAyah}
              onConfirmMastery={handleConfirmCurrentAyahMastery}
              onResetCurrentAyah={handleResetCurrentCumulativeAyah}
              onPlayLinkRange={handleCumulativeLinkPlayback}
              onOpenAyahTafsir={ayah => setPrintedTafsirAyah(ayah)}
            />
          )}
        </div>

        {/* Muhaffidh Self-Recitation Voice Recorder & Comparison Studio */}
        {!isMaskingDisabled && (
          <SelfRecitationRecorderCard
            ayahKey={`${surahNumber}:${currentAyah.numberInSurah}`}
            surahNumber={surahNumber}
            surahName={surahMeta.name}
            ayahNumber={currentAyah.numberInSurah}
            sessionAyahs={sessionAyahs}
            verifiedAyahTexts={pageDisplayTexts}
            existingWeakAyahKeys={weakMarkedAyahs}
            onAutoHideForRecitation={() => {
              if (maskLevel === 0) handleMaskLevelChange(4);
            }}
            onRevealAfterRecitation={() => handleMaskLevelChange(0)}
            onPlayQari={() => void handleToggleAudio()}
            onStopExternalAudio={handleStopAudio}
            onMarkWeak={onAddVerseToRevision ? () => void handleCaptureWeakVerse() : undefined}
            onBatchAddWeakVerses={onAddVerseToRevision ? handleBatchCaptureWeakVerses : undefined}
          />
        )}
      </div>

      {/* 3. Unified Co-Located Audio Studio (Reciter, Speed, Single-Ayah Repeat & Bounded Segment Repeat ALL in one place) */}
      <section aria-label="إعدادات الصوت والمقطع الصوتي" className="wird-card rounded-2xl p-4 shadow-xs space-y-3.5">
        {/* Top Row: Shared Reciter + Speed + Per-Ayah Repeat + Single-Ayah Play */}
        <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-[var(--wird-border)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleToggleAudio}
              className={`min-h-11 px-4 rounded-xl inline-flex items-center justify-center gap-2 text-xs font-bold shadow-xs transition-all shrink-0 ${
                isPlaying
                  ? 'bg-[var(--wird-accent)] text-[var(--wird-accent-ink)]'
                  : 'bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)]'
              }`}
              title={isPlaying ? 'إيقاف مؤقت' : 'استماع للآية'}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'استماع للآية'}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{isPlaying ? 'إيقاف الآية' : `استماع للآية ${currentAyah.numberInSurah}`}</span>
            </button>

            {isAudioLoading && (
              <span role="status" className="text-xs font-semibold text-[var(--wird-muted)] whitespace-nowrap">
                جارٍ تحميل التلاوة…
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 sm:max-w-xl items-end">
            <label className="flex flex-col gap-1 text-[11px] text-[var(--wird-muted)] min-w-0">
              <span className="font-bold text-[var(--wird-text)]">القارئ</span>
              <select
                aria-label="اختيار القارئ في الجلسة"
                value={activeReciter}
                onChange={event => handleReciterChange(event.target.value as ReciterId)}
                className="min-h-11 w-full rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-2.5 text-xs font-semibold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)]"
              >
                {RECITERS.map(reciter => (
                  <option key={reciter.id} value={reciter.id}>{reciter.name}</option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-[11px] text-[var(--wird-muted)] min-w-0">
              <span className="font-bold text-[var(--wird-text)]">تكرار كل آية</span>
              <select
                aria-label="عدد مرات تكرار الصوت"
                value={audioRepeatCount}
                onChange={event => handleAudioRepeatCountChange(Number(event.target.value) as AudioRepeatCount)}
                className="min-h-11 w-full rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-2.5 text-xs font-semibold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)]"
              >
                <option value={1}>مرة واحدة</option>
                <option value={2}>مرتان</option>
                <option value={3}>3 مرات</option>
                <option value={5}>5 مرات</option>
                <option value={10}>10 مرات</option>
                <option value={-1}>حتى الإيقاف</option>
              </select>
            </label>

            <AudioPlaybackRateControl
              value={playbackRate}
              onChange={handlePlaybackRateChange}
              stackedLabel
            />
          </div>
        </div>

        {/* Bottom Row: Co-Located Segment Range (From / To) + Segment Repeat + Play Segment */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5 text-[var(--wird-accent)] shrink-0" />
              <span className="font-bold text-xs text-[var(--wird-text)]">تحديد المقطع الصوتي وتكراره وتشغيله مباشرة</span>
            </div>
            <span className="text-[11px] text-[var(--wird-muted)] tabular-nums">
              {sessionAyahs[segmentStartIndex] && sessionAyahs[segmentEndIndex]
                ? `من آية ${sessionAyahs[segmentStartIndex].numberInSurah} إلى آية ${sessionAyahs[segmentEndIndex].numberInSurah}`
                : 'نطاق الجلسة'}
              {' · كل آية '}
              {formatRepeatBadge(normalizeAyahSegmentRepeatCount(audioRepeatCount) as AudioRepeatCount, 'مستمر')}
              {' · المقطع '}
              {formatRepeatBadge(segmentRepeatCount, 'مستمر')}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2.5 items-end">
            <label className="flex flex-col gap-1 text-[11px] text-[var(--wird-muted)]">
              <span className="font-bold text-[var(--wird-text)]">من آية</span>
              <select
                aria-label="بداية المقطع الصوتي في الجلسة"
                value={segmentStartIndex}
                disabled={!sessionAyahs.length}
                onChange={event => {
                  const next = Number(event.target.value);
                  setSegmentStartIndex(next);
                  if (segmentEndIndex < next) setSegmentEndIndex(next);
                }}
                className="min-h-11 w-full rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-2.5 text-xs font-semibold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)]"
              >
                {sessionAyahs.map((ayah, index) => (
                  <option key={ayah.number} value={index}>آية {ayah.numberInSurah}</option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-[11px] text-[var(--wird-muted)]">
              <span className="font-bold text-[var(--wird-text)]">إلى آية</span>
              <select
                aria-label="نهاية المقطع الصوتي في الجلسة"
                value={segmentEndIndex}
                disabled={!sessionAyahs.length}
                onChange={event => setSegmentEndIndex(Number(event.target.value))}
                className="min-h-11 w-full rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-2.5 text-xs font-semibold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)]"
              >
                {sessionAyahs.slice(segmentStartIndex).map((ayah, offset) => (
                  <option key={ayah.number} value={segmentStartIndex + offset}>آية {ayah.numberInSurah}</option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-[11px] text-[var(--wird-muted)] col-span-2 sm:col-span-1">
              <span className="font-bold text-[var(--wird-text)]">تكرار المقطع</span>
              <select
                aria-label="عدد مرات تكرار المقطع الصوتي"
                value={segmentRepeatCount}
                onChange={event => handleSegmentRepeatCountChange(Number(event.target.value) as AudioRepeatCount)}
                className="min-h-11 w-full rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-2.5 text-xs font-semibold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)]"
              >
                <option value={1}>مرة واحدة</option>
                <option value={2}>مرتان</option>
                <option value={3}>3 مرات</option>
                <option value={5}>5 مرات</option>
                <option value={10}>10 مرات</option>
                <option value={-1}>مستمر</option>
              </select>
            </label>

            <button
              type="button"
              disabled={!sessionAyahs.length}
              onClick={handleToggleSegmentAudio}
              className={`col-span-2 sm:col-span-1 min-h-11 rounded-xl px-4 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap ${
                isSegmentPlaying
                  ? 'bg-[var(--wird-accent)] text-[var(--wird-accent-ink)]'
                  : 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] hover:bg-[var(--wird-primary-hover)]'
              }`}
            >
              {isSegmentPlaying ? <Pause className="w-4 h-4 shrink-0" /> : <Play className="w-4 h-4 fill-current shrink-0" />}
              <span>{isSegmentPlaying ? 'إيقاف مؤقت للمقطع الصوتي' : isSegmentPaused ? 'استئناف المقطع الصوتي' : 'تشغيل المقطع الصوتي المحدد'}</span>
            </button>
          </div>
        </div>

        {segmentProgress && (
          <div aria-live="polite" className="pt-2 border-t border-[var(--wird-border)] text-[11px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] tabular-nums text-center sm:text-right">
            قيد التلاوة: آية {segmentProgress.ayahNumber} · تكرار الآية {segmentProgress.ayahIteration}/{normalizeAyahSegmentRepeatCount(audioRepeatCount)} · دورة المقطع {segmentProgress.cycle}{segmentRepeatCount === -1 ? ' (مستمر)' : `/${segmentRepeatCount}`}
          </div>
        )}
      </section>

      {/* 4. Collapsed Ayah Tafsir Accordion */}
      <SessionTafsirPanel ayah={currentAyah} />

      {completionError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/45 p-3.5 text-xs font-semibold text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{completionError}</span>
          <button
            type="button"
            onClick={() => void handleRequestCompleteSession()}
            className="min-h-10 px-3 py-1.5 rounded-xl bg-rose-700 text-white font-bold"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Portaled Bottom-Up Half-Page Tafsir Sheet for Connected & Focused Session Modes */}
      {!isPrintedMushafMode && printedTafsirAyah && (
        <TafsirSheet
          ayah={printedTafsirAyah}
          onSelectAyah={nextAyah => setPrintedTafsirAyah(nextAyah)}
          onClose={() => setPrintedTafsirAyah(null)}
          pageNumber={printedTafsirAyah.page}
          pageAyahs={sessionAyahs}
        />
      )}

      {/* Focused Modal Confirmation Dialog when in Cumulative Linking Mode (portaled to document.body) */}
      {awaitingFinalConfirm && studyMethod === 'cumulative_linking' && !cumulativeProgress.finalSegmentConfirmed && (() => {
        const confirmDialogNode = (
          <div
            className="fixed inset-0 z-[96] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => {
              if (!isCompleting) setAwaitingFinalConfirm(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="cumulative-confirm-dialog-title"
              aria-label="تأكيد إتمام المقطع المتصل"
              onClick={event => event.stopPropagation()}
              className="w-full max-w-md rounded-3xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)] p-6 shadow-2xl space-y-4 text-right"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                    الربط التراكمي والمنهجي
                  </span>
                  <h3
                    id="cumulative-confirm-dialog-title"
                    className="text-base font-bold text-[var(--wird-text)]"
                  >
                    تأكيد الربط الختامي للورد ({sessionAyahs[0]?.numberInSurah ?? startAyah}–{sessionAyahs[sessionAyahs.length - 1]?.numberInSurah ?? endAyah})
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={isCompleting}
                  onClick={() => setAwaitingFinalConfirm(false)}
                  aria-label="إغلاق حوار التأكيد"
                  className="min-h-11 min-w-11 flex items-center justify-center rounded-xl text-[var(--wird-muted)] hover:text-[var(--wird-text)] dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs leading-6 text-[var(--wird-muted)]">
                أكّد تسميع ومراجعة كامل مقطع الجلسة متصلاً قبل تسجيل إتمام جلسة الحفظ في سجلك اليومي.
              </p>

              <div className="rounded-2xl bg-white/80 dark:bg-[var(--wird-surface)] border border-[var(--wird-border)] px-4 py-3 text-xs flex items-center justify-between">
                <span className="text-[var(--wird-muted)]">الآيات المثبتة في هذه الجلسة</span>
                <span className="font-mono tabular-nums font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                  {masteredIndices.size} / {sessionAyahs.length}
                </span>
              </div>

              {completionError && (
                <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {completionError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isCompleting}
                  onClick={() => setAwaitingFinalConfirm(false)}
                  className="min-h-11 px-4 py-2 rounded-xl border border-[var(--wird-border-strong)] text-xs font-bold text-[var(--wird-text)] hover:border-[var(--wird-accent)]"
                >
                  مراجعة إضافية
                </button>
                <button
                  ref={modalConfirmButtonRef}
                  type="button"
                  disabled={isCompleting}
                  onClick={() => {
                    const confirmed = confirmFinalSegmentMastery(cumulativeProgress);
                    saveCumulativeSessionProgress(confirmed);
                    setCumulativeProgress(confirmed);
                    setAwaitingFinalConfirm(false);
                    void finalizeSessionCompletion();
                  }}
                  className="min-h-11 px-4 py-2 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] dark:bg-[var(--wird-accent)] dark:text-[var(--wird-accent-ink)] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isCompleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>تأكيد إتمام كامل المقطع</span>
                </button>
              </div>
            </section>
          </div>
        );
        return typeof document !== 'undefined' && document.body
          ? createPortal(confirmDialogNode, document.body)
          : confirmDialogNode;
      })()}

      {/* 5. Sticky Session Navigation */}
      <div
        role="group"
        aria-label="التنقل بين آيات جلسة الحفظ"
        className="sticky bottom-2 z-30 flex items-center justify-between gap-2 rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface)]/95 backdrop-blur-md p-2 sm:p-3 shadow-lg"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      >
        <button
          onClick={handlePrevAyah}
          disabled={currentAyahIndex === 0}
          className="min-h-14 flex flex-1 items-center justify-center gap-2 px-3 py-2.5 bg-white hover:bg-[var(--wird-surface-muted)] dark:bg-[var(--wird-surface)] dark:hover:bg-[var(--wird-surface-hover)] text-[var(--wird-text)] border border-[var(--wird-border)] rounded-xl text-xs sm:text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="w-4 h-4 shrink-0" />
          <span>السابقة</span>
        </button>

        <label className="sr-only" htmlFor="session-ayah-jump">الانتقال المباشر إلى آية في الجلسة</label>
        <select
          id="session-ayah-jump"
          aria-label="الانتقال المباشر إلى آية في الجلسة"
          title="انتقل مباشرة إلى آية"
          value={currentAyahIndex}
          onChange={event => {
            const nextIndex = Number(event.target.value);
            if (!Number.isInteger(nextIndex) || nextIndex < 0 || nextIndex >= sessionAyahs.length || nextIndex === currentAyahIndex) return;
            handleStopAudio();
            setCurrentAyahIndex(nextIndex);
          }}
          className="min-h-14 w-20 sm:w-28 shrink-0 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] px-1 text-center text-xs font-bold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
        >
          {sessionAyahs.map((ayah, index) => (
            <option key={ayah.number} value={index}>آية {ayah.numberInSurah}</option>
          ))}
        </select>

        <button
          type="button"
          disabled={isCompleting}
          onClick={handleNextAyah}
          className="min-h-14 flex flex-[1.4] items-center justify-center gap-2 px-3 sm:px-5 py-2.5 bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors active:scale-[0.98] disabled:opacity-60"
        >
          {isCompleting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>جارٍ إتمام الجلسة...</span>
            </>
          ) : (
            <>
              <span>
                {currentAyahIndex === sessionAyahs.length - 1 ? 'إتمام الجلسة' : 'الآية التالية'}
              </span>
              <ChevronLeft className="w-4 h-4 shrink-0" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
