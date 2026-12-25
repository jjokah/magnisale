import type { ProfileView, WebsiteView } from "@magnisale/profiler";
import { WEBSITE_FAILURES, type AiDisclosure } from "@magnisale/profiler/website";
import { Button, ErrorNote, StatusBadge, TextField } from "@magnisale/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Globe, X } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { errorMessage } from "../../lib/api";
import { FieldValueView } from "./FieldValueView";
import { useReadWebsite, useReviewSuggestion, websiteQuery } from "./queries";
import { suggestionRows, type SuggestionRow } from "./suggestions";

function ReadForm({
  companyId,
  provider,
  initialUrl,
  pending,
  onStarted,
}: {
  companyId: string;
  provider: AiDisclosure;
  initialUrl: string;
  pending: number;
  onStarted: () => void;
}) {
  const [url, setUrl] = useState(initialUrl);
  // Holds the name agreed to, so a change of provider clears the box.
  const [agreed, setAgreed] = useState("");
  const read = useReadWebsite(companyId);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (read.isPending) return;
    if (pending && !window.confirm(`This replaces the ${pending} suggestion${pending === 1 ? "" : "s"} you have not reviewed. Continue?`)) return;
    read.mutate({ url, provider: provider.name }, { onSuccess: onStarted });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        label="Website address"
        inputMode="url"
        autoComplete="url"
        placeholder="yourbusiness.com"
        required
        maxLength={2048}
        value={url}
        onChange={(event) => setUrl(event.target.value)}
      />
      <label className="flex items-start gap-3 text-small">
        <input
          type="checkbox"
          required
          checked={agreed === provider.name}
          onChange={(event) => setAgreed(event.target.checked ? provider.name : "")}
          className="mt-0.5 size-5 flex-none accent-action"
        />
        <span>
          This is my organisation’s website. I agree to Magnisale sending the text of up to six of its pages to{" "}
          {provider.name}, an AI provider in {provider.country}, to suggest profile details, as set out in the{" "}
          <Link to="/privacy" target="_blank" className="font-semibold text-action underline underline-offset-4">
            privacy notice
          </Link>
          .<span className="mt-1 block text-fg-muted">{provider.handling}</span>
        </span>
      </label>
      {read.isError && <ErrorNote message={errorMessage(read.error)} />}
      <div>
        <Button type="submit" size="sm" disabled={read.isPending}>
          {read.isPending ? "Starting…" : "Read my website"}
        </Button>
      </div>
    </form>
  );
}

function Suggestion({ companyId, row, onDone }: { companyId: string; row: SuggestionRow; onDone: (message: string) => void }) {
  const { def, proposed, current, pageUrl } = row;
  const review = useReviewSuggestion(companyId, def);
  const act = (accept: boolean) =>
    review.mutate({ id: row.id, accept }, { onSuccess: () => onDone(accept ? `${def.label} saved` : `${def.label} suggestion rejected`) });
  const page = pageUrl.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

  return (
    <li className="flex flex-col gap-3 p-4 wrap-anywhere sm:px-6">
      <div>
        <h3 className="text-ui font-semibold">{def.label}</h3>
        <p className="text-caption text-fg-muted">
          Found on{" "}
          <a href={pageUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
            {page}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      </div>
      <FieldValueView def={def} stored={proposed} />
      {current && (
        <div className="rounded-md bg-surface-subtle p-3 text-small">
          <p className="mb-1 font-semibold text-fg-muted">
            {def.kind === "collection" ? "Accepting updates the entry you have" : "Accepting replaces your current value"}
          </p>
          <FieldValueView def={def} stored={current} />
        </div>
      )}
      {review.isError && <ErrorNote message={errorMessage(review.error)} />}
      <div className="flex gap-2">
        <Button size="sm" disabled={review.isPending} aria-label={`Accept ${def.label.toLowerCase()}`} onClick={() => act(true)}>
          <Check size={16} aria-hidden="true" />
          Accept
        </Button>
        <Button size="sm" variant="secondary" disabled={review.isPending} aria-label={`Reject ${def.label.toLowerCase()}`} onClick={() => act(false)}>
          <X size={16} aria-hidden="true" />
          Reject
        </Button>
      </div>
    </li>
  );
}

function outcome({ latest, suggestions }: WebsiteView): string | null {
  if (latest?.status !== "ready") return null;
  return suggestions.length
    ? "Check each suggestion. Nothing is saved to your profile until you accept it."
    : "There are no suggestions left to review.";
}

/** Owners only. Hidden until the server has an AI provider, unless suggestions are waiting. */
export function WebsiteReader({ companyId, sections }: { companyId: string; sections: ProfileView["sections"] }) {
  const { data } = useQuery(websiteQuery(companyId));
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const rows = useMemo(() => suggestionRows(data?.suggestions ?? [], sections), [data?.suggestions, sections]);

  // An extra: if it cannot load, the profile itself still works.
  if (!data || (!data.provider && rows.length === 0)) return null;

  const { latest, provider } = data;
  const working = latest?.status === "queued" || latest?.status === "running";
  const failure = latest?.status === "failed" ? WEBSITE_FAILURES[latest.failure ?? "unfinished"] : null;
  const message = outcome(data);
  const showForm = !working && (open || !latest || failure !== null);

  return (
    <section aria-labelledby="website-reader-title" className="mb-6 overflow-hidden rounded-lg border border-line bg-surface shadow-sm">
      <div className="flex flex-col gap-4 p-4 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="website-reader-title" ref={heading} tabIndex={-1} className="t-h3 flex items-center gap-2 outline-none">
              <Globe size={20} strokeWidth={1.75} className="shrink-0 text-action" aria-hidden="true" />
              Fill in from your website
            </h2>
            <p className="mt-1 text-small text-fg-muted">
              {message ?? "We read a few pages and suggest details. You choose what to keep."}
            </p>
          </div>
          {working && <StatusBadge status="working">Reading</StatusBadge>}
          {provider && !working && !showForm && (
            <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Read again</Button>
          )}
        </div>
        <div role="status" className={working ? "text-small wrap-anywhere" : "sr-only"}>
          {working ? `Reading ${latest.url}. This can take a few minutes, and you can leave this page.` : done || message}
        </div>
        {failure && <ErrorNote message={failure} />}
        {provider && showForm && (
          <ReadForm
            key={latest?.id ?? "first"}
            companyId={companyId}
            provider={provider}
            initialUrl={latest?.url ?? (sections.contact.website?.value as string | undefined) ?? ""}
            pending={rows.length}
            onStarted={() => {
              setOpen(false);
              setDone("");
            }}
          />
        )}
      </div>
      {rows.length > 0 && !working && (
        <ul className="divide-y divide-line border-t border-line">
          {rows.map((row) => (
            <Suggestion
              key={row.id}
              companyId={companyId}
              row={row}
              onDone={(text) => {
                setDone(text);
                // The button that had focus is gone.
                heading.current?.focus({ preventScroll: true });
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
