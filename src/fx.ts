/**
 * 命中特效（外置）。视频里不放任何特效，玩家做对了才在画面上演出；没做对就什么都没有。
 * 画在一块盖住视频的透明画布上，位置用视频画面里的相对坐标（0–1），
 * 会按视频实际显示的区域（object-fit: contain 之后）换算。
 */
import type { SfxId } from './sfx';

export type FxKind = 'stars' | 'slice' | 'pepper' | 'burst';

/** 音效 → 特效。没列出的用通用的 burst。 */
const FX_OF: Partial<Record<SfxId, FxKind>> = {
  bonk: 'stars',
  slice: 'slice',
  pepper: 'pepper',
  sugar: 'pepper',
};

export function fxFor(sfx: SfxId | undefined): FxKind {
  return (sfx && FX_OF[sfx]) || 'burst';
}

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; age: number; size: number; color: string;
  shape: 'star' | 'dot' | 'ring' | 'line'; rot: number; vr: number; g: number;
}

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export class FxLayer {
  private ctx: CanvasRenderingContext2D;
  private parts: Particle[] = [];
  private last = 0;
  private running = false;

  constructor(private canvas: HTMLCanvasElement, private video: HTMLVideoElement) {
    this.ctx = canvas.getContext('2d')!;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    window.addEventListener('resize', resize);
    resize();
  }

  /** 视频画面在页面上的实际区域 */
  private videoRect() {
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    const vw = this.video.videoWidth || 16, vh = this.video.videoHeight || 9;
    const s = Math.min(cw / vw, ch / vh);
    const w = vw * s, h = vh * s;
    return { x: (cw - w) / 2, y: (ch - h) / 2, w, h };
  }

  /** 在视频坐标 (u, v) 处演出特效；big = Perfect 时更大一点 */
  play(kind: FxKind, u = 0.5, v = 0.5, big = false, full = false) {
    const r = full ? {x:0,y:0,w:this.canvas.clientWidth,h:this.canvas.clientHeight} : this.videoRect();
    const x = r.x + u * r.w, y = r.y + v * r.h;
    const k = (big ? 1.25 : 1) * (r.w / 1280);
    if (reduceMotion()) {
      // 减少动态效果：只闪一个静止的圈
      this.add({ x, y, vx: 0, vy: 0, life: 0.35, size: 50 * k, color: '#FFE066', shape: 'ring', g: 0, rot: 0, vr: 0 });
    } else if (kind === 'stars') {
      const n = big ? 8 : 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const sp = (240 + Math.random() * 60) * k;
        this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 60 * k, life: 0.55, size: 16 * k, color: i % 2 ? '#FFE066' : '#FFD23F', shape: 'star', g: 500 * k, rot: Math.random() * 6, vr: 6 });
      }
      this.add({ x, y, vx: 0, vy: 0, life: 0.25, size: 40 * k, color: '#FFFFFF', shape: 'ring', g: 0, rot: 0, vr: 0 });
    } else if (kind === 'slice') {
      this.add({ x, y, vx: 0, vy: 0, life: 0.22, size: 120 * k, color: '#FFFFFF', shape: 'line', g: 0, rot: -0.15, vr: 0 });
      for (let i = 0; i < 7; i++) {
        this.add({ x, y, vx: (Math.random() - 0.5) * 300 * k, vy: -(150 + Math.random() * 200) * k, life: 0.5, size: (4 + Math.random() * 4) * k, color: i % 3 ? '#9BD770' : '#E8F5C8', shape: 'dot', g: 900 * k, rot: 0, vr: 0 });
      }
    } else if (kind === 'pepper') {
      for (let i = 0; i < 26; i++) {
        this.add({ x: x + (Math.random() - 0.5) * 70 * k, y: y - 60 * k - Math.random() * 30 * k, vx: (Math.random() - 0.5) * 40 * k, vy: (80 + Math.random() * 80) * k, life: 0.45, size: (2 + Math.random() * 2.5) * k, color: '#2B2420', shape: 'dot', g: 700 * k, rot: 0, vr: 0 });
      }
      this.add({ x, y, vx: 0, vy: 0, life: 0.3, size: 36 * k, color: '#FFF6D6', shape: 'ring', g: 0, rot: 0, vr: 0 });
    } else {
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2, sp = (160 + Math.random() * 160) * k;
        this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.45, size: (5 + Math.random() * 4) * k, color: ['#FF5A5F', '#FFE066', '#4ECDC4'][i % 3], shape: 'dot', g: 300 * k, rot: 0, vr: 0 });
      }
      this.add({ x, y, vx: 0, vy: 0, life: 0.3, size: 44 * k, color: '#FFFFFF', shape: 'ring', g: 0, rot: 0, vr: 0 });
    }
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(this.tick); }
  }

  /** 当前在演的粒子数（测试用） */
  get active() { return this.parts.length; }

  private add(p: Omit<Particle, 'age'>) { this.parts.push({ ...p, age: 0 }); }

  private tick = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const c = this.ctx;
    c.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    this.parts = this.parts.filter((p) => (p.age += dt) < p.life);
    for (const p of this.parts) {
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      const t = p.age / p.life;
      c.globalAlpha = 1 - t * t;
      c.fillStyle = p.color; c.strokeStyle = p.color;
      if (p.shape === 'dot') { c.beginPath(); c.arc(p.x, p.y, p.size, 0, Math.PI * 2); c.fill(); }
      else if (p.shape === 'ring') { c.lineWidth = 5 * (1 - t) + 1; c.beginPath(); c.arc(p.x, p.y, p.size * (0.4 + t), 0, Math.PI * 2); c.stroke(); }
      else if (p.shape === 'line') {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.lineWidth = 6 * (1 - t) + 1; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-p.size * (0.3 + t), 0); c.lineTo(p.size * (0.3 + t), 0); c.stroke(); c.restore();
      } else { star(c, p.x, p.y, p.size, p.rot); }
    }
    c.globalAlpha = 1;
    if (this.parts.length) requestAnimationFrame(this.tick);
    else this.running = false;
  };
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}
