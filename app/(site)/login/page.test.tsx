import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { push, replace, login } = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  login: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
}));

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: null, login }),
}));

import LoginPage from './page';

const submits: Event[] = [];
const recordSubmit = (event: Event) => submits.push(event);

beforeEach(() => {
  push.mockReset();
  replace.mockReset();
  login.mockReset().mockResolvedValue({ capabilities: { manage: false } });
  submits.length = 0;
  window.addEventListener('submit', recordSubmit);
});

afterEach(() => {
  window.removeEventListener('submit', recordSubmit);
});

function renderForm() {
  render(<LoginPage />);
  return screen.getByRole('button', { name: 'Sign in' }).closest('form')!;
}

describe('<LoginPage>', () => {
  it('posts the form, so a submit before the page script loads keeps the password out of the URL', () => {
    const form = renderForm();

    expect(form.method).toBe('post');
    expect(screen.getByLabelText('Username').getAttribute('name')).toBe('username');
    expect(screen.getByLabelText('Password').getAttribute('name')).toBe('password');
  });

  it('signs in through login() and cancels the browser submit', async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'ali' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'quiet harbour' } });

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(submits).toHaveLength(1);
    expect(submits[0].defaultPrevented).toBe(true);
    expect(login).toHaveBeenCalledWith('ali', 'quiet harbour');
    await waitFor(() => expect(push).toHaveBeenCalledWith('/'));
  });
});
