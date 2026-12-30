import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const templateCache = new Map<string, Promise<THREE.Group | null>>();

/**
 * Clean GLTFLoader hook so external `.glb` 3D models dropped into `public/models/`
 * (e.g. `public/models/drilling_rig.glb`, `public/models/core_truck.glb`)
 * can seamlessly override any procedural Three.js mesh at runtime.
 */
export function loadOptionalGltf(modelKey: string): Promise<THREE.Group | null> {
  const cached = templateCache.get(modelKey);
  if (cached) {
    return cached.then((tpl) => (tpl ? tpl.clone(true) : null));
  }

  const url = `./models/${modelKey}.glb`;
  const promise = new Promise<THREE.Group | null>((resolve) => {
    // Check with HEAD first to avoid noisy 404 parse errors when using procedural defaults
    if (typeof fetch === 'undefined') {
      resolve(null);
      return;
    }

    fetch(url, { method: 'HEAD' })
      .then((res) => {
        const ct = res.headers.get('content-type') ?? '';
        if (!res.ok || ct.includes('text/html')) {
          resolve(null);
          return;
        }
        loader.load(
          url,
          (gltf) => {
            const scene = gltf.scene;
            scene.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const mesh = obj as THREE.Mesh;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
              }
            });
            resolve(scene);
          },
          undefined,
          () => resolve(null),
        );
      })
      .catch(() => resolve(null));
  });

  templateCache.set(modelKey, promise);
  return promise.then((tpl) => (tpl ? tpl.clone(true) : null));
}

/**
 * Attempts to swap a procedural mesh group's children with an external `.glb` model
 * from `public/models/<modelKey>.glb` if one exists. Preserves userData and transforms.
 */
export function attachOptionalGltfOverride(
  container: THREE.Group,
  modelKey: string,
  scale = 1,
): void {
  void loadOptionalGltf(modelKey).then((customModel) => {
    if (!customModel) return;
    customModel.scale.setScalar(scale);
    customModel.userData = { ...container.userData };
    customModel.traverse((child) => {
      if (container.userData.interactTarget) {
        child.userData.interactTarget = container.userData.interactTarget;
      }
    });
    container.clear();
    container.add(customModel);
  });
}
