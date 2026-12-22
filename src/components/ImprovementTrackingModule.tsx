import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  Globe,
  History,
  Search,
  TrendingUp,
} from 'lucide-react';
import {
  AuditLogEntry,
  ImprovementAction,
  ProductionLine,
  Vendor,
} from '../types/ie';
import { calculateLineMetrics } from '../utils/ieCalculations';
import { dataService } from '../services/dataService';

interface ImprovementTrackingModuleProps {
  vendors: Vendor[];
  lines: ProductionLine[];
  improvements: ImprovementAction[];
  auditLogs: AuditLogEntry[];
  selectedVendorId: string;
  onJumpToVendorLine: (vendorId: string, lineId: string) => void;
}

export const ImprovementTrackingModule: React.FC<ImprovementTrackingModuleProps> = ({
  vendors,
  lines,
  improvements,
  auditLogs,
  selectedVendorId,
  onJumpToVendorLine,
}) => {
  const [subTab, setSubTab] = useState<'improvements' | 'vendors' | 'audit'>('improvements');
  const [search, setSearch] = useState('');
  const [vendorScopeFilter, setVendorScopeFilter] = useState<'ALL' | 'CURRENT'>('ALL');

  const filteredImprovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return improvements.filter((imp) => {
      if (vendorScopeFilter === 'CURRENT' && imp.vendorId !== selectedVendorId) {
        return false;
      }
      if (!q) return true;
      return (
        imp.title.toLowerCase().includes(q) ||
        imp.modelCode.toLowerCase().includes(q) ||
        imp.owner.toLowerCase().includes(q) ||
        imp.category.toLowerCase().includes(q)
      );
    });
  }, [improvements, search, vendorScopeFilter, selectedVendorId]);

  const filteredAudits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs
      .slice()
      .reverse()
      .filter((log) => {
        if (!q) return true;
        return (
          log.action.toLowerCase().includes(q) ||
          log.entityType.toLowerCase().includes(q) ||
          log.user.toLowerCase().includes(q) ||
          log.field.toLowerCase().includes(q) ||
          log.newValue.toLowerCase().includes(q)
        );
      });
  }, [auditLogs, search]);

  const vendorRollup = useMemo(() => {
    return vendors.map((v) => {
      const vLines = lines.filter((l) => l.vendorId === v.id);
      const lineStats = vLines.map((l) => calculateLineMetrics(l));
      const avgLob =
        lineStats.length > 0
          ? lineStats.reduce((a, b) => a + b.lobEfficiency, 0) / lineStats.length
          : 0;
      const totalOps = lineStats.reduce((a, b) => a + b.totalOperators, 0);
      const totalCap = lineStats.reduce((a, b) => a + b.theoreticalDailyCapacity, 0);
      const totalTarget = vLines.reduce((a, b) => a + b.dailyTarget, 0);
      const bottleneckCount = lineStats.filter(
        (m) => m.bottleneckStation && m.bottleneckStation.taktVariance > 0.05
      ).length;
      return {
        vendor: v,
        linesCount: vLines.length,
        primaryLineId: vLines[0]?.id || '',
        avgLob,
        totalOps,
        totalCap,
        totalTarget,
        achievement: totalTarget > 0 ? (totalCap / totalTarget) * 100 : 0,
        bottleneckCount,
      };
    });
  }, [vendors, lines]);

  const handleExport = () => {
    if (subTab === 'audit') {
      dataService.exportCsv(
        'vendor360_audit_log.csv',
        ['Timestamp', 'User', 'Role', 'Entity', 'Action', 'Field', 'Previous', 'New'],
        filteredAudits.map((a) => [
          a.timestamp,
          a.user,
          a.role,
          `${a.entityType}:${a.entityId}`,
          a.action,
          a.field,
          a.previousValue,
          a.newValue,
        ])
      );
    } else {
      dataService.exportCsv(
        'vendor360_improvements.csv',
        ['Title', 'Model', 'Category', 'Status', 'Owner', 'Date', 'Before CT', 'After CT', 'Before LOB', 'After LOB', 'Before Cap', 'After Cap'],
        filteredImprovements.map((i) => [
          i.title,
          i.modelCode,
          i.category,
          i.status,
          i.owner,
          i.completedAt,
          i.before.cycleTime,
          i.after.cycleTime,
          i.before.lobEfficiency,
          i.after.lobEfficiency,
          i.before.productionCapacityDaily,
          i.after.productionCapacityDaily,
        ])
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Improvement Tracking, Cross-Vendor Overview & Audit History
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Compare Before vs After performance across all seven VENDOR 360° outsourcing partners.
          </p>
        </div>

        <button
          onClick={handleExport}
          className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* Sub-navigation + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
          <button
            onClick={() => setSubTab('improvements')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
              subTab === 'improvements' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" /> Before / After ({improvements.length})
          </button>
          <button
            onClick={() => setSubTab('vendors')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
              subTab === 'vendors' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Globe className="w-3.5 h-3.5" /> 7-Vendor Rollup
          </button>
          <button
            onClick={() => setSubTab('audit')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
              subTab === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <History className="w-3.5 h-3.5" /> Audit Log ({auditLogs.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {subTab === 'improvements' && (
            <select
              value={vendorScopeFilter}
              onChange={(e) => setVendorScopeFilter(e.target.value as 'ALL' | 'CURRENT')}
              className="text-xs font-medium bg-white border border-slate-200 rounded-md px-2.5 py-1.5"
            >
              <option value="ALL">All Vendors</option>
              <option value="CURRENT">Selected Vendor Only</option>
            </select>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search records..."
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md w-52 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
            />
          </div>
        </div>
      </div>

      {/* 1. Before vs After Improvement Cards */}
      {subTab === 'improvements' && (
        <div className="space-y-3">
          {filteredImprovements.length === 0 ? (
            <div className="bg-white rounded-lg border border-slate-200 p-8 text-center text-xs text-slate-500">
              No improvement records match your filter.
            </div>
          ) : (
            filteredImprovements.map((imp) => {
              const vendor = vendors.find((v) => v.id === imp.vendorId);
              const lobGain = imp.after.lobEfficiency - imp.before.lobEfficiency;
              const ctDelta = imp.after.cycleTime - imp.before.cycleTime;
              const capGain =
                imp.after.productionCapacityDaily - imp.before.productionCapacityDaily;
              return (
                <div
                  key={imp.id}
                  className="bg-white rounded-lg border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
                        <span className="font-bold text-slate-800">{vendor?.code || imp.vendorId}</span>
                        <span>·</span>
                        <span>{imp.modelCode}</span>
                        <span>·</span>
                        <span>{imp.category}</span>
                        <span>·</span>
                        <span>{imp.completedAt}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mt-0.5">{imp.title}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">{imp.notes}</p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        imp.status === 'Completed'
                          ? 'text-[#0F766E]'
                          : 'text-amber-700'
                      }`}
                    >
                      {imp.status} · {imp.owner}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
                    <DeltaCell
                      label="Cycle Time"
                      before={`${imp.before.cycleTime.toFixed(1)}s`}
                      after={`${imp.after.cycleTime.toFixed(1)}s`}
                      delta={`${ctDelta > 0 ? '+' : ''}${ctDelta.toFixed(1)}s`}
                      good={ctDelta <= 0}
                    />
                    <DeltaCell
                      label="LOB Efficiency"
                      before={`${imp.before.lobEfficiency.toFixed(1)}%`}
                      after={`${imp.after.lobEfficiency.toFixed(1)}%`}
                      delta={`${lobGain >= 0 ? '+' : ''}${lobGain.toFixed(1)}%`}
                      good={lobGain >= 0}
                    />
                    <DeltaCell
                      label="Manpower"
                      before={`${imp.before.totalManpower}`}
                      after={`${imp.after.totalManpower}`}
                      delta={`${imp.after.totalManpower - imp.before.totalManpower} ops`}
                      good={imp.after.totalManpower <= imp.before.totalManpower}
                    />
                    <DeltaCell
                      label="Daily Capacity"
                      before={`${imp.before.productionCapacityDaily}`}
                      after={`${imp.after.productionCapacityDaily}`}
                      delta={`${capGain >= 0 ? '+' : ''}${capGain} pcs`}
                      good={capGain >= 0}
                    />
                    <DeltaCell
                      label="Output Achiev."
                      before={`${imp.before.outputAchievementPercent.toFixed(1)}%`}
                      after={`${imp.after.outputAchievementPercent.toFixed(1)}%`}
                      delta={imp.after.bottleneckStation.split(':')[0]}
                      good={imp.after.outputAchievementPercent >= imp.before.outputAchievementPercent}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 2. Cross-Vendor Management Rollup (All 7 Vendors) */}
      {subTab === 'vendors' && (
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Vendor</th>
                  <th className="py-2.5 px-3">Country / Tier</th>
                  <th className="py-2.5 px-3 text-right">Lines</th>
                  <th className="py-2.5 px-3 text-right">Total Ops</th>
                  <th className="py-2.5 px-3 text-right">Avg LOB</th>
                  <th className="py-2.5 px-3 text-right">Daily Capacity / Target</th>
                  <th className="py-2.5 px-3 text-right">Achievement</th>
                  <th className="py-2.5 px-3 text-right">Bottlenecks</th>
                  <th className="py-2.5 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendorRollup.map((row) => (
                  <tr key={row.vendor.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <span className="font-bold text-slate-900">{row.vendor.code}</span>
                      <p className="text-[11px] text-slate-500">{row.vendor.name}</p>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {row.vendor.country} · {row.vendor.tier}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.linesCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.totalOps}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                        row.avgLob >= 85 ? 'text-[#0F766E]' : 'text-amber-700'
                      }`}
                    >
                      {row.avgLob.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {row.totalCap.toLocaleString()} / {row.totalTarget.toLocaleString()}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums ${
                        row.achievement >= 100 ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {row.achievement.toFixed(1)}%
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                        row.bottleneckCount > 0 ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                      }`}
                    >
                      {row.bottleneckCount}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {row.primaryLineId && (
                        <button
                          onClick={() => onJumpToVendorLine(row.vendor.id, row.primaryLineId)}
                          className="text-xs font-semibold text-[#0F766E] hover:underline"
                        >
                          Open Line
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. Audit Log Table */}
      {subTab === 'audit' && (
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-3">User / Role</th>
                  <th className="py-2.5 px-3">Entity</th>
                  <th className="py-2.5 px-3">Action / Field</th>
                  <th className="py-2.5 px-3">Previous Value</th>
                  <th className="py-2.5 px-4">New Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAudits.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-semibold text-slate-900">{log.user}</span>
                      <span className="text-slate-400 ml-1">({log.role})</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                      {log.entityType} · {log.entityId}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-medium text-slate-800">{log.action}</span>
                      <span className="font-mono text-[11px] text-slate-400 ml-1.5">{log.field}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                      {log.previousValue}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] font-semibold text-[#0F766E]">
                      {log.newValue}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

const DeltaCell: React.FC<{
  label: string;
  before: string;
  after: string;
  delta: string;
  good: boolean;
}> = ({ label, before, after, delta, good }) => (
  <div className="rounded-md bg-slate-50 border border-slate-100 px-3 py-2">
    <p className="text-[10px] font-medium text-slate-500">{label}</p>
    <div className="flex items-center gap-1 font-mono text-xs tabular-nums mt-0.5">
      <span className="text-slate-400">{before}</span>
      <ArrowRight className="w-3 h-3 text-slate-300" />
      <span className="font-bold text-slate-900">{after}</span>
    </div>
    <p className={`text-[10px] font-mono font-semibold mt-0.5 ${good ? 'text-[#0F766E]' : 'text-[#B91C1C]'}`}>
      {delta}
    </p>
  </div>
);
