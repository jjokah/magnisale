import { Check, Copy, MessageCircle } from "lucide-react";
import { Button, Mark } from "@magnisale/ui";
import { EnquiryForm } from "../EnquiryForm";
import { contact, site, whatsappCta, whatsappHref } from "../../content/site";

// Without JavaScript or clipboard access, the address remains selectable.
function Email() {
  return (
    <span className="relative flex min-w-0 items-center justify-center gap-1">
      <a
        href={`mailto:${site.email}`}
        className="flex min-h-12 items-center font-semibold underline-offset-4 select-all hover:underline"
      >
        {site.email}
      </a>
      <button
        type="button"
        id="copy-email"
        hidden
        data-email={site.email}
        data-success={contact.copied}
        data-failure={contact.copyFailed}
        aria-label={contact.copy}
        title={contact.copy}
        className="group flex size-11 shrink-0 items-center justify-center rounded-md text-blue-100 transition-[color,background-color] duration-140 ease-standard hover:bg-white/10 hover:text-white"
      >
        <Check size={18} strokeWidth={2} aria-hidden="true" className="hidden group-data-copied:block" />
        <Copy size={18} strokeWidth={1.75} aria-hidden="true" className="group-data-copied:hidden" />
      </button>
      <span id="copy-status" role="status" className="absolute top-full text-center text-caption text-blue-100" />
    </span>
  );
}

export function Contact() {
  const hasForm = site.formKey.trim() !== "";

  return (
    <section id="contact" aria-labelledby="contact-title" className="on-dark band-blue section text-white">
      <div className="wrap grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="reveal-scroll flex min-w-0 flex-col gap-4 sm:gap-6">
          <p className="t-eyebrow text-blue-100">{contact.eyebrow}</p>
          <h2 id="contact-title" className="t-h1">{contact.title}</h2>
          <p className="t-lede text-blue-100">{contact.body}</p>

          <ul className="flex flex-col gap-2 font-medium sm:flex-row sm:flex-wrap sm:gap-x-6">
            {contact.trust.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check size={18} strokeWidth={2} aria-hidden="true" className="flex-none text-blue-200" />
                {item}
              </li>
            ))}
          </ul>

          {/* One lime action on the blue: WhatsApp when there is a number,
              otherwise email when there is no form to send instead. */}
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            {whatsappHref ? (
              <Button href={whatsappHref} variant="accent" size="lg" target="_blank" rel="noopener noreferrer">
                <MessageCircle size={20} strokeWidth={1.75} aria-hidden="true" />
                {whatsappCta}
              </Button>
            ) : (
              !hasForm && (
                <Button href={`mailto:${site.email}`} variant="accent" size="lg">
                  {contact.emailCta}
                </Button>
              )
            )}
            <Email />
          </div>
        </div>

        {hasForm ? (
          <EnquiryForm />
        ) : (
          // Without the form, the mark fills the space: whole, large and unaltered.
          <Mark className="hidden w-60 flex-none justify-self-end lg:block" />
        )}
      </div>
    </section>
  );
}
