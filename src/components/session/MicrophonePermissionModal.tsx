import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  BrowserMicrophoneState,
  ClassifiedMicrophoneError,
  MicrophoneGrantScope,
  MicrophonePermissionPolicy,
} from '../../services/microphonePermissionService';

interface MicrophonePermissionModalProps {
  isOpen: boolean;
  isRequesting: boolean;
  currentPolicy: MicrophonePermissionPolicy;
  browserState: BrowserMicrophoneState;
  hardwareError: ClassifiedMicrophoneError | null;
  onSelectGrant: (scope: MicrophoneGrantScope) => void;
  onDeny: () => void;
  onClose: () => void;
  onUseTextFallback?: () => void;
}

export const MicrophonePermissionModal: React.FC<MicrophonePermissionModalProps> = ({
  isOpen,
  isRequesting,
  currentPolicy,
  browserState,
  hardwareError,
  onSelectGrant,
  onDeny,
  onClose,
  onUseTextFallback,
}) => {
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => {
      primaryBtnRef.current?.focus();
    }, 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isRequesting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, isRequesting, onClose]);

  if (!isOpen) return null;

  const isBlockedRecovery =
    hardwareError !== null || browserState === 'denied' || browserState === 'unsupported';

  const modalNode = (
    <div
      className="fixed inset-0 z-[98] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4"
      onClick={() => {
        if (!isRequesting) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="mic-permission-modal-title"
        data-testid="microphone-permission-modal"
        dir="rtl"
        onClick={event => event.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface)] p-5 sm:p-6 shadow-2xl space-y-4 text-right"
      >
        {/* Top Close & Emblem */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                isBlockedRecovery
                  ? 'bg-rose-500/10 border-rose-500/35 text-rose-700 dark:text-rose-300'
                  : 'bg-[var(--wird-accent-soft)] border-[var(--wird-border-gold)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)]'
              }`}
            >
              {isBlockedRecovery ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </div>
            <div className="space-y-0.5">
              <span className="text-[11px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
                إذن الميكروفون · التسميع الصوتي
              </span>
              <h3
                id="mic-permission-modal-title"
                className="text-base font-bold text-[var(--wird-text)] leading-snug"
              >
                {isBlockedRecovery
                  ? hardwareError?.titleAr || 'الميكروفون محظور في إعدادات المتصفح'
                  : 'السماح لتطبيق وِرد بالوصول إلى الميكروفون؟'}
              </h3>
            </div>
          </div>

          <button
            type="button"
            disabled={isRequesting}
            onClick={onClose}
            aria-label="إغلاق نافذة إذن الميكروفون"
            className="min-h-10 min-w-10 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] inline-flex items-center justify-center text-[var(--wird-muted)] hover:text-[var(--wird-text)] shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Explanation */}
        {isBlockedRecovery ? (
          <div className="space-y-3">
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/30 bg-rose-500/8 px-3.5 py-3 text-xs text-rose-800 dark:text-rose-200 leading-relaxed flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {hardwareError?.messageAr ||
                  'المتصفح يحظر حالياً الوصول إلى الميكروفون لهذا الموقع؛ اتبع الخطوات البسيطة أدناه لتفعيله.'}
              </span>
            </div>

            <ol className="space-y-2 rounded-2xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-4 py-3 text-xs text-[var(--wird-text)] list-decimal list-inside leading-relaxed">
              {(
                hardwareError?.stepsAr || [
                  'اضغط على أيقونة القفل أو الميكروفون بجوار رابط الموقع في شريط المتصفح.',
                  'غيّر إذن «الميكروفون» (Microphone) إلى «سماح» (Allow).',
                  'اضغط زر «إعادة طلب الإذن الآن» بالأسفل لبدء التسميع الصوتي.',
                ]
              ).map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>

            <div className="flex flex-col gap-2 pt-1">
              <button
                ref={primaryBtnRef}
                type="button"
                data-testid="mic-perm-retry"
                disabled={isRequesting}
                onClick={() => onSelectGrant(currentPolicy === 'always' ? 'always' : 'while_using')}
                className="min-h-12 w-full px-4 py-2.5 rounded-2xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {isRequesting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>{isRequesting ? 'جارٍ التحقق من الميكروفون...' : 'إعادة طلب إذن الميكروفون الآن'}</span>
              </button>

              {onUseTextFallback && (
                <button
                  type="button"
                  data-testid="mic-perm-fallback-text"
                  disabled={isRequesting}
                  onClick={() => {
                    onClose();
                    onUseTextFallback();
                  }}
                  className="min-h-11 w-full px-4 py-2 rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] text-[var(--wird-text)] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Edit3 className="w-4 h-4 text-[var(--wird-accent)]" />
                  <span>التسميع بالكتابة بدلاً من الميكروفون</span>
                </button>
              )}

              <button
                type="button"
                disabled={isRequesting}
                onClick={onDeny}
                className="min-h-10 w-full px-4 py-2 rounded-2xl text-xs font-semibold text-[var(--wird-muted)] hover:text-[var(--wird-text)] transition-colors"
              >
                إغلاق الآن
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            <p className="text-xs text-[var(--wird-muted)] leading-relaxed">
              يُستخدم الميكروفون فقط أثناء ضغطك على زر التسجيل لتسميع الآيات وتحليل الأخطاء عبر Gemini، ولا يُسجَّل أي صوت في الخلفية مطلقاً.
            </p>

            {/* Privacy Assurance Strip */}
            <div className="flex items-center gap-2 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] px-3 py-2 text-[11px] text-[var(--wird-muted)]">
              <ShieldCheck className="w-4 h-4 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
              <span>يمكنك تغيير هذا الإذن أو إلغاؤه في أي وقت؛ وإذا رفضت الآن فسيُطلب منك مجدداً عند التسجيل.</span>
            </div>

            {/* Stacked OS-Style Permission Choices */}
            <div className="flex flex-col gap-2 pt-0.5">
              <button
                ref={primaryBtnRef}
                type="button"
                data-testid="mic-perm-while-using"
                disabled={isRequesting}
                onClick={() => onSelectGrant('while_using')}
                className="min-h-12 w-full px-4 py-2.5 rounded-2xl bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] text-[var(--wird-primary-ink)] text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-colors disabled:opacity-60"
              >
                {isRequesting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>السماح أثناء استخدام التطبيق فقط</span>
              </button>

              <button
                type="button"
                data-testid="mic-perm-always"
                disabled={isRequesting}
                onClick={() => onSelectGrant('always')}
                className="min-h-12 w-full px-4 py-2.5 rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-accent-soft)] hover:border-[var(--wird-accent)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>السماح دائماً على هذا الجهاز</span>
              </button>

              <button
                type="button"
                data-testid="mic-perm-once"
                disabled={isRequesting}
                onClick={() => onSelectGrant('once')}
                className="min-h-12 w-full px-4 py-2.5 rounded-2xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] hover:border-[var(--wird-accent)] text-[var(--wird-text)] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Clock className="w-4 h-4 text-[var(--wird-muted)]" />
                <span>السماح هذه المرة فقط</span>
              </button>

              <button
                type="button"
                data-testid="mic-perm-deny"
                disabled={isRequesting}
                onClick={onDeny}
                className="min-h-11 w-full px-4 py-2 rounded-2xl text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/8 transition-colors disabled:opacity-50"
              >
                عدم السماح
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalNode, document.body)
    : modalNode;
};
