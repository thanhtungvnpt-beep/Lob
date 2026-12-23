import {
  AutomationMode,
  LineComputedMetrics,
  Operation,
  ProductionLine,
  SimulationScenario,
  Station,
  StationComputedMetrics,
  TimeStudyObservation,
  TimeStudyStatus,
  UserRole,
} from '../types/ie';

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateTaktTime(
  netAvailableSeconds: number,
  dailyTarget: number
): number {
  if (!Number.isFinite(netAvailableSeconds) || !Number.isFinite(dailyTarget) || dailyTarget <= 0) {
    return 0;
  }
  return round1(netAvailableSeconds / dailyTarget);
}

/**
 * Only divides operation CT by operator count when the operation is genuinely parallelizable.
 * When machineLimited is true, parallel divisor is additionally capped by station machine quantity.
 */
export function calculateOperationEffectiveCT(
  op: Operation,
  stationOperators: number,
  stationMachineQty: number
): { effectiveCT: number; divisorUsed: number } {
  const safeOps = Math.max(1, Math.floor(stationOperators));
  const safeMachines = Math.max(1, Math.floor(stationMachineQty));

  if (!op.isParallelizable) {
    return { effectiveCT: op.standardCT, divisorUsed: 1 };
  }

  const divisor = op.machineLimited ? Math.min(safeOps, safeMachines) : safeOps;
  return {
    effectiveCT: op.standardCT / divisor,
    divisorUsed: divisor,
  };
}

/**
 * Returns the explicit station automation mode if configured, otherwise infers a sensible
 * default from machine metadata so existing saved lines stay backward-compatible.
 */
export function inferStationAutomationMode(station: Station): AutomationMode {
  if (station.automationMode) {
    return station.automationMode;
  }
  const desc = `${station.machine?.type || ''} ${station.machine?.name || ''}`.toLowerCase();
  if (/semi[- ]?auto|bán tự động/.test(desc)) {
    return 'Semi-Auto';
  }
  if (/\b(full auto|automated|auto|robot|plc|cnc|tự động)\b/.test(desc) && !/\bmanual\b/.test(desc)) {
    return 'Auto';
  }
  if (
    /press|tester|screw|dispens|welding|laser|vision|ict|fct|oven|solder|curing|rivet|torque/.test(
      desc
    )
  ) {
    return 'Semi-Auto';
  }
  return 'Manual';
}

export function calculateStationMetrics(
  station: Station,
  taktTime: number
): StationComputedMetrics {
  const safeTakt = taktTime > 0 ? taktTime : 1;
  const safeOps = Math.max(1, station.operatorCount);
  const safeMachines = Math.max(1, station.machine.quantity);

  let workContent = 0;
  let actualWorkContent = 0;
  let effectiveCT = 0;
  let parallelizableCT = 0;
  let nonParallelizableCT = 0;

  const operationBreakdown = station.operations
    .slice()
    .sort((a, b) => a.sequence - b.sequence)
    .map((op) => {
      const { effectiveCT: opEff, divisorUsed } = calculateOperationEffectiveCT(
        op,
        safeOps,
        safeMachines
      );
      workContent += op.standardCT;
      actualWorkContent += op.actualCT;
      effectiveCT += opEff;
      if (op.isParallelizable) {
        parallelizableCT += op.standardCT;
      } else {
        nonParallelizableCT += op.standardCT;
      }
      return {
        opId: op.id,
        opCode: op.opCode,
        name: op.name,
        standardCT: round1(op.standardCT),
        effectiveCT: round1(opEff),
        isParallelizable: op.isParallelizable,
        machineLimited: op.machineLimited,
        colorToken: op.colorToken,
        divisorUsed,
      };
    });

  const roundedWork = round1(workContent);
  const roundedActual = round1(actualWorkContent);
  const roundedEffective = round1(effectiveCT);
  const taktVariance = round1(roundedEffective - safeTakt);
  const idleTime = round1(Math.max(0, safeTakt - roundedEffective));
  const workloadPercent = round1((roundedEffective / safeTakt) * 100);
  const manpowerUtilizationPercent = round1(
    (roundedWork / (safeOps * safeTakt)) * 100
  );

  let status: StationComputedMetrics['status'] = 'normal';
  if (roundedEffective > safeTakt + 0.05) {
    status = 'bottleneck';
  } else if (workloadPercent >= 92) {
    status = 'warning';
  } else if (workloadPercent < 76) {
    status = 'underutilized';
  }

  const recommendations: string[] = [];
  let bottleneckReason = 'Balanced within Takt Time.';

  const constrainedParallelOps = operationBreakdown.filter(
    (o) => o.isParallelizable && o.machineLimited && safeOps > safeMachines
  );
  const nonParallelHeavyOps = operationBreakdown.filter(
    (o) => !o.isParallelizable && o.standardCT > safeTakt * 0.65
  );

  if (status === 'bottleneck') {
    if (constrainedParallelOps.length > 0) {
      bottleneckReason = `Machine-constrained: ${constrainedParallelOps[0].opCode} (${constrainedParallelOps[0].standardCT}s) is capped by ${safeMachines} fixture(s), leaving ${safeOps - safeMachines} operator(s) unable to split it.`;
      recommendations.push(
        `Add +1 machine/fixture (${station.machine.name}) to unlock full parallelization.`
      );
    } else if (nonParallelHeavyOps.length > 0) {
      bottleneckReason = `Sequential operation ${nonParallelHeavyOps[0].opCode} (${nonParallelHeavyOps[0].standardCT}s) cannot be split across operators, driving effective CT ${taktVariance > 0 ? `+${taktVariance}s` : ''} above Takt.`;
      recommendations.push(
        `Reassign parallelizable subtasks to an adjacent underutilized station or split ${nonParallelHeavyOps[0].opCode} into separate fixtures.`
      );
    } else if (parallelizableCT > 0 && safeOps < station.maxOperators) {
      const nextEff =
        nonParallelizableCT +
        parallelizableCT / Math.min(safeOps + 1, safeMachines);
      bottleneckReason = `Total workload (${roundedWork}s) exceeds Takt Time (${safeTakt}s) with ${safeOps} operator(s).`;
      recommendations.push(
        `Add +1 operator to reduce effective CT from ${roundedEffective}s to ~${round1(nextEff)}s.`
      );
    } else {
      bottleneckReason = `Effective CT (${roundedEffective}s) exceeds Takt Time (${safeTakt}s) by ${taktVariance}s.`;
      recommendations.push(
        `Evaluate equipment upgrade or rebalance sub-operations downstream.`
      );
    }

    if (nonParallelizableCT > 0 && parallelizableCT > 0 && safeOps < station.maxOperators) {
      const simWithExtraOp = round1(
        nonParallelizableCT +
          operationBreakdown
            .filter((o) => o.isParallelizable)
            .reduce(
              (acc, o) =>
                acc +
                o.standardCT /
                  (o.machineLimited ? Math.min(safeOps + 1, safeMachines) : safeOps + 1),
              0
            )
      );
      if (simWithExtraOp < roundedEffective) {
        recommendations.push(
          `Adding +1 operator lowers effective CT to ${simWithExtraOp}s (${simWithExtraOp <= safeTakt ? 'within' : 'still above'} ${safeTakt}s Takt).`
        );
      }
    }
  } else if (status === 'warning') {
    bottleneckReason = `High utilization (${workloadPercent}%). Small cycle variation could breach Takt Time.`;
    recommendations.push(
      `Monitor operator fatigue and micro-stoppages; keep WIP buffer stable.`
    );
  } else if (status === 'underutilized') {
    bottleneckReason = `Spare capacity of ${idleTime}s per cycle (${round1(100 - workloadPercent)}% idle headroom).`;
    if (safeOps > 1) {
      recommendations.push(
        `Candidate to release 1 operator to a bottleneck station.`
      );
    } else {
      recommendations.push(
        `Can absorb up to ${idleTime}s of reassigned work from adjacent overloaded stations.`
      );
    }
  }

  return {
    stationId: station.id,
    code: station.code,
    name: station.name,
    automationMode: inferStationAutomationMode(station),
    workContent: roundedWork,
    actualWorkContent: roundedActual,
    effectiveCT: roundedEffective,
    parallelizableCT: round1(parallelizableCT),
    nonParallelizableCT: round1(nonParallelizableCT),
    operatorCount: safeOps,
    machineCount: safeMachines,
    taktTime: safeTakt,
    taktVariance,
    idleTime,
    workloadPercent,
    manpowerUtilizationPercent,
    status,
    isPrimaryBottleneck: false,
    bottleneckReason,
    recommendations,
    operationBreakdown,
  };
}

export function calculateLineMetrics(line: ProductionLine): LineComputedMetrics {
  const taktTime = calculateTaktTime(line.availableWorkingTime, line.dailyTarget);
  const sortedStations = line.stations.slice().sort((a, b) => a.sequence - b.sequence);
  const stationMetrics = sortedStations.map((st) =>
    calculateStationMetrics(st, taktTime)
  );

  let primaryBottleneck: StationComputedMetrics | null = null;
  for (const sm of stationMetrics) {
    if (!primaryBottleneck || sm.effectiveCT > primaryBottleneck.effectiveCT) {
      primaryBottleneck = sm;
    }
  }
  if (primaryBottleneck) {
    primaryBottleneck.isPrimaryBottleneck = true;
  }

  const totalWorkContent = round1(
    stationMetrics.reduce((sum, s) => sum + s.workContent, 0)
  );
  const totalActualWorkContent = round1(
    stationMetrics.reduce((sum, s) => sum + s.actualWorkContent, 0)
  );
  const totalOperators = stationMetrics.reduce((sum, s) => sum + s.operatorCount, 0);
  const totalMachines = stationMetrics.reduce((sum, s) => sum + s.machineCount, 0);
  const spareOperators = Math.max(0, line.maxLineOperators - totalOperators);
  const bottleneckCT = primaryBottleneck ? primaryBottleneck.effectiveCT : 0;

  // LOB (%) = Total Work Content / (Total Number of Operators * Takt Time) * 100
  const lobDenominator = totalOperators * taktTime;
  const lobEfficiency =
    lobDenominator > 0 ? round1((totalWorkContent / lobDenominator) * 100) : 0;
  const balanceLoss = round1(Math.max(0, 100 - lobEfficiency));
  const totalIdleTime = round1(
    stationMetrics.reduce((sum, s) => sum + s.idleTime, 0)
  );

  const theoreticalDailyCapacity =
    bottleneckCT > 0 ? Math.floor(line.availableWorkingTime / bottleneckCT) : 0;
  const theoreticalHourlyCapacity =
    bottleneckCT > 0 ? Math.floor(3600 / bottleneckCT) : 0;
  const targetHourlyRate =
    taktTime > 0 ? Math.round(3600 / taktTime) : 0;
  const outputAchievementPercent =
    line.dailyTarget > 0
      ? round1((theoreticalDailyCapacity / line.dailyTarget) * 100)
      : 0;
  const dailyOutputGap = theoreticalDailyCapacity - line.dailyTarget;

  const totalStations = stationMetrics.length;
  let manualCount = 0;
  let semiAutoCount = 0;
  let autoCount = 0;
  let manualWorkContent = 0;
  let semiAutoWorkContent = 0;
  let autoWorkContent = 0;

  for (const sm of stationMetrics) {
    if (sm.automationMode === 'Auto') {
      autoCount += 1;
      autoWorkContent += sm.workContent;
    } else if (sm.automationMode === 'Semi-Auto') {
      semiAutoCount += 1;
      semiAutoWorkContent += sm.workContent;
    } else {
      manualCount += 1;
      manualWorkContent += sm.workContent;
    }
  }

  const stationAutoPercent = totalStations > 0 ? round1((autoCount / totalStations) * 100) : 0;
  const stationSemiPercent = totalStations > 0 ? round1((semiAutoCount / totalStations) * 100) : 0;
  const stationManualPercent = totalStations > 0 ? round1((manualCount / totalStations) * 100) : 0;
  const weightedAutoPercent =
    totalStations > 0 ? round1(((autoCount + semiAutoCount * 0.5) / totalStations) * 100) : 0;

  const workContentAutoPercent =
    totalWorkContent > 0 ? round1((autoWorkContent / totalWorkContent) * 100) : 0;
  const workContentSemiPercent =
    totalWorkContent > 0 ? round1((semiAutoWorkContent / totalWorkContent) * 100) : 0;
  const workContentManualPercent =
    totalWorkContent > 0 ? round1((manualWorkContent / totalWorkContent) * 100) : 0;

  return {
    lineId: line.id,
    taktTime,
    totalWorkContent,
    totalActualWorkContent,
    totalOperators,
    totalMachines,
    spareOperators,
    bottleneckStation: primaryBottleneck,
    bottleneckCT,
    lobEfficiency,
    balanceLoss,
    totalIdleTime,
    theoreticalDailyCapacity,
    theoreticalHourlyCapacity,
    targetHourlyRate,
    outputAchievementPercent,
    dailyOutputGap,
    automationStats: {
      manualCount,
      semiAutoCount,
      autoCount,
      totalStations,
      stationAutoPercent,
      stationSemiPercent,
      stationManualPercent,
      weightedAutoPercent,
      manualWorkContent: round1(manualWorkContent),
      semiAutoWorkContent: round1(semiAutoWorkContent),
      autoWorkContent: round1(autoWorkContent),
      workContentAutoPercent,
      workContentSemiPercent,
      workContentManualPercent,
    },
    stationMetrics,
  };
}

/**
 * Aggregates workstation automation metrics across multiple lines (e.g. a vendor or all vendors).
 */
export function aggregateAutomationStats(metricsList: LineComputedMetrics[]) {
  let manualCount = 0;
  let semiAutoCount = 0;
  let autoCount = 0;
  let manualWorkContent = 0;
  let semiAutoWorkContent = 0;
  let autoWorkContent = 0;

  for (const m of metricsList) {
    manualCount += m.automationStats.manualCount;
    semiAutoCount += m.automationStats.semiAutoCount;
    autoCount += m.automationStats.autoCount;
    manualWorkContent += m.automationStats.manualWorkContent;
    semiAutoWorkContent += m.automationStats.semiAutoWorkContent;
    autoWorkContent += m.automationStats.autoWorkContent;
  }

  const totalStations = manualCount + semiAutoCount + autoCount;
  const totalWorkContent = manualWorkContent + semiAutoWorkContent + autoWorkContent;

  return {
    manualCount,
    semiAutoCount,
    autoCount,
    totalStations,
    stationAutoPercent: totalStations > 0 ? round1((autoCount / totalStations) * 100) : 0,
    stationSemiPercent: totalStations > 0 ? round1((semiAutoCount / totalStations) * 100) : 0,
    stationManualPercent: totalStations > 0 ? round1((manualCount / totalStations) * 100) : 0,
    weightedAutoPercent:
      totalStations > 0 ? round1(((autoCount + semiAutoCount * 0.5) / totalStations) * 100) : 0,
    manualWorkContent: round1(manualWorkContent),
    semiAutoWorkContent: round1(semiAutoWorkContent),
    autoWorkContent: round1(autoWorkContent),
    totalWorkContent: round1(totalWorkContent),
    workContentAutoPercent:
      totalWorkContent > 0 ? round1((autoWorkContent / totalWorkContent) * 100) : 0,
    workContentSemiPercent:
      totalWorkContent > 0 ? round1((semiAutoWorkContent / totalWorkContent) * 100) : 0,
    workContentManualPercent:
      totalWorkContent > 0 ? round1((manualWorkContent / totalWorkContent) * 100) : 0,
  };
}

export function cloneLineWithAdjustments(
  line: ProductionLine,
  adjustments: SimulationScenario['adjustments']
): ProductionLine {
  const cloned: ProductionLine = JSON.parse(JSON.stringify(line));
  for (const adj of adjustments) {
    const st = cloned.stations.find((s) => s.id === adj.stationId);
    if (!st) continue;
    if (adj.operatorDelta) {
      st.operatorCount = Math.max(
        1,
        Math.min(st.maxOperators + 2, st.operatorCount + adj.operatorDelta)
      );
    }
    if (adj.machineDelta) {
      st.machine.quantity = Math.max(
        1,
        Math.min(st.machine.maxQuantity + 2, st.machine.quantity + adj.machineDelta)
      );
    }
    if (adj.reassignedOp) {
      const target = cloned.stations.find((s) => s.id === adj.reassignedOp?.toStationId);
      const opIdx = st.operations.findIndex((o) => o.id === adj.reassignedOp?.opId);
      if (target && opIdx >= 0) {
        const [moved] = st.operations.splice(opIdx, 1);
        moved.stationId = target.id;
        moved.sequence = target.operations.length + 1;
        target.operations.push(moved);
      }
    }
  }
  return cloned;
}

/**
 * Generates all 5 required IE optimization scenarios using real simulated calculations.
 */
export function generateOptimizationScenarios(
  line: ProductionLine
): SimulationScenario[] {
  const base = calculateLineMetrics(line);
  const scenarios: SimulationScenario[] = [];
  if (!base.bottleneckStation || line.stations.length < 2) {
    return scenarios;
  }

  const bnMetric = base.bottleneckStation;
  const bnStation = line.stations.find((s) => s.id === bnMetric.stationId)!;
  const donorMetric = base.stationMetrics
    .filter((s) => s.stationId !== bnMetric.stationId && s.operatorCount > 1)
    .sort((a, b) => a.workloadPercent - b.workloadPercent)[0];
  const underUtilMetric = base.stationMetrics
    .filter((s) => s.stationId !== bnMetric.stationId)
    .sort((a, b) => a.effectiveCT - b.effectiveCT)[0];

  const makeScenario = (
    id: string,
    type: SimulationScenario['type'],
    title: string,
    summary: string,
    adjustments: SimulationScenario['adjustments'],
    constraints: string[],
    risks: string[]
  ): SimulationScenario => {
    const simulatedLine = cloneLineWithAdjustments(line, adjustments);
    const sim = calculateLineMetrics(simulatedLine);
    const outputDeltaPct =
      base.theoreticalDailyCapacity > 0
        ? round1(
            ((sim.theoreticalDailyCapacity - base.theoreticalDailyCapacity) /
              base.theoreticalDailyCapacity) *
              100
          )
        : 0;
    return {
      id,
      lineId: line.id,
      type,
      title,
      summary,
      currentManpower: base.totalOperators,
      proposedManpower: sim.totalOperators,
      currentCT: base.bottleneckCT,
      estimatedNewCT: sim.bottleneckCT,
      currentLOB: base.lobEfficiency,
      estimatedNewLOB: sim.lobEfficiency,
      currentOutputDaily: base.theoreticalDailyCapacity,
      expectedOutputDaily: sim.theoreticalDailyCapacity,
      improvementPercent: outputDeltaPct,
      constraints,
      risks,
      adjustments,
      approvalStatus: 'Proposed',
      createdAt: new Date().toISOString().slice(0, 10),
    };
  };

  // Scenario 1: Reallocate Operators
  if (donorMetric) {
    scenarios.push(
      makeScenario(
        `scn-realloc-${line.id}`,
        'Reallocate Operators',
        `Reallocate 1 operator: ${donorMetric.code} → ${bnMetric.code}`,
        `Shift surplus operator capacity from ${donorMetric.code} (${donorMetric.workloadPercent}% load) to primary bottleneck ${bnMetric.code} without adding headcount.`,
        [
          { stationId: donorMetric.stationId, operatorDelta: -1 },
          { stationId: bnStation.id, operatorDelta: 1 },
        ],
        [
          `Requires cross-training certification for ${bnMetric.code}.`,
          `${donorMetric.code} must remain ≤ Takt Time (${base.taktTime}s) with reduced staffing.`,
        ],
        [
          `Higher workload at ${donorMetric.code} may elevate fatigue or rework if skill gap exists.`,
        ]
      )
    );
  } else {
    const nextBn = base.stationMetrics.find((s) => s.stationId !== bnMetric.stationId);
    scenarios.push(
      makeScenario(
        `scn-realloc-${line.id}`,
        'Reallocate Operators',
        `Rebalance workload buffer at ${bnMetric.code}`,
        `Single-operator stations cannot donate headcount directly; preview reassigning 1 operator pool slot to ${bnMetric.code} (${bnMetric.effectiveCT}s) and auditing ${nextBn?.code || 'adjacent station'} cycle balance.`,
        [{ stationId: bnStation.id, operatorDelta: 1 }],
        [
          `Current non-bottleneck stations operate at minimum 1 operator each.`,
          `Shared fixture limits at ${bnMetric.code} may restrict full parallel CT reduction.`,
        ],
        [
          `Headcount increases by +1 if no cross-line floating operator is available.`,
        ]
      )
    );
  }

  // Scenario 2: Add an Operator
  scenarios.push(
    makeScenario(
      `scn-add-op-${line.id}`,
      'Add Operator',
      `Add +1 operator to ${bnMetric.code}`,
      `Deploy ${base.spareOperators > 0 ? '1 spare line operator' : '1 additional operator'} to bottleneck station ${bnMetric.code} (${bnMetric.name}) to relieve parallelizable work content.`,
      [{ stationId: bnStation.id, operatorDelta: 1 }],
      [
        `Workstation footprint must accommodate ${bnStation.operatorCount + 1} operators safely.`,
        `Non-parallelizable operations remain capped at 1x speed unless fixture is split.`,
      ],
      [
        `Total manpower rises from ${base.totalOperators} to ${base.totalOperators + 1}; LOB% may dip if station CT drops far below Takt.`,
      ]
    )
  );

  // Scenario 3: Remove an Operator
  const removable = base.stationMetrics
    .filter((s) => s.operatorCount > 1)
    .sort((a, b) => a.manpowerUtilizationPercent - b.manpowerUtilizationPercent)[0];
  if (removable) {
    scenarios.push(
      makeScenario(
        `scn-rem-op-${line.id}`,
        'Remove Operator',
        `Remove 1 operator from ${removable.code}`,
        `Reduce labor cost by removing 1 operator from ${removable.code} (${removable.manpowerUtilizationPercent}% utilization) to evaluate minimum viable staffing.`,
        [{ stationId: removable.stationId, operatorDelta: -1 }],
        [
          `Verify quality yield and ESD/safety SOP compliance with ${removable.operatorCount - 1} operator(s).`,
        ],
        [
          `Effective CT at ${removable.code} increases significantly and may create a new bottleneck.`,
        ]
      )
    );
  }

  // Scenario 4: Reassign Operations between stations
  const movableOp = bnStation.operations
    .slice()
    .sort((a, b) => a.standardCT - b.standardCT)
    .find((o) => o.standardCT <= Math.max(12, underUtilMetric?.idleTime + 6 || 10));
  if (movableOp && underUtilMetric) {
    scenarios.push(
      makeScenario(
        `scn-reassign-${line.id}`,
        'Reassign Operations',
        `Move ${movableOp.opCode} (${movableOp.standardCT}s) from ${bnMetric.code} → ${underUtilMetric.code}`,
        `Transfer lightweight operation "${movableOp.name}" to underutilized station ${underUtilMetric.code} (${underUtilMetric.idleTime}s idle headroom) to flatten the Yamazumi chart.`,
        [
          {
            stationId: bnStation.id,
            reassignedOp: {
              opId: movableOp.id,
              toStationId: underUtilMetric.stationId,
            },
          },
        ],
        [
          `Verify physical process sequence and WIP travel distance between ${bnMetric.code} and ${underUtilMetric.code}.`,
          `Update Standard Work Instruction (SOP) and re-run Time Study.`,
        ],
        [
          `Potential ESD/handling damage risk if sub-assembly moves out of clean fixture sequence.`,
        ]
      )
    );
  }

  // Scenario 5: Add or Change Equipment
  scenarios.push(
    makeScenario(
      `scn-equip-${line.id}`,
      'Add/Change Equipment',
      `Add +1 parallel fixture/machine at ${bnMetric.code}`,
      `Install an additional ${bnStation.machine.name} unit so parallel operators at ${bnMetric.code} are no longer blocked by a single shared fixture.`,
      [
        {
          stationId: bnStation.id,
          machineDelta: 1,
        },
      ],
      [
        `EQM approval, calibration certificate, and power/pneumatic utility hookup required.`,
        `Lead time estimate: 5–10 business days pending vendor CapEx sign-off.`,
      ],
      [
        `Upfront equipment CapEx and floor-space reconfiguration required.`,
      ]
    )
  );

  return scenarios;
}

export function calculateTimeStudyStats(observations: TimeStudyObservation[]) {
  if (observations.length === 0) {
    return {
      count: 0,
      validCount: 0,
      abnormalCount: 0,
      rawAverage: 0,
      validAverage: 0,
      min: 0,
      max: 0,
      stdDev: 0,
      hasBreakdown: false,
      avgManual: 0,
      avgMachine: 0,
      avgWait: 0,
      primaryConstraint: 'none' as 'none' | 'manual' | 'machine' | 'balanced',
    };
  }
  const allTimes = observations.map((o) => o.observedSeconds);
  const validObs = observations.filter((o) => !o.isAbnormal);
  const activeObs = validObs.length > 0 ? validObs : observations;
  const validTimes = validObs.map((o) => o.observedSeconds);
  const active = activeObs.map((o) => o.observedSeconds);

  const sumAll = allTimes.reduce((a, b) => a + b, 0);
  const sumActive = active.reduce((a, b) => a + b, 0);
  const mean = sumActive / active.length;
  const variance =
    active.reduce((acc, t) => acc + (t - mean) * (t - mean), 0) / active.length;

  const breakdownObs = activeObs.filter(
    (o) =>
      o.manualSeconds !== undefined ||
      o.machineSeconds !== undefined ||
      o.waitSeconds !== undefined
  );
  const hasBreakdown = breakdownObs.length > 0;
  const avgManual = hasBreakdown
    ? round2(
        breakdownObs.reduce((s, o) => s + (o.manualSeconds || 0), 0) /
          breakdownObs.length
      )
    : 0;
  const avgMachine = hasBreakdown
    ? round2(
        breakdownObs.reduce((s, o) => s + (o.machineSeconds || 0), 0) /
          breakdownObs.length
      )
    : 0;
  const avgWait = hasBreakdown
    ? round2(
        breakdownObs.reduce((s, o) => s + (o.waitSeconds || 0), 0) /
          breakdownObs.length
      )
    : 0;
  const primaryConstraint: 'none' | 'manual' | 'machine' | 'balanced' = !hasBreakdown
    ? 'none'
    : avgMachine > avgManual + 0.5
    ? 'machine'
    : avgManual > avgMachine + 0.5
    ? 'manual'
    : 'balanced';

  return {
    count: observations.length,
    validCount: validTimes.length,
    abnormalCount: observations.length - validTimes.length,
    rawAverage: round2(sumAll / allTimes.length),
    validAverage: round2(mean),
    min: round2(Math.min(...active)),
    max: round2(Math.max(...active)),
    stdDev: round2(Math.sqrt(variance)),
    hasBreakdown,
    avgManual,
    avgMachine,
    avgWait,
    primaryConstraint,
  };
}

export function getNextWorkflowStatus(
  current: TimeStudyStatus
): TimeStudyStatus | null {
  switch (current) {
    case 'Draft':
      return 'Submitted';
    case 'Submitted':
      return 'Production Leader Confirmed';
    case 'Production Leader Confirmed':
      return 'Group IE Verified';
    case 'Group IE Verified':
      return 'Approved';
    default:
      return null;
  }
}

export type PermissionAction =
  | 'edit_line_config'
  | 'adjust_operators'
  | 'adjust_machines'
  | 'create_time_study'
  | 'submit_time_study'
  | 'confirm_time_study'
  | 'verify_time_study'
  | 'approve_time_study'
  | 'approve_scenario'
  | 'edit_target';

export function canPerform(role: UserRole, action: PermissionAction): boolean {
  if (role === 'Admin') return true;
  switch (action) {
    case 'edit_line_config':
      return role === 'Vendor IE' || role === 'Group IE';
    case 'adjust_operators':
      return (
        role === 'Vendor IE' ||
        role === 'Production Leader' ||
        role === 'Group IE'
      );
    case 'adjust_machines':
      return role === 'EQM' || role === 'Group IE' || role === 'Vendor IE';
    case 'create_time_study':
    case 'submit_time_study':
      return role === 'Vendor IE' || role === 'Group IE';
    case 'confirm_time_study':
      return role === 'Production Leader';
    case 'verify_time_study':
    case 'approve_time_study':
    case 'approve_scenario':
      return role === 'Group IE';
    case 'edit_target':
      return role === 'Planner' || role === 'Group IE';
    default:
      return false;
  }
}
