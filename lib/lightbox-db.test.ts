/** @vitest-environment jsdom */
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LightboxImage } from './lightbox-db';

const MARK = 'lightbox-migration-version';

function image(id: string, overrides: Partial<LightboxImage> = {}): LightboxImage {
  return {
    id,
    workspaceId: 'ws',
    originalId: 1,
    type: 'image',
    imageUrl: 'https://example.test/a.jp2/full/max/0/default.jpg',
    position: { x: 9000, y: 7, zIndex: 3 },
    size: { width: 3000, height: 2000 },
    ...overrides,
  } as LightboxImage;
}

/** The database as version 2 of the lightbox left it. */
async function storeAsVersion2(images: LightboxImage[]) {
  const db = new Dexie('LightboxDatabase');
  db.version(2).stores({
    images: 'id, originalId, type, workspaceId, createdAt',
    workspaces: 'id, createdAt',
    sessions: 'id, name, createdAt',
    annotations: 'id, imageId, createdAt',
    regions: 'id, imageId, workspaceId, createdAt',
    stickyNotes: 'id, workspaceId, createdAt',
  });
  await db.table('images').bulkPut(images);
  db.close();
}

/** A page load: the module opens the database anew. */
async function openPage() {
  vi.resetModules();
  return import('./lightbox-db');
}

beforeEach(async () => {
  localStorage.clear();
  await Dexie.delete('LightboxDatabase');
});

describe('images of an old lightbox', () => {
  it('are repaired once', async () => {
    const small = { size: { width: 300, height: 200 }, imageUrl: '/full/!300,300/' };
    await storeAsVersion2([
      image('a'),
      image('b', small),
      image('c'),
      image('d', { workspaceId: 'x' }),
    ]);

    const { getWorkspaceImages, saveImage } = await openPage();
    const images = await getWorkspaceImages('ws');

    expect(images.map((i) => [i.position, i.size.width, i.imageUrl])).toEqual([
      [{ x: 20, y: 20, zIndex: 3 }, 400, expect.stringContaining('/full/!1200,1200/')],
      [{ x: 440, y: 20, zIndex: 3 }, 300, '/full/!300,300/'],
      [{ x: 20, y: 440, zIndex: 3 }, 400, expect.stringContaining('/full/!1200,1200/')],
    ]);
    expect((await getWorkspaceImages('x'))[0]!.position).toMatchObject({ x: 20, y: 20 });

    const moved = { ...images[0]!, position: { x: 700, y: 50, zIndex: 1 } };
    await saveImage(moved);
    expect((await (await openPage()).getWorkspaceImages('ws'))[0]).toEqual(moved);
  });

  it('are left alone when the page has repaired them before', async () => {
    localStorage.setItem(MARK, '2');
    await storeAsVersion2([image('a')]);

    const { getWorkspaceImages } = await openPage();

    expect(await getWorkspaceImages('ws')).toEqual([image('a')]);
  });
});

it('keeps the layout of a workset opened in a new browser', async () => {
  const shared = image('a', { position: { x: 333, y: 222, zIndex: 1 } });
  const workspace = { id: 'ws', name: 'Shared', images: ['a'], createdAt: 0, updatedAt: 0 };
  await (await openPage()).putWorkspaces([workspace], [shared]);

  expect(await (await openPage()).getWorkspaceImages('ws')).toEqual([shared]);
});
