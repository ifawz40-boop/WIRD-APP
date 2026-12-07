import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sun,
  Moon,
  BookOpen,
  Heart,
  RotateCcw,
  Star,
  Search,
  ShieldCheck,
  ArrowRight,
  Clock,
  BedDouble,
  Sunrise,
  Droplets,
  Landmark,
  Home,
  Utensils,
  Compass,
  CloudRain,
  Stethoscope,
  Users,
  HandHeart,
  Eye,
  EyeOff,
  CheckCircle2,
  SlidersHorizontal,
  ChevronDown,
  X,
  Volume2,
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Download,
  Loader2,
  Headphones
} from 'lucide-react';
import {
  ADHKAR_CATEGORIES,
  ADHKAR_ITEMS,
  getAdhkarCategoriesByGroup,
  getAdhkarItemsByCategory,
  getAdhkarRepeatTarget,
  getRecommendedAdhkarCategoryForHour,
  type AdhkarCategory,
  type AdhkarCategoryMeta,
  type AdhkarItem
} from '../../data/adhkarData';
import {
  ADHKAR_PROGRESS_CHANGED_EVENT,
  MAX_CUSTOM_TASBIH_PHRASE_LENGTH,
  addCustomTasbihPhrase,
  getAdhkarCategoryProgressSummary,
  getAdhkarItemCount,
  getAdhkarRemainingCount,
  getOverallDailyAdhkarSummary,
  incrementAdhkarItemCount,
  incrementFreeTasbihCount,
  readAdhkarProgressStore,
  removeCustomTasbihPhrase,
  resetAdhkarCategoryCounts,
  resetAdhkarItemCount,
  resetFreeTasbihCount,
  resolveFavoriteAdhkarItem,
  selectFreeTasbihPreset,
  setFreeTasbihTarget,
  toggleAdhkarFavorite,
  updateAdhkarReadingPrefs,
  type AdhkarFontScale,
  type AdhkarProgressStore
} from '../../services/adhkarProgressService';
import { loadSurahVerses } from '../../data/quranDataLoader';
import { RECITERS } from '../../services/audioService';
import {
  getSavedPlaybackRate,
  getSavedPreferredReciter,
  savePlaybackRate,
  savePreferredReciter,
  subscribeAudioPreferences
} from '../../services/audioPreferences';
import { globalAudioCoordinator } from '../../services/globalAudioCoordinator';
import {
  ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT,
  ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT,
  AdhkarAudioPlaylistController,
  collectAdhkarOfflineAudioTargets,
  getAdhkarRuqyahOfflineReadiness,
  getSavedAdhkarSheikhId,
  hasRealSheikhAudioForAdhkarItem,
  prepareAdhkarRuqyahScopeOffline,
  saveAdhkarSheikhId,
  type AdhkarPlaylistSnapshot,
  type OfflineAudioPrepareProgress,
  type OfflineAudioReadiness
} from '../../services/adhkarRuqyahAudioService';
import {
  getAvailableAdhkarSheikhsForCategory,
  type RealAdhkarSheikhId
} from '../../data/adhkarRuqyahSheikhAudio';
import { getLocalDateString } from '../../services/unifiedPortionService';
import type { Ayah, ReciterId } from '../../types/quran';
import { WirdIslamicPattern, WirdMihrabArch } from '../brand/WirdPattern';
import { RealSheikhAudioDeck, type RealSheikhOption } from '../shared/RealSheikhAudioDeck';
import { AdhkarCard } from './AdhkarCard';
import { TasbihStudioPanel } from './TasbihStudioPanel';

type AdhkarWorkspaceTab = 'adhkar' | 'duas' | 'tasbih' | 'favorites';

interface AdhkarViewProps {
  preferredReciter?: ReciterId;
  onOpenRuqyah?: () => void;
  onToast?: (message: string, type?: 'success' | 'info' | 'warn' | 'error') => void;
}

const FONT_SCALE_ORDER: AdhkarFontScale[] = ['sm', 'md', 'lg', 'xl'];
const FONT_SCALE_LABELS: Record<AdhkarFontScale, string> = {
  sm: 'صغير',
  md: 'متوسط',
  lg: 'كبير',
  xl: 'أكبر'
};

function renderCategoryIcon(categoryId: AdhkarCategory, className = 'w-5 h-5') {
  switch (categoryId) {
    case 'morning':
      return <Sun className={className} />;
    case 'evening':
      return <Moon className={className} />;
    case 'after_prayer':
      return <Clock className={className} />;
    case 'sleeping':
      return <BedDouble className={className} />;
    case 'waking_up':
      return <Sunrise className={className} />;
    case 'istighfar':
      return <Heart className={className} />;
    case 'wudu_adhan':
      return <Droplets className={className} />;
    case 'mosque_prayer':
      return <Landmark className={className} />;
    case 'home_entry':
      return <Home className={className} />;
    case 'food_clothing':
      return <Utensils className={className} />;
    case 'travel':
      return <Compass className={className} />;
    case 'distress_relief':
      return <HandHeart className={className} />;
    case 'weather_nature':
      return <CloudRain className={className} />;
    case 'illness_condolence':
      return <Stethoscope className={className} />;
    case 'gathering_etiquette':
      return <Users className={className} />;
    case 'quranic_duas':
      return <BookOpen className={className} />;
    case 'prophetic_duas':
      return <Heart className={className} />;
    case 'istikhara_rizq':
      return <Compass className={className} />;
    default:
      return <BookOpen className={className} />;
  }
}

export const AdhkarView: React.FC<AdhkarViewProps> = ({
  preferredReciter = 'alafasy',
  onOpenRuqyah,
  onToast
}) => {
  const todayStr = getLocalDateString();
  const recommendedCategory = useMemo(
    () => getRecommendedAdhkarCategoryForHour(new Date().getHours()),
    []
  );

  // Separated top-level workspaces: Adhkar Directory | Duas Directory | Electronic Tasbih | Favorites
  const [activeTab, setActiveTab] = useState<AdhkarWorkspaceTab>('adhkar');
  // null => Directory Hub view; AdhkarCategory => Focused Reader screen for that category
  const [selectedCategory, setSelectedCategory] = useState<AdhkarCategory | null>(null);
  const [hubSearchQuery, setHubSearchQuery] = useState('');
  const [readerSearchQuery, setReaderSearchQuery] = useState('');
  const [showDisplaySettingsMenu, setShowDisplaySettingsMenu] = useState(false);
  const [store, setStore] = useState<AdhkarProgressStore>(() => readAdhkarProgressStore());

  useEffect(() => {
    const handleRemoteSync = () => {
      setStore(readAdhkarProgressStore());
    };
    window.addEventListener('wird:cloud-sync-applied', handleRemoteSync);
    window.addEventListener('wird:auxiliary-sync-applied', handleRemoteSync);
    window.addEventListener(ADHKAR_PROGRESS_CHANGED_EVENT, handleRemoteSync);
    return () => {
      window.removeEventListener('wird:cloud-sync-applied', handleRemoteSync);
      window.removeEventListener('wird:auxiliary-sync-applied', handleRemoteSync);
      window.removeEventListener(ADHKAR_PROGRESS_CHANGED_EVENT, handleRemoteSync);
    };
  }, []);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [verifiedQuranAyahsById, setVerifiedQuranAyahsById] = useState<Record<string, Ayah[]>>({});

  // Unified Audio playback state for BOTH Quranic & Prophetic Adhkar/Duas (100% real human voices)
  const [activeReciter, setActiveReciter] = useState<ReciterId>(() =>
    getSavedPreferredReciter(preferredReciter)
  );
  const [selectedAdhkarSheikhId, setSelectedAdhkarSheikhId] = useState<RealAdhkarSheikhId>(() =>
    getSavedAdhkarSheikhId()
  );
  const playlistControllerRef = useRef<AdhkarAudioPlaylistController | null>(null);
  if (!playlistControllerRef.current) {
    playlistControllerRef.current = new AdhkarAudioPlaylistController();
  }
  const [audioSnap, setAudioSnap] = useState<AdhkarPlaylistSnapshot>(() =>
    playlistControllerRef.current!.getSnapshot()
  );

  // Offline audio readiness & download state (Category + Full Adhkar Library)
  const [categoryOfflineReadiness, setCategoryOfflineReadiness] = useState<OfflineAudioReadiness | null>(null);
  const [allAdhkarOfflineReadiness, setAllAdhkarOfflineReadiness] = useState<OfflineAudioReadiness | null>(null);
  const [offlineDownloadProgress, setOfflineDownloadProgress] = useState<OfflineAudioPrepareProgress | null>(null);
  const [isDownloadingOfflineScope, setIsDownloadingOfflineScope] = useState<'category' | 'all' | null>(null);
  const offlineAbortRef = useRef<AbortController | null>(null);

  const stopAdhkarAudio = () => {
    playlistControllerRef.current?.stop();
  };

  useEffect(() => {
    const controller = playlistControllerRef.current!;
    const unsubAudioSnap = controller.subscribe(snap => {
      setAudioSnap(snap);
      if (snap.errorMessage) {
        onToast?.(snap.errorMessage, 'warn');
      }
    });
    const unregAudio = globalAudioCoordinator.register('adhkar', () => controller.stop());
    const unsubPrefs = subscribeAudioPreferences(prefs => {
      setActiveReciter(prefs.preferredReciter);
      controller.setReciter(prefs.preferredReciter);
      controller.setPlaybackRate(prefs.playbackRate);
    });
    const onSheikhChanged = () => setSelectedAdhkarSheikhId(getSavedAdhkarSheikhId());
    window.addEventListener(ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT, onSheikhChanged);
    return () => {
      unsubAudioSnap();
      unregAudio();
      unsubPrefs();
      window.removeEventListener(ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT, onSheikhChanged);
      controller.stop();
      offlineAbortRef.current?.abort();
    };
  }, []);

  // Auto-scroll to currently recited card during continuous category playback
  useEffect(() => {
    if (audioSnap.active && audioSnap.mode === 'category' && audioSnap.currentItemId) {
      document.getElementById(`adhkar-card-${audioSnap.currentItemId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest'
      });
    }
  }, [audioSnap.active, audioSnap.mode, audioSnap.currentItemId]);

  const favoriteItems = useMemo(
    () =>
      store.favoriteIds
        .map(resolveFavoriteAdhkarItem)
        .filter((item): item is AdhkarItem => item !== null),
    [store.favoriteIds]
  );

  // Load verified local Quran chunks for all Quranic Adhkar, Duas, and favorited Ruqyah Quranic items
  useEffect(() => {
    let active = true;
    const candidateMap = new Map<string, AdhkarItem>();
    for (const item of [...ADHKAR_ITEMS, ...favoriteItems]) {
      if (item.kind === 'quran' && item.surahNumber && item.startAyah && item.endAyah) {
        candidateMap.set(item.id, item);
      }
    }
    const quranItems = Array.from(candidateMap.values());
    void Promise.all(
      quranItems.map(async item => {
        try {
          const surahVerses = await loadSurahVerses(item.surahNumber!);
          const slice = surahVerses.filter(
            ayah => ayah.numberInSurah >= item.startAyah! && ayah.numberInSurah <= item.endAyah!
          );
          if (active && slice.length > 0) {
            setVerifiedQuranAyahsById(prev => (prev[item.id] ? prev : { ...prev, [item.id]: slice }));
          }
        } catch {
          // Canonical vocalized text on item remains available if chunk load fails
        }
      })
    );
    return () => { active = false; };
  }, [favoriteItems]);

  const countsForToday = store.countsByDate[todayStr] || {};
  const overallSummary = useMemo(
    () => getOverallDailyAdhkarSummary(countsForToday),
    [countsForToday]
  );

  const dailyCategories = useMemo(() => getAdhkarCategoriesByGroup('daily_adhkar'), []);
  const occasionCategories = useMemo(() => getAdhkarCategoriesByGroup('occasion_adhkar'), []);
  const duaCategories = useMemo(() => getAdhkarCategoriesByGroup('duas'), []);

  const recommendedMeta = useMemo(
    () => ADHKAR_CATEGORIES.find(c => c.id === recommendedCategory) || ADHKAR_CATEGORIES[0],
    [recommendedCategory]
  );
  const recommendedSummary = useMemo(
    () => getAdhkarCategoryProgressSummary(recommendedCategory, countsForToday),
    [recommendedCategory, countsForToday]
  );

  const selectedCategoryMeta = useMemo(
    () => (selectedCategory ? ADHKAR_CATEGORIES.find(c => c.id === selectedCategory) || null : null),
    [selectedCategory]
  );

  const selectedCategorySummary = useMemo(
    () => (selectedCategory ? getAdhkarCategoryProgressSummary(selectedCategory, countsForToday) : null),
    [selectedCategory, countsForToday]
  );

  const readerItems = useMemo(() => {
    if (!selectedCategory) return [];
    const items = getAdhkarItemsByCategory(selectedCategory);
    const query = readerSearchQuery.trim();
    if (!query) return items;
    return items.filter(
      item =>
        item.title.includes(query) ||
        item.text.includes(query) ||
        item.virtue.includes(query) ||
        item.source.includes(query)
    );
  }, [selectedCategory, readerSearchQuery]);

  const readerHasQuranItems = useMemo(
    () => readerItems.some(item => item.kind === 'quran'),
    [readerItems]
  );

  const selectedCategoryItemsAll = useMemo(
    () => (selectedCategory ? getAdhkarItemsByCategory(selectedCategory) : []),
    [selectedCategory]
  );

  // Refresh offline audio readiness for current category and entire Adhkar encyclopedia
  useEffect(() => {
    let active = true;
    const refreshReadiness = async () => {
      try {
        const allTargets = collectAdhkarOfflineAudioTargets(ADHKAR_ITEMS);
        const allReady = await getAdhkarRuqyahOfflineReadiness(allTargets, activeReciter);
        if (active) setAllAdhkarOfflineReadiness(allReady);

        if (selectedCategoryItemsAll.length > 0) {
          const catTargets = collectAdhkarOfflineAudioTargets(selectedCategoryItemsAll);
          const catReady = await getAdhkarRuqyahOfflineReadiness(catTargets, activeReciter);
          if (active) setCategoryOfflineReadiness(catReady);
        } else if (active) {
          setCategoryOfflineReadiness(null);
        }
      } catch {
        // ignore Cache Storage errors in restricted contexts
      }
    };
    void refreshReadiness();
    const onOfflineChanged = () => void refreshReadiness();
    window.addEventListener(ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT, onOfflineChanged);
    return () => {
      active = false;
      window.removeEventListener(ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT, onOfflineChanged);
    };
  }, [selectedCategoryItemsAll, activeReciter]);

  const handlePrepareOfflineAudio = async (scope: 'category' | 'all') => {
    if (isDownloadingOfflineScope) return;
    const items = scope === 'category' ? selectedCategoryItemsAll : ADHKAR_ITEMS;
    if (items.length === 0) return;

    const labelAr =
      scope === 'category' && selectedCategoryMeta
        ? `صوتيات ${selectedCategoryMeta.label}`
        : 'جميع صوتيات الأذكار والأدعية';

    const abort = new AbortController();
    offlineAbortRef.current = abort;
    setIsDownloadingOfflineScope(scope);
    setOfflineDownloadProgress(null);

    try {
      const targets = collectAdhkarOfflineAudioTargets(items);
      const res = await prepareAdhkarRuqyahScopeOffline({
        labelAr,
        targets,
        reciterId: activeReciter,
        onProgress: setOfflineDownloadProgress,
        signal: abort.signal,
      });

      if (scope === 'category') {
        setCategoryOfflineReadiness(res.readiness);
      } else {
        setAllAdhkarOfflineReadiness(res.readiness);
      }

      if (res.readiness.isReady) {
        onToast?.(`اكتمل حفظ «${labelAr}» بالكامل للاستماع دون إنترنت.`, 'success');
      } else if (res.quranError) {
        onToast?.(res.quranError, 'warn');
      } else {
        onToast?.(
          `تم حفظ ${res.readiness.totalCached} من أصل ${res.readiness.totalItems} مقطعاً صوتياً دون إنترنت.`,
          'info'
        );
      }
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'تعذر تجهيز صوتيات الأذكار للعمل دون إنترنت.',
        'error'
      );
    } finally {
      offlineAbortRef.current = null;
      setIsDownloadingOfflineScope(null);
      setOfflineDownloadProgress(null);
    }
  };

  const customTasbihPhraseSet = useMemo(
    () => new Set(store.customTasbihPhrases.map(p => p.phrase)),
    [store.customTasbihPhrases]
  );

  const resolveItemTasbihText = (item: AdhkarItem): string => {
    const ayahs = verifiedQuranAyahsById[item.id];
    const fullText =
      item.kind === 'quran' && ayahs && ayahs.length > 0
        ? ayahs.map(a => `${a.text} ﴿${a.numberInSurah}﴾`).join(' ')
        : item.text;
    return fullText.trim().replace(/\s+/g, ' ').slice(0, MAX_CUSTOM_TASBIH_PHRASE_LENGTH);
  };

  const handleAddItemToTasbih = (item: AdhkarItem) => {
    const phrase = resolveItemTasbihText(item);
    const result = addCustomTasbihPhrase({
      phrase,
      defaultTarget: item.repeatTarget || 33,
      virtue: item.virtue,
      sourceKind: item.kind === 'quran' ? 'quran' : 'adhkar_favorite',
      sourceLabel: item.kind === 'quran' && item.surahName ? `سورة ${item.surahName} · ${item.title}` : item.title
    });
    if (result.ok === false) {
      onToast?.(result.errorAr, 'info');
      return;
    }
    setStore(result.store);
    onToast?.(`تمت إضافة «${item.title}» إلى المسبحة الإلكترونية.`, 'success');
  };

  const hubSearchResults = useMemo(() => {
    const query = hubSearchQuery.trim();
    if (!query) return null;
    const matchingCategories = ADHKAR_CATEGORIES.filter(
      cat => cat.label.includes(query) || cat.description.includes(query)
    );
    const matchingItems = ADHKAR_ITEMS.filter(
      item =>
        item.title.includes(query) ||
        item.text.includes(query) ||
        item.virtue.includes(query) ||
        item.source.includes(query)
    ).slice(0, 24);
    return { matchingCategories, matchingItems };
  }, [hubSearchQuery]);

  const handleOpenCategory = (catId: AdhkarCategory) => {
    stopAdhkarAudio();
    const meta = ADHKAR_CATEGORIES.find(c => c.id === catId);
    if (meta?.group === 'duas') {
      setActiveTab('duas');
    } else {
      setActiveTab('adhkar');
    }
    setReaderSearchQuery('');
    setShowDisplaySettingsMenu(false);
    setSelectedCategory(catId);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSwitchTab = (tab: AdhkarWorkspaceTab) => {
    stopAdhkarAudio();
    setActiveTab(tab);
    setSelectedCategory(null);
    setReaderSearchQuery('');
    setShowDisplaySettingsMenu(false);
  };

  const handleTapCount = (item: AdhkarItem, listContext: AdhkarItem[], category?: AdhkarCategory) => {
    const result = incrementAdhkarItemCount(item.id, todayStr, localStorage, category);
    setStore(result.store);

    if (result.justCompleted && store.readingPrefs.autoAdvance) {
      const currentIdx = listContext.findIndex(entry => entry.id === item.id);
      const nextUnfinished = listContext.slice(currentIdx + 1).find(
        entry =>
          getAdhkarItemCount(result.store.countsByDate[todayStr] || {}, entry.id, category) <
          getAdhkarRepeatTarget(entry, category)
      );
      if (nextUnfinished) {
        window.setTimeout(() => {
          document.getElementById(`adhkar-card-${nextUnfinished.id}`)?.scrollIntoView({
            behavior: 'smooth',
            block: 'center'
          });
        }, 200);
      } else if (category) {
        const label = ADHKAR_CATEGORIES.find(c => c.id === category)?.label;
        onToast?.(`أتممت جميع أذكار «${label}» — تقبل الله منك!`, 'success');
      }
    }
  };

  const handleStepFontScale = (direction: -1 | 1) => {
    const idx = FONT_SCALE_ORDER.indexOf(store.readingPrefs.fontScale);
    const nextIdx = Math.max(0, Math.min(FONT_SCALE_ORDER.length - 1, idx + direction));
    if (nextIdx !== idx) {
      setStore(updateAdhkarReadingPrefs({ fontScale: FONT_SCALE_ORDER[nextIdx] }));
    }
  };

  const handleToggleVirtueAndSource = () => {
    setStore(
      updateAdhkarReadingPrefs({
        showVirtueAndSource: !store.readingPrefs.showVirtueAndSource
      })
    );
  };

  const buildSheikhOptionsForCategory = (category: AdhkarCategory): RealSheikhOption[] => {
    return getAvailableAdhkarSheikhsForCategory(category)
      .map((s): RealSheikhOption | null => {
        const track = s.tracksByCategory[category];
        if (!track) return null;
        return {
          id: s.id,
          nameAr: s.nameAr,
          subtitleAr: s.subtitleAr,
          durationAr: track.durationAr,
          mp3Url: track.mp3Url,
          trackLabelAr: track.labelAr,
          youtubeVideoId: track.youtubeVideoId,
          youtubeTitleAr: track.youtubeTitleAr,
        };
      })
      .filter((x): x is RealSheikhOption => x !== null);
  };

  const hubRecommendedSheikhCategory: AdhkarCategory =
    getAvailableAdhkarSheikhsForCategory(recommendedCategory).length > 0 ? recommendedCategory : 'morning';
  const hubSheikhOptions = useMemo(
    () => buildSheikhOptionsForCategory(hubRecommendedSheikhCategory),
    [hubRecommendedSheikhCategory]
  );
  const selectedCategorySheikhOptions = useMemo(
    () => (selectedCategory ? buildSheikhOptionsForCategory(selectedCategory) : []),
    [selectedCategory]
  );

  const handleSelectAdhkarSheikh = (nextId: string) => {
    const typedId = nextId as RealAdhkarSheikhId;
    setSelectedAdhkarSheikhId(typedId);
    saveAdhkarSheikhId(typedId);
    if (audioSnap.active && audioSnap.mode === 'sheikh_full') {
      stopAdhkarAudio();
    }
  };

  const handlePlayOrToggleSheikhFullOption = async (category: AdhkarCategory, option: RealSheikhOption) => {
    const controller = playlistControllerRef.current;
    if (!controller) return;
    const trackKey = `sheikh:${category}:${option.id}`;
    const snap = controller.getSnapshot();
    if (snap.active && snap.mode === 'sheikh_full' && snap.currentItemId === trackKey) {
      controller.togglePauseResume();
      return;
    }
    await controller.playSheikhFullRecording({
      trackKey,
      mp3Url: option.mp3Url,
      titleAr: option.trackLabelAr,
      sheikhNameAr: option.nameAr,
    });
  };

  const handlePlayDhikrItem = async (item: AdhkarItem) => {
    const controller = playlistControllerRef.current;
    if (!controller) return;
    const snap = controller.getSnapshot();
    if (snap.active && snap.currentItemId === item.id) {
      controller.togglePauseResume();
      return;
    }
    const started = await controller.playItems([item], {
      mode: 'single',
      label: item.title,
      reciterId: activeReciter,
    });
    if (!started) {
      onToast?.('لا يتوفر تسجيل منفرد بصوت شيخ لهذا الذكر حالياً.', 'info');
    }
  };

  const handlePlayContinuousList = async (items: AdhkarItem[], label: string) => {
    const controller = playlistControllerRef.current;
    if (!controller || items.length === 0) return;
    const snap = controller.getSnapshot();
    if (snap.active && snap.mode === 'category' && snap.playlistLabel === label) {
      controller.togglePauseResume();
      return;
    }
    const started = await controller.playItems(items, {
      mode: 'category',
      label,
      reciterId: activeReciter,
    });
    if (!started) {
      onToast?.('لا تتوفر تسجيلات منفردة بصوت شيخ لعناصر هذا القسم حالياً.', 'info');
    }
  };

  const handleSetPlaybackRate = (rate: number) => {
    savePlaybackRate(rate);
    playlistControllerRef.current?.setPlaybackRate(rate);
  };

  const handleCopyDhikr = (item: AdhkarItem) => {
    const resolvedAyahs = verifiedQuranAyahsById[item.id];
    const bodyText = resolvedAyahs && resolvedAyahs.length > 0
      ? resolvedAyahs.map(a => `${a.text} ﴿${a.numberInSurah}﴾`).join(' ')
      : item.text;
    const formatted = `${item.title}\n${bodyText}\n— المصدر: ${item.source} (${item.grade})`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(formatted);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId(prev => (prev === item.id ? null : prev));
      }, 2000);
      onToast?.('تم نسخ الذكر مع تخريجه الموثق.', 'info');
    }
  };

  const renderCategoryCard = (cat: AdhkarCategoryMeta) => {
    const summary = getAdhkarCategoryProgressSummary(cat.id, countsForToday);
    const isRecommendedNow = cat.id === recommendedCategory;
    return (
      <button
        key={cat.id}
        type="button"
        onClick={() => handleOpenCategory(cat.id)}
        className={`wird-card text-right p-5 flex flex-col justify-between gap-4 transition-all duration-150 hover:border-[var(--wird-border-gold)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-accent)] ${
          summary.isComplete
            ? 'border-emerald-600/35 dark:border-emerald-400/35'
            : ''
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] flex items-center justify-center shrink-0">
              {renderCategoryIcon(cat.id, 'w-5 h-5')}
            </div>

            <div className="text-left text-xs font-mono tabular-nums text-[var(--wird-muted)]">
              {summary.isComplete ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>مكتمل</span>
                </span>
              ) : (
                <span>
                  {summary.completedItems} / {summary.totalItems}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <h4 className="text-base font-bold font-quran text-[var(--wird-text)] leading-snug">
              {cat.label}
            </h4>
            <p className="text-xs text-[var(--wird-muted)] leading-relaxed line-clamp-2">
              {cat.description}
            </p>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--wird-muted)] tabular-nums">
            <span>
              {summary.totalItems} ذكراً
              {isRecommendedNow ? ' · مقترح الآن' : ''}
            </span>
            <span className="font-mono font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
              {summary.percent}%
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[var(--wird-surface-muted)] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                summary.isComplete
                  ? 'bg-emerald-600 dark:bg-emerald-400'
                  : 'bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)]'
              }`}
              style={{ width: `${summary.percent}%` }}
            />
          </div>
        </div>
      </button>
    );
  };

  const renderDisplaySettingsDropdown = (
    showReciter: boolean,
    onResetAll?: () => void,
    searchOptions?: { label: string; placeholder: string }
  ) => {
    if (!showDisplaySettingsMenu) return null;
    const scaleIdx = FONT_SCALE_ORDER.indexOf(store.readingPrefs.fontScale);
    return (
      <div className="pt-3 border-t border-[var(--wird-border)] space-y-3">
        {searchOptions && (
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--wird-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label={searchOptions.label}
              value={readerSearchQuery}
              onChange={e => setReaderSearchQuery(e.target.value)}
              placeholder={searchOptions.placeholder}
              className="w-full min-h-11 pr-10 pl-9 py-2 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-xs text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
            />
            {readerSearchQuery && (
              <button
                type="button"
                aria-label="مسح البحث"
                onClick={() => setReaderSearchQuery('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 min-h-8 min-w-8 flex items-center justify-center text-[var(--wird-muted)] hover:text-[var(--wird-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="التحكم بحجم خط الذكر"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)]"
            >
              <button
                type="button"
                onClick={() => handleStepFontScale(-1)}
                disabled={scaleIdx <= 0}
                aria-label="تصغير حجم خط الذكر"
                className="min-h-9 min-w-9 px-2 rounded-lg text-xs font-bold text-[var(--wird-text)] hover:bg-[var(--wird-surface)] disabled:opacity-35 transition-colors whitespace-nowrap"
              >
                أ-
              </button>
              <span className="px-2 text-xs font-semibold text-[var(--wird-muted)] whitespace-nowrap">
                الخط: {FONT_SCALE_LABELS[store.readingPrefs.fontScale]}
              </span>
              <button
                type="button"
                onClick={() => handleStepFontScale(1)}
                disabled={scaleIdx >= FONT_SCALE_ORDER.length - 1}
                aria-label="تكبير حجم خط الذكر"
                className="min-h-9 min-w-9 px-2 rounded-lg text-xs font-bold text-[var(--wird-text)] hover:bg-[var(--wird-surface)] disabled:opacity-35 transition-colors whitespace-nowrap"
              >
                أ+
              </button>
            </div>

            <button
              type="button"
              aria-pressed={store.readingPrefs.showVirtueAndSource}
              onClick={handleToggleVirtueAndSource}
              className={`min-h-11 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                store.readingPrefs.showVirtueAndSource
                  ? 'bg-[var(--wird-accent-soft)] border-[var(--wird-border-gold)] text-[var(--wird-text)]'
                  : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-muted)]'
              }`}
            >
              {store.readingPrefs.showVirtueAndSource ? (
                <Eye className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              <span>
                {store.readingPrefs.showVirtueAndSource ? 'إخفاء الفضل والتخريج' : 'إظهار الفضل والتخريج'}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showReciter && (
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--wird-muted)] whitespace-nowrap">
                <span>القارئ:</span>
                <select
                  aria-label="اختيار قارئ الأذكار القرآنية"
                  value={activeReciter}
                  onChange={e => {
                    const next = e.target.value as ReciterId;
                    stopAdhkarAudio();
                    setActiveReciter(next);
                    savePreferredReciter(next);
                  }}
                  className="min-h-11 px-3 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-xs font-bold text-[var(--wird-text)]"
                >
                  {RECITERS.map(r => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </label>
            )}

            {onResetAll && (
              <button
                type="button"
                onClick={onResetAll}
                className="min-h-11 px-3.5 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] hover:border-[var(--wird-border-gold)] text-xs font-bold text-[var(--wird-text)] flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تصفير القسم</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const formatClock = (seconds: number): string => {
    if (!Number.isFinite(seconds) || seconds <= 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const renderActiveAudioStrip = () => {
    if (!audioSnap.active) return null;
    const speeds = [0.85, 1, 1.25] as const;
    return (
      <div
        role="region"
        aria-label="مشغّل الأذكار الصوتي النشط"
        className="rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border-gold)]/60 p-3 space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {audioSnap.loading ? 'جارٍ التشغيل: ' : audioSnap.playing ? 'يتم التشغيل: ' : 'متوقف مؤقتاً: '}
                {audioSnap.currentItemTitle}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--wird-muted)]">
              <span>{audioSnap.currentSheikhNameAr}</span>
              {audioSnap.totalTracks > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {audioSnap.currentTrackIndex + 1} / {audioSnap.totalTracks}
                  </span>
                </>
              )}
              {audioSnap.isOfflinePlayback && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">تشغيل محلي بدون نت</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {audioSnap.mode === 'category' && audioSnap.totalTracks > 1 && (
              <>
                <button
                  type="button"
                  aria-label="الذكر السابق"
                  onClick={() => playlistControllerRef.current?.jumpItem(-1)}
                  className="min-h-10 min-w-10 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-[var(--wird-text)] flex items-center justify-center hover:border-[var(--wird-border-gold)]"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="الذكر التالي"
                  onClick={() => playlistControllerRef.current?.jumpItem(1)}
                  className="min-h-10 min-w-10 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-[var(--wird-text)] flex items-center justify-center hover:border-[var(--wird-border-gold)]"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
              </>
            )}

            <div
              role="group"
              aria-label="سرعة القراءة الصوتية للأذكار"
              className="inline-flex items-center p-0.5 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)]"
            >
              {speeds.map(rate => (
                <button
                  key={rate}
                  type="button"
                  aria-pressed={Math.abs(audioSnap.playbackRate - rate) < 0.05}
                  onClick={() => handleSetPlaybackRate(rate)}
                  className={`min-h-9 px-2 rounded-lg text-[11px] font-mono font-bold tabular-nums transition-colors ${
                    Math.abs(audioSnap.playbackRate - rate) < 0.05
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)]'
                      : 'text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
                  }`}
                >
                  {rate}×
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => playlistControllerRef.current?.togglePauseResume()}
              className="min-h-10 px-3 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center gap-1.5"
            >
              {audioSnap.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{audioSnap.playing ? 'إيقاف مؤقت' : 'استئناف'}</span>
            </button>

            <button
              type="button"
              aria-label="إيقاف مشغّل الأذكار"
              onClick={stopAdhkarAudio}
              className="min-h-10 px-2.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-xs font-bold text-[var(--wird-text)] inline-flex items-center gap-1 hover:border-rose-500/40"
            >
              <Square className="w-3.5 h-3.5" />
              <span>إيقاف</span>
            </button>
          </div>
        </div>

        {audioSnap.mode === 'sheikh_full' && audioSnap.duration > 0 && (
          <div className="flex items-center gap-3 pt-1">
            <input
              type="range"
              min="0"
              max={audioSnap.duration}
              step="1"
              value={Math.min(audioSnap.currentTime, audioSnap.duration)}
              aria-label="موضع تسجيل الشيخ"
              onChange={e => playlistControllerRef.current?.seekTo(Number(e.target.value))}
              className="w-full min-h-8 accent-[var(--wird-primary)] dark:accent-[var(--wird-accent)]"
            />
            <span className="shrink-0 font-mono tabular-nums text-[11px] text-[var(--wird-muted)]">
              {formatClock(audioSnap.currentTime)} / {formatClock(audioSnap.duration)}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderItemCard = (item: AdhkarItem, idx: number, listContext: AdhkarItem[], category?: AdhkarCategory) => {
    const targetCount = getAdhkarRepeatTarget(item, category);
    const currentCount = getAdhkarItemCount(countsForToday, item.id, category);
    const remainingCount = getAdhkarRemainingCount(currentCount, targetCount);
    const isCompleted = remainingCount === 0;
    const itemTasbihText = resolveItemTasbihText(item);
    const isCurrentItem = audioSnap.active && audioSnap.currentItemId === item.id;

    return (
      <AdhkarCard
        key={item.id}
        item={item}
        indexNumber={idx + 1}
        currentCount={Math.min(currentCount, targetCount)}
        targetCount={targetCount}
        remainingCount={remainingCount}
        isCompleted={isCompleted}
        isFavorite={store.favoriteIds.includes(item.id)}
        isCopied={copiedId === item.id}
        isPlaying={isCurrentItem && audioSnap.playing}
        isPaused={isCurrentItem && audioSnap.paused}
        isAudioLoading={isCurrentItem && audioSnap.loading}
        hasAudio={hasRealSheikhAudioForAdhkarItem(item)}
        resolvedAyahs={verifiedQuranAyahsById[item.id]}
        fontScale={store.readingPrefs.fontScale}
        showVirtueAndSource={store.readingPrefs.showVirtueAndSource}
        onTapCount={() => handleTapCount(item, listContext, category)}
        onPlayAudio={() => void handlePlayDhikrItem(item)}
        onToggleFavorite={() => setStore(toggleAdhkarFavorite(item.id))}
        onCopy={() => handleCopyDhikr(item)}
        onResetItem={() => setStore(resetAdhkarItemCount(item.id, todayStr, localStorage, category))}
        onAddToTasbih={() => handleAddItemToTasbih(item)}
        isInTasbih={customTasbihPhraseSet.has(itemTasbihText)}
      />
    );
  };

  const tabs: Array<{ id: AdhkarWorkspaceTab; label: string; shortLabel: string; countText: string }> = [
    { id: 'adhkar', label: 'الأذكار اليومية والمناسبات', shortLabel: 'الأذكار اليومية', countText: `${dailyCategories.length + occasionCategories.length}` },
    { id: 'duas', label: 'الأدعية المأثورة', shortLabel: 'الأدعية المأثورة', countText: `${duaCategories.length}` },
    { id: 'tasbih', label: 'المسبحة الإلكترونية', shortLabel: 'المسبحة', countText: `${store.freeTasbih.currentCount}` },
    { id: 'favorites', label: 'المفضلة', shortLabel: 'المفضلة', countText: `${store.favoriteIds.length}` }
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* 1. Compact Architectural Header (Shown in Directory / Tasbih / Favorites; hidden inside Focused Reader to save space) */}
      {!selectedCategory && (
        <section
          aria-labelledby="adhkar-hero-title"
          className="wird-hero-surface relative p-5 md:p-6 overflow-hidden"
        >
          <WirdIslamicPattern opacity={0.05} variant="gold" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#F2EDE2]/85">
                <span className="text-[#E9C176] font-bold">موسوعة حصن المسلم الموثّقة</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{ADHKAR_CATEGORIES.length} قسماً</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{ADHKAR_ITEMS.length} ذكراً ودعاءً</span>
                {overallSummary.totalRepetitionsToday > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-[#E9C176]">
                      تسبيحات اليوم: {overallSummary.totalRepetitionsToday}
                    </span>
                  </>
                )}
              </div>

              <h2 id="adhkar-hero-title" className="text-2xl md:text-3xl font-extrabold font-quran text-[#F5F1E8] text-balance">
                الأذكار والأدعية اليومية والمسبحة الإلكترونية
              </h2>
              <p className="text-xs md:text-sm text-[#F2EDE2]/90 leading-relaxed">
                ﴿ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾ — دليل شامل ومنظّم لأذكار اليوم والليلة والمناسبات والأدعية القرآنية والنبوية بتخريج صحيح وعدّاد تنازلي تفاعلي.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start lg:self-center">
              <button
                type="button"
                onClick={() => handleOpenCategory(recommendedCategory)}
                className="min-h-12 px-5 py-2.5 rounded-xl bg-[var(--wird-accent)] hover:bg-[var(--wird-accent-hover)] text-[var(--wird-accent-ink)] text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-colors whitespace-nowrap shadow-xs"
              >
                {renderCategoryIcon(recommendedCategory, 'w-4 h-4')}
                <span>
                  {recommendedMeta.label} الآن ({recommendedSummary.completedItems}/{recommendedSummary.totalItems})
                </span>
              </button>

              {onOpenRuqyah && (
                <button
                  type="button"
                  onClick={onOpenRuqyah}
                  className="min-h-12 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F5F1E8] border border-[#E0A96D]/35 text-xs font-bold flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4 text-[#E0A96D]" />
                  <span>الرقية الشرعية</span>
                </button>
              )}

              <WirdMihrabArch size={76} variant="gold" className="hidden xl:block shrink-0" />
            </div>
          </div>
        </section>
      )}

      {/* 2. Separated Top-Level Workspace Tabs */}
      <nav
        aria-label="الأقسام الرئيسية لصفحة الأذكار"
        className="wird-card p-1.5 grid grid-cols-2 lg:flex items-center gap-1.5"
      >
        {tabs.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-label={tab.label}
              aria-pressed={isActive}
              onClick={() => handleSwitchTab(tab.id)}
              className={`min-h-11 px-2 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1 sm:gap-1.5 text-center lg:flex-1 transition-colors min-w-0 ${
                isActive
                  ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] shadow-xs'
                  : 'text-[var(--wird-text)] hover:bg-[var(--wird-surface-muted)]'
              }`}
            >
              <span className="sm:hidden truncate">{tab.shortLabel}</span>
              <span className="hidden sm:inline truncate">{tab.label}</span>
              <span
                className={`text-[11px] font-mono tabular-nums shrink-0 ${
                  isActive ? 'opacity-85' : 'text-[var(--wird-muted)]'
                }`}
              >
                ({tab.countText})
              </span>
            </button>
          );
        })}
      </nav>

      {/* 3A. DEDICATED ELECTRONIC TASBIH TAB */}
      {activeTab === 'tasbih' && (
        <TasbihStudioPanel
          tasbih={store.freeTasbih}
          customPhrases={store.customTasbihPhrases}
          favoriteItems={favoriteItems}
          verifiedQuranAyahsById={verifiedQuranAyahsById}
          onIncrement={() => setStore(incrementFreeTasbihCount())}
          onResetCurrent={() => {
            setStore(resetFreeTasbihCount());
            onToast?.('تم تصفير عدّاد الدورة الحالية مع حفظ الإجمالي التراكمي.', 'info');
          }}
          onSelectPreset={presetId => setStore(selectFreeTasbihPreset(presetId))}
          onSelectTarget={target => setStore(setFreeTasbihTarget(target))}
          onAddCustomPhrase={input => {
            const result = addCustomTasbihPhrase(input);
            if (result.ok === false) {
              return { ok: false, errorAr: result.errorAr };
            }
            setStore(result.store);
            onToast?.('تمت إضافة الذكر إلى المسبحة وحفظه للمزامنة.', 'success');
            return { ok: true };
          }}
          onRemoveCustomPhrase={phraseId => {
            setStore(removeCustomTasbihPhrase(phraseId));
            onToast?.('تم حذف الذكر من المسبحة.', 'info');
          }}
        />
      )}

      {/* 3B. FAVORITES TAB */}
      {activeTab === 'favorites' && (
        <section aria-label="الأذكار والأدعية المفضلة" className="space-y-4">
          <div data-testid="adhkar-favorites-toolbar" className="wird-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <h3 className="text-base sm:text-lg font-bold font-quran text-[var(--wird-text)]">
                  المفضلة المحفوظة
                </h3>
                <span className="text-xs font-bold tabular-nums text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                  (<span className="font-mono">{favoriteItems.length}</span>)
                </span>
              </div>
              {favoriteItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePlayContinuousList(favoriteItems, 'المفضلة المحفوظة')}
                    className="min-h-11 px-3.5 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Headphones className="w-3.5 h-3.5" />
                    <span>استماع للمفضلة</span>
                  </button>
                  <button
                    type="button"
                    aria-expanded={showDisplaySettingsMenu}
                    onClick={() => setShowDisplaySettingsMenu(prev => !prev)}
                    className={`min-h-11 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      showDisplaySettingsMenu
                        ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                        : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-accent)]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>إعدادات العرض</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showDisplaySettingsMenu ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              )}
            </div>
            {renderActiveAudioStrip()}
            {favoriteItems.length > 0 && renderDisplaySettingsDropdown(favoriteItems.some(i => i.kind === 'quran'))}
          </div>

          {favoriteItems.length > 0 ? (
            <div className="space-y-4">
              {favoriteItems.map((item, idx) => renderItemCard(item, idx, favoriteItems))}
            </div>
          ) : (
            <div className="wird-card p-10 text-center space-y-2.5">
              <Star className="w-8 h-8 text-[var(--wird-accent)] mx-auto" />
              <h4 className="text-base font-bold text-[var(--wird-text)]">
                لا توجد أذكار في المفضلة بعد
              </h4>
              <p className="text-xs text-[var(--wird-muted)] max-w-md mx-auto">
                اضغط على أيقونة النجمة بجانب أي ذكر أو دعاء ليظهر هنا في قائمتك الخاصة.
              </p>
            </div>
          )}
        </section>
      )}

      {/* 3C. FOCUSED CATEGORY READER (When a category is selected inside Adhkar or Duas) */}
      {(activeTab === 'adhkar' || activeTab === 'duas') && selectedCategory && selectedCategoryMeta && selectedCategorySummary && (
        <section aria-labelledby="focused-category-heading" className="space-y-5">
          {/* Compact Focused Reader Top Toolbar */}
          <div data-testid="adhkar-reader-toolbar" className="wird-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    stopAdhkarAudio();
                    setSelectedCategory(null);
                    setReaderSearchQuery('');
                    setShowDisplaySettingsMenu(false);
                  }}
                  className="min-h-11 px-3 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] hover:border-[var(--wird-border-gold)] text-xs font-bold text-[var(--wird-text)] flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>الفهرس</span>
                </button>

                <div className="min-w-0">
                  <h3
                    id="focused-category-heading"
                    className="text-base sm:text-lg font-extrabold font-quran text-[var(--wird-text)] leading-snug truncate"
                  >
                    {selectedCategoryMeta.label}
                  </h3>
                  <p className="text-[11px] text-[var(--wird-muted)] truncate">
                    {selectedCategoryMeta.recommendedTimeAr}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
                <button
                  type="button"
                  onClick={() => void handlePlayContinuousList(readerItems, selectedCategoryMeta.label)}
                  disabled={readerItems.length === 0}
                  className="min-h-11 px-3.5 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  {audioSnap.active && audioSnap.mode === 'category' && audioSnap.playing ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>إيقاف مؤقت</span>
                    </>
                  ) : (
                    <>
                      <Headphones className="w-3.5 h-3.5" />
                      <span>استماع للقسم</span>
                    </>
                  )}
                </button>

                {categoryOfflineReadiness?.isReady ? (
                  <span className="inline-flex min-h-11 items-center gap-1.5 px-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>محفوظ دون نت</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isDownloadingOfflineScope !== null}
                    onClick={() => void handlePrepareOfflineAudio('category')}
                    className="min-h-11 px-3 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-border-gold)] text-xs font-bold text-[var(--wird-text)] flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 transition-colors"
                  >
                    {isDownloadingOfflineScope === 'category' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>
                          جارٍ الحفظ
                          {offlineDownloadProgress ? ` (${offlineDownloadProgress.completed}/${offlineDownloadProgress.total})` : '…'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
                        <span>حفظ بدون نت</span>
                      </>
                    )}
                  </button>
                )}

                <select
                  aria-label="التبديل بين أقسام الأذكار"
                  value={selectedCategory}
                  onChange={e => handleOpenCategory(e.target.value as AdhkarCategory)}
                  className="min-h-11 min-w-0 max-w-full sm:max-w-[180px] px-2.5 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-xs font-bold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
                >
                  {ADHKAR_CATEGORIES.map(cat => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>

                <span className="text-xs font-bold tabular-nums text-[var(--wird-primary)] dark:text-[var(--wird-accent)] px-1 whitespace-nowrap">
                  <span className="font-mono">
                    {selectedCategorySummary.completedItems}/{selectedCategorySummary.totalItems}
                  </span>{' '}
                  (<span className="font-mono">{selectedCategorySummary.percent}%</span>)
                </span>

                <button
                  type="button"
                  aria-expanded={showDisplaySettingsMenu}
                  onClick={() => setShowDisplaySettingsMenu(prev => !prev)}
                  className={`min-h-11 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    showDisplaySettingsMenu
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                      : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-accent)]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>إعدادات العرض</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showDisplaySettingsMenu ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </div>

            {/* Slim Category Progress Bar */}
            <div
              role="progressbar"
              aria-label={`تقدم ${selectedCategoryMeta.label}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={selectedCategorySummary.percent}
              className="w-full h-1.5 rounded-full bg-[var(--wird-surface-muted)] overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  selectedCategorySummary.isComplete
                    ? 'bg-emerald-600 dark:bg-emerald-400'
                    : 'bg-[var(--wird-primary)] dark:bg-[var(--wird-accent)]'
                }`}
                style={{ width: `${selectedCategorySummary.percent}%` }}
              />
            </div>

            {selectedCategorySheikhOptions.length > 0 && (
              <RealSheikhAudioDeck
                testId="adhkar-category-sheikh-deck"
                sectionLabelAr={`الاستماع المتواصل لـ ${selectedCategoryMeta.label} بصوت حقيقي`}
                selectAriaLabel="اختيار صوت الشيخ للأذكار"
                options={selectedCategorySheikhOptions}
                selectedSheikhId={selectedAdhkarSheikhId}
                onSelectSheikh={handleSelectAdhkarSheikh}
                isPlayingThis={
                  audioSnap.active &&
                  audioSnap.mode === 'sheikh_full' &&
                  audioSnap.currentItemId?.startsWith(`sheikh:${selectedCategory}:`) === true &&
                  audioSnap.playing
                }
                isPausedThis={
                  audioSnap.active &&
                  audioSnap.mode === 'sheikh_full' &&
                  audioSnap.currentItemId?.startsWith(`sheikh:${selectedCategory}:`) === true &&
                  audioSnap.paused
                }
                isLoadingThis={
                  audioSnap.active &&
                  audioSnap.mode === 'sheikh_full' &&
                  audioSnap.currentItemId?.startsWith(`sheikh:${selectedCategory}:`) === true &&
                  audioSnap.loading
                }
                onPlayOrToggleMp3={opt => void handlePlayOrToggleSheikhFullOption(selectedCategory, opt)}
                onStopMp3={stopAdhkarAudio}
                onToast={onToast}
              />
            )}

            {renderActiveAudioStrip()}

            {/* Collapsible Display Settings, Search, Reciter & Reset */}
            {renderDisplaySettingsDropdown(
              readerHasQuranItems,
              () => {
                setStore(resetAdhkarCategoryCounts(selectedCategory, todayStr));
                onToast?.(`تمت إعادة ضبط عدّاد «${selectedCategoryMeta.label}» لليوم.`, 'info');
              },
              selectedCategorySummary.totalItems > 8
                ? {
                    label: `البحث داخل ${selectedCategoryMeta.label}`,
                    placeholder: `ابحث داخل ${selectedCategoryMeta.label}...`
                  }
                : undefined
            )}
          </div>

          {/* Interactive Countdown Cards List */}
          <div className="space-y-4">
            {readerItems.map((item, idx) => renderItemCard(item, idx, readerItems, selectedCategory))}

            {readerItems.length === 0 && (
              <div className="wird-card p-10 text-center space-y-2">
                <SlidersHorizontal className="w-7 h-7 text-[var(--wird-accent)] mx-auto" />
                <h4 className="text-base font-bold text-[var(--wird-text)]">
                  لا توجد أذكار مطابقة للبحث داخل هذا القسم
                </h4>
                <button
                  type="button"
                  onClick={() => setReaderSearchQuery('')}
                  className="text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:underline"
                >
                  عرض جميع أذكار القسم
                </button>
              </div>
            )}
          </div>

          {/* Completion Banner at bottom of Reader */}
          {selectedCategorySummary.isComplete && (
            <div className="wird-card p-6 text-center space-y-3 border-emerald-600/35 dark:border-emerald-400/35">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <h4 className="text-lg font-bold font-quran text-[var(--wird-text)]">
                تقبّل الله منك — أتممت {selectedCategoryMeta.label} بالكامل
              </h4>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    stopAdhkarAudio();
                    setSelectedCategory(null);
                  }}
                  className="min-h-11 px-5 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-xs font-bold whitespace-nowrap"
                >
                  العودة إلى فهرس الأقسام
                </button>
                <button
                  type="button"
                  onClick={() => setStore(resetAdhkarCategoryCounts(selectedCategory, todayStr))}
                  className="min-h-11 px-4 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-xs font-bold text-[var(--wird-text)] whitespace-nowrap"
                >
                  قراءة القسم مجدداً
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3D. DIRECTORY HUB VIEW (Adhkar Tab or Duas Tab when no specific category is open) */}
      {(activeTab === 'adhkar' || activeTab === 'duas') && !selectedCategory && (
        <div className="space-y-6">
          {/* Global Encyclopedia Search + Offline Audio Readiness Bar */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--wird-muted)] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="البحث الشامل في موسوعة الأذكار والأدعية"
                value={hubSearchQuery}
                onChange={e => setHubSearchQuery(e.target.value)}
                placeholder="ابحث في جميع الأذكار والأدعية والأقسام (مثل: السفر، المطر، الاستخارة، الكرب، آية الكرسي)..."
                className="w-full min-h-12 pr-11 pl-10 py-2.5 rounded-2xl bg-[var(--wird-surface)] border border-[var(--wird-border)] text-sm text-[var(--wird-text)] shadow-2xs focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
              />
              {hubSearchQuery && (
                <button
                  type="button"
                  aria-label="مسح البحث الشامل"
                  onClick={() => setHubSearchQuery('')}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 min-h-9 min-w-9 flex items-center justify-center text-[var(--wird-muted)] hover:text-[var(--wird-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {hubSheikhOptions.length > 0 && (
              <div className="space-y-2.5">
                <RealSheikhAudioDeck
                  testId="adhkar-hub-sheikh-deck"
                  sectionLabelAr={`الاستماع الفوري لـ ${ADHKAR_CATEGORIES.find(c => c.id === hubRecommendedSheikhCategory)?.label || 'أذكار الصباح'} بصوت مشايخ حقيقيين`}
                  selectAriaLabel="اختيار صوت الشيخ للأذكار"
                  options={hubSheikhOptions}
                  selectedSheikhId={selectedAdhkarSheikhId}
                  onSelectSheikh={handleSelectAdhkarSheikh}
                  isPlayingThis={
                    audioSnap.active &&
                    audioSnap.mode === 'sheikh_full' &&
                    audioSnap.currentItemId?.startsWith(`sheikh:${hubRecommendedSheikhCategory}:`) === true &&
                    audioSnap.playing
                  }
                  isPausedThis={
                    audioSnap.active &&
                    audioSnap.mode === 'sheikh_full' &&
                    audioSnap.currentItemId?.startsWith(`sheikh:${hubRecommendedSheikhCategory}:`) === true &&
                    audioSnap.paused
                  }
                  isLoadingThis={
                    audioSnap.active &&
                    audioSnap.mode === 'sheikh_full' &&
                    audioSnap.currentItemId?.startsWith(`sheikh:${hubRecommendedSheikhCategory}:`) === true &&
                    audioSnap.loading
                  }
                  onPlayOrToggleMp3={opt => void handlePlayOrToggleSheikhFullOption(hubRecommendedSheikhCategory, opt)}
                  onStopMp3={stopAdhkarAudio}
                  onToast={onToast}
                />
                {renderActiveAudioStrip()}
              </div>
            )}

            <div className="wird-card rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--wird-text)]">
                  <Headphones className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
                  <span>أصوات مشايخ حقيقيين للأذكار والآيات مع الحفظ دون إنترنت</span>
                </div>
                <p className="text-[11px] text-[var(--wird-muted)] leading-relaxed">
                  {allAdhkarOfflineReadiness?.isReady
                    ? 'تم حفظ جميع تسجيلات حصن المسلم بصوت الشيخ حمد الدريهم والآيات القرآنية على جهازك للعمل دون إنترنت.'
                    : `تسجيلات حقيقية بصوت المشايخ — المحفوظ دون إنترنت: ${allAdhkarOfflineReadiness?.totalCached ?? 0} / ${allAdhkarOfflineReadiness?.totalItems ?? 0} مقطعاً.`}
                </p>
              </div>

              {allAdhkarOfflineReadiness?.isReady ? (
                <span className="inline-flex min-h-10 items-center gap-1.5 px-3 text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>جاهز بالكامل دون إنترنت</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isDownloadingOfflineScope !== null}
                  onClick={() => void handlePrepareOfflineAudio('all')}
                  className="min-h-11 px-4 py-2 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50 shrink-0 transition-colors"
                >
                  {isDownloadingOfflineScope === 'all' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        جارٍ التجهيز
                        {offlineDownloadProgress ? ` (${offlineDownloadProgress.completed}/${offlineDownloadProgress.total})` : '…'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>تجهيز صوتيات الأذكار دون إنترنت</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Search Results Mode */}
          {hubSearchResults ? (
            <div className="space-y-6">
              {hubSearchResults.matchingCategories.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-sm font-bold text-[var(--wird-text)]">
                    الأقسام المطابقة ({hubSearchResults.matchingCategories.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {hubSearchResults.matchingCategories.map(renderCategoryCard)}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <h3 className="text-sm font-bold text-[var(--wird-text)]">
                  الأذكار والأدعية المطابقة ({hubSearchResults.matchingItems.length})
                </h3>
                {hubSearchResults.matchingItems.length > 0 ? (
                  <div className="space-y-4">
                    {hubSearchResults.matchingItems.map((item, idx) =>
                      renderItemCard(item, idx, hubSearchResults.matchingItems)
                    )}
                  </div>
                ) : (
                  <div className="wird-card p-8 text-center text-xs text-[var(--wird-muted)]">
                    لم يتم العثور على أذكار مطابقة لعبارة البحث «{hubSearchQuery}».
                  </div>
                )}
              </section>
            </div>
          ) : activeTab === 'adhkar' ? (
            /* Adhkar Directory: Daily Fixed Adhkar (6) + Hisn al-Muslim Occasions (9) */
            <div className="space-y-8">
              <section aria-labelledby="daily-adhkar-group-heading" className="space-y-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3
                      id="daily-adhkar-group-heading"
                      className="text-lg font-bold font-quran text-[var(--wird-text)]"
                    >
                      الأذكار اليومية الثابتة
                    </h3>
                    <p className="text-xs text-[var(--wird-muted)]">
                      أوراد اليوم والليلة الأساسية التي يلازمها المسلم كل يوم
                    </p>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[var(--wird-muted)]">
                    <span className="font-mono">{dailyCategories.length}</span> أقسام
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {dailyCategories.map(renderCategoryCard)}
                </div>
              </section>

              <section aria-labelledby="occasion-adhkar-group-heading" className="space-y-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3
                      id="occasion-adhkar-group-heading"
                      className="text-lg font-bold font-quran text-[var(--wird-text)]"
                    >
                      أذكار المناسبات والأحوال (حصن المسلم)
                    </h3>
                    <p className="text-xs text-[var(--wird-muted)]">
                      الأذكار المأثورة للوضوء والأذان والمسجد والمنزل والطعام والسفر والكرب والمطر والعيادة والمجالس
                    </p>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[var(--wird-muted)]">
                    <span className="font-mono">{occasionCategories.length}</span> أقسام
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {occasionCategories.map(renderCategoryCard)}
                </div>
              </section>
            </div>
          ) : (
            /* Duas Directory: Quranic, Prophetic & Istikhara/Rizq/Salawat (3) */
            <section aria-labelledby="duas-group-heading" className="space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3
                    id="duas-group-heading"
                    className="text-lg font-bold font-quran text-[var(--wird-text)]"
                  >
                    مكتبة الأدعية القرآنية والنبوية المأثورة
                  </h3>
                  <p className="text-xs text-[var(--wird-muted)]">
                    جوامع الدعاء من كتاب الله وسنة نبيه ﷺ مع التلاوة الصوتية للآيات القرآنية
                  </p>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[var(--wird-muted)]">
                  <span className="font-mono">{duaCategories.length}</span> أقسام
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {duaCategories.map(renderCategoryCard)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
