# AGENTS.md — pathology-workbench（IHC／染色／IF）

面向 AI agent 在本仓库工作的约定。验证基准与无头调用样例：`~/Downloads/IHC测试图/`（`README_M3.md`、`run_m3.mjs`、`compare_reference.py`）。

## 结构

- `src/core/` — **纯函数引擎**（node 可测，无 DOM）：`analysis/engine.ts`（`analyzeStainImage` 染色三预设 / `analyzeColocImage` IF 共定位）、`analysis/metrics.ts`（`hScoreFromNuclei`）、`analysis/calibrate.ts`（对照片标定）、`analysis/threshold.ts`、`image/color.ts`（Ruifrok **矩阵求逆**去卷积）、`api.ts`（一键报告）。
- `src/core/image/decode.ts` — 解码需浏览器（createImageBitmap）；无头调用走 vite dev + Playwright 动态 import（样例 `run_m3.mjs`，Playwright 启动加 `--no-proxy-server`）。
- `src/core/analysis.worker.ts` + `src/ui/` — Worker 与界面；`ort/` 为可选 ONNX 核分割。

## 测量约定（不要偏离）

- 阈值**整图算一次套全部 ROI**；逐 ROI 独立 Otsu 是已知错误口径（假差可达 33pp）。
- 去卷积是 **Ruifrok 求逆法**（`buildStainMatrix`：单位化向量按列组矩阵 + 叉积残差行 + 逆矩阵第二行），不要改用归一化内积——会把苏木精串扰计入 DAB（阈值系统性偏高）。
- **核强度 H-score**（`hScoreFromNuclei`）按核内平均 OD 在阳性区间的三等分计 1/2/3 分。核标记可读 labeling index；解读膜或胞质信号时须另外确认测量区域。
- 对照片标定（`controlThresholdFromChannel`，默认假阳率 0.001）优先于逐图 Otsu；弥漫背景图必须用它或核级指标。
- 泳道/ROI 提议是半自动设计；4060 类弱染色图仅解析出强泳道属预期，如实报告解析数。
- 解码只收 8/16 位无符号 TIFF/PNG，其余显式拒绝，不要加自动转换。

## 公开基准与 grader

四场景 35 图基准（H-DAB 12／IF 17／H&E 4／三色 2）：`run_m3.mjs` 全量跑，`results_m3/` 存指标与叠加图。面积对照 grader `compare_reference.py`（同阈值差 ≤0.6pp 优、≤2.2pp 通过）。**改图像或测量代码后必须重跑**；厂商图仅本机（来源 URL 在 `sources.json`），不进仓库与 deposit。

## 其他纪律

- 新增界面文案/导出字段**中英同步**（`src/i18n/`），Methods 文本（`methods.ts` zh/en 两段）与实际参数逐项一致。
- LICENSE 已定 MIT，README 与之保持一致。
- 统一仓使用根目录的 CI。网页与桌面发布由 `apps/wb/deployment/wisplab/` 和 `apps/wb/desktop/` 管理，正式切换与回滚按统一仓运维文档执行。
- `npm test`（含算法手算对照）与 `npx tsc -b` 必须全绿；E2E 走 CI。
