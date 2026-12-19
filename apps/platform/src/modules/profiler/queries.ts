import type { FieldDef, ProfileView, StoredField } from "@magnisale/profiler";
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

export function useLogo(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    ...writeOptions(companyId),
    mutationFn: async (file: File | null) =>
      file ? call(companyApi(companyId).company.logo.$post({ form: { file } })) : call(companyApi(companyId).company.logo.$delete()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKey(companyId) }),
  });
}
