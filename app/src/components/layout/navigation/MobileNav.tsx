'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, LogOut, Menu, Settings, Shield } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { CreditBadge } from '@/components/credits/CreditBadge';
import { Brand } from '../Brand';
import { NavItem } from './NavItem';
import type { NavItem as Item } from './NavConfig';
import type { User } from '@/types';

interface MobileNavProps {
  items: Item[];
  user: User | null;
  isAdmin: boolean;
  onSignOut: () => void;
}

export function MobileNav({ items, user, isAdmin, onSignOut }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const t = useTranslations();
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="-mr-2 lg:hidden" aria-label={t('mobile.navigation')}>
          <Menu className="size-5" aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent aria-describedby={undefined} side="right" className="w-full max-w-xs gap-0">
        <SheetHeader className="border-b px-6">
          <SheetTitle><Link href="/" onClick={close}><Brand /></Link></SheetTitle>
        </SheetHeader>
        <div className="safe-bottom flex-1 space-y-5 overflow-y-auto p-5">
          {user && (
            <div className="space-y-2 border-b px-3 pb-5">
              <p className="truncate font-medium">{user.displayName || t('common.user')}</p>
              <p className="truncate text-sm text-muted-foreground">{user.email}</p>
              <CreditBadge credits={user.credits ?? 0} />
            </div>
          )}
          <nav aria-label={t(isAdmin ? 'mobile.adminNavigation' : 'mobile.navigation')}>
            {items.map((item) => <NavItem key={item.href} item={item} mobile onClick={close} />)}
            {user && (
              <NavItem item={{ href: '/settings', labelKey: 'nav.settings', icon: Settings }} mobile onClick={close} />
            )}
            {isAdmin && (
              <NavItem item={{ href: '/dashboard', labelKey: 'admin.returnToUser', icon: ArrowLeft }} mobile onClick={close} />
            )}
            {!isAdmin && user?.role === 'admin' && (
              <NavItem item={{ href: '/admin', labelKey: 'nav.adminPanel', icon: Shield }} mobile onClick={close} />
            )}
          </nav>
          <div className="flex items-center justify-between border-y px-3 py-3 text-sm">
            {t('settings.appearance')}
            <ThemeToggle />
          </div>
          {user ? (
            <Button variant="ghost" onClick={() => { onSignOut(); close(); }} className="text-destructive">
              <LogOut aria-hidden="true" /> {t('common.signOut')}
            </Button>
          ) : (
            <Button asChild className="w-full">
              <Link href="/auth" onClick={close}>{t('common.signIn')}</Link>
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
