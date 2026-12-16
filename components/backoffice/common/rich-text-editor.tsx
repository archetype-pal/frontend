'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Minus,
  Link as LinkIcon,
  Image as ImageIcon,
  Undo,
  Redo,
  CodeSquare,
  FileCode2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Toggle } from '@/components/ui/toggle';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { DeleteDropsMarks } from '@/lib/tiptap-delete-drops-marks';
import { SmallCaps, Subscript, Superscript } from '@/lib/tiptap-inline-marks';
import { cn } from '@/lib/utils';

interface RichTextEditorProps {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  defaultMode?: 'rich' | 'raw';
  /** Minimal mode: fewer toolbar options. */
  minimal?: boolean;
}

export function RichTextEditor({
  content,
  onChange,
  placeholder,
  className,
  defaultMode = 'rich',
  minimal = false,
}: RichTextEditorProps) {
  const t = useTranslations('backoffice');
  const tCommon = useTranslations('common');
  const resolvedPlaceholder = placeholder ?? t('richTextEditor.placeholder');
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: false,
      }),
      Link.configure({
        openOnClick: false,
      }),
      DeleteDropsMarks,
      Superscript,
      Subscript,
      SmallCaps,
      Image,
      Placeholder.configure({ placeholder: resolvedPlaceholder }),
    ],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
    editorProps: {
      attributes: {
        class: cn(
          'rich-text-editor-content max-w-none min-h-[200px] focus:outline-none px-4 py-3',
          minimal && 'min-h-[120px]'
        ),
      },
    },
  });

  // TipTap's `useEditor` reads `content` once on mount; later prop changes
  // are ignored. Every consumer here (image-texts, hands, publications,
  // descriptions) initialises the controlled value to `''` and hydrates it
  // from a useQuery `useEffect` after the editor has already mounted — so
  // without this sync the editor renders blank even when the row has
  // content. The `getHTML() === content` guard short-circuits the loop
  // that would otherwise fire on every keystroke (onUpdate → parent state
  // → this effect → setContent → onUpdate …).
  //
  // In raw mode the textarea is the source of truth, so we skip the sync
  // (TipTap would otherwise re-parse — and normalise — the source on every
  // keystroke). Switching back to rich re-runs the effect via the `mode`
  // dep and hydrates the editor once from the raw-edited HTML.
  const [mode, setMode] = useState<'rich' | 'raw'>(defaultMode);
  useEffect(() => {
    if (!editor) return;
    if (mode === 'raw') return;
    if (editor.getHTML() === content) return;
    editor.commands.setContent(content, { emitUpdate: false });
  }, [content, editor, mode]);

  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [imageOpen, setImageOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState('');

  if (!editor) return null;

  function insertLink() {
    if (linkUrl) {
      editor!.chain().focus().extendMarkRange('link').setLink({ href: linkUrl }).run();
    }
    setLinkUrl('');
    setLinkOpen(false);
  }

  function insertImage() {
    if (imageUrl) {
      editor!.chain().focus().setImage({ src: imageUrl }).run();
    }
    setImageUrl('');
    setImageOpen(false);
  }

  return (
    <div className={cn('rounded-md border', className)}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 border-b px-2 py-1.5">
        {mode === 'raw' && (
          <span className="px-1.5 text-xs text-muted-foreground">
            {t('richTextEditor.editingRawSource')}
          </span>
        )}
        {mode === 'rich' && (
          <>
            <Toggle
              size="sm"
              pressed={editor.isActive('bold')}
              onPressedChange={() => editor.chain().focus().toggleBold().run()}
              aria-label={t('richTextEditor.bold')}
            >
              <Bold className="h-4 w-4" />
            </Toggle>
            <Toggle
              size="sm"
              pressed={editor.isActive('italic')}
              onPressedChange={() => editor.chain().focus().toggleItalic().run()}
              aria-label={t('richTextEditor.italic')}
            >
              <Italic className="h-4 w-4" />
            </Toggle>
            <Toggle
              size="sm"
              pressed={editor.isActive('strike')}
              onPressedChange={() => editor.chain().focus().toggleStrike().run()}
              aria-label={t('richTextEditor.strikethrough')}
            >
              <Strikethrough className="h-4 w-4" />
            </Toggle>
            <Toggle
              size="sm"
              pressed={editor.isActive('code')}
              onPressedChange={() => editor.chain().focus().toggleCode().run()}
              aria-label={t('richTextEditor.inlineCode')}
            >
              <Code className="h-4 w-4" />
            </Toggle>

            <Separator orientation="vertical" className="mx-1 h-6" />

            {!minimal && (
              <>
                <Toggle
                  size="sm"
                  pressed={editor.isActive('heading', { level: 1 })}
                  onPressedChange={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                  aria-label={t('richTextEditor.heading1')}
                >
                  <Heading1 className="h-4 w-4" />
                </Toggle>
                <Toggle
                  size="sm"
                  pressed={editor.isActive('heading', { level: 2 })}
                  onPressedChange={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                  aria-label={t('richTextEditor.heading2')}
                >
                  <Heading2 className="h-4 w-4" />
                </Toggle>
                <Toggle
                  size="sm"
                  pressed={editor.isActive('heading', { level: 3 })}
                  onPressedChange={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                  aria-label={t('richTextEditor.heading3')}
                >
                  <Heading3 className="h-4 w-4" />
                </Toggle>

                <Separator orientation="vertical" className="mx-1 h-6" />
              </>
            )}

            <Toggle
              size="sm"
              pressed={editor.isActive('bulletList')}
              onPressedChange={() => editor.chain().focus().toggleBulletList().run()}
              aria-label={t('richTextEditor.bulletList')}
            >
              <List className="h-4 w-4" />
            </Toggle>
            <Toggle
              size="sm"
              pressed={editor.isActive('orderedList')}
              onPressedChange={() => editor.chain().focus().toggleOrderedList().run()}
              aria-label={t('richTextEditor.orderedList')}
            >
              <ListOrdered className="h-4 w-4" />
            </Toggle>

            {!minimal && (
              <>
                <Toggle
                  size="sm"
                  pressed={editor.isActive('blockquote')}
                  onPressedChange={() => editor.chain().focus().toggleBlockquote().run()}
                  aria-label={t('richTextEditor.blockquote')}
                >
                  <Quote className="h-4 w-4" />
                </Toggle>
                <Toggle
                  size="sm"
                  pressed={editor.isActive('codeBlock')}
                  onPressedChange={() => editor.chain().focus().toggleCodeBlock().run()}
                  aria-label={t('richTextEditor.codeBlock')}
                >
                  <CodeSquare className="h-4 w-4" />
                </Toggle>

                <Separator orientation="vertical" className="mx-1 h-6" />

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={() => editor.chain().focus().setHorizontalRule().run()}
                  title={t('richTextEditor.horizontalRule')}
                >
                  <Minus className="h-4 w-4" />
                </Button>
              </>
            )}

            <Separator orientation="vertical" className="mx-1 h-6" />

            <Popover open={linkOpen} onOpenChange={setLinkOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  title={t('richTextEditor.addLink')}
                >
                  <LinkIcon className="h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-3" align="start">
                <div className="space-y-2">
                  <Input
                    placeholder={t('richTextEditor.linkUrlPlaceholder')}
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && insertLink()}
                    autoFocus
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setLinkUrl('');
                        setLinkOpen(false);
                      }}
                    >
                      {tCommon('cancel')}
                    </Button>
                    <Button size="sm" onClick={insertLink}>
                      {t('richTextEditor.insert')}
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {!minimal && (
              <Popover open={imageOpen} onOpenChange={setImageOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    title={t('richTextEditor.addImage')}
                  >
                    <ImageIcon className="h-4 w-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-80 p-3" align="start">
                  <div className="space-y-2">
                    <Input
                      placeholder={t('richTextEditor.imageUrlPlaceholder')}
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && insertImage()}
                      autoFocus
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setImageUrl('');
                          setImageOpen(false);
                        }}
                      >
                        {tCommon('cancel')}
                      </Button>
                      <Button size="sm" onClick={insertImage}>
                        {t('richTextEditor.insert')}
                      </Button>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </>
        )}

        <div className="ml-auto flex items-center gap-0.5">
          {mode === 'rich' && (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => editor.chain().focus().undo().run()}
                disabled={!editor.can().undo()}
                title={t('richTextEditor.undo')}
              >
                <Undo className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => editor.chain().focus().redo().run()}
                disabled={!editor.can().redo()}
                title={t('richTextEditor.redo')}
              >
                <Redo className="h-4 w-4" />
              </Button>
              <Separator orientation="vertical" className="mx-1 h-6" />
            </>
          )}
          <Toggle
            size="sm"
            pressed={mode === 'raw'}
            onPressedChange={(pressed) => setMode(pressed ? 'raw' : 'rich')}
            aria-label={t('richTextEditor.editRawSource')}
            title={t('richTextEditor.toggleRawSource')}
          >
            <FileCode2 className="h-4 w-4" />
          </Toggle>
        </div>
      </div>

      {/* Editor content */}
      {mode === 'rich' ? (
        <EditorContent editor={editor} />
      ) : (
        <textarea
          value={content}
          onChange={(e) => onChange(e.target.value)}
          placeholder={resolvedPlaceholder}
          spellCheck={false}
          className={cn(
            'block w-full resize-y bg-transparent px-4 py-3 font-mono text-xs leading-relaxed focus:outline-none',
            minimal ? 'min-h-[120px]' : 'min-h-[200px]'
          )}
        />
      )}
    </div>
  );
}
