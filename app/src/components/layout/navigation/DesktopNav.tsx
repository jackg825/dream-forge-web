'use client';

import { useTranslations } from 'next-intl';
import { NavItem } from './NavItem';
import type { NavItem as Item } from './NavConfig';

export function DesktopNav({ items }: { items: Item[] }) {
  const t = useTranslations('mobile');
  return (
    <nav aria-label={t('navigation')} className="hidden items-center justify-center gap-6 lg:flex xl:gap-9">
      {items.map((item) => <NavItem key={item.href} item={item} />)}
    </nav>
  );
}
