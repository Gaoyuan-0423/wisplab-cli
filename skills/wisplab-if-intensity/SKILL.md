---
name: wisplab-if-intensity
description: Quantify original 8/16-bit fluorescence intensity, background-corrected MFI and reviewed per-nucleus signal. Summarize fields, wells and independent samples. 荧光强度与按核归一化。
---

# 原图荧光强度 / Raw fluorescence intensity

使用本地 `wisplab if-intensity plan.json` 或 MCP `if_quantify`，核对原始 TIFF/PNG 和实际目标通道。CLI 文件名相对于清单目录，MCP 传允许目录下的绝对路径。每张目标图对应一个视野。分组、样本和孔按实验记录填写，保留原始字符串编号。Use zero-based channels (gray/R = 0, G = 1, B = 2).

```json
{
  "metric": "correctedMean",
  "independentSamples": false,
  "fields": [
    {
      "file": "field01.tif", "fieldId": "F01", "channel": 0,
      "group": "Control", "sample": "C01", "well": "W1",
      "background": [{"x": 8, "y": 12, "width": 10, "height": 10}]
    }
  ]
}
```

背景矩形是原图像素坐标，重叠部分只计一次。每核原始积分用 `rawPerNucleus`，背景校正后用 `perNucleus`。Use `manualCount` for a reviewed manual count. For nuclear staining select `nuclearChannel` in the target file or specify both `nuclearFile` and `nuclearChannel` for a matching plane. Review the candidate mask in the workbench before setting `countReviewed: true`. Missing or zero counts leave per-nucleus values empty. Keep comparable exposures and record acquisition settings.

统计先求同孔视野均值，再求同一独立样本的孔均值。逐对双侧 Welch 检验要求明确各组为独立、未配对样本，`independentSamples: true`；多组比较用 Holm 校正。在病理工作台的 IF 场景可复核背景与核掩膜、直接生成矢量/位图样本散点图、Excel 和可编辑 PPTX 代表图。Prism 数据表供需要时导出。For spatial overlap use the separate `wisplab if` command.
