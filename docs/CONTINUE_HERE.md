# WIRD — Continuation Entry Point

**Last reconciled:** 2026-12-07 (Site-Wide Live-Vercel-Audited Responsive Overhaul, Global Quick-Jump `Ctrl+K`, Tablet Floating Dock, Split Auth Showcase & 13-View UX Upgrade — `88` suites / `1067 PASSED`)  
**Repository:** `ifawz40-boop/WIRD-APP` · **Primary branch:** `main`  
**Production URL:** https://wird-app.vercel.app/ · **Firebase Project:** `wird-quran-app` (`(default)` Firestore — `firestore.rules` deployed & released 2026-11-27)

> This is the authoritative current snapshot. Older dated snapshots below are historical evidence only. Re-fetch live GitHub/Vercel/Firebase state before merging or deploying.

## Active Checkpoint — Site-Wide Live-Vercel-Audited Responsive Overhaul, Global Quick-Jump (`Ctrl+K`), Tablet Dock & 13-View UX Upgrade (2026-12-07)

1. **Global Quick-Jump Command Palette (`Ctrl+K` / `Cmd+K`), Floating Tablet Dock & RTL Scroll Edge Fades (`src/services/quickJumpService.ts`, `src/components/layout/QuickJumpModal.tsx`, `src/components/layout/Header.tsx`, `src/App.tsx`, `src/wird-identity.css`, `src/components/shared/HorizontalScrollRail.tsx`, `src/tests/quickJump.test.ts`, `src/tests/runAllTests.ts`):**
   - Built Arabic-normalized instant search (`quickJumpService.ts`, `normalizeArabicSearch`, diacritic/alef/Arabic-Indic digit normalization) covering all `13` WIRD views, all `114` Surahs, direct Mushaf pages `1–604` (preferring exact `pageStart` matches, e.g. `صفحة 293 -> سورة الكهف`), and all `30` Juzs.
   - Added `QuickJumpModal.tsx` (responsive mobile bottom sheet / desktop command palette with keyboard navigation, `Ctrl+K`/`Cmd+K` shortcut, and Header + Dashboard triggers) plus a centered floating Tablet Navigation Dock (`640px–1023px`, `min(560px)`) in `src/wird-identity.css` and RTL scroll edge fades in `HorizontalScrollRail.tsx`.
2. **Split-Canvas Desktop Auth Showcase & Zero-Clipping Dashboard (`src/components/auth/AuthScreen.tsx`, `src/components/dashboard/DashboardView.tsx`):**
   - Upgraded `AuthScreen.tsx` to an Andalusian Heritage split showcase canvas on Desktop (`lg:grid-cols-12`) with `min-h-11` action controls and clean mobile card presentation.
   - Replaced clipped mobile horizontal jump pills on `DashboardView.tsx` with a zero-clipping `3×2` / `6`-column responsive jump grid, added Hero `انتقال سريع` CTA, fixed mobile Surah/ayah wrapping, and bumped links to `min-h-11` while preserving all `e2e/dashboard-ux.spec.ts` selectors.
3. **Site-Wide Zero-Clipping & `44px` Touch-Target Upgrade Across All 13 Views (`QuranLibraryView.tsx`, `ReadingKhatmaPanel.tsx`, `InlineAudioOfflineBadgeButton.tsx`, `RevisionCenterView.tsx`, `MemorizationTestsView.tsx`, `PlanningEngineWizard.tsx`, `RuqyahView.tsx`, `RealSheikhAudioDeck.tsx`, `AdhkarView.tsx`, `SeerahBookLanding.tsx`, `VideoSeriesView.tsx`, `WirdPrimitives.tsx`, `MemorizationSessionView.tsx`, `SelfRecitationRecorderCard.tsx`):**
   - Collapsed `ReadingKhatmaPanel` creation form behind a compact 1-row quick-start banner (`بدء ختمة 30 يوماً` + `تخصيص ختمة`), made `QuranLibraryView`'s mobile toolbar 100% symmetrical (`3`-col tab rail + full-width filter + `2`-col Audio/Display row), and raised all `114` Surah cards and inline audio buttons to `min-h-11`.
   - Added `3` instant 1-tap Quick-Start Plan Templates (`خطة جزء عمّ`, `خطة سورة الملك`, `خطة سورة البقرة`) on `PlanningEngineWizard` empty state.
   - Replaced clipped horizontal tab/mode rails with responsive wrapping grids across `RevisionCenterView`, `MemorizationTestsView`, `RuqyahView`, and `WirdSegmentedTabs` (`WirdPrimitives.tsx` `sm` upgraded to `min-h-11`); combined `AdhkarView` Hub search + offline CTA onto a single `md:flex-row` row; balanced `SeerahBookLanding` desktop toolbar + `min-h-11` chapter buttons; balanced `RealSheikhAudioDeck` mobile button rows; and raised `MemorizationSessionView` & `SelfRecitationRecorderCard` controls to `min-h-11`.
4. **Verification (local AI Studio workspace):**
   - Registered `runQuickJumpTests` (`7` assertions) in `src/tests/runAllTests.ts`; `npm test`: **PASS** (`88` suites, **`1067 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS**; `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - 2-round live Chromium verification via `playwright-cli` across all `13` routes × `3` viewports (`1440×900`, `768×1024`, `390×844` = `39` cells): **PASS** (`ox=0` on `39/39`, `clip=0` on `39/39`, `0` console errors, Quick-Jump `293 -> سورة الكهف` & Plans templates verified live, visual screenshots inspected for Desktop Auth, Desktop Dashboard, Tablet Plans + Dock, Mobile Ruqyah, Mobile Library, and Mobile Session). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Vercel ESM `api/advisor.ts` Fix, OS-Style Microphone Permission Flow & Streamlined Memorization Session Workspace (2026-12-07 — Historical)

1. **Fixed Vercel Serverless `500 FUNCTION_INVOCATION_FAILED`, Per-Model `429` Quota Fallback & Transient `503 UNAVAILABLE` Retry Resilience (`api/advisor.ts`, `vercel.json`, `scripts/smoke-api-imports.mjs`, `src/services/advisorService.ts`):**
   - Root cause #1 verified live on `https://wird-app.vercel.app/api/advisor/status` (`HTTP 500 FUNCTION_INVOCATION_FAILED`) and fixed: explicit `.ts` import (`../src/services/recitationAnalysisService.ts`), `type FunctionDeclaration`, trimmed `process.env.GEMINI_API_KEY`, safe string `req.body` JSON parsing, `vercel.json` rewrite `"/api/advisor/(.*)" -> "/api/advisor?route=$1"`, and `api/advisor.ts` coverage in native Node `scripts/smoke-api-imports.mjs` (confirmed live Vercel now returns `CONFIGURED_OPERATIONAL`).
   - Root cause #2 fixed: `gemini-4-hydrogen` Free Tier daily quota (`20 req/day`, `429 RESOURCE_EXHAUSTED`) previously aborted requests before reaching `gemini-3.1-flash-lite`'s separate per-model quota bucket. Split `isFatalAuthError` (`403`/`API_KEY_INVALID`) from `isQuotaExhaustedError` (`429`/`RESOURCE_EXHAUSTED`), added automatic primary cooldown (`primaryModelQuotaCooldownUntil`, `15m` for `PerDay` / `60s` for burst), and enabled seamless fallback to `gemini-3.1-flash-lite` across chat, streaming, and recitation transcription.
   - Root cause #3 handled: Added automatic exponential backoff retry (`withTransientRetry`, `[900ms, 2000ms]`) for temporary Google `503 UNAVAILABLE` high-demand spikes plus clear Arabic `SERVICE_OVERLOADED` error classification (`خوادم Gemini تشهد ضغطاً مرتفعاً مؤقتاً الآن`).
2. **Professional OS-Style Microphone Permission Flow (`src/services/microphonePermissionService.ts`, `src/components/session/MicrophonePermissionModal.tsx`, `src/components/session/SelfRecitationRecorderCard.tsx`):**
   - Built `microphonePermissionService.ts` managing real native-app permission policies (`'always'` persisted in `localStorage`, `'while_using'` scoped to active browser session via `sessionStorage`, `'once'` one-shot grant that re-prompts next time, and `'denied_once'` which clears persistent grants and **always re-prompts cleanly** on the next recording attempt).
   - Built `MicrophonePermissionModal.tsx` (portaled to `document.body`, `z-[98]`, `role="dialog"`, `aria-modal="true"`) with all 4 stacked OS-style actions (`السماح أثناء استخدام التطبيق فقط`, `السماح دائماً على هذا الجهاز`, `السماح هذه المرة فقط`, `عدم السماح`) plus live browser `navigator.permissions.query('microphone')` state observation and synchronous `getUserMedia({ audio: true })` invocation inside user click gestures.
   - Added actionable Arabic hardware/browser-blocked recovery guidance (`classifyMicrophoneError` for `NotAllowedError`, `NotFoundError`, `NotReadableError`, `SecurityError`, `unsupported`) with `إعادة طلب إذن الميكروفون الآن` retry and 1-click `التسميع بالكتابة بدلاً من الميكروفون` fallback, plus a compact non-blocking notice (`mic-permission-notice`) on denial and a permission management button (`mic-permission-settings-btn`) inside the recitation options panel.
3. **Streamlined, Decluttered & Responsive Memorization Session Page (`src/components/session/MemorizationSessionView.tsx`, `src/components/session/SelfRecitationRecorderCard.tsx`, `src/components/shared/AudioPlaybackRateControl.tsx`):**
   - Compacted `SelfRecitationRecorderCard` idle state from ~180px to a single crisp ~58px row (`التسميع الصوتي بـ Gemini`, inline scope switch `الآية (X)` / `كل الجلسة`, primary CTA `سجّل تسميعك غيباً`, `تسميع نصي`, and collapsible `خيارات` panel) while preserving full recording, Gemini analysis, and mandatory Weak-Verse Permission Checklist workflows.
   - Slimmed the session header (`px-3 py-2` + integrated progress bar `1/10 · ج29 · ص562 · 10%`), removed the redundant dark-green `surah-header-banner` inside Connected Mushaf view, compacted the Practice Dock (preserving `min-h-11` masking touch targets and inline `عدّاد التكرار والتثبيت`), and tightened the Audio Bar with pixel-aligned `القارئ` / `تكرار الآية` / `سرعة الصوت` dropdowns (`2`-column mobile layout for Repeat + Speed) and a compact single-row Segment Loop strip keeping all Playwright E2E selectors visible.
4. **Verification (local AI Studio workspace):**
   - Added unit & wiring tests in `src/tests/sessionStudyUi.test.ts` and native Node advisor checks in `scripts/smoke-api-imports.mjs`; `npm test`: **PASS** (`87` suites, **`1060 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS** (native Node import of `api/advisor.ts` verified); `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - 2-round live Chromium verification via `playwright-cli` on Desktop (`1440×900`) and Mobile (`390×844`): **PASS** (`0` horizontal overflow, `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio (owner needs to push/deploy to Vercel and ensure `GEMINI_API_KEY` + Fluid Compute are enabled).

---

## Prior Checkpoint — Real Human Sheikh Multi-Voice Audio for Adhkar & Ruqyah, Official Alafasy YouTube Recordings & Complete AI TTS Removal (2026-12-07 — Historical)

1. **Complete Removal of AI Voice from Adhkar & Ruqyah (`public/audio/adhkar/`, `scripts/generate-adhkar-ruqyah-audio.ts`, `src/services/adhkarRuqyahAudioKeys.ts`, `api/seerah-tts.ts`, `vite.config.ts`, `public/sw.js`):**
   - Deleted all AI-generated Adhkar/Ruqyah MP3 files (`public/audio/adhkar/`), the AI batch generator (`scripts/generate-adhkar-ruqyah-audio.ts`), `src/services/adhkarRuqyahAudioKeys.ts`, and the unused `adhkar_ruqyah` preset from `api/seerah-tts.ts` (leaving Seerah book TTS untouched).
   - Removed the deleted `public/audio/adhkar` walk from `vite.config.ts` and updated `public/sw.js` to cache verified real human Sheikh MP3 hosts (`www.hisnmuslim.com/audio/ar/*.mp3` and approved `archive.org/download/*` paths) cache-first in `wird-app-adhkar-ruqyah-audio-v1`.
2. **Verified Multi-Sheikh Real Human Catalog & Official Alafasy YouTube Recordings (`src/data/adhkarRuqyahSheikhAudio.ts`, `src/services/adhkarRuqyahAudioService.ts`):**
   - Built `src/data/adhkarRuqyahSheikhAudio.ts` with **8 real human Sheikhs for Adhkar** (Sheikh Mishary Rashid Alafasy default, Faris Abbad, Maher Al-Muaiqly, Idris Abkar, Nasser Al-Qatami, Muhammad Jibril, Salman Al-Otaibi, Hamad Al-Durayhim) and **8 real human Sheikhs for Ruqyah** (Mishary Alafasy default, Maher Al-Muaiqly, Saad Al-Ghamdi, Idris Abkar, Faris Abbad, Nasser Al-Qatami, Ahmed Al-Ajamy, Muhammad Siddiq Al-Minshawi), all verified live `HTTP 200` + `audio/mpeg` + CORS `*`.
   - Integrated all 3 user-requested official Sheikh Mishary Rashid Alafasy YouTube recordings (`waxbAKa-9Fc` for Ruqyah, `OIWahnI8rSI` for Morning Adhkar, `TGtdZmxsM5Q` for Evening Adhkar) via privacy-enhanced `youtube-nocookie.com/embed/` alongside direct offline-cacheable MP3s.
   - Mapped and audited **126 individual Prophetic Adhkar & Ruqyah Duas** to verified real human Sheikh MP3s by Sheikh Hamad Al-Durayhim (`https://www.hisnmuslim.com/audio/ar/<id>.mp3`), while keeping 100% of Quranic items strictly on authentic human Qari recitations.
   - Rewrote `src/services/adhkarRuqyahAudioService.ts` with persisted Sheikh preferences (`getSavedAdhkarSheikhId`/`saveAdhkarSheikhId`, `getSavedRuqyahSheikhId`/`saveRuqyahSheikhId`), Cache Storage offline download helpers, and `AdhkarAudioPlaylistController.playSheikhFullRecording`.
3. **Multi-Sheikh Selector, YouTube & Offline UI Across Adhkar, Ruqyah & Settings (`src/components/shared/RealSheikhAudioDeck.tsx`, `src/components/adhkar/AdhkarCard.tsx`, `src/components/adhkar/AdhkarView.tsx`, `src/components/ruqyah/RuqyahView.tsx`, `src/components/settings/SettingsView.tsx`):**
   - Built `RealSheikhAudioDeck` with Sheikh voice selector (`w-full sm:w-auto`, `min-h-11`), Play/Pause/Stop controls routed through each view's managed audio engine, 1-click Cache Storage offline save (`حفظ دون نت`), and a cleanly bounded `max-w-xl mx-auto aspect-video` official YouTube player (`التسجيل الرسمي (يوتيوب)`).
   - Wired `RealSheikhAudioDeck` into `AdhkarView` (Hub + Focused Category Reader) and `RuqyahView` (Interactive Reader + Audio Studio, routed through Ruqyah's single managed `<audio>` element), hid dead audio buttons on unmapped generic duas via `AdhkarCard.hasAudio`, and added Adhkar & Ruqyah Sheikh voice preference selectors inside Settings -> `العمل دون إنترنت` (`settings-adhkar-ruqyah-offline-card`).
4. **Verification (local AI Studio workspace):**
   - Updated `src/tests/adhkarRuqyahAudioOffline.test.ts` (`17` assertions enforcing zero AI TTS, all 3 Alafasy YouTube IDs, multi-Sheikh catalogs, 126 audited Hisn al-Muslim mappings, and SW/UI parity) and `src/tests/ruqyahViewAudioLock.test.ts`; `npm test`: **PASS** (`87` suites, **`1059 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS**; `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live Chromium verification via `playwright-cli` on Desktop (`1440×900`) and Mobile (`390×844`): **PASS** (verified Alafasy default + 8 Sheikh options across `#/adhkar` and `#/ruqyah`, exact `OIWahnI8rSI` / `TGtdZmxsM5Q` / `waxbAKa-9Fc` `youtube-nocookie.com` embeds, live real Archive.org MP3 request `afasy.mp3`, Settings -> `العمل دون إنترنت` dual Sheikh selectors, zero `/api/seerah-tts` or `/audio/adhkar/` requests, `0` mobile overflow, and `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Gemini Audio Recitation Error Detection, Multi-Ayah Word Alignment & Every-Time Permission Checklist for Weak Verses (2026-12-06 — Historical)

1. **Server-Side Gemini Audio Recitation Transcription & Verified-Corpus Alignment (`api/advisor.ts`, `server.ts`, `src/services/recitationAnalysisService.ts`):**
   - Added `POST /api/advisor/recitation` (`TRANSCRIBE_RECITATION_MODEL = 'gemini-3.5-transcribe'`, falling back to `gemini-4-hydrogen` / `gemini-3.1-flash-lite`) with strict server-side payload validation (`validateRecitationRequestBody`, `normalizeAudioMimeType`, bounded `<= 30` ayahs and `<= 3.6M` base64 chars, `express.json({ limit: '4mb' })`).
   - Built `src/services/recitationAnalysisService.ts` (`compareRecitedTranscriptToAyahs`, `normalizeArabicWordForRecitation`, `stripSpokenIstiadhaAndBasmala`) aligning the Gemini transcript against the **verified local Quran corpus** (`pageDisplayTexts` / `sessionAyahs`) with dynamic-programming sequence alignment and positional continuity tie-breaking so substituted/missed words stay anchored to their exact spoken ayah and word position without ever authoring Quranic text via AI.
2. **Every-Time Permission Modal & Editable Per-Ayah Checklist (`src/components/session/SelfRecitationRecorderCard.tsx`, `src/components/session/MemorizationSessionView.tsx`):**
   - Upgraded `SelfRecitationRecorderCard` with a recitation scope selector (`الآية الحالية` vs `كل آيات الجلسة`), automatic post-recording Gemini analysis toggle (`تحليل التسميع بـ Gemini فور إنهاء التسجيل`), and a collapsible transcript editor (`toggle-manual-transcript-review`).
   - Enforced a mandatory permission dialog (`data-testid="recitation-weak-verse-permission-card"`) every time Gemini finishes analyzing a recitation: ayahs with detected errors (`hasError === true`) are pre-checked (`selectedForWeakVerses: true`) while mastered ayahs are unchecked, and the learner can freely check/uncheck any ayah (`recitation-ayah-checkbox-${ayahNumber}`), use batch presets (`تحديد المتعثرة فقط` / `تحديد الكل` / `إلغاء تحديد الكل`), edit per-ayah notes, and either approve (`موافقة وإضافة الآيات المحددة (N)`) or decline automatic addition (`رفض الإضافة التلقائية (اكتفِ بالتقرير)`).
   - Wired `handleBatchCaptureWeakVerses` in `MemorizationSessionView.tsx` to persist only the learner-approved ayahs to `weakVerses` using verified local `targetAyah.text` via journaled `onAddVerseToRevision`.
3. **Verification (local AI Studio workspace):**
   - Expanded `src/tests/sessionStudyUi.test.ts`; `npm test`: **PASS** (`87` suites, **`1056 PASSED | 0 FAILED`**); `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live Chromium verification via `playwright-cli` on Desktop (`1440×900`) and Mobile (`390×844`): **PASS** (verified multi-ayah Al-Mulk 1–5 analysis, word-level substitution & omission badges, unchecking Ayahs 4–5 before approving Ayahs 2–3, post-decision summary bar, and `0` console errors).

---

## Prior Checkpoint — Memorization Session Full UI/UX Reorganization, Non-Breaking Ayah Rosettes, Verified Cumulative Studio & Audio Overlap Fixes (2026-12-06 — Historical)

1. **Balanced Single-Row Session Header, Unclipped 5-Ayah Connected View & Non-Breaking Ayah-Number Rosettes (`src/components/session/MemorizationSessionView.tsx`, `src/components/session/CumulativeMemorizationStudio.tsx`):**
   - Widened `SESSION_PAGE_WIDTH_CLASSES.comfortable` from `max-w-4xl` to `max-w-5xl` and reorganized the top session header into a balanced single-row desktop bar (`flex-col md:flex-row md:items-center md:justify-between`) and clean 2-row mobile header with an integrated progress strip (`تقدم الورد: الآية X من Y · الجزء J · ص P · %`).
   - Bound every ayah's trailing word to its `.ayah-number` rosette with a non-breaking space inside `<span className="whitespace-nowrap">` across Connected Mushaf view and `CumulativeMemorizationStudio` (while preserving `<span className="sr-only">{pageDisplayTexts[index]}</span>`) so verse-number badges never orphan onto a new line by themselves.
   - Removed the premature `max-h-[62vh]` scroll clip on standard 1–10 ayah sessions (`sessionAyahs.length > 10 ? 'max-h-[75vh] overflow-y-auto' : ''`) so all 5 ayahs of standard sessions (e.g. `Al-Mulk 1–5`) appear completely unclipped above the fold.
2. **Cumulative Linking Studio Verified Text & Step-1 Progression Fixes (`src/components/session/MemorizationSessionView.tsx`, `src/components/session/CumulativeMemorizationStudio.tsx`):**
   - Loaded `pageDisplayTexts` (`loadSimpleAyahRange`) across both `page` and `focused` view modes and passed `verifiedAyahTexts={pageDisplayTexts}` to `CumulativeMemorizationStudio` so its embedded passage box renders verified collision-free Tanzil Simple text instead of raw Uthmani `ayah.text` combining marks.
   - Fixed the progressive auto-masking `useEffect` in `MemorizationSessionView.tsx` so it never prematurely triggers `maskLevel = 1` (`إخفاء 30%`) at `repeatCount = 2` during Step 1 (`١. كرّر الآية بالنظر`, `0/3 -> 1/3 -> 2/3 -> 3/3`), and reset `setMaskLevel(0)` in `handleConfirmCurrentAyahMastery` when advancing to the next ayah so the new ayah always starts visible at Step 1.
3. **Unified Practice Workstation, 1-Click View Switcher, Self-Recitation Audio Coordination & Baseline Alignment (`src/components/session/MemorizationSessionView.tsx`, `src/components/session/SelfRecitationRecorderCard.tsx`, `src/components/shared/AudioPlaybackRateControl.tsx`):**
   - Consolidated Word Masking (`الإخفاء`), Repetition Counter (`عدّاد التكرار والتثبيت` with mini progress bar), Study Method (`حفظ حر` / `الربط التراكمي والمنهجي`), and Weak-Verse Capture (`توثيق تعثر في هذه الآية`) into one cohesive Practice Workstation card, and added 1-click view switcher buttons (`عرض آية واحدة` / `عرض كل آيات الجلسة`) in the stage header while preserving `<select aria-label="تبديل نمط عرض صفحة المصحف">`.
   - Wired `onStopExternalAudio={handleStopAudio}` into `SelfRecitationRecorderCard` and `handleCompareWithQari` so starting a recording or playing self-recitation stops Qari audio, and clicking `قارن بتلاوة الشيخ` pauses self-recitation playback first.
   - Added `stackedLabel` support to `AudioPlaybackRateControl.tsx` so `القارئ`, `تكرار كل آية`, and `سرعة الصوت` align on an even horizontal baseline while preserving the `EveryAyah.com` link.
4. **Verification (local AI Studio workspace):**
   - Expanded `src/tests/sessionStudyUi.test.ts`; `npm test`: **PASS** (`87` suites, **`1055 PASSED | 0 FAILED`**); `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live Chromium verification via `playwright-cli` on Desktop (`1440×900`) and Mobile (`390×844`): **PASS** (single-row desktop header, unclipped 5-ayah Connected Mushaf, zero orphaned ayah-number rosettes, end-to-end Cumulative Studio `0/3 -> 3/3 -> إخفاء الآية للتسميع -> أتممت التسميع غيباً -> تثبيت الإتقان والانتقال للتالية` advancing cleanly to Ayah 2 with `إظهار كامل` active at Step 1, and `0` console errors).

---

## Prior Checkpoint — Balanced Multi-Screen Mushaf Sizing & Instant Ayah-Click Bottom-Up Tafsir Sheet in Memorization Sessions (2026-12-06 — Historical)

1. **Instant Ayah-Click Bottom-Up Tafsir Sheet Across All Memorization Session Modes (`src/components/library/PrintedMushafSpread.tsx`, `src/components/session/MemorizationSessionView.tsx`, `src/components/session/CumulativeMemorizationStudio.tsx`, `src/tests/sessionStudyUi.test.ts`, `e2e/ux-restructuring.spec.ts`):**
   - Root cause fixed: Clicking an ayah in `#/session` previously did not open the bottom-up Tafsir sheet (`نافذة التفسير السفلية` / `TafsirSheet`) because (a) `MemorizationSessionView` passed `autoOpenTafsirOnSelect={false}` to `<PrintedMushafSpread>`, (b) Connected Mushaf Page mode (`صفحة متصلة`) returned early when clicking the active ayah (`index === currentAyahIndex`) and only changed `currentAyahIndex` without calling `setPrintedTafsirAyah(ayah)`, and (c) closing Opposite-Page Tafsir (`عرض التفسير مكان المقابلة`) left `'replace_opposite'` sticky in `localStorage`.
   - Enabled `autoOpenTafsirOnSelect={true}` on `<PrintedMushafSpread>` in `MemorizationSessionView` while keeping `handleTafsirPaneSelectAyah` decoupled (`surface !== 'session'`) so clicking any SVG ayah polygon opens the bottom-up Tafsir sheet immediately without Tafsir internal Next/Prev/Mutashabihat jumps mutating `currentAyahIndex`.
   - Wired clicking any ayah in Connected Mushaf Page (`صفحة متصلة`, including the already-active ayah when `maskLevel === 0`), clicking the ayah text or verse-number badge in Single Focused Ayah mode (`آية واحدة`), and clicking any passage ayah in Cumulative Memorization Studio (`الربط التراكمي والمنهجي`) to immediately open the bottom-up Tafsir sheet (`setPrintedTafsirAyah(ayah)`), and reset `desktopTafsirLayout` back to `'panel'` when closing Opposite-Page Tafsir.
2. **Surface-Aware & Viewport-Adaptive Mushaf Geometry (`src/services/mushafLayoutGeometry.ts`, `src/components/library/PrintedMushafSpread.tsx`, `src/components/library/MushafPaperFlipStage.tsx`, `src/components/library/QuranMushafFacsimilePage.tsx`):**
   - Refactored `computeMushafSpreadMaxWidthCss` and `estimateMushafSpreadDimensions` with mode-specific & surface-aware (`library` vs `session`) vertical reservations and height clamps (`resolveModeSizingMetrics`) so every screen class gets readable, well-proportioned Mushaf sizing while preserving the exact canonical `345:550` aspect ratio, `Δw=0/Δh=0` zero-jump paging across all 604 pages, and real zoom scaling (`75%–150%`).
   - Eliminated phone shrinking on small screens (`375×667` leaf widened `249px -> 329px`, SVG `231px -> 319px` / `93%` width; `390×844` `96%` width), scaled 1080p desktop spreads gracefully (`855px -> 972px`, `leaf 472×783px`, `fold=true`), widened `PrintedMushafSpread` default `maxWidthClass` from `max-w-5xl` to `max-w-7xl`, tightened mobile/tablet leaf & fore-edge stack padding with strictly invariant `rightStackPx + leftStackPx` sums across pages `1..604`, and matched session vertical chrome so both facing pages fit cleanly on `1440×900` (`728×606px`) and `1920×1080` (`897×741px`).
3. **Single-Row Desktop Toolbar, Zero Mobile Overlap & Above-the-Fold Chrome Reclaim (`src/components/library/QuranMushafReader.tsx`, `src/components/shared/SurahPickerControl.tsx`, `src/components/session/MemorizationSessionView.tsx`, `src/App.tsx`):**
   - Fixed `SurahPickerControl` `compact` mode (`min-w-0 w-full`, hiding verse-count parenthetical) so it no longer overflows into adjacent controls on `375px` phones or truncates Surah names on `1366px` laptops.
   - Kept `QuranMushafReader`'s top toolbar on a single crisp row on `1366×768` and `1440×900` laptops (concise `مطبوع`/`مرن` labels below `2xl` while preserving exact `aria-label="الصفحة المطبوعة"` / `"النص المرن"` / `"عرض المصحف فقط"` selectors), moved the optional `"لم تبدأ ختمة قراءة نشطة بعد · بدء ختمة قراءة الآن"` banner below the Mushaf nav, tightened `<main>` outer padding for `library`/`session` views and Flow-mode mobile padding, and widened `PRINTED_SESSION_PAGE_WIDTH_CLASSES.comfortable` to `max-w-7xl`.
4. **Verification (local AI Studio workspace):**
   - Updated `src/tests/sessionStudyUi.test.ts`, `e2e/ux-restructuring.spec.ts`, and `src/tests/mushafStabilityAndSettingsTabs.test.ts`.
   - `npm test`: **PASS** (`87` suites, **`1054 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS**; `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live multi-viewport Chromium verification via `playwright-cli` across Desktop (`1440×900`) and Mobile (`390×844`) for `#/session` ayah-click bottom-up Tafsir sheet in Connected (`صفحة متصلة`), Printed (`مصحف مطبوع` + Opposite-Page close reset), Focused (`آية واحدة`), and Mobile Printed modes, plus `375×667`..`1920×1080` Mushaf geometry checks: **PASS** (`0` console errors, all bottom-up sheet bounds verified inside viewport). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Memorization Session Tafsir Display Fixes Across All Modes & Viewports (2026-12-06 — Historical)

1. **Bottom-Up Half-Page Tafsir Sheet Portal & Containing-Block Fix (`src/components/library/PrintedMushafSpread.tsx`, `src/wird-identity.css`, `src/components/library/TafsirSheet.tsx`, `src/components/session/MemorizationSessionView.tsx`):**
   - Root cause fixed: On Desktop (`>= 768px`) inside Memorization Sessions, `.wird-view-enter` (`will-change: opacity, transform` + `animation ... both` ending at `transform: translateY(0)`) and `<div style={{ zoom: displayPreferences.uiScale / 100 }}>` created a `position: fixed` containing block, pinning the non-portaled bottom-up Tafsir sheet (`نافذة التفسير السفلية`) off-screen at `y = 1217px` below the fold (`visibleInViewport: false`).
   - Portaled the Desktop bottom-up half-page sheet in `PrintedMushafSpread.tsx` (and the cumulative confirmation modal in `MemorizationSessionView.tsx`) via `createPortal(..., document.body)` with `z-[94]`/`z-[95]` and explicit `h-[min(56dvh,540px)]`, removed the permanent transform/will-change containing block from `.wird-view-enter`, and gave `TafsirSheet.tsx` explicit `h-[74dvh]` / `sm:h-[min(56dvh,540px)]` scrolling bounds.
2. **Opposite-Page Layout, Floating Settings Popover & Session Ayah Decoupling (`src/components/session/MemorizationSessionView.tsx`, `src/components/library/PrintedMushafSpread.tsx`, `src/components/library/TafsirContentPane.tsx`, `src/components/session/SessionTafsirPanel.tsx`):**
   - Expanded Printed Mushaf session width (`PRINTED_SESSION_PAGE_WIDTH_CLASSES`: `comfortable: max-w-6xl`, `wide: max-w-7xl`) and moved flanking Mushaf arrows to `xl:flex` (`>= 1280px`), widening Opposite-Page Tafsir from `358px -> 449px` on `1440×900` Desktop and `270px -> 335px` on `1024×768` Tablets.
   - Converted `TafsirContentPane` settings (`tafsir-settings-panel`) into a floating popover anchored below the slim header (with click-outside + `Escape` dismiss and auto-close on layout toggle) so opening settings never crushes Opposite-Page or Bottom-Sheet reading height, and freed narrow header space so `"التفسير الميسر"` and `"سورة ... · آية ... · ص ..."` never truncate on `390px`/`768px`/`1024px`/`1440px`.
   - Decoupled `PrintedMushafSpread`'s `handleTafsirPaneSelectAyah` when `autoOpenTafsirOnSelect === false` so stepping verses or clicking Mutashabihat inside Memorization Session Tafsir never mutates `currentAyahIndex`, stops audio, or triggers out-of-range notices; added accurate `activeTafsirAyah.page` fallback, automatic Tafsir follow when advancing the session's active ayah, `"تفسير الآية الحالية"` bottom-up sheet toggle across Printed, Connected, and Focused session modes, and clean paragraph/quote rendering in `SessionTafsirPanel.tsx`.
3. **Verification (local AI Studio workspace):**
   - Added regression test in `src/tests/sessionStudyUi.test.ts`; `npm test`: **PASS** (`87` suites, **`1053 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS**; `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live multi-viewport Chromium verification via `playwright-cli` on `1440×900`, `1024×768`, `768×1024`, and `390×844` (plus `#/library` smoke): **PASS** (`bottom1440` `visibleInViewport: true` at `100%` & `125%` zoom, `opposite1440` `449×717px`, `decoupledOk: true`, `sessionNextFollowsTafsir: true`, `mobile390` `h2Truncated: false` & `subTruncated: false`, `0` overflow, `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Adhkar & Ruqyah Instant Classical Arabic Audio & Full Offline Preparation (2026-12-06 — Historical)

1. **Devotional Audio Pipeline & Pre-Bundled Static Assets (`api/seerah-tts.ts`, `src/services/adhkarRuqyahAudioKeys.ts`, `scripts/generate-adhkar-ruqyah-audio.ts`, `public/audio/adhkar/*.mp3`, `public/audio/adhkar/manifest.json`):**
   - Added `stylePreset: 'adhkar_ruqyah'` to `/api/seerah-tts` (`gemini-3.8-flash-lite-tts` primary + `gemini-3.8-flash-tts` fallback) tailored for serene classical Arabic dhikr & prophetic supplication pronunciation with exact tashkeel.
   - Built deterministic content-addressed key & text helpers (`adhkarRuqyahAudioKeys.ts`, deduplicating all `140` unique non-Quranic texts across `130` Adhkar + `16` Ruqyah Duas) and an idempotent, resumable MP3 pre-generator (`scripts/generate-adhkar-ruqyah-audio.ts`, `24 kHz` mono `32 kbps` CBR MP3 via `ffmpeg` + `ffprobe` validation).
   - Pre-generated and verified `16` instant static MP3 files (`1.3 MB` total, covering Morning Adhkar items) in `public/audio/adhkar/` + `manifest.json`; upstream Gemini TTS rate-limit (`HTTP 429`) halted batch pre-generation of the remaining `124` static files in the sandbox, which seamlessly resolve & auto-cache offline at runtime via `/api/seerah-tts` (`wird-app-adhkar-ruqyah-audio-v1`) and can be pre-bundled anytime via `npx tsx scripts/generate-adhkar-ruqyah-audio.ts`.
   - Strict religious-content boundary preserved: Quranic items (`kind === 'quran'` / `type === 'quran'`) ALWAYS play authentic human Qari recitations via `offlineQuranAudioLibrary` / approved Quran CDN — never AI TTS.
2. **Unified Playback & 100% Offline Preparation Across Adhkar, Ruqyah, PWA & Settings (`src/services/adhkarRuqyahAudioService.ts`, `src/components/adhkar/AdhkarCard.tsx`, `src/components/adhkar/AdhkarView.tsx`, `src/components/ruqyah/RuqyahView.tsx`, `src/components/settings/SettingsView.tsx`, `vite.config.ts`, `public/sw.js`):**
   - Built `adhkarRuqyahAudioService.ts` with `AdhkarAudioPlaylistController` (single `HTMLAudioElement`, Prev/Next, `0.85×/1×/1.25×` speed, `MediaSession`, `globalAudioCoordinator`), dual-cache offline resolution (`wird-app-content-v1` for static `/audio/adhkar/*.mp3` + `wird-app-adhkar-ruqyah-audio-v1` for dynamic `/api/seerah-tts` clips), auto-caching on first play, and `prepareAdhkarRuqyahScopeOffline` combining Prophetic audio + Quranic Qari ayah downloads.
   - Updated `AdhkarCard` & `AdhkarView` so every card exposes Play/Pause (`تلاوة` / `استماع`, `min-h-11`), added `"استماع للقسم"` & `"حفظ بدون نت"` in the focused reader toolbar (with responsive mobile wrapping), `"استماع للمفضلة"` in Favorites, and a Hub-level `"تجهيز صوتيات الأذكار دون إنترنت"` bar.
   - Extended `RuqyahView`'s single managed `Audio` element so every `type === 'dua'` card exposes `"استمع للدعاء"` (`min-h-11`), `"تشغيل آيات القسم"` plays Quran ayahs first (`سورة الفاتحة` index 0) then seamlessly continues into Prophetic Duas without modifying counters, and category offline downloads cover both Quran ayahs and Prophetic Duas.
   - Added `data-testid="settings-adhkar-ruqyah-offline-card"` in Settings -> `العمل دون إنترنت` showing live offline readiness counts (`140` Prophetic items + `120` Quran ayahs) and 1-tap full offline preparation.
   - Extended `vite.config.ts` (`wird-precache-manifest.json`) and `public/sw.js` (`.mp3` MIME type, cache-first `/audio/adhkar/*`, preserved `wird-app-adhkar-ruqyah-audio-v1` across SW activations).
3. **Verification (local AI Studio workspace):**
   - Updated `src/tests/ruqyahViewAudioLock.test.ts` and `src/tests/adhkarSystem.test.ts`; added and registered `runAdhkarRuqyahAudioOfflineTests` (`14` assertions) in `src/tests/adhkarRuqyahAudioOffline.test.ts` & `src/tests/runAllTests.ts`.
   - `npm test`: **PASS** (`87` suites, **`1052 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS**; `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live Chromium verification via `playwright-cli` on Desktop (`1440×900`) & Mobile (`390×844`): **PASS** (instant zero-error playback of bundled `/audio/adhkar/*.mp3` in Morning Adhkar; live auto-cache immediately reflected as `1 / 140` in Settings -> `العمل دون إنترنت`; Ruqyah Prophetic Dua `استمع للدعاء` buttons verified at `44px`; caught and fixed mobile Adhkar reader toolbar `<select>` overflow; `0` mobile overflow and `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Gemini Full-App Action Tools & Header Page-Zoom Widget Removal (2026-12-06 — Historical)

1. **Removed Forgotten Page-Zoom Control from Top Header (`src/components/layout/Header.tsx`, `src/App.tsx`):**
   - Removed the `تكبير وتصغير حجم صفحة التطبيق` widget (`ZoomOut / 100% / ZoomIn`, `data-testid="header-app-zoom-value"`) and `appZoomPercent`/`onChangeAppZoom` props from the top Header bar (`App.tsx` + `Header.tsx`), keeping Header clean while preserving native browser pinch/Ctrl zoom and Mushaf-scoped zoom controls.
2. **Server-Side Gemini 4 Function Calling Engine Across All WIRD Pages (`api/advisor.ts`, `src/services/wirdAgentExecutor.ts`, `src/services/advisorService.ts`, `src/App.tsx`, `src/components/assistant/QuranAdvisorView.tsx`):**
   - Declared **10 allowlisted `@google/genai` `FunctionDeclaration` tools (`WIRD_TOOL_DECLARATIONS`)** in `api/advisor.ts`: `navigate_to_page`, `open_mushaf_location`, `start_memorization_session`, `create_memorization_plan`, `manage_memorization_plan`, `update_app_settings`, `manage_reading_khatma`, `manage_mushaf_bookmark`, `add_weak_verse_to_revision`, and `manage_tasbih_and_adhkar`.
   - Enforced strict server-side argument validation & bounds (`validateAndNormalizeAgentAction`, capped at `5` actions/turn), preserved the `16 KB` body / `2000`-char prompt / `20 req/min` IP rate limits, streamed validated `{ type: 'action', action }` SSE frames, and marked all destructive operations (`delete` plan/khatma/bookmark, `reset_category` adhkar) with `requiresConfirmation: true`.
   - Built `src/services/wirdAgentExecutor.ts` wired into `App.tsx`'s `WirdAgentRuntimeBridge` using real journaled/Cloud-Sync-V4 handlers (`PlanningEngine.generatePlan`, `PlanLifecycle`, `handleUpdateEnginePlans`, `handleSaveProfile`, `handleAddVerseToRevision`, `handleStartSession`, `handleResumeReadingKhatma`, `readingKhatmaService`, `mushafRibbonBookmarksService`, `adhkarProgressService`, `audioPreferences`, `mushafSpreadService`, and canonical local `loadSurahVerses` so Gemini never authors Quranic text when adding verses to Revision or Tasbih).
   - Upgraded `QuranAdvisorView.tsx` with instant non-destructive action execution, rich executed-action cards (`data-testid="gemini-action-card"`) with 1-click destination buttons, explicit amber approval cards (`data-testid="gemini-action-confirm-card"`, `تأكيد التنفيذ` / `إلغاء`) for destructive operations, chat persistence prior to deferred navigation, zero duplicate summary text below action cards, and compact single-row mobile toolbar.
3. **Verification (local AI Studio workspace):**
   - Expanded `src/tests/geminiAdvisorWorkspace.test.ts` (testing all 10 tool schemas, real `PlanningEngine` plan creation, atomic settings update, destructive delete confirmation guard, Mushaf jump, navigation, and Header zoom removal).
   - `npm test`: **PASS** (`86` suites, **`1038 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS**; `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live 2-round Chromium verification via `playwright-cli` on Desktop (`1440×900`) & Mobile (`390×844`): **PASS** (Header has zero zoom box; Gemini generated and saved «خطة سورة الملك» and opened `#/plans` showing all scheduled days; single-turn dark mode + Husary reciter + Mushaf reading ribbon p.50 verified live; Mushaf jump opened p.50 with green ribbon visible; destructive plan delete blocked behind confirmation card; reciter speed `1.25x` + Tasbih addition executed cleanly on mobile with `0` overflow and `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Gemini Smart Assistant («مساعد وِرد الذكي») Replacing Static Quran Advisor & Sub-Tabs (2026-12-06 — Historical)

1. **Root Cause of Static Canned Answers Eliminated (`api/advisor.ts`, `server.ts`, `vercel.json`, `src/services/advisorService.ts`):**
   - Previously, `advisorService.ts` aborted every browser call after `12s` and silently masked failures with `DeterministicAdvisorEngine` canned replies, `vercel.json` lacked `maxDuration` for `api/advisor.ts` (10s serverless cutoff), `server.ts` duplicated ~300 lines of stale routes with deprecated `temperature: 0.35` and an invalid fallback model, and no streaming existed.
   - Rebuilt `/api/advisor.ts` on `@google/genai` using **`gemini-4-hydrogen`** (`FALLBACK_ADVISOR_MODEL = 'gemini-3.1-flash-lite'`), configurable `ThinkingLevel.MEDIUM` (`متوازن`) / `ThinkingLevel.HIGH` (`تفكير عميق`) with `includeThoughts: true`, true SSE streaming (`POST /api/advisor/stream` emitting `thought`/`delta`/`done`/`error` JSON frames) + JSON fallback, real alternating multi-turn `contents` (up to 12 turns), strict allowlisted payload validation (`16 KB` body / `2000` char message / bounded history), memory-bounded IP rate limiting (`20 req/min`), `User-Agent: 'aistudio-build'`, and strict WIRD religious-content boundary (never fabricate/quote Quran ayahs or Hadiths from memory; Surah:Ayah refs only).
   - Unified `server.ts` to delegate `/api/advisor` and `/api/advisor/*` directly to `api/advisor.ts`, set `vercel.json` `functions["api/advisor.ts"].maxDuration = 60`, and upgraded `advisorService.ts` with real SSE streaming (`streamChatMessage`, `70s` timeout + user `AbortSignal`), anonymized study-progress context (`buildRichAdvisorContext` — zero PII/raw ayah text), and honest retryable error handling with zero canned fallback.
2. **Pure Gemini Analytical Workspace & Safe Markdown Rendering (`src/components/assistant/QuranAdvisorView.tsx`, `src/utils/safeMarkdown.ts`, `src/components/layout/Sidebar.tsx`, `src/components/layout/Header.tsx`, `src/App.tsx`, `src/components/dashboard/DashboardView.tsx`, `src/components/plans/MemorizationPlansView.tsx`, `src/components/plans/PlanningEngineWizard.tsx`, `src/components/revision/RevisionCenterView.tsx`):**
   - Replaced the entire 4-tab static Quran Advisor (`المستشار الذكي` + `منهجيات الحفظ المعتمدة` + `قواعد ضبط المتشابهات` + `حاسبة التخطيط القرآني`) with a single clean Gemini analytical workspace (`data-testid="gemini-advisor-workspace"`) featuring `متوازن` / `تفكير عميق` thinking selector (`min-h-11`), `بيانات حفظي` context toggle, `محادثة جديدة` reset, 4 analytical starter prompts, live streaming thread (`role="log"`), collapsible `مسار التفكير والتحليل` rendered cleanly with `SafeMarkdownView` (`dir="auto"`, bounded scroll, zero raw `**` or HTML injection), copy/regenerate actions, and a multi-line composer with Send/Stop controls.
   - Updated visible navigation and cross-view CTAs to `المساعد الذكي` while keeping `id: 'advisor'` and `#/advisor` routes unchanged.
3. **Verification (local AI Studio workspace):**
   - Updated `src/tests/geminiSecurity.test.ts` and `e2e/advisor-ux.spec.ts`; added and registered `runGeminiAdvisorWorkspaceTests` in `src/tests/geminiAdvisorWorkspace.test.ts` and `src/tests/runAllTests.ts`.
   - `npm test`: **PASS** (`86` suites, **`1036 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS**; `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live 2-round Chromium verification via `playwright-cli` on Desktop (`1440×900`) & Mobile (`390×844`): **PASS** (zero static tabs, live Gemini 4 Hydrogen multi-turn streaming & reasoning verified against real WIRD metrics, collapsible `مسار التفكير والتحليل` cleanly formatted without raw `**`, `0` mobile overflow, `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — GoldenQuran-Style Content Zoom, Full-Quran Exact-Ayah Mutashabihat & Uninterrupted Seerah Offline Audio Downloads (2026-12-06 — Historical)

1. **GoldenQuran-Style Mushaf Zoom & Native Browser Pinch/Ctrl Zoom (`src/App.tsx`, `src/services/appZoomPreferences.ts`, `src/services/mushafLayoutGeometry.ts`, `src/components/library/PrintedMushafSpread.tsx`, `src/components/library/MushafPaperFlipStage.tsx`, `src/components/layout/Header.tsx`):**
   - Removed uniform root `font-size` scaling (`root.style.fontSize = ''`) and removed all `preventDefault()` hijacks on two-finger touch pinch, `Ctrl+Wheel`, and `Ctrl +/-/0` in `App.tsx`, restoring 100% native browser pinch-zoom/pan matching `https://goldenquran.org/mushaf/15/` without blowing up Header/Sidebar chrome.
   - Wired explicit in-app `+ / 100% / -` controls (`subscribeAppZoom`) directly into `computeMushafSpreadMaxWidthCss(zoomPercent)` and `PrintedMushafSpread`'s `[data-testid="mushaf-spread-scaler"]` inside an `overflow-x-auto` wrapper so zooming genuinely enlarges/shrinks the Mushaf spread (`805px -> 966px` at `120%` on `1440×900` while Header stays `60px` and root `fontSize` stays `16px`).
   - Added `isZoomedIn` + `visualViewport.scale > 1.05` detection to `MushafPaperFlipStage` so zoomed panning switches `touchAction` to `'pan-x pan-y pinch-zoom'` and yields drag gestures to native scrolling instead of triggering accidental page turns.
2. **Real Full-Quran Exact-Ayah Mutashabihat Concordance (`scripts/generate-mutashabihat-index.mjs`, `public/data/mutashabihat-index.json`, `src/services/mutashabihatService.ts`, `src/components/library/TafsirContentPane.tsx`):**
   - Eliminated the misleading `surahMatches.slice(0, 2)` fallback in `TafsirContentPane.tsx` that displayed unrelated surah-level pairs when an ayah had no curated entry.
   - Built a deterministic offline concordance across all `6,236` verified local Tanzil ayahs (`src/data/quran-simple-surahs/*.json`, zero AI generation), generating `public/data/mutashabihat-index.json` (`124.2 KB`, indexing `2,806` ayahs / `6,744` verified lexical Mutashabihat links and prioritizing all 10 exact curated pairs from `src/data/mutashabihatData.ts`).
   - Added `mutashabihatService.ts` with verified Uthmani text resolution (`loadSurahVerses` + `resolveSafeAyahDisplayText`), deterministic LCS word-level diff highlighting (`tokenizeAyahForDiff`), curated scholarly `distinctionRule` attachment (`surah1.surahNumber`), and clickable `عرض هذه الآية` navigation inside `[data-testid="exact-mutashabihat-section"]`.
3. **Root-Cause Fix for Seerah Offline Audio Downloads Stopping Mid-Chapter (`api/seerah-tts.ts`, `vercel.json`, `src/services/seerahAudioNarratorService.ts`, `src/services/seerahAudioDownloadManager.ts`):**
   - Switched `api/seerah-tts.ts` primary model to fast `gemini-3.8-flash-lite-tts` (`FALLBACK_TTS_MODEL = 'gemini-3.8-flash-tts'`), configured `vercel.json` `functions["api/seerah-tts.ts"].maxDuration = 60` (eliminating Vercel's 10s serverless timeout), raised `RATE_LIMIT_MAX` `70 -> 120/min`, added `User-Agent: 'aistudio-build'`, tightened primary timeout to `16s`, and forwarded upstream `Retry-After` / `retryAfterSeconds` on `429`. Live latency dropped from `12.94s / 2.57 MB` to `4.51s / 1.33 MB`.
   - Reduced default segment length (`750 -> 320` chars) and routed all chapter/character text fields through `splitLongTextIntoBoundedChunks` to prevent `400 INVALID_TEXT_LENGTH` and slow oversized synthesis.
   - Hardened `seerahAudioDownloadManager.ts` with automatic half-split + binary RIFF WAV stitching (`splitArabicTextInHalf`, `concatWavBuffers`, `fetchTtsWithTimeoutSplitFallback`), fatal `QuotaExceededError` classification, Screen Wake Lock while downloading, `750ms` inter-segment RPM pacing, and a dedicated `429` wait budget (`24` waits, separate from failure retries) so chapters never abort on rate limits.
4. **Verification (local AI Studio workspace):**
   - Added and registered `runZoomMutashabihatSeerahReliabilityTests` (`21` assertions) in `src/tests/zoomMutashabihatSeerahReliability.test.ts` and `src/tests/runAllTests.ts`.
   - `npm test`: **PASS** (`85` suites, **`1028 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS**; `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live Chromium verification via `playwright-cli` on Desktop (`1440×900`) & Mobile (`390×844`): **PASS** (Mushaf scaler grew `805px -> 966px` at `120%` while Header stayed `60px` & `ctrlWheelPrevented === false`; Mutashabihat on `2:5` showed exact match `سورة لقمان — آية 5` and jumped cleanly to `31:5`; Seerah Downloads modal showed `43 / 43` offline readiness and stayed actively downloading through live Gemini `429` without aborting; `0` mobile overflow). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Bottom-Up Half-Page Tafsir Sheet («نافذة سفلية») & Verified Asbab al-Nuzul («سبب النزول») (2026-12-05 — Historical)

1. **Smooth Bottom-Up Half-Page Tafsir Sheet (`src/components/library/PrintedMushafSpread.tsx`, `src/components/library/TafsirSheet.tsx`, `src/components/library/TafsirContentPane.tsx`, `e2e/ux-restructuring.spec.ts`):**
   - Replaced the side-column Tafsir panel (`لوحة جانبية` / `لوحة التفسير الجانبية`, which squeezed/shifted the Mushaf spread) with a centered, GoldenQuran-style **half-page sheet rising smoothly from bottom to top** (`نافذة سفلية` / `aria-label="نافذة التفسير السفلية"`, `fixed inset-x-0 bottom-0`, `h-[54vh] min-h-[340px] max-h-[62vh] max-w-3xl`, `slide-in-from-bottom-8`, subtle top handle bar, click-away backdrop, and `Escape` key dismissal) while keeping both facing Mushaf pages centered, full-size, and flanked by RTL navigation arrows behind/above it.
   - Aligned `TafsirSheet` across mobile and tablet viewports to rise smoothly from bottom to top and rendered it via `createPortal(..., document.body)` so the mobile bottom navigation bar never overlaps or clips sheet content, while keeping `role="dialog"`, `aria-modal="true"`, and full `Tab`/`Shift+Tab`/`Escape` focus-trap behavior intact (`e2e/quran-display.spec.ts`).
   - Updated the layout switcher copy to `نافذة سفلية` (with `PanelBottom` icon) alongside `استبدال المقابلة` and synced all 4 selectors in `e2e/ux-restructuring.spec.ts`.
2. **Verified Classical «سبب النزول» (Asbab al-Nuzul) Story Display (`api/tafsir.ts`, `src/services/asbabAlNuzulService.ts`, `src/components/shared/AsbabAlNuzulSection.tsx`, `src/components/library/TafsirContentPane.tsx`, `src/components/session/SessionTafsirPanel.tsx`):**
   - Extended `/api/tafsir?type=asbab&surah=S&ayah=A` using the already-allowlisted QuranPedia upstream (`api.quranpedia.net`), prioritizing verified classical Arabic books **`460` («المحرر في أسباب نزول القرآن من خلال الكتب التسعة» — خالد بن سليمان المزيني)** and **`2919` («أسباب نزول القرآن» — الإمام أبو الحسن الواحدي)** with strict Quran coordinate validation, IP rate limiting, `7s` timeouts, response byte caps, server-side HTML/script stripping, and 24-hour CDN caching (`Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800`). Zero AI generation.
   - Added `asbabAlNuzulService.ts` (bounded 80-entry `localStorage` + memory cache with non-blocking `{ available: false }` fallback) and `AsbabAlNuzulSection.tsx` (renders **only** when a verified revelation story exists for the ayah, with classical book/author attribution and a clean 720-char word-boundary preview + `قراءة قصة النزول كاملة` toggle). Wired into both `TafsirContentPane` and `SessionTafsirPanel`.
3. **Verification (local AI Studio workspace):**
   - Added regression tests in `src/tests/tafsirProxy.test.ts` (3 new `type=asbab` tests) and `src/tests/mushafStabilityAndSettingsTabs.test.ts` (bottom-up sheet + conditional Asbab contract).
   - `npm test`: **PASS** (`84` suites, **`1007 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS**; `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live Chromium verification via `playwright-cli` on Desktop (`1440×900`, Mushaf p.15 `2:97` + p.2 `2:5`) and Mobile (`390×844` portal sheet): **PASS** (both facing Mushaf pages stay centered behind `نافذة التفسير السفلية`; `2:97` displays verified «سبب النزول» from «المحرر في أسباب نزول القرآن»; `2:5` hides section completely; switching `استبدال المقابلة` <-> `نافذة سفلية` and `Escape` dismiss work cleanly; mobile portal sheet has `0` tab-bar overlap, `0` horizontal overflow, `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Related Hadiths Root-Cause Fix, Thematic/Direct Matching, Clear Grading & Highlighted Matn UI (2026-12-05 — Historical)

1. **Root Cause Fixed (`api/hadith-references.ts`, `src/data/verifiedThematicHadiths.ts`, `src/services/hadithReferencesService.ts`):**
   - Previously `/api/hadith-references` depended exclusively on unconfigured Quran Foundation OAuth2 server credentials (`QF_CLIENT_ID` / `QF_CLIENT_SECRET`), causing every ayah lookup to return `503 HADITH_REFERENCES_NOT_CONFIGURED` and strictly rejecting accepted `حسن` / `حسن صحيح` narrations.
   - Added a verbatim-verified classical Hadith bank (`src/data/verifiedThematicHadiths.ts`, zero AI generation — strictly from Sahih al-Bukhari, Sahih Muslim, Muttafaq 'alayh, Jami' at-Tirmidhi, Sunan Abi Dawud, and Sunan an-Nasa'i) with deterministic direct-ayah/surah and thematic-meaning matching grounded strictly in the verified local Quran corpus (`src/data/quran-simple-surahs/${surah}.json`), plus allowlisted live enrichment from `hadeethenc.com` API v1 (`150KB` cap, `4.5s` timeout, in-memory TTL cache).
   - Retained full Quran Foundation OAuth2 Tier 1 support when server credentials are present, relaxed accepted scholarly grades to include **متفق عليه، صحيح، صحيح لغيره، حسن صحيح، حسن، حسن لغيره، إسناده صحيح/حسن** while strictly excluding weak (`ضعيف`) and fabricated (`موضوع`) narrations, and capped responses cleanly at **2–5 focused hadiths max**.
   - Preserved strict fail-closed client validation, 30-day cache expiry, and 30-page cache bound in `hadithReferencesService.ts`, with seamless offline fallback to the local verified classical bank in `RelatedHadithPanel.tsx`.
2. **Highlighted Prophetic Matn & Clean Card Layout (`src/components/shared/RelatedHadithPanel.tsx`, `src/utils/hadithSanitizer.ts`):**
   - Added `splitHadithSanadAndMatn` to separate narrator/sanad introductions above a prominent, warm accent-bordered prophetic matn reading block (`font-quran`, larger line-height, `p[dir="rtl"][lang="ar"]` preserved for `e2e/wird-navigation-tafsir.spec.ts` parity).
   - Added explicit scannable **grade badges** (`متفق عليه` / `صحيح` / `حسن` / `حسن صحيح`) and **relevance badges** (`مرتبط بالآية` / `مرتبط بالمعنى`) alongside a clean, compact scholarly attribution footer.
3. **Verification (local AI Studio workspace):**
   - Expanded `src/tests/hadithReferencesProxy.test.ts` and updated `src/services/hadithReferencesService.test.ts` for Sahih/Hasan/Muttafaq acceptance, Da'if/Mawdu' fail-closed rejection, HadeethEnc parsing, matn separation, and 2–5 cap.
   - `npm test`: **PASS** (`84` suites, **`1003 PASSED | 0 FAILED`**); `npm run smoke:api-imports`: **PASS**; `compile_applet` & `lint_applet`: **PASS** (`0` errors).
   - Live Chromium verification via `playwright-cli` on Desktop (`1440×900`, Mushaf opposite-page Tafsir on Al-Fatiha 1:2) and Mobile (`390×844`, Session Tafsir on Al-Mulk 67:1): **PASS** (`200 OK`, 4 focused hadiths per ayah with `حسن`/`صحيح`/`متفق عليه` badges, unmistakable highlighted matn block, `0` error alerts, `0` overflow, `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Opposite-Page Tafsir Compact Settings & Site-Wide Multi-Viewport Responsive Audit (2026-12-05 — Historical)

1. **Opposite-Page Tafsir Redesign with Small «إعدادات التفسير» Toggle (`src/components/library/TafsirContentPane.tsx`, `src/components/library/PrintedMushafSpread.tsx`, `src/services/mushafLayoutGeometry.ts`, `e2e/ux-restructuring.spec.ts`):**
   - Replaced the tall 4–6-row stacked Tafsir header (`~260–390px` tall, which pushed all Tafsir text out of view on `1024×768` tablets) with a sleek single-row header (`55px` tall) containing book title, Surah/Ayah subtitle, compact Prev/Next Ayah arrows, a small **`إعدادات التفسير`** (`SlidersHorizontal`, `aria-expanded`, collapsed by default) button, and Close/Return (`X`).
   - Organized all secondary Tafsir controls cleanly inside the collapsible settings panel (`data-testid="tafsir-settings-panel"`): Tafsir book `<select>`, font size `- / +`, desktop layout switcher (`لوحة جانبية` / `استبدال المقابلة`), page ayah index toggle, and quick actions (`نسخ التفسير`, `أضف للمسبحة`, `بطاقة مشاركة`).
   - Preserved exact `TafsirSheet` dialog keyboard focus-trap order (`إغلاق التفسير` -> `Shift+Tab` -> `نسخ الآية والتفسير` -> `Shift+Tab` -> `منصة مطوري Quran.com` -> `Escape`, matching `e2e/quran-display.spec.ts`) and updated `e2e/ux-restructuring.spec.ts` for the collapsed default toggle.
   - Locked the opposite-page Tafsir slot via `relative md:h-full` + `md:absolute md:inset-0` and slightly expanded `computeMushafSpreadMaxWidthCss` (`isOppositeTafsirActive: true`) so both columns stay proportional with generous reading width and smooth internal scrolling (`>85%` vertical reading space on `1024×768`, `768×1024`, and `1440×900`).
2. **Site-Wide Multi-Viewport Responsive Audit & Clipped-Feature Fixes (`src/components/layout/Header.tsx`, `src/components/series/VideoSeriesView.tsx`, `src/components/seerah/SeerahBookLanding.tsx`, `src/components/library/QuranLibraryView.tsx`, `src/components/library/QuranMushafReader.tsx`, `src/components/adhkar/AdhkarView.tsx`, `src/components/adhkar/AdhkarCard.tsx`):**
   - **`Header.tsx`:** Fixed `360px`/`390px` mobile header crowding where page `<h1>` titles collapsed to `0–20px` and PWA Install was hidden (`hidden sm:inline-flex`), by wrapping `WirdSymbol` in a responsive `hidden sm:inline-flex` wrapper, compacting mobile action padding/CTA copy (`aria-label="جلسة اليوم"`), moving `sectionGroup` to `xl:inline-flex` and `syncLabel` to `lg:inline`, and keeping PWA Install reachable on mobile.
   - **`VideoSeriesView.tsx`:** Fixed mobile clipping (`l:-150, r:-33`) where `إضافة سلسلة` and `معروضة بالرئيسية` were pushed off-screen on `360px`/`390px` phones by removing `shrink-0` and bounding the series `<select>` with `w-full sm:w-auto sm:max-w-[260px] max-w-full min-w-0`.
   - **`SeerahBookLanding.tsx`:** Constrained the era filter `<select>` with `w-full sm:w-auto max-w-full min-w-0` so long era titles never overflow `360px`/`390px` cards.
   - **`QuranLibraryView.tsx`:** Switched Surah and Juz directory grids from `lg:grid-cols-3` to `xl:grid-cols-3` and allowed card footers to wrap (`flex-wrap gap-2`) so `بدء جلسة حفظ` buttons no longer clip off-screen on `1024×768` landscape tablets with the Sidebar open.
   - **`QuranMushafReader.tsx`, `AdhkarView.tsx`, `AdhkarCard.tsx`:** Kept the Mushaf toolbar neatly on 2 rows at `768×1024` and `1024×768` (`xl:hidden` short label on `عرض المصحف فقط`), added crisp mobile short labels on the 4 Adhkar tabs (zero `...` truncation at `360px`), and surfaced `للمسبحة` labels from `sm:` upward.
3. **Verification (local AI Studio workspace):**
   - Extended `src/tests/mushafStabilityAndSettingsTabs.test.ts` (`9/9` PASS) for opposite-page Tafsir geometry and responsive bounds.
   - `npm test`: **PASS** (`84` suites, **`999 PASSED | 0 FAILED`**).
   - `compile_applet` (`vite build`) & `lint_applet` (`tsc --noEmit` + Tanzil validation): **PASS** (`0` errors).
   - Live multi-viewport Chromium audit via `playwright-cli` across all `13` main routes × `5` viewports (`360×800`, `390×844`, `768×1024`, `1024×768`, `1280×800`) + `1440×900` opposite-page Tafsir: **PASS** (`0` overflow, `0` clipped controls, `0` hidden `<h1>`, `TafsirSheet` keyboard focus-trap verified live). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Fixed-Size Zero-Jump Printed Mushaf, Compact Bookmarks, Showcase Cleanup & 4-Tab Priority Settings (2026-12-05 — Historical)

1. **Rock-Solid Fixed Size & Zero-Jump Printed Mushaf Page Turning (`src/services/mushafLayoutGeometry.ts`, `src/components/library/QuranMushafFacsimilePage.tsx`, `src/components/library/MushafPaperFlipStage.tsx`, `src/components/library/PrintedMushafSpread.tsx`, `src/components/library/QuranMushafReader.tsx`):**
   - Locked every facsimile page (`1..604`, including opening pages `1–2` and loading frames) inside canonical `aspect-[345/550]` with `preserveAspectRatio="xMidYMid meet"` and viewport-fitted spread sizing (`computeMushafSpreadMaxWidthCss`, `w: 387px × h: 646px` per page on `1440×900`, matching `goldenquran.org/mushaf/11/`).
   - Added desktop flanking RTL Previous/Next buttons (`الصفحة السابقة من الجانب` / `الصفحة التالية من الجانب`) and verified **`Δw = 0px`, `Δh = 0px`, `Δtop = 0px`, `ΔscrollY = 0px`** across page turns (`1–2 -> 3–4 -> 5–6`) on Desktop and Mobile (`w: 328px × h: 534px`, full 15-line page + single-line `4 / 604` nav visible together).
2. **Compact, Clutter-Free Mushaf Bookmarks Panel (`src/components/library/MushafBookmarksPanel.tsx`, `src/components/library/QuranMushafReader.tsx`):**
   - Shrunk the `الفواصل` dropdown from sprawling cards to a `92px`-tall compact layout with top actions (`حفظ ص X`, `+ إضافة فاصل جديد`, quick-jump `<select>`), tight 4-column single-line ribbon chips, and zero confusing helper copy; moved unrelated Hizb quarters & 604p offline download buttons into the Mushaf `الإعدادات` menu.
3. **Removed Handcrafted UI Components Block from Colors Showcase (`src/components/brand/BrandDesignShowcase.tsx`):**
   - Deleted the «المكونات الأساسية المصممة يدوياً» demo block and unused imports from `#/showcase` while retaining the Design A/B comparison and «توكنز الألوان» color swatches.
4. **4-Tab Priority-Ordered Settings Sub-Pages & Dropdown Controls (`src/components/settings/SettingsView.tsx`, `src/components/ui/AppearanceSelectorPanel.tsx`, `e2e/settings-ux.spec.ts`, `e2e/wird-navigation-tafsir.spec.ts`):**
   - Rebuilt Settings into 4 true tabbed sub-pages (`role="tablist"`, Ruqyah-style `min-h-11` navigation bar) ordered by importance: **1. `الحساب والتلاوة` (default)** -> **2. `العمل دون إنترنت`** (preserving `<h3>التجهيز للعمل دون إنترنت</h3>` and converting download scope into a `<select>`) -> **3. `المزامنة والبيانات`** (Cloud Sync V4, `#settings-personal-cloud-vault`, JSON backup, Factory Reset, dev-only `<details>`) -> **4. `المظهر والعرض` (last, secondary)** with instant Quran font-size save and clean dropdown `<select>` controls in `AppearanceSelectorPanel`.
   - Updated `e2e/settings-ux.spec.ts` and `e2e/wird-navigation-tafsir.spec.ts` for exact tab-navigation parity.
5. **Verification (local AI Studio workspace):**
   - Added and registered `runMushafStabilityAndSettingsTabsTests` (`7` assertions) in `src/tests/runAllTests.ts`.
   - `npm test`: **PASS** (`84` suites, **`997 PASSED | 0 FAILED`**).
   - `compile_applet` (`vite build`) & `lint_applet` (`tsc --noEmit` + Tanzil validation): **PASS** (`0` errors).
   - Live Desktop (`1440×900`) & Mobile (`390×844`) Chromium verification via `playwright-cli`: **PASS** (`Δw=0, Δh=0, Δtop=0, ΔscrollY=0` across Desktop Mushaf turns; `92px` compact Bookmarks panel; all 4 Settings tabs `44px` tall with `Account` default & `Appearance` last; `#/showcase` has `0` handcrafted demo text; `0` mobile overflow; `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Per-Section Ruqyah Isolation, Ruqyah-to-Adhkar Favorites, 3-Source Tasbih & Settings Cleanup (2026-12-05 — Historical)

1. **Per-Section Ruqyah Shar'iyyah Counter Isolation (`src/services/ruqyahProgressSchema.ts`, `src/components/ruqyah/RuqyahView.tsx`):**
   - Added `getRuqyahScopedCounterKey(scopeKey, itemId)` (`cat-${scope}--${itemId}`) and raised `MAX_ITEMS` (`200 -> 400`) & `MAX_TOTAL_COMPONENTS` (`2000 -> 4000`) while keeping Ruqyah Progress V2 CRDT merge & Firestore Rules compatibility intact.
   - Isolated all counter reads, increments, decrements, resets, and category progress bars per active Ruqyah section (including `favorites`), so counting a shared ayah/dhikr in one Ruqyah section never increments it in another section.
2. **Add Any Ruqyah Dhikr or Ayah to Adhkar Favorites (`src/services/adhkarProgressService.ts`, `src/components/ruqyah/RuqyahView.tsx`, `src/components/adhkar/AdhkarView.tsx`):**
   - Added `ruqyah:<itemId>` favorite IDs (`toRuqyahAdhkarFavoriteId`, `isRuqyahAdhkarFavoriteId`, `isValidAdhkarFavoriteId`, `buildAdhkarItemFromRuqyah`, `resolveFavoriteAdhkarItem`, `toggleRuqyahInAdhkarFavorites`, and `ADHKAR_PROGRESS_CHANGED_EVENT`) with Cloud Sync V4 HLC tombstone anti-resurrection.
   - Added a `min-h-11` Star button («إضافة إلى الأذكار المفضلة» / «في الأذكار المفضلة») on every Ruqyah card and wired `AdhkarView` to resolve favorited Ruqyah items (including verified local Quran text chunks) inside the **المفضلة** tab with audio playback and countdown rings.
3. **3-Source Tasbih Creation & Adhkar-Style Custom Tasbih Cards (`src/components/adhkar/TasbihStudioPanel.tsx`, `src/components/adhkar/AdhkarCard.tsx`, `src/components/library/TafsirContentPane.tsx`, `src/services/auxiliaryDomainsSchema.ts`):**
   - Upgraded `TasbihStudioPanel` to support adding items from 3 sources: **من الأذكار المفضلة** (plus 1-tap `للمسبحة` button on `AdhkarCard`), **من المصحف الشريف** (verified local Surah + Ayah range picker via `loadSurahVerses`, plus 1-tap `أضف للمسبحة` in `TafsirContentPane`), and **إدخال يدوي** (manual phrase + target count + optional virtue).
   - Redesigned both custom added Tasbih phrases and authentic Tasbih formulas into stacked `AdhkarCard`-style editorial cards (`wird-card`, numbered index, zero-pill `·` metadata, prominent `font-quran` text, select/copy/delete actions, and hairline-divided virtue footer).
   - Updated `auxiliaryDomainsSchema.ts` (`mergeAdhkarJson`) to preserve `600`-char `phrase`, `240`-char `virtue`, `sourceKind`, and `sourceLabel` across Cloud Sync V4 CRDT merges.
4. **Reorganized Settings Page & Removal of Unused Clutter (`src/components/settings/SettingsView.tsx`, `src/components/ui/AppearanceSelectorPanel.tsx`):**
   - Restructured Settings into 4 clear sections with a compact 4-button jump nav (`المظهر وتجربة القراءة`, `الحساب والملف الشخصي وتفضيلات التلاوة`, `العمل دون إنترنت وتحميل التلاوات`, `المزامنة السحابية والنسخ الاحتياطي`).
   - Removed `BrandDesignShowcase` («دليل الهوية البصرية ومعرض التصميم» / «المكونات الأساسية المصممة يدوياً»), duplicate App Zoom block, duplicate 4-variant gallery, duplicate Light/Dark toggles, and noisy static pills, while keeping `import.meta.env.DEV` demo loader hidden in production (`cleanInitialization.test.ts` PASS) and preserving all `e2e/settings-ux.spec.ts` selectors (`min-h-11`).
5. **Verification (local AI Studio workspace):**
   - Added and registered `runRuqyahTasbihSettingsUpgradesTests` (`31` assertions) in `src/tests/runAllTests.ts`.
   - `npm test`: **PASS** (`83` suites, **`990 PASSED | 0 FAILED`**).
   - `compile_applet` (`vite build`) & `lint_applet` (`tsc --noEmit` + Tanzil validation): **PASS** (`0` errors).
   - Live Desktop (`1440×900`) & Mobile (`390×844`) Chromium verification via `playwright-cli`: **PASS** (per-section Ruqyah isolation verified, Ruqyah->Adhkar Favorites verified, all 3 Tasbih addition sources & Adhkar-style cards verified, Settings reorganization & `>= 44px` controls verified, `0` mobile horizontal overflow, `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Seerah Sequential Offline Audio Queue, Auto-Retry & Full Offline Verification (2026-12-05 — Historical)

1. **Uninterrupted Full-Chapter Offline Audio Downloads with Automatic Retry & Background Recovery (`src/services/seerahAudioDownloadManager.ts`):**
   - Fixed TypeScript/licensing defect in `fetchAyahBlobWithProxyFallback` (`resolveApprovedOfflineReciterId` null-check + `buildQuranAyahAudioUrl`, preserving WIRD's strict ban on caching unlicensed EveryAyah audio).
   - Honored full server `Retry-After` up to `65s` on HTTP `429`, increased segment retry resilience (`6` retries per segment × `5` chapter cycles), added gentle `160ms` inter-segment pacing, added `document.visibilitychange` mobile wake-up resume, and added a scheduled background auto-recovery timer (`scheduleAutoRecoveryIfNeeded`) for non-fatal `'error'` items while respecting explicit user pause and fatal config errors (`TTS_KEY_MISSING`).
   - Enforced strictly sequential execution (`maxConcurrent === 1`) sorted in canonical ascending chapter order (`ch-01 -> ch-02 -> ...`) even when users select chapters out of order.
2. **Live «قائمة التنزيلات» Progress Modal & Seerah Landing Offline Readiness (`src/components/seerah/SeerahBookLanding.tsx`, `src/components/seerah/SeerahAudioDownloadsModal.tsx`, `src/components/seerah/SeerahCharacterViews.tsx`, `src/components/seerah/SeerahAudioPlayerBar.tsx`):**
   - Added missing `offlineTextStatus`, `isPreparingOfflineText`, and `onPrepareOfflineText` props & hero readiness indicator (`متاح بالكامل بدون إنترنت (43/43)`) to `SeerahBookLanding` (resolving `TS2322` in `SeerahView.tsx`).
   - Added a live sequential downloads mini-banner (`data-testid="seerah-live-downloads-banner"`) on `SeerahBookLanding`, surfaced `retrying` and `error` badges on chapter/character cards, wired clicks on downloading/retrying/queued/completed items to open «قائمة التنزيلات», surfaced scheduled auto-retry notices inside `SeerahAudioDownloadsModal`, and removed internal model branding from `SeerahAudioPlayerBar`.
3. **Full Seerah Offline Inclusion & Automated Verification (`src/tests/seerahAudioDownloads.test.ts`, `src/tests/runAllTests.ts`):**
   - Verified `dist/wird-precache-manifest.json` includes all `43` `/data/seerah/*.json` files (`manifest.json`, `search-index.json`, `characters/characters.json`, `ch-01.json`..`ch-40.json`) plus the lazy `/assets/SeerahView-*.js` chunk, backed by `public/sw.js` (`wird-app-content-v1` + `wird-app-seerah-audio-v1` allowlist) and automatic first-visit Cache API preparation in `SeerahView`.
   - Added and registered `runSeerahAudioDownloadsTests` (`16/16` PASS).
   - **Verification (local AI Studio workspace):** `npm run lint` (`tsc --noEmit`: `0` errors), `npm test` (`82` suites, **`959 PASSED | 0 FAILED`**), `vite build` (**PASS**), and live Desktop (`1440×900`) & Mobile (`390×844`) Chromium verification via `playwright-cli` (**PASS**: `43/43` offline readiness, out-of-order multi-select strictly queued `#1/#2/#3` with `maxInFlight === 1`, live recovery past 2 injected HTTP `429`s, working «قائمة التنزيلات» from both landing and chapter reader, `0` mobile overflow, `0` console errors). `test:firestore-rules` **BLOCKED** locally (no Java); GitHub CI & Vercel Production **NOT RUN** in Studio.

---

## Prior Checkpoint — Complete 9-Feature UX, Mushaf Stability, Pedagogy & Cloud Sync V4 Upgrade (2026-12-04 — Historical)

1. **Mushaf Page-Turn Scroll Lock, Mushaf-Only Mode («عرض المصحف فقط»), App-Wide Zoom & Custom Ribbons (`QuranMushafFacsimilePage.tsx`, `PrintedMushafSpread.tsx`, `QuranMushafReader.tsx`, `MushafBookmarksPanel.tsx`, `App.tsx`, `AppearanceSelectorPanel.tsx`):**
   - **Fixed Page-Turn Upward Jump:** Replaced page-number React keys with stable spread slot keys (`spread-slot-${idx}`), preserved last measured page height + `aspect-[345/550]` + `overflowAnchor: 'none'` during async SVG coordinate loading, moved `page <= 2` `getBBox()` normalization to synchronous `useLayoutEffect`, and added synchronous viewport-Y delta lock (`lockedStageViewportTopRef`) so flipping pages keeps the Mushaf pinned at the exact same vertical level without jumping or resizing.
   - **True Distraction-Free Mushaf-Only Mode (`عرض المصحف فقط`):** Hid `PrintedMushafSpread` inner chrome (`distractionFree={mushafOnlyMode}`) and exposed only `الفواصل` + `إنهاء عرض المصحف فقط` while preserving full Tafsir-on-ayah-click.
   - **App-Wide Zoom (`75%–150%`) & Custom Ribbons:** Added live zoom HUD pill (`data-testid="app-zoom-hud"`), native focal pinch protection (`visualViewport.scale`), top-of-sheet zoom presets in Appearance, and 1-tap custom ribbon presets (`ورد التراويح`, `ختمة رمضان`, `مراجعة المتشابهات`, etc.) with color picker, rename, delete, and Cloud Sync V4 HLC tombstones.
2. **Co-Located Audio Range/Repeat, Hierarchical Stop Consolidation Plans & Rebuilt Cumulative Studio (`MemorizationSessionView.tsx`, `QuranLibraryView.tsx`, `planConsolidationEngine.ts`, `planningEngine.ts`, `planLifecycle.ts`, `PlanningEngineWizard.tsx`, `CumulativeMemorizationStudio.tsx`):**
   - **Co-Located Audio Range & Repeat:** Unified Reciter, Speed, Single-Ayah Repeat, Segment Start/End (`من / إلى`), Segment Repeat, and Play right inside the bottom playback bar (`aria-label="إعدادات الصوت والمقطع الصوتي"`) in `MemorizationSessionView` and added inline `تشغيل الآن` inside `QuranLibraryView`'s segment popover.
   - **Hierarchical Stop Consolidation (`hierarchical_stop`):** Added boundary-clean Rub'/Surah slicing (`sliceRangeAtConsolidationBoundaries`), deferred short-page near-past recitation, Page 1 -> Pages 1–2 ladder, and dedicated non-memorization consolidation days (`isConsolidationDay: true`) reciting the full Rub' before starting the next Rub', then Two-Rub's (Half-Hizb), Hizb, Juz, and Full Surah, round-tripping losslessly via `CompactEnginePlanV4`.
   - **Rebuilt Interactive Cumulative Studio:** Embedded the live Quranic ayah(s) of the current step (single ayah or connected link passage) directly inside `cumulative-guided-step` with 1-tap recall word concealment, 4 visual plain-Arabic method formula cards, and 1-tap linked playback.
3. **Seerah Audio Download Queue, Multi-Select Batch Downloads & Synced Ruqyah Favorites (`seerahAudioDownloadManager.ts`, `SeerahAudioDownloadsModal.tsx`, `seerahAudioNarratorService.ts`, `SeerahBookLanding.tsx`, `SeerahCharacterViews.tsx`, `SeerahAudioPlayerBar.tsx`, `SeerahView.tsx`, `ruqyahFavoritesService.ts`, `RuqyahView.tsx`, `syncTombstoneRegistry.ts`, `auxiliaryDomainsSchema.ts`, `storageService.ts`):**
   - **Seerah Audio Queue & Batch Multi-Select:** Built `SeerahAudioDownloadManager` + `SeerahAudioDownloadsModal` showing active/queued/completed offline items with pause/resume/cancel/delete, multi-select batch download directly on both `SeerahBookLanding` (chapters) and `SeerahCharacterDirectory` (characters) without entering each item, and `isSeerahAutoCacheOnPlayEnabled` auto-download on online play with an explicit toggle (`التحميل التلقائي عند التشغيل`).
   - **Synced Ruqyah Shar'iyyah Favorites:** Added per-item Heart favorite toggle + `المفضلة (N)` category filter + continuous Quranic playback in `RuqyahView`, fully integrated into `AUXILIARY_SCOPED_KEYS`, `SyncTombstoneDomain` (`'ruqyahFavorites'`), and `AuxiliaryDomainSnapshotV1` (`AccountCloudBundleV4` anti-resurrection merge).
4. **Verification:** `npm run lint` (`0` errors), `npm run smoke:api-imports` (**PASS**), `npm test` (`81` suites, **`943 PASSED | 0 FAILED`**), `vite build` + `smoke-server.mjs` (**PASS**, `0` chunks > 500 kB), and Playwright E2E across all touched Desktop & Mobile specs (**PASS**).

---

## Prior Checkpoint — Zero Head-of-Line Cloud Sync Blocking, Canonical Firebase Guard & E2E/CI Reconciliation (2026-12-02 — Historical)

1. **Root-Cause Elimination of Cloud Sync Stalls & Head-of-Line (HoL) Blocking (`src/services/auxiliaryDomainsSchema.ts`, `src/services/auxiliaryCloudSyncService.ts`, `src/services/indexedDbSyncJournal.ts`, `src/services/localSyncOutbox.ts`, `src/services/remoteInboxProjector.ts`, `src/services/cloudSyncCoordinator.ts`, `src/services/revisionedRemoteMutation.ts`, `src/services/accountCloudBundleService.ts`):**
   - **Fixed Invalid/Oversize Auxiliary JSON Poisoning (`STORE_EVENTS`):** Replaced raw `.slice(0, 48_000)` string truncation with valid-JSON structural pruners across `parsed.days` (`${category}:${itemId}` Adhkar counters), `khatmas`, and `lessonsBySeries` (`<= 120,000` chars), validated `isValidAuxiliaryDomainSnapshot` prior to enqueueing, and aligned `enginePlans` / `syncMeta` (`auxiliaryDomainsV1`, `accountCloudVaultV4`) byte caps at `450,000` bytes.
   - **Zero HoL Blocking in Local Write-Ahead Journal (`STORE_EVENTS`):** Added `quarantineUnprojectableHeadEvents` + `healUnprojectableJournalHead` so any malformed historical head event is marked `projectionRequired: false` (and removed from `STORE_OUTBOX`) instead of freezing subsequent valid events or live user saves.
   - **Zero HoL Blocking in Local Delivery Outbox (`STORE_OUTBOX`):** Added `coalesceSupersededSnapshotOutbox` collapsing older queued full-snapshot `upsert` mutations for the same `(collection, documentId)` down to the newest snapshot, and routed verified-auth `permission-denied` single legacy envelopes to `AccountCloudBundleV4` supersession once Firestore Vault V4 durability is confirmed.
   - **Zero HoL Blocking in Remote Event Import & Projection (`STORE_REMOTE_INBOX`):** Added `importRemoteEventsNonBlocking` fallback so a single legacy `schemaVersion: 1` event or sequence gap in Firestore `users/{uid}/events` never freezes `remoteCursor`, and added `{ continueOnBlocked: true }` + `quarantineBlockedRemoteInboxEvent` in `projectRemoteInboxBatch` so one blocked event is archived into `STORE_PROJECTION_CONFLICTS` while all subsequent events for independent collections apply immediately.
2. **Canonical Firebase Project & Database Guard (`src/lib/firebase.ts`, `api/firebase-init.ts`, `GEMINI.md`, `docs/agent-handoffs/LATEST-GOOGLE-STUDIO.md`):**
   - Added `getFirebaseBindingDiagnostic()` and locked `/__/firebase/init.json` to `wird-quran-app` + `(default)` Firestore database so Google AI Studio's built-in Firebase Applet sandbox cannot silently redirect or drift from Vercel Production.
   - Authored explicit Google AI Studio guardrails in `GEMINI.md` and `docs/agent-handoffs/LATEST-GOOGLE-STUDIO.md` covering canonical `wird-quran-app` binding, mandatory 3-layer Cloud Sync V4 updates, Zero-HoL invariants, `runAllTests.ts` registration, and Playwright `e2e/*.spec.ts` parity.
3. **Unified 80-Suite Test Runner & Playwright E2E Compact-Toolbar Alignment (`src/tests/runAllTests.ts`, `src/tests/*.test.ts`, `src/components/**`, `e2e/*.spec.ts`):**
   - Registered all 4 standalone suites (`mushafPaperCurlEngine.test.ts`, `tasbihAutoCounter.test.ts`, `adhkarOrderingAndCumulative.test.ts`, `toolbarMenuState.test.ts`) into `src/tests/runAllTests.ts` (`80` suites, `890 PASSED | 0 FAILED` including 6 new Zero-HoL & Firebase-drift regression assertions in `cloudSyncAdditionsAndDeletions.test.ts`).
   - Restored `min-h-11` (`44px`) touch targets, 1-tap `الصفحة المطبوعة` / `النص المرن` switcher, immediate `audioAyahs` fallback in Printed Mushaf (`printedAyahsByPage[page] || ayahs`), `تفسير الآية الحالية` in session printed Mushaf, `role="region"` on Dashboard Khatma resume strip, and descriptive `aria-label`s across compact toolbars; aligned all 20 `e2e/*.spec.ts` suites (`183 passed, 3 skipped, 0 failed` across Desktop & Mobile Chromium, including mobile bottom-nav `'المصحف'` in `wird-navigation-tafsir.spec.ts`).
4. **Transitive Security Advisory Fix & Exact-Head CI Verification (`package.json`, `bun.lock`):**
   - Commit `63beebb31778c5d4a0d65482682965e8a07e7564` deployed `READY` on Vercel Production (`https://wird-app.vercel.app/` `200 OK`, `/__/firebase/init.json` -> `wird-quran-app`), while GitHub Actions `WIRD Quality Gate` run `46978705842` (`job 143813385758`, Step 7) flagged newly published upstream advisories in `websocket-driver@0.7.5` and `ws@8.22.1`. Commit `0382f00c92c2d52ef00d89d624908d13d8f97640` pinned `"websocket-driver": "0.8.3"` and `"ws": "8.23.1"` in `package.json` `overrides` (`bun@1.4.4 audit` `0` vulnerabilities; `WIRD Quality Gate` run `47030821826` passed Steps 1–20 incl. Java 21 Firestore Security Rules Emulator, and surfaced the final single mobile selector `'القرآن'` -> `'المصحف'` in `e2e/wird-navigation-tafsir.spec.ts:160`).

---

## Prior Checkpoint — App-Wide Compact Deduplicated Toolbars & Settings Cleanup (2026-11-29 — Historical)

Applied the same compact, uncluttered, dropdown-based toolbar pattern from the Mushaf header across all remaining application views to eliminate stacked banners, duplicate controls, and visual crowding:

1. **Shared Embedded Settings Primitive & Pure Helper (`src/components/shared/DisplaySettingsMenu.tsx`, `src/services/toolbarMenuState.ts`, `src/tests/toolbarMenuState.test.ts`):**
   - Exported reusable `DisplaySettingsPanelContent` so views embed display controls directly inside compact collapsible `إعدادات العرض` dropdowns instead of stacking a separate standalone card above content.
   - Added pure tested utilities (`toggleExclusiveToolbarMenu`, `formatCompactDisplaySummary`, `formatCompactCompletionText`) verified via `node:test` (`3/3` PASS).
2. **Reading & Worship Views (`src/components/library/QuranLibraryView.tsx`, `src/components/ruqyah/RuqyahView.tsx`, `src/components/adhkar/AdhkarView.tsx`):**
   - **`QuranLibraryView`:** Consolidated browse mode (`السور`/`الأجزاء`), Surah filter `<select>`, Reciter `<select>`, and collapsible `إعدادات العرض` into one compact `72px` toolbar (`data-testid="library-top-toolbar"`), and replaced stacked Surah-study controls with a single bar featuring `التلاوة` and `إعدادات العرض` dropdowns.
   - **`RuqyahView`:** Slimmed the hero banner, replaced the 3-row audio/filter/settings stack with a single compact `75px` toolbar (`data-testid="ruqyah-top-toolbar"`) combining progress, source filter `<select>`, Qari `<select>`, Play, and collapsible `إعدادات العرض` (preserving honest Quran-only audio disclosure inside the panel).
   - **`AdhkarView`:** Unified the focused category reader and favorites headers into a single compact toolbar (`data-testid="adhkar-reader-toolbar"`) with quick category `<select>`, progress badge, and collapsible `إعدادات العرض` panel (font size, display toggles, reset); replaced decorative `Sparkles` icons with `BookOpen`.
3. **Memorization, Revision, Progress & Plans Views (`src/components/tests/MemorizationTestsView.tsx`, `src/components/revision/RevisionCenterView.tsx`, `src/components/progress/ProgressAnalyticsView.tsx`, `src/components/plans/MemorizationPlansView.tsx`):**
   - **`MemorizationTestsView`:** Unified header + scope `<select>` + reset + collapsible `إعدادات العرض` on Row 1 and all 5 test modes unclipped on Row 2 (`READING_PAGE_WIDTH_CLASSES`, `data-testid="tests-top-toolbar"`, `157px` total).
   - **`RevisionCenterView`:** Embedded `DisplaySettingsPanelContent` directly behind an inline `إعدادات العرض` dropdown trigger in the top header (`data-testid="revision-top-toolbar"`).
   - **`ProgressAnalyticsView`:** Tucked Backup/Import/Export into a collapsible `النسخ الاحتياطي` dropdown in the header and unified the Interactive Visual Quran Map controls (604-page/30-Juz toggle, status `<select>`, and compact segmented zoom control) into a single horizontal bar (`data-testid="progress-map-toolbar"`).
   - **`MemorizationPlansView`:** Replaced `Sparkles` icon with `Target` and aligned top toolbar styling (`data-testid="plans-top-toolbar"`).
4. **Knowledge, Seerah, Video Series & Advisor Views (`src/components/seerah/SeerahBookLanding.tsx`, `src/components/seerah/SeerahChapterReader.tsx`, `src/components/series/VideoSeriesView.tsx`, `src/components/assistant/QuranAdvisorView.tsx`):**
   - **`SeerahBookLanding` & `SeerahChapterReader`:** Slimmed the Seerah hero, merged Search + Era `<select>` + `دليل الشخصيات (32)` into one single-row toolbar (`data-testid="seerah-top-toolbar"`), replaced `Sparkles` with `BookOpen`, and added a quick chapter `<select>` + collapsible `إعدادات العرض` dropdown in the chapter reader.
   - **`VideoSeriesView`:** Collapsed the tall hero, multi-series card grid, and duplicate Add button into one single compact `82px` top bar (`data-testid="series-top-toolbar"`) with series `<select>`, featured toggle, and `+ إضافة سلسلة` so the video player sits fully above the fold.
   - **`QuranAdvisorView`:** Compacted the header, removed raw internal model labels (`Gemini`), and tucked quick prompts into a collapsible `استشارات سريعة` dropdown inside the chat header.
5. **Local Verification (AI Studio Workspace, 2026-11-29):**
   - `npm test`: **PASS** (`861 PASSED | 0 FAILED`).
   - `npx --yes tsx --test src/tests/toolbarMenuState.test.ts`: **PASS** (`3/3`).
   - `compile_applet` & `lint_applet` (`tsc --noEmit` + Tanzil validation + 114 Surah split): **PASS** (`0` errors).
   - Live Headless Chromium Playwright CLI verification on `http://localhost:3000`: **PASS** across Desktop (`1440×900`) and Mobile (`390×844`) covering Library, Ruqyah, Tests, Revision, Progress, Series, Adhkar reader, Seerah, Plans, and Advisor (`0` horizontal overflow, `0` console/page errors, visual screenshot inspection confirmed clean above-the-fold layout and unclipped tabs). Quran corpus, `firestore.rules`, `bun.lock`, and Production sync flags **UNTOUCHED**.

---

## Prior Checkpoint — Compact Mushaf Controls, Scroll Preservation, Canonical Adhkar, Auto-Tasbih & Multi-Method Cumulative Memorization (2026-11-29 — Historical)

1. **Compact, Deduplicated Mushaf Top Settings Across All Views (`src/components/library/QuranMushafReader.tsx`, `src/components/library/PrintedMushafSpread.tsx`, `src/components/session/MemorizationSessionView.tsx`):**
   - Collapsed the stacked multi-row Mushaf top controls + standalone display settings card into a single compact toolbar (`data-testid="mushaf-top-toolbar"`, `68px` height on Desktop `1440×900`, `210px` on Mobile `390×844` with zero horizontal overflow) with 3 mutually exclusive collapsible dropdown panels (`التلاوة`, `الفواصل`, `الإعدادات`), compact Juz/Surah/page controls, and 1-tap play/pause.
   - Removed duplicate header Prev/Next buttons in `QuranMushafReader.tsx`, replaced duplicate 2-page Tafsir buttons in `PrintedMushafSpread.tsx` with a single compact `<select>`, and streamlined the Mushaf strip inside `MemorizationSessionView.tsx` with a `<select>` display-mode switcher.
2. **Scroll Position Preservation on Mushaf Page Turn (`src/components/library/QuranMushafReader.tsx`):**
   - Removed automatic `scrollIntoView` from `changePage` and `{ scrollToStage: true }` from bottom navigation buttons, and stabilized the `<main>` surface key with `min-h-[60vh]` so turning pages keeps the user's current `window.scrollY` instead of jumping to the top of the page.
3. **Canonical Ordering Across All Adhkar Categories (`src/data/adhkarData.ts`):**
   - Added `ADHKAR_CATEGORY_ORDER` and deterministic canonical sorting inside `getAdhkarItemsByCategory` per Hisn al-Muslim / standard specialized ordering — notably placing «تمام المائة» (`لا إله إلا الله وحده لا شريك له...`) immediately after `سبحان الله (33)`, `الحمد لله (33)`, `الله أكبر (33)` in «أذكار بعد الصلاة», and ordering Morning, Evening, Sleeping, Waking Up, Mosque/Prayer, Travel, Istighfar, and Distress canonically.
4. **Tablet/iPad Ergonomics & Interval Auto-Counter in Electronic Tasbih (`src/services/tasbihAutoCounter.ts`, `src/components/adhkar/CircularCountdownRing.tsx`, `src/components/adhkar/TasbihStudioPanel.tsx`):**
   - Added persistent thumb-edge alignment controls (`يمين` | `وسط` | `يسار`, `wird.tasbih.ergonomics.v1`) and a full-area tap-anywhere surface (`data-testid="tasbih-tap-surface"`, enabled by default) for comfortable one-handed operation on iPad and wide touchscreens.
   - Added an interval Auto-Counter (`العداد التلقائي`) with quick presets (`1، 1.5، 2، 3، 5، 10` sec), manual custom-seconds input supporting Arabic-Indic digits (`٠-٩`), Start/Stop toggle, live countdown arc & remaining seconds inside `LargeTasbihRing`, and optional auto-stop on target completion.
5. **Practical Multi-Method Cumulative Memorization Studio (`src/services/cumulativeLinkingService.ts`, `src/components/session/CumulativeMemorizationStudio.tsx`, `src/components/session/MemorizationSessionView.tsx`):**
   - Replaced the legacy checklist with a guided multi-method studio supporting 4 renowned memorization methods: `آية بآية (القاسم)`, `الربط الثلاثي (3×3)`, `تقسيم الوجه`, and `الحصون الخمسة`, featuring a single focused «خطوتك الآن» action card (`data-testid="cumulative-guided-step"`), grouped interactive ayah blocks, and method-aware linked audio playback (`getRecommendedLinkRange`).
6. **Local Verification (AI Studio Workspace, 2026-11-29):**
   - `npx tsx --test src/tests/tasbihAutoCounter.test.ts src/tests/adhkarOrderingAndCumulative.test.ts`: **PASS** (`10/10`).
   - `npm test`: **PASS** (`861 PASSED | 0 FAILED`).
   - `compile_applet` & `lint_applet` (`tsc --noEmit` + Tanzil validation + 114 Surah split): **PASS** (`0` errors).
   - Live Headless Chromium Playwright CLI verification on `http://localhost:3000`: **PASS** across Desktop (`1440×900`), Mobile (`390×844`), and iPad (`1024×768`) — verified compact Mushaf toolbar (`68px` desktop, `0` duplicate Prev/Next header buttons, dropdown panels), preserved scroll position (`beforeY: 320 -> afterNextY: 320 -> afterPrevY: 349`), canonical «أذكار بعد الصلاة» ordering (`takbirIdx: 5`, `tamamIdx: 6`), iPad right-thumb alignment + tap-anywhere + 1s Auto-Counter Start/Stop, and `3×3` / `الحصون الخمسة` cumulative studio flows with `0` console/page errors. Quran corpus, `firestore.rules`, `bun.lock`, and Production sync flags **UNTOUCHED**.

---

## Prior Checkpoint — Golden-Quran-Style Single-Leaf Paper Mushaf Curl & Touch Safety (2026-11-28 — Historical)

0. **Planar Single-Leaf Paper Mushaf Curl & Touch-Safe Gestures Completed (`src/services/mushafPaperCurlEngine.ts`, `src/tests/mushafPaperCurlEngine.test.ts`, `src/components/library/MushafPaperFlipStage.tsx`, `src/components/library/PrintedMushafSpread.tsx`, `src/components/library/QuranMushafFacsimilePage.tsx`, `src/components/library/QuranMushafReader.tsx`, `src/services/mushafFacsimileService.ts`, `src/index.css`):**
   - **Root Causes Fixed:** (1) Previous `MushafPaperFlipStage` rotated/translated the entire 2-page spread wrapper so both pages moved together; (2) `QuranMushafReader.tsx` ran a legacy `onTouchStart/onTouchEnd` listener simultaneously in printed mode with reversed swipe direction and zero Y-axis scroll guard; (3) low touch dead-zone/flick thresholds caused accidental page flips on taps and scrolls; (4) per-frame SVG `filter: drop-shadow` slowed turn animations.
   - **Implementation:** Built a pure planar 2D fold geometry & touch gesture engine (`mushafPaperCurlEngine.ts`) with exact spine-anchor constraints, half-plane `clip-path: polygon(...)` split between revealed `under` page and rigid orientation-preserving `fold` verso page (zero text mirroring, zero opposite-page movement, GPU-composited `boxShadow` & crease lighting). Joined facing 2-page spreads seamlessly at the center spine, isolated Opposite-Page Tafsir outside `.mushaf-book-surface`, preloaded adjacent spread pages (`+1..+4`, `-1..-3`), disabled the conflicting `<main>` touch listener in printed mode, enforced strict touch axis-lock (`22px` dead-zone, `1.65` horizontal slope ratio, `72px` flick minimum, multi-touch rejection, global window pointer cleanup, and interruptible snap-back), and synced spread layout transitions on viewport resize.
   - **Local Verification (AI Studio Workspace, 2026-11-28):** `npx tsx --test src/tests/mushafPaperCurlEngine.test.ts` **PASS** (`10/10`); `npm test` **PASS** (`861 PASSED | 0 FAILED`); `compile_applet` & `lint_applet` (`tsc --noEmit` + Tanzil validation) **PASS**; live Chromium Playwright CLI verification on `http://localhost:3000` **PASS** across Desktop (`1440×900`: single-leaf mid-curl `baseTransform: "none"`, `3 – 4 -> 5 – 6 -> 3 – 4`, short-drag cancel, Opposite-Page Tafsir outside flip surface) and Mobile (`390×844`: 15px jitter tap, vertical scroll `dx=34/dy=-170`, and 44px short flick all stay on `الصفحة 3`; deliberate Left→Right swipe curls cleanly to `الصفحة 4` and Right→Left returns to `الصفحة 3`; `0` console/page errors). Quran corpus, `firestore.rules`, `bun.lock`, and Production sync flags **UNTOUCHED**.

1. **Four Targeted UX & Sync Improvements Completed (`adhkarProgressService.ts`, `TasbihStudioPanel.tsx`, `AdhkarView.tsx`, `syncTombstoneRegistry.ts`, `auxiliaryDomainsSchema.ts`, `api/youtube-playlist.ts`, `videoSeriesService.ts`, `VideoSeriesView.tsx`, `DailyVideoSuggestionCard.tsx`, `QuranLibraryView.tsx`, `QuranMushafReader.tsx`, `TafsirContentPane.tsx`):**
   - **Category-Isolated Adhkar Counters:** Keyed category counts by `${category}:${canonicalId}` (`getAdhkarCountKey` / `getAdhkarItemCount`) so counting or resetting a shared dhikr (e.g., Ayat Al-Kursi or Al-Ikhlas) in «أذكار الصباح» never increments or clears its counter in «أذكار المساء», «أذكار بعد الصلاة», or «أذكار النوم».
   - **Custom Tasbih Phrases + Cloud Sync V4:** Added `customTasbihPhrases` to `AdhkarProgressStore` with add/select/delete UI in `TasbihStudioPanel.tsx`, `'customTasbih'` HLC tombstone domain in `syncTombstoneRegistry.ts`, and bidirectional anti-resurrection merge in `auxiliaryDomainsSchema.ts` (`mergeAdhkarJson`).
   - **Compact Custom YouTube Playlists:** Stripped raw YouTube `media:description` in `api/youtube-playlist.ts` and `videoSeriesService.ts`, removed the boilerplate description input from the add-playlist sheet, and suppressed series/lesson descriptions for `sourceType === 'custom'` playlists in `VideoSeriesView.tsx` and `DailyVideoSuggestionCard.tsx`.
   - **Removed Gemini-like `Sparkles` Icons from Surahs View:** Replaced all `Sparkles` icons across `QuranLibraryView.tsx` (hero eyebrow + all 114 Surah cards + Surah study header + Ayah cards), `QuranMushafReader.tsx`, and `TafsirContentPane.tsx` with authentic `BookOpen` / `BookMarked` icons.
   - **Local Verification (AI Studio Workspace, 2026-11-28):** `npm test` (`76` suites) **PASS** (`861 PASSED | 0 FAILED`); `npm run smoke:api-imports` **PASS**; live Chromium Playwright CLI verification on `http://localhost:3000` **PASS** across all 4 user journeys (`0` console errors, `114` Surah cards with `0` `lucide-sparkles` SVGs); `compile_applet` & `lint_applet` verified in final check; `npm run test:firestore-rules` **BLOCKED** locally (`java` absent); Quran corpus, `firestore.rules`, `bun.lock`, and Production sync flags **UNTOUCHED**.

1. **Stale `/src/lib/firebase.ts` Export Error Fixed (`public/sw.js`, `src/main.tsx`, `src/components/shared/AppErrorBoundary.tsx`):**
   - **Root Cause:** `src/lib/firebase.ts` already exports `WIRD_GOOGLE_OAUTH_CLIENT_ID`, but `public/sw.js` cached same-origin Vite dev source paths (`/src/*`) cache-first whenever a Service Worker was registered on the preview origin, and `src/main.tsx` did not unregister leftover Service Workers in non-production mode; additionally, `AppErrorBoundary` did not trigger a guarded reload when a lazy route hit a stale ES module export `SyntaxError` while HMR is disabled.
   - **Fix:** Excluded `/src/`, `/node_modules/`, `/@*`, `.ts`, and `.tsx` from `public/sw.js` fetch interception; added dev-mode `navigator.serviceWorker.getRegistrations()` cleanup in `src/main.tsx`; added cooldown-guarded single reload recovery for stale module/chunk errors in `AppErrorBoundary.tsx`; restarted dev server cleanly.

1. **Restored Broken `origin/main` Build (`e2bf963f` Revert) & Hardened Google Sign-In (`api/firebase-init.ts`, `src/services/authService.ts`):**
   - **Root Cause:** Commit `e2bf963f` on `origin/main` accidentally deleted the 32 files added in `2a85d7a5` (including `auxiliaryCloudSyncService.ts`, `auxiliaryDomainsSchema.ts`, `src/fonts.css`, `MushafPaperFlipStage.tsx`, etc.) while leaving imports intact, causing GitHub Actions and Vercel deployment `dpl_141KW1A68QNc2KXCVkKriYYJKLRF` to fail.
   - **Fix:** Reverted `e2bf963f` cleanly on fast-forward history, ported direct Google Identity Services `signInWithCredential` (`src/services/authService.ts`), and made `api/firebase-init.ts` pure Node-ESM safe (`fs.readFileSync` without bare `.json` module import attributes), validated in `scripts/smoke-api-imports.mjs`.
2. **Bidirectional Additions + Deletions Sync via Hybrid Logical Clock Tombstones (`src/services/syncTombstoneRegistry.ts`, `src/services/accountCloudBundleService.ts`, `src/services/auxiliaryDomainsSchema.ts`):**
   - Built UID-scoped `SyncTombstoneLedgerV1` (`wird.sync.tombstones.v1`) tracking causal monotonic `upsertedAtMs` and `deletedAtMs` across all 15 user domains (`plans`, `enginePlans`, `portions`, `weakVerses`, `tests`, `readingKhatmas`, `khatmaPages`, `pageBookmarks`, `ribbons`, `adhkarFavorites`, `adhkarCounts`, `seerahChapters`, `customVideoSeries`, `watchedVideos`, `videoNotes`).
   - Automatic array snapshot diffing in `StorageService` (`savePlans`, `saveEnginePlans`, `saveUnifiedPortions`, `saveWeakVerses` — with atomic rollback protection in `applyJournalTransaction`) plus explicit hooks in `readingKhatmaService.ts` (including fixing last-khatma deletion), `adhkarProgressService.ts`, `seerahBookService.ts`, `videoSeriesService.ts`, `mushafRibbonBookmarksService.ts`, and `QuranMushafReader.tsx`.
   - Built `AccountCloudBundleV4` (`users/{uid}/syncMeta/accountCloudVaultV4`, 100% compatible with deployed `firestore.rules`) with lossless `CompactEnginePlanV4` schedule compression (`< 115 KB` guaranteed) and commutative/idempotent `mergeAccountCloudBundles` preventing resurrection of deleted items while preserving concurrent additions and supporting causal re-add restores.
3. **Real-Time Global Sync, Self-Healing Stuck Queue/Conflict Reconciliation & Instant UI Re-Hydration (`src/services/cloudSyncCoordinator.ts`, `src/services/indexedDbSyncJournal.ts`, `src/services/localSyncOutbox.ts`, `src/components/settings/SettingsView.tsx`, `src/App.tsx`, and views):**
   - Added live Firestore `onSnapshot` subscription on `users/{uid}/syncSystem/remoteReplication` and `onAuthStateChanged` + `notifyStorageScopeChanged` triggers on boot across all tabs.
   - Eliminated stuck/failed outbox, inbox, and conflict operations: woke backoff-delayed outbox items (`resetPendingBackoff`), bounded `AccountCloudBundleV4` strictly `< 120 KB` via `fitBundleForFirestoreVault`, stopped calling aborting `rebasePendingMutation` when `sequence <= cached.localSequence`, deferred oversize (`> 120 KB`) uncompacted `enginePlans`/`syncMeta` mutations to Vault V4 supersession, and added atomic `reconcileVaultConvergedState` + 1-click «حسم العمليات العالقة الآن» (`reconcileStuckOperations`) closing superseded pending mutations, blocked historical inbox events, and open conflicts (marking `status: 'resolved'`, `resolution: 'reconciled'` while preserving snapshot evidence) once `accountCloudVaultV4` is durably confirmed on Firestore.
   - Wired `wird:cloud-sync-applied` listeners across `App.tsx`, `QuranLibraryView`, `QuranMushafReader`, `RevisionCenterView`, `AdhkarView`, `SeerahView`, and `VideoSeriesView`.
4. **Personal Per-Account Cloud Sync Vault (`src/services/personalCloudSyncService.ts`, `src/components/settings/PersonalCloudVaultPanel.tsx`, `src/components/settings/SettingsView.tsx`):**
   - Added 3 user-owned personal cloud sync modes powered by the exact same `AccountCloudBundleV4` CRDT + Tombstone engine (syncing both additions and deletions):
     1. **Google Drive Personal AppData Vault (`drive.appdata`):** Private hidden `appDataFolder` on the user's own Google Drive (`wird-account-vault-v4.json`) with optional auto-sync on local mutations/deletions and zero access to personal Drive files.
     2. **Live Linked Cloud File (`iCloud Drive` / `OneDrive` / `Dropbox` / Universal Smart Merge):** Persistent `FileSystemFileHandle` 1-click bidirectional merge plus universal export/non-destructive merge for mobile browsers.
     3. **Instant Compressed Sync Capsule (`WIRD4Z:...`):** Gzip-compressed base64url peer-to-peer sync code between devices.
5. **Local Verification Executed (2026-11-28):**
   - `npm.cmd run lint` (`tsc --noEmit` + Tanzil validation + 114 Surah split): **PASS** (`0` errors)
   - `npm.cmd run smoke:api-imports` (all 7 API handlers incl. `api/firebase-init.ts` & `api/seerah-tts.ts`): **PASS**
   - `npm.cmd test` (`76` suites incl. `19/19` in `cloudSyncAdditionsAndDeletions.test.ts`): **PASS** (`852 PASSED | 0 FAILED`)
   - `$env:NODE_ENV='production'; npx.cmd vite build`: **PASS** (`2.67s`, `0` chunks > 500 kB)
   - `node scripts/smoke-server.mjs`: **PASS** (prod `4179` + dev `4180`)
   - Playwright E2E (`e2e/app-shell.spec.ts` + `e2e/settings-ux.spec.ts` on Desktop & Mobile Edge Chromium): **PASS** (`24 passed | 0 failed`)
   - Protected files (`completeQuranData.json`, `quran-simple-1.1.xml`, `tanzilReferenceData.json`, `docs/seerah/MASTER_DIRECTIVE.md`, `firestore.rules`, `bun.lock`): **PASS** (`0` bytes diff)

### Next Step
- Push `main` to `origin/main` (per owner workflow authorization) and verify exact-head GitHub Actions `WIRD Quality Gate` and Vercel Production deployment (`https://wird-app.vercel.app/`).

---

## Prior Checkpoint — Downloads & Cloud Sync Root-Cause Fix (2026-11-27 — Historical)

1. **Offline Quran & Ruqyah Audio Downloads Fixed (`api/quran-audio.ts`, `src/services/offlineQuranAudioLibrary.ts`, `src/components/settings/SettingsView.tsx`):**
   - **Root Cause:** `cdn.islamic.network` omits `Access-Control-Allow-Origin`, causing `fetch(..., { mode: 'cors' })` to fail 100% of the time in real browsers (`ar.ahmedajamy` also returns `application/octet-stream`).
   - **Fix:** Added strictly allowlisted same-origin proxy `GET /api/quran-audio?type=ayah&reciter=<approvedId>&ayah=<1..6236>` (immutable Edge CDN cache `s-maxage=31536000`, `Content-Type: audio/mpeg`, 8 MB bound, 15s timeout), transparent CORS-fallback in `OfflineQuranAudioLibrary` with zero mock-test regression, and visible `job.lastError` diagnostics in `SettingsView`.
2. **Full-App Offline Package & 604p Mushaf Download Hardened (`src/services/offlinePreparationService.ts`, `public/sw.js`, `src/services/mushafFacsimileService.ts`):**
   - **Root Cause:** `prepareWirdForOffline` and `getWirdOfflinePackageStatus` threw on first visit/hard refresh when `navigator.serviceWorker.controller` was `null` even though `registration.active` was ready; `downloadFullMushafForOffline` had no per-page retry across 604 SVGs.
   - **Fix:** Fall back to `registration.active` when `controller` is `null`; upgraded `fetchOfflineAssetWithRetry` (`public/sw.js`) and `downloadFullMushafForOffline` (`mushafFacsimileService.ts`) to 3-attempt retries with backoff.
3. **Cloud Sync Deadlock Fixed & `firestore.rules` Deployed (`src/services/cloudSyncCoordinator.ts`, Firebase `wird-quran-app`):**
   - **Root Cause 1:** `triggerSync()` flushed `syncMeta/auxiliaryDomainsV1` (`baseRevision: 0`) BEFORE pulling remote events, causing a permanent `REMOTE_REVISION_CONFLICT` + `blocked_pending_local` deadlock on any second device or fresh sign-in. Fixed by pulling remote state first when the local outbox is empty.
   - **Root Cause 2:** Repository `firestore.rules` had not been released to Production `wird-quran-app`. Deployed & verified compiled/released via `firebase deploy --only firestore:rules --project wird-quran-app` (authorized by owner).
4. **Same-Origin Google Sign-In (`src/lib/firebase.ts`, `vercel.json`, `public/sw.js`, `src/context/AuthContext.tsx`, `src/services/authService.ts`):**
   - Verified owner added `https://wird-app.vercel.app` & `https://wird-app.vercel.app/__/auth/handler` in Google Cloud Console OAuth 2.0 Web Client (`accounts.google.com/v3/signin/identifier` accepted with zero `redirect_uri_mismatch`).
   - Enabled same-origin `authDomain: 'wird-app.vercel.app'` on Production in `src/lib/firebase.ts` alongside `vercel.json` `/__/auth/:path*` proxy & `Cross-Origin-Opener-Policy: same-origin-allow-popups`, eliminating cross-site third-party storage partitioning failures on mobile/PWA/Chrome/Safari.
5. **Firebase SQL Connect (Data Connect) Setup, Repository & Live Emulator Verification (`.firebaserc`, `firebase.json`, `dataconnect/`, `src/lib/dataconnect/`, `src/lib/sqlConnectClient.ts`, `src/services/sqlConnectRepository.ts`, `src/tests/dataConnectSetup.test.ts`, `scripts/dataconnectEmulator.test.ts`):**
   - Linked local repository to canonical Firebase project `wird-quran-app` via `.firebaserc` and added `dataconnect` config + `auth` (`9099`) and `dataconnect` (`9399`) emulators to `firebase.json` (preserving `firestore.rules` untouched).
   - Authored normalized PostgreSQL relational schema (`dataconnect/schema/schema.gql` — `User`, `MemorizationPlan`, `MemorizationPortion`, `RevisionLog`, `WeakVerse`, `DailyActivityLog`, `AssessmentResult`; coordinates only, respecting the local Tanzil Quran text boundary), 18 `@auth(level: USER_EMAIL_VERIFIED)` queries/mutations scoped strictly to `auth.uid` (including transactional `RecordRevisionReview` and `AssignPortionToPlan`), and local-only `dataconnect/seed_data.gql`.
   - Built domain-typed `src/services/sqlConnectRepository.ts` (with `ExecuteQueryOptions` `fetchPolicy` forwarding and omitted optional query variables) and verified live against Firebase Auth + SQL Connect PostgreSQL emulators via `scripts/dataconnectEmulator.test.ts` (`7 PASSED | 0 FAILED`: unauthenticated/unverified denial, profile/plan/portion CRUD, atomic `RecordRevisionReview` `@transaction`, coordinate-only weak verse upsert/resolve, idempotent daily activity upsert, and cross-user isolation).
   - Verified `dataconnect:compile`, `dataconnect:sdk:generate` (zero changes to `package.json`/`bun.lock`), `tsc --noEmit`, `npm.cmd test` (`840 PASSED | 0 FAILED`), `vite build` (`3.26s`, `0` chunks > 500 kB), and `smoke:api-imports`. Production Cloud SQL deployment remains unexecuted pending explicit owner authorization (`docs/OWNER_ACTIONS.md`).

---

## Prior Checkpoint — Master App Overhaul (2026-11-26 — Historical / Merged into `main`)

Full phased plan and execution log: [`docs/MASTER_APP_OVERHAUL.md`](./MASTER_APP_OVERHAUL.md).

1. **Phase 1 — Quranic & Editorial Typography + Circle-Glyph Elimination (`37af33d0`):**
   - Diagnosed the mid-ayah black-ball/dotted-circle (`●◌`) artifact as a QPC-font mismatch (`UthmanicHafs1Ver18` lacks Tanzil `U+06DF` and combining pause marks). Switched `.font-quran` to `'Amiri Quran', 'Scheherazade New', 'Amiri', serif`, passed canonical coordinates to `QuranText`, and replaced `' ۞ '` separators with clean ayah brackets `﴿رقم﴾` without touching a single character of `completeQuranData.json` or `quran-simple-1.1.xml`.
2. **Phase 2 — Minimalist Geometric Brand, PWA Icons & ZERO AI Look (`bde6aaa8`):**
   - Replaced the legacy emblem with a clean minimalist geometric SVG logo across `WirdLogo.tsx`, `WirdAvatar.tsx`, `WirdPattern.tsx`, `favicon.svg`, `icon-192.png`, `icon-512.png`, and `apple-touch-icon.png`. Refined warm paper light mode (`#FAF6EE`) & restful deep dark mode (`#06120E`), eliminated card-in-card nesting, and removed all emojis from production `src/` (`0` hits verified).
3. **Phase 3 — Written & Audio Ruqyah Shar'iyyah Rebuild (`d99ab6be`):**
   - Separated Written Ruqyah cleanly into **القرآن الكريم** and **السنة النبوية الصحيحة** with sources/takhrij, repetition counters, and progress tracking. Added `MediaSession` lock-screen/background playback controls, ±10s seek, mute toggle, floating mini-player, and full offline audio session/category download via `offlineQuranAudioLibrary.ts` (`'ruqyah'` scope + reconnect auto-resume).
4. **Phase 4 — Gemini 2.5 Flash AI Assistant Upgrade (`871b74dd`):**
   - Connected `api/advisor.ts` and `server.ts` to **`gemini-2.5-flash`** (with `'gemini-2.0-flash'` and deterministic offline fallback; zero client-exposed keys), added deep Arabic intent classification (`classifyAdvisorIntent` / `detectAdvisorQueryIntent`), user-progress context, and UID-scoped persistent chat history (`wird.advisor.chat.v1` in `AUXILIARY_SCOPED_KEYS`).
5. **Phase 5 — Internal Runtime & 100% Offline-First Engine (`577a7fe7`):**
   - Created `src/services/runtimeCoordinator.ts` (hover/focus + idle route chunk prefetching, background Surah cache RAM trimming via `trimLoadedQuranCaches`, reconnect auto-resume for offline packages & audio downloads). Added exponential backoff retry in `cloudSyncCoordinator.ts`, included all `43` Seerah JSON files + PWA icons in `wird-precache-manifest.json` (`311` assets via `vite.config.ts`), and upgraded `public/sw.js` to 4-worker parallel resumable full-offline downloads.
6. **Phase 6 — Full Verification & E2E Stabilization (2026-11-26):**
   - **Untouched:** `docs/seerah/MASTER_DIRECTIVE.md` (LF SHA-256 `7a1e25cf...1472`), Quran corpus (`completeQuranData.json`, `quran-simple-1.1.xml`, `tanzilReferenceData.json`), `firestore.rules`, `bun.lock`, Vercel env vars, and Production sync flags (`VITE_WIRD_REVISIONED_SYNC_ENABLED`, `VITE_WIRD_REMOTE_PROJECTION_ENABLED`).
   - `npm.cmd run lint` (`tsc --noEmit` + Tanzil validation): **PASS** (`0` errors)
   - `node scripts/verify_seerah_content.mjs`: **PASS**
   - `npm.cmd run smoke:api-imports`: **PASS**
   - `npm.cmd test` (74 suites): **PASS** (`816 PASSED | 0 FAILED`)
   - `NODE_ENV=production vite build`: **PASS** (`3.07s`, `allAssets: 311` incl. `43` Seerah JSON files, `0` chunks > 500 kB)
   - `node scripts/smoke-server.mjs`: **PASS** (prod `4179` + dev `4180`)
   - Production `src/` emoji scan: **PASS** (`0` hits)
   - Playwright E2E on Edge Chromium Desktop (`1440×900`) & Mobile (`390×844`) across `app-shell`, `dashboard-ux`, `ruqyah-ux`, `ruqyah-audio`, `advisor-ux`, `seerah-book`, `settings-ux`: **PASS** (`50 passed | 0 failed`)
   - `npm run test:firestore-rules`: **NOT RUN** locally (`firestore.rules` untouched; executes in GitHub Actions CI).

### Next Step
- Merge `feat/master-app-overhaul-20261126` into `main`, push to `origin/main` (per explicit owner authorization «كمل وارفع على جيت هب main و انشر على فيرسل»), and verify GitHub Actions CI + Vercel Production deployment status on the exact pushed SHA.

---

## Prior Checkpoint — Complete Prophetic Seerah Digital Book & Character Storytelling (2026-11-25 — Historical / Merged into `main`)

1. **Authoritative Directive & Durable Research Repository (`docs/seerah/MASTER_DIRECTIVE.md` [unmodified, SHA-256 `7a1e25cf...1472`], `docs/seerah/EXECUTION_STATUS.md`, `research/`):**
   - **Phase 1:** Processed 100% of all 4 volumes of Imam Ibn Kathir's *Al-Sīra al-Nabawiyya* (`2,566 / 2,566` PDF pages tracked in `research/processing_checkpoints.json`: `2,475` verified matn pages + `91` classified non-matn apparatus pages), producing `source_manifest.json`, `90` major events + `120` sub-events, `32` personalities, `26` places, `22` classical sources, `50/50` verbatim Quranic passages (vs `src/data/completeQuranData.json`), `43/43` verbatim Hadiths (`100%` verified substrings inside Ibn Kathir), and `18` historical disputes.
   - **Phase 2:** Built `research/chronology/seerah_book_blueprint.json` (**6 Historical Eras → 12 Main Sections → 40 Chronological Chapters → 120 Narrative Scenes**) and `research/characters/character_journeys_blueprint.json` (**32 Personalities** bidirectionally linked).
2. **Complete Third-Person Arabic Narrative, Character Stories & 3-Pass Verification (`research/authored_chapters/`, `research/authored_characters/`, `public/data/seerah/`):**
   - **Phases 3–4:** Authored all **`40 / 40` chronological chapters (`53,280` words)** and all **`32 / 32` independent continuous character stories (`26,400` words)** = **`79,680` Arabic words** in fluent, accessible third-person narrative without fabricated dialogue/monologues.
   - **Phase 5:** Passed every chapter and character story through independent **Review A** (Historical Accuracy), **Review B** (Arabic Literary Quality), and **Review C** (Deterministic byte-for-byte Quran & Hadith verification via `scripts/phase5_quotation_verify_and_publish.py`: `52` Quran blocks + `43` Hadith blocks verified, `0` unverified `﴿ ﴾` in prose), transitioning all items to `Published` and emitting lazy-loaded static JSON under `public/data/seerah/`.
3. **Calm Digital Book UI, UID-Scoped Progress & Legacy Seerah Removal (`src/components/seerah/`, `src/services/seerahBookService.ts`, `src/services/storageService.ts`, `src/services/router.ts`, `public/sw.js`):**
   - Replaced `SeerahView.tsx` with `SeerahBookLanding.tsx`, `SeerahChapterReader.tsx`, and `SeerahCharacterViews.tsx` (`SeerahCharacterDirectory` + `SeerahCharacterProfile`) using pure `--wird-*` semantic CSS tokens (`0` legacy hexes) and hash deep-links (`#/seerah?chapter=`, `#/seerah?character=`, `#/seerah?view=characters`).
   - Registered `'wird.seerah.v2'` in `AUXILIARY_SCOPED_KEYS` for Guest & isolated Authenticated UID progress (mark/unmark read, last reading position, 4 font sizes), updated `public/sw.js` for Cache-First `/data/seerah/*.json`, and cleanly removed obsolete Seerah files (`seerahData.ts`, `seerahProgressService.ts`, `seerahEncyclopediaService.ts`, `SeerahEncyclopediaReader.tsx`, `public/data/seerah-encyclopedia/`, legacy tests) with `0` dangling references.
4. **Preserved Integrity & Local Verification Executed (2026-11-25):**
   - **Untouched:** `docs/seerah/MASTER_DIRECTIVE.md`, Quran corpus (`completeQuranData.json`, `src/data/sources/`), `firestore.rules`, `bun.lock`, Vercel env vars, and experimental sync flags (`VITE_WIRD_REVISIONED_SYNC_ENABLED`, `VITE_WIRD_REMOTE_PROJECTION_ENABLED`).
   - `node scripts/verify_seerah_content.mjs`: **PASS** (`6` eras, `12` sections, `40` chapters, `32` characters, `52` Quran + `43` Hadith verbatim quotes, 100% bidirectional links)
   - `npm.cmd run lint` (`tsc --noEmit`): **PASS** (`0` errors)
   - `npm.cmd test` (74 suites incl. `src/tests/seerahBookSystem.test.ts` + `designSystemV2.test.ts` + Tanzil validation): **PASS** (`814 PASSED | 0 FAILED`)
   - `npm.cmd run smoke:api-imports`: **PASS**
   - Production Vite build (`NODE_ENV=production` + `vite build`): **PASS** (`2.92s`, `SeerahView` `49.26 kB` / `10.39 kB` gzip, `index` `246.39 kB`, `0` chunks > 500 kB)
   - `node scripts/smoke-server.mjs`: **PASS** (production + dev Express servers)
   - Playwright E2E (`e2e/seerah-book.spec.ts` on Edge Chromium Desktop `1440×900` + Mobile `390×844`): **PASS** (`4 passed | 0 failed`, `22.4s`, `0` page errors, `0` horizontal overflow)
   - `npm run test:firestore-rules`: **NOT RUN** locally (`firestore.rules` untouched; executes in GitHub Actions CI).
   - GitHub CI / Vercel Preview / Vercel Production: **NOT EXECUTED** (branch stays local pending explicit owner push/PR authorization).

### Next Step
- Upon explicit owner authorization, push `feat/seerah-encyclopedia-ibn-kathir` to a GitHub Pull Request, inspect exact-head GitHub Actions `WIRD Quality Gate` (including Java Firestore Rules Emulator and full Playwright suite) and Vercel Preview, and confirm remaining owner items in `docs/OWNER_ACTIONS.md` before any merge to `main`.

---

## Prior Checkpoint — Full 4-Volume Ibn Kathir Prophetic Seerah Encyclopedia (2026-11-24 — Historical / Superseded by 2026-11-25 Complete Digital Book Transformation)

1. **Authoritative Directive & Live Execution Record (`docs/seerah/MASTER_DIRECTIVE.md`, `docs/seerah/EXECUTION_STATUS.md`):**
   - Inspected all 4 owner-supplied PDFs in gitignored `seerah-sources/` (`01_10169_compressed.pdf`..`04_10172_compressed.pdf`, 2,566 scanned pages with `0` embedded text characters) and benchmarked local Windows `ar-SA` OCR (rejected due to garbled religious text).
   - Applied `AGENTS.md` Open-Source-First policy: verified page-for-page alignment against **OpenITI** (`0774IbnKathir.Bidaya.Shamela0000930-ara6`, WorldCat `oclc/235980396`), strictly excluding the modern 1964 editor preface (`تقديم مصطفى عبد الواحد`) and retaining only Imam Ibn Kathir's authentic public-domain classical matn starting at `ذكر أخبار العرب` (Vol 1 p. 1), with explicit attribution and CC BY-NC-SA 4.0 non-commercial notice recorded in `docs/OWNER_ACTIONS.md` and `docs/engineering/OPEN_SOURCE_RESEARCH.md`.
2. **Offline-First Chunked Encyclopedia Corpus & Validator (`scripts/build-seerah-encyclopedia.py`, `scripts/validate-seerah-encyclopedia.mjs`, `public/data/seerah-encyclopedia/`):**
   - Generated 4 volumes (`2,475` printed pages, `567,856` words), `90` chronological sections (`toc.json`), `101` lazy reading chunks (`chunks/vol-*-chunk-*.json`, total `5.02 MB`, max `57.5 KB`/chunk), `4` Arabic-normalized full-text search indexes (`search/vol-*-search.json`, total `5.94 MB`), and `manifest.json` with `16` verified deep-links from WIRD's curated 16-chapter narrative (`src/data/seerahData.ts`).
   - Added pure-Node CI validator `scripts/validate-seerah-encyclopedia.mjs` verifying all 4 volumes, 2,475 pages, 90 sections, 101 chunks, 4 search indexes, 16 curated chapter links, and exclusion of the 1964 modern preface.
3. **Encyclopedia Service, UID Isolation & Service Worker Caching (`src/services/seerahEncyclopediaService.ts`, `src/services/storageService.ts`, `public/sw.js`):**
   - Registered `'wird.seerah.encyclopedia.v1'` in `AUXILIARY_SCOPED_KEYS` for per-UID isolation, guest-to-account migration, and clean reset.
   - Built lazy chunk/search loaders, diacritic-insensitive Arabic search (`normalizeArabicSearchQuery`, `searchSeerahEncyclopedia`), direct printed-page jumper (`findChunkIdForVolumePage`, `findSectionForVolumePage`), optional per-volume Cache API offline download (`cacheSeerahVolumeOffline`), and UID-scoped reading position, read sections, bookmarks with personal notes, font size, and focus mode.
   - Wired Cache-First caching for `/data/seerah-encyclopedia/*.json` under `wird-app-content-v1` in `public/sw.js` without bloating `wird-precache-manifest.json`.
4. **Upgraded Seerah Reader & Unified Bookmarks UI (`src/components/seerah/SeerahEncyclopediaReader.tsx`, `src/components/seerah/SeerahView.tsx`):**
   - Added 4-volume selector ribbon with per-volume progress, collapsible volume TOC with instant title filter, full-text search across all 2,475 pages, direct printed-page jump (`ج X · ص Y`), 4 font sizes + focus mode, poetry/Basmalah editorial formatting, per-page bookmarks + personal study notes, 1-click offline volume caching, deep-links from all 16 curated chapters into Ibn Kathir's Encyclopedia, and unified Bookmarks tab using pure `--wird-*` semantic CSS tokens (zero legacy hex leaks).
5. **Preserved Integrity & Local Verification Executed (2026-11-24):**
   - **Untouched:** Quran corpus (`completeQuranData.json`, `src/data/sources/`), `firestore.rules`, `bun.lock`, Vercel env vars, and experimental sync flags (`VITE_WIRD_REVISIONED_SYNC_ENABLED`, `VITE_WIRD_REMOTE_PROJECTION_ENABLED`).
   - `node scripts/validate-seerah-encyclopedia.mjs`: **PASS** (`4` volumes, `2,475` pages, `90` sections, `101` chunks, `4` search indexes, `16` curated links)
   - `npm.cmd run lint` (`tsc --noEmit`): **PASS** (`0` errors)
   - `npm.cmd test` (75 suites incl. new `src/tests/seerahEncyclopedia.test.ts` + `seerahSystem.test.ts` + `designSystemV2.test.ts`): **PASS** (`822 PASSED | 0 FAILED`)
   - `npm.cmd run smoke:api-imports`: **PASS**
   - Production Vite build (`NODE_ENV=production` + `vite build`): **PASS** (`2.82s`, `index` `245.92 kB`, `SeerahView` `162.65 kB` / `38.21 kB` gzip, 0 chunks > 500 kB)
   - `node scripts/smoke-server.mjs`: **PASS** (production + dev Express servers)
   - Playwright E2E (`e2e/seerah-encyclopedia.spec.ts` on Edge Chromium Desktop `1440×900` + Mobile `390×844`): **PASS** (`4 passed | 0 failed`, `35.6s`, zero `pageerror`, zero `overflowX`)
   - Legacy hex scan across `src/components/seerah/*.tsx`: **PASS** (`0` matches)
   - `npm run test:firestore-rules`: **NOT RUN** locally (`firestore.rules` untouched; runs in GitHub Actions CI).
   - GitHub CI / Vercel Preview / Vercel Production: **NOT EXECUTED** (branch stays local pending explicit owner push/PR authorization).

### Next Step
- Push `feat/seerah-encyclopedia-ibn-kathir` to a GitHub Pull Request upon owner authorization, inspect exact-head GitHub Actions `WIRD Quality Gate` (including Java Firestore Rules Emulator and full Playwright suite) and Vercel Preview, and confirm CC BY-NC-SA 4.0 non-commercial terms (`docs/OWNER_ACTIONS.md`) before any merge to `main`.

---

## Prior Checkpoint — Extensible Video Series Platform & Daily Suggestion (2026-11-23 — Historical)

1. **Extensible Multi-Series Catalog (`src/data/videoSeriesCatalog.ts`):**
   - Built a modular multi-series schema (`VideoSeriesDefinition`, `VideoLessonItem`, `VideoSeriesCategory`) seeded with the owner-requested YouTube playlist **`سلسلة بناء النفس المطمئنة` — م. علاء حامد** (`PLlciBs22ptiSJpZBg91Udlue8avJ7RtB5`), containing all **13 verified episodes** in exact playlist order with validated YouTube IDs, Arabic titles, topics, descriptions, and real durations (`16 ساعة و 15 دقيقة` total).
   - Added strict YouTube URL/ID validators (`isValidYouTubeVideoId`, `isValidYouTubePlaylistId`, `extractYouTubePlaylistId`) and privacy-enhanced embed helpers (`https://www.youtube-nocookie.com/embed/...`) that reject unsafe schemes, non-YouTube domains, and malformed IDs.
2. **UID-Scoped Progress, Daily Suggestion Engine & Multi-Series Store (`src/services/videoSeriesService.ts`, `src/services/storageService.ts`):**
   - Registered `'wird.video.series.v1'` in `AUXILIARY_SCOPED_KEYS` for automatic per-UID storage isolation, guest-to-account legacy import migration, and clean reset.
   - Implemented deterministic daily lesson recommendation (`getDailySuggestedLesson`) that pins the next unwatched lesson for the current local day, advances across days or after manual completion/skip (`advanceDailySuggestedLesson`), tracks per-lesson watch states (`unwatched` | `in_progress` | `completed`), stores personal lesson reflections (`videoNotes`), and supports registering/selecting/removing additional custom series and changing the featured Dashboard series (`setFeaturedSeries`).
3. **Read-Only SSRF-Safe YouTube Playlist Resolver (`api/youtube-playlist.ts`, `server.ts`, `scripts/smoke-api-imports.mjs`):**
   - Added `/api/youtube-playlist?list=<playlistId>` mounted in `server.ts` and validated in `scripts/smoke-api-imports.mjs`. Strictly validates `^[A-Za-z0-9_-]{10,64}$`, connects only to hardcoded `https://www.youtube.com` endpoints with timeouts and rate limiting, and returns HTTP `400` for invalid inputs.
4. **Dashboard Daily Suggestion Card & Full Multi-Series Workspace (`src/components/series/DailyVideoSuggestionCard.tsx`, `src/components/series/VideoSeriesView.tsx`, `src/components/dashboard/DashboardView.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/layout/Header.tsx`, `src/services/router.ts`, `src/App.tsx`):**
   - Integrated `DailyVideoSuggestionCard` (`#dashboard-daily-series`) onto the Dashboard with 16:9 thumbnail / inline `youtube-nocookie` player, one-click completion toggle (`تحديد كمكتمل`), next-lesson skip (`الدرس التالي`), progress bar, and direct deep-link (`#/series?series=<id>&video=<videoId>`) to the full series.
   - Built lazy-loaded `VideoSeriesView` (`#/series`) featuring multi-series shelf switching, full 13-episode searchable/filterable checklist (`الكل` / `لم يُشاهد` / `قيد المشاهدة` / `مكتمل`), inline player with prev/next lesson navigation, per-lesson personal notes, featured-on-dashboard toggle, and an «إضافة سلسلة جديدة» sheet to import any public YouTube playlist (via `/api/youtube-playlist` or manual entry).
   - Added `السلاسل المرئية` (`series`) to `Sidebar.tsx` (in `العبادة والمعرفة` above `الإعدادات`, preserving `Settings` as the final focusable item), `Header.tsx`, and `DashboardView.tsx` quick actions using pure WIRD semantic CSS tokens (zero legacy hex leaks).
5. **Preserved Integrity & Verification Executed (2026-11-23):**
   - **Untouched:** Quran corpus (`completeQuranData.json`, `src/data/sources/`), Hadith/Tafsir/Seerah/Adhkar/Ruqyah data, Firebase Auth & `firestore.rules`, Vercel env vars, and experimental sync flags (`VITE_WIRD_REVISIONED_SYNC_ENABLED`, `VITE_WIRD_REMOTE_PROJECTION_ENABLED`).
   - `npm test` (74 suites incl. new `src/tests/videoSeriesSystem.test.ts` + Tanzil validation + 114 Surah chunk split): **PASS** (`812 PASSED | 0 FAILED`)
   - `npm run smoke:api-imports` (incl. `api/youtube-playlist.ts`): **PASS**
   - Live API check on `http://127.0.0.1:3000/api/youtube-playlist`: **PASS** (HTTP `200`, `13` videos for valid playlist; HTTP `400` for `../evil`)
   - `lint_applet` (`tsc --noEmit`) & `compile_applet` (Vite production build): **PASS**
   - Legacy hex scan across `src/components/series`: **PASS** (`NO_LEGACY_HEX_FOUND`)
   - Headless Chromium visual & interaction verification (`1440x900` desktop Light/Dark + `390x844` mobile Dark on `http://127.0.0.1:3000`): **PASS** (`#dashboard-daily-series` visible, deep-link `#/series?series=bina-al-nafs-al-mutmainnah&video=HVNcSAD8xKs`, «إضافة سلسلة جديدة» sheet verified, `OVERFLOW_X: false`, `CONSOLE_ERRORS: []`, `PAGE_ERRORS: []`)
   - `npm run test:firestore-rules`: **BLOCKED** locally (`java` not installed in container).
   - GitHub CI / Vercel Preview / Vercel Production: **NOT EXECUTED** from this workspace.

### Next Step
- Sync verified AI Studio workspace changes onto a clean GitHub feature branch (`WIRD-APP`) and execute the full exact-head GitHub Actions Quality Gate (including Java Firestore Rules Emulator and Playwright E2E) plus Preview review before any authorized merge.

---

## Prior Checkpoint — Four-Variant Design Integration (2026-11-22)

1. **Centralized 2×2 Preference Engine (`src/services/themePreferences.ts`, `src/main.tsx`):**
   - Implemented two independent user preferences — **`design`: `'design-a' | 'design-b'`** (`التصميم A — الأندلسي التراثي` default, `التصميم B — العصري الهادئ`) and **`appearanceMode`: `'light' | 'dark'`** (`light` default) — producing **4 switchable combinations** (`schemaVersion: 3`, local keys `wird:ui-theme-prefs:v2` and `wird:ui-appearance-mode:v1`) without page reloads or cross-resetting.
   - Added lossless migration (`mapLegacyPresetToDesign`) from prior preset IDs (`emerald-editorial` / `mushaf-parchment` → `design-a`; `classic-midnight` → `design-b`), `getActiveVariantSummary()`, instant DOM attribute application (`data-wird-design`, `data-wird-theme`, `data-wird-mode`, `.dark`, `meta[name="theme-color"]`), and full `resetThemePreferences()` to `design-a` + `light`.
   - Wired authentic local reference preview PNGs and emblems under `/public/assets/aistudio/` (`screen__10__7bd02a79.png`, `screen__28__8cd915c9.png`, `screen__40__0ba4301f.png`, `screen__42__2f2353c4.png`, and emblems `screen__67__f2b24ad2.png`–`screen__70__6ddee078.png`).
2. **4-Variant Semantic CSS Token Cascade (`src/wird-identity.css`):**
   - Added explicit high-specificity rules (`:root[data-wird-design='design-a']`, `:root.dark[data-wird-design='design-a']`, `:root[data-wird-design='design-b']`, `:root.dark[data-wird-design='design-b']`) covering backgrounds, surfaces, muted panels, primary/accent inks, hairlines, `--wird-sidebar-bg`, `--wird-mushaf-paper`, and ambient shell gradients (`#FFF9EC`/`#041610` for Design A Light/Dark; `#F9FBFA`/`#08121E` for Design B Light/Dark).
3. **Reference-Backed Appearance Selector & Unified Collapsible Navigation (`src/components/ui/AppearanceSelectorPanel.tsx`, `src/components/ui/ThemeCustomizerSheet.tsx`, `src/components/settings/SettingsView.tsx`, `src/components/layout/Header.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/auth/AuthScreen.tsx`, `src/components/brand/BrandDesignShowcase.tsx`, `src/App.tsx`):**
   - Built `AppearanceSelectorPanel` (`layout="sheet" | "settings"`) with active combination summary banner, Light/Dark selector, Design A/B selector with authentic preview cards + color swatches, 4-tile live variant gallery (in `SettingsView`), density/corner controls, and Restore Defaults.
   - Exposed the selector inside both **`SettingsView` (`#settings-appearance-section`)** and **`ThemeCustomizerSheet`** (header trigger showing active `A`/`B` design badge), kept the unified collapsible right sidebar (`Ctrl+B`/`Cmd+B`) across both Design A & B, and added a compact A/B + Light/Dark quick switcher in `AuthScreen.tsx`.
4. **Global Semantic Token & Dark-Mode Contrast Harmonization (`18+` shared/feature components + `DashboardView.tsx` + `src/tests/designSystemV2.test.ts`):**
   - Eliminated legacy hardcoded palette hexes (`#0B132B`, `#111F36`, `#1C4E46`, `#1E4A47`, `#0E192D`, `#152642`, `#162744`) across views/shared primitives (`grep` confirms zero leaks outside intentional `src/components/brand/`, `QuranMushafFacsimilePage.tsx`, and `QuranTypographyLab.tsx`).
   - Fixed dark-mode text/icon contrast across 15 components by pairing `text-[var(--wird-primary)]` with `dark:text-[var(--wird-accent)]`.
   - Tightened `DashboardView.tsx` welcome hero padding for compact above-the-fold layout and updated `src/tests/designSystemV2.test.ts` for all 4 design × appearance contracts.
5. **Preserved Integrity & Verification Executed (2026-11-22):**
   - **Untouched:** Quran corpus (`completeQuranData.json`, `src/data/sources/`), Hadith/Tafsir/Seerah/Ruqyah data, Firebase Auth & `firestore.rules`, Vercel env vars, and experimental sync flags (`VITE_WIRD_REVISIONED_SYNC_ENABLED`, `VITE_WIRD_REMOTE_PROJECTION_ENABLED`).
   - `npm test` (73 suites incl. `designSystemV2.test.ts` + Tanzil validation + 114 Surah chunk split): **PASS** (`806 PASSED | 0 FAILED`)
   - `npm run smoke:api-imports`: **PASS**
   - `lint_applet` (`tsc --noEmit`) & `compile_applet` (Vite production build): verified in final build check.
   - Headless Chromium visual verification (desktop `1440x900` + mobile `390x844` via `playwright` on port `3000`): **PASS** — verified exact computed RGB backgrounds across all 4 combinations (`rgb(255, 249, 236)`, `rgb(4, 22, 16)`, `rgb(249, 251, 250)`, `rgb(8, 18, 30)`), zero horizontal overflow (`overflow: false`), `0` console/page errors, and crisp dark-mode text contrast in both `Design A Dark` and `Design B Dark`.
   - `npm run test:firestore-rules`: **BLOCKED** locally (`java` not installed in container).
   - GitHub CI / Vercel Preview / Vercel Production: **NOT EXECUTED** from this workspace.

---

## Prior Checkpoint — Full Platform Transformation (2026-11-20)

The owner authorized a full phased platform transformation covering visual identity & design system, unified architecture, Quran/memorization/revision excellence, Adhkar & Duas with audio, a complete chronological sourced Prophetic Seerah experience, offline-first hardening, and bidirectional multi-device synchronization including safe tombstones/deletions.

### Completed in this checkpoint — Stage A + Phases 1 through 8 (100% of Local Master Transformation)
1. **Full Repository & API Audit Completed:** Mapped all 41 components, 80+ service/test modules, 5 API handlers (`/api/advisor`, `/api/tafsir`, `/api/ruqyah`, `/api/quran-audio`, `/api/hadith-references`), `firestore.rules`, `public/sw.js`, `vite.config.ts`, and external providers (`Quran Foundation API v4`, `AlAdhan API`, `OpenDua / Seen-Arabic / rn0x Adhkar`, `Sunnah.com API`, `Ihsan Seerah API`, `SeerahBook`, `Dorar`).
2. **Phase 1 Code Fixes Implemented:**
   - `index.html` & `public/manifest.json`: Aligned `theme-color` (`#1C4E46`) and body background/text colors with `wird-identity.css` tokens to eliminate initial-paint palette mismatch; strengthened `src/tests/pwaIntegration.test.ts` to enforce `index.html` ↔ `manifest.json` `theme_color` parity.
   - `src/components/dashboard/DashboardView.tsx`: Removed duplicate Multi-Khatma section above the Welcome Banner.
   - `src/components/library/QuranLibraryView.tsx` & `src/components/library/ReadingKhatmaPanel.tsx`: Restored Hero Quran Header Banner + Search Bar to top hierarchy above `ReadingKhatmaPanel`; added **By Juz** (`QURAN_JUZ_STARTS`) and **By Surah** (`QURAN_PAGE_INDEX`) scope selectors to multi-khatma creation; wired inline `onQuickStartReadingKhatma` into `QuranMushafReader`.
   - `src/components/library/QuranMushafReader.tsx`: Derived `isTwoPageSpreadActive` reactively from `printedSpreadContext.isTwoPage` so single/double spread toggles immediately update Prev/Next & touch-swipe stepping; filtered spread/batch Undo (`تراجع`) so previously completed pages are never accidentally unmarked; added inline `بدء ختمة قراءة الآن` CTA when no active khatma exists.
   - `src/components/library/PrintedMushafSpread.tsx` & `src/components/session/MemorizationSessionView.tsx` & `src/index.css`: Decoupled `onTafsirAyahChange` from mutating `currentAyahIndex` in Printed Mushaf session mode; preserved active memorization highlight when `autoOpenTafsirOnSelect` is false; added light/dark CSS contrast rules for `[data-session-ayah='true']`; persisted `confirmFinalSegmentMastery` synchronously via `saveCumulativeSessionProgress` before `finalizeSessionCompletion()`; scoped `awaitingFinalConfirm` reset cleanly to `currentAyahIndex`.
   - `server.ts` & `src/services/authService.ts`: Switched `/api/advisor/chat` to `ai.models.generateContent` with bounded history context; removed `auth/popup-closed-by-user` and `auth/cancelled-popup-request` from `signInWithRedirect` fallback so voluntary popup closes stay cleanly in-app.
   - `src/tests/sessionStudyUi.test.ts`: Added Phase 1 regression assertions covering all core fixes above.
3. **Phase 2 Visual Identity, Scalable Vector Emblem, Semantic Design Tokens & Navigation Implemented:**
   - `public/favicon.svg`, `src/components/brand/WirdLogo.tsx`, `src/components/brand/WirdAvatar.tsx`: Replaced the embedded raster JPEG wrapper with a pure, self-contained **Scalable Vector SVG Emblem (`WirdVectorEmblemSvg`)** featuring an 8-pointed Rub el Hizb (Khatam) geometric frame, Mihrab arch with crescent finial, and an illuminated open Mushaf on a traditional Rihal stand across 6 semantic variants (`primary`, `light`, `dark`, `gold`, `monochrome`, `simplified`), while retaining `OFFICIAL_BRAND_EMBLEM_URL` for optional `renderMode="raster"` compatibility.
   - `src/components/brand/WirdPattern.tsx`: Added `WirdMihrabArch` architectural vector illustration (Mihrab arch, suspended Mishkat lamp, and open Mushaf on Rihal) for hero headers and empty states.
   - `src/wird-identity.css`: Expanded semantic design tokens (`--wird-hero-gradient`, `--wird-accent-soft`, `--wird-ring`, `--wird-header-glass`), improved dark-mode muted text contrast (`#98adaa`), and added `.wird-hero-surface`, `.wird-section-badge`, `.wird-nav-indicator`, and `.wird-view-enter` (with `prefers-reduced-motion` guard).
   - `src/components/layout/Sidebar.tsx` & `src/components/layout/Header.tsx`: Added `المستشار القرآني` (`id: 'advisor'`) inside the `'المتابعة والمساندة'` group right before `'الإعدادات'` (preserving `'الإعدادات'` as the final focusable sidebar item for the mobile drawer `Shift+Tab` focus-trap contract), applied the RTL gold active indicator (`.wird-nav-indicator`), and added contextual section subtitles in `Header.tsx`.
   - `src/components/brand/BrandDesignShowcase.tsx` & `src/tests/pwaIntegration.test.ts`: Added the Vector Emblem & Architectural Mihrab gallery to the design showcase and added Phase 2 automated assertions to `pwaIntegration.test.ts`.
4. **Phase 3 Unified Data Architecture, Offline Audio in Mushaf/Library, UID-Scoped Khatmas/Bookmarks & Canonical Weak-Verse Verification Implemented:**
   - `src/services/storageService.ts` & `src/services/readingKhatmaService.ts`: Added `AUXILIARY_SCOPED_KEYS` (`wird.reading.khatma.v1`, `wird.reading.khatmas.v2`, `wird.quran.pageBookmarks.v1`, `wird.quran.lastPage.v1`, `wird.quran.lastReadingPosition.v1`) and `StorageService.resolveScopedKey(key)` so Reading Khatmas, Mushaf Bookmarks, and Last Reading Positions are isolated per authenticated UID (`user:<uid>`) and losslessly migrated on first-account `'import'`, while remaining backward-compatible with unscoped keys in `'legacy'` / `'guest'` mode.
   - `src/components/library/QuranMushafReader.tsx` & `src/components/library/QuranLibraryView.tsx`: Wired `offlineQuranAudioLibrary.resolvePlaybackSource(approvedReciterId, globalAyah, fallbackUrl)` into Mushaf page/segment playback and Library ayah/segment playback with automatic `ObjectURL` revocation and sequence race guards, and passed licensed `cdn.islamic.network` URLs (`getLicensedAyahAudioUrl`) to `requestOfflineAudioCache`.
   - `src/components/revision/RevisionCenterView.tsx`: Prioritized verified local Quran corpus text (`loadAyahByCoordinate`) over manual user input when recording weak verses, and added live verified Quran text previews in both the Failed-Revision Rating modal and the Manual Weak-Verse modal.
   - `src/services/readingKhatmaService.test.ts` & `src/tests/pwaIntegration.test.ts`: Added automated unit and integration assertions for UID-scoped Reading Khatmas and Phase 3 offline audio/bookmark wiring.
5. **Phase 4 Complete Daily Adhkar & Duas System with Verified Audio Playback, Counter & Free Tasbih Implemented:**
   - `src/data/adhkarData.ts`: Created a verified, sourced, fully vocalized Daily Adhkar & Duas corpus across 8 categories (`morning`, `evening`, `after_prayer`, `sleeping`, `waking_up`, `quranic_duas`, `prophetic_duas`, `istighfar`) plus 5 Free Tasbih presets (`FREE_TASBIH_PRESETS`) and time-of-day category recommendation (`getRecommendedAdhkarCategoryForHour`).
   - `src/services/adhkarProgressService.ts` & `src/services/storageService.ts`: Implemented UID-scoped persistence (`wird.adhkar.progress.v1`) for daily item repetition counts, category completion summaries, favorite Adhkar, and the cumulative Free Tasbih counter.
   - `src/components/adhkar/AdhkarView.tsx`: Built the complete Daily Adhkar & Duas workspace resolving verified local Quran chunks (`loadSurahVerses`) and local-first offline audio playback (`offlineQuranAudioLibrary.resolvePlaybackSource`) for all Quranic Adhkar/Duas, interactive tap-to-count cards with auto-advance, search/favorites/audio filters, Free Tasbih counter, and cross-navigation to Ruqyah (`#/ruqyah`).
   - `src/components/layout/Sidebar.tsx`, `src/components/layout/Header.tsx`, `src/services/router.ts`, `src/App.tsx`, `src/components/dashboard/DashboardView.tsx`: Registered `'adhkar'` (`الأذكار والأدعية`) in navigation (before `'الإعدادات'`), routing, lazy-loaded chunks, and dashboard quick actions.
   - `src/tests/adhkarSystem.test.ts` & `src/tests/runAllTests.ts`: Added automated test suite verifying all 8 categories, Quranic coordinate bounds, UID-scoped counters/favorites/Tasbih, and offline audio integration.
6. **Phase 5 Complete Chronological Sourced Prophetic Seerah Experience Implemented:**
   - `src/data/seerahData.ts`: Created a versioned (`SEERAH_BOOK_VERSION = '1.0.0'`), chronological Prophetic Seerah book spanning 5 chronological parts (`SEERAH_PARTS`) and 16 doubly-linked narrative chapters (`SEERAH_CHAPTERS`) from pre-birth Makkah through birth, youth, revelation in Hira, public call & Abyssinia, Year of Sorrow & Isra/Mi'raj, Aqabah pledges, Hijrah, Madinah foundation, Badr, Uhud & Khandaq, Hudaybiyyah & letters to kings, Fath Makkah, Farewell Pilgrimage, passing to Al-Rafiq Al-A'la, and Shamail/character — with 17 claim-level records (`SEERAH_CLAIMS`), 7 public-domain classical sources (`SEERAH_SOURCES`), evidence grades (`ثابت بالصحيح` / `مشهور في السير` / `محل خلاف تاريخي`), and explicit uncertainty notes.
   - `src/services/seerahProgressService.ts` & `src/services/storageService.ts`: Implemented UID-scoped persistence (`wird.seerah.progress.v1`) for reading mode (`continuous` vs `study`), last reading position, completed chapters, and versioned scene bookmarks, completely isolated from Quran memorization/khatma statistics.
   - `src/components/seerah/SeerahView.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/layout/Header.tsx`, `src/services/router.ts`, `src/App.tsx`, `src/components/dashboard/DashboardView.tsx`: Built the lazy-loaded `#/seerah` continuous narrative book reader with pure-reading vs verification mode toggle, parts/timeline index, figures/places/sources directory, bookmarks tab, and optional end-of-chapter comprehension quiz.
   - `src/tests/seerahSystem.test.ts` & `src/tests/runAllTests.ts`: Added automated test suite verifying the 5-part / 16-chapter chain, claim/source/figure/place integrity, uncertainty notes, and UID-scoped progress/bookmarks.
7. **Phase 6 Offline-First Hardening & Prayer Times / Hijri Calendar / Qibla (AlAdhan Adapter) Implemented:**
   - `src/services/offlineQuranAudioLibrary.ts` & `src/services/offlineQuranAudioLibrary.test.ts`: Added per-job cross-tab exclusive worker locks (`wird-offline-audio-job-worker:${jobId}`), displaced generation cleanup on re-verification, and unindexed Cache Storage orphan key sweeping via `cache.keys()` during `reconcileLibrary()`.
   - `src/services/prayerTimesService.ts`, `src/services/prayerTimesService.test.ts`, `src/components/dashboard/DashboardView.tsx`: Built the AlAdhan API adapter (`fetchDailyPrayerSchedule`) with 4500ms timeout, `redirect: 'error'`, strict `HH:MM` sanitization, UID-scoped daily cache (`wird.prayer.cache.v1`), mathematical Great-Circle Qibla bearing calculation (`computeQiblaBearingDegrees`) to the Holy Kaaba (`21.422487° N, 39.826206° E`), offline Umm al-Qura Hijri date formatting (`formatLocalHijriDate`), next-prayer countdown (`getNextPrayerSummary`), and interactive Dashboard Prayer/Hijri/Qibla card across 8 city presets.
8. **Phase 7 Bidirectional Multi-Device Sync with Collection-Specific Tombstones, Anti-Resurrection & Weak-Verse Delta Convergence Implemented:**
   - `src/services/tombstoneReconciliationService.ts`, `src/services/syncConflictSafety.ts`, `src/services/tombstoneReconciliationService.test.ts`: Implemented `CollectionTombstoneRecordV2`, `reconcileRecordsWithTombstones` (clock-independent revision comparison, anti-resurrection suppression when `revision <= deletedAtRevision`, explicit restore superseding tombstones at `revision > deletedAtRevision`, and fail-closed `concurrent_divergent_edit` conflict descriptors), `reconcileWeakVerseSnapshotsV2` (per-device mistake delta convergence + resolved-at-revision anti-resurrection), and `isSafeV2ReconcilablePayload` (while preserving fail-closed `containsUnsafeFullSnapshotProjection` for V1 full snapshots).
9. **Phase 8 + Release Readiness Fixes Verified (2026-11-20 — Draft PR `#404`):**
   - **Religious Content & Source Hardening:** Fixed Arabic typos (`عند الإيواء إلى الفراش` in `src/data/adhkarData.ts`, `كما خلّده` in `src/data/seerahData.ts`); verified and separated primary Badr consultation narrations (`صحيح البخاري 3952` for Al-Miqdad, `صحيح مسلم 1779` for Sa'd ibn Ubadah, `سيرة ابن هشام` for Sa'd ibn Mu'adh); separated Farewell Pilgrimage wordings (`صحيح مسلم 1218` verbatim «كتاب الله», `موطأ مالك` balagh «كتاب الله وسنة نبيه», `مسند أحمد 23489` for Tashriq equality wording — zero misattribution to Sahihayn); restricted `adhkar-kalimat-tammat` to `evening` (Muslim 2708/2709, Tirmidhi 3604, Ahmad 7898); added category-specific repetition targets (`getAdhkarRepeatTarget`: `3` in morning/evening/sleep, `1` in `after_prayer` per Abu Dawud 1523 & Nasai 1336, with note on Fajr/Maghrib overlap).
   - **Backward-Compatible ASCII Adhkar ID:** Normalized `adhkar-sleep-bismika-ربي-wadatu` → `adhkar-sleep-bismika-rabbi-wadatu` via `LEGACY_ADHKAR_ITEM_ID_ALIASES` in `src/services/adhkarProgressService.ts` (lossless migration for stored counts and favorites).
   - **Storage UX (`wird.prayer.cache.v1`):** Excluded automatic cache-only `CACHE_ONLY_AUXILIARY_KEYS` (`wird.prayer.cache.v1`) from `hasLegacyStorageData()` and `setStorageScope()`'s legacy-choice blocker while preserving full UID scoping, migration on real-data `'import'`, and cleanup in `resetAllData()`.
   - **Local Verification Executed (2026-11-20):**
     - `npm.cmd run test` (incl. `pretest` Tanzil Simple validation + 114 Surah chunk split across all 72 suites): **PASS** (`800 PASSED | 0 FAILED`)
     - `npm.cmd run lint` (`tsc --noEmit`): **PASS** (`0` errors)
     - `npm.cmd run smoke:api-imports`: **PASS**
     - Production Vite build (`NODE_ENV=production` + `vite build`): **PASS** (`3.27s`, 0 chunks > 500 kB, `dist/wird-precache-manifest.json` emitted)
     - `bun@1.4.4 install --frozen-lockfile`: **PASS** (`Checked 304 installs across 371 packages`)
     - `bun@1.4.4 audit --audit-level=high`: **PASS** (`No vulnerabilities found (checked 360 packages)`)
     - Exact-head GitHub Actions `WIRD Quality Gate` (Firestore Rules Emulator + Desktop & Mobile Playwright E2E + server smoke): triggered on push to PR `#404`; previous commit `bcbf26fe` passed 100% in Run `44672654181`.
     - Production settings, sync flags, `firestore.rules`, `authService.ts`, Quran corpus, Vercel, and `main`: **UNTOUCHED**.

### Exact Next Action
- **Commit & Push `feat/platform-transformation-20261120` After Owner Approval & Run GitHub CI Quality Gate:**
  - Once the owner approves the staging manifest, stage and commit the reviewed changes on `feat/platform-transformation-20261120`, push to `origin` (`xm8eslam-stack/WIRD-APP`), inspect the exact-head GitHub Actions Quality Gate (including Firestore Rules Emulator with Java and Desktop/Mobile Playwright E2E), and review the Vercel Preview deployment before any authorized merge to `main`.

---

## Historical continuation note — Google AI Studio UX work (2026-11-18)

**Owner's latest instruction:** Google AI Studio is currently working on the comprehensive WIRD UX restructuring prompt. The user expects the AI Studio usage/quota limit may run out before the work is complete. When the user returns and says **"كمل" / "فكّرك" / asks to continue WIRD**, resume this exact work rather than starting a new feature track or asking the user to repeat the brief.

### What is in progress
- The user has submitted the previously prepared **WIRD | وِرد — MASTER UX RESTRUCTURING & QURAN EXPERIENCE PROMPT** to Google AI Studio.
- AI Studio is actively implementing/reviewing the requested UI/UX changes; completion is NOT yet confirmed.
- The prompt was based on a read-only review of the then-current GitHub `main` source, including the Mushaf reader/facsimile page, memorization session, plans, shared audio preferences, daily session selection, and plan lifecycle services.
- **Important:** AI Studio workspace may contain uncommitted changes that are not present on GitHub. Do not assume its workspace and `main` are synchronized. Inspect both before deciding what remains to be done.

### Confirmed UX/product decisions from the user's answers
1. **Printed Mushaf interpretation on desktop:** support both layouts — a sliding side panel beside the selected printed page, or temporarily replace the opposite page with tafsir and provide a clear return action. Remember the user's preferred layout per screen/context where practical.
2. **Default memorization-session ayah presentation:** continuous connected ayah display, clearly highlighting the current ayah and placing its controls close to it. Keep the printed Mushaf available as an alternate view; do not force a single-ayah card as the default.
3. **Reciter/audio preferences:** changing the reciter from the Mushaf, memorization session, or revision should synchronize the global reciter preference across the app. Synchronize global speed/repeat preferences where appropriate, BUT preserve exercise-/ayah-/session-specific repeat and playback settings; global preferences must not overwrite a deliberately configured local exercise.
4. **Multiple active memorization plans on Home:** one unified **"وردك اليوم"** view aggregating today's tasks from every active plan and revision queue. Each task must retain its source/plan identity, offer navigation to its plan/details, and never disappear merely because another plan is active. Avoid a clutter of separate plan cards.

### Full scope of the active UX brief
- Make the Qur'an experience coherent across reader, session, revision, tafsir, and audio controls.
- **Printed Mushaf:** desktop/tablet spread should show two facing pages together; on narrow mobile screens use a readable responsive fallback (normally one page at a time), not a cramped miniature spread. Keep page order, RTL direction, page navigation, and current-page state correct.
- **Tafsir:** allow interpretation of either page in the spread, with a clear way back to the same spread/page state. Reuse verified local Qur'an text and trusted tafsir sources; never substitute untrusted/generated scripture.
- **Memorization session:** reduce visual crowding and excessive nested boxes; make ayat the visual focus; group related controls; place previous/next navigation directly below the ayat/content they control rather than detached at the bottom of the screen. Preserve existing useful session functionality instead of rebuilding it needlessly.
- **Cumulative linking (الربط التراكمي):** make the workflow clearer and easier to operate, while preserving progress, correct ayah boundaries/order, and existing free-memorization/linking modes.
- **Audio:** unify the reciter selector across app surfaces and avoid divergent selectors/preferences. Preserve local session/exercise state where it is intentionally specific.
- **Plans and daily scheduling:** verify multiple active plans remain independent; Home aggregates today's tasks from all plans. Review late/missed sessions, early completion, rescheduling/rebalancing, light recovery days, revision, weak ayat, and cumulative linking. Reuse and improve existing `planLifecycle.ts` and `dailySessionSelection.ts` logic rather than replacing it without evidence/tests.
- **Visual system:** calm, polished, consistent Islamic product UI; responsive desktop/tablet/mobile; accessibility and touch targets; reduce unnecessary cards/containers and visual noise.
- **Quality:** add/update unit, integration, and Playwright coverage for the actual flows and responsive states. Do not remove existing tests to make the suite green.

### Resume procedure — do this before changing code
1. Ask no broad recap question. Start by checking the latest Google AI Studio workspace state if it is accessible, and inspect its diff/status/build/test output. Identify exactly what AI Studio completed, what is partially implemented, and what remains.
2. Re-fetch GitHub `main` HEAD and the current `docs/CONTINUE_HERE.md`; compare the repository state with the workspace. The last SHA recorded elsewhere in prior conversation may be stale.
3. If the AI Studio workspace is not accessible in this session, inspect the latest GitHub branches/PRs/commits and this note, then clearly distinguish confirmed repository changes from unverified AI Studio-only work. Do not pretend to see an unavailable workspace.
4. Continue from the first incomplete item in the UX scope above. Prioritize functional correctness and coherent responsive UI, not superficial restyling.
5. Run the relevant checks, record exact command/results and exact commit/PR SHA. Separate local checks, GitHub CI, Preview deployment, and real-device/live verification.
6. Update this file and `docs/DEVELOPMENT_ROADMAP.md` with completed items, remaining items, test evidence, blockers, and next action so another chat can resume without relying on chat history.

### Guardrails
- Do not overwrite or discard AI Studio workspace changes. Inspect and preserve them first.
- Do not assume changes are pushed to GitHub just because AI Studio reports implementation complete.
- Do not push directly to `main`; use a focused feature branch/PR and exact-head quality gates unless the user explicitly changes this instruction.
- Do not merge or deploy Production without explicit user approval. Preview testing may proceed only within the previously authorized scope and current deployment constraints.
- Do not modify production secrets, Firebase production data/rules, Vercel project settings, or the production sync flags `VITE_WIRD_REVISIONED_SYNC_ENABLED` / `VITE_WIRD_REMOTE_PROJECTION_ENABLED` without explicit approval.
- Preserve local-first/offline behavior, user data, verified Qur'an text, and trusted-source requirements.
- The user's expectation is that work continues autonomously as far as tools/access allow; do not stop merely to wait for a test that can be polled. If a tool/session/quota boundary prevents further work, leave a precise checkpoint here.

---

## Verified AI Studio workspace state — 2026-11-17

- **Deployment & GitHub status:** Workspace edits live in Google AI Studio only. **NOT committed/pushed to GitHub** and **NOT deployed to Vercel** (explicit owner directive; Vercel Production sync flags remain unchanged).
- **Canonical Firebase target verified (`firebase-applet-config.json`):** `projectId="wird-quran-app"`, `firestoreDatabaseId=""` (`(default)`), `authDomain="wird-quran-app.firebaseapp.com"`, `appId="1:741238306826:web:3db91a75a7b7dc5dae07f3"`.
- **Workspace fixes implemented (2026-11-16 + 2026-11-17):**
  - Build & PWA: `package.json` (`NODE_ENV=production vite build`), `src/main.tsx` (DOM-ready `/sw.js` registration), `public/sw.js` (non-blocking font precaching after shell precache).
  - Security & Backend narrowing: `api/advisor.ts` TypeScript `metrics` narrowing; `server.ts` Arabic rate-limit copy typo fix.
  - Client Services & Auth: `src/services/authService.ts` fixed `'کاربر'` -> `'مستخدم'` in null-user guards; `src/services/advisorService.ts` added `buildBoundedChatPayload()` (clamping long multi-turn histories cleanly under the 4,096-byte server payload cap) and `try/finally` `clearTimeout` cleanup on all 3 `fetch` calls.
  - UI & Reliability Fixes: `src/components/settings/SettingsView.tsx` wired `containsUnsafeFullSnapshotProjection()` into the sync conflict UI so `weakVerses`/`activityEvents` (and unsafe `syncMeta` transactions) fail closed with status guidance instead of exposing doomed replacement buttons; `src/components/assistant/QuranAdvisorView.tsx` added unmount guard for `checkStatus()`, `maxLength={500}` on chat input, and string-backed calculator input preventing `NaN يوماً` and using `604` pages for full Quran (`30` ajza); `src/components/plans/PlanningEngineWizard.tsx` guarded `paceQuantity` against `0`/`NaN` during typing/preview; `src/components/ruqyah/RuqyahView.tsx` tracked and cleaned up `autoAdvanceTimerRef` on re-trigger, category change, and unmount; `src/components/brand/BrandDesignShowcase.tsx` cleaned up `copyTimerRef`.
  - Regression & E2E Tests: added `buildBoundedChatPayload` 4KB wire-size check in `src/tests/geminiSecurity.test.ts`, null-user Arabic error assertion in `src/tests/firebaseAuth.test.ts`, calculator `NaN`/604-page E2E regression in `e2e/advisor-ux.spec.ts`, and earlier E2E selector/queue alignment across 6 spec files.
- **Executed local workspace checks (final state):**
  - `npx tsc --noEmit`: **PASS**
  - `npm test`: **PASS** (`733 PASSED | 0 FAILED`)
  - `npm run build`: **PASS** (`2.07s`, zero chunks > 500 kB, 9-asset shell manifest + 252 lazy assets, `/sw.js` active and non-`jsxDEV`)
  - `npm run mushaf:validate-coverage`: **PASS** (`604` Hafs/KFGQPC SVG pages, `6236` unique local ayahs mapped once)
  - `npm run smoke:api-imports` & `npm run smoke:server`: **PASS** (production + dev Express servers)
  - Desktop + Mobile Playwright (all 18 `e2e/*.spec.ts` files across batches): **PASS** (`164` passed, `2` intentionally skipped, `0` failed; includes offline shell reload, 252-asset offline preparation, and calculator `NaN` regression)
  - `npm run test:firestore-rules`: **BLOCKED** in AI Studio container (no Java runtime: `Could not spawn java -version`).
  - `npm run lint` + `compile_applet`: run as final build/lint verification pass.

## Immediate next actions

1. **Sync & commit workspace changes to GitHub feature branch/PR:** review the workspace diff, push to a dedicated feature branch (not directly to `main`), and run the full GitHub Quality Gate workflow (which provides Java for `test:firestore-rules` alongside Bun install/audit, unit tests, build, and Playwright).
2. **Firebase Console Authorized Domains:** if testing Google Sign-In inside Google AI Studio preview, add the active `ais-dev-*.run.app` preview origin to Firebase Console -> Authentication -> Settings -> Authorized domains for `wird-quran-app`.
3. **Production sync flags owner decision (`docs/OWNER_ACTIONS.md`):** confirm whether to disable `VITE_WIRD_REVISIONED_SYNC_ENABLED` and `VITE_WIRD_REMOTE_PROJECTION_ENABLED` in Vercel Production until sync release gates complete.
4. **Pending codebase tracks (unchanged from 2026-11-14 queue):**
   - Reconcile `#374` hygiene PR cleanly onto current `main` (without its stale lockfile or obsolete README).
   - Offline audio `#366`/`#368`: unify store, cross-tab lock, orphan cleanup, quota recovery, restart/isolation gates.
   - Security review on `#364` Advisor, generated Juz-boundary verification on `#369`/`#370`, and IndexedDB chunked archive integration on `#367`/`#371`.
   - Full stale-doc audit across `docs/`.

---

## Historical snapshot — 2026-11-14 GitHub/Vercel checkpoint (not re-fetched in Studio)

- PR #372 Bun CI migration: MERGED at `f264e4bdea7496090f60940e9e8db03e2fb15696`; exact tested head `950640ea78d29e87d426a89d8887c15e4de2abac`; Quality Gate run `43391729769` SUCCESS. Bun frozen install, audit, automated tests, API imports, Quran audio byte-range, Firestore Emulator, TypeScript, production build, server smoke, Chromium install, and desktop/mobile Playwright all passed. The optional 604 Mushaf coordinate-map step was SKIPPED.
- Vercel Production deployment `dpl_7UMxgj7wPatYfKKXVhTCgijomcfe` READY on exact main SHA `f264e4bdea7496090f60940e9e8db03e2fb15696`; production alias `https://wird-app.vercel.app/` assigned.
- PR #374 remains OPEN / DRAFT / HOLD at head `6673bb149a2ffa58177c35b9f68c76423dfb2a0b`, based on stale main `8e98aa350c999b2252cc8e3b5d2a8c6d0264b86b`; do not merge.
- Live Production Ruqyah route/audio remained NOT VERIFIED.
- Latest application-code merge at that snapshot was `d265bdf37e9410ad6cd99273bb595526dce63b50` (Ruqyah).
- Documentation policy: PASS. PR #363 merged; `DOCUMENTATION_OPERATING_STANDARD.md`, `AGENTS.md`, `GEMINI.md`, and root `README.md` are on main.
- PR #373 exact-head CI: PASS. Run `43634212804`, job `132567343695`, exact PR head `c42286fa6a5a85bba414a45383a56bd7a00f0cc2` (711 passed / 0 failed; Playwright 160 passed).
- Previous read-only Vercel inventory reported both sync flags `VITE_WIRD_REVISIONED_SYNC_ENABLED=true` and `VITE_WIRD_REMOTE_PROJECTION_ENABLED=true`. No changes authorized or made.

## Open PR inventory — refreshed after #373 merge (2026-11-14; re-fetch before action)

All listed PRs were OPEN / DRAFT at refresh time. Re-fetch exact heads/checks before action.

| PR | Head SHA | Current handling |
|---:|---|---|
| #374 | `6673bb149a2ffa58177c35b9f68c76423dfb2a0b` | Hygiene; overlaps #372 package/lockfile; defer until reconciled |
| #372 | `950640ea78d29e87d426a89d8887c15e4de2abac` | Bun CI/lockfile candidate; MERGED at `f264e4b...` |
| #371 | `260df95c620cd534337e39d6707b044eb404139a` | Codec only; not integrated into persistence |
| #370 | `32bad0846b9f9a64b8ac1b78c292ea1f1c603e0c` | Session display settings |
| #369 | `3478ae22a200a817a240d8b28e532b01674427bf` | Multi-Surah/Juz/ranges; generated-index E2E outstanding |
| #368 | `d0ab926f37ea68a92c28e39796dd3d723e1dd7a8` | Offline audio; lifecycle/cross-tab gaps |
| #367 | `fd417faaa96a11920ef3a8e4f1038f567c36a731` | Interim payload cap only |
| #366 | `cade1b630bb429d6a4106de5bf12713df18f3491` | PWA/offline; reconcile with #368 |
| #365 | `adc1ef01b7a0c5eb7e280395520108c94788af5d` | Seerah prototype; outside focused scope pending owner decision |
| #364 | `2a98c6da77bd849811326696ab7075fe6c9c85b8` | Advisor/API security; full verification outstanding |
| #359 | `7d31af20fe9cdc69aee4855acaf02e278fbf8b70` | Legacy audio store; do not merge beside #368 |
| #358 | `4970b87d6ba712d3899093f4e8dd297bef17985e` | Legacy audio store; do not merge beside #368 |
| #2 | `9e6d7a119c26ca7f37e69c21dbf7b934b016ad0d` | Legacy; do not merge wholesale |

PR #363 and #373 are MERGED. PR #375 and #360 remain closed/superseded. #358/#359 are competing legacy audio stores; do not merge alongside #368.


## Historical snapshot — superseded by post-merge state

- PR #363 is based on current main and is not behind. It changes 46 documentation/instruction paths (no runtime source files), including a new root README; no runtime source files are in its changed-path list.
- The last inspectable GitHub Quality Gate success is run `43629972574`, job `132554211307`, on an earlier head; it does NOT certify the current docs head. No workflow run was returned for current head `086d92a522f2d795f4c96f6358342338a6de8e4c`; current GitHub Quality Gate is NOT VERIFIED. The 604 Mushaf coordinate-map check was SKIPPED in the earlier run.
- Earlier docs PR heads have had READY Previews, but deployment evidence never transfers to a later commit. Always re-fetch the Preview deployment and verify its source SHA against the current PR head.
- Vercel Production is READY: deployment `dpl_DKfbfqsBHqzS95CoTdYZCtPPPZwu`, source SHA exactly matches main `8e98aa350c999b2252cc8e3b5d2a8c6d0264b86b`, alias `https://wird-app.vercel.app/`.
- Project protection: password protection OFF; SSO protection ON for all non-custom domains. The custom production domain is `wird-app.vercel.app`.
- Vercel Hobby project uses Vite and Node 26.x. No Vercel settings or deployments were changed by this preparation.
- Root `README.md` and canonical docs exist on PR #363 only until it is merged; they are not yet available from main. Do not assume a new chat or Google AI Studio reading main can see them yet.
- No local checkout is exposed; no local tests are claimed. No runtime code, Firebase Rules/data, Vercel settings, secrets, sync flags, or Production deployment was changed.
- Vercel environment inventory (names/targets only): `ISLAMICAPI_API_KEY` and `GEMINI_API_KEY` have sensitive entries for Preview and Production; their values were not read and their validity was not tested. `VITE_WIRD_REVISIONED_SYNC_ENABLED=true` and `VITE_WIRD_REMOTE_PROJECTION_ENABLED=true` in Production. Do not change either flag or run sync-related Production actions without explicit owner authorization.
- Repository Firebase source/config expects project `wird-quran-app` and default Firestore database. Vercel's `VITE_FIREBASE_PROJECT_ID` is encrypted and was not decrypted; the deployed Firestore Rules release was not independently verified. Do not infer Rules deployment from Emulator success.

## Historical PR inventory — pre-merge snapshot

All 16 below were OPEN / DRAFT at the latest GitHub inventory. Re-fetch exact heads, base, changed paths and checks before action.

| PR | Head SHA | Handling |
|---:|---|---|
| #374 | `6673bb149a2ffa58177c35b9f68c76423dfb2a0b` | Hygiene; reconcile package/lockfile with #372 |
| #373 | `d93ede79b9f8ca093bd5a8a702a00b31d415c9ca` | Ruqyah lazy loading/restoration; gated pending exact-head evidence and live smoke |
| #372 | `950640ea78d29e87d426a89d8887c15e4de2abac` | Bun/CI repair candidate |
| #371 | `260df95c620cd534337e39d6707b044eb404139a` | Archive codec not integrated into persistence |
| #370 | `32bad0846b9f9a64b8ac1b78c292ea1f1c603e0c` | Session display settings |
| #369 | `3478ae22a200a817a240d8b28e532b01674427bf` | Multi-Surah/Juz/range; generated-index E2E outstanding |
| #368 | `d0ab926f37ea68a92c28e39796dd3d723e1dd7a8` | Unified offline audio; cross-tab/lifecycle gaps |
| #367 | `fd417faaa96a11920ef3a8e4f1038f567c36a731` | Payload cap only, not chunked archive |
| #366 | `cade1b630bb429d6a4106de5bf12713df18f3491` | PWA/offline shell; reconcile with #368 |
| #365 | `adc1ef01b7a0c5eb7e280395520108c94788af5d` | Seerah prototype; no publishable verified narrative |
| #364 | `2a98c6da77bd849811326696ab7075fe6c9c85b8` | Advisor/API security; full verification outstanding |
| #363 | MERGED at `fb8e57640db78545fc93ce3f482b7ab3a9f59ded` | Documentation standard integrated into main; exact-head CI run `43632493503` PASS; Mushaf coordinate check SKIPPED |
| #359 | `7d31af20fe9cdc69aee4855acaf02e278fbf8b70` | Legacy audio approach; do not merge beside #368 |
| #358 | `4970b87d6ba712d3899093f4e8dd297bef17985e` | Legacy audio approach; do not merge beside #368 |
| #2 | `9e6d7a119c26ca7f37e69c21dbf7b934b016ad0d` | Legacy broad PR; do not merge wholesale |


## Confirmed changed-path overlaps — serialize these PRs

- #374 overlaps #363 at `docs/engineering/README.md`; reconcile both patches before either is merged.
- #359 overlaps #363 at `docs/offline/OFFLINE_AUDIO_DOWNLOAD_PLAN.md`; preserve the #363 unified plan and reconcile any useful #359 detail explicitly.
- Legacy #2 overlaps #363 at `docs/DEVELOPMENT_CHECKPOINT.md` and `docs/engineering/FIRESTORE_SYNC_DESIGN.md`; do not merge #2 wholesale.
- #373, #372, #371, #370, #369, #368, #367, #366, #365, #364 and #358 have no changed-path overlap with the current #363 changed-file list. This is a path snapshot only; re-fetch before action.
