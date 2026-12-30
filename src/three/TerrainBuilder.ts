import * as THREE from 'three';
import { HUB_POSITIONS, SITE_PLACEMENTS } from './worldLayout';

/**
 * Deterministic PRNG so low-poly rocks, trees, and terrain bumps stay identical across reloads.
 */
function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Creates a warm sunlit desert sky dome transitioning from cerulean blue zenith
 * through warm sky blue to golden horizon.
 */
export function createSunlitSkyDome(): THREE.Mesh {
  const skyGeo = new THREE.SphereGeometry(180, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x2563eb) },
      midColor: { value: new THREE.Color(0x7dd3fc) },
      horizonColor: { value: new THREE.Color(0xfde68a) },
      groundColor: { value: new THREE.Color(0xd4a373) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col;
        if (h < 0.0) {
          col = mix(horizonColor, groundColor, clamp(-h * 3.0, 0.0, 1.0));
        } else if (h < 0.25) {
          col = mix(horizonColor, midColor, smoothstep(0.0, 0.25, h));
        } else {
          col = mix(midColor, topColor, smoothstep(0.25, 0.85, h));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.renderOrder = -1;
  return sky;
}

/**
 * Builds a flat ribbon mesh along a 3D CatmullRomCurve3 for dirt roads or paved boulevards.
 */
function createRoadRibbon(
  curve: THREE.CatmullRomCurve3,
  width: number,
  segments: number,
  color: number,
  yOffset = 0.06,
): THREE.Mesh {
  const points = curve.getSpacedPoints(segments);
  const positions: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const t = i / (points.length - 1);
    const tangent = curve.getTangent(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    if (right.lengthSq() < 0.001) right.set(1, 0, 0);

    const leftPt = p.clone().addScaledVector(right, -width * 0.5);
    const rightPt = p.clone().addScaledVector(right, width * 0.5);

    positions.push(leftPt.x, leftPt.y + yOffset, leftPt.z);
    positions.push(rightPt.x, rightPt.y + yOffset, rightPt.z);

    if (i < points.length - 1) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Creates a stepped low-poly golden-brown mesa/plateau for a geological exploration site.
 */
function createSteppedPlateau(
  x: number,
  z: number,
  radius: number,
  height: number,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const steps = Math.max(2, Math.round(height / 1.1));
  const colors = [0xc28a52, 0xd49c62, 0xe0b074, 0xe6be82];

  for (let i = 0; i < steps; i++) {
    const frac = i / steps;
    const stepH = height / steps;
    const topR = radius * (1.28 - frac * 0.28);
    const botR = topR * 1.18;

    const geo = new THREE.CylinderGeometry(topR, botR, stepH + 0.05, 8);
    const mat = new THREE.MeshStandardMaterial({
      color: colors[i % colors.length],
      roughness: 0.9,
      metalness: 0.05,
      flatShading: true,
    });
    const tier = new THREE.Mesh(geo, mat);
    tier.position.y = stepH * (i + 0.5);
    tier.rotation.y = i * 0.28;
    tier.castShadow = true;
    tier.receiveShadow = true;
    group.add(tier);
  }

  // Flat gravel pad on top of plateau
  const padGeo = new THREE.CylinderGeometry(radius * 0.86, radius * 0.9, 0.14, 10);
  const padMat = new THREE.MeshStandardMaterial({
    color: 0xd6b482,
    roughness: 0.95,
    flatShading: true,
  });
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.y = height + 0.04;
  pad.receiveShadow = true;
  group.add(pad);

  return group;
}

/**
 * Creates a low-poly desert rock cluster.
 */
function createRock(scale: number, color: number): THREE.Mesh {
  const geo = new THREE.DodecahedronGeometry(scale, 0);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.92,
    flatShading: true,
  });
  const rock = new THREE.Mesh(geo, mat);
  rock.scale.set(1.2, 0.72, 1.0);
  rock.castShadow = true;
  rock.receiveShadow = true;
  return rock;
}

/**
 * Creates a stylized low-poly desert acacia / scrub tree.
 */
function createDesertTree(scale: number): THREE.Group {
  const tree = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4423,
    roughness: 0.9,
    flatShading: true,
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.35, 5), trunkMat);
  trunk.position.y = 0.68;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  tree.add(trunk);

  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x5f8d4e,
    roughness: 0.85,
    flatShading: true,
  });
  const canopy1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), canopyMat);
  canopy1.scale.set(1.4, 0.48, 1.2);
  canopy1.position.set(0.08, 1.45, 0);
  canopy1.castShadow = true;
  canopy1.receiveShadow = true;
  tree.add(canopy1);

  const canopy2 = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({
      color: 0x76a85c,
      roughness: 0.85,
      flatShading: true,
    }),
  );
  canopy2.scale.set(1.25, 0.45, 1.1);
  canopy2.position.set(-0.35, 1.62, 0.18);
  canopy2.castShadow = true;
  tree.add(canopy2);

  tree.scale.setScalar(scale);
  return tree;
}

/**
 * Builds the entire sculpted desert terrain, northern stepped mountains,
 * southern paved town district, 3D dirt roads, rocks, and desert trees.
 */
export function buildWorldTerrain(roadCurves: {
  siteCurves: Record<string, THREE.CatmullRomCurve3>;
  baseToLabCurve: THREE.CatmullRomCurve3;
  labToKontoraCurve: THREE.CatmullRomCurve3;
}): THREE.Group {
  const root = new THREE.Group();
  const rand = seededRandom(202607);

  // 1. Sculpted base desert terrain plane with gentle dunes in the north/outer edges
  const groundGeo = new THREE.PlaneGeometry(170, 170, 44, 44);
  groundGeo.rotateX(-Math.PI / 2);

  const pos = groundGeo.attributes.position;
  const colors: number[] = [];
  const cSand = new THREE.Color(0xe6c38d);
  const cOchre = new THREE.Color(0xd19c5d);
  const cRock = new THREE.Color(0xb87b44);
  const cTownSoil = new THREE.Color(0xd9be93);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);

    let y = 0;
    // Keep southern town area flat around y = 0
    if (z < 6) {
      const northFactor = Math.min(1, (6 - z) / 42);
      const ridge =
        Math.sin(x * 0.09) * Math.cos(z * 0.08) * 1.4 +
        Math.sin(x * 0.18 + z * 0.12) * 0.6;
      y = Math.max(0, ridge * northFactor + northFactor * 0.9);

      // Far northern rim rises into mountain backdrop
      if (z < -36) {
        y += ((-36 - z) * 0.35) + Math.abs(Math.sin(x * 0.11)) * 4.5;
      }
    }

    // Outer east/west desert hills
    const absX = Math.abs(x);
    if (absX > 32) {
      y += (absX - 32) * 0.16 * (0.5 + 0.5 * Math.sin(z * 0.12 + x * 0.08));
    }

    pos.setY(i, y);

    if (z >= 8 && Math.abs(x) < 28) {
      tmpColor.copy(cTownSoil);
    } else if (y > 3.0) {
      tmpColor.copy(cRock);
    } else if (y > 1.0) {
      tmpColor.copy(cOchre);
    } else {
      tmpColor.copy(cSand);
    }
    colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
  }
  groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.03,
    flatShading: true,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  root.add(ground);

  // 2. Stepped Plateaus for all 6 northern field sites
  for (const placement of Object.values(SITE_PLACEMENTS)) {
    const plateau = createSteppedPlateau(
      placement.position.x,
      placement.position.z,
      placement.plateauRadius,
      placement.plateauHeight,
    );
    root.add(plateau);
  }

  // 3. Distant dramatic golden-brown low-poly mountain peaks on the northern horizon
  const peakDefs = [
    { x: -34, z: -38, r: 12, h: 15, c: 0xb67741 },
    { x: -16, z: -46, r: 14, h: 19, c: 0xa86b38 },
    { x: 6, z: -48, r: 15, h: 21, c: 0xba7d45 },
    { x: 28, z: -42, r: 13, h: 17, c: 0xad6f3b },
    { x: 40, z: -26, r: 11, h: 13, c: 0xc2864d },
    { x: -40, z: -20, r: 10, h: 12, c: 0xc2864d },
  ];
  for (const pk of peakDefs) {
    const peakGeo = new THREE.ConeGeometry(pk.r, pk.h, 6);
    const peakMat = new THREE.MeshStandardMaterial({
      color: pk.c,
      roughness: 0.92,
      flatShading: true,
    });
    const peak = new THREE.Mesh(peakGeo, peakMat);
    peak.position.set(pk.x, pk.h * 0.45, pk.z);
    peak.rotation.y = rand() * Math.PI;
    peak.castShadow = true;
    peak.receiveShadow = true;
    root.add(peak);
  }

  // 4. Paved Southern Town District (City Hubs 1, 2, 3)
  const townPad = new THREE.Mesh(
    new THREE.BoxGeometry(52, 0.22, 18),
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.88,
      flatShading: true,
    }),
  );
  townPad.position.set(1, 0.02, 17.5);
  townPad.receiveShadow = true;
  root.add(townPad);

  // Asphalt main boulevard running east-west in front of Base, Lab, Kontora
  const boulevard = new THREE.Mesh(
    new THREE.BoxGeometry(50, 0.08, 3.6),
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.9,
    }),
  );
  boulevard.position.set(1, 0.14, 22.0);
  boulevard.receiveShadow = true;
  root.add(boulevard);

  // Yellow dashed road centerlines
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.7 });
  for (let dx = -21; dx <= 23; dx += 3.2) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.16), dashMat);
    dash.position.set(dx, 0.19, 22.0);
    root.add(dash);
  }

  // Industrial concrete yard pad under City Hub 1 (Processing Base)
  const baseYard = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.14, 13),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 }),
  );
  baseYard.position.set(HUB_POSITIONS.baseCenter.x, 0.12, HUB_POSITIONS.baseCenter.z);
  baseYard.receiveShadow = true;
  root.add(baseYard);

  // Hazard yellow perimeter stripes around Processing Base yard
  const borderMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 });
  const frontStripe = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.03, 0.25), borderMat);
  frontStripe.position.set(HUB_POSITIONS.baseCenter.x, 0.2, 21.3);
  root.add(frontStripe);

  // Paved courtyards for Assay Lab & Kontora
  const labPlaza = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 0.14, 9.5),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 }),
  );
  labPlaza.position.set(HUB_POSITIONS.lab.x, 0.12, HUB_POSITIONS.lab.z - 0.5);
  labPlaza.receiveShadow = true;
  root.add(labPlaza);

  const kontoraPlaza = new THREE.Mesh(
    new THREE.BoxGeometry(12.5, 0.14, 11),
    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.8 }),
  );
  kontoraPlaza.position.set(HUB_POSITIONS.kontora.x, 0.12, HUB_POSITIONS.kontora.z);
  kontoraPlaza.receiveShadow = true;
  root.add(kontoraPlaza);

  // 5. Winding 3D Dirt Roads from Processing Base north to all 6 field sites
  for (const curve of Object.values(roadCurves.siteCurves)) {
    const ribbon = createRoadRibbon(curve, 1.85, 28, 0xb8864b, 0.08);
    root.add(ribbon);
  }
  root.add(createRoadRibbon(roadCurves.baseToLabCurve, 1.9, 14, 0x475569, 0.1));
  root.add(createRoadRibbon(roadCurves.labToKontoraCurve, 1.9, 14, 0x475569, 0.1));

  // 6. Scattered low-poly rocks & desert trees (avoiding sites and town pads)
  const occupiedCenters = [
    ...Object.values(SITE_PLACEMENTS).map((s) => ({ x: s.position.x, z: s.position.z, r: 6.5 })),
    { x: HUB_POSITIONS.baseCenter.x, z: HUB_POSITIONS.baseCenter.z, r: 12 },
    { x: HUB_POSITIONS.lab.x, z: HUB_POSITIONS.lab.z, r: 7 },
    { x: HUB_POSITIONS.kontora.x, z: HUB_POSITIONS.kontora.z, r: 8 },
  ];

  const isClear = (x: number, z: number) => {
    if (z > 10 && z < 25 && x > -24 && x < 26) return false;
    return occupiedCenters.every((o) => Math.hypot(x - o.x, z - o.z) > o.r);
  };

  // Rocks
  const rockColors = [0xa87443, 0x92623a, 0xbc8852, 0x7c5a3e];
  for (let i = 0; i < 42; i++) {
    const x = (rand() - 0.5) * 66;
    const z = -34 + rand() * 58;
    if (!isClear(x, z)) continue;
    const rock = createRock(0.45 + rand() * 0.9, rockColors[i % rockColors.length]);
    rock.position.set(x, 0.25, z);
    rock.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    root.add(rock);
  }

  // Desert Acacia Trees
  for (let i = 0; i < 24; i++) {
    const x = (rand() - 0.5) * 62;
    const z = -26 + rand() * 52;
    if (!isClear(x, z)) continue;
    const tree = createDesertTree(0.75 + rand() * 0.55);
    tree.position.set(x, 0.05, z);
    tree.rotation.y = rand() * Math.PI * 2;
    root.add(tree);
  }

  // Town boulevard trees & streetlamps
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.7,
  });
  for (const lx of [-20, -6, 9, 22]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6), lampMat);
    pole.position.set(lx, 1.7, 24.1);
    pole.castShadow = true;
    root.add(pole);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.25), bulbMat);
    bulb.position.set(lx, 3.3, 23.95);
    root.add(bulb);

    const townTree = createDesertTree(0.85);
    townTree.position.set(lx + 2.2, 0.12, 24.6);
    root.add(townTree);
  }

  return root;
}
