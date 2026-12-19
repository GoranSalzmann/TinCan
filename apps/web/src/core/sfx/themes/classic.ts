// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Note, Theme, Voice } from "../synth.js";

/**
 * The sounds Tin Can had up to 2.1: plain tones with the same notes and rhythm. They were too quiet to notice, so they
 * now have the levels of the other themes, and each note keeps its strength until shortly before its end.
 */
const RING = 2.5;
const sine: Voice = { modes: [[1, 1, RING]], attack: 0.008, release: 0.01 };
const triangle: Voice = {
  modes: [
    [1, 1, RING],
    [3, -1 / 9, RING],
    [5, 1 / 25, RING],
    [7, -1 / 49, RING],
  ],
  attack: 0.008,
  release: 0.01,
};

const n = (f: number, at: number, dur: number, voice?: Voice): Note => ({
  f,
  at,
  dur,
  ...(voice ? { voice } : {}),
});

export const classic: Theme = {
  // Plain tones sound softer than rich ones at the same peak.
  trim: 1.1,
  space: () => ({ tail: 0, fade: 0.005 }),
  sounds: {
    message: { voice: sine, notes: [n(784, 0, 0.12), n(1047, 0.07, 0.16)] },
    mention: { voice: sine, notes: [n(880, 0, 0.12), n(1175, 0.08, 0.12), n(1568, 0.16, 0.22)] },
    voiceJoin: { voice: sine, notes: [n(523, 0, 0.14), n(659, 0.1, 0.14), n(784, 0.2, 0.24)] },
    voiceLeave: { voice: sine, notes: [n(784, 0, 0.14), n(659, 0.1, 0.14), n(523, 0.2, 0.24)] },
    peerJoin: { voice: sine, notes: [n(659, 0, 0.1), n(880, 0.07, 0.16)] },
    peerLeave: { voice: sine, notes: [n(659, 0, 0.1), n(494, 0.07, 0.16)] },
    muteOn: { voice: sine, notes: [n(740, 0, 0.07), n(494, 0.05, 0.1)] },
    muteOff: { voice: sine, notes: [n(494, 0, 0.07), n(740, 0.05, 0.1)] },
    deafenOn: { voice: sine, notes: [n(740, 0, 0.07), n(554, 0.06, 0.07), n(392, 0.12, 0.12)] },
    deafenOff: { voice: sine, notes: [n(392, 0, 0.07), n(554, 0.06, 0.07), n(740, 0.12, 0.12)] },
    shareStart: { voice: triangle, notes: [n(587, 0, 0.09), n(880, 0.07, 0.15)] },
    shareStop: { voice: triangle, notes: [n(880, 0, 0.09), n(587, 0.07, 0.15)] },
    disconnected: { voice: triangle, notes: [n(440, 0, 0.16), n(330, 0.14, 0.16), n(247, 0.28, 0.3)] },
    nudge: { voice: triangle, notes: [n(988, 0, 0.08), n(988, 0.12, 0.08), n(1319, 0.24, 0.18, sine)] },
    error: { voice: triangle, notes: [n(311, 0, 0.1), n(233, 0.09, 0.2)] },
    pttOpen: { voice: sine, notes: [n(880, 0, 0.08)] },
    pttClose: { voice: sine, notes: [n(587, 0, 0.08)] },
  },
};
