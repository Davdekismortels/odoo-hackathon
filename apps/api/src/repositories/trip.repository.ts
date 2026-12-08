import { eq, and, isNull, desc, sql } from "drizzle-orm";
import { db, trips, stops, cities, toDbTimestamp } from "../db/index.js";

export type TripRow = typeof trips.$inferSelect;
export type NewTrip = typeof trips.$inferInsert;

// ==================== TRIPS ====================

export async function findTripsByUser(userId: string): Promise<TripRow[]> {
  return db
    .select()
    .from(trips)
    .where(and(eq(trips.userId, userId), isNull(trips.deletedAt)))
    .orderBy(desc(trips.createdAt));
}

export async function findTripsWithStopCountByUser(
  userId: string
): Promise<Array<TripRow & { stopCount: number }>> {
  const rows = await db
    .select({
      id: trips.id,
      userId: trips.userId,
      name: trips.name,
      description: trips.description,
      startDate: trips.startDate,
      endDate: trips.endDate,
      coverImageUrl: trips.coverImageUrl,
      budgetLimit: trips.budgetLimit,
      currencyCode: trips.currencyCode,
      isPublic: trips.isPublic,
      status: trips.status,
      createdAt: trips.createdAt,
      updatedAt: trips.updatedAt,
      deletedAt: trips.deletedAt,
      stopCount: sql<number>`count(${stops.id})`,
    })
    .from(trips)
    .leftJoin(stops, eq(stops.tripId, trips.id))
    .where(and(eq(trips.userId, userId), isNull(trips.deletedAt)))
    .groupBy(trips.id)
    .orderBy(desc(trips.createdAt));

  return rows.map((row) => ({
    ...row,
    stopCount: Number(row.stopCount ?? 0),
  }));
}

export async function findTripById(id: string): Promise<TripRow | undefined> {
  const rows = await db
    .select()
    .from(trips)
    .where(and(eq(trips.id, id), isNull(trips.deletedAt)))
    .limit(1);
  return rows[0];
}

export async function createTrip(data: NewTrip): Promise<TripRow> {
  await db.insert(trips).values(data);
  const created = await findTripById(data.id as string);
  if (!created) throw new Error("Failed to create trip");
  return created;
}

export async function updateTrip(id: string, data: Partial<NewTrip>): Promise<TripRow | undefined> {
  await db
    .update(trips)
    .set({ ...data, updatedAt: toDbTimestamp() })
    .where(and(eq(trips.id, id), isNull(trips.deletedAt)));
  return findTripById(id);
}

export async function softDeleteTrip(id: string): Promise<void> {
  const now = toDbTimestamp();
  await db
    .update(trips)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(trips.id, id));
}

// ==================== STOPS ====================

export type StopRow = typeof stops.$inferSelect;
export type NewStop = typeof stops.$inferInsert;

export async function findStopsByTrip(
  tripId: string
): Promise<(StopRow & { city: { name: string; countryCode: string | null } | null })[]> {
  const rows = await db
    .select({
      id: stops.id,
      tripId: stops.tripId,
      cityId: stops.cityId,
      arrivalDate: stops.arrivalDate,
      departureDate: stops.departureDate,
      orderIndex: stops.orderIndex,
      accommodation: stops.accommodation,
      accommodationCost: stops.accommodationCost,
      transportCost: stops.transportCost,
      mealCostPerDay: stops.mealCostPerDay,
      notes: stops.notes,
      createdAt: stops.createdAt,
      city: { name: cities.name, countryCode: cities.countryCode },
    })
    .from(stops)
    .leftJoin(cities, eq(stops.cityId, cities.id))
    .where(eq(stops.tripId, tripId))
    .orderBy(stops.orderIndex);

  return rows;
}

export async function findStopById(id: string): Promise<StopRow | undefined> {
  const rows = await db.select().from(stops).where(eq(stops.id, id)).limit(1);
  return rows[0];
}

export async function createStop(data: NewStop): Promise<StopRow> {
  await db.insert(stops).values(data);
  const created = await findStopById(data.id as string);
  if (!created) throw new Error("Failed to create stop");
  return created;
}

export async function updateStop(id: string, data: Partial<NewStop>): Promise<StopRow | undefined> {
  await db.update(stops).set(data).where(eq(stops.id, id));
  return findStopById(id);
}

export async function deleteStop(id: string): Promise<void> {
  await db.delete(stops).where(eq(stops.id, id));
}

export async function countTripStops(tripId: string): Promise<number> {
  const result = await db
    .select({ count: sql<number>`count(*)` })
    .from(stops)
    .where(eq(stops.tripId, tripId));
  return Number(result[0]?.count ?? 0);
}
