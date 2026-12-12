/**
 * Model Analysis Utilities
 *
 * Provides functions to analyze 3D geometry and extract
 * useful information like vertex count, face count, and dimensions.
 */

import * as THREE from 'three';

export interface ModelInfo {
  fileName: string;
  fileSize: number;
  vertexCount: number;
  faceCount: number;
  boundingBox: {
    width: number;
    height: number;
    depth: number;
  };
  center: THREE.Vector3;
}

/**
 * Analyze a BufferGeometry and extract model information
 */
function analyzeGeometry(
  geometry: THREE.BufferGeometry,
  fileName: string,
  fileSize: number
): ModelInfo {
  // Compute bounding box if not already computed
  if (!geometry.boundingBox) {
    geometry.computeBoundingBox();
  }

  const box = geometry.boundingBox!;
  const size = new THREE.Vector3();
  box.getSize(size);

  const center = new THREE.Vector3();
  box.getCenter(center);

  // Calculate vertex and face counts
  const positionAttribute = geometry.attributes.position;
  const vertexCount = positionAttribute ? positionAttribute.count : 0;

  // Face count depends on whether geometry is indexed
  let faceCount: number;
  if (geometry.index) {
    faceCount = geometry.index.count / 3;
  } else {
    faceCount = vertexCount / 3;
  }

  return {
    fileName,
    fileSize,
    vertexCount,
    faceCount: Math.floor(faceCount),
    boundingBox: {
      width: size.x,
      height: size.y,
      depth: size.z,
    },
    center,
  };
}

/**
 * Analyze a THREE.Group (e.g., from GLTF) and extract model information
 */
function analyzeGroup(
  group: THREE.Group,
  fileName: string,
  fileSize: number
): ModelInfo {
  let totalVertices = 0;
  let totalFaces = 0;

  // Traverse all meshes in the group
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const geometry = child.geometry;
      if (geometry.attributes.position) {
        totalVertices += geometry.attributes.position.count;
      }
      if (geometry.index) {
        totalFaces += geometry.index.count / 3;
      } else if (geometry.attributes.position) {
        totalFaces += geometry.attributes.position.count / 3;
      }
    }
  });

  // Compute overall bounding box
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  box.getSize(size);

  const center = new THREE.Vector3();
  box.getCenter(center);

  return {
    fileName,
    fileSize,
    vertexCount: totalVertices,
    faceCount: Math.floor(totalFaces),
    boundingBox: {
      width: size.x,
      height: size.y,
      depth: size.z,
    },
    center,
  };
}

export interface LoadedModel {
  geometry: THREE.BufferGeometry | null;
  group: THREE.Group | null;
  info: ModelInfo;
  dispose: () => void;
}

function disposeModel(geometry: THREE.BufferGeometry | null, group: THREE.Group | null) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  if (geometry) geometries.add(geometry);
  group?.traverse((child) => {
    if (!(child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Points)) return;
    geometries.add(child.geometry);
    for (const material of [child.material].flat()) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value);
    }
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
}

export async function readLocalModel(file: File): Promise<LoadedModel> {
  const name = file.name.toLowerCase();
  let geometry: THREE.BufferGeometry | null = null;
  let group: THREE.Group | null = null;
  const dispose = () => disposeModel(geometry, group);
  try {
    if (name.endsWith('.stl')) {
      const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js');
      geometry = new STLLoader().parse(await file.arrayBuffer());
    } else if (name.endsWith('.obj')) {
      const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
      group = new OBJLoader().parse(await file.text());
    } else {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      // Both GLTF and GLB may reference external textures or buffers. Embedded
      // images are read via blob URLs that Three.js creates during parsing.
      const manager = new THREE.LoadingManager();
      manager.setURLModifier((url) => {
        if (!/^(blob:|data:)/i.test(url)) throw new Error('External resource');
        return url;
      });
      const loader = new GLTFLoader(manager);
      // GLTFLoader tolerates missing images. Reject external references before
      // parsing to avoid silently presenting an untextured model.
      loader.register(({ json }) => ({
        name: 'LocalResources',
        beforeRoot: async () => {
          const resources = [...(json.buffers ?? []), ...(json.images ?? [])];
          if (resources.some(({ uri }) => uri && !/^data:/i.test(uri))) {
            throw new Error('External resource');
          }
        },
      }));
      const gltf = await loader.parseAsync(await file.arrayBuffer(), '');
      group = gltf.scene;
    }

    const info = group
      ? analyzeGroup(group, file.name, file.size)
      : analyzeGeometry(geometry!, file.name, file.size);
    const { width, height, depth } = info.boundingBox;
    const extent = Math.max(width, height, depth);
    if (!info.faceCount || !Number.isFinite(extent) || extent <= 0) {
      throw new Error('Empty model');
    }
    return { geometry, group, info, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
