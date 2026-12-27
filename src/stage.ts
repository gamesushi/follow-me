import { actor, blue, box, ink, ivory, mint, oval, red, shape, stroke, yellow, type Ctx } from './actor';
import { object } from './objects';
import { chapterAt, sceneAt } from './setlist';
import type { Chart, Note } from './types';

function star(c: Ctx, x: number, y: number, scale: number, fill: string) {
  c.save(); c.translate(x,y); c.scale(scale,scale);
  shape(c,'M0 -36 Q5 -5 29 0 Q4 5 0 36 Q-5 5 -29 0 Q-5 -5 0 -36',fill,4);
  c.restore();
}

export function titleArt(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function draw(ms: number) {
    requestAnimationFrame(draw);
    if (!canvas.offsetWidth) return;
    const t = reduced.matches ? .3 : ms / 1000;
    c.setTransform(2,0,0,2,600,537);
    c.clearRect(-300,-270,600,550);
    c.lineCap = c.lineJoin = 'round';
    const v = Math.sin(Math.PI*t);
    star(c,-238,-131+v*8,1.22,ivory); star(c,226,104+v*5,1.15,red);
    star(c,252,71,.52,ink); star(c,-183,151,.55,ink);
    c.save(); c.translate(-128,-199-v*7); c.rotate(-.29+.17*v);
    shape(c,'M0 0 V-51 L25 -30 Q37 -15 25 -8 Q23 -21 11 -23 V3 Q6 23 -15 17 Q-29 9 -17 -1 Q-10 -6 0 0',blue,4); c.restore();
    c.save(); c.translate(138,-201+v*10); c.rotate(.22-.13*v);
    stroke(c,'M0 0 V-44 L52 -61 V-17',9);
    stroke(c,'M0 -32 l52 -17',6);
    oval(c,-9,1,14,10,ink); oval(c,43,-16,14,10,ink); c.restore();
    stroke(c,'M-195 101 l-38 27 M-182 117 l-22 31 M-207 83 l-37 10 M135 166 l26 25 M146 147 l32 14',6);
    actor(c,0,19,1.1,t);
  }
  draw(0);
}

const files: Record<string,string> = {
  slice: new URL('../assets/video/1A_chop_cucumber.mp4',import.meta.url).href,
  pepper: new URL('../assets/video/1B_pepper_steak.mp4',import.meta.url).href,
  bonk: new URL('../assets/video/1C_whack_mole.mp4',import.meta.url).href,
};

export class Stage {
  private clips = new Map<string,HTMLVideoElement>();
  private active?: HTMLVideoElement;
  private c: Ctx;
  private lastHit = -10;
  private target = {x: .59,y: .48,w: 0,h: 0};
  constructor(private canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!;
  }
  prepare(chart: Chart) {
    this.lastHit = -10;
    if (!chart.chapters.some(c=>c.action==='chop')) return;
    for (const [id,url] of Object.entries(files)) {
      if (this.clips.has(id)) continue;
      const v = document.createElement('video');
      v.playsInline = v.muted = true;
      v.preload = 'auto';
      v.src = url;
      this.clips.set(id,v);
    }
  }
  stop() { this.active?.pause(); this.active = undefined; }
  hit(note: Note,t: number) {
    this.lastHit = t;
    const r = this.target;
    return {x:r.x+((note.fx?.x??.5)-.5)*r.w, y:r.y+((note.fx?.y??.5)-.5)*r.h};
  }

  draw(chart: Chart, time: number, keyboard: boolean) {
    const t = Math.max(0,time);
    const canvas = this.canvas, c = this.c;
    const dpr = Math.min(devicePixelRatio,2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const narrow = w/h < 1.05;
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr);
    }
    c.setTransform(dpr,0,0,dpr,0,0);
    c.lineCap = c.lineJoin = 'round';
    const chapter = chapterAt(chart,t);
    const scene = chapter && sceneAt(chapter,t);
    const bg = scene ? [ivory,'#a5e8ff','#ffbfce',mint,yellow][(chart.chapters.indexOf(chapter!)+chapter!.scenes.indexOf(scene))%5] : yellow;
    c.fillStyle = bg; c.fillRect(0,0,w,h);
    const pulse = Math.exp(-9*(t%.5));
    const unit = Math.min(w/1060,h/670);
    const clip = scene && this.clips.get(scene.sfx);
    if (this.active !== clip) {
      this.stop();
      this.active = clip;
      if (clip) { clip.currentTime = t - scene!.start; void clip.play().catch(()=>{}); }
    }
    if (!chapter || !scene) {
      const segment = chart.segments.find(s=>s.start<=t&&s.end>t);
      const count = segment?.kind === 'count';
      const text = count ? ['1','2','3','GO!'][Math.floor((t-segment.start)*2)]
        : chapter ? chapter.name.toUpperCase()+'!' : segment?.text;
      const size = Math.min(w/630,h/770);
      const x = narrow ? w*.5 : w*.38;
      actor(c,x,h*(narrow?.41:.47),size,t-(chapter?.cardStart??0),chapter?.action);
      star(c,x-size*240,h*.31,(1+pulse*.2)*size,ivory);
      star(c,x+size*226,h*.61,size*.71,red);
      const tx = narrow ? w*.5 : w*.73, ty = narrow ? h*.71 : h*.45;
      c.fillStyle = ink; c.textAlign='center'; c.textBaseline='middle';
      c.font = 'italic 1000 '+ (count?116:68)*size*(1+pulse*.06)+'px Arial, Microsoft YaHei';
      c.fillText(text??'',tx,ty,w*(narrow?.91:.42));
      const caption = chapter ? chapter.zh : segment?.kind==='interlude' ? '放松双手，下一组马上开始' :
        segment?.kind==='intro' && segment.start===5 ? '先看四秒，再跟着做' :
        segment?.kind==='intro' && segment.start===9 ? '命中节拍，点亮旋律' :
        keyboard ? '音符进圈时按空格' : '双手和肩膀保持在画面内';
      c.font = 'bold '+ Math.max(15,20*size)+'px Microsoft YaHei';
      if (segment?.kind !== 'outro') c.fillText(caption,tx,ty+size*68,w*.72);
    } else {
      const x = narrow ? .5 : .61, y = narrow ? .52 : .48;
      const width = Math.min(w*(narrow?.91:.54),h*.94), height = width*9/16;
      this.target = {x,y,w:width/w,h:height/h};
      c.save(); c.translate(w*x,h*y);
      if (clip && !clip.error) {
        if (!clip.seeking && Math.abs(clip.currentTime-(t-scene.start)) > .065) clip.currentTime = t-scene.start;
        box(c,-width/2,-height/2,width,height,18,ink);
        c.clip();
        if (clip.readyState>=2) c.drawImage(clip,-width/2,-height/2,width,height);
      } else {
        const scale = narrow ? Math.min(w/405,h/730) : Math.min(w/815,h/640);
        c.scale(scale,scale);
        object(c,scene,t-scene.start,Math.min(1,Math.max(0,t-this.lastHit)/.48));
      }
      c.restore();
      actor(c,w*(narrow?.22:.21),h*(narrow?.245:.47),narrow?w/1150:unit*.69,t-chapter.cardStart,chapter.action);
      for (let i=0;i<8;i++) {
        const r = Math.max(4,7*unit);
        const on = Math.floor((t-scene.start)*2)===i;
        oval(c,w*x+(i-3.5)*r*3.8,h*.79,r*(on?1.38:1),r*(on?1.38:1),on?red:ink,0);
      }
    }
  }
}
