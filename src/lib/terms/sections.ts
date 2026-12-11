export const termsSectionDefinitions = [
  { key: "general_terms", title: "General terms" },
  { key: "cancellation_policy", title: "Cancellation policy" },
  { key: "refund_policy", title: "Refund policy" },
  { key: "late_return_policy", title: "Late-return policy" },
  { key: "extra_hour_policy", title: "Extra-hour policy" },
  { key: "fuel_policy", title: "Fuel policy" },
  { key: "addon_conditions", title: "Add-on conditions" },
  { key: "security_deposit_conditions", title: "Security-deposit conditions" },
] as const;

export type TermsSectionKey = (typeof termsSectionDefinitions)[number]["key"];
export type TermsSectionContent = Record<TermsSectionKey, string>;

export const emptyTermsSectionContent: TermsSectionContent = {
  general_terms: "",
  cancellation_policy: "",
  refund_policy: "",
  late_return_policy: "",
  extra_hour_policy: "",
  fuel_policy: "",
  addon_conditions: "",
  security_deposit_conditions: "",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readSectionText(value: unknown) {
  if (typeof value === "string") return value;
  if (!isRecord(value)) return "";
  const content = value.content ?? value.body ?? value.text;
  return typeof content === "string" ? content : "";
}

/** Maps both the current keyed draft shape and older object/array versions to the editor fields. */
export function normalizeTermsSectionContent(value: unknown): TermsSectionContent {
  const normalized = { ...emptyTermsSectionContent };
  const root = isRecord(value) && "sections" in value ? value.sections : value;
  if (Array.isArray(root)) {
    for (const [index, section] of root.entries()) {
      if (!isRecord(section)) continue;
      const key = section.key;
      const definition = termsSectionDefinitions.find((item) => item.key === key);
      const title = section.title;
      const fallback = typeof title === "string"
        ? termsSectionDefinitions.find((item) => item.title.toLowerCase() === title.trim().toLowerCase())
        : termsSectionDefinitions[index];
      const target = definition ?? fallback;
      if (target) normalized[target.key] = readSectionText(section);
    }
  } else if (isRecord(root)) {
    for (const definition of termsSectionDefinitions) {
      const direct = root[definition.key];
      if (direct !== undefined) {
        normalized[definition.key] = readSectionText(direct);
        continue;
      }
      const legacy = Object.entries(root).find(([key, section]) => {
        if (!isRecord(section)) return false;
        const title = section.title ?? section.name ?? key;
        return typeof title === "string" && title.trim().toLowerCase() === definition.title.toLowerCase();
      });
      if (legacy) normalized[definition.key] = readSectionText(legacy[1]);
    }
  }
  return normalized;
}
