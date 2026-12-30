import * as THREE from 'three';
import type { TruckCargoType } from '@/core';
import { attachOptionalGltfOverride } from '../modelLoader';

interface DustPuff {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  vel: THREE.Vector3;
}

/**
 * 3D Yellow Utility Core Truck with:
 * - Cab, tinted windshield, headlights, wooden flatbed
 * - 4 rotating wheels
 * - Wooden core boxes or golden sample envelopes visible in flatbed
 * - Follows 3D CatmullRomCurve3 road paths with smooth steering and trailing 3D dust puffs
 */
export class CoreTruck3D {
  public readonly group: THREE.Group;
  private readonly bodyGroup: THREE.Group;
  private readonly wheels: THREE.Mesh[] = [];
  private readonly coreBoxesGroup: THREE.Group;
  private readonly envelopesGroup: THREE.Group;
  private readonly dustPool: DustPuff[] = [];
  private readonly worldDustParent: THREE.Group;

  private dustTimer = 0;
  private lastPos = new THREE.Vector3();
  private bouncePhase = Math.random() * 10;

  constructor(worldDustParent: THREE.Group) {
    this.worldDustParent = worldDustParent;
    this.group = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.42,
      metalness: 0.2,
      flatShading: true,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85,
      flatShading: true,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.15,
      metalness: 0.5,
    });
    const bedMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.8,
      flatShading: true,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.88,
      flatShading: true,
    });
    const goldEnvMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.25,
      roughness: 0.4,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 0.8,
    });

    // Chassis + Flatbed (truck faces +Z)
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 2.6), darkMat);
    chassis.position.set(0, 0.36, 0);
    chassis.castShadow = true;
    this.bodyGroup.add(chassis);

    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 1.55), bedMat);
    bedFloor.position.set(0, 0.55, -0.45);
    bedFloor.castShadow = true;
    this.bodyGroup.add(bedFloor);

    // Side rails on flatbed
    for (const sx of [-0.58, 0.58]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 1.55), yellowMat);
      rail.position.set(sx, 0.72, -0.45);
      rail.castShadow = true;
      this.bodyGroup.add(rail);
    }

    // Cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.82, 0.92), yellowMat);
    cab.position.set(0, 0.88, 0.76);
    cab.castShadow = true;
    this.bodyGroup.add(cab);

    // Hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.48, 0.45), yellowMat);
    hood.position.set(0, 0.68, 1.32);
    hood.castShadow = true;
    this.bodyGroup.add(hood);

    // Windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.4, 0.06), glassMat);
    windshield.position.set(0, 1.0, 1.23);
    this.bodyGroup.add(windshield);

    // Headlights
    for (const hx of [-0.38, 0.38]) {
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), headlightMat);
      light.position.set(hx, 0.66, 1.56);
      this.bodyGroup.add(light);
    }

    // 4 Rotating Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.24, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelOffsets: Array<[number, number]> = [
      [-0.64, 0.85],
      [0.64, 0.85],
      [-0.64, -0.78],
      [0.64, -0.78],
    ];
    for (const [wx, wz] of wheelOffsets) {
      const wheel = new THREE.Mesh(wheelGeo, darkMat);
      wheel.position.set(wx, 0.3, wz);
      wheel.castShadow = true;
      this.group.add(wheel);
      this.wheels.push(wheel);
    }

    // Cargo A: Stacked Wooden Core Boxes in flatbed
    this.coreBoxesGroup = new THREE.Group();
    const boxOffsets: Array<[number, number, number]> = [
      [-0.26, 0.74, -0.25],
      [0.26, 0.74, -0.25],
      [-0.26, 0.74, -0.82],
      [0.26, 0.74, -0.82],
      [0, 0.96, -0.52],
    ];
    for (const [bx, by, bz] of boxOffsets) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.52), woodMat);
      box.position.set(bx, by, bz);
      box.castShadow = true;
      this.coreBoxesGroup.add(box);
    }
    this.bodyGroup.add(this.coreBoxesGroup);

    // Cargo B: Golden Assay Sample Envelopes Crate
    this.envelopesGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const env = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.36), goldEnvMat);
      env.position.set(i % 2 === 0 ? -0.24 : 0.24, 0.76, i < 2 ? -0.25 : -0.75);
      env.castShadow = true;
      this.envelopesGroup.add(env);
    }
    this.envelopesGroup.visible = false;
    this.bodyGroup.add(this.envelopesGroup);

    // Trailing 3D dust puff pool (added to world space so dust trails behind!)
    const dustGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const dustMat = new THREE.MeshStandardMaterial({
      color: 0xe6c999,
      roughness: 1,
      transparent: true,
      opacity: 0.65,
      flatShading: true,
    });
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(dustGeo, dustMat.clone());
      mesh.visible = false;
      this.worldDustParent.add(mesh);
      this.dustPool.push({
        mesh,
        life: 0,
        maxLife: 0.8,
        vel: new THREE.Vector3(),
      });
    }

    attachOptionalGltfOverride(this.bodyGroup, 'core_truck', 1);
  }

  /**
   * Places and steers the truck along a 3D CatmullRomCurve3 path.
   */
  public updateOnCurve(
    curve: THREE.CatmullRomCurve3,
    tRaw: number,
    returning: boolean,
    cargoType: TruckCargoType,
    dt: number,
    isMoving: boolean,
  ): void {
    const t = THREE.MathUtils.clamp(returning ? 1 - tRaw : tRaw, 0.001, 0.999);
    const pos = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    if (returning) tangent.negate();

    this.group.position.copy(pos);
    this.group.position.y += 0.06;

    const lookTarget = pos.clone().add(tangent);
    this.group.lookAt(lookTarget.x, this.group.position.y, lookTarget.z);

    // Cargo visibility
    this.coreBoxesGroup.visible = cargoType === 'raw_cores';
    this.envelopesGroup.visible = cargoType === 'envelopes';

    // Wheel rotation & subtle suspension bounce
    const movedDist = this.lastPos.distanceTo(pos);
    this.lastPos.copy(pos);

    if (isMoving) {
      const spin = Math.max(dt * 8, movedDist * 3.5);
      for (const w of this.wheels) {
        w.rotation.x += spin;
      }
      this.bouncePhase += dt * 14;
      this.bodyGroup.position.y = Math.sin(this.bouncePhase) * 0.03;

      // Spawn trailing 3D dust puffs behind rear wheels
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.14;
        const slot = this.dustPool.find((d) => d.life <= 0);
        if (slot) {
          slot.life = 0.65;
          slot.maxLife = 0.65;
          const rear = pos.clone().addScaledVector(tangent, -1.25);
          slot.mesh.position.set(
            rear.x + (Math.random() - 0.5) * 0.5,
            rear.y + 0.25,
            rear.z + (Math.random() - 0.5) * 0.5,
          );
          slot.vel.set((Math.random() - 0.5) * 0.4, 0.8 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4);
          slot.mesh.visible = true;
        }
      }
    } else {
      this.bodyGroup.position.y = 0;
    }

    this.updateDust(dt);
  }

  public updateDust(dt: number): void {
    for (const d of this.dustPool) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }
      const p = 1 - d.life / d.maxLife;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.scale.setScalar(0.5 + p * 1.4);
      const mat = d.mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = (1 - p) * 0.55;
    }
  }
}
