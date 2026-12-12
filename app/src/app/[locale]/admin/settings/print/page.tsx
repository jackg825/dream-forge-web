'use client';

import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { httpsCallable } from 'firebase/functions';
import { Loader2, RefreshCw } from 'lucide-react';
import { functions } from '@/lib/firebase';
import { usePrintConfig } from '@/hooks/useOrders';
import { formatOrderAmount } from '@/lib/order-amount';
import { ConfirmChange } from '@/components/admin/orders/ConfirmChange';
import { priceInCents, samePricing } from '@/components/admin/orders/workflow';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { PrintConfigResponse } from '@/types/order';

type SaveResult = 'success' | 'error' | 'conflict' | 'reloadError';

export default function PrintSettingsPage() {
  const t = useTranslations('adminSettings.print');
  const locale = useLocale();
  const zh = locale === 'zh-TW';
  const { materials, sizes, colors, pricing, loading, error, refresh } = usePrintConfig();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);
  const inFlight = useRef(false);

  const rows = materials.map((material) => ({
    id: material.id,
    name: zh ? material.nameZh : material.name,
    description: zh ? material.descriptionZh : material.description,
    maxColors: material.maxColors,
    estimatedDays: material.estimatedDays,
    cells: sizes.map((size) => {
      const key = `${material.id}/${size.id}`;
      const current = pricing[material.id]?.[size.id];
      const input = edits[key] ?? (Number.isInteger(current) ? (current / 100).toFixed(2) : '');
      return {
        key, current, input,
        price: priceInCents(input),
        material: material.id,
        size: size.id,
        name: zh ? size.displayNameZh : size.displayName,
      };
    }),
  }));
  const changes = rows.flatMap((row) => row.cells.filter((cell) => cell.price !== cell.current));
  const invalid = changes.some(({ price }) => price === null);

  async function save() {
    if (!functions || invalid || !changes.length || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setResult(null);
    try {
      // The callable replaces the whole matrix. Check for another admin's edits
      // and preserve hidden materials and sizes that were not on this form.
      const getConfig = httpsCallable<void, PrintConfigResponse>(functions, 'getPrintConfig');
      const { data: latest } = await getConfig();
      if (!latest.success) throw new Error('getPrintConfig');
      if (!samePricing(pricing, latest.pricing)) {
        setResult('conflict');
        return;
      }
      const matrix = structuredClone(latest.pricing);
      for (const { price, material, size } of changes) {
        if (price === null) return;
        matrix[material][size] = price;
      }
      const update = httpsCallable<{ pricing: typeof matrix }, { success: boolean }>(functions, 'updatePricing');
      const { data } = await update({ pricing: matrix });
      if (!data.success) throw new Error('updatePricing');

      setEdits({});
      setResult(await refresh() ? 'success' : 'reloadError');
    } catch {
      setResult('error');
    } finally {
      setReviewing(false);
      setSaving(false);
      inFlight.current = false;
    }
  }

  return (
    <div className="space-y-6">
      <section className="store-card space-y-5 p-5 sm:p-7" aria-busy={loading || saving}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-xl">
            <h2 className="text-xl font-semibold">{t('pricing.title')}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t('pricing.description')}</p>
          </div>
          <Button variant="outline" disabled={loading || saving} onClick={() => { setResult(null); refresh(); }}>
            <RefreshCw aria-hidden="true" /> {t('refresh')}
          </Button>
        </div>
        {result && (
          <p className={result === 'success' ? 'text-sm text-foreground' : 'text-sm text-destructive'} role={result === 'success' ? 'status' : 'alert'}>
            {t(`pricing.${result}`)}
          </p>
        )}
        {loading ? (
          <div className="flex justify-center py-10"><Loader2 aria-label={t('refresh')} className="animate-spin" /></div>
        ) : error ? (
          result !== 'reloadError' && <p className="text-destructive" role="alert">{t('loadError')}</p>
        ) : !rows.length || !sizes.length ? (
          <p>{t('empty')}</p>
        ) : (
          <>
            <div className="divide-y border-y">
              {rows.map((row) => (
                <div key={row.id} role="group" aria-labelledby={row.id} className="grid min-w-0 gap-3 py-5 lg:grid-cols-4 lg:items-center">
                  <h3 id={row.id} className="font-semibold lg:mt-6">{row.name}</h3>
                  <div className="grid min-w-0 gap-3 sm:grid-cols-3 lg:col-span-3">
                    {row.cells.map(({ key, name, input, price }) => (
                      <label key={key} className="grid min-w-0 grid-cols-2 items-center gap-2 text-sm text-muted-foreground sm:block">
                        {name}
                        <Input
                          className="px-3 text-foreground tabular-nums sm:mt-1.5"
                          disabled={saving}
                          inputMode="decimal"
                          value={input}
                          aria-invalid={price === null}
                          aria-describedby={price === null ? 'invalid-price' : undefined}
                          onChange={(event) => {
                            const value = event.currentTarget.value;
                            setResult(null);
                            setEdits((prior) => ({ ...prior, [key]: value }));
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {invalid && <p id="invalid-price" role="alert" className="text-sm text-destructive">{t('pricing.invalid')}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              {!!Object.keys(edits).length && (
                <Button variant="ghost" disabled={saving} onClick={() => { setEdits({}); setResult(null); }}>
                  {t('pricing.discard')}
                </Button>
              )}
              <Button disabled={saving || invalid || !changes.length || result === 'conflict'} onClick={() => setReviewing(true)}>
                {t('pricing.review', { count: changes.length })}
              </Button>
            </div>
            {reviewing && (
              <ConfirmChange
                title={t('pricing.confirm')}
                action={t('pricing.save')}
                saving={saving}
                onDismiss={() => setReviewing(false)}
                onConfirm={save}
              >
                <ul className="divide-y text-sm">
                  {changes.map(({ key, current, price, material, name }) => (
                    <li key={key} className="flex flex-wrap justify-between gap-2 py-3">
                      <span>{rows.find((row) => row.id === material)?.name} · {name}</span>
                      <span className="font-medium tabular-nums">
                        {Number.isInteger(current) ? formatOrderAmount(current, 'USD', locale) : '—'} → {price ? formatOrderAmount(price, 'USD', locale) : t('pricing.disabled')}
                      </span>
                    </li>
                  ))}
                </ul>
              </ConfirmChange>
            )}
          </>
        )}
      </section>
      {!loading && !error && (
        <section className="divide-y rounded-3xl border bg-card px-5 py-2 sm:px-7">
          <h2 className="py-4 text-lg font-semibold">{t('catalog')}</h2>
          <details>
            <summary className="cursor-pointer py-4 font-medium">{t('tabs.materials')} ({rows.length})</summary>
            <dl className="grid gap-4 pb-5 sm:grid-cols-3">
              {rows.map((row) => (
                <div key={row.id} className="text-sm">
                  <dt className="font-medium">{row.name}</dt>
                  <dd className="my-1 text-muted-foreground">{row.description}</dd>
                  <dd>{t('colorsCount', { count: row.maxColors })} · {t('days', { count: row.estimatedDays })}</dd>
                </div>
              ))}
            </dl>
          </details>
          <details>
            <summary className="cursor-pointer py-4 font-medium">{t('tabs.sizes')} ({sizes.length})</summary>
            <dl className="grid gap-4 pb-5 sm:grid-cols-3">
              {sizes.map(({ id, displayName, displayNameZh, dimensions }) => (
                <div key={id} className="text-sm">
                  <dt className="font-medium">{zh ? displayNameZh : displayName}</dt>
                  <dd className="mt-1 text-muted-foreground">{dimensions.x} × {dimensions.y} × {dimensions.z} cm</dd>
                </div>
              ))}
            </dl>
          </details>
          <details>
            <summary className="cursor-pointer py-4 font-medium">{t('tabs.colors')} ({colors.length})</summary>
            <ul className="grid grid-cols-2 gap-3 pb-5 sm:grid-cols-4 lg:grid-cols-6">
              {colors.map(({ id, name, nameZh, hex }) => (
                <li key={id} className="flex items-center gap-2 text-sm">
                  <span className="size-8 shrink-0 rounded-full border" style={{ backgroundColor: hex }} />
                  <span>{zh ? nameZh : name}<span className="block text-xs text-muted-foreground">{hex}</span></span>
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </div>
  );
}
