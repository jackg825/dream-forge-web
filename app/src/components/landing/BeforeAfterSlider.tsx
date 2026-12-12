'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { MoveHorizontal } from 'lucide-react';
import { ShowcaseImage, type ShowcaseImageKey } from './ShowcaseImage';

interface BeforeAfterSliderProps {
  beforeImage: ShowcaseImageKey;
  afterImage: ShowcaseImageKey;
  beforeAlt: string;
  afterAlt: string;
}

const sizes = '(min-width: 1184px) 520px, (min-width: 768px) 45vw, 100vw';

export function BeforeAfterSlider({ beforeImage, afterImage, beforeAlt, afterAlt }: BeforeAfterSliderProps) {
  const t = useTranslations('site.next');
  const [position, setPosition] = useState(50);

  return (
    <div className="relative isolate aspect-[5/3] w-full overflow-hidden rounded-3xl bg-card focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-ring">
      <ShowcaseImage image={afterImage} alt={afterAlt} className="object-cover" sizes={sizes} draggable={false} />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${position}%)` }}>
        <ShowcaseImage image={beforeImage} alt={beforeAlt} className="object-cover" sizes={sizes} draggable={false} />
      </div>
      {position > 30 && <span className="absolute top-4 left-4 rounded-full bg-black/65 px-3 py-1.5 text-xs font-medium text-white">{t('after')}</span>}
      {position < 70 && <span className="absolute top-4 right-4 rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium text-[#25231f]">{t('before')}</span>}
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${position}%` }}>
        <span className="absolute top-1/2 left-1/2 flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-black shadow-lg">
          <MoveHorizontal className="size-5" aria-hidden="true" />
        </span>
      </div>
      <input
        type="range"
        min="0"
        max="100"
        value={position}
        onChange={(event) => setPosition(Number(event.target.value))}
        aria-label={t('compareLabel')}
        aria-valuetext={t('compareValue', { value: position })}
        className="absolute inset-0 z-20 m-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
