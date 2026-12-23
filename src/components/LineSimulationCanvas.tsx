import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  Layers,
  Package,
  Pause,
  Play,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  InspectorMode,
  LineComputedMetrics,
  ProductionLine,
  StationComputedMetrics,
} from '../types/ie';

interface LineSimulationCanvasProps {
  line: ProductionLine;
  metrics: LineComputedMetrics;
  selectedStationId: string;
  inspectorMode: InspectorMode;
  onSelectElement: (stationId: string, mode: InspectorMode) => void;
  onSimulatedUnitsChange: (units: number) => void;
}

const SPEED_OPTIONS = [0.5, 1, 2, 4, 8];

export const LineSimulationCanvas: React.FC<LineSimulationCanvasProps> = ({
  line,
  metrics,
  selectedStationId,
  inspectorMode,
  onSelectElement,
  onSimulatedUnitsChange,
}) => {
  const [isRunning, setIsRunning] = useState(true);
  const [speed, setSpeed] = useState(2);
  const [showOperators, setShowOperators] = useState(true);
  const [showMachines, setShowMachines] = useState(true);
  const [showWip, setShowWip] = useState(true);
  const [showAlerts, setShowAlerts] = useState(true);

  // Simulation visual state updated smoothly at ~15-20 fps (lightweight DOM, 2D only)
  const [simElapsed, setSimElapsed] = useState(0);
  const [completedUnits, setCompletedUnits] = useState(0);
  const [stationProgress, setStationProgress] = useState<number[]>([]);
  const [stationBusy, setStationBusy] = useState<boolean[]>([]);
  const [stationQueue, setStationQueue] = useState<number[]>([]);
  const [inTransit, setInTransit] = useState<Array<{ id: number; afterStation: number; progress: number }>>([]);

  const stateRef = useRef({
    elapsed: 0,
    spawnTimer: 0,
    nextId: 1,
    completed: 0,
    busy: [] as boolean[],
    procElapsed: [] as number[],
    queue: [] as number[],
    transit: [] as Array<{ id: number; afterStation: number; progress: number }>,
  });

  const metricsRef = useRef(metrics);
  metricsRef.current = metrics;

  const lineIdRef = useRef(line.id);

  const resetSimulation = () => {
    const count = Math.max(1, metricsRef.current.stationMetrics.length);
    // Seed initial WIP realistic queue matching station buffers so user immediately sees motion & queuing
    const initialQueue = metricsRef.current.stationMetrics.map((sm) =>
      sm.status === 'bottleneck' ? Math.min(6, Math.max(2, Math.round(sm.taktVariance))) : 0
    );
    stateRef.current = {
      elapsed: 0,
      spawnTimer: 0,
      nextId: 10,
      completed: 0,
      busy: Array(count).fill(true),
      procElapsed: Array(count)
        .fill(0)
        .map((_, idx) => idx * 2.1),
      queue: initialQueue,
      transit: [
        { id: 1, afterStation: 0, progress: 0.4 },
        { id: 2, afterStation: 1, progress: 0.6 },
      ],
    };
    setSimElapsed(0);
    setCompletedUnits(0);
    setStationProgress(Array(count).fill(0));
    setStationBusy(Array(count).fill(true));
    setStationQueue(initialQueue);
    setInTransit(stateRef.current.transit);
    onSimulatedUnitsChange(0);
  };

  useEffect(() => {
    if (lineIdRef.current !== line.id || stateRef.current.busy.length !== metrics.stationMetrics.length) {
      lineIdRef.current = line.id;
      resetSimulation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line.id, metrics.stationMetrics.length]);

  useEffect(() => {
    resetSimulation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    let lastTime = performance.now();
    const tickMs = 80;
    const interval = window.setInterval(() => {
      const now = performance.now();
      const dtReal = Math.min(0.25, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      const smList = metricsRef.current.stationMetrics;
      const n = smList.length;
      if (n === 0) return;

      const dtSim = dtReal * speed;
      s.elapsed += dtSim;

      // Feed new material at roughly Takt pace so bottlenecks naturally build WIP queue
      const feedInterval = Math.max(4, metricsRef.current.taktTime);
      s.spawnTimer += dtSim;
      if (s.spawnTimer >= feedInterval) {
        s.spawnTimer -= feedInterval;
        if (s.queue[0] < 12) {
          s.queue[0] += 1;
        }
      }

      // Advance moving workpieces along conveyor transit segments between stations
      const nextTransit: typeof s.transit = [];
      for (const wp of s.transit) {
        const np = wp.progress + dtSim / 2.2;
        if (np >= 1) {
          const targetIdx = wp.afterStation + 1;
          if (targetIdx < n) {
            s.queue[targetIdx] = Math.min(12, (s.queue[targetIdx] || 0) + 1);
          } else {
            s.completed += 1;
          }
        } else {
          nextTransit.push({ ...wp, progress: np });
        }
      }
      s.transit = nextTransit;

      // Process each station based on its REAL effective Cycle Time
      const nextProgress: number[] = [];
      for (let i = 0; i < n; i++) {
        const ct = Math.max(2, smList[i].effectiveCT);
        if (!s.busy[i] && s.queue[i] > 0) {
          s.queue[i] -= 1;
          s.busy[i] = true;
          s.procElapsed[i] = 0;
        }
        if (s.busy[i]) {
          s.procElapsed[i] += dtSim;
          if (s.procElapsed[i] >= ct) {
            s.procElapsed[i] = 0;
            s.busy[i] = false;
            if (i < n - 1) {
              s.transit.push({ id: s.nextId++, afterStation: i, progress: 0 });
            } else {
              s.completed += 1;
            }
            // Immediately pull next from queue if waiting
            if (s.queue[i] > 0) {
              s.queue[i] -= 1;
              s.busy[i] = true;
            }
          }
          nextProgress.push(Math.min(1, s.procElapsed[i] / ct));
        } else {
          nextProgress.push(0);
        }
      }

      setSimElapsed(s.elapsed);
      setCompletedUnits(s.completed);
      setStationProgress(nextProgress);
      setStationBusy([...s.busy]);
      setStationQueue([...s.queue]);
      setInTransit([...s.transit]);
      onSimulatedUnitsChange(s.completed);
    }, tickMs);

    return () => window.clearInterval(interval);
  }, [isRunning, speed, onSimulatedUnitsChange]);

  const formatClock = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const totalWipOnLine =
    stationQueue.reduce((a, b) => a + b, 0) +
    stationBusy.filter(Boolean).length +
    inTransit.length;

  const conveyorDuration = `${Math.max(0.35, 2.2 / speed)}s`;

  const getStationColors = (sm: StationComputedMetrics, isSelected: boolean) => {
    if (sm.status === 'bottleneck') {
      return {
        border: isSelected ? 'border-[#991B1B] ring-2 ring-red-200' : 'border-[#DC2626]',
        ringColor: '#DC2626',
        ringTrack: '#FEE2E2',
        footerBg: isSelected ? 'bg-[#7F1D1D] text-white' : 'bg-[#0F172A] text-white',
        ctText: 'text-[#B91C1C]',
        cardBg: 'bg-white',
        wipColor: 'bg-[#DC2626]',
      };
    }
    if (sm.status === 'warning') {
      return {
        border: isSelected ? 'border-amber-600 ring-2 ring-amber-200' : 'border-amber-400',
        ringColor: '#D97706',
        ringTrack: '#FEF3C7',
        footerBg: isSelected ? 'bg-amber-700 text-white' : 'bg-slate-800 text-white',
        ctText: 'text-amber-700',
        cardBg: 'bg-white',
        wipColor: 'bg-amber-500',
      };
    }
    return {
      border: isSelected ? 'border-[#1D4ED8] ring-2 ring-blue-100' : 'border-slate-300 hover:border-[#0F766E]',
      ringColor: '#0F766E',
      ringTrack: '#CCFBF1',
      footerBg: isSelected ? 'bg-[#0F766E] text-white' : 'bg-slate-50 text-slate-800 border-t border-slate-200',
      ctText: 'text-[#0F766E]',
      cardBg: 'bg-white',
      wipColor: 'bg-[#2563EB]',
    };
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      {/* Top Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-sm font-bold text-slate-900">
              2D Production Line Simulation — {line.code}
            </h2>
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
              Clock {formatClock(simElapsed)}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Click a station card, operator group, or machine unit to inspect and rebalance.
          </p>
        </div>

        {/* Playback Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 rounded-md p-0.5 border border-slate-200">
            <button
              onClick={() => setIsRunning((r) => !r)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                isRunning
                  ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                  : 'bg-[#0F766E] text-white hover:bg-[#0D9488]'
              }`}
            >
              {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isRunning ? 'Pause' : 'Play'}
            </button>
            <button
              onClick={resetSimulation}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold text-slate-700 hover:bg-white transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
            <span className="text-[11px] font-medium text-slate-500">Speed</span>
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt}
                onClick={() => setSpeed(opt)}
                className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold tabular-nums transition-colors ${
                  speed === opt
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {opt}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Layer Toggles Strip */}
      <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500 mr-1">
            <Layers className="w-3 h-3" /> Layers:
          </span>
          <LayerToggle active={showOperators} onClick={() => setShowOperators((v) => !v)} label="Operators" />
          <LayerToggle active={showMachines} onClick={() => setShowMachines((v) => !v)} label="Equipment" />
          <LayerToggle active={showWip} onClick={() => setShowWip((v) => !v)} label="WIP Units" />
          <LayerToggle active={showAlerts} onClick={() => setShowAlerts((v) => !v)} label="Alerts" />
        </div>
        <div className="text-[11px] font-mono text-slate-600 tabular-nums">
          On-line WIP: <strong className="text-slate-900">{totalWipOnLine}</strong> units · Completed:{' '}
          <strong className="text-[#0F766E]">{completedUnits}</strong> units
        </div>
      </div>

      {/* Central Interactive 2D Conveyor Floor */}
      <div className="ie-grid-bg overflow-x-auto px-4 py-8">
        <div className="min-w-[820px] relative flex items-center justify-between gap-0">
          {/* Continuous Background Conveyor Belt Track */}
          <div
            className="absolute left-[74px] right-[74px] top-1/2 -translate-y-1/2 h-11 rounded bg-slate-800 border-y-2 border-slate-900 shadow-inner overflow-hidden pointer-events-none"
            style={{ ['--conveyor-duration' as string]: conveyorDuration }}
          >
            <div
              className={`w-full h-full conveyor-track opacity-80 ${
                isRunning ? 'conveyor-running' : ''
              }`}
            />
            {/* Flow direction arrows */}
            <div className="absolute inset-0 flex items-center justify-around text-slate-300/35">
              {metrics.stationMetrics.map((sm) => (
                <ArrowRight key={sm.stationId} className="w-5 h-5" />
              ))}
            </div>
          </div>

          {/* MATERIAL INPUT BAY */}
          <div className="relative z-10 w-[86px] shrink-0 flex flex-col items-center">
            <div className="w-16 h-20 rounded-md bg-white border-2 border-slate-400 shadow-sm flex flex-col items-center justify-center p-1.5">
              <Package className="w-5 h-5 text-blue-700" />
              <span className="text-[9px] font-bold text-slate-700 uppercase tracking-tight mt-1 text-center leading-tight">
                Material Input
              </span>
              <span className="text-[10px] font-mono font-semibold text-blue-700 tabular-nums mt-0.5">
                {metrics.taktTime}s/u
              </span>
            </div>
            <span className="mt-2 text-[10px] font-medium text-slate-500">Raw Kit</span>
          </div>

          {/* STATIONS + INTER-STATION WIP CONNECTORS */}
          <div className="relative z-10 flex-1 flex items-center justify-around px-3 gap-2">
            {metrics.stationMetrics.map((sm, idx) => {
              const rawStation = line.stations.find((s) => s.id === sm.stationId)!;
              const isSelected = selectedStationId === sm.stationId;
              const palette = getStationColors(sm, isSelected);
              const progress = stationProgress[idx] || 0;
              const busy = stationBusy[idx] || false;
              const queueLen = stationQueue[idx] || 0;
              const transitAfter = inTransit.filter((t) => t.afterStation === idx);

              const r = 24;
              const circ = 2 * Math.PI * r;
              const strokeDashoffset = circ * (1 - progress);

              return (
                <React.Fragment key={sm.stationId}>
                  {/* Station Node */}
                  <div className="relative flex flex-col items-center shrink-0">
                    {/* Floating WIP Queue Bubble before overloaded stations */}
                    {showWip && queueLen > 0 && (
                      <div
                        className="absolute -left-5 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-0.5"
                        title={`${queueLen} workpiece(s) queued waiting for ${sm.code}`}
                      >
                        <div className="flex flex-col-reverse gap-0.5">
                          {Array.from({ length: Math.min(4, queueLen) }).map((_, qIdx) => (
                            <div
                              key={qIdx}
                              className={`w-4 h-6 rounded-[2px] border border-white/80 shadow-xs ${
                                sm.status === 'bottleneck' ? 'bg-red-600' : 'bg-blue-600'
                              }`}
                            />
                          ))}
                        </div>
                        <span
                          className={`text-[9px] font-mono font-bold px-1 rounded tabular-nums ${
                            queueLen >= 4
                              ? 'bg-[#B91C1C] text-white'
                              : 'bg-slate-700 text-white'
                          }`}
                        >
                          Q:{queueLen}
                        </span>
                      </div>
                    )}

                    {/* Top Status Alert Callout (Bottleneck / Warning) */}
                    {showAlerts && (sm.status === 'bottleneck' || sm.status === 'warning') && (
                      <div
                        className={`absolute -top-6 z-20 px-2 py-0.5 rounded text-[10px] font-bold tracking-tight whitespace-nowrap flex items-center gap-1 shadow-xs ${
                          sm.status === 'bottleneck'
                            ? 'bg-[#B91C1C] text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        <AlertTriangle className="w-2.5 h-2.5" />
                        {sm.status === 'bottleneck'
                          ? `BOTTLENECK +${sm.taktVariance.toFixed(1)}s`
                          : `${sm.workloadPercent.toFixed(0)}% LOAD`}
                      </div>
                    )}

                    {/* Main Station Card */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectElement(sm.stationId, 'station')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectElement(sm.stationId, 'station');
                        }
                      }}
                      className={`w-[128px] rounded-lg border-2 ${palette.border} ${palette.cardBg} shadow-sm transition-all cursor-pointer overflow-hidden ${
                        sm.status === 'bottleneck' && isRunning ? 'bottleneck-ring' : ''
                      }`}
                    >
                      {/* Upper: Circular Progress Ring with Station Code & CT */}
                      <div className="pt-2.5 pb-1.5 px-2 flex flex-col items-center">
                        <div className="relative w-14 h-14 flex items-center justify-center">
                          <svg className="w-14 h-14 -rotate-90" viewBox="0 0 60 60">
                            <circle
                              cx="30"
                              cy="30"
                              r={r}
                              fill="none"
                              stroke={palette.ringTrack}
                              strokeWidth="4.5"
                            />
                            <circle
                              cx="30"
                              cy="30"
                              r={r}
                              fill="none"
                              stroke={palette.ringColor}
                              strokeWidth="4.5"
                              strokeLinecap="round"
                              strokeDasharray={circ}
                              strokeDashoffset={strokeDashoffset}
                              className="transition-[stroke-dashoffset] duration-75"
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
                            <span className="text-[10px] font-bold text-slate-900 font-mono">
                              {sm.code}
                            </span>
                            <span
                              className={`text-[11px] font-bold font-mono tabular-nums ${palette.ctText}`}
                            >
                              {sm.effectiveCT.toFixed(1)}s
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Middle Band: Machine Slot + Active Workpiece */}
                      <div className="px-2 py-1.5 bg-slate-900/95 border-y border-slate-700 flex items-center justify-between gap-1.5">
                        {showMachines ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectElement(sm.stationId, 'machine');
                            }}
                            title={`Inspect equipment: ${rawStation.machine.name} (${rawStation.machine.quantity}x)`}
                            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold transition-colors ${
                              isSelected && inspectorMode === 'machine'
                                ? 'bg-blue-500 text-white'
                                : rawStation.machine.status === 'Warning'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30'
                                : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                            }`}
                          >
                            <Cpu className="w-2.5 h-2.5" />
                            M×{sm.machineCount}
                          </button>
                        ) : (
                          <span />
                        )}

                        {/* Active Workpiece Processing Indicator */}
                        {showWip && (
                          <div
                            className={`w-5 h-7 rounded-[2px] border flex items-center justify-center transition-all ${
                              busy
                                ? sm.status === 'bottleneck'
                                  ? 'bg-red-500 border-red-200 shadow-[0_0_8px_rgba(239,68,68,0.6)]'
                                  : 'bg-blue-500 border-blue-200 shadow-[0_0_6px_rgba(59,130,246,0.5)]'
                                : 'bg-slate-800 border-slate-600 opacity-50'
                            }`}
                            title={busy ? `Processing unit (${Math.round(progress * 100)}%)` : 'Waiting for upstream WIP'}
                          >
                            <div className="w-2 h-0.5 bg-white/80 rounded-full" />
                          </div>
                        )}

                        <span className="text-[9px] font-mono text-slate-300 tabular-nums">
                          {Math.round(sm.workloadPercent)}%
                        </span>
                      </div>

                      {/* Operators Row (clickable!) */}
                      {showOperators && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectElement(sm.stationId, 'operator');
                          }}
                          title={`Click to adjust operator allocation (${sm.operatorCount} assigned)`}
                          className={`w-full px-2 py-2 flex items-center justify-center gap-1 flex-wrap transition-colors ${
                            isSelected && inspectorMode === 'operator'
                              ? 'bg-blue-50'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          {Array.from({ length: Math.min(5, sm.operatorCount) }).map((_, oIdx) => (
                            <span
                              key={oIdx}
                              className={`inline-flex flex-col items-center`}
                            >
                              <span
                                className={`w-2.5 h-2.5 rounded-full ${
                                  sm.status === 'bottleneck' ? 'bg-slate-900' : 'bg-blue-700'
                                }`}
                              />
                              <span
                                className={`w-4 h-2 rounded-t-sm mt-0.5 ${
                                  sm.status === 'bottleneck' ? 'bg-slate-800' : 'bg-blue-600'
                                }`}
                              />
                            </span>
                          ))}
                          {sm.operatorCount > 5 && (
                            <span className="text-[10px] font-mono font-bold text-slate-600">
                              +{sm.operatorCount - 5}
                            </span>
                          )}
                          <span className="ml-1 text-[10px] font-mono font-semibold text-slate-600 tabular-nums">
                            {sm.operatorCount}p
                          </span>
                        </button>
                      )}

                      {/* Station Footer Bar */}
                      <div className={`px-2 py-1.5 text-center ${palette.footerBg}`}>
                        <p className="text-[11px] font-bold truncate leading-tight">
                          {sm.name}
                        </p>
                      </div>
                    </div>

                    {/* Subtle WIP / Load / Automation metadata below card */}
                    <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-mono text-slate-500 tabular-nums">
                      <span
                        className={`font-bold ${
                          sm.automationMode === 'Auto'
                            ? 'text-blue-700'
                            : sm.automationMode === 'Semi-Auto'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {sm.automationMode === 'Auto'
                          ? 'AUTO'
                          : sm.automationMode === 'Semi-Auto'
                          ? 'SEMI'
                          : 'MAN'}
                      </span>
                      <span>·</span>
                      <span>{sm.workContent.toFixed(0)}s</span>
                      <span>·</span>
                      <span>{rawStation.qualityYieldPercent.toFixed(1)}% FPY</span>
                    </div>
                  </div>

                  {/* Transit Segment between stations with moving workpieces */}
                  {idx < metrics.stationMetrics.length - 1 && (
                    <div className="relative h-8 w-8 shrink-0 flex items-center justify-center pointer-events-none">
                      {showWip &&
                        transitAfter.map((wp) => (
                          <div
                            key={wp.id}
                            className="absolute top-1/2 -translate-y-1/2 w-4 h-6 rounded-[2px] bg-blue-500 border border-white shadow-sm transition-transform duration-75"
                            style={{
                              transform: `translate(${(wp.progress - 0.5) * 32}px, -50%)`,
                            }}
                          />
                        ))}
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* FINISHED PRODUCT OUTPUT BAY */}
          <div className="relative z-10 w-[86px] shrink-0 flex flex-col items-center">
            <div className="w-16 h-20 rounded-md bg-white border-2 border-[#0F766E] shadow-sm flex flex-col items-center justify-center p-1.5">
              <Package className="w-5 h-5 text-[#0F766E]" />
              <span className="text-[9px] font-bold text-[#0F766E] uppercase tracking-tight mt-1 text-center leading-tight">
                Finished Output
              </span>
              <span className="text-xs font-mono font-bold text-[#0F766E] tabular-nums mt-0.5">
                {completedUnits}
              </span>
            </div>
            <span className="mt-2 text-[10px] font-medium text-slate-500 tabular-nums">
              {metrics.theoreticalHourlyCapacity}/h max
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Legend Strip */}
      <div className="px-4 py-2.5 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E]" /> Normal (≤ Takt)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Warning (92–100%)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" /> Bottleneck (&gt; Takt)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Operators / WIP
          </span>
          <span className="flex items-center gap-1.5">
            <Users className="w-3 h-3 text-slate-500" /> Total: <strong className="font-mono text-slate-900">{metrics.totalOperators}</strong> ops
          </span>
        </div>
        <span className="text-[11px] text-slate-500 font-mono tabular-nums">
          Auto: <strong className="text-blue-700">{metrics.automationStats.autoCount}</strong> · Semi: <strong className="text-amber-700">{metrics.automationStats.semiAutoCount}</strong> · Man: <strong className="text-slate-700">{metrics.automationStats.manualCount}</strong> ({metrics.automationStats.workContentAutoPercent}% CT) · Total: {metrics.totalWorkContent.toFixed(1)}s · Takt: {metrics.taktTime.toFixed(1)}s
        </span>
      </div>
    </div>
  );
};

const LayerToggle: React.FC<{
  active: boolean;
  onClick: () => void;
  label: string;
}> = ({ active, onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap border ${
      active
        ? 'bg-[#ECFDF5] text-[#0F766E] border-teal-300'
        : 'bg-white text-slate-500 border-slate-200 hover:text-slate-700'
    }`}
  >
    {label}
  </button>
);
