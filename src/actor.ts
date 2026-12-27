import type { ActionId } from './types';

export const ink = '#171719', ivory = '#fffae9', red = '#ff532c', blue = '#345aff', yellow = '#ffdb3c', mint = '#6ee3bb';
export type Ctx = CanvasRenderingContext2D;

export function paint(c: Ctx, color: string, border = 5) {
  c.fillStyle = color;
  c.fill();
  if (border) { c.lineWidth = border; c.strokeStyle = ink; c.stroke(); }
}
export function oval(c: Ctx,x: number,y: number,w: number,h: number,color: string,b = 5) {
  c.beginPath(); c.ellipse(x,y,w,h,0,0,Math.PI*2); paint(c,color,b);
}
export function box(c: Ctx,x: number,y: number,w: number,h: number,r: number,color: string,b = 5) {
  c.beginPath(); c.roundRect(x,y,w,h,r); paint(c,color,b);
}
export function stroke(c: Ctx,d: string,width = 5,color = ink) {
  c.lineWidth = width; c.strokeStyle = color; c.stroke(new Path2D(d));
}
export function shape(c: Ctx,d: string,color: string,b = 5) {
  const path = new Path2D(d);
  c.fillStyle = color; c.fill(path);
  if (b) stroke(c,d,b);
}
function glove(c: Ctx,up: boolean) {
  box(c,-20,-4,40,17,7,ivory,4);
  shape(c,'M-15 -4 Q-29 -15 -27 -27 Q-25 -38 -17 -30 L-14 -26 L-19 -47 Q-19 -59 -9 -54 L-3 -37 L-3 -59 Q1 -69 8 -60 L9 -37 L15 -52 Q24 -58 25 -47 L21 -29 Q30 -38 33 -30 Q36 -20 16 -4 Z',ivory,4);
  stroke(c,'M-14 -26 Q0 -27 3 -14 M-4 -25 L9 -28',3);
  if (up) stroke(c,'M-32 -51 l-9 -9 M-18 -66 l-4 -12 M-43 -33 l-11 -2',4);
}
function sneaker(c: Ctx) {
  box(c,-15,-24,30,34,7,ivory,4);
  stroke(c,'M-13 -15 H13',5,blue);
  shape(c,'M-24 17 Q-26 -11 -12 -7 Q2 0 14 -10 Q25 -18 32 -8 Q37 -2 51 0 Q69 1 70 21 Z',red);
  shape(c,'M-24 14 Q10 20 66 12 Q75 12 71 26 Q55 34 -22 28 Q-28 24 -24 14 Z',ivory,4);
  stroke(c,'M26 -6 l-7 10 M37 -2 l-6 9',4,ivory);
}
type Pair = [number, number];
const mix = (a: number, b: number, f: number) => a + (b - a) * f;
const smooth = (t: number) => { const u = Math.min(1,Math.max(0,t)); return u*u*(3-2*u); };

// 人物局部坐标。每秒的前半秒蓄力，后半秒落点并回弹。
export function actor(c: Ctx,x: number,y: number,size: number,time: number,action?: ActionId) {
  c.save(); c.translate(x,y); c.scale(size,size); c.lineCap = c.lineJoin = 'round';
  const f = ((time%1)+1)%1;
  const u = smooth((f-.22)/.28) - smooth((f-.63)/.34);

  const travel = Math.cos(Math.PI * (time - .5));
  const hop = Math.cos(4*Math.PI*time);
  const bob = hop*5;
  oval(c,0,166,127,11,ink,0);
  for (const s of [-1,1]) {
    c.save(); c.scale(s,1);
    const lift = action ? 0 : 24*Math.max(0,s*travel);
    stroke(c,`M30 ${49+bob} Q${22+10*hop} 96 64 ${133-lift}`,23);
    c.translate(64,135-lift); c.rotate(-lift*.014);
    sneaker(c); c.restore();
  }
  c.translate(0,bob);
  c.save(); c.rotate(action ? .055*travel : -.13 + .07*travel);
  stroke(c,'M-113 -35 C-116 -204 116 -204 113 -35',19);
  stroke(c,'M-113 -35 C-116 -204 116 -204 113 -35',9,red);
  oval(c,0,-31,108,108,ink);
  for (let i = 0; i < 5; i++) {
    c.beginPath(); c.arc(0,-31,71+i*7,0,Math.PI*2);
    c.strokeStyle = '#414143'; c.lineWidth = 1.5; c.stroke();
  }
  for (const s of [-1,1]) {
    c.save(); c.scale(s,1);
    box(c,98,-68,33,72,14,red);
    box(c,116,-55,21,46,10,ivory,4);
    shape(c,'M48 -73 L76 -103 L88 -86 L58 -65 Z','#666666',0);
    stroke(c,'M62 -59 L92 -78',3,'#909090');
    c.restore();
  }
  oval(c,0,-31,65,65,yellow,4);
  for (const s of [-1,1]) {
    oval(c,20*s,-47,7,Math.floor(time*2)%11 === 9 ? 2 : 16,ink,0);
    oval(c,41*s,-24,9,5,red,0);
  }
  shape(c,'M-32 -19 Q0 -9 32 -19 Q27 11 0 12 Q-24 11 -32 -19',ink,4);
  shape(c,'M-16 2 Q0 -10 16 2 Q0 15 -16 2',red,0);
  c.restore();
  for (const s of [-1,1]) {
    c.save(); c.scale(s,1);
    let hand: Pair = [129,75], bend: Pair = [162,43], angle = 2.7;
    if (!action) {
      hand = s === -1 ? [174,-37+travel*13] : [182,-110-travel*12];
      bend = s === -1 ? [155,70] : [186,22]; angle = s === -1 ? .65 : .21;
    } else if (['clap','open','cross'].includes(action)) {
      const v = action === 'open' ? 1-u : u;
      hand = [mix(193,action === 'cross' ? -52 : 20,v),mix(22,59,v)];
      bend = [150,102]; angle = mix(.92,action === 'cross' ? -.94 : -.24,v);
    } else if (action === 'tap' || s === 1) {
      const drop = action === 'tap' ? smooth((1-s*Math.cos(time*2*Math.PI)) / 2) : u;
      hand = [165,mix(-92,84,drop)]; angle = .25+drop*1.4;
      if (action === 'lift') { hand = [171,mix(90,-134,u)]; angle = .18; }
      if (action === 'shake') { hand = [173,travel*83]; angle = .65; }
      if (action === 'wave') { hand = [140+travel*62,-115]; angle = travel*.88; bend = [162,11]; }
      if (action === 'flick') { hand = [72+travel*108,64]; angle = travel*1.18; bend = [132,106]; }
      if (action === 'punch') { hand = [98+u*124,31-u*37]; bend = [135,103*(1-u)]; angle = 1.57; }
    }
    const d = `M80 15 Q${bend.join(' ')} ${hand.join(' ')}`;
    stroke(c,d,23); stroke(c,d,11,blue);
    c.translate(...hand); c.rotate(angle); glove(c,!action && s === 1);
    c.restore();
  }
  c.restore();
}
