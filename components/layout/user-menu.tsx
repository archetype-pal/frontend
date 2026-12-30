'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { LogOut, Shield, User, UserCog } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AccountDialog } from '@/components/auth/account-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/auth-context';
import { mayLeavePage } from '@/hooks/backoffice/use-unsaved-guard';
import { cn } from '@/lib/utils';

const NAV_BUTTON_CLASS =
  'text-nav-bar-foreground/80 hover:text-nav-bar-foreground hover:bg-nav-bar-foreground/10';

export function UserMenu() {
  const t = useTranslations('account');
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');
  const { user, logout } = useAuth();
  const [accountOpen, setAccountOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  if (!user) return null;
  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ');

  return (
    <>
      {user.capabilities?.manage && (
        <Button asChild variant="ghost" size="sm" className={NAV_BUTTON_CLASS}>
          <Link href="/backoffice">
            <Shield className="h-4 w-4 mr-1" />
            {tNav('backoffice')}
          </Link>
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={triggerRef}
            variant="ghost"
            size="icon"
            className={cn('h-8 w-8', NAV_BUTTON_CLASS)}
            aria-label={t('menuLabel', { name: fullName || user.username })}
            title={fullName || user.username}
          >
            <User className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="font-normal">
            <p className="truncate text-sm font-semibold">{fullName || `@${user.username}`}</p>
            {fullName && <p className="truncate text-xs text-muted-foreground">@{user.username}</p>}
            {user.email && <p className="truncate text-xs text-muted-foreground">{user.email}</p>}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setAccountOpen(true)}>
            <UserCog className="mr-2 h-4 w-4" />
            {t('settings')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              if (mayLeavePage()) logout();
            }}
            className="text-destructive"
          >
            <LogOut className="mr-2 h-4 w-4" />
            {tCommon('signOut')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AccountDialog open={accountOpen} onOpenChange={setAccountOpen} returnFocusRef={triggerRef} />
    </>
  );
}
