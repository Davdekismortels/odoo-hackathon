import { eq, and } from "drizzle-orm";
import { db, tripNotes, toDbTimestamp } from "../db/index.js";

export async function findNotes(tripId: string) {
  return db.select().from(tripNotes).where(eq(tripNotes.tripId, tripId));
}

export async function findNoteById(id: string, tripId: string) {
  const rows = await db
    .select()
    .from(tripNotes)
    .where(and(eq(tripNotes.id, id), eq(tripNotes.tripId, tripId)))
    .limit(1);
  return rows[0];
}

export async function createNote(data: {
  tripId: string;
  stopId?: string;
  title?: string;
  body: string;
}) {
  const id = crypto.randomUUID();
  await db.insert(tripNotes).values({
    id,
    tripId: data.tripId,
    stopId: data.stopId,
    title: data.title,
    body: data.body,
  });
  return findNoteById(id, data.tripId);
}

export async function updateNote(
  id: string,
  tripId: string,
  data: { title?: string; body?: string }
) {
  await db
    .update(tripNotes)
    .set({ ...data, updatedAt: toDbTimestamp() })
    .where(and(eq(tripNotes.id, id), eq(tripNotes.tripId, tripId)));
  return findNoteById(id, tripId);
}

export async function deleteNote(id: string, tripId: string): Promise<void> {
  await db
    .delete(tripNotes)
    .where(and(eq(tripNotes.id, id), eq(tripNotes.tripId, tripId)));
}
