/** @vitest-environment jsdom */
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Allograph } from '@/types/allographs';

const fetchAllographs = vi.hoisted(() => vi.fn());
const fetchManuscriptViewerBaseData = vi.hoisted(() => vi.fn());

vi.mock('@/services/manuscripts', () => ({
  fetchAllographs,
  fetchHands: vi.fn(async () => ({ results: [] })),
}));
vi.mock('@/lib/manuscript-viewer-data', () => ({ fetchManuscriptViewerBaseData }));

import { useViewerBaseData } from './use-viewer-base-data';

const allograph = (id: number) => ({ id, name: `a${id}` }) as Allograph;

async function setup() {
  const view = renderHook(() => useViewerBaseData('1'));
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
}

const fire = (...events: [EventTarget, string][]) =>
  act(async () => {
    for (const [target, type] of events) target.dispatchEvent(new Event(type));
  });

describe('useViewerBaseData allograph refresh', () => {
  beforeEach(() => {
    fetchAllographs.mockReset();
    fetchManuscriptViewerBaseData.mockReset().mockResolvedValue({
      image: { id: 1, item_part: 2 },
      manuscript: null,
      allographs: [allograph(1)],
      imageHeight: 100,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches allographs once when the tab comes back, and nothing else', async () => {
    fetchAllographs.mockResolvedValue([allograph(1), allograph(2)]);
    const { result } = await setup();

    await fire([document, 'visibilitychange'], [window, 'focus']);

    expect(result.current.allographs).toEqual([allograph(1), allograph(2)]);
    expect(fetchAllographs).toHaveBeenCalledTimes(1);
    expect(fetchManuscriptViewerBaseData).toHaveBeenCalledTimes(1);
  });

  it('keeps the current list when a refresh fails, and tries again', async () => {
    fetchAllographs.mockRejectedValueOnce(new Error('500')).mockResolvedValueOnce([allograph(2)]);
    const { result } = await setup();

    await fire([window, 'focus']);
    expect(result.current.allographs).toEqual([allograph(1)]);
    expect(result.current.error).toBeNull();

    await fire([window, 'focus']);
    expect(result.current.allographs).toEqual([allograph(2)]);
  });

  it('does not fetch when the tab is hidden or the viewer is gone', async () => {
    const { unmount } = await setup();

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await fire([document, 'visibilitychange']);
    visibility.mockRestore();
    unmount();
    await fire([window, 'focus']);

    expect(fetchAllographs).not.toHaveBeenCalled();
  });
});
