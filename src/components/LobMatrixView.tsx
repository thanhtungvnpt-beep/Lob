import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import {
  LineComputedMetrics,
  ProductionLine,
  Vendor,
} from '../types/ie';
import { aggregateAutomationStats, calculateLineMetrics } from '../utils/ieCalculations';

export type LobHealthStatus = 'balanced' | 'warning' | 'unbalanced';

export function classifyLineLob(metrics: LineComputedMetrics): LobHealthStatus {
  if (metrics.lobEfficiency >= 80 && (!metrics.bottleneckStation || metrics.bottleneckStation.taktVariance <= 2.6)) {
    return 'balanced';
  }
  if (metrics.lobEfficiency < 74 || (metrics.bottleneckStation && metrics.bottleneckStation.taktVariance >= 4.0)) {
    return 'unbalanced';
  }
  return 'warning';
}

interface LobMatrixViewProps {
  vendors: Vendor[];
  lines: ProductionLine[];
  selectedVendorId: string;
  selectedLineId: string;
  onSelectLine: (lineId: string) => void;
  onOpenSimulation: (lineId: string) => void;
  onOpenOptimization: (lineId: string) => void;
  onOpenOverview: () => void;
}

const ACCENT_CYCLE = [
  '#0F766E',
  '#1D4ED8',
  '#4F46E5',
  '#0284C7',
  '#0D9488',
  '#B45309',
  '#7C3AED',
];

export const LobMatrixView: React.FC<LobMatrixViewProps> = ({
  vendors,
  lines,
  selectedVendorId,
  selectedLineId,
  onSelectLine,
  onOpenSimulation,
  onOpenOptimization,
  onOpenOverview,
}) => {
  const [vendorTabFilter, setVendorTabFilter] = useState<'ALL' | string>('ALL');

  const lineMetricMap = useMemo(() => {
    const map = new Map<string, { metrics: LineComputedMetrics; health: LobHealthStatus }>();
    for (const l of lines) {
      const m = calculateLineMetrics(l);
      map.set(l.id, { metrics: m, health: classifyLineLob(m) });
    }
    return map;
  }, [lines]);

  // Global KPI stats across all 70 lines
  const globalStats = useMemo(() => {
    const total = lines.length;
    let balanced = 0;
    let warning = 0;
    let unbalanced = 0;
    let lobSum = 0;
    for (const l of lines) {
      const entry = lineMetricMap.get(l.id)!;
      lobSum += entry.metrics.lobEfficiency;
      if (entry.health === 'balanced') balanced += 1;
      else if (entry.health === 'warning') warning += 1;
      else unbalanced += 1;
    }
    const allMetrics = lines.map((l) => lineMetricMap.get(l.id)!.metrics);
    const autoSummary = aggregateAutomationStats(allMetrics);
    return {
      total,
      balanced,
      warning,
      unbalanced,
      avgLob: total > 0 ? lobSum / total : 0,
      balancedPct: total > 0 ? (balanced / total) * 100 : 0,
      warningPct: total > 0 ? (warning / total) * 100 : 0,
      unbalancedPct: total > 0 ? (unbalanced / total) * 100 : 0,
      autoSummary,
    };
  }, [lines, lineMetricMap]);

  const activeLine = lines.find((l) => l.id === selectedLineId) || lines[0];
  const activeEntry = activeLine ? lineMetricMap.get(activeLine.id) : null;
  const activeVendorId = activeLine?.vendorId || selectedVendorId;

  const visibleVendors =
    vendorTabFilter === 'ALL'
      ? vendors
      : vendors.filter((v) => v.id === vendorTabFilter);

  const vendorLinesForRightDropdown = lines.filter(
    (l) => l.vendorId === activeVendorId
  );

  return (
    <div className="space-y-4">
      {/* 1. Top 5 Summary KPI Row across all 70 lines / 7 vendors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Total Lines */}
        <div className="bg-white rounded-lg border border-slate-200 px-4 py-3.5 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5 text-blue-700" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Tổng số Line</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 leading-tight">
              {globalStats.total}
            </p>
            <p className="text-[11px] text-slate-500">({vendors.length} Vendor)</p>
          </div>
        </div>

        {/* Balanced */}
        <div className="bg-white rounded-lg border border-slate-200 px-4 py-3.5 flex flex-col justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-[#0F766E] shrink-0" />
            <div>
              <p className="text-[11px] font-medium text-slate-500">Line cân bằng</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">
                {globalStats.balanced}{' '}
                <span className="text-xs font-semibold text-[#0F766E]">
                  ({globalStats.balancedPct.toFixed(1)}%)
                </span>
              </p>
            </div>
          </div>
          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#0F766E] rounded-full"
              style={{ width: `${globalStats.balancedPct}%` }}
            />
          </div>
        </div>

        {/* Unbalanced */}
        <div className="bg-white rounded-lg border border-slate-200 px-4 py-3.5 flex flex-col justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0" />
            <div>
              <p className="text-[11px] font-medium text-slate-500">Line mất cân bằng</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">
                {globalStats.unbalanced}{' '}
                <span className="text-xs font-semibold text-[#B91C1C]">
                  ({globalStats.unbalancedPct.toFixed(1)}%)
                </span>
              </p>
            </div>
          </div>
          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#B91C1C] rounded-full"
              style={{ width: `${globalStats.unbalancedPct}%` }}
            />
          </div>
        </div>

        {/* Needs Improvement */}
        <div className="bg-white rounded-lg border border-slate-200 px-4 py-3.5 flex flex-col justify-between">
          <div className="flex items-center gap-2.5">
            <Wrench className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <p className="text-[11px] font-medium text-slate-500">Cần cải thiện</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight">
                {globalStats.warning}{' '}
                <span className="text-xs font-semibold text-amber-700">
                  ({globalStats.warningPct.toFixed(1)}%)
                </span>
              </p>
            </div>
          </div>
          <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500 rounded-full"
              style={{ width: `${globalStats.warningPct}%` }}
            />
          </div>
        </div>

        {/* Overall LOB Efficiency Radial */}
        <div className="bg-white rounded-lg border border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <RadialGauge
              value={globalStats.avgLob}
              size={54}
              strokeWidth={5.5}
              color={globalStats.avgLob >= 85 ? '#0F766E' : '#1D4ED8'}
            />
            <div>
              <p className="text-[11px] font-medium text-slate-500">LOB Efficiency</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 leading-tight">
                {globalStats.avgLob.toFixed(1)}%
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono font-semibold text-[#0F766E] whitespace-nowrap flex items-center gap-0.5">
            <TrendingUp className="w-3 h-3" /> +1.2%
          </span>
        </div>
      </div>

      {/* 2. Vendor Filter Tab Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setVendorTabFilter('ALL')}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
            vendorTabFilter === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          Tất cả ({lines.length} Line)
        </button>
        {vendors.map((v) => {
          const count = lines.filter((l) => l.vendorId === v.id).length;
          const active = vendorTabFilter === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                setVendorTabFilter(v.id);
                const first = lines.find((l) => l.vendorId === v.id);
                if (first) onSelectLine(first.id);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#0F766E] text-white border-[#0F766E]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {v.code} ({count} Line)
            </button>
          );
        })}
      </div>

      {/* 3. Main Content Split: 7-Vendor Matrix (Left) + Live Line Detail & Mini Yamazumi (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: 4x2 Vendor Cards Grid */}
        <div
          className={`xl:col-span-8 grid gap-3 ${
            visibleVendors.length === 1
              ? 'grid-cols-1'
              : 'grid-cols-1 md:grid-cols-2 2xl:grid-cols-4'
          }`}
        >
          {visibleVendors.map((vendor, vIdx) => {
            const vLines = lines.filter((l) => l.vendorId === vendor.id);
            const avgLob =
              vLines.length > 0
                ? vLines.reduce(
                    (sum, l) => sum + (lineMetricMap.get(l.id)?.metrics.lobEfficiency || 0),
                    0
                  ) / vLines.length
                : 0;
            const vMetrics = vLines.map((l) => lineMetricMap.get(l.id)!.metrics);
            const vAuto = aggregateAutomationStats(vMetrics);
            const accent = ACCENT_CYCLE[vIdx % ACCENT_CYCLE.length];
            const gaugeColor =
              avgLob >= 84 ? '#0F766E' : avgLob >= 77 ? '#D97706' : '#B91C1C';

            return (
              <div
                key={vendor.id}
                className="bg-white rounded-lg border border-slate-200 overflow-hidden flex flex-col"
              >
                {/* Card Header with Radial Gauge */}
                <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p
                      className="text-xs font-bold tracking-tight truncate"
                      style={{ color: accent }}
                    >
                      {vendor.code}
                    </p>
                    <p className="text-[10px] text-slate-500 font-medium">
                      {vLines.length} Line · {vendor.country}
                    </p>
                  </div>
                  <RadialGauge
                    value={avgLob}
                    size={42}
                    strokeWidth={4.5}
                    color={gaugeColor}
                    showLabel
                  />
                </div>

                {/* Crisp Inline Architectural Factory Strip */}
                <div className="px-3 pt-2 pb-1 bg-slate-50/70 border-b border-slate-100">
                  <svg viewBox="0 0 220 34" className="w-full h-8 rounded bg-white border border-slate-100">
                    <rect x="0" y="28" width="220" height="6" fill="#E2E8F0" />
                    <rect x="18" y="10" width="66" height="18" rx="1" fill="#CBD5E1" />
                    <rect x="24" y="14" width="12" height="5" fill="#F8FAFC" />
                    <rect x="40" y="14" width="12" height="5" fill="#F8FAFC" />
                    <rect x="56" y="14" width="12" height="5" fill="#F8FAFC" />
                    <rect x="86" y="6" width="84" height="22" rx="1" fill="#E2E8F0" stroke="#CBD5E1" />
                    <rect x="94" y="11" width="18" height="6" fill={accent} opacity="0.25" />
                    <rect x="118" y="11" width="18" height="6" fill={accent} opacity="0.25" />
                    <rect x="142" y="11" width="18" height="6" fill={accent} opacity="0.25" />
                    <rect x="174" y="14" width="28" height="14" rx="1" fill="#CBD5E1" />
                    <rect x="180" y="18" width="16" height="10" fill="#94A3B8" opacity="0.5" />
                  </svg>
                </div>

                {/* Vendor Automation Ratio Strip */}
                <div className="px-3 py-1.5 bg-white border-b border-slate-100 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                    <span className="font-sans font-semibold text-slate-600">Tự động hóa</span>
                    <span className="text-slate-700">
                      <strong className="text-blue-700">{vAuto.workContentAutoPercent}%</strong> A ·{' '}
                      <strong className="text-amber-700">{vAuto.workContentSemiPercent}%</strong> S ·{' '}
                      <strong className="text-slate-500">{vAuto.workContentManualPercent}%</strong> M
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full overflow-hidden bg-slate-200 flex" title={`${vAuto.autoCount} Auto / ${vAuto.semiAutoCount} Semi / ${vAuto.manualCount} Manual (${vAuto.totalStations} trạm)`}>
                    <div className="h-full bg-blue-700" style={{ width: `${vAuto.workContentAutoPercent}%` }} />
                    <div className="h-full bg-amber-500" style={{ width: `${vAuto.workContentSemiPercent}%` }} />
                    <div className="h-full bg-slate-400" style={{ width: `${vAuto.workContentManualPercent}%` }} />
                  </div>
                </div>

                {/* All 10 Lines Table */}
                <div className="flex-1 overflow-y-auto max-h-[260px]">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-100 text-[10px] text-slate-500 font-semibold">
                      <tr>
                        <th className="py-1.5 px-2.5">Line</th>
                        <th className="py-1.5 px-1.5 text-right">LOB</th>
                        <th className="py-1.5 px-2.5 text-right">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {vLines.map((l) => {
                        const entry = lineMetricMap.get(l.id)!;
                        const active = l.id === selectedLineId;
                        const lineCodeShort = `${vendor.code === 'HOJEONG VINA' ? 'HVN' : vendor.code.split(' ')[0]}-${l.code.replace('Line ', '')}`;
                        return (
                          <tr
                            key={l.id}
                            onClick={() => onSelectLine(l.id)}
                            className={`cursor-pointer transition-colors ${
                              active ? 'bg-blue-50' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-1.5 px-2.5 font-mono font-semibold text-slate-800 whitespace-nowrap">
                              {lineCodeShort}
                            </td>
                            <td className="py-1.5 px-1.5 text-right font-mono font-semibold tabular-nums text-slate-700">
                              {entry.metrics.lobEfficiency.toFixed(1)}%
                            </td>
                            <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                              <span
                                className={`font-semibold ${
                                  entry.health === 'balanced'
                                    ? 'text-[#0F766E]'
                                    : entry.health === 'warning'
                                    ? 'text-amber-700'
                                    : 'text-[#B91C1C]'
                                }`}
                              >
                                {entry.health === 'balanced'
                                  ? 'Tốt'
                                  : entry.health === 'warning'
                                  ? 'Cần cải thiện'
                                  : 'Mất cân bằng'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Footer Button */}
                <button
                  type="button"
                  onClick={() => {
                    const first = vLines[0];
                    if (first) onOpenSimulation(first.id);
                  }}
                  className="px-3 py-2 border-t border-slate-100 bg-slate-50/70 hover:bg-slate-100 text-[11px] font-semibold text-[#0F766E] flex items-center justify-center gap-1 transition-colors"
                >
                  Xem chi tiết <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {/* 8th Summary Card when showing ALL vendors */}
          {vendorTabFilter === 'ALL' && (
            <div className="bg-gradient-to-b from-[#F0FDFA] to-white rounded-lg border border-teal-200 p-4 flex flex-col items-center justify-between text-center">
              <div className="space-y-1 pt-2">
                <div className="w-10 h-10 rounded-full bg-[#0F766E]/10 text-[#0F766E] mx-auto flex items-center justify-center font-bold text-lg">
                  +
                </div>
                <h3 className="text-sm font-bold text-slate-900 pt-1">
                  Tổng quan
                </h3>
                <p className="text-xs font-mono font-bold text-[#0F766E] tabular-nums">
                  {vendors.length} Vendor, {lines.length} Line
                </p>
                <p className="text-[11px] text-slate-500 leading-snug max-w-[170px] mx-auto">
                  Quản lý tập trung & so sánh hiệu suất cân bằng chuyền.
                </p>
                <div className="pt-2 w-full space-y-1">
                  <p className="text-[10px] font-mono text-slate-600 tabular-nums">
                    Toàn hệ thống: <strong className="text-blue-700">{globalStats.autoSummary.workContentAutoPercent}%</strong> Auto ·{' '}
                    <strong className="text-amber-700">{globalStats.autoSummary.workContentSemiPercent}%</strong> Semi
                  </p>
                  <div className="h-1.5 w-full rounded-full overflow-hidden bg-slate-200 flex">
                    <div className="h-full bg-blue-700" style={{ width: `${globalStats.autoSummary.workContentAutoPercent}%` }} />
                    <div className="h-full bg-amber-500" style={{ width: `${globalStats.autoSummary.workContentSemiPercent}%` }} />
                    <div className="h-full bg-slate-400" style={{ width: `${globalStats.autoSummary.workContentManualPercent}%` }} />
                  </div>
                </div>
              </div>

              {/* Mini Rising Chart Graphic */}
              <svg viewBox="0 0 160 58" className="w-full max-w-[160px] my-3">
                {[14, 20, 24, 30, 36, 44].map((h, i) => (
                  <rect
                    key={i}
                    x={12 + i * 24}
                    y={54 - h}
                    width="14"
                    height={h}
                    rx="2"
                    fill="#0F766E"
                    opacity={0.35 + i * 0.12}
                  />
                ))}
                <path
                  d="M 16 38 L 40 31 L 64 26 L 88 20 L 112 13 L 136 6"
                  fill="none"
                  stroke="#1D4ED8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>

              <button
                type="button"
                onClick={onOpenOverview}
                className="w-full py-2 px-3 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1"
              >
                Xem báo cáo tổng hợp <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Right: Chi tiết Line Live Preview Panel */}
        <div className="xl:col-span-4 bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <h3 className="text-sm font-bold text-slate-900">Chi tiết Line</h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Vendor
                </label>
                <select
                  value={activeVendorId}
                  onChange={(e) => {
                    const first = lines.find((l) => l.vendorId === e.target.value);
                    if (first) onSelectLine(first.id);
                  }}
                  className="w-full text-xs font-semibold bg-white border border-slate-200 rounded px-2 py-1.5"
                >
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Line
                </label>
                <select
                  value={activeLine?.id || ''}
                  onChange={(e) => onSelectLine(e.target.value)}
                  className="w-full text-xs font-semibold bg-white border border-slate-200 rounded px-2 py-1.5"
                >
                  {vendorLinesForRightDropdown.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {activeLine && activeEntry && (
            <div className="p-4 space-y-4">
              {/* Mini 2D Line Preview */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-900">
                    Mô hình Line – {activeLine.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenSimulation(activeLine.id)}
                    className="text-[11px] font-semibold text-[#0F766E] hover:underline"
                  >
                    Mở mô phỏng 2D
                  </button>
                </div>

                <div className="ie-grid-bg rounded-md border border-slate-200 p-3 overflow-x-auto">
                  <div className="flex items-center justify-between gap-1.5 min-w-[300px]">
                    {activeEntry.metrics.stationMetrics.map((sm, idx) => {
                      const isBn = sm.status === 'bottleneck';
                      return (
                        <React.Fragment key={sm.stationId}>
                          <div className="flex flex-col items-center shrink-0">
                            <span
                              className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-t ${
                                isBn
                                  ? 'bg-[#B91C1C] text-white'
                                  : 'bg-[#0F766E] text-white'
                              }`}
                            >
                              {sm.operatorCount} OP
                            </span>
                            <div
                              className={`w-12 h-11 rounded-b border-2 flex flex-col items-center justify-center bg-white ${
                                isBn ? 'border-[#B91C1C]' : 'border-blue-600'
                              }`}
                            >
                              <span className="text-[9px] font-mono font-bold text-slate-700">
                                {sm.code}
                              </span>
                              <span
                                className={`text-[10px] font-mono font-bold tabular-nums ${
                                  isBn ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                                }`}
                              >
                                {sm.effectiveCT.toFixed(0)}s
                              </span>
                            </div>
                          </div>
                          {idx < activeEntry.metrics.stationMetrics.length - 1 && (
                            <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-dashed border-slate-300 text-center text-[10px] font-mono font-semibold text-slate-600 tabular-nums">
                    ← Takt Time: {activeEntry.metrics.taktTime.toFixed(1)} giây · LOB: {activeEntry.metrics.lobEfficiency.toFixed(1)}% →
                  </div>
                </div>
              </div>

              {/* Automation Ratio Breakdown */}
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    Tỉ lệ tự động hóa Line
                  </span>
                  <span className="text-[10px] font-mono font-semibold text-slate-600 tabular-nums">
                    {activeEntry.metrics.automationStats.autoCount} Auto ·{' '}
                    {activeEntry.metrics.automationStats.semiAutoCount} Semi ·{' '}
                    {activeEntry.metrics.automationStats.manualCount} Manual
                  </span>
                </div>
                <div className="h-2 w-full rounded-full overflow-hidden bg-slate-200 flex">
                  <div
                    className="h-full bg-blue-700"
                    style={{
                      width: `${activeEntry.metrics.automationStats.workContentAutoPercent}%`,
                    }}
                  />
                  <div
                    className="h-full bg-amber-500"
                    style={{
                      width: `${activeEntry.metrics.automationStats.workContentSemiPercent}%`,
                    }}
                  />
                  <div
                    className="h-full bg-slate-400"
                    style={{
                      width: `${activeEntry.metrics.automationStats.workContentManualPercent}%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono tabular-nums text-slate-600">
                  <span>
                    Theo trạm:{' '}
                    <strong className="text-blue-700">
                      {activeEntry.metrics.automationStats.stationAutoPercent}%
                    </strong>{' '}
                    Auto ·{' '}
                    <strong className="text-amber-700">
                      {activeEntry.metrics.automationStats.stationSemiPercent}%
                    </strong>{' '}
                    Semi
                  </span>
                  <span>
                    Theo CT:{' '}
                    <strong className="text-blue-700">
                      {activeEntry.metrics.automationStats.workContentAutoPercent}%
                    </strong>{' '}
                    Auto ·{' '}
                    <strong className="text-amber-700">
                      {activeEntry.metrics.automationStats.workContentSemiPercent}%
                    </strong>{' '}
                    Semi
                  </span>
                </div>
              </div>

              {/* Mini Yamazumi Bar Chart */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-900">
                    Biểu đồ cân bằng (Yamazumi)
                  </span>
                  <span className="text-[10px] font-mono text-[#B91C1C] font-semibold tabular-nums">
                    -- Takt {activeEntry.metrics.taktTime.toFixed(1)}s
                  </span>
                </div>
                <div className="relative h-36 border-b border-slate-200 bg-slate-50/50 rounded-t px-2 pt-5 flex items-end justify-around gap-2">
                  {(() => {
                    const maxV = Math.max(
                      activeEntry.metrics.taktTime * 1.25,
                      ...activeEntry.metrics.stationMetrics.map((s) => s.effectiveCT * 1.15),
                      30
                    );
                    const taktBottom = (activeEntry.metrics.taktTime / maxV) * 108;
                    return (
                      <>
                        <div
                          className="absolute left-0 right-0 border-t-2 border-dashed border-[#B91C1C] pointer-events-none"
                          style={{ bottom: `${taktBottom}px` }}
                        />
                        {activeEntry.metrics.stationMetrics.map((sm) => {
                          const hPx = Math.max(8, Math.min(108, (sm.effectiveCT / maxV) * 108));
                          const isBn = sm.status === 'bottleneck';
                          return (
                            <div
                              key={sm.stationId}
                              className="flex-1 flex flex-col items-center justify-end h-full"
                            >
                              <span
                                className={`text-[10px] font-mono font-bold tabular-nums mb-0.5 ${
                                  isBn ? 'text-[#B91C1C]' : 'text-slate-700'
                                }`}
                              >
                                {sm.effectiveCT.toFixed(1)}
                              </span>
                              <div
                                className={`w-full max-w-[36px] rounded-t-xs ${
                                  isBn ? 'bg-[#B91C1C]' : 'bg-blue-600'
                                }`}
                                style={{ height: `${hPx}px` }}
                              />
                            </div>
                          );
                        })}
                      </>
                    );
                  })()}
                </div>
                <div className="flex items-center justify-around px-2 pt-1">
                  {activeEntry.metrics.stationMetrics.map((sm) => (
                    <span
                      key={sm.stationId}
                      className="text-[10px] font-mono font-semibold text-slate-500 flex-1 text-center"
                    >
                      {sm.code}
                    </span>
                  ))}
                </div>
              </div>

              {/* Diagnostic Analysis & Recommendations Card */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-slate-900">
                  Phân tích & Đề xuất IE
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div
                    className={`rounded-md p-2.5 border text-[11px] leading-snug ${
                      activeEntry.metrics.bottleneckStation &&
                      activeEntry.metrics.bottleneckStation.taktVariance > 0
                        ? 'bg-[#FEF2F2] border-red-200 text-[#7F1D1D]'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <p className="font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      Phát hiện
                    </p>
                    <p className="mt-1">
                      {activeEntry.metrics.bottleneckStation &&
                      activeEntry.metrics.bottleneckStation.taktVariance > 0
                        ? `Mất cân bằng tại ${activeEntry.metrics.bottleneckStation.code} (${activeEntry.metrics.bottleneckStation.effectiveCT.toFixed(1)}s > ${activeEntry.metrics.taktTime.toFixed(1)}s).`
                        : 'Chuyền cân bằng ổn định trong ngưỡng Takt.'}
                    </p>
                  </div>

                  <div className="rounded-md p-2.5 border bg-[#F0FDFA] border-teal-200 text-[#134E4A] text-[11px] leading-snug">
                    <p className="font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 shrink-0 text-[#0F766E]" />
                      Đề xuất giải pháp
                    </p>
                    <ul className="mt-1 space-y-0.5 list-disc pl-3.5">
                      {(activeEntry.metrics.bottleneckStation?.recommendations.slice(0, 2) || [
                        'Duy trì chuẩn thao tác hiện tại.',
                      ]).map((rec, i) => (
                        <li key={i} className="line-clamp-2">{rec}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenOptimization(activeLine.id)}
                  className="w-full py-2 px-3 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                >
                  Xem chi tiết phân tích <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const RadialGauge: React.FC<{
  value: number;
  size: number;
  strokeWidth: number;
  color: string;
  showLabel?: boolean;
}> = ({ value, size, strokeWidth, color, showLabel }) => {
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const offset = circ * (1 - pct / 100);
  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg className="-rotate-90" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      {showLabel && (
        <span className="absolute text-[9px] font-mono font-bold text-slate-800 tabular-nums">
          {value.toFixed(0)}%
        </span>
      )}
    </div>
  );
};
