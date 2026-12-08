import * as publicRepo from "../repositories/public.repository.js";
import * as tripRepo from "../repositories/trip.repository.js";

// Generate a URL-safe slug: "<trip-name-kebab>-<6 random chars>"
function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 40);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${base || "trip"}-${rand}`;
}

async function assertOwner(tripId: string, userId: string) {
  const trip = await tripRepo.findTripById(tripId);
  if (!trip || trip.userId !== userId) {
    throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  }
  return trip;
}

// ==================== PUBLISH ====================

export async function publish(tripId: string, userId: string) {
  const trip = await assertOwner(tripId, userId);

  // Already published? Return existing slug
  const existing = await publicRepo.findPublicByTripId(tripId);
  if (existing) return existing;

  const slug = slugify(trip.name);
  await tripRepo.updateTrip(tripId, { isPublic: true });
  return publicRepo.createPublicEntry(tripId, slug);
}

export async function unpublish(tripId: string, userId: string) {
  await assertOwner(tripId, userId);
  await publicRepo.deletePublicEntry(tripId);
  await tripRepo.updateTrip(tripId, { isPublic: false });
}

// ==================== PUBLIC VIEW ====================

export async function getPublicTrip(slug: string) {
  const data = await publicRepo.getPublicTripData(slug);
  if (!data) throw Object.assign(new Error("Itinerary not found"), { code: "NOT_FOUND" });
  await publicRepo.incrementViewCount(slug);
  return data;
}

// ==================== CLONE ====================

export async function cloneTrip(slug: string, userId: string) {
  const data = await publicRepo.getPublicTripData(slug);
  if (!data) throw Object.assign(new Error("Itinerary not found"), { code: "NOT_FOUND" });

  const { trip } = data;
  const newId = crypto.randomUUID();
  const created = await tripRepo.createTrip({
    id: newId,
    userId,
    name: `${trip.name} (copy)`,
    description: trip.description ?? undefined,
    startDate: trip.startDate,
    endDate: trip.endDate,
    budgetLimit: trip.budgetLimit ?? undefined,
    currencyCode: trip.currencyCode ?? "USD",
    status: "planning",
  });

  await publicRepo.incrementCloneCount(slug);
  return created;
}

// ==================== ADMIN ====================

export async function getStats() {
  return publicRepo.getAdminStats();
}

export async function getTrending(limit = 8) {
  return publicRepo.getTrendingPublic(limit);
}

export async function getAdminUsers(search?: string) {
  return publicRepo.getAdminUsers(search);
}
