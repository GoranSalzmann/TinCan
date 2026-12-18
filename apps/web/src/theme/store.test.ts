// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SKIN_NAMES } from "./tokens.js";

const KEY = "tincan.appearance";

/** The store reads localStorage when the module loads, so a fresh import is what a page reload does. */
async function reload() {
  vi.resetModules();
  const store = await import("./store.js");
  store.initAppearance();
  return store.useAppearance;
}

describe("appearance", () => {
  const root = document.documentElement;
  beforeEach(() => {
    localStorage.clear();
    delete root.dataset.theme;
    delete root.dataset.skin;
  });

  it.each(SKIN_NAMES)("%s survives a reload", async (name) => {
    (await reload()).getState().setSkin(name);
    delete root.dataset.skin;
    const after = await reload();
    expect(after.getState().skin).toBe(name);
    expect(root.dataset.skin).toBe(name === "ember" ? undefined : name);
  });

  it("high contrast drops the theme and gives it back", async () => {
    const store = await reload();
    store.getState().setSkin("speakeasy");
    store.getState().setTheme("hc");
    expect(root.dataset.skin).toBeUndefined();
    store.getState().setTheme("dark");
    expect(root.dataset.skin).toBe("speakeasy");
  });

  it("an unknown stored theme falls back to ember", async () => {
    localStorage.setItem(KEY, JSON.stringify({ theme: "dark", skin: "gone" }));
    expect((await reload()).getState().skin).toBe("ember");
  });
});
