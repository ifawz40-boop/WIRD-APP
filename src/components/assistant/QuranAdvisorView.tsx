import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Brain,
  Send,
  Square,
  User,
  Check,
  Copy,
  RotateCcw,
  RefreshCw,
  Trash2,
  Database,
  ChevronDown,
  AlertCircle,
  CheckCircle2,
  ArrowUpLeft,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { UserProfile, MemorizationPlan, DailyLog } from '../../types/quran';
import type { EngineGeneratedPlan } from '../../services/planningEngine';
import type { WirdThemePreferences } from '../../services/themePreferences';
import {
  AdvisorService,
  AdvisorStatus,
  AdvisorChatTurn,
  AdvisorThinkingMode,
  buildRichAdvisorContext,
  clearAdvisorChat,
  loadSavedAdvisorChat,
  saveAdvisorChat,
} from '../../services/advisorService';
import {
  executeWirdAgentAction,
  type AgentActionProposal,
  type ExecutedAgentActionRecord,
  type WirdAgentRuntimeBridge,
} from '../../services/wirdAgentExecutor';
import { RetentionService } from '../../services/retentionService';
import { StorageService } from '../../services/storageService';
import {
  parseSafeMarkdownBlocks,
  type MarkdownInlineSpan,
} from '../../utils/safeMarkdown';

interface QuranAdvisorViewProps {
  profile?: UserProfile;
  plans?: MemorizationPlan[];
  enginePlans?: EngineGeneratedPlan[];
  logs?: DailyLog[];
  themePrefs?: WirdThemePreferences;
  onStartSessionWithSurah?: (surahNumber: number) => void;
  agentBridge?: WirdAgentRuntimeBridge;
}

const STARTER_PROMPTS = [
  {
    id: 'create-plan-mulk',
    title: 'أنشئ لي خطة حفظ مخصصة',
    subtitle: 'ناقش هدفك ودع Gemini يولّد الخطة ويفعّلها تلقائياً',
    prompt:
      'أريد إنشاء خطة لحفظ سورة الملك بمعدل 5 آيات يومياً مع يوم الجمعة للراحة وتثبيت تراكمي. أنشئ الخطة الآن وفعّلها.',
  },
  {
    id: 'weekly-diagnosis',
    title: 'تحليل أدائي وترتيب المراجعة',
    subtitle: 'تشخيص وتيرة التزامك ونقاط التعثر مع خطة للأسبوع القادم',
    prompt:
      'حلّل أدائي الفعلي في الحفظ والمراجعة خلال الأسبوع الماضي، واشرح لي أسباب أي تعثر أو تراكم، ثم اقترح خطة عملية للأيام السبعة القادمة.',
  },
  {
    id: 'customize-workspace',
    title: 'تعديل إعدادات التطبيق والمصحف',
    subtitle: 'تغيير المظهر أو القارئ أو سرعة التلاوة أو وضع فاصل',
    prompt:
      'أريد ضبط بيئة القراءة والحفظ: اقترح عليّ أفضل إعدادات للقراءة المسائية أو يمكنك تعديل المظهر والقارئ وسرعة التلاوة لي مباشرة.',
  },
  {
    id: 'navigate-session',
    title: 'الانتقال المباشر وبدء جلسة',
    subtitle: 'افتح أي صفحة أو سورة في المصحف أو ابدأ جلسة فوراً',
    prompt:
      'ما أفضل خطوة أبدأ بها الآن بناءً على بياناتي؟ ويمكنك نقلي مباشرة للمصحف أو بدء جلسة حفظ عند موافقتي.',
  },
];

const NAVIGATION_TOOLS = new Set([
  'navigate_to_page',
  'open_mushaf_location',
  'start_memorization_session',
]);

const RenderInlineSpans: React.FC<{ spans: MarkdownInlineSpan[] }> = ({ spans }) => (
  <>
    {spans.map((span, idx) => {
      if (span.type === 'bold') {
        return (
          <strong key={idx} className="font-bold text-[var(--wird-text)]">
            {span.value}
          </strong>
        );
      }
      if (span.type === 'code') {
        return (
          <code
            key={idx}
            className="px-1.5 py-0.5 rounded bg-[var(--wird-surface)] border border-[var(--wird-border)] font-mono text-[0.9em] text-[var(--wird-text)]"
          >
            {span.value}
          </code>
        );
      }
      return <React.Fragment key={idx}>{span.value}</React.Fragment>;
    })}
  </>
);

const SafeMarkdownView: React.FC<{ text: string; compact?: boolean }> = React.memo(({ text, compact = false }) => {
  const blocks = useMemo(() => parseSafeMarkdownBlocks(text), [text]);
  if (blocks.length === 0) return null;

  return (
    <div
      className={
        compact
          ? 'space-y-2 text-[11.5px] leading-6 text-[var(--wird-muted)]'
          : 'space-y-3 text-[13.5px] sm:text-sm leading-7 text-[var(--wird-text)]'
      }
    >
      {blocks.map((block, idx) => {
        if (block.type === 'divider') {
          return <hr key={idx} className="border-t border-[var(--wird-border)] my-3" />;
        }
        if (block.type === 'heading') {
          const headingClass = compact
            ? 'text-xs font-bold text-[var(--wird-text)] pt-1'
            : block.level === 2
              ? 'text-base font-bold text-[var(--wird-text)] font-editorial-ar pt-1'
              : block.level === 3
                ? 'text-[15px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] font-editorial-ar pt-1'
                : 'text-sm font-bold text-[var(--wird-text)] pt-0.5';
          return (
            <h4 key={idx} dir="auto" className={headingClass}>
              <RenderInlineSpans spans={block.spans} />
            </h4>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="space-y-1.5 pe-1">
              {block.items.map((itemSpans, itemIdx) => (
                <li key={itemIdx} dir="auto" className="flex items-start gap-2.5 leading-7">
                  <span
                    aria-hidden="true"
                    className="mt-2.5 h-1.5 w-1.5 rounded-full bg-[var(--wird-accent)] shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <RenderInlineSpans spans={itemSpans} />
                  </span>
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={idx} className="space-y-2 pe-1">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} dir="auto" className="flex items-start gap-2.5 leading-7">
                  <span className="font-mono tabular-nums text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] mt-1 min-w-[1.25rem] shrink-0">
                    {item.index}.
                  </span>
                  <span className="min-w-0 flex-1">
                    <RenderInlineSpans spans={item.spans} />
                  </span>
                </li>
              ))}
            </ol>
          );
        }
        return (
          <p
            key={idx}
            dir="auto"
            className={compact ? 'leading-6 text-[var(--wird-muted)]' : 'leading-7 text-[var(--wird-text)]'}
          >
            <RenderInlineSpans spans={block.spans} />
          </p>
        );
      })}
    </div>
  );
});

SafeMarkdownView.displayName = 'SafeMarkdownView';

export const QuranAdvisorView: React.FC<QuranAdvisorViewProps> = ({
  profile,
  plans = [],
  enginePlans = [],
  logs = [],
  themePrefs,
  agentBridge,
}) => {
  const currentScope = StorageService.getStorageScope();
  const [advisorStatus, setAdvisorStatus] = useState<AdvisorStatus | null>(null);
  const [thinkingMode, setThinkingMode] = useState<AdvisorThinkingMode>('balanced');
  const [includeUserContext, setIncludeUserContext] = useState<boolean>(true);
  const [userQuery, setUserQuery] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingTurnId, setStreamingTurnId] = useState<string | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<AdvisorChatTurn[]>(() => loadSavedAdvisorChat());

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const agentBridgeRef = useRef(agentBridge);
  agentBridgeRef.current = agentBridge;

  // Re-hydrate scoped conversation on account switch
  useEffect(() => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setStreamingTurnId(null);
    setChatMessages(loadSavedAdvisorChat());
  }, [currentScope]);

  // Persist non-error turns when idle
  useEffect(() => {
    if (!isStreaming) {
      saveAdvisorChat(chatMessages);
    }
  }, [chatMessages, isStreaming]);

  // Keep latest streamed content visible
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, isStreaming]);

  // Check Gemini server availability on mount
  useEffect(() => {
    let active = true;
    AdvisorService.checkStatus().then((status) => {
      if (active) setAdvisorStatus(status);
    });
    return () => {
      active = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  // Auto-size multi-line composer
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(144, Math.max(44, el.scrollHeight))}px`;
  }, [userQuery]);

  const currentContextMetrics = useMemo(() => {
    const userProfile = profile || StorageService.getProfile();
    const portions = RetentionService.getPortions();
    const weakVerses = RetentionService.getWeakVerses();
    return buildRichAdvisorContext({
      profile: userProfile,
      plans,
      enginePlans,
      logs,
      portions,
      weakVerses,
      themePrefs,
    });
  }, [profile, plans, enginePlans, logs, themePrefs]);

  const handleOpenActionDestination = (action: ExecutedAgentActionRecord) => {
    const bridge = agentBridgeRef.current;
    if (!bridge) return;
    if (action.destinationTab === 'library' && action.destinationPage) {
      bridge.openMushafPage(action.destinationPage);
      return;
    }
    if (action.destinationTab) {
      bridge.navigateToTab(action.destinationTab);
    }
  };

  const handleConfirmPendingAction = async (turnId: string, actionId: string) => {
    const bridge = agentBridgeRef.current;
    if (!bridge) return;
    const turn = chatMessages.find((t) => t.id === turnId);
    const target = turn?.actions?.find((a) => a.id === actionId);
    if (!target || target.status !== 'pending_confirmation') return;

    const executed = await executeWirdAgentAction(
      {
        id: target.id,
        name: target.name,
        args: target.args,
        labelAr: target.labelAr,
        requiresConfirmation: target.requiresConfirmation,
      },
      bridge,
      { userConfirmed: true }
    );

    setChatMessages((prev) =>
      prev.map((t) =>
        t.id === turnId
          ? {
              ...t,
              actions: (t.actions || []).map((a) => (a.id === actionId ? executed : a)),
            }
          : t
      )
    );
  };

  const handleCancelPendingAction = (turnId: string, actionId: string) => {
    setChatMessages((prev) =>
      prev.map((t) =>
        t.id === turnId
          ? {
              ...t,
              actions: (t.actions || []).map((a) =>
                a.id === actionId
                  ? { ...a, status: 'cancelled', summaryAr: `تم إلغاء الإجراء: ${a.labelAr}` }
                  : a
              ),
            }
          : t
      )
    );
  };

  const sendPrompt = async (
    rawPrompt: string,
    overrideHistory?: AdvisorChatTurn[],
    overrideMode?: AdvisorThinkingMode
  ) => {
    const prompt = rawPrompt.trim();
    if (!prompt || isStreaming) return;

    const activeMode = overrideMode || thinkingMode;
    const baseHistory = overrideHistory ?? chatMessages;

    const userTurn: AdvisorChatTurn = {
      id: AdvisorService.createTurnId('user'),
      sender: 'user',
      text: prompt,
      timestamp: 'الآن',
    };
    const assistantTurnId = AdvisorService.createTurnId('gemini');
    const placeholderAssistant: AdvisorChatTurn = {
      id: assistantTurnId,
      sender: 'advisor',
      text: '',
      thoughts: '',
      thinkingMode: activeMode,
      timestamp: 'الآن',
    };

    const nextMessages = [...baseHistory, userTurn, placeholderAssistant];
    setChatMessages(nextMessages);
    setIsStreaming(true);
    setStreamingTurnId(assistantTurnId);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const response = await AdvisorService.streamChatMessage({
      message: prompt,
      history: baseHistory,
      userData: includeUserContext ? currentContextMetrics : { todayDate: currentContextMetrics.todayDate },
      thinkingMode: activeMode,
      includeUserContext,
      signal: controller.signal,
      callbacks: {
        onThoughtDelta: (thoughtChunk) => {
          setChatMessages((prev) =>
            prev.map((turn) =>
              turn.id === assistantTurnId
                ? { ...turn, thoughts: `${turn.thoughts || ''}${thoughtChunk}` }
                : turn
            )
          );
        },
        onAnswerDelta: (answerChunk) => {
          setChatMessages((prev) =>
            prev.map((turn) =>
              turn.id === assistantTurnId
                ? { ...turn, text: `${turn.text}${answerChunk}` }
                : turn
            )
          );
        },
      },
    });

    // Execute any Gemini-proposed app actions against the live WIRD runtime bridge
    let executedRecords: ExecutedAgentActionRecord[] = [];
    let deferredNavProposal: AgentActionProposal | null = null;
    const bridge = agentBridgeRef.current;

    if (response.success && Array.isArray(response.actions) && response.actions.length > 0 && bridge) {
      for (const proposal of response.actions) {
        const isNavTool = NAVIGATION_TOOLS.has(proposal.name);
        if (isNavTool && !deferredNavProposal) {
          deferredNavProposal = proposal;
        }
        const record = await executeWirdAgentAction(proposal, bridge, {
          userConfirmed: false,
          deferNavigation: isNavTool,
        });
        executedRecords.push(record);
      }
    }

    abortControllerRef.current = null;
    setIsStreaming(false);
    setStreamingTurnId(null);

    let finalTurnsSnapshot: AdvisorChatTurn[] = [];
    setChatMessages((prev) => {
      finalTurnsSnapshot = prev.map((turn) => {
        if (turn.id !== assistantTurnId) return turn;
        if (response.success) {
          return {
            ...turn,
            text: response.text,
            thoughts: response.thoughts || turn.thoughts || undefined,
            model: response.model,
            thinkingMode: response.thinkingMode || activeMode,
            actions: executedRecords.length > 0 ? executedRecords : undefined,
            isError: false,
          };
        }
        if (response.code === 'ABORTED' && turn.text.trim().length > 0) {
          return {
            ...turn,
            isError: false,
          };
        }
        return {
          ...turn,
          text:
            response.errorMessage ||
            'تعذر إتمام التحليل عبر Gemini حالياً. يرجى المحاولة مرة أخرى.',
          isError: true,
          errorCode: response.code,
        };
      });
      return finalTurnsSnapshot;
    });

    // Persist chat history BEFORE executing any cross-page navigation so returning to Advisor preserves the reply
    if (finalTurnsSnapshot.length > 0) {
      saveAdvisorChat(finalTurnsSnapshot);
    }

    if (deferredNavProposal && bridge) {
      const navToRun = deferredNavProposal;
      window.setTimeout(() => {
        void executeWirdAgentAction(navToRun, bridge, { deferNavigation: false });
      }, 320);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!userQuery.trim() || isStreaming) return;
    const text = userQuery.trim();
    setUserQuery('');
    await sendPrompt(text);
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleClearConversation = () => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    setIsStreaming(false);
    setStreamingTurnId(null);
    setChatMessages(clearAdvisorChat());
  };

  const handleRetryOrRegenerate = (assistantIndex: number) => {
    if (isStreaming) return;
    let userIndex = assistantIndex - 1;
    while (userIndex >= 0 && chatMessages[userIndex].sender !== 'user') {
      userIndex -= 1;
    }
    if (userIndex < 0) return;
    const promptToResend = chatMessages[userIndex].text;
    const priorHistory = chatMessages.slice(0, userIndex);
    void sendPrompt(promptToResend, priorHistory);
  };

  const handleCopyTurn = (text: string, id: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedTurnId(id);
      window.setTimeout(() => {
        setCopiedTurnId((prev) => (prev === id ? null : prev));
      }, 2000);
    }
  };

  const hasRecordedStudyData =
    (currentContextMetrics.memorizedAyahsCount || 0) > 0 ||
    (currentContextMetrics.dueRevisionsCount || 0) > 0 ||
    (currentContextMetrics.weakVersesCount || 0) > 0 ||
    (currentContextMetrics.weeklyMinutes || 0) > 0 ||
    (currentContextMetrics.enginePlansSummary?.length || 0) > 0;

  return (
    <div
      data-testid="gemini-advisor-workspace"
      className="max-w-4xl mx-auto flex flex-col min-h-[calc(100dvh-10.5rem)] sm:min-h-[calc(100dvh-8.5rem)]"
    >
      {/* Unified Workspace Card */}
      <div className="wird-card rounded-2xl flex flex-col flex-1 min-h-[520px] max-h-[calc(100dvh-9.5rem)] sm:max-h-[calc(100dvh-7.5rem)] overflow-hidden">
        {/* Compact Top Bar */}
        <div
          data-testid="advisor-top-toolbar"
          className="px-3.5 sm:px-5 py-2.5 sm:py-3.5 border-b border-[var(--wird-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 bg-[var(--wird-surface)]"
        >
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[var(--wird-text)] font-editorial-ar flex items-center gap-2">
              <Brain className="w-5 h-5 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] shrink-0" />
              <span className="truncate">مساعد وِرد الذكي</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-[var(--wird-muted)] mt-0.5 truncate">
              <span>Gemini للتحليل والتخطيط والتحكم بالتطبيق</span>
              <span aria-hidden="true"> · </span>
              <span>
                {advisorStatus === null
                  ? 'جاري التحقق من الاتصال'
                  : advisorStatus.available
                    ? 'متصل بكامل صلاحيات الصفحات'
                    : 'غير متصل بالخادم'}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
            {/* Thinking Depth Segmented Toggle */}
            <div
              role="group"
              aria-label="مستوى التفكير والتحليل"
              className="inline-flex items-center p-0.5 sm:p-1 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] shrink-0"
            >
              <button
                type="button"
                onClick={() => setThinkingMode('balanced')}
                aria-pressed={thinkingMode === 'balanced'}
                disabled={isStreaming}
                className={`min-h-11 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] ${
                  thinkingMode === 'balanced'
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold'
                    : 'text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
                }`}
              >
                متوازن
              </button>
              <button
                type="button"
                onClick={() => setThinkingMode('deep')}
                aria-pressed={thinkingMode === 'deep'}
                disabled={isStreaming}
                className={`min-h-11 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] ${
                  thinkingMode === 'deep'
                    ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] font-bold'
                    : 'text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
                }`}
              >
                تفكير عميق
              </button>
            </div>

            {/* Study Data Context Toggle */}
            <button
              type="button"
              onClick={() => setIncludeUserContext((prev) => !prev)}
              aria-pressed={includeUserContext}
              disabled={isStreaming}
              title="إرفاق حالة التطبيق وبيانات حفظك الفعلية لمساعدة Gemini في التحليل والتعديل"
              className={`min-h-11 px-2.5 sm:px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] ${
                includeUserContext
                  ? 'bg-[var(--wird-accent-soft)] border-[var(--wird-border-gold)] text-[var(--wird-text)]'
                  : 'bg-[var(--wird-surface-muted)] border-[var(--wird-border)] text-[var(--wird-muted)] hover:text-[var(--wird-text)]'
              }`}
            >
              <Database className="w-3.5 h-3.5 shrink-0" />
              <span>بيانات حفظي</span>
            </button>

            {/* Clear / New Conversation */}
            {chatMessages.length > 0 && (
              <button
                type="button"
                onClick={handleClearConversation}
                aria-label="محادثة جديدة"
                className="min-h-11 px-2.5 sm:px-3 py-2 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] hover:border-[var(--wird-border-strong)] text-xs font-semibold text-[var(--wird-muted)] hover:text-[var(--wird-text)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">محادثة جديدة</span>
                <span className="sm:hidden">جديد</span>
              </button>
            )}
          </div>
        </div>

        {/* Conversation Area */}
        <div
          ref={chatScrollRef}
          role="log"
          aria-label="محادثة المساعد الذكي"
          aria-live="polite"
          aria-relevant="additions text"
          className="flex-1 overflow-y-auto px-4 sm:px-6 py-5"
        >
          {chatMessages.length === 0 ? (
            /* Serene Empty State with Action-Capable Starters */
            <div className="h-full flex flex-col justify-center max-w-2xl mx-auto py-4 sm:py-6 space-y-6">
              <div className="text-center space-y-2">
                <h3 className="text-xl sm:text-2xl font-bold text-[var(--wird-text)] font-editorial-ar">
                  كيف أساعدك في تطبيق وِرد اليوم؟
                </h3>
                <p className="text-xs sm:text-sm text-[var(--wird-muted)] leading-relaxed max-w-xl mx-auto">
                  ناقشني بحرية لإنشاء خطط حفظ تلقائياً، أو تعديل إعدادات أي صفحة، أو نقلك مباشرة لأي سورة أو صفحة في المصحف.
                </p>

                {includeUserContext && (
                  <p className="text-[11px] sm:text-xs text-[var(--wird-muted)] pt-1 font-mono tabular-nums">
                    {hasRecordedStudyData ? (
                      <>
                        <span>حالة التطبيق المرفقة: </span>
                        <span className="text-[var(--wird-text)] font-semibold">
                          {currentContextMetrics.enginePlansSummary?.length || 0} خطة ذكية
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="text-[var(--wird-text)] font-semibold">
                          {currentContextMetrics.memorizedAyahsCount || 0} آية محفوظة
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="text-[var(--wird-text)] font-semibold">
                          {currentContextMetrics.dueRevisionsCount || 0} مستحق اليوم
                        </span>
                      </>
                    ) : (
                      <span>يمكنك طلب إنشاء أول خطة حفظ، أو تعديل المظهر والقارئ، أو الانتقال لأي صفحة مباشرة.</span>
                    )}
                  </p>
                )}
              </div>

              {/* 4 Concise Action & Analysis Starters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter.id}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => void sendPrompt(starter.prompt)}
                    className="min-h-11 p-4 rounded-xl bg-[var(--wird-surface-muted)] hover:bg-[var(--wird-surface)] border border-[var(--wird-border)] hover:border-[var(--wird-border-gold)] text-right transition-colors space-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] disabled:opacity-50"
                  >
                    <div className="text-xs sm:text-[13px] font-bold text-[var(--wird-text)]">
                      {starter.title}
                    </div>
                    <div className="text-[11px] sm:text-xs text-[var(--wird-muted)] leading-relaxed">
                      {starter.subtitle}
                    </div>
                  </button>
                ))}
              </div>

              <p className="text-center text-[11px] text-[var(--wird-muted)] leading-relaxed">
                النص القرآني والتفسير المعتمد يُرجع إليهما دائماً من مصحف «وِرد» الموثق، وتُطلب موافقتك قبل أي حذف.
              </p>
            </div>
          ) : (
            /* Live Multi-Turn Streaming Thread */
            <div className="space-y-5 max-w-3xl mx-auto">
              {chatMessages.map((msg, idx) => {
                const isUser = msg.sender === 'user';
                const isThisStreaming = isStreaming && msg.id === streamingTurnId;

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex items-start gap-2.5 flex-row-reverse">
                      <div className="w-8 h-8 rounded-xl bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] flex items-center justify-center shrink-0 mt-0.5">
                        <User className="w-4 h-4" />
                      </div>
                      <div className="px-4 py-3 rounded-2xl rounded-tl-xs bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] max-w-[85%] text-[13.5px] sm:text-sm leading-7 whitespace-pre-wrap">
                        {msg.text}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] text-[var(--wird-primary)] dark:text-[var(--wird-accent)] flex items-center justify-center shrink-0 mt-0.5">
                      <Brain className="w-4 h-4" />
                    </div>

                    <div className="flex-1 min-w-0 rounded-2xl rounded-tr-xs bg-[var(--wird-surface-muted)] border border-[var(--wird-border)] px-4 sm:px-5 py-4 space-y-3">
                      {/* Live Thinking Phase Indicator */}
                      {isThisStreaming && !msg.text && (
                        <div
                          role="status"
                          className="flex items-center gap-2 text-xs font-semibold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]"
                        >
                          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>
                            {msg.thinkingMode === 'deep'
                              ? 'يفكر Gemini بعمق ويجهّز الإجراءات...'
                              : 'يفكر Gemini ويجهّز الرد...'}
                          </span>
                        </div>
                      )}

                      {/* Collapsible Gemini Reasoning Summary */}
                      {msg.thoughts && msg.thoughts.trim().length > 0 && (
                        <details
                          data-testid="gemini-thinking-trace"
                          className="rounded-xl bg-[var(--wird-surface)] border border-[var(--wird-border)] px-3.5 py-2.5 text-xs"
                        >
                          <summary className="cursor-pointer select-none font-semibold text-[var(--wird-muted)] hover:text-[var(--wird-text)] flex items-center justify-between gap-2 list-none">
                            <span>مسار التفكير والتحليل</span>
                            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                          </summary>
                          <div
                            dir="auto"
                            className="mt-2.5 pt-2.5 border-t border-[var(--wird-border)] max-h-56 overflow-y-auto pe-1"
                          >
                            <SafeMarkdownView text={msg.thoughts} compact />
                          </div>
                        </details>
                      )}

                      {/* Executed / Pending-Confirmation App Actions */}
                      {Array.isArray(msg.actions) && msg.actions.length > 0 && (
                        <div className="space-y-2" data-testid="gemini-actions-list">
                          {msg.actions.map((act) => {
                            if (act.status === 'pending_confirmation') {
                              return (
                                <div
                                  key={act.id}
                                  data-testid="gemini-action-confirm-card"
                                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-3 space-y-2.5"
                                >
                                  <div className="flex items-start gap-2 text-xs text-[var(--wird-text)]">
                                    <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <div className="font-bold">يتطلب تأكيدك قبل التنفيذ</div>
                                      <div className="text-[var(--wird-muted)] leading-relaxed">{act.labelAr}</div>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => void handleConfirmPendingAction(msg.id, act.id)}
                                      className="min-h-9 px-3 py-1.5 rounded-lg bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] text-xs font-bold hover:opacity-90 transition-opacity"
                                    >
                                      تأكيد التنفيذ
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCancelPendingAction(msg.id, act.id)}
                                      className="min-h-9 px-3 py-1.5 rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface)] text-xs font-semibold text-[var(--wird-muted)] hover:text-[var(--wird-text)] transition-colors"
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            const isSuccess = act.status === 'executed';
                            const isCancelled = act.status === 'cancelled';

                            return (
                              <div
                                key={act.id}
                                data-testid="gemini-action-card"
                                data-action-name={act.name}
                                data-action-status={act.status}
                                className={`rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs ${
                                  isSuccess
                                    ? 'bg-[var(--wird-surface)] border-[var(--wird-border-gold)]'
                                    : isCancelled
                                      ? 'bg-[var(--wird-surface)] border-[var(--wird-border)] opacity-75'
                                      : 'bg-red-500/8 border-red-500/30'
                                }`}
                              >
                                <div className="flex items-start gap-2 min-w-0 flex-1">
                                  {isSuccess ? (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                  ) : isCancelled ? (
                                    <XCircle className="w-4 h-4 text-[var(--wird-muted)] shrink-0 mt-0.5" />
                                  ) : (
                                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                                  )}
                                  <span className="leading-relaxed text-[var(--wird-text)] font-medium">
                                    {act.summaryAr}
                                  </span>
                                </div>

                                {isSuccess && act.destinationTab && act.destinationTab !== 'advisor' && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenActionDestination(act)}
                                    className="min-h-9 self-end sm:self-auto px-3 py-1.5 rounded-lg bg-[var(--wird-surface-muted)] hover:bg-[var(--wird-accent-soft)] border border-[var(--wird-border-gold)] text-[11px] font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                                  >
                                    <span>{act.destinationLabelAr || 'فتح الصفحة'}</span>
                                    <ArrowUpLeft className="w-3.5 h-3.5 shrink-0" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Error vs. Normal Formatted Gemini Answer */}
                      {msg.isError ? (
                        <div className="space-y-3">
                          <div className="flex items-start gap-2 text-xs sm:text-sm text-red-700 dark:text-red-300 leading-relaxed">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{msg.text}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRetryOrRegenerate(idx)}
                            className="min-h-10 px-3.5 py-1.5 rounded-xl border border-[var(--wird-border-gold)] bg-[var(--wird-surface)] text-xs font-bold text-[var(--wird-text)] inline-flex items-center gap-1.5 hover:border-[var(--wird-accent)] transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>إعادة المحاولة</span>
                          </button>
                        </div>
                      ) : (
                        msg.text && <SafeMarkdownView text={msg.text} />
                      )}

                      {/* Quiet Action & Metadata Footer */}
                      {!isThisStreaming && !msg.isError && (msg.text || (msg.actions && msg.actions.length > 0)) && (
                        <div className="pt-2.5 border-t border-[var(--wird-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--wird-muted)]">
                          <span>
                            Gemini
                            <span aria-hidden="true"> · </span>
                            {msg.thinkingMode === 'deep' ? 'تفكير عميق' : 'متوازن'}
                          </span>

                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleRetryOrRegenerate(idx)}
                              aria-label="إعادة توليد الإجابة"
                              className="inline-flex items-center gap-1 hover:text-[var(--wird-text)] transition-colors py-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>إعادة توليد</span>
                            </button>

                            {(msg.text || (msg.actions && msg.actions.length > 0)) && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyTurn(
                                    msg.text.trim() ||
                                      (msg.actions || []).map((a) => a.summaryAr).join('\n'),
                                    msg.id
                                  )
                                }
                                aria-label="نسخ الرد"
                                className="inline-flex items-center gap-1 hover:text-[var(--wird-text)] transition-colors py-1"
                              >
                                {copiedTurnId === msg.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span>تم النسخ</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>نسخ</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Multi-Line Composer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-[var(--wird-border)] bg-[var(--wird-surface)]">
          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto space-y-1.5">
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                rows={1}
                aria-label="رسالتك إلى المساعد الذكي"
                maxLength={2000}
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="اطلب من Gemini خطة أو تعديلاً أو نقلك لأي صفحة..."
                disabled={isStreaming}
                className="flex-1 min-h-11 max-h-36 resize-none px-4 py-2.5 bg-[var(--wird-surface-muted)] rounded-xl border border-[var(--wird-border)] text-xs sm:text-sm leading-6 text-[var(--wird-text)] placeholder:text-[var(--wird-muted)]/75 focus:outline-none focus:ring-2 focus:ring-[var(--wird-ring)] disabled:opacity-60"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopStreaming}
                  aria-label="إيقاف التوليد"
                  title="إيقاف التوليد"
                  className="min-h-11 min-w-11 px-3 bg-[var(--wird-surface-muted)] hover:border-red-400 border border-[var(--wird-border-strong)] text-[var(--wird-text)] rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span className="hidden sm:inline">إيقاف</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!userQuery.trim()}
                  aria-label="إرسال الرسالة"
                  title="إرسال"
                  className="min-h-11 min-w-11 p-2.5 bg-[var(--wird-primary)] hover:bg-[var(--wird-primary-hover)] disabled:opacity-45 text-[var(--wird-primary-ink)] rounded-xl inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)] shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-[var(--wird-muted)] px-1">
              <span className="hidden sm:inline">Enter للإرسال · Shift+Enter لسطر جديد</span>
              <span className="sm:hidden">اسأل أو اطلب تنفيذ أي إجراء</span>
              {userQuery.length > 1500 && (
                <span className="font-mono tabular-nums">{userQuery.length} / 2000</span>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
