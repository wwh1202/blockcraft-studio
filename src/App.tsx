import React, { useEffect, useRef, useState } from 'react';
import { Github } from 'lucide-react';
import { BUILTIN_PRESETS, buildStandardWeaponKit } from './data/presets';
import {
  CropSubType,
  DisplayPose,
  KitItemKind,
  MinecraftElement,
  MinecraftModelProject,
  ModelCategory,
  OffHandItemKind,
  PixelRegionBlueprint,
  ShowcaseMotionState,
  ShowcaseViewMode,
  SuitPaletteTheme,
  WeaponKitItem,
} from './types/minecraft';
import { Viewport3D } from './components/Viewport3D';
import { BottomDock } from './components/BottomDock';
import { renderBlueprintToDataUrl } from './utils/pixelEngine';
import { downloadResourcePackZip, parseImportedModelFile } from './utils/exporters';
import { soundEngine } from './utils/soundEngine';

const STORAGE_KEY = 'blockcraft_studio_project_v9';

const VALID_KIT_KINDS = new Set<KitItemKind>([
  'sword',
  'rifle',
  'bow',
  'crossbow',
  'trident',
  'pickaxe',
  'axe',
  'shovel',
  'hoe',
  'scythe',
  'hammer',
  'spear',
  'staff',
  'shield',
  'elytra',
  'totem',
  'ingot',
  'crystal',
  'gem',
]);

function loadInitialProject(): MinecraftModelProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MinecraftModelProject;
      if (parsed && Array.isArray(parsed.stages) && parsed.stages.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted cache
  }
  return BUILTIN_PRESETS[0];
}

export default function App() {
  const [project, setProject] = useState<MinecraftModelProject>(loadInitialProject);
  const [activeStageIndex, setActiveStageIndex] = useState<number>(() => {
    const init = loadInitialProject();
    return Math.max(0, init.stages.length - 1);
  });
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [pose, setPose] = useState<DisplayPose>('default');
  const [explodedFactor, setExplodedFactor] = useState<number>(0);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);

  // Full Suit & Character Showcase State
  const isSuitProject =
    project.category === 'suit' || Boolean(project.weaponKit && project.weaponKit.length > 0);
  const [viewMode, setViewMode] = useState<ShowcaseViewMode>(() =>
    loadInitialProject().category === 'suit' ? 'player_3d' : 'block_3d',
  );
  const [activeKitItemId, setActiveKitItemId] = useState<string | null>(() => {
    const init = loadInitialProject();
    return init.weaponKit?.[0]?.id || null;
  });
  const [handScale, setHandScale] = useState<number>(() => {
    const init = loadInitialProject();
    return init.weaponKit?.[0]?.defaultScale ?? 1.0;
  });
  const [motionState, setMotionState] = useState<ShowcaseMotionState>('idle');
  const [showMagicHalo, setShowMagicHalo] = useState<boolean>(true);
  const [showTargetDummy, setShowTargetDummy] = useState<boolean>(true);
  const [showElytra, setShowElytra] = useState<boolean>(true);
  const [offHandItem, setOffHandItem] = useState<OffHandItemKind>('shield');
  const [animSpeed, setAnimSpeed] = useState<number>(1.0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [weaponCharged, setWeaponCharged] = useState<boolean>(false);
  const [swingTrigger, setSwingTrigger] = useState<number>(0);
  const [burstTrigger, setBurstTrigger] = useState<number>(0);
  const [reloadTrigger, setReloadTrigger] = useState<number>(0);
  const [targetHitCount, setTargetHitCount] = useState<number>(0);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [openGitHubSignal, setOpenGitHubSignal] = useState<number>(0);
  const [zoomDeltaSignal, setZoomDeltaSignal] = useState<{ id: number; factor: number }>({
    id: 0,
    factor: 1,
  });

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    soundEngine.enabled = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // ignore quota limits
    }
  }, [project]);

  const activeStage = project.stages[activeStageIndex] || project.stages[0];
  const activeKitItem =
    project.weaponKit?.find((k) => k.id === activeKitItemId) || project.weaponKit?.[0] || null;

  const isRifleActive = activeKitItem?.kind === 'rifle';
  const isBowActive = activeKitItem?.kind === 'bow';
  const isCrossbowActive = activeKitItem?.kind === 'crossbow';
  const isRangedActive = isRifleActive || isBowActive || isCrossbowActive;
  const attackButtonLabel = weaponCharged
    ? isRifleActive
      ? '释放超频光束 (Space)'
      : isBowActive || isCrossbowActive
        ? '释放三重神箭 (Space)'
        : '释放蓄力大招 (Space)'
    : isRifleActive
      ? '开火射击 (Space)'
      : isBowActive
        ? '拉弓射箭 (Space)'
        : isCrossbowActive
          ? '扣弩齐射 (Space)'
          : activeKitItem?.kind === 'sword'
            ? '连招剑气 (Space)'
            : activeKitItem?.kind === 'scythe'
              ? '镰刃横扫 (Space)'
              : activeKitItem?.kind === 'axe' || activeKitItem?.kind === 'hammer'
                ? '重锤裂地 (Space)'
                : activeKitItem?.kind === 'spear' || activeKitItem?.kind === 'trident'
                  ? '雷霆突刺 (Space)'
                  : activeKitItem?.kind === 'staff' || activeKitItem?.kind === 'crystal' || activeKitItem?.kind === 'totem'
                    ? '施法弹幕 (Space)'
                    : activeKitItem?.kind === 'shield'
                      ? '圣盾冲撞 (Space)'
                      : '挥动攻击 (Space)';

  const handleCycleOffHand = () => {
    setOffHandItem((prev) => (prev === 'shield' ? 'totem' : prev === 'totem' ? 'none' : 'shield'));
    soundEngine.playUiTick();
  };

  const handleTriggerSwing = () => {
    setSwingTrigger((n) => n + 1);
    if (isBowActive || isCrossbowActive) {
      soundEngine.playBowRelease(animSpeed);
    } else {
      soundEngine.playSlashOrFire(isRifleActive, animSpeed);
    }
  };

  const handleTriggerBurst = () => {
    if (!isRifleActive) {
      handleTriggerSwing();
      return;
    }
    setBurstTrigger((n) => n + 1);
    soundEngine.playSlashOrFire(true, animSpeed);
  };

  const handleTriggerReload = () => {
    setWeaponCharged(true);
    setReloadTrigger((n) => n + 1);
    soundEngine.playReloadOrCast(isRifleActive, animSpeed);
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEngine.enabled = next;
      if (next) soundEngine.playUiTick();
      return next;
    });
  };

  const swingHandlerRef = useRef(handleTriggerSwing);
  swingHandlerRef.current = handleTriggerSwing;

  // Global Space key triggers Swing / Fire Attack when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      swingHandlerRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const handleSelectPreset = (preset: MinecraftModelProject) => {
    setProject({ ...preset, updatedAt: Date.now() });
    setActiveStageIndex(preset.stages.length - 1);
    setSelectedElementId(null);
    setExplodedFactor(0);
    setMotionState('idle');
    const isSuit = preset.category === 'suit' || Boolean(preset.weaponKit?.length);
    setViewMode(isSuit ? 'player_3d' : 'block_3d');
    const firstKit = preset.weaponKit?.[0] || null;
    setActiveKitItemId(firstKit?.id || null);
    setHandScale(firstKit?.defaultScale ?? 1.0);
    setPose(
      preset.category === 'weapon'
        ? 'thirdperson_righthand'
        : preset.category === 'cosmetic'
          ? 'head'
          : 'default',
    );
    setGenerationError(null);
    setWeaponCharged(false);
    setCameraResetSignal((n) => n + 1);
  };

  const handleSelectKitItem = (item: WeaponKitItem) => {
    setActiveKitItemId(item.id);
    setHandScale(item.defaultScale);
    setWeaponCharged(false);
    soundEngine.playUiTick();
  };

  const handleUpdateElement = (updated: MinecraftElement) => {
    setProject((prev) => {
      const stages = prev.stages.map((st, idx) => {
        if (idx !== activeStageIndex) return st;
        return {
          ...st,
          model: {
            ...st.model,
            elements: st.model.elements.map((el) => (el.id === updated.id ? updated : el)),
          },
        };
      });
      return { ...prev, stages, updatedAt: Date.now() };
    });
  };

  const handleAddElement = () => {
    const newId = `el_${Date.now()}`;
    const newEl: MinecraftElement = {
      id: newId,
      name: `新建立方体_${activeStage.model.elements.length + 1}`,
      ...(isSuitProject ? { bone: 'torso' as const } : {}),
      from: [6, 4, 6],
      to: [10, 8, 10],
      faces: {
        north: { uv: [0, 0, 6, 6], texture: '#0' },
        south: { uv: [0, 0, 6, 6], texture: '#0' },
        east: { uv: [0, 0, 6, 6], texture: '#0' },
        west: { uv: [0, 0, 6, 6], texture: '#0' },
        up: { uv: [0, 0, 6, 6], texture: '#0' },
        down: { uv: [0, 0, 6, 6], texture: '#0' },
      },
    };
    setProject((prev) => {
      const stages = prev.stages.map((st, idx) =>
        idx === activeStageIndex
          ? {
              ...st,
              model: {
                ...st.model,
                elements: [...st.model.elements, newEl],
              },
            }
          : st,
      );
      return { ...prev, stages, updatedAt: Date.now() };
    });
    setSelectedElementId(newId);
  };

  const handleDeleteElement = (id: string) => {
    setProject((prev) => {
      const stages = prev.stages.map((st, idx) =>
        idx === activeStageIndex
          ? {
              ...st,
              model: {
                ...st.model,
                elements: st.model.elements.filter((el) => el.id !== id),
              },
            }
          : st,
      );
      return { ...prev, stages, updatedAt: Date.now() };
    });
    if (selectedElementId === id) setSelectedElementId(null);
  };

  const handleChangeTexture = (nextUrl: string) => {
    setProject((prev) => {
      const stages = prev.stages.map((st, idx) =>
        idx === activeStageIndex ? { ...st, textureDataUrl: nextUrl } : st,
      );
      return { ...prev, stages, updatedAt: Date.now() };
    });
  };

  const handleUpdateProjectMeta = (patch: Partial<MinecraftModelProject>) => {
    setProject((prev) => ({ ...prev, ...patch, updatedAt: Date.now() }));
  };

  const handleGenerateAiModel = async (params: {
    prompt: string;
    category: ModelCategory;
    subType: CropSubType;
    textureSize: 16 | 32 | 64;
    stageCount: number;
    baseMaterial: string;
    customModelDataStart: number;
    equippableHead: boolean;
    detailLevel: 'standard' | 'high';
  }) => {
    setIsGenerating(true);
    setGenerationError(null);
    try {
      const res = await fetch('/api/generate-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: params.prompt,
          category: params.category,
          subType: params.subType,
          textureSize: params.textureSize,
          stageCount: params.stageCount,
          detailLevel: params.detailLevel,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '服务端生成模型失败');
      }

      const textureDataUrl = renderBlueprintToDataUrl(
        params.textureSize,
        (data.paletteRegions || []) as PixelRegionBlueprint[],
        Date.now() % 10000,
      );

      const namespace =
        params.category === 'crop' || params.category === 'tool'
          ? 'customcrops'
          : params.category === 'weapon'
            ? 'rpgweapons'
            : 'cosmetics';

      const displayPreset =
        params.category === 'weapon'
          ? {
              thirdperson_righthand: {
                rotation: [0, -90, 55] as [number, number, number],
                translation: [0, 4, 0.5] as [number, number, number],
                scale: [0.95, 0.95, 0.95] as [number, number, number],
              },
              firstperson_righthand: {
                rotation: [0, -90, 25] as [number, number, number],
                translation: [1.13, 3.2, 1.13] as [number, number, number],
                scale: [0.75, 0.75, 0.75] as [number, number, number],
              },
              gui: {
                rotation: [30, 225, 0] as [number, number, number],
                translation: [0, -1, 0] as [number, number, number],
                scale: [0.68, 0.68, 0.68] as [number, number, number],
              },
            }
          : params.category === 'cosmetic' || params.category === 'suit'
            ? {
                head: {
                  rotation: [0, 0, 0] as [number, number, number],
                  translation: [0, 2, 0] as [number, number, number],
                  scale: [1.0, 1.0, 1.0] as [number, number, number],
                },
                gui: {
                  rotation: [25, 225, 0] as [number, number, number],
                  translation: [0, -0.5, 0] as [number, number, number],
                  scale: [0.65, 0.65, 0.65] as [number, number, number],
                },
              }
            : {
                gui: {
                  rotation: [30, 225, 0] as [number, number, number],
                  translation: [0, -0.5, 0] as [number, number, number],
                  scale: [0.65, 0.65, 0.65] as [number, number, number],
                },
              };

      const stages = (data.stages as Array<{ label: string; elements: MinecraftElement[] }>).map(
        (st, idx) => {
          const modelKey =
            data.stages.length > 1 ? `${data.modelKey}_stage_${idx}` : data.modelKey;
          return {
            id: `ai_stage_${idx}_${Date.now()}`,
            stageIndex: idx,
            label: st.label,
            modelKey,
            customModelData: params.customModelDataStart + idx,
            textureSize: params.textureSize,
            textureDataUrl,
            model: {
              credit: 'Generated by BlockCraft Studio',
              texture_size: [params.textureSize, params.textureSize] as [number, number],
              textures: {
                '0': `${namespace}:item/${modelKey}`,
                particle: `${namespace}:item/${modelKey}`,
              },
              elements: st.elements,
              display: displayPreset,
            },
          };
        },
      );

      let weaponKit: WeaponKitItem[] | undefined;
      const suitTheme: SuitPaletteTheme | undefined = data.suitTheme;
      if (params.category === 'suit' && suitTheme) {
        const rawSpecs = (data.weaponKitSpecs || []) as Array<{
          kind: string;
          name: string;
          defaultScale?: number;
        }>;
        const shortTitle = data.displayName.slice(0, 4);
        const canonicalFallback: Array<{ kind: KitItemKind; name: string; defaultScale: number }> = [
          { kind: 'sword', name: `${shortTitle}圣剑`, defaultScale: 1.0 },
          { kind: 'bow', name: `${shortTitle}长弓`, defaultScale: 1.05 },
          { kind: 'crossbow', name: `${shortTitle}连弩`, defaultScale: 1.0 },
          { kind: 'trident', name: `${shortTitle}三叉戟`, defaultScale: 1.08 },
          { kind: 'staff', name: `${shortTitle}法杖`, defaultScale: 1.15 },
          { kind: 'pickaxe', name: '魔纹矿镐', defaultScale: 1.0 },
          { kind: 'axe', name: '魔纹战斧', defaultScale: 1.0 },
          { kind: 'shovel', name: '魔纹工铲', defaultScale: 1.0 },
          { kind: 'hoe', name: '魔纹秘锄', defaultScale: 1.0 },
          { kind: 'scythe', name: '魔纹战镰', defaultScale: 1.05 },
          { kind: 'hammer', name: '圣印重锤', defaultScale: 1.05 },
          { kind: 'spear', name: '破晓长枪', defaultScale: 1.1 },
          { kind: 'shield', name: '套装纹章盾', defaultScale: 1.0 },
          { kind: 'elytra', name: '套装流光翅', defaultScale: 1.0 },
          { kind: 'totem', name: '护命不死图腾', defaultScale: 0.9 },
          { kind: 'crystal', name: '魔导结晶核', defaultScale: 0.85 },
        ];
        const parsedSpecs = rawSpecs
          .filter((s) => VALID_KIT_KINDS.has(s.kind as KitItemKind))
          .map((s) => ({
            kind: s.kind as KitItemKind,
            name: s.name || '套装武器',
            defaultScale: Number(s.defaultScale) || 1.0,
          }));
        const presentKinds = new Set(parsedSpecs.map((s) => s.kind));
        const normalizedSpecs = [
          ...parsedSpecs,
          ...canonicalFallback.filter((fb) => !presentKinds.has(fb.kind)),
        ].slice(0, 16);
        weaponKit = buildStandardWeaponKit(
          data.modelKey,
          suitTheme,
          params.customModelDataStart,
          normalizedSpecs,
        );
      }

      const nextProject: MinecraftModelProject = {
        id: `ai_${Date.now()}`,
        name: data.modelKey,
        displayName: data.displayName,
        namespace,
        category: params.category,
        subType: params.subType,
        targetVersion: project.targetVersion,
        pluginFormat: project.pluginFormat,
        baseMaterial: params.baseMaterial,
        customModelDataStart: params.customModelDataStart,
        equippableHead: params.equippableHead,
        renderMode: 'display_entity',
        ...(suitTheme ? { suitTheme } : {}),
        ...(weaponKit ? { weaponKit } : {}),
        stages,
        updatedAt: Date.now(),
      };

      setProject(nextProject);
      setActiveStageIndex(stages.length - 1);
      setSelectedElementId(null);
      setExplodedFactor(0);
      setViewMode(params.category === 'suit' ? 'player_3d' : 'block_3d');
      setActiveKitItemId(weaponKit?.[0]?.id || null);
      setHandScale(weaponKit?.[0]?.defaultScale ?? 1.0);
      setPose(
        params.category === 'weapon'
          ? 'thirdperson_righthand'
          : params.category === 'cosmetic'
            ? 'head'
            : 'default',
      );
      setCameraResetSignal((n) => n + 1);
      showToast(
        weaponKit
          ? `已生成「${data.displayName}」全套时装与 ${weaponKit.length} 件配套武器`
          : `已生成「${data.displayName}」（含 ${stages.length} 个模型阶段）`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '生成失败，请稍后重试';
      setGenerationError(msg);
      showToast(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleImportModelFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const imported = parseImportedModelFile(text, file.name);
        const fallbackTex =
          imported.textureDataUrl ||
          renderBlueprintToDataUrl(imported.textureSize, [
            { uvRect: [0, 0, 16, 16], baseColor: '#10b981', accentColor: '#34d399', pattern: 'noise', outline: true },
          ]);

        const nextProject: MinecraftModelProject = {
          ...project,
          id: `imp_${Date.now()}`,
          name: imported.name,
          displayName: `${imported.name} (已导入)`,
          category: 'cosmetic',
          weaponKit: undefined,
          suitTheme: undefined,
          stages: [
            {
              id: 'stage_0',
              stageIndex: 0,
              label: '导入模型',
              modelKey: imported.name,
              customModelData: project.customModelDataStart,
              textureSize: imported.textureSize,
              textureDataUrl: fallbackTex,
              model: {
                credit: 'Imported into BlockCraft Studio',
                texture_size: [imported.textureSize, imported.textureSize],
                textures: {
                  '0': `${project.namespace}:item/${imported.name}`,
                  particle: `${project.namespace}:item/${imported.name}`,
                },
                elements: imported.elements,
                display: imported.display,
              },
            },
          ],
          updatedAt: Date.now(),
        };
        setProject(nextProject);
        setActiveStageIndex(0);
        setSelectedElementId(null);
        setViewMode('block_3d');
        setCameraResetSignal((n) => n + 1);
        showToast(`已导入 ${file.name}（${imported.elements.length} 个元件）`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '导入模型文件失败');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportZip = async () => {
    try {
      await downloadResourcePackZip(project);
      showToast(`已导出 MC ${project.targetVersion} 资源包 ZIP（含 .bbmodel 与插件配置）`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导出压缩包失败');
    }
  };

  const viewModeLabel =
    viewMode === 'player_3d'
      ? '第三人称角色'
      : viewMode === 'firstperson'
        ? '第一人称手持'
        : viewMode === 'weapon_single'
          ? '单件 3D 武器'
          : '3D 元件拆解';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0F1115] text-slate-100 select-none">
      {/* Three-Zone Top Bar Contract */}
      <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-8 px-6 py-3.5 bg-[#0F1115]/95 border-b border-white/10">
        {/* Zone 1: Brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setCameraResetSignal((n) => n + 1);
          }}
          className="font-display text-lg font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
        >
          BlockCraft Studio
        </a>

        {/* Zone 2: 5 concise single-line preset & import links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          {BUILTIN_PRESETS.filter((p) =>
            [
              'preset_ancient_gold_gunner',
              'preset_astral_mage',
              'preset_platinum_paladin',
              'preset_golden_tomato',
            ].includes(p.id),
          ).map((preset) => {
            const isActive = project.id === preset.id;
            const shortLabel =
              preset.id === 'preset_ancient_gold_gunner'
                ? '古圣金灵套'
                : preset.id === 'preset_astral_mage'
                  ? '星之彩法师套'
                  : preset.id === 'preset_platinum_paladin'
                    ? '铂金圣骑套'
                    : '番茄作物';
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                  isActive
                    ? 'text-emerald-400 border-b border-emerald-400'
                    : 'hover:text-slate-100'
                }`}
              >
                {shortLabel}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="whitespace-nowrap shrink-0 hover:text-slate-100 transition-colors pb-0.5"
          >
            导入 .bbmodel
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".bbmodel,.json"
            onChange={handleImportModelFile}
            className="hidden"
          />
        </nav>

        {/* Zone 3: Primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDockCollapsed(false);
              setOpenGitHubSignal((n) => n + 1);
              soundEngine.playUiTick();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E222B] hover:bg-[#262B36] border border-white/15 text-slate-100 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
          >
            <Github className="w-3.5 h-3.5 text-emerald-400" />
            推送到 GitHub
          </button>
          <button
            type="button"
            onClick={handleExportZip}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            导出 1.21.11 资源包
          </button>
        </div>
      </header>

      {/* Unobstructed Full-Viewport 3D Canvas */}
      <main className="w-full h-full pt-[57px]">
        <Viewport3D
          model={activeStage.model}
          textureDataUrl={activeStage.textureDataUrl}
          selectedElementId={selectedElementId}
          onSelectElement={setSelectedElementId}
          pose={pose}
          explodedFactor={explodedFactor}
          showGrid={showGrid}
          cameraResetSignal={cameraResetSignal}
          viewMode={isSuitProject ? viewMode : 'block_3d'}
          isSuitProject={isSuitProject}
          suitTheme={project.suitTheme}
          activeKitItem={activeKitItem}
          handScale={handScale}
          motionState={motionState}
          showMagicHalo={showMagicHalo}
          showTargetDummy={showTargetDummy}
          showElytra={showElytra}
          offHandItem={offHandItem}
          animSpeed={animSpeed}
          weaponCharged={weaponCharged}
          onConsumeCharge={() => setWeaponCharged(false)}
          swingTrigger={swingTrigger}
          burstTrigger={burstTrigger}
          reloadTrigger={reloadTrigger}
          onTargetHit={setTargetHitCount}
          zoomDeltaSignal={zoomDeltaSignal}
        />
      </main>

      {/* Quiet Top-Left Unboxed Spec Metadata (Zero Pills, Zero Pulsing Dots) */}
      <div className="fixed top-[72px] left-6 z-10 pointer-events-none space-y-1">
        <h1 className="font-display text-base font-medium text-slate-100">
          {project.displayName}
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono-tabular">
          <span>{isSuitProject ? viewModeLabel : activeStage.label}</span>
          {activeKitItem && isSuitProject && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-sky-400">
                手持: {activeKitItem.name} ({handScale.toFixed(2)}×)
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{activeStage.model.elements.length} 元件</span>
          <span aria-hidden="true">·</span>
          <span>MC {project.targetVersion}</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-400">CMD {activeStage.customModelData}</span>
          {targetHitCount > 0 && isSuitProject && isRangedActive && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">命中标靶 {targetHitCount} 次</span>
            </>
          )}
        </div>
      </div>

      {/* Video-Matched Top-Right / Top-Center Solid Viewport HUD (No backdrop-blur over WebGL) */}
      {isSuitProject && (
        <div className="fixed top-[72px] right-6 z-10 flex flex-wrap items-center justify-end gap-2 max-w-[min(640px,92vw)]">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#171A21] border border-white/10 shadow-lg">
            {(
              [
                { id: 'player_3d', label: '全套' },
                { id: 'weapon_single', label: '武器特写' },
                { id: 'firstperson', label: '第一人称' },
                { id: 'block_3d', label: '拆解' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setViewMode(m.id);
                  soundEngine.playUiTick();
                }}
                className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                  viewMode === m.id
                    ? 'bg-indigo-500 text-white font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#171A21] border border-white/10 shadow-lg">
            {[0.25, 0.5, 1.0].map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => {
                  setAnimSpeed(sp);
                  soundEngine.playUiTick();
                }}
                className={`px-2 py-1 rounded text-xs font-mono-tabular whitespace-nowrap transition-colors ${
                  animSpeed === sp
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {sp}×
              </button>
            ))}
            <span className="h-3.5 w-px bg-white/10 mx-0.5" />
            <button
              type="button"
              onClick={() => setZoomDeltaSignal((prev) => ({ id: prev.id + 1, factor: 0.84 }))}
              title="放大视图"
              className="px-2 py-1 rounded text-xs font-mono-tabular text-slate-200 hover:bg-white/5"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setZoomDeltaSignal((prev) => ({ id: prev.id + 1, factor: 1.18 }))}
              title="缩小视图"
              className="px-2 py-1 rounded text-xs font-mono-tabular text-slate-200 hover:bg-white/5"
            >
              −
            </button>
            {isRangedActive && (
              <>
                <span className="h-3.5 w-px bg-white/10 mx-0.5" />
                <button
                  type="button"
                  onClick={() => {
                    setShowTargetDummy((t) => !t);
                    soundEngine.playUiTick();
                  }}
                  className={`px-2 py-1 rounded text-xs whitespace-nowrap transition-colors ${
                    showTargetDummy
                      ? 'text-rose-300 hover:bg-white/5'
                      : 'text-slate-400 hover:bg-white/5'
                  }`}
                >
                  {showTargetDummy ? '靶子: 开' : '靶子: 关'}
                </button>
              </>
            )}
            <span className="h-3.5 w-px bg-white/10 mx-0.5" />
            <button
              type="button"
              onClick={() => {
                setShowElytra((e) => !e);
                soundEngine.playUiTick();
              }}
              className={`px-2 py-1 rounded text-xs whitespace-nowrap transition-colors ${
                showElytra
                  ? 'text-sky-300 hover:bg-white/5'
                  : 'text-slate-400 hover:bg-white/5'
              }`}
            >
              {showElytra ? '鞘翅: 开' : '鞘翅: 关'}
            </button>
            <button
              type="button"
              onClick={handleCycleOffHand}
              className={`px-2 py-1 rounded text-xs whitespace-nowrap transition-colors ${
                offHandItem !== 'none'
                  ? 'text-amber-300 hover:bg-white/5'
                  : 'text-slate-400 hover:bg-white/5'
              }`}
            >
              {offHandItem === 'shield' ? '副手: 盾牌' : offHandItem === 'totem' ? '副手: 图腾' : '副手: 无'}
            </button>
            <span className="h-3.5 w-px bg-white/10 mx-0.5" />
            <button
              type="button"
              onClick={handleToggleSound}
              className={`px-2 py-1 rounded text-xs whitespace-nowrap transition-colors ${
                soundEnabled
                  ? 'text-emerald-300 hover:bg-white/5'
                  : 'text-slate-400 hover:bg-white/5'
              }`}
            >
              {soundEnabled ? '音效: 开' : '音效: 关'}
            </button>
          </div>
        </div>
      )}

      {/* Compact Floating Action Strip when BottomDock is Collapsed */}
      {isSuitProject && dockCollapsed && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171A21] border border-white/10 shadow-xl max-w-[94vw]">
          {(
            [
              { id: 'idle', label: '待机流光' },
              { id: 'walk', label: '自然行走' },
              { id: 'sprint', label: '疾跑流光' },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setMotionState(st.id);
                soundEngine.playUiTick();
              }}
              className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                motionState === st.id
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-[#1E222B] text-slate-300 border border-white/10 hover:text-white'
              }`}
            >
              {st.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setShowElytra((e) => !e);
              soundEngine.playUiTick();
            }}
            className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap border transition-colors ${
              showElytra
                ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                : 'bg-[#1E222B] text-slate-400 border-white/10 hover:text-white'
            }`}
          >
            背饰鞘翅
          </button>
          <button
            type="button"
            onClick={handleCycleOffHand}
            className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap border transition-colors ${
              offHandItem !== 'none'
                ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                : 'bg-[#1E222B] text-slate-400 border-white/10 hover:text-white'
            }`}
          >
            {offHandItem === 'shield' ? '副手: 盾牌' : offHandItem === 'totem' ? '副手: 图腾' : '副手: 无'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMagicHalo((h) => !h);
              soundEngine.playUiTick();
            }}
            className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap border transition-colors ${
              showMagicHalo
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-[#1E222B] text-slate-400 border-white/10 hover:text-white'
            }`}
          >
            能量符环
          </button>
          {isRangedActive && (
            <button
              type="button"
              onClick={() => {
                setShowTargetDummy((t) => !t);
                soundEngine.playUiTick();
              }}
              className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap border transition-colors ${
                showTargetDummy
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-[#1E222B] text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              标靶靶子
            </button>
          )}
          <button
            type="button"
            onClick={handleTriggerReload}
            className={`px-2.5 py-1 rounded text-xs font-semibold whitespace-nowrap transition-colors ${
              weaponCharged
                ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
            }`}
          >
            {weaponCharged
              ? isRifleActive
                ? '超频已就绪'
                : '满蓄力待释放'
              : isRifleActive
                ? '换弹超频'
                : '蓄力充能'}
          </button>
          {isRifleActive && (
            <button
              type="button"
              onClick={handleTriggerBurst}
              className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-semibold whitespace-nowrap transition-colors"
            >
              三连发
            </button>
          )}
          <button
            type="button"
            onClick={handleTriggerSwing}
            className={`px-2.5 py-1 rounded text-slate-950 text-xs font-semibold whitespace-nowrap transition-colors ${
              weaponCharged ? 'bg-amber-300 hover:bg-amber-200' : 'bg-sky-500 hover:bg-sky-400'
            }`}
          >
            {attackButtonLabel}
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-[120px] right-6 z-30 px-4 py-2.5 rounded-lg bg-[#171A21] border border-emerald-500/40 text-xs text-emerald-200 shadow-lg">
          {toastMessage}
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <BottomDock
        project={project}
        activeStageIndex={activeStageIndex}
        onChangeStageIndex={(idx) => {
          setActiveStageIndex(idx);
          setSelectedElementId(null);
        }}
        selectedElementId={selectedElementId}
        onSelectElement={setSelectedElementId}
        onUpdateElement={handleUpdateElement}
        onAddElement={handleAddElement}
        onDeleteElement={handleDeleteElement}
        onChangeTexture={handleChangeTexture}
        pose={pose}
        onChangePose={setPose}
        explodedFactor={explodedFactor}
        onChangeExplodedFactor={setExplodedFactor}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid((g) => !g)}
        onResetCamera={() => setCameraResetSignal((n) => n + 1)}
        onUpdateProjectMeta={handleUpdateProjectMeta}
        onGenerateAiModel={handleGenerateAiModel}
        isGenerating={isGenerating}
        generationError={generationError}
        onExportZip={handleExportZip}
        collapsed={dockCollapsed}
        onToggleCollapsed={() => setDockCollapsed((c) => !c)}
        onSelectPreset={handleSelectPreset}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        activeKitItem={activeKitItem}
        onSelectKitItem={handleSelectKitItem}
        handScale={handScale}
        onChangeHandScale={setHandScale}
        motionState={motionState}
        onChangeMotionState={setMotionState}
        showMagicHalo={showMagicHalo}
        onToggleMagicHalo={() => setShowMagicHalo((h) => !h)}
        showTargetDummy={showTargetDummy}
        onToggleTargetDummy={() => setShowTargetDummy((t) => !t)}
        showElytra={showElytra}
        onToggleElytra={() => {
          setShowElytra((e) => !e);
          soundEngine.playUiTick();
        }}
        offHandItem={offHandItem}
        onCycleOffHand={handleCycleOffHand}
        animSpeed={animSpeed}
        onChangeAnimSpeed={setAnimSpeed}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        weaponCharged={weaponCharged}
        onTriggerSwing={handleTriggerSwing}
        onTriggerBurst={handleTriggerBurst}
        onTriggerReload={handleTriggerReload}
        openGitHubSignal={openGitHubSignal}
      />
    </div>
  );
}
