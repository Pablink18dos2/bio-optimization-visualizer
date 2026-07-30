import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAnimationLoop } from "../../src/ui/loop";

/**
 * A hand-cranked `requestAnimationFrame`, so the loop's pacing can be tested without waiting on
 * a real clock. `tick(ms)` advances time and delivers exactly one frame.
 */
function fakeFrames() {
  let now = 0;
  let pending: FrameRequestCallback | null = null;
  let nextHandle = 1;

  globalThis.requestAnimationFrame = (callback: FrameRequestCallback): number => {
    pending = callback;
    return nextHandle++;
  };
  globalThis.cancelAnimationFrame = (): void => {
    pending = null;
  };

  return {
    tick(ms: number): void {
      now += ms;
      const callback = pending;
      pending = null;
      callback?.(now);
    },
    get scheduled(): boolean {
      return pending !== null;
    },
  };
}

interface Harness {
  advances: number;
  draws: number;
  playingChanges: boolean[];
}

const RATE = 10;

describe("createAnimationLoop", () => {
  let frames: ReturnType<typeof fakeFrames>;
  let harness: Harness;
  let stopAfter: number;
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancel = globalThis.cancelAnimationFrame;

  const build = () => {
    harness = { advances: 0, draws: 0, playingChanges: [] };
    return createAnimationLoop({
      advance: () => {
        harness.advances += 1;
        return harness.advances < stopAfter;
      },
      draw: () => {
        harness.draws += 1;
      },
      onPlayingChange: (playing) => harness.playingChanges.push(playing),
      iterationsPerSecond: RATE,
    });
  };

  beforeEach(() => {
    frames = fakeFrames();
    stopAfter = Number.POSITIVE_INFINITY;
  });

  afterEach(() => {
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancel;
  });

  it("starts paused and idle", () => {
    const loop = build();
    expect(loop.playing).toBe(false);
    expect(frames.scheduled).toBe(false);
    expect(harness.advances).toBe(0);
  });

  it("advances exactly one iteration per Step", () => {
    const loop = build();
    loop.stepOnce();
    expect(harness.advances).toBe(1);
    loop.stepOnce();
    expect(harness.advances).toBe(2);
  });

  it("draws after every Step, so the canvas cannot fall behind the state", () => {
    const loop = build();
    loop.stepOnce();
    expect(harness.draws).toBe(1);
  });

  it("steps without starting to play", () => {
    const loop = build();
    loop.stepOnce();
    expect(loop.playing).toBe(false);
    expect(frames.scheduled).toBe(false);
  });

  it("paces itself by the clock, not by the frame rate", () => {
    const loop = build();
    loop.play();

    // The first frame has no previous timestamp, so it establishes the baseline.
    frames.tick(0);
    expect(harness.advances).toBe(0);

    // At 10 iterations per second, one second is ten iterations however many frames it took.
    frames.tick(1000);
    expect(harness.advances).toBe(10);

    frames.tick(500);
    expect(harness.advances).toBe(15);
  });

  it("carries the remainder instead of dropping it", () => {
    const loop = build();
    loop.play();
    frames.tick(0);

    // Six measured 50ms frames at 10/s is 0.5 iterations each: three whole iterations, not zero.
    // Without the carry each frame would round its half down and nothing would ever move.
    for (let i = 0; i < 6; i += 1) {
      frames.tick(50);
    }
    expect(harness.advances).toBe(3);
  });

  it("draws once per frame, not once per iteration", () => {
    const loop = build();
    loop.play();
    frames.tick(0);
    frames.tick(1000);

    expect(harness.advances).toBe(10);
    expect(harness.draws).toBe(1);
  });

  it("refuses to run away with the main thread after a long stall", () => {
    const loop = build();
    loop.setIterationsPerSecond(1000);
    loop.play();
    frames.tick(0);

    // A backgrounded tab: ten seconds of debt at 1000/s would be 10000 iterations in one frame.
    frames.tick(10_000);
    expect(harness.advances).toBeLessThanOrEqual(20);

    // And the backlog is dropped rather than repaid over the following frames.
    const afterStall = harness.advances;
    frames.tick(16);
    expect(harness.advances - afterStall).toBeLessThanOrEqual(20);
  });

  it("stops on its own when the run finishes", () => {
    stopAfter = 4;
    const loop = build();
    loop.play();
    frames.tick(0);
    frames.tick(1000);

    expect(harness.advances).toBe(4);
    expect(loop.playing).toBe(false);
    expect(frames.scheduled).toBe(false);
  });

  it("does not keep stepping once the run has finished", () => {
    stopAfter = 1;
    const loop = build();
    loop.stepOnce();
    expect(harness.advances).toBe(1);
    expect(loop.playing).toBe(false);
  });

  it("pauses without advancing", () => {
    const loop = build();
    loop.play();
    frames.tick(0);
    frames.tick(1000);
    const advanced = harness.advances;

    loop.pause();
    frames.tick(1000);
    expect(harness.advances).toBe(advanced);
    expect(loop.playing).toBe(false);
  });

  it("reports play and pause once each, so the button label cannot desync", () => {
    const loop = build();
    loop.play();
    loop.play();
    loop.pause();
    loop.pause();
    expect(harness.playingChanges).toEqual([true, false]);
  });

  it("resumes cleanly after a pause", () => {
    const loop = build();
    loop.play();
    frames.tick(0);
    frames.tick(1000);
    loop.pause();

    loop.play();
    frames.tick(0);
    frames.tick(1000);
    expect(harness.advances).toBe(20);
  });

  it("takes a new speed while playing", () => {
    const loop = build();
    loop.play();
    frames.tick(0);
    loop.setIterationsPerSecond(20);
    frames.tick(1000);
    expect(harness.advances).toBe(20);
  });

  it("never accepts a speed of zero, which would stall the run silently", () => {
    const loop = build();
    loop.setIterationsPerSecond(0);
    loop.play();
    frames.tick(0);
    frames.tick(1000);
    expect(harness.advances).toBeGreaterThan(0);
  });
});
