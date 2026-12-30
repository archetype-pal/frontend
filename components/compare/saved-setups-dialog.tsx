'use client';

import * as React from 'react';
import { Link2, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { SetupNameDialog } from '@/components/compare/setup-name-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { createCompareShareUrl } from '@/lib/compare-setup';
import { copyLink } from '@/lib/copy-link';
import { cn } from '@/lib/utils';
import { useCompareSetupsStore, type SavedCompareSetup } from '@/stores/compare-setups-store';

interface SavedSetupsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The setup the current selection belongs to, highlighted in the list. */
  activeSetupId: string | null;
  onOpenSetup: (setup: SavedCompareSetup) => void;
}

export function setupShareUrl(setup: SavedCompareSetup): string {
  return createCompareShareUrl(
    { itemPartIds: setup.items.map((item) => item.itemPartId), views: setup.views },
    window.location.origin
  );
}

/** The visitor's saved comparisons: open, rename, copy a link to, or delete each. */
export function SavedSetupsDialog({
  open,
  onOpenChange,
  activeSetupId,
  onOpenSetup,
}: SavedSetupsDialogProps) {
  const t = useTranslations('compare.setups');
  const tPage = useTranslations('compare.page');
  const locale = useLocale();
  const setups = useCompareSetupsStore((state) => state.setups);
  const rename = useCompareSetupsStore((state) => state.rename);
  const remove = useCompareSetupsStore((state) => state.remove);
  const restore = useCompareSetupsStore((state) => state.restore);
  const [renaming, setRenaming] = React.useState<SavedCompareSetup | null>(null);

  const sorted = React.useMemo(
    () => [...setups].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [setups]
  );
  const dateFormat = React.useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }),
    [locale]
  );

  const handleDelete = (setup: SavedCompareSetup) => {
    remove(setup.id);
    toast(t('deletedToast', { name: setup.name }), {
      action: { label: t('undo'), onClick: () => restore(setup) },
    });
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('listTitle')}</DialogTitle>
            <DialogDescription>{t('listDescription')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="pb-5">
            {sorted.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t('empty')}</p>
            ) : (
              <ul className="max-h-[60vh] divide-y overflow-y-auto rounded-md border">
                {sorted.map((setup) => (
                  <li
                    key={setup.id}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2.5',
                      setup.id === activeSetupId && 'bg-muted/60'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{setup.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {setup.items.map((item) => item.shelfmark || item.displayLabel).join(' · ')}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t('itemCount', { count: setup.items.length })}
                        {' · '}
                        {t('updatedAt', { date: dateFormat.format(new Date(setup.updatedAt)) })}
                      </p>
                    </div>
                    <Button size="sm" onClick={() => onOpenSetup(setup)}>
                      {t('open')}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t('actionsFor', { name: setup.name })}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setRenaming(setup)}>
                          <Pencil className="mr-2 h-4 w-4" />
                          {t('rename')}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() =>
                            void copyLink(setupShareUrl(setup), {
                              copied: tPage('linkCopied'),
                              failed: tPage('linkCopyFailed'),
                            })
                          }
                        >
                          <Link2 className="mr-2 h-4 w-4" />
                          {t('copyLink')}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => handleDelete(setup)}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          {t('delete')}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                ))}
              </ul>
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <SetupNameDialog
        open={renaming !== null}
        onOpenChange={(next) => {
          if (!next) setRenaming(null);
        }}
        title={t('renameDialogTitle')}
        initialName={renaming?.name ?? ''}
        onSubmit={(name) => {
          if (renaming) rename(renaming.id, name);
        }}
      />
    </>
  );
}
