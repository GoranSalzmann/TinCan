// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

/**
 * The theme clears Tailwind's own palette (css.ts), so a colour class without a token in tokens.ts (`ring-success`,
 * `bg-black`) makes no CSS and no error: the element silently falls back to the text colour or to nothing. This
 * compiles the colour classes the components use with the real stylesheet and fails on those that produce nothing.
 */
const SRC = join(import.meta.dirname, "..");
const require = createRequire(import.meta.url);

/** Utilities that take a colour, e.g. `bg-accent`, `hover:border-s-danger/30`, `group-hover/row:text-text`. */
const COLOUR_UTILITY =
  /^(?:[^\s:]+:)*!?(?:bg|text|border(?:-[xytrblse])?|ring(?:-offset)?|inset-ring|outline|fill|stroke|divide|decoration|accent|caret|placeholder|shadow|inset-shadow|from|via|to)-[a-z][a-z0-9-]*(?:\/[\w.[\]%]+)?!?$/;

/** Every word of the string literals in a source file, comments left out. */
export function colourClasses(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  const words = code.split(/[\s"'`{}]+/);
  return [...new Set(words.filter((w) => COLOUR_UTILITY.test(w)))];
}

async function unknownClasses(candidates: string[]): Promise<string[]> {
  const tailwind = await compile(readFileSync(join(SRC, "styles.css"), "utf8"), {
    base: SRC,
    loadStylesheet: async (id, base) => {
      const path = id.startsWith(".")
        ? resolve(base, id)
        : require.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
      return { path, base: dirname(path), content: readFileSync(path, "utf8") };
    },
  });
  // build() keeps what it already made, so a class that adds nothing to the output is one Tailwind does not know.
  let size = tailwind.build([]).length;
  return candidates.filter((c) => {
    const next = tailwind.build([c]).length;
    const unknown = next === size;
    size = next;
    return unknown;
  });
}

describe("colour classes", () => {
  it("finds the colour classes in a source file", () => {
    expect(
      colourClasses(
        'const a = `flex ${on ? "ring-2 ring-success" : ""} group-hover/row:bg-black/70`; // bg-gray-800\n/* text-link */',
      ),
    ).toEqual(["ring-success", "group-hover/row:bg-black/70"]);
  });

  it("tells classes without a token from those with one", async () => {
    expect(
      await unknownClasses([
        "ring-speaking",
        "ring-success",
        "bg-black/70",
        "bg-bg-video-label",
        "text-link",
      ]),
    ).toEqual(["ring-success", "bg-black/70", "text-link"]);
  });

  it("every colour class in the client exists (add a token to tokens.ts or use one that is there)", async () => {
    const usedIn = new Map<string, string>();
    for (const file of globSync("**/*.{ts,tsx}", { cwd: SRC })) {
      if (/\.test\.tsx?$/.test(file)) continue;
      for (const c of colourClasses(readFileSync(join(SRC, file), "utf8"))) {
        if (!usedIn.has(c)) usedIn.set(c, file);
      }
    }
    expect(usedIn.size).toBeGreaterThan(50);
    const unknown = await unknownClasses([...usedIn.keys()]);
    expect(unknown.map((c) => `${c} (${usedIn.get(c)})`)).toEqual([]);
  });
});
