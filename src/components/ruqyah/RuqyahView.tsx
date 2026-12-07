import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  buildAudioRuqyahSessionQueue,
  getRuqyahAudioQueueForItems,
  getRuqyahAyahs,
  parseRuqyahVerseRange
} from '../../services/ruqyahContentService';
import type { RuqyahSessionAudioEntry } from '../../services/ruqyahContentService';
import type { Ayah } from '../../types/quran';
import { QuranText } from '../shared/QuranText';
import { buildQuranAyahAudioUrl, FALLBACK_QURAN_RECITERS, fetchQuranReciters } from '../../services/ruqyahAudioService';
import { requestOfflineAudioCache } from '../../services/audioService';
import { offlineQuranAudioLibrary } from '../../services/offlineQuranAudioLibrary';
import {
  ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT,
  ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT,
  collectRuqyahOfflineAudioTargets,
  getAdhkarRuqyahOfflineReadiness,
  getSavedRuqyahSheikhId,
  hasRealSheikhPerItemAudioForRuqyahDua,
  prepareAdhkarRuqyahScopeOffline,
  resolvePropheticDhikrPlaybackSource,
  resolveRealSheikhMp3Source,
  saveRuqyahSheikhId,
  type OfflineAudioReadiness
} from '../../services/adhkarRuqyahAudioService';
import {
  HISN_MUSLIM_SHEIKH_NAME_AR,
  REAL_RUQYAH_SHEIKH_VOICES,
  getRealRuqyahSheikhVoice,
  type RealRuqyahSheikhId
} from '../../data/adhkarRuqyahSheikhAudio';
import { RealSheikhAudioDeck, type RealSheikhOption } from '../shared/RealSheikhAudioDeck';
import type { MemorizedAyahRange } from '../../services/memorizedRangeService';
import { ALL_SURAHS } from '../../data/quranMeta';
import { getRuqyahProgressDeviceId, loadRuqyahProgress } from '../../services/ruqyahProgressService';
import {
  adjustRuqyahProgressCounter,
  createEmptyRuqyahProgressSnapshot,
  getRuqyahScopedCounterKey,
  migrateRuqyahProgressSnapshot,
  resetRuqyahProgressCounter
} from '../../services/ruqyahProgressSchema';
import type { RuqyahProgressSnapshotV2 } from '../../services/ruqyahProgressSchema';
import { persistRuqyahProgressSnapshot } from '../../services/journaledSnapshotService';
import { STORAGE_KEYS, StorageService } from '../../services/storageService';
import {
  getSavedPlaybackRate,
  getSavedRuqyahReciterId,
  savePlaybackRate,
  savePreferredReciter,
  subscribeAudioPreferences
} from '../../services/audioPreferences';
import { globalAudioCoordinator } from '../../services/globalAudioCoordinator';
import { readRuqyahFavorites, toggleRuqyahFavorite } from '../../services/ruqyahFavoritesService';
import {
  ADHKAR_PROGRESS_CHANGED_EVENT,
  readAdhkarProgressStore,
  toRuqyahAdhkarFavoriteId,
  toggleRuqyahInAdhkarFavorites
} from '../../services/adhkarProgressService';
import { RuqyahApiLibrary } from './RuqyahApiLibrary';
import { RuqyahCountdownRing } from './RuqyahCountdownRing';
import { AudioRuqyahStudio } from './AudioRuqyahStudio';
import type { SessionOfflineDownloadState } from './AudioRuqyahStudio';
import {
  ShieldCheck,
  Volume2,
  Play,
  Pause,
  Square,
  RotateCcw,
  CheckCircle2,
  BookOpen,
  Heart,
  Info,
  Headphones,
  Eye,
  EyeOff,
  Copy,
  Check,
  Search,
  X,
  Home,
  CloudMoon,
  Shield,
  Download,
  Loader2,
  ChevronDown,
  SlidersHorizontal,
  Star
} from 'lucide-react';
import {
  AUDIO_RUQYAH_SESSIONS,
  RUQYAH_CATEGORIES,
  RUQYAH_GUIDELINES,
  RUQYAH_ITEMS,
  getRuqyahCategoryMeta,
  getRuqyahItemsByCategory
} from '../../data/ruqyahData';
import type { RuqyahAudioSession, RuqyahCategory, RuqyahItem } from '../../data/ruqyahData';
import { WirdIslamicPattern } from '../brand/WirdPattern';
import { DisplaySettingsPanelContent, useReadingDisplayPreferences } from '../shared/DisplaySettingsMenu';
import { READING_PAGE_WIDTH_CLASSES } from '../../services/readingDisplayPreferences';

interface RuqyahViewProps {
  onToast?: (message: string, type?: 'success' | 'info' | 'warn' | 'error') => void;
}

type RuqyahWorkspaceMode = 'interactive' | 'audio_studio' | 'guidelines' | 'api_library';

const RUQYAH_SHOW_NOTES_STORAGE_KEY = 'wird.ruqyah.showNotes.v1';

const RECITATION_CATEGORIES = RUQYAH_CATEGORIES.filter(cat => cat.id !== 'guidelines');

function renderCategoryIcon(catId: RuqyahCategory, className = 'w-4 h-4') {
  switch (catId) {
    case 'brief':
      return <BookOpen className={className} />;
    case 'medium':
      return <BookOpen className={className} />;
    case 'full':
      return <ShieldCheck className={className} />;
    case 'eye_envy':
      return <Heart className={className} />;
    case 'illness':
      return <Heart className={className} />;
    case 'magic_protection':
      return <Shield className={className} />;
    case 'children_home':
      return <Home className={className} />;
    case 'anxiety_sleep':
      return <CloudMoon className={className} />;
    case 'guidelines':
    default:
      return <Info className={className} />;
  }
}

type RuqyahSourceFilter = 'all' | 'quran' | 'dua';

function buildRangesFromRuqyahItems(items: RuqyahItem[]): MemorizedAyahRange[] {
  const ranges: MemorizedAyahRange[] = [];
  for (const item of items) {
    if (item.type !== 'quran' || !item.surahNumber || !item.verseRange) continue;
    try {
      const parsed = parseRuqyahVerseRange(item.verseRange);
      ranges.push({
        surahNumber: item.surahNumber,
        startAyah: parsed.start,
        endAyah: parsed.end
      });
    } catch {
      // ignore invalid range
    }
  }
  return ranges;
}

type ManagedQueueEntry = {
  entryKind?: 'quran' | 'dua' | 'sheikh_full';
  globalAyahNumber: number;
  itemId: string;
  title: string;
  duaText?: string;
  sheikhMp3Url?: string;
  sheikhNameAr?: string;
  surahNumber?: number;
  ayahNumber?: number;
  ayahText?: string;
  surahName?: string;
  passageIndex?: number;
};

export const RuqyahView: React.FC<RuqyahViewProps> = ({ onToast }) => {
  const currentStorageScope = StorageService.getStorageScope();
  const {
    preferences: displayPreferences,
    updatePreferences: updateDisplayPreferences,
    resetPreferences: resetDisplayPreferences,
  } = useReadingDisplayPreferences('ruqyah');
  const [activeCategory, setActiveCategory] = useState<RuqyahCategory>('brief');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState<boolean>(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => readRuqyahFavorites());
  const [viewMode, setViewMode] = useState<RuqyahWorkspaceMode>('interactive');
  const [sourceFilter, setSourceFilter] = useState<RuqyahSourceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showExplanationAndSource, setShowExplanationAndSource] = useState<boolean>(() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(RUQYAH_SHOW_NOTES_STORAGE_KEY) : null;
      return saved === null ? true : saved !== 'false';
    } catch {
      return true;
    }
  });
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);

  // Counter states per item (itemId -> current count)
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [progressSnapshot, setProgressSnapshot] = useState<RuqyahProgressSnapshotV2 | null>(null);
  const [progressDeviceId, setProgressDeviceId] = useState<string | null>(null);
  const [progressHydrated, setProgressHydrated] = useState(false);
  const [progressDirty, setProgressDirty] = useState(false);
  const [progressScope, setProgressScope] = useState(currentStorageScope);
  const [progressCorrupt, setProgressCorrupt] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(true);
  const [showResetConfirmation, setShowResetConfirmation] = useState(false);
  const [showRuqyahSettingsMenu, setShowRuqyahSettingsMenu] = useState(false);
  const resetTriggerRef = useRef<HTMLButtonElement>(null);

  // Audio state (shared across Interactive Reader & Audio Ruqyah Studio through ONE managed <audio> element)
  const [reciters, setReciters] = useState(FALLBACK_QURAN_RECITERS);
  const [selectedReciterId, setSelectedReciterId] = useState<string>(() => getSavedRuqyahReciterId('ar.husary'));
  const [selectedRuqyahSheikhId, setSelectedRuqyahSheikhId] = useState<RealRuqyahSheikhId>(() =>
    getSavedRuqyahSheikhId()
  );
  const [playbackRate, setPlaybackRate] = useState<number>(() => getSavedPlaybackRate());
  const [audioIsPlaying, setAudioIsPlaying] = useState(false);
  const [audioIsLoading, setAudioIsLoading] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [audioStatusMessage, setAudioStatusMessage] = useState('');
  const [audioQueueLabel, setAudioQueueLabel] = useState('');
  const [audioCurrentItemTitle, setAudioCurrentItemTitle] = useState('');
  const [audioCurrentItemId, setAudioCurrentItemId] = useState<string | null>(null);
  const [audioQueuePosition, setAudioQueuePosition] = useState(0);
  const [audioQueueLength, setAudioQueueLength] = useState(0);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioVolume, setAudioVolume] = useState(0.85);

  // Audio Ruqyah Studio & Offline Audio Library state
  const [activeAudioSessionId, setActiveAudioSessionId] = useState<string | null>(null);
  const [audioIsOfflinePlayback, setAudioIsOfflinePlayback] = useState(false);
  const [availableOfflineAyahs, setAvailableOfflineAyahs] = useState<Set<number>>(() => new Set());
  const [categoryFullOfflineReadiness, setCategoryFullOfflineReadiness] = useState<OfflineAudioReadiness | null>(null);
  const [sessionDownloads, setSessionDownloads] = useState<Record<string, SessionOfflineDownloadState | undefined>>({});
  const [categoryDownloadState, setCategoryDownloadState] = useState<SessionOfflineDownloadState | null>(null);
  const [audioCurrentAyahText, setAudioCurrentAyahText] = useState('');
  const [audioCurrentSurahName, setAudioCurrentSurahName] = useState('');
  const [audioCurrentSurahNumber, setAudioCurrentSurahNumber] = useState(1);
  const [audioCurrentAyahNumber, setAudioCurrentAyahNumber] = useState(1);
  const [audioCurrentPassageIndex, setAudioCurrentPassageIndex] = useState(0);
  const [sessionLoopEnabled, setSessionLoopEnabled] = useState(false);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState<number | null>(null);

  // Verified local Quran chunk loading state
  const [quranAyahsByItem, setQuranAyahsByItem] = useState<Record<string, Ayah[]>>({});
  const [quranLoadingItems, setQuranLoadingItems] = useState<Record<string, boolean>>({});
  const [quranErrors, setQuranErrors] = useState<Record<string, string>>({});
  const [quranRetryNonce, setQuranRetryNonce] = useState(0);
  const [isOnline, setIsOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeBlobRevokeRef = useRef<(() => void) | null>(null);
  const availableOfflineAyahsRef = useRef<Set<number>>(new Set());
  const selectedReciterIdRef = useRef(selectedReciterId);
  const sessionLoopRef = useRef(sessionLoopEnabled);
  const activeAudioSessionIdRef = useRef<string | null>(null);
  const sessionPassageStartIndicesRef = useRef<number[]>([]);
  const stopRuqyahAudioRef = useRef<() => void>(() => {});
  const audioQueueRef = useRef<ManagedQueueEntry[]>([]);
  const audioQueueIndexRef = useRef(0);
  const audioRequestIdRef = useRef(0);
  const audioBuildRequestIdRef = useRef(0);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  const favoriteIdSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const [adhkarFavoriteIds, setAdhkarFavoriteIds] = useState<string[]>(() => readAdhkarProgressStore().favoriteIds);
  const adhkarFavoriteIdSet = useMemo(() => new Set(adhkarFavoriteIds), [adhkarFavoriteIds]);

  useEffect(() => {
    const refreshFavorites = () => setFavoriteIds(readRuqyahFavorites());
    const refreshAdhkarFavorites = () => setAdhkarFavoriteIds(readAdhkarProgressStore().favoriteIds);
    const refreshAll = () => {
      refreshFavorites();
      refreshAdhkarFavorites();
    };
    const onSheikhChanged = () => setSelectedRuqyahSheikhId(getSavedRuqyahSheikhId());
    window.addEventListener('wird:cloud-sync-applied', refreshAll);
    window.addEventListener('wird:auxiliary-sync-applied', refreshAll);
    window.addEventListener('wird:ruqyah-favorites-changed', refreshFavorites);
    window.addEventListener(ADHKAR_PROGRESS_CHANGED_EVENT, refreshAdhkarFavorites);
    window.addEventListener(ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT, onSheikhChanged);
    return () => {
      window.removeEventListener('wird:cloud-sync-applied', refreshAll);
      window.removeEventListener('wird:auxiliary-sync-applied', refreshAll);
      window.removeEventListener('wird:ruqyah-favorites-changed', refreshFavorites);
      window.removeEventListener(ADHKAR_PROGRESS_CHANGED_EVENT, refreshAdhkarFavorites);
      window.removeEventListener(ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT, onSheikhChanged);
    };
  }, [currentStorageScope]);

  const handleToggleFavoriteItem = (item: RuqyahItem) => {
    const res = toggleRuqyahFavorite(item.id);
    setFavoriteIds(res.favorites);
    onToast?.(
      res.added
        ? `تمت إضافة «${item.title}» إلى مفضلة الرقية.`
        : `تمت إزالة «${item.title}» من مفضلة الرقية.`,
      res.added ? 'success' : 'info'
    );
  };

  const handleToggleAdhkarFavoriteItem = (item: RuqyahItem) => {
    const res = toggleRuqyahInAdhkarFavorites(item.id);
    setAdhkarFavoriteIds(res.store.favoriteIds);
    onToast?.(
      res.added
        ? `تمت إضافة «${item.title}» إلى الأذكار المفضلة.`
        : `تمت إزالة «${item.title}» من الأذكار المفضلة.`,
      res.added ? 'success' : 'info'
    );
  };

  const favoriteItems = useMemo(() => {
    const uniqueById = new Map<string, RuqyahItem>();
    for (const item of RUQYAH_ITEMS) {
      if (item.type !== 'guideline' && favoriteIdSet.has(item.id) && !uniqueById.has(item.id)) {
        uniqueById.set(item.id, item);
      }
    }
    const quranList = Array.from(uniqueById.values()).filter((i) => i.type === 'quran');
    const duaList = Array.from(uniqueById.values()).filter((i) => i.type !== 'quran');
    return [...quranList, ...duaList];
  }, [favoriteIdSet]);

  const activeCounterScope = showFavoritesOnly ? 'favorites' : activeCategory;

  const currentItems = useMemo(
    () => (showFavoritesOnly ? favoriteItems : getRuqyahItemsByCategory(activeCategory)),
    [showFavoritesOnly, favoriteItems, activeCategory]
  );
  const activeCategoryMeta = useMemo(
    () =>
      showFavoritesOnly
        ? {
            id: 'brief' as RuqyahCategory,
            label: 'مفضلة الرقية الشرعية',
            description: 'آياتك وأدعيتك المحفوظة للوصول السريع والمزامنة عبر حسابك',
          }
        : getRuqyahCategoryMeta(activeCategory),
    [showFavoritesOnly, activeCategory]
  );

  const categoryQuranCount = useMemo(() => currentItems.filter(i => i.type === 'quran').length, [currentItems]);
  const categoryDuaCount = useMemo(() => currentItems.filter(i => i.type === 'dua').length, [currentItems]);

  const categoryOfflineSummary = useMemo(() => {
    if (categoryFullOfflineReadiness) {
      return {
        cached: categoryFullOfflineReadiness.totalCached,
        total: categoryFullOfflineReadiness.totalItems,
        isReady: categoryFullOfflineReadiness.isReady
      };
    }
    const globals = new Set<number>();
    for (const item of currentItems) {
      if (item.type !== 'quran' || !item.surahNumber || !item.verseRange) continue;
      try {
        const range = parseRuqyahVerseRange(item.verseRange);
        const preceding = ALL_SURAHS.slice(0, item.surahNumber - 1).reduce((s, x) => s + x.versesCount, 0);
        for (let a = range.start; a <= range.end; a++) globals.add(preceding + a);
      } catch {
        // ignore
      }
    }
    const list = [...globals];
    const cached = list.filter(g => availableOfflineAyahs.has(g)).length;
    return { cached, total: list.length, isReady: list.length > 0 && cached === list.length };
  }, [currentItems, availableOfflineAyahs, categoryFullOfflineReadiness]);

  useEffect(() => {
    let active = true;
    const refreshFullCategoryReadiness = async () => {
      try {
        const targets = collectRuqyahOfflineAudioTargets(currentItems);
        const ready = await getAdhkarRuqyahOfflineReadiness(targets, selectedReciterId);
        if (active) setCategoryFullOfflineReadiness(ready);
      } catch {
        if (active) setCategoryFullOfflineReadiness(null);
      }
    };
    void refreshFullCategoryReadiness();
    const onOfflineChanged = () => void refreshFullCategoryReadiness();
    window.addEventListener(ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT, onOfflineChanged);
    return () => {
      active = false;
      window.removeEventListener(ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT, onOfflineChanged);
    };
  }, [currentItems, selectedReciterId, availableOfflineAyahs]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim();
    return currentItems.filter(item => {
      if (sourceFilter === 'quran' && item.type !== 'quran') return false;
      if (sourceFilter === 'dua' && item.type !== 'dua') return false;
      if (!q) return true;
      return (
        item.title.includes(q) ||
        item.text.includes(q) ||
        (item.surahName && item.surahName.includes(q)) ||
        (item.source && item.source.includes(q)) ||
        (item.explanation && item.explanation.includes(q))
      );
    });
  }, [currentItems, searchQuery, sourceFilter]);

  useEffect(() => {
    sessionLoopRef.current = sessionLoopEnabled;
  }, [sessionLoopEnabled]);

  useEffect(() => {
    activeAudioSessionIdRef.current = activeAudioSessionId;
  }, [activeAudioSessionId]);

  useEffect(() => {
    const updateOnlineStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);

  // Sleep timer countdown for Audio Ruqyah Studio
  useEffect(() => {
    if (sleepTimerRemainingSec === null) return;
    if (sleepTimerRemainingSec <= 0) {
      stopRuqyahAudioRef.current();
      setSleepTimerMinutes(null);
      setSleepTimerRemainingSec(null);
      setAudioStatusMessage('توقفت الرقية المسموعة تلقائياً بانتهاء مؤقّت النوم.');
      return;
    }
    const timer = window.setInterval(() => {
      setSleepTimerRemainingSec(prev => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sleepTimerRemainingSec]);

  useEffect(() => {
    let active = true;
    const quranItems = currentItems.filter(candidate => candidate.type === 'quran');
    setQuranAyahsByItem({});
    setQuranErrors({});
    setQuranLoadingItems(Object.fromEntries(quranItems.map(candidate => [candidate.id, true])));

    void Promise.all(quranItems.map(async candidate => {
      try {
        const ayahs = await getRuqyahAyahs(candidate);
        if (active) setQuranAyahsByItem(previous => ({ ...previous, [candidate.id]: ayahs }));
      } catch (error) {
        if (active) setQuranErrors(previous => ({
          ...previous,
          [candidate.id]: error instanceof Error ? error.message : 'تعذر تحميل آيات المصحف المحلي المعتمد.'
        }));
      } finally {
        if (active) setQuranLoadingItems(previous => ({ ...previous, [candidate.id]: false }));
      }
    }));

    return () => {
      active = false;
      audioBuildRequestIdRef.current += 1;
      audioRequestIdRef.current += 1;
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
    };
  }, [activeCategory, quranRetryNonce]);

  useEffect(() => {
    if (showFavoritesOnly) {
      setQuranRetryNonce(value => value + 1);
    }
  }, [showFavoritesOnly, favoriteIds.length]);

  const formatAudioTime = (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds <= 0) return '00:00';
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60);
    return String(minutes).padStart(2, '0') + ':' + String(remainder).padStart(2, '0');
  };

  const playAudioQueuePosition = async (index: number) => {
    const requestId = ++audioRequestIdRef.current;
    const audio = audioRef.current;
    const entry = audioQueueRef.current[index];
    if (!audio || !entry) return;

    audioQueueIndexRef.current = index;
    setAudioQueuePosition(index + 1);
    setAudioCurrentItemId(entry.itemId);
    setAudioCurrentItemTitle(entry.title);
    setAudioCurrentAyahText(entry.ayahText || '');
    setAudioCurrentSurahName(entry.surahName || '');
    setAudioCurrentSurahNumber(entry.surahNumber || 1);
    setAudioCurrentAyahNumber(entry.ayahNumber || 1);
    if (typeof entry.passageIndex === 'number') {
      setAudioCurrentPassageIndex(entry.passageIndex);
    }
    setAudioCurrentTime(0);
    setAudioDuration(0);
    setAudioIsLoading(true);
    setAudioError('');
    setAudioStatusMessage('');

    try {
      globalAudioCoordinator.claimFocus('ruqyah');
      activeBlobRevokeRef.current?.();
      activeBlobRevokeRef.current = null;
      audio.playbackRate = getSavedPlaybackRate();

      if (entry.entryKind === 'sheikh_full' && entry.sheikhMp3Url) {
        const resolvedSheikh = await resolveRealSheikhMp3Source(
          entry.sheikhMp3Url,
          entry.sheikhNameAr || 'الشيخ مشاري راشد العفاسي',
          { autoCacheOnPlay: false }
        );
        if (requestId !== audioRequestIdRef.current) {
          resolvedSheikh.revoke?.();
          return;
        }
        activeBlobRevokeRef.current = resolvedSheikh.revoke ?? null;
        setAudioIsOfflinePlayback(resolvedSheikh.sourceKind === 'offline-cache');
        audio.src = resolvedSheikh.src;
      } else if (entry.entryKind === 'dua') {
        const resolvedDua = await resolvePropheticDhikrPlaybackSource(entry.itemId);
        if (requestId !== audioRequestIdRef.current) {
          resolvedDua.revoke?.();
          return;
        }
        activeBlobRevokeRef.current = resolvedDua.revoke ?? null;
        setAudioIsOfflinePlayback(resolvedDua.sourceKind === 'offline-cache');
        audio.src = resolvedDua.src;
      } else {
        requestOfflineAudioCache(
          audioQueueRef.current
            .slice(index, index + 20)
            .filter(item => item.entryKind !== 'dua' && item.entryKind !== 'sheikh_full' && item.globalAyahNumber > 0)
            .map(item =>
              buildQuranAyahAudioUrl(selectedReciterIdRef.current, item.globalAyahNumber)
            )
        );
        const networkUrl = buildQuranAyahAudioUrl(selectedReciterIdRef.current, entry.globalAyahNumber);
        if (availableOfflineAyahsRef.current.has(entry.globalAyahNumber)) {
          const resolved = await offlineQuranAudioLibrary.resolvePlaybackSource(
            selectedReciterIdRef.current,
            entry.globalAyahNumber,
            networkUrl
          );
          if (requestId !== audioRequestIdRef.current) {
            resolved.revoke?.();
            return;
          }
          if (resolved.sourceKind === 'local-cache') {
            activeBlobRevokeRef.current = resolved.revoke ?? null;
            setAudioIsOfflinePlayback(true);
            audio.src = resolved.src;
          } else {
            setAudioIsOfflinePlayback(false);
            audio.src = buildQuranAyahAudioUrl(selectedReciterIdRef.current, entry.globalAyahNumber);
          }
        } else {
          setAudioIsOfflinePlayback(false);
          audio.src = buildQuranAyahAudioUrl(selectedReciterIdRef.current, entry.globalAyahNumber);
        }
      }
      audio.load();

      // Update OS MediaSession for lock-screen & background playback controls
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
        try {
          const activeReciter = reciters.find(r => r.id === selectedReciterIdRef.current);
          navigator.mediaSession.metadata = new MediaMetadata({
            title:
              entry.entryKind === 'dua' || entry.entryKind === 'sheikh_full'
                ? entry.title
                : entry.surahName
                ? `${entry.title} — سورة ${entry.surahName} (${entry.ayahNumber || 1})`
                : entry.title,
            artist:
              entry.entryKind === 'sheikh_full'
                ? entry.sheikhNameAr || 'الرقية الشرعية بصوت الشيخ'
                : entry.entryKind === 'dua'
                ? HISN_MUSLIM_SHEIKH_NAME_AR
                : activeReciter?.arabicName || 'تلاوة قرآنية معتمدة',
            album: 'الرقية الشرعية — وِرد',
            artwork: [
              { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }
            ]
          });
          navigator.mediaSession.playbackState = 'playing';
        } catch {
          // ignore MediaSession errors on restricted platforms
        }
      }

      await audio.play();
      if (requestId !== audioRequestIdRef.current) return;
      setAudioIsPlaying(true);
      setAudioIsLoading(false);
    } catch {
      if (requestId !== audioRequestIdRef.current) return;
      setAudioIsPlaying(false);
      setAudioIsLoading(false);
      setAudioError(
        entry.entryKind === 'dua' || entry.entryKind === 'sheikh_full'
          ? 'تعذر تشغيل صوت الشيخ حالياً؛ تحقق من الاتصال أو حفظ التسجيل دون إنترنت.'
          : 'تعذر تشغيل التلاوة من المصدر المعتمد. تحقق من الاتصال ثم أعد المحاولة.'
      );
    }
  };

  const ruqyahSheikhOptions = useMemo<RealSheikhOption[]>(
    () =>
      REAL_RUQYAH_SHEIKH_VOICES.map(s => ({
        id: s.id,
        nameAr: s.nameAr,
        subtitleAr: s.subtitleAr,
        durationAr: s.durationAr,
        mp3Url: s.mp3Url,
        trackLabelAr: `الرقية الشرعية الكاملة — ${s.nameAr}`,
        youtubeVideoId: s.youtubeVideoId,
        youtubeTitleAr: s.youtubeTitleAr,
      })),
    []
  );

  const handleSelectRuqyahSheikh = (nextId: string) => {
    const typedId = nextId as RealRuqyahSheikhId;
    setSelectedRuqyahSheikhId(typedId);
    saveRuqyahSheikhId(typedId);
    if (audioCurrentItemId?.startsWith('sheikh-ruqyah:')) {
      stopRuqyahAudio();
    }
  };

  const startRealSheikhRuqyahOption = (option: RealSheikhOption, customStatusMessage?: string) => {
    const sheikhItemId = `sheikh-ruqyah:${option.id}`;
    if (audioCurrentItemId === sheikhItemId && audioQueueLength > 0 && !activeAudioSessionId) {
      toggleAudioPlayback();
      return;
    }

    audioBuildRequestIdRef.current += 1;
    audioRequestIdRef.current += 1;
    sessionPassageStartIndicesRef.current = [];
    setActiveAudioSessionId(null);
    const previousAudio = audioRef.current;
    if (previousAudio) {
      previousAudio.pause();
      previousAudio.removeAttribute('src');
      previousAudio.load();
    }

    const queue: ManagedQueueEntry[] = [
      {
        entryKind: 'sheikh_full',
        globalAyahNumber: 0,
        itemId: sheikhItemId,
        title: option.trackLabelAr,
        sheikhMp3Url: option.mp3Url,
        sheikhNameAr: option.nameAr,
      },
    ];
    audioQueueRef.current = queue;
    audioQueueIndexRef.current = 0;
    setAudioQueueLength(queue.length);
    setAudioQueuePosition(1);
    setAudioQueueLabel(option.nameAr);
    setAudioError('');
    setAudioStatusMessage(customStatusMessage || '');
    void playAudioQueuePosition(0);
  };

  const startRuqyahAudio = async (item?: RuqyahItem) => {
    const buildRequestId = ++audioBuildRequestIdRef.current;
    audioRequestIdRef.current += 1;
    audioQueueRef.current = [];
    audioQueueIndexRef.current = 0;
    sessionPassageStartIndicesRef.current = [];
    setActiveAudioSessionId(null);
    const previousAudio = audioRef.current;
    if (previousAudio) {
      previousAudio.pause();
      previousAudio.removeAttribute('src');
      previousAudio.load();
    }
    setAudioQueueLength(0);
    setAudioQueuePosition(0);
    setAudioCurrentItemId(null);
    setAudioCurrentItemTitle('');
    setAudioCurrentAyahText('');
    setAudioIsPlaying(false);
    setAudioIsLoading(true);
    setAudioError('');
    try {
      if (item && item.type === 'dua') {
        if (!hasRealSheikhPerItemAudioForRuqyahDua(item.id)) {
          const sheikh = getRealRuqyahSheikhVoice(selectedRuqyahSheikhId);
          const opt = ruqyahSheikhOptions.find(o => o.id === sheikh.id) ?? ruqyahSheikhOptions[0];
          setAudioIsLoading(false);
          startRealSheikhRuqyahOption(
            opt,
            `لا يتوفر مقطع منفرد لهذا الدعاء؛ تم تشغيل تسجيل الرقية الكاملة بصوت ${sheikh.nameAr}.`
          );
          return;
        }
        const duaQueue: ManagedQueueEntry[] = [
          {
            entryKind: 'dua',
            globalAyahNumber: 0,
            itemId: item.id,
            title: item.title,
            duaText: item.text
          }
        ];
        if (buildRequestId !== audioBuildRequestIdRef.current) return;
        audioQueueRef.current = duaQueue;
        setAudioQueueLength(duaQueue.length);
        setAudioQueuePosition(0);
        setAudioQueueLabel(`${item.title} — ${HISN_MUSLIM_SHEIKH_NAME_AR}`);
        setAudioError('');
        setAudioStatusMessage('');
        setAudioIsLoading(false);
        void playAudioQueuePosition(0);
        return;
      }

      const targetItems = item ? [item] : currentItems.filter(candidate => candidate.type === 'quran');
      const quranQueue: ManagedQueueEntry[] = (await getRuqyahAudioQueueForItems(targetItems)).map(entry => ({
        ...entry,
        entryKind: 'quran' as const
      }));
      if (buildRequestId !== audioBuildRequestIdRef.current) return;

      const duaEntries: ManagedQueueEntry[] = item
        ? []
        : currentItems
            .filter(candidate => candidate.type === 'dua' && hasRealSheikhPerItemAudioForRuqyahDua(candidate.id))
            .map(dua => ({
              entryKind: 'dua' as const,
              globalAyahNumber: 0,
              itemId: dua.id,
              title: dua.title,
              duaText: dua.text
            }));

      const queue: ManagedQueueEntry[] = [...quranQueue, ...duaEntries];

      if (queue.length === 0) throw new Error('لا توجد آيات قرآنية أو أدعية مسجلة بصوت شيخ في هذا القسم.');
      if (buildRequestId !== audioBuildRequestIdRef.current) return;
      audioQueueRef.current = queue;
      setAudioQueueLength(queue.length);
      setAudioQueuePosition(0);
      setAudioQueueLabel(item ? item.title : 'آيات وأدعية قسم ' + activeCategoryMeta.label);
      setAudioError('');
      setAudioStatusMessage('');
      setAudioIsLoading(false);
      void playAudioQueuePosition(0);
    } catch (error) {
      if (buildRequestId !== audioBuildRequestIdRef.current) return;
      setAudioIsLoading(false);
      setAudioError(error instanceof Error ? error.message : 'تعذر تجهيز تلاوة آيات الرقية من المصحف المحلي المعتمد.');
    }
  };

  const startTimedAudioSession = async (session: RuqyahAudioSession, startPassageIndex = 0) => {
    const buildRequestId = ++audioBuildRequestIdRef.current;
    audioRequestIdRef.current += 1;
    audioQueueRef.current = [];
    audioQueueIndexRef.current = 0;
    const previousAudio = audioRef.current;
    if (previousAudio) {
      previousAudio.pause();
      previousAudio.removeAttribute('src');
      previousAudio.load();
    }
    setActiveAudioSessionId(session.id);
    setAudioQueueLength(0);
    setAudioQueuePosition(0);
    setAudioCurrentItemId(null);
    setAudioCurrentItemTitle('');
    setAudioCurrentAyahText('');
    setAudioIsPlaying(false);
    setAudioIsLoading(true);
    setAudioError('');
    setAudioStatusMessage('');
    try {
      const built = await buildAudioRuqyahSessionQueue(session, RUQYAH_ITEMS);
      if (buildRequestId !== audioBuildRequestIdRef.current) return;
      if (built.queue.length === 0) throw new Error('تعذر تجهيز مقاطع هذه الجلسة الصوتية.');

      audioQueueRef.current = built.queue as RuqyahSessionAudioEntry[];
      sessionPassageStartIndicesRef.current = built.passageStartIndices;
      const safePassage = Math.max(0, Math.min(startPassageIndex, built.passageStartIndices.length - 1));
      const startIndex = built.passageStartIndices[safePassage] ?? 0;

      setAudioQueueLength(built.queue.length);
      setAudioQueuePosition(startIndex);
      setAudioQueueLabel(session.title);
      setAudioIsLoading(false);
      void playAudioQueuePosition(startIndex);
    } catch (error) {
      if (buildRequestId !== audioBuildRequestIdRef.current) return;
      setAudioIsLoading(false);
      setAudioError(error instanceof Error ? error.message : 'تعذر تجهيز الجلسة الصوتية للرقية الشرعية.');
    }
  };

  const stopRuqyahAudio = () => {
    audioBuildRequestIdRef.current += 1;
    audioRequestIdRef.current += 1;
    audioQueueRef.current = [];
    audioQueueIndexRef.current = 0;
    sessionPassageStartIndicesRef.current = [];
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    activeBlobRevokeRef.current?.();
    activeBlobRevokeRef.current = null;
    setAudioIsOfflinePlayback(false);
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'none';
      } catch {
        // ignore
      }
    }
    setActiveAudioSessionId(null);
    setAudioIsPlaying(false);
    setAudioIsLoading(false);
    setAudioQueueLength(0);
    setAudioQueuePosition(0);
    setAudioCurrentItemId(null);
    setAudioCurrentItemTitle('');
    setAudioCurrentAyahText('');
    setAudioCurrentSurahName('');
    setAudioCurrentPassageIndex(0);
    setAudioCurrentTime(0);
    setAudioDuration(0);
    setAudioQueueLabel('');
    setAudioError('');
    setAudioStatusMessage('');
    globalAudioCoordinator.releaseFocus('ruqyah');
  };
  stopRuqyahAudioRef.current = stopRuqyahAudio;

  const toggleAudioPlayback = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audioIsPlaying) {
      audio.pause();
      setAudioIsPlaying(false);
      globalAudioCoordinator.releaseFocus('ruqyah');
      return;
    }
    if (audio.src && audioQueueLength > 0) {
      globalAudioCoordinator.claimFocus('ruqyah');
      audio.playbackRate = getSavedPlaybackRate();
      setAudioIsLoading(true);
      const requestId = audioRequestIdRef.current;
      void audio.play().then(() => {
        if (requestId !== audioRequestIdRef.current) return;
        setAudioIsPlaying(true);
        setAudioIsLoading(false);
      }).catch(() => {
        if (requestId !== audioRequestIdRef.current) return;
        setAudioIsPlaying(false);
        setAudioIsLoading(false);
        setAudioError('تعذر استكمال التلاوة. تحقق من الاتصال بالإنترنت.');
      });
    }
  };

  const handleJumpSessionPassage = (delta: -1 | 1) => {
    const starts = sessionPassageStartIndicesRef.current;
    if (starts.length === 0) return;
    const targetPassage = Math.max(0, Math.min(starts.length - 1, audioCurrentPassageIndex + delta));
    const targetQueueIdx = starts[targetPassage];
    if (typeof targetQueueIdx === 'number') {
      void playAudioQueuePosition(targetQueueIdx);
    }
  };

  const handleAudioReciterChange = (reciterId: string) => {
    const activeSessionObj = activeAudioSessionId
      ? AUDIO_RUQYAH_SESSIONS.find(s => s.id === activeAudioSessionId)
      : null;
    const resumePassage = audioCurrentPassageIndex;
    const wasPlayingSession = Boolean(activeSessionObj && audioIsPlaying);

    stopRuqyahAudio();
    selectedReciterIdRef.current = reciterId;
    setSelectedReciterId(reciterId);
    savePreferredReciter(reciterId);

    if (wasPlayingSession && activeSessionObj) {
      void startTimedAudioSession(activeSessionObj, resumePassage);
    }
  };

  const handlePlaybackRateChange = (nextRate: number) => {
    setPlaybackRate(nextRate);
    savePlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const handleSelectSleepTimer = (minutes: number | null) => {
    setSleepTimerMinutes(minutes);
    setSleepTimerRemainingSec(minutes === null ? null : minutes * 60);
    if (minutes !== null) {
      onToast?.(`تم ضبط مؤقّت النوم لإيقاف الرقية المسموعة بعد ${minutes} دقيقة.`, 'info');
    }
  };

  const toggleItemAudio = (item: RuqyahItem) => {
    if (audioCurrentItemId === item.id && audioIsPlaying && !activeAudioSessionId) {
      audioRef.current?.pause();
      setAudioIsPlaying(false);
      return;
    }
    startRuqyahAudio(item);
  };

  const handleSeekDelta = (deltaSeconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const clamped = Math.max(0, Math.min(audio.duration, (audio.currentTime || 0) + deltaSeconds));
    audio.currentTime = clamped;
    setAudioCurrentTime(clamped);
  };

  const handleDownloadSessionOffline = async (session: RuqyahAudioSession) => {
    const itemsById = new Map(RUQYAH_ITEMS.map(i => [i.id, i]));
    const sessionItems = session.tracks
      .map(t => itemsById.get(t.itemId))
      .filter((x): x is RuqyahItem => Boolean(x && x.type === 'quran'));
    const ranges = buildRangesFromRuqyahItems(sessionItems);
    if (ranges.length === 0) return;

    setSessionDownloads(prev => ({
      ...prev,
      [session.id]: { isDownloading: true, completedItems: 0, totalItems: ranges.length }
    }));

    try {
      const job = await offlineQuranAudioLibrary.enqueueDownloadJob({
        scopeKind: 'ruqyah',
        labelAr: session.title,
        reciterId: selectedReciterIdRef.current,
        ranges
      });
      setSessionDownloads(prev => ({
        ...prev,
        [session.id]: {
          isDownloading: job.status !== 'completed',
          completedItems: job.completedItems,
          totalItems: job.totalItems
        }
      }));
      if (job.status !== 'completed') {
        const unsub = offlineQuranAudioLibrary.subscribe(() => {
          void offlineQuranAudioLibrary.listJobs().then(jobs => {
            const latest = jobs.find(j => j.jobId === job.jobId);
            if (!latest) return;
            setSessionDownloads(prev => ({
              ...prev,
              [session.id]: {
                isDownloading: latest.status === 'downloading' || latest.status === 'queued',
                completedItems: latest.completedItems,
                totalItems: latest.totalItems,
                error: latest.lastError
              }
            }));
          });
        });
        try {
          const finished = await offlineQuranAudioLibrary.startOrResumeJob(job.jobId);
          const refreshed = await offlineQuranAudioLibrary.getAvailableGlobalAyahsForReciter(selectedReciterIdRef.current);
          availableOfflineAyahsRef.current = refreshed;
          setAvailableOfflineAyahs(refreshed);
          if (finished?.status === 'completed') {
            onToast?.(`اكتمل حفظ «${session.title}» للاستماع بدون إنترنت.`, 'success');
          } else if (finished?.lastError) {
            onToast?.(finished.lastError, 'warn');
          }
        } finally {
          unsub();
          setSessionDownloads(prev => ({ ...prev, [session.id]: undefined }));
        }
      } else {
        const refreshed = await offlineQuranAudioLibrary.getAvailableGlobalAyahsForReciter(selectedReciterIdRef.current);
        availableOfflineAyahsRef.current = refreshed;
        setAvailableOfflineAyahs(refreshed);
        setSessionDownloads(prev => ({ ...prev, [session.id]: undefined }));
        onToast?.(`«${session.title}» محفوظة بالفعل للاستماع بدون إنترنت.`, 'info');
      }
    } catch (err) {
      setSessionDownloads(prev => ({ ...prev, [session.id]: undefined }));
      onToast?.(err instanceof Error ? err.message : 'تعذر بدء تنزيل الجلسة الصوتية.', 'error');
    }
  };

  const handleDownloadCategoryOffline = async () => {
    const targets = collectRuqyahOfflineAudioTargets(currentItems);
    const totalCount = targets.sunnahUrls.length + targets.uniqueGlobalAyahs.length;
    if (totalCount === 0) return;

    setCategoryDownloadState({ isDownloading: true, completedItems: 0, totalItems: totalCount });
    try {
      const result = await prepareAdhkarRuqyahScopeOffline({
        labelAr: `آيات وأدعية ${activeCategoryMeta.label}`,
        targets,
        reciterId: selectedReciterIdRef.current,
        onProgress: p => {
          setCategoryDownloadState({
            isDownloading: p.stage !== 'done',
            completedItems: p.completed,
            totalItems: p.total
          });
        }
      });

      const refreshed = await offlineQuranAudioLibrary.getAvailableGlobalAyahsForReciter(selectedReciterIdRef.current);
      availableOfflineAyahsRef.current = refreshed;
      setAvailableOfflineAyahs(refreshed);
      setCategoryFullOfflineReadiness(result.readiness);
      setCategoryDownloadState(null);

      if (result.readiness.isReady) {
        onToast?.(`اكتمل حفظ آيات وأدعية «${activeCategoryMeta.label}» للاستماع بدون إنترنت.`, 'success');
      } else if (result.quranError) {
        onToast?.(result.quranError, 'warn');
      }
    } catch (err) {
      setCategoryDownloadState(null);
      onToast?.(err instanceof Error ? err.message : 'تعذر تنزيل صوتيات القسم.', 'error');
    }
  };

  useEffect(() => {
    selectedReciterIdRef.current = selectedReciterId;
    let active = true;
    const syncCachedSet = () => {
      void offlineQuranAudioLibrary.getAvailableGlobalAyahsForReciter(selectedReciterId).then(set => {
        if (!active) return;
        availableOfflineAyahsRef.current = set;
        setAvailableOfflineAyahs(set);
      });
    };
    syncCachedSet();
    const unsub = offlineQuranAudioLibrary.subscribe(syncCachedSet);
    const onReconnect = () => {
      void offlineQuranAudioLibrary.resumeInterruptedJobsOnReconnect();
    };
    window.addEventListener('online', onReconnect);
    return () => {
      active = false;
      unsub();
      window.removeEventListener('online', onReconnect);
    };
  }, [selectedReciterId]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => toggleAudioPlayback());
      navigator.mediaSession.setActionHandler('pause', () => toggleAudioPlayback());
      navigator.mediaSession.setActionHandler('stop', () => stopRuqyahAudioRef.current());
      navigator.mediaSession.setActionHandler('seekbackward', () => handleSeekDelta(-10));
      navigator.mediaSession.setActionHandler('seekforward', () => handleSeekDelta(10));
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        if (activeAudioSessionIdRef.current) handleJumpSessionPassage(-1);
        else if (audioQueueIndexRef.current > 0) void playAudioQueuePosition(audioQueueIndexRef.current - 1);
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        if (activeAudioSessionIdRef.current) handleJumpSessionPassage(1);
        else if (audioQueueIndexRef.current + 1 < audioQueueRef.current.length) void playAudioQueuePosition(audioQueueIndexRef.current + 1);
      });
    } catch {
      // ignore unsupported MediaSession actions
    }
    return () => {
      try {
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('stop', null);
        navigator.mediaSession.setActionHandler('seekbackward', null);
        navigator.mediaSession.setActionHandler('seekforward', null);
        navigator.mediaSession.setActionHandler('previoustrack', null);
        navigator.mediaSession.setActionHandler('nexttrack', null);
      } catch {
        // ignore
      }
    };
  });

  useEffect(() => {
    const unregisterAudio = globalAudioCoordinator.register('ruqyah', () => stopRuqyahAudioRef.current());
    const unsubscribePrefs = subscribeAudioPreferences(prefs => {
      if (audioRef.current) audioRef.current.playbackRate = prefs.playbackRate;
      setPlaybackRate(prefs.playbackRate);
      setSelectedReciterId(prev => {
        if (prev !== prefs.ruqyahReciterId) {
          stopRuqyahAudioRef.current();
          return prefs.ruqyahReciterId;
        }
        return prev;
      });
    });
    return () => {
      unregisterAudio();
      unsubscribePrefs();
      globalAudioCoordinator.releaseFocus('ruqyah');
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchQuranReciters(controller.signal).then(setReciters).catch(() => {
      // The reviewed, bundled allowlist remains available when the catalogue proxy is offline.
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const audio = new Audio();
    // The audio element has no source until the user presses Play; once requested, buffer the ayah aggressively to reduce stalls.
    audio.preload = 'auto';
    audio.volume = audioVolume;
    audioRef.current = audio;

    const handleTimeUpdate = () => setAudioCurrentTime(Number.isFinite(audio.currentTime) ? audio.currentTime : 0);
    const handleLoadedMetadata = () => setAudioDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const handlePlay = () => { setAudioIsPlaying(true); setAudioIsLoading(false); };
    const handlePause = () => setAudioIsPlaying(false);
    const handleWaiting = () => setAudioIsLoading(true);
    const handleCanPlay = () => setAudioIsLoading(false);
    const handleEnded = () => {
      if (audioQueueRef.current.length === 0) return;
      const nextIndex = audioQueueIndexRef.current + 1;
      if (nextIndex < audioQueueRef.current.length) {
        void playAudioQueuePosition(nextIndex);
      } else if (activeAudioSessionIdRef.current && sessionLoopRef.current) {
        void playAudioQueuePosition(0);
      } else {
        setAudioIsPlaying(false);
        setAudioIsLoading(false);
        setAudioCurrentItemId(null);
        setAudioCurrentTime(0);
        setAudioQueueLength(0);
        setAudioStatusMessage('اكتملت التلاوة الصوتية للآيات المحددة.');
        globalAudioCoordinator.releaseFocus('ruqyah');
      }
    };
    const handleError = () => {
      if (audioQueueRef.current.length === 0) return;
      setAudioIsPlaying(false);
      setAudioIsLoading(false);
      setAudioError('تعذر تحميل ملف التلاوة. لم يتم استبداله بتسجيل من مصدر آخر.');
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('canplay', handleCanPlay);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('canplay', handleCanPlay);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audioBuildRequestIdRef.current += 1;
      audioRequestIdRef.current += 1;
      audioQueueRef.current = [];
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
      audioQueueRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = audioVolume;
  }, [audioVolume]);

  useEffect(() => {
    setAudioQueueLength(0);
    setAudioQueuePosition(0);
    setAudioCurrentItemId(null);
    setAudioCurrentItemTitle('');
    setAudioQueueLabel('');
    setAudioIsPlaying(false);
    setAudioIsLoading(false);
    setActiveAudioSessionId(null);

    return () => {
      audioBuildRequestIdRef.current += 1;
      audioRequestIdRef.current += 1;
      audioQueueRef.current = [];
      audioQueueIndexRef.current = 0;
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
    };
  }, [activeCategory]);

  // Hydrate progress whenever WIRD switches guest/account storage namespaces.
  useEffect(() => {
    let active = true;
    setProgressHydrated(false);
    setProgressCorrupt(false);
    setProgressDirty(false);
    setProgressSnapshot(null);
    setProgressDeviceId(null);
    const saved = loadRuqyahProgress();
    if (saved.status === 'corrupt') {
      setCounts({});
      setProgressCorrupt(true);
      if (onToast) onToast('تعذر قراءة تقدم الرقية المحفوظ؛ احتفظنا بالبيانات الأصلية ولم نستبدلها.', 'warn');
    } else {
      const snapshot = saved.status === 'loaded'
        ? migrateRuqyahProgressSnapshot(saved.snapshot)
        : createEmptyRuqyahProgressSnapshot();
      setProgressSnapshot(snapshot);
      setCounts(snapshot.counts);
      // V1 snapshots are migrated through the journal before cloud sync can replace them.
      setProgressDirty(saved.status === 'loaded' && saved.snapshot.schemaVersion === 1);
    }
    setProgressScope(currentStorageScope);
    setProgressHydrated(true);
    void getRuqyahProgressDeviceId(currentStorageScope)
      .then(deviceId => {
        if (active && StorageService.getStorageScope() === currentStorageScope) setProgressDeviceId(deviceId);
      })
      .catch(error => {
        if (active && onToast) onToast(
          error instanceof Error ? error.message : 'تعذر تحديد جهاز المزامنة لتقدم الرقية.',
          'error'
        );
      });
    return () => { active = false; };
  }, [currentStorageScope]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const progressStorageKey = currentStorageScope === 'legacy' || currentStorageScope === 'guest'
      ? STORAGE_KEYS.RUQYAH_PROGRESS
      : `wird_scope_v1:${currentStorageScope}:${STORAGE_KEYS.RUQYAH_PROGRESS}`;
    const refreshProgress = (event?: Event) => {
      if (event && 'key' in event) {
        const changedKey = (event as StorageEvent).key;
        if (changedKey !== null && changedKey !== progressStorageKey) return;
      }
      if (StorageService.getStorageScope() !== currentStorageScope) return;
      const saved = loadRuqyahProgress();
      if (saved.status === 'corrupt') {
        setCounts({});
        setProgressSnapshot(null);
        setProgressCorrupt(true);
        return;
      }
      const snapshot = saved.status === 'loaded'
        ? migrateRuqyahProgressSnapshot(saved.snapshot, Date.now())
        : createEmptyRuqyahProgressSnapshot();
      setProgressSnapshot(snapshot);
      setCounts(snapshot.counts);
      setProgressDirty(saved.status === 'loaded' && saved.snapshot.schemaVersion === 1);
    };
    window.addEventListener('wird:ruqyah-progress-updated', refreshProgress);
    window.addEventListener('storage', refreshProgress);
    return () => {
      window.removeEventListener('wird:ruqyah-progress-updated', refreshProgress);
      window.removeEventListener('storage', refreshProgress);
    };
  }, [currentStorageScope]);

  useEffect(() => {
    if (!progressHydrated || !progressDirty || progressCorrupt || !progressSnapshot ||
        !progressDeviceId || progressScope !== currentStorageScope) return;
    let active = true;
    const snapshot = progressSnapshot;
    void persistRuqyahProgressSnapshot(snapshot, { expectedStorageScope: currentStorageScope })
      .then(result => {
        if (active && !result.success && onToast) {
          onToast(result.error || 'تعذر حفظ تقدم الرقية ومزامنته.', 'error');
        }
      })
      .catch(() => {
        if (active && onToast) onToast('تعذر حفظ تقدم الرقية ومزامنته.', 'error');
      });
    return () => { active = false; };
  }, [progressSnapshot, progressDeviceId, progressHydrated, progressDirty, progressCorrupt, progressScope, currentStorageScope, onToast]);

  const handleRecoverProgress = () => {
    try {
      const emptySnapshot = createEmptyRuqyahProgressSnapshot();
      setProgressSnapshot(emptySnapshot);
      setCounts({});
      setProgressCorrupt(false);
      setProgressDirty(true);
      setProgressHydrated(true);
      if (onToast) onToast('جارٍ حفظ إعادة ضبط سجل تقدم الرقية...', 'info');
    } catch {
      if (onToast) onToast('تعذر إعادة ضبط بيانات تقدم الرقية.', 'error');
    }
  };

  const handleToggleExplanationAndSource = () => {
    setShowExplanationAndSource(prev => {
      const next = !prev;
      try {
        localStorage.setItem(RUQYAH_SHOW_NOTES_STORAGE_KEY, String(next));
      } catch {
        // ignore storage quota failure
      }
      return next;
    });
  };

  const handleStepFontSize = (delta: -2 | 2) => {
    const nextSize = Math.max(18, Math.min(34, displayPreferences.fontSize + delta));
    updateDisplayPreferences({ fontSize: nextSize });
  };

  const handleCopyItem = (item: RuqyahItem) => {
    const resolvedAyahs = quranAyahsByItem[item.id];
    const bodyText = item.type === 'quran' && resolvedAyahs && resolvedAyahs.length > 0
      ? resolvedAyahs.map(a => `${a.text} ﴿${a.numberInSurah}﴾`).join(' ')
      : item.text;
    const formatted = `${item.title}\n${bodyText}${item.source ? `\n— المصدر: ${item.source}` : ''}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(formatted);
      setCopiedItemId(item.id);
      window.setTimeout(() => {
        setCopiedItemId(prev => (prev === item.id ? null : prev));
      }, 2000);
      onToast?.('تم نسخ النص مع تخريجه الموثق.', 'info');
    }
  };

  const handleResetSingleItem = (item: RuqyahItem) => {
    if (!progressHydrated || progressCorrupt || !progressDeviceId || !progressSnapshot) return;
    const scopedKey = getRuqyahScopedCounterKey(activeCounterScope, item.id);
    if ((progressSnapshot.counts[scopedKey] || 0) <= 0) return;
    const updatedSnapshot = resetRuqyahProgressCounter(progressSnapshot, scopedKey, progressDeviceId);
    setProgressSnapshot(updatedSnapshot);
    setCounts(updatedSnapshot.counts);
    setProgressDirty(true);
  };

  // Click counter handler (strictly isolated to the currently active Ruqyah section)
  const handleItemClick = (item: RuqyahItem) => {
    const scopedKey = getRuqyahScopedCounterKey(activeCounterScope, item.id);
    const current = counts[scopedKey] || 0;
    if (!progressDeviceId || !progressSnapshot || item.type === 'guideline' ||
        current >= 1_000_000 || (item.repeatTarget !== null && current >= item.repeatTarget)) return;

    const nextSnapshot = adjustRuqyahProgressCounter(progressSnapshot, scopedKey, progressDeviceId, 1);
    const next = nextSnapshot.counts[scopedKey] || 0;
    setProgressSnapshot(nextSnapshot);
    setCounts(nextSnapshot.counts);
    setProgressDirty(true);

    // Haptic feedback if available
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(40);
      } catch (_) {}
    }

    // Auto-scroll to next card when target reached
    if (item.repeatTarget !== null && next === item.repeatTarget && autoAdvance) {
      const currentIndex = filteredItems.findIndex(i => i.id === item.id);
      if (currentIndex !== -1 && currentIndex < filteredItems.length - 1) {
        const nextId = filteredItems[currentIndex + 1].id;
        if (autoAdvanceTimerRef.current !== null) {
          window.clearTimeout(autoAdvanceTimerRef.current);
        }
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          autoAdvanceTimerRef.current = null;
          const el = document.getElementById(`ruqyah-card-${nextId}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 300);
      }
    }
  };

  const closeResetConfirmation = () => {
    setShowResetConfirmation(false);
    resetTriggerRef.current?.focus();
  };

  // Reset counters for current active section only
  const handleResetCategoryCounts = () => {
    if (!progressHydrated || progressCorrupt || !progressDeviceId || !progressSnapshot) return;
    let updatedSnapshot = progressSnapshot;
    currentItems.forEach(item => {
      const scopedKey = getRuqyahScopedCounterKey(activeCounterScope, item.id);
      if ((updatedSnapshot.counts[scopedKey] || 0) > 0) {
        updatedSnapshot = resetRuqyahProgressCounter(updatedSnapshot, scopedKey, progressDeviceId);
      }
    });
    setProgressSnapshot(updatedSnapshot);
    setCounts(updatedSnapshot.counts);
    setProgressDirty(true);
    closeResetConfirmation();
    if (onToast) onToast('تم إعادة ضبط العدادات لهذا القسم فقط.', 'info');
  };

  // Calculate section progress (isolated per section)
  const trackedItems = currentItems.filter(item => item.type !== 'guideline');
  const completedCount = trackedItems.filter(item => {
    const itemCount = counts[getRuqyahScopedCounterKey(activeCounterScope, item.id)] || 0;
    return item.repeatTarget === null ? itemCount > 0 : itemCount >= item.repeatTarget;
  }).length;
  const progressPercent = trackedItems.length > 0 ? Math.round((completedCount / trackedItems.length) * 100) : 0;

  const ruqyahListSpacing =
    displayPreferences.spacing === 'compact'
      ? 'space-y-3'
      : displayPreferences.spacing === 'relaxed'
      ? 'space-y-6'
      : 'space-y-4';
  const ruqyahCardPadding =
    displayPreferences.spacing === 'compact'
      ? 'p-4 sm:p-5'
      : displayPreferences.spacing === 'relaxed'
      ? 'p-6 sm:p-7'
      : 'p-5 sm:p-6';
  const ruqyahLineHeight =
    displayPreferences.spacing === 'compact'
      ? 2.0
      : displayPreferences.spacing === 'relaxed'
      ? 2.7
      : 2.3;

  const workspaceTabs: Array<{ id: RuqyahWorkspaceMode; label: string; countBadge?: string }> = [
    { id: 'interactive', label: 'القراءة والعداد', countBadge: String(RECITATION_CATEGORIES.length) },
    { id: 'audio_studio', label: 'الرقية المسموعة', countBadge: String(AUDIO_RUQYAH_SESSIONS.length) },
    { id: 'guidelines', label: 'آداب وإرشادات', countBadge: String(RUQYAH_GUIDELINES.length) },
    { id: 'api_library', label: 'المكتبة الموسعة' }
  ];

  const handleSwitchMode = (nextMode: RuqyahWorkspaceMode) => {
    if (nextMode !== viewMode) {
      if (nextMode === 'api_library') {
        stopRuqyahAudio();
      } else if (nextMode === 'audio_studio' && !activeAudioSessionId && audioQueueLength > 0) {
        stopRuqyahAudio();
      }
    }
    setShowResetConfirmation(false);
    setViewMode(nextMode);
  };

  return (
    <div
      className={`space-y-6 pb-20 ${READING_PAGE_WIDTH_CLASSES[displayPreferences.pageWidth]} mx-auto px-1 sm:px-2 overflow-x-hidden transition-all`}
      dir="rtl"
    >
      {progressCorrupt && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] p-4">
          <p className="text-sm text-[var(--wird-text)] leading-relaxed">
            تعذر قراءة تقدم الرقية المحفوظ. احتفظنا بالبيانات الأصلية دون استبدالها؛ يمكنك متابعة القراءة دون حفظ حتى تختار إعادة ضبط هذا السجل.
          </p>
          <button
            type="button"
            onClick={handleRecoverProgress}
            className="min-h-11 shrink-0 rounded-xl bg-[var(--wird-accent)] px-4 py-2 text-xs font-bold text-[var(--wird-accent-ink)]"
          >
            إعادة ضبط سجل الرقية
          </button>
        </div>
      )}

      {/* 1. Compact Architectural Hero Header (No Duplicate Mode CTA) */}
      <section className="relative overflow-hidden wird-hero-surface rounded-2xl p-4 sm:p-5">
        <WirdIslamicPattern opacity={0.055} variant="gold" />
        <div className="relative z-10 space-y-1.5 max-w-3xl min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[#F2EDE2]/85">
            <span className="text-[#E9C176] font-bold">الرقية من القرآن والسنة</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{RECITATION_CATEGORIES.length} أقسام مقروءة</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{RUQYAH_ITEMS.length} آية ودعاءً</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{AUDIO_RUQYAH_SESSIONS.length} جلسات صوتية</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-extrabold font-quran leading-snug text-[#F5F1E8]">
            الرقية الشرعية الكاملة من القرآن والسنة
          </h1>

          <p className="text-xs text-[#E8DFC9]/88 leading-relaxed font-sans">
            آيات من القرآن وأدعية ثابتة من السنة مع عدّاد تفاعلي ورقية صوتية مسموعة. التقسيمات تنظيمية للتيسير وليست عدداً لازماً.
          </p>
        </div>
      </section>

      {/* 2. Separated Top-Level Workspace Tabs (2x2 Grid on Mobile, 4-Column Bar on Desktop) */}
      <nav
        aria-label="طرق استخدام الرقية"
        className="wird-card rounded-2xl p-1.5 grid grid-cols-2 lg:flex items-center gap-1.5"
      >
        {workspaceTabs.map(tab => {
          const isActive = viewMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => handleSwitchMode(tab.id)}
              className={`min-h-11 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 text-center lg:flex-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] ${
                isActive
                  ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] shadow-xs'
                  : 'text-[var(--wird-text)] hover:bg-[var(--wird-surface-muted)]'
              }`}
            >
              <span className="truncate">{tab.label}</span>
              {tab.countBadge && (
                <span
                  className={`text-[11px] font-mono tabular-nums shrink-0 ${
                    isActive ? 'opacity-85' : 'text-[var(--wird-muted)]'
                  }`}
                >
                  ({tab.countBadge})
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* 3A. DEDICATED AUDIO RUQYAH STUDIO TAB */}
      {viewMode === 'audio_studio' && (
        <div className="space-y-5">
          <RealSheikhAudioDeck
            testId="ruqyah-studio-sheikh-deck"
            sectionLabelAr="الرقية الشرعية الكاملة بأصوات مشايخ حقيقيين"
            selectAriaLabel="اختيار صوت الشيخ للرقية الشرعية"
            options={ruqyahSheikhOptions}
            selectedSheikhId={selectedRuqyahSheikhId}
            onSelectSheikh={handleSelectRuqyahSheikh}
            isPlayingThis={
              audioCurrentItemId === `sheikh-ruqyah:${selectedRuqyahSheikhId}` &&
              audioIsPlaying &&
              !activeAudioSessionId
            }
            isPausedThis={
              audioCurrentItemId === `sheikh-ruqyah:${selectedRuqyahSheikhId}` &&
              !audioIsPlaying &&
              !audioIsLoading &&
              audioQueueLength > 0 &&
              !activeAudioSessionId
            }
            isLoadingThis={
              audioCurrentItemId === `sheikh-ruqyah:${selectedRuqyahSheikhId}` &&
              audioIsLoading &&
              !activeAudioSessionId
            }
            onPlayOrToggleMp3={opt => startRealSheikhRuqyahOption(opt)}
            onStopMp3={stopRuqyahAudio}
            onToast={onToast}
          />
          <AudioRuqyahStudio
          reciters={reciters}
          selectedReciterId={selectedReciterId}
          onReciterChange={handleAudioReciterChange}
          playbackRate={playbackRate}
          onPlaybackRateChange={handlePlaybackRateChange}
          audioVolume={audioVolume}
          onAudioVolumeChange={setAudioVolume}
          loopEnabled={sessionLoopEnabled}
          onToggleLoop={() => setSessionLoopEnabled(prev => !prev)}
          sleepTimerMinutes={sleepTimerMinutes}
          sleepTimerRemainingSec={sleepTimerRemainingSec}
          onSelectSleepTimer={handleSelectSleepTimer}
          playback={{
            sessionId: activeAudioSessionId,
            isPlaying: audioIsPlaying,
            isLoading: audioIsLoading,
            isOfflinePlayback: audioIsOfflinePlayback,
            currentTitle: audioCurrentItemTitle,
            currentSurahName: audioCurrentSurahName,
            currentSurahNumber: audioCurrentSurahNumber,
            currentAyahNumber: audioCurrentAyahNumber,
            currentAyahText: audioCurrentAyahText,
            currentPassageIndex: audioCurrentPassageIndex,
            queuePosition: audioQueuePosition,
            queueLength: audioQueueLength,
            currentTime: audioCurrentTime,
            duration: audioDuration,
            error: audioError,
            statusMessage: audioStatusMessage
          }}
          availableOfflineAyahs={availableOfflineAyahs}
          sessionDownloads={sessionDownloads}
          onDownloadSessionOffline={session => void handleDownloadSessionOffline(session)}
          onPlaySession={(session, startIdx = 0) => void startTimedAudioSession(session, startIdx)}
          onTogglePlayPause={toggleAudioPlayback}
          onStop={stopRuqyahAudio}
          onPrevPassage={() => handleJumpSessionPassage(-1)}
          onNextPassage={() => handleJumpSessionPassage(1)}
          onSeek={nextTime => {
            setAudioCurrentTime(nextTime);
            if (audioRef.current) audioRef.current.currentTime = nextTime;
          }}
          onSeekDelta={handleSeekDelta}
        />
        </div>
      )}

      {/* 3B. SEPARATED SHARIAH GUIDELINES & ETIQUETTES TAB */}
      {viewMode === 'guidelines' && (
        <section aria-label="آداب وإرشادات الرقية الشرعية" className="space-y-4">
          <div className="wird-card rounded-2xl p-5 space-y-1.5">
            <h2 className="text-lg font-extrabold font-quran text-[var(--wird-text)]">
              الضوابط والآداب الشرعية للرقية
            </h2>
            <p className="text-xs text-[var(--wird-muted)] leading-relaxed">
              توجيهات أصولية موثقة بالقرآن والسنة الصحيحة لضبط نية الرقية وهيئتها والجمع بين التوكل والأخذ بالأسباب الطبية المشروعة.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {RUQYAH_GUIDELINES.map((guide, index) => (
              <article
                key={guide.id}
                className="wird-card rounded-2xl p-5 border border-[var(--wird-border)] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[var(--wird-muted)] tabular-nums mt-1">
                      {String(index + 1).padStart(2, '0')}.
                    </span>
                    <h3 className="text-base font-bold font-quran text-[var(--wird-text)] leading-snug">
                      {guide.title}
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--wird-text)]">
                    {guide.text}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--wird-border)] space-y-1 text-xs text-[var(--wird-muted)]">
                  {guide.explanation && (
                    <p className="leading-relaxed">
                      <span className="font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">البيان: </span>
                      {guide.explanation}
                    </p>
                  )}
                  {guide.source && (
                    <p className="text-[11px]">
                      المصدر: {guide.source}
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 3C. INTERACTIVE READING & CIRCULAR COUNTER TAB */}
      {viewMode === 'interactive' && (
        <div
          className="space-y-6"
          onKeyDown={event => {
            if (showResetConfirmation && event.key === 'Escape') {
              event.preventDefault();
              closeResetConfirmation();
            }
          }}
        >
          {/* Responsive Zero-Clipping Category Grid (Mobile 2-col, Tablet 3-col, Desktop 5-col) */}
          <section aria-label="تصنيفات الرقية">
            <div
              role="group"
              aria-label="أقسام الرقية المقروءة"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2"
            >
              {RECITATION_CATEGORIES.map(cat => {
                const isActive = !showFavoritesOnly && activeCategory === cat.id;
                const catItems = getRuqyahItemsByCategory(cat.id);
                const catCompleted = catItems.filter(i => {
                  const catItemCount = counts[getRuqyahScopedCounterKey(cat.id, i.id)] || 0;
                  return i.repeatTarget === null ? catItemCount > 0 : catItemCount >= i.repeatTarget;
                }).length;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={isActive}
                    aria-label={cat.label}
                    onClick={() => {
                      stopRuqyahAudio();
                      setShowResetConfirmation(false);
                      setSearchQuery('');
                      setSourceFilter('all');
                      setShowFavoritesOnly(false);
                      setActiveCategory(cat.id);
                    }}
                    className={`min-h-12 px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] min-w-0 ${
                      isActive
                        ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-border-gold)] shadow-xs'
                        : 'bg-[var(--wird-surface)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-border-gold)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className={`shrink-0 ${isActive ? 'text-[#E9C176]' : 'text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'}`}>
                        {renderCategoryIcon(cat.id, 'w-4 h-4')}
                      </span>
                      <span className="truncate">{cat.label}</span>
                    </span>
                    <span className={`text-[11px] font-mono tabular-nums shrink-0 ${isActive ? 'opacity-85' : 'text-[var(--wird-muted)]'}`}>
                      {catCompleted}/{catItems.length}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                aria-pressed={showFavoritesOnly}
                aria-label="الرقية المفضلة"
                onClick={() => {
                  stopRuqyahAudio();
                  setShowResetConfirmation(false);
                  setSearchQuery('');
                  setSourceFilter('all');
                  setShowFavoritesOnly(true);
                }}
                className={`col-span-2 sm:col-span-1 min-h-12 px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] min-w-0 ${
                  showFavoritesOnly
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-border-gold)] shadow-xs'
                    : 'bg-[var(--wird-surface)] text-[var(--wird-text)] border-[var(--wird-border-gold)] hover:border-[var(--wird-accent)]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Heart
                    className={`w-4 h-4 shrink-0 ${
                      showFavoritesOnly
                        ? 'text-[#E9C176] fill-[#E9C176]'
                        : favoriteItems.length > 0
                          ? 'text-rose-600 dark:text-rose-400 fill-current'
                          : 'text-[var(--wird-accent)]'
                    }`}
                  />
                  <span className="truncate">المفضلة</span>
                </span>
                <span className={`text-[11px] font-mono tabular-nums shrink-0 ${showFavoritesOnly ? 'opacity-85' : 'text-[var(--wird-muted)]'}`}>
                  ({favoriteItems.length})
                </span>
              </button>
            </div>
          </section>

          {/* Real Human Sheikh Full Ruqyah Audio Selector & Official Alafasy Recording */}
          {activeCategory !== 'guidelines' && (
            <RealSheikhAudioDeck
              testId="ruqyah-sheikh-deck"
              sectionLabelAr="الرقية الشرعية الكاملة بصوت مشايخ حقيقيين"
              selectAriaLabel="اختيار صوت الشيخ للرقية الشرعية"
              options={ruqyahSheikhOptions}
              selectedSheikhId={selectedRuqyahSheikhId}
              onSelectSheikh={handleSelectRuqyahSheikh}
              isPlayingThis={
                audioCurrentItemId === `sheikh-ruqyah:${selectedRuqyahSheikhId}` &&
                audioIsPlaying &&
                !activeAudioSessionId
              }
              isPausedThis={
                audioCurrentItemId === `sheikh-ruqyah:${selectedRuqyahSheikhId}` &&
                !audioIsPlaying &&
                !audioIsLoading &&
                audioQueueLength > 0 &&
                !activeAudioSessionId
              }
              isLoadingThis={
                audioCurrentItemId === `sheikh-ruqyah:${selectedRuqyahSheikhId}` &&
                audioIsLoading &&
                !activeAudioSessionId
              }
              onPlayOrToggleMp3={opt => startRealSheikhRuqyahOption(opt)}
              onStopMp3={stopRuqyahAudio}
              onToast={onToast}
            />
          )}

          {/* Unified Compact Ruqyah Audio, Filter & Display Settings Toolbar */}
          {activeCategory !== 'guidelines' && (
            <section
              data-testid="ruqyah-top-toolbar"
              aria-label="مشغل تلاوة آيات الرقية"
              className="wird-card rounded-2xl border border-[var(--wird-border)] px-3.5 py-2.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                {/* Start: Category Title + Compact Progress + Source Filter */}
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold font-quran text-[var(--wird-text)] whitespace-nowrap">
                    {activeCategoryMeta.label}
                  </h2>
                  <span className="text-[11px] font-mono tabular-nums font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] whitespace-nowrap">
                    {completedCount}/{trackedItems.length} ({progressPercent}%)
                  </span>

                  {categoryQuranCount > 0 && categoryDuaCount > 0 && (
                    <select
                      aria-label="تصفية الرقية حسب المصدر الشرعي"
                      value={sourceFilter}
                      onChange={e => setSourceFilter(e.target.value as RuqyahSourceFilter)}
                      className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-2.5 text-xs font-bold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                    >
                      <option value="all">القرآن والسنة ({currentItems.length})</option>
                      <option value="quran">القرآن الكريم ({categoryQuranCount})</option>
                      <option value="dua">السنة النبوية ({categoryDuaCount})</option>
                    </select>
                  )}
                </div>

                {/* End: Reciter Select + Play/Stop + Collapsible Display & Reading Settings */}
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <select
                    aria-label="اختيار قارئ الرقية"
                    value={selectedReciterId}
                    onChange={event => handleAudioReciterChange(event.target.value)}
                    className="min-h-11 w-full sm:w-auto sm:max-w-[190px] rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-2.5 py-1.5 text-xs font-semibold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                  >
                    {reciters.map(reciter => (
                      <option key={reciter.id} value={reciter.id}>
                        {reciter.arabicName}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => startRuqyahAudio()}
                    disabled={audioIsLoading || !currentItems.some(item => item.type === 'quran' || item.type === 'dua')}
                    className="inline-flex min-h-11 flex-1 sm:flex-initial justify-center items-center gap-1.5 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] px-3.5 py-2 text-xs font-bold text-[var(--wird-primary-ink)] disabled:opacity-50 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>تشغيل آيات القسم</span>
                  </button>

                  {audioQueueLength > 0 && !activeAudioSessionId && (
                    <>
                      <button
                        type="button"
                        onClick={toggleAudioPlayback}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 py-2 text-xs font-bold text-[var(--wird-text)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                      >
                        {audioIsPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{audioIsPlaying ? 'إيقاف مؤقت' : 'استكمال'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopRuqyahAudio}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 py-2 text-xs font-bold text-[var(--wird-text)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>إيقاف</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    aria-expanded={showRuqyahSettingsMenu}
                    onClick={() => setShowRuqyahSettingsMenu(prev => !prev)}
                    className={`inline-flex min-h-11 flex-1 sm:flex-initial justify-center items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] ${
                      showRuqyahSettingsMenu
                        ? 'border-[var(--wird-accent)] bg-[var(--wird-accent-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                        : 'border-[var(--wird-border-strong)] bg-[var(--wird-surface)] text-[var(--wird-text)] hover:border-[var(--wird-accent)]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
                    <span>إعدادات العرض</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showRuqyahSettingsMenu ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Slim Section Completion Hairline */}
              <div
                role="progressbar"
                aria-label="نسبة إنجاز رقية القسم الحالي"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
                className="w-full bg-[var(--wird-surface-muted)] h-1.5 rounded-full overflow-hidden"
              >
                <div
                  className={`h-full transition-all duration-500 rounded-full ${
                    progressPercent === 100
                      ? 'bg-emerald-600 dark:bg-emerald-400'
                      : 'bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)]'
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Active Audio Playback Progress Strip (Shown only while playing/loaded) */}
              {audioQueueLength > 0 && !activeAudioSessionId && (
                <div className="space-y-2 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <p role="status" aria-live="polite" className="font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                      {audioIsLoading
                        ? 'جارٍ تحميل التلاوة...'
                        : audioIsPlaying
                        ? 'يتم التشغيل: ' + audioCurrentItemTitle
                        : 'متوقف مؤقتًا: ' + audioCurrentItemTitle}
                    </p>
                    <span className="font-mono tabular-nums text-[var(--wird-muted)]">
                      {audioQueuePosition} / {audioQueueRef.current.length} — {audioQueueLabel}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="تقدم قائمة التلاوة"
                    aria-valuemin={0}
                    aria-valuemax={audioQueueRef.current.length}
                    aria-valuenow={audioQueuePosition}
                    aria-valuetext={`الآية ${audioQueuePosition} من ${audioQueueRef.current.length}`}
                    className="h-2 overflow-hidden rounded-full bg-[var(--wird-border)]"
                  >
                    <div
                      className="h-full rounded-full bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)] transition-[width]"
                      style={{
                        width: `${audioQueueLength ? (audioQueuePosition / audioQueueRef.current.length) * 100 : 0}%`
                      }}
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <input
                      type="range"
                      min="0"
                      max={audioDuration || 0}
                      step="0.1"
                      value={Math.min(audioCurrentTime, audioDuration || 0)}
                      disabled={!audioDuration}
                      aria-label="موضع التلاوة الصوتية"
                      onChange={event => {
                        const nextTime = Number(event.target.value);
                        setAudioCurrentTime(nextTime);
                        if (audioRef.current) audioRef.current.currentTime = nextTime;
                      }}
                      className="min-h-11 w-full accent-[var(--wird-primary)] dark:accent-[var(--wird-accent)] disabled:opacity-50"
                    />
                    <span className="shrink-0 font-mono tabular-nums text-[11px] text-[var(--wird-muted)]">
                      {formatAudioTime(audioCurrentTime)} / {formatAudioTime(audioDuration)}
                    </span>
                    <label className="flex shrink-0 items-center gap-2 text-[11px] text-[var(--wird-muted)]">
                      <Volume2 className="w-4 h-4" />
                      <span>الصوت</span>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={audioVolume}
                        aria-label="مستوى صوت التلاوة"
                        onChange={event => setAudioVolume(Number(event.target.value))}
                        className="min-h-11 w-20 accent-[var(--wird-primary)] dark:accent-[var(--wird-accent)]"
                      />
                    </label>
                  </div>
                </div>
              )}

              {audioError && !activeAudioSessionId && (
                <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
                  {audioError}
                </p>
              )}
              {audioStatusMessage && !activeAudioSessionId && (
                <p role="status" className="text-xs text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                  {audioStatusMessage}
                </p>
              )}

              {/* Collapsible Unified Settings & Tools Panel (Eliminates Duplicate Font Stepper & Stacked Cards) */}
              {showRuqyahSettingsMenu && (
                <DisplaySettingsPanelContent
                  viewLabel="الرقية الشرعية"
                  preferences={displayPreferences}
                  onUpdate={updateDisplayPreferences}
                  onReset={resetDisplayPreferences}
                  fontLabel="حجم خط الآيات والأدعية"
                  embedded
                  extraContent={
                    <div className="space-y-3 text-xs">
                      {currentItems.length > 6 && (
                        <div className="relative">
                          <Search className="w-4 h-4 text-[var(--wird-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="search"
                            aria-label={`البحث داخل ${activeCategoryMeta.label}`}
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder={`ابحث داخل ${activeCategoryMeta.label} (مثل: الكرسي، الشفاء، الفلق)...`}
                            className="w-full min-h-10 pr-9 pl-8 py-1.5 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-xs text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              aria-label="مسح البحث"
                              onClick={() => setSearchQuery('')}
                              className="absolute left-2 top-1/2 -translate-y-1/2 min-h-8 min-w-8 flex items-center justify-center text-[var(--wird-muted)] hover:text-[var(--wird-text)]"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            aria-pressed={showExplanationAndSource}
                            onClick={handleToggleExplanationAndSource}
                            className={`min-h-11 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                              showExplanationAndSource
                                ? 'bg-[var(--wird-accent-soft)] border-[var(--wird-border-gold)] text-[var(--wird-text)]'
                                : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-muted)]'
                            }`}
                          >
                            {showExplanationAndSource ? (
                              <Eye className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span>{showExplanationAndSource ? 'إخفاء البيان والتخريج' : 'إظهار البيان والتخريج'}</span>
                          </button>

                          <label className="inline-flex min-h-11 items-center gap-2 px-2.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-xs font-medium text-[var(--wird-text)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={autoAdvance}
                              onChange={e => setAutoAdvance(e.target.checked)}
                              className="w-4 h-4 rounded text-[var(--wird-primary)] dark:text-[var(--wird-accent)]"
                            />
                            <span>الانتقال التلقائي</span>
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {categoryOfflineSummary.total > 0 && !categoryOfflineSummary.isReady && (
                            <button
                              type="button"
                              onClick={() => void handleDownloadCategoryOffline()}
                              disabled={Boolean(categoryDownloadState?.isDownloading)}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-border-strong)] px-3 py-1.5 text-xs font-bold text-[var(--wird-text)] disabled:opacity-50 transition-colors whitespace-nowrap"
                            >
                              {categoryDownloadState?.isDownloading ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>تنزيل ({categoryDownloadState.completedItems}/{categoryDownloadState.totalItems})</span>
                                </>
                              ) : (
                                <>
                                  <Download className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
                                  <span>حفظ التلاوة دون إنترنت</span>
                                </>
                              )}
                            </button>
                          )}
                          {categoryOfflineSummary.isReady && (
                            <span className="inline-flex min-h-10 items-center gap-1.5 px-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>محفوظة دون إنترنت</span>
                            </span>
                          )}

                          <button
                            type="button"
                            ref={resetTriggerRef}
                            onClick={() => setShowResetConfirmation(true)}
                            disabled={!progressHydrated || progressCorrupt || !progressDeviceId}
                            aria-expanded={showResetConfirmation}
                            aria-controls="ruqyah-reset-confirmation"
                            className="inline-flex min-h-11 items-center gap-1.5 px-3 py-1.5 bg-[var(--wird-surface-muted)] hover:border-[var(--wird-border-gold)] disabled:opacity-50 text-[var(--wird-text)] rounded-xl text-xs font-semibold transition-colors border border-[var(--wird-border)] whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>إعادة الضبط</span>
                          </button>
                        </div>
                      </div>

                      <p className="text-[11px] text-[var(--wird-muted)] leading-relaxed">
                        نصوص الآيات من مصحف وِرد المعتمد وتُتلى بأصوات القراء المرخّصين (Al Quran Cloud)، بينما تُقرأ أدعية الرقية النبوية والتسجيلات الكاملة بأصوات مشايخ حقيقيين مع إمكانية الحفظ دون إنترنت دون تعديل عدّادات القراءة.
                      </p>
                    </div>
                  }
                />
              )}
            </section>
          )}

          <div className="space-y-5" style={{ zoom: displayPreferences.uiScale / 100 }}>

            {showResetConfirmation && (
              <div
                id="ruqyah-reset-confirmation"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] p-4"
                role="group"
                aria-labelledby="ruqyah-reset-confirmation-title"
                aria-describedby="ruqyah-reset-confirmation-description"
                aria-live="polite"
              >
                <div className="min-w-0">
                  <p id="ruqyah-reset-confirmation-title" className="text-sm font-bold text-[var(--wird-text)]">
                    تأكيد إعادة ضبط القسم
                  </p>
                  <p id="ruqyah-reset-confirmation-description" className="mt-1 text-xs leading-relaxed text-[var(--wird-muted)]">
                    سيتم تصفير عدادات هذا القسم فقط. لن تتغير نصوص القرآن أو الأدعية أو بيانات الأقسام الأخرى.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={closeResetConfirmation}
                    className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] px-4 py-2 text-xs font-bold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleResetCategoryCounts}
                    disabled={!progressHydrated || progressCorrupt || !progressDeviceId}
                    className="min-h-11 rounded-xl bg-[var(--wird-accent)] hover:bg-[var(--wird-accent-hover)] px-4 py-2 text-xs font-bold text-[var(--wird-accent-ink)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                  >
                    تأكيد إعادة الضبط
                  </button>
                </div>
              </div>
            )}

            {showFavoritesOnly && favoriteItems.length === 0 && (
              <div className="wird-card rounded-3xl p-8 text-center space-y-3 border-dashed border-[var(--wird-border-gold)]">
                <Heart className="w-9 h-9 mx-auto text-[var(--wird-accent)]" />
                <h3 className="text-base font-bold text-[var(--wird-text)]">
                  قائمة مفضلة الرقية الشرعية فارغة حالياً
                </h3>
                <p className="text-xs text-[var(--wird-muted)] max-w-md mx-auto leading-relaxed">
                  اضغط على زر القلب بجانب أي آية أو دعاء نبوي لإضافته إلى مفضلتك الخاصة والوصول إليه فوراً، مع مزامنته تلقائياً عبر أجهزتك.
                </p>
                <button
                  type="button"
                  onClick={() => setShowFavoritesOnly(false)}
                  className="wird-btn-primary min-h-11 px-5 py-2.5 text-xs font-bold"
                >
                  استعراض أقسام الرقية الشرعية
                </button>
              </div>
            )}

            {/* Redesigned Interactive Ruqyah Cards with Clear Quran vs Prophetic Sunnah Division */}
            <div className={ruqyahListSpacing}>
              {filteredItems.map((item, idx) => {
                const prevItem = idx > 0 ? filteredItems[idx - 1] : null;
                const showQuranSectionHeading =
                  sourceFilter === 'all' &&
                  categoryQuranCount > 0 &&
                  categoryDuaCount > 0 &&
                  item.type === 'quran' &&
                  (!prevItem || prevItem.type !== 'quran');
                const showSunnahSectionHeading =
                  sourceFilter === 'all' &&
                  categoryQuranCount > 0 &&
                  categoryDuaCount > 0 &&
                  item.type === 'dua' &&
                  (!prevItem || prevItem.type !== 'dua');
                const currentCount = counts[getRuqyahScopedCounterKey(activeCounterScope, item.id)] || 0;
                const isInAdhkarFavorites = adhkarFavoriteIdSet.has(toRuqyahAdhkarFavoriteId(item.id));
                const isCompleted =
                  item.type !== 'guideline' &&
                  (item.repeatTarget === null ? currentCount > 0 : currentCount >= item.repeatTarget);
                const isCounterDisabled =
                  !progressDeviceId ||
                  currentCount >= 1_000_000 ||
                  (item.repeatTarget !== null && currentCount >= item.repeatTarget);
                const isPlayingThis = audioCurrentItemId === item.id && audioIsPlaying && !activeAudioSessionId;

                return (
                  <React.Fragment key={item.id}>
                    {showQuranSectionHeading && (
                      <div className="pt-2 pb-1 flex items-center justify-between border-b border-[var(--wird-border)]">
                        <h4 className="text-sm font-bold font-editorial-ar text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                          أولاً: آيات الرقية الثابتة من القرآن الكريم ({categoryQuranCount})
                        </h4>
                        <span className="text-[11px] text-[var(--wird-muted)]">من مصحف وِرد المعتمد</span>
                      </div>
                    )}
                    {showSunnahSectionHeading && (
                      <div className="pt-4 pb-1 flex items-center justify-between border-b border-[var(--wird-border)]">
                        <h4 className="text-sm font-bold font-editorial-ar text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                          ثانياً: الرقية والأدعية الثابتة من السنة النبوية الصحيحة ({categoryDuaCount})
                        </h4>
                        <span className="text-[11px] text-[var(--wird-muted)]">بتخريجها من الصحيحين والسنن</span>
                      </div>
                    )}
                  <article
                    id={`ruqyah-card-${item.id}`}
                    onClick={event => {
                      if ((event.target as HTMLElement).closest('button, a, input, select, label')) return;
                      if (!isCounterDisabled) handleItemClick(item);
                    }}
                    className={`group relative wird-card rounded-3xl ${ruqyahCardPadding} border transition-all duration-200 ${
                      !isCounterDisabled ? 'cursor-pointer' : ''
                    } ${
                      isCompleted
                        ? 'border-emerald-600/35 dark:border-emerald-400/35 bg-emerald-600/[0.03] dark:bg-emerald-400/[0.05]'
                        : 'border-[var(--wird-border)] hover:border-[var(--wird-border-gold)]'
                    }`}
                  >
                    {/* Top Row: Clean Zero-Pill Header & Utility Actions */}
                    <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-xs font-bold text-[var(--wird-muted)] tabular-nums">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          <h3 className="text-base font-bold font-quran text-[var(--wird-text)] leading-snug">
                            {item.title}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--wird-muted)]">
                          <span className="font-semibold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                            {item.type === 'quran' ? 'قرآن كريم' : 'دعاء نبوي مأثور'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.repeatTarget === null
                              ? 'قراءة مفتوحة (بلا عدد مقيّد)'
                              : `التكرار المأثور: ${item.repeatTarget} مرات`}
                          </span>
                          {item.surahName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                سورة {item.surahName} ({item.verseRange})
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Utility Actions (Audio, Favorite, Copy, Single-Item Reset) */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {(item.type === 'quran' || item.type === 'dua') && (
                          <button
                            type="button"
                            onClick={() => toggleItemAudio(item)}
                            aria-pressed={isPlayingThis}
                            aria-label={
                              item.type === 'quran'
                                ? isPlayingThis
                                  ? 'إيقاف تلاوة ' + item.title
                                  : 'تشغيل تلاوة ' + item.title
                                : isPlayingThis
                                ? 'إيقاف دعاء ' + item.title
                                : 'استماع إلى ' + item.title
                            }
                            className={`flex min-h-11 shrink-0 items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] ${
                              isPlayingThis
                                ? 'bg-[var(--wird-accent)] text-[var(--wird-accent-ink)]'
                                : 'bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)]'
                            }`}
                          >
                            {isPlayingThis ? <Pause className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                            <span>
                              {isPlayingThis
                                ? 'إيقاف مؤقت'
                                : item.type === 'quran'
                                ? 'استمع للآيات'
                                : 'استمع للدعاء'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleToggleFavoriteItem(item)}
                          aria-pressed={favoriteIdSet.has(item.id)}
                          aria-label={
                            favoriteIdSet.has(item.id)
                              ? `إزالة ${item.title} من المفضلة`
                              : `إضافة ${item.title} إلى المفضلة`
                          }
                          title={favoriteIdSet.has(item.id) ? 'إزالة من مفضلة الرقية' : 'إضافة إلى مفضلة الرقية'}
                          className={`min-h-11 min-w-11 rounded-xl border flex items-center justify-center transition-colors ${
                            favoriteIdSet.has(item.id)
                              ? 'border-rose-500/45 bg-rose-500/12 text-rose-600 dark:text-rose-400'
                              : 'border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-muted)] hover:text-rose-600 dark:hover:text-rose-400'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${favoriteIdSet.has(item.id) ? 'fill-current' : ''}`} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleAdhkarFavoriteItem(item)}
                          aria-pressed={isInAdhkarFavorites}
                          aria-label={
                            isInAdhkarFavorites
                              ? `إزالة ${item.title} من الأذكار المفضلة`
                              : `إضافة ${item.title} إلى الأذكار المفضلة`
                          }
                          title={isInAdhkarFavorites ? 'مضاف إلى الأذكار المفضلة (اضغط للإزالة)' : 'إضافة إلى الأذكار المفضلة'}
                          className={`min-h-11 px-2.5 sm:px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                            isInAdhkarFavorites
                              ? 'border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                              : 'border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-muted)] hover:text-[var(--wird-text)] hover:border-[var(--wird-border-gold)]'
                          }`}
                        >
                          <Star className={`w-4 h-4 shrink-0 ${isInAdhkarFavorites ? 'fill-current text-[var(--wird-accent)]' : ''}`} />
                          <span className="hidden md:inline">
                            {isInAdhkarFavorites ? 'في الأذكار المفضلة' : 'للأذكار المفضلة'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyItem(item)}
                          aria-label={`نسخ ${item.title}`}
                          className="min-h-11 min-w-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-muted)] hover:text-[var(--wird-text)] flex items-center justify-center transition-colors"
                        >
                          {copiedItemId === item.id ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>

                        {currentCount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleResetSingleItem(item)}
                            aria-label={`إعادة ضبط عدّاد ${item.title}`}
                            className="min-h-11 min-w-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-muted)] hover:text-[var(--wird-text)] flex items-center justify-center transition-colors"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Main Body: Text + Prominent Circular Counter Ring side by side */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-5 py-2">
                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-[var(--wird-text)] ${
                            item.type === 'quran' ? 'font-quran tracking-normal' : 'hadith-matn font-medium'
                          }`}
                          style={{
                            fontSize: `${item.type === 'quran' ? displayPreferences.fontSize : Math.max(16, displayPreferences.fontSize - 2)}px`,
                            lineHeight: ruqyahLineHeight,
                          }}
                        >
                          {item.type === 'quran'
                            ? quranLoadingItems[item.id]
                              ? <span role="status" className="text-sm font-sans text-[var(--wird-muted)]">جارٍ تحميل الآيات من المصحف المحلي المعتمد…</span>
                              : quranErrors[item.id]
                                ? <span role="alert" className="text-sm font-sans text-rose-700 dark:text-rose-300">
                                  {quranErrors[item.id]}
                                  {!isOnline && <span className="block mt-1">أنت غير متصل بالإنترنت. أعد المحاولة بعد استعادة الاتصال.</span>}
                                  <button
                                    type="button"
                                    onClick={() => setQuranRetryNonce(value => value + 1)}
                                    disabled={!isOnline}
                                    aria-label={`إعادة تحميل آيات ${item.title}`}
                                    className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-current/30 px-3 py-1 text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    إعادة المحاولة
                                  </button>
                                </span>
                                : quranAyahsByItem[item.id]
                                  ? quranAyahsByItem[item.id].map((ayah) => (
                                    <React.Fragment key={ayah.number}>
                                      <QuranText surahNumber={ayah.surahNumber} ayahNumber={ayah.numberInSurah}>
                                        {ayah.text}
                                      </QuranText>
                                      <span className="ayah-number">{ayah.numberInSurah}</span>
                                    </React.Fragment>
                                  ))
                                  : <span role="status" className="text-sm font-sans text-[var(--wird-muted)]">لم يتم تحميل نص الآيات بعد.</span>
                            : item.text}
                        </p>
                      </div>

                      {item.type !== 'guideline' && (
                        <div className="flex sm:flex-col items-center justify-between sm:justify-center gap-2 pt-3 sm:pt-0 border-t sm:border-t-0 border-[var(--wird-border)] shrink-0">
                          <span className="text-[11px] text-[var(--wird-muted)] sm:text-center">
                            {isCompleted && item.repeatTarget !== null
                              ? 'اكتمل التكرار'
                              : 'اضغط على البطاقة أو الحلقة للعدّ'}
                          </span>
                          <RuqyahCountdownRing
                            title={item.title}
                            currentCount={currentCount}
                            repeatTarget={item.repeatTarget}
                            disabled={isCounterDisabled}
                            onTap={() => handleItemClick(item)}
                          />
                        </div>
                      )}
                    </div>

                    {/* Toggleable Explanation & Primary Source Footer */}
                    {showExplanationAndSource && (item.explanation || item.source) && (
                      <div className="mt-4 pt-3 border-t border-[var(--wird-border)] space-y-1 text-xs text-[var(--wird-muted)]">
                        {item.explanation && (
                          <p className="leading-relaxed">
                            <span className="font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                              البيان والتخريج:{' '}
                            </span>
                            {item.explanation}
                          </p>
                        )}
                        {item.source && (
                          <p className="text-[11px] text-[var(--wird-muted)]">
                            المصدر: {item.source}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                  </React.Fragment>
                );
              })}

              {filteredItems.length === 0 && (
                <div className="wird-card rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[var(--wird-text)]">
                    لا توجد عناصر مطابقة للبحث داخل هذا القسم
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:underline"
                  >
                    عرض جميع عناصر القسم
                  </button>
                </div>
              )}
            </div>

            {/* Category Completion Banner */}
            {trackedItems.length > 0 && progressPercent === 100 && (
              <div className="wird-card rounded-2xl p-6 text-center space-y-2.5 border-emerald-600/35 dark:border-emerald-400/35">
                <CheckCircle2 className="w-9 h-9 text-emerald-600 dark:text-emerald-400 mx-auto" />
                <h4 className="text-lg font-bold font-quran text-[var(--wird-text)]">
                  بارك الله فيك — أتممت جميع عناصر «{activeCategoryMeta.label}»
                </h4>
                <p className="text-xs text-[var(--wird-muted)]">
                  أسأل الله العظيم رب العرش العظيم أن يرزقك الشفاء والعافية والسكينة.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3D. EXTENDED VERIFIED QURAN LOCATOR LIBRARY TAB */}
      {viewMode === 'api_library' && (
        <div style={{ zoom: displayPreferences.uiScale / 100 }}>
          <RuqyahApiLibrary />
        </div>
      )}

      {/* Floating Background Mini-Player when Timed Session Plays Across Written Tabs */}
      {activeAudioSessionId && audioQueueLength > 0 && viewMode !== 'audio_studio' && (
        <div
          role="region"
          aria-label="مشغل الرقية المصغر في الخلفية"
          className="fixed bottom-16 lg:bottom-4 inset-x-4 max-w-2xl mx-auto z-40 wird-card rounded-2xl p-3.5 shadow-lg border border-[var(--wird-border-gold)] flex items-center justify-between gap-3"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] truncate">
              {audioQueueLabel} · {audioCurrentItemTitle}
            </p>
            <p className="text-[11px] text-[var(--wird-muted)] font-mono tabular-nums">
              المقطع {audioQueuePosition} من {audioQueueLength} · {formatAudioTime(audioCurrentTime)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleAudioPlayback}
              className="min-h-10 px-3 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center gap-1.5"
            >
              {audioIsPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{audioIsPlaying ? 'إيقاف مؤقت' : 'استئناف'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('audio_studio')}
              className="min-h-10 px-3 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-xs font-bold text-[var(--wird-text)]"
            >
              المشغل
            </button>
            <button
              type="button"
              onClick={stopRuqyahAudio}
              aria-label="إيقاف الرقية المسموعة"
              className="min-h-10 min-w-10 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] flex items-center justify-center text-[var(--wird-muted)] hover:text-rose-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
