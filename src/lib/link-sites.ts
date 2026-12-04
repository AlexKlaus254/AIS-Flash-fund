import type { LinkKind } from "../types.ts";

/** Which website each profile link must point to. */
const SITES: Record<LinkKind, (host: string) => boolean> = {
  github: (h) => h === "github.com" || h.endsWith(".github.com"),
  linkedin: (h) => h === "linkedin.com" || h.endsWith(".linkedin.com"),
  lesswrong: (h) => h === "lesswrong.com" || h.endsWith(".lesswrong.com"),
  alignmentForum: (h) => h === "alignmentforum.org" || h.endsWith(".alignmentforum.org"),
  scholar: (h) => /^scholar\.google\.[a-z.]+$/.test(h),
};

export type LinkCheck = "ok" | "empty" | "not_https" | "wrong_site" | "not_profile";

/** True when the URL points somewhere specific, not just the site's home page. */
export function hasProfilePath(url: URL): boolean {
  return url.pathname.replace(/\/+$/, "") !== "" || url.search.length > 1;
}

/** Validate a profile link typed by the user. Empty is allowed (removes the link). */
export function checkProfileLink(kind: LinkKind, value: string): LinkCheck {
  const v = value.trim();
  if (!v) return "empty";
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return "not_https";
  }
  if (url.protocol !== "https:" || /[\s<>"'`]/.test(v) || v.length > 300) return "not_https";
  if (!SITES[kind](url.hostname.toLowerCase())) return "wrong_site";
  return hasProfilePath(url) ? "ok" : "not_profile";
}
