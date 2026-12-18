export type ModelCategory = 'crop' | 'tool' | 'weapon' | 'cosmetic' | 'suit';

export type CropSubType = 'crop' | 'pot' | 'sprinkler' | 'watering_can';

export type TargetMcVersion = '1.21.11' | '1.21.4' | '1.20.4';

export type PluginFormat =
  | 'customcrops_craftengine'
  | 'customcrops_itemsadder'
  | 'customcrops_oraxen'
  | 'vanilla';

export type DisplayPose =
  | 'default'
  | 'firstperson_righthand'
  | 'thirdperson_righthand'
  | 'head'
  | 'gui'
  | 'ground'
  | 'fixed';

export type ShowcaseViewMode = 'player_3d' | 'firstperson' | 'weapon_single' | 'block_3d';

export type ShowcaseMotionState = 'idle' | 'walk' | 'sprint';

export type ArmorBone = 'head' | 'torso' | 'rightArm' | 'leftArm' | 'rightLeg' | 'leftLeg';

export type KitItemKind =
  | 'rifle'
  | 'bow'
  | 'crossbow'
  | 'sword'
  | 'trident'
  | 'pickaxe'
  | 'axe'
  | 'shovel'
  | 'hoe'
  | 'scythe'
  | 'hammer'
  | 'spear'
  | 'staff'
  | 'shield'
  | 'elytra'
  | 'totem'
  | 'ingot'
  | 'crystal'
  | 'gem';

export type OffHandItemKind = 'shield' | 'totem' | 'none';

export type FaceDirection = 'north' | 'south' | 'east' | 'west' | 'up' | 'down';

export interface MinecraftFace {
  uv: [number, number, number, number];
  texture: string;
  rotation?: 0 | 90 | 180 | 270;
  tintindex?: number;
}

export interface ElementRotation {
  origin: [number, number, number];
  axis: 'x' | 'y' | 'z';
  angle: number;
  rescale?: boolean;
}

export interface MinecraftElement {
  id: string;
  name: string;
  from: [number, number, number];
  to: [number, number, number];
  rotation?: ElementRotation;
  faces: Partial<Record<FaceDirection, MinecraftFace>>;
  shade?: boolean;
  emissive?: boolean;
  /** Optional player skeleton bone mount for full 3D armor / cosmetic suits */
  bone?: ArmorBone;
  /** Subtle idle float / spin accent */
  animateFloat?: boolean;
  animateSpin?: boolean;
  /** Animated weapon sub-part tag for reload/chambering/bow-draw showcase */
  animPart?:
    | 'chamber_lid'
    | 'cartridge_0'
    | 'cartridge_1'
    | 'cartridge_2'
    | 'cartridge_3'
    | 'muzzle'
    | 'bow_string_top'
    | 'bow_string_bot'
    | 'crossbow_string_l'
    | 'crossbow_string_r';
}

export interface DisplayTransform {
  rotation?: [number, number, number];
  translation?: [number, number, number];
  scale?: [number, number, number];
}

export type DisplayTransforms = Partial<Record<Exclude<DisplayPose, 'default'>, DisplayTransform>>;

export interface MinecraftModelJson {
  credit?: string;
  parent?: string;
  texture_size?: [number, number];
  textures: Record<string, string>;
  elements: MinecraftElement[];
  display?: DisplayTransforms;
  groups?: Array<{
    name: string;
    origin?: [number, number, number];
    children: number[];
  }>;
}

export type PixelPattern =
  | 'solid'
  | 'gradient_v'
  | 'gradient_h'
  | 'noise'
  | 'wood'
  | 'leaf'
  | 'metal'
  | 'crystal'
  | 'stripe'
  | 'woven'
  | 'blade'
  | 'feather';

export type PixelSilhouette =
  | 'full'
  | 'leaf_cutout'
  | 'blade_cutout'
  | 'feather_cutout'
  | 'flower_cutout'
  | 'rounded';

export interface PixelRegionBlueprint {
  /** UV box in 0..16 Minecraft coordinates */
  uvRect: [number, number, number, number];
  baseColor: string;
  accentColor?: string;
  pattern?: PixelPattern;
  silhouette?: PixelSilhouette;
  outline?: boolean;
  cutoutCorners?: boolean;
  sparkle?: boolean;
}

export interface SuitPaletteTheme {
  primary: string;
  secondary: string;
  trim: string;
  accent: string;
  glow: string;
  hairColor?: string;
}

export interface WeaponKitItem {
  id: string;
  name: string;
  kind: KitItemKind;
  customModelData: number;
  defaultScale: number;
  iconDataUrl: string;
  /** Optional full 3D Blockbench elements (e.g. Greatstaff). When omitted, Viewport3D extrudes iconDataUrl as crisp 2.5D MC voxels */
  elements?: MinecraftElement[];
  textureDataUrl?: string;
  textureSize?: 16 | 32 | 64;
  emissiveSprite?: boolean;
}

export interface ModelStage {
  id: string;
  stageIndex: number;
  label: string;
  modelKey: string;
  customModelData: number;
  model: MinecraftModelJson;
  textureSize: 16 | 32 | 64;
  textureDataUrl: string;
}

export interface MinecraftModelProject {
  id: string;
  name: string;
  displayName: string;
  namespace: string;
  category: ModelCategory;
  subType?: CropSubType;
  targetVersion: TargetMcVersion;
  pluginFormat: PluginFormat;
  baseMaterial: string;
  customModelDataStart: number;
  equippableHead: boolean;
  renderMode: 'display_entity' | 'item_frame';
  suitTheme?: SuitPaletteTheme;
  weaponKit?: WeaponKitItem[];
  stages: ModelStage[];
  updatedAt: number;
}
