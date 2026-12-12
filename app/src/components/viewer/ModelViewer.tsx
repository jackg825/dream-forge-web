'use client';

import { Suspense, useRef, useEffect, useMemo, forwardRef, useImperativeHandle } from 'react';
import type { ElementRef } from 'react';
import { Canvas, useThree, useLoader } from '@react-three/fiber';
import { OrbitControls, useGLTF, Grid, GizmoHelper, GizmoViewport } from '@react-three/drei';
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import type { ViewMode } from '@/types';
import type { LightingState } from '@/types/lighting';
import { SceneLighting } from './SceneLighting';
import { createPreviewScene } from '@/lib/preview-scene';

export interface ModelRotation {
  x: number;
  y: number;
  z: number;
}

export interface ModelViewerRef {
  takeScreenshot: () => string | null;
  resetCamera: () => void;
}

interface ModelViewerProps {
  modelUrl: string;           // Primary model URL (Firebase Storage signed URL)
  viewMode?: ViewMode;        // clay | textured | wireframe
  backgroundColor?: string;
  rotation?: ModelRotation;   // User rotation override (degrees)
  autoOrient?: boolean;       // Apply the default three-quarter view
  showGrid?: boolean;         // Show reference grid
  showAxes?: boolean;         // Show XYZ axes gizmo
  autoRotate?: boolean;       // Auto rotate model
  lighting?: LightingState;   // Controllable lighting state (optional)
  cameraDistance?: number;    // Initial camera distance from model (default: 5)
  cameraTargetY?: number;     // Camera target Y position to shift model vertically (default: 0)
}

type ModelProps = Pick<ModelViewerProps, 'viewMode' | 'rotation' | 'autoOrient'>;
type SourceProps = ModelProps & { url: string };

function GLBModel({ url, ...props }: SourceProps) {
  const { scene } = useGLTF(url);
  return <LoadedModel group={scene} {...props} />;
}

function FBXModel({ url, ...props }: SourceProps) {
  const group = useLoader(FBXLoader, url);
  return <LoadedModel group={group} {...props} />;
}

function STLModel({ url, ...props }: SourceProps) {
  const geometry = useLoader(STLLoader, url);
  return <LoadedModel geometry={geometry} {...props} />;
}

function LoadedModel({
  group, geometry, rotation, autoOrient, viewMode = 'clay',
}: ModelProps & { group?: THREE.Group; geometry?: THREE.BufferGeometry }) {
  const { x = 0, y = 0, z = 0 } = rotation ?? {};
  const preview = useMemo(() => {
    // Generated files retain the studio's 30° presentation angle. Apply it
    // once to the wrapper so switching modes never rotates the source again.
    const pose = new THREE.Euler(
      THREE.MathUtils.degToRad(x),
      THREE.MathUtils.degToRad(y + (autoOrient ? 30 : 0)),
      THREE.MathUtils.degToRad(z),
    );
    return createPreviewScene(geometry ?? null, group ?? null, pose);
  }, [geometry, group, autoOrient, x, y, z]);

  useEffect(() => () => preview.dispose(), [preview]);
  useEffect(() => preview.setDisplay(viewMode, null), [preview, viewMode]);

  // The generated viewer places its ground plane at -1.5 instead of -1.
  return (
    <group scale={1.5}>
      <primitive object={preview.object} dispose={null} />
    </group>
  );
}

/**
 * Loading spinner for Suspense fallback
 */
function LoadingSpinner() {
  return (
    <mesh>
      <boxGeometry args={[0.5, 0.5, 0.5]} />
      <meshStandardMaterial color="#6366f1" wireframe />
    </mesh>
  );
}

/**
 * Camera setup component
 */
function CameraSetup({ distance = 5, targetY = 0 }: { distance?: number; targetY?: number }) {
  const { camera } = useThree();

  useEffect(() => {
    // Position camera in front of model, height scales with distance
    const cameraHeight = distance * 0.3; // Scale height proportionally
    camera.position.set(0, cameraHeight, distance);
    camera.lookAt(0, targetY, 0);
  }, [camera, distance, targetY]);

  return null;
}

/**
 * Camera controls component with reset capability
 */
function CameraControls({
  autoRotate,
  onResetRef,
  distance = 5,
  targetY = 0,
}: {
  autoRotate: boolean;
  onResetRef: React.MutableRefObject<(() => void) | null>;
  distance?: number;
  targetY?: number;
}) {
  const controlsRef = useRef<ElementRef<typeof OrbitControls>>(null);
  const { camera } = useThree();

  // Set initial target on mount
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.target.set(0, targetY, 0);
      controlsRef.current.update();
    }
  }, [targetY]);

  useEffect(() => {
    onResetRef.current = () => {
      if (controlsRef.current) {
        // Reset to front view position, height scales with distance
        const cameraHeight = distance * 0.3;
        camera.position.set(0, cameraHeight, distance);
        controlsRef.current.target.set(0, targetY, 0);
        controlsRef.current.update();
      }
    };
  }, [camera, onResetRef, distance, targetY]);

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={true}
      enableZoom={true}
      enableRotate={true}
      minDistance={2}
      maxDistance={20}
      rotateSpeed={0.5}
      enableDamping={true}
      dampingFactor={0.05}
      autoRotate={autoRotate}
      autoRotateSpeed={2}
      makeDefault
    />
  );
}

/**
 * 3D Model Viewer Component
 *
 * Features:
 * - STL and GLB model loading with Suspense
 * - View modes: clay (solid), textured (PBR), wireframe
 * - OrbitControls for rotation/zoom/pan
 * - Studio lighting setup
 * - Configurable background color
 * - Reference grid and axes gizmo
 * - Auto rotate option
 * - Screenshot capability
 *
 * IMPORTANT: modelUrl must be a Firebase Storage signed URL.
 * Do not pass external CDN URLs (e.g., Meshy CDN) as they have CORS restrictions.
 */
export const ModelViewer = forwardRef<ModelViewerRef, ModelViewerProps>(
  function ModelViewer(
    {
      modelUrl,
      viewMode = 'clay',
      backgroundColor = '#f3f4f6',
      rotation,
      autoOrient = true,
      showGrid = false,
      showAxes = false,
      autoRotate = false,
      lighting,
      cameraDistance = 5,
      cameraTargetY = 0,
    },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const resetCameraRef = useRef<(() => void) | null>(null);

    // Expose screenshot and reset methods via ref
    useImperativeHandle(ref, () => ({
      takeScreenshot: () => {
        if (canvasRef.current) {
          return canvasRef.current.toDataURL('image/png');
        }
        return null;
      },
      resetCamera: () => {
        resetCameraRef.current?.();
      },
    }));

    const fileName = modelUrl.split(/[?#]/, 1)[0].toLowerCase();
    const Model = fileName.endsWith('.fbx') ? FBXModel : fileName.endsWith('.stl') ? STLModel : GLBModel;

    return (
      <div className="w-full h-full rounded-lg overflow-hidden">
        <Canvas
          ref={canvasRef}
          shadows
          gl={{ antialias: true, preserveDrawingBuffer: true }}
        >
          <color attach="background" args={[backgroundColor]} />
          <CameraSetup distance={cameraDistance} targetY={cameraTargetY} />

          {/* Lighting - use SceneLighting if provided, otherwise defaults */}
          <SceneLighting lighting={lighting} />

          {/* Model - use GLB, FBX, or STL based on file extension */}
          <Suspense fallback={<LoadingSpinner />}>
            <Model url={modelUrl} viewMode={viewMode} autoOrient={autoOrient} rotation={rotation} />
          </Suspense>

          {/* Controls */}
          <CameraControls autoRotate={autoRotate} onResetRef={resetCameraRef} distance={cameraDistance} targetY={cameraTargetY} />

          {/* Reference Grid */}
          {showGrid && (
            <Grid
              position={[0, -1.5, 0]}
              args={[10, 10]}
              cellSize={0.5}
              cellThickness={0.5}
              cellColor="#6b7280"
              sectionSize={2}
              sectionThickness={1}
              sectionColor="#4b5563"
              fadeDistance={15}
              fadeStrength={1}
              followCamera={false}
              infiniteGrid={false}
            />
          )}

          {/* Axes Gizmo */}
          {showAxes && (
            <GizmoHelper alignment="top-right" margin={[80, 80]}>
              <GizmoViewport
                axisColors={['#ef4444', '#22c55e', '#3b82f6']}
                labelColor="white"
              />
            </GizmoHelper>
          )}

          {/* Ground plane for shadows (only when grid is off) */}
          {!showGrid && (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.5, 0]} receiveShadow>
              <planeGeometry args={[10, 10]} />
              <shadowMaterial opacity={0.2} />
            </mesh>
          )}
        </Canvas>
      </div>
    );
  }
);
