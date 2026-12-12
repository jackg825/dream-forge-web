'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Loader2 } from 'lucide-react';

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations('operations');

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/auth?returnTo=' + encodeURIComponent(pathname + window.location.search));
    else if (user.role !== 'admin') router.replace('/dashboard');
  }, [user, loading, router, pathname]);

  if (loading || user?.role !== 'admin') {
    return <div role="status" className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-5 animate-spin" />{t('access')}
    </div>;
  }
  return <div key={user.uid}>{children}</div>;
}
