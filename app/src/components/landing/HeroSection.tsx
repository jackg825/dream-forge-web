import { useTranslations } from 'next-intl';
import { ArrowUpFromLine, ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { FigurinePreview } from './FigurinePreview';

export function HeroSection() {
  const t = useTranslations('site.hero');

  return (
    <section className="store-container grid items-center gap-7 py-9 sm:py-12 md:grid-cols-[46%_1fr] md:gap-0 md:py-14 lg:py-16">
      <div className="text-center md:text-left">
        <h1 className="text-[clamp(2.5rem,12vw,4rem)] font-bold leading-[1.12] tracking-[-0.055em] md:text-[clamp(2.75rem,6.2vw,4.875rem)]">
          {t('line')}<br />
          {t('lead')}<span className="text-[#cf481d] dark:text-[#ff9667]">{t('subject')}</span>
        </h1>
        <p className="mx-auto mt-5 max-w-[25rem] text-base leading-relaxed text-balance text-muted-foreground md:mx-0 md:pr-3 lg:mt-6 lg:text-xl">
          {t('body')}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 md:justify-start lg:mt-9 lg:gap-x-7">
          <Button asChild size="lg" className="gap-2.5 font-semibold sm:h-13 sm:px-7 sm:text-base">
            <Link href="/generate?start=photo">
              <ArrowUpFromLine className="size-[18px]" aria-hidden="true" />
              {t('start')}
            </Link>
          </Button>
          <Link href="/generate?example=champ" className="group inline-flex min-h-12 items-center gap-0.5 text-sm font-medium hover:underline sm:text-base">
            {t('example')}
            <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
      <FigurinePreview />
    </section>
  );
}
