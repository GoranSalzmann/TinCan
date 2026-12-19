// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo } from "react";
import { useT, type MessageKey } from "../../core/i18n/index.js";
import { playSfx, useSfxPrefs } from "../../core/sfx/sfx.js";
import { render } from "../../core/sfx/synth.js";
import { SFX_THEME_NAMES, SFX_THEMES, type SfxThemeName } from "../../core/sfx/themes/index.js";

const BARS = 48;
/** All themes share one time scale, so the picture also shows how long each one rings. */
const SECONDS = 2.2;
const RATE = 8000;

/** The loudness of a theme's mention sound over time, as bar heights 0…1. Drawn from the real sound. */
function outline(theme: SfxThemeName): number[] {
  const samples = render(SFX_THEMES[theme], "mention", RATE)[0]!;
  const size = (SECONDS * RATE) / BARS;
  const bars = Array.from({ length: BARS }, (_, i) =>
    samples.slice(i * size, (i + 1) * size).reduce((m, x) => Math.max(m, Math.abs(x)), 0),
  );
  const top = Math.max(...bars);
  return bars.map((x) => x / top);
}

function Outline({ theme }: { theme: SfxThemeName }) {
  const bars = useMemo(() => outline(theme), [theme]);
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${BARS * 4} 48`}
      preserveAspectRatio="none"
      className="h-12 w-full rounded-md bg-bg-sunken fill-text-muted"
    >
      {bars.map((x, i) => {
        const h = Math.max(1.5, x * 38);
        return <rect key={i} x={i * 4 + 1} y={24 - h / 2} width={2} height={h} rx={1} />;
      })}
    </svg>
  );
}

/** The sound themes as cards, like the visual themes. Choosing one plays its mention sound. */
export function SfxThemePicker() {
  const t = useT();
  const { prefs, set } = useSfxPrefs();
  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="text-sm font-medium">{t("sfx.theme")}</div>
        <p className="text-xs text-text-muted">{t("sfx.theme.description")}</p>
      </div>
      <div
        role="radiogroup"
        aria-label={t("sfx.theme")}
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${prefs.enabled ? "" : "opacity-50"}`}
      >
        {SFX_THEME_NAMES.map((v) => (
          <label
            key={v}
            className="flex cursor-pointer flex-col gap-2.5 rounded-lg border border-border bg-bg-elevated p-2.5 hover:border-text-muted has-checked:border-accent has-checked:outline-1 has-checked:outline-accent has-disabled:cursor-not-allowed has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              name="sfx-theme"
              className="sr-only"
              checked={prefs.theme === v}
              disabled={!prefs.enabled}
              onChange={() => {
                set({ theme: v });
                playSfx("mention", { force: true });
              }}
            />
            <Outline theme={v} />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold">{t(`sfx.theme.${v}` as MessageKey)}</span>
              <span className="text-xs text-text-muted">{t(`sfx.theme.${v}.description` as MessageKey)}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
