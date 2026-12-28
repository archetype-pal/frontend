import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/lightbox-db', () => ({
  saveImage: vi.fn(async () => undefined),
  deleteImage: vi.fn(async (id: string) => ({ annotations: [{ id: `on-${id}` }], regions: [] })),
  saveImageWork: vi.fn(async () => undefined),
  putWorkspaces: vi.fn(async () => undefined),
  saveWorkspace: vi.fn(async () => undefined),
  getSession: vi.fn(),
}));

import {
  deleteImage,
  getSession,
  putWorkspaces,
  saveImage,
  saveImageWork,
  saveWorkspace,
  type LightboxImage,
  type LightboxWorkspace,
} from '@/lib/lightbox-db';
vi.mock('@/utils/iiif', async (original) => ({
  ...(await original<typeof import('@/utils/iiif')>()),
  fetchIiifImageInfo: vi.fn(),
}));

import { fetchIiifImageInfo } from '@/utils/iiif';
import { useLightboxStore } from './lightbox-store';

const { updateImage } = useLightboxStore.getState();

function image(id: string, zIndex: number, workspaceId = 'ws'): LightboxImage {
  return {
    id,
    originalId: 1,
    type: 'image',
    imageUrl: `https://example.test/${id}`,
    metadata: {},
    workspaceId,
    position: { x: 0, y: 0, zIndex },
    size: { width: 100, height: 100 },
    transform: {
      opacity: 1,
      brightness: 100,
      contrast: 100,
      rotation: 0,
      flipX: false,
      flipY: false,
      grayscale: false,
    },
    createdAt: 0,
    updatedAt: 0,
  } as LightboxImage;
}

function zOrder(): Record<string, number> {
  const out: Record<string, number> = {};
  useLightboxStore.getState().images.forEach((img, id) => {
    out[id] = img.position.zIndex;
  });
  return out;
}

const workspace = (id: string): LightboxWorkspace => ({
  id,
  name: id,
  images: [],
  createdAt: 0,
  updatedAt: 0,
});

beforeEach(() => {
  vi.clearAllMocks();
  useLightboxStore.setState({
    workspaces: [workspace('ws')],
    currentWorkspaceId: 'ws',
    images: new Map([
      ['a', image('a', 1)],
      ['b', image('b', 5)],
      ['c', image('c', 9)],
    ]),
    past: [],
    future: [],
    // The real updateImage also writes the row to IndexedDB, which Node has no
    // window for; the swap under test only needs the in-memory half.
    updateImage: async (imageId, updates) => {
      useLightboxStore.setState((state) => {
        const images = new Map(state.images);
        images.set(imageId, { ...images.get(imageId)!, ...updates });
        return { images };
      });
    },
  });
});

describe('moveUp / moveDown', () => {
  it('moveUp swaps an image with the one directly above it', () => {
    useLightboxStore.getState().moveUp('a');
    expect(zOrder()).toEqual({ a: 5, b: 1, c: 9 });
  });

  it('moveDown swaps an image with the one directly below it', () => {
    useLightboxStore.getState().moveDown('c');
    expect(zOrder()).toEqual({ a: 1, b: 9, c: 5 });
  });

  it('leaves the stack alone at the top and at the bottom', () => {
    useLightboxStore.getState().moveUp('c');
    useLightboxStore.getState().moveDown('a');
    expect(zOrder()).toEqual({ a: 1, b: 5, c: 9 });
  });

  it('passes over the images of other workspaces', () => {
    useLightboxStore.setState((s) => ({
      images: new Map(s.images).set('x', image('x', 3, 'other')),
    }));
    useLightboxStore.getState().moveUp('a');
    expect(zOrder()).toEqual({ a: 5, b: 1, c: 9, x: 3 });
  });

  it('ignores an unknown image', () => {
    useLightboxStore.getState().moveUp('nope');
    expect(zOrder()).toEqual({ a: 1, b: 5, c: 9 });
  });
});

describe('undo / redo', () => {
  const ids = () => [...useLightboxStore.getState().images.keys()].sort();
  const store = () => useLightboxStore.getState();

  it('redoes the last action after undoing it, and stores both', async () => {
    store().moveUp('a');
    store().undo();
    expect(zOrder()).toEqual({ a: 1, b: 5, c: 9 });
    await vi.waitFor(() => expect(saveImage).toHaveBeenCalledTimes(2));

    store().redo();
    expect(zOrder()).toEqual({ a: 5, b: 1, c: 9 });
    await vi.waitFor(() => expect(saveImage).toHaveBeenCalledTimes(4));
    expect(deleteImage).not.toHaveBeenCalled();
  });

  it('writes a removed image and its drawings back on undo, and removes it again on redo', async () => {
    await store().removeImage('b');
    vi.mocked(deleteImage).mockClear();

    store().undo();
    expect(ids()).toEqual(['a', 'b', 'c']);
    await vi.waitFor(() =>
      expect(vi.mocked(saveImage).mock.calls.map(([saved]) => saved.id)).toEqual(['b'])
    );

    expect(saveImageWork).toHaveBeenCalledWith({ annotations: [{ id: 'on-b' }], regions: [] });

    store().redo();
    expect(ids()).toEqual(['a', 'c']);
    await vi.waitFor(() => expect(deleteImage).toHaveBeenCalledTimes(1));
  });

  it('keeps the drawings for undo when Delete is pressed twice', async () => {
    store().selectImage('b');
    await Promise.all([store().removeImage('b'), store().removeImage('b')]);
    expect(deleteImage).toHaveBeenCalledTimes(1);
    expect(store().past).toHaveLength(1);
    expect(store().selectedImageIds.has('b')).toBe(false);
  });

  it('keeps an image that was added after the undone step', () => {
    store().moveUp('a');
    useLightboxStore.setState((s) => ({ images: new Map(s.images).set('d', image('d', 12)) }));
    store().undo();
    expect(zOrder()).toEqual({ a: 1, b: 5, c: 9, d: 12 });
  });
});

describe('loading a session or workset', () => {
  const loaded = { workspaces: [workspace('new')], images: [image('n', 1, 'new')] };
  const names = () => useLightboxStore.getState().workspaces.map((w) => w.id);

  it('keeps the other workspaces and opens the loaded one', async () => {
    vi.mocked(getSession).mockResolvedValue({
      id: 's',
      name: 's',
      createdAt: 0,
      updatedAt: 0,
      ...loaded,
    });
    await useLightboxStore.getState().loadSession('s');

    expect(names()).toEqual(['ws', 'new']);
    expect([...useLightboxStore.getState().images.keys()]).toEqual(['a', 'b', 'c', 'n']);
    expect(useLightboxStore.getState().currentWorkspaceId).toBe('new');
    expect(putWorkspaces).toHaveBeenCalledWith(loaded.workspaces, loaded.images);
  });

  it('replaces a workspace that is already open, its images included', async () => {
    const payload = { schema_version: 2, workspaces: [workspace('ws')], images: [image('b', 1)] };
    await useLightboxStore.getState().loadWorksetPayload(payload, { persist: true });

    expect(names()).toEqual(['ws']);
    expect(zOrder()).toEqual({ b: 1 });
  });

  it('shows only the workset, and stores nothing, on its public page', async () => {
    await useLightboxStore.getState().loadWorksetPayload({ schema_version: 2, ...loaded });

    expect(names()).toEqual(['new']);
    expect(putWorkspaces).not.toHaveBeenCalled();

    await updateImage('n', { position: { x: 9, y: 9, zIndex: 1 } });
    expect(useLightboxStore.getState().images.get('n')?.position.x).toBe(9);
    expect(saveImage).not.toHaveBeenCalled();
  });
});

describe('an empty workspace', () => {
  it('is stored with its first image, not before', async () => {
    useLightboxStore.setState({ workspaces: [], currentWorkspaceId: null, images: new Map() });
    const { createWorkspace, loadImage } = useLightboxStore.getState();

    const id = await createWorkspace(undefined, { store: false });
    expect(useLightboxStore.getState().currentWorkspaceId).toBe(id);
    expect(saveWorkspace).not.toHaveBeenCalled();

    const imageId = await loadImage({ id: 1, type: 'image' } as Parameters<typeof loadImage>[0]);
    expect(saveWorkspace).toHaveBeenCalledWith(expect.objectContaining({ id, images: [imageId] }));
  });

  it('is stored at once when the reader asks for a new one', async () => {
    await useLightboxStore.getState().createWorkspace('Mine');

    expect(saveWorkspace).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mine' }));
  });
});

it('gives images loaded together a place each, whichever arrives first', async () => {
  useLightboxStore.setState({ images: new Map() });
  const arrive: Array<() => void> = [];
  vi.mocked(fetchIiifImageInfo).mockImplementation(
    () => new Promise((resolve) => arrive.push(() => resolve(null)))
  );
  const { loadImage, loadImages } = useLightboxStore.getState();
  const item = (id: number) =>
    ({ id, type: 'image', image_iiif: `/${id}/info.json` }) as Parameters<typeof loadImage>[0];

  const loading = loadImages([item(1), item(2), item(3)]);
  for (const next of [arrive[2]!, arrive[0]!, arrive[1]!]) {
    next();
    await new Promise((resolve) => setTimeout(resolve));
  }
  await loading;

  const places = [...useLightboxStore.getState().images.values()]
    .sort((a, b) => a.originalId - b.originalId)
    .map(({ position: { x, y, zIndex } }) => [x, y, zIndex]);
  expect(places).toEqual([
    [20, 20, 1],
    [440, 20, 2],
    [20, 440, 3],
  ]);
});
