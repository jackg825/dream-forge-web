import type { PipelineStatus } from '@/types';

export type ProjectFilter = 'all' | 'pending' | 'processing' | 'completed' | 'failed';

export const projectStages = {
  draft: { label: 'draft', filter: 'pending' },
  'images-ready': { label: 'imagesReady', filter: 'pending' },
  'mesh-ready': { label: 'meshReady', filter: 'pending' },
  'batch-queued': { label: 'batchQueued', filter: 'processing' },
  'batch-processing': { label: 'batchProcessing', filter: 'processing' },
  'generating-images': { label: 'generatingImages', filter: 'processing' },
  'generating-mesh': { label: 'generatingMesh', filter: 'processing' },
  'generating-texture': { label: 'generatingTexture', filter: 'processing' },
  completed: { label: 'completed', filter: 'completed' },
  failed: { label: 'failed', filter: 'failed' },
} as const satisfies Record<PipelineStatus, { label: string; filter: Exclude<ProjectFilter, 'all'> }>;
