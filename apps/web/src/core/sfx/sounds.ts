// SPDX-License-Identifier: AGPL-3.0-or-later

/** Which switch in the settings a sound belongs to. */
export type SfxCategory = "messages" | "voice" | "controls" | "alerts";

/**
 * How hard a sound asks for attention, as its peak at full volume. `high` is for things the person must not miss,
 * `low` confirms something they just did themselves and are waiting to hear. Two sounds at once still fit below 1, so
 * nothing clips; playSfx never lets more than two run.
 */
export const LEVELS = { high: 0.45, normal: 0.34, low: 0.3 } as const;
export type SfxLevel = keyof typeof LEVELS;

/** Every sound the app makes. What it means and how loud it is are the same in every theme; only the theme's notes differ. */
export const SOUNDS = {
  message: { category: "messages", level: "normal" },
  mention: { category: "messages", level: "high" },
  voiceJoin: { category: "voice", level: "normal" },
  voiceLeave: { category: "voice", level: "normal" },
  peerJoin: { category: "voice", level: "normal" },
  peerLeave: { category: "voice", level: "normal" },
  muteOn: { category: "controls", level: "low" },
  muteOff: { category: "controls", level: "low" },
  deafenOn: { category: "controls", level: "low" },
  deafenOff: { category: "controls", level: "low" },
  shareStart: { category: "controls", level: "low" },
  shareStop: { category: "controls", level: "low" },
  // Push to talk fires on every key press, so themes keep these to a single short note. Their own switch is in the
  // voice settings.
  pttOpen: { category: "controls", level: "low" },
  pttClose: { category: "controls", level: "low" },
  disconnected: { category: "alerts", level: "high" },
  nudge: { category: "alerts", level: "high" },
  error: { category: "alerts", level: "normal" },
} as const satisfies Record<string, { category: SfxCategory; level: SfxLevel }>;
export type SfxName = keyof typeof SOUNDS;
