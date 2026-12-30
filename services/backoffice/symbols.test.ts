import { expect, it, vi } from 'vitest';

const proxyFetchMock = vi.fn();
vi.mock('@/lib/api-fetch', () => ({
  proxyFetch: (...args: unknown[]) => proxyFetchMock(...args),
}));

import { getCharacterTypes } from './symbols';
import { jsonResponse } from '@/test/responses';

it('reads the character types from the metadata of the characters endpoint', async () => {
  proxyFetchMock.mockResolvedValueOnce(
    jsonResponse(
      { actions: { POST: { type: { choices: [{ value: 'Rune', display_name: 'Rune' }] } } } },
      200
    )
  );

  await expect(getCharacterTypes()).resolves.toEqual([{ value: 'Rune', label: 'Rune' }]);
  expect(proxyFetchMock).toHaveBeenCalledWith(
    '/api/v1/symbols_structure/management/symbols/characters/',
    expect.objectContaining({ method: 'OPTIONS' })
  );
});
