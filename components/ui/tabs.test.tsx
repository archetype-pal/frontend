import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Tabs, TabsList, TabsTrigger } from './tabs';

function renderTabs(listClassName?: string) {
  render(
    <Tabs defaultValue="details">
      <TabsList className={listClassName}>
        <TabsTrigger value="details">Details</TabsTrigger>
        <TabsTrigger value="parts">Parts</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

describe('Tabs', () => {
  it('fills the tab bar', () => {
    renderTabs();

    expect(screen.getByRole('tablist').classList).toContain('bg-muted');
  });

  it('keeps a background the page sets on the tab bar', () => {
    renderTabs('bg-secondary');

    const tabList = screen.getByRole('tablist');
    expect(tabList.classList).toContain('bg-secondary');
    expect(tabList.classList).not.toContain('bg-muted');
  });

  it('fills the active tab with the card color, not the page color', () => {
    renderTabs();

    const active = screen.getByRole('tab', { name: 'Details' });
    expect(active.getAttribute('data-state')).toBe('active');
    expect(active.classList).toContain('data-[state=active]:bg-card');
    expect(active.classList).not.toContain('data-[state=active]:bg-background');
  });
});
