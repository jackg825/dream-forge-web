import type { OrderStatus, PrintConfigResponse } from '@/types/order';

// The server still validates every transition in functions/src/domain/order/types.ts.
export const nextStatuses: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['printing', 'cancelled'],
  printing: ['quality_check'],
  quality_check: ['shipping', 'cancelled'],
  shipping: ['delivered', 'cancelled'],
  delivered: ['refunded'],
  cancelled: ['refunded'],
  refunded: [],
};

export const statuses = Object.keys(nextStatuses) as OrderStatus[];

export function isTrackingUrl(value: string) {
  return value.length <= 2048 && URL.canParse(value) && ['https:', 'http:'].includes(new URL(value).protocol);
}

export function priceInCents(input: string): number | null {
  const price = input.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(price)) return null;
  const [whole, fraction = ''] = price.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return cents <= 100_000_000 ? cents : null;
}

type Pricing = PrintConfigResponse['pricing'];

export function samePricing(current: Pricing, latest: Pricing) {
  return Object.entries(current).every(([material, row]) =>
    Object.entries(row).every(([size, cents]) =>
      latest[material as keyof Pricing]?.[size as keyof typeof row] === cents
    )
  );
}
