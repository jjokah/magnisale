import { ArrowRight, Check, MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@magnisale/ui";
import { cta, hero, whatsappCta, whatsappHref } from "../../content/site";

export function Hero({ children }: { children: ReactNode }) {
  return (
    <section id="top" className="hero">
      <div className="wrap grid items-center gap-8 py-8 sm:gap-10 sm:py-12 lg:grid-cols-[minmax(0,1fr)_27.5rem] lg:gap-10 lg:py-16 xl:grid-cols-[minmax(0,1fr)_33.75rem] xl:gap-16 xl:py-20">
        <div className="flex flex-col items-start gap-4 sm:gap-6">
          <p className="t-eyebrow inline-flex items-center gap-3 text-action">
            <span aria-hidden="true" className="h-0.5 w-8 flex-none bg-action" />
            {hero.eyebrow}
          </p>
          <h1 className="t-display max-w-[16ch]">{hero.title} <span className="text-action">{hero.highlight}</span></h1>
          <p className="t-lede max-w-[34rem] text-ink-600">{hero.lede}</p>

          {/* Wraps where the column is narrower than both buttons (around
              1024 px, beside the example), instead of running into it. */}
          <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            <Button href={cta.href} size="lg" className="lg:max-xl:px-4">
              {cta.label}
              <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
            </Button>
            {whatsappHref ? (
              <Button href={whatsappHref} variant="secondary" size="lg" className="lg:max-xl:px-4" target="_blank" rel="noopener noreferrer">
                <MessageCircle size={20} strokeWidth={1.75} aria-hidden="true" />
                {whatsappCta}
              </Button>
            ) : (
              <a href={hero.secondary.href} className="link h-12 justify-center px-2 sm:h-14">
                {hero.secondary.label}
                <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
              </a>
            )}
          </div>

          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-small text-ink-600">
            {hero.trust.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check size={16} strokeWidth={2} aria-hidden="true" className="flex-none text-success" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        {children}
      </div>
    </section>
  );
}
