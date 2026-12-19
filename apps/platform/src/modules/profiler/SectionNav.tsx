import type { SectionId } from "@magnisale/profiler";
import {
  BookOpen, BriefcaseBusiness, Building2, ChevronDown, CircleCheck, ContactRound,
  List, MessagesSquare, Package, ShieldCheck, Target, Users, WandSparkles, type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { ProfileSection } from "./profile";

const icons: Partial<Record<SectionId, LucideIcon>> = {
  identity: Building2,
  story: BookOpen,
  offerings: Package,
  customers: BriefcaseBusiness,
  brandVoice: MessagesSquare,
  contact: ContactRound,
  team: Users,
  proof: ShieldCheck,
  goals: Target,
  aiContext: WandSparkles,
};

export function SectionNav({ sections }: { sections: ProfileSection[] }) {
  const [active, setActive] = useState<SectionId>();

  useEffect(() => {
    const targets = sections.map(({ id }) => ({ id, element: document.getElementById(id) }));
    let frame = 0;
    function measure() {
      frame = 0;
      const bottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 1;
      const target = bottom && window.scrollY > 0
        ? targets.at(-1)
        : targets.findLast(({ element }) => element && element.getBoundingClientRect().top <= 160);
      setActive(target?.id ?? targets[0]?.id);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [sections]);

  if (!sections.length) return null;
  return (
    <nav
      aria-label="Profile sections"
      className="sticky top-16 z-10 self-start bg-surface-subtle py-2 lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:p-1"
    >
      <div className="relative lg:hidden">
        <List aria-hidden="true" size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-action" />
        <select
          aria-label="Jump to a profile section"
          className="input appearance-none pl-12 font-semibold"
          value={active ?? sections[0]?.id}
          onChange={(event) => document.getElementById(event.target.value)?.scrollIntoView()}
        >
          {sections.map(({ id, label, filled, total }) => (
            <option key={id} value={id}>{label} · {filled} of {total} filled</option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" size={18} className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2" />
      </div>
      <ul className="hidden flex-col gap-1 lg:flex">
        {sections.map(({ id, label, filled, total }) => {
          const Icon = icons[id] ?? List;
          return (
            <li key={id}>
              <a
                aria-current={active === id ? "location" : undefined}
                href={`#${id}`}
                className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-ui transition-colors ${
                  active === id ? "bg-blue-100 font-semibold text-action" : "font-medium text-ink-600 hover:bg-surface hover:text-fg"
                }`}
              >
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                <span className="flex-1">{label}</span>
                {filled === total && <CircleCheck className="text-success" size={16} aria-hidden="true" />}
                <span aria-hidden="true" className="text-caption tabular-nums">{filled}/{total}</span>
                <span className="sr-only">{filled} of {total} fields filled</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
