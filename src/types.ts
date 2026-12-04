// Domain types shared by services, mocks and UI.
// Dates are ISO strings so data can be serialised to/from any backend.

export type CauseArea =
  | "technical-alignment"
  | "interpretability"
  | "evals"
  | "governance"
  | "field-building"
  | "upskilling"
  | "travel"
  | "compute"
  | "communications";

export type ProjectType = "learning" | "travel" | "research" | "event" | "compute";

export type PaymentMethod = "card" | "mpesa" | "apple_pay" | "google_pay";

export type PledgeStatus = "pending" | "needs_action" | "charged" | "cancelled" | "refunded";

/** Lifecycle status stored on the project record. */
export type ProjectRecordStatus = "draft" | "in_review" | "live" | "rejected" | "frozen" | "merged";

/** Funding outcome derived by the rules engine. */
export type FundingOutcome = "active" | "released" | "partial" | "not_funded" | "frozen" | "merged";

export type LinkKind = "github" | "linkedin" | "lesswrong" | "alignmentForum" | "scholar";

export type BadgeKind =
  | "verified_identity"
  | "first_project"
  | "delivered"
  | "endorsed"
  | "top_donor"
  | "on_time_reports";

export interface User {
  id: string;
  name: string;
  handle: string;
  avatarUrl?: string;
  bio: string;
  /** ISO 3166-1 alpha-2 country code, e.g. "KE" */
  country: string;
  /** US state code when country === "US" */
  state?: string;
  /** Self-reported profile links (https only). Not verified. */
  links: Partial<Record<LinkKind, string>>;
  /** Accounts proven by signing in with them. GitHub holds the username. */
  verifiedAccounts?: { github?: string; google?: boolean };
  badges: BadgeKind[];
  /** 0–100 */
  reputation: number;
  isAdmin?: boolean;
  joinedAt: string;
}

export interface BudgetItem {
  id: string;
  label: string;
  amount: number;
}

export interface Milestone {
  id: string;
  title: string;
  dueDate: string;
  done: boolean;
}

export interface Project {
  id: string;
  title: string;
  pitch: string;
  description: string;
  causeArea: CauseArea;
  type: ProjectType;
  coverImage: string;
  creatorId: string;
  /** Funding target in USD */
  target: number;
  createdAt: string;
  deadline: string;
  budgetItems: BudgetItem[];
  milestones: Milestone[];
  goals: string;
  progressSoFar: string;
  /** What happens if only partially funded */
  partialPlan: string;
  status: ProjectRecordStatus;
  reportDeadline: string;
  /** Optional matching pool that applies */
  /** Sample project shown to explain the site. Never accepts pledges. */
  isDemo?: boolean;
  /** Set when this project was combined into a joint project. */
  mergedInto?: string;
  matchingPoolId?: string;
}

export interface Pledge {
  id: string;
  projectId: string;
  donorId: string;
  donorName: string;
  /** Amount pledged to the project (USD) */
  amount: number;
  /** Processing fee paid by donor */
  fee: number;
  /** Total charge = amount + fee */
  charge: number;
  method: PaymentMethod;
  /** Region code, e.g. "KE" or "US-CA" */
  region: string;
  status: PledgeStatus;
  createdAt: string;
  matchedAmount?: number;
}

export interface Question {
  id: string;
  projectId: string;
  askerName: string;
  text: string;
  answer?: string;
  createdAt: string;
  answeredAt?: string;
}

export interface Update {
  id: string;
  projectId: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface Endorsement {
  id: string;
  projectId: string;
  endorserName: string;
  endorserTitle: string;
  quote: string;
  createdAt: string;
}

export interface MatchingPool {
  id: string;
  name: string;
  sponsor: string;
  causeAreas: CauseArea[];
  /** e.g. 1 = 1:1 match */
  ratio: number;
  /** Max matched amount per pledge */
  capPerPledge: number;
  total: number;
  remaining: number;
  active: boolean;
}

export type GpuType = "A100 40GB" | "A100 80GB" | "H100 80GB" | "L4" | "RTX 4090";

export interface ComputeRequest {
  id: string;
  requesterId: string;
  title: string;
  gpuType: GpuType;
  gpuHours: number;
  durationDays: number;
  purpose: string;
  status: "submitted" | "matched" | "declined" | "fulfilled";
  partnerId?: string;
  createdAt: string;
}

export interface ComputePartner {
  id: string;
  name: string;
  gpuTypes: GpuType[];
  hoursAvailable: number;
  active: boolean;
}

export interface Endorser {
  id: string;
  name: string;
  title: string;
  verified: boolean;
  endorsementsGiven: number;
}

export type NotificationType =
  | "pledge_update"
  | "project_funded"
  | "project_not_funded"
  | "new_question"
  | "creator_update"
  | "deadline_reminder"
  | "region_needed"
  | "new_message"
  | "merge_suggested"
  | "merge_update";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  projectId?: string;
  createdAt: string;
  read: boolean;
}

export type NotificationPrefs = Record<NotificationType, boolean>;

/** What someone came for. Shapes menus and the home screen only; never limits access. */
export type UserRole = "backer" | "creator" | "both";

export interface AppPrefs {
  onboarded: boolean;
  role?: UserRole;
  causes: CauseArea[];
  /** The user's own interests, matched against project text. */
  interests: string[];
  darkMode: boolean;
  reducedMotion: boolean;
}

export interface Report {
  id: string;
  projectId: string;
  reason: string;
  details: string;
  createdAt: string;
  status: "open" | "resolved" | "dismissed";
}

export interface FeeRate {
  /** Percentage as a fraction, e.g. 0.029 */
  pct: number;
  /** Fixed fee in USD */
  fixed: number;
}

export type FeeConfig = Record<PaymentMethod, FeeRate> & { platformPct: number };

export interface ProjectStats {
  raised: number;
  donorCount: number;
  regions: string[];
  regionCount: number;
  percent: number;
  daysLeft: number;
  outcome: FundingOutcome;
  qualifies: boolean;
  matchedTotal: number;
}

export interface ProjectWithStats extends Project {
  stats: ProjectStats;
  creator: User;
  endorsementCount: number;
  matchingPool?: MatchingPool;
}

export interface ProjectDetail extends ProjectWithStats {
  endorsements: Endorsement[];
  questions: Question[];
  updates: Update[];
  /** People behind a joint project and their share of the budget. Empty for solo projects. */
  members: ProjectMember[];
  /** Projects that were combined into this one. */
  combinedFrom: { id: string; title: string }[];
  /** The joint project this one became part of. */
  mergedIntoProject?: { id: string; title: string };
}

export interface ProjectMember {
  userId: string;
  name: string;
  /** Fraction of the budget, 0-1 (used to split payouts). */
  share: number;
}

export type MergeResponse = "pending" | "accepted" | "declined";
export type MergeStatus = "open" | "declined" | "withdrawn" | "merged" | "closed";

export interface MergeSuggestion {
  id: string;
  title: string;
  reason: string;
  status: MergeStatus;
  createdAt: string;
  suggestedByName: string;
  suggestedByMe: boolean;
  mergedProjectId?: string;
  combinedTarget: number;
  projects: {
    projectId: string;
    title: string;
    target: number;
    coverImage: string;
    creatorName: string;
    response: MergeResponse;
    /** The signed-in user created this project (and can accept/decline it). */
    mine: boolean;
  }[];
}

export interface ProjectFilters {
  search?: string;
  causeAreas?: CauseArea[];
  types?: ProjectType[];
  budgetMin?: number;
  budgetMax?: number;
  fundedMin?: number;
  daysLeftMax?: number;
  region?: string;
  hasEndorsements?: boolean;
  includeEnded?: boolean;
}

export type SortKey =
  | "ending_soon"
  | "closest_to_goal"
  | "newest"
  | "smallest_budget"
  | "most_endorsed"
  | "needs_my_region";

export interface ProjectDraft {
  title: string;
  pitch: string;
  description: string;
  causeArea: CauseArea | "";
  type: ProjectType | "";
  coverImage: string;
  goals: string;
  progressSoFar: string;
  milestones: Milestone[];
  target: number;
  budgetItems: BudgetItem[];
  deadlineDays: number;
  partialPlan: string;
  bio: string;
  links: Partial<Record<LinkKind, string>>;
  payoutMethod: "bank" | "mpesa" | "";
  payoutAccount: string;
  updatedAt?: string;
}

/** A private conversation between one person and a project's creator. */
export interface Conversation {
  id: string;
  projectId: string;
  projectTitle: string;
  projectCover: string;
  /** The other person in the conversation (from the viewer's side). */
  otherName: string;
  /** True when the viewer is the project's creator. */
  iAmCreator: boolean;
  lastMessageAt: string;
  lastMessage?: { body: string; mine: boolean };
  unread: boolean;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  body: string;
  createdAt: string;
  mine: boolean;
  senderName: string;
}
