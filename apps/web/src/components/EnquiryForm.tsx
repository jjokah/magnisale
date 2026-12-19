import { ArrowRight, ArrowUpRight, CircleCheck, LoaderCircle } from "lucide-react";
import { Button } from "@magnisale/ui";
import { contact, site, whatsappCta, whatsappHref } from "../content/site";

const card = "on-light reveal-scroll min-w-0 rounded-xl bg-surface p-5 text-fg shadow-lg sm:p-8";

// A native POST works without scripts. scripts/contact.ts adds inline feedback.
export function EnquiryForm() {
  const { form } = contact;
  const input = (field: keyof typeof form.errors) => ({
    id: `enquiry-${field}`,
    name: field,
    required: true,
    className: "input aria-invalid:border-danger",
  });
  const error = (field: keyof typeof form.errors) => (
    <p id={`enquiry-${field}-error`} className="text-small text-danger" hidden>
      {form.errors[field]}
    </p>
  );

  return (
    <>
      <form
        id="enquiry"
        action={site.formEndpoint}
        method="POST"
        aria-labelledby="enquiry-title"
        className={`${card} flex flex-col gap-5`}
      >
        <div>
          <h3 id="enquiry-title" className="t-h3">{form.title}</h3>
          <p className="mt-1 text-small text-fg-muted">{form.required}</p>
        </div>

        <input type="hidden" name="access_key" value={site.formKey.trim()} />
        <input type="hidden" name="subject" value={form.subject} />
        <input type="hidden" name="from_name" value={`${site.name} website`} />
        <input type="checkbox" name="botcheck" tabIndex={-1} autoComplete="off" hidden />

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="field">
            <label htmlFor="enquiry-name">{form.name}</label>
            <input {...input("name")} maxLength={100} autoComplete="name" />
            {error("name")}
          </div>
          <div className="field">
            <label htmlFor="enquiry-business">{form.business}</label>
            <input {...input("business")} maxLength={150} autoComplete="organization" />
            {error("business")}
          </div>
        </div>
        <div className="field">
          <label htmlFor="enquiry-contact">{form.contact}</label>
          <input {...input("contact")} maxLength={150} autoCapitalize="none" spellCheck={false} />
          {error("contact")}
        </div>
        <div className="field">
          <label htmlFor="enquiry-message">{form.message}</label>
          <textarea
            {...input("message")}
            maxLength={3000}
            rows={4}
            placeholder={form.messagePlaceholder}
            aria-describedby="enquiry-message-hint"
          />
          {error("message")}
          <p id="enquiry-message-hint" className="text-caption text-fg-muted">
            {form.messageHint}
          </p>
        </div>

        <p id="enquiry-failure" role="alert" className="rounded-md bg-danger-tint px-4 py-3 text-ui text-danger" hidden>
          {form.failed}{" "}
          <a href={`mailto:${site.email}`} className="font-semibold underline underline-offset-4">
            {site.email}
          </a>
          .
        </p>

        <div className="flex flex-col gap-3">
          <p id="enquiry-notice" className="text-small text-fg-muted">
            {form.note}{" "}
            <a
              href={site.privacyNotice.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-action underline underline-offset-4 hover:text-action-hover"
            >
              {site.privacyNotice.label}
              <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">{form.newTab}</span>
            </a>
          </p>
          <Button type="submit" size="lg" aria-describedby="enquiry-notice" className="group w-full">
            <span aria-live="polite" data-sending={form.sending} data-retry={form.retry}>{form.submit}</span>
            <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" className="group-aria-disabled:hidden" />
            <LoaderCircle
              size={20}
              strokeWidth={1.75}
              aria-hidden="true"
              className="hidden group-aria-disabled:block motion-safe:animate-spin"
            />
          </Button>
        </div>
      </form>

      <div id="enquiry-success" role="status" className={`${card} flex flex-col items-start gap-4`} hidden>
        <CircleCheck size={40} strokeWidth={1.75} aria-hidden="true" className="text-success" />
        <h3 tabIndex={-1} className="t-h3 outline-none">
          {form.sentTitle}
        </h3>
        <p className="text-fg-muted">{form.sentBody}</p>
        {whatsappHref && (
          <p className="flex flex-wrap items-center gap-x-2 text-fg-muted">
            {form.sentWhatsapp}
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="link min-h-11">
              {whatsappCta}
              <ArrowUpRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </a>
          </p>
        )}
      </div>
    </>
  );
}
