/** @vitest-environment jsdom */
import * as React from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TooltipProvider } from '@/components/ui/tooltip';
import { helpTexts, type HelpFieldKey } from '@/lib/backoffice/help-texts';
import { backofficeKeys } from '@/lib/backoffice/query-keys';
import type { BackofficeText, TextItemPart } from '@/types/backoffice';

vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));

const proxyFetchMock = vi.fn();
vi.mock('@/lib/api-fetch', () => ({
  proxyFetch: (...args: unknown[]) => proxyFetchMock(...args),
}));

import { ItemPartContentsSection } from './item-part-contents-section';
import { renderWithQueryClient } from '@/test/render';

const TEXTS_URL = '/api/v1/manuscripts/management/texts/';
const LINKS_URL = '/api/v1/manuscripts/management/text-item-parts/';

const DATES = [
  { id: 1, date: '1150', min_weight: 1150, max_weight: 1150 },
  { id: 2, date: 's. xii', min_weight: 1100, max_weight: 1199 },
  { id: 3, date: 's. xii ex.', min_weight: 1170, max_weight: 1199 },
];

const GOSPEL: BackofficeText = {
  id: 30,
  name: 'Gospel of Mark',
  date: 2,
  date_display: 's. xii',
  item_part_count: 1,
};

const GOSPEL_LINK: TextItemPart = {
  id: 7,
  item_part: 5,
  text: 30,
  text_name: 'Gospel of Mark',
  text_date: 2,
  text_date_display: 's. xii',
  copy_date: null,
  copy_date_display: null,
  locus: 'fols 1r-20v',
};

const PSALTER_LINK: TextItemPart = {
  id: 8,
  item_part: 5,
  text: 31,
  text_name: 'Psalter',
  text_date: null,
  text_date_display: null,
  copy_date: 1,
  copy_date_display: '1150',
  locus: 'fol. 21r',
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let gospelPartCount = 1;
let linkResponses: Array<Response | Promise<Response>> = [];

function requests() {
  return proxyFetchMock.mock.calls.map((call) => {
    const [path, init] = call as [string, RequestInit | undefined];
    return {
      method: init?.method ?? 'GET',
      path,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    };
  });
}

const TEXT_PICKER = /^Text\s*\(required\)$/;

const writes = () => requests().filter((request) => request.method !== 'GET');

function section(links: TextItemPart[]) {
  return (
    <ItemPartContentsSection
      historicalItemId={3}
      itemPartId={5}
      itemPartLabel="Part A"
      links={links}
    />
  );
}

function renderSection(links: TextItemPart[] = [GOSPEL_LINK, PSALTER_LINK]) {
  const { client, rerender } = renderWithQueryClient(section(links), { tooltip: true });
  const setLinks = (next: TextItemPart[]) =>
    rerender(
      <QueryClientProvider client={client}>
        <TooltipProvider>{section(next)}</TooltipProvider>
      </QueryClientProvider>
    );
  return { client, setLinks, invalidateSpy: vi.spyOn(client, 'invalidateQueries') };
}

// A date option reads as its label, then its years.
const named = (label: string) => (name: string) => name.replace(/\s+\d+(–\d+)?$/, '') === label;

async function chooseOption(trigger: HTMLElement, option: string) {
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole('option', { name: named(option) }));
}

function searchTexts(value: string) {
  fireEvent.click(screen.getByRole('combobox', { name: TEXT_PICKER }));
  fireEvent.change(screen.getByPlaceholderText('Search texts by name...'), {
    target: { value },
  });
}

function addButton() {
  return screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement;
}

/** What the help tooltip of `trigger` says, closing it again afterwards. */
async function tooltipOf(trigger: HTMLElement) {
  fireEvent.focus(trigger);
  const said = (await screen.findByRole('tooltip')).textContent;
  fireEvent.blur(trigger);
  await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  return said;
}

const describes = (field: HelpFieldKey) => expect.stringContaining(helpTexts[field].description);

/** Each help in the open dialog, as its label and what its tooltip says. */
async function dialogHelp() {
  const helps = within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Help' });
  const found: Array<[string | null | undefined, string | null]> = [];
  for (const help of helps) {
    found.push([help.parentElement?.querySelector('label')?.textContent, await tooltipOf(help)]);
  }
  return found;
}

beforeEach(() => {
  gospelPartCount = 1;
  linkResponses = [];
  proxyFetchMock.mockReset();
  proxyFetchMock.mockImplementation(async (path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (path === '/api/v1/management/common/dates/') return json(DATES);
    if (method === 'GET' && path.startsWith(`${TEXTS_URL}?`)) {
      const search = new URLSearchParams(path.split('?')[1]).get('search') ?? '';
      if (search === 'slow') return new Promise<Response>(() => {});
      if (search === 'broken') return json({ detail: 'Server error' }, 500);
      const results = GOSPEL.name.toLowerCase().includes(search.toLowerCase()) ? [GOSPEL] : [];
      return json({ count: results.length, next: null, previous: null, results });
    }
    if (method === 'GET' && path === `${TEXTS_URL}30/`) {
      return json({ ...GOSPEL, item_part_count: gospelPartCount });
    }
    if (method === 'POST' && path === TEXTS_URL) {
      return json(
        { id: 31, name: 'Psalter', date: 1, date_display: '1150', item_part_count: 0 },
        201
      );
    }
    if (method === 'POST' && path === LINKS_URL) return linkResponses.shift() ?? json({}, 201);
    if (method === 'PATCH') return json({});
    if (method === 'DELETE') return new Response(null, { status: 204 });
    throw new Error(`Unexpected ${method} ${path}`);
  });
});

describe('ItemPartContentsSection', () => {
  it('lists each text of the part with its locus, name, text date and copy date', () => {
    renderSection();

    expect(screen.getByText('Contents (2)')).toBeDefined();
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Locus',
      'Text',
      'Text date',
      'Copy date',
      'Actions',
    ]);
    const rows = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) =>
        within(row)
          .getAllByRole('cell')
          .slice(0, 4)
          .map((cell) => cell.textContent)
      );
    expect(rows).toEqual([
      ['fols 1r-20v', 'Gospel of Mark', 's. xii', ''],
      ['fol. 21r', 'Psalter', '', '1150'],
    ]);
  });

  it('explains each column in a help tooltip that leaves the header name as it was', async () => {
    renderSection();

    const headers = ['Locus', 'Text', 'Text date', 'Copy date'].map((name) =>
      screen.getByRole('columnheader', { name })
    );
    const said = [];
    for (const header of headers) {
      said.push(await tooltipOf(header.querySelector<HTMLElement>('button[aria-hidden="true"]')!));
    }
    expect(said).toEqual([
      describes('contents.locus'),
      describes('contents.text'),
      describes('contents.textDate'),
      describes('contents.copyDate'),
    ]);
    expect(
      screen.getByRole('columnheader', { name: 'Actions' }).querySelector('button')
    ).toBeNull();
  });

  it('says when the part has no texts yet', () => {
    renderSection([]);

    expect(screen.getByText('Contents (0)')).toBeDefined();
    expect(screen.getByText('No texts yet.')).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('puts an existing text in the part with its copy date and locus, posting only the link', async () => {
    const { invalidateSpy } = renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Add text' }));

    searchTexts('gospel');
    fireEvent.click(await screen.findByRole('option', { name: /Gospel of Mark/ }));
    expect(screen.queryByRole('combobox', { name: 'Text date' })).toBeNull();
    await chooseOption(screen.getByRole('combobox', { name: 'Copy date' }), 's. xii');
    fireEvent.change(screen.getByLabelText('Locus'), { target: { value: ' fols 1r-20v ' } });
    fireEvent.click(addButton());

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toEqual([
      {
        method: 'POST',
        path: LINKS_URL,
        body: { item_part: 5, text: 30, copy_date: 2, locus: 'fols 1r-20v' },
      },
    ]);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: backofficeKeys.manuscripts.detail(3),
    });
  });

  it('creates a new text with its date first, then puts it in the part', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Add text' }));

    searchTexts('  Psalter ');
    fireEvent.click(await screen.findByRole('button', { name: 'Create "Psalter"' }));
    expect(screen.getByRole('combobox', { name: TEXT_PICKER }).textContent).toContain('Psalter');
    await chooseOption(screen.getByRole('combobox', { name: 'Text date' }), '1150');
    fireEvent.click(addButton());

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toEqual([
      { method: 'POST', path: TEXTS_URL, body: { name: 'Psalter', date: 1 } },
      {
        method: 'POST',
        path: LINKS_URL,
        body: { item_part: 5, text: 31, copy_date: null, locus: '' },
      },
    ]);
  });

  it('sends only the link again when it failed after the new text was saved', async () => {
    linkResponses = [json({ detail: 'Server error' }, 500)];
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Add text' }));

    searchTexts('Psalter');
    fireEvent.click(await screen.findByRole('button', { name: 'Create "Psalter"' }));
    fireEvent.click(addButton());
    await waitFor(() => expect(addButton().disabled).toBe(false));
    expect(writes()).toHaveLength(2);
    fireEvent.click(addButton());

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes().map((request) => `${request.method} ${request.path}`)).toEqual([
      `POST ${TEXTS_URL}`,
      `POST ${LINKS_URL}`,
      `POST ${LINKS_URL}`,
    ]);
    expect(writes()[2].body).toEqual({ item_part: 5, text: 31, copy_date: null, locus: '' });
  });

  it('keeps Add enabled while saving and ignores a second click', async () => {
    let finishLink: (response: Response) => void = () => {};
    linkResponses = [
      new Promise<Response>((resolve) => {
        finishLink = resolve;
      }),
    ];
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Add text' }));
    searchTexts('gospel');
    fireEvent.click(await screen.findByRole('option', { name: /Gospel of Mark/ }));

    fireEvent.click(addButton());
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(addButton().disabled).toBe(false);
    fireEvent.click(addButton());
    finishLink(json({}, 201));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toHaveLength(1);
  });

  it('offers to create only a name that no text has yet', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Add text' }));

    searchTexts('gospel of mark');
    await screen.findByRole('option', { name: /Gospel of Mark/ });
    expect(screen.queryByRole('button', { name: /^Create/ })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('Search texts by name...'), {
      target: { value: 'gospel' },
    });
    expect(await screen.findByRole('button', { name: 'Create "gospel"' })).toBeDefined();
  });

  it('offers no Create while the search is running or after it failed', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Add text' }));

    searchTexts('slow');
    await waitFor(() =>
      expect(requests().some((request) => request.path.includes('search=slow'))).toBe(true)
    );
    expect(screen.queryByRole('button', { name: /^Create/ })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('Search texts by name...'), {
      target: { value: 'broken' },
    });
    await screen.findByText('The search failed.');
    expect(screen.queryByRole('button', { name: /^Create/ })).toBeNull();
  });

  it('explains each field of the add dialog beside its label', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Add text' }));

    searchTexts('Psalter');
    fireEvent.click(await screen.findByRole('button', { name: 'Create "Psalter"' }));

    expect(await dialogHelp()).toEqual([
      ['Text*(required)', describes('contents.text')],
      ['Text date', describes('contents.textDate')],
      ['Copy date', describes('contents.copyDate')],
      ['Locus', describes('contents.locus')],
    ]);
  });

  it('saves a changed copy date and locus on the link only', async () => {
    const { invalidateSpy } = renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));

    await chooseOption(screen.getByRole('combobox', { name: 'Copy date' }), '1150');
    fireEvent.change(screen.getByLabelText('Locus'), { target: { value: 'fols 2r-20v' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toEqual([
      { method: 'PATCH', path: `${LINKS_URL}7/`, body: { copy_date: 1, locus: 'fols 2r-20v' } },
    ]);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: backofficeKeys.manuscripts.detail(3),
    });
  });

  it('saves a changed name and date on the text only, refreshing every manuscript', async () => {
    const { invalidateSpy } = renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));

    fireEvent.change(screen.getByLabelText(/^Name/), {
      target: { value: 'Gospel of Mark, Latin ' },
    });
    await chooseOption(screen.getByRole('combobox', { name: 'Text date' }), 'None');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toEqual([
      {
        method: 'PATCH',
        path: `${TEXTS_URL}30/`,
        body: { name: 'Gospel of Mark, Latin', date: null },
      },
    ]);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: backofficeKeys.manuscripts.all() });
  });

  it('compares with the saved values after a save that stopped half way', async () => {
    let linkPatches = 0;
    const fallback = proxyFetchMock.getMockImplementation()!;
    proxyFetchMock.mockImplementation(async (path: string, init?: RequestInit) => {
      if (init?.method === 'PATCH' && path === `${LINKS_URL}7/` && linkPatches++ === 0) {
        return json({ detail: 'Server error' }, 500);
      }
      return fallback(path, init);
    });
    const { setLinks } = renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));

    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Gospel of Luke' } });
    fireEvent.change(screen.getByLabelText('Locus'), { target: { value: 'fols 2r-20v' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    setLinks([{ ...GOSPEL_LINK, text_name: 'Gospel of Luke' }, PSALTER_LINK]);

    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Gospel of Mark' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toEqual([
      { method: 'PATCH', path: `${TEXTS_URL}30/`, body: { name: 'Gospel of Luke', date: 2 } },
      { method: 'PATCH', path: `${LINKS_URL}7/`, body: { copy_date: null, locus: 'fols 2r-20v' } },
      { method: 'PATCH', path: `${TEXTS_URL}30/`, body: { name: 'Gospel of Mark', date: 2 } },
      { method: 'PATCH', path: `${LINKS_URL}7/`, body: { copy_date: null, locus: 'fols 2r-20v' } },
    ]);
  });

  it('explains each field of the edit dialog beside its label', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));

    expect(await dialogHelp()).toEqual([
      ['Name*(required)', describes('contents.text')],
      ['Text date', describes('contents.textDate')],
      ['Probable text dates', describes('contents.probableDates')],
      ['Dating notes', describes('contents.datingNotes')],
      ['Copy date', describes('contents.copyDate')],
      ['Locus', describes('contents.locus')],
    ]);
  });

  it('closes the edit dialog when its link is removed meanwhile', async () => {
    const { setLinks } = renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));
    expect(screen.getByRole('dialog')).toBeDefined();

    setLinks([PSALTER_LINK]);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('saves changed probable dates and dating notes on the text only', async () => {
    renderSection([
      { ...GOSPEL_LINK, text_probable_dates: [1], text_dating_notes: 'Script of the 1150s.' },
      PSALTER_LINK,
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Remove 1150' }));
    await chooseOption(screen.getByRole('combobox', { name: 'Probable text dates' }), 's. xii ex.');
    fireEvent.change(screen.getByLabelText('Dating notes'), {
      target: { value: 'Script of the late 12th century.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toEqual([
      {
        method: 'PATCH',
        path: `${TEXTS_URL}30/`,
        body: {
          name: 'Gospel of Mark',
          date: 2,
          probable_dates: [3],
          dating_notes: 'Script of the late 12th century.',
        },
      },
    ]);
  });

  it('does not offer the text date as a probable date', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));

    const probable = screen.getByRole('combobox', { name: 'Probable text dates' });
    fireEvent.click(probable);
    await screen.findByRole('option', { name: named('1150') });
    expect(screen.queryByRole('option', { name: named('s. xii') })).toBeNull();
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });

    await chooseOption(screen.getByRole('combobox', { name: 'Text date' }), 'None');
    fireEvent.click(screen.getByRole('combobox', { name: 'Probable text dates' }));
    expect(await screen.findByRole('option', { name: named('s. xii') })).toBeDefined();
  });

  it('drops a probable date once it becomes the text date', async () => {
    renderSection([{ ...GOSPEL_LINK, text_probable_dates: [1, 3] }, PSALTER_LINK]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));

    await chooseOption(screen.getByRole('combobox', { name: 'Text date' }), '1150');

    expect(screen.queryByRole('button', { name: 'Remove 1150' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toEqual([
      {
        method: 'PATCH',
        path: `${TEXTS_URL}30/`,
        body: { name: 'Gospel of Mark', date: 1, probable_dates: [3] },
      },
    ]);
  });

  it('sees the same probable dates in another order as no change', async () => {
    renderSection([{ ...GOSPEL_LINK, text_probable_dates: [1, 3] }, PSALTER_LINK]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Remove 1150' }));
    await chooseOption(screen.getByRole('combobox', { name: 'Probable text dates' }), '1150');

    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('says the text is in other parts too when it is', async () => {
    gospelPartCount = 2;
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));

    expect(
      await screen.findByText('Also in 1 other part. A change to the text shows there too.')
    ).toBeDefined();
  });

  it('says nothing about other parts when the text is only in this one', async () => {
    const { client } = renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gospel of Mark in Part A' }));

    await waitFor(() =>
      expect(client.getQueryState(backofficeKeys.texts.detail(30))?.status).toBe('success')
    );
    expect(screen.queryByText(/other part/)).toBeNull();
  });

  it('removes only the link from the part, after a confirm', async () => {
    const { invalidateSpy } = renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Gospel of Mark from Part A' }));
    expect(writes()).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() =>
      expect(writes()).toEqual([{ method: 'DELETE', path: `${LINKS_URL}7/`, body: undefined }])
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: backofficeKeys.manuscripts.detail(3),
    });
  });
});
