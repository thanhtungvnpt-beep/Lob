import React from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Users,
} from 'lucide-react';
import { LineComputedMetrics, ProductionLine } from '../types/ie';

interface KpiRowProps {
  line: ProductionLine;
  metrics: LineComputedMetrics;
  simulatedUnitsCompleted: number;
  onSelectBottleneck: () => void;
}

export const KpiRow: React.FC<KpiRowProps> = ({
  line,
  metrics,
  simulatedUnitsCompleted,
  onSelectBottleneck,
}) => {
  const lobHealthy = metrics.lobEfficiency >= line.targetLobPercent;
  const outputHealthy = metrics.dailyOutputGap >= 0;
  const hasBottleneck =
    metrics.bottleneckStation && metrics.bottleneckStation.taktVariance > 0.05;

  return (
    <section
      aria-label="Key line performance metrics"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
    >
      {/* 1. Actual Production Output */}
      <div className="bg-white rounded-lg border border-slate-200 px-4 py-3.5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Production Output
          </span>
          <Activity className="w-4 h-4 text-[#0F766E] shrink-0" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
            {metrics.theoreticalDailyCapacity}
          </span>
          <span className="text-xs font-medium text-slate-500">units/day</span>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
          <span className="text-slate-500">
            Target: {line.dailyTarget} ({metrics.targetHourlyRate}/h)
          </span>
          <span
            className={`font-semibold ${
              outputHealthy ? 'text-[#0F766E]' : 'text-[#B91C1C]'
            }`}
          >
            {metrics.outputAchievementPercent}%
          </span>
        </div>
        {simulatedUnitsCompleted > 0 && (
          <div className="mt-1 text-[10px] font-mono text-slate-400 tabular-nums">
            Sim output: {simulatedUnitsCompleted} pcs · Est. {metrics.theoreticalHourlyCapacity} pcs/h
          </div>
        )}
      </div>

      {/* 2. Line Balance Efficiency (LOB) */}
      <div className="bg-white rounded-lg border border-slate-200 px-4 py-3.5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Line Balance (LOB)
          </span>
          <BarChart3
            className={`w-4 h-4 shrink-0 ${
              lobHealthy ? 'text-[#0F766E]' : 'text-amber-600'
            }`}
          />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span
            className={`text-2xl font-bold tracking-tight font-mono tabular-nums ${
              lobHealthy ? 'text-[#0F766E]' : 'text-slate-900'
            }`}
          >
            {metrics.lobEfficiency.toFixed(1)}%
          </span>
          <span className="text-xs font-medium text-slate-500">
            Loss {metrics.balanceLoss.toFixed(1)}%
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              lobHealthy ? 'bg-[#0F766E]' : metrics.lobEfficiency >= 78 ? 'bg-amber-500' : 'bg-[#B91C1C]'
            }`}
            style={{ width: `${Math.min(100, metrics.lobEfficiency)}%` }}
          />
        </div>
        <span className="mt-1 text-[11px] text-slate-500 tabular-nums">
          IE Benchmark: ≥ {line.targetLobPercent.toFixed(1)}%
        </span>
      </div>

      {/* 3. Total Manpower */}
      <div className="bg-white rounded-lg border border-slate-200 px-4 py-3.5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Total Manpower
          </span>
          <Users className="w-4 h-4 text-blue-700 shrink-0" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
            {metrics.totalOperators}
          </span>
          <span className="text-sm font-medium text-slate-400 font-mono tabular-nums">
            / {line.maxLineOperators} operators
          </span>
        </div>
        <span className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
          {metrics.spareOperators > 0
            ? `${metrics.spareOperators} spare operator${metrics.spareOperators > 1 ? 's' : ''} available`
            : 'Line at full headcount pool'}
        </span>
        <span className="mt-1 text-[10px] font-mono tabular-nums text-slate-600">
          Auto {metrics.automationStats.workContentAutoPercent}% · Semi {metrics.automationStats.workContentSemiPercent}% · Man {metrics.automationStats.workContentManualPercent}%
        </span>
      </div>

      {/* 4. Takt Time */}
      <div className="bg-white rounded-lg border border-slate-200 px-4 py-3.5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">Takt Time</span>
          <Clock className="w-4 h-4 text-slate-600 shrink-0" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
            {metrics.taktTime.toFixed(1)}s
          </span>
          <span className="text-xs font-medium text-slate-500">/ unit</span>
        </div>
        <span className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
          {line.availableWorkingTime.toLocaleString()}s ÷ {line.dailyTarget} pcs ({line.shifts} shift{line.shifts > 1 ? 's' : ''})
        </span>
      </div>

      {/* 5. Current Bottleneck */}
      <button
        onClick={onSelectBottleneck}
        className={`text-left rounded-lg border px-4 py-3.5 flex flex-col justify-between transition-colors ${
          hasBottleneck
            ? 'bg-[#FEF2F2] border-red-200 hover:border-red-300'
            : 'bg-[#F0FDFA] border-teal-200 hover:border-teal-300'
        }`}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span
            className={`text-xs font-semibold ${
              hasBottleneck ? 'text-[#991B1B]' : 'text-[#0F766E]'
            }`}
          >
            {hasBottleneck ? 'Current Bottleneck' : 'Constraint Station'}
          </span>
          <AlertTriangle
            className={`w-4 h-4 shrink-0 ${
              hasBottleneck ? 'text-[#B91C1C]' : 'text-[#0F766E]'
            }`}
          />
        </div>
        <div className="mt-1.5 min-w-0">
          <p
            className={`text-lg font-bold tracking-tight truncate ${
              hasBottleneck ? 'text-[#7F1D1D]' : 'text-[#134E4A]'
            }`}
          >
            {metrics.bottleneckStation
              ? `${metrics.bottleneckStation.code}: ${metrics.bottleneckStation.name}`
              : '—'}
          </p>
        </div>
        <span
          className={`mt-1 text-[11px] font-mono font-semibold tabular-nums ${
            hasBottleneck ? 'text-[#B91C1C]' : 'text-[#0F766E]'
          }`}
        >
          {metrics.bottleneckStation
            ? `Effective CT ${metrics.bottleneckStation.effectiveCT.toFixed(1)}s (${
                metrics.bottleneckStation.taktVariance > 0
                  ? `+${metrics.bottleneckStation.taktVariance.toFixed(1)}s over`
                  : `${metrics.bottleneckStation.taktVariance.toFixed(1)}s vs Takt`
              })`
            : 'No stations'}
        </span>
      </button>
    </section>
  );
};
