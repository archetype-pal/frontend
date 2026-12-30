import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { FeatureKey } from '@/lib/site-features';
import { FeatureToggles } from './feature-toggles';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

describe('<FeatureToggles>', () => {
  it('shows a flag missing from the settings at its own default', () => {
    const features = { manuscriptDescriptions: true } as Record<FeatureKey, boolean>;

    render(<FeatureToggles features={features} onChange={vi.fn()} />);

    const descriptions = screen.getByRole('switch', {
      name: /siteFeatures\.features\.manuscriptDescriptions/,
    });
    const dating = screen.getByRole('switch', { name: /siteFeatures\.features\.handScribeDating/ });
    expect(descriptions.getAttribute('aria-checked')).toBe('true');
    expect(dating.getAttribute('aria-checked')).toBe('false');
  });
});
