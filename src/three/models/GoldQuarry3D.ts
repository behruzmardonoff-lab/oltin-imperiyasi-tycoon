import * as THREE from 'three';
import { attachOptionalGltfOverride } from '../modelLoader';

interface RisingCoin {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  xOff: number;
  zOff: number;
}

/**
 * Stepped 3D Open-Pit Gold Quarry with:
 * - Concentric stepped terrace pit rings + glittering golden ore clusters
 * - Animated 3D Excavator whose cab, boom, stick, and bucket continuously rotate & scoop gold ore
 * - Emits rising spinning 3D golden coins
 */
export class GoldQuarry3D {
  public readonly group: THREE.Group;
  private readonly excavatorPivot: THREE.Group;
  private readonly boomPivot: THREE.Group;
  private readonly stickPivot: THREE.Group;
  private readonly bucketPivot: THREE.Group;
  private readonly oreCrystals: THREE.Mesh[] = [];
  private readonly coins: RisingCoin[] = [];

  private animTime = Math.random() * 6;
  private coinTimer = 0;

  constructor() {
    this.group = new THREE.Group();

    const pitContainer = new THREE.Group();
    this.group.add(pitContainer);

    // Stepped open-pit quarry terrace rings
    const ringDefs = [
      { rOut: 4.1, rIn: 3.1, h: 0.45, y: 0.22, color: 0xb47b44 },
      { rOut: 3.2, rIn: 2.2, h: 0.45, y: 0.06, color: 0x9c6635 },
      { rOut: 2.3, rIn: 1.2, h: 0.35, y: -0.08, color: 0x7c4f28 },
    ];
    for (const r of ringDefs) {
      const ringGeo = new THREE.CylinderGeometry(r.rOut, r.rOut * 1.04, r.h, 8, 1, false);
      const ringMat = new THREE.MeshStandardMaterial({
        color: r.color,
        roughness: 0.9,
        flatShading: true,
      });
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      mesh.position.y = r.y;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      pitContainer.add(mesh);
    }

    // Glittering Golden Ore Clusters around the quarry rim
    const goldOreMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.8,
      roughness: 0.2,
      emissive: 0xd97706,
      emissiveIntensity: 0.3,
      flatShading: true,
    });
    const orePositions: Array<[number, number, number, number]> = [
      [1.8, 0.52, 1.3, 0.55],
      [2.4, 0.55, 0.3, 0.48],
      [-2.1, 0.52, 1.5, 0.5],
      [-1.5, 0.5, -2.0, 0.58],
      [1.2, 0.52, -2.1, 0.44],
      [0.1, 0.48, 2.2, 0.46],
    ];
    for (const [ox, oy, oz, os] of orePositions) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(os, 0), goldOreMat);
      crystal.position.set(ox, oy, oz);
      crystal.rotation.set(0.3, ox, 0.2);
      crystal.castShadow = true;
      pitContainer.add(crystal);
      this.oreCrystals.push(crystal);
    }

    // Animated 3D Excavator perched on the quarry bench
    const excavatorBase = new THREE.Group();
    excavatorBase.position.set(-0.6, 0.48, -0.4);
    this.group.add(excavatorBase);

    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.4,
      metalness: 0.25,
      flatShading: true,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.75,
      metalness: 0.45,
      flatShading: true,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.15,
      metalness: 0.6,
    });

    // Excavator Tracks
    for (const side of [-0.65, 0.65]) {
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 2.0), darkMat);
      track.position.set(side, 0.2, 0);
      track.castShadow = true;
      excavatorBase.add(track);
    }

    // Rotating Turret / Cab
    this.excavatorPivot = new THREE.Group();
    this.excavatorPivot.position.y = 0.45;
    excavatorBase.add(this.excavatorPivot);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.65, 1.85), yellowMat);
    body.position.set(0, 0.35, -0.15);
    body.castShadow = true;
    this.excavatorPivot.add(body);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.95), yellowMat);
    cab.position.set(-0.34, 0.95, 0.15);
    cab.castShadow = true;
    this.excavatorPivot.add(cab);

    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.48, 0.08), glassMat);
    cabGlass.position.set(-0.34, 0.98, 0.64);
    this.excavatorPivot.add(cabGlass);

    // Boom Pivot -> Stick Pivot -> Bucket Pivot
    this.boomPivot = new THREE.Group();
    this.boomPivot.position.set(0.32, 0.65, 0.55);
    this.excavatorPivot.add(this.boomPivot);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 2.2), yellowMat);
    boom.position.set(0, 0.45, 0.95);
    boom.rotation.x = -0.45;
    boom.castShadow = true;
    this.boomPivot.add(boom);

    this.stickPivot = new THREE.Group();
    this.stickPivot.position.set(0, 0.92, 1.85);
    this.boomPivot.add(this.stickPivot);

    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.55, 0.24), yellowMat);
    stick.position.set(0, -0.68, 0.28);
    stick.rotation.x = 0.35;
    stick.castShadow = true;
    this.stickPivot.add(stick);

    this.bucketPivot = new THREE.Group();
    this.bucketPivot.position.set(0, -1.35, 0.52);
    this.stickPivot.add(this.bucketPivot);

    const bucket = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 0.55), darkMat);
    bucket.position.set(0, -0.15, 0.15);
    bucket.castShadow = true;
    this.bucketPivot.add(bucket);

    // Pool of rising spinning 3D golden coins
    const coinGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.1, 10);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      metalness: 0.85,
      roughness: 0.18,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
    });
    for (let i = 0; i < 6; i++) {
      const coinMesh = new THREE.Mesh(coinGeo, coinMat);
      coinMesh.visible = false;
      this.group.add(coinMesh);
      this.coins.push({
        mesh: coinMesh,
        life: 0,
        maxLife: 1.6,
        xOff: 0,
        zOff: 0,
      });
    }

    attachOptionalGltfOverride(pitContainer, 'gold_quarry', 1);
  }

  public update(dt: number): void {
    this.animTime += dt;

    // Continuous scoop & swing cycle for the 3D Excavator
    this.excavatorPivot.rotation.y = Math.sin(this.animTime * 0.9) * 0.95;
    const scoop = Math.sin(this.animTime * 1.8);
    this.boomPivot.rotation.x = -0.15 + scoop * 0.28;
    this.stickPivot.rotation.x = 0.2 - scoop * 0.35;
    this.bucketPivot.rotation.x = 0.35 + Math.cos(this.animTime * 1.8) * 0.45;

    // Subtle shimmer on golden ore clusters
    for (let i = 0; i < this.oreCrystals.length; i++) {
      this.oreCrystals[i].rotation.y += dt * 0.45;
    }

    // Emit rising spinning 3D golden coins
    this.coinTimer -= dt;
    if (this.coinTimer <= 0) {
      this.coinTimer = 0.65;
      const slot = this.coins.find((c) => c.life <= 0);
      if (slot) {
        slot.life = 1.6;
        slot.maxLife = 1.6;
        slot.xOff = (Math.random() - 0.5) * 2.2;
        slot.zOff = (Math.random() - 0.5) * 2.2;
        slot.mesh.position.set(slot.xOff, 1.3, slot.zOff);
        slot.mesh.visible = true;
      }
    }

    for (const c of this.coins) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.mesh.visible = false;
        continue;
      }
      const progress = 1 - c.life / c.maxLife;
      c.mesh.position.y = 1.3 + progress * 3.1;
      c.mesh.rotation.y += dt * 5.2;
      const s = progress < 0.15 ? progress / 0.15 : 1 - progress * 0.45;
      c.mesh.scale.setScalar(Math.max(0.1, s));
    }
  }
}
