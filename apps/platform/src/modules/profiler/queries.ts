import type { FieldDef, ProfileView, StoredField, WebsiteView } from "@magnisale/profiler";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { call, companyApi } from "../../lib/api";
import { withSavedField } from "./profile";

const profileKey = (companyId: string) => ["profile", companyId] as const;

export function profileQuery(companyId: string) {
  return queryOptions({
    queryKey: profileKey(companyId),
    // Field values are a union the JSON type helper cannot follow.
    queryFn: async ({ signal }) =>
      (await call(companyApi(companyId).profile.$get({}, { init: { signal } }))) as unknown as ProfileView,
  });
}

// Serialize writes with logo refreshes to prevent an older response replacing a newer edit.
function writeOptions(companyId: string) {
  return { scope: { id: `profile:${companyId}` } };
}

export function useSaveField(companyId: string, def: FieldDef) {
  const queryClient = useQueryClient();
  const queryKey = profileKey(companyId);
  return useMutation({
    ...writeOptions(companyId),
    mutationFn: (value: unknown) => call(companyApi(companyId).profile.fields.$patch({ json: { path: def.path, value } })),
    onSuccess: async ({ field, updatedAt }) => {
      // An older in-flight read must not overwrite the server's response.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<ProfileView>(queryKey, (profile) =>
        profile && withSavedField(profile, def, field as unknown as StoredField | null, updatedAt),
      );
    },
  });
}

// Under the profile key, so signing out clears both and a save cancels stale reads of both.
const websiteKey = (companyId: string) => [...profileKey(companyId), "website"] as const;

export function websiteQuery(companyId: string) {
  return queryOptions({
    queryKey: websiteKey(companyId),
    queryFn: async ({ signal }) =>
      (await call(companyApi(companyId).profile.website.$get({}, { init: { signal } }))) as unknown as WebsiteView,
    refetchInterval: ({ state }) =>
      ["queued", "running"].includes(state.data?.latest?.status ?? "") ? 3000 : false,
  });
}

export function useReadWebsite(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ url, provider }: { url: string; provider: string }) =>
      call(companyApi(companyId).profile.website.$post({ json: { url, provider, agree: true } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: websiteKey(companyId) }),
  });
}

/** Accepting saves the value on the server and removes the suggestion in one step. */
export function useReviewSuggestion(companyId: string, def: FieldDef) {
  const queryClient = useQueryClient();
  const queryKey = profileKey(companyId);
  return useMutation({
    ...writeOptions(companyId),
    mutationFn: async ({ id, accept }: { id: string; accept: boolean }) => {
      const suggestion = companyApi(companyId).profile.suggestions[":id"];
      if (accept) return call(suggestion.accept.$post({ param: { id } }));
      await call(suggestion.$delete({ param: { id } }));
      return null;
    },
    onSuccess: async (saved, { id }) => {
      if (saved) {
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<ProfileView>(queryKey, (profile) =>
          profile && withSavedField(profile, def, saved.field as unknown as StoredField | null, saved.updatedAt),
        );
      }
      queryClient.setQueryData<WebsiteView>(websiteKey(companyId), (view) =>
        view && { ...view, suggestions: view.suggestions.filter((s) => s.id !== id) },
      );
    },
    // Another tab may have handled it already.
    onError: () => queryClient.invalidateQueries({ queryKey: websiteKey(companyId) }),
  });
}

export function useLogo(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    ...writeOptions(companyId),
    mutationFn: async (file: File | null) =>
      file ? call(companyApi(companyId).company.logo.$post({ form: { file } })) : call(companyApi(companyId).company.logo.$delete()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKey(companyId) }),
  });
}
