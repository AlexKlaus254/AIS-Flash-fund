/**
 * Pure pledge decisions shared by the `pledges` Edge Function and unit tests.
 * Built only on src/lib/rules.ts so the server enforces exactly the rules the UI shows.
 * Imports use explicit .ts paths so Deno (Edge Functions) can load this file directly.
 */
import type {
  FeeConfig,
  MatchingPool,
  PaymentMethod,
  Pledge,
  PledgeStatus,
  ProjectRecordStatus,
} from "../types.ts";
import { DEFAULT_FEES } from "./fees.ts";
import {
  countingPledges,
  evaluateProject,
  grossUpCharge,
  matchedAmount,
  regionFor,
  roundCents,
  validatePledgeAmount,
} from "./rules.ts";

export type PlanError =
  | "invalid"
  | "below_min"
  | "above_cap"
  | "closed"
  | "country_required"
  | "mpesa_kenya_only"
  | "demo_project"
  | "locked"
  | "not_lower";

export type Plan<T> = { ok: true; value: T } | { ok: false; code: PlanError };

const fail = <T>(code: PlanError): Plan<T> => ({ ok: false, code });

export const PAYMENT_METHODS: PaymentMethod[] = ["card", "mpesa", "apple_pay", "google_pay"];

export function isPaymentMethod(x: unknown): x is PaymentMethod {
  return typeof x === "string" && (PAYMENT_METHODS as string[]).includes(x);
}

export interface FeeRow {
  key: PaymentMethod | "platform";
  country: string | null;
  pct: number;
  fixed: number;
}

/** Build the FeeConfig for a donor: country-specific rows override the global ones. */
export function feeConfigFromRows(rows: FeeRow[], country?: string | null): FeeConfig {
  const fees: FeeConfig = structuredClone(DEFAULT_FEES);
  const apply = (r: FeeRow) => {
    if (r.key === "platform") fees.platformPct = Number(r.pct);
    else fees[r.key] = { pct: Number(r.pct), fixed: Number(r.fixed) };
  };
  rows.filter((r) => r.country === null).forEach(apply);
  if (country) rows.filter((r) => r.country === country).forEach(apply);
  return fees;
}

type FactPledge = Pick<Pledge, "amount" | "donorId" | "region" | "status" | "matchedAmount">;

export interface CreatePledgePlanInput {
  amount: number;
  method: PaymentMethod;
  donor: { id: string; country: string | null; state: string | null };
  project: {
    status: ProjectRecordStatus;
    target: number;
    deadline: string | null;
    /** Sample project: never accepts pledges. */
    isDemo?: boolean;
  };
  /** All pledges on the project, any status. */
  projectPledges: FactPledge[];
  fees: FeeConfig;
  pool?: Pick<MatchingPool, "id" | "ratio" | "capPerPledge" | "remaining" | "active">;
  now: Date;
}

export interface PledgeRowPlan {
  amount: number;
  fee: number;
  charge: number;
  method: PaymentMethod;
  region: string;
  matchedAmount: number;
  matchingPoolId: string | null;
}

/** Decide a new pledge. Region comes from the donor's profile (phase 1), never from the client. */
export function planCreatePledge(i: CreatePledgePlanInput): Plan<PledgeRowPlan> {
  if (!Number.isFinite(i.amount) || !isPaymentMethod(i.method)) return fail("invalid");
  if (i.project.isDemo) return fail("demo_project");
  if (!i.donor.country) return fail("country_required");
  // M-Pesa counts as Kenya. Until real M-Pesa payments verify the wallet, only donors whose
  // profile country is Kenya may choose it, so it can't be used to claim an extra region.
  if (i.method === "mpesa" && i.donor.country.toUpperCase() !== "KE")
    return fail("mpesa_kenya_only");
  if (i.project.status !== "live" || !i.project.deadline) return fail("closed");
  const e = evaluateProject({
    target: i.project.target,
    deadline: i.project.deadline,
    pledges: i.projectPledges,
    now: i.now,
  });
  if (e.outcome !== "active") return fail("closed");

  const amount = roundCents(i.amount);
  const already = countingPledges(i.projectPledges.filter((p) => p.donorId === i.donor.id)).reduce(
    (s, p) => s + p.amount,
    0,
  );
  const v = validatePledgeAmount(amount, i.project.target, already);
  if (!v.ok) return fail(v.reason);

  const { fee, charge } = grossUpCharge(amount, i.method, i.fees);
  const matched = matchedAmount(amount, i.pool);
  return {
    ok: true,
    value: {
      amount,
      fee,
      charge,
      method: i.method,
      region: regionFor({
        country: i.donor.country,
        state: i.donor.state ?? undefined,
        method: i.method,
      }),
      matchedAmount: matched,
      matchingPoolId: matched > 0 && i.pool ? i.pool.id : null,
    },
  };
}

export interface ReducePledgePlanInput {
  pledge: Pick<Pledge, "amount" | "method" | "status"> & { matchedAmount: number };
  newAmount: number;
  target: number;
  /** Donor's other counting pledges on the same project (excluding this one). */
  otherPledgedByDonor: number;
  fees: FeeConfig;
  /** Pool ratio/cap, if the pledge was matched. */
  pool?: Pick<MatchingPool, "ratio" | "capPerPledge">;
}

/** Pending pledges can only go down; the match shrinks with them and never grows. */
export function planReducePledge(
  i: ReducePledgePlanInput,
): Plan<Pick<PledgeRowPlan, "amount" | "fee" | "charge" | "matchedAmount">> {
  if (i.pledge.status !== "pending") return fail("locked");
  if (!Number.isFinite(i.newAmount)) return fail("invalid");
  const amount = roundCents(i.newAmount);
  if (amount >= i.pledge.amount) return fail("not_lower");
  const v = validatePledgeAmount(amount, i.target, i.otherPledgedByDonor);
  if (!v.ok) return fail(v.reason);
  const { fee, charge } = grossUpCharge(amount, i.pledge.method, i.fees);
  const matched =
    i.pool && i.pledge.matchedAmount > 0
      ? matchedAmount(amount, { ...i.pool, remaining: i.pledge.matchedAmount, active: true })
      : 0;
  return { ok: true, value: { amount, fee, charge, matchedAmount: matched } };
}

export function canCancel(status: PledgeStatus): boolean {
  return status === "pending" || status === "needs_action";
}
