import { Button, ErrorNote } from "@magnisale/ui";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";

const titles: Record<string, string> = {
  "/profiler": "Company profile",
  "/settings": "Settings",
  "/privacy": "Privacy notice",
  "/sign-in": "Sign in",
  "/sign-up": "Create account",
  "/welcome": "Welcome",
  "/forgot-password": "Reset password",
  "/reset-password": "Choose a new password",
};

function Root() {
  const path = useLocation({ select: (location) => location.pathname });
  useEffect(() => {
    document.title = (titles[path.replace(/\/$/, "")] ?? "Page not found") + " | Magnisale";
  }, [path]);
  return <Outlet />;
}

function Loading() {
  return <p role="status" className="p-8 text-center text-fg-muted">Loading…</p>;
}

function LoadFailed() {
  return (
    <main className="mx-auto flex max-w-md flex-col items-start gap-5 p-8">
      <h1 className="t-h3">Could not load this page</h1>
      <ErrorNote message="Check your connection and try again." />
      <Button onClick={() => location.reload()}>Try again</Button>
    </main>
  );
}

function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <p className="t-eyebrow text-action">404</p>
      <h1 className="t-h2 mt-3">Page not found</h1>
      <Link to="/profiler" className="link mt-6 min-h-11">Go to your profile</Link>
    </main>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Root,
  pendingComponent: Loading,
  errorComponent: LoadFailed,
  notFoundComponent: NotFound,
});
