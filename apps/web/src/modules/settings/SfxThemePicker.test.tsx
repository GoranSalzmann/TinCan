// SPDX-License-Identifier: AGPL-3.0-or-later
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Sfx from "../../core/sfx/sfx.js";
import { DEFAULT_SFX_PREFS, playSfx, useSfxPrefs } from "../../core/sfx/sfx.js";
import { SfxThemePicker } from "./SfxThemePicker.js";

vi.mock("../../core/sfx/sfx.js", async (original) => ({
  ...(await original<typeof Sfx>()),
  playSfx: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  useSfxPrefs.setState({ prefs: DEFAULT_SFX_PREFS });
});

describe("sound theme picker", () => {
  it("offers the themes with felt chosen at first", () => {
    render(<SfxThemePicker />);
    expect(screen.getByRole("radiogroup", { name: "Sound theme" })).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(5);
    expect(screen.getByRole("radio", { name: /^Felt/ })).toBeChecked();
    for (const name of [/^Concert hall/, /^Tin can/, /^Fry station/, /^Classic/]) {
      expect(screen.getByRole("radio", { name })).not.toBeChecked();
    }
  });

  it("saves the chosen theme and then plays it", () => {
    let heard: string | undefined;
    vi.mocked(playSfx).mockImplementation(() => {
      heard = useSfxPrefs.getState().prefs.theme;
    });
    render(<SfxThemePicker />);
    fireEvent.click(screen.getByRole("radio", { name: /^Concert hall/ }));
    expect(screen.getByRole("radio", { name: /^Concert hall/ })).toBeChecked();
    expect(playSfx).toHaveBeenCalledExactlyOnceWith("mention", { force: true });
    expect(heard).toBe("hall");
  });

  it("is off while interface sounds are off", () => {
    useSfxPrefs.setState({ prefs: { ...DEFAULT_SFX_PREFS, enabled: false } });
    render(<SfxThemePicker />);
    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
  });
});
