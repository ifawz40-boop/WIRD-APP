import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Edit3,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { Ayah } from '../../types/quran';
import {
  applyWeakVerseDraftPreset,
  buildInitialWeakVerseSelectionDraft,
  toggleWeakVerseDraftSelection,
  updateWeakVerseDraftNote,
  type RecitationAnalysisReport,
  type RecitationSelectionDraftItem,
  type RecitationTargetAyahInput,
} from '../../services/recitationAnalysisService';

export interface ApprovedWeakVerseCandidate {
  ayahNumber: number;
  noteAr: string;
}

interface SelfRecitationRecorderCardProps {
  ayahKey: string;
  surahNumber?: number;
  surahName: string;
  ayahNumber: number;
  sessionAyahs?: Ayah[];
  verifiedAyahTexts?: string[];
  existingWeakAyahKeys?: ReadonlySet<string>;
  onAutoHideForRecitation?: () => void;
  onRevealAfterRecitation?: () => void;
  onPlayQari?: () => void;
  onStopExternalAudio?: () => void;
  onMarkWeak?: () => void;
  onBatchAddWeakVerses?: (
    approvedAyahs: ApprovedWeakVerseCandidate[]
  ) => Promise<{ savedCount: number; savedAyahNumbers: number[] }>;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('تعذر قراءة التسجيل الصوتي لتحليله.'));
    reader.readAsDataURL(blob);
  });
}

export const SelfRecitationRecorderCard: React.FC<SelfRecitationRecorderCardProps> = ({
  ayahKey,
  surahNumber = 1,
  surahName,
  ayahNumber,
  sessionAyahs = [],
  verifiedAyahTexts = [],
  existingWeakAyahKeys,
  onAutoHideForRecitation,
  onRevealAfterRecitation,
  onPlayQari,
  onStopExternalAudio,
  onMarkWeak,
  onBatchAddWeakVerses,
}) => {
  const [status, setStatus] = useState<'idle' | 'recording' | 'recorded' | 'playing_self' | 'error'>('idle');
  const [durationSec, setDurationSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoHideOnRecord, setAutoHideOnRecord] = useState(true);
  const [autoAnalyzeWithGemini, setAutoAnalyzeWithGemini] = useState(true);
  const [recitationScope, setRecitationScope] = useState<'current' | 'all_session'>('current');

  // Gemini Recitation Analysis & User-Permission Workflow State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisReport, setAnalysisReport] = useState<RecitationAnalysisReport | null>(null);
  const [selectionDraft, setSelectionDraft] = useState<RecitationSelectionDraftItem[]>([]);
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [permissionDecisionStatus, setPermissionDecisionStatus] = useState<
    'pending' | 'approved' | 'declined' | null
  >(null);
  const [savedConfirmMessage, setSavedConfirmMessage] = useState<string | null>(null);
  const [isSavingWeakVerses, setIsSavingWeakVerses] = useState(false);

  // Optional transcript review / manual test input (allows inspecting or editing what Gemini heard)
  const [showTranscriptEditor, setShowTranscriptEditor] = useState(false);
  const [manualTranscriptInput, setManualTranscriptInput] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordedBlobRef = useRef<Blob | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const playbackElRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const weakKeysSet = useMemo(
    () => existingWeakAyahKeys ?? new Set<string>(),
    [existingWeakAyahKeys]
  );

  const resolvedTargetAyahs = useMemo<RecitationTargetAyahInput[]>(() => {
    if (sessionAyahs.length > 0) {
      if (recitationScope === 'all_session' && sessionAyahs.length > 1) {
        return sessionAyahs.map((a, idx) => ({
          ayahNumber: a.numberInSurah,
          expectedText: verifiedAyahTexts[idx] || a.text,
        }));
      }
      const currentIdx = sessionAyahs.findIndex(a => a.numberInSurah === ayahNumber);
      if (currentIdx !== -1) {
        const target = sessionAyahs[currentIdx];
        return [
          {
            ayahNumber: target.numberInSurah,
            expectedText: verifiedAyahTexts[currentIdx] || target.text,
          },
        ];
      }
    }
    return [];
  }, [sessionAyahs, verifiedAyahTexts, recitationScope, ayahNumber]);

  const cleanupAll = () => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (playbackElRef.current) {
      playbackElRef.current.pause();
      playbackElRef.current.src = '';
      playbackElRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    recordedBlobRef.current = null;
    chunksRef.current = [];
  };

  useEffect(() => {
    if (recitationScope === 'all_session') return;
    cleanupAll();
    setStatus('idle');
    setDurationSec(0);
    setErrorMsg(null);
    setAnalysisError(null);
    setAnalysisReport(null);
    setSelectionDraft([]);
    setShowPermissionModal(false);
    setPermissionDecisionStatus(null);
    setSavedConfirmMessage(null);
    return () => cleanupAll();
  }, [ayahKey]);

  useEffect(() => () => cleanupAll(), []);

  const analyzeRecitationWithGemini = async (options?: {
    blobOverride?: Blob | null;
    transcriptOverride?: string;
  }) => {
    if (resolvedTargetAyahs.length === 0) {
      setAnalysisError('جاري تجهيز النص القرآني المحلي للمقارنة؛ يرجى المحاولة بعد لحظة.');
      return;
    }

    const blobToUse = options?.blobOverride ?? recordedBlobRef.current;
    const transcriptOverride = options?.transcriptOverride?.trim();

    if (!blobToUse && !transcriptOverride) {
      setAnalysisError('يرجى تسجيل تسميعك الصوتي أولاً أو كتابة النص المسموع لتحليله بـ Gemini.');
      return;
    }

    setIsAnalyzing(true);
    setAnalysisError(null);
    setSavedConfirmMessage(null);
    setPermissionDecisionStatus(null);

    try {
      let audioBase64: string | undefined;
      let mimeType = 'audio/webm';

      if (blobToUse && !transcriptOverride) {
        audioBase64 = await blobToBase64(blobToUse);
        mimeType = (blobToUse.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
      }

      const response = await fetch('/api/advisor/recitation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'recitation_analysis',
          surahNumber,
          surahName,
          targetAyahs: resolvedTargetAyahs,
          audioBase64,
          mimeType,
          recitedTranscriptOverride: transcriptOverride || undefined,
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success || !data?.report) {
        throw new Error(
          data?.message || 'تعذر إتمام تحليل التسميع عبر Gemini حالياً؛ يمكنك إعادة المحاولة.'
        );
      }

      const report = data.report as RecitationAnalysisReport;
      setAnalysisReport(report);
      setManualTranscriptInput(report.recitedTranscript || '');
      const initialDraft = buildInitialWeakVerseSelectionDraft(report, weakKeysSet);
      setSelectionDraft(initialDraft);
      // Always show the permission & review prompt before adding any weak verses
      setShowPermissionModal(true);
      setPermissionDecisionStatus('pending');
    } catch (err: any) {
      setAnalysisError(
        err?.message || 'حدث خطأ أثناء تحليل التسميع الصوتي عبر Gemini.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setAnalysisError(null);
    setSavedConfirmMessage(null);
    onStopExternalAudio?.();
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setStatus('error');
      setErrorMsg('متصفحك الحالي لا يدعم التسجيل الصوتي المباشر؛ تأكد من فتح التطبيق عبر اتصال آمن (HTTPS أو localhost).');
      return;
    }

    cleanupAll();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      if (autoHideOnRecord) {
        onAutoHideForRecitation?.();
      }

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        if (timerRef.current !== null) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        if (chunksRef.current.length === 0) {
          setStatus('idle');
          return;
        }
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        recordedBlobRef.current = blob;
        if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = URL.createObjectURL(blob);
        setStatus('recorded');
        onRevealAfterRecitation?.();

        if (autoAnalyzeWithGemini) {
          void analyzeRecitationWithGemini({ blobOverride: blob });
        }
      };

      recorder.start();
      setDurationSec(0);
      setStatus('recording');
      timerRef.current = setInterval(() => {
        setDurationSec((prev) => {
          if (prev >= 120) {
            recorder.stop();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      cleanupAll();
      setStatus('error');
      setErrorMsg('تعذر الوصول إلى الميكروفون؛ يرجى السماح بإذن الميكروفون للتسميع الذاتي.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const togglePlayRecorded = () => {
    if (!audioUrlRef.current) return;
    if (status === 'playing_self' && playbackElRef.current) {
      playbackElRef.current.pause();
      setStatus('recorded');
      return;
    }
    onStopExternalAudio?.();
    if (playbackElRef.current) {
      playbackElRef.current.pause();
    }
    const el = new Audio(audioUrlRef.current);
    playbackElRef.current = el;
    el.onended = () => setStatus('recorded');
    el.onerror = () => setStatus('recorded');
    void el
      .play()
      .then(() => setStatus('playing_self'))
      .catch(() => setStatus('recorded'));
  };

  const handleCompareWithQari = () => {
    if (playbackElRef.current) {
      playbackElRef.current.pause();
      if (status === 'playing_self') {
        setStatus('recorded');
      }
    }
    onPlayQari?.();
  };

  const resetRecording = () => {
    cleanupAll();
    setStatus('idle');
    setDurationSec(0);
    setErrorMsg(null);
    setAnalysisError(null);
    setAnalysisReport(null);
    setSelectionDraft([]);
    setShowPermissionModal(false);
    setPermissionDecisionStatus(null);
    setSavedConfirmMessage(null);
  };

  const selectedForWeakVersesCount = useMemo(
    () => selectionDraft.filter(item => item.selectedForWeakVerses).length,
    [selectionDraft]
  );

  const handleApproveAndAddSelectedWeakVerses = async () => {
    const selectedItems = selectionDraft.filter(item => item.selectedForWeakVerses);
    if (selectedItems.length === 0) {
      setShowPermissionModal(false);
      setPermissionDecisionStatus('declined');
      setSavedConfirmMessage('لم يتم تحديد أي آية للإضافة؛ لم يتم تغيير قائمة الآيات المتعثرة.');
      return;
    }

    if (!onBatchAddWeakVerses) {
      if (onMarkWeak) onMarkWeak();
      setShowPermissionModal(false);
      setPermissionDecisionStatus('approved');
      return;
    }

    setIsSavingWeakVerses(true);
    try {
      const result = await onBatchAddWeakVerses(
        selectedItems.map(item => ({
          ayahNumber: item.ayahNumber,
          noteAr: item.customNoteAr || `تشخيص Gemini للتسميع: ${item.errorSummaryAr}`,
        }))
      );
      setShowPermissionModal(false);
      setPermissionDecisionStatus('approved');
      if (result.savedCount > 0) {
        setSavedConfirmMessage(
          `تمت إضافة ${result.savedCount === 1 ? `الآية (${result.savedAyahNumbers[0]})` : `${result.savedCount} آيات (${result.savedAyahNumbers.join('، ')})`} إلى مركز المراجعة العاجلة بناءً على موافقتك واختيارك.`
        );
      } else {
        setSavedConfirmMessage('تعذر حفظ الآيات المحددة في التخزين المحلي؛ يرجى إعادة المحاولة.');
      }
    } finally {
      setIsSavingWeakVerses(false);
    }
  };

  const handleDeclineAutoAddWeakVerses = () => {
    setShowPermissionModal(false);
    setPermissionDecisionStatus('declined');
    setSavedConfirmMessage(
      'تم رفض الإضافة التلقائية بناءً على رغبتك — يمكنك مراجعة تقرير الأخطاء أو تعديل اختيار الآيات في أي وقت.'
    );
  };

  const firstSessionAyahNo = sessionAyahs[0]?.numberInSurah ?? ayahNumber;
  const lastSessionAyahNo = sessionAyahs[sessionAyahs.length - 1]?.numberInSurah ?? ayahNumber;

  return (
    <section
      aria-label="حلقة التسميع الصوتي الذاتي"
      className="wird-card rounded-2xl p-3.5 sm:px-4 sm:py-3.5 space-y-3 text-xs border border-[var(--wird-border)]"
    >
      {/* Top Row: Title + Scope Picker + Auto-Hide & Auto-Gemini Checkboxes + Record CTA */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border-gold)] flex items-center justify-center text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0">
            <Mic className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4 className="font-bold text-[var(--wird-text)]">
                التسميع الصوتي الذاتي واكتشاف الأخطاء بـ Gemini
              </h4>
              <span className="text-[11px] text-[var(--wird-muted)]">
                (سورة {surahName} ·{' '}
                {recitationScope === 'all_session' && sessionAyahs.length > 1
                  ? `الآيات ${firstSessionAyahNo}–${lastSessionAyahNo}`
                  : `آية ${ayahNumber}`}
                )
              </span>
            </div>
            <p className="text-[11px] text-[var(--wird-muted)] leading-relaxed">
              سجّل تلاوتك غيباً ليحللها Gemini ويكتشف مواضع الخطأ أو النسيان ويستأذنك قبل إضافة الآيات المتعثرة مع إمكانية تعديل اختيارها
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2">
          {sessionAyahs.length > 1 && (
            <div
              role="group"
              aria-label="نطاق التسميع الصوتي"
              className="inline-flex items-center rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] p-0.5 text-[11px] font-bold"
            >
              <button
                type="button"
                aria-pressed={recitationScope === 'current'}
                onClick={() => setRecitationScope('current')}
                className={`min-h-9 px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap ${
                  recitationScope === 'current'
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] shadow-2xs'
                    : 'text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
                }`}
              >
                الآية الحالية ({ayahNumber})
              </button>
              <button
                type="button"
                aria-pressed={recitationScope === 'all_session'}
                onClick={() => setRecitationScope('all_session')}
                className={`min-h-9 px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap ${
                  recitationScope === 'all_session'
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] shadow-2xs'
                    : 'text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
                }`}
              >
                كل آيات الجلسة ({firstSessionAyahNo}–{lastSessionAyahNo})
              </button>
            </div>
          )}

          {status !== 'recording' ? (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="min-h-11 px-4 py-2 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Mic className="w-4 h-4 shrink-0" />
              <span>{status === 'recorded' || status === 'playing_self' ? 'إعادة تسجيل تسميعي' : 'سجّل تسميعك غيباً'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="min-h-11 px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold inline-flex items-center gap-2 animate-pulse whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 shrink-0" />
              <span>إيقاف التسجيل وكشف الآية ({durationSec} ث)</span>
            </button>
          )}
        </div>
      </div>

      {/* Preferences Strip: Auto-hide during recording + Auto-analyze with Gemini + Manual/Transcript tester toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[var(--wird-border)]/70">
        <div className="flex flex-wrap items-center gap-3.5">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--wird-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoHideOnRecord}
              onChange={(e) => setAutoHideOnRecord(e.target.checked)}
              className="rounded border-[var(--wird-border)] accent-[var(--wird-primary)]"
            />
            <span>إخفاء الآية تلقائياً أثناء التسجيل</span>
          </label>

          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--wird-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoAnalyzeWithGemini}
              onChange={(e) => setAutoAnalyzeWithGemini(e.target.checked)}
              className="rounded border-[var(--wird-border)] accent-[var(--wird-primary)]"
            />
            <span>تحليل التسميع بـ Gemini فور إنهاء التسجيل (مع الاستئذان دائماً قبل الإضافة)</span>
          </label>
        </div>

        <button
          type="button"
          data-testid="toggle-manual-transcript-review"
          onClick={() => setShowTranscriptEditor(prev => !prev)}
          className="min-h-9 px-2.5 py-1 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] text-[11px] font-bold text-[var(--wird-text)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <Edit3 className="w-3.5 h-3.5 text-[var(--wird-accent)]" />
          <span>{showTranscriptEditor ? 'إخفاء محرر النص المسموع' : 'كتابة أو مراجعة نص التسميع لتحليله'}</span>
        </button>
      </div>

      {/* Collapsible Transcript Input / Verification Box (for editing ASR transcript or testing without a physical mic) */}
      {showTranscriptEditor && (
        <div className="rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)]/65 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="recitation-transcript-editor"
              className="font-bold text-[11px] text-[var(--wird-text)]"
            >
              النص المسموع في التسميع (يمكنك مراجعة ما سمعه Gemini أو كتابة تسميعك لاكتشاف الأخطاء):
            </label>
            <span className="text-[11px] text-[var(--wird-muted)]">
              يُقارن بالنص القرآني المحلي الموثّق كلمة بكلمة
            </span>
          </div>
          <textarea
            id="recitation-transcript-editor"
            data-testid="recitation-transcript-input"
            rows={2}
            value={manualTranscriptInput}
            onChange={(e) => setManualTranscriptInput(e.target.value)}
            placeholder="اكتب أو عدّل الكلمات التي سمّعتها هنا ثم اضغط «تحليل التسميع واكتشاف الأخطاء بـ Gemini»..."
            className="w-full rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] px-3 py-2 text-xs font-quran text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)]"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              data-testid="analyze-manual-transcript-btn"
              disabled={isAnalyzing || !manualTranscriptInput.trim()}
              onClick={() =>
                void analyzeRecitationWithGemini({
                  transcriptOverride: manualTranscriptInput,
                })
              }
              className="min-h-11 px-3.5 py-2 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] disabled:opacity-50 text-[var(--wird-primary-ink)] font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              {isAnalyzing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>تحليل النص المسموع واكتشاف الأخطاء بـ Gemini</span>
            </button>
          </div>
        </div>
      )}

      {/* Recorded Audio Controls + Explicit Gemini Analysis Button */}
      {(status === 'recorded' || status === 'playing_self') && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--wird-border)]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={togglePlayRecorded}
              className="min-h-11 px-3.5 py-2 rounded-xl border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-bold inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{status === 'playing_self' ? 'إيقاف صوتي' : `استمع لتسميعك (${durationSec} ث)`}</span>
            </button>

            <button
              type="button"
              data-testid="analyze-recitation-gemini-btn"
              disabled={isAnalyzing}
              onClick={() => void analyzeRecitationWithGemini()}
              className="min-h-11 px-3.5 py-2 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] disabled:opacity-60 text-[var(--wird-primary-ink)] font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              {isAnalyzing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {isAnalyzing
                  ? 'جارٍ تحليل التسميع عبر Gemini...'
                  : 'تحليل التسميع واكتشاف الأخطاء بـ Gemini'}
              </span>
            </button>

            {onPlayQari && (
              <button
                type="button"
                onClick={handleCompareWithQari}
                className="min-h-11 px-3.5 py-2 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-text)] font-bold inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5 text-[var(--wird-accent)]" />
                <span>قارن بتلاوة الشيخ</span>
              </button>
            )}

            <button
              type="button"
              onClick={resetRecording}
              aria-label="مسح التسجيل الصوتي المؤقت"
              className="min-h-11 px-3 py-2 rounded-xl border border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-[var(--wird-text)] inline-flex items-center gap-1 font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>مسح</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
              <Check className="w-3.5 h-3.5" />
              <span>كُشفت الآية للمراجعة الذاتية</span>
            </span>
            {onMarkWeak && (
              <button
                type="button"
                onClick={onMarkWeak}
                className="min-h-10 px-3 py-1.5 rounded-xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)] text-[11px] font-bold text-[var(--wird-text)] inline-flex items-center gap-1"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-[var(--wird-accent)]" />
                <span>سجّل موضع خطأ</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loading Indicator while Gemini analyzes audio */}
      {isAnalyzing && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)]/50 p-3 flex items-center gap-2.5 text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]"
        >
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>
            يستمع Gemini الآن لتسميعك الصوتي ويقارنه بالنص القرآني المحلي الموثّق لاكتشاف أي خطأ أو نسيان...
          </span>
        </div>
      )}

      {/* Mandatory Every-Time Permission & Per-Ayah Customization Modal / Card */}
      {analysisReport && showPermissionModal && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="recitation-permission-modal-title"
          data-testid="recitation-weak-verse-permission-card"
          className="rounded-2xl border-2 border-[var(--wird-accent)] bg-[var(--wird-surface)] p-4 shadow-md space-y-3.5"
        >
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 pb-3 border-b border-[var(--wird-border)]">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--wird-accent-soft)] border border-[var(--wird-border-gold)] flex items-center justify-center text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h5
                    id="recitation-permission-modal-title"
                    className="font-bold text-sm text-[var(--wird-text)]"
                  >
                    استئذان لإضافة الآيات المتعثرة بعد تحليل التسميع بـ Gemini
                  </h5>
                  <span className="px-2 py-0.5 rounded-lg bg-[var(--wird-surface-muted)] border border-[var(--wird-border-gold)] text-[11px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                    الدقة الإجمالية: {analysisReport.overallAccuracyPercent}%
                  </span>
                </div>
                <p className="text-xs text-[var(--wird-muted)] leading-relaxed">
                  {analysisReport.summaryMessageAr}
                </p>
                {analysisReport.recitedTranscript && (
                  <p className="text-[11px] text-[var(--wird-muted)] bg-[var(--wird-surface-muted)] rounded-xl px-2.5 py-1.5 border border-[var(--wird-border)]">
                    <span className="font-bold text-[var(--wird-text)]">ما سمعه Gemini في تسجيلك: </span>
                    <span className="font-quran">«{analysisReport.recitedTranscript}»</span>
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleDeclineAutoAddWeakVerses}
              aria-label="إغلاق نافذة الاستئذان دون إضافة"
              className="self-end sm:self-start min-h-9 min-w-9 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] inline-flex items-center justify-center text-[var(--wird-muted)] hover:text-[var(--wird-text)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Selection Customization Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-xs text-[var(--wird-text)]">
              عدّل الآيات التي ترغب في إضافتها لقائمة الآيات المتعثرة ({selectedForWeakVersesCount} محددة):
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="select-flagged-ayahs-preset"
                onClick={() =>
                  setSelectionDraft(prev => applyWeakVerseDraftPreset(prev, 'errors_only'))
                }
                className="min-h-9 px-2.5 py-1 rounded-xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] text-[11px] font-bold text-[var(--wird-text)]"
              >
                تحديد المتعثرة فقط ({analysisReport.flaggedAyahNumbers.length})
              </button>
              <button
                type="button"
                data-testid="select-all-ayahs-preset"
                onClick={() =>
                  setSelectionDraft(prev => applyWeakVerseDraftPreset(prev, 'all'))
                }
                className="min-h-9 px-2.5 py-1 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] text-[11px] font-bold text-[var(--wird-text)]"
              >
                تحديد الكل ({selectionDraft.length})
              </button>
              <button
                type="button"
                data-testid="select-none-ayahs-preset"
                onClick={() =>
                  setSelectionDraft(prev => applyWeakVerseDraftPreset(prev, 'none'))
                }
                className="min-h-9 px-2.5 py-1 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] text-[11px] font-bold text-[var(--wird-muted)] hover:text-[var(--wird-text)]"
              >
                إلغاء تحديد الكل
              </button>
            </div>
          </div>

          {/* Editable Per-Ayah Checklist with Word-Level Visual Diff */}
          <div className="space-y-2.5 max-h-[52vh] overflow-y-auto pr-0.5">
            {selectionDraft.map(item => {
              const statusBadge =
                item.status === 'mastered'
                  ? {
                      label: `متقنة (${item.accuracyPercent}%)`,
                      cls: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/40',
                    }
                  : item.status === 'minor_slip'
                    ? {
                        label: `تعثر يسير (${item.accuracyPercent}%)`,
                        cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40',
                      }
                    : item.status === 'omitted'
                      ? {
                          label: 'لم تُسمّع في التسجيل',
                          cls: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/40',
                        }
                      : {
                          label: `تحتاج تثبيتاً (${item.accuracyPercent}%)`,
                          cls: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/40',
                        };

              return (
                <div
                  key={item.ayahNumber}
                  data-testid={`recitation-ayah-row-${item.ayahNumber}`}
                  className={`rounded-2xl border p-3 transition-colors space-y-2 ${
                    item.selectedForWeakVerses
                      ? 'border-[var(--wird-accent)] bg-[var(--wird-accent-soft)]/35'
                      : 'border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/55'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        data-testid={`recitation-ayah-checkbox-${item.ayahNumber}`}
                        aria-label={`تحديد الآية ${item.ayahNumber} للإضافة إلى الآيات المتعثرة`}
                        checked={item.selectedForWeakVerses}
                        onChange={() =>
                          setSelectionDraft(prev =>
                            toggleWeakVerseDraftSelection(prev, item.ayahNumber)
                          )
                        }
                        className="w-4 h-4 rounded border-[var(--wird-border-strong)] accent-[var(--wird-primary)]"
                      />
                      <span className="font-bold text-xs text-[var(--wird-text)]">
                        سورة {surahName} · الآية {item.ayahNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold ${statusBadge.cls}`}
                      >
                        {statusBadge.label}
                      </span>
                      {item.alreadyInWeakVerses && (
                        <span className="px-2 py-0.5 rounded-lg border border-[var(--wird-border-gold)] bg-[var(--wird-surface)] text-[10px] font-bold text-[var(--wird-muted)]">
                          مُوثّقة مسبقاً
                        </span>
                      )}
                    </label>

                    <span className="text-[11px] font-semibold text-[var(--wird-muted)]">
                      {item.selectedForWeakVerses ? 'ستُضاف للآيات المتعثرة' : 'لن تُضاف'}
                    </span>
                  </div>

                  {/* Word-by-word verified local Quran diff */}
                  <div className="rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] px-3 py-2 text-right font-quran text-base leading-loose flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    {item.wordDiffs.map((wd, wIdx) => (
                      <span
                        key={`${item.ayahNumber}-w-${wIdx}`}
                        className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 ${
                          wd.state === 'matched'
                            ? 'text-[var(--wird-text)]'
                            : wd.state === 'substituted'
                              ? 'bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/40 font-bold'
                              : 'bg-rose-500/15 text-rose-900 dark:text-rose-200 border border-rose-500/35 underline decoration-wavy'
                        }`}
                        title={
                          wd.state === 'matched'
                            ? 'نُطقت بشكل صحيح'
                            : wd.state === 'substituted'
                              ? `أبدلت بـ: ${wd.spokenWord || '—'}`
                              : 'كلمة منسية أو لم تُنطق'
                        }
                      >
                        <span>{wd.word}</span>
                        {wd.state === 'substituted' && wd.spokenWord && (
                          <span className="font-sans text-[10px] opacity-85">
                            (نُطقت: {wd.spokenWord})
                          </span>
                        )}
                      </span>
                    ))}
                  </div>

                  {/* Error diagnosis + editable note when selected */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`font-semibold ${
                        item.hasDetectedError
                          ? 'text-amber-800 dark:text-[var(--wird-accent)]'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      تشخيص Gemini: {item.errorSummaryAr}
                    </span>

                    {item.selectedForWeakVerses && (
                      <input
                        type="text"
                        aria-label={`ملاحظة التعثر للآية ${item.ayahNumber}`}
                        value={item.customNoteAr}
                        onChange={(e) =>
                          setSelectionDraft(prev =>
                            updateWeakVerseDraftNote(prev, item.ayahNumber, e.target.value)
                          )
                        }
                        placeholder="ملاحظة تحفظ مع الآية المتعثرة..."
                        className="sm:w-72 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] px-2.5 py-1 text-[11px] text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)]"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Permission Decision Footer: Approve Selected vs Decline Automatic Addition */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--wird-border)]">
            <p className="text-[11px] text-[var(--wird-muted)]">
              لن يتم حفظ أي آية في مركز المراجعة العاجلة إلا بعد ضغطك على زر الموافقة أدناه.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="decline-add-analyzed-weak-verses"
                onClick={handleDeclineAutoAddWeakVerses}
                disabled={isSavingWeakVerses}
                className="min-h-11 px-3.5 py-2 rounded-xl border border-[var(--wird-border-strong)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] text-xs font-bold text-[var(--wird-text)] transition-colors"
              >
                رفض الإضافة التلقائية (اكتفِ بالتقرير)
              </button>

              <button
                type="button"
                data-testid="confirm-add-analyzed-weak-verses"
                onClick={() => void handleApproveAndAddSelectedWeakVerses()}
                disabled={isSavingWeakVerses || selectedForWeakVersesCount === 0}
                className="min-h-11 px-4 py-2 rounded-xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] disabled:opacity-50 text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs"
              >
                {isSavingWeakVerses ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  موافقة وإضافة الآيات المحددة ({selectedForWeakVersesCount})
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Post-Decision Summary Banner with Re-Open Button */}
      {analysisReport && !showPermissionModal && (
        <div
          data-testid="recitation-analysis-post-decision-bar"
          className="rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)]/75 p-3 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--wird-text)]">
              {savedConfirmMessage || analysisReport.summaryMessageAr}
            </span>
          </div>
          <button
            type="button"
            data-testid="reopen-recitation-permission-modal-btn"
            onClick={() => setShowPermissionModal(true)}
            className="min-h-10 px-3 py-1.5 rounded-xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface)] hover:border-[var(--wird-accent)] text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] whitespace-nowrap transition-colors"
          >
            مراجعة التقرير وتعديل الآيات المضافة ({selectedForWeakVersesCount})
          </button>
        </div>
      )}

      {(errorMsg || analysisError) && (
        <p role="alert" className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
          {errorMsg || analysisError}
        </p>
      )}
    </section>
  );
};
