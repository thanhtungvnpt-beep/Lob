import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Film,
  Lock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  Upload,
} from 'lucide-react';
import {
  ProductionLine,
  StandardCycleTime,
  TimeStudy,
  TimeStudyStatus,
  UserRole,
} from '../types/ie';
import {
  calculateTimeStudyStats,
  canPerform,
} from '../utils/ieCalculations';

interface TimeStudyModuleProps {
  line: ProductionLine;
  timeStudies: TimeStudy[];
  standardCTs: StandardCycleTime[];
  currentRole: UserRole;
  currentUserName: string;
  onCreateTimeStudy: (stationId: string, operationId: string, notes: string) => void;
  onAddObservation: (
    studyId: string,
    seconds: number,
    operatorCount: number,
    isAbnormal: boolean,
    abnormalReason?: string,
    breakdown?: { manualSeconds?: number; machineSeconds?: number; waitSeconds?: number }
  ) => void;
  onToggleAbnormal: (studyId: string, obsId: string, reason?: string) => void;
  onAddAttachment: (studyId: string, name: string, kind: 'video' | 'document' | 'photo', sizeLabel: string) => void;
  onTransitionStatus: (studyId: string, nextStatus: TimeStudyStatus, comment: string) => void;
}

const WORKFLOW_STEPS: TimeStudyStatus[] = [
  'Draft',
  'Submitted',
  'Production Leader Confirmed',
  'Group IE Verified',
  'Approved',
];

export const TimeStudyModule: React.FC<TimeStudyModuleProps> = ({
  line,
  timeStudies,
  standardCTs,
  currentRole,
  onCreateTimeStudy,
  onAddObservation,
  onToggleAbnormal,
  onAddAttachment,
  onTransitionStatus,
}) => {
  const lineStudies = timeStudies.filter((ts) => ts.lineId === line.id);
  const [selectedId, setSelectedId] = useState<string>(lineStudies[0]?.id || '');
  const [showCreate, setShowCreate] = useState(false);
  const [newStationId, setNewStationId] = useState(line.stations[0]?.id || '');
  const [newOpId, setNewOpId] = useState(line.stations[0]?.operations[0]?.id || '');
  const [newNotes, setNewNotes] = useState('');

  // Observation inputs
  const [obsInput, setObsInput] = useState('18.2');
  const [obsManual, setObsManual] = useState('');
  const [obsMachine, setObsMachine] = useState('');
  const [obsWait, setObsWait] = useState('');
  const [obsAbnormal, setObsAbnormal] = useState(false);
  const [obsReason, setObsReason] = useState('');
  const [workflowComment, setWorkflowComment] = useState('');

  // Real interactive stopwatch for IE observation capture
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  useEffect(() => {
    if (!lineStudies.some((s) => s.id === selectedId)) {
      setSelectedId(lineStudies[0]?.id || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line.id, timeStudies.length]);

  useEffect(() => {
    if (timerRunning) {
      startRef.current = performance.now() - timerSeconds * 1000;
      timerRef.current = window.setInterval(() => {
        setTimerSeconds((performance.now() - startRef.current) / 1000);
      }, 50);
    } else if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerRunning]);

  const selectedStudy = lineStudies.find((s) => s.id === selectedId) || null;
  const stats = selectedStudy
    ? calculateTimeStudyStats(selectedStudy.observations)
    : null;

  const canCreate = canPerform(currentRole, 'create_time_study');

  const getAllowedNextAction = (study: TimeStudy): { label: string; next: TimeStudyStatus; permitted: boolean; hint: string } | null => {
    switch (study.status) {
      case 'Draft':
        return {
          label: 'Submit to Production Leader',
          next: 'Submitted',
          permitted: canPerform(currentRole, 'submit_time_study'),
          hint: 'Requires Vendor IE, Group IE, or Admin',
        };
      case 'Submitted':
        return {
          label: 'Confirm CT & Manpower',
          next: 'Production Leader Confirmed',
          permitted: canPerform(currentRole, 'confirm_time_study'),
          hint: 'Requires Production Leader or Admin',
        };
      case 'Production Leader Confirmed':
        return {
          label: 'Verify Standard CT',
          next: 'Group IE Verified',
          permitted: canPerform(currentRole, 'verify_time_study'),
          hint: 'Requires Group IE or Admin',
        };
      case 'Group IE Verified':
        return {
          label: 'Approve & Create New Revision',
          next: 'Approved',
          permitted: canPerform(currentRole, 'approve_time_study'),
          hint: 'Requires Group IE or Admin',
        };
      default:
        return null;
    }
  };

  const handleCaptureStopwatch = () => {
    if (!selectedStudy || timerSeconds <= 0.1) return;
    const val = Math.round(timerSeconds * 100) / 100;
    onAddObservation(selectedStudy.id, val, selectedStudy.operatorCount, false);
    setTimerRunning(false);
    setTimerSeconds(0);
  };

  const newStation = line.stations.find((s) => s.id === newStationId) || line.stations[0];
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Time Study & Standard CT Approval Workflow
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Draft → Submitted → Production Leader Confirmed → Group IE Verified → Approved. Approved standards always create a new revision.
          </p>
        </div>
        <button
          disabled={!canCreate}
          onClick={() => {
            setNewStationId(line.stations[0]?.id || '');
            setNewOpId(line.stations[0]?.operations[0]?.id || '');
            setShowCreate(true);
          }}
          className="flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" />
          New Time Study
        </button>
      </div>

      {/* Create New Time Study Panel */}
      {showCreate && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newStationId || !newOpId) return;
            onCreateTimeStudy(newStationId, newOpId, newNotes);
            setNewNotes('');
            setShowCreate(false);
          }}
          className="bg-teal-50/50 border border-teal-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Station</label>
            <select
              value={newStationId}
              onChange={(e) => {
                setNewStationId(e.target.value);
                const st = line.stations.find((s) => s.id === e.target.value);
                setNewOpId(st?.operations[0]?.id || '');
              }}
              className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-2"
            >
              {line.stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}: {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Operation</label>
            <select
              value={newOpId}
              onChange={(e) => setNewOpId(e.target.value)}
              className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-2"
            >
              {(newStation?.operations || []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.opCode}: {o.name} ({o.standardCT}s)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Measurement Notes</label>
            <input
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Shift condition, jig revision..."
              className="w-full text-xs bg-white border border-slate-300 rounded px-2.5 py-2"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 px-3 py-2 rounded bg-[#0F766E] text-white text-xs font-semibold"
            >
              Create Draft
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3 py-2 rounded border border-slate-300 bg-white text-xs text-slate-600"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Study Queue + Active Study Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900">
                Time Studies ({lineStudies.length})
              </h3>
              <span className="text-[11px] text-slate-500">{line.code}</span>
            </div>
            {lineStudies.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No time studies recorded for this line yet. Click “New Time Study” to begin.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {lineStudies.map((ts) => {
                  const stStats = calculateTimeStudyStats(ts.observations);
                  const active = ts.id === selectedId;
                  return (
                    <button
                      key={ts.id}
                      onClick={() => setSelectedId(ts.id)}
                      className={`w-full text-left px-4 py-3 transition-colors ${
                        active ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {ts.opCode} · Rev {ts.proposedRevision}
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            ts.status === 'Approved'
                              ? 'text-[#0F766E]'
                              : ts.status === 'Improvement Required'
                              ? 'text-[#B91C1C]'
                              : 'text-amber-700'
                          }`}
                        >
                          {ts.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 mt-0.5 truncate">{ts.operationName}</p>
                      <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                        <span>{stStats.validCount} valid / {stStats.count} obs</span>
                        <span>Avg: {stStats.validAverage.toFixed(2)}s</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Revision Ledger */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200">
              <h3 className="text-xs font-bold text-slate-900">
                Approved Standard CT Revisions
              </h3>
            </div>
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto text-[11px]">
              {standardCTs.map((sct) => (
                <div key={sct.id} className="px-4 py-2 flex items-center justify-between">
                  <div>
                    <span className="font-mono font-semibold text-slate-900">
                      {sct.opCode} Rev {sct.revision}
                    </span>
                    <p className="text-[10px] text-slate-500">
                      {sct.approvedBy} · {sct.approvedAt}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <span className="font-bold text-[#0F766E]">{sct.approvedCT.toFixed(1)}s</span>
                    {sct.previousCT !== null && (
                      <p className="text-[10px] text-slate-400">prev {sct.previousCT.toFixed(1)}s</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Detail */}
        <div className="lg:col-span-8">
          {!selectedStudy || !stats ? (
            <div className="bg-white rounded-lg border border-slate-200 p-10 text-center text-sm text-slate-500">
              Select a time study record to record observations and process approvals.
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
              {/* Top Info & Workflow Progress */}
              <div className="px-5 py-4 border-b border-slate-200 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono text-slate-500">
                      {selectedStudy.opCode} · Proposed Revision {selectedStudy.proposedRevision} · Current Std: {selectedStudy.currentStandardCT.toFixed(1)}s
                    </span>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">
                      {selectedStudy.operationName}
                    </h3>
                  </div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded ${
                      selectedStudy.status === 'Approved'
                        ? 'bg-emerald-50 text-[#0F766E] border border-teal-200'
                        : selectedStudy.status === 'Improvement Required'
                        ? 'bg-red-50 text-[#B91C1C] border border-red-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {selectedStudy.status}
                  </span>
                </div>

                {/* Stepper */}
                <div className="grid grid-cols-5 gap-1.5 pt-1">
                  {WORKFLOW_STEPS.map((step, idx) => {
                    const currentIdx = WORKFLOW_STEPS.indexOf(selectedStudy.status);
                    const done = currentIdx > idx || selectedStudy.status === 'Approved';
                    const active = currentIdx === idx;
                    return (
                      <div key={step} className="space-y-1">
                        <div
                          className={`h-1.5 rounded-full ${
                            done
                              ? 'bg-[#0F766E]'
                              : active
                              ? 'bg-blue-600'
                              : 'bg-slate-200'
                          }`}
                        />
                        <p
                          className={`text-[10px] leading-tight truncate ${
                            active ? 'font-bold text-blue-700' : done ? 'font-semibold text-[#0F766E]' : 'text-slate-400'
                          }`}
                          title={step}
                        >
                          {step}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Calculated Stats Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-200 bg-slate-50/70">
                <StatCell label="Valid Avg CT" value={`${stats.validAverage.toFixed(2)}s`} accent />
                <StatCell label="Raw Avg (incl. abnormal)" value={`${stats.rawAverage.toFixed(2)}s`} />
                <StatCell label="Min / Max (valid)" value={`${stats.min.toFixed(1)}s / ${stats.max.toFixed(1)}s`} />
                <StatCell label="Std Deviation" value={`±${stats.stdDev.toFixed(2)}s`} />
              </div>

              {stats.hasBreakdown && (
                <div className="px-5 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                    <span>
                      <strong className="text-[#0F766E]">Người (H/T):</strong>{' '}
                      {stats.avgManual.toFixed(2)}s
                    </span>
                    <span>
                      <strong className="text-blue-700">Máy (M/CT):</strong>{' '}
                      {stats.avgMachine.toFixed(2)}s
                    </span>
                    <span>
                      <strong className="text-amber-700">Chờ (W/T):</strong>{' '}
                      {stats.avgWait.toFixed(2)}s
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      stats.primaryConstraint === 'machine'
                        ? 'text-blue-700'
                        : stats.primaryConstraint === 'manual'
                        ? 'text-[#0F766E]'
                        : 'text-slate-600'
                    }`}
                  >
                    {stats.primaryConstraint === 'machine'
                      ? 'Giới hạn bởi Máy (cần tăng máy/jig)'
                      : stats.primaryConstraint === 'manual'
                      ? 'Giới hạn bởi Người (có thể tách thao tác)'
                      : 'Cân bằng Người – Máy'}
                  </span>
                </div>
              )}

              <div className="p-5 space-y-5">
                {/* Stopwatch + Manual Observation Entry */}
                {selectedStudy.status === 'Draft' && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-slate-900">IE Stopwatch Capture</p>
                        <p className="text-[11px] text-slate-500">Time cycles live or enter observations manually below.</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xl font-mono font-bold text-slate-900 tabular-nums w-20 text-right">
                          {timerSeconds.toFixed(2)}s
                        </span>
                        <button
                          type="button"
                          onClick={() => setTimerRunning((r) => !r)}
                          className={`px-2.5 py-1.5 rounded text-xs font-semibold text-white flex items-center gap-1 ${
                            timerRunning ? 'bg-amber-600' : 'bg-blue-700'
                          }`}
                        >
                          {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          {timerRunning ? 'Stop' : 'Start'}
                        </button>
                        <button
                          type="button"
                          disabled={timerSeconds < 0.2}
                          onClick={handleCaptureStopwatch}
                          className="px-2.5 py-1.5 rounded bg-[#0F766E] text-white text-xs font-semibold disabled:opacity-40"
                        >
                          Log
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTimerRunning(false);
                            setTimerSeconds(0);
                          }}
                          className="p-1.5 rounded border border-slate-300 bg-white text-slate-600"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-2 border-t border-slate-200">
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-semibold text-slate-600">Tổng CT (s)</label>
                        <input
                          type="number"
                          step="0.1"
                          min={0.1}
                          value={obsInput}
                          onChange={(e) => setObsInput(e.target.value)}
                          className="mt-0.5 w-full text-xs font-mono bg-white border border-slate-300 rounded px-2 py-1.5"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-semibold text-[#0F766E]">Người (s)</label>
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          placeholder="H/T"
                          value={obsManual}
                          onChange={(e) => setObsManual(e.target.value)}
                          className="mt-0.5 w-full text-xs font-mono bg-white border border-teal-200 rounded px-2 py-1.5"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-semibold text-blue-700">Máy (s)</label>
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          placeholder="M/CT"
                          value={obsMachine}
                          onChange={(e) => setObsMachine(e.target.value)}
                          className="mt-0.5 w-full text-xs font-mono bg-white border border-blue-200 rounded px-2 py-1.5"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="text-[10px] font-semibold text-amber-700">Chờ</label>
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          placeholder="W/T"
                          value={obsWait}
                          onChange={(e) => setObsWait(e.target.value)}
                          className="mt-0.5 w-full text-xs font-mono bg-white border border-amber-200 rounded px-2 py-1.5"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-semibold text-slate-600">Ghi chú bất thường</label>
                        <input
                          value={obsReason}
                          onChange={(e) => setObsReason(e.target.value)}
                          placeholder="Lý do..."
                          className="mt-0.5 w-full text-xs bg-white border border-slate-300 rounded px-2 py-1.5"
                        />
                      </div>
                      <label className="sm:col-span-1 flex items-center gap-1 text-[11px] text-slate-700 pb-1.5">
                        <input
                          type="checkbox"
                          checked={obsAbnormal}
                          onChange={(e) => setObsAbnormal(e.target.checked)}
                        />
                        NG
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const val = parseFloat(obsInput);
                          if (!Number.isFinite(val) || val <= 0) return;
                          const hasMm = obsManual !== '' || obsMachine !== '' || obsWait !== '';
                          onAddObservation(
                            selectedStudy.id,
                            val,
                            selectedStudy.operatorCount,
                            obsAbnormal,
                            obsReason,
                            hasMm
                              ? {
                                  manualSeconds: parseFloat(obsManual) || 0,
                                  machineSeconds: parseFloat(obsMachine) || 0,
                                  waitSeconds: parseFloat(obsWait) || 0,
                                }
                              : undefined
                          );
                          setObsReason('');
                          setObsManual('');
                          setObsMachine('');
                          setObsWait('');
                          setObsAbnormal(false);
                        }}
                        className="sm:col-span-2 px-3 py-1.5 rounded bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                      >
                        Add Obs
                      </button>
                    </div>
                  </div>
                )}

                {/* Observations Table */}
                <div>
                  <h4 className="text-xs font-bold text-slate-900 mb-2">
                    Recorded Observations ({selectedStudy.observations.length})
                  </h4>
                  <div className="border border-slate-200 rounded-md overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-600">
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-3">Timestamp</th>
                          <th className="py-2 px-3 text-right">Observed CT</th>
                          <th className="py-2 px-3 text-right">Người / Máy / Chờ</th>
                          <th className="py-2 px-3 text-right">Ops</th>
                          <th className="py-2 px-3">Condition / Abnormal Note</th>
                          <th className="py-2 px-3 text-right">Flag</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedStudy.observations.map((obs) => {
                          const hasMm =
                            obs.manualSeconds !== undefined ||
                            obs.machineSeconds !== undefined ||
                            obs.waitSeconds !== undefined;
                          return (
                          <tr
                            key={obs.id}
                            className={obs.isAbnormal ? 'bg-red-50/50' : ''}
                          >
                            <td className="py-2 px-3 font-mono text-slate-500">#{obs.index}</td>
                            <td className="py-2 px-3 font-mono text-slate-500 tabular-nums">{obs.timestamp}</td>
                            <td
                              className={`py-2 px-3 text-right font-mono font-bold tabular-nums ${
                                obs.isAbnormal ? 'line-through text-[#B91C1C]' : 'text-slate-900'
                              }`}
                            >
                              {obs.observedSeconds.toFixed(2)}s
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-[11px] tabular-nums whitespace-nowrap">
                              {hasMm ? (
                                <>
                                  <span className="text-[#0F766E]">{(obs.manualSeconds || 0).toFixed(1)}</span>
                                  <span className="text-slate-300"> / </span>
                                  <span className="text-blue-700">{(obs.machineSeconds || 0).toFixed(1)}</span>
                                  <span className="text-slate-300"> / </span>
                                  <span className="text-amber-700">{(obs.waitSeconds || 0).toFixed(1)}</span>
                                </>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-slate-600">{obs.operatorCount}</td>
                            <td className="py-2 px-3 text-[11px] text-slate-600">
                              {obs.isAbnormal ? (
                                <span className="flex items-center gap-1 text-[#B91C1C] font-medium">
                                  <AlertTriangle className="w-3 h-3" />
                                  {obs.abnormalReason || 'Flagged abnormal (excluded from valid mean)'}
                                </span>
                              ) : (
                                'Normal cycle'
                              )}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <button
                                onClick={() =>
                                  onToggleAbnormal(
                                    selectedStudy.id,
                                    obs.id,
                                    obs.isAbnormal ? undefined : 'Outlier flagged during IE review'
                                  )
                                }
                                className="text-[11px] font-medium text-blue-700 hover:underline"
                              >
                                {obs.isAbnormal ? 'Restore' : 'Flag Abnormal'}
                              </button>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Attachments (documents & videos metadata) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-bold text-slate-900">
                      Supporting Documents & Videos ({selectedStudy.attachments.length})
                    </h4>
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="video/*,image/*,.pdf,.xlsx,.csv"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const kind = file.type.startsWith('video')
                            ? 'video'
                            : file.type.startsWith('image')
                            ? 'photo'
                            : 'document';
                          const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
                          onAddAttachment(
                            selectedStudy.id,
                            file.name,
                            kind,
                            file.size > 1024 * 1024 ? `${sizeMb} MB` : `${Math.round(file.size / 1024)} KB`
                          );
                          e.target.value = '';
                        }}
                      />
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Upload className="w-3 h-3" /> Attach Reference
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedStudy.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-slate-50 border border-slate-200 text-xs"
                      >
                        {att.kind === 'video' ? (
                          <Film className="w-3.5 h-3.5 text-blue-600" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span className="font-medium text-slate-800">{att.name}</span>
                        <span className="text-[10px] font-mono text-slate-400">{att.sizeLabel}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Approval Action Bar */}
                {(() => {
                  const action = getAllowedNextAction(selectedStudy);
                  if (!action) return null;
                  return (
                    <div className="pt-3 border-t border-slate-200 space-y-2.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Approval Review Comment
                      </label>
                      <input
                        value={workflowComment}
                        onChange={(e) => setWorkflowComment(e.target.value)}
                        placeholder="Add verification note, line condition, or rejection reason..."
                        className="w-full text-xs border border-slate-300 rounded px-3 py-2"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            disabled={!action.permitted}
                            onClick={() => {
                              onTransitionStatus(
                                selectedStudy.id,
                                action.next,
                                workflowComment || `${action.next} by ${currentRole}`
                              );
                              setWorkflowComment('');
                            }}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold disabled:opacity-40"
                          >
                            {selectedStudy.status === 'Draft' ? (
                              <Send className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            {action.label}
                          </button>

                          {selectedStudy.status !== 'Draft' && (
                            <button
                              disabled={!action.permitted}
                              onClick={() => {
                                onTransitionStatus(
                                  selectedStudy.id,
                                  'Improvement Required',
                                  workflowComment || 'Returned for additional observations / Kaizen.'
                                );
                                setWorkflowComment('');
                              }}
                              className="px-3 py-2 rounded-md border border-red-200 text-[#B91C1C] hover:bg-red-50 text-xs font-semibold disabled:opacity-40"
                            >
                              Mark Improvement Required
                            </button>
                          )}
                        </div>
                        {!action.permitted && (
                          <span className="flex items-center gap-1 text-[11px] text-amber-700">
                            <Lock className="w-3 h-3" /> {action.hint} (current: {currentRole})
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Approval History */}
                <div className="pt-2 border-t border-slate-100">
                  <h4 className="text-xs font-bold text-slate-900 mb-2">
                    Approval History
                  </h4>
                  <div className="space-y-1.5">
                    {selectedStudy.approvalHistory.map((ah) => (
                      <div
                        key={ah.id}
                        className="flex flex-wrap items-baseline justify-between gap-2 text-[11px] bg-slate-50 rounded px-3 py-2 border border-slate-100"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{ah.actorName}</span>
                          <span className="text-slate-400"> ({ah.actorRole})</span>
                          <span className="mx-1.5 text-slate-400">→</span>
                          <span className="font-semibold text-[#0F766E]">{ah.toStatus}</span>
                          {ah.comment && (
                            <span className="text-slate-600"> — “{ah.comment}”</span>
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                          {ah.timestamp}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const StatCell: React.FC<{ label: string; value: string; accent?: boolean }> = ({
  label,
  value,
  accent,
}) => (
  <div className="px-4 py-2.5">
    <p className="text-[10px] font-medium text-slate-500">{label}</p>
    <p
      className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
        accent ? 'text-[#0F766E]' : 'text-slate-900'
      }`}
    >
      {value}
    </p>
  </div>
);
