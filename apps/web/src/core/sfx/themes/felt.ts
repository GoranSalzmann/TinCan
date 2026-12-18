// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Theme, Voice } from "../synth.js";
import { n } from "./pitch.js";

/**
 * The default: one calm instrument in four registers, a felt mallet on glass and wood, in a small dark room. The
 * overtones are in tune and the high ones fade first, so a note opens bright and settles warm.
 */

/** Clear and open: messages. */
const glass: Voice = {
  modes: [
    [1, 1, 1],
    [2, 0.35, 0.65],
    [3, 0.14, 0.4],
    [4, 0.12, 0.25],
  ],
  attack: 0.004,
  release: 0.02,
  touch: 0.04,
};

/** Round and warm: people and calls. */
const wood: Voice = {
  modes: [
    [1, 1, 1],
    [2, 0.5, 0.8],
    [3, 0.16, 0.45],
    [4, 0.28, 0.3],
  ],
  attack: 0.007,
  release: 0.02,
  touch: 0.04,
};

/** Short and tactile, like a well-made switch: the controls. */
const touch: Voice = {
  modes: [
    [1, 1, 1],
    [2, 0.65, 0.8],
    [4, 0.4, 0.45],
  ],
  attack: 0.003,
  release: 0.02,
  touch: 0.12,
};

/** Fuller, with more of the middle overtones: alerts. */
const brass: Voice = {
  modes: [
    [1, 1, 1],
    [2, 0.7, 0.9],
    [3, 0.45, 0.7],
    [4, 0.28, 0.5],
    [5, 0.12, 0.35],
  ],
  attack: 0.006,
  release: 0.02,
  touch: 0.04,
};

export const felt: Theme = {
  presence: { lift: 0.8, hz: 2000, octaves: 0.8 },
  drive: 1.4,
  space: () => ({
    tail: 0.3,
    fade: 0.15,
    reverb: {
      amount: 0.5,
      decay: 0.45,
      predelay: 0,
      damping: 3500,
      cross: 0,
      echoes: [
        [0.0297, 0.0371, 0.0411, 0.0437],
        [0.0309, 0.0353, 0.0397, 0.0451],
      ],
      diffusion: [0.005, 0.0017],
    },
  }),
  sounds: {
    message: {
      voice: glass,
      notes: [n("D6", 0, 0.4, 0.8), n("A6", 0.09, 0.6)],
    },
    // The message opened up into a full chord.
    mention: {
      voice: glass,
      notes: [n("D6", 0, 0.35, 0.8), n("Fs6", 0.1, 0.35, 0.85), n("A6", 0.2, 0.85), n("D5", 0.2, 0.85, 0.25)],
    },
    voiceJoin: {
      voice: wood,
      notes: [n("D5", 0, 0.5, 0.8), n("A5", 0.1, 0.5, 0.9), n("D6", 0.2, 0.6)],
    },
    voiceLeave: {
      voice: wood,
      notes: [n("D6", 0, 0.4, 0.9), n("A5", 0.1, 0.5, 0.9), n("D5", 0.2, 0.6)],
    },
    peerJoin: {
      voice: wood,
      notes: [n("A5", 0, 0.35, 0.8), n("D6", 0.11, 0.55)],
    },
    peerLeave: {
      voice: wood,
      notes: [n("D6", 0, 0.35, 0.8), n("A5", 0.11, 0.55)],
    },
    muteOn: {
      voice: touch,
      notes: [n("A5", 0, 0.14, 0.8), n("E5", 0.07, 0.24)],
    },
    muteOff: {
      voice: touch,
      notes: [n("E5", 0, 0.14, 0.8), n("A5", 0.07, 0.24)],
    },
    deafenOn: {
      voice: touch,
      notes: [n("A5", 0, 0.14, 0.8), n("E5", 0.08, 0.14, 0.9), n("A4", 0.16, 0.32)],
    },
    deafenOff: {
      voice: touch,
      notes: [n("A4", 0, 0.14, 0.8), n("E5", 0.08, 0.14, 0.9), n("A5", 0.16, 0.32)],
    },
    // A whole octave: the curtain opens, the curtain closes.
    shareStart: {
      voice: touch,
      notes: [n("D5", 0, 0.25, 0.8), n("D6", 0.12, 0.45)],
    },
    shareStop: {
      voice: touch,
      notes: [n("D6", 0, 0.25, 0.8), n("D5", 0.12, 0.45)],
    },
    pttOpen: { voice: touch, notes: [n("D6", 0, 0.16)] },
    pttClose: { voice: touch, notes: [n("A5", 0, 0.16)] },
    // The call's own notes, turned to minor.
    disconnected: {
      voice: brass,
      notes: [n("A5", 0, 0.4, 0.9), n("F5", 0.17, 0.4, 0.95), n("D5", 0.34, 0.75)],
    },
    // Two polite knocks and an answer.
    nudge: {
      voice: brass,
      notes: [n("B5", 0, 0.2, 0.85), n("B5", 0.14, 0.2, 0.85), n("Fs6", 0.28, 0.8)],
    },
    error: {
      voice: brass,
      notes: [n("F5", 0, 0.2, 0.85), n("E5", 0.14, 0.45)],
    },
  },
};
