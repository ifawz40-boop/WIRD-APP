# WIRD — Engineering Work Log

> **Append-Only Canonical Work Log.** Do not use older entries in this file as current operational instructions. The live continuation queue is [`../CONTINUE_HERE.md`](../CONTINUE_HERE.md) and the current-state snapshot is [`./MASTER_PROJECT_STATE.md`](./MASTER_PROJECT_STATE.md). Append new entries at the bottom of this file in chronological order.

---

## 2026-11-12 to 2026-11-14 — Baseline Architecture, Sync Gate Audit & CI Dependency Parity

### Summary of changes
- Established canonical engineering documentation index (`docs/engineering/README.md`, `MASTER_PROJECT_STATE.md`, `RELEASE_CHECKLIST.md`, `ARCHITECTURE.md`, `DOCUMENTATION_OPERATING_STANDARD.md`).
- Audited GitHub `main` (`8e98aa350c999b2252cc8e3b5d2a8c6d0264b86b`), Vercel Production deployment (`dpl_DKfbfqsBHqzS95CoTdYZCtPPPZwu`), and open PR path matrices (`#363`–`#372`).
- Documented Engine Plans IndexedDB archive RFC (`docs/sync/ENGINE_PLANS_INDEXEDDB_ARCHIVE_RFC.md`), offline-first readiness matrix (`docs/offline/`), and Bun lockfile / CI parity requirements.

---

## 2026-11-28 — Planar Single-Leaf Paper Mushaf Curl, Touch-Safe Gestures & Category-Isolated Adhkar Counters

### Summary of changes
- **Planar Single-Leaf Paper Mushaf Curl (`src/services/mushafPaperCurlEngine.ts`, `src/components/library/MushafPaperFlipStage.tsx`, `src/components/library/PrintedMushafSpread.tsx`):**
  - Built planar 2D fold geometry & touch gesture engine with exact spine-anchor constraints, half-plane `clip-path: polygon(...)` split, GPU-composited `boxShadow` & crease lighting, and strict touch axis-lock (`22px` dead-zone, `1.65` horizontal slope ratio, `72px` flick minimum).
- **Targeted UX & Sync Improvements (`src/services/adhkarProgressService.ts`, `src/components/adhkar/TasbihStudioPanel.tsx`, `api/youtube-playlist.ts`, `src/components/library/QuranLibraryView.tsx`):**
  - Keyed category counts by `${category}:${canonicalId}` (`getAdhkarCountKey` / `getAdhkarItemCount`), added `customTasbihPhrases` with Cloud Sync V4 `'customTasbih'` HLC tombstones, stripped raw YouTube descriptions on custom playlists, and replaced `Sparkles` icons with `BookOpen` / `BookMarked`.
- **Service Worker Dev-Mode Guard (`public/sw.js`, `src/main.tsx`, `src/components/shared/AppErrorBoundary.tsx`):**
  - Excluded `/src/`, `/node_modules/`, `/@*`, `.ts`, and `.tsx` from `public/sw.js` interception and added dev-mode SW cleanup.

### Verification outcomes
- `npm test`: **PASS** (`76` suites, `861 PASSED | 0 FAILED`).
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).
- Live Chromium verification via `playwright-cli` on Desktop (`1440×900`) & Mobile (`390×844`): **PASS**.

---

## 2026-11-29 — App-Wide Compact Deduplicated Toolbars, Canonical Adhkar Ordering, Auto-Tasbih & Cumulative Studio

### Summary of changes
- **Compact Mushaf & App-Wide Toolbars (`src/components/library/QuranMushafReader.tsx`, `src/components/shared/DisplaySettingsMenu.tsx`, `src/services/toolbarMenuState.ts`):**
  - Collapsed multi-row headers and standalone display settings cards into compact single-bar toolbars (`mushaf-top-toolbar`, `library-top-toolbar`, `ruqyah-top-toolbar`, `adhkar-reader-toolbar`, `tests-top-toolbar`, `revision-top-toolbar`, `progress-map-toolbar`, `plans-top-toolbar`, `seerah-top-toolbar`, `series-top-toolbar`) with mutually exclusive dropdown panels and scroll preservation across Mushaf page turns.
- **Canonical Adhkar Ordering, iPad Auto-Tasbih & Cumulative Studio (`src/data/adhkarData.ts`, `src/services/tasbihAutoCounter.ts`, `src/services/cumulativeLinkingService.ts`, `src/components/session/CumulativeMemorizationStudio.tsx`):**
  - Enforced canonical Hisn al-Muslim ordering across all Adhkar categories, added thumb-edge alignment + interval Auto-Counter (`العداد التلقائي`) in Electronic Tasbih, and built the 4-method guided Cumulative Memorization Studio (`آية بآية`, `الربط الثلاثي 3×3`, `تقسيم الوجه`, `الحصون الخمسة`).

### Verification outcomes
- `npm test`: **PASS** (`861 PASSED | 0 FAILED`).
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).
- Live Chromium verification via `playwright-cli` across Desktop (`1440×900`), Mobile (`390×844`), and iPad (`1024×768`): **PASS**.

---

## 2026-12-02 — Zero Head-of-Line Cloud Sync V4 Blocking, Canonical Firebase Guard & 80-Suite Runner Parity

### Summary of changes
- **Zero Head-of-Line (HoL) Cloud Sync V4 (`src/services/auxiliaryDomainsSchema.ts`, `src/services/indexedDbSyncJournal.ts`, `src/services/localSyncOutbox.ts`, `src/services/remoteInboxProjector.ts`, `src/services/accountCloudBundleService.ts`):**
  - Replaced raw string truncation with structural valid-JSON pruners, added `quarantineUnprojectableHeadEvents` (`STORE_EVENTS`), `coalesceSupersededSnapshotOutbox` (`STORE_OUTBOX`), and `importRemoteEventsNonBlocking` + `{ continueOnBlocked: true }` (`STORE_REMOTE_INBOX`).
- **Canonical Firebase Project & Database Guard (`src/lib/firebase.ts`, `api/firebase-init.ts`):**
  - Locked Firebase binding to `wird-quran-app` + `(default)` Firestore database with `getFirebaseBindingDiagnostic().driftDetected === false`.
- **Unified Test Runner & E2E Alignment (`src/tests/runAllTests.ts`, `e2e/*.spec.ts`):**
  - Registered all standalone suites into `src/tests/runAllTests.ts` (`80` suites, `890 PASSED | 0 FAILED`) and aligned all 20 Playwright E2E specs (`183 passed, 0 failed`).

---

## 2026-12-04 — Mushaf Page-Turn Scroll Lock, Distraction-Free Mode, Hierarchical Consolidation & Seerah Audio Queue

### Summary of changes
- **Mushaf Scroll Lock & Distraction-Free Mode (`src/components/library/QuranMushafFacsimilePage.tsx`, `src/components/library/PrintedMushafSpread.tsx`, `src/components/library/QuranMushafReader.tsx`):**
  - Stabilized spread slot keys (`spread-slot-${idx}`), synchronous `useLayoutEffect` viewBox normalization, viewport-Y delta lock, `عرض المصحف فقط` distraction-free mode, and custom ribbons with Cloud Sync V4 tombstones.
- **Hierarchical Stop Consolidation & Co-Located Audio Controls (`src/services/planConsolidationEngine.ts`, `src/components/session/MemorizationSessionView.tsx`):**
  - Added `hierarchical_stop` Rub'/Hizb/Juz/Surah consolidation days and co-located audio segment repeat controls.
- **Seerah Audio Download Queue & Synced Ruqyah Favorites (`src/services/seerahAudioDownloadManager.ts`, `src/services/ruqyahFavoritesService.ts`):**
  - Built batch Seerah offline audio download manager/modal and synced Ruqyah favorites across `AccountCloudBundleV4`.

### Verification outcomes
- `npm test`: **PASS** (`81` suites, `943 PASSED | 0 FAILED`).

---

## 2026-12-05 — Seerah Sequential Offline Queue, Ruqyah Per-Section Isolation, 4-Tab Settings, Compact Bookmarks, Opposite-Page Tafsir, Related Hadiths & Bottom-Up Tafsir Sheet + Asbab al-Nuzul

### Summary of changes
- **Seerah Sequential Offline Queue (`src/services/seerahAudioDownloadManager.ts`, `src/components/seerah/SeerahBookLanding.tsx`):**
  - Enforced sequential `maxConcurrent === 1` ascending chapter downloads with `Retry-After` handling, background auto-recovery, and `43/43` offline readiness indicator (`82` suites, `959 PASSED`).
- **Per-Section Ruqyah Isolation, Ruqyah->Adhkar Favorites & 3-Source Tasbih (`src/services/ruqyahProgressSchema.ts`, `src/services/adhkarProgressService.ts`, `src/components/adhkar/TasbihStudioPanel.tsx`):**
  - Isolated Ruqyah counters per section (`cat-${scope}--${itemId}`), added `ruqyah:<itemId>` Adhkar favorites, and added 3-source Tasbih creation (`83` suites, `990 PASSED`).
- **Fixed-Size Zero-Jump Printed Mushaf, Compact Bookmarks & 4-Tab Priority Settings (`src/services/mushafLayoutGeometry.ts`, `src/components/library/MushafBookmarksPanel.tsx`, `src/components/settings/SettingsView.tsx`):**
  - Locked facsimile pages inside canonical `aspect-[345/550]` with `Δw=0/Δh=0` across page turns, compacted Bookmarks panel to `92px`, and rebuilt Settings into 4 priority-ordered tabs (`84` suites, `997 PASSED`).
- **Opposite-Page Tafsir Compact Settings & Site-Wide Multi-Viewport Responsive Audit (`src/components/library/TafsirContentPane.tsx`, `src/components/layout/Header.tsx`):**
  - Replaced stacked Tafsir headers with a `55px` single-row header + collapsible `إعدادات التفسير` and audited all 13 routes across 5 viewports (`84` suites, `999 PASSED`).
- **Related Hadiths Root-Cause Fix & Highlighted Matn UI (`api/hadith-references.ts`, `src/data/verifiedThematicHadiths.ts`, `src/components/shared/RelatedHadithPanel.tsx`):**
  - Added verbatim-verified classical Hadith bank + HadeethEnc enrichment, accepted `متفق عليه`/`صحيح`/`حسن` grades, and separated Sanad from highlighted prophetic Matn (`84` suites, `1003 PASSED`).
- **Bottom-Up Half-Page Tafsir Sheet & Verified Classical Asbab al-Nuzul (`src/components/library/PrintedMushafSpread.tsx`, `api/tafsir.ts`, `src/services/asbabAlNuzulService.ts`, `src/components/shared/AsbabAlNuzulSection.tsx`):**
  - Replaced side-column Tafsir with a GoldenQuran-style bottom-up half-page sheet (`نافذة سفلية`) and wired verified classical Asbab al-Nuzul stories from books `460` (Al-Muharrar) and `2919` (Al-Wahidi) (`84` suites, `1007 PASSED`).

---

## 2026-12-06 — GoldenQuran-Style Content Zoom, Exact-Ayah Mutashabihat, Uninterrupted Seerah TTS, Gemini 4 Smart Assistant & Full-App Action Tools, Instant Offline Adhkar/Ruqyah Audio, and Session Tafsir Fixes

### Summary of changes
- **GoldenQuran-Style Content Zoom, Full-Quran Exact-Ayah Mutashabihat & Uninterrupted Seerah Downloads (`src/services/mushafLayoutGeometry.ts`, `scripts/generate-mutashabihat-index.mjs`, `src/services/mutashabihatService.ts`, `api/seerah-tts.ts`, `src/services/seerahAudioDownloadManager.ts`):**
  - Restored native browser pinch/Ctrl zoom and wired `+ / 100% / -` directly to `[data-testid="mushaf-spread-scaler"]`; generated full-Quran offline concordance (`public/data/mutashabihat-index.json`, `2,806` ayahs / `6,744` verified lexical links) with LCS word-level diff highlighting; switched `api/seerah-tts.ts` to `gemini-3.8-flash-lite-tts` with `maxDuration: 60`, `320`-char chunking, half-split WAV stitching fallback, and dedicated `429` wait budget (`85` suites, `1028 PASSED`).
- **Gemini 4 Smart Assistant («مساعد وِرد الذكي») & Full-App Action Tools (`api/advisor.ts`, `src/services/wirdAgentExecutor.ts`, `src/services/advisorService.ts`, `src/components/assistant/QuranAdvisorView.tsx`, `src/components/layout/Header.tsx`):**
  - Replaced static 4-tab Quran Advisor with streaming `gemini-4-hydrogen` analytical workspace (`ThinkingLevel.MEDIUM`/`HIGH`, `SafeMarkdownView`) and 10 allowlisted server-validated `@google/genai` function-calling tools across all WIRD pages (`navigate_to_page`, `open_mushaf_location`, `start_memorization_session`, `create_memorization_plan`, `manage_memorization_plan`, `update_app_settings`, `manage_reading_khatma`, `manage_mushaf_bookmark`, `add_weak_verse_to_revision`, `manage_tasbih_and_adhkar`) with confirmation cards for destructive actions; removed forgotten top-header page-zoom widget (`86` suites, `1038 PASSED`).
- **Adhkar & Ruqyah Instant Classical Arabic Audio & 100% Offline Preparation (`src/services/adhkarRuqyahAudioKeys.ts`, `src/services/adhkarRuqyahAudioService.ts`, `public/audio/adhkar/*.mp3`, `src/components/adhkar/AdhkarView.tsx`, `src/components/ruqyah/RuqyahView.tsx`, `src/components/settings/SettingsView.tsx`):**
  - Added `stylePreset: 'adhkar_ruqyah'` to `/api/seerah-tts`, pre-bundled static Morning Adhkar MP3s (`public/audio/adhkar/`), built `AdhkarAudioPlaylistController` + dual-cache offline resolution (`wird-app-content-v1` + `wird-app-adhkar-ruqyah-audio-v1`), added Prophetic Dua audio playback in `RuqyahView` while keeping Quranic items strictly on authentic human Qari recitations, and added Settings offline preparation card (`87` suites, `1052 PASSED`).
- **Memorization Session Tafsir Display Fixes Across All Modes & Viewports (`src/components/library/PrintedMushafSpread.tsx`, `src/wird-identity.css`, `src/components/library/TafsirContentPane.tsx`, `src/components/session/MemorizationSessionView.tsx`, `src/components/session/SessionTafsirPanel.tsx`):**
  - Portaled Desktop bottom-up half-page Tafsir sheet to `document.body` and removed permanent transform containing block from `.wird-view-enter`; converted `tafsir-settings-panel` into a floating popover; decoupled Tafsir ayah navigation inside sessions from `currentAyahIndex`; and added automatic Tafsir follow when advancing the session's active ayah (`87` suites, `1053 PASSED`).

---

## 2026-12-06 — Balanced Multi-Screen Mushaf Sizing Across Library & Memorization Sessions (AI Studio Workspace)

### Summary of changes
- **Surface-Aware & Multi-Viewport Mushaf Geometry (`src/services/mushafLayoutGeometry.ts`, `src/components/library/PrintedMushafSpread.tsx`, `src/components/library/MushafPaperFlipStage.tsx`, `src/components/library/QuranMushafFacsimilePage.tsx`):**
  - Audited rendered Mushaf bounds live across `7` screen sizes (`375×667`, `390×844`, `768×1024`, `1024×768`, `1366×768`, `1440×900`, `1920×1080`) on `#/library` and `#/session`, identifying small-phone shrinking (`249px` leaf on `375px`), desktop 1080p under-scaling (`640px` cap -> `855px` spread), `1366×768`/`1440×900` vertical bottom clipping from wrapped toolbars + uncounted leaf/binding chrome, and `max-w-5xl` default container clipping.
  - Added mode-specific & surface-aware (`library` vs `session`) sizing (`resolveModeSizingMetrics`), widened `PrintedMushafSpread` default `maxWidthClass` to `max-w-7xl`, tightened mobile/tablet leaf padding (`p-1 sm:p-2 md:p-2.5`) matched in `MushafStaticPageLeaf`, and made single-page & two-page fore-edge stacks strictly constant-sum across all 604 pages (`Δw=0/Δh=0`).
- **Single-Row Desktop Toolbar, Mobile Overlap Fix & Reclaimed Canvas (`src/components/library/QuranMushafReader.tsx`, `src/components/shared/SurahPickerControl.tsx`, `src/components/session/MemorizationSessionView.tsx`, `src/App.tsx`):**
  - Fixed `SurahPickerControl` `compact` mode (`min-w-0 w-full`, hiding verse count) to eliminate collision with `[الجزء]` on `375px` phones and Surah truncation on `1366px` laptops.
  - Compacted `mushaf-top-toolbar` into a single row on `1366×768` & `1440×900` laptops (concise `مطبوع`/`مرن` text below `2xl` with preserved `aria-label="الصفحة المطبوعة"` / `"النص المرن"` / `"عرض المصحف فقط"`), moved the optional `"لم تبدأ ختمة قراءة نشطة بعد · بدء ختمة قراءة الآن"` prompt below the Mushaf nav, tightened outer `<main>` padding for `library`/`session` and Flow-mode mobile padding, and widened `PRINTED_SESSION_PAGE_WIDTH_CLASSES.comfortable` to `max-w-7xl`.

- **Instant Ayah-Click Bottom-Up Tafsir Sheet Across All Memorization Session Modes (`src/components/library/PrintedMushafSpread.tsx`, `src/components/session/MemorizationSessionView.tsx`, `src/components/session/CumulativeMemorizationStudio.tsx`, `src/tests/sessionStudyUi.test.ts`, `e2e/ux-restructuring.spec.ts`):**
  - Enabled `autoOpenTafsirOnSelect={true}` on `<PrintedMushafSpread>` in `MemorizationSessionView` while keeping `handleTafsirPaneSelectAyah` decoupled (`surface !== 'session'`) so clicking any SVG ayah polygon in Printed Mushaf mode (`مصحف مطبوع`) immediately opens the bottom-up Tafsir sheet (`نافذة التفسير السفلية` on Desktop, `TafsirSheet` on Mobile) without internal Tafsir Next/Prev/Mutashabihat navigation mutating `currentAyahIndex`.
  - Updated Connected Mushaf Page (`صفحة متصلة`, default `#/session` view) so clicking any ayah (including the already-active ayah when `maskLevel === 0`) immediately opens the bottom-up Tafsir sheet (`setPrintedTafsirAyah(ayah)`); wired Single Focused Ayah mode (`آية واحدة`) text/badge clicks and Cumulative Memorization Studio (`الربط التراكمي والمنهجي`) passage ayah clicks to open the bottom-up Tafsir sheet; and reset `desktopTafsirLayout` from `'replace_opposite'` back to `'panel'` when closing Opposite-Page Tafsir so subsequent ayah clicks always show the bottom-up sheet.

### Verification outcomes
- `npm test` (`87` suites including expanded assertions in `src/tests/sessionStudyUi.test.ts` and `src/tests/mushafStabilityAndSettingsTabs.test.ts`): **PASS** (`1054 PASSED | 0 FAILED`).
- `npm run smoke:api-imports`: **PASS**.
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).
- Live Chromium verification via `playwright-cli` across Desktop (`1440×900`) and Mobile (`390×844`) for `#/session` ayah-click bottom-up Tafsir sheet in Connected (`صفحة متصلة`), Printed (`مصحف مطبوع` + Opposite-Page close reset), Focused (`آية واحدة`), and Mobile Printed modes, plus `375×667`, `390×844`, `768×1024`, `1024×768`, `1366×768`, `1440×900`, and `1920×1080` Mushaf geometry checks on `#/library` & `#/session`: **PASS** (`0` horizontal overflow, `0` console errors).
- `test:firestore-rules`: **BLOCKED** locally (no Java runtime); GitHub CI & Vercel Production: **NOT RUN** in Studio. Protected corpus, `firebase-applet-config.json`, `firestore.rules`, `src/lib/firebase.ts`, `MASTER_DIRECTIVE.md`, `package.json`, and `bun.lock` untouched.

---

## 2026-12-06 — Memorization Session Full UI/UX Reorganization, Non-Breaking Ayah Rosettes, Verified Cumulative Studio & Audio Overlap Fixes (AI Studio Workspace)

### Summary of changes
- **Single-Row Session Header, Unclipped 5-Ayah Connected View & Non-Breaking Ayah-Number Rosettes (`src/components/session/MemorizationSessionView.tsx`, `src/components/session/CumulativeMemorizationStudio.tsx`):**
  - Widened `SESSION_PAGE_WIDTH_CLASSES.comfortable` from `max-w-4xl` to `max-w-5xl` and reorganized the top session header into a balanced single-row desktop bar (`flex-col md:flex-row md:items-center md:justify-between`) with an integrated `تقدم الورد` progress summary bar.
  - Bound every ayah's trailing word to its `.ayah-number` rosette with `\u00A0` inside `<span className="whitespace-nowrap">` across Connected Mushaf view and `CumulativeMemorizationStudio` so verse-number badges never orphan onto a separate line.
  - Applied internal scroll (`max-h-[75vh] overflow-y-auto`) only when `sessionAyahs.length > 10` so standard 5-ayah sessions render completely unclipped.
- **Cumulative Linking Studio Verified Text & Step-1 Progression Fixes (`src/components/session/MemorizationSessionView.tsx`, `src/components/session/CumulativeMemorizationStudio.tsx`):**
  - Loaded `pageDisplayTexts` (`loadSimpleAyahRange`) across both `page` and `focused` view modes and passed `verifiedAyahTexts={pageDisplayTexts}` into `CumulativeMemorizationStudio` to prevent Uthmani combining-mark collisions.
  - Prevented premature progressive auto-masking at `repeatCount = 2` during Step 1 (`١. كرّر الآية بالنظر`, `0/3 -> 3/3`) and reset `setMaskLevel(0)` in `handleConfirmCurrentAyahMastery` so advancing to the next ayah always starts visible at Step 1.
- **Unified Practice Workstation, 1-Click View Switcher & Self-Recitation Audio Coordination (`src/components/session/MemorizationSessionView.tsx`, `src/components/session/SelfRecitationRecorderCard.tsx`, `src/components/shared/AudioPlaybackRateControl.tsx`):**
  - Consolidated Word Masking, Repetition Counter, Study Method, and Weak-Verse Capture into one Practice Workstation card, added 1-click `عرض آية واحدة` / `عرض كل آيات الجلسة` buttons, wired `onStopExternalAudio={handleStopAudio}` into `SelfRecitationRecorderCard`, and added `stackedLabel` baseline alignment to `AudioPlaybackRateControl`.

### Verification outcomes
- `npm test` (`87` suites including expanded assertions in `src/tests/sessionStudyUi.test.ts`): **PASS** (`1055 PASSED | 0 FAILED`).
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).
- Live Chromium verification via `playwright-cli` on Desktop (`1440×900`) & Mobile (`390×844`): **PASS** (`0` console errors).

---

## 2026-12-06 — Gemini Audio Recitation Error Detection, Multi-Ayah Word Alignment & Every-Time Permission Checklist for Weak Verses (AI Studio Workspace)

### Summary of changes
- **Server-Side Gemini Audio Transcription & Verified-Corpus Alignment (`api/advisor.ts`, `server.ts`, `src/services/recitationAnalysisService.ts`):**
  - Added `POST /api/advisor/recitation` using server-side `@google/genai` (`gemini-3.5-transcribe` primary + `gemini-4-hydrogen` / `gemini-3.1-flash-lite` fallback) with strict input validation (`validateRecitationRequestBody`, `normalizeAudioMimeType`, `express.json({ limit: '4mb' })`).
  - Built `src/services/recitationAnalysisService.ts` (`compareRecitedTranscriptToAyahs`, `normalizeArabicWordForRecitation`, `stripSpokenIstiadhaAndBasmala`) aligning spoken words against verified local Tanzil Simple text (`targetAyahs`) with positional continuity tie-breaking.
- **Every-Time Permission Modal & Editable Per-Ayah Checklist (`src/components/session/SelfRecitationRecorderCard.tsx`, `src/components/session/MemorizationSessionView.tsx`):**
  - Added single-ayah vs full-session recitation scope selection, automatic post-recording Gemini analysis toggle, word-level diff badges, and a mandatory permission modal (`recitation-weak-verse-permission-card`) where flagged ayahs are pre-checked, mastered ayahs are unchecked, and learners can toggle checkboxes on any ayah (`recitation-ayah-checkbox-${ayahNumber}`), edit notes, and either approve (`موافقة وإضافة الآيات المحددة`) or decline (`رفض الإضافة التلقائية`).

### Verification outcomes
- `npm test` (`87` suites including expanded assertions in `src/tests/sessionStudyUi.test.ts`): **PASS** (`1056 PASSED | 0 FAILED`).
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).
- Live Chromium verification via `playwright-cli` on Desktop (`1440×900`) & Mobile (`390×844`): **PASS** (`0` console errors).

---

## 2026-12-07 — Real Human Sheikh Multi-Voice Audio for Adhkar & Ruqyah, Official Alafasy YouTube Recordings & Complete AI TTS Removal (AI Studio Workspace)

### Summary of changes
- **Complete AI Voice Removal (`public/audio/adhkar/`, `scripts/generate-adhkar-ruqyah-audio.ts`, `src/services/adhkarRuqyahAudioKeys.ts`, `api/seerah-tts.ts`, `vite.config.ts`, `public/sw.js`):**
  - Deleted all AI-generated Adhkar/Ruqyah MP3 files and helper scripts/modules, removed the `adhkar_ruqyah` preset from `api/seerah-tts.ts` (preserving Seerah narration), removed the deleted directory walk in `vite.config.ts`, and updated `public/sw.js` to cache verified real human Sheikh MP3 hosts (`www.hisnmuslim.com/audio/ar/*.mp3`, approved `archive.org/download/*`) cache-first in `wird-app-adhkar-ruqyah-audio-v1`.
- **Multi-Sheikh Real Human Catalog & Official Alafasy YouTube Integration (`src/data/adhkarRuqyahSheikhAudio.ts`, `src/services/adhkarRuqyahAudioService.ts`):**
  - Added 8 real human Sheikhs for Adhkar and 8 real human Sheikhs for Ruqyah (Mishary Rashid Alafasy default, including his 3 user-requested official YouTube recordings `waxbAKa-9Fc`, `OIWahnI8rSI`, `TGtdZmxsM5Q` + direct offline-cacheable MP3s) and audited 126 per-item Hisn al-Muslim real human Sheikh MP3 mappings (Sheikh Hamad Al-Durayhim), while keeping 100% of Quranic items on authentic human Qari recitations.
  - Rewrote `src/services/adhkarRuqyahAudioService.ts` with persisted Sheikh voice preferences, Cache Storage offline download/check helpers, and `AdhkarAudioPlaylistController.playSheikhFullRecording`.
- **UI Wiring Across Adhkar, Ruqyah & Settings (`src/components/shared/RealSheikhAudioDeck.tsx`, `src/components/adhkar/AdhkarCard.tsx`, `src/components/adhkar/AdhkarView.tsx`, `src/components/ruqyah/RuqyahView.tsx`, `src/components/settings/SettingsView.tsx`):**
  - Built `RealSheikhAudioDeck` (multi-Sheikh selector, Play/Pause/Stop routed through each view's single managed audio engine, 1-click offline save, centered `max-w-xl` `youtube-nocookie.com` embed), wired it into Adhkar (Hub + Category Reader) and Ruqyah (Interactive Reader + Audio Studio), gated `AdhkarCard` audio button visibility via `hasAudio`, and added Adhkar & Ruqyah Sheikh preference selectors in Settings -> `العمل دون إنترنت`.

### Verification outcomes
- `npm test` (`87` suites including updated `src/tests/adhkarRuqyahAudioOffline.test.ts` and `src/tests/ruqyahViewAudioLock.test.ts`): **PASS** (`1059 PASSED | 0 FAILED`).
- `npm run smoke:api-imports`: **PASS**.
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).
- Live Chromium verification via `playwright-cli` on Desktop (`1440×900`) & Mobile (`390×844`): **PASS** (verified Alafasy default + 8 Sheikh options, `OIWahnI8rSI`/`TGtdZmxsM5Q`/`waxbAKa-9Fc` YouTube embeds, live real Archive.org MP3 request, Settings dual Sheikh selectors, zero `/api/seerah-tts` or `/audio/adhkar/` requests, `0` mobile overflow, `0` console errors).
- `test:firestore-rules`: **BLOCKED** locally (no Java runtime); GitHub CI & Vercel Production: **NOT RUN** in Studio. Protected corpus, `firebase-applet-config.json`, `firestore.rules`, `src/lib/firebase.ts`, `MASTER_DIRECTIVE.md`, `package.json`, and `bun.lock` untouched.


## 2026-12-07 — OS-Style Microphone Permission Flow & Streamlined Memorization Session Workspace (AI Studio Workspace)

### Summary of changes
- **OS-Style Microphone Permission Flow (`src/services/microphonePermissionService.ts`, `src/components/session/MicrophonePermissionModal.tsx`, `src/components/session/SelfRecitationRecorderCard.tsx`):**
  - Created `microphonePermissionService.ts` managing `'always'` (`localStorage`), `'while_using'` (`sessionStorage`), `'once'` (one-shot, re-prompts next time), and `'denied_once'` (never locks out; always re-prompts on the next recording attempt), plus live `navigator.permissions.query('microphone')` state observation and `classifyMicrophoneError` Arabic recovery guidance (`NotAllowedError`, `NotFoundError`, `NotReadableError`, `SecurityError`, `unsupported`).
  - Created portaled `MicrophonePermissionModal.tsx` (`z-[98]`, `role="dialog"`, `aria-modal="true"`) with 4 OS-style buttons (`السماح أثناء استخدام التطبيق فقط`, `السماح دائماً على هذا الجهاز`, `السماح هذه المرة فقط`, `عدم السماح`), synchronous user-gesture `getUserMedia({ audio: true })` invocation, browser-blocked recovery view (`إعادة طلب إذن الميكروفون الآن` + `التسميع بالكتابة بدلاً من الميكروفون`), non-blocking denial banner (`mic-permission-notice`), and an in-panel permission switcher (`mic-permission-settings-btn`).
- **Streamlined & Decluttered Memorization Session UI (`src/components/session/MemorizationSessionView.tsx`, `src/components/session/SelfRecitationRecorderCard.tsx`, `src/components/shared/AudioPlaybackRateControl.tsx`):**
  - Compacted `SelfRecitationRecorderCard` idle state into a single ~58px row with inline scope toggle (`الآية` / `كل الجلسة`), primary record CTA, `تسميع نصي`, and collapsible `خيارات` panel while preserving full Gemini audio analysis and mandatory Weak-Verse Permission Checklist workflows.
  - Slimmed the top session header and integrated progress bar, removed the redundant dark-green `surah-header-banner` inside Connected Mushaf mode, compacted the Practice Dock (removing unused `repeatProgressPct`/`formatRepeatBadge` and floating desktop divider while keeping `min-h-11` masking touch targets), aligned `AudioPlaybackRateControl` (`stackedLabel`) baseline with `القارئ` & `تكرار الآية` (2-column mobile grid for Repeat + Speed), and tightened the Segment Loop strip while keeping all Playwright E2E selectors directly visible.

### Verification outcomes
- `npm test` (`87` suites including expanded `src/tests/sessionStudyUi.test.ts`): **PASS** (`1060 PASSED | 0 FAILED`).
- `npm run smoke:api-imports`: **PASS**.
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).
- 2-round live Chromium verification via `playwright-cli` on Desktop (`1440×900`) & Mobile (`390×844`): **PASS** (verified 4-option OS-style modal, `عدم السماح` -> notice -> instant re-open on next click, real `getUserMedia` recovery + text fallback, exact desktop select baseline alignment, 2-column mobile Repeat+Speed layout, `44px` masking touch targets, `0` horizontal overflow, `0` console errors).
- `test:firestore-rules`: **BLOCKED** locally (no Java runtime); GitHub CI & Vercel Production: **NOT RUN** in Studio. Protected corpus, `firebase-applet-config.json`, `firestore.rules`, `src/lib/firebase.ts`, `MASTER_DIRECTIVE.md`, `package.json`, and `bun.lock` untouched.

## 2026-12-07 — Vercel Serverless ESM Fix for `api/advisor.ts` & Sub-Route Forwarding (AI Studio Workspace)

### Summary of changes
- **Root cause:** Live read-only check of `https://wird-app.vercel.app/api/advisor/status` returned `HTTP 500 FUNCTION_INVOCATION_FAILED`, reproduced locally under native Node ESM as `ERR_MODULE_NOT_FOUND` due to an extensionless import (`../src/services/recitationAnalysisService`) in `api/advisor.ts` and non-`type` import of `FunctionDeclaration`.
- **Fixes (`api/advisor.ts`, `vercel.json`, `scripts/smoke-api-imports.mjs`):**
  - Added explicit `.ts` extension (`../src/services/recitationAnalysisService.ts`) and `type FunctionDeclaration` in `api/advisor.ts`.
  - Trimmed `process.env.GEMINI_API_KEY`, added safe string `req.body` JSON parsing, and resolved Vercel rewritten sub-routes via `req.query.route` alongside `vercel.json` rewrite `"/api/advisor/(.*)" -> "/api/advisor?route=$1"`.
  - Added `api/advisor.ts` to `scripts/smoke-api-imports.mjs` (native Node import + `GET /status` `200` + invalid `POST /chat` & `/recitation` `400`).

### Verification outcomes
- `npm run smoke:api-imports` (native Node): **PASS** (`api/advisor.ts` loads and passes status/validation checks cleanly).
- `npm test` (`87` suites): **PASS** (`1060 PASSED | 0 FAILED`).
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).
- Live Vercel Production deployment: **NOT RUN** in Studio (owner must push/redeploy and verify `GEMINI_API_KEY` + Fluid Compute in Vercel settings).

## 2026-12-07 — Gemini Advisor Transient `503 UNAVAILABLE` Backoff Retry & Clear Overloaded Error Handling (AI Studio Workspace)

### Summary of changes
- **Diagnosis:** Confirmed Vercel `/api/advisor/status` now returns `CONFIGURED_OPERATIONAL`; reproduced live `HTTP 502` on both AI Studio and Vercel and traced upstream responses from Google Gemini to temporary `503 UNAVAILABLE` ("This model is currently experiencing high demand") on both `gemini-4-hydrogen` and `gemini-3.1-flash-lite` (confirming API key, schemas, and routing are valid).
- **Fixes (`api/advisor.ts`, `src/services/advisorService.ts`):**
  - Added `isTransientGeminiError`, `isFatalAuthOrQuotaError`, and `withTransientRetry` (`[900ms, 2000ms]` exponential backoff) across `generateNonStreaming`, `streamWithFallback`, and `transcribeRecitationAudioWithGemini`.
  - Distinguished `503 UNAVAILABLE` as `SERVICE_OVERLOADED` with clear Arabic guidance (`خوادم Gemini تشهد ضغطاً مرتفعاً مؤقتاً الآن. انتظر بضع ثوانٍ ثم أعد المحاولة.`) and updated `AdvisorResponse['code']`.

### Verification outcomes
- `npm test` (`87` suites): **PASS** (`1060 PASSED | 0 FAILED`).
- `npm run smoke:api-imports`: **PASS**.
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).

## 2026-12-07 — Per-Model `429 RESOURCE_EXHAUSTED` Fallback to `gemini-3.1-flash-lite` & Primary Daily-Quota Cooldown (AI Studio Workspace)

### Summary of changes
- **Root cause:** When `gemini-4-hydrogen` reached its Free Tier per-model daily quota (`20 req/day`, `429 RESOURCE_EXHAUSTED`), `isFatalAuthOrQuotaError` aborted immediately without trying `FALLBACK_ADVISOR_MODEL` (`gemini-3.1-flash-lite`), which has an independent per-model quota bucket.
- **Fixes (`api/advisor.ts`):**
  - Split `isFatalAuthError` (`403` / `PERMISSION_DENIED` / `API_KEY_INVALID`) from `isQuotaExhaustedError` (`429` / `RESOURCE_EXHAUSTED`).
  - Added `markPrimaryCooldownIfDailyQuota` (`15m` cooldown for daily quota / `60s` for burst) and updated `generateNonStreaming`, `streamWithFallback`, and `transcribeRecitationAudioWithGemini` to fall back seamlessly to `gemini-3.1-flash-lite` on per-model `429` without noisy error-level logs on normal fallback transitions.

### Verification outcomes
- Live `POST /api/advisor/stream`: confirmed immediate fallback past `gemini-4-hydrogen` `429` to `gemini-3.1-flash-lite` (no `429` abort).
- `npm test` (`87` suites): **PASS** (`1060 PASSED | 0 FAILED`).
- `npm run smoke:api-imports`: **PASS**.
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).

---

## 2026-12-07 — Site-Wide Live-Vercel-Audited Responsive Overhaul, Global Quick-Jump (`Ctrl+K`), Tablet Floating Dock, Split Auth Showcase & 13-View UX Upgrade (AI Studio Workspace)

### Summary of changes
- **Live Vercel Baseline Audit (`https://wird-app.vercel.app/`):** Audited all `13` routes across Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`390×844`) via headless Chromium to pinpoint clipped horizontal tab/mode rails, sub-44px mobile touch targets, above-the-fold chrome bloat, and tablet navigation gaps.
- **Global Quick-Jump Command Palette (`Ctrl+K`), Floating Tablet Dock & RTL Edge Fades (`src/services/quickJumpService.ts`, `src/components/layout/QuickJumpModal.tsx`, `src/components/layout/Header.tsx`, `src/App.tsx`, `src/wird-identity.css`, `src/components/shared/HorizontalScrollRail.tsx`, `src/tests/quickJump.test.ts`, `src/tests/runAllTests.ts`):**
  - Added Arabic-normalized instant search (`normalizeArabicSearch`) across all `13` views, `114` Surahs, direct Mushaf pages `1–604` (prioritizing exact `pageStart`, e.g., `صفحة 293 -> سورة الكهف`), and `30` Juzs, presented in a responsive bottom-sheet / desktop command palette (`QuickJumpModal.tsx`).
  - Added centered floating Tablet Navigation Dock (`640px–1023px`, `min(560px)`) in `src/wird-identity.css` and RTL horizontal scroll edge fades in `HorizontalScrollRail.tsx`.
- **Auth Showcase & Dashboard Upgrades (`src/components/auth/AuthScreen.tsx`, `src/components/dashboard/DashboardView.tsx`):**
  - Rebuilt Desktop Auth into an Andalusian Heritage split showcase (`lg:grid-cols-12`) with `min-h-11` buttons.
  - Replaced clipped horizontal jump chips on `DashboardView` with a `3×2` / `6`-column responsive jump grid, added Hero `انتقال سريع` CTA, and fixed mobile Surah/ayah wrapping while keeping `e2e/dashboard-ux.spec.ts` selectors intact.
- **13-View Responsive & Touch-Target Overhaul (`ReadingKhatmaPanel.tsx`, `QuranLibraryView.tsx`, `InlineAudioOfflineBadgeButton.tsx`, `PlanningEngineWizard.tsx`, `RevisionCenterView.tsx`, `MemorizationTestsView.tsx`, `RuqyahView.tsx`, `RealSheikhAudioDeck.tsx`, `AdhkarView.tsx`, `SeerahBookLanding.tsx`, `VideoSeriesView.tsx`, `WirdPrimitives.tsx`, `MemorizationSessionView.tsx`, `SelfRecitationRecorderCard.tsx`):**
  - Collapsed `ReadingKhatmaPanel` behind a compact 1-row quick-start banner (`بدء ختمة 30 يوماً` + `تخصيص ختمة`), made Mobile `QuranLibraryView` top toolbar symmetrical (`3`-col tabs + full-width filter + `2`-col Audio/Display row), and raised all `114` Surah cards and inline audio buttons to `min-h-11`.
  - Added `3` instant 1-tap Quick-Start Plan Templates (`خطة جزء عمّ`, `خطة سورة الملك`, `خطة سورة البقرة`) on `PlanningEngineWizard` empty state.
  - Replaced clipped horizontal tabs/filters with responsive wrapping grids in `RevisionCenterView`, `MemorizationTestsView`, `RuqyahView`, and `WirdSegmentedTabs` (`WirdButton` `sm` upgraded to `min-h-11`); merged `AdhkarView` Hub search + offline audio CTA onto a single `md:flex-row` row; balanced `SeerahBookLanding` desktop toolbar + `min-h-11` chapter buttons; balanced `RealSheikhAudioDeck` mobile button rows; and upgraded `MemorizationSessionView` & `SelfRecitationRecorderCard` touch targets to `min-h-11`.

### Verification outcomes
- `npm test` (`88` suites including new `src/tests/quickJump.test.ts` registered in `src/tests/runAllTests.ts`): **PASS** (`1067 PASSED | 0 FAILED`).
- `npm run smoke:api-imports`: **PASS**.
- `compile_applet` & `lint_applet`: **PASS** (`0` errors).
- 2-round live Chromium verification via `playwright-cli` across all `13` routes × `3` viewports (`1440×900`, `768×1024`, `390×844` = `39` cells): **PASS** (`ox=0` and `clip=0` on `39/39` cells, `0` console errors, visual screenshots inspected for Desktop Auth, Desktop Dashboard, Tablet Plans + Dock, Mobile Ruqyah, Mobile Library, and Mobile Session).
- `test:firestore-rules`: **BLOCKED** locally (no Java runtime); GitHub CI & Vercel Production: **NOT RUN** in Studio. Protected Quran corpus, `firebase-applet-config.json`, `src/lib/firebase.ts`, `api/firebase-init.ts`, `firestore.rules`, `MASTER_DIRECTIVE.md`, `package.json`, and `bun.lock` untouched.

