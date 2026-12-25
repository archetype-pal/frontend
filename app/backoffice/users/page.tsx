'use client';

import { useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import {
  UserCog,
  Users,
  ShieldCheck,
  ShieldAlert,
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle,
  XCircle,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { RelativeTime } from '@/components/backoffice/relative-time';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/backoffice/common/confirm-dialog';
import {
  BackofficeErrorState,
  BackofficeLoadingState,
} from '@/components/backoffice/common/query-state';
import { createUser, updateUser, deleteUser } from '@/services/backoffice/users';
import {
  getUserCommentEmailSetting,
  setUserCommentEmailSetting,
} from '@/services/backoffice/comment-email-setting';
import { walkPaginated } from '@/lib/backoffice/walk-paginated';
import { usePageSize } from '@/hooks/backoffice/use-page-size';
import { backofficeKeys } from '@/lib/backoffice/query-keys';
import { formatApiError, toastApiError } from '@/lib/backoffice/format-api-error';
import { runBulkAction } from '@/lib/backoffice/bulk-action';
import { cn } from '@/lib/utils';
import { useSelectionSet } from '@/hooks/use-selection-set';
import { toast } from 'sonner';
import type { UserListItem, UserCreatePayload, UserUpdatePayload } from '@/types/backoffice';

// ── Helpers ──────────────────────────────────────────────────────────────

function getInitials(user: UserListItem): string {
  if (user.first_name && user.last_name)
    return (user.first_name[0] + user.last_name[0]).toUpperCase();
  return user.username.slice(0, 2).toUpperCase();
}

function fullName(user: UserListItem): string {
  return [user.first_name, user.last_name].filter(Boolean).join(' ');
}

function roleRank(user: UserListItem): number {
  return user.is_superuser ? 0 : user.is_staff ? 1 : 2;
}

const AVATAR_COLORS = [
  'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  'bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300',
  'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300',
  'bg-lime-100 text-lime-700 dark:bg-lime-950 dark:text-lime-300',
];

function avatarColor(username: string): string {
  let hash = 0;
  for (let i = 0; i < username.length; i++) hash = username.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

const emptyCreate: UserCreatePayload = {
  username: '',
  email: '',
  first_name: '',
  last_name: '',
  password: '',
  is_staff: false,
  is_superuser: false,
  is_active: true,
};

type PresetKey = 'all' | 'superuser' | 'staff' | 'inactive';
type SortKey = 'username' | 'name' | 'role' | 'status' | 'last_login' | 'date_joined';
type SortDir = 'asc' | 'desc';

// ── Password Input ───────────────────────────────────────────────────────

function PasswordInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pr-9"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

// ── Section Label ────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] font-medium text-foreground">{children}</p>;
}

// ── Sortable header ──────────────────────────────────────────────────────

function SortHeader({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
}) {
  return (
    <Button variant="ghost" size="sm" className="-ml-3 h-8" onClick={onClick}>
      {label}
      {active && (dir === 'asc' ? ' ↑' : ' ↓')}
    </Button>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────

export default function UsersPage() {
  const t = useTranslations('backoffice');
  const { isAuthenticated, user: currentUser, logout } = useAuth();
  const queryClient = useQueryClient();

  // Dialog / mutation targets
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserListItem | null>(null);
  const [bulkDeleteIds, setBulkDeleteIds] = useState<string[]>([]);

  const [createForm, setCreateForm] = useState<UserCreatePayload>({ ...emptyCreate });
  const [editForm, setEditForm] = useState<UserUpdatePayload>({});
  const [commentEmails, setCommentEmails] = useState<boolean | null>(null);

  // Table view state
  const [search, setSearch] = useState('');
  const [preset, setPreset] = useState<PresetKey>('all');
  const [sortKey, setSortKey] = useState<SortKey>('username');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const selection = useSelectionSet<string>();
  const selected = selection.selected;
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = usePageSize('users', 20);
  const tableRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: backofficeKeys.users.all(),
    queryFn: () => walkPaginated<UserListItem>('/api/v1/auth/management/users/?limit=100'),
    enabled: isAuthenticated,
  });

  const commentEmailSetting = useQuery({
    queryKey: backofficeKeys.userCommentEmailSetting(editTarget?.id ?? 0),
    queryFn: () => getUserCommentEmailSetting(editTarget!.id),
    enabled: !!editTarget,
    staleTime: 0,
  });
  const savedCommentEmails = commentEmailSetting.data?.email_enabled;

  const users = useMemo(() => data ?? [], [data]);

  const totalCount = users.length;
  const superuserCount = useMemo(() => users.filter((u) => u.is_superuser).length, [users]);
  const staffCount = useMemo(() => users.filter((u) => u.is_staff).length, [users]);
  const activeCount = useMemo(() => users.filter((u) => u.is_active).length, [users]);
  const inactiveCount = totalCount - activeCount;

  // ── Derived rows: preset → search → sort → paginate ───────────────────

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (preset === 'superuser' && !u.is_superuser) return false;
      if (preset === 'staff' && !u.is_staff) return false;
      if (preset === 'inactive' && u.is_active) return false;
      if (q) {
        const haystack = `${u.username} ${fullName(u)}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [users, preset, search]);

  const sorted = useMemo(() => {
    const rows = [...filtered];
    const factor = sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      let av: string | number;
      let bv: string | number;
      switch (sortKey) {
        case 'name':
          av = fullName(a).toLowerCase();
          bv = fullName(b).toLowerCase();
          break;
        case 'role':
          av = roleRank(a);
          bv = roleRank(b);
          break;
        case 'status':
          av = a.is_active ? 0 : 1;
          bv = b.is_active ? 0 : 1;
          break;
        case 'last_login':
          av = a.last_login ? new Date(a.last_login).getTime() : 0;
          bv = b.last_login ? new Date(b.last_login).getTime() : 0;
          break;
        case 'date_joined':
          av = new Date(a.date_joined).getTime();
          bv = new Date(b.date_joined).getTime();
          break;
        default:
          av = a.username.toLowerCase();
          bv = b.username.toLowerCase();
      }
      if (av < bv) return -1 * factor;
      if (av > bv) return 1 * factor;
      return 0;
    });
    return rows;
  }, [filtered, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = useMemo(
    () => sorted.slice(currentPage * pageSize, currentPage * pageSize + pageSize),
    [sorted, currentPage, pageSize]
  );

  // ── Selection (over the full filtered set) ────────────────────────────

  const allSelected = filtered.length > 0 && filtered.every((u) => selected.has(String(u.id)));
  const someSelected = !allSelected && filtered.some((u) => selected.has(String(u.id)));
  const selectedIds = [...selected];

  function toggleAll() {
    const ids = filtered.map((u) => String(u.id));
    if (allSelected) selection.removeMany(ids);
    else selection.addMany(ids);
  }

  const clearSelection = selection.clear;

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  function changePreset(next: PresetKey) {
    setPreset(next);
    setPage(0);
  }

  function changeSearch(next: string) {
    setSearch(next);
    setPage(0);
  }

  const invalidate = () => queryClient.invalidateQueries({ queryKey: backofficeKeys.users.all() });

  // ── Mutations ──────────────────────────────────────────────────────────

  const createMut = useMutation({
    mutationFn: () => createUser(createForm),
    onSuccess: () => {
      toast.success(t('users.toastUserCreated'));
      invalidate();
      setCreateOpen(false);
      setCreateForm({ ...emptyCreate });
    },
    onError: (err) => {
      toastApiError(t('users.toastFailedCreate'), err);
    },
  });

  const updateMut = useMutation({
    mutationFn: async () => {
      const payload: UserUpdatePayload = { ...editForm };
      if (!payload.password) delete payload.password;
      const endsOwnSession =
        editTarget!.id === currentUser?.id &&
        (Boolean(payload.password?.trim()) || payload.is_active === false);
      let commentEmailError: unknown = null;
      const saveCommentEmails = async () => {
        if (
          editForm.is_superuser &&
          commentEmails !== null &&
          commentEmails !== savedCommentEmails
        ) {
          await setUserCommentEmailSetting(editTarget!.id, commentEmails).then(
            (saved) => {
              queryClient.setQueryData(
                backofficeKeys.userCommentEmailSetting(editTarget!.id),
                saved
              );
            },
            (err) => {
              commentEmailError = err;
            }
          );
        }
      };
      if (endsOwnSession) await saveCommentEmails();
      await updateUser(editTarget!.id, payload);
      if (!endsOwnSession) await saveCommentEmails();
      if (commentEmailError) {
        toastApiError(t('users.toastFailedCommentEmails'), commentEmailError);
      }
      return endsOwnSession;
    },
    onSuccess: (endedOwnSession) => {
      toast.success(t('users.toastUserUpdated'));
      if (endedOwnSession) {
        logout();
      } else {
        invalidate();
        queryClient.invalidateQueries({ queryKey: backofficeKeys.commentEmailSetting() });
      }
      setEditTarget(null);
    },
    onError: (err) => {
      toastApiError(t('users.toastFailedUpdate'), err);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteUser(id),
    onSuccess: (_, id) => {
      toast.success(t('users.toastUserDeleted'));
      if (id === currentUser?.id) logout();
      else invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => {
      toastApiError(t('users.toastFailedDelete'), err);
    },
  });

  async function runOwnRowLast(
    ids: string[],
    actOnUser: (id: number) => Promise<unknown>,
    pastTense: string
  ) {
    const ownId = String(currentUser?.id);
    const otherRows = new Map(
      ids.filter((id) => id !== ownId).map((id) => [id, actOnUser(Number(id))] as const)
    );
    const otherRowsSettled = Promise.allSettled(otherRows.values());
    let ownRowDone = false;
    await runBulkAction({
      ids,
      action: (id) =>
        otherRows.get(id) ??
        otherRowsSettled
          .then(() => actOnUser(Number(id)))
          .then(() => {
            ownRowDone = true;
          }),
      invalidate: () => {
        if (!ownRowDone) invalidate();
      },
      pastTense,
      noun: 'user',
    });
    if (ownRowDone) logout();
  }

  // Use `runBulkAction` so a single failed delete doesn't black-hole the
  // cache invalidation — successful deletes still need to be reflected in
  // the table even when one row 4xx/5xxs.
  const bulkDeleteMut = useMutation({
    mutationFn: (ids: string[]) => runOwnRowLast(ids, (id) => deleteUser(id), 'deleted'),
    onSuccess: () => {
      setBulkDeleteIds([]);
      clearSelection();
    },
  });

  function openEdit(user: UserListItem) {
    setEditTarget(user);
    setCommentEmails(null);
    setEditForm({
      username: user.username,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      password: '',
      is_staff: user.is_staff,
      is_superuser: user.is_superuser,
      is_active: user.is_active,
    });
  }

  async function handleBulkActivate() {
    await runBulkAction({
      ids: selectedIds,
      action: (id) => updateUser(Number(id), { is_active: true }),
      invalidate,
      pastTense: 'activated',
      noun: 'user',
    });
    clearSelection();
  }

  async function handleBulkDeactivate() {
    await runOwnRowLast(selectedIds, (id) => updateUser(id, { is_active: false }), 'deactivated');
    clearSelection();
  }

  // ── Loading / error states ─────────────────────────────────────────────

  if (isLoading) return <BackofficeLoadingState />;
  if (isError)
    return <BackofficeErrorState message={t('users.failedLoad')} onRetry={() => refetch()} />;

  const canCreate = createForm.username.trim() && createForm.password.trim();
  const presets: { key: PresetKey; label: string; count: number }[] = [
    { key: 'all', label: t('users.filterAll'), count: totalCount },
    { key: 'superuser', label: t('users.filterSuperuser'), count: superuserCount },
    { key: 'staff', label: t('users.filterStaff'), count: staffCount },
    { key: 'inactive', label: t('users.filterInactive'), count: inactiveCount },
  ];
  const colSpan = 7;

  return (
    <div className="space-y-6">
      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <UserCog className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t('users.title')}</h1>
            <p className="text-sm text-muted-foreground">{t('users.subtitle')}</p>
          </div>
        </div>
      </div>

      {/* ── Stat cards ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
              <Users className="h-4 w-4 text-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums">{totalCount}</p>
              <p className="text-xs text-muted-foreground">{t('users.statTotalUsers')}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-100 dark:bg-violet-950">
              <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums">{staffCount}</p>
              <p className="text-xs text-muted-foreground">{t('users.statStaffMembers')}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-950">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums">{activeCount}</p>
              <p className="text-xs text-muted-foreground">{t('users.statActive')}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-100 dark:bg-red-950">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums">{inactiveCount}</p>
              <p className="text-xs text-muted-foreground">{t('users.statInactive')}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Table ───────────────────────────────────────────────────── */}
      <div className="space-y-3">
        {/* Preset filter tabs */}
        <div className="flex items-center gap-1 border-b">
          {presets.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => changePreset(p.key)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium transition-colors border-b-2 -mb-px',
                p.key === preset
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {p.label}
              <span className="ml-1.5 text-[10px] tabular-nums text-muted-foreground">
                {p.count}
              </span>
            </button>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-2">
          <div className="relative max-w-sm flex-1">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t('users.searchPlaceholder')}
              value={search}
              onChange={(e) => changeSearch(e.target.value)}
              className="pl-8 pr-8 h-9"
            />
          </div>
          <div className="ml-auto">
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4 mr-1" />
              {t('users.newUserButton')}
            </Button>
          </div>
        </div>

        {/* Bulk actions bar */}
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-4 py-2">
            <span className="text-sm font-medium">{selectedIds.length} selected</span>
            <div className="ml-auto flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={handleBulkActivate}
              >
                <CheckCircle className="h-3.5 w-3.5" />
                {t('users.bulkActivate')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={handleBulkDeactivate}
              >
                <XCircle className="h-3.5 w-3.5" />
                {t('users.bulkDeactivate')}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={() => setBulkDeleteIds(selectedIds)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t('users.bulkDelete')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={clearSelection}
              >
                <X className="h-3 w-3" />
                {t('users.bulkClear')}
              </Button>
            </div>
          </div>
        )}

        {/* Table */}
        <div ref={tableRef} className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <Checkbox
                    checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                    onCheckedChange={toggleAll}
                    aria-label={t('users.selectAll')}
                    className="translate-y-[2px]"
                  />
                </TableHead>
                <TableHead>
                  <SortHeader
                    label={t('users.colUser')}
                    active={sortKey === 'username'}
                    dir={sortDir}
                    onClick={() => toggleSort('username')}
                  />
                </TableHead>
                <TableHead>
                  <SortHeader
                    label={t('users.colName')}
                    active={sortKey === 'name'}
                    dir={sortDir}
                    onClick={() => toggleSort('name')}
                  />
                </TableHead>
                <TableHead>
                  <SortHeader
                    label={t('users.colRole')}
                    active={sortKey === 'role'}
                    dir={sortDir}
                    onClick={() => toggleSort('role')}
                  />
                </TableHead>
                <TableHead>
                  <SortHeader
                    label={t('users.colStatus')}
                    active={sortKey === 'status'}
                    dir={sortDir}
                    onClick={() => toggleSort('status')}
                  />
                </TableHead>
                <TableHead>
                  <SortHeader
                    label={t('users.colLastActive')}
                    active={sortKey === 'last_login'}
                    dir={sortDir}
                    onClick={() => toggleSort('last_login')}
                  />
                </TableHead>
                <TableHead>
                  <SortHeader
                    label={t('users.colJoined')}
                    active={sortKey === 'date_joined'}
                    dir={sortDir}
                    onClick={() => toggleSort('date_joined')}
                  />
                </TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.length ? (
                pageRows.map((u) => {
                  const isSelected = selected.has(String(u.id));
                  const name = fullName(u) || '—';
                  return (
                    <TableRow key={u.id} data-state={isSelected ? 'selected' : undefined}>
                      <TableCell>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => selection.toggle(String(u.id))}
                          aria-label={t('users.selectRow')}
                          className="translate-y-[2px]"
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${avatarColor(u.username)}`}
                          >
                            {getInitials(u)}
                          </div>
                          <p className="min-w-0 truncate font-medium text-sm">{u.username}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className={name === '—' ? 'text-muted-foreground' : ''}>{name}</span>
                      </TableCell>
                      <TableCell>
                        {u.is_superuser ? (
                          <Badge variant="destructive" className="gap-1">
                            <ShieldAlert className="h-3 w-3" />
                            {t('users.roleSuperuser')}
                          </Badge>
                        ) : u.is_staff ? (
                          <Badge variant="default" className="gap-1">
                            <ShieldCheck className="h-3 w-3" />
                            {t('users.roleStaff')}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground">
                            {t('users.roleRegular')}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full ${u.is_active ? 'bg-emerald-500' : 'bg-red-500'}`}
                          />
                          <span
                            className={`text-sm ${u.is_active ? 'text-foreground' : 'text-muted-foreground'}`}
                          >
                            {u.is_active ? t('users.statusActive') : t('users.statusInactive')}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {u.last_login ? (
                          <RelativeTime iso={u.last_login} className="text-sm cursor-default" />
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            {t('users.relativeNever')}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="text-sm tabular-nums cursor-default">
                              {new Date(u.date_joined).toLocaleDateString()}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            {new Date(u.date_joined).toLocaleString()}
                          </TooltipContent>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                onClick={() => openEdit(u)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>{t('users.tooltipEditUser')}</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                onClick={() => setDeleteTarget(u)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>{t('users.tooltipDeleteUser')}</TooltipContent>
                          </Tooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={colSpan + 1}
                    className="h-24 text-center text-muted-foreground"
                  >
                    {t('users.noResults')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        <DataPagination
          scrollTargetRef={tableRef}
          totalItems={sorted.length}
          page={currentPage + 1}
          pageSize={pageSize}
          onPageChange={(p) => setPage(p - 1)}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(0);
          }}
          summary={
            selectedIds.length > 0
              ? t('users.selectedCount', { selected: selectedIds.length, total: sorted.length })
              : undefined
          }
        />
      </div>

      {/* ── Create dialog ───────────────────────────────────────────── */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('users.createDialogTitle')}</DialogTitle>
            <DialogDescription>{t('users.createDialogDesc')}</DialogDescription>
          </DialogHeader>

          <div
            className="overflow-y-auto px-5 py-4 space-y-5"
            style={{ maxHeight: 'calc(100vh - 12rem)' }}
          >
            <div className="space-y-3">
              <SectionLabel>{t('users.sectionAccount')}</SectionLabel>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t('users.fieldUsername')}</Label>
                  <Input
                    value={createForm.username}
                    onChange={(e) => setCreateForm((f) => ({ ...f, username: e.target.value }))}
                    placeholder={t('users.usernamePlaceholder')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t('users.fieldEmail')}</Label>
                  <Input
                    type="email"
                    value={createForm.email}
                    onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder={t('users.emailPlaceholder')}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>{t('users.fieldPassword')}</Label>
                <PasswordInput
                  value={createForm.password}
                  onChange={(v) => setCreateForm((f) => ({ ...f, password: v }))}
                />
                <p className="text-[11px] text-muted-foreground">{t('users.passwordHint')}</p>
              </div>
            </div>

            <div className="space-y-3">
              <SectionLabel>{t('users.sectionPersonal')}</SectionLabel>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t('users.fieldFirstName')}</Label>
                  <Input
                    value={createForm.first_name}
                    onChange={(e) => setCreateForm((f) => ({ ...f, first_name: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t('users.fieldLastName')}</Label>
                  <Input
                    value={createForm.last_name}
                    onChange={(e) => setCreateForm((f) => ({ ...f, last_name: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <SectionLabel>{t('users.sectionPermissions')}</SectionLabel>
              <div className="rounded-lg border divide-y">
                <div className="flex items-center justify-between px-4 py-3">
                  <div>
                    <Label htmlFor="create-is-staff" className="cursor-pointer text-sm">
                      {t('users.permStaffLabel')}
                    </Label>
                    <p className="text-[11px] text-muted-foreground">{t('users.permStaffDesc')}</p>
                  </div>
                  <Switch
                    id="create-is-staff"
                    checked={createForm.is_staff}
                    onCheckedChange={(v) => setCreateForm((f) => ({ ...f, is_staff: v }))}
                  />
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <div>
                    <Label htmlFor="create-is-superuser" className="cursor-pointer text-sm">
                      {t('users.permSuperuserLabel')}
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      {t('users.permSuperuserDesc')}
                    </p>
                  </div>
                  <Switch
                    id="create-is-superuser"
                    checked={createForm.is_superuser}
                    onCheckedChange={(v) => setCreateForm((f) => ({ ...f, is_superuser: v }))}
                  />
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <div>
                    <Label htmlFor="create-is-active" className="cursor-pointer text-sm">
                      {t('users.permActiveLabel')}
                    </Label>
                    <p className="text-[11px] text-muted-foreground">{t('users.permActiveDesc')}</p>
                  </div>
                  <Switch
                    id="create-is-active"
                    checked={createForm.is_active}
                    onCheckedChange={(v) => setCreateForm((f) => ({ ...f, is_active: v }))}
                  />
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={createMut.isPending}
            >
              {t('users.cancelButton')}
            </Button>
            <Button onClick={() => createMut.mutate()} disabled={!canCreate || createMut.isPending}>
              {createMut.isPending ? t('users.creatingButton') : t('users.createUserButton')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit dialog ─────────────────────────────────────────────── */}
      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-3">
              {editTarget && (
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${avatarColor(editTarget.username)}`}
                >
                  {getInitials(editTarget)}
                </div>
              )}
              <div>
                <DialogTitle>@{editTarget?.username}</DialogTitle>
                <DialogDescription>
                  {editTarget &&
                    t('users.editDialogMemberSince', {
                      date: new Date(editTarget.date_joined).toLocaleDateString(),
                    })}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div
            className="overflow-y-auto px-5 py-4 space-y-5"
            style={{ maxHeight: 'calc(100vh - 12rem)' }}
          >
            <div className="space-y-3">
              <SectionLabel>{t('users.sectionAccount')}</SectionLabel>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t('users.fieldUsername')}</Label>
                  <Input
                    value={editForm.username ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, username: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t('users.fieldEmail')}</Label>
                  <Input
                    type="email"
                    value={editForm.email ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <SectionLabel>{t('users.changePasswordSection')}</SectionLabel>
              <div className="space-y-1.5">
                <PasswordInput
                  value={editForm.password ?? ''}
                  onChange={(v) => setEditForm((f) => ({ ...f, password: v }))}
                  placeholder={t('users.changePasswordPlaceholder')}
                />
                <p className="text-[11px] text-muted-foreground">{t('users.changePasswordHint')}</p>
              </div>
            </div>

            <div className="space-y-3">
              <SectionLabel>{t('users.sectionPersonal')}</SectionLabel>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t('users.fieldFirstName')}</Label>
                  <Input
                    value={editForm.first_name ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, first_name: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t('users.fieldLastName')}</Label>
                  <Input
                    value={editForm.last_name ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, last_name: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <SectionLabel>{t('users.sectionPermissions')}</SectionLabel>
              <div className="rounded-lg border divide-y">
                <div className="flex items-center justify-between px-4 py-3">
                  <div>
                    <Label htmlFor="edit-is-staff" className="cursor-pointer text-sm">
                      {t('users.permStaffLabel')}
                    </Label>
                    <p className="text-[11px] text-muted-foreground">{t('users.permStaffDesc')}</p>
                  </div>
                  <Switch
                    id="edit-is-staff"
                    checked={editForm.is_staff ?? false}
                    onCheckedChange={(v) => setEditForm((f) => ({ ...f, is_staff: v }))}
                  />
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <div>
                    <Label htmlFor="edit-is-superuser" className="cursor-pointer text-sm">
                      {t('users.permSuperuserLabel')}
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      {t('users.permSuperuserDesc')}
                    </p>
                  </div>
                  <Switch
                    id="edit-is-superuser"
                    checked={editForm.is_superuser ?? false}
                    onCheckedChange={(v) => setEditForm((f) => ({ ...f, is_superuser: v }))}
                  />
                </div>
                {editForm.is_superuser && (
                  <div className="flex items-center justify-between py-3 pl-8 pr-4">
                    <div>
                      <Label htmlFor="edit-comment-emails" className="cursor-pointer text-sm">
                        {t('users.permCommentEmailsLabel')}
                      </Label>
                      <p
                        id="edit-comment-emails-hint"
                        className="text-[11px] text-muted-foreground"
                      >
                        {commentEmailSetting.error
                          ? t('users.permCommentEmailsUnavailable', {
                              reason: formatApiError(commentEmailSetting.error),
                            })
                          : editForm.email?.trim()
                            ? t('users.permCommentEmailsTo', { email: editForm.email.trim() })
                            : t('users.permCommentEmailsNoAddress')}
                      </p>
                    </div>
                    <Switch
                      id="edit-comment-emails"
                      checked={commentEmails ?? savedCommentEmails ?? false}
                      onCheckedChange={setCommentEmails}
                      disabled={savedCommentEmails === undefined || !editForm.email?.trim()}
                      aria-describedby="edit-comment-emails-hint"
                    />
                  </div>
                )}
                <div className="flex items-center justify-between px-4 py-3">
                  <div>
                    <Label htmlFor="edit-is-active" className="cursor-pointer text-sm">
                      {t('users.permActiveLabel')}
                    </Label>
                    <p className="text-[11px] text-muted-foreground">{t('users.permActiveDesc')}</p>
                  </div>
                  <Switch
                    id="edit-is-active"
                    checked={editForm.is_active ?? false}
                    onCheckedChange={(v) => setEditForm((f) => ({ ...f, is_active: v }))}
                  />
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              size="sm"
              className="mr-auto text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={() => {
                if (editTarget) {
                  setDeleteTarget(editTarget);
                  setEditTarget(null);
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" />
              {t('users.deleteUserButton')}
            </Button>
            <Button
              variant="outline"
              onClick={() => setEditTarget(null)}
              disabled={updateMut.isPending}
            >
              {t('users.cancelButton')}
            </Button>
            <Button
              onClick={() => updateMut.mutate(undefined)}
              disabled={!editForm.username?.trim() || updateMut.isPending}
            >
              {updateMut.isPending ? t('users.savingButton') : t('users.saveChangesButton')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Single delete confirmation ──────────────────────────────── */}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('users.singleDeleteTitle', { username: deleteTarget?.username ?? '' })}
        description={t('users.singleDeleteDesc')}
        confirmLabel={t('users.singleDeleteConfirm')}
        loading={deleteMut.isPending}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
      />

      {/* ── Bulk delete confirmation ────────────────────────────────── */}
      <ConfirmDialog
        open={bulkDeleteIds.length > 0}
        onOpenChange={(open) => !open && setBulkDeleteIds([])}
        title={t('users.bulkDeleteTitle', { count: bulkDeleteIds.length })}
        description={t('users.bulkDeleteDesc')}
        confirmLabel={t('users.bulkDeleteConfirm')}
        loading={bulkDeleteMut.isPending}
        onConfirm={() => bulkDeleteMut.mutate(bulkDeleteIds)}
      />
    </div>
  );
}
