import type {
  CollectionItem,
  FieldDef,
  ItemValues,
  LinkValue,
  LocationValue,
  StoredField,
} from "@magnisale/profiler";

// Keep pending text in the draft. Saving with a tag still in the input must
// work even when the browser never blurs it (e.g. keyboard submission).
export type TagDraft = { items: string[]; text: string };
export type ItemDraft = { key: string; id?: string; values: Record<string, string | TagDraft> };
export type Draft = string | TagDraft | LocationValue | LinkValue[] | ItemDraft[];

export function committedTags({ items, text }: TagDraft): string[] {
  const tags = [...items];
  const seen = new Set(items.map((item) => item.toLowerCase()));
  for (const part of text.split(",")) {
    const tag = part.trim();
    if (tag && !seen.has(tag.toLowerCase())) {
      tags.push(tag);
      seen.add(tag.toLowerCase());
    }
  }
  return tags;
}

export function initialDraft(def: FieldDef, stored?: StoredField): Draft {
  const value = stored?.value;
  switch (def.kind) {
    case "tags":
      return { items: (value as string[] | undefined) ?? [], text: "" };
    case "location":
      return (value as LocationValue | undefined) ?? {};
    case "links":
      return (value as LinkValue[] | undefined) ?? [{ label: "", url: "" }];
    case "collection": {
      const items = (value as CollectionItem[] | undefined) ?? [];
      if (!items.length) return [{ key: "first", values: {} }];
      return items.map(({ id, values }) => ({
        key: id,
        id,
        values: Object.fromEntries(
          Object.entries(values).map(([key, v]) => [key, Array.isArray(v) ? { items: v, text: "" } : v]),
        ),
      }));
    }
    default:
      return value === undefined ? "" : String(value);
  }
}

export function itemValues(item: ItemDraft): ItemValues {
  const values: ItemValues = {};
  for (const [key, value] of Object.entries(item.values)) {
    const next = typeof value === "string" ? value.trim() : committedTags(value);
    if (next.length) values[key] = next;
  }
  return values;
}

/** Entirely blank rows are dropped. The server validates all remaining values. */
export function draftToPayload(def: FieldDef, draft: Draft): unknown {
  switch (def.kind) {
    case "tags":
      return committedTags(draft as TagDraft);
    case "location":
      return draft;
    case "links":
      return (draft as LinkValue[]).filter((l) => l.label.trim() || l.url.trim());
    case "collection":
      return (draft as ItemDraft[])
        .map((item) => {
          const values = itemValues(item);
          return item.id ? { id: item.id, values } : { values };
        })
        .filter(({ values }) => Object.keys(values).length);
    default:
      return (draft as string).trim() || null;
  }
}
