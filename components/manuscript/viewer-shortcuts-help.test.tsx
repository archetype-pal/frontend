import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, it } from 'vitest';

import { ViewerShortcutsHelp } from './viewer-shortcuts-help';
import en from '@/messages/en.json';

function Viewer() {
  const [open, setOpen] = React.useState(false);
  return (
    <NextIntlClientProvider locale="en" messages={en}>
      <div tabIndex={-1} data-testid="popup" onKeyDown={(e) => e.key === '?' && setOpen(true)} />
      <ViewerShortcutsHelp open={open} onOpenChange={setOpen} showEditingShortcuts />
    </NextIntlClientProvider>
  );
}

it('gives focus back to the popup it was opened over', async () => {
  render(<Viewer />);
  const popup = screen.getByTestId('popup');
  popup.focus();
  fireEvent.keyDown(popup, { key: '?' });
  const dialog = await screen.findByRole('dialog');
  await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

  fireEvent.keyDown(dialog, { key: 'Escape' });
  await waitFor(() => expect(document.activeElement).toBe(popup));
});
