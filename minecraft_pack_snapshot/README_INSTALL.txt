BlockCraft Studio 导出资源包指南
========================================
项目名称: 古圣金灵 · 装备动态流光 & 换弹全套 (cosmetics:ancient_gold_gunner_set)
适配版本: Minecraft 1.21.11
载体物品: minecraft:paper

[1] 客户端直接测试
将整个压缩包放入 .minecraft/resourcepacks/ 并在游戏中启用，然后执行指令:

# 全套时装模型
/give @s minecraft:paper[minecraft:equippable={slot:"head"},minecraft:custom_model_data={floats:[40000.0]}]

# 武器/道具 · 古圣金灵步枪
/give @s minecraft:paper[minecraft:custom_model_data={floats:[40010.0]}]

# 武器/道具 · 古圣裁决剑
/give @s minecraft:paper[minecraft:custom_model_data={floats:[40011.0]}]

# 武器/道具 · 古圣金灵弓
/give @s minecraft:paper[minecraft:custom_model_data={floats:[40012.0]}]

# 武器/道具 · 古圣连发弩
/give @s minecraft:paper[minecraft:custom_model_data={floats:[40013.0]}]

[2] 服务器与 CustomCrops v3.6.58 部署
1. 将本压缩包合并到您的服务端资源包中（或上传为服务器强制资源包）。
2. 参考压缩包内 plugins/items/ancient_gold_gunner_set.yml 中的配置，将模型与 CustomModelData 注册到服务端插件。
3. blockbench_source/ 目录中已为您保留标准 .bbmodel 工程文件，可直接用 Blockbench 打开精修。
