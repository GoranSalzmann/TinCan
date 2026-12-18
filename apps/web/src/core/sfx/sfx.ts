// SPDX-License-Identifier: AGPL-3.0-or-later
import { create } from "zustand";

/**
 * Interface sounds. Every sound is synthesised from a few short notes on modelled objects, so there are no asset files to ship, license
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

/** One way an object rings: its pitch relative to the note, its strength, and how long it lasts relative to the note. */
type Mode = readonly [ratio: number, amp: number, ring: number];

interface Voice {
  modes: readonly Mode[];
  /** Strength of the burst of noise at the moment of contact: the nail on the tin, the finger on the string. */
  strike: number;
}

/**
 * What the sounds are made of: a tin-can telephone. Each voice is a small physical model (an object struck once, whose
 * modes ring and die away at their own speed), because steady, evenly spaced overtones are what makes a synthesiser
 * beep. The modes also put energy between 1 and 4 kHz, where laptop speakers are strong and speech leaves room.
 */
const VOICES = {
  /** A clean hit on the rim of a can: messages. */
  tin: {
    modes: [
      [1, 1, 1],
      [2.01, 0.5, 0.7],
      [2.76, 0.3, 0.45],
      [4.07, 0.2, 0.3],
      [5.4, 0.15, 0.2],
    ],
    strike: 0.3,
  },
  /** The string between the cans, plucked a fifth along its length: people and calls. */
  string: {
    modes: [1, 2, 3, 4, 6, 7, 8, 9].map((k): Mode => {
      return [
        k * Math.sqrt(1 + 0.0004 * k * k),
        Math.abs(Math.sin((k * Math.PI) / 5)) / k ** 0.8,
        1 / (1 + 0.12 * k),
      ];
    }),
    strike: 0.2,
  },
  /** A knuckle on the bottom of the can, hollow and dry: the controls. */
  knock: {
    modes: [
      [1, 1, 1.5],
      [1.59, 0.6, 1],
      [2.14, 0.5, 0.8],
      [2.92, 0.4, 0.6],
      [4.15, 0.2, 0.4],
    ],
    strike: 0.35,
  },
  /** A can that gets shaken; the two lowest modes are almost equal and beat against each other: alerts. */
  clank: {
    modes: [
      [1, 0.8, 1],
      [1.012, 0.6, 1],
      [2, 0.7, 0.8],
      [2.71, 0.7, 0.7],
      [3.76, 0.5, 0.5],
      [5.18, 0.3, 0.35],
    ],
    strike: 0.5,
  },
} as const satisfies Record<string, Voice>;
export type SfxVoice = keyof typeof VOICES;

interface Note {
  /** Frequency in Hz. */
  f: number;
  /** Start offset in seconds. */
  at: number;
  /** Length in seconds, until it has died away. */
  dur: number;
  /** How hard it is hit, 0…1. */
  hit: number;
  /** Semitones away from `f` where the note starts before it swoops in: negative comes from below, positive from above. */
  slide: number;
  /** Semitones the pitch swings around `f`, like a spring. */
  wobble: number;
}

interface Recipe {
  category: SfxCategory;
  level: SfxLevel;
  voice: SfxVoice;
  notes: readonly Note[];
}

const n = (f: number, at: number, dur: number, hit = 1, slide = 0, wobble = 0): Note => ({
  f,
  at,
  dur,
  hit,
  slide,
  wobble,
});

/** A dropped can: each hit comes sooner than the last and is softer. The gaps and the strength shrink by `shrink`. */
const bounce = (f: number, at: number, gap: number, count: number, hit: number, shrink = 0.72): Note[] =>
  Array.from({ length: count }, (_, i) =>
    n(f, at + (gap * (1 - shrink ** i)) / (1 - shrink), 0.12, hit * shrink ** i),
  );

/** A drum roll that gets faster and louder. */
const roll = (f: number, at: number, length: number, count: number): Note[] =>
  Array.from({ length: count }, (_, i) =>
    n(f, at + length * (i / count) ** 0.7, 0.1, 0.45 + (0.45 * i) / count),
  );

/**
 * Rising means "on / arrived", falling means "off / gone". Voice, register and rhythm tell the families apart; a mention
 * is the message call twice, the second time higher.
 */
export const RECIPES: Record<SfxName, Recipe> = {
  // Two flicks at the can, and it bounces to rest.
  message: {
    category: "messages",
    level: "normal",
    voice: "tin",
    notes: [n(1047, 0, 0.25, 0.8, -4), n(1568, 0.09, 0.45, 1, -5), ...bounce(1568, 0.25, 0.1, 4, 0.5)],
  },
  mention: {
    category: "messages",
    level: "high",
    voice: "tin",
    notes: [
      n(1047, 0, 0.25, 0.85, -5),
      n(1568, 0.09, 0.35, 0.9, -7),
      ...bounce(1568, 0.22, 0.07, 3, 0.5),
      n(1568, 0.4, 0.25, 0.9, -5),
      n(2093, 0.49, 0.6, 1, -9, 0.7),
    ],
  },
  // The line is picked up: a strum that springs tight, and one that goes slack to hang up.
  voiceJoin: {
    category: "voice",
    level: "normal",
    voice: "string",
    notes: [
      n(523, 0, 0.4, 0.8, -3),
      n(659, 0.06, 0.4, 0.85, -3),
      n(784, 0.12, 0.4, 0.9, -3),
      n(1047, 0.2, 0.65, 1, -12, 0.8),
    ],
  },
  voiceLeave: {
    category: "voice",
    level: "normal",
    voice: "string",
    notes: [
      n(1047, 0, 0.35, 0.9),
      n(784, 0.06, 0.35, 0.9, 3),
      n(659, 0.12, 0.35, 0.9, 3),
      n(392, 0.2, 0.65, 1, 14, 0.8),
    ],
  },
  // Someone twangs the string on their way in, or lets go of it.
  peerJoin: {
    category: "voice",
    level: "normal",
    voice: "string",
    notes: [n(587, 0, 0.25, 0.8, -5), n(880, 0.11, 0.6, 1, -9, 0.9)],
  },
  peerLeave: {
    category: "voice",
    level: "normal",
    voice: "string",
    notes: [n(880, 0, 0.25, 0.8, 3), n(494, 0.11, 0.6, 1, 12, 0.9)],
  },
  // A lid clapped on with a short rattle, a lid popped off.
  muteOn: {
    category: "controls",
    level: "low",
    voice: "knock",
    notes: [n(988, 0, 0.1, 0.7), n(523, 0.06, 0.2, 1, 8), ...bounce(740, 0.13, 0.04, 2, 0.35)],
  },
  muteOff: {
    category: "controls",
    level: "low",
    voice: "knock",
    notes: [n(523, 0, 0.1, 0.8), n(1109, 0.06, 0.24, 1, -12)],
  },
  // The can goes over your head, and comes off again.
  deafenOn: {
    category: "controls",
    level: "low",
    voice: "knock",
    notes: [n(784, 0, 0.12, 0.8, 4), n(587, 0.08, 0.12, 0.9, 4), n(349, 0.16, 0.34, 1, 14, 0.5)],
  },
  deafenOff: {
    category: "controls",
    level: "low",
    voice: "knock",
    notes: [n(440, 0, 0.12, 0.8, -4), n(587, 0.08, 0.12, 0.9, -4), n(988, 0.16, 0.34, 1, -14, 0.5)],
  },
  // Drum roll, curtain up; curtain down, and the can tumbles away.
  shareStart: {
    category: "controls",
    level: "low",
    voice: "knock",
    notes: [...roll(698, 0, 0.26, 6), n(1047, 0.29, 0.34, 1, -7)],
  },
  shareStop: {
    category: "controls",
    level: "low",
    voice: "knock",
    notes: [n(1047, 0, 0.3, 1, 7), ...bounce(698, 0.12, 0.13, 6, 0.9)],
  },
  // Push to talk fires on every key press, so these are single pops. Their own switch is in the voice settings.
  pttOpen: { category: "controls", level: "low", voice: "knock", notes: [n(1175, 0, 0.14, 1, -9)] },
  pttClose: { category: "controls", level: "low", voice: "knock", notes: [n(740, 0, 0.16, 1, 9)] },
  // The string snaps and the can falls down the stairs.
  disconnected: {
    category: "alerts",
    level: "high",
    voice: "clank",
    notes: [
      n(988, 0, 0.3, 1, 5, 0.6),
      n(740, 0.18, 0.3, 0.95, 5, 0.6),
      n(554, 0.34, 0.3, 0.95, 5, 0.6),
      n(330, 0.5, 0.58, 1, 17, 1.2),
    ],
  },
  // Impatient raps on your can, and it springs back.
  nudge: {
    category: "alerts",
    level: "high",
    voice: "clank",
    notes: [...roll(988, 0, 0.36, 6), n(1319, 0.4, 0.7, 1, -12, 1.5)],
  },
  // A dull clunk, and a wonky one.
  error: {
    category: "alerts",
    level: "normal",
    voice: "clank",
    notes: [n(466, 0, 0.2, 0.9, 4), n(311, 0.13, 0.5, 1, 9, 1.2)],
  },
};

const ATTACK_S = 0.0015;
const FADE_S = 0.01;
/** A slide has covered two thirds of its way after this share of the note, while the note is still loud. */
const SLIDE = 0.12;
const WOBBLE_HZ = 11;
/** The pitch is recalculated every so many samples; finer steps cannot be heard. */
const PITCH_STEP = 32;
/** The contact noise is over after about three of these. */
const STRIKE_S = 0.004;
/** The walls of the can throw each sound back a few times, quieter each time: [delay in seconds, strength]. */
const REFLECTIONS = [
  [0.011, 0.22],
  [0.019, 0.16],
  [0.031, 0.1],
  [0.047, 0.06],
] as const;
const TAIL_S = 0.047;
/** Soft saturation. It rounds the sharp peak of the strike, so the ringing after it can be louder at the same peak. */
const DRIVE = 2;

/** The can itself favours the octave around 1.8 kHz, whatever is struck or plucked: one body for every sound. */
const body = (f: number): number => 1 + 1.3 * Math.exp(-((Math.log2(f / 1800) / 0.7) ** 2));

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
  const edge = (i: number) => Math.min(1, i / sampleRate / ATTACK_S, (count - i) / sampleRate / FADE_S);
  // The pitch at sample i relative to the note: swooping in from the slide and swinging like a spring.
  const pitch = (i: number): number => {
    const t = i / sampleRate;
    const slide = note.slide * Math.exp(-t / (note.dur * SLIDE));
    return 2 ** ((slide + note.wobble * Math.sin(2 * Math.PI * WOBBLE_HZ * t)) / 12);
  };
  const highest = 2 ** ((Math.max(0, note.slide) + note.wobble) / 12);
  for (const [ratio, amp, ring] of voice.modes) {
    const f = note.f * ratio;
    // Modes a low sample rate cannot hold (a headset in call mode may run at 16 kHz) would fold back as noise.
    if (f * highest >= sampleRate / 2) continue;
    const decay = Math.exp(-3.5 / (note.dur * ring * sampleRate));
    let level = amp * body(f) * note.hit;
    let step = 0;
    let phase = 0;
    for (let i = 0; i < count; i++) {
      out[first + i]! += level * edge(i) * Math.sin(phase);
      if (i % PITCH_STEP === 0) step = (2 * Math.PI * f * pitch(i)) / sampleRate;
      phase += step;
      level *= decay;
    }
  }
  const next = noise(Math.round(note.f));
  let last = 0;
  for (let i = 0; i < Math.min(count, STRIKE_S * 5 * sampleRate); i++) {
    const x = next();
    // The difference of neighbours removes the rumble and leaves the click.
    out[first + i]! +=
      voice.strike * note.hit * edge(i) * (x - last) * Math.exp(-i / (STRIKE_S * sampleRate));
    last = x;
  }
}

const peakOf = (x: Float32Array): number => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

/**
 * The samples of one sound at full volume, scaled so the loudest one is exactly its level. Plain arithmetic instead of
 * a graph of audio nodes, so the tests measure what people hear.
 */
export function renderSfx(name: SfxName, sampleRate: number): Float32Array<ArrayBuffer> {
  const { notes, voice, level } = RECIPES[name];
  const length = Math.max(...notes.map((x) => x.at + x.dur)) + TAIL_S;
  const dry = new Float32Array(Math.ceil(length * sampleRate) + 1);
  for (const note of notes) addNote(dry, VOICES[voice], note, sampleRate);
  const wet = dry.slice();
  for (const [delay, strength] of REFLECTIONS) {
    const d = Math.round(delay * sampleRate);
    for (let i = d; i < wet.length; i++) wet[i]! += strength * dry[i - d]!;
  }
  const loudest = peakOf(wet);
  const shaped = wet.map((x) => Math.tanh((DRIVE * x) / loudest));
  const peak = peakOf(shaped);
  return shaped.map((x) => (x * LEVELS[level]) / peak);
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
const CUT_S = 0.015;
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
    const samples = renderSfx(name, c.sampleRate);
    buffer = c.createBuffer(1, samples.length, c.sampleRate);
    buffer.copyToChannel(samples, 0);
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
