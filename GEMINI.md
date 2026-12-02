# Gemini / Google AI Studio Project Instructions

At the start of every new Google AI Studio/Gemini session, read root `README.md`, complete `AGENTS.md`, and `docs/engineering/DOCUMENTATION_OPERATING_STANDARD.md` before any task or repository-state answer. Documentation is automatic and mandatory even when the owner does not mention it. It is the canonical engineering instruction set for WIRD and applies to all work performed through Google AI Studio, Gemini, GitHub, CI, or other coding agents.

In particular:
- The user is not responsible for manual testing, terminal commands, browser-console inspection, or post-deployment verification.
- Build automated unit, integration, Firestore Emulator, and independent multi-client IndexedDB tests.
- Never enable remote sync projection before server-owned revisions, base-revision capture, transactional compare-and-set, safe import/deduplication, durable cursors, and conflict handling are implemented and tested.
- Keep the synchronization state honest; do not claim full sync based on upload-only behavior or simulated tests.
- Run and inspect quality gates on the exact commit SHA.
- Keep work on the feature branch and preserve checkpoints.
- Do not merge, deploy manually, change production Firestore rules/data, or modify secrets/environment variables without explicit authorization.

For synchronization architecture, read `docs/sync/ARCHITECTURE.md`, `docs/sync/RELEASE-GATES.md`, and `docs/sync/TEST-MATRIX.md` before changing cloud sync, journal, outbox, storage projection, or Firestore rules. The old `REMOTE_REPLICATION_PLAN.md` path is not present in the current repository tree. Always begin from `docs/CONTINUE_HERE.md` and `docs/DEVELOPMENT_ROADMAP.md`.


## Continuation and parallel task rules
- Follow `AGENTS.md` and `docs/CONTINUE_HERE.md`; do not rely on old status snapshots.
- Keep independent tasks moving while tests run. Assign separate files to parallel tasks; never race edits to the same path.
- Record failed checks and return to them after independent work; do not weaken tests.
- Keep owner-only/physical-device/Production actions in `docs/OWNER_ACTIONS.md` until the end.
- Update the unified queue, feature roadmap, specialist checkpoint, and work log after meaningful progress.


## Mandatory change reconciliation
For every modification, follow `AGENTS.md` and `docs/CHANGE_CONTROL.md`: refresh exact GitHub/Vercel/Firebase evidence; map every open PR's changed paths before parallel work; serialize overlapping files; use the committed Bun lock as the single dependency graph; run and inspect exact-head checks; distinguish missing logs from code failures; update the live queue, specialist notes, work log, checkpoint and owner actions; then search for stale SHAs, contradictory status, wrong environment-variable names and broken links. Never change Production settings, secrets, Firebase Rules/data, sync flags, public-access protection, merge or deploy without the required specific approval.


## Current verified-state workflow (2026-11-14)

Before every Google AI Studio task, read `docs/engineering/MASTER_PROJECT_STATE.md`, `RELEASE_CHECKLIST.md`, `ARCHITECTURE.md`, `WORK_LOG.md`, and `docs/CONTINUE_HERE.md`. Use `docs/engineering/README.md` as the index. Append new history only to `docs/engineering/WORK_LOG.md`; the former progress path is a compatibility pointer.

Do not assume Production sync is disabled. Both Vercel Production sync flags were verified as `true` on 2026-11-14. Do not change them, Firebase settings, secrets, rules, or user data without explicit owner approval. Do not perform sync-related Production actions while this discrepancy is unresolved.

Always distinguish isolated tests, GitHub Actions, Vercel Preview, Production deployment, live smoke, and Google AI Studio synchronization. Never claim a test or deployment passed without exact SHA evidence.


## Open-source-first and API integration
Before creating a substantial capability, research official SDKs, standards and maintained open-source projects. Compare fit, license, maintenance, security, cost, privacy, quotas, attribution and long-term ownership. Prefer free and proven solutions; do not copy code without license review. For APIs, read official docs/terms, keep credentials server-side, validate/bound payloads, use safe timeouts/retries/idempotency, and implement explicit offline/error behavior. Verified local Quran text remains authoritative; no API or AI may replace Quran, authenticated Hadith, Tafsir, Fiqh or publishable Seerah.

## New owner requests
Requests outside the current roadmap must still be evaluated and, when accepted, recorded in `docs/DEVELOPMENT_ROADMAP.md` or a scoped requirement with acceptance criteria, dependencies, risk and tests. Reprioritize transparently; do not reject a request merely because it was not planned.


## Mandatory Google AI Studio Database, Cloud Sync V4 & E2E Guardrails (2026-12-02)

1. **Single Canonical Firebase Project & Database (`wird-quran-app` / `(default)` ONLY):**
   - Live Vercel Production (`https://wird-app.vercel.app/`) uses **only** Firebase project `wird-quran-app` (`741238306826`), Web App `1:741238306826:web:3db91a75a7b7dc5dae07f3`, and the **`(default)`** Firestore database (`firestoreDatabaseId: ""`).
   - **NEVER** invoke AI Studio's Firebase Applet provisioning (`setup_firebase`), **NEVER** overwrite `firebase-applet-config.json` with a sandbox project ID or named `firestoreDatabaseId`, and **NEVER** pass a database ID argument to `getFirestore(app)` in `src/lib/firebase.ts` or alter `api/firebase-init.ts` away from `wird-quran-app`. Verify `getFirebaseBindingDiagnostic().driftDetected === false`.
2. **Cloud Sync V4 & Zero Head-of-Line (HoL) Blocking Contract:**
   - Whenever you add, rename, or grow any persisted domain key or record shape (`StorageService`, `wird.adhkar.progress.v1`, `wird.reading.khatmas.v2`, `wird.video.series.v1`, `wird.seerah.v2`, `wird.quran.ribbons.v1`, `wird.quran.pageBookmarks.v1`, `ruqyahProgress`, `plans`, `enginePlans`, `portions`, `weakVerses`), you **MUST** update in the same change:
     - `src/services/syncTombstoneRegistry.ts` (HLC tombstone tracking for any new deletable/resettable entity),
     - `src/services/auxiliaryDomainsSchema.ts` (structural valid-JSON bounded pruning — **NEVER** call raw `.slice(0, N)` on a JSON string! — plus `isValidAuxiliaryDomainSnapshot` and commutative CRDT merge),
     - `src/services/accountCloudBundleService.ts` (`AccountCloudBundleV4` + `fitBundleForFirestoreVault`).
   - **Zero HoL Blocking Invariant:** Never introduce a change where one malformed, rule-rejected, or conflicted item blocks subsequent items in `STORE_EVENTS` (`quarantineUnprojectableHeadEvents`), `STORE_OUTBOX` (`coalesceSupersededSnapshotOutbox` + per-item Vault V4 supersession), or `STORE_REMOTE_INBOX` (`importRemoteEventsNonBlocking` + `projectRemoteInboxBatch(..., { continueOnBlocked: true })`).
3. **Mandatory Test Registration & Playwright `e2e/*.spec.ts` Parity:**
   - Every unit/integration test file under `src/` **MUST** export a `SuiteRunner` returning `{ passed, failed }` and be registered in `src/tests/runAllTests.ts` so `npm test` and `bun run test` execute it in CI.
   - Whenever you change any toolbar, button text, `<select>`, collapsible menu, or `aria-label`, search `e2e/*.spec.ts` for affected selectors, keep primary mobile controls at `min-h-11` (`44px`), preserve descriptive `aria-label`s when shortening visible button copy, and run the affected `npx playwright test e2e/<spec>.spec.ts` suites before finishing so GitHub Actions `WIRD Quality Gate` never fails or times out.

## Mandatory automatic documentation — no reminders
- Follow `docs/engineering/DOCUMENTATION_OPERATING_STANDARD.md` on every request, including requests outside the existing roadmap.
- Record new requirements and acceptance criteria in the unified roadmap or a scoped requirement before substantial work.
- At meaningful checkpoints and before finishing/pausing, replace the live queue and leading master-state snapshot, update roadmap/specialist docs, append evidence to the canonical work log, and update owner actions as applicable.
- Never leave multiple competing current-state summaries. Replace stale current snapshots; preserve the work log as append-only history and label older snapshots historical.
- New chats/agents bootstrap from repository docs and refresh live platform evidence. Conversation memory is not authoritative.
- Documentation closeout is part of acceptance. If interrupted, record IN PROGRESS/BLOCKED and exact remaining documentation actions.
