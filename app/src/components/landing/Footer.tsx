import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Brand } from '@/components/layout/Brand';

export function Footer() {
  const t = useTranslations();

  return (
    <footer className="safe-bottom border-t">
      <div className="store-container flex flex-col gap-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/" className="w-fit"><Brand /></Link>
        <div className="flex flex-wrap items-center gap-x-5 text-sm text-muted-foreground [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a:hover]:underline">
          <Link href="/generate">{t('site.studio')}</Link>
          <Link href="/preview">{t('site.preview')}</Link>
          <Link href="/dashboard/history">{t('nav.history')}</Link>
        </div>
        <a href="/studio/credits.txt" className="inline-flex min-h-11 items-center text-xs text-muted-foreground hover:underline">
          {t('site.credits')} · Dion Hinchcliffe · CC BY-SA 2.0
        </a>
      </div>
    </footer>
  );
}
