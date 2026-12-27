import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { useUnsavedGuard } from '@/hooks/backoffice/use-unsaved-guard';
import { SearchCommand } from './search-command';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/contexts/model-labels-context', () => import('@/test/mocks/model-labels-context'));
vi.mock('@/hooks/backoffice/use-recent-entities', () => ({
  useRecentEntities: () => ({ entities: [] }),
}));

it('asks before it leaves a page with unsaved changes', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  renderHook(() => useUnsavedGuard(true));
  render(<SearchCommand open onOpenChange={vi.fn()} />);

  fireEvent.click(screen.getByText('Scribes'));
  expect(push).not.toHaveBeenCalled();

  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByText('Scribes'));
  expect(push).toHaveBeenCalledWith('/backoffice/scribes');
  expect(confirm).toHaveBeenCalledTimes(2);
  confirm.mockRestore();
});
