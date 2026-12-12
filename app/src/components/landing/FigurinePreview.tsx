'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { sampleViews } from '@/lib/studio';

const views = ['front', 'left', 'back', 'right'] as const;

export function FigurinePreview() {
  const t = useTranslations('site.hero');
  const [view, setView] = useState<typeof views[number]>('front');

  return (
    <div className="mx-auto w-full max-w-[35rem] md:mr-0">
      <div className="relative isolate aspect-[5/4] rounded-[32px] bg-[#faf8f4]">
        <Image
          src={sampleViews[view]}
          alt={t('alt', { view: t(view) })}
          width={627}
          height={627}
          loading="eager"
          fetchPriority="high"
          className="absolute right-0 bottom-0 w-[75%] rounded-br-[32px] contrast-[1.035] mix-blend-multiply"
          draggable={false}
        />
        <Dialog>
          <DialogTrigger className="absolute top-[3%] left-[1%] w-[24%] -rotate-[8deg] cursor-zoom-in rounded-[4px] bg-white p-[1.1%] text-[#39332d] shadow-[0_2px_4px_#4d2d1412,0_10px_28px_#4d2d141c] transition-transform duration-300 hover:-rotate-[4deg] hover:scale-105">
            <Image
              src="/studio/pip-source.webp"
              alt={t('originalAlt')}
              loading="eager"
              width={1400}
              height={932}
              className="aspect-[5/4] w-full rounded-xs object-cover"
            />
            <span className="mt-1 block text-[10px] font-medium sm:text-xs">{t('original')}</span>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined} className="max-h-[90dvh] gap-3 overflow-y-auto p-4 sm:max-w-3xl">
            <DialogTitle className="pr-8">{t('original')}</DialogTitle>
            <Image src="/studio/pip-source.webp" alt={t('originalAlt')} width={1400} height={932} className="w-full rounded-xl" />
          </DialogContent>
        </Dialog>
        <svg className="absolute top-[40%] left-[12%] w-[13%] text-[#df5428]" viewBox="0 0 84 72" fill="none" aria-hidden="true">
          <path d="M5 4c1 33 27 59 73 54m-17-13 18 13-18 11" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <fieldset className="mt-2 flex justify-center gap-2.5 sm:gap-4 dark:mt-5">
        <legend className="sr-only">{t('angle')}</legend>
        {views.map((angle) => (
          <label key={angle} className="group flex cursor-pointer flex-col items-center gap-1.5">
            <input type="radio" name="angle" value={angle} checked={angle === view} onChange={() => setView(angle)} className="peer sr-only" />
            <span className="rounded-xl border border-border bg-white p-1.5 transition-colors group-hover:border-foreground/60 peer-checked:border-primary peer-checked:ring-1 peer-checked:ring-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring">
              <Image src={sampleViews[angle]} alt="" width={48} height={48} className="size-10 object-contain sm:size-12" />
            </span>
            <span className="text-xs font-medium text-muted-foreground peer-checked:text-primary">{t(angle)}</span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}
