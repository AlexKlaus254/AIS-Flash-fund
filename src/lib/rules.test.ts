import { describe, expect, it } from "vitest";
import {
  budgetItemsMatchTarget,
  creatorPayout,
  evaluateProject,
  grossUpCharge,
  isValidBudget,
  isValidDeadlineDays,
  matchedAmount,
  maxPledgeForBudget,
  regionFor,
  remainingDonorCap,
  validatePledgeAmount,
} from "./rules";
import type { Pledge } from "@/types";

const now = new Date("2026-06-01T00:00:00Z");
const future = "2026-06-20T00:00:00Z";
const past = "2026-05-20T00:00:00Z";

const p = (
  amount: number,
  region: string,
  donorId = region,
  status: Pledge["status"] = "pending",
) => ({
  amount,
  region,
  donorId,
  status,
});

describe("budget", () => {
  it("accepts $50–$10,000 only", () => {
    expect(isValidBudget(50)).toBe(true);
    expect(isValidBudget(10_000)).toBe(true);
    expect(isValidBudget(49)).toBe(false);
    expect(isValidBudget(10_001)).toBe(false);
  });
  it("requires budget items to sum to the target", () => {
    expect(budgetItemsMatchTarget([{ amount: 600 }, { amount: 400 }], 1000)).toBe(true);
    expect(budgetItemsMatchTarget([{ amount: 600 }], 1000)).toBe(false);
  });
  it("deadline must be 7–60 days", () => {
    expect(isValidDeadlineDays(7)).toBe(true);
    expect(isValidDeadlineDays(60)).toBe(true);
    expect(isValidDeadlineDays(6)).toBe(false);
    expect(isValidDeadlineDays(61)).toBe(false);
  });
});

describe("pledge limits", () => {
  it("minimum pledge is $10", () => {
    expect(validatePledgeAmount(9.99, 1000)).toEqual({ ok: false, reason: "below_min" });
    expect(validatePledgeAmount(10, 1000)).toEqual({ ok: true });
  });
  it("max per donor per project is budget ÷ 5", () => {
    expect(maxPledgeForBudget(1000)).toBe(200);
    expect(validatePledgeAmount(200, 1000)).toEqual({ ok: true });
    expect(validatePledgeAmount(201, 1000)).toEqual({ ok: false, reason: "above_cap" });
  });
  it("cap accounts for what the donor already pledged", () => {
    expect(remainingDonorCap(1000, 150)).toBe(50);
    expect(validatePledgeAmount(60, 1000, 150)).toEqual({ ok: false, reason: "above_cap" });
  });
});

describe("regions", () => {
  it("uses billing country", () => expect(regionFor({ country: "gb" })).toBe("GB"));
  it("uses US state for US donors", () =>
    expect(regionFor({ country: "US", state: "ca" })).toBe("US-CA"));
  it("M-Pesa donors count as Kenya", () =>
    expect(regionFor({ country: "GB", method: "mpesa" })).toBe("KE"));
});

describe("release rules", () => {
  const fiveRegions = [p(200, "KE"), p(200, "GB"), p(200, "US-CA"), p(200, "US-NY"), p(200, "IN")];

  it("releases immediately when target reached with 5 donors from 5 regions", () => {
    expect(
      evaluateProject({ target: 1000, deadline: future, pledges: fiveRegions, now }).outcome,
    ).toBe("released");
  });

  it("stays active when target reached but only 4 regions", () => {
    const pl = [p(200, "KE", "a"), p(200, "KE", "b"), p(200, "GB"), p(200, "US-CA"), p(200, "IN")];
    expect(evaluateProject({ target: 1000, deadline: future, pledges: pl, now }).outcome).toBe(
      "active",
    );
  });

  it("partial release when deadline passes with 5 donors from 5 regions", () => {
    const pl = fiveRegions.map((x) => ({ ...x, amount: 50 }));
    expect(evaluateProject({ target: 1000, deadline: past, pledges: pl, now }).outcome).toBe(
      "partial",
    );
  });

  it("not funded when deadline passes without 5 regions", () => {
    const pl = [p(500, "KE", "a"), p(500, "KE", "b"), p(10, "GB"), p(10, "US-CA"), p(10, "IN")];
    expect(evaluateProject({ target: 1000, deadline: past, pledges: pl, now }).outcome).toBe(
      "not_funded",
    );
  });

  it("ignores cancelled pledges", () => {
    const pl = [...fiveRegions.slice(0, 4), p(200, "IN", "IN", "cancelled")];
    const e = evaluateProject({ target: 1000, deadline: future, pledges: pl, now });
    expect(e.regionCount).toBe(4);
    expect(e.outcome).toBe("active");
  });
});

describe("fees", () => {
  it("grosses up: charge = (pledge + fixed) ÷ (1 − pct)", () => {
    const fees = {
      card: { pct: 0.029, fixed: 0.3 },
      apple_pay: { pct: 0.029, fixed: 0.3 },
      google_pay: { pct: 0.029, fixed: 0.3 },
      mpesa: { pct: 0.015, fixed: 0 },
      platformPct: 0.03,
    };
    // (100 + 0.30) / 0.971 = 103.2955… → 103.30
    expect(grossUpCharge(100, "card", fees).charge).toBe(103.3);
    expect(grossUpCharge(100, "card", fees).fee).toBe(3.3);
    // 100 / 0.985 = 101.5228… → 101.53
    expect(grossUpCharge(100, "mpesa", fees).charge).toBe(101.53);
  });
  it("creator pays 3% platform fee at release", () => {
    expect(creatorPayout(1000)).toMatchObject({ platformFee: 30, net: 970 });
  });
  it("matching respects ratio, cap and remaining pool", () => {
    expect(matchedAmount(40, { ratio: 1, capPerPledge: 50, remaining: 1000, active: true })).toBe(
      40,
    );
    expect(matchedAmount(100, { ratio: 1, capPerPledge: 50, remaining: 1000, active: true })).toBe(
      50,
    );
    expect(matchedAmount(100, { ratio: 1, capPerPledge: 50, remaining: 20, active: true })).toBe(
      20,
    );
    expect(matchedAmount(100, { ratio: 1, capPerPledge: 50, remaining: 20, active: false })).toBe(
      0,
    );
  });
});
