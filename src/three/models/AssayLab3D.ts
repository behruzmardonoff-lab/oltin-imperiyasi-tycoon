import * as THREE from 'three';
import type { GameState } from '@/core';
import { HUB_POSITIONS, tagInteractive } from '../worldLayout';
import { attachOptionalGltfOverride } from '../modelLoader';

/**
 * City Hub 2: Assay Laboratory 3D Building
 * - Crisp modern white/slate low-poly laboratory architecture
 * - Blue reflective glass windows & rooftop solar panels
 * - Glowing spectrometer dome that pulses when an assay batch is running
 * - Golden roof emblem unlocked when the player buys their Own Assay Lab
 */
export class AssayLab3D {
  public readonly group: THREE.Group;
  private readonly modelContainer: THREE.Group;
  private readonly assayBeacon: THREE.Mesh;
  private readonly ownLabCrown: THREE.Group;
  private animTime = 0;

  constructor() {
    this.group = new THREE.Group();
    this.group.position.copy(HUB_POSITIONS.lab);
    this.modelContainer = new THREE.Group();
    this.group.add(this.modelContainer);

    const whiteWallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65, flatShading: true });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, flatShading: true });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.55,
      roughness: 0.15,
      emissive: 0x0284c7,
      emissiveIntensity: 0.2,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      metalness: 0.65,
      roughness: 0.2,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.8,
      roughness: 0.2,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
    });

    // Main Lab Building Body
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.3, 5.4), whiteWallMat);
    mainBody.position.set(0, 1.8, 0);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    this.modelContainer.add(mainBody);

    // Slate Roof Trim & Upper Tech Box
    const roofRim = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.32, 5.7), slateMat);
    roofRim.position.set(0, 3.55, 0);
    roofRim.castShadow = true;
    this.modelContainer.add(roofRim);

    // Large Front & Side Glass Windows
    for (const wx of [-1.8, 0, 1.8]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.45, 0.12), glassMat);
      win.position.set(wx, 2.0, 2.72);
      this.modelContainer.add(win);
    }
    for (const sx of [-3.32, 3.32]) {
      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 3.2), glassMat);
      sideWin.position.set(sx, 2.0, 0);
      this.modelContainer.add(sideWin);
    }

    // Entrance Canopy
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 1.1), slateMat);
    canopy.position.set(0, 1.5, 3.2);
    canopy.castShadow = true;
    this.modelContainer.add(canopy);

    // Rooftop Solar Panels (tilted toward southern sun)
    for (const sx of [-1.85, 0.15]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 2.1), solarMat);
      panel.position.set(sx, 4.0, -0.5);
      panel.rotation.x = 0.28;
      panel.castShadow = true;
      this.modelContainer.add(panel);
    }

    // Rooftop Assay Spectrometer Dome / Beacon
    this.assayBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.8, 0.85, 8),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.3,
        roughness: 0.3,
        flatShading: true,
      }),
    );
    this.assayBeacon.position.set(2.1, 4.1, 0.4);
    this.assayBeacon.castShadow = true;
    this.modelContainer.add(this.assayBeacon);

    // Golden Roof Emblem (shown when Own Assay Lab is purchased)
    this.ownLabCrown = new THREE.Group();
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), goldMat);
    emblem.position.set(2.1, 5.2, 0.4);
    emblem.castShadow = true;
    this.ownLabCrown.add(emblem);
    this.ownLabCrown.visible = false;
    this.modelContainer.add(this.ownLabCrown);

    tagInteractive(this.group, { kind: 'lab' });
    attachOptionalGltfOverride(this.modelContainer, 'assay_lab', 1);
  }

  public update(dt: number, game: GameState): void {
    this.animTime += dt;
    const isRunning = game.laboratory.activeBatch !== null;
    const beaconMat = this.assayBeacon.material as THREE.MeshStandardMaterial;

    if (isRunning) {
      beaconMat.emissiveIntensity = 0.65 + Math.sin(this.animTime * 6) * 0.45;
      beaconMat.color.setHex(0x38bdf8);
    } else {
      beaconMat.emissiveIntensity = 0.15;
    }

    this.ownLabCrown.visible = game.laboratory.ownLab.owned;
    if (this.ownLabCrown.visible) {
      this.ownLabCrown.children[0].rotation.y += dt * 1.8;
      this.ownLabCrown.children[0].position.y = 5.2 + Math.sin(this.animTime * 2.5) * 0.18;
    }
  }
}
