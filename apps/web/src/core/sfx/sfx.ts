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
export const LEVELS = { high: 0.45, normal: 0.34, low: 0.24 } as const;
export type SfxLevel = keyof typeof LEVELS;

/**
 * Relative strength of the overtones (1×, 2×, 3×… the note). They do two jobs: each family of sounds has its own
 * colour, and they put energy between 1 and 4 kHz, where laptop speakers are strong and speech leaves room. A bare sine
 * below 1 kHz sits exactly where voices are loudest and disappears in a call.
 */
const TIMBRES = {
  /** Bright and clear: messages. */
  bell: [1, 0.5, 0.25, 0.12],
  /** Rounder: people and calls. */
  chime: [1, 0.6, 0.2, 0.3],
  /** Odd overtones only, woody: the controls. */
  hollow: [1, 0, 0.5, 0, 0.2],
  /** Strong overtones, buzzier: alerts. */
  reed: [0.6, 1, 0.8, 0.5, 0.3],
} as const;
export type SfxTimbre = keyof typeof TIMBRES;

interface Note {
  /** Frequency in Hz. */
  f: number;
  /** Start offset in seconds. */
  at: number;
  /** Length in seconds, including the release. */
  dur: number;
}

interface Recipe {
  category: SfxCategory;
  level: SfxLevel;
  timbre: SfxTimbre;
  notes: readonly Note[];
}

const n = (f: number, at: number, dur: number): Note => ({ f, at, dur });

/**
 * Rising means "on / arrived", falling means "off / gone". Timbre, register and rhythm tell the families apart:
 * messages are high bells (a mention is the message call twice, the second time higher), calls are mid chimes,
 * controls are short and woody, alerts are reedy.
 */
export const RECIPES: Record<SfxName, Recipe> = {
  message: {
    category: "messages",
    level: "normal",
    timbre: "bell",
    notes: [n(1047, 0, 0.14), n(1568, 0.1, 0.32)],
  },
  mention: {
    category: "messages",
    level: "high",
    timbre: "bell",
    notes: [n(1047, 0, 0.14), n(1568, 0.1, 0.24), n(1568, 0.34, 0.14), n(2093, 0.44, 0.4)],
  },
  voiceJoin: {
    category: "voice",
    level: "normal",
    timbre: "chime",
    notes: [n(523, 0, 0.16), n(659, 0.11, 0.16), n(784, 0.22, 0.38)],
  },
  voiceLeave: {
    category: "voice",
    level: "normal",
    timbre: "chime",
    notes: [n(784, 0, 0.16), n(659, 0.11, 0.16), n(523, 0.22, 0.38)],
  },
  peerJoin: {
    category: "voice",
    level: "normal",
    timbre: "chime",
    notes: [n(587, 0, 0.16), n(880, 0.12, 0.3)],
  },
  peerLeave: {
    category: "voice",
    level: "normal",
    timbre: "chime",
    notes: [n(880, 0, 0.16), n(587, 0.12, 0.3)],
  },
  muteOn: {
    category: "controls",
    level: "low",
    timbre: "hollow",
    notes: [n(988, 0, 0.08), n(659, 0.07, 0.15)],
  },
  muteOff: {
    category: "controls",
    level: "low",
    timbre: "hollow",
    notes: [n(659, 0, 0.08), n(988, 0.07, 0.15)],
  },
  deafenOn: {
    category: "controls",
    level: "low",
    timbre: "hollow",
    notes: [n(784, 0, 0.08), n(587, 0.08, 0.08), n(440, 0.16, 0.2)],
  },
  deafenOff: {
    category: "controls",
    level: "low",
    timbre: "hollow",
    notes: [n(440, 0, 0.08), n(587, 0.08, 0.08), n(784, 0.16, 0.2)],
  },
  shareStart: {
    category: "controls",
    level: "low",
    timbre: "hollow",
    notes: [n(698, 0, 0.09), n(698, 0.12, 0.09), n(1047, 0.24, 0.24)],
  },
  shareStop: {
    category: "controls",
    level: "low",
    timbre: "hollow",
    notes: [n(1047, 0, 0.09), n(1047, 0.12, 0.09), n(698, 0.24, 0.24)],
  },
  // Push to talk fires on every key press, so these are single ticks. Their own switch is in the voice settings.
  pttOpen: { category: "controls", level: "low", timbre: "hollow", notes: [n(1175, 0, 0.09)] },
  pttClose: { category: "controls", level: "low", timbre: "hollow", notes: [n(784, 0, 0.09)] },
  disconnected: {
    category: "alerts",
    level: "high",
    timbre: "reed",
    notes: [n(880, 0, 0.22), n(659, 0.2, 0.22), n(494, 0.4, 0.45)],
  },
  nudge: {
    category: "alerts",
    level: "high",
    timbre: "reed",
    notes: [n(988, 0, 0.1), n(988, 0.13, 0.1), n(988, 0.26, 0.1), n(1319, 0.42, 0.34)],
  },
  error: {
    category: "alerts",
    level: "normal",
    timbre: "reed",
    notes: [n(466, 0, 0.14), n(349, 0.13, 0.3)],
  },
};

const ATTACK_S = 0.004;
const FADE_S = 0.008;
/** Share of a note held at full level before it decays. Without it most of the energy is gone after 30 ms. */
const HOLD = 0.4;

/** Level of a note `t` seconds after its start: fast attack, hold, decay to about −30 dB, fade to zero (no clicks). */
function envelope(t: number, dur: number): number {
  const hold = dur * HOLD;
  const decay = t <= hold ? 1 : Math.exp((-3.5 * (t - hold)) / (dur - hold));
  return Math.min(1, t / ATTACK_S, (dur - t) / FADE_S) * decay;
}

/**
 * The samples of one sound at full volume, scaled so the loudest one is exactly its level. Plain arithmetic instead of
 * a graph of oscillators, so the tests measure what people hear.
 */
export function renderSfx(name: SfxName, sampleRate: number): Float32Array<ArrayBuffer> {
  const { notes, timbre, level } = RECIPES[name];
  const length = Math.max(...notes.map((x) => x.at + x.dur));
  const out = new Float32Array(Math.ceil(length * sampleRate));
  for (const note of notes) {
    const first = Math.ceil(note.at * sampleRate);
    const count = Math.floor(note.dur * sampleRate);
    for (let i = 0; i < count && first + i < out.length; i++) {
      const t = i / sampleRate;
      let v = 0;
      TIMBRES[timbre].forEach((amp, k) => {
        // Overtones a low sample rate cannot hold (a headset in call mode may run at 16 kHz) would fold back as noise.
        if (amp > 0 && note.f * (k + 1) < sampleRate / 2)
          v += amp * Math.sin(2 * Math.PI * note.f * (k + 1) * t);
      });
      out[first + i]! += v * envelope(t, note.dur);
    }
  }
  const peak = out.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  return out.map((x) => (x * LEVELS[level]) / peak);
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

let ctx: AudioContext | null = null;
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

function context(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  try {
    ctx ??= new AudioContext({ latencyHint: "interactive" });
    return ctx;
  } catch {
    return null;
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
 * sound must not break the action behind it.
 */
export function playSfx(name: SfxName, opts: { force?: boolean } = {}): void {
  const prefs = useSfxPrefs.getState().prefs;
  if (!opts.force && !allowed(name, prefs)) return;
  const now = Date.now();
  if (now - (lastPlayed.get(name) ?? 0) < MIN_GAP_MS) return;
  lastPlayed.set(name, now);
  const c = context();
  if (!c) return;
  try {
    if (c.state === "running") {
      start(c, name, prefs.volume);
      return;
    }
    // Browsers keep a context suspended until the person has interacted with the page.
    void c
      .resume()
      .then(() => {
        if (Date.now() - now <= MAX_LATE_MS) start(c, name, prefs.volume);
      })
      .catch(() => undefined);
  } catch {
    // ignore
  }
}
