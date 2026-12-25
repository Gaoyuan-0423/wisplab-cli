// Explicit translations for the WispLab portal. Never translate user data.
export const STORAGE_KEY = "wisplab.lang";

export const messages = {
  "page.title": {
    zh: "WispLab：本地优先的湿实验定量工作台",
    en: "WispLab: Local-First Wet-Lab Quantification Workbench",
  },
  "page.description": {
    zh: "WispLab：本地优先的湿实验定量工作台。在浏览器、桌面端或 CLI / MCP 中完成 Western blot、BlotLens 复核、IHC/染色、IF 共定位与荧光强度及 qPCR 分析。",
    en: "WispLab is a local-first wet-lab quantification workbench for Western blots, BlotLens review, IHC and special stains, IF colocalization and intensity, and qPCR—in the browser, desktop app, or CLI/MCP.",
  },
  skip: { zh: "跳到主要内容", en: "Skip to content" },
  home: { zh: "WispLab 首页", en: "WispLab home" },
  "nav.label": { zh: "本页章节", en: "Page sections" },
  "nav.tools": { zh: "工作台", en: "Workbenches" },
  "nav.walkthrough": { zh: "演示", en: "Walkthrough" },
  "nav.ideas": { zh: "理念", en: "Principles" },
  "nav.cli": { zh: "CLI 与 MCP", en: "CLI & MCP" },
  "nav.faq": { zh: "问答", en: "FAQ" },
  "nav.download": { zh: "下载", en: "Download" },
  "theme.toggle": { zh: "切换深浅纸面", en: "Toggle light or dark paper theme" },
  "language.label": { zh: "选择界面语言", en: "Interface language" },

  "hero.eyebrow": {
    zh: "本地优先的湿实验定量工作台 · v0.8.1",
    en: "Local-first wet-lab quantification workbench · v0.8.1",
  },
  "hero.title.a": {
    zh: "实验数据留在本地，",
    en: "Keep your lab data local.",
  },
  "hero.title.b": {
    zh: "每一步计算都看得见。",
    en: "See every step of the math.",
  },
  "hero.lead": {
    zh: "WispLab 将 Western blot、病理染色、免疫荧光与 qPCR 定量收进同一套本地引擎。浏览器打开即用，也提供离线桌面端与 wisplab CLI / MCP——原图和表格留在你的电脑上，选区、背景、阈值和统计口径全程透明，结果直接导出图表、Excel 或 Prism 工程。",
    en: "WispLab brings Western blot, histology staining, immunofluorescence, and qPCR quantification onto one local engine. Open it in your browser, install the offline desktop app, or call the wisplab CLI / MCP—your raw files stay on your machine, every region and parameter stays inspectable, and outputs export straight to vector figures, Excel, or Prism.",
  },
  "hero.cta.primary": { zh: "打开在线工作台", en: "Open web workbenches" },
  "hero.cta.secondary": { zh: "下载桌面端与 CLI", en: "Desktop app & CLI" },
  "hero.meta": {
    zh: "浏览器本地计算 · macOS / Windows 离线桌面端 · CLI / MCP · MIT 许可 · 无需账号",
    en: "Browser-local compute · macOS & Windows offline app · CLI & MCP · MIT license · No account",
  },

  "films.label": { zh: "产品视频", en: "Product videos" },
  "films.tag": { zh: "实验数据定量工作台", en: "Quantitative analysis for the lab" },
  "films.watch": { zh: "观看总片", en: "Watch overview" },
  "films.short": { zh: "功能短片", en: "Explore by topic" },
  "films.time": { zh: "每条 32 秒", en: "32 seconds each" },
  "films.close": { zh: "关闭视频", en: "Close video" },
  "films.batch": { zh: "观看命令行批处理演示", en: "Watch CLI batch processing" },
  "films.error": { zh: "暂时无法播放，请重新加载或下载视频。", en: "Unable to play this film. Reload it or download the MP4." },
  "films.save": { zh: "下载视频", en: "Download video" },
  "films.sub": { zh: "字幕", en: "Captions" },
  "films.retry": { zh: "重试", en: "Retry" },
  "films.review": { zh: "条带与复核", en: "Blots & review" },
  "films.overview": { zh: "产品总览", en: "Overview" },
  "films.blots": { zh: "条带分析", en: "Blots" },
  "films.tissue": { zh: "组织染色", en: "Tissue" },
  "films.fluorescence": { zh: "荧光分析", en: "Fluorescence" },
  "films.qpcr": { zh: "qPCR", en: "qPCR" },
  "films.cli": { zh: "命令行", en: "CLI" },

  "abstract.label": { zh: "摘要", en: "Abstract" },
  "abstract.heading": { zh: "摘要", en: "Abstract" },
  "abstract.p1": {
    zh: "WispLab 把四类日常湿实验定量统一到同一代码仓：导入原始膜图即可框定泳道与背景并输出相对强度",
    en: "WispLab unifies four everyday wet-lab workflows in a single repository: load a blot image to detect lanes, subtract background, and compute relative intensity",
  },
  "abstract.p2": {
    zh: "；在浏览器中一站切换 WB、BlotLens 复核、病理染色/免疫荧光与 qPCR，并提供离线桌面端",
    en: "; move seamlessly across WB, BlotLens review, pathology/IF, and qPCR in your browser, with an offline desktop build for WB, pathology/IF, and qPCR",
  },
  "abstract.p3": {
    zh: "；算法参数与质量体检实时透明",
    en: "; inspect parameters and quality checks interactively",
  },
  "abstract.p4": {
    zh: "，并同步提供命令行与 MCP 接口供批处理和 AI 助手直接调用",
    en: "; and automate batches or connect AI assistants through the CLI and MCP server",
  },
  "abstract.p5": { zh: "。", en: "." },
  "abstract.keywords": { zh: "关键词", en: "Keywords" },
  "ref.fig1": { zh: "图 1", en: "Fig. 1" },
  "ref.fig2": { zh: "图 2", en: "Fig. 2" },
  "ref.fig3": { zh: "图 3", en: "Fig. 3" },
  "ref.table1": { zh: "表 1", en: "Table 1" },
  "kw.1": { zh: "本地优先", en: "Local-first" },
  "kw.2": { zh: "同核三端", en: "Web / Desktop / CLI" },
  "kw.3": { zh: "可复核定量", en: "Inspectable math" },
  "kw.4": { zh: "CLI & MCP", en: "CLI & MCP" },

  "fig1.alt": {
    zh: "WispLab WB 工作台实景界面：左侧显示 6 条泳道的自动条带框与背景框，右侧展示扣背景后的相对强度条形图与导出按钮",
    en: "WispLab WB workbench showing six detected lanes with band and background boxes alongside relative intensity bars and export controls",
  },
  "zoom.open": { zh: "放大查看截图", en: "Inspect full-size screenshot" },
  "zoom.label": { zh: "放大", en: "Zoom" },
  "fig1.label": { zh: "图 1", en: "Figure 1" },
  "fig1.caption": {
    zh: "WispLab WB 工作台实景：导入 6 泳道条带图后自动定位条带框与局部背景框，同步给出相对强度、数值明细与结果图/CSV 导出。",
    en: "WispLab WB workbench: a 6-lane blot automatically segmented into band and local background regions with live relative intensities and figure/CSV export.",
  },

  "sec1.rail": { zh: "工作台与演示", en: "Workbenches" },
  "sec1.title": {
    zh: "打开浏览器即可开始，四张工作台共用同一套内核",
    en: "Start in the browser—four specialized workbenches on one engine",
  },
  "sec1.sub": {
    zh: "选择对应实验类型的在线工作台直接分析；所有计算均在本地完成，也可在桌面离线端无缝切换。",
    en: "Pick the workbench for your assay and run everything locally in your browser or offline desktop app.",
  },

  "wb.alt": { zh: "WB 条带分析工作台预览", en: "Western blot workbench preview" },
  "wb.tag": { zh: "8/16-bit TIFF · PNG", en: "8/16-bit TIFF · PNG" },
  "wb.title": { zh: "WB 条带分析", en: "Western blot analysis" },
  "wb.desc": {
    zh: "从单排快速识别到多排内参归一化与出版级拼图。条带选区、Rolling-ball / 局部背景扣除与结果一目了然。",
    en: "From single-strip detection to multi-row reference normalization and publication figure layouts, with inspectable band/background ROIs.",
  },
  "wb.open": { zh: "进入 WB 工作台", en: "Open WB workbench" },
  "wb.single": { zh: "单条带快速识别", en: "Single-strip mode" },

  "blotlens.alt": { zh: "BlotLens 条带截图复核工作台预览", en: "BlotLens screenshot review preview" },
  "blotlens.tag": { zh: "多蛋白截图 · ROI 复核", en: "Multi-protein · ROI review" },
  "blotlens.title": { zh: "BlotLens 条带截图复核", en: "BlotLens blot review" },
  "blotlens.desc": {
    zh: "快速核对多排条带截图中的目标蛋白、内参与背景选区，实时比较相对强度趋势并导出标注与明细表。",
    en: "Check target, reference, and background boxes directly on blot screenshots, compare relative trends, and export annotated tables.",
  },
  "blotlens.open": { zh: "打开 BlotLens", en: "Open BlotLens" },
  "blotlens.cat": { zh: "趋势复核与标注", en: "Trend review" },

  "pathology.alt": { zh: "病理染色与免疫荧光工作台预览", en: "Pathology and IF workbench preview" },
  "pathology.tag": { zh: "IHC · H&E · Masson · IF", en: "IHC · H&E · Masson · IF" },
  "pathology.title": { zh: "IHC、染色与 IF 分析", en: "IHC, Stains & IF" },
  "pathology.desc": {
    zh: "支持 H-DAB 阳性面积/核计数/H-score、H&E 与 Masson 染色、IF 双通道共定位与 8/16 位原图荧光强度统计，导出图表与 PPTX。",
    en: "Quantify H-DAB positive area, nuclei, and H-score, H&E/Masson stains, IF colocalization, and 8/16-bit fluorescence intensity with Excel and PPTX export.",
  },
  "pathology.open": { zh: "进入图像分析工作台", en: "Open pathology workbench" },
  "pathology.cat": { zh: "切片与荧光定量", en: "Histology & IF" },

  "pcr.alt": { zh: "PCR 数据分析工作台预览", en: "qPCR workbench preview" },
  "pcr.tag": { zh: "QuantStudio · CFX · LC480", en: "QuantStudio · CFX · LC480" },
  "pcr.title": { zh: "PCR 数据分析", en: "PCR data analysis" },
  "pcr.desc": {
    zh: "直接读入下机表，自动识别列映射、复孔与 NTC，完成 ΔΔCt / Pfaffl 相对定量与统计，导出矢量 SVG、Excel 与 Prism 工程。",
    en: "Read instrument exports directly for ΔΔCt and Pfaffl efficiency-corrected expression, QC/NTC filtering, statistics, and SVG/Excel/Prism (.pzfx) export.",
  },
  "pcr.open": { zh: "进入 PCR 工作台", en: "Open PCR workbench" },
  "pcr.cat": { zh: "相对定量与出图", en: "Expression & plots" },

  "walk.title": { zh: "四类实验的真实运行画面", en: "Inside each workbench" },
  "walk.sub": {
    zh: "切换模块查看各工作台从数据导入到定量结果的完整界面，也可点击放大检查细节。",
    en: "Step through all four modules to see the real interface and matching CLI command, or zoom in for full resolution.",
  },
  "walk.tablist": { zh: "选择实验模块", en: "Select workbench module" },
  "walk.a.tab": { zh: "WB 条带定量", en: "Western blot" },
  "walk.a.meta": { zh: "泳道识别 · 背景扣除 · 归一化", en: "Lanes · Background · Ratios" },
  "walk.b.tab": { zh: "BlotLens 复核", en: "BlotLens review" },
  "walk.b.meta": { zh: "多蛋白截图 · 趋势核对 · 标注", en: "Multi-row · Trends · Annotations" },
  "walk.c.tab": { zh: "病理染色与 IF", en: "Pathology & IF" },
  "walk.c.meta": { zh: "H-DAB · H-score · 荧光强度", en: "H-DAB · H-score · MFI" },
  "walk.d.tab": { zh: "qPCR 表达分析", en: "qPCR analysis" },
  "walk.d.meta": { zh: "ΔΔCt / Pfaffl · 矢量图 · Prism", en: "ΔΔCt / Pfaffl · SVG · Prism" },
  "walk.a.heading": { zh: "a. 从原图到条带相对强度", en: "a. From raw blot to relative intensity" },
  "walk.a.desc": {
    zh: "拖入单排或多排膜图，自动识别每条泳道与上方背景选区；拖动即可微调框位，实时更新净信号与比值，一键导出结果图和 CSV。",
    en: "Drop a blot image to detect each lane and local background region. Drag any box to refine, inspect net intensity ratios live, and export figures or CSV.",
  },
  "walk.a.cap": {
    zh: "WB 单排定量视图：6 条泳道自动定位并按泳道 1 归一化，支持进一步转入多排内参项目。",
    en: "WB single-strip view: six lanes automatically localized and normalized to lane 1, ready to expand into multi-row projects.",
  },
  "walk.prev": { zh: "← 上一个", en: "← Previous" },
  "walk.next": { zh: "下一个 →", en: "Next →" },

  "demo.kicker": { zh: "图 3 · 参数切换体验", en: "Figure 3 · Interactive comparison" },
  "demo.title": {
    zh: "调一下关键参数，直接看结果和体检提示怎么变",
    en: "Toggle a method parameter and see numbers and QC update",
  },
  "demo.desc": {
    zh: "同样的实验图像，背景扣除或阈值标定方式不同，最终数字可能相差悬殊。WispLab 把关键方法选项与质量体检摆在明面上，点击右侧选项就能直观感受差异。",
    en: "Background subtraction and threshold calibration can shift quantitative readouts dramatically. WispLab surfaces both the parameter choice and its quality diagnostics side by side.",
  },
  "demo.scenelist": { zh: "选择体验场景", en: "Choose interactive scenario" },
  "demo.tab.wb": { zh: "WB 背景扣除", en: "WB background" },
  "demo.tab.ihc": { zh: "IHC 阈值标定", en: "IHC threshold" },
  "demo.wb.cardTitle": {
    zh: "背景扣除策略对相对比值的影响",
    en: "How background subtraction changes relative lane ratios",
  },

  "sec2.rail": { zh: "为什么这样设计", en: "Principles" },
  "sec2.title": { zh: "让每一步定量都经得起回头检查", en: "Built so every number can be audited" },
  "sec2.sub": {
    zh: "六个一以贯之的设计决定，以及它们在代码与界面里的具体落点。",
    en: "Six design commitments and exactly where each one lives in the product.",
  },
  "where.label": { zh: "在产品里", en: "In the product" },

  "p1.title": { zh: "原始图像与表格留在你的电脑上", en: "Raw images and tables stay on your machine" },
  "p1.body": {
    zh: "高分辨率 16-bit TIFF 膜图、病理切片和完整孔板数据动辄几十兆。把计算放进浏览器和本地桌面端，既免去了上传等待，也让未发表数据天然停留在你的工作区里。",
    en: "Large 16-bit TIFF blots, histology sections, and plate exports process directly in your browser or desktop app—zero upload lag and unpublished data stays local.",
  },
  "p1.where": {
    zh: "浏览器客户端引擎 + Electron 离线桌面端 + 本地项目包导出/恢复",
    en: "Client-side web engines + offline Electron app + local project archives",
  },

  "p2.title": { zh: "网页、桌面端与 CLI 共用同一套引擎", en: "One engine across web, desktop, and CLI" },
  "p2.body": {
    zh: "平时在网页里拖图调框，写论文或批处理几十张切片时切到命令行——背后的 WB、病理、IF 与 qPCR 计算代码完全同源，避免不同工具之间对不上数。",
    en: "Review interactively in the browser, then batch-run folders from the terminal using the exact same quantification modules in one monorepo.",
  },
  "p2.where": {
    zh: "单仓统一维护 apps/wb、pathology、pcr、blotlens 与 cli.mjs",
    en: "Monorepo sharing apps/wb, pathology, pcr, blotlens, and cli.mjs",
  },

  "p3.title": { zh: "选区、背景、阈值和体检提示全部摊开", en: "Regions, thresholds, and quality checks stay visible" },
  "p3.body": {
    zh: "自动识别只是起点。每张图都保留可拖动的条带/ROI 框与通道复核图；遇到条带过曝、NTC 提前扩增或直方图缺少双峰，系统直接把具体原因和建议摊在结果旁边。",
    en: "Automated proposals are editable starting points. Saturated bands, NTC amplification, or flat stain histograms surface directly next to your readouts.",
  },
  "p3.where": {
    zh: "结构化 warnings、一键体检评分与本地 PNG / HTML 复核图",
    en: "Structured warnings, quality scores, and local PNG/HTML review overlays",
  },

  "p4.title": { zh: "指标和统计跟着实验设计走", en: "Metrics and statistics match experimental design" },
  "p4.body": {
    zh: "技术复孔和独立生物样本分开计数；qPCR 支持单/多内参、Livak ΔΔCt、Pfaffl 效率校正与显式配对/非配对分组；IHC 区分阳性面积、核标注指数与 H-score，IF 分别报告 M1 与 M2。",
    en: "Technical wells stay separate from biological units; qPCR supports Livak and Pfaffl with explicit pairing; IHC distinguishes positive area, labeling index, and H-score; IF reports M1 and M2 separately.",
  },
  "p4.where": {
    zh: "docs/qpcr-design.md、docs/qpcr-groups.md 与 docs/qpcr-qc.md",
    en: "docs/qpcr-design.md, docs/qpcr-groups.md, and docs/qpcr-qc.md",
  },

  "p5.title": { zh: "算完就能直接拿去做图和投稿", en: "Export straight into manuscript figures" },
  "p5.body": {
    zh: "省去把数字一遍遍复制进多个绘图软件的麻烦：WB、荧光强度与 qPCR 支持导出高清 SVG/PNG、多表 Excel、可编辑 PPTX 幻灯片和 GraphPad Prism 工程文件（.pzfx）。",
    en: "Export vector SVG/PNG plots, multi-sheet Excel workbooks, editable PPTX slides, GraphPad Prism (.pzfx) files, and ready-to-paste Methods text.",
  },
  "p5.where": {
    zh: "工作台内置 SVG / PNG / Excel / PPTX / .pzfx 与 Methods 文案复制",
    en: "Built-in SVG, PNG, Excel, PPTX, .pzfx, and Methods copy actions",
  },

  "p6.title": { zh: "把操作交给 AI 助手，把算术留给确定性引擎", en: "Let AI handle workflow; keep math deterministic" },
  "p6.body": {
    zh: "让多模态模型直接看膜图估灰度容易漂移。通过内置 MCP 服务和 5 个 AI 技能，你只需用自然语言给出图/表、内参和对照组，助手会自动调用本地 WispLab 引擎算准数字并整理结论。",
    en: "Through the built-in MCP server and five agent skills, you describe your assay in plain language while deterministic local engines handle every pixel and statistical calculation.",
  },
  "p6.where": {
    zh: "mcp-server.mjs（6 工具 + allowPaths）与 skills/（5 个技能）",
    en: "mcp-server.mjs (6 tools + allowPaths) and 5 bundled agent skills",
  },

  "trace.kicker": { zh: "图 4 · 结果与依据对照", en: "Figure 4 · Traceable outputs" },
  "trace.title": {
    zh: "点一下结果里的标签，就能看到背后的算法与依据",
    en: "Click any output tag to trace the method behind it",
  },
  "trace.summary": {
    zh: "WispLab 导出的每份报告都带参数快照与提示代码。点击下方任意条目，右侧立即定位对应的解释与处理方式：",
    en: "Every exported report carries its exact settings and diagnostic flags. Click any item below to highlight its corresponding reference note:",
  },
  "trace.group": { zh: "选择结果条目", en: "Select output item" },
  "trace.chip0": { zh: "rolling:50 · ratio 1.87×", en: "rolling:50 · ratio 1.87×" },
  "trace.chip1": { zh: "CLIPPED_PIXELS", en: "CLIPPED_PIXELS" },
  "trace.chip2": { zh: "H-score 85 · 阴性对照标定", en: "H-score 85 · Control-slide threshold" },
  "trace.chip3": { zh: "Pfaffl 效率校正 · 95% CI", en: "Pfaffl efficiency · 95% CI" },
  "trace.docTitle": { zh: "《分析追溯与质量说明》", en: "Analysis Provenance & QC Notes" },
  "trace.p0.head": { zh: "WB 背景扣除与归一化：", en: "WB background & normalization: " },
  "trace.p0.text": {
    zh: "启用 --bg rolling:50 后在原图灰度上执行滚动球背景扣除，计算每条泳道的净信号总量 net，再除以对照泳道得到相对比值 ratio，并将坐标与参数写入追溯记录。",
    en: "With --bg rolling:50, rolling-ball subtraction runs on original pixel depth to compute net lane signal and control-normalized ratios, recording all box coordinates in provenance.",
  },
  "trace.p1.head": { zh: "饱和像素提示（CLIPPED_PIXELS）：", en: "Saturated pixels (CLIPPED_PIXELS): " },
  "trace.p1.text": {
    zh: "当条带选区内检测到触顶的饱和像素时自动标出该警告，提示当前曝光可能低估强条带真实信号，建议改用更短曝光的原始图像重新定量。",
    en: "Raised automatically whenever pixels inside a band ROI hit ceiling intensity, alerting you that strong bands may be compressed and recommending a shorter exposure.",
  },
  "trace.p2.head": { zh: "H-DAB 颜色反卷积与对照片标定：", en: "H-DAB deconvolution & control calibration: " },
  "trace.p2.text": {
    zh: "在 DAB 光密度通道上统计阳性面积、阳性核比例与 0–300 H-score；导入未染色/阴性对照片后按 0.1% 假阳率标定阈值，适合弱表达或带胞质背景的切片。",
    en: "Measures positive area, positive nuclei, and 0–300 H-score in DAB optical density; importing an unstained or negative control slide calibrates the threshold at a 0.1% false-positive rate.",
  },
  "trace.p3.head": { zh: "qPCR 效率校正与分组区间：", en: "qPCR efficiency & group intervals: " },
  "trace.p3.text": {
    zh: "支持逐基因输入扩增效率（如 --eff \"LDHA=92;GAPDH=99\"）自动切换 Pfaffl 算法，同时排除 NTC 异常孔并输出分组效应的 95% 置信区间与 Holm 校正 p 值。",
    en: "Supplying per-gene efficiencies (e.g. --eff \"LDHA=92;GAPDH=99\") switches to Pfaffl calculation, filters NTC wells, and outputs 95% confidence intervals alongside Holm-adjusted p-values.",
  },

  "scope.title": { zh: "使用前值得知道的四件事", en: "Four practical notes" },
  "scope.1": {
    zh: "WB 定量优先使用 8/16-bit 无符号 TIFF 或 PNG 原图，保留完整线性灰度信息。",
    en: "Use original 8/16-bit unsigned TIFF or PNG files for WB quantification to keep full dynamic range.",
  },
  "scope.2": {
    zh: "IHC 染色与 IF 共定位对单边超过 4096 像素的大图会自动等比缩放；如需输出每 mm² 细胞密度，填入像素标尺（μm/px）即可。",
    en: "IHC and IF colocalization downscale images wider than 4096 px; enter pixel scale (μm/px) whenever you need cells/mm² density.",
  },
  "scope.3": {
    zh: "离线桌面客户端目前提供 macOS（Apple Silicon / Intel）与 Windows（x64）安装包；Linux 用户可直接运行 Web 版或 CLI。",
    en: "Offline desktop installers are built for macOS (Apple Silicon & Intel) and Windows (x64); Linux users can use the web workbenches or CLI.",
  },
  "scope.4": {
    zh: "命令行与 MCP 服务运行在 Node.js ≥ 22.12 上，所有依赖由单仓锁文件固定，可用 wisplab doctor --strict 一键核对环境。",
    en: "The CLI and MCP server run on Node.js ≥ 22.12 with lockfile-pinned engines; run wisplab doctor --strict anytime to verify your local setup.",
  },

  "sec3.rail": { zh: "CLI 与 MCP", en: "CLI & MCP" },
  "sec3.title": {
    zh: "窗口之外：wisplab 命令行、MCP 与 AI 技能",
    en: "Beyond the window: wisplab CLI, MCP & skills",
  },
  "sec3.sub": {
    zh: "需要批量跑整批膜图、把定量接进研究脚本，或让 AI 助手直接调用本地引擎时，一条命令即可接入。",
    en: "Batch-process experiment folders, wire deterministic quantification into scripts, or connect any MCP-capable AI assistant.",
  },
  "copy.btn": { zh: "复制", en: "Copy" },
  "mcp.note": {
    zh: "使用 stdio 传输，提供 6 个定量与预览工具并通过 allowPaths 限定读写目录；仓库 skills/ 同时附带 5 个可直接安装的 AI 技能。",
    en: "Runs over stdio with 6 quantification/preview tools scoped by allowPaths, plus 5 ready-to-use agent skills under skills/.",
  },
  "table.filterLabel": { zh: "按类型筛选工具", en: "Filter tools by category" },
  "filter.all": { zh: "全部 (21)", en: "All (21)" },
  "filter.cli": { zh: "CLI 命令 (10)", en: "CLI (10)" },
  "filter.mcp": { zh: "MCP 工具 (6)", en: "MCP (6)" },
  "filter.skill": { zh: "AI 技能 (5)", en: "Skills (5)" },
  "table.guide": { zh: "查看完整上手指南", en: "Read Getting Started" },
  "table.caption": {
    zh: "表 1　WispLab CLI 命令、MCP 工具与 AI 技能一览",
    en: "Table 1. WispLab CLI commands, MCP tools, and agent skills",
  },
  "table.col.name": { zh: "名称", en: "Name" },
  "table.col.kind": { zh: "类型", en: "Type" },
  "table.col.desc": { zh: "核心能力", en: "Capabilities" },

  "t.wb": {
    zh: "PNG/TIFF 泳道识别、条带框指定、局部或 rolling-ball 背景扣除与相对对照比值",
    en: "PNG/TIFF lane detection, explicit strip ROI, local or rolling-ball background subtraction, and control ratios",
  },
  "t.ihc": {
    zh: "H-DAB、H&E、Masson 整图与 ROI 定量；阳性面积、核计数、H-score、标尺密度与阴性对照片标定",
    en: "H-DAB, H&E, and Masson whole-image or ROI metrics: positive area, nuclei, H-score, scale density, and control-slide calibration",
  },
  "t.if": {
    zh: "双通道（默认 R/G，支持自定义 RGB 通道）Pearson、阈值后 Pearson、Manders M1/M2 与叠加复核图",
    en: "Dual-channel RGB colocalization (default R/G): whole and masked Pearson r, Manders M1/M2, and review overlays",
  },
  "t.ifint": {
    zh: "8/16 位原图 MFI、积分荧光、背景扣除、按核归一化与独立样本统计",
    en: "8/16-bit raw fluorescence MFI, integrated density, background subtraction, nuclei normalization, and sample stats",
  },
  "t.pcr": {
    zh: "单/多内参归一化、ΔΔCt 与 Pfaffl 效率校正、NTC 质控、显式配对/非配对分组与 95% 区间",
    en: "Single/multi-reference normalization, ΔΔCt & Pfaffl, NTC QC, paired/unpaired group tests, and 95% CIs",
  },
  "t.pcrpre": {
    zh: "只解析工作表、表头行、列映射与格式提示，便于批量分析前快速预检",
    en: "Inspect sheet names, header rows, column mapping, and formatting notes before running expression analysis",
  },
  "t.blotlens": {
    zh: "一键启动本机 BlotLens 截图复核工作台，编辑 ROI 并导出标注与趋势表",
    en: "Launch the local BlotLens screenshot review app to edit ROIs and export trend charts and tables",
  },
  "t.ihcval": {
    zh: "按图像哈希离线对照已有 IHC 分析 JSON 与参考值，核对核数、H-score 与阳性面积",
    en: "Compare saved IHC JSON outputs against reference tables offline by image hash",
  },
  "t.ihcann": {
    zh: "生成原图人工核标注包与可恢复草稿，配合 ihc-nuclei-validate 做核中心一对一匹配",
    en: "Build local manual nuclei annotation packs and match nuclear centroids with ihc-nuclei-validate",
  },
  "t.doctor": {
    zh: "检查各引擎依赖就绪状态与锁定修订，支持 --strict 导出环境记录",
    en: "Check local engine readiness and locked revisions; export environment reports with --strict",
  },
  "t.mwb": {
    zh: "供 AI 客户端调用本地 WB 定量引擎，返回净信号、比值与质量警告",
    en: "Run local WB quantification from an MCP client with net signal, ratios, and QC warnings",
  },
  "t.mihc": {
    zh: "调用病理染色引擎计算阳性面积、核计数、H-score 并可选输出本地复核图",
    en: "Run histology quantification for positive area, nuclei, and H-score with optional review overlays",
  },
  "t.mifcol": {
    zh: "计算双通道免疫荧光共定位指标（Pearson、Manders M1/M2）",
    en: "Compute dual-channel IF colocalization metrics (Pearson r and Manders M1/M2)",
  },
  "t.mifq": {
    zh: "调用 8/16 位原图荧光强度定量引擎，输出 MFI、积分荧光与分组统计",
    en: "Run 8/16-bit fluorescence intensity quantification with MFI, integrated signal, and group stats",
  },
  "t.mpcrpre": {
    zh: "预览 qPCR 下机表结构、样本与基因名，辅助确认内参与对照设置",
    en: "Preview qPCR table columns, sample names, and targets before setting references and controls",
  },
  "t.mpcr": {
    zh: "执行完整 qPCR 相对表达分析与分组统计，返回结构化结果与质控摘要",
    en: "Run full qPCR relative expression and group statistics returning structured JSON and QC summaries",
  },
  "t.swb": {
    zh: "看图定位条带范围、自动构造 wisplab wb 命令并整理泳道比值表",
    en: "Locate target strips visually, invoke wisplab wb, and format lane ratio tables automatically",
  },
  "t.sihc": {
    zh: "识别 IHC / H&E / Masson 预设与阴性对照片，输出指标与体检建议",
    en: "Select stain presets and control-slide calibration, then summarize metrics and QC suggestions",
  },
  "t.sifcol": {
    zh: "核对荧光通道映射并解读 Pearson 与 Manders M1/M2 共定位特征",
    en: "Verify fluorescence channels and interpret Pearson and Manders M1/M2 colocalization readouts",
  },
  "t.sifint": {
    zh: "引导 8/16 位原图荧光强度定量、按核归一化与多样本统计出图",
    en: "Run 8/16-bit fluorescence intensity measurements, nuclei normalization, and multi-sample plots",
  },
  "t.spcr": {
    zh: "确认内参、对照组与扩增效率后执行 wisplab pcr 并翻译生物学结论",
    en: "Confirm reference genes, controls, and efficiencies, run wisplab pcr, and summarize fold changes",
  },

  "sec4.rail": { zh: "常见问题", en: "FAQ" },
  "sec4.title": { zh: "常见问题", en: "Frequently asked questions" },
  "sec4.sub": {
    zh: "围绕工作台选择、图像格式、统计口径与 CLI 接入的直接回答。",
    en: "Straightforward answers on choosing a surface, file formats, exports, and local privacy.",
  },
  "faq.expandAll": { zh: "全部展开", en: "Expand all" },
  "faq.copyLink": { zh: "复制本节链接", en: "Copy link to question" },
  "faq.q1": {
    zh: "在线网页、统一桌面客户端和 wisplab CLI 怎么选？数据互通吗？",
    en: "When should I use the web app, desktop app, or CLI? Do project files carry over?",
  },
  "faq.a1": {
    zh: "平时快速看图或临时换电脑，直接打开在线工作台最省事；常驻实验室电脑、完全离线使用或处理大体积 TIFF 推荐下载桌面客户端；需要批量跑目录、写复现脚本或接入 AI 助手，用 wisplab CLI / MCP。网页版和桌面端都支持导出完整的本地项目文件，在两台设备或两端之间直接导入就能接续分析。",
    en: "Use the web workbenches for instant zero-install access, the desktop app for fully offline lab computers and large TIFF workflows, and wisplab CLI / MCP for batch folders, scripts, and AI assistants. Both web and desktop export portable local project archives that reopen cleanly on any machine.",
  },
  "faq.q2": {
    zh: "为什么不直接把膜图或切片图发给大模型估数字？",
    en: "Why pair AI assistants with the local CLI instead of asking an LLM to estimate intensities directly?",
  },
  "faq.a2": {
    zh: "大语言模型擅长理解你的实验意图、组织流程和解读警告，但直接从图像像素读灰度积分或算 ΔΔCt 容易不稳定。WispLab 把“沟通”交给 AI（通过 MCP 和 5 个技能），把“像素测量与统计计算”交给本地确定性引擎——既省去记参数的麻烦，又保证同一份输入每次算出完全一致的数字。",
    en: "LLMs excel at understanding your experimental design and explaining warnings, while deterministic pixel and statistical code guarantees reproducible numbers. MCP and the bundled skills combine both: you speak in plain language, and WispLab executes the exact local engine.",
  },
  "faq.q3": {
    zh: "WB 定量为什么更推荐 8/16-bit TIFF 或 PNG，而不是 JPG？",
    en: "Why prefer 8/16-bit TIFF or PNG over JPG for Western blot quantification?",
  },
  "faq.a3": {
    zh: "JPG 的有损压缩会改变弱条带与背景边界的像素灰度，且只支持 8 位深度。成像仪导出的原始 16-bit TIFF 或无损 PNG 能完整保留动态范围，让 Rolling-ball 背景扣除与强弱条带比值更准确。如果手头只有截图想快速核对趋势，可以直接用 BlotLens 工作台。",
    en: "Lossy JPG compression alters faint band and background intensities and caps bit depth at 8 bits. Original 16-bit TIFF or lossless PNG exports preserve dynamic range for cleaner background subtraction. If you only have a screenshot to check relative trends, open BlotLens directly.",
  },
  "faq.q4": {
    zh: "IHC 什么情况下适合导入阴性对照片标定阈值？",
    en: "When should I calibrate IHC thresholds with a negative control slide?",
  },
  "faq.a4": {
    zh: "当切片阳性信号较弱、弥漫背景偏重，或者需要跨批次统一阳性判定标准时，导入一张同批次未染色或阴性对照片，WispLab 会按 0.1% 假阳率自动标定统一阈值，避免单张图自动 Otsu 把背景误计为阳性。",
    en: "Whenever staining is weak, cytoplasmic background is diffuse, or you are comparing multiple batches, load an unstained or negative control slide. WispLab calibrates a shared threshold at a 0.1% false-positive rate instead of letting single-image Otsu drift into background.",
  },
  "faq.q5": {
    zh: "在线工作台会把我的原始图像或数据表传到服务器吗？",
    en: "Do the web workbenches upload my raw images or spreadsheets to a server?",
  },
  "faq.a5": {
    zh: "不会。WB、病理染色、IF 和 qPCR 的解析、定量计算与绘图全部在你的浏览器内存和本地存储中完成，无需注册账号，页面也不包含任何第三方统计脚本。",
    en: "No. Parsing, pixel quantification, statistical tests, and figure generation all run client-side inside your browser with no account required and zero analytics scripts.",
  },
  "faq.q6": {
    zh: "定量结果能直接导出到 Prism、Excel 或 PPT 里继续排版吗？",
    en: "Can I export results straight into Prism, Excel, or PowerPoint?",
  },
  "faq.a6": {
    zh: "可以。qPCR 工作台直接导出 GraphPad Prism 工程（.pzfx）、矢量 SVG、高清 PNG 和含 ΔΔCt 明细的多表 Excel；WB 与荧光强度工作台支持导出结果图、CSV/Excel 以及可编辑 PPTX 幻灯片，病理工作台同时提供一键复制 Methods 文案。",
    en: "Yes. PCR Workbench exports GraphPad Prism (.pzfx) files, vector SVG, PNG, and multi-sheet Excel; WB and IF intensity export figures, CSV/Excel, and editable PPTX slides; Pathology also provides one-click Methods text.",
  },

  "sec5.rail": { zh: "获取与使用", en: "Download" },
  "sec5.title": {
    zh: "下载离线桌面端，或直接从命令行启动",
    en: "Download the offline desktop app, or run from the terminal",
  },
  "dl.sub.prefix": { zh: "桌面客户端当前版本", en: "Current desktop build" },
  "dl.notes": { zh: "查看发布说明与校验和 ↗", en: "Release notes & checksums ↗" },
  "dl.yourOs": { zh: "你的系统", en: "Your OS" },
  "dl.mac.desc.a": {
    zh: "桌面实验版（10 月 25 日）：支持离线 WB、病理/IF 和 qPCR。BlotLens 请先用",
    en: "Desktop experimental build (Oct 25): offline WB, Pathology/IF, and qPCR. For BlotLens, use the ",
  },
  "dl.blotlensWeb": {
    zh: "网页版",
    en: "web app",
  },
  "dl.desc.end": {
    zh: "。",
    en: ".",
  },
  "dl.mac.arm": { zh: "Apple Silicon (.dmg)", en: "Apple Silicon (.dmg)" },
  "dl.mac.x64": { zh: "Intel (.dmg)", en: "Intel (.dmg)" },
  "dl.mac.tip": {
    zh: "未签名安装包：首次打开可在应用图标上右键选择「打开」。",
    en: "Unsigned build: on first launch, right-click the app and choose Open.",
  },
  "dl.win.desc.a": {
    zh: "桌面实验版（10 月 25 日）：支持离线 WB、病理/IF 和 qPCR（Windows x64）。BlotLens 请先用",
    en: "Desktop experimental build (Oct 25): offline WB, Pathology/IF, and qPCR (Windows x64). For BlotLens, use the ",
  },
  "dl.win.setup": { zh: "安装版 (.exe)", en: "Installer (.exe)" },
  "dl.win.portable": { zh: "便携版 (.exe)", en: "Portable (.exe)" },
  "dl.win.tip": {
    zh: "未签名安装包：如遇 SmartScreen 提示，点击「更多信息 → 仍要运行」。",
    en: "Unsigned build: if SmartScreen prompts, choose More info → Run anyway.",
  },
  "dl.cli.title": { zh: "在线版 & CLI", en: "Web & CLI" },
  "dl.cli.desc": {
    zh: "免安装直接用浏览器工作台，或克隆单仓启用命令行与 MCP 服务（需 Node.js ≥ 22.12）。",
    en: "Open any workbench in your browser, or clone the monorepo for CLI & MCP (Node.js ≥ 22.12).",
  },

  "foot.refs": { zh: "参考与文档", en: "References & docs" },
  "ref.1": {
    zh: "WispLab 统一源码仓库（GitHub · Gaoyuan-0423/wisplab-cli）",
    en: "WispLab monorepo on GitHub (Gaoyuan-0423/wisplab-cli)",
  },
  "ref.2": {
    zh: "上手指南：CLI 依赖安装、MCP 配置与 AI 技能启用（GETTING-STARTED.md）",
    en: "Getting Started: CLI setup, MCP server, and AI skills (GETTING-STARTED.en.md)",
  },
  "ref.3": {
    zh: "qPCR 质控参数、实验设计与分组统计说明（docs/qpcr-qc.md）",
    en: "qPCR QC policy, experimental units, and biological groups (docs/qpcr-qc.md)",
  },
  "ref.4": {
    zh: "图像 ROI、复核输出与分析追溯格式（docs/image-review.md）",
    en: "Image ROI, review overlays, and analysis provenance (docs/image-review.md)",
  },
  "footer.support": { zh: "技术支持", en: "Support" },
  "footer.privacy": { zh: "隐私政策", en: "Privacy Policy" },
  "foot.license.title": { zh: "许可", en: "License" },
  "foot.license.body": {
    zh: "MIT 开源许可。所有分析工作台、命令行桥与桌面外壳源码均公开可查。",
    en: "Released under the MIT License. All workbenches, CLI/MCP bridges, and desktop shell sources are open.",
  },
  "foot.about.title": { zh: "关于这一页", en: "Colophon" },
  "foot.about.body": {
    zh: "纯静态页面，零外部字体、零第三方追踪脚本，与离线桌面端共用同一份门户源码。",
    en: "Static HTML, CSS, and vanilla JS with zero external fonts, zero analytics, and shared source with the offline desktop app.",
  },
  "footer.top": { zh: "回到顶部", en: "Back to top" },

  "lb.label": { zh: "放大查看截图", en: "Full-size screenshot viewer" },
  "lb.actual": { zh: "1:1 原始大小", en: "1:1 actual size" },
  "lb.prev": { zh: "上一张", en: "Previous figure" },
  "lb.next": { zh: "下一张", en: "Next figure" },
  "lb.close": { zh: "关闭 Esc", en: "Close Esc" },
};

export function resolveLanguage(search, saved) {
  const requested = new URLSearchParams(search).get("lang");
  return requested === "zh" || requested === "en"
    ? requested
    : saved === "en"
      ? "en"
      : "zh";
}

export function languageUrl(href, language, base) {
  const url = new URL(href, base);
  url.searchParams.set("lang", language === "en" ? "en" : "zh");
  return url.href;
}

function initialize() {
  let saved;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    /* URL retains the choice when storage is unavailable. */
  }
  let language = resolveLanguage(location.search, saved);

  function render(next, updateUrl = false) {
    language = next === "en" ? "en" : "zh";
    document.documentElement.lang = language === "en" ? "en" : "zh-CN";
    for (const [attribute, target] of [
      ["data-i18n", null],
      ["data-i18n-aria-label", "aria-label"],
      ["data-i18n-content", "content"],
      ["data-i18n-alt", "alt"],
    ]) {
      for (const node of document.querySelectorAll(`[${attribute}]`)) {
        const key = node.getAttribute(attribute);
        const value = messages[key]?.[language];
        if (value === undefined)
          throw new Error(`Missing portal translation: ${key}`);
        if (target) node.setAttribute(target, value);
        else node.textContent = value;
      }
    }
    for (const link of document.querySelectorAll("a[data-language-link]")) {
      link.href = languageUrl(
        location.protocol === "app:" && link.hasAttribute("data-blotlens-link")
          ? "/wb/blotlens/index.html"
          : link.getAttribute("href"),
        language,
        location.href,
      );
    }
    for (const button of document.querySelectorAll("[data-language]")) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.language === language),
      );
    }
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      /* Optional browser storage. */
    }
    if (updateUrl)
      history.replaceState(
        history.state,
        "",
        languageUrl(location.href, language, location.href),
      );
    window.dispatchEvent(
      new CustomEvent("wisplab:language-change", { detail: { language } }),
    );
  }

  for (const button of document.querySelectorAll("[data-language]")) {
    button.addEventListener("click", () =>
      render(button.dataset.language, true),
    );
  }
  window.addEventListener("popstate", () =>
    render(resolveLanguage(location.search, language)),
  );
  window.addEventListener("storage", (event) => {
    if (
      event.key === STORAGE_KEY &&
      (event.newValue === "zh" || event.newValue === "en")
    )
      render(event.newValue, true);
  });
  render(language);
}

if (typeof document !== "undefined") initialize();
