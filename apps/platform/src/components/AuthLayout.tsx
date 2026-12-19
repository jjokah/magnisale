import { Button, ErrorNote, Lockup } from "@magnisale/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Download, Eye, EyeOff, FolderOpen, PencilLine } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { errorMessage } from "../lib/api";
import { authCall, authClient, metaQuery } from "../lib/auth";
import { Logo } from "./Logo";

export function AuthLayout({ title, lede, children }: { title: string; lede?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(23rem,5fr)_6fr]">
      <header className="auth-brand on-dark hidden flex-col justify-between gap-12 p-12 text-white lg:flex xl:p-16">
        <Link to="/" aria-label="Magnisale home" className="flex min-h-11 items-center gap-2 self-start">
          <Lockup />
        </Link>
        <div className="max-w-md">
          <p className="t-eyebrow mb-5 flex items-center gap-3 text-accent">
            <span className="h-0.5 w-8 bg-accent" /> Profiler
          </p>
          <h2 className="t-h1">One place for your business details.</h2>
          <ul className="mt-10 flex flex-col gap-5 text-blue-50">
            {[
              { icon: FolderOpen, label: "Organise your services, customers and goals." },
              { icon: PencilLine, label: "Update your profile as your business changes." },
              { icon: Download, label: "Download a copy when you need it." },
            ].map(({ icon: Icon, label }) => (
              <li className="flex items-center gap-4" key={label}>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/10">
                  <Icon size={21} strokeWidth={1.75} aria-hidden="true" />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
        <Link to="/privacy" className="flex min-h-11 items-center self-start text-small text-blue-100 underline-offset-4 hover:underline">
          Privacy notice
        </Link>
      </header>
      <div className="flex flex-col">
        <header className="wrap flex h-16 items-center justify-between border-b border-line lg:hidden">
          <Logo to="/" />
          <span className="t-eyebrow text-fg-muted">Profiler</span>
        </header>
        <main className="mx-auto flex w-full max-w-[30rem] flex-1 flex-col justify-center px-5 py-8 sm:px-8 sm:py-12">
          <h1 className="t-h2">{title}</h1>
          {lede && <p className="mt-2 text-fg-muted">{lede}</p>}
          <div className="mt-6">{children}</div>
        </main>
        <footer className="mb-4 self-center lg:hidden">
          <Link to="/privacy" className="flex min-h-11 items-center text-small text-fg-muted underline-offset-4 hover:underline">
            Privacy notice
          </Link>
        </footer>
      </div>
    </div>
  );
}

export function PasswordField({ label, help, ...props }: ComponentProps<"input"> & { label: string; help?: string }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          {...props}
          className="input pr-12"
          id={id}
          type={visible ? "text" : "password"}
          aria-describedby={help ? `${id}-help` : undefined}
          autoCapitalize="none"
          spellCheck={false}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-controls={id}
          onClick={() => setVisible(!visible)}
          className="absolute top-0.5 right-0.5 flex size-11 items-center justify-center rounded-md text-fg-muted hover:text-action"
        >
          <Icon size={20} aria-hidden="true" />
        </button>
      </div>
      {help && <p id={`${id}-help`} className="text-caption text-fg-muted">{help}</p>}
    </div>
  );
}

/** Shown only when Google sign-in is configured. Leaves the app for Google. */
export function GoogleButton({ label }: { label: string }) {
  const meta = useQuery(metaQuery);
  const start = useMutation({
    mutationFn: () =>
      authCall(authClient.signIn.social({ provider: "google", callbackURL: "/", errorCallbackURL: "/sign-in" })),
  });
  if (!meta.data?.google) return null;
  return (
    <>
      {start.isError && <ErrorNote message={errorMessage(start.error)} />}
      <Button variant="secondary" className="w-full" disabled={start.isPending} onClick={() => start.mutate()}>
        {label}
      </Button>
      <div className="my-5 flex items-center gap-3 text-caption text-fg-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>
    </>
  );
}

export function ConsentCheckbox({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 text-small">
      <input
        type="checkbox"
        required
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-5 flex-none accent-action"
      />
      <span>
        I agree to Magnisale storing my company information as set out in the{" "}
        <Link to="/privacy" target="_blank" className="font-semibold text-action underline underline-offset-4">
          privacy notice
        </Link>
        .
      </span>
    </label>
  );
}
