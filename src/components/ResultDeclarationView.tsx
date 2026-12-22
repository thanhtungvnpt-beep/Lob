import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck, Plus, Timer } from 'lucide-react';
import {
  LineComputedMetrics,
  ProductionLine,
  ResultDeclaration,
  StandardCycleTime,
  TimeStudy,
  TimeStudyStatus,
  UserRole,
  Vendor,
} from '../types/ie';
import { TimeStudyModule } from './TimeStudyModule';

interface ResultDeclarationViewProps {
  vendors: Vendor[];
  line: ProductionLine;
  metrics: LineComputedMetrics;
  declarations: ResultDeclaration[];
  timeStudies: TimeStudy[];
  standardCTs: StandardCycleTime[];
  currentRole: UserRole;
  currentUserName: string;
  selectedDate: string;
  initialSubTab?: 'shift' | 'timestudy';
  onSubmitDeclaration: (entry: Omit<ResultDeclaration, 'id' | 'status'>) => void;
  onVerifyDeclaration: (id: string) => void;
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

export const ResultDeclarationView: React.FC<ResultDeclarationViewProps> = ({
  vendors,
  line,
  metrics,
  declarations,
  timeStudies,
  standardCTs,
  currentRole,
  currentUserName,
  selectedDate,
  initialSubTab = 'shift',
  onSubmitDeclaration,
  onVerifyDeclaration,
  onCreateTimeStudy,
  onAddObservation,
  onToggleAbnormal,
  onAddAttachment,
  onTransitionStatus,
}) => {
  const [subTab, setSubTab] = useState<'shift' | 'timestudy'>(initialSubTab);

  const [shift, setShift] = useState(1);
  const [actualOutput, setActualOutput] = useState(metrics.theoreticalDailyCapacity);
  const [actualOperators, setActualOperators] = useState(metrics.totalOperators);
  const [defectCount, setDefectCount] = useState(4);
  const [downtimeMinutes, setDowntimeMinutes] = useState(10);
  const [notes, setNotes] = useState('');

  const canVerify =
    currentRole === 'Production Leader' ||
    currentRole === 'Group IE' ||
    currentRole === 'Admin';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitDeclaration({
      lineId: line.id,
      vendorId: line.vendorId,
      date: selectedDate,
      shift,
      targetOutput: line.dailyTarget,
      actualOutput,
      actualOperators,
      defectCount,
      downtimeMinutes,
      reportedBy: currentUserName,
      notes: notes || 'Reported shift output vs Takt target.',
      lobSnapshot: metrics.lobEfficiency,
      bottleneckSnapshot: metrics.bottleneckStation
        ? `${metrics.bottleneckStation.code} (${metrics.bottleneckStation.effectiveCT.toFixed(1)}s)`
        : '—',
    });
    setNotes('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Khai báo kết quả & Time Study
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ghi nhận sản lượng ca thực tế, lỗi chất lượng, thời gian dừng máy và quản lý duyệt CT chuẩn.
          </p>
        </div>
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
          <button
            onClick={() => setSubTab('shift')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
              subTab === 'shift' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" /> Khai báo sản lượng ca
          </button>
          <button
            onClick={() => setSubTab('timestudy')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
              subTab === 'timestudy' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Timer className="w-3.5 h-3.5" /> Time Study & Duyệt CT
          </button>
        </div>
      </div>

      {subTab === 'shift' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Declaration Form */}
          <form
            onSubmit={handleSubmit}
            className="xl:col-span-4 bg-white rounded-lg border border-slate-200 p-4 space-y-3"
          >
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Ghi nhận ca mới — {line.code}
              </h3>
              <p className="text-[11px] text-slate-500">
                Mục tiêu ngày: {line.dailyTarget} pcs · LOB hiện tại: {metrics.lobEfficiency.toFixed(1)}%
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Ca làm việc</label>
                <select
                  value={shift}
                  onChange={(e) => setShift(Number(e.target.value))}
                  className="mt-1 w-full text-xs bg-white border border-slate-200 rounded px-2.5 py-2"
                >
                  <option value={1}>Ca 1 (Day)</option>
                  <option value={2}>Ca 2 (Night)</option>
                  <option value={3}>Ca 3 (OT)</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Nhân công thực tế</label>
                <input
                  type="number"
                  min={1}
                  value={actualOperators}
                  onChange={(e) => setActualOperators(Number(e.target.value) || 1)}
                  className="mt-1 w-full text-xs font-mono font-semibold border border-slate-200 rounded px-2.5 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Sản lượng đạt (pcs)</label>
                <input
                  type="number"
                  min={0}
                  value={actualOutput}
                  onChange={(e) => setActualOutput(Number(e.target.value) || 0)}
                  className="mt-1 w-full text-xs font-mono font-semibold border border-slate-200 rounded px-2.5 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Lỗi NG (pcs)</label>
                <input
                  type="number"
                  min={0}
                  value={defectCount}
                  onChange={(e) => setDefectCount(Number(e.target.value) || 0)}
                  className="mt-1 w-full text-xs font-mono font-semibold border border-slate-200 rounded px-2.5 py-2 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600">Thời gian dừng máy (phút)</label>
              <input
                type="number"
                min={0}
                value={downtimeMinutes}
                onChange={(e) => setDowntimeMinutes(Number(e.target.value) || 0)}
                className="mt-1 w-full text-xs font-mono font-semibold border border-slate-200 rounded px-2.5 py-2 tabular-nums"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600">Ghi chú nguyên nhân / bất thường</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ghi rõ dừng máy, thay đổi nhân sự, chờ vật tư..."
                className="mt-1 w-full text-xs border border-slate-200 rounded px-2.5 py-2"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2 px-4 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Gửi khai báo kết quả
            </button>
          </form>

          {/* Submitted Records Ledger */}
          <div className="xl:col-span-8 bg-white rounded-lg border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Lịch sử khai báo sản lượng ({declarations.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Ngày / Ca</th>
                    <th className="py-2.5 px-3">Vendor / Line</th>
                    <th className="py-2.5 px-3 text-right">Thực tế / Mục tiêu</th>
                    <th className="py-2.5 px-3 text-right">LOB</th>
                    <th className="py-2.5 px-3 text-right">NG / Dừng</th>
                    <th className="py-2.5 px-3">Ghi chú</th>
                    <th className="py-2.5 px-4 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {declarations.map((d) => {
                    const v = vendors.find((ven) => ven.id === d.vendorId);
                    const pct = d.targetOutput > 0 ? (d.actualOutput / d.targetOutput) * 100 : 0;
                    return (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                          {d.date} · C{d.shift}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                          {v?.code || d.vendorId} · {d.lineId.split('-').slice(-1)[0]}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <strong className={pct >= 98 ? 'text-[#0F766E]' : 'text-[#B91C1C]'}>
                            {d.actualOutput}
                          </strong>{' '}
                          <span className="text-slate-400">/ {d.targetOutput} ({pct.toFixed(0)}%)</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                          {d.lobSnapshot.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {d.defectCount} NG · {d.downtimeMinutes}m
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-600 max-w-[200px] truncate" title={d.notes}>
                          {d.notes}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {d.status === 'Verified' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E]">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                            </span>
                          ) : canVerify ? (
                            <button
                              onClick={() => onVerifyDeclaration(d.id)}
                              className="px-2.5 py-1 rounded bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-semibold"
                            >
                              Xác nhận
                            </button>
                          ) : (
                            <span className="text-[11px] font-semibold text-amber-700">Submitted</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <TimeStudyModule
          line={line}
          timeStudies={timeStudies}
          standardCTs={standardCTs}
          currentRole={currentRole}
          currentUserName={currentUserName}
          onCreateTimeStudy={onCreateTimeStudy}
          onAddObservation={onAddObservation}
          onToggleAbnormal={onToggleAbnormal}
          onAddAttachment={onAddAttachment}
          onTransitionStatus={onTransitionStatus}
        />
      )}
    </div>
  );
};
