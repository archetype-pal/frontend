import { describe, expect, it } from 'vitest';

import { BackofficeApiError } from '@/services/backoffice/api-client';

import { describeCreateError } from './image-text-create-guards';

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}:${JSON.stringify(values ?? {})}`;

describe('describeCreateError', () => {
  it.each([
    ['English', ['The fields item_image, type must make a unique set.']],
    ['French', ['Les champs item_image, type doivent former un ensemble unique.']],
    ['German', ['Die Felder item_image, type müssen eine eindeutige Menge bilden.']],
  ])('reports an existing text when non_field_errors arrives in %s', (_lang, messages) => {
    const err = new BackofficeApiError(400, { non_field_errors: messages });

    expect(describeCreateError(err, t, 42, 'Transcription')).toBe(
      'imageTexts.errorAlreadyExists:{"id":42,"type":"Transcription"}'
    );
  });

  it('reports a missing image when item_image fails validation', () => {
    const err = new BackofficeApiError(400, { item_image: ['Invalid pk.'] });

    expect(describeCreateError(err, t, 42, 'Transcription')).toBe(
      'imageTexts.errorImageNotFound:{"id":42}'
    );
  });

  it('falls back to formatApiError for other validation errors', () => {
    const err = new BackofficeApiError(400, { content: ['This field is required.'] });

    expect(describeCreateError(err, t, 42, 'Transcription')).toBe(
      'content: This field is required.'
    );
  });

  it('ignores an empty non_field_errors array', () => {
    const err = new BackofficeApiError(400, { non_field_errors: [] });

    expect(describeCreateError(err, t, 42, 'Transcription')).not.toContain('errorAlreadyExists');
  });
});
