import React, { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { ProductionLine, Vendor } from '../types/ie';
import { calculateLineMetrics } from '../utils/ieCalculations';

interface BalanceChartsViewProps {
  vendors: Vendor[];
  lines: ProductionLine[];
  defaultLineId: string;
  onOpenSimulation: (lineId: string) => void;
}

export const BalanceChartsView: React.FC<BalanceChartsViewProps> = ({
  vendors,
  lines,
  defaultLineId,
  onOpenSimulation,
}) => {
  const [lineAId, setLineAId] = useState(defaultLineId);
  const [lineBId, setLineBId] = useState(
    lines.find((l) => l.id !== defaultLineId)?.id || defaultLineId
  );

  const lineA = lines.find((l) => l.id === lineAId) || lines[0];
  const lineB = lines.find((l) => l.id === lineBId) || lines[1] || lines[0];

  const metricsA = useMemo(() => calculateLineMetrics(lineA), [lineA]);
  const metricsB = useMemo(() => calculateLineMetrics(lineB), [lineB]);

  const formatLineLabel = (l: ProductionLine) => {
    const v = vendors.find((ven) => ven.id === l.vendorId);
    return `${v?.code || ''} · ${l.code}`;
  };

  // Sensitivity analysis for Line A across Takt values
  const sensitivityRows = useMemo(() => {
    return [18, 20, 22, 24, 26, 28, 30].map((takt) => {
      const targetOutput = Math.round(lineA.availableWorkingTime / takt);
      const minOpsTheoretical = Math.ceil(metricsA.totalWorkContent / takt);
      const lobAtCurrentOps =
        metricsA.totalOperators > 0
          ? (metricsA.totalWorkContent / (metricsA.totalOperators * takt)) * 100
          : 0;
      const overloadedStations = metricsA.stationMetrics.filter(
        (s) => s.effectiveCT > takt + 0.05
      ).length;
      return {
        takt,
        targetOutput,
        minOpsTheoretical,
        lobAtCurrentOps: Math.round(lobAtCurrentOps * 10) / 10,
        overloadedStations,
      };
    });
  }, [lineA.availableWorkingTime, metricsA]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[#0F766E]" />
          Biểu đồ cân bằng (Yamazumi Comparison Studio)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          So sánh trực quan cấu trúc Cycle Time và độ cân bằng giữa hai chuyền sản xuất bất kỳ trên toàn bộ 7 Vendor.
        </p>
      </div>

      {/* Side-by-Side Yamazumi Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <YamazumiCompareCard
          title="Line A"
          line={lineA}
          metrics={metricsA}
          lines={lines}
          formatLabel={formatLineLabel}
          onChangeLine={setLineAId}
          onOpenSimulation={() => onOpenSimulation(lineA.id)}
        />
        <YamazumiCompareCard
          title="Line B"
          line={lineB}
          metrics={metricsB}
          lines={lines}
          formatLabel={formatLineLabel}
          onChangeLine={setLineBId}
          onOpenSimulation={() => onOpenSimulation(lineB.id)}
        />
      </div>

      {/* Takt Time Sensitivity Matrix for Line A */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            Phân tích độ nhạy Takt Time — {formatLineLabel(lineA)}
          </h3>
          <p className="text-[11px] text-slate-500">
            Ước tính số công nhân lý thuyết, hiệu suất LOB và số trạm nghẽn khi thay đổi mục tiêu Takt Time (với Work Content = {metricsA.totalWorkContent.toFixed(1)}s).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Takt Time (s)</th>
                <th className="py-2.5 px-3 text-right">Sản lượng mục tiêu/ngày</th>
                <th className="py-2.5 px-3 text-right">Nhân công tối thiểu (lý thuyết)</th>
                <th className="py-2.5 px-3 text-right">LOB ở {metricsA.totalOperators} op hiện tại</th>
                <th className="py-2.5 px-4 text-right">Số trạm vượt Takt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {sensitivityRows.map((row) => {
                const isCurrent = Math.abs(row.takt - metricsA.taktTime) <= 0.6;
                return (
                  <tr
                    key={row.takt}
                    className={isCurrent ? 'bg-teal-50/70 font-semibold' : 'hover:bg-slate-50'}
                  >
                    <td className="py-2 px-4 text-slate-900">
                      {row.takt.toFixed(1)}s {isCurrent && <span className="text-[10px] font-sans text-[#0F766E] ml-1">(hiện tại)</span>}
                    </td>
                    <td className="py-2 px-3 text-right">{row.targetOutput} pcs</td>
                    <td className="py-2 px-3 text-right">{row.minOpsTheoretical} ops</td>
                    <td
                      className={`py-2 px-3 text-right ${
                        row.lobAtCurrentOps > 100
                          ? 'text-[#B91C1C] font-bold'
                          : row.lobAtCurrentOps >= 85
                          ? 'text-[#0F766E] font-bold'
                          : 'text-slate-700'
                      }`}
                    >
                      {row.lobAtCurrentOps.toFixed(1)}%
                    </td>
                    <td
                      className={`py-2 px-4 text-right font-bold ${
                        row.overloadedStations > 0 ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                      }`}
                    >
                      {row.overloadedStations}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const YamazumiCompareCard: React.FC<{
  title: string;
  line: ProductionLine;
  metrics: ReturnType<typeof calculateLineMetrics>;
  lines: ProductionLine[];
  formatLabel: (l: ProductionLine) => string;
  onChangeLine: (id: string) => void;
  onOpenSimulation: () => void;
}> = ({ title, line, metrics, lines, formatLabel, onChangeLine, onOpenSimulation }) => {
  const maxVal = Math.max(
    metrics.taktTime * 1.25,
    ...metrics.stationMetrics.map((s) => s.effectiveCT * 1.15),
    30
  );
  const taktPx = (metrics.taktTime / maxVal) * 160;

  return (
    <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold text-slate-500 uppercase">{title}</span>
          <select
            value={line.id}
            onChange={(e) => onChangeLine(e.target.value)}
            className="text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 max-w-[240px] truncate"
          >
            {lines.map((l) => (
              <option key={l.id} value={l.id}>
                {formatLabel(l)}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={onOpenSimulation}
          className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
        >
          Mở mô phỏng →
        </button>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-4 gap-2 text-[11px]">
        <div className="bg-slate-50 rounded p-2 border border-slate-100">
          <p className="text-slate-500">LOB %</p>
          <p className="font-mono font-bold text-sm text-[#0F766E] tabular-nums">
            {metrics.lobEfficiency.toFixed(1)}%
          </p>
        </div>
        <div className="bg-slate-50 rounded p-2 border border-slate-100">
          <p className="text-slate-500">Takt</p>
          <p className="font-mono font-bold text-sm text-slate-900 tabular-nums">
            {metrics.taktTime.toFixed(1)}s
          </p>
        </div>
        <div className="bg-slate-50 rounded p-2 border border-slate-100">
          <p className="text-slate-500">Nghẽn CT</p>
          <p className="font-mono font-bold text-sm text-[#B91C1C] tabular-nums">
            {metrics.bottleneckCT.toFixed(1)}s
          </p>
        </div>
        <div className="bg-slate-50 rounded p-2 border border-slate-100">
          <p className="text-slate-500">Ops</p>
          <p className="font-mono font-bold text-sm text-slate-900 tabular-nums">
            {metrics.totalOperators}p
          </p>
        </div>
      </div>

      {/* Yamazumi Bars */}
      <div className="relative h-48 border-b border-slate-200 px-2 pt-6 flex items-end justify-around gap-3">
        <div
          className="absolute left-0 right-0 border-t-2 border-dashed border-[#B91C1C]/85 pointer-events-none flex justify-end"
          style={{ bottom: `${taktPx}px` }}
        >
          <span className="-mt-4 px-1 bg-white text-[10px] font-mono font-bold text-[#B91C1C]">
            Takt {metrics.taktTime.toFixed(1)}s
          </span>
        </div>

        {metrics.stationMetrics.map((sm) => {
          const isBn = sm.status === 'bottleneck';
          const hPx = Math.max(8, Math.min(160, (sm.effectiveCT / maxVal) * 160));
          const idlePx = Math.max(0, taktPx - hPx);
          return (
            <div key={sm.stationId} className="flex-1 flex flex-col items-center justify-end h-full">
              <span
                className={`text-[10px] font-mono font-bold tabular-nums mb-1 ${
                  isBn ? 'text-[#B91C1C]' : 'text-slate-700'
                }`}
              >
                {sm.effectiveCT.toFixed(1)}s
              </span>
              {idlePx > 2 && (
                <div
                  className="w-full max-w-[56px] idle-hatch border border-b-0 border-slate-200 rounded-t-xs"
                  style={{ height: `${idlePx}px` }}
                />
              )}
              <div
                className={`w-full max-w-[56px] flex flex-col-reverse overflow-hidden ${
                  idlePx <= 2 ? 'rounded-t-xs' : ''
                }`}
                style={{ height: `${hPx}px` }}
              >
                {sm.operationBreakdown.map((op, i) => (
                  <div
                    key={op.opId}
                    className="w-full border-t border-white/25 first:border-t-0"
                    style={{
                      height: `${sm.effectiveCT > 0 ? (op.effectiveCT / sm.effectiveCT) * 100 : 100}%`,
                      backgroundColor: isBn
                        ? i % 2 === 0 ? '#991B1B' : '#DC2626'
                        : i % 2 === 0 ? '#0F766E' : '#14B8A6',
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-around px-2">
        {metrics.stationMetrics.map((sm) => (
          <div key={sm.stationId} className="flex-1 text-center text-[10px] font-mono">
            <p className="font-bold text-slate-800">{sm.code}</p>
            <p className="text-slate-400">{sm.operatorCount} op</p>
          </div>
        ))}
      </div>
    </div>
  );
};
