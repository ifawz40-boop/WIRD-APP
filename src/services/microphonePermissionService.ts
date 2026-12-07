/**
 * Real Microphone Permission Policy & Browser Hardware State Manager
 * for WIRD Voice Recitation & Gemini Audio Analysis.
 *
 * Supports native-app permission scopes:
 * - 'while_using': Granted for the active browser/app session (sessionStorage)
 * - 'always': Persisted across app launches on this device (localStorage)
 * - 'once': Authorized for this single recording attempt only (re-prompts next time)
 * - 'denied_once': User declined right now — NEVER permanently blocks; re-prompts
 *   cleanly the next time the user tries to use voice recitation.
 */

export type MicrophoneGrantScope = 'always' | 'while_using' | 'once';

export type MicrophonePermissionPolicy =
  | 'unset'
  | 'always'
  | 'while_using'
  | 'once'
  | 'denied_once';

export type BrowserMicrophoneState = 'granted' | 'prompt' | 'denied' | 'unsupported';

export type MicrophoneErrorKind =
  | 'permission_denied'
  | 'not_found'
  | 'not_readable'
  | 'insecure_context'
  | 'unsupported'
  | 'unknown';

export interface ClassifiedMicrophoneError {
  kind: MicrophoneErrorKind;
  titleAr: string;
  messageAr: string;
  stepsAr: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface MicrophoneStoragePair {
  local?: StorageLike | null;
  session?: StorageLike | null;
}

export const MICROPHONE_POLICY_LOCAL_KEY = 'wird.microphone.permissionPolicy.v1';
export const MICROPHONE_SESSION_GRANT_KEY = 'wird.microphone.sessionGrant.v1';

function resolveStorages(override?: MicrophoneStoragePair): MicrophoneStoragePair {
  if (override) return override;
  let local: StorageLike | null = null;
  let session: StorageLike | null = null;
  try {
    if (typeof localStorage !== 'undefined') local = localStorage;
  } catch {
    local = null;
  }
  try {
    if (typeof sessionStorage !== 'undefined') session = sessionStorage;
  } catch {
    session = null;
  }
  return { local, session };
}

export function loadSavedMicrophonePolicy(storageOverride?: MicrophoneStoragePair): MicrophonePermissionPolicy {
  const { local, session } = resolveStorages(storageOverride);
  try {
    if (local?.getItem(MICROPHONE_POLICY_LOCAL_KEY) === 'always') {
      return 'always';
    }
  } catch {
    // ignore storage read errors
  }
  try {
    if (session?.getItem(MICROPHONE_SESSION_GRANT_KEY) === 'while_using') {
      return 'while_using';
    }
  } catch {
    // ignore storage read errors
  }
  return 'unset';
}

export function applyMicrophonePermissionChoice(
  choice: MicrophoneGrantScope | 'deny',
  storageOverride?: MicrophoneStoragePair
): MicrophonePermissionPolicy {
  const { local, session } = resolveStorages(storageOverride);

  if (choice === 'always') {
    try {
      local?.setItem(MICROPHONE_POLICY_LOCAL_KEY, 'always');
      session?.removeItem(MICROPHONE_SESSION_GRANT_KEY);
    } catch {
      // ignore storage write errors
    }
    return 'always';
  }

  if (choice === 'while_using') {
    try {
      local?.removeItem(MICROPHONE_POLICY_LOCAL_KEY);
      session?.setItem(MICROPHONE_SESSION_GRANT_KEY, 'while_using');
    } catch {
      // ignore storage write errors
    }
    return 'while_using';
  }

  // Both 'once' and 'deny' clear persistent grants so the next recording prompts again
  try {
    local?.removeItem(MICROPHONE_POLICY_LOCAL_KEY);
    session?.removeItem(MICROPHONE_SESSION_GRANT_KEY);
  } catch {
    // ignore storage write errors
  }
  return choice === 'once' ? 'once' : 'denied_once';
}

export function revokeMicrophonePermissionPolicy(
  storageOverride?: MicrophoneStoragePair
): MicrophonePermissionPolicy {
  const { local, session } = resolveStorages(storageOverride);
  try {
    local?.removeItem(MICROPHONE_POLICY_LOCAL_KEY);
    session?.removeItem(MICROPHONE_SESSION_GRANT_KEY);
  } catch {
    // ignore storage write errors
  }
  return 'unset';
}

/**
 * Determines whether the in-app OS-style permission modal must be shown before calling getUserMedia.
 * - Always prompts when unset, denied_once, or once (single-use grant was only for prior attempt).
 * - Always prompts when the browser reports 'denied' so the user sees actionable recovery steps.
 * - Skips the modal only when the user explicitly chose 'always' or 'while_using' AND the browser
 *   has not blocked microphone access.
 */
export function shouldShowMicrophonePermissionPrompt(
  policy: MicrophonePermissionPolicy,
  browserState: BrowserMicrophoneState
): boolean {
  if (browserState === 'denied') return true;
  if (policy === 'always' || policy === 'while_using') return false;
  return true;
}

export function getMicrophonePolicyLabelAr(
  policy: MicrophonePermissionPolicy,
  browserState: BrowserMicrophoneState
): string {
  if (browserState === 'denied') return 'محظور من المتصفح';
  switch (policy) {
    case 'always':
      return 'مسموح دائماً';
    case 'while_using':
      return 'أثناء الاستخدام';
    case 'once':
      return 'مرة واحدة فقط';
    case 'denied_once':
      return 'مرفوض مؤقتاً';
    default:
      return 'يُطلب عند التسجيل';
  }
}

export async function queryBrowserMicrophoneState(): Promise<BrowserMicrophoneState> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }
  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const status = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (status.state === 'granted' || status.state === 'prompt' || status.state === 'denied') {
        return status.state;
      }
    }
  } catch {
    // Safari / Firefox / restricted iframes may throw on permissions.query('microphone')
  }
  return 'prompt';
}

export function classifyMicrophoneError(error: unknown): ClassifiedMicrophoneError {
  const errName =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name || '')
      : '';
  const errMessage =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message || '')
      : String(error || '');
  const combined = `${errName} ${errMessage}`.toLowerCase();

  if (
    errName === 'NotAllowedError' ||
    errName === 'PermissionDeniedError' ||
    combined.includes('permission denied') ||
    combined.includes('not allowed')
  ) {
    return {
      kind: 'permission_denied',
      titleAr: 'لم يتم منح إذن الميكروفون من المتصفح',
      messageAr:
        'رفض المتصفح أو النظام الوصول للميكروفون، أو أنه محظور في إعدادات الموقع الحالية.',
      stepsAr: [
        'اضغط على أيقونة القفل أو الميكروفون بجوار رابط الموقع في أعلى المتصفح.',
        'غيّر إذن «الميكروفون» (Microphone) إلى «سماح» (Allow).',
        'اضغط زر «إعادة طلب الإذن الآن» بالأسفل لبدء التسميع الصوتي مباشرة.',
      ],
    };
  }

  if (
    errName === 'NotFoundError' ||
    errName === 'DevicesNotFoundError' ||
    combined.includes('requested device not found')
  ) {
    return {
      kind: 'not_found',
      titleAr: 'لم يتم العثور على ميكروفون متصل',
      messageAr:
        'تأكد من توصيل سماعة أو ميكروفون فعال بجهازك ثم أعد المحاولة، أو استخدم التسميع النصي.',
      stepsAr: [
        'تأكد أن الميكروفون مفعّل في إعدادات الصوت بجهازك.',
        'أعد توصيل السماعة أو اختر ميكروفون الجهاز الافتراضي.',
      ],
    };
  }

  if (errName === 'NotReadableError' || errName === 'TrackStartError') {
    return {
      kind: 'not_readable',
      titleAr: 'الميكروفون مستخدم في تطبيق آخر',
      messageAr:
        'تطبيق أو مكالمة أخرى تستخدم الميكروفون حالياً؛ أغلقه مؤقتاً ثم أعد المحاولة.',
      stepsAr: [
        'أغلق أي مكالمة صوتية أو تطبيق تسجيل آخر يعمل في الخلفية.',
        'اضغط «إعادة طلب الإذن الآن» للمتابعة.',
      ],
    };
  }

  if (errName === 'SecurityError' || combined.includes('secure context') || combined.includes('https')) {
    return {
      kind: 'insecure_context',
      titleAr: 'يلزم اتصال آمن (HTTPS) لتشغيل الميكروفون',
      messageAr:
        'المتصفح يمنع الوصول للميكروفون إلا عبر رابط آمن HTTPS أو نافذة تطبيق مستقلة.',
      stepsAr: [
        'افتح التطبيق عبر رابط HTTPS آمن أو من الشاشة الرئيسية.',
        'يمكنك أيضاً استخدام التسميع النصي لتحليل الأخطاء بـ Gemini فوراً.',
      ],
    };
  }

  if (combined.includes('unsupported') || combined.includes('mediarecorder')) {
    return {
      kind: 'unsupported',
      titleAr: 'المتصفح الحالي لا يدعم التسجيل المباشر',
      messageAr:
        'استخدم متصفح Chrome أو Safari أو Edge الحديث للتسجيل الصوتي، أو استخدم التسميع النصي.',
      stepsAr: [
        'حدّث المتصفح أو افتح تطبيق وِرد في Chrome / Safari.',
        'أو اضغط على «التسميع بالكتابة» بالأسفل لتحليل تسميعك عبر Gemini.',
      ],
    };
  }

  return {
    kind: 'unknown',
    titleAr: 'تعذر تفعيل الميكروفون حالياً',
    messageAr:
      'حدث خطأ غير متوقع أثناء طلب الوصول للميكروفون؛ يمكنك إعادة المحاولة أو استخدام التسميع النصي.',
    stepsAr: [
      'تحقق من سماح المتصفح باستخدام الميكروفون ثم اضغط «إعادة طلب الإذن الآن».',
    ],
  };
}
