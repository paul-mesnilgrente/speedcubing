const AHEAD = 0.12;

/**
 * Regular clicks, timed by the sound card because timers of the page are not regular enough.
 * Must be called from a click or a key press, or browsers keep it silent.
 * `onBeat` gets the number of the beat, from 0, and the time it is heard on the page's clock.
 */
export function startMetronome(bpm: number, accents: number, onBeat: (beat: number, at: number) => void): () => void {
  const ctx = new AudioContext();
  void ctx.resume();
  const gap = 60 / bpm;
  let beat = 0;
  let next = ctx.currentTime + 0.1;
  const timeouts = new Set<ReturnType<typeof setTimeout>>();

  const schedule = () => {
    // After a long freeze of the page, carry on from now instead of catching up.
    if (next < ctx.currentTime - gap) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + AHEAD) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = beat < accents ? 1320 : 880;
      gain.gain.setValueAtTime(0.35, next);
      gain.gain.exponentialRampToValueAtTime(0.001, next + 0.05);
      osc.connect(gain).connect(ctx.destination);
      osc.start(next);
      osc.stop(next + 0.06);
      const n = beat++;
      const wait = (next - ctx.currentTime) * 1000;
      const at = performance.now() + wait;
      const id = setTimeout(() => {
        timeouts.delete(id);
        onBeat(n, at);
      }, wait);
      timeouts.add(id);
      next += gap;
    }
  };
  schedule();
  const interval = setInterval(schedule, 25);

  // Hands are on the cube, so nothing else keeps a phone awake.
  let lock: { release(): Promise<void> } | undefined;
  let stopped = false;
  void navigator.wakeLock?.request('screen').then((l) => (stopped ? void l.release() : (lock = l)), () => {});

  return () => {
    stopped = true;
    clearInterval(interval);
    timeouts.forEach(clearTimeout);
    void ctx.close();
    void lock?.release();
  };
}
