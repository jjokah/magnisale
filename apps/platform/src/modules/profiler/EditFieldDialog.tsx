import { isEmptyValue, parseFieldValue, sameValue, type FieldDef, type StoredField } from "@magnisale/profiler";
import { Button, ErrorNote } from "@magnisale/ui";
import * as Dialog from "@radix-ui/react-dialog";
import { useBlocker } from "@tanstack/react-router";
import { useCallback, useId, useRef, useState, type FormEvent, type SetStateAction } from "react";
import { errorMessage } from "../../lib/api";
import { draftToPayload, initialDraft, type Draft } from "./draft";
import { FieldEditor } from "./FieldEditor";
import { useSaveField } from "./queries";

export function EditFieldDialog({
  companyId,
  def,
  stored,
  onClose,
  restoreFocus,
}: {
  companyId: string;
  def: FieldDef;
  stored?: StoredField;
  onClose: (saved: boolean) => void;
  restoreFocus: () => void;
}) {
  const [initial] = useState(() => initialDraft(def, stored));
  const [draft, setDraft] = useState(initial);
  const [problem, setProblem] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const inputId = useId();
  const helpId = `${inputId}-help`;
  const save = useSaveField(companyId, def);
  const { isError, reset } = save;
  const changeDraft = useCallback((next: SetStateAction<Draft>) => {
    setDraft(next);
    setProblem("");
    if (isError) reset();
  }, [isError, reset]);
  const dirty = !sameValue(initial, draft);
  const grouped = def.kind === "location" || def.kind === "links" || def.kind === "collection";
  const discard = () => window.confirm("Discard your unsaved changes?");

  useBlocker({
    disabled: !dirty,
    shouldBlockFn: ({ current, next }) => current.pathname !== next.pathname && !discard(),
  });

  function close() {
    if (!save.isPending && (!dirty || discard())) onClose(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!dirty || save.isPending) return;
    const parsed = parseFieldValue(def, draftToPayload(def, draft));
    if (!parsed.ok) {
      setProblem(parsed.message);
      return;
    }
    const clearing = isEmptyValue(parsed.value);
    if (clearing && !stored) {
      setProblem("Enter a value or choose Cancel.");
      return;
    }
    if (clearing && !window.confirm(`Remove “${def.label}” from your profile?`)) return;
    save.mutate(clearing ? null : parsed.value, { onSuccess: () => onClose(true) });
  }

  return (
    <Dialog.Root open onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink-900/50" />
        <Dialog.Content
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 rounded-lg bg-surface shadow-lg"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            form.current?.querySelector<HTMLElement>("input, textarea")?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreFocus();
          }}
        >
          <form ref={form} onSubmit={submit} className="flex max-h-[90dvh] flex-col">
            <div className="overflow-y-auto overscroll-contain p-4 sm:p-6">
              <Dialog.Title className="t-h3">{def.label}</Dialog.Title>
              <Dialog.Description className="mt-1 text-small text-fg-muted">{def.hint}</Dialog.Description>
              <fieldset className="mt-4 min-w-0" disabled={save.isPending}>
                <legend className="sr-only">{def.label}</legend>
                {!grouped && <label htmlFor={inputId} className="sr-only">{def.label}</label>}
                <FieldEditor
                  def={def}
                  draft={draft}
                  onChange={changeDraft}
                  inputId={inputId}
                  helpId={def.help ? helpId : undefined}
                />
                {def.help && <p id={helpId} className="mt-2 text-small text-fg-muted">{def.help}</p>}
              </fieldset>
            </div>
            <div className="flex flex-col gap-3 border-t border-line p-4 sm:px-6">
              {problem && <ErrorNote message={problem} />}
              {save.isError && <ErrorNote message={errorMessage(save.error)} />}
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={close} disabled={save.isPending}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={save.isPending || !dirty}>
                  {save.isPending ? "Saving…" : "Save"}
                </Button>
              </div>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
