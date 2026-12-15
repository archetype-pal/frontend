'use client';

import { useState, type ComponentProps, type FormEvent, type RefObject } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { useAuth } from '@/contexts/auth-context';
import { BackofficeApiError } from '@/services/backoffice/api-client';
import type { UserProfile } from '@/types';

interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

function fieldMessages(error: unknown, field: string): string[] {
  if (!(error instanceof BackofficeApiError)) return [];
  const messages = error.body[field];
  return Array.isArray(messages) ? messages.filter((m): m is string => typeof m === 'string') : [];
}

function isSignedOut(error: unknown): boolean {
  return error instanceof BackofficeApiError && error.status === 401;
}

function Field({
  id,
  label,
  errors = [],
  ...inputProps
}: { id: string; label: string; errors?: string[] } & ComponentProps<typeof Input>) {
  const errorId = errors.length > 0 ? `${id}-error` : undefined;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={errors.length > 0 || undefined}
        aria-describedby={errorId}
        {...inputProps}
      />
      {errorId && (
        <div id={errorId} role="alert" className="space-y-0.5 text-xs text-destructive">
          {errors.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}
    </div>
  );
}

function SubmitButton({
  pending,
  label,
  pendingLabel,
  disabled,
}: {
  pending: boolean;
  label: string;
  pendingLabel: string;
  disabled?: boolean;
}) {
  return (
    <Button type="submit" disabled={disabled} aria-busy={pending || undefined}>
      {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
      {pending ? pendingLabel : label}
    </Button>
  );
}

function ProfileForm({ user, onDone }: { user: UserProfile; onDone: () => void }) {
  const t = useTranslations('account');
  const tCommon = useTranslations('common');
  const { updateProfile, logout } = useAuth();
  const [firstName, setFirstName] = useState(user.first_name);
  const [lastName, setLastName] = useState(user.last_name);
  const [email, setEmail] = useState(user.email);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const pristine =
    firstName === user.first_name && lastName === user.last_name && email === user.email;
  const firstNameErrors = fieldMessages(error, 'first_name');
  const lastNameErrors = fieldMessages(error, 'last_name');
  const emailErrors = fieldMessages(error, 'email');
  const otherError =
    error !== null && firstNameErrors.length + lastNameErrors.length + emailErrors.length === 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || pristine) return;
    setPending(true);
    setError(null);
    try {
      await updateProfile({ first_name: firstName, last_name: lastName, email });
      toast.success(t('profileSaved'));
      onDone();
    } catch (err) {
      if (isSignedOut(err)) {
        onDone();
        logout();
        return;
      }
      setError(err);
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <DialogBody className="space-y-4">
        {otherError && (
          <Alert variant="destructive">
            <AlertDescription>{t('saveFailed')}</AlertDescription>
          </Alert>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            id="account-first-name"
            label={t('firstName')}
            autoComplete="given-name"
            maxLength={150}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            errors={firstNameErrors}
          />
          <Field
            id="account-last-name"
            label={t('lastName')}
            autoComplete="family-name"
            maxLength={150}
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            errors={lastNameErrors}
          />
        </div>
        <Field
          id="account-email"
          label={t('email')}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          errors={emailErrors}
        />
      </DialogBody>
      <DialogFooter className="pt-4">
        <Button type="button" variant="outline" onClick={onDone}>
          {tCommon('cancel')}
        </Button>
        <SubmitButton
          pending={pending}
          label={tCommon('save')}
          pendingLabel={tCommon('saving')}
          disabled={pristine}
        />
      </DialogFooter>
    </form>
  );
}

export function AccountDialog({ open, onOpenChange, returnFocusRef }: AccountDialogProps) {
  const t = useTranslations('account');
  const { user } = useAuth();
  const close = () => onOpenChange(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-md"
        onCloseAutoFocus={(event) => {
          if (!returnFocusRef?.current) return;
          event.preventDefault();
          returnFocusRef.current.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('settings')}</DialogTitle>
          <DialogDescription>@{user?.username}</DialogDescription>
        </DialogHeader>
        {user && <ProfileForm user={user} onDone={close} />}
      </DialogContent>
    </Dialog>
  );
}
