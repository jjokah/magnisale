import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Logo } from "../components/Logo";
import { privacyNotice } from "../content/privacy";
import { metaQuery } from "../lib/auth";

export const Route = createFileRoute("/privacy")({ component: Privacy });

function Privacy() {
  const notice = privacyNotice(useQuery(metaQuery).data?.aiProvider);
  return (
    <div className="min-h-dvh bg-surface">
      <header className="wrap flex h-16 items-center border-b border-line">
        <Logo to="/" />
      </header>
      <main className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="t-h1">{notice.title}</h1>
        <p className="mt-2 text-small text-fg-muted">
          Effective{" "}
          <time dateTime={notice.version}>
            {new Date(notice.version).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" })}
          </time>
        </p>
        <p className="mt-6">{notice.introduction}</p>
        {notice.sections.map((section) => (
          <section key={section.heading} className="mt-8">
            <h2 className="t-h3">{section.heading}</h2>
            {section.body.map((line) => (
              <p key={line} className="mt-3">
                {line}
              </p>
            ))}
          </section>
        ))}
        <section className="mt-8">
          <h2 className="t-h3">Contact</h2>
          <p className="mt-3">
            For anything about your data, email{" "}
            <a href={`mailto:${notice.contactEmail}`} className="font-semibold text-action underline underline-offset-4">
              {notice.contactEmail}
            </a>
            .
          </p>
          <a href="https://ndpc.gov.ng/" className="mt-3 inline-block font-semibold text-action underline underline-offset-4">
            Nigeria Data Protection Commission
          </a>
        </section>
      </main>
    </div>
  );
}
