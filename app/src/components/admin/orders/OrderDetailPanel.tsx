'use client';

import { useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FillImage } from '@/components/ui/fill-image';
import { formatOrderAmount } from '@/lib/order-amount';
import type { OrderChange } from '@/hooks/useOrders';
import type { AdminOrder, OrderStatus } from '@/types/order';
import { ConfirmChange } from './ConfirmChange';
import { isTrackingUrl, nextStatuses } from './workflow';

interface OrderDetailPanelProps {
  order: AdminOrder;
  onClose: () => void;
  onSave: (request: OrderChange) => Promise<boolean>;
  updating: boolean;
}

function OrderActions({ order, onSave, updating }: Omit<OrderDetailPanelProps, 'onClose'>) {
  const t = useTranslations('adminOrders');
  const options = nextStatuses[order.status];
  const [action, setAction] = useState<OrderStatus | 'tracking' | ''>(
    options[0] === 'refunded' ? '' : options[0] ?? ''
  );
  const [draft, setDraft] = useState<OrderChange | null>(null);
  const [error, setError] = useState('');
  const requiresTracking = action === 'shipping' || action === 'tracking';
  const destructive = action === 'cancelled' || action === 'refunded';

  if (!options.length) return null;

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || updating) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? '').trim();
    const carrier = value('carrier');
    const trackingNumber = value('trackingNumber');
    const trackingUrl = value('trackingUrl');

    if (requiresTracking && (!carrier || !trackingNumber)) {
      setError(t('detail.trackingRequired'));
      return;
    }
    if (trackingUrl && !isTrackingUrl(trackingUrl)) {
      setError(t('detail.invalidUrl'));
      return;
    }

    setError('');
    const tracking = { carrier, trackingNumber, trackingUrl: trackingUrl || undefined };
    setDraft(action === 'tracking'
      ? { orderId: order.id, ...tracking }
      : {
          orderId: order.id,
          newStatus: action,
          tracking: action === 'shipping' ? tracking : undefined,
          reason: value('reason') || undefined,
          adminNotes: value('notes') || undefined,
        }
    );
  }

  async function confirm() {
    if (!draft || updating) return;
    if (!await onSave(draft)) {
      setDraft(null);
      setError(t('detail.error'));
    }
  }

  const tracking = draft && ('newStatus' in draft ? draft.tracking : draft);

  return (
    <form onSubmit={review} className="space-y-3 rounded-2xl border bg-card p-4">
      <label className="block space-y-2">
        <span className="font-semibold">{t('detail.updateStatus')}</span>
        <select
          required
          value={action}
          onChange={(event) => { setAction(event.target.value as typeof action); setError(''); }}
          className="block h-12 w-full rounded-xl border border-input bg-card px-3 text-base"
        >
          <option value="" disabled>{t('detail.selectStatus')}</option>
          {options.map((next) => <option key={next} value={next}>{t(`status.${next}`)}</option>)}
          {order.status === 'shipping' && !order.tracking && <option value="tracking">{t('detail.addTracking')}</option>}
        </select>
      </label>
      <div key={action} className="space-y-3">
        {requiresTracking && (['carrier', 'trackingNumber', 'trackingUrl'] as const).map((name) => (
          <label key={name} className="block space-y-1">
            <span>{t(`detail.${name}`)}</span>
            <Input name={name} type={name === 'trackingUrl' ? 'url' : 'text'} required={name !== 'trackingUrl'} />
          </label>
        ))}
        {destructive && (
          <label className="block space-y-1">
            <span>{t('detail.reason')}</span>
            <Input name="reason" placeholder={t('detail.reasonPlaceholder')} />
          </label>
        )}
        {(destructive || action === 'confirmed' || action === 'quality_check') && (
          <label className="block space-y-1">
            <span>{t('detail.note')}</span>
            <Input name="notes" />
          </label>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button className="w-full" disabled={!action || updating}>{t('detail.review')}</Button>
      {draft && (
        <ConfirmChange
          title={t('detail.confirm', { id: order.id })}
          action={t('detail.confirmButton')}
          saving={updating}
          destructive={destructive}
          onConfirm={confirm}
          onDismiss={() => setDraft(null)}
        >
          <div className="space-y-2 break-words text-sm">
            <p className="text-base font-medium">
              {'newStatus' in draft
                ? <>{t(`status.${order.status}`)} → {t(`status.${draft.newStatus}`)}</>
                : t('detail.addTracking')}
            </p>
            {tracking && <p>{tracking.carrier} · {tracking.trackingNumber}<br />{tracking.trackingUrl}</p>}
            {'newStatus' in draft && (
              <>
                {draft.reason && <p>{draft.reason}</p>}
                {draft.adminNotes && <p>{draft.adminNotes}</p>}
                {(destructive || action === 'delivered') && (
                  <p className="text-muted-foreground">{t(`detail.${draft.newStatus}Note`)}</p>
                )}
              </>
            )}
          </div>
        </ConfirmChange>
      )}
    </form>
  );
}

export function OrderDetailPanel({ order, onClose, onSave, updating }: OrderDetailPanelProps) {
  const t = useTranslations('adminOrders');
  const locale = useLocale();
  const { shippingAddress: address, payment, tracking } = order;
  const price = (cents: number) => formatOrderAmount(cents, payment.currency, locale);

  return (
    <Sheet open onOpenChange={(open) => { if (!open && !updating) onClose(); }}>
      <SheetContent className="w-full gap-0 sm:max-w-lg">
        <SheetHeader className="border-b bg-card px-5 pr-12">
          <SheetTitle>{t('detail.title')} #{order.id.slice(-6).toUpperCase()} · {t(`status.${order.status}`)}</SheetTitle>
          <SheetDescription className="break-all">{order.id}</SheetDescription>
        </SheetHeader>
        <div className="safe-bottom min-h-0 space-y-5 overflow-y-auto p-5 text-sm [overflow-wrap:anywhere] sm:p-6">
          <div className="flex justify-between gap-4">
            <div>
              <p className="font-medium">{order.userDisplayName || order.userId}</p>
              <p className="text-muted-foreground">{order.userEmail}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-medium">{price(payment.totalAmount)}</p>
              <p className="text-muted-foreground">{t(`payment.${payment.status}`)}</p>
            </div>
          </div>
          <OrderActions order={order} onSave={onSave} updating={updating} />
          <section className="space-y-3">
            <h3 className="font-semibold">{t('detail.items')}</h3>
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center gap-3">
                {item.modelThumbnail && (
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-xl">
                    <FillImage src={item.modelThumbnail} alt="" sizes="56px" className="object-cover" />
                  </div>
                )}
                <div>
                  <p className="font-medium">{item.modelName || t('model')}</p>
                  <p className="text-muted-foreground">{[item.material, item.size, ...item.colors].join(' · ')}</p>
                  <p>{price(item.unitPrice)} × {item.quantity} = {price(item.subtotal)}</p>
                </div>
              </div>
            ))}
            <dl className="space-y-2 border-t pt-3">
              {Object.entries({ subtotal: payment.subtotal, shipping: payment.shippingCost, total: payment.totalAmount }).map(([key, amount]) => (
                <div key={key} className="flex justify-between last:font-semibold">
                  <dt>{t(`detail.${key}`)}</dt><dd>{price(amount)}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="space-y-2 border-t pt-4">
            <h3 className="font-semibold">{t('detail.shippingAddress')}</h3>
            <address className="not-italic">
              <p>{address.recipientName} · {address.phone}</p>
              {address.email && <p>{address.email}</p>}
              <p>{[address.addressLine1, address.addressLine2, address.district, address.city, address.state, address.postalCode, address.country].filter(Boolean).join(', ')}</p>
            </address>
            {tracking && (
              <div>
                <p>{tracking.carrier} · {tracking.trackingNumber}</p>
                {tracking.trackingUrl && isTrackingUrl(tracking.trackingUrl) && (
                  <a href={tracking.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-primary hover:underline">
                    {t('detail.trackPackage')} <ExternalLink className="size-4" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
          </section>
          {order.statusHistory.length > 0 && (
            <details className="border-t pb-6">
              <summary className="cursor-pointer py-4 font-semibold">{t('detail.statusHistory')}</summary>
              {order.statusHistory.map((change, index) => (
                <div key={index} className="mb-3">
                  <p>{t(`status.${change.from}`)} → {t(`status.${change.to}`)}</p>
                  {Number.isFinite(Date.parse(change.changedAt)) && (
                    <time className="text-xs text-muted-foreground">{new Date(change.changedAt).toLocaleString(locale)}</time>
                  )}
                  {change.reason && <p>{change.reason}</p>}
                  {change.adminNotes && <p>{change.adminNotes}</p>}
                </div>
              ))}
              {order.qualityCheckNotes && <p>{order.qualityCheckNotes}</p>}
            </details>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
