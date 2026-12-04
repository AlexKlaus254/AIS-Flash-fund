import { describe, expect, it } from "vitest";
import { DEFAULT_FEES } from "./fees";
import {
  canCancel,
  feeConfigFromRows,
  planCreatePledge,
  planReducePledge,
  type CreatePledgePlanInput,
} from "./pledge-plan";

const now = new Date("2026-06-01T00:00:00Z");
const base: CreatePledgePlanInput = {
  amount: 100,
  method: "card",
  donor: { id: "me", country: "US", state: "CA" },
  project: { status: "live", target: 1000, deadline: "2026-06-20T00:00:00Z" },
  projectPledges: [],
  fees: DEFAULT_FEES,
  now,
};

describe("planCreatePledge", () => {
  it("grosses up the fee and derives the region from the donor profile", () => {
    const r = planCreatePledge(base);
    expect(r).toEqual({
      ok: true,
      value: {
        amount: 100,
        fee: 3.3,
        charge: 103.3,
        method: "card",
        region: "US-CA",
        matchedAmount: 0,
        matchingPoolId: null,
      },
    });
  });
  it("counts M-Pesa donors as Kenya", () => {
    const r = planCreatePledge({
      ...base,
      method: "mpesa",
      donor: { id: "me", country: "KE", state: null },
    });
    expect(r.ok && r.value.region).toBe("KE");
  });
  it("only lets Kenyan profiles choose M-Pesa, so it can't be used to claim Kenya", () => {
    expect(
      planCreatePledge({
        ...base,
        method: "mpesa",
        donor: { id: "me", country: "GB", state: null },
      }),
    ).toEqual({ ok: false, code: "mpesa_kenya_only" });
    expect(
      planCreatePledge({
        ...base,
        method: "mpesa",
        donor: { id: "me", country: "ke", state: null },
      }),
    ).toMatchObject({ ok: true });
  });
  it("never accepts pledges on demo projects", () => {
    expect(planCreatePledge({ ...base, project: { ...base.project, isDemo: true } })).toEqual({
      ok: false,
      code: "demo_project",
    });
  });
  it("requires a country on the profile", () => {
    expect(planCreatePledge({ ...base, donor: { id: "me", country: null, state: null } })).toEqual({
      ok: false,
      code: "country_required",
    });
  });
  it("rejects projects that are not live, past the deadline, or already released", () => {
    expect(
      planCreatePledge({ ...base, project: { ...base.project, status: "frozen" } }),
    ).toMatchObject({
      code: "closed",
    });
    expect(
      planCreatePledge({ ...base, project: { ...base.project, deadline: "2026-05-01T00:00:00Z" } }),
    ).toMatchObject({ code: "closed" });
    const released = ["KE", "GB", "US-CA", "IN", "DE"].map((region, i) => ({
      amount: 200,
      donorId: `d${i}`,
      region,
      status: "pending" as const,
    }));
    expect(planCreatePledge({ ...base, projectPledges: released })).toMatchObject({
      code: "closed",
    });
  });
  it("enforces the minimum and the per-donor cap including existing pledges", () => {
    expect(planCreatePledge({ ...base, amount: 9.99 })).toMatchObject({ code: "below_min" });
    const mine = [{ amount: 150, donorId: "me", region: "US-CA", status: "pending" as const }];
    expect(planCreatePledge({ ...base, amount: 60, projectPledges: mine })).toMatchObject({
      code: "above_cap",
    });
    const cancelled = [{ ...mine[0]!, status: "cancelled" as const }];
    expect(planCreatePledge({ ...base, amount: 200, projectPledges: cancelled }).ok).toBe(true);
  });
  it("applies the matching pool", () => {
    const pool = { id: "pool", ratio: 1, capPerPledge: 50, remaining: 30, active: true };
    const r = planCreatePledge({ ...base, pool });
    expect(r.ok && r.value).toMatchObject({ matchedAmount: 30, matchingPoolId: "pool" });
  });
  it("rejects unknown payment methods", () => {
    expect(planCreatePledge({ ...base, method: "cash" as never })).toMatchObject({
      code: "invalid",
    });
  });
});

describe("planReducePledge", () => {
  const pledge = {
    amount: 100,
    method: "card" as const,
    status: "pending" as const,
    matchedAmount: 50,
  };
  const input = { pledge, newAmount: 40, target: 1000, otherPledgedByDonor: 0, fees: DEFAULT_FEES };
  it("lowers amount, fee and match", () => {
    const r = planReducePledge({ ...input, pool: { ratio: 1, capPerPledge: 50 } });
    expect(r).toEqual({
      ok: true,
      value: { amount: 40, fee: 1.51, charge: 41.51, matchedAmount: 40 },
    });
  });
  it("never raises the match above the original", () => {
    const r = planReducePledge({ ...input, newAmount: 90, pool: { ratio: 1, capPerPledge: 80 } });
    expect(r.ok && r.value.matchedAmount).toBe(50);
  });
  it("only reduces pending pledges, and only downwards to at least $10", () => {
    expect(planReducePledge({ ...input, pledge: { ...pledge, status: "charged" } })).toMatchObject({
      code: "locked",
    });
    expect(planReducePledge({ ...input, newAmount: 100 })).toMatchObject({ code: "not_lower" });
    expect(planReducePledge({ ...input, newAmount: 5 })).toMatchObject({ code: "below_min" });
  });
});

describe("feeConfigFromRows", () => {
  it("uses global rows and lets country rows override them", () => {
    const fees = feeConfigFromRows(
      [
        { key: "card", country: null, pct: 0.03, fixed: 0.25 },
        { key: "card", country: "GB", pct: 0.015, fixed: 0.2 },
        { key: "platform", country: null, pct: 0.03, fixed: 0 },
      ],
      "GB",
    );
    expect(fees.card).toEqual({ pct: 0.015, fixed: 0.2 });
    expect(fees.mpesa).toEqual(DEFAULT_FEES.mpesa);
    expect(
      feeConfigFromRows([{ key: "card", country: "GB", pct: 0.015, fixed: 0.2 }], "US").card,
    ).toEqual(DEFAULT_FEES.card);
  });
});

describe("canCancel", () => {
  it("allows pending and needs_action only", () => {
    expect(canCancel("pending")).toBe(true);
    expect(canCancel("needs_action")).toBe(true);
    expect(canCancel("charged")).toBe(false);
    expect(canCancel("cancelled")).toBe(false);
  });
});
