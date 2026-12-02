import { LocalSyncOutbox, type SyncCollection } from './localSyncOutbox';
import { StorageService } from './storageService';
import { withApplyingRemoteSyncGuardSync } from './syncTombstoneRegistry';
import { areRuqyahLegacyBaselinesCompatible, isValidRuqyahProgressSnapshotV2 } from './ruqyahProgressSchema';
import type { RuqyahProgressSnapshot } from './ruqyahProgressSchema';
import type {
  JournalEvent,
  RemoteInboxEvent,
  RemoteRevisionSnapshot,
  RemoteProjectionIntent
} from './indexedDbSyncJournal';

export type RemoteProjectionDecision =
  | 'apply'
  | 'already_applied'
  | 'blocked_pending_local'
  | 'blocked_base_revision'
  | 'blocked_tombstone';

export interface RemoteProjectionState {
  cachedRevision: number | null;
  hasPendingLocalMutation: boolean;
  localProjectionEmpty: boolean;
  remoteCollectionInitialized?: boolean;
}

/** Generic conflict gate; V2 Ruqyah counters use a dedicated convergent merge path below. */
export function decideRemoteProjection(
  event: Pick<RemoteInboxEvent, 'baseRevision' | 'revision' | 'operation'>,
  state: RemoteProjectionState
): RemoteProjectionDecision {
  if (state.cachedRevision !== null && state.cachedRevision >= event.revision) {
    return 'already_applied';
  }
  if (state.hasPendingLocalMutation) return 'blocked_pending_local';
  if (event.operation === 'tombstone') return 'blocked_tombstone';
  if (state.cachedRevision !== null && state.cachedRevision === event.baseRevision) {
    return 'apply';
  }
  if (state.cachedRevision === null && event.baseRevision === 0 &&
      (state.localProjectionEmpty || state.remoteCollectionInitialized === true)) {
    return 'apply';
  }
  return 'blocked_base_revision';
}

export interface RemoteProjectionBatchResult {
  projectedCount: number;
  blockedAtSequence: number | null;
  reason: Exclude<RemoteProjectionDecision, 'apply' | 'already_applied'> | 'projection_failed' | null;
  skippedBlockedCount?: number;
}

export interface RemoteProjectionBatchOptions {
  /**
   * When true, a single blocked or malformed remote event is archived into
   * `STORE_PROJECTION_CONFLICTS` and skipped so subsequent events for independent
   * collections apply immediately without Head-of-Line blocking.
   * Defaults to `false` to preserve strict single-cursor behavior in direct callers.
   */
  continueOnBlocked?: boolean;
  skipBlockedEvent?: (
    event: RemoteInboxEvent,
    reason: string,
    localSnapshot: Record<string, string | null>
  ) => Promise<boolean>;
}

export interface RemoteProjectionDependencies {
  getRemoteProjectionCursor(): Promise<number>;
  listRemoteInboxAfter(sequence: number, limit: number): Promise<RemoteInboxEvent[]>;
  getRemoteRevision(collection: SyncCollection, documentId: string): Promise<RemoteRevisionSnapshot | null>;
  hasPendingForCollection(collection: SyncCollection): Promise<boolean>;
  hasPendingForDocument?(collection: SyncCollection, documentId: string): Promise<boolean>;
  isRemoteCollectionInitialized(collection: SyncCollection): Promise<boolean>;
  isLocalProjectionEmpty(collection: SyncCollection): boolean;
  applyJournalEvent(event: JournalEvent): boolean;
  setRemoteRevisionFromRemote(collection: SyncCollection, documentId: string, revision: number): Promise<boolean>;
  markRemoteProjected(sequence: number): Promise<boolean>;
  markRemoteCollectionInitialized(collection: SyncCollection): Promise<boolean>;
  getLocalProjectionSnapshot(collection: SyncCollection): Record<string, string | null>;
  saveProjectionConflict(
    event: RemoteInboxEvent,
    reason: string,
    localSnapshot: Record<string, string | null>
  ): Promise<boolean>;
  getRemoteProjectionIntent(): Promise<RemoteProjectionIntent | null>;
  prepareRemoteProjection(intent: RemoteProjectionIntent): Promise<boolean>;
  finalizeRemoteProjection(intent: RemoteProjectionIntent, applyProjection: () => boolean): Promise<boolean>;
  getLocalRuqyahProgressSnapshot?(): RuqyahProgressSnapshot | null;
  finalizeRuqyahProgressMerge?(
    intent: RemoteProjectionIntent,
    applyMergedProjection: (event: JournalEvent) => boolean
  ): Promise<boolean>;
}

const defaultDependencies: RemoteProjectionDependencies = {
  getRemoteProjectionCursor: () => LocalSyncOutbox.getRemoteProjectionCursor(),
  listRemoteInboxAfter: (sequence, limit) => LocalSyncOutbox.listRemoteInboxAfter(sequence, limit),
  getRemoteRevision: (collection, documentId) => LocalSyncOutbox.getRemoteRevision(collection, documentId),
  hasPendingForCollection: collection => LocalSyncOutbox.hasPendingForCollection(collection),
  hasPendingForDocument: (collection, documentId) => LocalSyncOutbox.hasPendingForDocument(collection, documentId),
  isRemoteCollectionInitialized: collection => LocalSyncOutbox.isRemoteCollectionInitialized(collection),
  isLocalProjectionEmpty: collection => StorageService.isLocalProjectionEmpty(collection),
  applyJournalEvent: event => withApplyingRemoteSyncGuardSync(() => StorageService.applyJournalEvent(event)),
  setRemoteRevisionFromRemote: (collection, documentId, revision) =>
    LocalSyncOutbox.setRemoteRevisionFromRemote(collection, documentId, revision),
  markRemoteProjected: sequence => LocalSyncOutbox.markRemoteProjected(sequence),
  markRemoteCollectionInitialized: collection => LocalSyncOutbox.markRemoteCollectionInitialized(collection),
  getLocalProjectionSnapshot: collection => StorageService.getLocalProjectionSnapshot(collection),
  saveProjectionConflict: (event, reason, localSnapshot) =>
    LocalSyncOutbox.saveProjectionConflict(event, reason, localSnapshot),
  getRemoteProjectionIntent: () => LocalSyncOutbox.getRemoteProjectionIntent(),
  prepareRemoteProjection: intent => LocalSyncOutbox.prepareRemoteProjection(intent),
  finalizeRemoteProjection: (intent, applyProjection) =>
    LocalSyncOutbox.finalizeRemoteProjection(intent, applyProjection),
  getLocalRuqyahProgressSnapshot: () => StorageService.getRuqyahProgressSnapshot(),
  finalizeRuqyahProgressMerge: (intent, applyMergedProjection) =>
    LocalSyncOutbox.finalizeRuqyahProgressMerge(intent, applyMergedProjection)
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function captureLocalProjectionSnapshot(
  event: RemoteInboxEvent,
  transactionCollections: SyncCollection[],
  dependencies: RemoteProjectionDependencies
): Record<string, string | null> {
  const snapshot: Record<string, string | null> = {};
  for (const collection of new Set<SyncCollection>([event.collection, ...transactionCollections])) {
    Object.assign(snapshot, dependencies.getLocalProjectionSnapshot(collection));
  }
  return snapshot;
}

async function archiveBlockedProjection(
  event: RemoteInboxEvent,
  reason: string,
  transactionCollections: SyncCollection[],
  dependencies: RemoteProjectionDependencies,
  snapshot?: Record<string, string | null>
): Promise<boolean> {
  return dependencies.saveProjectionConflict(
    event,
    reason,
    snapshot || captureLocalProjectionSnapshot(event, transactionCollections, dependencies)
  );
}

function readTransactionCollections(event: RemoteInboxEvent): SyncCollection[] {
  if (event.collection !== 'syncMeta' || !isRecord(event.payload.transaction) ||
      !Array.isArray(event.payload.transaction.operations)) return [];
  const allowed = new Set<SyncCollection>([
    'profile', 'plans', 'enginePlans', 'portions',
    'weakVerses', 'tests', 'activityEvents', 'ruqyahProgress', 'syncMeta'
  ]);
  const collections = new Set<SyncCollection>();
  for (const operation of event.payload.transaction.operations) {
    if (!isRecord(operation) || typeof operation.collection !== 'string' ||
        !allowed.has(operation.collection as SyncCollection)) {
      throw new Error('REMOTE_TRANSACTION_COLLECTION_INVALID');
    }
    collections.add(operation.collection as SyncCollection);
  }
  return [...collections];
}

/**
 * Apply remote events in server order. A conflict leaves the event in the
 * durable inbox and does not advance the projection cursor, preserving both
 * local and remote bytes until an explicit reconciliation path exists.
 *
 * Dependencies are injectable so the conflict policy and cursor behavior can
 * be tested without a live Firebase account.
 */
export async function projectRemoteInboxBatch(
  limit: number = 100,
  dependencies: RemoteProjectionDependencies = defaultDependencies,
  options: RemoteProjectionBatchOptions = {}
): Promise<RemoteProjectionBatchResult> {
  const cursor = await dependencies.getRemoteProjectionCursor();
  const events = await dependencies.listRemoteInboxAfter(cursor, limit);
  let projectedCount = 0;
  let skippedBlockedCount = 0;
  const continueOnBlocked = Boolean(options.continueOnBlocked);
  const skipBlocked =
    options.skipBlockedEvent ??
    ((evt, reason, snapshot) =>
      LocalSyncOutbox.quarantineBlockedRemoteInboxEvent(evt.serverSequence, reason, snapshot));

  const handleBlockedOrContinue = async (
    remoteEvent: RemoteInboxEvent,
    reason: Exclude<RemoteProjectionDecision, 'apply' | 'already_applied'> | 'projection_failed',
    transactionCollections: SyncCollection[],
    preSnapshot?: Record<string, string | null>
  ): Promise<'continue' | RemoteProjectionBatchResult> => {
    const snapshot =
      preSnapshot || captureLocalProjectionSnapshot(remoteEvent, transactionCollections, dependencies);
    if (continueOnBlocked) {
      const skipped = await skipBlocked(remoteEvent, reason, snapshot).catch(() => false);
      if (skipped || (await dependencies.getRemoteProjectionCursor()) >= remoteEvent.serverSequence) {
        skippedBlockedCount++;
        return 'continue';
      }
    }
    return {
      projectedCount,
      blockedAtSequence: remoteEvent.serverSequence,
      reason,
      ...(skippedBlockedCount > 0 ? { skippedBlockedCount } : {}),
    };
  };

  for (const remoteEvent of events) {
    const cached = await dependencies.getRemoteRevision(
      remoteEvent.collection,
      remoteEvent.documentId
    );
    let hasPendingLocalMutation = dependencies.hasPendingForDocument
      ? await dependencies.hasPendingForDocument(remoteEvent.collection, remoteEvent.documentId)
      : await dependencies.hasPendingForCollection(remoteEvent.collection);
    const remoteCollectionInitialized = await dependencies.isRemoteCollectionInitialized(remoteEvent.collection);
    let localProjectionEmpty = dependencies.isLocalProjectionEmpty(remoteEvent.collection);
    let transactionCollections: SyncCollection[] = [];
    try {
      transactionCollections = readTransactionCollections(remoteEvent);
    } catch {
      if (continueOnBlocked) {
        const outcome = await handleBlockedOrContinue(remoteEvent, 'projection_failed', []);
        if (outcome === 'continue') continue;
        return outcome;
      }
      throw new Error('REMOTE_TRANSACTION_COLLECTION_INVALID');
    }

    if (remoteEvent.collection === 'syncMeta' && transactionCollections.length > 0) {
      localProjectionEmpty = true;
      for (const collection of transactionCollections) {
        const initialized = await dependencies.isRemoteCollectionInitialized(collection);
        if (await dependencies.hasPendingForCollection(collection)) {
          hasPendingLocalMutation = true;
        }
        if (!dependencies.isLocalProjectionEmpty(collection) && !initialized) {
          localProjectionEmpty = false;
        }
      }
    }

    const intent = await dependencies.getRemoteProjectionIntent();
    const isResumingThisProjection = !!intent &&
      intent.sequence === remoteEvent.serverSequence &&
      intent.eventId === remoteEvent.eventId &&
      intent.collection === remoteEvent.collection &&
      intent.documentId === remoteEvent.documentId &&
      intent.revision === remoteEvent.revision;
    if (intent && !isResumingThisProjection) {
      await archiveBlockedProjection(remoteEvent, 'projection_failed', transactionCollections, dependencies);
      if (await dependencies.getRemoteProjectionCursor() >= remoteEvent.serverSequence) {
        projectedCount++;
        continue;
      }
      const outcome = await handleBlockedOrContinue(remoteEvent, 'projection_failed', transactionCollections);
      if (outcome === 'continue') continue;
      return outcome;
    }

    const isConvergentAuxiliaryEvent =
      remoteEvent.collection === 'syncMeta' &&
      remoteEvent.operation === 'upsert' &&
      ((remoteEvent.documentId === 'auxiliaryDomainsV1' && isRecord(remoteEvent.payload.auxiliarySnapshot)) ||
       (remoteEvent.documentId === 'accountCloudVaultV4' && isRecord(remoteEvent.payload.vaultBundle)));

    const rawDecision = isResumingThisProjection
      ? (hasPendingLocalMutation
          ? 'blocked_pending_local'
          : remoteEvent.operation === 'tombstone'
            ? 'blocked_tombstone'
            : cached?.revision !== undefined && cached.revision !== null && cached.revision >= remoteEvent.revision
              ? 'already_applied'
              : 'apply')
      : decideRemoteProjection(remoteEvent, {
          cachedRevision: cached?.revision ?? null,
          hasPendingLocalMutation,
          localProjectionEmpty,
          remoteCollectionInitialized
        });

    const decision =
      isConvergentAuxiliaryEvent && rawDecision === 'blocked_base_revision' && !hasPendingLocalMutation
        ? 'apply'
        : rawDecision;

    const localRuqyahSnapshot = remoteEvent.collection === 'ruqyahProgress'
      ? dependencies.getLocalRuqyahProgressSnapshot?.() ?? null
      : null;
    const canMergeRuqyahCounters = remoteEvent.collection === 'ruqyahProgress' &&
      remoteEvent.documentId === 'snapshot' &&
      remoteEvent.operation === 'upsert' &&
      hasPendingLocalMutation &&
      (cached?.revision ?? 0) < remoteEvent.revision &&
      !!dependencies.finalizeRuqyahProgressMerge &&
      isValidRuqyahProgressSnapshotV2(localRuqyahSnapshot) &&
      isValidRuqyahProgressSnapshotV2(remoteEvent.payload.snapshot) &&
      areRuqyahLegacyBaselinesCompatible(localRuqyahSnapshot, remoteEvent.payload.snapshot);

    if (canMergeRuqyahCounters) {
      const preProjectionSnapshot = captureLocalProjectionSnapshot(remoteEvent, [], dependencies);
      const archived = await archiveBlockedProjection(
        remoteEvent,
        'blocked_pending_local',
        [],
        dependencies,
        preProjectionSnapshot
      );
      if (!archived) {
        const outcome = await handleBlockedOrContinue(remoteEvent, 'blocked_pending_local', [], preProjectionSnapshot);
        if (outcome === 'continue') continue;
        return outcome;
      }

      const projectionIntent: RemoteProjectionIntent = {
        sequence: remoteEvent.serverSequence,
        eventId: remoteEvent.eventId,
        collection: remoteEvent.collection,
        documentId: remoteEvent.documentId,
        revision: remoteEvent.revision,
        initializedCollections: []
      };
      const prepared = isResumingThisProjection ||
        await dependencies.prepareRemoteProjection(projectionIntent);
      if (!prepared) {
        await archiveBlockedProjection(remoteEvent, 'projection_failed', [], dependencies, preProjectionSnapshot);
        const outcome = await handleBlockedOrContinue(remoteEvent, 'projection_failed', [], preProjectionSnapshot);
        if (outcome === 'continue') continue;
        return outcome;
      }
      let finalized = false;
      try {
        finalized = await dependencies.finalizeRuqyahProgressMerge!(
          projectionIntent,
          mergedEvent => dependencies.applyJournalEvent(mergedEvent)
        );
      } catch {
        finalized = false;
      }
      if (!finalized) {
        await archiveBlockedProjection(remoteEvent, 'projection_failed', [], dependencies, preProjectionSnapshot);
        const outcome = await handleBlockedOrContinue(remoteEvent, 'projection_failed', [], preProjectionSnapshot);
        if (outcome === 'continue') continue;
        return outcome;
      }
      projectedCount++;
      continue;
    }

    if (decision === 'already_applied') {
      if (isResumingThisProjection && intent) {
        const finalized = await dependencies.finalizeRemoteProjection(intent, () => true);
        if (!finalized) {
          await archiveBlockedProjection(remoteEvent, 'projection_failed', transactionCollections, dependencies);
          if (await dependencies.getRemoteProjectionCursor() >= remoteEvent.serverSequence) {
            projectedCount++;
            continue;
          }
          const outcome = await handleBlockedOrContinue(remoteEvent, 'projection_failed', transactionCollections);
          if (outcome === 'continue') continue;
          return outcome;
        }
      } else {
        const marked = await dependencies.markRemoteProjected(remoteEvent.serverSequence);
        if (!marked) {
          await archiveBlockedProjection(remoteEvent, 'projection_failed', transactionCollections, dependencies);
          if (await dependencies.getRemoteProjectionCursor() >= remoteEvent.serverSequence) {
            projectedCount++;
            continue;
          }
          const outcome = await handleBlockedOrContinue(remoteEvent, 'projection_failed', transactionCollections);
          if (outcome === 'continue') continue;
          return outcome;
        }
      }
      projectedCount++;
      continue;
    }
    if (decision !== 'apply') {
      const archived = await archiveBlockedProjection(
        remoteEvent,
        decision,
        transactionCollections,
        dependencies
      );
      if (await dependencies.getRemoteProjectionCursor() >= remoteEvent.serverSequence) {
        projectedCount++;
        continue;
      }
      const outcome = await handleBlockedOrContinue(
        remoteEvent,
        archived ? decision : 'projection_failed',
        transactionCollections
      );
      if (outcome === 'continue') continue;
      return outcome;
    }

    const localEvent: JournalEvent = {
      key: remoteEvent.uid + ':' + remoteEvent.eventId,
      uid: remoteEvent.uid,
      eventId: remoteEvent.eventId,
      mutationId: remoteEvent.mutationId,
      eventType: 'domain-mutation',
      collection: remoteEvent.collection,
      documentId: remoteEvent.documentId,
      operation: 'upsert',
      schemaVersion: 1,
      clientUpdatedAtMs: remoteEvent.occurredAtMs,
      createdAtMs: remoteEvent.occurredAtMs,
      deviceId: remoteEvent.deviceId,
      payload: remoteEvent.payload,
      fingerprint: remoteEvent.fingerprint,
      sequence: remoteEvent.serverSequence,
      baseRevision: remoteEvent.baseRevision,
      projectionRequired: true
    };

    const projectionIntent: RemoteProjectionIntent = {
      sequence: remoteEvent.serverSequence,
      eventId: remoteEvent.eventId,
      collection: remoteEvent.collection,
      documentId: remoteEvent.documentId,
      revision: remoteEvent.revision,
      initializedCollections: transactionCollections
    };
    const preProjectionSnapshot = captureLocalProjectionSnapshot(
      remoteEvent,
      transactionCollections,
      dependencies
    );
    const prepared = await dependencies.prepareRemoteProjection(projectionIntent);
    if (!prepared) {
      await archiveBlockedProjection(
        remoteEvent,
        'projection_failed',
        transactionCollections,
        dependencies,
        preProjectionSnapshot
      );
      if (await dependencies.getRemoteProjectionCursor() >= remoteEvent.serverSequence) {
        projectedCount++;
        continue;
      }
      const outcome = await handleBlockedOrContinue(remoteEvent, 'projection_failed', transactionCollections, preProjectionSnapshot);
      if (outcome === 'continue') continue;
      return outcome;
    }

    // The actual storage write runs synchronously inside the journal's
    // finalization transaction. This serializes it against competing tabs
    // and local outbox writes; a crash leaves the durable intent recoverable.
    const finalized = await dependencies.finalizeRemoteProjection(
      projectionIntent,
      () => dependencies.applyJournalEvent(localEvent)
    );
    if (!finalized) {
      await archiveBlockedProjection(
        remoteEvent,
        'projection_failed',
        transactionCollections,
        dependencies,
        preProjectionSnapshot
      );
      if (await dependencies.getRemoteProjectionCursor() >= remoteEvent.serverSequence) {
        projectedCount++;
        continue;
      }
      const outcome = await handleBlockedOrContinue(remoteEvent, 'projection_failed', transactionCollections, preProjectionSnapshot);
      if (outcome === 'continue') continue;
      return outcome;
    }

    projectedCount++;
  }

  if (projectedCount > 0 && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('wird:cloud-sync-applied'));
  }

  return {
    projectedCount,
    blockedAtSequence: null,
    reason: null,
    ...(skippedBlockedCount > 0 ? { skippedBlockedCount } : {}),
  };
}
