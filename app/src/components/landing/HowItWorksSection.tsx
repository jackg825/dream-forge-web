import { useTranslations } from 'next-intl';
import { ImagePlus, PencilRuler, PanelsTopLeft } from 'lucide-react';

const steps = [
  { id: 'photo', icon: ImagePlus },
  { id: 'design', icon: PencilRuler },
  { id: 'check', icon: PanelsTopLeft },
];

export function HowItWorksSection() {
  const t = useTranslations('site.guide');
  return (
    <section id="how-it-works" className="border-y border-border/75 bg-card">
      <div className="store-container py-10 sm:py-14">
        <h2 className="sr-only">{t('title')}</h2>
        <ol className="grid gap-7 md:grid-cols-3 md:gap-10 lg:gap-16">
          {steps.map(({ id, icon: Icon }) => (
            <li key={id} className="flex gap-4 md:block">
              <Icon className="size-7 shrink-0 text-primary md:mb-4" strokeWidth={1.6} aria-hidden="true" />
              <div>
                <h3 className="text-lg font-semibold tracking-tight lg:text-xl">{t(`${id}.title`)}</h3>
                <p className="mt-1.5 text-sm leading-6 text-pretty text-muted-foreground lg:text-base lg:leading-7">{t(`${id}.body`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
