'use client';

import { useLayoutEffect, useRef } from 'react';
import type * as THREE from 'three';
import { createPreviewScene, getPreviewClippingPlane, type PreviewDisplayMode } from '@/lib/preview-scene';

// Attach and release only committed previews. The loader owns the source
// geometry and textures, including when React replays layout effects.
export function usePreviewScene(
  geometry: THREE.BufferGeometry | null,
  group: THREE.Group | null,
  mode: PreviewDisplayMode,
  options: {
    rotation?: THREE.Euler;
    clippingAxis?: 'x' | 'y' | 'z';
    clippingPosition?: number;
    clippingInverted?: boolean;
  },
) {
  const { rotation, clippingAxis, clippingPosition = 50, clippingInverted } = options;
  const root = useRef<THREE.Group>(null);
  const scene = useRef<ReturnType<typeof createPreviewScene> | null>(null);

  useLayoutEffect(() => {
    const parent = root.current;
    if (!parent) return;
    const preview = createPreviewScene(geometry, group, rotation);
    parent.add(preview.object);
    scene.current = preview;
    return () => {
      parent.remove(preview.object);
      preview.dispose();
      scene.current = null;
    };
  }, [geometry, group, rotation]);

  useLayoutEffect(() => {
    const preview = scene.current;
    if (!preview) return;
    const plane = clippingAxis
      ? getPreviewClippingPlane(preview.bounds, clippingAxis, clippingPosition, clippingInverted)
      : null;
    preview.setDisplay(mode, plane);
  }, [geometry, group, rotation, mode, clippingAxis, clippingPosition, clippingInverted]);

  return { root, scene };
}
