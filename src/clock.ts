/**
 * 歌曲时钟：把 performance.now() 时刻换算成视频（歌曲）里的秒数。
 * 视频自带音乐，所以直接用视频做主时钟。每一帧用 requestVideoFrameCallback
 * 拿到 "这一帧的媒体时间 ↔ 它被显示的时刻"，据此做线性换算，比读 currentTime 准。
 */
export class SongClock {
  private mediaTime = 0;
  private perfAt = 0;
  private rate = 1;
  private hasFrame = false;
  private stopped = false;

  constructor(private video: HTMLVideoElement) {
    const v = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: (now: number, m: { mediaTime: number; expectedDisplayTime: number }) => void) => number;
    };
    if (typeof v.requestVideoFrameCallback === 'function') {
      const loop = (_now: number, m: { mediaTime: number; expectedDisplayTime: number }) => {
        this.mediaTime = m.mediaTime;
        this.perfAt = m.expectedDisplayTime;
        this.rate = video.playbackRate;
        this.hasFrame = true;
        if (!this.stopped) v.requestVideoFrameCallback!(loop);
      };
      v.requestVideoFrameCallback(loop);
    }
    // 暂停、跳转后旧的帧信息作废，等下一帧回调再用
    const invalidate = () => { this.hasFrame = false; };
    video.addEventListener('pause', invalidate);
    video.addEventListener('seeking', invalidate);
    video.addEventListener('play', invalidate);
  }

  /** perfMs 时刻对应的歌曲秒数 */
  at(perfMs: number): number {
    if (!this.hasFrame || this.video.paused) return this.video.currentTime;
    return this.mediaTime + ((perfMs - this.perfAt) / 1000) * this.rate;
  }

  now(): number { return this.at(performance.now()); }

  stop() { this.stopped = true; }
}
