'use client';

import { useState, type ComponentProps, type FormEvent, type RefObject } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/auth-context';
import { BackofficeApiError } from '@/services/backoffice/api-client';
import type { UserProfile } from '@/types';
import { changeUserPassword } from '@/utils/api';

interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  uploadsInFlight?: boolean;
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
  hint,
  errors = [],
  ...inputProps
}: { id: string; label: string; hint?: string; errors?: string[] } & ComponentProps<typeof Input>) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = errors.length > 0 ? `${id}-error` : undefined;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={errors.length > 0 || undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
        {...inputProps}
      />
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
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

function PasswordForm({
  username,
  uploadsInFlight,
  onDone,
}: {
  username: string;
  uploadsInFlight: boolean;
  onDone: () => void;
}) {
  const t = useTranslations('account');
  const tCommon = useTranslations('common');
  const { logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const passwordType = showPasswords ? 'text' : 'password';
  const currentPasswordErrors =
    fieldMessages(error, 'current_password').length > 0 ? [t('currentPasswordIncorrect')] : [];
  const newPasswordErrors = fieldMessages(error, 'new_password');
  const throttled = error instanceof BackofficeApiError && error.status === 429;
  const otherError =
    error !== null && currentPasswordErrors.length + newPasswordErrors.length === 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || uploadsInFlight) return;
    if (newPassword !== confirmPassword) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    setPending(true);
    setError(null);
    try {
      await changeUserPassword({ current_password: currentPassword, new_password: newPassword });
      toast.success(t('passwordChanged'));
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
        {uploadsInFlight && (
          <Alert>
            <AlertDescription>{t('uploadsInFlight')}</AlertDescription>
          </Alert>
        )}
        {otherError && (
          <Alert variant="destructive">
            <AlertDescription>
              {throttled ? t('tooManyAttempts') : t('saveFailed')}
            </AlertDescription>
          </Alert>
        )}
        {/* Tells a password manager which saved login to update. */}
        <input type="text" autoComplete="username" value={username} readOnly hidden />
        <Field
          id="account-current-password"
          label={t('currentPassword')}
          type={passwordType}
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          errors={currentPasswordErrors}
        />
        <Field
          id="account-new-password"
          label={t('newPassword')}
          type={passwordType}
          autoComplete="new-password"
          required
          value={newPassword}
          onChange={(e) => {
            setNewPassword(e.target.value);
            if (mismatch) setMismatch(false);
          }}
          hint={t('passwordHint')}
          errors={newPasswordErrors}
        />
        <Field
          id="account-confirm-password"
          label={t('confirmPassword')}
          type={passwordType}
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (mismatch) setMismatch(false);
          }}
          errors={mismatch ? [t('passwordMismatch')] : []}
        />
        <div className="flex items-center gap-2">
          <Checkbox
            id="account-show-passwords"
            checked={showPasswords}
            onCheckedChange={(checked) => setShowPasswords(checked === true)}
          />
          <Label htmlFor="account-show-passwords" className="font-normal">
            {t('showPasswords')}
          </Label>
        </div>
      </DialogBody>
      <DialogFooter className="pt-4">
        <Button type="button" variant="outline" onClick={onDone}>
          {tCommon('cancel')}
        </Button>
        <SubmitButton
          pending={pending}
          label={t('updatePassword')}
          pendingLabel={t('updatingPassword')}
          disabled={uploadsInFlight}
        />
      </DialogFooter>
    </form>
  );
}

export function AccountDialog({
  open,
  onOpenChange,
  returnFocusRef,
  uploadsInFlight = false,
}: AccountDialogProps) {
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
        {user && (
          <Tabs defaultValue="profile">
            <DialogBody className="pt-4">
              <TabsList className="grid w-full grid-cols-2 bg-muted">
                <TabsTrigger value="profile">{t('profileTab')}</TabsTrigger>
                <TabsTrigger value="password">{t('passwordTab')}</TabsTrigger>
              </TabsList>
            </DialogBody>
            <TabsContent value="profile" className="mt-0">
              <ProfileForm user={user} onDone={close} />
            </TabsContent>
            <TabsContent value="password" className="mt-0">
              <PasswordForm
                username={user.username}
                uploadsInFlight={uploadsInFlight}
                onDone={close}
              />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
