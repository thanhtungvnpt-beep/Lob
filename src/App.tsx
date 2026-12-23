/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { SidebarNav } from './components/SidebarNav';
import { TopBar } from './components/TopBar';
import { KpiRow } from './components/KpiRow';
import { LineSimulationCanvas } from './components/LineSimulationCanvas';
import { ContextDetailPanel } from './components/ContextDetailPanel';
import { BottomAnalysis } from './components/BottomAnalysis';
import { LineConfigModule } from './components/LineConfigModule';
import { TimeStudyModule } from './components/TimeStudyModule';
import { OptimizationModule } from './components/OptimizationModule';
import { ImprovementTrackingModule } from './components/ImprovementTrackingModule';
import { LobMatrixView, classifyLineLob } from './components/LobMatrixView';
import { HomeView, GroupOverviewView } from './components/OverviewAndHomeViews';
import { BalanceChartsView } from './components/BalanceChartsView';
import { ResultDeclarationView } from './components/ResultDeclarationView';
import { AiCameraStudyView } from './components/AiCameraStudyView';
import { MobileFieldApp } from './components/MobileFieldApp';
import { dataService, WorkspaceStore } from './services/dataService';
import {
  AiCycleDetection,
  AutomationMode,
  InspectorMode,
  ModuleTab,
  Operation,
  ProductionLine,
  ResultDeclaration,
  SimulationScenario,
  Station,
  TimeStudy,
  TimeStudyStatus,
} from './types/ie';
import {
  calculateLineMetrics,
  calculateTimeStudyStats,
  cloneLineWithAdjustments,
} from './utils/ieCalculations';

export default function App() {
  const [store, setStore] = useState<WorkspaceStore>(() => dataService.load());
  // Default landing screen showcases the 7-Vendor / 70-Line LOB Matrix requested in the new screenshot
  const [activeTab, setActiveTab] = useState<ModuleTab>('lob');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Default selected line remains KHV -> FAC-01 -> G22-01 -> Line 01 (exact Section 8 specs)
  const [selectedVendorId, setSelectedVendorId] = useState('v-khv');
  const [selectedFactoryId, setSelectedFactoryId] = useState('f-khv-1');
  const [selectedModelId, setSelectedModelId] = useState('m-g22-01');
  const [selectedLineId, setSelectedLineId] = useState('line-khv-01');
  const [selectedDate, setSelectedDate] = useState('2026-12-22');
  const [currentUserId, setCurrentUserId] = useState('usr-1'); // Group IE default

  const [selectedStationId, setSelectedStationId] = useState('st-khv-02');
  const [inspectorMode, setInspectorMode] = useState<InspectorMode>('station');
  const [simulatedUnitsCompleted, setSimulatedUnitsCompleted] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    dataService.save(store);
  }, [store]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2800);
  };

  const currentUser =
    store.users.find((u) => u.id === currentUserId) || store.users[0];

  const activeLine =
    store.lines.find((l) => l.id === selectedLineId) || store.lines[0];

  const lineMetrics = useMemo(
    () => calculateLineMetrics(activeLine),
    [activeLine]
  );

  const unbalancedCount = useMemo(() => {
    return store.lines.filter(
      (l) => classifyLineLob(calculateLineMetrics(l)) === 'unbalanced'
    ).length;
  }, [store.lines]);

  const selectedStation =
    activeLine.stations.find((s) => s.id === selectedStationId) ||
    activeLine.stations[0];

  useEffect(() => {
    if (!activeLine.stations.some((s) => s.id === selectedStationId)) {
      const bn = lineMetrics.bottleneckStation?.stationId;
      setSelectedStationId(bn || activeLine.stations[0]?.id || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLine.id, activeLine.stations.length]);

  const mutateLine = (
    lineId: string,
    updater: (line: ProductionLine) => ProductionLine,
    audit?: {
      entityType: string;
      entityId: string;
      action: string;
      field: string;
      previousValue: string;
      newValue: string;
    }
  ) => {
    setStore((prev) => {
      const lines = prev.lines.map((l) => (l.id === lineId ? updater(l) : l));
      const auditLogs = audit
        ? [
            ...prev.auditLogs,
            dataService.createAuditEntry({
              lineId,
              ...audit,
              user: currentUser.name,
              role: currentUser.role,
            }),
          ]
        : prev.auditLogs;
      return { ...prev, lines, auditLogs };
    });
  };

  // Hierarchy selection handlers
  const handleSelectVendor = (vendorId: string) => {
    setSelectedVendorId(vendorId);
    const factory = store.factories.find((f) => f.vendorId === vendorId);
    const model = store.models.find((m) => m.vendorId === vendorId);
    const line = store.lines.find((l) => l.vendorId === vendorId);
    if (factory) setSelectedFactoryId(factory.id);
    if (model) setSelectedModelId(model.id);
    if (line) {
      setSelectedLineId(line.id);
      const m = calculateLineMetrics(line);
      setSelectedStationId(m.bottleneckStation?.stationId || line.stations[0]?.id || '');
    }
  };

  const handleSelectFactory = (factoryId: string) => {
    setSelectedFactoryId(factoryId);
    const line = store.lines.find((l) => l.factoryId === factoryId);
    if (line) {
      setSelectedLineId(line.id);
      setSelectedModelId(line.modelId);
      const m = calculateLineMetrics(line);
      setSelectedStationId(m.bottleneckStation?.stationId || line.stations[0]?.id || '');
    }
  };

  const handleSelectModel = (modelId: string) => {
    setSelectedModelId(modelId);
    const line = store.lines.find((l) => l.modelId === modelId);
    if (line) {
      setSelectedLineId(line.id);
      setSelectedFactoryId(line.factoryId);
      const m = calculateLineMetrics(line);
      setSelectedStationId(m.bottleneckStation?.stationId || line.stations[0]?.id || '');
    }
  };

  const handleSelectLine = (lineId: string) => {
    const line = store.lines.find((l) => l.id === lineId);
    if (!line) return;
    setSelectedLineId(line.id);
    setSelectedVendorId(line.vendorId);
    setSelectedFactoryId(line.factoryId);
    setSelectedModelId(line.modelId);
    const m = calculateLineMetrics(line);
    setSelectedStationId(m.bottleneckStation?.stationId || line.stations[0]?.id || '');
  };

  const handleInspectLine = (lineId: string, tab: ModuleTab) => {
    handleSelectLine(lineId);
    setActiveTab(tab);
  };

  // Interactive Simulation & Inspector Controls
  const handleAdjustOperators = (stationId: string, delta: number) => {
    const st = activeLine.stations.find((s) => s.id === stationId);
    if (!st) return;
    const nextOps = Math.max(1, Math.min(st.maxOperators, st.operatorCount + delta));
    if (nextOps === st.operatorCount) return;

    mutateLine(
      activeLine.id,
      (line) => ({
        ...line,
        lastUpdated: dataService.formatTimestamp(),
        stations: line.stations.map((s) =>
          s.id === stationId ? { ...s, operatorCount: nextOps } : s
        ),
      }),
      {
        entityType: 'Station',
        entityId: st.code,
        action: 'Operator Adjusted',
        field: 'operatorCount',
        previousValue: `${st.operatorCount} ops`,
        newValue: `${nextOps} ops`,
      }
    );
    showToast(`${st.code} operators updated to ${nextOps} — KPIs & Yamazumi recalculated.`);
  };

  const handleAdjustMachines = (stationId: string, delta: number) => {
    const st = activeLine.stations.find((s) => s.id === stationId);
    if (!st) return;
    const nextQty = Math.max(1, Math.min(st.machine.maxQuantity, st.machine.quantity + delta));
    if (nextQty === st.machine.quantity) return;

    mutateLine(
      activeLine.id,
      (line) => ({
        ...line,
        lastUpdated: dataService.formatTimestamp(),
        stations: line.stations.map((s) =>
          s.id === stationId
            ? {
                ...s,
                machine: {
                  ...s.machine,
                  quantity: nextQty,
                  status: nextQty > 1 ? 'Running' : s.machine.status,
                },
              }
            : s
        ),
      }),
      {
        entityType: 'Machine',
        entityId: st.machine.code,
        action: 'Equipment Qty Changed',
        field: 'quantity',
        previousValue: `${st.machine.quantity} unit(s)`,
        newValue: `${nextQty} unit(s)`,
      }
    );
    showToast(`${st.machine.name} quantity updated to ${nextQty}.`);
  };

  const handleAdjustDailyTargetForTakt = (desiredTakt: number) => {
    if (desiredTakt <= 0) return;
    const nextTarget = Math.max(50, Math.round(activeLine.availableWorkingTime / desiredTakt));
    mutateLine(
      activeLine.id,
      (line) => ({
        ...line,
        dailyTarget: nextTarget,
        lastUpdated: dataService.formatTimestamp(),
      }),
      {
        entityType: 'ProductionLine',
        entityId: activeLine.code,
        action: 'Target Takt Adjusted',
        field: 'dailyTarget',
        previousValue: `${activeLine.dailyTarget} units (${lineMetrics.taktTime}s)`,
        newValue: `${nextTarget} units (${desiredTakt.toFixed(1)}s)`,
      }
    );
  };

  // Module A: Line Configuration Handlers
  const handleUpdateLineParams = (params: {
    dailyTarget: number;
    availableWorkingTime: number;
    shifts: number;
    maxLineOperators: number;
    targetLobPercent: number;
  }) => {
    mutateLine(
      activeLine.id,
      (line) => ({
        ...line,
        ...params,
        lastUpdated: dataService.formatTimestamp(),
      }),
      {
        entityType: 'ProductionLine',
        entityId: activeLine.code,
        action: 'Config Updated',
        field: 'dailyTarget / time',
        previousValue: `${activeLine.dailyTarget} / ${activeLine.availableWorkingTime}s`,
        newValue: `${params.dailyTarget} / ${params.availableWorkingTime}s`,
      }
    );
    showToast('Line configuration saved.');
  };

  const handleCreateNewLine = (
    name: string,
    code: string,
    dailyTarget: number,
    availableTime: number
  ) => {
    const newId = `line-${Date.now()}`;
    const takt = Math.round((availableTime / dailyTarget) * 10) / 10;
    const newLine: ProductionLine = {
      id: newId,
      vendorId: selectedVendorId,
      factoryId: selectedFactoryId,
      processId: 'p-assy',
      subProcessId: 'sp-main',
      blockId: store.blocks.find((b) => b.factoryId === selectedFactoryId)?.id || 'b-a1',
      modelId: selectedModelId,
      code,
      name,
      description: 'User-configured demo production line',
      dailyTarget,
      availableWorkingTime: availableTime,
      shifts: 1,
      maxLineOperators: 8,
      targetLobPercent: 85.0,
      dataSource: 'Demo',
      lastUpdated: dataService.formatTimestamp(),
      trendHistory: [
        {
          label: 'Today',
          lobPercent: 82.0,
          outputPerHour: Math.round(3600 / takt),
          bottleneckCT: takt,
          taktTime: takt,
          targetOutputPerHour: Math.round(3600 / takt),
        },
      ],
      stations: [
        {
          id: `${newId}-st-1`,
          lineId: newId,
          code: 'ST-01',
          name: 'Input & Prep',
          sequence: 1,
          operatorCount: 1,
          maxOperators: 3,
          wipBufferCount: 1,
          qualityYieldPercent: 99.5,
          machine: {
            id: `${newId}-mc-1`,
            code: 'MC-NEW-01',
            name: 'Prep Workbench',
            type: 'Manual Fixture',
            quantity: 1,
            maxQuantity: 2,
            status: 'Running',
            loadPercent: 80,
            tempCelsius: 30,
            eqmVerified: false,
            cycleCapacitySeconds: 18,
            notes: 'Newly created line station.',
          },
          operations: [
            {
              id: `${newId}-op-1`,
              stationId: `${newId}-st-1`,
              opCode: 'OP-0101',
              name: 'Material prep & fixture load',
              standardCT: Math.max(8, takt - 3),
              actualCT: Math.max(8, takt - 3),
              revision: 1,
              sequence: 1,
              requiredOperators: 1,
              isParallelizable: true,
              machineLimited: false,
              machineName: 'Prep Workbench',
              requiredSkill: 'Assembly L1',
              inputItem: 'Raw Kit',
              outputItem: 'Loaded Kit',
              qualityCheck: false,
              colorToken: '#0F766E',
            },
          ],
          allocations: [
            {
              id: `${newId}-al-1`,
              stationId: `${newId}-st-1`,
              operatorCode: 'OPR-01',
              skillLevel: 'Standard',
              assignedOpIds: [`${newId}-op-1`],
              shift: 1,
            },
          ],
        },
        {
          id: `${newId}-st-2`,
          lineId: newId,
          code: 'ST-02',
          name: 'Assembly & Pack',
          sequence: 2,
          operatorCount: 1,
          maxOperators: 3,
          wipBufferCount: 1,
          qualityYieldPercent: 99.5,
          machine: {
            id: `${newId}-mc-2`,
            code: 'MC-NEW-02',
            name: 'Final Assembly Press',
            type: 'Semi-Auto Press',
            quantity: 1,
            maxQuantity: 2,
            status: 'Running',
            loadPercent: 85,
            tempCelsius: 33,
            eqmVerified: false,
            cycleCapacitySeconds: 20,
            notes: 'Newly created line station.',
          },
          operations: [
            {
              id: `${newId}-op-2`,
              stationId: `${newId}-st-2`,
              opCode: 'OP-0201',
              name: 'Final join & pack out',
              standardCT: Math.max(10, takt - 1),
              actualCT: Math.max(10, takt - 1),
              revision: 1,
              sequence: 1,
              requiredOperators: 1,
              isParallelizable: true,
              machineLimited: true,
              machineName: 'Final Assembly Press',
              requiredSkill: 'Assembly L1',
              inputItem: 'Loaded Kit',
              outputItem: 'Finished Unit',
              qualityCheck: true,
              colorToken: '#14B8A6',
            },
          ],
          allocations: [
            {
              id: `${newId}-al-2`,
              stationId: `${newId}-st-2`,
              operatorCode: 'OPR-02',
              skillLevel: 'Standard',
              assignedOpIds: [`${newId}-op-2`],
              shift: 1,
            },
          ],
        },
      ],
    };

    setStore((prev) => ({
      ...prev,
      lines: [...prev.lines, newLine],
      auditLogs: [
        ...prev.auditLogs,
        dataService.createAuditEntry({
          lineId: newId,
          entityType: 'ProductionLine',
          entityId: code,
          action: 'Created Line',
          field: 'name',
          previousValue: '—',
          newValue: name,
          user: currentUser.name,
          role: currentUser.role,
        }),
      ],
    }));
    setSelectedLineId(newId);
    setSelectedStationId(`${newId}-st-1`);
    showToast(`Created production line ${code}.`);
  };

  const handleAddStation = (
    code: string,
    name: string,
    operatorCount: number,
    machineName: string,
    automationMode: AutomationMode = 'Manual'
  ) => {
    const stId = `st-${Date.now()}`;
    const opId = `op-${Date.now()}`;
    const newStation: Station = {
      id: stId,
      lineId: activeLine.id,
      code,
      name,
      sequence: activeLine.stations.length + 1,
      automationMode,
      operatorCount,
      maxOperators: 3,
      wipBufferCount: 0,
      qualityYieldPercent: 99.5,
      machine: {
        id: `mc-${Date.now()}`,
        code: `MC-${code}`,
        name: machineName,
        type:
          automationMode === 'Auto'
            ? 'Auto Equipment'
            : automationMode === 'Semi-Auto'
            ? 'Semi-Auto Equipment'
            : 'Manual Fixture',
        quantity: 1,
        maxQuantity: 3,
        status: 'Running',
        loadPercent: 75,
        tempCelsius: 30,
        eqmVerified: false,
        cycleCapacitySeconds: 18,
        notes: 'Added via Line Config module.',
      },
      operations: [
        {
          id: opId,
          stationId: stId,
          opCode: `OP-${activeLine.stations.length + 1}01`,
          name: `${name} standard operation`,
          standardCT: 15.0,
          actualCT: 15.0,
          revision: 1,
          sequence: 1,
          requiredOperators: operatorCount,
          isParallelizable: true,
          machineLimited: false,
          machineName,
          requiredSkill: 'Assembly L1',
          inputItem: 'Upstream WIP',
          outputItem: 'Processed Unit',
          qualityCheck: false,
          colorToken: '#0F766E',
        },
      ],
      allocations: [
        {
          id: `al-${Date.now()}`,
          stationId: stId,
          operatorCode: `OPR-${activeLine.stations.length + 1}01`,
          skillLevel: 'Standard',
          assignedOpIds: [opId],
          shift: 1,
        },
      ],
    };

    mutateLine(
      activeLine.id,
      (line) => ({
        ...line,
        stations: [...line.stations, newStation],
      }),
      {
        entityType: 'Station',
        entityId: code,
        action: 'Added Station',
        field: 'stations',
        previousValue: `${activeLine.stations.length} stations`,
        newValue: `${activeLine.stations.length + 1} stations (${code})`,
      }
    );
    showToast(`Added station ${code}: ${name}.`);
  };

  const handleDeleteStation = (stationId: string) => {
    const st = activeLine.stations.find((s) => s.id === stationId);
    if (!st || activeLine.stations.length <= 2) return;
    mutateLine(
      activeLine.id,
      (line) => ({
        ...line,
        stations: line.stations
          .filter((s) => s.id !== stationId)
          .map((s, i) => ({ ...s, sequence: i + 1 })),
      }),
      {
        entityType: 'Station',
        entityId: st.code,
        action: 'Removed Station',
        field: 'stations',
        previousValue: st.name,
        newValue: 'Deleted',
      }
    );
    showToast(`Removed station ${st.code}.`);
  };

  const handleMoveStation = (stationId: string, direction: 'up' | 'down') => {
    const sorted = activeLine.stations.slice().sort((a, b) => a.sequence - b.sequence);
    const idx = sorted.findIndex((s) => s.id === stationId);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return;
    [sorted[idx], sorted[targetIdx]] = [sorted[targetIdx], sorted[idx]];
    mutateLine(activeLine.id, (line) => ({
      ...line,
      stations: sorted.map((s, i) => ({ ...s, sequence: i + 1 })),
    }));
  };

  const handleUpdateStation = (
    stationId: string,
    patch: Partial<Pick<Station, 'name' | 'operatorCount' | 'maxOperators' | 'automationMode'>>
  ) => {
    const st = activeLine.stations.find((s) => s.id === stationId);
    const modeChanged =
      patch.automationMode !== undefined &&
      st &&
      patch.automationMode !== st.automationMode;
    mutateLine(
      activeLine.id,
      (line) => ({
        ...line,
        lastUpdated: dataService.formatTimestamp(),
        stations: line.stations.map((s) =>
          s.id === stationId ? { ...s, ...patch } : s
        ),
      }),
      modeChanged && st
        ? {
            entityType: 'Station',
            entityId: st.code,
            action: 'Automation Mode Changed',
            field: 'automationMode',
            previousValue: st.automationMode || 'Inferred',
            newValue: patch.automationMode!,
          }
        : undefined
    );
    if (modeChanged && st) {
      showToast(`${st.code} chuyển sang chế độ ${patch.automationMode}.`);
    }
  };

  const handleAddOperation = (
    stationId: string,
    op: Omit<Operation, 'id' | 'stationId' | 'sequence'>
  ) => {
    const newOp: Operation = {
      ...op,
      id: `op-${Date.now()}`,
      stationId,
      sequence:
        (activeLine.stations.find((s) => s.id === stationId)?.operations.length || 0) + 1,
    };
    mutateLine(
      activeLine.id,
      (line) => ({
        ...line,
        stations: line.stations.map((s) =>
          s.id === stationId
            ? { ...s, operations: [...s.operations, newOp] }
            : s
        ),
      }),
      {
        entityType: 'Operation',
        entityId: op.opCode,
        action: 'Added Operation',
        field: 'standardCT',
        previousValue: '—',
        newValue: `${op.standardCT}s`,
      }
    );
    showToast(`Added ${op.opCode} (${op.standardCT}s).`);
  };

  const handleUpdateOperation = (
    stationId: string,
    opId: string,
    patch: Partial<Operation>
  ) => {
    mutateLine(activeLine.id, (line) => ({
      ...line,
      stations: line.stations.map((s) =>
        s.id === stationId
          ? {
              ...s,
              operations: s.operations.map((o) =>
                o.id === opId ? { ...o, ...patch } : o
              ),
            }
          : s
      ),
    }));
  };

  const handleDeleteOperation = (stationId: string, opId: string) => {
    mutateLine(activeLine.id, (line) => ({
      ...line,
      stations: line.stations.map((s) =>
        s.id === stationId && s.operations.length > 1
          ? {
              ...s,
              operations: s.operations
                .filter((o) => o.id !== opId)
                .map((o, i) => ({ ...o, sequence: i + 1 })),
            }
          : s
      ),
    }));
  };

  const handleMoveOperation = (
    stationId: string,
    opId: string,
    direction: 'up' | 'down'
  ) => {
    mutateLine(activeLine.id, (line) => ({
      ...line,
      stations: line.stations.map((s) => {
        if (s.id !== stationId) return s;
        const ops = s.operations.slice().sort((a, b) => a.sequence - b.sequence);
        const idx = ops.findIndex((o) => o.id === opId);
        const target = direction === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || target < 0 || target >= ops.length) return s;
        [ops[idx], ops[target]] = [ops[target], ops[idx]];
        return {
          ...s,
          operations: ops.map((o, i) => ({ ...o, sequence: i + 1 })),
        };
      }),
    }));
  };

  // Result Declarations
  const handleSubmitDeclaration = (entry: Omit<ResultDeclaration, 'id' | 'status'>) => {
    const record: ResultDeclaration = {
      ...entry,
      id: `dec-${Date.now()}`,
      status: 'Submitted',
    };
    setStore((prev) => ({
      ...prev,
      resultDeclarations: [record, ...prev.resultDeclarations],
      auditLogs: [
        ...prev.auditLogs,
        dataService.createAuditEntry({
          lineId: entry.lineId,
          entityType: 'ResultDeclaration',
          entityId: record.id,
          action: 'Shift Output Reported',
          field: 'actualOutput',
          previousValue: `Target ${entry.targetOutput}`,
          newValue: `${entry.actualOutput} pcs (C${entry.shift})`,
          user: currentUser.name,
          role: currentUser.role,
        }),
      ],
    }));
    showToast(`Đã gửi khai báo ca ${entry.shift}: ${entry.actualOutput} pcs.`);
  };

  const handleVerifyDeclaration = (id: string) => {
    setStore((prev) => ({
      ...prev,
      resultDeclarations: prev.resultDeclarations.map((d) =>
        d.id === id ? { ...d, status: 'Verified' } : d
      ),
    }));
    showToast('Đã xác nhận kết quả sản lượng ca.');
  };

  // Module B: Time Study Handlers
  const handleCreateTimeStudy = (
    stationId: string,
    operationId: string,
    notes: string
  ) => {
    const st = activeLine.stations.find((s) => s.id === stationId);
    const op = st?.operations.find((o) => o.id === operationId);
    if (!st || !op) return;
    const study: TimeStudy = {
      id: `ts-${Date.now()}`,
      lineId: activeLine.id,
      stationId,
      operationId,
      opCode: op.opCode,
      operationName: op.name,
      currentStandardCT: op.standardCT,
      proposedRevision: op.revision + 1,
      operatorCount: st.operatorCount,
      observedBy: currentUser.name,
      observedDate: selectedDate,
      status: 'Draft',
      notes: notes || 'New IE time study draft.',
      observations: [],
      attachments: [],
      approvalHistory: [
        {
          id: `ah-${Date.now()}`,
          entityType: 'TimeStudy',
          entityId: op.opCode,
          fromStatus: 'New',
          toStatus: 'Draft',
          actorName: currentUser.name,
          actorRole: currentUser.role,
          comment: 'Created draft study.',
          timestamp: dataService.formatTimestamp(),
        },
      ],
    };
    setStore((prev) => ({
      ...prev,
      timeStudies: [study, ...prev.timeStudies],
    }));
    showToast(`Created Draft Time Study for ${op.opCode} (Rev ${op.revision + 1}).`);
  };

  const handleAddObservation = (
    studyId: string,
    seconds: number,
    operatorCount: number,
    isAbnormal: boolean,
    abnormalReason?: string,
    breakdown?: { manualSeconds?: number; machineSeconds?: number; waitSeconds?: number }
  ) => {
    setStore((prev) => ({
      ...prev,
      timeStudies: prev.timeStudies.map((ts) =>
        ts.id === studyId
          ? {
              ...ts,
              observations: [
                ...ts.observations,
                {
                  id: `obs-${Date.now()}`,
                  index: ts.observations.length + 1,
                  observedSeconds: seconds,
                  manualSeconds: breakdown?.manualSeconds,
                  machineSeconds: breakdown?.machineSeconds,
                  waitSeconds: breakdown?.waitSeconds,
                  operatorCount,
                  isAbnormal,
                  abnormalReason,
                  timestamp: new Date().toTimeString().slice(0, 8),
                },
              ],
            }
          : ts
      ),
    }));
  };

  // Phase 2A: Import AI-detected video cycles into a real Time Study Draft for human approval
  const handleImportAiTimeStudy = (params: {
    stationId: string;
    operationId: string;
    videoName: string;
    videoSizeLabel: string;
    cycles: AiCycleDetection[];
    notes: string;
  }) => {
    const st = activeLine.stations.find((s) => s.id === params.stationId);
    const op = st?.operations.find((o) => o.id === params.operationId);
    if (!st || !op) return;
    const now = dataService.formatTimestamp();
    const studyId = `ts-ai-${Date.now()}`;
    const study: TimeStudy = {
      id: studyId,
      lineId: activeLine.id,
      stationId: st.id,
      operationId: op.id,
      opCode: op.opCode,
      operationName: op.name,
      currentStandardCT: op.standardCT,
      proposedRevision: op.revision + 1,
      operatorCount: st.operatorCount,
      observedBy: `${currentUser.name} (via Camera AI)`,
      observedDate: selectedDate,
      status: 'Draft',
      notes: params.notes,
      observations: params.cycles.map((c, idx) => ({
        id: `obs-ai-${Date.now()}-${idx}`,
        index: idx + 1,
        observedSeconds: c.durationSeconds,
        manualSeconds: c.manualSeconds,
        machineSeconds: c.machineSeconds,
        waitSeconds: c.waitSeconds,
        operatorCount: st.operatorCount,
        isAbnormal: c.isAbnormal,
        abnormalReason: c.abnormalReason || (c.isAbnormal ? 'Đánh dấu bất thường từ AI video' : undefined),
        timestamp: `${String(Math.floor(c.startSecond / 60)).padStart(2, '0')}:${String(Math.floor(c.startSecond % 60)).padStart(2, '0')}`,
      })),
      attachments: [
        {
          id: `att-ai-${Date.now()}`,
          name: params.videoName,
          kind: 'video',
          sizeLabel: params.videoSizeLabel,
          uploadedAt: selectedDate,
        },
      ],
      approvalHistory: [
        {
          id: `ah-ai-${Date.now()}`,
          entityType: 'TimeStudy',
          entityId: studyId,
          fromStatus: 'AI Video Scan',
          toStatus: 'Draft',
          actorName: currentUser.name,
          actorRole: currentUser.role,
          comment: `Imported ${params.cycles.length} cycle(s) from Camera AI analysis for human review.`,
          timestamp: now,
        },
      ],
    };

    setStore((prev) => ({
      ...prev,
      timeStudies: [study, ...prev.timeStudies],
      auditLogs: [
        ...prev.auditLogs,
        dataService.createAuditEntry({
          lineId: activeLine.id,
          entityType: 'TimeStudy',
          entityId: op.opCode,
          action: 'AI Video Draft Created',
          field: 'observations',
          previousValue: `${op.standardCT}s (Rev ${op.revision})`,
          newValue: `${params.cycles.length} AI cycles (Draft Rev ${op.revision + 1})`,
          user: currentUser.name,
          role: currentUser.role,
        }),
      ],
    }));

    setActiveTab('timestudy');
    showToast(`Đã tạo bản Time Study nháp (${params.cycles.length} chu kỳ từ video) để duyệt.`);
  };

  // Mobile Field IE: Save stopwatch or mobile video observations straight into Time Study
  const handleCreateTimeStudyFromField = (params: {
    lineId: string;
    stationId: string;
    operationId: string;
    operatorCount: number;
    observations: Array<{
      observedSeconds: number;
      manualSeconds?: number;
      machineSeconds?: number;
      waitSeconds?: number;
      isAbnormal: boolean;
      abnormalReason?: string;
      timestamp: string;
    }>;
    notes: string;
    sourceLabel: string;
    videoName?: string;
    videoSizeLabel?: string;
    submitImmediately?: boolean;
  }) => {
    const targetLine = store.lines.find((l) => l.id === params.lineId);
    const st = targetLine?.stations.find((s) => s.id === params.stationId);
    const op = st?.operations.find((o) => o.id === params.operationId);
    if (!targetLine || !st || !op) return;
    const now = dataService.formatTimestamp();
    const studyId = `ts-mob-${Date.now()}`;
    const initialStatus: TimeStudyStatus = params.submitImmediately ? 'Submitted' : 'Draft';
    const study: TimeStudy = {
      id: studyId,
      lineId: targetLine.id,
      stationId: st.id,
      operationId: op.id,
      opCode: op.opCode,
      operationName: op.name,
      currentStandardCT: op.standardCT,
      proposedRevision: op.revision + 1,
      operatorCount: params.operatorCount,
      observedBy: `${currentUser.name} (${params.sourceLabel})`,
      observedDate: selectedDate,
      status: initialStatus,
      notes: params.notes,
      observations: params.observations.map((obs, idx) => ({
        id: `obs-mob-${Date.now()}-${idx}`,
        index: idx + 1,
        observedSeconds: obs.observedSeconds,
        manualSeconds: obs.manualSeconds,
        machineSeconds: obs.machineSeconds,
        waitSeconds: obs.waitSeconds,
        operatorCount: params.operatorCount,
        isAbnormal: obs.isAbnormal,
        abnormalReason: obs.abnormalReason,
        timestamp: obs.timestamp,
      })),
      attachments: params.videoName
        ? [
            {
              id: `att-mob-${Date.now()}`,
              name: params.videoName,
              kind: 'video',
              sizeLabel: params.videoSizeLabel || '—',
              uploadedAt: selectedDate,
            },
          ]
        : [],
      approvalHistory: [
        {
          id: `ah-mob-${Date.now()}`,
          entityType: 'TimeStudy',
          entityId: studyId,
          fromStatus: params.sourceLabel,
          toStatus: initialStatus,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          comment: `Recorded ${params.observations.length} observation(s) via ${params.sourceLabel}.`,
          timestamp: now,
        },
      ],
    };

    setStore((prev) => ({
      ...prev,
      timeStudies: [study, ...prev.timeStudies],
      auditLogs: [
        ...prev.auditLogs,
        dataService.createAuditEntry({
          lineId: targetLine.id,
          entityType: 'TimeStudy',
          entityId: op.opCode,
          action: `${params.sourceLabel} Created`,
          field: 'observations',
          previousValue: `${op.standardCT}s (Rev ${op.revision})`,
          newValue: `${params.observations.length} sample(s) (${initialStatus})`,
          user: currentUser.name,
          role: currentUser.role,
        }),
      ],
    }));

    showToast(`Đã đẩy ${params.observations.length} mẫu đo ${op.opCode} vào Time Study (${initialStatus}).`);
  };

  const handleToggleAbnormal = (studyId: string, obsId: string, reason?: string) => {
    setStore((prev) => ({
      ...prev,
      timeStudies: prev.timeStudies.map((ts) =>
        ts.id === studyId
          ? {
              ...ts,
              observations: ts.observations.map((o) =>
                o.id === obsId
                  ? { ...o, isAbnormal: !o.isAbnormal, abnormalReason: reason }
                  : o
              ),
            }
          : ts
      ),
    }));
  };

  const handleAddAttachment = (
    studyId: string,
    name: string,
    kind: 'video' | 'document' | 'photo',
    sizeLabel: string
  ) => {
    setStore((prev) => ({
      ...prev,
      timeStudies: prev.timeStudies.map((ts) =>
        ts.id === studyId
          ? {
              ...ts,
              attachments: [
                ...ts.attachments,
                {
                  id: `att-${Date.now()}`,
                  name,
                  kind,
                  sizeLabel,
                  uploadedAt: selectedDate,
                },
              ],
            }
          : ts
      ),
    }));
    showToast(`Attached reference "${name}".`);
  };

  const handleTransitionTimeStudy = (
    studyId: string,
    nextStatus: TimeStudyStatus,
    comment: string
  ) => {
    const study = store.timeStudies.find((ts) => ts.id === studyId);
    if (!study) return;
    const stats = calculateTimeStudyStats(study.observations);
    const now = dataService.formatTimestamp();

    setStore((prev) => {
      const updatedStudies = prev.timeStudies.map((ts) =>
        ts.id === studyId
          ? {
              ...ts,
              status: nextStatus,
              approvalHistory: [
                ...ts.approvalHistory,
                {
                  id: `ah-${Date.now()}`,
                  entityType: 'TimeStudy' as const,
                  entityId: ts.id,
                  fromStatus: ts.status,
                  toStatus: nextStatus,
                  actorName: currentUser.name,
                  actorRole: currentUser.role,
                  comment,
                  timestamp: now,
                },
              ],
            }
          : ts
      );

      let standardCTs = prev.standardCTs;
      let lines = prev.lines;
      if (nextStatus === 'Approved' && stats.validAverage > 0) {
        standardCTs = [
          {
            id: `sct-${Date.now()}`,
            operationId: study.operationId,
            opCode: study.opCode,
            revision: study.proposedRevision,
            approvedCT: Math.round(stats.validAverage * 10) / 10,
            previousCT: study.currentStandardCT,
            sourceTimeStudyId: study.id,
            approvedBy: currentUser.name,
            approvedAt: now.slice(0, 10),
            status: 'Active',
          },
          ...prev.standardCTs.map((s) =>
            s.operationId === study.operationId ? { ...s, status: 'Superseded' as const } : s
          ),
        ];

        const roundedCT = Math.round(stats.validAverage * 10) / 10;
        lines = prev.lines.map((l) =>
          l.id === study.lineId
            ? {
                ...l,
                stations: l.stations.map((st) =>
                  st.id === study.stationId
                    ? {
                        ...st,
                        operations: st.operations.map((op) =>
                          op.id === study.operationId
                            ? { ...op, standardCT: roundedCT, revision: study.proposedRevision }
                            : op
                        ),
                      }
                    : st
                ),
              }
            : l
        );
      }

      return {
        ...prev,
        timeStudies: updatedStudies,
        standardCTs,
        lines,
        auditLogs: [
          ...prev.auditLogs,
          dataService.createAuditEntry({
            lineId: study.lineId,
            entityType: 'TimeStudy',
            entityId: study.opCode,
            action: nextStatus === 'Approved' ? 'Revision Approved' : 'Workflow Transition',
            field: 'status',
            previousValue: study.status,
            newValue: nextStatus,
            user: currentUser.name,
            role: currentUser.role,
          }),
        ],
      };
    });

    showToast(
      nextStatus === 'Approved'
        ? `Approved ${study.opCode} Rev ${study.proposedRevision} (${stats.validAverage.toFixed(1)}s).`
        : `${study.opCode} moved to ${nextStatus}.`
    );
  };

  // Module E: Apply Human-Approved Optimization Scenario
  const handleApplyApprovedScenario = (scenario: SimulationScenario) => {
    const beforeMetrics = calculateLineMetrics(activeLine);
    const updatedLine = cloneLineWithAdjustments(activeLine, scenario.adjustments);
    updatedLine.lastUpdated = dataService.formatTimestamp();
    const afterMetrics = calculateLineMetrics(updatedLine);
    const modelCode = store.models.find((m) => m.id === activeLine.modelId)?.code || activeLine.code;

    updatedLine.trendHistory = [
      ...updatedLine.trendHistory.slice(-6),
      {
        label: 'After Opt',
        lobPercent: afterMetrics.lobEfficiency,
        outputPerHour: afterMetrics.theoreticalHourlyCapacity,
        bottleneckCT: afterMetrics.bottleneckCT,
        taktTime: afterMetrics.taktTime,
        targetOutputPerHour: afterMetrics.targetHourlyRate,
      },
    ];

    setStore((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.id === activeLine.id ? updatedLine : l)),
      improvements: [
        {
          id: `imp-${Date.now()}`,
          lineId: activeLine.id,
          vendorId: activeLine.vendorId,
          modelCode,
          title: scenario.title,
          category: scenario.type,
          status: 'Completed',
          owner: currentUser.name,
          completedAt: dataService.formatTimestamp().slice(0, 10),
          before: {
            cycleTime: beforeMetrics.bottleneckCT,
            taktTime: beforeMetrics.taktTime,
            lobEfficiency: beforeMetrics.lobEfficiency,
            totalManpower: beforeMetrics.totalOperators,
            productionCapacityDaily: beforeMetrics.theoreticalDailyCapacity,
            bottleneckStation: beforeMetrics.bottleneckStation
              ? `${beforeMetrics.bottleneckStation.code}: ${beforeMetrics.bottleneckStation.name}`
              : '—',
            outputAchievementPercent: beforeMetrics.outputAchievementPercent,
          },
          after: {
            cycleTime: afterMetrics.bottleneckCT,
            taktTime: afterMetrics.taktTime,
            lobEfficiency: afterMetrics.lobEfficiency,
            totalManpower: afterMetrics.totalOperators,
            productionCapacityDaily: afterMetrics.theoreticalDailyCapacity,
            bottleneckStation: afterMetrics.bottleneckStation
              ? `${afterMetrics.bottleneckStation.code}: ${afterMetrics.bottleneckStation.name}`
              : '—',
            outputAchievementPercent: afterMetrics.outputAchievementPercent,
          },
          notes: scenario.summary,
        },
        ...prev.improvements,
      ],
      auditLogs: [
        ...prev.auditLogs,
        dataService.createAuditEntry({
          lineId: activeLine.id,
          entityType: 'OptimizationScenario',
          entityId: scenario.id,
          action: 'Approved & Applied',
          field: 'LOB / CT',
          previousValue: `${beforeMetrics.lobEfficiency}% / ${beforeMetrics.bottleneckCT}s`,
          newValue: `${afterMetrics.lobEfficiency}% / ${afterMetrics.bottleneckCT}s`,
          user: currentUser.name,
          role: currentUser.role,
        }),
      ],
    }));
    showToast(`Applied "${scenario.title}" and logged Before/After improvement.`);
  };

  const handleResetDemo = () => {
    const fresh = dataService.resetToDemo();
    setStore(fresh);
    setSelectedVendorId('v-khv');
    setSelectedFactoryId('f-khv-1');
    setSelectedModelId('m-g22-01');
    setSelectedLineId('line-khv-01');
    setSelectedStationId('st-khv-02');
    showToast('Đã khôi phục dữ liệu demo 7 Vendor / 70 Line.');
  };

  if (activeTab === 'mobile') {
    return (
      <>
        <MobileFieldApp
          vendors={store.vendors}
          lines={store.lines}
          activeLine={activeLine}
          timeStudies={store.timeStudies}
          currentRole={currentUser.role}
          currentUserName={currentUser.name}
          selectedDate={selectedDate}
          onSelectLine={handleSelectLine}
          onExitMobile={() => setActiveTab('lob')}
          onOpenDesktopTimeStudy={() => setActiveTab('timestudy')}
          onCreateTimeStudyFromField={handleCreateTimeStudyFromField}
          onShowToast={showToast}
        />
        {toast && (
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg max-w-[90vw] text-center">
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900 flex">
      {/* Left Navigation Sidebar */}
      <SidebarNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        vendors={store.vendors}
        lines={store.lines}
        selectedVendorId={selectedVendorId}
        onSelectVendorJump={(vendorId) => {
          handleSelectVendor(vendorId);
          setActiveTab('lob');
        }}
        unbalancedCount={unbalancedCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Right Main Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeTab={activeTab}
          vendors={store.vendors}
          factories={store.factories}
          models={store.models}
          lines={store.lines}
          selectedVendorId={selectedVendorId}
          selectedFactoryId={selectedFactoryId}
          selectedModelId={selectedModelId}
          selectedLineId={selectedLineId}
          selectedDate={selectedDate}
          onSelectVendor={handleSelectVendor}
          onSelectFactory={handleSelectFactory}
          onSelectModel={handleSelectModel}
          onSelectLine={handleSelectLine}
          onSelectDate={setSelectedDate}
          users={store.users}
          currentUser={currentUser}
          onSwitchUser={setCurrentUserId}
          notifications={store.notifications}
          onMarkAllRead={() =>
            setStore((prev) => ({
              ...prev,
              notifications: prev.notifications.map((n) => ({ ...n, read: true })),
            }))
          }
          onNotificationNavigate={(tab) => setActiveTab(tab)}
          onResetDemoData={handleResetDemo}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenMobileField={() => setActiveTab('mobile')}
          dataSource={activeLine.dataSource}
        />

        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 py-4 space-y-4">
          {/* Show line-specific KPI Row only inside single-line engineering screens */}
          {(activeTab === 'simulation' ||
            activeTab === 'config' ||
            activeTab === 'optimization' ||
            activeTab === 'timestudy') && (
            <KpiRow
              line={activeLine}
              metrics={lineMetrics}
              simulatedUnitsCompleted={simulatedUnitsCompleted}
              onSelectBottleneck={() => {
                if (lineMetrics.bottleneckStation) {
                  setSelectedStationId(lineMetrics.bottleneckStation.stationId);
                  setInspectorMode('station');
                  setActiveTab('simulation');
                }
              }}
            />
          )}

          {/* Screens */}
          {activeTab === 'home' && (
            <HomeView
              vendors={store.vendors}
              lines={store.lines}
              timeStudies={store.timeStudies}
              onNavigate={setActiveTab}
              onInspectLine={handleInspectLine}
            />
          )}

          {activeTab === 'overview' && (
            <GroupOverviewView
              vendors={store.vendors}
              lines={store.lines}
              onInspectLine={handleInspectLine}
            />
          )}

          {activeTab === 'lob' && (
            <LobMatrixView
              vendors={store.vendors}
              lines={store.lines}
              selectedVendorId={selectedVendorId}
              selectedLineId={selectedLineId}
              onSelectLine={handleSelectLine}
              onOpenSimulation={(id) => handleInspectLine(id, 'simulation')}
              onOpenOptimization={(id) => handleInspectLine(id, 'optimization')}
              onOpenOverview={() => setActiveTab('overview')}
            />
          )}

          {activeTab === 'simulation' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                <div className="xl:col-span-8 2xl:col-span-9 min-w-0">
                  <LineSimulationCanvas
                    line={activeLine}
                    metrics={lineMetrics}
                    selectedStationId={selectedStation.id}
                    inspectorMode={inspectorMode}
                    onSelectElement={(stId, mode) => {
                      setSelectedStationId(stId);
                      setInspectorMode(mode);
                    }}
                    onSimulatedUnitsChange={setSimulatedUnitsCompleted}
                  />
                </div>

                <div className="xl:col-span-4 2xl:col-span-3 min-w-0">
                  <ContextDetailPanel
                    line={activeLine}
                    metrics={lineMetrics}
                    selectedStation={selectedStation}
                    inspectorMode={inspectorMode}
                    currentRole={currentUser.role}
                    onChangeMode={setInspectorMode}
                    onSelectStation={(stId) => {
                      setSelectedStationId(stId);
                      setInspectorMode('station');
                    }}
                    onAdjustOperators={handleAdjustOperators}
                    onAdjustMachines={handleAdjustMachines}
                    onAdjustDailyTargetForTakt={handleAdjustDailyTargetForTakt}
                    onOpenOptimizer={() => setActiveTab('optimization')}
                    onOpenLineConfig={() => setActiveTab('config')}
                  />
                </div>
              </div>

              <BottomAnalysis
                line={activeLine}
                metrics={lineMetrics}
                selectedStationId={selectedStation.id}
                onSelectStation={(stId) => {
                  setSelectedStationId(stId);
                  setInspectorMode('station');
                }}
              />
            </div>
          )}

          {activeTab === 'balance' && (
            <BalanceChartsView
              vendors={store.vendors}
              lines={store.lines}
              defaultLineId={selectedLineId}
              onOpenSimulation={(id) => handleInspectLine(id, 'simulation')}
            />
          )}

          {activeTab === 'declaration' && (
            <ResultDeclarationView
              vendors={store.vendors}
              line={activeLine}
              metrics={lineMetrics}
              declarations={store.resultDeclarations}
              timeStudies={store.timeStudies}
              standardCTs={store.standardCTs}
              currentRole={currentUser.role}
              currentUserName={currentUser.name}
              selectedDate={selectedDate}
              initialSubTab="shift"
              onSubmitDeclaration={handleSubmitDeclaration}
              onVerifyDeclaration={handleVerifyDeclaration}
              onCreateTimeStudy={handleCreateTimeStudy}
              onAddObservation={handleAddObservation}
              onToggleAbnormal={handleToggleAbnormal}
              onAddAttachment={handleAddAttachment}
              onTransitionStatus={handleTransitionTimeStudy}
            />
          )}

          {activeTab === 'ai-camera' && (
            <AiCameraStudyView
              line={activeLine}
              metrics={lineMetrics}
              currentRole={currentUser.role}
              onImportToTimeStudy={handleImportAiTimeStudy}
            />
          )}

          {activeTab === 'timestudy' && (
            <TimeStudyModule
              line={activeLine}
              timeStudies={store.timeStudies}
              standardCTs={store.standardCTs}
              currentRole={currentUser.role}
              currentUserName={currentUser.name}
              onCreateTimeStudy={handleCreateTimeStudy}
              onAddObservation={handleAddObservation}
              onToggleAbnormal={handleToggleAbnormal}
              onAddAttachment={handleAddAttachment}
              onTransitionStatus={handleTransitionTimeStudy}
            />
          )}

          {activeTab === 'config' && (
            <LineConfigModule
              line={activeLine}
              metrics={lineMetrics}
              currentRole={currentUser.role}
              onUpdateLineParams={handleUpdateLineParams}
              onCreateNewLine={handleCreateNewLine}
              onAddStation={handleAddStation}
              onDeleteStation={handleDeleteStation}
              onMoveStation={handleMoveStation}
              onUpdateStation={handleUpdateStation}
              onAddOperation={handleAddOperation}
              onUpdateOperation={handleUpdateOperation}
              onDeleteOperation={handleDeleteOperation}
              onMoveOperation={handleMoveOperation}
            />
          )}

          {activeTab === 'optimization' && (
            <OptimizationModule
              line={activeLine}
              metrics={lineMetrics}
              timeStudies={store.timeStudies}
              currentRole={currentUser.role}
              onApplyApprovedScenario={handleApplyApprovedScenario}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'improvements' && (
            <ImprovementTrackingModule
              vendors={store.vendors}
              lines={store.lines}
              improvements={store.improvements}
              auditLogs={store.auditLogs}
              selectedVendorId={selectedVendorId}
              onJumpToVendorLine={(vendorId, lineId) => {
                handleSelectVendor(vendorId);
                handleSelectLine(lineId);
                setActiveTab('simulation');
              }}
            />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white mt-6">
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              VENDOR 360° — Line Balance Control Center · Demo dataset ({store.vendors.length} Vendor, {store.lines.length} Line) persisted in browser storage.
            </span>
            <span className="font-mono tabular-nums">
              Last updated: {activeLine.lastUpdated}
            </span>
          </div>
        </footer>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg border border-slate-700">
          {toast}
        </div>
      )}
    </div>
  );
}
