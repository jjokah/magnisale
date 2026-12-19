import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api";

export const ME_KEY = ["me"] as const;

// Never transfer cached profile data or pending mutations between accounts.
export function clearSession() {
  queryClient.removeQueries({ queryKey: ["profile"] });
  queryClient.getMutationCache().clear();
  void queryClient.cancelQueries({ queryKey: ME_KEY });
  queryClient.setQueryData(ME_KEY, null);
}

const changes = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("magnisale-session");

export function notifySessionChange() {
  changes?.postMessage("changed");
}

changes?.addEventListener("message", () => {
  // A reset link can legitimately be open while the user signs out elsewhere.
  if (["/privacy", "/reset-password"].includes(location.pathname)) return;
  queryClient.clear();
  location.reload();
});

function handleError(error: unknown) {
  if (!(error instanceof ApiError)) return;
  if (error.status === 401) clearSession();
  if (error.code === "COMPANY_CHANGED") {
    queryClient.clear();
    location.reload();
  }
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleError }),
  mutationCache: new MutationCache({ onError: handleError }),
  defaultOptions: {
    mutations: { networkMode: "always" },
    queries: {
      refetchOnWindowFocus: false,
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    },
  },
});
