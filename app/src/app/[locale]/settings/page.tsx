'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useTheme } from 'next-themes';
import { ChevronRight, Moon, Monitor, Package, Sun } from 'lucide-react';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useMounted } from '@/hooks/useMounted';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { UserHeader } from '@/components/layout/headers';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { locales, localeNames, type Locale } from '@/i18n/config';

const themes = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
];

function SettingsContent() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();

  return (
    <div className="min-h-screen bg-background">
      <UserHeader />
      <main className="studio-shell max-w-3xl">
        <h1 className="studio-page-title mb-8">{t('settingsPage.title')}</h1>
        <div className="store-card divide-y px-5 sm:px-8">
          <section className="py-6">
            <h2 className="mb-4 text-lg font-semibold">{t('settings.appearance')}</h2>
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1" role="group" aria-label={t('settings.appearance')}>
              {themes.map(({ value, icon: Icon }) => (
                <Button
                  key={value}
                  variant="ghost"
                  onClick={() => setTheme(value)}
                  aria-pressed={mounted && theme === value}
                  className="h-auto min-h-20 flex-col rounded-xl aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm sm:min-h-12 sm:flex-row"
                >
                  <Icon />
                  {t(`settings.theme.${value}`)}
                </Button>
              ))}
            </div>
          </section>
          <section className="py-6">
            <h2 className="mb-2 text-lg font-semibold">{t('settings.language')}</h2>
            <RadioGroup
              value={locale}
              aria-label={t('settings.language')}
              onValueChange={(next) => router.replace(pathname, { locale: next as Locale, scroll: false })}
              className="gap-0"
            >
              {locales.map((loc) => (
                <label key={loc} lang={loc} className="flex min-h-12 cursor-pointer items-center justify-between text-sm font-medium">
                  {localeNames[loc]}
                  <RadioGroupItem value={loc} aria-label={localeNames[loc]} />
                </label>
              ))}
            </RadioGroup>
          </section>
          <Link href="/dashboard/orders" className="flex min-h-16 items-center gap-3 text-sm font-medium hover:text-primary">
            <Package className="size-5" />
            {t('orders.myOrders.title')}
            <ChevronRight className="ms-auto size-4" />
          </Link>
        </div>
      </main>
    </div>
  );
}

export default function SettingsPage() {
  return <AuthGuard><SettingsContent /></AuthGuard>;
}
