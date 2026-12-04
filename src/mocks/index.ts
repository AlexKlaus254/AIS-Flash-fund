/**
 * Mock seed. ONLY the service layer (src/services) may import from here.
 */
import { DEFAULT_FEES } from "@/lib/fees";
import type {
  AppNotification,
  AppPrefs,
  ComputePartner,
  ComputeRequest,
  Endorsement,
  Endorser,
  FeeConfig,
  MatchingPool,
  NotificationPrefs,
  Pledge,
  Project,
  ProjectDraft,
  Question,
  Report,
  Update,
  User,
} from "@/types";
import { users, CURRENT_USER_ID } from "./users";
import { projects } from "./projects";
import { pledges } from "./pledges";
import * as misc from "./misc";

export { CURRENT_USER_ID };

export type { AppPrefs } from "@/types";

export interface MockDb {
  users: User[];
  projects: Project[];
  pledges: Pledge[];
  questions: Question[];
  updates: Update[];
  endorsements: Endorsement[];
  matchingPools: MatchingPool[];
  computeRequests: ComputeRequest[];
  computePartners: ComputePartner[];
  endorsers: Endorser[];
  reports: Report[];
  notifications: AppNotification[];
  notificationPrefs: NotificationPrefs;
  savedProjectIds: string[];
  fees: FeeConfig;
  draft: ProjectDraft | null;
  prefs: AppPrefs;
  linkedAccounts: Record<string, boolean>;
}

export function createSeed(): MockDb {
  return structuredClone({
    users,
    projects,
    pledges,
    questions: misc.questions,
    updates: misc.updates,
    endorsements: misc.endorsements,
    matchingPools: misc.matchingPools,
    computeRequests: misc.computeRequests,
    computePartners: misc.computePartners,
    endorsers: misc.endorsers,
    reports: misc.reports,
    notifications: misc.notifications,
    notificationPrefs: misc.notificationPrefs,
    savedProjectIds: misc.savedProjectIds,
    fees: DEFAULT_FEES,
    draft: null,
    prefs: { onboarded: false, causes: [], interests: [], darkMode: false, reducedMotion: false },
    linkedAccounts: {
      github: true,
      lesswrong: true,
      linkedin: false,
      alignmentForum: false,
      scholar: false,
    },
  });
}
