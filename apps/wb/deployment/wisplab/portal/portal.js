// Interactive behaviors for WispLab portal (strict CSP compliant: zero inline styles/scripts).

const THEME_KEY = "wisplab.theme";
const SVG_NS = "http://www.w3.org/2000/svg";

// Centralized desktop release config: update here once a monorepo desktop release is published.
export const DESKTOP_RELEASE = {
  version: "v0.1.0-experimental.3",
  repo: "Gaoyuan-0423/blot-workbench",
  tag: "wisplab-desktop-0.1.0-experimental.3",
  assets: {
    macArmDmg: "WispLab-0.1.0-experimental.3-mac-arm64-unsigned.dmg",
    macArmZip: "WispLab-0.1.0-experimental.3-mac-arm64-unsigned.zip",
    macX64Dmg: "WispLab-0.1.0-experimental.3-mac-x64-unsigned.dmg",
    macX64Zip: "WispLab-0.1.0-experimental.3-mac-x64-unsigned.zip",
    winSetup: "WispLab-0.1.0-experimental.3-win-x64-setup-unsigned.exe",
    winPortable: "WispLab-0.1.0-experimental.3-win-x64-portable-unsigned.exe",
    checksums: "SHASUMS256.txt",
  },
};

const GALLERY = [
  {
    srcZh: "./img/wb.png",
    srcEn: "./img/wb-en.png",
    figZh: "图 2a",
    figEn: "Figure 2a",
    headingZh: "a. 从原图到条带相对强度",
    headingEn: "a. From raw blot to relative intensity",
    descZh:
      "拖入单排或多排膜图，自动识别每条泳道与上方背景选区；拖动即可微调框位，实时更新净信号与比值，一键导出结果图和 CSV。",
    descEn:
      "Drop a blot image to detect each lane and local background region. Drag any box to refine, inspect net intensity ratios live, and export figures or CSV.",
    capZh:
      "WB 单排定量视图：6 条泳道自动定位并按泳道 1 归一化，支持进一步转入多排内参项目。",
    capEn:
      "WB single-strip view: six lanes automatically localized and normalized to lane 1, ready to expand into multi-row projects.",
    cmd: 'wisplab wb blot.tif --strip "140,85,160,350" --lanes 6 --bg rolling:50 --control 1',
  },
  {
    srcZh: "./img/blotlens.png",
    srcEn: "./img/blotlens-en.png",
    figZh: "图 2b",
    figEn: "Figure 2b",
    headingZh: "b. 多蛋白截图的选区与趋势复核",
    headingEn: "b. Multi-protein ROI and trend review",
    descZh:
      "在 BlotLens 中对照多排条带（如 COMP、TNF-α、IL-6、IL-10 与 β-actin），实时拖拽条带、内参和背景选区，自动按同泳道内参归一化并绘出分组柱状图。",
    descEn:
      "Review multi-row blot panels (such as COMP, TNF-α, IL-6, IL-10, and β-actin) with editable target, reference, and background boxes plus normalized trend bars.",
    capZh:
      "BlotLens 复核界面：左侧直接核对 5 排条带选区，右侧同步展示内参归一化后的组间趋势图与导出入口。",
    capEn:
      "BlotLens workspace: five-row ROI editing on the left paired with reference-normalized relative intensity bars on the right.",
    cmd: "wisplab blotlens",
  },
  {
    srcZh: "./img/pathology.png",
    srcEn: "./img/pathology-en.png",
    figZh: "图 2c",
    figEn: "Figure 2c",
    headingZh: "c. IHC、特殊染色与免疫荧光定量",
    headingEn: "c. IHC, special stains, and IF quantification",
    descZh:
      "导入 H-DAB、H&E、Masson 或双通道荧光图像，自动完成颜色反卷积、核计数、标注指数与 H-score 统计，支持加入样本库做组间统计并导出 Excel / PPTX。",
    descEn:
      "Analyze H-DAB, H&E, Masson, and fluorescence images for positive area, nuclei count, labeling index, H-score, and MFI, then run group statistics and export Excel or PPTX.",
    capZh:
      "病理工作台实景：支持 H-DAB 免疫组化、常规染色与 IF 场景切换，同步输出阳性面积、阳性核/总核、标注指数与 H-score。",
    capEn:
      "Pathology workbench: switch across IHC, routine/special stains, and IF while inspecting positive area, positive nuclei, labeling index, and H-score.",
    cmd: "wisplab ihc section.tif --profile h_dab --nuclei --review-dir ./reviews",
  },
  {
    srcZh: "./img/pcr.png",
    srcEn: "./img/pcr-en.png",
    figZh: "图 2d",
    figEn: "Figure 2d",
    headingZh: "d. 下机表直出 ΔΔCt 统计图与 Prism 工程",
    headingEn: "d. Instrument table to ΔΔCt charts and Prism export",
    descZh:
      "读入 QuantStudio、CFX 或 LightCycler 导出表，自动识别样本/基因列并剔除 NTC；调整颜色、字号与 Y 轴断轴后，直接导出矢量 SVG、PNG 与 Prism（.pzfx）。",
    descEn:
      "Import QuantStudio, CFX, or LightCycler exports with automatic column mapping and NTC filtering, customize plot styling, and export vector SVG, PNG, Excel, or Prism (.pzfx).",
    capZh:
      "PCR 工作台出图视图：内置可调样式柱状图，支持一键导出矢量 SVG、高清 PNG 与 GraphPad Prism 工程文件。",
    capEn:
      "PCR workbench figure builder: customizable fold-change bar plots with one-click SVG, PNG, and GraphPad Prism (.pzfx) export.",
    cmd: 'wisplab pcr plate.csv --ref GAPDH --control Control-1 --eff "LDHA=92;GAPDH=99"',
  },
];

const DEMO_DATA = {
  wb: {
    badgeZh: "WB · 6 泳道膜图",
    badgeEn: "WB · 6-lane blot",
    titleZh: "背景扣除策略对相对比值的影响",
    titleEn: "How background subtraction shifts relative lane ratios",
    opt0Zh: "Rolling-ball (r=50)",
    opt0En: "Rolling-ball (r=50)",
    opt1Zh: "局部背景框",
    opt1En: "Local background box",
    modes: [
      {
        lanes: [
          { name: "L1", ratio: 1.0, net: "148k" },
          { name: "L2", ratio: 1.15, net: "170k" },
          { name: "L3", ratio: 1.08, net: "160k" },
          { name: "L4", ratio: 1.8, net: "266k" },
          { name: "L5", ratio: 1.97, net: "292k", warn: true },
          { name: "L6", ratio: 1.87, net: "277k" },
        ],
        metricsZh: [
          ["对照泳道 L1", "1.00×"],
          ["处理组均值 (L4–L6)", "1.88×"],
          ["背景策略", "rolling:50"],
        ],
        metricsEn: [
          ["Control L1", "1.00×"],
          ["Treated mean (L4–L6)", "1.88×"],
          ["Background", "rolling:50"],
        ],
        statusKind: "is-warn",
        statusZh:
          "体检提示 · CLIPPED_PIXELS：泳道 L5 检测到少量饱和像素，强条带定量可能略微偏低，建议核对更短曝光图像。",
        statusEn:
          "QC notice · CLIPPED_PIXELS: lane L5 contains saturated pixels; strong-band intensity may be underestimated—check a shorter exposure.",
      },
      {
        lanes: [
          { name: "L1", ratio: 1.0, net: "142k" },
          { name: "L2", ratio: 1.12, net: "159k" },
          { name: "L3", ratio: 1.05, net: "149k" },
          { name: "L4", ratio: 1.72, net: "244k" },
          { name: "L5", ratio: 1.89, net: "268k", warn: true },
          { name: "L6", ratio: 1.79, net: "254k" },
        ],
        metricsZh: [
          ["对照泳道 L1", "1.00×"],
          ["处理组均值 (L4–L6)", "1.80×"],
          ["背景策略", "local box"],
        ],
        metricsEn: [
          ["Control L1", "1.00×"],
          ["Treated mean (L4–L6)", "1.80×"],
          ["Background", "local box"],
        ],
        statusKind: "is-info",
        statusZh:
          "局部背景框按每条泳道正上方紧邻区域扣除背景，适合膜背景渐变明显的条带图；切换策略后追溯记录会自动更新。",
        statusEn:
          "Local background boxes subtract each lane's adjacent background strip—helpful on membranes with uneven gradients. Provenance updates automatically.",
      },
    ],
  },
  ihc: {
    badgeZh: "IHC · H-DAB 弱染色切片",
    badgeEn: "IHC · Weak H-DAB section",
    titleZh: "整图自动 Otsu 与阴性对照片标定对比",
    titleEn: "Whole-image Otsu vs. negative control slide calibration",
    opt0Zh: "整图自动 Otsu",
    opt0En: "Whole-image Otsu",
    opt1Zh: "阴性对照片 0.1% 标定",
    opt1En: "Negative control (0.1% FPR)",
    modes: [
      {
        bars: [
          { labelZh: "阳性面积", labelEn: "Positive area", pct: 38.4, display: "38.4%" },
          { labelZh: "阳性核比例", labelEn: "Positive nuclei", pct: 44.2, display: "44.2%" },
          { labelZh: "H-score / 300", labelEn: "H-score / 300", pct: 37.3, display: "112" },
        ],
        metricsZh: [
          ["DAB 阈值 (OD)", "14"],
          ["Otsu 分离度", "0.28"],
          ["H-score", "112"],
        ],
        metricsEn: [
          ["DAB threshold (OD)", "14"],
          ["Otsu separation", "0.28"],
          ["H-score", "112"],
        ],
        statusKind: "is-warn",
        statusZh:
          "体检提示 · Otsu 分离度 0.28 (< 0.35)：直方图缺少明显双峰，弥漫胞质背景可能拉高阳性面积，建议导入阴性对照片标定。",
        statusEn:
          "QC notice · Otsu separation 0.28 (< 0.35): histogram lacks a clean bimodal split; diffuse background may inflate positive area. Try control-slide calibration.",
      },
      {
        bars: [
          { labelZh: "阳性面积", labelEn: "Positive area", pct: 12.6, display: "12.6%" },
          { labelZh: "阳性核比例", labelEn: "Positive nuclei", pct: 21.8, display: "21.8%" },
          { labelZh: "H-score / 300", labelEn: "H-score / 300", pct: 21.3, display: "64" },
        ],
        metricsZh: [
          ["标定阈值 (OD)", "29"],
          ["对照片假阳率", "0.1%"],
          ["H-score", "64"],
        ],
        metricsEn: [
          ["Calibrated OD", "29"],
          ["Control FPR", "0.1%"],
          ["H-score", "64"],
        ],
        statusKind: "is-ok",
        statusZh:
          "已按同批次阴性对照片 0.1% 假阳率标定统一阈值（OD = 29），弥漫背景已被滤除，可直接用于批次间样本比较。",
        statusEn:
          "Threshold calibrated at 0.1% FPR from the matched negative control slide (OD = 29), filtering diffuse background for consistent batch comparisons.",
      },
    ],
  },
};

function isEn() {
  return document.documentElement.lang.toLowerCase().startsWith("en");
}

function svgEl(tag, attrs = {}, text) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text != null) el.textContent = text;
  return el;
}

function initDesktopMode() {
  if (window.wispLabDesktop?.isDesktop || location.protocol === "app:") {
    document.documentElement.classList.add("is-desktop");
  }
}

function initTheme() {
  const btn = document.getElementById("theme-toggle");
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    /* ignore */
  }
  if (saved === "light" || saved === "dark") {
    document.documentElement.dataset.theme = saved;
  }

  function currentTheme() {
    const explicit = document.documentElement.dataset.theme;
    if (explicit === "light" || explicit === "dark") return explicit;
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  btn?.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* ignore */
    }
  });
}

function initDesktopReleaseLinks() {
  const base = `https://github.com/${DESKTOP_RELEASE.repo}/releases/download/${DESKTOP_RELEASE.tag}/`;
  const tagUrl = `https://github.com/${DESKTOP_RELEASE.repo}/releases/tag/${DESKTOP_RELEASE.tag}`;
  const ver = document.getElementById("dl-version");
  if (ver) ver.textContent = DESKTOP_RELEASE.version;
  const notes = document.getElementById("dl-notes-link");
  if (notes) notes.href = tagUrl;
  const map = {
    "dl-mac-arm": DESKTOP_RELEASE.assets.macArmDmg,
    "dl-mac-x64": DESKTOP_RELEASE.assets.macX64Dmg,
    "dl-mac-arm-zip": DESKTOP_RELEASE.assets.macArmZip,
    "dl-mac-x64-zip": DESKTOP_RELEASE.assets.macX64Zip,
    "dl-mac-sha": DESKTOP_RELEASE.assets.checksums,
    "dl-win-setup": DESKTOP_RELEASE.assets.winSetup,
    "dl-win-portable": DESKTOP_RELEASE.assets.winPortable,
    "dl-win-sha": DESKTOP_RELEASE.assets.checksums,
  };
  for (const [id, file] of Object.entries(map)) {
    const link = document.getElementById(id);
    if (link) link.href = base + file;
  }

  const ua = `${navigator.userAgentData?.platform || ""} ${navigator.platform || ""} ${navigator.userAgent || ""}`.toLowerCase();
  const os = ua.includes("mac") ? "mac" : ua.includes("win") ? "win" : "";
  if (os) {
    const card = document.querySelector(`[data-os-card="${os}"]`);
    if (card) {
      card.classList.add("is-current-os");
      const pill = card.querySelector(".os-pill");
      if (pill) pill.hidden = false;
    }
  }
}

function initWalkthrough() {
  const tabs = [...document.querySelectorAll("[data-walk]")];
  const heading = document.getElementById("walk-heading");
  const desc = document.getElementById("walk-desc");
  const cmd = document.getElementById("walk-cmd");
  const img = document.getElementById("walk-img");
  const zoomBtn = document.getElementById("walk-zoom");
  const figLabel = document.getElementById("walk-fig-label");
  const figCap = document.getElementById("walk-fig-cap");
  const prevBtn = document.getElementById("walk-prev");
  const nextBtn = document.getElementById("walk-next");
  if (!tabs.length || !img) return () => {};

  let idx = 0;

  function render() {
    const item = GALLERY[idx];
    const en = isEn();
    tabs.forEach((t, i) => t.setAttribute("aria-selected", String(i === idx)));
    if (heading) heading.textContent = en ? item.headingEn : item.headingZh;
    if (desc) desc.textContent = en ? item.descEn : item.descZh;
    if (cmd) cmd.textContent = item.cmd;
    img.src = en ? item.srcEn : item.srcZh;
    img.alt = en ? item.headingEn : item.headingZh;
    if (zoomBtn) zoomBtn.dataset.lightbox = String(idx);
    if (figLabel) figLabel.textContent = en ? item.figEn : item.figZh;
    if (figCap) figCap.textContent = en ? item.capEn : item.capZh;
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      idx = Number(tab.dataset.walk) || 0;
      render();
    });
  });
  prevBtn?.addEventListener("click", () => {
    idx = (idx - 1 + GALLERY.length) % GALLERY.length;
    render();
  });
  nextBtn?.addEventListener("click", () => {
    idx = (idx + 1) % GALLERY.length;
    render();
  });

  render();
  return render;
}

function initDemoLab() {
  const sceneTabs = [...document.querySelectorAll("[data-demo-scene]")];
  const modeBtns = [...document.querySelectorAll("[data-demo-mode]")];
  const badge = document.getElementById("demo-badge");
  const title = document.getElementById("demo-card-title");
  const opt0 = document.getElementById("demo-opt-0");
  const opt1 = document.getElementById("demo-opt-1");
  const visual = document.getElementById("demo-visual");
  const status = document.getElementById("demo-status");
  if (!visual || !status) return () => {};

  let scene = "wb";
  let modeIdx = 0;

  function renderWbSvg(lanes) {
    const svg = svgEl("svg", {
      viewBox: "0 0 520 188",
      class: "demo-svg",
      role: "img",
      "aria-label": isEn() ? "Lane relative intensity bars" : "各泳道相对强度柱状图",
    });
    const maxVal = 2.2;
    lanes.forEach((lane, i) => {
      const y = 18 + i * 27;
      svg.append(
        svgEl("text", { x: 14, y: y + 14, fill: "currentColor", "font-size": 12, "font-family": "monospace" }, lane.name),
      );
      svg.append(
        svgEl("rect", {
          x: 48,
          y,
          width: 344,
          height: 18,
          rx: 5,
          fill: "currentColor",
          "fill-opacity": 0.08,
        }),
      );
      const barW = Math.round((lane.ratio / maxVal) * 344);
      svg.append(
        svgEl("rect", {
          x: 48,
          y,
          width: barW,
          height: 18,
          rx: 5,
          fill: lane.warn ? "#d9822b" : i === 0 ? "#818cf8" : "#4f46e5",
        }),
      );
      svg.append(
        svgEl(
          "text",
          { x: 404, y: y + 14, fill: "currentColor", "font-size": 12, "font-family": "monospace", "font-weight": 600 },
          `${lane.ratio.toFixed(2)}× (${lane.net})`,
        ),
      );
    });
    return svg;
  }

  function renderIhcSvg(bars) {
    const en = isEn();
    const svg = svgEl("svg", {
      viewBox: "0 0 520 144",
      class: "demo-svg",
      role: "img",
      "aria-label": en ? "IHC metric comparison" : "IHC 指标对比",
    });
    bars.forEach((item, i) => {
      const y = 20 + i * 38;
      svg.append(
        svgEl("text", { x: 14, y: y + 16, fill: "currentColor", "font-size": 12.5 }, en ? item.labelEn : item.labelZh),
      );
      svg.append(
        svgEl("rect", {
          x: 132,
          y: y + 2,
          width: 300,
          height: 20,
          rx: 5,
          fill: "currentColor",
          "fill-opacity": 0.08,
        }),
      );
      const w = Math.max(8, Math.round((item.pct / 60) * 300));
      svg.append(
        svgEl("rect", {
          x: 132,
          y: y + 2,
          width: w,
          height: 20,
          rx: 5,
          fill: modeIdx === 0 ? "#c87b28" : "#23764a",
        }),
      );
      svg.append(
        svgEl(
          "text",
          { x: 444, y: y + 16, fill: "currentColor", "font-size": 13, "font-family": "monospace", "font-weight": 700 },
          item.display,
        ),
      );
    });
    return svg;
  }

  function render() {
    const cfg = DEMO_DATA[scene];
    const mode = cfg.modes[modeIdx];
    const en = isEn();

    sceneTabs.forEach((b) =>
      b.setAttribute("aria-selected", String(b.dataset.demoScene === scene)),
    );
    modeBtns.forEach((b) =>
      b.setAttribute("aria-pressed", String(Number(b.dataset.demoMode) === modeIdx)),
    );
    if (badge) badge.textContent = en ? cfg.badgeEn : cfg.badgeZh;
    if (title) title.textContent = en ? cfg.titleEn : cfg.titleZh;
    if (opt0) opt0.textContent = en ? cfg.opt0En : cfg.opt0Zh;
    if (opt1) opt1.textContent = en ? cfg.opt1En : cfg.opt1Zh;

    visual.replaceChildren();
    visual.append(
      scene === "wb" ? renderWbSvg(mode.lanes) : renderIhcSvg(mode.bars),
    );

    const grid = document.createElement("div");
    grid.className = "demo-metrics";
    for (const [k, v] of en ? mode.metricsEn : mode.metricsZh) {
      const box = document.createElement("div");
      box.className = "demo-metric";
      const sp = document.createElement("span");
      sp.textContent = k;
      const st = document.createElement("strong");
      st.textContent = v;
      box.append(sp, st);
      grid.append(box);
    }
    visual.append(grid);

    status.className = `demo-status ${mode.statusKind}`;
    status.textContent = en ? mode.statusEn : mode.statusZh;
  }

  sceneTabs.forEach((b) => {
    b.addEventListener("click", () => {
      scene = b.dataset.demoScene === "ihc" ? "ihc" : "wb";
      modeIdx = 0;
      render();
    });
  });
  modeBtns.forEach((b) => {
    b.addEventListener("click", () => {
      modeIdx = Number(b.dataset.demoMode) === 1 ? 1 : 0;
      render();
    });
  });

  render();
  return render;
}

function initTraceDemo() {
  const chips = [...document.querySelectorAll("[data-trace]")];
  const paras = [...document.querySelectorAll("[data-trace-para]")];
  const ref = document.getElementById("trace-doc-ref");
  const refs = ["wb-result.json", "warnings[0]", "ihc-control.json", "pcr-pfaffl.json"];
  if (!chips.length) return;

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const idx = Number(chip.dataset.trace) || 0;
      chips.forEach((c) => c.setAttribute("aria-pressed", String(Number(c.dataset.trace) === idx)));
      paras.forEach((p) => {
        const hit = Number(p.dataset.tracePara) === idx;
        p.classList.toggle("is-marked", hit);
      });
      if (ref) ref.textContent = refs[idx] || "provenance.json";
    });
  });
}

function initToolFilter() {
  const pills = [...document.querySelectorAll("[data-tool-filter]")];
  const rows = [...document.querySelectorAll("#tool-tbody tr[data-kind]")];
  if (!pills.length || !rows.length) return;

  pills.forEach((pill) => {
    pill.addEventListener("click", () => {
      const target = pill.dataset.toolFilter || "all";
      pills.forEach((p) => p.setAttribute("aria-pressed", String(p === pill)));
      rows.forEach((row) => {
        row.hidden = target !== "all" && row.dataset.kind !== target;
      });
    });
  });
}

function initCopyButtons() {
  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const target = document.getElementById(btn.dataset.copyTarget);
      if (!target) return;
      const text = target.textContent || "";
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = isEn() ? "Copied" : "已复制";
        setTimeout(() => {
          btn.textContent = isEn() ? "Copy" : "复制";
        }, 1600);
      } catch {
        /* Clipboard unavailable in restricted contexts */
      }
    });
  });

  document.querySelectorAll("[data-anchor]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.anchor;
      const url = new URL(location.href);
      url.hash = id;
      try {
        await navigator.clipboard.writeText(url.href);
        btn.textContent = "✓";
        setTimeout(() => {
          btn.textContent = "#";
        }, 1400);
      } catch {
        location.hash = id;
      }
    });
  });
}

function initFaq() {
  const triggers = [...document.querySelectorAll(".faq-trigger")];
  const toggleAll = document.getElementById("faq-toggle-all");
  if (!triggers.length) return () => {};

  function setItem(btn, open) {
    btn.setAttribute("aria-expanded", String(open));
    const panel = document.getElementById(btn.getAttribute("aria-controls"));
    if (panel) panel.hidden = !open;
    const plus = btn.querySelector(".faq-plus");
    if (plus) plus.textContent = open ? "−" : "+";
  }

  function syncToggleLabel() {
    if (!toggleAll) return;
    const allOpen = triggers.every((b) => b.getAttribute("aria-expanded") === "true");
    toggleAll.textContent = allOpen
      ? isEn() ? "Collapse all" : "收起全部"
      : isEn() ? "Expand all" : "全部展开";
  }

  triggers.forEach((btn) => {
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") !== "true";
      setItem(btn, open);
      syncToggleLabel();
    });
  });

  toggleAll?.addEventListener("click", () => {
    const allOpen = triggers.every((b) => b.getAttribute("aria-expanded") === "true");
    triggers.forEach((b) => setItem(b, !allOpen));
    syncToggleLabel();
  });

  // Open linked FAQ if hash matches #faq-1..6
  if (location.hash.startsWith("#faq-")) {
    const target = document.querySelector(`${location.hash} .faq-trigger`);
    if (target) setItem(target, true);
  }
  syncToggleLabel();
  return syncToggleLabel;
}

function initLightbox() {
  const dialog = document.getElementById("lightbox");
  const img = document.getElementById("lb-img");
  const stage = document.getElementById("lb-stage");
  const counter = document.getElementById("lb-counter");
  const caption = document.getElementById("lb-caption");
  const zoomBtn = document.getElementById("lb-zoom-toggle");
  const prevBtn = document.getElementById("lb-prev");
  const nextBtn = document.getElementById("lb-next");
  const closeBtn = document.getElementById("lb-close");
  if (!dialog || !img || !stage) return () => {};

  let idx = 0;

  function render() {
    const item = GALLERY[idx];
    const en = isEn();
    img.src = en ? item.srcEn : item.srcZh;
    img.alt = en ? item.headingEn : item.headingZh;
    if (counter) counter.textContent = `${idx + 1} / ${GALLERY.length}`;
    if (caption) caption.textContent = `${en ? item.figEn : item.figZh} — ${en ? item.capEn : item.capZh}`;
    if (zoomBtn) {
      const actual = stage.classList.contains("is-actual");
      zoomBtn.textContent = actual
        ? en ? "Fit screen" : "适应窗口"
        : en ? "1:1 actual size" : "1:1 原始大小";
    }
  }

  function open(index) {
    idx = ((index % GALLERY.length) + GALLERY.length) % GALLERY.length;
    stage.classList.remove("is-actual");
    render();
    if (!dialog.open) dialog.showModal();
  }

  document.querySelectorAll("[data-lightbox]").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      open(Number(trigger.dataset.lightbox) || 0);
    });
  });

  prevBtn?.addEventListener("click", () => {
    idx = (idx - 1 + GALLERY.length) % GALLERY.length;
    render();
  });
  nextBtn?.addEventListener("click", () => {
    idx = (idx + 1) % GALLERY.length;
    render();
  });
  zoomBtn?.addEventListener("click", () => {
    stage.classList.toggle("is-actual");
    render();
  });
  closeBtn?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") {
      idx = (idx - 1 + GALLERY.length) % GALLERY.length;
      render();
    } else if (e.key === "ArrowRight") {
      idx = (idx + 1) % GALLERY.length;
      render();
    }
  });

  return render;
}

// Website only. Keep media URLs off the player until a visitor chooses a film.
function initFilms() {
  const dialog = document.getElementById("film-dialog");
  if (!dialog || document.documentElement.classList.contains("is-desktop")) return;

  const player = document.getElementById("film-player");
  const error = document.getElementById("film-error");
  const titles = dialog.querySelectorAll("[data-film]");
  let active;
  let language;
  let resumeAt = 0;

  function show(topic, time = 0, play = true) {
    const item = [...titles].find((button) => button.dataset.film === topic);
    if (!item) return;
    active = topic;
    language = isEn() ? "en" : "zh";
    const base = `./videos/${topic}-${language}`;
    const rate = player.playbackRate;
    resumeAt = time;
    error.hidden = true;
    for (const button of titles) {
      button.setAttribute("aria-pressed", String(button === item));
    }
    document.getElementById("film-title").textContent = item.textContent;
    document.getElementById("film-save").href = base + ".mp4";
    // The dialogue is already captioned in the picture. Offer VTT separately.
    document.getElementById("film-subtitles").href = base + ".vtt";
    if (!dialog.open) dialog.showModal();
    player.poster = base + ".webp";
    player.preload = time > 0 ? "metadata" : "none";
    player.onloadedmetadata = () => {
      player.playbackRate = rate;
      if (resumeAt > 0) player.currentTime = Math.min(resumeAt, player.duration);
      resumeAt = 0;
    };
    player.src = base + ".mp4";
    if (play) {
      // A mobile browser can require a second gesture. Keep native controls usable.
      player.play().catch(() => {
        if (player.error) error.hidden = false;
      });
    }
  }

  for (const img of document.querySelectorAll(".film-thumb img")) {
    img.src = `./videos/${img.closest("[data-film]").dataset.film}-thumb.webp`;
  }
  for (const node of document.querySelectorAll(".film-shelf, .film-links")) {
    node.hidden = false;
  }
  for (const button of document.querySelectorAll("[data-film]")) {
    button.addEventListener("click", () => show(button.dataset.film));
  }
  document.getElementById("film-close").addEventListener("click", () => dialog.close());
  document.getElementById("film-retry").addEventListener("click", () => show(active));
  player.addEventListener("error", () => {
    if (dialog.open && player.error) error.hidden = false;
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    player.onloadedmetadata = null;
    player.pause();
    player.removeAttribute("src");
    player.removeAttribute("poster");
    player.load();
  });
  window.addEventListener("wisplab:language-change", () => {
    if (!dialog.open || language === (isEn() ? "en" : "zh")) return;
    const time = player.ended ? 0 : resumeAt || player.currentTime;
    show(active, time, !player.paused && !player.ended);
  });
}


function syncLocalizedImages() {
  const en = isEn();
  document.querySelectorAll("img[data-img-zh][data-img-en]").forEach((img) => {
    const next = en ? img.dataset.imgEn : img.dataset.imgZh;
    if (next && img.getAttribute("src") !== next) {
      img.setAttribute("src", next);
    }
  });
}

initDesktopMode();
initFilms();
initTheme();
initDesktopReleaseLinks();
syncLocalizedImages();
const rerenderWalk = initWalkthrough();
const rerenderDemo = initDemoLab();
initTraceDemo();
initToolFilter();
initCopyButtons();
const rerenderFaq = initFaq();
const rerenderLightbox = initLightbox();

window.addEventListener("wisplab:language-change", () => {
  syncLocalizedImages();
  rerenderWalk();
  rerenderDemo();
  rerenderFaq();
  rerenderLightbox();
});
