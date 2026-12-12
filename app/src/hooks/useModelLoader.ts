'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import type { LoadedModel } from '@/lib/modelAnalysis';

export const ACCEPTED_EXTENSIONS = '.stl,.obj,.glb,.gltf';

export function useModelLoader() {
  const t = useTranslations('preview');
  const [loading, setLoading] = useState(false);
  const [model, setModel] = useState<LoadedModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  useEffect(() => () => { requestId.current += 1; }, []);
  useEffect(() => () => model?.dispose(), [model]);

  const loadFile = useCallback(async (file: File) => {
    const attempt = ++requestId.current;
    setError(null);
    const supported = ACCEPTED_EXTENSIONS.split(',').some((ext) => file.name.toLowerCase().endsWith(ext));
    if (!supported || file.size > 100 * 1024 * 1024) {
      setError(t(!supported ? 'unsupportedFormat' : 'fileTooLarge'));
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      // Defer Three.js and format loaders until the first valid selection.
      const { readLocalModel } = await import('@/lib/modelAnalysis');
      if (attempt !== requestId.current) return;
      const loaded = await readLocalModel(file);
      if (attempt !== requestId.current) {
        loaded.dispose();
        return;
      }
      setModel(loaded);
      return true;
    } catch (err) {
      if (attempt !== requestId.current) return;
      console.error('Model loading failed:', err);
      setError(t('invalidModel'));
    } finally {
      if (attempt === requestId.current) setLoading(false);
    }
  }, [t]);

  return { model, loading, error, loadFile };
}
