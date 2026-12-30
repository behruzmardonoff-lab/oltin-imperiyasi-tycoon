import * as THREE from 'three';
import { HUB_POSITIONS, tagInteractive } from '../worldLayout';
import { attachOptionalGltfOverride } from '../modelLoader';

/**
 * City Hub 3: Kontora HQ 3D Building
 * - Multi-story sandstone/slate & gold-trimmed corporate headquarters
 * - Reflective glass office windows
 * - Rooftop solar panel array
 * - Slowly rotating 3D satellite dish on the roof
 */
export class Kontora3D {
  public readonly group: THREE.Group;
  private readonly modelContainer: THREE.Group;
  private readonly satelliteDishPivot: THREE.Group;

  constructor() {
    this.group = new THREE.Group();
    this.group.position.copy(HUB_POSITIONS.kontora);
    this.modelContainer = new THREE.Group();
    this.group.add(this.modelContainer);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.68, flatShading: true });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, flatShading: true });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.65, roughness: 0.3, flatShading: true });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      metalness: 0.6,
      roughness: 0.12,
      emissive: 0x0369a1,
      emissiveIntensity: 0.18,
    });
    const solarMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.7, roughness: 0.22 });

    // Ground Floor Base Block
    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.6, 6.2), wallMat);
    floor1.position.set(0, 1.45, 0);
    floor1.castShadow = true;
    floor1.receiveShadow = true;
    this.modelContainer.add(floor1);

    // Golden Horizontal Belt Trim
    const belt = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.28, 6.5), goldMat);
    belt.position.set(0, 2.8, 0);
    this.modelContainer.add(belt);

    // Upper Executive Tower Floor
    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.5, 4.8), slateMat);
    floor2.position.set(-0.4, 4.15, -0.3);
    floor2.castShadow = true;
    floor2.receiveShadow = true;
    this.modelContainer.add(floor2);

    // Crown Rim
    const crown = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.32, 5.2), goldMat);
    crown.position.set(-0.4, 5.5, -0.3);
    crown.castShadow = true;
    this.modelContainer.add(crown);

    // Windows — Floor 1 & Floor 2
    for (const wx of [-2.6, -0.85, 0.85, 2.6]) {
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 0.12), glassMat);
      w1.position.set(wx, 1.55, 3.12);
      this.modelContainer.add(w1);
    }
    for (const wx of [-2.4, -0.4, 1.6]) {
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 0.12), glassMat);
      w2.position.set(wx, 4.2, 2.12);
      this.modelContainer.add(w2);
    }

    // Rooftop Solar Panels
    for (const sx of [-2.1, -0.3]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 1.9), solarMat);
      panel.position.set(sx, 5.95, -0.5);
      panel.rotation.x = 0.25;
      panel.castShadow = true;
      this.modelContainer.add(panel);
    }

    // Slowly Rotating 3D Satellite Dish on the Roof
    const dishBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.7, 6), slateMat);
    dishBase.position.set(1.85, 5.95, -0.2);
    this.modelContainer.add(dishBase);

    this.satelliteDishPivot = new THREE.Group();
    this.satelliteDishPivot.position.set(1.85, 6.45, -0.2);
    this.modelContainer.add(this.satelliteDishPivot);

    const dishMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.3, flatShading: true });
    const dishParaboloid = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.18, 0.36, 10), dishMat);
    dishParaboloid.rotation.x = 0.85;
    dishParaboloid.castShadow = true;
    this.satelliteDishPivot.add(dishParaboloid);

    const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 6), goldMat);
    feedHorn.position.set(0, 0.35, 0.38);
    feedHorn.rotation.x = 0.85;
    this.satelliteDishPivot.add(feedHorn);

    tagInteractive(this.group, { kind: 'kontora' });
    attachOptionalGltfOverride(this.modelContainer, 'kontora_hq', 1);
  }

  public update(dt: number): void {
    this.satelliteDishPivot.rotation.y += dt * 0.65;
  }
}
