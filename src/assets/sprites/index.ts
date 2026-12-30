import assayLabSprite from './assay_lab.png';
import baseYardBg from './base_yard_bg.jpg';
import coreCuttingSprite from './core_cutting.png';
import coreTruckSprite from './core_truck.png';
import coreWarehouseSprite from './core_warehouse.png';
import crusherTwoStageSprite from './crusher_two_stage.png';
import drillingRigSprite from './drilling_rig.png';
import goldQuarrySprite from './gold_quarry.png';
import kontoraHqSprite from './kontora_hq.png';
import kontoraInteriorBg from './kontora_interior_bg.jpg';
import worldMapBg from './world_map_bg.jpg';

export const SPRITES = {
  drillingRig: drillingRigSprite,
  coreWarehouse: coreWarehouseSprite,
  coreCutting: coreCuttingSprite,
  crusherTwoStage: crusherTwoStageSprite,
  assayLab: assayLabSprite,
  kontoraHq: kontoraHqSprite,
  coreTruck: coreTruckSprite,
  goldQuarry: goldQuarrySprite,
  worldMapBg,
  baseYardBg,
  kontoraInteriorBg,
} as const;
