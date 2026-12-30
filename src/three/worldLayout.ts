import * as THREE from 'three';

export type BaseSubStation = 'warehouse' | 'coreCutting' | 'crushing';

export type InteractTarget =
  | { kind: 'site'; siteId: string }
  | { kind: 'base'; sub?: BaseSubStation }
  | { kind: 'lab' }
  | { kind: 'kontora' };

export interface CameraPreset {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export interface SiteWorldPlacement {
  id: string;
  position: THREE.Vector3;
  plateauRadius: number;
  plateauHeight: number;
}

/**
 * 3D World Coordinates:
 * North (-Z): Stepped desert mountains & plateaus holding the 6 geological exploration sites.
 * South (+Z): Sunlit paved town district holding City Hub 1 (Base), Hub 2 (Lab), Hub 3 (Kontora).
 */
export const SITE_PLACEMENTS: Record<string, SiteWorldPlacement> = {
  site_qizilqum_edge: {
    id: 'site_qizilqum_edge',
    position: new THREE.Vector3(-15, 1.5, -5),
    plateauRadius: 5.2,
    plateauHeight: 1.5,
  },
  site_zarafshon_terrace: {
    id: 'site_zarafshon_terrace',
    position: new THREE.Vector3(16, 1.8, -6),
    plateauRadius: 5.2,
    plateauHeight: 1.8,
  },
  site_nurota_ridge: {
    id: 'site_nurota_ridge',
    position: new THREE.Vector3(-19, 3.2, -19),
    plateauRadius: 5.0,
    plateauHeight: 3.2,
  },
  site_olmaliq_belt: {
    id: 'site_olmaliq_belt',
    position: new THREE.Vector3(1, 2.7, -15),
    plateauRadius: 5.3,
    plateauHeight: 2.7,
  },
  site_chotqol_fault: {
    id: 'site_chotqol_fault',
    position: new THREE.Vector3(-8, 4.5, -30),
    plateauRadius: 5.0,
    plateauHeight: 4.5,
  },
  site_muruntov_deep: {
    id: 'site_muruntov_deep',
    position: new THREE.Vector3(17, 4.0, -25),
    plateauRadius: 5.2,
    plateauHeight: 4.0,
  },
};

export const HUB_POSITIONS = {
  baseCenter: new THREE.Vector3(-13, 0, 15),
  warehouse: new THREE.Vector3(-13, 0, 12.2),
  coreCutting: new THREE.Vector3(-19.2, 0, 17.5),
  crushing: new THREE.Vector3(-6.8, 0, 17.5),
  lab: new THREE.Vector3(2.5, 0, 18.2),
  kontora: new THREE.Vector3(16, 0, 16),
};

export const CAMERA_PRESETS: Record<
  'world_map' | 'processing_base' | 'laboratory' | 'kontora',
  CameraPreset
> = {
  world_map: {
    position: new THREE.Vector3(0, 34, 42),
    target: new THREE.Vector3(0, 1, 0),
  },
  processing_base: {
    position: new THREE.Vector3(-13, 13.5, 29.5),
    target: new THREE.Vector3(-13, 1.2, 15.2),
  },
  laboratory: {
    position: new THREE.Vector3(4.5, 11.5, 30.5),
    target: new THREE.Vector3(2.5, 1.5, 18.2),
  },
  kontora: {
    position: new THREE.Vector3(19, 13, 29.5),
    target: new THREE.Vector3(16, 2.2, 16),
  },
};

export function getSiteCameraPreset(siteId: string): CameraPreset {
  const placement = SITE_PLACEMENTS[siteId] ?? SITE_PLACEMENTS.site_qizilqum_edge;
  const p = placement.position;
  return {
    position: new THREE.Vector3(p.x + 8.5, p.y + 10.5, p.z + 13),
    target: new THREE.Vector3(p.x, p.y + 1.0, p.z),
  };
}

/**
 * Builds 3D CatmullRomCurve3 road paths connecting the Processing Base to every field site
 * and connecting Base -> Lab -> Kontora in the town district.
 */
export function buildRoadCurves(): {
  siteCurves: Record<string, THREE.CatmullRomCurve3>;
  baseToLabCurve: THREE.CatmullRomCurve3;
  labToKontoraCurve: THREE.CatmullRomCurve3;
} {
  const baseGate = new THREE.Vector3(-13, 0.14, 9.2);
  const centralJunction = new THREE.Vector3(-5, 0.18, 2.5);
  const northJunction = new THREE.Vector3(-2, 1.1, -8.5);

  const siteCurves: Record<string, THREE.CatmullRomCurve3> = {
    site_qizilqum_edge: new THREE.CatmullRomCurve3([
      baseGate,
      new THREE.Vector3(-14.5, 0.35, 3.5),
      new THREE.Vector3(-15.5, 0.9, -0.5),
      new THREE.Vector3(-15, 1.55, -2.2),
    ]),
    site_zarafshon_terrace: new THREE.CatmullRomCurve3([
      baseGate,
      centralJunction,
      new THREE.Vector3(6, 0.45, 0.5),
      new THREE.Vector3(13, 1.1, -2.5),
      new THREE.Vector3(15.2, 1.85, -3.5),
    ]),
    site_nurota_ridge: new THREE.CatmullRomCurve3([
      baseGate,
      new THREE.Vector3(-14.5, 0.4, 3),
      new THREE.Vector3(-19.5, 1.5, -5.5),
      new THREE.Vector3(-20.5, 2.4, -12.5),
      new THREE.Vector3(-19, 3.25, -16.2),
    ]),
    site_olmaliq_belt: new THREE.CatmullRomCurve3([
      baseGate,
      centralJunction,
      northJunction,
      new THREE.Vector3(0.5, 2.1, -11.5),
      new THREE.Vector3(1, 2.75, -12.5),
    ]),
    site_chotqol_fault: new THREE.CatmullRomCurve3([
      baseGate,
      centralJunction,
      northJunction,
      new THREE.Vector3(-6, 2.5, -18),
      new THREE.Vector3(-8.5, 3.6, -24.5),
      new THREE.Vector3(-8, 4.55, -27.2),
    ]),
    site_muruntov_deep: new THREE.CatmullRomCurve3([
      baseGate,
      centralJunction,
      new THREE.Vector3(6, 0.5, 0),
      new THREE.Vector3(11, 2.0, -11),
      new THREE.Vector3(15, 3.2, -18.5),
      new THREE.Vector3(16.8, 4.05, -22.2),
    ]),
  };

  const baseToLabCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-7.2, 0.14, 20.8),
    new THREE.Vector3(-3.0, 0.14, 22.2),
    new THREE.Vector3(2.5, 0.14, 21.8),
  ]);

  const labToKontoraCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.5, 0.14, 21.8),
    new THREE.Vector3(9.5, 0.14, 22.0),
    new THREE.Vector3(16.0, 0.14, 20.6),
  ]);

  return { siteCurves, baseToLabCurve, labToKontoraCurve };
}

/**
 * Marks a Three.js object and all its descendants as raycast-interactive for a given target.
 */
export function tagInteractive(obj: THREE.Object3D, target: InteractTarget): void {
  obj.userData.interactTarget = target;
  obj.traverse((child) => {
    child.userData.interactTarget = target;
  });
}
