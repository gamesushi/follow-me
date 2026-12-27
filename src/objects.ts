import { box, oval, stroke, shape, red, mint, blue, yellow, ivory, ink, type Ctx } from './actor';
import type { Scene } from './types';

// 道具按音乐时间做预备动作。击中的弹性变形、彩色放射线只由真实输入触发。
export function object(c: Ctx, scene: Scene, t: number, hit: number) {
  const phase = t % 1;
  const press = Math.pow(Math.sin(Math.PI*phase), 6);
  const side = Math.sin(Math.PI*t);
  const bounce = Math.sin(Math.PI*hit) * Math.exp(-3*hit);
  const p = (x: number,y: number,w: number,h: number,color: string,r=10) => box(c,x,y,w,h,r,color);
  const dot = (x: number,y: number,r: number,color=ink) => oval(c,x,y,r,r,color,0);
  function pair(fn: (s:number)=>void) {
    for (const s of [-1,1]) { c.save(); c.scale(s,1); fn(s); c.restore(); }
  }
  function rays(x: number,y: number) {
    if (hit >= 1) return;
    c.save(); c.translate(x,y); c.globalAlpha = 1-hit;
    for (let i=0;i<12;i++){
      c.rotate(Math.PI/6);
      stroke(c,`M0 ${115+hit*45} v${28*(1-hit)}`,7,i%2 ? red : ink);
    }
    c.restore();
  }
  c.save(); c.lineJoin = c.lineCap = 'round';
  rays(0,0);
  c.scale(1+.15*bounce,1-.23*bounce);
  const y = 44-press*100;
  switch(scene.desc) {
    case '打板开机':
      p(-115,-17,230,112,ink);
      stroke(c,'M-96 37 H96 M-96 65 H96 M0 37 V90 M-96 12 H28',3,ivory);
      dot(83,10,10,red);
      c.translate(-113,-16); c.rotate(-.5*(1-press));
      p(0,-34,228,34,ivory,3);
      for(let i=0;i<5;i++) stroke(c,`M${16+i*43} -6 l20 -24`,12);
      break;
    case '合上汉堡':
      p(-111,49,222,52,'#ffab4f',28); p(-115,24,230,42,'#a85433',22);
      shape(c,'M-108 31 L-56 55 L35 28 L79 43 L109 20 H-108Z',yellow);
      for(let i=-2;i<=2;i++) oval(c,i*45,12,31,15,mint);
      c.translate(0,-81*(1-press));
      shape(c,'M-114 0 C-113 -109 113 -109 114 0Z','#ffad48');
      for (let i=-2;i<=2;i++) oval(c,i*32,-55+6*i*i,6,3,ivory,0);
      break;
    case '敲铜镲':
      pair(()=>{ c.translate(31+83*(1-press),0); c.rotate((1-press)*.2);
        p(0,-20,94,40,red,20); oval(c,16,0,34,49,yellow); oval(c,-14,0,15,111,yellow); });
      break;
    case '火箭升空':
      c.translate(0,y);
      shape(c,'M-16 51 Q-41 73 0 117 Q39 72 16 51',red);
      shape(c,'M-29 -8 L-64 50 L-64 77 L0 40 L64 77 L64 50 L29 -8Z',blue);
      shape(c,'M-32 54 Q-51 -47 0 -106 Q51 -47 32 54Z',ivory);
      shape(c,'M-24 -65 Q-16 -92 0 -106 Q16 -92 24 -65Z',red);
      oval(c,0,-18,22,22,blue); dot(-7,-24,6,ivory);
      break;
    case '面包出炉':
      c.translate(0,Math.min(0,y*1.6));
      p(-61,-29,122,105,'#f49e41',18); oval(c,0,-26,70,32,'#f49e41');
      p(-48,-33,96,84,'#ffe39a',19); dot(-20,-14,5); dot(20,-14,5);
      stroke(c,'M-10 0 q10 10 20 0'); c.translate(0,-Math.min(0,y*1.6));
      p(-117,-1,234,114,red,32); p(-92,94,184,23,ink);
      stroke(c,'M-85 23 h112',6,ivory); oval(c,73,57,23,23,yellow);
      break;
    case '放飞气球':
      c.translate(0,y-26);
      stroke(c,'M0 36 C-66 97 66 90 0 156',4);
      shape(c,'M0 39 L-12 57 H12 Z',red);
      oval(c,0,-32,68,80,red); stroke(c,'M-47 -33 q0 -36 27 -51',12,ivory);
      break;
    case '搓唱片':
      p(-152,-117,304,234,blue,24); oval(c,-19,0,99,99,ink);
      c.save(); c.translate(-19,0); c.rotate(side*1.45); oval(c,0,0,43,43,red);
      dot(0,0,7,ivory); stroke(c,'M-40 -49 l-18 -21 M-53 -36 l-24 -15',9,ivory); c.restore();
      stroke(c,'M118 -73 V24 L65 58',13,ivory); oval(c,118,-73,18,18,yellow);
      break;
    case '打冰球':
      p(-178,-94,356,188,ivory,90); stroke(c,'M0 -90 V90',6,red);
      oval(c,0,0,58,58,'#a5e8ff');
      pair(()=>{oval(c,137,0,32,32,red); oval(c,137,-9,18,18,red);});
      oval(c,82*side,0,21,21,ink); stroke(c,`M${82*side-11} -9 h11`,4,ivory);
      break;
    case '移动滑块':
      p(-168,-81,336,162,blue,25);
      for(let j=-6;j<=6;j++) stroke(c,`M${j*22} -51 v${j%2 ? 10 : 19}`,4,ivory);
      p(-135,5,270,13,ink); p(side*111-22,-21,44,67,yellow);
      stroke(c,`M${side*111-13} 12 h26`); break;
    case '电梯开门':
    case '拉开幕布':
    case '拉手风琴': {
      const fold = scene.desc==='拉手风琴', curtain=scene.desc==='拉开幕布';
      const width = 35+press*78;
      if (fold) {
        for(let i=-5;i<=5;i++) p(width*i/5-9,-80,18,160,ivory,4);
        pair(s=>{ p(width-9,-98,56,196,red);
          for(let i=-3;i<=3;i++) if(s===1) dot(width+18,i*21,6,ivory);
          else p(width+9,i*23-11,38,21,ivory,3);
        });
      } else {
        p(-143,-112,286,224,ink);
        oval(c,0,0,57,57,yellow); dot(-18,-10,6); dot(18,-10,6); stroke(c,'M-25 11 Q0 41 25 11',6);
        pair(()=>{const gap=press*94; p(gap,-110,143-gap,220,curtain?red:'#99bbff',6);
          if(curtain) for(let j=1;j<4;j++) stroke(c,`M${gap+(143-gap)*j/4} -96 v187`,4,'#a63224');
          else stroke(c,`M${gap+18} -28 v56`,6,ivory);
        });
        if(curtain) p(-157,-129,314,42,red,18);
        else {p(-52,-144,104,31,ink); shape(c,'M-13 -119 l13 -17 l13 17Z',mint,0);}
      }
      break;
    }
    case '摇摆节拍器':
      shape(c,'M-90 106 L-34 -110 H34 L90 106Z',red);
      p(-17,-86,34,145,ivory);
      c.translate(0,72); c.rotate(.72*side); stroke(c,'M0 0 V-197',10);
      p(-20,-139,40,26,yellow); oval(c,0,0,14,14,ink); break;
    case '挥动指挥棒':
      for(let i=-2;i<=2;i++) stroke(c,`M-154 ${i*22} H154`,3);
      for(const i of [-1,1]) {oval(c,i*90,22*i,20,13,ink);stroke(c,`M${i*90+17} ${22*i} v-67`,8);}
      c.translate(0,105); c.rotate(side*.79); p(-7,-227,14,187,ivory); p(-16,-61,32,80,red); break;
    case '摇铃铛':
      c.translate(0,-73); c.rotate(-side*.72); oval(c,0,0,20,20,red);
      oval(c,side*32,143,20,20,ink);
      shape(c,'M-91 132 Q-54 105 -55 71 C-55 -11 55 -11 55 71 Q54 105 91 132Z',yellow);
      p(-96,125,192,22,red); stroke(c,'M-31 75 q0 -26 16 -32',9,ivory); break;
    case '摇沙锤':
      pair(s=>{ c.translate(79,side*40*s); c.rotate(.35); p(-13,0,26,105,yellow);
        oval(c,0,-44,53,69,red); stroke(c,'M-48 -44 l18 13 19 -23 19 23 19 -23 21 12',8,ivory); }); break;
    case '摇汽水':
      c.translate(0,side*43); c.rotate(.28*side); p(-59,-90,118,180,red,19);
      for(const s of [-1,1]) p(-55,s*87-6,110,12,ivory);
      shape(c,'M9 -60 L-35 11 H-5 L-15 58 L35 -13 H7Z',yellow); break;
    case '掷骰子':
      c.translate(0,side*41); c.rotate(t*Math.PI); p(-76,-76,152,152,ivory,26);
      for(const i of [-42,42]) for(const j of [-42,42]) dot(i,j,13);
      dot(0,0,15,red); break;
    case '弹琴键':
    case '踩踏板':
    case '打字机': {
      const keys = scene.desc === '弹琴键', pedal = scene.desc === '踩踏板';
      p(-162,-79,324,177,pedal?blue:red,20);
      const n = keys ? 6 : pedal ? 2 : 4;
      for(let i=0;i<n;i++){
        const active = i === Math.floor((t+.24)*2)%2 + (keys ? 2 : pedal ? 0 : 1);
        const dep = active ? Math.pow(Math.cos(t*Math.PI*2),4) : 0;
        const x = (i+.5-n/2)*282/n, h = keys?133:96, w=282/n-6;
        p(x-w/2,-h/2+11,w,h,ink);
        p(x-w/2,-h/2-7+dep*17,w,h,active?yellow:ivory);
        if(!keys) for(let k=-1;k<=1;k++) stroke(c,`M${x-w*.24} ${k*13+dep*17} h${w*.48}`,4);
      }
      if(keys) for (const i of [-2,-1,1,2]) p(47*i-11,-77,22,77,ink,4);
      if(!keys && !pedal) {p(-117,-143,234,64,ivory,2);stroke(c,'M-80 -116 h123 M-80 -99 h85');}
      break;
    }
    case '拳击沙袋':
      c.translate(0,-151); c.rotate(-press*.53);
      stroke(c,'M-50 87 L0 0 L50 87',8); p(-66,61,132,202,red,36);
      p(-66,119,132,70,ink); stroke(c,'M-20 154 h40 M0 134 v40',9,ivory); break;
    case '打飞棒球':
      c.translate(-87+179*press,28-69*press); c.rotate(t*5);
      oval(c,0,0,76,76,ivory); pair(()=>{ stroke(c,'M48 -55 Q8 0 48 55',5,red);
        for(let i=-2;i<=2;i++) stroke(c,`M${21+i*i*3} ${i*18} l15 -3`,4,red); }); break;
    case '推倒砖墙':
      for(let i=0;i<4;i++) for(let j=0;j<3;j++){
        c.save(); c.translate(-99+j*92+i%2*35+press*(3-i)*23, i*52-76+press*15*j);
        c.rotate((j-1)*press*.32); p(-45,-24,90,48,red,4); c.restore();
      } break;
    case '剪彩':
    case '击剑':
    case '交叉鼓槌':
      if(scene.desc==='剪彩') p(-171,-55,342,41,red,0);
      pair(s=>{
        c.translate(76,96); c.rotate(.19-.97*press);
        if(scene.desc==='交叉鼓槌') {p(-9,-251,18,259,s===1?red:blue); oval(c,0,-244,24,26,ivory);}
        else { shape(c,'M-12 -42 V-215 L0 -260 L12 -215 V-42Z',ivory);
          if(scene.desc==='剪彩') oval(c,0,-22,22,38,red);
          else {p(-11,-58,22,66,ink);p(-42,-72,84,19,yellow);}
        }
      }); break;
  }
  c.restore();
}
