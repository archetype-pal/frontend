import { describe, expect, it, vi } from 'vitest';

const { redirectMock } = vi.hoisted(() => ({ redirectMock: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: redirectMock }));

import TextsRedirect from './page';

describe('image Texts route', () => {
  it('sends an old Texts link to the image', async () => {
    await TextsRedirect({ params: Promise.resolve({ id: '1351', imageId: '56' }) });

    expect(redirectMock).toHaveBeenCalledWith('/manuscripts/1351/images/56');
  });
});
