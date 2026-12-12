'use client';

import { useTranslations } from 'next-intl';
import { ArrowLeft } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useAuth } from '@/hooks/useAuth';
import { CreditBadge } from '@/components/credits/CreditBadge';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Brand } from '../Brand';
import { LanguageMenu } from '../LanguageMenu';
import { DesktopNav, MobileNav, userNavItems, adminNavItems } from '../navigation';
import { UserMenu } from '../user-menu';

export function BaseHeader({ className, isAdmin = false }: { className?: string; isAdmin?: boolean }) {
  const t = useTranslations();
  const { user, loading, signOut } = useAuth();
  const items = isAdmin ? adminNavItems : userNavItems.filter((item) => !item.requireAuth || user);

  return (
    <header className={cn('sticky top-0 z-50 border-b bg-background/95 backdrop-blur-xl', className)}>
      <div className="store-container flex h-16 items-center justify-between gap-2">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <Brand />
          {isAdmin && <Badge variant="destructive" className="hidden sm:inline-flex">{t('common.admin')}</Badge>}
        </Link>
        <DesktopNav items={items} />
        <div className="flex items-center gap-0.5 sm:gap-2">
          {isAdmin && (
            <Link href="/dashboard" className="mr-3 hidden items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground lg:flex">
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span className="max-xl:sr-only">{t('admin.returnToUser')}</span>
            </Link>
          )}
          {!isAdmin && user && (
            <div className="hidden sm:block"><CreditBadge credits={user.credits ?? 0} /></div>
          )}
          <div className="hidden lg:flex"><ThemeToggle /></div>
          <LanguageMenu />
          {loading ? (
            <div className="hidden h-10 w-14 animate-pulse rounded-full bg-muted min-[360px]:block sm:w-20" />
          ) : user ? (
            <UserMenu user={user} showAdminLink={!isAdmin} onSignOut={signOut} />
          ) : (
            <Button asChild variant="outline" className="max-[359px]:hidden border-foreground/30 px-3 font-medium hover:bg-secondary hover:text-foreground sm:px-5">
              <Link href="/auth">{t('common.signIn')}</Link>
            </Button>
          )}
          <MobileNav items={items} user={user} isAdmin={isAdmin} onSignOut={signOut} />
        </div>
      </div>
    </header>
  );
}
