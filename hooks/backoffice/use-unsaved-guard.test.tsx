import { fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => import('@/test/mocks/next-navigation'));

import { mayLeavePage, useUnsavedGuard } from './use-unsaved-guard';

function makeBeforeUnloadEvent(): BeforeUnloadEvent {
  // jsdom ships an Event constructor but no BeforeUnloadEvent. The handler
  // only touches preventDefault() and the returnValue setter, so a plain
  // Event with a writable returnValue is enough.
  const ev = new Event('beforeunload') as unknown as BeforeUnloadEvent & {
    returnValue: string;
  };
  Object.defineProperty(ev, 'returnValue', { value: 'untouched', writable: true });
  return ev;
}

describe('useUnsavedGuard beforeunload handler', () => {
  beforeEach(() => {
    // Make sure each test starts with a clean window state.
    window.history.pushState(null, '', '/');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('attaches a beforeunload handler when dirty is true', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    renderHook(() => useUnsavedGuard(true));
    const calls = addSpy.mock.calls.map(([type]) => type);
    expect(calls).toContain('beforeunload');
  });

  it('does NOT attach the beforeunload handler when dirty is false', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    renderHook(() => useUnsavedGuard(false));
    const calls = addSpy.mock.calls.map(([type]) => type);
    expect(calls).not.toContain('beforeunload');
  });

  it('preventDefault AND sets returnValue so Safari/older Chrome surface the dialog', () => {
    // The earlier handler only called preventDefault(). Safari and Chrome
    // <120 ignore that — they require `returnValue` to be set to a string
    // before the leave-page dialog appears. The fix sets both.
    renderHook(() => useUnsavedGuard(true));
    const ev = makeBeforeUnloadEvent();
    const preventDefaultSpy = vi.spyOn(ev, 'preventDefault');
    window.dispatchEvent(ev);
    expect(preventDefaultSpy).toHaveBeenCalled();
    expect(ev.returnValue).toBe('');
  });

  it('removes the beforeunload handler on unmount', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => useUnsavedGuard(true));
    unmount();
    const calls = removeSpy.mock.calls.map(([type]) => type);
    expect(calls).toContain('beforeunload');
  });
});

describe('useUnsavedGuard on Back and Forward', () => {
  beforeEach(() => {
    window.history.pushState(null, '', '/editor');
    // jsdom has no Navigation API.
    vi.stubGlobal('navigation', new EventTarget());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** What the browser fires before it moves; true if the page may be left. */
  function navigate(path: string, navigationType = 'traverse') {
    const event = Object.assign(new Event('navigate', { cancelable: true }), {
      navigationType,
      destination: { url: new URL(path, window.location.href).href },
    });
    return window.navigation.dispatchEvent(event as NavigateEvent);
  }

  it('stays on a no, asks again the next time, and leaves on a yes', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderHook(() => useUnsavedGuard(true));
    expect(navigate('/list')).toBe(false);
    expect(navigate('/list')).toBe(false);

    confirm.mockReturnValue(true);
    expect(navigate('/list')).toBe(true);
    expect(confirm.mock.calls).toEqual(Array(3).fill(['Discard unsaved changes?']));
  });

  it('adds nothing to the history, however often work is saved', () => {
    const length = window.history.length;
    const { rerender } = renderHook(({ dirty }) => useUnsavedGuard(dirty), {
      initialProps: { dirty: false },
    });
    for (let round = 0; round < 10; round += 1) {
      rerender({ dirty: true });
      rerender({ dirty: false });
    }
    expect(window.history.length).toBe(length);
  });

  it('does not ask once saved, for a hash on this page, or for a link the router follows', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { rerender } = renderHook(({ dirty }) => useUnsavedGuard(dirty), {
      initialProps: { dirty: true },
    });
    expect(navigate('/editor#notes')).toBe(true);
    expect(navigate('/list', 'push')).toBe(true);
    rerender({ dirty: false });
    expect(navigate('/list')).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('mayLeavePage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks only while the page has unsaved changes', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(mayLeavePage()).toBe(true);

    const { rerender } = renderHook(({ dirty }) => useUnsavedGuard(dirty), {
      initialProps: { dirty: true },
    });
    expect(mayLeavePage()).toBe(false);
    expect(confirm).toHaveBeenCalledTimes(1);

    rerender({ dirty: false });
    expect(mayLeavePage()).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);
  });
});

describe('useUnsavedGuard and link clicks', () => {
  beforeEach(() => {
    window.history.pushState(null, '', '/editor');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Clicks a link; the result was called if the click got through to it. */
  function click(attributes: Record<string, string> = {}, init: MouseEventInit = {}) {
    const link = document.body.appendChild(document.createElement('a'));
    for (const [name, value] of Object.entries({ href: '/next', ...attributes })) {
      link.setAttribute(name, value);
    }
    const followed = vi.fn((event: Event) => event.preventDefault());
    link.addEventListener('click', followed);
    fireEvent.click(link, init);
    link.remove();
    return followed;
  }

  it.each<[string, Record<string, string>, MouseEventInit?]>([
    ['Ctrl-click', {}, { ctrlKey: true }],
    ['Cmd-click', {}, { metaKey: true }],
    ['Shift-click', {}, { shiftKey: true }],
    ['a middle click', {}, { button: 1 }],
    ['a link that opens a new tab', { target: '_blank' }],
    ['a download', { download: '' }],
    ['an anchor on this page', { href: '#notes' }],
    ['a link to this page', { href: '/editor' }],
    ['another site, where beforeunload asks', { href: 'https://example.org/' }],
  ])('does not ask on %s', (_, attributes, init) => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderHook(() => useUnsavedGuard(true));
    expect(click(attributes, init)).toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks on a link inside the site, and once even if it ends in a full page load', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderHook(() => useUnsavedGuard(true));
    expect(click()).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    expect(click()).toHaveBeenCalled();
    const unload = makeBeforeUnloadEvent();
    window.dispatchEvent(unload);
    expect(unload.returnValue).toBe('untouched');
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});
