import React, { useEffect, useState, useRef } from 'react';
import {
  Settings,
  User,
  Volume2,
  Moon,
  Sun,
  RotateCcw,
  Save,
  Check,
  ShieldAlert,
  Download,
  Upload,
  Database,
  AlertTriangle,
  LogOut,
  CheckCircle2,
  KeyRound,
  Shield,
  Cloud,
  CloudCheck,
  CloudOff,
  CloudAlert,
  RefreshCw,
  Palette,
  Pause,
  Play,
  Trash2,
  X,
  HardDrive,
  CheckCircle
} from 'lucide-react';
import { UserProfile, ReciterId } from '../../types/quran';
import { ALL_SURAHS } from '../../data/quranMeta';
import { RECITERS, resolveApprovedOfflineReciterId } from '../../services/audioService';
import { FALLBACK_QURAN_RECITERS } from '../../services/ruqyahAudioService';
import {
  buildJuzAudioRanges,
  estimateAudioDownloadBytes,
  extractEnginePlanAudioRanges,
  offlineQuranAudioLibrary,
  type OfflineAudioJob,
  type OfflineAudioJobScopeKind,
  type OfflineAudioLibraryStats,
  type QuotaPreflightResult
} from '../../services/offlineQuranAudioLibrary';
import { type EngineGeneratedPlan } from '../../services/planningEngine';
import { StorageService } from '../../services/storageService';
import { useAuth } from '../../context/AuthContext';
import { useCloudSync } from '../../hooks/useCloudSync';
import { LocalSyncOutbox } from '../../services/localSyncOutbox';
import type { ConflictResolutionIntent, RemoteProjectionConflict } from '../../services/indexedDbSyncJournal';
import {
  cancelPreparedProjectionConflictResolution,
  resolveProjectionConflictUsingLocal,
  resolveProjectionConflictUsingRemote
} from '../../services/syncConflictResolutionService';
import { containsUnsafeFullSnapshotProjection } from '../../services/syncConflictSafety';
import { getLocalDateString } from '../../services/unifiedPortionService';
import { importBackupFile } from '../../services/backupPersistence';
import { loadDemoDataJournaled } from '../../services/demoDataPersistence';
import {
  getWirdOfflinePackageStatus,
  prepareWirdForOffline,
  type OfflinePackageStatus,
  type OfflinePreparationProgress
} from '../../services/offlinePreparationService';
import {
  getOfflineStorageStatus,
  requestOfflineStoragePersistence,
  type OfflineStorageStatus
} from '../../services/offlineStorageService';
import {
  ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT,
  ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT,
  collectAllAdhkarAndRuqyahOfflineTargets,
  getAdhkarRuqyahOfflineReadiness,
  getSavedAdhkarSheikhId,
  getSavedRuqyahSheikhId,
  prepareAdhkarRuqyahScopeOffline,
  saveAdhkarSheikhId,
  saveRuqyahSheikhId,
  type OfflineAudioPrepareProgress,
  type OfflineAudioReadiness
} from '../../services/adhkarRuqyahAudioService';
import {
  REAL_ADHKAR_SHEIKH_VOICES,
  REAL_RUQYAH_SHEIKH_VOICES,
  type RealAdhkarSheikhId,
  type RealRuqyahSheikhId
} from '../../data/adhkarRuqyahSheikhAudio';
import { PWAInstallAction } from '../shared/OfflineStatusControls';
import { WirdAvatar } from '../brand/WirdAvatar';
import { AppearanceSelectorPanel } from '../ui/AppearanceSelectorPanel';
import { PersonalCloudVaultPanel } from './PersonalCloudVaultPanel';
import {
  DEFAULT_APPEARANCE_MODE,
  loadThemePreferences,
  resetThemePreferences,
  saveThemePreferences,
  type WirdAppearanceMode,
  type WirdThemePreferences
} from '../../services/themePreferences';
import {
  SETTINGS_TABS_ORDERED,
  type SettingsTabId
} from '../../services/mushafLayoutGeometry';

function formatConflictSnapshotValue(value: string | null): string {
  if (value === null) return 'null';
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

function formatBytesLabel(bytes: number): string {
  if (bytes <= 0) return '0 ك.ب';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

interface SettingsViewProps {
  profile: UserProfile;
  enginePlans?: EngineGeneratedPlan[];
  isStandalone?: boolean;
  hasInstallPrompt?: boolean;
  onInstallPwa?: () => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onSaveProfile: (profile: UserProfile) => Promise<boolean>;
  onResetAllData: () => Promise<boolean>;
  onBackupImported?: () => void;
  onOpenShowcase?: () => void;
  onToast?: (message: string, type?: 'success' | 'warn' | 'error' | 'info') => void;
  themePreferences?: WirdThemePreferences;
  onUpdateThemePreferences?: (partial: Partial<Omit<WirdThemePreferences, 'schemaVersion'>>) => void;
  onSetAppearanceMode?: (mode: WirdAppearanceMode) => void;
  onResetAppearance?: () => void;
}

const SETTINGS_TAB_ICONS: Record<SettingsTabId, React.ComponentType<{ className?: string }>> = {
  account: User,
  offline: Download,
  sync: Cloud,
  appearance: Palette
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  enginePlans = [],
  isStandalone = false,
  hasInstallPrompt = false,
  onInstallPwa,
  onUpdateProfile,
  onSaveProfile,
  onResetAllData,
  onBackupImported,
  onToast,
  themePreferences,
  onUpdateThemePreferences,
  onSetAppearanceMode,
  onResetAppearance
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabId>('account');
  const [formData, setFormData] = useState<UserProfile>(profile);
  const [localThemePrefs, setLocalThemePrefs] = useState<WirdThemePreferences>(() =>
    themePreferences ?? loadThemePreferences()
  );

  const effectiveThemePrefs = themePreferences ?? localThemePrefs;
  const effectiveAppearanceMode: WirdAppearanceMode =
    profile.theme === 'dark' ? 'dark' : 'light';

  const handleUpdateThemePrefs = (
    partial: Partial<Omit<WirdThemePreferences, 'schemaVersion'>>
  ) => {
    if (onUpdateThemePreferences) {
      onUpdateThemePreferences(partial);
    } else {
      setLocalThemePrefs(saveThemePreferences(partial));
    }
  };

  const handleImmediateAppearanceMode = (nextMode: WirdAppearanceMode) => {
    setFormData(prev => ({ ...prev, theme: nextMode }));
    if (onSetAppearanceMode) {
      onSetAppearanceMode(nextMode);
    } else {
      void onSaveProfile({ ...profile, theme: nextMode });
    }
  };

  const handleResetAppearanceSettings = () => {
    if (onResetAppearance) {
      onResetAppearance();
    } else {
      setLocalThemePrefs(resetThemePreferences());
      handleImmediateAppearanceMode(DEFAULT_APPEARANCE_MODE);
    }
  };

  useEffect(() => {
    setFormData(profile);
  }, [profile]);

  const [isSaved, setIsSaved] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showDemoConfirm, setShowDemoConfirm] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resetDialogRef = useRef<HTMLDivElement | null>(null);
  const resetCancelRef = useRef<HTMLButtonElement | null>(null);
  const resetTriggerRef = useRef<HTMLButtonElement | null>(null);
  const isResettingRef = useRef(false);
  const savedTimerRef = useRef<number | null>(null);

  const [adhkarSheikhId, setAdhkarSheikhId] = useState<RealAdhkarSheikhId>(() => getSavedAdhkarSheikhId());
  const [ruqyahSheikhId, setRuqyahSheikhId] = useState<RealRuqyahSheikhId>(() => getSavedRuqyahSheikhId());

  useEffect(() => {
    const syncSheikhs = () => {
      setAdhkarSheikhId(getSavedAdhkarSheikhId());
      setRuqyahSheikhId(getSavedRuqyahSheikhId());
    };
    window.addEventListener(ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT, syncSheikhs);
    return () => {
      window.removeEventListener(ADHKAR_RUQYAH_SHEIKH_CHANGED_EVENT, syncSheikhs);
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!showResetConfirm) return;

    const dialog = resetDialogRef.current;
    const initialFocus = resetCancelRef.current;
    const trigger = resetTriggerRef.current;
    initialFocus?.focus();

    const handleDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!isResettingRef.current) setShowResetConfirm(false);
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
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
      trigger?.focus();
    };
  }, [showResetConfirm]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await onSaveProfile(formData))) return;
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    setIsSaved(true);
    onToast?.('تم حفظ التعديلات وإعدادات الملف الشخصي بنجاح', 'success');
    savedTimerRef.current = window.setTimeout(() => {
      setIsSaved(false);
      savedTimerRef.current = null;
    }, 2500);
  };

  const handleConfirmReset = async () => {
    if (isResettingRef.current) return;
    isResettingRef.current = true;
    setIsResetting(true);
    try {
      const resetSucceeded = await onResetAllData();
      setFormData(StorageService.getProfile());
      if (!resetSucceeded) {
        onToast?.('تعذر تأكيد إعادة الضبط؛ لم نغلق نافذة التأكيد ولم نعلن نجاح العملية.', 'error');
        return;
      }
      setShowResetConfirm(false);
      onToast?.('تمت إعادة ضبط البيانات وحفظها في سجل الاستعادة بنجاح', 'info');
    } finally {
      isResettingRef.current = false;
      setIsResetting(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const backupJson = await StorageService.exportFullBackupVerified();
      const blob = new Blob([backupJson], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wird-quran-backup-${getLocalDateString()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast?.('تم تصدير ملف النسخة الاحتياطية بنجاح (ملف نصي JSON غير مشفر)', 'success');
    } catch (error) {
      onToast?.(
        error instanceof Error ? error.message : 'تعذر تصدير النسخة الاحتياطية الموثقة.',
        'error'
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file || isImporting) return;

    setIsImporting(true);
    try {
      const result = await importBackupFile(file);
      if (result.success) {
        const updated = StorageService.getProfile();
        setFormData(updated);
        onUpdateProfile(updated);
        onBackupImported?.();
        onToast?.(result.message, 'success');
      } else {
        if (result.recoveredPriorEvents) onBackupImported?.();
        onToast?.(`فشل استيراد النسخة: ${result.message}`, 'error');
      }
    } catch (error) {
      onToast?.(
        `فشل استيراد النسخة: ${error instanceof Error ? error.message : 'خطأ غير متوقع'}`,
        'error'
      );
    } finally {
      setIsImporting(false);
      input.value = '';
    }
  };

  const { user, isGuest, isEmailVerified, logout } = useAuth();
  const {
    status: syncStatus,
    pendingCount,
    remoteInboxPendingCount,
    remoteProjectionBlockReason,
    remoteProjectionBlockedAtSequence,
    projectionConflictCount,
    latestProjectionConflict,
    lastSyncAtMs,
    isOnline,
    realtimeConnected,
    errorMessage: syncErrorMessage,
    triggerSync,
    reconcileStuckOperations
  } = useCloudSync();

  const [isReconcilingStuckOps, setIsReconcilingStuckOps] = useState(false);
  const [conflictDetails, setConflictDetails] = useState<RemoteProjectionConflict[]>([]);
  const [conflictIntents, setConflictIntents] = useState<
    Record<string, ConflictResolutionIntent | null>
  >({});
  const [confirmRemoteConflictId, setConfirmRemoteConflictId] = useState<string | null>(null);
  const [confirmLocalConflictId, setConfirmLocalConflictId] = useState<string | null>(null);
  const [resolvingConflictId, setResolvingConflictId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!user?.uid || isGuest || StorageService.getStorageScope() !== 'user:' + user.uid) {
      setConflictDetails([]);
      return () => {
        active = false;
      };
    }
    void LocalSyncOutbox.listProjectionConflicts(20)
      .then(async records => {
        const intentEntries = await Promise.all(
          records.map(
            async conflict =>
              [
                conflict.event.eventId,
                await LocalSyncOutbox.getConflictResolutionIntent(conflict.event.eventId)
              ] as const
          )
        );
        if (active) {
          setConflictDetails(records);
          setConflictIntents(Object.fromEntries(intentEntries));
        }
      })
      .catch(() => {
        if (active) {
          setConflictDetails([]);
          setConflictIntents({});
        }
      });
    return () => {
      active = false;
    };
  }, [user?.uid, isGuest, projectionConflictCount, latestProjectionConflict?.eventId]);

  const handleUseRemoteConflict = async (eventId: string) => {
    if (resolvingConflictId) return;
    setResolvingConflictId(eventId);
    try {
      const result = await resolveProjectionConflictUsingRemote(eventId);
      setConflictDetails(previous => previous.filter(item => item.event.eventId !== eventId));
      setConflictIntents(previous => ({ ...previous, [eventId]: null }));
      setConfirmRemoteConflictId(null);
      setConfirmLocalConflictId(null);
      onUpdateProfile(StorageService.getProfile());
      onBackupImported?.();
      onToast?.(
        `تم تطبيق أحدث نسخة سحابية للتعارض ${eventId}. حُفظت أدلة التعديلات المحلية في الأرشيف قبل استبعادها من صندوق الرفع (${result.archivedMutationCount} عملية مؤرشفة).`,
        'success'
      );
      void triggerSync();
    } catch (error) {
      const intent = await LocalSyncOutbox.getConflictResolutionIntent(eventId).catch(() => null);
      setConflictIntents(previous => ({ ...previous, [eventId]: intent }));
      onToast?.(
        error instanceof Error ? error.message : 'تعذر اعتماد النسخة السحابية؛ بقيت الأدلة محفوظة.',
        'error'
      );
    } finally {
      setResolvingConflictId(null);
    }
  };

  const handleKeepLocalConflict = async (eventId: string) => {
    if (resolvingConflictId) return;
    setResolvingConflictId(eventId);
    try {
      const result = await resolveProjectionConflictUsingLocal(eventId);
      setConflictDetails(previous => previous.filter(item => item.event.eventId !== eventId));
      setConflictIntents(previous => ({ ...previous, [eventId]: null }));
      setConfirmLocalConflictId(null);
      setConfirmRemoteConflictId(null);
      onToast?.(
        `تم اعتماد النسخة المحلية للتعارض ${eventId} وتجهيز عملية جديدة على الإصدار السحابي ${result.revision}. حُفظت ${result.archivedMutationCount} عملية قديمة في الأرشيف، والعملية الجديدة بانتظار تأكيد الرفع.`,
        'success'
      );
      void triggerSync();
    } catch (error) {
      const intent = await LocalSyncOutbox.getConflictResolutionIntent(eventId).catch(() => null);
      setConflictIntents(previous => ({ ...previous, [eventId]: intent }));
      onToast?.(
        error instanceof Error
          ? error.message
          : 'تعذر تجهيز إعادة نشر النسخة المحلية؛ بقيت الأدلة محفوظة.',
        'error'
      );
    } finally {
      setResolvingConflictId(null);
    }
  };

  const handleCancelPreparedConflict = async (eventId: string) => {
    const intent = conflictIntents[eventId];
    if (!intent || resolvingConflictId) return;
    setResolvingConflictId(eventId);
    try {
      const cancelled = await cancelPreparedProjectionConflictResolution(eventId, intent.decisionId);
      if (cancelled) {
        setConflictIntents(previous => ({ ...previous, [eventId]: null }));
        setConfirmRemoteConflictId(null);
        setConfirmLocalConflictId(null);
        onToast?.('تم إلغاء القرار غير المنفذ فقط؛ لم تُحذف أدلة التعارض أو العمليات المحلية.', 'info');
        void triggerSync();
      }
    } catch (error) {
      onToast?.(error instanceof Error ? error.message : 'تعذر إلغاء القرار المحفوظ.', 'error');
    } finally {
      setResolvingConflictId(null);
    }
  };

  const projectionBlockMessages: Record<string, string> = {
    projection_disabled: 'استقبال الأحداث غير مفعّل بعد؛ نحتفظ بها دون تطبيقها.',
    legacy_remote_state: 'توجد بيانات سحابية قديمة تحتاج إلى مصالحة آمنة.',
    events_pending: 'توجد أحداث سحابية أخرى بانتظار التطبيق.',
    import_failed: 'تعذر استيراد الأحداث أو التحقق منها؛ لم نحرك المؤشرات.',
    blocked_pending_local: 'هناك تغييرات محلية معلقة في مجموعة البيانات نفسها.',
    blocked_base_revision: 'الإصدار المحلي لا يطابق الإصدار السابق للحدث السحابي.',
    blocked_tombstone: 'حدث حذف ينتظر سياسة حذف آمنة.',
    projection_failed: 'تعذر تطبيق الحدث محليًا؛ احتفظنا به لإعادة المحاولة.'
  };
  const projectionBlockMessage = remoteProjectionBlockReason
    ? projectionBlockMessages[remoteProjectionBlockReason] || 'تطبيق الأحداث السحابية متوقف بأمان.'
    : null;

  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [isPreparingOffline, setIsPreparingOffline] = useState(false);
  const [offlineProgress, setOfflineProgress] = useState<OfflinePreparationProgress | null>(null);
  const [offlinePackageStatus, setOfflinePackageStatus] = useState<OfflinePackageStatus | null>(null);
  const [isCheckingOfflineStatus, setIsCheckingOfflineStatus] = useState(false);
  const [offlineStorageStatus, setOfflineStorageStatus] = useState<OfflineStorageStatus | null>(null);

  // Offline Audio Library State
  const profileApprovedReciter = resolveApprovedOfflineReciterId(profile.preferredReciter);
  const [audioDownloadReciter, setAudioDownloadReciter] = useState<string>(
    () => profileApprovedReciter || FALLBACK_QURAN_RECITERS[0].id
  );
  const [audioScopeKind, setAudioScopeKind] = useState<OfflineAudioJobScopeKind>('surah');
  const [audioSurahNumber, setAudioSurahNumber] = useState<number>(67);
  const [audioJuzNumber, setAudioJuzNumber] = useState<number>(30);
  const [audioPlanId, setAudioPlanId] = useState<string>(() => enginePlans[0]?.id || '');
  const [audioJobs, setAudioJobs] = useState<OfflineAudioJob[]>([]);
  const [audioLibraryStats, setAudioLibraryStats] = useState<OfflineAudioLibraryStats>({
    jobCount: 0,
    availableFilesCount: 0,
    totalBytes: 0
  });
  const [audioQuotaPreflight, setAudioQuotaPreflight] = useState<QuotaPreflightResult | null>(null);
  const [isEnqueuingAudioJob, setIsEnqueuingAudioJob] = useState(false);

  // Adhkar & Ruqyah Full Offline Audio State
  const [adhkarRuqyahReadiness, setAdhkarRuqyahReadiness] = useState<OfflineAudioReadiness | null>(null);
  const [isPreparingAdhkarRuqyahOffline, setIsPreparingAdhkarRuqyahOffline] = useState(false);
  const [adhkarRuqyahOfflineProgress, setAdhkarRuqyahOfflineProgress] =
    useState<OfflineAudioPrepareProgress | null>(null);

  const selectedAudioPlan = enginePlans.find(p => p.id === audioPlanId) || enginePlans[0] || null;
  const targetAudioPayload = (() => {
    if (audioScopeKind === 'range') {
      const ranges = ALL_SURAHS.map(s => ({
        surahNumber: s.number,
        startAyah: 1,
        endAyah: s.versesCount
      }));
      return { ranges, totalAyahs: 6236, labelAr: 'القرآن الكريم كاملاً (114 سورة)' };
    }
    if (audioScopeKind === 'juz') {
      const ranges = buildJuzAudioRanges(audioJuzNumber);
      const totalAyahs = ranges.reduce((s, r) => s + (r.endAyah - r.startAyah + 1), 0);
      return { ranges, totalAyahs, labelAr: `الجزء ${audioJuzNumber}` };
    }
    if (audioScopeKind === 'plan' && selectedAudioPlan) {
      const ranges = extractEnginePlanAudioRanges(selectedAudioPlan);
      const totalAyahs = ranges.reduce((s, r) => s + (r.endAyah - r.startAyah + 1), 0);
      return { ranges, totalAyahs, labelAr: `خطة: ${selectedAudioPlan.title}` };
    }
    const meta = ALL_SURAHS[audioSurahNumber - 1] || ALL_SURAHS[66];
    return {
      ranges: [{ surahNumber: meta.number, startAyah: 1, endAyah: meta.versesCount }],
      totalAyahs: meta.versesCount,
      labelAr: `سورة ${meta.name}`
    };
  })();

  const refreshOfflineAudioState = async () => {
    try {
      const [jobs, stats] = await Promise.all([
        offlineQuranAudioLibrary.listJobs(),
        offlineQuranAudioLibrary.getStats()
      ]);
      setAudioJobs(jobs);
      setAudioLibraryStats(stats);
    } catch {
      // IndexedDB may be unavailable in restricted contexts
    }
  };

  useEffect(() => {
    let active = true;
    void offlineQuranAudioLibrary
      .reconcileLibrary()
      .catch(() => undefined)
      .then(() => {
        if (active) return refreshOfflineAudioState();
      });
    const unsubscribe = offlineQuranAudioLibrary.subscribe(() => {
      if (active) void refreshOfflineAudioState();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const refreshAdhkarRuqyahReadiness = async () => {
      try {
        const targets = collectAllAdhkarAndRuqyahOfflineTargets();
        const ready = await getAdhkarRuqyahOfflineReadiness(targets, audioDownloadReciter);
        if (active) setAdhkarRuqyahReadiness(ready);
      } catch {
        // ignore Cache Storage errors
      }
    };
    void refreshAdhkarRuqyahReadiness();
    const onChanged = () => void refreshAdhkarRuqyahReadiness();
    window.addEventListener(ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT, onChanged);
    const unsubAudio = offlineQuranAudioLibrary.subscribe(onChanged);
    return () => {
      active = false;
      window.removeEventListener(ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT, onChanged);
      unsubAudio();
    };
  }, [audioDownloadReciter]);

  const handlePrepareAllAdhkarRuqyahOffline = async () => {
    if (isPreparingAdhkarRuqyahOffline) return;
    setIsPreparingAdhkarRuqyahOffline(true);
    setAdhkarRuqyahOfflineProgress(null);
    try {
      const storageStatus = await requestOfflineStoragePersistence().catch(() => null);
      if (storageStatus) setOfflineStorageStatus(storageStatus);
      const targets = collectAllAdhkarAndRuqyahOfflineTargets();
      const result = await prepareAdhkarRuqyahScopeOffline({
        labelAr: 'جميع آيات وأدعية الأذكار والرقية الشرعية',
        targets,
        reciterId: audioDownloadReciter,
        onProgress: setAdhkarRuqyahOfflineProgress,
      });
      setAdhkarRuqyahReadiness(result.readiness);
      await refreshOfflineAudioState();
      if (result.readiness.isReady) {
        onToast?.('اكتمل تجهيز جميع صوتيات الأذكار والرقية الشرعية للعمل دون إنترنت 100%.', 'success');
      } else if (result.quranError) {
        onToast?.(result.quranError, 'warn');
      } else {
        onToast?.(
          `تم حفظ ${result.readiness.totalCached} من أصل ${result.readiness.totalItems} مقطعاً صوتياً للأذكار والرقية.`,
          'info'
        );
      }
    } catch (error) {
      onToast?.(
        error instanceof Error ? error.message : 'تعذر تجهيز صوتيات الأذكار والرقية دون إنترنت.',
        'error'
      );
    } finally {
      setIsPreparingAdhkarRuqyahOffline(false);
    }
  };

  useEffect(() => {
    let active = true;
    void offlineQuranAudioLibrary
      .preflightQuota(audioDownloadReciter, targetAudioPayload.totalAyahs)
      .then(result => {
        if (active) setAudioQuotaPreflight(result);
      })
      .catch(() => {
        if (active) setAudioQuotaPreflight(null);
      });
    return () => {
      active = false;
    };
  }, [audioDownloadReciter, targetAudioPayload.totalAyahs]);

  const handleStartOfflineAudioDownload = async () => {
    if (isEnqueuingAudioJob || targetAudioPayload.ranges.length === 0) return;
    setIsEnqueuingAudioJob(true);
    try {
      const storageStatus = await requestOfflineStoragePersistence().catch(() => null);
      if (storageStatus) setOfflineStorageStatus(storageStatus);
      const job = await offlineQuranAudioLibrary.enqueueDownloadJob({
        scopeKind: audioScopeKind,
        labelAr: targetAudioPayload.labelAr,
        reciterId: audioDownloadReciter,
        ranges: targetAudioPayload.ranges,
        autoStart: true
      });
      await refreshOfflineAudioState();
      onToast?.(`تمت جدولة تنزيل «${job.labelAr}» (${job.totalItems} آية) للاستماع دون إنترنت.`, 'success');
    } catch (error) {
      onToast?.(
        error instanceof Error ? error.message : 'تعذر بدء تحميل التلاوة للأوفلاين.',
        'error'
      );
    } finally {
      setIsEnqueuingAudioJob(false);
    }
  };

  const handlePrepareOffline = async () => {
    if (isPreparingOffline) return;
    setIsPreparingOffline(true);
    setOfflineProgress(null);
    try {
      const storageStatus = await requestOfflineStoragePersistence();
      setOfflineStorageStatus(storageStatus);
      const result = await prepareWirdForOffline(setOfflineProgress);
      const status = await getWirdOfflinePackageStatus();
      setOfflinePackageStatus(status);
      onToast?.(
        `اكتمل تنزيل ${result.completed} ملفًا. تم التحقق من حفظ ${status.cached} من أصل ${status.total} ملفًا برمجيًا. ${
          storageStatus.persisted
            ? 'حماية التخزين الدائم مفعّلة.'
            : 'قد يحذف المتصفح بعض الملفات عند ضغط المساحة؛ احتفظ بنسخة احتياطية من بياناتك.'
        }`,
        status.missing === 0 ? 'success' : 'info'
      );
    } catch (error) {
      onToast?.(
        error instanceof Error
          ? error.message
          : 'تعذر إكمال التجهيز المحلي؛ يمكنك إعادة المحاولة وسيُستكمل ما تم تنزيله.',
        'error'
      );
    } finally {
      setIsPreparingOffline(false);
    }
  };

  const handleCheckOfflineStatus = async () => {
    if (isCheckingOfflineStatus) return;
    setIsCheckingOfflineStatus(true);
    try {
      const [status, storageStatus] = await Promise.all([
        getWirdOfflinePackageStatus(),
        getOfflineStorageStatus()
      ]);
      setOfflineStorageStatus(storageStatus);
      setOfflinePackageStatus(status);
      onToast?.(
        status.missing === 0
          ? 'تم التحقق: جميع ملفات التطبيق المطلوبة للعمل دون إنترنت محفوظة على هذا الجهاز.'
          : `تم العثور على ${status.cached} ملفًا محفوظًا من أصل ${status.total}؛ ما زال ${status.missing} ملفًا يحتاج إلى تنزيل.`,
        status.missing === 0 ? 'success' : 'info'
      );
    } catch (error) {
      onToast?.(error instanceof Error ? error.message : 'تعذر فحص حالة الملفات المحلية.', 'error');
    } finally {
      setIsCheckingOfflineStatus(false);
    }
  };

  const handleManualSync = async () => {
    setIsManualSyncing(true);
    try {
      const ok = await triggerSync({ manual: true });
      if (ok) {
        setConflictDetails([]);
        setConflictIntents({});
        onToast?.('تمت المزامنة السحابية مع Cloud Firestore بنجاح', 'success');
      } else if (!isOnline) {
        onToast?.('الجهاز غير متصل بالإنترنت حالياً؛ التغييرات محفوظة محلياً.', 'info');
      } else if (!isEmailVerified && !isGuest && user) {
        onToast?.('يتطلب حفظ البيانات سحابياً تفعيل البريد الإلكتروني أولاً.', 'warn');
      }
    } finally {
      setIsManualSyncing(false);
    }
  };

  const handleSmartReconcileStuckOps = async () => {
    if (isReconcilingStuckOps || !user || isGuest || !isEmailVerified) return;
    setIsReconcilingStuckOps(true);
    try {
      const summary = await reconcileStuckOperations();
      if (summary.success) {
        setConflictDetails([]);
        setConflictIntents({});
        setConfirmRemoteConflictId(null);
        setConfirmLocalConflictId(null);
        const updated = StorageService.getProfile();
        setFormData(updated);
        onUpdateProfile(updated);
        onBackupImported?.();
        const totalCleared =
          summary.acknowledgedCount + summary.inboxAdvancedCount + summary.resolvedConflictCount;
        onToast?.(
          totalCleared > 0
            ? `تم دمج البيانات وحسم ${totalCleared} عملية عالقة/متعارضة بأمان دون فقد أي إضافة أو حذف.`
            : 'تم التحقق ومطابقة خزنة الحساب السحابية بالكامل؛ لا توجد عمليات عالقة.',
          'success'
        );
      } else if (!isOnline) {
        onToast?.('تأكد من الاتصال بالإنترنت لإتمام مصالحة العمليات العالقة.', 'warn');
      } else {
        onToast?.('تعذر إتمام المصالحة حالياً؛ بقيت جميع بياناتك محفوظة محلياً.', 'warn');
      }
    } catch (error) {
      onToast?.(
        error instanceof Error ? error.message : 'تعذر حسم العمليات العالقة حالياً.',
        'error'
      );
    } finally {
      setIsReconcilingStuckOps(false);
    }
  };

  const handleLoadDemoData = async () => {
    if (!import.meta.env.DEV) return;
    if (!isGuest && user) {
      setShowDemoConfirm(false);
      onToast?.('تحميل البيانات التجريبية مقتصر على وضع الزائر لحماية حسابك السحابي من التداخل.', 'warn');
      return;
    }
    await loadDemoDataJournaled();
    const updated = StorageService.getProfile();
    setFormData(updated);
    onUpdateProfile(updated);
    setShowDemoConfirm(false);
    onToast?.('تم تحميل البيانات التجريبية بنجاح (سجلات استعراضية للملك والنبأ)', 'info');
  };

  const handleImmediateQuranFontSize = (size: UserProfile['quranFontSize']) => {
    const updated = { ...formData, quranFontSize: size };
    setFormData(updated);
    void onSaveProfile(updated);
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Header + Ruqyah-Style Sub-Page Tab Bar (Ordered by Priority) */}
      <header className="wird-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-bold text-[var(--wird-text)] flex items-center gap-2 font-quran">
            <Settings className="w-5 h-5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
            <span>الإعدادات</span>
          </h2>
          <span className="text-[11px] font-medium text-[var(--wird-muted)]">
            {SETTINGS_TABS_ORDERED.find(t => t.id === activeTab)?.shortDescAr}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="أقسام الإعدادات"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
        >
          {SETTINGS_TABS_ORDERED.map(tab => {
            const Icon = SETTINGS_TAB_ICONS[tab.id];
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`settings-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`settings-panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-11 px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors wird-focus-ring ${
                  isSelected
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)] shadow-xs'
                    : 'bg-[var(--wird-surface-muted)] text-[var(--wird-text)] border-[var(--wird-border)] hover:border-[var(--wird-border-gold)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.labelAr}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* TAB 1 (DEFAULT — HIGHEST PRIORITY): Account, Profile & Recitation Preferences */}
      {activeTab === 'account' && (
      <section
        id="settings-panel-account"
        role="tabpanel"
        aria-labelledby="settings-tab-account"
        className="wird-card rounded-2xl p-5 sm:p-6 space-y-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wird-border)] pb-3">
          <div className="flex items-center gap-2 font-bold text-sm text-[var(--wird-text)]">
            <User className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
            <h3>الحساب والملف الشخصي وتفضيلات التلاوة</h3>
          </div>
          {isGuest || !user ? (
            <span className="text-xs text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] font-bold">
              نمط الزائر (محلي)
            </span>
          ) : isEmailVerified ? (
            <span className="text-xs text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-bold">
              حساب موثق
            </span>
          ) : (
            <span className="text-xs text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] font-bold">
              بانتظار تفعيل البريد
            </span>
          )}
        </div>

        {/* Account Status Strip */}
        {user && !isGuest ? (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[var(--wird-surface-muted)] p-4 rounded-xl border border-[var(--wird-border)]">
            <div className="flex items-center gap-3 min-w-0">
              <WirdAvatar size="md" shape="squircle" variant="primary" />
              <div className="space-y-1 min-w-0">
                <div className="font-bold text-[var(--wird-text)] flex items-center gap-2 font-mono truncate">
                  <span className="truncate">{user.email || user.displayName || 'مستخدم مسجل'}</span>
                  {isEmailVerified ? (
                    <span title="البريد الإلكتروني مفعل">
                      <CheckCircle2 className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
                    </span>
                  ) : (
                    <span className="text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] font-sans text-[11px] font-bold">
                      · غير مؤكد
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--wird-muted)]">
                  طريقة التسجيل:{' '}
                  {user.providerData.some(p => p.providerId === 'google.com')
                    ? 'Google OAuth'
                    : 'البريد الإلكتروني وكلمة المرور'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => logout()}
              className="min-h-11 px-3.5 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold rounded-xl border border-rose-200 dark:border-rose-800 transition-colors flex items-center gap-1.5 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[var(--wird-surface-muted)] p-4 rounded-xl border border-[var(--wird-border)]">
            <div className="flex items-center gap-3">
              <WirdAvatar size="md" shape="squircle" variant="monochrome" />
              <div className="space-y-1">
                <div className="font-bold text-[var(--wird-text)]">
                  أنت تستخدم المنصة حالياً بنمط الزائر
                </div>
                <p className="text-[11px] text-[var(--wird-muted)]">
                  جميع سجلاتك محفوظة محلياً على جهازك، ويمكنك تسجيل الدخول متى شئت لتفعيل المزامنة السحابية.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => logout()}
              className="min-h-11 px-4 py-2 bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 shrink-0 border border-[#C59B27]/40"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#E0A96D] dark:text-[var(--wird-accent-ink)]" />
              <span>تسجيل الدخول / حساب جديد</span>
            </button>
          </div>
        )}

        {/* Profile & Audio Recitation Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[var(--wird-text)] font-semibold mb-1.5">
                اسم الحافظ / الطالب:
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                className="w-full min-h-11 px-3 py-2 bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] rounded-xl text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[#C59B27]"
              />
            </div>

            <div>
              <label className="block text-[var(--wird-text)] font-semibold mb-1.5">
                البريد الإلكتروني (محلي):
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className="w-full min-h-11 px-3 py-2 bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] rounded-xl text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[#C59B27] font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-[var(--wird-text)] font-semibold mb-1.5">
              هدفك القرآني:
            </label>
            <input
              type="text"
              value={formData.memorizationGoal}
              onChange={e => setFormData({ ...formData, memorizationGoal: e.target.value })}
              placeholder="مثال: حفظ القرآن كاملاً بتدبر..."
              className="w-full min-h-11 px-3 py-2 bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] rounded-xl text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[#C59B27]"
            />
          </div>

          <div className="pt-3 border-t border-[var(--wird-border)] space-y-3">
            <div className="flex items-center gap-2 font-bold text-[var(--wird-text)]">
              <Volume2 className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              <span>تفضيلات التلاوة والاستماع</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-[var(--wird-text)] font-semibold">
                  القارئ المعتمد للتسميع:
                </label>
                <select
                  aria-label="القارئ المفضل للتسميع"
                  value={formData.preferredReciter}
                  onChange={e =>
                    setFormData({ ...formData, preferredReciter: e.target.value as ReciterId })
                  }
                  className="w-full min-h-11 px-3 py-2 bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] rounded-xl text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                >
                  {RECITERS.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[var(--wird-text)] font-semibold">
                  عدد مرات التكرار المستهدف للآية:
                </label>
                <select
                  aria-label="عدد مرات تكرار الآية المستهدف"
                  value={formData.repetitionTarget}
                  onChange={e =>
                    setFormData({ ...formData, repetitionTarget: Number(e.target.value) })
                  }
                  className="w-full min-h-11 px-3 py-2 bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] rounded-xl text-[var(--wird-text)] font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
                >
                  <option value="5">5 مرات (سريع)</option>
                  <option value="10">10 مرات (موصى به للرسوخ)</option>
                  <option value="15">15 مرة (متقن جداً)</option>
                  <option value="20">20 مرة (طريقة الشناقطة)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[var(--wird-border)]">
            <button
              type="submit"
              className="flex min-h-11 items-center gap-2 px-6 py-2.5 bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] rounded-xl text-xs font-bold shadow-xs transition-colors"
            >
              {isSaved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              <span>{isSaved ? 'تم حفظ التغييرات بنجاح!' : 'حفظ التعديلات'}</span>
            </button>
          </div>
        </form>
      </section>
      )}

      {/* TAB 2: Offline Readiness & Audio Library Manager */}
      {activeTab === 'offline' && (
      <section
        id="settings-panel-offline"
        role="tabpanel"
        aria-labelledby="settings-tab-offline"
        className="wird-card rounded-2xl p-5 sm:p-6 space-y-5 text-xs"
      >
        <div className="flex items-center gap-2 border-b border-[var(--wird-border)] pb-3">
          <Download className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
          <h3 className="font-bold text-sm text-[var(--wird-text)]">
            التجهيز للعمل دون إنترنت
          </h3>
        </div>

        <p className="text-[var(--wird-text)] leading-6">
          احفظ ملفات الشاشات والبيانات المحلية على هذا الجهاز لتعمل الأقسام التي لم تفتحها من قبل دون اتصال. التنزيل اختياري ويمكن استكماله في أي وقت.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] p-3.5 space-y-1.5">
            <div className="font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] flex items-center gap-1.5">
              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
              <span>يعمل دون إنترنت 100%</span>
            </div>
            <p className="text-[11px] text-[var(--wird-muted)] leading-5">
              المصحف كاملاً بالنص المعتمد، جلسات الحفظ والمراجعة، الأذكار والأدعية، الرقية الشرعية، كتاب السيرة النبوية وشخصياته، والتلاوات المحمّلة أدناه.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)] p-3.5 space-y-1.5">
            <div className="font-bold text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>يتطلب اتصالاً بالإنترنت</span>
            </div>
            <p className="text-[11px] text-[var(--wird-muted)] leading-5">
              تنزيل تلاوات جديدة أو الاستماع لقارئ بث مباشر، التفاسير غير المحفوظة مسبقاً، صفحات المصحف المصوّرة الجديدة، والمزامنة السحابية.
            </p>
          </div>
        </div>

        {offlineStorageStatus && (
          <div
            className="rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] p-3 space-y-1"
            aria-live="polite"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[var(--wird-text)]">حماية التخزين المحلي</span>
              <span
                className={
                  offlineStorageStatus.persisted
                    ? 'text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-bold'
                    : 'text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] font-bold'
                }
              >
                {offlineStorageStatus.persisted === true
                  ? 'حفظ دائم مفعّل'
                  : offlineStorageStatus.supported
                  ? 'قد يخضع التخزين للإزالة'
                  : 'غير مدعوم في هذا المتصفح'}
              </span>
            </div>
            {offlineStorageStatus.usageBytes !== null && offlineStorageStatus.quotaBytes !== null && (
              <div className="text-[var(--wird-muted)] tabular-nums">
                المستخدم: {(offlineStorageStatus.usageBytes / (1024 * 1024)).toFixed(1)} MB من{' '}
                {(offlineStorageStatus.quotaBytes / (1024 * 1024)).toFixed(1)} MB
              </div>
            )}
          </div>
        )}

        {offlinePackageStatus && (
          <div
            className="rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] p-3 space-y-1.5"
            aria-live="polite"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[var(--wird-text)]">حالة ملفات التطبيق على هذا الجهاز</span>
              <span
                className={
                  offlinePackageStatus.missing === 0
                    ? 'text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-bold'
                    : 'text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] font-bold'
                }
              >
                {offlinePackageStatus.missing === 0 ? 'مكتمل' : 'غير مكتمل'}
              </span>
            </div>
            <div className="text-[var(--wird-muted)] tabular-nums">
              {offlinePackageStatus.cached} محفوظ · {offlinePackageStatus.missing} متبقٍ ·{' '}
              {offlinePackageStatus.total} إجمالي الملفات
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCheckOfflineStatus}
            disabled={isCheckingOfflineStatus || !('serviceWorker' in navigator)}
            className="w-full sm:w-auto min-h-11 px-4 py-2.5 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-text)] hover:border-[var(--wird-border-gold)] disabled:opacity-50 font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Database className="w-4 h-4" />
            <span>{isCheckingOfflineStatus ? 'جارٍ فحص الملفات...' : 'فحص الملفات المحفوظة'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrepareOffline}
            disabled={isPreparingOffline || !isOnline}
            className="w-full sm:w-auto min-h-11 px-4 py-2.5 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] disabled:opacity-50 text-[var(--wird-primary-ink)] font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>
              {isPreparingOffline
                ? 'جارٍ تنزيل ملفات التطبيق...'
                : offlineProgress
                ? 'استكمال / التحقق من التجهيز'
                : 'تجهيز وِرد لهذا الجهاز'}
            </span>
          </button>
        </div>

        {offlineProgress && (
          <div className="space-y-2" aria-live="polite">
            <div className="flex justify-between text-[var(--wird-muted)]">
              <span>
                تم تنزيل {offlineProgress.completed} من {offlineProgress.total}
              </span>
              <span className="font-mono tabular-nums">
                {Math.round((offlineProgress.completed / Math.max(offlineProgress.total, 1)) * 100)}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="تقدم تجهيز وِرد للعمل دون إنترنت"
              aria-valuemin={0}
              aria-valuemax={offlineProgress.total}
              aria-valuenow={offlineProgress.completed}
              className="h-2 rounded-full bg-[var(--wird-surface-muted)] overflow-hidden"
            >
              <div
                className="h-full bg-[var(--wird-primary)] dark:bg-[#E0A96D] transition-all"
                style={{
                  width: `${(offlineProgress.completed / Math.max(offlineProgress.total, 1)) * 100}%`
                }}
              />
            </div>
          </div>
        )}

        <PWAInstallAction
          variant="card"
          isStandalone={Boolean(isStandalone)}
          hasInstallPrompt={Boolean(hasInstallPrompt)}
          onInstall={() => onInstallPwa?.()}
        />

        {/* Adhkar & Ruqyah Complete Offline Audio Package */}
        <div
          data-testid="settings-adhkar-ruqyah-offline-card"
          className="pt-4 border-t border-[var(--wird-border)] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-[var(--wird-text)]">
              <Volume2 className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              <span>صوتيات الأذكار والرقية الشرعية دون إنترنت</span>
            </div>
            {adhkarRuqyahReadiness && (
              <span
                className={`text-[11px] font-bold tabular-nums ${
                  adhkarRuqyahReadiness.isReady
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-[var(--wird-muted)]'
                }`}
              >
                {adhkarRuqyahReadiness.isReady
                  ? 'مكتمل 100% دون نت'
                  : `${adhkarRuqyahReadiness.totalCached} / ${adhkarRuqyahReadiness.totalItems} مقطعاً محفوظاً`}
              </span>
            )}
          </div>

          <p className="text-[11px] text-[var(--wird-muted)] leading-5">
            جهّز جميع تسجيلات الأذكار والأدعية النبوية بأصوات مشايخ حقيقيين (حصن المسلم) وآيات الرقية القرآنية (بصوت القارئ المختار أدناه) على جهازك للعمل دون إنترنت.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[var(--wird-text)]">
                صوت الشيخ المفضل للأذكار:
              </span>
              <select
                aria-label="اختيار صوت الشيخ المفضل للأذكار"
                value={adhkarSheikhId}
                onChange={e => {
                  const next = e.target.value as RealAdhkarSheikhId;
                  setAdhkarSheikhId(next);
                  saveAdhkarSheikhId(next);
                }}
                className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)]"
              >
                {REAL_ADHKAR_SHEIKH_VOICES.map(sheikh => (
                  <option key={sheikh.id} value={sheikh.id}>
                    {sheikh.nameAr}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[var(--wird-text)]">
                صوت الشيخ المفضل للرقية الشرعية:
              </span>
              <select
                aria-label="اختيار صوت الشيخ المفضل للرقية الشرعية"
                value={ruqyahSheikhId}
                onChange={e => {
                  const next = e.target.value as RealRuqyahSheikhId;
                  setRuqyahSheikhId(next);
                  saveRuqyahSheikhId(next);
                }}
                className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)]"
              >
                {REAL_RUQYAH_SHEIKH_VOICES.map(sheikh => (
                  <option key={sheikh.id} value={sheikh.id}>
                    {sheikh.nameAr} ({sheikh.durationAr})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {adhkarRuqyahReadiness && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--wird-text)]">تسجيلات الأذكار والأدعية (حصن المسلم)</span>
                <span className="text-[11px] font-mono tabular-nums font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                  {adhkarRuqyahReadiness.sunnahCached} / {adhkarRuqyahReadiness.sunnahTotal}
                </span>
              </div>
              <div className="rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--wird-text)]">آيات الأذكار والرقية القرآنية</span>
                <span className="text-[11px] font-mono tabular-nums font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                  {adhkarRuqyahReadiness.quranCached} / {adhkarRuqyahReadiness.quranTotal}
                </span>
              </div>
            </div>
          )}

          {adhkarRuqyahOfflineProgress && isPreparingAdhkarRuqyahOffline && (
            <div className="space-y-1.5" aria-live="polite">
              <div className="flex justify-between text-[11px] text-[var(--wird-muted)] tabular-nums">
                <span>
                  {adhkarRuqyahOfflineProgress.stage === 'sunnah'
                    ? 'جارٍ حفظ صوتيات الأذكار والأدعية النبوية...'
                    : 'جارٍ حفظ آيات الأذكار والرقية القرآنية...'}
                </span>
                <span className="font-mono">
                  {adhkarRuqyahOfflineProgress.completed} / {adhkarRuqyahOfflineProgress.total}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="تقدم تجهيز صوتيات الأذكار والرقية دون إنترنت"
                aria-valuemin={0}
                aria-valuemax={Math.max(1, adhkarRuqyahOfflineProgress.total)}
                aria-valuenow={adhkarRuqyahOfflineProgress.completed}
                className="h-2 rounded-full bg-[var(--wird-surface-muted)] overflow-hidden"
              >
                <div
                  className="h-full bg-[var(--wird-primary)] dark:bg-[#E0A96D] transition-all"
                  style={{
                    width: `${Math.round(
                      (adhkarRuqyahOfflineProgress.completed / Math.max(1, adhkarRuqyahOfflineProgress.total)) * 100
                    )}%`
                  }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePrepareAllAdhkarRuqyahOffline()}
              disabled={isPreparingAdhkarRuqyahOffline || !isOnline}
              className="w-full sm:w-auto min-h-11 px-4 py-2.5 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] disabled:opacity-50 text-[var(--wird-primary-ink)] font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {isPreparingAdhkarRuqyahOffline
                  ? 'جارٍ تجهيز صوتيات الأذكار والرقية...'
                  : adhkarRuqyahReadiness?.isReady
                  ? 'إعادة التحقق من صوتيات الأذكار والرقية'
                  : 'تجهيز صوتيات الأذكار والرقية دون إنترنت'}
              </span>
            </button>
          </div>
        </div>

        {/* Bounded Offline Audio Library Manager */}
        <div className="pt-4 border-t border-[var(--wird-border)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-[var(--wird-text)]">
              <HardDrive className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              <span>مدير تحميل التلاوات للعمل أوفلاين</span>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[var(--wird-muted)]">
              المحفوظ: {audioLibraryStats.availableFilesCount} آية (
              {formatBytesLabel(audioLibraryStats.totalBytes)})
            </span>
          </div>

          {!profileApprovedReciter && (
            <div className="rounded-xl border border-[#C59B27]/40 bg-[var(--wird-accent-soft)] p-3 text-[11px] text-[var(--wird-text)]">
              تنبيه الترخيص: قارئك المختار حالياً متاح للبث المباشر أونلاين فقط؛ اختر قارئاً من القائمة المعتمدة أدناه لتنزيل التلاوات أوفلاين.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[var(--wird-text)]">
                القارئ المعتمد للتنزيل الأوفلاين:
              </span>
              <select
                aria-label="اختيار القارئ لتحميل التلاوات أوفلاين"
                value={audioDownloadReciter}
                onChange={e => setAudioDownloadReciter(e.target.value)}
                className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)]"
              >
                {FALLBACK_QURAN_RECITERS.map(r => (
                  <option key={r.id} value={r.id}>
                    الشيخ {r.arabicName} ({r.bitrate} kbps)
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[var(--wird-text)]">نطاق التحميل:</span>
              <select
                aria-label="نطاق تحميل التلاوات أوفلاين"
                value={audioScopeKind}
                onChange={e => setAudioScopeKind(e.target.value as OfflineAudioJobScopeKind)}
                className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)]"
              >
                <option value="surah">سورة كاملة</option>
                <option value="juz">جزء كامل</option>
                <option value="plan" disabled={enginePlans.length === 0}>
                  الخطة النشطة{enginePlans.length === 0 ? ' (لا توجد خطة)' : ''}
                </option>
                <option value="range">المصحف كاملاً (114 سورة)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            {audioScopeKind === 'surah' && (
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-[var(--wird-text)]">اختر السورة:</span>
                <select
                  aria-label="السورة المطلوب تحميل تلاوتها أوفلاين"
                  value={audioSurahNumber}
                  onChange={e => setAudioSurahNumber(Number(e.target.value))}
                  className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)]"
                >
                  {ALL_SURAHS.map(s => (
                    <option key={s.number} value={s.number}>
                      {s.number}. سورة {s.name} ({s.versesCount} آية)
                    </option>
                  ))}
                </select>
              </label>
            )}

            {audioScopeKind === 'juz' && (
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-[var(--wird-text)]">اختر الجزء:</span>
                <select
                  aria-label="الجزء المطلوب تحميل تلاوته أوفلاين"
                  value={audioJuzNumber}
                  onChange={e => setAudioJuzNumber(Number(e.target.value))}
                  className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)]"
                >
                  {Array.from({ length: 30 }, (_, i) => i + 1).map(j => (
                    <option key={j} value={j}>
                      الجزء {j}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {audioScopeKind === 'plan' && (
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-[var(--wird-text)]">اختر الخطة:</span>
                <select
                  aria-label="الخطة المطلوب تحميل تلاواتها أوفلاين"
                  value={selectedAudioPlan?.id || ''}
                  onChange={e => setAudioPlanId(e.target.value)}
                  className="min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)]"
                >
                  {enginePlans.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] rounded-xl px-3 py-2">
              <div className="text-[11px] tabular-nums">
                <div className="font-bold text-[var(--wird-text)]">
                  {targetAudioPayload.labelAr} · {targetAudioPayload.totalAyahs} آية
                </div>
                <div className="text-[var(--wird-muted)]">
                  الحجم التقديري: ~
                  {formatBytesLabel(
                    estimateAudioDownloadBytes(audioDownloadReciter, targetAudioPayload.totalAyahs)
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={
                  isEnqueuingAudioJob ||
                  !isOnline ||
                  targetAudioPayload.ranges.length === 0 ||
                  audioQuotaPreflight?.allowed === false
                }
                onClick={handleStartOfflineAudioDownload}
                className="wird-btn-primary min-h-11 px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{isEnqueuingAudioJob ? 'جارٍ التجهيز...' : 'بدء التحميل للأوفلاين'}</span>
              </button>
            </div>
          </div>

          {audioQuotaPreflight && !audioQuotaPreflight.allowed && (
            <p role="alert" className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold">
              {audioQuotaPreflight.messageAr}
            </p>
          )}

          {audioJobs.length > 0 && (
            <div className="space-y-2.5" aria-label="قائمة مهام تحميل التلاوات">
              {audioJobs.map(job => {
                const percent = Math.round(
                  (job.completedItems / Math.max(1, job.totalItems)) * 100
                );
                const statusLabel =
                  job.status === 'completed'
                    ? 'مكتمل ومتاح أوفلاين'
                    : job.status === 'downloading'
                    ? 'جارٍ التحميل'
                    : job.status === 'paused'
                    ? 'متوقف مؤقتاً'
                    : job.status === 'partial'
                    ? 'مكتمل جزئياً'
                    : job.status === 'failed'
                    ? 'تعذر الاكتمال'
                    : job.status === 'cancelled'
                    ? 'ملغى'
                    : 'في الانتظار';
                const reciterObj = FALLBACK_QURAN_RECITERS.find(r => r.id === job.reciterId);
                const reciterName = reciterObj ? `الشيخ ${reciterObj.arabicName}` : job.reciterId;

                return (
                  <div
                    key={job.jobId}
                    className="rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-[var(--wird-text)]">
                          {job.labelAr} ·{' '}
                          <span className="font-normal text-[var(--wird-muted)]">{reciterName}</span>
                        </div>
                        <div className="text-[11px] text-[var(--wird-muted)] tabular-nums">
                          {statusLabel} · {job.completedItems}/{job.totalItems} آية ({percent}%) ·{' '}
                          {formatBytesLabel(job.totalBytes)}
                        </div>
                        {job.lastError && (job.status === 'failed' || job.status === 'partial') && (
                          <div className="text-[11px] text-rose-700 dark:text-rose-300 font-medium mt-0.5">
                            {job.lastError}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {job.status === 'downloading' && (
                          <button
                            type="button"
                            onClick={() => void offlineQuranAudioLibrary.pauseJob(job.jobId)}
                            className="min-h-11 px-3 py-1.5 rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface)] text-[var(--wird-text)] font-bold inline-flex items-center gap-1 text-[11px] whitespace-nowrap"
                          >
                            <Pause className="w-3.5 h-3.5" />
                            <span>إيقاف مؤقت</span>
                          </button>
                        )}
                        {(job.status === 'paused' ||
                          job.status === 'partial' ||
                          job.status === 'failed' ||
                          job.status === 'queued') && (
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() =>
                              void offlineQuranAudioLibrary.startOrResumeJob(job.jobId)
                            }
                            className="min-h-11 px-3 py-1.5 rounded-lg bg-[var(--wird-primary)] text-white font-bold inline-flex items-center gap-1 text-[11px] whitespace-nowrap disabled:opacity-50"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>{job.status === 'failed' ? 'إعادة المحاولة' : 'استكمال'}</span>
                          </button>
                        )}
                        {(job.status === 'downloading' ||
                          job.status === 'queued' ||
                          job.status === 'paused') && (
                          <button
                            type="button"
                            onClick={() => void offlineQuranAudioLibrary.cancelJob(job.jobId)}
                            className="min-h-11 px-3 py-1.5 rounded-lg border border-[var(--wird-border)] text-[var(--wird-muted)] font-bold inline-flex items-center gap-1 text-[11px] whitespace-nowrap"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>إلغاء</span>
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`حذف حزمة التلاوة ${job.labelAr}`}
                          onClick={() => void offlineQuranAudioLibrary.deleteJob(job.jobId)}
                          className="min-h-11 min-w-11 px-2.5 py-1.5 rounded-lg text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold inline-flex items-center justify-center text-[11px]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={`تقدم تحميل ${job.labelAr}`}
                      aria-valuemin={0}
                      aria-valuemax={Math.max(1, job.totalItems)}
                      aria-valuenow={job.completedItems}
                      className="h-1.5 rounded-full bg-[#E6DFCE] dark:bg-[var(--wird-surface-elevated)] overflow-hidden"
                    >
                      <div
                        className="h-full bg-[var(--wird-primary)] dark:bg-[#E0A96D] transition-all"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      )}

      {/* TAB 3: Cloud Sync, Personal Vault, Local Backup & Danger Zone */}
      {activeTab === 'sync' && (
      <section
        id="settings-panel-sync"
        role="tabpanel"
        aria-labelledby="settings-tab-sync"
        className="wird-card rounded-2xl p-5 sm:p-6 space-y-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wird-border)] pb-3">
          <div className="flex items-center gap-2 font-bold text-sm text-[var(--wird-text)]">
            <Cloud className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
            <h3>المزامنة السحابية والنسخ الاحتياطي</h3>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold">
            {syncStatus === 'synced' ? (
              <span className="text-[var(--wird-primary)] dark:text-[var(--wird-accent)] flex items-center gap-1.5">
                <CloudCheck className="w-4 h-4" />
                <span>مُزامن بالكامل</span>
              </span>
            ) : syncStatus === 'partial' ? (
              <span className="text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] flex items-center gap-1.5">
                <CloudAlert className="w-4 h-4" />
                <span>مزامنة جزئية</span>
              </span>
            ) : syncStatus === 'syncing' || isManualSyncing ? (
              <span className="text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] flex items-center gap-1.5">
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>جاري المزامنة...</span>
              </span>
            ) : syncStatus === 'offline' ? (
              <span className="text-[var(--wird-muted)] flex items-center gap-1.5">
                <CloudOff className="w-4 h-4" />
                <span>غير متصل (محلي)</span>
              </span>
            ) : syncStatus === 'unverified' ? (
              <span className="text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] flex items-center gap-1.5">
                <CloudAlert className="w-4 h-4" />
                <span>بانتظار تفعيل البريد</span>
              </span>
            ) : (
              <span className="text-[var(--wird-muted)] flex items-center gap-1.5">
                <Database className="w-4 h-4" />
                <span>محلي فقط</span>
              </span>
            )}
          </div>
        </div>

        {/* Clean Sync Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <div className="bg-[var(--wird-surface-muted)] p-3 rounded-xl border border-[var(--wird-border)] space-y-1">
            <span className="text-[var(--wird-muted)] block text-[11px]">حالة الشبكة</span>
            <div className="font-bold text-[var(--wird-text)]">
              {isOnline ? 'متصل بالإنترنت' : 'غير متصل'}
            </div>
          </div>

          <div className="bg-[var(--wird-surface-muted)] p-3 rounded-xl border border-[var(--wird-border)] space-y-1">
            <span className="text-[var(--wird-muted)] block text-[11px]">بانتظار الرفع</span>
            <div className="font-bold text-[var(--wird-text)] font-mono tabular-nums">
              {pendingCount === 0 ? 'لا يوجد' : `${pendingCount} تغيير`}
            </div>
          </div>

          <div className="bg-[var(--wird-surface-muted)] p-3 rounded-xl border border-[var(--wird-border)] space-y-1">
            <span className="text-[var(--wird-muted)] block text-[11px]">آخر مزامنة</span>
            <div className="font-bold text-[var(--wird-text)] tabular-nums">
              {lastSyncAtMs
                ? new Date(lastSyncAtMs).toLocaleTimeString('ar-EG', {
                    hour: '2-digit',
                    minute: '2-digit'
                  })
                : 'لم تتم بعد'}
            </div>
          </div>

          <div className="bg-[var(--wird-surface-muted)] p-3 rounded-xl border border-[var(--wird-border)] space-y-1">
            <span className="text-[var(--wird-muted)] block text-[11px]">أحداث واردة</span>
            <div className="font-bold text-[var(--wird-text)] font-mono tabular-nums">
              {remoteInboxPendingCount === 0 ? 'لا يوجد' : `${remoteInboxPendingCount} حدث`}
            </div>
          </div>

          <div className="bg-[var(--wird-surface-muted)] p-3 rounded-xl border border-[var(--wird-border)] space-y-1 col-span-2 sm:col-span-1">
            <span className="text-[var(--wird-muted)] block text-[11px]">التعارضات</span>
            <div className="font-bold text-[var(--wird-text)] font-mono tabular-nums">
              {projectionConflictCount === 0 ? 'لا يوجد' : `${projectionConflictCount} تعارض`}
            </div>
          </div>
        </div>

        {/* Quiet Zero-Pill Synced Domains Summary + Actions */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
          <div className="space-y-1 max-w-xl">
            <p className="text-[11px] font-semibold text-[var(--wird-text)]">
              النطاقات المتزامنة تلقائياً{realtimeConnected ? ' · اتصال لحظي نشط' : ''}:
            </p>
            <p className="text-[11px] text-[var(--wird-muted)] leading-5">
              الخطط والمقاطع · ختمات القراءة والفواصل · الأذكار والمسبحة · الرقية الشرعية · السيرة والسلاسل.
            </p>
            {syncErrorMessage && (
              <p
                className="text-[11px] text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] leading-5"
                role="status"
              >
                {syncErrorMessage}
              </p>
            )}
            {projectionBlockMessage && (
              <p
                className="text-[11px] text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] leading-5"
                role="status"
              >
                {projectionBlockMessage}
                {remoteProjectionBlockedAtSequence !== null &&
                  ` (الحدث رقم ${remoteProjectionBlockedAtSequence})`}
              </p>
            )}
            {latestProjectionConflict && (
              <p
                className="text-[11px] text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] leading-5"
                role="status"
              >
                آخر تعارض محفوظ: {latestProjectionConflict.collection}/
                {latestProjectionConflict.documentId} · الحدث #{latestProjectionConflict.serverSequence}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(pendingCount > 0 ||
              remoteInboxPendingCount > 0 ||
              projectionConflictCount > 0 ||
              syncStatus === 'partial' ||
              syncStatus === 'error') && (
              <button
                type="button"
                onClick={() => void handleSmartReconcileStuckOps()}
                disabled={
                  isReconcilingStuckOps ||
                  isManualSyncing ||
                  syncStatus === 'syncing' ||
                  !user ||
                  isGuest ||
                  !isEmailVerified ||
                  !isOnline
                }
                className="min-h-11 px-3.5 py-2 font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5 border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] text-[var(--wird-text)] hover:border-[var(--wird-primary)] disabled:opacity-50"
              >
                <CheckCircle2
                  className={`w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] ${
                    isReconcilingStuckOps ? 'animate-pulse' : ''
                  }`}
                />
                <span>
                  {isReconcilingStuckOps
                    ? 'جارٍ حسم العمليات العالقة...'
                    : 'حسم العمليات العالقة الآن'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleManualSync}
              disabled={
                isManualSyncing ||
                isReconcilingStuckOps ||
                syncStatus === 'syncing' ||
                !user ||
                isGuest ||
                !isEmailVerified
              }
              className={`min-h-11 px-4 py-2 font-bold rounded-xl text-xs transition-colors flex items-center gap-2 shrink-0 ${
                !user || isGuest || !isEmailVerified
                  ? 'bg-[var(--wird-surface-muted)] text-[#8B9E9B] border border-[var(--wird-border)] cursor-not-allowed'
                  : 'bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] shadow-xs'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isManualSyncing || syncStatus === 'syncing' ? 'animate-spin' : ''
                }`}
              />
              <span>مزامنة الآن</span>
            </button>
          </div>
        </div>

        {/* Conflict Review Panel (Shown ONLY when conflicts exist) */}
        {projectionConflictCount > 0 && (
          <section
            className="w-full space-y-3 pt-3 border-t border-[var(--wird-border-gold)]"
            aria-labelledby="sync-conflict-review-title"
          >
            <div className="space-y-1">
              <h3 id="sync-conflict-review-title" className="text-xs font-bold text-[var(--wird-text)]">
                تفاصيل النسخ المحفوظة للتعارضات
              </h3>
              <p className="text-[11px] text-[var(--wird-muted)] leading-5">
                راجع النسختين وسجل العمليات قبل الاختيار. لا تُحذف أدلة التعارض؛ والخيارات المتاحة تقتصر على إعادة نشر لقطة محلية كاملة أو اعتماد أحدث نسخة سحابية.
              </p>
            </div>
            {conflictDetails.length === 0 ? (
              <p className="text-[11px] text-[var(--wird-muted)]" role="status">
                تعذر تحميل تفاصيل التعارضات الآن؛ الأدلة الأصلية ما زالت محفوظة محليًا.
              </p>
            ) : (
              <div className="space-y-2">
                {conflictDetails.map(conflict => {
                  const localMutations = conflict.localMutations || [];
                  const isUnsafeFullSnapshot = containsUnsafeFullSnapshotProjection(conflict.event);
                  const canKeepLocal =
                    !isUnsafeFullSnapshot &&
                    conflict.event.operation === 'upsert' &&
                    conflict.event.collection !== 'syncMeta' &&
                    conflict.event.collection !== 'ruqyahProgress' &&
                    localMutations.length > 0 &&
                    localMutations.every(
                      item =>
                        item.collection === conflict.event.collection &&
                        item.documentId === conflict.event.documentId &&
                        item.operation === 'upsert'
                    );
                  const preparedIntent = conflictIntents[conflict.event.eventId];
                  return (
                    <details
                      key={conflict.event.eventId}
                      className="rounded-xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)] p-3"
                    >
                      <summary className="cursor-pointer flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--wird-text)]">
                        <span>
                          {conflict.event.collection} / {conflict.event.documentId}
                        </span>
                        <span className="text-[10px] font-normal text-[var(--wird-muted)]">
                          الحدث #{conflict.event.serverSequence} ·{' '}
                          {new Date(conflict.createdAtMs).toLocaleString('ar-EG')}
                        </span>
                      </summary>
                      <details className="mt-3 rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface)] p-2.5 text-[11px]">
                        <summary className="cursor-pointer font-semibold text-[var(--wird-muted)] hover:text-[var(--wird-text)]">
                          عرض التفاصيل التقنية المتقدمة للسجل (JSON)
                        </summary>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 text-[11px]">
                          <div className="space-y-1">
                            <p className="font-bold text-[var(--wird-text)]">بيانات الحدث البعيد</p>
                            <p className="text-[var(--wird-muted)]">
                              العملية: {conflict.event.operation} · الإصدار:{' '}
                              {conflict.event.baseRevision} ← {conflict.event.revision}
                            </p>
                            <pre
                              dir="ltr"
                              className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] p-2 text-[10px] text-[var(--wird-text)]"
                            >
                              {JSON.stringify(conflict.event.payload, null, 2)}
                            </pre>
                          </div>
                          <div className="space-y-1">
                            <p className="font-bold text-[var(--wird-text)]">
                              لقطة البيانات المحلية وقت اكتشاف التعارض
                            </p>
                            {Object.entries(conflict.localSnapshot).map(([key, value]) => (
                              <div key={key} className="space-y-1">
                                <p className="text-[var(--wird-muted)] break-all">{key}</p>
                                <pre
                                  dir="ltr"
                                  className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] p-2 text-[10px] text-[var(--wird-text)]"
                                >
                                  {formatConflictSnapshotValue(value)}
                                </pre>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="mt-3 space-y-2">
                          <p className="font-bold text-[11px] text-[var(--wird-text)]">
                            العمليات المحلية المعلقة المحفوظة ({conflict.localMutations?.length || 0})
                          </p>
                          {(conflict.localMutations || []).slice(0, 10).map(mutation => (
                            <div
                              key={mutation.mutationId}
                              className="rounded-lg border border-[var(--wird-border)] p-2 space-y-1"
                            >
                              <p className="text-[10px] text-[var(--wird-muted)] break-all">
                                {mutation.collection}/{mutation.documentId} · revision base{' '}
                                {mutation.baseRevision} · sequence {mutation.sequence}
                              </p>
                              <pre
                                dir="ltr"
                                className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] p-2 text-[10px] text-[var(--wird-text)]"
                              >
                                {JSON.stringify(mutation.payload, null, 2)}
                              </pre>
                            </div>
                          ))}
                        </div>
                      </details>
                      <p className="mt-2 text-[10px] text-[var(--wird-muted)]">
                        سبب الإيقاف: {conflict.reason} · معرّف الحدث:{' '}
                        <span dir="ltr">{conflict.event.eventId}</span>
                      </p>
                      <div className="mt-3 pt-3 border-t border-[var(--wird-border)] space-y-2">
                        {conflictIntents[conflict.event.eventId] ? (
                          <div className="space-y-2" role="status">
                            <p className="text-[11px] text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)]">
                              يوجد قرار محفوظ لم يُعتمد بعد ({conflictIntents[conflict.event.eventId]?.decision}).
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {!isUnsafeFullSnapshot &&
                              conflict.event.operation === 'upsert' &&
                              preparedIntent?.decision === 'use-remote' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleUseRemoteConflict(conflict.event.eventId)}
                                  disabled={
                                    resolvingConflictId !== null ||
                                    !isOnline ||
                                    syncStatus === 'syncing'
                                  }
                                  className="min-h-11 px-3 py-2 rounded-lg bg-[var(--wird-primary)] text-white text-[11px] font-bold disabled:opacity-50"
                                >
                                  إعادة محاولة اعتماد النسخة السحابية
                                </button>
                              ) : !isUnsafeFullSnapshot &&
                                canKeepLocal &&
                                preparedIntent?.decision === 'keep-local' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleKeepLocalConflict(conflict.event.eventId)}
                                  disabled={
                                    resolvingConflictId !== null ||
                                    !isOnline ||
                                    syncStatus === 'syncing'
                                  }
                                  className="min-h-11 px-3 py-2 rounded-lg bg-[var(--wird-primary)] text-white text-[11px] font-bold disabled:opacity-50"
                                >
                                  إعادة محاولة إعادة نشر النسخة المحلية
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCancelPreparedConflict(conflict.event.eventId)
                                }
                                disabled={resolvingConflictId !== null}
                                className="min-h-11 px-3 py-2 rounded-lg border border-[var(--wird-border)] text-[11px] font-semibold text-[var(--wird-text)] disabled:opacity-50"
                              >
                                إلغاء القرار غير المنفذ مع الاحتفاظ بالأدلة
                              </button>
                            </div>
                          </div>
                        ) : conflict.event.operation === 'tombstone' || isUnsafeFullSnapshot ? (
                          <div className="space-y-2" role="status">
                            <p className="text-[11px] text-[var(--wird-accent-hover)] dark:text-[var(--wird-accent)] leading-5">
                              يمكنك دمج الإضافات والحذوفات من الجهازين معاً وحسم التعارض بأمان دون فقد بيانات.
                            </p>
                            <button
                              type="button"
                              onClick={() => void handleSmartReconcileStuckOps()}
                              disabled={
                                isReconcilingStuckOps || !isOnline || syncStatus === 'syncing'
                              }
                              className="min-h-11 px-3 py-2 rounded-lg bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-[11px] font-bold disabled:opacity-50"
                            >
                              {isReconcilingStuckOps
                                ? 'جارٍ الدمج والحسم...'
                                : 'دمج ذكي وحسم التعارض دون فقد بيانات'}
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmLocalConflictId(null);
                                  setConfirmRemoteConflictId(conflict.event.eventId);
                                }}
                                disabled={
                                  !user ||
                                  isGuest ||
                                  !isEmailVerified ||
                                  !isOnline ||
                                  syncStatus === 'syncing' ||
                                  resolvingConflictId !== null
                                }
                                className="min-h-11 px-3 py-2 rounded-lg bg-[var(--wird-primary)] text-white text-[11px] font-bold disabled:opacity-50"
                              >
                                استخدام أحدث نسخة سحابية
                              </button>
                              {canKeepLocal && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmRemoteConflictId(null);
                                    setConfirmLocalConflictId(conflict.event.eventId);
                                  }}
                                  disabled={
                                    !user ||
                                    isGuest ||
                                    !isEmailVerified ||
                                    !isOnline ||
                                    syncStatus === 'syncing' ||
                                    resolvingConflictId !== null
                                  }
                                  className="min-h-11 px-3 py-2 rounded-lg border border-[var(--wird-border)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] text-[11px] font-bold disabled:opacity-50"
                                >
                                  الاحتفاظ بالنسخة المحلية وإعادة نشرها
                                </button>
                              )}
                            </div>

                            {confirmLocalConflictId === conflict.event.eventId && (
                              <div
                                className="rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface)] p-3 space-y-2"
                                role="group"
                                aria-label="تأكيد إعادة نشر النسخة المحلية"
                              >
                                <p className="text-[11px] leading-5 text-[var(--wird-text)]">
                                  سيُعاد التحقق من أحدث إصدار سحابي ثم تجهيز عملية رفع جديدة بالنسخة المحلية الحالية مع الاحتفاظ بالأدلة.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleKeepLocalConflict(conflict.event.eventId)
                                    }
                                    disabled={resolvingConflictId !== null}
                                    className="min-h-11 px-3 py-2 rounded-lg bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-[11px] font-bold disabled:opacity-50"
                                  >
                                    {resolvingConflictId === conflict.event.eventId
                                      ? 'جارٍ التحقق وتجهيز الرفع…'
                                      : 'تأكيد الاحتفاظ بالنسخة المحلية'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmLocalConflictId(null)}
                                    disabled={resolvingConflictId !== null}
                                    className="min-h-11 px-3 py-2 rounded-lg border border-[var(--wird-border)] text-[11px] font-semibold text-[var(--wird-text)] disabled:opacity-50"
                                  >
                                    تراجع
                                  </button>
                                </div>
                              </div>
                            )}

                            {confirmRemoteConflictId === conflict.event.eventId && (
                              <div
                                className="rounded-lg border border-[var(--wird-border-gold)] bg-[#C59B27]/12 dark:bg-[#E0A96D]/12 p-3 space-y-2"
                                role="group"
                                aria-label="تأكيد استخدام النسخة السحابية"
                              >
                                <p className="text-[11px] leading-5 text-[var(--wird-text)]">
                                  سيُعاد تحميل أحدث مستند سحابي وتطبيقه محلياً مع حفظ الأدلة المحلية في الأرشيف.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleUseRemoteConflict(conflict.event.eventId)
                                    }
                                    disabled={resolvingConflictId !== null}
                                    className="min-h-11 px-3 py-2 rounded-lg bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-[11px] font-bold disabled:opacity-50"
                                  >
                                    {resolvingConflictId === conflict.event.eventId
                                      ? 'جارٍ التحقق والتطبيق…'
                                      : 'تأكيد استخدام النسخة السحابية'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemoteConflictId(null)}
                                    disabled={resolvingConflictId !== null}
                                    className="min-h-11 px-3 py-2 rounded-lg border border-[var(--wird-border)] text-[11px] font-semibold text-[var(--wird-text)] disabled:opacity-50"
                                  >
                                    تراجع
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </details>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Personal Cloud Vault (Google Drive + Smart File Merge) */}
        <PersonalCloudVaultPanel
          onSynced={() => {
            const updated = StorageService.getProfile();
            setFormData(updated);
            onUpdateProfile(updated);
            onBackupImported?.();
          }}
          onToast={onToast}
        />

        {/* Local JSON Backup & Restore */}
        <div className="pt-4 border-t border-[var(--wird-border)] space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm text-[var(--wird-text)]">
            <Database className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
            <span>النسخ الاحتياطي اليدوي (JSON)</span>
          </div>

          <p className="text-[var(--wird-muted)] leading-relaxed">
            يمكنك تصدير نسخة احتياطية كاملة بصيغة JSON لنقل بياناتك أو استعادتها لاحقاً (ملف نصي غير مشفر — احتفظ به في مكان آمن).
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportBackup}
              className="flex min-h-11 items-center gap-2 px-4 py-2.5 bg-[var(--wird-surface-muted)] hover:border-[var(--wird-border-gold)] text-[var(--wird-text)] rounded-xl font-bold border border-[var(--wird-border)] transition-colors shadow-2xs"
            >
              <Download className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              <span>تصدير نسخة احتياطية (JSON)</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-11 items-center gap-2 px-4 py-2.5 bg-[var(--wird-surface-muted)] hover:border-[var(--wird-border-gold)] text-[var(--wird-text)] rounded-xl font-bold border border-[var(--wird-border)] transition-colors shadow-2xs"
            >
              <Upload className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              <span>استيراد نسخة احتياطية</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        {/* Danger Zone: Factory Reset */}
        <div className="pt-4 border-t border-[var(--wird-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[var(--wird-muted)]">
            <Shield className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>إعادة ضبط السجلات المحلية إلى الحالة الافتراضية</span>
          </div>

          <button
            type="button"
            onClick={event => {
              resetTriggerRef.current = event.currentTarget;
              setShowResetConfirm(true);
            }}
            className="flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-xs font-bold transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة ضبط المصنع للبيانات</span>
          </button>
        </div>

        {import.meta.env.DEV && (
          <details className="pt-3 border-t border-[var(--wird-border)] text-[11px] text-[var(--wird-muted)]">
            <summary className="cursor-pointer font-semibold hover:text-[var(--wird-text)]">
              أدوات المطور (بيئة التطوير المحلية فقط)
            </summary>
            <div className="pt-2.5 flex flex-wrap items-center justify-between gap-2">
              <span>تحميل بيانات استعراضية محلية لوضع الزائر أثناء التطوير.</span>
              <button
                type="button"
                onClick={() => setShowDemoConfirm(true)}
                className="min-h-11 px-3.5 py-2 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-text)] font-bold"
              >
                تحميل بيانات تجريبية
              </button>
            </div>
          </details>
        )}
      </section>
      )}

      {/* TAB 4 (SECONDARY — LAST): Appearance, Typography & Zoom */}
      {activeTab === 'appearance' && (
      <section
        id="settings-panel-appearance"
        role="tabpanel"
        aria-labelledby="settings-tab-appearance"
        className="wird-card rounded-2xl p-5 sm:p-6 space-y-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wird-border)] pb-3">
          <div className="flex items-center gap-2 font-bold text-sm text-[var(--wird-text)]">
            <Palette className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
            <h3>المظهر والعرض</h3>
          </div>
          <span className="text-[11px] font-medium text-[var(--wird-muted)]">
            متاح أيضاً من الشريط العلوي
          </span>
        </div>

        {/* Light/Dark + Quran Font Size */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <span className="block text-[var(--wird-text)] font-bold">وضع الإضاءة:</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleImmediateAppearanceMode('light')}
                aria-pressed={effectiveAppearanceMode === 'light'}
                className={`min-h-11 py-2 px-3 rounded-xl border flex items-center justify-center gap-2 font-bold transition-colors ${
                  effectiveAppearanceMode === 'light'
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                    : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>نهاري</span>
              </button>
              <button
                type="button"
                onClick={() => handleImmediateAppearanceMode('dark')}
                aria-pressed={effectiveAppearanceMode === 'dark'}
                className={`min-h-11 py-2 px-3 rounded-xl border flex items-center justify-center gap-2 font-bold transition-colors ${
                  effectiveAppearanceMode === 'dark'
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-accent)]'
                    : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>داكن ليلي</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[var(--wird-text)] font-bold">حجم الخط القرآني:</span>
            <div className="grid grid-cols-4 gap-2">
              {(['sm', 'md', 'lg', 'xl'] as const).map(size => (
                <button
                  key={size}
                  type="button"
                  onClick={() => handleImmediateQuranFontSize(size)}
                  aria-pressed={formData.quranFontSize === size}
                  className={`min-h-11 py-2 rounded-xl border font-bold transition-colors ${
                    formData.quranFontSize === size
                      ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] border-[var(--wird-border-gold)] shadow-xs'
                      : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
                  }`}
                >
                  {size === 'sm' ? 'صغير' : size === 'md' ? 'متوسط' : size === 'lg' ? 'كبير' : 'أكبر'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-3.5 bg-[var(--wird-surface-muted)] rounded-xl border border-[var(--wird-border)] text-center">
          <p
            className={`font-quran leading-loose text-[var(--wird-text)] ${
              formData.quranFontSize === 'sm'
                ? 'text-lg'
                : formData.quranFontSize === 'md'
                ? 'text-xl'
                : formData.quranFontSize === 'lg'
                ? 'text-2xl'
                : 'text-3xl'
            }`}
          >
            «إِنَّ هَٰذَا الْقُرْآنَ يَهْدِي لِلَّتِي هِيَ أَقْوَمُ»
          </p>
        </div>

        <AppearanceSelectorPanel
          layout="settings"
          hideModeAxis
          hideShowcaseAction
          mode={effectiveAppearanceMode}
          onSetMode={handleImmediateAppearanceMode}
          preferences={effectiveThemePrefs}
          onUpdatePreferences={handleUpdateThemePrefs}
          onReset={handleResetAppearanceSettings}
        />
      </section>
      )}

      {/* In-app Reset Confirmation Dialog */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            ref={resetDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="wird-reset-confirm-title"
            className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface)] p-6 shadow-2xl space-y-4 text-right"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3
                  id="wird-reset-confirm-title"
                  className="font-bold text-[var(--wird-text)] text-base"
                >
                  تأكيد إعادة الضبط الافتراضي
                </h3>
                <p className="text-xs text-[var(--wird-muted)]">
                  هل أنت متأكد من رغبتك في مسح كافة السجلات المحلية؟
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--wird-text)] leading-relaxed bg-[var(--wird-surface)] p-3.5 rounded-xl border border-[var(--wird-border)]">
              سيتم إعادة تعيين إحصائيات الحفظ وخططك وسجلات المراجعة إلى بيانات وِرد الأولية. لن تتمكن من التراجع عن هذه الخطوة إلا إذا كان لديك ملف نسخة احتياطية.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                ref={resetCancelRef}
                type="button"
                onClick={() => setShowResetConfirm(false)}
                disabled={isResetting}
                className="min-h-11 px-4 py-2 text-xs font-semibold text-[var(--wird-text)] hover:bg-[var(--wird-surface-muted)] rounded-xl transition-colors"
              >
                إلغاء التراجع
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={isResetting}
                className="min-h-11 px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors"
              >
                تأكيد إعادة الضبط
              </button>
            </div>
          </div>
        </div>
      )}

      {import.meta.env.DEV && showDemoConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wird-demo-confirm-title"
            className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface)] p-6 shadow-2xl space-y-4 text-right"
          >
            <h3 id="wird-demo-confirm-title" className="font-bold text-[var(--wird-text)] text-base">
              تأكيد تفعيل البيانات التجريبية
            </h3>
            <p className="text-xs text-[var(--wird-muted)] leading-relaxed">
              سيتم تحميل بيانات استعراضية في بيئة التطوير المحلية لوضع الزائر فقط.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDemoConfirm(false)}
                className="min-h-11 px-4 py-2 text-xs font-semibold text-[var(--wird-text)] hover:bg-[var(--wird-surface-muted)] rounded-xl transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleLoadDemoData}
                className="min-h-11 px-5 py-2 text-xs font-bold text-[var(--wird-accent-ink)] bg-[var(--wird-accent)] hover:bg-[var(--wird-accent-hover)] rounded-xl shadow-xs transition-colors"
              >
                تحميل البيانات الآن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
