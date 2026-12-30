import { describe, expect, it } from 'vitest';

import { describeSaveOutcome, standardSaveValidationError } from './manuscript-viewer-save';
import type { Annotation as A9sAnnotation } from '@/components/manuscript/manuscript-annotorious';

describe('describeSaveOutcome', () => {
  it('prompts re-login on no-token (not committed)', () => {
    const v = describeSaveOutcome({ kind: 'no-token' });
    expect(v.committed).toBe(false);
    expect(v.notice).toMatchObject({ kind: 'error', title: 'Sign in required' });
  });

  it.each(['no-image', 'no-capability', 'no-changes'] as const)(
    'is silent + uncommitted for %s',
    (kind) => {
      const v = describeSaveOutcome({ kind });
      expect(v).toEqual({ notice: null, committed: false });
    }
  );

  it('reports all-failed with the first error (not committed)', () => {
    const v = describeSaveOutcome({ kind: 'all-failed', failedCount: 3, firstError: 'boom' });
    expect(v.committed).toBe(false);
    expect(v.notice).toMatchObject({
      kind: 'error',
      title: 'Failed to save annotations',
      description: 'boom',
    });
  });

  it('falls back to a count when all-failed has no first error', () => {
    const v = describeSaveOutcome({ kind: 'all-failed', failedCount: 2, firstError: null });
    expect(v.notice?.description).toBe('2 could not be saved.');
  });

  it('warns on saved-but-refresh-failed, and commits what was saved', () => {
    const v = describeSaveOutcome({
      kind: 'saved-but-refresh-failed',
      succeededCount: 4,
      message: 'net',
      seed: [],
    });
    expect(v.committed).toBe(true);
    expect(v.notice).toMatchObject({ kind: 'error', title: 'Saved but could not refresh' });
    expect(v.notice?.description).toContain('4 saved');
    expect(v.notice?.description).toContain('net');
  });

  it('confirms + commits on all-succeeded', () => {
    const v = describeSaveOutcome({
      kind: 'all-succeeded',
      counts: { created: 2, updated: 1, deleted: 0 },
      seed: [],
    });
    expect(v.committed).toBe(true);
    expect(v.notice).toMatchObject({ kind: 'saved', title: 'Annotations saved' });
    expect(v.notice?.description).toBe('Saved 2 created annotations and 1 updated annotation.');
  });

  it('reports partial saves AND commits (re-seed runs)', () => {
    const v = describeSaveOutcome({ kind: 'partial', succeededCount: 3, failedCount: 1, seed: [] });
    expect(v.committed).toBe(true);
    expect(v.notice).toMatchObject({ kind: 'error', title: 'Some annotations could not be saved' });
    expect(v.notice?.description).toContain('3 saved, 1 still unsaved');
  });
});

describe('standardSaveValidationError', () => {
  const glyph = (meta: Record<string, unknown>) =>
    ({ id: 'a1', target: {}, body: [], _meta: meta }) as unknown as A9sAnnotation;

  it('requires both an allograph and a hand on a public glyph', () => {
    expect(standardSaveValidationError(glyph({}), 'public')).toContain('allograph');
    expect(standardSaveValidationError(glyph({ allographId: 3 }), 'public')).toContain('hand');
    expect(standardSaveValidationError(glyph({ allographId: 3, handId: 7 }), 'public')).toBeNull();
  });

  it('rejects non-positive ids rather than treating them as present', () => {
    expect(standardSaveValidationError(glyph({ allographId: 0, handId: 7 }), 'public')).toContain(
      'allograph'
    );
    expect(standardSaveValidationError(glyph({ allographId: 3, handId: 0 }), 'public')).toContain(
      'hand'
    );
  });

  it('exempts editorial annotations — they carry neither', () => {
    expect(standardSaveValidationError(glyph({}), 'editorial')).toBeNull();
  });

  it('exempts text regions whatever their kind', () => {
    const textRegion = {
      id: 'a2',
      target: {},
      body: [],
      _meta: { annotationType: 'text' },
    } as unknown as A9sAnnotation;
    expect(standardSaveValidationError(textRegion, 'public')).toBeNull();
  });
});
