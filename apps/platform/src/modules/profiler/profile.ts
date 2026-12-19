import type {
  CollectionItem,
  FieldDef,
  LinkValue,
  LocationValue,
  ProfileView,
  SectionData,
  StoredField,
} from "@magnisale/profiler";
import { fieldsInSection, SECTIONS } from "@magnisale/profiler/fields";

const groups = SECTIONS.map((section) => ({
  ...section,
  fields: fieldsInSection(section.id).map((def) => {
    const labels = def.kind === "collection" ? def.itemFields.map((f) => f.label) : [];
    const keywords = [section.label, def.label, def.hint, ...labels].join(" ").toLowerCase();
    return { def, keywords };
  }),
}));

/** Counts always refer to the whole profile, including fields hidden by a filter. */
export function profileSections(sections: ProfileView["sections"], search: string, missingOnly: boolean) {
  const words = search.toLowerCase().trim().split(/\s+/);
  return groups.map(({ fields, ...section }) => {
    let filled = 0;
    const visible: FieldDef[] = [];
    for (const { def, keywords } of fields) {
      // The store deletes the key when the last value is cleared.
      const missing = !sections[section.id][def.key];
      if (!missing) filled++;
      if ((missing || !missingOnly) && words.every((word) => keywords.includes(word))) {
        visible.push(def);
      }
    }
    return { ...section, filled, total: fields.length, visible };
  });
}

export type ProfileSection = ReturnType<typeof profileSections>[number];

/** Copy only visible, named fields. Never serialize internal IDs, sources or media. */
export function sectionText(section: ProfileSection, data: SectionData): string {
  const lines: string[] = [];
  for (const def of section.visible) {
    const value = data[def.key]?.value;
    if (value === undefined || def.kind === "image") continue;
    if (def.kind === "collection") {
      lines.push(def.label);
      for (const [index, item] of (value as CollectionItem[]).entries()) {
        lines.push(`${index + 1}. ${item.values[def.titleField]}`);
        for (const field of def.itemFields) {
          const part = item.values[field.key];
          if (field.key === def.titleField || part === undefined) continue;
          lines.push(`  ${field.label} — ${Array.isArray(part) ? part.join(", ") : part}`);
        }
      }
    } else if (def.kind === "links") {
      for (const link of value as LinkValue[]) lines.push(`${link.label} — ${link.url}`);
    } else if (def.kind === "location") {
      const { city, state, country } = value as LocationValue;
      lines.push(`${def.label} — ${[city, state, country].filter(Boolean).join(", ")}`);
    } else {
      lines.push(`${def.label} — ${Array.isArray(value) ? value.join(", ") : value}`);
    }
  }
  return lines.length ? [section.label, ...lines].join("\n") : "";
}

/** Merge only the server-confirmed field, keeping concurrent changes to other fields. */
export function withSavedField(
  profile: ProfileView,
  def: FieldDef,
  field: StoredField | null,
  updatedAt: string,
): ProfileView {
  const section = { ...profile.sections[def.section] };
  if (field) section[def.key] = field;
  else delete section[def.key];
  return {
    ...profile,
    // A no-op returns that section's timestamp, which may be older than another section.
    updatedAt: profile.updatedAt && profile.updatedAt > updatedAt ? profile.updatedAt : updatedAt,
    sections: { ...profile.sections, [def.section]: section },
  };
}
