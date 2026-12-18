// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as Sfx from "./sfx.js";
import { allowed, DEFAULT_SFX_PREFS, parsePrefs, volumeGain } from "./sfx.js";
import { LEVELS, SOUNDS, type SfxLevel, type SfxName } from "./sounds.js";
import { render, type Theme } from "./synth.js";
import { SFX_THEME_NAMES, SFX_THEMES, type SfxThemeName } from "./themes/index.js";

const RATE = 48_000;
const NAMES = Object.keys(SOUNDS) as SfxName[];
/** What both ears get together, and a laptop with its speakers side by side plays. */
function mixDown(channels: readonly Float32Array[]): Float32Array {
  return channels[0]!.map((_, i) => channels.reduce((sum, c) => sum + c[i]!, 0) / channels.length);
}
const peakOf = (samples: Float32Array) => samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const dB = (x: number) => 20 * Math.log10(x);

/** RMS of the loudest 100 ms (or of the whole sound when it is shorter), in dBFS at the default volume. */
function loudest(samples: Float32Array): number {
  const size = Math.min(samples.length, RATE / 10);
  let best = 0;
  for (let from = 0; from + size <= samples.length; from += RATE / 200) {
    let sum = 0;
    for (let i = from; i < from + size; i++) sum += samples[i]! ** 2;
    best = Math.max(best, sum / size);
  }
  return dB(Math.sqrt(best) * volumeGain(DEFAULT_SFX_PREFS.volume));
}

/** What is left above 1 kHz (second-order high-pass): roughly what a laptop speaker plays and voices do not cover. */
function above1k(samples: Float32Array): Float32Array {
  const w = (2 * Math.PI * 1000) / RATE;
  const alpha = Math.sin(w) / Math.SQRT2;
  const cos = Math.cos(w);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return samples.map((x) => {
    const y = (((1 + cos) / 2) * (x - 2 * x1 + x2) + 2 * cos * y1 - (1 - alpha) * y2) / (1 + alpha);
    [x2, x1, y2, y1] = [x1, x, y1, y];
    return y;
  });
}

describe("sfx preferences", () => {
  it("falls back to defaults for missing, broken or partial storage", () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_SFX_PREFS);
    expect(parsePrefs("{nope")).toEqual(DEFAULT_SFX_PREFS);
    const p = parsePrefs(JSON.stringify({ volume: 9, categories: { voice: false } }));
    expect(p.volume).toBe(1);
    expect(p.categories).toEqual({ ...DEFAULT_SFX_PREFS.categories, voice: false });
  });

  it("starts with the felt theme, keeps a chosen one and replaces an unknown one", () => {
    expect(DEFAULT_SFX_PREFS.theme).toBe("felt");
    // Saved before themes existed.
    expect(parsePrefs(JSON.stringify({ enabled: true, volume: 0.3 }))).toMatchObject({
      theme: "felt",
      volume: 0.3,
    });
    for (const theme of SFX_THEME_NAMES) expect(parsePrefs(JSON.stringify({ theme })).theme).toBe(theme);
    for (const theme of ["nope", "toString", 7]) {
      expect(parsePrefs(JSON.stringify({ theme })).theme).toBe("felt");
    }
  });

  it("honours the master switch, volume and categories", () => {
    expect(allowed("message", DEFAULT_SFX_PREFS)).toBe(true);
    expect(allowed("message", { ...DEFAULT_SFX_PREFS, enabled: false })).toBe(false);
    expect(allowed("message", { ...DEFAULT_SFX_PREFS, volume: 0 })).toBe(false);
    const noVoice = { ...DEFAULT_SFX_PREFS, categories: { ...DEFAULT_SFX_PREFS.categories, voice: false } };
    expect(allowed("peerJoin", noVoice)).toBe(false);
    expect(allowed("muteOn", noVoice)).toBe(true);
  });
});

describe.each(SFX_THEME_NAMES)("the %s theme", (themeName: SfxThemeName) => {
  const theme: Theme = SFX_THEMES[themeName];
  const { trim = 1 } = theme;
  const rendered = new Map<SfxName, Float32Array[]>();
  const channelsOf = (name: SfxName) => {
    if (!rendered.has(name)) rendered.set(name, render(theme, name, RATE));
    return rendered.get(name)!;
  };
  const mono = (name: SfxName) => mixDown(channelsOf(name));

  it.each(NAMES)("%s is loud enough to notice next to a voice, and not too long", (name) => {
    const samples = mono(name);
    // A normal voice in a call is around -23 dBFS. The sounds up to 2.1 measured -40 to -45 here.
    expect(loudest(samples)).toBeGreaterThan(-30);
    // The classic theme is plain tones, so it has little up there by nature.
    if (themeName !== "classic") expect(loudest(above1k(samples))).toBeGreaterThan(-36);
    // Including the room fading away. The answer to the person's own click must stay crisp.
    expect(samples.length / RATE).toBeLessThan(SOUNDS[name].category === "controls" ? 1 : 2.3);
  });

  it.each(NAMES)("%s peaks at its level and starts and ends without a click", (name) => {
    const channels = channelsOf(name);
    expect(Math.max(...channels.map(peakOf))).toBeCloseTo(LEVELS[SOUNDS[name].level] * trim, 5);
    for (const samples of channels) {
      expect(Math.abs(samples[0]!)).toBeLessThan(0.001);
      expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.001);
    }
  });

  it.each(NAMES)("%s loses next to nothing on a single speaker", (name) => {
    const energy = (x: Float32Array) => x.reduce((sum, v) => sum + v * v, 0);
    const channels = channelsOf(name);
    const each = channels.reduce((sum, c) => sum + energy(c), 0) / channels.length;
    expect(energy(mono(name)) / each).toBeGreaterThan(0.8);
  });

  // A beeper does not: that is the joke.
  it.skipIf(themeName === "fryer").each(NAMES)("%s dies away instead of holding a tone", (name) => {
    const samples = mono(name);
    const last = theme.sounds[name].notes.at(-1)!;
    const rms = (from: number, to: number) => {
      const part = samples.slice(Math.round(from * RATE), Math.round(to * RATE));
      return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length);
    };
    const third = last.dur / 3;
    expect(rms(last.at + 2 * third, last.at + last.dur)).toBeLessThan(rms(last.at, last.at + third) / 2);
  });

  it("is the same on every play, and stays in range at the low rate of a headset in call mode", () => {
    for (const name of NAMES) {
      const low = render(theme, name, 16_000);
      expect(low).toEqual(render(theme, name, 16_000));
      expect(Math.max(...low.map(peakOf)), name).toBeCloseTo(LEVELS[SOUNDS[name].level] * trim, 5);
    }
  });

  it("gives every sound its own melody, and a mention more weight than a message", () => {
    const tunes = NAMES.map((x) => theme.sounds[x].notes.map((y) => y.f).join(" "));
    expect(new Set(tunes).size).toBe(NAMES.length);
    expect(loudest(mono("mention"))).toBeGreaterThan(loudest(mono("message")) + 1.5);
    expect(mono("mention").length).toBeGreaterThan(mono("message").length);
  });
});

describe("levels", () => {
  it("leave room for two sounds at once at full volume", () => {
    expect(volumeGain(1)).toBe(1);
    for (const name of SFX_THEME_NAMES) {
      const { trim = 1 }: Theme = SFX_THEMES[name];
      expect(2 * LEVELS.high * trim, name).toBeLessThan(1);
    }
  });

  it("put what must not be missed first and the controls last", () => {
    const of = (level: SfxLevel) => NAMES.filter((x) => SOUNDS[x].level === level);
    expect(of("high").sort()).toEqual(["disconnected", "mention", "nudge"]);
    for (const name of of("low")) expect(SOUNDS[name].category, name).toBe("controls");
    expect(LEVELS.high).toBeGreaterThan(LEVELS.normal);
    expect(LEVELS.normal).toBeGreaterThan(LEVELS.low);
  });
});

describe("playSfx", () => {
  let state: AudioContextState;
  let resumed: () => void;
  let started: number[];
  let stopped: number[];
  let made: [channels: number, length: number][];
  let sfx: typeof Sfx;

  beforeEach(async () => {
    state = "running";
    started = [];
    stopped = [];
    made = [];
    vi.useFakeTimers();
    vi.stubGlobal(
      "AudioContext",
      class {
        sampleRate = 8000;
        destination = {};
        currentTime = 0;
        get state() {
          return state;
        }
        resume = () => new Promise<void>((resolve) => (resumed = resolve));
        createBuffer = (channels: number, length: number) => {
          made.push([channels, length]);
          return { copyToChannel: vi.fn() };
        };
        createGain = () => ({
          gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
          disconnect: vi.fn(),
        });
        createBufferSource = () => {
          let volume = 0;
          let id = -1;
          return {
            connect: (to: { gain: { value: number } }) => {
              volume = to.gain.value;
              return to;
            },
            start: () => (id = started.push(volume) - 1),
            stop: () => stopped.push(id),
          };
        };
      },
    );
    // A fresh module, so each test gets its own context and repeat guard.
    vi.resetModules();
    sfx = await import("./sfx.js");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("plays at the chosen volume and collapses rapid repeats", () => {
    sfx.useSfxPrefs.getState().set({ volume: 0.25 });
    sfx.playSfx("message");
    sfx.playSfx("message");
    expect(started).toEqual([0.125]);
    vi.advanceTimersByTime(200);
    sfx.playSfx("message");
    expect(started).toHaveLength(2);
  });

  it("plays the chosen theme from the next sound on, and renders each sound once", () => {
    const play = (theme: SfxThemeName) => {
      sfx.useSfxPrefs.getState().set({ theme });
      sfx.playSfx("mention");
      vi.advanceTimersByTime(200);
    };
    play("felt");
    play("classic");
    play("felt");
    expect(started).toHaveLength(3);
    const size = (theme: SfxThemeName) => {
      const channels = render(SFX_THEMES[theme], "mention", 8000);
      return [channels.length, channels[0]!.length];
    };
    expect(made).toEqual([size("felt"), size("classic")]);
    expect(JSON.parse(localStorage.getItem("tincan.sfx.v1")!)).toMatchObject({ theme: "felt" });
  });

  it("obeys the switches unless forced, and the volume always", () => {
    sfx.useSfxPrefs.getState().setCategory("messages", false);
    sfx.playSfx("mention");
    sfx.useSfxPrefs.getState().set({ enabled: false });
    sfx.playSfx("nudge");
    expect(started).toEqual([]);
    sfx.useSfxPrefs.getState().set({ volume: 0 });
    sfx.playSfx("pttOpen", { force: true });
    expect(started).toEqual([0]);
  });

  it("cuts off a repeat and the oldest of three, so at most two sounds run and nothing clips", () => {
    sfx.playSfx("mention");
    vi.advanceTimersByTime(150);
    sfx.playSfx("mention");
    expect(stopped).toEqual([0]);
    sfx.playSfx("nudge");
    expect(stopped).toEqual([0]);
    sfx.playSfx("disconnected");
    expect(stopped).toEqual([0, 1]);
  });

  describe("output device", () => {
    let sink: string;
    let refuse: string[];
    let heardOn: string[];

    beforeEach(() => {
      sink = "";
      refuse = [];
      heardOn = [];
      const Base = AudioContext as unknown as new () => { createBufferSource: () => { start: () => void } };
      vi.stubGlobal(
        "AudioContext",
        class extends Base {
          get sinkId() {
            return sink;
          }
          setSinkId = async (id: string) => {
            await Promise.resolve();
            if (refuse.includes(id)) throw new DOMException("gone", "NotFoundError");
            sink = id;
          };
          constructor() {
            super();
            const create = this.createBufferSource;
            this.createBufferSource = () => ({ ...create(), start: () => heardOn.push(sink) });
          }
        },
      );
    });

    const play = async (...args: Parameters<typeof Sfx.playSfx>) => {
      sfx.playSfx(...args);
      await vi.advanceTimersByTimeAsync(200);
    };

    it("follows the call while there is one, and the system default otherwise", async () => {
      let call = "headset";
      await play("message");
      sfx.setSfxOutput(() => call);
      await play("muteOn");
      call = "protected";
      await play("muteOff");
      sfx.setSfxOutput(null);
      await play("voiceLeave", { output: "headset" });
      await play("message");
      expect(heardOn).toEqual(["", "headset", "protected", "headset", ""]);
    });

    it("falls back to the system default when the device is gone", async () => {
      sfx.setSfxOutput(() => "headset");
      await play("muteOn");
      refuse = ["unplugged"];
      sfx.setSfxOutput(() => "unplugged");
      await play("muteOff");
      expect(heardOn).toEqual(["headset", ""]);
    });
  });

  it("plays on the default device where the browser cannot choose one", () => {
    sfx.setSfxOutput(() => "headset");
    sfx.playSfx("muteOn");
    expect(started).toHaveLength(1);
  });

  it("drops a sound the browser held back for too long instead of playing a backlog", async () => {
    state = "suspended";
    sfx.playSfx("message");
    vi.advanceTimersByTime(5000);
    resumed();
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toEqual([]);
    sfx.playSfx("mention");
    vi.advanceTimersByTime(100);
    resumed();
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveLength(1);
  });
});
