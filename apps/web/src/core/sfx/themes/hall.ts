// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Note, Space, Theme, Voice } from "../synth.js";
import { SOUNDS } from "../sounds.js";
import { n, type PITCH } from "./pitch.js";

/** Warm and wide: the felt mallet, lower and in open intervals, over a bed of low strings in a large dark hall. */

/** Clear and open: messages. */
const glass: Voice = {
  modes: [
    [1, 1, 1],
    [2, 0.45, 0.7],
    [3, 0.12, 0.4],
    [4, 0.12, 0.25],
  ],
  attack: 0.006,
  release: 0.03,
  touch: 0.03,
};

/** Round and warm: people and calls. */
const wood: Voice = {
  modes: [
    [1, 1, 1],
    [2, 0.55, 0.8],
    [3, 0.18, 0.45],
    [4, 0.25, 0.3],
  ],
  attack: 0.009,
  release: 0.03,
  touch: 0.03,
};

/** Short and tactile, like a well-made switch: the controls. */
const touch: Voice = {
  modes: [
    [1, 1, 1],
    [2, 0.65, 0.8],
    [4, 0.35, 0.45],
  ],
  attack: 0.004,
  release: 0.02,
  touch: 0.1,
};

/** Fuller, with more of the middle overtones: alerts. */
const horn: Voice = {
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
};

/** The bed: it swells in under the notes. Each overtone is doubled a hair apart, like several players on one line. */
const strings: Voice = {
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
};

/** A low string note under the melody. */
const bed = (pitch: keyof typeof PITCH, at: number, dur: number, hit: number): Note => ({
  ...n(pitch, at, dur, hit),
  voice: strings,
});

const walls = {
  predelay: 0.014,
  damping: 4000,
  cross: 0.25,
  echoes: [
    [0.0297, 0.0331, 0.0371, 0.0411, 0.0437, 0.0473],
    [0.0283, 0.0319, 0.0359, 0.0397, 0.0451, 0.0487],
  ],
  diffusion: [0.0113, 0.0067, 0.0023],
} as const;
/** For what happens around the person. */
const large: Space = { tail: 0.9, fade: 0.45, reverb: { ...walls, amount: 0.6, decay: 1.6 } };
/** For the answer to their own click, which must stay crisp. */
const small: Space = { tail: 0.3, fade: 0.15, reverb: { ...walls, amount: 0.5, decay: 0.5 } };

export const hall: Theme = {
  presence: { lift: 0.8, hz: 2000, octaves: 0.8 },
  drive: 1.8,
  space: (name) => (SOUNDS[name].category === "controls" ? small : large),
  sounds: {
    message: {
      voice: glass,
      notes: [bed("A4", 0, 0.8, 0.3), n("A5", 0, 0.5, 0.8), n("E6", 0.11, 0.8)],
    },
    // The message opened up into a full chord over two octaves.
    mention: {
      voice: glass,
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
      voice: wood,
      notes: [
        bed("D4", 0, 0.95, 0.45),
        bed("A4", 0.05, 0.9, 0.3),
        n("D5", 0, 0.5, 0.8),
        n("A5", 0.12, 0.5, 0.9),
        n("D6", 0.24, 0.7),
      ],
    },
    voiceLeave: {
      voice: wood,
      notes: [bed("D4", 0.1, 0.85, 0.45), n("D6", 0, 0.4, 0.9), n("A5", 0.12, 0.5, 0.9), n("D5", 0.24, 0.7)],
    },
    peerJoin: {
      voice: wood,
      notes: [bed("D4", 0, 0.75, 0.3), n("D5", 0, 0.4, 0.8), n("A5", 0.13, 0.65)],
    },
    peerLeave: {
      voice: wood,
      notes: [bed("D4", 0, 0.75, 0.3), n("A5", 0, 0.4, 0.8), n("D5", 0.13, 0.65)],
    },
    muteOn: {
      voice: touch,
      notes: [n("A5", 0, 0.14, 0.8), n("E5", 0.07, 0.26)],
    },
    muteOff: {
      voice: touch,
      notes: [n("E5", 0, 0.14, 0.8), n("A5", 0.07, 0.26)],
    },
    deafenOn: {
      voice: touch,
      notes: [n("A5", 0, 0.14, 0.8), n("E5", 0.08, 0.14, 0.9), n("A4", 0.16, 0.36)],
    },
    deafenOff: {
      voice: touch,
      notes: [n("A4", 0, 0.14, 0.8), n("E5", 0.08, 0.14, 0.9), n("A5", 0.16, 0.36)],
    },
    // A whole octave: the curtain opens, the curtain closes.
    shareStart: {
      voice: touch,
      notes: [bed("D4", 0, 0.6, 0.3), n("D5", 0, 0.25, 0.8), n("D6", 0.12, 0.5)],
    },
    shareStop: {
      voice: touch,
      notes: [bed("D4", 0, 0.6, 0.3), n("D6", 0, 0.25, 0.8), n("D5", 0.12, 0.5)],
    },
    pttOpen: { voice: touch, notes: [n("D6", 0, 0.16)] },
    pttClose: { voice: touch, notes: [n("A5", 0, 0.16)] },
    // The call's own notes, turned to minor.
    disconnected: {
      voice: horn,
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
      voice: horn,
      notes: [
        bed("D4", 0.1, 1.2, 0.4),
        bed("A4", 0.2, 1.1, 0.3),
        n("A5", 0, 0.22, 0.85),
        n("A5", 0.15, 0.22, 0.9),
        n("D6", 0.3, 1),
      ],
    },
    error: {
      voice: horn,
      notes: [n("F5", 0, 0.22, 0.85), n("E5", 0.15, 0.5)],
    },
  },
};
