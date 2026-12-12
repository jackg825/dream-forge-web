'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { isActivePath, type NavItem as Item } from './NavConfig';

interface NavItemProps {
  item: Item;
  mobile?: boolean;
  onClick?: () => void;
}

export function NavItem({ item, mobile, onClick }: NavItemProps) {
  const t = useTranslations();
  const active = isActivePath(usePathname(), item.href);

  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 whitespace-nowrap text-sm font-medium transition-colors',
        mobile
          ? 'min-h-12 rounded-xl px-3 text-base hover:bg-accent aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground'
          : 'h-16 border-b-2 border-transparent pt-0.5 text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground'
      )}
    >
      {mobile && <item.icon className="size-5" aria-hidden="true" />}
      {t(item.labelKey)}
    </Link>
  );
}
