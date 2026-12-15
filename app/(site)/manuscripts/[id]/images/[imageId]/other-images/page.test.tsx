import { describe, expect, it, vi } from 'vitest';

const { redirectMock } = vi.hoisted(() => ({ redirectMock: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: redirectMock }));

import OtherImagesRedirect from './page';

describe('image Other images route', () => {
  it('sends an old Other images link to the image', async () => {
    await OtherImagesRedirect({ params: Promise.resolve({ id: '1351', imageId: '56' }) });

    expect(redirectMock).toHaveBeenCalledWith('/manuscripts/1351/images/56');
  });
});
