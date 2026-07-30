/**
 * The animation loop.
 *
 * Play and Step both go through the same `advance` callback, which is the one place that calls
 * `optimizer.step()`. Two code paths would eventually disagree about what "one iteration" means,
 * and the bug would only show up as the two buttons producing different runs.
 *
 * The loop paces itself in iterations per second rather than per frame, so the speed slider means
 * the same thing on a 60Hz and a 144Hz display.
 */

/** Never let one frame run away with the main thread, however far behind the clock we are. */
const MAX_STEPS_PER_FRAME = 20;

export interface AnimationLoop {
  readonly playing: boolean;
  play(): void;
  pause(): void;
  /** Advances exactly one iteration, whether playing or paused. */
  stepOnce(): void;
  setIterationsPerSecond(rate: number): void;
  dispose(): void;
}

export interface AnimationLoopConfig {
  /** Advances the optimizer one iteration. Returns false once the run is over. */
  advance(): boolean;
  /** Draws the current state. */
  draw(): void;
  /** Called whenever play/pause changes, so the controls can re-label themselves. */
  onPlayingChange?(playing: boolean): void;
  iterationsPerSecond: number;
}

export function createAnimationLoop(config: AnimationLoopConfig): AnimationLoop {
  let playing = false;
  let rate = config.iterationsPerSecond;
  let handle: number | null = null;
  /** null means "no previous frame to measure against". Not 0 — a timestamp can legitimately be 0. */
  let lastFrame: number | null = null;
  let owed = 0;

  const setPlaying = (next: boolean): void => {
    if (playing === next) {
      return;
    }
    playing = next;
    config.onPlayingChange?.(next);
  };

  const stop = (): void => {
    if (handle !== null) {
      cancelAnimationFrame(handle);
      handle = null;
    }
    owed = 0;
    lastFrame = null;
    setPlaying(false);
  };

  const frame = (now: number): void => {
    if (!playing) {
      return;
    }
    handle = requestAnimationFrame(frame);

    // The first frame after play has no previous timestamp to measure against.
    const elapsed = lastFrame === null ? 0 : (now - lastFrame) / 1000;
    lastFrame = now;
    owed += elapsed * rate;

    let taken = 0;
    let finished = false;

    while (owed >= 1 && taken < MAX_STEPS_PER_FRAME) {
      owed -= 1;
      taken += 1;
      if (!config.advance()) {
        finished = true;
        break;
      }
    }

    // If we hit the ceiling we are behind the clock — a backgrounded tab, a slow function. Drop
    // the backlog rather than sprinting to catch up, which would look like a glitch.
    if (taken >= MAX_STEPS_PER_FRAME) {
      owed = 0;
    }

    if (taken > 0) {
      config.draw();
    }

    if (finished) {
      stop();
    }
  };

  return {
    get playing(): boolean {
      return playing;
    },

    play(): void {
      if (playing) {
        return;
      }
      setPlaying(true);
      lastFrame = null;
      owed = 0;
      handle = requestAnimationFrame(frame);
    },

    pause(): void {
      stop();
    },

    stepOnce(): void {
      const alive = config.advance();
      config.draw();
      if (!alive) {
        stop();
      }
    },

    setIterationsPerSecond(next: number): void {
      rate = next > 0 ? next : 1;
    },

    dispose(): void {
      stop();
    },
  };
}
