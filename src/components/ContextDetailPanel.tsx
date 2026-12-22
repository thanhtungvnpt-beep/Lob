import React from 'react';
import {
  AlertTriangle,
  Cpu,
  Lock,
  Minus,
  Plus,
  Sliders,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import {
  InspectorMode,
  LineComputedMetrics,
  ProductionLine,
  Station,
  UserRole,
} from '../types/ie';
import { canPerform } from '../utils/ieCalculations';

interface ContextDetailPanelProps {
  line: ProductionLine;
  metrics: LineComputedMetrics;
  selectedStation: Station;
  inspectorMode: InspectorMode;
  currentRole: UserRole;
  onChangeMode: (mode: InspectorMode) => void;
  onSelectStation: (stationId: string) => void;
  onAdjustOperators: (stationId: string, delta: number) => void;
  onAdjustMachines: (stationId: string, delta: number) => void;
  onAdjustDailyTargetForTakt: (desiredTaktSeconds: number) => void;
  onOpenOptimizer: () => void;
  onOpenLineConfig: () => void;
}

export const ContextDetailPanel: React.FC<ContextDetailPanelProps> = ({
  line,
  metrics,
  selectedStation,
  inspectorMode,
  currentRole,
  onChangeMode,
  onSelectStation,
  onAdjustOperators,
  onAdjustMachines,
  onAdjustDailyTargetForTakt,
  onOpenOptimizer,
  onOpenLineConfig,
}) => {
  const sm = metrics.stationMetrics.find((s) => s.stationId === selectedStation.id);
  const canEditOps = canPerform(currentRole, 'adjust_operators');
  const canEditMachines = canPerform(currentRole, 'adjust_machines');
  const canEditTarget = canPerform(currentRole, 'edit_target');

  if (!sm) return null;

  const isBn = sm.status === 'bottleneck';
  const isWarn = sm.status === 'warning';

  return (
    <div className="flex flex-col gap-3">
      {/* 1. Dynamic Contextual Inspector Card */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-100">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-slate-500">
              {sm.code} · Station {selectedStation.sequence}/{line.stations.length}
            </span>
            <span
              className={`text-[11px] font-semibold ${
                isBn
                  ? 'text-[#B91C1C]'
                  : isWarn
                  ? 'text-amber-700'
                  : 'text-[#0F766E]'
              }`}
            >
              {isBn ? 'Bottleneck' : isWarn ? 'Warning' : 'Normal'}
            </span>
          </div>
          <h3 className="text-base font-bold text-slate-900 mt-0.5 truncate">
            {sm.name}
          </h3>

          {/* Contextual view switcher: Station / Operators / Equipment */}
          <div className="mt-2.5 flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
            {(
              [
                { id: 'station', label: 'Station', icon: Sliders },
                { id: 'operator', label: 'Operators', icon: Users },
                { id: 'machine', label: 'Equipment', icon: Cpu },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => onChangeMode(id)}
                className={`flex-1 flex items-center justify-center gap-1 py-1 px-2 rounded text-[11px] font-semibold transition-colors ${
                  inspectorMode === id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3 h-3" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5">
          {/* Primary CT / WIP split */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-md bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[11px] text-slate-500">Effective CT</p>
              <p
                className={`text-lg font-bold font-mono tabular-nums leading-tight mt-0.5 ${
                  isBn ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                }`}
              >
                {sm.effectiveCT.toFixed(1)}s
              </p>
              <p className="text-[10px] font-mono text-slate-400 tabular-nums">
                Work: {sm.workContent.toFixed(1)}s
              </p>
            </div>
            <div className="rounded-md bg-slate-50 border border-slate-100 px-3 py-2">
              <p className="text-[11px] text-slate-500">Workload / WIP</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 leading-tight mt-0.5">
                {sm.workloadPercent.toFixed(0)}%
              </p>
              <p className="text-[10px] font-mono text-slate-400 tabular-nums">
                Buffer: {selectedStation.wipBufferCount} pcs
              </p>
            </div>
          </div>

          {inspectorMode === 'station' && (
            <>
              {/* Assigned Operations */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Assigned Operations ({sm.operationBreakdown.length})
                  </span>
                  <button
                    onClick={onOpenLineConfig}
                    className="text-[11px] font-medium text-[#0F766E] hover:underline"
                  >
                    Edit ops
                  </button>
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
                  {sm.operationBreakdown.map((op) => (
                    <div key={op.opId} className="px-2.5 py-2 bg-white hover:bg-slate-50/70">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-900 truncate">
                          <span className="font-mono text-slate-500 mr-1.5">{op.opCode}</span>
                          {op.name}
                        </span>
                        <span className="text-[11px] font-mono font-bold text-slate-800 tabular-nums shrink-0">
                          {op.effectiveCT.toFixed(1)}s
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                        <span>
                          {op.isParallelizable
                            ? op.divisorUsed > 1
                              ? `Parallel ÷${op.divisorUsed} (${op.standardCT}s)`
                              : `Parallel${op.machineLimited ? ' · Fixture cap' : ''}`
                            : 'Sequential (non-divisible)'}
                        </span>
                        <span className="tabular-nums">Std {op.standardCT.toFixed(1)}s</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Equipment Summary */}
              <div className="rounded-md bg-slate-50 border border-slate-200/80 px-3 py-2.5 text-[11px] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Equipment</span>
                  <span className="font-semibold text-slate-900 truncate text-right">
                    {selectedStation.machine.name}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Machine load / qty</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {selectedStation.machine.loadPercent}% · {selectedStation.machine.quantity}x unit
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Temp / EQM Status</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      selectedStation.machine.status === 'Warning'
                        ? 'text-amber-700'
                        : 'text-blue-700'
                    }`}
                  >
                    {selectedStation.machine.tempCelsius}°C · {selectedStation.machine.status}
                  </span>
                </div>
              </div>
            </>
          )}

          {inspectorMode === 'operator' && (
            <div className="space-y-2.5">
              <div className="text-[11px] text-slate-600 bg-slate-50 rounded-md p-2.5 border border-slate-100">
                <p className="font-semibold text-slate-900">
                  Manpower Utilization: {sm.manpowerUtilizationPercent.toFixed(1)}%
                </p>
                <p className="mt-0.5 text-slate-500 leading-snug">
                  Parallelizable work: {sm.parallelizableCT.toFixed(1)}s · Sequential fixed:{' '}
                  {sm.nonParallelizableCT.toFixed(1)}s
                </p>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {selectedStation.allocations.slice(0, selectedStation.operatorCount).map((al) => (
                  <div
                    key={al.id}
                    className="px-3 py-2 flex items-center justify-between text-[11px]"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900">
                        {al.operatorCode}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-600">Shift {al.shift}</span>
                    </div>
                    <span className="font-medium text-[#0F766E]">{al.skillLevel}</span>
                  </div>
                ))}
                {selectedStation.operatorCount > selectedStation.allocations.length &&
                  Array.from({
                    length: selectedStation.operatorCount - selectedStation.allocations.length,
                  }).map((_, i) => (
                    <div
                      key={`extra-${i}`}
                      className="px-3 py-2 flex items-center justify-between text-[11px] bg-blue-50/40"
                    >
                      <span className="font-mono font-semibold text-blue-800">
                        OPR-TMP-{i + 1}
                      </span>
                      <span className="text-blue-700 font-medium">Simulated Slot</span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {inspectorMode === 'machine' && (
            <div className="space-y-2.5 text-[11px]">
              <div className="rounded-md bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-slate-500">{selectedStation.machine.code}</span>
                  <span
                    className={`font-semibold ${
                      selectedStation.machine.eqmVerified
                        ? 'text-[#0F766E]'
                        : 'text-amber-700'
                    }`}
                  >
                    {selectedStation.machine.eqmVerified ? 'EQM Verified' : 'Pending EQM'}
                  </span>
                </div>
                <p className="font-bold text-slate-900 text-xs">
                  {selectedStation.machine.name}
                </p>
                <p className="text-slate-600 leading-snug">{selectedStation.machine.notes}</p>
                <div className="pt-1 border-t border-slate-200 grid grid-cols-2 gap-2 font-mono tabular-nums text-[10px]">
                  <span>Type: {selectedStation.machine.type}</span>
                  <span>Cap: {selectedStation.machine.cycleCapacitySeconds}s/cycle</span>
                </div>
              </div>

              {/* Machine Quantity Adjustment */}
              <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2">
                <div>
                  <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-slate-500" />
                    Machine / Fixture Qty
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Max {selectedStation.machine.maxQuantity} units · unlocks parallel ops
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={!canEditMachines || selectedStation.machine.quantity <= 1}
                    onClick={() => onAdjustMachines(selectedStation.id, -1)}
                    className="w-7 h-7 rounded border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="Decrease machines"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-6 text-center font-mono font-bold text-sm tabular-nums">
                    {selectedStation.machine.quantity}
                  </span>
                  <button
                    disabled={
                      !canEditMachines ||
                      selectedStation.machine.quantity >= selectedStation.machine.maxQuantity
                    }
                    onClick={() => onAdjustMachines(selectedStation.id, 1)}
                    className="w-7 h-7 rounded border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="Increase machines"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {!canEditMachines && (
                <p className="flex items-center gap-1 text-[10px] text-amber-700">
                  <Lock className="w-3 h-3" /> Switch role to EQM, Vendor IE, Group IE, or Admin to adjust equipment.
                </p>
              )}
            </div>
          )}

          {/* Inline Operator Adjustment Control (always visible matching LineSim IE screenshot) */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Operator Allocation
                </p>
                <p className="text-[10px] text-slate-500">
                  Max {selectedStation.maxOperators} at station · {metrics.spareOperators} spare on line
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={!canEditOps || selectedStation.operatorCount <= 1}
                  onClick={() => onAdjustOperators(selectedStation.id, -1)}
                  className="w-7 h-7 rounded border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Remove operator"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center font-mono font-bold text-sm text-slate-900 tabular-nums">
                  {selectedStation.operatorCount}
                </span>
                <button
                  disabled={
                    !canEditOps ||
                    selectedStation.operatorCount >= selectedStation.maxOperators
                  }
                  onClick={() => onAdjustOperators(selectedStation.id, 1)}
                  className="w-7 h-7 rounded border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Add operator"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {!canEditOps && (
              <p className="mt-1 flex items-center gap-1 text-[10px] text-amber-700">
                <Lock className="w-3 h-3" /> Read-only for {currentRole}.
              </p>
            )}
          </div>

          {/* Bottleneck Reason & IE Recommendation */}
          <div
            className={`rounded-md p-2.5 text-[11px] leading-snug border ${
              isBn
                ? 'bg-[#FEF2F2] border-red-200 text-[#7F1D1D]'
                : isWarn
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-slate-50 border-slate-200/70 text-slate-700'
            }`}
          >
            <p className="font-semibold flex items-center gap-1">
              {isBn && <AlertTriangle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />}
              {isBn ? 'Bottleneck Root Cause' : 'IE Analysis Note'}
            </p>
            <p className="mt-0.5">{sm.bottleneckReason}</p>
            {sm.recommendations.length > 0 && (
              <p className="mt-1 font-medium">
                Recommendation: {sm.recommendations[0]}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 2. Quick Station List Card (mirrors screenshot middle-right list) */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-900">
            Stations ({metrics.stationMetrics.length})
          </h4>
          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
            Takt {metrics.taktTime.toFixed(1)}s
          </span>
        </div>
        <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
          {metrics.stationMetrics.map((item) => {
            const active = item.stationId === selectedStation.id;
            const itemBn = item.status === 'bottleneck';
            return (
              <button
                key={item.stationId}
                onClick={() => onSelectStation(item.stationId)}
                className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                  active
                    ? itemBn
                      ? 'bg-[#FEF2F2]'
                      : 'bg-blue-50/70'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      itemBn
                        ? 'bg-[#DC2626]'
                        : item.status === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-[#0F766E]'
                    }`}
                  />
                  <span className="text-xs font-semibold text-slate-900 truncate">
                    <span className="font-mono text-slate-500 mr-1">{item.code}:</span>
                    {item.name}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0 font-mono text-[11px] tabular-nums">
                  <span className="text-slate-500">{item.operatorCount}p</span>
                  <span
                    className={`font-bold ${
                      itemBn ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                    }`}
                  >
                    {item.effectiveCT.toFixed(1)}s
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Quick Optimizer & What-If Control Card (mirrors screenshot bottom-right card) */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
        <div>
          <h4 className="text-xs font-bold text-slate-900">
            Line Balance Optimizer
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
            Test target Takt Time or open optimization scenarios for human approval.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-medium text-slate-700">Target Takt Time</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {metrics.taktTime.toFixed(1)}s
            </span>
          </div>
          <input
            type="range"
            min={14}
            max={34}
            step={0.5}
            disabled={!canEditTarget}
            value={Math.min(34, Math.max(14, metrics.taktTime))}
            onChange={(e) => onAdjustDailyTargetForTakt(parseFloat(e.target.value))}
            className="w-full accent-[#B91C1C] disabled:opacity-40"
          />
          {!canEditTarget && (
            <p className="text-[10px] text-slate-400 mt-0.5">
              Planner / Group IE / Admin permission required to change Takt target.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            disabled={!canEditTarget}
            onClick={() => onAdjustDailyTargetForTakt(20)}
            className="px-2 py-1.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 transition-colors disabled:opacity-40"
          >
            Peak Shift (20s)
          </button>
          <button
            disabled={!canEditTarget}
            onClick={() => onAdjustDailyTargetForTakt(24)}
            className="px-2 py-1.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 transition-colors disabled:opacity-40"
          >
            Baseline (24s)
          </button>
        </div>

        <button
          onClick={onOpenOptimizer}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Generate Balance Scenarios
        </button>
        <p className="text-[10px] text-slate-500 text-center">
          No recommendation is applied without authorized review & approval.
        </p>
      </div>
    </div>
  );
};
