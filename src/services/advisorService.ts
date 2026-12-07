import { DailyLog, UserProfile, PortionStatusRecord, WeakVerseItem, MemorizationPlan } from '../types/quran';
import type { EngineGeneratedPlan } from './planningEngine';
import type { WirdThemePreferences } from './themePreferences';
import type { AgentActionProposal, ExecutedAgentActionRecord } from './wirdAgentExecutor';
import { StorageService } from './storageService';
import { getLocalDateString } from './unifiedPortionService';
import { getUnifiedAudioPreferences } from './audioPreferences';
import { getSavedMushafSpreadMode, getSavedMushafTafsirLayout } from './mushafSpreadService';
import { getReadingKhatmaProgress, readAllReadingKhatmas } from './readingKhatmaService';
import { readMushafRibbons } from './mushafRibbonBookmarksService';

export type AdvisorThinkingMode = 'balanced' | 'deep';

export interface AdvisorStatus {
  available: boolean;
  mode: 'gemini_live' | 'unavailable';
  model: string;
  supportsThinking: boolean;
  supportsStreaming: boolean;
  supportsActions?: boolean;
  message: string;
}

export interface AdvisorChatTurn {
  id: string;
  sender: 'user' | 'advisor';
  text: string;
  thoughts?: string;
  thinkingMode?: AdvisorThinkingMode;
  model?: string;
  actions?: ExecutedAgentActionRecord[];
  isError?: boolean;
  errorCode?: string;
  timestamp?: string;
}

export interface AdvisorResponse {
  success: boolean;
  text: string;
  thoughts?: string;
  model?: string;
  thinkingMode?: AdvisorThinkingMode;
  actions?: AgentActionProposal[];
  code?: 'SUCCESS' | 'QUOTA_EXHAUSTED' | 'RATE_LIMITED' | 'SERVICE_OVERLOADED' | 'MODEL_NOT_FOUND' | 'KEY_MISSING' | 'KEY_INVALID' | 'API_ERROR' | 'ABORTED';
  errorMessage?: string;
}

export interface AnonymousAdvisorMetrics {
  todayDate?: string;
  goal?: string;
  activePlanTitle?: string;
  memorizedAyahsCount?: number;
  trackedPortionsCount?: number;
  weakVersesCount?: number;
  retentionScore?: number;
  dueRevisionsCount?: number;
  streakDays?: number;
  dailyTargetMinutes?: number;
  weeklyMinutes?: number;
  weeklyActiveDays?: number;
  weeklyPagesReviewed?: number;
  weeklyAyahsMemorized?: number;
  duePortionRefs?: string[];
  weakVerseRefs?: string[];
  currentSettings?: {
    theme?: string;
    design?: string;
    preferredReciter?: string;
    playbackRate?: number;
    mushafSpreadMode?: string;
    tafsirDesktopLayout?: string;
  };
  enginePlansSummary?: Array<{
    id: string;
    title: string;
    isActive: boolean;
    isPaused: boolean;
    startSurah: number;
    endSurah: number;
    projectedEndDate: string;
  }>;
  readingKhatmasSummary?: Array<{
    id: string;
    title?: string;
    isActive: boolean;
    isPaused: boolean;
    completedPages: number;
    totalScopePages: number;
    nextPage: number;
  }>;
  mushafRibbonsSummary?: Array<{
    id: string;
    label: string;
    page?: number | null;
  }>;
}

export interface AdvisorStreamCallbacks {
  onThoughtDelta?: (chunk: string) => void;
  onAnswerDelta?: (chunk: string) => void;
  onActionProposal?: (action: AgentActionProposal) => void;
}

const ADVISOR_CHAT_STORAGE_KEY = 'wird.advisor.chat.v1';
const MAX_PERSISTED_CHAT_TURNS = 40;
const MAX_CHAT_WIRE_BYTES = 14_800;
const MAX_CHAT_HISTORY_ITEMS = 12;
const MAX_CHAT_HISTORY_ITEM_CHARS = 1_100;
const STREAM_REQUEST_TIMEOUT_MS = 70_000;

function makeTurnId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadSavedAdvisorChat(): AdvisorChatTurn[] {
  try {
    const scopedKey = StorageService.resolveScopedKey(ADVISOR_CHAT_STORAGE_KEY);
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(scopedKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];

    const valid = parsed
      .filter((item): item is AdvisorChatTurn =>
        Boolean(
          item &&
            typeof item === 'object' &&
            (item.sender === 'user' || item.sender === 'advisor') &&
            (typeof item.text === 'string' && (item.text.trim().length > 0 || (Array.isArray(item.actions) && item.actions.length > 0))) &&
            item.id !== 'welcome'
        )
      )
      .slice(-MAX_PERSISTED_CHAT_TURNS)
      .map((item, idx): AdvisorChatTurn => ({
        id: typeof item.id === 'string' && item.id ? item.id : `restored-${idx}`,
        sender: item.sender,
        text: item.text,
        thoughts: typeof item.thoughts === 'string' ? item.thoughts : undefined,
        thinkingMode: item.thinkingMode === 'deep' ? 'deep' : item.thinkingMode === 'balanced' ? 'balanced' : undefined,
        model: typeof item.model === 'string' ? item.model : undefined,
        actions: Array.isArray(item.actions) ? item.actions.slice(0, 5) : undefined,
        isError: Boolean(item.isError),
        errorCode: typeof item.errorCode === 'string' ? item.errorCode : undefined,
        timestamp: typeof item.timestamp === 'string' ? item.timestamp : undefined,
      }));

    return valid;
  } catch {
    return [];
  }
}

export function saveAdvisorChat(turns: AdvisorChatTurn[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const scopedKey = StorageService.resolveScopedKey(ADVISOR_CHAT_STORAGE_KEY);
    const bounded = turns
      .filter((t) => !t.isError && (t.text.trim().length > 0 || (t.actions && t.actions.length > 0)))
      .slice(-MAX_PERSISTED_CHAT_TURNS);
    if (bounded.length === 0) {
      localStorage.removeItem(scopedKey);
      return;
    }
    localStorage.setItem(scopedKey, JSON.stringify(bounded));
  } catch {
    // Ignore storage quota errors on auxiliary chat log
  }
}

export function clearAdvisorChat(): AdvisorChatTurn[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const scopedKey = StorageService.resolveScopedKey(ADVISOR_CHAT_STORAGE_KEY);
      localStorage.removeItem(scopedKey);
    }
  } catch {
    // Ignore restricted storage
  }
  return [];
}

/**
 * Builds rich, strictly anonymized study + live app state context from the user's real WIRD data
 * (never includes personal names, email, or raw verse text — Surah/Ayah refs and safe IDs only).
 */
export function buildRichAdvisorContext(params: {
  profile: UserProfile;
  plans: MemorizationPlan[];
  enginePlans?: EngineGeneratedPlan[];
  logs: DailyLog[];
  portions: PortionStatusRecord[];
  weakVerses: WeakVerseItem[];
  themePrefs?: WirdThemePreferences;
}): AnonymousAdvisorMetrics {
  const { profile, plans, enginePlans = [], logs, portions, weakVerses, themePrefs } = params;
  const activeEnginePlan = enginePlans.find((p) => p.isActive) || enginePlans[0];
  const activePlan = activeEnginePlan || plans.find((p) => p.isActive) || plans[0];
  const todayIso = getLocalDateString();

  const recentLogs = logs.slice(-7);
  const weeklyActiveDays = recentLogs.filter(
    (l) => (l.minutesSpent || 0) > 0 || (l.memorizedAyahsCount || 0) > 0 || (l.reviewedPagesCount || 0) > 0
  ).length;
  const weeklyMinutes = recentLogs.reduce((sum, l) => sum + (Number(l.minutesSpent) || 0), 0);
  const weeklyPagesReviewed = recentLogs.reduce((sum, l) => sum + (Number(l.reviewedPagesCount) || 0), 0);
  const weeklyAyahsMemorized = recentLogs.reduce((sum, l) => sum + (Number(l.memorizedAyahsCount) || 0), 0);

  const memorizedPortions = portions.filter((p) => p.status !== 'not_memorized');
  const memorizedAyahsCount = memorizedPortions.reduce(
    (sum, p) => sum + Math.max(0, (p.endAyah || 0) - (p.startAyah || 0) + 1),
    0
  );

  const duePortions = memorizedPortions
    .filter((p) => p.nextDueDate && p.nextDueDate <= todayIso)
    .sort((a, b) => (a.nextDueDate || '').localeCompare(b.nextDueDate || ''));

  const duePortionRefs = duePortions.slice(0, 8).map((p) => {
    const statusLabel = p.status === 'weak' ? 'ضعيف' : p.status === 'needs_revision' ? 'يحتاج مراجعة' : 'مستحق';
    return `${p.surahName} (${p.startAyah}-${p.endAyah}: ${statusLabel})`;
  });

  const sortedWeakVerses = [...weakVerses].sort((a, b) => (b.mistakeCount || 0) - (a.mistakeCount || 0));
  const weakVerseRefs = sortedWeakVerses.slice(0, 8).map(
    (w) => `${w.surahName} آية ${w.ayahNumber} (${Math.max(1, w.mistakeCount || 1)} أخطاء)`
  );

  const audioPrefs = getUnifiedAudioPreferences(profile.preferredReciter || 'alafasy');
  const currentSettings = {
    theme: profile.theme === 'dark' ? 'dark' : 'light',
    design: themePrefs?.design || 'design-a',
    preferredReciter: audioPrefs.preferredReciter,
    playbackRate: audioPrefs.playbackRate,
    mushafSpreadMode: getSavedMushafSpreadMode('library'),
    tafsirDesktopLayout: getSavedMushafTafsirLayout('library'),
  };

  const enginePlansSummary = enginePlans.slice(0, 5).map((p) => ({
    id: p.id.slice(0, 60),
    title: p.title.slice(0, 60),
    isActive: Boolean(p.isActive),
    isPaused: Boolean(p.isPaused),
    startSurah: p.input.startSurah,
    endSurah: p.input.endSurah,
    projectedEndDate: p.meta.projectedEndDate,
  }));

  let readingKhatmasSummary: AnonymousAdvisorMetrics['readingKhatmasSummary'];
  try {
    const store = readAllReadingKhatmas();
    if (store.khatmas.length > 0) {
      readingKhatmasSummary = store.khatmas.slice(0, 4).map((k) => {
        const prog = getReadingKhatmaProgress(k);
        return {
          id: k.id.slice(0, 60),
          title: k.title ? k.title.slice(0, 50) : undefined,
          isActive: store.activeKhatmaId === k.id,
          isPaused: Boolean(k.isPaused),
          completedPages: prog.completedPages,
          totalScopePages: prog.totalScopePages,
          nextPage: prog.nextPage,
        };
      });
    }
  } catch {
    // Ignore storage read fallback
  }

  let mushafRibbonsSummary: AnonymousAdvisorMetrics['mushafRibbonsSummary'];
  try {
    const ribbons = readMushafRibbons();
    if (ribbons.length > 0) {
      mushafRibbonsSummary = ribbons.slice(0, 6).map((r) => ({
        id: r.id.slice(0, 48),
        label: r.labelAr.slice(0, 40),
        page: r.page ?? null,
      }));
    }
  } catch {
    // Ignore storage read fallback
  }

  return {
    todayDate: todayIso,
    goal: (profile.memorizationGoal || 'حفظ وإتقان القرآن الكريم').slice(0, 100),
    activePlanTitle: activePlan?.title ? activePlan.title.slice(0, 80) : undefined,
    memorizedAyahsCount,
    trackedPortionsCount: memorizedPortions.length,
    weakVersesCount: weakVerses.length,
    retentionScore: Math.round((weeklyActiveDays / 7) * 100),
    dueRevisionsCount: duePortions.length,
    streakDays: Number(profile.streakDays) || 0,
    weeklyMinutes,
    weeklyActiveDays,
    weeklyPagesReviewed,
    weeklyAyahsMemorized,
    duePortionRefs: duePortionRefs.length > 0 ? duePortionRefs : undefined,
    weakVerseRefs: weakVerseRefs.length > 0 ? weakVerseRefs : undefined,
    currentSettings,
    enginePlansSummary: enginePlansSummary.length > 0 ? enginePlansSummary : undefined,
    readingKhatmasSummary,
    mushafRibbonsSummary,
  };
}

export function buildBoundedChatPayload(
  message: string,
  history: Array<{ sender: 'user' | 'advisor'; text: string; isError?: boolean; actions?: ExecutedAgentActionRecord[] }>,
  userData?: AnonymousAdvisorMetrics,
  options?: { thinkingMode?: AdvisorThinkingMode; includeUserContext?: boolean; stream?: boolean }
): {
  message: string;
  history: Array<{ sender: 'user' | 'advisor'; text: string }>;
  userData?: AnonymousAdvisorMetrics;
  thinkingMode?: AdvisorThinkingMode;
  includeUserContext?: boolean;
  stream?: boolean;
} {
  const safeMessage = message.trim().slice(0, 2000);
  const encoder = new TextEncoder();

  const boundedHistory = (Array.isArray(history) ? history : [])
    .filter(
      (item) =>
        item &&
        !item.isError &&
        (item.sender === 'user' || item.sender === 'advisor') &&
        ((typeof item.text === 'string' && item.text.trim().length > 0) ||
          (Array.isArray(item.actions) && item.actions.length > 0))
    )
    .slice(-MAX_CHAT_HISTORY_ITEMS)
    .map((item) => {
      const actionNote =
        item.sender === 'advisor' && Array.isArray(item.actions) && item.actions.length > 0
          ? `\n[إجراءات منفذة]: ${item.actions.map((a) => a.summaryAr).join(' | ')}`
          : '';
      return {
        sender: item.sender,
        text: `${(item.text || '').trim()}${actionNote}`.trim().slice(0, MAX_CHAT_HISTORY_ITEM_CHARS),
      };
    });

  const includeUserContext = options?.includeUserContext !== false;
  const safeUserData: AnonymousAdvisorMetrics | undefined =
    includeUserContext && userData
      ? {
          todayDate: typeof userData.todayDate === 'string' ? userData.todayDate.slice(0, 12) : undefined,
          goal: typeof userData.goal === 'string' ? userData.goal.slice(0, 100) : undefined,
          activePlanTitle:
            typeof userData.activePlanTitle === 'string' ? userData.activePlanTitle.slice(0, 80) : undefined,
          memorizedAyahsCount: Number(userData.memorizedAyahsCount) || 0,
          trackedPortionsCount: Number(userData.trackedPortionsCount) || 0,
          weakVersesCount: Number(userData.weakVersesCount) || 0,
          retentionScore: Number(userData.retentionScore) || 0,
          dueRevisionsCount: Number(userData.dueRevisionsCount) || 0,
          streakDays: Number(userData.streakDays) || 0,
          dailyTargetMinutes: Number(userData.dailyTargetMinutes) || 0,
          weeklyMinutes: Number(userData.weeklyMinutes) || 0,
          weeklyActiveDays: Number(userData.weeklyActiveDays) || 0,
          weeklyPagesReviewed: Number(userData.weeklyPagesReviewed) || 0,
          weeklyAyahsMemorized: Number(userData.weeklyAyahsMemorized) || 0,
          duePortionRefs: Array.isArray(userData.duePortionRefs)
            ? userData.duePortionRefs.slice(0, 8).map((s) => String(s).slice(0, 60))
            : undefined,
          weakVerseRefs: Array.isArray(userData.weakVerseRefs)
            ? userData.weakVerseRefs.slice(0, 8).map((s) => String(s).slice(0, 60))
            : undefined,
          currentSettings: userData.currentSettings,
          enginePlansSummary: Array.isArray(userData.enginePlansSummary)
            ? userData.enginePlansSummary.slice(0, 5)
            : undefined,
          readingKhatmasSummary: Array.isArray(userData.readingKhatmasSummary)
            ? userData.readingKhatmasSummary.slice(0, 4)
            : undefined,
          mushafRibbonsSummary: Array.isArray(userData.mushafRibbonsSummary)
            ? userData.mushafRibbonsSummary.slice(0, 6)
            : undefined,
        }
      : userData?.todayDate
        ? { todayDate: userData.todayDate.slice(0, 12) }
        : undefined;

  const baseMeta = {
    ...(options?.thinkingMode ? { thinkingMode: options.thinkingMode } : {}),
    ...(options?.includeUserContext !== undefined ? { includeUserContext } : {}),
    ...(options?.stream !== undefined ? { stream: options.stream } : {}),
  };

  while (boundedHistory.length > 0) {
    const candidate = safeUserData
      ? { message: safeMessage, history: boundedHistory, userData: safeUserData, ...baseMeta }
      : { message: safeMessage, history: boundedHistory, ...baseMeta };
    if (encoder.encode(JSON.stringify(candidate)).length <= MAX_CHAT_WIRE_BYTES) {
      break;
    }
    boundedHistory.shift();
  }

  return safeUserData
    ? { message: safeMessage, history: boundedHistory, userData: safeUserData, ...baseMeta }
    : { message: safeMessage, history: boundedHistory, ...baseMeta };
}

export interface ParsedSseEvent {
  type: 'thought' | 'delta' | 'action' | 'done' | 'error';
  text?: string;
  action?: AgentActionProposal;
  model?: string;
  thinkingMode?: AdvisorThinkingMode;
  code?: string;
  message?: string;
}

/**
 * Pure incremental SSE buffer parser. Returns parsed events and the remaining unparsed tail.
 */
export function parseSseBuffer(buffer: string): { events: ParsedSseEvent[]; rest: string } {
  const events: ParsedSseEvent[] = [];
  const normalized = buffer.replace(/\r\n/g, '\n');
  const frames = normalized.split('\n\n');
  const rest = frames.pop() ?? '';

  for (const frame of frames) {
    const dataLines = frame
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim());
    if (dataLines.length === 0) continue;
    const rawJson = dataLines.join('\n');
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed && typeof parsed === 'object' && typeof parsed.type === 'string') {
        events.push(parsed as ParsedSseEvent);
      }
    } catch {
      // Skip malformed partial frame cleanly
    }
  }

  return { events, rest };
}

export const AdvisorService = {
  createTurnId: makeTurnId,

  async checkStatus(): Promise<AdvisorStatus> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch('/api/advisor/status', {
        signal: controller.signal,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.available) {
          return {
            available: true,
            mode: 'gemini_live',
            model: String(data.model || 'gemini-4-hydrogen'),
            supportsThinking: data.supportsThinking !== false,
            supportsStreaming: data.supportsStreaming !== false,
            supportsActions: data.supportsActions !== false,
            message: String(data.message || 'مساعد Gemini الذكي متصل وجاهز'),
          };
        }
      }

      return {
        available: false,
        mode: 'unavailable',
        model: 'gemini-4-hydrogen',
        supportsThinking: false,
        supportsStreaming: false,
        supportsActions: false,
        message: 'خدمة Gemini غير مهيأة حالياً على الخادم',
      };
    } catch {
      return {
        available: false,
        mode: 'unavailable',
        model: 'gemini-4-hydrogen',
        supportsThinking: false,
        supportsStreaming: false,
        supportsActions: false,
        message: 'تعذر الاتصال بالخادم حالياً — تحقق من اتصال الإنترنت',
      };
    } finally {
      clearTimeout(timeoutId);
    }
  },

  async streamChatMessage(params: {
    message: string;
    history: AdvisorChatTurn[];
    userData?: AnonymousAdvisorMetrics;
    thinkingMode?: AdvisorThinkingMode;
    includeUserContext?: boolean;
    signal?: AbortSignal;
    callbacks?: AdvisorStreamCallbacks;
  }): Promise<AdvisorResponse> {
    const {
      message,
      history,
      userData,
      thinkingMode = 'balanced',
      includeUserContext = true,
      signal,
      callbacks,
    } = params;

    const internalController = new AbortController();
    const timeoutId = setTimeout(() => internalController.abort(), STREAM_REQUEST_TIMEOUT_MS);

    const onExternalAbort = () => internalController.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timeoutId);
        return {
          success: false,
          text: '',
          code: 'ABORTED',
          errorMessage: 'تم إيقاف التوليد.',
        };
      }
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const payload = buildBoundedChatPayload(message, history, userData, {
        thinkingMode,
        includeUserContext,
        stream: true,
      });

      const res = await fetch('/api/advisor/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        signal: internalController.signal,
        body: JSON.stringify(payload),
      });

      const contentType = res.headers.get('content-type') || '';

      if (!res.ok || contentType.includes('application/json')) {
        let data: any = null;
        try {
          data = await res.json();
        } catch {
          data = null;
        }
        if (res.ok && data?.success) {
          const actions: AgentActionProposal[] = Array.isArray(data.actions) ? data.actions : [];
          if (data.thoughts) callbacks?.onThoughtDelta?.(data.thoughts);
          if (typeof data.text === 'string' && data.text) callbacks?.onAnswerDelta?.(data.text);
          for (const act of actions) callbacks?.onActionProposal?.(act);
          return {
            success: true,
            text: typeof data.text === 'string' ? data.text : '',
            thoughts: data.thoughts,
            model: data.model,
            thinkingMode,
            actions,
            code: 'SUCCESS',
          };
        }
        return {
          success: false,
          text: '',
          code: (data?.code as AdvisorResponse['code']) || (res.status === 429 ? 'RATE_LIMITED' : 'API_ERROR'),
          errorMessage:
            typeof data?.message === 'string' && data.message.trim()
              ? data.message
              : 'تعذر الحصول على رد من Gemini حالياً. يرجى المحاولة مرة أخرى.',
        };
      }

      if (!res.body) {
        return {
          success: false,
          text: '',
          code: 'API_ERROR',
          errorMessage: 'تعذر فتح قناة البث المباشر مع Gemini. يرجى إعادة المحاولة.',
        };
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullAnswer = '';
      let fullThoughts = '';
      const fullActions: AgentActionProposal[] = [];
      let resolvedModel = 'gemini-4-hydrogen';
      let streamError: { code?: string; message?: string } | null = null;

      const handleEvents = (events: ParsedSseEvent[]) => {
        for (const ev of events) {
          if (ev.type === 'thought' && ev.text) {
            fullThoughts += ev.text;
            callbacks?.onThoughtDelta?.(ev.text);
          } else if (ev.type === 'delta' && ev.text) {
            fullAnswer += ev.text;
            callbacks?.onAnswerDelta?.(ev.text);
          } else if (ev.type === 'action' && ev.action) {
            fullActions.push(ev.action);
            callbacks?.onActionProposal?.(ev.action);
          } else if (ev.type === 'done') {
            if (ev.model) resolvedModel = ev.model;
          } else if (ev.type === 'error') {
            streamError = { code: ev.code, message: ev.message };
          }
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parsed = parseSseBuffer(buffer);
        buffer = parsed.rest;
        handleEvents(parsed.events);
      }

      if (buffer.trim()) {
        const tail = parseSseBuffer(`${buffer}\n\n`);
        handleEvents(tail.events);
      }

      const finalStreamError = streamError as { code?: string; message?: string } | null;
      if (finalStreamError && !fullAnswer.trim() && fullActions.length === 0) {
        return {
          success: false,
          text: '',
          code: (finalStreamError.code as AdvisorResponse['code']) || 'API_ERROR',
          errorMessage:
            finalStreamError.message || 'تعذر إتمام التحليل عبر Gemini حالياً. يرجى المحاولة مرة أخرى.',
        };
      }

      if (!fullAnswer.trim() && fullActions.length === 0) {
        return {
          success: false,
          text: '',
          code: 'API_ERROR',
          errorMessage: 'لم يصل نص مكتمل من Gemini. يرجى إعادة المحاولة.',
        };
      }

      return {
        success: true,
        text: fullAnswer.trim(),
        thoughts: fullThoughts.trim() || undefined,
        model: resolvedModel,
        thinkingMode,
        actions: fullActions,
        code: 'SUCCESS',
      };
    } catch (err: any) {
      if (signal?.aborted) {
        return {
          success: false,
          text: '',
          code: 'ABORTED',
          errorMessage: 'تم إيقاف التوليد بناءً على طلبك.',
        };
      }
      if (err?.name === 'AbortError') {
        return {
          success: false,
          text: '',
          code: 'API_ERROR',
          errorMessage: 'استغرق التحليل وقتاً أطول من المعتاد. جرب نمط «متوازن» أو أعد المحاولة.',
        };
      }
      return {
        success: false,
        text: '',
        code: 'API_ERROR',
        errorMessage: 'تعذر الاتصال بخدمة Gemini. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.',
      };
    } finally {
      clearTimeout(timeoutId);
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    }
  },

  async sendChatMessage(
    message: string,
    history: Array<{ sender: 'user' | 'advisor'; text: string }>,
    userData?: AnonymousAdvisorMetrics,
    thinkingMode: AdvisorThinkingMode = 'balanced'
  ): Promise<AdvisorResponse> {
    return this.streamChatMessage({
      message,
      history: history.map((h, i) => ({
        id: `h-${i}`,
        sender: h.sender,
        text: h.text,
      })),
      userData,
      thinkingMode,
    });
  },
};
