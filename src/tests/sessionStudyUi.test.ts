import fs from 'fs';
import path from 'path';
import {
  applyWeakVerseDraftPreset,
  buildInitialWeakVerseSelectionDraft,
  compareRecitedTranscriptToAyahs,
  normalizeArabicWordForRecitation,
  toggleWeakVerseDraftSelection,
  updateWeakVerseDraftNote,
} from '../services/recitationAnalysisService';
import {
  normalizeAudioMimeType,
  validateRecitationRequestBody,
} from '../../api/advisor';
import {
  MICROPHONE_POLICY_LOCAL_KEY,
  MICROPHONE_SESSION_GRANT_KEY,
  applyMicrophonePermissionChoice,
  classifyMicrophoneError,
  getMicrophonePolicyLabelAr,
  loadSavedMicrophonePolicy,
  revokeMicrophonePermissionPolicy,
  shouldShowMicrophonePermissionPrompt,
  type StorageLike,
} from '../services/microphonePermissionService';
function assert(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }
export function runSessionStudyUiTests(): { passed: number; failed: number } {
  let passed = 0; let failed = 0;
  const test = (name: string, callback: () => void) => { try { callback(); passed++; console.log(`  ✅ ${name}`); } catch (error) { failed++; console.error(`  ❌ ${name}:`, error); } };
  const read = (file: string) => fs.readFileSync(path.resolve(file), 'utf8');
  test('shared memorize and review session renders cancelable, accessible tafsir and paginated linked hadith', () => { const session = read('src/components/session/MemorizationSessionView.tsx'); const panel = read('src/components/session/SessionTafsirPanel.tsx'); const hadith = read('src/components/shared/RelatedHadithPanel.tsx'); assert(session.includes('<SessionTafsirPanel ayah={currentAyah} />'), 'shared session must show the panel'); assert(panel.includes('getTafsir(ayah.surahNumber, ayah.numberInSurah'), 'query must match current ayah'); assert(panel.includes('controller.abort()'), 'stale requests must cancel'); assert(panel.includes('aria-labelledby="session-tafsir-title"') && panel.includes('role="status"') && panel.includes('role="alert"'), 'panel must announce state accessibly'); assert(panel.includes('<RelatedHadithPanel ayah={ayah} />'), 'session must offer explicit verse-linked hadith'); assert(hadith.includes('تحميل مراجع إضافية') && hadith.includes('result.hasMore'), 'hadith results must support pagination'); });
  test('reading khatma stays separate, retains completed cycles, and marks pages only explicitly', () => { const library = read('src/components/library/QuranLibraryView.tsx'); const reader = read('src/components/library/QuranMushafReader.tsx'); const panel = read('src/components/library/ReadingKhatmaPanel.tsx'); const service = read('src/services/readingKhatmaService.ts'); assert(library.includes('<ReadingKhatmaPanel'), 'library must expose tracker'); assert(library.includes('markReadingPage(page)'), 'page reads must persist separately'); assert(reader.includes('onMarkPageRead?.(page)') && reader.includes('تسجيل الصفحة كمقروءة'), 'reader must expose explicit read control'); assert(panel.includes('aria-label="تقدم ختمة القراءة"') && panel.includes('بدء ختمة جديدة'), 'progress and new cycles must be accessible'); assert(service.includes('completedCycles'), 'new cycles must retain prior completed cycles'); });
  test('paper Mushaf supports touch and button navigation', () => { const reader = read('src/components/library/QuranMushafReader.tsx'); assert(reader.includes('onTouchStart') && reader.includes('onTouchEnd'), 'touch swipe must be available'); assert(reader.includes('الصفحة التالية') && reader.includes('الصفحة السابقة'), 'button navigation remains available'); });
  test('memorization session offers adjustable typography, compact spacing, and whole-session verse navigation', () => {
    const session = read('src/components/session/MemorizationSessionView.tsx');
    const preferences = read('src/services/memorizationDisplayPreferences.ts');
    assert(session.includes('aria-label="حجم خط الآيات"'), 'font size control must be accessible');
    assert(session.includes('aria-label="عرض مساحة صفحة الحفظ"') && session.includes('data-session-page-width={displayPreferences.pageWidth}'), 'session page width must be adjustable and exposed accessibly');
    assert(session.includes('activePageAyahRef.current?.scrollIntoView'), 'direct ayah jumps must keep the selected verse visible in the whole-session view');
    assert(session.includes('إعادة ضبط العرض'), 'display preferences must have a one-action reset');
    assert(preferences.includes('pageWidth: \'comfortable\'') && preferences.includes('MemorizationSessionPageWidth'), 'page width must be persisted as a validated device-local preference');
    assert(session.includes('aria-label="حجم واجهة جلسة الحفظ"') && session.includes('style={{ zoom: displayPreferences.uiScale / 100 }}'), 'overall session interface must be resizable without changing Quran text content');
    assert(session.includes('sticky bottom-2') && session.includes('aria-label="التنقل بين آيات جلسة الحفظ"'), 'previous/next navigation must remain reachable while scrolling');
    assert(session.includes('min-h-14'), 'navigation touch targets must remain at least 44px after the minimum 80% interface scale');
    assert(session.includes('aria-label="كثافة عرض العناصر"') && session.includes("density: 'compact'"), 'compact spacing control must be available');
    assert(session.includes('viewMode === \'page\'') && session.includes('كل آيات الجلسة'), 'whole-session verse view must be available');
    assert(session.includes('aria-pressed={index === currentAyahIndex}'), 'active verse must be announced to assistive technology');
    assert(session.includes('role="progressbar"') && session.includes('aria-valuetext={`الآية'), 'session progress must expose its current ayah and total');
    assert(session.includes('aria-pressed={!isMaskingDisabled && maskLevel === m.level}'), 'mask level selection must expose its selected state only when active');
    assert(session.includes('words.length === 0 ? <span role="status"'), 'session must announce local ayah text preparation');
    assert(session.includes('loadSimpleAyahRange(') && session.includes('{pageDisplayTexts[index]}'), 'whole-session view must use the same verified Tanzil Simple source as word masking');
    assert(session.includes('لم نعرض نصًا بديلًا'), 'Missing verified page text must fail closed instead of switching Quran text sources');
    assert(preferences.toLowerCase().includes('device-local') && preferences.includes('wird:memorization-display:v1'), 'presentation preferences must remain device-local and separate from cloud sync');
  });
  test('memorization session consolidates display/audio settings and supports connected/printed Mushaf without duplicating verses', () => {
    const session = read('src/components/session/MemorizationSessionView.tsx');
    const header = read('src/components/layout/Header.tsx');
    assert(session.includes('إعدادات العرض والصوت'), 'unified settings toggle must be present');
    assert(session.includes('aria-label="إعدادات عرض جلسة الحفظ"') && session.includes('aria-label="إعدادات الصوت والمقطع الصوتي"'), 'unified settings grid must group display and audio controls clearly');
    assert(session.includes('wird:memorization-display-panel-open:v1'), 'settings drawer open state must persist cleanly');
    assert(session.includes('<PrintedMushafSpread') && session.includes('mushaf-page-frame'), 'all-ayahs view must offer both shared printed spread and connected Mushaf frame');
    assert(header.includes("currentTab !== 'dashboard' && currentTab !== 'session'"), 'header must hide redundant session shortcut inside an active session');
  });
  test('whole-session verified text loader waits for loaded sessionAyahs and uses bounded session bounds', () => {
    const session = read('src/components/session/MemorizationSessionView.tsx');
    assert(
      session.includes('isLoadingAyahs ||') &&
      session.includes('sessionAyahs.length === 0 ||') &&
      session.includes('sessionAyahs[0].surahNumber !== surahNumber'),
      'whole-session Tanzil Simple loader must wait until surah verses finish loading before comparing lengths'
    );
    assert(
      session.includes('const rangeStart = sessionAyahs[0].numberInSurah;') &&
      session.includes('const rangeEnd = sessionAyahs[sessionAyahs.length - 1].numberInSurah;') &&
      session.includes('loadSimpleAyahRange(surahNumber, rangeStart, rangeEnd)'),
      'whole-session Tanzil Simple loader must query the exact loaded session ayah bounds'
    );
  });
  test('session supports inline word masking across connected & focused views (disabled only in printed spread) and verifies tokenized Quran text', () => {
    const session = read('src/components/session/MemorizationSessionView.tsx');
    const library = read('src/components/library/QuranLibraryView.tsx');
    const testsView = read('src/components/tests/MemorizationTestsView.tsx');

    assert(
      session.includes('تغيير النطاق') &&
      session.includes('applySessionRange(') &&
      !session.includes('initialEndAyah || 10'),
      'session must allow selecting any surah and ayah range beyond 10 verses'
    );
    assert(
      !library.includes('Math.min(10, surah.versesCount)') &&
      !library.includes('Math.min(10, selectedSurah.versesCount)') &&
      library.includes('sessionRangeStart') &&
      library.includes('sessionRangeEnd'),
      'library must remove the 10-ayah cap and offer custom/full range selection'
    );
    assert(
      session.includes("const isMaskingDisabled = displayPreferences.viewMode === 'page' && displayPreferences.mushafStyle === 'printed';") &&
      session.includes('disabled={isMaskingDisabled}') &&
      session.includes('العودة للعرض المتصل') &&
      session.includes('active-connected-ayah') &&
      session.includes('tokenized.join(\' \') !== normalizedInput') &&
      session.includes("'•'.repeat(dotCount)"),
      'word masking must support connected + single-ayah views, disable cleanly in printed SVG spread, and verify runtime tokenization'
    );
    assert(
      testsView.includes('const finalScore = score;') &&
      !testsView.includes('score + (selectedOption === currentQ.correctIndex ? 1 : 0)') &&
      testsView.includes('إنهاء الاختبار وعرض النتيجة') &&
      testsView.includes('handleSwitchTestType('),
      'memorization tests must not double-count the final question score or run duplicate generation on mode switch'
    );
  });
  test('Phase 1 stabilization: reactive spread stepping, inline khatma quick-start, scoped khatma presets, and decoupled session tafsir', () => {
    const reader = read('src/components/library/QuranMushafReader.tsx');
    const panel = read('src/components/library/ReadingKhatmaPanel.tsx');
    const session = read('src/components/session/MemorizationSessionView.tsx');
    const spread = read('src/components/library/PrintedMushafSpread.tsx');

    assert(reader.includes('printedSpreadContext.isTwoPage'), 'Mushaf reader must derive two-page stepping reactively from spread context');
    assert(reader.includes('onQuickStartReadingKhatma') && reader.includes('بدء ختمة قراءة الآن'), 'Mushaf reader must allow starting a khatma directly when none is active');
    assert(reader.includes('visibleSpreadPages.filter(p => !readingKhatma.completedPages.includes(p))'), 'Spread undo must only revert newly marked pages');
    assert(panel.includes("newScopeMode === 'juz'") && panel.includes("newScopeMode === 'surah'") && panel.includes('QURAN_PAGE_INDEX'), 'ReadingKhatmaPanel must support Juz and Surah scope presets grounded in generated indices');
    assert(!session.includes('if (nextAyah) handlePrintedSelectAyah(nextAyah);'), 'Browsing Tafsir in printed session must not mutate active memorization ayah');
    assert(session.includes('const confirmed = confirmFinalSegmentMastery(cumulativeProgress);') && session.includes('saveCumulativeSessionProgress(confirmed);'), 'Cumulative final confirmation must persist synchronously before session completion');
    assert(spread.includes('autoOpenTafsirOnSelect ? (activeTafsirAyah || selectedAyah) : (selectedAyah || activeTafsirAyah)'), 'PrintedMushafSpread must keep active memorization ayah highlighted when autoOpenTafsirOnSelect is false');
  });
  test('Memorization session Tafsir modes: portaled bottom-up sheet on ayah click, decoupled navigation, spacious opposite-page layout, and floating settings popover', () => {
    const spread = read('src/components/library/PrintedMushafSpread.tsx');
    const session = read('src/components/session/MemorizationSessionView.tsx');
    const pane = read('src/components/library/TafsirContentPane.tsx');
    const sheet = read('src/components/library/TafsirSheet.tsx');
    const css = read('src/wird-identity.css');

    assert(
      spread.includes("import { createPortal } from 'react-dom'") &&
        spread.includes('createPortal(bottomSheetNode, document.body)'),
      'Desktop bottom-up Tafsir sheet must portal to document.body so zoom/transform ancestors never push it off-screen'
    );
    assert(
      spread.includes("if (autoOpenTafsirOnSelect && surface !== 'session') {") &&
        spread.includes('onSelectAyah={handleTafsirPaneSelectAyah}') &&
        session.includes('autoOpenTafsirOnSelect={true}') &&
        session.includes('setPrintedTafsirAyah(ayah);'),
      'Clicking an ayah in session must open the bottom-up Tafsir sheet while stepping verses or Mutashabihat inside session Tafsir stays decoupled from active memorization ayah'
    );
    assert(
      session.includes('PRINTED_SESSION_PAGE_WIDTH_CLASSES') &&
        session.includes('handleToggleCurrentAyahTafsir') &&
        session.includes('<TafsirSheet'),
      'Memorization session must expand width for printed 2-page/opposite Tafsir and expose bottom-up Tafsir sheet across connected and focused modes'
    );
    assert(
      pane.includes('absolute inset-x-2 sm:inset-x-3 top-[calc(100%+4px)] z-30') &&
        pane.includes('setShowSettings(false)'),
      'Tafsir settings must render as a compact floating popover so it never crushes opposite-page or bottom-sheet reading height'
    );
    assert(
      sheet.includes('h-[74dvh]') && !css.includes('will-change: opacity, transform;'),
      'TafsirSheet must define explicit responsive dvh height and .wird-view-enter must not keep a permanent transform containing block'
    );
  });
  test('Memorization session upgrade: non-breaking ayah-number rosettes, verified cumulative studio text, mask reset on cumulative advance, and audio overlap prevention', () => {
    const session = read('src/components/session/MemorizationSessionView.tsx');
    const cumulative = read('src/components/session/CumulativeMemorizationStudio.tsx');
    const recorder = read('src/components/session/SelfRecitationRecorderCard.tsx');
    const rateControl = read('src/components/shared/AudioPlaybackRateControl.tsx');

    assert(
      session.includes('<span aria-hidden="true" className="whitespace-nowrap">') &&
        session.includes('<span>{trailingWord}</span>') &&
        cumulative.includes('splitTrailingWordForBadge(maskedText)') &&
        cumulative.includes('<span>{tail}</span>'),
      'Ayah-number rosettes must bind to the trailing word with a non-breaking space so badges never orphan onto a separate line'
    );
    assert(
      session.includes('verifiedAyahTexts={pageDisplayTexts}') &&
        cumulative.includes('verifiedAyahTexts?: string[]') &&
        cumulative.includes('const rawText = verifiedAyahTexts?.[absIdx] || ayah.text;'),
      'CumulativeMemorizationStudio must prefer verified Tanzil Simple text so Uthmani combining marks never collide'
    );
    assert(
      session.includes('if (currentAyahIndex < sessionAyahs.length - 1) {\n      handleStopAudio();\n      setMaskLevel(0);\n      setCurrentAyahIndex(prev => prev + 1);\n    }'),
      'Advancing to the next ayah in Cumulative Linking Studio must reset maskLevel to 0 so the new ayah starts visible at Step 1'
    );
    assert(
      session.includes('عرض آية واحدة') &&
        session.includes('عرض كل آيات الجلسة'),
      'Memorization stage header must expose 1-click toggles between whole-session and single-ayah focused views'
    );
    assert(
      session.includes('onStopExternalAudio={handleStopAudio}') &&
        recorder.includes('onStopExternalAudio?.()') &&
        recorder.includes('playbackElRef.current.pause()') &&
        recorder.includes('handleCompareWithQari'),
      'SelfRecitationRecorderCard must stop Qari audio before recording/playing and pause self-recording before playing reference Qari audio'
    );
    assert(
      rateControl.includes('stackedLabel?: boolean') &&
        session.includes('stackedLabel'),
      'AudioPlaybackRateControl must support stackedLabel alignment inside the session audio studio grid'
    );
  });
  test('Gemini recitation analysis: multi-ayah word alignment, error detection, server payload validation, and mandatory user-permission checklist before adding weak verses', () => {
    const session = read('src/components/session/MemorizationSessionView.tsx');
    const recorder = read('src/components/session/SelfRecitationRecorderCard.tsx');

    // 1. Arabic orthographic & diacritic normalization
    assert(
      normalizeArabicWordForRecitation('تَبَارَكَ') === 'تبارك' &&
        normalizeArabicWordForRecitation('ٱلْأَرْضِ') === 'الارض' &&
        normalizeArabicWordForRecitation('ٱلصَّلَوٰةَ') === 'الصلاه',
      'normalizeArabicWordForRecitation must strip tashkeel and normalize Alef/Uthmani variants'
    );

    // 2. Multi-ayah sequence alignment across Al-Mulk 1-3:
    //    - Ayah 1 recited perfectly (after spoken Basmala)
    //    - Ayah 2 recited with a substitution ("السميع" instead of "العزيز") and omission ("الغفور")
    //    - Ayah 3 omitted completely
    const targetAyahs = [
      {
        ayahNumber: 1,
        expectedText: 'تَبَارَكَ الَّذِي بِيَدِهِ الْمُلْكُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
      },
      {
        ayahNumber: 2,
        expectedText: 'الَّذِي خَلَقَ الْمَوْتَ وَالْحَيَاةَ لِيَبْلُوَكُمْ أَيُّكُمْ أَحْسَنُ عَمَلًا وَهُوَ الْعَزِيزُ الْغَفُورُ',
      },
      {
        ayahNumber: 3,
        expectedText: 'الَّذِي خَلَقَ سَبْعَ سَمَاوَاتٍ طِبَاقًا مَا تَرَى فِي خَلْقِ الرَّحْمَنِ مِنْ تَفَاوُتٍ فَارْجِعِ الْبَصَرَ هَلْ تَرَى مِنْ فُطُورٍ',
      },
    ];

    const report = compareRecitedTranscriptToAyahs({
      surahNumber: 67,
      surahName: 'الملك',
      recitedTranscript:
        'بسم الله الرحمن الرحيم تبارك الذي بيده الملك وهو على كل شيء قدير الذي خلق الموت والحياة ليبلوكم أيكم أحسن عملا وهو السميع',
      targetAyahs,
    });

    assert(
      report.ayahResults[0].status === 'mastered' &&
        !report.ayahResults[0].hasError &&
        report.ayahResults[0].accuracyPercent === 100,
      'Ayah 1 recited accurately after Basmala must be classified as mastered (100%)'
    );
    assert(
      report.ayahResults[1].hasError &&
        report.ayahResults[1].missingWordCount >= 1 &&
        report.ayahResults[1].substitutedWordCount >= 1,
      'Ayah 2 with a word substitution and trailing omission must be flagged with hasError=true'
    );
    assert(
      report.ayahResults[2].status === 'omitted' && report.ayahResults[2].hasError,
      'Unrecited Ayah 3 must be classified as omitted with hasError=true'
    );
    assert(
      report.masteredAyahNumbers.includes(1) &&
        report.flaggedAyahNumbers.includes(2) &&
        report.flaggedAyahNumbers.includes(3) &&
        report.requiresPermissionToAddWeakVerses === true,
      'Report must partition mastered vs flagged ayahs and require user permission before adding weak verses'
    );

    // 3. Editable user-permission checklist draft (user can toggle which ayahs get added and which do not)
    let draft = buildInitialWeakVerseSelectionDraft(report, new Set(['67:3']));
    assert(
      draft[0].selectedForWeakVerses === false &&
        draft[1].selectedForWeakVerses === true &&
        draft[2].selectedForWeakVerses === true &&
        draft[2].alreadyInWeakVerses === true,
      'Initial permission draft must pre-select only ayahs with detected errors and leave mastered ayahs unchecked'
    );

    // User unchecks Ayah 3 and checks Ayah 1 manually, and customizes Ayah 2 note
    draft = toggleWeakVerseDraftSelection(draft, 3);
    draft = toggleWeakVerseDraftSelection(draft, 1);
    draft = updateWeakVerseDraftNote(draft, 2, 'مراجعة خاتمة الآية الثانية');
    assert(
      draft[0].selectedForWeakVerses === true &&
        draft[1].selectedForWeakVerses === true &&
        draft[2].selectedForWeakVerses === false &&
        draft[1].customNoteAr === 'مراجعة خاتمة الآية الثانية',
      'User must be able to freely toggle any ayah selection on/off and edit custom notes before confirming'
    );

    draft = applyWeakVerseDraftPreset(draft, 'none');
    assert(
      draft.every(item => !item.selectedForWeakVerses),
      'applyWeakVerseDraftPreset("none") must deselect all ayahs'
    );
    draft = applyWeakVerseDraftPreset(draft, 'errors_only');
    assert(
      !draft[0].selectedForWeakVerses &&
        draft[1].selectedForWeakVerses &&
        draft[2].selectedForWeakVerses,
      'applyWeakVerseDraftPreset("errors_only") must restore selection to detected error ayahs only'
    );

    // 4. Server-side request validation
    assert(
      normalizeAudioMimeType('audio/webm;codecs=opus') === 'audio/webm' &&
        normalizeAudioMimeType('video/mp4') === '',
      'normalizeAudioMimeType must strip codec params and reject non-audio MIME types'
    );
    assert(
      validateRecitationRequestBody({ surahNumber: 0, targetAyahs }).ok === false &&
        validateRecitationRequestBody({ surahNumber: 67, targetAyahs: [] }).ok === false &&
        validateRecitationRequestBody({ surahNumber: 67, targetAyahs }).ok === false &&
        validateRecitationRequestBody({
          surahNumber: 67,
          surahName: 'الملك',
          targetAyahs,
          recitedTranscriptOverride: 'تبارك الذي بيده الملك',
        }).ok === true,
      'validateRecitationRequestBody must enforce bounds and require either valid audioBase64 or transcript'
    );

    // 5. UI & session wiring for permission modal and batch addition
    assert(
      recorder.includes('data-testid="recitation-weak-verse-permission-card"') &&
        recorder.includes('data-testid="confirm-add-analyzed-weak-verses"') &&
        recorder.includes('data-testid="decline-add-analyzed-weak-verses"') &&
        session.includes('handleBatchCaptureWeakVerses') &&
        session.includes('onBatchAddWeakVerses={onAddVerseToRevision ? handleBatchCaptureWeakVerses : undefined}'),
      'SelfRecitationRecorderCard and MemorizationSessionView must wire the every-time permission prompt and editable per-ayah checklist'
    );
  });
  test('Microphone permission flow: while-using, always, once, non-blocking re-prompt after deny, error recovery, and compact session layout', () => {
    const createMemoryStorage = (): StorageLike => {
      const store = new Map<string, string>();
      return {
        getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      };
    };

    const local = createMemoryStorage();
    const session = createMemoryStorage();
    const storages = { local, session };

    // 1. Default state prompts cleanly
    assert(
      loadSavedMicrophonePolicy(storages) === 'unset' &&
        shouldShowMicrophonePermissionPrompt('unset', 'prompt') === true,
      'Initial unset microphone policy must show the permission prompt'
    );

    // 2. Denying once clears persistent grants and MUST re-prompt next time the user tries to record
    const deniedPolicy = applyMicrophonePermissionChoice('deny', storages);
    assert(
      deniedPolicy === 'denied_once' &&
        shouldShowMicrophonePermissionPrompt(deniedPolicy, 'prompt') === true &&
        shouldShowMicrophonePermissionPrompt(deniedPolicy, 'granted') === true &&
        local.getItem(MICROPHONE_POLICY_LOCAL_KEY) === null &&
        session.getItem(MICROPHONE_SESSION_GRANT_KEY) === null,
      'Denying microphone permission must never permanently lock out and must re-prompt on the next attempt'
    );

    // 3. Granting "once" authorizes one recording without persisting, so next attempt prompts again
    const oncePolicy = applyMicrophonePermissionChoice('once', storages);
    assert(
      oncePolicy === 'once' &&
        shouldShowMicrophonePermissionPrompt(oncePolicy, 'granted') === true &&
        loadSavedMicrophonePolicy(storages) === 'unset',
      'Once-only grant must not persist and must re-prompt on subsequent recording attempts'
    );

    // 4. Granting "while_using" persists only in sessionStorage (clears when app session closes)
    const whileUsingPolicy = applyMicrophonePermissionChoice('while_using', storages);
    assert(
      whileUsingPolicy === 'while_using' &&
        loadSavedMicrophonePolicy(storages) === 'while_using' &&
        local.getItem(MICROPHONE_POLICY_LOCAL_KEY) === null &&
        session.getItem(MICROPHONE_SESSION_GRANT_KEY) === 'while_using' &&
        shouldShowMicrophonePermissionPrompt(whileUsingPolicy, 'granted') === false &&
        shouldShowMicrophonePermissionPrompt(whileUsingPolicy, 'prompt') === false &&
        shouldShowMicrophonePermissionPrompt(whileUsingPolicy, 'denied') === true,
      'While-using grant must live in sessionStorage, skip modal during active session unless browser denied, and clear on new session'
    );
    assert(
      loadSavedMicrophonePolicy({ local, session: createMemoryStorage() }) === 'unset',
      'Fresh browser session must reset while-using grant to unset'
    );

    // 5. Granting "always" persists in localStorage across sessions, and revoke clears it cleanly
    const alwaysPolicy = applyMicrophonePermissionChoice('always', storages);
    assert(
      alwaysPolicy === 'always' &&
        loadSavedMicrophonePolicy({ local, session: createMemoryStorage() }) === 'always' &&
        shouldShowMicrophonePermissionPrompt(alwaysPolicy, 'granted') === false &&
        shouldShowMicrophonePermissionPrompt(alwaysPolicy, 'denied') === true &&
        getMicrophonePolicyLabelAr('always', 'granted') === 'مسموح دائماً' &&
        getMicrophonePolicyLabelAr('always', 'denied') === 'محظور من المتصفح',
      'Always grant must persist in localStorage across sessions while still surfacing browser-denied recovery'
    );

    const revokedPolicy = revokeMicrophonePermissionPolicy(storages);
    assert(
      revokedPolicy === 'unset' &&
        loadSavedMicrophonePolicy(storages) === 'unset' &&
        shouldShowMicrophonePermissionPrompt(revokedPolicy, 'granted') === true,
      'Revoking microphone policy must reset to unset and prompt again'
    );

    // 6. Hardware/OS error classifier
    assert(
      classifyMicrophoneError({ name: 'NotAllowedError' }).kind === 'permission_denied' &&
        classifyMicrophoneError({ name: 'NotFoundError' }).kind === 'not_found' &&
        classifyMicrophoneError({ name: 'NotReadableError' }).kind === 'not_readable' &&
        classifyMicrophoneError({ name: 'SecurityError' }).kind === 'insecure_context',
      'classifyMicrophoneError must distinguish denied, missing mic, busy mic, and insecure context errors with Arabic recovery guidance'
    );

    // 7. Modal & compact session UI wiring
    const modalSrc = read('src/components/session/MicrophonePermissionModal.tsx');
    const recorderSrc = read('src/components/session/SelfRecitationRecorderCard.tsx');
    const sessionSrc = read('src/components/session/MemorizationSessionView.tsx');
    assert(
      modalSrc.includes('data-testid="microphone-permission-modal"') &&
        modalSrc.includes('data-testid="mic-perm-while-using"') &&
        modalSrc.includes('data-testid="mic-perm-always"') &&
        modalSrc.includes('data-testid="mic-perm-once"') &&
        modalSrc.includes('data-testid="mic-perm-deny"') &&
        modalSrc.includes('data-testid="mic-perm-retry"') &&
        modalSrc.includes('data-testid="mic-perm-fallback-text"'),
      'MicrophonePermissionModal must expose native-app grant scopes, deny button, retry, and text-recitation fallback'
    );
    assert(
      recorderSrc.includes('data-testid="start-voice-recitation-btn"') &&
        recorderSrc.includes('data-testid="toggle-recitation-options-btn"') &&
        recorderSrc.includes('data-testid="mic-permission-settings-btn"') &&
        recorderSrc.includes('data-testid="mic-permission-notice"') &&
        recorderSrc.includes('<MicrophonePermissionModal') &&
        !sessionSrc.includes('data-testid="surah-header-banner"'),
      'SelfRecitationRecorderCard must wire MicrophonePermissionModal + compact options toggle, and MemorizationSessionView must remove redundant surah banner clutter'
    );
  });
  return { passed, failed };
}
