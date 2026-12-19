// SPDX-License-Identifier: AGPL-3.0-or-later
import { create } from "zustand";
import { SOUNDS, type SfxCategory, type SfxName } from "./sounds.js";
import { render } from "./synth.js";
import { SFX_THEME_NAMES, SFX_THEMES, type SfxThemeName } from "./themes/index.js";

/**
 * Plays the interface sounds. The theme, the volume and a switch per category stay in this browser (localStorage), like
 * the device ids, because what is pleasant depends on the room and the headset.
 */

/** Gain for a volume setting 0…1. Follows perceived loudness better than a line, without making the lower half useless. */
export const volumeGain = (volume: number): number => volume ** 1.5;

export interface SfxPrefs {
  theme: SfxThemeName;
  enabled: boolean;
  /** Master volume 0…1. */
  volume: number;
  categories: Record<SfxCategory, boolean>;
}

export const DEFAULT_SFX_PREFS: SfxPrefs = {
  theme: "felt",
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
      theme: SFX_THEME_NAMES.includes(p.theme as SfxThemeName) ? p.theme! : DEFAULT_SFX_PREFS.theme,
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
  return prefs.enabled && prefs.volume > 0 && prefs.categories[SOUNDS[name].category];
}

type RoutableContext = AudioContext & { sinkId?: unknown; setSinkId?: (id: string) => Promise<void> };

let ctx: RoutableContext | null = null;
/** Rendered once each; the key is theme and name. */
const buffers = new Map<string, AudioBuffer>();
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

function start(c: AudioContext, name: SfxName, { theme, volume }: SfxPrefs): void {
  const key = `${theme}/${name}`;
  let buffer = buffers.get(key);
  if (!buffer) {
    const channels = render(SFX_THEMES[theme], name, c.sampleRate);
    const made = c.createBuffer(channels.length, channels[0]!.length, c.sampleRate);
    channels.forEach((samples, i) => made.copyToChannel(samples, i));
    buffer = made;
    buffers.set(key, buffer);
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
      start(c, name, prefs);
      return;
    }
    // Browsers keep a context suspended until the person has interacted with the page.
    void (c.state === "running" ? Promise.resolve() : c.resume())
      .then(() => route(c, sink))
      .then(() => {
        if (Date.now() - now <= MAX_LATE_MS) start(c, name, prefs);
      })
      .catch(() => undefined);
  } catch {
    // ignore
  }
}
