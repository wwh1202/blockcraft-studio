import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArmorBone,
  DisplayPose,
  DisplayTransform,
  FaceDirection,
  MinecraftElement,
  MinecraftModelJson,
  OffHandItemKind,
  ShowcaseMotionState,
  ShowcaseViewMode,
  SuitPaletteTheme,
  WeaponKitItem,
} from '../types/minecraft';
import { generatePlayerSkinDataUrl } from '../utils/pixelEngine';
import {
  createBackHaloRingTexture,
  createChargeRingTexture,
  createEnchantGlintTexture,
  createFloorMagicCircleTexture,
  createMuzzleFlashTexture,
  createShockwaveRingTexture,
  createSlashCrescentTexture,
  createTargetBoardTexture,
} from '../utils/magicVfx';
import { soundEngine } from '../utils/soundEngine';

interface Viewport3DProps {
  model: MinecraftModelJson;
  textureDataUrl: string;
  selectedElementId: string | null;
  onSelectElement: (id: string | null) => void;
  pose: DisplayPose;
  explodedFactor: number;
  showGrid: boolean;
  cameraResetSignal: number;
  viewMode: ShowcaseViewMode;
  isSuitProject: boolean;
  suitTheme?: SuitPaletteTheme;
  activeKitItem?: WeaponKitItem | null;
  handScale: number;
  motionState: ShowcaseMotionState;
  showMagicHalo: boolean;
  showTargetDummy: boolean;
  showElytra: boolean;
  offHandItem: OffHandItemKind;
  animSpeed: number;
  weaponCharged?: boolean;
  onConsumeCharge?: () => void;
  swingTrigger: number;
  burstTrigger: number;
  reloadTrigger: number;
  onTargetHit?: (totalHits: number) => void;
  zoomDeltaSignal?: { id: number; factor: number };
}

const FACE_ORDER: FaceDirection[] = ['east', 'west', 'up', 'down', 'south', 'north'];

function applyMinecraftFaceUvs(
  geometry: THREE.BoxGeometry,
  element: MinecraftElement,
): void {
  const uvAttr = geometry.attributes.uv as THREE.BufferAttribute;

  FACE_ORDER.forEach((dir, faceIdx) => {
    const face = element.faces[dir];
    const baseVertex = faceIdx * 4;
    if (!face || !Array.isArray(face.uv) || face.uv.length !== 4) {
      for (let i = 0; i < 4; i++) {
        uvAttr.setXY(baseVertex + i, 0, 0);
      }
      return;
    }

    const [u1raw, v1raw, u2raw, v2raw] = face.uv;
    const u1 = u1raw / 16;
    const u2 = u2raw / 16;
    const vTop = 1 - v1raw / 16;
    const vBot = 1 - v2raw / 16;

    const coords: Array<[number, number]> = [
      [u1, vTop],
      [u2, vTop],
      [u1, vBot],
      [u2, vBot],
    ];

    const rot = face.rotation || 0;
    const shifts = (rot / 90) % 4;
    const rotated =
      shifts === 0
        ? coords
        : shifts === 1
          ? [coords[2], coords[0], coords[3], coords[1]]
          : shifts === 2
            ? [coords[3], coords[2], coords[1], coords[0]]
            : [coords[1], coords[3], coords[0], coords[2]];

    for (let i = 0; i < 4; i++) {
      uvAttr.setXY(baseVertex + i, rotated[i][0], rotated[i][1]);
    }
  });

  uvAttr.needsUpdate = true;
}

function applyPlayerSkinBoxUvs(
  geometry: THREE.BoxGeometry,
  texX: number,
  texY: number,
  w: number,
  h: number,
  d: number,
): void {
  const uvAttr = geometry.attributes.uv as THREE.BufferAttribute;

  const rects: Record<FaceDirection, [number, number, number, number]> = {
    up: [texX + d, texY, texX + d + w, texY + d],
    down: [texX + d + w, texY, texX + d + w + w, texY + d],
    west: [texX, texY + d, texX + d, texY + d + h],
    north: [texX + d, texY + d, texX + d + w, texY + d + h],
    east: [texX + d + w, texY + d, texX + d + w + d, texY + d + h],
    south: [texX + d + w + d, texY + d, texX + d + w + d + w, texY + d + h],
  };

  FACE_ORDER.forEach((dir, faceIdx) => {
    const [x1, y1, x2, y2] = rects[dir];
    const u1 = x1 / 64;
    const u2 = x2 / 64;
    const vTop = 1 - y1 / 64;
    const vBot = 1 - y2 / 64;
    const baseVertex = faceIdx * 4;
    const coords: Array<[number, number]> = [
      [u1, vTop],
      [u2, vTop],
      [u1, vBot],
      [u2, vBot],
    ];
    for (let i = 0; i < 4; i++) {
      uvAttr.setXY(baseVertex + i, coords[i][0], coords[i][1]);
    }
  });
  uvAttr.needsUpdate = true;
}

function buildExtrudedItemGeometryFromImage(img: HTMLImageElement): THREE.BufferGeometry {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.BoxGeometry(0.1, 0.1, 0.1);

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const unit = 1 / 16;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const templateBox = new THREE.BoxGeometry(unit, unit, unit);
  const tPos = templateBox.attributes.position;
  const tNorm = templateBox.attributes.normal;
  const tIdx = templateBox.index!;
  const tmpColor = new THREE.Color();

  let vertOffset = 0;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const off = (py * size + px) * 4;
      if (data[off + 3] < 32) continue;

      tmpColor.setRGB(data[off] / 255, data[off + 1] / 255, data[off + 2] / 255, THREE.SRGBColorSpace);

      const wx = (px - 7.5) * unit;
      const wy = (15 - py - 7.5) * unit;
      const wz = 0;

      for (let i = 0; i < tPos.count; i++) {
        positions.push(tPos.getX(i) + wx, tPos.getY(i) + wy, tPos.getZ(i) + wz);
        normals.push(tNorm.getX(i), tNorm.getY(i), tNorm.getZ(i));
        colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
      }
      for (let i = 0; i < tIdx.count; i++) {
        indices.push(tIdx.getX(i) + vertOffset);
      }
      vertOffset += tPos.count;
    }
  }

  templateBox.dispose();

  if (vertOffset === 0) {
    return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _vec3 = new THREE.Vector3();

const BONE_LOCAL_OFFSET_PX: Record<ArmorBone, [number, number, number]> = {
  head: [8, 0, 8],
  torso: [8, 0, 8],
  rightArm: [8, 10, 8],
  leftArm: [8, 10, 8],
  rightLeg: [8, 12, 8],
  leftLeg: [8, 12, 8],
};

interface AnimatedWeaponSubpart {
  animPart: NonNullable<MinecraftElement['animPart']>;
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  model,
  textureDataUrl,
  selectedElementId,
  onSelectElement,
  pose,
  explodedFactor,
  showGrid,
  cameraResetSignal,
  viewMode,
  isSuitProject,
  suitTheme,
  activeKitItem,
  handScale,
  motionState,
  showMagicHalo,
  showTargetDummy,
  showElytra,
  offHandItem,
  animSpeed,
  weaponCharged = false,
  onConsumeCharge,
  swingTrigger,
  burstTrigger,
  reloadTrigger,
  onTargetHit,
  zoomDeltaSignal,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const onTargetHitRef = useRef(onTargetHit);
  onTargetHitRef.current = onTargetHit;
  const onConsumeChargeRef = useRef(onConsumeCharge);
  onConsumeChargeRef.current = onConsumeCharge;

  const propsRef = useRef({
    model,
    textureDataUrl,
    selectedElementId,
    onSelectElement,
    pose,
    explodedFactor,
    showGrid,
    viewMode,
    isSuitProject,
    suitTheme,
    activeKitItem,
    handScale,
    motionState,
    showMagicHalo,
    showTargetDummy,
    showElytra,
    offHandItem,
    animSpeed,
    weaponCharged,
  });
  propsRef.current = {
    model,
    textureDataUrl,
    selectedElementId,
    onSelectElement,
    pose,
    explodedFactor,
    showGrid,
    viewMode,
    isSuitProject,
    suitTheme,
    activeKitItem,
    handScale,
    motionState,
    showMagicHalo,
    showTargetDummy,
    showElytra,
    offHandItem,
    animSpeed,
    weaponCharged,
  };

  const sceneApiRef = useRef<{
    rebuildModel: () => void;
    rebuildHeldWeapon: () => void;
    updateTexture: () => void;
    updatePlayerSkin: () => void;
    updateVfxTheme: () => void;
    updateSelection: () => void;
    updateGrid: () => void;
    resetCamera: () => void;
    triggerSwing: () => void;
    triggerBurst: () => void;
    triggerReload: () => void;
    zoomBy: (factor: number) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f1115);
    scene.fog = new THREE.FogExp2(0x0f1115, 0.028);

    const camera = new THREE.PerspectiveCamera(width / height < 0.85 ? 45 : 40, width / height, 0.05, 100);
    camera.position.set(-1.35, 1.72, -4.45);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.38);
    keyLight.position.set(-3.2, 5.2, -3.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 16;
      keyLight.shadow.camera.left = -2.8;
      keyLight.shadow.camera.right = 2.8;
      keyLight.shadow.camera.top = 3.2;
      keyLight.shadow.camera.bottom = -1.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.68);
    rimLight.position.set(3.2, 2.8, 3.5);
    scene.add(rimLight);

    // Ground & Grid
    const gridGroup = new THREE.Group();
    const outerGrid = new THREE.GridHelper(6, 12, 0x2d3548, 0x1b202b);
    outerGrid.position.y = -0.002;
    gridGroup.add(outerGrid);

    const blockBorderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.004, 1));
    const blockBorderMat = new THREE.LineBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.35,
    });
    const blockBorder = new THREE.LineSegments(blockBorderGeo, blockBorderMat);
    blockBorder.position.y = 0.002;
    gridGroup.add(blockBorder);
    scene.add(gridGroup);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.001;
    scene.add(contactShadow);

    // === Floor Rotating Magic Rune Circle ===
    let floorCircleTex: THREE.Texture | null = null;
    const floorCircleGeo = new THREE.PlaneGeometry(2.35, 2.35);
    const floorCircleMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const floorCircleMesh = new THREE.Mesh(floorCircleGeo, floorCircleMat);
    floorCircleMesh.rotation.x = -Math.PI / 2;
    floorCircleMesh.position.y = 0.006;
    scene.add(floorCircleMesh);

    // === Ambient Rising Halo Particles ===
    const PARTICLE_COUNT = 28;
    const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
    const particleSeeds: Array<{ angle: number; radius: number; speed: number; yOffset: number }> = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particleSeeds.push({
        angle: (i / PARTICLE_COUNT) * Math.PI * 2 + Math.random() * 0.4,
        radius: 0.55 + Math.random() * 0.58,
        speed: 0.25 + Math.random() * 0.42,
        yOffset: Math.random() * 2.2,
      });
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x67e8f9,
      size: 0.055,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particlePoints = new THREE.Points(particleGeo, particleMat);
    scene.add(particlePoints);

    // === Shared Materials ===
    const modelMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.66,
      metalness: 0.12,
      alphaTest: 0.2,
      transparent: false,
      side: THREE.DoubleSide,
    });

    const emissiveMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.52,
      roughness: 0.28,
      metalness: 0.18,
      alphaTest: 0.2,
      transparent: false,
      side: THREE.DoubleSide,
    });

    const weapon3dMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.18,
      alphaTest: 0.2,
      side: THREE.DoubleSide,
    });

    const weapon3dEmissiveMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.62,
      roughness: 0.25,
      metalness: 0.22,
      alphaTest: 0.2,
      side: THREE.DoubleSide,
    });

    const voxelWeaponMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.16,
    });

    const playerSkinMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.8,
      metalness: 0.02,
      alphaTest: 0.1,
      side: THREE.FrontSide,
    });

    const armorGlintMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const weaponGlintMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    // === 1. Articulated Minecraft Player Rig (facing -Z = front) ===
    const px = 1 / 16;
    const playerRig = new THREE.Group();
    scene.add(playerRig);

    const playerBodyRoot = new THREE.Group();
    playerRig.add(playerBodyRoot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(-2 * px, 12 * px, 0);
    const rightLegSkinGeo = new THREE.BoxGeometry(4 * px, 12 * px, 4 * px);
    applyPlayerSkinBoxUvs(rightLegSkinGeo, 0, 16, 4, 12, 4);
    const rightLegSkinMesh = new THREE.Mesh(rightLegSkinGeo, playerSkinMaterial);
    rightLegSkinMesh.position.set(0, -6 * px, 0);
    rightLegSkinMesh.castShadow = !isSoftwareGl;
    rightLegPivot.add(rightLegSkinMesh);
    playerBodyRoot.add(rightLegPivot);

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(2 * px, 12 * px, 0);
    const leftLegSkinGeo = new THREE.BoxGeometry(4 * px, 12 * px, 4 * px);
    applyPlayerSkinBoxUvs(leftLegSkinGeo, 16, 48, 4, 12, 4);
    const leftLegSkinMesh = new THREE.Mesh(leftLegSkinGeo, playerSkinMaterial);
    leftLegSkinMesh.position.set(0, -6 * px, 0);
    leftLegSkinMesh.castShadow = !isSoftwareGl;
    leftLegPivot.add(leftLegSkinMesh);
    playerBodyRoot.add(leftLegPivot);

    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 12 * px, 0);
    const torsoSkinGeo = new THREE.BoxGeometry(8 * px, 12 * px, 4 * px);
    applyPlayerSkinBoxUvs(torsoSkinGeo, 16, 16, 8, 12, 4);
    const torsoSkinMesh = new THREE.Mesh(torsoSkinGeo, playerSkinMaterial);
    torsoSkinMesh.position.set(0, 6 * px, 0);
    torsoSkinMesh.castShadow = !isSoftwareGl;
    torsoPivot.add(torsoSkinMesh);
    playerBodyRoot.add(torsoPivot);

    // Back Arcane Rune Halo Ring mounted cleanly behind Torso (+Z)
    let backHaloTex: THREE.Texture | null = null;
    const backHaloGeo = new THREE.PlaneGeometry(1.12, 1.12);
    const backHaloMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const backHaloMesh = new THREE.Mesh(backHaloGeo, backHaloMat);
    backHaloMesh.position.set(0, 7 * px, 6.4 * px);
    torsoPivot.add(backHaloMesh);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 24 * px, 0);
    const headSkinGeo = new THREE.BoxGeometry(8 * px, 8 * px, 8 * px);
    applyPlayerSkinBoxUvs(headSkinGeo, 0, 0, 8, 8, 8);
    const headSkinMesh = new THREE.Mesh(headSkinGeo, playerSkinMaterial);
    headSkinMesh.position.set(0, 4 * px, 0);
    headSkinMesh.castShadow = !isSoftwareGl;
    headPivot.add(headSkinMesh);
    playerBodyRoot.add(headPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.rotation.order = 'YXZ';
    rightArmPivot.position.set(-6 * px, 22 * px, 0);
    const rightArmSkinGeo = new THREE.BoxGeometry(4 * px, 12 * px, 4 * px);
    applyPlayerSkinBoxUvs(rightArmSkinGeo, 40, 16, 4, 12, 4);
    const rightArmSkinMesh = new THREE.Mesh(rightArmSkinGeo, playerSkinMaterial);
    rightArmSkinMesh.position.set(0, -4 * px, 0);
    rightArmSkinMesh.castShadow = !isSoftwareGl;
    rightArmPivot.add(rightArmSkinMesh);
    playerBodyRoot.add(rightArmPivot);

    const rightHandGrip = new THREE.Group();
    rightHandGrip.position.set(0, -10 * px, 1.5 * px);
    rightArmPivot.add(rightHandGrip);

    // Exact inverse rotation container (ZXY) for two-handed rifle aiming along -Z
    const rifleAimPivot = new THREE.Group();
    rifleAimPivot.rotation.order = 'ZXY';
    rightHandGrip.add(rifleAimPivot);

    const leftArmPivot = new THREE.Group();
    leftArmPivot.rotation.order = 'YXZ';
    leftArmPivot.position.set(6 * px, 22 * px, 0);
    const leftArmSkinGeo = new THREE.BoxGeometry(4 * px, 12 * px, 4 * px);
    applyPlayerSkinBoxUvs(leftArmSkinGeo, 32, 48, 4, 12, 4);
    const leftArmSkinMesh = new THREE.Mesh(leftArmSkinGeo, playerSkinMaterial);
    leftArmSkinMesh.position.set(0, -4 * px, 0);
    leftArmSkinMesh.castShadow = !isSoftwareGl;
    leftArmPivot.add(leftArmSkinMesh);
    playerBodyRoot.add(leftArmPivot);

    // === Articulated Back Elytra ("鞘翅") & Off-Hand ("盾牌 / 不死图腾") Rigs ===
    const gearDarkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.65,
      roughness: 0.35,
    });
    const gearPrimaryMat = new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      metalness: 0.45,
      roughness: 0.38,
    });
    const gearTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.82,
      roughness: 0.24,
    });
    const gearGlowMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.85,
      metalness: 0.3,
      roughness: 0.2,
    });

    const staticRigGeos: THREE.BufferGeometry[] = [];
    const addGearBox = (
      parent: THREE.Object3D,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      withGlint = false,
      rx = 0,
      ry = 0,
      rz = 0,
    ): THREE.Mesh => {
      const geo = new THREE.BoxGeometry(w * px, h * px, d * px);
      staticRigGeos.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x * px, y * px, z * px);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = !isSoftwareGl;
      parent.add(mesh);
      if (withGlint) {
        const glint = new THREE.Mesh(geo, armorGlintMaterial);
        glint.position.copy(mesh.position);
        glint.rotation.copy(mesh.rotation);
        glint.scale.setScalar(1.015);
        parent.add(glint);
      }
      return mesh;
    };

    // Back-mounted Articulated 3D Elytra Rig on torsoPivot
    const elytraMount = new THREE.Group();
    elytraMount.position.set(0, 10.6 * px, 4.1 * px);
    torsoPivot.add(elytraMount);
    addGearBox(elytraMount, 3.8, 2.8, 1.4, 0, -0.4, -0.3, gearDarkMat);
    addGearBox(elytraMount, 2.2, 1.4, 1.8, 0, -0.4, 0.2, gearTrimMat);

    const leftElytraPivot = new THREE.Group();
    leftElytraPivot.rotation.order = 'YXZ';
    leftElytraPivot.position.set(1.8 * px, 0, 0);
    elytraMount.add(leftElytraPivot);

    const rightElytraPivot = new THREE.Group();
    rightElytraPivot.rotation.order = 'YXZ';
    rightElytraPivot.position.set(-1.8 * px, 0, 0);
    elytraMount.add(rightElytraPivot);

    const buildElytraWing = (pivot: THREE.Group, sign: 1 | -1) => {
      addGearBox(pivot, 1.8, 1.8, 1.4, sign * 0.4, 0, 0, gearTrimMat);
      addGearBox(pivot, 7.6, 1.5, 1.0, sign * 3.8, -1.2, 0.1, gearDarkMat, true, 0, 0, sign * -0.18);
      addGearBox(pivot, 8.6, 13.5, 0.72, sign * 4.2, -7.8, 0.35, gearPrimaryMat, true, 0, 0, sign * -0.06);
      addGearBox(pivot, 9.2, 1.3, 0.95, sign * 4.4, -1.0, 0.35, gearTrimMat, false, 0, 0, sign * -0.06);
      addGearBox(pivot, 2.0, 14.4, 0.95, sign * 8.1, -8.1, 0.35, gearTrimMat, false, 0, 0, sign * -0.06);
      addGearBox(pivot, 5.2, 9.4, 0.88, sign * 4.3, -8.6, 0.42, gearGlowMat, false, 0, 0, sign * -0.06);
      addGearBox(pivot, 4.4, 3.6, 0.72, sign * 3.1, -15.2, 0.35, gearTrimMat, false, 0, 0, sign * -0.08);
    };
    buildElytraWing(leftElytraPivot, 1);
    buildElytraWing(rightElytraPivot, -1);

    // Off-Hand Equipment Rig on leftArmPivot (Shield & Totem of Undying)
    const offHandGrip = new THREE.Group();
    offHandGrip.position.set(0, -8.8 * px, -0.4 * px);
    leftArmPivot.add(offHandGrip);

    const offHandShieldGroup = new THREE.Group();
    offHandShieldGroup.position.set(2.5 * px, 0.2 * px, -0.4 * px);
    offHandShieldGroup.rotation.y = Math.PI * 0.5;
    offHandGrip.add(offHandShieldGroup);
    addGearBox(offHandShieldGroup, 1.6, 5.0, 1.8, 0, 0, 1.4, gearDarkMat);
    addGearBox(offHandShieldGroup, 10.2, 13.0, 1.2, 0, 0, 0.3, gearDarkMat);
    addGearBox(offHandShieldGroup, 9.4, 11.6, 0.8, 0, 0.2, -0.45, gearPrimaryMat, true);
    addGearBox(offHandShieldGroup, 11.0, 1.4, 1.5, 0, 6.2, -0.25, gearTrimMat);
    addGearBox(offHandShieldGroup, 7.2, 1.6, 1.5, 0, -6.1, -0.25, gearTrimMat);
    addGearBox(offHandShieldGroup, 1.4, 11.8, 1.5, 4.8, 0.2, -0.25, gearTrimMat);
    addGearBox(offHandShieldGroup, 1.4, 11.8, 1.5, -4.8, 0.2, -0.25, gearTrimMat);
    addGearBox(offHandShieldGroup, 3.8, 3.8, 0.9, 0, 0.4, -0.85, gearGlowMat, false, 0, 0, Math.PI * 0.25);

    const offHandTotemGroup = new THREE.Group();
    offHandTotemGroup.position.set(0.3 * px, 0.4 * px, -1.6 * px);
    offHandTotemGroup.scale.setScalar(0.68);
    offHandGrip.add(offHandTotemGroup);
    addGearBox(offHandTotemGroup, 4.2, 1.4, 2.2, 0, -3.6, 0, gearDarkMat);
    addGearBox(offHandTotemGroup, 4.8, 5.6, 2.4, 0, -0.2, 0, gearTrimMat, true);
    addGearBox(offHandTotemGroup, 5.6, 3.8, 2.8, 0, 4.2, 0, gearTrimMat, true);
    addGearBox(offHandTotemGroup, 3.8, 2.6, 1.4, 3.8, 0.6, 0, gearPrimaryMat, false, 0, 0, 0.35);
    addGearBox(offHandTotemGroup, 3.8, 2.6, 1.4, -3.8, 0.6, 0, gearPrimaryMat, false, 0, 0, -0.35);
    addGearBox(offHandTotemGroup, 1.3, 1.2, 0.8, 1.4, 4.3, -1.3, gearGlowMat);
    addGearBox(offHandTotemGroup, 1.3, 1.2, 0.8, -1.4, 4.3, -1.3, gearGlowMat);
    addGearBox(offHandTotemGroup, 2.2, 2.2, 2.8, 0, 0.2, -0.3, gearGlowMat, false, 0, 0, Math.PI * 0.25);

    const bonePivots: Record<ArmorBone, THREE.Group> = {
      head: headPivot,
      torso: torsoPivot,
      rightArm: rightArmPivot,
      leftArm: leftArmPivot,
      rightLeg: rightLegPivot,
      leftLeg: leftLegPivot,
    };

    // === 2. Standalone / Pose Pivot & Single Weapon Root ===
    const posePivot = new THREE.Group();
    scene.add(posePivot);

    const modelRoot = new THREE.Group();
    posePivot.add(modelRoot);

    const singleWeaponRoot = new THREE.Group();
    scene.add(singleWeaponRoot);

    const headRefGroup = new THREE.Group();
    const headBoxGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const headRefMesh = new THREE.Mesh(
      headBoxGeo,
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, transparent: true, opacity: 0.3 }),
    );
    headRefMesh.position.y = 0.25;
    headRefGroup.add(headRefMesh);
    headRefGroup.visible = false;
    scene.add(headRefGroup);

    const handRefGroup = new THREE.Group();
    const armRefGeo = new THREE.BoxGeometry(0.25, 0.75, 0.25);
    const armRefMesh = new THREE.Mesh(
      armRefGeo,
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, transparent: true, opacity: 0.28 }),
    );
    armRefMesh.position.set(0, -0.32, 0.22);
    armRefMesh.rotation.x = Math.PI / 2.2;
    handRefGroup.add(armRefMesh);
    handRefGroup.visible = false;
    scene.add(handRefGroup);

    // First-person arm + weapon view group (with dedicated Vanilla MC PoseStack swing pivot)
    const firstPersonGroup = new THREE.Group();
    scene.add(firstPersonGroup);
    const fpArmPivot = new THREE.Group();
    fpArmPivot.position.set(0.26, -0.26, -0.48);
    const fpSwingPivot = new THREE.Group();
    fpArmPivot.add(fpSwingPivot);
    const fpArmMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4 * px, 12 * px, 4 * px),
      playerSkinMaterial,
    );
    applyPlayerSkinBoxUvs(fpArmMesh.geometry as THREE.BoxGeometry, 40, 16, 4, 12, 4);
    fpArmMesh.position.set(0.05, -0.22, 0.24);
    fpArmMesh.rotation.set(1.24, 0.08, -0.16);
    fpSwingPivot.add(fpArmMesh);
    const fpWeaponMount = new THREE.Group();
    fpSwingPivot.add(fpWeaponMount);
    firstPersonGroup.add(fpArmPivot);
    firstPersonGroup.visible = false;

    // Pre-allocated math helpers for zero-GC Vanilla MC first-person & third-person swing kinematics
    const _axisX = new THREE.Vector3(1, 0, 0);
    const _axisY = new THREE.Vector3(0, 1, 0);
    const _axisZ = new THREE.Vector3(0, 0, 1);
    const _q1 = new THREE.Quaternion();
    const _q2 = new THREE.Quaternion();
    const _q3 = new THREE.Quaternion();
    const _q4 = new THREE.Quaternion();

    // === 3. 3D Shooting Practice Target Dummy (Minecraft Voxel Bullseye Stand) ===
    const TARGET_POS = new THREE.Vector3(-0.08, 0, -2.65);
    const TARGET_BULLSEYE_Y = 1.24;
    const targetDummyGroup = new THREE.Group();
    targetDummyGroup.position.copy(TARGET_POS);
    scene.add(targetDummyGroup);

    const targetWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c4d26, roughness: 0.85 });
    const targetIronMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.4 });
    const targetBoardTex = createTargetBoardTexture();
    const targetFaceMat = new THREE.MeshStandardMaterial({
      map: targetBoardTex,
      roughness: 0.6,
      emissive: 0xfef08a,
      emissiveIntensity: 0.0,
    });
    const targetBullseyeGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });

    const targetBaseGeo = new THREE.BoxGeometry(0.76, 0.08, 0.76);
    const targetBaseMesh = new THREE.Mesh(targetBaseGeo, targetWoodMat);
    targetBaseMesh.position.y = 0.04;
    targetBaseMesh.receiveShadow = !isSoftwareGl;
    targetDummyGroup.add(targetBaseMesh);

    const targetPostGeo = new THREE.BoxGeometry(0.14, 1.18, 0.14);
    const targetPostMesh = new THREE.Mesh(targetPostGeo, targetWoodMat);
    targetPostMesh.position.y = 0.62;
    targetPostMesh.castShadow = !isSoftwareGl;
    targetDummyGroup.add(targetPostMesh);

    const targetBoardPivot = new THREE.Group();
    targetBoardPivot.position.set(0, TARGET_BULLSEYE_Y, 0);
    targetDummyGroup.add(targetBoardPivot);

    const targetBackingGeo = new THREE.BoxGeometry(0.84, 0.84, 0.1);
    const targetBackingMesh = new THREE.Mesh(targetBackingGeo, targetWoodMat);
    targetBackingMesh.castShadow = !isSoftwareGl;
    targetBoardPivot.add(targetBackingMesh);

    const targetPlateGeo = new THREE.BoxGeometry(0.74, 0.74, 0.03);
    const targetPlateMesh = new THREE.Mesh(targetPlateGeo, targetFaceMat);
    targetPlateMesh.position.z = 0.06;
    targetBoardPivot.add(targetPlateMesh);

    const targetCoreGeo = new THREE.BoxGeometry(0.11, 0.11, 0.02);
    const targetCoreMesh = new THREE.Mesh(targetCoreGeo, targetBullseyeGlowMat);
    targetCoreMesh.position.z = 0.075;
    targetBoardPivot.add(targetCoreMesh);

    const targetWingGeo = new THREE.BoxGeometry(0.12, 0.42, 0.06);
    const targetWingL = new THREE.Mesh(targetWingGeo, targetIronMat);
    targetWingL.position.set(0.46, 0, 0);
    const targetWingR = new THREE.Mesh(targetWingGeo, targetIronMat);
    targetWingR.position.set(-0.46, 0, 0);
    targetBoardPivot.add(targetWingL, targetWingR);

    // === 4. Muzzle Flash, Dynamic Light, Projectiles & Impact Sparks ===
    let muzzleFlashTex: THREE.Texture | null = null;
    const muzzleFlashMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      opacity: 0.95,
    });
    const muzzleFlashGeo = new THREE.PlaneGeometry(0.38, 0.38);
    const muzzleFlashGroup = new THREE.Group();
    const mfPlane1 = new THREE.Mesh(muzzleFlashGeo, muzzleFlashMat);
    const mfPlane2 = new THREE.Mesh(muzzleFlashGeo, muzzleFlashMat);
    mfPlane2.rotation.z = Math.PI * 0.25;
    const mfPlane3 = new THREE.Mesh(muzzleFlashGeo, muzzleFlashMat);
    mfPlane3.rotation.y = Math.PI * 0.5;
    muzzleFlashGroup.add(mfPlane1, mfPlane2, mfPlane3);
    muzzleFlashGroup.visible = false;
    scene.add(muzzleFlashGroup);

    const muzzlePointLight = new THREE.PointLight(0x38bdf8, 0, 3.5);
    scene.add(muzzlePointLight);

    const projectileBoltGeo = new THREE.CylinderGeometry(0.022, 0.016, 0.42, 6);
    projectileBoltGeo.rotateX(Math.PI * 0.5);
    const projectileMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const projectileCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    // Shared 3D Suit-Themed Enchanted God-Arrow Geometries & Materials (Zero Wood, Head Strictly at -Z)
    const arrowShaftGeo = new THREE.BoxGeometry(0.022, 0.022, 0.62);
    const arrowCollarGeo = new THREE.BoxGeometry(0.044, 0.044, 0.046);
    const arrowHeadCoreGeo = new THREE.ConeGeometry(0.052, 0.19, 4);
    arrowHeadCoreGeo.rotateX(-Math.PI * 0.5);
    arrowHeadCoreGeo.rotateZ(Math.PI * 0.25);
    const arrowBarbGeo = new THREE.BoxGeometry(0.118, 0.018, 0.095);
    const arrowFletchGeo = new THREE.BoxGeometry(0.145, 0.014, 0.155);
    const arrowNockGeo = new THREE.BoxGeometry(0.038, 0.038, 0.048);
    const arrowTrailGeo = new THREE.BoxGeometry(0.012, 0.012, 0.56);

    const arrowShaftMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.68,
      roughness: 0.32,
    });
    const arrowTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.85,
      roughness: 0.22,
    });
    const arrowHeadGlowMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      metalness: 0.35,
      roughness: 0.15,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.15,
    });
    const arrowFletchMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      metalness: 0.6,
      roughness: 0.26,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
    });
    const arrowTrailMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    function createArrowMesh(withFlightTrail = false): THREE.Group {
      const arrow = new THREE.Group();
      const shaft = new THREE.Mesh(arrowShaftGeo, arrowShaftMat);
      const collarFront = new THREE.Mesh(arrowCollarGeo, arrowTrimMat);
      collarFront.position.z = -0.25;
      const collarBack = new THREE.Mesh(arrowCollarGeo, arrowTrimMat);
      collarBack.position.z = 0.18;

      const headCore = new THREE.Mesh(arrowHeadCoreGeo, arrowHeadGlowMat);
      headCore.position.z = -0.375;
      const barbH = new THREE.Mesh(arrowBarbGeo, arrowHeadGlowMat);
      barbH.position.z = -0.295;
      const barbV = new THREE.Mesh(arrowBarbGeo, arrowHeadGlowMat);
      barbV.position.z = -0.295;
      barbV.rotation.z = Math.PI * 0.5;

      const fletchH = new THREE.Mesh(arrowFletchGeo, arrowFletchMat);
      fletchH.position.z = 0.25;
      const fletchV = new THREE.Mesh(arrowFletchGeo, arrowFletchMat);
      fletchV.position.z = 0.25;
      fletchV.rotation.z = Math.PI * 0.5;

      const nockCore = new THREE.Mesh(arrowNockGeo, arrowHeadGlowMat);
      nockCore.position.z = 0.33;

      arrow.add(shaft, collarFront, collarBack, headCore, barbH, barbV, fletchH, fletchV, nockCore);

      if (withFlightTrail) {
        const trail = new THREE.Mesh(arrowTrailGeo, arrowTrailMat);
        trail.position.z = 0.60;
        arrow.add(trail);
      }
      return arrow;
    }

    // Sharp Tapered Crescent Slash, Expanding Shockwaves, Slam Spikes, Lightning & Spell Orbs
    let slashCrescentTex: THREE.Texture | null = null;
    let shockwaveRingTex: THREE.Texture | null = null;
    const vfxCrescentPlaneGeo = new THREE.PlaneGeometry(1.55, 1.55);
    const vfxShockwavePlaneGeo = new THREE.PlaneGeometry(1.25, 1.25);
    const vfxSpikeGeo = new THREE.ConeGeometry(0.11, 0.68, 4);
    vfxSpikeGeo.translate(0, 0.34, 0);
    const vfxBeamGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.0, 8);
    vfxBeamGeo.rotateX(Math.PI * 0.5);
    const vfxRuneOrbGeo = new THREE.OctahedronGeometry(0.13, 0);
    const vfxLightningSegGeo = new THREE.BoxGeometry(0.065, 0.48, 0.065);

    const vfxSlashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const vfxShockMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const vfxGlowSolidMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const vfxWhiteCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const activeVfx: Array<{
      obj: THREE.Object3D;
      vel: THREE.Vector3;
      rotVel: THREE.Vector3;
      startScale: number;
      endScale: number;
      life: number;
      maxLife: number;
      mat?: THREE.MeshBasicMaterial;
      isSpike?: boolean;
      targetImpact?: boolean;
    }> = [];

    const stuckArrows: Array<{ mesh: THREE.Group; life: number }> = [];

    // Weapon Charge Flowing Aura ("蓄力充能" Vortex Rings + Spiraling Energy Motes)
    let glintTex: THREE.Texture | null = null;
    let chargeRingTex: THREE.Texture | null = null;
    const chargeRingGeo = new THREE.PlaneGeometry(0.66, 0.66);
    const chargeRingMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      opacity: 0.85,
    });
    const chargeAuraGroup = new THREE.Group();
    const chargeRing1 = new THREE.Mesh(chargeRingGeo, chargeRingMat);
    const chargeRing2 = new THREE.Mesh(chargeRingGeo, chargeRingMat);
    chargeRing2.scale.setScalar(0.72);
    chargeRing2.position.z = 0.18;
    chargeAuraGroup.add(chargeRing1, chargeRing2);

    const CHARGE_MOTE_COUNT = 14;
    const chargeMoteGeo = new THREE.BoxGeometry(0.036, 0.036, 0.036);
    const chargeMoteMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const chargeMotes: THREE.Mesh[] = [];
    for (let i = 0; i < CHARGE_MOTE_COUNT; i++) {
      const mote = new THREE.Mesh(chargeMoteGeo, chargeMoteMat);
      chargeAuraGroup.add(mote);
      chargeMotes.push(mote);
    }
    chargeAuraGroup.visible = false;

    const activeProjectiles: Array<{
      mesh: THREE.Group;
      vel: THREE.Vector3;
      life: number;
      hitTarget: boolean;
      gravity: number;
      isArrow?: boolean;
      isCharged?: boolean;
    }> = [];

    const activeSparks: Array<{
      mesh: THREE.Mesh;
      vel: THREE.Vector3;
      life: number;
      maxLife: number;
    }> = [];

    let muzzleAnchor: THREE.Object3D | null = null;
    let bowNockedArrow: THREE.Group | null = null;
    const crossbowFanArrows: THREE.Group[] = [];
    let totalHitCount = 0;

    let activeTexture: THREE.Texture | null = null;
    let activeSkinTexture: THREE.Texture | null = null;
    let activeWeapon3dTexture: THREE.Texture | null = null;
    let weaponBuildTicket = 0;

    const elementEntries: Array<{
      id: string;
      bone?: ArmorBone;
      animateFloat?: boolean;
      wrapper: THREE.Group;
      mesh: THREE.Mesh;
      wireframe: THREE.LineSegments;
      basePos: THREE.Vector3;
      explodeDir: THREE.Vector3;
    }> = [];

    const heldWeaponEntries: THREE.Object3D[] = [];
    const weaponSubparts: AnimatedWeaponSubpart[] = [];

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.98, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.55;
    controls.maxDistance = 8.5;
    controls.maxPolarAngle = Math.PI * 0.68;
    controls.update();

    let currentExplode = 0;
    let currentPoseRot = new THREE.Euler(0, 0, 0);
    let currentPosePos = new THREE.Vector3(0, 0, 0);
    let currentPoseScale = new THREE.Vector3(1, 1, 1);

    let swingTimer = 0;
    let activeSwingDuration = 0.28;
    let activeSwingIsCharged = false;
    let meleeComboStep = 0;
    let pendingSlamVfx = false;
    let bowDrawTimer = 0;
    const BOW_DRAW_DURATION = 0.42;
    let bowReleased = true;
    let bowShotCharged = false;
    let muzzleFlashTimer = 0;
    let targetRecoilAngle = 0;
    let targetRecoilVel = 0;
    let targetFlashTimer = 0;
    const burstTimers: number[] = [];
    let reloadTimer = 0;
    const RELOAD_DURATION = 0.95;
    let walkPhase = 0;
    let idleClock = 0;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 70);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } catch {
        frameId = window.setTimeout(cb, 70);
      }
    }

    function clearHeldWeapons() {
      chargeAuraGroup.parent?.remove(chargeAuraGroup);
      const disposedGeos = new Set<THREE.BufferGeometry>([
        arrowShaftGeo,
        arrowCollarGeo,
        arrowHeadCoreGeo,
        arrowBarbGeo,
        arrowFletchGeo,
        arrowNockGeo,
        arrowTrailGeo,
        chargeRingGeo,
        chargeMoteGeo,
      ]);
      heldWeaponEntries.forEach((obj) => {
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh && !disposedGeos.has(child.geometry)) {
            disposedGeos.add(child.geometry);
            child.geometry.dispose();
          }
        });
        obj.parent?.remove(obj);
      });
      heldWeaponEntries.length = 0;
      weaponSubparts.length = 0;
      muzzleAnchor = null;
      bowNockedArrow = null;
      crossbowFanArrows.length = 0;
      stuckArrows.forEach((sa) => targetBoardPivot.remove(sa.mesh));
      stuckArrows.length = 0;
    }

    function create3dElementsGroup(
      elements: MinecraftElement[],
      matNormal: THREE.Material,
      matEmissive: THREE.Material,
    ): THREE.Group {
      const grp = new THREE.Group();
      elements.forEach((el) => {
        const w = Math.max(0.008, (el.to[0] - el.from[0]) * px);
        const h = Math.max(0.008, (el.to[1] - el.from[1]) * px);
        const d = Math.max(0.008, (el.to[2] - el.from[2]) * px);

        const cx = ((el.from[0] + el.to[0]) / 2 - 8) * px;
        const cy = ((el.from[1] + el.to[1]) / 2 - 8) * px;
        const cz = ((el.from[2] + el.to[2]) / 2 - 8) * px;

        const geo = new THREE.BoxGeometry(w, h, d);
        applyMinecraftFaceUvs(geo, el);

        const mesh = new THREE.Mesh(geo, el.emissive ? matEmissive : matNormal);
        mesh.castShadow = !isSoftwareGl;

        const glintMesh = new THREE.Mesh(geo, weaponGlintMaterial);
        glintMesh.scale.setScalar(1.012);

        const subWrapper = new THREE.Group();
        const rotPivot = new THREE.Group();

        if (el.rotation) {
          const ox = (el.rotation.origin[0] - 8) * px;
          const oy = (el.rotation.origin[1] - 8) * px;
          const oz = (el.rotation.origin[2] - 8) * px;
          rotPivot.position.set(ox, oy, oz);
          mesh.position.set(cx - ox, cy - oy, cz - oz);
          glintMesh.position.copy(mesh.position);
          const rad = THREE.MathUtils.degToRad(el.rotation.angle);
          if (el.rotation.axis === 'x') rotPivot.rotation.x = rad;
          if (el.rotation.axis === 'y') rotPivot.rotation.y = rad;
          if (el.rotation.axis === 'z') rotPivot.rotation.z = rad;
        } else {
          mesh.position.set(cx, cy, cz);
          glintMesh.position.copy(mesh.position);
        }

        rotPivot.add(mesh, glintMesh);
        subWrapper.add(rotPivot);
        grp.add(subWrapper);

        if (el.animPart) {
          const targetObj =
            el.animPart === 'bow_string_top' ||
            el.animPart === 'bow_string_bot' ||
            el.animPart === 'crossbow_string_l' ||
            el.animPart === 'crossbow_string_r'
              ? rotPivot
              : subWrapper;
          weaponSubparts.push({
            animPart: el.animPart,
            obj: targetObj,
            basePos: targetObj.position.clone(),
            baseRot: targetObj.rotation.clone(),
          });
        }
      });
      return grp;
    }

    function rebuildHeldWeapon() {
      clearHeldWeapons();
      const { activeKitItem: kit, handScale: hScale, viewMode: vMode, model: curModel } = propsRef.current;
      const ticket = ++weaponBuildTicket;

      if (!kit) {
        if (vMode === 'weapon_single') {
          const cloneGrp = create3dElementsGroup(curModel.elements, modelMaterial, emissiveMaterial);
          cloneGrp.position.set(0, 0.55, 0);
          cloneGrp.scale.setScalar(hScale);
          singleWeaponRoot.add(cloneGrp);
          heldWeaponEntries.push(cloneGrp);
        }
        requestRender();
        return;
      }

      const isRifle = kit.kind === 'rifle';
      const isBow = kit.kind === 'bow';
      const isCrossbow = kit.kind === 'crossbow';
      const isTwoHandRanged = isRifle || isBow || isCrossbow;
      const isLongShaft = kit.kind === 'spear' || kit.kind === 'trident' || kit.kind === 'staff';
      const mountTarget =
        vMode === 'weapon_single'
          ? singleWeaponRoot
          : vMode === 'firstperson'
            ? fpWeaponMount
            : isTwoHandRanged
              ? rifleAimPivot
              : rightHandGrip;

      if (kit.elements && kit.elements.length > 0 && kit.textureDataUrl) {
        const img = new Image();
        img.onload = () => {
          if (ticket !== weaponBuildTicket) return;
          if (activeWeapon3dTexture) activeWeapon3dTexture.dispose();
          const tex = new THREE.Texture(img);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.magFilter = THREE.NearestFilter;
          tex.minFilter = THREE.NearestFilter;
          tex.generateMipmaps = false;
          tex.needsUpdate = true;
          activeWeapon3dTexture = tex;
          weapon3dMaterial.map = tex;
          weapon3dMaterial.needsUpdate = true;
          weapon3dEmissiveMaterial.map = tex;
          weapon3dEmissiveMaterial.emissiveMap = tex;
          weapon3dEmissiveMaterial.needsUpdate = true;

          const grp = create3dElementsGroup(kit.elements!, weapon3dMaterial, weapon3dEmissiveMaterial);
          const anchor = new THREE.Object3D();
          anchor.position.set(0, isCrossbow ? 2.25 * px : 0.4 * px, isCrossbow ? -12.5 * px : -21.2 * px);

          // Attach weapon charge aura along the active barrel / blade axis
          if (isRifle || isCrossbow) {
            chargeAuraGroup.position.set(0, isCrossbow ? 0.14 : 0.25, -0.38);
            chargeAuraGroup.rotation.set(0, 0, 0);
          } else if (isBow) {
            chargeAuraGroup.position.set(0, 0.0, -0.16);
            chargeAuraGroup.rotation.set(0, 0, 0);
          } else if (kit.kind === 'shield' || kit.kind === 'elytra' || kit.kind === 'totem') {
            chargeAuraGroup.position.set(0, 0.05, -0.08);
            chargeAuraGroup.rotation.set(0, 0, 0);
          } else {
            chargeAuraGroup.position.set(0, 0.48, 0);
            chargeAuraGroup.rotation.set(Math.PI * 0.5, 0, 0);
          }
          grp.add(chargeAuraGroup);

          const attachCrossbowBolts = (parentGrp: THREE.Group, boltScale: number) => {
            // Primary bolt sits proudly ON TOP of the crossbow guide rail (y = 2.25 px > rail top 1.8 px)
            const nocked = createArrowMesh(false);
            nocked.position.set(0, 2.25 * px, -0.11);
            nocked.scale.setScalar(boltScale);
            parentGrp.add(nocked);
            bowNockedArrow = nocked;

            // Flanking Multishot fan bolts shown when weapon is Charged ("满蓄力三重连发")
            [-1, 1].forEach((side) => {
              const fanBolt = createArrowMesh(false);
              fanBolt.position.set(side * 0.075, 2.25 * px, -0.10);
              fanBolt.rotation.y = side * -0.18;
              fanBolt.scale.setScalar(boltScale * 0.92);
              fanBolt.visible = false;
              parentGrp.add(fanBolt);
              crossbowFanArrows.push(fanBolt);
            });
          };

          if (vMode === 'weapon_single') {
            const singleY =
              isLongShaft ? 0.52 : kit.kind === 'shield' || kit.kind === 'elytra' || kit.kind === 'totem' ? 0.72 : 0.64;
            const singleScale =
              isLongShaft ? 0.72 : kit.kind === 'elytra' ? 0.76 : kit.kind === 'shield' ? 0.86 : 0.88;
            grp.position.set(0, singleY, 0);
            grp.rotation.set(0, isTwoHandRanged ? Math.PI * 0.28 : Math.PI * 0.24, 0);
            grp.scale.setScalar(hScale * singleScale);
            if (isCrossbow) {
              attachCrossbowBolts(grp, 0.86);
            } else if (isBow) {
              const nocked = createArrowMesh(false);
              nocked.position.set(0.05 * px, 0, -0.02);
              nocked.scale.setScalar(0.88);
              grp.add(nocked);
              bowNockedArrow = nocked;
            }
            grp.add(anchor);
            muzzleAnchor = anchor;
          } else if (vMode === 'firstperson') {
            if (isRifle) {
              grp.position.set(-0.04, 0.12, -0.04);
              grp.rotation.set(0.02, 0.08, 0);
              grp.scale.setScalar(hScale * 0.54);
              grp.add(anchor);
              muzzleAnchor = anchor;
            } else if (isCrossbow) {
              grp.position.set(-0.04, 0.04, -0.04);
              grp.rotation.set(0.02, 0.08, 0);
              grp.scale.setScalar(hScale * 0.56);
              attachCrossbowBolts(grp, 0.86);
              const boltTip = new THREE.Object3D();
              boltTip.position.set(0, 2.25 * px, -0.45);
              grp.add(boltTip);
              muzzleAnchor = boltTip;
            } else if (isBow) {
              grp.position.set(-0.04, 0.04, -0.05);
              grp.rotation.set(0.02, 0.08, -0.06);
              grp.scale.setScalar(hScale * 0.54);
              const nocked = createArrowMesh(false);
              nocked.position.set(0.05 * px, 0, -0.02);
              nocked.scale.setScalar(0.88);
              grp.add(nocked);
              bowNockedArrow = nocked;
              const arrowTip = new THREE.Object3D();
              arrowTip.position.set(0.05 * px, 0, -0.38);
              grp.add(arrowTip);
              muzzleAnchor = arrowTip;
            } else {
              grp.position.set(0, -0.02, -0.02);
              grp.rotation.set(kit.kind === 'shield' ? -0.1 : -0.42, kit.kind === 'shield' ? 0.52 : 0.22, 0.14);
              grp.scale.setScalar(hScale * (isLongShaft ? 0.36 : 0.44));
            }
          } else {
            if (isRifle) {
              const gripWrapper = new THREE.Group();
              grp.position.set(0, 3.8 * px, -1.8 * px);
              gripWrapper.add(grp);
              gripWrapper.scale.setScalar(hScale * 0.72);
              gripWrapper.position.set(0.04, -0.01, -0.04);
              gripWrapper.rotation.set(0, -0.14, 0);
              grp.add(anchor);
              muzzleAnchor = anchor;
              mountTarget.add(gripWrapper);
              heldWeaponEntries.push(gripWrapper);
              requestRender();
              return;
            } else if (isCrossbow) {
              grp.position.set(0.02, 0.01, -0.05);
              grp.rotation.set(0, -0.06, 0);
              grp.scale.setScalar(hScale * 0.78);
              attachCrossbowBolts(grp, 0.88);
              const boltTip = new THREE.Object3D();
              boltTip.position.set(0, 2.25 * px, -0.45);
              grp.add(boltTip);
              muzzleAnchor = boltTip;
            } else if (isBow) {
              grp.position.set(0, 0.02, -0.05);
              grp.rotation.set(0, 0, 0);
              grp.scale.setScalar(hScale * 0.85);
              const nocked = createArrowMesh(false);
              nocked.position.set(0.05 * px, 0, -0.02);
              nocked.scale.setScalar(0.88);
              grp.add(nocked);
              bowNockedArrow = nocked;
              const arrowTip = new THREE.Object3D();
              arrowTip.position.set(0.05 * px, 0, -0.38);
              grp.add(arrowTip);
              muzzleAnchor = arrowTip;
            } else if (kit.kind === 'shield') {
              grp.rotation.set(0, -Math.PI * 0.35, 0);
              grp.position.set(-0.04, 0.03, -0.05);
              grp.scale.setScalar(hScale * 0.68);
            } else {
              grp.rotation.set(-Math.PI * 0.34, 0, 0);
              grp.position.set(0, 0.02, -0.02);
              grp.scale.setScalar(hScale * (isLongShaft ? 0.62 : 0.74));
            }
          }
          mountTarget.add(grp);
          heldWeaponEntries.push(grp);
          requestRender();
        };
        img.src = kit.textureDataUrl;
      } else if (kit.iconDataUrl) {
        const img = new Image();
        img.onload = () => {
          if (ticket !== weaponBuildTicket) return;
          const geo = buildExtrudedItemGeometryFromImage(img);
          const mesh = new THREE.Mesh(geo, voxelWeaponMaterial);
          mesh.castShadow = !isSoftwareGl;

          const tiltGroup = new THREE.Group();
          tiltGroup.add(mesh);

          const wrapper = new THREE.Group();
          wrapper.add(tiltGroup);

          if (vMode === 'weapon_single') {
            wrapper.position.set(0, 0.72, 0);
            wrapper.scale.setScalar(hScale * 1.18);
          } else if (vMode === 'firstperson') {
            mesh.position.set(5.6 * px, 5.6 * px, 0);
            tiltGroup.rotation.z = -0.16;
            wrapper.position.set(0.0, 0.04, -0.04);
            wrapper.rotation.set(0.14, Math.PI * 0.42, -0.18);
            wrapper.scale.setScalar(hScale * 0.56);
          } else {
            mesh.position.set(5.6 * px, 5.6 * px, 0);
            tiltGroup.rotation.z = -0.18;
            wrapper.rotation.set(0, Math.PI * 0.5, 0);
            wrapper.position.set(0, 0, -0.01);
            wrapper.scale.setScalar(hScale * 0.88);
          }

          mountTarget.add(wrapper);
          heldWeaponEntries.push(wrapper);
          requestRender();
        };
        img.src = kit.iconDataUrl;
      }
    }

    function clearModel() {
      const disposedGeos = new Set<THREE.BufferGeometry>();
      elementEntries.forEach((e) => {
        if (!disposedGeos.has(e.mesh.geometry)) {
          disposedGeos.add(e.mesh.geometry);
          e.mesh.geometry.dispose();
        }
        e.wireframe.geometry.dispose();
        (e.wireframe.material as THREE.Material).dispose();
        e.wrapper.parent?.remove(e.wrapper);
      });
      elementEntries.length = 0;
    }

    function rebuildModel() {
      clearModel();
      const elements = propsRef.current.model.elements || [];
      const usePlayerRig =
        propsRef.current.isSuitProject &&
        (propsRef.current.viewMode === 'player_3d' || propsRef.current.viewMode === 'firstperson');

      elements.forEach((el) => {
        const w = Math.max(0.008, (el.to[0] - el.from[0]) * px);
        const h = Math.max(0.008, (el.to[1] - el.from[1]) * px);
        const d = Math.max(0.008, (el.to[2] - el.from[2]) * px);

        const bone = el.bone;
        const offset = usePlayerRig && bone ? BONE_LOCAL_OFFSET_PX[bone] : [8, 0, 8];

        const cx = ((el.from[0] + el.to[0]) / 2 - offset[0]) * px;
        const cy = ((el.from[1] + el.to[1]) / 2 - offset[1]) * px;
        const cz = ((el.from[2] + el.to[2]) / 2 - offset[2]) * px;

        const geo = new THREE.BoxGeometry(w, h, d);
        applyMinecraftFaceUvs(geo, el);

        const mat = el.emissive ? emissiveMaterial : modelMaterial;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = !isSoftwareGl;
        mesh.receiveShadow = !isSoftwareGl;
        mesh.layers.enable(1);
        mesh.userData.elementId = el.id;

        const armorGlintMesh = new THREE.Mesh(geo, armorGlintMaterial);
        armorGlintMesh.scale.setScalar(1.012);

        const wireGeo = new THREE.EdgesGeometry(geo);
        const wireMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, linewidth: 1 });
        const wireframe = new THREE.LineSegments(wireGeo, wireMat);
        wireframe.visible = el.id === propsRef.current.selectedElementId;
        mesh.add(wireframe);

        const wrapper = new THREE.Group();
        const rotPivot = new THREE.Group();

        if (el.rotation && el.rotation.angle !== 0) {
          const ox = (el.rotation.origin[0] - offset[0]) * px;
          const oy = (el.rotation.origin[1] - offset[1]) * px;
          const oz = (el.rotation.origin[2] - offset[2]) * px;
          rotPivot.position.set(ox, oy, oz);
          mesh.position.set(cx - ox, cy - oy, cz - oz);
          armorGlintMesh.position.copy(mesh.position);
          const rad = THREE.MathUtils.degToRad(el.rotation.angle);
          if (el.rotation.axis === 'x') rotPivot.rotation.x = rad;
          if (el.rotation.axis === 'y') rotPivot.rotation.y = rad;
          if (el.rotation.axis === 'z') rotPivot.rotation.z = rad;
        } else {
          mesh.position.set(cx, cy, cz);
          armorGlintMesh.position.copy(mesh.position);
        }

        rotPivot.add(mesh, armorGlintMesh);
        wrapper.add(rotPivot);

        if (usePlayerRig && bone && bonePivots[bone]) {
          bonePivots[bone].add(wrapper);
        } else {
          modelRoot.add(wrapper);
        }

        const explodeDir = new THREE.Vector3(cx, cy - 0.3, cz);
        if (explodeDir.lengthSq() < 0.001) explodeDir.set(0, 1, 0);
        explodeDir.normalize();

        elementEntries.push({
          id: el.id,
          bone,
          animateFloat: Boolean(el.animateFloat),
          wrapper,
          mesh,
          wireframe,
          basePos: new THREE.Vector3(0, 0, 0),
          explodeDir,
        });
      });

      requestRender();
    }

    function updateTexture() {
      const url = propsRef.current.textureDataUrl;
      if (!url) return;
      const img = new Image();
      img.onload = () => {
        if (activeTexture) activeTexture.dispose();
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;
        activeTexture = tex;
        modelMaterial.map = tex;
        modelMaterial.needsUpdate = true;
        emissiveMaterial.map = tex;
        emissiveMaterial.emissiveMap = tex;
        emissiveMaterial.needsUpdate = true;
        requestRender();
      };
      img.src = url;
    }

    function updatePlayerSkin() {
      const t = propsRef.current.suitTheme;
      const skinUrl = generatePlayerSkinDataUrl(
        t?.hairColor || '#fde047',
        t?.secondary || '#1e293b',
      );
      if (!skinUrl) return;
      const img = new Image();
      img.onload = () => {
        if (activeSkinTexture) activeSkinTexture.dispose();
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;
        activeSkinTexture = tex;
        playerSkinMaterial.map = tex;
        playerSkinMaterial.needsUpdate = true;
        requestRender();
      };
      img.src = skinUrl;
    }

    function updateVfxTheme() {
      const t = propsRef.current.suitTheme;
      const glow = t?.glow || '#38bdf8';
      const trim = t?.trim || '#facc15';

      if (floorCircleTex) floorCircleTex.dispose();
      floorCircleTex = createFloorMagicCircleTexture(glow, trim);
      floorCircleMat.map = floorCircleTex;
      floorCircleMat.needsUpdate = true;

      if (backHaloTex) backHaloTex.dispose();
      backHaloTex = createBackHaloRingTexture(trim, glow);
      backHaloMat.map = backHaloTex;
      backHaloMat.needsUpdate = true;

      if (muzzleFlashTex) muzzleFlashTex.dispose();
      muzzleFlashTex = createMuzzleFlashTexture(glow);
      muzzleFlashMat.map = muzzleFlashTex;
      muzzleFlashMat.needsUpdate = true;

      if (glintTex) glintTex.dispose();
      glintTex = createEnchantGlintTexture(glow, trim);
      armorGlintMaterial.map = glintTex;
      armorGlintMaterial.needsUpdate = true;
      weaponGlintMaterial.map = glintTex;
      weaponGlintMaterial.needsUpdate = true;

      if (chargeRingTex) chargeRingTex.dispose();
      chargeRingTex = createChargeRingTexture(glow, trim);
      chargeRingMat.map = chargeRingTex;
      chargeRingMat.needsUpdate = true;

      if (slashCrescentTex) slashCrescentTex.dispose();
      slashCrescentTex = createSlashCrescentTexture(glow, trim);
      vfxSlashMat.map = slashCrescentTex;
      vfxSlashMat.needsUpdate = true;

      if (shockwaveRingTex) shockwaveRingTex.dispose();
      shockwaveRingTex = createShockwaveRingTexture(glow, trim);
      vfxShockMat.map = shockwaveRingTex;
      vfxShockMat.needsUpdate = true;

      particleMat.color.set(glow);
      projectileMat.color.set(glow);
      chargeMoteMat.color.set(glow);
      vfxGlowSolidMat.color.set(glow);
      arrowTrailMat.color.set(glow);
      sparkMat.color.set(trim);
      muzzlePointLight.color.set(glow);

      // Sync Suit-Themed Enchanted God-Arrow Materials
      arrowShaftMat.color.set(t?.secondary || '#1e293b');
      arrowTrimMat.color.set(trim);
      arrowHeadGlowMat.color.set(t?.accent || '#e0f2fe');
      arrowHeadGlowMat.emissive.set(glow);
      arrowFletchMat.color.set(t?.primary || '#60a5fa');
      arrowFletchMat.emissive.set(glow);

      // Sync Suit-Themed 3D Elytra & Off-Hand Shield / Totem Materials
      gearDarkMat.color.set(t?.secondary || '#1e293b');
      gearPrimaryMat.color.set(t?.primary || '#6366f1');
      gearTrimMat.color.set(trim);
      gearGlowMat.color.set(t?.accent || '#e0f2fe');
      gearGlowMat.emissive.set(glow);
      requestRender();
    }

    function updateSelection() {
      const sel = propsRef.current.selectedElementId;
      elementEntries.forEach((entry) => {
        entry.wireframe.visible = entry.id === sel;
      });
      requestRender();
    }

    function updateGrid() {
      gridGroup.visible = propsRef.current.showGrid && propsRef.current.viewMode !== 'firstperson';
      requestRender();
    }

    function getTargetPose(): {
      rot: [number, number, number];
      pos: [number, number, number];
      scale: [number, number, number];
    } {
      const { pose: p, model: m, viewMode: vm } = propsRef.current;
      if (vm !== 'block_3d' || p === 'default') {
        return { rot: [0, 0, 0], pos: [0, 0, 0], scale: [1, 1, 1] };
      }
      const tr: DisplayTransform = m.display?.[p] || {};
      const r = tr.rotation || [0, 0, 0];
      const t = tr.translation || [0, 0, 0];
      const s = tr.scale || [1, 1, 1];
      return {
        rot: [
          THREE.MathUtils.degToRad(r[0]),
          THREE.MathUtils.degToRad(r[1]),
          THREE.MathUtils.degToRad(r[2]),
        ],
        pos: [t[0] / 16, t[1] / 16 + (p === 'head' ? 0.5 : 0.45), t[2] / 16],
        scale: [s[0], s[1], s[2]],
      };
    }

    const _arrowForward = new THREE.Vector3(0, 0, -1);
    const _dirTmp = new THREE.Vector3();

    function spawnImpactSparks(hitPos: THREE.Vector3, count = 14, spread = 3.8) {
      for (let i = 0; i < count; i++) {
        const spMesh = new THREE.Mesh(sparkGeo, sparkMat);
        spMesh.position.copy(hitPos);
        scene.add(spMesh);
        const vx = (Math.random() - 0.5) * spread;
        const vy = 0.8 + Math.random() * (spread * 0.75);
        const vz = (Math.random() - 0.5) * spread + 0.8;
        activeSparks.push({
          mesh: spMesh,
          vel: new THREE.Vector3(vx, vy, vz),
          life: 0,
          maxLife: 0.34 + Math.random() * 0.24,
        });
      }
    }

    function spawnVfxMesh(
      obj: THREE.Object3D,
      opts: {
        vel?: THREE.Vector3;
        rotVel?: THREE.Vector3;
        startScale?: number;
        endScale?: number;
        maxLife: number;
        mat?: THREE.MeshBasicMaterial;
        isSpike?: boolean;
      },
    ) {
      scene.add(obj);
      activeVfx.push({
        obj,
        vel: opts.vel || new THREE.Vector3(),
        rotVel: opts.rotVel || new THREE.Vector3(),
        startScale: opts.startScale ?? 1,
        endScale: opts.endScale ?? 1,
        life: 0,
        maxLife: opts.maxLife,
        mat: opts.mat,
        isSpike: opts.isSpike,
      });
    }

    function spawnCrescentSlash(
      origin: THREE.Vector3,
      tilt: THREE.Euler,
      charged: boolean,
      launchWave: boolean,
    ) {
      const slashMat = vfxSlashMat.clone();
      const slash = new THREE.Mesh(vfxCrescentPlaneGeo, slashMat);
      slash.position.copy(origin);
      slash.rotation.copy(tilt);
      const baseScale = charged ? 1.48 : 1.08;
      slash.scale.setScalar(baseScale);
      spawnVfxMesh(slash, {
        vel: launchWave ? new THREE.Vector3(0, 0, charged ? -10.5 : -5.5) : new THREE.Vector3(0, 0, -1.5),
        rotVel: new THREE.Vector3(0, 0, launchWave ? 1.5 : 8.5),
        startScale: baseScale * 0.78,
        endScale: baseScale * (launchWave ? 1.35 : 1.24),
        maxLife: launchWave ? 0.52 : 0.24,
        mat: slashMat,
      });
    }

    function spawnShockwaveRing(
      origin: THREE.Vector3,
      rot: THREE.Euler,
      startS: number,
      endS: number,
      vel = new THREE.Vector3(),
      maxLife = 0.42,
    ) {
      const mat = vfxShockMat.clone();
      const ring = new THREE.Mesh(vfxShockwavePlaneGeo, mat);
      ring.position.copy(origin);
      ring.rotation.copy(rot);
      ring.scale.setScalar(startS);
      spawnVfxMesh(ring, {
        vel,
        startScale: startS,
        endScale: endS,
        maxLife,
        mat,
      });
    }

    function spawnSkyLightning(strikePos: THREE.Vector3, height = 3.2) {
      const boltGroup = new THREE.Group();
      boltGroup.position.copy(strikePos);
      const segs = 6;
      const segH = height / segs;
      for (let i = 0; i < segs; i++) {
        const seg = new THREE.Mesh(vfxLightningSegGeo, vfxWhiteCoreMat);
        seg.position.set(
          (i === 0 ? 0 : (Math.random() - 0.5) * 0.26),
          i * segH + segH * 0.5,
          (i === 0 ? 0 : (Math.random() - 0.5) * 0.26),
        );
        seg.rotation.set((Math.random() - 0.5) * 0.45, 0, (Math.random() - 0.5) * 0.45);
        boltGroup.add(seg);
      }
      const coreBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.16, height, 6),
        vfxGlowSolidMat,
      );
      coreBeam.position.y = height * 0.5;
      boltGroup.add(coreBeam);
      spawnVfxMesh(boltGroup, { startScale: 1, endScale: 0.75, maxLife: 0.28 });
    }

    function spawnSlamImpactVfx(impactPos: THREE.Vector3, charged: boolean) {
      const flatEuler = new THREE.Euler(-Math.PI * 0.5, 0, 0);
      spawnShockwaveRing(impactPos.clone().setY(0.03), flatEuler, 0.35, charged ? 2.65 : 1.65, new THREE.Vector3(), 0.44);
      if (charged) {
        spawnShockwaveRing(impactPos.clone().setY(0.05), flatEuler, 0.55, 3.2, new THREE.Vector3(), 0.58);
        spawnSkyLightning(impactPos, 3.4);
      }
      const spikeCount = charged ? 8 : 4;
      for (let i = 0; i < spikeCount; i++) {
        const ang = (i / spikeCount) * Math.PI * 2 + 0.3;
        const dist = charged ? 0.55 + Math.random() * 0.35 : 0.42;
        const spike = new THREE.Mesh(vfxSpikeGeo, i % 2 === 0 ? vfxGlowSolidMat : vfxWhiteCoreMat);
        spike.position.set(impactPos.x + Math.cos(ang) * dist, 0, impactPos.z + Math.sin(ang) * dist);
        spike.rotation.set(Math.sin(ang) * 0.28, -ang, -Math.cos(ang) * 0.28);
        spawnVfxMesh(spike, {
          startScale: charged ? 1.25 : 0.78,
          endScale: 0.1,
          maxLife: charged ? 0.55 : 0.36,
          isSpike: true,
        });
      }
      spawnImpactSparks(impactPos.clone().setY(0.25), charged ? 24 : 12, charged ? 5.2 : 3.4);
    }

    function spawnWeaponAttackVfx(kind: string, charged: boolean, combo: number) {
      const { viewMode: vm } = propsRef.current;
      const isFp = vm === 'firstperson';
      const baseOrigin = isFp
        ? camera.position.clone().add(new THREE.Vector3(0, -0.06, -0.95).applyQuaternion(camera.quaternion))
        : new THREE.Vector3(0, 1.12, -0.82);

      if (kind === 'sword') {
        const tilt =
          combo === 0
            ? new THREE.Euler(-Math.PI * 0.5, 0.58, 0)
            : new THREE.Euler(-Math.PI * 0.5, -0.58, Math.PI * 0.12);
        spawnCrescentSlash(baseOrigin, tilt, charged, charged);
        if (charged) {
          spawnCrescentSlash(
            baseOrigin.clone().add(new THREE.Vector3(0, 0.08, -0.1)),
            new THREE.Euler(-Math.PI * 0.5, -0.58, 0),
            true,
            true,
          );
          spawnImpactSparks(baseOrigin, 18, 4.5);
        } else {
          spawnImpactSparks(baseOrigin, 8, 2.8);
        }
      } else if (kind === 'scythe') {
        spawnCrescentSlash(baseOrigin, new THREE.Euler(-Math.PI * 0.5, 0.04, 0), charged, charged);
        spawnShockwaveRing(
          baseOrigin.clone().add(new THREE.Vector3(0, -0.08, 0)),
          new THREE.Euler(-Math.PI * 0.5, 0, 0),
          0.4,
          charged ? 2.4 : 1.45,
          new THREE.Vector3(0, 0, -2.5),
          0.38,
        );
        spawnImpactSparks(baseOrigin, charged ? 20 : 10, 4.2);
      } else if (kind === 'spear' || kind === 'trident') {
        const ringCount = charged ? 4 : 2;
        for (let i = 0; i < ringCount; i++) {
          spawnShockwaveRing(
            baseOrigin.clone().add(new THREE.Vector3(0, 0.02, -i * 0.35)),
            new THREE.Euler(0, 0, 0),
            0.22 + i * 0.08,
            (charged ? 1.5 : 0.92) + i * 0.18,
            new THREE.Vector3(0, 0, -7.5),
            0.34 + i * 0.05,
          );
        }
        const beamGroup = new THREE.Group();
        const beamLen = charged ? 2.8 : 1.25;
        const outer = new THREE.Mesh(vfxBeamGeo, vfxGlowSolidMat);
        outer.scale.set(charged ? 1.8 : 0.9, charged ? 1.8 : 0.9, beamLen);
        const inner = new THREE.Mesh(vfxBeamGeo, vfxWhiteCoreMat);
        inner.scale.set(charged ? 0.85 : 0.45, charged ? 0.85 : 0.45, beamLen * 1.05);
        beamGroup.add(outer, inner);
        beamGroup.position.copy(baseOrigin).add(new THREE.Vector3(0, 0.04, -beamLen * 0.35));
        spawnVfxMesh(beamGroup, {
          vel: new THREE.Vector3(0, 0, -5.5),
          startScale: 1,
          endScale: 0.4,
          maxLife: charged ? 0.42 : 0.24,
        });
        if (charged && kind === 'trident') {
          spawnSkyLightning(new THREE.Vector3(0, 0, -1.9), 3.6);
        }
        spawnImpactSparks(baseOrigin.clone().add(new THREE.Vector3(0, 0, -0.5)), charged ? 18 : 8, 3.6);
      } else if (kind === 'pickaxe' || kind === 'shovel' || kind === 'hoe') {
        const strikeSpot = isFp
          ? baseOrigin.clone().add(new THREE.Vector3(0, -0.18, -0.3))
          : new THREE.Vector3(0, 0.42, -1.05);
        spawnShockwaveRing(
          strikeSpot.clone().setY(isFp ? strikeSpot.y : 0.04),
          new THREE.Euler(-Math.PI * 0.5, 0, 0),
          0.25,
          charged ? 1.85 : 1.05,
          new THREE.Vector3(),
          0.32,
        );
        spawnImpactSparks(strikeSpot, charged ? 22 : 11, charged ? 4.8 : 3.2);
      } else if (kind === 'staff' || kind === 'crystal' || kind === 'ingot' || kind === 'totem') {
        spawnShockwaveRing(baseOrigin, new THREE.Euler(0, 0, 0), 0.24, charged ? 1.45 : 0.88, new THREE.Vector3(), 0.38);
        const count = charged ? 3 : 1;
        for (let i = 0; i < count; i++) {
          const orb = new THREE.Group();
          const outer = new THREE.Mesh(vfxRuneOrbGeo, vfxGlowSolidMat);
          const core = new THREE.Mesh(vfxRuneOrbGeo, vfxWhiteCoreMat);
          core.scale.setScalar(0.55);
          orb.add(outer, core);
          orb.position.copy(baseOrigin);
          const spreadAngle = count === 1 ? 0 : (i - 1) * 0.18;
          const vel = new THREE.Vector3(Math.sin(spreadAngle) * 8.5, 0.2, -Math.cos(spreadAngle) * 8.5);
          spawnVfxMesh(orb, {
            vel,
            rotVel: new THREE.Vector3(4, 7, 3),
            startScale: charged ? 1.25 : 0.85,
            endScale: 0.4,
            maxLife: 0.65,
          });
        }
      } else if (kind === 'shield') {
        spawnShockwaveRing(baseOrigin, new THREE.Euler(0, 0, 0), 0.35, charged ? 2.2 : 1.25, new THREE.Vector3(0, 0, -4.5), 0.36);
        spawnImpactSparks(baseOrigin, charged ? 18 : 8, 3.8);
      } else if (kind === 'elytra') {
        spawnShockwaveRing(
          new THREE.Vector3(0, 1.05, 0.2),
          new THREE.Euler(0, 0, 0),
          0.4,
          charged ? 2.5 : 1.5,
          new THREE.Vector3(0, 0, 2.2),
          0.42,
        );
      }
    }

    function spawnArrowProjectile(yawOffsetRad = 0, charged = false) {
      const { viewMode: vm, showTargetDummy: dummyOn, isSuitProject: isSuit } = propsRef.current;
      const startPos = new THREE.Vector3();
      if (muzzleAnchor) {
        muzzleAnchor.getWorldPosition(startPos);
      } else if (vm === 'firstperson') {
        startPos.set(0.16, 1.28, -0.65);
      } else if (vm === 'weapon_single') {
        startPos.set(0, 0.72, -0.4);
      } else {
        rightHandGrip.getWorldPosition(startPos);
      }

      const targetAvailable = dummyOn && ((vm === 'player_3d' && isSuit) || vm === 'firstperson');
      const aimTarget = targetAvailable
        ? new THREE.Vector3(TARGET_POS.x + Math.sin(yawOffsetRad) * 0.42, TARGET_BULLSEYE_Y, TARGET_POS.z + 0.07)
        : new THREE.Vector3(startPos.x + Math.sin(yawOffsetRad) * 6, startPos.y, startPos.z - 7);

      const arrow = createArrowMesh(true);
      arrow.position.copy(startPos);
      if (charged) {
        arrow.scale.setScalar(1.22);
      }

      const speed = charged ? 11.4 : 9.8;
      const gravity = 4.2;
      const delta = aimTarget.clone().sub(startPos);
      const flightTime = Math.max(0.12, delta.length() / speed);
      const vel = delta.divideScalar(flightTime);
      vel.y += 0.5 * gravity * flightTime;

      _dirTmp.copy(vel).normalize();
      arrow.quaternion.setFromUnitVectors(_arrowForward, _dirTmp);
      scene.add(arrow);

      activeProjectiles.push({
        mesh: arrow,
        vel,
        life: 0,
        hitTarget: targetAvailable,
        gravity,
        isArrow: true,
        isCharged: charged,
      });
    }

    let crossbowCockTimer = 0;
    const CROSSBOW_COCK_DURATION = 0.42;

    function triggerWeaponAction() {
      const { activeKitItem: kit, viewMode: vm, showTargetDummy: dummyOn, isSuitProject: isSuit, weaponCharged: isCharged } = propsRef.current;
      const kind = kit?.kind || 'sword';
      const isRifle = kind === 'rifle';
      const isBow = kind === 'bow';
      const isCrossbow = kind === 'crossbow';

      // Consume persistent charge state on attack trigger so it empowers this strike!
      const empower = Boolean(isCharged);
      if (empower) {
        onConsumeChargeRef.current?.();
      }

      if (isBow) {
        bowDrawTimer = BOW_DRAW_DURATION;
        bowReleased = false;
        bowShotCharged = empower;
        activeSwingDuration = BOW_DRAW_DURATION;
        swingTimer = BOW_DRAW_DURATION;
        return;
      }

      if (isCrossbow) {
        const launchOrigin = new THREE.Vector3();
        if (muzzleAnchor) muzzleAnchor.getWorldPosition(launchOrigin);
        else launchOrigin.set(0, 1.2, -0.6);

        if (empower) {
          spawnArrowProjectile(-0.16, true);
          spawnArrowProjectile(0, true);
          spawnArrowProjectile(0.16, true);
          spawnShockwaveRing(launchOrigin, new THREE.Euler(0, 0, 0), 0.22, 1.35, new THREE.Vector3(0, 0, -4), 0.35);
          soundEngine.playUltimateRelease(propsRef.current.animSpeed);
        } else {
          spawnArrowProjectile(0, false);
          spawnShockwaveRing(launchOrigin, new THREE.Euler(0, 0, 0), 0.14, 0.72, new THREE.Vector3(0, 0, -2.5), 0.24);
        }
        crossbowCockTimer = CROSSBOW_COCK_DURATION;
        activeSwingDuration = 0.24;
        swingTimer = 0.24;
        return;
      }

      if (!isRifle) {
        meleeComboStep = (meleeComboStep + 1) % 2;
        activeSwingIsCharged = empower;
        const isHeavySlam = kind === 'axe' || kind === 'hammer';
        const isThrust = kind === 'spear' || kind === 'trident';
        activeSwingDuration = isHeavySlam ? 0.42 : kind === 'staff' ? 0.34 : 0.28;
        swingTimer = activeSwingDuration;
        pendingSlamVfx = isHeavySlam;

        if (!isHeavySlam) {
          spawnWeaponAttackVfx(kind, empower, meleeComboStep);
        }
        if (empower) {
          soundEngine.playUltimateRelease(propsRef.current.animSpeed);
        } else if (isHeavySlam) {
          soundEngine.playHeavySlam(false, propsRef.current.animSpeed);
        } else if (isThrust) {
          soundEngine.playPierceThrust(false, propsRef.current.animSpeed);
        }
        return;
      }

      // Firearms ('rifle'): Muzzle Flash + Bolt OR Overcharged Hyper-Beam
      activeSwingDuration = 0.22;
      swingTimer = activeSwingDuration;

      const startPos = new THREE.Vector3();
      if (muzzleAnchor) {
        muzzleAnchor.getWorldPosition(startPos);
      } else if (vm === 'firstperson') {
        startPos.set(0.18, 1.24, -0.78);
      } else if (vm === 'weapon_single') {
        startPos.set(0, 0.72, -0.5);
      } else {
        rightHandGrip.getWorldPosition(startPos);
      }

      muzzleFlashTimer = empower ? 0.16 : 0.095;
      muzzleFlashGroup.position.copy(startPos);
      muzzleFlashGroup.rotation.z = Math.random() * Math.PI;
      muzzlePointLight.position.copy(startPos);

      const targetAvailable = dummyOn && ((vm === 'player_3d' && isSuit) || vm === 'firstperson');
      const aimTarget = targetAvailable
        ? new THREE.Vector3(TARGET_POS.x, TARGET_BULLSEYE_Y, TARGET_POS.z + 0.07)
        : new THREE.Vector3(startPos.x, startPos.y, startPos.z - 6);

      const delta = aimTarget.clone().sub(startPos);
      const dist = Math.max(0.5, delta.length());
      const dir = delta.clone().normalize();

      if (empower) {
        // Overcharged Rifle Hyper-Beam + Shockwave Rings
        const beamGrp = new THREE.Group();
        const outer = new THREE.Mesh(vfxBeamGeo, vfxGlowSolidMat);
        outer.scale.set(2.4, 2.4, dist);
        const core = new THREE.Mesh(vfxBeamGeo, vfxWhiteCoreMat);
        core.scale.set(1.1, 1.1, dist);
        beamGrp.add(outer, core);
        beamGrp.position.copy(startPos).addScaledVector(dir, dist * 0.5);
        beamGrp.lookAt(aimTarget);
        spawnVfxMesh(beamGrp, { startScale: 1, endScale: 0.35, maxLife: 0.36 });
        spawnShockwaveRing(startPos, new THREE.Euler(0, 0, 0), 0.25, 1.4, dir.clone().multiplyScalar(5), 0.32);
        soundEngine.playUltimateRelease(propsRef.current.animSpeed);
      }

      const boltGroup = new THREE.Group();
      const outerMesh = new THREE.Mesh(projectileBoltGeo, projectileMat);
      const coreMesh = new THREE.Mesh(projectileBoltGeo, projectileCoreMat);
      coreMesh.scale.set(0.45, 0.45, 0.9);
      boltGroup.add(outerMesh, coreMesh);
      if (empower) boltGroup.scale.setScalar(1.65);
      boltGroup.position.copy(startPos);
      boltGroup.lookAt(startPos.clone().add(dir));
      scene.add(boltGroup);

      activeProjectiles.push({
        mesh: boltGroup,
        vel: dir.multiplyScalar(empower ? 22 : 17.5),
        life: 0,
        hitTarget: targetAvailable,
        gravity: 0,
        isCharged: empower,
      });
    }

    function stepScene(rawDt: number): boolean {
      const {
        viewMode: vm,
        isSuitProject: isSuit,
        explodedFactor: targetExplode,
        motionState: mState,
        showMagicHalo: haloOn,
        showTargetDummy: dummyOn,
        showElytra: elytraOn,
        offHandItem: offHand,
        animSpeed: spd,
        activeKitItem: kit,
        pose: p,
        weaponCharged: isChargedProp,
      } = propsRef.current;

      const dt = rawDt * Math.max(0.2, spd);
      const isPlayer3d = vm === 'player_3d' && isSuit;
      const isFirstPerson = vm === 'firstperson';
      const isSingleWeapon = vm === 'weapon_single';
      const kind = kit?.kind || 'sword';
      const isRifle = kind === 'rifle';
      const isBow = kind === 'bow';
      const isCrossbow = kind === 'crossbow';
      const isRanged = isRifle || isBow || isCrossbow;

      playerRig.visible = isPlayer3d;
      firstPersonGroup.visible = isFirstPerson;
      singleWeaponRoot.visible = isSingleWeapon;
      posePivot.visible = vm === 'block_3d';
      contactShadow.visible = !isFirstPerson;
      targetDummyGroup.visible = dummyOn && isRanged && (isPlayer3d || isFirstPerson);

      // Back Elytra & Off-Hand visibility (tuck off-hand cleanly when two-handing ranged weapons)
      elytraMount.visible = isPlayer3d && elytraOn;
      offHandGrip.visible = isPlayer3d && !isRanged && offHand !== 'none';
      offHandShieldGroup.visible = offHand === 'shield' && kind !== 'shield';
      offHandTotemGroup.visible = offHand === 'totem' && kind !== 'totem';

      const vfxActive = isSuit && haloOn && (isPlayer3d || isSingleWeapon);
      floorCircleMesh.visible = vfxActive;
      backHaloMesh.visible = isPlayer3d && haloOn;
      particlePoints.visible = vfxActive;

      if (isFirstPerson) {
        firstPersonGroup.position.copy(camera.position);
        firstPersonGroup.quaternion.copy(camera.quaternion);
      }

      let activeAnimation =
        vfxActive ||
        isSuit ||
        isChargedProp ||
        activeProjectiles.length > 0 ||
        activeSparks.length > 0 ||
        activeVfx.length > 0 ||
        stuckArrows.length > 0 ||
        burstTimers.length > 0 ||
        crossbowCockTimer > 0 ||
        muzzleFlashTimer > 0 ||
        Math.abs(targetRecoilAngle) > 0.002;
      idleClock += dt;

      // Process burst shot queue (rifles only)
      if (burstTimers.length > 0) {
        for (let i = burstTimers.length - 1; i >= 0; i--) {
          burstTimers[i] -= dt;
          if (burstTimers[i] <= 0) {
            burstTimers.splice(i, 1);
            if (isRifle) {
              triggerWeaponAction();
              soundEngine.playSlashOrFire(true, spd);
            }
          }
        }
      }

      // Sub-Part Reload / Charge-Up ("蓄力充能") Animation Timer + Persistent Charged State
      let reloadProgress = 0;
      let reloadTilt = 0;
      if (reloadTimer > 0) {
        reloadTimer = Math.max(0, reloadTimer - dt);
        reloadProgress = 1 - reloadTimer / RELOAD_DURATION;
        reloadTilt = Math.sin(reloadProgress * Math.PI) * 0.28;
        activeAnimation = true;
      }

      const isChanneling = reloadTimer > 0 && !isRifle;
      const isBowDrawing = isBow && bowDrawTimer > 0 && !bowReleased;
      const chargeStrength = isChanneling
        ? 0.45 + Math.sin(reloadProgress * Math.PI) * 0.55
        : isChargedProp
          ? 0.72 + Math.sin(idleClock * 6.5) * 0.14
          : isBowDrawing
            ? Math.min(1, (1 - bowDrawTimer / BOW_DRAW_DURATION) / 0.62)
            : 0;

      // Dynamic Glowing Sheen + Scrolling Enchantment Glint ("待机流光" / "疾跑流光" / "蓄力充能")
      const sprintBoost = mState === 'sprint' ? 0.28 : 0;
      const pulse = 0.54 + sprintBoost + chargeStrength * 1.25 + Math.sin(idleClock * 3.4) * 0.18;
      emissiveMaterial.emissiveIntensity = pulse;
      weapon3dEmissiveMaterial.emissiveIntensity = pulse + (swingTimer > 0 ? 0.65 : 0) + chargeStrength * 0.95;

      if (glintTex) {
        const glintRate = mState === 'sprint' ? 0.72 : 0.34;
        const chargeGlintBoost = chargeStrength * 1.65;
        glintTex.offset.x = (glintTex.offset.x + dt * (glintRate + chargeGlintBoost)) % 1;
        glintTex.offset.y = (glintTex.offset.y + dt * (glintRate * 0.65 + chargeGlintBoost * 0.85)) % 1;
      }
      armorGlintMaterial.opacity =
        (isSuit ? (mState === 'sprint' ? 0.26 : 0.13) : 0.08) +
        chargeStrength * 0.42 +
        Math.sin(idleClock * 3.0) * 0.03;
      weaponGlintMaterial.opacity =
        (mState === 'sprint' ? 0.36 : 0.2) +
        chargeStrength * 0.72 +
        (swingTimer > 0 ? 0.28 : 0);

      // Update 3D Weapon Charge Vortex & Spiraling Motes
      if (chargeStrength > 0.02) {
        chargeAuraGroup.visible = true;
        chargeRingMat.opacity = Math.min(0.95, 0.28 + chargeStrength * 0.72);
        chargeRing1.rotation.z += dt * (4.5 + chargeStrength * 6.5);
        chargeRing2.rotation.z -= dt * (5.5 + chargeStrength * 7.8);
        const rScale = 0.72 + chargeStrength * 0.55;
        chargeRing1.scale.setScalar(rScale);
        chargeRing2.scale.setScalar(rScale * 0.74);

        chargeMoteMat.opacity = Math.min(0.98, 0.28 + chargeStrength * 0.72);
        for (let i = 0; i < CHARGE_MOTE_COUNT; i++) {
          const frac = (idleClock * 1.95 + i / CHARGE_MOTE_COUNT) % 1;
          const ang = frac * Math.PI * 4 + i * 0.52;
          const rad = (1 - frac * 0.55) * (0.28 + chargeStrength * 0.14);
          chargeMotes[i].position.set(
            Math.cos(ang) * rad,
            Math.sin(ang) * rad,
            -0.25 + frac * 0.58,
          );
          chargeMotes[i].scale.setScalar(0.6 + chargeStrength * 0.88);
        }
      } else {
        chargeAuraGroup.visible = false;
      }

      // Update Active 3D VFX Pool (Slash Crescent Waves, Shockwaves, Spikes, Lightning, Spell Orbs, Hyper-Beams)
      for (let i = activeVfx.length - 1; i >= 0; i--) {
        const fx = activeVfx[i];
        fx.life += dt;
        const t = Math.min(1, fx.life / fx.maxLife);
        fx.obj.position.addScaledVector(fx.vel, dt);
        fx.obj.rotation.x += fx.rotVel.x * dt;
        fx.obj.rotation.y += fx.rotVel.y * dt;
        fx.obj.rotation.z += fx.rotVel.z * dt;
        if (fx.isSpike) {
          const spikeY = t < 0.25 ? t / 0.25 : Math.max(0.05, 1 - (t - 0.25) / 0.75);
          fx.obj.scale.set(fx.startScale, fx.startScale * spikeY, fx.startScale);
        } else {
          const s = THREE.MathUtils.lerp(fx.startScale, fx.endScale, t);
          fx.obj.scale.setScalar(s);
        }
        if (fx.mat) {
          fx.mat.opacity = Math.max(0, (1 - t) * 0.95);
        }
        if (fx.life >= fx.maxLife) {
          scene.remove(fx.obj);
          if (fx.mat) fx.mat.dispose();
          activeVfx.splice(i, 1);
        }
      }

      // Update Stuck Arrows Embedded in Target Board
      for (let i = stuckArrows.length - 1; i >= 0; i--) {
        const sa = stuckArrows[i];
        sa.life -= dt;
        if (sa.life <= 0) {
          targetBoardPivot.remove(sa.mesh);
          stuckArrows.splice(i, 1);
        }
      }

      // Update Muzzle Flash
      if (muzzleFlashTimer > 0) {
        muzzleFlashTimer = Math.max(0, muzzleFlashTimer - rawDt);
        const fNorm = muzzleFlashTimer / 0.11;
        muzzleFlashGroup.visible = muzzleFlashTimer > 0;
        muzzleFlashGroup.scale.setScalar(0.85 + fNorm * 0.85);
        muzzlePointLight.intensity = fNorm * 4.2;
        if (muzzleAnchor) {
          muzzleAnchor.getWorldPosition(muzzleFlashGroup.position);
          muzzlePointLight.position.copy(muzzleFlashGroup.position);
        }
      } else {
        muzzleFlashGroup.visible = false;
        muzzlePointLight.intensity = 0;
      }

      // Update Projectiles (Head-First Arrows with Streak Tail & Energy Bolts)
      for (let i = activeProjectiles.length - 1; i >= 0; i--) {
        const proj = activeProjectiles[i];
        proj.life += dt;
        if (proj.gravity > 0) {
          proj.vel.y -= proj.gravity * dt;
          if (proj.isArrow) {
            _dirTmp.copy(proj.vel).normalize();
            proj.mesh.quaternion.setFromUnitVectors(_arrowForward, _dirTmp);
          } else {
            proj.mesh.lookAt(proj.mesh.position.clone().add(proj.vel));
          }
        }
        proj.mesh.position.addScaledVector(proj.vel, dt);
        const hitPlaneZ = TARGET_POS.z + 0.1;
        if (proj.hitTarget && proj.mesh.position.z <= hitPlaneZ) {
          const hitSpot = proj.mesh.position.clone();
          scene.remove(proj.mesh);
          activeProjectiles.splice(i, 1);

          // Stick 3D Arrow visibly into the target board like real Minecraft!
          if (proj.isArrow) {
            const stuck = createArrowMesh(false);
            const lx = THREE.MathUtils.clamp(hitSpot.x - TARGET_POS.x, -0.3, 0.3);
            const ly = THREE.MathUtils.clamp(hitSpot.y - TARGET_BULLSEYE_Y, -0.3, 0.3);
            stuck.position.set(lx, ly, 0.31);
            stuck.rotation.set(0.05 * (Math.random() - 0.5), 0.05 * (Math.random() - 0.5), 0);
            stuck.scale.setScalar(0.88);
            targetBoardPivot.add(stuck);
            stuckArrows.push({ mesh: stuck, life: 4.5 });
            if (stuckArrows.length > 6) {
              const old = stuckArrows.shift();
              if (old) targetBoardPivot.remove(old.mesh);
            }
          }

          targetRecoilAngle = proj.isCharged ? 0.52 : 0.34;
          targetRecoilVel = -1.35;
          targetFlashTimer = proj.isCharged ? 0.24 : 0.16;
          spawnImpactSparks(hitSpot, proj.isCharged ? 22 : 12, proj.isCharged ? 4.8 : 3.4);
          if (proj.isCharged) {
            spawnShockwaveRing(
              hitSpot.clone().setZ(TARGET_POS.z + 0.12),
              new THREE.Euler(0, 0, 0),
              0.25,
              1.45,
              new THREE.Vector3(),
              0.36,
            );
          }
          soundEngine.playTargetHit();
          totalHitCount += 1;
          onTargetHitRef.current?.(totalHitCount);
        } else if (proj.life > 1.35 || proj.mesh.position.z < -9) {
          scene.remove(proj.mesh);
          activeProjectiles.splice(i, 1);
        }
      }

      // Update Impact Sparks
      for (let i = activeSparks.length - 1; i >= 0; i--) {
        const sp = activeSparks[i];
        sp.life += dt;
        sp.vel.y -= 9.5 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        const remain = Math.max(0.01, 1 - sp.life / sp.maxLife);
        sp.mesh.scale.setScalar(remain);
        if (sp.life >= sp.maxLife) {
          scene.remove(sp.mesh);
          activeSparks.splice(i, 1);
        }
      }

      // Update Target Dummy Hit Recoil & Flash
      if (Math.abs(targetRecoilAngle) > 0.001 || Math.abs(targetRecoilVel) > 0.001) {
        const springK = 140;
        const damping = 11;
        const accel = -springK * targetRecoilAngle - damping * targetRecoilVel;
        targetRecoilVel += accel * rawDt;
        targetRecoilAngle += targetRecoilVel * rawDt;
        targetBoardPivot.rotation.x = -targetRecoilAngle;
      } else {
        targetBoardPivot.rotation.x = 0;
      }

      if (targetFlashTimer > 0) {
        targetFlashTimer = Math.max(0, targetFlashTimer - rawDt);
        const tGlow = targetFlashTimer / 0.16;
        targetFaceMat.emissiveIntensity = Math.min(1.1, tGlow * 0.85);
        targetBullseyeGlowMat.emissiveIntensity = 0.65 + tGlow * 1.4;
      } else {
        targetFaceMat.emissiveIntensity = 0;
        targetBullseyeGlowMat.emissiveIntensity = 0.65;
      }

      // Animate Rotating Magic Circles & Floating Particles
      if (vfxActive) {
        const speedMul = mState === 'sprint' || isChargedProp ? 1.95 : 1.0;
        floorCircleMesh.rotation.z += dt * 0.42 * speedMul;
        backHaloMesh.rotation.z -= dt * 0.56 * speedMul;

        const posAttr = particleGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const seed = particleSeeds[i];
          const t = (idleClock * seed.speed * speedMul + seed.yOffset) % 2.2;
          const a = seed.angle + idleClock * 0.35 * speedMul;
          const r = seed.radius * (1 - t * 0.14);
          posAttr.setXYZ(i, Math.cos(a) * r, 0.08 + t, Math.sin(a) * r);
        }
        posAttr.needsUpdate = true;
      }

      // Weapon-Differentiated Animation Kinematics + Bow Draw + Crossbow Snap + Rifle Recoil
      let swingPitchX = 0;
      let swingYawY = 0;
      let swingRollZ = 0;
      let swingProgress = 0;
      let lungeZ = 0;
      let recoilZ = 0;
      let torsoTwistY = 0;
      let torsoPitchX = 0;
      let bowDrawAmt = 0;
      let crossbowSnapAmt = 1; // 1 = cocked back at latch, 0 = released forward

      if (bowDrawTimer > 0 && isBow) {
        bowDrawTimer = Math.max(0, bowDrawTimer - dt);
        const bProg = 1 - bowDrawTimer / BOW_DRAW_DURATION;
        if (bProg < 0.62) {
          bowDrawAmt = bProg / 0.62;
        } else {
          if (!bowReleased) {
            bowReleased = true;
            if (bowShotCharged) {
              spawnArrowProjectile(-0.14, true);
              spawnArrowProjectile(0, true);
              spawnArrowProjectile(0.14, true);
              soundEngine.playUltimateRelease(spd);
            } else {
              spawnArrowProjectile(0, false);
            }
          }
          bowDrawAmt = Math.max(0, 1 - (bProg - 0.62) / 0.18);
        }
        activeAnimation = true;
      } else if (isBow && isChargedProp) {
        // Charged bow holds arrow taut at peak draw ready to unleash!
        bowDrawAmt = 0.85 + Math.sin(idleClock * 6) * 0.06;
      }

      if (crossbowCockTimer > 0 && isCrossbow) {
        crossbowCockTimer = Math.max(0, crossbowCockTimer - dt);
        const cbProg = 1 - crossbowCockTimer / CROSSBOW_COCK_DURATION;
        crossbowSnapAmt = cbProg < 0.28 ? 0 : Math.min(1, (cbProg - 0.28) / 0.72);
        activeAnimation = true;
      }

      if (bowNockedArrow) {
        if (isCrossbow) {
          bowNockedArrow.visible = crossbowCockTimer <= 0 || crossbowSnapAmt > 0.55;
          bowNockedArrow.position.z = -0.11;
          crossbowFanArrows.forEach((fb) => {
            fb.visible = isChargedProp && bowNockedArrow!.visible;
          });
        } else {
          bowNockedArrow.visible = isBow && (bowDrawTimer <= 0 || !bowReleased);
          if (bowNockedArrow.visible) {
            bowNockedArrow.position.z = -0.02 + bowDrawAmt * 0.21;
          }
        }
      }

      if (swingTimer > 0) {
        swingTimer = Math.max(0, swingTimer - dt);
        swingProgress = 1 - swingTimer / Math.max(0.05, activeSwingDuration);
        const arc = Math.sin(swingProgress * Math.PI);
        if (isRifle || isCrossbow) {
          recoilZ = arc * (isCrossbow ? 0.08 : 0.11);
          swingPitchX = arc * 0.08;
        } else if (isBow) {
          swingPitchX = bowReleased ? -Math.max(0, (swingProgress - 0.62) * 0.18) : 0;
          recoilZ = bowReleased ? Math.sin(Math.min(1, (swingProgress - 0.62) / 0.38) * Math.PI) * 0.04 : 0;
        } else if (kind === 'axe' || kind === 'hammer') {
          // Two-phase Heavy Overhead Raise -> Violent Ground Slam
          if (swingProgress < 0.34) {
            const p1 = swingProgress / 0.34;
            const e1 = Math.sin(p1 * Math.PI * 0.5);
            swingPitchX = e1 * 1.65;
            torsoPitchX = -e1 * 0.15;
            swingRollZ = -e1 * 0.14;
          } else if (swingProgress < 0.58) {
            const p2 = (swingProgress - 0.34) / 0.24;
            swingPitchX = THREE.MathUtils.lerp(1.65, -1.08, p2 * p2);
            torsoPitchX = THREE.MathUtils.lerp(-0.15, 0.24, p2);
            swingRollZ = -0.14;
            if (p2 > 0.72 && pendingSlamVfx) {
              pendingSlamVfx = false;
              const slamSpot = isFirstPerson
                ? camera.position.clone().add(new THREE.Vector3(0, -1.25, -1.35).applyQuaternion(camera.quaternion))
                : new THREE.Vector3(0, 0, -1.15);
              spawnSlamImpactVfx(slamSpot, activeSwingIsCharged);
            }
          } else {
            const p3 = (swingProgress - 0.58) / 0.42;
            swingPitchX = THREE.MathUtils.lerp(-1.08, 0, p3);
            torsoPitchX = THREE.MathUtils.lerp(0.24, 0, p3);
            swingRollZ = THREE.MathUtils.lerp(-0.14, 0, p3);
          }
        } else if (kind === 'spear' || kind === 'trident') {
          // Pull-Back Cock -> Explosive Forward Piercing Lunge Thrust
          if (swingProgress < 0.28) {
            const p1 = swingProgress / 0.28;
            lungeZ = p1 * 0.16;
            swingPitchX = p1 * 0.62;
            torsoTwistY = -p1 * 0.22;
          } else {
            const p2 = (swingProgress - 0.28) / 0.72;
            const thrustEnv = Math.sin(Math.pow(p2, 0.5) * Math.PI);
            lungeZ = -thrustEnv * 0.36;
            swingPitchX = 0.62 + thrustEnv * 0.42;
            torsoPitchX = thrustEnv * 0.18;
            torsoTwistY = thrustEnv * 0.26;
          }
        } else if (kind === 'scythe') {
          // Wide Horizontal Reaper Sweep
          const sweepEnv = Math.sin(Math.pow(swingProgress, 0.6) * Math.PI);
          swingPitchX = 0.68 * sweepEnv;
          swingYawY = THREE.MathUtils.lerp(-1.05, 1.15, swingProgress) * sweepEnv;
          swingRollZ = -1.12 * sweepEnv;
          torsoTwistY = THREE.MathUtils.lerp(-0.45, 0.55, swingProgress) * sweepEnv;
        } else if (kind === 'pickaxe' || kind === 'shovel' || kind === 'hoe') {
          // Fast Vertical Mining/Cleaving Snap
          const snap = Math.sin(Math.pow(swingProgress, 0.62) * Math.PI * 2);
          swingPitchX = snap * 1.42 * (snap > 0 ? 1 : 0.45);
          swingRollZ = -0.06 * arc;
          torsoPitchX = arc * 0.14;
        } else if (kind === 'staff' || kind === 'crystal' || kind === 'ingot' || kind === 'totem') {
          // Channel Lift -> Spell Cast Push
          if (swingProgress < 0.38) {
            const p1 = swingProgress / 0.38;
            swingPitchX = p1 * 1.25;
            lungeZ = p1 * 0.08;
          } else {
            const p2 = (swingProgress - 0.38) / 0.62;
            const push = Math.sin(p2 * Math.PI);
            swingPitchX = THREE.MathUtils.lerp(1.25, 0.35, p2);
            lungeZ = -push * 0.18;
            torsoPitchX = push * 0.1;
          }
        } else if (kind === 'shield') {
          // Aegis Shield-Bash Lunge
          lungeZ = -arc * 0.26;
          swingPitchX = arc * 0.55;
          swingYawY = arc * 0.65;
          torsoTwistY = -arc * 0.28;
        } else {
          // Sword Alternating 2-Hit Vanilla MC Diagonal Combo
          const tNonLin = Math.pow(swingProgress, 0.65);
          const windAndSlash = Math.sin(tNonLin * Math.PI * 2);
          const slashEnvelope = Math.sin(Math.sqrt(swingProgress) * Math.PI);
          const dirSign = meleeComboStep === 0 ? 1 : -1;
          swingPitchX = windAndSlash * 1.48 * (windAndSlash > 0 ? 1.0 : 0.34) + slashEnvelope * 0.28;
          swingYawY = (windAndSlash * 0.42 - Math.sin(swingProgress * Math.PI) * 0.55) * dirSign;
          swingRollZ = -slashEnvelope * 0.56 * dirSign;
          torsoTwistY = (windAndSlash * 0.18 - Math.sin(swingProgress * Math.PI) * 0.26) * dirSign;
        }
        activeAnimation = true;
      }

      if (weaponSubparts.length > 0) {
        weaponSubparts.forEach((sp) => {
          sp.obj.position.copy(sp.basePos);
          sp.obj.rotation.copy(sp.baseRot);
          if (sp.animPart === 'bow_string_top') {
            sp.obj.rotation.x = sp.baseRot.x - bowDrawAmt * 0.34;
          } else if (sp.animPart === 'bow_string_bot') {
            sp.obj.rotation.x = sp.baseRot.x + bowDrawAmt * 0.34;
          } else if (sp.animPart === 'crossbow_string_l') {
            sp.obj.rotation.y = sp.baseRot.y * crossbowSnapAmt;
          } else if (sp.animPart === 'crossbow_string_r') {
            sp.obj.rotation.y = sp.baseRot.y * crossbowSnapAmt;
          } else if (reloadTimer > 0) {
            if (sp.animPart === 'chamber_lid') {
              const openAmt =
                reloadProgress < 0.22
                  ? reloadProgress / 0.22
                  : reloadProgress > 0.78
                    ? (1 - reloadProgress) / 0.22
                    : 1;
              sp.obj.position.y = sp.basePos.y + openAmt * 2.5 * px;
              sp.obj.rotation.z = sp.baseRot.z - openAmt * 0.52;
            } else if (sp.animPart.startsWith('cartridge_')) {
              const idx = Number(sp.animPart.split('_')[1]) || 0;
              const startT = 0.16 + idx * 0.12;
              const endT = startT + 0.34;
              if (reloadProgress >= startT && reloadProgress <= endT) {
                const localT = (reloadProgress - startT) / (endT - startT);
                const lift = Math.sin(localT * Math.PI);
                sp.obj.position.y = sp.basePos.y + lift * 2.9 * px;
              }
            }
          }
        });
      }

      // Animate Articulated Back Elytra ("鞘翅") + Off-Hand Blocking / Channeling
      if (isPlayer3d && elytraOn) {
        const isGlideOpen = mState === 'sprint' || chargeStrength > 0.05;
        const flap = isGlideOpen ? Math.sin(idleClock * 9.5) * 0.055 : Math.sin(idleClock * 2.1) * 0.025;
        const walkWingBounce = mState === 'walk' ? Math.abs(Math.sin(walkPhase)) * 0.09 : 0;
        const targetWingX = isGlideOpen ? 0.64 : mState === 'walk' ? 0.38 + walkWingBounce : 0.26 + flap;
        const targetWingZ = isGlideOpen ? 1.06 + flap : mState === 'walk' ? 0.42 + walkWingBounce * 0.5 : 0.26;
        const targetWingY = isGlideOpen ? 0.14 : 0.22;
        leftElytraPivot.rotation.x = THREE.MathUtils.damp(leftElytraPivot.rotation.x, targetWingX, 11, rawDt);
        leftElytraPivot.rotation.z = THREE.MathUtils.damp(leftElytraPivot.rotation.z, targetWingZ, 11, rawDt);
        leftElytraPivot.rotation.y = THREE.MathUtils.damp(leftElytraPivot.rotation.y, -targetWingY, 11, rawDt);
        rightElytraPivot.rotation.x = THREE.MathUtils.damp(rightElytraPivot.rotation.x, targetWingX, 11, rawDt);
        rightElytraPivot.rotation.z = THREE.MathUtils.damp(rightElytraPivot.rotation.z, -targetWingZ, 11, rawDt);
        rightElytraPivot.rotation.y = THREE.MathUtils.damp(rightElytraPivot.rotation.y, targetWingY, 11, rawDt);
        gearGlowMat.emissiveIntensity = 0.72 + sprintBoost * 1.1 + chargeStrength * 1.25 + Math.sin(idleClock * 3.4) * 0.16;
      }

      if (isPlayer3d && offHand === 'shield' && !isRanged) {
        const blockBlend = chargeStrength > 0.05 ? chargeStrength : 0;
        offHandShieldGroup.rotation.y = THREE.MathUtils.damp(
          offHandShieldGroup.rotation.y,
          Math.PI * 0.5 - blockBlend * 1.15,
          14,
          rawDt,
        );
        offHandShieldGroup.position.x = THREE.MathUtils.damp(
          offHandShieldGroup.position.x,
          (2.5 - blockBlend * 1.4) * px,
          14,
          rawDt,
        );
      }

      // Player Character Motion State (Idle / Walk / Sprint) + FORWARD-FACING (-Z) Arm Aiming
      const isChargedVisual = (isChanneling || isChargedProp) && !isRifle;
      const chargeRaiseRight = isChargedVisual ? chargeStrength * 0.52 : 0;
      const isShieldBlocking = offHand === 'shield' && isChargedVisual && !isRanged;
      const chargeChannelLeft = isShieldBlocking
        ? chargeStrength * 0.88
        : isChargedVisual
          ? chargeStrength * 0.72
          : 0;

      if (isPlayer3d) {
        const aimBodyYaw = isRifle || isCrossbow ? 0.24 : isBow ? 0.28 : torsoTwistY;
        const bowRightPitch = Math.PI * 0.46 + swingPitchX;
        const bowLeftPitch = Math.PI * 0.46 - bowDrawAmt * 0.22;
        const bowLeftYaw = 0.62 - bowDrawAmt * 0.28;

        if (mState === 'walk' || mState === 'sprint') {
          const isSprint = mState === 'sprint';
          walkPhase += dt * (isSprint ? 11.2 : 6.8);
          const amp = isSprint ? 0.82 : 0.48;
          const legSwing = Math.sin(walkPhase) * amp;
          rightLegPivot.rotation.x = legSwing;
          leftLegPivot.rotation.x = -legSwing;
          playerBodyRoot.position.y = Math.abs(Math.sin(walkPhase)) * (isSprint ? 0.055 : 0.028);
          playerBodyRoot.rotation.x = THREE.MathUtils.damp(
            playerBodyRoot.rotation.x,
            (isSprint ? -0.14 : 0) - torsoPitchX,
            14,
            rawDt,
          );
          playerBodyRoot.rotation.y = THREE.MathUtils.damp(
            playerBodyRoot.rotation.y,
            aimBodyYaw,
            swingTimer > 0 ? 32 : 12,
            rawDt,
          );

          if (isRifle || isCrossbow) {
            rightArmPivot.rotation.set(Math.PI * 0.44 + swingPitchX + reloadTilt * 0.35, -0.42, -0.04);
            leftArmPivot.rotation.set(Math.PI * 0.46, 0.48, 0.06);
            headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, -0.24, 10, rawDt);
          } else if (isBow) {
            rightArmPivot.rotation.set(bowRightPitch, -0.18, -0.04);
            leftArmPivot.rotation.set(bowLeftPitch, bowLeftYaw, 0.06);
            headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, -0.28, 10, rawDt);
          } else {
            leftArmPivot.rotation.set(
              legSwing * 0.72 + chargeChannelLeft,
              isShieldBlocking ? -0.62 : isChargedVisual ? -0.35 : 0,
              0,
            );
            rightArmPivot.rotation.set(
              0.24 - legSwing * 0.55 + swingPitchX + chargeRaiseRight,
              swingYawY,
              swingRollZ,
            );
            headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, 0, 10, rawDt);
          }
          activeAnimation = true;
        } else {
          rightLegPivot.rotation.x = THREE.MathUtils.damp(rightLegPivot.rotation.x, 0, 12, rawDt);
          leftLegPivot.rotation.x = THREE.MathUtils.damp(leftLegPivot.rotation.x, 0, 12, rawDt);
          playerBodyRoot.position.y = THREE.MathUtils.damp(playerBodyRoot.position.y, 0, 12, rawDt);
          playerBodyRoot.rotation.x = THREE.MathUtils.damp(playerBodyRoot.rotation.x, -torsoPitchX, 16, rawDt);
          playerBodyRoot.rotation.y = THREE.MathUtils.damp(
            playerBodyRoot.rotation.y,
            aimBodyYaw,
            swingTimer > 0 ? 32 : 12,
            rawDt,
          );

          if (isRifle || isCrossbow) {
            rightArmPivot.rotation.x = THREE.MathUtils.damp(
              rightArmPivot.rotation.x,
              Math.PI * 0.44 + swingPitchX + reloadTilt * 0.35,
              14,
              rawDt,
            );
            rightArmPivot.rotation.y = THREE.MathUtils.damp(rightArmPivot.rotation.y, -0.42, 12, rawDt);
            rightArmPivot.rotation.z = THREE.MathUtils.damp(rightArmPivot.rotation.z, -0.04, 12, rawDt);
            leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, Math.PI * 0.46, 12, rawDt);
            leftArmPivot.rotation.y = THREE.MathUtils.damp(leftArmPivot.rotation.y, 0.48, 12, rawDt);
            leftArmPivot.rotation.z = THREE.MathUtils.damp(leftArmPivot.rotation.z, 0.06, 12, rawDt);
            headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, -0.24, 12, rawDt);
          } else if (isBow) {
            rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, bowRightPitch, 16, rawDt);
            rightArmPivot.rotation.y = THREE.MathUtils.damp(rightArmPivot.rotation.y, -0.18, 14, rawDt);
            rightArmPivot.rotation.z = THREE.MathUtils.damp(rightArmPivot.rotation.z, -0.04, 14, rawDt);
            leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, bowLeftPitch, 16, rawDt);
            leftArmPivot.rotation.y = THREE.MathUtils.damp(leftArmPivot.rotation.y, bowLeftYaw, 16, rawDt);
            leftArmPivot.rotation.z = THREE.MathUtils.damp(leftArmPivot.rotation.z, 0.06, 14, rawDt);
            headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, -0.28, 12, rawDt);
          } else {
            leftArmPivot.rotation.x = THREE.MathUtils.damp(
              leftArmPivot.rotation.x,
              0.14 + chargeChannelLeft,
              12,
              rawDt,
            );
            leftArmPivot.rotation.y = THREE.MathUtils.damp(
              leftArmPivot.rotation.y,
              isShieldBlocking ? -0.62 : isChargedVisual ? -0.42 : 0,
              12,
              rawDt,
            );
            leftArmPivot.rotation.z = THREE.MathUtils.damp(leftArmPivot.rotation.z, 0, 12, rawDt);
            if (swingTimer > 0) {
              rightArmPivot.rotation.set(
                0.24 + swingPitchX + (isChargedVisual ? chargeRaiseRight * 0.4 : 0),
                swingYawY,
                swingRollZ,
              );
            } else {
              rightArmPivot.rotation.x = THREE.MathUtils.damp(
                rightArmPivot.rotation.x,
                0.24 + chargeRaiseRight,
                16,
                rawDt,
              );
              rightArmPivot.rotation.y = THREE.MathUtils.damp(
                rightArmPivot.rotation.y,
                isChargedVisual ? 0.22 : 0,
                16,
                rawDt,
              );
              rightArmPivot.rotation.z = THREE.MathUtils.damp(rightArmPivot.rotation.z, 0, 16, rawDt);
            }
            headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, 0, 12, rawDt);
          }
        }

        if (isBow) {
          rifleAimPivot.rotation.set(-Math.PI * 0.46, 0.18, 0.04);
          rifleAimPivot.position.set(0, 0, recoilZ);
          rightHandGrip.position.set(0, -10 * px, 1.5 * px);
        } else if (isRifle || isCrossbow) {
          rifleAimPivot.rotation.set(-Math.PI * 0.44, 0.42, 0.04);
          rifleAimPivot.position.set(0, 0, recoilZ);
          rightHandGrip.position.set(0, -10 * px, 1.5 * px);
        } else {
          rightHandGrip.position.set(0, -9.2 * px, -2.0 * px + lungeZ);
        }

        elementEntries.forEach((entry, idx) => {
          if (entry.animateFloat) {
            entry.wrapper.position.y = Math.sin(idleClock * 2.2 + idx * 0.4) * 0.022;
          }
        });
      }

      if (isFirstPerson) {
        if (!isRifle && !isBow && !isCrossbow && swingTimer > 0) {
          const f = Math.sin(swingProgress * swingProgress * Math.PI);
          const f1 = Math.sin(Math.sqrt(swingProgress) * Math.PI);
          if (kind === 'axe' || kind === 'hammer') {
            const lift = swingProgress < 0.34 ? Math.sin((swingProgress / 0.34) * Math.PI * 0.5) : 0;
            const crash = swingProgress >= 0.34 ? Math.sin(((swingProgress - 0.34) / 0.66) * Math.PI) : 0;
            fpSwingPivot.position.set(-0.08 * crash, 0.18 * lift - 0.24 * crash, -0.26 * crash);
            _q1.setFromAxisAngle(_axisX, THREE.MathUtils.degToRad(34 * lift - 96 * crash));
            _q2.setFromAxisAngle(_axisZ, THREE.MathUtils.degToRad(8 * crash));
            fpSwingPivot.quaternion.copy(_q1).multiply(_q2);
          } else if (kind === 'spear' || kind === 'trident') {
            const thrustZ = swingProgress < 0.28 ? 0.12 * (swingProgress / 0.28) : -0.44 * f1;
            fpSwingPivot.position.set(-0.06 * f1, 0.04 * f1, thrustZ);
            _q1.setFromAxisAngle(_axisX, THREE.MathUtils.degToRad(-28 * f1));
            fpSwingPivot.quaternion.copy(_q1);
          } else if (kind === 'scythe') {
            fpSwingPivot.position.set(-0.48 * f1, 0.02, -0.22 * f);
            _q1.setFromAxisAngle(_axisY, THREE.MathUtils.degToRad(75 - 125 * swingProgress));
            _q2.setFromAxisAngle(_axisZ, THREE.MathUtils.degToRad(62 * f1));
            fpSwingPivot.quaternion.copy(_q1).multiply(_q2);
          } else if (kind === 'pickaxe' || kind === 'shovel' || kind === 'hoe') {
            fpSwingPivot.position.set(-0.12 * f1, -0.18 * f1, -0.24 * f);
            _q1.setFromAxisAngle(_axisX, THREE.MathUtils.degToRad(-88 * f1));
            fpSwingPivot.quaternion.copy(_q1);
          } else {
            // Sword / Staff / Shield
            const dirSign = meleeComboStep === 0 ? 1 : -1;
            fpSwingPivot.position.set(
              -0.36 * f1 * dirSign,
              0.14 * Math.sin(Math.sqrt(swingProgress) * Math.PI * 2),
              -0.22 * f,
            );
            _q1.setFromAxisAngle(_axisY, THREE.MathUtils.degToRad((45 - 20 * f1) * dirSign));
            _q2.setFromAxisAngle(_axisZ, THREE.MathUtils.degToRad(-22 * f1 * dirSign));
            _q3.setFromAxisAngle(_axisX, THREE.MathUtils.degToRad(-82 * f1));
            _q4.setFromAxisAngle(_axisY, THREE.MathUtils.degToRad(-45 * dirSign));
            fpSwingPivot.quaternion.copy(_q1).multiply(_q2).multiply(_q3).multiply(_q4);
          }
          fpArmPivot.rotation.set(chargeStrength * 0.16, 0, -reloadTilt * 0.25);
        } else {
          fpSwingPivot.position.set(0, 0, 0);
          fpSwingPivot.quaternion.identity();
          fpArmPivot.rotation.x = isRifle || isCrossbow
            ? swingPitchX * 0.85 + reloadTilt * 0.65
            : isBow
              ? bowDrawAmt * 0.08 + swingPitchX * 0.5
              : chargeStrength * 0.2;
          fpArmPivot.rotation.y = 0;
          fpArmPivot.rotation.z = -reloadTilt * 0.25;
        }
        fpArmPivot.position.y = -0.26 + Math.sin(idleClock * 2.4) * 0.005;
        fpArmPivot.position.z = -0.48 + recoilZ * 0.9 + bowDrawAmt * 0.04;
        activeAnimation = true;
      }

      if (isSingleWeapon) {
        singleWeaponRoot.rotation.y += dt * (reloadTimer > 0 ? 1.65 : 0.42);
        activeAnimation = true;
      }

      // Exploded view & Pose Damping (block_3d)
      if (Math.abs(currentExplode - targetExplode) > 0.001) {
        currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 10, rawDt);
        activeAnimation = true;
      } else {
        currentExplode = targetExplode;
      }

      elementEntries.forEach((entry) => {
        if (!entry.animateFloat) {
          entry.wrapper.position
            .copy(entry.basePos)
            .addScaledVector(entry.explodeDir, currentExplode * 0.55);
        }
      });

      const targetPose = getTargetPose();
      const targetPosVec = _vec3.set(targetPose.pos[0], targetPose.pos[1], targetPose.pos[2]);
      if (currentPosePos.distanceTo(targetPosVec) > 0.001) {
        currentPosePos.x = THREE.MathUtils.damp(currentPosePos.x, targetPosVec.x, 10, rawDt);
        currentPosePos.y = THREE.MathUtils.damp(currentPosePos.y, targetPosVec.y, 10, rawDt);
        currentPosePos.z = THREE.MathUtils.damp(currentPosePos.z, targetPosVec.z, 10, rawDt);
        activeAnimation = true;
      } else {
        currentPosePos.copy(targetPosVec);
      }

      if (
        Math.abs(currentPoseRot.x - targetPose.rot[0]) > 0.002 ||
        Math.abs(currentPoseRot.y - targetPose.rot[1]) > 0.002 ||
        Math.abs(currentPoseRot.z - targetPose.rot[2]) > 0.002
      ) {
        currentPoseRot.x = THREE.MathUtils.damp(currentPoseRot.x, targetPose.rot[0], 10, rawDt);
        currentPoseRot.y = THREE.MathUtils.damp(currentPoseRot.y, targetPose.rot[1], 10, rawDt);
        currentPoseRot.z = THREE.MathUtils.damp(currentPoseRot.z, targetPose.rot[2], 10, rawDt);
        activeAnimation = true;
      } else {
        currentPoseRot.set(targetPose.rot[0], targetPose.rot[1], targetPose.rot[2]);
      }

      if (
        Math.abs(currentPoseScale.x - targetPose.scale[0]) > 0.002 ||
        Math.abs(currentPoseScale.y - targetPose.scale[1]) > 0.002 ||
        Math.abs(currentPoseScale.z - targetPose.scale[2]) > 0.002
      ) {
        currentPoseScale.x = THREE.MathUtils.damp(currentPoseScale.x, targetPose.scale[0], 10, rawDt);
        currentPoseScale.y = THREE.MathUtils.damp(currentPoseScale.y, targetPose.scale[1], 10, rawDt);
        currentPoseScale.z = THREE.MathUtils.damp(currentPoseScale.z, targetPose.scale[2], 10, rawDt);
        activeAnimation = true;
      } else {
        currentPoseScale.set(targetPose.scale[0], targetPose.scale[1], targetPose.scale[2]);
      }

      posePivot.position.copy(currentPosePos);
      posePivot.rotation.copy(currentPoseRot);
      posePivot.scale.copy(currentPoseScale);

      headRefGroup.visible = vm === 'block_3d' && p === 'head';
      handRefGroup.visible =
        vm === 'block_3d' &&
        (p === 'thirdperson_righthand' || p === 'firstperson_righthand');

      return activeAnimation;
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const controlsMoved = controls.update();
        const animating = stepScene(rawDt);

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || animating || (controls.enableDamping && controlsMoved)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function resetCamera() {
      const { viewMode: vm, isSuitProject: isSuit, pose: p, showTargetDummy: dummyOn, activeKitItem: kit } = propsRef.current;
      const isRanged = kit?.kind === 'rifle' || kit?.kind === 'bow' || kit?.kind === 'crossbow';
      if (vm === 'player_3d' && isSuit) {
        if (dummyOn && isRanged) {
          camera.position.set(-1.35, 1.72, -4.45);
          controls.target.set(-0.04, 1.06, -1.15);
        } else {
          camera.position.set(-1.35, 1.55, -2.55);
          controls.target.set(0, 0.98, 0);
        }
        controls.enabled = true;
      } else if (vm === 'firstperson') {
        camera.position.set(0, 1.32, 0);
        controls.target.set(-0.08, 1.24, -2.65);
        camera.lookAt(controls.target);
        controls.enabled = false;
      } else if (vm === 'weapon_single') {
        camera.position.set(1.25, 0.95, 1.35);
        controls.target.set(0, 0.65, 0);
        controls.enabled = true;
      } else if (p === 'gui') {
        camera.position.set(0, 0.5, 2.3);
        controls.target.set(0, 0.45, 0);
        controls.enabled = true;
      } else {
        camera.position.set(-1.65, 1.45, -2.15);
        controls.target.set(0, 0.55, 0);
        controls.enabled = true;
      }
      controls.update();
      requestRender();
    }

    function triggerSwing() {
      triggerWeaponAction();
      requestRender();
    }

    function triggerBurst() {
      if (propsRef.current.activeKitItem?.kind !== 'rifle') {
        triggerWeaponAction();
        requestRender();
        return;
      }
      triggerWeaponAction();
      burstTimers.push(0.11, 0.22);
      requestRender();
    }

    function triggerReload() {
      reloadTimer = RELOAD_DURATION;
      requestRender();
    }

    function zoomBy(factor: number) {
      const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
      const nextLen = THREE.MathUtils.clamp(dir.length() * factor, controls.minDistance, controls.maxDistance);
      dir.setLength(nextLen);
      camera.position.copy(controls.target).add(dir);
      controls.update();
      requestRender();
    }

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const targets = elementEntries.map((entry) => entry.mesh);
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.elementId as string;
        propsRef.current.onSelectElement(hitId);
      } else {
        propsRef.current.onSelectElement(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    controls.addEventListener('change', requestRender);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.fov = w / h < 0.85 ? 45 : 40;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    sceneApiRef.current = {
      rebuildModel,
      rebuildHeldWeapon,
      updateTexture,
      updatePlayerSkin,
      updateVfxTheme,
      updateSelection,
      updateGrid,
      resetCamera,
      triggerSwing,
      triggerBurst,
      triggerReload,
      zoomBy,
      requestRender,
    };

    updatePlayerSkin();
    updateVfxTheme();
    rebuildModel();
    rebuildHeldWeapon();
    updateTexture();
    updateGrid();
    resetCamera();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('change', requestRender);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      clearModel();
      clearHeldWeapons();
      activeProjectiles.forEach((p) => scene.remove(p.mesh));
      activeSparks.forEach((s) => scene.remove(s.mesh));
      activeVfx.forEach((fx) => {
        scene.remove(fx.obj);
        if (fx.mat) fx.mat.dispose();
      });
      activeVfx.length = 0;
      stuckArrows.forEach((sa) => targetBoardPivot.remove(sa.mesh));
      stuckArrows.length = 0;
      modelMaterial.dispose();
      emissiveMaterial.dispose();
      weapon3dMaterial.dispose();
      weapon3dEmissiveMaterial.dispose();
      voxelWeaponMaterial.dispose();
      playerSkinMaterial.dispose();
      armorGlintMaterial.dispose();
      weaponGlintMaterial.dispose();
      if (activeTexture) activeTexture.dispose();
      if (activeSkinTexture) activeSkinTexture.dispose();
      if (activeWeapon3dTexture) activeWeapon3dTexture.dispose();
      if (floorCircleTex) floorCircleTex.dispose();
      if (backHaloTex) backHaloTex.dispose();
      if (muzzleFlashTex) muzzleFlashTex.dispose();
      if (glintTex) glintTex.dispose();
      if (chargeRingTex) chargeRingTex.dispose();
      if (slashCrescentTex) slashCrescentTex.dispose();
      if (shockwaveRingTex) shockwaveRingTex.dispose();
      targetBoardTex.dispose();
      targetWoodMat.dispose();
      targetIronMat.dispose();
      targetFaceMat.dispose();
      targetBullseyeGlowMat.dispose();
      targetBaseGeo.dispose();
      targetPostGeo.dispose();
      targetBackingGeo.dispose();
      targetPlateGeo.dispose();
      targetCoreGeo.dispose();
      targetWingGeo.dispose();
      muzzleFlashGeo.dispose();
      muzzleFlashMat.dispose();
      projectileBoltGeo.dispose();
      projectileMat.dispose();
      projectileCoreMat.dispose();
      arrowShaftGeo.dispose();
      arrowCollarGeo.dispose();
      arrowHeadCoreGeo.dispose();
      arrowBarbGeo.dispose();
      arrowFletchGeo.dispose();
      arrowNockGeo.dispose();
      arrowTrailGeo.dispose();
      arrowShaftMat.dispose();
      arrowTrimMat.dispose();
      arrowHeadGlowMat.dispose();
      arrowFletchMat.dispose();
      arrowTrailMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
      vfxCrescentPlaneGeo.dispose();
      vfxShockwavePlaneGeo.dispose();
      vfxSpikeGeo.dispose();
      vfxBeamGeo.dispose();
      vfxRuneOrbGeo.dispose();
      vfxLightningSegGeo.dispose();
      vfxSlashMat.dispose();
      vfxShockMat.dispose();
      vfxGlowSolidMat.dispose();
      vfxWhiteCoreMat.dispose();
      chargeRingGeo.dispose();
      chargeRingMat.dispose();
      chargeMoteGeo.dispose();
      chargeMoteMat.dispose();
      floorCircleGeo.dispose();
      floorCircleMat.dispose();
      backHaloGeo.dispose();
      backHaloMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      envTex.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      blockBorderGeo.dispose();
      blockBorderMat.dispose();
      headBoxGeo.dispose();
      armRefGeo.dispose();
      rightLegSkinGeo.dispose();
      leftLegSkinGeo.dispose();
      torsoSkinGeo.dispose();
      headSkinGeo.dispose();
      rightArmSkinGeo.dispose();
      leftArmSkinGeo.dispose();
      (fpArmMesh.geometry as THREE.BufferGeometry).dispose();
      staticRigGeos.forEach((g) => g.dispose());
      gearDarkMat.dispose();
      gearPrimaryMat.dispose();
      gearTrimMat.dispose();
      gearGlowMat.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneApiRef.current?.rebuildModel();
  }, [model, viewMode, isSuitProject]);

  useEffect(() => {
    sceneApiRef.current?.rebuildHeldWeapon();
  }, [activeKitItem, handScale, viewMode, model]);

  useEffect(() => {
    sceneApiRef.current?.updateTexture();
  }, [textureDataUrl]);

  useEffect(() => {
    sceneApiRef.current?.updatePlayerSkin();
    sceneApiRef.current?.updateVfxTheme();
  }, [suitTheme]);

  useEffect(() => {
    sceneApiRef.current?.updateSelection();
  }, [selectedElementId]);

  useEffect(() => {
    sceneApiRef.current?.updateGrid();
  }, [showGrid, viewMode]);

  const isRangedMode =
    activeKitItem?.kind === 'rifle' ||
    activeKitItem?.kind === 'bow' ||
    activeKitItem?.kind === 'crossbow';

  useEffect(() => {
    sceneApiRef.current?.resetCamera();
  }, [cameraResetSignal, viewMode, isSuitProject, showTargetDummy, isRangedMode]);

  useEffect(() => {
    sceneApiRef.current?.requestRender();
  }, [pose, explodedFactor, motionState, showMagicHalo, showTargetDummy, showElytra, offHandItem, animSpeed, weaponCharged]);

  useEffect(() => {
    if (swingTrigger > 0) {
      sceneApiRef.current?.triggerSwing();
    }
  }, [swingTrigger]);

  useEffect(() => {
    if (burstTrigger > 0) {
      sceneApiRef.current?.triggerBurst();
    }
  }, [burstTrigger]);

  useEffect(() => {
    if (reloadTrigger > 0) {
      sceneApiRef.current?.triggerReload();
    }
  }, [reloadTrigger]);

  useEffect(() => {
    if (zoomDeltaSignal && zoomDeltaSignal.id > 0) {
      sceneApiRef.current?.zoomBy(zoomDeltaSignal.factor);
    }
  }, [zoomDeltaSignal]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      {viewMode === 'firstperson' && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-10">
          {isRangedMode ? (
            <div className="relative w-6 h-6">
              <span className="absolute left-1/2 top-0 -translate-x-1/2 w-0.5 h-2 bg-sky-300/90" />
              <span className="absolute left-1/2 bottom-0 -translate-x-1/2 w-0.5 h-2 bg-sky-300/90" />
              <span className="absolute top-1/2 left-0 -translate-y-1/2 h-0.5 w-2 bg-sky-300/90" />
              <span className="absolute top-1/2 right-0 -translate-y-1/2 h-0.5 w-2 bg-sky-300/90" />
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-amber-300" />
            </div>
          ) : (
            <div className="relative w-4 h-4 opacity-80">
              <span className="absolute left-1/2 top-0 -translate-x-1/2 w-0.5 h-4 bg-white/85" />
              <span className="absolute top-1/2 left-0 -translate-y-1/2 h-0.5 w-4 bg-white/85" />
            </div>
          )}
        </div>
      )}
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0F1115]/90 z-20">
          <div className="text-center space-y-2 px-6 py-4 rounded-xl bg-[#171A21] border border-white/10">
            <p className="text-sm font-medium text-slate-100">3D 渲染上下文暂时中断</p>
            <p className="text-xs text-slate-400">正在尝试恢复 WebGL 视口，或请刷新页面重试。</p>
          </div>
        </div>
      )}
    </div>
  );
};
