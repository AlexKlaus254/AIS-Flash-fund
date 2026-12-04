import { describe, expect, it } from "vitest";
import { COVERS } from "@/lib/covers";
import { encodeCover, resolveCover } from "./mappers";

const BUCKET = "https://abc.supabase.co/storage/v1/object/public/covers/";
const UID = "00000000-0000-0000-0000-00000000000a";

describe("cover images", () => {
  it("stores built-in images as presets", () => {
    expect(encodeCover(COVERS.travel, "compute", BUCKET)).toBe("preset:travel");
    expect(encodeCover("", "compute", BUCKET)).toBe("preset:compute");
  });
  it("stores uploads from our own bucket by path, and resolves them back", () => {
    const url = `${BUCKET}${UID}/photo.jpg`;
    const stored = encodeCover(url, "compute", BUCKET);
    expect(stored).toBe(`upload:${UID}/photo.jpg`);
    expect(resolveCover(stored, "compute", BUCKET)).toBe(url);
  });
  it("never stores outside image links", () => {
    expect(encodeCover("https://tracker.example/pixel.gif", "governance", BUCKET)).toBe(
      "preset:governance",
    );
    expect(resolveCover("https://tracker.example/pixel.gif", "governance", BUCKET)).toBe(
      COVERS.governance,
    );
  });
});
