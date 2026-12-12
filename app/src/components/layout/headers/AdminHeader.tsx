import { BaseHeader } from './BaseHeader';

export function AdminHeader({ className }: { className?: string }) {
  return <BaseHeader isAdmin className={className} />;
}
