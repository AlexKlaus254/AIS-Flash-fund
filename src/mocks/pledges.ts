import type { PaymentMethod, Pledge, PledgeStatus } from "@/types";
import { grossUpCharge } from "@/lib/rules";
import { CURRENT_USER_ID } from "./users";
import { daysFromNow } from "./time";

const NAMES = [
  "Elif K.",
  "Daniel O.",
  "Hannah M.",
  "Kwame A.",
  "Sofia R.",
  "Ravi P.",
  "Chen L.",
  "Fatima B.",
  "Lucas G.",
  "Noor H.",
  "Isaac N.",
  "Mei T.",
  "Oliver S.",
  "Zainab Y.",
  "Tomás V.",
  "Aisha W.",
];

let seq = 0;

function pledge(
  projectId: string,
  donorId: string,
  donorName: string,
  amount: number,
  region: string,
  status: PledgeStatus,
  createdDaysAgo: number,
  methodOverride?: PaymentMethod,
  matchedAmount?: number,
): Pledge {
  const method: PaymentMethod =
    methodOverride ?? (region === "KE" ? "mpesa" : seq % 3 === 0 ? "apple_pay" : "card");
  const { fee, charge } = grossUpCharge(amount, method);
  seq++;
  return {
    id: `pl-${String(seq).padStart(3, "0")}`,
    projectId,
    donorId,
    donorName,
    amount,
    fee,
    charge,
    method,
    region,
    status,
    createdAt: daysFromNow(-createdDaysAgo),
    matchedAmount,
  };
}

function gen(
  projectId: string,
  total: number,
  regions: string[],
  count: number,
  status: PledgeStatus = "pending",
  matched: number[] = [],
): Pledge[] {
  const base = Math.floor(total / count);
  return Array.from({ length: count }, (_, i) => {
    const amount = i === count - 1 ? total - base * (count - 1) : base;
    return pledge(
      projectId,
      `d-${projectId}-${i}`,
      NAMES[(i + projectId.charCodeAt(2)) % NAMES.length] ?? "Anonymous",
      amount,
      regions[i % regions.length] ?? "US-CA",
      status,
      1 + ((i * 3) % 12),
      undefined,
      matched[i],
    );
  });
}

export const pledges: Pledge[] = [
  ...gen("p01", 1800, ["US-CA", "GB", "DE", "US-CA", "GB", "DE"], 6),
  ...gen("p02", 5420, ["US-CA", "GB", "DE", "IN", "GB", "US-CA"], 6, "pending", [50, 50]),
  ...gen("p03", 1375, ["KE", "NG", "US-NY", "GB", "IN", "NG"], 6),
  ...gen("p04", 1760, ["KE", "US-MA", "GB", "CA", "SG", "NL", "GB", "US-MA"], 8, "charged"),
  ...gen("p06", 360, ["PH", "US-WA", "AU", "PH"], 4),
  ...gen("p07", 1870, ["DE", "FR", "US-CA", "NL", "CH", "DE", "FR"], 7),
  ...gen("p08", 900, ["JP", "US-TX", "SG", "JP"], 4),
  ...gen("p09", 720, ["KE", "UG", "ET", "GB", "KE", "UG"], 6),
  ...gen("p10", 20, ["FR"], 1),
  ...gen("p11", 300, ["US-CA", "US-NY", "US-CA"], 3, "cancelled"),
  ...gen("p12", 2450, ["JP", "DE", "US-WA", "IN", "BR", "KE", "JP", "DE", "IN"], 9, "charged"),
  ...gen("p13", 150, ["ET", "KE", "ET"], 3),
  ...gen("p14", 700, ["BR", "AR", "MX", "BR"], 4),
  ...gen("p15", 270, ["FR", "DE", "GB", "FR"], 4),
  ...gen("p16", 960, ["PH", "SG", "AU", "PH", "SG"], 5),
  ...gen("p17", 960, ["IN", "US-CA", "GB", "IN"], 4),
  ...gen("p18", 2770, ["MX", "AR", "BR", "US-TX", "US-IL", "CA", "MX", "AR"], 8, "charged"),
  // Current user's pledges, one in each status
  pledge("p01", CURRENT_USER_ID, "Amani Otieno", 25, "KE", "pending", 2, "mpesa"),
  pledge("p03", CURRENT_USER_ID, "Amani Otieno", 40, "KE", "pending", 4, "mpesa", 40),
  pledge("p07", CURRENT_USER_ID, "Amani Otieno", 50, "KE", "needs_action", 5, "card"),
  pledge("p04", CURRENT_USER_ID, "Amani Otieno", 40, "KE", "charged", 20, "mpesa"),
  pledge("p11", CURRENT_USER_ID, "Amani Otieno", 20, "KE", "cancelled", 30, "mpesa"),
  pledge("p18", CURRENT_USER_ID, "Amani Otieno", 30, "KE", "refunded", 25, "card"),
];
