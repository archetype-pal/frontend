import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { citationTextHref } from '@/lib/ask';
import { charterTextHref } from '@/lib/charter-route';
import type { AgentCitation } from '@/types/agent';
import type { AnnotationViewerSettings } from '@/types/annotation-viewer';
import { useViewerTextMode } from './use-viewer-text-mode';

const BOTH_TEXTS = [{ type: 'Transcription' }, { type: 'Translation' }];
const SAVED = {
  viewMode: 'allograph',
  textDisplayMode: 'transcription',
} as AnnotationViewerSettings;

function open(url: string, settings = SAVED) {
  window.history.replaceState(null, '', url);
  return renderHook((props) => useViewerTextMode(props), {
    initialProps: { imageId: '56', imageTexts: BOTH_TEXTS, viewerSettings: settings },
  });
}

afterEach(() => window.history.replaceState(null, '', '/'));

describe('useViewerTextMode', () => {
  it('keeps the saved view without a deep link', () => {
    const { result } = open('/manuscripts/1/images/56');

    expect(result.current.effectiveViewMode).toBe('allograph');
  });

  it('opens a search hit in Text mode with both texts', () => {
    const { result } = open('/manuscripts/1/images/56?q=william');

    expect(result.current.effectiveViewMode).toBe('text');
    expect(result.current.effectiveTextDisplayMode).toBe('both');
  });

  it('opens a backoffice link in Text mode on the text it names', () => {
    const { result } = open('/manuscripts/1/images/56#mode=text&panel=translation');

    expect(result.current.effectiveViewMode).toBe('text');
    expect(result.current.effectiveTextDisplayMode).toBe('translation');
  });

  it.each([
    ['the formulary', charterTextHref({ item_part: 1, item_image: 56, type: 'Translation' })],
    [
      'Ask',
      citationTextHref({
        item_part_id: 1,
        item_image_id: 56,
        type: 'Translation',
      } as AgentCitation),
    ],
  ])('opens a link from %s in Text mode on the text it names', (_page, url) => {
    const { result } = open(url);

    expect(result.current.effectiveViewMode).toBe('text');
    expect(result.current.effectiveTextDisplayMode).toBe('translation');
  });

  it('opens a clause hit in Text mode with both texts', () => {
    const { result } = open('/manuscripts/1/images/56?graph=9#mode=text&panel=both');

    expect(result.current.effectiveViewMode).toBe('text');
    expect(result.current.effectiveTextDisplayMode).toBe('both');
  });

  it('keeps the saved text display when the link names no text', () => {
    const { result } = open('/manuscripts/1/images/56#mode=text');

    expect(result.current.effectiveViewMode).toBe('text');
    expect(result.current.effectiveTextDisplayMode).toBe('transcription');
  });

  it('gives way to the reader picking a mode', () => {
    const { result } = open('/manuscripts/1/images/56#mode=text&panel=translation');

    act(() => result.current.clearUrlTextView());

    expect(result.current.effectiveViewMode).toBe('allograph');
    expect(result.current.effectiveTextDisplayMode).toBe('transcription');
  });

  it('gives way to the reader picking a text display, staying in Text mode', () => {
    const { result, rerender } = open('/manuscripts/1/images/56#mode=text&panel=translation');

    rerender({
      imageId: '56',
      imageTexts: BOTH_TEXTS,
      viewerSettings: { ...SAVED, textDisplayMode: 'both' },
    });

    expect(result.current.effectiveViewMode).toBe('text');
    expect(result.current.effectiveTextDisplayMode).toBe('both');
  });
});
