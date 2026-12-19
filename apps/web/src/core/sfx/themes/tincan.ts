// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Mode, Note, Theme, Voice } from "../synth.js";

/** The name taken literally: a lively tin-can telephone, with swoops, springs, bounces and drum rolls. */

/** A clean hit on the rim of a can: messages. */
const tin: Voice = {
  modes: [
    [1, 1, 1],
    [2.01, 0.5, 0.7],
    [2.76, 0.3, 0.45],
    [4.07, 0.2, 0.3],
    [5.4, 0.15, 0.2],
  ],
  attack: 0.0015,
  release: 0.01,
  hard: true,
  touch: 0.3,
};

/** The string between the cans, plucked a fifth along its length: people and calls. */
const string: Voice = {
  modes: [1, 2, 3, 4, 6, 7, 8, 9].map((k): Mode => {
    return [
      k * Math.sqrt(1 + 0.0004 * k * k),
      Math.abs(Math.sin((k * Math.PI) / 5)) / k ** 0.8,
      1 / (1 + 0.12 * k),
    ];
  }),
  attack: 0.0015,
  release: 0.01,
  hard: true,
  touch: 0.2,
};

/** A knuckle on the bottom of the can, hollow and dry: the controls. */
const knock: Voice = {
  modes: [
    [1, 1, 1.5],
    [1.59, 0.6, 1],
    [2.14, 0.5, 0.8],
    [2.92, 0.4, 0.6],
    [4.15, 0.2, 0.4],
  ],
  attack: 0.0015,
  release: 0.01,
  hard: true,
  touch: 0.35,
};

/** A can that gets shaken; the two lowest modes are almost equal and beat against each other: alerts. */
const clank: Voice = {
  modes: [
    [1, 0.8, 1],
    [1.012, 0.6, 1],
    [2, 0.7, 0.8],
    [2.71, 0.7, 0.7],
    [3.76, 0.5, 0.5],
    [5.18, 0.3, 0.35],
  ],
  attack: 0.0015,
  release: 0.01,
  hard: true,
  touch: 0.5,
};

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

export const tincan: Theme = {
  // One body for every sound: the can itself favours the octave around 1.8 kHz.
  presence: { lift: 1.3, hz: 1800, octaves: 0.7 },
  drive: 2,
  // The walls of the can throw each sound back a few times, quieter each time.
  space: () => ({
    tail: 0.047,
    fade: 0.01,
    reflections: [
      [0.011, 0.22],
      [0.019, 0.16],
      [0.031, 0.1],
      [0.047, 0.06],
    ],
  }),
  sounds: {
    // Two flicks at the can, and it bounces to rest.
    message: {
      voice: tin,
      notes: [n(1047, 0, 0.25, 0.8, -4), n(1568, 0.09, 0.45, 1, -5), ...bounce(1568, 0.25, 0.1, 4, 0.5)],
    },
    mention: {
      voice: tin,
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
      voice: string,
      notes: [
        n(523, 0, 0.4, 0.8, -3),
        n(659, 0.06, 0.4, 0.85, -3),
        n(784, 0.12, 0.4, 0.9, -3),
        n(1047, 0.2, 0.65, 1, -12, 0.8),
      ],
    },
    voiceLeave: {
      voice: string,
      notes: [
        n(1047, 0, 0.35, 0.9),
        n(784, 0.06, 0.35, 0.9, 3),
        n(659, 0.12, 0.35, 0.9, 3),
        n(392, 0.2, 0.65, 1, 14, 0.8),
      ],
    },
    // Someone twangs the string on their way in, or lets go of it.
    peerJoin: {
      voice: string,
      notes: [n(587, 0, 0.25, 0.8, -5), n(880, 0.11, 0.6, 1, -9, 0.9)],
    },
    peerLeave: {
      voice: string,
      notes: [n(880, 0, 0.25, 0.8, 3), n(494, 0.11, 0.6, 1, 12, 0.9)],
    },
    // A lid clapped on with a short rattle, a lid popped off.
    muteOn: {
      voice: knock,
      notes: [n(988, 0, 0.1, 0.7), n(523, 0.06, 0.2, 1, 8), ...bounce(740, 0.13, 0.04, 2, 0.35)],
    },
    muteOff: {
      voice: knock,
      notes: [n(523, 0, 0.1, 0.8), n(1109, 0.06, 0.24, 1, -12)],
    },
    // The can goes over your head, and comes off again.
    deafenOn: {
      voice: knock,
      notes: [n(784, 0, 0.12, 0.8, 4), n(587, 0.08, 0.12, 0.9, 4), n(349, 0.16, 0.34, 1, 14, 0.5)],
    },
    deafenOff: {
      voice: knock,
      notes: [n(440, 0, 0.12, 0.8, -4), n(587, 0.08, 0.12, 0.9, -4), n(988, 0.16, 0.34, 1, -14, 0.5)],
    },
    // Drum roll, curtain up; curtain down, and the can tumbles away.
    shareStart: {
      voice: knock,
      notes: [...roll(698, 0, 0.26, 6), n(1047, 0.29, 0.34, 1, -7)],
    },
    shareStop: {
      voice: knock,
      notes: [n(1047, 0, 0.3, 1, 7), ...bounce(698, 0.12, 0.13, 6, 0.9)],
    },
    pttOpen: { voice: knock, notes: [n(1175, 0, 0.14, 1, -9)] },
    pttClose: { voice: knock, notes: [n(740, 0, 0.16, 1, 9)] },
    // The string snaps and the can falls down the stairs.
    disconnected: {
      voice: clank,
      notes: [
        n(988, 0, 0.3, 1, 5, 0.6),
        n(740, 0.18, 0.3, 0.95, 5, 0.6),
        n(554, 0.34, 0.3, 0.95, 5, 0.6),
        n(330, 0.5, 0.58, 1, 17, 1.2),
      ],
    },
    // Impatient raps on your can, and it springs back.
    nudge: {
      voice: clank,
      notes: [...roll(988, 0, 0.36, 6), n(1319, 0.4, 0.7, 1, -12, 1.5)],
    },
    // A dull clunk, and a wonky one.
    error: {
      voice: clank,
      notes: [n(466, 0, 0.2, 0.9, 4), n(311, 0.13, 0.5, 1, 9, 1.2)],
    },
  },
};
