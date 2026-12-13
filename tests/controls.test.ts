import { describe, expect, it, vi } from 'vitest';
import { RATES, handlePlaybackKey, nextRate, type PlaybackTarget } from '../src/ui/controls';

function makePlayer(overrides: Partial<PlaybackTarget> = {}) {
  const el: PlaybackTarget = {
    paused: true,
    currentTime: 50,
    duration: 100,
    playbackRate: 1,
    play: vi.fn(() => { el.paused = false; }),
    pause: vi.fn(() => { el.paused = true; }),
    ...overrides,
  };
  return el;
}

function makeEvent(key: string, overrides: Record<string, unknown> = {}) {
  return {
    key,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    defaultPrevented: false,
    target: null,
    preventDefault: vi.fn(),
    ...overrides,
  };
}

describe('nextRate', () => {
  it('steps up and down through RATES', () => {
    expect(nextRate(1, 1)).toBe(1.25);
    expect(nextRate(1, -1)).toBe(0.75);
    expect(nextRate(1.5, 1)).toBe(1.75);
    expect(nextRate(1.5, -1)).toBe(1.25);
  });

  it('clamps at both ends', () => {
    expect(nextRate(RATES[0], -1)).toBe(RATES[0]);
    expect(nextRate(RATES[RATES.length - 1], 1)).toBe(RATES[RATES.length - 1]);
  });

  it('handles non-standard current rates gracefully', () => {
    expect(nextRate(1.1, 1)).toBe(1.5);
    expect(nextRate(1.1, -1)).toBe(1);
    expect(nextRate(3, -1)).toBe(1.75);
    expect(nextRate(0.5, 1)).toBe(1);
  });
});

describe('handlePlaybackKey', () => {
  it('toggles play/pause on Space', () => {
    const el = makePlayer({ paused: true });
    const e1 = makeEvent(' ');
    expect(handlePlaybackKey(e1, el)).toBe(true);
    expect(e1.preventDefault).toHaveBeenCalledTimes(1);
    expect(el.play).toHaveBeenCalledTimes(1);
    expect(el.paused).toBe(false);

    const e2 = makeEvent(' ');
    expect(handlePlaybackKey(e2, el)).toBe(true);
    expect(el.pause).toHaveBeenCalledTimes(1);
    expect(el.paused).toBe(true);
  });

  it('seeks ±5s on arrows and -15s/+30s with Shift, clamped to [0, duration]', () => {
    const el = makePlayer({ currentTime: 50, duration: 100 });
    expect(handlePlaybackKey(makeEvent('ArrowLeft'), el)).toBe(true);
    expect(el.currentTime).toBe(45);
    expect(handlePlaybackKey(makeEvent('ArrowRight'), el)).toBe(true);
    expect(el.currentTime).toBe(50);
    expect(handlePlaybackKey(makeEvent('ArrowLeft', { shiftKey: true }), el)).toBe(true);
    expect(el.currentTime).toBe(35);
    expect(handlePlaybackKey(makeEvent('ArrowRight', { shiftKey: true }), el)).toBe(true);
    expect(el.currentTime).toBe(65);

    el.currentTime = 3;
    handlePlaybackKey(makeEvent('ArrowLeft'), el);
    expect(el.currentTime).toBe(0);

    el.currentTime = 95;
    handlePlaybackKey(makeEvent('ArrowRight', { shiftKey: true }), el);
    expect(el.currentTime).toBe(100);
  });

  it('adjusts playback rate on [ and ]', () => {
    const el = makePlayer({ playbackRate: 1 });
    expect(handlePlaybackKey(makeEvent(']'), el)).toBe(true);
    expect(el.playbackRate).toBe(1.25);
    expect(handlePlaybackKey(makeEvent('['), el)).toBe(true);
    expect(el.playbackRate).toBe(1);
  });

  it('ignores modifier keys, defaultPrevented, and unrelated keys', () => {
    const el = makePlayer();
    expect(handlePlaybackKey(makeEvent(' ', { ctrlKey: true }), el)).toBe(false);
    expect(handlePlaybackKey(makeEvent(' ', { metaKey: true }), el)).toBe(false);
    expect(handlePlaybackKey(makeEvent(' ', { altKey: true }), el)).toBe(false);
    expect(handlePlaybackKey(makeEvent(' ', { defaultPrevented: true }), el)).toBe(false);
    expect(handlePlaybackKey(makeEvent('a'), el)).toBe(false);
    expect(el.play).not.toHaveBeenCalled();
  });
});
