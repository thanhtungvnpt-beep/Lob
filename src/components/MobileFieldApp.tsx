import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronRight,
  FolderClock,
  Layers,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Smartphone,
  Square,
  Timer,
  Trash2,
  Undo2,
  Upload,
  Video,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  AiCycleDetection,
  AiVideoAnalysisResult,
  FieldDraftSession,
  ProductionLine,
  TimeStudy,
  UserRole,
  Vendor,
} from '../types/ie';
import {
  calculateLineMetrics,
  calculateTimeStudyStats,
  canPerform,
  round2,
} from '../utils/ieCalculations';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

type FieldSubTab = 'stopwatch' | 'video' | 'queue' | 'picker';

interface MobileFieldAppProps {
  vendors: Vendor[];
  lines: ProductionLine[];
  activeLine: ProductionLine;
  timeStudies: TimeStudy[];
  currentRole: UserRole;
  currentUserName: string;
  selectedDate: string;
  onSelectLine: (lineId: string) => void;
  onExitMobile: () => void;
  onOpenDesktopTimeStudy: () => void;
  onCreateTimeStudyFromField: (params: {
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
  }) => void;
  onShowToast: (message: string) => void;
}

interface LiveLap {
  id: string;
  seconds: number;
  manualSeconds?: number;
  machineSeconds?: number;
  waitSeconds?: number;
  isAbnormal: boolean;
  abnormalReason?: string;
  timestamp: string;
}

type ActiveElement = 'manual' | 'machine' | 'wait';

const DRAFTS_STORAGE_KEY = 'vendor360_field_drafts_v1';
const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
const ABNORMAL_REASONS = [
  'Chờ phôi',
  'Hỏng jig/máy',
  'Lỗi thao tác',
  'Tìm dụng cụ',
  'Làm lại (NG)',
];

function loadFieldDrafts(): FieldDraftSession[] {
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveFieldDrafts(drafts: FieldDraftSession[]) {
  try {
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatClockTime(): string {
  return new Date().toTimeString().slice(0, 8);
}

export const MobileFieldApp: React.FC<MobileFieldAppProps> = ({
  vendors,
  lines,
  activeLine,
  timeStudies,
  currentRole,
  currentUserName,
  selectedDate,
  onSelectLine,
  onExitMobile,
  onOpenDesktopTimeStudy,
  onCreateTimeStudyFromField,
  onShowToast,
}) => {
  const isOnline = useOnlineStatus();
  const canCreate = canPerform(currentRole, 'create_time_study');

  const lineMetrics = useMemo(() => calculateLineMetrics(activeLine), [activeLine]);

  const [subTab, setSubTab] = useState<FieldSubTab>('stopwatch');
  const [stationId, setStationId] = useState<string>(
    lineMetrics.bottleneckStation?.stationId || activeLine.stations[0]?.id || ''
  );
  const [operationId, setOperationId] = useState<string>(
    (
      activeLine.stations.find(
        (s) => s.id === lineMetrics.bottleneckStation?.stationId
      ) || activeLine.stations[0]
    )?.operations[0]?.id || ''
  );
  const [operatorCount, setOperatorCount] = useState<number>(
    (
      activeLine.stations.find(
        (s) => s.id === lineMetrics.bottleneckStation?.stationId
      ) || activeLine.stations[0]
    )?.operatorCount || 1
  );

  // Sync station/op when line changes
  useEffect(() => {
    if (!activeLine.stations.some((s) => s.id === stationId)) {
      const m = calculateLineMetrics(activeLine);
      const nextSt =
        activeLine.stations.find((s) => s.id === m.bottleneckStation?.stationId) ||
        activeLine.stations[0];
      if (nextSt) {
        setStationId(nextSt.id);
        setOperationId(nextSt.operations[0]?.id || '');
        setOperatorCount(nextSt.operatorCount);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLine.id]);

  const selectedStation =
    activeLine.stations.find((s) => s.id === stationId) || activeLine.stations[0];
  const selectedOperation =
    selectedStation?.operations.find((o) => o.id === operationId) ||
    selectedStation?.operations[0];

  // Offline-safe drafts queue
  const [drafts, setDrafts] = useState<FieldDraftSession[]>(() => loadFieldDrafts());
  useEffect(() => {
    saveFieldDrafts(drafts);
  }, [drafts]);

  // --- Stopwatch state ---
  const [measureMode, setMeasureMode] = useState<'combined' | 'man-machine'>('man-machine');
  const [activeElement, setActiveElement] = useState<ActiveElement>('manual');
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [segmentMs, setSegmentMs] = useState<{ manual: number; machine: number; wait: number }>({
    manual: 0,
    machine: 0,
    wait: 0,
  });
  const segmentBaseRef = useRef<{ manual: number; machine: number; wait: number }>({
    manual: 0,
    machine: 0,
    wait: 0,
  });
  const segmentStartPerfRef = useRef<number | null>(null);
  const startPerfRef = useRef<number | null>(null);
  const baseMsRef = useRef<number>(0);
  const [laps, setLaps] = useState<LiveLap[]>([]);
  const [pendingAbnormalReason, setPendingAbnormalReason] = useState<string | null>(
    null
  );
  const [fieldNote, setFieldNote] = useState('');

  useEffect(() => {
    if (!isRunning) return;
    let rafId = 0;
    const tick = () => {
      const now = performance.now();
      if (startPerfRef.current !== null) {
        setElapsedMs(baseMsRef.current + (now - startPerfRef.current));
      }
      if (segmentStartPerfRef.current !== null) {
        const delta = now - segmentStartPerfRef.current;
        setSegmentMs({
          manual:
            segmentBaseRef.current.manual + (activeElement === 'manual' ? delta : 0),
          machine:
            segmentBaseRef.current.machine + (activeElement === 'machine' ? delta : 0),
          wait:
            segmentBaseRef.current.wait + (activeElement === 'wait' ? delta : 0),
        });
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isRunning, activeElement]);

  const elapsedSec = elapsedMs / 1000;
  const taktTime = lineMetrics.taktTime || 24;

  const commitActiveSegment = (now: number) => {
    if (segmentStartPerfRef.current !== null) {
      const delta = now - segmentStartPerfRef.current;
      segmentBaseRef.current = {
        ...segmentBaseRef.current,
        [activeElement]: segmentBaseRef.current[activeElement] + delta,
      };
      segmentStartPerfRef.current = now;
      setSegmentMs({ ...segmentBaseRef.current });
    }
  };

  const handleSwitchElement = (nextEl: ActiveElement) => {
    const now = performance.now();
    if (isRunning) {
      commitActiveSegment(now);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(15);
      }
    }
    setActiveElement(nextEl);
  };

  const handleToggleRun = () => {
    const now = performance.now();
    if (isRunning) {
      baseMsRef.current = elapsedMs;
      startPerfRef.current = null;
      commitActiveSegment(now);
      segmentStartPerfRef.current = null;
      setIsRunning(false);
    } else {
      startPerfRef.current = now;
      segmentStartPerfRef.current = now;
      setIsRunning(true);
    }
  };

  const handleRecordLap = () => {
    const now = performance.now();
    const currentSec = round2(elapsedMs / 1000);
    if (currentSec < 0.2) return;
    if (isRunning) {
      commitActiveSegment(now);
    }
    const isAbnormal = Boolean(pendingAbnormalReason);
    const snap = segmentBaseRef.current;
    const nextLap: LiveLap =
      measureMode === 'man-machine'
        ? {
            id: `lap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            seconds: currentSec,
            manualSeconds: round2(snap.manual / 1000),
            machineSeconds: round2(snap.machine / 1000),
            waitSeconds: round2(snap.wait / 1000),
            isAbnormal,
            abnormalReason: pendingAbnormalReason || undefined,
            timestamp: formatClockTime(),
          }
        : {
            id: `lap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            seconds: currentSec,
            isAbnormal,
            abnormalReason: pendingAbnormalReason || undefined,
            timestamp: formatClockTime(),
          };
    setLaps((prev) => [...prev, nextLap]);
    setPendingAbnormalReason(null);
    // Reset timer and keep running continuously for next cycle
    baseMsRef.current = 0;
    startPerfRef.current = now;
    segmentBaseRef.current = { manual: 0, machine: 0, wait: 0 };
    segmentStartPerfRef.current = now;
    setSegmentMs({ manual: 0, machine: 0, wait: 0 });
    setActiveElement('manual');
    setElapsedMs(0);
    if (!isRunning) setIsRunning(true);
    // Subtle haptic feedback on supported mobile browsers
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(25);
    }
  };

  const handleUndoLap = () => {
    setLaps((prev) => prev.slice(0, -1));
  };

  const handleResetTimer = () => {
    setIsRunning(false);
    startPerfRef.current = null;
    segmentStartPerfRef.current = null;
    baseMsRef.current = 0;
    segmentBaseRef.current = { manual: 0, machine: 0, wait: 0 };
    setSegmentMs({ manual: 0, machine: 0, wait: 0 });
    setElapsedMs(0);
    setActiveElement('manual');
  };

  const handleClearSession = () => {
    handleResetTimer();
    setLaps([]);
    setPendingAbnormalReason(null);
    setFieldNote('');
  };

  const handleToggleLapAbnormal = (lapId: string) => {
    setLaps((prev) =>
      prev.map((l) =>
        l.id === lapId
          ? {
              ...l,
              isAbnormal: !l.isAbnormal,
              abnormalReason: !l.isAbnormal ? l.abnormalReason || 'Bất thường' : undefined,
            }
          : l
      )
    );
  };

  const handleDeleteLap = (lapId: string) => {
    setLaps((prev) => prev.filter((l) => l.id !== lapId));
  };

  const lapStats = useMemo(() => {
    return calculateTimeStudyStats(
      laps.map((l, i) => ({
        id: l.id,
        index: i + 1,
        observedSeconds: l.seconds,
        manualSeconds: l.manualSeconds,
        machineSeconds: l.machineSeconds,
        waitSeconds: l.waitSeconds,
        operatorCount,
        isAbnormal: l.isAbnormal,
        abnormalReason: l.abnormalReason,
        timestamp: l.timestamp,
      }))
    );
  }, [laps, operatorCount]);

  const handleSaveStopwatchDraft = () => {
    if (!selectedStation || !selectedOperation || laps.length === 0) return;
    const draft: FieldDraftSession = {
      id: `fd-${Date.now()}`,
      kind: 'stopwatch',
      lineId: activeLine.id,
      lineCode: activeLine.code,
      stationId: selectedStation.id,
      stationCode: selectedStation.code,
      operationId: selectedOperation.id,
      opCode: selectedOperation.opCode,
      operationName: selectedOperation.name,
      operatorCount,
      currentStandardCT: selectedOperation.standardCT,
      taktTime,
      laps,
      notes: fieldNote || `Đo trực tiếp hiện trường ngày ${selectedDate}.`,
      createdAt: `${selectedDate} ${formatClockTime()}`,
    };
    setDrafts((prev) => [draft, ...prev]);
    handleClearSession();
    onShowToast(`Đã lưu nháp ${selectedOperation.opCode} (${laps.length} chu kỳ) vào thiết bị.`);
  };

  const handlePushStopwatchToTimeStudy = (submitImmediately: boolean) => {
    if (!selectedStation || !selectedOperation || laps.length === 0) return;
    if (!canCreate) {
      onShowToast('Vai trò hiện tại không có quyền tạo Time Study. Hãy lưu nháp trước.');
      return;
    }
    onCreateTimeStudyFromField({
      lineId: activeLine.id,
      stationId: selectedStation.id,
      operationId: selectedOperation.id,
      operatorCount,
      observations: laps.map((l) => ({
        observedSeconds: l.seconds,
        manualSeconds: l.manualSeconds,
        machineSeconds: l.machineSeconds,
        waitSeconds: l.waitSeconds,
        isAbnormal: l.isAbnormal,
        abnormalReason: l.abnormalReason,
        timestamp: l.timestamp,
      })),
      notes:
        fieldNote ||
        `[Mobile Field IE · ${currentUserName}] Đo trực tiếp ${laps.length} chu kỳ tại ${selectedStation.code}${
          measureMode === 'man-machine' ? ' (tách Người/Máy/Chờ)' : ''
        }.`,
      sourceLabel:
        measureMode === 'man-machine'
          ? 'Mobile Man-Machine'
          : 'Mobile Stopwatch',
      submitImmediately,
    });
    handleClearSession();
    setSubTab('queue');
  };

  // --- Video Capture & Gemini AI state ---
  const [mediaFileName, setMediaFileName] = useState('');
  const [mediaMime, setMediaMime] = useState('');
  const [mediaSizeBytes, setMediaSizeBytes] = useState(0);
  const [mediaDataUrl, setMediaDataUrl] = useState('');
  const [mediaObjectUrl, setMediaObjectUrl] = useState('');
  const [videoDuration, setVideoDuration] = useState(0);

  const [cameraActive, setCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);

  const nativeCamInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AiVideoAnalysisResult | null>(null);
  const [editedCycles, setEditedCycles] = useState<AiCycleDetection[]>([]);
  const [videoNote, setVideoNote] = useState('');

  const stopCamera = () => {
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setIsRecording(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (mediaObjectUrl) URL.revokeObjectURL(mediaObjectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Không thể đọc tệp video.'));
      reader.readAsDataURL(blob);
    });

  const handlePickedVideoFile = async (file: File) => {
    setVideoError(null);
    setAnalysis(null);
    setEditedCycles([]);

    if (file.size > MAX_VIDEO_BYTES) {
      setVideoError(
        `Clip nặng ${formatSize(file.size)}, vượt giới hạn 15 MB. Hãy quay ngắn hơn (15–45 giây) hoặc hạ độ phân giải xuống 720p.`
      );
      return;
    }

    const mime = file.type || 'video/mp4';
    if (!mime.startsWith('video/') && !mime.startsWith('image/')) {
      setVideoError('Chỉ hỗ trợ video (MP4, WebM, MOV) hoặc ảnh chụp (JPG, PNG).');
      return;
    }

    stopCamera();
    if (mediaObjectUrl) URL.revokeObjectURL(mediaObjectUrl);
    const objUrl = URL.createObjectURL(file);
    const dataUrl = await blobToDataUrl(file);
    setMediaFileName(file.name || `field_${Date.now()}.mp4`);
    setMediaMime(mime);
    setMediaSizeBytes(file.size);
    setMediaObjectUrl(objUrl);
    setMediaDataUrl(dataUrl);
    setVideoDuration(0);
  };

  const handleOpenRearCamera = async () => {
    setVideoError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          liveVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setVideoError(
        'Trình duyệt không mở được camera trực tiếp. Hãy dùng nút “Quay bằng Camera máy” bên trên.'
      );
    }
  };

  const handleStartInAppRec = () => {
    if (!streamRef.current) return;
    setVideoError(null);
    setAnalysis(null);
    setEditedCycles([]);
    chunksRef.current = [];

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : 'video/webm';

    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    recorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = async () => {
      const outMime = mimeType.split(';')[0] || 'video/webm';
      const ext = outMime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunksRef.current, { type: outMime });
      if (blob.size > MAX_VIDEO_BYTES) {
        setVideoError('Clip quay vượt 15 MB. Hãy quay ngắn hơn (15–45 giây).');
        return;
      }
      if (mediaObjectUrl) URL.revokeObjectURL(mediaObjectUrl);
      const objUrl = URL.createObjectURL(blob);
      const dataUrl = await blobToDataUrl(blob);
      setMediaFileName(
        `cam_${selectedOperation?.opCode || 'OP'}_${Date.now()}.${ext}`
      );
      setMediaMime(outMime);
      setMediaSizeBytes(blob.size);
      setMediaObjectUrl(objUrl);
      setMediaDataUrl(dataUrl);
      setVideoDuration(recordSeconds);
      stopCamera();
    };

    recorder.start(300);
    setRecordSeconds(0);
    setIsRecording(true);
    recTimerRef.current = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
  };

  const handleStopInAppRec = () => {
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleAnalyzeVideo = async () => {
    if (!mediaDataUrl || !selectedStation || !selectedOperation) return;
    if (!isOnline) {
      setVideoError('Đang ngoại tuyến — hãy lưu ghi chú vào Hàng đợi và phân tích khi có Wi-Fi.');
      return;
    }
    setAnalyzing(true);
    setVideoError(null);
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
          taktTime,
          operatorCount,
          notes: videoNote,
        }),
      });
      const payload = await resp.json();
      if (!resp.ok) {
        setVideoError(payload?.error || `Lỗi máy chủ (${resp.status}).`);
        return;
      }
      setAnalysis(payload as AiVideoAnalysisResult);
      setEditedCycles(payload.detectedCycles || []);
    } catch {
      setVideoError('Không kết nối được tới máy chủ phân tích AI. Vui lòng thử lại.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveVideoDraftToQueue = () => {
    if (!selectedStation || !selectedOperation) return;
    const draft: FieldDraftSession = {
      id: `fdv-${Date.now()}`,
      kind: 'video',
      lineId: activeLine.id,
      lineCode: activeLine.code,
      stationId: selectedStation.id,
      stationCode: selectedStation.code,
      operationId: selectedOperation.id,
      opCode: selectedOperation.opCode,
      operationName: selectedOperation.name,
      operatorCount,
      currentStandardCT: selectedOperation.standardCT,
      taktTime,
      laps: editedCycles.map((c) => ({
        id: `vl-${Date.now()}-${c.index}`,
        seconds: c.durationSeconds,
        manualSeconds: c.manualSeconds,
        machineSeconds: c.machineSeconds,
        waitSeconds: c.waitSeconds,
        isAbnormal: c.isAbnormal,
        abnormalReason: c.abnormalReason || undefined,
        timestamp: `${String(Math.floor(c.startSecond / 60)).padStart(2, '0')}:${String(Math.floor(c.startSecond % 60)).padStart(2, '0')}`,
      })),
      videoName: mediaFileName || 'field_clip.mp4',
      videoSizeLabel: formatSize(mediaSizeBytes),
      notes:
        videoNote ||
        (analysis
          ? `[AI Mobile] ${analysis.summary}`
          : 'Clip quay tại xưởng — chờ kết nối Wi-Fi để xử lý AI.'),
      createdAt: `${selectedDate} ${formatClockTime()}`,
    };
    setDrafts((prev) => [draft, ...prev]);
    onShowToast(`Đã lưu bản ghi video ${selectedOperation.opCode} vào Hàng đợi.`);
    setSubTab('queue');
  };

  const handlePushAiCyclesToTimeStudy = () => {
    if (!selectedStation || !selectedOperation || editedCycles.length === 0) return;
    if (!canCreate) {
      onShowToast('Vai trò hiện tại không có quyền tạo Time Study.');
      return;
    }
    onCreateTimeStudyFromField({
      lineId: activeLine.id,
      stationId: selectedStation.id,
      operationId: selectedOperation.id,
      operatorCount,
      observations: editedCycles.map((c) => ({
        observedSeconds: c.durationSeconds,
        manualSeconds: c.manualSeconds,
        machineSeconds: c.machineSeconds,
        waitSeconds: c.waitSeconds,
        isAbnormal: c.isAbnormal,
        abnormalReason: c.abnormalReason || undefined,
        timestamp: `${String(Math.floor(c.startSecond / 60)).padStart(2, '0')}:${String(Math.floor(c.startSecond % 60)).padStart(2, '0')}`,
      })),
      notes: `[Mobile Video AI · ${analysis?.modelUsed || 'AI'}] ${analysis?.summary || ''} ${videoNote}`.trim(),
      sourceLabel: 'Mobile Camera AI',
      videoName: mediaFileName || 'mobile_capture.webm',
      videoSizeLabel: formatSize(mediaSizeBytes),
      submitImmediately: false,
    });
    setSubTab('queue');
  };

  const seekToSecond = (sec: number) => {
    if (previewVideoRef.current) {
      previewVideoRef.current.currentTime = Math.max(0, sec);
      previewVideoRef.current.play().catch(() => {});
    }
  };

  // --- Picker state ---
  const [pickerVendorId, setPickerVendorId] = useState(activeLine.vendorId);
  const [lineSearch, setLineSearch] = useState('');

  const filteredPickerLines = useMemo(() => {
    const q = lineSearch.trim().toLowerCase();
    return lines
      .filter((l) => l.vendorId === pickerVendorId)
      .filter((l) => !q || l.code.toLowerCase().includes(q) || l.name.toLowerCase().includes(q))
      .map((l) => ({ line: l, m: calculateLineMetrics(l) }))
      .sort((a, b) => {
        // Bottleneck lines bubble to top so field IE prioritizes them
        const aOver = (a.m.bottleneckStation?.taktVariance || 0) > 0 ? 1 : 0;
        const bOver = (b.m.bottleneckStation?.taktVariance || 0) > 0 ? 1 : 0;
        if (bOver !== aOver) return bOver - aOver;
        return a.m.lobEfficiency - b.m.lobEfficiency;
      });
  }, [lines, pickerVendorId, lineSearch]);

  const lineTimeStudies = useMemo(
    () => timeStudies.filter((ts) => ts.lineId === activeLine.id).slice(0, 8),
    [timeStudies, activeLine.id]
  );

  // Elapsed status color vs Takt
  const timerRatio = taktTime > 0 ? elapsedSec / taktTime : 0;
  const timerState =
    elapsedSec === 0
      ? { bar: 'bg-slate-300', text: 'text-slate-900', label: 'Sẵn sàng đo' }
      : timerRatio > 1
      ? {
          bar: 'bg-[#B91C1C]',
          text: 'text-[#B91C1C]',
          label: `Vượt Takt +${(elapsedSec - taktTime).toFixed(1)}s`,
        }
      : timerRatio >= 0.9
      ? { bar: 'bg-amber-500', text: 'text-amber-700', label: 'Sát Takt Time' }
      : { bar: 'bg-[#0F766E]', text: 'text-[#0F766E]', label: 'Trong nhịp Takt' };

  const timelineTotal = useMemo(() => {
    const maxEnd = editedCycles.reduce((m, c) => Math.max(m, c.endSecond), 0);
    return Math.max(videoDuration, maxEnd, 1);
  }, [editedCycles, videoDuration]);

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900 flex flex-col">
      {/* Compact Sticky Mobile Top Bar (56px) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExitMobile}
          className="min-h-[44px] px-2.5 -ml-1 rounded-xl flex items-center gap-1.5 text-slate-700 hover:bg-slate-100 active:scale-[0.98] transition-all shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="text-xs font-semibold hidden sm:inline">Control Center</span>
        </button>

        <div className="min-w-0 text-center leading-tight">
          <p className="text-xs font-bold tracking-tight text-slate-900 truncate flex items-center justify-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
            <span>Field IE</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-[#0F766E]">{activeLine.code}</span>
          </p>
          <p className="text-[11px] text-slate-500 truncate">
            {selectedStation?.code} · {selectedOperation?.opCode}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSubTab('queue')}
          title={isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
          className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-[11px] font-semibold shrink-0 ${
            isOnline
              ? 'text-[#0F766E] bg-teal-50'
              : 'text-amber-800 bg-amber-100'
          }`}
        >
          {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
          <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
        </button>
      </header>

      {/* Main Content Area — expands smoothly on desktop/tablet, thumb-optimized on phone */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-5 pt-3 pb-24">
        {/* Offline Alert Banner */}
        {!isOnline && (
          <div className="mb-3 rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-900">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Đang ngoại tuyến trong xưởng. Mọi lượt bấm giờ đều được lưu an toàn trên máy để đồng bộ sau.
            </span>
          </div>
        )}

        {/* Active OP Context Strip (visible on stopwatch & video tabs) */}
        {(subTab === 'stopwatch' || subTab === 'video') && selectedStation && selectedOperation && (
          <button
            type="button"
            onClick={() => setSubTab('picker')}
            className="w-full mb-3 bg-white rounded-2xl border border-slate-200 px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-slate-50 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500 truncate">
                {activeLine.code} · {selectedStation.code}: {selectedStation.name}
              </p>
              <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                {selectedOperation.opCode} — {selectedOperation.name}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-600 mt-0.5">
                CT chuẩn {selectedOperation.standardCT.toFixed(1)}s · Takt {taktTime.toFixed(1)}s · {operatorCount} CN
              </p>
            </div>
            <span className="min-h-[40px] px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1 shrink-0">
              Đổi
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>
        )}

        {/* ==================== TAB 1: STOPWATCH ==================== */}
        {subTab === 'stopwatch' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left / Primary Thumb Stopwatch Panel */}
            <div className="lg:col-span-7 space-y-3">
              {/* Giant Timer Card */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4">
                {/* Mode Toggle: Combined vs Man-Machine */}
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setMeasureMode('man-machine')}
                    className={`min-h-[40px] rounded-xl text-xs font-bold transition-colors ${
                      measureMode === 'man-machine'
                        ? 'bg-white text-[#0F766E] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Tách Người / Máy / Chờ
                  </button>
                  <button
                    type="button"
                    onClick={() => setMeasureMode('combined')}
                    className={`min-h-[40px] rounded-xl text-xs font-bold transition-colors ${
                      measureMode === 'combined'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Đo gộp (Tổng CT)
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold ${timerState.text}`}>
                    {timerState.label}
                  </span>
                  <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-0.5">
                    <button
                      type="button"
                      onClick={() => setOperatorCount((n) => Math.max(1, n - 1))}
                      aria-label="Giảm số công nhân"
                      className="w-10 h-10 rounded-lg bg-white text-slate-800 flex items-center justify-center shadow-xs active:scale-95"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-2.5 text-xs font-mono font-bold tabular-nums text-slate-900">
                      {operatorCount} CN
                    </span>
                    <button
                      type="button"
                      onClick={() => setOperatorCount((n) => Math.min(8, n + 1))}
                      aria-label="Tăng số công nhân"
                      className="w-10 h-10 rounded-lg bg-white text-slate-800 flex items-center justify-center shadow-xs active:scale-95"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Big Readout */}
                <div className="text-center py-1">
                  <p
                    className={`font-mono tabular-nums font-bold tracking-tight text-6xl sm:text-7xl leading-none ${timerState.text}`}
                  >
                    {elapsedSec.toFixed(2)}
                    <span className="text-2xl font-semibold ml-1 opacity-70">s</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
                    Chu kỳ #{laps.length + 1} · Takt {taktTime.toFixed(1)}s
                  </p>
                </div>

                {/* Live Man-Machine Element Switcher */}
                {measureMode === 'man-machine' && (
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: 'manual' as ActiveElement,
                          label: 'Người (H/T)',
                          ms: segmentMs.manual,
                          activeCls: 'bg-[#0F766E] text-white border-[#0F766E]',
                          idleCls: 'bg-teal-50/60 text-[#0F766E] border-teal-200',
                        },
                        {
                          id: 'machine' as ActiveElement,
                          label: 'Máy (M/CT)',
                          ms: segmentMs.machine,
                          activeCls: 'bg-blue-700 text-white border-blue-700',
                          idleCls: 'bg-blue-50/60 text-blue-800 border-blue-200',
                        },
                        {
                          id: 'wait' as ActiveElement,
                          label: 'Chờ (W/T)',
                          ms: segmentMs.wait,
                          activeCls: 'bg-amber-600 text-white border-amber-600',
                          idleCls: 'bg-amber-50/60 text-amber-800 border-amber-200',
                        },
                      ]
                    ).map((el) => {
                      const active = activeElement === el.id;
                      return (
                        <button
                          key={el.id}
                          type="button"
                          onClick={() => handleSwitchElement(el.id)}
                          className={`min-h-[60px] rounded-2xl border px-2 py-2 flex flex-col items-center justify-center transition-all active:scale-[0.98] ${
                            active ? `${el.activeCls} shadow-sm` : el.idleCls
                          }`}
                        >
                          <span className="text-[11px] font-bold whitespace-nowrap">
                            {el.label}
                          </span>
                          <span className="text-base font-mono font-bold tabular-nums leading-tight mt-0.5">
                            {(el.ms / 1000).toFixed(1)}s
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Live Takt Progress Bar */}
                <div className="space-y-1">
                  <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${timerState.bar}`}
                      style={{ width: `${Math.min(100, (elapsedSec / Math.max(taktTime, 1)) * 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                    <span>0s</span>
                    <span>{(taktTime * 0.5).toFixed(1)}s</span>
                    <span>Takt {taktTime.toFixed(1)}s</span>
                  </div>
                </div>

                {/* Giant Primary Thumb Action */}
                <div className="space-y-2.5 pt-1">
                  {isRunning ? (
                    <button
                      type="button"
                      onClick={handleRecordLap}
                      className="w-full h-16 rounded-2xl bg-[#0F766E] hover:bg-[#0D9488] active:scale-[0.98] text-white text-base font-bold shadow-sm flex items-center justify-center gap-2 transition-transform"
                    >
                      <Timer className="w-5 h-5" />
                      {measureMode === 'man-machine'
                        ? `Chốt chu kỳ #${laps.length + 1}`
                        : `Ghi chu kỳ #${laps.length + 1}`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleToggleRun}
                      className="w-full h-16 rounded-2xl bg-[#0F766E] hover:bg-[#0D9488] active:scale-[0.98] text-white text-base font-bold shadow-sm flex items-center justify-center gap-2 transition-transform"
                    >
                      <Play className="w-5 h-5" />
                      {elapsedMs > 0 ? 'Tiếp tục đo' : 'Bắt đầu bấm giờ'}
                    </button>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={handleToggleRun}
                      disabled={!isRunning && elapsedMs === 0}
                      className="min-h-[48px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40"
                    >
                      {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {isRunning ? 'Tạm dừng' : 'Chạy'}
                    </button>
                    <button
                      type="button"
                      onClick={handleUndoLap}
                      disabled={laps.length === 0}
                      className="min-h-[48px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40"
                    >
                      <Undo2 className="w-4 h-4" />
                      Hoàn tác
                    </button>
                    <button
                      type="button"
                      onClick={handleResetTimer}
                      className="min-h-[48px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Về 0s
                    </button>
                  </div>
                </div>

                {/* One-tap Abnormal Tag for Next Lap */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Gắn nhãn bất thường cho chu kỳ tiếp theo
                    </span>
                    {pendingAbnormalReason && (
                      <button
                        type="button"
                        onClick={() => setPendingAbnormalReason(null)}
                        className="text-[11px] font-semibold text-[#B91C1C]"
                      >
                        Bỏ gắn
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ABNORMAL_REASONS.map((reason) => {
                      const active = pendingAbnormalReason === reason;
                      return (
                        <button
                          key={reason}
                          type="button"
                          onClick={() =>
                            setPendingAbnormalReason(active ? null : reason)
                          }
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#B91C1C] text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {reason}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Save / Submit Actions */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <input
                  value={fieldNote}
                  onChange={(e) => setFieldNote(e.target.value)}
                  placeholder="Ghi chú hiện trường (ví dụ: ca sáng, CN mới, phôi lô B)..."
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={laps.length === 0}
                    onClick={handleSaveStopwatchDraft}
                    className="min-h-[48px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <FolderClock className="w-4 h-4" />
                    Lưu nháp (Offline)
                  </button>
                  <button
                    type="button"
                    disabled={laps.length === 0 || !canCreate}
                    onClick={() => handlePushStopwatchToTimeStudy(false)}
                    className="min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <Send className="w-4 h-4" />
                    Đẩy vào Time Study
                  </button>
                </div>
              </div>
            </div>

            {/* Right / Recorded Laps Summary & Mini Chart */}
            <div className="lg:col-span-5 space-y-3">
              {/* Stats 2x2 */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                  <p className="text-[11px] text-slate-500">Chu kỳ hợp lệ</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {lapStats.validCount}
                    <span className="text-xs font-normal text-slate-400 ml-1">
                      / {lapStats.count}
                    </span>
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                  <p className="text-[11px] text-slate-500">CT trung bình</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#0F766E] mt-0.5">
                    {lapStats.validAverage.toFixed(1)}s
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                  <p className="text-[11px] text-slate-500">So với CT chuẩn</p>
                  <p
                    className={`text-2xl font-bold font-mono tabular-nums mt-0.5 ${
                      lapStats.count === 0
                        ? 'text-slate-400'
                        : lapStats.validAverage - (selectedOperation?.standardCT || 0) > 0.3
                        ? 'text-[#B91C1C]'
                        : 'text-[#0F766E]'
                    }`}
                  >
                    {lapStats.count === 0
                      ? '—'
                      : `${
                          lapStats.validAverage - (selectedOperation?.standardCT || 0) >= 0
                            ? '+'
                            : ''
                        }${(
                          lapStats.validAverage - (selectedOperation?.standardCT || 0)
                        ).toFixed(1)}s`}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                  <p className="text-[11px] text-slate-500">Bất thường</p>
                  <p
                    className={`text-2xl font-bold font-mono tabular-nums mt-0.5 ${
                      lapStats.abnormalCount > 0 ? 'text-[#B91C1C]' : 'text-slate-700'
                    }`}
                  >
                    {lapStats.abnormalCount}
                  </p>
                </div>
              </div>

              {/* Man-Machine Averages Bar */}
              {lapStats.hasBreakdown && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900">Phân bổ Người – Máy</span>
                    <span
                      className={`font-semibold text-[11px] ${
                        lapStats.primaryConstraint === 'machine'
                          ? 'text-blue-700'
                          : lapStats.primaryConstraint === 'manual'
                          ? 'text-[#0F766E]'
                          : 'text-slate-600'
                      }`}
                    >
                      {lapStats.primaryConstraint === 'machine'
                        ? 'Giới hạn bởi Máy (M/CT)'
                        : lapStats.primaryConstraint === 'manual'
                        ? 'Giới hạn bởi Người (H/T)'
                        : 'Cân bằng Người – Máy'}
                    </span>
                  </div>
                  {(() => {
                    const total =
                      Math.max(
                        0.01,
                        lapStats.avgManual + lapStats.avgMachine + lapStats.avgWait
                      );
                    return (
                      <div className="h-3.5 rounded-full overflow-hidden flex bg-slate-100">
                        <div
                          className="bg-[#0F766E]"
                          style={{ width: `${(lapStats.avgManual / total) * 100}%` }}
                        />
                        <div
                          className="bg-blue-600"
                          style={{ width: `${(lapStats.avgMachine / total) * 100}%` }}
                        />
                        <div
                          className="bg-amber-400"
                          style={{ width: `${(lapStats.avgWait / total) * 100}%` }}
                        />
                      </div>
                    );
                  })()}
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                    <div>
                      <span className="text-[#0F766E] font-bold">Người:</span>{' '}
                      {lapStats.avgManual.toFixed(1)}s
                    </div>
                    <div>
                      <span className="text-blue-700 font-bold">Máy:</span>{' '}
                      {lapStats.avgMachine.toFixed(1)}s
                    </div>
                    <div>
                      <span className="text-amber-700 font-bold">Chờ:</span>{' '}
                      {lapStats.avgWait.toFixed(1)}s
                    </div>
                  </div>
                </div>
              )}

              {/* Mini Bar Chart vs Takt */}
              {laps.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-800">Biểu đồ chu kỳ vs Takt</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      Takt {taktTime.toFixed(1)}s
                    </span>
                  </div>
                  <div className="relative h-24 flex items-end gap-1.5 pt-4 border-b border-slate-200">
                    {(() => {
                      const maxVal = Math.max(
                        taktTime * 1.25,
                        ...laps.map((l) => l.seconds)
                      );
                      const taktPct = Math.min(95, (taktTime / maxVal) * 100);
                      return (
                        <>
                          <div
                            className="absolute left-0 right-0 border-t border-dashed border-[#B91C1C] pointer-events-none"
                            style={{ bottom: `${taktPct}%` }}
                          />
                          {laps.map((l, idx) => {
                            const hPct = Math.max(6, (l.seconds / maxVal) * 100);
                            const hasMm =
                              l.manualSeconds !== undefined || l.machineSeconds !== undefined;
                            const mmTotal = Math.max(
                              0.01,
                              (l.manualSeconds || 0) +
                                (l.machineSeconds || 0) +
                                (l.waitSeconds || 0)
                            );
                            return (
                              <div
                                key={l.id}
                                className="flex-1 h-full flex flex-col justify-end items-center min-w-[14px]"
                                title={`#${idx + 1}: ${l.seconds}s`}
                              >
                                {hasMm && !l.isAbnormal ? (
                                  <div
                                    className="w-full max-w-[24px] rounded-t overflow-hidden flex flex-col-reverse"
                                    style={{ height: `${hPct}%` }}
                                  >
                                    <div
                                      className="bg-[#0F766E] w-full"
                                      style={{
                                        height: `${((l.manualSeconds || 0) / mmTotal) * 100}%`,
                                      }}
                                    />
                                    <div
                                      className="bg-blue-600 w-full"
                                      style={{
                                        height: `${((l.machineSeconds || 0) / mmTotal) * 100}%`,
                                      }}
                                    />
                                    <div
                                      className="bg-amber-400 w-full"
                                      style={{
                                        height: `${((l.waitSeconds || 0) / mmTotal) * 100}%`,
                                      }}
                                    />
                                  </div>
                                ) : (
                                  <div
                                    className={`w-full max-w-[24px] rounded-t ${
                                      l.isAbnormal
                                        ? 'bg-amber-400'
                                        : l.seconds > taktTime
                                        ? 'bg-[#B91C1C]'
                                        : 'bg-[#0F766E]'
                                    }`}
                                    style={{ height: `${hPct}%` }}
                                  />
                                )}
                              </div>
                            );
                          })}
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Lap List */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Danh sách lượt đo ({laps.length})
                  </span>
                  {laps.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearSession}
                      className="text-xs font-semibold text-slate-500 hover:text-[#B91C1C]"
                    >
                      Xóa hết
                    </button>
                  )}
                </div>
                {laps.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    Chưa có lượt đo. Nhấn <strong>“Bắt đầu bấm giờ”</strong>, chuyển qua lại giữa <strong>Người / Máy / Chờ</strong> rồi chạm chốt từng chu kỳ.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
                    {laps
                      .slice()
                      .reverse()
                      .map((l, revIdx) => {
                        const displayIndex = laps.length - revIdx;
                        const hasMm =
                          l.manualSeconds !== undefined || l.machineSeconds !== undefined;
                        return (
                          <li
                            key={l.id}
                            className={`px-4 py-2.5 flex items-center justify-between gap-2 min-h-[56px] ${
                              l.isAbnormal ? 'bg-red-50/50' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-mono font-bold tabular-nums text-slate-900">
                                #{displayIndex}{' '}
                                <span
                                  className={
                                    l.isAbnormal || l.seconds > taktTime
                                      ? 'text-[#B91C1C]'
                                      : 'text-[#0F766E]'
                                  }
                                >
                                  {l.seconds.toFixed(2)}s
                                </span>
                              </p>
                              {hasMm && (
                                <p className="text-[11px] font-mono tabular-nums text-slate-600 mt-0.5">
                                  <span className="text-[#0F766E]">N {l.manualSeconds?.toFixed(1)}s</span>
                                  {' · '}
                                  <span className="text-blue-700">M {l.machineSeconds?.toFixed(1)}s</span>
                                  {' · '}
                                  <span className="text-amber-700">C {l.waitSeconds?.toFixed(1)}s</span>
                                </p>
                              )}
                              <p className="text-[11px] text-slate-500 truncate">
                                {l.timestamp}
                                {l.isAbnormal ? ` · ${l.abnormalReason || 'Bất thường'}` : ' · Đạt'}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleLapAbnormal(l.id)}
                                className={`min-h-[40px] px-2.5 rounded-lg text-[11px] font-semibold ${
                                  l.isAbnormal
                                    ? 'bg-[#B91C1C] text-white'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {l.isAbnormal ? 'Bất thường' : 'Đánh dấu'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLap(l.id)}
                                aria-label="Xóa lượt đo"
                                className="min-w-[40px] min-h-[40px] rounded-lg text-slate-400 hover:text-[#B91C1C] hover:bg-red-50 flex items-center justify-center"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: MOBILE VIDEO CAPTURE & AI ==================== */}
        {subTab === 'video' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 space-y-3">
              <div className="bg-white rounded-3xl border border-slate-200 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Quay video thao tác hiện trường
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Ghi hình 3–10 chu kỳ (tối ưu 15–45 giây, ≤ 15 MB). Ưu tiên camera sau ổn định để AI tách chu kỳ chính xác nhất.
                </p>

                {/* Hidden file inputs */}
                <input
                  ref={nativeCamInputRef}
                  type="file"
                  accept="video/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePickedVideoFile(f);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="video/*,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePickedVideoFile(f);
                    e.target.value = '';
                  }}
                />

                {/* Giant Native Rear Camera CTA */}
                <button
                  type="button"
                  onClick={() => nativeCamInputRef.current?.click()}
                  className="w-full h-14 rounded-2xl bg-[#0F766E] hover:bg-[#0D9488] active:scale-[0.98] text-white text-sm font-bold flex items-center justify-center gap-2 transition-transform"
                >
                  <Camera className="w-5 h-5" />
                  Quay bằng Camera sau (điện thoại)
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={cameraActive ? stopCamera : handleOpenRearCamera}
                    className="min-h-[48px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Video className="w-4 h-4" />
                    {cameraActive ? 'Đóng preview' : 'Quay trong app'}
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="min-h-[48px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-4 h-4" />
                    Chọn từ máy
                  </button>
                </div>

                {/* Live in-app rear camera preview */}
                {cameraActive && (
                  <div className="space-y-2.5 pt-1">
                    <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-video">
                      <video
                        ref={liveVideoRef}
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      {isRecording && (
                        <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#B91C1C] text-white text-xs font-mono font-bold tabular-nums">
                          REC · {recordSeconds}s
                        </div>
                      )}
                    </div>
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={handleStartInAppRec}
                        className="w-full h-14 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold flex items-center justify-center gap-2"
                      >
                        <Play className="w-4 h-4" />
                        Bắt đầu quay
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStopInAppRec}
                        className="w-full h-14 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-2"
                      >
                        <Square className="w-4 h-4" />
                        Dừng & Lưu clip ({recordSeconds}s)
                      </button>
                    )}
                  </div>
                )}

                {/* Loaded Video Preview */}
                {mediaObjectUrl && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 truncate">
                        {mediaFileName}
                      </span>
                      <span className="font-mono text-[#0F766E] font-semibold shrink-0 tabular-nums">
                        {formatSize(mediaSizeBytes)}
                      </span>
                    </div>
                    <div className="rounded-2xl overflow-hidden bg-slate-900 aspect-video flex items-center justify-center">
                      {mediaMime.startsWith('image/') ? (
                        <img
                          src={mediaObjectUrl}
                          alt="Ảnh chụp công đoạn"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <video
                          ref={previewVideoRef}
                          src={mediaObjectUrl}
                          controls
                          playsInline
                          onLoadedMetadata={(e) => {
                            const d = (e.target as HTMLVideoElement).duration;
                            if (Number.isFinite(d) && d > 0) setVideoDuration(d);
                          }}
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>
                  </div>
                )}

                <input
                  value={videoNote}
                  onChange={(e) => setVideoNote(e.target.value)}
                  placeholder="Ghi chú góc quay / điểm bắt đầu chu kỳ..."
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
                />

                {videoError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-[#991B1B] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{videoError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    disabled={!mediaDataUrl || analyzing}
                    onClick={handleAnalyzeVideo}
                    className="w-full min-h-[52px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Đang phân tích bằng AI...
                      </>
                    ) : (
                      <>
                        <Video className="w-4 h-4" />
                        Phân tích chu kỳ bằng Gemini AI
                      </>
                    )}
                  </button>
                  {mediaObjectUrl && (
                    <button
                      type="button"
                      onClick={handleSaveVideoDraftToQueue}
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <FolderClock className="w-4 h-4" />
                      Lưu vào hàng đợi (Chờ Wi-Fi)
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Mobile AI Results */}
            <div className="lg:col-span-7">
              {!analysis ? (
                <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-2">
                  <Video className="w-8 h-8 text-[#0F766E] mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Kết quả AI sẽ hiển thị tại đây
                  </h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                    Sau khi quay và nhấn phân tích, bạn có thể bấm vào từng thanh thời gian để tua xem lại video, chỉnh giây CT nếu cần rồi đẩy sang bản Time Study nháp.
                  </p>
                </div>
              ) : (
                <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      AI phát hiện {editedCycles.length} chu kỳ — {selectedOperation?.opCode}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{analysis.summary}</p>
                  </div>

                  {/* Interactive Timeline */}
                  {editedCycles.length > 0 && !mediaMime.startsWith('image/') && (
                    <div className="px-4 pt-3 space-y-1">
                      <p className="text-[11px] font-semibold text-slate-600">
                        Chạm thanh bên dưới để tua video:
                      </p>
                      <div className="relative h-9 rounded-xl bg-slate-100 overflow-hidden">
                        {editedCycles.map((c) => (
                          <button
                            key={c.index}
                            type="button"
                            onClick={() => seekToSecond(c.startSecond)}
                            style={{
                              left: `${(c.startSecond / timelineTotal) * 100}%`,
                              width: `${Math.max(
                                5,
                                ((c.endSecond - c.startSecond) / timelineTotal) * 100
                              )}%`,
                            }}
                            className={`absolute top-1 bottom-1 rounded-lg text-[10px] font-mono font-bold text-white flex items-center justify-center ${
                              c.isAbnormal ? 'bg-[#B91C1C]' : 'bg-[#0F766E]'
                            }`}
                          >
                            #{c.index}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Mobile Touch Cycle Cards with Man-Machine Split */}
                  <ul className="p-4 space-y-2.5">
                    {editedCycles.map((c, idx) => (
                      <li
                        key={`${c.index}-${idx}`}
                        className={`rounded-2xl border p-3 space-y-2 ${
                          c.isAbnormal
                            ? 'bg-red-50/50 border-red-200'
                            : 'bg-slate-50/60 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => seekToSecond(c.startSecond)}
                            className="min-w-0 text-left flex-1"
                          >
                            <p className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                              #{c.index} · {c.startSecond.toFixed(1)}s → {c.endSecond.toFixed(1)}s
                              {c.isMachineBottleneck ? (
                                <span className="ml-1.5 text-[10px] font-sans font-semibold text-blue-700">
                                  · Nghẽn máy
                                </span>
                              ) : null}
                            </p>
                            <p className="text-[11px] text-slate-600 truncate mt-0.5">
                              {c.phaseBreakdown}
                            </p>
                          </button>
                          <input
                            type="number"
                            step="0.1"
                            min={0.1}
                            value={c.durationSeconds}
                            onChange={(e) => {
                              const val = Math.max(0.1, parseFloat(e.target.value) || 0.1);
                              setEditedCycles((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, durationSeconds: val } : item
                                )
                              );
                            }}
                            className="w-16 min-h-[40px] rounded-xl border border-slate-300 bg-white text-center font-mono text-xs font-bold tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setEditedCycles((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, isAbnormal: !item.isAbnormal } : item
                                )
                              )
                            }
                            className={`min-h-[40px] px-2.5 rounded-xl text-[11px] font-semibold shrink-0 ${
                              c.isAbnormal
                                ? 'bg-[#B91C1C] text-white'
                                : 'bg-white border border-slate-200 text-slate-700'
                            }`}
                          >
                            {c.isAbnormal ? 'NG' : 'OK'}
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                          <label className="bg-white rounded-xl border border-teal-200 px-2 py-1 flex items-center justify-between gap-1">
                            <span className="font-semibold text-[#0F766E]">N</span>
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              value={c.manualSeconds ?? 0}
                              onChange={(e) => {
                                const v = Math.max(0, parseFloat(e.target.value) || 0);
                                setEditedCycles((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, manualSeconds: v } : item
                                  )
                                );
                              }}
                              className="w-12 text-right font-mono font-bold tabular-nums bg-transparent focus:outline-none"
                            />
                          </label>
                          <label className="bg-white rounded-xl border border-blue-200 px-2 py-1 flex items-center justify-between gap-1">
                            <span className="font-semibold text-blue-700">M</span>
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              value={c.machineSeconds ?? 0}
                              onChange={(e) => {
                                const v = Math.max(0, parseFloat(e.target.value) || 0);
                                setEditedCycles((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, machineSeconds: v } : item
                                  )
                                );
                              }}
                              className="w-12 text-right font-mono font-bold tabular-nums bg-transparent focus:outline-none"
                            />
                          </label>
                          <label className="bg-white rounded-xl border border-amber-200 px-2 py-1 flex items-center justify-between gap-1">
                            <span className="font-semibold text-amber-700">C</span>
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              value={c.waitSeconds ?? 0}
                              onChange={(e) => {
                                const v = Math.max(0, parseFloat(e.target.value) || 0);
                                setEditedCycles((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, waitSeconds: v } : item
                                  )
                                );
                              }}
                              className="w-12 text-right font-mono font-bold tabular-nums bg-transparent focus:outline-none"
                            />
                          </label>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="p-4 pt-0">
                    <button
                      type="button"
                      disabled={!canCreate || editedCycles.length === 0}
                      onClick={handlePushAiCyclesToTimeStudy}
                      className="w-full h-14 rounded-2xl bg-[#0F766E] hover:bg-[#0D9488] text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      Đẩy {editedCycles.length} chu kỳ vào Time Study (Draft)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: QUEUE & SYNCED STUDIES ==================== */}
        {subTab === 'queue' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Local Offline Queue */}
            <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Hàng đợi hiện trường ({drafts.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Lưu trữ an toàn trên thiết bị ngay cả khi mất mạng.
                  </p>
                </div>
              </div>

              {drafts.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  Không có bản nháp nào đang chờ đồng bộ.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {drafts.map((d) => {
                    const stats = calculateTimeStudyStats(
                      d.laps.map((l, i) => ({
                        id: l.id,
                        index: i + 1,
                        observedSeconds: l.seconds,
                        operatorCount: d.operatorCount,
                        isAbnormal: l.isAbnormal,
                        abnormalReason: l.abnormalReason,
                        timestamp: l.timestamp,
                      }))
                    );
                    return (
                      <li key={d.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {d.lineCode} · {d.stationCode} · {d.opCode}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {d.kind === 'video' ? 'Video AI' : 'Bấm giờ'} · {d.laps.length} chu kỳ · TB{' '}
                              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                                {stats.validAverage.toFixed(1)}s
                              </span>{' '}
                              · {d.createdAt}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setDrafts((prev) => prev.filter((item) => item.id !== d.id))
                            }
                            aria-label="Xóa bản nháp"
                            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-[#B91C1C] hover:bg-red-50 flex items-center justify-center shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={!canCreate || d.laps.length === 0}
                            onClick={() => {
                              onCreateTimeStudyFromField({
                                lineId: d.lineId,
                                stationId: d.stationId,
                                operationId: d.operationId,
                                operatorCount: d.operatorCount,
                                observations: d.laps.map((l) => ({
                                  observedSeconds: l.seconds,
                                  manualSeconds: l.manualSeconds,
                                  machineSeconds: l.machineSeconds,
                                  waitSeconds: l.waitSeconds,
                                  isAbnormal: l.isAbnormal,
                                  abnormalReason: l.abnormalReason,
                                  timestamp: l.timestamp,
                                })),
                                notes: d.notes,
                                sourceLabel:
                                  d.kind === 'video' ? 'Mobile Video Draft' : 'Mobile Stopwatch Draft',
                                videoName: d.videoName,
                                videoSizeLabel: d.videoSizeLabel,
                                submitImmediately: false,
                              });
                              setDrafts((prev) => prev.filter((item) => item.id !== d.id));
                            }}
                            className="flex-1 min-h-[44px] rounded-xl bg-[#0F766E] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Đẩy lên Time Study
                          </button>
                          {d.kind === 'stopwatch' && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectLine(d.lineId);
                                setStationId(d.stationId);
                                setOperationId(d.operationId);
                                setOperatorCount(d.operatorCount);
                                setLaps(d.laps);
                                setFieldNote(d.notes);
                                setDrafts((prev) => prev.filter((item) => item.id !== d.id));
                                setSubTab('stopwatch');
                              }}
                              className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
                            >
                              Đo tiếp
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Synced Time Studies on Current Line */}
            <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Time Study trên {activeLine.code}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Bản đo đã đồng bộ vào quy trình phê duyệt.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenDesktopTimeStudy}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold shrink-0"
                >
                  Mở chi tiết
                </button>
              </div>
              {lineTimeStudies.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  Chưa có Time Study nào cho {activeLine.code}.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {lineTimeStudies.map((ts) => (
                    <li key={ts.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {ts.opCode} · {ts.operationName}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {ts.observations.length} mẫu · {ts.observedDate} · {ts.observedBy}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          ts.status === 'Approved'
                            ? 'text-[#0F766E]'
                            : ts.status === 'Improvement Required'
                            ? 'text-[#B91C1C]'
                            : 'text-blue-700'
                        }`}
                      >
                        {ts.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: QUICK LINE & STATION PICKER ==================== */}
        {subTab === 'picker' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Vendor + Line List */}
            <div className="lg:col-span-6 space-y-3">
              <div className="bg-white rounded-3xl border border-slate-200 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">1. Chọn Vendor & Line</h2>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {vendors.map((v) => {
                    const active = v.id === pickerVendorId;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setPickerVendorId(v.id)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {v.code}
                      </button>
                    );
                  })}
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={lineSearch}
                    onChange={(e) => setLineSearch(e.target.value)}
                    placeholder="Tìm mã Line..."
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 pl-9 pr-3 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
                  />
                </div>
                <ul className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
                  {filteredPickerLines.map(({ line, m }) => {
                    const isSelected = line.id === activeLine.id;
                    const isOver = (m.bottleneckStation?.taktVariance || 0) > 0;
                    return (
                      <li key={line.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectLine(line.id);
                            const bnSt =
                              line.stations.find(
                                (s) => s.id === m.bottleneckStation?.stationId
                              ) || line.stations[0];
                            if (bnSt) {
                              setStationId(bnSt.id);
                              setOperationId(bnSt.operations[0]?.id || '');
                              setOperatorCount(bnSt.operatorCount);
                            }
                          }}
                          className={`w-full min-h-[56px] px-3 py-2.5 flex items-center justify-between gap-2 text-left rounded-xl transition-colors ${
                            isSelected ? 'bg-teal-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {line.code}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              Takt {m.taktTime.toFixed(1)}s · Nghẽn {m.bottleneckStation?.code || '—'} ({m.bottleneckCT.toFixed(1)}s)
                            </p>
                          </div>
                          <span
                            className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                              isOver ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                            }`}
                          >
                            {m.lobEfficiency.toFixed(1)}%
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            {/* Stations & Operations */}
            <div className="lg:col-span-6 space-y-3">
              <div className="bg-white rounded-3xl border border-slate-200 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  2. Chọn trạm & OP trên {activeLine.code}
                </h2>
                <div className="space-y-2.5">
                  {activeLine.stations
                    .slice()
                    .sort((a, b) => a.sequence - b.sequence)
                    .map((st) => {
                      const sm = lineMetrics.stationMetrics.find(
                        (s) => s.stationId === st.id
                      );
                      const isBn = sm?.status === 'bottleneck';
                      return (
                        <div
                          key={st.id}
                          className={`rounded-2xl border p-3 space-y-2 ${
                            isBn ? 'border-red-200 bg-red-50/40' : 'border-slate-200 bg-slate-50/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-900">
                              {st.code}: {st.name}
                            </p>
                            <span
                              className={`text-[11px] font-mono font-bold tabular-nums ${
                                isBn ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                              }`}
                            >
                              {sm?.effectiveCT.toFixed(1)}s · {st.operatorCount} CN
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            {st.operations.map((op) => (
                              <div
                                key={op.id}
                                className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {op.opCode} · {op.standardCT}s
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {op.name}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStationId(st.id);
                                      setOperationId(op.id);
                                      setOperatorCount(st.operatorCount);
                                      setSubTab('stopwatch');
                                    }}
                                    className="min-h-[40px] px-3 rounded-xl bg-[#0F766E] text-white text-[11px] font-bold flex items-center gap-1"
                                  >
                                    <Timer className="w-3.5 h-3.5" />
                                    Đo
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStationId(st.id);
                                      setOperationId(op.id);
                                      setOperatorCount(st.operatorCount);
                                      setSubTab('video');
                                    }}
                                    className="min-h-[40px] px-3 rounded-xl bg-slate-900 text-white text-[11px] font-bold flex items-center gap-1"
                                  >
                                    <Video className="w-3.5 h-3.5" />
                                    Quay
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Bottom Thumb Navigation Bar (64px) */}
      <nav
        aria-label="Mobile Field Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center px-1"
      >
        {(
          [
            { id: 'stopwatch', label: 'Bấm giờ', icon: Timer },
            { id: 'video', label: 'Quay video', icon: Video },
            {
              id: 'queue',
              label: drafts.length > 0 ? `Bản nháp (${drafts.length})` : 'Bản nháp',
              icon: FolderClock,
            },
            { id: 'picker', label: 'Chọn trạm', icon: Layers },
          ] as Array<{
            id: FieldSubTab;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
          }>
        ).map(({ id, label, icon: Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#0F766E]' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : ''}`} />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
