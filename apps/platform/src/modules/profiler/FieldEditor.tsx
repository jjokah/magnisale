import type { CollectionFieldDef, FieldDef, ItemFieldDef, LinkValue, LocationValue } from "@magnisale/profiler";
import { Button } from "@magnisale/ui";
import { Plus, X } from "lucide-react";
import { memo, useId, useRef, type Dispatch, type KeyboardEvent, type SetStateAction } from "react";
import { committedTags, itemValues, type Draft, type ItemDraft, type TagDraft } from "./draft";

function TagInput({
  id,
  value,
  onChange,
  describedBy,
}: {
  id: string;
  value: TagDraft;
  onChange: (next: TagDraft) => void;
  describedBy?: string;
}) {
  const { items, text } = value;

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      onChange({ items: committedTags(value), text: "" });
    } else if (event.key === "Backspace" && !text && items.length) {
      onChange({ items: items.slice(0, -1), text });
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {items.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {items.map((tag) => (
            <li key={tag} className="chip max-w-full">
              <span>{tag}</span>
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                onClick={() => {
                  onChange({ items: items.filter((v) => v !== tag), text });
                  document.getElementById(id)?.focus();
                }}
                className="flex size-7 shrink-0 items-center justify-center rounded-pill hover:bg-ink-200"
              >
                <X size={14} strokeWidth={2} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        className="input"
        value={text}
        aria-describedby={describedBy}
        placeholder="Press Enter or use commas"
        onChange={(event) => onChange({ items, text: event.target.value })}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}

function LocationEditor({ value, onChange }: { value: LocationValue; onChange: (next: LocationValue) => void }) {
  const baseId = useId();
  const parts = [
    { key: "city", label: "City" },
    { key: "state", label: "State" },
    { key: "country", label: "Country" },
  ] as const;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {parts.map((part) => (
        <div key={part.key} className="field">
          <label htmlFor={`${baseId}-${part.key}`}>{part.label}</label>
          <input
            id={`${baseId}-${part.key}`}
            className="input"
            value={value[part.key] ?? ""}
            onChange={(event) => onChange({ ...value, [part.key]: event.target.value })}
          />
        </div>
      ))}
    </div>
  );
}

function LinksEditor({ value, onChange }: { value: LinkValue[]; onChange: (next: LinkValue[]) => void }) {
  const baseId = useId();
  const update = (index: number, patch: Partial<LinkValue>) =>
    onChange(value.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  return (
    <div className="flex flex-col gap-3">
      {value.map((link, index) => (
        <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
          <div className="field min-w-0">
            <label htmlFor={`${baseId}-l${index}`}>Name</label>
            <input
              id={`${baseId}-l${index}`}
              className="input"
              placeholder="LinkedIn"
              required={Boolean(link.url.trim())}
              value={link.label}
              onChange={(event) => update(index, { label: event.target.value })}
            />
          </div>
          <div className="field col-span-2 min-w-0 sm:col-span-1">
            <label htmlFor={`${baseId}-u${index}`}>Address</label>
            <input
              id={`${baseId}-u${index}`}
              className="input"
              inputMode="url"
              required={Boolean(link.label.trim())}
              placeholder="linkedin.com/company/…"
              value={link.url}
              onChange={(event) => update(index, { url: event.target.value })}
            />
          </div>
          <button
            type="button"
            aria-label={`Remove link ${index + 1}`}
            onClick={() => onChange(value.filter((_, i) => i !== index))}
            className="col-start-2 row-start-1 flex size-12 flex-none sm:col-start-3 items-center justify-center rounded-md text-fg-muted hover:bg-surface-subtle hover:text-fg"
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ))}
      <div>
        <Button
          variant="secondary"
          size="sm"
          disabled={value.length >= 20}
          onClick={() => {
            onChange([...value, { label: "", url: "" }]);
            requestAnimationFrame(() => document.getElementById(`${baseId}-l${value.length}`)?.focus());
          }}
        >
          <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
          Add a link
        </Button>
      </div>
    </div>
  );
}

function ItemFieldInput({
  id,
  field,
  required,
  value,
  onChange,
}: {
  id: string;
  field: ItemFieldDef;
  required: boolean;
  value: string | TagDraft | undefined;
  onChange: (next: string | TagDraft) => void;
}) {
  const helpId = `${id}-help`;
  const describedBy = field.help ? helpId : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{field.label}</label>
      {field.kind === "tags" ? (
        <TagInput id={id} value={(value as TagDraft) ?? { items: [], text: "" }} onChange={onChange} describedBy={describedBy} />
      ) : field.kind === "longtext" ? (
        <textarea
          id={id}
          className="input"
          aria-describedby={describedBy}
          required={required}
          value={(value as string) ?? ""}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          id={id}
          className="input"
          aria-describedby={describedBy}
          required={required}
          value={(value as string) ?? ""}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {field.help && (
        <p id={helpId} className="text-caption text-fg-muted">
          {field.help}
        </p>
      )}
    </div>
  );
}

type ChangeDraft = Dispatch<SetStateAction<Draft>>;

// Only redraw the row being edited, even in a collection of 50 products.
const ItemRow = memo(function ItemRow({
  def,
  item,
  index,
  id,
  onChange,
}: {
  def: CollectionFieldDef;
  item: ItemDraft;
  index: number;
  id: string;
  onChange: ChangeDraft;
}) {
  function update(key: string, next: string | TagDraft) {
    onChange((current) => (current as ItemDraft[]).map((row) =>
      row.key === item.key ? { ...row, values: { ...row.values, [key]: next } } : row,
    ));
  }

  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-4 rounded-md border border-line bg-surface-subtle p-4">
      <div className="flex items-center justify-between gap-2">
        <p id={id} className="text-small font-semibold">
          {def.itemLabel[0]!.toUpperCase() + def.itemLabel.slice(1)} {index + 1}
        </p>
        <button
          type="button"
          aria-label={`Remove ${def.itemLabel} ${index + 1}`}
          onClick={() => onChange((current) => (current as ItemDraft[]).filter((row) => row.key !== item.key))}
          className="flex min-h-11 items-center gap-1 rounded-md px-2 text-small font-semibold text-danger hover:bg-danger-tint"
        >
          Remove
        </button>
      </div>
      {def.itemFields.map((field) => (
        <ItemFieldInput
          key={field.key}
          field={field}
          id={`${id}-${field.key}`}
          required={field.key === def.titleField && Object.keys(itemValues(item)).length > 0}
          value={item.values[field.key]}
          onChange={(next) => update(field.key, next)}
        />
      ))}
    </div>
  );
});

function CollectionEditor({
  def,
  value,
  onChange,
}: {
  def: CollectionFieldDef;
  value: ItemDraft[];
  onChange: ChangeDraft;
}) {
  const baseId = useId();
  const nextKey = useRef(0);
  return (
    <div className="flex flex-col gap-4">
      {value.map((item, index) => (
        <ItemRow
          key={item.key}
          def={def}
          item={item}
          index={index}
          id={`${baseId}-${item.key}`}
          onChange={onChange}
        />
      ))}
      <div>
        <Button
          variant="secondary"
          size="sm"
          disabled={value.length >= 50}
          onClick={() => {
            const key = `new-${nextKey.current++}`;
            onChange([...value, { key, values: {} }]);
            requestAnimationFrame(() => document.getElementById(`${baseId}-${key}-${def.titleField}`)?.focus());
          }}
        >
          <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
          Add a {def.itemLabel}
        </Button>
      </div>
    </div>
  );
}

const INPUT_TYPES: Partial<Record<FieldDef["kind"], { type: string; inputMode?: "numeric" | "url" | "email" | "tel" }>> = {
  year: { type: "text", inputMode: "numeric" },
  url: { type: "text", inputMode: "url" },
  email: { type: "email", inputMode: "email" },
  phone: { type: "tel", inputMode: "tel" },
};

/** The input for one field. Field kinds with several inputs label each one themselves. */
export function FieldEditor({
  def,
  draft,
  onChange,
  inputId,
  helpId,
}: {
  def: FieldDef;
  draft: Draft;
  onChange: ChangeDraft;
  inputId: string;
  helpId?: string;
}) {
  switch (def.kind) {
    case "tags":
      return <TagInput id={inputId} value={draft as TagDraft} onChange={onChange} describedBy={helpId} />;
    case "location":
      return <LocationEditor value={draft as LocationValue} onChange={onChange} />;
    case "links":
      return <LinksEditor value={draft as LinkValue[]} onChange={onChange} />;
    case "collection":
      return <CollectionEditor def={def} value={draft as ItemDraft[]} onChange={onChange} />;
    case "longtext":
      return (
        <textarea
          id={inputId}
          className="input"
          aria-describedby={helpId}
          value={draft as string}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    default:
      return (
        <input
          id={inputId}
          className="input"
          aria-describedby={helpId}
          {...INPUT_TYPES[def.kind]}
          value={draft as string}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}
