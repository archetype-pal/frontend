/** @vitest-environment jsdom */
import StarterKit from '@tiptap/starter-kit';
import { Editor } from '@tiptap/react';
import { expect, it } from 'vitest';

import { SmallCaps, Subscript, Superscript } from '@/lib/tiptap-inline-marks';

const IMPORTED =
  '<p>Hand<sup>1</sup> of <span style="font-variant: small-caps">dcccl</span>, H<sub>2</sub>O</p>';

it('keeps superscripts, subscripts and small caps, and types plain text after them', () => {
  const editor = new Editor({
    element: document.createElement('div'),
    extensions: [StarterKit, Superscript, Subscript, SmallCaps],
    content: IMPORTED,
  });
  expect(editor.getHTML().replace('small-caps;', 'small-caps')).toBe(IMPORTED);

  editor.view.dispatch(editor.state.tr.insertText('x', 'Hand1'.length + 1));
  expect(editor.getHTML()).toContain('<sup>1</sup>x of');
  editor.destroy();
});
