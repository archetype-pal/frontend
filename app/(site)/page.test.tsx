import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ModelLabelsProvider } from '@/contexts/model-labels-context';
import { SiteFeaturesProvider } from '@/contexts/site-features-context';
import {
  DEFAULT_MODEL_LABELS,
  parseModelLabels,
  type ModelLabelKey,
  type ModelLabelsConfig,
} from '@/lib/model-labels';
import { renderWithQueryClient } from '@/test/render';
import Home from './page';

const mockState = vi.hoisted(() => ({ labels: null as unknown as ModelLabelsConfig }));

vi.mock('next-intl/server', () => ({
  getLocale: async () => 'en',
  getTranslations: async () => (key: string) => key,
}));

vi.mock('@/lib/model-labels-server', () => ({ readModelLabels: async () => mockState.labels }));

vi.mock('@/lib/site-features-server', async () => {
  const { getDefaultConfig } = await import('@/lib/site-features');
  return { readSiteFeatures: async () => getDefaultConfig() };
});

vi.mock('@/utils/api', () => ({
  getPublications: async () => ({ results: [] }),
  fetchCarouselItems: async () => [],
  getCarouselImageUrl: (url: string) => url,
}));

const EMPTY = { en: '', fr: '', de: '' };
const CONTEXT_URL = '/about/context';
const text = (key: ModelLabelKey) => DEFAULT_MODEL_LABELS[key].en;

async function renderHome(...emptied: ModelLabelKey[]) {
  mockState.labels = parseModelLabels({
    labels: {
      homeContextUrl: { en: CONTEXT_URL, fr: '', de: '' },
      ...Object.fromEntries(emptied.map((key) => [key, EMPTY])),
    },
  })!;
  return renderWithQueryClient(
    <SiteFeaturesProvider>
      <ModelLabelsProvider initialConfig={mockState.labels}>{await Home()}</ModelLabelsProvider>
    </SiteFeaturesProvider>
  );
}

const hrefs = () => screen.getAllByRole('link').map((link) => link.getAttribute('href'));

describe('<Home>', () => {
  it('shows the default text for labels never saved', async () => {
    await renderHome();

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Welcome toArchetype');
    expect(screen.getByText(text('homeHeroEyebrow'))).toBeTruthy();
    expect(screen.getByText(text('homeHeroSubtitle'))).toBeTruthy();
    expect(screen.getByText(text('homeQuote'))).toBeTruthy();
    expect(screen.getByText(text('homeQuoteLinkLabel'))).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(3);
  });

  it('hides each hero text that was emptied', async () => {
    const { container } = await renderHome(
      'homeHeroEyebrow',
      'homeHeroTitle',
      'homeHeroTitleEmphasis',
      'homeHeroSubtitle'
    );

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByText(text('homeHeroEyebrow'))).toBeNull();
    expect(screen.queryByText(text('homeHeroSubtitle'))).toBeNull();
    expect(container.querySelector('p:empty')).toBeNull();
  });

  it('hides a card once both its title and its description are emptied', async () => {
    await renderHome('homeCardHandsTitle', 'homeCardContextTitle', 'homeCardContextDesc');

    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
    expect(screen.getByText(text('homeCardHandsDesc'))).toBeTruthy();
    // Only the link under the quote is left pointing at the context page.
    expect(hrefs().filter((href) => href === CONTEXT_URL)).toHaveLength(1);
  });

  it('hides the collection strip when no card is left', async () => {
    const { container } = await renderHome(
      'homeCardManuscriptsTitle',
      'homeCardManuscriptsDesc',
      'homeCardHandsTitle',
      'homeCardHandsDesc',
      'homeCardContextTitle',
      'homeCardContextDesc'
    );

    expect(container.querySelector('#explore')).toBeNull();
  });

  it('hides the quote but keeps its link', async () => {
    const { container } = await renderHome('homeQuote');

    expect(container.querySelector('blockquote')).toBeNull();
    expect(screen.getByText(text('homeQuoteLinkLabel'))).toBeTruthy();
  });

  it('hides the whole about block when the quote and its link label are emptied', async () => {
    await renderHome('homeQuote', 'homeQuoteLinkLabel');

    expect(screen.queryByText('aboutEyebrow')).toBeNull();
  });
});
