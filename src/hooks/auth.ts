import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@/services";

export const AUTH_KEY = ["auth"] as const;

/** Current session summary. `isPending` while the browser restores the session. */
export function useAuth() {
  const q = useQuery({ queryKey: AUTH_KEY, queryFn: api.getAuthState, staleTime: Infinity });
  return { ...q, signedIn: !!q.data?.userId };
}

/** Mount once: refetch everything when the user signs in or out. */
export function useAuthSync() {
  const qc = useQueryClient();
  useEffect(() => api.onAuthChange(() => void qc.invalidateQueries()), [qc]);
}

export function useSignOut() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.signOut, onSuccess: () => qc.invalidateQueries() });
}

export function useStartPhoneVerification() {
  return useMutation({ mutationFn: api.startPhoneVerification });
}

export function useConfirmPhoneVerification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ phone, code }: { phone: string; code: string }) =>
      api.confirmPhoneVerification(phone, code),
    onSuccess: (state) => qc.setQueryData(AUTH_KEY, state),
  });
}
