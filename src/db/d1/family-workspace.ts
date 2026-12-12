import type { D1DatabaseLike } from "./client.js";

/** Also used by background jobs before constructing this family's repositories. */
export async function requireFamilyDatabase(db: D1DatabaseLike, familyId: string) {
  if (!familyId.trim()) throw new Response("Family access is not configured", { status: 503 });
  const row = await db.prepare(
    "SELECT family_id, owner_email FROM family_workspace WHERE id = 1",
  ).first<{ family_id: string; owner_email: string }>();
  if (!row || row.family_id !== familyId) {
    throw new Response("Family database is not configured correctly", { status: 503 });
  }
  return { id: row.family_id, ownerEmail: row.owner_email };
}
