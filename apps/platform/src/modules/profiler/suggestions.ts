import type {
  CollectionItem,
  FieldDef,
  ItemValues,
  ProfileView,
  StoredField,
  SuggestionView,
} from "@magnisale/profiler";
import { getField } from "@magnisale/profiler/fields";

export interface SuggestionRow {
  id: string;
  def: FieldDef;
  /** Shaped like a saved field, so the profile's own view can draw it. */
  proposed: StoredField;
  /** What accepting would replace or fill in. */
  current?: StoredField;
  pageUrl: string;
}

const name = (values: ItemValues, key: string) => String(values[key]).trim().toLowerCase();

/** Pairs each suggestion with its field and the value it would change. */
export function suggestionRows(suggestions: SuggestionView[], sections: ProfileView["sections"]): SuggestionRow[] {
  return suggestions.flatMap((suggestion): SuggestionRow[] => {
    const def = getField(suggestion.path);
    if (!def) return [];
    const { label, url, at } = suggestion.source;
    const source = { kind: "website" as const, label, at };
    const stored = sections[def.section][def.key];
    const row = { id: suggestion.id, def, pageUrl: url };

    if (def.kind === "collection") {
      const values = suggestion.value as ItemValues;
      const match = ((stored?.value ?? []) as CollectionItem[]).find(
        (item) => name(item.values, def.titleField) === name(values, def.titleField),
      );
      return [{
        ...row,
        proposed: { value: [{ id: suggestion.id, values, source }], source },
        current: match && { value: [match], source: match.source },
      }];
    }
    return [{ ...row, proposed: { value: suggestion.value as StoredField["value"], source }, current: stored }];
  });
}
