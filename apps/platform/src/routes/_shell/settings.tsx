import { Button, ErrorNote, SuccessNote, TextField } from "@magnisale/ui";
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Building2, Download, Trash2, type LucideIcon } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { ApiError, call, checkedResponse, companyApi, errorMessage } from "../../lib/api";
import { refreshMe, useMe } from "../../lib/auth";
import { notifySessionChange } from "../../lib/query";

export const Route = createFileRoute("/_shell/settings")({ component: Settings });

type PanelProps = { title: string; lede: string; children: ReactNode; icon: LucideIcon; danger?: boolean };

function Panel({ title, lede, children, icon: Icon, danger }: PanelProps) {
  return (
    <section className="grid gap-5 rounded-lg border border-line bg-surface p-5 shadow-sm sm:p-6 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-10">
      <div className="flex items-start gap-4">
        <span className={`flex size-11 shrink-0 items-center justify-center rounded-md ${danger ? "bg-danger-tint text-danger" : "bg-action-tint text-action"}`}>
          <Icon aria-hidden="true" size={21} strokeWidth={1.75} />
        </span>
        <div>
          <h2 className="t-h4">{title}</h2>
          <p className="mt-1 text-small text-fg-muted">{lede}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function RenameForm({ companyId, current }: { companyId: string; current: string }) {
  const [draft, setDraft] = useState<string>();
  const name = (draft ?? current).trim();
  const rename = useMutation({
    mutationFn: () => call(companyApi(companyId).company.$patch({ json: { name } })),
    onSuccess: async () => {
      await refreshMe();
      setDraft(undefined);
    },
  });
  const canSave = name.length > 0 && name !== current && !rename.isPending;

  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      if (canSave) rename.mutate();
    }}>
      <TextField
        label="Organisation name"
        required
        maxLength={200}
        autoComplete="organization"
        readOnly={rename.isPending}
        value={draft ?? current}
        onChange={(e) => {
          setDraft(e.target.value);
          rename.reset();
        }}
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={!canSave}>
          {rename.isPending ? "Saving…" : "Save name"}
        </Button>
        {rename.isSuccess && <SuccessNote>Saved.</SuccessNote>}
        {rename.isError && <ErrorNote message={errorMessage(rename.error)} />}
      </div>
    </form>
  );
}

function ExportData({ companyId }: { companyId: string }) {
  const download = useMutation({
    mutationFn: async () => {
      // Do not save an API error or a proxy error page as the user's backup.
      const response = await checkedResponse(companyApi(companyId).company["export.json"].$get());
      if (!response.headers.get("content-type")?.startsWith("application/json")) {
        throw new ApiError(502, "We could not prepare your download. Please try again.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "magnisale-profile.json";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
  });

  return (
    <div className="flex flex-col items-start gap-3 lg:items-end">
      <Button variant="secondary" size="sm" disabled={download.isPending} onClick={() => download.mutate()}>
        <Download size={18} strokeWidth={1.75} aria-hidden="true" />
        {download.isPending ? "Preparing…" : "Download my data"}
      </Button>
      {download.isError && <ErrorNote message={download.error instanceof ApiError ? download.error.message : "Download failed. Check your connection and try again."} />}
    </div>
  );
}

function DeleteOrganisation({ companyId, name }: { companyId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const remove = useMutation({
    mutationFn: () => call(companyApi(companyId).company.$delete({ json: { confirmName: typed } })),
    onSuccess: async () => {
      queryClient.clear();
      notifySessionChange();
      await navigate({ to: "/sign-up", replace: true });
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!remove.isPending && typed.trim() === name) remove.mutate();
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (remove.isPending) return;
        setOpen(next);
        setTyped("");
        remove.reset();
      }}
    >
      <Dialog.Trigger asChild>
        <Button variant="secondary" size="sm" className="justify-self-start text-danger lg:justify-self-end">
          Delete organisation
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink-900/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-surface p-5 shadow-lg wrap-anywhere sm:p-6">
          <Dialog.Title className="t-h4">Delete {name}?</Dialog.Title>
          <Dialog.Description className="mt-2 text-small text-fg-muted">
            This permanently deletes the organisation, its profile and all member accounts. Download your data first if you need a copy.
          </Dialog.Description>
          <form onSubmit={submit} className="mt-4 flex flex-col gap-4">
            {remove.isError && <ErrorNote message={errorMessage(remove.error)} />}
            <TextField label={`Type ${name} to confirm`} autoComplete="off" required readOnly={remove.isPending} value={typed} onChange={(e) => setTyped(e.target.value)} />
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild>
                <Button variant="secondary" size="sm" disabled={remove.isPending}>Cancel</Button>
              </Dialog.Close>
              <Button type="submit" variant="danger" size="sm" disabled={remove.isPending || typed.trim() !== name}>
                {remove.isPending ? "Deleting…" : "Delete everything"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Settings() {
  const me = useMe();
  const company = me.data?.company;
  if (!company) return null;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <header className="mb-2 wrap-anywhere">
        <p className="t-eyebrow text-action">Settings</p>
        <h1 className="t-h1 mt-2">{company.name}</h1>
        <p className="mt-2 text-fg-muted">Signed in as {me.data?.user.email}</p>
      </header>

      {company.role === "owner" ? (
        <>
          <Panel icon={Building2} title="Organisation" lede="This name appears across the app. You can edit your brand name separately in Profile.">
            <RenameForm companyId={company.id} current={company.name} />
          </Panel>
          <Panel icon={Download} title="Your data" lede="Download your profile, logo and member details in one JSON file. Keep this copy somewhere safe.">
            <ExportData companyId={company.id} />
          </Panel>
          <Panel icon={Trash2} danger title="Delete organisation" lede="Permanently removes your organisation, its profile and all member accounts.">
            <DeleteOrganisation key={company.name} companyId={company.id} name={company.name} />
          </Panel>
        </>
      ) : (
        <p className="rounded-lg border border-line bg-surface p-6">Only the organisation owner can change settings, download data or delete this organisation.</p>
      )}
      <Link to="/privacy" className="link min-h-11 self-start text-small">Privacy notice</Link>
    </div>
  );
}
