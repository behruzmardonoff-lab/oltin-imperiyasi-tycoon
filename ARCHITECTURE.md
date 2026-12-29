# Oltin Imperiyasi — Architecture Document

This document defines the strict separation of concerns, directory structure, data flow, and engineering rules for **Oltin Imperiyasi**.

---

## 1. Architectural Principles

1. **Zero Hardcoded Balance Numbers in UI or Engine Logic**
   - Every cost, cycle duration, depth target, `g/t` formula coefficient, repair cost, external lab contract fee, own lab cost, and Kontora room bonus lives exclusively in [`src/config/balance.json`](src/config/balance.json).
   - Components and simulation modules read typed config values from `src/config/balance.json`.

2. **Pure TypeScript Simulation Core (Zero React Imports)**
   - Everything under `src/core/` is framework-agnostic TypeScript with **zero imports** from `react`, `react-dom`, `zustand`, or DOM APIs.
   - All simulation functions are deterministic (accepting `dtSeconds`, `nowMs`, and optional injectable RNG for reproducible unit tests in Vitest).

3. **Unidirectional State Flow**
   ```
   src/config/balance.json (Immutable static balance data)
             │
             ▼
   src/core/ (Pure simulation engine, tick loop, offline calc, serializer)
             │
             ▼
   src/store/ (Zustand store: holds GameState, exposes actions & selectors)
             │
             ▼
   src/scenes/ & src/components/ (9:16 portrait React + Tailwind UI)
   ```

4. **Engine-Free Mobile-First 2.5D Rendering**
   - No heavy game engine runtime (no Unity/Phaser/Pixi overhead).
   - 2.5D isometric visuals are composed with layered transparent PNG sprites from `src/assets/sprites/`, Tailwind CSS layout, and lightweight CSS/RAF animations optimized for 9:16 portrait touch screens and Capacitor WebView.

---

## 2. Directory Structure

```text
oltin-imperiyasi-tycoon/
├── GDD.md                        # Game Design Document (Uzbek UI & gameplay spec)
├── ARCHITECTURE.md               # This file — strict separation of concerns
├── capacitor.config.ts           # Capacitor Android/iOS wrapper configuration
├── vite.config.ts                # Vite + React + Tailwind v4 build config
├── vitest.config.ts              # Vitest unit test config (Node environment)
├── index.html                    # Mobile-first portrait viewport entry
└── src/
    ├── config/
    │   └── balance.json          # Single source of truth for all game balance numbers
    ├── core/                     # PURE TypeScript — ZERO React/Zustand/DOM imports
    │   ├── index.ts              # Public core exports
    │   ├── types.ts              # GameState, SiteState, TruckState, SavePayload types
    │   ├── balance.ts            # Typed loader & helpers over src/config/balance.json
    │   ├── engine.ts             # Pure tick(state, dtSeconds, rng) simulation step
    │   ├── actions.ts            # Pure state transitions (repair, upgrade, survey, sell, etc.)
    │   ├── offline.ts            # Offline earnings & catch-up progress calculator
    │   ├── serializer.ts         # Versioned JSON save/load & migration validator
    │   └── *.test.ts             # Vitest simulation & invariant unit tests
    ├── store/
    │   └── index.ts              # Zustand store wrapping src/core/ + persistence middleware
    ├── scenes/                   # 5 Core 9:16 Portrait Screens
    │   ├── index.ts              # SceneId type & scene registry
    │   ├── WorldMapScene.tsx     # Screen 1: Interactive map + moving trucks + 3 hub pins
    │   ├── FieldSiteScene.tsx    # Screen 2: Site purchase, survey, drilling, quarry open
    │   ├── ProcessingBaseScene.tsx # Screen 3: Warehouse + Core Cutting + 2-Stage Crushing
    │   ├── LaboratoryScene.tsx   # Screen 4: External Lab Contracts -> Own Assay Lab
    │   └── KontoraScene.tsx      # Screen 5: Cutaway HQ (Geologists, Managers, Sales, Logistics)
    ├── components/               # Reusable mobile HUD, bottom thumb-bar, modals, sprite wrappers
    ├── assets/
    │   └── sprites/              # Transparent 2.5D isometric PNG sprites
    ├── App.tsx                   # 9:16 portrait shell, tick scheduler, active scene router
    ├── main.tsx                  # React DOM entry point
    └── index.css                 # Tailwind v4 directives & mobile safe-area rules
```

---

## 3. Layer Responsibilities

### 3.1. `src/config/balance.json`
- Holds all numeric constants and progression curves:
  - `meta` (tick rate, offline cap & efficiency, gold spot price)
  - `startingState` (starting cash `$1,200`, 1 rig, broken workshops, no lab)
  - `softLockProtection` (emergency raw core sell price & threshold)
  - `stations` (Warehouse, Core Cutting, 2-Stage Crushing repair & Speed/Capacity/Quality curves)
  - `drillingRigs` (rig purchase & speed upgrade curves)
  - `worldMapSites` (6 sites with coordinates, costs, depths, `g/t` ranges, quarry rates)
  - `laboratory` (3 external contract tiers + Own Assay Lab purchase & upgrade curves)
  - `kontora` (4 rooms: Geologists, Managers, Sales, Logistics)
  - `formulas` (explicit formula multipliers & reference constants)

### 3.2. `src/core/` (Pure Simulation Engine)
- **Strict Rule:** `src/core/` MUST NOT import `react`, `zustand`, `window`, or `localStorage`.
- **Tick Loop (`engine.ts`):**
  - Advances active geological surveys.
  - Advances assigned drilling rigs (`depthMeters += metersPerSec * dt`), generating raw cores every `coreYieldPerMeters` meters.
  - Advances logistics trucks along `Field → Base` and `Base → Lab` routes.
  - Advances Core Cutting and 2-Stage Crushing (Jaw Crusher → Pulverizer) production queues when repaired and supplied.
  - Advances External Lab contract batches or Own Assay Lab batches, emitting gold grade (`g/t`) reports and cash payouts.
  - Accumulates passive Gold Quarry income (`$/s`) for active quarries.
- **Offline Earnings (`offline.ts`):**
  - Computes elapsed seconds clamped to `meta.offlineMaxHours * 3600`, scaled by `meta.offlineEfficiency`, returning both the updated `GameState` and an `OfflineReport` summary for the Uzbek welcome-back modal.
- **Save/Load Serializer (`serializer.ts`):**
  - Serializes `GameState` with `{ schemaVersion, savedAtMs, state }`.
  - Validates and migrates older save payloads safely, falling back to `createInitialState()` on corruption.

### 3.3. `src/store/` (Zustand State Layer)
- Thin wrapper around `src/core/`:
  - Stores the current `GameState`, UI navigation state (`activeScene`, `selectedSiteId`), and transient notifications.
  - Exposes typed actions (`repairStation`, `upgradeStation`, `startSurvey`, `assignRig`, `emergencySellRawCores`, `submitLabBatch`, `buyOwnLab`, `upgradeKontoraRoom`, `tick`, etc.) that delegate directly to pure `src/core/` functions.
  - Persists serialized snapshots to storage and triggers `calculateOfflineProgress` on hydration.

### 3.4. `src/scenes/` (5 Core Portrait Screens)
- Every scene renders inside a `9:16` portrait container (`h-dvh w-full max-w-[430px]`) with thumb-friendly controls anchored to the bottom.
- Scenes subscribe to narrow Zustand slices (atomic selectors) to avoid unnecessary re-renders during the 10 Hz (`100ms`) simulation tick.
- All user-facing strings are in Uzbek (Latin script).

### 3.5. `src/assets/sprites/`
- Stores transparent 2.5D isometric PNG assets following a consistent naming convention:
  - `map_<site_id>.png` — World map exploration markers & quarries
  - `base_warehouse.png`, `base_cutting_broken.png`, `base_cutting_active.png`, `base_crushing_broken.png`, `base_crushing_active.png`
  - `lab_external.png`, `lab_own.png`
  - `kontora_<room_id>.png`
  - `unit_truck.png`, `unit_rig.png`

---

## 4. Capacitor Mobile Packaging

- `capacitor.config.ts` targets `webDir: "dist"` with `appId: "uz.oltinimperiyasi.tycoon"` and `appName: "Oltin Imperiyasi"`.
- Adding native platforms when ready:
  ```bash
  npm run build
  npx cap add android
  npx cap add ios
  npm run cap:sync
  ```

---

## 5. Testing Strategy (Vitest)

- All simulation logic in `src/core/` is tested with Vitest (`npm test`) in Node without a browser DOM:
  - `balance.json` schema & progression sanity invariants.
  - Starting state & bankruptcy recovery (soft-lock protection).
  - Station repair, Speed/Capacity/Quality upgrades, and 2-stage crushing pipeline.
  - External lab contract payout vs. Own Assay Lab zero-fee progression.
  - Offline earnings cap & save/load round-trip serialization.
