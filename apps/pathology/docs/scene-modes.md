# 病理分析场景入口

页面顶部提供三个场景，图像画布、ROI、标尺和现有分析能力继续共用。

| 场景 | 预设或任务 | 参数展示 |
| --- | --- | --- |
| IHC 免疫组化 | H-DAB | DAB 阈值、背景与细胞核分割直接显示 |
| 常规与特殊染色 | H&E、Masson | 先选染色预设；细胞核分割与 AI 核分割默认收起，可展开调整 |
| IF 免疫荧光 | 双通道共定位，或原图强度与样本统计 | 共定位阈值与叠加图；原始强度、背景矩形、核染复核、独立样本统计和代表图 |

## 使用方式

1. 选择场景；常规与特殊染色还需选择 H&E 或 Masson。
2. 导入图像，按需要框选 ROI 或标定比例尺。
3. 调整对应参数，在图像下方核对结果与掩膜，再使用现有导出功能。

切换场景不会删除当前图像、ROI 或标尺。当前会话内返回“常规与特殊染色”时，会使用上次选择的 H&E 或 Masson。旧版保存的项目继续使用相同的本地存储格式，并按其预设显示所属场景；无图像时选择的模式也可以保存和恢复。

本轮只调整入口、参数呈现及切换时的结果刷新。阈值、核分割门控和样本库继续使用当前项目的设置，切换染色后应核对这些参数。折叠核分割设置不会停止核分割计算；结果指标、算法、默认数值与导出格式保持原有定义。双通道共定位使用 RGB 工作图；IF 场景下的“荧光强度、统计与排版”读取原始 8/16 位二维图像。

## 开发与发布交接

- 本次从已适配 WispLab 导航的 `7748b16` 建立独立分支 `codex/pathology-scene-modes`。
- 开发目录：`/Users/kururugao/Downloads/pathology-workbench-modes`。
- 未修改部署脚本、GitHub 工作流或站点导航地址。
- 合并前确认迁移任务的统一发布流程已验收；合并后通过该流程将同一提交的 CI 产物发布到 GitHub Pages 和自有域名。
- 本地独立端口验证：`PLAYWRIGHT_PORT=5187 CI=true npx playwright test`。默认测试端口仍为 5173。

本地验收：109 项单元测试通过；5 项端到端测试通过，1 项 README 截图采集按 CI 配置跳过；生产构建通过。已验证图像与 ROI 跨场景保留、IHC 返回后结果一致、Masson 参数继续驱动计算、项目重载恢复、Masson/IF Excel 导出预设一致，以及 390px 页面无横向溢出。Lint 无错误，保留基线原有的 5 条告警。

环境记录：上述功能验收使用从原病理工作树复制的独立依赖目录。2026-10-17 在全新临时目录复现基线 `npm ci` 缺少 `@oxlint/binding-linux-x64-gnu@1.88.0` 的错误，确认是锁文件缺项；现已补齐该版本的可选平台包记录，使用官方 npm 下载地址与完整性摘要，未改变 `package.json` 或任何已有依赖版本。修复后的清单在另一个全新临时目录通过 `npm ci --no-audit --no-fund`（macOS arm64，Node 24.14.1，npm 11.11.0，安装 78 个包）；未触碰正在用于浏览器验收的 `node_modules`。正式发布仍须通过仓库 Node 22 CI 的干净安装与验证。


### 原图荧光强度、统计与代表图 / Raw IF intensity, statistics and figures

在 IF 场景选择强度任务，一次导入多个目标视野。灰度使用唯一通道，RGB 初始显示 G，按靶标选择 R、G 或 B。用鼠标框选空白区域或填入原始像素坐标。校正 MFI 为全视野均值减背景均值，校正积分为原始积分减去背景均值乘以视野像素数。每核指标使用已复核核数。自动计数使用原位深 Otsu 或手动阈值、8 邻域连通分量与最小面积筛选，粘连核须复核。目标原图与核染应属于同一视野，具有相同方向、尺寸和配准。

Assign group, independent sample, well and field IDs before comparing groups. The workbench averages fields within wells and wells within samples; dots represent samples. Confirm comparable acquisition and independent unpaired samples to enable two-sided Welch tests. Multiple groups use Holm adjustment across all pairs. Export the chart as SVG or PNG, the workbook as XLSX, and the representative figure as editable PowerPoint with a PNG preview. Optional PZFX contains the original sample-level data table. All calculations and exports run locally in WispLab.

代表图对配对通道采用同一裁剪框和统一的显示规则。填写可信的 µm/px 后方可生成物理标尺。工作预览用于检查背景或核掩膜，原始像素单独用于定量。支持单平面、非交错灰度/RGB PNG 和单页条带 TIFF（8/16 位无符号）；单图上限 256 MiB、32 Mi 像素。Z/T、多页和有损压缩图像需要先在采集软件中明确原始平面。
