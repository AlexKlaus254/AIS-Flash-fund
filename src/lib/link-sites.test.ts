import { describe, expect, it } from "vitest";
import { checkProfileLink } from "./link-sites";

describe("checkProfileLink", () => {
  it.each([
    ["github", "https://github.com/octocat", "ok"],
    ["linkedin", "https://www.linkedin.com/in/someone", "ok"],
    ["lesswrong", "https://www.lesswrong.com/users/someone", "ok"],
    ["alignmentForum", "https://www.alignmentforum.org/users/someone", "ok"],
    ["scholar", "https://scholar.google.com/citations?user=abc", "ok"],
    ["scholar", "https://scholar.google.co.uk/citations?user=abc", "ok"],
    ["github", "", "empty"],
    ["github", "javascript:alert(1)", "not_https"],
    ["github", "http://github.com/octocat", "not_https"],
    ["github", "github.com/octocat", "not_https"],
    ["github", "https://evil.example/github.com", "wrong_site"],
    ["linkedin", "https://linkedin.com.evil.example/in/x", "wrong_site"],
    ["github", "https://github.com/", "not_profile"],
    ["lesswrong", "https://www.lesswrong.com", "not_profile"],
  ] as const)("%s %j → %s", (kind, url, expected) =>
    expect(checkProfileLink(kind, url)).toBe(expected),
  );
});
