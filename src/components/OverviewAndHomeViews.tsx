import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  ClipboardCheck,
  Download,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Timer,
} from 'lucide-react';
import {
  AutomationMode,
  ModuleTab,
  ProductionLine,
  TimeStudy,
  Vendor,
} from '../types/ie';
import { aggregateAutomationStats, calculateLineMetrics } from '../utils/ieCalculations';
import { classifyLineLob } from './LobMatrixView';
import { dataService } from '../services/dataService';

interface HomeViewProps {
  vendors: Vendor[];
  lines: ProductionLine[];
  timeStudies: TimeStudy[];
  onNavigate: (tab: ModuleTab) => void;
  onInspectLine: (lineId: string, tab: ModuleTab) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  vendors,
  lines,
  timeStudies,
  onNavigate,
  onInspectLine,
}) => {
  const summary = useMemo(() => {
    const computed = lines.map((l) => ({ line: l, metrics: calculateLineMetrics(l) }));
    const balanced = computed.filter((c) => classifyLineLob(c.metrics) === 'balanced').length;
    const unbalanced = computed
      .filter((c) => classifyLineLob(c.metrics) === 'unbalanced')
      .sort((a, b) => a.metrics.lobEfficiency - b.metrics.lobEfficiency);
    const avgLob =
      computed.reduce((sum, c) => sum + c.metrics.lobEfficiency, 0) / Math.max(1, computed.length);
    const pendingStudies = timeStudies.filter(
      (t) => t.status !== 'Approved' && t.status !== 'Improvement Required'
    );
    return { balanced, unbalanced, avgLob, pendingStudies };
  }, [lines, timeStudies]);

  const QUICK_MODULES: Array<{
    tab: ModuleTab;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { tab: 'lob', title: 'Quản lý LOB (70 Line)', desc: 'Theo dõi trạng thái cân bằng toàn bộ 7 Vendor trên một màn hình.', icon: Scale },
    { tab: 'simulation', title: 'Mô hình Line 2D', desc: 'Chạy mô phỏng chuyền thực tế, WIP, nhân công và thiết bị.', icon: Activity },
    { tab: 'balance', title: 'Biểu đồ cân bằng', desc: 'So sánh Yamazumi giữa hai line và phân tích độ nhạy Takt Time.', icon: BarChart3 },
    { tab: 'declaration', title: 'Khai báo kết quả', desc: 'Ghi nhận sản lượng ca và quy trình phê duyệt Time Study.', icon: ClipboardCheck },
    { tab: 'config', title: 'Cấu hình Line', desc: 'Quản lý trạm, công đoạn, máy móc và ràng buộc song song.', icon: SlidersHorizontal },
    { tab: 'optimization', title: 'Tối ưu hóa IE', desc: 'Mô phỏng 5 kịch bản điều phối nhân lực & thiết bị trước khi duyệt.', icon: Sparkles },
  ];

  return (
    <div className="space-y-4">
      {/* Executive Welcome Banner */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold text-[#0F766E]">
            VENDOR 360° · Line Balance Control Center
          </p>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 mt-0.5">
            Trung tâm kiểm soát cân bằng chuyền & năng lực Vendor
          </h2>
          <p className="text-xs text-slate-600 mt-1 max-w-2xl">
            Dữ liệu demo cục bộ gồm {vendors.length} Vendor và {lines.length} chuyền sản xuất. Trung bình LOB toàn hệ thống đạt{' '}
            <strong className="font-mono text-slate-900">{summary.avgLob.toFixed(1)}%</strong> ({summary.balanced}/{lines.length} line cân bằng).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onNavigate('lob')}
            className="px-4 py-2 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
          >
            Mở Quản lý LOB <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onNavigate('simulation')}
            className="px-4 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
          >
            Mô phỏng Line 2D
          </button>
        </div>
      </div>

      {/* Quick Launch Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {QUICK_MODULES.map(({ tab, title, desc, icon: Icon }) => (
          <button
            key={tab}
            onClick={() => onNavigate(tab)}
            className="text-left bg-white rounded-lg border border-slate-200 hover:border-[#0F766E] p-4 transition-colors flex items-start gap-3 group"
          >
            <div className="w-9 h-9 rounded-md bg-slate-50 border border-slate-200 text-[#0F766E] flex items-center justify-center shrink-0 group-hover:bg-[#0F766E] group-hover:text-white transition-colors">
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 flex items-center gap-1">
                {title}
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F766E]" />
              </p>
              <p className="text-xs text-slate-500 mt-1 leading-snug">{desc}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Priority Bottlenecks + Pending Time Studies */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
              Line ưu tiên xử lý nghẽn ({summary.unbalanced.length})
            </h3>
            <button
              onClick={() => onNavigate('overview')}
              className="text-xs font-semibold text-[#0F766E] hover:underline"
            >
              Xem tổng quan
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {summary.unbalanced.slice(0, 5).map(({ line, metrics }) => {
              const v = vendors.find((ven) => ven.id === line.vendorId);
              return (
                <div
                  key={line.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {v?.code} · {line.code} — {metrics.bottleneckStation?.code} ({metrics.bottleneckStation?.effectiveCT.toFixed(1)}s)
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                      LOB {metrics.lobEfficiency.toFixed(1)}% · Takt {metrics.taktTime.toFixed(1)}s · Gap {metrics.dailyOutputGap} pcs/day
                    </p>
                  </div>
                  <button
                    onClick={() => onInspectLine(line.id, 'simulation')}
                    className="px-2.5 py-1 rounded border border-red-200 bg-red-50 text-[#B91C1C] text-[11px] font-semibold shrink-0 hover:bg-red-100"
                  >
                    Kiểm tra
                  </button>
                </div>
              );
            })}
            {summary.unbalanced.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500">
                Hiện không có line mất cân bằng nghiêm trọng.
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Timer className="w-4 h-4 text-amber-600" />
              Time Study chờ duyệt ({summary.pendingStudies.length})
            </h3>
            <button
              onClick={() => onNavigate('declaration')}
              className="text-xs font-semibold text-[#0F766E] hover:underline"
            >
              Mở Time Study
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {summary.pendingStudies.map((ts) => (
              <div
                key={ts.id}
                className="px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {ts.opCode} · {ts.operationName}
                  </p>
                  <p className="text-[11px] text-amber-700 font-medium">{ts.status}</p>
                </div>
                <button
                  onClick={() => onInspectLine(ts.lineId, 'declaration')}
                  className="text-[11px] font-semibold text-[#0F766E] hover:underline shrink-0"
                >
                  Xem
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface GroupOverviewViewProps {
  vendors: Vendor[];
  lines: ProductionLine[];
  onInspectLine: (lineId: string, tab: ModuleTab) => void;
}

export const GroupOverviewView: React.FC<GroupOverviewViewProps> = ({
  vendors,
  lines,
  onInspectLine,
}) => {
  const [wsModeFilter, setWsModeFilter] = useState<'Auto' | 'Auto+Semi' | 'Semi-Auto' | 'Manual' | 'ALL'>('Auto');
  const [wsVendorFilter, setWsVendorFilter] = useState<'ALL' | string>('ALL');
  const [wsQuery, setWsQuery] = useState('');

  const rollup = useMemo(() => {
    return vendors.map((v) => {
      const vLines = lines.filter((l) => l.vendorId === v.id);
      const analyzed = vLines.map((l) => {
        const m = calculateLineMetrics(l);
        return { line: l, metrics: m, health: classifyLineLob(m) };
      });
      const avgLob =
        analyzed.reduce((s, a) => s + a.metrics.lobEfficiency, 0) / Math.max(1, analyzed.length);
      const balanced = analyzed.filter((a) => a.health === 'balanced').length;
      const warning = analyzed.filter((a) => a.health === 'warning').length;
      const unbalanced = analyzed.filter((a) => a.health === 'unbalanced').length;
      const totalCap = analyzed.reduce((s, a) => s + a.metrics.theoreticalDailyCapacity, 0);
      const totalTarget = vLines.reduce((s, l) => s + l.dailyTarget, 0);
      const totalOps = analyzed.reduce((s, a) => s + a.metrics.totalOperators, 0);
      const automation = aggregateAutomationStats(analyzed.map((a) => a.metrics));
      return {
        vendor: v,
        totalLines: vLines.length,
        avgLob,
        balanced,
        warning,
        unbalanced,
        totalCap,
        totalTarget,
        totalOps,
        achievement: totalTarget > 0 ? (totalCap / totalTarget) * 100 : 0,
        automation,
      };
    });
  }, [vendors, lines]);

  const topBottlenecks = useMemo(() => {
    return lines
      .map((l) => ({ line: l, metrics: calculateLineMetrics(l) }))
      .filter((x) => x.metrics.bottleneckStation && x.metrics.bottleneckStation.taktVariance > 0)
      .sort(
        (a, b) =>
          (b.metrics.bottleneckStation?.taktVariance || 0) -
          (a.metrics.bottleneckStation?.taktVariance || 0)
      )
      .slice(0, 8);
  }, [lines]);

  const allWorkstationRows = useMemo(() => {
    const vendorMap = new Map(vendors.map((v) => [v.id, v]));
    const rows: Array<{
      lineId: string;
      vendorId: string;
      vendorCode: string;
      lineCode: string;
      lineName: string;
      stationCode: string;
      stationName: string;
      automationMode: AutomationMode;
      source: 'Khai báo' | 'Suy luận';
      machineCode: string;
      machineName: string;
      machineType: string;
      machineQty: number;
      operatorCount: number;
      workContent: number;
      effectiveCT: number;
      taktTime: number;
      status: string;
    }> = [];

    for (const line of lines) {
      const m = calculateLineMetrics(line);
      const v = vendorMap.get(line.vendorId);
      for (const sm of m.stationMetrics) {
        const rawStation = line.stations.find((s) => s.id === sm.stationId);
        if (!rawStation) continue;
        rows.push({
          lineId: line.id,
          vendorId: line.vendorId,
          vendorCode: v?.code || line.vendorId,
          lineCode: line.code,
          lineName: line.name,
          stationCode: sm.code,
          stationName: sm.name,
          automationMode: sm.automationMode,
          source: rawStation.automationMode ? 'Khai báo' : 'Suy luận',
          machineCode: rawStation.machine.code,
          machineName: rawStation.machine.name,
          machineType: rawStation.machine.type,
          machineQty: rawStation.machine.quantity,
          operatorCount: sm.operatorCount,
          workContent: sm.workContent,
          effectiveCT: sm.effectiveCT,
          taktTime: m.taktTime,
          status: sm.status === 'bottleneck' ? 'Bottleneck' : sm.status === 'warning' ? 'Warning' : 'Normal',
        });
      }
    }
    return rows;
  }, [lines, vendors]);

  const filteredWorkstations = useMemo(() => {
    const q = wsQuery.trim().toLowerCase();
    return allWorkstationRows.filter((r) => {
      if (wsVendorFilter !== 'ALL' && r.vendorId !== wsVendorFilter) return false;
      if (wsModeFilter === 'Auto' && r.automationMode !== 'Auto') return false;
      if (wsModeFilter === 'Semi-Auto' && r.automationMode !== 'Semi-Auto') return false;
      if (wsModeFilter === 'Manual' && r.automationMode !== 'Manual') return false;
      if (wsModeFilter === 'Auto+Semi' && r.automationMode === 'Manual') return false;
      if (q) {
        const hay = `${r.vendorCode} ${r.lineCode} ${r.stationCode} ${r.stationName} ${r.machineName} ${r.machineType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allWorkstationRows, wsModeFilter, wsVendorFilter, wsQuery]);

  const exportWorkstationRows = (
    rowsToExport: typeof allWorkstationRows,
    filename: string
  ) => {
    dataService.exportCsv(
      filename,
      [
        'Vendor',
        'Line Code',
        'Line Name',
        'Station Code',
        'Station Name',
        'Automation Mode',
        'Classification Source',
        'Machine Code',
        'Machine Name',
        'Machine Type',
        'Machine Qty',
        'Operators',
        'Work Content (s)',
        'Effective CT (s)',
        'Takt Time (s)',
        'Station Status',
      ],
      rowsToExport.map((r) => [
        r.vendorCode,
        r.lineCode,
        r.lineName,
        r.stationCode,
        r.stationName,
        r.automationMode,
        r.source,
        r.machineCode,
        r.machineName,
        r.machineType,
        r.machineQty,
        r.operatorCount,
        r.workContent.toFixed(1),
        r.effectiveCT.toFixed(1),
        r.taktTime.toFixed(1),
        r.status,
      ])
    );
  };

  const handleExport = () => {
    dataService.exportCsv(
      'vendor360_70_line_overview.csv',
      [
        'Vendor',
        'Total Lines',
        'Balanced',
        'Needs Improvement',
        'Unbalanced',
        'Avg LOB (%)',
        'Operators',
        'Capacity/Day',
        'Target/Day',
        'Achievement (%)',
        'Auto Stations',
        'Semi-Auto Stations',
        'Manual Stations',
        'Auto % (CT)',
        'Semi-Auto % (CT)',
        'Manual % (CT)',
      ],
      rollup.map((r) => [
        r.vendor.code,
        r.totalLines,
        r.balanced,
        r.warning,
        r.unbalanced,
        r.avgLob.toFixed(1),
        r.totalOps,
        r.totalCap,
        r.totalTarget,
        r.achievement.toFixed(1),
        r.automation.autoCount,
        r.automation.semiAutoCount,
        r.automation.manualCount,
        r.automation.workContentAutoPercent.toFixed(1),
        r.automation.workContentSemiPercent.toFixed(1),
        r.automation.workContentManualPercent.toFixed(1),
      ])
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Tổng quan toàn hệ thống — {vendors.length} Vendor / {lines.length} Line
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            So sánh hiệu suất LOB, cơ cấu trạng thái chuyền và các điểm nghẽn trọng yếu giữa các Vendor.
          </p>
        </div>
        <button
          onClick={handleExport}
          className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
        >
          <Download className="w-3.5 h-3.5" /> Xuất báo cáo CSV
        </button>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Vendor Avg LOB Bar Chart */}
        <div className="xl:col-span-7 bg-white rounded-lg border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              LOB trung bình theo Vendor (%)
            </h3>
            <span className="text-[11px] font-mono text-[#0F766E] font-semibold">
              -- Mục tiêu 85.0%
            </span>
          </div>
          <div className="relative h-52 border-b border-slate-200 flex items-end justify-around gap-3 px-2 pt-6">
            <div
              className="absolute left-0 right-0 border-t-2 border-dashed border-[#0F766E]/70 pointer-events-none"
              style={{ bottom: `${(85 / 100) * 180}px` }}
            />
            {rollup.map((r) => {
              const hPx = Math.max(12, Math.min(180, (r.avgLob / 100) * 180));
              const color =
                r.avgLob >= 84 ? '#0F766E' : r.avgLob >= 78 ? '#1D4ED8' : '#D97706';
              return (
                <div key={r.vendor.id} className="flex-1 flex flex-col items-center justify-end h-full">
                  <span className="text-[11px] font-mono font-bold text-slate-800 tabular-nums mb-1">
                    {r.avgLob.toFixed(1)}%
                  </span>
                  <div
                    className="w-full max-w-[54px] rounded-t transition-all"
                    style={{ height: `${hPx}px`, backgroundColor: color }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-around px-2 pt-2">
            {rollup.map((r) => (
              <span
                key={r.vendor.id}
                className="flex-1 text-center text-[10px] font-bold text-slate-600 truncate px-0.5"
              >
                {r.vendor.code === 'HOJEONG VINA' ? 'HVN' : r.vendor.code.split(' ')[0]}
              </span>
            ))}
          </div>
        </div>

        {/* Status Distribution per Vendor */}
        <div className="xl:col-span-5 bg-white rounded-lg border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Cơ cấu trạng thái Line
            </h3>
            <div className="flex items-center gap-2 text-[10px] text-slate-500">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-[#0F766E]" /> Tốt</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-amber-500" /> Cải thiện</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-[#B91C1C]" /> Mất CB</span>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            {rollup.map((r) => (
              <div key={r.vendor.id} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-800">{r.vendor.code}</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {r.balanced}T / {r.warning}CT / {r.unbalanced}MCB
                  </span>
                </div>
                <div className="h-3 w-full rounded bg-slate-100 overflow-hidden flex">
                  <div
                    className="bg-[#0F766E] h-full"
                    style={{ width: `${(r.balanced / Math.max(1, r.totalLines)) * 100}%` }}
                  />
                  <div
                    className="bg-amber-500 h-full"
                    style={{ width: `${(r.warning / Math.max(1, r.totalLines)) * 100}%` }}
                  />
                  <div
                    className="bg-[#B91C1C] h-full"
                    style={{ width: `${(r.unbalanced / Math.max(1, r.totalLines)) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Vendor Automation Rate Comparison */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Tỉ lệ tự động hóa theo Vendor
            </h3>
            <p className="text-[11px] text-slate-500">
              Tổng hợp tất cả các trạm và thời gian công việc (Standard CT) trên toàn bộ Line của từng Vendor.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-600">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-blue-700" /> Auto</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-amber-500" /> Semi-Auto</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-slate-400" /> Manual</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Vendor</th>
                <th className="py-2.5 px-3 text-right">Số trạm (A / S / M)</th>
                <th className="py-2.5 px-3 min-w-[200px]">Cơ cấu theo Work Content (CT)</th>
                <th className="py-2.5 px-3 text-right">Auto % (CT)</th>
                <th className="py-2.5 px-3 text-right">Semi % (CT)</th>
                <th className="py-2.5 px-3 text-right">Manual % (CT)</th>
                <th className="py-2.5 px-3 text-right">Quy đổi theo trạm</th>
                <th className="py-2.5 px-4 text-right">Xuất Auto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rollup.map((r) => {
                const vendorAutoRows = allWorkstationRows.filter(
                  (w) => w.vendorId === r.vendor.id && w.automationMode === 'Auto'
                );
                return (
                <tr key={r.vendor.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                    {r.vendor.code}
                    <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                      ({r.totalLines} line)
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    <span className="text-blue-700 font-semibold">{r.automation.autoCount}</span>
                    {' / '}
                    <span className="text-amber-700 font-semibold">{r.automation.semiAutoCount}</span>
                    {' / '}
                    <span className="text-slate-600">{r.automation.manualCount}</span>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-200 flex">
                      <div
                        className="h-full bg-blue-700"
                        style={{ width: `${r.automation.workContentAutoPercent}%` }}
                      />
                      <div
                        className="h-full bg-amber-500"
                        style={{ width: `${r.automation.workContentSemiPercent}%` }}
                      />
                      <div
                        className="h-full bg-slate-400"
                        style={{ width: `${r.automation.workContentManualPercent}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-700 tabular-nums">
                    {r.automation.workContentAutoPercent.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-amber-700 tabular-nums">
                    {r.automation.workContentSemiPercent.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-600 tabular-nums">
                    {r.automation.workContentManualPercent.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#0F766E] tabular-nums">
                    {r.automation.weightedAutoPercent.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={vendorAutoRows.length === 0}
                      onClick={() =>
                        exportWorkstationRows(
                          vendorAutoRows,
                          `auto_workstations_${r.vendor.code.toLowerCase().replace(/\s+/g, '_')}.csv`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[10px] font-semibold text-blue-800 disabled:opacity-40"
                    >
                      <Download className="w-3 h-3" /> CSV ({vendorAutoRows.length})
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Workstation Automation Export List */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Danh sách chi tiết Workstation ({filteredWorkstations.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              Lọc theo chế độ Auto / Semi-Auto / Manual, theo Vendor hoặc tìm theo tên máy để kiểm tra và xuất CSV.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={wsModeFilter}
              onChange={(e) => setWsModeFilter(e.target.value as typeof wsModeFilter)}
              className="text-xs font-semibold bg-white border border-slate-200 rounded-md px-2.5 py-1.5"
            >
              <option value="Auto">Chỉ Auto</option>
              <option value="Auto+Semi">Auto + Semi-Auto</option>
              <option value="Semi-Auto">Chỉ Semi-Auto</option>
              <option value="Manual">Chỉ Manual</option>
              <option value="ALL">Tất cả trạm</option>
            </select>
            <select
              value={wsVendorFilter}
              onChange={(e) => setWsVendorFilter(e.target.value)}
              className="text-xs font-semibold bg-white border border-slate-200 rounded-md px-2.5 py-1.5"
            >
              <option value="ALL">Tất cả Vendor</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.code}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={wsQuery}
              onChange={(e) => setWsQuery(e.target.value)}
              placeholder="Tìm trạm / tên máy..."
              className="text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5 w-40"
            />
            <button
              type="button"
              disabled={filteredWorkstations.length === 0}
              onClick={() => {
                const modeTag = wsModeFilter.toLowerCase().replace(/[^a-z0-9]+/g, '_');
                exportWorkstationRows(
                  filteredWorkstations,
                  `vendor360_workstations_${modeTag}.csv`
                );
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Xuất chi tiết CSV ({filteredWorkstations.length})
            </button>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="py-2 px-4">Vendor / Line</th>
                <th className="py-2 px-3">Workstation</th>
                <th className="py-2 px-2">Chế độ</th>
                <th className="py-2 px-3">Thiết bị / Loại máy</th>
                <th className="py-2 px-2 text-right">SL máy</th>
                <th className="py-2 px-2 text-right">OP</th>
                <th className="py-2 px-2 text-right">Work CT</th>
                <th className="py-2 px-2 text-right">Eff CT</th>
                <th className="py-2 px-3 text-right">Nguồn</th>
                <th className="py-2 px-4 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredWorkstations.slice(0, 80).map((w) => (
                <tr key={`${w.lineId}-${w.stationCode}`} className="hover:bg-slate-50">
                  <td className="py-2 px-4 font-semibold text-slate-900 whitespace-nowrap">
                    {w.vendorCode} · <span className="font-mono text-slate-600">{w.lineCode}</span>
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span className="font-mono font-bold text-slate-800 mr-1.5">{w.stationCode}</span>
                    <span className="text-slate-700">{w.stationName}</span>
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap">
                    <span
                      className={`text-[11px] font-bold ${
                        w.automationMode === 'Auto'
                          ? 'text-blue-700'
                          : w.automationMode === 'Semi-Auto'
                          ? 'text-amber-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {w.automationMode}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-700">
                    <div className="font-medium text-slate-800">{w.machineName}</div>
                    <div className="text-[10px] text-slate-500">{w.machineCode} · {w.machineType}</div>
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{w.machineQty}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{w.operatorCount}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{w.workContent.toFixed(1)}s</td>
                  <td className="py-2 px-2 text-right font-mono font-semibold tabular-nums">{w.effectiveCT.toFixed(1)}s</td>
                  <td className="py-2 px-3 text-right text-[10px] text-slate-500 whitespace-nowrap">{w.source}</td>
                  <td className="py-2 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspectLine(w.lineId, 'config')}
                      className="text-xs font-semibold text-[#0F766E] hover:underline"
                    >
                      Sửa trạm
                    </button>
                  </td>
                </tr>
              ))}
              {filteredWorkstations.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-xs text-slate-500">
                    Không tìm thấy workstation phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {filteredWorkstations.length > 80 && (
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500 text-center">
              Đang hiển thị 80 / {filteredWorkstations.length} trạm. Bấm <strong>Xuất chi tiết CSV</strong> để tải đầy đủ toàn bộ danh sách.
            </div>
          )}
        </div>
      </div>

      {/* Top Bottlenecks Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            Top Line có điểm nghẽn cao nhất toàn hệ thống
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Vendor / Line</th>
                <th className="py-2.5 px-3">Trạm nghẽn</th>
                <th className="py-2.5 px-3 text-right">CT / Takt</th>
                <th className="py-2.5 px-3 text-right">Vượt Takt</th>
                <th className="py-2.5 px-3 text-right">LOB %</th>
                <th className="py-2.5 px-3 text-right">Công suất / Mục tiêu</th>
                <th className="py-2.5 px-4 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topBottlenecks.map(({ line, metrics }) => {
                const v = vendors.find((ven) => ven.id === line.vendorId);
                return (
                  <tr key={line.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {v?.code} · {line.code}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">
                      {metrics.bottleneckStation?.code}: {metrics.bottleneckStation?.name}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {metrics.bottleneckStation?.effectiveCT.toFixed(1)}s / {metrics.taktTime.toFixed(1)}s
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#B91C1C] tabular-nums">
                      +{metrics.bottleneckStation?.taktVariance.toFixed(1)}s
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                      {metrics.lobEfficiency.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {metrics.theoreticalDailyCapacity} / {line.dailyTarget}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => onInspectLine(line.id, 'simulation')}
                        className="text-xs font-semibold text-[#0F766E] hover:underline mr-3"
                      >
                        Mô phỏng
                      </button>
                      <button
                        onClick={() => onInspectLine(line.id, 'optimization')}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Tối ưu
                      </button>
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
