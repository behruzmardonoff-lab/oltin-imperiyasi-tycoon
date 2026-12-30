import * as THREE from 'three';
import { attachOptionalGltfOverride } from '../modelLoader';

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

/**
 * Yellow tracked 3D Drilling Rig with:
 * - Dual heavy rubber/steel crawler tracks
 * - Yellow chassis, engine housing, operator cab
 * - Tall vertical steel truss mast
 * - Continuously spinning & plunging drill rod / kelly bar
 * - 3D rock & golden ore particle bursts while actively drilling
 */
export class DrillingRig3D {
  public readonly group: THREE.Group;
  private readonly modelContainer: THREE.Group;
  private readonly drillHead: THREE.Group;
  private readonly drillRod: THREE.Mesh;
  private readonly beaconLight: THREE.Mesh;
  private readonly particles: BurstParticle[] = [];
  private readonly particleGroup: THREE.Group;

  private drillPhase = 0;
  private spawnTimer = 0;

  constructor() {
    this.group = new THREE.Group();
    this.modelContainer = new THREE.Group();
    this.particleGroup = new THREE.Group();
    this.group.add(this.modelContainer, this.particleGroup);

    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.45,
      metalness: 0.25,
      flatShading: true,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.7,
      metalness: 0.5,
      flatShading: true,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.35,
      metalness: 0.75,
      flatShading: true,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.15,
      metalness: 0.5,
      transparent: true,
      opacity: 0.8,
    });

    // Left & Right Crawler Tracks
    for (const side of [-1, 1]) {
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 2.7), darkMetalMat);
      track.position.set(side * 0.92, 0.28, 0);
      track.castShadow = true;
      track.receiveShadow = true;
      this.modelContainer.add(track);
    }

    // Main Yellow Chassis Deck
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 2.4), yellowMat);
    chassis.position.set(0, 0.78, 0.05);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.modelContainer.add(chassis);

    // Operator Cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 1.0), yellowMat);
    cab.position.set(-0.32, 1.45, -0.35);
    cab.castShadow = true;
    this.modelContainer.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.45, 0.06), glassMat);
    windshield.position.set(-0.32, 1.52, 0.16);
    this.modelContainer.add(windshield);

    // Engine Exhaust Stack
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.1, 6), darkMetalMat);
    exhaust.position.set(0.55, 1.5, -0.75);
    exhaust.castShadow = true;
    this.modelContainer.add(exhaust);

    // Vertical Steel Truss Mast (4 corner rails + cross braces)
    const mastZ = 1.05;
    const mastHeight = 4.6;
    const railOffsets = [
      [-0.3, -0.25],
      [0.3, -0.25],
      [-0.3, 0.25],
      [0.3, 0.25],
    ];
    for (const [rx, rz] of railOffsets) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, mastHeight, 0.1), steelMat);
      rail.position.set(rx, mastHeight * 0.5 + 0.35, mastZ + rz);
      rail.castShadow = true;
      this.modelContainer.add(rail);
    }
    for (let y = 1.0; y <= 4.6; y += 0.9) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.58), yellowMat);
      brace.position.set(0, y, mastZ);
      this.modelContainer.add(brace);
    }

    // Top Pulley Crown + Status Beacon
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.3, 0.72), yellowMat);
    crown.position.set(0, mastHeight + 0.45, mastZ);
    crown.castShadow = true;
    this.modelContainer.add(crown);

    this.beaconLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.4,
      }),
    );
    this.beaconLight.position.set(0, mastHeight + 0.75, mastZ);
    this.modelContainer.add(this.beaconLight);

    // Sliding Drill Head Carriage + Spinning Drill Rod
    this.drillHead = new THREE.Group();
    this.drillHead.position.set(0, 2.2, mastZ);
    const gearbox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.52), darkMetalMat);
    gearbox.castShadow = true;
    this.drillHead.add(gearbox);

    this.drillRod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 3.2, 6), steelMat);
    this.drillRod.position.y = -1.5;
    this.drillRod.castShadow = true;
    this.drillHead.add(this.drillRod);

    // Spiral auger collar on drill rod
    const bit = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.4, 6),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.25 }),
    );
    bit.rotation.x = Math.PI;
    bit.position.y = -3.1;
    this.drillHead.add(bit);

    this.modelContainer.add(this.drillHead);

    // Pre-allocate small pool of 3D rock & gold burst particles
    const rockGeo = new THREE.DodecahedronGeometry(0.13, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x92623a, flatShading: true });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      metalness: 0.75,
      roughness: 0.2,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
    });

    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(rockGeo, i % 3 === 0 ? goldMat : rockMat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.7,
      });
    }

    // Allow external public/models/drilling_rig.glb override if provided
    attachOptionalGltfOverride(this.modelContainer, 'drilling_rig', 1);
  }

  public update(dt: number, isDrilling: boolean): void {
    const beaconMat = this.beaconLight.material as THREE.MeshStandardMaterial;

    if (isDrilling) {
      this.drillPhase += dt * 11;
      // Continuously spinning & plunging drill rod
      this.drillRod.rotation.y += dt * 18;
      this.drillHead.position.y = 2.05 + Math.sin(this.drillPhase) * 0.52;
      // Subtle engine vibration on chassis
      this.modelContainer.position.y = Math.sin(this.drillPhase * 2.5) * 0.025;
      beaconMat.emissiveIntensity = 0.7 + Math.sin(this.drillPhase * 0.6) * 0.5;
      beaconMat.color.setHex(0x22c55e);
      beaconMat.emissive.setHex(0x22c55e);

      // Spawn 3D rock/gold particle bursts at the drill collar
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 0.09;
        const slot = this.particles.find((p) => p.life <= 0);
        if (slot) {
          slot.life = 0.55 + Math.random() * 0.35;
          slot.maxLife = slot.life;
          slot.mesh.visible = true;
          slot.mesh.position.set(
            (Math.random() - 0.5) * 0.35,
            0.25,
            1.05 + (Math.random() - 0.5) * 0.35,
          );
          slot.vel.set(
            (Math.random() - 0.5) * 2.8,
            2.4 + Math.random() * 2.2,
            (Math.random() - 0.5) * 2.8,
          );
        }
      }
    } else {
      this.modelContainer.position.y = 0;
      this.drillHead.position.y = THREE.MathUtils.lerp(this.drillHead.position.y, 2.6, dt * 4);
      beaconMat.emissiveIntensity = 0.25;
      beaconMat.color.setHex(0xf59e0b);
      beaconMat.emissive.setHex(0xf59e0b);
    }

    // Update 3D burst particles
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 7.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.z += dt * 5;
      const s = Math.max(0.05, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
    }
  }
}
