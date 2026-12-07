import { runAllPlanningEngineTests } from '../services/planningEngine.test';
import { runAllRetentionTests } from '../services/retentionService.test';
import { runAllAdvisorTests } from '../services/deterministicAdvisor.test';
import { runStreakTests } from './streakCalculations.test';
import { runBackupTests } from './backupValidation.test';
import { runBackupPersistenceTests } from '../services/backupPersistence.test';
import { runCleanInitializationTests } from './cleanInitialization.test';
import { runGeminiSecurityTests } from './geminiSecurity.test';
import { runQuranIntegrityTests } from './quranContentIntegrity.test';
import { runQuranMathValidationTests } from './quranMathValidation.test';
import { runDomainEventCoordinateTests } from './domainEventCoordinateValidation.test';
import { runIndependentTanzilComparison, runNegativeComparisonTests } from './independentTanzilComparison';
import { runPwaIntegrationTests } from './pwaIntegration.test';
import { runOfflinePreparationServiceTests } from '../services/offlinePreparationService.test';
import { runOfflineQuranAudioDownloadTests } from '../services/offlineQuranAudioDownload.test';
import { runFirebaseAuthTests } from './firebaseAuth.test';
import { runPhase3CoreRemediationTests } from './phase3CoreRemediation.test';
import { runQuranLazyLoadingTests } from './quranLazyLoading.test';
import { runMobileErgonomicsTests } from './mobileErgonomics.test';
import { runTafsirServiceTests } from '../services/tafsirService.test';
import { runTafsirProxyTests } from './tafsirProxy.test';
import { runTafsirSanitizerTests } from '../utils/tafsirSanitizer.test';
import { runPageProgressServiceTests } from '../services/pageProgressService.test';
import { runStorageScopeTests } from '../services/storageScope.test';
import { runSessionCompletionTests } from './sessionCompletion.test';
import { runSessionPersistenceTests } from '../services/sessionPersistence.test';
import { runRevisionPersistenceTests } from '../services/revisionPersistence.test';
import { runWeakVerseRecordingTests } from '../services/weakVerseRecording.test';
import { runStorageReliabilityTests } from './storageReliability.test';
import { runLocalSyncOutboxTests } from '../services/localSyncOutbox.test';
import { runIndexedDbSyncJournalTests } from '../services/indexedDbSyncJournal.test';
import { runJournalProjectionReplayerTests } from '../services/journalProjectionReplayer.test';
import { runJournaledSnapshotServiceTests } from '../services/journaledSnapshotService.test';
import { runSecureIdTests } from '../services/secureId.test';
import { runUniqueRetentionScoreTests } from './uniqueRetentionScore.test';
import { runDailySessionSelectionTests } from '../services/dailySessionSelection.test';
import { runPlanRangeSelectionTests } from './planRangeSelection.test';
import { runAudioPreferencesTests } from '../services/audioPreferences.test';
import { runQuranAudioQueueControllerTests } from '../services/audioQueueController.test';
import { runAudioServiceOfflineCacheTests } from '../services/audioService.test';
import { runOfflineStorageServiceTests } from '../services/offlineStorageService.test';
import { runMemorizationDisplayPreferenceTests } from '../services/memorizationDisplayPreferences.test';
import { runQuranMushafReaderTests } from './quranMushafReader.test';
import { runMushafFacsimileServiceTests } from '../services/mushafFacsimileService.test';
import { runQuranTypographyTests } from './quranTypography.test';
import { runReadingKhatmaServiceTests } from '../services/readingKhatmaService.test';
import { runSessionStudyUiTests } from './sessionStudyUi.test';
import { runHadithReferencesProxyTests } from './hadithReferencesProxy.test';
import { runHadithReferencesServiceTests } from '../services/hadithReferencesService.test';
import { runHadithSanitizerTests } from '../utils/hadithSanitizer.test';
import { runCloudSyncCoordinatorTests } from '../services/cloudSyncCoordinator.test';
import { runSyncConflictSafetyTests } from '../services/syncConflictSafety.test';
import { runActivityEventProjectionTests } from '../services/activityEventProjection.test';
import { runRuqyahIntegrityTests } from './ruqyahIntegrity.test';
import { runRuqyahContentServiceTests } from '../services/ruqyahContentService.test';
import { runRuqyahProxyTests } from './ruqyahProxy.test';
import { runRuqyahAudioServiceTests } from './ruqyahAudioService.test';
import { runRuqyahProgressServiceTests } from '../services/ruqyahProgressService.test';
import { runRuqyahApiServiceTests } from '../services/ruqyahApiService.test';
import { runRuqyahViewAudioLockTests } from './ruqyahViewAudioLock.test';
import { runReadingDisplayPreferencesTests } from './readingDisplayPreferences.test';
import { runMemorizedRangeServiceTests } from '../services/memorizedRangeService.test';
import { runEnginePlanArchiveTests } from '../services/enginePlanArchive.test';
import { runOfflineQuranAudioLibraryTests } from '../services/offlineQuranAudioLibrary.test';
import { runPlanMissedDayRecoveryTests } from '../services/planMissedDayRecovery.test';
import { runTestQuestionGeneratorTests } from '../services/testQuestionGenerator.test';
import { runMushafSpreadServiceTests } from '../services/mushafSpreadService.test';
import { runCumulativeLinkingServiceTests } from '../services/cumulativeLinkingService.test';
import { runAdhkarSystemTests } from './adhkarSystem.test';
import { runSeerahBookSystemTests } from './seerahBookSystem.test';
import { runPrayerTimesServiceTests } from '../services/prayerTimesService.test';
import { runTombstoneReconciliationServiceTests } from '../services/tombstoneReconciliationService.test';
import { runDesignSystemV2Tests } from './designSystemV2.test';
import { runVideoSeriesSystemTests } from './videoSeriesSystem.test';
import { runWirdNextPlatformUpgradeTests } from './wirdNextPlatformUpgrade.test';
import { runCloudSyncAdditionsAndDeletionsTests } from './cloudSyncAdditionsAndDeletions.test';
import { runMushafPaperCurlEngineTests } from './mushafPaperCurlEngine.test';
import { runTasbihAutoCounterTests } from './tasbihAutoCounter.test';
import { runAdhkarOrderingAndCumulativeTests } from './adhkarOrderingAndCumulative.test';
import { runToolbarMenuStateTests } from './toolbarMenuState.test';
import { runUxPlatformUpgradesTests } from './uxPlatformUpgrades.test';
import { runSeerahAudioDownloadsTests } from './seerahAudioDownloads.test';
import { runRuqyahTasbihSettingsUpgradesTests } from './ruqyahTasbihSettingsUpgrades.test';
import { runMushafStabilityAndSettingsTabsTests } from './mushafStabilityAndSettingsTabs.test';
import { runZoomMutashabihatSeerahReliabilityTests } from './zoomMutashabihatSeerahReliability.test';
import { runGeminiAdvisorWorkspaceTests } from './geminiAdvisorWorkspace.test';
import { runAdhkarRuqyahAudioOfflineTests } from './adhkarRuqyahAudioOffline.test';
import { runQuickJumpTests } from './quickJump.test';

export interface SuiteResult {
  passed: number;
  failed: number;
}

export type SuiteRunner = () => SuiteResult | Promise<SuiteResult>;

export async function executeSuiteAggregation(
  suites: Array<{ name: string; runner: SuiteRunner }>
): Promise<SuiteResult> {
  let totalPassed = 0;
  let totalFailed = 0;

  for (const suite of suites) {
    console.log(`\n▶ [SUITE]: ${suite.name}`);
    try {
      const { passed, failed } = await suite.runner();
      totalPassed += passed;
      totalFailed += failed;
      console.log(`  Summary: ${passed} Passed, ${failed} Failed`);
    } catch (err: any) {
      // A rejected asynchronous suite is recorded as a failure and does not stop the run.
      totalFailed++;
      console.error(`  ❌ [CRITICAL SUITE FAILURE]: ${suite.name} rejected with error:`, err?.message || err);
    }
  }

  return { passed: totalPassed, failed: totalFailed };
}

export function evaluateTestResults(passed: number, failed: number): number {
  console.log('\n====================================================');
  console.log(`FINAL RESULT: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================');
  return failed > 0 ? 1 : 0;
}

async function main() {
  console.log('====================================================');
  console.log('   WIRD | وِرد — Automated Quality & Integrity Suite');
  console.log('====================================================\n');

  const suites = [
    { name: 'Planning Engine Math & Task Distribution', runner: () => runAllPlanningEngineTests() },
    { name: 'Retention & Spaced Revision Engine', runner: () => runAllRetentionTests() },
    { name: 'Deterministic Advisor Engine (Offline AI Fallback)', runner: () => runAllAdvisorTests() },
    { name: 'Truthful Daily Streak Engine (Phase 3)', runner: runStreakTests },
    { name: 'Backup Schema Validation & Atomic Imports (Phase 3)', runner: runBackupTests },
    { name: 'Journal-Ordered Backup Import and Reset', runner: runBackupPersistenceTests },
    { name: 'Clean User Initialization & Zero Fake Progress (Phase 1)', runner: runCleanInitializationTests },
    { name: 'Gemini Free Tier Security & Isolation (Phase 2)', runner: runGeminiSecurityTests },
    { name: 'Quran Data Structural Integrity & Coverage', runner: runQuranIntegrityTests },
    { name: 'Quran Coordinate and Range Validation', runner: runQuranMathValidationTests },
    { name: 'Domain Event Quran Coordinate Validation', runner: runDomainEventCoordinateTests },
    { name: 'Independent Tanzil Character-by-Character Verification', runner: () => runIndependentTanzilComparison() },
    { name: 'Tanzil Comparison Detector Sensitivity (Negative Tests)', runner: () => runNegativeComparisonTests() },
    { name: 'PWA Compliance & Service Worker Infrastructure', runner: runPwaIntegrationTests },
    { name: 'Offline Preparation Service Messaging, Progress, and Timeout', runner: runOfflinePreparationServiceTests },
    { name: 'Offline Quran Audio Download Range and Source Safety', runner: runOfflineQuranAudioDownloadTests },
    { name: 'Firebase Authentication Foundation & Data Preservation', runner: runFirebaseAuthTests },
    { name: 'Phase 3 Core Remediation (Unified Portions, SM-2, Tests & Router)', runner: runPhase3CoreRemediationTests },
    { name: 'Quran Lazy Loading & Chunk Integrity', runner: runQuranLazyLoadingTests },
    { name: 'Mobile Mushaf Touch Ergonomics', runner: runMobileErgonomicsTests },
    { name: 'Tafsir Muyassar API Validation & Cache', runner: runTafsirServiceTests },
    { name: 'Tafsir Serverless Proxy Security & Cache', runner: runTafsirProxyTests },
    { name: 'Tafsir Text Sanitization and Quranic Formatting', runner: runTafsirSanitizerTests },
    { name: 'Truthful 604-Page Progress Mapping', runner: runPageProgressServiceTests },
    { name: 'UID-Scoped Local Storage & Legacy Data Ownership', runner: runStorageScopeTests },
    { name: 'Memorization vs Review Session Completion Isolation', runner: runSessionCompletionTests },
    { name: 'Atomic User-Visible Session Persistence and Rollback', runner: runSessionPersistenceTests },
    { name: 'Revision Duration Accuracy and Prevalidated Page Mapping', runner: runRevisionPersistenceTests },
    { name: 'Atomic Weak-Verse Recording and Portion Rollback', runner: runWeakVerseRecordingTests },
    { name: 'Durable Session Completion Rollback', runner: runStorageReliabilityTests },
    { name: 'UID-Scoped Durable Local Sync Outbox', runner: runLocalSyncOutboxTests },
    { name: 'Atomic IndexedDB Event Journal & Cross-Tab Outbox', runner: runIndexedDbSyncJournalTests },
    { name: 'Deterministic Local Journal Projection Replay', runner: runJournalProjectionReplayerTests },
    { name: 'Journal-First Profile and Plan Snapshot Persistence', runner: runJournaledSnapshotServiceTests },
    { name: 'Collision-Resistant Local Event IDs', runner: runSecureIdTests },
    { name: 'Unique Ayah Retention Quality Score', runner: runUniqueRetentionScoreTests },
    { name: 'Due-Date and Explicit Scope Daily Session Selection', runner: runDailySessionSelectionTests },
    { name: 'Preset Scope & Next Uncovered Memorization Range', runner: runPlanRangeSelectionTests },
    { name: 'Offline Quran Audio Cache Allowlist and Limits', runner: runAudioServiceOfflineCacheTests },
    { name: 'Offline Persistent Storage Permission and Quota', runner: runOfflineStorageServiceTests },
    { name: 'Shared Audio Playback Speed Preferences', runner: runAudioPreferencesTests },
    { name: 'Continuous Quran Audio Queue and Segment Repetition', runner: runQuranAudioQueueControllerTests },
    { name: 'Device-local Memorization Display Preferences', runner: runMemorizationDisplayPreferenceTests },
    { name: 'Complete Mushaf Page & Navigation Index', runner: runQuranMushafReaderTests },
    { name: 'Printed Mushaf Facsimile Source, Geometry & Local Ayah Matching', runner: runMushafFacsimileServiceTests },
    { name: 'Quran text typography and canonical hamza regression', runner: runQuranTypographyTests },
    { name: 'Reading Khatma Progress', runner: runReadingKhatmaServiceTests },
    { name: 'Session Study UI Integration', runner: runSessionStudyUiTests },
    { name: 'Quran Foundation Verse Hadith References Proxy', runner: runHadithReferencesProxyTests },
    { name: 'Hadith References Client Validation and Metadata', runner: runHadithReferencesServiceTests },
    { name: 'Safe Arabic Hadith Matn Sanitization', runner: runHadithSanitizerTests },
    { name: 'Cloud Sync Coordinator & Remote Reconciliation', runner: runCloudSyncCoordinatorTests },
    { name: 'Fail-Closed Weak Verse and Activity Conflict Resolution', runner: runSyncConflictSafetyTests },
    { name: 'Immutable Session Activity Event Projection (Pure Reducer)', runner: runActivityEventProjectionTests },
    { name: 'Ruqyah API Client & Canonical External Quran Validation', runner: runRuqyahApiServiceTests },
    { name: 'Ruqyah UID-Scoped Progress Persistence & Recovery', runner: runRuqyahProgressServiceTests },
    { name: 'Ruqyah Quran Reciter Catalog & Verse Audio URLs', runner: runRuqyahAudioServiceTests },
    { name: 'Ruqyah API Proxy Security, Validation & Key Isolation', runner: runRuqyahProxyTests },
    { name: 'Ruqyah Canonical Quran Text & Complete Ayah Resolution', runner: runRuqyahContentServiceTests },
    { name: 'Ruqyah Shariah Data & Audio Integrity', runner: runRuqyahIntegrityTests },
    { name: 'Ruqyah Audio Playback Safety & Source Allowlist', runner: runRuqyahViewAudioLockTests },
    { name: 'Device-local Reading Display Preferences & Range Labels', runner: runReadingDisplayPreferencesTests },
    { name: 'Hafs 30-Juz Boundaries, Range Merging & Pre-Memorized Import', runner: runMemorizedRangeServiceTests },
    { name: 'IndexedDB v10 Engine Plans Archive, Lossless Migration & SHA-256 Integrity', runner: runEnginePlanArchiveTests },
    { name: 'Unified Offline Audio Store, Concurrency, Quota Preflight & Local Playback', runner: runOfflineQuranAudioLibraryTests },
    { name: 'Hybrid Missed-Day Plan Detection & Recovery Actions', runner: runPlanMissedDayRecoveryTests },
    { name: 'Memorization Test Fill-Blank Words & Scope Filters', runner: runTestQuestionGeneratorTests },
    { name: 'Two-Page Printed Mushaf Spread Math & Surface Preferences', runner: runMushafSpreadServiceTests },
    { name: '5-Stage Cumulative Linking Memorization Engine & Recall Gate', runner: runCumulativeLinkingServiceTests },
    { name: 'Daily Adhkar & Duas Corpus, UID-Scoped Counter, Free Tasbih & Offline Audio', runner: runAdhkarSystemTests },
    { name: 'Complete Chronological Prophetic Seerah Book, Character Stories, Verbatim Quotes & UID Progress', runner: runSeerahBookSystemTests },
    { name: 'AlAdhan Prayer Times Adapter, Great-Circle Qibla Bearing & UID-Scoped Offline Cache', runner: runPrayerTimesServiceTests },
    { name: 'Multi-Device Tombstone Anti-Resurrection, Restore & Weak-Verse Delta Convergence', runner: runTombstoneReconciliationServiceTests },
    { name: 'WIRD Design System V2 Multi-Theme Presets, Token Cascade & Application Shell', runner: runDesignSystemV2Tests },
    { name: 'Extensible Video Series Catalog, Daily Suggestion & UID-Scoped Watch Tracking', runner: runVideoSeriesSystemTests },
    { name: 'WIRD Next Platform Upgrade (WOFF2 Fonts, Paper Mushaf, Reciters, Cloud Sync V3, Seerah Narrator & Hifz Studio)', runner: runWirdNextPlatformUpgradeTests },
    { name: 'Cloud Sync V4 Bidirectional Additions, HLC Tombstone Deletions & Personal Cloud Vault', runner: runCloudSyncAdditionsAndDeletionsTests },
    { name: 'Planar Single-Leaf Paper Mushaf Curl Geometry & Touch Axis-Lock', runner: runMushafPaperCurlEngineTests },
    { name: 'Electronic Tasbih Tablet Ergonomics & Interval Auto-Counter', runner: runTasbihAutoCounterTests },
    { name: 'Canonical Adhkar Ordering & Multi-Method Cumulative Memorization', runner: runAdhkarOrderingAndCumulativeTests },
    { name: 'Compact Deduplicated Toolbar Menu State & Completion Formatting', runner: runToolbarMenuStateTests },
    { name: 'UX Platform Upgrades (App Zoom, Custom Colored Ribbons V4 Sync & Plan Milestone Ladder)', runner: runUxPlatformUpgradesTests },
    { name: 'Seerah Sequential Offline Audio Queue, Auto-Retry & Full 43-Asset Offline Inclusion', runner: runSeerahAudioDownloadsTests },
    { name: 'Per-Section Ruqyah Isolation, Ruqyah-to-Adhkar Favorites & Multi-Source Tasbih V4 Sync', runner: runRuqyahTasbihSettingsUpgradesTests },
    { name: 'Fixed-Height Printed Mushaf Geometry, Compact Bookmarks & Prioritized Settings Tabs', runner: runMushafStabilityAndSettingsTabsTests },
    { name: 'GoldenQuran Native Zoom, Full-Quran Exact-Ayah Mutashabihat & Seerah TTS Reliability', runner: runZoomMutashabihatSeerahReliabilityTests },
    { name: 'Gemini Thinking Assistant Workspace, SSE Streaming & Safe Markdown Rendering', runner: runGeminiAdvisorWorkspaceTests },
    { name: 'Adhkar & Ruqyah Instant Audio, Strict Quran-Qari Routing & Full Offline Package', runner: runAdhkarRuqyahAudioOfflineTests },
    { name: 'Global Quick-Jump Command Palette Search & Arabic Normalization', runner: runQuickJumpTests },
  ];

  const { passed, failed } = await executeSuiteAggregation(suites);
  const exitCode = evaluateTestResults(passed, failed);
  process.exit(exitCode);
}

if (typeof process !== 'undefined' && process.argv && (process.argv[1]?.includes('runAllTests') || process.argv[1]?.endsWith('tsx'))) {
  main().catch((err) => {
    console.error('❌ Fatal error in test runner:', err);
    process.exit(1);
  });
}
