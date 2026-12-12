import { House, PencilRuler, Box, LayoutDashboard, History, Shield, Workflow, Package, Printer, type LucideIcon } from 'lucide-react';

export interface NavItem {
  href: string;
  labelKey: string;
  icon: LucideIcon;
  requireAuth?: boolean;
}

export const userNavItems: NavItem[] = [
  { href: '/', labelKey: 'nav.home', icon: House },
  { href: '/generate', labelKey: 'site.studio', icon: PencilRuler },
  { href: '/preview', labelKey: 'site.preview', icon: Box },
  { href: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard, requireAuth: true },
  { href: '/dashboard/history', labelKey: 'nav.history', icon: History, requireAuth: true },
];

export const adminNavItems: NavItem[] = [
  { href: '/admin', labelKey: 'admin.dashboard', icon: Shield },
  { href: '/admin/pipelines', labelKey: 'admin.pipelines', icon: Workflow },
  { href: '/admin/orders', labelKey: 'site.orders', icon: Package },
  { href: '/admin/settings/print', labelKey: 'site.printSetup', icon: Printer },
];

export function isActivePath(pathname: string, href: string): boolean {
  const path = pathname.replace(/\/$/, '') || '/';
  return path === href || (href === '/generate' && path.startsWith('/generate/'));
}
