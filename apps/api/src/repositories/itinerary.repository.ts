import { eq, and } from "drizzle-orm";
import { db, stopActivities, activities, stops, withTransaction } from "../db/index.js";

export type StopActivityRow = typeof stopActivities.$inferSelect;

export async function findActivityById(activityId: string) {
  const rows = await db
    .select()
    .from(activities)
    .where(eq(activities.id, activityId))
    .limit(1);
  return rows[0];
}

/** All activities added to a specific stop, joined with activity details */
export async function findActivitiesForStop(stopId: string) {
  return db
    .select({
      id: stopActivities.id,
      stopId: stopActivities.stopId,
      activityId: stopActivities.activityId,
      scheduledDate: stopActivities.scheduledDate,
      customCost: stopActivities.customCost,
      notes: stopActivities.notes,
      activity: {
        name: activities.name,
        category: activities.category,
        durationMin: activities.durationMin,
        estimatedCost: activities.estimatedCost,
        description: activities.description,
        imageUrl: activities.imageUrl,
      },
    })
    .from(stopActivities)
    .leftJoin(activities, eq(stopActivities.activityId, activities.id))
    .where(eq(stopActivities.stopId, stopId));
}

export async function addActivityToStop(data: {
  stopId: string;
  activityId: string;
  customCost?: number;
  notes?: string;
}) {
  const id = crypto.randomUUID();
  await db.insert(stopActivities).values({
    id,
    stopId: data.stopId,
    activityId: data.activityId,
    customCost: data.customCost,
    notes: data.notes,
  });

  const rows = await db
    .select({
      id: stopActivities.id,
      stopId: stopActivities.stopId,
      activityId: stopActivities.activityId,
      scheduledDate: stopActivities.scheduledDate,
      customCost: stopActivities.customCost,
      notes: stopActivities.notes,
      activity: {
        name: activities.name,
        category: activities.category,
        durationMin: activities.durationMin,
        estimatedCost: activities.estimatedCost,
        description: activities.description,
        imageUrl: activities.imageUrl,
      },
    })
    .from(stopActivities)
    .leftJoin(activities, eq(stopActivities.activityId, activities.id))
    .where(and(eq(stopActivities.id, id), eq(stopActivities.stopId, data.stopId)))
    .limit(1);

  return rows[0];
}

export async function removeActivityFromStop(id: string, stopId: string): Promise<boolean> {
  const existing = await db
    .select({ id: stopActivities.id })
    .from(stopActivities)
    .where(and(eq(stopActivities.id, id), eq(stopActivities.stopId, stopId)))
    .limit(1);

  if (existing.length === 0) {
    return false;
  }

  await db
    .delete(stopActivities)
    .where(and(eq(stopActivities.id, id), eq(stopActivities.stopId, stopId)));
  return true;
}

/** Update the orderIndex of stops belonging strictly to tripId inside a transaction */
export async function reorderStops(
  tripId: string,
  updates: Array<{ id: string; orderIndex: number }>
): Promise<void> {
  await withTransaction(async (tx) => {
    const tripStops = await tx
      .select({ id: stops.id })
      .from(stops)
      .where(eq(stops.tripId, tripId));

    const validStopIds = new Set(tripStops.map((s) => s.id));
    for (const row of updates) {
      if (!validStopIds.has(row.id)) {
        throw Object.assign(new Error("Stop does not belong to this trip"), { code: "FORBIDDEN" });
      }
    }

    for (const row of updates) {
      await tx
        .update(stops)
        .set({ orderIndex: row.orderIndex })
        .where(and(eq(stops.id, row.id), eq(stops.tripId, tripId)));
    }
  });
}
