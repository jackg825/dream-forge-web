'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { ModelInfo } from '@/lib/modelAnalysis';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface ModelInfoPanelProps {
  info: ModelInfo;
}

export function ModelInfoPanel({ info }: ModelInfoPanelProps) {
  const t = useTranslations('modelInfo');
  const locale = useLocale();

  const infoItems = [
    { label: t('fileName'), value: info.fileName },
    { label: t('fileSize'), value: formatFileSize(info.fileSize) },
    { label: t('vertices'), value: info.vertexCount.toLocaleString(locale) },
    { label: t('faces'), value: info.faceCount.toLocaleString(locale) },
  ];

  return (
    <Card>
      <CardHeader className="pb-0">
        <CardTitle className="text-base">{t('title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-border/60">
          {infoItems.map((item) => (
            <div key={item.label} className="flex items-baseline justify-between gap-3 py-3 text-sm first:pt-0">
              <dt className="text-muted-foreground">{item.label}</dt>
              <dd className="max-w-[60%] truncate text-right font-medium">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>

        {/* Dimensions Section */}
        <Separator className="mb-5 mt-3" />
        <h4 className="mb-3 text-sm font-medium">{t('dimensions')}</h4>
        <div className="grid grid-cols-3 gap-2">
          <DimensionCard label={t('width')} value={info.boundingBox.width} color="text-red-700 dark:text-red-300" />
          <DimensionCard label={t('height')} value={info.boundingBox.height} color="text-green-700 dark:text-green-300" />
          <DimensionCard label={t('depth')} value={info.boundingBox.depth} color="text-blue-700 dark:text-blue-300" />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t('sourceUnitsHint')}</p>
      </CardContent>
    </Card>
  );
}

function DimensionCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  const locale = useLocale();
  return (
    <div className="min-w-0 wrap-anywhere rounded-2xl bg-muted/80 px-2 py-3 text-center">
      <div className={`text-xs ${color} font-medium`}>{label}</div>
      <div className="mt-1 text-sm font-medium tabular-nums">
        {value.toLocaleString(locale, { maximumSignificantDigits: 5 })}
      </div>
    </div>
  );
}
