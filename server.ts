import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

const MAX_BASE64_CHARS = 22 * 1024 * 1024; // ~16 MB binary video limit for inline analysis

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeBase64(raw: string): string {
  const commaIdx = raw.indexOf(',');
  if (raw.startsWith('data:') && commaIdx >= 0) {
    return raw.slice(commaIdx + 1).trim();
  }
  return raw.trim();
}

function isSupportedMediaMime(mime: string): boolean {
  const allowed = [
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-msvideo',
    'video/mpeg',
    'video/3gpp',
    'image/jpeg',
    'image/png',
    'image/webp',
  ];
  return allowed.includes(mime.toLowerCase());
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '26mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      model: MODEL_NAME,
      aiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  app.post('/api/ai/analyze-video', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY chưa được cấu hình trên máy chủ. Vui lòng thiết lập khóa API trong mục Settings > Secrets.',
        });
        return;
      }

      const {
        videoBase64,
        mimeType,
        operationName,
        opCode,
        stationName,
        currentStandardCT,
        taktTime,
        operatorCount,
        notes,
      } = req.body ?? {};

      if (typeof videoBase64 !== 'string' || !videoBase64.trim()) {
        res.status(400).json({ error: 'Thiếu dữ liệu video để phân tích.' });
        return;
      }

      const cleanMime = typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : '';
      if (!isSupportedMediaMime(cleanMime)) {
        res.status(400).json({
          error: `Định dạng tệp không được hỗ trợ (${cleanMime || 'unknown'}). Vui lòng dùng MP4, WebM, MOV hoặc ảnh JPG/PNG.`,
        });
        return;
      }

      const pureBase64 = sanitizeBase64(videoBase64);
      if (pureBase64.length > MAX_BASE64_CHARS) {
        res.status(413).json({
          error: 'Dung lượng video vượt giới hạn ~15 MB cho phân tích trực tuyến. Vui lòng cắt clip ngắn (10–60 giây) hoặc nén video trước khi tải lên.',
        });
        return;
      }

      const mediaType: 'video' | 'image' = cleanMime.startsWith('image/') ? 'image' : 'video';
      const safeOpCode = String(opCode || 'OP-0101').slice(0, 40);
      const safeOpName = String(operationName || 'Assembly operation').slice(0, 140);
      const safeStation = String(stationName || 'Production station').slice(0, 100);
      const safeStdCT = Number.isFinite(Number(currentStandardCT)) ? Number(currentStandardCT) : 0;
      const safeTakt = Number.isFinite(Number(taktTime)) ? Number(taktTime) : 24;
      const safeOps = Number.isFinite(Number(operatorCount)) ? Number(operatorCount) : 1;
      const safeNotes = String(notes || '').slice(0, 400);

      const systemInstruction = `You are a Senior Industrial Engineer (IE) specializing in MTM / Man-Machine Chart Time Study and video-based cycle time analysis for electronics manufacturing lines.
Analyze the provided workstation video (or frame) carefully and detect distinct repeatable work cycles performed by the operator(s) and machine(s).
Rules:
1. Measure realistic startSecond and endSecond timestamps strictly within the clip duration; ensure durationSeconds = round(endSecond - startSecond, 2).
2. For EVERY cycle, separate total durationSeconds into Man-Machine elements:
   - manualSeconds (H/T): time the operator actively handles parts, loads/unloads jig, tightens manually, or inspects.
   - machineSeconds (M/CT): time the machine/equipment/press/tester/auto-screwdriver runs autonomously (even if operator waits or prepares next part). If fully manual with no machine cycle, set machineSeconds = 0.
   - waitSeconds (W/T): idle waiting or walking time (operator waiting for machine finish, or waiting for upstream material).
   - Ensure manualSeconds + machineSeconds + waitSeconds approximately equals durationSeconds (for strictly sequential steps), or explain overlap in phaseBreakdown.
   - Set isMachineBottleneck=true when machineSeconds >= manualSeconds and machine run time limits throughput.
3. Identify abnormal cycles (fumbles, dropped parts, feeder jams, waiting for material, tool re-gripping, distractions) with isAbnormal=true and a concise Vietnamese abnormalReason.
4. For normal cycles set isAbnormal=false and abnormalReason="".
5. Summarize sub-motions in phaseBreakdown clearly tagging H/T and M/CT (e.g., "Người gá phôi 4s -> Máy ép tự động 9s -> Người tháo kiểm 3s").
6. Provide honest confidence (0.0 to 1.0) reflecting lighting, camera angle, and occlusion. Note any occlusion or visibility issues in videoQualityNotes.
7. Return all descriptive text in concise, natural Vietnamese suitable for manufacturing IE engineers.
8. Only report what is genuinely visible in the media; if the clip shows only one image/frame or unclear activity, state that clearly in videoQualityNotes and provide conservative estimates with lower confidence.`;

      const promptText = `Thông tin trạm cần đo Time Study (Biểu đồ Người – Máy):
- Trạm: ${safeStation}
- Công đoạn: ${safeOpCode} — ${safeOpName}
- Số công nhân quan sát: ${safeOps}
- CT chuẩn hiện tại: ${safeStdCT.toFixed(1)}s
- Takt Time mục tiêu: ${safeTakt.toFixed(1)}s
${safeNotes ? `- Ghi chú từ kỹ sư IE: ${safeNotes}` : ''}

Hãy nhận diện từng chu kỳ (startSecond → endSecond), tách riêng thời gian THAO TÁC NGƯỜI (manualSeconds), thời gian MÁY TỰ CHẠY (machineSeconds) và thời gian CHỜ/DI CHUYỂN (waitSeconds), xác định chu kỳ có bị giới hạn bởi máy hay không (isMachineBottleneck), đánh dấu chu kỳ bất thường, nêu lãng phí và đề xuất cải tiến IE.`;

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        store: false,
        input: [
          {
            type: mediaType,
            mime_type: cleanMime,
            data: pureBase64,
          },
          {
            type: 'text',
            text: promptText,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: {
                type: 'string',
                description: 'Tóm tắt ngắn gọn kết quả đo chu kỳ từ video bằng tiếng Việt.',
              },
              videoQualityNotes: {
                type: 'string',
                description: 'Nhận xét góc quay, ánh sáng, che khuất tay/phôi và độ tin cậy.',
              },
              detectedCycles: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    index: { type: 'integer' },
                    startSecond: { type: 'number' },
                    endSecond: { type: 'number' },
                    durationSeconds: { type: 'number' },
                    manualSeconds: { type: 'number' },
                    machineSeconds: { type: 'number' },
                    waitSeconds: { type: 'number' },
                    isMachineBottleneck: { type: 'boolean' },
                    isAbnormal: { type: 'boolean' },
                    abnormalReason: { type: 'string' },
                    phaseBreakdown: { type: 'string' },
                    confidence: { type: 'number' },
                  },
                  required: [
                    'index',
                    'startSecond',
                    'endSecond',
                    'durationSeconds',
                    'manualSeconds',
                    'machineSeconds',
                    'waitSeconds',
                    'isMachineBottleneck',
                    'isAbnormal',
                    'abnormalReason',
                    'phaseBreakdown',
                    'confidence',
                  ],
                },
              },
              wasteObservations: {
                type: 'array',
                items: { type: 'string' },
              },
              recommendations: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: [
              'summary',
              'videoQualityNotes',
              'detectedCycles',
              'wasteObservations',
              'recommendations',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Mô hình AI không trả về dữ liệu JSON hợp lệ. Vui lòng thử lại với clip rõ hơn.',
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      const normalizedCycles = Array.isArray(parsed.detectedCycles)
        ? parsed.detectedCycles.map((c: Record<string, unknown>, idx: number) => {
            const start = Math.max(0, Number(c.startSecond) || 0);
            const end = Math.max(start + 0.1, Number(c.endSecond) || start + 1);
            const rawDur = Number(c.durationSeconds);
            const duration =
              Number.isFinite(rawDur) && rawDur > 0
                ? Math.round(rawDur * 100) / 100
                : Math.round((end - start) * 100) / 100;
            const manual = Math.max(0, Math.round((Number(c.manualSeconds) || 0) * 100) / 100);
            const machine = Math.max(0, Math.round((Number(c.machineSeconds) || 0) * 100) / 100);
            const wait = Math.max(0, Math.round((Number(c.waitSeconds) || 0) * 100) / 100);
            const isMachineBn =
              typeof c.isMachineBottleneck === 'boolean'
                ? c.isMachineBottleneck
                : machine > manual && machine > 0;
            return {
              index: Number.isInteger(c.index) ? Number(c.index) : idx + 1,
              startSecond: Math.round(start * 10) / 10,
              endSecond: Math.round(end * 10) / 10,
              durationSeconds: duration,
              manualSeconds: manual,
              machineSeconds: machine,
              waitSeconds: wait,
              isMachineBottleneck: isMachineBn,
              isAbnormal: Boolean(c.isAbnormal),
              abnormalReason: String(c.abnormalReason || ''),
              phaseBreakdown: String(c.phaseBreakdown || 'Quan sát thao tác chuẩn'),
              confidence: Math.min(1, Math.max(0, Number(c.confidence) || 0.7)),
            };
          })
        : [];

      res.json({
        summary: String(parsed.summary || 'Đã hoàn tất phân tích video thao tác.'),
        videoQualityNotes: String(parsed.videoQualityNotes || ''),
        detectedCycles: normalizedCycles,
        wasteObservations: Array.isArray(parsed.wasteObservations)
          ? parsed.wasteObservations.map(String)
          : [],
        recommendations: Array.isArray(parsed.recommendations)
          ? parsed.recommendations.map(String)
          : [],
        modelUsed: MODEL_NAME,
        analyzedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      const message = errorObj?.message || 'Lỗi không xác định khi gọi Gemini API.';

      if (status === 403 || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
        res.status(status === 403 ? 403 : 400).json({
          error:
            'Khóa GEMINI_API_KEY không hợp lệ hoặc không có quyền truy cập. Vui lòng kiểm tra trong mục Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error:
            'Đã vượt hạn mức API (429). Vui lòng thử lại sau hoặc nâng cấp gói API key trong Settings > Secrets.',
        });
        return;
      }

      console.error('[AI Video Analysis Error]', err);
      res.status(500).json({
        error: `Không thể phân tích video: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VENDOR 360° server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
