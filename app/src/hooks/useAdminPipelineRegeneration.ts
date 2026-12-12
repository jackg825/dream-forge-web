'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import type { AdminPipeline, ModelProvider, PipelineMeshAngle } from '@/types';

export type PreviewAction =
  | { kind: 'image'; angle: PipelineMeshAngle; hint: string }
  | { kind: 'mesh'; provider: ModelProvider }
  | { kind: 'confirm' | 'reject'; angle?: PipelineMeshAngle; expectedStoragePath: string };

async function submitPreview(pipelineId: string, action: PreviewAction) {
  const request = async (name: string, fields: Record<string, string>) => {
    if (!functions) throw new Error('Firebase not initialized');
    const call = httpsCallable<Record<string, string>, { success: boolean }>(
      functions, name, { timeout: 185_000 }
    );
    const { data } = await call({ pipelineId, ...fields });
    if (!data.success) throw new Error('Preview operation failed');
  };

  switch (action.kind) {
    case 'image':
      return request('adminRegeneratePipelineImage', {
        viewType: 'mesh', angle: action.angle, ...(action.hint && { hint: action.hint }),
      });
    case 'mesh':
      return request('adminStartPipelineMesh', { provider: action.provider });
    case 'confirm':
    case 'reject':
      return request(action.kind === 'confirm' ? 'adminConfirmPreview' : 'adminRejectPreview', {
        targetField: action.angle ? 'meshImages' : 'mesh',
        ...(action.angle && { angle: action.angle }),
        expectedStoragePath: action.expectedStoragePath,
      });
  }
}

export function useAdminPipelineRegeneration(pipeline: AdminPipeline, refresh: () => void) {
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const { id, adminPreview } = pipeline;
  const processing = adminPreview?.taskStatus === 'pending' || adminPreview?.taskStatus === 'processing';

  // The list owns the signed preview URLs. Refresh the current page after a
  // mutation instead of maintaining a second, mutable copy in the dialog.
  const submit = async (action: PreviewAction) => {
    if (inFlight.current || processing || failed) return;
    inFlight.current = true;
    setSubmitting(true);
    try {
      await submitPreview(id, action);
      refresh();
    } catch (error) {
      console.error('Admin preview request failed', error);
      setFailed(true);
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const reload = useCallback(() => {
    setFailed(false);
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!processing || failed) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;

    async function checkStatus() {
      try {
        if (!functions) throw new Error('Firebase not initialized');
        const check = httpsCallable<{ pipelineId: string }, { success: boolean; status: string }>(
          functions, 'adminCheckPreviewStatus'
        );
        const { data } = await check({ pipelineId: id });
        if (disposed) return;
        if (!data.success) throw new Error('Preview check failed');
        if (data.status === 'pending' || data.status === 'processing') {
          timer = setTimeout(checkStatus, 5000);
        } else {
          refresh();
        }
      } catch (error) {
        if (disposed) return;
        console.error('Unable to check admin preview', error);
        setFailed(true);
      }
    }

    timer = setTimeout(checkStatus, 5000);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [id, adminPreview?.taskId, processing, failed, refresh]);

  return { submitting, failed, processing, submit, reload };
}
