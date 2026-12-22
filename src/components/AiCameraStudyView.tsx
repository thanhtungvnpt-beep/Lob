import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardPlus,
  Loader2,
  Play,
  Square,
  Upload,
  Video,
} from 'lucide-react';
import {
  AiCycleDetection,
  AiVideoAnalysisResult,
  LineComputedMetrics,
  ProductionLine,
  UserRole,
} from '../types/ie';
import { canPerform } from '../utils/ieCalculations';

interface AiCameraStudyViewProps {
  line: ProductionLine;
  metrics: LineComputedMetrics;
  currentRole: UserRole;
  onImportToTimeStudy: (params: {
    stationId: string;
    operationId: string;
    videoName: string;
    videoSizeLabel: string;
    cycles: AiCycleDetection[];
    notes: string;
  }) => void;
}

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

export const AiCameraStudyView: React.FC<AiCameraStudyViewProps> = ({
  line,
  metrics,
  currentRole,
  onImportToTimeStudy,
}) => {
  const defaultStation =
    line.stations.find((s) => s.id === metrics.bottleneckStation?.stationId) ||
    line.stations[0];

  const [stationId, setStationId] = useState(defaultStation?.id || '');
  const [operationId, setOperationId] = useState(
    defaultStation?.operations[0]?.id || ''
  );
  const [captureMode, setCaptureMode] = useState<'upload' | 'camera'>('upload');
  const [engineerNotes, setEngineerNotes] = useState('');

  // Media state
  const [mediaFileName, setMediaFileName] = useState<string>('');
  const [mediaMime, setMediaMime] = useState<string>('');
  const [mediaSizeBytes, setMediaSizeBytes] = useState<number>(0);
  const [mediaDataUrl, setMediaDataUrl] = useState<string>('');
  const [mediaObjectUrl, setMediaObjectUrl] = useState<string>('');
  const [videoDuration, setVideoDuration] = useState<number>(0);

  // Webcam recording state
  const [cameraActive, setCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AiVideoAnalysisResult | null>(null);
  const [editedCycles, setEditedCycles] = useState<AiCycleDetection[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!line.stations.some((s) => s.id === stationId)) {
      const nextSt = line.stations[0];
      setStationId(nextSt?.id || '');
      setOperationId(nextSt?.operations[0]?.id || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line.id]);

  // Cleanup camera stream and object URLs on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      if (mediaObjectUrl) URL.revokeObjectURL(mediaObjectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedStation =
    line.stations.find((s) => s.id === stationId) || line.stations[0];
  const selectedOperation =
    selectedStation?.operations.find((o) => o.id === operationId) ||
    selectedStation?.operations[0];

  const canCreateStudy = canPerform(currentRole, 'create_time_study');

  const stopCamera = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsRecording(false);
    setCameraActive(false);
  };

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Không thể đọc dữ liệu tệp.'));
      reader.readAsDataURL(blob);
    });

  const handleFilePicked = async (file: File) => {
    setErrorMessage(null);
    setAnalysis(null);
    setEditedCycles([]);

    if (file.size > MAX_FILE_BYTES) {
      setErrorMessage(
        'Dung lượng video vượt 15 MB. Vui lòng cắt clip ngắn (10–60 giây) hoặc nén video trước khi phân tích.'
      );
      return;
    }

    const mime = file.type || 'video/mp4';
    if (!mime.startsWith('video/') && !mime.startsWith('image/')) {
      setErrorMessage('Vui lòng chọn tệp video (MP4, WebM, MOV) hoặc ảnh (JPG, PNG).');
      return;
    }

    if (mediaObjectUrl) URL.revokeObjectURL(mediaObjectUrl);
    const objUrl = URL.createObjectURL(file);
    const dataUrl = await blobToDataUrl(file);

    setMediaFileName(file.name);
    setMediaMime(mime);
    setMediaSizeBytes(file.size);
    setMediaObjectUrl(objUrl);
    setMediaDataUrl(dataUrl);
    setVideoDuration(0);
  };

  const handleOpenCamera = async () => {
    setErrorMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          liveVideoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      setErrorMessage(
        'Không thể truy cập camera. Hãy cấp quyền camera cho trình duyệt hoặc chuyển sang tab "Tải video lên".'
      );
    }
  };

  const handleStartRecording = () => {
    if (!streamRef.current) return;
    setErrorMessage(null);
    setAnalysis(null);
    setEditedCycles([]);
    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    recorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };

    recorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      if (blob.size > MAX_FILE_BYTES) {
        setErrorMessage('Clip quay quá 15 MB. Hãy quay ngắn hơn (15–45 giây).');
        return;
      }
      if (mediaObjectUrl) URL.revokeObjectURL(mediaObjectUrl);
      const objUrl = URL.createObjectURL(blob);
      const dataUrl = await blobToDataUrl(blob);
      setMediaFileName(`camera_${selectedOperation?.opCode || 'OP'}_${Date.now()}.webm`);
      setMediaMime('video/webm');
      setMediaSizeBytes(blob.size);
      setMediaObjectUrl(objUrl);
      setMediaDataUrl(dataUrl);
      setVideoDuration(recordSeconds);
      stopCamera();
    };

    recorder.start(250);
    setRecordSeconds(0);
    setIsRecording(true);
    recordTimerRef.current = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
  };

  const handleStopRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleAnalyze = async () => {
    if (!mediaDataUrl || !selectedStation || !selectedOperation) return;
    setAnalyzing(true);
    setErrorMessage(null);
    setAnalysis(null);
    setEditedCycles([]);

    try {
      const resp = await fetch('/api/ai/analyze-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoBase64: mediaDataUrl,
          mimeType: mediaMime,
          stationName: `${selectedStation.code}: ${selectedStation.name}`,
          opCode: selectedOperation.opCode,
          operationName: selectedOperation.name,
          currentStandardCT: selectedOperation.standardCT,
          taktTime: metrics.taktTime,
          operatorCount: selectedStation.operatorCount,
          notes: engineerNotes,
        }),
      });

      const payload = await resp.json();
      if (!resp.ok) {
        setErrorMessage(payload?.error || `Lỗi máy chủ (${resp.status}).`);
        return;
      }

      setAnalysis(payload as AiVideoAnalysisResult);
      setEditedCycles(payload.detectedCycles || []);
    } catch {
      setErrorMessage(
        'Không thể kết nối tới máy chủ phân tích (/api/ai/analyze-video). Vui lòng thử lại.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const seekToSecond = (sec: number) => {
    if (previewVideoRef.current) {
      previewVideoRef.current.currentTime = Math.max(0, sec);
      previewVideoRef.current.play().catch(() => {});
    }
  };

  const cycleStats = useMemo(() => {
    const valid = editedCycles.filter((c) => !c.isAbnormal);
    const active = valid.length > 0 ? valid : editedCycles;
    const avg =
      active.length > 0
        ? active.reduce((sum, c) => sum + c.durationSeconds, 0) / active.length
        : 0;
    const avgManual =
      active.length > 0
        ? active.reduce((sum, c) => sum + (c.manualSeconds || 0), 0) / active.length
        : 0;
    const avgMachine =
      active.length > 0
        ? active.reduce((sum, c) => sum + (c.machineSeconds || 0), 0) / active.length
        : 0;
    const avgWait =
      active.length > 0
        ? active.reduce((sum, c) => sum + (c.waitSeconds || 0), 0) / active.length
        : 0;
    const abnormalCount = editedCycles.filter((c) => c.isAbnormal).length;
    const std = selectedOperation?.standardCT || 0;
    const constraint =
      avgMachine > avgManual + 0.5
        ? 'machine'
        : avgManual > avgMachine + 0.5
        ? 'manual'
        : 'balanced';
    return {
      total: editedCycles.length,
      validCount: valid.length,
      abnormalCount,
      avgCT: Math.round(avg * 100) / 100,
      avgManual: Math.round(avgManual * 100) / 100,
      avgMachine: Math.round(avgMachine * 100) / 100,
      avgWait: Math.round(avgWait * 100) / 100,
      constraint,
      deltaVsStd: Math.round((avg - std) * 100) / 100,
    };
  }, [editedCycles, selectedOperation]);

  const timelineTotal = useMemo(() => {
    const maxEnd = editedCycles.reduce((m, c) => Math.max(m, c.endSecond), 0);
    return Math.max(videoDuration, maxEnd, 1);
  }, [editedCycles, videoDuration]);

  const formatSize = (bytes: number) => {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${Math.round(bytes / 1024)} KB`;
  };

  const isImagePreview = mediaMime.startsWith('image/');

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Video className="w-5 h-5 text-[#0F766E]" />
            Phase 2A — Camera AI & Phân tích Video Time Study
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tải clip thao tác (hoặc quay trực tiếp) để Gemini AI tự tách chu kỳ CT, phát hiện bất thường và tạo bản Time Study nháp — luôn cần kỹ sư IE duyệt trước khi cập nhật CT chuẩn.
          </p>
        </div>
        <span className="text-[11px] font-mono font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded">
          Human-in-the-loop Review
        </span>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT: Station Selection & Video Capture */}
        <div className="xl:col-span-5 space-y-3">
          {/* Station & Operation Select */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-900">
              1. Chọn trạm & công đoạn cần đo ({line.code})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-medium text-slate-500">Trạm sản xuất</label>
                <select
                  value={stationId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setStationId(nextId);
                    const st = line.stations.find((s) => s.id === nextId);
                    setOperationId(st?.operations[0]?.id || '');
                  }}
                  className="mt-1 w-full text-xs font-semibold bg-white border border-slate-200 rounded px-2.5 py-2"
                >
                  {line.stations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code}: {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-500">Công đoạn (OP)</label>
                <select
                  value={operationId}
                  onChange={(e) => setOperationId(e.target.value)}
                  className="mt-1 w-full text-xs font-semibold bg-white border border-slate-200 rounded px-2.5 py-2"
                >
                  {(selectedStation?.operations || []).map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.opCode} · {op.standardCT}s
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {selectedOperation && (
              <div className="text-[11px] bg-slate-50 border border-slate-100 rounded px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-slate-700 truncate font-medium">
                  {selectedOperation.name}
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                  CT chuẩn: {selectedOperation.standardCT.toFixed(1)}s · Takt: {metrics.taktTime.toFixed(1)}s
                </span>
              </div>
            )}
          </div>

          {/* Video Input Source */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900">
                2. Nguồn video thao tác
              </h3>
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setCaptureMode('upload');
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1 ${
                    captureMode === 'upload'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Upload className="w-3 h-3" /> Tải video
                </button>
                <button
                  type="button"
                  onClick={() => setCaptureMode('camera')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1 ${
                    captureMode === 'camera'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Camera className="w-3 h-3" /> Quay trực tiếp
                </button>
              </div>
            </div>

            {captureMode === 'upload' ? (
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/*,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFilePicked(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-slate-300 hover:border-[#0F766E] rounded-lg p-5 text-center transition-colors bg-slate-50/60"
                >
                  <Upload className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-xs font-semibold text-slate-800 mt-2">
                    Nhấp để chọn video thao tác (MP4, WebM, MOV)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Khuyến nghị clip ngắn 10–60 giây (≤ 15 MB), rõ tay & phôi. Cũng hỗ trợ ảnh chụp trạm.
                  </p>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {cameraActive ? (
                  <div className="relative rounded-lg overflow-hidden bg-slate-900 aspect-video">
                    <video
                      ref={liveVideoRef}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                    {isRecording && (
                      <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#B91C1C] text-white text-[11px] font-mono font-bold tabular-nums">
                        REC · {recordSeconds}s
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center">
                    <Camera className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-xs text-slate-600 mt-2">
                      Bật camera để quay thử thao tác lắp ráp trực tiếp tại bàn làm việc.
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={handleOpenCamera}
                      className="flex-1 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                    >
                      Mở Camera
                    </button>
                  ) : !isRecording ? (
                    <>
                      <button
                        type="button"
                        onClick={handleStartRecording}
                        className="flex-1 py-2 rounded-md bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" /> Bắt đầu quay
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="px-3 py-2 rounded-md border border-slate-300 text-xs font-semibold text-slate-700"
                      >
                        Tắt
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="flex-1 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Square className="w-3.5 h-3.5" /> Dừng & Lấy clip ({recordSeconds}s)
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Loaded Media Preview */}
            {mediaObjectUrl && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-800 truncate max-w-[240px]">
                    {mediaFileName}
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                    {formatSize(mediaSizeBytes)}
                  </span>
                </div>
                <div className="rounded-lg overflow-hidden bg-slate-900 border border-slate-200 aspect-video flex items-center justify-center">
                  {isImagePreview ? (
                    <img
                      src={mediaObjectUrl}
                      alt="Uploaded workstation frame"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <video
                      ref={previewVideoRef}
                      src={mediaObjectUrl}
                      controls
                      onLoadedMetadata={(e) => {
                        const dur = (e.target as HTMLVideoElement).duration;
                        if (Number.isFinite(dur) && dur > 0) setVideoDuration(dur);
                      }}
                      className="w-full h-full object-contain"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Engineer Notes */}
            <div>
              <label className="text-[11px] font-medium text-slate-600">
                Ghi chú bối cảnh cho AI (tùy chọn)
              </label>
              <input
                value={engineerNotes}
                onChange={(e) => setEngineerNotes(e.target.value)}
                placeholder="Ví dụ: góc quay từ trên xuống, bắt đầu khi cầm phôi..."
                className="mt-1 w-full text-xs border border-slate-200 rounded px-2.5 py-2"
              />
            </div>

            {errorMessage && (
              <div className="rounded-md bg-[#FEF2F2] border border-red-200 p-3 text-xs text-[#991B1B] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!mediaDataUrl || analyzing}
              onClick={handleAnalyze}
              className="w-full py-2.5 px-4 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-45"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang phân tích video bằng Gemini AI...
                </>
              ) : (
                <>
                  <Video className="w-4 h-4" />
                  Phân tích chu kỳ bằng AI
                </>
              )}
            </button>
          </div>
        </div>

        {/* RIGHT: AI Results, Interactive Timeline & Draft Import */}
        <div className="xl:col-span-7">
          {!analysis ? (
            <div className="bg-white rounded-lg border border-slate-200 p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-teal-50 text-[#0F766E] mx-auto flex items-center justify-center">
                <Video className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                Chưa có kết quả phân tích video
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Tải một đoạn video ngắn thao tác công nhân (hoặc quay bằng camera) và nhấn{' '}
                <strong>“Phân tích chu kỳ bằng AI”</strong>. Hệ thống sẽ gọi Gemini AI ở máy chủ để tách các chu kỳ làm việc, đánh dấu bất thường và lập bảng đo nháp.
              </p>
              <div className="max-w-lg mx-auto pt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-left text-[11px]">
                <div className="rounded-md bg-slate-50 border border-slate-100 p-2.5">
                  <p className="font-bold text-slate-800">1. Góc quay cố định</p>
                  <p className="text-slate-500 mt-0.5">Nhìn rõ tay, dụng cụ và điểm đặt phôi.</p>
                </div>
                <div className="rounded-md bg-slate-50 border border-slate-100 p-2.5">
                  <p className="font-bold text-slate-800">2. Clip 3–10 chu kỳ</p>
                  <p className="text-slate-500 mt-0.5">Tối ưu 10–60s, dung lượng dưới 15 MB.</p>
                </div>
                <div className="rounded-md bg-slate-50 border border-slate-100 p-2.5">
                  <p className="font-bold text-slate-800">3. IE kiểm tra duyệt</p>
                  <p className="text-slate-500 mt-0.5">Chỉ tạo Time Study nháp, không tự ghi đè CT.</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
              {/* Top Result Summary */}
              <div className="px-5 py-4 border-b border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Kết quả AI nhận diện — {selectedOperation?.opCode}
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    Model: {analysis.modelUsed}
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{analysis.summary}</p>
                {analysis.videoQualityNotes && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                    Chất lượng video & độ tin cậy: {analysis.videoQualityNotes}
                  </p>
                )}
              </div>

              {/* Stats Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-200 bg-slate-50/70">
                <div className="px-4 py-2.5">
                  <p className="text-[10px] font-medium text-slate-500">Chu kỳ phát hiện</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {cycleStats.total} <span className="text-[11px] font-normal text-slate-500">({cycleStats.validCount} đạt)</span>
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <p className="text-[10px] font-medium text-slate-500">CT trung bình (hợp lệ)</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#0F766E]">
                    {cycleStats.avgCT.toFixed(2)}s
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <p className="text-[10px] font-medium text-slate-500">Chu kỳ bất thường</p>
                  <p className={`text-lg font-bold font-mono tabular-nums ${cycleStats.abnormalCount > 0 ? 'text-[#B91C1C]' : 'text-slate-700'}`}>
                    {cycleStats.abnormalCount}
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <p className="text-[10px] font-medium text-slate-500">So với CT chuẩn</p>
                  <p
                    className={`text-lg font-bold font-mono tabular-nums ${
                      cycleStats.deltaVsStd > 0.3 ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                    }`}
                  >
                    {cycleStats.deltaVsStd > 0 ? `+${cycleStats.deltaVsStd.toFixed(1)}s` : `${cycleStats.deltaVsStd.toFixed(1)}s`}
                  </p>
                </div>
              </div>

              <div className="p-5 space-y-5">
                {/* Man-Machine Summary Bar */}
                {editedCycles.length > 0 && (
                  <div className="rounded-md bg-slate-50 border border-slate-200 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">
                        Tách Người – Máy (Biểu đồ Man-Machine)
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          cycleStats.constraint === 'machine'
                            ? 'text-blue-700'
                            : cycleStats.constraint === 'manual'
                            ? 'text-[#0F766E]'
                            : 'text-slate-600'
                        }`}
                      >
                        {cycleStats.constraint === 'machine'
                          ? 'Nghẽn chính: Do Máy (M/CT) — tăng máy/jig để giảm CT'
                          : cycleStats.constraint === 'manual'
                          ? 'Nghẽn chính: Do Người (H/T) — tách thao tác hoặc thêm người'
                          : 'Tương đương Người – Máy'}
                      </span>
                    </div>
                    {(() => {
                      const sum = Math.max(
                        0.01,
                        cycleStats.avgManual + cycleStats.avgMachine + cycleStats.avgWait
                      );
                      return (
                        <div className="h-3 rounded-full overflow-hidden flex bg-slate-200">
                          <div
                            className="bg-[#0F766E]"
                            style={{ width: `${(cycleStats.avgManual / sum) * 100}%` }}
                          />
                          <div
                            className="bg-blue-600"
                            style={{ width: `${(cycleStats.avgMachine / sum) * 100}%` }}
                          />
                          <div
                            className="bg-amber-400"
                            style={{ width: `${(cycleStats.avgWait / sum) * 100}%` }}
                          />
                        </div>
                      );
                    })()}
                    <div className="flex flex-wrap gap-4 text-[11px] font-mono tabular-nums">
                      <span>
                        <strong className="text-[#0F766E]">TB Người (H/T):</strong>{' '}
                        {cycleStats.avgManual.toFixed(2)}s
                      </span>
                      <span>
                        <strong className="text-blue-700">TB Máy (M/CT):</strong>{' '}
                        {cycleStats.avgMachine.toFixed(2)}s
                      </span>
                      <span>
                        <strong className="text-amber-700">TB Chờ (W/T):</strong>{' '}
                        {cycleStats.avgWait.toFixed(2)}s
                      </span>
                    </div>
                  </div>
                )}

                {/* Interactive Cycle Timeline Bar */}
                {editedCycles.length > 0 && !isImagePreview && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-800">
                        Timeline chu kỳ (nhấn để tua video kiểm tra)
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        0.0s → {timelineTotal.toFixed(1)}s
                      </span>
                    </div>
                    <div className="relative h-8 w-full rounded bg-slate-100 border border-slate-200 overflow-hidden">
                      {editedCycles.map((c) => {
                        const leftPct = (c.startSecond / timelineTotal) * 100;
                        const widthPct = Math.max(2, ((c.endSecond - c.startSecond) / timelineTotal) * 100);
                        return (
                          <button
                            key={c.index}
                            type="button"
                            onClick={() => seekToSecond(c.startSecond)}
                            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            title={`Chu kỳ #${c.index}: ${c.startSecond}s – ${c.endSecond}s (${c.durationSeconds}s)`}
                            className={`absolute top-1 bottom-1 rounded-xs text-[10px] font-mono font-bold text-white flex items-center justify-center overflow-hidden transition-transform hover:brightness-110 ${
                              c.isAbnormal ? 'bg-[#B91C1C]' : 'bg-[#0F766E]'
                            }`}
                          >
                            #{c.index}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Editable Detected Cycles Table */}
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-600">
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-2">Khoảng</th>
                          <th className="py-2 px-2 text-right">Tổng (s)</th>
                          <th className="py-2 px-2 text-right text-[#0F766E]">Người (s)</th>
                          <th className="py-2 px-2 text-right text-blue-700">Máy (s)</th>
                          <th className="py-2 px-2 text-right text-amber-700">Chờ (s)</th>
                          <th className="py-2 px-2">Thao tác phụ</th>
                          <th className="py-2 px-3 text-center">NG</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {editedCycles.map((c, idx) => (
                          <tr
                            key={`${c.index}-${idx}`}
                            className={c.isAbnormal ? 'bg-red-50/50' : 'hover:bg-slate-50/70'}
                          >
                            <td className="py-2 px-3 font-mono font-semibold text-slate-600">
                              #{c.index}
                            </td>
                            <td className="py-2 px-2 font-mono text-[11px] tabular-nums whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => seekToSecond(c.startSecond)}
                                className="text-blue-700 hover:underline"
                              >
                                {c.startSecond.toFixed(1)}→{c.endSecond.toFixed(1)}s
                              </button>
                            </td>
                            <td className="py-2 px-2 text-right">
                              <input
                                type="number"
                                step="0.1"
                                min={0.1}
                                value={c.durationSeconds}
                                onChange={(e) => {
                                  const nextVal = Math.max(0.1, parseFloat(e.target.value) || 0.1);
                                  setEditedCycles((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, durationSeconds: nextVal } : item
                                    )
                                  );
                                }}
                                className="w-14 text-right font-mono font-bold border border-slate-200 rounded px-1 py-0.5 tabular-nums bg-white"
                              />
                            </td>
                            <td className="py-2 px-2 text-right">
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                value={c.manualSeconds ?? 0}
                                onChange={(e) => {
                                  const nextVal = Math.max(0, parseFloat(e.target.value) || 0);
                                  setEditedCycles((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, manualSeconds: nextVal } : item
                                    )
                                  );
                                }}
                                className="w-14 text-right font-mono border border-teal-200 rounded px-1 py-0.5 tabular-nums bg-teal-50/40"
                              />
                            </td>
                            <td className="py-2 px-2 text-right">
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                value={c.machineSeconds ?? 0}
                                onChange={(e) => {
                                  const nextVal = Math.max(0, parseFloat(e.target.value) || 0);
                                  setEditedCycles((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, machineSeconds: nextVal } : item
                                    )
                                  );
                                }}
                                className="w-14 text-right font-mono border border-blue-200 rounded px-1 py-0.5 tabular-nums bg-blue-50/40"
                              />
                            </td>
                            <td className="py-2 px-2 text-right">
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                value={c.waitSeconds ?? 0}
                                onChange={(e) => {
                                  const nextVal = Math.max(0, parseFloat(e.target.value) || 0);
                                  setEditedCycles((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, waitSeconds: nextVal } : item
                                    )
                                  );
                                }}
                                className="w-14 text-right font-mono border border-amber-200 rounded px-1 py-0.5 tabular-nums bg-amber-50/40"
                              />
                            </td>
                            <td className="py-2 px-2 text-[11px] text-slate-700 max-w-[200px]">
                              <div className="truncate" title={c.phaseBreakdown}>
                                {c.phaseBreakdown}
                              </div>
                              {c.isAbnormal && c.abnormalReason && (
                                <div className="text-[#B91C1C] font-medium truncate">
                                  {c.abnormalReason}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={c.isAbnormal}
                                onChange={(e) => {
                                  setEditedCycles((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, isAbnormal: e.target.checked } : item
                                    )
                                  );
                                }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Waste & IE Recommendations */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                  <div className="rounded-md bg-amber-50/70 border border-amber-200 p-3">
                    <p className="font-bold text-amber-900 mb-1">
                      Lãng phí thao tác phát hiện
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-amber-900/90">
                      {analysis.wasteObservations.length > 0 ? (
                        analysis.wasteObservations.map((w, i) => <li key={i}>{w}</li>)
                      ) : (
                        <li>Không phát hiện lãng phí đáng kể.</li>
                      )}
                    </ul>
                  </div>
                  <div className="rounded-md bg-[#F0FDFA] border border-teal-200 p-3">
                    <p className="font-bold text-[#134E4A] flex items-center gap-1 mb-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E]" />
                      Đề xuất cải tiến IE
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[#134E4A]">
                      {analysis.recommendations.length > 0 ? (
                        analysis.recommendations.map((r, i) => <li key={i}>{r}</li>)
                      ) : (
                        <li>Duy trì thao tác chuẩn hiện hành.</li>
                      )}
                    </ul>
                  </div>
                </div>

                {/* Import to Time Study Draft */}
                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-slate-500">
                    Bản đo sẽ được lưu dạng <strong>Draft</strong> trong Time Study để đi qua quy trình duyệt chuẩn.
                  </p>
                  <button
                    type="button"
                    disabled={!canCreateStudy || editedCycles.length === 0}
                    onClick={() => {
                      if (!selectedStation || !selectedOperation) return;
                      onImportToTimeStudy({
                        stationId: selectedStation.id,
                        operationId: selectedOperation.id,
                        videoName: mediaFileName || 'ai_capture.webm',
                        videoSizeLabel: formatSize(mediaSizeBytes),
                        cycles: editedCycles,
                        notes: `[AI Video Analysis · ${analysis.modelUsed}] ${analysis.summary}`,
                      });
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-40"
                  >
                    <ClipboardPlus className="w-3.5 h-3.5" />
                    Tạo bản Time Study (Draft) để duyệt
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
