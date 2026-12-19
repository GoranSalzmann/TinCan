// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Theme } from "../synth.js";
import { classic } from "./classic.js";
import { fryer } from "./fryer.js";
import { felt } from "./felt.js";
import { hall } from "./hall.js";
import { tincan } from "./tincan.js";

/** The sound themes in the order the settings show them. Names and descriptions are in the catalogue (`sfx.theme.*`). */
export const SFX_THEMES = { felt, hall, tincan, fryer, classic } as const satisfies Record<string, Theme>;
export type SfxThemeName = keyof typeof SFX_THEMES;
export const SFX_THEME_NAMES = Object.keys(SFX_THEMES) as SfxThemeName[];
