import type { FieldDef, ProfileView, StoredField } from "@magnisale/profiler";
import { FIELDS } from "@magnisale/profiler/fields";
import { Button, ErrorNote } from "@magnisale/ui";
import { useQuery } from "@tanstack/react-query";
import { Check, CircleAlert, CircleCheck, Copy, ImageUp, ListFilter, Pencil, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { errorMessage } from "../../lib/api";
import { useMe } from "../../lib/auth";
import { FieldValueView, sourceText } from "./FieldValueView";
import { profileSections, sectionText, type ProfileSection } from "./profile";
import { profileQuery, useLogo } from "./queries";
import { SectionNav } from "./SectionNav";
import { WebsiteReader } from "./WebsiteReader";

type Access = { companyId: string; canEdit: boolean };
type DialogComponent = typeof import("./EditFieldDialog").EditFieldDialog;

function Progress({ filled }: { filled: number }) {
  const total = FIELDS.length;
  return (
    <div className="w-full shrink-0 sm:w-64">
      <div className="mb-2 flex items-center justify-between gap-4 text-small">
        <span className="font-medium">{filled} of {total} fields filled</span>
        <span className="font-semibold text-action tabular-nums">{Math.round(100 * filled / total)}%</span>
      </div>
      <progress
        aria-label="Profile fields filled"
        value={filled}
        max={total}
        className="block h-2 w-full appearance-none overflow-hidden rounded-pill border-0 bg-ink-200 [&::-moz-progress-bar]:bg-action [&::-webkit-progress-bar]:bg-ink-200 [&::-webkit-progress-value]:bg-action"
      />
    </div>
  );
}

const actionStyle = "flex min-h-11 shrink-0 items-center gap-2 rounded-md px-3 text-small font-semibold text-action transition-colors hover:bg-action-tint disabled:opacity-60";

function LogoRow({ companyId, canEdit, def, stored }: Access & { def: FieldDef; stored?: StoredField }) {
  const input = useRef<HTMLInputElement>(null);
  const logo = useLogo(companyId);
  const [problem, setProblem] = useState("");

  function chosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    logo.reset();
    if (file.size > 5 * 1024 * 1024) {
      setProblem("Choose an image up to 5 MB.");
      return;
    }
    setProblem("");
    logo.mutate(file);
  }

  const version = (stored?.value as { updatedAt?: string } | undefined)?.updatedAt;
  return (
    <div className="flex flex-col gap-2 p-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4">
          {stored && (
            <img
              src={`/api/v1/company/logo?companyId=${encodeURIComponent(companyId)}&v=${encodeURIComponent(version ?? "")}`}
              alt="Company logo"
              className="size-16 rounded-md border border-line object-contain p-1"
            />
          )}
          <div>
            <h3 className="text-ui font-semibold">{def.label}</h3>
            <p className="text-small text-fg-muted">{stored ? sourceText(stored.source) : def.help}</p>
          </div>
        </div>
        {canEdit && (
          <div className="flex gap-1">
            {stored && (
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm("Remove your company logo?")) return;
                  setProblem("");
                  logo.mutate(null);
                }}
                disabled={logo.isPending}
                className="flex min-h-11 items-center rounded-md px-3 text-small font-semibold text-danger hover:bg-danger-tint"
              >
                {logo.isPending && !logo.variables ? "Removing…" : "Remove"}
              </button>
            )}
            <button type="button" onClick={() => input.current?.click()} disabled={logo.isPending} className={actionStyle}>
              <ImageUp size={18} strokeWidth={1.75} aria-hidden="true" />
              {logo.isPending && logo.variables ? "Uploading…" : stored ? "Replace" : "Upload"}
            </button>
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Upload your logo" onChange={chosen} />
          </div>
        )}
      </div>
      {problem && <ErrorNote message={problem} />}
      {logo.isError && <ErrorNote message={errorMessage(logo.error)} />}
    </div>
  );
}

function ProfileContent({ companyId, canEdit, sections }: Access & { sections: ProfileView["sections"] }) {
  const [editing, setEditing] = useState<{ def: FieldDef; Dialog: DialogComponent } | null>(null);
  const [loading, setLoading] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const [notice, setNotice] = useState<{ message: string; failed?: boolean }>();
  const [search, setSearch] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const groups = useMemo(() => profileSections(sections, search, missingOnly), [sections, search, missingOnly]);
  const visible = useMemo(() => groups.filter((s) => s.visible.length), [groups]);
  const filled = groups.reduce((count, group) => count + group.filled, 0);
  const matches = visible.reduce((count, group) => count + group.visible.length, 0);
  const brand = sections.identity.brandName?.value as string | undefined;

  // Keep the full editor, dialog and validation schemas out of the read path.
  async function edit(def: FieldDef, button: HTMLButtonElement) {
    if (loading) return;
    trigger.current = button;
    setLoading(def.path);
    setFailed(undefined);
    try {
      const { EditFieldDialog } = await import("./EditFieldDialog");
      if (button.isConnected) setEditing({ def, Dialog: EditFieldDialog });
    } catch {
      setFailed(def.path);
    } finally {
      setLoading(undefined);
    }
  }

  async function copy(section: ProfileSection) {
    try {
      await navigator.clipboard.writeText(sectionText(section, sections[section.id]));
      setNotice({ message: `${section.label} copied` });
    } catch {
      setNotice({ message: "Clipboard unavailable. Select the text and copy it manually.", failed: true });
    }
  }

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), notice.failed ? 6000 : 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <>
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between lg:mb-8">
        <div className="min-w-0">
          <p className="t-eyebrow text-action">Company profile</p>
          <h1 className="t-h1 mt-2 wrap-anywhere">{brand ?? "Your business"}</h1>
          {!canEdit && <p className="mt-2 text-small text-fg-muted">Only the organisation owner can edit this profile.</p>}
        </div>
        <Progress filled={filled} />
      </header>

      {canEdit && <WebsiteReader companyId={companyId} sections={sections} />}

      <div className="mb-2 flex flex-wrap items-center gap-2 lg:mb-6 lg:gap-4">
        <div className="relative min-w-0 flex-1">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted" aria-hidden="true" />
          <input
            ref={searchInput}
            aria-label="Find a profile field"
            className={`input pl-10 ${search ? "pr-12" : "pr-2"}`}
            placeholder="Find a field"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSearch("");
            }}
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearch("");
                searchInput.current?.focus();
              }}
              className="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-fg-muted hover:text-fg"
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          className={`flex h-12 items-center gap-2 rounded-md border px-3 text-small font-semibold sm:px-4 ${
            missingOnly ? "border-action bg-blue-100 text-action" : "border-line-control bg-surface hover:border-fg"
          }`}
          aria-pressed={missingOnly}
          onClick={() => setMissingOnly(!missingOnly)}
        >
          {missingOnly ? <Check size={18} aria-hidden="true" /> : <ListFilter size={18} aria-hidden="true" />}
          Missing only
        </button>
        <span className="sr-only" role="status">{matches} matching fields</span>
      </div>

      <div className="grid gap-2 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
        <SectionNav sections={visible} />
        <div className={`flex min-w-0 flex-col gap-6 ${visible.length ? "" : "lg:col-span-2"}`}>
          {visible.length === 0 && (
            <div className="flex flex-col items-center gap-4 rounded-lg border border-line bg-surface p-8 text-center">
              <h2 className="t-h4">{filled === FIELDS.length && missingOnly ? "Every field is filled in" : "No fields match these filters"}</h2>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setMissingOnly(false);
                  searchInput.current?.focus();
                }}
              >
                Show all fields
              </Button>
            </div>
          )}
          {visible.map((section) => (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-title`}
              className="scroll-mt-16 overflow-hidden rounded-lg border border-line bg-surface shadow-sm lg:scroll-mt-0"
            >
              <div className="flex items-center justify-between gap-2 border-b border-line p-4 sm:px-6">
                <div>
                  <h2 id={`${section.id}-title`} className="t-h3">{section.label}</h2>
                  <p className="mt-1 text-small text-fg-muted">{section.description}</p>
                </div>
                {section.visible.some((def) => def.kind !== "image" && sections[section.id][def.key]) && (
                  <button
                    type="button"
                    className={actionStyle}
                    aria-label={`${search.trim() ? "Copy visible fields from" : "Copy section"} ${section.label}`}
                    onClick={() => void copy(section)}
                  >
                    <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>Copy<span className="hidden sm:inline">{search.trim() ? " visible" : " section"}</span></span>
                  </button>
                )}
              </div>
              <div className="divide-y divide-line">
                {section.visible.map((def) => {
                  const stored = sections[def.section][def.key];
                  if (def.kind === "image") return <LogoRow key={def.path} companyId={companyId} canEdit={canEdit} def={def} stored={stored} />;
                  const Icon = stored ? Pencil : Plus;
                  return (
                    <div key={def.path} className="flex flex-col gap-1 p-4 wrap-anywhere sm:px-6">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-ui font-semibold">{def.label}</h3>
                          <p className={stored ? "text-caption text-fg-muted" : "text-small text-fg-muted"}>
                            {stored ? sourceText(stored.source) : def.hint}
                          </p>
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            aria-haspopup="dialog"
                            aria-label={`${stored ? "Edit" : "Add"} ${def.label.toLowerCase()}`}
                            className={actionStyle}
                            aria-disabled={Boolean(loading)}
                            aria-busy={loading === def.path}
                            onClick={(event) => void edit(def, event.currentTarget)}
                          >
                            <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                            {loading === def.path ? "Opening…" : stored ? "Edit" : "Add"}
                          </button>
                        )}
                      </div>
                      {failed === def.path && <ErrorNote message="The editor could not load. Check your connection and try again." />}
                      {stored && <FieldValueView def={def} stored={stored} />}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      {canEdit && editing && (
        <editing.Dialog
          companyId={companyId}
          def={editing.def}
          stored={sections[editing.def.section][editing.def.key]}
          onClose={(changed) => {
            if (changed) setNotice({ message: `${editing.def.label} saved` });
            setEditing(null);
          }}
          restoreFocus={() => {
            const target = trigger.current?.isConnected ? trigger.current : searchInput.current;
            target?.focus({ preventScroll: true });
          }}
        />
      )}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-30 flex justify-center">
        {notice && (
          <div className="flex items-center gap-2 rounded-md bg-surface-inverse px-4 py-3 text-small font-semibold text-white shadow-md">
            {notice.failed ? <CircleAlert size={18} className="shrink-0" aria-hidden="true" /> : <CircleCheck size={18} className="text-accent" aria-hidden="true" />}
            {notice.message}
          </div>
        )}
      </div>
    </>
  );
}

function CompanyProfile({ companyId, canEdit }: Access) {
  const profile = useQuery(profileQuery(companyId));

  if (profile.isPending) {
    return <p role="status" className="text-fg-muted">Loading your profile…</p>;
  }
  if (!profile.data) {
    return (
      <div className="flex flex-col items-start gap-4">
        <ErrorNote message={errorMessage(profile.error)} />
        <Button size="sm" onClick={() => void profile.refetch()} disabled={profile.isFetching}>Try again</Button>
      </div>
    );
  }
  return (
    <>
      {profile.isRefetchError && <ErrorNote message="Your profile could not be refreshed. Reload the page to see the latest changes." />}
      <ProfileContent companyId={companyId} canEdit={canEdit} sections={profile.data.sections} />
    </>
  );
}

export function ProfilePage() {
  const company = useMe().data?.company;
  return company ? <CompanyProfile key={company.id} companyId={company.id} canEdit={company.role === "owner"} /> : null;
}
