import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Headphones,
  Loader2,
  Pause,
  Play,
  Square,
  Video,
  X,
} from 'lucide-react';
import { buildYouTubeNoCookieEmbedUrl } from '../../data/adhkarRuqyahSheikhAudio';
import {
  ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT,
  downloadRealSheikhUrlToOfflineCache,
  isRealSheikhUrlCachedOffline,
} from '../../services/adhkarRuqyahAudioService';

export interface RealSheikhOption {
  id: string;
  nameAr: string;
  subtitleAr: string;
  durationAr: string;
  mp3Url: string;
  trackLabelAr: string;
  youtubeVideoId?: string;
  youtubeTitleAr?: string;
}

interface RealSheikhAudioDeckProps {
  sectionLabelAr: string;
  selectAriaLabel: string;
  options: RealSheikhOption[];
  selectedSheikhId: string;
  onSelectSheikh: (sheikhId: string) => void;
  isPlayingThis: boolean;
  isPausedThis: boolean;
  isLoadingThis: boolean;
  onPlayOrToggleMp3: (option: RealSheikhOption) => void;
  onStopMp3: () => void;
  onToast?: (message: string, type?: 'success' | 'info' | 'warn' | 'error') => void;
  testId?: string;
}

/**
 * Compact Editorial Multi-Sheikh Real Human Audio Deck.
 * Supports:
 * - Instant switching between multiple verified real human Sheikhs (default: Mishary Alafasy).
 * - Direct CORS MP3 playback routed through the host view's single managed audio engine.
 * - One-click offline caching in Cache Storage (`wird-app-adhkar-ruqyah-audio-v1`).
 * - Optional privacy-enhanced `youtube-nocookie.com` embed for official Sheikh recordings
 *   (specifically the 3 official Sheikh Mishary Alafasy videos requested by the user).
 */
export const RealSheikhAudioDeck: React.FC<RealSheikhAudioDeckProps> = ({
  sectionLabelAr,
  selectAriaLabel,
  options,
  selectedSheikhId,
  onSelectSheikh,
  isPlayingThis,
  isPausedThis,
  isLoadingThis,
  onPlayOrToggleMp3,
  onStopMp3,
  onToast,
  testId,
}) => {
  const activeOption = options.find(o => o.id === selectedSheikhId) ?? options[0];
  const [showYouTubePlayer, setShowYouTubePlayer] = useState(false);
  const [isCachedOffline, setIsCachedOffline] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  // Close YouTube embed if switching to a Sheikh/category without a YouTube recording
  useEffect(() => {
    if (!activeOption?.youtubeVideoId) {
      setShowYouTubePlayer(false);
    }
  }, [activeOption?.youtubeVideoId]);

  useEffect(() => {
    if (!activeOption?.mp3Url) return;
    let mounted = true;
    const check = () => {
      void isRealSheikhUrlCachedOffline(activeOption.mp3Url).then(hit => {
        if (mounted) setIsCachedOffline(hit);
      });
    };
    check();
    window.addEventListener(ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT, check);
    return () => {
      mounted = false;
      window.removeEventListener(ADHKAR_RUQYAH_OFFLINE_CHANGED_EVENT, check);
    };
  }, [activeOption?.mp3Url]);

  if (!activeOption) return null;

  const handleDownloadOffline = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const ok = await downloadRealSheikhUrlToOfflineCache(activeOption.mp3Url);
      if (ok) {
        setIsCachedOffline(true);
        onToast?.(`تم حفظ «${activeOption.trackLabelAr}» للاستماع دون إنترنت.`, 'success');
      } else {
        onToast?.('تعذر حفظ التسجيل الصوتي للشيخ حالياً؛ تأكد من الاتصال بالإنترنت.', 'warn');
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handleToggleYouTube = () => {
    if (!showYouTubePlayer && (isPlayingThis || isPausedThis)) {
      onStopMp3();
    }
    setShowYouTubePlayer(prev => !prev);
  };

  return (
    <div
      data-testid={testId}
      className="rounded-2xl border border-[var(--wird-border-gold)]/55 bg-[var(--wird-surface-muted)] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
            <Headphones className="w-4 h-4 shrink-0" />
            <span>{sectionLabelAr}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11px]">{activeOption.durationAr}</span>
            {isCachedOffline && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>محفوظ دون نت</span>
                </span>
              </>
            )}
          </div>
          <p className="text-[11px] text-[var(--wird-muted)] leading-relaxed truncate">
            {activeOption.nameAr} — {activeOption.subtitleAr}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
          <select
            aria-label={selectAriaLabel}
            value={activeOption.id}
            onChange={e => onSelectSheikh(e.target.value)}
            className="min-h-11 w-full sm:w-auto sm:max-w-[230px] px-3 rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] text-xs font-bold text-[var(--wird-text)] focus:outline-none focus:ring-2 focus:ring-[var(--wird-accent)]"
          >
            {options.map(opt => (
              <option key={opt.id} value={opt.id}>
                {opt.nameAr} ({opt.durationAr})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              if (showYouTubePlayer) setShowYouTubePlayer(false);
              onPlayOrToggleMp3(activeOption);
            }}
            disabled={isLoadingThis}
            className={`min-h-11 flex-1 sm:flex-initial justify-center px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60 ${
              isPlayingThis
                ? 'bg-[var(--wird-accent)] text-[var(--wird-accent-ink)]'
                : 'bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)]'
            }`}
          >
            {isLoadingThis ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>جارٍ التشغيل</span>
              </>
            ) : isPlayingThis ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>إيقاف مؤقت</span>
              </>
            ) : isPausedThis ? (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>استئناف</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>استماع بصوت الشيخ</span>
              </>
            )}
          </button>

          {(isPlayingThis || isPausedThis) && (
            <button
              type="button"
              aria-label="إيقاف تسجيل الشيخ"
              onClick={onStopMp3}
              className="min-h-11 px-3 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-xs font-bold text-[var(--wird-text)] inline-flex items-center justify-center gap-1 hover:border-rose-500/40 whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5" />
              <span>إيقاف</span>
            </button>
          )}

          {!isCachedOffline && (
            <button
              type="button"
              onClick={() => void handleDownloadOffline()}
              disabled={isDownloading}
              aria-label={`حفظ ${activeOption.trackLabelAr} دون إنترنت`}
              className="min-h-11 flex-1 sm:flex-initial justify-center px-3 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] hover:border-[var(--wird-border-gold)] text-xs font-bold text-[var(--wird-text)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {isDownloading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>جارٍ الحفظ…</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
                  <span>حفظ دون نت</span>
                </>
              )}
            </button>
          )}

          {activeOption.youtubeVideoId && (
            <button
              type="button"
              aria-expanded={showYouTubePlayer}
              onClick={handleToggleYouTube}
              className={`min-h-11 w-full sm:w-auto justify-center px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                showYouTubePlayer
                  ? 'border-[var(--wird-accent)] bg-[var(--wird-accent-soft)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
                  : 'border-[var(--wird-border)] bg-[var(--wird-surface)] text-[var(--wird-text)] hover:border-[var(--wird-border-gold)]'
              }`}
            >
              {showYouTubePlayer ? <X className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />}
              <span>{showYouTubePlayer ? 'إغلاق يوتيوب' : 'التسجيل الرسمي (يوتيوب)'}</span>
            </button>
          )}
        </div>
      </div>

      {showYouTubePlayer && activeOption.youtubeVideoId && (
        <div
          data-testid="real-sheikh-youtube-embed"
          className="pt-2 border-t border-[var(--wird-border)] space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--wird-muted)]">
            <span className="font-bold text-[var(--wird-text)]">
              {activeOption.youtubeTitleAr || activeOption.trackLabelAr}
            </span>
            <a
              href={`https://youtu.be/${activeOption.youtubeVideoId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:underline"
            >
              <span>فتح على يوتيوب</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="relative w-full max-w-xl mx-auto aspect-video rounded-xl overflow-hidden bg-black/90 border border-[var(--wird-border)]">
            <iframe
              src={buildYouTubeNoCookieEmbedUrl(activeOption.youtubeVideoId)}
              title={activeOption.youtubeTitleAr || activeOption.trackLabelAr}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </div>
  );
};
