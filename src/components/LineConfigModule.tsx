import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Lock,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import {
  AutomationMode,
  LineComputedMetrics,
  Operation,
  ProductionLine,
  Station,
  UserRole,
} from '../types/ie';
import { canPerform } from '../utils/ieCalculations';

interface LineConfigModuleProps {
  line: ProductionLine;
  metrics: LineComputedMetrics;
  currentRole: UserRole;
  onUpdateLineParams: (params: {
    dailyTarget: number;
    availableWorkingTime: number;
    shifts: number;
    maxLineOperators: number;
    targetLobPercent: number;
  }) => void;
  onCreateNewLine: (name: string, code: string, dailyTarget: number, availableTime: number) => void;
  onAddStation: (
    code: string,
    name: string,
    operatorCount: number,
    machineName: string,
    automationMode?: AutomationMode
  ) => void;
  onDeleteStation: (stationId: string) => void;
  onMoveStation: (stationId: string, direction: 'up' | 'down') => void;
  onUpdateStation: (
    stationId: string,
    patch: Partial<Pick<Station, 'name' | 'operatorCount' | 'maxOperators' | 'automationMode'>>
  ) => void;
  onAddOperation: (stationId: string, op: Omit<Operation, 'id' | 'stationId' | 'sequence'>) => void;
  onUpdateOperation: (stationId: string, opId: string, patch: Partial<Operation>) => void;
  onDeleteOperation: (stationId: string, opId: string) => void;
  onMoveOperation: (stationId: string, opId: string, direction: 'up' | 'down') => void;
}

export const LineConfigModule: React.FC<LineConfigModuleProps> = ({
  line,
  metrics,
  currentRole,
  onUpdateLineParams,
  onCreateNewLine,
  onAddStation,
  onDeleteStation,
  onMoveStation,
  onUpdateStation,
  onAddOperation,
  onUpdateOperation,
  onDeleteOperation,
  onMoveOperation,
}) => {
  const canEdit = canPerform(currentRole, 'edit_line_config');
  const canEditTarget = canPerform(currentRole, 'edit_target');

  const [dailyTarget, setDailyTarget] = useState(line.dailyTarget);
  const [availableWorkingTime, setAvailableWorkingTime] = useState(line.availableWorkingTime);
  const [shifts, setShifts] = useState(line.shifts);
  const [maxLineOperators, setMaxLineOperators] = useState(line.maxLineOperators);
  const [targetLobPercent, setTargetLobPercent] = useState(line.targetLobPercent);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // Sync form when switching lines
  React.useEffect(() => {
    setDailyTarget(line.dailyTarget);
    setAvailableWorkingTime(line.availableWorkingTime);
    setShifts(line.shifts);
    setMaxLineOperators(line.maxLineOperators);
    setTargetLobPercent(line.targetLobPercent);
  }, [line.id, line.dailyTarget, line.availableWorkingTime, line.shifts, line.maxLineOperators, line.targetLobPercent]);

  // New Line Modal
  const [showNewLine, setShowNewLine] = useState(false);
  const [newLineCode, setNewLineCode] = useState('Line 03');
  const [newLineName, setNewLineName] = useState('');
  const [newLineTarget, setNewLineTarget] = useState(800);
  const [newLineTime, setNewLineTime] = useState(19200);

  // New Station Form
  const [showAddStation, setShowAddStation] = useState(false);
  const [stCode, setStCode] = useState(`ST-0${line.stations.length + 1}`);
  const [stName, setStName] = useState('');
  const [stOps, setStOps] = useState(1);
  const [stMachine, setStMachine] = useState('Standard Assembly Jig');
  const [stAutomation, setStAutomation] = useState<AutomationMode>('Manual');

  // Expanded station for OP editing
  const [expandedStationId, setExpandedStationId] = useState<string>(line.stations[0]?.id || '');
  const [addingOpStationId, setAddingOpStationId] = useState<string | null>(null);
  const [opForm, setOpForm] = useState({
    opCode: 'OP-9001',
    name: '',
    standardCT: 10,
    actualCT: 10,
    requiredOperators: 1,
    isParallelizable: true,
    machineLimited: false,
    machineName: 'ESD Workbench',
    requiredSkill: 'Assembly L1',
    inputItem: 'Sub-Assembly',
    outputItem: 'Processed Unit',
    qualityCheck: false,
  });

  const handleSaveLine = (e: React.FormEvent) => {
    e.preventDefault();
    if (dailyTarget <= 0 || availableWorkingTime <= 0) return;
    onUpdateLineParams({
      dailyTarget,
      availableWorkingTime,
      shifts,
      maxLineOperators,
      targetLobPercent,
    });
    setSavedBanner('Line parameters saved and KPIs recalculated.');
    window.setTimeout(() => setSavedBanner(null), 2600);
  };

  const handleCreateStation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stCode.trim() || !stName.trim()) return;
    onAddStation(
      stCode.trim(),
      stName.trim(),
      stOps,
      stMachine.trim() || 'Assembly Jig',
      stAutomation
    );
    setStName('');
    setStAutomation('Manual');
    setStCode(`ST-0${line.stations.length + 2}`);
    setShowAddStation(false);
  };

  const handleCreateOp = (e: React.FormEvent, stationId: string) => {
    e.preventDefault();
    if (!opForm.opCode.trim() || !opForm.name.trim() || opForm.standardCT <= 0) return;
    onAddOperation(stationId, {
      ...opForm,
      opCode: opForm.opCode.trim(),
      name: opForm.name.trim(),
      revision: 1,
      colorToken: '#0F766E',
    });
    setOpForm((prev) => ({ ...prev, name: '', opCode: `OP-${Math.floor(1000 + Math.random() * 8999)}` }));
    setAddingOpStationId(null);
  };

  const previewTakt =
    dailyTarget > 0 ? Math.round((availableWorkingTime / dailyTarget) * 10) / 10 : 0;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Line Configuration — {line.name}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure daily target, shift time, stations, operations, parallelization rules, and equipment.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!canEdit && (
            <span className="flex items-center gap-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-md">
              <Lock className="w-3.5 h-3.5" /> Read-only ({currentRole})
            </span>
          )}
          <button
            disabled={!canEdit}
            onClick={() => setShowNewLine(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
            New Production Line
          </button>
        </div>
      </div>

      {/* Line Parameters Form */}
      <form
        onSubmit={handleSaveLine}
        className="bg-white rounded-lg border border-slate-200 p-4 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Production Target & Takt Parameters
          </h3>
          <span className="text-xs font-mono font-bold text-[#0F766E] tabular-nums">
            Calculated Takt Time: {previewTakt.toFixed(1)}s / unit
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <FieldNumber
            label="Daily Target (units)"
            value={dailyTarget}
            min={50}
            max={10000}
            disabled={!canEditTarget}
            onChange={setDailyTarget}
          />
          <FieldNumber
            label="Net Available Time (sec)"
            value={availableWorkingTime}
            min={1800}
            max={86400}
            step={600}
            disabled={!canEditTarget}
            onChange={setAvailableWorkingTime}
          />
          <FieldNumber
            label="Shifts / Day"
            value={shifts}
            min={1}
            max={3}
            disabled={!canEdit}
            onChange={setShifts}
          />
          <FieldNumber
            label="Max Line Operators"
            value={maxLineOperators}
            min={1}
            max={40}
            disabled={!canEdit}
            onChange={setMaxLineOperators}
          />
          <FieldNumber
            label="Target LOB (%)"
            value={targetLobPercent}
            min={50}
            max={98}
            step={0.5}
            disabled={!canEdit}
            onChange={setTargetLobPercent}
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-slate-500">
            Formula: Takt Time = Net Available Production Time ÷ Daily Production Target
          </p>
          <div className="flex items-center gap-3">
            {savedBanner && (
              <span className="text-xs font-semibold text-[#0F766E]">{savedBanner}</span>
            )}
            <button
              type="submit"
              disabled={!canEdit && !canEditTarget}
              className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors disabled:opacity-40"
            >
              <Save className="w-3.5 h-3.5" />
              Save Line Parameters
            </button>
          </div>
        </div>
      </form>

      {/* Stations & Operations Manager */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Stations & Operations ({line.stations.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              Mark an operation as Parallelizable only when multiple operators can genuinely split its work content.
            </p>
          </div>
          <button
            disabled={!canEdit}
            onClick={() => {
              setStCode(`ST-${String(line.stations.length + 1).padStart(2, '0')}`);
              setShowAddStation((v) => !v);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Station
          </button>
        </div>

        {/* Line Automation Rate Summary Strip */}
        <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-slate-900">Tỉ lệ tự động hóa Line:</span>
              <span className="font-mono text-[11px] tabular-nums text-slate-700">
                Theo số trạm:{' '}
                <strong className="text-blue-700">Auto {metrics.automationStats.stationAutoPercent}%</strong>
                {' · '}
                <strong className="text-amber-700">Semi {metrics.automationStats.stationSemiPercent}%</strong>
                {' · '}
                <strong className="text-slate-600">Manual {metrics.automationStats.stationManualPercent}%</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span className="font-mono text-[11px] tabular-nums text-slate-700">
                Theo thời gian (CT):{' '}
                <strong className="text-blue-700">Auto {metrics.automationStats.workContentAutoPercent}%</strong>
                {' · '}
                <strong className="text-amber-700">Semi {metrics.automationStats.workContentSemiPercent}%</strong>
                {' · '}
                <strong className="text-slate-600">Manual {metrics.automationStats.workContentManualPercent}%</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-semibold text-[#0F766E] tabular-nums">
                {metrics.automationStats.autoCount} Auto · {metrics.automationStats.semiAutoCount} Semi · {metrics.automationStats.manualCount} Manual
                {' '} (Quy đổi: {metrics.automationStats.weightedAutoPercent}%)
              </span>
              <button
                type="button"
                onClick={() => {
                  const rows = metrics.stationMetrics
                    .filter((sm) => sm.automationMode === 'Auto')
                    .map((sm) => {
                      const raw = line.stations.find((s) => s.id === sm.stationId)!;
                      return [
                        line.code,
                        sm.code,
                        sm.name,
                        sm.automationMode,
                        raw.automationMode ? 'Khai báo' : 'Suy luận',
                        raw.machine.code,
                        raw.machine.name,
                        raw.machine.type,
                        raw.machine.quantity,
                        sm.operatorCount,
                        sm.workContent.toFixed(1),
                        sm.effectiveCT.toFixed(1),
                      ];
                    });
                  dataService.exportCsv(
                    `auto_stations_${line.code.toLowerCase().replace(/\s+/g, '_')}.csv`,
                    ['Line', 'Station Code', 'Station Name', 'Automation Mode', 'Source', 'Machine Code', 'Machine Name', 'Machine Type', 'Machine Qty', 'Operators', 'Work CT (s)', 'Eff CT (s)'],
                    rows
                  );
                }}
                disabled={metrics.automationStats.autoCount === 0}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[10px] font-semibold text-blue-800 disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3 h-3" /> Xuất trạm Auto ({metrics.automationStats.autoCount})
              </button>
            </div>
          </div>
          <div className="h-2 w-full rounded-full overflow-hidden bg-slate-200 flex">
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{ width: `${metrics.automationStats.workContentAutoPercent}%` }}
              title={`Auto: ${metrics.automationStats.autoWorkContent}s (${metrics.automationStats.workContentAutoPercent}%)`}
            />
            <div
              className="h-full bg-amber-500 transition-all duration-300"
              style={{ width: `${metrics.automationStats.workContentSemiPercent}%` }}
              title={`Semi-Auto: ${metrics.automationStats.semiAutoWorkContent}s (${metrics.automationStats.workContentSemiPercent}%)`}
            />
            <div
              className="h-full bg-slate-400 transition-all duration-300"
              style={{ width: `${metrics.automationStats.workContentManualPercent}%` }}
              title={`Manual: ${metrics.automationStats.manualWorkContent}s (${metrics.automationStats.workContentManualPercent}%)`}
            />
          </div>
          <p className="text-[10px] text-slate-500">
            Thanh tỉ lệ tính theo <strong>Work Content (Standard CT)</strong>. Đổi chế độ từng trạm (Manual / Semi-Auto / Auto) ngay trên từng dòng bên dưới để cập nhật tức thì.
          </p>
        </div>

        {/* Inline Add Station Form */}
        {showAddStation && (
          <form
            onSubmit={handleCreateStation}
            className="px-4 py-3 bg-teal-50/50 border-b border-teal-200 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Code</label>
              <input
                value={stCode}
                onChange={(e) => setStCode(e.target.value)}
                required
                className="w-full text-xs font-mono bg-white border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Station Name</label>
              <input
                value={stName}
                onChange={(e) => setStName(e.target.value)}
                placeholder="e.g. Back Cover Seal"
                required
                className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Automation Mode</label>
              <select
                value={stAutomation}
                onChange={(e) => setStAutomation(e.target.value as AutomationMode)}
                className="w-full text-xs font-semibold bg-white border border-slate-300 rounded px-2.5 py-1.5"
              >
                <option value="Manual">Manual</option>
                <option value="Semi-Auto">Semi-Auto</option>
                <option value="Auto">Auto</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Equipment</label>
              <input
                value={stMachine}
                onChange={(e) => setStMachine(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                className="flex-1 px-3 py-1.5 rounded bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D9488]"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setShowAddStation(false)}
                className="px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs font-medium text-slate-600"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-200">
          {line.stations
            .slice()
            .sort((a, b) => a.sequence - b.sequence)
            .map((st, idx) => {
              const sm = metrics.stationMetrics.find((m) => m.stationId === st.id);
              const isExpanded = expandedStationId === st.id;
              return (
                <div key={st.id} className="bg-white">
                  {/* Station Row */}
                  <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70">
                    <button
                      type="button"
                      onClick={() => setExpandedStationId(isExpanded ? '' : st.id)}
                      className="flex items-center gap-3 min-w-0 text-left flex-1"
                    >
                      <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded shrink-0">
                        {st.code}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{st.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {st.operations.length} op(s) · {st.operatorCount} op(s) ·{' '}
                          {st.machine.name} (×{st.machine.quantity}) · Eff CT{' '}
                          <span
                            className={
                              sm?.status === 'bottleneck'
                                ? 'text-[#B91C1C] font-bold'
                                : 'text-[#0F766E] font-bold'
                            }
                          >
                            {sm?.effectiveCT.toFixed(1)}s
                          </span>
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        aria-label={`Automation mode for ${st.code}`}
                        disabled={!canEdit}
                        value={sm?.automationMode || 'Manual'}
                        onChange={(e) =>
                          onUpdateStation(st.id, {
                            automationMode: e.target.value as AutomationMode,
                          })
                        }
                        className={`text-[11px] font-semibold rounded border px-2 py-1 disabled:opacity-60 ${
                          sm?.automationMode === 'Auto'
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : sm?.automationMode === 'Semi-Auto'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        <option value="Manual">Manual</option>
                        <option value="Semi-Auto">Semi-Auto</option>
                        <option value="Auto">Auto</option>
                      </select>
                      <button
                        disabled={!canEdit || idx === 0}
                        onClick={() => onMoveStation(st.id, 'up')}
                        className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                        title="Move station earlier"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        disabled={!canEdit || idx === line.stations.length - 1}
                        onClick={() => onMoveStation(st.id, 'down')}
                        className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                        title="Move station later"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setExpandedStationId(isExpanded ? '' : st.id)}
                        className="px-2.5 py-1.5 rounded border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {isExpanded ? 'Hide Ops' : 'Manage Ops'}
                      </button>
                      <button
                        disabled={!canEdit || line.stations.length <= 2}
                        onClick={() => onDeleteStation(st.id)}
                        className="p-1.5 rounded border border-red-200 text-[#B91C1C] hover:bg-red-50 disabled:opacity-30"
                        title="Delete station"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Operations Table */}
                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 bg-slate-50/70 border-t border-slate-100 space-y-3">
                      {/* Quick Station Inline Rename, Automation Mode & Operators */}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="text-[10px] font-semibold text-slate-500">Station Name</label>
                          <input
                            value={st.name}
                            disabled={!canEdit}
                            onChange={(e) => onUpdateStation(st.id, { name: e.target.value })}
                            className="mt-0.5 w-full text-xs font-medium bg-white border border-slate-200 rounded px-2.5 py-1.5 disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-slate-500">Automation Mode</label>
                          <select
                            value={sm?.automationMode || 'Manual'}
                            disabled={!canEdit}
                            onChange={(e) =>
                              onUpdateStation(st.id, {
                                automationMode: e.target.value as AutomationMode,
                              })
                            }
                            className="mt-0.5 w-full text-xs font-semibold bg-white border border-slate-200 rounded px-2.5 py-1.5 disabled:opacity-60"
                          >
                            <option value="Manual">Manual (Thủ công)</option>
                            <option value="Semi-Auto">Semi-Auto (Bán tự động)</option>
                            <option value="Auto">Auto (Tự động)</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-slate-500">Assigned Operators</label>
                          <input
                            type="number"
                            min={1}
                            max={st.maxOperators}
                            value={st.operatorCount}
                            disabled={!canEdit}
                            onChange={(e) =>
                              onUpdateStation(st.id, {
                                operatorCount: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="mt-0.5 w-full text-xs font-mono bg-white border border-slate-200 rounded px-2.5 py-1.5 disabled:opacity-60"
                          />
                        </div>
                        <div className="flex items-end">
                          <button
                            disabled={!canEdit}
                            onClick={() => {
                              setAddingOpStationId(st.id);
                              setOpForm((f) => ({
                                ...f,
                                opCode: `OP-0${idx + 1}0${st.operations.length + 1}`,
                                machineName: st.machine.name,
                              }));
                            }}
                            className="w-full sm:w-auto flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Operation
                          </button>
                        </div>
                      </div>

                      {/* Add Operation Form */}
                      {addingOpStationId === st.id && (
                        <form
                          onSubmit={(e) => handleCreateOp(e, st.id)}
                          className="p-3 bg-white border border-teal-300 rounded-md grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
                        >
                          <div>
                            <label className="text-[10px] font-semibold text-slate-600">OP Code</label>
                            <input
                              value={opForm.opCode}
                              onChange={(e) => setOpForm({ ...opForm, opCode: e.target.value })}
                              required
                              className="mt-0.5 w-full text-xs font-mono border border-slate-300 rounded px-2 py-1"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[10px] font-semibold text-slate-600">Operation Name</label>
                            <input
                              value={opForm.name}
                              onChange={(e) => setOpForm({ ...opForm, name: e.target.value })}
                              placeholder="e.g. Gasket check"
                              required
                              className="mt-0.5 w-full text-xs border border-slate-300 rounded px-2 py-1"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-semibold text-slate-600">Std CT (s)</label>
                            <input
                              type="number"
                              step="0.1"
                              min={0.5}
                              value={opForm.standardCT}
                              onChange={(e) =>
                                setOpForm({
                                  ...opForm,
                                  standardCT: parseFloat(e.target.value) || 0,
                                  actualCT: parseFloat(e.target.value) || 0,
                                })
                              }
                              required
                              className="mt-0.5 w-full text-xs font-mono border border-slate-300 rounded px-2 py-1"
                            />
                          </div>
                          <div className="flex flex-col gap-1 text-[10px]">
                            <label className="flex items-center gap-1.5 font-medium text-slate-700">
                              <input
                                type="checkbox"
                                checked={opForm.isParallelizable}
                                onChange={(e) => setOpForm({ ...opForm, isParallelizable: e.target.checked })}
                              />
                              Parallelizable
                            </label>
                            <label className="flex items-center gap-1.5 font-medium text-slate-700">
                              <input
                                type="checkbox"
                                checked={opForm.machineLimited}
                                onChange={(e) => setOpForm({ ...opForm, machineLimited: e.target.checked })}
                              />
                              Fixture-capped
                            </label>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="submit"
                              className="flex-1 px-2.5 py-1.5 rounded bg-[#0F766E] text-white text-xs font-semibold"
                            >
                              Add
                            </button>
                            <button
                              type="button"
                              onClick={() => setAddingOpStationId(null)}
                              className="px-2 py-1.5 rounded border border-slate-300 text-xs text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Ops Table */}
                      <div className="overflow-x-auto border border-slate-200 rounded-md bg-white">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-600">
                              <th className="py-2 px-3">OP Code</th>
                              <th className="py-2 px-3">Operation Name</th>
                              <th className="py-2 px-2 text-right">Std CT (s)</th>
                              <th className="py-2 px-2 text-right">Act CT (s)</th>
                              <th className="py-2 px-2 text-center">Parallel</th>
                              <th className="py-2 px-2 text-center">Fixture Cap</th>
                              <th className="py-2 px-2">Skill / Input → Output</th>
                              <th className="py-2 px-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {st.operations
                              .slice()
                              .sort((a, b) => a.sequence - b.sequence)
                              .map((op, opIdx) => (
                                <tr key={op.id} className="hover:bg-slate-50/70">
                                  <td className="py-2 px-3 font-mono font-semibold text-slate-700 whitespace-nowrap">
                                    {op.opCode}
                                    <span className="text-[10px] text-slate-400 ml-1">r{op.revision}</span>
                                  </td>
                                  <td className="py-2 px-3 font-medium text-slate-900 min-w-[180px]">
                                    {op.name}
                                  </td>
                                  <td className="py-2 px-2 text-right">
                                    <input
                                      type="number"
                                      step="0.5"
                                      min={0.5}
                                      disabled={!canEdit}
                                      value={op.standardCT}
                                      onChange={(e) =>
                                        onUpdateOperation(st.id, op.id, {
                                          standardCT: Math.max(0.5, parseFloat(e.target.value) || 0.5),
                                        })
                                      }
                                      className="w-16 text-right font-mono font-semibold border border-slate-200 rounded px-1.5 py-0.5 tabular-nums disabled:opacity-60"
                                    />
                                  </td>
                                  <td className="py-2 px-2 text-right font-mono text-slate-600 tabular-nums">
                                    {op.actualCT.toFixed(1)}s
                                  </td>
                                  <td className="py-2 px-2 text-center">
                                    <input
                                      type="checkbox"
                                      disabled={!canEdit}
                                      checked={op.isParallelizable}
                                      onChange={(e) =>
                                        onUpdateOperation(st.id, op.id, {
                                          isParallelizable: e.target.checked,
                                        })
                                      }
                                      title="Allow dividing CT by operator quantity"
                                    />
                                  </td>
                                  <td className="py-2 px-2 text-center">
                                    <input
                                      type="checkbox"
                                      disabled={!canEdit || !op.isParallelizable}
                                      checked={op.machineLimited}
                                      onChange={(e) =>
                                        onUpdateOperation(st.id, op.id, {
                                          machineLimited: e.target.checked,
                                        })
                                      }
                                      title="Cap parallelization by station machine count"
                                    />
                                  </td>
                                  <td className="py-2 px-2 text-[10px] text-slate-500">
                                    <div className="font-medium text-slate-700">{op.requiredSkill}</div>
                                    <div className="truncate max-w-[180px]">
                                      {op.inputItem} → {op.outputItem}
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        disabled={!canEdit || opIdx === 0}
                                        onClick={() => onMoveOperation(st.id, op.id, 'up')}
                                        className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        disabled={!canEdit || opIdx === st.operations.length - 1}
                                        onClick={() => onMoveOperation(st.id, op.id, 'down')}
                                        className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"
                                      >
                                        <ArrowDown className="w-3 h-3" />
                                      </button>
                                      <button
                                        disabled={!canEdit || st.operations.length <= 1}
                                        onClick={() => onDeleteOperation(st.id, op.id)}
                                        className="p-1 rounded text-[#B91C1C] hover:bg-red-50 disabled:opacity-30"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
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
            })}
        </div>
      </div>

      {/* New Production Line Modal */}
      {showNewLine && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Create Production Line</h3>
              <button onClick={() => setShowNewLine(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newLineCode.trim() || !newLineName.trim()) return;
                onCreateNewLine(newLineName.trim(), newLineCode.trim(), newLineTarget, newLineTime);
                setNewLineName('');
                setShowNewLine(false);
              }}
              className="p-4 space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Line Code</label>
                <input
                  value={newLineCode}
                  onChange={(e) => setNewLineCode(e.target.value)}
                  required
                  className="w-full text-xs font-mono border border-slate-300 rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Line Name</label>
                <input
                  value={newLineName}
                  onChange={(e) => setNewLineName(e.target.value)}
                  placeholder="e.g. G23 Final Assembly Line"
                  required
                  className="w-full text-xs border border-slate-300 rounded px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FieldNumber
                  label="Daily Target (units)"
                  value={newLineTarget}
                  min={100}
                  max={5000}
                  onChange={setNewLineTarget}
                />
                <FieldNumber
                  label="Available Time (sec)"
                  value={newLineTime}
                  min={3600}
                  max={86400}
                  step={600}
                  onChange={setNewLineTime}
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewLine(false)}
                  className="px-3 py-2 rounded border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold"
                >
                  Create Line
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const FieldNumber: React.FC<{
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}> = ({ label, value, min, max, step = 1, disabled, onChange }) => (
  <div>
    <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
      className="w-full text-xs font-mono font-semibold text-slate-900 tabular-nums bg-white border border-slate-200 rounded px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] disabled:bg-slate-50 disabled:text-slate-500"
    />
  </div>
);
