import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// These files are imported directly by the `pledges` Edge Function (Deno), which needs explicit
// relative .ts paths: no "@/" alias and no extension-less imports.
const SHARED = ["src/lib/rules.ts", "src/lib/fees.ts", "src/lib/pledge-plan.ts", "src/types.ts"];

describe("files shared with Edge Functions stay Deno-compatible", () => {
  it.each(SHARED)("%s", (file) => {
    const src = readFileSync(resolve(process.cwd(), file), "utf8");
    const specifiers = [...src.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]!);
    for (const s of specifiers) {
      expect(s, `${file} imports "${s}"`).toMatch(/^\.\.?\/.+\.ts$/);
    }
  });
});
