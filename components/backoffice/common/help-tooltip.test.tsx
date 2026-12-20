import type { ReactElement } from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { helpTexts } from '@/lib/backoffice/help-texts';
import { renderWithQueryClient } from '@/test/render';

import { FieldLabel, HelpTooltip } from './help-tooltip';

const render = (ui: ReactElement) => renderWithQueryClient(ui, { tooltip: true });

describe('FieldLabel', () => {
  it('puts the help beside the label, so the field is named by the label text alone', () => {
    render(
      <>
        <FieldLabel htmlFor="hair-type" helpField="manuscript.hair_type">
          Hair type
        </FieldLabel>
        <input id="hair-type" />
      </>
    );

    const label = screen.getByText('Hair type');
    const help = screen.getByRole('button', { name: 'Help' });
    expect(label.tagName).toBe('LABEL');
    expect(help.closest('label')).toBeNull();
    expect(help.parentElement).toBe(label.parentElement);
    expect(screen.getByLabelText('Hair type')).toBe(
      screen.getByRole('textbox', { name: 'Hair type' })
    );
  });

  it('keeps "(required)" inside the label', () => {
    render(
      <>
        <FieldLabel required htmlFor="item-type" helpField="manuscript.type">
          Type
        </FieldLabel>
        <input id="item-type" />
      </>
    );

    expect(screen.getByText('Type').textContent).toBe('Type*(required)');
    expect(screen.getByRole('textbox', { name: /^Type\s*\(required\)$/ })).toBeDefined();
  });
});

describe('HelpTooltip', () => {
  it('shows the description and example of its field', async () => {
    render(<HelpTooltip field="manuscript.hair_type" />);

    fireEvent.focus(screen.getByRole('button', { name: 'Help' }));

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip.textContent).toContain(helpTexts['manuscript.hair_type'].description);
    expect(tooltip.textContent).toContain('Example: HFHF');
    const code = tooltip.querySelector('code');
    expect(code?.closest('p')?.className).toContain('text-primary-foreground');
    expect(code?.closest('p')?.className).not.toContain('text-muted-foreground');
    expect(code?.className).toContain('bg-primary-foreground/');
    expect(code?.className).toContain('text-primary-foreground');
    expect(code?.className).not.toContain('bg-muted');
  });

  it('shows no example when its field has none', async () => {
    render(<HelpTooltip field="manuscript.type" />);

    fireEvent.focus(screen.getByRole('button', { name: 'Help' }));

    expect((await screen.findByRole('tooltip')).textContent).toBe(
      helpTexts['manuscript.type'].description
    );
  });

  it('in a column header, is a smaller icon that adds nothing to the header name', async () => {
    render(
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span className="inline-flex items-center gap-1">
                Type
                <HelpTooltip field="manuscript.type" variant="header" />
              </span>
            </th>
          </tr>
        </thead>
      </table>
    );

    const header = screen.getByRole('columnheader', { name: 'Type' });
    const trigger = header.querySelector('button')!;
    expect(header.textContent).toBe('Type');
    expect(trigger.getAttribute('aria-hidden')).toBe('true');
    expect(trigger.textContent).toBe('');
    expect(trigger.querySelector('svg')?.getAttribute('class')).toMatch(/\bh-3 w-3\b/);

    fireEvent.focus(trigger);

    expect((await screen.findByRole('tooltip')).textContent).toBe(
      helpTexts['manuscript.type'].description
    );
  });
});
