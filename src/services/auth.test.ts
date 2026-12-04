import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { isPrivatePath } from "@/lib/access";
import { normalizePhone, safeNext } from "./auth";

describe("safeNext (post-login redirect)", () => {
  it.each([
    ["/project/abc", "/project/abc"],
    ["/activity?tab=pledges", "/activity?tab=pledges"],
    ["//evil.example", "/"],
    ["https://evil.example", "/"],
    ["javascript:alert(1)", "/"],
    ["", "/"],
    [undefined, "/"],
    [42, "/"],
  ])("%s → %s", (input, expected) => expect(safeNext(input)).toBe(expected));
});

describe("normalizePhone", () => {
  it.each([
    ["+254 712 345 678", "+254712345678"],
    ["254712345678", "+254712345678"],
    ["+1 (555) 555-0100", "+15555550100"],
    ["0712345678", null],
    ["12345", null],
    ["", null],
  ])("%s → %s", (input, expected) => expect(normalizePhone(input)).toBe(expected));
});

describe("private sections", () => {
  it.each([
    "/saved",
    "/create",
    "/create/compute",
    "/activity",
    "/profile",
    "/admin",
    "/creator",
    "/messages",
    "/messages/abc",
  ])("%s needs sign-in", (p) => expect(isPrivatePath(p)).toBe(true));
  it.each(["/", "/project/123", "/help", "/about", "/terms", "/auth", "/onboarding", "/savedx"])(
    "%s is public",
    (p) => expect(isPrivatePath(p)).toBe(false),
  );
});

describe("auth routes", () => {
  it.each(["/auth", "/auth/callback"])("%s is routed", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const ids = router.matchRoutes(path).map((m) => m.routeId);
    expect(ids.some((id) => id.startsWith("/auth"))).toBe(true);
  });
});
