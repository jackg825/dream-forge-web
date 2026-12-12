/** Stored order amounts are in hundredths of the currency recorded on the order. */
export function formatOrderAmount(cents: number, currency: string, locale: string) {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
}
