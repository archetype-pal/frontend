/** @vitest-environment jsdom */
import { act, cleanup, render, waitFor } from '@testing-library/react';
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
