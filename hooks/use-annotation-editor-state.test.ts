import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  useAnnotationEditorState,
  type UseAnnotationEditorStateArgs,
} from './use-annotation-editor-state';
import type { A9sWithMeta } from '@/types/annotation-viewer';
import { makeAnnotation, makeBackendGraph, makeCaps } from '@/test/annotation-fixtures';

vi.mock('@/services/annotations', () => ({
  createViewerAnnotation: vi.fn(),
  updateViewerAnnotation: vi.fn(),
  deleteViewerAnnotation: vi.fn(),
  fetchAnnotationsForImage: vi.fn(),
}));

import {
  createViewerAnnotation,
  deleteViewerAnnotation,
  fetchAnnotationsForImage,
} from '@/services/annotations';

function makeArgs(
  overrides: Partial<UseAnnotationEditorStateArgs> = {}
): UseAnnotationEditorStateArgs {
  return {
    isAuthenticated: true,
    manuscriptImage: { id: 42 } as UseAnnotationEditorStateArgs['manuscriptImage'],
    imageHeight: 100,
    allographNameById: new Map(),
    viewerCapabilities: makeCaps(),
    canViewEditorialControls: true,
    canPersistAnnotationKind: () => true,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useAnnotationEditorState — initial state + derived', () => {
  it('starts empty: no records, empty snapshot, dirtyCount=0, !isDirty', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    expect(result.current.editorRecords).toEqual({});
    expect(result.current.a9sSnapshot).toEqual([]);
    expect(result.current.dirtyCount).toBe(0);
    expect(result.current.isDirty).toBe(false);
  });

  it('a9sSnapshot is derived: filters out deleted records', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.resetFrom([makeAnnotation('db:1'), makeAnnotation('db:2')]);
    });
    expect(result.current.a9sSnapshot.map((a) => a.id).sort()).toEqual(['db:1', 'db:2']);

    act(() => {
      result.current.markDeleted('db:1');
    });
    expect(result.current.a9sSnapshot.map((a) => a.id)).toEqual(['db:2']);
    // The record stays in the map (persisted-deleted), just hidden from snapshot.
    expect(result.current.editorRecords['db:1']).toBeDefined();
    expect(result.current.editorRecords['db:1'].isDeleted).toBe(true);
  });

  it('getCanonicalAnnotation returns the record annotation when present, input otherwise', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    const original = makeAnnotation('db:1', { allographId: 5 });
    act(() => {
      result.current.resetFrom([original]);
    });
    act(() => {
      result.current.markUpdated(makeAnnotation('db:1', { allographId: 99 }));
    });
    // Stale input → returns the canonical (latest) annotation.
    const canonical = result.current.getCanonicalAnnotation(original);
    expect(canonical._meta?.allographId).toBe(99);

    // Unknown annotation → returns input.
    const stranger = makeAnnotation('unknown');
    expect(result.current.getCanonicalAnnotation(stranger)).toBe(stranger);
  });
});

describe('mark* mutations', () => {
  it('markCreated marks a fresh draft as created (dirty)', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.markCreated(makeAnnotation('local-1'));
    });
    expect(result.current.dirtyCount).toBe(1);
    expect(result.current.editorRecords['local-1'].dirtyState).toBe('created');
  });

  it('markUpdated (immediate) flips a persisted record to updated', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.resetFrom([makeAnnotation('db:1')]);
    });
    act(() => {
      result.current.markUpdated(makeAnnotation('db:1', { allographId: 5 }));
    });
    expect(result.current.editorRecords['db:1'].dirtyState).toBe('updated');
  });

  it('markUpdated debounced buffers and flushes on the trailing edge', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.resetFrom([makeAnnotation('db:1', { allographId: 1 })]);
    });

    // Fire many drag-frame updates rapidly.
    act(() => {
      result.current.markUpdated(makeAnnotation('db:1', { allographId: 2 }), { debounced: true });
      result.current.markUpdated(makeAnnotation('db:1', { allographId: 3 }), { debounced: true });
      result.current.markUpdated(makeAnnotation('db:1', { allographId: 4 }), { debounced: true });
    });
    // Buffered → record's annotation still reflects the pre-debounce value.
    expect(
      (result.current.editorRecords['db:1'].annotation as A9sWithMeta)._meta?.allographId
    ).toBe(1);

    // Advance past the flush window.
    act(() => {
      vi.advanceTimersByTime(60);
    });
    // After flush, only the last value is committed (merged on top of prior).
    expect(
      (result.current.editorRecords['db:1'].annotation as A9sWithMeta)._meta?.allographId
    ).toBe(4);
  });

  it('markDeleted on a draft removes it outright; on a persisted record marks isDeleted', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.markCreated(makeAnnotation('local-1'));
      result.current.resetFrom([makeAnnotation('db:1')]);
    });

    act(() => {
      result.current.markDeleted('db:1');
    });
    expect(result.current.editorRecords['db:1']?.isDeleted).toBe(true);

    act(() => {
      result.current.markCreated(makeAnnotation('local-2'));
      result.current.markDeleted('local-2');
    });
    expect(result.current.editorRecords['local-2']).toBeUndefined();
  });
});

describe('saveAll — early-return outcomes', () => {
  it('returns no-token when signed out', async () => {
    const { result } = renderHook(() =>
      useAnnotationEditorState(makeArgs({ isAuthenticated: false }))
    );
    await expect(result.current.saveAll()).resolves.toEqual({ kind: 'no-token' });
  });

  it('returns no-image when manuscriptImage is null', async () => {
    const { result } = renderHook(() =>
      useAnnotationEditorState(makeArgs({ manuscriptImage: null }))
    );
    await expect(result.current.saveAll()).resolves.toEqual({ kind: 'no-image' });
  });

  it('returns no-capability when neither persist flag is set', async () => {
    const { result } = renderHook(() =>
      useAnnotationEditorState(
        makeArgs({
          viewerCapabilities: makeCaps({
            canPersistPublicAnnotations: false,
            canPersistEditorialAnnotations: false,
          }),
        })
      )
    );
    await expect(result.current.saveAll()).resolves.toEqual({ kind: 'no-capability' });
  });

  it('returns no-changes when nothing is dirty', async () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.resetFrom([makeAnnotation('db:1')]);
    });
    await expect(result.current.saveAll()).resolves.toEqual({ kind: 'no-changes' });
  });

  it('keeps text-region records clean when generic mutation methods are called', async () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.resetFrom([
        makeAnnotation('db:1', { annotationType: 'text' }),
        makeAnnotation('db:2', { annotationType: 'text' }),
        makeAnnotation('db:3', { annotationType: 'text' }),
        makeAnnotation('db:4', { annotationType: 'text' }),
        makeAnnotation('db:5', { annotationType: 'text' }),
        makeAnnotation('db:6', { annotationType: 'text' }),
      ]);
      result.current.markUpdated(makeAnnotation('db:1'), { debounced: true });
      result.current.markDeleted('db:2');
      result.current.markUpdated(makeAnnotation('db:3'));
      result.current.replaceLocalAnnotation('db:4', makeAnnotation('db:4'));
      result.current.markManyUpdated([makeAnnotation('db:5')]);
      result.current.markCreated(makeAnnotation('db:6'));
      vi.advanceTimersByTime(60);
    });

    expect(result.current.isDirty).toBe(false);
    await expect(result.current.saveAll()).resolves.toEqual({ kind: 'no-changes' });
    expect(createViewerAnnotation).not.toHaveBeenCalled();
    expect(deleteViewerAnnotation).not.toHaveBeenCalled();
    expect(fetchAnnotationsForImage).not.toHaveBeenCalled();
  });
});

describe('saveAll — network outcomes', () => {
  it('saves only the records it is asked to, and keeps the rest unsaved', async () => {
    vi.mocked(createViewerAnnotation).mockResolvedValue(makeBackendGraph(7));
    vi.mocked(fetchAnnotationsForImage).mockResolvedValue([]);
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.resetFrom([makeAnnotation('db:1')]);
      result.current.markCreated(makeAnnotation('accepted', { allographId: 5, suggestionId: 77 }));
      result.current.markCreated(makeAnnotation('other', { allographId: 5 }));
      result.current.markDeleted('db:1');
    });

    await act(() => result.current.saveAll((r) => r.annotation._meta?.suggestionId === 77));

    expect(createViewerAnnotation).toHaveBeenCalledTimes(1);
    expect(createViewerAnnotation).toHaveBeenCalledWith(
      expect.objectContaining({ suggestion: 77 })
    );
    expect(deleteViewerAnnotation).not.toHaveBeenCalled();
    expect(Object.keys(result.current.editorRecords).sort()).toEqual(['db:1', 'other']);
  });

  it('all-succeeded: returns counts + seed, replaces records from refetch', async () => {
    vi.mocked(createViewerAnnotation).mockResolvedValue({ id: 100 } as never);
    vi.mocked(fetchAnnotationsForImage).mockImplementation(async (_id, _allo, type) =>
      type === 'image'
        ? [makeBackendGraph(100)]
        : type === 'text'
          ? [makeBackendGraph(200, 'text')]
          : []
    );

    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.markCreated(makeAnnotation('local-1'));
    });

    let outcome: Awaited<ReturnType<typeof result.current.saveAll>>;
    await act(async () => {
      outcome = await result.current.saveAll();
    });

    expect(outcome!.kind).toBe('all-succeeded');
    if (outcome!.kind !== 'all-succeeded') throw new Error('narrowing');
    expect(outcome!.counts).toEqual({ created: 1, updated: 0, deleted: 0 });
    expect(outcome!.seed.map((a) => a.id)).toEqual(['db:100', 'db:200']);
    // Records were replaced — original draft is gone, refetched record present.
    expect(result.current.editorRecords['local-1']).toBeUndefined();
    expect(result.current.editorRecords['db:100']).toBeDefined();
    expect(result.current.editorRecords['db:100'].dirtyState).toBe('clean');
    expect(result.current.editorRecords['db:200'].annotation._meta?.annotationType).toBe('text');
    expect(fetchAnnotationsForImage).toHaveBeenCalledWith('42', undefined, 'text', true);
  });

  it('all-failed: returns failed count + firstError; records stay dirty', async () => {
    vi.mocked(createViewerAnnotation).mockRejectedValue(new Error('500 internal'));

    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.markCreated(makeAnnotation('local-1'));
    });

    let outcome: Awaited<ReturnType<typeof result.current.saveAll>>;
    await act(async () => {
      outcome = await result.current.saveAll();
    });

    expect(outcome!.kind).toBe('all-failed');
    if (outcome!.kind !== 'all-failed') throw new Error('narrowing');
    expect(outcome!.failedCount).toBe(1);
    expect(outcome!.firstError).toBe('500 internal');
    // No refetch should have happened — server state unchanged.
    expect(fetchAnnotationsForImage).not.toHaveBeenCalled();
    // Record still dirty for retry.
    expect(result.current.editorRecords['local-1'].dirtyState).toBe('created');
  });

  it('partial: preserves failed records, replaces succeeded with server entries', async () => {
    // Two creates: first succeeds (→ db:100), second fails.
    vi.mocked(createViewerAnnotation)
      .mockResolvedValueOnce({ id: 100 } as never)
      .mockRejectedValueOnce(new Error('boom'));
    vi.mocked(fetchAnnotationsForImage).mockImplementation(async (_id, _allo, type) =>
      type === 'image' ? [makeBackendGraph(100)] : []
    );

    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.markCreated(makeAnnotation('local-1'));
      result.current.markCreated(makeAnnotation('local-2'));
    });

    let outcome: Awaited<ReturnType<typeof result.current.saveAll>>;
    await act(async () => {
      outcome = await result.current.saveAll();
    });

    expect(outcome!.kind).toBe('partial');
    if (outcome!.kind !== 'partial') throw new Error('narrowing');
    expect(outcome!.succeededCount).toBe(1);
    expect(outcome!.failedCount).toBe(1);

    // db:100 from server, local-2 preserved as dirty.
    expect(result.current.editorRecords['db:100']).toBeDefined();
    expect(result.current.editorRecords['local-2']).toBeDefined();
    expect(result.current.editorRecords['local-2'].dirtyState).toBe('created');
    // The succeeded local-1 record should be gone (server replaced it).
    expect(result.current.editorRecords['local-1']).toBeUndefined();
  });

  it('saved-but-refresh-failed: refetch throws after at least one success', async () => {
    vi.mocked(createViewerAnnotation).mockResolvedValue({ id: 100 } as never);
    vi.mocked(fetchAnnotationsForImage).mockRejectedValue(new Error('network'));

    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.markCreated(makeAnnotation('local-1'));
    });

    let outcome: Awaited<ReturnType<typeof result.current.saveAll>>;
    await act(async () => {
      outcome = await result.current.saveAll();
    });

    expect(outcome!.kind).toBe('saved-but-refresh-failed');
    if (outcome!.kind !== 'saved-but-refresh-failed') throw new Error('narrowing');
    expect(outcome!.succeededCount).toBe(1);
    expect(outcome!.message).toBe('network');
    // Known as saved, so a second save has nothing to store twice.
    expect(Object.keys(result.current.editorRecords)).toEqual(['db:100']);
    expect(outcome!.seed.map((a) => a.id)).toEqual(['db:100']);
    expect(result.current.dirtyCount).toBe(0);
  });

  it('skips delete tasks for records without a db id', async () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    // Persisted record (db:1) becomes marked deleted — goes through delete path.
    // A draft also marked-deleted (local-1) is removed in-place by markDeleted
    // and never reaches save. So saveAll has 1 delete to send.
    act(() => {
      result.current.resetFrom([makeAnnotation('db:1')]);
    });
    act(() => {
      result.current.markDeleted('db:1');
    });
    vi.mocked(deleteViewerAnnotation).mockResolvedValue(undefined as never);
    vi.mocked(fetchAnnotationsForImage).mockResolvedValue([]);

    await act(async () => {
      await result.current.saveAll();
    });
    expect(deleteViewerAnnotation).toHaveBeenCalledTimes(1);
  });

  it('skips upserts on records whose kind canPersistAnnotationKind rejects', async () => {
    const { result } = renderHook(() =>
      useAnnotationEditorState(
        makeArgs({
          canPersistAnnotationKind: () => false,
        })
      )
    );
    act(() => {
      result.current.markCreated(makeAnnotation('local-1'));
    });
    // No persistable candidates → no-changes (since nothing made it through).
    await expect(result.current.saveAll()).resolves.toEqual({ kind: 'no-changes' });
    expect(createViewerAnnotation).not.toHaveBeenCalled();
  });
});

describe('useAnnotationEditorState — refreshFrom', () => {
  it('keeps every kind of unsaved work and returns what to show', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.resetFrom(['db:1', 'db:2', 'db:3'].map((id) => makeAnnotation(id)));
    });
    act(() => {
      result.current.markUpdated(makeAnnotation('db:1', { allographId: 7 }));
      result.current.markDeleted('db:2');
      result.current.markCreated(makeAnnotation('draft:1', { allographId: 9 }));
    });

    let shown: A9sWithMeta[] = [];
    act(() => {
      shown = result.current.refreshFrom(
        ['db:1', 'db:2', 'db:3', 'db:4'].map((id) => makeAnnotation(id))
      ) as A9sWithMeta[];
    });

    expect(shown.map((a) => a.id).sort()).toEqual(['db:1', 'db:3', 'db:4', 'draft:1']);
    expect(shown.find((a) => a.id === 'db:1')?._meta?.allographId).toBe(7);
    expect(result.current.a9sSnapshot.map((a) => a.id).sort()).toEqual(
      shown.map((a) => a.id).sort()
    );
    expect(result.current.dirtyCount).toBe(3);
  });

  it('keeps a box confirmed while the first load was under way', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.markCreated(makeAnnotation('draft:1'));
    });
    act(() => {
      result.current.refreshFrom([makeAnnotation('db:1')]);
    });
    expect(result.current.editorRecords['draft:1'].dirtyState).toBe('created');
  });

  it('keeps a box confirmed in the same tick, before React has rendered it', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.markCreated(makeAnnotation('draft:1'));
      result.current.refreshFrom([makeAnnotation('db:1')]);
    });
    expect(Object.keys(result.current.editorRecords).sort()).toEqual(['db:1', 'draft:1']);
  });

  it('does not bring back a text region that was linked meanwhile', () => {
    const { result } = renderHook(() => useAnnotationEditorState(makeArgs()));
    act(() => {
      result.current.resetFrom([makeAnnotation('draft:region', { annotationType: 'text' })]);
    });
    act(() => {
      result.current.refreshFrom([makeAnnotation('db:5', { annotationType: 'text' })]);
    });
    expect(Object.keys(result.current.editorRecords)).toEqual(['db:5']);
  });
});
