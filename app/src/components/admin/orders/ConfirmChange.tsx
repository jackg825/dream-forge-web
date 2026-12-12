'use client';

import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogFooter,
} from '@/components/ui/alert-dialog';

interface ConfirmChangeProps {
  title: string;
  action: string;
  children: React.ReactNode;
  saving: boolean;
  destructive?: boolean;
  onDismiss: () => void;
  onConfirm: () => void;
}

export function ConfirmChange({ title, action, children, saving, destructive, onDismiss, onConfirm }: ConfirmChangeProps) {
  const t = useTranslations('common');

  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !saving) onDismiss(); }}>
      <AlertDialogContent aria-describedby={undefined} className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-3xl sm:rounded-3xl">
        <AlertDialogTitle className="break-words">{title}</AlertDialogTitle>
        {children}
        <AlertDialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={onDismiss}>{t('cancel')}</Button>
          <Button type="button" variant={destructive ? 'destructive' : 'default'} disabled={saving} onClick={onConfirm}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            {action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
