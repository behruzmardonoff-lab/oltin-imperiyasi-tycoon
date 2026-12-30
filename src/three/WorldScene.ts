import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { balance, type GameState } from '@/core';
import { buildWorldTerrain, createSunlitSkyDome } from './TerrainBuilder';
import {
  buildRoadCurves,
  CAMERA_PRESETS,
  getSiteCameraPreset,
  HUB_POSITIONS,
  SITE_PLACEMENTS,
  tagInteractive,
  type CameraPreset,
  type InteractTarget,
} from './worldLayout';
import { DrillingRig3D } from './models/DrillingRig3D';
import { GoldQuarry3D } from './models/GoldQuarry3D';
import { CoreTruck3D } from './models/CoreTruck3D';
import { ProcessingBase3D } from './models/ProcessingBase3D';
import { AssayLab3D } from './models/AssayLab3D';
import { Kontora3D } from './models/Kontora3D';
import { Worker3D } from './models/Worker3D';

export interface ProjectedLabel {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

interface SiteVisualNode {
  id: string;
  root: THREE.Group;
  lockedStake: THREE.Group;
  surveyBeacon: THREE.Group;
  rig: DrillingRig3D;
  quarry: GoldQuarry3D;
  selectionRing: THREE.Mesh;
  anchorWorld: THREE.Vector3;
}

export class WorldScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private readonly getState: () => GameState;
  private readonly onSelectTarget: (target: InteractTarget) => void;
  private readonly onLabelsProjected?: (labels: ProjectedLabel[]) => void;

  private readonly roadCurves = buildRoadCurves();
  private readonly dustLayer = new THREE.Group();
  private readonly siteNodes = new Map<string, SiteVisualNode>();
  private readonly processingBase: ProcessingBase3D;
  private readonly assayLab: AssayLab3D;
  private readonly kontora: Kontora3D;
  private readonly trucks: CoreTruck3D[] = [];

  // Animated 3D workers
  private readonly baseWorker1: Worker3D;
  private readonly baseWorker2: Worker3D;
  private readonly labWorker: Worker3D;
  private readonly kontoraWorker1: Worker3D;
  private readonly kontoraWorker2: Worker3D;
  private readonly geologists: Worker3D[] = [];

  // Camera smooth fly-to (lerp)
  private flyTargetPos: THREE.Vector3 | null = null;
  private flyTargetLook: THREE.Vector3 | null = null;

  // Pointer tap vs drag disambiguation
  private pointerDownPos = { x: 0, y: 0 };
  private isPointerDown = false;

  private rafId: number | null = null;
  private lastTimeMs = 0;
  private animTime = 0;
  private disposed = false;

  // Anchors for lightweight 2D HUD labels projected from 3D world space
  private readonly labelAnchors: Array<{ id: string; worldPos: THREE.Vector3 }> = [];
  private readonly tmpVec = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    getState: () => GameState,
    onSelectTarget: (target: InteractTarget) => void,
    onLabelsProjected?: (labels: ProjectedLabel[]) => void,
  ) {
    this.container = container;
    this.getState = getState;
    this.onSelectTarget = onSelectTarget;
    this.onLabelsProjected = onLabelsProjected;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    // 1. WebGL Renderer with soft PCF shadows & mobile-friendly pixelRatio cap (<= 2)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Sky Dome & Subtle Warm Desert Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x93c5fd);
    this.scene.fog = new THREE.Fog(0xebd6b3, 58, 152);
    this.scene.add(createSunlitSkyDome());

    // 3. Camera + Clamped Smooth OrbitControls
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 260);
    this.camera.position.copy(CAMERA_PRESETS.world_map.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CAMERA_PRESETS.world_map.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.72;
    this.controls.panSpeed = 0.9;
    this.controls.zoomSpeed = 0.9;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 76;
    this.controls.minPolarAngle = 0.22;
    // Clamp polar angle so camera never clips underground
    this.controls.maxPolarAngle = Math.PI / 2 - 0.14;
    this.controls.screenSpacePanning = false;
    this.controls.update();

    // Cancel camera fly-to when user manually interacts with OrbitControls
    this.controls.addEventListener('start', () => {
      this.flyTargetPos = null;
      this.flyTargetLook = null;
    });

    // 4. Sunlit Atmosphere Lighting
    const hemiLight = new THREE.HemisphereLight(0xfff6e0, 0xc79558, 0.88);
    hemiLight.position.set(0, 50, 0);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff2cc, 1.85);
    sunLight.position.set(34, 48, 28);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 8;
    sunLight.shadow.camera.far = 140;
    const d = 44;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    this.scene.add(sunLight);

    // Subtle warm fill light from opposite side for crisp low-poly facet readability
    const fillLight = new THREE.DirectionalLight(0xfde68a, 0.35);
    fillLight.position.set(-28, 18, -22);
    this.scene.add(fillLight);

    // 5. Terrain, Mountains, Paved Town District, Roads, Rocks & Desert Trees
    const terrain = buildWorldTerrain(this.roadCurves);
    this.scene.add(terrain);
    this.scene.add(this.dustLayer);

    // 6. City Hubs (Processing Base, Assay Lab, Kontora HQ)
    this.processingBase = new ProcessingBase3D();
    this.scene.add(this.processingBase.group);

    this.assayLab = new AssayLab3D();
    this.scene.add(this.assayLab.group);

    this.kontora = new Kontora3D();
    this.scene.add(this.kontora.group);

    this.labelAnchors.push(
      { id: 'hub_base', worldPos: HUB_POSITIONS.baseCenter.clone().add(new THREE.Vector3(0, 4.6, 0)) },
      { id: 'hub_lab', worldPos: HUB_POSITIONS.lab.clone().add(new THREE.Vector3(0, 5.4, 0)) },
      { id: 'hub_kontora', worldPos: HUB_POSITIONS.kontora.clone().add(new THREE.Vector3(0, 7.2, 0)) },
    );

    // 7. 6 Northern Geological Exploration Sites
    this.buildFieldSites();

    // 8. Animated 3D Workers (Base carriers, Geologists, Lab & Kontora staff)
    this.baseWorker1 = new Worker3D({ role: 'base_carrier', hatColor: 0xfacc15, vestColor: 0xf97316 });
    this.baseWorker1.setWaypoints(
      [
        new THREE.Vector3(-13.2, 0.2, 14.8), // Warehouse entrance
        new THREE.Vector3(-16.5, 0.2, 16.5), // Midpoint
        new THREE.Vector3(-18.2, 0.2, 18.8), // Core Cutting workshop
        new THREE.Vector3(-13.0, 0.2, 19.2), // Return path
      ],
      true,
    );
    this.scene.add(this.baseWorker1.group);

    this.baseWorker2 = new Worker3D({ role: 'base_carrier', hatColor: 0xfacc15, vestColor: 0x22c55e });
    this.baseWorker2.setWaypoints(
      [
        new THREE.Vector3(-17.8, 0.2, 18.5), // Core Cutting output
        new THREE.Vector3(-12.5, 0.2, 18.9), // Midpoint
        new THREE.Vector3(-7.6, 0.2, 18.5), // 2-Stage Crushing input
        new THREE.Vector3(-12.2, 0.2, 15.0), // Back to Warehouse
      ],
      true,
    );
    this.scene.add(this.baseWorker2.group);

    this.labWorker = new Worker3D({ role: 'lab_staff', hatColor: 0xf8fafc, vestColor: 0x38bdf8 });
    this.labWorker.speed = 1.8;
    this.labWorker.setWaypoints(
      [
        new THREE.Vector3(0.4, 0.2, 21.4),
        new THREE.Vector3(4.6, 0.2, 21.4),
        new THREE.Vector3(5.2, 0.2, 18.0),
        new THREE.Vector3(2.4, 0.2, 21.2),
      ],
      true,
    );
    this.scene.add(this.labWorker.group);

    this.kontoraWorker1 = new Worker3D({ role: 'kontora_staff', hatColor: 0xf8fafc, vestColor: 0x334155 });
    this.kontoraWorker1.speed = 1.7;
    this.kontoraWorker1.setWaypoints(
      [
        new THREE.Vector3(12.2, 0.2, 20.4),
        new THREE.Vector3(19.4, 0.2, 20.4),
        new THREE.Vector3(19.8, 0.2, 16.5),
        new THREE.Vector3(15.6, 0.2, 20.0),
      ],
      true,
    );
    this.scene.add(this.kontoraWorker1.group);

    this.kontoraWorker2 = new Worker3D({ role: 'kontora_staff', hatColor: 0xfacc15, vestColor: 0x0ea5e9 });
    this.kontoraWorker2.speed = 1.5;
    this.kontoraWorker2.setWaypoints(
      [
        new THREE.Vector3(18.5, 0.2, 20.0),
        new THREE.Vector3(13.5, 0.2, 19.8),
        new THREE.Vector3(12.0, 0.2, 15.8),
      ],
      true,
    );
    this.scene.add(this.kontoraWorker2.group);

    // 2 Geologists patrolling active surveyed/drilling sites
    for (let i = 0; i < 2; i++) {
      const geo = new Worker3D({ role: 'geologist', hatColor: 0xf8fafc, vestColor: 0xf59e0b });
      geo.speed = 1.65;
      geo.group.visible = false;
      this.scene.add(geo.group);
      this.geologists.push(geo);
    }

    // 9. Attach pointer listeners for 3D Raycasting
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);

    // 10. Start 60 FPS animation loop
    this.lastTimeMs = performance.now();
    this.loop(this.lastTimeMs);
  }

  private buildFieldSites(): void {
    const stakeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, flatShading: true });
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      flatShading: true,
    });
    const lockBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.6,
      flatShading: true,
    });

    for (const cfg of balance.worldMapSites) {
      const placement = SITE_PLACEMENTS[cfg.id];
      if (!placement) continue;

      const root = new THREE.Group();
      root.position.copy(placement.position);
      this.scene.add(root);

      // Invisible generous hit-cylinder so mobile taps always hit the site easily
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(placement.plateauRadius * 0.9, placement.plateauRadius * 0.9, 4.5, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitMesh.position.y = 2.2;
      root.add(hitMesh);

      // Ground selection/status ring
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      });
      const selectionRing = new THREE.Mesh(
        new THREE.RingGeometry(placement.plateauRadius * 0.72, placement.plateauRadius * 0.84, 18),
        ringMat,
      );
      selectionRing.rotation.x = -Math.PI / 2;
      selectionRing.position.y = 0.14;
      root.add(selectionRing);

      // Locked marker (wooden/metal claim post)
      const lockedStake = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 6), stakeMat);
      post.position.y = 1.1;
      post.castShadow = true;
      const sign = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.14), lockBeaconMat);
      sign.position.set(0, 1.9, 0);
      sign.castShadow = true;
      lockedStake.add(post, sign);
      root.add(lockedStake);

      // Survey beacon (flagpole + tripod scanner)
      const surveyBeacon = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.0, 6), stakeMat);
      pole.position.y = 1.5;
      pole.castShadow = true;
      const flag = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.65, 0.08), flagMat);
      flag.position.set(0.62, 2.6, 0);
      flag.castShadow = true;
      const scanner = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.8, 6), flagMat);
      scanner.position.set(-1.1, 0.5, 0.8);
      surveyBeacon.add(pole, flag, scanner);
      surveyBeacon.visible = false;
      root.add(surveyBeacon);

      // Drilling Rig 3D
      const rig = new DrillingRig3D();
      rig.group.visible = false;
      root.add(rig.group);

      // Gold Quarry 3D
      const quarry = new GoldQuarry3D();
      quarry.group.visible = false;
      root.add(quarry.group);

      tagInteractive(root, { kind: 'site', siteId: cfg.id });

      const anchorWorld = placement.position.clone().add(new THREE.Vector3(0, 5.2, 0));
      this.labelAnchors.push({ id: cfg.id, worldPos: anchorWorld });

      this.siteNodes.set(cfg.id, {
        id: cfg.id,
        root,
        lockedStake,
        surveyBeacon,
        rig,
        quarry,
        selectionRing,
        anchorWorld,
      });
    }
  }

  /**
   * Smoothly flies the 3D camera to focus on a preset or field site via lerp.
   */
  public flyToPreset(preset: CameraPreset): void {
    this.flyTargetPos = preset.position.clone();
    this.flyTargetLook = preset.target.clone();
  }

  public focusScene(
    sceneId: 'world_map' | 'field_site' | 'processing_base' | 'laboratory' | 'kontora',
    siteId?: string | null,
  ): void {
    if (sceneId === 'field_site' && siteId) {
      this.flyToPreset(getSiteCameraPreset(siteId));
    } else if (sceneId === 'processing_base') {
      this.flyToPreset(CAMERA_PRESETS.processing_base);
    } else if (sceneId === 'laboratory') {
      this.flyToPreset(CAMERA_PRESETS.laboratory);
    } else if (sceneId === 'kontora') {
      this.flyToPreset(CAMERA_PRESETS.kontora);
    } else {
      this.flyToPreset(CAMERA_PRESETS.world_map);
    }
  }

  public resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private readonly handlePointerDown = (e: PointerEvent) => {
    this.isPointerDown = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private readonly handlePointerUp = (e: PointerEvent) => {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;

    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    // Ignore orbit/pan drag gestures (> 10px movement)
    if (dist > 10) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.scene.children, true);

    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        if (obj.userData && obj.userData.interactTarget) {
          const target = obj.userData.interactTarget as InteractTarget;
          this.onSelectTarget(target);
          return;
        }
        obj = obj.parent;
      }
    }
  };

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;
    this.animTime += dt;

    const game = this.getState();

    // 1. Smooth camera fly-to lerp
    if (this.flyTargetPos && this.flyTargetLook) {
      const alpha = 1 - Math.exp(-5.2 * dt);
      this.camera.position.lerp(this.flyTargetPos, alpha);
      this.controls.target.lerp(this.flyTargetLook, alpha);
      if (
        this.camera.position.distanceTo(this.flyTargetPos) < 0.12 &&
        this.controls.target.distanceTo(this.flyTargetLook) < 0.12
      ) {
        this.flyTargetPos = null;
        this.flyTargetLook = null;
      }
    }

    // Clamp pan target inside playable desert/town bounds
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -30, 30);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -34, 26);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0, 8);
    this.controls.update();

    // 2. Update 6 Field Sites
    const activeGeoSites: string[] = [];
    for (const [siteId, node] of this.siteNodes.entries()) {
      const st = game.sites[siteId];
      if (!st) continue;

      const isLocked = st.status === 'locked';
      const isSurveyPhase = st.status === 'purchased' || st.status === 'surveying';
      const isRigPhase =
        st.status === 'surveyed' || st.status === 'drilling' || st.status === 'assay_pending';
      const isQuarry = st.status === 'quarry_active';

      node.lockedStake.visible = isLocked;
      node.surveyBeacon.visible = isSurveyPhase;
      node.rig.group.visible = isRigPhase;
      node.quarry.group.visible = isQuarry;

      if (isSurveyPhase && st.status === 'surveying') {
        node.surveyBeacon.rotation.y += dt * 1.5;
        activeGeoSites.push(siteId);
      }

      if (isRigPhase) {
        const isDrilling = st.status === 'drilling' && st.assignedRigCount > 0;
        node.rig.update(dt, isDrilling);
        activeGeoSites.push(siteId);
      }

      if (isQuarry) {
        node.quarry.update(dt);
      }

      // Color-code ground ring by site status
      const ringMat = node.selectionRing.material as THREE.MeshBasicMaterial;
      if (isQuarry) {
        ringMat.color.setHex(0xfbbf24);
        ringMat.opacity = 0.65 + Math.sin(this.animTime * 3) * 0.2;
      } else if (st.status === 'drilling' && st.assignedRigCount > 0) {
        ringMat.color.setHex(0x22c55e);
        ringMat.opacity = 0.6 + Math.sin(this.animTime * 4) * 0.2;
      } else if (st.status === 'surveying' || st.status === 'surveyed') {
        ringMat.color.setHex(0x38bdf8);
        ringMat.opacity = 0.55;
      } else if (st.status === 'purchased') {
        ringMat.color.setHex(0xf59e0b);
        ringMat.opacity = 0.5;
      } else {
        ringMat.color.setHex(0x94a3b8);
        ringMat.opacity = 0.28;
      }
    }

    // 3. Update City Hubs
    this.processingBase.update(dt, game);
    this.assayLab.update(dt, game);
    this.kontora.update(dt);

    // 4. Update 3D Trucks along CatmullRomCurve3 road paths
    this.syncTrucks(game, dt);

    // 5. Update Animated 3D Workers
    const cuttingActive = !game.coreCutting.broken && (game.warehouse.rawCores > 0 || game.coreCutting.activeBatch > 0);
    const crushingActive = !game.crushing.broken && (game.warehouse.cutCores > 0 || game.crushing.jawActiveBatch > 0 || game.crushing.pulverizerActiveBatch > 0);

    this.baseWorker1.setCarryItem(cuttingActive ? 'core_box' : 'none');
    this.baseWorker1.update(dt, cuttingActive || game.warehouse.rawCores > 0);

    this.baseWorker2.setCarryItem(crushingActive ? 'core_box' : game.warehouse.envelopes > 0 ? 'envelope' : 'none');
    this.baseWorker2.update(dt, crushingActive || game.warehouse.envelopes > 0);

    this.labWorker.setCarryItem(game.laboratory.envelopesInLab > 0 || game.laboratory.activeBatch !== null ? 'envelope' : 'none');
    this.labWorker.update(dt, true);

    this.kontoraWorker1.update(dt, true);
    this.kontoraWorker2.update(dt, true);

    // Geologists walk and inspect active surveyed/drilling sites
    for (let i = 0; i < this.geologists.length; i++) {
      const geo = this.geologists[i];
      const targetSiteId = activeGeoSites[i];
      if (!targetSiteId) {
        geo.group.visible = false;
        continue;
      }
      const placement = SITE_PLACEMENTS[targetSiteId];
      if (!placement) continue;

      if (!geo.group.visible || geo.waypoints.length === 0 || geo.waypoints[0].distanceTo(placement.position) > 8) {
        const p = placement.position;
        geo.setWaypoints(
          [
            new THREE.Vector3(p.x - 2.3, p.y + 0.14, p.z + 1.9),
            new THREE.Vector3(p.x + 2.4, p.y + 0.14, p.z + 1.8),
            new THREE.Vector3(p.x + 2.1, p.y + 0.14, p.z - 2.1),
            new THREE.Vector3(p.x - 2.2, p.y + 0.14, p.z - 1.7),
          ],
          true,
        );
      }
      geo.group.visible = true;
      geo.setCarryItem('none');
      geo.update(dt, true);
    }

    // 6. Render 3D scene
    this.renderer.render(this.scene, this.camera);

    // 7. Project 3D anchor coordinates for crisp floating HUD badges
    if (this.onLabelsProjected) {
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      const projected: ProjectedLabel[] = [];
      for (const anchor of this.labelAnchors) {
        this.tmpVec.copy(anchor.worldPos).project(this.camera);
        const visible = this.tmpVec.z < 1 && this.tmpVec.z > -1;
        projected.push({
          id: anchor.id,
          x: (this.tmpVec.x * 0.5 + 0.5) * w,
          y: (-this.tmpVec.y * 0.5 + 0.5) * h,
          visible,
        });
      }
      this.onLabelsProjected(projected);
    }
  };

  private syncTrucks(game: GameState, dt: number): void {
    const desiredCount = Math.max(1, game.trucks.length);
    while (this.trucks.length < desiredCount) {
      const truck = new CoreTruck3D(this.dustLayer);
      this.scene.add(truck.group);
      this.trucks.push(truck);
    }

    for (let i = 0; i < this.trucks.length; i++) {
      const truck3d = this.trucks[i];
      const truckState = game.trucks[i];

      if (!truckState) {
        truck3d.group.visible = false;
        continue;
      }

      truck3d.group.visible = true;
      if (truckState.route === 'field_to_base') {
        const curve =
          (truckState.siteId ? this.roadCurves.siteCurves[truckState.siteId] : null) ??
          this.roadCurves.siteCurves.site_qizilqum_edge;
        truck3d.updateOnCurve(
          curve,
          truckState.progress,
          truckState.returning,
          truckState.cargoType,
          dt,
          true,
        );
      } else if (truckState.route === 'base_to_lab') {
        truck3d.updateOnCurve(
          this.roadCurves.baseToLabCurve,
          truckState.progress,
          truckState.returning,
          truckState.cargoType,
          dt,
          true,
        );
      } else {
        // Neatly parked at the Processing Base loading gate when idle
        truck3d.group.position.set(-10.8 + i * 2.1, 0.22, 10.6);
        truck3d.group.rotation.set(0, Math.PI, 0);
        truck3d.updateDust(dt);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
