import { Lockup } from "@magnisale/ui";
import { Link } from "@tanstack/react-router";

export function Logo({ to = "/profiler", compact = false }: { to?: "/" | "/profiler"; compact?: boolean }) {
  return (
    <Link to={to} aria-label="Magnisale home" className="flex min-h-11 shrink-0 items-center gap-[7px] text-action lg:gap-2">
      <Lockup nameClassName={compact ? "hidden sm:inline" : ""} />
    </Link>
  );
}
