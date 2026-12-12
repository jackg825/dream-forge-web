'use client';

/**
 * Order Details Page
 *
 * Displays full order details with status timeline and actions
 * Uses query parameter: /dashboard/orders/details?id=xxx
 */

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { UserHeader } from '@/components/layout/headers';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { FillImage } from '@/components/ui/fill-image';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  ArrowLeft,
  Package,
  Loader2,
  Clock,
  Printer,
  Truck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ExternalLink,
  MapPin,
  CreditCard,
  Gift,
} from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import { useUserOrders } from '@/hooks/useOrders';
import type { Order, OrderStatus, OrderStatusChange } from '@/types/order';
import { formatOrderAmount } from '@/lib/order-amount';
import { CANCELLABLE_STATUSES } from '@/types/order';

function OrderDetailsContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('id');
  return <OrderDetail key={orderId} orderId={orderId} />;
}

function OrderDetail({ orderId }: { orderId: string | null }) {
  const t = useTranslations('orders');
  const locale = useLocale();

  const {
    cancelOrder,
    cancellingOrder,
    error: orderActionError,
  } = useUserOrders();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch order details
  useEffect(() => {
    let active = true;
    const fetchOrder = async () => {
      if (!functions || !orderId) return;

      try {
        const getOrderDetailsFn = httpsCallable<{ orderId: string }, { success: boolean; order: Order }>(
          functions,
          'getOrderDetails'
        );
        const result = await getOrderDetailsFn({ orderId });
        if (active) setOrder(result.data.order);
      } catch (err) {
        if (!active) return;
        const code = err instanceof Error && 'code' in err ? err.code : null;
        setError(code === 'functions/not-found' || code === 'functions/permission-denied' ? 'notFound' : 'loadError');
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchOrder();
    return () => { active = false; };
  }, [orderId]);

  // Handle cancel
  const handleCancel = async () => {
    if (!orderId) return;
    const success = await cancelOrder(orderId, 'User requested cancellation');
    if (success) {
      window.location.reload();
    }
  };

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

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading && orderId && functions) {
    return (
      <div className="min-h-screen bg-background">
        <UserHeader />
        <main className="studio-shell py-10 sm:py-14">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        </main>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-background">
        <UserHeader />
        <main className="studio-shell py-10 sm:py-14">
          <Card>
            <CardContent className="flex flex-col items-center justify-center px-5 py-20 text-center">
              <XCircle className="h-16 w-16 text-destructive/50 mb-4" />
              {error === 'loadError' ? (
                <h1 className="mb-6 text-xl font-semibold" role="alert">{t('myOrders.loadError')}</h1>
              ) : (
                <>
                  <h1 className="mb-3 text-2xl font-semibold tracking-tight">{t('orderDetails.notFound')}</h1>
                  <p className="mb-6 max-w-md text-sm leading-relaxed text-muted-foreground">{t('orderDetails.notFoundDescription')}</p>
                </>
              )}
              <Button asChild>
                <Link href="/dashboard/orders">{t('orderDetails.backToOrders')}</Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const formatPrice = (cents: number) => formatOrderAmount(cents, order.payment.currency, locale);
  const statusConfig = getStatusConfig(order.status);
  const StatusIcon = statusConfig.icon;
  const canCancel = CANCELLABLE_STATUSES.includes(order.status);

  return (
    <div className="min-h-screen bg-background">
      <UserHeader />

      <main className="studio-shell py-10 sm:py-14">
        {/* Back button */}
        <Button asChild variant="ghost" size="sm" className="mb-8 -ml-3 text-primary">
          <Link href="/dashboard/orders" className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            {t('orderDetails.backToOrders')}
          </Link>
        </Button>

        {/* Order header */}
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between mb-10">
          <div>
            <h1 className="studio-page-title wrap-anywhere">
              {t('orderDetails.title')} #{order.id.slice(-8).toUpperCase()}
            </h1>
            <p className="studio-page-subtitle">
              {t('orderDetails.placedOn')} {formatDate(order.createdAt)}
            </p>
          </div>

          <Badge variant="secondary" className={`${statusConfig.bg} ${statusConfig.color} border-0 text-sm px-4 py-2`}>
            <StatusIcon className="mr-2 h-4 w-4" />
            {t(`status.${order.status}`)}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-6 wrap-anywhere lg:grid-cols-3">
          {/* Main content */}
          <div className="min-w-0 space-y-6 wrap-anywhere lg:col-span-2">
            {/* Order items */}
            <Card>
              <CardHeader className="gap-3">
                <CardTitle className="text-xl">{t('orderDetails.items')}</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-border/60">
                {order.items.map((item) => (
                  <div key={item.id} className="flex gap-4 py-5 first:pt-0 last:pb-0">
                    {item.modelThumbnail ? (
                      <div className="relative size-16 shrink-0 sm:size-24 overflow-hidden rounded-2xl bg-muted">
                        <FillImage
                          src={item.modelThumbnail}
                          alt=""
                          className="object-cover"
                          sizes="96px"
                        />
                      </div>
                    ) : (
                      <div className="flex size-16 shrink-0 sm:size-24 items-center justify-center rounded-2xl bg-muted">
                        <Package className="h-8 w-8 text-muted-foreground" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 wrap-anywhere">
                      <h4 className="mb-1 font-semibold">{item.modelName || t('orderDetails.items')}</h4>
                      <p className="text-sm text-muted-foreground">
                        {item.material} · {item.size}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {t('orderDetails.colors')}: {item.colors.join(', ')}
                      </p>
                      <p className="mt-2 text-sm font-medium">
                        {formatPrice(item.unitPrice)} × {item.quantity} = {formatPrice(item.subtotal)}
                      </p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Status timeline */}
            <Card>
              <CardHeader className="gap-3">
                <CardTitle className="text-xl">{t('orderDetails.timeline')}</CardTitle>
              </CardHeader>
              <CardContent>
                <OrderTimeline statusHistory={order.statusHistory} />
              </CardContent>
            </Card>

            {/* Tracking info */}
            {order.tracking && (
              <Card>
                <CardHeader className="gap-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Truck className="h-5 w-5" />
                    {t('orderDetails.tracking')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <p>
                      <span className="text-muted-foreground">{t('orderDetails.carrier')}:</span>{' '}
                      {order.tracking.carrier}
                    </p>
                    <p>
                      <span className="text-muted-foreground">{t('orderDetails.trackingNumber')}:</span>{' '}
                      {order.tracking.trackingNumber}
                    </p>
                    {order.tracking.trackingUrl && (
                      <Button asChild variant="outline" size="sm">
                        <a href={order.tracking.trackingUrl} target="_blank" rel="noopener noreferrer" className="gap-2">
                          {t('orderDetails.trackPackage')}
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Order summary */}
            <Card>
              <CardHeader className="gap-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <CreditCard className="h-5 w-5" />
                  {t('orderDetails.summary')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('orderDetails.subtotal')}</span>
                  <span>{formatPrice(order.payment.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('orderDetails.shipping')}</span>
                  <span>{formatPrice(order.payment.shippingCost)}</span>
                </div>
                <Separator />
                <div className="flex justify-between pt-2 text-lg font-semibold tracking-tight">
                  <span>{t('orderDetails.total')}</span>
                  <span>{formatPrice(order.payment.totalAmount)}</span>
                </div>
                {order.bonusCreditsAwarded && order.bonusCreditsAwarded > 0 && (
                  <div className="flex items-center gap-2 rounded-xl bg-green-500/10 p-3 text-green-700 dark:text-green-400">
                    <Gift className="h-4 w-4" />
                    <span className="text-sm">
                      +{order.bonusCreditsAwarded} {t('orderDetails.creditsAwarded')}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Shipping address */}
            <Card>
              <CardHeader className="gap-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <MapPin className="h-5 w-5" />
                  {t('orderDetails.shippingAddress')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <address className="text-sm leading-relaxed not-italic">
                  <p className="font-medium">{order.shippingAddress.recipientName}</p>
                  <p className="text-muted-foreground">{order.shippingAddress.phone}</p>
                  <p className="mt-2">{order.shippingAddress.addressLine1}</p>
                  {order.shippingAddress.addressLine2 && <p>{order.shippingAddress.addressLine2}</p>}
                  <p>
                    {order.shippingAddress.city}
                    {order.shippingAddress.state && `, ${order.shippingAddress.state}`}{' '}
                    {order.shippingAddress.postalCode}
                  </p>
                  <p>{order.shippingAddress.country}</p>
                </address>
              </CardContent>
            </Card>

            {/* Actions */}
            {canCancel && (
              <Card>
                <CardContent className="pt-1">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive" className="w-full" disabled={cancellingOrder}>
                        {cancellingOrder && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {t('orderDetails.cancelOrder')}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t('orderDetails.cancelConfirmTitle')}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {t('orderDetails.cancelConfirmDescription')}
                        </AlertDialogDescription>
                        {orderActionError && (
                          <p role="alert" className="text-sm text-destructive">
                            {orderActionError}
                          </p>
                        )}
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={cancellingOrder}>
                          {t('orderDetails.keepOrder')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                          closeOnClick={false}
                          disabled={cancellingOrder}
                          onClick={handleCancel}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          {cancellingOrder && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          {t('orderDetails.confirmCancel')}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function OrderTimeline({ statusHistory }: { statusHistory: OrderStatusChange[] }) {
  const t = useTranslations('orders');
  const locale = useLocale();

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (statusHistory.length === 0) {
    return <p className="text-muted-foreground">{t('orderDetails.noHistory')}</p>;
  }

  return (
    <div className="relative">
      {statusHistory.map((change, index) => (
        <div key={index} className="flex gap-4 pb-6 last:pb-0">
          {/* Timeline line */}
          <div className="flex flex-col items-center">
            <div className="mt-1 h-2.5 w-2.5 rounded-full bg-primary ring-4 ring-primary/10" />
            {index < statusHistory.length - 1 && (
              <div className="mt-3 w-px flex-1 bg-border" />
            )}
          </div>

          {/* Content */}
          <div className="flex-1 pb-2">
            <p className="font-medium">
              {t(`status.${change.to}`)}
            </p>
            <p className="text-sm text-muted-foreground">
              {formatDate(change.changedAt)}
            </p>
            {change.reason && (
              <p className="text-sm mt-1">{change.reason}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function OrderDetailsWithSuspense() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background">
        <UserHeader />
        <main className="studio-shell py-10 sm:py-14">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        </main>
      </div>
    }>
      <OrderDetailsContent />
    </Suspense>
  );
}

export default function OrderDetailsPage() {
  return (
    <AuthGuard>
      <OrderDetailsWithSuspense />
    </AuthGuard>
  );
}
