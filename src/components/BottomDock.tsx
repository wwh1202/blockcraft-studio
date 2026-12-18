import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Box,
  Paintbrush,
  Eye,
  FileCode2,
  ChevronDown,
  ChevronUp,
  Plus,
  Copy,
  Trash2,
  Check,
  Download,
  RotateCcw,
  Swords,
  Footprints,
  Sparkle,
  Zap,
  Volume2,
  VolumeX,
  RefreshCw,
  Target,
  Github,
} from 'lucide-react';
import {
  CropSubType,
  DisplayPose,
  MinecraftElement,
  MinecraftModelProject,
  ModelCategory,
  OffHandItemKind,
  PluginFormat,
  ShowcaseMotionState,
  ShowcaseViewMode,
  TargetMcVersion,
  WeaponKitItem,
} from '../types/minecraft';
import { BUILTIN_PRESETS } from '../data/presets';
import { PixelPainter } from './PixelPainter';
import { GitHubPublishPanel } from './GitHubPublishPanel';
import {
  buildGiveCommands,
  buildItemDefinitionJson,
  buildPluginConfigYaml,
  cleanMinecraftModelForExport,
  exportBlockbenchMcpScript,
  exportStageToBbmodel,
} from '../utils/exporters';

export type DockTab = 'suit' | 'ai' | 'elements' | 'texture' | 'pose' | 'export';

interface BottomDockProps {
  project: MinecraftModelProject;
  activeStageIndex: number;
  onChangeStageIndex: (idx: number) => void;
  selectedElementId: string | null;
  onSelectElement: (id: string | null) => void;
  onUpdateElement: (el: MinecraftElement) => void;
  onAddElement: () => void;
  onDeleteElement: (id: string) => void;
  onChangeTexture: (url: string) => void;
  pose: DisplayPose;
  onChangePose: (pose: DisplayPose) => void;
  explodedFactor: number;
  onChangeExplodedFactor: (val: number) => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  onResetCamera: () => void;
  onUpdateProjectMeta: (patch: Partial<MinecraftModelProject>) => void;
  onGenerateAiModel: (params: {
    prompt: string;
    category: ModelCategory;
    subType: CropSubType;
    textureSize: 16 | 32 | 64;
    stageCount: number;
    baseMaterial: string;
    customModelDataStart: number;
    equippableHead: boolean;
    detailLevel: 'standard' | 'high';
  }) => Promise<void>;
  isGenerating: boolean;
  generationError: string | null;
  onExportZip: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSelectPreset: (preset: MinecraftModelProject) => void;
  // Showcase Suit Props
  viewMode: ShowcaseViewMode;
  onChangeViewMode: (mode: ShowcaseViewMode) => void;
  activeKitItem: WeaponKitItem | null;
  onSelectKitItem: (item: WeaponKitItem) => void;
  handScale: number;
  onChangeHandScale: (val: number) => void;
  motionState: ShowcaseMotionState;
  onChangeMotionState: (state: ShowcaseMotionState) => void;
  showMagicHalo: boolean;
  onToggleMagicHalo: () => void;
  showTargetDummy: boolean;
  onToggleTargetDummy: () => void;
  showElytra: boolean;
  onToggleElytra: () => void;
  offHandItem: OffHandItemKind;
  onCycleOffHand: () => void;
  animSpeed: number;
  onChangeAnimSpeed: (speed: number) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  weaponCharged?: boolean;
  onTriggerSwing: () => void;
  onTriggerBurst: () => void;
  onTriggerReload: () => void;
  openGitHubSignal?: number;
}

const VALID_ANGLES = [-45, -22.5, 0, 22.5, 45];

const PROMPT_SUGGESTIONS: Array<{ label: string; category: ModelCategory; subType: CropSubType; prompt: string }> = [
  {
    label: '星月巫师全套+法杖',
    category: 'suit',
    subType: 'crop',
    prompt: '深蓝金色星月大法师全套时装，带斜沿巫师帽、浮空星环背饰、黄金饰边法袍及全套星辉法杖武器',
  },
  {
    label: '赤炎龙骑全套+重剑',
    category: 'suit',
    subType: 'crop',
    prompt: '暗金与烈焰红龙骑士全套3D盔甲时装，带龙角战盔、龙翼肩甲、熔岩披风与全套炎龙武器工具',
  },
  {
    label: '赛博霓虹忍者全套',
    category: 'suit',
    subType: 'crop',
    prompt: '黑曜石青粉霓虹赛博忍者全套时装，带机械面罩护目镜、光剑背饰与霓虹能量太刀武器套',
  },
  {
    label: '紫晶草莓 4阶段作物',
    category: 'crop',
    subType: 'crop',
    prompt: '发光的紫晶草莓农作物，带木架与翠绿叶片，成熟时结出半透明紫色水晶草莓果实',
  },
];

export const BottomDock: React.FC<BottomDockProps> = ({
  project,
  activeStageIndex,
  onChangeStageIndex,
  selectedElementId,
  onSelectElement,
  onUpdateElement,
  onAddElement,
  onDeleteElement,
  onChangeTexture,
  pose,
  onChangePose,
  explodedFactor,
  onChangeExplodedFactor,
  showGrid,
  onToggleGrid,
  onResetCamera,
  onUpdateProjectMeta,
  onGenerateAiModel,
  isGenerating,
  generationError,
  onExportZip,
  collapsed,
  onToggleCollapsed,
  onSelectPreset,
  viewMode,
  onChangeViewMode,
  activeKitItem,
  onSelectKitItem,
  handScale,
  onChangeHandScale,
  motionState,
  onChangeMotionState,
  showMagicHalo,
  onToggleMagicHalo,
  showTargetDummy,
  onToggleTargetDummy,
  showElytra,
  onToggleElytra,
  offHandItem,
  onCycleOffHand,
  animSpeed,
  onChangeAnimSpeed,
  soundEnabled,
  onToggleSound,
  weaponCharged = false,
  onTriggerSwing,
  onTriggerBurst,
  onTriggerReload,
  openGitHubSignal = 0,
}) => {
  const isSuitProject = project.category === 'suit' || (project.weaponKit && project.weaponKit.length > 0);
  const [activeTab, setActiveTab] = useState<DockTab>(isSuitProject ? 'suit' : 'ai');

  useEffect(() => {
    if (isSuitProject && activeTab === 'pose') {
      setActiveTab('suit');
    } else if (!isSuitProject && activeTab === 'suit') {
      setActiveTab('ai');
    }
  }, [project.id, isSuitProject]);

  // AI form state
  const [aiPrompt, setAiPrompt] = useState(
    '深蓝金色星月大法师全套时装，带斜沿巫师帽、浮空星环背饰、黄金饰边法袍及全套星辉武器工具',
  );
  const [aiCategory, setAiCategory] = useState<ModelCategory>('suit');
  const [aiSubType, setAiSubType] = useState<CropSubType>(project.subType || 'crop');
  const [aiTexSize, setAiTexSize] = useState<16 | 32 | 64>(64);
  const [aiDetailLevel, setAiDetailLevel] = useState<'standard' | 'high'>('high');
  const [aiStageCount, setAiStageCount] = useState<number>(4);
  const [aiBaseMaterial, setAiBaseMaterial] = useState(project.baseMaterial);
  const [aiCmdStart, setAiCmdStart] = useState(project.customModelDataStart);
  const [aiEquippable, setAiEquippable] = useState(true);

  const [exportViewMode, setExportViewMode] = useState<'give' | 'items' | 'model' | 'yaml' | 'mcp' | 'github'>('give');

  useEffect(() => {
    if (openGitHubSignal > 0) {
      setActiveTab('export');
      setExportViewMode('github');
    }
  }, [openGitHubSignal]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const stage = project.stages[activeStageIndex] || project.stages[0];
  const selectedElement =
    stage.model.elements.find((e) => e.id === selectedElementId) || null;

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const downloadTextFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCategoryPick = (cat: ModelCategory) => {
    setAiCategory(cat);
    if (cat === 'weapon') {
      setAiBaseMaterial('minecraft:netherite_sword');
      setAiEquippable(false);
    } else if (cat === 'cosmetic' || cat === 'suit') {
      setAiBaseMaterial('minecraft:paper');
      setAiEquippable(true);
    } else {
      setAiBaseMaterial('minecraft:paper');
      setAiEquippable(false);
    }
  };

  const itemDef = buildItemDefinitionJson(project);
  const pluginYaml = buildPluginConfigYaml(project);
  const giveCommands = buildGiveCommands(project);

  const exportCodeContent =
    exportViewMode === 'items'
      ? itemDef.content
      : exportViewMode === 'model'
        ? cleanMinecraftModelForExport(project, stage)
        : exportViewMode === 'yaml'
          ? pluginYaml.content
          : exportViewMode === 'mcp'
            ? exportBlockbenchMcpScript(project, stage)
            : '';

  const tabs: Array<{ id: DockTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    ...(isSuitProject ? [{ id: 'suit' as const, label: '套装预览与武器库', icon: Swords }] : []),
    { id: 'ai', label: 'AI 创作台', icon: Sparkles },
    { id: 'elements', label: '元件微调', icon: Box },
    { id: 'texture', label: '像素画板', icon: Paintbrush },
    { id: 'pose', label: '姿态与拆解', icon: Eye },
    { id: 'export', label: '1.21.11 配置与导出', icon: FileCode2 },
  ];

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(980px,95vw)] transition-transform duration-200 ease-out"
      style={{
        transform: collapsed ? 'translate(-50%, calc(100% - 40px))' : 'translate(-50%, 0)',
      }}
    >
      {/* Top Collapse Toggle Strip */}
      <div className="flex items-center justify-center mb-1.5">
        <button
          type="button"
          onClick={onToggleCollapsed}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-t-lg bg-[#171A21] border border-b-0 border-white/10 text-xs font-medium text-slate-300 hover:text-white transition-colors"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{collapsed ? '展开工作台控制坞' : '收起面板纯净预览'}</span>
        </button>
      </div>

      {/* Main Solid Studio Dock */}
      <div className="rounded-xl bg-[#171A21] border border-white/10 shadow-2xl overflow-hidden">
        {/* Tab Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 bg-[#13161C]">
          <div className="flex items-center gap-1 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (collapsed) onToggleCollapsed();
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#232834] text-emerald-400 border border-emerald-500/30'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {project.stages.length > 1 && (
              <div className="flex items-center gap-1 bg-[#0F1115] p-0.5 rounded-md border border-white/10">
                {project.stages.map((st, idx) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onChangeStageIndex(idx)}
                    className={`px-2.5 py-1 rounded text-xs font-mono-tabular whitespace-nowrap transition-colors ${
                      idx === activeStageIndex
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    S{idx}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onResetCamera}
              title="重置视角"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-slate-300 hover:text-white bg-[#1E222B] border border-white/10 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重置视角
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="p-4 max-h-[320px] overflow-y-auto">
          {activeTab === 'suit' && (
            <div className="space-y-3">
              {/* Row 1: Suit Presets + Motion State + Weapon Action Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {BUILTIN_PRESETS.filter((p) => p.category === 'suit').map((preset) => {
                    const active = project.id === preset.id;
                    const label =
                      preset.id === 'preset_ancient_gold_gunner'
                        ? '古圣金灵'
                        : preset.id === 'preset_astral_mage'
                          ? '星之彩法师'
                          : preset.id === 'preset_platinum_paladin'
                            ? '铂金圣骑'
                            : '虚空钢';
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectPreset(preset)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'bg-[#1E222B] text-slate-300 border border-white/10 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}

                  <span className="h-4 w-px bg-white/10 mx-0.5 hidden sm:inline-block" />

                  {(
                    [
                      { id: 'idle', label: '待机流光', icon: Sparkle },
                      { id: 'walk', label: '自然行走', icon: Footprints },
                      { id: 'sprint', label: '疾跑流光', icon: Zap },
                    ] as const
                  ).map((st) => {
                    const Icon = st.icon;
                    const active = motionState === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onChangeMotionState(st.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap border transition-colors ${
                          active
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-[#1E222B] text-slate-300 border-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {st.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={onToggleElytra}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap border transition-colors ${
                      showElytra
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                        : 'bg-[#1E222B] text-slate-400 border-white/10 hover:text-white'
                    }`}
                  >
                    背饰鞘翅
                  </button>

                  <button
                    type="button"
                    onClick={onCycleOffHand}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap border transition-colors ${
                      offHandItem !== 'none'
                        ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                        : 'bg-[#1E222B] text-slate-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {offHandItem === 'shield' ? '副手: 盾牌' : offHandItem === 'totem' ? '副手: 图腾' : '副手: 无'}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleMagicHalo}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap border transition-colors ${
                      showMagicHalo
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-[#1E222B] text-slate-400 border-white/10 hover:text-white'
                    }`}
                  >
                    能量符环
                  </button>

                  {(activeKitItem?.kind === 'rifle' || activeKitItem?.kind === 'bow' || activeKitItem?.kind === 'crossbow') && (
                    <button
                      type="button"
                      onClick={onToggleTargetDummy}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap border transition-colors ${
                        showTargetDummy
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                          : 'bg-[#1E222B] text-slate-400 border-white/10 hover:text-white'
                      }`}
                    >
                      <Target className="w-3.5 h-3.5" />
                      标靶靶子
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onTriggerSwing}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-slate-950 text-xs font-semibold whitespace-nowrap transition-colors ${
                      weaponCharged ? 'bg-amber-300 hover:bg-amber-200' : 'bg-sky-500 hover:bg-sky-400'
                    }`}
                  >
                    <Swords className="w-3.5 h-3.5" />
                    {weaponCharged
                      ? activeKitItem?.kind === 'rifle'
                        ? '释放超频光束 (Space)'
                        : activeKitItem?.kind === 'bow' || activeKitItem?.kind === 'crossbow'
                          ? '释放三重神箭 (Space)'
                          : '释放蓄力大招 (Space)'
                      : activeKitItem?.kind === 'rifle'
                        ? '开火射击 (Space)'
                        : activeKitItem?.kind === 'bow'
                          ? '拉弓射箭 (Space)'
                          : activeKitItem?.kind === 'crossbow'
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
                                        : '挥动攻击 (Space)'}
                  </button>
                  {activeKitItem?.kind === 'rifle' && (
                    <button
                      type="button"
                      onClick={onTriggerBurst}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-semibold whitespace-nowrap transition-colors"
                    >
                      三连发扫射
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onTriggerReload}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-slate-950 text-xs font-semibold whitespace-nowrap transition-colors ${
                      weaponCharged ? 'bg-emerald-400 hover:bg-emerald-300' : 'bg-amber-400 hover:bg-amber-300'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {weaponCharged
                      ? activeKitItem?.kind === 'rifle'
                        ? '超频已就绪'
                        : '满蓄力待释放'
                      : activeKitItem?.kind === 'rifle'
                        ? '换弹超频'
                        : '蓄力充能'}
                  </button>
                  <div className="inline-flex items-center rounded-md bg-[#0F1115] border border-white/10 p-0.5">
                    {[0.25, 0.5, 1.0].map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => onChangeAnimSpeed(sp)}
                        className={`px-2 py-1 rounded text-[11px] font-mono-tabular transition-colors ${
                          animSpeed === sp
                            ? 'bg-indigo-500 text-white font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={onToggleSound}
                    title={soundEnabled ? '关闭音效' : '开启音效'}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs transition-colors ${
                      soundEnabled
                        ? 'bg-[#1E222B] text-emerald-300 border-emerald-500/30'
                        : 'bg-[#1E222B] text-slate-400 border-white/10'
                    }`}
                  >
                    {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    <span>{soundEnabled ? '音效 开' : '音效 关'}</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Weapon / Tool / Material Suite Picker Grid */}
              {project.weaponKit && project.weaponKit.length > 0 && (
                <div className="space-y-2 bg-[#0F1115] p-3 rounded-lg border border-white/10">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      手持武器 / 工具 / 材料{' '}
                      <span className="text-slate-400 font-normal ml-1">
                        ({activeKitItem ? activeKitItem.name : '未选择'})
                      </span>
                    </span>
                    <span className="font-mono-tabular text-sky-400">
                      {handScale.toFixed(2)}×
                    </span>
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                    {project.weaponKit.map((item) => {
                      const active = activeKitItem?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectKitItem(item)}
                          title={`${item.name} (${item.defaultScale.toFixed(2)}×)`}
                          className={`group flex flex-col items-center justify-center p-1.5 rounded-md border transition-colors ${
                            active
                              ? 'bg-[#252D3D] border-sky-400 ring-1 ring-sky-400/50'
                              : 'bg-[#1A1E26] border-white/10 hover:border-white/30'
                          }`}
                        >
                          <img
                            src={item.iconDataUrl}
                            alt={item.name}
                            className="w-9 h-9 pixelated object-contain"
                          />
                          <span className="mt-1 text-[10px] text-slate-300 truncate max-w-full">
                            {item.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Row 3: Live Hand Scale Slider */}
                  <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-white/5 text-xs">
                    <span className="text-slate-400 whitespace-nowrap">手持缩放实时微调</span>
                    <input
                      type="range"
                      min={0.55}
                      max={1.6}
                      step={0.02}
                      value={handScale}
                      onChange={(e) => onChangeHandScale(Number(e.target.value))}
                      className="flex-1 accent-indigo-400"
                    />
                    <button
                      type="button"
                      onClick={() => onChangeHandScale(activeKitItem?.defaultScale ?? 1.0)}
                      className="text-sky-400 hover:text-sky-300 whitespace-nowrap"
                    >
                      恢复默认
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'ai' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'suit', label: '全套时装+武器 (角色实机)' },
                    { id: 'crop', label: 'CustomCrops 农作物' },
                    { id: 'tool', label: '农具 / 洒水器' },
                    { id: 'weapon', label: '单件 3D 武器' },
                    { id: 'cosmetic', label: '单件头饰 / 翅膀' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryPick(cat.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      aiCategory === cat.id
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-[#1E222B] text-slate-300 border border-white/10 hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}

                {aiCategory === 'crop' && (
                  <select
                    value={aiStageCount}
                    onChange={(e) => setAiStageCount(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded-md bg-[#1E222B] border border-white/10 text-xs text-slate-200"
                  >
                    <option value={3}>3 个生长阶段</option>
                    <option value={4}>4 个生长阶段</option>
                  </select>
                )}

                {aiCategory === 'tool' && (
                  <select
                    value={aiSubType}
                    onChange={(e) => setAiSubType(e.target.value as CropSubType)}
                    className="px-2.5 py-1.5 rounded-md bg-[#1E222B] border border-white/10 text-xs text-slate-200"
                  >
                    <option value="sprinkler">自动洒水器</option>
                    <option value="watering_can">浇水壶</option>
                    <option value="pot">种植盆</option>
                  </select>
                )}

                <select
                  value={aiDetailLevel}
                  onChange={(e) => setAiDetailLevel(e.target.value as 'standard' | 'high')}
                  className="px-2.5 py-1.5 rounded-md bg-[#1E222B] border border-white/10 text-xs text-amber-300"
                >
                  <option value="high">高精建模 (16–32 块)</option>
                  <option value="standard">标准建模 (10–15 块)</option>
                </select>

                <select
                  value={aiTexSize}
                  onChange={(e) => setAiTexSize(Number(e.target.value) as 16 | 32 | 64)}
                  className="px-2.5 py-1.5 rounded-md bg-[#1E222B] border border-white/10 text-xs text-slate-200 font-mono-tabular"
                >
                  <option value={16}>16×16 贴图</option>
                  <option value={32}>32×32 贴图</option>
                  <option value={64}>64×64 贴图</option>
                </select>

                <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 bg-[#1E222B] px-2.5 py-1 rounded-md border border-white/10">
                  <span>CMD</span>
                  <input
                    type="number"
                    value={aiCmdStart}
                    onChange={(e) => setAiCmdStart(Number(e.target.value) || 40001)}
                    className="w-16 bg-transparent text-slate-100 font-mono-tabular focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isGenerating) {
                      onGenerateAiModel({
                        prompt: aiPrompt,
                        category: aiCategory,
                        subType: aiSubType,
                        textureSize: aiTexSize,
                        stageCount: aiStageCount,
                        baseMaterial: aiBaseMaterial,
                        customModelDataStart: aiCmdStart,
                        equippableHead: aiEquippable,
                        detailLevel: aiDetailLevel,
                      });
                    }
                  }}
                  placeholder="描述整套 MC 时装+武器或农作物，例如：黑金血月吸血鬼套装配血色大镰刀和法杖..."
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#0F1115] border border-white/12 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  disabled={isGenerating || !aiPrompt.trim()}
                  onClick={() =>
                    onGenerateAiModel({
                      prompt: aiPrompt,
                      category: aiCategory,
                      subType: aiSubType,
                      textureSize: aiTexSize,
                      stageCount: aiStageCount,
                      baseMaterial: aiBaseMaterial,
                      customModelDataStart: aiCmdStart,
                      equippableHead: aiEquippable,
                      detailLevel: aiDetailLevel,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm whitespace-nowrap shrink-0 transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  {isGenerating ? '正在构建套装与贴图...' : 'AI 生成模型'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500">套装灵感：</span>
                {PROMPT_SUGGESTIONS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      handleCategoryPick(s.category);
                      setAiSubType(s.subType);
                      setAiPrompt(s.prompt);
                    }}
                    className="text-slate-300 hover:text-emerald-300 underline decoration-white/15 underline-offset-4 transition-colors"
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {generationError && (
                <div className="px-3.5 py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-xs text-red-200">
                  {generationError}
                </div>
              )}
            </div>
          )}

          {activeTab === 'elements' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">
                    立方体元件 ({stage.model.elements.length})
                  </span>
                  <button
                    type="button"
                    onClick={onAddElement}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1E222B] hover:bg-[#262B36] border border-white/10 text-xs text-emerald-300"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增块
                  </button>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                  {stage.model.elements.map((el) => {
                    const active = el.id === selectedElementId;
                    return (
                      <div
                        key={el.id}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                          active
                            ? 'bg-amber-500/15 text-amber-200 border border-amber-500/40'
                            : 'bg-[#0F1115] text-slate-300 border border-white/5 hover:border-white/15'
                        }`}
                        onClick={() => onSelectElement(el.id)}
                      >
                        <span className="truncate">
                          {el.bone ? `[${el.bone}] ` : ''}
                          {el.name}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteElement(el.id);
                          }}
                          className="text-slate-500 hover:text-red-400 p-0.5"
                          title="删除元件"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-8">
                {selectedElement ? (
                  <div className="space-y-3 bg-[#0F1115] p-3 rounded-lg border border-white/10">
                    <div className="flex items-center justify-between gap-3">
                      <input
                        type="text"
                        value={selectedElement.name}
                        onChange={(e) =>
                          onUpdateElement({ ...selectedElement, name: e.target.value })
                        }
                        className="px-2.5 py-1 rounded bg-[#171A21] border border-white/10 text-xs text-slate-100 w-48"
                      />
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateElement({
                              ...selectedElement,
                              emissive: !selectedElement.emissive,
                            })
                          }
                          className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                            selectedElement.emissive
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-[#171A21] text-slate-400 border border-white/10 hover:text-slate-200'
                          }`}
                        >
                          {selectedElement.emissive ? '自发光已开启' : '自发光材质'}
                        </button>
                        <span className="text-xs text-slate-400 font-mono-tabular">
                          [-16, 32]
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1">
                        <span className="text-slate-400">起点 From (X / Y / Z)</span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[0, 1, 2].map((axisIdx) => (
                            <input
                              key={axisIdx}
                              type="number"
                              step="0.5"
                              value={selectedElement.from[axisIdx]}
                              onChange={(e) => {
                                const nextFrom = [...selectedElement.from] as [number, number, number];
                                nextFrom[axisIdx] = Number(e.target.value);
                                onUpdateElement({ ...selectedElement, from: nextFrom });
                              }}
                              className="px-2 py-1 rounded bg-[#171A21] border border-white/10 text-slate-100 font-mono-tabular"
                            />
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-slate-400">终点 To (X / Y / Z)</span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[0, 1, 2].map((axisIdx) => (
                            <input
                              key={axisIdx}
                              type="number"
                              step="0.5"
                              value={selectedElement.to[axisIdx]}
                              onChange={(e) => {
                                const nextTo = [...selectedElement.to] as [number, number, number];
                                nextTo[axisIdx] = Number(e.target.value);
                                onUpdateElement({ ...selectedElement, to: nextTo });
                              }}
                              className="px-2 py-1 rounded bg-[#171A21] border border-white/10 text-slate-100 font-mono-tabular"
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs pt-1 border-t border-white/5">
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span>旋转轴</span>
                        <select
                          value={selectedElement.rotation?.axis || 'y'}
                          onChange={(e) =>
                            onUpdateElement({
                              ...selectedElement,
                              rotation: {
                                origin: selectedElement.rotation?.origin || [8, 8, 8],
                                axis: e.target.value as 'x' | 'y' | 'z',
                                angle: selectedElement.rotation?.angle || 0,
                              },
                            })
                          }
                          className="px-2 py-1 rounded bg-[#171A21] border border-white/10 text-slate-100"
                        >
                          <option value="x">X 轴</option>
                          <option value="y">Y 轴</option>
                          <option value="z">Z 轴</option>
                        </select>
                      </label>

                      <div className="flex items-center gap-1">
                        <span className="text-slate-400 mr-1">角度</span>
                        {VALID_ANGLES.map((ang) => {
                          const cur = selectedElement.rotation?.angle || 0;
                          return (
                            <button
                              key={ang}
                              type="button"
                              onClick={() =>
                                onUpdateElement({
                                  ...selectedElement,
                                  rotation: {
                                    origin: selectedElement.rotation?.origin || [
                                      (selectedElement.from[0] + selectedElement.to[0]) / 2,
                                      (selectedElement.from[1] + selectedElement.to[1]) / 2,
                                      (selectedElement.from[2] + selectedElement.to[2]) / 2,
                                    ],
                                    axis: selectedElement.rotation?.axis || 'y',
                                    angle: ang,
                                  },
                                })
                              }
                              className={`px-2 py-1 rounded font-mono-tabular transition-colors ${
                                cur === ang
                                  ? 'bg-amber-500 text-slate-950 font-semibold'
                                  : 'bg-[#171A21] text-slate-300 border border-white/10 hover:text-white'
                              }`}
                            >
                              {ang}°
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center rounded-lg border border-dashed border-white/10 text-xs text-slate-400 p-6">
                    在左侧列表或直接点击 3D 视口中的任意立方体，即可精调尺寸、自发光与旋转角度。
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'texture' && (
            <PixelPainter
              textureDataUrl={stage.textureDataUrl}
              textureSize={stage.textureSize}
              onChangeTexture={onChangeTexture}
            />
          )}

          {activeTab === 'pose' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-400 mr-1">展示姿态</span>
                {(
                  [
                    { id: 'default', label: '标准网格视图' },
                    { id: 'thirdperson_righthand', label: '第三人称手持 (武器/工具)' },
                    { id: 'firstperson_righthand', label: '第一人称手持' },
                    { id: 'head', label: '头部穿戴 (时装匹配)' },
                    { id: 'gui', label: '背包 GUI 图标' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (isSuitProject) onChangeViewMode('block_3d');
                      onChangePose(p.id);
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      pose === p.id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'bg-[#1E222B] text-slate-300 border border-white/10 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/5">
                <label className="flex items-center justify-between gap-4 bg-[#0F1115] px-3.5 py-2.5 rounded-lg border border-white/10">
                  <span className="text-xs text-slate-300 whitespace-nowrap">爆炸拆解视图</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodedFactor}
                    onChange={(e) => {
                      if (isSuitProject) onChangeViewMode('block_3d');
                      onChangeExplodedFactor(Number(e.target.value));
                    }}
                    className="flex-1 accent-emerald-500"
                  />
                  <span className="text-xs font-mono-tabular text-slate-200 w-10 text-right">
                    {Math.round(explodedFactor * 100)}%
                  </span>
                </label>

                <div className="flex items-center justify-between bg-[#0F1115] px-3.5 py-2.5 rounded-lg border border-white/10">
                  <span className="text-xs text-slate-300">16×16 方块参照网格</span>
                  <button
                    type="button"
                    onClick={onToggleGrid}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      showGrid
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-[#171A21] text-slate-400 border border-white/10'
                    }`}
                  >
                    {showGrid ? '已显示' : '已隐藏'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'export' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="flex items-center gap-1.5 bg-[#0F1115] px-2.5 py-1 rounded border border-white/10">
                    <span className="text-slate-400">MC 版本</span>
                    <select
                      value={project.targetVersion}
                      onChange={(e) =>
                        onUpdateProjectMeta({ targetVersion: e.target.value as TargetMcVersion })
                      }
                      className="bg-transparent text-emerald-300 font-mono-tabular focus:outline-none"
                    >
                      <option value="1.21.11" className="bg-[#171A21]">
                        1.21.11 (Format 75)
                      </option>
                      <option value="1.21.4" className="bg-[#171A21]">
                        1.21.4 (Format 46)
                      </option>
                      <option value="1.20.4" className="bg-[#171A21]">
                        1.20.4 (Overrides)
                      </option>
                    </select>
                  </label>

                  <label className="flex items-center gap-1.5 bg-[#0F1115] px-2.5 py-1 rounded border border-white/10">
                    <span className="text-slate-400">插件格式</span>
                    <select
                      value={project.pluginFormat}
                      onChange={(e) =>
                        onUpdateProjectMeta({ pluginFormat: e.target.value as PluginFormat })
                      }
                      className="bg-transparent text-slate-100 focus:outline-none"
                    >
                      <option value="customcrops_craftengine" className="bg-[#171A21]">
                        CustomCrops + CraftEngine / Nexo
                      </option>
                      <option value="customcrops_itemsadder" className="bg-[#171A21]">
                        CustomCrops + ItemsAdder
                      </option>
                      <option value="customcrops_oraxen" className="bg-[#171A21]">
                        CustomCrops + Oraxen
                      </option>
                      <option value="vanilla" className="bg-[#171A21]">
                        仅原版资源包
                      </option>
                    </select>
                  </label>

                  <label className="flex items-center gap-1.5 bg-[#0F1115] px-2.5 py-1 rounded border border-white/10">
                    <span className="text-slate-400">命名空间</span>
                    <input
                      type="text"
                      value={project.namespace}
                      onChange={(e) =>
                        onUpdateProjectMeta({
                          namespace: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'cosmetics',
                        })
                      }
                      className="w-24 bg-transparent text-slate-100 font-mono-tabular focus:outline-none"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExportViewMode('github')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium whitespace-nowrap transition-colors ${
                      exportViewMode === 'github'
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                        : 'bg-[#1E222B] hover:bg-[#262B36] border-white/10 text-slate-200'
                    }`}
                  >
                    <Github className="w-3.5 h-3.5" />
                    推送至 GitHub
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${stage.modelKey}.bbmodel`,
                        exportStageToBbmodel(project, stage),
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1E222B] hover:bg-[#262B36] border border-white/10 text-xs font-medium text-amber-300 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    导出 .bbmodel (进 Blockbench)
                  </button>
                  <button
                    type="button"
                    onClick={onExportZip}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    打包资源包 .zip
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'give', label: 'MC 1.21.11 /give 测试指令' },
                      { id: 'items', label: project.targetVersion === '1.20.4' ? 'Overrides JSON' : 'items/*.json 路由' },
                      { id: 'model', label: '模型 JSON' },
                      { id: 'yaml', label: 'CustomCrops / 插件 YAML' },
                      { id: 'mcp', label: 'Blockbench MCP 脚本' },
                      { id: 'github', label: 'GitHub 仓库发布' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setExportViewMode(m.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs whitespace-nowrap transition-colors ${
                        exportViewMode === m.id
                          ? 'bg-[#252A36] text-emerald-300 font-medium'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {m.id === 'github' && <Github className="w-3 h-3" />}
                      {m.label}
                    </button>
                  ))}
                </div>

                {exportViewMode !== 'give' && exportViewMode !== 'github' && (
                  <button
                    type="button"
                    onClick={() => handleCopy(exportViewMode, exportCodeContent)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E222B] border border-white/10 text-xs text-slate-300 hover:text-white"
                  >
                    {copiedKey === exportViewMode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === exportViewMode ? '已复制' : '复制代码'}
                  </button>
                )}
              </div>

              {exportViewMode === 'github' ? (
                <GitHubPublishPanel project={project} />
              ) : exportViewMode === 'give' ? (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {giveCommands.map((cmd) => (
                    <div
                      key={cmd.label}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0F1115] border border-white/10"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="text-xs text-slate-400 mr-2">{cmd.label}:</span>
                        <code className="text-xs font-mono-tabular text-emerald-300 break-all">
                          {cmd.command}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(cmd.label, cmd.command)}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E222B] hover:bg-[#262B36] text-xs text-slate-200"
                      >
                        {copiedKey === cmd.label ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        复制
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <pre className="p-3 rounded-lg bg-[#0F1115] border border-white/10 text-xs font-mono-tabular text-slate-200 overflow-x-auto max-h-36">
                  {exportCodeContent}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
