/**
 * AIS Flash Fund rules. Pure functions only — no I/O, no dates read implicitly
 * (pass `now`) — so they are trivially unit-testable and can be shared with the backend.
 */
import type {
  FeeConfig,
  FundingOutcome,
  MatchingPool,
  PaymentMethod,
  Pledge,
  BudgetItem,
} from "../types.ts";
import { DEFAULT_FEES } from "./fees.ts";

export const BUDGET_MIN = 50;
export const BUDGET_MAX = 10_000;
export const MIN_PLEDGE = 10;
export const CAP_DIVISOR = 5;
export const REQUIRED_DONORS = 5;
export const REQUIRED_REGIONS = 5;
export const DEADLINE_MIN_DAYS = 7;
export const DEADLINE_MAX_DAYS = 60;

const DAY_MS = 86_400_000;

/** Round to cents. */
export const roundCents = (n: number) => Math.round(n * 100) / 100;
/** Round up to the next cent (never under-collect fees). */
export const ceilCents = (n: number) => Math.ceil(Math.round(n * 1e6) / 1e4) / 100;

// ---------- Budget ----------

export function isValidBudget(target: number): boolean {
  return Number.isFinite(target) && target >= BUDGET_MIN && target <= BUDGET_MAX;
}

export function sumBudgetItems(items: Pick<BudgetItem, "amount">[]): number {
  return roundCents(items.reduce((s, i) => s + (Number(i.amount) || 0), 0));
}

/** Budget items must sum exactly to the target. */
export function budgetItemsMatchTarget(
  items: Pick<BudgetItem, "amount">[],
  target: number,
): boolean {
  return items.length > 0 && Math.abs(sumBudgetItems(items) - target) < 0.005;
}

export function isValidDeadlineDays(days: number): boolean {
  return Number.isInteger(days) && days >= DEADLINE_MIN_DAYS && days <= DEADLINE_MAX_DAYS;
}

// ---------- Pledges ----------

/** Max any single donor may pledge to a project = budget ÷ 5. */
export function maxPledgeForBudget(target: number): number {
  return roundCents(target / CAP_DIVISOR);
}

/** Remaining amount this donor may still pledge, given their existing active pledges. */
export function remainingDonorCap(target: number, alreadyPledgedByDonor = 0): number {
  return Math.max(0, roundCents(maxPledgeForBudget(target) - alreadyPledgedByDonor));
}

export type PledgeValidation =
  { ok: true } | { ok: false; reason: "below_min" | "above_cap" | "invalid" };

export function validatePledgeAmount(
  amount: number,
  target: number,
  alreadyPledgedByDonor = 0,
): PledgeValidation {
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: "invalid" };
  if (amount < MIN_PLEDGE) return { ok: false, reason: "below_min" };
  if (amount > remainingDonorCap(target, alreadyPledgedByDonor) + 1e-9)
    return { ok: false, reason: "above_cap" };
  return { ok: true };
}

// ---------- Regions ----------

/**
 * Region = billing country, or US state for US donors. M-Pesa donors count as Kenya.
 */
export function regionFor(input: {
  country: string;
  state?: string;
  method?: PaymentMethod;
}): string {
  if (input.method === "mpesa") return "KE";
  const country = input.country.trim().toUpperCase();
  if (country === "US") {
    const st = input.state?.trim().toUpperCase();
    return st ? `US-${st}` : "US";
  }
  return country;
}

/** Pledges that still count toward a project (not cancelled/refunded). */
export function countingPledges<T extends Pick<Pledge, "status">>(pledges: T[]): T[] {
  return pledges.filter((p) => p.status !== "cancelled" && p.status !== "refunded");
}

export function distinctRegions(pledges: Pick<Pledge, "region" | "status">[]): string[] {
  return Array.from(new Set(countingPledges(pledges).map((p) => p.region))).sort();
}

export function distinctDonors(pledges: Pick<Pledge, "donorId" | "status">[]): number {
  return new Set(countingPledges(pledges).map((p) => p.donorId)).size;
}

// ---------- Release logic ----------

export interface EvaluationInput {
  target: number;
  deadline: string | Date;
  pledges: Pick<Pledge, "amount" | "donorId" | "region" | "status" | "matchedAmount">[];
  now: Date;
}

export interface Evaluation {
  outcome: FundingOutcome;
  raised: number;
  matchedTotal: number;
  donorCount: number;
  regions: string[];
  regionCount: number;
  /** ≥5 donors from ≥5 regions */
  qualifies: boolean;
  targetReached: boolean;
  deadlinePassed: boolean;
  percent: number;
  daysLeft: number;
  donorsNeeded: number;
  regionsNeeded: number;
}

export function evaluateProject({ target, deadline, pledges, now }: EvaluationInput): Evaluation {
  const active = countingPledges(pledges);
  const pledged = roundCents(active.reduce((s, p) => s + p.amount, 0));
  const matchedTotal = roundCents(active.reduce((s, p) => s + (p.matchedAmount ?? 0), 0));
  const raised = roundCents(pledged + matchedTotal);
  const donorCount = distinctDonors(active);
  const regions = distinctRegions(active);
  const regionCount = regions.length;
  const qualifies = donorCount >= REQUIRED_DONORS && regionCount >= REQUIRED_REGIONS;
  const targetReached = raised >= target;
  const deadlineMs = new Date(deadline).getTime();
  const deadlinePassed = now.getTime() >= deadlineMs;
  const daysLeft = Math.max(0, Math.ceil((deadlineMs - now.getTime()) / DAY_MS));

  let outcome: FundingOutcome = "active";
  if (qualifies && targetReached) outcome = "released";
  else if (deadlinePassed) outcome = qualifies && raised > 0 ? "partial" : "not_funded";

  return {
    outcome,
    raised,
    matchedTotal,
    donorCount,
    regions,
    regionCount,
    qualifies,
    targetReached,
    deadlinePassed,
    percent: target > 0 ? Math.min(100, Math.round((raised / target) * 100)) : 0,
    daysLeft,
    donorsNeeded: Math.max(0, REQUIRED_DONORS - donorCount),
    regionsNeeded: Math.max(0, REQUIRED_REGIONS - regionCount),
  };
}

/** Does adding a pledge from `region` add a new region to the project? */
export function wouldAddRegion(existingRegions: string[], region: string): boolean {
  return !existingRegions.includes(region);
}

// ---------- Fees ----------

export interface DonorFeeBreakdown {
  pledge: number;
  fee: number;
  charge: number;
  pct: number;
  fixed: number;
}

/**
 * Gross-up so that, after the processor takes pct + fixed, the project receives the full pledge:
 * charge = (pledge + fixed) ÷ (1 − pct)
 */
export function grossUpCharge(
  pledge: number,
  method: PaymentMethod,
  fees: FeeConfig = DEFAULT_FEES,
): DonorFeeBreakdown {
  const { pct, fixed } = fees[method];
  const charge = ceilCents((pledge + fixed) / (1 - pct));
  return { pledge: roundCents(pledge), fee: roundCents(charge - pledge), charge, pct, fixed };
}

export interface CreatorPayoutBreakdown {
  gross: number;
  platformFee: number;
  net: number;
  platformPct: number;
}

/** Creator pays the platform fee (3%) at release. */
export function creatorPayout(
  gross: number,
  fees: FeeConfig = DEFAULT_FEES,
): CreatorPayoutBreakdown {
  const platformFee = roundCents(gross * fees.platformPct);
  return {
    gross: roundCents(gross),
    platformFee,
    net: roundCents(gross - platformFee),
    platformPct: fees.platformPct,
  };
}

// ---------- Matching ----------

export function matchedAmount(
  pledge: number,
  pool: Pick<MatchingPool, "ratio" | "capPerPledge" | "remaining" | "active"> | undefined,
): number {
  if (!pool || !pool.active || pool.remaining <= 0) return 0;
  return roundCents(Math.min(pledge * pool.ratio, pool.capPerPledge, pool.remaining));
}
