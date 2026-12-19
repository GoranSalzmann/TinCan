// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Note } from "../synth.js";

/** Notes of one key, D. Two sounds that meet still sound like they belong together. */
export const PITCH = {
  D4: 293.66,
  F4: 349.23,
  A4: 440,
  D5: 587.33,
  E5: 659.26,
  F5: 698.46,
  A5: 880,
  B5: 987.77,
  D6: 1174.66,
  E6: 1318.51,
  Fs6: 1479.98,
  A6: 1760,
} as const;

export const n = (pitch: keyof typeof PITCH, at: number, dur: number, hit = 1): Note => ({
  f: PITCH[pitch],
  at,
  dur,
  hit,
});
