import { useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { wellName } from '../core/plate';
import { downloadCsv } from '../core/export';
import {
  cqColor,
  plateReadingRows,
  sharedCqRange,
  type PlateGrid,
  type PlateReading,
} from './plate-readings';

interface Props {
  plates: PlateGrid[];
  onToggle: (plate: string, well: string) => void;
}
const GENE_COLORS = ['#0e7c66', '#2563eb', '#b45309', '#7c3aed', '#be185d', '#0e7490', '#4d7c0f', '#b91c1c'];

export default function PlateView({ plates, onToggle }: Props) {
  const { t } = useI18n();
  const [heat, setHeat] = useState(false),
    [selected, setSelected] = useState('');
  const genes = useMemo(
    () =>
      [
        ...new Set(plates.flatMap((p) => [...p.cells.values()].flat().map((c) => c.target)).filter(Boolean)),
      ].sort(),
    [plates],
  );
  const target = genes.includes(selected) ? selected : (genes[0] ?? '');
  const range = useMemo(() => sharedCqRange(plates, target), [plates, target]);
  const showHeadings = plates.some((p) => p.name) || plates.length > 1;
  const nd = t('未检出或缺少 Cq');
  const status = (c: PlateReading) =>
    [c.isNtc && 'NTC', c.excluded && t('已剔除'), c.flags.length > 0 && 'QC'].filter(Boolean).join(' · ');
  const desc = (c: PlateReading) =>
    [c.sample, c.target, Number.isFinite(c.cq) ? 'Cq ' + c.cq : nd, status(c), ...c.flags.map((f) => t(f))]
      .filter(Boolean)
      .join(' · ');
  function exportPlate() {
    const header = [
      '板号',
      '孔位',
      '输入行 ID',
      '样本',
      '目标基因',
      '原始 Cq',
      '有数值 (1/0)',
      '已剔除 (1/0)',
      'NTC (1/0)',
      'QC 标记 (1/0)',
    ].map((h) => t(h));
    downloadCsv(
      [header, ...plateReadingRows(plates, target)],
      'well-cq-' + target.replace(/[^\p{L}\p{N}._-]/gu, '_').slice(0, 80) + '.csv',
    );
  }
  return (
    <div>
      <div className="plate-tools">
        <button type="button" aria-pressed={!heat} onClick={() => setHeat(false)}>
          {t('孔位与靶标')}
        </button>
        <button type="button" aria-pressed={heat} disabled={!genes.length} onClick={() => setHeat(true)}>
          {t('原始 Cq 热图')}
        </button>
        {heat && (
          <>
            <label>
              {t('热图靶标')}{' '}
              <select value={target} onChange={(e) => setSelected(e.target.value)}>
                {genes.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <button type="button" onClick={exportPlate}>
              {t('导出当前靶标逐孔 CSV')}
            </button>
          </>
        )}
      </div>
      {heat ? (
        <div className="plate-cq-scale">
          <span>{t('各板共用色阶，纳入该靶标全部有数值的原始记录。')}</span>
          {range ? (
            <span>
              {range[0]}{' '}
              <i style={{ background: range[0] === range[1] ? cqColor(range[0], range) : undefined }} />{' '}
              {range[1]} Cq
            </span>
          ) : (
            <span>{t('该靶标无数值 Cq')}</span>
          )}
        </div>
      ) : (
        <p className="hint">{t('点击孔位可剔除或恢复该孔所有靶标记录。')}</p>
      )}
      {plates.map((plate) => (
        <div key={plate.name} style={plates.length > 1 ? { marginBottom: 22 } : undefined}>
          {showHeadings && (
            <div className="plate-name">
              {plate.name || t('未命名板')} ·{' '}
              {plate.layout.kind === 'custom' ? t('自定义') : plate.layout.kind}
              {t('孔 ·')}{' '}
              {
                [...plate.cells.values()].filter((values) =>
                  values.some((c) => (heat ? c.target === target : !c.excluded)),
                ).length
              }{' '}
              {heat ? t('个孔有该靶标记录') : t('孔纳入')}
            </div>
          )}
          <div className="plate-wrap">
            <table
              className={'plate' + (heat ? ' cq-plate' : '')}
              aria-label={(heat ? t('原始 Cq 热图') : t('孔位与靶标')) + ' ' + plate.name}
            >
              <thead>
                <tr>
                  <th></th>
                  {plate.layout.colLabels.map((col) => (
                    <th key={col} scope="col">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {plate.layout.rowLabels.map((row, ri) => (
                  <tr key={row}>
                    <th scope="row">{row}</th>
                    {plate.layout.colLabels.map((col, ci) => {
                      const well = wellName(ri, ci),
                        all = plate.cells.get(well) ?? [],
                        values = heat ? all.filter((c) => c.target === target) : all;
                      if (!values.length) {
                        const label = heat && all.length ? t('本孔无该靶标') : t('空孔');
                        return (
                          <td key={col} className="well empty" title={well + ' · ' + label}>
                            <span className="wellname">{well}</span>
                            {heat && all.length ? '—' : ''}
                          </td>
                        );
                      }
                      const note = [plate.name, well, ...values.map(desc)].filter(Boolean).join('\n');
                      if (heat)
                        return (
                          <td
                            key={col}
                            className="well heat-cell"
                            title={note}
                            tabIndex={0}
                            aria-label={note}
                          >
                            <span className="wellname">{well}</span>
                            {values.map((c) => {
                              const numeric = Number.isFinite(c.cq),
                                bg = numeric && range ? cqColor(c.cq, range) : undefined;
                              const fraction =
                                range && range[1] !== range[0]
                                  ? (c.cq - range[0]) / (range[1] - range[0])
                                  : 0.5;
                              return (
                                <span
                                  className={'cq-reading' + (!numeric ? ' no-cq' : '')}
                                  key={c.id}
                                  style={{
                                    backgroundColor: bg,
                                    color: bg && fraction < 0.34 ? 'white' : undefined,
                                  }}
                                >
                                  <span>{numeric ? String(c.cq) : nd}</span>
                                  {status(c) && <small>{status(c)}</small>}
                                </span>
                              );
                            })}
                          </td>
                        );
                      const cls = [
                        'well',
                        values.every((c) => c.excluded) ? 'excluded' : '',
                        values.some((c) => c.flags.length && !c.excluded) ? 'flagged' : '',
                        values.every((c) => c.isNtc && !c.excluded) ? 'ntc' : '',
                      ].join(' ');
                      return (
                        <td
                          key={col}
                          className={cls}
                          title={note}
                          onClick={() => onToggle(plate.name, well)}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onToggle(plate.name, well);
                            }
                          }}
                        >
                          <span className="wellname">{well}</span>
                          {values.map((c) => (
                            <span
                              className={'plate-gene' + (c.excluded ? ' gene-excluded' : '')}
                              key={c.id}
                              style={{
                                color: c.isNtc
                                  ? '#526570'
                                  : GENE_COLORS[genes.indexOf(c.target) % GENE_COLORS.length],
                              }}
                            >
                              {c.isNtc ? 'NTC' : c.sample.slice(0, 6)}
                              {values.length > 1 ? ' · ' + c.target : ''}
                            </span>
                          ))}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <div className="legend">
        {heat ? (
          <>
            <span>{t('热图为只读。每个数字对应一条输入记录。')}</span>
            <span>NTC · {t('无模板对照')}</span>
            <span>QC · {t('质量提示')}</span>
          </>
        ) : (
          <>
            <span>
              <span className="chip" style={{ background: '#f3f4f6' }}></span>
              {t('空孔')}
            </span>
            <span>
              <span className="chip" style={{ background: '#9fb3ba' }}></span>
              {t('NTC 无模板对照')}
            </span>
            <span>
              <span className="chip" style={{ border: '2px solid var(--warning)' }}></span>
              {t('QC 标记')}
            </span>
            <span>
              <span className="chip" style={{ background: '#e5e7eb' }}></span>
              {t('已剔除（点击切换）')}
            </span>
            {genes.map((g, i) => (
              <span key={g}>
                <span className="chip" style={{ background: GENE_COLORS[i % GENE_COLORS.length] }}></span>
                {g}
              </span>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
