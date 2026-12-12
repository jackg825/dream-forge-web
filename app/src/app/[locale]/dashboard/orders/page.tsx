'use client';

/**
 * My Orders Page
 *
 * Displays user's print orders with filtering and pagination
 */

import { useState, useEffect } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { UserHeader } from '@/components/layout/headers';
import { useUserOrders } from '@/hooks/useOrders';
import { Link } from '@/i18n/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatOrderAmount } from '@/lib/order-amount';
import { FillImage } from '@/components/ui/fill-image';
import {
  Package,
  Loader2,
  ArrowRight,
  Clock,
  Printer,
  Truck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import type { Order, OrderStatus } from '@/types/order';

type FilterStatus = 'all' | 'active' | 'completed' | 'cancelled';

const filters: FilterStatus[] = ['all', 'active', 'completed', 'cancelled'];

function orderCategory(status: OrderStatus) {
  if (status === 'delivered') return 'completed';
  if (status === 'cancelled' || status === 'refunded') return 'cancelled';
  return 'active';
}

function OrdersContent() {
  const t = useTranslations('orders');
  const common = useTranslations('common');
  const admin = useTranslations('admin');
  const { orders, loading, error, pagination, fetchOrders } = useUserOrders();
  const nextOffset = pagination ? pagination.offset + pagination.limit : 0;
  const hasMore = pagination?.hasMore && nextOffset <= 1000;
  const [filter, setFilter] = useState<FilterStatus>('all');

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const filteredOrders = orders.filter((order) => filter === 'all' || orderCategory(order.status) === filter);
  const counts = { all: orders.length, active: 0, completed: 0, cancelled: 0 };
  for (const order of orders) counts[orderCategory(order.status)]++;

  function loadMore() {
    if (pagination && hasMore) {
      fetchOrders(pagination.limit, nextOffset);
    } else {
      fetchOrders();
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <UserHeader />
      <main className="studio-shell">
        <h1 className="studio-page-title">{t('myOrders.title')}</h1>
        {orders.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label={t('myOrders.title')}>
            {filters.map((key) => (
              <Button
                key={key}
                variant="outline"
                className="h-11 px-3 aria-pressed:bg-foreground aria-pressed:text-background sm:px-5"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {t(`myOrders.filter.${key}`)}
                <span className="text-xs tabular-nums opacity-80">{counts[key]}</span>
              </Button>
            ))}
          </div>
        )}

        <div className="mt-6 space-y-4">
          {filteredOrders.map((order) => <OrderListItem key={order.id} order={order} />)}
          {error ? (
            <div className="store-card space-y-4 p-6 text-center" role="alert">
              <p>{t('myOrders.loadError')}</p>
              <Button variant="outline" onClick={loadMore}>{common('retry')}</Button>
            </div>
          ) : loading || !pagination ? (
            <div className="flex items-center justify-center gap-2 py-12" role="status">
              <Loader2 className="size-5 animate-spin" /> {common('loading')}
            </div>
          ) : (
            <>
              {!filteredOrders.length && (
                <Card>
                  <CardContent className="flex flex-col items-center gap-4 px-5 py-10 text-center">
                    <Package className="size-10 text-muted-foreground" strokeWidth={1.5} />
                    <h2 className="text-xl font-semibold tracking-tight">
                      {filter === 'all' ? t('myOrders.noOrders') : t('myOrders.noOrdersFiltered')}
                    </h2>
                    <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                      {filter === 'all' ? t('myOrders.startOrdering') : t('myOrders.tryAdjustingFilter')}
                    </p>
                  </CardContent>
                </Card>
              )}
              {hasMore && (
                <div className="flex justify-center">
                  <Button onClick={loadMore} variant="outline">{admin('loadMore')}</Button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

function OrderListItem({ order }: { order: Order }) {
  const t = useTranslations('orders');

  const locale = useLocale();

  // Status icon and color
  const getStatusConfig = (status: OrderStatus) => {
    switch (status) {
      case 'pending':
        return { icon: Clock, color: 'text-yellow-800 dark:text-yellow-300', bg: 'bg-yellow-500/10' };
      case 'confirmed':
        return { icon: CheckCircle2, color: 'text-blue-800 dark:text-blue-300', bg: 'bg-blue-500/10' };
      case 'printing':
        return { icon: Printer, color: 'text-primary', bg: 'bg-primary/10' };
      case 'quality_check':
        return { icon: AlertTriangle, color: 'text-orange-800 dark:text-orange-300', bg: 'bg-orange-500/10' };
      case 'shipping':
        return { icon: Truck, color: 'text-cyan-800 dark:text-cyan-300', bg: 'bg-cyan-500/10' };
      case 'delivered':
        return { icon: CheckCircle2, color: 'text-green-800 dark:text-green-300', bg: 'bg-green-500/10' };
      case 'cancelled':
      case 'refunded':
        return { icon: XCircle, color: 'text-gray-800 dark:text-gray-300', bg: 'bg-gray-500/10' };
      default:
        return { icon: Package, color: 'text-gray-800 dark:text-gray-300', bg: 'bg-gray-500/10' };
    }
  };

  const statusConfig = getStatusConfig(order.status);
  const StatusIcon = statusConfig.icon;

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  // Get first item thumbnail
  const thumbnail = order.items[0]?.modelThumbnail;

  return (
    <Link
      href={`/dashboard/orders/details?id=${encodeURIComponent(order.id)}`}
      className="store-card group flex flex-wrap items-center gap-4 p-4 transition-shadow hover:shadow-md sm:gap-6 sm:p-6"
    >
      {/* Thumbnail */}
      {thumbnail ? (
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-muted">
          <FillImage
            src={thumbnail}
            alt=""
            className="object-cover"
            sizes="80px"
          />
        </div>
      ) : (
        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-muted">
          <Package className="h-8 w-8 text-muted-foreground" />
        </div>
      )}

      {/* Order info */}
      <div className="min-w-36 flex-1 wrap-anywhere">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold tracking-tight">#{order.id.slice(-8).toUpperCase()}</span>
          <Badge variant="secondary" className={`${statusConfig.bg} ${statusConfig.color} border-0`}>
            <StatusIcon className="mr-1 h-3 w-3" />
            {t(`status.${order.status}`)}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {order.items.length} {order.items.length === 1 ? t('myOrders.item') : t('myOrders.items')}
          {' · '}
          {formatDate(order.createdAt)}
        </p>
        {order.tracking && (
          <p className="text-sm text-muted-foreground mt-1">
            {t('myOrders.tracking')}: {order.tracking.carrier} {order.tracking.trackingNumber}
          </p>
        )}
      </div>

      {/* Total */}
      <div className="ml-auto text-right">
        <p className="text-lg font-semibold tracking-tight">{formatOrderAmount(order.payment.totalAmount, order.payment.currency, locale)}</p>
        <p className="text-sm text-muted-foreground">{order.payment.currency}</p>
      </div>

      {/* Arrow */}
      <ArrowRight className="hidden h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1 sm:block" />
    </Link>
  );
}

export default function OrdersPage() {
  return (
    <AuthGuard>
      <OrdersContent />
    </AuthGuard>
  );
}
