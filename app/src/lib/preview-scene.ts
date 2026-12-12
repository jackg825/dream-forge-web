import * as THREE from 'three';

export type PreviewCameraView = 'perspective' | 'front' | 'back' | 'left' | 'right' | 'top';
export type PreviewDisplayMode = 'textured' | 'clay' | 'wireframe';

/** Keep source transforms/materials intact; only the preview wrapper is normalized. */
export function createPreviewScene(
  geometry: THREE.BufferGeometry | null,
  group: THREE.Group | null,
  rotation?: THREE.Euler
) {
  const object = new THREE.Group();
  if (rotation) object.rotation.copy(rotation);
  if (group) {
    object.add(group.clone(true));
  } else if (geometry) {
    const vertexColors = geometry.hasAttribute('color');
    const material = new THREE.MeshStandardMaterial({
      color: vertexColors ? '#ffffff' : '#b8bec8',
      vertexColors,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    object.add(new THREE.Mesh(geometry, material));
  }

  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const clay = new THREE.MeshStandardMaterial({ color: '#b8bec8', roughness: 0.8, side: THREE.DoubleSide });
  const wireframe = new THREE.MeshBasicMaterial({ color: '#8793a6', wireframe: true });
  const materials = new Map<THREE.Material, THREE.Material>();

  // Object3D.clone() shares its source materials. Preserve material reuse within
  // this preview while keeping clipping and inspection changes out of the cache.
  function localMaterial(source: THREE.Material) {
    const cached = materials.get(source);
    if (cached) return cached;
    const local = group ? source.clone() : source;
    materials.set(source, local);
    return local;
  }
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.material = Array.isArray(child.material)
      ? child.material.map(localMaterial)
      : localMaterial(child.material);
    originals.set(child, child.material);
  });

  function dispose() {
    for (const material of materials.values()) material.dispose();
    clay.dispose();
    wireframe.dispose();
  }

  const bounds = new THREE.Box3().setFromObject(object);
  const size = bounds.getSize(new THREE.Vector3());
  const extent = Math.max(size.x, size.y, size.z);
  if (originals.size === 0 || !Number.isFinite(extent) || extent <= 0) {
    dispose();
    throw new Error('The file contains no visible mesh.');
  }

  const center = bounds.getCenter(new THREE.Vector3());
  const scale = 2 / extent;
  object.scale.setScalar(scale);
  object.position.copy(center.multiplyScalar(-scale));
  object.position.y += size.y * scale / 2 - 1;
  object.updateMatrixWorld(true);
  bounds.setFromObject(object);

  function setDisplay(mode: PreviewDisplayMode, plane: THREE.Plane | null) {
    const override = mode === 'textured' ? null : mode === 'wireframe' ? wireframe : clay;
    for (const [mesh, material] of originals) mesh.material = override ?? material;
    for (const material of override ? [override] : materials.values()) {
      const wasClipped = !!material.clippingPlanes?.length;
      material.clippingPlanes = plane ? [plane] : null;
      if (wasClipped !== !!plane) material.needsUpdate = true;
    }
  }

  return { object, bounds, setDisplay, dispose };
}

export function getPreviewClippingPlane(bounds: THREE.Box3, axis: 'x' | 'y' | 'z', position: number, inverted = false) {
  const direction = inverted ? 1 : -1;
  const normal = new THREE.Vector3(axis === 'x' ? direction : 0, axis === 'y' ? direction : 0, axis === 'z' ? direction : 0);
  const coordinate = THREE.MathUtils.lerp(bounds.min[axis], bounds.max[axis], THREE.MathUtils.clamp(position, 0, 100) / 100);
  return new THREE.Plane(normal, -direction * coordinate);
}

export function getPreviewCamera(bounds: THREE.Box3, view: PreviewCameraView, aspect: number, fov = 45) {
  const target = bounds.getCenter(new THREE.Vector3());
  const radius = bounds.getSize(new THREE.Vector3()).length() / 2;
  const verticalFov = THREE.MathUtils.degToRad(fov);
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * Math.max(aspect, 0.1));
  const distance = radius / Math.sin(Math.min(verticalFov, horizontalFov) / 2) * 1.25;
  const directions: Record<PreviewCameraView, [number, number, number]> = {
    perspective: [1, 0.65, 1], front: [0, 0, 1], back: [0, 0, -1],
    left: [-1, 0, 0], right: [1, 0, 0], top: [0, 1, 0],
  };
  return {
    target,
    position: new THREE.Vector3(...directions[view]).normalize().multiplyScalar(distance).add(target),
    up: new THREE.Vector3(0, view === 'top' ? 0 : 1, view === 'top' ? -1 : 0),
  };
}
