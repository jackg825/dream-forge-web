'use client';

import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { AdminGuard } from '@/components/auth/AdminGuard';
import { AdminHeader } from '@/components/layout/headers';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations('operations');
  const section = usePathname().replace(/\/$/, '').split('/').pop() || 'admin';
  return (
    <AdminGuard>
      <AdminHeader />
      <main className="studio-shell">
        <div className="mb-7 sm:mb-9">
          <p className="store-eyebrow mb-2">{t('workspace')}</p>
          <h1 className="studio-page-title">{t(section)}</h1>
          <p className="studio-page-subtitle">{t(section + 'Info')}</p>
        </div>
        {children}
      </main>
    </AdminGuard>
  );
}
