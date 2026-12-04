import { describe, expect, it } from "vitest";
import { checkCoverFile, fitWithin } from "./image";

describe("fitWithin", () => {
  it("shrinks large photos to 1600px on the longest side, keeping the shape", () => {
    expect(fitWithin(4032, 3024)).toEqual({ w: 1600, h: 1200 });
    expect(fitWithin(3000, 6000)).toEqual({ w: 800, h: 1600 });
  });
  it("never enlarges small images", () => {
    expect(fitWithin(800, 500)).toEqual({ w: 800, h: 500 });
  });
});

describe("checkCoverFile", () => {
  it.each([
    [{ type: "image/jpeg", size: 2_000_000 }, null],
    [{ type: "image/webp", size: 500 }, null],
    [{ type: "image/svg+xml", size: 500 }, "unsupported_image"],
    [{ type: "image/gif", size: 500 }, "unsupported_image"],
    [{ type: "image/png", size: 30 * 1024 * 1024 }, "image_too_large"],
  ])("%o → %s", (file, expected) => expect(checkCoverFile(file)).toBe(expected));
});
