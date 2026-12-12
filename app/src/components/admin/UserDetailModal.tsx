'use client';

import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogHeader } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useMemberChange, useTransactions } from '@/hooks/useAdmin';
import type { AdminUser, ListUsersResponse } from '@/types';

export function PageControls({ page, move }: { page: ListUsersResponse['pagination']; move: (next: number) => void }) {
  const t = useTranslations('operations');
  const { total, limit, offset, hasMore } = page;
  if (!total) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm text-muted-foreground">
      <span>{offset + 1}–{Math.min(total, offset + limit)} / {total}</span>
      {(offset > 0 || hasMore) && (
        <div className="flex gap-2">
          <Button variant="outline" disabled={!offset} onClick={() => move(Math.max(0, offset - limit))}>{t('previous')}</Button>
          <Button variant="outline" disabled={!hasMore || offset + limit > 1000} onClick={() => move(offset + limit)}>{t('next')}</Button>
        </div>
      )}
      {hasMore && offset + limit > 1000 && <p>{t('limit')}</p>}
    </div>
  );
}

function Transactions({ uid }: { uid: string }) {
  const [offset, setOffset] = useState(0);
  const t = useTranslations('operations');
  const locale = useLocale();
  const result = useTransactions(uid, offset);
  if (result.isPending) return <Skeleton className="mt-3 h-24" />;
  if (result.isError) return (
    <div role="alert" className="flex items-center justify-between gap-2">
      {t('txError')}<Button variant="outline" onClick={() => void result.refetch()}>{t('retry')}</Button>
    </div>
  );
  const { transactions, pagination } = result.data;
  return transactions.length ? (
    <div className="divide-y">
      {transactions.map(item => (
        <div key={item.id} className="flex items-start justify-between gap-3 py-3 text-sm">
          <div className="min-w-0">
            <p className="break-words">{item.reason || (t.has(item.type) ? t(item.type) : item.type)}</p>
            <p className="text-muted-foreground">{item.createdAt && new Date(item.createdAt).toLocaleString(locale)}</p>
          </div>
          <span className="shrink-0 font-semibold tabular-nums">{item.amount > 0 && '+'}{item.amount}</span>
        </div>
      ))}
      <PageControls page={pagination} move={setOffset} />
    </div>
  ) : <p className="py-4 text-sm text-muted-foreground">{t('noTx')}</p>;
}

interface Props {
  user: AdminUser;
  offset: number;
  onClose: () => void;
}

export function UserDetailModal({ user, offset, onClose }: Props) {
  const t = useTranslations('operations');
  const locale = useLocale();
  const [mode, setMode] = useState<'add' | 'deduct' | 'plan'>('add');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [review, setReview] = useState(false);
  const saving = useRef(false);
  const mutation = useMemberChange(user.uid, offset);
  const nextTier = user.tier === 'free' ? 'premium' : 'free';
  const delta = Number(amount) * (mode === 'deduct' ? -1 : 1);
  const projected = user.credits + delta;
  const valid = mode === 'plan' || (/^[1-9]\d*$/.test(amount) && Number.isSafeInteger(projected)
    && projected >= 0 && (mode === 'add' || !!reason.trim()));

  function save() {
    if (!valid || saving.current || mutation.isPending) return;
    saving.current = true;
    mutation.mutate(mode === 'plan' ? { tier: nextTier } : { amount: delta, reason: reason.trim() }, {
      onSettled: () => { saving.current = false; },
      onSuccess: () => {
        setReview(false);
        setAmount('');
        setReason('');
      },
    });
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving.current && !mutation.isPending) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto p-5 sm:p-7" showCloseButton={!mutation.isPending}>
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle className="break-all">{user.displayName || user.email}</DialogTitle>
          <DialogDescription className="break-all">{user.email}<br />{user.uid}</DialogDescription>
        </DialogHeader>
        <div className="rounded-2xl bg-muted p-4">
          <p className="text-2xl font-semibold tabular-nums">{t('credits', { amount: user.credits })}</p>
          <p className="mt-1 text-sm">{user.role === 'admin' && t('manager') + ' · '}{t(user.tier)} · {t('generations', { count: user.totalGenerated ?? 0 })}</p>
          {user.createdAt && <p className="mt-1 text-xs text-muted-foreground">{t('joined', { date: new Date(user.createdAt).toLocaleDateString(locale) })}</p>}
        </div>
        {mutation.isError ? (
          <div role="alert" className="space-y-4">
            <p className="text-destructive">{t('changeError')}</p>
            <Button onClick={onClose}>{t('close')}</Button>
          </div>
        ) : review ? (
          <section className="space-y-4">
            <h3 className="font-semibold">{t('verify', { action: t(mode) })}</h3>
            <p className="break-all">{user.email || user.uid}</p>
            <p className="text-lg font-medium">{mode === 'plan' ? t(user.tier) + ' → ' + t(nextTier)
              : t('credits', { amount: user.credits }) + ' → ' + t('credits', { amount: projected })}</p>
            {mode !== 'plan' && <p className="break-words text-sm">{reason}</p>}
            {mode === 'plan' && nextTier === 'free' && <p className="text-sm text-destructive">{t('downgrade')}</p>}
            <div className="flex justify-end gap-3">
              <Button variant="outline" disabled={mutation.isPending} onClick={() => setReview(false)}>{t('cancel')}</Button>
              <Button variant={mode === 'deduct' ? 'destructive' : 'default'} disabled={mutation.isPending} onClick={save}>
                {t(mutation.isPending ? 'saving' : 'confirm')}
              </Button>
            </div>
          </section>
        ) : (
          <>
            {mutation.isSuccess && <p role="status" className="text-sm font-medium">{t('changed')}</p>}
            <div role="group" aria-label={t('action')} className="flex rounded-full bg-muted p-1">
              {(['add', 'deduct', 'plan'] as const).map(item => (
                <Button key={item} variant="ghost" aria-pressed={item === mode}
                  className="flex-1 px-2 aria-pressed:bg-card aria-pressed:shadow-sm" onClick={() => {
                    setMode(item); setAmount(''); setReason(''); mutation.reset();
                  }}>{t(item)}</Button>
              ))}
            </div>
            {mode === 'plan' ? <p>{t('switch', { tier: t(nextTier) })}</p> : (
              <>
                <label className="space-y-2 text-sm">{t('amount')}
                  <Input inputMode="numeric" value={amount} onChange={e => { mutation.reset(); setAmount(e.target.value); }} />
                </label>
                {amount && (!/^([1-9]\d*)$/.test(amount) || !Number.isSafeInteger(projected) || projected < 0)
                  && <p role="alert" className="text-sm text-destructive">{t('badAmount')}</p>}
                <label className="space-y-2 text-sm">{t(mode === 'add' ? 'optional' : 'reason')}
                  <Input value={reason} onChange={e => setReason(e.target.value)} maxLength={200} />
                </label>
              </>
            )}
            <Button size="lg" disabled={!valid} onClick={() => setReview(true)}>{t('review')}</Button>
          </>
        )}
        {!review && (
          <details className="min-w-0 border-t pt-3">
            <summary className="cursor-pointer py-1 font-medium">{t('history')}</summary>
            <Transactions uid={user.uid} />
          </details>
        )}
      </DialogContent>
    </Dialog>
  );
}
