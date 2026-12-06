import fs from 'node:fs';
import path from 'node:path';
import {
  buildMultiTurnContents,
  formatAnonymousUserMetrics,
  validateAdvisorRequestBody,
  validateAndNormalizeAgentAction,
  WIRD_TOOL_DECLARATIONS,
} from '../../api/advisor';
import {
  buildBoundedChatPayload,
  buildRichAdvisorContext,
  parseSseBuffer,
} from '../services/advisorService';
import {
  executeWirdAgentAction,
  type WirdAgentRuntimeBridge,
} from '../services/wirdAgentExecutor';
import type { EngineGeneratedPlan } from '../services/planningEngine';
import {
  parseInlineMarkdown,
  parseSafeMarkdownBlocks,
} from '../utils/safeMarkdown';
import type { DailyLog, MemorizationPlan, PortionStatusRecord, UserProfile, WeakVerseItem } from '../types/quran';

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${msg}`);
    throw new Error(`Assertion failed: ${msg}`);
  }
  console.log(`✅ PASS: ${msg}`);
}

export async function runGeminiAdvisorWorkspaceTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  async function test(_name: string, fn: () => void | Promise<void>) {
    try {
      await fn();
      passed++;
    } catch {
      failed++;
    }
  }

  await test('parseInlineMarkdown splits bold and inline code without emitting HTML', () => {
    const spans = parseInlineMarkdown('ابدأ بـ **المراجعة الصغرى** ثم طبق `30 دقيقة` يومياً.');
    assert(spans.length === 5, `Expected 5 inline spans, got ${spans.length}`);
    assert(spans[1].type === 'bold' && spans[1].value === 'المراجعة الصغرى', 'Bold span parsed accurately');
    assert(spans[3].type === 'code' && spans[3].value === '30 دقيقة', 'Code span parsed accurately');
  });

  await test('parseSafeMarkdownBlocks structures headings, ordered steps, bullets, and paragraphs cleanly', () => {
    const sample = `### التشخيص الموجز
تحتاج لتقديم المراجعة قبل الحفظ الجديد.

### خطوات عملية
1. **المراجعة البعيدة**: خصص لها 15 دقيقة.
2. **الحفظ الجديد**: اكتف بنصف صفحة اليوم.

- اقرأ المحفوظ في الصلاة.
- راجع المواضع المتعثرة قبل النوم.`;

    const blocks = parseSafeMarkdownBlocks(sample);
    assert(blocks.some((b) => b.type === 'heading' && b.level === 3), 'Parses ### headings');
    assert(blocks.some((b) => b.type === 'paragraph'), 'Parses paragraphs');
    const ol = blocks.find((b) => b.type === 'ol');
    const ul = blocks.find((b) => b.type === 'ul');
    assert(ol !== undefined && ol.type === 'ol' && ol.items.length === 2, 'Parses ordered list with 2 items');
    assert(ul !== undefined && ul.type === 'ul' && ul.items.length === 2, 'Parses unordered list with 2 items');
  });

  await test('parseSseBuffer handles incremental frames including action events', () => {
    const chunk1 =
      'data: {"type":"thought","text":"أحلل جدول المستخدم..."}\n\n' +
      'data: {"type":"action","action":{"id":"a1","name":"navigate_to_page","args":{"tab":"plans"},"labelAr":"الانتقال","requiresConfirmation":false}}\n\n' +
      'data: {"type":"delta","text":"مرحباً "}\n\n' +
      'data: {"type":"delta","te';
    const first = parseSseBuffer(chunk1);
    assert(first.events.length === 3, `Expected 3 complete events, got ${first.events.length}`);
    assert(first.events[0].type === 'thought', 'First event is thought');
    assert(first.events[1].type === 'action' && first.events[1].action?.name === 'navigate_to_page', 'Second event is action');
    assert(first.events[2].type === 'delta' && first.events[2].text === 'مرحباً ', 'Third event is delta');
    assert(first.rest.includes('{"type":"delta","te'), 'Incomplete tail preserved');

    const second = parseSseBuffer(first.rest + 'xt":"بك"}\n\ndata: {"type":"done","model":"gemini-4-hydrogen"}\n\n');
    assert(second.events.length === 2, `Expected 2 resumed events, got ${second.events.length}`);
    assert(second.events[0].text === 'بك', 'Reassembled split SSE frame cleanly');
    assert(second.events[1].type === 'done', 'Parsed final done event');
  });

  await test('buildRichAdvisorContext summarizes real anonymized study metrics without PII or verse text', () => {
    const profile: UserProfile = {
      name: 'مستخدم سري',
      email: 'secret@example.com',
      memorizationGoal: 'حفظ سورة البقرة بإتقان',
      preferredReciter: 'husary',
      quranFontSize: 'md',
      audioAutoPlay: false,
      repetitionTarget: 10,
      theme: 'light',
      streakDays: 5,
      lastActiveDate: '2026-12-06',
    };
    const plans: MemorizationPlan[] = [
      {
        id: 'p1',
        title: 'خطة البقرة اليومية',
        description: '',
        type: 'surahs',
        totalUnits: 286,
        completedUnits: 40,
        unitType: 'ayah',
        dailyTarget: 5,
        memorizationDaysPerWeek: 5,
        revisionDaysPerWeek: 2,
        startDate: '2026-11-01',
        targetEndDate: '2027-02-01',
        isActive: true,
      },
    ];
    const logs: DailyLog[] = [
      { date: '2026-12-05', memorizedAyahsCount: 5, reviewedPagesCount: 2, minutesSpent: 35, completedTasks: [] },
      { date: '2026-12-06', memorizedAyahsCount: 6, reviewedPagesCount: 3, minutesSpent: 40, completedTasks: [] },
    ];
    const portions: PortionStatusRecord[] = [
      {
        id: 's2_a1_a20',
        surahNumber: 2,
        surahName: 'البقرة',
        startAyah: 1,
        endAyah: 20,
        status: 'needs_revision',
        nextDueDate: '2020-01-01',
        intervalDays: 3,
        easeFactor: 2.3,
        repetitionCount: 2,
      },
    ];
    const weakVerses: WeakVerseItem[] = [
      {
        id: 'w1',
        surahNumber: 2,
        surahName: 'البقرة',
        ayahNumber: 17,
        text: 'نص آية لا يجب إرساله',
        mistakeCount: 3,
        lastFailedDate: '2026-12-05',
      },
    ];

    const ctx = buildRichAdvisorContext({ profile, plans, logs, portions, weakVerses });
    const serialized = JSON.stringify(ctx);
    assert(!serialized.includes('secret@example.com') && !serialized.includes('مستخدم سري'), 'Must strip PII name/email');
    assert(!serialized.includes('نص آية لا يجب إرساله'), 'Must send Surah/Ayah ref only, never raw Quran text');
    assert(ctx.memorizedAyahsCount === 20, `Expected 20 memorized ayahs, got ${ctx.memorizedAyahsCount}`);
    assert(ctx.dueRevisionsCount === 1, `Expected 1 due portion, got ${ctx.dueRevisionsCount}`);
    assert(ctx.weeklyMinutes === 75, `Expected 75 weekly minutes, got ${ctx.weeklyMinutes}`);
    assert(Boolean(ctx.weakVerseRefs?.[0]?.includes('البقرة آية 17')), 'Includes weak verse Surah/Ayah reference');
    assert(Boolean(ctx.todayDate && /^\d{4}-\d{2}-\d{2}$/.test(ctx.todayDate)), 'Includes local todayDate for plan scheduling');

    const formatted = formatAnonymousUserMetrics(ctx);
    assert(formatted.includes('البقرة آية 17') && formatted.includes('خطة البقرة اليومية'), 'Server formats rich study context');
  });

  await test('buildMultiTurnContents produces valid alternating Gemini user/model turns starting with user', () => {
    const turns = buildMultiTurnContents(
      [
        { sender: 'advisor', text: 'رسالة ترحيب قديمة يجب تخطيها كبداية' },
        { sender: 'user', text: 'كيف أبدأ مراجعة البقرة؟' },
        { sender: 'advisor', text: 'ابدأ بربع يومياً.' },
      ],
      'وكم دقيقة أحتاج؟',
      { memorizedAyahsCount: 30, weakVersesCount: 2 },
      undefined,
      true
    );
    assert(turns[0].role === 'user', 'Multi-turn conversation must start with a user turn');
    assert(turns.length === 3, `Expected 3 alternating turns (user -> model -> user), got ${turns.length}`);
    assert(turns[2].parts[0].text.includes('وكم دقيقة أحتاج؟'), 'Final turn includes latest prompt');
    assert(turns[2].parts[0].text.includes('30 آية'), 'Final turn attaches anonymized metrics when enabled');
  });

  await test('validateAdvisorRequestBody rejects unknown keys and oversized prompts cleanly', () => {
    const badKey = validateAdvisorRequestBody({ message: 'مرحباً', injectedAdminField: true });
    assert(badKey.ok === false && badKey.code === 'INVALID_PAYLOAD', 'Rejects non-allowlisted payload fields');

    const tooLong = validateAdvisorRequestBody({ message: 'أ'.repeat(2050) });
    assert(tooLong.ok === false && tooLong.code === 'INPUT_TOO_LONG', 'Rejects prompts > 2000 chars');

    const valid = validateAdvisorRequestBody({
      message: 'حلّل خطتي',
      thinkingMode: 'deep',
      includeUserContext: false,
      stream: true,
    });
    assert(valid.ok === true, 'Accepts valid Gemini streaming & thinking payload');
  });

  await test('validateAndNormalizeAgentAction enforces strict tool allowlist, bounds, and confirmation flags', () => {
    assert(WIRD_TOOL_DECLARATIONS.length === 10, `Expected 10 WIRD agent tools, got ${WIRD_TOOL_DECLARATIONS.length}`);
    assert(validateAndNormalizeAgentAction('eval_arbitrary_js', { code: 'alert(1)' }) === null, 'Rejects unknown tools');
    assert(validateAndNormalizeAgentAction('navigate_to_page', { tab: 'admin-panel' }) === null, 'Rejects invalid nav tabs');
    assert(validateAndNormalizeAgentAction('open_mushaf_location', { page: 999 }) === null, 'Rejects out-of-range Mushaf page');

    const validPlan = validateAndNormalizeAgentAction('create_memorization_plan', {
      title: 'خطة سورة الملك',
      startSurah: 67,
      paceType: 'verses_per_day',
      paceQuantity: 5,
      restDays: [5],
    });
    assert(validPlan !== null && validPlan.name === 'create_memorization_plan' && !validPlan.requiresConfirmation, 'Validates plan creation');

    const deletePlan = validateAndNormalizeAgentAction('manage_memorization_plan', {
      operation: 'delete',
      planTitle: 'خطة سورة الملك',
    });
    assert(deletePlan !== null && deletePlan.requiresConfirmation === true, 'Flags plan deletion for explicit user confirmation');

    const resetAdhkar = validateAndNormalizeAgentAction('manage_tasbih_and_adhkar', {
      operation: 'reset_category',
      category: 'morning',
    });
    assert(resetAdhkar !== null && resetAdhkar.requiresConfirmation === true, 'Flags Adhkar reset for explicit user confirmation');
  });

  await test('executeWirdAgentAction creates real plans, updates settings atomically, and enforces destructive confirmation', async () => {
    let currentProfile: UserProfile = {
      name: 'حافظ',
      email: '',
      memorizationGoal: 'القرآن',
      preferredReciter: 'alafasy',
      quranFontSize: 'md',
      audioAutoPlay: false,
      repetitionTarget: 5,
      theme: 'light',
      streakDays: 0,
      lastActiveDate: '2026-12-06',
    };
    let currentEnginePlans: EngineGeneratedPlan[] = [];
    let navigatedTab: string | null = null;
    let openedMushafPage: number | null = null;
    let appliedThemePatch: Record<string, unknown> | null = null;

    const bridge: WirdAgentRuntimeBridge = {
      navigateToTab: (tab) => {
        navigatedTab = tab;
      },
      openMushafPage: (page) => {
        openedMushafPage = page;
      },
      startSession: () => {},
      getProfile: () => currentProfile,
      saveProfile: async (updated) => {
        currentProfile = updated;
        return true;
      },
      getEnginePlans: () => currentEnginePlans,
      saveEnginePlans: async (updated) => {
        currentEnginePlans = updated;
        return true;
      },
      updateThemePreferences: (partial) => {
        appliedThemePatch = partial as Record<string, unknown>;
      },
      setThemeMode: async (mode) => {
        currentProfile = { ...currentProfile, theme: mode };
      },
      addWeakVerse: async () => true,
      showToast: () => {},
    };

    // 1. Create a real Surah Al-Mulk memorization plan via PlanningEngine
    const planProposal = validateAndNormalizeAgentAction('create_memorization_plan', {
      title: 'خطة سورة الملك التجريبية',
      startSurah: 67,
      endSurah: 67,
      paceType: 'verses_per_day',
      paceQuantity: 5,
      restDays: [5],
    });
    assert(planProposal !== null, 'Plan proposal validated');
    const created = await executeWirdAgentAction(planProposal!, bridge);
    assert(created.status === 'executed', `Plan creation failed: ${created.summaryAr}`);
    assert(currentEnginePlans.length === 1 && currentEnginePlans[0].meta.totalVerses === 30, 'Generated real 30-verse Al-Mulk plan');
    assert(currentEnginePlans[0].isActive === true, 'Newly created plan is set active');

    // 2. Destructive delete requires confirmation before mutating
    const delProposal = validateAndNormalizeAgentAction('manage_memorization_plan', {
      operation: 'delete',
      planId: currentEnginePlans[0].id,
    });
    const pendingDel = await executeWirdAgentAction(delProposal!, bridge, { userConfirmed: false });
    assert(pendingDel.status === 'pending_confirmation' && currentEnginePlans.length === 1, 'Delete waits for user confirmation');
    const confirmedDel = await executeWirdAgentAction(delProposal!, bridge, { userConfirmed: true });
    assert(confirmedDel.status === 'executed' && currentEnginePlans.length === 0, 'Confirmed delete removes plan cleanly');

    // 3. Atomic settings update (theme + reciter + design simultaneously)
    const settingsProposal = validateAndNormalizeAgentAction('update_app_settings', {
      theme: 'dark',
      preferredReciter: 'husary',
      design: 'design-b',
    });
    const settingsRes = await executeWirdAgentAction(settingsProposal!, bridge);
    assert(settingsRes.status === 'executed', 'Settings action executed');
    assert(
      currentProfile.theme === 'dark' && currentProfile.preferredReciter === 'husary',
      'Simultaneous theme + reciter updates persist atomically without race overwrite'
    );
    assert(appliedThemePatch !== null && appliedThemePatch['design'] === 'design-b', 'Applies design preference');

    // 4. Navigation & Mushaf page jump
    const mushafProposal = validateAndNormalizeAgentAction('open_mushaf_location', { surahNumber: 67 });
    const mushafRes = await executeWirdAgentAction(mushafProposal!, bridge);
    assert(mushafRes.status === 'executed' && openedMushafPage === 562, `Al-Mulk opens Mushaf page 562 (got ${openedMushafPage})`);

    const navProposal = validateAndNormalizeAgentAction('navigate_to_page', { tab: 'settings' });
    const navRes = await executeWirdAgentAction(navProposal!, bridge);
    assert(navRes.status === 'executed' && navigatedTab === 'settings', 'Navigates to settings cleanly');
  });

  await test('Header removed page zoom box and Advisor workspace keeps pure Gemini architecture', () => {
    const headerSource = fs.readFileSync(path.resolve('./src/components/layout/Header.tsx'), 'utf8');
    const viewSource = fs.readFileSync(path.resolve('./src/components/assistant/QuranAdvisorView.tsx'), 'utf8');
    const serviceSource = fs.readFileSync(path.resolve('./src/services/advisorService.ts'), 'utf8');
    const vercelSource = fs.readFileSync(path.resolve('./vercel.json'), 'utf8');

    assert(!headerSource.includes('header-app-zoom-value'), 'Header no longer contains page zoom indicator');
    assert(!headerSource.includes('تكبير وتصغير حجم صفحة التطبيق'), 'Header no longer contains page zoom control group');
    assert(!viewSource.includes('منهجيات الحفظ المعتمدة'), 'Removed static Methodologies tab');
    assert(!viewSource.includes('قواعد ضبط المتشابهات'), 'Removed static Mutashabihat rules tab');
    assert(!viewSource.includes('حاسبة التخطيط القرآني'), 'Removed static Planning Calculator tab');
    assert(!viewSource.includes('dangerouslySetInnerHTML'), 'Zero dangerouslySetInnerHTML in Markdown renderer');
    assert(viewSource.includes('تفكير عميق') && viewSource.includes('متوازن'), 'Exposes Gemini thinking depth toggle');
    assert(viewSource.includes('مسار التفكير والتحليل'), 'Exposes collapsible Gemini thinking trace');
    assert(!serviceSource.includes('DeterministicAdvisorEngine'), 'AdvisorService never silently masks Gemini errors with canned answers');
    assert(vercelSource.includes('"api/advisor.ts"') && vercelSource.includes('"maxDuration": 60'), 'vercel.json grants 60s timeout to api/advisor.ts');
  });

  await test('buildBoundedChatPayload omits study metrics when includeUserContext is false', () => {
    const payload = buildBoundedChatPayload(
      'سؤال عام',
      [],
      { memorizedAyahsCount: 100, todayDate: '2026-12-06' },
      { thinkingMode: 'deep', includeUserContext: false, stream: true }
    );
    assert(payload.userData?.memorizedAyahsCount === undefined, 'Omits study metrics when user toggles off context');
    assert(payload.thinkingMode === 'deep' && payload.includeUserContext === false, 'Preserves thinkingMode & context flag');
  });

  return { passed, failed };
}
