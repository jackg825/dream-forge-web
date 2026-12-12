'use client';

import { useState, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { ACCEPTED_EXTENSIONS } from '@/hooks/useModelLoader';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Box, FolderOpen } from 'lucide-react';

export function FileDropZone({ onFileSelect }: { onFileSelect: (file: File) => void }) {
  const t = useTranslations('preview.dropZone');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <button
        type="button"
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          const file = event.dataTransfer.files[0];
          if (file) onFileSelect(file);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          'group flex min-h-80 w-full cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-foreground/20 bg-card px-4 py-10 text-center transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:min-h-110 [&>*]:pointer-events-none',
          isDragging && 'border-primary bg-primary/5'
        )}
      >
        <span className="mb-8 flex size-24 items-center justify-center rounded-3xl bg-primary/10 text-primary">
          <Box className="size-12" strokeWidth={1.3} />
        </span>
        <span className={buttonVariants({ size: 'lg' })}>
          <FolderOpen />
          {t('clickToUpload')}
        </span>
        <span className="mt-3 text-sm">{t('orDragDrop')}</span>
        <span className="mt-6 text-sm text-muted-foreground">{t('supportedFormats')}</span>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_EXTENSIONS}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFileSelect(file);
          event.target.value = '';
        }}
        className="hidden"
      />
    </>
  );
}
