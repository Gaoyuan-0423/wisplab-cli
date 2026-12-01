import { useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "../i18n";
import {
  competingExposures,
  imageRaster,
  type RealImage,
  type RealProject,
} from "./model";
import {
  laneProfile,
  profileCsv,
  reviewLane,
  type ProfilePoint,
} from "./exposure-review";
import type { LaneRegion } from "./pixels";
import "./exposure-review.css";

const fmt = (v: number) => Number(v.toFixed(3)).toString();
type Props = {
  project: RealProject;
  image: RealImage;
  lane: number;
  disabled: boolean;
  onSave: (blob: Blob, name: string) => void;
  onSelect: (id: string) => void;
};

function BandThumbnail({
  image,
  region,
}: {
  image: RealImage;
  region: LaneRegion;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { t } = useLanguage();
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!canvas.current || !context) return;
    const raster = imageRaster(image),
      { band } = region;
    const scale = Math.min(1, 400 / band.width, 155 / band.height);
    const width = Math.max(1, Math.round(band.width * scale)),
      height = Math.max(1, Math.round(band.height * scale));
    canvas.current.width = width;
    canvas.current.height = height;
    const pixels = context.createImageData(width, height);
    // Aggregate an entire source bin so an isolated clipped pixel survives downsampling.
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const x0 = Math.floor((x * band.width) / width),
          x1 = Math.floor(((x + 1) * band.width) / width);
        const y0 = Math.floor((y * band.height) / height),
          y1 = Math.floor(((y + 1) * band.height) / height);
        let sum = 0,
          clipped = false;
        for (let sy = y0; sy < y1; sy++)
          for (let sx = x0; sx < x1; sx++) {
            const v = raster.pixels[(band.y + sy) * raster.width + band.x + sx];
            sum += v;
            if (v === (image.signal === "dark" ? 0 : raster.max))
              clipped = true;
          }
        const level = Math.round(
            (sum / ((x1 - x0) * (y1 - y0)) / raster.max) * 255,
          ),
          i = (y * width + x) * 4;
        pixels.data.set(
          clipped ? [220, 53, 59, 255] : [level, level, level, 255],
          i,
        );
      }
    context.putImageData(pixels, 0, 0);
  }, [image, region]);
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={t(
        "所选泳道的条带原始像素",
        "Original band pixels of selected lane",
      )}
    />
  );
}

function LaneProfileChart({
  points,
  max,
}: {
  points: ProfilePoint[];
  max: number;
}) {
  const { t } = useLanguage();
  const series = [
    ["raw", "#314759", t("原始积分", "Raw sum")],
    ["background", "#906524", t("背景积分", "Background sum")],
    ["net", "#087c65", t("净信号", "Net signal")],
  ] as const;
  let top = 0,
    bottom = 0;
  for (const p of points)
    for (const [k] of series) {
      top = Math.max(top, p[k]);
      bottom = Math.min(bottom, p[k]);
    }
  const span = top - bottom || 1;
  const x = (i: number) =>
    points.length === 1 ? 325 : 75 + (500 * i) / (points.length - 1);
  const y = (v: number) => 145 - ((v - bottom) * 115) / span;
  return (
    <div className="wb-profile">
      <svg
        viewBox="0 0 610 180"
        role="img"
        aria-label={t(
          "当前泳道的原始、背景和净信号曲线",
          "Raw, background and net profiles for this lane",
        )}
      >
        <text x="10" y="15">
          {t("每行像素积分", "Intensity sum per pixel row")}
        </text>
        {[top, ...(bottom !== top ? [bottom] : [])].map((v) => (
          <g key={v}>
            <line x1="75" x2="575" y1={y(v)} y2={y(v)} stroke="#d7dedb" />
            <text x="70" y={y(v) + 4} textAnchor="end">
              {fmt(v)}
            </text>
          </g>
        ))}
        {series.map(([k, color]) =>
          points.length === 1 ? (
            <circle key={k} cx={x(0)} cy={y(points[0][k])} r="3" fill={color} />
          ) : (
            <polyline
              key={k}
              fill="none"
              stroke={color}
              strokeWidth="2"
              points={points.map((p, i) => x(i) + "," + y(p[k])).join(" ")}
            />
          ),
        )}
        <text x="75" y="166">
          {points[0].y}
        </text>
        <text x="325" y="166" textAnchor="middle">
          {t("原图纵坐标 y（像素）", "Source y (pixels)")}
        </text>
        {points.length > 1 && (
          <text x="575" y="166" textAnchor="end">
            {points[points.length - 1].y}
          </text>
        )}
      </svg>
      <div className="wb-profile-key">
        {series.map(([k, color, label]) => (
          <span key={k}>
            <i style={{ background: color }} />
            {label}
          </span>
        ))}
      </div>
      <p className="real-muted">
        {t("原始像素范围", "Original pixel range")} 0–{max} ·{" "}
        {t("条带净信号总和", "Integrated band net signal")}{" "}
        <strong>{fmt(points.reduce((n, p) => n + p.net, 0))}</strong>
      </p>
    </div>
  );
}

function ExposureCard({
  project,
  image,
  regions,
  lane,
  disabled,
  onSelect,
  common,
}: Props & { regions: LaneRegion[]; common: boolean }) {
  const { t } = useLanguage();
  const readouts = useMemo(
    () =>
      regions.map((region) => {
        try {
          return {
            region,
            metrics: reviewLane(image, region, project.backgroundCorrection),
          };
        } catch {
          return { region, metrics: null };
        }
      }),
    [image, regions, project.backgroundCorrection],
  );
  const active = readouts.find((entry) => entry.region.lane === lane);
  const selected = image.exposureSourceId === image.id && !image.excluded;
  const manual = image.excluded && !image.exposureSourceId;
  const status = selected
    ? t("已选定量来源", "Selected source")
    : manual
      ? t("已人工排除", "Manually excluded")
      : image.exposureSourceId
        ? t("备选曝光", "Alternate exposure")
        : t("待选择", "Available");
  return (
    <article className="wb-exposure-card">
      <strong>{image.name}</strong>
      <small>
        {image.exposure || t("曝光时长未知", "Unknown exposure time")} ·{" "}
        {imageRaster(image).bitDepth}-bit · {status}
      </small>
      {active?.metrics && (
        <BandThumbnail image={image} region={active.region} />
      )}
      {readouts.length > 0 ? (
        <div className="real-table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t("泳道", "Lane")}</th>
                <th>{t("低端点", "At zero")}</th>
                <th>{t("高端点", "At maximum")}</th>
                <th>{t("净信号", "Net signal")}</th>
              </tr>
            </thead>
            <tbody>
              {readouts.map(({ region, metrics }) => (
                <tr key={region.lane}>
                  <td>{region.lane}</td>
                  <td>
                    {metrics ? fmt(metrics.lowFraction * 100) + "%" : "—"}
                  </td>
                  <td>
                    {metrics ? fmt(metrics.highFraction * 100) + "%" : "—"}
                  </td>
                  <td>{metrics ? fmt(metrics.measurement.net) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>{t("尚未设置泳道区域", "No saved lane regions")}</p>
      )}
      <button
        className="real-button"
        type="button"
        disabled={disabled || selected || manual || common}
        onClick={() => onSelect(image.id)}
        aria-label={
          t("选作整张定量来源", "Use as source for all lanes") +
          " · " +
          image.name
        }
      >
        {t("选作整张定量来源", "Use as source for all lanes")}
      </button>
    </article>
  );
}

export default function ExposureReview(props: Props) {
  const { project, image, lane } = props;
  const { t } = useLanguage();
  const [open, setOpen] = useState(false),
    [same, setSame] = useState(false);
  const peers = useMemo(
    () => competingExposures(project, image),
    [project, image],
  );
  const canCompare = peers.length > 1;
  const region = image.regions.find((r) => r.lane === lane);
  const raster = imageRaster(image);
  const alignedSizes =
    canCompare &&
    image.regions.length > 0 &&
    peers.every((peer) => {
      const r = imageRaster(peer);
      return r.width === raster.width && r.height === raster.height;
    });
  const common = alignedSizes && same;
  const profile = useMemo(() => {
    if (!open || !region) return [];
    try {
      return laneProfile(
        raster,
        region,
        image.signal,
        project.backgroundCorrection,
      );
    } catch {
      return [];
    }
  }, [open, region, raster, image.signal, project.backgroundCorrection]);
  if (!canCompare && !region) return null;
  return (
    <details
      className="wb-exposure-review"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {t("曝光复核与泳道强度曲线", "Exposure review and lane profile")}
      </summary>
      {open && (
        <>
          {canCompare && (
            <>
              <h4>
                {t("同组曝光", "Competing exposures")} · {image.protein} ·{" "}
                {image.replicate} / {image.membrane}
              </h4>
              <p>
                {t(
                  "每张显示当前泳道的原始取样区域。红色标出信号方向的像素端点。确认来源会同时选择该图的全部泳道。",
                  "Each image shows the current lane’s sampled band. Red marks the signal-side encoding limit. Confirming a source selects all lanes in that image.",
                )}
              </p>
              {alignedSizes && (
                <label className="real-checkbox">
                  <input
                    type="checkbox"
                    checked={common}
                    onChange={(e) => setSame(e.target.checked)}
                  />
                  {t(
                    "图像已对齐，临时按当前图的相同坐标比较",
                    "Images are aligned: compare at the current image’s coordinates",
                  )}
                </label>
              )}
              {common && (
                <p>
                  {t(
                    "临时比较使用当前图的条带与背景位置。关闭此选项可按各图已保存的区域确认来源。",
                    "Comparison uses this image’s band and background positions. Turn it off to confirm a source using its saved regions.",
                  )}
                </p>
              )}
              <div className="wb-exposures">
                {peers.map((peer) => (
                  <ExposureCard
                    key={peer.id}
                    {...props}
                    image={peer}
                    regions={common ? image.regions : peer.regions}
                    common={common}
                  />
                ))}
              </div>
            </>
          )}
          {region && (
            <>
              <h4>
                {t("泳道强度曲线", "Lane intensity profile")} · {lane} ·{" "}
                {project.laneLabels[lane - 1]}
              </h4>
              {profile.length ? (
                <>
                  <LaneProfileChart points={profile} max={raster.max} />
                  <button
                    className="real-button"
                    type="button"
                    disabled={props.disabled}
                    onClick={() =>
                      props.onSave(
                        new Blob(
                          [
                            "\ufeff" +
                              profileCsv(
                                image,
                                region,
                                profile,
                                project.backgroundCorrection,
                              ),
                          ],
                          { type: "text/csv;charset=utf-8" },
                        ),
                        "WB-" + image.id + "-lane-" + lane + "-profile.csv",
                      )
                    }
                  >
                    {t("导出泳道曲线 CSV", "Export lane profile CSV")}
                  </button>
                </>
              ) : (
                <p>
                  {t(
                    "请检查条带及背景区域的边界和重叠。",
                    "Check band and background bounds and overlap.",
                  )}
                </p>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
