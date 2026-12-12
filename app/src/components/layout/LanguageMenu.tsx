'use client';

import { Globe2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { locales, localeNames, type Locale } from '@/i18n/config';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@/components/ui/dropdown-menu';

export function LanguageMenu() {
  const t = useTranslations('settings');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();

  function switchLanguage(next: string) {
    if (next === locale) return;
    const { search, hash } = window.location;
    router.replace(pathname + search + hash, { locale: next as Locale, scroll: false });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="w-10 gap-1.5 px-0 sm:w-auto sm:px-3" aria-label={t('language')}>
          <Globe2 className="size-[18px]" aria-hidden="true" />
          <span className="hidden text-xs font-semibold sm:inline">{locale === 'en' ? 'EN' : '繁中'}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={locale} onValueChange={switchLanguage}>
          {locales.map((language) => (
            <DropdownMenuRadioItem key={language} value={language} lang={language} className="min-h-11 cursor-pointer">
              {localeNames[language]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
