import { eq, and, desc, isNull, sql, inArray, or, like } from "drizzle-orm";
import {
  db,
  publicItineraries,
  trips,
  stops,
  cities,
  stopActivities,
  activities,
  users,
} from "../db/index.js";

// ==================== PUBLISH ====================

export async function findPublicByTripId(tripId: string) {
  const rows = await db
    .select()
    .from(publicItineraries)
    .where(eq(publicItineraries.tripId, tripId))
    .limit(1);
  return rows[0];
}

export async function findPublicBySlug(slug: string) {
  const rows = await db
    .select()
    .from(publicItineraries)
    .where(eq(publicItineraries.slug, slug))
    .limit(1);
  return rows[0];
}

export async function createPublicEntry(tripId: string, slug: string) {
  const id = crypto.randomUUID();
  await db.insert(publicItineraries).values({ id, tripId, slug });
  const created = await findPublicBySlug(slug);
  if (!created) throw new Error("Failed to publish itinerary");
  return created;
}

export async function deletePublicEntry(tripId: string): Promise<void> {
  await db.delete(publicItineraries).where(eq(publicItineraries.tripId, tripId));
}

export async function incrementViewCount(slug: string): Promise<void> {
  await db
    .update(publicItineraries)
    .set({ viewCount: sql`${publicItineraries.viewCount} + 1` })
    .where(eq(publicItineraries.slug, slug));
}

export async function incrementCloneCount(slug: string): Promise<void> {
  await db
    .update(publicItineraries)
    .set({ cloneCount: sql`${publicItineraries.cloneCount} + 1` })
    .where(eq(publicItineraries.slug, slug));
}

// ==================== PUBLIC TRIP DATA ====================

export async function getPublicTripData(slug: string) {
  const pub = await findPublicBySlug(slug);
  if (!pub) return null;

  const tripRows = await db
    .select()
    .from(trips)
    .where(and(eq(trips.id, pub.tripId), isNull(trips.deletedAt)))
    .limit(1);
  const trip = tripRows[0];
  if (!trip) return null;

  const tripStops = await db
    .select({
      id: stops.id,
      tripId: stops.tripId,
      cityId: stops.cityId,
      arrivalDate: stops.arrivalDate,
      departureDate: stops.departureDate,
      orderIndex: stops.orderIndex,
      accommodation: stops.accommodation,
      notes: stops.notes,
      cityName: cities.name,
      cityCountryCode: cities.countryCode,
    })
    .from(stops)
    .leftJoin(cities, eq(stops.cityId, cities.id))
    .where(eq(stops.tripId, pub.tripId))
    .orderBy(stops.orderIndex);

  // Fetch activities strictly for this trip's stops in ONE query
  const stopIds = tripStops.map((s) => s.id);
  const allActivities =
    stopIds.length === 0
      ? []
      : await db
          .select({
            id: stopActivities.id,
            stopId: stopActivities.stopId,
            activityId: stopActivities.activityId,
            scheduledDate: stopActivities.scheduledDate,
            customCost: stopActivities.customCost,
            activityName: activities.name,
            activityCategory: activities.category,
            estimatedCost: activities.estimatedCost,
            durationMin: activities.durationMin,
          })
          .from(stopActivities)
          .leftJoin(activities, eq(stopActivities.activityId, activities.id))
          .where(inArray(stopActivities.stopId, stopIds));

  // Group activities by stopId in memory
  const actsByStop = new Map<string, typeof allActivities>();
  for (const act of allActivities) {
    const group = actsByStop.get(act.stopId) ?? [];
    group.push(act);
    actsByStop.set(act.stopId, group);
  }

  const stopsWithActivities = tripStops.map((stop) => ({
    ...stop,
    activities: actsByStop.get(stop.id) ?? [],
  }));

  return { pub, trip, stops: stopsWithActivities };
}

// ==================== ADMIN STATS ====================

export async function getAdminStats() {
  const userCountRows = await db.select({ count: sql<number>`count(*)` }).from(users);
  const tripCountRows = await db
    .select({ count: sql<number>`count(*)` })
    .from(trips)
    .where(isNull(trips.deletedAt));
  const publicCountRows = await db
    .select({ count: sql<number>`count(*)` })
    .from(publicItineraries);

  const totalUsers = Number(userCountRows[0]?.count ?? 0);
  const totalTrips = Number(tripCountRows[0]?.count ?? 0);
  const totalPublic = Number(publicCountRows[0]?.count ?? 0);

  const rawTopCities = await db
    .select({ name: cities.name, count: sql<number>`count(${stops.id})` })
    .from(stops)
    .leftJoin(cities, eq(stops.cityId, cities.id))
    .groupBy(stops.cityId, cities.name)
    .orderBy(desc(sql`count(${stops.id})`))
    .limit(10);

  const topCities = rawTopCities.map((c) => ({
    name: c.name,
    count: Number(c.count ?? 0),
  }));

  const recentTrips = await db
    .select({ id: trips.id, name: trips.name, createdAt: trips.createdAt, status: trips.status })
    .from(trips)
    .where(isNull(trips.deletedAt))
    .orderBy(desc(trips.createdAt))
    .limit(5);

  return { totalUsers, totalTrips, totalPublic, topCities, recentTrips };
}

// ==================== TRENDING PUBLIC ITINERARIES ====================

export async function getTrendingPublic(limit = 8) {
  return db
    .select({
      slug: publicItineraries.slug,
      viewCount: publicItineraries.viewCount,
      cloneCount: publicItineraries.cloneCount,
      publishedAt: publicItineraries.publishedAt,
      tripId: trips.id,
      tripName: trips.name,
      tripDescription: trips.description,
      startDate: trips.startDate,
      endDate: trips.endDate,
      currencyCode: trips.currencyCode,
      budgetLimit: trips.budgetLimit,
    })
    .from(publicItineraries)
    .leftJoin(trips, eq(publicItineraries.tripId, trips.id))
    .where(isNull(trips.deletedAt))
    .orderBy(desc(publicItineraries.viewCount))
    .limit(limit);
}

// ==================== ADMIN USERS ====================

export async function getAdminUsers(search?: string, limit = 50) {
  const trimmed = search?.trim();
  const whereClause = trimmed
    ? or(like(users.email, `%${trimmed}%`), like(users.fullName, `%${trimmed}%`))
    : undefined;

  return db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      createdAt: users.createdAt,
      deletedAt: users.deletedAt,
    })
    .from(users)
    .where(whereClause)
    .orderBy(desc(users.createdAt))
    .limit(limit);
}
