import React, { useState } from 'react';
import { BarChart3, Table2, TrendingUp } from 'lucide-react';
import { LineComputedMetrics, ProductionLine } from '../types/ie';

interface BottomAnalysisProps {
  line: ProductionLine;
  metrics: LineComputedMetrics;
  selectedStationId: string;
  onSelectStation: (stationId: string) => void;
}

export const BottomAnalysis: React.FC<BottomAnalysisProps> = ({
  line,
  metrics,
  selectedStationId,
  onSelectStation,
}) => {
  const [hoveredStationId, setHoveredStationId] = useState<string | null>(null);
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);

  const maxBarValue = Math.max(
    metrics.taktTime * 1.25,
    ...metrics.stationMetrics.map((s) => s.effectiveCT * 1.15),
    30
  );

  const hoveredStation = metrics.stationMetrics.find(
    (s) => s.stationId === hoveredStationId
  );

  // Trend chart scales
  const trend = line.trendHistory;
  const chartW = 460;
  const chartH = 175;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const lobMin = Math.max(50, Math.floor((Math.min(...trend.map((t) => t.lobPercent), 70) - 5) / 5) * 5);
  const lobMax = Math.min(100, Math.ceil((Math.max(...trend.map((t) => t.lobPercent), 90) + 3) / 5) * 5);
  const getTrendX = (idx: number) =>
    trend.length <= 1 ? padL + innerW / 2 : padL + (idx / (trend.length - 1)) * innerW;
  const getLobY = (val: number) =>
    padT + innerH - ((val - lobMin) / Math.max(1, lobMax - lobMin)) * innerH;

  const lobPath = trend
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getTrendX(i)} ${getLobY(pt.lobPercent)}`)
    .join(' ');
  const targetLobY = getLobY(Math.min(lobMax, Math.max(lobMin, line.targetLobPercent)));

  return (
    <section className="space-y-3" aria-label="Yamazumi, performance trend, and station comparison">
      {/* Row: Yamazumi (wide) + Line Performance Trend */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* 1. Yamazumi Chart */}
        <div className="xl:col-span-7 bg-white rounded-lg border border-slate-200 p-4 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[#0F766E]" />
                Yamazumi & Bottleneck Analysis
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Stacked operation effective CT vs Takt Time ({metrics.taktTime.toFixed(1)}s). Click any bar to inspect.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0F766E]" /> Within Takt
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#B91C1C]" /> Over Takt
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs idle-hatch border border-slate-200" /> Idle
              </span>
            </div>
          </div>

          {/* Summary strip matching screenshot */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-md bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[10px] font-medium text-slate-500">LOB Efficiency</p>
              <p className="text-base font-bold font-mono tabular-nums text-[#0F766E]">
                {metrics.lobEfficiency.toFixed(1)}%
              </p>
            </div>
            <div className="rounded-md bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[10px] font-medium text-slate-500">Balance Loss</p>
              <p className="text-base font-bold font-mono tabular-nums text-[#B91C1C]">
                {metrics.balanceLoss.toFixed(1)}%
              </p>
            </div>
            <div className="rounded-md bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[10px] font-medium text-slate-500">Total Idle Time</p>
              <p className="text-base font-bold font-mono tabular-nums text-slate-800">
                {metrics.totalIdleTime.toFixed(1)}s <span className="text-[10px] font-normal text-slate-500">/ unit</span>
              </p>
            </div>
          </div>

          {/* Stacked Yamazumi Bars */}
          <div className="relative mt-5 flex-1 min-h-[210px] flex flex-col justify-end pt-6">
            {/* Dashed Takt Time Line */}
            <div
              className="absolute left-0 right-0 border-t-2 border-dashed border-[#B91C1C]/80 z-10 pointer-events-none flex justify-end"
              style={{
                bottom: `${38 + (metrics.taktTime / maxBarValue) * 155}px`,
              }}
            >
              <span className="-mt-4 mr-1 px-1.5 py-0.5 rounded bg-white text-[10px] font-mono font-bold text-[#B91C1C] tabular-nums shadow-xs border border-red-100">
                Takt {metrics.taktTime.toFixed(1)}s
              </span>
            </div>

            <div className="flex items-end justify-around gap-2 sm:gap-4 h-[155px] border-b border-slate-200 px-2">
              {metrics.stationMetrics.map((sm) => {
                const isBn = sm.status === 'bottleneck';
                const isSelected = selectedStationId === sm.stationId;
                const totalHeightPx = Math.min(155, (sm.effectiveCT / maxBarValue) * 155);
                const taktHeightPx = Math.min(155, (metrics.taktTime / maxBarValue) * 155);
                const idleHeightPx = Math.max(0, taktHeightPx - totalHeightPx);

                return (
                  <button
                    key={sm.stationId}
                    type="button"
                    onClick={() => onSelectStation(sm.stationId)}
                    onMouseEnter={() => setHoveredStationId(sm.stationId)}
                    onMouseLeave={() => setHoveredStationId(null)}
                    className={`flex-1 max-w-[92px] h-full flex flex-col justify-end items-center group relative focus:outline-none`}
                  >
                    {/* Value label above bar */}
                    <span
                      className={`text-[10px] font-mono font-bold tabular-nums mb-1 whitespace-nowrap ${
                        isBn ? 'text-[#B91C1C]' : 'text-slate-700'
                      }`}
                    >
                      {sm.effectiveCT.toFixed(1)}s
                      {!isBn && sm.idleTime > 0 && (
                        <span className="hidden sm:inline font-normal text-slate-400">
                          {' '}({sm.idleTime.toFixed(0)}s)
                        </span>
                      )}
                    </span>

                    {/* Idle Hatched Headroom up to Takt */}
                    {idleHeightPx > 2 && (
                      <div
                        className="w-full rounded-t-xs idle-hatch border border-b-0 border-slate-200/80"
                        style={{ height: `${idleHeightPx}px` }}
                      />
                    )}

                    {/* Stacked Operation Segments */}
                    <div
                      className={`w-full flex flex-col-reverse overflow-hidden transition-all ${
                        idleHeightPx <= 2 ? 'rounded-t-xs' : ''
                      } ${isSelected ? 'ring-2 ring-blue-600 ring-offset-1' : 'group-hover:brightness-105'}`}
                      style={{ height: `${Math.max(6, totalHeightPx)}px` }}
                    >
                      {sm.operationBreakdown.map((op, opIdx) => {
                        const segPct =
                          sm.effectiveCT > 0
                            ? (op.effectiveCT / sm.effectiveCT) * 100
                            : 100;
                        const bgColor = isBn
                          ? opIdx % 2 === 0
                            ? '#991B1B'
                            : '#DC2626'
                          : sm.status === 'warning'
                          ? opIdx % 2 === 0
                            ? '#B45309'
                            : '#D97706'
                          : opIdx % 2 === 0
                          ? '#0F766E'
                          : '#14B8A6';
                        return (
                          <div
                            key={op.opId}
                            style={{ height: `${segPct}%`, backgroundColor: bgColor }}
                            className="w-full border-t border-white/25 first:border-t-0"
                            title={`${op.opCode}: ${op.effectiveCT.toFixed(1)}s`}
                          />
                        );
                      })}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* X-axis Station Labels + Operator Count */}
            <div className="flex items-start justify-around gap-2 sm:gap-4 h-[38px] px-2 pt-1.5">
              {metrics.stationMetrics.map((sm) => {
                const isSelected = selectedStationId === sm.stationId;
                return (
                  <div
                    key={sm.stationId}
                    className="flex-1 max-w-[92px] text-center leading-tight"
                  >
                    <p
                      className={`text-[11px] font-mono font-bold ${
                        isSelected ? 'text-blue-700' : 'text-slate-800'
                      }`}
                    >
                      {sm.code}
                    </p>
                    <p className="text-[10px] font-mono text-slate-400 tabular-nums">
                      {sm.operatorCount} op{sm.operatorCount > 1 ? 's' : ''}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Hover Breakdown Bar */}
            {hoveredStation && (
              <div className="mt-1 px-3 py-1.5 rounded bg-slate-900 text-white text-[11px] flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  {hoveredStation.code}: {hoveredStation.name}
                </span>
                <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[10px] text-slate-200">
                  {hoveredStation.operationBreakdown.map((op) => (
                    <span key={op.opId}>
                      {op.opCode}: {op.effectiveCT.toFixed(1)}s
                      {op.divisorUsed > 1 ? ` (÷${op.divisorUsed})` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 2. Line Performance Trend Chart */}
        <div className="xl:col-span-5 bg-white rounded-lg border border-slate-200 p-4 flex flex-col">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-blue-700" />
                Line Performance Trend
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Historical LOB (%) vs {line.targetLobPercent.toFixed(0)}% benchmark (demo trend)
              </p>
            </div>
            <span className="text-[11px] font-mono font-semibold text-blue-700 tabular-nums">
              {trend[trend.length - 1]?.outputPerHour ?? metrics.theoreticalHourlyCapacity} pcs/h
            </span>
          </div>

          <div className="mt-3 flex-1 flex items-center">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto overflow-visible">
              {/* Horizontal Grid Lines */}
              {[lobMin, Math.round((lobMin + lobMax) / 2), lobMax].map((tick) => {
                const y = getLobY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[9px] font-mono"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {/* Target Benchmark Line */}
              <line
                x1={padL}
                y1={targetLobY}
                x2={chartW - padR}
                y2={targetLobY}
                stroke="#0F766E"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <text
                x={chartW - padR}
                y={targetLobY - 4}
                textAnchor="end"
                className="fill-[#0F766E] text-[9px] font-mono font-semibold"
              >
                Target {line.targetLobPercent}%
              </text>

              {/* Soft Area */}
              {trend.length > 1 && (
                <path
                  d={`${lobPath} L ${getTrendX(trend.length - 1)} ${padT + innerH} L ${getTrendX(0)} ${padT + innerH} Z`}
                  fill="rgba(29, 78, 216, 0.08)"
                />
              )}

              {/* LOB Line */}
              <path
                d={lobPath}
                fill="none"
                stroke="#1D4ED8"
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Points */}
              {trend.map((pt, i) => {
                const cx = getTrendX(i);
                const cy = getLobY(pt.lobPercent);
                const hovered = hoveredTrendIdx === i;
                return (
                  <g
                    key={pt.label}
                    onMouseEnter={() => setHoveredTrendIdx(i)}
                    onMouseLeave={() => setHoveredTrendIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle cx={cx} cy={cy} r={12} fill="transparent" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={hovered ? 5 : 3.5}
                      fill={hovered ? '#0F766E' : '#1D4ED8'}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <text
                      x={cx}
                      y={chartH - 8}
                      textAnchor="middle"
                      className="fill-slate-500 text-[9px] font-mono"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Interactive Detail Readout */}
          <div className="mt-2 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
            {hoveredTrendIdx !== null && trend[hoveredTrendIdx] ? (
              <>
                <span className="font-semibold text-slate-900">
                  {trend[hoveredTrendIdx].label}
                </span>
                <span>LOB: {trend[hoveredTrendIdx].lobPercent.toFixed(1)}%</span>
                <span>BN: {trend[hoveredTrendIdx].bottleneckCT.toFixed(1)}s</span>
                <span>Out: {trend[hoveredTrendIdx].outputPerHour} pcs/h</span>
              </>
            ) : (
              <>
                <span>Hover points for shift details</span>
                <span className="text-[#0F766E] font-semibold">
                  Current: {metrics.lobEfficiency.toFixed(1)}% LOB
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. Station Comparison Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Table2 className="w-4 h-4 text-slate-600" />
            Station Comparison Table
          </h3>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums">
            {metrics.stationMetrics.length} stations · {metrics.totalOperators} operators · {metrics.totalMachines} machines
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Station</th>
                <th className="py-2.5 px-3 text-right">Ops</th>
                <th className="py-2.5 px-3 text-right">Machines</th>
                <th className="py-2.5 px-3 text-right">Work Content</th>
                <th className="py-2.5 px-3 text-right">Effective CT</th>
                <th className="py-2.5 px-3 text-right">vs Takt ({metrics.taktTime.toFixed(1)}s)</th>
                <th className="py-2.5 px-3 text-right">Workload</th>
                <th className="py-2.5 px-3 text-right">Manpower Util</th>
                <th className="py-2.5 px-3 text-right">WIP</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {metrics.stationMetrics.map((sm) => {
                const raw = line.stations.find((s) => s.id === sm.stationId)!;
                const isSelected = selectedStationId === sm.stationId;
                return (
                  <tr
                    key={sm.stationId}
                    onClick={() => onSelectStation(sm.stationId)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      <span className="font-mono text-slate-500 mr-1.5">{sm.code}</span>
                      {sm.name}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                      {sm.operatorCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                      {sm.machineCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {sm.workContent.toFixed(1)}s
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                        sm.status === 'bottleneck'
                          ? 'text-[#B91C1C]'
                          : sm.status === 'warning'
                          ? 'text-amber-700'
                          : 'text-[#0F766E]'
                      }`}
                    >
                      {sm.effectiveCT.toFixed(1)}s
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums ${
                        sm.taktVariance > 0 ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                      }`}
                    >
                      {sm.taktVariance > 0
                        ? `+${sm.taktVariance.toFixed(1)}s`
                        : `${sm.taktVariance.toFixed(1)}s`}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                      {sm.workloadPercent.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {sm.manpowerUtilizationPercent.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {raw.wipBufferCount}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold ${
                          sm.status === 'bottleneck'
                            ? 'text-[#B91C1C]'
                            : sm.status === 'warning'
                            ? 'text-amber-700'
                            : sm.status === 'underutilized'
                            ? 'text-blue-700'
                            : 'text-[#0F766E]'
                        }`}
                      >
                        {sm.status === 'bottleneck'
                          ? 'Bottleneck'
                          : sm.status === 'warning'
                          ? 'Warning'
                          : sm.status === 'underutilized'
                          ? 'Underutilized'
                          : 'Normal'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
