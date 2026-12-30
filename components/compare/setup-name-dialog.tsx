'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MAX_SETUP_NAME_LENGTH } from '@/stores/compare-setups-store';

interface SetupNameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Pre-filled (and selected) when the dialog opens. */
  initialName: string;
  onSubmit: (name: string) => void;
}

/** Asks for a saved comparison's name: used to save a new one and to rename one. */
export function SetupNameDialog({
  open,
  onOpenChange,
  title,
  description,
  initialName,
  onSubmit,
}: SetupNameDialogProps) {
  const t = useTranslations('compare.setups');
  const tCommon = useTranslations('common');
  const inputId = React.useId();
  const [name, setName] = React.useState(initialName);

  // Re-seed each time the dialog opens, not on every parent render.
  const [seededFor, setSeededFor] = React.useState<string | null>(null);
  if (open && seededFor !== initialName) {
    setSeededFor(initialName);
    setName(initialName.slice(0, MAX_SETUP_NAME_LENGTH));
  } else if (!open && seededFor !== null) {
    setSeededFor(null);
  }

  const trimmed = name.trim();

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!trimmed) return;
    onSubmit(trimmed);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <DialogBody className="space-y-2 py-4">
            <Label htmlFor={inputId}>{t('nameLabel')}</Label>
            <Input
              id={inputId}
              value={name}
              maxLength={MAX_SETUP_NAME_LENGTH}
              onChange={(event) => setName(event.target.value)}
              onFocus={(event) => event.currentTarget.select()}
              autoFocus
            />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tCommon('cancel')}
            </Button>
            <Button type="submit" disabled={!trimmed}>
              {tCommon('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
