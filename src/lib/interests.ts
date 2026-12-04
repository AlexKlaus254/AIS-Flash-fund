/**
 * Favourite causes are the fixed cause areas plus the user's own interests (free text).
 * Custom interests match a project when the phrase appears in its title, pitch, description
 * or cause-area name, so new topics work without anyone changing the cause list.
 */
import type { CauseArea } from "../types.ts";

export const MAX_INTERESTS = 20;
export const INTEREST_MIN = 2;
export const INTEREST_MAX = 40;

/** Trim, collapse spaces, cap length. Returns null if too short to be useful. */
export function normalizeInterest(input: string): string | null {
  const s = input.replace(/\s+/g, " ").trim().slice(0, INTEREST_MAX).trim();
  return s.length >= INTEREST_MIN ? s : null;
}

/** Add an interest unless it's a duplicate (case-insensitive) or the list is full. */
export function addInterest(list: string[], input: string): string[] {
  const s = normalizeInterest(input);
  if (!s || list.length >= MAX_INTERESTS) return list;
  if (list.some((x) => x.toLowerCase() === s.toLowerCase())) return list;
  return [...list, s];
}

interface Matchable {
  causeArea: CauseArea;
  title: string;
  pitch: string;
  description: string;
}

export function matchesFavourites(
  project: Matchable,
  causes: readonly CauseArea[],
  interests: readonly string[],
  causeLabel: (c: CauseArea) => string = (c) => c,
): boolean {
  if (causes.includes(project.causeArea)) return true;
  if (!interests.length) return false;
  const text = [project.title, project.pitch, project.description, causeLabel(project.causeArea)]
    .join(" ")
    .toLowerCase();
  return interests.some((i) => i.trim() && text.includes(i.trim().toLowerCase()));
}
