import * as THREE from 'three';

export type WorkerCarryItem = 'none' | 'core_box' | 'envelope';
export type WorkerRole = 'base_carrier' | 'geologist' | 'lab_staff' | 'kontora_staff';

export interface WorkerOptions {
  hatColor?: number;
  vestColor?: number;
  pantsColor?: number;
  role: WorkerRole;
}

/**
 * Articulated stylized low-poly 3D human worker:
 * - Hard hat (yellow/white), head, high-vis safety vest torso
 * - Articulated swinging left/right arms & legs around shoulder/hip pivots
 * - Holds a 3D wooden core box or golden sample envelope when carrying
 */
export class Worker3D {
  public readonly group: THREE.Group;
  public readonly role: WorkerRole;

  private readonly bodyPivot: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly leftArmPivot: THREE.Group;
  private readonly rightArmPivot: THREE.Group;
  private readonly leftLegPivot: THREE.Group;
  private readonly rightLegPivot: THREE.Group;
  private readonly coreBoxMesh: THREE.Group;
  private readonly envelopeMesh: THREE.Mesh;

  private walkPhase = Math.random() * Math.PI * 2;
  private carryItem: WorkerCarryItem = 'none';

  // Waypoint AI state
  public waypoints: THREE.Vector3[] = [];
  private waypointIndex = 0;
  private waitTimer = 0;
  public speed = 2.4;

  constructor(opts: WorkerOptions) {
    this.role = opts.role;
    this.group = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);

    const hatColor = opts.hatColor ?? 0xfacc15; // Yellow hard hat
    const vestColor = opts.vestColor ?? 0xf97316; // High-vis orange vest
    const pantsColor = opts.pantsColor ?? 0x1e293b; // Dark work trousers
    const skinColor = 0xf1c27d;

    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.75, flatShading: true });
    const vestMat = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.65, flatShading: true });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 0.2 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85, flatShading: true });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.4, metalness: 0.1, flatShading: true });

    // Torso (high-vis safety vest)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.24), vestMat);
    torso.position.y = 0.82;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Reflective vest stripes
    const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(0.435, 0.06, 0.25), stripeMat);
    stripe1.position.y = 0.72;
    this.bodyPivot.add(stripe1);
    const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.435, 0.06, 0.25), stripeMat);
    stripe2.position.y = 0.86;
    this.bodyPivot.add(stripe2);

    // Head + Hard Hat
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 1.2;
    this.bodyPivot.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skinMat);
    head.castShadow = true;
    this.headGroup.add(head);

    const hatDome = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 8), hatMat);
    hatDome.position.y = 0.15;
    hatDome.castShadow = true;
    this.headGroup.add(hatDome);

    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.035, 8), hatMat);
    hatBrim.position.set(0, 0.09, 0.03);
    this.headGroup.add(hatBrim);

    // Articulated Left Arm
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(-0.28, 1.03, 0);
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.13), vestMat);
    leftArm.position.y = -0.18;
    leftArm.castShadow = true;
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), skinMat);
    leftHand.position.y = -0.42;
    this.leftArmPivot.add(leftArm, leftHand);
    this.bodyPivot.add(this.leftArmPivot);

    // Articulated Right Arm
    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(0.28, 1.03, 0);
    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.13), vestMat);
    rightArm.position.y = -0.18;
    rightArm.castShadow = true;
    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), skinMat);
    rightHand.position.y = -0.42;
    this.rightArmPivot.add(rightArm, rightHand);
    this.bodyPivot.add(this.rightArmPivot);

    // Articulated Left Leg
    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.position.set(-0.11, 0.56, 0);
    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.48, 0.16), pantsMat);
    leftLeg.position.y = -0.24;
    leftLeg.castShadow = true;
    const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.22), bootMat);
    leftBoot.position.set(0, -0.51, 0.03);
    this.leftLegPivot.add(leftLeg, leftBoot);
    this.bodyPivot.add(this.leftLegPivot);

    // Articulated Right Leg
    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(0.11, 0.56, 0);
    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.48, 0.16), pantsMat);
    rightLeg.position.y = -0.24;
    rightLeg.castShadow = true;
    const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.22), bootMat);
    rightBoot.position.set(0, -0.51, 0.03);
    this.rightLegPivot.add(rightLeg, rightBoot);
    this.bodyPivot.add(this.rightLegPivot);

    // Carried Prop 1: Wooden Core Box with cylindrical rock core inside
    this.coreBoxMesh = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85, flatShading: true });
    const boxOuter = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.28), woodMat);
    boxOuter.castShadow = true;
    this.coreBoxMesh.add(boxOuter);

    const coreMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.6, roughness: 0.3 });
    for (let i = -1; i <= 1; i++) {
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.44, 6),
        i === 0 ? goldMat : coreMat,
      );
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, 0.08, i * 0.075);
      this.coreBoxMesh.add(rod);
    }
    this.coreBoxMesh.position.set(0, 0.88, 0.36);
    this.coreBoxMesh.visible = false;
    this.bodyPivot.add(this.coreBoxMesh);

    // Carried Prop 2: Golden Sample Assay Envelope
    this.envelopeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.2, 0.05),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        roughness: 0.45,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.15,
      }),
    );
    this.envelopeMesh.position.set(0, 0.88, 0.32);
    this.envelopeMesh.rotation.x = -0.3;
    this.envelopeMesh.visible = false;
    this.bodyPivot.add(this.envelopeMesh);

    // Slightly larger stylized scale so workers read crisply on mobile screens
    this.group.scale.setScalar(1.05);
  }

  public setCarryItem(item: WorkerCarryItem): void {
    this.carryItem = item;
    this.coreBoxMesh.visible = item === 'core_box';
    this.envelopeMesh.visible = item === 'envelope';
  }

  public setWaypoints(points: THREE.Vector3[], resetPos = false): void {
    this.waypoints = points;
    if (resetPos && points.length > 0) {
      this.waypointIndex = 0;
      this.group.position.copy(points[0]);
    }
  }

  /**
   * Advances waypoint navigation & articulated 3D walking animation.
   */
  public update(dt: number, active: boolean): void {
    if (!active || this.waypoints.length < 2) {
      this.animateIdle(dt);
      return;
    }

    if (this.waitTimer > 0) {
      this.waitTimer -= dt;
      this.animateIdle(dt);
      return;
    }

    const target = this.waypoints[this.waypointIndex % this.waypoints.length];
    const current = this.group.position;
    const dx = target.x - current.x;
    const dz = target.z - current.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.25) {
      this.waypointIndex = (this.waypointIndex + 1) % this.waypoints.length;
      this.waitTimer = 0.55 + Math.random() * 0.45;
      return;
    }

    const step = Math.min(dist, this.speed * dt);
    current.x += (dx / dist) * step;
    current.z += (dz / dist) * step;
    current.y = THREE.MathUtils.lerp(current.y, target.y, Math.min(1, dt * 6));

    // Smoothly turn to face direction of travel
    const desiredYaw = Math.atan2(dx, dz);
    let diff = desiredYaw - this.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.group.rotation.y += diff * Math.min(1, dt * 10);

    // Articulated walking cycle
    this.walkPhase += dt * this.speed * 4.2;
    const swing = Math.sin(this.walkPhase) * 0.65;
    this.leftLegPivot.rotation.x = swing;
    this.rightLegPivot.rotation.x = -swing;
    this.bodyPivot.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.08;

    if (this.carryItem !== 'none') {
      // Hold both arms forward carrying the core box / envelope
      this.leftArmPivot.rotation.x = -1.15 + Math.sin(this.walkPhase) * 0.06;
      this.rightArmPivot.rotation.x = -1.15 - Math.sin(this.walkPhase) * 0.06;
    } else {
      this.leftArmPivot.rotation.x = -swing * 0.85;
      this.rightArmPivot.rotation.x = swing * 0.85;
    }
    this.headGroup.rotation.y = Math.sin(this.walkPhase * 0.5) * 0.1;
  }

  private animateIdle(dt: number): void {
    this.walkPhase += dt * 2.2;
    this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, dt * 8);
    this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, dt * 8);
    this.bodyPivot.position.y = Math.sin(this.walkPhase) * 0.02;

    if (this.carryItem !== 'none') {
      this.leftArmPivot.rotation.x = -1.1;
      this.rightArmPivot.rotation.x = -1.1;
    } else {
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, 0.05, dt * 8);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.05, dt * 8);
    }
    // Geologist / inspector looking around
    this.headGroup.rotation.y = Math.sin(this.walkPhase * 0.7) * 0.35;
  }
}
