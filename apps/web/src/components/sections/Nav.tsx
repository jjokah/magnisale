import { Menu, X } from "lucide-react";
import { Button } from "@magnisale/ui";
import { Logo } from "../Logo";
import { blog, cta, footer } from "../../content/site";
import { mainNavFor, sectionOf } from "../../navigation";
import type { Route } from "../../routes";

export function Nav({ page, hasBlog }: { page: Route["kind"] | "missing"; hasBlog: boolean }) {
  const mainNav = mainNavFor(hasBlog);
  const items = (mobile: boolean) => mainNav.map(({ href, label }) => (
    <li key={href}>
      <a
        href={href}
        data-section={page === "home" ? sectionOf(href) : undefined}
        aria-current={(page === "post" || page === "blog") && href === blog.link.href ? "true" : undefined}
        className={mobile
          ? "flex min-h-12 items-center border-b border-line font-medium aria-[current]:text-action"
          : "relative py-3 text-ui font-medium text-ink-600 transition-colors after:absolute after:inset-x-0 after:bottom-1 after:h-0.5 after:scale-x-0 after:rounded-pill after:bg-action after:transition-transform hover:text-fg motion-reduce:after:transition-none aria-[current]:text-action aria-[current]:after:scale-x-100"}
      >
        {label}
      </a>
    </li>
  ));

  return (
    <header className="relative top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-md data-ready:sticky lg:sticky">
      <nav aria-label="Main" className="wrap flex h-16 items-center justify-between gap-4 lg:h-20">
        <Logo home={page === "home"} className="text-action" />
        <ul className="hidden items-center gap-6 lg:flex lg:gap-8">{items(false)}</ul>
        <Button href={cta.href} variant="secondary" size="sm" className="ml-auto hidden sm:inline-flex lg:ml-0">
          {cta.label}
        </Button>
        <details id="mobile-menu" className="group lg:hidden">
          <summary className="-mr-2 flex size-11 list-none items-center justify-center rounded-md hover:bg-surface-subtle [&::-webkit-details-marker]:hidden">
            <span className="sr-only">Main menu</span>
            <Menu strokeWidth={1.75} aria-hidden="true" className="group-open:hidden" />
            <X strokeWidth={1.75} aria-hidden="true" className="hidden group-open:block" />
          </summary>
          <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-b border-line bg-surface shadow-lg">
            <ul className="wrap flex flex-col pt-2 pb-5">
              {items(true)}
              <li>
                <a href={footer.contactLink.href} className="flex min-h-12 items-center font-medium">
                  {footer.contactLink.label}
                </a>
              </li>
              <li className="pt-3 sm:hidden">
                <Button href={cta.href} className="w-full">{cta.label}</Button>
              </li>
            </ul>
          </div>
        </details>
      </nav>
    </header>
  );
}
