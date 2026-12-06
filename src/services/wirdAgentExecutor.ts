import type { NavTabId } from '../components/layout/Sidebar';
import type { ReciterId, UserProfile } from '../types/quran';
import { ALL_SURAHS } from '../data/quranMeta';
import { QURAN_JUZ_STARTS } from '../data/quranNavigationIndex.generated';
import { loadSurahVerses, getAyahDisplayText } from '../data/quranDataLoader';
import { PlanningEngine, type EngineGeneratedPlan, type PlanGenerationInput } from './planningEngine';
import { PlanLifecycle } from './planLifecycle';
import { getLocalDateString } from './unifiedPortionService';
import {
  saveAudioRepeatCount,
  savePlaybackRate,
  savePreferredReciter,
  isStandardReciterId,
} from './audioPreferences';
import { type WirdThemePreferences } from './themePreferences';
import { saveMushafSpreadMode, saveMushafTafsirLayout } from './mushafSpreadService';
import {
  createReadingKhatma,
  deleteReadingKhatmaById,
  markReadingUntilPage,
  pauseReadingKhatma,
  readAllReadingKhatmas,
  resumeReadingKhatma,
  setActiveReadingKhatma,
} from './readingKhatmaService';
import {
  createCustomMushafRibbon,
  deleteCustomMushafRibbon,
  placeMushafRibbon,
  readMushafRibbons,
} from './mushafRibbonBookmarksService';
import {
  addCustomTasbihPhrase,
  resetAdhkarCategoryCounts,
  setFreeTasbihTarget,
  updateAdhkarReadingPrefs,
} from './adhkarProgressService';
import type { AdhkarCategory } from '../data/adhkarData';
import { createSecureId } from './secureId';
import { navigateTo } from './router';

export type WirdAgentToolName =
  | 'navigate_to_page'
  | 'open_mushaf_location'
  | 'start_memorization_session'
  | 'create_memorization_plan'
  | 'manage_memorization_plan'
  | 'update_app_settings'
  | 'manage_reading_khatma'
  | 'manage_mushaf_bookmark'
  | 'add_weak_verse_to_revision'
  | 'manage_tasbih_and_adhkar';

export interface AgentActionProposal {
  id: string;
  name: WirdAgentToolName;
  args: Record<string, unknown>;
  labelAr: string;
  requiresConfirmation: boolean;
}

export interface ExecutedAgentActionRecord {
  id: string;
  name: WirdAgentToolName;
  args: Record<string, unknown>;
  labelAr: string;
  requiresConfirmation: boolean;
  status: 'executed' | 'pending_confirmation' | 'cancelled' | 'failed';
  summaryAr: string;
  destinationTab?: NavTabId;
  destinationLabelAr?: string;
  destinationPage?: number;
}

export interface WirdAgentRuntimeBridge {
  navigateToTab: (tab: NavTabId, options?: { seerahChapterId?: string; seerahView?: 'characters' }) => void;
  openMushafPage: (page: number, khatmaId?: string) => void;
  startSession: (surahNumber: number, startAyah: number, endAyah: number, mode: 'memorize' | 'review') => void;
  getProfile: () => UserProfile;
  saveProfile: (updated: UserProfile) => Promise<boolean>;
  getEnginePlans: () => EngineGeneratedPlan[];
  saveEnginePlans: (updated: EngineGeneratedPlan[]) => Promise<boolean>;
  updateThemePreferences: (partial: Partial<Omit<WirdThemePreferences, 'schemaVersion'>>) => void;
  setThemeMode: (mode: 'light' | 'dark') => Promise<void>;
  addWeakVerse: (
    surahNumber: number,
    surahName: string,
    ayahNumber: number,
    text: string,
    notes: string,
    mutationId: string
  ) => Promise<boolean>;
  showToast: (message: string, type?: 'success' | 'info' | 'warn' | 'error') => void;
}

const VALID_NAV_TABS: ReadonlySet<NavTabId> = new Set([
  'dashboard',
  'library',
  'plans',
  'session',
  'revision',
  'tests',
  'progress',
  'advisor',
  'adhkar',
  'seerah',
  'series',
  'ruqyah',
  'settings',
]);

const TAB_NAMES_AR: Record<string, string> = {
  dashboard: 'الرئيسية',
  library: 'المصحف والقرآن الكريم',
  plans: 'خطط الحفظ',
  session: 'جلسة الحفظ',
  revision: 'المراجعة والتثبيت',
  tests: 'اختبارات الحفظ',
  progress: 'التقدم والإنجاز',
  advisor: 'المساعد الذكي',
  adhkar: 'الأذكار والمسبحة',
  seerah: 'السيرة النبوية',
  series: 'السلاسل المرئية',
  ruqyah: 'الرقية الشرعية',
  settings: 'الإعدادات',
};

const RECITER_NAMES_AR: Record<ReciterId, string> = {
  alafasy: 'مشاري العفاسي',
  husary: 'محمود خليل الحصري',
  minshawi: 'محمد صديق المنشاوي',
  abdulbasit: 'عبد الباسط عبد الصمد',
  sudais: 'عبد الرحمن السديس',
  shuraim: 'سعود الشريم',
  ajamy: 'أحمد العجمي',
  ghamdi: 'سعد الغامدي',
};

const JUZ_STARTS_MAP = QURAN_JUZ_STARTS as unknown as Record<
  string,
  { surahNumber: number; ayahNumber: number; page: number }
>;

function resolveTargetEnginePlan(
  plans: EngineGeneratedPlan[],
  planId?: unknown,
  planTitle?: unknown
): EngineGeneratedPlan | undefined {
  if (typeof planId === 'string' && planId.trim()) {
    const exact = plans.find((p) => p.id === planId.trim());
    if (exact) return exact;
  }
  if (typeof planTitle === 'string' && planTitle.trim()) {
    const q = planTitle.trim().toLowerCase();
    const byTitle = plans.find((p) => p.title.toLowerCase().includes(q));
    if (byTitle) return byTitle;
  }
  return plans.find((p) => p.isActive) || plans[0];
}

function resolveMushafPageFromArgs(args: Record<string, unknown>): {
  page: number;
  labelAr: string;
} | null {
  const rawPage = Number(args.page);
  if (Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 604) {
    return { page: rawPage, labelAr: `صفحة ${rawPage}` };
  }
  const rawSurah = Number(args.surahNumber);
  if (Number.isInteger(rawSurah) && rawSurah >= 1 && rawSurah <= 114) {
    const surah = ALL_SURAHS[rawSurah - 1];
    if (surah) {
      return { page: surah.pageStart, labelAr: `سورة ${surah.name} (ص ${surah.pageStart})` };
    }
  }
  const rawJuz = Number(args.juzNumber);
  if (Number.isInteger(rawJuz) && rawJuz >= 1 && rawJuz <= 30) {
    const juz = JUZ_STARTS_MAP[String(rawJuz)];
    if (juz) {
      return { page: juz.page, labelAr: `الجزء ${rawJuz} (ص ${juz.page})` };
    }
  }
  return null;
}

/**
 * Deterministically validates and executes a single Gemini tool proposal against real
 * WIRD application state and journaled/Cloud-Sync-V4 services.
 */
export async function executeWirdAgentAction(
  proposal: AgentActionProposal,
  bridge: WirdAgentRuntimeBridge,
  options?: { userConfirmed?: boolean; deferNavigation?: boolean }
): Promise<ExecutedAgentActionRecord> {
  const baseRecord = {
    id: proposal.id,
    name: proposal.name,
    args: proposal.args,
    labelAr: proposal.labelAr,
    requiresConfirmation: proposal.requiresConfirmation,
  };

  if (proposal.requiresConfirmation && !options?.userConfirmed) {
    return {
      ...baseRecord,
      status: 'pending_confirmation',
      summaryAr: `يتطلب هذا الإجراء موافقتك قبل التنفيذ: ${proposal.labelAr}`,
    };
  }

  try {
    switch (proposal.name) {
      case 'navigate_to_page': {
        const rawTab = String(proposal.args.tab || '').toLowerCase() as NavTabId;
        if (!VALID_NAV_TABS.has(rawTab)) {
          return { ...baseRecord, status: 'failed', summaryAr: 'الصفحة المطلوبة غير صالحة.' };
        }
        const seerahChapterId =
          typeof proposal.args.seerahChapterId === 'string' && /^ch-\d{2}$/.test(proposal.args.seerahChapterId)
            ? proposal.args.seerahChapterId
            : undefined;
        const seerahView = proposal.args.seerahView === 'characters' ? 'characters' : undefined;

        if (!options?.deferNavigation) {
          if (rawTab === 'seerah' && (seerahChapterId || seerahView)) {
            navigateTo({ tab: 'seerah', seerahChapterId, seerahView });
          } else {
            bridge.navigateToTab(rawTab, { seerahChapterId, seerahView });
          }
          bridge.showToast(`تم نقلك إلى ${TAB_NAMES_AR[rawTab] || rawTab}.`, 'info');
        }

        return {
          ...baseRecord,
          status: 'executed',
          summaryAr: `تم الانتقال إلى ${TAB_NAMES_AR[rawTab] || rawTab}.`,
          destinationTab: rawTab,
          destinationLabelAr: `فتح ${TAB_NAMES_AR[rawTab] || rawTab}`,
        };
      }

      case 'open_mushaf_location': {
        const resolved = resolveMushafPageFromArgs(proposal.args);
        if (!resolved) {
          return { ...baseRecord, status: 'failed', summaryAr: 'تعذر تحديد موضع المصحف المطلوب.' };
        }
        const khatmaId =
          typeof proposal.args.khatmaId === 'string' && proposal.args.khatmaId.trim()
            ? proposal.args.khatmaId.trim()
            : undefined;
        if (!options?.deferNavigation) {
          bridge.openMushafPage(resolved.page, khatmaId);
          bridge.showToast(`تم فتح المصحف على ${resolved.labelAr}.`, 'info');
        }
        return {
          ...baseRecord,
          status: 'executed',
          summaryAr: `تم فتح المصحف المطبوع على ${resolved.labelAr}.`,
          destinationTab: 'library',
          destinationPage: resolved.page,
          destinationLabelAr: `فتح ${resolved.labelAr}`,
        };
      }

      case 'start_memorization_session': {
        const surahNumber = Number(proposal.args.surahNumber);
        const surahMeta = ALL_SURAHS[surahNumber - 1];
        if (!surahMeta) {
          return { ...baseRecord, status: 'failed', summaryAr: 'رقم السورة غير صالح.' };
        }
        const startAyah = Math.min(Math.max(1, Number(proposal.args.startAyah) || 1), surahMeta.versesCount);
        const rawEnd = Number(proposal.args.endAyah);
        const endAyah = Number.isInteger(rawEnd) && rawEnd >= startAyah
          ? Math.min(rawEnd, surahMeta.versesCount)
          : surahMeta.versesCount;
        const mode: 'memorize' | 'review' = proposal.args.mode === 'review' ? 'review' : 'memorize';

        if (!options?.deferNavigation) {
          bridge.startSession(surahMeta.number, startAyah, endAyah, mode);
          bridge.showToast(
            `بدأت جلسة ${mode === 'review' ? 'المراجعة' : 'الحفظ'}: سورة ${surahMeta.name} (${startAyah}-${endAyah}).`,
            'success'
          );
        }

        return {
          ...baseRecord,
          status: 'executed',
          summaryAr: `تم تجهيز جلسة ${mode === 'review' ? 'مراجعة' : 'حفظ'} سورة ${surahMeta.name} (الآيات ${startAyah}–${endAyah}).`,
          destinationTab: 'session',
          destinationLabelAr: 'الانتقال للجلسة',
        };
      }

      case 'create_memorization_plan': {
        const startSurahNum = Number(proposal.args.startSurah);
        const startSurahMeta = ALL_SURAHS[startSurahNum - 1];
        if (!startSurahMeta) {
          return { ...baseRecord, status: 'failed', summaryAr: 'سورة بداية الخطة غير صالحة.' };
        }
        const endSurahNum = Number(proposal.args.endSurah) || startSurahNum;
        const endSurahMeta = ALL_SURAHS[endSurahNum - 1] || startSurahMeta;

        const startAyah = Math.min(Math.max(1, Number(proposal.args.startAyah) || 1), startSurahMeta.versesCount);
        const rawEndAyah = Number(proposal.args.endAyah);
        const endAyah =
          Number.isInteger(rawEndAyah) && rawEndAyah >= 1
            ? Math.min(rawEndAyah, endSurahMeta.versesCount)
            : endSurahMeta.versesCount;

        const today = getLocalDateString();
        const startDate =
          typeof proposal.args.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(proposal.args.startDate)
            ? proposal.args.startDate
            : today;
        const rawPaceType = String(proposal.args.paceType || 'verses_per_day');
        const paceType: PlanGenerationInput['paceType'] =
          rawPaceType === 'pages_per_day' || rawPaceType === 'by_target_date'
            ? rawPaceType
            : 'verses_per_day';
        const paceQuantity =
          paceType === 'pages_per_day'
            ? Math.min(20, Math.max(0.25, Number(proposal.args.paceQuantity) || 1))
            : Math.min(100, Math.max(1, Math.round(Number(proposal.args.paceQuantity) || 5)));

        const restDaysRaw = Array.isArray(proposal.args.restDays)
          ? proposal.args.restDays
              .map((d) => Number(d))
              .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
          : [5];
        const restDays = Array.from(new Set(restDaysRaw)).slice(0, 6);
        const activeDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !restDays.includes(d));
        if (activeDays.length === 0) activeDays.push(0, 1, 2, 3, 4, 6);

        const levelRaw = String(proposal.args.level || 'intermediate');
        const level: PlanGenerationInput['level'] =
          levelRaw === 'beginner' || levelRaw === 'advanced' || levelRaw === 'hafiz'
            ? levelRaw
            : 'intermediate';

        const title =
          typeof proposal.args.title === 'string' && proposal.args.title.trim()
            ? proposal.args.title.trim().slice(0, 100)
            : startSurahMeta.number === endSurahMeta.number
              ? `خطة حفظ سورة ${startSurahMeta.name}`
              : `خطة حفظ من ${startSurahMeta.name} إلى ${endSurahMeta.name}`;

        const input: PlanGenerationInput = {
          title,
          startSurah: startSurahMeta.number,
          startAyah,
          endSurah: endSurahMeta.number,
          endAyah,
          startDate,
          ...(paceType === 'by_target_date' && typeof proposal.args.targetEndDate === 'string'
            ? { targetEndDate: proposal.args.targetEndDate }
            : {}),
          level,
          dailyAvailableMinutes: Math.min(240, Math.max(5, Math.round(Number(proposal.args.dailyAvailableMinutes) || 30))),
          dailyRevisionMinutes: Math.min(240, Math.max(5, Math.round(Number(proposal.args.dailyRevisionMinutes) || 20))),
          paceType,
          paceQuantity,
          activeDays,
          restDays,
          schedulePreference:
            proposal.args.schedulePreference === 'single_session' ? 'single_session' : 'morning_evening',
          consolidationMode:
            proposal.args.consolidationMode === 'rolling_standard' || proposal.args.consolidationMode === 'standard'
              ? 'standard'
              : proposal.args.consolidationMode === 'milestone_ladder'
                ? 'milestone_ladder'
                : 'hierarchical_stop',
        };

        const generated = PlanningEngine.generatePlan(input);
        const setActive = proposal.args.setActive !== false;
        generated.isActive = setActive;

        const existing = bridge.getEnginePlans();
        const updated = [
          generated,
          ...existing.map((p) => (setActive ? { ...p, isActive: false } : p)),
        ];
        const saved = await bridge.saveEnginePlans(updated);
        if (!saved) {
          return {
            ...baseRecord,
            status: 'failed',
            summaryAr: 'تعذر حفظ الخطة في التخزين الدائم. يرجى المحاولة مرة أخرى.',
          };
        }

        bridge.showToast(`تم إنشاء وحفظ خطة «${generated.title}» بنجاح.`, 'success');
        const paceText =
          paceType === 'pages_per_day'
            ? `${paceQuantity} وجه يومياً`
            : paceType === 'by_target_date'
              ? `${generated.feasibility.dailyPaceVerses} آية يومياً`
              : `${paceQuantity} آيات يومياً`;

        return {
          ...baseRecord,
          status: 'executed',
          summaryAr: `تم إنشاء وحفظ خطة «${generated.title}» (${generated.meta.totalVerses} آية · ${paceText} · ${generated.meta.activeStudyDaysCount} يوم دراسة · تاريخ الختم المتوقع ${generated.meta.projectedEndDate}).`,
          destinationTab: 'plans',
          destinationLabelAr: 'عرض الخطة في خطط الحفظ',
        };
      }

      case 'manage_memorization_plan': {
        const operation = String(proposal.args.operation || '');
        const plans = bridge.getEnginePlans();
        const target = resolveTargetEnginePlan(plans, proposal.args.planId, proposal.args.planTitle);
        if (!target) {
          return { ...baseRecord, status: 'failed', summaryAr: 'لا توجد خطة حفظ ذكية حالياً لتعديلها.' };
        }

        let updatedPlans: EngineGeneratedPlan[] = plans;
        let summaryAr = '';
        const today = getLocalDateString();

        if (operation === 'pause') {
          updatedPlans = plans.map((p) => (p.id === target.id ? PlanLifecycle.pausePlan(p, today) : p));
          summaryAr = `تم إيقاف خطة «${target.title}» مؤقتاً مع الحفاظ على كل تقدمك.`;
        } else if (operation === 'resume') {
          updatedPlans = plans.map((p) => (p.id === target.id ? PlanLifecycle.resumePlan(p, today) : p));
          summaryAr = `تم استئناف خطة «${target.title}» وإعادة جدولة المهام المتبقية بدءاً من اليوم.`;
        } else if (operation === 'activate') {
          updatedPlans = plans.map((p) => ({
            ...p,
            isActive: p.id === target.id,
            ...(p.id === target.id ? { isPaused: false } : {}),
          }));
          summaryAr = `تم تفعيل خطة «${target.title}» كخطتك النشطة الآن.`;
        } else if (operation === 'shift_missed_forward') {
          const shifted = PlanLifecycle.shiftMissedForward(target, today);
          if (!shifted.changed) {
            return {
              ...baseRecord,
              status: 'executed',
              summaryAr: shifted.actionLabelAr,
              destinationTab: 'plans',
              destinationLabelAr: 'فتح خطط الحفظ',
            };
          }
          updatedPlans = plans.map((p) => (p.id === target.id ? shifted.plan : p));
          summaryAr = `تم ترحيل الأيام الفائتة في خطة «${target.title}» بنجاح (${shifted.actionLabelAr}).`;
        } else if (operation === 'adjust_pace') {
          const nextPaceType =
            proposal.args.newPaceType === 'pages_per_day' ? 'pages_per_day' : 'verses_per_day';
          const nextPaceQty =
            nextPaceType === 'pages_per_day'
              ? Math.min(20, Math.max(0.25, Number(proposal.args.newPaceQuantity) || 1))
              : Math.min(100, Math.max(1, Math.round(Number(proposal.args.newPaceQuantity) || 5)));
          const regenerated = PlanningEngine.generatePlan({
            ...target.input,
            startDate: today,
            paceType: nextPaceType,
            paceQuantity: nextPaceQty,
          });
          regenerated.id = target.id;
          regenerated.isActive = target.isActive;
          regenerated.isPaused = target.isPaused;
          updatedPlans = plans.map((p) => (p.id === target.id ? regenerated : p));
          summaryAr = `تم تعديل وتيرة خطة «${target.title}» إلى ${nextPaceQty} ${nextPaceType === 'pages_per_day' ? 'وجه' : 'آية'} يومياً (الختم المتوقع ${regenerated.meta.projectedEndDate}).`;
        } else if (operation === 'delete') {
          updatedPlans = plans.filter((p) => p.id !== target.id);
          summaryAr = `تم حذف خطة «${target.title}».`;
        } else {
          return { ...baseRecord, status: 'failed', summaryAr: 'نوع التعديل المطلوب على الخطة غير مدعوم.' };
        }

        const saved = await bridge.saveEnginePlans(updatedPlans);
        if (!saved) {
          return { ...baseRecord, status: 'failed', summaryAr: 'تعذر حفظ تعديل الخطة.' };
        }
        bridge.showToast(summaryAr, 'success');
        return {
          ...baseRecord,
          status: 'executed',
          summaryAr,
          destinationTab: 'plans',
          destinationLabelAr: 'عرض خطط الحفظ',
        };
      }

      case 'update_app_settings': {
        const args = proposal.args;
        const appliedLabels: string[] = [];

        // 1. Profile fields (name, goal, theme, preferredReciter)
        const currentProfile = bridge.getProfile();
        const nextProfile: UserProfile = { ...currentProfile };
        let profileDirty = false;

        if (typeof args.userName === 'string' && args.userName.trim()) {
          nextProfile.name = args.userName.trim().slice(0, 60);
          profileDirty = true;
          appliedLabels.push(`الاسم: ${nextProfile.name}`);
        }
        if (typeof args.memorizationGoal === 'string' && args.memorizationGoal.trim()) {
          nextProfile.memorizationGoal = args.memorizationGoal.trim().slice(0, 120);
          profileDirty = true;
          appliedLabels.push(`الهدف القرآني`);
        }
        if (args.theme === 'light' || args.theme === 'dark') {
          nextProfile.theme = args.theme;
          profileDirty = true;
          appliedLabels.push(args.theme === 'dark' ? 'الوضع الليلي' : 'الوضع النهاري');
        }
        if (isStandardReciterId(args.preferredReciter)) {
          nextProfile.preferredReciter = args.preferredReciter;
          savePreferredReciter(args.preferredReciter);
          profileDirty = true;
          appliedLabels.push(`القارئ: ${RECITER_NAMES_AR[args.preferredReciter]}`);
        }

        if (profileDirty) {
          const ok = await bridge.saveProfile(nextProfile);
          if (!ok) {
            return { ...baseRecord, status: 'failed', summaryAr: 'تعذر حفظ إعدادات الملف الشخصي.' };
          }
        }

        // 2. Theme / Visual Appearance Preferences
        const themePatch: Partial<Omit<WirdThemePreferences, 'schemaVersion'>> = {};
        if (args.design === 'design-a' || args.design === 'design-b') {
          themePatch.design = args.design;
          themePatch.preset = args.design;
          appliedLabels.push(args.design === 'design-b' ? 'التصميم B' : 'التصميم A');
        }
        if (args.density === 'comfortable' || args.density === 'compact') {
          themePatch.density = args.density;
          appliedLabels.push(args.density === 'compact' ? 'كثافة مدمجة' : 'كثافة مريحة');
        }
        if (args.corners === 'refined' || args.corners === 'soft') {
          themePatch.corners = args.corners;
          appliedLabels.push(args.corners === 'soft' ? 'حواف ناعمة' : 'حواف دقيقة');
        }
        if (args.paperTone === 'default' || args.paperTone === 'madinah-cream' || args.paperTone === 'sepia-warm') {
          themePatch.paperTone = args.paperTone;
          appliedLabels.push('درجة لون الورق');
        }
        if (args.quranFont === 'amiri-quran' || args.quranFont === 'scheherazade') {
          themePatch.quranFont = args.quranFont;
          appliedLabels.push(args.quranFont === 'scheherazade' ? 'خط شهرزاد' : 'خط أميري قرآن');
        }
        if (Object.keys(themePatch).length > 0) {
          bridge.updateThemePreferences(themePatch);
        }

        // 3. Audio speed & repeat count
        if (typeof args.playbackRate === 'number') {
          const savedRate = savePlaybackRate(args.playbackRate);
          appliedLabels.push(`سرعة التلاوة ${savedRate}x`);
        }
        if (typeof args.audioRepeatCount === 'number') {
          const savedRep = saveAudioRepeatCount(args.audioRepeatCount);
          appliedLabels.push(savedRep === -1 ? 'تكرار مستمر' : `تكرار الآية ${savedRep} مرات`);
        }

        // 4. Mushaf layout & Tafsir layout
        if (args.mushafSpreadMode === 'auto' || args.mushafSpreadMode === 'single' || args.mushafSpreadMode === 'double') {
          saveMushafSpreadMode('library', args.mushafSpreadMode);
          appliedLabels.push(
            args.mushafSpreadMode === 'single'
              ? 'عرض صفحة واحدة للمصحف'
              : args.mushafSpreadMode === 'double'
                ? 'عرض صفحتين للمصحف'
                : 'عرض المصحف التلقائي'
          );
        }
        if (args.tafsirDesktopLayout === 'side' || args.tafsirDesktopLayout === 'replace') {
          saveMushafTafsirLayout('library', args.tafsirDesktopLayout);
          appliedLabels.push(
            args.tafsirDesktopLayout === 'replace' ? 'التفسير في الصفحة المقابلة' : 'التفسير كنافذة سفلية'
          );
        }

        // 5. Adhkar reading prefs
        const adhkarPatch: Record<string, unknown> = {};
        if (
          args.adhkarFontScale === 'sm' ||
          args.adhkarFontScale === 'md' ||
          args.adhkarFontScale === 'lg' ||
          args.adhkarFontScale === 'xl'
        ) {
          adhkarPatch.fontScale = args.adhkarFontScale;
          appliedLabels.push('حجم خط الأذكار');
        }
        if (typeof args.adhkarAutoAdvance === 'boolean') {
          adhkarPatch.autoAdvance = args.adhkarAutoAdvance;
          appliedLabels.push(args.adhkarAutoAdvance ? 'الانتقال التلقائي للأذكار' : 'إيقاف الانتقال التلقائي للأذكار');
        }
        if (typeof args.adhkarShowVirtue === 'boolean') {
          adhkarPatch.showVirtueAndSource = args.adhkarShowVirtue;
          appliedLabels.push(args.adhkarShowVirtue ? 'إظهار فضل الذكر' : 'إخفاء فضل الذكر');
        }
        if (Object.keys(adhkarPatch).length > 0) {
          updateAdhkarReadingPrefs(adhkarPatch as any);
        }

        if (appliedLabels.length === 0) {
          return { ...baseRecord, status: 'failed', summaryAr: 'لم يتم العثور على إعدادات صالحة لتعديلها.' };
        }

        const summaryAr = `تم تحديث الإعدادات: ${appliedLabels.join(' · ')}.`;
        bridge.showToast(summaryAr, 'success');
        return {
          ...baseRecord,
          status: 'executed',
          summaryAr,
          destinationTab: 'settings',
          destinationLabelAr: 'مراجعة الإعدادات',
        };
      }

      case 'manage_reading_khatma': {
        const op = String(proposal.args.operation || '');
        const all = readAllReadingKhatmas();
        const targetId =
          typeof proposal.args.khatmaId === 'string' && proposal.args.khatmaId.trim()
            ? proposal.args.khatmaId.trim()
            : all.activeKhatmaId || all.khatmas[0]?.id;

        if (op === 'create') {
          const durationDays = Math.min(365, Math.max(1, Math.round(Number(proposal.args.durationDays) || 30)));
          const sessionsPerDay = Math.min(6, Math.max(1, Math.round(Number(proposal.args.sessionsPerDay) || 2)));
          const startPage = Math.min(604, Math.max(1, Math.round(Number(proposal.args.startPage) || 1)));
          const endPage = Math.min(604, Math.max(startPage, Math.round(Number(proposal.args.endPage) || 604)));
          const title =
            typeof proposal.args.title === 'string' && proposal.args.title.trim()
              ? proposal.args.title.trim().slice(0, 80)
              : `ختمة ${durationDays} يوماً`;
          const created = createReadingKhatma({ title, durationDays, sessionsPerDay, startPage, endPage });
          const summaryAr = `تم إنشاء ختمة القراءة «${created.title || title}» (${durationDays} يوماً · صفحات ${startPage}–${endPage}).`;
          bridge.showToast(summaryAr, 'success');
          return {
            ...baseRecord,
            status: 'executed',
            summaryAr,
            destinationTab: 'library',
            destinationPage: startPage,
            destinationLabelAr: 'فتح الختمة في المصحف',
          };
        }

        if (!targetId) {
          return { ...baseRecord, status: 'failed', summaryAr: 'لا توجد ختمة قراءة حالية لتعديلها.' };
        }

        if (op === 'pause') {
          pauseReadingKhatma(undefined, undefined, targetId);
          const summaryAr = 'تم إيقاف ختمة القراءة مؤقتاً.';
          bridge.showToast(summaryAr, 'success');
          return { ...baseRecord, status: 'executed', summaryAr, destinationTab: 'library', destinationLabelAr: 'فتح المصحف' };
        }
        if (op === 'resume') {
          resumeReadingKhatma(undefined, undefined, targetId);
          const summaryAr = 'تم استئناف ختمة القراءة.';
          bridge.showToast(summaryAr, 'success');
          return { ...baseRecord, status: 'executed', summaryAr, destinationTab: 'library', destinationLabelAr: 'فتح المصحف' };
        }
        if (op === 'set_active') {
          setActiveReadingKhatma(targetId);
          const summaryAr = 'تم تفعيل ختمة القراءة المختارة.';
          bridge.showToast(summaryAr, 'success');
          return { ...baseRecord, status: 'executed', summaryAr, destinationTab: 'library', destinationLabelAr: 'فتح المصحف' };
        }
        if (op === 'mark_until_page') {
          const page = Math.min(604, Math.max(1, Math.round(Number(proposal.args.page) || 1)));
          markReadingUntilPage(page, targetId);
          const summaryAr = `تم تسجيل إنجاز القراءة حتى صفحة ${page}.`;
          bridge.showToast(summaryAr, 'success');
          return {
            ...baseRecord,
            status: 'executed',
            summaryAr,
            destinationTab: 'library',
            destinationPage: Math.min(604, page + 1),
            destinationLabelAr: 'متابعة القراءة في المصحف',
          };
        }
        if (op === 'delete') {
          deleteReadingKhatmaById(targetId);
          const summaryAr = 'تم حذف ختمة القراءة.';
          bridge.showToast(summaryAr, 'success');
          return { ...baseRecord, status: 'executed', summaryAr, destinationTab: 'library', destinationLabelAr: 'فتح المصحف' };
        }

        return { ...baseRecord, status: 'failed', summaryAr: 'عملية ختمة القراءة غير مدعومة.' };
      }

      case 'manage_mushaf_bookmark': {
        const op = String(proposal.args.operation || '');
        const page = Math.min(604, Math.max(1, Math.round(Number(proposal.args.page) || 1)));
        const note = typeof proposal.args.note === 'string' ? proposal.args.note.trim().slice(0, 140) : undefined;

        if (op === 'create_custom') {
          const label =
            typeof proposal.args.label === 'string' && proposal.args.label.trim()
              ? proposal.args.label.trim().slice(0, 48)
              : `فاصل صفحة ${page}`;
          const colorHex =
            typeof proposal.args.colorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(proposal.args.colorHex)
              ? proposal.args.colorHex
              : '#0F6A4B';
          createCustomMushafRibbon({ labelAr: label, colorHex, page, note });
          const summaryAr = `تم إنشاء فاصل المصحف «${label}» وتثبيته عند صفحة ${page}.`;
          bridge.showToast(summaryAr, 'success');
          return {
            ...baseRecord,
            status: 'executed',
            summaryAr,
            destinationTab: 'library',
            destinationPage: page,
            destinationLabelAr: `فتح صفحة ${page}`,
          };
        }

        if (op === 'place') {
          const ribbons = readMushafRibbons();
          const rawRequestedId = typeof proposal.args.ribbonId === 'string' ? proposal.args.ribbonId.trim() : '';
          const requestedId = rawRequestedId === 'reading' ? 'khatma' : rawRequestedId;
          const matched =
            ribbons.find((r) => r.id === requestedId) ||
            ribbons.find((r) => r.id === 'khatma') ||
            ribbons[0];
          const ribbonId = matched?.id || 'khatma';
          placeMushafRibbon(ribbonId, page, note);
          const summaryAr = `تم تثبيت فاصل «${matched?.labelAr || 'فاصل الختمة'}» عند صفحة ${page} في المصحف.`;
          bridge.showToast(summaryAr, 'success');
          return {
            ...baseRecord,
            status: 'executed',
            summaryAr,
            destinationTab: 'library',
            destinationPage: page,
            destinationLabelAr: `فتح صفحة ${page}`,
          };
        }

        if (op === 'delete') {
          const ribbonId = typeof proposal.args.ribbonId === 'string' ? proposal.args.ribbonId.trim() : '';
          if (!ribbonId) {
            return { ...baseRecord, status: 'failed', summaryAr: 'لم يُحدد معرف الفاصل المطلوب حذفه.' };
          }
          deleteCustomMushafRibbon(ribbonId);
          const summaryAr = 'تم حذف فاصل المصحف.';
          bridge.showToast(summaryAr, 'success');
          return { ...baseRecord, status: 'executed', summaryAr, destinationTab: 'library', destinationLabelAr: 'فتح المصحف' };
        }

        return { ...baseRecord, status: 'failed', summaryAr: 'عملية الفاصل غير مدعومة.' };
      }

      case 'add_weak_verse_to_revision': {
        const surahNumber = Number(proposal.args.surahNumber);
        const ayahNumber = Number(proposal.args.ayahNumber);
        const surahMeta = ALL_SURAHS[surahNumber - 1];
        if (!surahMeta || !Number.isInteger(ayahNumber) || ayahNumber < 1 || ayahNumber > surahMeta.versesCount) {
          return { ...baseRecord, status: 'failed', summaryAr: 'إحداثيات السورة أو الآية غير صالحة.' };
        }
        // Always pull authentic Quran text from the verified local corpus — NEVER from AI output
        const verses = await loadSurahVerses(surahMeta.number);
        const ayahObj = verses.find((v) => v.numberInSurah === ayahNumber);
        const canonicalText = ayahObj ? await getAyahDisplayText(ayahObj) : '';
        if (!canonicalText) {
          return { ...baseRecord, status: 'failed', summaryAr: 'تعذر تحميل نص الآية الموثق من المصحف المحلي.' };
        }
        const notes =
          typeof proposal.args.notes === 'string' && proposal.args.notes.trim()
            ? proposal.args.notes.trim().slice(0, 200)
            : 'أُضيفت للمراجعة والتثبيت عبر المساعد الذكي';
        const ok = await bridge.addWeakVerse(
          surahMeta.number,
          surahMeta.name,
          ayahNumber,
          canonicalText,
          notes,
          `agent-weak-${createSecureId()}`
        );
        if (!ok) {
          return { ...baseRecord, status: 'failed', summaryAr: 'تعذر تسجيل الآية في جدول المراجعة المستعجلة.' };
        }
        return {
          ...baseRecord,
          status: 'executed',
          summaryAr: `تمت إضافة الآية ${ayahNumber} من سورة ${surahMeta.name} إلى جدول المراجعة المستعجلة.`,
          destinationTab: 'revision',
          destinationLabelAr: 'فتح مركز المراجعة',
        };
      }

      case 'manage_tasbih_and_adhkar': {
        const op = String(proposal.args.operation || '');
        if (op === 'add_custom_tasbih') {
          const phrase = typeof proposal.args.phrase === 'string' ? proposal.args.phrase.trim() : '';
          if (!phrase) {
            return { ...baseRecord, status: 'failed', summaryAr: 'نص الذكر مطلوب لإضافته للمسبحة.' };
          }
          const target = Math.min(10_000, Math.max(1, Math.round(Number(proposal.args.defaultTarget) || 33)));
          const virtue = typeof proposal.args.virtue === 'string' ? proposal.args.virtue.trim() : undefined;
          addCustomTasbihPhrase({
            phrase,
            defaultTarget: target,
            virtue,
            sourceKind: 'manual',
            sourceLabel: 'أُضيف عبر المساعد الذكي',
          });
          const summaryAr = `تمت إضافة الذكر «${phrase.slice(0, 48)}» إلى المسبحة الإلكترونية (هدف ${target}).`;
          bridge.showToast(summaryAr, 'success');
          return { ...baseRecord, status: 'executed', summaryAr, destinationTab: 'adhkar', destinationLabelAr: 'فتح الأذكار والمسبحة' };
        }

        if (op === 'add_quran_tasbih') {
          const surahNumber = Number(proposal.args.surahNumber);
          const ayahNumber = Number(proposal.args.ayahNumber);
          const surahMeta = ALL_SURAHS[surahNumber - 1];
          if (!surahMeta || !Number.isInteger(ayahNumber) || ayahNumber < 1 || ayahNumber > surahMeta.versesCount) {
            return { ...baseRecord, status: 'failed', summaryAr: 'إحداثيات الآية القرآنية غير صالحة.' };
          }
          const verses = await loadSurahVerses(surahMeta.number);
          const ayahObj = verses.find((v) => v.numberInSurah === ayahNumber);
          const canonicalText = ayahObj ? await getAyahDisplayText(ayahObj) : '';
          if (!canonicalText) {
            return { ...baseRecord, status: 'failed', summaryAr: 'تعذر تحميل نص الآية الموثق.' };
          }
          const target = Math.min(10_000, Math.max(1, Math.round(Number(proposal.args.defaultTarget) || 3)));
          addCustomTasbihPhrase({
            phrase: canonicalText,
            defaultTarget: target,
            sourceKind: 'quran',
            sourceLabel: `سورة ${surahMeta.name} — آية ${ayahNumber}`,
          });
          const summaryAr = `تمت إضافة الآية ${ayahNumber} من سورة ${surahMeta.name} إلى المسبحة الإلكترونية (هدف ${target}).`;
          bridge.showToast(summaryAr, 'success');
          return { ...baseRecord, status: 'executed', summaryAr, destinationTab: 'adhkar', destinationLabelAr: 'فتح المسبحة' };
        }

        if (op === 'set_tasbih_target') {
          const target = Math.min(10_000, Math.max(1, Math.round(Number(proposal.args.defaultTarget) || 33)));
          setFreeTasbihTarget(target);
          const summaryAr = `تم ضبط هدف المسبحة الإلكترونية على ${target}.`;
          bridge.showToast(summaryAr, 'success');
          return { ...baseRecord, status: 'executed', summaryAr, destinationTab: 'adhkar', destinationLabelAr: 'فتح المسبحة' };
        }

        if (op === 'reset_category') {
          const category = String(proposal.args.category || '') as AdhkarCategory;
          resetAdhkarCategoryCounts(category);
          const catNames: Record<string, string> = {
            morning: 'أذكار الصباح',
            evening: 'أذكار المساء',
            after_prayer: 'أذكار بعد الصلاة',
            sleeping: 'أذكار النوم',
          };
          const summaryAr = `تم تصفير عداد ${catNames[category] || category} لليوم.`;
          bridge.showToast(summaryAr, 'success');
          return { ...baseRecord, status: 'executed', summaryAr, destinationTab: 'adhkar', destinationLabelAr: 'فتح الأذكار' };
        }

        return { ...baseRecord, status: 'failed', summaryAr: 'عملية الأذكار والمسبحة غير مدعومة.' };
      }

      default:
        return { ...baseRecord, status: 'failed', summaryAr: 'الأداة المطلوبة غير معروفة.' };
    }
  } catch (err: any) {
    return {
      ...baseRecord,
      status: 'failed',
      summaryAr: err instanceof Error && err.message ? err.message : 'تعذر تنفيذ هذا الإجراء حالياً.',
    };
  }
}
