import { eq, and } from "drizzle-orm";
import { db, packingItems } from "../db/index.js";

export async function findPackingItems(tripId: string) {
  return db.select().from(packingItems).where(eq(packingItems.tripId, tripId));
}

export async function findPackingItemById(id: string, tripId: string) {
  const rows = await db
    .select()
    .from(packingItems)
    .where(and(eq(packingItems.id, id), eq(packingItems.tripId, tripId)))
    .limit(1);
  return rows[0];
}

export async function createPackingItem(data: {
  tripId: string;
  name: string;
  category: string;
  quantity: number;
}) {
  const id = crypto.randomUUID();
  await db.insert(packingItems).values({
    id,
    tripId: data.tripId,
    name: data.name,
    category: data.category as typeof packingItems.$inferInsert["category"],
    quantity: data.quantity,
  });
  return findPackingItemById(id, data.tripId);
}

export async function updatePackingItem(
  id: string,
  tripId: string,
  data: { isPacked?: boolean; name?: string; quantity?: number; category?: string }
) {
  await db
    .update(packingItems)
    .set({
      ...(data.isPacked !== undefined ? { isPacked: !!data.isPacked } : {}),
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.quantity !== undefined ? { quantity: data.quantity } : {}),
      ...(data.category !== undefined
        ? { category: data.category as typeof packingItems.$inferInsert["category"] }
        : {}),
    })
    .where(and(eq(packingItems.id, id), eq(packingItems.tripId, tripId)));
  return findPackingItemById(id, tripId);
}

export async function deletePackingItem(id: string, tripId: string): Promise<void> {
  await db
    .delete(packingItems)
    .where(and(eq(packingItems.id, id), eq(packingItems.tripId, tripId)));
}

/** Bulk reset: mark ALL items for a trip as unpacked in a single SQL UPDATE */
export async function resetAllPackingItems(tripId: string): Promise<void> {
  await db
    .update(packingItems)
    .set({ isPacked: false })
    .where(eq(packingItems.tripId, tripId));
}
