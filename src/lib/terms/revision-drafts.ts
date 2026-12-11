import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { recordAdminAuditEvent } from "@/lib/auth/audit-log";
import { db } from "@/lib/db/client";
import { termsDrafts, termsVersions } from "@/lib/db/app-schema";
import { normalizeTermsSectionContent, termsSectionDefinitions, type TermsSectionKey } from "@/lib/terms/sections";

export type TermsRevisionChange = {
  section: TermsSectionKey;
  label: string;
  previousValue: string;
  newValue: string;
};

function formatChanges(changes: TermsRevisionChange[]) {
  return changes.map(({ label, previousValue, newValue }) =>
    `- ${label}: ${previousValue} -> ${newValue}`,
  ).join("\n");
}

/** Creates an unpublished, reviewable terms draft after material pricing changes. */
export async function createTermsRevisionDraft(requestHeaders: Headers, changes: TermsRevisionChange[]) {
  if (changes.length === 0) return null;

  const [[latestDraft], [currentVersion]] = await Promise.all([
    db.select({ content: termsDrafts.contentJson }).from(termsDrafts).orderBy(desc(termsDrafts.createdAt)).limit(1),
    db.select({ content: termsVersions.contentJson }).from(termsVersions).where(eq(termsVersions.isCurrent, true)).limit(1),
  ]);
  const content = normalizeTermsSectionContent(latestDraft?.content ?? currentVersion?.content ?? {});
  const grouped = new Map<TermsSectionKey, TermsRevisionChange[]>();
  for (const change of changes) grouped.set(change.section, [...(grouped.get(change.section) ?? []), change]);

  for (const [section, sectionChanges] of grouped) {
    const title = termsSectionDefinitions.find((definition) => definition.key === section)!.title;
    const summary = formatChanges(sectionChanges);
    content[section] = `${content[section]}\n\nProposed update for admin review (${title}):\n${summary}\nConfirm the customer-facing policy wording before publishing.`.trim();
  }

  const id = randomUUID();
  await db.insert(termsDrafts).values({
    id,
    contentJson: { sections: termsSectionDefinitions.map(({ key, title }) => ({ key, title, content: content[key] })) },
    generatedFromChangesJson: changes,
  });
  await recordAdminAuditEvent(requestHeaders, {
    action: "terms.revision_draft_generated",
    targetType: "terms_draft",
    targetId: id,
    details: { changeCount: changes.length, sections: [...grouped.keys()].join(",") },
  });
  return id;
}
