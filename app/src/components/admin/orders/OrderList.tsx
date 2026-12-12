'use client';

import { useLocale, useTranslations } from 'next-intl';
import { ChevronRight, Package } from 'lucide-react';
import { FillImage } from '@/components/ui/fill-image';
import { cn } from '@/lib/utils';
import type { AdminOrder } from '@/types/order';
import { formatOrderAmount } from '@/lib/order-amount';

export interface OrderListProps {
  orders: AdminOrder[];
  onSelectOrder: (order: AdminOrder) => void;
}

export function OrderList({ orders, onSelectOrder, compact }: OrderListProps & { compact?: boolean }) {
  const t = useTranslations('adminOrders');
  const locale = useLocale();

  return (
    <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
      {orders.map((order) => {
        const thumbnail = order.items[0]?.modelThumbnail;
        const count = order.items.reduce((total, item) => total + item.quantity, 0);
        return (
          <li key={order.id}>
            <button
              onClick={() => onSelectOrder(order)}
              aria-haspopup="dialog"
              className={cn(
                'flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted focus-visible:-outline-offset-2',
                !compact && 'md:gap-5 md:px-6'
              )}
            >
              <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted">
                {thumbnail
                  ? <FillImage src={thumbnail} alt="" sizes="44px" className="object-cover" />
                  : <Package className="size-5 text-muted-foreground" aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{order.userDisplayName || order.userEmail || order.userId}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  #{order.id.slice(-6).toUpperCase()} · {t('items', { count })}
                </span>
                <span className={cn('block text-xs text-muted-foreground', !compact && 'md:hidden')}>
                  {new Date(order.createdAt).toLocaleDateString(locale)}
                </span>
              </span>
              {!compact && (
                <span className="hidden text-sm text-muted-foreground md:block">
                  {new Date(order.createdAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
              )}
              <span className={cn('text-right tabular-nums', !compact && 'md:w-36')}>
                <span className="block text-sm font-medium">{formatOrderAmount(order.payment.totalAmount, order.payment.currency, locale)}</span>
                <span className={cn('text-xs', order.status === 'pending' ? 'text-primary' : 'text-muted-foreground')}>
                  {t(`status.${order.status}`)}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
