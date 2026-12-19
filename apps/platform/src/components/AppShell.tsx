import { ErrorNote } from "@magnisale/ui";
import { useMutation } from "@tanstack/react-query";
import { Link, Navigate, Outlet, useNavigate } from "@tanstack/react-router";
import { Building2, LogOut, Settings } from "lucide-react";
import { errorMessage } from "../lib/api";
import { authCall, authClient, useMe } from "../lib/auth";
import { clearSession, notifySessionChange } from "../lib/query";
import { Logo } from "./Logo";

const NAV = [
  { to: "/profiler", label: "Profile", icon: Building2 },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell() {
  const me = useMe();
  const navigate = useNavigate();
  const signOut = useMutation({
    mutationFn: () => authCall(authClient.signOut()),
    onSuccess: async () => {
      clearSession();
      notifySessionChange();
      await navigate({ to: "/sign-in", replace: true });
    },
  });

  if (me.data === null) return <Navigate to="/sign-in" replace />;
  if (me.data?.needsOnboarding) return <Navigate to="/welcome" replace />;

  return (
    <div className="min-h-dvh bg-surface-subtle">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-40 focus:rounded-md focus:bg-surface focus:p-3">
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="wrap flex h-16 items-center gap-3 sm:gap-6 lg:gap-8">
          <Logo compact />
          <nav aria-label="Main" className="flex flex-1 items-center gap-1">
            {NAV.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="flex min-h-11 items-center gap-2 rounded-md px-2 text-ui font-semibold transition-colors sm:px-4"
                activeOptions={{ includeHash: false }}
                activeProps={{ className: "bg-action-tint text-action" }}
                inactiveProps={{ className: "text-fg-muted hover:bg-surface-subtle hover:text-fg" }}
              >
                <Icon size={17} strokeWidth={1.75} aria-hidden="true" className="hidden sm:block" />
                {label}
              </Link>
            ))}
          </nav>
          <span className="hidden max-w-48 truncate text-small font-medium text-ink-600 md:block">{me.data?.company?.name}</span>
          <button
            type="button"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
            aria-label="Sign out"
            title="Sign out"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-md text-small font-semibold text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg sm:px-3"
          >
            <LogOut size={19} strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">{signOut.isPending ? "Signing out…" : "Sign out"}</span>
          </button>
        </div>
        {signOut.isError && <ErrorNote message={errorMessage(signOut.error)} />}
      </header>
      <main id="content" tabIndex={-1} key={me.data?.company?.id} className="wrap py-6 outline-none sm:py-8 lg:py-10">
        <Outlet />
      </main>
    </div>
  );
}
