import { useTranslations } from 'next-intl';
import { ArrowUpRight, Plus } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { BeforeAfterSlider } from './BeforeAfterSlider';

export function ShowcaseSection() {
  const t = useTranslations('site.next');

  return (
    <section id="showcase" className="store-container grid items-center gap-8 py-12 md:grid-cols-2 md:gap-12 md:py-20 lg:gap-20">
      <div>
        <h2 className="store-heading mb-5">{t('title')}</h2>
        {['pricing', 'model', 'print'].map((id) => (
          <details id={id} key={id} className="group border-b">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-4 font-medium sm:text-lg [&::-webkit-details-marker]:hidden">
              {t(id)}
              <Plus className="size-5 shrink-0 transition-transform group-open:rotate-45" aria-hidden="true" />
            </summary>
            <p className="pb-5 leading-relaxed text-pretty text-muted-foreground">{t(`${id}Details`)}</p>
          </details>
        ))}
        <Link href="/preview" className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline">
          {t('open')} <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <BeforeAfterSlider beforeImage="racecarOrigin" afterImage="racecarRender" beforeAlt={t('beforeAlt')} afterAlt={t('afterAlt')} />
    </section>
  );
}
