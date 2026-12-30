/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import ManuscriptAnnotorious, { type Annotation, type ViewerApi } from './manuscript-annotorious';

// Runs the real OpenSeadragon + Annotorious; only the IIIF info.json fetch is
// stubbed (jsdom can't draw tiles, which these tests don't need).
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const iiifInfo = {
  '@context': 'http://iiif.io/api/image/3/context.json',
  id: 'http://iiif.test/img',
  type: 'ImageService3',
  protocol: 'http://iiif.io/api/image',
  profile: 'level1',
  width: 1000,
  height: 800,
};

const savedGlyph: Annotation = {
  id: '#glyph-1',
  type: 'Annotation',
  body: [],
  target: {
    selector: {
      type: 'FragmentSelector',
      conformsTo: 'http://www.w3.org/TR/media-frags/',
      value: 'xywh=pixel:10,10,50,50',
    },
  },
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

async function renderViewer(props: Partial<Parameters<typeof ManuscriptAnnotorious>[0]> = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(iiifInfo)))
  );
  let api: ViewerApi | null = null;
  render(
    <ManuscriptAnnotorious
      iiifImageUrl="http://iiif.test/img/info.json"
      initialAnnotations={[savedGlyph]}
      exposeApi={(exposed) => (api = exposed)}
      {...props}
    />
  );
  // The first render also loads OpenSeadragon and Annotorious.
  await waitFor(() => expect(api?.getAnnotations()).toHaveLength(1), { timeout: 4000 });
  return api as unknown as ViewerApi;
}

describe('opening an annotation with a click', () => {
  const saved: Annotation = { ...savedGlyph, id: 'db:1' };
  const selected = () => document.querySelector('.a9s-annotation.selected');

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function renderSelected() {
    const api = await renderViewer({ initialAnnotations: [saved], disableEditor: true });
    await act(async () => {
      api.selectAnnotationById?.(saved.id);
      await settle();
    });
    expect(selected()).not.toBeNull();
    return api;
  }

  it('focuses the canvas without scrolling the page to it', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await renderViewer();
    const canvas = document.querySelector<HTMLElement>('.openseadragon-canvas')!;

    // OpenSeadragon's own call on a click.
    canvas.focus();

    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    expect(document.activeElement).toBe(canvas);
  });

  // Closing a popup calls both in a row. A box left selected ignores the next click.
  it('leaves nothing selected after clearSelection and enablePan', async () => {
    const api = await renderSelected();

    await act(async () => {
      api.clearSelection();
      api.enablePan();
      await settle();
    });

    expect(selected()).toBeNull();
  });

  it('takes a box selected after a clear into Modify', async () => {
    const api = await renderSelected();
    await act(async () => {
      api.clearSelection();
      await settle();
    });

    await act(async () => {
      api.selectAnnotationById?.(saved.id);
      await settle();
      api.enableModify();
      await settle();
    });

    expect(selected()?.classList.contains('editable')).toBe(true);
  });

  it('keeps a live selection through enableModify and enablePan', async () => {
    const api = await renderSelected();

    await act(async () => {
      api.enableModify();
      await settle();
    });
    expect(selected()?.classList.contains('editable')).toBe(true);

    await act(async () => {
      api.enablePan();
      await settle();
    });
    expect(selected()?.classList.contains('editable')).toBe(false);
  });
});

describe('ManuscriptAnnotorious', () => {
  it('keeps a selected annotation when the Delete key is pressed', async () => {
    const onDelete = vi.fn();
    const api = await renderViewer({ onDelete });

    await act(async () => {
      api.selectAnnotationById?.(savedGlyph.id);
      await settle();
    });
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'Delete', keyCode: 46, which: 46 } as KeyboardEventInit)
      );
      await settle();
    });

    // Delete only arms the delete tool (the viewer shortcut); it must not drop
    // the shape from the image behind the confirm + unsaved-change flow.
    expect(api.getAnnotations().map((a) => a.id)).toEqual([savedGlyph.id]);
    expect(onDelete).not.toHaveBeenCalled();
  });

  describe('with a new box', () => {
    const newBox = () => document.querySelector('.a9s-annotation.selected');

    async function drawBox(
      viewer?: ViewerApi,
      props: Partial<Parameters<typeof ManuscriptAnnotorious>[0]> = {}
    ) {
      const api = viewer ?? (await renderViewer({ disableEditor: true, ...props }));
      const layer = document.querySelector<SVGSVGElement>('svg.a9s-annotationlayer')!;
      // The SVG geometry Annotorious draws with, which jsdom lacks.
      Object.assign(layer, {
        createSVGPoint: () => ({
          matrixTransform() {
            return this;
          },
        }),
      });
      const matrix = () => ({ inverse: () => null });
      Object.assign(layer.querySelector('g')!, { getScreenCTM: matrix, getCTM: matrix });
      const measured = vi
        .spyOn(Element.prototype, 'getBoundingClientRect')
        .mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: 50, height: 50 } as DOMRect);
      if (!viewer) api.enableDraw();
      await act(async () => {
        await settle();
        fireEvent.pointerDown(layer, { button: 0, isPrimary: true, clientX: 10, clientY: 10 });
        fireEvent.mouseMove(layer, { clientX: 60, clientY: 60 });
        fireEvent.mouseUp(document, { button: 0, clientX: 60, clientY: 60 });
        await settle();
      });
      measured.mockRestore();
      expect(newBox()).not.toBeNull();
      return api;
    }

    async function reshape() {
      const layer = document.querySelector('svg.a9s-annotationlayer')!;
      const handle = document.querySelector('.a9s-annotation.selected .a9s-handle')!;
      await act(async () => {
        fireEvent.mouseDown(handle, { button: 0, clientX: 60, clientY: 60 });
        fireEvent.mouseMove(layer, { clientX: 80, clientY: 80 });
        fireEvent.mouseUp(layer, { button: 0, clientX: 80, clientY: 80 });
        await settle();
      });
    }

    async function send(
      type: 'keydown' | 'keyup',
      target: Element = document.body,
      repeat = false
    ) {
      await act(async () => {
        const init = { key: 'Escape', which: 27, repeat, bubbles: true, cancelable: true };
        target.dispatchEvent(new KeyboardEvent(type, init as KeyboardEventInit));
        await settle();
      });
    }

    it('discards the box on Escape', async () => {
      await drawBox();
      await send('keydown');
      await send('keyup');
      expect(newBox()).toBeNull();
    });

    it('keeps the box, in its last shape, when the annotator goes on beside it', async () => {
      const onKeepDraft = vi.fn((draft: Annotation) => ({ ...draft, body: [] }));
      const onSelect = vi.fn();
      const api = await drawBox(undefined, { onKeepDraft, onSelect });
      const first = onSelect.mock.lastCall![0];

      fireEvent.pointerDown(newBox()!, { button: 0 });
      await reshape();
      expect(onKeepDraft).not.toHaveBeenCalled();

      await drawBox(api);
      expect(onKeepDraft).toHaveBeenCalledOnce();
      expect(onKeepDraft.mock.calls[0][0]).toMatchObject({ id: first.id });
      expect(onKeepDraft.mock.calls[0][0].target).toBeTruthy();
      expect(onKeepDraft.mock.calls[0][0].target).not.toEqual(first.target);
      expect(onSelect.mock.lastCall![0].id).not.toBe(first.id);
      expect(api.getAnnotations?.().map((a) => a.id)).toContain(first.id);
    });

    it('leaves a box alone once its popup was confirmed', async () => {
      const onKeepDraft = vi.fn(() => null);
      const onSelect = vi.fn();
      const api = await drawBox(undefined, { onKeepDraft, onSelect });
      await act(async () => {
        await api.updateSelectedDraft?.({ ...onSelect.mock.lastCall![0], body: [] });
        await api.saveSelectedDraft?.();
        await settle();
      });
      await drawBox(api);
      expect(onKeepDraft).not.toHaveBeenCalled();
    });

    it('can still draw after an Escape with nothing selected', async () => {
      const api = await drawBox();
      for (let press = 0; press < 2; press += 1) {
        await send('keydown');
        await send('keyup');
      }
      await drawBox(api);
    });

    it('leaves a reshaped new box to its popup, which knows its letter', async () => {
      const onUpdate = vi.fn();
      const api = await drawBox(undefined, { onUpdate });
      await act(async () => {
        api.enableModify();
        await settle();
      });
      await reshape();
      expect(onUpdate).not.toHaveBeenCalled();
    });

    it('discards the box from a checkbox too, where nobody is typing', async () => {
      await drawBox();
      const checkbox = document.body.appendChild(document.createElement('input'));
      checkbox.type = 'checkbox';
      await send('keydown', checkbox);
      checkbox.remove();
      await send('keyup');
      expect(newBox()).toBeNull();
    });

    it('keeps the box when a menu or panel used the key, even if it is held down', async () => {
      await drawBox();
      // Attached last, as by a menu that opens after the viewer has mounted.
      window.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
      await send('keydown');
      await send('keydown', document.body, true);
      await send('keyup');
      expect(newBox()).not.toBeNull();
    });

    it('keeps the box when the key was pressed in a text field', async () => {
      await drawBox();
      const note = document.body.appendChild(document.createElement('textarea'));
      await send('keydown', note);
      note.remove();
      await send('keyup');
      expect(newBox()).not.toBeNull();
    });

    it('keeps the box when the key closed a browser dialog', async () => {
      await drawBox();
      await send('keyup');
      expect(newBox()).not.toBeNull();
    });
  });

  it('gives Modify handles only to the annotations the user may change', async () => {
    const saved: Annotation = { ...savedGlyph, id: 'db:1' };
    const editorial: Annotation = {
      ...savedGlyph,
      id: 'db:2',
      _meta: { annotationType: 'editorial' },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(iiifInfo)))
    );
    let api: ViewerApi | null = null;
    render(
      <ManuscriptAnnotorious
        iiifImageUrl="http://iiif.test/img/info.json"
        initialAnnotations={[saved, editorial]}
        canModifyAnnotation={(annotation) => annotation._meta?.annotationType !== 'editorial'}
        exposeApi={(exposed) => (api = exposed)}
      />
    );
    await waitFor(() => expect(api?.getAnnotations()).toHaveLength(2));
    const viewer = api as unknown as ViewerApi;

    await act(async () => {
      viewer.selectAnnotationById?.(editorial.id);
      await settle();
    });
    await act(async () => {
      viewer.enableModify();
      await settle();
    });
    expect(document.querySelector('.a9s-annotation.editable')).toBeNull();

    await act(async () => {
      viewer.selectAnnotationById?.(editorial.id);
      await settle();
    });
    expect(document.querySelector('.a9s-annotation.editable')).toBeNull();

    await act(async () => {
      viewer.selectAnnotationById?.(saved.id);
      await settle();
    });
    expect(document.querySelector('.a9s-annotation.editable')).not.toBeNull();
  });

  describe('re-seeding from initialAnnotations', () => {
    const saved: Annotation = { ...savedGlyph, id: 'db:1' };
    const glyphDraft: Annotation = { ...savedGlyph, id: '#glyph-draft' };
    const textDraft: Annotation = {
      ...savedGlyph,
      id: '#text-draft',
      _meta: { annotationType: 'text' },
    };

    async function renderThenReseed(first: Annotation[], next: Annotation[]) {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify(iiifInfo)))
      );
      let api: ViewerApi | null = null;
      const view = (annotations: Annotation[]) => (
        <ManuscriptAnnotorious
          iiifImageUrl="http://iiif.test/img/info.json"
          initialAnnotations={annotations}
          exposeApi={(exposed) => (api = exposed)}
        />
      );
      const { rerender } = render(view(first));
      await waitFor(() => expect(api?.getAnnotations()).toHaveLength(first.length));
      await act(async () => {
        rerender(view(next));
        await settle();
      });
      return (api as unknown as ViewerApi).getAnnotations().map((a) => a.id);
    }

    it('keeps an unsaved glyph draft that the new set leaves out', async () => {
      const ids = await renderThenReseed([saved, glyphDraft], [saved]);
      expect(ids).toEqual([saved.id, glyphDraft.id]);
    });

    // The box drawn to link a phrase is folded into the set by the parent while
    // pending; leaving it out is how a discard reaches the image.
    it('drops a text-region draft that the new set leaves out', async () => {
      const ids = await renderThenReseed([saved, textDraft], [saved]);
      expect(ids).toEqual([saved.id]);
    });
  });
});
