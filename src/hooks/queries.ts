import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@/services";
import type { ProjectFilters, SortKey } from "@/types";
import { regionFor } from "@/lib/rules";
import { useAuth } from "./auth";

/** React Query wrappers around the service layer. */
export const qk = {
  projects: (f: ProjectFilters, s: SortKey, r?: string) => ["projects", f, s, r] as const,
  project: (id: string) => ["project", id] as const,
};

export function useInvalidateAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function useCurrentUser() {
  const { signedIn, data: auth } = useAuth();
  return useQuery({
    queryKey: ["me", auth?.userId],
    queryFn: api.getCurrentUser,
    enabled: signedIn,
  });
}

export function useMyRegion(): string | undefined {
  const { data } = useCurrentUser();
  return data ? regionFor({ country: data.country, state: data.state }) : undefined;
}

export function usePrefs() {
  return useQuery({ queryKey: ["prefs"], queryFn: api.getPrefs });
}

export function useUpdatePrefs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.updatePrefs,
    onSuccess: (data) => qc.setQueryData(["prefs"], data),
  });
}

export function useProjects(filters: ProjectFilters, sort: SortKey) {
  const region = useMyRegion();
  return useQuery({
    queryKey: qk.projects(filters, sort, region),
    queryFn: () => api.getProjects(filters, sort, { userRegion: region }),
  });
}

export function useProject(id: string) {
  return useQuery({ queryKey: qk.project(id), queryFn: () => api.getProject(id) });
}

export function useFees() {
  return useQuery({ queryKey: ["fees"], queryFn: api.getFees });
}

export function useMyPledges() {
  return useQuery({ queryKey: ["myPledges"], queryFn: api.getMyPledges });
}

export function useMyPledgedTotal(projectId: string | undefined) {
  return useQuery({
    queryKey: ["myPledgedTotal", projectId],
    queryFn: () => api.getMyPledgedTotal(projectId!),
    enabled: !!projectId,
  });
}

export function usePledgesForProject(projectId: string | undefined) {
  return useQuery({
    queryKey: ["projectPledges", projectId],
    queryFn: () => api.getPledgesForProject(projectId!),
    enabled: !!projectId,
  });
}

export function useSavedProjects() {
  return useQuery({ queryKey: ["saved"], queryFn: api.getSavedProjects });
}

export function useSavedIds() {
  return useQuery({ queryKey: ["savedIds"], queryFn: api.getSavedIds });
}

export function useToggleSave() {
  const inv = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, save }: { id: string; save?: boolean }) => api.toggleSaveProject(id, save),
    onSuccess: inv,
  });
}

export function useCreatePledge() {
  const inv = useInvalidateAll();
  return useMutation({ mutationFn: api.createPledge, onSuccess: inv });
}

export function useNotifications() {
  return useQuery({ queryKey: ["notifications"], queryFn: api.getNotifications });
}

export function useNotificationPrefs() {
  return useQuery({ queryKey: ["notificationPrefs"], queryFn: api.getNotificationPrefs });
}

export function useCreatorProjects() {
  return useQuery({ queryKey: ["creatorProjects"], queryFn: () => api.getProjectsByCreator() });
}

export function useCreatorInbox() {
  return useQuery({ queryKey: ["creatorInbox"], queryFn: api.getCreatorInbox });
}

export function useBackedUpdates() {
  return useQuery({ queryKey: ["backedUpdates"], queryFn: api.getBackedUpdates });
}

// ---------- Private messages ----------

export function useConversations() {
  const { signedIn } = useAuth();
  return useQuery({
    queryKey: ["conversations"],
    queryFn: api.getConversations,
    enabled: signedIn,
    refetchInterval: 30_000,
  });
}

export function useUnreadMessages(): number {
  const { data } = useConversations();
  return data?.filter((c) => c.unread).length ?? 0;
}

// ---------- Who is this person here as? ----------

/**
 * Shapes menus and the home screen around what someone came for. The front-page choice wins;
 * anyone who has created a project also gets the creator menu. Never used to restrict access.
 */
export function useExperience() {
  const { signedIn } = useAuth();
  const { data: prefs } = usePrefs();
  const { data: me } = useCurrentUser();
  const { data: myProjects } = useQuery({
    queryKey: ["creatorProjects"],
    queryFn: () => api.getProjectsByCreator(),
    enabled: signedIn,
  });
  const chosen = prefs?.role;
  const hasProjects = (myProjects?.length ?? 0) > 0;
  const role: "backer" | "creator" | "both" =
    chosen === "both" || (chosen === "backer" && hasProjects)
      ? "both"
      : chosen === "creator"
        ? "creator"
        : hasProjects
          ? "both"
          : "backer";
  return {
    signedIn,
    role,
    backs: role !== "creator",
    creates: role !== "backer",
    isAdmin: !!me?.isAdmin,
  };
}
