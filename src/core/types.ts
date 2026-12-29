export type SiteStatus =
  | 'locked'
  | 'purchased'
  | 'surveying'
  | 'surveyed'
  | 'drilling'
  | 'assay_pending'
  | 'quarry_active';

export type StationId = 'coreCutting' | 'crushing';
export type StationUpgradeKind = 'speed' | 'capacity' | 'quality';
export type KontoraRoomId = 'geologists' | 'managers' | 'sales' | 'logistics';

export type RngFn = () => number;

export interface AssayReport {
  id: string;
  siteId: string;
  depthMeters: number;
  recoveryPercent: number;
  gradeGt: number;
  isRichVein: boolean;
  payoutUsd: number;
  labSource: 'external' | 'own';
  contractTierId?: string;
  timestampMs: number;
}

export interface FieldSiteState {
  id: string;
  status: SiteStatus;
  surveyProgressSec: number;
  drilledMeters: number;
  unyieldedMeters: number;
  rawCoresAtSite: number;
  assignedRigCount: number;
  assayCount: number;
  discoveredGradeGt: number | null;
  isRichVein: boolean;
  latestAssayReport: AssayReport | null;
  quarryBaseIncomePerSec: number;
}

export interface DrillingRigState {
  totalOwned: number;
  speedLevel: number;
}

export interface WarehouseState {
  level: number;
  rawCores: number;
  cutCores: number;
  jawCrushedCores: number;
  envelopes: number;
}

export interface StationUpgrades {
  speedLevel: number;
  capacityLevel: number;
  qualityLevel: number;
}

export interface CoreCuttingState {
  broken: boolean;
  upgrades: StationUpgrades;
  progressSec: number;
  activeBatch: number;
}

export interface CrushingState {
  broken: boolean;
  upgrades: StationUpgrades;
  jawProgressSec: number;
  jawActiveBatch: number;
  pulverizerProgressSec: number;
  pulverizerActiveBatch: number;
}

export type TruckRoute = 'idle' | 'field_to_base' | 'base_to_lab';
export type TruckCargoType = 'none' | 'raw_cores' | 'envelopes';

export interface TruckState {
  id: string;
  route: TruckRoute;
  siteId: string | null;
  progress: number;
  returning: boolean;
  cargoType: TruckCargoType;
  cargoAmount: number;
}

export interface ActiveLabBatch {
  count: number;
  progressSec: number;
  cycleSec: number;
  mode: 'external' | 'own';
  tierId?: string;
  siteId: string | null;
}

export interface LaboratoryState {
  ownLab: {
    owned: boolean;
    level: number;
  };
  selectedExternalTierId: string;
  autoPayExternal: boolean;
  envelopesInLab: number;
  activeBatch: ActiveLabBatch | null;
  reports: AssayReport[];
  reportCounter: number;
}

export interface KontoraState {
  geologistsLevel: number;
  managersLevel: number;
  salesLevel: number;
  logisticsLevel: number;
  salesBonusTimerSec: number;
  salesBonusActive: boolean;
}

export interface GameState {
  cash: number;
  totalEarnedUsd: number;
  elapsedSeconds: number;
  lastTickAtMs: number;
  sites: Record<string, FieldSiteState>;
  rigs: DrillingRigState;
  warehouse: WarehouseState;
  coreCutting: CoreCuttingState;
  crushing: CrushingState;
  laboratory: LaboratoryState;
  kontora: KontoraState;
  trucks: TruckState[];
  envelopeSiteQueue: string[];
}

export interface ActionResult {
  state: GameState;
  ok: boolean;
  reason?: string;
}

export interface OfflineEarningsReport {
  elapsedSeconds: number;
  cappedSeconds: number;
  wasCapped: boolean;
  efficiency: number;
  quarryIncomePerSec: number;
  earnedCash: number;
  activeQuarryCount: number;
}

export interface SavePayload {
  schemaVersion: number;
  savedAtMs: number;
  state: GameState;
}
