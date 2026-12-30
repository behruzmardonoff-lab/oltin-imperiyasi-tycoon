import * as THREE from 'three';
import type { GameState } from '@/core';
import { getWarehouseCapacity, getWarehouseUsedSlots } from '@/core';
import { HUB_POSITIONS, tagInteractive } from '../worldLayout';
import { attachOptionalGltfOverride } from '../modelLoader';

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

/**
 * Creates a red/amber industrial hazard cone for broken workshops.
 */
function createHazardCone(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.08, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x1e293b }),
  );
  base.position.y = 0.04;
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.58, 6),
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.25,
      flatShading: true,
    }),
  );
  cone.position.y = 0.34;
  cone.castShadow = true;
  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.12, 0.12, 6),
    new THREE.MeshStandardMaterial({ color: 0xfef08a }),
  );
  stripe.position.y = 0.36;
  g.add(base, cone, stripe);
  return g;
}

/**
 * City Hub 1: Processing Base 3D Compound:
 * 1. Central Core Warehouse (with visibly stacked 3D wooden core boxes inside)
 * 2. Core Cutting Workshop (spinning 3D diamond saw blade + orange 3D spark bursts; hazard cones & tilted rusted parts when broken)
 * 3. 2-Stage Crushing Station (jaw crusher + animated conveyor belt carrying 3D rock chunks into a vibrating pulverizer; hazard cones & tilted rusted parts when broken)
 */
export class ProcessingBase3D {
  public readonly group: THREE.Group;

  // Warehouse
  public readonly warehouseGroup: THREE.Group;
  private readonly stackedCoreBoxes: THREE.Mesh[] = [];

  // Core Cutting
  public readonly cuttingGroup: THREE.Group;
  private readonly cuttingActiveModel: THREE.Group;
  private readonly cuttingBrokenModel: THREE.Group;
  private readonly sawBlade: THREE.Mesh;
  private readonly sawCarriage: THREE.Group;
  private readonly cuttingSparks: SparkParticle[] = [];
  private sparkTimer = 0;

  // 2-Stage Crushing
  public readonly crushingGroup: THREE.Group;
  private readonly crushingActiveModel: THREE.Group;
  private readonly crushingBrokenModel: THREE.Group;
  private readonly jawPlate: THREE.Mesh;
  private readonly pulverizerBody: THREE.Group;
  private readonly conveyorRocks: THREE.Mesh[] = [];

  private animTime = 0;

  constructor() {
    this.group = new THREE.Group();

    // =========================================================================
    // 1. CENTRAL CORE WAREHOUSE
    // =========================================================================
    this.warehouseGroup = new THREE.Group();
    this.warehouseGroup.position.copy(HUB_POSITIONS.warehouse);
    this.group.add(this.warehouseGroup);

    const whVisual = new THREE.Group();
    this.warehouseGroup.add(whVisual);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78, flatShading: true });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.65, flatShading: true });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });

    // Back & Side walls (open front bay so stacked core boxes are clearly visible!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 0.35), wallMat);
    backWall.position.set(0, 1.7, -2.1);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    whVisual.add(backWall);

    for (const sx of [-3.25, 3.25]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 4.4), wallMat);
      sideWall.position.set(sx, 1.7, 0);
      sideWall.castShadow = true;
      sideWall.receiveShadow = true;
      whVisual.add(sideWall);
    }

    // Sloped Industrial Roof + Yellow Front Header Beam
    const roof = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.35, 5.0), roofMat);
    roof.position.set(0, 3.45, 0);
    roof.rotation.x = 0.08;
    roof.castShadow = true;
    whVisual.add(roof);

    const headerBeam = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.42, 0.25), trimMat);
    headerBeam.position.set(0, 3.1, 2.2);
    whVisual.add(headerBeam);

    // 18 Visible 3D Stacked Wooden Core Boxes inside the open warehouse bay
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85, flatShading: true });
    const boxAltMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85, flatShading: true });
    for (let layer = 0; layer < 3; layer++) {
      for (let col = 0; col < 6; col++) {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 0.42, 1.15),
          (layer + col) % 2 === 0 ? boxMat : boxAltMat,
        );
        box.position.set(-2.25 + col * 0.9, 0.42 + layer * 0.45, 0.25 + (layer % 2) * 0.12);
        box.castShadow = true;
        box.receiveShadow = true;
        box.visible = false;
        whVisual.add(box);
        this.stackedCoreBoxes.push(box);
      }
    }

    tagInteractive(this.warehouseGroup, { kind: 'base', sub: 'warehouse' });
    attachOptionalGltfOverride(whVisual, 'core_warehouse', 1);

    // =========================================================================
    // 2. CORE CUTTING WORKSHOP (LEFT PAD)
    // =========================================================================
    this.cuttingGroup = new THREE.Group();
    this.cuttingGroup.position.copy(HUB_POSITIONS.coreCutting);
    this.group.add(this.cuttingGroup);

    this.cuttingActiveModel = new THREE.Group();
    this.cuttingBrokenModel = new THREE.Group();
    this.cuttingGroup.add(this.cuttingActiveModel, this.cuttingBrokenModel);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.45, flatShading: true });
    const skyAccentMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.45, metalness: 0.3, flatShading: true });
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.15 });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.95, flatShading: true });

    // Active Cutting Workshop: Open-sided shelter + saw table + spinning diamond blade
    for (const [px, pz] of [[-2.0, -1.5], [2.0, -1.5], [-2.0, 1.5], [2.0, 1.5]]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.8, 0.24), steelMat);
      pillar.position.set(px, 1.5, pz);
      pillar.castShadow = true;
      this.cuttingActiveModel.add(pillar);
    }
    const cutRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.28, 3.6), skyAccentMat);
    cutRoof.position.set(0, 2.95, 0);
    cutRoof.castShadow = true;
    this.cuttingActiveModel.add(cutRoof);

    // Cutting Table & Core Log
    const sawTable = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.72, 1.25), steelMat);
    sawTable.position.set(0, 0.56, 0);
    sawTable.castShadow = true;
    this.cuttingActiveModel.add(sawTable);

    const coreRock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 2.1, 7),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 }),
    );
    coreRock.rotation.z = Math.PI / 2;
    coreRock.position.set(0, 1.08, 0);
    this.cuttingActiveModel.add(coreRock);

    // Moving Saw Carriage + Spinning 3D Diamond Saw Blade
    this.sawCarriage = new THREE.Group();
    this.sawCarriage.position.set(0, 1.38, 0);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.42, 0.36), skyAccentMat);
    guard.position.y = 0.28;
    guard.castShadow = true;
    this.sawCarriage.add(guard);

    this.sawBlade = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 14), bladeMat);
    this.sawBlade.rotation.x = Math.PI / 2;
    this.sawCarriage.add(this.sawBlade);
    this.cuttingActiveModel.add(this.sawCarriage);

    // Orange 3D Sparks Pool for Core Cutting
    const sparkGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const sparkMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 1.4,
    });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      m.visible = false;
      this.cuttingActiveModel.add(m);
      this.cuttingSparks.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.4 });
    }

    // Broken Cutting Workshop: Tilted rusted frame + red/amber hazard cones
    const brokenSawTable = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.72, 1.25), rustMat);
    brokenSawTable.position.set(0, 0.52, 0);
    brokenSawTable.rotation.set(0.08, 0.12, -0.14);
    brokenSawTable.castShadow = true;
    this.cuttingBrokenModel.add(brokenSawTable);

    const brokenRoof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.26, 3.3), rustMat);
    brokenRoof.position.set(0.15, 2.25, 0);
    brokenRoof.rotation.z = -0.22;
    brokenRoof.castShadow = true;
    this.cuttingBrokenModel.add(brokenRoof);

    for (const [cx, cz] of [[-1.9, 1.8], [0, 2.05], [1.9, 1.8]]) {
      const cone = createHazardCone();
      cone.position.set(cx, 0.15, cz);
      this.cuttingBrokenModel.add(cone);
    }

    tagInteractive(this.cuttingGroup, { kind: 'base', sub: 'coreCutting' });
    attachOptionalGltfOverride(this.cuttingActiveModel, 'core_cutting', 1);

    // =========================================================================
    // 3. 2-STAGE CRUSHING STATION (RIGHT PAD)
    // =========================================================================
    this.crushingGroup = new THREE.Group();
    this.crushingGroup.position.copy(HUB_POSITIONS.crushing);
    this.group.add(this.crushingGroup);

    this.crushingActiveModel = new THREE.Group();
    this.crushingBrokenModel = new THREE.Group();
    this.crushingGroup.add(this.crushingActiveModel, this.crushingBrokenModel);

    const amberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.3, flatShading: true });
    const emeraldMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45, metalness: 0.3, flatShading: true });

    // Stage 1: Jaw Crusher (Left side of pad)
    const jawBase = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.8, 1.6), steelMat);
    jawBase.position.set(-1.35, 1.05, 0);
    jawBase.castShadow = true;
    this.crushingActiveModel.add(jawBase);

    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.55, 0.85, 4), amberMat);
    hopper.position.set(-1.35, 2.35, 0);
    hopper.rotation.y = Math.PI / 4;
    hopper.castShadow = true;
    this.crushingActiveModel.add(hopper);

    this.jawPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 1.0), amberMat);
    this.jawPlate.position.set(-1.35, 1.75, 0);
    this.crushingActiveModel.add(this.jawPlate);

    // Animated 3D Conveyor Belt connecting Jaw Crusher -> Pulverizer
    const beltFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 0.68), steelMat);
    beltFrame.position.set(0.05, 1.35, 0);
    beltFrame.rotation.z = 0.14;
    beltFrame.castShadow = true;
    this.crushingActiveModel.add(beltFrame);

    const rockChunkMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85, flatShading: true });
    for (let i = 0; i < 4; i++) {
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), rockChunkMat);
      chunk.castShadow = true;
      this.crushingActiveModel.add(chunk);
      this.conveyorRocks.push(chunk);
    }

    // Stage 2: Vibrating Pulverizer Mill (Right side of pad)
    this.pulverizerBody = new THREE.Group();
    this.pulverizerBody.position.set(1.55, 1.25, 0);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 1.7, 10), emeraldMat);
    drum.castShadow = true;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.2, 10), steelMat);
    lid.position.y = 0.9;
    this.pulverizerBody.add(drum, lid);
    this.crushingActiveModel.add(this.pulverizerBody);

    // Broken Crushing Station: Tilted rusted crusher + hazard cones
    const brokenJaw = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.6), rustMat);
    brokenJaw.position.set(-1.1, 0.95, 0);
    brokenJaw.rotation.set(0.1, 0.2, 0.18);
    brokenJaw.castShadow = true;
    const brokenDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.6, 8), rustMat);
    brokenDrum.position.set(1.3, 0.85, 0.1);
    brokenDrum.rotation.z = -0.55;
    brokenDrum.castShadow = true;
    this.crushingBrokenModel.add(brokenJaw, brokenDrum);

    for (const [cx, cz] of [[-1.9, 1.8], [0, 2.05], [1.9, 1.8]]) {
      const cone = createHazardCone();
      cone.position.set(cx, 0.15, cz);
      this.crushingBrokenModel.add(cone);
    }

    tagInteractive(this.crushingGroup, { kind: 'base', sub: 'crushing' });
    attachOptionalGltfOverride(this.crushingActiveModel, 'crusher_two_stage', 1);
  }

  public update(dt: number, game: GameState): void {
    this.animTime += dt;

    // 1. Update visible stacked core boxes inside the warehouse
    const used = getWarehouseUsedSlots(game.warehouse);
    const cap = Math.max(1, getWarehouseCapacity(game.warehouse.level));
    const fillRatio = Math.min(1, used / cap);
    const visibleBoxes = used > 0 ? Math.max(2, Math.round(fillRatio * this.stackedCoreBoxes.length)) : 0;
    for (let i = 0; i < this.stackedCoreBoxes.length; i++) {
      this.stackedCoreBoxes[i].visible = i < visibleBoxes;
    }

    // 2. Core Cutting broken vs active animation
    const cutBroken = game.coreCutting.broken;
    this.cuttingActiveModel.visible = !cutBroken;
    this.cuttingBrokenModel.visible = cutBroken;

    const cutActive = !cutBroken && (game.coreCutting.activeBatch > 0 || game.warehouse.rawCores > 0);
    if (!cutBroken) {
      if (cutActive) {
        this.sawBlade.rotation.z -= dt * 22;
        this.sawCarriage.position.x = Math.sin(this.animTime * 3.4) * 0.85;

        // Orange 3D sparks bursting from saw contact point
        this.sparkTimer -= dt;
        if (this.sparkTimer <= 0) {
          this.sparkTimer = 0.05;
          const slot = this.cuttingSparks.find((s) => s.life <= 0);
          if (slot) {
            slot.life = 0.35 + Math.random() * 0.2;
            slot.maxLife = slot.life;
            slot.mesh.visible = true;
            slot.mesh.position.set(this.sawCarriage.position.x, 1.12, 0.08);
            slot.vel.set(
              (Math.random() - 0.5) * 3.2,
              1.6 + Math.random() * 2.2,
              (Math.random() - 0.5) * 2.5,
            );
          }
        }
      }

      for (const s of this.cuttingSparks) {
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
          continue;
        }
        s.vel.y -= 9 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.scale.setScalar(Math.max(0.08, s.life / s.maxLife));
      }
    }

    // 3. 2-Stage Crushing broken vs active animation
    const crushBroken = game.crushing.broken;
    this.crushingActiveModel.visible = !crushBroken;
    this.crushingBrokenModel.visible = crushBroken;

    const crushActive =
      !crushBroken &&
      (game.crushing.jawActiveBatch > 0 ||
        game.crushing.pulverizerActiveBatch > 0 ||
        game.warehouse.cutCores > 0);

    if (!crushBroken) {
      if (crushActive) {
        // Reciprocating jaw plate
        this.jawPlate.rotation.z = Math.sin(this.animTime * 12) * 0.24;

        // Animated 3D conveyor belt carrying rock chunks from Jaw Crusher to Pulverizer
        for (let i = 0; i < this.conveyorRocks.length; i++) {
          const frac = ((this.animTime * 0.65) + i / this.conveyorRocks.length) % 1;
          const x = THREE.MathUtils.lerp(-0.95, 1.05, frac);
          const y = THREE.MathUtils.lerp(1.42, 1.72, frac);
          this.conveyorRocks[i].visible = true;
          this.conveyorRocks[i].position.set(x, y, 0);
          this.conveyorRocks[i].rotation.x += dt * 3;
        }

        // Vibrating Pulverizer
        this.pulverizerBody.position.x = 1.55 + Math.sin(this.animTime * 42) * 0.04;
        this.pulverizerBody.position.z = Math.cos(this.animTime * 38) * 0.04;
      } else {
        for (const rock of this.conveyorRocks) rock.visible = false;
        this.pulverizerBody.position.set(1.55, 1.25, 0);
      }
    }
  }
}
