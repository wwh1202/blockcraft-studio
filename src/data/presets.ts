import {
  DisplayTransforms,
  FaceDirection,
  KitItemKind,
  MinecraftElement,
  MinecraftFace,
  MinecraftModelProject,
  PixelRegionBlueprint,
  SuitPaletteTheme,
  WeaponKitItem,
} from '../types/minecraft';
import {
  buildProceduralWeapon3dElements,
  buildProportionalBoxFaces,
  generateKitItemSpriteDataUrl,
  generateWeaponKit3dTextureDataUrl,
  renderBlueprintToDataUrl,
} from '../utils/pixelEngine';

function boxFaces(
  from: [number, number, number],
  to: [number, number, number],
  uv: [number, number, number, number],
): Partial<Record<FaceDirection, MinecraftFace>> {
  return buildProportionalBoxFaces(from, to, uv, '#0');
}

function fullPlaneFaces(
  uv: [number, number, number, number],
): Partial<Record<FaceDirection, MinecraftFace>> {
  return {
    north: { uv, texture: '#0' },
    south: { uv, texture: '#0' },
    east: { uv, texture: '#0' },
    west: { uv, texture: '#0' },
    up: { uv, texture: '#0' },
    down: { uv, texture: '#0' },
  };
}

function makeDisplay(category: 'crop' | 'tool' | 'weapon' | 'cosmetic' | 'suit'): DisplayTransforms {
  if (category === 'weapon') {
    return {
      thirdperson_righthand: {
        rotation: [0, -90, 55],
        translation: [0, 4, 0.5],
        scale: [0.95, 0.95, 0.95],
      },
      firstperson_righthand: {
        rotation: [0, -90, 25],
        translation: [1.13, 3.2, 1.13],
        scale: [0.75, 0.75, 0.75],
      },
      gui: {
        rotation: [30, 225, 0],
        translation: [0, -1, 0],
        scale: [0.68, 0.68, 0.68],
      },
      ground: {
        rotation: [0, 0, 0],
        translation: [0, 2, 0],
        scale: [0.55, 0.55, 0.55],
      },
      fixed: {
        rotation: [0, 0, 0],
        translation: [0, 0, 0],
        scale: [0.85, 0.85, 0.85],
      },
    };
  }
  if (category === 'cosmetic' || category === 'suit') {
    return {
      head: {
        rotation: [0, 0, 0],
        translation: [0, 2.5, 0],
        scale: [1.0, 1.0, 1.0],
      },
      thirdperson_righthand: {
        rotation: [45, 45, 0],
        translation: [0, 2.5, 0],
        scale: [0.45, 0.45, 0.45],
      },
      firstperson_righthand: {
        rotation: [0, 45, 0],
        translation: [0, 2, 0],
        scale: [0.45, 0.45, 0.45],
      },
      gui: {
        rotation: [25, 225, 0],
        translation: [0, -0.5, 0],
        scale: [0.65, 0.65, 0.65],
      },
      ground: {
        translation: [0, 3, 0],
        scale: [0.45, 0.45, 0.45],
      },
    };
  }
  return {
    thirdperson_righthand: {
      rotation: [75, 45, 0],
      translation: [0, 2.5, 0],
      scale: [0.4, 0.4, 0.4],
    },
    firstperson_righthand: {
      rotation: [0, 45, 0],
      translation: [0, 1.5, 0],
      scale: [0.42, 0.42, 0.42],
    },
    gui: {
      rotation: [30, 225, 0],
      translation: [0, -0.5, 0],
      scale: [0.65, 0.65, 0.65],
    },
    ground: {
      translation: [0, 3, 0],
      scale: [0.4, 0.4, 0.4],
    },
    fixed: {
      rotation: [0, 0, 0],
      translation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  };
}

export function buildStandardWeaponKit(
  prefix: string,
  theme: SuitPaletteTheme,
  cmdStart: number,
  specs: Array<{
    kind: KitItemKind;
    name: string;
    defaultScale?: number;
    elements?: MinecraftElement[];
    textureDataUrl?: string;
    textureSize?: 16 | 32 | 64;
  }>,
): WeaponKitItem[] {
  const shared3dTex = generateWeaponKit3dTextureDataUrl(theme);
  return specs.map((sp, i) => ({
    id: `${prefix}_${sp.kind}_${i}`,
    name: sp.name,
    kind: sp.kind,
    customModelData: cmdStart + 10 + i,
    defaultScale: sp.defaultScale ?? 1.0,
    iconDataUrl: generateKitItemSpriteDataUrl(sp.kind, theme),
    elements: sp.elements ?? buildProceduralWeapon3dElements(sp.kind),
    textureDataUrl: sp.textureDataUrl ?? shared3dTex,
    textureSize: sp.textureSize ?? 64,
  }));
}

/**
 * 0. 古圣金灵 · 魔导全套 (Ancient Gold Arcane Rifleman + Animated Chamber Rifle & Armor)
 */
function buildAncientGoldGunnerPreset(): MinecraftModelProject {
  const theme: SuitPaletteTheme = {
    primary: '#f59e0b',
    secondary: '#111827',
    trim: '#fde047',
    accent: '#f8fafc',
    glow: '#38bdf8',
    hairColor: '#fde047',
  };

  const palette: PixelRegionBlueprint[] = [
    { uvRect: [0, 0, 6, 8], baseColor: '#eab308', accentColor: '#fef08a', pattern: 'metal', outline: true },
    { uvRect: [6, 0, 12, 8], baseColor: '#1e293b', accentColor: '#334155', pattern: 'woven', outline: true },
    { uvRect: [12, 0, 16, 8], baseColor: '#dc2626', accentColor: '#f87171', pattern: 'woven', outline: true },
    { uvRect: [0, 8, 6, 16], baseColor: '#f5efe6', accentColor: '#e2d9c8', pattern: 'metal', outline: true },
    { uvRect: [6, 8, 12, 16], baseColor: '#38bdf8', accentColor: '#e0f2fe', pattern: 'crystal', outline: true, sparkle: true },
    { uvRect: [12, 8, 16, 16], baseColor: '#78350f', accentColor: '#b45309', pattern: 'wood', outline: true },
  ];
  const texUrl = renderBlueprintToDataUrl(64, palette, 700);

  const elements: MinecraftElement[] = [
    // HEAD: Sculpted 3D Hair Tufts + High Forehead Goggles + Side Headset Earpieces
    { id: 'ag_hair_top', name: '金发顶部蓬松发丝', bone: 'head', from: [3.6, 6.2, 3.6], to: [12.4, 8.6, 12.4], faces: boxFaces([3.6, 6.2, 3.6], [12.4, 8.6, 12.4], [0, 0, 6, 8]) },
    { id: 'ag_hair_bang_l', name: '金发左侧刘海', bone: 'head', from: [8.6, 4.9, 3.3], to: [12.3, 6.8, 4.4], rotation: { origin: [10.4, 6.6, 3.8], axis: 'z', angle: -22.5 }, faces: boxFaces([8.6, 4.9, 3.3], [12.3, 6.8, 4.4], [0, 0, 6, 8]) },
    { id: 'ag_hair_bang_r', name: '金发右侧刘海', bone: 'head', from: [3.7, 4.9, 3.3], to: [7.4, 6.8, 4.4], rotation: { origin: [5.6, 6.6, 3.8], axis: 'z', angle: 22.5 }, faces: boxFaces([3.7, 4.9, 3.3], [7.4, 6.8, 4.4], [0, 0, 6, 8]) },
    { id: 'ag_head_band', name: '战术护目镜束带', bone: 'head', from: [3.3, 6.8, 3.3], to: [12.7, 8.5, 12.7], faces: boxFaces([3.3, 6.8, 3.3], [12.7, 8.5, 12.7], [6, 0, 12, 8]) },
    { id: 'ag_goggle_rim_r', name: '右护目镜金框', bone: 'head', from: [4.0, 6.8, 2.5], to: [7.4, 9.0, 3.8], faces: boxFaces([4.0, 6.8, 2.5], [7.4, 9.0, 3.8], [0, 0, 6, 8]) },
    { id: 'ag_goggle_rim_l', name: '左护目镜金框', bone: 'head', from: [8.6, 6.8, 2.5], to: [12.0, 9.0, 3.8], faces: boxFaces([8.6, 6.8, 2.5], [12.0, 9.0, 3.8], [0, 0, 6, 8]) },
    { id: 'ag_goggle_lens_r', name: '右镜片青晶', bone: 'head', from: [4.5, 7.2, 2.35], to: [6.9, 8.6, 2.8], faces: boxFaces([4.5, 7.2, 2.35], [6.9, 8.6, 2.8], [6, 8, 12, 16]), emissive: true },
    { id: 'ag_goggle_lens_l', name: '左镜片青晶', bone: 'head', from: [9.1, 7.2, 2.35], to: [11.5, 8.6, 2.8], faces: boxFaces([9.1, 7.2, 2.35], [11.5, 8.6, 2.8], [6, 8, 12, 16]), emissive: true },
    { id: 'ag_headset_r', name: '右耳魔导耳机', bone: 'head', from: [2.7, 2.2, 6.4], to: [3.9, 5.4, 9.6], faces: boxFaces([2.7, 2.2, 6.4], [3.9, 5.4, 9.6], [0, 0, 6, 8]) },
    { id: 'ag_headset_r_glow', name: '右耳耳机蓝光芯', bone: 'head', from: [2.5, 3.1, 7.3], to: [3.0, 4.5, 8.7], faces: boxFaces([2.5, 3.1, 7.3], [3.0, 4.5, 8.7], [6, 8, 12, 16]), emissive: true },
    { id: 'ag_headset_l', name: '左耳魔导耳机', bone: 'head', from: [12.1, 2.2, 6.4], to: [13.3, 5.4, 9.6], faces: boxFaces([12.1, 2.2, 6.4], [13.3, 5.4, 9.6], [0, 0, 6, 8]) },
    { id: 'ag_headset_l_glow', name: '左耳耳机蓝光芯', bone: 'head', from: [13.0, 3.1, 7.3], to: [13.5, 4.5, 8.7], faces: boxFaces([13.0, 3.1, 7.3], [13.5, 4.5, 8.7], [6, 8, 12, 16]), emissive: true },

    // TORSO: Layered Ivory Inner Shirt + Navy Gold-Trimmed Coat + Crimson Scarf + Flared Non-Clipping Tails
    { id: 'ag_shirt_front', name: '象牙白内衬立领', bone: 'torso', from: [6.0, 2.2, 5.15], to: [10.0, 11.2, 5.9], faces: boxFaces([6.0, 2.2, 5.15], [10.0, 11.2, 5.9], [0, 8, 6, 16]) },
    { id: 'ag_chest_coat', name: '深蓝金边风衣', bone: 'torso', from: [3.5, 1.8, 5.4], to: [12.5, 11.4, 10.6], faces: boxFaces([3.5, 1.8, 5.4], [12.5, 11.4, 10.6], [6, 0, 12, 8]) },
    { id: 'ag_coat_lapel_r', name: '右胸金边翻领', bone: 'torso', from: [3.4, 2.4, 5.1], to: [6.2, 10.8, 5.7], faces: boxFaces([3.4, 2.4, 5.1], [6.2, 10.8, 5.7], [0, 0, 6, 8]) },
    { id: 'ag_coat_lapel_l', name: '左胸金边翻领', bone: 'torso', from: [9.8, 2.4, 5.1], to: [12.6, 10.8, 5.7], faces: boxFaces([9.8, 2.4, 5.1], [12.6, 10.8, 5.7], [0, 0, 6, 8]) },
    { id: 'ag_scarf_collar', name: '绯红战术领巾', bone: 'torso', from: [3.3, 10.2, 4.8], to: [12.7, 12.2, 11.1], faces: boxFaces([3.3, 10.2, 4.8], [12.7, 12.2, 11.1], [12, 0, 16, 8]) },
    { id: 'ag_scarf_tail', name: '背后飘逸金红披带', bone: 'torso', from: [5.4, 1.6, 11.2], to: [10.6, 10.8, 12.1], rotation: { origin: [8, 10.6, 11.4], axis: 'x', angle: 22.5 }, faces: boxFaces([5.4, 1.6, 11.2], [10.6, 10.8, 12.1], [0, 8, 6, 16]) },
    { id: 'ag_chest_strap', name: '胸前褐金斜带', bone: 'torso', from: [3.3, 3.0, 4.95], to: [12.7, 4.5, 10.8], rotation: { origin: [8, 5.5, 8], axis: 'z', angle: 22.5 }, faces: boxFaces([3.3, 3.0, 4.95], [12.7, 4.5, 10.8], [12, 8, 16, 16]) },
    { id: 'ag_belt', name: '黄金扣腰带', bone: 'torso', from: [3.3, 0.2, 5.1], to: [12.7, 2.2, 10.9], faces: boxFaces([3.3, 0.2, 5.1], [12.7, 2.2, 10.9], [12, 8, 16, 16]) },
    { id: 'ag_buckle_gem', name: '腰扣魔导蓝晶', bone: 'torso', from: [7.1, 0.5, 4.7], to: [8.9, 2.0, 5.5], faces: boxFaces([7.1, 0.5, 4.7], [8.9, 2.0, 5.5], [6, 8, 12, 16]), emissive: true },
    // Flared Side & Rear Coat Tails (tilted outward so walking legs never clip!)
    { id: 'ag_coat_hip_l', name: '左侧外摆金边风衣片', bone: 'torso', from: [12.0, -4.6, 5.8], to: [13.0, 0.6, 10.2], rotation: { origin: [12.5, 0.4, 8], axis: 'z', angle: 22.5 }, faces: boxFaces([12.0, -4.6, 5.8], [13.0, 0.6, 10.2], [6, 0, 12, 8]) },
    { id: 'ag_coat_hip_r', name: '右侧外摆金边风衣片', bone: 'torso', from: [3.0, -4.6, 5.8], to: [4.0, 0.6, 10.2], rotation: { origin: [3.5, 0.4, 8], axis: 'z', angle: -22.5 }, faces: boxFaces([3.0, -4.6, 5.8], [4.0, 0.6, 10.2], [6, 0, 12, 8]) },
    { id: 'ag_coat_back_tail', name: '后摆金边尾翼', bone: 'torso', from: [4.2, -5.2, 10.3], to: [11.8, 0.8, 11.2], rotation: { origin: [8, 0.6, 10.6], axis: 'x', angle: 22.5 }, faces: boxFaces([4.2, -5.2, 10.3], [11.8, 0.8, 11.2], [6, 0, 12, 8]) },
    { id: 'ag_backpack', name: '背部金灵蓄能匣', bone: 'torso', from: [4.8, 3.6, 10.6], to: [11.2, 9.8, 13.1], faces: boxFaces([4.8, 3.6, 10.6], [11.2, 9.8, 13.1], [0, 0, 6, 8]) },
    { id: 'ag_backpack_core', name: '蓄能匣流光柱', bone: 'torso', from: [6.8, 4.6, 12.7], to: [9.2, 8.8, 13.6], faces: boxFaces([6.8, 4.6, 12.7], [9.2, 8.8, 13.6], [6, 8, 12, 16]), emissive: true },

    // ARMS: Heavy Ancient Gold Pauldrons + Glowing Sleeve Rings
    { id: 'ag_pauldron_r', name: '右肩古圣重金肩甲', bone: 'rightArm', from: [4.2, 6.2, 4.9], to: [10.7, 11.2, 11.1], faces: boxFaces([4.2, 6.2, 4.9], [10.7, 11.2, 11.1], [0, 0, 6, 8]) },
    { id: 'ag_pauldron_r_glow', name: '右肩魔导蓝条', bone: 'rightArm', from: [4.0, 7.8, 6.4], to: [4.6, 9.6, 9.6], faces: boxFaces([4.0, 7.8, 6.4], [4.6, 9.6, 9.6], [6, 8, 12, 16]), emissive: true },
    { id: 'ag_sleeve_r', name: '右臂金环束袖', bone: 'rightArm', from: [5.4, 0.4, 5.4], to: [10.6, 6.2, 10.6], faces: boxFaces([5.4, 0.4, 5.4], [10.6, 6.2, 10.6], [6, 0, 12, 8]) },
    { id: 'ag_cuff_r', name: '右腕金箍环', bone: 'rightArm', from: [5.2, 0.6, 5.2], to: [10.8, 1.8, 10.8], faces: boxFaces([5.2, 0.6, 5.2], [10.8, 1.8, 10.8], [0, 0, 6, 8]) },

    { id: 'ag_pauldron_l', name: '左肩古圣重金肩甲', bone: 'leftArm', from: [5.3, 6.2, 4.9], to: [11.8, 11.2, 11.1], faces: boxFaces([5.3, 6.2, 4.9], [11.8, 11.2, 11.1], [0, 0, 6, 8]) },
    { id: 'ag_pauldron_l_glow', name: '左肩魔导蓝条', bone: 'leftArm', from: [11.4, 7.8, 6.4], to: [12.0, 9.6, 9.6], faces: boxFaces([11.4, 7.8, 6.4], [12.0, 9.6, 9.6], [6, 8, 12, 16]), emissive: true },
    { id: 'ag_sleeve_l', name: '左臂金环束袖', bone: 'leftArm', from: [5.4, 0.4, 5.4], to: [10.6, 6.2, 10.6], faces: boxFaces([5.4, 0.4, 5.4], [10.6, 6.2, 10.6], [6, 0, 12, 8]) },
    { id: 'ag_cuff_l', name: '左腕金箍环', bone: 'leftArm', from: [5.2, 0.6, 5.2], to: [10.8, 1.8, 10.8], faces: boxFaces([5.2, 0.6, 5.2], [10.8, 1.8, 10.8], [0, 0, 6, 8]) },

    // LEGS: Knee Plates + Gold-Trimmed Boots
    { id: 'ag_leg_r', name: '右腿战术护腿', bone: 'rightLeg', from: [5.5, 4.2, 5.5], to: [10.5, 11.8, 10.5], faces: boxFaces([5.5, 4.2, 5.5], [10.5, 11.8, 10.5], [6, 0, 12, 8]) },
    { id: 'ag_knee_r', name: '右膝金护盾', bone: 'rightLeg', from: [6.4, 5.2, 4.9], to: [9.6, 7.6, 5.8], faces: boxFaces([6.4, 5.2, 4.9], [9.6, 7.6, 5.8], [0, 0, 6, 8]) },
    { id: 'ag_boot_r', name: '右脚金边战靴', bone: 'rightLeg', from: [5.3, -0.1, 5.1], to: [10.7, 4.2, 10.7], faces: boxFaces([5.3, -0.1, 5.1], [10.7, 4.2, 10.7], [12, 8, 16, 16]) },
    { id: 'ag_boot_r_rim', name: '右靴金边口', bone: 'rightLeg', from: [5.2, 3.6, 5.0], to: [10.8, 4.6, 10.8], faces: boxFaces([5.2, 3.6, 5.0], [10.8, 4.6, 10.8], [0, 0, 6, 8]) },

    { id: 'ag_leg_l', name: '左腿战术护腿', bone: 'leftLeg', from: [5.5, 4.2, 5.5], to: [10.5, 11.8, 10.5], faces: boxFaces([5.5, 4.2, 5.5], [10.5, 11.8, 10.5], [6, 0, 12, 8]) },
    { id: 'ag_knee_l', name: '左膝金护盾', bone: 'leftLeg', from: [6.4, 5.2, 4.9], to: [9.6, 7.6, 5.8], faces: boxFaces([6.4, 5.2, 4.9], [9.6, 7.6, 5.8], [0, 0, 6, 8]) },
    { id: 'ag_boot_l', name: '左脚金边战靴', bone: 'leftLeg', from: [5.3, -0.1, 5.1], to: [10.7, 4.2, 10.7], faces: boxFaces([5.3, -0.1, 5.1], [10.7, 4.2, 10.7], [12, 8, 16, 16]) },
    { id: 'ag_boot_l_rim', name: '左靴金边口', bone: 'leftLeg', from: [5.2, 3.6, 5.0], to: [10.8, 4.6, 10.8], faces: boxFaces([5.2, 3.6, 5.0], [10.8, 4.6, 10.8], [0, 0, 6, 8]) },
  ];

  // Video-Matched Animated 3D Ancient Gold Rifle (pointing forward along -Z, grip centered at [8, 4.2, 9.8])
  const rifle3dElements: MinecraftElement[] = [
    { id: 'rf_stock_body', name: '象牙金镶枪托', from: [6.8, 5.2, 9.8], to: [9.2, 9.4, 17.5], faces: boxFaces([6.8, 5.2, 9.8], [9.2, 9.4, 17.5], [0, 8, 6, 16]) },
    { id: 'rf_stock_pad', name: '金铸枪托护板', from: [6.6, 4.8, 16.8], to: [9.4, 9.6, 17.9], faces: boxFaces([6.6, 4.8, 16.8], [9.4, 9.6, 17.9], [0, 0, 6, 8]) },
    { id: 'rf_grip', name: '战术暗钢斜握把', from: [7.0, 2.0, 8.8], to: [9.0, 6.2, 10.8], rotation: { origin: [8, 5.8, 9.8], axis: 'x', angle: 22.5 }, faces: boxFaces([7.0, 2.0, 8.8], [9.0, 6.2, 10.8], [6, 0, 12, 8]) },
    { id: 'rf_grip_collar', name: '握把金箍承座', from: [6.8, 5.2, 8.6], to: [9.2, 6.3, 10.7], faces: boxFaces([6.8, 5.2, 8.6], [9.2, 6.3, 10.7], [0, 0, 6, 8]) },
    { id: 'rf_receiver_bot', name: '象牙下机匣导槽', from: [6.5, 5.4, 1.2], to: [9.5, 6.8, 10.0], faces: boxFaces([6.5, 5.4, 1.2], [9.5, 6.8, 10.0], [0, 8, 6, 16]) },
    { id: 'rf_cage_crimson_l', name: '左绯红内弹仓框架', from: [9.1, 6.6, 2.4], to: [9.7, 9.8, 9.2], faces: boxFaces([9.1, 6.6, 2.4], [9.7, 9.8, 9.2], [12, 0, 16, 8]) },
    { id: 'rf_cage_crimson_r', name: '右绯红内弹仓框架', from: [6.3, 6.6, 2.4], to: [6.9, 9.8, 9.2], faces: boxFaces([6.3, 6.6, 2.4], [6.9, 9.8, 9.2], [12, 0, 16, 8]) },
    { id: 'rf_rail_gold', name: '金框下护木导轨', from: [6.2, 6.2, -3.5], to: [9.8, 7.2, 9.8], faces: boxFaces([6.2, 6.2, -3.5], [9.8, 7.2, 9.8], [0, 0, 6, 8]) },
    // Animated Openable Chamber Cage + 4 Glowing Cyan-Gold Energy Cartridges
    { id: 'rf_chamber_lid', name: '上翻金镶弹匣仓盖', animPart: 'chamber_lid', from: [6.1, 9.4, 2.6], to: [9.9, 10.5, 9.1], faces: boxFaces([6.1, 9.4, 2.6], [9.9, 10.5, 9.1], [0, 0, 6, 8]) },
    { id: 'rf_shell_0', name: '魔导能量弹 1', animPart: 'cartridge_0', from: [6.9, 7.3, 3.2], to: [9.1, 8.7, 4.3], faces: boxFaces([6.9, 7.3, 3.2], [9.1, 8.7, 4.3], [6, 8, 12, 16]), emissive: true },
    { id: 'rf_shell_1', name: '魔导能量弹 2', animPart: 'cartridge_1', from: [6.9, 7.3, 4.7], to: [9.1, 8.7, 5.8], faces: boxFaces([6.9, 7.3, 4.7], [9.1, 8.7, 5.8], [6, 8, 12, 16]), emissive: true },
    { id: 'rf_shell_2', name: '魔导能量弹 3', animPart: 'cartridge_2', from: [6.9, 7.3, 6.2], to: [9.1, 8.7, 7.3], faces: boxFaces([6.9, 7.3, 6.2], [9.1, 8.7, 7.3], [6, 8, 12, 16]), emissive: true },
    { id: 'rf_shell_3', name: '魔导能量弹 4', animPart: 'cartridge_3', from: [6.9, 7.3, 7.7], to: [9.1, 8.7, 8.8], faces: boxFaces([6.9, 7.3, 7.7], [9.1, 8.7, 8.8], [6, 8, 12, 16]), emissive: true },
    // Sleek Long Barrel, Glowing Channel, Gold Muzzle & Scope
    { id: 'rf_barrel_upper', name: '象牙金边长枪管', from: [7.2, 8.2, -10.8], to: [8.8, 9.5, 2.6], faces: boxFaces([7.2, 8.2, -10.8], [8.8, 9.5, 2.6], [0, 8, 6, 16]) },
    { id: 'rf_barrel_core', name: '枪管流光导槽', from: [7.4, 7.3, -9.8], to: [8.6, 8.3, 2.4], faces: boxFaces([7.4, 7.3, -9.8], [8.6, 8.3, 2.4], [6, 8, 12, 16]), emissive: true },
    { id: 'rf_barrel_gold_tip', name: '金铸枪口制退器', from: [6.9, 7.0, -12.4], to: [9.1, 9.8, -10.0], faces: boxFaces([6.9, 7.0, -12.4], [9.1, 9.8, -10.0], [0, 0, 6, 8]) },
    { id: 'rf_muzzle_glow', name: '枪口辉光核心', animPart: 'muzzle', from: [7.3, 7.6, -13.0], to: [8.7, 9.1, -12.2], faces: boxFaces([7.3, 7.6, -13.0], [8.7, 9.1, -12.2], [6, 8, 12, 16]), emissive: true },
    { id: 'rf_scope_base', name: '光学瞄具支架', from: [7.4, 10.4, 4.0], to: [8.6, 11.4, 7.8], faces: boxFaces([7.4, 10.4, 4.0], [8.6, 11.4, 7.8], [0, 0, 6, 8]) },
    { id: 'rf_scope_lens', name: '瞄准镜蓝晶目镜', from: [7.1, 11.1, 2.4], to: [8.9, 12.6, 8.6], faces: boxFaces([7.1, 11.1, 2.4], [8.9, 12.6, 8.6], [6, 8, 12, 16]), emissive: true },
  ];

  const weaponKit = buildStandardWeaponKit('ancientgold', theme, 40000, [
    { kind: 'rifle', name: '古圣金灵步枪', defaultScale: 1.0, elements: rifle3dElements, textureDataUrl: texUrl, textureSize: 64 },
    { kind: 'sword', name: '古圣裁决剑', defaultScale: 1.0 },
    { kind: 'bow', name: '古圣金灵弓', defaultScale: 1.05 },
    { kind: 'crossbow', name: '古圣连发弩', defaultScale: 1.0 },
    { kind: 'trident', name: '古圣三叉戟', defaultScale: 1.08 },
    { kind: 'pickaxe', name: '金灵裂石镐', defaultScale: 1.0 },
    { kind: 'axe', name: '金灵战斧', defaultScale: 1.0 },
    { kind: 'shovel', name: '金灵工兵铲', defaultScale: 1.0 },
    { kind: 'hoe', name: '金灵秘银锄', defaultScale: 1.0 },
    { kind: 'scythe', name: '古圣星镰', defaultScale: 1.05 },
    { kind: 'hammer', name: '金灵重锤', defaultScale: 1.05 },
    { kind: 'spear', name: '破晓圣枪', defaultScale: 1.1 },
    { kind: 'shield', name: '古圣纹章盾', defaultScale: 1.0 },
    { kind: 'elytra', name: '古圣流光翅', defaultScale: 1.0 },
    { kind: 'totem', name: '古圣不死图腾', defaultScale: 0.9 },
    { kind: 'crystal', name: '魔导结晶核', defaultScale: 0.85 },
  ]);

  return {
    id: 'preset_ancient_gold_gunner',
    name: 'ancient_gold_gunner_set',
    displayName: '古圣金灵 · 装备动态流光 & 换弹全套',
    namespace: 'cosmetics',
    category: 'suit',
    targetVersion: '1.21.11',
    pluginFormat: 'customcrops_craftengine',
    baseMaterial: 'minecraft:paper',
    customModelDataStart: 40000,
    equippableHead: true,
    renderMode: 'display_entity',
    suitTheme: theme,
    weaponKit,
    updatedAt: Date.now(),
    stages: [
      {
        id: 'stage_0',
        stageIndex: 0,
        label: '全套时装模型',
        modelKey: 'ancient_gold_gunner_set',
        customModelData: 40000,
        textureSize: 64,
        textureDataUrl: texUrl,
        model: {
          credit: 'Generated by BlockCraft Studio',
          texture_size: [64, 64],
          textures: { '0': 'cosmetics:item/ancient_gold_gunner_set', particle: 'cosmetics:item/ancient_gold_gunner_set' },
          elements,
          display: makeDisplay('suit'),
        },
      },
    ],
  };
}

/**
 * 1. 星之彩法师全套 (Astral Chromatic Mage Suit + Greatstaff & Arcane Weapon Kit)
 */
function buildAstralMageSuitPreset(): MinecraftModelProject {
  const theme: SuitPaletteTheme = {
    primary: '#373e98',
    secondary: '#1c1f57',
    trim: '#facc15',
    accent: '#a5b4fc',
    glow: '#67e8f9',
    hairColor: '#fde047',
  };

  const palette: PixelRegionBlueprint[] = [
    { uvRect: [0, 0, 6, 8], baseColor: '#2d3480', accentColor: '#4f5bd5', pattern: 'woven', outline: true },
    { uvRect: [6, 0, 12, 8], baseColor: '#facc15', accentColor: '#fef08a', pattern: 'metal', outline: true },
    { uvRect: [12, 0, 16, 8], baseColor: '#f8fafc', accentColor: '#c7d2fe', pattern: 'woven', outline: true },
    { uvRect: [0, 8, 6, 16], baseColor: '#1b1e4b', accentColor: '#312e81', pattern: 'gradient_v', outline: true },
    { uvRect: [6, 8, 12, 16], baseColor: '#38bdf8', accentColor: '#f472b6', pattern: 'crystal', outline: true, sparkle: true },
    { uvRect: [12, 8, 16, 16], baseColor: '#f472b6', accentColor: '#fde047', pattern: 'crystal', outline: true, sparkle: true },
  ];
  const texUrl = renderBlueprintToDataUrl(64, palette, 701);

  // Full 3D bone-mounted armor + wizard hat + floating back astrolabe ring
  const elements: MinecraftElement[] = [
    // === HEAD: Wizard Hat + Prism Crest + Side Floating Ear Talismans ===
    { id: 'mage_hat_brim', name: '巫师帽宽檐', bone: 'head', from: [0.5, 6.2, 0.5], to: [15.5, 7.2, 15.5], rotation: { origin: [8, 6.7, 8], axis: 'x', angle: 0 }, faces: boxFaces([0.5, 6.2, 0.5], [15.5, 7.2, 15.5], [0, 0, 6, 8]) },
    { id: 'mage_hat_brim_rim', name: '帽檐描金镶边', bone: 'head', from: [0.3, 6.0, 0.3], to: [15.7, 6.6, 15.7], faces: boxFaces([0.3, 6.0, 0.3], [15.7, 6.6, 15.7], [6, 0, 12, 8]) },
    { id: 'mage_hat_band', name: '金色星环帽带', bone: 'head', from: [3.2, 7.2, 3.2], to: [12.8, 8.7, 12.8], faces: boxFaces([3.2, 7.2, 3.2], [12.8, 8.7, 12.8], [6, 0, 12, 8]) },
    { id: 'mage_hat_gem', name: '帽檐星之彩棱晶', bone: 'head', from: [7.0, 7.1, 2.2], to: [9.0, 9.1, 3.6], rotation: { origin: [8, 8.1, 2.9], axis: 'z', angle: 45 }, faces: boxFaces([7, 7.1, 2.2], [9, 9.1, 3.6], [6, 8, 12, 16]), emissive: true },
    { id: 'mage_hat_mid', name: '尖顶帽身中段', bone: 'head', from: [3.6, 8.6, 3.6], to: [12.4, 12.2, 12.4], faces: boxFaces([3.6, 8.6, 3.6], [12.4, 12.2, 12.4], [0, 0, 6, 8]) },
    { id: 'mage_hat_tip', name: '倾斜尖帽顶', bone: 'head', from: [5.2, 11.4, 5.4], to: [10.8, 15.8, 11.0], rotation: { origin: [8, 12.0, 8.2], axis: 'x', angle: -22.5 }, faces: boxFaces([5.2, 11.4, 5.4], [10.8, 15.8, 11.0], [0, 0, 6, 8]) },
    { id: 'mage_ear_l', name: '左耳浮游符牌', bone: 'head', from: [12.4, 2.2, 7.2], to: [13.5, 4.6, 8.8], animateFloat: true, faces: boxFaces([12.4, 2.2, 7.2], [13.5, 4.6, 8.8], [6, 0, 12, 8]) },
    { id: 'mage_ear_r', name: '右耳浮游符牌', bone: 'head', from: [2.5, 2.2, 7.2], to: [3.6, 4.6, 8.8], animateFloat: true, faces: boxFaces([2.5, 2.2, 7.2], [3.6, 4.6, 8.8], [6, 0, 12, 8]) },

    // === TORSO: Layered White & Indigo Arcane Robe + Waist Sash + Floating Back Astrolabe ===
    { id: 'mage_robe_chest', name: '白金星彩法袍胸甲', bone: 'torso', from: [3.4, 2.5, 5.3], to: [12.6, 11.8, 10.7], faces: boxFaces([3.4, 2.5, 5.3], [12.6, 11.8, 10.7], [12, 0, 16, 8]) },
    { id: 'mage_chest_trim_top', name: '领口金色镶边', bone: 'torso', from: [3.3, 10.4, 5.1], to: [12.7, 11.9, 10.9], faces: boxFaces([3.3, 10.4, 5.1], [12.7, 11.9, 10.9], [6, 0, 12, 8]) },
    { id: 'mage_chest_gem', name: '胸前星之彩菱晶', bone: 'torso', from: [6.7, 6.2, 4.6], to: [9.3, 8.8, 5.6], rotation: { origin: [8, 7.5, 5.1], axis: 'z', angle: 45 }, faces: boxFaces([6.7, 6.2, 4.6], [9.3, 8.8, 5.6], [6, 8, 12, 16]), emissive: true },
    { id: 'mage_belt', name: '金色星盘腰带', bone: 'torso', from: [3.2, 0.2, 5.1], to: [12.8, 2.4, 10.9], faces: boxFaces([3.2, 0.2, 5.1], [12.8, 2.4, 10.9], [0, 0, 6, 8]) },
    { id: 'mage_waist_l', name: '前摆斜襟左', bone: 'torso', from: [3.6, -5.2, 5.2], to: [7.2, 0.6, 6.1], rotation: { origin: [5.4, 0.4, 5.6], axis: 'z', angle: 22.5 }, faces: boxFaces([3.6, -5.2, 5.2], [7.2, 0.6, 6.1], [6, 0, 12, 8]) },
    { id: 'mage_waist_r', name: '前摆斜襟右', bone: 'torso', from: [8.8, -5.2, 5.2], to: [12.4, 0.6, 6.1], rotation: { origin: [10.6, 0.4, 5.6], axis: 'z', angle: -22.5 }, faces: boxFaces([8.8, -5.2, 5.2], [12.4, 0.6, 6.1], [6, 0, 12, 8]) },
    { id: 'mage_cape', name: '星夜幻彩长披风', bone: 'torso', from: [3.6, -9.2, 10.9], to: [12.4, 9.6, 11.7], rotation: { origin: [8, 9.5, 11.2], axis: 'x', angle: 22.5 }, faces: boxFaces([3.6, -9.2, 10.9], [12.4, 9.6, 11.7], [0, 8, 6, 16]) },
    { id: 'mage_cape_trim', name: '披风金边纹框', bone: 'torso', from: [3.3, -9.6, 11.1], to: [12.7, -8.3, 12.0], rotation: { origin: [8, 9.5, 11.2], axis: 'x', angle: 22.5 }, faces: boxFaces([3.3, -9.6, 11.1], [12.7, -8.3, 12.0], [6, 0, 12, 8]) },
    // Back Floating Astrolabe Ring
    { id: 'mage_astro_top', name: '背饰星环上弧', bone: 'torso', from: [3.2, 10.6, 13.4], to: [12.8, 11.8, 14.4], animateFloat: true, faces: boxFaces([3.2, 10.6, 13.4], [12.8, 11.8, 14.4], [6, 0, 12, 8]) },
    { id: 'mage_astro_bot', name: '背饰星环下弧', bone: 'torso', from: [3.2, -1.6, 13.4], to: [12.8, -0.4, 14.4], animateFloat: true, faces: boxFaces([3.2, -1.6, 13.4], [12.8, -0.4, 14.4], [6, 0, 12, 8]) },
    { id: 'mage_astro_l', name: '背饰星环左柱', bone: 'torso', from: [12.0, 0.2, 13.4], to: [13.2, 10.2, 14.4], rotation: { origin: [12.6, 5.2, 13.9], axis: 'z', angle: 0 }, animateFloat: true, faces: boxFaces([12.0, 0.2, 13.4], [13.2, 10.2, 14.4], [6, 0, 12, 8]) },
    { id: 'mage_astro_r', name: '背饰星环右柱', bone: 'torso', from: [2.8, 0.2, 13.4], to: [4.0, 10.2, 14.4], animateFloat: true, faces: boxFaces([2.8, 0.2, 13.4], [4.0, 10.2, 14.4], [6, 0, 12, 8]) },
    { id: 'mage_astro_gem1', name: '星环魔晶顶', bone: 'torso', from: [7.1, 10.3, 13.1], to: [8.9, 12.1, 14.7], animateFloat: true, rotation: { origin: [8, 11.2, 13.9], axis: 'z', angle: 45 }, faces: boxFaces([7.1, 10.3, 13.1], [8.9, 12.1, 14.7], [6, 8, 12, 16]), emissive: true },

    // === ARMS: Big Layered Gold-Trimmed Pauldrons + Glowing Arcane Cuffs ===
    { id: 'mage_pauldron_r', name: '右肩星袍重肩甲', bone: 'rightArm', from: [4.6, 6.4, 5.0], to: [10.6, 11.2, 11.0], faces: boxFaces([4.6, 6.4, 5.0], [10.6, 11.2, 11.0], [0, 0, 6, 8]) },
    { id: 'mage_pauldron_r_trim', name: '右肩甲金边', bone: 'rightArm', from: [4.4, 6.0, 4.8], to: [10.8, 7.0, 11.2], faces: boxFaces([4.4, 6.0, 4.8], [10.8, 7.0, 11.2], [6, 0, 12, 8]) },
    { id: 'mage_cuff_r', name: '右臂辉光护腕', bone: 'rightArm', from: [5.3, -0.4, 5.3], to: [10.7, 3.2, 10.7], faces: boxFaces([5.3, -0.4, 5.3], [10.7, 3.2, 10.7], [6, 8, 12, 16]), emissive: true },

    { id: 'mage_pauldron_l', name: '左肩星袍重肩甲', bone: 'leftArm', from: [5.4, 6.4, 5.0], to: [11.4, 11.2, 11.0], faces: boxFaces([5.4, 6.4, 5.0], [11.4, 11.2, 11.0], [0, 0, 6, 8]) },
    { id: 'mage_pauldron_l_trim', name: '左肩甲金边', bone: 'leftArm', from: [5.2, 6.0, 4.8], to: [11.6, 7.0, 11.2], faces: boxFaces([5.2, 6.0, 4.8], [11.6, 7.0, 11.2], [6, 0, 12, 8]) },
    { id: 'mage_cuff_l', name: '左臂辉光护腕', bone: 'leftArm', from: [5.3, -0.4, 5.3], to: [10.7, 3.2, 10.7], faces: boxFaces([5.3, -0.4, 5.3], [10.7, 3.2, 10.7], [6, 8, 12, 16]), emissive: true },

    // === LEGS: Trimmed Mage Boots & Knee Armor ===
    { id: 'mage_leg_r', name: '右腿法袍护腿', bone: 'rightLeg', from: [5.5, 4.2, 5.5], to: [10.5, 11.8, 10.5], faces: boxFaces([5.5, 4.2, 5.5], [10.5, 11.8, 10.5], [12, 0, 16, 8]) },
    { id: 'mage_boot_r', name: '右脚星辉战靴', bone: 'rightLeg', from: [5.3, -0.1, 5.1], to: [10.7, 4.2, 10.7], faces: boxFaces([5.3, -0.1, 5.1], [10.7, 4.2, 10.7], [0, 8, 6, 16]) },
    { id: 'mage_boot_r_trim', name: '右靴金边', bone: 'rightLeg', from: [5.2, 3.6, 5.0], to: [10.8, 4.5, 10.8], faces: boxFaces([5.2, 3.6, 5.0], [10.8, 4.5, 10.8], [6, 0, 12, 8]) },

    { id: 'mage_leg_l', name: '左腿法袍护腿', bone: 'leftLeg', from: [5.5, 4.2, 5.5], to: [10.5, 11.8, 10.5], faces: boxFaces([5.5, 4.2, 5.5], [10.5, 11.8, 10.5], [12, 0, 16, 8]) },
    { id: 'mage_boot_l', name: '左脚星辉战靴', bone: 'leftLeg', from: [5.3, -0.1, 5.1], to: [10.7, 4.2, 10.7], faces: boxFaces([5.3, -0.1, 5.1], [10.7, 4.2, 10.7], [0, 8, 6, 16]) },
    { id: 'mage_boot_l_trim', name: '左靴金边', bone: 'leftLeg', from: [5.2, 3.6, 5.0], to: [10.8, 4.5, 10.8], faces: boxFaces([5.2, 3.6, 5.0], [10.8, 4.5, 10.8], [6, 0, 12, 8]) },
  ];

  // True 3D Greatstaff (星之彩大法杖) with seamless socketed cage joints
  const staff3dElements: MinecraftElement[] = [
    { id: 'st_butt_gem', name: '底端星耀晶锥', from: [7.4, -10.8, 7.4], to: [8.6, -9.4, 8.6], faces: boxFaces([7.4, -10.8, 7.4], [8.6, -9.4, 8.6], [6, 8, 12, 16]), emissive: true },
    { id: 'st_pommel', name: '底端金镶尾锥', from: [6.8, -9.6, 6.8], to: [9.2, -7.6, 9.2], faces: boxFaces([6.8, -9.6, 6.8], [9.2, -7.6, 9.2], [6, 0, 12, 8]) },
    { id: 'st_shaft', name: '暗钢星光法杖杆', from: [7.35, -7.8, 7.35], to: [8.65, 14.5, 8.65], faces: boxFaces([7.35, -7.8, 7.35], [8.65, 14.5, 8.65], [12, 0, 16, 8]) },
    { id: 'st_mid_ring', name: '中段金纹握环', from: [7.0, 2.0, 7.0], to: [9.0, 3.4, 9.0], faces: boxFaces([7.0, 2.0, 7.0], [9.0, 3.4, 9.0], [6, 0, 12, 8]) },
    { id: 'st_collar', name: '杖首金环护座', from: [5.8, 13.8, 6.4], to: [10.2, 15.8, 9.6], faces: boxFaces([5.8, 13.8, 6.4], [10.2, 15.8, 9.6], [6, 0, 12, 8]) },
    { id: 'st_wing_l', name: '杖首左翼框', from: [4.2, 15.2, 7.1], to: [6.4, 20.8, 8.9], rotation: { origin: [6.0, 15.4, 8], axis: 'z', angle: 18 }, faces: boxFaces([4.2, 15.2, 7.1], [6.4, 20.8, 8.9], [6, 0, 12, 8]) },
    { id: 'st_wing_r', name: '杖首右翼框', from: [9.6, 15.2, 7.1], to: [11.8, 20.8, 8.9], rotation: { origin: [10.0, 15.4, 8], axis: 'z', angle: -18 }, faces: boxFaces([9.6, 15.2, 7.1], [11.8, 20.8, 8.9], [6, 0, 12, 8]) },
    { id: 'st_crown', name: '杖冠实心顶弧', from: [3.8, 20.2, 7.0], to: [12.2, 22.0, 9.0], faces: boxFaces([3.8, 20.2, 7], [12.2, 22.0, 9], [6, 0, 12, 8]) },
    { id: 'st_core', name: '星之彩幻彩核心', from: [6.2, 16.4, 6.2], to: [9.8, 20.0, 9.8], rotation: { origin: [8, 18.2, 8], axis: 'z', angle: 45 }, faces: boxFaces([6.2, 16.4, 6.2], [9.8, 20, 9.8], [6, 8, 12, 16]), emissive: true },
  ];

  const weaponKit = buildStandardWeaponKit('astral', theme, 40001, [
    { kind: 'staff', name: '星之彩大法杖', defaultScale: 1.28, elements: staff3dElements, textureDataUrl: texUrl, textureSize: 64 },
    { kind: 'sword', name: '星彩奥术剑', defaultScale: 1.0 },
    { kind: 'bow', name: '星彩星辉弓', defaultScale: 1.05 },
    { kind: 'crossbow', name: '星彩重型弩', defaultScale: 1.0 },
    { kind: 'trident', name: '星彩三叉戟', defaultScale: 1.08 },
    { kind: 'pickaxe', name: '星彩秘银镐', defaultScale: 1.0 },
    { kind: 'axe', name: '星彩战斧', defaultScale: 1.0 },
    { kind: 'shovel', name: '星彩法铲', defaultScale: 1.0 },
    { kind: 'hoe', name: '星彩魔锄', defaultScale: 1.0 },
    { kind: 'scythe', name: '星彩收割镰', defaultScale: 1.05 },
    { kind: 'hammer', name: '星彩符文锤', defaultScale: 1.05 },
    { kind: 'spear', name: '星辉圣枪', defaultScale: 1.1 },
    { kind: 'shield', name: '星彩星盘盾', defaultScale: 1.0 },
    { kind: 'elytra', name: '星彩流光翅', defaultScale: 1.0 },
    { kind: 'totem', name: '星辉护命图腾', defaultScale: 0.9 },
    { kind: 'crystal', name: '星辉魔法晶', defaultScale: 0.85 },
  ]);

  return {
    id: 'preset_astral_mage',
    name: 'astral_mage_set',
    displayName: '星之彩法师全套 (3D 时装 + 法杖武器套)',
    namespace: 'cosmetics',
    category: 'suit',
    targetVersion: '1.21.11',
    pluginFormat: 'customcrops_craftengine',
    baseMaterial: 'minecraft:paper',
    customModelDataStart: 40001,
    equippableHead: true,
    renderMode: 'display_entity',
    suitTheme: theme,
    weaponKit,
    updatedAt: Date.now(),
    stages: [
      {
        id: 'stage_0',
        stageIndex: 0,
        label: '全套时装模型',
        modelKey: 'astral_mage_set',
        customModelData: 40001,
        textureSize: 64,
        textureDataUrl: texUrl,
        model: {
          credit: 'Generated by BlockCraft Studio',
          texture_size: [64, 64],
          textures: { '0': 'cosmetics:item/astral_mage_set', particle: 'cosmetics:item/astral_mage_set' },
          elements,
          display: makeDisplay('suit'),
        },
      },
    ],
  };
}

/**
 * 2. 铂金圣骑全套 (Platinum Royal Knight Suit + Crimson Cape & Holy Weapons)
 */
function buildPlatinumPaladinSuitPreset(): MinecraftModelProject {
  const theme: SuitPaletteTheme = {
    primary: '#e2e8f0',
    secondary: '#475569',
    trim: '#fbbf24',
    accent: '#ffffff',
    glow: '#38bdf8',
    hairColor: '#fde047',
  };

  const palette: PixelRegionBlueprint[] = [
    { uvRect: [0, 0, 6, 8], baseColor: '#cbd5e1', accentColor: '#ffffff', pattern: 'metal', outline: true },
    { uvRect: [6, 0, 12, 8], baseColor: '#f59e0b', accentColor: '#fef08a', pattern: 'metal', outline: true },
    { uvRect: [12, 0, 16, 8], baseColor: '#991b1b', accentColor: '#ef4444', pattern: 'woven', outline: true },
    { uvRect: [0, 8, 8, 16], baseColor: '#38bdf8', accentColor: '#e0f2fe', pattern: 'crystal', outline: true, sparkle: true },
    { uvRect: [8, 8, 16, 16], baseColor: '#64748b', accentColor: '#94a3b8', pattern: 'metal', outline: true },
  ];
  const texUrl = renderBlueprintToDataUrl(64, palette, 702);

  const elements: MinecraftElement[] = [
    // HEAD: Royal Winged Platinum Crown Helm
    { id: 'plat_helm_crown', name: '铂金王冠主箍', bone: 'head', from: [3.2, 5.4, 3.2], to: [12.8, 9.0, 12.8], faces: boxFaces([3.2, 5.4, 3.2], [12.8, 9.0, 12.8], [0, 0, 6, 8]) },
    { id: 'plat_helm_gold_rim', name: '皇冠金边冠饰', bone: 'head', from: [3.0, 5.2, 3.0], to: [13.0, 6.4, 13.0], faces: boxFaces([3.0, 5.2, 3.0], [13.0, 6.4, 13.0], [6, 0, 12, 8]) },
    { id: 'plat_helm_crest', name: '王冠蓝晶额徽', bone: 'head', from: [6.8, 6.4, 2.4], to: [9.2, 8.8, 3.6], rotation: { origin: [8, 7.6, 3], axis: 'z', angle: 45 }, faces: boxFaces([6.8, 6.4, 2.4], [9.2, 8.8, 3.6], [0, 8, 8, 16]), emissive: true },
    { id: 'plat_helm_wing_r', name: '头盔右金翼', bone: 'head', from: [12.4, 6.2, 6.8], to: [15.4, 10.6, 9.4], rotation: { origin: [12.6, 6.5, 8], axis: 'z', angle: -22.5 }, faces: boxFaces([12.4, 6.2, 6.8], [15.4, 10.6, 9.4], [6, 0, 12, 8]) },
    { id: 'plat_helm_wing_l', name: '头盔左金翼', bone: 'head', from: [0.6, 6.2, 6.8], to: [3.6, 10.6, 9.4], rotation: { origin: [3.4, 6.5, 8], axis: 'z', angle: 22.5 }, faces: boxFaces([0.6, 6.2, 6.8], [3.6, 10.6, 9.4], [6, 0, 12, 8]) },

    // TORSO: Heavy Platinum Breastplate + Diamond Crest + Crimson Sovereign Cape
    { id: 'plat_chest', name: '铂金圣骑胸甲', bone: 'torso', from: [3.3, 2.2, 5.2], to: [12.7, 11.9, 10.8], faces: boxFaces([3.3, 2.2, 5.2], [12.7, 11.9, 10.8], [0, 0, 6, 8]) },
    { id: 'plat_chest_collar', name: '黄金护颈胸框', bone: 'torso', from: [3.1, 10.2, 5.0], to: [12.9, 12.1, 11.0], faces: boxFaces([3.1, 10.2, 5.0], [12.9, 12.1, 11.0], [6, 0, 12, 8]) },
    { id: 'plat_chest_gem', name: '圣徽天蓝钻晶', bone: 'torso', from: [6.8, 6.2, 4.5], to: [9.2, 8.6, 5.5], rotation: { origin: [8, 7.4, 5], axis: 'z', angle: 45 }, faces: boxFaces([6.8, 6.2, 4.5], [9.2, 8.6, 5.5], [0, 8, 8, 16]), emissive: true },
    { id: 'plat_belt', name: '金扣重甲腰带', bone: 'torso', from: [3.2, 0.1, 5.0], to: [12.8, 2.4, 11.0], faces: boxFaces([3.2, 0.1, 5.0], [12.8, 2.4, 11.0], [6, 0, 12, 8]) },
    { id: 'plat_tabard', name: '绯红骑士战裙徽', bone: 'torso', from: [6.2, -5.5, 5.0], to: [9.8, 0.6, 5.8], faces: boxFaces([6.2, -5.5, 5.0], [9.8, 0.6, 5.8], [12, 0, 16, 8]) },
    { id: 'plat_cape_main', name: '绯红皇家大披风', bone: 'torso', from: [3.4, -10.0, 10.8], to: [12.6, 10.6, 11.7], faces: boxFaces([3.4, -10.0, 10.8], [12.6, 10.6, 11.7], [12, 0, 16, 8]) },
    { id: 'plat_cape_gold_l', name: '披风左金镶边', bone: 'torso', from: [3.0, -10.3, 10.7], to: [4.2, 10.8, 11.9], faces: boxFaces([3.0, -10.3, 10.7], [4.2, 10.8, 11.9], [6, 0, 12, 8]) },
    { id: 'plat_cape_gold_r', name: '披风右金镶边', bone: 'torso', from: [11.8, -10.3, 10.7], to: [13.0, 10.8, 11.9], faces: boxFaces([11.8, -10.3, 10.7], [13.0, 10.8, 11.9], [6, 0, 12, 8]) },
    { id: 'plat_cape_gold_t', name: '披风黄金十字纹', bone: 'torso', from: [7.2, 3.0, 11.4], to: [8.8, 9.8, 12.1], faces: boxFaces([7.2, 3.0, 11.4], [8.8, 9.8, 12.1], [6, 0, 12, 8]) },

    // ARMS: Layered Spiked Platinum Pauldrons + Gauntlets
    { id: 'plat_pauldron_r', name: '右翼铂金重肩甲', bone: 'rightArm', from: [4.2, 6.2, 4.9], to: [10.8, 11.0, 11.1], rotation: { origin: [10.4, 8.5, 8], axis: 'z', angle: -22.5 }, faces: boxFaces([4.2, 6.2, 4.9], [10.8, 11.0, 11.1], [0, 0, 6, 8]) },
    { id: 'plat_pauldron_r_rim', name: '右肩金饰边', bone: 'rightArm', from: [4.0, 5.8, 4.7], to: [10.9, 6.9, 11.3], rotation: { origin: [10.4, 8.5, 8], axis: 'z', angle: -22.5 }, faces: boxFaces([4.0, 5.8, 4.7], [10.9, 6.9, 11.3], [6, 0, 12, 8]) },
    { id: 'plat_gauntlet_r', name: '右臂白金护腕', bone: 'rightArm', from: [5.3, -0.5, 5.3], to: [10.7, 3.5, 10.7], faces: boxFaces([5.3, -0.5, 5.3], [10.7, 3.5, 10.7], [0, 0, 6, 8]) },

    { id: 'plat_pauldron_l', name: '左翼铂金重肩甲', bone: 'leftArm', from: [5.2, 6.2, 4.9], to: [11.8, 11.0, 11.1], rotation: { origin: [5.6, 8.5, 8], axis: 'z', angle: 22.5 }, faces: boxFaces([5.2, 6.2, 4.9], [11.8, 11.0, 11.1], [0, 0, 6, 8]) },
    { id: 'plat_pauldron_l_rim', name: '左肩金饰边', bone: 'leftArm', from: [5.1, 5.8, 4.7], to: [12.0, 6.9, 11.3], rotation: { origin: [5.6, 8.5, 8], axis: 'z', angle: 22.5 }, faces: boxFaces([5.1, 5.8, 4.7], [12.0, 6.9, 11.3], [6, 0, 12, 8]) },
    { id: 'plat_gauntlet_l', name: '左臂白金护腕', bone: 'leftArm', from: [5.3, -0.5, 5.3], to: [10.7, 3.5, 10.7], faces: boxFaces([5.3, -0.5, 5.3], [10.7, 3.5, 10.7], [0, 0, 6, 8]) },

    // LEGS: Greaves & Gold Boots
    { id: 'plat_leg_r', name: '右腿铂金护胫', bone: 'rightLeg', from: [5.4, 4.2, 5.4], to: [10.6, 11.8, 10.6], faces: boxFaces([5.4, 4.2, 5.4], [10.6, 11.8, 10.6], [0, 0, 6, 8]) },
    { id: 'plat_boot_r', name: '右金边重战靴', bone: 'rightLeg', from: [5.2, -0.1, 5.0], to: [10.8, 4.2, 10.8], faces: boxFaces([5.2, -0.1, 5.0], [10.8, 4.2, 10.8], [6, 0, 12, 8]) },
    { id: 'plat_leg_l', name: '左腿铂金护胫', bone: 'leftLeg', from: [5.4, 4.2, 5.4], to: [10.6, 11.8, 10.6], faces: boxFaces([5.4, 4.2, 5.4], [10.6, 11.8, 10.6], [0, 0, 6, 8]) },
    { id: 'plat_boot_l', name: '左金边重战靴', bone: 'leftLeg', from: [5.2, -0.1, 5.0], to: [10.8, 4.2, 10.8], faces: boxFaces([5.2, -0.1, 5.0], [10.8, 4.2, 10.8], [6, 0, 12, 8]) },
  ];

  const weaponKit = buildStandardWeaponKit('platinum', theme, 40101, [
    { kind: 'sword', name: '铂金剑', defaultScale: 1.0 },
    { kind: 'bow', name: '铂金圣光弓', defaultScale: 1.05 },
    { kind: 'crossbow', name: '铂金连弩', defaultScale: 1.0 },
    { kind: 'trident', name: '铂金三叉戟', defaultScale: 1.08 },
    { kind: 'pickaxe', name: '铂金镐', defaultScale: 1.0 },
    { kind: 'axe', name: '铂金斧', defaultScale: 1.0 },
    { kind: 'shovel', name: '铂金铲', defaultScale: 1.0 },
    { kind: 'hoe', name: '铂金锄', defaultScale: 1.0 },
    { kind: 'scythe', name: '铂金战镰', defaultScale: 1.05 },
    { kind: 'hammer', name: '铂金圣锤', defaultScale: 1.05 },
    { kind: 'spear', name: '铂金圣枪', defaultScale: 1.1 },
    { kind: 'shield', name: '皇家纹章盾', defaultScale: 1.0 },
    { kind: 'elytra', name: '圣骑流光翅', defaultScale: 1.0 },
    { kind: 'totem', name: '圣光图腾', defaultScale: 0.9 },
    { kind: 'ingot', name: '铂金锭', defaultScale: 0.78 },
    { kind: 'crystal', name: '铂金原石', defaultScale: 0.85 },
  ]);

  return {
    id: 'preset_platinum_paladin',
    name: 'platinum_paladin_set',
    displayName: '铂金全套 (3D 圣骑时装 + 武器套装)',
    namespace: 'cosmetics',
    category: 'suit',
    targetVersion: '1.21.11',
    pluginFormat: 'customcrops_craftengine',
    baseMaterial: 'minecraft:paper',
    customModelDataStart: 40101,
    equippableHead: true,
    renderMode: 'display_entity',
    suitTheme: theme,
    weaponKit,
    updatedAt: Date.now(),
    stages: [
      {
        id: 'stage_0',
        stageIndex: 0,
        label: '全套时装模型',
        modelKey: 'platinum_paladin_set',
        customModelData: 40101,
        textureSize: 64,
        textureDataUrl: texUrl,
        model: {
          credit: 'Generated by BlockCraft Studio',
          texture_size: [64, 64],
          textures: { '0': 'cosmetics:item/platinum_paladin_set', particle: 'cosmetics:item/platinum_paladin_set' },
          elements,
          display: makeDisplay('suit'),
        },
      },
    ],
  };
}

/**
 * 3. 虚空钢全套 (Voidsteel Rift Armor + Twin Horns & Back Fins)
 */
function buildVoidsteelAssassinSuitPreset(): MinecraftModelProject {
  const theme: SuitPaletteTheme = {
    primary: '#7c3aed',
    secondary: '#1e1b4b',
    trim: '#cbd5e1',
    accent: '#ddd6fe',
    glow: '#f472b6',
    hairColor: '#fde047',
  };

  const palette: PixelRegionBlueprint[] = [
    { uvRect: [0, 0, 6, 8], baseColor: '#4c1d95', accentColor: '#8b5cf6', pattern: 'metal', outline: true },
    { uvRect: [6, 0, 12, 8], baseColor: '#1e1b4b', accentColor: '#6d28d9', pattern: 'stripe', outline: true },
    { uvRect: [12, 0, 16, 8], baseColor: '#cbd5e1', accentColor: '#ffffff', pattern: 'metal', outline: true },
    { uvRect: [0, 8, 8, 16], baseColor: '#e879f9', accentColor: '#67e8f9', pattern: 'crystal', outline: true, sparkle: true },
    { uvRect: [8, 8, 16, 16], baseColor: '#312e81', accentColor: '#a78bfa', pattern: 'metal', outline: true },
  ];
  const texUrl = renderBlueprintToDataUrl(64, palette, 703);

  const elements: MinecraftElement[] = [
    // HEAD: Horned Voidsteel Open-Face Helm + Rift Gem
    { id: 'void_helm_top', name: '虚空战盔顶甲', bone: 'head', from: [3.2, 5.4, 3.2], to: [12.8, 9.2, 12.8], faces: boxFaces([3.2, 5.4, 3.2], [12.8, 9.2, 12.8], [0, 0, 6, 8]) },
    { id: 'void_helm_back', name: '战盔后护颈', bone: 'head', from: [3.3, 0.2, 9.8], to: [12.7, 6.2, 12.8], faces: boxFaces([3.3, 0.2, 9.8], [12.7, 6.2, 12.8], [6, 0, 12, 8]) },
    { id: 'void_helm_cheek_r', name: '右颊护板', bone: 'head', from: [2.8, 0.6, 3.4], to: [4.2, 5.8, 10.6], faces: boxFaces([2.8, 0.6, 3.4], [4.2, 5.8, 10.6], [8, 8, 16, 16]) },
    { id: 'void_helm_cheek_l', name: '左颊护板', bone: 'head', from: [11.8, 0.6, 3.4], to: [13.2, 5.8, 10.6], faces: boxFaces([11.8, 0.6, 3.4], [13.2, 5.8, 10.6], [8, 8, 16, 16]) },
    { id: 'void_helm_gem', name: '虚空额心棱晶', bone: 'head', from: [7.0, 6.6, 2.5], to: [9.0, 8.6, 3.6], rotation: { origin: [8, 7.6, 3], axis: 'z', angle: 45 }, faces: boxFaces([7, 6.6, 2.5], [9, 8.6, 3.6], [0, 8, 8, 16]), emissive: true },
    { id: 'void_horn_r', name: '右虚空龙角', bone: 'head', from: [2.6, 8.6, 6.8], to: [4.2, 13.8, 8.6], rotation: { origin: [3.4, 8.8, 7.6], axis: 'z', angle: 22.5 }, faces: boxFaces([2.6, 8.6, 6.8], [4.2, 13.8, 8.6], [0, 8, 8, 16]), emissive: true },
    { id: 'void_horn_l', name: '左虚空龙角', bone: 'head', from: [11.8, 8.6, 6.8], to: [13.4, 13.8, 8.6], rotation: { origin: [12.6, 8.8, 7.6], axis: 'z', angle: -22.5 }, faces: boxFaces([11.8, 8.6, 6.8], [13.4, 13.8, 8.6], [0, 8, 8, 16]), emissive: true },

    // TORSO: Segmented Voidsteel Cuirass + Glowing Rift Core + Back Cloak Fins
    { id: 'void_chest', name: '虚空裂隙胸甲', bone: 'torso', from: [3.3, 2.2, 5.2], to: [12.7, 11.9, 10.8], faces: boxFaces([3.3, 2.2, 5.2], [12.7, 11.9, 10.8], [0, 0, 6, 8]) },
    { id: 'void_rib_trim', name: '胸甲银钢护条', bone: 'torso', from: [3.1, 9.8, 5.0], to: [12.9, 11.5, 11.0], faces: boxFaces([3.1, 9.8, 5.0], [12.9, 11.5, 11.0], [12, 0, 16, 8]) },
    { id: 'void_chest_core', name: '胸口裂隙核晶', bone: 'torso', from: [6.7, 6.0, 4.5], to: [9.3, 8.6, 5.5], rotation: { origin: [8, 7.3, 5], axis: 'z', angle: 45 }, faces: boxFaces([6.7, 6.0, 4.5], [9.3, 8.6, 5.5], [0, 8, 8, 16]), emissive: true },
    { id: 'void_belt', name: '虚空战甲束腰', bone: 'torso', from: [3.2, 0.1, 5.0], to: [12.8, 2.3, 11.0], faces: boxFaces([3.2, 0.1, 5.0], [12.8, 2.3, 11.0], [6, 0, 12, 8]) },
    { id: 'void_back_wing_l', name: '背后裂隙翼刃左', bone: 'torso', from: [8.8, -6.2, 11.0], to: [12.2, 8.6, 11.8], rotation: { origin: [9.4, 8.0, 11.4], axis: 'x', angle: 22.5 }, faces: boxFaces([8.8, -6.2, 11.0], [12.2, 8.6, 11.8], [0, 0, 6, 8]) },
    { id: 'void_back_wing_r', name: '背后裂隙翼刃右', bone: 'torso', from: [3.8, -6.2, 11.0], to: [7.2, 8.6, 11.8], rotation: { origin: [6.6, 8.0, 11.4], axis: 'x', angle: 22.5 }, faces: boxFaces([3.8, -6.2, 11.0], [7.2, 8.6, 11.8], [0, 0, 6, 8]) },
    { id: 'void_back_glow', name: '脊背能量光棘', bone: 'torso', from: [7.2, 2.8, 11.2], to: [8.8, 9.6, 12.6], faces: boxFaces([7.2, 2.8, 11.2], [8.8, 9.6, 12.6], [0, 8, 8, 16]), emissive: true },

    // ARMS: Stepped Voidsteel Pauldrons + Glowing Edge Cuffs
    { id: 'void_pauldron_r', name: '右肩虚空重甲', bone: 'rightArm', from: [4.2, 6.2, 4.9], to: [10.8, 11.0, 11.1], rotation: { origin: [10.2, 8.5, 8], axis: 'z', angle: -22.5 }, faces: boxFaces([4.2, 6.2, 4.9], [10.8, 11.0, 11.1], [0, 0, 6, 8]) },
    { id: 'void_pauldron_r_fin', name: '右肩结晶尖刺', bone: 'rightArm', from: [3.6, 9.4, 6.6], to: [5.2, 12.6, 9.4], rotation: { origin: [4.6, 9.6, 8], axis: 'z', angle: 22.5 }, faces: boxFaces([3.6, 9.4, 6.6], [5.2, 12.6, 9.4], [0, 8, 8, 16]), emissive: true },
    { id: 'void_cuff_r', name: '右臂虚空护腕', bone: 'rightArm', from: [5.3, -0.5, 5.3], to: [10.7, 3.6, 10.7], faces: boxFaces([5.3, -0.5, 5.3], [10.7, 3.6, 10.7], [8, 8, 16, 16]) },

    { id: 'void_pauldron_l', name: '左肩虚空重甲', bone: 'leftArm', from: [5.2, 6.2, 4.9], to: [11.8, 11.0, 11.1], rotation: { origin: [5.8, 8.5, 8], axis: 'z', angle: 22.5 }, faces: boxFaces([5.2, 6.2, 4.9], [11.8, 11.0, 11.1], [0, 0, 6, 8]) },
    { id: 'void_pauldron_l_fin', name: '左肩结晶尖刺', bone: 'leftArm', from: [10.8, 9.4, 6.6], to: [12.4, 12.6, 9.4], rotation: { origin: [11.4, 9.6, 8], axis: 'z', angle: -22.5 }, faces: boxFaces([10.8, 9.4, 6.6], [12.4, 12.6, 9.4], [0, 8, 8, 16]), emissive: true },
    { id: 'void_cuff_l', name: '左臂虚空护腕', bone: 'leftArm', from: [5.3, -0.5, 5.3], to: [10.7, 3.6, 10.7], faces: boxFaces([5.3, -0.5, 5.3], [10.7, 3.6, 10.7], [8, 8, 16, 16]) },

    // LEGS: Greaves + Glowing Magenta Knee Runes + Boots
    { id: 'void_leg_r', name: '右腿虚空重胫', bone: 'rightLeg', from: [5.4, 4.2, 5.4], to: [10.6, 11.8, 10.6], faces: boxFaces([5.4, 4.2, 5.4], [10.6, 11.8, 10.6], [0, 0, 6, 8]) },
    { id: 'void_knee_r', name: '右膝虚空亮晶', bone: 'rightLeg', from: [6.8, 5.2, 4.9], to: [9.2, 7.4, 5.8], faces: boxFaces([6.8, 5.2, 4.9], [9.2, 7.4, 5.8], [0, 8, 8, 16]), emissive: true },
    { id: 'void_boot_r', name: '右足虚空战靴', bone: 'rightLeg', from: [5.2, -0.1, 5.0], to: [10.8, 4.2, 10.8], faces: boxFaces([5.2, -0.1, 5.0], [10.8, 4.2, 10.8], [6, 0, 12, 8]) },

    { id: 'void_leg_l', name: '左腿虚空重胫', bone: 'leftLeg', from: [5.4, 4.2, 5.4], to: [10.6, 11.8, 10.6], faces: boxFaces([5.4, 4.2, 5.4], [10.6, 11.8, 10.6], [0, 0, 6, 8]) },
    { id: 'void_knee_l', name: '左膝虚空亮晶', bone: 'leftLeg', from: [6.8, 5.2, 4.9], to: [9.2, 7.4, 5.8], faces: boxFaces([6.8, 5.2, 4.9], [9.2, 7.4, 5.8], [0, 8, 8, 16]), emissive: true },
    { id: 'void_boot_l', name: '左足虚空战靴', bone: 'leftLeg', from: [5.2, -0.1, 5.0], to: [10.8, 4.2, 10.8], faces: boxFaces([5.2, -0.1, 5.0], [10.8, 4.2, 10.8], [6, 0, 12, 8]) },
  ];

  const weaponKit = buildStandardWeaponKit('voidsteel', theme, 40201, [
    { kind: 'sword', name: '虚空裂隙剑', defaultScale: 1.0 },
    { kind: 'bow', name: '虚空裂隙弓', defaultScale: 1.05 },
    { kind: 'crossbow', name: '虚空裂隙弩', defaultScale: 1.0 },
    { kind: 'trident', name: '虚空三叉戟', defaultScale: 1.08 },
    { kind: 'pickaxe', name: '虚空战镐', defaultScale: 1.0 },
    { kind: 'axe', name: '虚空战斧', defaultScale: 1.0 },
    { kind: 'shovel', name: '虚空工铲', defaultScale: 1.0 },
    { kind: 'hoe', name: '虚空秘锄', defaultScale: 1.0 },
    { kind: 'staff', name: '虚空法杖', defaultScale: 1.05 },
    { kind: 'scythe', name: '虚空镰刀', defaultScale: 1.05 },
    { kind: 'hammer', name: '虚空重锤', defaultScale: 1.05 },
    { kind: 'spear', name: '虚空长枪', defaultScale: 1.1 },
    { kind: 'shield', name: '虚空壁垒盾', defaultScale: 1.0 },
    { kind: 'elytra', name: '虚空裂隙翅', defaultScale: 1.0 },
    { kind: 'totem', name: '虚空图腾', defaultScale: 0.9 },
    { kind: 'crystal', name: '虚空结晶', defaultScale: 0.85 },
  ]);

  return {
    id: 'preset_voidsteel_assassin',
    name: 'voidsteel_assassin_set',
    displayName: '虚空钢全套 (3D 战盔时装 + 裂隙武器套)',
    namespace: 'cosmetics',
    category: 'suit',
    targetVersion: '1.21.11',
    pluginFormat: 'customcrops_craftengine',
    baseMaterial: 'minecraft:paper',
    customModelDataStart: 40201,
    equippableHead: true,
    renderMode: 'display_entity',
    suitTheme: theme,
    weaponKit,
    updatedAt: Date.now(),
    stages: [
      {
        id: 'stage_0',
        stageIndex: 0,
        label: '全套时装模型',
        modelKey: 'voidsteel_assassin_set',
        customModelData: 40201,
        textureSize: 64,
        textureDataUrl: texUrl,
        model: {
          credit: 'Generated by BlockCraft Studio',
          texture_size: [64, 64],
          textures: { '0': 'cosmetics:item/voidsteel_assassin_set', particle: 'cosmetics:item/voidsteel_assassin_set' },
          elements,
          display: makeDisplay('suit'),
        },
      },
    ],
  };
}

/**
 * 4. CustomCrops v3.6.58 黄金圣女果 4 阶段作物
 */
function buildGoldenTomatoPreset(): MinecraftModelProject {
  const palette: PixelRegionBlueprint[] = [
    { uvRect: [0, 0, 4, 8], baseColor: '#7c5333', accentColor: '#4e321c', pattern: 'wood', outline: true },
    { uvRect: [4, 0, 10, 6], baseColor: '#3f7d20', accentColor: '#7ed957', pattern: 'leaf', silhouette: 'leaf_cutout', outline: true },
    { uvRect: [10, 0, 14, 6], baseColor: '#2d6a2e', accentColor: '#56b847', pattern: 'gradient_v', outline: true },
    { uvRect: [14, 0, 16, 4], baseColor: '#fef08a', accentColor: '#f59e0b', pattern: 'crystal', silhouette: 'flower_cutout', outline: false, sparkle: true },
    { uvRect: [0, 8, 5, 13], baseColor: '#f59e0b', accentColor: '#fef08a', pattern: 'crystal', silhouette: 'rounded', outline: true, sparkle: true },
    { uvRect: [5, 8, 10, 13], baseColor: '#4ade80', accentColor: '#16a34a', pattern: 'noise', silhouette: 'rounded', outline: true },
    { uvRect: [10, 8, 16, 16], baseColor: '#5c4033', accentColor: '#3a2419', pattern: 'noise', outline: true },
  ];
  const texUrl = renderBlueprintToDataUrl(64, palette, 101);

  const soilBase: MinecraftElement[] = [
    { id: 'soil_0', name: '耕作土基', from: [3.5, 0, 3.5], to: [12.5, 1.0, 12.5], faces: boxFaces([3.5, 0, 3.5], [12.5, 1, 12.5], [10, 8, 16, 16]) },
    { id: 'soil_mound', name: '中心土丘', from: [5.5, 1.0, 5.5], to: [10.5, 1.8, 10.5], faces: boxFaces([5.5, 1, 5.5], [10.5, 1.8, 10.5], [10, 8, 16, 16]) },
  ];

  const stage0: MinecraftElement[] = [
    ...soilBase,
    { id: 'sprout_stem', name: '嫩芽主茎', from: [7.5, 1.5, 7.5], to: [8.5, 4.6, 8.5], faces: boxFaces([7.5, 1.5, 7.5], [8.5, 4.6, 8.5], [10, 0, 14, 6]) },
    { id: 'sprout_leaf_l', name: '左子叶', from: [4.2, 3.8, 6.6], to: [7.7, 4.0, 9.4], rotation: { origin: [7.7, 3.9, 8], axis: 'z', angle: 22.5 }, faces: fullPlaneFaces([4, 0, 10, 6]) },
    { id: 'sprout_leaf_r', name: '右子叶', from: [8.3, 3.8, 6.6], to: [11.8, 4.0, 9.4], rotation: { origin: [8.3, 3.9, 8], axis: 'z', angle: -22.5 }, faces: fullPlaneFaces([4, 0, 10, 6]) },
  ];

  const stage1: MinecraftElement[] = [
    ...soilBase,
    { id: 'stake_l', name: '左木支架', from: [3.2, 0, 7.5], to: [4.1, 11.5, 8.4], faces: boxFaces([3.2, 0, 7.5], [4.1, 11.5, 8.4], [0, 0, 4, 8]) },
    { id: 'stake_r', name: '右木支架', from: [11.9, 0, 7.5], to: [12.8, 11.5, 8.4], faces: boxFaces([11.9, 0, 7.5], [12.8, 11.5, 8.4], [0, 0, 4, 8]) },
    { id: 'stem_mid', name: '主蔓枝干', from: [7.4, 1.5, 7.4], to: [8.6, 9.8, 8.6], faces: boxFaces([7.4, 1.5, 7.4], [8.6, 9.8, 8.6], [10, 0, 14, 6]) },
    { id: 'leaf_f', name: '前层锯齿叶', from: [5.8, 6.2, 3.5], to: [10.2, 6.4, 7.6], rotation: { origin: [8, 6.3, 7.6], axis: 'x', angle: 22.5 }, faces: fullPlaneFaces([4, 0, 10, 6]) },
    { id: 'leaf_b', name: '后层锯齿叶', from: [5.8, 7.4, 8.4], to: [10.2, 7.6, 12.5], rotation: { origin: [8, 7.5, 8.4], axis: 'x', angle: -22.5 }, faces: fullPlaneFaces([4, 0, 10, 6]) },
  ];

  const stage2: MinecraftElement[] = [
    ...stage1,
    { id: 'crossbar_low', name: '下横杆', from: [3.4, 6.8, 7.6], to: [12.6, 7.5, 8.3], faces: boxFaces([3.4, 6.8, 7.6], [12.6, 7.5, 8.3], [0, 0, 4, 8]) },
    { id: 'crossbar_top', name: '顶横杆', from: [3.4, 10.6, 7.6], to: [12.6, 11.4, 8.3], faces: boxFaces([3.4, 10.6, 7.6], [12.6, 11.4, 8.3], [0, 0, 4, 8]) },
    { id: 'stem_top', name: '顶梢主蔓', from: [7.5, 9.6, 7.5], to: [8.5, 14.5, 8.5], faces: boxFaces([7.5, 9.6, 7.5], [8.5, 14.5, 8.5], [10, 0, 14, 6]) },
    { id: 'blossom_1', name: '金花花冠 1', from: [4.6, 8.2, 5.2], to: [6.4, 8.4, 7.0], rotation: { origin: [5.5, 8.3, 6.1], axis: 'x', angle: 22.5 }, faces: fullPlaneFaces([14, 0, 16, 4]), emissive: true },
    { id: 'bud_1', name: '青涩幼果 1', from: [4.8, 4.8, 5.4], to: [6.5, 6.5, 7.1], faces: boxFaces([4.8, 4.8, 5.4], [6.5, 6.5, 7.1], [5, 8, 10, 13]) },
    { id: 'bud_2', name: '青涩幼果 2', from: [9.5, 8.8, 8.6], to: [11.2, 10.5, 10.3], faces: boxFaces([9.5, 8.8, 8.6], [11.2, 10.5, 10.3], [5, 8, 10, 13]) },
  ];

  const stage3: MinecraftElement[] = [
    ...stage1,
    { id: 'crossbar_low3', name: '下横杆', from: [3.3, 6.8, 7.6], to: [12.7, 7.5, 8.3], faces: boxFaces([3.3, 6.8, 7.6], [12.7, 7.5, 8.3], [0, 0, 4, 8]) },
    { id: 'crossbar_top3', name: '顶横杆', from: [3.3, 10.8, 7.6], to: [12.7, 11.6, 8.3], faces: boxFaces([3.3, 10.8, 7.6], [12.7, 11.6, 8.3], [0, 0, 4, 8]) },
    { id: 'stem_top_3', name: '茂盛主茎', from: [7.4, 9.6, 7.4], to: [8.6, 15.6, 8.6], faces: boxFaces([7.4, 9.6, 7.4], [8.6, 15.6, 8.6], [10, 0, 14, 6]) },
    { id: 'canopy_leaf_1', name: '冠层大叶左', from: [2.8, 12.2, 5.4], to: [7.6, 12.4, 10.2], rotation: { origin: [7.6, 12.3, 8], axis: 'z', angle: 22.5 }, faces: fullPlaneFaces([4, 0, 10, 6]) },
    { id: 'canopy_leaf_2', name: '冠层大叶右', from: [8.4, 12.6, 5.4], to: [13.2, 12.8, 10.2], rotation: { origin: [8.4, 12.7, 8], axis: 'z', angle: -22.5 }, faces: fullPlaneFaces([4, 0, 10, 6]) },
    { id: 'canopy_leaf_top', name: '顶冠嫩叶', from: [5.4, 14.8, 5.6], to: [10.6, 15.0, 10.4], rotation: { origin: [8, 14.9, 8], axis: 'y', angle: 45 }, faces: fullPlaneFaces([4, 0, 10, 6]) },
    { id: 'calyx_1', name: '果蒂 1', from: [5.2, 7.3, 5.7], to: [6.2, 8.0, 6.7], faces: boxFaces([5.2, 7.3, 5.7], [6.2, 8.0, 6.7], [10, 0, 14, 6]) },
    { id: 'gold_fruit_1', name: '黄金圣女果 1', from: [4.4, 4.9, 4.9], to: [7.0, 7.5, 7.5], faces: boxFaces([4.4, 4.9, 4.9], [7.0, 7.5, 7.5], [0, 8, 5, 13]), emissive: true },
    { id: 'calyx_2', name: '果蒂 2', from: [9.9, 11.4, 9.1], to: [10.9, 12.1, 10.1], faces: boxFaces([9.9, 11.4, 9.1], [10.9, 12.1, 10.1], [10, 0, 14, 6]) },
    { id: 'gold_fruit_2', name: '黄金圣女果 2', from: [9.1, 9.0, 8.3], to: [11.7, 11.6, 10.9], faces: boxFaces([9.1, 9.0, 8.3], [11.7, 11.6, 10.9], [0, 8, 5, 13]), emissive: true },
    { id: 'gold_fruit_3', name: '黄金圣女果 3', from: [5.2, 9.8, 9.0], to: [7.4, 12.0, 11.2], faces: boxFaces([5.2, 9.8, 9.0], [7.4, 12.0, 11.2], [0, 8, 5, 13]), emissive: true },
    { id: 'blossom_top', name: '顶端金花', from: [9.2, 13.8, 5.2], to: [11.2, 14.0, 7.2], rotation: { origin: [10.2, 13.9, 6.2], axis: 'z', angle: -22.5 }, faces: fullPlaneFaces([14, 0, 16, 4]), emissive: true },
  ];

  const stageSpecs = [
    { label: 'Stage 0 · 幼苗期', key: 'golden_tomato_stage_0', elements: stage0 },
    { label: 'Stage 1 · 抽蔓期', key: 'golden_tomato_stage_1', elements: stage1 },
    { label: 'Stage 2 · 开花幼果', key: 'golden_tomato_stage_2', elements: stage2 },
    { label: 'Stage 3 · 黄金成熟', key: 'golden_tomato_stage_3', elements: stage3 },
  ];

  return {
    id: 'preset_golden_tomato',
    name: 'golden_tomato',
    displayName: '黄金圣女果 (CustomCrops 4阶段高精)',
    namespace: 'customcrops',
    category: 'crop',
    subType: 'crop',
    targetVersion: '1.21.11',
    pluginFormat: 'customcrops_craftengine',
    baseMaterial: 'minecraft:paper',
    customModelDataStart: 10001,
    equippableHead: false,
    renderMode: 'display_entity',
    updatedAt: Date.now(),
    stages: stageSpecs.map((s, idx) => ({
      id: `stage_${idx}`,
      stageIndex: idx,
      label: s.label,
      modelKey: s.key,
      customModelData: 10001 + idx,
      textureSize: 64,
      textureDataUrl: texUrl,
      model: {
        credit: 'Generated by BlockCraft Studio',
        texture_size: [64, 64],
        textures: { '0': `customcrops:item/${s.key}`, particle: `customcrops:item/${s.key}` },
        elements: s.elements,
        display: makeDisplay('crop'),
      },
    })),
  };
}

function buildCopperSprinklerPreset(): MinecraftModelProject {
  const palette: PixelRegionBlueprint[] = [
    { uvRect: [0, 0, 8, 8], baseColor: '#c26b3d', accentColor: '#e89b6c', pattern: 'metal', outline: true },
    { uvRect: [8, 0, 16, 8], baseColor: '#475569', accentColor: '#94a3b8', pattern: 'metal', outline: true },
    { uvRect: [0, 8, 8, 16], baseColor: '#d97706', accentColor: '#fde047', pattern: 'metal', outline: true },
    { uvRect: [8, 8, 16, 16], baseColor: '#06b6d4', accentColor: '#a5f3fc', pattern: 'crystal', outline: true, sparkle: true },
  ];
  const texUrl = renderBlueprintToDataUrl(64, palette, 202);
  const elements: MinecraftElement[] = [
    { id: 'base_plate', name: '铸铁底座', from: [2.5, 0, 2.5], to: [13.5, 1.5, 13.5], faces: boxFaces([2.5, 0, 2.5], [13.5, 1.5, 13.5], [8, 0, 16, 8]) },
    { id: 'collar_lower', name: '下法兰盘', from: [4.2, 1.5, 4.2], to: [11.8, 2.6, 11.8], faces: boxFaces([4.2, 1.5, 4.2], [11.8, 2.6, 11.8], [0, 8, 8, 16]) },
    { id: 'tank_body', name: '红铜锅炉桶', from: [5.0, 2.6, 5.0], to: [11.0, 7.6, 11.0], faces: boxFaces([5, 2.6, 5], [11, 7.6, 11], [0, 0, 8, 8]) },
    { id: 'water_core', name: '发光水能窗', from: [5.6, 3.4, 4.7], to: [10.4, 6.6, 11.3], faces: boxFaces([5.6, 3.4, 4.7], [10.4, 6.6, 11.3], [8, 8, 16, 16]), emissive: true },
    { id: 'brass_ring', name: '黄铜加压环', from: [4.4, 7.2, 4.4], to: [11.6, 8.6, 11.6], faces: boxFaces([4.4, 7.2, 4.4], [11.6, 8.6, 11.6], [0, 8, 8, 16]) },
    { id: 'rotor_hub', name: '涡轮旋转轴', from: [6.4, 8.6, 6.4], to: [9.6, 11.6, 9.6], faces: boxFaces([6.4, 8.6, 6.4], [9.6, 11.6, 9.6], [8, 0, 16, 8]) },
    { id: 'arm_ns', name: '南北高压喷臂', from: [7.3, 9.6, 1.2], to: [8.7, 10.7, 14.8], rotation: { origin: [8, 10.1, 8], axis: 'y', angle: 22.5 }, faces: boxFaces([7.3, 9.6, 1.2], [8.7, 10.7, 14.8], [0, 0, 8, 8]) },
    { id: 'arm_ew', name: '东西高压喷臂', from: [1.2, 9.6, 7.3], to: [14.8, 10.7, 8.7], rotation: { origin: [8, 10.1, 8], axis: 'y', angle: 22.5 }, faces: boxFaces([1.2, 9.6, 7.3], [14.8, 10.7, 8.7], [0, 0, 8, 8]) },
    { id: 'cap_finial', name: '顶压阀门', from: [6.8, 11.6, 6.8], to: [9.2, 13.0, 9.2], faces: boxFaces([6.8, 11.6, 6.8], [9.2, 13, 9.2], [0, 8, 8, 16]) },
  ];

  return {
    id: 'preset_copper_sprinkler',
    name: 'copper_sprinkler',
    displayName: '红铜蒸汽自动洒水器 (CustomCrops)',
    namespace: 'customcrops',
    category: 'tool',
    subType: 'sprinkler',
    targetVersion: '1.21.11',
    pluginFormat: 'customcrops_craftengine',
    baseMaterial: 'minecraft:paper',
    customModelDataStart: 10201,
    equippableHead: false,
    renderMode: 'display_entity',
    updatedAt: Date.now(),
    stages: [
      {
        id: 'stage_0',
        stageIndex: 0,
        label: '高精成品',
        modelKey: 'copper_sprinkler',
        customModelData: 10201,
        textureSize: 64,
        textureDataUrl: texUrl,
        model: {
          credit: 'Generated by BlockCraft Studio',
          texture_size: [64, 64],
          textures: { '0': 'customcrops:item/copper_sprinkler', particle: 'customcrops:item/copper_sprinkler' },
          elements,
          display: makeDisplay('tool'),
        },
      },
    ],
  };
}

export const BUILTIN_PRESETS: MinecraftModelProject[] = [
  buildAncientGoldGunnerPreset(),
  buildAstralMageSuitPreset(),
  buildPlatinumPaladinSuitPreset(),
  buildVoidsteelAssassinSuitPreset(),
  buildGoldenTomatoPreset(),
  buildCopperSprinklerPreset(),
];
