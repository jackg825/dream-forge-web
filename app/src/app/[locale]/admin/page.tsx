'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ChevronRight, RefreshCw, Search } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useAdmin } from '@/hooks/useAdmin';
import { UserDetailModal, PageControls } from '@/components/admin/UserDetailModal';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';

export default function AdminMembers() {
  // Destroy cached account data when leaving this screen or switching admins.
  const [client] = useState(() => new QueryClient({ defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, gcTime: 0 },
    mutations: { retry: false },
  } }));
  return <QueryClientProvider client={client}><MemberList /></QueryClientProvider>;
}

function MemberList() {
  const t = useTranslations('operations');
  const a = useTranslations('admin');
  const locale = useLocale();
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const { stats, members, balances } = useAdmin(offset);
  const statsData = stats.data?.stats;
  const funds = balances.data?.balances;
  const users = members.data?.users || [];
  const current = users.find(person => person.uid === selected);
  const needle = query.trim().toLowerCase();
  const filtered = users.filter(person => [person.displayName, person.email, person.uid]
    .some(value => value?.toLowerCase().includes(needle)));

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-3 gap-2 sm:gap-4">
        {[
          [a('totalUsers'), statsData?.totalUsers],
          [a('totalGenerations'), statsData?.jobs.total],
          [a('creditsDistributed'), statsData?.totalCreditsDistributed],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-2xl border bg-card p-3 sm:p-5">
            <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
            <dd className="mt-2 text-xl font-semibold tabular-nums md:text-3xl">{value?.toLocaleString(locale) ?? '—'}</dd>
          </div>
        ))}
      </dl>
      {stats.isError && <p role="alert" className="text-destructive">{t('statsError')}</p>}
      {statsData && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>{a('jobs.done', { count: statsData.jobs.completed })}</span>
          <span>{t('activeJobs', { count: statsData.jobs.processing + statsData.jobs.pending })}</span>
          <span className={statsData.jobs.failed ? 'text-destructive' : ''}>{a('jobs.failed', { count: statsData.jobs.failed })}</span>
        </p>
      )}
      <section aria-label={a('users')}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
            <Input type="search" aria-label={t('search')} placeholder={t('search')} className="h-11 bg-card pl-9"
              value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <Button variant="outline" className="h-11" disabled={members.isFetching || stats.isFetching}
            onClick={() => { void members.refetch(); void stats.refetch(); }}><RefreshCw />{a('refresh')}</Button>
        </div>
        {members.isError && <p role="alert" className="mb-3 text-destructive">{t('membersError')}</p>}
        {members.isPending ? <Skeleton className="h-44" /> : members.data && (
          <div className="divide-y overflow-hidden rounded-3xl border bg-card">
            {filtered.map(member => (
              <button type="button" key={member.uid} onClick={() => setSelected(member.uid)}
                disabled={members.isFetching || members.isError}
                className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 p-4 text-left hover:bg-muted focus-visible:outline-offset-[-3px] sm:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] sm:p-5">
                <Avatar className="size-10">
                  <AvatarImage src={member.photoURL || undefined} alt="" />
                  <AvatarFallback>{(member.displayName || member.email || '?')[0]}</AvatarFallback>
                </Avatar>
                <span>
                  <span className="block truncate font-medium">{member.displayName || member.email || member.uid}</span>
                  <span className="block truncate text-sm text-muted-foreground">{member.email || member.uid}</span>
                </span>
                <span className="hidden text-sm text-muted-foreground sm:block">{member.role === 'admin' && t('manager') + ' · '}{t(member.tier)}</span>
                <span className="text-sm font-medium tabular-nums">{t('credits', { amount: member.credits })}</span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            ))}
            {!filtered.length && <p className="p-8 text-center text-muted-foreground">{needle ? t('none') : a('noUsers')}</p>}
            <PageControls page={members.data.pagination} move={next => { setOffset(next); setQuery(''); }} />
          </div>
        )}
      </section>
      <details className="rounded-2xl border bg-card p-5" onToggle={event => {
        if (event.currentTarget.open && !balances.isFetched) void balances.refetch();
      }}>
        <summary className="cursor-pointer font-medium">{a('providerBalances')}</summary>
        {balances.isError ? <p role="alert" className="mt-4 text-destructive">{t('balancesError')}</p> : funds && (
          <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(['rodin', 'meshy', 'tripo', 'hunyuan'] as const).map(provider => (
              <div key={provider}><dt className="text-sm capitalize text-muted-foreground">{provider}</dt>
                <dd className="mt-1 font-medium">{provider === 'hunyuan' ? a('freeTier') : funds[provider].balance ?? '—'}
                  {provider === 'tripo' && !!funds.tripo.frozen && <span className="block text-xs">{a('frozen')} {funds.tripo.frozen}</span>}
                </dd>
              </div>
            ))}
          </dl>
        )}
        <Button className="mt-4" variant="outline" disabled={balances.isFetching} onClick={() => void balances.refetch()}>
          <RefreshCw className={balances.isFetching ? 'animate-spin' : ''} />{a('refresh')}
        </Button>
      </details>
      {current && <UserDetailModal key={current.uid} user={current} offset={offset} onClose={() => setSelected('')} />}
    </div>
  );
}
