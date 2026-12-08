import * as itineraryRepo from "../repositories/itinerary.repository.js";
import * as tripRepo from "../repositories/trip.repository.js";

async function assertTripOwner(tripId: string, userId: string) {
  const trip = await tripRepo.findTripById(tripId);
  if (!trip) throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  if (trip.userId !== userId) throw Object.assign(new Error("Access denied"), { code: "FORBIDDEN" });
  return trip;
}

async function assertStopBelongsToTrip(stopId: string, tripId: string) {
  const stop = await tripRepo.findStopById(stopId);
  if (!stop || stop.tripId !== tripId) {
    throw Object.assign(new Error("Stop not found"), { code: "NOT_FOUND" });
  }
  return stop;
}

// ── Activities per stop ───────────────────────────────────────────────────

export async function getStopActivities(tripId: string, stopId: string, userId: string) {
  await assertTripOwner(tripId, userId);
  await assertStopBelongsToTrip(stopId, tripId);
  return itineraryRepo.findActivitiesForStop(stopId);
}

export async function addActivity(
  tripId: string,
  stopId: string,
  userId: string,
  activityId: string,
  customCost?: number,
  notes?: string
) {
  await assertTripOwner(tripId, userId);
  await assertStopBelongsToTrip(stopId, tripId);

  const activity = await itineraryRepo.findActivityById(activityId);
  if (!activity) {
    throw Object.assign(new Error("Activity not found"), { code: "NOT_FOUND" });
  }

  return itineraryRepo.addActivityToStop({ stopId, activityId, customCost, notes });
}

export async function removeActivity(tripId: string, stopId: string, entryId: string, userId: string) {
  await assertTripOwner(tripId, userId);
  await assertStopBelongsToTrip(stopId, tripId);

  const removed = await itineraryRepo.removeActivityFromStop(entryId, stopId);
  if (!removed) {
    throw Object.assign(new Error("Activity entry not found in this stop"), { code: "NOT_FOUND" });
  }
}

// ── Stop reorder ──────────────────────────────────────────────────────────

export async function reorderStops(tripId: string, userId: string, orderedStopIds: string[]) {
  await assertTripOwner(tripId, userId);
  if (new Set(orderedStopIds).size !== orderedStopIds.length) {
    throw Object.assign(new Error("Duplicate stop IDs in reorder list"), { code: "VALIDATION_ERROR" });
  }
  const updates = orderedStopIds.map((id, index) => ({ id, orderIndex: index }));
  await itineraryRepo.reorderStops(tripId, updates);
  return tripRepo.findStopsByTrip(tripId);
}

// ── Budget summary ────────────────────────────────────────────────────────

export async function getBudgetSummary(tripId: string, userId: string) {
  const trip = await assertTripOwner(tripId, userId);
  const stops = await tripRepo.findStopsByTrip(tripId);

  let totalAccommodation = 0;
  let totalTransport = 0;
  let totalMeals = 0;
  let totalActivities = 0;

  const stopBreakdowns = await Promise.all(
    stops.map(async (stop) => {
      // Parse date-only strings as UTC midnight to avoid DST-caused rounding errors
      const arrivalMs = stop.arrivalDate
        ? Date.UTC(...(stop.arrivalDate.split("-").map(Number) as [number, number, number]))
        : 0;
      const departMs = stop.departureDate
        ? Date.UTC(...(stop.departureDate.split("-").map(Number) as [number, number, number]))
        : 0;
      const nights =
        stop.arrivalDate && stop.departureDate
          ? Math.max(0, Math.round((departMs - arrivalMs) / 86_400_000))
          : 0;

      const accom = (stop.accommodationCost ?? 0) * nights;
      const transport = stop.transportCost ?? 0;
      const meals = (stop.mealCostPerDay ?? 0) * nights;

      const stopActs = await itineraryRepo.findActivitiesForStop(stop.id);
      const activitiesCost = stopActs.reduce(
        (sum, a) => sum + (a.customCost ?? a.activity?.estimatedCost ?? 0),
        0
      );

      totalAccommodation += accom;
      totalTransport += transport;
      totalMeals += meals;
      totalActivities += activitiesCost;

      return {
        stopId: stop.id,
        city: stop.city?.name ?? "Unknown",
        nights,
        accommodation: accom,
        transport,
        meals,
        activities: activitiesCost,
        subtotal: accom + transport + meals + activitiesCost,
      };
    })
  );

  const grandTotal = totalAccommodation + totalTransport + totalMeals + totalActivities;
  const budgetLimit = trip.budgetLimit ?? null;
  const remaining = budgetLimit !== null ? budgetLimit - grandTotal : null;

  return {
    currencyCode: trip.currencyCode,
    budgetLimit,
    grandTotal,
    remaining,
    isOverBudget: remaining !== null && remaining < 0,
    breakdown: {
      accommodation: totalAccommodation,
      transport: totalTransport,
      meals: totalMeals,
      activities: totalActivities,
    },
    stops: stopBreakdowns,
  };
}
