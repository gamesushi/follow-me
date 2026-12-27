import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark } from './detector';

export interface PoseFrame {
  /** 画面拍下的时刻（performance.now 毫秒，尽量接近真实拍摄时间） */
  t: number;
  landmarks: Landmark[] | null;
  /** 识别这一帧花了多少毫秒 */
  inferMs: number;
}

type FrameMeta = { captureTime?: number; presentationTime: number; expectedDisplayTime: number };
type RVFCVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, m: FrameMeta) => void) => number;
};

/** 打开摄像头并逐帧跑姿态识别。全部在本机运行，画面不上传。 */
export class PoseTracker {
  private landmarker: PoseLandmarker | null = null;
  private running = false;
  private lastTs = -1;
  readonly video: HTMLVideoElement;

  constructor(private onFrame: (f: PoseFrame) => void) {
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
  }

  async start(): Promise<void> {
    const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    const opts = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: '/models/pose_landmarker_lite.task', delegate },
      runningMode: 'VIDEO' as const,
      numPoses: 1,
    });
    // 软件 WebGL 的同步读回会阻塞节拍调度，直接使用 WASM。
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const software = !gl || (info && /SwiftShader|llvmpipe|Software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    if (!software) {
      try {
        this.landmarker = await PoseLandmarker.createFromOptions(fileset, opts('GPU'));
      } catch { /* GPU 初始化失败时继续走 CPU */ }
    }
    if (!this.landmarker) {
      this.landmarker = await PoseLandmarker.createFromOptions(fileset, opts('CPU'));
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } },
      audio: false,
    });
    this.video.srcObject = stream;
    await this.video.play();
    // 首次推理会编译着色器，等它完成再启动音乐。
    this.process(performance.now());
    this.running = true;
    this.schedule();
  }

  private schedule() {
    const v = this.video as RVFCVideo;
    if (typeof v.requestVideoFrameCallback === 'function') {
      v.requestVideoFrameCallback((now, m) => {
        // captureTime 是真实拍摄时刻（Chrome 摄像头一般有）；没有就用到达时刻
        this.process(m.captureTime ?? m.presentationTime ?? now);
        if (this.running) this.schedule();
      });
    } else {
      requestAnimationFrame((now) => { this.process(now); if (this.running) this.schedule(); });
    }
  }

  private process(t: number) {
    if (!this.landmarker || this.video.readyState < 2) return;
    let ts = Math.round(performance.now());
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;
    const t0 = performance.now();
    const r = this.landmarker.detectForVideo(this.video, ts);
    const inferMs = performance.now() - t0;
    this.onFrame({ t, landmarks: (r.landmarks[0] as Landmark[] | undefined) ?? null, inferMs });
  }

  stop() {
    this.running = false;
    const s = this.video.srcObject as MediaStream | null;
    s?.getTracks().forEach((tr) => tr.stop());
    this.landmarker?.close();
    this.landmarker = null;
  }
}

/** 画骨架（镜像，像照镜子） */
const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [15, 19], [16, 20], [23, 25], [24, 26], [25, 27], [26, 28],
];

export function drawSkeleton(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, lm: Landmark[] | null) {
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  if (video.readyState >= 2) {
    ctx.globalAlpha = 0.55;
    ctx.drawImage(video, 0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  if (lm) {
    ctx.strokeStyle = '#7CFFB2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [a, b] of BONES) {
      const p = lm[a], q = lm[b];
      if ((p.visibility ?? 1) < 0.5 || (q.visibility ?? 1) < 0.5) continue;
      ctx.moveTo(p.x * w, p.y * h);
      ctx.lineTo(q.x * w, q.y * h);
    }
    ctx.stroke();
    ctx.fillStyle = '#FFE066';
    for (const i of [15, 16]) {
      const p = lm[i];
      if ((p.visibility ?? 1) < 0.5) continue;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
