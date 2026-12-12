import type { OrderStatus, PrintConfigResponse, PrintMaterial, PrintSizeId } from '@/types/order';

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

export function priceEdit(current: number | undefined, draft?: string) {
  const input = draft ?? (current === undefined ? '' : (current / 100).toFixed(2));
  const price = priceInCents(input);
  const changed = draft !== undefined && price !== current && !(current === undefined && !input.trim());
  return { input, price, changed };
}

export function samePricing(current: Pricing, latest: Pricing) {
  return Object.keys(current).length === Object.keys(latest).length &&
    Object.entries(current).every(([material, row]) => {
      const other = latest[material as PrintMaterial];
      return other && Object.keys(row).length === Object.keys(other).length &&
        Object.entries(row).every(([size, cents]) => other[size as PrintSizeId] === cents);
    });
}

type PriceChange = { material: PrintMaterial; size: PrintSizeId; price: number | null };

export function pricingUpdates(pricing: Pricing, changes: PriceChange[]) {
  const matrix = structuredClone(pricing);
  const cells = changes.map(({ material, size, price }) => {
    if (price === null) throw new Error('Invalid print price');
    matrix[material] = { ...matrix[material], [size]: price };
    return { material, size, price };
  });

  // updatePricing accepts a complete matrix or one cell. Missing prices
  // have no implicit value, so never invent zeros for untouched options.
  const complete = (['pla-single', 'pla-multi', 'resin'] as const).every((material) =>
    (['5x5x5', '10x10x10', '15x15x15'] as const).every((size) => Number.isInteger(matrix[material]?.[size]))
  );
  return complete ? [{ pricing: matrix }] : cells;
}
