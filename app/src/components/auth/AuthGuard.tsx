'use client';

import { Fragment, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

interface AuthGuardProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function AuthGuard({ children, fallback }: AuthGuardProps) {
  const { user, firebaseUser, loading, error } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations();

  useEffect(() => {
    if (!loading && !user && !firebaseUser) {
      const returnTo = pathname + window.location.search + window.location.hash;
      router.replace(`/auth?returnTo=${encodeURIComponent(returnTo)}`);
    }
  }, [user, firebaseUser, loading, router, pathname]);

  if (firebaseUser && !user && error) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
        <p role="alert">{t('auth.errors.profile')}</p>
        <Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>
      </main>
    );
  }

  if (loading || !user) {
    return fallback || (
      <div className="flex min-h-dvh items-center justify-center" role="status">
        <Loader2 className="size-8 animate-spin text-primary" />
        <span className="sr-only">{t('common.loading')}</span>
      </div>
    );
  }

  return <Fragment key={user.uid}>{children}</Fragment>;
}
