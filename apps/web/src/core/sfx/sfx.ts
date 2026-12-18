// SPDX-License-Identifier: AGPL-3.0-or-later
import { create } from "zustand";

/**
 * Interface sounds. Every sound is synthesised from a few short notes, so there are no asset files to ship, license
 * or cache. Sounds are grouped in categories the person can switch off one by one; the choice stays in
 * this browser (localStorage), like the device ids, because what is pleasant depends on the room and the headset.
 */
export type SfxCategory = "messages" | "voice" | "controls" | "alerts";

export type SfxName =
  | "message"
  | "mention"
  | "voiceJoin"
  | "voiceLeave"
  | "peerJoin"
  | "peerLeave"
  | "muteOn"
  | "muteOff"
  | "deafenOn"
  | "deafenOff"
  | "shareStart"
  | "shareStop"
  | "pttOpen"
  | "pttClose"
  | "disconnected"
  | "nudge"
  | "error";

/**
 * How hard a sound asks for attention, as its peak at full volume. `high` is for things the person must not miss,
 * `low` confirms something they just did themselves and are waiting to hear. Two sounds at once still fit below 1, so
 * nothing clips; playSfx never lets more than two run.
 */
export const LEVELS = { high: 0.45, normal: 0.34, low: 0.3 } as const;
export type SfxLevel = keyof typeof LEVELS;

/** One overtone: its pitch relative to the note, its strength, and how long it rings relative to the note. */
type Mode = readonly [ratio: number, amp: number, ring: number];

interface Voice {
  modes: readonly Mode[];
  /** Seconds until a note is fully there. A few soft milliseconds are the difference between felt and plastic. */
  attack: number;
  /** Seconds over which the end of a note lets go. */
  release: number;
  /** Strength of the soft noise of the touch itself. */
  touch: number;
}

/**
 * A felt mallet in four registers over a bed of low strings. The overtones are in tune and the high ones fade first, so
 * a note opens clear and settles warm. The clear part sits between 1 and 4 kHz, where laptop speakers are strong and
 * speech leaves room; the warmth below is for headphones.
 */
const VOICES = {
  /** Clear and open: messages. */
  glass: {
    modes: [
      [1, 1, 1],
      [2, 0.45, 0.7],
      [3, 0.12, 0.4],
      [4, 0.12, 0.25],
    ],
    attack: 0.006,
    release: 0.03,
    touch: 0.03,
  },
  /** Round and warm: people and calls. */
  wood: {
    modes: [
      [1, 1, 1],
      [2, 0.55, 0.8],
      [3, 0.18, 0.45],
      [4, 0.25, 0.3],
    ],
    attack: 0.009,
    release: 0.03,
    touch: 0.03,
  },
  /** Short and tactile, like a well-made switch: the controls. */
  touch: {
    modes: [
      [1, 1, 1],
      [2, 0.65, 0.8],
      [4, 0.35, 0.45],
    ],
    attack: 0.004,
    release: 0.02,
    touch: 0.1,
  },
  /** Fuller, with more of the middle overtones: alerts. */
  horn: {
    modes: [
      [1, 1, 1],
      [2, 0.8, 0.9],
      [3, 0.5, 0.7],
      [4, 0.3, 0.5],
      [5, 0.12, 0.35],
    ],
    attack: 0.012,
    release: 0.03,
    touch: 0.02,
  },
  /** The bed: it swells in under the notes. Each overtone is doubled a hair apart, like several players on one line. */
  strings: {
    modes: [
      [0.9985, 0.5, 2],
      [1.0015, 0.5, 2],
      [1.998, 0.3, 1.8],
      [2.003, 0.3, 1.8],
      [2.997, 0.16, 1.5],
      [3.004, 0.16, 1.5],
      [4, 0.12, 1.2],
      [5, 0.06, 1],
    ],
    attack: 0.12,
    release: 0.35,
    touch: 0,
  },
} as const satisfies Record<string, Voice>;
export type SfxVoice = keyof typeof VOICES;

/** Every sound takes its notes from one key, D, so two that meet still sound like they belong together. */
const PITCH = {
  D4: 293.66,
  F4: 349.23,
  A4: 440,
  D5: 587.33,
  E5: 659.26,
  F5: 698.46,
  A5: 880,
  D6: 1174.66,
  E6: 1318.51,
  Fs6: 1479.98,
} as const;

interface Note {
  /** Frequency in Hz. */
  f: number;
  /** Start offset in seconds. */
  at: number;
  /** Length in seconds, until it has died away. */
  dur: number;
  /** How hard it is played, 0…1. */
  hit: number;
  /** Who plays it; the recipe's own voice unless it says otherwise. */
  voice?: SfxVoice;
}

interface Recipe {
  category: SfxCategory;
  level: SfxLevel;
  voice: SfxVoice;
  notes: readonly Note[];
}

const n = (pitch: keyof typeof PITCH, at: number, dur: number, hit = 1): Note => ({
  f: PITCH[pitch],
  at,
  dur,
  hit,
});

/** A low string note under the melody. */
const bed = (pitch: keyof typeof PITCH, at: number, dur: number, hit: number): Note => ({
  ...n(pitch, at, dur, hit),
  voice: "strings",
});

/**
 * Few notes, open intervals. Rising means "on / arrived", falling means "off / gone"; the interval, the register and the
 * voice tell the sounds apart. The last note of each list is the one it lands on.
 */
export const RECIPES: Record<SfxName, Recipe> = {
  message: {
    category: "messages",
    level: "normal",
    voice: "glass",
    notes: [bed("A4", 0, 0.8, 0.3), n("A5", 0, 0.5, 0.8), n("E6", 0.11, 0.8)],
  },
  // The message opened up into a full chord over two octaves.
  mention: {
    category: "messages",
    level: "high",
    voice: "glass",
    notes: [
      bed("D4", 0, 1.3, 0.45),
      bed("A4", 0.05, 1.25, 0.35),
      n("D5", 0, 0.5, 0.75),
      n("A5", 0.11, 0.5, 0.85),
      n("D6", 0.22, 0.6, 0.6),
      n("Fs6", 0.33, 1),
    ],
  },
  voiceJoin: {
    category: "voice",
    level: "normal",
    voice: "wood",
    notes: [
      bed("D4", 0, 0.95, 0.45),
      bed("A4", 0.05, 0.9, 0.3),
      n("D5", 0, 0.5, 0.8),
      n("A5", 0.12, 0.5, 0.9),
      n("D6", 0.24, 0.7),
    ],
  },
  voiceLeave: {
    category: "voice",
    level: "normal",
    voice: "wood",
    notes: [bed("D4", 0.1, 0.85, 0.45), n("D6", 0, 0.4, 0.9), n("A5", 0.12, 0.5, 0.9), n("D5", 0.24, 0.7)],
  },
  peerJoin: {
    category: "voice",
    level: "normal",
    voice: "wood",
    notes: [bed("D4", 0, 0.75, 0.3), n("D5", 0, 0.4, 0.8), n("A5", 0.13, 0.65)],
  },
  peerLeave: {
    category: "voice",
    level: "normal",
    voice: "wood",
    notes: [bed("D4", 0, 0.75, 0.3), n("A5", 0, 0.4, 0.8), n("D5", 0.13, 0.65)],
  },
  muteOn: {
    category: "controls",
    level: "low",
    voice: "touch",
    notes: [n("A5", 0, 0.14, 0.8), n("E5", 0.07, 0.26)],
  },
  muteOff: {
    category: "controls",
    level: "low",
    voice: "touch",
    notes: [n("E5", 0, 0.14, 0.8), n("A5", 0.07, 0.26)],
  },
  deafenOn: {
    category: "controls",
    level: "low",
    voice: "touch",
    notes: [n("A5", 0, 0.14, 0.8), n("E5", 0.08, 0.14, 0.9), n("A4", 0.16, 0.36)],
  },
  deafenOff: {
    category: "controls",
    level: "low",
    voice: "touch",
    notes: [n("A4", 0, 0.14, 0.8), n("E5", 0.08, 0.14, 0.9), n("A5", 0.16, 0.36)],
  },
  // A whole octave: the curtain opens, the curtain closes.
  shareStart: {
    category: "controls",
    level: "low",
    voice: "touch",
    notes: [bed("D4", 0, 0.6, 0.3), n("D5", 0, 0.25, 0.8), n("D6", 0.12, 0.5)],
  },
  shareStop: {
    category: "controls",
    level: "low",
    voice: "touch",
    notes: [bed("D4", 0, 0.6, 0.3), n("D6", 0, 0.25, 0.8), n("D5", 0.12, 0.5)],
  },
  // Push to talk fires on every key press, so these are single touches. Their own switch is in the voice settings.
  pttOpen: { category: "controls", level: "low", voice: "touch", notes: [n("D6", 0, 0.16)] },
  pttClose: { category: "controls", level: "low", voice: "touch", notes: [n("A5", 0, 0.16)] },
  // The call's own notes, turned to minor.
  disconnected: {
    category: "alerts",
    level: "high",
    voice: "horn",
    notes: [
      bed("D4", 0.1, 1.2, 0.45),
      bed("F4", 0.2, 1.1, 0.35),
      n("A5", 0, 0.45, 0.9),
      n("F5", 0.2, 0.45, 0.95),
      n("D5", 0.4, 0.95),
    ],
  },
  // Two calls from far away and an answer.
  nudge: {
    category: "alerts",
    level: "high",
    voice: "horn",
    notes: [
      bed("D4", 0.1, 1.2, 0.4),
      bed("A4", 0.2, 1.1, 0.3),
      n("A5", 0, 0.22, 0.85),
      n("A5", 0.15, 0.22, 0.9),
      n("D6", 0.3, 1),
    ],
  },
  error: {
    category: "alerts",
    level: "normal",
    voice: "horn",
    notes: [n("F5", 0, 0.22, 0.85), n("E5", 0.15, 0.5)],
  },
};

const TOUCH_S = 0.006;
/** Soft saturation: a little warmth, and it rounds the loudest instant so the note itself can be fuller. */
const DRIVE = 1.8;

interface Space {
  /** How much of the room is heard next to the notes. */
  amount: number;
  /** Seconds in which the room loses 60 dB. */
  decay: number;
  /** Seconds kept after the last note for the room to fade in. */
  tail: number;
}
/** A hall for what happens around the person, a small room for the answer to their own click, which must stay crisp. */
const HALL: Space = { amount: 0.6, decay: 1.6, tail: 0.9 };
const ROOM: Space = { amount: 0.5, decay: 0.5, tail: 0.3 };

/** How much of one ear's room reaches the other, as in a real room. It also keeps the room on a single speaker. */
const CROSS = 0.25;

/** The room answers a moment after the note, which keeps the note itself clear and the room large. */
const PREDELAY_S = 0.014;
/** Echo paths in seconds, different for each ear. Not multiples of each other, so the room has no pitch of its own. */
const ECHOES = [
  [0.0297, 0.0331, 0.0371, 0.0411, 0.0437, 0.0473],
  [0.0283, 0.0319, 0.0359, 0.0397, 0.0451, 0.0487],
] as const;
const DIFFUSION_S = [0.0113, 0.0067, 0.0023] as const;

/** A gentle lift around 2 kHz, where a sound is noticed first. */
const presence = (f: number): number => 1 + 0.8 * Math.exp(-((Math.log2(f / 2000) / 0.8) ** 2));

/** Noise that is the same on every render, so a sound never changes between plays. */
function noise(seed: number): () => number {
  let x = seed;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) | 0;
    return x / 2 ** 31;
  };
}

function addNote(out: Float32Array, voice: Voice, note: Note, sampleRate: number): void {
  const first = Math.round(note.at * sampleRate);
  const count = Math.min(Math.floor(note.dur * sampleRate), out.length - first);
  const rise = voice.attack * sampleRate;
  const release = voice.release * sampleRate;
  const smooth = (x: number) => (x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x));
  const edge = (i: number) => smooth(i / rise) * smooth((count - i) / release);
  const sum = new Float32Array(count);
  for (const [ratio, amp, ring] of voice.modes) {
    const f = note.f * ratio;
    // Overtones a low sample rate cannot hold (a headset in call mode may run at 16 kHz) would fold back as noise.
    if (f >= sampleRate / 2) continue;
    // A decaying sine as a point that turns and shrinks a little every sample: much cheaper than calling Math.sin.
    const decay = Math.exp(-3.5 / (note.dur * ring * sampleRate));
    const step = (2 * Math.PI * f) / sampleRate;
    const turnX = decay * Math.cos(step);
    const turnY = decay * Math.sin(step);
    let x = amp * presence(f) * note.hit;
    let y = 0;
    for (let i = 0; i < count; i++) {
      sum[i]! += y;
      const nextX = x * turnX - y * turnY;
      y = x * turnY + y * turnX;
      x = nextX;
    }
  }
  // The touch: noise with the top rounded off, gone in a few milliseconds.
  const next = noise(Math.round(note.f));
  const soften = 1 - Math.exp((-2 * Math.PI * 2500) / sampleRate);
  let soft = 0;
  for (let i = 0; i < Math.min(count, TOUCH_S * 6 * sampleRate); i++) {
    soft += soften * (next() - soft);
    sum[i]! += voice.touch * note.hit * soft * Math.exp(-i / (TOUCH_S * sampleRate));
  }
  for (let i = 0; i < count; i++) out[first + i]! += sum[i]! * edge(i);
}

/** A dark room: damped echoes side by side, blurred by all-pass filters (Schroeder's reverb). */
function room(dry: Float32Array, echoes: readonly number[], decay: number, sampleRate: number): Float32Array {
  let out = new Float32Array(dry.length);
  const before = Math.round(PREDELAY_S * sampleRate);
  const damp = 1 - Math.exp((-2 * Math.PI * 4000) / sampleRate);
  for (const seconds of echoes) {
    const d = Math.round(seconds * sampleRate);
    const feedback = 10 ** ((-3 * seconds) / decay);
    const line = new Float32Array(dry.length);
    let dark = 0;
    for (let i = 0; i < dry.length; i++) {
      const back = i >= d ? line[i - d]! : 0;
      dark += damp * (back - dark);
      line[i] = (i >= before ? dry[i - before]! : 0) + feedback * dark;
      out[i]! += back / echoes.length;
    }
  }
  for (const seconds of DIFFUSION_S) {
    const d = Math.round(seconds * sampleRate);
    const next = new Float32Array(out.length);
    for (let i = 0; i < out.length; i++) {
      next[i] = -0.6 * out[i]! + (i >= d ? out[i - d]! + 0.6 * next[i - d]! : 0);
    }
    out = next;
  }
  return out;
}

const peakOf = (channels: readonly Float32Array[]): number =>
  channels.reduce((m, x) => x.reduce((k, v) => Math.max(k, Math.abs(v)), m), 0);

/**
 * The left and right samples of one sound at full volume, scaled so the loudest one is exactly its level. Plain
 * arithmetic instead of a graph of audio nodes, so the tests measure what people hear.
 */
export function renderSfx(name: SfxName, sampleRate: number): Float32Array<ArrayBuffer>[] {
  const { notes, voice, level, category } = RECIPES[name];
  const space = category === "controls" ? ROOM : HALL;
  const length = Math.ceil((Math.max(...notes.map((x) => x.at + x.dur)) + space.tail) * sampleRate);
  const fade = (space.tail / 2) * sampleRate;
  // The notes stay in the middle and only the room differs between the ears: wide on headphones, intact on one speaker.
  const dry = new Float32Array(length);
  for (const note of notes) addNote(dry, VOICES[note.voice ?? voice], note, sampleRate);
  const wet = ECHOES.map((echoes) => room(dry, echoes, space.decay, sampleRate));
  const channels = wet.map((near, side) => {
    const far = wet[1 - side]!;
    return dry.map((x, i) => {
      const around = (1 - CROSS) * near[i]! + CROSS * far[i]!;
      return (x + space.amount * around) * Math.min(1, (length - 1 - i) / fade);
    });
  });
  const loudest = peakOf(channels);
  const scale = LEVELS[level] / Math.tanh(DRIVE);
  return channels.map((c) => c.map((x) => scale * Math.tanh((DRIVE * x) / loudest)));
}

/** Gain for a volume setting 0…1. Follows perceived loudness better than a line, without making the lower half useless. */
export const volumeGain = (volume: number): number => volume ** 1.5;

export interface SfxPrefs {
  enabled: boolean;
  /** Master volume 0…1. */
  volume: number;
  categories: Record<SfxCategory, boolean>;
}

export const DEFAULT_SFX_PREFS: SfxPrefs = {
  enabled: true,
  volume: 0.5,
  categories: { messages: true, voice: true, controls: true, alerts: true },
};

const KEY = "tincan.sfx.v1";

export function parsePrefs(raw: string | null): SfxPrefs {
  if (!raw) return DEFAULT_SFX_PREFS;
  try {
    const p = JSON.parse(raw) as Partial<SfxPrefs>;
    const volume =
      typeof p.volume === "number" && Number.isFinite(p.volume) ? p.volume : DEFAULT_SFX_PREFS.volume;
    return {
      enabled: typeof p.enabled === "boolean" ? p.enabled : DEFAULT_SFX_PREFS.enabled,
      volume: Math.min(1, Math.max(0, volume)),
      categories: { ...DEFAULT_SFX_PREFS.categories, ...(p.categories ?? {}) },
    };
  } catch {
    return DEFAULT_SFX_PREFS;
  }
}

function load(): SfxPrefs {
  try {
    return parsePrefs(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_SFX_PREFS; // blocked storage
  }
}

interface SfxState {
  prefs: SfxPrefs;
  set: (change: Partial<Omit<SfxPrefs, "categories">>) => void;
  setCategory: (category: SfxCategory, on: boolean) => void;
}

export const useSfxPrefs = create<SfxState>((set, get) => {
  const save = (prefs: SfxPrefs) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      // keep working without persistence
    }
    set({ prefs });
  };
  return {
    prefs: load(),
    set: (change) => save({ ...get().prefs, ...change }),
    setCategory: (category, on) =>
      save({ ...get().prefs, categories: { ...get().prefs.categories, [category]: on } }),
  };
});

/** Whether a sound may play with these preferences. Pure, so it is easy to test. */
export function allowed(name: SfxName, prefs: SfxPrefs): boolean {
  return prefs.enabled && prefs.volume > 0 && prefs.categories[RECIPES[name].category];
}

type RoutableContext = AudioContext & { sinkId?: unknown; setSinkId?: (id: string) => Promise<void> };

let ctx: RoutableContext | null = null;
const buffers = new Map<SfxName, AudioBuffer>();
/** Rapid repeats of one sound (a burst of messages) collapse into one. */
const lastPlayed = new Map<SfxName, number>();
const MIN_GAP_MS = 120;
/** Sounds still running, oldest first. At most two, which is what the levels leave room for. */
let running: { name: SfxName; stop: () => void }[] = [];
const MAX_RUNNING = 2;
const CUT_S = 0.03;
/** A sound that could not start within this time is dropped: late news is confusing, and a backlog would play at once. */
const MAX_LATE_MS = 1000;

function context(): RoutableContext | null {
  if (typeof AudioContext === "undefined") return null;
  try {
    ctx ??= new AudioContext({ latencyHint: "interactive" });
    return ctx;
  } catch {
    return null;
  }
}

/** The output device a context plays on; "" is the system default, also where the browser cannot choose one. */
export function sinkOf(c: RoutableContext | null): string {
  const id = c?.sinkId;
  return typeof id === "string" ? id : "";
}

let callOutput: (() => string) | null = null;

/**
 * During a call the sounds play where the call plays, so they reach the headset chosen in the voice settings. Read at
 * every sound, because the call also moves by itself: to a fallback device, or to the protected output that keeps it out
 * of shared application audio (docs/audio-helper.md). Without a call (`null`) they use the system default, so a message
 * is not lost in a headset lying on the desk.
 */
export function setSfxOutput(output: (() => string) | null): void {
  callOutput = output;
}

/** Moves the sounds to a device. A device that is gone or refused means the system default, never silence. */
async function route(c: RoutableContext, sink: string): Promise<void> {
  if (!c.setSinkId || sinkOf(c) === sink) return;
  try {
    await c.setSinkId(sink);
  } catch {
    if (sinkOf(c) !== "") await c.setSinkId("").catch(() => undefined);
  }
}

function start(c: AudioContext, name: SfxName, volume: number): void {
  let buffer = buffers.get(name);
  if (!buffer) {
    const channels = renderSfx(name, c.sampleRate);
    const made = c.createBuffer(channels.length, channels[0]!.length, c.sampleRate);
    channels.forEach((samples, i) => made.copyToChannel(samples, i));
    buffer = made;
    buffers.set(name, buffer);
  }
  // A repeat replaces the one still running, and a third sound replaces the oldest; the new one waits for the fade.
  const others = running.filter((x) => x.name !== name);
  const keep = others.slice(Math.max(0, others.length - (MAX_RUNNING - 1)));
  const cut = running.filter((x) => !keep.includes(x));
  for (const x of cut) x.stop();

  const source = c.createBufferSource();
  const gain = c.createGain();
  source.buffer = buffer;
  gain.gain.value = volumeGain(volume);
  source.connect(gain).connect(c.destination);
  const self = {
    name,
    stop: () => {
      gain.gain.setValueAtTime(gain.gain.value, c.currentTime);
      gain.gain.linearRampToValueAtTime(0, c.currentTime + CUT_S);
      source.stop(c.currentTime + CUT_S);
    },
  };
  source.onended = () => {
    gain.disconnect();
    running = running.filter((x) => x !== self);
  };
  running = [...keep, self];
  source.start(cut.length > 0 ? c.currentTime + CUT_S : 0);
}

/**
 * Plays one sound if the preferences allow it; `force` skips the switches but never the volume. Never throws: a missing
 * sound must not break the action behind it. `output` names the device for a sound about a call that is already over.
 */
export function playSfx(name: SfxName, opts: { force?: boolean; output?: string } = {}): void {
  const prefs = useSfxPrefs.getState().prefs;
  if (!opts.force && !allowed(name, prefs)) return;
  const now = Date.now();
  if (now - (lastPlayed.get(name) ?? 0) < MIN_GAP_MS) return;
  lastPlayed.set(name, now);
  const c = context();
  if (!c) return;
  try {
    const sink = opts.output ?? callOutput?.() ?? "";
    if (c.state === "running" && (!c.setSinkId || sinkOf(c) === sink)) {
      start(c, name, prefs.volume);
      return;
    }
    // Browsers keep a context suspended until the person has interacted with the page.
    void (c.state === "running" ? Promise.resolve() : c.resume())
      .then(() => route(c, sink))
      .then(() => {
        if (Date.now() - now <= MAX_LATE_MS) start(c, name, prefs.volume);
      })
      .catch(() => undefined);
  } catch {
    // ignore
  }
}
