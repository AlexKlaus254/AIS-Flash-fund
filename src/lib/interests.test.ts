import { describe, expect, it } from "vitest";
import { addInterest, matchesFavourites, MAX_INTERESTS, normalizeInterest } from "./interests";

const project = {
  causeArea: "governance" as const,
  title: "AI incident reporting brief",
  pitch: "A policy brief for East African regulators",
  description: "Covers model evaluations and compute thresholds.",
};

describe("normalizeInterest", () => {
  it.each([
    ["  Agent   foundations ", "Agent foundations"],
    ["x", null],
    ["", null],
    ["a".repeat(60), "a".repeat(40)],
  ])("%j → %j", (input, expected) => expect(normalizeInterest(input)).toBe(expected));
});

describe("addInterest", () => {
  it("adds, ignores duplicates in any case, and stops at the limit", () => {
    let list = addInterest([], "AI welfare");
    list = addInterest(list, "ai WELFARE");
    expect(list).toEqual(["AI welfare"]);
    const full = Array.from({ length: MAX_INTERESTS }, (_, i) => `topic ${i}`);
    expect(addInterest(full, "one more")).toBe(full);
  });
});

describe("matchesFavourites", () => {
  it("matches a chosen cause area", () => {
    expect(matchesFavourites(project, ["governance"], [])).toBe(true);
  });
  it("matches a custom interest anywhere in the project text, case-insensitively", () => {
    expect(matchesFavourites(project, [], ["East Africa"])).toBe(true);
    expect(matchesFavourites(project, [], ["compute thresholds"])).toBe(true);
  });
  it("doesn't match unrelated interests", () => {
    expect(matchesFavourites(project, ["interpretability"], ["biosecurity"])).toBe(false);
  });
});
