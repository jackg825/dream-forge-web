'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { LayoutGrid, List, Loader2, PackageCheck, RefreshCw } from 'lucide-react';
import { useAdminOrders } from '@/hooks/useOrders';
import { OrderKanban, OrderList, OrderDetailPanel } from '@/components/admin/orders';
import { statuses } from '@/components/admin/orders/workflow';
import { Button } from '@/components/ui/button';
import type { AdminOrder, OrderStatus } from '@/types/order';

const pageSize = 50;
const lastOffset = 1000; // listAllOrders limit in functions/src/handlers/orders.ts

export default function AdminOrdersPage() {
  const t = useTranslations('adminOrders');
  const common = useTranslations('common');
  const {
    orders, loading, loadError, pagination, fetchOrders, fetchStats,
    stats, statsError, updateOrder, updating,
  } = useAdminOrders();
  const [status, setStatus] = useState<OrderStatus | ''>('pending');
  const [offset, setOffset] = useState(0);
  const [board, setBoard] = useState(false);
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [updatedId, setUpdatedId] = useState('');

  useEffect(() => {
    fetchStats();
    fetchOrders({ status: 'pending', offset: 0, limit: pageSize });
  }, [fetchOrders, fetchStats]);

  function loadPage(nextStatus: OrderStatus | '', nextOffset: number) {
    setStatus(nextStatus);
    setOffset(nextOffset);
    setUpdatedId('');
    fetchOrders({ status: nextStatus || undefined, offset: nextOffset, limit: pageSize });
  }

  async function save(request: Parameters<typeof updateOrder>[0]) {
    if (!await updateOrder(request)) return false;
    setSelected(null);
    const leavesPage = status && 'newStatus' in request && orders.length === 1;
    loadPage(status, leavesPage ? Math.max(0, offset - pageSize) : offset);
    fetchStats();
    setUpdatedId(request.orderId);
    return true;
  }

  const Results = board ? OrderKanban : OrderList;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={status}
          aria-label={t('list.status')}
          className="h-11 min-w-40 flex-1 rounded-xl border bg-card px-3 font-medium sm:flex-none"
          onChange={(event) => loadPage(event.target.value as OrderStatus | '', 0)}
        >
          <option value="">{t('all')}</option>
          {statuses.map((value) => (
            <option key={value} value={value}>
              {t(`status.${value}`)}{stats ? ` (${stats.statusCounts[value] ?? 0})` : ''}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          disabled={loading}
          onClick={() => { loadPage(status, offset); fetchStats(); }}
          className="h-11"
          aria-label={t('refresh')}
        >
          <RefreshCw className={loading ? 'animate-spin' : undefined} aria-hidden="true" />
          <span className="hidden sm:inline">{t('refresh')}</span>
        </Button>
        <div role="group" aria-label={t('view')} className="ml-auto flex rounded-full border bg-card p-1">
          {[{ mode: 'list', icon: List }, { mode: 'kanban', icon: LayoutGrid }].map(({ mode, icon: Icon }) => (
            <Button
              key={mode}
              size="sm"
              aria-pressed={(mode === 'kanban') === board}
              variant={(mode === 'kanban') === board ? 'secondary' : 'ghost'}
              onClick={() => {
                setBoard(mode === 'kanban');
                if (mode === 'kanban' && !board && status) loadPage('', 0);
              }}
            >
              <Icon aria-hidden="true" /> {t(`viewMode.${mode}`)}
            </Button>
          ))}
        </div>
      </div>
      {updatedId && (
        <p role="status" className="break-all rounded-xl bg-card p-4 text-sm">
          {t('updated', { id: updatedId })}
        </p>
      )}
      {loading ? (
        <div role="status" className="flex justify-center gap-3 py-16 text-muted-foreground">
          <Loader2 className="animate-spin" aria-hidden="true" /> {common('loading')}
        </div>
      ) : loadError ? (
        <p role="alert" className="rounded-xl bg-destructive/10 p-5 text-destructive">{t('loadError')}</p>
      ) : orders.length ? (
        <Results orders={orders} onSelectOrder={setSelected} />
      ) : (
        <div className="store-card space-y-4 px-6 py-14 text-center">
          <PackageCheck className="mx-auto size-9 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
          <p>{t(status === 'pending' && !offset ? 'noPending' : 'list.noOrders')}</p>
          {status && <Button variant="outline" onClick={() => loadPage('', 0)}>{t('all')}</Button>}
        </div>
      )}
      {pagination && (pagination.hasMore || offset > 0) && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {orders.length > 0 && (
            <p className="mr-auto text-sm text-muted-foreground">
              {t('range', { start: offset + 1, end: offset + orders.length, total: pagination.total })}
            </p>
          )}
          <Button variant="outline" disabled={!offset} onClick={() => loadPage(status, offset - pageSize)}>
            {common('previous')}
          </Button>
          <Button variant="outline" disabled={!pagination.hasMore || offset >= lastOffset} onClick={() => loadPage(status, offset + pageSize)}>
            {common('next')}
          </Button>
          {pagination.hasMore && offset >= lastOffset && <p className="w-full text-sm">{t('refine')}</p>}
        </div>
      )}
      {statsError && <p role="alert" className="text-sm text-destructive">{t('statsError')}</p>}
      {stats && (
        <details className="border-t">
          <summary className="cursor-pointer py-4 text-sm font-medium">{t('summary')}</summary>
          <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            {Object.entries({
              todayOrders: stats.daily.orders,
              'status.pending': stats.statusCounts.pending,
              weeklyOrders: stats.weekly.totalOrders,
              newCustomers: stats.daily.newCustomers,
            }).map(([key, value]) => (
              <div key={key}>
                <dt className="text-sm text-muted-foreground">{t(key === 'status.pending' ? key : `stats.${key}`)}</dt>
                <dd className="mt-1 break-all text-2xl font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {selected && (
        <OrderDetailPanel order={selected} onClose={() => setSelected(null)} onSave={save} updating={updating} />
      )}
    </div>
  );
}
