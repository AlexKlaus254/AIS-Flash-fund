import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  budgetItemsMatchTarget,
  evaluateProject,
  isValidBudget,
  isValidDeadlineDays,
  maxPledgeForBudget,
  validatePledgeAmount,
} from "./rules";
import { fixtures, PARITY_SQL_PATH, parityTestSql } from "./rules.parity";

// The same cases run against the Postgres port in supabase/tests/00_rules_parity.test.sql.
describe("rules match the shared fixtures", () => {
  it.each(fixtures.budget)("budget $target → $valid", ({ target, valid }) =>
    expect(isValidBudget(target)).toBe(valid),
  );
  it.each(fixtures.deadlineDays)("deadline $days days → $valid", ({ days, valid }) =>
    expect(isValidDeadlineDays(days)).toBe(valid),
  );
  it.each(fixtures.maxPledge)("max pledge for $target → $max", ({ target, max }) =>
    expect(maxPledgeForBudget(target)).toBe(max),
  );
  it.each(fixtures.pledgeAmount)(
    "pledge $amount of $target (already $already) → $result",
    ({ amount, target, already, result }) => {
      const v = validatePledgeAmount(amount, target, already);
      expect(v.ok ? "ok" : v.reason).toBe(result);
    },
  );
  it.each(fixtures.budgetItems)(
    "budget items $amounts vs $target → $match",
    ({ amounts, target, match }) =>
      expect(
        budgetItemsMatchTarget(
          amounts.map((amount) => ({ amount })),
          target,
        ),
      ).toBe(match),
  );
  it.each(fixtures.qualifies)(
    "$donors donors / $regions regions → $qualifies",
    ({ donors, regions, qualifies }) => {
      const pledges = Array.from({ length: donors }, (_, i) => ({
        amount: 10,
        donorId: `d${i}`,
        region: `R${i % Math.max(1, regions)}`,
        status: "pending" as const,
      }));
      const e = evaluateProject({ target: 1000, deadline: "2099-01-01", pledges, now: new Date() });
      expect(e.qualifies).toBe(qualifies);
    },
  );
});

describe("Postgres parity test file", () => {
  it("is up to date with the fixtures (run `bun run db:gen-tests`)", () => {
    const committed = readFileSync(resolve(process.cwd(), PARITY_SQL_PATH), "utf8");
    expect(committed.replace(/\r\n/g, "\n")).toBe(parityTestSql());
  });
});
