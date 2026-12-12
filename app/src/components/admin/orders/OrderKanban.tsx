'use client';

import { useTranslations } from 'next-intl';
import { OrderList, type OrderListProps } from './OrderList';
import { statuses } from './workflow';

export function OrderKanban({ orders, onSelectOrder }: OrderListProps) {
  const t = useTranslations('adminOrders');

  return (
    <div className="grid items-start gap-6 md:grid-cols-2 lg:grid-cols-3">
      {statuses.map((status) => {
        const group = orders.filter((order) => order.status === status);
        if (!group.length) return null;
        return (
          <section key={status}>
            <h2 className="mb-3 flex items-center justify-between px-1 font-semibold">
              {t(`status.${status}`)}
              <span className="text-sm text-muted-foreground">{group.length}</span>
            </h2>
            <OrderList orders={group} onSelectOrder={onSelectOrder} compact />
          </section>
        );
      })}
    </div>
  );
}
