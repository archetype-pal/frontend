import type { Annotation as A9sAnnotation } from '@/components/manuscript/manuscript-annotorious';
import type {
  A9sWithMeta,
  AnnotationEditorDirtyState,
  AnnotationEditorRecord,
  AnnotationEditorRecordMap,
} from '@/types/annotation-viewer';

import { isDbId } from '@/lib/annotation-popup-utils';
import { errorMessage } from '@/lib/error-message';
import { isTextRegionAnnotation } from '@/lib/manuscript-viewer-annotation-types';

function toA9sWithMeta(annotation: A9sAnnotation): A9sWithMeta {
  return annotation as A9sWithMeta;
}

function getHydratedDirtyState(annotation: A9sAnnotation): AnnotationEditorDirtyState {
  return isDbId(annotation.id) ? 'clean' : 'created';
}

export function createEditorRecord(
  annotation: A9sAnnotation,
  dirtyState: AnnotationEditorDirtyState = getHydratedDirtyState(annotation)
): AnnotationEditorRecord {
  return {
    id: annotation.id,
    annotation: toA9sWithMeta(annotation),
    source: isDbId(annotation.id) ? 'persisted' : 'draft',
    dirtyState,
    isDeleted: dirtyState === 'deleted',
    lastTouchedAt: Date.now(),
  };
}

export function buildHydratedEditorRecordMap(
  annotations: A9sAnnotation[]
): AnnotationEditorRecordMap {
  return annotations.reduce<AnnotationEditorRecordMap>((acc, annotation) => {
    acc[annotation.id] = createEditorRecord(annotation);
    return acc;
  }, {});
}

export function countDirtyEditorRecords(records: AnnotationEditorRecordMap): number {
  return Object.values(records).filter((record) => record.dirtyState !== 'clean').length;
}

export function markAnnotationCreated(
  records: AnnotationEditorRecordMap,
  annotation: A9sAnnotation
): AnnotationEditorRecordMap {
  return {
    ...records,
    [annotation.id]: createEditorRecord(annotation, 'created'),
  };
}

export function markAnnotationUpdated(
  records: AnnotationEditorRecordMap,
  annotation: A9sAnnotation
): AnnotationEditorRecordMap {
  const existing = records[annotation.id];

  if (!existing) {
    return markAnnotationCreated(records, annotation);
  }

  const nextDirtyState: AnnotationEditorDirtyState =
    existing.dirtyState === 'created' || existing.source === 'draft' ? 'created' : 'updated';

  return {
    ...records,
    [annotation.id]: {
      ...existing,
      annotation: toA9sWithMeta(annotation),
      dirtyState: nextDirtyState,
      isDeleted: false,
      lastTouchedAt: Date.now(),
    },
  };
}

export function markAnnotationDeleted(
  records: AnnotationEditorRecordMap,
  annotationId: string
): AnnotationEditorRecordMap {
  const existing = records[annotationId];
  if (!existing) return records;

  // Draft-only annotations can simply disappear locally.
  if (existing.source === 'draft') {
    const next = { ...records };
    delete next[annotationId];
    return next;
  }

  // Persisted annotations stay in state, marked deleted, until saveAll sends the delete.
  return {
    ...records,
    [annotationId]: {
      ...existing,
      dirtyState: 'deleted',
      isDeleted: true,
      lastTouchedAt: Date.now(),
    },
  };
}

export interface SaveResultPartition {
  succeededUpsertRecordIds: Set<string>;
  failedUpsertRecordIds: Set<string>;
  succeededDeleteRecordIds: Set<string>;
  failedDeleteRecordIds: Set<string>;
  succeededCreatedCount: number;
  succeededUpdatedCount: number;
  succeededDeletedCount: number;
  firstError: string | null;
}

// Pair settled save promises with their source records and tally outcomes.
// Lets the caller distinguish "5 of 6 succeeded" from "all failed" so
// partial successes keep their server-side commits and failures stay
// dirty for retry.
export function partitionSaveResults(
  upsertRecords: AnnotationEditorRecord[],
  upsertResults: PromiseSettledResult<unknown>[],
  deleteRecords: AnnotationEditorRecord[],
  deleteResults: PromiseSettledResult<unknown>[]
): SaveResultPartition {
  const partition: SaveResultPartition = {
    succeededUpsertRecordIds: new Set(),
    failedUpsertRecordIds: new Set(),
    succeededDeleteRecordIds: new Set(),
    failedDeleteRecordIds: new Set(),
    succeededCreatedCount: 0,
    succeededUpdatedCount: 0,
    succeededDeletedCount: 0,
    firstError: null,
  };

  const captureError = (reason: unknown) => {
    if (partition.firstError) return;
    partition.firstError = errorMessage(reason);
  };

  upsertRecords.forEach((record, index) => {
    const result = upsertResults[index];
    if (!result) return;
    if (result.status === 'fulfilled') {
      partition.succeededUpsertRecordIds.add(record.id);
      if (record.dirtyState === 'created') partition.succeededCreatedCount += 1;
      else if (record.dirtyState === 'updated') partition.succeededUpdatedCount += 1;
    } else {
      partition.failedUpsertRecordIds.add(record.id);
      captureError(result.reason);
    }
  });

  deleteRecords.forEach((record, index) => {
    const result = deleteResults[index];
    if (!result) return;
    if (result.status === 'fulfilled') {
      partition.succeededDeleteRecordIds.add(record.id);
      partition.succeededDeletedCount += 1;
    } else {
      partition.failedDeleteRecordIds.add(record.id);
      captureError(result.reason);
    }
  });

  return partition;
}

/** The records after a save, from the save's own answers: a new box gets the id it was stored under. */
export function recordSavedAnnotations(
  records: AnnotationEditorRecordMap,
  upsertRecords: AnnotationEditorRecord[],
  upsertResults: PromiseSettledResult<{ id: number }>[],
  { succeededUpsertRecordIds, succeededDeleteRecordIds }: SaveResultPartition
): AnnotationEditorRecordMap {
  const next = { ...records };
  succeededDeleteRecordIds.forEach((id) => delete next[id]);
  upsertRecords.forEach((record, index) => {
    const result = upsertResults[index];
    if (!succeededUpsertRecordIds.has(record.id) || result?.status !== 'fulfilled') return;
    delete next[record.id];
    const id = `db:${result.value.id}`;
    const { _meta } = record.annotation;
    // The kind the server gives a saved glyph; 'public' is a draft's.
    const annotationType = _meta?.annotationType === 'public' ? 'image' : _meta?.annotationType;
    next[id] = createEditorRecord(
      { ...record.annotation, id, _meta: { ..._meta, annotationType } },
      'clean'
    );
  });
  return next;
}

/** Work the server does not have yet. Text regions save themselves, so they are never part of it. */
export function unsavedEditorRecords(records: AnnotationEditorRecordMap): AnnotationEditorRecord[] {
  return Object.values(records).filter(
    (record) => record.dirtyState !== 'clean' && !isTextRegionAnnotation(record.annotation)
  );
}

export function liveAnnotations(records: AnnotationEditorRecordMap): A9sAnnotation[] {
  return Object.values(records)
    .filter((record) => !record.isDeleted)
    .map((record) => record.annotation);
}

// Overlay unsaved records on top of a server refresh (after a partial save, a
// load, or a link to a phrase), so they stay dirty and visible. Server state is
// authoritative for the rest; these keep the user's in-flight edits.
export function mergeUnsavedRecordsIntoRefresh(
  refreshedMap: AnnotationEditorRecordMap,
  unsavedRecords: AnnotationEditorRecord[]
): AnnotationEditorRecordMap {
  if (unsavedRecords.length === 0) return refreshedMap;
  const next = { ...refreshedMap };
  for (const record of unsavedRecords) {
    next[record.id] = record;
  }
  return next;
}
