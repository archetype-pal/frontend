import { useRef, useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UserProfile } from '@/types';

const { updateProfile, logout, changeUserPassword, toastSuccess } = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  logout: vi.fn(),
  changeUserPassword: vi.fn(),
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
vi.mock('@/utils/api', () => ({ changeUserPassword }));
vi.mock('sonner', () => ({ toast: { success: toastSuccess } }));

import { BackofficeApiError } from '@/services/backoffice/api-client';

import { AccountDialog } from './account-dialog';

const onOpenChange = vi.fn();

function renderDialog(props: { uploadsInFlight?: boolean } = {}) {
  return render(<AccountDialog open onOpenChange={onOpenChange} {...props} />);
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function openPasswordTab() {
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Password' }), { button: 0 });
}

function fillPasswords(current: string, next: string, confirm = next) {
  type('Current password', current);
  type('New password', next);
  type('Confirm new password', confirm);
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

describe('password tab', () => {
  it('stops a mismatched confirmation before calling the API', () => {
    renderDialog();
    openPasswordTab();

    fillPasswords('old-secret', 'Ax-new-quill-9', 'Ax-new-quill-8');
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    expect(screen.getByText('The new passwords do not match.')).toBeTruthy();
    expect(changeUserPassword).not.toHaveBeenCalled();

    type('Confirm new password', 'Ax-new-quill-9');
    expect(screen.queryByText('The new passwords do not match.')).toBeNull();
  });

  it('shows all three passwords from one checkbox', () => {
    renderDialog();
    openPasswordTab();
    const fields = ['Current password', 'New password', 'Confirm new password'].map(
      (label) => screen.getByLabelText(label) as HTMLInputElement
    );
    expect(fields.map((field) => field.type)).toEqual(['password', 'password', 'password']);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Show passwords' }));

    expect(fields.map((field) => field.type)).toEqual(['text', 'text', 'text']);
  });

  it('changes the password, confirms, and closes', async () => {
    changeUserPassword.mockResolvedValue(undefined);
    renderDialog();
    openPasswordTab();

    fillPasswords('old-secret', 'Ax-new-quill-9');
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(changeUserPassword).toHaveBeenCalledWith({
      current_password: 'old-secret',
      new_password: 'Ax-new-quill-9',
    });
    expect(toastSuccess).toHaveBeenCalledWith(
      'Password changed. Your other sessions are signed out.'
    );
  });

  it.each([
    [
      'a wrong current password in its own words',
      new BackofficeApiError(400, { current_password: ['Invalid password.'] }),
      ['The current password is incorrect.'],
    ],
    [
      'every validator message for the new password',
      new BackofficeApiError(400, {
        new_password: ['This password is too short.', 'This password is too common.'],
      }),
      ['This password is too short.', 'This password is too common.'],
    ],
    [
      'a throttled attempt',
      new BackofficeApiError(429, { detail: 'Request was throttled.' }),
      ['Too many attempts. Wait a minute and try again.'],
    ],
  ])('reports %s', async (_case, error, messages) => {
    changeUserPassword.mockRejectedValue(error);
    renderDialog();
    openPasswordTab();

    fillPasswords('old-secret', 'Ax-new-quill-9');
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    for (const message of messages) expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText('Invalid password.')).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('holds the change back while uploads are running', () => {
    renderDialog({ uploadsInFlight: true });
    openPasswordTab();

    expect(
      screen.getByText('Uploads are in progress. Change your password once they finish.')
    ).toBeTruthy();
    const submit = screen.getByRole('button', { name: 'Update password' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fillPasswords('old-secret', 'Ax-new-quill-9');
    fireEvent.submit(submit.closest('form')!);

    expect(changeUserPassword).not.toHaveBeenCalled();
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
