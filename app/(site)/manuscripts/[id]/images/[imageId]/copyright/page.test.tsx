/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '@/test/responses';

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));

vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }));
vi.mock('@/lib/api-fetch', () => ({ apiFetch }));

import CopyrightTabPage from './page';

const TERMS = 'https://rightsstatements.org/vocab/InC-EDU/1.0/';

async function renderTab(rights?: { rights_statement: string; attribution: string }) {
  apiFetch.mockResolvedValue(jsonResponse({ id: 9, item_part: 5, rights }));
  render(await CopyrightTabPage({ params: Promise.resolve({ id: '5', imageId: '9' }) }));
}

beforeEach(() => {
  apiFetch.mockReset();
});

describe('image copyright tab', () => {
  it('shows the notice and links the rights statement', async () => {
    await renderTab({ rights_statement: TERMS, attribution: '© Example Archive' });

    expect(screen.getByText('© Example Archive')).toBeTruthy();
    expect(screen.getByRole('link', { name: TERMS }).getAttribute('href')).toBe(TERMS);
  });

  it('shows a notice that has no rights statement', async () => {
    await renderTab({ rights_statement: '', attribution: '© Example Archive' });

    expect(screen.getByText('© Example Archive')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('says so when nothing is recorded', async () => {
    await renderTab({ rights_statement: '', attribution: '' });

    expect(screen.getByText('none')).toBeTruthy();
  });
});
