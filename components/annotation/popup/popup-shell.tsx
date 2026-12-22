'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Save, Share2, Star, Trash2, X } from 'lucide-react';

import type { AnnotationPopupCapabilities } from '@/types/annotation-viewer';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface PopupShellProps {
  title: string;
  titleId: string;
  isDraftAnnotation: boolean;
  popupCapabilities: AnnotationPopupCapabilities;
  annotationKindLabel: string;
  collectionLabel: string;

  popupTransform: string;
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
  zIndex?: number;
  onPointerDownCapture?: React.PointerEventHandler<HTMLDivElement>;
  height: number;

  isShareUrlVisible: boolean;
  shareUrl: string;
  canSaveAnnotationShortcut?: boolean;
  isSaveAnnotationShortcutDisabled?: boolean;
  canDeleteAnnotationShortcut?: boolean;
  onSaveAnnotationShortcut?: () => void | Promise<void>;
  onDeleteAnnotationShortcut?: () => void | Promise<void>;
  onCopyShareUrl: () => void | Promise<void>;
  onHideShareUrl: () => void;
  onShareSelectedAnnotation: () => void;
  onCloseSelectedAnnotation: () => void;
  isAnnotationInCollection?: boolean;
  onToggleAnnotationCollection?: () => void;
  /** What Enter does; omitted when the popup has nothing to confirm. */
  onConfirm?: () => void;

  children: React.ReactNode;
}

export function PopupShell({
  title,
  titleId,
  isDraftAnnotation,
  popupCapabilities,
  annotationKindLabel,
  collectionLabel,
  popupTransform,
  dragHandleProps,
  zIndex,
  onPointerDownCapture,
  height,
  isShareUrlVisible,
  shareUrl,
  canSaveAnnotationShortcut = false,
  isSaveAnnotationShortcutDisabled = false,
  canDeleteAnnotationShortcut = false,
  onSaveAnnotationShortcut,
  onDeleteAnnotationShortcut,
  onCopyShareUrl,
  onHideShareUrl,
  onShareSelectedAnnotation,
  onCloseSelectedAnnotation,
  isAnnotationInCollection = false,
  onToggleAnnotationCollection,
  onConfirm,
  children,
}: PopupShellProps) {
  const t = useTranslations('annotation');
  const dialogRef = React.useRef<HTMLDivElement>(null);

  // Drawing leaves focus on whatever armed the tool. Take it, so Enter confirms
  // the new draft. The dialog rather than its OK button: Space is a viewer
  // shortcut and would press a focused button.
  React.useEffect(() => {
    if (isDraftAnnotation) dialogRef.current?.focus({ preventScroll: true });
  }, [isDraftAnnotation]);

  // Buttons, selects and text fields keep their own Enter. So do the allograph and
  // hand menus: they are portalled outside the popup, but React bubbles their keys here.
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || event.repeat || !onConfirm) return;
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target)) return;
    if (target.closest('button, a, select, textarea, input:not([type="checkbox"])')) return;
    event.preventDefault();
    onConfirm();
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      tabIndex={-1}
      aria-modal={false}
      aria-labelledby={titleId}
      data-popup-height={height}
      className="fixed right-4 top-4 flex flex-col overflow-hidden rounded-lg border bg-background shadow-lg outline-none"
      style={{
        transform: popupTransform,
        zIndex,
        width: 'min(420px, calc(100vw - 2rem))',
        height: `min(${height}px, calc(100vh - 2rem))`,
      }}
      onPointerDownCapture={onPointerDownCapture}
      onKeyDown={handleKeyDown}
    >
      <div
        className="flex cursor-move select-none items-center justify-between border-b px-4 py-3"
        {...dragHandleProps}
      >
        <div className="min-w-0">
          <h3 id={titleId} className="truncate text-base font-semibold">
            {title}
          </h3>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {isDraftAnnotation ? (
              <span>
                {popupCapabilities.canPersistDraft
                  ? t('popup.shell.unsavedDraft')
                  : t('popup.shell.temporaryAnnotation')}
              </span>
            ) : (
              <span>{t('popup.shell.savedAnnotation')}</span>
            )}

            <span className="rounded border px-1.5 py-0.5">{annotationKindLabel}</span>
          </div>
        </div>

        <div
          className="ml-4 flex items-center gap-1"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <TooltipProvider>
            {canSaveAnnotationShortcut && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => void onSaveAnnotationShortcut?.()}
                    disabled={isSaveAnnotationShortcutDisabled || !onSaveAnnotationShortcut}
                    aria-label={t('popup.shell.saveAnnotation')}
                    aria-keyshortcuts="S"
                    type="button"
                  >
                    <Save className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('popup.shell.saveAnnotationShortcut')}</TooltipContent>
              </Tooltip>
            )}

            {canDeleteAnnotationShortcut && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() => void onDeleteAnnotationShortcut?.()}
                    disabled={!onDeleteAnnotationShortcut}
                    aria-label={t('popup.shell.deleteAnnotation')}
                    type="button"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('popup.shell.deleteAnnotation')}</TooltipContent>
              </Tooltip>
            )}

            {isDraftAnnotation ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={onShareSelectedAnnotation}
                    aria-label={t('popup.shell.shareUrl')}
                    type="button"
                  >
                    <Share2 className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('popup.shell.shareUrl')}</TooltipContent>
              </Tooltip>
            ) : (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      onClick={onShareSelectedAnnotation}
                      aria-label={t('popup.shell.shareUrl')}
                      type="button"
                    >
                      <Share2 className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t('popup.shell.shareUrl')}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      onClick={onToggleAnnotationCollection}
                      disabled={
                        !popupCapabilities.canUseCollection || !onToggleAnnotationCollection
                      }
                      aria-label={collectionLabel}
                      aria-pressed={isAnnotationInCollection}
                      type="button"
                    >
                      <Star
                        className={cn(
                          'h-4 w-4',
                          isAnnotationInCollection && 'fill-amber-400 text-amber-400'
                        )}
                      />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{collectionLabel}</TooltipContent>
                </Tooltip>
              </>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={onCloseSelectedAnnotation}
                  aria-label={t('popup.shell.closePopupAriaLabel')}
                  type="button"
                >
                  <X className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t('popup.shell.close')}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>

      {isShareUrlVisible && (
        <div className="border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <Input readOnly value={shareUrl} className="flex-1 text-sm" />
            <Button variant="ghost" size="sm" onClick={onCopyShareUrl} type="button">
              {t('popup.shell.copy')}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onHideShareUrl}
              title={t('popup.shell.hideUrl')}
              type="button"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </div>
  );
}
