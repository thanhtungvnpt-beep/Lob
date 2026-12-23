import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Lock,
  ShieldAlert,
  Sparkles,
  Wrench,
  Users,
} from 'lucide-react';
import {
  LineComputedMetrics,
  ModuleTab,
  ProductionLine,
  SimulationScenario,
  TimeStudy,
  UserRole,
} from '../types/ie';
import {
  calculateLineMetrics,
  calculateTimeStudyStats,
  canPerform,
  cloneLineWithAdjustments,
  generateOptimizationScenarios,
} from '../utils/ieCalculations';

interface OptimizationModuleProps {
  line: ProductionLine;
  metrics: LineComputedMetrics;
  timeStudies?: TimeStudy[];
  currentRole: UserRole;
  onApplyApprovedScenario: (scenario: SimulationScenario) => void;
  onNavigateTab?: (tab: ModuleTab) => void;
}

export const OptimizationModule: React.FC<OptimizationModuleProps> = ({
  line,
  metrics,
  timeStudies = [],
  currentRole,
  onApplyApprovedScenario,
  onNavigateTab,
}) => {
  const scenarios = useMemo(() => generateOptimizationScenarios(line), [line]);
  const [selectedId, setSelectedId] = useState<string>(scenarios[0]?.id || '');
  const [appliedIds, setAppliedIds] = useState<Record<string, boolean>>({});
  const [reviewRequestedIds, setReviewRequestedIds] = useState<Record<string, boolean>>({});
  const [confirmingScenario, setConfirmingScenario] = useState<SimulationScenario | null>(null);

  const canApprove = canPerform(currentRole, 'approve_scenario');

  const activeScenario =
    scenarios.find((s) => s.id === selectedId) || scenarios[0] || null;

  const simulatedMetrics = useMemo(() => {
    if (!activeScenario) return null;
    const simLine = cloneLineWithAdjustments(line, activeScenario.adjustments);
    return calculateLineMetrics(simLine);
  }, [activeScenario, line]);

  // Compute data-driven IE advisory insights for the 3 non-automated improvement levers
  const advisoryInsights = useMemo(() => {
    const bnMetric = metrics.bottleneckStation;
    const bnStation = bnMetric
      ? line.stations.find((s) => s.id === bnMetric.stationId)
      : null;

    const bnStudies = bnMetric
      ? timeStudies.filter(
          (ts) => ts.lineId === line.id && ts.stationId === bnMetric.stationId
        )
      : [];
    const latestMmStats = bnStudies
      .map((ts) => calculateTimeStudyStats(ts.observations))
      .find((st) => st.hasBreakdown);

    const hasMachineConstraint =
      Boolean(
        bnMetric?.operationBreakdown.some((o) => o.isParallelizable && o.machineLimited)
      ) || latestMmStats?.primaryConstraint === 'machine';

    const underUtilStations = metrics.stationMetrics
      .filter((s) => s.status === 'underutilized')
      .sort((a, b) => a.workloadPercent - b.workloadPercent);

    const totalIdleSec = metrics.totalIdleTime;
    const taktGap = bnMetric ? Math.max(0, bnMetric.taktVariance) : 0;

    return {
      bnMetric,
      bnStation,
      latestMmStats,
      hasMachineConstraint,
      underUtilStations,
      totalIdleSec,
      taktGap,
    };
  }, [line, metrics, timeStudies]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#0F766E]" />
            Manpower Optimization & Scenario Engine
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Automated IE analysis for {line.code}: evaluates reallocation, staffing, operation reassignment, and equipment constraints. Human approval required before applying changes.
          </p>
        </div>
        {!canApprove && (
          <span className="flex items-center gap-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-md">
            <Lock className="w-3.5 h-3.5" /> Group IE or Admin role required to approve & execute scenarios
          </span>
        )}
      </div>

      {/* Diagnostic Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <DiagCard
          label="Overloaded Stations (> Takt)"
          value={String(metrics.stationMetrics.filter((s) => s.status === 'bottleneck').length)}
          detail={metrics.stationMetrics
            .filter((s) => s.status === 'bottleneck')
            .map((s) => s.code)
            .join(', ') || 'None'}
          tone="red"
        />
        <DiagCard
          label="Underutilized (< 76%)"
          value={String(metrics.stationMetrics.filter((s) => s.status === 'underutilized').length)}
          detail={metrics.stationMetrics
            .filter((s) => s.status === 'underutilized')
            .map((s) => s.code)
            .join(', ') || 'None'}
          tone="blue"
        />
        <DiagCard
          label="Spare Line Headcount"
          value={`${metrics.spareOperators} ops`}
          detail={`${metrics.totalOperators} / ${line.maxLineOperators} allocated`}
          tone="teal"
        />
        <DiagCard
          label="Current Target Gap"
          value={`${metrics.dailyOutputGap >= 0 ? '+' : ''}${metrics.dailyOutputGap} pcs/day`}
          detail={`Capacity ${metrics.theoreticalDailyCapacity} vs ${line.dailyTarget}`}
          tone={metrics.dailyOutputGap >= 0 ? 'teal' : 'red'}
        />
      </div>

      {/* Scenario Cards + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 space-y-2.5">
          {scenarios.map((scn) => {
            const active = activeScenario?.id === scn.id;
            const isApplied = !!appliedIds[scn.id];
            const isReview = !!reviewRequestedIds[scn.id];
            return (
              <button
                key={scn.id}
                onClick={() => setSelectedId(scn.id)}
                className={`w-full text-left rounded-lg border p-3.5 transition-all ${
                  active
                    ? 'bg-white border-[#0F766E] ring-2 ring-teal-100'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-blue-700">
                    {scn.type}
                  </span>
                  <span
                    className={`text-[11px] font-mono font-bold tabular-nums ${
                      scn.improvementPercent > 0
                        ? 'text-[#0F766E]'
                        : scn.improvementPercent < 0
                        ? 'text-[#B91C1C]'
                        : 'text-slate-500'
                    }`}
                  >
                    {scn.improvementPercent > 0 ? `+${scn.improvementPercent}%` : `${scn.improvementPercent}%`} output
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900 mt-1 leading-snug">
                  {scn.title}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-600 tabular-nums">
                  <span>
                    CT: {scn.currentCT.toFixed(1)}s →{' '}
                    <strong className={scn.estimatedNewCT <= metrics.taktTime ? 'text-[#0F766E]' : 'text-slate-900'}>
                      {scn.estimatedNewCT.toFixed(1)}s
                    </strong>
                  </span>
                  <span>
                    LOB: {scn.currentLOB.toFixed(1)}% →{' '}
                    <strong>{scn.estimatedNewLOB.toFixed(1)}%</strong>
                  </span>
                  <span>
                    Ops: {scn.currentManpower} → {scn.proposedManpower}
                  </span>
                </div>
                {(isApplied || isReview) && (
                  <p className={`mt-2 text-[11px] font-semibold ${isApplied ? 'text-[#0F766E]' : 'text-amber-700'}`}>
                    {isApplied ? 'Applied to line & logged in history' : 'Submitted for Group IE review'}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {/* Right Side: Detailed Before vs After Comparison & Approval */}
        <div className="xl:col-span-7">
          {activeScenario && simulatedMetrics && (
            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <span className="text-[11px] font-semibold text-blue-700">
                  {activeScenario.type}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  {activeScenario.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {activeScenario.summary}
                </p>
              </div>

              {/* Before vs After KPI Comparison Matrix */}
              <div className="p-5 space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <CompareBox
                    label="Bottleneck CT"
                    before={`${activeScenario.currentCT.toFixed(1)}s`}
                    after={`${activeScenario.estimatedNewCT.toFixed(1)}s`}
                    positive={activeScenario.estimatedNewCT <= activeScenario.currentCT}
                  />
                  <CompareBox
                    label="LOB Efficiency"
                    before={`${activeScenario.currentLOB.toFixed(1)}%`}
                    after={`${activeScenario.estimatedNewLOB.toFixed(1)}%`}
                    positive={activeScenario.estimatedNewLOB >= activeScenario.currentLOB}
                  />
                  <CompareBox
                    label="Total Manpower"
                    before={`${activeScenario.currentManpower} ops`}
                    after={`${activeScenario.proposedManpower} ops`}
                    positive={activeScenario.proposedManpower <= activeScenario.currentManpower}
                  />
                  <CompareBox
                    label="Daily Capacity"
                    before={`${activeScenario.currentOutputDaily}`}
                    after={`${activeScenario.expectedOutputDaily}`}
                    positive={activeScenario.expectedOutputDaily >= activeScenario.currentOutputDaily}
                  />
                </div>

                {/* Mini Simulated Yamazumi Preview */}
                <div>
                  <p className="text-xs font-bold text-slate-900 mb-2">
                    Projected Station Cycle Times vs Takt ({metrics.taktTime.toFixed(1)}s)
                  </p>
                  <div className="space-y-2 bg-slate-50 rounded-lg border border-slate-200 p-3.5">
                    {simulatedMetrics.stationMetrics.map((sm) => {
                      const prev = metrics.stationMetrics.find((p) => p.stationId === sm.stationId);
                      const maxVal = Math.max(metrics.taktTime * 1.25, metrics.bottleneckCT * 1.1);
                      const newWidth = Math.min(100, (sm.effectiveCT / maxVal) * 100);
                      const taktLeft = Math.min(100, (metrics.taktTime / maxVal) * 100);
                      const changed = prev && Math.abs(prev.effectiveCT - sm.effectiveCT) > 0.05;
                      return (
                        <div key={sm.stationId} className="grid grid-cols-12 items-center gap-2 text-xs">
                          <span className="col-span-3 font-mono font-semibold text-slate-700 truncate">
                            {sm.code} ({sm.operatorCount}p)
                          </span>
                          <div className="col-span-6 relative h-5 bg-white rounded border border-slate-200 overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                sm.status === 'bottleneck' ? 'bg-[#B91C1C]' : 'bg-[#0F766E]'
                              }`}
                              style={{ width: `${newWidth}%` }}
                            />
                            <div
                              className="absolute top-0 bottom-0 border-r-2 border-dashed border-slate-900/70"
                              style={{ left: `${taktLeft}%` }}
                              title={`Takt ${metrics.taktTime}s`}
                            />
                          </div>
                          <span className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                            {changed && prev ? (
                              <>
                                <span className="text-slate-400 line-through mr-1">
                                  {prev.effectiveCT.toFixed(1)}s
                                </span>
                                <strong className={sm.status === 'bottleneck' ? 'text-[#B91C1C]' : 'text-[#0F766E]'}>
                                  {sm.effectiveCT.toFixed(1)}s
                                </strong>
                              </>
                            ) : (
                              <span className="text-slate-700">{sm.effectiveCT.toFixed(1)}s</span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Constraints & Risks */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-md bg-slate-50 border border-slate-200 p-3">
                    <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-blue-700" />
                      Engineering Constraints
                    </p>
                    <ul className="space-y-1 text-[11px] text-slate-600 list-disc pl-4">
                      {activeScenario.constraints.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-md bg-amber-50/70 border border-amber-200 p-3">
                    <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5 mb-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                      Risks & Verification Needs
                    </p>
                    <ul className="space-y-1 text-[11px] text-amber-900/90 list-disc pl-4">
                      {activeScenario.risks.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Approval Actions */}
                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <button
                    onClick={() =>
                      setReviewRequestedIds((prev) => ({
                        ...prev,
                        [activeScenario.id]: true,
                      }))
                    }
                    className="px-3.5 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
                  >
                    {reviewRequestedIds[activeScenario.id]
                      ? 'Sent for Review'
                      : 'Request Group IE Review'}
                  </button>

                  <button
                    disabled={!canApprove || appliedIds[activeScenario.id]}
                    onClick={() => setConfirmingScenario(activeScenario)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold disabled:opacity-40"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {appliedIds[activeScenario.id]
                      ? 'Applied to Line'
                      : 'Approve & Apply Scenario'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Gợi ý cải tiến IE chuyên sâu (3 giải pháp phi tự động để tham khảo trước khi đầu tư) */}
      <section className="pt-2 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Gợi ý cải tiến IE chuyên sâu (Tham khảo trước khi thêm người / mua máy)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              3 hướng tối ưu theo thứ tự từ 0 đồng → chi phí thấp → tái bố trí layout, tự động rút trích từ dữ liệu {line.code}.
            </p>
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('ai-camera')}
              className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
            >
              Mở Camera AI để rà soát lãng phí →
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-stretch">
          {/* Card 1: Kaizen / ECRS */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F766E]">
                  <Lightbulb className="w-4 h-4 shrink-0" />
                  1. Kaizen / ECRS
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  Ưu tiên #1 · Chi phí 0đ
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-900 leading-snug">
                Loại bỏ lãng phí thao tác & tối ưu chương trình máy tại{' '}
                {advisoryInsights.bnMetric?.code || 'trạm nghẽn'}
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {advisoryInsights.latestMmStats ? (
                  <>
                    Từ dữ liệu đo Người–Máy gần nhất:{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      H/T {advisoryInsights.latestMmStats.avgManual.toFixed(1)}s · M/CT{' '}
                      {advisoryInsights.latestMmStats.avgMachine.toFixed(1)}s · Chờ{' '}
                      {advisoryInsights.latestMmStats.avgWait.toFixed(1)}s
                    </span>
                    . Hãy cắt phần chờ/thao tác thừa trước khi điều chỉnh nhân lực.
                  </>
                ) : advisoryInsights.taktGap > 0 ? (
                  <>
                    Trạm {advisoryInsights.bnMetric?.code} đang vượt Takt{' '}
                    <span className="font-mono font-semibold text-[#B91C1C] tabular-nums">
                      +{advisoryInsights.taktGap.toFixed(1)}s
                    </span>
                    . Rút ngắn động tác và thông số máy có thể xóa điểm nghẽn mà không tăng chi phí.
                  </>
                ) : (
                  <>
                    Toàn chuyền đang nằm trong Takt Time; tiếp tục rà soát micro-stoppages để giữ dư địa an toàn.
                  </>
                )}
              </p>
              <ul className="space-y-1 text-[11px] text-slate-600 list-disc pl-4">
                <li>Cắt tìm dụng cụ, với tay xa, thao tác thừa & làm lại (NG).</li>
                <li>Tối ưu hành trình xi-lanh, tốc độ bắt vít & bỏ delay thừa trong PLC.</li>
                <li>Dùng khay trượt nghiêng, chốt định vị Poka-Yoke, thao tác 2 tay.</li>
              </ul>
            </div>
            {onNavigateTab && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400">Đo xác nhận sau Kaizen</span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('mobile')}
                  className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                >
                  Đo hiện trường →
                </button>
              </div>
            )}
          </div>

          {/* Card 2: Twin Jig / Externalize Work (Man-Machine) */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700">
                  <Wrench className="w-4 h-4 shrink-0" />
                  2. Jig đôi & Đảo việc
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  Ưu tiên #2 · Chi phí thấp
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-900 leading-snug">
                Chuyển việc “trong máy” thành “ngoài máy” (Man-Machine)
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {advisoryInsights.hasMachineConstraint && advisoryInsights.bnStation ? (
                  <>
                    Phát hiện{' '}
                    <span className="font-semibold text-slate-900">
                      {advisoryInsights.bnStation.machine.name}
                    </span>{' '}
                    đang bị giới hạn fixture ({advisoryInsights.bnStation.machine.quantity} máy). Thêm{' '}
                    <strong>jig đôi / bàn xoay</strong> rẻ hơn nhiều so với đầu tư nguyên máy mới.
                  </>
                ) : (
                  <>
                    Với các trạm bán tự động, tách khâu gá/tháo phôi chạy song song khi máy tự động xử lý giúp CT tiến gần{' '}
                    <span className="font-mono text-slate-800">max(H/T, M/CT)</span> thay vì cộng dồn.
                  </>
                )}
              </p>
              <ul className="space-y-1 text-[11px] text-slate-600 list-disc pl-4">
                <li>1 jig chạy trong máy, 1 jig ở ngoài cho công nhân gá/tháo liên tục.</li>
                <li>Tận dụng lúc chờ máy để bóc tem, chuẩn bị phôi kế tiếp, kiểm ngoại quan.</li>
                <li>Đánh giá chi phí Jig đôi trước khi duyệt CapEx mua thêm máy.</li>
              </ul>
            </div>
            {onNavigateTab && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400">Kiểm tra thiết bị</span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('config')}
                  className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                >
                  Xem cấu hình máy →
                </button>
              </div>
            )}
          </div>

          {/* Card 3: Combine Stations & Floating Operator */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Users className="w-4 h-4 shrink-0" />
                  3. Gộp trạm & Cơ động
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  Ưu tiên #3 · Đổi layout
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-900 leading-snug">
                Gộp trạm tải thấp & bố trí công nhân cơ động (U-Cell)
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {advisoryInsights.underUtilStations.length > 0 ? (
                  <>
                    Hệ thống ghi nhận{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {advisoryInsights.underUtilStations.length} trạm dư tải
                    </span>{' '}
                    ({advisoryInsights.underUtilStations.map((s) => s.code).join(', ')}), tổng thời gian chờ{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {advisoryInsights.totalIdleSec.toFixed(1)}s/SP
                    </span>
                    . Cân nhắc gộp trạm hoặc điều phối cơ động.
                  </>
                ) : (
                  <>
                    Các trạm đang tải tương đối đều (tổng chờ{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {advisoryInsights.totalIdleSec.toFixed(1)}s/SP
                    </span>
                    ). Phù hợp đào tạo chéo (Multi-skill) để dự phòng vắng mặt.
                  </>
                )}
              </p>
              <ul className="space-y-1 text-[11px] text-slate-600 list-disc pl-4">
                <li>Gộp 2 trạm có tổng CT ≤ Takt Time ({metrics.taktTime.toFixed(1)}s) để giảm 1 người.</li>
                <li>Bố trí layout chữ U giúp 1 công nhân cơ động hỗ trợ đúng phần vượt Takt.</li>
                <li>Cập nhật ma trận kỹ năng & đào tạo chéo trước khi rút gọn biên chế.</li>
              </ul>
            </div>
            {onNavigateTab && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400">Đối chiếu Yamazumi</span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('balance')}
                  className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                >
                  Biểu đồ cân bằng →
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Explicit Human Approval Confirmation Dialog */}
      {confirmingScenario && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Confirm Scenario Approval
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              You are authorizing <strong className="text-slate-900">{confirmingScenario.title}</strong> as{' '}
              <strong className="text-slate-900">{currentRole}</strong>. This will update line parameters, record a Before/After improvement entry, and append to the audit log.
            </p>
            <div className="rounded-md bg-slate-50 border border-slate-200 p-3 flex items-center justify-between text-xs font-mono tabular-nums">
              <span>CT: {confirmingScenario.currentCT.toFixed(1)}s → {confirmingScenario.estimatedNewCT.toFixed(1)}s</span>
              <span>LOB: {confirmingScenario.currentLOB.toFixed(1)}% → {confirmingScenario.estimatedNewLOB.toFixed(1)}%</span>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmingScenario(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onApplyApprovedScenario(confirmingScenario);
                  setAppliedIds((prev) => ({ ...prev, [confirmingScenario.id]: true }));
                  setConfirmingScenario(null);
                }}
                className="px-4 py-2 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold"
              >
                Confirm & Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const DiagCard: React.FC<{
  label: string;
  value: string;
  detail: string;
  tone: 'red' | 'blue' | 'teal';
}> = ({ label, value, detail, tone }) => (
  <div className="bg-white rounded-lg border border-slate-200 px-4 py-3">
    <p className="text-[11px] font-medium text-slate-500">{label}</p>
    <p
      className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${
        tone === 'red'
          ? 'text-[#B91C1C]'
          : tone === 'blue'
          ? 'text-blue-700'
          : 'text-[#0F766E]'
      }`}
    >
      {value}
    </p>
    <p className="text-[11px] text-slate-500 mt-0.5 truncate">{detail}</p>
  </div>
);

const CompareBox: React.FC<{
  label: string;
  before: string;
  after: string;
  positive: boolean;
}> = ({ label, before, after, positive }) => (
  <div className="rounded-md bg-slate-50 border border-slate-200 p-3">
    <p className="text-[10px] font-medium text-slate-500">{label}</p>
    <div className="mt-1 flex items-center gap-1.5 font-mono text-xs tabular-nums">
      <span className="text-slate-400">{before}</span>
      <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
      <span className={`font-bold ${positive ? 'text-[#0F766E]' : 'text-[#B91C1C]'}`}>
        {after}
      </span>
    </div>
  </div>
);
