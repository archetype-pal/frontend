import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getDefaultConfig } from '@/lib/site-features';
import type { MenuHeading, PageListItem } from '@/lib/pages';
import Footer from './footer';

const mockState = vi.hoisted(() => ({
  partners: [] as { id: number; name: string; logo: string; url: string }[],
  pages: [] as PageListItem[],
  headings: [] as MenuHeading[],
  aboutEnabled: true,
  footerLine1: '',
}));

vi.mock('next-intl/server', () => ({
  getLocale: async () => 'en',
  getTranslations: async () => (key: string) => key,
}));

vi.mock('@/lib/model-labels-server', async () => {
  const { getDefaultModelLabelsConfig } = await import('@/lib/model-labels');
  return {
    readModelLabels: async () => {
      const config = getDefaultModelLabelsConfig();
      config.labels.footerLine1.en = mockState.footerLine1;
      return config;
    },
  };
});

vi.mock('@/lib/pages-server', () => ({
  getPublishedPages: async () => mockState.pages,
  getMenuHeadings: async () => mockState.headings,
}));

vi.mock('@/lib/site-features-server', () => ({
  readSiteFeatures: async () => {
    const config = getDefaultConfig();
    config.sections.about = mockState.aboutEnabled;
    return config;
  },
}));

vi.mock('@/utils/api', () => ({
  fetchPartners: async () => mockState.partners,
  getCarouselImageUrl: (url: string) => url,
}));

function quickLink(slug: string, menuHeading: string | null): PageListItem {
  return {
    id: 0,
    slug,
    title: { en: slug, fr: '', de: '' },
    status: 'Published',
    menu_heading: menuHeading,
    order: 0,
    include_in_quick_link: true,
    updated_at: '',
  };
}

async function quickLinkHrefs() {
  render(await Footer());
  return screen
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'))
    .filter((href) => href?.startsWith('/about/'));
}

beforeEach(() => {
  mockState.headings = [{ id: 1, slug: 'help', title: { en: 'Help', fr: '', de: '' } }];
  mockState.pages = [
    quickLink('accessibility', null),
    quickLink('how-to-use', 'help'),
    quickLink('orphan', 'deleted-heading'),
    { ...quickLink('not-a-quick-link', null), include_in_quick_link: false },
  ];
  mockState.aboutEnabled = true;
});

describe('<Footer> quick links', () => {
  it('lists every quick-link page while About is on', async () => {
    expect(await quickLinkHrefs()).toEqual([
      '/about/accessibility',
      '/about/how-to-use',
      '/about/orphan',
    ]);
  });

  it("drops About's pages when About is off, since they 404", async () => {
    mockState.aboutEnabled = false;
    // The deleted heading's page falls back under About, so it goes too.
    expect(await quickLinkHrefs()).toEqual(['/about/how-to-use']);
  });
});

describe('<Footer> label links', () => {
  async function renderLine1(text: string) {
    mockState.footerLine1 = text;
    render(await Footer());
  }
  const hrefOf = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

  it('renders [text](url) as links inside the copy', async () => {
    await renderLine1(
      'The [Project](/about/project) is maintained by [AOROC](https://archeo.ens.fr/) (Paris).'
    );
    expect(hrefOf('Project')).toBe('/about/project');
    expect(hrefOf('AOROC')).toBe('https://archeo.ens.fr/');
    expect(screen.getByText(/is maintained by/).textContent).toBe(
      'The Project is maintained by AOROC (Paris).'
    );
  });

  it('keeps only the text of a link with an unsafe URL', async () => {
    await renderLine1('Read [this](javascript:alert) or [that](//evil.example).');
    expect(screen.getByText(/^Read/).textContent).toBe('Read this or that.');
    expect(screen.queryByRole('link', { name: /this|that/ })).toBeNull();
  });

  it('accepts parentheses in a URL', async () => {
    await renderLine1('See ([Foo](https://en.wikipedia.org/wiki/Foo_(bar))).');
    expect(hrefOf('Foo')).toBe('https://en.wikipedia.org/wiki/Foo_(bar)');
    expect(screen.getByText(/^See/).textContent).toBe('See (Foo).');
  });

  it('shows HTML as text', async () => {
    const html = '<a href="https://example.org">Site</a> [1]';
    await renderLine1(html);
    expect(screen.getByText(html).textContent).toBe(html);
  });

  it('leaves out a cleared line', async () => {
    await renderLine1('Copy');
    const column = screen.getByText('Copy').parentElement;
    expect(column?.querySelectorAll('p')).toHaveLength(1);
  });

  it('links to Archetype', async () => {
    await renderLine1('Copy');
    expect(hrefOf('poweredBy')).toBe('https://archetype-pal.ink');
  });
});

it('shows the Partners column only when there is a partner', async () => {
  const { unmount } = render(await Footer());
  expect(screen.queryByRole('heading', { name: 'partners' })).toBeNull();
  unmount();

  mockState.partners = [{ id: 1, name: 'A Library', logo: '/logo.png', url: '' }];
  render(await Footer());
  expect(screen.getByRole('heading', { name: 'partners' })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'A Library' })).toBeTruthy();
  mockState.partners = [];
});
