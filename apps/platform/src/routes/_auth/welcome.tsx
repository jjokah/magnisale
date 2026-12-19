import { Button, ErrorNote, TextField } from "@magnisale/ui";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Navigate, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { AuthLayout, ConsentCheckbox } from "../../components/AuthLayout";
import { api, call, errorMessage } from "../../lib/api";
import { meQuery, sessionStarted, useMe, useSignOut } from "../../lib/auth";

export const Route = createFileRoute("/_auth/welcome")({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery(meQuery);
    if (!me) throw redirect({ to: "/sign-in", replace: true });
    if (!me.needsOnboarding) throw redirect({ to: "/profiler", replace: true });
  },
  component: Welcome,
});

/** The last step for people who signed up with Google. */
function Welcome() {
  const [companyName, setCompanyName] = useState("");
  const [consent, setConsent] = useState(false);
  const navigate = useNavigate();
  const me = useMe();
  const signOut = useSignOut();
  const finish = useMutation({
    mutationFn: () => call(api.account.onboarding.$post({ json: { companyName, consent: consent as true } })),
    onSuccess: async () => {
      await sessionStarted();
      await navigate({ to: "/profiler", replace: true });
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    finish.mutate();
  }

  if (me.data === null) return <Navigate to="/sign-in" replace />;
  if (me.data?.company) return <Navigate to="/profiler" replace />;

  return (
    <AuthLayout title="One last step" lede="Tell us which business this profile is for.">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-3 rounded-md bg-surface-subtle px-3 py-1 text-small">
        <span className="min-w-0 wrap-anywhere">Signed in as <strong>{me.data?.user.email}</strong></span>
        <button
          type="button"
          className="min-h-11 font-semibold text-action underline underline-offset-4"
          disabled={finish.isPending || signOut.isPending}
          onClick={() => signOut.mutate()}
        >
          {signOut.isPending ? "Signing out…" : "Sign out"}
        </button>
      </div>
      {signOut.isError && <ErrorNote message={errorMessage(signOut.error)} />}
      <form onSubmit={submit} className="flex flex-col gap-4">
        {finish.isError && <ErrorNote message={errorMessage(finish.error)} />}
        <TextField label="Company name" maxLength={200} autoComplete="organization" required autoFocus value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
        <ConsentCheckbox checked={consent} onChange={setConsent} />
        <Button type="submit" disabled={finish.isPending || signOut.isPending} className="w-full">
          {finish.isPending ? "Setting up…" : "Continue"}
        </Button>
      </form>
    </AuthLayout>
  );
}
