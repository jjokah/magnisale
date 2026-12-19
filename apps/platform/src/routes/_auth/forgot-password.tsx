import { Button, ErrorNote, SuccessNote, TextField } from "@magnisale/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { AuthLayout } from "../../components/AuthLayout";
import { privacyNotice } from "../../content/privacy";
import { ApiError, errorMessage } from "../../lib/api";
import { authCall, authClient, metaQuery } from "../../lib/auth";

export const Route = createFileRoute("/_auth/forgot-password")({ component: ForgotPassword });

function ForgotPassword() {
  const [email, setEmail] = useState("");
  const meta = useQuery(metaQuery);
  const send = useMutation({
    mutationFn: () => authCall(authClient.requestPasswordReset({ email, redirectTo: "/reset-password" })),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    send.mutate();
  }

  const unavailable = meta.data?.passwordReset === false || (send.error instanceof ApiError && send.error.status === 503);
  return (
    <AuthLayout title="Reset your password">
      {send.isSuccess ? (
        <SuccessNote>If that email has an account, the link is on its way. It works for one hour.</SuccessNote>
      ) : meta.isPending ? (
        <p role="status">Checking email availability…</p>
      ) : unavailable ? (
        <div role="status" className="flex flex-col gap-3">
          <p>Password reset emails are temporarily unavailable. Please try again later.</p>
          <p className="text-small">
            For help, email{" "}
            <a className="font-semibold text-action underline underline-offset-4" href={`mailto:${privacyNotice.contactEmail}`}>
              {privacyNotice.contactEmail}
            </a>
            . Never include your password or a reset link.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <p className="text-fg-muted">We’ll email you a link to choose a new password.</p>
          {send.isError && <ErrorNote message={errorMessage(send.error)} />}
          <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" disabled={send.isPending} className="w-full">
            {send.isPending ? "Sending…" : "Send the link"}
          </Button>
        </form>
      )}
      <p className="mt-5 text-small">
        <Link to="/sign-in" className="font-semibold text-action">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
