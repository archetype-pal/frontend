import { useRef, useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UserProfile } from '@/types';

const { updateProfile, logout, toastSuccess } = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  logout: vi.fn(),
  toastSuccess: vi.fn(),
}));

const USER: UserProfile = {
  id: 7,
  username: 'ada',
  first_name: 'Ada',
  last_name: 'King',
  email: 'ada@example.org',
  is_staff: false,
  is_superuser: false,
};

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: USER, updateProfile, logout }),
}));
vi.mock('sonner', () => ({ toast: { success: toastSuccess } }));

import { BackofficeApiError } from '@/services/backoffice/api-client';

import { AccountDialog } from './account-dialog';

const onOpenChange = vi.fn();

function renderDialog() {
  return render(<AccountDialog open onOpenChange={onOpenChange} />);
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('profile tab', () => {
  it('starts from the current profile, with Save off until something changes', () => {
    renderDialog();

    expect(screen.getByText('@ada')).toBeTruthy();
    expect((screen.getByLabelText('First name') as HTMLInputElement).value).toBe('Ada');
    expect((screen.getByLabelText('Last name') as HTMLInputElement).value).toBe('King');
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('ada@example.org');
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    type('Last name', 'Lovelace');

    expect(save.disabled).toBe(false);
  });

  it('saves the changes, confirms, and closes', async () => {
    updateProfile.mockResolvedValue({ ...USER, last_name: 'Lovelace' });
    renderDialog();

    type('Last name', 'Lovelace');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(updateProfile).toHaveBeenCalledWith({
      first_name: 'Ada',
      last_name: 'Lovelace',
      email: 'ada@example.org',
    });
    expect(toastSuccess).toHaveBeenCalledWith('Profile saved.');
  });

  it("shows Django's message under the field it is about and stays open", async () => {
    updateProfile.mockRejectedValue(
      new BackofficeApiError(400, { email: ['Enter a valid email address.'] })
    );
    renderDialog();

    type('Email', 'ada@example');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    const message = await screen.findByText('Enter a valid email address.');
    expect(screen.getByLabelText('Email').getAttribute('aria-describedby')).toBe(
      message.parentElement?.id
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('signs out when the session has ended', async () => {
    updateProfile.mockRejectedValue(new BackofficeApiError(401, {}));
    renderDialog();

    type('First name', 'Augusta');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('closing', () => {
  function WithMenuButton() {
    const buttonRef = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(true);
    return (
      <>
        <button ref={buttonRef} type="button">
          Account menu
        </button>
        <AccountDialog open={open} onOpenChange={setOpen} returnFocusRef={buttonRef} />
      </>
    );
  }

  it('hands focus back to the menu button that opened it', async () => {
    render(<WithMenuButton />);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Account menu')));
  });
});
