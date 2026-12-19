// SPDX-License-Identifier: AGPL-3.0-or-later
import { LEVELS, SOUNDS, type SfxName } from "./sounds.js";

/**
 * The instrument behind every sound theme. Sounds are synthesised from a few short notes, so there are no asset files
 * to ship, license or cache, and plain arithmetic instead of a graph of audio nodes lets the tests measure what people
 * hear.
 */

/** One overtone: its pitch relative to the note, its strength, and how long it rings relative to the note. */
export type Mode = readonly [ratio: number, amp: number, ring: number];

export interface Voice {
  modes: readonly Mode[];
  /** Seconds until a note is fully there. A few soft milliseconds are the difference between felt and plastic. */
  attack: number;
  /** Seconds over which the end of a note lets go. */
  release: number;
  /** Strength of the noise of the touch itself. */
  touch?: number;
  /** The touch is a nail on metal instead of a finger on felt. */
  hard?: boolean;
}

export interface Note {
  /** Frequency in Hz. */
  f: number;
  /** Start offset in seconds. */
  at: number;
  /** Length in seconds, until it has died away. */
  dur: number;
  /** How hard it is played, 0…1; 1 when left out. */
  hit?: number;
  /** Semitones away from `f` where the note starts before it swoops in: negative comes from below. */
  slide?: number;
  /** Semitones the pitch swings around `f`, like a spring. */
  wobble?: number;
  /** Who plays it, when it is not the melody's own voice. */
  voice?: Voice;
}

export interface Melody {
  voice: Voice;
  /** The last note is the one the sound lands on. */
  notes: readonly Note[];
}

/** The place a sound is heard in. */
export interface Space {
  /** Seconds kept after the last note. */
  tail: number;
  /** Seconds at the end over which everything fades out. */
  fade: number;
  /** A few single reflections, [delay in seconds, strength]: the walls of something small. */
  reflections?: readonly (readonly [number, number])[];
  reverb?: Reverb;
}

export interface Reverb {
  /** How much of the room is heard next to the notes. */
  amount: number;
  /** Seconds in which the room loses 60 dB. */
  decay: number;
  /** The room answers this many seconds after the note, which keeps the note clear and the room large. */
  predelay: number;
  /** Hz above which the walls swallow the sound. */
  damping: number;
  /** How much of one ear's room reaches the other. */
  cross: number;
  /** Echo paths in seconds, one list per ear. Not multiples of each other, so the room has no pitch of its own. */
  echoes: readonly [readonly number[], readonly number[]];
  /** Delays in seconds of the all-pass filters that blur the echoes. */
  diffusion: readonly number[];
}

export interface Theme {
  sounds: Record<SfxName, Melody>;
  space: (name: SfxName) => Space;
  /** A lift where a sound is noticed first: between 1 and 4 kHz laptop speakers are strong and speech leaves room. */
  presence?: { lift: number; hz: number; octaves: number };
  /** Soft saturation: warmth, and it rounds the loudest instant so the note itself can be fuller. Off when left out. */
  drive?: number;
  /** Evens out the themes, so that each is about as loud: a factor on the level of every sound, 1 when left out. */
  trim?: number;
}

const TOUCH_S = { soft: 0.006, hard: 0.004 } as const;
/** A slide has covered two thirds of its way after this share of the note, while the note is still loud. */
const SLIDE = 0.12;
const WOBBLE_HZ = 11;
/** The pitch of a moving note is recalculated every so many samples; finer steps cannot be heard. */
const PITCH_STEP = 32;

/** Noise that is the same on every render, so a sound never changes between plays. */
function noise(seed: number): () => number {
  let x = seed;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) | 0;
    return x / 2 ** 31;
  };
}

/** Adds one decaying overtone of constant pitch: a point that turns and shrinks, much cheaper than Math.sin. */
function ring(out: Float32Array, level: number, step: number, decay: number): void {
  const turnX = decay * Math.cos(step);
  const turnY = decay * Math.sin(step);
  let x = level;
  let y = 0;
  for (let i = 0; i < out.length; i++) {
    out[i]! += y;
    const nextX = x * turnX - y * turnY;
    y = x * turnY + y * turnX;
    x = nextX;
  }
}

/** The same with a pitch that moves; `pitch` is relative to the note. */
function ringMoving(
  out: Float32Array,
  level: number,
  step: number,
  decay: number,
  pitch: (i: number) => number,
): void {
  let phase = 0;
  let turn = 0;
  for (let i = 0; i < out.length; i++) {
    out[i]! += level * Math.sin(phase);
    if (i % PITCH_STEP === 0) turn = step * pitch(i);
    phase += turn;
    level *= decay;
  }
}

function addNote(out: Float32Array, voice: Voice, note: Note, theme: Theme, sampleRate: number): void {
  const { hit = 1, slide = 0, wobble = 0 } = note;
  const first = Math.round(note.at * sampleRate);
  const sum = new Float32Array(Math.min(Math.floor(note.dur * sampleRate), out.length - first));
  const pitch = (i: number): number => {
    const t = i / sampleRate;
    const away = slide * Math.exp(-t / (note.dur * SLIDE));
    return 2 ** ((away + wobble * Math.sin(2 * Math.PI * WOBBLE_HZ * t)) / 12);
  };
  const moves = slide !== 0 || wobble !== 0;
  const highest = 2 ** ((Math.max(0, slide) + wobble) / 12);
  for (const [ratio, amp, length] of voice.modes) {
    const f = note.f * ratio;
    // Overtones a low sample rate cannot hold (a headset in call mode may run at 16 kHz) would fold back as noise.
    if (f * highest >= sampleRate / 2) continue;
    const p = theme.presence;
    const presence = p ? 1 + p.lift * Math.exp(-((Math.log2(f / p.hz) / p.octaves) ** 2)) : 1;
    const decay = Math.exp(-3.5 / (note.dur * length * sampleRate));
    const step = (2 * Math.PI * f) / sampleRate;
    if (moves) ringMoving(sum, amp * presence * hit, step, decay, pitch);
    else ring(sum, amp * presence * hit, step, decay);
  }
  if (voice.touch) {
    const next = noise(Math.round(note.f));
    const seconds = voice.hard ? TOUCH_S.hard : TOUCH_S.soft;
    const soften = 1 - Math.exp((-2 * Math.PI * 2500) / sampleRate);
    let last = 0;
    for (let i = 0; i < Math.min(sum.length, seconds * 6 * sampleRate); i++) {
      const x = next();
      // Hard keeps only the changes, a click; soft rounds the top off.
      const y = voice.hard ? x - last : last + soften * (x - last);
      last = voice.hard ? x : y;
      sum[i]! += voice.touch * hit * y * Math.exp(-i / (seconds * sampleRate));
    }
  }
  const smooth = (x: number) => (x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x));
  const rise = voice.attack * sampleRate;
  const release = voice.release * sampleRate;
  for (let i = 0; i < sum.length; i++) {
    out[first + i]! += sum[i]! * smooth(i / rise) * smooth((sum.length - i) / release);
  }
}

/** One ear of a dark room: damped echoes side by side, blurred by all-pass filters (Schroeder's reverb). */
function reverberate(
  dry: Float32Array,
  echoes: readonly number[],
  r: Reverb,
  sampleRate: number,
): Float32Array {
  let out = new Float32Array(dry.length);
  const before = Math.round(r.predelay * sampleRate);
  const damp = 1 - Math.exp((-2 * Math.PI * r.damping) / sampleRate);
  for (const seconds of echoes) {
    const d = Math.round(seconds * sampleRate);
    const feedback = 10 ** ((-3 * seconds) / r.decay);
    const line = new Float32Array(dry.length);
    let dark = 0;
    for (let i = 0; i < dry.length; i++) {
      const back = i >= d ? line[i - d]! : 0;
      dark += damp * (back - dark);
      line[i] = (i >= before ? dry[i - before]! : 0) + feedback * dark;
      out[i]! += back / echoes.length;
    }
  }
  for (const seconds of r.diffusion) {
    const d = Math.round(seconds * sampleRate);
    const next = new Float32Array(out.length);
    for (let i = 0; i < out.length; i++) {
      next[i] = -0.6 * out[i]! + (i >= d ? out[i - d]! + 0.6 * next[i - d]! : 0);
    }
    out = next;
  }
  return out;
}

/**
 * Left and right in this space. The notes stay in the middle and only the room differs between the ears: wide on
 * headphones, intact on one speaker. Without a reverb one channel is enough.
 */
function place(dry: Float32Array, space: Space, sampleRate: number): Float32Array[] {
  const near = dry.slice();
  for (const [seconds, strength] of space.reflections ?? []) {
    const d = Math.round(seconds * sampleRate);
    for (let i = d; i < near.length; i++) near[i]! += strength * dry[i - d]!;
  }
  const r = space.reverb;
  if (!r) return [near];
  const wet = r.echoes.map((echoes) => reverberate(dry, echoes, r, sampleRate));
  return wet.map((own, side) => {
    const other = wet[1 - side]!;
    return near.map((x, i) => x + r.amount * ((1 - r.cross) * own[i]! + r.cross * other[i]!));
  });
}

const peakOf = (channels: readonly Float32Array[]): number =>
  channels.reduce((m, x) => x.reduce((k, v) => Math.max(k, Math.abs(v)), m), 0);

/** The samples of one sound at full volume, one array per channel, scaled so the loudest one is exactly its level. */
export function render(theme: Theme, name: SfxName, sampleRate: number): Float32Array<ArrayBuffer>[] {
  const { voice, notes } = theme.sounds[name];
  const space = theme.space(name);
  const length = Math.ceil((Math.max(...notes.map((x) => x.at + x.dur)) + space.tail) * sampleRate) + 1;
  const dry = new Float32Array(length);
  for (const note of notes) addNote(dry, note.voice ?? voice, note, theme, sampleRate);
  const fade = space.fade * sampleRate;
  const channels = place(dry, space, sampleRate).map((c) =>
    c.map((x, i) => x * Math.min(1, (length - 1 - i) / fade)),
  );
  const loudest = peakOf(channels);
  const { drive = 0, trim = 1 } = theme;
  const peak = LEVELS[SOUNDS[name].level] * trim;
  const shape = (x: number) => (drive > 0 ? Math.tanh(drive * x) / Math.tanh(drive) : x);
  return channels.map((c) => new Float32Array(c.map((x) => peak * shape(x / loudest))));
}
