import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { nav } = vi.hoisted(() => ({ nav: { pathname: '/manuscripts/5/images/2' } }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }));

import { ImagePager } from './image-pager';

const images = [
  { id: 1, locus: 'dorse', iiif_image: 'https://iiif.example/1/info.json' },
  { id: 2, locus: 'face', iiif_image: 'https://iiif.example/2/info.json' },
  { id: 3, locus: 'seal', iiif_image: 'https://iiif.example/3/info.json' },
];

describe('ImagePager', () => {
  afterEach(() => {
    nav.pathname = '/manuscripts/5/images/2';
  });

  it("shows the image's place in the manuscript and steps either way", () => {
    render(<ImagePager manuscriptId="5" imageId="2" images={images} />);

    expect(screen.getByText('2 / 3')).toBeTruthy();
    expect(screen.getByLabelText('Previous image').getAttribute('href')).toBe(
      '/manuscripts/5/images/1'
    );
    expect(screen.getByLabelText('Next image').getAttribute('href')).toBe(
      '/manuscripts/5/images/3'
    );
  });

  it('keeps the open tab when stepping', () => {
    nav.pathname = '/manuscripts/5/images/2/annotations';
    render(<ImagePager manuscriptId="5" imageId="2" images={images} />);

    expect(screen.getByLabelText('Next image').getAttribute('href')).toBe(
      '/manuscripts/5/images/3/annotations'
    );
  });

  it('disables the step past either end', () => {
    render(<ImagePager manuscriptId="5" imageId="3" images={images} />);

    expect(screen.getByLabelText('Next image').hasAttribute('disabled')).toBe(true);
    expect(screen.getByLabelText('Previous image').hasAttribute('disabled')).toBe(false);
  });

  it('opens a dialog of every image, the current one marked', () => {
    render(<ImagePager manuscriptId="5" imageId="2" images={images} />);

    fireEvent.click(screen.getByLabelText('2 / 3: show all images'));

    const dialog = screen.getByRole('dialog');
    const links = within(dialog).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/manuscripts/5/images/1',
      '/manuscripts/5/images/2',
      '/manuscripts/5/images/3',
    ]);
    expect(links[1].getAttribute('aria-current')).toBe('page');
  });
});
