// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Note, Theme, Voice } from "../synth.js";

/**
 * A fast-food kitchen at rush hour: fry timers and order screens that want something, now. Every pattern here is our own;
 * nothing is taken from a recording.
 */

/** A cheap beeper: odd overtones like a square wave, with the sharpest ones held back, and no decay at all. */
const beeper: Voice = {
  modes: [
    [1, 1, 40],
    [3, 0.28, 40],
    [5, 0.12, 40],
    [7, 0.05, 40],
  ],
  attack: 0.002,
  release: 0.005,
};

const n = (f: number, at: number, dur: number): Note => ({ f, at, dur });

/** The same beep again and again. */
const beeps = (f: number, at: number, count: number, dur: number, every: number): Note[] =>
  Array.from({ length: count }, (_, i) => n(f, at + i * every, dur));

export const fryer: Theme = {
  // A beeper has no quiet part, so at the same peak it would be much louder than the other themes.
  trim: 0.6,
  // Steel and tiles, close by.
  space: () => ({
    tail: 0.04,
    fade: 0.02,
    reflections: [
      [0.009, 0.16],
      [0.023, 0.1],
      [0.037, 0.06],
    ],
  }),
  sounds: {
    message: { voice: beeper, notes: beeps(1760, 0, 2, 0.08, 0.13) },
    mention: {
      voice: beeper,
      notes: [...beeps(1760, 0, 3, 0.08, 0.12), ...beeps(2217, 0.44, 3, 0.08, 0.12)],
    },
    voiceJoin: { voice: beeper, notes: [n(988, 0, 0.09), n(1319, 0.11, 0.09), n(1760, 0.22, 0.2)] },
    voiceLeave: { voice: beeper, notes: [n(1760, 0, 0.09), n(1319, 0.11, 0.09), n(988, 0.22, 0.2)] },
    peerJoin: { voice: beeper, notes: [n(1319, 0, 0.09), n(1760, 0.11, 0.14)] },
    peerLeave: { voice: beeper, notes: [n(1319, 0, 0.09), n(988, 0.11, 0.14)] },
    muteOn: { voice: beeper, notes: [n(1175, 0, 0.06), n(784, 0.07, 0.09)] },
    muteOff: { voice: beeper, notes: [n(784, 0, 0.06), n(1175, 0.07, 0.09)] },
    deafenOn: { voice: beeper, notes: [n(1175, 0, 0.06), n(880, 0.08, 0.06), n(587, 0.16, 0.12)] },
    deafenOff: { voice: beeper, notes: [n(587, 0, 0.06), n(880, 0.08, 0.06), n(1175, 0.16, 0.12)] },
    shareStart: { voice: beeper, notes: [...beeps(1047, 0, 2, 0.06, 0.1), n(1568, 0.2, 0.16)] },
    shareStop: { voice: beeper, notes: [...beeps(1568, 0, 2, 0.06, 0.1), n(1047, 0.2, 0.16)] },
    pttOpen: { voice: beeper, notes: [n(1568, 0, 0.06)] },
    pttClose: { voice: beeper, notes: [n(1047, 0, 0.06)] },
    // The freezer door is open.
    disconnected: {
      voice: beeper,
      notes: [0, 1, 2].flatMap((i) => [n(1480, i * 0.32, 0.15), n(1109, i * 0.32 + 0.16, 0.15)]),
    },
    // The fries are done. They have been done for a while.
    nudge: { voice: beeper, notes: beeps(1976, 0, 8, 0.065, 0.11) },
    error: { voice: beeper, notes: beeps(440, 0, 2, 0.14, 0.2) },
  },
};
