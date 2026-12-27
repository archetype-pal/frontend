/** @vitest-environment jsdom */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Allograph } from '@/types/allographs';
import type { BackendGraph } from '@/services/annotations';
import type { ImageTextDetail } from '@/services/image-texts';
import type { ViewerCapabilities } from '@/types/annotation-viewer';

// The OpenSeadragon viewer is loaded via next/dynamic(ssr:false); stub it so the
// test doesn't pull in the real (canvas-heavy) annotorious module — but capture
// the props the viewer hands it, so tests can drive its events (exposeApi /
// onSelect / onCreate …) and exercise the viewer's wiring.
const {
  annotoriousPropsRef,
  textEditorPropsRef,
  authRef,
  userRef,
  findOnPage,
  annotationServiceMocks,
} = vi.hoisted(() => ({
  annotoriousPropsRef: {
    current: null as Record<string, (...args: unknown[]) => unknown> | null,
  },
  authRef: { current: false },
  userRef: { current: null as { capabilities: Record<string, boolean> } | null },
  findOnPage: vi.fn(),
  textEditorPropsRef: {
    current: null as { value: string; onChange: (next: string) => void } | null,
  },
  annotationServiceMocks: {
    fetchAnnotationsForImage: vi.fn(
      async (
        _imageId?: string,
        _allographId?: string,
        _annotationType?: string | null,
        _authenticated?: boolean
      ): Promise<BackendGraph[]> => []
    ),
    createViewerAnnotation: vi.fn(async () => ({})),
    updateViewerAnnotation: vi.fn(async () => ({})),
    deleteViewerAnnotation: vi.fn(async () => undefined),
  },
}));

function withQueryClient({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

const glyphAssist = vi.hoisted(() => ({
  getAssistEnabled: vi.fn(async () => false),
  suggestShape: vi.fn(),
  rejectSuggestion: vi.fn(async () => ({ status: 'rejected' })),
  explainAnnotation: vi.fn(),
  getStoredExplanation: vi.fn(async () => null),
  suggestForAnnotation: vi.fn(),
}));

vi.mock('next/dynamic', () => ({
  default: () =>
    function DynamicStub(props: Record<string, (...args: unknown[]) => unknown>) {
      // The text panel's editor is loaded the same way.
      if ('exposeApi' in props) annotoriousPropsRef.current = props;
      if ('onValidityChange' in props) textEditorPropsRef.current = props as never;
      return null;
    },
}));

// A ViewerApi whose every method is a no-op (the select→popup path only reads
// popup state, not the viewer api).
const mockViewerApi = new Proxy({}, { get: () => () => undefined });

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({
    isAuthenticated: authRef.current,
    user: userRef.current,
    isReady: true,
    logout: vi.fn(),
  }),
}));

vi.mock('@/contexts/model-labels-context', () => import('@/test/mocks/model-labels-context'));

vi.mock('@/contexts/collection-context', () => ({
  useCollection: () => ({
    items: [],
    collections: [{ id: 'default', name: 'Collection', items: [] }],
    addItem: vi.fn(),
    removeItem: vi.fn(),
    isInCollection: () => false,
    clearCollection: vi.fn(),
    createCollection: vi.fn(() => true),
  }),
}));

const fakeImage = {
  id: 4432,
  item_part: 268,
  iiif_image: 'http://iiif.test/x',
  locus: '1r',
};

const fakeManuscript = {
  current_item: { shelfmark: 'RRS i 34', repository: { name: 'NRS', place: 'Edinburgh' } },
  historical_item: { date_display: '1200' },
};

const fetchBaseData = vi.fn(async () => ({
  image: fakeImage,
  manuscript: fakeManuscript,
  allographs: [] as Allograph[],
  imageHeight: 2000,
}));

vi.mock('@/lib/manuscript-viewer-data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/manuscript-viewer-data')>();

  return {
    ...actual,
    fetchManuscriptViewerBaseData: (...args: unknown[]) => fetchBaseData(...(args as [])),
  };
});

vi.mock('@/lib/manuscript-viewer-annotations', () => ({
  buildInitialViewerAnnotations: vi.fn(async () => []),
}));

const fetchAllographs = vi.fn(async () => [] as Allograph[]);

vi.mock('@/services/manuscripts', () => ({
  fetchAllographs: () => fetchAllographs(),
  // fetchHands returns a paginated envelope; the viewer reads `.results`.
  fetchHands: vi.fn(async () => ({ results: [] })),
}));

vi.mock('@/services/annotations', () => annotationServiceMocks);

vi.mock('@/services/backoffice/annotation-proposals', () => ({ findOnPage }));

vi.mock('@/services/glyph-assist', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/glyph-assist')>()),
  ...glyphAssist,
}));

vi.mock('@/services/image-texts', () => ({
  fetchImageTextsForImage: vi.fn(async () => []),
  linkRegionToElement: vi.fn(),
}));

import { Toaster, toast } from 'sonner';

import ManuscriptViewer from './manuscript-viewer';
import { buildInitialViewerAnnotations } from '@/lib/manuscript-viewer-annotations';
import { a9sToBackendFeature } from '@/lib/anno-mapping';
import type { Annotation as A9sAnnotation } from './manuscript-annotorious';
import { fetchImageTextsForImage } from '@/services/image-texts';
import { EDITING_CAPS, makeCaps } from '@/test/annotation-fixtures';

// Full editing capabilities so the create/save/delete paths are active in tests.

const draftAnnotation = (id: string) => ({
  id,
  target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:0,0,10,10' } },
  body: [],
  _meta: { annotationType: 'public' },
});

const allographA = {
  id: 1,
  character_name: 'a',
  name: 'Caroline',
  components: [],
  positions: [],
};

const allographB = {
  id: 2,
  character_name: 'b',
  name: 'Anglicana',
  components: [],
  positions: [],
};

/** A saved image annotation; the header picker offers the allographs these carry. */
const savedImageAnnotation = (id: string, allographId?: number, x = 0) => ({
  id,
  target: { selector: { type: 'FragmentSelector', value: `xywh=pixel:${x},${x},10,10` } },
  _meta: { annotationType: 'image', allographId },
});

const reshapedTextRegion = (x: number) => ({
  id: 'db:42',
  type: 'Annotation',
  target: { selector: { type: 'FragmentSelector', value: `xywh=pixel:${x},0,10,10` } },
  _meta: { annotationType: 'text' },
});

function backendGraph(id: number, allographId: number): BackendGraph {
  return {
    id,
    item_image: fakeImage.id,
    annotation_type: 'image',
    allograph: allographId,
    hand: 10,
    annotation: {
      type: 'Feature' as const,
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [0, 1990],
            [0, 2000],
            [10, 2000],
            [10, 1990],
            [0, 1990],
          ],
        ],
      },
      properties: {},
    },
    graphcomponent_set: [],
    positions: [],
    note: '',
    internal_note: '',
  };
}

/** Follows a link to another image; true if the viewer asked before leaving. */
function asksOnLink() {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const link = document.body.appendChild(document.createElement('a'));
  link.href = '/manuscripts/268/images/4433';
  link.addEventListener('click', (event) => event.preventDefault());
  fireEvent.click(link);
  link.remove();
  const asked = confirm.mock.calls.length > 0;
  confirm.mockRestore();
  return asked;
}

describe('ManuscriptViewer smoke test', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    authRef.current = false;
    userRef.current = null;
    annotationServiceMocks.fetchAnnotationsForImage.mockResolvedValue([]);
    annotationServiceMocks.createViewerAnnotation.mockResolvedValue({});
    annotationServiceMocks.updateViewerAnnotation.mockResolvedValue({});
    annotationServiceMocks.deleteViewerAnnotation.mockResolvedValue(undefined);
  });

  it('mounts past the loading state and renders the image-tools header control', async () => {
    render(<ManuscriptViewer imageId="4432" mode="public" />);
    // findBy* waits for the mocked base-data effect to resolve and the component
    // to re-render past its loading early-return.
    const imageTools = await screen.findByRole('button', { name: 'Image tools' });
    expect(imageTools).toBeTruthy();
    expect(fetchBaseData).toHaveBeenCalledTimes(1);
  });

  it('offers the find-on-page control to managers only, searching this page', async () => {
    const capabilities = { annotate: true, annotate_editorially: true, read_drafts: true };
    authRef.current = true;
    userRef.current = { capabilities: { ...capabilities, manage: false } };
    const { unmount } = render(
      <ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />
    );
    await screen.findByRole('button', { name: 'Image tools' });
    expect(screen.queryByRole('button', { name: 'Find a letter on this page' })).toBeNull();
    unmount();

    userRef.current = { capabilities: { ...capabilities, manage: true } };
    findOnPage.mockResolvedValue({ status: 'cannot', reason: 'unknown_letter', options: [] });
    render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Find a letter on this page' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'What to find' }), {
      target: { value: 'long s' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Find' }));

    await waitFor(() => expect(findOnPage).toHaveBeenCalledWith('4432', { request: 'long s' }));
  });

  it('shows the error state when base data fails to load', async () => {
    fetchBaseData.mockRejectedValueOnce(new Error('boom'));
    render(<ManuscriptViewer imageId="4432" mode="public" />);
    expect(await screen.findByText('boom')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('opens an annotation popup when the viewer fires onSelect (event→popup wiring)', async () => {
    render(<ManuscriptViewer imageId="4432" mode="public" />);
    await screen.findByRole('button', { name: 'Image tools' });

    // Drive the Annotorious events the viewer wired up.
    const props = annotoriousPropsRef.current;
    expect(props).toBeTruthy();

    // exposeApi → osdReady true + viewerApiRef set.
    act(() => {
      props!.exposeApi?.(mockViewerApi);
    });

    // No popup yet.
    expect(screen.queryByRole('dialog')).toBeNull();

    // onSelect a (draft) annotation → openSinglePopupFromAnnotation → a popup
    // card (role="dialog") renders.
    act(() => {
      props!.onSelect?.({
        id: 'draft-test-1',
        target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:0,0,10,10' } },
        body: [],
        _meta: { annotationType: 'public' },
      });
    });

    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('does not open a glyph popup when the viewer selects a text region', async () => {
    render(<ManuscriptViewer imageId="4432" mode="public" />);
    await screen.findByRole('button', { name: 'Image tools' });

    const props = annotoriousPropsRef.current;
    expect(props).toBeTruthy();

    act(() => {
      props!.exposeApi?.(mockViewerApi);
      props!.onSelect?.({
        id: 'db:12',
        target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:0,0,10,10' } },
        _meta: { annotationType: 'text', allographId: allographA.id },
      });
    });

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('marks the editor dirty when the viewer fires onCreate (create→save wiring)', async () => {
    render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
    await screen.findByRole('button', { name: 'Image tools' });

    const props = annotoriousPropsRef.current;
    act(() => {
      props!.exposeApi?.(mockViewerApi);
    });

    // With editing capabilities the Save button renders but is disabled (clean).
    const saveBefore = await screen.findByRole('button', { name: 'Save (s)' });
    expect(saveBefore).toHaveProperty('disabled', true);

    // onCreate a new draft → handleViewerCreate → editorState.markCreated → dirty.
    await act(async () => {
      props!.onCreate?.(draftAnnotation('draft-created-1'));
    });

    const saveAfter = await screen.findByRole('button', { name: 'Save (s)' });
    expect(saveAfter).toHaveProperty('disabled', false);
  });

  it('picks up backoffice allograph edits on window focus without losing unsaved work', async () => {
    fetchBaseData.mockResolvedValueOnce({
      image: fakeImage,
      manuscript: fakeManuscript,
      allographs: [allographA],
      imageHeight: 2000,
    });
    fetchAllographs.mockResolvedValueOnce([{ ...allographA, name: 'Renamed' }, allographB]);

    render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
    await screen.findByRole('button', { name: 'Image tools' });
    // A load that finished after the draw would reset the unsaved work.
    await waitFor(() => expect(buildInitialViewerAnnotations).toHaveBeenCalled());
    await act(async () => {});
    await act(async () => {
      annotoriousPropsRef.current!.exposeApi?.(mockViewerApi);
      annotoriousPropsRef.current!.onCreate?.(draftAnnotation('draft-created-1'));
    });
    const loads = vi.mocked(buildInitialViewerAnnotations).mock.calls.length;

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });

    fireEvent.click(screen.getByRole('button', { name: 'Filter annotations' }));
    expect(screen.getByRole('checkbox', { name: 'Show a, Renamed' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Show b, Anglicana' })).toBeTruthy();
    expect(vi.mocked(buildInitialViewerAnnotations).mock.calls.length).toBe(loads);
    expect(screen.getByRole('button', { name: 'Save (s)' })).toHaveProperty('disabled', false);
    // An annotation given the new allograph stays on the image.
    expect(
      annotoriousPropsRef.current!.annotationFilter?.(
        savedImageAnnotation('db:7', allographB.id) as unknown as A9sAnnotation
      )
    ).toBe(true);
  });

  it('saves a reshaped text region once, after the reshape stops', async () => {
    authRef.current = true;
    render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
    await screen.findByRole('button', { name: 'Image tools' });

    vi.useFakeTimers();

    const props = annotoriousPropsRef.current;
    act(() => {
      for (let x = 1; x <= 30; x += 1) props!.onUpdate?.(reshapedTextRegion(x));
    });
    act(() => {
      vi.advanceTimersByTime(299);
    });

    expect(annotationServiceMocks.updateViewerAnnotation).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(annotationServiceMocks.updateViewerAnnotation).toHaveBeenCalledTimes(1);
    expect(annotationServiceMocks.updateViewerAnnotation).toHaveBeenCalledWith(42, {
      annotation: a9sToBackendFeature(reshapedTextRegion(30) as A9sAnnotation, 2000),
    });
  });

  it('saves a waiting region reshape when the viewer unmounts', async () => {
    authRef.current = true;
    const { unmount } = render(
      <ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />
    );
    await screen.findByRole('button', { name: 'Image tools' });

    act(() => {
      annotoriousPropsRef.current!.onUpdate?.(reshapedTextRegion(5));
    });
    expect(annotationServiceMocks.updateViewerAnnotation).not.toHaveBeenCalled();
    unmount();

    expect(annotationServiceMocks.updateViewerAnnotation).toHaveBeenCalledTimes(1);
    expect(annotationServiceMocks.updateViewerAnnotation).toHaveBeenCalledWith(42, {
      annotation: a9sToBackendFeature(reshapedTextRegion(5) as A9sAnnotation, 2000),
    });
  });

  it('drops a waiting region reshape when the region is trashed', async () => {
    authRef.current = true;
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
    await screen.findByRole('button', { name: 'Image tools' });
    vi.useFakeTimers();

    const props = annotoriousPropsRef.current;
    act(() => {
      props!.onUpdate?.(reshapedTextRegion(5));
      props!.onDeleteTextRegion?.(reshapedTextRegion(5));
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(annotationServiceMocks.deleteViewerAnnotation).toHaveBeenCalledWith(42);
    expect(annotationServiceMocks.updateViewerAnnotation).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('toggles between select/drag and public draw tools when Space is pressed', async () => {
    render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
    await screen.findByRole('button', { name: 'Image tools' });

    const props = annotoriousPropsRef.current;
    const enablePan = vi.fn();
    const enableDraw = vi.fn();
    // Track pan/draw, but no-op every other method the viewer's mount effects
    // call (setImageAdjustments, toggleAnnotations, …) so they don't throw.
    const api = new Proxy(
      { enablePan, enableDraw },
      {
        get: (target, prop) =>
          prop in target ? target[prop as keyof typeof target] : () => undefined,
      }
    );
    act(() => {
      props!.exposeApi?.(api);
    });
    expect(enablePan).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: ' ' });
    await waitFor(() => expect(enableDraw).toHaveBeenCalledTimes(1));

    fireEvent.keyDown(window, { key: ' ' });
    await waitFor(() => expect(enablePan).toHaveBeenCalledTimes(2));
  });

  it('resets only the view when Reset view is clicked', async () => {
    render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
    await screen.findByRole('button', { name: 'Image tools' });

    const props = annotoriousPropsRef.current;
    const goHome = vi.fn();
    const api = new Proxy(
      { goHome },
      {
        get: (target, prop) =>
          prop in target ? target[prop as keyof typeof target] : () => undefined,
      }
    );
    act(() => {
      props!.exposeApi?.(api);
    });

    await act(async () => {
      props!.onCreate?.(draftAnnotation('draft-before-reset'));
    });
    expect(await screen.findByRole('button', { name: 'Save (s)' })).toHaveProperty(
      'disabled',
      false
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));

    expect(goHome).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Save (s)' })).toHaveProperty('disabled', false);
  });

  describe('saving while popups are open', () => {
    const glyph = (id: string, note = 'before') => ({
      ...draftAnnotation(id),
      _meta: { annotationType: 'image', allographId: allographA.id, handId: 10, note },
    });
    const box = (id: string) => ({
      ...draftAnnotation(id),
      _meta: { annotationType: 'public', allographId: allographA.id, handId: 10 },
    });

    async function renderSignedIn() {
      authRef.current = true;
      render(
        <>
          <ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />
          <Toaster />
        </>
      );
      await screen.findByRole('button', { name: 'Image tools' });
      act(() => {
        annotoriousPropsRef.current!.exposeApi?.(mockViewerApi);
      });
      return annotoriousPropsRef.current!;
    }

    async function typeNote(value: string) {
      const dialog = (await screen.findAllByRole('dialog')).at(-1)!;
      fireEvent.mouseDown(within(dialog).getByRole('tab', { name: 'Notes' }), { button: 0 });
      fireEvent.change(await within(dialog).findByPlaceholderText('Type note'), {
        target: { value },
      });
    }

    const clickSave = () => fireEvent.click(screen.getByRole('button', { name: 'Save (s)' }));

    it.each([
      ['S', () => fireEvent.keyDown(window, { key: 's' })],
      ['Ctrl+S', () => fireEvent.keyDown(window, { key: 's', ctrlKey: true })],
      ['the Save button', clickSave],
    ])('sends an edited popup with %s', async (_, save) => {
      const props = await renderSignedIn();
      act(() => props.onSelect?.(glyph('db:12')));
      await typeNote('after');

      save();

      await waitFor(() =>
        expect(annotationServiceMocks.updateViewerAnnotation).toHaveBeenCalledWith(
          12,
          expect.objectContaining({ note: 'after' })
        )
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    it('sends a new box still in its popup along with a confirmed one', async () => {
      const props = await renderSignedIn();
      await act(async () => props.onCreate?.(box('local-1')));
      act(() => props.onSelect?.(box('local-2')));
      await screen.findByRole('dialog');

      clickSave();

      await waitFor(() =>
        expect(annotationServiceMocks.createViewerAnnotation).toHaveBeenCalledTimes(2)
      );
    });

    it.each([
      ['the Save button', clickSave],
      [
        'the icon of one popup',
        () => fireEvent.click(screen.getAllByRole('button', { name: 'Save Annotation' })[0]),
      ],
    ])('sends every edited popup when several are open, with %s', async (_, save) => {
      localStorage.setItem('annotationViewerSettings', '{"allowMultipleBoxes":true}');
      await renderSignedIn();
      act(() => annotoriousPropsRef.current!.onSelect?.(glyph('db:12')));
      await typeNote('first');
      act(() => annotoriousPropsRef.current!.onSelect?.(glyph('db:13')));
      await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(2));
      await typeNote('second');

      save();

      await waitFor(() =>
        expect(annotationServiceMocks.updateViewerAnnotation).toHaveBeenCalledTimes(2)
      );
      for (const [id, note] of [
        [12, 'first'],
        [13, 'second'],
      ]) {
        expect(annotationServiceMocks.updateViewerAnnotation).toHaveBeenCalledWith(
          id,
          expect.objectContaining({ note })
        );
      }
      localStorage.clear();
    });

    it('holds the image and the keys still until the save is done', async () => {
      let finish: (graph: object) => void = () => undefined;
      annotationServiceMocks.createViewerAnnotation.mockImplementation(
        () => new Promise((resolve) => (finish = resolve))
      );
      const props = await renderSignedIn();
      await act(async () => {
        props.onCreate?.(box('local-1'));
      });
      const image = screen.getByRole('region', { name: 'Manuscript image' });

      fireEvent.keyDown(window, { key: 's' });
      await waitFor(() =>
        expect(annotationServiceMocks.createViewerAnnotation).toHaveBeenCalledTimes(1)
      );
      expect(image.hasAttribute('inert')).toBe(true);
      fireEvent.keyDown(window, { key: 's' });
      // False: prevented, so the browser does not open its own dialog.
      expect(fireEvent.keyDown(window, { key: 's', ctrlKey: true })).toBe(false);
      await act(async () => {});
      expect(annotationServiceMocks.createViewerAnnotation).toHaveBeenCalledTimes(1);

      await act(async () => finish({}));
      await waitFor(() => expect(image.hasAttribute('inert')).toBe(false));
    });

    it.each([
      ['lists none', [], [5, 6]],
      ['lists one of them', [{ id: 5, name: 'initial' }], [5]],
    ])('keeps the right positions when the new letter %s', async (_, positions, kept) => {
      fetchBaseData.mockResolvedValueOnce({
        image: fakeImage,
        manuscript: fakeManuscript,
        allographs: [allographA, { ...allographB, positions }],
        imageHeight: 2000,
      });
      const props = await renderSignedIn();
      const saved = glyph('db:12');
      act(() =>
        props.onSelect?.({
          ...saved,
          _meta: {
            ...saved._meta,
            positions: [5, 6],
            positionDetails: [
              { id: 5, name: 'initial' },
              { id: 6, name: 'final' },
            ],
          },
        })
      );
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getAllByRole('combobox')[0]);
      fireEvent.click(await screen.findByRole('option', { name: /Anglicana/ }));
      fireEvent.mouseDown(within(dialog).getByRole('tab', { name: /position/i }), { button: 0 });
      await waitFor(() =>
        expect(within(dialog).getAllByRole('checkbox', { checked: true })).toHaveLength(kept.length)
      );
      expect(within(dialog).getByLabelText('initial')).toBeTruthy();

      clickSave();

      await waitFor(() =>
        expect(annotationServiceMocks.updateViewerAnnotation).toHaveBeenCalledWith(
          12,
          expect.objectContaining({ allograph: allographB.id, positions: kept })
        )
      );
    });

    it('keeps the popup open when its letter is missing', async () => {
      const props = await renderSignedIn();
      act(() => props.onSelect?.(draftAnnotation('local-1')));
      await screen.findByRole('dialog');

      clickSave();

      expect(await screen.findByText(/Choose an allograph from the dropdown/)).toBeTruthy();
      expect(screen.getByRole('dialog')).toBeTruthy();
    });
  });

  it('opens the allograph thumbnail gallery from an image-scoped header selection', async () => {
    fetchBaseData.mockResolvedValueOnce({
      image: fakeImage,
      manuscript: fakeManuscript,
      allographs: [allographA, allographB],
      imageHeight: 2000,
    });
    vi.mocked(buildInitialViewerAnnotations).mockResolvedValueOnce([
      savedImageAnnotation('db:image-a', allographA.id),
    ] as never);

    render(<ManuscriptViewer imageId="4432" mode="public" />);
    await screen.findByRole('button', { name: 'Image tools' });

    fireEvent.click(await screen.findByRole('combobox'));
    expect(await screen.findByText('a, Caroline')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('b, Anglicana')).toBeNull());
    // The picker's allographs come from the loaded annotations, not a second fetch.
    expect(annotationServiceMocks.fetchAnnotationsForImage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('a, Caroline'));
    const eyeButton = await screen.findByRole('button', {
      name: 'View a, Caroline annotation thumbnails',
    });
    fireEvent.click(eyeButton);

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Allograph: a, Caroline')).toBeTruthy();
  });

  it('keeps the header allograph picker empty without filtering annotations when no saved graph has an allograph', async () => {
    const imageAnnotation = savedImageAnnotation('db:image-a');

    fetchBaseData.mockResolvedValueOnce({
      image: fakeImage,
      manuscript: fakeManuscript,
      allographs: [allographA, allographB],
      imageHeight: 2000,
    });
    vi.mocked(buildInitialViewerAnnotations).mockResolvedValueOnce([imageAnnotation] as never);

    render(<ManuscriptViewer imageId="4432" mode="public" />);
    await screen.findByRole('button', { name: 'Image tools' });
    await waitFor(() => expect(annotoriousPropsRef.current?.annotationFilter).toBeTruthy());

    expect(screen.queryByRole('combobox')).toBeNull();

    const props = annotoriousPropsRef.current;
    const annotationFilter = props?.annotationFilter as
      ((annotation: typeof imageAnnotation) => boolean) | undefined;
    expect(annotationFilter?.(imageAnnotation)).toBe(true);
  });

  it('adds a newly saved annotation allograph to the image-scoped header dropdown without reload', async () => {
    authRef.current = true;
    fetchBaseData.mockResolvedValueOnce({
      image: fakeImage,
      manuscript: fakeManuscript,
      allographs: [allographA, allographB],
      imageHeight: 2000,
    });
    vi.mocked(buildInitialViewerAnnotations).mockResolvedValueOnce([
      savedImageAnnotation('db:101', allographA.id),
    ] as never);
    annotationServiceMocks.fetchAnnotationsForImage.mockImplementation(
      async (_imageId, _allograph, type) =>
        type === 'image' ? [backendGraph(101, allographA.id), backendGraph(102, allographB.id)] : []
    );

    render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
    await screen.findByRole('button', { name: 'Image tools' });

    fireEvent.click(await screen.findByRole('combobox'));
    expect(await screen.findByText('a, Caroline')).toBeTruthy();
    expect(screen.queryByText('b, Anglicana')).toBeNull();

    const props = annotoriousPropsRef.current;
    expect(props).toBeTruthy();

    const replaceAnnotations = vi.fn();
    const api = new Proxy(
      { replaceAnnotations },
      {
        get: (target, prop) =>
          prop in target ? target[prop as keyof typeof target] : () => undefined,
      }
    );
    act(() => {
      props!.exposeApi?.(api);
    });

    await act(async () => {
      props!.onCreate?.({
        ...draftAnnotation('draft-created-b'),
        _meta: {
          annotationType: 'public',
          allographId: allographB.id,
          handId: 10,
        },
      });
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Save (s)' }));

    await waitFor(() =>
      expect(annotationServiceMocks.createViewerAnnotation).toHaveBeenCalledWith(
        expect.objectContaining({
          allograph: allographB.id,
          hand: 10,
          item_image: fakeImage.id,
        })
      )
    );

    expect(await screen.findByText('b, Anglicana')).toBeTruthy();
    expect(replaceAnnotations).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'db:101',
        _meta: expect.objectContaining({ allographId: allographA.id }),
      }),
      expect.objectContaining({
        id: 'db:102',
        _meta: expect.objectContaining({ allographId: allographB.id }),
      }),
    ]);
  });

  it('clears the allograph eye context when the dropdown returns to any allograph', async () => {
    fetchBaseData.mockResolvedValueOnce({
      image: fakeImage,
      manuscript: fakeManuscript,
      allographs: [allographA, allographB],
      imageHeight: 2000,
    });
    vi.mocked(buildInitialViewerAnnotations).mockResolvedValueOnce([
      {
        id: 'db:image-a',
        target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:0,0,10,10' } },
        _meta: { annotationType: 'image', allographId: allographA.id },
      },
      {
        id: 'db:image-b',
        target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:10,10,10,10' } },
        _meta: { annotationType: 'image', allographId: allographB.id },
      },
    ] as never);

    render(<ManuscriptViewer imageId="4432" mode="public" />);
    await screen.findByRole('button', { name: 'Image tools' });

    const props = annotoriousPropsRef.current;
    act(() => {
      props!.onSelect?.({
        id: 'db:image-b',
        target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:10,10,10,10' } },
        _meta: { annotationType: 'image', allographId: allographB.id },
      });
    });
    expect(await screen.findByRole('dialog')).toBeTruthy();

    fireEvent.click(await screen.findByRole('combobox'));
    const carolineOption = await screen.findByText('a, Caroline');
    fireEvent.mouseEnter(carolineOption.closest('[cmdk-item]') ?? carolineOption);
    fireEvent.click(carolineOption);
    expect(
      await screen.findByRole('button', { name: 'View a, Caroline annotation thumbnails' })
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('combobox'));
    const anyOption = await screen.findByText('Any allograph');
    fireEvent.mouseEnter(anyOption.closest('[cmdk-item]') ?? anyOption);
    fireEvent.click(anyOption);

    const eyeButton = await screen.findByRole('button', { name: 'Select an allograph first' });
    expect(eyeButton).toHaveProperty('disabled', true);
    expect(eyeButton.textContent).toBe('0');
    expect(
      screen.queryByRole('button', { name: 'View b, Anglicana annotation thumbnails' })
    ).toBeNull();
  });

  it('excludes text regions from the allograph eye count and thumbnail gallery', async () => {
    fetchBaseData.mockResolvedValueOnce({
      image: fakeImage,
      manuscript: fakeManuscript,
      allographs: [allographA],
      imageHeight: 2000,
    });
    vi.mocked(buildInitialViewerAnnotations).mockResolvedValueOnce([
      {
        id: 'db:image-1',
        target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:0,0,10,10' } },
        _meta: { annotationType: 'image', allographId: allographA.id },
      },
      {
        id: 'db:text-1',
        target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:10,10,10,10' } },
        _meta: { annotationType: 'text', allographId: allographA.id },
      },
    ] as never);

    render(<ManuscriptViewer imageId="4432" mode="public" />);
    await screen.findByRole('button', { name: 'Image tools' });

    fireEvent.click(await screen.findByRole('combobox'));
    fireEvent.click(await screen.findByText('a, Caroline'));

    const eyeButton = await screen.findByRole('button', {
      name: 'View a, Caroline annotation thumbnails',
    });
    expect(eyeButton.textContent).toBe('1');

    fireEvent.click(eyeButton);
    expect(
      await screen.findByRole('img', { name: 'Annotation thumbnail: db:image-1' })
    ).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'Annotation thumbnail: db:text-1' })).toBeNull();
  });

  describe('asking a model about a shape', () => {
    const draft = {
      id: 'draft-1',
      target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:10,20,30,40' } },
      body: [],
      _meta: { annotationType: 'image' },
    };
    const suggestion = {
      id: 77,
      allograph: allographA.id,
      allograph_label: 'a',
      hand: null,
      confidence: 0.8,
      components: [],
      positions: [],
      reasoning: 'A round bowl under a head.',
      alternatives: [],
      problem: '',
      model_name: 'claude-opus-5-5',
    };

    async function draftPopup() {
      glyphAssist.getAssistEnabled.mockResolvedValue(true);
      render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
      await screen.findByRole('button', { name: 'Image tools' });
      const props = annotoriousPropsRef.current;
      act(() => {
        props!.exposeApi?.(mockViewerApi);
        props!.onCreate?.(draft as never);
        props!.onSelect?.(draft as never);
      });
      await screen.findByRole('dialog');
    }

    beforeEach(() => {
      glyphAssist.suggestShape.mockReset().mockResolvedValue(suggestion);
      glyphAssist.rejectSuggestion.mockClear();
      glyphAssist.explainAnnotation.mockReset();
    });
    afterEach(() => glyphAssist.getAssistEnabled.mockResolvedValue(false));

    it('offers nothing when the model is switched off', async () => {
      glyphAssist.getAssistEnabled.mockResolvedValue(false);
      render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
      await screen.findByRole('button', { name: 'Image tools' });
      const props = annotoriousPropsRef.current;
      act(() => {
        props!.exposeApi?.(mockViewerApi);
        props!.onCreate?.(draft as never);
        props!.onSelect?.(draft as never);
      });
      await screen.findByRole('dialog');

      expect(screen.queryByRole('button', { name: 'Suggest with AI' })).toBeNull();
    });

    it('fills the draft from the suggestion, to accept or reject', async () => {
      await draftPopup();

      fireEvent.click(await screen.findByRole('button', { name: 'Suggest with AI' }));

      expect(await screen.findByText('A round bowl under a head.')).toBeTruthy();
      expect(glyphAssist.suggestShape).toHaveBeenCalledWith(
        4432,
        expect.objectContaining({ allograph: null, language: 'en' })
      );
      expect(screen.getByText('Suggested: a')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Reject' })).toBeTruthy();
    });

    describe('confirming', () => {
      const withHand = { ...draft, _meta: { ...draft._meta, handId: 3 } };
      const { createViewerAnnotation, updateViewerAnnotation } = annotationServiceMocks;

      beforeEach(() => {
        authRef.current = true;
        createViewerAnnotation.mockReset().mockResolvedValue({});
        updateViewerAnnotation.mockClear();
      });
      afterEach(() => {
        authRef.current = false;
        localStorage.clear();
      });

      async function suggestOnDraft() {
        glyphAssist.getAssistEnabled.mockResolvedValue(true);
        render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />);
        await screen.findByRole('button', { name: 'Image tools' });
        act(() => {
          annotoriousPropsRef.current!.exposeApi?.(mockViewerApi);
          annotoriousPropsRef.current!.onSelect?.(withHand as never);
        });
        fireEvent.click(await screen.findByRole('button', { name: 'Suggest with AI' }));
      }

      it('accepts the suggestion on Enter from the image, as the button does', async () => {
        await suggestOnDraft();
        await screen.findByRole('button', { name: 'Accept' });

        fireEvent.keyDown(document.body, { key: 'Enter' });

        await waitFor(() => expect(createViewerAnnotation).toHaveBeenCalledTimes(1));
        expect(createViewerAnnotation).toHaveBeenCalledWith(
          expect.objectContaining({ suggestion: 77, allograph: allographA.id })
        );
      });

      it('leaves the popup open on Enter while the model is being asked', async () => {
        glyphAssist.suggestShape.mockReturnValue(new Promise(() => undefined));
        await suggestOnDraft();
        await waitFor(() => expect(glyphAssist.suggestShape).toHaveBeenCalled());

        fireEvent.keyDown(document.body, { key: 'Enter' });
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter' });
        await act(async () => {});

        expect(screen.getByRole('dialog')).toBeTruthy();
        expect(glyphAssist.rejectSuggestion).not.toHaveBeenCalled();
      });

      it('saves the accepted annotation alone, and keeps what another popup holds', async () => {
        localStorage.setItem('annotationViewerSettings', '{"allowMultipleBoxes":true}');
        await suggestOnDraft();
        const accept = await screen.findByRole('button', { name: 'Accept' });
        act(() =>
          annotoriousPropsRef.current!.onSelect?.({
            ...withHand,
            id: 'db:12',
            _meta: { ...withHand._meta, allographId: allographA.id },
          } as never)
        );
        await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(2));
        const other = screen.getAllByRole('dialog').at(-1)!;
        fireEvent.mouseDown(within(other).getByRole('tab', { name: 'Notes' }), { button: 0 });
        fireEvent.change(await within(other).findByPlaceholderText('Type note'), {
          target: { value: 'mine' },
        });

        fireEvent.click(accept);

        await waitFor(() => expect(createViewerAnnotation).toHaveBeenCalledTimes(1));
        expect(updateViewerAnnotation).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Unsaved1'));
      });
    });

    it('offers nothing to accept when the model named no letter', async () => {
      glyphAssist.suggestShape.mockResolvedValue({
        ...suggestion,
        allograph: null,
        allograph_label: '',
        problem: 'The box holds two lines of writing.',
      });
      await draftPopup();

      fireEvent.click(await screen.findByRole('button', { name: 'Suggest with AI' }));

      expect(await screen.findByText('The box holds two lines of writing.')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Discard' })).toBeTruthy();
    });

    it('closes the suggestion as rejected when the draft is rejected', async () => {
      await draftPopup();
      fireEvent.click(await screen.findByRole('button', { name: 'Suggest with AI' }));

      fireEvent.click(await screen.findByRole('button', { name: 'Reject' }));

      await waitFor(() => expect(glyphAssist.rejectSuggestion).toHaveBeenCalledWith(77));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    it('turns the suggestion down when the draft is closed with the X', async () => {
      await draftPopup();
      fireEvent.click(await screen.findByRole('button', { name: 'Suggest with AI' }));
      await screen.findByRole('button', { name: 'Accept' });

      fireEvent.click(screen.getByRole('button', { name: 'Close annotation popup' }));

      await waitFor(() => expect(glyphAssist.rejectSuggestion).toHaveBeenCalledWith(77));
    });

    it('turns down an answer that arrives after the draft was discarded', async () => {
      let answer: (value: typeof suggestion) => void = () => undefined;
      glyphAssist.suggestShape.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      await draftPopup();

      fireEvent.click(await screen.findByRole('button', { name: 'Suggest with AI' }));
      expect(screen.getByRole('button', { name: 'OK' })).toHaveProperty('disabled', true);
      fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await act(async () => answer(suggestion));

      await waitFor(() => expect(glyphAssist.rejectSuggestion).toHaveBeenCalledWith(77));
    });

    it('says why when the model cannot answer, and leaves the draft as it was', async () => {
      const { GlyphAssistError } =
        await vi.importActual<typeof import('@/services/glyph-assist')>('@/services/glyph-assist');
      glyphAssist.suggestShape.mockRejectedValue(new GlyphAssistError(429, 'Try again tomorrow.'));
      await draftPopup();

      fireEvent.click(await screen.findByRole('button', { name: 'Suggest with AI' }));

      expect(await screen.findByText('Try again tomorrow.')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
    });

    it('fills in a saved annotation, and rejecting it closes the suggestion', async () => {
      glyphAssist.getAssistEnabled.mockResolvedValue(true);
      glyphAssist.suggestForAnnotation.mockResolvedValue({
        ...suggestion,
        components: [
          {
            component: 5,
            component_name: 'Stem',
            features: [51],
            feature_details: [{ id: 51, name: 'forked' }],
          },
        ],
      });
      render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />, {
        wrapper: withQueryClient,
      });
      await screen.findByRole('button', { name: 'Image tools' });
      await waitFor(() => expect(glyphAssist.getAssistEnabled).toHaveBeenCalled());
      const props = annotoriousPropsRef.current;
      act(() => {
        props!.exposeApi?.(mockViewerApi);
        props!.onSelect?.({
          id: 'db:12',
          target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:0,0,10,10' } },
          body: [],
          _meta: { annotationType: 'image', allographId: allographA.id },
        });
      });
      await screen.findByRole('dialog');

      fireEvent.click(await screen.findByRole('button', { name: 'Suggest with AI' }));

      expect(await screen.findByText('The model adds 1 thing')).toBeTruthy();
      expect(screen.getByText('Stem: forked')).toBeTruthy();
      expect(glyphAssist.suggestForAnnotation).toHaveBeenCalledWith(12, {
        allograph: allographA.id,
        language: 'en',
      });
      expect(glyphAssist.suggestShape).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Reject' }));

      expect(glyphAssist.rejectSuggestion).toHaveBeenCalledWith(77);
    });

    it('explains a saved annotation in its own tab', async () => {
      glyphAssist.getAssistEnabled.mockResolvedValue(true);
      glyphAssist.explainAnnotation.mockResolvedValue({
        id: 1,
        graph: 12,
        language: 'en',
        verdict: 'disagree',
        summary: 'The shape looks more like a c.',
        reasons: [
          { basis: 'form', text: 'The head is open.' },
          { basis: 'practice', text: 'Scribes of the time closed it.' },
        ],
        doubts: ['The ink is faint.'],
        alternative: { allograph: 9, label: 'c' },
        model_name: 'claude-opus-5-5',
        created: '2026-11-07T00:00:00Z',
      });
      render(<ManuscriptViewer imageId="4432" mode="editor" capabilities={EDITING_CAPS} />, {
        wrapper: withQueryClient,
      });
      await screen.findByRole('button', { name: 'Image tools' });
      await waitFor(() => expect(glyphAssist.getAssistEnabled).toHaveBeenCalled());
      const props = annotoriousPropsRef.current;
      act(() => {
        props!.exposeApi?.(mockViewerApi);
        props!.onSelect?.({
          id: 'db:12',
          target: { selector: { type: 'FragmentSelector', value: 'xywh=pixel:0,0,10,10' } },
          body: [],
          _meta: { annotationType: 'image', allographId: allographA.id },
        });
      });
      await screen.findByRole('dialog');

      fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Explain' }), {
        button: 0,
        ctrlKey: false,
      });
      fireEvent.click(await screen.findByRole('button', { name: 'Explain this annotation' }));

      expect(await screen.findByText('The shape looks more like a c.')).toBeTruthy();
      expect(glyphAssist.explainAnnotation).toHaveBeenCalledWith(12, 'en');
      expect(screen.getByText('The model would read this shape as c.')).toBeTruthy();
      expect(screen.getByText('How scribes wrote at the time')).toBeTruthy();
      expect(
        screen.getByText("From the model's general knowledge, not from this corpus.")
      ).toBeTruthy();
      expect(screen.getByText('The ink is faint.')).toBeTruthy();
    });
  });

  describe('text panel', () => {
    const transcription: ImageTextDetail = {
      id: 7,
      item_image: fakeImage.id,
      type: 'Transcription',
      content: '<p>Willelmus rex</p>',
      status: 'Live',
      language: 'la',
      created: '2026-01-01T00:00:00Z',
      modified: '2026-01-01T00:00:00Z',
    };

    const renderWithText = (capabilities?: ViewerCapabilities) => {
      localStorage.setItem('annotationViewerSettings', JSON.stringify({ viewMode: 'text' }));
      vi.mocked(fetchImageTextsForImage).mockResolvedValue([transcription]);
      render(
        <ManuscriptViewer
          imageId="4432"
          mode={capabilities ? 'editor' : 'public'}
          capabilities={capabilities}
        />
      );
    };

    const pressKeysWithSpyApi = async (keys: string[], spies: Record<string, () => void>) => {
      const exposeApi = annotoriousPropsRef.current?.exposeApi;
      expect(exposeApi).toBeDefined();
      const enablePan = vi.fn();
      const api = new Proxy<Record<string, () => void>>(
        { ...spies, enablePan },
        { get: (target, prop) => (typeof prop === 'string' && target[prop]) || (() => undefined) }
      );
      act(() => {
        exposeApi!(api);
      });
      const panCalls = enablePan.mock.calls.length;

      keys.forEach((key) => fireEvent.keyDown(window, { key }));
      fireEvent.keyDown(window, { key: 'g' });
      await waitFor(() => expect(enablePan.mock.calls.length).toBeGreaterThan(panCalls));
    };

    afterEach(() => {
      localStorage.clear();
      vi.mocked(fetchImageTextsForImage).mockResolvedValue([]);
    });

    it('opens a clause hit on the text, with its region and phrase selected', async () => {
      window.history.replaceState(null, '', '/m/1/images/4432?graph=9#mode=text&panel=both');
      vi.mocked(fetchImageTextsForImage).mockResolvedValue([
        {
          ...transcription,
          content: '<p><seg type="address" corresp="#gid-9">Omnibus hominibus</seg> rex</p>',
        },
      ]);
      vi.mocked(buildInitialViewerAnnotations).mockResolvedValueOnce([
        { id: 'db:9', target: {}, _meta: { annotationType: 'text' } },
      ] as never);
      render(<ManuscriptViewer imageId="4432" mode="public" />);
      const phrase = await screen.findByText('Omnibus hominibus');

      const spies = { selectAnnotationById: vi.fn(), centerOnAnnotation: vi.fn() };
      act(() => {
        annotoriousPropsRef.current!.exposeApi!(
          new Proxy<Record<string, () => void>>(spies, {
            get: (target, prop) => target[prop as string] ?? (() => undefined),
          })
        );
      });

      await waitFor(() => expect(spies.selectAnnotationById).toHaveBeenCalledWith('db:9'));
      expect(spies.centerOnAnnotation).toHaveBeenCalledWith('db:9');
      await waitFor(() => expect(phrase.getAttribute('data-graph-linked')).toBe('true'));
      window.history.replaceState(null, '', '/');
    });

    it('shows the text read only to a user who may annotate but not manage', async () => {
      renderWithText(makeCaps({ canEditTexts: false }));

      expect(await screen.findByText('Willelmus rex')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Download Transcription as TEI' })).toBeTruthy();
      expect(screen.queryByRole('link', { name: 'Open in the full editor' })).toBeNull();
    });

    it('offers the full editor and region drawing to a user who may manage', async () => {
      renderWithText(EDITING_CAPS);

      expect(await screen.findByRole('link', { name: 'Open in the full editor' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Draw region to link (d / space)' })).toBeTruthy();
    });

    it('keeps typed text when the panel is closed, and asks before leaving', async () => {
      renderWithText(EDITING_CAPS);
      await screen.findByRole('link', { name: 'Open in the full editor' });
      expect(asksOnLink()).toBe(false);

      act(() => textEditorPropsRef.current!.onChange('<p>Willelmus dei gratia rex</p>'));
      expect(asksOnLink()).toBe(true);

      fireEvent.click(screen.getByRole('button', { name: 'Hide text panel' }));
      expect(screen.queryByRole('link', { name: 'Open in the full editor' })).toBeNull();
      expect(asksOnLink()).toBe(true);

      textEditorPropsRef.current = null;
      fireEvent.click(screen.getByText('Text', { selector: 'button, label, span' }));
      await screen.findByRole('link', { name: 'Open in the full editor' });
      expect(textEditorPropsRef.current!.value).toBe('<p>Willelmus dei gratia rex</p>');
    });

    it('offers no region drawing to a user who may annotate but not manage', async () => {
      renderWithText(makeCaps({ canEditTexts: false }));
      await screen.findByText('Willelmus rex');

      expect(screen.queryByRole('button', { name: 'Draw region to link (d / space)' })).toBeNull();

      const enableDraw = vi.fn();
      await pressKeysWithSpyApi(['d', ' '], { enableDraw });
      expect(enableDraw).not.toHaveBeenCalled();
    });

    it('drops a Draw armed before the texts load once the view turns to Text', async () => {
      localStorage.setItem('annotationViewerSettings', JSON.stringify({ viewMode: 'text' }));
      let showTexts: (texts: ImageTextDetail[]) => void = () => undefined;
      vi.mocked(fetchImageTextsForImage).mockReturnValue(
        new Promise((resolve) => {
          showTexts = resolve;
        })
      );
      render(
        <ManuscriptViewer
          imageId="4432"
          mode="editor"
          capabilities={makeCaps({ canEditTexts: false })}
        />
      );
      await screen.findByRole('button', { name: 'Draw (d / space)' });

      const enablePan = vi.fn();
      const enableDraw = vi.fn();
      const api = new Proxy<Record<string, () => void>>(
        { enablePan, enableDraw },
        { get: (target, prop) => (typeof prop === 'string' && target[prop]) || (() => undefined) }
      );
      act(() => {
        annotoriousPropsRef.current!.exposeApi!(api);
      });
      fireEvent.keyDown(window, { key: 'd' });
      await waitFor(() => expect(enableDraw).toHaveBeenCalledTimes(1));
      const panCalls = enablePan.mock.calls.length;

      act(() => showTexts([transcription]));
      await screen.findByText('Willelmus rex');

      await waitFor(() => expect(enablePan.mock.calls.length).toBeGreaterThan(panCalls));
    });

    it('does not ask before leaving a region that waits for its phrase', async () => {
      renderWithText(EDITING_CAPS);
      await screen.findByRole('link', { name: 'Open in the full editor' });
      act(() => {
        annotoriousPropsRef.current!.exposeApi?.(mockViewerApi);
        annotoriousPropsRef.current!.onSelect?.(draftAnnotation('local-region'));
      });

      expect(annotoriousPropsRef.current!.initialAnnotations).toEqual([
        expect.objectContaining({ id: 'local-region' }),
      ]);
      expect(asksOnLink()).toBe(false);
    });

    it('offers no region reshaping to a visitor', async () => {
      renderWithText();
      await screen.findByText('Willelmus rex');

      expect(screen.queryByRole('button', { name: 'Reshape region (m)' })).toBeNull();

      const enableModify = vi.fn();
      await pressKeysWithSpyApi(['m'], { enableModify });
      expect(enableModify).not.toHaveBeenCalled();
    });

    it('offers region reshaping to a user who may annotate', async () => {
      renderWithText(makeCaps({ canEditTexts: false }));

      expect(await screen.findByRole('button', { name: 'Reshape region (m)' })).toBeTruthy();
    });
  });

  describe('leaving with unsaved work', () => {
    const savedAnnotation = {
      ...draftAnnotation('db:12'),
      _meta: { annotationType: 'image', note: 'before' },
    };

    const renderViewer = async (capabilities?: ViewerCapabilities) => {
      render(
        <ManuscriptViewer
          imageId="4432"
          mode={capabilities ? 'editor' : 'public'}
          capabilities={capabilities}
        />
      );
      await screen.findByRole('button', { name: 'Image tools' });
      act(() => {
        annotoriousPropsRef.current!.exposeApi?.(mockViewerApi);
      });
    };

    const openPopup = async (annotation: ReturnType<typeof draftAnnotation>) => {
      act(() => {
        annotoriousPropsRef.current!.onSelect?.(annotation);
      });
      await screen.findByRole('dialog');
    };

    it('asks an editor whose new box is still in its popup', async () => {
      await renderViewer(EDITING_CAPS);
      expect(asksOnLink()).toBe(false);
      await openPopup(draftAnnotation('local-1'));
      expect(asksOnLink()).toBe(true);
    });

    it('asks an editor whose new box is confirmed but not saved', async () => {
      await renderViewer(EDITING_CAPS);
      await act(async () => {
        annotoriousPropsRef.current!.onCreate?.(draftAnnotation('local-1'));
      });
      expect(asksOnLink()).toBe(true);
    });

    it('confirms a new box on Enter from the image, and only from there', async () => {
      await renderViewer(EDITING_CAPS);
      await openPopup(draftAnnotation('local-1'));
      const field = document.body.appendChild(document.createElement('input'));

      // As Annotorious does with the Enter on one of its shapes.
      const shape = document.body.appendChild(
        document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      );
      const heard = vi.fn();
      shape.addEventListener('keydown', (event) => {
        heard();
        event.stopPropagation();
      });

      fireEvent.keyDown(field, { key: 'Enter' });
      fireEvent.keyDown(screen.getByRole('button', { name: 'Image tools' }), { key: 'Enter' });
      expect(screen.getByRole('dialog')).toBeTruthy();

      fireEvent.keyDown(shape, { key: 'Enter' });
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(screen.getByRole('status').textContent).toBe('Unsaved1');
      expect(heard).not.toHaveBeenCalled();
      field.remove();
      shape.remove();
    });

    it('leaves the popup of a saved annotation open on Enter from the image', async () => {
      await renderViewer(EDITING_CAPS);
      await openPopup(savedAnnotation);
      fireEvent.keyDown(document.body, { key: 'Enter' });
      await act(async () => {});
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(screen.getByRole('status').textContent).toBe('Unsaved0');
    });

    it('keeps a new box, as if OK had been pressed, when the next one is drawn', async () => {
      await renderViewer(EDITING_CAPS);
      await openPopup(draftAnnotation('local-1'));
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Notes' }), { button: 0 });
      fireEvent.change(await screen.findByPlaceholderText('Type note'), {
        target: { value: 'worn' },
      });
      const target = { selector: { type: 'FragmentSelector', value: 'xywh=pixel:5,5,9,9' } };
      let kept: unknown;
      act(() => {
        kept = annotoriousPropsRef.current!.onKeepDraft?.({
          ...draftAnnotation('local-1'),
          target,
        });
        annotoriousPropsRef.current!.onSelect?.(draftAnnotation('local-2'));
      });
      expect(kept).toMatchObject({ id: 'local-1', target, _meta: { note: 'worn' } });
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
      expect(screen.getByRole('status').textContent).toBe('Unsaved1');
    });

    it('keeps the popup of a new box in Modify, and still asks', async () => {
      await renderViewer(EDITING_CAPS);
      await openPopup(draftAnnotation('local-1'));
      fireEvent.click(screen.getByRole('button', { name: /^Modify/ }));
      expect(screen.getByRole('dialog')).toBeTruthy();
      expect(asksOnLink()).toBe(true);
    });

    it('closes the popup of a new box when another annotation takes its place in Modify', async () => {
      await renderViewer(EDITING_CAPS);
      await openPopup(draftAnnotation('local-1'));
      fireEvent.click(screen.getByRole('button', { name: /^Modify/ }));
      // As Annotorious reports it: the box is let go, and the next selection follows at once.
      act(() => {
        annotoriousPropsRef.current!.onSelect?.(null);
        annotoriousPropsRef.current!.onSelect?.(savedAnnotation);
      });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(asksOnLink()).toBe(false);
    });

    it('closes the popup of a saved annotation in Modify', async () => {
      await renderViewer(EDITING_CAPS);
      await openPopup(savedAnnotation);
      fireEvent.click(screen.getByRole('button', { name: /^Modify/ }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('asks an editor about a saved annotation only once it is changed', async () => {
      await renderViewer(EDITING_CAPS);
      await openPopup(savedAnnotation);
      expect(asksOnLink()).toBe(false);

      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Notes' }), { button: 0 });
      fireEvent.change(await screen.findByPlaceholderText('Type note'), {
        target: { value: 'after' },
      });
      expect(asksOnLink()).toBe(true);
    });

    it('does not ask a visitor, who cannot save a box', async () => {
      await renderViewer();
      await openPopup(draftAnnotation('local-1'));
      expect(asksOnLink()).toBe(false);
    });
  });

  it('keeps Modify outside Text view for a visitor', async () => {
    render(<ManuscriptViewer imageId="4432" mode="public" />);

    expect(await screen.findByRole('button', { name: 'Modify (m)' })).toBeTruthy();
  });

  it('keeps drawing outside Text view for a user who may annotate but not manage', async () => {
    render(
      <ManuscriptViewer
        imageId="4432"
        mode="editor"
        capabilities={makeCaps({ canEditTexts: false })}
      />
    );

    expect(await screen.findByRole('button', { name: 'Draw (d / space)' })).toBeTruthy();
  });

  it('lets Modify change only what the user may save', async () => {
    const saved = { ...draftAnnotation('db:1'), _meta: { annotationType: 'public' } };
    const editorial = { ...draftAnnotation('db:2'), _meta: { annotationType: 'editorial' } };
    const draft = draftAnnotation('local-1');
    const canModifyFor = async (capabilities?: ViewerCapabilities) => {
      const { unmount } = render(
        <ManuscriptViewer
          imageId="4432"
          mode={capabilities ? 'editor' : 'public'}
          capabilities={capabilities}
        />
      );
      await screen.findByRole('button', { name: 'Modify (m)' });
      const canModify = annotoriousPropsRef.current?.canModifyAnnotation;
      const result = [draft, saved, editorial].map((annotation) => canModify?.(annotation));
      unmount();
      return result;
    };

    expect(await canModifyFor()).toEqual([true, false, false]);
    expect(
      await canModifyFor(
        makeCaps({ canCreateEditorialAnnotations: false, canPersistEditorialAnnotations: false })
      )
    ).toEqual([true, true, false]);
    expect(await canModifyFor(EDITING_CAPS)).toEqual([true, true, true]);
  });

  it('warns when Modify meets a shape the user may not change', async () => {
    const saved = { ...draftAnnotation('db:1'), _meta: { annotationType: 'public' } };
    const editorial = { ...draftAnnotation('db:2'), _meta: { annotationType: 'editorial' } };
    const annotator = makeCaps({
      canCreateEditorialAnnotations: false,
      canPersistEditorialAnnotations: false,
    });
    const modifyThenSelect = async (
      annotation: typeof saved,
      capabilities?: ViewerCapabilities
    ) => {
      const view = render(
        <>
          <Toaster />
          <ManuscriptViewer
            imageId="4432"
            mode={capabilities ? 'editor' : 'public'}
            capabilities={capabilities}
          />
        </>
      );
      fireEvent.click(await screen.findByRole('button', { name: 'Modify (m)' }));
      act(() => {
        annotoriousPropsRef.current!.onSelect?.(annotation);
      });
      return view;
    };

    const visitor = await modifyThenSelect(saved);
    expect(await screen.findByText('Sign in to edit saved annotations.')).toBeTruthy();
    visitor.unmount();
    act(() => {
      toast.dismiss();
    });

    const editorialRefused = await modifyThenSelect(editorial, annotator);
    expect(await screen.findByText('Only an admin can edit editorial annotations.')).toBeTruthy();
    editorialRefused.unmount();
    act(() => {
      toast.dismiss();
    });

    await modifyThenSelect(saved, annotator);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Cannot edit this annotation')).toBeNull();
  });
});
