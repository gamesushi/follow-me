import { describe, expect, it } from 'vitest';
import { chapterAt, sceneAt, makeSet, lengthOf, moves } from '../src/setlist';
import { Judge } from '../src/judge';
import { matches } from '../src/actions';
import { SFX_IDS } from '../src/sfx';
import type { MotionEvent } from '../src/types';

const event: MotionEvent = { t:0, hand:'R', axis:'y', dir:1, travel:1, pos:{x:0,y:0}, handsDist:2 };

describe('乱序谱面', () => {
  it('动作与场景都洗牌，不重不漏，不修改原始配置', () => {
    const a = makeSet('full',()=>0);
    const b = makeSet('full',()=>.999);
    expect(b.chapters.map(c=>c.action)).toEqual(moves.map(m=>m[0]));
    expect(a.chapters.map(c=>c.action)).not.toEqual(b.chapters.map(c=>c.action));
    for (const c of a.chapters) {
      const clips = moves.find(m=>m[0]===c.action)![3].map(([name])=>name);
      const scenes = c.scenes.map(s=>s.desc);
      expect(scenes).not.toEqual(clips);
      expect(new Set(scenes)).toEqual(new Set(clips));
    }
  });
  it('十段、30 个不同场景，3 次间奏，132 次判定都在各自的场景里', () => {
    const set = makeSet('full');
    expect(lengthOf(set)).toBe(210);
    expect(set.chapters.map(c=>c.cardStart)).toEqual([17,33,49,73,89,105,129,145,161,185]);
    expect(new Set(set.chapters.flatMap(c=>c.scenes.map(s=>s.desc))).size).toBe(30);
    expect(set.notes).toHaveLength(132);
    for (const note of set.notes) {
      const chapter=chapterAt(set,note.t)!;
      const scene=sceneAt(chapter,note.t);
      expect(note.action).toBe(chapter.action);
      expect(note.sfx).toBe(scene.sfx);
      expect(SFX_IDS).toContain(note.sfx);
      expect(note.t*2).toBe(Math.floor(note.t*2));
      if (note.action!=='tap') expect(note.t%1).toBe(.5);
    }
    for(const chapter of set.chapters) {
      expect(sceneAt(chapter,chapter.playStart-.001)).toBeUndefined();
      expect(sceneAt(chapter,chapter.playStart)).toBe(chapter.scenes[0]);
    }
    const judge = new Judge(set.notes);
    for (const note of set.notes) {
      judge.sweep(note.t);
      judge.hit(note.t,{...event,synthetic:true});
    }
    expect(judge.score).toBe(13200);
    expect(judge.maxCombo).toBe(132);
  });
  it('短局和练习都先倒数再示范', () => {
    const quick = makeSet('quick');
    expect(lengthOf(quick)).toBe(56);
    expect(new Set(quick.chapters.map(c=>c.action)).size).toBe(3);
    for(const [action] of moves) {
      const one=makeSet(action);
      expect(lengthOf(one)).toBe(24);
      expect(one.chapters[0].action).toBe(action);
      expect(one.notes[0].t).toBe(action==='tap'?8:8.5);
      expect(one.notes.at(-1)!.t).toBe(19.5);
    }
  });
});

describe('体感方向', () => {
  it('交替敲击不能连用一只手', () => {
    const judge = new Judge(makeSet('tap').notes);
    expect(judge.hit(8,event)).toBeNull();
    expect(judge.hit(8,{...event,hand:'L'})?.index).toBe(0);
    expect(judge.hit(8.5,event)?.index).toBe(1);
    expect(judge.hit(9,event)).toBeNull();
  });
  it('区分拍手、展开、交叉、上举和侧出拳', () => {
    expect(matches('clap',{...event,axis:'d',dir:-1,handsDist:.25})).toBe(true);
    expect(matches('clap',{...event,axis:'d',dir:-1,handsDist:1})).toBe(false);
    expect(matches('open',{...event,axis:'d'})).toBe(true);
    expect(matches('cross',{...event,axis:'x',pos:{x:.4,y:0}})).toBe(true);
    expect(matches('cross',{...event,axis:'x',pos:{x:-.4,y:0}})).toBe(false);
    expect(matches('lift',{...event,dir:-1,pos:{x:0,y:-1}})).toBe(true);
    expect(matches('punch',{...event,axis:'r',pos:{x:-1.6,y:0}})).toBe(true);
    for (const action of ['clap','open','cross','lift','punch'] as const) expect(matches(action,event)).toBe(false);
  });
});
