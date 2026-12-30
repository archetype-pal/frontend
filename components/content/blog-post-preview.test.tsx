import * as React from 'react';
import { fireEvent, render, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { PublicationTag } from '@/utils/api';
import BlogPostPreview from './blog-post-preview';

const renderPreview = (
  tags?: PublicationTag[],
  slug = '/publications/blogs/medieval-manuscripts'
) =>
  render(
    <BlogPostPreview
      title="Medieval Manuscripts"
      author="Alice Smith"
      date="2020-01-01T00:00:00Z"
      excerpt="<p>An overview.</p>"
      slug={slug}
      tags={tags}
      showShareBtns={false}
      showReadMoreBtn={false}
    />
  );

const tag = (name: string, slug = name): PublicationTag => ({ name, slug });

/** The tag links as [name, href], in order, or null when the group is not rendered at all. */
const tagLinks = (tags?: PublicationTag[]) => {
  const { queryByTestId, unmount } = renderPreview(tags);
  const group = queryByTestId('publication-keywords');
  const links = group
    ? within(group)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')])
    : null;
  unmount();
  return links;
};

describe('BlogPostPreview', () => {
  it('renders publication HTML through the scoped legacy renderer', () => {
    const html = renderToStaticMarkup(
      <BlogPostPreview
        title="Scribal Choice"
        author="Dauvit Broun"
        date="2015-08-18T16:41:47Z"
        excerpt='<p>Body [1] and <a href="/manuscripts/259">a manuscript</a>.</p><h2>Notes</h2><p>[1] First note.</p>'
        slug="/publications/blogs/scribal-choice"
        showShareBtns={false}
        showReadMoreBtn={false}
      />
    );

    expect(html).toContain('publication-body');
    expect(html).toContain('href="#footnote1"');
    expect(html).toContain('href="#refnote1"');
    expect(html).toContain('href="/manuscripts/259"');
  });

  it('links each tag to the page listing the posts that share it', () => {
    expect(
      tagLinks([tag('describing handwriting', 'describing-handwriting'), tag('latin')])
    ).toEqual([
      ['describing handwriting', '/publications/tags/describing-handwriting'],
      ['latin', '/publications/tags/latin'],
    ]);
  });

  it('drops the category keyword already shown as the publication type', () => {
    expect(tagLinks([tag('Blog', 'blog'), tag('palaeography')])).toEqual([
      ['palaeography', '/publications/tags/palaeography'],
    ]);
    expect(tagLinks([tag('News', 'news')])).toBeNull();
  });

  it('renders no keyword group when there is nothing to show', () => {
    expect(tagLinks([])).toBeNull();
    expect(tagLinks(undefined)).toBeNull();
  });

  it('shows the author as plain text, neither a link nor styled as one', () => {
    const { getByText, unmount } = renderPreview();
    const author = getByText('Alice Smith');
    expect(author.closest('a')).toBeNull();
    // jsdom loads no Tailwind, so check classes: like the date, the author sets no
    // text colour of its own and inherits the row's muted colour, unlike its links.
    expect(author.className).not.toMatch(/(^|\s)text-/);
    unmount();
  });

  it('links the publication type to the listing of that kind', () => {
    const cases = [
      ['/publications/news/a-post', 'News', '/publications/news'],
      ['/publications/blogs/a-post', 'Blog', '/publications/blogs'],
      ['/publications/feature/a-post', 'Feature', '/publications/feature'],
    ];
    for (const [slug, label, listing] of cases) {
      const { getByRole, unmount } = renderPreview([], slug);
      expect(getByRole('link', { name: label }).getAttribute('href')).toBe(listing);
      unmount();
    }
  });

  it('shows the comment count without linking to comments the post page cannot show', () => {
    const { getByText, unmount } = renderPreview();
    expect(getByText('0 Comments').closest('a')).toBeNull();
    unmount();
  });

  it('links the comment count to the comments below and scrolls there smoothly', () => {
    const { container, getByRole, unmount } = render(
      <>
        <BlogPostPreview
          title="Medieval Manuscripts"
          author="Alice Smith"
          date="2020-01-01T00:00:00Z"
          excerpt="<p>An overview.</p>"
          slug="/publications/blogs/medieval-manuscripts"
          commentsCount={3}
          showShareBtns={false}
          showReadMoreBtn={false}
          linkComments
        />
        <section id="comments" />
      </>
    );
    const comments = container.querySelector<HTMLElement>('#comments');
    const scrollIntoView = vi.fn();
    if (comments) comments.scrollIntoView = scrollIntoView;

    const link = getByRole('link', { name: '3 Comments' });
    expect(link.getAttribute('href')).toBe('#comments');
    fireEvent.click(link);

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
    unmount();
  });

  it('names the keyword group for assistive tech', () => {
    const { container, unmount } = renderPreview([tag('palaeography')]);
    const group = container.querySelector('[data-testid="publication-keywords"]');
    expect(group?.getAttribute('aria-label')).toBe('Keywords');
    unmount();
  });
});
