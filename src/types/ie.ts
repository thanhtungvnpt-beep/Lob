export type UserRole =
  | 'Vendor IE'
  | 'Production Leader'
  | 'Group IE'
  | 'Planner'
  | 'EQM'
  | 'Quality'
  | 'Admin'
  | 'Management';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  vendorScope: string | 'ALL';
  initials: string;
}

export interface Vendor {
  id: string;
  code: string;
  name: string;
  country: string;
  tier: string;
  isDemoData: boolean;
}

export interface Factory {
  id: string;
  vendorId: string;
  code: string;
  name: string;
  location: string;
}

export interface Process {
  id: string;
  name: string;
  code: string;
}

export interface SubProcess {
  id: string;
  processId: string;
  name: string;
  code: string;
}

export interface Block {
  id: string;
  factoryId: string;
  name: string;
  code: string;
}

export interface Model {
  id: string;
  vendorId: string;
  code: string;
  name: string;
  category: string;
}

export interface Machine {
  id: string;
  code: string;
  name: string;
  type: string;
  quantity: number;
  maxQuantity: number;
  status: 'Running' | 'Warning' | 'Maintenance' | 'Standby';
  loadPercent: number;
  tempCelsius: number;
  eqmVerified: boolean;
  cycleCapacitySeconds: number;
  notes: string;
}

export interface OperatorAllocation {
  id: string;
  stationId: string;
  skillLevel: 'Trainee' | 'Standard' | 'Certified' | 'Master';
  operatorCode: string;
  assignedOpIds: string[];
  shift: number;
}

export interface Operation {
  id: string;
  stationId: string;
  opCode: string;
  name: string;
  standardCT: number; // seconds
  actualCT: number; // seconds
  revision: number;
  sequence: number;
  requiredOperators: number;
  isParallelizable: boolean; // critical IE constraint: only divide CT by operators when true
  machineLimited: boolean; // if true, parallel capacity capped by station machine quantity
  machineName: string;
  requiredSkill: string;
  inputItem: string;
  outputItem: string;
  qualityCheck: boolean;
  colorToken: string;
  notes?: string;
}

export type AutomationMode = 'Manual' | 'Semi-Auto' | 'Auto';

export interface Station {
  id: string;
  lineId: string;
  code: string; // ST-01, ST-02...
  name: string;
  sequence: number;
  automationMode?: AutomationMode; // Optional for backward compatibility with saved lines
  operatorCount: number;
  maxOperators: number;
  machine: Machine;
  operations: Operation[];
  allocations: OperatorAllocation[];
  wipBufferCount: number;
  qualityYieldPercent: number;
}

export interface PerformancePoint {
  label: string;
  lobPercent: number;
  outputPerHour: number;
  bottleneckCT: number;
  taktTime: number;
  targetOutputPerHour: number;
}

export interface ProductionLine {
  id: string;
  vendorId: string;
  factoryId: string;
  processId: string;
  subProcessId: string;
  blockId: string;
  modelId: string;
  code: string;
  name: string;
  description: string;
  dailyTarget: number;
  availableWorkingTime: number; // net available seconds per day
  shifts: number;
  maxLineOperators: number;
  actualOutputPerHour?: number; // optional observed actual; otherwise derived from bottleneck
  targetLobPercent: number;
  dataSource: 'Demo' | 'Production';
  lastUpdated: string;
  stations: Station[];
  trendHistory: PerformancePoint[];
}

export type TimeStudyStatus =
  | 'Draft'
  | 'Submitted'
  | 'Production Leader Confirmed'
  | 'Group IE Verified'
  | 'Approved'
  | 'Improvement Required';

export interface TimeStudyObservation {
  id: string;
  index: number;
  observedSeconds: number;
  manualSeconds?: number; // H/T: thao tác người
  machineSeconds?: number; // M/CT: thời gian máy tự chạy
  waitSeconds?: number; // W/T: thời gian chờ/di chuyển
  operatorCount: number;
  isAbnormal: boolean;
  abnormalReason?: string;
  timestamp: string;
}

export interface TimeStudyAttachment {
  id: string;
  name: string;
  kind: 'video' | 'document' | 'photo';
  sizeLabel: string;
  uploadedAt: string;
}

export interface ApprovalHistory {
  id: string;
  entityType: 'TimeStudy' | 'Scenario' | 'LineConfig' | 'Improvement';
  entityId: string;
  fromStatus: string;
  toStatus: string;
  actorName: string;
  actorRole: UserRole;
  comment: string;
  timestamp: string;
}

export interface StandardCycleTime {
  id: string;
  operationId: string;
  opCode: string;
  revision: number;
  approvedCT: number;
  previousCT: number | null;
  sourceTimeStudyId: string;
  approvedBy: string;
  approvedAt: string;
  status: 'Active' | 'Superseded';
}

export interface TimeStudy {
  id: string;
  lineId: string;
  stationId: string;
  operationId: string;
  opCode: string;
  operationName: string;
  currentStandardCT: number;
  proposedRevision: number;
  operatorCount: number;
  observedBy: string;
  observedDate: string;
  observations: TimeStudyObservation[];
  attachments: TimeStudyAttachment[];
  status: TimeStudyStatus;
  notes: string;
  approvalHistory: ApprovalHistory[];
}

export type ScenarioType =
  | 'Reallocate Operators'
  | 'Add Operator'
  | 'Remove Operator'
  | 'Reassign Operations'
  | 'Add/Change Equipment';

export interface StationAdjustment {
  stationId: string;
  operatorDelta?: number;
  machineDelta?: number;
  reassignedOp?: {
    opId: string;
    toStationId: string;
  };
}

export interface SimulationScenario {
  id: string;
  lineId: string;
  type: ScenarioType;
  title: string;
  summary: string;
  currentManpower: number;
  proposedManpower: number;
  currentCT: number;
  estimatedNewCT: number;
  currentLOB: number;
  estimatedNewLOB: number;
  currentOutputDaily: number;
  expectedOutputDaily: number;
  improvementPercent: number;
  constraints: string[];
  risks: string[];
  adjustments: StationAdjustment[];
  approvalStatus: 'Proposed' | 'Pending Review' | 'Approved' | 'Rejected' | 'Applied';
  createdAt: string;
  reviewedBy?: string;
}

export interface ImprovementSnapshot {
  cycleTime: number;
  taktTime: number;
  lobEfficiency: number;
  totalManpower: number;
  productionCapacityDaily: number;
  bottleneckStation: string;
  outputAchievementPercent: number;
}

export interface ImprovementAction {
  id: string;
  lineId: string;
  vendorId: string;
  modelCode: string;
  title: string;
  category: ScenarioType;
  status: 'Completed' | 'In Verification' | 'Planned';
  owner: string;
  completedAt: string;
  before: ImprovementSnapshot;
  after: ImprovementSnapshot;
  notes: string;
}

export interface AuditLogEntry {
  id: string;
  lineId?: string;
  entityType: string;
  entityId: string;
  action: string;
  field: string;
  previousValue: string;
  newValue: string;
  user: string;
  role: UserRole;
  timestamp: string;
}

export interface NotificationItem {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  timestamp: string;
  read: boolean;
  targetModule?: ModuleTab;
}

export type ModuleTab =
  | 'home'
  | 'overview'
  | 'lob'
  | 'simulation'
  | 'balance'
  | 'declaration'
  | 'ai-camera'
  | 'mobile'
  | 'config'
  | 'timestudy'
  | 'optimization'
  | 'improvements';

export interface FieldDraftSession {
  id: string;
  kind: 'stopwatch' | 'video';
  lineId: string;
  lineCode: string;
  stationId: string;
  stationCode: string;
  operationId: string;
  opCode: string;
  operationName: string;
  operatorCount: number;
  currentStandardCT: number;
  taktTime: number;
  laps: Array<{
    id: string;
    seconds: number;
    manualSeconds?: number;
    machineSeconds?: number;
    waitSeconds?: number;
    isAbnormal: boolean;
    abnormalReason?: string;
    timestamp: string;
  }>;
  videoName?: string;
  videoSizeLabel?: string;
  notes: string;
  createdAt: string;
}

export interface AiCycleDetection {
  index: number;
  startSecond: number;
  endSecond: number;
  durationSeconds: number;
  manualSeconds?: number;
  machineSeconds?: number;
  waitSeconds?: number;
  isMachineBottleneck?: boolean;
  isAbnormal: boolean;
  abnormalReason: string;
  phaseBreakdown: string;
  confidence: number;
}

export interface AiVideoAnalysisResult {
  summary: string;
  videoQualityNotes: string;
  detectedCycles: AiCycleDetection[];
  wasteObservations: string[];
  recommendations: string[];
  modelUsed: string;
  analyzedAt: string;
}

export interface ResultDeclaration {
  id: string;
  lineId: string;
  vendorId: string;
  date: string;
  shift: number;
  targetOutput: number;
  actualOutput: number;
  actualOperators: number;
  defectCount: number;
  downtimeMinutes: number;
  reportedBy: string;
  status: 'Submitted' | 'Verified';
  notes: string;
  lobSnapshot: number;
  bottleneckSnapshot: string;
}

export type InspectorMode = 'station' | 'operator' | 'machine';

export interface StationComputedMetrics {
  stationId: string;
  code: string;
  name: string;
  automationMode: AutomationMode;
  workContent: number; // sum of op standard CT (non-divided)
  actualWorkContent: number; // sum of op actual CT
  effectiveCT: number; // realistic effective CT considering parallelizable & machine limits
  parallelizableCT: number;
  nonParallelizableCT: number;
  operatorCount: number;
  machineCount: number;
  taktTime: number;
  taktVariance: number; // effectiveCT - taktTime (+ means over takt)
  idleTime: number; // max(0, taktTime - effectiveCT)
  workloadPercent: number; // (effectiveCT / taktTime) * 100
  manpowerUtilizationPercent: number; // (workContent / (operatorCount * taktTime)) * 100
  status: 'bottleneck' | 'warning' | 'normal' | 'underutilized';
  isPrimaryBottleneck: boolean;
  bottleneckReason: string;
  recommendations: string[];
  operationBreakdown: Array<{
    opId: string;
    opCode: string;
    name: string;
    standardCT: number;
    effectiveCT: number;
    isParallelizable: boolean;
    machineLimited: boolean;
    colorToken: string;
    divisorUsed: number;
  }>;
}

export interface LineComputedMetrics {
  lineId: string;
  taktTime: number;
  totalWorkContent: number;
  totalActualWorkContent: number;
  totalOperators: number;
  totalMachines: number;
  spareOperators: number;
  bottleneckStation: StationComputedMetrics | null;
  bottleneckCT: number;
  lobEfficiency: number; // Total Work Content / (Total Operators * Takt Time) * 100
  balanceLoss: number; // 100 - LOB
  totalIdleTime: number; // sum of idle times across stations
  theoreticalDailyCapacity: number;
  theoreticalHourlyCapacity: number;
  targetHourlyRate: number;
  outputAchievementPercent: number;
  dailyOutputGap: number; // capacity - dailyTarget
  automationStats: {
    manualCount: number;
    semiAutoCount: number;
    autoCount: number;
    totalStations: number;
    stationAutoPercent: number;
    stationSemiPercent: number;
    stationManualPercent: number;
    weightedAutoPercent: number;
    manualWorkContent: number;
    semiAutoWorkContent: number;
    autoWorkContent: number;
    workContentAutoPercent: number;
    workContentSemiPercent: number;
    workContentManualPercent: number;
  };
  stationMetrics: StationComputedMetrics[];
}
